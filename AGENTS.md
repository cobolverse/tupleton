# Working on Tupleton

- The page is static: `index.html` imports `app/main.js`, which compiles `cobol/` with the vendored cob3d and cobgl.
  PostgreSQL runs in `app/worker.js`; `app/db.js` runs the stand-alone backend once per batch and reads the data
  directory back into the town's model (`app/pages.js` decodes heap pages, B-trees, pg_xact, WAL and pg_control).
- `pg/build.sh` runs `pg/Makefile` under oxmake (pinned in `pg/OXMAKE`), with its `.CACHE`: PostgreSQL 18.7 to
  wasm32 bitcode (`pg/pgcc`), one module translated by cobolc, the COBOL compiled to WebAssembly part by part, and
  initdb driving that WebAssembly under node (`tools/pgrun.mjs`). Output goes to `pg/out`. `pg/COBOLC` pins the
  cobolc commit; translator or runtime changes belong in cobolverse/cobolc. `.CACHE_ROOTS` keeps the work directory,
  the repo and cobolc out of the cache keys, so any checkout shares the cache, as long as no output records the
  path it was built at: compile from relative or copied sources, and install under a fixed prefix.
- `app/wasi.js` is the page's WASI: an in-memory tree, an inode per node, stdio as character devices. Node's own WASI
  crashes on this module, so the tests use ours too.
- Nothing on the page is a stand-in for PostgreSQL: every answer and every window comes from the COBOL backend's output
  and the files it wrote. Keep it that way.
- COBOL lines stay within column 72. Reserved words break the build. OCCURS subscripts start at 1.
- Before a PR: `npm test` (it runs the errands when `pg/out` exists), then
  `sh site/build.sh _site && node site/check.mjs _site`. CI also runs it on Direct3D 11.
- Engine changes belong in cobolverse/cob3d; re-vendor after they merge.
