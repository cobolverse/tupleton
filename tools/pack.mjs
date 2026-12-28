// pack.mjs ROOT OUT: the files the page's PostgreSQL starts from, in one gzipped file. ROOT/data
// is the data directory initdb made; from ROOT/share come the files the server reads as it runs
// (time zone abbreviations, the text search dictionaries, the extensions' scripts, and the zone
// files for UTC). app/pack.js reads it back into the page's directory tree.
//
// The format: "TUPL", a u32 count, then for each file a u32 path length, the path, a u32 size
// and the bytes, all little-endian. Directories are paths ending in "/", with no bytes.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const [root, out] = process.argv.slice(2);
const keep = (p) => p.startsWith('data/') ||
  /^share\/(timezonesets|tsearch_data|extension)\//.test(p) ||
  /^share\/timezone\/(UTC|GMT|Etc\/UTC|Etc\/GMT|Etc\/)$/.test(p) || p === 'share/timezone/' || p === 'share/';
const entries = [];
function walk(host, at) {
  for (const name of readdirSync(host).sort()) {
    const h = join(host, name), p = `${at}${name}`;
    if (statSync(h).isDirectory()) { if (keep(p + '/')) entries.push([p + '/', null]); walk(h, p + '/'); }
    else if (keep(p)) entries.push([p, readFileSync(h)]);
  }
}
walk(join(root, 'data'), 'data/');
entries.unshift(['data/', null]);
walk(join(root, 'share'), 'share/');
const parts = [Buffer.from('TUPL'), u32(entries.length)];
for (const [p, b] of entries) { const pb = Buffer.from(p); parts.push(u32(pb.length), pb, u32(b ? b.length : 0)); if (b) parts.push(b); }
const raw = Buffer.concat(parts), gz = gzipSync(raw, { level: 9 });
writeFileSync(out, gz);
console.log(`${out}: ${entries.length} files, ${(raw.length / 1048576).toFixed(1)} MB, ${(gz.length / 1048576).toFixed(1)} MB gzipped`);
function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }
