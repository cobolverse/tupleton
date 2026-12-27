// town.js: where everything stands. The model is what the worker read from the data directory
// (worker.js); the town is where each table's pages, each index, the WAL line and the towers go on
// a 96 by 96 grid of tiles. Nothing here draws: render.js does, from this.
//
//   a table        a district: a lot to a page, eight lots to a row, a house on each page that
//                  holds anything, a storey to every eight line pointers
//   an index       a tree at the district's east edge: a length of trunk to a level, a ball of
//                  leaves to a leaf page
//   the catalogs   the old town in the north-west: pg_class, pg_attribute and the rest, in stone
//   pg_wal         the goods shed at the east end of the line along the harbour
//   pg_xact        the ledger tower: a lamp to a transaction
//   pg_control     the clock tower: the minute of the last checkpoint

export const SIZE = 96;
export const ROW = 8;                 // lots to a row of a district
export const MOST_PAGES = 160;        // the most pages a district shows
export const RAIL_Z = 82, QUAY_Z = 85, WATER_Z = 86;
export const DEPOT = { x: 86, z: 79.5 }, LEDGER = { x: 7, z: 78.5 }, CLOCK = { x: 13, z: 78.5 };
const TOP = 3, LEFT = 3, FIRST = 20, RIGHT = SIZE - 3, BOTTOM = RAIL_Z - 3;

/** A plaster colour for a table, by its name: warm, light, never two alike side by side. */
const PLASTER = [[0.86, 0.72, 0.56], [0.72, 0.8, 0.84], [0.88, 0.8, 0.62], [0.78, 0.66, 0.74], [0.7, 0.82, 0.7], [0.9, 0.66, 0.58],
  [0.8, 0.78, 0.86], [0.92, 0.86, 0.74], [0.66, 0.74, 0.82], [0.84, 0.74, 0.66]];
const STONE = [[0.62, 0.6, 0.58], [0.56, 0.58, 0.62], [0.6, 0.58, 0.54], [0.58, 0.56, 0.6]];
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * Lay the town out. Returns { tiles: Float32Array (TILES' TOWN-MAP), districts, lotAt(x, z) }:
 * each district has its relation, its place (x, z, w, h in tiles), its colour, and each page's lot.
 */
export function layout(model) {
  const tiles = new Float32Array(SIZE * SIZE * 4);
  const set = (x, z, k, v) => { if (x >= 0 && z >= 0 && x < SIZE && z < SIZE) tiles[(z * SIZE + x) * 4 + k] = v; };
  // the harbour and the quay, the rail bed
  for (let z = WATER_Z; z < SIZE; z++) for (let x = 0; x < SIZE; x++) set(x, z, 2, 1);
  for (let x = 0; x < SIZE; x++) { set(x, RAIL_Z, 3, 1); set(x, RAIL_Z + 1, 3, 1); set(x, QUAY_Z, 1, 1); }
  // the square by the towers
  for (let z = RAIL_Z - 6; z < RAIL_Z; z++) for (let x = 3; x < 18; x++) set(x, z, 1, 1);

  const tables = model.relations.filter((r) => r.kind === "r" || r.kind === "m" || r.kind === "t");
  const indexes = model.relations.filter((r) => r.kind === "i");
  const byTable = new Map();
  for (const i of indexes) { if (!byTable.has(i.table)) byTable.set(i.table, []); byTable.get(i.table).push(i); }
  // the old town first, then the tables in the order they were made (their oids)
  const order = [...tables.filter((t) => t.catalog), ...tables.filter((t) => !t.catalog).sort((a, b) => a.oid - b.oid)];
  const districts = [];
  // Shelves of districts, from the square by the line northward: each district stands with its
  // south edge on the shelf's line, and the next shelf starts north of the tallest.
  // (the first shelf starts east of the square)
  let x = FIRST, base = BOTTOM, shelf = 0;
  for (const rel of order) {
    const shown = Math.min(rel.pages.length, MOST_PAGES), rows = Math.max(1, Math.ceil(shown / ROW));
    const trees = byTable.get(rel.oid) ?? [];
    const w = ROW + (trees.length ? 1 + 2 * trees.length : 0), h = Math.max(rows, trees.length ? 2 : 1);
    if (x + w > RIGHT) { x = LEFT; base -= shelf + 2; shelf = 0; }
    const z = base - h;
    if (z < TOP) break;                 // no more room: the rest are left out, and say so
    const palette = rel.catalog ? STONE : PLASTER, tint = palette[hash(rel.name) % palette.length];
    const d = { rel, x, z, w, h, tint, lots: [], trees: [], more: rel.pages.length - shown };
    for (let p = 0; p < shown; p++) {
      const lx = x + (p % ROW), lz = z + Math.floor(p / ROW), page = rel.pages[p];
      d.lots.push({ x: lx, z: lz, page: p });
      set(lx, lz, 0, page.isNew ? 0.02 : 0.05 + 0.95 * Math.min(1, 1 - page.free / 8168));
    }
    trees.forEach((ix, k) => d.trees.push({ rel: ix, x: x + ROW + 1 + 2 * k + 0.5, z: z + Math.min(h, 2) / 2 }));
    // the street round the district
    for (let sx = x - 1; sx <= x + w; sx++) { set(sx, z - 1, 1, 1); set(sx, z + h, 1, 1); }
    for (let sz = z - 1; sz <= z + h; sz++) { set(x - 1, sz, 1, 1); set(x + w, sz, 1, 1); }
    districts.push(d);
    x += w + 2; shelf = Math.max(shelf, h);
  }
  // what the camera should take in: the districts, the square and the line
  const bounds = { x0: Math.min(LEFT + 1, ...districts.map((d) => d.x)), x1: Math.max(...districts.map((d) => d.x + d.w), 24), z0: Math.min(...districts.map((d) => d.z), BOTTOM - 8), z1: RAIL_Z + 2 };
  const left = order.length - districts.length;
  const lots = new Map();
  for (const d of districts) for (const l of d.lots) lots.set(`${l.x},${l.z}`, { district: d, ...l });
  return { tiles, districts, left, bounds, lotAt: (tx, tz) => lots.get(`${tx},${tz}`) ?? null, find: (filenode) => districts.find((d) => d.rel.filenode === filenode) };
}

/** The world point at the middle of tile (x, z). */
export const world = (x, z) => [x - SIZE / 2 + 0.5, 0, z - SIZE / 2 + 0.5];
/** The tile under a world point. */
export const tileOf = (wx, wz) => [Math.floor(wx + SIZE / 2), Math.floor(wz + SIZE / 2)];

/** The colour of a WAL record's wagon: by its resource manager. */
export const RM_COLOUR = {
  Heap: [0.85, 0.45, 0.2], Heap2: [0.9, 0.62, 0.25], Btree: [0.3, 0.62, 0.32], Transaction: [0.25, 0.45, 0.8], XLOG: [0.55, 0.55, 0.6],
  Storage: [0.62, 0.4, 0.7], CLOG: [0.3, 0.7, 0.8], Standby: [0.45, 0.5, 0.55], Database: [0.75, 0.3, 0.35], RelMap: [0.7, 0.7, 0.35], Sequence: [0.8, 0.75, 0.5],
};
export const rmColour = (rm) => RM_COLOUR[rm] ?? [0.6, 0.58, 0.54];
/** The ledger's colours: in progress, committed, aborted, sub-committed. */
export const XACT_COLOUR = [[1.0, 0.7, 0.2], [0.35, 1.0, 0.45], [1.0, 0.22, 0.15], [0.4, 0.8, 1.0]];
