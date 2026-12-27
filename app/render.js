// From the town to what cob3d and the COBOL on the GPU read each frame. Nothing here draws: it fills
// tables. Every storey, roof, tree, wagon and tower goes into CAST, a run of rows for each shape;
// everything that is only light goes into the GLOW- tables; the ground goes into TOWN-MAP; the
// camera and the lights go to cob3d's SCENE, and the sun's own view, for the shadows, to SUN-VIEW.
// The way of it (the blocks, the sun's box, the light of the day) is Ferrite's.
import { KIND, shapeTables, STOREY_H, WAGON_LONG } from "./shapes.js";
import { SIZE, ROW, world, RAIL_Z, QUAY_Z, DEPOT, LEDGER, CLOCK, rmColour, XACT_COLOUR } from "./town.js";

export const SHAPES = shapeTables();
export const ACTORS = 16384, GLOWS = 2048, WIDE = 1024;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const ease = (t) => t * t * (3 - 2 * t);
export const qY = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];

/** The blocks of CAST: which shape each draw is, and whether it casts a shadow. */
const BLOCK_LIST = [
  ["STOREYS", KIND.STOREY, true], ["ROOFS", KIND.ROOF, true], ["TRUNKS", KIND.TRUNK, true], ["CANOPIES", KIND.CANOPY, true],
  ["RAILS", KIND.RAIL], ["WAGONS", KIND.WAGON, true], ["ENGINE", KIND.ENGINE, true], ["TOWER", KIND.TOWER, true], ["LAMPS", KIND.LAMP],
  ["CLOCK", KIND.CLOCK, true], ["DEPOT", KIND.DEPOT, true], ["PLINTHS", KIND.PLINTH], ["QUAY", KIND.QUAY], ["BOLLARDS", KIND.BOLLARD], ["KNOTS", KIND.KNOT],
];

/** Eight line pointers' states as two numbers, four digits in eights each: what PAINT reads. */
export function windows(states, from) {
  let a = 0, b = 0;
  for (let k = 3; k >= 0; k--) a = a * 8 + (states[from + k] ?? 0);
  for (let k = 7; k >= 4; k--) b = b * 8 + (states[from + k] ?? 0);
  return [a, b];
}

export function createRender() {
  const places = new Float32Array(ACTORS * 4), turns = new Float32Array(ACTORS * 4), paints = new Float32Array(ACTORS * 4), mores = new Float32Array(ACTORS * 4);
  const gPlaces = new Float32Array(GLOWS * 4), gWays = new Float32Array(GLOWS * 4), gInks = new Float32Array(GLOWS * 4), gKinds = new Float32Array(GLOWS * 4);
  const sunView = new Float32Array(16), view = new Float32Array(16);
  let townMap = new Float32Array(SIZE * SIZE * 4), mapFor = null, blocks = [], caps = {};
  const cam = { eye: [0, 30, 30], ahead: [0, -1, 0], side: [1, 0, 0], over: [0, 0, -1], spread: 1, aspect: 1 };

  function layoutBlocks(need = {}) {
    let first = 0;
    blocks = BLOCK_LIST.map(([name, kind, caster]) => {
      const want = need[kind] ?? 0, cap = Math.max(caps[kind] ?? 0, want > (caps[kind] ?? 0) ? Math.ceil((want * 1.3 + 4) / 8) * 8 : 0, 8);
      caps[kind] = cap;
      const b = { name, kind, cap, first, count: SHAPES.info[kind].count, caster: !!caster };
      first += cap;
      return b;
    });
    if (first > ACTORS) {
      // Too many: the storeys give up their room first, from the top of the tallest houses.
      const over = first - ACTORS, s = blocks[0];
      s.cap = Math.max(8, s.cap - over);
      let f = 0;
      for (const b of blocks) { b.first = f; f += b.cap; }
      caps[KIND.STOREY] = s.cap;
    }
    return blocks;
  }
  layoutBlocks({ [KIND.STOREY]: 2400, [KIND.ROOF]: 400, [KIND.CANOPY]: 200, [KIND.RAIL]: 100, [KIND.WAGON]: 200, [KIND.LAMP]: 64 });

  /** Every table and value for one frame. Returns them, and whether the blocks had to grow. */
  function frame(v, engine, { dt = 1 / 60, aspect = 16 / 9 } = {}) {
    const town = v.town, model = v.model, clock = v.clock;
    places.fill(0); turns.fill(0); paints.fill(0); mores.fill(0); gKinds.fill(0);
    const used = {}, need = {};
    const start = Object.fromEntries(blocks.map((b) => [b.kind, b]));
    const put = (kind, at, { q = [0, 0, 0, 1], size = 1, tint = [1, 1, 1], flash = 0, glow = 0, own = 0, age = 0 } = {}) => {
      need[kind] = (need[kind] ?? 0) + 1;
      const b = start[kind], n = used[kind] ?? 0;
      if (!b || n >= b.cap) return;
      used[kind] = n + 1;
      const i = (b.first + n) * 4;
      places[i] = at[0]; places[i + 1] = at[1]; places[i + 2] = at[2]; places[i + 3] = size;
      turns[i] = q[0]; turns[i + 1] = q[1]; turns[i + 2] = q[2]; turns[i + 3] = q[3];
      paints[i] = tint[0]; paints[i + 1] = tint[1]; paints[i + 2] = tint[2]; paints[i + 3] = flash;
      mores[i] = kind; mores[i + 1] = glow; mores[i + 2] = age; mores[i + 3] = own;
    };
    let g = 0;
    const glow = (kind, at, size, ink, power, { way = null, long = 0, life = 0, own = 0, flat = 0 } = {}) => {
      if (g >= GLOWS || power <= 0) return;
      const i = g * 4;
      gPlaces[i] = at[0]; gPlaces[i + 1] = at[1]; gPlaces[i + 2] = at[2]; gPlaces[i + 3] = size;
      if (way) { const l = Math.hypot(...way) || 1; gWays[i] = way[0] / l; gWays[i + 1] = way[1] / l; gWays[i + 2] = way[2] / l; gWays[i + 3] = long; }
      else { gWays[i] = 0; gWays[i + 1] = 0; gWays[i + 2] = 0; gWays[i + 3] = 0; }
      gInks[i] = ink[0]; gInks[i + 1] = ink[1]; gInks[i + 2] = ink[2]; gInks[i + 3] = power;
      gKinds[i] = kind; gKinds[i + 1] = life; gKinds[i + 2] = own; gKinds[i + 3] = flat;
      g++;
    };
    const sky = daylight(v.daytime ?? 0.8);

    /* ---- the ground */
    if (town && mapFor !== town) {
      townMap = town.tiles;
      mapFor = town;
      engine.stage?.hold?.({ "TOWN-MAP": townMap });
    }

    /* ---- the districts: a house on every page that holds anything */
    const sel = v.selected ?? null, hover = v.hovered ?? null;
    for (const d of town?.districts ?? []) {
      const rel = d.rel;
      for (const lot of d.lots) {
        const page = rel.pages[lot.page], [wx, , wz] = world(lot.x, lot.z);
        if (page.isNew || !page.states.length) continue;
        const floors = Math.max(1, Math.ceil(page.states.length / 8));
        const mine = sel && sel.district === d && sel.page === lot.page, under = hover && hover.district === d && hover.page === lot.page;
        const flash = mine ? 0.45 : under ? 0.2 : 0;
        for (let f = 0; f < floors; f++) {
          const [a, b] = windows(page.states, f * 8);
          put(KIND.STOREY, [wx, f * STOREY_H, wz], { tint: d.tint, flash, glow: f, age: a, own: b });
        }
        put(KIND.ROOF, [wx, floors * STOREY_H, wz], { q: qY(((lot.x * 7 + lot.z * 3) % 4) * Math.PI / 2), flash, glow: page.allVisible ? 1 : 0, tint: d.tint });
        if (mine) glow(3, [wx, 0.04, wz], 0.75, [0.55, 0.95, 1], 1.1, { life: clock * 0.3, flat: 1 });
      }
      // the district's plinth, where its name stands
      const [px, , pz] = world(d.x, d.z);
      put(KIND.PLINTH, [px - 0.7, 0, pz - 0.7], { tint: d.tint });
      /* ---- its indexes: trees */
      for (const t of d.trees) {
        const bt = t.rel.tree, [tx, , tz] = [t.x - SIZE / 2, 0, t.z - SIZE / 2];
        if (!bt) continue;
        const levels = bt.meta.level + 1, leaves = bt.pages.map((p, i) => ({ ...p, no: i + 1 })).filter((p) => p.leaf && !p.isNew && !p.deleted);
        for (let l = 0; l < levels; l++) put(KIND.TRUNK, [tx, l * 0.62, tz], { size: 1 - l * 0.08 });
        const top = levels * 0.62, n = leaves.length;
        leaves.forEach((p, k) => {
          // a ball to a leaf page, round the top of the trunk, lower rings for more leaves
          const ring = Math.floor(Math.sqrt(k)), inRing = k - ring * ring, around = 2 * ring + 1;
          const a = (inRing / around) * Math.PI * 2 + ring * 0.7, r = ring === 0 ? 0 : 0.35 + ring * 0.22;
          const full = clamp(1 - p.free / 8168, 0, 1), dead = p.items ? clamp(p.dead / p.items, 0, 1) : 0;
          const leaf = mix3(mix3([0.55, 0.75, 0.35], [0.12, 0.42, 0.18], full), [0.85, 0.45, 0.12], dead);
          const mine = sel && sel.tree === t.rel && sel.page === p.no;
          put(KIND.CANOPY, [tx + Math.cos(a) * r, top - ring * 0.18, tz + Math.sin(a) * r], { size: 0.8 + full * 0.4, tint: leaf, glow: mine ? 1 : 0, flash: mine ? 0.4 : 0 });
        });
        if (!n) put(KIND.CANOPY, [tx, top, tz], { size: 0.6, tint: [0.4, 0.5, 0.3] });
      }
    }

    /* ---- the line, the quay and the engine shed */
    for (let x = 0; x < SIZE; x++) { const [wx, , wz] = world(x, RAIL_Z); put(KIND.RAIL, [wx, 0, wz + 0.5]); put(KIND.QUAY, world(x, QUAY_Z)); if (x % 6 === 2) put(KIND.BOLLARD, [wx, 0.02, world(x, QUAY_Z)[2] + 0.35]); }
    const depot = [DEPOT.x - SIZE / 2, 0, DEPOT.z - SIZE / 2];
    put(KIND.DEPOT, depot, { tint: [0.9, 0.85, 0.8], glow: 0.6 });

    /* ---- this run's WAL: the train comes in, a wagon to a record */
    const run = v.run, train = model?.wal ?? [];
    if (run && train.length) {
      const t = (clock - run.at) / run.long;           // 0 to 1 over the run's animation
      const shown = Math.min(train.length, 120), headX = lerp(-SIZE / 2 - 4, depot[0] - 2.2, ease(clamp(t * 1.6, 0, 1)));
      const z = world(0, RAIL_Z)[2] + 0.5;
      put(KIND.ENGINE, [headX, 0.09, z], { tint: [0.15, 0.18, 0.22], glow: 1 });
      if (Math.random() < dt * 6 && t < 0.7) glow(12, [headX - 0.3, 0.8, z], 0.4, [0.75, 0.72, 0.7], 0.06, { life: 0 });
      for (let k = 0; k < shown; k++) {
        const r = train[train.length - 1 - k], x = headX + 0.75 + k * (WAGON_LONG + 0.08);
        if (x > SIZE / 2 + 2) break;
        put(KIND.WAGON, [x, 0.09, z], { tint: rmColour(r.rm) });
      }
      // each record that changed a page in the town flies to that page
      for (const fl of v.flights ?? []) {
        const s = clamp((t - fl.start) / 0.25, 0, 1);
        if (s <= 0 || s >= 1) continue;
        const from = [depot[0], 2.4, depot[2]], to = fl.to;
        const p = [lerp(from[0], to[0], s), lerp(from[1], to[1], s) + Math.sin(s * Math.PI) * 6, lerp(from[2], to[2], s)];
        glow(5, p, 0.22, rmColour(fl.rm).map((c) => 0.4 + c * 0.6), 1.4, { life: s });
        if (s > 0.9) glow(3, [to[0], to[1] + 0.05, to[2]], 0.6, [1, 0.9, 0.6], 0.8, { life: (s - 0.9) * 10, flat: 1 });
      }
      // the shutdown checkpoint: a ring round the clock tower
      if (t > 0.85 && t < 1.2) glow(3, [CLOCK.x - SIZE / 2, 0.06, CLOCK.z - SIZE / 2], 2 + (t - 0.85) * 18, [0.7, 0.85, 1], 0.9 * (1.2 - t) / 0.35, { life: t, flat: 1 });
    }

    /* ---- the ledger: a lamp to each of the last transactions, round the tower */
    const ledger = [LEDGER.x - SIZE / 2, 0, LEDGER.z - SIZE / 2];
    put(KIND.TOWER, ledger);
    (model?.xacts ?? []).forEach((x, k) => {
      const ring = Math.floor(k / 12), a = (k % 12) / 12 * Math.PI * 2 + ring * 0.26, y = 4.05 - ring * 0.34, r = 0.58 - ring * 0.02;
      const c = XACT_COLOUR[x.status] ?? XACT_COLOUR[0];
      put(KIND.LAMP, [ledger[0] + Math.cos(a) * r, y, ledger[2] + Math.sin(a) * r], { tint: c, glow: 0.6 + (x.fresh ? 0.6 + 0.4 * Math.sin(clock * 5) : 0) });
      if (x.fresh) glow(11, [ledger[0] + Math.cos(a) * (r + 0.1), y + 0.08, ledger[2] + Math.sin(a) * (r + 0.1)], 0.35, c, 0.5);
    });
    /* ---- the clock: the minute of the last checkpoint */
    const minute = model?.ctl ? (model.ctl.checkpointTime / 60) % 60 : 0;
    put(KIND.CLOCK, [CLOCK.x - SIZE / 2, 0, CLOCK.z - SIZE / 2], { glow: minute, tint: [0.8, 0.5, 0.35] });

    /* ---- the sun and the sky */
    engine.setLights([
      { kind: "sun", at: sky.toward, tint: sky.sun, power: sky.sunPower },
      { kind: "sun", at: [-sky.toward[0], 0.6, -sky.toward[2]].map((x, k, a) => x / Math.hypot(...a)), tint: sky.fill, power: sky.fillPower },
    ]);
    /* ---- the camera, through cob3d's SCENE */
    const c = v.cam;
    engine.camera({ lookAt: c.target, distance: c.dist, yaw: c.yaw, pitch: c.pitch, fov: c.fov ?? 40, drift: 0, near: Math.max(0.3, c.dist * 0.02), far: 1200, now: true });
    const values = engine.values(clock + 0.0001);
    view.set(values.VIEW);
    const yr = c.yaw * Math.PI / 180, pr = c.pitch * Math.PI / 180, d = [Math.sin(yr) * Math.cos(pr), Math.sin(pr), Math.cos(yr) * Math.cos(pr)];
    cam.eye = [c.target[0] + d[0] * c.dist, c.target[1] + d[1] * c.dist, c.target[2] + d[2] * c.dist];
    const ah = [-d[0], -d[1], -d[2]], sl = Math.hypot(ah[2], ah[0]) || 1, side = [-ah[2] / sl, 0, ah[0] / sl];
    const over = [side[1] * ah[2] - side[2] * ah[1], side[2] * ah[0] - side[0] * ah[2], side[0] * ah[1] - side[1] * ah[0]];
    Object.assign(cam, { ahead: ah, side, over, spread: 2 * Math.tan((c.fov ?? 40) * Math.PI / 360), aspect });
    const sunAt = sunMatrix(c.target, sky.toward, c.dist * 0.95 + 10, aspect);
    const out = {
      ...values,
      "ACTOR-PLACES": places, "ACTOR-TURNS": turns, "ACTOR-PAINTS": paints, "ACTOR-MORES": mores,
      "GLOW-PLACES": gPlaces, "GLOW-WAYS": gWays, "GLOW-INKS": gInks, "GLOW-KINDS": gKinds,
      "SIDE-X": side[0], "SIDE-Y": side[1], "SIDE-Z": side[2], "OVER-X": over[0], "OVER-Y": over[1], "OVER-Z": over[2],
      "AHEAD-X": ah[0], "AHEAD-Y": ah[1], "AHEAD-Z": ah[2], "VIEW-SPREAD": cam.spread, "VIEW-ASPECT": aspect, "VIEW-ROLL": 0,
      "SKY-R": sky.sky[0], "SKY-G": sky.sky[1], "SKY-B": sky.sky[2], "GROUND-R": sky.ground[0], "GROUND-G": sky.ground[1], "GROUND-B": sky.ground[2],
      "RIM-R": sky.rim[0], "RIM-G": sky.rim[1], "RIM-B": sky.rim[2], "HAZE-R": sky.haze[0], "HAZE-G": sky.haze[1], "HAZE-B": sky.haze[2], NIGHT: sky.night,
      CLOCK: clock, "BELT-RUN": 0,
      "SUN-VIEW": sunView, "SUN-AT-X": sunAt[0], "SUN-AT-Y": sunAt[1], "SUN-AT-Z": sunAt[2], "SUN-TOWARD-X": sky.toward[0], "SUN-TOWARD-Y": sky.toward[1], "SUN-TOWARD-Z": sky.toward[2],
      "SUN-SCALE": v.sunScale ?? 1.25, "SHADOWS-ON": v.shadows === false ? 0 : 1,
      "GRID-SHOW": 1, "HOVER-X": v.tile ? v.tile[0] : -9, "HOVER-Z": v.tile ? v.tile[1] : -9,
      HURT: 0, FLASH: 0, FADE: v.fade ?? 1,
    };
    let grow = false;
    for (const b of blocks) if ((need[b.kind] ?? 0) > b.cap && b.cap < ACTORS) grow = true;
    if (grow) layoutBlocks(need);
    return { values: out, grow, need };
  }

  /** The sun's view: an orthographic box round `centre`, `reach` wide, looking down the light. */
  function sunMatrix(centre, toward, reach, aspect) {
    const f = toward.map((x) => -x), up = Math.abs(f[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
    let r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
    const rl = Math.hypot(...r); r = r.map((x) => x / rl);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const eye = centre.map((x, k) => x + toward[k] * 60), hw = reach * Math.sqrt(aspect), hh = reach / Math.sqrt(aspect), n = 0, far = 124;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const V = [r, u, f.map((x) => -x)], t = [-dot(r, eye), -dot(u, eye), dot(f, eye)];
    const sx = 1 / hw, sy = 1 / hh, sz = -2 / (far - n), tz = -(far + n) / (far - n);
    for (let col = 0; col < 3; col++) { sunView[col * 4] = V[0][col] * sx; sunView[col * 4 + 1] = V[1][col] * sy; sunView[col * 4 + 2] = V[2][col] * sz; sunView[col * 4 + 3] = 0; }
    sunView[12] = t[0] * sx; sunView[13] = t[1] * sy; sunView[14] = t[2] * sz + tz; sunView[15] = 1;
    return centre;
  }

  /** Where a point is on the screen, as fractions from the top left, or null if behind the eye. */
  function project(x, y, z) {
    const m = view;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw < 0.1) return null;
    return { x: (cx / cw) * 0.5 + 0.5, y: 0.5 - (cy / cw) * 0.5, depth: cw };
  }
  /** The point on the ground under a place on the screen (fractions from the top left). */
  function ground(fx, fy, height = 0) {
    const mx = (fx - 0.5) * cam.spread * cam.aspect, my = (0.5 - fy) * cam.spread;
    const r = [0, 1, 2].map((k) => cam.ahead[k] + cam.side[k] * mx + cam.over[k] * my);
    if (r[1] >= -1e-4) return null;
    const t = (height - cam.eye[1]) / r[1];
    return [cam.eye[0] + r[0] * t, cam.eye[2] + r[2] * t];
  }
  return { frame, project, ground, cam, layout: () => blocks, held: () => ({ "SHAPE-CORNERS": SHAPES.corners, "SHAPE-FACES": SHAPES.faces, "SHAPE-RANGES": SHAPES.ranges, "TOWN-MAP": townMap }) };
}

/** The light of the time of day: `t` from 0 (midnight) through 0.5 (noon) to 1. */
export function daylight(t) {
  const a = (t - 0.25) * Math.PI * 2, high = Math.sin(a), rise = Math.max(-1, Math.min(1, high));
  const dayness = clamp(high * 3 + 0.35, 0, 1), dusk = clamp(1 - Math.abs(high) * 4, 0, 1) * clamp(high * 4 + 1, 0, 1);
  const sunUp = Math.max(0.12, rise);
  const day = [Math.cos(a) * 0.75, sunUp, 0.55].map((x, k, v) => x / Math.hypot(...v));
  const moon = [-0.4, 0.75, 0.5].map((x, k, v) => x / Math.hypot(...v));
  const toward = mix3(moon, day, dayness).map((x, k, v) => x / Math.hypot(...v));
  const sun = mix3([0.55, 0.65, 1.0], mix3([1.0, 0.92, 0.8], [1.0, 0.55, 0.28], dusk), dayness);
  return {
    toward, sun, sunPower: lerp(0.45, 3.0, dayness) * (1 - dusk * 0.3), fill: mix3([0.25, 0.3, 0.5], [0.5, 0.6, 0.85], dayness), fillPower: lerp(0.1, 0.35, dayness),
    sky: mix3([0.04, 0.05, 0.1], mix3([0.22, 0.28, 0.42], [0.3, 0.24, 0.3], dusk), dayness), ground: mix3([0.02, 0.02, 0.03], [0.16, 0.13, 0.08], dayness),
    rim: mix3([0.1, 0.12, 0.25], mix3([0.3, 0.33, 0.4], [0.5, 0.3, 0.2], dusk), dayness), haze: mix3([0.04, 0.05, 0.09], mix3([0.44, 0.48, 0.55], [0.62, 0.42, 0.32], dusk), dayness),
    night: 1 - dayness, dusk,
  };
}
export { ROW };
