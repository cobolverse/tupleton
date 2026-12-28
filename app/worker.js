// worker.js: the database in a worker of its own, so the town keeps moving while it thinks.
import { openDb } from "./db.js";

let db = null, booted = null;
const post = (m) => self.postMessage(m);

async function fetchBytes(url, gz) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const total = +r.headers.get("content-length") || 0;
  const reader = r.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    post({ type: "progress", what: url, got, total });
  }
  const blob = new Blob(parts);
  if (!gz) return new Uint8Array(await blob.arrayBuffer());
  return new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

async function boot({ wasm, pack }) {
  post({ type: "status", text: "Fetching PostgreSQL, compiled to COBOL, compiled to WebAssembly" });
  const t0 = performance.now();
  const [bytes, packBytes] = await Promise.all([fetchBytes(wasm, wasm.endsWith(".gz")), fetchBytes(pack, false)]);
  post({ type: "status", text: `Compiling ${(bytes.length / 1048576).toFixed(0)} MB of WebAssembly` });
  const t1 = performance.now();
  const module = await WebAssembly.compile(bytes);
  const t2 = performance.now();
  db = await openDb(module, packBytes, { onTick: (t) => post({ type: "tick", ...t, ms: performance.now() - t2 }) });
  post({ type: "status", text: "Starting the server: the first run reads the catalogs" });
  const first = await db.run({ sql: "SELECT 1;", quiet: true });
  return { fetchMs: t1 - t0, compileMs: t2 - t1, wasmBytes: bytes.length, ...first };
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === "boot") { booted = boot(m); post({ type: "ready", ...(await booted) }); }
    else if (m.type === "run") { await booted; post({ type: "ran", id: m.id, ...(await db.run(m)) }); }
    else if (m.type === "inspect") { await booted; post({ type: "inspected", id: m.id, page: db.inspect(m) }); }
  } catch (e) {
    post({ type: "error", id: m.id, message: String((e && e.message) || e), stack: String((e && e.stack) || "") });
  }
};
