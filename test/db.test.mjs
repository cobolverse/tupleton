// PostgreSQL, compiled to COBOL and then to WebAssembly, run in node as the page runs it: from the
// gzipped module and the packed data directory in pg/out (pg/build.sh). Every errand runs, in
// order, and gives the answers PostgreSQL gives; the town's model is read back out of the files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { openDb } from "../app/db.js";
import { ERRANDS } from "../app/errands.js";
import { splitSql } from "../app/pg.js";
import { layout } from "../app/town.js";

const out = new URL("../pg/out/", import.meta.url).pathname, have = existsSync(out + "tupleton.wasm.gz");

test("statements split where psql would split them", () => {
  assert.deepEqual(splitSql("SELECT 1; SELECT ';' AS \"a;b\"; DO $x$ BEGIN NULL; END $x$; -- c;\n"), ["SELECT 1", "SELECT ';' AS \"a;b\"", "DO $x$ BEGIN NULL; END $x$"]);
});

test("the errands run on PostgreSQL in COBOL", { skip: !have && "no pg/out (pg/build.sh makes it)", timeout: 600_000 }, async () => {
  const module = await WebAssembly.compile(gunzipSync(readFileSync(out + "tupleton.wasm.gz")));
  const db = await openDb(module, readFileSync(out + "tupleton.pack"));
  let r = await db.run({ sql: "SELECT version();", quiet: true });
  assert.match(r.results[0].rows[0][0], /^PostgreSQL 18\.7 on wasm32/);
  const town = layout(r.model);
  assert.ok(town.districts.some((d) => d.rel.name === "pg_class"), "the old town has pg_class");
  const by = {};
  for (const e of ERRANDS) {
    r = await db.run({ sql: e.sql });
    assert.equal(r.code, 0, `${e.id}: the backend exited with ${r.code}`);
    for (const x of r.results) assert.ok(!x.error, `${e.id}: ${x.sql}: ${x.error}`);
    by[e.id] = r;
  }
  const rows = (id) => by[id].results.at(-1).rows;
  assert.deepEqual(rows("found").map((x) => x[1]), ["333", "334", "334", "333", "333", "333"]);
  assert.deepEqual(rows("busy"), [["666"]]);
  assert.deepEqual(rows("storm"), [["1600"]]);
  assert.deepEqual(rows("rollback"), [["1600"]]);
  assert.equal(by.rollback.model.xacts.at(-1).status, 2, "the rolled-back transaction is aborted in pg_xact");
  assert.ok(by.plpgsql.results.some((x) => x.messages.some((m) => m.text === "tallied 6 ships")));
  assert.match(rows("words")[0][0], /'ship':2/);
  assert.equal(rows("words")[0][1], "t");
  const cargo = (id) => by[id].model.relations.find((x) => x.name === "cargo");
  const sum = (rel, k) => rel.pages.reduce((n, p) => n + p[k], 0);
  assert.equal(sum(cargo("found"), "live"), 2000);
  assert.equal(sum(cargo("found"), "fresh"), 2000);
  assert.ok(sum(cargo("busy"), "dead") >= 666);
  assert.equal(sum(cargo("sweep"), "dead"), 0, "VACUUM leaves no dead tuples");
  assert.ok(cargo("freeze").pages.every((p) => p.allVisible), "VACUUM FREEZE sets every page all-visible");
  assert.notEqual(cargo("rebuild").filenode, cargo("freeze").filenode, "VACUUM FULL writes a new file");
  assert.ok(by.found.model.wal.length > 1000 && by.found.model.wal.some((w) => w.rm === "Heap"), "the INSERT's WAL is read back");
});
