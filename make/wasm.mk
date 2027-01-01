# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
# =============================================================================
#  Choupo  --  WebAssembly build (v0.25+; incremental objects 2026-07-19)
#
#  Compiles the five Choupo binaries to WebAssembly via Emscripten,
#  one .wasm per binary so each can be loaded independently by the
#  worker based on the case's `application` field.
#
#  INCREMENTAL: every source compiles ONCE into a per-mode object tree
#  (build/wasm/<mode>/obj/**.o with -MMD -MP dependency files, separate
#  from the native GCC objects); the five targets LINK the same common
#  objects plus their own application objects.  The common core is never
#  compiled five times, a touched header recompiles only its dependents,
#  and an application-only edit relinks only that target.  The five
#  binaries stay separate modules with their own EXPORT_NAME -- nothing
#  is merged, and although no static-init registration exists to be
#  discarded (Choupo registers builtins EXPLICITLY), the link still uses
#  the explicit object list, never an archive.
#
#  The curated `data/standards/` tree (components, materials, pairs) is NOT
#  embedded in the binaries (C326, 2026-11-19: it was 20 MB inside each of the
#  five .wasm).  It is packed ONCE by emscripten's file_packager into
#      gui/public/wasm/choupoData.data      the bytes of every file, concatenated
#      gui/public/wasm/choupoData.json      {files:[{filename,start,end}], package_uuid}
#  and the worker (gui/public/workers/solverWorker.js) fetches the package once,
#  then writes each file into the MODULE's MEMFS in preRun, at the same path
#  /data/standards/ the engine already looks in.  The component records made by
#  the prediction methods stay out of it (90 MB): the worker fetches the ones a
#  case names, one at a time (gui/scripts/componentPackages.mjs).  The stamp below depends on
#  every FILE under data/standards, so editing a .dat repacks the one package
#  and relinks NOTHING.  Case dicts are written into MEMFS by JS at runtime.
#
#  Outputs (gui/public/wasm/):
#      choupoSolve.{js,wasm}    steady-state solver
#      choupoBatch.{js,wasm}    batch + recipe solver
#      choupoCtrl.{js,wasm}     dynamic + control solver
#      choupoSemiContinuous.{js,wasm}  transient flowsheet, no control loop
#      choupoProps.{js,wasm}    property service + LM fit (v0.38+)
#
#  Usage:
#      make wasm                    # all five, release (-O2)
#      make wasm WASM_MODE=debug    # all five, -O0 -g, assertions
# =============================================================================

EMXX       ?= em++
#  file_packager lives beside emcc in the emscripten tree (3.1.6: a python
#  script, not on PATH).
EM_FILE_PACKAGER ?= $(shell dirname $$(readlink -f $$(command -v $(EMXX))))/tools/file_packager.py
WASM_MODE  ?= release
WASM_DIR   := gui/public/wasm
WASM_BUILD := build/wasm/$(WASM_MODE)
WASM_OBJ   := $(WASM_BUILD)/obj

ifeq ($(WASM_MODE),debug)
    WASM_OPT := -O0 -g3 -gsource-map -sASSERTIONS=1 -sSAFE_HEAP=1
else
    WASM_OPT := -O2
endif

# Compile-time flags (per-object).  Exceptions MUST match the link.
#  `-I.` as in the native build (make/compiler.mk): the project root on the
#  include path so `generated/gitVersion.H` is found.  Without it the WASM
#  engine named no commit -- in its banner, and in the result's `citation`
#  block (DEV.md 4c C171 B), while wasm/version.json beside it did.
WASM_CXXFLAGS := -std=c++17 -fexceptions $(WASM_OPT) -Isrc -I. -MMD -MP

# INITIAL_MEMORY 64 MiB (2026-11-11): the catalogue (20 MB) used to be embedded
# in the data segment and passed the 16 MiB default.  It is now written into
# MEMFS at run time (C326), so the data segment no longer needs the floor, but
# the MEMFS copy still lives in the heap; the floor is kept to avoid growth
# during the load.  Growth stays on.
# Link-time flags.  See CLAUDE.md §13 for the load-bearing rationale of
# each flag (Emscripten 3.1.6 quirks documented there).
WASM_LDFLAGS := \
	-std=c++17 -fexceptions $(WASM_OPT) \
	-sWASM=1 \
	-sALLOW_MEMORY_GROWTH=1 \
	-sINITIAL_MEMORY=67108864 \
	-sMODULARIZE=1 \
	-sFORCE_FILESYSTEM=1 \
	-sENVIRONMENT=web \
	-sINVOKE_RUN=0 \
	"-sEXPORTED_FUNCTIONS=['_run_case','_malloc','_free']" \
	"-sEXPORTED_RUNTIME_METHODS=['FS','ccall','cwrap']"

.PHONY: wasm wasm-gui wasm-steady-props wasm-solve wasm-data wasm-clean

# Immediate (`:=`) and SELF-CONTAINED: wasm.mk is included BEFORE the
# top-level Makefile defines SRCS, and rule PREREQUISITES expand at parse
# time -- the old deferred variables silently expanded EMPTY there, so the
# outputs never depended on the sources at all (the "wasm-clean && make
# wasm" folklore).  Finding the sources here makes the dependency real.
WASM_SRCS     := $(shell find src -name '*.cpp')
WASM_LIB_SRCS := $(filter-out src/applications/%, $(WASM_SRCS))
WASM_APP_SRCS = $(filter src/applications/$(1)/%, $(WASM_SRCS))

# Source -> per-mode object path (src/a/b.cpp -> $(WASM_OBJ)/src/a/b.o).
WASM_OBJ_OF = $(patsubst %.cpp,$(WASM_OBJ)/%.o,$(1))

WASM_LIB_OBJS   := $(call WASM_OBJ_OF,$(WASM_LIB_SRCS))
WASM_SOLVE_OBJS := $(call WASM_OBJ_OF,$(call WASM_APP_SRCS,choupoSolve))
WASM_BATCH_OBJS := $(call WASM_OBJ_OF,$(call WASM_APP_SRCS,choupoBatch))
WASM_CTRL_OBJS  := $(call WASM_OBJ_OF,$(call WASM_APP_SRCS,choupoCtrl))
WASM_SEMI_OBJS  := $(call WASM_OBJ_OF,$(call WASM_APP_SRCS,choupoSemiContinuous))
WASM_PROPS_OBJS := $(call WASM_OBJ_OF,$(call WASM_APP_SRCS,choupoProps))

WASM_SOLVE_JS := $(WASM_DIR)/choupoSolve.js
WASM_BATCH_JS := $(WASM_DIR)/choupoBatch.js
WASM_CTRL_JS  := $(WASM_DIR)/choupoCtrl.js
WASM_SEMI_JS  := $(WASM_DIR)/choupoSemiContinuous.js
WASM_PROPS_JS := $(WASM_DIR)/choupoProps.js

# Aggregate targets ask for BOTH group members explicitly: GNU make only
# examines the member it is asked to build, so a deleted .wasm beside a
# fresh .js would otherwise never be noticed.
WASM_DATA      := $(WASM_DIR)/choupoData.data
WASM_DATA_META := $(WASM_DIR)/choupoData.json
WASM_ALL_OUT := $(WASM_DATA) $(WASM_DATA_META) \
                $(WASM_SOLVE_JS) $(WASM_SOLVE_JS:.js=.wasm) \
                $(WASM_BATCH_JS) $(WASM_BATCH_JS:.js=.wasm) \
                $(WASM_CTRL_JS)  $(WASM_CTRL_JS:.js=.wasm) \
                $(WASM_SEMI_JS)  $(WASM_SEMI_JS:.js=.wasm) \
                $(WASM_PROPS_JS) $(WASM_PROPS_JS:.js=.wasm)

# The version the SHIPPED app announces = the version baked into these
# binaries (Banner.H), written beside them so GUI and engine can never
# disagree.  Content-compared: an unchanged version never touches the file.
#  mkdir FIRST.  gui/public/wasm/ is a BUILD OUTPUT and gitignored, so it does
#  not exist in a fresh clone -- and this target writes into it before any
#  link rule has had a chance to create it.  On a developer's machine an
#  earlier build had always made the directory, so the failure was invisible
#  here and instant in CI: `cannot create gui/public/wasm/.version.tmp:
#  Directory nonexistent`, first run, before a single object compiled.
#  (The link rules gained their own `| $(WASM_DIR)` order-only prerequisite
#  since, so the mkdir here is now belt-and-braces for a direct `make
#  wasm-version` -- which is exactly what makes stamping LAST safe.)
#
#  THE STAMP IS WRITTEN LAST, AFTER THE BINARIES IT DESCRIBES (2026-08-19).
#  It used to be the FIRST prerequisite of `wasm` and `wasm-gui`, so the file
#  claiming which commit is in the bundles was written BEFORE a single object
#  compiled.  Observed on 2026-08-19 at 10:16: version.json read `"commit":
#  "9d5eda1c"` while the four .wasm files (five since 2026-09-20) beside it were three weeks old, and
#  it would have kept reading that if the build had then died -- the GUI
#  announcing to the reader an engine version that is not the one running.
#
#  This is the destructive-gate contamination's shape one field over: A CLAIM
#  WRITTEN BEFORE THE THING IT CLAIMS SURVIVES THE DEATH OF THAT THING.  A
#  failed build now leaves the PREVIOUS stamp standing, which is the honest
#  answer, because the previous binaries are still the ones on disk.
.PHONY: wasm-version
wasm-version:
	@mkdir -p gui/public/wasm; \
	v=$$(sed -n 's/.*CHOUPO_VERSION = "\(.*\)";/\1/p' src/core/Banner.H); \
	h=$$(git rev-parse --short HEAD 2>/dev/null || echo ""); \
	printf '{ "version": "%s", "commit": "%s" }\n' "$$v" "$$h" \
	  > gui/public/wasm/.version.tmp; \
	if cmp -s gui/public/wasm/.version.tmp gui/public/wasm/version.json 2>/dev/null; \
	then rm gui/public/wasm/.version.tmp; \
	else mv gui/public/wasm/.version.tmp gui/public/wasm/version.json; fi

#  A recursive $(MAKE) rather than a prerequisite: make gives no ordering
#  guarantee among the prerequisites of one target (and -j reorders them
#  freely), so "stamp after the binaries" cannot be expressed as a list.
wasm: $(WASM_ALL_OUT)
	@$(MAKE) --no-print-directory wasm-version

# The GUI's FIVE binaries: the GUI dispatches by controlDict.application,
# so all five must be present in gui/public/wasm/ for a transient case
# (ctrl03 / batch04 / unsteady01) to run in-browser and offer the time scrubber.  Same
# set as `wasm`; the alias is kept because the bin/ scripts + docs refer
# to it as THE GUI rebuild.
wasm-gui: $(WASM_ALL_OUT)
	@$(MAKE) --no-print-directory wasm-version

# The shared data package alone.
wasm-data: $(WASM_DATA) $(WASM_DATA_META)

# The steady + props pair alone -- the fast relink when the dynamic
# binaries are already current in gui/public/wasm/.
wasm-steady-props: $(WASM_DATA) $(WASM_DATA_META) $(WASM_SOLVE_JS) $(WASM_SOLVE_JS:.js=.wasm) $(WASM_PROPS_JS) $(WASM_PROPS_JS:.js=.wasm)

# Steady-state binary alone (choupoSolve only).
wasm-solve: $(WASM_DATA) $(WASM_DATA_META) $(WASM_SOLVE_JS) $(WASM_SOLVE_JS:.js=.wasm)

# ---- content stamps: the fingerprint lives in the FILENAME ------------------
#  A prerequisite LIST captured at parse time misses DELETIONS (the removed
#  file simply leaves the list and the old stamp stays fresh), and nothing
#  invalidated objects/links when the FLAGS changed.  Each stamp's name
#  embeds a deterministic hash of what it fingerprints -- any change (edit,
#  add, DELETE, flag edit) yields a NEW filename, the stamp is missing, the
#  rule fires, stale twins are purged, and every dependent rebuilds.
#
#  standards: path + mtime + size of EVERY file under data/standards, so the
#  embedded MEMFS can never keep a removed or edited record.
WASM_STANDARDS_HASH := $(shell find data/standards -type f -printf '%p %T@ %s\n' 2>/dev/null | LC_ALL=C sort | md5sum | cut -c1-32)
WASM_STANDARDS_STAMP := $(WASM_BUILD)/standards-$(WASM_STANDARDS_HASH).stamp

$(WASM_STANDARDS_STAMP):
	@mkdir -p $(dir $@)
	@rm -f $(WASM_BUILD)/standards-*.stamp
	@touch $@

#  flags: objects depend on the effective COMPILE flags, links on the LINK
#  flags -- editing WASM_OPT/exports/includes can never reuse stale output.
WASM_CXX_HASH := $(shell printf '%s' "$(WASM_CXXFLAGS)" | md5sum | cut -c1-32)
WASM_LD_HASH  := $(shell printf '%s' "$(WASM_LDFLAGS)" | md5sum | cut -c1-32)
WASM_CXX_STAMP := $(WASM_BUILD)/cxxflags-$(WASM_CXX_HASH).stamp
WASM_LD_STAMP  := $(WASM_BUILD)/ldflags-$(WASM_LD_HASH).stamp

$(WASM_CXX_STAMP):
	@mkdir -p $(dir $@)
	@rm -f $(WASM_BUILD)/cxxflags-*.stamp
	@touch $@

$(WASM_LD_STAMP):
	@mkdir -p $(dir $@)
	@rm -f $(WASM_BUILD)/ldflags-*.stamp
	@touch $@

# ---- per-object compilation (the incremental core) -------------------------
#  `| gitversion` (order-only): the commit stamp is (re)written BEFORE any
#  object compiles, content-compared, so an unchanged commit recompiles
#  nothing and a new one recompiles only what includes it (the -MMD .d files
#  carry that edge).  A `make wasm` with no native `make all` before it --
#  the site's CI -- would otherwise compile against no stamp, or a stale one.
$(WASM_OBJ)/%.o: %.cpp $(WASM_CXX_STAMP) | gitversion
	@mkdir -p $(dir $@)
	@printf "  EMXX  %s\n" $<
	@$(EMXX) $(WASM_CXXFLAGS) -c $< -o $@


# ---- link rules: common objects + the app's own, unique EXPORT_NAME --------
#  Each binary's factory gets a UNIQUE name via -sEXPORT_NAME so loading
#  multiple .wasm files into one worker scope does not clobber the global.
#  THE OUTPUT IS NAMED, NEVER TAKEN FROM $@ (2026-08-19).  These are GROUPED
#  targets, and make binds $@ to whichever MEMBER it was asked for -- so
#  `rm gui/public/wasm/choupoSolve.wasm && make wasm-gui` ran this recipe with
#  $@ = the .wasm and handed emcc `-o …choupoSolve.wasm`.  THAT IS A DIFFERENT
#  OUTPUT KIND: emcc emits a standalone module and NO JavaScript glue, so the
#  link "succeeded", the .wasm was rebuilt, and the .js beside it stayed at its
#  previous mtime -- two halves of one link produced by two different
#  invocations, which the GUI loads as a matched pair.
#
#  Observed while sabotage-testing the version stamp below: after deleting only
#  the .wasm, the log read `EMLD gui/public/wasm/choupoSolve.wasm` where every
#  other line in the same build read `… .js`, and `ls` showed the .js three
#  minutes older than the .wasm it is supposed to have been emitted with.  The
#  grouped-target comment was right that the link re-runs; what it did not say
#  is that it re-runs BUILDING SOMETHING ELSE.
#
#  `$(@:.wasm=.js)` is idempotent: it leaves the .js member alone and rewrites
#  the .wasm member to it, so the recipe asks emcc for the same artefact
#  whichever member triggered it.
#  choupoSolve alone also exports `run_case_init0` (the browser's
#  `bin/choupo-init0`, wasmEntry.cpp).  A later -sEXPORTED_FUNCTIONS replaces
#  the shared one, so the full list is restated; the other four binaries do
#  not define the symbol and keep the shared list.
WASM_SOLVE_EXTRA_EXPORTS := "-sEXPORTED_FUNCTIONS=['_run_case','_run_case_init0','_malloc','_free']"

define WASM_LINK
	@printf "  EMLD  %s  (%d objects, %s)\n" $(@:.wasm=.js) $(words $(filter %.o,$^)) $(WASM_MODE)
	@$(EMXX) $(WASM_LDFLAGS) $(2) -sEXPORT_NAME=$(1) -o $(@:.wasm=.js) \
		$(filter %.o,$^)
	@printf "  -->   wasm: %s\n" $(@:.js=.wasm)
endef

#  Grouped targets (GNU Make 4.3 `&:`): the .js AND the .wasm are ONE link
#  result -- a missing/corrupted .wasm beside a fresh .js re-runs the link
#  instead of declaring everything current.  See WASM_LINK above for what that
#  re-run used to produce.
$(WASM_SOLVE_JS) $(WASM_SOLVE_JS:.js=.wasm) &: $(WASM_LIB_OBJS) $(WASM_SOLVE_OBJS) $(WASM_LD_STAMP) | $(WASM_DIR)
	$(call WASM_LINK,createChoupoSolve,$(WASM_SOLVE_EXTRA_EXPORTS))

$(WASM_BATCH_JS) $(WASM_BATCH_JS:.js=.wasm) &: $(WASM_LIB_OBJS) $(WASM_BATCH_OBJS) $(WASM_LD_STAMP) | $(WASM_DIR)
	$(call WASM_LINK,createChoupoBatch)

$(WASM_CTRL_JS) $(WASM_CTRL_JS:.js=.wasm) &: $(WASM_LIB_OBJS) $(WASM_CTRL_OBJS) $(WASM_LD_STAMP) | $(WASM_DIR)
	$(call WASM_LINK,createChoupoCtrl)

$(WASM_SEMI_JS) $(WASM_SEMI_JS:.js=.wasm) &: $(WASM_LIB_OBJS) $(WASM_SEMI_OBJS) $(WASM_LD_STAMP) | $(WASM_DIR)
	$(call WASM_LINK,createChoupoSemiContinuous)

$(WASM_PROPS_JS) $(WASM_PROPS_JS:.js=.wasm) &: $(WASM_LIB_OBJS) $(WASM_PROPS_OBJS) $(WASM_LD_STAMP) | $(WASM_DIR)
	$(call WASM_LINK,createChoupoProps)

#  The shared data package: ONE grouped rule, the same shape as the links.
#  file_packager writes the loader JS it is told to; we never ship it (the
#  worker reads the metadata itself), so it goes to the build tree, and the
#  metadata it writes beside it is moved next to the package.
$(WASM_DATA) $(WASM_DATA_META) &: $(WASM_STANDARDS_STAMP) | $(WASM_DIR)
	@printf "  PACK  %s  (data/standards)\n" $(WASM_DATA)
	@mkdir -p $(WASM_BUILD)
	@node gui/scripts/componentPackages.mjs --stage $(WASM_BUILD)/standards-stage
	@python3 $(EM_FILE_PACKAGER) $(WASM_DATA) \
		--preload $(WASM_BUILD)/standards-stage@/data/standards \
		--js-output=$(WASM_BUILD)/choupoData.js --separate-metadata --no-node >/dev/null
	@mv $(WASM_BUILD)/choupoData.js.metadata $(WASM_DATA_META)
	@printf "  -->   data: %s (%s bytes)\n" $(WASM_DATA) $$(stat -c%s $(WASM_DATA))

$(WASM_DIR):
	@mkdir -p $@

# ---- header dependencies (generated by -MMD -MP) ---------------------------
-include $(shell find $(WASM_OBJ) -name '*.d' 2>/dev/null)

wasm-clean:
	@rm -f $(WASM_DIR)/choupo*.js $(WASM_DIR)/choupo*.wasm \
	       $(WASM_DIR)/choupoData.data $(WASM_DIR)/choupoData.json \
	       $(WASM_DIR)/choupo*.js.map
	@rm -rf build/wasm
