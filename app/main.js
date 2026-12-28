// The page. PostgreSQL runs in a worker (worker.js, db.js); after each run it sends back a model of
// its data directory, town.js lays the town out from it, render.js turns the town into tables for
// cob3d, and the COBOL on the graphics card draws them. This file moves the camera, runs your SQL,
// picks pages, and keeps the panels up to date.
import { createEngine, loadSources } from "../vendor/cob3d/src/cob3d.js";
import { compile, withDial, CobolError } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { editor, esc } from "./editor.js";
import { shapesBook } from "./books.js";
import { PROGRAMS, QUIET, BOOKS, passes } from "./programs.js";
import { createRender, SHAPES } from "./render.js";
import { createPace } from "./pace.js";
import { layout, world, tileOf, SIZE } from "./town.js";
import { STOREY_H } from "./shapes.js";
import { ERRANDS } from "./errands.js";

const $ = (s) => document.querySelector(s);
const text = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return (await r.text()).replace(/\r\n/g, "\n"); };
const loading = (what, share = null) => { $("#loading-what").textContent = what; if (share !== null) $("#loading-bar").style.width = `${Math.round(share * 100)}%`; };
function sorry(message) { $("#sorry").textContent = message; $("#sorry").hidden = false; }
const params = new URLSearchParams(location.search);
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const STATES = ["unused", "live", "dead", "new", "HOT redirect", "dead pointer", "frozen"];
const XACT = ["in progress", "committed", "aborted", "sub-committed"];

/* ---- the COBOL */
const names = [...PROGRAMS.map((p) => p.name), ...QUIET];
const original = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await text(`cobol/${n}.cob`)])));
const ownBooks = Object.fromEntries(await Promise.all(BOOKS.map(async (n) => [n, await text(`cobol/${n}.cpy`)])));
const engineSources = await loadSources(new URL("../vendor/cob3d/cobol/", import.meta.url));
const sources = { ...original }, running = { ...original };

/* ---- PostgreSQL, in its worker */
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
let nextId = 1, ticks = null;
const waiting = new Map();
const ask = (m) => new Promise((ok, no) => { const id = nextId++; waiting.set(id, { ok, no }); worker.postMessage({ ...m, id }); });
let bootDone, bootFail;
const booted = new Promise((ok, no) => { bootDone = ok; bootFail = no; });
worker.onmessage = ({ data: m }) => {
  if (m.type === "progress") { if (m.what.includes(".wasm")) loading(`Fetching PostgreSQL in COBOL in WebAssembly: ${(m.got / 1048576).toFixed(1)} of ${m.total ? (m.total / 1048576).toFixed(1) : "?"} MB`, m.total ? 0.1 + 0.6 * (m.got / m.total) : null); }
  else if (m.type === "status") loading(m.text, m.text.startsWith("Compiling") ? 0.75 : m.text.startsWith("Starting") ? 0.85 : null);
  else if (m.type === "tick") { ticks = m; if (!model) loading(`Starting the server: ${fmt(m.calls)} system calls in ${(m.ms / 1000).toFixed(0)} s${m.last ? `. It last said: ${m.last.slice(0, 80)}` : ""}`); }
  else if (m.type === "ready") bootDone(m);
  else if (m.type === "error" && !m.id) bootFail(new Error(m.message));
  else { const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); if (m.type === "error") w.no(new Error(m.message)); else w.ok(m); }
};
worker.onerror = (e) => bootFail(new Error(e.message || "The database worker could not start."));
const wasmUrl = params.get("wasm") ?? "pg/tupleton.wasm.gz";
worker.postMessage({ type: "boot", wasm: new URL(wasmUrl, location.href).href, pack: new URL(params.get("pack") ?? "pg/tupleton.pack", location.href).href });

/* ---- cob3d, on the canvas */
let quality = params.get("quality") ?? "auto";
let engine = null, stage = null;
const render = createRender();
const allBooks = () => ({ ...engineSources.books, ...ownBooks, SHAPES: shapesBook(SHAPES.rows, SHAPES.kinds) });
const drawPasses = (from) => passes(from, render.layout(), SHAPES, { shadows: params.get("shadows") !== "off" });
try {
  engine = await createEngine($("#screen"), { sources: { programs: engineSources.programs, books: { ...engineSources.books, ...ownBooks } }, ground: false, sky: false, direct: false, pixelRatio: Math.min(globalThis.devicePixelRatio ?? 1, 1.5) });
  stage = engine.stage;
  stage.hold(render.held());
} catch (e) {
  sorry(e.message.includes("WebGL") ? "This browser has no WebGL 2, so the COBOL has no graphics card to draw on. The SQL still runs." : e.message);
}
function redraw() {
  if (!stage) return true;
  const { ok, error } = stage.edit(drawPasses(running));
  if (!ok) sorry(`${error.file || error.name} line ${error.line}: ${error.message}`);
  return ok;
}
if (stage) { loading("Compiling the COBOL for your graphics card", 0.05); await new Promise((r) => setTimeout(r, 30)); redraw(); }

/* ---- the town */
let model = null, town = null, run = null, flights = [], busy = false, fade = 0;
const ui = { cam: { target: [0, 0, 20], yaw: 18, pitch: 48, dist: 70, fov: 40 }, want: null, tile: null, selected: null, hovered: null };
ui.want = { ...ui.cam, target: [...ui.cam.target] };

/** Where a page's house is (the top of it), or a tree, for the flights. */
function placeOf(filenode, block) {
  const d = town.districts.find((x) => x.rel.filenode === filenode);
  if (d) {
    const lot = d.lots.find((l) => l.page === block);
    if (!lot) return null;
    const p = world(lot.x, lot.z), floors = Math.max(1, Math.ceil((d.rel.pages[block]?.states.length ?? 8) / 8));
    return [p[0], floors * STOREY_H + 0.1, p[2]];
  }
  for (const t of town.districts) for (const tr of t.trees) if (tr.rel.filenode === filenode) return [tr.x - SIZE / 2, (tr.rel.tree?.meta.level ?? 0) * 0.62 + 1.1, tr.z - SIZE / 2];
  return null;
}
function newModel(m, animate) {
  model = m;
  town = layout(m);
  if (stage) stage.hold({ "TOWN-MAP": town.tiles });
  if (ui.selected) {
    const d = town.districts.find((x) => x.rel.oid === ui.selected.district.rel.oid);
    ui.selected = d && ui.selected.page < d.lots.length ? { district: d, page: ui.selected.page } : null;
    if (ui.selected) inspect(ui.selected); else $("#inspect").hidden = true;
  }
  flights = [];
  if (animate && m.wal.length) {
    // up to 80 deliveries, spread over the run, each to the page its record changed
    const touching = m.wal.filter((r) => r.blocks.some((b) => b.known));
    const step = Math.max(1, Math.floor(touching.length / 80));
    touching.forEach((r, k) => {
      if (k % step) return;
      const b = r.blocks.find((x) => x.known), to = placeOf(b.filenode, b.block);
      if (to) flights.push({ to, rm: r.rm, start: 0.12 + 0.55 * (k / touching.length) });
    });
    run = { at: time, long: 6 };
  }
  bar();
  labels(true);
  if (!framed) frame0();
}
/** Take the whole town in, once, when it is first drawn. */
let framed = false;
function frame0() {
  framed = true;
  const b = town.bounds, [x0, , z0] = world(b.x0, b.z0), [x1, , z1] = world(b.x1, b.z1);
  ui.want.target = [(x0 + x1) / 2, 0, (z0 + z1) / 2 + 2];
  const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
  // on a tall screen the desk covers the lower half: look a little south, so the town sits higher
  if (aspect < 0.8) ui.want.target[2] += (z1 - z0) * 0.45;
  ui.want.dist = clampDist((Math.max(x1 - x0, (z1 - z0) * 1.4) * 0.95 + 12) / Math.min(1, aspect * 1.2));
}
function bar() {
  if (!model) return;
  const pages = model.relations.reduce((n, r) => n + (r.kind === "i" ? r.pageCount : r.pages.length), 0);
  $("#s-xid").textContent = fmt(model.ctl.nextXid);
  $("#s-ckpt").textContent = model.ctl.checkPoint;
  $("#s-wal").textContent = `${fmt(model.wal.length)} rec · ${(model.walBytes / 1024).toFixed(1)} KB`;
  $("#s-pages").textContent = fmt(pages);
}

/* ---- the SQL desk */
$("#errands").replaceChildren(...ERRANDS.map((e) => {
  const b = document.createElement("button");
  b.type = "button"; b.dataset.id = e.id; b.innerHTML = `${esc(e.name)}<small>${esc(e.what)}</small>`; b.title = e.sql;
  b.onclick = () => { $("#sql").value = e.sql; runSql(e.sql, e); };
  return b;
}));
$("#sql").value = ERRANDS[0].sql;
$("#run").onclick = () => runSql($("#sql").value);
$("#sql").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runSql($("#sql").value); } });
async function runSql(sql, errand = null) {
  if (busy || !sql.trim()) return;
  busy = true; $("#run").disabled = true; $("#busy").hidden = false;
  try {
    const r = await ask({ type: "run", sql });
    $("#s-ms").textContent = `${(r.ms / 1000).toFixed(1)} s`;
    answers(r, errand);
    newModel(r.model, true);
    if (errand?.look) { const d = town.districts.find((x) => x.rel.name === errand.look); if (d) lookAt(d); }
  } catch (e) {
    $("#answers").innerHTML = `<div class="answer bad"><div class="msg error">${esc(e.message)}</div></div>`;
  } finally {
    busy = false; $("#run").disabled = false; $("#busy").hidden = true;
  }
}
function answers(r, errand) {
  const out = r.results.map((x) => {
    const msgs = x.messages.filter((m) => m.level !== "LOG" && !/already exists, skipping$/.test(m.text)).map((m) => `<div class="msg${m.level === "ERROR" ? " error" : ""}">${esc(m.level)}: ${esc(m.text)}</div>`).join("");
    let table = "";
    if (x.columns.length) {
      const rows = x.rows.slice(0, 50).map((row) => `<tr>${row.map((v) => (v === null ? '<td class="null">null</td>' : `<td>${esc(v)}</td>`)).join("")}</tr>`).join("");
      table = `<table><tr>${x.columns.map((c) => `<th>${esc(c.name)}</th>`).join("")}</tr>${rows}</table>${x.rows.length > 50 ? `<div class="more">and ${fmt(x.rows.length - 50)} more rows</div>` : `<div class="more">${x.rows.length} row${x.rows.length === 1 ? "" : "s"}</div>`}`;
    }
    return `<div class="answer${x.error ? " bad" : ""}"><code>${esc(x.sql)}</code>${msgs}${table}</div>`;
  }).join("");
  const fatal = r.code ? `<div class="answer bad"><div class="msg error">The backend stopped with code ${r.code}.\n${esc(r.log.slice(-4).join("\n"))}</div></div>` : "";
  $("#answers").innerHTML = `${fatal}${out}<div class="ran">${errand ? `${esc(errand.name)}: ` : ""}one run of the COBOL backend, start to shutdown checkpoint, in ${(r.ms / 1000).toFixed(2)} s. It wrote ${fmt(r.model.wal.length)} WAL records.</div>`;
}

/* ---- the inspector */
async function inspect(sel) {
  const d = sel.district, rel = d.rel, page = rel.pages[sel.page];
  $("#inspect").hidden = false;
  const p = await ask({ type: "inspect", db: model.db, filenode: rel.filenode, page: sel.page });
  if (ui.selected !== sel || !p.page) return;
  const h = p.page.header, items = p.page.items;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const s of page.states) counts[s]++;
  $("#inspect-body").innerHTML = `
    <h3>${esc(rel.name)}</h3>
    <div class="sub">${rel.catalog ? "system catalog" : `table in ${esc(rel.schema)}`} · page ${sel.page} of ${rel.pages.length} · file base/${model.db}/${rel.filenode}</div>
    <dl><dt>pd_lsn</dt><dd>${esc(h.lsn)}</dd><dt>pd_lower / pd_upper</dt><dd>${h.lower} / ${h.upper} (${fmt(page.free)} bytes free)</dd>
    <dt>all-visible</dt><dd>${page.allVisible ? "yes (the green lamp)" : "no"}</dd><dt>checksum</dt><dd>${h.checksum}</dd><dt>prune xid</dt><dd>${h.pruneXid}</dd>
    <dt>line pointers</dt><dd>${page.states.length}: ${counts.map((n, i) => (n && i ? `${n} ${STATES[i]}` : "")).filter(Boolean).join(", ") || "none"}</dd></dl>
    <div class="pointers">${[...page.states].map((s, i) => `<i class="s${s}" title="(${sel.page},${i + 1}) ${STATES[s]}"></i>`).join("")}</div>
    <table class="tuples"><tr><th>ctid</th><th>xmin</th><th>xmax</th><th>len</th><th></th></tr>
    ${items.slice(0, 120).map((t, i) => (t.xmin === undefined ? `<tr><td>(${sel.page},${i + 1})</td><td colspan="4">${["unused", "", `redirect → ${t.lp.off}`, "dead"][t.lp.flags]}</td></tr>` :
      `<tr><td>(${sel.page},${i + 1})</td><td class="x${t.xminStatus}" title="${XACT[t.xminStatus]}">${t.xmin}</td><td class="${t.xmax ? `x${t.xmaxStatus}` : ""}" title="${t.xmax ? XACT[t.xmaxStatus] : ""}">${t.xmax || "·"}</td><td>${t.len}</td><td>${t.hot ? "HOT " : ""}${t.heapOnly ? "heap-only" : ""}</td></tr>`)).join("")}
    </table>${items.length > 120 ? `<div class="sub">and ${items.length - 120} more</div>` : ""}
    <h2>The page header, as bytes</h2><div class="bytes">${p.page.head.map((b) => b.toString(16).padStart(2, "0")).join(" ")}</div>`;
}
$("#inspect-close").onclick = () => { $("#inspect").hidden = true; ui.selected = null; labels(true); };

/* ---- names over the districts */
let labelEls = [];
function labels(rebuild = false) {
  if (!town) return;
  if (rebuild) {
    labelEls = town.districts.map((d) => {
      const el = document.createElement("div");
      el.className = d.rel.catalog ? "catalog" : "";
      el.innerHTML = `${esc(d.rel.name)}<small>${d.rel.pages.length} page${d.rel.pages.length === 1 ? "" : "s"}${d.more > 0 ? `, ${d.more} not shown` : ""}${d.trees.length ? ` · ${d.trees.map((t) => esc(t.rel.name)).join(", ")}` : ""}</small>`;
      return { el, d };
    });
    $("#labels").replaceChildren(...labelEls.map((x) => x.el));
  }
  for (const { el, d } of labelEls) {
    const [x, , z] = world(d.x, d.z), p = render.project(x - 0.7, 0.5, z - 0.7);
    if (!p || p.x < -0.1 || p.x > 1.1 || p.y * innerHeight < 90 || p.y > 1.05 || ui.cam.dist > 190) { el.style.display = "none"; continue; }
    el.style.display = "";
    el.classList.toggle("picked", ui.selected?.district === d);
    el.style.transform = `translate(${p.x * innerWidth}px, ${p.y * innerHeight - 26}px)`;
  }
}

/* ---- the camera and the pointer */
const canvas = $("#screen");
const fraction = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
function tileUnder(e) {
  const g = render.ground(...fraction(e));
  if (!g) return null;
  const [x, z] = tileOf(g[0], g[1]);
  return x >= 0 && z >= 0 && x < SIZE && z < SIZE ? [x, z] : null;
}
function lookAt(d) { const [x, , z] = world(d.x + Math.min(8, d.w) / 2, d.z + d.h / 2); ui.want.target = [x, 0, z]; ui.want.dist = Math.max(22, Math.min(50, d.h * 4 + 18)); }
const pointers = new Map();
let gesture = null;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { gesture = { kind: "pinch", ...pinch() }; return; }
  gesture = { kind: e.button === 1 || e.button === 2 ? "turn" : "pan", x: e.clientX, y: e.clientY, moved: 0, tile: tileUnder(e) };
});
canvas.addEventListener("pointermove", (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const t = tileUnder(e);
  ui.tile = t;
  ui.hovered = t && town ? town.lotAt(t[0], t[1]) : null;
  tip(e);
  if (!gesture) return;
  if (gesture.kind === "pinch" && pointers.size === 2) {
    const now = pinch();
    ui.want.dist = clampDist(ui.want.dist * gesture.span / Math.max(20, now.span));
    ui.want.yaw += (now.angle - gesture.angle) * 180 / Math.PI;
    Object.assign(gesture, now);
    return;
  }
  const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
  gesture.moved += Math.abs(dx) + Math.abs(dy); gesture.x = e.clientX; gesture.y = e.clientY;
  if (gesture.kind === "turn") { ui.want.yaw -= dx * 0.3; ui.want.pitch = Math.max(20, Math.min(85, ui.want.pitch + dy * 0.25)); }
  else if (gesture.kind === "pan") {
    const per = (ui.cam.dist * render.cam.spread) / canvas.clientHeight, a = ui.want.yaw * Math.PI / 180;
    ui.want.target[0] -= (Math.cos(a) * dx - Math.sin(a) * dy * 1.3) * per;
    ui.want.target[2] -= (-Math.sin(a) * dx - Math.cos(a) * dy * 1.3) * per;
    clampTarget();
  }
});
const up = (e) => {
  pointers.delete(e.pointerId);
  if (!gesture) return;
  const g = gesture;
  if (g.kind === "pan" && g.moved < 6) pick(g.tile);
  gesture = pointers.size && g.kind !== "pinch" ? gesture : null;
};
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", (e) => { pointers.delete(e.pointerId); gesture = null; });
canvas.addEventListener("pointerleave", () => { $("#tip").hidden = true; if (!gesture) { ui.tile = null; ui.hovered = null; } });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); ui.want.dist = clampDist(ui.want.dist * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
function pinch() { const [a, b] = [...pointers.values()]; return { span: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }; }
const clampDist = (d) => Math.max(8, Math.min(180, d));
function clampTarget() { for (const k of [0, 2]) ui.want.target[k] = Math.max(-SIZE / 2, Math.min(SIZE / 2, ui.want.target[k])); }
function pick(t) {
  const lot = t && town ? town.lotAt(t[0], t[1]) : null;
  if (!lot) { ui.selected = null; $("#inspect").hidden = true; labels(); return; }
  ui.selected = { district: lot.district, page: lot.page };
  inspect(ui.selected);
}
function tip(e) {
  const el = $("#tip"), h = ui.hovered;
  if (!h || gesture) { el.hidden = true; return; }
  const p = h.district.rel.pages[h.page];
  el.hidden = false;
  el.textContent = `${h.district.rel.name}, page ${h.page}: ${p.live} live, ${p.dead} dead${p.fresh ? `, ${p.fresh} new` : ""}, ${fmt(p.free)} bytes free`;
  el.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
}
addEventListener("keydown", (e) => {
  if (e.target.closest("textarea, input")) return;
  const k = e.key.toLowerCase();
  if (k === "c") openCode();
  else if (k === "escape") { $("#code").hidden = true; $("#modal").hidden = true; }
  else if (k === "q") ui.want.yaw += 15; else if (k === "e") ui.want.yaw -= 15;
});

/* ---- the frame */
const pace = createPace();
const NO_ENGINE = { stage: null, setLights() {}, camera() {}, values: () => ({ VIEW: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }) };
let before = performance.now(), time = 0, took = 16, failing = "", drawnAt = -1e9, cost = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.max(0, (now - before) / 1000), dt = Math.min(0.1, real);
  took = now - before; before = now;
  // While PostgreSQL boots there is nothing to draw but grass, and the worker wants the CPU.
  // And while a run is going, a picture that costs the CPU a lot (software rendering) is drawn
  // four times a second, so the COBOL gets the machine.
  if (!model && now - drawnAt < 1000) return;
  if (busy && cost > 12 && now - drawnAt < 250) return;
  drawnAt = now;
  try { step(dt, real); failing = ""; } catch (e) { if (failing !== e.message) { failing = e.message; console.error(e); sorry(e.message); } }
  cost = performance.now() - now;
}
function daytime() { return params.has("noon") ? 0.5 : params.has("night") ? 0.02 : 0.74; }
function step(dt, real = dt) {
  time += dt;
  if (model) fade = Math.min(1, fade + Math.min(real, 0.5) * 1.2);
  const k = 1 - Math.exp(-Math.min(real, 0.5) * 7), c = ui.cam, w = ui.want;
  c.yaw += (w.yaw - c.yaw) * k; c.pitch += (w.pitch - c.pitch) * k; c.dist += (w.dist - c.dist) * k;
  for (let i = 0; i < 3; i++) c.target[i] += (w.target[i] - c.target[i]) * k;
  if (!model) w.yaw += dt * 3;
  if (stage) stage.scale = (quality === "auto" ? pace(took, true) : +quality) * (+params.get("scale") || 1);
  const { values, grow } = render.frame({
    town, model, clock: time, daytime: daytime(), cam: c, fade, run, flights,
    selected: ui.selected, hovered: ui.hovered, tile: ui.tile,
  }, engine ?? NO_ENGINE, { dt, aspect: canvas.clientWidth / Math.max(1, canvas.clientHeight) });
  if (stage) { if (grow) redraw(); stage.frame(values); }
  labels();
}

/* ---- the COBOL panel */
let open = "PAINT", dialsOf = "", dialsNow = [];
const say = (message, bad = false) => { $("#said").textContent = message; $("#said").className = bad ? "bad" : ""; };
const page = editor($("#src"), { label: "COBOL source", onChange: changed });
function tryRun(name, source) {
  try {
    if (stage) { const { ok, error } = stage.edit(drawPasses({ ...running, [name]: source })); if (!ok) return error; }
    else compile(source, { books: allBooks(), memory: true });
  } catch (e) { return { message: e.message, line: e instanceof CobolError ? e.line : 0, file: e.file }; }
  running[name] = source;
  return null;
}
function changed(source) {
  const name = open;
  sources[name] = source;
  const t0 = performance.now(), wrong = tryRun(name, source);
  mine();
  if (wrong) { page.mark(wrong.file === name || !wrong.file ? wrong.line : 0); say(`${wrong.line ? `Line ${wrong.line}: ` : ""}${wrong.message} The last version that worked is still drawing.`, true); }
  else { page.mark(0); say(source === original[name] ? "This is the original." : `Compiled to GLSL in ${Math.max(1, Math.round(performance.now() - t0))} ms. Drawing with it now.`); drawDials(); }
}
function mine() { for (const btn of $("#tabs").children) btn.classList.toggle("mine", sources[btn.dataset.name] !== original[btn.dataset.name]); $("#revert").disabled = sources[open] === original[open]; }
function drawDials() {
  let dials = [];
  try { dials = compile(running[open], { books: allBooks(), memory: true, dials: true }).dials.filter((d) => d.min !== null && d.max !== null); } catch { dials = []; }
  const shape = open + dials.map((d) => [d.name, d.min, d.max]).join();
  if (shape !== dialsOf) {
    dialsOf = shape;
    $("#dials").replaceChildren(...dials.map((d) => {
      const label = document.createElement("label"), out = document.createElement("output"), slider = document.createElement("input");
      slider.type = "range"; slider.min = d.min; slider.max = d.max; slider.step = d.type === "int" ? 1 : (d.max - d.min) / 400; slider.dataset.name = d.name;
      slider.addEventListener("input", () => {
        const now = dialsNow.find((x) => x.name === d.name);
        if (!now || page.waiting) return;
        page.set(withDial(running[open], now, +slider.value), { keep: true });
        changed(page.text);
      });
      label.append(d.name, out, slider);
      return label;
    }));
  }
  dialsNow = dials;
  for (const d of dials) {
    const slider = $(`#dials input[data-name="${CSS.escape(d.name)}"]`);
    if (document.activeElement !== slider) slider.value = d.value;
    slider.previousElementSibling.textContent = d.type === "int" ? d.value : (+d.value).toFixed(2).replace(/\.?0+$/, "");
  }
}
function show(name) {
  page.flush();
  open = name;
  for (const btn of $("#tabs").children) btn.setAttribute("aria-selected", btn.dataset.name === name);
  $("#code-what").textContent = PROGRAMS.find((x) => x.name === name).what;
  page.set(sources[name]);
  mine();
  if (sources[name] !== running[name]) changed(sources[name]);
  else { say(`${sources[name].trimEnd().split("\n").length} lines of COBOL. Change any of them.`); drawDials(); }
}
$("#tabs").replaceChildren(...PROGRAMS.map(({ name }) => {
  const btn = document.createElement("button");
  btn.type = "button"; btn.role = "tab"; btn.dataset.name = name; btn.textContent = name; btn.title = "Runs on your graphics card";
  btn.onclick = () => show(name);
  return btn;
}));
$("#revert").onclick = () => { page.set(original[open], { keep: true }); changed(original[open]); };
function openCode() { $("#code").hidden = !$("#code").hidden; if (!$("#code").hidden) show(open); }
$("#open-code").onclick = openCode;
$("#code-close").onclick = () => { $("#code").hidden = true; };

/* ---- help */
function openHelp() {
  $("#modal-body").innerHTML = `
    <p class="big">TUPLETON</p>
    <p>This is PostgreSQL 18.7, the real server: its C was translated to COBOL by <a href="https://github.com/cobolverse/cobolc">cobolc</a> (4.6 million lines, 15,750 programs), and the COBOL was compiled to WebAssembly. Each errand starts the server in single-user mode in your browser, runs the SQL, and shuts it down with a checkpoint, as <code>postgres --single</code> does. Nothing is faked: the town is read back out of the files the server left behind.</p>
    <h2>The town</h2>
    <ul>
      <li><b>A district is a table</b> (the grey stone ones are system catalogs). <b>A house is an 8 KB heap page</b>, one storey for every eight line pointers, one window for each.</li>
      <li><b>Windows</b>: amber is a live tuple, bright cream one the last run wrote, red with the curtains drawn a dead tuple waiting for VACUUM, blue a frozen one, teal a HOT redirect, bricked up a line pointer marked dead. The ground under a house is darker the fuller the page.</li>
      <li><b>A tree is a B-tree index</b>: a trunk section for each level, a ball of leaves for each leaf page, browner the more dead entries.</li>
      <li><b>The train is the write-ahead log</b>: a wagon for each record the last run wrote, coloured by resource manager, and lights flying to the pages they changed.</li>
      <li><b>The tower is pg_xact</b>, a lamp for each of the last 48 transactions: green committed, red aborted, amber in progress. <b>The clock</b> shows the minute of the last checkpoint, from pg_control.</li>
    </ul>
    <h2>What is and isn't ported</h2>
    <p>All of the backend, PL/pgSQL and the Snowball stemmers went through cobolc. It runs one backend at a time, in single-user mode: there is no postmaster, no network, no parallel workers and no background writer, because a browser tab has no processes to fork. The data directory was made by the same COBOL server's initdb.</p>
    <p>Click a house to read its page. Drag to move, right-drag to turn, wheel to zoom. <a href="https://github.com/cobolverse/tupleton">Source</a>.</p>`;
  $("#modal").hidden = false;
}
$("#open-help").onclick = openHelp;
$("#modal .close").onclick = () => { $("#modal").hidden = true; };
$("#modal").onclick = (e) => { if (e.target.id === "modal") $("#modal").hidden = true; };

/* ---- go */
show("PAINT");
$("#code").hidden = true;
requestAnimationFrame(frame);
try {
  const r = await booted;
  $("#s-ms").textContent = `${(r.ms / 1000).toFixed(1)} s`;
  newModel(r.model, false);
  $("#run").disabled = false;
  $("#loading").classList.add("gone");
  setTimeout(() => { $("#loading").hidden = true; }, 700);
  if (params.has("errand")) { const e = ERRANDS.find((x) => x.id === params.get("errand")); if (e) runSql(e.sql, e); }
} catch (e) {
  loading(`PostgreSQL could not start: ${e.message}`);
  sorry(e.message);
}
if (stage) canvas.addEventListener("webglcontextlost", () => sorry("The graphics card gave up. Reload the page to go on."));

// For site/check.mjs: what is on the page, and ways to drive it without a pointer.
window.tupleton = {
  get ready() { return !!model; }, get model() { return model; }, get town() { return town; }, stage, engine, render, ui, runSql, inspect, show, openCode,
  get busy() { return busy; }, get ticks() { return ticks; },
  /** The picture as it is now, as bytes, read in the same task as a frame drawn for it. */
  snapshot() { step(0); return stage.read(); },
  look(x, z, dist = 30) { ui.want.target = [x, 0, z]; ui.want.dist = dist; Object.assign(ui.cam, { ...ui.want, target: [...ui.want.target] }); step(0); },
  pick(name, page = 0) { const d = town.districts.find((x) => x.rel.name === name); if (!d) return false; ui.selected = { district: d, page }; inspect(ui.selected); return true; },
  stats() {
    step(0);
    const stats = (name) => { try { const px = stage.read(name); let lo = Infinity, hi = -Infinity, sum = 0, bright = 0; for (let i = 0; i < px.length; i += 4) { const v = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += v; lo = Math.min(lo, v); hi = Math.max(hi, v); if (v > 0.1) bright++; } return { mean: +(sum / (px.length / 4)).toFixed(4), lo: +lo.toFixed(3), hi: +hi.toFixed(3), lit: +(bright / (px.length / 4)).toFixed(4) }; } catch (e) { return e.message; } };
    return { fade, failing, direct: stage.direct, size: stage.size, scale: stage.scale, cam: ui.cam, SUN: stats("SUN"), PLATE: stats("PLATE"), "GLOW-A": stats("GLOW-A"), SCREEN: stats("SCREEN") };
  },
};
