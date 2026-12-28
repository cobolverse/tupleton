// Mipmaps, as tables COBOL can read. A texture's smaller copies, each half the size of the one before, are
// laid out beside it in one table, the way a print shop lays out a sheet: the full size on the left, and the
// halves stacked down the right. MIPS.cpy picks the copy whose texels are about a pixel apart, and blends two.
// And each corner gets its texel rate: how many texture units one unit of the model's surface covers there,
// which tells MIPS how far apart the texels are on the screen.

const pow2 = n => n > 0 && (n & (n - 1)) === 0;
const chains = new WeakMap();

/** A map { w, h, data } with its smaller copies beside it: { w, h, levels, wide, data }, where wide is the
 *  table's width. A map that isn't a power of two on both sides, or is one texel, keeps one level. */
export function mipChain(map) {
  if (chains.has(map.data)) return { ...map, ...chains.get(map.data) };
  const { w, h, data } = map;
  let out;
  if (!pow2(w) || !pow2(h) || w * h === 1) out = { levels: 1, wide: w, data };
  else {
    const levels = 1 + Math.log2(Math.min(w, h)), wide = w + w / 2, atlas = new Float32Array(wide * h * 4);
    let cur = new Uint8Array(w * h * 4), cw = w, ch = h;
    for (let i = 0; i < cur.length; i++) cur[i] = Math.round(data[i] * 255);
    const put = (x0, y0) => { for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) for (let c = 0; c < 4; c++) atlas[((y0 + y) * wide + x0 + x) * 4 + c] = cur[(y * cw + x) * 4 + c] / 255; };
    put(0, 0);
    for (let l = 1; l < levels; l++) {
      const nw = cw / 2, nh = ch / 2, next = new Uint8Array(nw * nh * 4);
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 4; c++) {
        const at = (yy, xx) => cur[(yy * cw + xx) * 4 + c];
        next[(y * nw + x) * 4 + c] = Math.round((at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1)) / 4);
      }
      cur = next; cw = nw; ch = nh;
      put(w, h - (h >> (l - 1)));
    }
    out = { levels, wide, data: atlas };
  }
  chains.set(map.data, out);
  return { ...map, ...out };
}

/** For each corner, texture units for each unit of surface around it: the square root of the texture's area
 *  over the surface's, over the triangles that meet there. `positions` are four to a corner, `uvs` two. */
export function texelRates(positions, uvs, triangles) {
  const n = uvs.length / 2, uvArea = new Float64Array(n), area = new Float64Array(n);
  for (let t = 0; t + 2 < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t], triangles[t + 1], triangles[t + 2]];
    const p = i => [positions[i * 4], positions[i * 4 + 1], positions[i * 4 + 2]], q = i => [uvs[i * 2], uvs[i * 2 + 1]];
    const [pa, pb, pc] = [p(a), p(b), p(c)], u = [0, 1, 2].map(k => pb[k] - pa[k]), v = [0, 1, 2].map(k => pc[k] - pa[k]);
    const s = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    const [qa, qb, qc] = [q(a), q(b), q(c)], st = Math.abs((qb[0] - qa[0]) * (qc[1] - qa[1]) - (qc[0] - qa[0]) * (qb[1] - qa[1])) / 2;
    for (const i of [a, b, c]) { area[i] += s; uvArea[i] += st; }
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = area[i] > 0 ? Math.sqrt(uvArea[i] / area[i]) : 0;
  return out;
}
