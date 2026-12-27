#!/bin/sh
# Lay the site out in $1: the page and everything it imports, as they are in the repo, and the
# database: PostgreSQL in COBOL in WebAssembly (gzipped) and its data directory, from pg/out
# (pg/build.sh makes them).
set -eu
out=${1:-_site}
pg=${PG_OUT:-pg/out}
rm -rf "$out"; mkdir -p "$out/vendor/cob3d" "$out/pg"
cp index.html "$out"/
cp -r app cobol "$out"/
cp -r vendor/cob3d/src vendor/cob3d/cobol vendor/cob3d/vendor "$out/vendor/cob3d/"
cp "$pg/tupleton.wasm.gz" "$pg/tupleton.pack" "$out/pg/"
cp COPYRIGHT.postgresql LICENSE "$out"/
touch "$out/.nojekyll"
echo "built $out"
