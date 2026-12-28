// pg.js: one run of PostgreSQL's stand-alone backend (postgres --single), compiled to COBOL and
// then to WebAssembly, over the page's directory tree. A run starts the server, reads the SQL on
// its standard input, answers, checkpoints and exits; the data directory stays in the tree, so
// the next run starts where this one ended.
import { WASI, Exit } from "./wasi.js";

const dec = new TextDecoder();

/**
 * module: the compiled WebAssembly.Module; tree: the Tree (from pack.js); sql: the statements.
 * Returns { code, out, log, results, ms, wasi }: results is one entry per statement the backend
 * echoed, with its rows or its error.
 */
/** What postgres looks for besides the data: itself (at argv[0]) and its loadable modules,
 * which are linked in (pg/mkdl.sh), so empty files are enough. */
export function furnish(tree) {
  tree.write("bin/postgres", new Uint8Array(0));
  for (const m of ["plpgsql", "dict_snowball"]) tree.write(`lib/${m}.so`, new Uint8Array(0));
  return tree;
}

export async function runPostgres({ module, tree, sql, db = "postgres", extra = [], onTick = null }) {
  const lines = [];        // stdout and stderr, in the order they were written
  let outBuf = "", errBuf = "";
  const take = (which) => (bytes) => {
    let s = (which === 1 ? outBuf : errBuf) + dec.decode(bytes);
    const parts = s.split("\n");
    s = parts.pop();
    for (const p of parts) lines.push([which, p]);
    if (which === 1) outBuf = s; else errBuf = s;
  };
  const wasi = new WASI({
    args: ["/bin/postgres", "--single", "-E", "-j", "-D", "/data", "-c", "log_line_prefix=", "-c", "log_checkpoints=off",
      "-c", "dynamic_shared_memory_type=sysv", "-c", "io_method=sync", "-c", "log_min_messages=notice",
      "-c", "max_files_per_process=200", "-c", "wal_keep_size=8MB", ...extra, db],
    env: { PGDATA: "/data", TZ: "UTC", LC_ALL: "C", COBOLC_ROOT: "1", COBOLC_ENV: "PGDATA TZ LC_ALL" },
    tree,
    // -j: the input ends a statement at a semicolon and a blank line, so each statement gets
    // one, and runs on its own, as it would from psql
    stdin: new TextEncoder().encode(splitSql(sql).map((q) => `${q};\n\n`).join("")),
    stdout: take(1), stderr: take(2), onTick: onTick && ((t) => onTick({ ...t, lines: lines.length, last: lines.at(-1)?.[1] ?? "" })),
  });
  const t0 = performance.now();
  const inst = await WebAssembly.instantiate(module, wasi.imports());
  wasi.memory = inst.exports.memory;
  let code = 0;
  try { inst.exports._start(); } catch (e) { if (e instanceof Exit) code = e.code; else throw e; }
  const ms = performance.now() - t0;
  if (outBuf) lines.push([1, outBuf]);
  if (errBuf) lines.push([2, errBuf]);
  return { code, ms, lines, results: parseSingle(lines), wasi };
}

/**
 * The stand-alone backend's answers: "statement: ..." (from -E), then for a query the column
 * list and the rows, each between "----" lines, with each value as ` 1: name = "value"\t(...)`;
 * an ERROR, NOTICE or other message is written to stderr as it happens.
 */
export function parseSingle(lines) {
  const results = [];
  let cur = null, mode = null, row = null;
  const flush = () => { if (row) { cur.rows.push(row); row = null; } };
  for (const [fd, raw] of lines) {
    const line = raw.replace(/^backend> /, "");
    const st = line.match(/^statement: (.*)$/s);
    if (fd === 1 && st) { flush(); cur = { sql: st[1], columns: [], rows: [], messages: [] }; results.push(cur); mode = "cols"; continue; }
    if (!cur) continue;
    if (fd === 2) {
      const m = line.match(/^(ERROR|NOTICE|WARNING|INFO|LOG|FATAL|PANIC|DETAIL|HINT|CONTEXT|STATEMENT):\s+(.*)$/);
      if (m) cur.messages.push({ level: m[1], text: m[2] });
      else if (cur.messages.length) cur.messages[cur.messages.length - 1].text += "\n" + line;
      if (m && (m[1] === "ERROR" || m[1] === "FATAL")) cur.error = m[2];
      continue;
    }
    if (/^\t----$/.test(line)) { flush(); mode = mode === "cols" ? "rows" : mode; row = mode === "rows" ? [] : null; continue; }
    // a NULL is left out of its row, so each value goes by its column number
    const col = line.match(/^\t\s*(\d+): (.*?)(?: = "(.*)")?\t\(typeid = (\d+)/s);
    if (col) {
      if (mode === "cols") cur.columns.push({ name: col[2], type: +col[4] });
      else { if (!row) row = []; row[+col[1] - 1] = col[3] ?? null; }
    }
  }
  flush();
  for (const r of results) {
    r.rows = r.rows.filter((x) => x.length).map((x) => r.columns.map((_, i) => x[i] ?? null));
  }
  return results;
}

/**
 * The statements in a script: split at each semicolon that isn't in a string, a quoted name, a
 * dollar-quoted body or a comment. Each comes back without its semicolon; empty ones are dropped.
 */
export function splitSql(sql) {
  const out = [];
  let cur = "", i = 0;
  while (i < sql.length) {
    const c = sql[i], two = sql.slice(i, i + 2);
    if (two === "--") { const e = sql.indexOf("\n", i); const j = e < 0 ? sql.length : e; cur += sql.slice(i, j); i = j; continue; }
    if (two === "/*") { let depth = 0, j = i; do { if (sql.startsWith("/*", j)) { depth++; j += 2; } else if (sql.startsWith("*/", j)) { depth--; j += 2; } else j++; } while (depth > 0 && j < sql.length); cur += sql.slice(i, j); i = j; continue; }
    if (c === "'" || c === '"') { let j = i + 1; while (j < sql.length) { if (sql[j] === c) { if (sql[j + 1] === c) { j += 2; continue; } break; } j++; } cur += sql.slice(i, j + 1); i = j + 1; continue; }
    if (c === "$") {
      const m = sql.slice(i).match(/^\$([A-Za-z_][A-Za-z_0-9]*)?\$/);
      if (m) { const tag = m[0], e = sql.indexOf(tag, i + tag.length); const j = e < 0 ? sql.length : e + tag.length; cur += sql.slice(i, j); i = j; continue; }
    }
    if (c === ";") { if (cur.trim()) out.push(cur.trim()); cur = ""; i++; continue; }
    cur += c; i++;
  }
  if (cur.trim()) out.push(cur.trim());
  // a statement that is only comments is no statement
  return out.filter((q) => q.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, "").trim());
}
