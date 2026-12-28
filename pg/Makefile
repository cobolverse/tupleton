# pg/Makefile: PostgreSQL 18.7, from its C to COBOL (cobolc) to WebAssembly, and a data directory
# made by that same WebAssembly. Run by oxmake (github.com/iladin/oxmake), whose .CACHE keeps every
# expensive output under a key made of its recipe and the content of its inputs: a build that has
# seen the same inputs before, here or in CI, copies the output back instead of making it again.
#
#   oxmake -C WORK -f pg/Makefile REPO=$PWD COBOLC=../cobolc -jauto
#
# The recipes name WORK, REPO and COBOLC by absolute path, and .CACHE_ROOTS keeps those three out
# of the keys, so a checkout anywhere shares the cache. That holds only while no output records
# where it was built: objects are compiled from a copy of their source, and initdb is configured
# for /tupleton and installed under pgnative/inst. A recipe changed by even one character makes a
# new key: keep echo and quiet changes out of the big ones.
#
#   src/.patched        the PostgreSQL source, checked against its SHA-256, with pg/patches applied
#   bc/pgall.bc ...     the backend, PL/pgSQL and Snowball as wasm32 LLVM bitcode (pg/pgcc)
#   pg.cob              all of it, translated by cobolc: millions of lines of COBOL
#   parts/              pg.cob cut at END PROGRAM into parts that compile in parallel
#   obj/*.o             each part, by GnuCOBOL's C and wasi-sdk's clang, as a wasm object
#   tupleton.wasm       the objects, libcob and the cobolc runtime, linked
#   frontend.tar        initdb and the share files, built natively with gcc -m32 (wasm32's sizes)
#   tupleton.pack       initdb, driving the WebAssembly postgres under node: the data directory
#   out/                what the page loads, gzipped
ifeq ($(filter oxmake,$(.FEATURES)),)
$(error pg/Makefile needs oxmake for its cache: cargo install --git https://github.com/iladin/oxmake)
endif
REPO    ?= $(abspath $(dir $(lastword $(MAKEFILE_LIST)))/..)
HERE    := $(REPO)/pg
COBOLC  ?= $(abspath $(REPO)/../cobolc)
override COBOLC := $(abspath $(COBOLC))
SDK     ?= $(COBOLC)/build/tools/wasi-sdk
OURO    := $(COBOLC)/build/ouro
COBSRC  := $(OURO)/src/gnucobol3-3.1.2
MEM     := 268435456
RT      := $(COBOLC)/build/rt-$(MEM)
PGV     := REL_18_7
PGSHA   := 45f3415b3de739c02d44e2f753867f20896412ba7856a145e6865dd96a73e2a4
SRC     := $(CURDIR)/src/postgres-$(PGV)
PARTS   ?= 46
J       := $(or $(JOBS),$(shell nproc))
THIS    := $(HERE)/Makefile
SHELL   := /bin/bash
.SHELLFLAGS := -euo pipefail -c

# What the keys can't see by reading files: the tools' versions, and the translator.
TOOLS      := $(shell { clang --version; llvm-link --version; cobc --version; gcc --version; "$(SDK)/bin/clang" --version; } 2>&1 | grep -v '^InstalledDir:' | sha256sum | cut -c1-16)
TRANSLATOR := $(shell cat $(COBOLC)/src/*.cob $(COBOLC)/bin/c2cob $(COBOLC)/tools/build-wasi-libc.sh 2>/dev/null | sha256sum | cut -c1-16)
.CACHE_KEY = $(TOOLS) $(PGSHA)
.CACHE_ROOTS = $(CURDIR) $(REPO) $(COBOLC)
pg.cob: .CACHE_KEY = $(TOOLS) $(PGSHA) $(TRANSLATOR)
.MKDIRS:
.DELETE_ON_ERROR:
# a changed recipe remakes its target, as a changed input does
.TRACK_RECIPES:

PG_INPUTS := $(HERE)/patches/wasi.patch $(HERE)/pgcc $(HERE)/mkdl.sh $(HERE)/port/pgwasi_port.c \
             $(sort $(shell find $(HERE)/include -type f)) $(COBOLC)/tools/build-wasi-libc.sh
CPPFLAGS  := -nostdlibinc -I$(HERE)/include -include pgwasi_compat.h -D_WASI_EMULATED_SIGNAL -D_WASI_EMULATED_MMAN \
             -D_WASI_EMULATED_PROCESS_CLOCKS -D_WASI_EMULATED_GETPID

.PHONY: all
all: out/tupleton.wasm.gz out/tupleton.pack out/BUILD.txt

src/.patched: $(HERE)/patches/wasi.patch
	@echo "== PostgreSQL $(PGV) source"
	[[ -f postgres-$(PGV).tar.gz ]] || curl -fsSL -o postgres-$(PGV).tar.gz https://github.com/postgres/postgres/archive/refs/tags/$(PGV).tar.gz
	echo "$(PGSHA)  postgres-$(PGV).tar.gz" | sha256sum -c -
	rm -rf $(SRC) && tar -xzf postgres-$(PGV).tar.gz -C src
	for p in $(HERE)/patches/*.patch; do (cd $(SRC) && patch -s -p1 < "$$p"); done
	touch $@

# configure tests with wasi-sdk's own clang and libc; pgcc then compiles against cobolc's
bc/pgall.bc bc/pgwasi_dl.c bc/libpgport_srv.a bc/libpgcommon_srv.a &: $(PG_INPUTS) | src/.patched
	@echo "== PostgreSQL's backend as wasm32 bitcode"
	rm -rf pgbuild && mkdir -p pgbuild
	cd pgbuild && $(SRC)/configure --host=wasm32-unknown-wasi --with-template=linux \
	  CC="$(SDK)/bin/clang --target=wasm32-wasip1 --sysroot=$(SDK)/share/wasi-sysroot" \
	  CFLAGS="-O1 -D_WASI_EMULATED_SIGNAL -D_WASI_EMULATED_MMAN -D_WASI_EMULATED_PROCESS_CLOCKS -D_WASI_EMULATED_GETPID" \
	  LIBS="-lwasi-emulated-signal -lwasi-emulated-mman -lwasi-emulated-process-clocks -lwasi-emulated-getpid" \
	  --without-readline --without-zlib --without-icu --without-openssl --without-llvm --without-zstd --without-lz4 > configure.log
	# (the server keeps its configure line and CC for the pg_config view, and each source file's
	# path for its error locations: those name where the build ran, so the configure line names
	# the SDK as wasi-sdk, pgcc is found on PATH, and pgcc maps the source tree's path away)
	sed -i '/^#define CONFIGURE_ARGS /s|$(SDK)|wasi-sdk|g' pgbuild/src/include/pg_config.h
	for d in "src/backend generated-headers" src/port src/common "src/backend postgres" \
	         "src/pl/plpgsql/src plpgsql.so" "src/backend/snowball dict_snowball.so"; do \
	  set -- $$d; COBOLC=$(COBOLC) PGSRC=$(SRC) PATH="$(HERE):$$PATH" make -s -j$(J) CC=pgcc -C pgbuild/$$1 $${2:-} > pgbuild/make.log 2>&1 \
	    || { tail -40 pgbuild/make.log; exit 1; }; \
	done
	cp pgbuild/src/pl/plpgsql/src/plpgsql.so bc/plpgsql.bc
	cp pgbuild/src/backend/snowball/dict_snowball.so bc/dict_snowball.bc
	$(HERE)/mkdl.sh bc/pgwasi_dl.c plpgsql=bc/plpgsql.bc dict_snowball=bc/dict_snowball.bc
	llvm-link pgbuild/src/backend/postgres bc/plpgsql.renamed.bc bc/dict_snowball.renamed.bc -o bc/pgall.bc
	cp pgbuild/src/port/libpgport_srv.a pgbuild/src/common/libpgcommon_srv.a bc/

pg.cob: bc/pgall.bc bc/pgwasi_dl.c bc/libpgport_srv.a bc/libpgcommon_srv.a $(HERE)/port/pgwasi_port.c
	@echo "== one module, translated to COBOL"
	cd bc && COBOLC_CPPFLAGS="$(CPPFLAGS)" $(COBOLC)/bin/c2cob -S --wasi --mem=256M $(HERE)/port/pgwasi_port.c \
	  pgwasi_dl.c pgall.bc libpgport_srv.a libpgcommon_srv.a -o $(CURDIR)/pg.cob
	echo "pg.cob: $$(wc -l < $@) lines of COBOL, $$(grep -c '^ *PROGRAM-ID\.' $@) programs"

# Cut into parts. A part that comes out the same keeps its file, so its object stays valid.
parts/.split: pg.cob
	$(COBOLC)/tools/web/split-cob.sh pg.cob $(PARTS) parts
	touch $@

# The second half needs the parts' names, which only exist once pg.cob is cut: a second make
# (with the same cache, OXMAKE_CACHE) compiles and links them.
ifneq ($(PHASE),2)
.CACHE: bc/pgall.bc pg.cob frontend.tar tupleton.pack
tupleton.wasm: parts/.split
	$(MAKE) -f $(THIS) REPO=$(REPO) COBOLC=$(COBOLC) PHASE=2 tupleton.wasm
else
.CACHE: obj/%.o tupleton.wasm
OBJS    := $(patsubst parts/%.cob,obj/%.o,$(sort $(wildcard parts/pg-*.cob)))
RTOBJS  := obj/rt-main.o obj/rt-core.o obj/rt-softfloat.o obj/rt-wasi.o
ABI     := $(RT)/cobolc-abi.cpy $(sort $(wildcard $(COBOLC)/runtime/*.cpy))
COBC    := cobc -C -free -fstatic-call -frelax-syntax-checks -D COBOLC-WASM -I $(RT) -I $(COBOLC)/runtime
CFLAGS  := --target=wasm32-wasip1 -O2 -fno-strict-aliasing -Wno-everything -I$(COBSRC) -I$(OURO)/cob-build \
           -I$(OURO)/include -D_WASI_EMULATED_SIGNAL -D__wasm_exception_handling__
# cobc -C writes FILE.c, FILE.c.h and FILE.c.l.h beside where it is told; each object gets a
# directory of its own so parallel compiles don't meet. The object keeps its source's name for
# error messages, so the source is copied in and named without a directory.
define compile
	rm -rf $(@D)/$(N).tmp && mkdir -p $(@D)/$(N).tmp && cp $< $(@D)/$(N).tmp/
	cd $(@D)/$(N).tmp && $(COBC) $(1) -o $(N).c $(notdir $<) 2>&1 | grep -v -e _FORTIFY_SOURCE -e 'previous definition' -e 'duplicate USING' -e 'in paragraph' >&2 || true
	"$(SDK)/bin/clang" $(CFLAGS) -c $(@D)/$(N).tmp/$(N).c -o $@
	@echo "  $(notdir $<): $$(wc -l < $<) lines of COBOL -> $$(wc -l < $(@D)/$(N).tmp/$(N).c) lines of C -> $$(wc -c < $@) bytes of wasm"
	rm -rf $(@D)/$(N).tmp
endef
N = $(basename $(notdir $@))
obj/%.o: parts/%.cob $(ABI)
	$(call compile,)
obj/rt-main.o: $(COBOLC)/runtime/cobolc-main.cob $(ABI)
	$(call compile,-x)
obj/rt-%.o: $(COBOLC)/runtime/%.cob $(ABI)
	$(call compile,)
tupleton.wasm: $(RTOBJS) $(OBJS) $(sort $(wildcard $(OURO)/libcob/*.bc)) $(OURO)/lib/libgmp.a $(OURO)/lib/libshim.a
	@echo "== linked: $(words $(OBJS)) parts of COBOL and the runtime"
	"$(SDK)/bin/clang" $(CFLAGS) -Wl,-z,stack-size=33554432 -Wl,--max-memory=1073741824 $(filter %.o,$^) \
	  $(sort $(wildcard $(OURO)/libcob/*.bc)) $(OURO)/lib/libgmp.a $(OURO)/lib/libshim.a -o $@
	ls -la $@ | awk '{printf "  %s: %.1f MB of WebAssembly\n", $$9, $$5/1048576}'
endif

# initdb is a frontend program: built natively, but with -m32, so its sizes match wasm32's
# (from a source tree of its own: it builds while the backend does, and two builds out of one
# tree step on each other's generated headers)
frontend.tar: $(HERE)/patches/wasi.patch | src/.patched
	@echo "== initdb and the share files, built with gcc -m32"
	rm -rf pgnative && mkdir -p pgnative/src && tar -xzf postgres-$(PGV).tar.gz -C pgnative/src
	for p in $(HERE)/patches/*.patch; do (cd pgnative/src/postgres-$(PGV) && patch -s -p1 < "$$p"); done
	cd pgnative && src/postgres-$(PGV)/configure CC="gcc -m32" --prefix=/tupleton --without-readline \
	  --without-zlib --without-icu --without-openssl --without-llvm --without-zstd --without-lz4 > configure.log
	# (PostgreSQL makes its generated headers only when its make is the top one, MAKELEVEL 0, and
	# under this makefile it isn't: so ask for them first)
	make -s -C pgnative/src/backend generated-headers > pgnative/make.log 2>&1 || { tail -40 pgnative/make.log; exit 1; }
	make -s -j$(J) -C pgnative >> pgnative/make.log 2>&1 || { tail -40 pgnative/make.log; exit 1; }
	make -s -C pgnative install DESTDIR=$(CURDIR)/pgnative/inst > /dev/null
	# (initdb links libpq dynamically, so libpq goes in the tar too; the native server modules
	# beside it stay out: they record the path they were built at, and nothing here runs them)
	cd pgnative/inst/tupleton && tar -cf $(CURDIR)/$@ bin/initdb lib/libpq.so* share/postgresql

# The data directory, by initdb driving the very WebAssembly the page runs (tools/pgrun.mjs), as
# the page's own packed file. initdb finds postgres beside itself: pg/postgres-node.sh.
INITDB := -E UTF8 --locale=C --wal-segsize=1 -U postgres -A trust --no-sync --no-instructions \
          -c dynamic_shared_memory_type=sysv -c file_extend_method=write_zeros -c io_method=sync \
          -c max_parallel_workers_per_gather=0 -c max_files_per_process=200 -c shared_buffers=16MB
tupleton.pack: tupleton.wasm frontend.tar $(HERE)/postgres-node.sh $(REPO)/tools/pgrun.mjs $(REPO)/tools/pack.mjs $(REPO)/app/wasi.js
	@echo "== initdb, driving PostgreSQL in COBOL in WebAssembly"
	rm -rf root && mkdir -p root/bin root/lib && tar -xf frontend.tar -C root && mv root/share/postgresql root/share.pg && rmdir root/share && mv root/share.pg root/share
	cp tupleton.wasm root/bin/ && sed "s|@PGRUN@|$(REPO)/tools/pgrun.mjs|" $(HERE)/postgres-node.sh > root/bin/postgres && chmod +x root/bin/postgres
	touch root/lib/plpgsql.so root/lib/dict_snowball.so
	# initdb names the share directory by its path here, and the server's COPY reads it by that path
	# (through a shell variable, so the path stands on its own where .CACHE_ROOTS can find it)
	here=$(CURDIR); mkdir -p "root$$here/root" && ln -sfn "$$here/root/share" "root$$here/root/share"
	time env LD_LIBRARY_PATH=$(CURDIR)/root/lib root/bin/initdb -D $(CURDIR)/root/data -L $(CURDIR)/root/share $(INITDB) | sed -e 's/\(bootstrap\|backend\)> //g'
	node $(REPO)/tools/pack.mjs root $@
	rm -rf root

out/tupleton.wasm.gz: tupleton.wasm
	gzip -6 -n -c tupleton.wasm > $@
out/tupleton.pack: tupleton.pack
	cp $< $@
out/BUILD.txt: out/tupleton.wasm.gz out/tupleton.pack
	{ echo "postgres $(PGV), cobolc $$(git -C $(COBOLC) rev-parse --short HEAD 2>/dev/null || echo unknown), built by oxmake"; \
	  echo "pg.cob: $$(wc -l < pg.cob) lines, $$(grep -c '^ *PROGRAM-ID\.' pg.cob) programs"; \
	  echo "tupleton.wasm: $$(stat -c %s tupleton.wasm) bytes"; } > $@
	cat $@
