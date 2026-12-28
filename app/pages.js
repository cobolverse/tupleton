// pages.js: PostgreSQL's files, read as PostgreSQL wrote them. Nothing here asks the server
// anything: the town is drawn from the bytes in the data directory, after each run.
//
//   heap pages   (base/<db>/<relfilenode>): the page header, the line pointers, and each
//                tuple's header (xmin, xmax, ctid, infomask)
//   B-tree pages (an index's file): the meta page, each page's level, its siblings, its items
//   pg_xact      two bits a transaction: in progress, committed, aborted, sub-committed
//   pg_wal       the records, each with its resource manager, transaction, the blocks it
//                touched, and its CRC, checked
//   pg_control   the last checkpoint, and the next transaction id
//
// The layouts are wasm32's, which is what the COBOL was translated from: 4-byte pointers,
// 8-byte alignment for 64-bit values (MAXALIGN 8), little-endian, 8 KB blocks.

export const BLCKSZ = 8192;
const MAXALIGN = (n) => (n + 7) & ~7;

/** Line pointer flags. */
export const LP = { UNUSED: 0, NORMAL: 1, REDIRECT: 2, DEAD: 3 };
/** t_infomask and t_infomask2 bits. */
const XMIN_COMMITTED = 0x0100, XMIN_INVALID = 0x0200, XMAX_COMMITTED = 0x0400, XMAX_INVALID = 0x0800;
const XMAX_LOCK_ONLY = 0x0080, XMAX_IS_MULTI = 0x1000, HOT_UPDATED = 0x4000, HEAP_ONLY = 0x8000;
/** What a tuple is, for the town: the window it lights. */
export const TUPLE = { NONE: 0, LIVE: 1, DEAD: 2, NEW: 3, REDIRECT: 4, GONE: 5, FROZEN: 6 };

/** The 24-byte header every page starts with. */
export function pageHeader(b, at = 0) {
  const v = new DataView(b.buffer, b.byteOffset + at, BLCKSZ);
  return {
    lsn: (BigInt(v.getUint32(0, true)) << 32n) | BigInt(v.getUint32(4, true)),
    checksum: v.getUint16(8, true), flags: v.getUint16(10, true),
    lower: v.getUint16(12, true), upper: v.getUint16(14, true), special: v.getUint16(16, true),
    version: v.getUint16(18, true) & 0xff, pageSize: v.getUint16(18, true) & 0xff00, pruneXid: v.getUint32(20, true),
    isNew: v.getUint16(14, true) === 0,
  };
}

/** The line pointers of the page at `at`: { off, flags, len }. */
export function linePointers(b, at = 0) {
  const h = pageHeader(b, at), out = [];
  if (h.isNew) return out;
  const v = new DataView(b.buffer, b.byteOffset + at, BLCKSZ);
  for (let p = 24; p + 4 <= h.lower; p += 4) {
    const w = v.getUint32(p, true);
    out.push({ off: w & 0x7fff, flags: (w >>> 15) & 3, len: w >>> 17 });
  }
  return out;
}

/** A heap tuple's header, at byte `off` of the page at `at`. */
export function tupleHeader(b, at, off) {
  const v = new DataView(b.buffer, b.byteOffset + at + off, 24);
  return {
    xmin: v.getUint32(0, true), xmax: v.getUint32(4, true), cid: v.getUint32(8, true),
    ctid: [(v.getUint16(12, true) << 16) | v.getUint16(14, true), v.getUint16(16, true)],
    infomask2: v.getUint16(18, true), infomask: v.getUint16(20, true), hoff: v.getUint8(22),
  };
}

/** Commit status from pg_xact: 0 in progress, 1 committed, 2 aborted, 3 sub-committed. */
export function xactStatus(xact, xid) {
  if (xid === 2) return 1;            // FrozenTransactionId
  if (xid < 3) return xid === 1 ? 1 : 2;  // Bootstrap is committed, Invalid is not
  const byte = xid >>> 2, seg = Math.floor(byte / (32 * BLCKSZ)), name = seg.toString(16).toUpperCase().padStart(4, "0");
  const f = xact(name);
  if (!f) return 0;
  const i = byte % (32 * BLCKSZ);
  return i < f.length ? (f[i] >> ((xid & 3) * 2)) & 3 : 0;
}

/**
 * A heap relation's pages, each with a state for every line pointer. `xact(name)` gives a
 * pg_xact segment's bytes; `since` is the next transaction id before this run, so what this
 * run wrote can be told apart (TUPLE.NEW).
 */
export function readHeap(file, xact, since = Infinity) {
  const pages = [];
  for (let at = 0; at + BLCKSZ <= file.length; at += BLCKSZ) {
    const h = pageHeader(file, at), lps = linePointers(file, at), states = new Uint8Array(lps.length);
    let live = 0, dead = 0, fresh = 0, hot = 0, used = 0;
    lps.forEach((lp, i) => {
      if (lp.flags === LP.UNUSED) { states[i] = TUPLE.NONE; return; }
      if (lp.flags === LP.REDIRECT) { states[i] = TUPLE.REDIRECT; return; }
      if (lp.flags === LP.DEAD) { states[i] = TUPLE.GONE; dead++; return; }
      used++;
      const t = tupleHeader(file, at, lp.off), m = t.infomask;
      const frozen = (m & (XMIN_COMMITTED | XMIN_INVALID)) === (XMIN_COMMITTED | XMIN_INVALID);
      const xminOk = frozen || (m & XMIN_COMMITTED) || (!(m & XMIN_INVALID) && xactStatus(xact, t.xmin) === 1);
      const xmaxLive = (m & XMAX_INVALID) || (m & XMAX_LOCK_ONLY) || (m & XMAX_IS_MULTI) || t.xmax === 0 ||
        (!(m & XMAX_COMMITTED) && xactStatus(xact, t.xmax) !== 1);
      if (t.infomask2 & (HOT_UPDATED | HEAP_ONLY)) hot++;
      if (!xminOk) { states[i] = TUPLE.DEAD; dead++; }
      else if (!xmaxLive) { states[i] = TUPLE.DEAD; dead++; }
      else if (t.xmin >= since && !frozen) { states[i] = TUPLE.NEW; fresh++; live++; }
      else { states[i] = frozen ? TUPLE.FROZEN : TUPLE.LIVE; live++; }
    });
    pages.push({ lsn: h.lsn, lower: h.lower, upper: h.upper, free: h.isNew ? BLCKSZ : h.upper - h.lower, isNew: h.isNew,
      allVisible: !!(h.flags & 0x0004), states, live, dead, fresh, hot, used });
  }
  return pages;
}

/** One tuple, all of it: for the inspector. */
export function tupleDetail(file, page, item) {
  const at = page * BLCKSZ, lp = linePointers(file, at)[item - 1];
  if (!lp) return null;
  if (lp.flags !== LP.NORMAL) return { lp };
  const t = tupleHeader(file, at, lp.off);
  return { lp, ...t, natts: t.infomask2 & 0x07ff, hotUpdated: !!(t.infomask2 & HOT_UPDATED), heapOnly: !!(t.infomask2 & HEAP_ONLY),
    data: file.subarray(at + lp.off + t.hoff, at + lp.off + lp.len) };
}

/** A B-tree: its meta page (root, levels) and each page's level, flags and item count. */
export function readBtree(file) {
  if (file.length < BLCKSZ) return null;
  const mv = new DataView(file.buffer, file.byteOffset + 24, 32);
  if (mv.getUint32(0, true) !== 0x053162) return null;
  const meta = { version: mv.getUint32(4, true), root: mv.getUint32(8, true), level: mv.getUint32(12, true) };
  const pages = [];
  for (let at = BLCKSZ; at + BLCKSZ <= file.length; at += BLCKSZ) {
    const h = pageHeader(file, at);
    if (h.isNew) { pages.push({ isNew: true }); continue; }
    const sv = new DataView(file.buffer, file.byteOffset + at + h.special, 16);
    const flags = sv.getUint16(12, true), lps = linePointers(file, at);
    const leaf = !!(flags & 1);
    // a page with a right sibling keeps its high key in item 1
    const next = sv.getUint32(4, true);
    pages.push({ prev: sv.getUint32(0, true), next, level: sv.getUint32(8, true), flags, leaf, root: !!(flags & 2),
      deleted: !!(flags & 4), items: lps.length - (next ? 1 : 0), dead: lps.filter((l) => l.flags === LP.DEAD).length, free: h.upper - h.lower });
  }
  return { meta, pages };
}

/* ---- WAL */
export const RMGR = ["XLOG", "Transaction", "Storage", "CLOG", "Database", "Tablespace", "MultiXact", "RelMap", "Standby", "Heap2", "Heap",
  "Btree", "Hash", "Gin", "Gist", "Sequence", "SPGist", "BRIN", "CommitTs", "ReplicationOrigin", "Generic", "LogicalMessage"];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0x82f63b78 : c >>> 1; t[i] = c >>> 0; }
  return t;
})();
function crc32c(crc, b, from, to) { for (let i = from; i < to; i++) crc = CRC_TABLE[(crc ^ b[i]) & 0xff] ^ (crc >>> 8); return crc; }

/**
 * Every record in the WAL segments, from `from` (an LSN, as a BigInt) on: { lsn, len, xid, rmid,
 * rm, info, blocks: [{ rel, fork, block, image }], ok }. `segs` is [[name, bytes]], in order;
 * `segSize` is the segment size initdb chose (1 MB here).
 */
export function readWal(segs, segSize = 1 << 20, from = 0n) {
  const out = [];
  // each segment by its number: names are timeline, then the LSN's high 32 bits, then the
  // segment within those
  const bySeg = new Map();
  for (const [name, b] of segs) {
    const log = BigInt(parseInt(name.slice(8, 16), 16)), seg = BigInt(parseInt(name.slice(16, 24), 16));
    bySeg.set(log * (0x100000000n / BigInt(segSize)) + seg, b);
  }
  const S = BigInt(segSize), P = BigInt(BLCKSZ);
  const byteAt = (lsn) => { const b = bySeg.get(lsn / S); return b ? b[Number(lsn % S)] : undefined; };
  // the page header's size at a page start: long on a segment's first page
  const headerAt = (lsn) => (lsn % S === 0n ? 40 : 24);
  // A page belongs to this LSN only if its header says so: a recycled segment holds old pages.
  const pageIs = (lsn) => {
    const b = bySeg.get(lsn / S);
    if (!b) return false;
    const v = new DataView(b.buffer, b.byteOffset + Number(lsn % S), 16);
    return v.getUint16(0, true) >= 0xd000 && ((BigInt(v.getUint32(12, true)) << 32n) | BigInt(v.getUint32(8, true))) === lsn;
  };
  // Read n bytes of record from `lsn`, skipping page headers. Returns [bytes, next lsn].
  const take = (lsn, n) => {
    const out = new Uint8Array(n);
    let i = 0;
    while (i < n) {
      if (lsn % P === 0n) { if (!pageIs(lsn)) return null; lsn += BigInt(headerAt(lsn)); }
      const b = bySeg.get(lsn / S);
      if (!b) return null;
      const off = Number(lsn % S), room = BLCKSZ - (off % BLCKSZ), k = Math.min(room, n - i);
      out.set(b.subarray(off, off + k), i);
      i += k; lsn += BigInt(k);
    }
    return [out, lsn];
  };
  // start at the first record at or after `from`: the first page's first record, if from is 0
  let lsn;
  const first = [...bySeg.keys()].sort((a, b) => (a < b ? -1 : 1))[0];
  if (first === undefined) return out;
  if (from === 0n) {
    lsn = first * S;
    // skip a record continued from the segment before
    const b = bySeg.get(first), rem = new DataView(b.buffer, b.byteOffset).getUint32(16, true);
    lsn += 40n + BigInt(MAXALIGN(rem));
  } else lsn = (from + 7n) & ~7n;
  let prev = null;
  for (let guard = 0; guard < 1e6; guard++) {
    if (lsn % P === 0n) { if (!pageIs(lsn)) break; lsn += BigInt(headerAt(lsn)); }
    else if (!pageIs(lsn - (lsn % P))) break;
    // (a record, its header too, can run on over a page header: take() skips those)
    const hd = take(lsn, 24);
    if (!hd) break;
    const hv = new DataView(hd[0].buffer);
    const len = hv.getUint32(0, true);
    if (len < 24) break;
    const whole = take(lsn, len);
    if (!whole) break;
    const r = whole[0], v = new DataView(r.buffer);
    let crc = crc32c(0xffffffff, r, 24, len);
    crc = crc32c(crc, r, 0, 20);
    const ok = ((crc ^ 0xffffffff) >>> 0) === v.getUint32(20, true);
    if (!ok) break;   // the end of the WAL: zeroes or an old record
    const back = (BigInt(v.getUint32(12, true)) << 32n) | BigInt(v.getUint32(8, true));
    if (prev !== null && back !== prev) break;
    prev = lsn;
    const rec = { lsn, len, xid: v.getUint32(4, true), info: r[16], rmid: r[17], rm: RMGR[r[17]] ?? `rm ${r[17]}`, blocks: [], ok };
    // the block references
    let p = 24, rel = null;
    try { while (p < len) {
      const id = r[p];
      if (id === 255) { p += 2; break; }            // short main data
      if (id === 254) { p += 5; break; }            // long main data
      if (id === 253) { p += 3; continue; }         // origin
      if (id === 252) { p += 5; continue; }         // top-level xid
      if (id > 32 || p + 4 > len) break;
      const forkFlags = r[p + 1]; p += 4;
      let image = false;
      if (forkFlags & 0x10) { image = true; const bimg = r[p + 4]; p += 5; if ((bimg & 0x01) && (bimg & 0x1c)) p += 2; }
      if (!(forkFlags & 0x80)) { rel = [v.getUint32(p, true), v.getUint32(p + 4, true), v.getUint32(p + 8, true)]; p += 12; }
      const block = v.getUint32(p, true); p += 4;
      rec.blocks.push({ rel, fork: forkFlags & 0x0f, block, image });
    } } catch { rec.unreadBlocks = true; }
    out.push(rec);
    lsn = (whole[1] + 7n) & ~7n;
  }
  return out;
}

/** The fields of global/pg_control the town shows. */
export function readControl(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const u64 = (o) => (BigInt(v.getUint32(o + 4, true)) << 32n) | BigInt(v.getUint32(o, true));
  return {
    systemId: u64(0), version: v.getUint32(8, true), catalog: v.getUint32(12, true), state: v.getUint32(16, true),
    time: Number(u64(24)), checkPoint: u64(32), redo: u64(40), timeline: v.getUint32(48, true),
    nextXid: Number(u64(64) & 0xffffffffn), nextOid: v.getUint32(72, true), checkpointTime: Number(u64(104)),
  };
}

export const lsnText = (l) => `${(l >> 32n).toString(16).toUpperCase()}/${(l & 0xffffffffn).toString(16).toUpperCase()}`;
