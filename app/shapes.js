// Every shape in Tupleton, as faceted models. A part is a handful of points and a paint; the part is
// the smallest solid that holds them all (its convex hull), so every face is flat and points out. A
// shape stands on y = 0 with its middle at x = z = 0. The hull and the tables are Ferrite's
// (cobolverse/ferrite, app/models.js): the shapes are this town's.
//
// A paint is a number PAINT.cob understands:
//   1 enamel, in the actor's colour   2 dark steel      3 glass       4 a lamp, in the actor's colour
//   5 bare steel                      6 a storey, with eight windows lit by eight line pointers
//   7 roof                            8 cream           9 stone       10 bark       11 leaves
//  12 sleepers                       13 copper         14 brick      15 the clock's face  16 plinth

export const KIND = {
  STOREY: 1, ROOF: 2, TRUNK: 3, CANOPY: 4, RAIL: 5, WAGON: 6, ENGINE: 7, TOWER: 8, LAMP: 9, CLOCK: 10, DEPOT: 11,
  PLINTH: 12, QUAY: 13, BOLLARD: 14, KNOT: 15,
};

/* ---- the convex hull of a few points: try every plane through three of them */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function hull(points) {
  const faces = new Map(), n = points.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let nv = cross(sub(points[j], points[i]), sub(points[k], points[i]));
    const len = Math.hypot(...nv);
    if (len < 1e-7) continue;
    nv = nv.map((v) => v / len);
    let d = dot(nv, points[i]), above = 0, below = 0;
    for (const p of points) { const s = dot(nv, p) - d; if (s > 1e-5) above++; else if (s < -1e-5) below++; }
    if (above && below) continue;
    if (above) { nv = nv.map((v) => -v); d = -d; }
    const key = [...nv, d].map((v) => Math.round(v * 1e4)).join();
    if (!faces.has(key)) faces.set(key, { nv, on: points.filter((p) => Math.abs(dot(nv, p) - d) <= 1e-5) });
  }
  const tris = [];
  for (const { nv, on } of faces.values()) {
    const ring = [...new Map(on.map((p) => [p.map((v) => v.toFixed(5)).join(), p])).values()];
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length, s[2] + p[2] / ring.length], [0, 0, 0]);
    const u = sub(ring[0], c), ul = Math.hypot(...u) || 1, uu = u.map((v) => v / ul), vv = cross(nv, uu);
    ring.sort((a, b) => Math.atan2(dot(sub(a, c), vv), dot(sub(a, c), uu)) - Math.atan2(dot(sub(b, c), vv), dot(sub(b, c), uu)));
    for (let t = 1; t + 1 < ring.length; t++) {
      const tri = [ring[0], ring[t], ring[t + 1]];
      if (dot(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])), nv) < 0) tri.reverse();
      tris.push(tri);
    }
  }
  return tris;
}

/* ---- ways to make points */
const box = (x, y, z, w, h, d) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [x + a * w / 2, y + b * h / 2, z + c * d / 2])));
/** A box standing on y. */
const slab = (x, y, z, w, h, d) => box(x, y + h / 2, z, w, h, d);
/** A flat ring of `n` points at height y round (cx, cz). */
const flat = (n, r, y, cx = 0, cz = 0, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; });
/** An upright prism of n sides from y0 to y1, r at the bottom and r1 at the top. */
const prism = (n, r, y0, y1, { x = 0, z = 0, r1 = r, turn = Math.PI / n } = {}) => [...flat(n, r, y0, x, z, turn), ...flat(n, r1, y1, x, z, turn)];
const part = (paint, pts, shade = 1) => ({ paint, pts, shade });
/** A wheel: a disc of radius r round (x, y), facing along z, 0.05 thick. */
const wheel = (r, x, y, z) => [-0.025, 0.025].flatMap((dz) => Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + dz]; }));
/** An icosphere: a ball of flat faces, `level` times divided, given as triangles. */
function ball(r, level, [cx, cy, cz] = [0, 0, 0]) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (p) => { const l = Math.hypot(...p); return p.map((x) => x / l); };
  v = v.map(norm);
  for (let k = 0; k < level; k++) {
    const mid = new Map(), next = [];
    const m = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(key)) { v.push(norm(v[a].map((x, i) => (x + v[b][i]) / 2))); mid.set(key, v.length - 1); } return mid.get(key); };
    for (const [a, b, c] of f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = next;
  }
  // wound so that each face's normal points out
  return f.map((tri) => tri.map((i) => [v[i][0] * r + cx, v[i][1] * r + cy, v[i][2] * r + cz])).map((tri) => {
    const n = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])), c = tri.reduce((s, p) => s.map((x, k) => x + p[k] / 3), [0, 0, 0]);
    return dot(n, sub(c, [cx, cy, cz])) < 0 ? [tri[0], tri[2], tri[1]] : tri;
  });
}
const tris = (paint, list, shade = 1) => ({ paint, tris: list, shade });

/** A storey's size: PAINT.cob's STOREY finds its windows by these. */
export const STOREY_W = 0.8, STOREY_H = 0.34;
/** A WAL wagon's length along the line. */
export const WAGON_LONG = 0.62;

const SHAPES = {
  // A storey of a heap page: eight windows, two to a side, painted by PAINT.cob.
  [KIND.STOREY]: [part(6, slab(0, 0, 0, STOREY_W, STOREY_H, STOREY_W))],
  // The roof over the last storey: tar, a stair head and a vent pipe.
  [KIND.ROOF]: [
    part(7, slab(0, 0, 0, 0.88, 0.06, 0.88)),
    part(16, slab(0.2, 0.06, -0.18, 0.22, 0.13, 0.2)),
    part(2, prism(6, 0.025, 0.06, 0.26, { x: -0.26, z: 0.24 })),
  ],
  // A B-tree's trunk: one length to a level of the tree.
  [KIND.TRUNK]: [part(10, prism(7, 0.12, 0, 0.62, { r1: 0.1 }))],
  // A leaf page of a B-tree: a ball of leaves.
  [KIND.CANOPY]: [tris(11, ball(0.3, 1, [0, 0.3, 0]))],
  // A length of track: two rails on four sleepers, along x.
  [KIND.RAIL]: [
    ...[-0.375, -0.125, 0.125, 0.375].map((x) => part(12, slab(x, 0, 0, 0.12, 0.04, 0.62))),
    part(5, slab(0, 0.04, -0.18, 1.0, 0.05, 0.04)), part(5, slab(0, 0.04, 0.18, 1.0, 0.05, 0.04)),
  ],
  // A wagon of the WAL train, one to a record, in its resource manager's colour.
  [KIND.WAGON]: [
    part(1, slab(0, 0.13, 0, WAGON_LONG - 0.08, 0.26, 0.42)),
    part(2, slab(0, 0.06, 0, WAGON_LONG - 0.02, 0.07, 0.38)),
    ...[-0.18, 0.18].flatMap((x) => [-0.2, 0.2].map((z) => part(2, wheel(0.07, x, 0.07, z)))),
  ],
  // The engine that pulls them: a boiler, a cab and a stack.
  [KIND.ENGINE]: [
    part(2, slab(0, 0.06, 0, 0.9, 0.08, 0.42)),
    part(1, [...flat(10, 0.17, 0, 0, 0).map(([x, , z]) => [-0.42, 0.3 + x, z]), ...flat(10, 0.17, 0, 0, 0).map(([x, , z]) => [0.12, 0.3 + x, z])]),
    part(1, slab(0.3, 0.1, 0, 0.3, 0.46, 0.44)),
    part(2, slab(0.3, 0.56, 0, 0.36, 0.05, 0.5)),
    part(2, prism(8, 0.05, 0.45, 0.66, { x: -0.3 })),
    part(4, slab(-0.47, 0.25, 0, 0.03, 0.1, 0.1)),
  ],
  // The ledger tower, pg_xact: a stone shaft; its lamps are glows.
  [KIND.TOWER]: [part(9, prism(8, 0.55, 0, 4.2, { r1: 0.42 })), part(7, prism(8, 0.62, 4.2, 4.45)), part(13, [...flat(8, 0.5, 4.45), [0, 5.3, 0]])],
  // A lamp of the ledger, one to a transaction.
  [KIND.LAMP]: [part(4, slab(0, 0, 0, 0.16, 0.16, 0.16))],
  // The checkpoint clock: a tower with a face on each side.
  [KIND.CLOCK]: [
    part(14, slab(0, 0, 0, 1.2, 4.0, 1.2)),
    part(9, slab(0, 4.0, 0, 1.36, 1.3, 1.36)),
    part(13, [...[-1, 1].flatMap((a) => [-1, 1].map((b) => [a * 0.72, 5.3, b * 0.72])), [0, 6.3, 0]]),
    ...[[0, 0.69], [0.69, 0], [0, -0.69], [-0.69, 0]].map(([x, z]) => part(15, x ? slab(x, 4.1, 0, 0.02, 1.0, 1.0) : slab(0, 4.1, z, 1.0, 1.0, 0.02))),
  ],
  // pg_wal: the goods shed where the line ends, and its roof.
  [KIND.DEPOT]: [
    part(14, slab(0, 0, 0, 3.2, 1.5, 2.0)),
    part(7, [...box(0, 1.5, 0, 3.4, 0.02, 2.2), [-1.7, 2.3, 0], [1.7, 2.3, 0]]),
    part(3, slab(0, 0.05, 1.005, 1.2, 1.1, 0.02)),
  ],
  // A plinth under a district's sign (the sign itself is the page's).
  [KIND.PLINTH]: [part(16, slab(0, 0, 0, 0.5, 0.3, 0.5))],
  // A length of the quay along the water.
  [KIND.QUAY]: [part(9, slab(0, -0.4, 0, 1.0, 0.42, 1.0))],
  // A bollard on the quay.
  [KIND.BOLLARD]: [part(2, prism(8, 0.08, 0, 0.22, { r1: 0.1 }))],
  // Where a HOT chain's redirect points: a small lantern.
  [KIND.KNOT]: [part(4, slab(0, 0, 0, 0.1, 0.1, 0.1))],
};

/** Every shape's triangles: { kind: [[a, b, c, paint, shade]] }. */
export function shapes() {
  const out = {};
  for (const [kind, parts] of Object.entries(SHAPES)) out[kind] = parts.flatMap(({ paint, pts, tris: given, shade }) => (given ?? hull(pts)).map((t) => [...t, paint, shade]));
  return out;
}

/** The shapes as the tables CRAFT.cob reads: CORNERS holds x, y, z and the paint of every corner,
 *  FACES each corner's normal and its shade, and RANGES each shape's first corner, how many, and how far it reaches. */
export const WIDE = 1024;
export function shapeTables() {
  const all = shapes(), kinds = Object.keys(all).map(Number).sort((a, b) => a - b);
  const total = kinds.reduce((n, k) => n + all[k].length * 3, 0), rows = Math.ceil(total / WIDE);
  const corners = new Float32Array(rows * WIDE * 4), faces = new Float32Array(rows * WIDE * 4);
  const most = Math.max(...kinds) + 1, ranges = new Float32Array(most * 4), info = {};
  let i = 0;
  for (const k of kinds) {
    const first = i;
    let r = 0;
    for (const [a, b, c, paint, shade] of all[k]) {
      const n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n) || 1;
      for (const p of [a, b, c]) {
        corners.set([p[0], p[1], p[2], paint], i * 4);
        faces.set([n[0] / l, n[1] / l, n[2] / l, shade], i * 4);
        r = Math.max(r, Math.hypot(...p));
        i++;
      }
    }
    ranges.set([first, i - first, r, 0], k * 4);
    info[k] = { first, count: i - first, radius: r };
  }
  return { corners, faces, ranges, rows, kinds: most, info, total };
}
