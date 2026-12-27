// cob3d: a small 3D engine whose scene graph, camera, lights and materials are
// COBOL. This file is the glue a browser needs: it loads the COBOL, hands a
// glTF model to it as tables, and draws a frame on cobgl's stage.
//
//   const engine = await createEngine(canvas);
//   engine.show(await loadGLTF('model.glb'));
//   requestAnimationFrame(function tick(ms) { engine.frame(ms / 1000); requestAnimationFrame(tick); });

import { compile } from '../vendor/cobgl/src/cobgl.js';
import { createStage } from '../vendor/cobgl/src/stage.js';
import { mipChain, texelRates } from './mips.js';
import { WIDE, meshBook, rangeBook, mapsBook, materialBook, mapName, MAPS } from './books.js';
export { loadGLTF, parseGLTF, decodeTextures } from './gltf.js';

export const PROGRAMS = ['SCENE', 'MESH', 'LIT', 'SKY', 'GROUND', 'COBBLES'];
export const BOOKS = ['SCENE', 'GPU', 'LIGHTS', 'SURFACE', 'SHADING', 'LIGHTING', 'SAMPLE', 'MIPS', 'TEXELS', 'AMBIENT'];
const MAX_NODES = 64, MAX_LIGHTS = 4;

/** The COBOL, as text: { programs: { NAME: source }, books: { NAME: source } }. */
export async function loadSources(base = new URL('../cobol/', import.meta.url)) {
  const get = async f => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.text(); };
  const [p, b] = await Promise.all([Promise.all(PROGRAMS.map(n => get(n + '.cob'))), Promise.all(BOOKS.map(n => get(n + '.cpy')))]);
  return { programs: Object.fromEntries(PROGRAMS.map((n, i) => [n, p[i]])), books: Object.fromEntries(BOOKS.map((n, i) => [n, b[i]])) };
}

/** The SCENE program, compiled for the CPU: `{ L, RUN }`, with L its LINKAGE SECTION. */
export function sceneProgram(sources) {
  const made = compile(sources.programs.SCENE, { target: 'js', books: sources.books, file: 'SCENE.cob' });
  return new Function(made.code)();
}

/** Interleave fields of the JavaScript target's tables, which keeps one array to a field, into one array for a GPU table. */
function weave(out, fields) {
  const k = fields.length, n = fields[0].length;
  for (let i = 0; i < n; i++) for (let f = 0; f < k; f++) out[i * k + f] = fields[f][i];
  return out;
}

/** Everything but the GPU: SCENE on the CPU, and what each frame hands the GPU. A browser
 *  wraps it in createEngine; test/reference.mjs draws the same frames with no GPU at all. */
export function createCore(sources, { ground = true, sky = true, aspect = () => 1, indexed = true, blend = false } = {}) {
  const { L, RUN } = sceneProgram(sources);
  let names = [], passes = [], model = null, last = null, bounds = null, tables = {};
  const out = { WORLD: new Float32Array(MAX_NODES * 16), 'NORMALS-TO': new Float32Array(MAX_NODES * 9), VIEW: new Float32Array(16),
    'LIGHT-PLACES': new Float32Array(MAX_LIGHTS * 4), 'LIGHT-COLORS': new Float32Array(MAX_LIGHTS * 4) };

  // A camera that circles, slowly, unless the page moves it.
  Object.assign(L, { CAMERA_YAW: 30, CAMERA_PITCH: 12, CAMERA_DISTANCE: 10, WANT_YAW: 30, WANT_PITCH: 12, WANT_DISTANCE: 10,
    CAMERA_DRIFT: 4, CAMERA_EASE: 4, CAMERA_FOV: 40, CAMERA_NEAR: 0.1, CAMERA_FAR: 1000 });

  /** Put nodes in SCENE's NODE table, parents first. Returns where each went, 1 for the first. */
  function setNodes(list) {
    if (list.length > MAX_NODES) throw new Error(`cob3d keeps ${MAX_NODES} nodes, and this scene has ${list.length}.`);
    const order = [], placed = new Set(), visit = i => {
      if (placed.has(i)) return;
      if (list[i].parent >= 0) visit(list[i].parent);
      placed.add(i); order.push(i);
    };
    list.forEach((_, i) => visit(i));
    const rank = new Map(order.map((i, k) => [i, k + 1]));
    L.NODE_COUNT = list.length;
    order.forEach((i, k) => {
      const n = list[i], s = n.sway ?? {};
      L.NODE_PARENT[k] = n.parent >= 0 ? rank.get(n.parent) : 0;
      [L.MOVE_X[k], L.MOVE_Y[k], L.MOVE_Z[k]] = n.move ?? [0, 0, 0];
      [L.TURN_X[k], L.TURN_Y[k], L.TURN_Z[k], L.TURN_W[k]] = n.turn ?? [0, 0, 0, 1];
      [L.SIZE_X[k], L.SIZE_Y[k], L.SIZE_Z[k]] = n.size ?? [1, 1, 1];
      const ax = s.axis ?? [0, 0, 1], al = Math.hypot(...ax) || 1;
      [L.SWAY_AXIS_X[k], L.SWAY_AXIS_Y[k], L.SWAY_AXIS_Z[k]] = ax.map(v => v / al);
      L.SWAY_DEGREES[k] = s.degrees ?? 0; L.SWAY_SECONDS[k] = s.seconds ?? 0; L.SWAY_PHASE[k] = s.phase ?? 0;
    });
    names = order.map(i => list[i].name);
    return rank;
  }

  /** Where a node is in SCENE's NODE table, by name: 1 for the first. */
  const node = name => { const k = names.indexOf(name); if (k < 0) throw new Error(`There is no node called ${name}.`); return k + 1; };

  /** Lights: [{ kind: 'sun' | 'point', at, tint, power, reach, flicker, node }]. A point light's `at` is in its node. */
  function setLights(list) {
    if (list.length > MAX_LIGHTS) throw new Error(`cob3d has room for ${MAX_LIGHTS} lights.`);
    L.LIGHT_COUNT = list.length;
    list.forEach((l, k) => {
      L.LIGHT_KIND[k] = l.kind === 'sun' ? 1 : 2;
      L.LIGHT_NODE[k] = l.node ? node(l.node) : 0;
      [L.LIGHT_AT_X[k], L.LIGHT_AT_Y[k], L.LIGHT_AT_Z[k]] = l.at ?? [0, 1, 0];
      [L.TINT_R[k], L.TINT_G[k], L.TINT_B[k]] = l.tint ?? [1, 1, 1];
      L.LIGHT_POWER[k] = l.power ?? 1; L.LIGHT_REACH[k] = l.reach ?? 100; L.LIGHT_FLICKER[k] = l.flicker ?? 0;
    });
  }

  /** The camera: any of yaw and pitch (degrees), distance, lookAt, fov, drift (degrees a second), ease. `now` skips the easing. */
  function camera({ yaw, pitch, distance, lookAt, fov, drift, ease, near, far, now = false } = {}) {
    if (yaw !== undefined) L.WANT_YAW = yaw;
    if (pitch !== undefined) L.WANT_PITCH = pitch;
    if (distance !== undefined) L.WANT_DISTANCE = distance;
    if (lookAt) [L.LOOK_X, L.LOOK_Y, L.LOOK_Z] = lookAt;
    if (fov !== undefined) L.CAMERA_FOV = fov;
    if (drift !== undefined) L.CAMERA_DRIFT = drift;
    if (ease !== undefined) L.CAMERA_EASE = ease;
    if (near !== undefined) L.CAMERA_NEAR = near;
    if (far !== undefined) L.CAMERA_FAR = far;
    if (now) { L.CAMERA_YAW = L.WANT_YAW; L.CAMERA_PITCH = L.WANT_PITCH; L.CAMERA_DISTANCE = L.WANT_DISTANCE; }
    return { yaw: L.WANT_YAW, pitch: L.WANT_PITCH, distance: L.WANT_DISTANCE };
  }

  /** Run SCENE once, as a frame does. */
  function step(seconds, dt) {
    L.CLOCK = seconds; L.SECONDS_STEP = dt; L.ASPECT = aspect() || 1;
    RUN();
  }

  /** The box round everything in the model, in the world, with the nodes where they are now. */
  function measure(list) {
    step(last ?? 0, 0);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    list.forEach(n => {
      if (!n.local) return;
      const k = node(n.name) - 1, cols = [0, 1, 2, 3].map(c => [L.WORLD_X[k * 4 + c], L.WORLD_Y[k * 4 + c], L.WORLD_Z[k * 4 + c]]);
      for (let b = 0; b < 8; b++) {
        const p = [0, 1, 2].map(i => (b >> i & 1 ? n.local.hi : n.local.lo)[i]);
        for (let i = 0; i < 3; i++) { const v = cols[0][i] * p[0] + cols[1][i] * p[1] + cols[2][i] * p[2] + cols[3][i]; lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); }
      }
    });
    return { lo, hi, centre: lo.map((v, i) => (v + hi[i]) / 2), radius: Math.hypot(...hi.map((v, i) => v - lo[i])) / 2 };
  }

  /** Take a model from loadGLTF. `nodes` may be the model's list, changed. Returns its bounds. */
  function show(m, { nodes = m.nodes, lights } = {}) {
    model = m;
    const rank = setNodes(nodes);
    const positions = Float32Array.from(m.positions);
    for (let v = 3; v < positions.length; v += 4) positions[v] = rank.get(positions[v]);
    const books = { MESH: meshBook(m.vertexCount, m.triangleCount) };
    // Each corner's place on its texture, and its texel rate, which MIPS needs to choose a copy of the texture.
    const rates = texelRates(m.positions, m.uvs, m.triangles), uvs = new Float32Array(m.vertexCount * 3);
    for (let v = 0; v < m.vertexCount; v++) { uvs[v * 3] = m.uvs[v * 2]; uvs[v * 3 + 1] = m.uvs[v * 2 + 1]; uvs[v * 3 + 2] = rates[v]; }
    tables = { TRIANGLES: m.triangles, POSITIONS: positions, 'NORMALS-IN': m.normals, TANGENTS: m.tangents, UVS: uvs };
    const mats = m.materials.map(mat => ({ ...mat, maps: Object.fromEntries(MAPS.map(map => [map, mipChain(mat.maps[map])])) }));
    // One draw for each material, of its own triangles from the list of corners, with its own textures.
    passes = mats.map((mat, i) => ({
      name: `MATERIAL ${i + 1}`, vertex: sources.programs.MESH, pixel: sources.programs.LIT, vertexFile: 'MESH.cob', file: 'LIT.cob',
      books: { ...books, RANGE: rangeBook(mat.firstTriangle, indexed), MATERIAL: materialBook(mat, { blend }), MAPS: mapsBook(mat) },
      ...(indexed ? { indices: m.triangles, first: mat.firstTriangle * 3 } : {}), count: mat.triangleCount * 3,
      values: Object.fromEntries(MAPS.map(map => [mapName(map), mat.maps[map].data])),
      depth: true, cull: mat.doubleSided ? 'none' : 'back',
    }));
    if (lights) setLights(lights);
    bounds = measure(nodes);
    return bounds;
  }

  /** Every pass, in order: the sky, the ground, then the model. */
  const list = (extra = []) => [
    ...(sky ? [{ name: 'SKY', pixel: sources.programs.SKY, file: 'SKY.cob' }] : []),
    ...(ground ? [{ name: 'GROUND', vertex: sources.programs.GROUND, pixel: sources.programs.COBBLES, vertexFile: 'GROUND.cob', file: 'COBBLES.cob', count: 6, depth: true, cull: 'back' }] : []),
    ...passes, ...extra,
  ];

  /** Run SCENE for `seconds` on the clock, and give what the GPU reads this frame, by COBOL name. */
  function values(seconds) {
    const dt = last === null ? 0 : Math.min(0.25, Math.max(0, seconds - last));
    last = seconds;
    step(seconds, dt);
    return {
      CLOCK: seconds,
      WORLD: weave(out.WORLD, [L.WORLD_X, L.WORLD_Y, L.WORLD_Z, L.WORLD_W]),
      'NORMALS-TO': weave(out['NORMALS-TO'], [L.NORMALS_X, L.NORMALS_Y, L.NORMALS_Z]),
      VIEW: weave(out.VIEW, [L.VIEW_X, L.VIEW_Y, L.VIEW_Z, L.VIEW_W]),
      'LIGHT-PLACES': weave(out['LIGHT-PLACES'], [L.PLACE_X, L.PLACE_Y, L.PLACE_Z, L.PLACE_KIND]),
      'LIGHT-COLORS': weave(out['LIGHT-COLORS'], [L.COLOR_R, L.COLOR_G, L.COLOR_B, L.COLOR_REACH]),
      'VIEW-SPREAD': 2 * Math.tan(L.CAMERA_FOV * Math.PI / 360),
      'LIGHTS-ON': L.LIGHTS_ON, 'EYE-X': L.EYE_X, 'EYE-Y': L.EYE_Y, 'EYE-Z': L.EYE_Z,
      'HORIZON-Y': L.HORIZON_Y, 'SKY-TURN': L.SKY_TURN,
      'CENTRE-X': bounds?.centre[0] ?? 0, 'CENTRE-Z': bounds?.centre[2] ?? 0,
    };
  }

  return {
    L, RUN, show, list, values, camera, node, setNodes, setLights,
    get tables() { return tables; }, get bounds() { return bounds; }, get model() { return model; },
    get counts() { return { triangles: model?.triangleCount ?? 0, vertices: model?.vertexCount ?? 0, materials: model?.materials.length ?? 0 }; },
  };
}

/** The engine on a canvas: createCore, and cobgl's stage to draw it. */
export async function createEngine(canvas, { sources, size = null, pixelRatio, ground = true, sky = true, direct = true, indexed = true, blend = false, antialias = false } = {}) {
  sources ??= await loadSources();
  // `direct` draws straight on the canvas, with no picture in between to copy at the end. Then stage.read()
  // has to come in the same task as the frame, before the browser shows it. `antialias` smooths the edges of
  // what is drawn straight on the canvas (multisampling), at a cost.
  const stage = createStage(canvas, { books: sources.books, size, direct, antialias, ...(pixelRatio ? { pixelRatio } : {}) });
  const aspect = () => { const [w, h] = stage.size; return w > 0 && h > 0 ? w / h : canvas.clientWidth / Math.max(1, canvas.clientHeight); };
  const core = createCore(sources, { ground, sky, aspect, indexed, blend });
  const start = performance.now();
  return {
    ...core, stage, gl: stage.gl, sources,
    get bounds() { return core.bounds; }, get model() { return core.model; }, get counts() { return core.counts; }, get dials() { return stage.dials; },
    show(m, options) { const b = core.show(m, options); stage.hold(core.tables); for (const p of core.list()) if (p.values) stage.hold(p.values); return b; },
    /** Put every pass on the stage. A mistake in the COBOL throws, with its file and line. */
    build(extra = []) {
      const r = stage.edit(core.list(extra));
      if (!r.ok) throw Object.assign(new Error(`${r.error.file}:${r.error.line}: ${r.error.message}`), r.error);
      return r;
    },
    /** Draw a frame at `seconds` on the clock. */
    frame(seconds = (performance.now() - start) / 1000) { stage.frame(core.values(seconds)); },
  };
}

/** Drag to turn the camera, wheel or pinch to come closer. Returns a function that takes it off. */
export function orbit(canvas, engine, { speed = 0.3 } = {}) {
  const at = new Map(); let spread = 0, idle;
  const drift = engine.L.CAMERA_DRIFT;
  const hold = () => { engine.L.CAMERA_DRIFT = 0; clearTimeout(idle); idle = setTimeout(() => { engine.L.CAMERA_DRIFT = drift; }, 4000); };
  const down = e => { canvas.setPointerCapture(e.pointerId); at.set(e.pointerId, [e.clientX, e.clientY]); hold(); };
  const move = e => {
    if (!at.has(e.pointerId)) return;
    const [x, y] = at.get(e.pointerId); at.set(e.pointerId, [e.clientX, e.clientY]);
    if (at.size === 1) { engine.L.WANT_YAW -= (e.clientX - x) * speed; engine.L.WANT_PITCH += (e.clientY - y) * speed; }
    else { const [a, b] = [...at.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) zoom(spread / d); spread = d; }
    hold();
  };
  const up = e => { at.delete(e.pointerId); spread = 0; };
  const zoom = k => { const b = engine.bounds?.radius ?? 10; engine.L.WANT_DISTANCE = Math.min(b * 6, Math.max(b * 0.8, engine.L.WANT_DISTANCE * k)); };
  const wheel = e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); hold(); };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.style.touchAction = 'none';
  return () => { for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['wheel', wheel]]) canvas.removeEventListener(n, f); };
}
