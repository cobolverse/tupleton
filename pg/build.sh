#!/usr/bin/env bash
# pg/build.sh: PostgreSQL 18.7, from its C to COBOL (cobolc) to WebAssembly, and a data directory
# made by that same COBOL. Each stage leaves its result in $WORK and is skipped when it is there.
#
#   WORK=build COBOLC=../cobolc pg/build.sh [stage...]
#
# stages, in order:
#   source    the PostgreSQL source, checked against its SHA-256, with pg/patches applied
#   bitcode   configure for wasm32 and compile the backend, PL/pgSQL and Snowball with pg/pgcc:
#             every .o is wasm32 LLVM bitcode, cobolc's input
#   cobol     link it into one module and translate it: pg.cob, millions of lines of COBOL
#   native    the COBOL, compiled by GnuCOBOL for this machine (postgres.cobol), to run initdb
#   frontend  initdb, built natively with gcc -m32 so its sizes match wasm32's
#   datadir   initdb, driving the COBOL postgres: the data directory the page starts from
#   wasm      the same COBOL, compiled by GnuCOBOL's C and clang to WebAssembly (tupleton.wasm)
#   site      the wasm, the data directory and the share files, laid out for the page
set -euo pipefail
HERE="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
WORK="$(mkdir -p "${WORK:-$REPO/build}" && cd "${WORK:-$REPO/build}" && pwd)"
COBOLC="$(cd "${COBOLC:-$REPO/../cobolc}" && pwd)"
export COBOLC
JOBS="${JOBS:-$(nproc)}"
PGV=REL_18_7
PGSHA=45f3415b3de739c02d44e2f753867f20896412ba7856a145e6865dd96a73e2a4
SRC="$WORK/postgres-$PGV"
BLD="$WORK/pgbuild"
SDK="${WASI_SDK:-$COBOLC/build/tools/wasi-sdk}"
MEM=268435456
say() { printf '\n== %s\n' "$*"; }
done_() { [[ -f "$WORK/.$1.done" ]]; }
mark() { touch "$WORK/.$1.done"; }

stage_source() {
  done_ source && return
  say "PostgreSQL $PGV source"
  local tgz="$WORK/postgres-$PGV.tar.gz"
  [[ -f "$tgz" ]] || curl -fsSL -o "$tgz" "https://github.com/postgres/postgres/archive/refs/tags/$PGV.tar.gz"
  echo "$PGSHA  $tgz" | sha256sum -c -
  rm -rf "$SRC"; tar -xzf "$tgz" -C "$WORK"
  for p in "$HERE"/patches/*.patch; do (cd "$SRC" && patch -p1 < "$p"); done
  mark source
}

stage_bitcode() {
  done_ bitcode && return
  say "PostgreSQL's backend as wasm32 bitcode"
  rm -rf "$BLD"; mkdir -p "$BLD"
  # configure tests with wasi-sdk's own clang and libc; pgcc then compiles against cobolc's
  (cd "$BLD" && "$SRC/configure" --host=wasm32-unknown-wasi --with-template=linux \
      CC="$SDK/bin/clang --target=wasm32-wasip1 --sysroot=$SDK/share/wasi-sysroot" \
      CFLAGS="-O1 -D_WASI_EMULATED_SIGNAL -D_WASI_EMULATED_MMAN -D_WASI_EMULATED_PROCESS_CLOCKS -D_WASI_EMULATED_GETPID" \
      LIBS="-lwasi-emulated-signal -lwasi-emulated-mman -lwasi-emulated-process-clocks -lwasi-emulated-getpid" \
      --without-readline --without-zlib --without-icu --without-openssl --without-llvm --without-zstd --without-lz4 > configure.log)
  local mk=(make -s -j"$JOBS" CC="$HERE/pgcc")
  "${mk[@]}" -C "$BLD/src/backend" generated-headers
  "${mk[@]}" -C "$BLD/src/port"
  "${mk[@]}" -C "$BLD/src/common"
  "${mk[@]}" -C "$BLD/src/backend" postgres
  "${mk[@]}" -C "$BLD/src/pl/plpgsql/src" plpgsql.so
  "${mk[@]}" -C "$BLD/src/backend/snowball" dict_snowball.so
  mark bitcode
}

stage_cobol() {
  done_ cobol && return
  say "one module, translated to COBOL"
  local L="$WORK/link"; mkdir -p "$L"
  cp "$BLD/src/pl/plpgsql/src/plpgsql.so" "$L/plpgsql.bc"
  cp "$BLD/src/backend/snowball/dict_snowball.so" "$L/dict_snowball.bc"
  "$HERE/mkdl.sh" "$L/pgwasi_dl.c" plpgsql="$L/plpgsql.bc" dict_snowball="$L/dict_snowball.bc"
  llvm-link "$BLD/src/backend/postgres" "$L/plpgsql.renamed.bc" "$L/dict_snowball.renamed.bc" -o "$L/pgall.bc"
  export COBOLC_CPPFLAGS="-nostdlibinc -I$HERE/include -include pgwasi_compat.h -D_WASI_EMULATED_SIGNAL -D_WASI_EMULATED_MMAN -D_WASI_EMULATED_PROCESS_CLOCKS -D_WASI_EMULATED_GETPID"
  (cd "$L" && time "$COBOLC/bin/c2cob" -S --wasi --mem=256M "$HERE/port/pgwasi_port.c" pgwasi_dl.c pgall.bc \
      "$BLD/src/port/libpgport_srv.a" "$BLD/src/common/libpgcommon_srv.a" -o "$WORK/pg.cob")
  printf 'pg.cob: %s lines of COBOL, %s programs\n' "$(wc -l < "$WORK/pg.cob")" "$(grep -c '^ *PROGRAM-ID\.' "$WORK/pg.cob")"
  mark cobol
}

split_parts() {   # split_parts DIR: pg.cob in parts of about 100,000 lines, rewritten only if changed
  local d="$1" n; n=$(( ($(wc -l < "$WORK/pg.cob") + 99999) / 100000 ))
  mkdir -p "$d"; "$COBOLC/tools/web/split-cob.sh" "$WORK/pg.cob" "$n" "$d"
}

stage_native() {
  done_ native && return
  say "the COBOL, compiled by GnuCOBOL for this machine"
  make -s -C "$COBOLC" all MEM=$MEM > /dev/null
  local RT="$COBOLC/build/rt-$MEM" P="$WORK/native-parts"
  split_parts "$P"
  export COB_CFLAGS="-O0 -pipe" RT COBOLC
  compile() { local p="$1" o="${1%.cob}.o"; [[ -f "$o" && "$o" -nt "$p" ]] && return 0
    cobc -c -free -fstatic-call -frelax-syntax-checks -I "$RT" -I "$COBOLC/runtime" -o "$o.tmp" "$p" 2> "$p.err" \
      && mv "$o.tmp" "$o" || { echo "cobc failed on $p"; head -20 "$p.err"; return 1; }; }
  export -f compile
  ls "$P"/*.cob | xargs -P "$JOBS" -I{} bash -c 'compile {}'
  mkdir -p "$WORK/root/bin"
  cobc -x -free -fstatic-call -o "$WORK/root/bin/postgres.cobol" "$COBOLC/runtime/cobolc-main.cob" "$P"/*.o \
    "$RT/core.o" "$RT/softfloat.o" "$RT/wasi.o" 2>&1 | grep -v -e FORTIFY -e "previous definition" || true
  "$WORK/root/bin/postgres.cobol" -V
  mark native
}

stage_frontend() {
  done_ frontend && return
  say "initdb and the share files, built with gcc -m32"
  local N="$WORK/pgnative"; rm -rf "$N"; mkdir -p "$N"
  (cd "$N" && "$SRC/configure" CC="gcc -m32" --prefix="$N/inst" --without-readline --without-zlib --without-icu \
      --without-openssl --without-llvm --without-zstd --without-lz4 > configure.log)
  make -s -j"$JOBS" -C "$N" > /dev/null
  make -s -C "$N" install > /dev/null
  mkdir -p "$WORK/root/bin" "$WORK/root/lib"
  cp "$N/inst/bin/initdb" "$WORK/root/bin/"
  cp "$HERE/postgres.sh" "$WORK/root/bin/postgres"   # where initdb looks for postgres
  rm -rf "$WORK/root/share"; cp -r "$N/inst/share/postgresql" "$WORK/root/share"
  # the loadable modules are linked in (mkdl.sh); postgres only checks that their files exist
  touch "$WORK/root/lib/plpgsql.so" "$WORK/root/lib/dict_snowball.so"
  mark frontend
}

stage_datadir() {
  done_ datadir && return
  say "initdb, driving PostgreSQL in COBOL"
  local R="$WORK/root"
  # initdb names the share directory by its path here, and the server's COPY reads it by that path
  mkdir -p "$R$R"; ln -sfn "$R/share" "$R$R/share"
  rm -rf "$R/data"
  time "$R/bin/initdb" -D "$R/data" -L "$R/share" -E UTF8 --locale=C --wal-segsize=1 -U postgres -A trust \
    --no-sync --no-instructions -c dynamic_shared_memory_type=sysv -c file_extend_method=write_zeros \
    -c io_method=sync -c max_parallel_workers_per_gather=0 -c max_files_per_process=200 -c shared_buffers=16MB
  mark datadir
}

stage_wasm() {
  done_ wasm && return
  say "the COBOL, compiled to WebAssembly"
  local P="$WORK/wasm-parts"; split_parts "$P"
  JOBS="$JOBS" "$COBOLC/tools/web/build-wasm.sh" -o "$WORK/tupleton.wasm" --mem=$MEM --cobolc-runtime \
    --main "$COBOLC/runtime/cobolc-main.cob" "$P"/*.cob
  mark wasm
}

stage_site() {
  say "the files the page loads"
  local S="${OUT:-$REPO/pg/out}"; rm -rf "$S"; mkdir -p "$S"
  gzip -6 -c "$WORK/tupleton.wasm" > "$S/tupleton.wasm.gz"
  node "$REPO/tools/pack.mjs" "$WORK/root" "$S/tupleton.pack"
  # what went in, for the page's notes and the README
  { echo "postgres $PGV, cobolc $(git -C "$COBOLC" rev-parse --short HEAD 2>/dev/null || echo unknown)"
    printf 'pg.cob: %s lines, %s programs\n' "$(wc -l < "$WORK/pg.cob")" "$(grep -c '^ *PROGRAM-ID\.' "$WORK/pg.cob")"
    printf 'tupleton.wasm: %s bytes\n' "$(stat -c %s "$WORK/tupleton.wasm")"; } > "$S/BUILD.txt"
  cat "$S/BUILD.txt"; ls -la "$S"
}

stages=("$@"); [[ ${#stages[@]} -gt 0 ]] || stages=(source bitcode cobol native frontend datadir wasm site)
for s in "${stages[@]}"; do "stage_$s"; done
