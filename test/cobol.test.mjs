// Every program of the page compiles to GLSL, in every pass the page draws, and if Khronos's
// glslangValidator is installed it has to agree that the GLSL is good. Lines stay inside column 72.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compile } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { FULL_SCREEN } from "../vendor/cob3d/vendor/cobgl/src/library.js";
import { PROGRAMS, QUIET, BOOKS, passes } from "../app/programs.js";
import { createRender, SHAPES } from "../app/render.js";
import { BOOKS as ENGINE_BOOKS } from "../vendor/cob3d/src/cob3d.js";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(root + p, "utf8");
const has = (tool, arg) => { try { execFileSync(tool, [arg], { stdio: "ignore" }); return true; } catch { return false; } };
const own = Object.fromEntries([...PROGRAMS.map((p) => p.name), ...QUIET].map((n) => [n, read(`cobol/${n}.cob`)]));
const ownBooks = Object.fromEntries(BOOKS.map((n) => [n, read(`cobol/${n}.cpy`)]));
const engineBooks = Object.fromEntries(ENGINE_BOOKS.map((n) => [n, read(`vendor/cob3d/cobol/${n}.cpy`)]));
const books = { ...engineBooks, ...ownBooks };

test("every line of our COBOL is inside column 72", () => {
  for (const [name, source] of Object.entries({ ...own, ...ownBooks })) {
    source.split("\n").forEach((l, i) => assert.ok(l.length <= 72, `${name} line ${i + 1} is ${l.length} columns wide`));
  }
});

test("every pass compiles to GLSL, and glslangValidator agrees", () => {
  const validator = has("glslangValidator", "--version"), dir = mkdtempSync(join(tmpdir(), "glsl-"));
  const seen = new Set();
  for (const shadows of [true, false]) for (const pass of passes(own, createRender().layout(), SHAPES, { shadows })) {
    const opts = { books: { ...books, ...pass.books }, memory: true, dials: true };
    const vertex = compile(pass.vertex ?? FULL_SCREEN, { ...opts, file: pass.vertexFile ?? "FULL" });
    const pixel = compile(pass.pixel, { ...opts, file: pass.file, from: vertex });
    for (const [made, ext] of [[vertex, "vert"], [pixel, "frag"]]) {
      if (seen.has(made.code)) continue;
      seen.add(made.code);
      const file = join(dir, `${pass.name.replace(/\W/g, "_")}.${ext}`);
      writeFileSync(file, made.code);
      if (validator) {
        try { execFileSync("glslangValidator", [file], { stdio: "pipe" }); }
        catch (e) { assert.fail(`${pass.name} ${ext}: ${e.stdout}`); }
      }
    }
  }
  console.log(`${seen.size} shaders${validator ? ", all validated by glslangValidator" : " (glslangValidator is not installed)"}`);
});

test("PAINT has dials to turn", () => {
  const d = compile(own.PAINT, { books: { ...books, SHAPES: "" }, memory: true, dials: true }).dials ?? [];
  assert.ok(d.length >= 3, `PAINT dials: ${d.map((x) => x.name)}`);
});
