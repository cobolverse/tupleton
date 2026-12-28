// pgrun.mjs ROOT WASM ARGS...: run a postgres build for WebAssembly under app/wasi.js (the WASI the
// page uses), with the host directory ROOT as "/". Its data/ goes back to disk when the run ends.
// initdb calls this, through pg/bin/postgres, as if it were postgres.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { WASI, Tree, Exit } from '../app/wasi.js';

const [root, wasmPath, ...args] = process.argv.slice(2);
const tree = new Tree();
function load(host, at) {
  for (const name of readdirSync(host)) {
    const h = join(host, name), p = `${at}/${name}`;
    if (statSync(h).isDirectory()) { tree.mkdirs(p); load(h, p); } else tree.write(p, new Uint8Array(readFileSync(h)));
  }
}
for (const top of readdirSync(root)) if (top !== 'bin') { tree.mkdirs(top); load(join(root, top), top); }
// postgres looks for itself at argv[0], and for its loadable modules (linked in, see pg/mkdl.sh)
// in /lib: stand-ins are enough
tree.write('bin/postgres', new Uint8Array(0));
// initdb names its share directory by the host path (-L ROOT/share), and passes it to COPY
tree.mkdirs(root).kids.set('share', tree.find('share'));
for (const m of ['plpgsql', 'dict_snowball']) tree.write(`lib/${m}.so`, new Uint8Array(0));
const chunks = [];
if (args.includes('--single') || args.includes('--boot')) for await (const c of process.stdin) chunks.push(c);
const out = (fd) => (b) => process[fd].write(b);
const wasi = new WASI({ args: ['/bin/postgres', ...args], env: { PGDATA: '/data', TZ: 'UTC', LC_ALL: 'C', COBOLC_ROOT: '1', COBOLC_ENV: 'PGDATA TZ LC_ALL' },
  tree, stdin: new Uint8Array(Buffer.concat(chunks)), stdout: out('stdout'), stderr: out('stderr') });
const mod = await WebAssembly.compile(readFileSync(wasmPath));
const inst = await WebAssembly.instantiate(mod, wasi.imports());
wasi.memory = inst.exports.memory;
let code = 0;
try { inst.exports._start(); } catch (e) { if (e instanceof Exit) code = e.code; else { console.error(e); code = 70; } }
function save(node, host) {
  mkdirSync(host, { recursive: true });
  for (const [name, n] of node.kids) {
    if (n.kind === 'dir') save(n, join(host, name)); else writeFileSync(join(host, name), n.data.subarray(0, n.size));
  }
}
const data = tree.find('data');
if (data && data.kind === 'dir') { rmSync(join(root, 'data'), { recursive: true, force: true }); save(data, join(root, 'data')); }
process.exitCode = code;
