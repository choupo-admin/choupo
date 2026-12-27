# Case layout — the folders + files a case is made of

Every Choupo case is a directory of plain-text dictionaries -- the case files
are the source of truth.

## The canonical tree

```
<caseName>/
├── <caseName>.cho           GUI marker -- empty or GUI layout metadata
├── system/
│   ├── controlDict          REQUIRED   meta-control (which binary,
│   │                                   verbosity, reports{}, time)
│   ├── flowsheetDict        REQUIRED for solve/batch/ctrl --
│   │                                   topology (units + connections)
│   ├── propsDict            REQUIRED for choupoProps INSTEAD of
│   │                                   flowsheetDict (+ its `views`:
│   │                                   dict-syntax.md, "Views")
│   ├── solverDict           OPTIONAL  per-unit-op solver options
│   ├── outerDict            OPTIONAL  outer driver (sweep /
│   │                                   optimization / DesignSpec)
│   ├── layoutDict           OPTIONAL  the plot plan of the SIZED items
│   │                                   (bin/choupo-layout --draft)
│   └── panelDict            OPTIONAL  the operator panel of a choupoBatch run
│                                       (facts about it, never a grade)
├── constant/
│   ├── thermoPhysPropDict   REQUIRED; the thermophysical system (v2
│   │                          grammar).  Declares `recordType
│   │                          thermophysicalPropertySystem;`, the component
│   │                          list, and the equilibrium formulation with its
│   │                          model slots (see thermo.md)
│   ├── propertyManifest     record-ownership registry (bin/choupo-import);
│   │                          `sealed true;` = self-contained, no catalogue
│   │                          fallback at runtime; OR `pins { "<standards
│   │                          path>" "<computational hash>"; }` = the case
│   │                          REFERENCES the catalogue (see below)
│   ├── reactions            OPTIONAL  named-reaction library
│   ├── crystallisation      OPTIONAL  per-kinetic-pair library
│   ├── dryingKinetics       OPTIONAL  drying-curve library
│   ├── components/          OPTIONAL  case-local component overlays
│   │   └── <name>.dat       partial overlay over standards (axiom 4)
│   └── parameters/          OPTIONAL  case-local NRTL/Wilson pair files
│       └── <model>/<pair>.dat
├── 0/                      REQUIRED for solve/batch/ctrl; one COMPLETE
│   └── <stream>          state file for every graph stream
├── code/                    OPTIONAL (case-local user unit op)
│   ├── MyUnit.{H,cpp}       compiled by bin/buildCode into a per-case binary
│   ├── registerUserTypes.cpp explicit factory registration
│   └── options              (opt) extra INCLUDE/LIBS/FLAGS for student deps
├── reports/                 GENERATED on each run (gitignored)
│   ├── streams/streamTable.csv
│   ├── balances/{massBalance,energyBalance}*.csv
│   ├── balances/{entropyBalance,exergyBalance}_byUnit.csv (+ .meta)  second law per unit, sector, plant (steady runs)
│   ├── laws/{summary,units}.csv              verdicts: HOLDS / VIOLATES / NOT_JUDGED + reason (second law is an ALARM, exit unchanged)
│   ├── utilities/summary.csv
│   ├── unitOperations/<unit>/profile.csv     (if a profile was emitted)
│   ├── design/sizing.csv                     (if a `design{}` report)
│   ├── economics/costs.csv                   (if a `economics{}` report)
│   └── report.ods           coloured spreadsheet (multi-sheet)
├── converged/               GENERATED: the solved state.  A state view is a
│                              RESTARTABLE SNAPSHOT and carries BOTH halves:
│   ├── <LEVEL>/<stream>        a stream -- ONE file, flat, the boundary of the
│   │                          snapshot, at the LOWEST level of the case that
│   │                          contains every ENDPOINT of it (a sector, or the
│   │                          plant's own level `MAIN/`; flat in a flat case)
│   └── internalStates/<SECTOR>/<unit>   a unit's INTERIOR -- ONE file per
│                              unit, what it holds between those boundaries,
│                              one BLOCK per kind: `stageProfile {}`,
│                              `axialProfile {}`, `sizeDistribution {}`,
│                              `swingTable {}` (or `profile {}` for an axis
│                              with no declared kind).  Under its own root so
│                              a unit and a stream sharing a name never
│                              collide (identity is kind + sector + name).
│                              A PROJECTION of the same record as
│                              `unitOperations/<unit>/profile.csv` above; a
│                              temperature-swept construction (van Heerden,
│                              Merkel) is an ANALYSIS, not equipment state, and
│                              gets no file.  Rewritten whole every run, never
│                              edited (gitignored) -- but COPY a unit's file
│                              into `0/internalStates/` at the same address
│                              and the next run STARTS from it.
├── design/                  GENERATED: the EQUIPMENT SPECIFICATION SHEETS,
│   └── <SECTOR>/<unit>/<equipmentTag>     one dictionary per physical item --
│                              inlets, outlets, sizing (each value with its
│                              declared unit) and cost.  Written whenever a
│                              `sizing {}` PASS ran; rewritten whole every run,
│                              never edited (gitignored).  This is the page a
│                              project is audited from; `reports/design/sizing.csv`
│                              above is the whole-plant TABLE, a different file.
├── <t>/                     GENERATED by choupoBatch / choupoCtrl /
│                              choupoSemiContinuous at every writeInterval,
│                              BY DEFAULT (`solutionControl { write false; }`
│                              turns them off; choupoBatch writes every
│                              `solutionControl { interval T; }`, a whole
│                              multiple of writeInterval, default = every
│                              write point up to 100 directories, else the
│                              coarsest multiple that keeps 100, and the
│                              last instant always; trajectory.csv keeps
│                              every write point): the LAYOUT OF `0/` at time t
│                              -- one file per stream, `internalStates/<unit>`
│                              per vessel (gitignored).  Rename one `0/` and
│                              the case starts from t.  A fixed bed also puts
│                              `<unit>.profile` in each: its field along z, a
│                              RESULT, never read back.
└── trajectory.csv           GENERATED by choupoBatch / choupoCtrl /
                              choupoSemiContinuous (gitignored)
```

**`trajectory.csv` has ONE column set, fixed at t = 0.**  The header is
written once and never changes; every row has exactly its number of fields.
A column that exists for an item the run can carry (an ion a tank starts
without, an `xD_<comp>` of a still charged empty) is present from the first
row and reads 0 until the item appears.  Read it by column name.  `bin/runTests`
holds the shape on every time-integrated case it runs, and
`bin/curate/check_time_integrated_layout.py` builds the case that used to break it
(review 2026-11-12, TI-01).

## The views repeat the plant

A sectored case is **a plant and its sectors** — two levels, plus each
unit's own folder.  (Older records use the name this layout was formerly called, "fractal";
it was retired 2026-10-09 because it promised a recursion no case has.  Say
"a plant and its sectors" or "a sectored case".)

Read a sectored case as **PLANT → SECTOR → UNIT / STREAM**, and read the
top-level folders that are not `system/` or `constant/` as **views of that
same geography**.  The nine-line language a student needs:

```
constant        what we know         (thermo, components, reactions, kinetics -- at EVERY level)
system          how we solve         (controlDict, flowsheetDict, solverDict -- at EVERY level)
MAIN/SECTORS    where we are in the plant
0               where we started     (streams, AND under internalStates/ what is inside each unit; authored)
converged       where we ended       (the same two halves, solved)      [run output]
design          how big the equipment is (one sheet per item)           [run output]
iterations      how the solver got there (numerical history, never physical time)  [run output]
postProcessing  what we report       (with `reportsLayout postProcessing;`; else reports/; choupoProps: every op's views)  [run output]
```

`0/` and `converged/` carry the plant's WHOLE geography —
`MAIN/ CONCENTRATION/ DRYING/ FERMENTATION/`, the same list the plant's
`sectors ( … )` declares — because every sector has streams.  A DERIVATIVE
view carries only the levels it has something to say about, and says so by
being absent: the flagship's `design/` has three (its `MAIN` holds one
splitter, and a splitter realises no sized item), and `iterations/` repeats
the geography INSIDE each instant (`iterations/000000/MAIN/`), not at its own
root, where the levels are the instants.  So the geography a student learns
once is the STATE views' — do not read a missing `design/MAIN/` as a defect,
and do not create one.  `system/` and `constant/` exist at every level of
the case (the plant's, a sector's, a unit's) and never inside the
geography.  Record:
[`../design/main-is-a-sector-and-the-views-repeat-the-plant.md`](../design/main-is-a-sector-and-the-views-repeat-the-plant.md).
**A state view carries the streams AND each unit's interior**, the way an
OpenFOAM time directory carries a field's `boundaryField` and its
`internalField` in one file: inside `0/` and `converged/`, the streams are
files flat under their sectors, and `internalStates/<SECTOR>/<unit>` is ONE
file per unit with one block per kind — the view shows the boundary
directly; the interior is namespaced inside the same view.  What the
interior IS (a field over a coordinate of
the equipment or its inventory, never a construction over a swept parameter)
is in
[`../design/internal-states-are-a-projection-of-profiles.md`](../design/internal-states-are-a-projection-of-profiles.md);
why it lives inside the state view, and what a case gains by DECLARING one in
`0/`, is in
[`../design/a-state-directory-is-a-restartable-snapshot.md`](../design/a-state-directory-is-a-restartable-snapshot.md).
Witnesses: `tutorials/steady/distillation/column16_declared_interior` and
`tutorials/steady/absorption/extract02_declared_interior`.

**The time-integrated classes use the SAME layout (2026-09-30, task #186).**
A `choupoBatch`, `choupoCtrl` or `choupoSemiContinuous` case keeps its
starting state in `0/` exactly as a steady case does: ONE file per stream at
`0/<stream>` (the canonical `componentMolarFlows` + `T` + `P` grammar), named
by the stream the unit declares (`in <stream>;` / `inputs ( ... );` /
`outputs ( ... );`), and ONE file per vessel at `0/internalStates/<unit>`
carrying a `holdup {}` block:

```
recordType  internalState;
unit        "reactor";
equipment   dynamicCSTR;

holdup
{
    T           320.0 K;
    P           1.013 bar;
    V           0.001 m3;
    holdupMolar { compA 0.012 kmol; compB 0.0 kmol; }   // per species
    //  or, as an author usually writes a charge:
    //  totalMoles 0.012;  molarComposition { compA 1.0; compB 0.0; }
}
```

Any key the vessel's own start reads rides in the same block (a
recirculating ED rig's `concentrate {}`, `start steadyState;`); the
inventory is stated ONCE (both spellings together are refused).  Every
stream a unit CONSUMES must have its file (for a routed stream: its value
until the first step overwrites it); a file naming no stream of the topology
is an ORPHAN and refused; a product's file is allowed (a time directory
carries one) and is read but not used, because its value is its producer's
outlet.  The retired shape -- `0/internalState` with every holdup and
`0/streamFaces` with `"<unit>.<port>"` faces -- is REFUSED by name; there is
no dual reader, and `bin/curate/migrate_state_layout.py <case>` converts a
case in one shot.  Every `writeInterval` the run writes a `<t>/` with the
same layout; a vessel whose state is MORE than its holdup (a crystal
population, an adsorbed loading, an axial bed profile) writes
`notRestored "<what>";` in its record, and a restart from that record is
refused rather than re-invented.  The axial profile of a `fixedBedAdsorber`
is written beside that record, as `<t>/<unit>.profile` (one row per cell), by
the same writer and at the same cadence; it is a result of the run and not
restart state.  Witness:
`tutorials/unsteady/unsteady02_tanks_in_series`.  `bin/choupo-init0`
materialises the interior of every unit that reads one (its OWN seed — see
below), and a case that declares an interior tree must declare one for EVERY
unit that reads one: a snapshot that restores half a plant is not a restart.

## The `.cho` marker

A file named `<caseName>.cho` inside the case folder.  It is the GUI's
"openable entity" (mirrors ParaView's `.foam` file, where the extension is
the project's name -- here `.cho`, short for Choupo).  Always there.  If you
scaffold a case for a user, create it empty:

```sh
touch <caseName>/<caseName>.cho
```

The solver never reads it.  It starts empty; when the student arranges the
flowsheet in the GUI, the GUI stores its layout metadata here (a
`choupoLayout` JSON with node positions) -- GUI state lives in the marker,
never in the dicts the C++ solver reads.

## The four standard `controlDict` keys

```
application   choupoSolve;          // | choupoBatch | choupoSemiContinuous | choupoCtrl | choupoProps
description   "one-line label";      // printed in the run header
verbosity     3;                     // 0 silent, 3 default (Newton iters visible)
reports
{
    streamTable {}
    massBalance {}
    energyBalance {}
    spreadsheet {}                   // writes a coloured.ods
    //... see CLAUDE.md for the rest (utilities/profiles/design/economics/computed)
}
```

**Optional: the case's primary sources** -- what *How to cite* lists beside
Choupo (Help menu, the case's About, a downloaded case's `CITATION.txt`, the
result JSON's `citation` block).  One quoted citation per entry; absent, the
citation says the case declares none.  A list that is not quoted text, or an
empty entry, is refused by name, and so is the same list under the key
`references` (in a propsDict that word means reference DATASETS -- one word,
one meaning).  Choupo's own entry is generated from `CITATION.cff`, never
written here.

```
citations
(
    "Geraldes, V., & Alves, A. M. B. (2008). Computer program for simulation of mass transport in nanofiltration membranes. J. Membr. Sci., 321, 172-182. doi:10.1016/j.memsci.2008.04.054"
);
```

For `choupoBatch` / `choupoSemiContinuous` / `choupoCtrl` (time-dependent), add:

```
startTime       0;        // s
endTime         3600;     // s
deltaT          1.0;      // s   (RK4 step; in choupoCtrl this is the controller SAMPLE time)
writeInterval   60;       // s   (trajectory snapshot interval)
```

**Opt-in adaptive time-stepping** (default is the fixed-RK4 `deltaT` loop).
Add `timeStepping adaptive;` to switch the fixed step for the stiff,
error-controlled Rosenbrock23 integrator — like OpenFOAM's `adjustTimeStep`,
but the criterion is the integrator's LOCAL ERROR (`rtol`/`atol`), not a
Courant number (there is no mesh in these 0-D holdup problems).  The step
starts LOW (`deltaT0`) and grows/shrinks automatically to hold the tolerance;
trajectory rows still land on the clean `writeInterval` grid.  Absent or
`timeStepping fixed;` keeps the classic RK4 path byte-identical.

**A log-spaced write grid** (`choupoBatch`, adaptive only; C477, Theory Guide
`sec:batch-write-grid`).  An ignition runs from microseconds to milliseconds;
`writeSpacing log;` replaces `writeInterval`:

```
writeSpacing    log;      // default uniform (a point every writeInterval)
writeStart      1.0e-6;   // s, the first point after startTime  (required with log)
writePerDecade  20;       // integer, default 10; the last point is endTime
```

Refused by name: an unknown spacing word, `writeStart`/`writePerDecade` on a
uniform grid, `writeInterval` beside `log`, `writeStart` outside
(startTime, endTime), a non-integer `writePerDecade`, a fixed-step run,
`solutionControl { interval }`.  The states between steps come from the dense
output.  Witness `nox03_millerbowman_large` (91 points, 1 us to 30 ms).

```
timeStepping    adaptive;          // default: fixed
timeSteppingControl
{
    rtol        1.0e-6;            // relative local-error tolerance
    atol        1.0e-9;            // absolute floor (broadcast to all rows)
    deltaT0     1.0e-3;            // s   initial (LOW) step — it grows from here
    deltaTmax   10.0;             // s   cap on the step (the spiritual maxCo).  ABSENT on a run of
                                   // batchReactors = no cap: the step is set by the error and
                                   // writeInterval rows come from dense output (the integrator's own: Rodas4/Rosenbrock23 stage polynomials, seulex's extrapolated polynomial; cubic Hermite for RK4/EulerSI,
                                   // Theory Guide sec:batch-dense-output); any other run keeps
                                   // writeInterval as the cap
    maxGrowth   2.0;              // per-accepted-step growth limit
    // maxSteps 100000;            // optional runaway guard per interval
                                   // (default: the integrator's 2000000)
}
```

If the integrator gives up inside an interval (the step below its floor, or
`maxSteps` exhausted) the run STOPS with a refusal naming the interval, the
time reached, the cause and the units -- the clock is never advanced over a
state that stopped short (DEV.md 4c C178).  Under an `outerDict` that pass
is a FAILED evaluation.

In `choupoCtrl` the digital controller still samples on the fixed `deltaT`
grid; the adaptive integrator sub-steps the plant BETWEEN samples with the
manipulated variable held.  Worked examples: `tutorials/batch/reactor/
batch06_adaptive_runaway` and `tutorials/ctrl/ctrl03_adaptive_disturbance`.

**Chaining dynamic units (tanks-in-series, since 2026-08-24).**  `choupoCtrl`
units may declare the SAME `in <stream>;` / `outputs ( <stream> );` topology
every steady flowsheet uses; matching names form a route, and at every
accepted driver step the downstream unit's inlet is overwritten with
the upstream outlet at the step's START (one-step-explicit: a transport
delay of one driver step, announced by `[routing]` lines at startup).  The
stream's file `0/<stream>` is the t = 0 state of a routed inlet and the
whole state of an unconnected one.  Forward series/parallel routing only: a
self-loop, two producers of one stream name, and a controller actuating a
ROUTED inlet field all refuse by name.  Worked example:
`tutorials/unsteady/unsteady02_tanks_in_series` (three equal tanks, impulse in
tank 1, Erlang-3 moments at tank 3 against Levenspiel closed forms).
Only units with a clean packed-ODE form (`batchReactor`, `dynamicCSTR`) take
the adaptive sweep; any other vessel takes one fixed sub-step per interval.

For display preferences (units shown in printed output):

```
units
{
    pressure   bar;       // default Pa
    flow       kmol/h;    // default kmol/s
}
```

Affine units (`degC`, `degF`) are REJECTED as display units — no single
multiplicative factor fits the formatter; temperatures print in `K`.

These do NOT change what the solver computes; they change what the
text output reads.

## A case that REFERENCES the catalogue: `pins` (DEV.md 4c C413)

A sealed case carries a copy of every record it reads; a referencing case
carries one line per record.  `constant/propertyManifest` holds `pins`, never
`records`, and the two together are refused by name:

```
propertyManifest
{
    pins
    {
        "components/benzene.dat"   "<64-hex computational hash>";
        "components/toluene.dat"   "<64-hex computational hash>";
        "parameters/Henry/"  "relevant:<64-hex>";   // the SET of relevant names that exist in the registry directory
    }
    held { "components/water.dat"  "<hash of the case's own copy>"; }  // TRANSITIONAL, see below
}
```

* The key is the `data/standards/` path; the value the COMPUTATIONAL hash
  (comments and unit spellings are cosmetic), or `relevant:<hash>` for a registry directory.  A pin lists what the
  run CONSUMED: a registry parses a whole directory (562 files for flash01), so a
  scanned one contributes only the names the case selects -- the Henry and
  solution pairs among its components, the reference equations (`parameters/Helmholtz/`)
  whose `fluid` is one of its components by name or alias (C390: a new reference
  equation for another fluid touches no manifest, and the directory has no set line:
  a new equation for one of the case's fluids is a consumed, unpinned record), the assets and utilities it names, the
  adsorption equilibria of a named adsorbent -- pinned one by one, plus ONE line
  per scanned directory (`"parameters/Henry/" "relevant:<hash of the sorted
  relevant names that exist>"`).  A relevant pair that arrives is a drift
  (`appeared`), one that leaves `vanished`; an unrelated edit or addition moves
  nothing.  `--repin <record>` recomputes the set line (it re-observes the case).
* `bin/choupo-import --pin <case>` OBSERVES a run (the consumption ledger notes
  every file the run parsed, the engine applies the relevance rule) and writes the
  pins, printing each record it adds.  It refuses a local homonym that is neither
  deleted, held nor declared.
  `--pin <case> --from-sealed [--repoint <rel>]...` flips a sealed case: identical
  copies deleted, `--repoint` deletes a stale copy on purpose, any other copy that
  has a catalogue homonym stays in force under `held {}` (read alone, announced
  `[held]`, verified against its own hash).  `--repin <record>` rewrites that
  record's line in every manifest that pins it.  `--seal <case> --to <dir>` EXPORTS
  a sealed copy (copies + `sealed true`), validated with the catalogue hidden.
* **AN AUTHORISED RE-RECORD (C365).**  `bin/choupo-import <case> --authorise-rows <file>`
  (also with `--seal <case> --to <dir>`): the file lists the golden rows allowed to
  move in this re-import, one `kind unit key` per line (`#` comments).  The staged
  run is compared with the whole golden; a listed row that moved is accepted and
  printed, every other moved or missing row is refused by name and nothing is
  installed.  The golden is never edited: re-record the accepted rows with
  `bin/runTests --record`.  Refused with `--pin`/`--repin` (they read no golden).
* **WHAT A DOWNLOADED CASE CONTAINS (contract K4).**  A case that references the
  catalogue holds no record, so the case a student takes away must carry them.
  Two exports, both held by `bin/curate/check_exported_case_runs_alone.py`
  (a case per tutorial family, exported, run on a build whose catalogue is
  hidden, result compared number by number with the in-tree run):
  `bin/choupo-import --seal <case> --to <dir>` gives the SEALED form (records
  copied and hashed, `sealed true`); the GUI's *Download case (.zip)* of a
  referencing case adds the records the manifest pins -- and, per `relevant:`
  registry line, the Henry/solution pair files relevant to the case's components
  -- under `<case>/data/standards/<rel>`, the cwd's `data/` the engine looks at
  first, so the unzipped folder runs from itself and its pins still verify
  (`pinned`).  A case already sealed is downloaded as it is.
* A case reaches the browser app by three doors that meet in one funnel: File,
  Open Case folder; File, Open Case from .zip; File, Open Case from AI answer
  (the assistant's `=== FILE: <path> ===` reply pasted whole, `docs/ai/brief.md`
  section 2).  Each finds the one folder holding `system/controlDict`; the
  missing `0/` files are completed by the engine at Run, announced.
* A run hashes every pin at start (`changed`, `vanished`) and compares the files
  it parsed with the pins at the end (`unpinned`); the result's `seal.verdict` is
  `pinned` or `drifted` with each record tagged.  Announced by default; REFUSED
  under `CHOUPO_PINS=refuse`, `runCase --strict` or `onDivergence refuse;`
  (`bin/runTests` sets it in every mode).
* A local record that has a catalogue homonym declares what it is in the record:
  `overlayOf <name>;` (a delta), `variationOf <name>;` (a full record read alone),
  `distinctFrom <name>;` (another species under the same name), each with a
  `variationReason "...";`.  The engine checks the claim against the formula
  (with charge), `charge` and `CAS`; see `components.md`.
  THE THREE READ DIFFERENTLY (2026-11-18, the silent backfill closed): `overlayOf`
  takes every key it LACKS from the catalogue record and says so once per key per
  run (`[overlay] benzene.vaporPressure from data/standards/components/benzene.dat`),
  the catalogue record's provenance travelling with the key; `variationOf` and
  `distinctFrom` take NOTHING -- a key they lack is absent, and a consumer that needs
  it is refused by name.  A local record with a catalogue homonym and NO declaration
  is REFUSED (`shadows the catalogue record ... without declaring what it is`), in
  every mode, with the three lines to choose from; an identical copy is deleted
  instead (the case references the catalogue: `bin/choupo-import --pin <case>`).
* A path the case's own run WRITES (`record "constant/..."`) may have no
  catalogue homonym.

## One case, two modes — `flowsheetDict` AND `propsDict` (DEV.md 4c C152)

A case may carry BOTH `system/flowsheetDict` (Process mode: choupoSolve, or
the flowsheet binary `application` names) and `system/propsDict`
(Properties & data mode: choupoProps) over ONE shared `constant/`.  Write it
this way when the case's data (a lab dataset, a fit) and the process that
uses the result belong together — the experimental data and the fit stay
self-contained in the process case.

```
case/
├── case.cho
├── system/
│   ├── controlDict      application = the DEFAULT mode
│   ├── flowsheetDict    Process mode: the units
│   └── propsDict        Properties & data mode: the fit (and any bench op)
├── constant/
│   ├── thermoPhysPropDict          shared by both modes
│   ├── experimental/<series>.dat   the datasets the fit reads
│   └── assets/<fitted>.dat         WRITTEN by Properties mode, READ by Process mode
├── 0/                              Process mode's state
├── expected                        the default mode's golden
└── expected.<mode>                 the other mode's golden (expected.props / expected.process)
```

* `runCase <case>` runs the default; `runCase <case> props` /
  `runCase <case> process` runs the other.  A mode whose dict is absent
  refuses by name.  `bin/runTests` checks BOTH modes, the default first,
  each against its own golden; `--record` writes both.
* Information flows ONE WAY: Properties mode writes records into
  `constant/`, Process mode only reads them.  A record a fit wrote carries a
  `fit {}` block of fingerprints (its datasets, its operation's block in the
  propsDict, its base record, its own values); Process mode REFUSES it,
  naming what moved, when any no longer matches — the remedy is always
  "run the case in Properties mode".  Never hand-edit a fitted record: the
  edit is refused, and the next Properties run overwrites it.
* Order the work the way the data flow runs: author the datasets and the fit,
  run `runCase <case> props` (it writes the record), then `bin/choupo-init0`
  and `runCase <case>`.  Commit the written record — Process mode needs it,
  and an unchanged case rewrites it byte-identically.
* Witness: `tutorials/steady/membranes/membrane24_fit_then_simulate` (the
  membrane fit, docs/ai/patterns.md §15); `tutorials/ctrl/ctrl17_step_reaction_curve`
  is the same shape the other way round (the props half reads the trajectory
  the choupoCtrl half wrote) -- so "one way" above is the fit-then-simulate
  shape, not a rule.
* THE PROPERTIES SIDE RUNS IN DECLARED ORDER, AND THE ORDER IS CHECKED
  (DEV.md 4c C172).  `operations ( ... )` run top to bottom and are never
  re-sorted; an operation that reads a file a LATER operation writes is
  REFUSED before the first one runs, naming both and the remedy (move the
  writer earlier).  A file the PROCESS run writes is DECLARED at the step
  that reads it -- `writtenBy { trajectory process; }` (the key, never the
  path again) -- and, absent, refuses naming the remedy: run the Flowsheet
  first.  `choupoProps --plan <case>` runs only this check;
  `choupoProps --file-traffic` prints which key of each operation type
  holds a path it reads or writes.

## Naming convention

Choupo uses three case styles to make the **hierarchy visible to a
human reading the dict in a text editor** — without colour, badges or
tooltips.  Decided 2026-05-27.

| Level | Style | Examples |
|---|---|---|
| **SECTOR** (a sub-flowsheet folder of the plant) | `UPPER_CASE` | `CONCENTRATION`, `DRYING`, `REACTION_SECTION` |
| **Unit operation** (a single piece of hardware) | `PascalCase` | `Evap1`, `Cryst`, `Reactor`, `Heater1`.  2-letter abbreviations stay all-caps: `BD`, `CY`, `SD`. |
| **Stream** (process stream between units) | `PascalCase` | `RawJuice`, `Magma`, `Cond1`, `EvapVapour` |
| **Plant / case root folder** | `PascalCase` | `ChemicalPlantTutorial`, `EthyleneOxidation` |
| **Component** (chemical species) | as-shipped (lowercase / chemical symbol) | `water`, `sucrose`, `N2`, `ethanol`, `CO2` |
| **Dict keys** (`controlDict`, `flowsheetDict`, `connections`, `operation`, `composition`,...) | `camelCase` | unchanged |

Reading any flowsheetDict, the eye picks up three sharp levels:

```
sectors     ( MAIN  CONCENTRATION  DRYING );  // members -- the buildings

operation   { area 60 m2;  U 2200 W/m2/K; }   // hardware values

// stream STATE is never in this dict: the domain inlet RawJuice is an
// authored 0/MAIN/RawJuice file (componentMolarFlows + T + P) -- at the
// plant's own level, because a plant inlet's other endpoint is the
// plant's own boundary

connections {                                 // NAMED edges: key = stream id
    RawJuice  { to MAIN/RawJuice; }
    Magma     { from CONCENTRATION/Magma;  to DRYING/Magma; }
    Vap1      { from Evap1/Vap1;           to Evap2/Steam; }
}
```

**A plant-level unit lives in a sector — conventionally `MAIN/`** (2026-09-05),
and **`MAIN/` is the DOMAIN'S OWN LEVEL rather than a sector like the others**
(amended 2026-09-07).  In a sectored case every folder in CAPS is a level of the
plant's geography, so a unit that belongs to no specialised sector (the
flagship's `JuiceSplitter`, which splits the raw juice between two lines) goes
in `MAIN/` rather than beside the sectors at the root.  The plant's geography is
then ONE list — `MAIN · CONCENTRATION · DRYING · FERMENTATION` — and every view
repeats it.

**Where each stream's state file goes follows from ONE rule: a stream lives at
the LOWEST LEVEL whose subtree contains every one of its endpoints.**  A stream
between two units of one sector lives in that sector; a stream CROSSING two
sectors, and a plant-boundary inlet, live at the plant's own level, `0/MAIN/`
and `converged/MAIN/`.  A stream is an EDGE, and an edge between two subgraphs
belongs to neither — it belongs to the graph that contains both.  A plant
OUTLET does not rise: `Powder { from DRYING/DryPowder; }` is the plant's LABEL
for a stream DRYING owns, and a label never gets a file of its own.

The convention is for humans: the engine never infers "sector" from capital
letters (a member with a `type` is a leaf, whatever its name), and a FLAT case
has no `MAIN/` — its units are the plant, so its state files stay flat.
`choupoSolve --manifest <case>` prints where every stream's file goes; a file at
the wrong address makes the run REFUSE, naming the move.  Records:
[`../design/main-is-a-sector-and-the-views-repeat-the-plant.md`](../design/main-is-a-sector-and-the-views-repeat-the-plant.md)
and
[`../design/a-stream-belongs-to-the-graph-that-contains-both-ends.md`](../design/a-stream-belongs-to-the-graph-that-contains-both-ends.md).

No special characters in identifiers: only letters, digits, and
underscore.  Symbols like `@`, `&`, `#`, `?` break shell expansion,
URL encoding, and tooling — and the case-style distinction already
carries the hierarchy.

**Exception**: a number of older `tutorials/props/` cases keep their
pre-convention names — no `NN` index, plain lowercase words
(`compare_vle_etoh_water`, `enthalpy_naoh_water`, `h_surface_identity`).
They are kept as regression fodder and are not renamed.  Authoring new
cases follows the convention above.

## Tutorial layout

Cases live under `tutorials/<discipline>/<name>/`.  A top-level folder is
a DISCIPLINE a student studies, not a binary (ruled 2026-09-20); the
binary is the case's own `controlDict.application`, which `runCase` reads:

```
tutorials/
├── steady/       steady-state process simulation  (choupoSolve; the largest
│                 collection, sub-foldered by OPERATION: flash/, distillation/,
│                 membranes/, electrodialysis/, ...)
├── unsteady/     transient process simulation, no control loop
│                 (choupoSemiContinuous; choupoBatch later)
├── ctrl/         process control: the design of control loops (choupoCtrl)
├── batch/        batch processes: recipes, vessels, campaigns (choupoBatch)
├── props/        thermophysical properties and the props bench (choupoProps)
└── plant/        integrated plant design: nested-folder plant tutorials
                  (composite + leaf nodes)
```

`bin/runCase` reads each case's `controlDict.application` field and
dispatches automatically:

```sh
runCase tutorials/steady/flash/flash01_benzene_toluene
runCase tutorials/batch/reactor/batch05_crystalliser
runCase tutorials/props/scan/scan2d01_co2_compressibility
```

The shipped tutorials are indexed in `docs/tutorials-catalogue.md`.  Common
starters to compare against when answering "write me a case for X":

| If user wants | Quote this tutorial |
|---|---|
| Vapour-liquid flash | `flash01_benzene_toluene` |
| NRTL flash + Wegstein | `flash02_ethanol_water` |
| Dissolved gas / Henry world (inline property manifest) | `flash08_co2_water_package` |
| φ-φ world (`eos.SRK` both phases + kijPairs) | `flash09_n2ch4_stryjek` |
| Bubble-T point | `bubbleT01_ethanol_water` |
| Adiabatic CSTR | `cstr04_adiabatic` |
| PFR | `pfr01_first_order` |
| Reactor + flash chain | `process01_reactor_flash` |
| Recycle (with tear) | `process03_recycle` |
| Wang-Henke column | `column01_benzene_toluene` |
| Azeotrope column (MESH) | `column03_azeotrope_mesh` |
| Shortcut FUG | `shortcut01_benzene_toluene` |
| Absorber (NH3-water) | `absorber01_NH3_water` |
| Stripper | `stripper01_NH3_water` |
| Heat exchanger (eps-NTU) | `heatExchanger01_water_water` |
| Compressor | `compressor01_air` |
| Compressor, staged and intercooled design | `compressor03_staged_design` |
| DesignSpec (size area) | `designSpec01_triple_equal_areas` |
| Triple-effect evaporator | `evaporator02_triple_effect_sugar` |
| Counter-current evaporator | `evaporator05_counter_current` |
| Triple-effect evaporator, electrolyte (NaOH, inside the L_phi window; water on the IAPWS saturation curve) | `evaporator10_naoh_triple_effect` |
| Gibbs reactor (WGS) | `gibbs01_water_gas_shift` |
| Membrane (RO seawater) | `membrane01_RO_NaCl_seawater` |
| Membrane train (3 elements) | `membrane05_train` |
| Pitzer osmotic | `membrane06_pitzer` |
| Cyclone | `cyclone01_dust_removal` |
| Bag filter | `bagFilter01_dust` |
| Spray dryer | `sprayDryer01_sugar` |
| Solid dryer | `solidDryer01_sugar` |
| Crystalliser (steady, equilibrium) | `crystalliser01_sugar` |
| Crystalliser (steady, MSMPR) | `crystalliser02_msmpr` |
| Crystalliser (batch dynamic) | `batch05_crystalliser` |
| Sweep | `sensitivity01_column_reflux` |
| Optimisation (Nelder-Mead) | `optim01_column_reflux` |
| Fit NRTL pair | `fitNRTL01_ethanol_water` |
| Property point (enthalpy-surface audit) | `h_surface_identity` |
| 1D property scan | `phase01_water_full` |
| 2D property scan (Z(T,P)) | `scan2d01_co2_compressibility` |
| Batch reactor (isothermal) | `batch01_first_order` |
| Adiabatic batch | `batch02_adiabatic` |
| Rayleigh batch distillation | `still01_benzene_toluene` |
| Batch recipe (transfer) | `recipe01_react_then_distill` |
| Dynamic CSTR + PID | `ctrl01_cstr_temp_control` |
| Disturbance rejection | `ctrl02_disturbance_rejection` |
| Multi-sector plant | `plant/ChemicalPlantTutorial/` |
| User unit op (case/code/) | `userOp01_yield_reactor` |

## Declared figures of a dynamic run (`choupoCtrl`, `choupoSemiContinuous`; C487)

`system/postDict` with `views ( ... );` (the grammar of `docs/design/a-post-processing-dictionary.md`)
is read by the dynamic binaries too.  The producers are the dynamic units and the controllers, `unitOp <name>;`,
each with ONE table `trajectory` (`t` [s] + a unit's state labels, or `SP`, `PV`, `MV` of a controller; a
`Schedule` has `MV` only) and its KPIs (`T_final`, `PV_final`, ...).  The disturbance response of a loop:

```
views ( { name response; type series; title "Does the controller hold the set point?";
          xAxis { label "time"; unit "s"; scale linear; }
          yAxis { label "reactor temperature"; unit "K"; scale linear; }
          yAxis2 { label "jacket temperature"; unit "K"; scale linear; }
          series ( { name SP; label "set point"; unitOp TC1; table trajectory; x t; y SP; style lines; }
                   { name PV; label "reactor T"; unitOp TC1; table trajectory; x t; y PV; style lines; }
                   { name MV; label "jacket T"; unitOp TC1; table trajectory; x t; y MV; style lines; axis right; } ); } );
```

A case without `views` writes nothing new.  `views` beside an `outerDict` is refused by name.  Witness
`ctrl02_disturbance_rejection` (Theory Guide `sec:dynamic-views`).  Since slice 2 (2026-11-23) 26 of the other
time-integrated cases carry their own figures -- a question as the title, a `note` with numbers read from the run, units on
every axis, a second tight-axis view where the start-up fills the default one (`ctrl03`/`ctrl06`/`ctrl09`/`ctrl17_signal_shapes`
are the models); an axis `min`/`max` typed against a run is held by gate `check_dynamic_views`, and a log axis refuses a
series that holds a zero.  Time can be declared in `h`; a unit the source does not publish is announced and taken as declared.

## Optional dicts are TRULY optional

A minimal case has only:

```
case/
├── case.cho
├── system/
│   ├── controlDict
│   └── flowsheetDict     (or propsDict)
├── constant/
│   ├── thermoPhysPropDict   (the declared thermophysical system)
│   ├── propertyManifest     (sealed record registry, bin/choupo-import)
│   └── components/          (the case's own property records)
└── 0/
    └── <stream>          (one complete state file per graph stream)
```

Don't add `solverDict` / `outerDict` / `reactions` unless you need
them.  Don't write empty stubs — and, more generally, **no juice-less
files**: every file must carry its own explanatory content.  The
`thermoPhysPropDict` declares the whole thermophysical system inline (there
is no selector into a shared catalogue); a content-free placeholder or an
empty role overlay is forbidden the same way.  It is the ONE place a case
declares its properties: a unit or an operation that needs one property
priced differently selects a named VARIANT of this file (`thermo <name>;`),
declared under its `variants {}` block, rather than repeating a fragment in
its own block (`dict-syntax.md` → "Named variants"; C398).  A sector keeps its
own `constant/thermoPhysPropDict`, which may hold variants of its own.

## `system/postDict` — the post-processing chain

Optional; steady only.  Under an outer driver the chain is applied the way
the LOADED DRIVER states on the run header's `postDict:` line -- `designSpec`
and `optimization` on the representative pass (the replay at the answer),
`sweep` per converged point, `gridSweep` not at all (2026-09-26; before that
a `designSpec` case silently ran no chain under a header that said it did).
Each TOP-LEVEL key names a pass type and its
sub-dict is that pass's configuration -- EXCEPT `references` and `views`,
which are not passes: they declare the case's own figures and tables, the
grammar a props case declares in its propsDict, over the run's units and
streams (`unitOp <name>;`, `stream <name>;`; C271, dict-syntax.md, "The same
views in a steady case").  The passes run in order after
convergence and augment the result (they never change the solution):

```
batchPlan { ... }                 // the batch plant on the balance (C99) --
                                  //   ABOVE sizing/costing/economics, which may read it
sizing    { ... }                 // equipment sizes from the converged duties
costing   { method Turton; ... }  // cost from the sizes (case-sensitive; the former name `Guthrie` is refused, naming `Turton`)
economics { ... }                 // cash-flow aggregation over the costed plant
pinchPass { dTmin 20 K; }         // pinch TARGETS (P1): the Linnhoff-Flower
                                  // problem table printed cascade by cascade,
                                  // KPIs pinch.Q_H_min_kW / Q_C_min_kW /
                                  // T_pinch_K, and
                                  // reports/pinch/compositeCurves.csv
```

`pinchPass` extracts a segment for each unit publishing the generic `Q`
duty (heater, phaseChanger, isothermalFlash; a two-stream heatExchanger
enters as BOTH its sides, as recovered heat) from the converged result
(CP = |Q|/|ΔT| between its process-side inlet/outlet temperatures; a
near-isothermal duty enters as a `latentWidth` slice, default 1 K).  Every
other heat duty (a column's reboiler/condenser, a reactor's `Q_kW`) is
NOT extracted: the pass lists it as excluded (console,
`reports/pinch/population.csv`, KPIs `segments` / `duties_excluded` /
`Q_excluded_kW`) and labels the targets as the extracted segments', not
the plant's.  It only TARGETS — it never rewrites the network — and its
method hypotheses (constant CP per segment, the latent slice, first
non-utility stream pairing) are stated in `src/postProcessing/PinchPass.H`.
A side served by a SERVICE is not a process stream: when an exchanger's
inlet and outlet on one side belong to a declared `utilities` circuit of
`system/flowsheetDict` (or carry `category utility`), that side is left out
of the population (population.csv role `utility`, console line
`[pinch]   utility`, KPI `utility_sides`) and the exchanger's other side
enters as an ordinary segment whose duty counts as current utility use,
not as recovered heat.  Declare the circuit for the cooling water, or the
water is counted as a cold process stream and the targets are wrong
(`tutorials/plant/ammonia02_full_plant`: a threshold problem, no pinch).
The pass CLASSIFIES the problem from the whole corrected cascade (interior
zeros included) and publishes the word in `reports/pinch/summary.csv`
(`interiorPinch`, `severalPinches`, `thresholdNoHotUtility`,
`thresholdNoColdUtility`, `thresholdNoUtility`; KPIs `n_pinches`,
`problem_class` 1-5, `pinch_exists`): a threshold problem has NO pinch and
the console, the KPIs and the diagnostics say so (the "VIOLATION" lines
become "EXCESS utility" lines there).  The worked Linnhoff-Flower table is
`reports/pinch/problemTable.csv` (shifted intervals, sumCP hot/cold, dH,
initial and corrected cascade, the streams in each interval), and
`Q_recovery_max_kW` / `Q_hot_total_kW` / `Q_cold_total_kW` are KPIs;
`Q_H,min - Q_C,min` equals cold total minus hot total at every dTmin.  The
candidate table is a feasibility assessment of each hot x cold pair: every
`Q_max` is the limit of that pair alone and the column is not additive.  The Pinch tab of the GUI DRAWS
these artefacts and computes nothing; a run with no `pinchPass` makes it
say to declare `pinchPass { dTmin 20 K; }` in `system/postDict`.
Its `dTmin` is the process–process approach of the targeting exercise, a
separate declaration from the `utilityAllocation` report's duty-to-utility
approach.  Exemplar: `tutorials/steady/heat/pinch01_four_stream_classic`.
The `sizing`/`costing`/`economics` chain: `docs/ai/outer-drivers.md` §cost
objectives and `tutorials/steady/flowsheets/process02_with_design`.

**ONE UNIT MAY BE SEVERAL PIECES OF EQUIPMENT.**  A `distillationColumn` is one
mathematical operation and FIVE physical objects -- a shell, a tray stack, a
condenser, a reboiler and a reflux drum -- and it is sized and costed as all
five, with one specification sheet each under `design/<unit>/<item>`.  Its
`designRules {}`:

```
{
    unitName    myColumn;
    type        distillationColumn;
    material    carbonSteel;
    designRules
    {
        traySpacing     0.50;       // m -- the same one `hydraulics {}` declares
        pressureDesign  2.0;        // bar

        condenser  { U 500.0; LMTD 48.0; pressureDesign 2.0; }   // W/m2/K, K, bar
        reboiler   { U 800.0; LMTD 17.0; pressureDesign 2.0; }
        refluxDrum { residenceTime 300.0; pressureDesign 2.0; }  // s, bar
    }
}
```

The DIAMETER is the answer the unit's own `hydraulics {}` block computed, so a
column that declares none is refused by name -- there is no separate diameter
correlation.  U, the approach temperature and the drum residence time do NOT
follow from a converged column and are yours; an item whose sub-block is absent
is ANNOUNCED and simply not built, because a default U would be priced into the
capital cost as though you had chosen it.  **The tray stack is costed by the
tray** (since 2026-10-05): Turton's sieve-tray set prices one tray from the
tower cross-section, times the tray count, times F_BM for the trays' material
CLASS and a quantity factor F_q for fewer than 20 trays.  Declare the class in
the column's designRules -- `trayMaterial carbonSteel;` (or `stainlessSteel`,
`nickelAlloy`); it is never read off the construction material's name, because
trays are often a different metal from the shell.  Without it the trays refuse
by name and the capital total reads `TOTALS (EUR) -- INCOMPLETE`.  Worked case:
`tutorials/steady/distillation/column09_tray_hydraulics`.

**THE CONDENSER AND THE REBOILER CAN BE DESIGNED, NOT ONLY ESTIMATED
(2026-10-20).**  Put a `design {}` block (the shell-and-tube grammar below)
in the column's `condenser {}` or `reboiler {}` with `utility <name>;` and
`pressureDesign` beside it, and the item is DESIGNED on the same route a
flowsheet exchanger has -- U and the LMTD become results, and typing them
beside `design {}` is refused.  The PROCESS side is read off the column (the
condenser works from the top tray's T to the distillate's bubble point, the
reboiler at the bottoms' bubble point; pressure and composition the product's)
and priced by a PHASE-CHANGE film in place of `tubeSide {}`/`shellSide {}`:

```
condenser
{
    utility coolingWater;  pressureDesign 2.0;
    design { method Kern;  processSide shell;  /* bundle, passes, baffles */
             tubeSide { model Gnielinski; }                      // the water
             condensation { model NusseltFilm; orientation horizontalTube; }  // or verticalTube
             fouling { tubeSide 0.00035 m2.K/W;  shellSide 0.0001 m2.K/W; } }
}
reboiler
{
    utility steamLP;  pressureDesign 4.0;
    design { method Kern;  processSide shell;  /* a kettle: the pool outside */
             utilitySideFilm 8000 W/m2/K;                        // steam INSIDE the tubes: declared (see below)
             boiling { model Rohsenow;  Csf 0.0101;  s 1.7;  citation "..."; }
             fouling { tubeSide 0.0001 m2.K/W;  shellSide 0.0002 m2.K/W; } }
}
```

**A CONDENSING UTILITY'S FILM IS COMPUTED WHEN IT IS OUTSIDE THE TUBES
(C539).**  With `processSide tube;` (a vertical thermosiphon, a heater with
the process in the tubes) steam condenses on the tubes' outside and its film
is Nusselt's, computed at its own film temperature difference from water by
IF97: do NOT type `utilitySideFilm` there (a typed value is an override, and
the run announces it).  It stays REQUIRED when the utility condenses INSIDE
the tubes (a kettle, `processSide shell;`) or boils.

**A CONDENSER THAT MUST DELIVER COLD LIQUID IS DECLARED IN ZONES (C539).**  A
decanter at 25 degC cannot be served by cooling water alone (it enters at
25 degC: the temperatures cross), so the standard pair is a condensing
exchanger on cooling water and a subcooler on chilled water:

```
condenser
{
    zones                       // in order along the condensing curve
    (
        { name condense;  to saturatedLiquid;      // dew point -> bubble point
          utility coolingWater;  pressureDesign 6.0;
          design { method Kern;  processSide shell;  /* bundle */
                   tubeSide { model Gnielinski; }
                   condensation { model NusseltFilm; orientation horizontalTube; }
                   fouling { tubeSide 0.00018 m2.K/W;  shellSide 0.00009 m2.K/W; } } }
        { name subcool;   to outlet;               // bubble point -> decanter T
          utility chilledWater;  pressureDesign 6.0;
          design { method Kern;  processSide shell;  /* bundle */
                   tubeSide { model Gnielinski; }
                   shellSide { model Kern; }       // a LIQUID film: no `condensation {}`
                   fouling { tubeSide 0.00018 m2.K/W;  shellSide 0.00009 m2.K/W; } } }
    );
}
```

`to` is a closed set: `saturatedLiquid` (the overhead's bubble point) or
`outlet` (the decanter temperature, else the distillate's); the last zone ends
`to outlet;`, one zone alone is the plain block, and `utility`/`design`/`U`
beside `zones` are refused.  NOBODY TYPES A DUTY: the column's `Q_condenser`
is split by the package's own enthalpies along its condensing curve (top-tray
dew point -> bubble point -> outlet; for a decanter the overhead composition
is the column's own), the zones sum to it exactly, and each zone gets its own
LMTD, U, tube count, sheet (`<unit>/condenser-<name>`) and cost.  The utility
allocation then carries one row per zone (`"zone": "<name>"`), on the zone's
utility; a utility whose temperatures cross a zone's is refused by name.
Without zones a decanter column's condenser is allocated whole to a utility
supplied BELOW the decanter temperature (the run says which warmer one could
not reach the outlet).  Without zones the bill follows the design: once sized, the
column's `reboiler` and `condenser` rows are billed on the `utility` of their
`designRules` block, and the run says so when the pick by temperature was
another; a flowsheet that declares a DIFFERENT utility on the port
(`operation { condenser { utility ...; } }`) is refused by name.

Nusselt condenses on the outside of horizontal tubes (a tier of N tubes as
h_1 N^-1/4 at the bundle's deepest tier) or on vertical tubes; condensing
inside horizontal tubes, and boiling inside any tube, are refused by name.
Rohsenow's `Csf`, `s` and `citation` have no default.  The reboiler's flux is
held under the Zuber critical heat flux: a design at or above it is refused
(the remedy is a colder steam level -- the flux is U F LMTD and adding tubes
does not lower it).  The package must declare liquid `viscosity` and
`thermalConductivity` and, for the reboiler, a `surfaceTension` in its
`transport {}`, or the item refuses by name.  Worked case:
`tutorials/steady/distillation/column17_exchanger_design`.

**The reboiler's boiling side without surface data (C565).**  `boiling {}`
also accepts two reduced-pressure nucleate correlations that need no `Csf`:

```
boiling { model Mostinski;  pressureFactor Palen;      // or: pressureFactor Mostinski;
          bundleCorrection Palen;  naturalConvection 250 W/m2/K;   // or: bundleCorrection none;
          mixtureCorrection Palen;                     // a mixture pool only: Palen | ThomeShakir | none
          frothAllowance 0.1 m; }                      // optional, default 0
boiling { model Cooper;  roughness 1.0;                // R_p in micrometres, optional (default 1)
          bundleCorrection Palen;  naturalConvection 250 W/m2/K;
          mixtureCorrection ThomeShakir; }
```

`h_b = h_nb F_c F_b + h_nc` on the pseudo-critical pressure and mean molar
mass of the pool.  `pressureFactor` (Mostinski), `bundleCorrection` and, for a
pool of more than one component, `mixtureCorrection` are NOT defaulted;
`mixtureCorrection Palen;` is refused with Cooper (it is calibrated on
Mostinski); the boiling range is computed from the package (dew minus bubble
point) unless `boilingRange <K>;` declares it.  The critical heat flux is
Zuber's times Palen's bundle factor `phi_b`, and the sheet sizes the kettle's
shell for vapour disengagement (`vapourLoading` against
`vapourLoadingAllowable`, `kettleShellID`, `u_vapour_surface`).  The three
correlations differ by up to a factor of ten in `h_nb`; all are indicative.
Runnable case: `tutorials/steady/distillation/column32_kettle_reboiler_boiling`.

**A VERTICAL THERMOSIPHON REBOILER (C565 slice 2).**  The same `reboiler {
design {} }` with `processSide tube;` and `tubePasses 1;` boils the bottoms
INSIDE vertical tubes:

```
boiling
{
    model           Chen;       // flow boiling: h = h_mic + h_mac
    thermosiphon
    {
        inletLine   { diameter 0.1541 m; equivalentLength 30.48 m; }
        returnLine  { diameter 0.2545 m; equivalentLength 15.24 m; }
    }
}
```

Both lines are required (inside diameter, equivalent length with fittings);
nothing is defaulted.  The circulation rate and the exit vapour fraction are
RESULTS of the loop's pressure balance (`circulationRate`,
`exitVapourFraction`, seven `dP_` rows that balance); the sheet also prints
`sensibleFraction`, `X_tt`, `F_Chen`, `S_Chen`, `h_mic`, `h_mac`,
`L_boiling` against `L_boiling_required`, `G_tube` against `G_mist` and
`q_flux_outside` against `q_CHF`.  `A_required` is `A |Q| / Q_delivered`
(sensible plus boiling zone), not `|Q|/(U F LMTD)`; `U` is the boiling
zone's.  A MIXTURE boiling liquid: add `mixtureCorrection Palen;` to `boiling {}` (optionally `boilingRange <K>;`, else T_dew - T_bubble from the package).  It replaces Forster-Zuber inside Chen by Mostinski's coefficient with Palen's pressure and mixture factors, `h = S h_nb F_m + F h_L`, `F_m = 1/(1 + 0.023 q^0.15 BR^0.75)` (Serth & Lestina 2014 pp. 342-343); the basis states it and the sheet adds `F_P`, `h_nb_Mostinski`, `F_m`, `boilingRange`.  Conservative for the nucleate term only.  Without the key (or with `none`) the run WARNS `the boiling liquid is a MIXTURE ... NOT on the safe side` and the area is optimistic.  `ThomeShakir` is a kettle's pool factor and is refused in the tubes.  The vapour-side pressure drop is not computed, and the sheet `design/<column>/reboiler` lists the column's inlets/outlets, not the reboiler's own streams.  Refused by name: `processSide tube;` with a pool model, `model
Chen;` on the shell side, a kettle key (`Csf`, `pressureFactor`,
`bundleCorrection`, ...), `mixtureCorrection` on a one-component liquid, more than one tube pass or shell, a mass flux at or
above the mist-flow limit, a flux at or above the critical heat flux, an
all-liquid Reynolds number under 3000.  The package must declare `transport {
vapour { viscosity { model ...; } } }`.  A one-zone hand method with constant
properties; indicative.
Runnable case: `tutorials/steady/distillation/column32b_thermosiphon_reboiler`.

**A DESIGN MARGIN AND A STOCK LIST (C503, 2026-11-25; opt-in).**  Inside the same
`design {}`: `margin { area 0.10; reason "..."; }` (the duty times 1 + area, the
reason REQUIRED and naming the uncertainty) and `stock { source "..."; reason
"..."; tubeLengths ( { length 3.658 m; } { length 6.096 m; } ); shellIDs (
{ insideDiameter 0.35 m; } ... ); }` (the case's own list; the engine carries no
vendor table).  The run finds, per listed length, the smallest bundle that
delivers the duty times (1 + area), BUYS the length of smallest installed area
and the smallest listed shell that holds the bundle, and the sheet shows
`A_calculated` (at the declared tube length), `A_margined`, `A_bought` (the area the cost is
priced on), `A_neededByBought` (what the bought bundle needs with its own U),
`designMargin`, `shellID_bought`, `tubeLength_calculated`.  `overdesign` keeps its
key and is the rounding surplus over the calculated area.  Neither block: the
design is unchanged.  Worked case: `tutorials/steady/heat/hxBought01_margin_and_stock`.

**A PLUG-FLOW CATALYST BED IS A SHELL AND A CATALYST CHARGE (2026-09-26).**
`type pfr` sizes the unit's OWN `V_R` -- the volume the PFR integrated, which
is the outer driver's answer when a `designSpec` solves it -- and never
rebuilds it from a throughput; its `designRules {}`:

```
{
    unitName    converter;
    type        pfr;
    material    SS316;                  // the SHELL's material
    designRules
    {
        pressureDesign        220.0;    // bar -- REQUIRED, refused by name if absent
        L_over_D              6.0;      // else the engine default, ANNOUNCED
        catalystBulkDensity   2500.0;   // kg/m3 -- optional; enables m_catalyst_kg
        catalystPrice         15.0;     // EUR per kg, today's money -- optional; enables the cost line
    }
}
```

Two items under `design/<unit>/`: `shell` (a straight cylinder of the bed
volume at L/D, ASME wall at `pressureDesign`, costed as a `vessel` on the
existing Turton vessel set) and `catalystCharge` (`m = V_R x catalystBulkDensity`,
costed at `catalystPrice x m` with NO price index and NO material or module
factor -- the costing table prints the shape word `declared-unit-price` and
the price beside it; its C_TM is 1.18 x C_BM, the contingency and fee the
FCI applies to every item).  Absent the density the charge
publishes no mass and its basis says `mass not derivable`; absent the price
the charge is REFUSED BY NAME at costing time and the total reads `TOTALS
(EUR) -- INCOMPLETE` naming it.  The basis reads *catalyst volume V_R read
from the unit* and nothing more: the sizing pass cannot see the outer driver,
so whether the volume was solved or typed is said in the case, not by the
sizer.  There is no Turton set for a catalyst bed and none is invented; a
density or a price you cannot source is declared as an assumption in a
comment, in those words.  Worked case:
`tutorials/steady/reactors/ammoniaReactor04_kineticSizing`.

**A PRESSURE-RELIEF VALVE IS ONE MORE ITEM OF THE UNIT IT PROTECTS
(2026-10-11, DEV.md 4c C62).**  `type reliefValve` sizes a relief valve on the
DECLARED credible scenarios of an item already sized above it:

```
{
    unitName    LetdownHP;              // the PROTECTED unit
    type        reliefValve;
    material    SS304;                  // the valve body
    designRules
    {
        // protects  shell;             // only where the unit realises several items (a column, a `pfr` bed)
        scenarios
        (
            { scenario blockedOutlet;  outlet LetdownGas; }      // `outlet` only if the unit has several
            { scenario blockedOutlet;  outlet LetdownLiquid; }
            { scenario fire;  environmentFactor 1.0;  drainage adequate; }   // both REQUIRED
            // { scenario coolingFailure; }                      // a COLUMN: no key, everything is read
            // { scenario controlValveFailure;  valve <a unit of type valve that feeds it>;  Cv 0.25;  xT 0.70; }   // a liquid: FL, not xT
            // on ONE SIDE of an exchanger (`side tube;` or `side shell;` beside `scenarios`):
            // { scenario tubeRupture;  highPressureStream <the other side's inlet>;  dischargeCoefficient 0.61; }
            // { scenario thermalExpansion;  blockedStream <this side's inlet>; }
        );
        // notCredible ( { scenario fire;  reason "..."; } );        // a cause ruled out; the reason is REQUIRED
        // KdVapour 0.975; KdLiquid 0.65; Kb 1; Kc 1; Kw 1; Kv 1;   else each ANNOUNCED
        // backPressure 0.5 bar;                                    // GAUGE; else 0, announced
    }
}
```

The entry must come AFTER the protected unit's own sizing entry: the SET
PRESSURE is that item's published `pressureDesign` (gauge -- the MAWP, one
valve set at it), read and never typed.  A set pressure BELOW the pressure of
one of the unit's OUTLETS is refused (the valve would be open in normal
operation; an inlet above it is a let-down and is not compared).  `blockedOutlet` relieves the named
outlet's own flow and composition at P1 = MAWP x 1.10 (or + 3 psi) + 1 atm --
a vapour by the API 520 gas equation (critical or subcritical against the back
pressure), at the LARGER of its run temperature and its dew point at P1 (a
flash drum's vapour would be a liquid at P1 at the run's temperature); a
liquid by the liquid equation.  A liquid whose bubble pressure (published,
`_P_bubble`) is above the back pressure FLASHES in the valve: the area is kept
and marked `liquid equation on a flashing liquid: a lower bound` on the row,
in the sheet's `caveat` and in the basis.  A two-phase stream is refused.  `fire` reads the wetted area from the protected
vessel's own D and H and the liquid level from its declared `inventory {}`
(the held liquid's `fraction` and `stream`), a drum that publishes
`horizontal 1` wetted as it lies and any other item standing (said), Q = C F A^0.82 (API 521), P1 =
MAWP x 1.21 + 1 atm, the liquid's bubble point at P1 on the case's package,
and the latent heat of the incipient vapour (the package's vapour less liquid
where its vapour carries a departure, else the record's Watson correlation,
named on the run); a liquid at or above its main
component's critical point at P1 is refused.  Z and k = Cp_ig/(Cp_ig - R)
come from the case's package.  `coolingFailure` is a column's: W = |Q_condenser_kW| M /
lambda, the distillate's composition at its DEW point at P1, an UPPER BOUND
(the note says so); beside it, as facts and never as credits, the overhead of
the run (`cooling_W_overhead`), what the reboiler's duty boils at P1 and the
bottoms' boiling point against the utility (`cooling_W_reboiler`,
`cooling_T_bottoms`, `cooling_T_utility`), and each feed's vapour fraction and
bubble point at P1.  A partial condenser, a decanter and a unit with no
condenser duty are refused.  AN EXCHANGER HAS TWO
SIDES: its `shellTubeHX` entry declares `pressureDesignTube` and
`pressureDesignShell` (both or neither; the larger EQUALS `pressureDesign`,
the one it is rated and costed on), each valve says `side tube|shell;`
(REQUIRED then, refused on any other item) and is set at that side's own; the
item is `psv_tube` or `psv_shell`, and only that side's inlet and outlet are
its own.  Which stream runs in the tubes is the unit's fact
(`heatExchanger` with `model geometry;` publishes `tubeSideInput` and
`tubeID`).  `tubeRupture`: two ends of one tube, A_o = 2 (pi/4) d_i^2, the area
equations solved for the flow, from the OTHER side's accumulated design
pressure (`rupture_P_high`) to this side's P1; `rupture_W_run` is the smaller
load from the pressure of the run; `dischargeCoefficient` is REQUIRED (no
default).  Below this side's set pressure the row is `notCause`, between it and
P1 `opens`: neither has an area.  On a unit whose exchangers are served by a
utility (a column) the word takes no key and only compares the utility's
pressure (`notCause` or `notSized`).  `thermalExpansion`: q = beta Phi/(rho cp),
Phi the unit's own `Q_kW`, beta and cp the slopes of the package's liquid
density and enthalpy; a stream that loses heat or carries vapour is refused.
`controlValveFailure`: the
valve wide open from its run pressure to P1 (Control Valve Handbook equations),
less the run's own flow through it (`valve_<unit>_W_open`, `_W_normal`, `_W`);
`Cv` and `xT` (gas) or `FL` (liquid) are REQUIRED; a Cv that cannot pass the
run's flow is refused; a mixture's critical pressure is the mole-fraction mean,
said on the row; a liquid that flashes is a lower bound.
A key a cause does not read is refused.
EVERY CAUSE OF THE FAMILY GETS A ROW in the
table of the log, in the sheet's `relief {}` and in
`reports/equipment/reliefScenarios.csv`: `GOVERNS` or `sized` (with `lower` or
`upper` bound beside it), `notCredible` with the case's reason (`outlet <s>;`
narrows it to one line of a blockedOutlet), `NOT DECLARED` with the facts of
the run that bear on it (an inlet above the design pressure), or `does not
apply` when the load equation cannot be written (no condenser duty, no
exchanger, no reaction in the run).  A cause both declared and ruled out is
refused; an undeclared one is no advisory.  Governing = the largest area, published as
the REQUIRED effective area; NO API 526 orifice letter is selected (its
area table is a no-grant standard's, not reproduced -- `check_source_licence`
refuses it).  Named and refused:
`gasBlowby`, `refluxFailure`, `runawayReaction`.  NOT COSTED: the costing table lists the valve as NOT
COSTED and the capital total does not move.  Sheet: `design/<unit>/psv`,
or `design/<unit>/psv_<tag>` when the entry names its item with `protects
<tag>;` (one valve per protected item: a column may carry one on its shell and
one on its drum),
with a `relief {}` block naming each scenario's stream, phase and regime and
the governing one.  Worked cases: `tutorials/plant/ammoniaPEQ03_basicDesign`
and, for the column, `tutorials/steady/distillation/column17b_relief_scenarios`,
for the two sides of an exchanger `tutorials/steady/heat/heatExchanger06b_relief_scenarios`,
for a regulator that fails open `tutorials/steady/hydraulics/letdown02_regulator_fails_open`.
Equations: Theory Guide `sec:relief-valve-sizing`.
A valve may also protect a SECTOR's own item (`unitName CONVERTER;`, below):
its `blockedOutlet` streams are the sector's outlets, read from the topology.

**A MACHINE FITS THE BATCH -- `type ratedMachine` (DEV.md 4c C195).**  The
blenders, roller compactor, mill, screen, tablet press, coating pan and
packaging line of a tablet plant are `mixer`/`splitter` units that carry mass
only.  A `ratedMachine` entry checks one of them against a vendor rating the
CASE declares and the batch plan's lot (so `batchPlan` goes above `sizing`):

```
{ unitName tabletPress;  type ratedMachine;  material SS316;
  designRules
  {
      kind  tabletPress;     // batchVolume | massRate | tabletPress | packagingLine
      rating
      {
          stations 45;  turretSpeed 60;  compressionsPerRevolution 1;   // turretSpeed in rpm (a plain number)
          itemMass 0.7 g;                                               // the pressed tablet
          source "...";  reason "...";                                  // REQUIRED
      }
      // installed { count 2; source "..."; reason "..."; }   // a declared second unit; else the plan's own
      // shift { length 8 h; source "..."; reason "..."; }     // announce a lot that spans shifts
      // announceAbove 0.85;                                    // else the stated 0.85, announced
  } }
```

`batchVolume` takes `nominalVolume` (m3) and `maxFill` and compares the lot's
working volume (the stage's mass per lot over its bulk density); `massRate`
takes `capacity` (kg/h) and compares the mass the unit's inlets carry per lot
over the stage's operating time; `packagingLine` takes `packsPerMinute`,
`itemsPerPack` and `itemMass`.  Utilisation = load / (machines x rating); above
1 the entry REFUSES, naming the machines that would carry the lot; above 0.85
it announces.  Not costed (the case's `costing { quotes }` carries the money
and is NOT blocked by the item) and not placed on the plot plan (its room is).
No rating is ever defaulted.  Worked cases:
`tutorials/batch/plant/apalutamide01_tablets`, `donepezil01_tablets`.

A `tabletPress` takes three OPTIONAL blocks beside `rating` (DEV.md 4c C270),
each with its `source` and `reason`:

```
dwell         { punchFlat 8 mm;  pitchCircle 0.30 m;  minimumDwellTime 10 ms;  source "...";  reason "..."; }
effectiveness { availability 0.90;  performance 0.95;  quality 1.0;  source "...";  reason "..."; }
compaction
{
    material "...";                          // ONE fitted material: no mixture rule
    heckel      { K 0.00906 1/MPa;  A 0.6576;  Pmin 30 MPa;  Pmax 170 MPa;  basis inDie;  source "...";  reason "..."; }
    ryshkewitch { sigma0 34.17 MPa;  kb 7.173;  basis outOfDie;  source "...";  reason "..."; }
    targetTensileStrength 2 MPa;  punchTipArea 99.93 mm2;  maxCompressionForce 80 kN;
    trueDensity 1.6374 g/cm3;               // optional: the flat-faced tablet's thickness
    source "...";  reason "...";
}
```

`dwell`: the dwell at the catalogue speed `L / (pi D n)`, the speed that
gives the minimum `L / (pi D t_min)`, and its capacity; the utilisation uses
the LOWER capacity and a binding limit is announced.  `effectiveness`:
OEE = A x P x Q scales the capacity; a quality below 1 on a press whose
flowsheet already splits off rejects is announced as counted twice.
`compaction`: the porosity `ln(sigma0/sigma_t)/kb`, the pressure `(ln(1/(1 -
D)) - A)/K` (`K` or `Py = 1/K`, exactly one), the force `P x A_tip` against
the maximum; refused at or above `sigma0`, announced outside the Heckel
window, across `inDie`/`outOfDie`, and above `announceAbove` of the maximum.
Absent, the run says the press was NOT checked for dwell time or compaction
force.  Worked case: `tutorials/batch/plant/tabletPress01_dwell_and_force`.

**THE CLEAN UTILITIES -- the `cleanUtilities` pass (DEV.md 4c C195).**  Declared
BEFORE `costing` (so its supply air can be priced; it was AFTER `economics` until
DEV.md 4c C210), it runs after the layout and reads the building the layout
checked (`result.building`): `hvac { air {}; changesPerHour ( { grade; perHour;
source; reason; } ); fan {}; outdoor {}; supply {}; unserved { rooms (...); } }`
and `purifiedWater { fluid {}; uses ( { name; stream | volumePerLot; stage;
drawTime; when start|end; } ); generator { margin; }; storage { holdTime; } }`.
Every number is the case's, with a `source` and a `reason`; no air-change table
is shipped.  HVAC is SENSIBLE only (no humidity, no latent load, no room heat
gain), said on every run.  Items: `hvac/grade<G>`, `hvac/total`,
`purifiedWater/generator`, `purifiedWater/storage` (the plan's `cleaning`, when
declared, is drawn in the same ledger: the lot demand carries the lot cleans, the
year the changeover cleans, the Gantt peak both -- no `uses` lump beside it).  The generator, the tank
and `hvac/total` are not costed; each `hvac/grade<G>` is PRICED by the case's
declared cost per m3/h of its supply air, a `costing { quotes }` entry
`{ hvacGrade <G>; valuePerSupplyAir <price>; currency; year; basis; kind;
source; reason; }` (C210) -- absent, the grade refuses by name and the capital
total reads INCOMPLETE.  The grades' capital is published as `kpis.hvac`.

**ONE PRESSURE SHELL AROUND A SECTOR'S EQUIPMENT -- `type converterShell`
(DEV.md 4c C69).**  A multibed converter is one pressure vessel holding its
beds and interbed exchangers, while the flowsheet still computes each as its
own block.  Group the blocks as ONE SECTOR (the case's sector mechanism) and
size the shell with one entry that names the sector, AFTER every member's own
entry:

```
{ unitName CONVERTER;  type converterShell;  material SS316;
  designRules { pressureDesign 167;     // bar g, REQUIRED
                // H <length>;   optional, never below the stack; NO D (see below)
              } }
{ unitName CONVERTER;  type reliefValve;  material SS316;     // ONE valve on ONE shell
  designRules { scenarios ( { scenario blockedOutlet; } ); } }
```

The members are the sector's units, read from the topology (never listed
again); each must already be sized and publish a geometry -- a vessel shell's
`D`/`H` or an exchanger DESIGN's `shellID`/`tubeLength` -- or it is refused by
name.  **ONE diameter, the shell's:** every bed is a `pfr` of declared
`diameter`, all reading one plant variable (`diameter $D_converter;` in each
bed folder, `D_converter <m>;` in the plant's `variables {}`); a bed at its own
`L_over_D`, two diameters, a `D` in these designRules (a second home) and an
exchanger wider than the converter are refused.  The diameter lives in the
flowsheet because the beds need it DURING the solve (each bed's Ergun drop
moves the pressure the gas reacts at, and the stream table carries it); choose
it there -- the witness's DesignSpec solves it as the smallest at which every
bed's Ergun drop is within its `allowable`, with a `largestOf` target over the
beds' `dP_over_allowable` (`docs/ai/outer-drivers.md`), so no bed is named in
advance as the binding one.  The shell then BRACKETS that smallest diameter on
the solved beds (each bed's drop scaled from its own, viscous ~ D^-4 and
inertial ~ D^-6 by its published `ergunInertialShare_bed`, the axial state held
fixed -- exact at the solved D), on [0.1, 10] m, names the binding bed and
says whether the converter's diameter sits at it, above it (a narrower one
would do) or below it (a bed exceeds its allowable, a warning); no root in the
bracket is refused by name.  It publishes `D_smallestAdmissible`.  The shell stacks the members axially (H the sum; no head space,
annulus or plenum), its wall is ASME thin-wall at its own `pressureDesign`
(not below a member's, refused), priced on the Turton vessel set.  The members' own vessel shells become internal baskets: NOT
costed, each naming the shell.  A member exchanger keeps its Turton exchanger
cost (no bundle-only correlation exists, so its shell share counts twice --
said on the basis).  Sheets: `design/<SECTOR>/shell`, `design/<SECTOR>/psv`.

**A VESSEL SIZED BY SPACE VELOCITY DECLARES WHICH GAS VOLUME (2026-10-05).**
`type vessel` builds its volume from ONE of `volume` (m3, author-set),
`residenceTime` (s, on the ACTUAL gas flow at the unit's T and P) or
`spaceVelocity` (1/h) -- and a `spaceVelocity` REQUIRES its basis beside it:

```
designRules
{
    spaceVelocity       20000;      // 1/h: Nm3 of gas per m3 of catalyst per hour
    spaceVelocityBasis  normal;     // or `actual` -- REQUIRED, no default
    flowKey             N_in_mol_s; // GHSV is quoted on the INLET gas
    pressureDesign      220.0;      // bar
}
```

`normal` is gas at 273.15 K and 101325 Pa as an ideal gas (the basis published
GHSVs use); `actual` is gas at the unit's own T and P.  At 700 K and 200 bar
the two differ by 77x, so the engine does not guess: a missing basis is
refused by name with that ratio quoted, and any other word (`standard`
included -- it means 15, 20 or 25 degC depending on the source) is refused
naming the two accepted.  The run prints the conversion beside the volume.
Worked case: `tutorials/steady/reactors/ammoniaReactor03_equilibriumApproach`.

**A SEPARATOR DRUM IS SIZED IN DETAIL BY `drum { ... }` (2026-11-18, DEV.md 4c C318).**
`type vessel` with `designRules { drum { ... } }` replaces the three volume bases (declaring both is
refused): the volume is a RESULT of the allowable vapour velocity, the liquid levels and the orientation,
and the item is still one vessel (D, H, V_R) walled, weighed and costed as before.  Theory Guide
`sec:drum-sizing`; sources read at the page: Wankat section 2.8, Towler & Sinnott section 10.9 and section 5,
Kunii & Levenspiel eq. 34 (Haider-Levenspiel droplet).

```
{ unitName Separator;  type vessel;  material SS304;
  designRules
  {
      pressureDesign 166;
      drum
      {
          method         towler;        // REQUIRED: towler | wankat (the procedure)
          demister       yes;           // REQUIRED: yes | no (Towler: x0.15 without a pad)
          vapourStream   UnreactedGas;  // REQUIRED: the two outlets whose densities and flows size it
          liquidStream   RawLiquid;
          holdupTime     600;           // REQUIRED s: NLL - LLL;  Towler: 10 minutes typical
          surgeTime      120;           // REQUIRED s: HLL - NLL
          lowLevel       0.3;           // REQUIRED m: LLL above the bottom tangent line
          nozzleVelocity { feed 15; vapour 20; liquid 1.5; }   // REQUIRED m/s (Towler s.5: liquid 1-3, vapour 15-30)
          orientation    auto;          // auto | vertical | horizontal (auto: vertical unless H/D > 5)
          diameterStep   0.1524;        // m, round D up (optional)
          dropDiameter   150e-6;        // m, design droplet for the Haider-Levenspiel check (optional)
          K              0.07;          // m/s, overrides the method's K (optional)
          feedRhoV2Max   6000;          // Pa, a limit to check the feed's rho v^2 against (optional; none built in)
      }
  } }
```

The run prints a `[drum]` block (densities, K, u_t, the droplet check, D and H or L, L/D against the 3-5
window, the three levels, the nozzles) and the sheet carries `K_SB`, `u_allowable`, `u_vapour`,
`u_drop_terminal`, `LLL/NLL/HLL`, `Q_vapour/Q_liquid`, `d_nozzle_*`, `rhov2_feed`, `horizontal`.  The plot plan
must stand the item the way it was sized: `layoutDict` `orientation alongX;` (or `alongY`) for a horizontal
drum, `vertical` for a vertical one, or the layout refuses by name.  The gas viscosity of the droplet check
comes from `transport { vapour { viscosity { model Chung; } } }`; without it the check is skipped and says
so.  Worked cases: `tutorials/steady/flash/flash22_drum_sizing_benzene_toluene` (hand calculation in its
README), `tutorials/plant/ammoniaPEQ_baseCase` (three drums).

**A SHELL-AND-TUBE EXCHANGER CAN BE DESIGNED, NOT ONLY ESTIMATED (2026-10-07).**
`type shellTubeHX` has four routes, chosen by what `designRules` declares:
`U` + `LMTD` (A = Q/(U LMTD), both typed); `U` + `utility <name>` (the LMTD
computed from the unit's own temperatures and the utility record); nothing (a
rated `heatExchanger`'s own area passed through); and a `design {}` block --
a Kern thermal and hydraulic DESIGN, in which U is a RESULT (declaring `U` or
`LMTD` beside it is refused):

```
designRules
{
    utility        coolingWater;     // one-stream unit: the utility on the other side
    pressureDesign 34;               // bar
    design
    {
        method         Kern;                       // the only accepted word
        processSide    tube;                       // tube | shell (one-stream units)
        // tubeStream  <inlet>;                    // INSTEAD, on a two-stream heatExchanger
        tubeOD 25.4 mm;  tubeID 19.86 mm;  tubeLength 6.096 m;
        tubePitch 31.75 mm;  tubePattern square;   // or triangular
        tubePasses     2;                          // 1, 2, 4, 6 or 8
        shellsInSeries 1;                          // optional; > 1 only with 1 tube pass
        baffleSpacingRatio 1.0;                    // baffle spacing / shell ID
        tubeSide  { model Gnielinski; }            // REQUIRED: no default correlation
        shellSide { model Kern; }
        fouling { tubeSide 0.0002 m2.K/W;  shellSide 0.00035 m2.K/W; }   // REQUIRED; 0 = clean, said
        // utilitySideFilm 2500 W/m2/K;            // REQUIRED for a boiling utility, or one condensing INSIDE the tubes;
        //                                         // a utility condensing OUTSIDE the tubes is computed (Nusselt)
    }
}
```

The run finds the smallest number of tubes with U F LMTD (n_shells pi d_o L N)
>= |Q| and writes N, the shell ID (Sinnott bundle + 12 mm), the baffles, both
films, the five resistances whose sum is 1/U, U clean and dirty, F (one 1-2
shell, Bowman-Mueller-Nagle; 1 for one pass or an isothermal utility), the
area required and installed, the utility flow (|Q| over the record's
`dutyPerKg`) and both Kern pressure drops; the INSTALLED area is costed.  The
process side is priced by the case's own package at the mean of its terminal
temperatures -- so that package must declare gas or liquid `transport {}`
models -- and a sensible utility by the `thermophysicalSystem {}` its own
record in `data/standards/utilities/` declares (`coolingWater` carries IF97
water; a SEALED case then needs `water.dat`, which `bin/choupo-import` adds).
A process side that partly CONDENSES is designed on the gas film of the vapour
that leaves (the condensate film is not credited: the area is on the safe
side) and says so; one that boils, or condenses totally, is refused by name.
Every correlation used outside its window is announced.  On a two-stream
`heatExchanger` the unit's own declared area and U are published beside the
design as `A_rated` / `U_rated` and move nothing.  Worked case:
`tutorials/plant/ammoniaPEQ_baseCase` (all six exchangers).

**A STORAGE TANK IS ATTACHED TO A BOUNDARY STREAM (2026-10-07).**  A raw
material or a product tank is equipment the plant buys, and no flowsheet unit
is one, so it is declared in `sizing {}` beside `units`, naming the stream it
stores:

```
storage
(
    { name          NH3Storage;
      stream        ProductNH3;     // a LIQUID stream; a gas is refused by name
      material      SS304;
      storageTime   21 day;         // the unit is REQUIRED: a bare 21 is 21 SECONDS
      fillFraction  0.90;           // working level / tank volume
      maxTankVolume 30000;          // m3 per tank; more volume -> more tanks
    }
);
```

`V = storageTime x mdot / (rho_liquid x fillFraction)`, split into equal tanks
of at most `maxTankVolume`, one item and one sheet each
(`design/NH3Storage/tank1`, `tank2`, ...).  `mdot` is the stream's own mass
flow and `rho` its liquid density at the state it carries, on the case's own
package, announced on the run.  Every key is required -- a default storage
time is a design basis nobody chose.  Each tank is costed on the CAPCOST 2017
**atmospheric API fixed-roof** row (90 to 30 000 m3, no material or pressure
factor); a liquid stored below 0 degC is a REFRIGERATED tank that costs more,
and the run says LOWER BOUND on every such tank.  A stream above 1.5 bar
(pressurised storage) is refused, naming `liquefiedGasStorage` below.  This is a postDict ITEM, not the
`storageTank` UNIT (`docs/ai/unit-ops.md`): the unit is a buffer inside the
flowsheet that reports a holdup and has no sizer of its own; the item is the
tank the plant buys.  Worked case: `tutorials/plant/ammoniaPEQ_baseCase`.

**A TANK A `storageTank` UNIT HOLDS IS LINKED, AND ITS HOLD TIME HAS ONE HOME
(2026-10-18).**  When the stream is held by a flowsheet `storageTank` unit,
that unit already declares `residenceTime` and `fillFraction`, so the entry
names the unit instead of repeating them:

```
storage
(
    { unit          methanolTank;   // the flowsheet storageTank unit
      material      SS316;
      maxTankVolume 30000;
    }
);
```

The tank is sized on the unit's published `residenceTime_s` and
`fillFraction` KPIs and on the unit's own inlet stream, and its items are the
unit's (`design/methanolTank/tank1`, which is how the plot plan pipes the
unit's streams to the tank).  `storageTime`, `fillFraction`, `stream` or
`name` declared beside `unit` each REFUSE by name, naming the line to delete;
so does an entry WITHOUT `unit` whose `name` is a storageTank unit's (the
implicit link a name match would make).  An entry with no `unit` -- a store no
flowsheet unit holds, like `NH3Storage` above -- declares its own keys exactly
as before.  Worked case: `tutorials/plant/aceticAcid02_plant`.

**A GAS IS STORED IN PRESSURE VESSELS (2026-10-18, DEV.md 4c C89).**  The tank
above refuses a gas; a gas buffer -- the hydrogen a green-ammonia plant keeps
against an intermittent electrolyser -- is its own list in `sizing {}`:

```
gasStorage
(
    { name            H2Buffer;
      stream          H2Feed;       // a VAPOUR stream; a liquid is refused by name
      material        carbonSteel;  // a construction-material record
      autonomy        2 h;          // REQUIRED, with its unit
      reason          "why that many hours";
      maxPressure     100 bar;      // ABSOLUTE: full, and the design pressure
      minPressure     32 bar;       // ABSOLUTE: what downstream needs
      temperature     313.15 K;
      maxVesselVolume 400;          // m3 per vessel; more volume -> more vessels
      L_over_D 3;  corrosionAllow 0.003;  jointEfficiency 1.0;  // optional, announced if absent
      steelPrice      8;            // EUR per kg of SHELL steel, INSTALLED -- required to cost
      steelPriceReason "why that price";
    }
);
```

`V_total = autonomy x mdot / (rho(maxPressure, T) - rho(minPressure, T))` --
only the gas between a full and an emptied vessel is given back -- with both
densities from the case's OWN package (vapour route: its equation of state;
an ideal-gas case gets an ideal-gas buffer and the run says so; a density that
is not finite refuses, never an ideal-gas fallback).  Split into equal STANDING
vessels of at most `maxVesselVolume` (`design/H2Buffer/vessel1`, ...), each
wall by the ASME thin-wall rule at `maxPressure` read as GAUGE, rated against
the material record, and COSTED BY ITS STEEL MASS: its published `weight` (the
cylindrical shell only, rho pi D H t -- no heads, nozzles or supports) x the
declared `steelPrice`, with NO index and NO module factor -- so the price must
be an INSTALLED price per kg of shell steel, the rest folded in (the
`declared-unit-price` shape the catalyst charge uses); its C_TM is 1.18 x C_BM,
the contingency and fee the FCI applies to every item.  The Turton vessel
cost (the vertical set) is printed beside it as an announced EXTRAPOLATED
comparison -- its F_P and the wall over the radius -- and enters no total.
No `steelPrice` or no `steelPriceReason`: the vessels stay sized, their cost
refuses by name and the total reads INCOMPLETE.  Each vessel's inventory is its full charge at `maxPressure`, so a store
on a priced raw material is that raw material's stock in the working capital.
Every key is required; `maxPressure <= minPressure`, a `minPressure` BELOW the
stream's own pressure (the gas could not flow back into the line it buffers)
and a unitless autonomy, pressure or temperature refuse by name.  NOT INCLUDED,
said on every run: the charging compressor from the stream's pressure to
`maxPressure` and its power, and any renewable-power profile behind the hours.
Each vessel is placed on a plot plan like any vessel, from its own D and H.
Worked case: `tutorials/plant/ammoniaPEQ_baseCase`.

A gas store a flowsheet `storageTank` unit holds is LINKED to it exactly as a
tank is (`unit T101;` in place of `name`, `stream` and `autonomy`, which then
REFUSE by name; `reason` becomes optional): the autonomy is the unit's
`residenceTime_s`, the stream its inlet.  The unit's own `vesselVolume_m3`
is printed beside the store's, because it holds the gas AT THE LINE STATE --
a volume a vessel kept at the line's pressure can give none of back.  No
shipped case declares one: `ammonia02_full_plant` did (T101, half an hour of
25 bar syngas on a 100 -> 27 bar swing, about 14 MEUR of steel) until Vitor
ruled that the syngas arrives by pipeline (DEV.md 4c C93); the link is held by
`check_design_sheet` arm (w) on a probe.

**A PRESSURISED LIQUID IS STORED IN PRESSURE VESSELS (2026-10-18, DEV.md 4c
C92).**  A liquid that must stay above its bubble pressure -- liquid ammonia,
LPG -- is neither an atmospheric tank nor a gas store:

```
liquefiedGasStorage
(
    { unit            T201;         // or: name; stream; storageTime <n> day; fillFraction;
      material        carbonSteel;
      designPressure  22 bar;       // ABSOLUTE; refused below the liquid's bubble pressure
      temperature     250 K;        // the storage temperature
      reason          "why that pressure and temperature";
      maxVesselVolume 700;          // m3 per vessel
      L_over_D 6;  corrosionAllow 0.003;  jointEfficiency 1.0;  // optional, announced if absent
      steelPrice      8;            // EUR per kg of SHELL steel, INSTALLED -- required to cost
      steelPriceReason "why that price";
    }
);
```

`V_total = storageTime x mdot / (rho_liquid(T) x fillFraction)` (linked: the
unit's hold time, fill fraction and inlet), split into the same vessel bank
as the gas store: equal vessels, the wall at `designPressure` as GAUGE, rated
against the material, COSTED BY THE STEEL MASS with the Turton comparison
printed beside it.  The run computes the liquid's BUBBLE PRESSURE at `T` on
the case's own K-values -- every dissolved component counted -- and prints the
main component's own vapour pressure beside it; a `designPressure` below the
bubble pressure REFUSES (the liquid would boil in the vessel).  A storage
temperature other than the stream's is priced at the declared one and the gap
ANNOUNCED (nothing in the flowsheet warms or cools it).  NOT INCLUDED, said on
every run: boil-off, vapour return and relief.  The inventory is the liquid at
its working level.  The plot plan decides the orientation: a bullet lies
(`orientation alongX;` or `alongY;`), its length the published `H`.  Worked
case: `tutorials/plant/ammonia02_full_plant` (T201, two days of let-down
liquid at 250 K, whose bubble pressure is the let-down drum's 20 bar because
of the dissolved H2, N2 and Ar -- ammonia alone would boil at 1.7 bar).

**WHAT AN ITEM HOLDS (2026-10-07).**  A `units ( ... )` entry may declare, beside
its `designRules {}`, the material it holds while the plant runs -- the
in-process inventory a working capital is built from:

```
inventory
{
    held
    (
        { stream RawLiquid;     fraction 0.25; }   // the liquid level
        { stream UnreactedGas;  fraction 0.75; }   // the vapour space
    );
    // volume 2.5;   // m3 -- ONLY for an item whose sizer publishes no V_R
}
```

Per held phase `m = V x fraction x rho x w`: V the item's own `V_R`, rho and w
the density and mass fractions of the NAMED stream at the state it carries
(the phase is READ off that stream's vapour fraction; a two-phase stream is
refused -- name a drum's vapour and liquid outlets, each one phase).  Fractions
may sum to less than 1 (the rest is internals, catalyst or empty space, said);
above 1, a declared `volume` beside a sized `V_R`, or a sizer with no volume and
no declared one, each refuse the INVENTORY by name and keep the item's size.  A
storage tank holds its own working level automatically.  An item with no block
is listed as NOT DECLARED -- never as zero.  Published on the design sheet
(`inventory {}`), in `reports/inventory/inventory.csv`, and in the result JSON
(`equipment[].inventory`, pinned by the golden `equipment` kind as
`inventory.<key>`).

**THE WORKING CAPITAL MAY BE BUILT UP INSTEAD OF A FRACTION (2026-10-07).**  In
the postDict's `economics {}` block, `workingCapital 0.15;` (or no key) keeps
the fraction of FCI.  Declared as a BLOCK it builds the working capital from
what the plant holds and owes:

```
workingCapital
{
    rawMaterialStock   0 day;   // days of purchases in stock (raw materials with no tank)
    receivables       30 day;   // days of sales customers owe
    payables          30 day;   // days of raw-material purchases owed
    minimumCash       15 day;   // days of COM_d kept as cash
}
```

Every key is required and needs its unit (a bare number is seconds).  GROSS
(current assets, *capital circulante*) = raw-material stock + process inventory
(the items' held inventories) + product stock (storage items on a priced product
stream) + receivables + minimum cash; NET (*fundo de maneio*) = gross - payables,
and the NET is the cash flow's WC (year 0 out, last year back).  Everything held
is valued at COST: a component a priced raw material brings in at that price, any
other at COM_d per kg of product -- never at the sales price.  Published as
`kpis.economics.WC_*` (pinned by the `kpi` kind), the `economics.workingCapital`
object, and `reports/economics/workingCapital.csv`, with 0.15 x FCI printed
beside it for comparison.  Worked case: `tutorials/plant/ammoniaPEQ_baseCase`.

**THE COST PER KG OF PRODUCT (C1000 E1).**  Every economics run whose priced
products carry mass prints, under COM_d, and publishes in `kpis.economics`:
`annualProductMass` (kg/yr, every priced product, on the hours on stream),
`productionCostPerKg` = COM_d / that mass, `variableCostPerKg` = 1.23 x (C_RM +
C_UT + C_WT) / that mass (the group a ramp-up scales) and
`directVariableCostPerKg` = the same bills without the 1.23.  No key asks for
them.  With two products the kilogram is a mean one.  Theory Guide
`par:cost-per-kg`.

**THE START-UP YEARS: CONSTRUCTION, RAMP-UP, START-UP COST (2026-10-11).**  Four
opt-in keys in the same `economics {}` block; a case declaring none of them (and
`constructionPeriod 1;` or no such key) keeps the one-year timeline, FCI and WC
at year 0 and full production from year 1:

```
constructionPeriod  3;                  // whole years
capitalSchedule     ( 0.3 0.5 0.2 );    // FCI share spent at the END of each
                                        // construction year; must sum to 1
rampUp              ( 0.6 0.85 );       // production fraction of the first
                                        // operating years; 1 thereafter
startupCostFraction 0.10;               // start-up cost x FCI, operating year 1
```

Year 0 is the END of construction (start-up): construction year k of N spends
its fraction at t = k - N <= 0 (compounded to start-up by 1/(1+i)^t), the WC is
invested at t = 0, operation runs years 1..`projectLife` -- the placement of
CAPCOST 2017, the costing program of Turton et al.; the run also prints the NPV
at the START of construction (its year 0).  `constructionPeriod` above 1 with
no `capitalSchedule` REFUSES (a split nobody chose moves the NPV).  The ramp-up
scales the revenue and the variable group of COM_d, 1.23 (C_RM + C_UT + C_WT);
0.180 FCI and 2.73 C_OL stay.  The WC is invested in full at t = 0 and does
NOT follow the ramp-up (announced).  The start-up cost is an expense of year 1,
deducted from its taxable income, not depreciated.  The year-by-year table is
printed in the run and written to `reports/economics/cashFlow.csv` (two more
columns, `productionFraction` and `startupCost_<cur>`, only when any key is
declared).  Worked case: `tutorials/steady/economics/economics03_startup_years`
(its postDict checks the cash flow by hand).

**A PRICE THAT FOLLOWS ANOTHER (C1000 E3).**  In `constant/economics` the
`price` of a product or raw material is a number (EUR/kg) or a formula on
another stream's price, the usual form of a supply contract:

```
{ stream ammonia;  price { base 0.10; coefficient 0.70; stream naturalGas; }  costYear 2024; provenance { ... } }
```

price = base + coefficient x the price of `stream` (that stream is priced in the
same file, by a plain number: no chains).  Three keys, all required.  The run
prints "`ammonia FOLLOWS naturalGas: ...`".  A sensitivity on
`price.naturalGas` moves BOTH; one on `price.ammonia` sets that price and
leaves the formula aside; a break-even price holds every other price still, a
following one included.  Refused by name: a stream that follows itself, nothing
priced, or another formula; a formula that gives a negative price.  Theory Guide
`par:price-follows`.

**THE ECONOMIC SENSITIVITY: ONE INPUT AT A TIME (2026-10-12).**  An opt-in
`sensitivity {}` block in the same `economics {}` block prices the plant again
with each declared input moved ALONE to two ends -- a tornado -- on the same
converged run (no re-solve: every input enters after the flowsheet) and through
the same cash-flow arithmetic as the base appraisal.  Absent, nothing is
computed, printed or published.

```
sensitivity
{
    FCI                 { relative accuracyBand; }      // the declared band's -30/+50 %
    price.ProductNH3    { relative ( -0.20 0.20 ); }    // fractions of the base EUR/kg
    utility.electricity { relative ( -0.20 0.20 ); }    // a factor on that utility's bill
    utility.steamLP     { absolute ( 6 24 ); }          // or its price, in the catalogue's EUR/GJ
    discountRate        { absolute ( 0.08 0.12 ); }     // values of the input
    streamFactor        { absolute ( 0.85 0.95 ); }
}
```

Each entry says EXPLICITLY whether its two numbers are `relative` (fractions of
the base value) or `absolute` (values of the input), low end first.  Inputs:
`FCI` (relative only; `relative accuracyBand;` reads the block's own
`accuracyBand`, so the capital band reaches the NPV -- it moves WC, the 0.180
FCI of COM_d, depreciation, salvage and start-up cost with it), `price.<stream>`
(a stream `constant/economics` prices), `utility.<name>` (a
utility a duty of this run is allocated to -- a steam CREDIT scales too;
`absolute` ends are its PRICE in EUR/GJ, the unit of the catalogue's `cost`:
0.10 EUR/kWh of electricity is 27.78 EUR/GJ; refused where the record has no
positive cost),
`labourRate`, `discountRate`, `taxRate`, `streamFactor`.  An unknown input, a
price the case does not declare, a utility with no bill, a bare list, both or
neither form, or an end outside what the input can be (a stream factor above 1)
each REFUSE by name.  (Each price of `constant/economics` also prints with its origin and kind: see pitfalls.md, "A price with no origin".)  Published: a console table sorted by NPV swing, headed by
the statement that a sensitivity is NOT an uncertainty analysis (no probability,
no correlation between inputs); `kpis.economics.sens_<input>_NPV_low/_high`,
`_IRR_low/_high`, `_payback_low/_high`, `_value_low/_high` (the input's value
at each end; the input's `.` written `_`; NaN where there is no IRR or
payback); `reports/economics/sensitivity.csv`; and the result's
`economics.sensitivity` block, which the GUI draws as a tornado in Reports.  Worked
cases: `tutorials/plant/ammoniaPEQ02_feasibility150bar` and `...50bar`.  An
outer `sweep` still varies only FLOWSHEET paths -- this block is how a price, a
rate or the capital is varied.

**THE LAND (2026-10-17, DEV.md 4c C82).**  An opt-in `land {}` block in the same
`economics {}` block prices the plot as land; absent, nothing changes.

```
land
{
    price   50;          // currency per m2 (the costing's), bare or [0 -2 0 0 0]
    source  "...";       // where the price comes from
    reason  "...";       // why it is this plant's
    // area 25000 m2;    // ONLY where the case has no system/layoutDict
}
```

The AREA has one home: where the case declares a plot plan it is the plot area
the layout PUBLISHES (`plot { margin; }` included, see `system/layoutDict`
below), and an `area` beside it REFUSES; with no layout, `area` must be
declared; with neither, the land REFUSES by name (under an outer driver the
layout is checked after the post-processing chain, so declare `area` there).
The land is NON-DEPRECIABLE capital, bought at the START of construction (t =
-constructionPeriod, one row more in the cash flow) and RECOVERED at its
purchase value, untaxed, at the end of the last operating year -- the
placement of CAPCOST 2017 ('Cash Flow Analysis' C49 and I63).  It is NOT in TCI
(still FCI + WC).  `land.price` is a sensitivity input (`relative` or
`absolute`).  Published: a console line beside the capital, a `land` column and
footer lines in `reports/economics/cashFlow.csv` (and the .ods),
`kpis.economics.land` / `landArea`, the result's `economics.land` object and a
`land` cell on each cash-flow row.  Worked cases:
`tutorials/plant/ammonia02_full_plant`, `ammoniaPEQ_baseCase` (a round
placeholder price, said so).

**DEBT FINANCING: A LOAN AND THE EQUITY VIEW (2026-10-25, DEV.md 4c C110 G4).**
An opt-in `financing {}` block in the same `economics {}` block lends part of
the capital; absent, nothing changes.  Every key but `equityDiscountRate` is
REQUIRED -- each term moves the answer, so none is defaulted:

```
financing
{
    debtFraction  0.5;           // share of the financed capital the loan lends, in (0, 1)
    basis         fixedCapital;  // fixedCapital (the FCI) | totalCapital (FCI + the WC at t = 0)
    rate          0.06;          // annual interest, a FRACTION (6 % is 0.06)
    graceYears    2;             // operating years paying interest only (0 allowed)
    termYears     8;             // repayment years AFTER the grace
    repayment     annuity;       // annuity (constant payment) | linear (constant principal)
    source        "...";         // where the terms come from
    reason        "...";         // why they are this project's
    // equityDiscountRate 0.12;  // optional; absent = the project's discountRate, ANNOUNCED
}
```

The loan DRAWS its share of each financed outlay when the capital schedule
spends it (the FCI fraction at the END of each construction year; the WC at t =
0 with `totalCapital`; the land is never financed).  Interest during
construction ("juros intercalares") is CAPITALISED -- added to the balance, no
cash moves -- so a ONE-year construction, which spends its capital at t = 0,
accrues none (said on the line).  In operation the interest on the balance is
PAID and deducted from the taxable income, the capitalised interest is
depreciated with the plant (IAS 23 / NCRF 10), grace years repay nothing, and
the last repayment clears the balance; `graceYears + termYears` above
`projectLife` REFUSES (no balloon).  **The PROJECT's NPV, IRR and paybacks are
unchanged and stay the unlevered ones: the project's merit does not depend on
how it is financed.**  Beside them the run prints the loan schedule and the
EQUITY (levered) cash flow -- the project's, plus the draws, less the interest
after tax, plus the capitalised interest's tax shield, less the principal --
with its NPV, IRR and discounted payback.  Published:
`kpis.economics.debt_drawn` / `debt_IDC` / `debt_atStartup` /
`debt_interestPaid` / `equity_invested` / `equity_NPV` / `equity_IRR` /
`equity_paybackYears`, the result's `economics.financing` object (with the
year-by-year `schedule`), `reports/economics/financing.csv` and a second sheet
of the .ods; `cashFlow.csv` stays the project's.  `financing.rate` and
`financing.debtFraction` are sensitivity inputs: they move the equity NPV only
(published as `sens_<input>_equityNPV_low/_high`), the project NPV's swing is
zero by construction.  Witness:
`tutorials/steady/economics/economics03_startup_years` (its three-year
construction carries an annuity loan and a sensitivity on the loan's two
terms, checked by hand in its postDict); the gate
`bin/curate/check_debt_financing.py` holds it and builds further probes from
a loan-free copy of it and from `economics01_esterification_dcf`.

**THE PLANT'S BOOKS (2026-11-25, DEV.md 4c C524) -- nothing to declare.**  Every
case with an `economics {}` block also gets the appraisal read as an income
statement, a balance sheet and a cash-flow statement, tied together:
`reports/economics/{incomeStatement,balanceSheet,cashFlowStatement}.csv`
(accounts down, years across), three more sheets in `cashFlow.ods`, the
`economics.books` object of the result (every account with a one-line
`help`, the identities' errors) and `kpis.books.*`
(`totalAssets_y<t>`, `totalLiabilities_y<t>`, `totalEquity_y<t>`, a negative
year as `ym<n>`; `worstRelativeError`, `closingCash`, `shareCapitalPaidIn`).
They add no input and move no NPV, IRR or payback.  Choices: no dividends
(cash accumulates), the owners pay in what construction costs beyond the loan,
tax in the year it arises, interest during construction capitalised, the last
balance sheet after the wind-up.  Held every year to 1e-9: assets = liabilities
+ equity; operations + investing + loan flows = the appraisal's cash flow;
closing cash = the balance sheet's cash; retained earnings roll forward;
EBIT = the taxable income.  A run that cannot tie says which identity and year
(an account missing from the appraisal) and the gate fails.  Gate
`bin/curate/check_plant_books.py`; record `docs/design/plant-books.md`.

**TAX ON A LOSS (2026-11-09, DEV.md 4c C269 decision (2)).**  One opt-in word
in the same `economics {}` block says what a loss year's tax is:

```
taxOnLoss  credit;    // the default (absent = this): tau x the loss is a tax
                      // CREDIT -- the loss is set against the owner's OTHER
                      // taxable profit (a group's consolidated return)
taxOnLoss  none;      // stand-alone: a loss year pays no tax and earns no
                      // credit; the loss is NOT carried forward (not modelled)
```

Absent, nothing moves: every case keeps the cash flow it had.  Whenever an
operating year's taxable income is negative the run ANNOUNCES the reading in
force into the caveat block and the result (`[assumed] economics`, a warning
under `credit` with the credit's total and its discounted value, i.e. its
share of the NPV; an info line under `none`), prints it beside the tax rate,
and publishes `kpis.economics.lossYears`, `taxCreditOnLoss` (0 under `none`)
and `taxCreditOnLoss_NPV`, plus `taxOnLoss`, `lossYears` and
`taxCreditOnLoss` in the result's `economics` object.  A case with no loss
year publishes none of these.  Under `none` the rule reaches every tax the
appraisal computes: the cash flow, the simple payback, the year-by-year table
and the equity view (the loan's interest shield is floored the same way);
the salvage gain is taxed as before.  Any other word refuses by name.  Measured
on 2026-11-09, twelve of the fifteen economics cases have a loss year and
carry the announcement (the green-ammonia plants every operating year: the
credit is 87 MEUR of `ammoniaPEQ_baseCase`'s NPV); a case's README says
which reading its NPV is.  Worked cases: the three tablet plants
(`tutorials/batch/plant/donepezil01_tablets`: 7 loss years, 2.71 MEUR of the
NPV; `donepezil02_two_strengths`: all 10; `apalutamide01_tablets`: no loss
year); the gate
`bin/curate/check_economic_extensions.py` arm (i) shows both readings on a
priced-down twin of `economics04`.

**THE PARTICULATE STEPS IN THE LABOUR (2026-10-19, DEV.md 4c C98).**  The
operator count is Turton's `N_OL = (6.29 + 31.7 P^2 + 0.23 N_np)^0.5` per
shift (x 4.5 positions), `N_np` the non-particulate processing steps and `P`
the steps that handle PARTICULATE SOLIDS (transport, size control,
particulate removal, drying a powder, tableting...).  Which steps count is
the case's judgement, so `P` is DECLARED in the same `economics {}` block:

```
particulateSteps
{
    count   6;          // a whole number, 0 or more
    source  "...";      // which steps were counted
    reason  "...";      // why it is this plant's
}
```

Absent, `P = 0` -- and where the flowsheet holds a unit whose type handles
particulate solids -- read from each unit's own declaration (it carries a size
distribution, or states `particulateSolids`: the dryers, `crystalliser`,
`pneumaticConveyor`, `cyclone`, `bagFilter`, `gasSolidSplitter`, `mill`,
`classifier`, `screen`, `hydrocyclone`, `thickener`, `cakeFilter`,
`sedimentingCentrifuge`; not the generic `mixer`/`splitter`) -- the run ANNOUNCES the undeclared zero (its
site, the caveat block, the result JSON's advisories), naming those units.
A declared count announces nothing.  The console line prints the P term
either way.  A flat `particulateSteps 6;`, a fractional or negative count,
or a missing `source`/`reason` REFUSE by name.  `P` enters SQUARED: at P = 6
the formula staffs about 34 operators a shift.  Worked case:
`tutorials/batch/plant/apalutamide01_tablets`.

**A DECLARED OPERATING CREW IN PLACE OF THE CORRELATION (2026-10-19, DEV.md
4c C98 round 2).**  Turton's correlation is a regression over continuous
chemical plants; a campaign suite, a batch line or a pilot plant is staffed
room by room.  In the same `economics {}` block:

```
operatingCrew
{
    areas
    (
        { area "solvent section"; operatorsPerShift 2; }
        { area "packaging";       operatorsPerShift 3; }
    );
    source  "...";      // where the numbers come from
    reason  "...";      // why they are this plant's
}
```

Declared, the labour is `SUM operatorsPerShift` x the same 4.5 positions per
operator-per-shift x the same wage (`labourRate` x `operatorAnnualHours`) the
correlation route uses; the console prints the crew area by area and then
Turton's N_OL -- with the declared `particulateSteps`, or P = 0 said so -- as
a COMPARISON that enters no total, with its C_OL.  `particulateSteps` and
`operatingCrew` may coexist: P then drives only the comparison, and an
undeclared P beside a crew is not announced (it prices nothing).  REFUSED by
name: a flat scalar, an empty `areas`, an entry with no `area`, a duplicate
area, a fractional or non-positive `operatorsPerShift`, a missing
`source`/`reason`.  Absent the block, nothing changes.  Published on every
appraisal: `kpis.economics.operatorsPerShift` (the count that priced the
labour), `operatingPositions`, `C_OL`; beside a declared crew also
`operatorsPerShift_correlation` and `C_OL_correlation` -- all pinned by the
`kpi` kind.  Worked case: `tutorials/batch/plant/apalutamide01_tablets`.

**THE COVER OF A SHIFT POSITION IS A DECLARED JUDGEMENT (2026-11-13, review
row PH-01).**  The 4.5 above is the people one shift position takes through a
plant that never stops (8760 h / the 1960 h one person works).  A suite on two
day shifts needs about two.  In the same `economics {}` block:

```
operatorCover
{
    positionsPerShift  2.0;     // 1 or more; the engine's default is 4.5
    source  "...";
    reason  "...";
}
```

Declared, it replaces the 4.5 on BOTH routes (the crew and the correlation) and
the crew line prints it with its source and reason; `kpis.economics.
operatorCover_positionsPerShift` is published only then.  A declared crew with
the cover left at the default beside a batch plan whose longest train is
available under 7884 h a year is ANNOUNCED once (class `assumed`): the 4.5, the
hours and this remedy.  REFUSED by name: a cover below 1, a missing
`source`/`reason` or `positionsPerShift`, an unknown key.  Absent the block,
nothing changes.  Worked case: `tutorials/batch/plant/donepezil01_tablets`
(which keeps the default and is told so).

**A DECLARED QUOTE FOR AN ITEM NO CORRELATION PRICES (2026-10-19, DEV.md 4c
C98).**  In the postDict's `costing {}` block, beside the price index:

```
quotes
(
    { unit tabletPress;          // a flowsheet unit with NO sized item
      // item productionBuilding; // OR: something that is not a unit (exactly one)
      value    1000000;          // in `currency`, money of `year`
      currency EUR;              // EUR | USD (x the costing's usdToEur)
      year     2026;             // the costing year: no index applied;
      // cepci 800;              //   another year: REQUIRED, C x CEPCI/cepci
      basis    installed;        // installed (= C_BM) | purchased
      // bareModuleFactor 2.5;  bareModuleFactorSource "...";  // purchased only, REQUIRED there
      kind     equipment;        // equipment | facility
      source   "...";            // vendor, reference, date -- or "placeholder"
      reason   "...";
    }
);
```

**A quote may SCALE with its stage of the batch plan** (DEV.md 4c C99):
`scaling { referenceSize 1 m3; exponent 0.6; exponentSource "..."; }` --
`value` is then the price of ONE machine of `referenceSize` (WITH its unit: a
volume for a batch stage, a mass rate for a semicontinuous one), and
`C_p = value x CEPCI/cepci x rate x units x (size per unit /
referenceSize)^exponent`, the size per unit and the number of units being the
ones the batch plan published for the stage that groups the unit (the scale
is the `S` column of `costs.csv` and the `quoteScale` factor) -- EXCEPT a unit
whose `ratedMachine` of kind `batchVolume` declares the machine bought: it is
priced on that INSTALLED `nominalVolume` and count, the plan's size being the
requirement held against it (C389 (4)).  REFUSED: no
batch plan ran before the costing, the unit in no stage, an `item` quote, a
reference size with no unit or of the other kind, a missing exponent or
`exponentSource` (the six-tenths rule is a convention, never a default).

`C_p = value x CEPCI/cepci x rate`; `C_BM = C_p` (installed) or
`bareModuleFactor x C_p` (purchased: the CASE's factor -- Choupo supplies
none); `C_TM = 1.18 C_BM`.  In the FCI the quote's C_BM is a module's
(`contingencyFee` applies); for `kind equipment` it also drives the
`siteFactor` auxiliary-facilities term, for `kind facility` (a building) it
does not.  Shape word `declared-quote`: a row in the costing table (equipment
column `quote`), its arithmetic and its source/reason in the provenance
block, a row of `reports/economics/costs.csv` (`K1_or_CpRef` = value,
`K2_or_SRef` = the quote year's index, `K3_or_n` = the currency rate), and an
entry of the result's `equipment` list (`type declaredQuote`, `cost.source`,
`cost.reason`) pinned by the golden `equipment` kind.  REFUSED by name: a
`unit` that is sized or whose sizer refused, a `unit` that does not exist,
an `item` named like a unit or a sized item, both or neither of
`unit`/`item`, a duplicate, a missing `source`/`reason`/`value`/`year`, a
non-positive value, an unknown `currency`/`basis`/`kind`, another year with
no `cepci` (or a `cepci` on the costing year), a purchased quote with no
factor or factor source, a factor below 1, a factor beside `installed`.  A
quote writes no specification sheet and is placed on no plot plan.  Worked
case: `tutorials/batch/plant/apalutamide01_tablets`.

**THE BATCH PLANT, DESIGNED ON THE STEADY BALANCE (2026-10-19, DEV.md 4c
C99).**  A plant that runs in LOTS (and some machines in CAMPAIGNS) keeps its
steady flowsheet as the material balance PER UNIT OF PRODUCT, and a
`batchPlan {}` pass designs the batch plant on it by the single-product
method: size factors, the lot, lots a year, the limiting cycle of each
train, parallel units, campaigns, occupancy.  Every time, mass, volume and
density carries its unit (a bare number is refused: raw SI reads 3 as 3 s):

```
batchPlan
{
    product   packagedTablets;                 // the product stream
    production { perYear 30000 kg; source "..."; reason "..."; }   // Q
    lot { rule declared;  stream finalBlend;  mass 350 kg;         // B from a stream's mass,
          // rule largestEquipment;            //   or min N_ip Vmax / S (every batch stage's maxVolume)
          source "...";  reason "..."; }
    lowUtilisation 0.25;                       // optional; the stated default, announced when used
    trains
    (
        { train solidDose;  availableTime 3840 h;  lotsPerCampaign 6;  changeover 24 h;
          source "...";  reason "..."; }
    );
    stages                                     // in RECIPE order
    (
        { stage blending;  train solidDose;  type batch;          // batch | semicontinuous
          units ( blender );  holds intraBlend;                   // its mass READ from the flowsheet
          bulkDensity 450 kg/m3;  fillFraction 0.6;               // batch: S = f / (rho phi)
          chargeTime 1 h;  processTime 0.5 h;  dischargeTime 0.5 h;  cleanTime 1 h;
          // feeds <stage> | none;   default the next stage of its train
          // inPhase 1;  outOfPhase 1;   units sharing one lot / taking alternate lots
          source "...";  reason "..."; }
        { stage sprayDrying;  train sprayDrying;  type semicontinuous;
          units ( SD ... );  holds asdPowder;
          chargeTime 0 h;  operatingTime fromFlowsheet;   // the RATED unit's own rate (a spray dryer)
          dischargeTime 0 h;  cleanTime 0 h;  ... }
    );
}
```

`f_j = r_holds / r_P` (the flowsheet's own masses); a batch stage's vessel is
`V = S_j B / N_ip`, a semicontinuous stage's machine `R = f_j B / t_op / N_ip`;
`t_j = charge + process + discharge + clean` (`dischargeTime
throughFedStage;`: a vessel that empties through the stage it feeds is held
for that stage's processing time); `T_L = max t_j / N_op` per train; lots a
year `N = ceil(Q / B)`; a campaign spans the first lot's pass and then one lot
every `T_L`, plus the changeover; occupancy = busy hours / available hours.
Published as the result's `batchPlan` block (`batchPlan`, `train:<t>`,
`stage:<s>`, `gantt:<train>:<stage>:<lot>` -- the first campaign's Gantt --
and findings), `reports/batchPlan/{stages,trains,gantt}.csv`, pinned by the
golden `batch` kind.  REFUSED: a stage busier than its train's year (remedy:
`outOfPhase`), a train whose campaigns do not fit, and every malformed
declaration by name.  ANNOUNCED: a stage that never limits and is busy less
than `lowUtilisation` of the cycle, a train idle most of its year, a declared
operating time on a rated stage more than 1 % off the machine's own rate.
`cleaning ( { unit; waterPerLotClean <vol>; waterPerChangeover <vol>;
effluentFraction; source; reason; } )` (optional, single-product, DEV.md 4c
C210) declares the purified water of one clean of one instance of a wet-cleaned
machine and the effluent share; the plan counts the cleans (N x N_ip + campaigns
x N_ip x N_op) and publishes them with the water and the effluent volume per
machine, per full campaign of each train and per year (`kpis.cleaning`);
`cleanUtilities` draws them in its one purified-water ledger.
Consumers: `designRules { volume fromBatchPlan; }` on a `vessel` (one lot,
one vessel -- a stage of several units is refused there), a scaling quote
(above), and `economics { streamFactor fromBatchPlan; }` (the year's flows =
hourly flows x Q / r_P; a NUMBER beside a batch plan is refused as a second
home for the hours).  Method: `src/postProcessing/BatchPlanPass.H`.  Worked
case: `tutorials/batch/plant/apalutamide01_tablets`.

## `system/layoutDict` — the plot plan (DEV.md 4c C75)

Optional; absent, nothing changes.  It places the SIZED items of the run (it
needs a `sizing {}` pass) on a plot plan and the engine checks it after
sizing.  Start it with `bin/choupo-layout --draft <case>` (never overwrites
without `--force`) and move every item to where you can defend it.

```
items
(
    { item "converter"; x 40 m; y -6 m; z 0 m; orientation vertical; }
    { item "makeupComp"; x 6 m; y -8 m; z 0 m; orientation alongX;
      footprint { length 8 m; width 4 m; height 4 m; }
      release { source "..."; reason "...";
                zones ( { zone 2; radius 7.5 m; height 6 m; } ); } }
    { nonProcess "controlRoom"; kind controlRoom; x -30 m; y -40 m; z 0 m;
      orientation alongX; footprint { length 15 m; width 10 m; height 4 m; }
      source "..."; reason "...";            // optional, both or neither
      ignition "why it ignites"; }
    { nonProcess "gate"; kind gate; x -19 m; y -63 m; z 0 m; orientation alongX;
      footprint { length 4 m; width 3 m; height 3 m; } source "..."; reason "..."; }
);
areas { <SECTOR> { xMin 0 m; xMax 40 m; yMin -10 m; yMax 10 m; } }   // sectored cases only
separation ( { source "..."; reason "..."; measure edgeToEdge;
               distances ( { between ( vessel compressor ); distance 9 m; } ); } );
wind { from 225 deg; planNorth 0 deg; halfAngle 30 deg; reach 60 m;
       source "..."; reason "..."; }
plot { margin 10 m; reason "..."; }   // optional; absent: 0 m, announced
```

* `item` is the design sheet's id (`converter`, `column09/shell`,
  `DRYING.SD`); `(x, y)` the plan centre, `z` the base, plan `+y` north.
* The footprint is the item's OWN size when its sizer published a diameter
  and a length (`D`/`H`, `shellID`/`tubeLength`,
  `chamberDiameter`/`chamberHeight`); otherwise declare `footprint {}` -- and
  never declare one on an item that has its own.
* Angles MUST carry `deg` (the raw form would be radians).
* Choupo ships NO spacing or zoning table (the published ones grant no
  redistribution): every distance, zone and angle is yours, with its source.
* REFUSED: an unknown, duplicate or internal item (trays, a catalyst charge,
  a relief valve), two footprints that overlap, an area for an unknown sector.
  ANNOUNCED (caveat block + result JSON): a pair closer than its declared
  separation, an item outside its sector's area, an ignition source inside a
  zone or downwind of a release, a rule naming no placed kind, unplaced items.
* THE PIPES (C80): the engine routes every material stream and publishes its
  length -- from the TOP of its source item (or a junction: an unsized
  mixer, splitter or valve, drawn on the rack; or the rack's west end for a
  plant inlet) up to its lane on the rack, along plan x, and down to the top
  of its target (or the rack's east end for a plant outlet; with a `fence {}`,
  on to that stream's crossing ON the fence).  Declare the rack, every key,
  or the engine uses a stated default and says so:
  ```
  pipeRack { y -2 m; elevation 7 m; laneSpacing 0.6 m; lanesPerTier 6;
             tierSpacing 1.2 m; xStart -14 m; xEnd 100 m; reason "..."; }
  pipes { rawLiquid { waypoints ( { x 56 m; y -6 m; z 10 m; } ... ); } }   // optional override
  ```
  A waypoint route must be orthogonal (one axis per segment).
  A HEADER (C268): a unit realised by several identical parallel items
  (a store's vessels, a tank farm, the trains of a trained plant) is piped
  by ONE MAIN along the row of its items and a BRANCH to each item's port,
  never by one pipe to the first item; a store sized by the postDict on a
  boundary stream (`storage`, `gasStorage`) is no flowsheet unit, its
  sizer already knows the stream (`stream` in the entry; the layout
  repeats nothing), and the stream's pipe is routed THROUGH it (fence,
  main, process for a feed store; process, main, fence for a product
  store).  The main runs in the aisle between two rows or beside one row
  on the side facing the other end of the pipe, along the tips of the
  nozzles' 1 m stubs,
  at the elevation of the stubs; three rows or more leave the far rows
  announced as not reached.  Each branch is a pipe of its own,
  `pipe:<stream>@<item>`, with the stream's state and no flow (a store
  fills and empties by it); the run says how many branches each header
  carries; a store on a stream that is not routed is a finding by name.
  A `pipes` override on a stream that carries a header is refused; move
  a branch's port with `ports` (an item of an attached store is accepted).
  A TYPICAL TRAIN (C272): a plant of N identical trains declares ONE train
  and a repeat, as a drawing office does.  Train 1's sized items are placed
  in `items ( ... )` like any other; `typicals` repeats them:
  ```
  typicals
  (
      { typical "train"; index "train"; count 6;
        pitch { x 19 m; y 0 m; }                       // train k+1 = train k + pitch
        members ( "RO1/train1" "HPpump/train1" "Booster/train1" );
        source "..."; reason "..."; }                  // both required
  );
  ```
  A member's id must end with `<index>1`; train k's sized item has the same id
  with `<index>k` (the sizing pass's `trains { count N; }` makes them).  The
  engine moves each member by (k - 1) x `pitch`, takes the size from THAT
  item's own sizing, and puts it in the room the building lists for train 1's
  item (a room's `equipment` names train 1 only; the repeats follow).  Every
  repeated item takes part in EVERY check (overlap, separation, zones, roads,
  bunds, area, pipe clash) and in the pipe router (a header gets a branch per
  train) exactly as if you had declared it, so an outline cannot hide a
  clash.  What is PUBLISHED: `layout.items` stays complete -- every real item,
  the repeats included, each of a typical carrying `typical` and `trainIndex`
  and each repeat `repeatOf` (train 1's id) -- and, apart, `layout.typicalOutlines`:
  one OUTLINE per repeated train and room (id `<typical>#<k>[@<room>]`, kind
  `typicalOutline`; the plan box that holds the train's items in that room),
  which a plan may draw dashed as "typical of train 1".  `layout.typicals`
  lists each group (count, pitch, members, items
  repeated).  One group has one pitch: equipment that steps differently
  (swro01's energy-recovery arrays stack along y while its pumps and racks
  step along x) is a second group.  REFUSED: a member not placed in `items`,
  a repeat also declared in `items`, a count below 2, a zero pitch, a member
  of two groups, a train the sizing pass did not produce, a train whose sizer
  publishes a size where train 1's item declares one (or the reverse), an item
  indoors in train 1 and not in train k.  Witness: `swro01_campoDalias`
  (35 item entries became two `typicals` entries).
  A stream the
  layout cannot reach (an unsized tank, an unplaced item) is listed as not
  routed, with the reason, the units at its two ends and the point of the end
  it does reach; the 3D view marks it there (a dashed stub and a warning), so
  a missing pipe never looks like a finished drawing; one that reaches
  neither end is not marked at all (no point of the plan is its) and is
  listed in words beside the view and in the pipe register.
  A UNIT INSIDE A PLACED SHELL (converter beds and inter-bed coolers; the
  converterShell's `encloses` + the unit's sector stamp, `shellHostOf`) has no
  nozzle of its own: a pipe ending at it lands on the shell's side at the
  unit's height in the stack; a stream with BOTH ends inside the same shell
  is listed in `layout.insideShell`, no pipe.  A process pipe with an end
  that has no place on the plan is `notRouted` AND a `pipeNotRouted` finding
  with the reason ONLY when the end is a unit the layout should have placed
  (sized but unplaced, or its sizer refused); solids, indoor, two-consumer
  streams and a stream to an UNSIZED unit or an unattached junction are
  rules, not findings.  The GUI's pipe register says the `insideShell`
  streams in one line per shell.
  SOLIDS ARE NOT PIPED (C97): a stream with no fluid phase that carries a
  solid -- a powder, granules, tablets -- is listed as not routed, "solids
  only: moved in containers or by conveyor", with `solids` set and no
  point marked, and a mixer, splitter or valve all of whose streams are
  such is not put on the rack; a slurry or a wet cake is still a pipe.
  A `pipes` override on a solids stream is refused.  INDOOR PIPING IS NOT
  ROUTED (C100): a stream both of whose ends stand inside the declared
  building (an item a room lists, or a junction piped only to such items) is
  listed "inside the building: indoor piping is not routed", `indoor` set,
  no point marked; a stream with ONE end indoors is drawn only where you
  declare its outdoor leg as `pipes { <stream> { waypoints ( ... ); } }`
  whose end on the indoor side lies ON the building's wall (the `envelope`
  item's side face, between its base and top) -- the WALL PENETRATION, that
  end's kind `wallPenetration` -- and otherwise is listed, `indoor`, marked
  at its end in the open.  An override with both ends indoors, or with one
  end indoors and no `envelope` declared, or whose penetration is off the
  wall, is refused.  The router does not
  steer round items: a pipe that runs THROUGH a placed item (its plan path
  inside the footprint, below the item's top) is ANNOUNCED as `pipeClash`,
  by name -- move the item or give the pipe waypoints.  Its size, pressure drop
  and cost come from `lineDesign {}` (the line list, below), when declared.
* UTILITY LINES (C268 slice 2): a utility is not a flowsheet stream, so the
  engine routes nothing for one; the case DECLARES each line in `utilityLines`
  (`name; service; from; to; [fromPort {}] [toPort {}]; [carries { unit; utility; }];
  reason`), `service` one of `coolingWaterSupply`, `coolingWaterReturn`,
  `refrigerantSupply`, `refrigerantReturn`, `flareHeader`, `from` and `to`
  PLACED items, the flow running from `from` to `to`.  The engine routes the line
  on the SAME rack by the same rule as a process pipe, on a tier ABOVE every
  process pipe's (no process route moves; one tier per service family, a supply
  beside its return), its two ends on ports of their items (the top unless a
  face is declared; several lines on one item are spread across its cross
  extent).  EVERY LINE IS UNSIZED and published `sizeState unsized`: no process
  pipe is sized either.  `carries` names a unit and a utility; the engine reads
  that row of the run's utility allocation (kg/s) as `utilityFlow` and refuses a
  row the run does not carry.  Refused by name: an unknown service, a name
  twice, `from` equal `to`, an item not placed, a face that is not one, an
  `elevation` off the item.  Findings (each a draft to move): `utilityClash`,
  `utilityCrossesRoad`, `utilityThroughBund`, `utilityNotRouted` (an end
  indoors).  Published under `layout.utilityLines`, beside the pipes, only when
  declared.  Witness: `tutorials/plant/ammoniaPEQ_baseCase`.
* THE LINE LIST (C207): a `lineDesign { ... }` block in `system/layoutDict`
  sizes every routed PROCESS pipe (a header's branches excepted; utility lines
  stay unsized).  Nothing is taken by default; every block carries `source` and
  `reason` (`origin assumed` for a number no book gives):
  `frictionModel <registered correlation>; material <record>;
  roughness { value; source; reason; }`; `wall { qualityFactor; temperatureCoefficient;
  allowance; millUndertolerance; designPressureFactor; source; reason; }` (ASME B31.3
  Eq. 5.8 as Towler gives it; S is the material record's `sigma_y`);
  `services { steamAbove <P>; liquidDischarge | liquidSuction | gas | steam |
  twoPhase { [min] [max] [raseSlopePerMm; raseIntercept] [allowableDropPerMetre
  [1 -2 -2 0 0] <Pa/m>] [allowableDropFraction] [sonicFraction] source; reason; } }`;
  `erosion { rhoV2Max; source; reason; }`; `fittings { bendEquivalentDiameters;
  valveEquivalentDiameters; valvesPerLine; source; reason; }`; `nominalSizes { sizes
  ( { nominalSize <in>; outsideDiameter; schedules ( { schedule; wall; } ... ); } ... );
  source; reason; }` (the case's table: Perry Table 10-22 in the shipped cases);
  optional `cost { currency; source; reason; installationFactor;
  installationPerMetre; perMetre ( { nominalSize; schedule; price; } ... ); }` and
  `lines ( { stream; service; } )` to force a service.  The service is read from the
  stream (liquid / vapour / two-phase; a liquid into a `pump` unit is suction).  A
  line with no rule for its service, or a two-phase one, is LISTED NOT SIZED with the
  reason.  The size is the smallest declared nominal size, at the schedule the
  pressure needs, whose velocity is inside the window, Rase's form, the erosion
  limit and the sonic fraction.  The drop is Darcy-Weisbach (f from the named
  correlation) over the routed length plus equivalent lengths (one elbow per direction
  change of the route, the declared valves) plus the static head of the route.  Out:
  `design/lines/<stream>`, `reports/lines/lineList.csv`, `layout.lines` in the result
  (golden rows `layout line:<stream> ...`).  The liquid viscosity needs
  `transport { liquid { viscosity { } } }` (dissolved gases left out, announced), the
  gas viscosity `transport { vapour { viscosity { model Chung; } } }`.  Witnesses:
  `tutorials/plant/line01_pumped_drum` (hand calculation in its README),
  `tutorials/plant/ammoniaPEQ_baseCase`.
* THE NOZZLE SCHEDULE (C444): a `nozzleDesign { ... }` block in `system/layoutDict`,
  beside `lineDesign` (a nozzle's size is the end of its line; with no `lineDesign` declare `nominalSizes { sizes ( ... ); source; reason; }` in `nozzleDesign` and the nozzles are sized by the items' own criteria alone), adds a
  `nozzles {}` block to every placed item's equipment sheet (`design/<unit>/<tag>`):
  mark (N1.. process, M1.. manway, H1.. inspection opening), service (the layout's
  port word), stream, line, nominal size (the line's, or the item's own criterion
  `d_nozzle_<port>` where larger, a difference printed as a reducer), flange class and
  facing, orientation, design pressure (the item's `pressureDesign`, else the line's)
  and temperature (hottest connected stream + margin).  Nothing is defaulted; each
  block carries `source` and `reason`: `designTemperature { margin <K>; }`,
  `facing { default RF; [ringJointFromClass <n>;] }`, `flangeRating { tables ( {
  material <record>; group; source; minF -20; classes ( 150 300 ... ); rows ( { upToF
  <F>; psig ( ... ); } ... ); } ... ); }` (one table per construction material: the
  shipped cases read Perry 9th ed. Table 10-42a, c, d), `manway { entryMinDiameter;
  diameter; nominalSize; inspection { nominalSize; } openings ( { equipment vessel |
  columnShell | storageTank; where shell | roof; count; source; reason; } ... ); }`.  A
  vessel under the entry limit gets an inspection opening instead of a manway; a
  material with no table is listed NOT RATED.  Out: the sheet's `nozzles {}`,
  `layout.nozzles` in the result (golden rows `layout nozzle:<item>:<mark> ...`).
  Not modelled: reinforcement, minimum metal temperature, flange dimensions, bolting,
  instrument and drain connections.  Witnesses: `tutorials/plant/line01_pumped_drum`,
  `tutorials/plant/ammoniaPEQ_baseCase`.
* THE PLOT (C82): the engine publishes the plot area -- the axis-aligned
  envelope of every declared sector area, every placed footprint, every
  routed pipe and (C97) every room of a declared `building {}`, grown on
  every side by your margin:
  ```
  plot { margin 5 m; reason "the fence and a clear strip inside it"; }
  ```
  Absent, the margin is 0 m and that is ANNOUNCED (the area is then a lower
  bound).  Published beside it: the footprints' own plan area and its share
  of the plot, per sector the declared area (or the envelope of the sector's
  footprints), and the union of the declared sector areas -- two areas that
  claim the same ground are announced.  The economics prices this plot area
  as land when it declares `land { price; ... }`.
* SITE BUILDINGS AND ROADS (C90).  A non-process item's `kind` is your word;
  the 3D view draws `controlRoom`, `warehouse`, `canteen`, `gate` (with a
  barrier across its road) and `weighbridge` (a deck with ramps) by kind,
  any other word as a box.  `gate` is the road network's ENTRANCE and a
  `weighbridge` is DRIVABLE (a road runs over its deck; declare one only
  where the case says trucks are weighed).  Roads are declared:
  ```
  roads
  {
      source "..."; reason "...";
      headroom 5 m;                                  // vehicle clearance
      access { distance 20 m; source "..."; reason "..."; }
      noTraffic ( 1 );                               // optional: zones closed to vehicles
      network
      (
          { road "entrance"; width 7 m; reason "...";
            waypoints ( { x -12 m; y -66 m; } { x -12 m; y -31 m; } ); }
      );
  }
  ```
  Centre lines at grade, each segment along one plan axis.  REFUSED: a road
  through a footprint, under a rack or a pipe lower than the headroom, a
  diagonal segment, a waypoint with `z`, a road named twice, no `access`.
  ANNOUNCED: a road in a closed zone, a road no gate reaches, no gate, a gate
  or a site building no road serves within the access distance, a process
  item beyond it (fire and maintenance access), a weighbridge no road
  crosses.  Published: each road's length, the network's length and paved
  area (counted once where roads meet), each crossing under the rack, and
  per item the nearest road a gate reaches; the roads are inside the plot
  envelope, so the land cost sees them.  The draft tool never draws roads.
* THE FENCE (C93).  Declared, never drawn by hand: the engine takes the plot
  rectangle and moves it `inset` inward (absent: 0 m, announced).
  ```
  fence
  {
      source "..."; reason "...";
      inset 0 m;                                       // optional
      crossings
      (
          { stream makeup; from "adjacent industrial park: syngas pipeline"; }
          { stream cwOut;  to "site cooling-water return"; side north; at 57 m; }
      );
  }
  ```
  With a fence, the routed pipes enter the plot envelope as the rack's plan
  band (a pipe's run past the rack ends is the fence's job, so the plot no
  longer grows to hold it).  The fence opens at each `gate` item, on the side
  nearest it, centred on the road that serves it and as wide as that road.
  REFUSED: a road that meets the fence anywhere but at a gate opening (the
  fence is a line a road cannot pass, as a footprint is), an item standing
  across or outside the fence, a negative inset, a crossing for a stream that
  does not cross the battery limit, an outlet labelled `from` (or an inlet
  `to`), `side north|south` without `at` (or `at` on west/east, where the
  lane fixes the point), an `at` outside the fence, a stream declared twice.
  Every boundary pipe crosses the fence at a published point: west for an
  inlet and east for an outlet at its lane's y and height (the stated
  default), or where `side`/`at` put it (the pipe leaves its lane there), or
  at the end of a waypoint override, which must then end on the fence.  A
  crossing with no `from`/`to` label is ANNOUNCED, never refused.  Published
  and pinned by the `layout` golden kind: the fence line and its length, each
  opening, each crossing (point, side, label).  The 3D view draws a
  chain-link fence with posts, open at the gates, and at each crossing the
  pipeline carried on outside with a sign naming where it comes from or goes
  to.
* TRUCKS, CARS AND THE SITE (C96).  A road may declare `cornerRadius <m>;`
  (the centre-line radius of its corners and of every junction a truck turns
  at; absent, a square corner) and `oneWay yes;` (traffic only in the order
  of its waypoints).  Inside `roads {}`:
  ```
  designVehicle { turningDiameter 25 m; source "..."; reason "..."; }
  turningAreas ( { area "end"; x 160 m; y -31 m; diameter 26 m; reason "..."; } );   // optional
  truckRoutes
  (
      { route "deliveries"; from gate; to gate;
        roads ( entrance main yardLink yard entrance );   // in the order driven
        serves ( warehouse laydown );                    // optional: stops it must pass
        reason "..."; }
  );
  ```
  The engine walks the route from the `from` gate's fence opening (its road
  point with no fence) along each road to where it meets the next (the
  nearest meeting along the road; a road named TWICE in a row is driven to
  its far end and back -- a dead end visited) to the `to` gate, and publishes
  the path, its length, every corner (the smaller of the two roads' radii,
  the pavement's outer edge = radius + half the narrower road, the design
  vehicle's half turning diameter) and a verdict word.  ANNOUNCED: a
  reversal with no turning area holding it (`routeReverses`) or one smaller
  than the truck turns (`turningAreaTooSmall`), a corner whose outer edge is
  short of the vehicle's (`sharpCorner`), two corners closer than their two
  radii (`cornersTooClose`), a one-way road driven backwards (`wrongWay`), a
  weighbridge the route misses when one is placed, a `serves` stop it does
  not pass, a route that starts or ends at an item that is not a gate.
  REFUSED: routes with no `designVehicle`, an unknown road or item, two
  consecutive roads that do not meet, a turning area through a footprint, a
  negative radius.  Every road is carried on from its end to its gate's
  fence opening (the APPROACH, published per opening and counted in the
  paved area), so a road the plot margin stops short reaches its gate.
  A non-process item of kind `carPark` declares its bays:
  ```
  parking { bays 22; bay { width 2.5 m; length 5 m; } aisle 6 m; angle 90 deg;
            arrangement doubleLoaded;   // or driveThrough
            entry reverse;              // or forward
            source "..."; reason "..."; }
  ```
  The rows run along the item's length between two end aisles; a declared
  count the footprint cannot hold is REFUSED with the capacity, and bays a
  car leaves by reversing (`doubleLoaded` + `entry forward`) are ANNOUNCED.
  Kinds with a meaning: `musterPoint` and `firePumpHouse` inside a release's
  zone or downwind of it are ANNOUNCED (`exposedInZone`, `exposedDownwind`);
  a site with ONE `gate` and a road network is ANNOUNCED (`singleEntrance`).
  Drawn by kind: `office`, `carPark` (its bays painted on), `laydown`,
  `musterPoint`, `fireWaterTank`, `firePumpHouse`, `windsock` (the sock
  turned downwind).  The 3D view rounds each route corner to its radius,
  paves the fillets and paints the direction arrows; it walks nothing.
* SECONDARY CONTAINMENT (C134).  A bund or an impounding area is a DECLARED
  REGION round the items it holds, not a placed item (the overlap rule does
  not apply to it):
  ```
  bunds
  (
      { name "tankFarm"; kind bund;          // bund | impounding
        items ( "NH3Storage/tank1" "NH3Storage/tank2" );
        region { xMin 100 m; xMax 216 m; yMin -72 m; yMax 0 m; }   // or polygon ( { x; y; } ... );
        wall { height 3 m; }                 // impounding: the catch area's kerb
        // pit { x; y; length; width; depth; }   impounding only: the REMOTE pit
        capacityRule
        {
            basis  vesselVolume;             // vesselVolume (sized V_R) | heldLiquid (inventory)
            terms  ( { fraction 1.1; of largest; } );   // the largest term governs
            allowances ( { name rain; depth 100 mm; reason "..."; } );   // or volume <m3>
            source "..."; reason "...";      // the guideline YOU read, by title
        }
        drain  closedValve;                  // closedValve | sumpPump | openToSewer
        source "..."; reason "..."; }
  );
  ```
  NET VOLUME: a bund's area x wall height less what the enclosed footprints
  occupy below the wall's top (floor at grade; a lying cylinder's circular
  segment); an impounding area's pit, length x width x depth.  REQUIRED:
  the largest declared term (a fraction of the largest or of the total
  basis volume of the enclosed items that hold LIQUID by their sizing's own
  inventory) plus the allowances (a `depth` falls on the catch area and the
  pit).  REFUSED: a listed item outside the wall, a placed item inside it
  and not listed, a wall through a footprint, an item indoors, an item in
  two containments, two containments sharing a floor, a pit under an item
  or a road, a containment across the fence, no `capacityRule` (no code's
  table is shipped).  ANNOUNCED: `bundCapacity` (short of the rule),
  `bundHoldsNothing`, `bundDrainOpen`, `pitNotRemote`, `roadCrossesBund`,
  `pipeThroughBund` (a pipe below the wall's top), and on EVERY layout
  `unbundedLiquid` (an item in the open holding liquid that no containment
  encloses), and `bundNotChecked` (a listed item whose sizer refused is
  left unplaced as C79 rules; the wall is published, its verdict is
  `notChecked` and no volume is invented).  Published in `layout.bunds` and pinned by the `layout` golden
  kind (`containment`, `verdict`, `area`, `wallHeight`, `displacedVolume`,
  `netVolume`, `requiredVolume`); the outline and the pit enter the plot.
  The draft carries none.  The 3D view draws the wall on the outline (its
  thickness drawing) and the pit as a recess.

* **`serviceClearance` (C507): can the tube bundle be pulled?**  A block
  `serviceClearance { clearance 1.5 m; source "..."; reason "..."; items ( { item "FEHE";
  channelEnd west; reason "..."; } ... ); }`.  For each listed placed
  shell-and-tube exchanger (kind `shellTubeHX`, lying `alongX` or `alongY`, in the open,
  with a `tubeLength` on its design sheet) the zone from the channel-end face
  outward, as wide and as high as the item, of length `tubeLength + clearance`, is swept for
  the nearest blocker: another item's plan box (a vertical cylinder by its bounding
  square), the fence line, the pipe rack when its lowest tier is below the item's top.
  The tube length is a FACT (the sizer's); `clearance` is a CONVENTION the case owns, with
  its `source` and `reason`, and no default is shipped.  ANNOUNCED
  `serviceClearance` (`a` the exchanger, `b` the blocker, `value` the clear length, `limit`
  the length needed, pinned by the `layout` golden kind).  No `serviceClearance` block, or an
  exchanger it does not list: a line on stderr and in the advisories (info) saying the
  withdrawal is NOT checked.  REFUSED: an item that is not a placed exchanger with a
  tube length, listed twice, standing vertical, or a `channelEnd` that is not an end of its
  axis, a negative `clearance`, a missing `source`/`reason`.  Not checked: bund walls and
  kerbs, a pipe leaving its own nozzle across the zone, a crane's reach.
* THE GMP INTERIOR (C97).  A pharmaceutical plant is a building before it is
  a plot plan: `building {}` in the same `layoutDict` declares its floors,
  its rooms (a box on a floor, a cleanliness `grade` -- EU GMP Annex 1's
  `A`/`B`/`C`/`D`, or `CNC`, controlled not classified -- and a `pressure`
  relative to a room or to `outside`), its airlocks (ROOMS with a `role` and
  a `regime`), the openings between rooms and the flows through them.  The
  items placed in `items ( ... )` are put in their rooms by `equipment`:
  an item a room lists STANDS IN IT (C100) -- it declares no `z` (its base
  is the room's floor, read from the building; a declared `z` is refused),
  must fit the room in plan and height (a tall item needs a room with its
  own `height`, a double-height suite), and is classified by its ROOM: a
  `release` or `ignition` on it is refused -- declare the room's `atex {}`
  or `ignition`.  On the site it is represented by its building: the
  separation table spaces items in the open (a rule whose kind only items
  indoors carry is a `deadRule` that says so), road access and pipe clashes
  are the building's, and its ground is the building's footprint, not
  counted again.
  ```
  building
  {
      name "OSD block"; source "..."; reason "...";
      envelope productionBuilding;   // optional: the non-process item that IS the building
      cascade { minimumStep 10 Pa; source "EU GMP Annex 1 (2022) para 4.14 (guidance value)"; reason "..."; }
      atexSeparation { distance 6 m; source "..."; reason "..."; }   // needed when ATEX and ignition rooms both exist
      floors ( { floor ground; elevation 0 m; height 6 m; }
               { floor upper;  elevation 7 m; height 4 m; } );
      rooms
      (
          { room corridor; floor ground; xMin 8 m; xMax 64 m; yMin 6 m; yMax 10 m;
            grade D; pressure 25 Pa; relativeTo outside; }
          { room gowning; floor ground; xMin 16 m; xMax 20 m; yMin 0 m; yMax 6 m;
            grade D; role gowning; regime cascade; pressure 10 Pa; relativeTo lobby; }
          { room sdIn; floor ground; xMin 19 m; xMax 22 m; yMin 10 m; yMax 20 m;
            grade D; role materialAirlock; regime sink; pressure -20 Pa; relativeTo dispensing; }
          { room sprayDrying; floor ground; xMin 22 m; xMax 34 m; yMin 10 m; yMax 20 m;
            grade D; pressure 15 Pa; relativeTo outside; containment yes;
            equipment ( dryer ); occupancy 1;                     // optional: height 9 m;
            atex { zone 1; source "..."; reason "solvent evaporated here"; } }
          { room electrical; floor upper; ...; grade CNC; pressure 0 Pa; relativeTo outside;
            ignition "switchgear"; }
          ...
      );
      connections
      (
          { between ( lobby outside ); type door; }     // a door: one floor, a shared wall
          { between ( lobby electrical ); type stair; } // stair | lift: two floors, plans overlapping
          ...
      );
      flows
      (
          { flow "product"; kind material; reason "...";
            path ( outside warehouse MAL dispensing sdIn sprayDrying sdOut blending ... outside ); }
          { flow "operators"; kind personnel; path ( outside lobby gowning corridor compression ); }
          { flow "rejects"; kind waste; path ( compression corridor wasteAL wasteRoom outside ); }
      );
      shared ( { room corridor; flows ( personnel material ); reason "closed containers"; } );  // optional
  }
  ```
  `role` is `room` (default), `personnelAirlock`, `materialAirlock` or
  `gowning` (a changing room: a personnel airlock where garments change); an
  airlock declares `regime cascade | bubble | sink` and a plain room may not.
  `containment yes|no`, `atex { zone 0|1|2|20|21|22; source; reason; }`,
  `ignition "<why>"`, `occupancy <n>`, `equipment ( <item ids> )` and a pair
  `source`/`reason` are optional.  REFUSED: rooms sharing a volume (a room
  may declare its own `height`, a double-height suite, and must then clear
  the floor above), floors sharing a height, a door between rooms with no
  shared wall or to `outside` from a room with no exterior wall, a stair or
  lift on one floor or between rooms whose plans do not overlap, an
  equipment item not placed, assigned twice, not fitting its room, or
  standing in a room that does not list it, a flow name with a space (it is
  the flow's id in the result and the golden: write `apiToSolution` and say
  the rest in `reason`), a road through a room below the
  roads' headroom, a room across the fence, a `relativeTo` chain that closes
  on itself, every unknown word or missing key, an `envelope` that names no
  placed non-process item, a room outside the envelope's box.  `envelope`
  names the plot plan's non-process item that is the building as the SITE
  sees it (its separations, road access, ignition); the rooms are its
  interior, it is the one item a room may stand inside without listing it,
  and the 3D view draws it as glass, with the items its rooms list standing
  inside it on their floors.  The envelope does not clash with the items
  its rooms list and still clashes with anything else: an item overlapping
  it that no room lists is REFUSED, naming the `equipment` it needs.
  The rooms count toward the plot (THE PLOT, above), so a room is never
  beyond it.  ANNOUNCED (stderr, the
  caveat block under PLANT LAYOUT, the result JSON's `building.findings`):
  `cascade` (two connected rooms of different grade, or two across a
  cascade airlock, whose cleaner side is not higher by the declared step),
  `airlockRegime` (a bubble not above every neighbour by the step, a sink
  not below, a cascade airlock not strictly between, an airlock opening on
  fewer than two spaces), `gradeChangeWithoutAirlock`, `wrongAirlock`
  (people through a material airlock, material or waste through a
  personnel one, unless `shared`), `ungownedEntry` (a person entering a
  graded room cleaner than the last gowning room passed since CNC or
  outside), `containmentAccess` (a contained room opened directly or
  through a cascade airlock), `containmentNotNegative` (not below a
  neighbour by the step; a sink airlock excepted), `flowBreak` (a step with
  no door, stair or lift), `materialRevisit`, `flowCrossing` and
  `wasteMeetsMaterial` (a room two flows both pass THROUGH -- not their
  first or last room -- not declared `shared`), `atexIgnition`,
  `atexSeparationUndeclared`, `noEscape` (no way out through doors and
  stairs; a lift is not an exit).
  Published (top-level `building` block, pinned by the `layout` golden
  kind): each room's area, grade, role, regime and pressure resolved to
  outside, each connection's pressure difference, each flow's path, every
  finding.  No grade, step or separation is shipped: they are the case's,
  with their source.  The GUI draws it under Reports, "Plant layout (3D)":
  rooms as translucent boxes tinted by grade, labelled with their pressure,
  airlocks dashed, flow arrows by kind with a toggle each, and a plan per
  floor.  Record: `docs/design/a-gmp-interior-is-declared-and-checked.md`;
  gate `check_gmp_layout`.
* Worked cases: `tutorials/plant/ammonia02_full_plant` (declared rack,
  roads, two gates, offices, car park, weighbridge, the one-way truck loop,
  laydown, muster points, fire water, windsock, warehouse, canteen, the
  fence and its labelled crossings),
  `ammoniaPEQ_baseCase` and `aceticAcid02_plant` (declared racks),
  `apalutamide01_tablets` (a GMP building in its `productionBuilding`
  envelope with every process item in a room -- a double-height spray-drying
  suite, the nitrogen loop's technical room, the solution and coating-
  suspension rooms, the AHU plant -- and only the bulk-solvent tank farm
  outdoors, its two lines declared to their wall penetrations; powders and
  tablets not piped).  The
  stated default rack is exercised by `check_plant_layout` on a copy of
  ammonia02 with its `pipeRack` removed.  The
  GUI draws the result in Reports, "Plant layout (3D)", with the pipe
  register.  Record:
  `docs/design/a-plant-layout-is-declared-and-checked.md`.

## `system/panelDict` — the operator panel (DEV.md 4c C371, slice S1)

Optional; absent, no line of any output changes.  Read ONLY by `choupoBatch`
(`application choupoBatch;`), AFTER the time loop, from the series the run
already writes; `choupoSolve`, `choupoProps`, `choupoCtrl` and
`choupoSemiContinuous` REFUSE the file by name (the driver binaries follow in a
later slice).  The engine reports FACTS about the panel and never a grade:
whether a person can tell from it what the process is doing is the student's
exercise.  It cannot change a number of the run (the pass is in
`postProcessing/panel`, a layer the physics cannot include).

```
grid  { columns 12;  rows 8; }            // placement counts, optional
style { density comfortable; }            // compact | comfortable; trendWindow <time>
elements
(
    {
        name        overLimiting;                   // unique word
        title       "Limiting current";
        kind        lamp;                           // number | bar | trend | lamp
        measurement { unit rig;  cv i_over_ilim;    // or { controller C; cv SP|PV|MV; }
                      cvUnit "-"; }                 // optional: the column's unit, as text
        range       { min 0;  max 2.5; }            // required for bar and lamp
        limit       { high 1;                       // low and/or high
                      source "the unit's own film model";
                      reason "above 1 the extra current splits water"; }
        alarm       { on high;  delay 0 s;          // high | low | outside; delay has a unit
                      action "lower the current, or stop the batch"; }
        words       { normal "BELOW LIMITING";  high "OVER LIMITING"; }   // lamp only
        place       { column 9;  row 3;  width 4;  height 2; }            // inside the grid
        reason      "the unit reports this regime boundary itself";      // REQUIRED
        authored    edited;                         // draft | edited
    }
);
messages ( { name overLimiting; from overLimiting; on high; text "..."; }
           { name batchEnd; on end; text "Batch finished"; } );
// lock { by "..."; date "..."; reason "..."; }   present = locked
```

* `measurement` names a column the run publishes: `<unit>.<cv>` is a
  `trajectory.csv` column.  An unknown unit or controller is REFUSED (a typo
  would draw an empty element); a known unit whose column the run does not
  publish is the FACT `notPublished`, never a zero.
* A `range` or `limit` written without a named unit is in the unit the series
  is published in (`_V`, `_A_per_m2`, `_S_per_m` in the column name); a named
  unit (`313.15 K`) is converted to SI.  The engine cannot check the dimension:
  no trajectory column declares one.
* The column's UNIT, published on the element as `unit`: the writer's where
  the column is its own (`t` s, `<vessel>.T` K, `<vessel>.n_<component>` kmol;
  `unitFrom engine`), else the case's `measurement { cvUnit "..."; }` (free
  text, read from the unit's own source, `"-"` for dimensionless;
  `unitFrom declared`), else none -- never guessed from the key's name.  A
  `cvUnit` that differs from the writer's is published beside it as
  `unitDeclared` with the fact `unitDiffers`.  `cvUnit` is refused on a
  `reference` and when empty.
* REFUSED by name, with the remedy: an unknown key (with a suggestion), an
  unknown `kind`, an element with no `reason`, a `limit` with neither end or
  without `source` or `reason`, an `alarm` without a `limit` or an `action`, a
  `delay` without a unit, a `bar` or `lamp` with no `range`, a `place` outside
  the grid or on a cell another element holds, a duplicate name, a message
  `from` that names no element.
* FACTS, one record per fact (`panel` block of the result JSON, `[panel]`
  lines in the log, golden kind `panel`): `notPublished`; `constant` (the
  series moved by no more than 1e-8 relative over the run); `outOfRange`;
  `limitOutsideRange`; `violated` / `neverViolated` / `alwaysViolated` (k of n
  written instants beyond the limit, first and last instant; the periods are
  the element's `limitIntervals`, published for EVERY element with a limit,
  alarm or not, apart from the alarm's own `intervals`, which apply the
  `delay`);
  `neverApproached` (no violation and the closest approach over 0.5 of the
  range; 0.5 is a default of the design record, not taken from a standard);
  `controllerWithoutElement`; `unitDiffers` (the case's `cvUnit` is not the
  writer's unit); `sameQuantityAlarms` (same column, id
  `sameQuantityAlarms:<first element>` with the column as a word; two series
  that are functions of each other are not detected); `alarmsActive` (with the
  `delay` applied on the write grid: `max` active at once and `at`, the first
  instant that maximum is reached; `first`, the first instant ANY alarm is
  active; `count`, the written instants with at least one active; and those
  periods as `intervals`);
  `message:<name>` (whether it fires and the first instant).  Every crossing is
  resolved to the WRITE GRID (`writeInterval`): an excursion shorter than one
  interval is missed.  `draftDiffers` is not built (it needs the draft tool).
* Alarm practice here (a limit with its source, one action per alarm, a count
  of active alarms) is good practice written from reasoning; it is NOT
  verified against an alarm-management standard, none is held.
* Witness: `tutorials/batch/electrodialysis/edbatch01_constant_current`.
  Gate: `check_panel`.  Record: `docs/design/operator-panel-in-the-case.md`.

## Where a numerical option lives — the four homes are INTENTIONAL

Settled 2026-08-04 (Vítor, option A of
`docs/design/solverdict-consolidation-scope.md`).  Numerical settings sit
in four places, and that is a decision, not fragmentation left unfixed:

| Home | What belongs there | Read by |
|---|---|---|
| `system/solverDict` | **steady flowsheet numerics** — recycle solver, tear tolerances, acceleration | `choupoSolve` |
| a unit's `solver { }` | **that unit's own integrator choice** and its tolerances | every binary, per unit |
| `system/controlDict` | **time control** — start/end/write, and the adaptive error tolerances that govern stepping | `choupoBatch`, `choupoSemiContinuous`, `choupoCtrl` |
| `system/outerDict` | the **outer driver's** own numerics (sweep, optimiser, estimator) | all five |

The organising idea is *whose* number it is.  A tear tolerance belongs to
the flowsheet; an integrator belongs to the unit that integrates; a time
step belongs to the run's clock.  Moving them into one file would put
three different owners' settings in one place and make the reader ask, of
every key, which one it governs.

**The trap this leaves, and what the engine does about it.**  A
`system/solverDict` in a batch or ctrl case is read by nobody — those
binaries take their numerics from `controlDict` and from each unit's
`solver { }`.  Silently ignoring it would let an author tune a number that
never reaches the solver.  So `choupoBatch`, `choupoSemiContinuous` and `choupoCtrl` **announce a
present-but-unread `solverDict` by name**, state what it cost (nothing —
the run continues on the defaults), and carry on; the steady binary does
the same for a transient `timeStepping` key it will not use.  Same posture
as the unread-dict-keys announcement: *a declared value that nothing reads
is a result you did not compute.*

Alternatives B (one home for all the binaries) and C (move only the
adaptive error tolerances) were scoped with file-and-line evidence and
**not** taken — both change the grammar of existing cases to buy tidiness,
and the four-home story is teachable as long as it is written down, which
this section is.  Revisit only if a concrete case proves it is not.

## Materialising `0/` — `bin/choupo-init0`

You author the DOMAIN INLETS (and any recycle-tear seed, `solverDict
tearStreams`); the tool writes every remaining stream file by explicit
propagation, announced and inspectable:

```
bin/choupo-init0 <caseDir>            // writes the missing 0/ files
bin/choupo-init0 <caseDir> --force    // regenerates existing internal/outlet estimates
```

Rules: an inlet file is never touched; an unseeded recycle is a hard error
naming the file to author; `incomplete 0/ + choupoSolve` stays FATAL — this
tool is the sanctioned way out.

**In the browser app** the same engine path is **File > Complete 0/** (it runs
`choupoSolve -init0` in WASM, no `--force`): it adds only the missing files to
the open case, lists and logs each one it generated (marked *generated* in the
Case tree), keeps every file the case already has, and refuses a recycle with
no seed exactly as the tool does.  When `0/` lacks only outlet or interior streams the app does it by itself on Run (or when files are applied from an AI answer), announced in the Log and a notification that list every file, with no dialog and no refused run; a missing feed or a recycle with no seed is refused by name.  Download the case `.zip` afterwards to keep the generated files.

**It materialises the INTERIOR half too** (2026-09-07). A state directory is a
restartable snapshot, so a unit that *reads* an interior gets one written at
`0/internalStates/<SECTOR>/<unit>` beside the stream files. What lands there is
the unit's **own** seed — the guess it would otherwise have made in silence,
moved onto disk where you can read it, edit it and own it — never a better one
chosen for you. A unit that reads no interior gets **no** file, and the run
reports the count either way — the line counts FILES, and says which zero it
is, because the two zeros mean different things:

```
[init0] interiors: 1 written, 0 kept
[init0] interiors: 0 written, 0 kept -- no unit here starts from a declared interior
[init0] interiors: 0 written, 0 kept -- the unit(s) named above read one and
        publish no seed yet
```

A unit type that reads an interior but has not published its seed yet is named
on its own line rather than skipped in silence; it goes on seeding itself at
run time, and says so.

## Validating a case without running it — `bin/choupo-lint`

The companion to `choupo-init0`, and the cheap step in the authoring loop
(write → **lint** → fix → run).  It runs the whole load-and-compose path —
dict grammar, thermo package (every component resolved), flattening the sectors
(all topology cabling), the `0/` completeness contract, tear resolution —
plus the checks a run only surfaces mid-execution (unknown unit type,
duplicate unit names, two producers of one stream), then stops before
anything solves or writes.  Strictly read-only.

```
bin/choupo-lint <caseDir>     // exit 0 = will run as declared; 1 = findings; 2 = load refusal
```

It also prints the topology-inferred stream ROLES (no producer → INLET;
producer+consumer → INTERNAL; producer only → OUTLET, tears flagged) so you
can confirm the graph says what you think it says before spending a solve.
A case shipping its own `code/` gets a warning, not a refusal, for types
only `bin/buildCode`'s case-local binary registers.

## Declaring a UTILITY CIRCUIT (`utilities` in the flowsheetDict)

A plant that models its cooling water as an explicit pair of streams puts that
water into its own material balance — and a cooling-water flow is typically
one or two orders of magnitude larger than the process material, so the
plant-level closure stops being a statement about the process.  Measured on
`tutorials/plant/ammonia02_full_plant`: the cooling water is **99.2 % of the
mass in the balance**, so a 1 % loss of syngas would move the reported closure
by 0.008 % — invisible at the four decimals the report prints.

A case may therefore DECLARE that a pair of boundary streams is an auxiliary
circuit.  The block is TOPOLOGY, so it lives in `system/flowsheetDict` beside
`units ( ... )` — not in `0/<stream>` (that is state, and it is rewritten in
`converged/`) and not on a unit port (a stream is an EDGE; declaring its role
at one endpoint is the producer rule replaced on 2026-09-07):

```
utilities
(
    {
        name     CW1;                              // this circuit's name
        service  coolingWater;                     // data/standards/utilities/<service>.dat
        supply   cw;                               // the stream entering the plant
        return   cwOut;                            // the stream leaving it
        note     "closed cooling-water circuit";   // OPTIONAL, free text
    }
);
```

What it changes, and what it does NOT:

* `reports/balances/massBalance.csv` gains rows — one per circuit, a
  `PROCESS_TOTAL` and a `process_closure_pct`.  `TOTAL` and `closure_pct` do
  not move: they are still the TOTAL scope, over every boundary stream.
* the run ANNOUNCES how much mass was excluded and what share of the total it
  was, so the narrowing is seen and never discovered.
* **nothing else.**  The separation is PRESENTATION, never validation scope:
  the per-unit balances, the element balance, the energy balance and every
  explicitly modelled boundary keep covering all streams, utilities included.

Absent the block, a case behaves exactly as before.

The criterion is *"transfers matter across the process boundary"*, never
*"contacts the process"* — and the engine checks it rather than taking your
word: the declaration REFUSES by name when `supply` and `return` are the same
stream, when a stream is claimed by two circuits, when `service` is not a
record in the utility catalogue, when `supply` is not a plant boundary inlet
or `return` not a plant boundary outlet, when the two ends are not one unit's
utility side, and when the pair does not conserve component-wise.

That last refusal is about the DECLARATION, not about your plant.  A cooling
tower with makeup, evaporation, drift and blowdown is perfectly legitimate and
simply does not conserve across two streams: model those streams explicitly
and they stay in the process material balance, where they belong.  There is no
`reason` key — the claim is verifiable, and the engine verifies it, so prose
would be friction rather than rigour; `note` is offered and never required.

## The sequential-plan contract (tears + declaration order)

The solver executes the units **in the order you declare them** — it never
reorders.  The engine detects material cycles itself; what you declare is the
**cut**: which stream the recycle iteration tears.  The contract, enforced
before anything runs (both by `choupoSolve` and `choupo-lint`):

* every material input must be a **domain inlet**, an **output of an EARLIER
  unit**, or a **declared tear**;
* every declared tear must point **backwards** (consumer declared before its
  producer) and close a **real cycle**.

Violations refuse with a named, remedy-bearing finding: `MISSING TEAR` (shows
the cycle and the `tearStreams` line to paste), `INVALID ORDER` (shows a valid
declaration order to paste), `FORWARD TEAR` / `OFF-CYCLE TEAR` / `UNKNOWN
TEAR` / `INLET TEAR` (a tear that cuts nothing real).  A valid recycle plan is
announced: `[plan] material recycle: tear 'recycle' cuts mixer -> reactor ->
separator -> split --recycle--> mixer`.  A recycle that does not converge
exits **1** and `converged/` is not written.  The tear's initial guess lives
in its `0/` file, like any other stream.  Declare `tearStreams` in
`system/solverDict` (the numerical home); the flowsheetDict is still read for
older cases.

## A README number that quotes a run carries a marker (DEV.md 4c C447)

A tutorial's `README.md` is the first text a student reads, and the golden
(`expected`) pins what the RUN prints, not what the prose says.  So a README
number that quotes the run is written with an HTML comment directly after it
(invisible when rendered) naming the row of the case's `expected` it comes
from, the first three columns of that row:

```
V/F = **0.7685**<!--golden: kpi flash02 V_over_F-->
conversion 50.75 %<!--golden: kpi cstr01 X_limiting *100-->
```

`*F` multiplies the row (a unit change), `+O` adds after it, `&` sums two rows,
`&-` subtracts, and a first word `@steady/flash/flash01_x` reads a sister
case's `expected`.  `bin/curate/check_readme_numbers.py` (gate
`readme-numbers-gate`, every mode) fails when a marked number does not round to
its row at the digits written, when the row is gone, or when a marker is not
directly after a number.  A moved golden row therefore fails the README it
feeds.  A number that is NOT the run's (a paper's value, a hand calculation, an
input) carries no marker and is not checked; a number the golden does not hold
(a log line, a probe) cannot be marked and is read, not gated.

### The same for a case's header (DEV.md 4c C520)

The header of a case -- the `description` and comments of `system/controlDict`
and the leading comments of `system/flowsheetDict` -- quotes the run too, and
`column10_flooding` described a feed and a flood the golden never held.  The
same marker works inside a dict comment:

```
//  the worst tray runs at 112.6 %<!--golden: kpi column10 floodApproach_max *100-->
```

`bin/curate/check_header_numbers.py` (gate `header-numbers-gate`, every mode)
holds each marked header number to its row with the grammar above, and pins,
per case, how many UNMARKED header numbers look like results and tie to no
golden row or input (`bin/curate/header_numbers_debt.tsv`, a ratchet that may
only shrink; `bin/curate/header_numbers.py --case <name>` lists a case's
numbers by class).  Mark a number to silence it, or correct the header, then
re-pin with `check_header_numbers.py --write`.
