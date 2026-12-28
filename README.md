# Tupleton

**PostgreSQL, compiled to COBOL, running in your browser, drawn as a harbour town by COBOL.**

PostgreSQL 18.7's own C, the whole server, was translated to COBOL by [cobolc](https://github.com/cobolverse/cobolc):
4.6 million lines in 15,750 programs. That COBOL was compiled to WebAssembly, and the page runs it. Every errand you
send starts the server in single-user mode in the tab, runs your SQL, and shuts it down with a checkpoint. Then the
page reads the files the server left behind and redraws the town from them, with
[cob3d](https://github.com/cobolverse/cob3d), the COBOL 3D engine.

- **A district is a table.** The grey stone quarter is the system catalogs: `pg_class`, `pg_attribute` and the rest.
- **A house is an 8 KB heap page**, one storey to every eight line pointers and one window to each. Amber is a live
  tuple, bright cream one the last run wrote, red with the curtains drawn a dead tuple waiting for VACUUM, blue a
  frozen one, teal a HOT redirect, bricked up a line pointer marked dead. A green lamp on the roof means the page is
  all-visible. The ground under a house is darker the fuller the page.
- **A tree is a B-tree index**: a length of trunk to each level, a ball of leaves to each leaf page, browner with dead
  entries.
- **The train is the write-ahead log**: a wagon for each record the last run wrote, coloured by resource manager, and
  lights flying from the goods shed to the pages the records changed.
- **The ledger tower is `pg_xact`**, a lamp for each of the last 48 transactions: green committed, red aborted.
  **The clock** shows the minute of the last checkpoint, from `pg_control`.

Click a house to read its page: the header, every line pointer, each tuple's `xmin` and `xmax` and whether those
transactions committed. The COBOL that paints the town is on the page too, and you can edit it while it draws.

## What is and isn't ported

Ported, through cobolc, and running in the browser:

- the whole backend: parser, planner, executor, access methods (heap, B-tree, GIN, GiST, BRIN, hash), WAL, the buffer
  manager, VACUUM, the catalogs, every built-in type and function;
- PL/pgSQL;
- the Snowball stemmers for full-text search.

Not ported, or not running:

- **Single-user mode only.** There is no postmaster, so no client connections, no autovacuum, no background writer
  or checkpointer, and no parallel workers. A browser tab has no processes to fork.
- **One run per batch.** Each errand starts the server, runs, and shuts it down; the data directory stays in memory
  between runs. It is lost when you reload.
- **initdb is native.** The data directory was made by initdb built with `gcc -m32`, driving the same
  WebAssembly server the page runs, under node (initdb itself is a frontend program and was not translated).
  Its sizes match wasm32's.
- The C was compiled for wasm32 by clang first: cobolc translates LLVM IR. So `SELECT version()` says
  *compiled by clang*, which is the compiler that read PostgreSQL's C on its way to COBOL.
- No extensions beyond PL/pgSQL and Snowball, no SSL, ICU, zlib, LZ4 or Zstandard.

The numbers, from `pg/out/BUILD.txt` and cobolc's [ROADMAP item 29](https://github.com/cobolverse/cobolc/blob/main/docs/ROADMAP.md):
791 object files, 1.7 million lines of LLVM IR in 15,493 functions, 4.6 million lines of COBOL, 12 minutes to
translate. Compiled natively the COBOL is a 339 MB program, on which initdb takes 2 minutes (0.3 s on PostgreSQL
built natively). As WebAssembly it is a 128 MB module, 24 MB gzipped, that starts in about 1.3 s, and initdb on
it under node takes 47 s.

## Building

```sh
git clone https://github.com/cobolverse/cobolc ../cobolc   # at the commit in pg/COBOLC
make -C ../cobolc all wasi-libc libcob-bc && ../cobolc/tools/web/get-wasi-sdk.sh
cargo install --git https://github.com/iladin/oxmake        # at the commit in pg/OXMAKE
bash pg/build.sh            # writes pg/out
npm test                    # the errands, on the COBOL, in node
sh site/build.sh _site && npx serve _site
```

`pg/build.sh` runs `pg/Makefile` under [oxmake](https://github.com/iladin/oxmake), whose `.CACHE` keeps each
step's output (the bitcode, `pg.cob`, each of the 46 COBOL parts compiled to wasm, the link, initdb's data
directory) under a key made of its recipe and the content of its inputs. From nothing it took 27 minutes
on four cores here, most of it translating and compiling the parts; with the cache, in an empty work directory, 9 s, with
byte-identical results. A change rebuilds only the steps its inputs reach. CI keeps oxmake's cache between runs.

It needs GnuCOBOL 3, LLVM 18, `gcc-multilib`, bison, flex and node. `pg/patches/wasi.patch` is the whole of what
PostgreSQL itself needed changed: WASI has no self-pipe, no `getuid`, no `dup`, no `/dev/urandom` and no
`locale -a`.

## Credits and licenses

Tupleton is MIT licensed (`LICENSE`). PostgreSQL is © the PostgreSQL Global Development Group and the Regents of
the University of California, under the PostgreSQL License: see `COPYRIGHT.postgresql`. The WebAssembly the page
serves is built from PostgreSQL's source and carries that license. The renderer's passes and blocks are from
[Ferrite](https://github.com/cobolverse/ferrite); the fonts are IBM Plex, under the SIL Open Font License.
