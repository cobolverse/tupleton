// db.js: PostgreSQL, compiled to COBOL and then to WebAssembly, and its data directory: a tree of
// files in memory. It runs the stand-alone backend once for each batch of SQL, and after each run
// reads the files back into a model of the town: every page of every table and index, the commit
// log, the WAL this run wrote, and pg_control. The page runs it in a worker (worker.js); the tests
// run it in node.
import { unpack } from "./pack.js";
import { runPostgres, furnish } from "./pg.js";
import { readHeap, readBtree, readWal, readControl, xactStatus, tupleDetail, pageHeader, linePointers, lsnText, BLCKSZ } from "./pages.js";

/** What the town shows of the catalogs: the ones a CREATE TABLE writes to. */
const OLD_TOWN = ["pg_class", "pg_attribute", "pg_type", "pg_depend", "pg_index", "pg_namespace"];
// Asked after every batch, so the town knows each relation's file. Its own result is left out of
// the answers, and so is anything it writes (it writes nothing: it only reads).
const CATALOG_SQL = `SELECT /* tupleton */ c.oid, pg_relation_filenode(c.oid) AS filenode, c.relname, c.relkind, n.nspname,
  coalesce(i.indrelid, 0) AS indrelid, coalesce(am.amname, '') AS am,
  (SELECT oid FROM pg_database WHERE datname = current_database()) AS db
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_index i ON i.indexrelid = c.oid LEFT JOIN pg_am am ON am.oid = c.relam
WHERE c.relkind IN ('r', 'i', 'm') AND c.relpersistence = 'p'
  AND (n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast') OR c.relname IN (${OLD_TOWN.map((n) => `'${n}'`).join(", ")}))
ORDER BY c.oid`;

/** A database: `module` is the compiled WebAssembly, `packBytes` the packed data directory. */
export async function openDb(module, packBytes, { onTick = null } = {}) {
  const tree = furnish(await unpack(packBytes));
  let walEnd = 0n;
  const files = (dir) => { const d = tree.find(dir); return d && d.kind === "dir" ? [...d.kids].filter(([, n]) => n.kind === "file").map(([k, n]) => [k, n.data.subarray(0, n.size)]) : []; };
  const xactOf = (name) => tree.read(`data/pg_xact/${name}`);

  /** Read the data directory into the town's model. `before` is what pg_control said before the run. */
  function survey(catalog, before) {
    const ctl = readControl(tree.read("data/global/pg_control"));
    const db = catalog.length ? +catalog[0][7] : 5;
    const since = before ? before.nextXid : Infinity;
    const relations = catalog.map(([oid, filenode, name, kind, schema, indrelid, am]) => {
      const rel = { oid: +oid, filenode: +filenode, name, kind, schema, table: +indrelid, am, catalog: schema === "pg_catalog" };
      const file = tree.read(`data/base/${db}/${filenode}`) ?? new Uint8Array(0);
      rel.bytes = file.length;
      if (kind === "i") { rel.tree = am === "btree" ? readBtree(file) : null; rel.pages = []; rel.pageCount = file.length / BLCKSZ; }
      else rel.pages = readHeap(file, xactOf, since);
      rel.hasVm = !!tree.read(`data/base/${db}/${filenode}_vm`);
      rel.hasFsm = !!tree.read(`data/base/${db}/${filenode}_fsm`);
      return rel;
    });
    // the last 48 transactions, and which of them this run began
    const xacts = [];
    for (let xid = Math.max(3, ctl.nextXid - 48); xid < ctl.nextXid; xid++) xacts.push({ xid, status: xactStatus(xactOf, xid), fresh: before ? xid >= before.nextXid : false });
    // this run's WAL: every record after where the last run ended
    const segs = files("data/pg_wal").filter(([n]) => /^[0-9A-F]{24}$/.test(n)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    // (the start of a very big run's WAL can be recycled by its own checkpoint: then the town
    // shows what is left of it)
    let all = readWal(segs, 1 << 20, walEnd);
    if (!all.length) all = readWal(segs, 1 << 20, 0n).filter((r) => r.lsn >= walEnd);
    const end = all.length ? all[all.length - 1].lsn + BigInt(all[all.length - 1].len) : walEnd;
    const byFile = new Map(relations.map((r) => [r.filenode, r]));
    const wal = all.map((r) => ({ lsn: lsnText(r.lsn), rm: r.rm, xid: r.xid, len: r.len, info: r.info,
      blocks: r.blocks.filter((b) => b.rel && b.fork === 0).map((b) => ({ filenode: b.rel[2], block: b.block, image: b.image, known: byFile.has(b.rel[2]) })) }));
    const walBytes = Number(end - walEnd);
    walEnd = end;
    return { db, ctl: { ...ctl, systemId: String(ctl.systemId), checkPoint: lsnText(ctl.checkPoint), redo: lsnText(ctl.redo) }, relations, xacts, wal, walBytes,
      files: tree.files ? [...tree.files()].length : 0 };
  }

  async function run({ sql, quiet = false }) {
    const before = readControl(tree.read("data/global/pg_control"));
    const r = await runPostgres({ module, tree, onTick, sql: `${sql.trim().replace(/;?\s*$/, ";")}\n\n${CATALOG_SQL};` });
    const cat = r.results.findLast((x) => x.sql.includes("/* tupleton */"));
    const results = r.results.filter((x) => x !== cat && x.sql.trim() !== "");
    const model = survey(cat?.rows ?? [], quiet ? null : before);
    const log = r.lines.filter(([fd, l]) => fd === 2 && !/^(LOG|STATEMENT):/.test(l) && l.trim()).map(([, l]) => l);
    return { results, model, ms: r.ms, code: r.code, log, wasiCalls: Object.fromEntries(r.wasi.calls) };
  }

  /** One page, decoded for the inspector. */
  function inspect({ db, filenode, page }) {
    const file = tree.read(`data/base/${db}/${filenode}`);
    if (!file || (page + 1) * BLCKSZ > file.length) return null;
    const h = pageHeader(file, page * BLCKSZ), lps = linePointers(file, page * BLCKSZ);
    const items = lps.slice(0, 300).map((lp, i) => {
      const d = tupleDetail(file, page, i + 1);
      return d && d.xmin !== undefined ? { lp, xmin: d.xmin, xmax: d.xmax, ctid: d.ctid, infomask: d.infomask, infomask2: d.infomask2, natts: d.natts, hot: d.hotUpdated, heapOnly: d.heapOnly, xminStatus: xactStatus(xactOf, d.xmin), xmaxStatus: d.xmax ? xactStatus(xactOf, d.xmax) : null, len: lp.len } : { lp };
    });
    const head = Array.from(file.subarray(page * BLCKSZ, page * BLCKSZ + 24));
    return { header: { ...h, lsn: lsnText(h.lsn) }, items, head };
  }


  const segs = files("data/pg_wal").filter(([n]) => /^[0-9A-F]{24}$/.test(n)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const recs = readWal(segs, 1 << 20, 0n);
  walEnd = recs.length ? recs[recs.length - 1].lsn + BigInt(recs[recs.length - 1].len) : 0n;
  return { tree, run, inspect, survey: () => survey([], null) };
}
