// node site/check.mjs _site
// Runs the built site in Chrome, on its software GPU (SwiftShader) unless ANGLE says otherwise, at a
// desktop size and a phone's. Fails on any script error, any failed request or any failed step:
// PostgreSQL in COBOL in WebAssembly boots and the old town (the catalogs) is drawn; the harbour
// is founded with real SQL and its rows come back; a third is updated and the dead tuples show up
// in the pages; VACUUM frees them; a rollback leaves an aborted transaction in pg_xact; a
// PL/pgSQL function runs; a page is picked and read; a GPU program is edited wrong, then right;
// the town at night; the phone. SHOTS=dir keeps screenshots; EXECUTABLE=path runs another Chrome;
// MUST_BE=text fails unless the renderer's name has it.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, extname, normalize } from "node:path";

const require = createRequire(import.meta.url), dir = process.argv[2] || "_site", SHOTS = process.env.SHOTS || "shots";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".cob": "text/plain", ".cpy": "text/plain", ".woff2": "font/woff2", ".json": "application/json", ".png": "image/png", ".gz": "application/gzip" };
const { chromium } = require("playwright-core");
await mkdir(SHOTS, { recursive: true });
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.endsWith("/")) path += "index.html";
  let body;
  try { body = await readFile(join(dir, normalize(path))); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream", "content-length": body.length }).end(body);
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const angle = process.env.ANGLE || "swiftshader", slow = angle !== "swiftshader";
const launch = process.env.EXECUTABLE ? { executablePath: process.env.EXECUTABLE } : { channel: process.env.CHANNEL || "chrome" };
const browser = await chromium.launch({ ...launch, args: ["--use-gl=angle", `--use-angle=${angle}`, "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"] });
let failed = 0;

async function show(page, name) {
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  if (process.env.LOG_SHOTS) { const jpeg = await page.screenshot({ type: "jpeg", quality: 55 }); console.log(`::group::${name}.jpg`); console.log(`SHOT ${name} ${jpeg.toString("base64")}`); console.log("::endgroup::"); }
}
const brightness = (page) => page.evaluate(() => { const px = window.tupleton.snapshot(); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / (px.length / 4) / 3; });
const wait = (page, f, arg, timeout = slow ? 600_000 : 180_000) => page.waitForFunction(f, arg, { timeout, polling: 250 });
const lit = async (page, what, least = 0.02) => { const b = await brightness(page); console.log(`  ${what}: brightness ${b.toFixed(3)}`); if (!(b > least)) { console.log(`  what the stage holds: ${JSON.stringify(await page.evaluate(() => window.tupleton.stats()))}`); throw new Error(`${what} is black (${b})`); } };
const settle = (page, ms) => page.waitForTimeout(slow ? ms * 3 : ms);
/** Run an errand's button and wait for its answers. Returns the answers' text. */
async function errand(page, id) {
  const before = await page.evaluate(() => window.tupleton.model.ctl.checkPoint);
  await page.evaluate((id) => { const b = [...document.querySelectorAll("#errands button")].find((x) => x.title && x.dataset.id === id); b.click(); }, id);
  await wait(page, (b) => !window.tupleton.busy && window.tupleton.model.ctl.checkPoint !== b, before);
  const said = await page.textContent("#answers");
  if (/ERROR/.test(said)) throw new Error(`${id}: ${said.slice(0, 300)}`);
  return said;
}
const cargo = (page) => page.evaluate(() => { const r = window.tupleton.model.relations.find((x) => x.name === "cargo"); return r && { pages: r.pages.length, live: r.pages.reduce((n, p) => n + p.live, 0), dead: r.pages.reduce((n, p) => n + p.dead, 0), visible: r.pages.filter((p) => p.allVisible).length }; });

async function visit(name, options, steps) {
  const page = await browser.newPage(options), problems = [];
  page.setDefaultTimeout(slow ? 300_000 : 60_000);
  page.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("requestfailed", (r) => problems.push(`request failed: ${r.url()}`));
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  try {
    const t0 = Date.now();
    await page.goto(url + (options.path ?? ""));
    // say what the loading card says every half minute, so a slow start shows where it is
    const said = setInterval(() => page.textContent("#loading-what").then((t) => console.log(`  ${name}, ${((Date.now() - t0) / 1000).toFixed(0)} s: ${t}`)).catch(() => {}), 30_000);
    try { await wait(page, () => window.tupleton?.ready || !document.getElementById("sorry").hidden); } finally { clearInterval(said); }
    const sorry = await page.evaluate(() => (document.getElementById("sorry").hidden ? "" : document.getElementById("sorry").textContent));
    if (sorry) throw new Error(`the page says: ${sorry}`);
    const renderer = await page.evaluate(() => { const gl = window.tupleton.stage?.gl, x = gl?.getExtension("WEBGL_debug_renderer_info"); return gl ? (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "no WebGL 2"; });
    console.log(`${name}: ${renderer}; PostgreSQL up in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (process.env.MUST_BE && !new RegExp(process.env.MUST_BE, "i").test(renderer)) throw new Error(`Chrome did not draw with ${process.env.MUST_BE}`);
    await steps(page);
  } catch (e) { problems.push(`failed: ${e.message.split("\n")[0]}`); await show(page, `${name}-failed`).catch(() => {}); }
  if (problems.length) { failed++; console.log(`not ok ${name}`); for (const p of problems) console.log(`  ${p}`); }
  else console.log(`ok ${name}`);
  await page.close();
}

await visit("desktop", { viewport: { width: 1280, height: 720 }, path: `?quality=${process.env.QUALITY || "0.75"}` }, async (page) => {
  await settle(page, 1500);
  await lit(page, "the old town");
  await show(page, "old-town");
  const version = await page.evaluate(async () => { await window.tupleton.runSql("SELECT version();"); return document.querySelector("#answers td")?.textContent; });
  console.log(`  ${version}`);
  if (!/PostgreSQL 18/.test(version ?? "")) throw new Error("SELECT version() did not answer");
  const founded = await errand(page, "found");
  if (!/Hopper\s*333/.test(founded.replace(/\s+/g, " ").replace(/Hopper /, "Hopper"))) console.log(`  (the answers: ${founded.slice(0, 200)})`);
  let c = await cargo(page);
  console.log(`  the harbour: ${JSON.stringify(c)}`);
  if (!c || c.live !== 2000) throw new Error("the harbour has no 2000 crates");
  await settle(page, 6500);
  await lit(page, "the harbour");
  await show(page, "harbour");
  await errand(page, "busy");
  c = await cargo(page);
  console.log(`  after the busy day: ${JSON.stringify(c)}`);
  if (!(c.dead >= 600)) throw new Error("the UPDATE left no dead tuples");
  await errand(page, "sweep");
  c = await cargo(page);
  console.log(`  after VACUUM: ${JSON.stringify(c)}`);
  if (c.dead !== 0 || !c.visible) throw new Error("VACUUM did not sweep");
  await errand(page, "rollback");
  const lamp = await page.evaluate(() => window.tupleton.model.xacts.at(-1));
  console.log(`  after the rollback, the newest lamp: ${JSON.stringify(lamp)}`);
  if (lamp.status !== 2) throw new Error("the rolled-back transaction is not aborted in pg_xact");
  const master = await errand(page, "plpgsql");
  if (!/tallied 6 ships/.test(master)) throw new Error(`PL/pgSQL: ${master.slice(0, 200)}`);
  await page.evaluate(() => window.tupleton.pick("cargo", 0));
  await wait(page, () => /pd_lsn/.test(document.getElementById("inspect-body").textContent));
  console.log(`  page 0 of cargo: ${(await page.textContent("#inspect .sub")).trim()}`);
  await settle(page, 1500);
  await show(page, "inspector");
  // A GPU program, edited wrong, then right.
  await page.click("#open-code", { force: true });
  await wait(page, () => document.querySelector("#src textarea").value.includes("PROGRAM-ID. PAINT"));
  const paint = await page.inputValue("#src textarea");
  await page.fill("#src textarea", paint.replace("01 WINDOW-POWER ", "01 WINDOW-POWER-X "));
  await wait(page, () => document.getElementById("said").classList.contains("bad"));
  console.log(`  a mistake in PAINT: ${await page.textContent("#said")}`);
  await page.fill("#src textarea", paint.replace(/(01 WINDOW-POWER +COMP-1 VALUE )[\d.]+\./, "$16."));
  await wait(page, () => /Compiled/.test(document.getElementById("said").textContent));
  await settle(page, 1200);
  await lit(page, "the town with brighter windows");
  await show(page, "paint-changed");
  await page.fill("#src textarea", paint);
  await wait(page, () => /original/.test(document.getElementById("said").textContent));
  await page.click("#code-close", { force: true });
});

await visit("night", { viewport: { width: 1280, height: 720 }, path: "?quality=0.75&night&errand=found" }, async (page) => {
  await wait(page, () => window.tupleton.model.relations.some((r) => r.name === "cargo"));
  await page.evaluate(() => { const T = window.tupleton, d = T.town.districts.find((x) => x.rel.name === "cargo"); T.look(d.x - 44, d.z - 40, 30); });
  await settle(page, 7000);
  await lit(page, "the harbour at night", 0.008);
  await show(page, "night");
});

await visit("phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, path: "?quality=0.6" }, async (page) => {
  await settle(page, 1500);
  await lit(page, "the old town on a phone");
  await show(page, "phone");
});

await browser.close();
server.close();
console.log(failed ? `${failed} failed` : "all good");
process.exit(failed ? 1 : 0);
