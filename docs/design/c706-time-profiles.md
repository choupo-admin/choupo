# C706: the per-instant bed profile, and the two requests that ride with it

Design only.  Nothing in the repository was changed, compiled or committed.
Read on tree `19ea6a9746` (the cited files are unchanged since `76c7d5512a`);
engine binary `build/linux64Gcc/choupoBatch` of 2026-12-25 18:25, newer than
the last commit under `src/` (`1b13731a42`, 12-24).  Scratch runs under
a scratch copy (`b30`, `b30s`, `e3`,
`b12`).  The reach figures of section 4 come from calling
`bin/curate/reach.py::reach()` on file lists of this tree, not from
`bin/integrate --plan` on a branch (there is no branch yet).

## 1. Bad news first

1. **The defect is real, reproduced and now instrumented.**  A clean copy of
   `tutorials/batch/adsorber/batch30_bed_correlations` (from `git archive`),
   `choupoBatch`, exit 0, 5.5 s.  The log says (line 144)

       [fixedBedAdsorber 'bed'] axial profiles: <t>/bed.profile every writeInterval = 100 s (columns z, c_i, q_i)

   After the run: 42 time directories `100/ ... 4200/` plus `0/`;
   `find . -name '*.profile'` returns `./0/bed.profile` alone; each `<t>/`
   holds `internalStates/bed` and nothing else.  `strace` of the same run:

       mkdir("100")                                   <- the unit
       openat("100/bed.profile", O_WRONLY|O_CREAT|O_TRUNC)
       mkdir(".../.tmp_100"); mkdir(".../.tmp_100/internalStates")
       openat(".../.tmp_100/internalStates/bed", O_WRONLY|...)
       unlinkat(4, "bed.profile"); rmdir(".../100")   <- the writer
       rename(".../.tmp_100", ".../100")

   and the same pair `openat("<t>/bed.profile")` / `unlinkat("bed.profile")`
   for every later instant.
2. **The file:line in the backlog row is the wrong function.**
   `SolutionWriter.cpp:645-647` is the STEADY writer (`writeInstant`).  The
   one that erases the profile is `writeDynamicInstant`,
   `src/io/SolutionWriter.cpp:826-827`.  The defect is also not new on
   2026-12-13: `docs/design/fixed-bed-numerics-c375.md` section 2a describes
   it (then at `:811`), and the gate arm that found it was written to assert
   `0/` only and to say so in a comment
   (`bin/curate/check_fixed_bed_scheme.py:67-70, 365-372`).
3. **It is not a breach of "`<t>/` restartable".**  The settled contract
   already excludes the bed: a vessel whose state is more than its holdup
   ("a bed profile") writes `notRestored` and its restart is REFUSED
   (`docs/architecture/settled-contracts.md:94-98`;
   `FixedBedAdsorber.H:238-241`; the record written at `100/internalStates/bed`
   says it).  What is broken is narrower and plainer: **a run announces a
   file it does not leave.**  The profile alone could not restart the bed
   anyway (section 3.3).
4. **The architecturally right fix needs a full sweep under today's plan
   rules; a correct smaller one does not.**  Measured with `reach()`:
   any diff touching `src/io/SolutionWriter.{H,cpp}`,
   `src/applications/choupoBatch/main.cpp` or
   `src/unitOperations/batch/BatchUnitOperation.H` returns `FULL`; a diff of
   `FixedBedAdsorber.{H,cpp}` alone returns 17 cases, no sweep (section 4).
5. **The announcement is also wrong about the cadence.**  "every
   writeInterval" is false in at least five shipped cases, where the default
   cap of 100 directories keeps every second write point (batch20, batch21,
   batch22, batch24_tsa_until_css, batch31: 120 or 144 write points,
   `choupoBatch/main.cpp:540-563`).
6. **E3 is a defect, and it has a shipped victim.**
   `batch12_adsorber_refused_P`, the refusal lesson for an inconsistent
   declared pressure, is refused today for a different reason (no isotherm
   record), hidden by `.expect-nonconvergence`, since commit `a682afa0e4`
   (section 6).  Its cause sits in `src/thermo/`, which this lote may not
   touch.
7. **E2 is not an error in the integrated equations.**  The KPI is honestly
   named `deltaP_first_to_out_Pa`; the model has no pressure node at the inlet
   face (the inlet is an imposed flux).  E2 adds numbers, it corrects none
   (section 5).
8. **The unit still rewrites the tracked `0/<unit>.profile` on every run**
   (19 tracked files in 17 cases; C375 section 2b).  This design keeps that
   byte-identical and does not fix it.
9. **Profile IO fails in silence** (`FixedBedAdsorber.cpp:2705, 2708`:
   `if (ec) return;`, `if (!f) return;`).
10. **Nothing in the GUI reads the profile yet**, and the page of C705 will
    receive 60 profiles, not 120, unless its case declares
    `solutionControl { interval 35.5; }` (section 3.4).

## 2. The cause

Two writers of one directory, in the wrong order.

* The unit writes its own file into `<t>/`, by a path relative to the
  working directory, from its clock note:
  `FixedBedAdsorber::noteTimeAdvanced` (`FixedBedAdsorber.cpp:2758-2770`)
  calls `writeProfile_(t)` (`:2699-2744`: `create_directories(formatTime(t))`,
  then `<t>/<name>.profile`).
* The driver calls that note BEFORE it writes the snapshot of the same
  instant, in all three loops of `choupoBatch/main.cpp`: fixed step
  `noteAdvanced(t)` `:1707` then `writeSnapshot(t)` `:1727`; independent
  integration `:2253` then `:2254`; adaptive `:2462` then `:2468`.
* `writeSnapshot` ends in `solWriter->writeDynamicInstant(...)` (`:1081`),
  which builds `.tmp_<t>/`, then `fs::remove_all(instDir)` and
  `fs::rename(tmpDir, instDir)` (`SolutionWriter.cpp:826-827`).  The
  directory the unit wrote into is deleted and replaced.
* `0/` survives only because the driver never publishes it
  (`main.cpp:1063`, `std::abs(t) > 1.0e-9`).

**Who else.**  `SolutionWriter::formatTime` has one caller outside the
writer (`FixedBedAdsorber.cpp:2702`); a search of `std::ofstream` and
`create_directories` over `src/unitOperations`, `src/dynamicDriver` and the
three time-integrated mains finds no other unit writing into a time
directory (`BatchReactor` writes `sensitivity.csv`, `rateOfProduction.csv`,
`pathFlux.csv` at the case root; the drivers write `trajectory.csv` and
`reports/`).  `DynamicDriver.cpp:1403` calls the same `writeDynamicInstant`,
and none of its units writes beside it.  **One unit suffers it; 17 cases.**

## 3. The fix

### 3.1 Recommended now: the unit writes into the instant AFTER the driver has published it (one file pair)

Owned files: `src/unitOperations/batch/FixedBedAdsorber.H`,
`src/unitOperations/batch/FixedBedAdsorber.cpp`.  Nothing else in `src/`.

* Split `writeProfile_(t)` into `std::string profileText_(scalar t) const`
  (the body of `:2709-2743` into an `ostringstream`, same stream defaults,
  so the text is byte-identical) and `writeProfileFile_(dir, text)`.
* `noteTimeAdvanced(t)`: first `flushProfiles_()`; then, where it writes
  today (`:2767`, under `dirDue_` and the unit's own `nextProfile_` clock):
  if the driver will publish this instant (`std::abs(t) > 1.0e-9`, the same
  test as `main.cpp:1063`), keep `(formatTime(t), profileText_(t))` in
  `pendingProfiles_`; otherwise write `0/<name>.profile` at once, exactly as
  today.
* `flushProfiles_()`: for each pending instant, write `<t>/<name>.profile`
  ONLY IF `<t>/internalStates/<name>` exists, i.e. the writer published that
  directory; if not, one `WARNING` on stderr naming the instant, and no
  directory is created (the C471 invariant "a directory never holds that
  file alone", now checked instead of assumed).  No `create_directories`
  for t > 0.
* `energyRecords(tEnd)` (`:2935`, non-const, called once for every unit at
  campaign end, `main.cpp:3076`) starts with `flushProfiles_()`: the last
  instant.
* The announcing line (`:1543-1546`) says what is true: `<t>/<name>.profile`
  in every `<t>/` the run writes (the `solutionControl` cadence), not "every
  writeInterval".  The header comment `FixedBedAdsorber.H:192-195` likewise.
* A failed write warns once instead of returning in silence.

Why this is sound: in every loop the next call the driver makes to the unit
after `writeSnapshot(t_k)` is a `noteTimeAdvanced` (the next committed
step) or, after the last instant, `energyRecords`.  The rendered text is
taken at the same call as today.  About 30 lines.

What it must preserve (and the evidence in section 9 checks): every byte of
`trajectory.csv`, of each `<t>/internalStates/<unit>`, of `solution.log`
apart from its wall-clock stamps, of the result block (KPIs, ledger), of the
tracked `0/<unit>.profile`; stdout apart from the one announcing line.  The
change reads `y_` and writes a file; it touches no state.

What it does not give: atomic publication.  The profile lands one driver
call after its directory, and a run that dies between loses the profile of
its last published instant.  The gate of section 7 holds the order.

### 3.2 Named, not done here: ONE writer (its own slice, when a lote sweeps)

The structural cause is two writers.  The end state is that the writer
publishes everything of the instant:

    // BatchUnitOperation.H
    struct InstantFile { std::string leaf; std::string text; };
    virtual std::vector<InstantFile> instantFiles(scalar t) const { (void) t; return {}; }
    // SolutionWriter.H: one defaulted parameter, written into .tmp_<t>/ before the rename
    void writeDynamicInstant(..., const ThermoPackage& thermo,
                             const std::vector<InstantFile>& unitFiles = {});

with `choupoBatch/main.cpp:1066-1081` collecting `unit->instantFiles(t)`,
and `setDirectoryDue`, `dirDue_`, `nextProfile_` and the pending buffer
deleted.  Atomic, fsynced under `flushEach`, on `caseRoot_` instead of the
working directory, one clock.  Its outputs are the same files as 3.1, so the
gate does not change.  It is NOT recommended as the first slice because the
plan calls it a full sweep for a file no golden reads (section 4), and
CLAUDE.md section 2 says to fix the plan or choose the diff whose plan is
true, never to launch and justify.

Rejected: the writer keeps files it did not write (a stale profile of an
earlier run would survive for ever, and it is the same shared path); a
profile under `reports/` (the contract puts a field over a coordinate of the
equipment in the state view, `settled-contracts.md:2241-2246`).

### 3.3 Restart semantics

The profile is a RESULT.  It is not read back by anything
(`0/<unit>.profile` is opened only by `refuseMisfiled`'s text probe,
`InternalStateIO.cpp:131-138, 699-719`).  A bed's restart stays REFUSED
through `notRestored`, unchanged.  The profile could not restart the bed
alone: the unit's state vector also carries the ledger rows beyond
`inOffset_()` (inlet and outlet integrals, the breakthrough sampler, the
wall-heat row), and the profile prints 10 digits.  A restartable bed means
an `axialProfile {}` block in `<t>/internalStates/<unit>` with the ledger,
read by `initialise`: a design of its own (slice R, section 9).

### 3.4 Disk cost, cadence, grammar

No new keyword.  The profile rides the directory cadence that exists
(read the `choupo-record` skill first: one quantity, one home):

    solutionControl
    {
        write     true;    // default; false: no <t>/ at all, hence no profile (announced)
        interval  35.5;    // optional [s], a whole multiple of writeInterval;
                           // absent: every write point up to 100 directories
    }

Backward compatible: no key added, none changed.  Cost, estimated as
header + cells x columns x 13 bytes (not measured: no profile at t > 0
exists today):

| case | cells x columns | per profile | directories | added |
|---|---|---|---|---|
| batch13, batch30 | 100 x 4 | 5.3 kB | 42 | 217 kB each |
| batch19 | 100 x 4 | 5.3 kB | 30 | 155 kB |
| batch29 (two beds) | 100 x 4 | 5.3 kB | 20 | 208 kB |
| batch20, 21, 22, 31 | 25-30 x 5-6 | 2.1 kB | 60 | 120 kB each |
| batch23, batch24_tsa_until_css | 25 x 6 | 2.1 kB | 72 | 145 kB each |
| batch14 (largest profile) | 200 x 4 | 10.5 kB | 8 | 84 kB |
| the 17 cases together | | | | about 2 MB |

Bounded by construction: at most 100 directories by default, so
100 x nCells x columns x 13 B (1000 cells, 6 columns: 7.8 MB).  All of it
under `<t>/`, gitignored (`.gitignore:58-81`).

For C705 (EduTools lane, not this slice): batch31 writes 120 intervals of
35.5 s, the default cap keeps every second one, so the page gets 60
profiles for 121 trajectory rows.  The page's case declares
`solutionControl { interval 35.5; }` to get 120.

## 4. Reach

**Cases whose published outputs change: 17** (all under
`tutorials/batch/adsorber/`): batch13, 14, 15, 16, 17, 18, 19, 20, 21, 22,
23, 24_blowdown_inert, 24_tsa_until_css, 25, 29, 30, 31.  Each gains one
file `<t>/<unit>.profile` per bed per time directory (19 beds: batch17 and
batch29 have two) and one changed stdout line.  No other shipped case has a
`fixedBedAdsorber`.  The twelve cases whose manifest pins the whole
catalogue (11 steady, props and plant cases with 674 component pins, plus
packedAbsorber95 with 657) are `choupoSolve`/`choupoProps` cases: untouched.

**Golden rows that move: none.**  The 17 goldens hold 1100 `kpi` and 169
`ledger` rows and no other kind; both are read from the result block.  No
row kind of the corpus (`kpi diag equipment layout stream utility boundary
batch source csv ledger aad verdict panel closure`) reads a time directory:
`bin/runTests` reads the result block, the engine's CSVs and, per case,
`trajectory.csv`'s shape (`:10139-10152`).

Who could see a new file in `<t>/`, read one by one:

| reader | file:line | sees it? |
|---|---|---|
| restart reader | `InternalStateIO.cpp:968-1000` (`readHoldups`), `:699` (`refuseMisfiled`: text without `recordType internalState` is skipped) | no; a bed's `<t>/` renamed `0/` is refused first by `notRestored` |
| orphan-stream check | `DynamicDriver.cpp:226-255` | only `choupoCtrl`/`choupoSemiContinuous`; a bed runs only under `choupoBatch` |
| `check_time_integrated_layout` | arm (a) `:403-476` reads `0/` and applies the orphan rule to the dynamic apps only; arms (d)-(g) use unsteady02, batch01, dryer01 | no |
| `check_batch_dense_output` arm (f) | `:274-290` (batch20: every directory holds `internalStates/`) | stays green; tightened in section 7 |
| `check_fixed_bed_scheme` PROFILES | `:352-372` (asserts `0/` only) | stays green; tightened in section 7 |
| `check_feed_switch` | `suite_lanes.txt:137` (runs a bed case in a slot copy) | writes land in the copy, as today |
| `propertyManifest` | pins catalogue INPUTS | no |
| git | `<t>/` ignored; `0/<unit>.profile` tracked and byte-identical | no |
| WASM worker | `gui/public/workers/solverWorker.js:463-475` harvests every file under a numeric directory | yes: carries it |
| GUI scrubber parser | `gui/src/case/dynamicInstants.ts:199-212` to `streamStateSpec` (`toGraph.ts:1422-1426`, returns null on text that is no stream) | dropped, as `0/bed.profile` is dropped today |
| GUI Case tree | `solverWorker.js:519-545`, raw text, at most 200 directories | yes: the road C705 A4 reads (`runResult.instantTree.files["<t>/bed.profile"]`); message grows by under 1 MB |
| `gui/src/case/glassBed.ts:36, 271-285` | `profile: null`, `profileStatus` "awaiting C706" | unchanged until A4 |

The profile reaches the browser only after `make wasm-gui` (Main, after
landing).

**What the plan would walk** (`reach()` on the recommended slice: the two
`src` files, the two gate scripts, `docs/ai/case-layout.md`,
`docs/ai/unit-ops.md`, `docs/theoryGuide.tex`, `BRAIN.md`, `BACKLOG.tsv`):
17 cases (the list above), 87 gates (among them `check_fixed_bed_scheme`,
`check_batch_dense_output`, `check_internal_states`, `check_build_fresh`,
`check_compile_clean`, `check_wasm_dialect`, `check_brain_fresh`,
`check_backlog`), the generators `codeMap`, `gateManifest`,
`unitAcceptanceDocs`, `aiStartBundle`, `theoryBibliography`; no `gui/`
file, so no `--gui`; `FULL []`; nightly-deferred `check_gate_selftest`,
`check_proofs`.

For comparison, `reach()` on the one-writer files, each alone:
`SolutionWriter.cpp` "registers no type, and its header is included by
src/applications/choupoBatch/main.cpp (+2 more) ... a shared path";
`choupoBatch/main.cpp` "is a binary's main: it reaches every case of that
binary"; `BatchUnitOperation.H` "is included by
src/applications/choupoBatch/main.cpp, which registers no type -- a shared
path".  All three: FULL.

## 5. E2: the pressure drop from the inlet face, and as a trajectory column

**As implemented today** (`flowModel ergun`).  The pressure is derived at
cell centres, `P_j = R T_j sum_i c_ij` (`pressureCell_`,
`FixedBedAdsorber.cpp:1831-1837`).  An interior face velocity is the signed
Ergun root over one cell (`:2123`); with `g = |dP|/distance`,
`a = k.viscous`, `b = k.inertial` from
`ergun::coefficients(eps, phi d_p, mu, rho)`,
`u = 2g / (a + sqrt(a^2 + 4 b g))` (`:1886-1895`).  The outlet face is the
same law over the HALF cell from the last centre to `P_out` (`:2138-2139`).
The inlet face is an imposed flux, `u_0 = u`, `N_i = u c_in,i`
(`:2104-2106`): no pressure is defined there.  The KPI
`deltaP_first_to_out_Pa = P_1 - P_out` (`:3663`) therefore spans
`L - dz/2`.  `trajectoryExtras` (`:3573-3600`) carries no pressure.

**Corrected** (the mirror of the outlet half cell, with the feed gas):

    P_in     = P_1 + (dz/2) (a_in u + b_in u^2)
    a_in, b_in = ergun::coefficients(eps, phi d_p, mu(T_feed, y_feed), rho_feed),  rho_feed = sum_i c_in,i M_i
    deltaP_bed = P_in - P_out

On the reference (batch31, 30 cells): 206.6 Pa/m x 0.5 m / 60 = 1.72 Pa;
101.572 + 1.72 = 103.29 Pa, against 103.3 by hand.  One private function is
the home; the KPIs `P_inlet_face_Pa` and `deltaP_bed_Pa`, the two trajectory
columns of the same names and the holdup `extras` read it.

To be said in the Theory Guide with it: `P_feed` only fixes the molar flux
`u c_in`; the bed's inlet sits at `P_in` (100 103 Pa on the reference
against a declared 100 000), a difference of 0.1 % in the gas density the
flux is priced at.

**Golden rows that MOVE: none, provided `deltaP_first_to_out_Pa` and the
three cell pressures are kept** (the name is honest; C705 section 5 says
the same).  Rows ADDED at `--record`: two `kpi` rows per Ergun bed, 22 rows
in 11 cases.  Estimates (uniform gradient, x N/(N - 1/2); the hot-purge and
cyclic cases are rougher):

| case | cells | `deltaP_first_to_out_Pa` today | `deltaP_bed_Pa` (estimate) |
|---|---|---|---|
| batch16 | 100 | 106.120 | 106.65 (+0.50 %) |
| batch17 (`ergun`) | 25 | 8.514 | 8.69 (+2.0 %) |
| batch18 | 25 | 92.420 | 94.31 |
| batch20 | 25 | 101.623 | 103.70 |
| batch21 | 25 | 70.372 | 71.8 |
| batch22 | 25 | 96.323 | 98.29 |
| batch23 | 25 | 63.942 | 65.2 |
| batch24_tsa_until_css | 25 | 62.640 | 63.9 |
| batch31 | 30 | 101.572 | 103.29 (+1.7 %) |
| batch24_blowdown_inert, batch25 | 25 | 1.5e-11, -2.1e-4 (bed at rest) | the same, if the feed is closed at the end |

The trajectory header of those 11 cases gains two columns; no adsorber
golden has a `csv`, `batch` or `panel` row, so nothing moves there.  The
eight recorded fixtures `gui/tests/fixtures/c705_*.json` and the page's
gauge (which reads `deltaP_first_to_out_Pa` and prints "half a cell short")
change when the page switches to `deltaP_bed_Pa`: that is `gui/`, hence
`--gui`, and the EduTools lane.  The announced estimate
`corr_deltaP_Ergun_Pa` under `constantVelocity` (C705 section 5) adds rows
to the constant-velocity cases that declare a particle (batch30).

**Its own slice: yes.**  Slice 1 moves no number; E2 publishes new ones
(golden rows, a Theory Guide equation, a one-number check across KPI, last
trajectory row and gauge, fixtures).  Open in it: which gas the inlet face
is priced with (feed at `P_feed`, as above and as the hand value, or feed
composition at `P_1`); the difference is 0.1 % of 1.7 Pa.

## 6. E3: a case-local identity with a catalogue name

**Reproduced.**  Copy of batch30; `constant/adsorbents/zeolite13X_beads.dat`
renamed `zeolite5A.dat` with `name zeolite5A;`; the case-local
`constant/parameters/` removed; `adsorbent zeolite5A;` in the flowsheet.
`data/standards/parameters/adsorption/equilibria/zeolite5A/CO2.dat` exists.
Exit 2:

    [overlay] adsorbent 'zeolite5A' from case-local .../constant/adsorbents/zeolite5A.dat (isotherms from the standards catalogue)
    ERROR: fixedBedAdsorber 'bed': operation.kLDF.k lists 'CO2' but adsorbent 'zeolite5A' carries no isotherm record for it (data/standards/parameters/adsorption/equilibria/zeolite5A/, or the case-local constant/parameters/adsorption/equilibria/zeolite5A/ overlay)

**Cause.**  `AdsorbentRegistry::byName`
(`src/thermo/adsorbent/AdsorbentRegistry.cpp:144-184`) serves a case-local
identity first and, when the case carries no local equilibria, attaches
`standardsEquilibriaDir() / name` (`:178`).  That root is a static string
set ONLY by `loadFrom` (`:86`).  `choupoBatch` does not preload the adsorbent
catalogue; the unit loads it only when `byName` THROWS
(`FixedBedAdsorber.cpp:64-98`, the same in `BatchAdsorber.cpp:55-88`), and
with a case-local identity it does not throw.  So the root is the empty
string: `strace` shows `newfstatat(AT_FDCWD, "zeolite5A") = ENOENT`, a path
relative to the case.  `attachEquilibria` returns on a missing directory
(`:64`), the adsorbent has no isotherm, and the announcement was printed
before anything was found.  Under `choupoSolve`, `choupoCtrl` and
`choupoSemiContinuous` the registry is preloaded (`choupoSolve/main.cpp:644`,
`DynamicDriver.cpp:460`) and the same case layout works.

**Verdict: a defect, not a rule.**  The fallback is the registry's declared
behavior (`AdsorbentRegistry.H:46`), it is announced as taken, and it
cannot work in `choupoBatch`.

**Shipped victim.**  `batch12_adsorber_refused_P` promises in its header
"declared P inconsistent with n*R*T/V"; it prints the E3 message instead
(scratch run, `batchAdsorber 'adsorber': ... carries no isotherm record`).
With `CO2.dat` put back under its `constant/parameters/` the same copy
prints the promised refusal.  The local record was deleted by commit
`a682afa0e4` (C413 slice 3d, identical copies re-pointed to the catalogue);
`.expect-nonconvergence` accepts any non-zero exit, so the suite stayed
green.  Two more cases have an identity without local equilibria and are
not affected: batch16 (`inertPacking`, no catalogue isotherm) and batch29
(`zeolite13X.dat` is an unused leftover; its beds use `henrySorbent`).

**Fix, its own slice, in a lote where `src/thermo/` may move.**  In
`byName`'s overlay branch, resolve the standards root when it is empty,
with ONE home for the `CHOUPO_HOME`/walk-up lookup now copied in the two
units; print "isotherms from the standards catalogue" only when that
directory gave a record, otherwise name the two paths looked at.  Reach:
expected FULL (the file registers no type; not measured); true reach is
batch12's message.  A unit-side remedy (load the catalogue before `byName`
in both units) stays out of `src/thermo/` but changes an announced line in
every adsorber case and was not measured against the pin ledger: not
proposed.  Until then C705's page carries local equilibria, as batch31
does.  Evidence that closes it: batch12 prints its header's sentence, and a
gate holds that (a refusal case's marker naming the sentence it must
print; today the marker is empty, which is how this hid).

## 7. The gate

**The defect it names.**  A run announced `<t>/<unit>.profile` and left it
in none of its time directories; the arm that found it in November was
written to assert `0/` only.

**What it reads.**  The output of a run the gate already makes, in two
existing arms (no new gate, no new lane line; `suite_lanes.txt:392` stays
PAR, the dense-output gate keeps its lane):

* `check_fixed_bed_scheme`, arm PROFILES (`:352-372`): batch29 at 25 cells,
  two beds, constant velocity, a feed event at t = 2 s.
* `check_batch_dense_output`, arm (f) (`:274-290`): batch20, Ergun and
  thermal (columns `P` and `T`), cadence 2.

Both call one pure function in a new small module `bin/curate/bed_profiles.py`
(not `gatekit.py`, which every gate imports and would widen the reach):

1. every directory `solution.log` lists holds `<unit>.profile` for every
   bed of the flowsheet;
2. no `*.profile` sits in a numeric directory `solution.log` does not list,
   `0/` aside (a profile alone in a directory the cadence skipped);
3. each profile has `nCells` rows of the header's width, first `z = dz/2`;
4. ONE NUMBER: the last row's `c_<i>` equals `c_out_<i>` and the mean of
   `q_<i>` equals `qbar_<i>` of the trajectory row at the same t and of
   `extras` in `<t>/internalStates/<unit>` (they are one computation,
   `FixedBedAdsorber.cpp:3581, 3593-3598`), to 1e-8 relative with an
   absolute floor (the profile prints 10 digits);
5. the stdout announces the path, and the number of profiles per bed equals
   the number of lines of `solution.log`.

**Sabotage.**  (a) Without a build, between the run and the check (the trap
recorded in `settled-contracts.md:2247-2249`): in the probe copy delete one
`<t>/<unit>.profile`, add a row to another, change one `q`; the function
must name each (checks 1, 3, 4).  Kept in the arm as its teeth, as arm (h)
of the dense-output gate does.  (b) The engine itself: **today's binary is
the sabotage**.  The new arms run against the current build must fail with
"42 of 42" style findings before slice 1 exists; that run is the first
evidence of slice 2.  (c) By hand once, with a build, outcome recorded in
the docstring: drop the `flushProfiles_()` of `energyRecords` (the last
directory must be named); then `make all` after restoring.

Not built: a corpus-wide "announced, hence written" reader over the walk's
cache.  One code path writes the file; two arms with different columns and
cadences cover it (MinMax).

## 8. Documentation owed

Slice 1 repairs an announced output; it adds no capability, so rule 3's
four items reduce to the places that state the output:

* Theory Guide, `\label{sec:fixed-bed}` (`docs/theoryGuide.tex:41320`): one
  paragraph on what the run leaves: the profile's columns by mode, z at cell
  centres, the cadence, "a result, not read back"; PDFs rebuilt.
* `docs/ai/case-layout.md:90-100` (the `<t>/` entry) and `:201-205`:
  `<t>/<unit>.profile` beside `internalStates/<unit>`, and that the bed's
  record stays `notRestored`.
* `docs/ai/unit-ops.md:4088-4089`: the file, its columns, the cadence.
* `FixedBedAdsorber.H:192-195` (with slice 1).
* The docstrings of the two gates (the PROFILES paragraph says the profiles
  "are erased"); `generated/gateManifest.json` regenerated.
* `docs/design/fixed-bed-numerics-c375.md` section 2a and
  `docs/design/c705-glass-adsorption-column.md` section 2: the defect marked
  closed, with the right line.
* `BRAIN.md` (row "Dynamic, control, batch", one line in WHAT CHANGED) and
  `BACKLOG.tsv` (C706: E1 done; E2, E3, one writer, restartable bed as
  their own rows).
* Not owed: Tutorials Guide and catalogue (no new case), capability index
  (no new capability), `modelDocs.ts` (the block's Theory link already opens
  `sec:fixed-bed`).  E2 owes the equation of section 5 in the Theory Guide.

## 9. Building slices

| slice | what | owned files | compile | evidence that closes it |
|---|---|---|---|---|
| **S2 first** (Sonnet) | the gate, proven red on today's engine | `bin/curate/bed_profiles.py` (new), `check_fixed_bed_scheme.py`, `check_batch_dense_output.py`, `generated/gateManifest.json` | no | both arms FAIL on the current binary naming every directory; the three no-build sabotages named |
| **S1** (Sonnet) | section 3.1 | `FixedBedAdsorber.H`, `FixedBedAdsorber.cpp` | yes, one `make all` in the worktree | scratch batch30: 42 of 42 directories hold `bed.profile`; S2's arms green; the 17 cases by name under `bin/runTests`: 0 golden rows moved, each `mass_closure_<i>` and claimed energy closure held and reported; `git status` clean after the in-place runs (`0/*.profile` identical); `-Wall -Wextra -Wpedantic` clean |
| **S3** (Sonnet) | section 8 | the docs listed there | no; PDFs | `check_guides_static`, `check_doc_references`, `check_brain_fresh`, `check_backlog`; `generated_artefacts --check` |
| **E2** (designer's section 5, then Sonnet) | inlet-face pressure, KPIs and trajectory columns | `FixedBedAdsorber.{H,cpp}`, the 11 goldens (+22 rows), Theory Guide; then EduTools: gauge and fixtures | yes | 103.29 Pa on batch31 against the hand value; no existing row moved; KPI = last trajectory row |
| **E3** (other lote) | section 6 | `src/thermo/adsorbent/AdsorbentRegistry.cpp`, the two units' lookup, batch12's marker | yes | batch12 prints its header's refusal |
| **W** (when a lote sweeps) | one writer, section 3.2 | `SolutionWriter.{H,cpp}`, `choupoBatch/main.cpp`, `BatchUnitOperation.H`, `FixedBedAdsorber.{H,cpp}` | yes | S2's arms unchanged and green; every time directory of every time case byte-identical |
| **R** (design first, Fable) | a restartable bed: `axialProfile {}` and the ledger in the unit's record | to be designed | | |

Each of S1, S2, S3 is under 60 tool calls.  Main: `make wasm-gui` after S1
lands; then C705 A4 (EduTools) reads the Case-tree channel.

## 10. Open questions, and what a reviewer should attack first

1. **Write-behind or one writer.**  Is a profile that lands one driver call
   after its directory acceptable until slice W?  Attack by reading the
   three loop orders (`main.cpp:1704-1727`, `:2250-2254`, `:2460-2468`) and
   the end (`:3076`): is there a path where a published instant is followed
   by neither a `noteTimeAdvanced` nor `energyRecords` (a `repeat untilCSS`
   stop, a recipe that ends early, a run that throws)?
2. **The reach claim.**  17 cases, 0 golden rows, no sweep, was obtained
   from `reach()` on file lists and from reading the comparator.  Run
   `bin/integrate --plan` on the real branch, and the 17 cases, before
   believing it.  `check_panel` (`:158`) and `check_feed_switch` compare or
   write run trees and were not run here.
3. **The state between the note and the snapshot.**  The text is rendered
   at `noteTimeAdvanced`, before the events of the instant fire
   (`main.cpp:1716-1722`, `:2465`); the trajectory row and the holdup are
   written after.  If an event can change `y_` (not only a parameter), the
   profile and the row disagree at that instant.  Check 4 of the gate on
   batch29 (event at 2 s) decides it; batch19, batch24 and batch25 are the
   other candidates.
4. Is a flat `<t>/<unit>.profile` a legal member of the settled state view
   (streams flat, interiors under `internalStates/`)?  It is an existing
   exception (19 tracked `0/` files), confined to `choupoBatch`.  This design
   does not move it; slice R would.
5. E3: is the registry the right home for the data-root lookup, and should
   `.expect-nonconvergence` carry the sentence the case must print?
6. `startTime` other than 0: the driver then publishes `<startTime>/` over
   the unit's first profile; section 3.1 follows the driver's own test and
   handles it, but no shipped case exercises it.
7. E2: the gas at the inlet face (section 5), and whether `P_feed` should
   become a result under `ergun`.
