#!/usr/bin/env bash
# pg/build.sh: PostgreSQL 18.7, from its C to COBOL (cobolc) to WebAssembly, and a data directory
# made by that same WebAssembly: pg/Makefile, run by oxmake with its cache.
#
#   WORK=build COBOLC=../cobolc OXMAKE_CACHE=~/.cache/oxmake pg/build.sh [target...]
#
# The results go to pg/out (or OUT). Run it again and everything that was made from the same
# inputs before comes out of the cache.
set -euo pipefail
REPO="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
WORK="$(mkdir -p "${WORK:-$REPO/build}" && cd "${WORK:-$REPO/build}" && pwd)"
COBOLC="$(cd "${COBOLC:-$REPO/../cobolc}" && pwd)"
OUT="${OUT:-$REPO/pg/out}"
OXMAKE="${OXMAKE:-oxmake}"
command -v "$OXMAKE" > /dev/null || { echo "pg/build.sh needs oxmake: cargo install --git https://github.com/iladin/oxmake" >&2; exit 1; }
# cobolc's runtime for this memory size is built in cobolc's own tree. (PostgreSQL's own makefiles
# run under GNU make 4.3 on Ubuntu, which only reads a pipe jobserver: hence --jobserver-style=pipe)
make -s -C "$COBOLC" all MEM=268435456 > /dev/null
export OXMAKE_CACHE="${OXMAKE_CACHE:-$HOME/.cache/oxmake}"
time "$OXMAKE" -C "$WORK" -f "$REPO/pg/Makefile" REPO="$REPO" COBOLC="$COBOLC" -j"${JOBS:-$(nproc)}" --jobserver-style=pipe "${@:-all}"
"$OXMAKE" --cache-stats 2>/dev/null || true
mkdir -p "$OUT" && cp "$WORK"/out/* "$OUT"/
