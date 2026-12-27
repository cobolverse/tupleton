// A glTF 2.0 reader: .glb or .gltf, with its buffers and textures. It turns a
// model into what cob3d's COBOL reads: a list of nodes, and tables of corners
// and triangles, sorted by material, with every texture as a table of colours.

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const KINDS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NORMS = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

/** Read a .glb or .gltf from bytes. `base` is where its other files are. */
export async function parseGLTF(bytes, { base = '', fetchFile = defaultFetch } = {}) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let json, bin = null;
  if (view.getUint32(0, true) === 0x46546c67) {
    for (let at = 12; at < bytes.byteLength;) {
      const len = view.getUint32(at, true), type = view.getUint32(at + 4, true), chunk = bytes.subarray(at + 8, at + 8 + len);
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
      else if (type === 0x004e4942) bin = chunk;
      at += 8 + len;
    }
  } else json = JSON.parse(new TextDecoder().decode(bytes));
  if (!json?.asset?.version?.startsWith('2')) throw new Error('This is not a glTF 2.0 file.');
  const buffers = await Promise.all((json.buffers ?? []).map(async (b, i) => {
    if (b.uri === undefined) { if (i !== 0 || !bin) throw new Error('A buffer has no data.'); return bin; }
    if (b.uri.startsWith('data:')) return Uint8Array.from(atob(b.uri.split(',')[1]), c => c.charCodeAt(0));
    return new Uint8Array(await fetchFile(new URL(b.uri, base || 'file:///').href));
  }));
  const viewBytes = i => { const v = json.bufferViews[i]; return buffers[v.buffer].subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };

  /** An accessor, as plain numbers, `size` to an element, normalized integers made 0 to 1. */
  function accessor(i) {
    const a = json.accessors[i], size = SIZES[a.type], Kind = KINDS[a.componentType], out = new Float32Array(a.count * size);
    if (a.bufferView !== undefined) {
      const v = json.bufferViews[a.bufferView], raw = viewBytes(a.bufferView), stride = v.byteStride || size * Kind.BYTES_PER_ELEMENT;
      const dv = new DataView(raw.buffer, raw.byteOffset + (a.byteOffset ?? 0)), get = reader(a.componentType);
      for (let e = 0; e < a.count; e++) for (let c = 0; c < size; c++) out[e * size + c] = get(dv, e * stride + c * Kind.BYTES_PER_ELEMENT);
      if (a.normalized && NORMS[a.componentType]) for (let k = 0; k < out.length; k++) out[k] = Math.max(out[k] / NORMS[a.componentType], -1);
    }
    if (a.sparse) {
      const s = a.sparse, at = readIndices(s.indices, s.count), vals = new Float32Array(s.count * size);
      const raw = viewBytes(s.values.bufferView), dv = new DataView(raw.buffer, raw.byteOffset + (s.values.byteOffset ?? 0)), get = reader(a.componentType);
      for (let k = 0; k < vals.length; k++) vals[k] = get(dv, k * Kind.BYTES_PER_ELEMENT);
      at.forEach((e, k) => { for (let c = 0; c < size; c++) out[e * size + c] = vals[k * size + c]; });
    }
    return out;
  }
  function readIndices(desc, count) {
    const raw = viewBytes(desc.bufferView), Kind = KINDS[desc.componentType], dv = new DataView(raw.buffer, raw.byteOffset + (desc.byteOffset ?? 0)), get = reader(desc.componentType);
    return Array.from({ length: count }, (_, k) => get(dv, k * Kind.BYTES_PER_ELEMENT));
  }

  // Nodes, parents first, from the scene's roots down.
  const scene = json.scenes?.[json.scene ?? 0] ?? { nodes: (json.nodes ?? []).map((_, i) => i) };
  const nodes = [], seen = new Map();
  const walk = (i, parent) => {
    if (seen.has(i)) return;
    const n = json.nodes[i], me = nodes.length;
    seen.set(i, me);
    let move = n.translation ?? [0, 0, 0], turn = n.rotation ?? [0, 0, 0, 1], size = n.scale ?? [1, 1, 1];
    if (n.matrix) ({ move, turn, size } = decompose(n.matrix));
    nodes.push({ name: n.name ?? `node ${i}`, parent, move: [...move], turn: [...turn], size: [...size], mesh: n.mesh ?? null });
    for (const c of n.children ?? []) walk(c, me);
  };
  for (const r of scene.nodes) walk(r, -1);

  // Every triangle of every mesh node, grouped by material.
  const groups = new Map(), corners = { pos: [], nrm: [], tan: [], uv: [] };
  let vertexCount = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  nodes.forEach((node, ni) => {
    if (node.mesh === null) return;
    for (const p of json.meshes[node.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) continue;                          // only triangles
      const pos = accessor(p.attributes.POSITION), n = pos.length / 3;
      const nrm = p.attributes.NORMAL !== undefined ? accessor(p.attributes.NORMAL) : null;
      const tan = p.attributes.TANGENT !== undefined ? accessor(p.attributes.TANGENT) : new Float32Array(n * 4);
      const uv = p.attributes.TEXCOORD_0 !== undefined ? accessor(p.attributes.TEXCOORD_0) : new Float32Array(n * 2);
      const idx = p.indices !== undefined ? accessor(p.indices) : Float32Array.from({ length: n }, (_, k) => k);
      const normals = nrm ?? smoothNormals(pos, idx);
      for (let v = 0; v < n; v++) {
        corners.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], ni);
        corners.nrm.push(normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]);
        corners.tan.push(tan[v * 4], tan[v * 4 + 1], tan[v * 4 + 2], tan[v * 4 + 3] || 1);
        corners.uv.push(uv[v * 2], uv[v * 2 + 1]);
      }
      const m = p.material ?? -1;
      if (!groups.has(m)) groups.set(m, []);
      const g = groups.get(m);
      for (let k = 0; k + 2 < idx.length; k += 3) g.push(vertexCount + idx[k], vertexCount + idx[k + 1], vertexCount + idx[k + 2]);
      node.local ??= { lo: [...lo].fill(Infinity), hi: [...hi].fill(-Infinity) };
      for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) { node.local.lo[c] = Math.min(node.local.lo[c], pos[v * 3 + c]); node.local.hi[c] = Math.max(node.local.hi[c], pos[v * 3 + c]); }
      vertexCount += n;
    }
  });

  // Materials, with their textures still as images to decode.
  const materials = [], triangles = [];
  for (const [m, g] of groups) {
    const src = json.materials?.[m] ?? {}, pbr = src.pbrMetallicRoughness ?? {};
    const image = t => t ? imageOf(json, json.textures[t.index].source, viewBytes) : null;
    const orm = pbr.metallicRoughnessTexture, occ = src.occlusionTexture;
    materials.push({
      name: src.name ?? (m < 0 ? 'default' : `material ${m}`),
      firstTriangle: triangles.length / 3, triangleCount: g.length / 3,
      doubleSided: !!src.doubleSided,
      factors: {
        base: pbr.baseColorFactor ?? [1, 1, 1, 1], metalness: pbr.metallicFactor ?? 1, roughness: pbr.roughnessFactor ?? 1,
        emissive: src.emissiveFactor ?? [0, 0, 0], emissiveStrength: src.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1,
        normalScale: src.normalTexture?.scale ?? 1, occlusionStrength: occ?.strength ?? 1,
        occlusionInOrm: !!occ && !!orm && json.textures[occ.index].source === json.textures[orm.index].source,
      },
      images: { BASE: image(pbr.baseColorTexture), ORM: image(orm), BUMP: image(src.normalTexture), LAMP: image(src.emissiveTexture) },
    });
    triangles.push(...g);
  }
  return {
    nodes, materials,
    positions: Float32Array.from(corners.pos), normals: Float32Array.from(corners.nrm),
    tangents: Float32Array.from(corners.tan), uvs: Float32Array.from(corners.uv),
    triangles: Int32Array.from(triangles), vertexCount, triangleCount: triangles.length / 3,
  };
}

/** Load a .glb or .gltf by address, and decode its textures to a power of two, at most `textureSize` pixels a side. */
export async function loadGLTF(url, { textureSize = 1024 } = {}) {
  const href = new URL(url, globalThis.location?.href).href;
  const model = await parseGLTF(new Uint8Array(await defaultFetch(href)), { base: href });
  await decodeTextures(model, textureSize);
  return model;
}

/** Every material's four textures, as tables of colours from 0 to 1. A texture the model doesn't have is one pixel. */
export async function decodeTextures(model, textureSize = 1024) {
  const cache = new Map(), PLAIN = { BASE: [1, 1, 1, 1], ORM: [1, 1, 1, 1], BUMP: [0.5, 0.5, 1, 1], LAMP: [1, 1, 1, 1] };
  for (const m of model.materials) {
    m.maps = {};
    for (const [map, img] of Object.entries(m.images)) {
      if (!img) { m.maps[map] = { w: 1, h: 1, data: Float32Array.from(PLAIN[map]), given: false }; continue; }
      if (!cache.has(img.key)) cache.set(img.key, decode(img, textureSize));
      m.maps[map] = { ...(await cache.get(img.key)), given: true };
    }
  }
  return model;
}

async function decode({ bytes, mime }, most) {
  const blob = new Blob([bytes], { type: mime }), probe = await createImageBitmap(blob);
  // Each side becomes the nearest power of two, at most `most`, so the texture can have smaller copies (mips.js).
  const pow2 = n => Math.min(2 ** Math.floor(Math.log2(most)), 2 ** Math.round(Math.log2(Math.max(1, n))));
  const w = pow2(probe.width), h = pow2(probe.height);
  probe.close?.();
  const bmp = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0); bmp.close?.();
  const px = ctx.getImageData(0, 0, w, h).data, data = new Float32Array(w * h * 4);
  for (let i = 0; i < px.length; i++) data[i] = px[i] / 255;
  return { w, h, data };
}

function imageOf(json, i, viewBytes) {
  const im = json.images[i];
  if (im.bufferView !== undefined) return { key: `view ${im.bufferView}`, bytes: viewBytes(im.bufferView), mime: im.mimeType ?? 'image/png' };
  if (im.uri?.startsWith('data:')) return { key: `image ${i}`, bytes: Uint8Array.from(atob(im.uri.split(',')[1]), c => c.charCodeAt(0)), mime: im.uri.slice(5, im.uri.indexOf(';')) };
  return { key: `image ${i}`, uri: im.uri, get bytes() { throw new Error('Textures in separate files: use a .glb.'); }, mime: im.mimeType };
}

function reader(type) {
  switch (type) {
    case 5120: return (d, o) => d.getInt8(o); case 5121: return (d, o) => d.getUint8(o);
    case 5122: return (d, o) => d.getInt16(o, true); case 5123: return (d, o) => d.getUint16(o, true);
    case 5125: return (d, o) => d.getUint32(o, true); default: return (d, o) => d.getFloat32(o, true);
  }
}

function smoothNormals(pos, idx) {
  const out = new Float32Array(pos.length);
  for (let k = 0; k + 2 < idx.length; k += 3) {
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3];
    const u = [0, 1, 2].map(i => pos[b + i] - pos[a + i]), v = [0, 1, 2].map(i => pos[c + i] - pos[a + i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const p of [a, b, c]) for (let i = 0; i < 3; i++) out[p + i] += n[i];
  }
  for (let p = 0; p < out.length; p += 3) { const l = Math.hypot(out[p], out[p + 1], out[p + 2]) || 1; out[p] /= l; out[p + 1] /= l; out[p + 2] /= l; }
  return out;
}

function decompose(m) {
  const move = [m[12], m[13], m[14]], size = [Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])];
  const r = [m[0] / size[0], m[1] / size[0], m[2] / size[0], m[4] / size[1], m[5] / size[1], m[6] / size[1], m[8] / size[2], m[9] / size[2], m[10] / size[2]];
  const t = r[0] + r[4] + r[8];
  let turn;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; turn = [(r[5] - r[7]) / s, (r[6] - r[2]) / s, (r[1] - r[3]) / s, s / 4]; }
  else if (r[0] > r[4] && r[0] > r[8]) { const s = Math.sqrt(1 + r[0] - r[4] - r[8]) * 2; turn = [s / 4, (r[3] + r[1]) / s, (r[6] + r[2]) / s, (r[5] - r[7]) / s]; }
  else if (r[4] > r[8]) { const s = Math.sqrt(1 + r[4] - r[0] - r[8]) * 2; turn = [(r[3] + r[1]) / s, s / 4, (r[7] + r[5]) / s, (r[6] - r[2]) / s]; }
  else { const s = Math.sqrt(1 + r[8] - r[0] - r[4]) * 2; turn = [(r[6] + r[2]) / s, (r[7] + r[5]) / s, s / 4, (r[1] - r[3]) / s]; }
  return { move, turn, size };
}

async function defaultFetch(url) {
  if (url.startsWith('file:')) { const fs = await import('node:fs/promises'); return (await fs.readFile(new URL(url))).buffer; }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status} ${r.statusText}`);
  return r.arrayBuffer();
}
