<!--
  Choupo — GUI internals + WASM build (DEV reference).
  The stack/phase/layout/adapter detail (was CLAUDE.md §12) and the
  WebAssembly build + Emscripten quirks (was CLAUDE.md §13). Relocated from
  CLAUDE.md 2026-06-06 to keep CLAUDE.md under its session-load budget.
  Audience: dev (same as CLAUDE.md). For the GUI DESIGN stance + the three
  questions to ask before any UI change, read docs/ai/gui-credo.md (the SSOT).
-->

# GUI internals + WASM build

The browser front-end for Choupo (`gui/`).  Separate from the C++ core but
shares the same licence (GPL-3.0-or-later).  The GUI is a **runner and visualiser,
NOT an editor** — cases are authored as plain-text dicts on disk.  Before
proposing ANY GUI change, read [`docs/ai/gui-credo.md`](ai/gui-credo.md) — the
single source of truth for GUI design (founding principles, deliberate
adaptations vs ParaView, consolidated patterns, anti-patterns, vocabulary,
roadmap, and the three questions to ask first).

---

## 1. Stack

| Layer | Choice |
|---|---|
| Build | Vite 5, TypeScript 5 strict |
| UI | React 18, Mantine v7, @tabler/icons-react |
| Flowsheet canvas | React Flow (`@xyflow/react` v12) |
| Plots | Plotly.js cartesian-dist-min (lazy-loaded chunk) |
| State | Zustand |
| Tests | Vitest |
| Solver execution | Web Worker hosting Emscripten WASM (`WasmAdapter`); falls back to `MockAdapter` if `.wasm` is missing |

All deps audited GPL-3.0-or-later-compatible (permissive only --- no SSPL,
no BSL, no copyleft).

An earlier prototype of editable property forms was reverted in commit
cbfe14d's neighbourhood — the operation schemas under `gui/schemas/operations/`
now drive read-only labels, units, and help tooltips, not input forms.

---

## 2. Phase status (2026-05-16)

| Phase | Deliverable | Status |
|---|---|---|
| 0 | JSON schemas + bidirectional dict↔JSON TS library; 152 round-trip tests on every dict file in `tutorials/` | ✓ |
| 1 | App shell (top bar, palette, canvas, property panel, output panel), mock solver, dark cyan theme | ✓ |
| 1.3 | Plots tab (Composition bar / T-x-y / Convergence semilog) via Plotly + lazy chunk; Streams table | ✓ |
| 1.5a | WASM solver in Web Worker; Stop button (AbortSignal); HEAD-probe fallback to Mock | ✓ |
| 1.5b | Classic menu bar (File / Tutorials / View / Run / Help); all 18 tutorials bundled via `import.meta.glob`; read-only property panel driven by operation schemas | ✓ |
| ~~2~~ | ~~Editable property forms; palette drag-to-add; save/load case as `.tar.gz`~~ | **dropped** — see design stance |
| 1.5c | C++ emits structured JSON summary so Plots/Streams populate from real solver (not just mock) | ⏳ |
| 2 | Live file watcher: edits to `tutorials/<name>/...` re-load the GUI (Vite HMR already does this in `npm run dev`; preview mode needs a rebuild) | ⏳ |
| 3 | VTK.js 3D viewer (bridge to Vítor's ParaView pipelines for membrane domain) | ⏳ |
| 4 | Backend (FastAPI + Postgres + Valkey queue + S3/MinIO, multi-tenant); `RemoteAdapter` shares UI with `WasmAdapter` | ⏳ |
| 5 | Auth (Keycloak / institutional SSO), K8s deploy, multi-universidade hosting | ⏳ |

---

## 3. Layout

```
gui/
├── package.json   tsconfig.json   vite.config.ts   postcss.config.cjs   vitest.config.ts
├── index.html
├── public/
│   ├── wasm/choupo{Solve,Batch,Ctrl}.{js,wasm}   built by `make wasm`  (gitignored)
│   └── workers/solverWorker.js            UMD→ESM bridge, MEMFS, exit hooks
├── schemas/                                JSON Schema draft 2020-12 — one per dict type
├── src/
│   ├── main.tsx  App.tsx  theme.ts
│   ├── adapters/
│   │   ├── SolverAdapter.ts          interface + RunResult (log + streams + convergence + txy)
│   │   ├── WasmAdapter.ts            main-thread side, AbortSignal cancel
│   │   ├── MockAdapter.ts            fallback (used when WASM not built)
│   │   ├── wasmModule.ts             availability probe (HEAD + content-type check)
│   │   └── index.ts                  resolveAdapter() factory
│   ├── dict/                         TS port of `src/core/Dictionary.{H,cpp}` (faithful, round-trip)
│   ├── case/{toGraph,types}.ts       case JSON ↔ React Flow graph
│   ├── case/operationSchemas.ts      read-only metadata helper for the Property panel
│   ├── state/store.ts                Zustand store (case, log, runResult, runStatus, panels)
│   ├── cases/tutorials.ts            import.meta.glob over../../../tutorials/*
│   └── ui/                           AppShell, MenuBar, TopBar, Palette, FlowCanvas,
│                                     UnitNode, StreamTerminal, PropertyPanel, OutputPanel,
│                                     PlotsPanel, StreamsTable,
│                                     plotting/{plotly,Composition,Txy,Convergence}
└── tests/                            roundtrip + json + parser tests (152 total)
```

### Commands

```bash
cd gui
npm install
npm run dev        # Vite dev server :5173
npm test           # vitest run (round-trip on all tutorials)
npm run typecheck  # strict TS
npm run build      # production bundle (main ~350 KB gz, plotly chunk ~380 KB gz lazy, PropsView ~9 KB gz lazy)
```

---

## 4. Adapter pattern

Both `WasmAdapter` and `MockAdapter` (and future `RemoteAdapter`) implement:

```ts
interface SolverAdapter {
  run(caseFiles: CaseFiles,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal,
  ): Promise<RunResult>;
}
```

`resolveAdapter('wasm')` probes `/wasm/choupoSolve.js` (HEAD + `Content-Type`
check, because Vite's SPA fallback serves HTML for unknown paths) and returns
the WASM adapter if available, Mock otherwise (with a Mantine notification
explaining `make wasm` is needed).  The TopBar's Run button passes an
`AbortSignal`; the Stop button aborts it, which terminates the worker (WASM) or
breaks the streaming loop (Mock).

### Dict round-trip invariant

The GUI's `gui/src/dict/` is a port of the C++ parser/serializer.  The test
suite parses **every** dict file under `tutorials/` and asserts
`parse(serialize(parse(text))) === parse(text)` (structural AST equality).  When
adding new tutorials, the test discovers them automatically.

### The two batch campaign ledgers — an absence is a REFUSAL

`choupoBatch` publishes two structured ledgers beside the `timeline`:
`transfers` (the MATERIAL ledger — one record per material edge, with the
per-component `dn` and the transported `H_kJ`) and `energyLedger` (one record
per segment of constant physics on one vessel, with `E_kJ`, its `basis` and
its `T_service_K`).  The `timeline` is a PROJECTION of the first —
`choupoBatch/main.cpp` builds it by iterating `transfers` — and the projection
SUMS the `dn` map and drops the enthalpy, which is why the Gantt reads the
ledger rather than the projection's `detail` string.

**The contract every reader must honour.**  `src/result/ResultEmitter.cpp`
writes `H_kJ` only when the engine's `H_valid` is true and `E_kJ` only when
`E_valid` is true, and it emits **neither boolean** — an unpriceable record
instead carries `H_missing` / `E_missing` naming why.  So on the TypeScript
side **the number's presence IS its validity**, and an absent one means
UNPRICEABLE, never zero.  `r.E_kJ ?? 0` fabricates a closed balance out of a
refusal, and the corpus holds both states at once: `still06_ledger_mixed_
validity` publishes priced and refused records on one vessel, while three
adsorber cases publish a record whose `E_kJ` is EXACTLY 0.

`gui/src/case/campaignLedger.ts` is the ONE home that reads them — pure, no
physics, no sum the engine did not publish.  It owns the validity state, the
per-vessel grouping, the magnitude scale, whether the view is offered at all
(`hasCampaignSequence`), and every sentence the plot and the pop-out print, so
the two surfaces cannot state different things about one run.  The Gantt's
second band and the ledger pop-out (`gui/src/ui/campaignLedgerPopOut.ts`, the
`streamsPopOut` HTML-table pattern, not the PNG one) draw it; the drawing
rules and their arguments are in
[`design/the-ledger-the-gantt-threw-away.md`](design/the-ledger-the-gantt-threw-away.md).

---

## 5. WebAssembly build (`make wasm`) — Emscripten quirks

The WASM solver is the same C++ as the native binary, compiled with Emscripten
and embedded into the GUI's `public/wasm/` for the worker to load.  The
apt-installed Emscripten (3.1.6 on Ubuntu 24.04) has several minifier/runtime
quirks that cost us most of a session to discover.  All workarounds are encoded
in `make/wasm.mk` and `gui/public/workers/solverWorker.js` — **do not remove**
without re-validating.

### Quirks documented

* **Auto-run of `main()` is silently skipped under `MODULARIZE=1`.**
  Read the generated `doRun()` in `choupoSolve.js`: it calls `initRuntime`,
  resolves the ready Promise, fires `onRuntimeInitialized`, and fires `postRun`.
  There is no `callMain` invocation, no matter what `INVOKE_RUN` is set to.
  Symptom is brutal: the factory resolves, `postRun` fires immediately, no
  banner, no `_main` ever ran.  An earlier note suggested `INVOKE_RUN=1
  (default)` and auto-run; that was wrong for `MODULARIZE=1`.
  **Workaround:** export an explicit C wrapper from
  `src/applications/choupoSolve/wasmEntry.cpp`:
  ```cpp
  extern "C" EMSCRIPTEN_KEEPALIVE int run_case(const char* dir) {
      char arg0[] = "choupoSolve";
      char* argv[] = { arg0, const_cast<char*>(dir), nullptr };
      return main(2, argv);
  }
  ```
  list it in `EXPORTED_FUNCTIONS=['_run_case',...]` plus
  `EXPORTED_RUNTIME_METHODS=['FS','ccall','cwrap']`, and the worker calls
  `Module.ccall('run_case', 'number', ['string'], ['/case'])` after the factory
  resolves.  Setting `INVOKE_RUN=0` is fine — the documented minifier-strip of
  `callMain` only bites if you also try to call `callMain` from JS, which we no
  longer do.

* **`callMain` referenced as a bare identifier `ReferenceError`s.**
  The Emscripten minifier strips `function callMain` while keeping
  `Module["callMain"]=callMain;`, so `import`ing the glue throws
  `ReferenceError: callMain is not defined`.  Triggers if you set
  `noInitialRun: true` in the factory options OR list `callMain` in
  `EXPORTED_RUNTIME_METHODS`.  **Workaround:** don't.  Use the `run_case`
  wrapper above; never touch `callMain`.

* **`NO_EXIT_RUNTIME=1` makes the worker hang.**  `onExit` never fires because
  `keepRuntimeAlive()` returns true; the solver completes, never signals done.
  **Workaround:** use the default `EXIT_RUNTIME=1`.  We terminate the worker per
  run anyway, so tearing down on exit is harmless.  `postRun` is also registered
  as a backup completion signal.

* **`ENV` is stripped under `-O2`** despite being whitelisted in
  `EXPORTED_RUNTIME_METHODS=['FS','ENV']`.  Setting `Module.ENV[...]` throws
  `ReferenceError: ENV is not defined`.  **Workaround:** don't rely on `ENV` at
  all.  Put the curated reference tree at `/data/standards/` in each module's
  MEMFS (the shared data package, below) so `main.cpp`'s fallback
  (`fs::exists(launchCwd / "data" / "standards" / "components")`) finds it
  without needing `CHOUPO_HOME`.  `FS`, `ccall`, and `cwrap` are safe (heavily
  used internally; never stripped).

* **UMD glue, not ES module.**  This Emscripten emits `module.exports` / AMD
  `define` / `exports[name]` UMD, **no** `export default`.  Imported as an ES
  module from a blob, all three UMD branches are dead and the namespace is empty.
  **Workaround:** in the worker, `fetch` the glue as text, append
  `export default createOpenProcessSolve;`, then `import` the resulting blob URL.
  Override `locateFile` so the `.wasm` sidecar resolves to
  `/wasm/choupoSolve.wasm` (the blob URL has no sidecar).

* **Vite forbids `import("/wasm/…")` from `src/`** (the public-dir guard fires
  even on dynamic imports).  **Workaround:** the solver worker lives in
  `gui/public/workers/solverWorker.js` (NOT in `src/`).  Vite serves it as a raw
  static file, and the worker's `import()` of the glue goes straight through the
  browser fetcher, untouched by Vite.

### The shared data package (C326, 2026-11-19)

`data/standards` (20 MB) used to be `--embed-file`d into every `.wasm`, five
copies.  It is now ONE package: `make/wasm.mk` runs emscripten's
`file_packager` (`--preload ... --separate-metadata`) and writes, beside the
binaries,

* `gui/public/wasm/choupoData.data` -- the bytes of every file, concatenated;
* `gui/public/wasm/choupoData.json` -- `{files:[{filename,start,end}],
  remote_package_size, package_uuid}`.

No binary embeds data any more.  `solverWorker.js` `loadData()` fetches the
metadata (revalidated) and then `choupoData.data?v=<package_uuid>` ONCE per
worker (cached promise) and ONCE per package version by the browser's HTTP
cache; `installData(FS, data)` writes the files into the module's MEMFS in
`preRun` (also for `readCatalogue`).  Each module keeps its own MEMFS, so the
bytes are downloaded once but copied into each module that runs.  We do not
use file_packager's generated loader JS (it fetches per module and needs
`Module` hooks that fight MODULARIZE + the blob bridge); the metadata is read
by the worker itself.  Editing a `.dat` repacks the package and relinks
nothing (`make wasm-data` alone).  A new consumer of the WASM must load the
package before `factory(...)`, or the engine finds no `/data/standards`.

### Build targets

```makefile
make wasm-gui                   # the GUI bundle: ALL FIVE binaries
                                #   (choupoSolve + choupoProps + choupoBatch + choupoCtrl + choupoSemiContinuous)
make wasm-steady-props          # FAST: just choupoSolve + choupoProps (the common src/ edit)
make wasm-solve                 # steady-state binary alone (choupoSolve)
make wasm-data                  # the shared data package alone
make wasm                       # release -O2, build ALL FIVE binaries (same set as wasm-gui)
make wasm WASM_MODE=debug       # -O0 -g3, assertions on
make wasm-clean                 # remove artifacts
```

**`make wasm-gui` now builds all FIVE binaries.**  The GUI dispatches by
`controlDict.application`, so a transient case (`ctrl03` / `batch04`) needs
choupoCtrl / choupoBatch present in `gui/public/wasm/` to run in-browser and
offer the **time scrubber** (the holdup state per written instant).  The five:
choupoSolve (steady flowsheets), choupoProps (the PropsView — property scans /
fits), choupoBatch (batch + recipes), choupoCtrl (dynamic + control),
choupoSemiContinuous (transient flowsheet, no control loop; 2026-09-20).  When you
only touched choupoSolve / choupoProps and the dynamic binaries are already
current, `make wasm-steady-props` is the fast path.  The build is
concurrency-fragile (two concurrent `make wasm*` clobber `gui/public/wasm/` ---
never run two at once; the five binaries build sequentially within one target).

**IMPORTANT — rebuild WASM after adding/changing a unit op.**  The GUI runs the
WASM build, which is SEPARATE from the native binary.  A new built-in (absorber,
heatExchanger, shortcutColumn, …) only appears in the browser after `make wasm`.
Symptom of a stale `.wasm`: the GUI errors `UnitOperation::New: unknown type
'<yourType>'` even though the native `choupoSolve` runs it fine.  Dependency
tracking on `make wasm` is coarse — if it says "Nothing to be done", force it
with `make wasm-clean && make wasm`.

**WASM is all-in-one static (no.so).**  The native build produces a shared
`libchoupo.so` that every binary links dynamically against; the WASM build
embeds the engine sources directly into each `.wasm`.  Same sources, two link
strategies.

**Note:** `make wasm` / `make wasm-gui` produce four `.js`/`.wasm` pairs in
`gui/public/wasm/`, one per binary (`choupoSolve`, `choupoProps`, `choupoBatch`,
`choupoCtrl`).  Each has a uniquely-named factory function (`createChoupoSolve`
/ `createChoupoProps` / `createChoupoBatch` / `createChoupoCtrl`) so they can
coexist in the same worker scope without clobbering globals.  The worker reads
the case's `controlDict.application` field (via `selectBinary` in
`WasmAdapter.ts`) and loads the matching binary.  Each `src/applications/<bin>/`
has a `wasmEntry.cpp` exporting `run_case(const char*)` that forwards to that
binary's `main()`.

### Transient cases — the time scrubber

A time-integrated run (`choupoBatch` / `choupoCtrl` / `choupoSemiContinuous`)
drops OpenFOAM-style real-time TIME directories at the case root at every
writeInterval, by default (`solutionControl { write false; }` turns them off):
each written physical time `<t>/` has the layout of `0/` — one file per stream
(`<t>/<stream>`) and one holdup record per vessel (`<t>/internalStates/<unit>`,
the mole inventory, T, V and the extras).  In WASM these land in MEMFS.  The
flow:

1. `solverWorker.js` walks `/case` after a time-integrated run and harvests
   every file under a numeric directory at the case root (`0/` included, the
   authored start), keeping an evenly spaced subset of at most 400 instants
   for a long run (said in the log), and posts them on the `instants`
   channel.
2. `WasmAdapter` parses them with `parseDynamicInstants` (`gui/src/case/
   dynamicInstants.ts`) — reusing the engine's OWN dict tokenizer (`parse` +
   `toJson`), never a regex — into `RunResult.instants`.
3. `PlotsPanel` adds a **Scrubber** view (`TimeScrubber.tsx`): a slider over the
   written times shows each unit's holdup card (T, V, inventory, extras + outlet
   face) and a marked T(t) line, defaulting to this view when `instants` exist.

4. **The Case tab shows the same instants as files (C482 part 1).**  The
   scrubber channel is parsed and the text is lost, so the worker posts the
   instant directories again, as files, on their own channel
   `instantTreeFiles` (never folded into `convergedFiles`, whose non-empty
   guard reads "the run converged"), together with `trajectory.csv`.  The tree
   gets at most 200 directories (`TREE_MAX_INSTANTS`; the first and the last
   always, the rest evenly spread by index) and the message carries how many
   were written and how many are shown; `trajectory.csv` carries a badge
   saying so.  `WasmAdapter` stores it as `RunResult.instantTree`;
   `CaseWorkspace` merges it read-only for display (`mergeInstantTree`, never
   into `caseFiles`; `0/` stays the authored start) and the tree orders the
   instants by time numerically (`1e-06` before `0.001`, `2` before `10`).
   `pickInstants` is written twice (worker is plain JS) and a test holds both
   to the same answers.

`trajectory.csv` is still written + plotted (the **Trajectory** view); the
scrubber is the richer per-instant state on top of it.

### The Panel workspace (DEV.md 4c C371, slice S2)

A **read-only** view of the engine's `panel` block (`system/panelDict`,
`choupoBatch`).  `adapters/panelPayload.ts` types the block and `WasmAdapter`
carries it as `RunResult.panel` beside `RunResult.trajectory`;
`case/panelView.ts` is the pure mapping to widgets at a written instant (the
value is the trajectory's sample, the STATE is membership of the instant in the
engine's published alarm intervals -- the GUI compares no value with a limit);
`ui/panelWidgets.tsx` holds the drawing primitives (bar with limits, trend,
lamp, the one alarm colour) shared with the operator-panels EduTool page;
`ui/PanelWorkspace.tsx` is the board (time cursor, alarm count, widgets, the
engine's facts).  The menu entry exists only where `system/panelDict` is among
the case files or a run published a panel.  `?panel=<key>` is the pop-out on the
`?layout=` precedent (`case/panelPopOut.ts`, `state/usePanelPopOut.ts`,
`ui/PanelPopOutTab.tsx`): a stash with the block and only the columns the panel
reads, followed through the `storage` event, dimmed when stale.  No editing
affordance exists; tuning and saving are slice S4.

`make` with no target builds the NATIVE binaries (`.DEFAULT_GOAL := all`, set
before the includes -- otherwise the first rule in `make/wasm.mk` would win).
The WASM build is always an explicit target: `make wasm-gui`.

### How to resume a debugging session

```bash
cd /path/to/Choupo

# 1. Native first — confirms the case still solves
./choupoSolve tutorials/steady/flowsheets/process01_reactor_flash

# 2. Rebuild WASM (after any change to src/)
make wasm

# 3. GUI dev server (and Firefox window in one shot)
bin/runGui              # boots devGui + opens Firefox at the URL
bin/runGui --kill       # stops everything (and reaps orphan Vites)
bin/runGui --no-browser # only the dev server, no Firefox

# `bin/runGui` delegates to `bin/devGui` for the orphan-cleanup and
# polling-fallback dance, then waits for the server to be reachable, then
# opens Firefox in a new window.  Re-runs are idempotent.
#
# In browser: Ctrl+Shift+R (full reload, esp. after rebuilding worker or .wasm).
# Click Run.  Badge should read WASM; log should stream the same output as the
# native run.  Stop button cancels mid-solve.
```

---

## 6. Property Explorer (`gui/src/ui/ExploreWorkspace.tsx`)

A visualiser scratchpad over `choupoProps` (gui-credo §3): browse the standard
catalogue, build a SET, pick a plot type, SEE the curve — reimplements ZERO
physics; every number comes from a synthesized transient `choupoProps` case run
through the WASM adapter.

- **Reactive, no Plot button.** A `useEffect` re-runs on any spec change
  (debounced 300 ms); a run-sequence ref discards stale results and an
  `AbortController` cancels the previous in-flight WASM run.
- **`case/exploreSynth.ts`** turns the picks (components, models, axis, ternary
  mode) into a `propsDict` + `thermoPackage` — identical in shape to an authored
  case.  Pure; no physics.
- **Pure vs mixture** — a per-component property (`Psat`, `Cp_liquid`) is one
  curve per compound, composition hidden; mixture scalars carry an equimolar
  badge.  Mode is derived from the property (correct-by-construction).
- **Plot types** — `Property vs T/P`, `Binary boiling envelope (T-x-y)`,
  `γ(x)`, `Ternary boiling surface (T_bubble)`, `Ternary solubility (LLE)`;
  gated disabled-with-reason by set size + VLE-ability + (LLE) UNIFAC-group
  availability.
- **LLE via UNIFAC** — `case/unifacGroups.ts` holds standard subgroup
  decompositions; exploreSynth emits a VLLE `phases` block (vapour + two UNIFAC
  liquids) so the solubility map needs NO fitted pairs.  `case/pairsCatalogue.ts`
  (build-time glob of the NRTL/Wilson pair `.dat`) drives the "pair found /
  absent → ideal" note.
- **Parallel ternary** — `case/ternaryParallel.ts`: the heavy ternary is split
  into `N = cores − 2` shards (`shard { k; n }` in the engine op), run across N
  WASM workers concurrently (each `adapter.run` spawns its own worker), and the
  partial CSVs merged (`mergeTernaryCsvs`, tie-line ids offset per shard).
- **Rendering** — `plotting/CsvAutoPlot.tsx` dispatches by CSV header;
  `plotting/TernaryPlot.tsx` projects barycentric (x1,x2,x3) onto a 2-D triangle
  (this bundle has no `scatterternary`) and draws either a scalar surface or a
  phase map + tie-lines.

- **Walk-through fixes (C-explorer review).** The compound browser flags
  components with no UNIFAC groups (`ComponentMeta.hasUnifac`); a gas+water set
  links to the psychrometric tool (`?workspace=methods&tool=psychro&carrier=..`),
  whose state-point inputs feed the op's optional `state { T; RH; }` block (the
  readout is engine-computed; an older WASM bundle shows a placeholder; a
  stream's panel and a unit's Plots row open it too, C598: `ui/methods/psychroSeed.ts`
  holds the pair rule and the address `&P=&T=&Y=` (`&T2=&Y2=` for an air path), the
  op's `state { T; Y; }` form carries the stream's humidity);
  the record panel closes on entering the surfaces; the measured-data lens has
  a "Compare with measured data" button on T-x-y, P-x-y, y-x and gamma;
  synthetic datasets start unchecked in the evidence lens; Help has "Open a
  case or tutorial" (new tab).

Engine side (the ops it drives) → `docs/developerGuide.tex` §"Property
operations"; the theory of the diagrams → `docs/theoryGuide.tex` §"Ternary phase
diagrams".

---

## 7. The plot plan's interaction layer (DEV.md 4c C229)

The 3D plot plan (`ui/plotting/layoutRenderer.ts`, mounted by `PlantLayout3D`, the
`?layout=` tab and the exported page) carries one DOM layer on top of its canvas,
`ui/plotting/layoutInteract.ts`, mounted by `mountLayoutScene` itself -- so the app and
"Export as page" get the same tour, cameras, colours, minimap and cards from one piece
of code.  Its LOGIC is in pure, tested modules (`tests/layoutInteraction.test.ts`):

| Module | What it decides |
|---|---|
| `case/layoutFacts.ts` | what the RESULT published that the view may say: stream table (T, P, flow, composition), sized items (sheet rows with their units, cost), headline numbers.  A fact not published is absent. |
| `case/layoutTour.ts` | the guided tour: an overview, one stop per sector in the order they first appear (a flat case: runs of the engine's item order, at most 8), a close; every sentence carries the result field it was read from (hover a line). |
| `case/layoutColour.ts` | pipe colour by phase, temperature, pressure or the mole fraction of a chosen component; viridis scale, ends rounded outward, a pipe without the value is grey and the legend counts them. |
| `case/layoutCamera.ts` | walk (eye height, WASD / arrows / pads, drag to look), drone, "Go to...", the minimap mapping. |
| `case/layoutCards.ts` | the click card of an item (sheet, material, cost) or a pipe (stream, composition, length); no value, no line. |

Rules kept: the engine decides and the GUI draws (nothing is computed; the only
arithmetic is unit presentation: Pa to bar, K to deg C); the view stays a visualiser, not
an editor; three.js and its own addons only, lazy-loaded.  The particles stay
STYLISED: the engine publishes no line velocity (a pipe has no sized diameter), and the
legend says so.  `LayoutFacts` is built from the run in Reports; the exported page and
the pop-out tab hold only the layout block, so they offer the tour, cameras, T / P / phase
colours, the minimap, the pipe cards and the layout headline, and not the sheets, the
costs or the colour by composition.

## 8. A drawing inside a node, not a graph member (DEV.md 4c C404)

A column at TOTAL REFLUX has no feed and no product, so its graph is one unit and two
duty wires.  Its node draws the loop that flows inside it (vapour to the condenser,
reflux back, boilup at the base) in a dashed frame labelled "total reflux: no feed, no
product".  The pattern, for any later case where the unit has internal flow that crosses
no boundary:

| file | role |
|---|---|
| `case/totalRefluxLoop.ts` | PURE.  `isTotalRefluxColumn` (the `operation.totalReflux { }` block is the test, never the `model` word), `totalRefluxLoop(unit, kpis)` (the declared composition before a run, the published KPIs after it, keys listed in `PUBLISHED`), `loopRows` (the value untouched plus its text in display units). |
| `ui/TotalRefluxLoop.tsx` | the drawing; phase colours from `ui/plotting/palette.ts`; the detail chip hides the numbers and keeps label and arrows. |
| `ui/UnitNode.tsx` | one line: `loop && <TotalRefluxLoop/>`. |
| `tests/totalRefluxLoop.test.ts` | the family list, the ordinary column drawing nothing, the graph unchanged, and three witness logs (`witnessOutputs.ts`) holding every row to the engine's KPI with `toBe`. |

Rules kept: nothing is added to the graph, the stream table, the balances or the layout;
the GUI computes nothing (the engine publishes no molar reflux flow `L`, so none is
drawn; the only arithmetic is the unit presentation, kmol/s to the chosen flow unit and
m3/s to m3/h).

## 9. The lin/log axis toggle (DEV.md 4c C486)

Every Plotly figure of the app is drawn by the one `<Plot>` wrapper
(`gui/src/ui/plotting/plotly.ts`), and it gives each Cartesian axis a small `x lin` /
`y log` button in the figure's bottom-right corner (`AxisScaleToggles.tsx`; the state is
per figure per axis, in the component, not persisted).  The rule is pure and tested
(`axisScale.ts`, `gui/tests/axisScale.test.ts`): the button is ENABLED only when every
value shown on the axis is above 0 -- the numbers of the traces on THAT axis (the right
axis is judged on its own traces), the low end of every error bar (value minus error),
and, when the axis has a window (`range`, or `rangemode tozero`), only what lies inside it
and only if the window starts above 0; NaN and missing values are ignored.  Otherwise it
is shown disabled and its tooltip is the reason ("values <= 0 on the y axis").  An axis
the case DECLARED log (a `views` axis with `scale log;`) gets no button.  Only the axis
`type` (and a declared window, converted to decades) changes; no trace is altered.  Not
covered: figures with a heatmap, contour or ternary trace on the axis, category axes, and
the hand-drawn SVG figures (the electrolyte-models tool).

## 10. The decanter of a column: a docked child node (C572)

`condenser { type decanter; }` is declared inside the column, and the canvas draws it
as its own node above the column top (`ui/DecanterNode.tsx`, id `duty:<unit>:decanter`, the
stub id family of `case/stubDocking.ts`, so it follows the column when dragged).  Wires
(`case/toGraph.ts`): overhead vapour column -> decanter (phase vapour), the returned layer
decanter -> column (liquid), the drawn layer decanter -> its destination (a material stream,
coloured by the solver's phase of that stream like any other wire), and the
cold-utility stub docks on the decanter.  `case/decanterView.ts` reads only KPIs the column
publishes (`decanterT_K`, `decanterCondensate/Reflux/Draw_kmol_h`, `decanterXorg_/Xaq_/Xreflux_/
Xdraw_/Y1_<component>`; DistillationColumn.cpp); an unpublished key is never filled in.
Selecting the node shows `ui/DecanterDetails.tsx`.  The column profile plot gets the decanter
as stage 0 (`withDecanterStage`, liquid 2 dashed).  Two liquids in ONE stream have one
classification, `classifyPhase` in `ui/plotting/palette.ts` (C555): `twoLiquid` (L+L) and
`threePhase` (V+L+L), read only from a stream's published `organicLiquid`; there is no kind for
"the second liquid alone" (a single layer is a liquid).

**Parts in physical order (C589 S3).**  A decanter column is drawn in the order of the plant:
top vapour -> CONDENSER part (`ui/ColumnPartNode.tsx`, id `duty:<unit>:condPart`; the cold utility
enters here) -> condensate -> DECANTER -> organic layer back to the column, aqueous layer out;
the REBOILER part (`duty:<unit>:reboilerPart`) hangs below the base with its hot utility, and
names the phases of its sump liquid and boil-up where the run publishes them.  The nodes and wires are
the dict's (the layout is fixed before a run); their CONTENT is the engine's `columnParts`
(`RunResult.columnParts`, parsed in `WasmAdapter.ts`, read only by `case/columnPartsView.ts`):
condenser zones listed as consecutive exchangers when several `condenser` parts are published, and
each internal wire (`overhead`, `condensate`, `reflux`) coloured by the phase of ITS published
stream through `classifyPhase` (the condensate is `twoLiquid` when it carries `organicLiquid`).
A result without `columnParts` draws the same structure with toGraph's default phases and the KPI
reading of `decanterView.ts`.  Columns without a decanter are drawn as before.

**The column page (C589, C605 level 2).**  The flowsheet keeps the column as one block; the
whole system is drawn on the first tab ("Column") of its internals page (`?internals=`).
`case/columnPage.ts` is PURE and decides what is drawn and where, on one fixed sheet: tower with
feeds and side draws in stage order (spread for reading, not to scale), condenser, reflux drum or
decanter, reboiler, every internal stream and both utilities.  `ui/ColumnPage.tsx` adds ink, the
reader's units, the stream table under it and the shared hover / selection.  Structure: the
published parts, or the dictionary before a run (then no number and no table).  States: `columnParts`
and the unit's ports, stashed by `ui/unitFocus.ts` (`ports`, `columnParts`, `utilities`,
`componentMolarMass`).  The mass flow of an internal stream is the Streams table's own
(`computePerStream`).  A stream with no published state keeps a thin neutral pipe and a dash, and
one sentence says why (total reflux, shortcut method, a feed on the reboiler stage, a packed
bed).  `utilityAllocation` carries no utility temperatures, so none are shown.  An absorber or a
stripper draws its tower and four ports only.  Ways in: double-click the column; click the
CONDENSER or REBOILER label on the flowsheet (`ui/ColumnPartLink.tsx`, `&part=` marks the part).
The sheet is never drawn under its own size (`MIN_TEXT_PX`); a narrow window scrolls it.
Tests: `tests/columnPage.test.ts`.

## 11. Theme (C579, reverted 12-01)

**The palette is fixed: Original Choupo, in the app and on the site.  Only the mode (Light / Dark / System) is selectable.**  Vítor's decision (12-01): the six-palette Appearance section and the custom accent were removed because one recognisable look is worth more than a choice nobody asked for; the top bar keeps the quick `ThemeModeToggle` (`ui/ThemeModeToggle.tsx`, cycles Light, Dark, System) and the "Phase palette" (Default / Colour-blind-safe, the `colorScheme` display pref) sits in the Colours menu.  The site is light with its fixed dark bands: `site/themeHead.html` (the one stamped snippet) sets `data-palette="original-choupo" data-mode="light"` and the browser-chrome colour from the generated `--theme-color`; no selector, no `choupo-theme` access.

Colour data keeps ONE home: `gui/src/theme/tokens.json` (the palettes table stays, so a palette can return without rework) and `bin/curate/gen_theme.py`, which generates `mantine.generated.ts`, `tokens.generated.ts`, `tokens.generated.css` (plus site, TeX and manifest values); `check_theme_fresh` fails when stale and `theme_contrast.py` holds every pair to its WCAG bar.  Never edit a generated file.

State (`gui/src/theme/themeState.ts`): localStorage key `choupo-theme` = `{v:1, mode}`; an old stored palette or accent is ignored, never an error; the legacy `choupo-color-scheme` is read once for the mode.  Applied as `data-palette` and `data-mode` on `<html>`; the Mantine theme comes from `buildAppTheme(state)` (also used by the CSV pop-out).  `forceColorScheme` is never used.  No flash: the inline script in `gui/index.html` reads the key and sets the attributes before the module loads; keep it in step with `themeState.ts`.

## 12. Save to case: one value, one writer (C590)

A pending what-if (`scratchEdits`, applied at Run) can be SAVED to the case
folder, never by the GUI.  Chain: `ui/PropertyPanel.tsx` `SaveToCase` (shown
only when `bridgeUp()` and the tab is a `local:` case) -> `case/saveValue.ts`
(`saveTarget`: the what-if path to the engine's `<file>:<path>`) ->
`cases/workspace.ts saveValueToCase` -> bridge `POST /api/case/set-value`
(`bridge/setValue.mjs`: refuses a bundled tutorial, dry run returns the diff,
the real call writes then runs `bin/choupo-lint` and restores on failure) ->
`bin/choupo-set` = `choupoProps --set-value` = `dictedit::setCaseValue`
(`src/core/DictSetValue.{H,cpp}`), which replaces the token of one existing
scalar and proves, with `canonical::dump`, that nothing else moved.  Path and
value travel, never dict text.  Refusals and scope: `docs/ai/gui-credo.md`.
Gate: `bin/curate/check_set_value.py`.  Website: unchanged (a what-if only).

A stream what-if on T or P patches the one token of the authored `0/` text
(`case/streamStatePatch.ts`); it used to re-render the file from (F, T, P,
composition) and dropped a declared `phase` / `vaporFraction` (fixed, pinned
in `tests/scratch.test.ts`).

## 13. One open funnel, three sources (C617 S1)

A case enters the app from a folder, a `.zip` or an assistant's pasted answer,
and all three meet in `cases/caseArchive.ts caseFromEntries` (one case root =
the folder holding `system/controlDict`; refusals written for the student),
then `MenuBar.tsx openConverging` (on disk with the bridge, `loadExternalCase`
in memory on the hosted site).  The answer's door is File, "Open Case from AI
answer…" (`ui/OpenFromAnswerDialog.tsx`; also the Welcome screen, the top bar's
icon and the New Case dead end without a bridge): a paste box, not an editor.
`agent/clipboardContext.ts parseAiAnswer` reads it once (a block closes at
`=== END FILE ===` or at the next header; fence lines are dropped and said; an
unclosed last block refuses the whole answer as cut off; eight refusals, each a
message pastable back to the assistant) and `cases/loadCase.ts
openedCaseFromAnswer` feeds the funnel.  Without `system/controlDict` the answer
is changes to the open case (`applyEdits`) or refused.  Only GRAMMAR is checked
(the GUI's dict parser); the engine checks the rest at Run.  The copy half stays
in `ui/ClipboardBridge.tsx`.  The promise the menu label keeps is
`docs/ai/prompts.md`; `tests/openFromAnswer.test.ts` holds the two equal.

## 14. Hiding the run summary and the canvas panels

Two blocks fold to one line or one button: the run summary
(`ui/RunSummaryStrip.tsx`) and the canvas panels SHOW, colour legend and WIRES
(`ui/FlowCanvas.tsx`).  `ui/FoldButton.tsx` holds the button and `useFold`: the
reader's stored answer (`PANELS.runSummary`, `PANELS.canvasPanels` in
`state/prefs.ts`), else folded under `useNarrowViewport` and open above it.  The
button keeps one place in the tree in both states, so it keeps the focus.
Folded, the summary keeps the status sentence (red when not converged) and a red
badge per law that `laws/summary.csv` gives as VIOLATES (`violatedLaws`,
`case/secondLawSurface.ts`).  A failed run has no button: its reason stays.
"Following <compound>" stays with the canvas panels folded.

On a phone: `widthBeside` (`methodsChrome.tsx`) never answers 0 for a measured
header, because `fitsRow` reads 0 as "not measured" and kept nine tabs squeezed
into 390 px; the open SHOW bar starts under the run badge; `CanvasKeyHint` stops
short of the zoom buttons and names gestures under a coarse pointer.
Tests: `tests/canvasFold.test.ts`.
