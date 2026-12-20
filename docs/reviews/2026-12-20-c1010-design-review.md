# C1010 design review -- a typical heat pump in augmented glass, interactive

Kind: INDEPENDENT REVIEW of `docs/design/c1010-heat-pump-glass-3d.md` at
`b0e93e9316` (branch `design/c1010-heat-pump-3d`).  Date: 2026-12-20.  The
design was read against the code of that commit.  Runs below were made with
the primary checkout's `choupoSolve` / `choupoProps` on scratch copies of the
two cycle cases and of `refEoS03_ammonia_dome` (copies outside the tree;
nothing here is a golden).  The design was not edited.

Verdict: the idea holds and almost every `file:line` of the design is right.
The rescale to 1 kg/s is sound in the engine (measured: no intensive row
moves) but it turns one mislabelled unit of both cases into a number shown
twice with two values, and the slice that does it does not own all the
files that quote the old numbers and has no way to re-record the test
fixtures.  The fluid control is not specified well enough to build.  Three
findings block the build as written (S1-1 to S1-3); nine should change
before the slices are briefed; the rest are notes.

Grades: S1 must change before building, S2 should change, S3 note.

## A. What was reproduced

| claim of the design | review | |
|---|---|---|
| `heatPump01` flowsheet lines 36-77, 42, 53, 64, 65, 76; `thermoPhysPropDict:39-42`; `0/vapourLP:15` | read | equal |
| `expected` rows 17-18, 22, 23, 27, 31-33, 36, 42, 47, 53-66, 59, 64, 67-72 | read | equal |
| README 29-30, 31-34, 49-106, 85 (688.9 K) | read | equal |
| `heatPump02` flowsheet 46-89, 53, 75, 91-112, 99, 22-25; README 26-31, 49-51 | read | equal |
| `heatPumpCycleFacts.ts` 61-66, 72, 85, 96, 120, 128, 174-180, 188-193, 207-223, 239, 278, 312 | read | equal |
| `HeatPumpCycleTool.tsx` 66-73, 189-198, 200-206, 513, 552 | read | equal |
| `HeatPumpCycleTool.tsx` 219-261 (KnobPanel), 254-259, 518-522 | KnobPanel is 218-260, the alert 251-256, `shown` is 522 and `run` 524 | slips of one to three lines |
| `check_lesson_knob_domains.py:194-207` | rows start at 194, 198, 201, 204, 207 | equal |
| kit: `mountGlassLab.ts:22-46`, `modes.ts:14`, `tween.ts:36`, `quality.ts:60-79`, `glass3dParts.ts:48,85`, `throttleScene.ts:37-42`, `Throttle3D.tsx:25,33`, `ThrottleBench.tsx:50`, `webglProbe.ts:9,20`, `glassColumnKnobs.ts:73-89,99`, `glassColumn3d/arrows.ts:6-7`, `ExperimentFrame.tsx:59`, `heatPumpFigures.tsx:44,77-80` | read | equal |
| `Valve.cpp:314-322`, `:234`; `Compressor.cpp:225-241`; `PhaseChanger.cpp:832-833`; `SolverAdapter.ts:47-84` | read | equal |
| `column44.../expected:29,55`; `ammoniaPEQ_baseCase/expected:3048`; `refEoS03.../expected:35,71`; `registry.ts:521`; `theoryGuide.tex:27651`; `eduToolsGuide.tex:1206`; `docs/ai/edutools.md:38`; `tutorials-catalogue.md:329-330`; `coldFromHeatFacts.ts:49` | read | equal |
| "not in the case (`README.md:114-120`): ... motor loss" | those lines do not say it; the run prints an electricity draw of 5.3306 kW for 5.0641 kW of shaft work (`expected:81`, `driveEfficiency 0.95`, `data/standards/utilities/electricity*.dat:41`) | WRONG, finding S2-4 |
| "entropy generated in the compressor 3.263 W/K (23)" | the KPI is J/(mol K) (`Compressor.cpp:175,203`) | WRONG UNIT, finding S1-1 |
| rescale, ammonia: 297.4 / 1084.4 / 1381.8 kW | scratch run with `componentMassFlows { NH3 3600 kg/h; }`: exit 0, `W_shaft_kW` 297.362954, `Q_kW` 1084.394 / -1381.757 (declared point), `massFlow` 1 | equal |
| "nothing intensive moves" | result JSON of the two runs compared key by key: 102 values equal to 1e-9, 48 equal to the old one times 1/0.01703 to 1e-9, 9 round-off rows (below) | holds, with the exceptions of S1-3 |
| the same for water | 157 equal, 80 scaled by 1/0.018015, 14 round-off rows, ONE NEW utility row | holds, with the exceptions of S1-3 |
| `0.8366 x 14.36 / 652.0 = 0.018` | 0.01843 | equal |

Native time of one knob release at the declared point: `choupoProps` on the
dome case 0.09 s, `choupoSolve` on the cycle 0.18 s (wall, laptop idle).

## B. Findings

### S1-1  The rescale makes the compressor's entropy generation one quantity with two values

Evidence.  `kpis_["dS_gen"]` is the MOLAR entropy rise, `s_out_real - s_in`
in J/(mol K) (`src/unitOperations/rotating/Compressor.cpp:175`, printed with
that unit at `:203`).  Both cases publish it in the view `cycle_devices`
with `unit "W/K"`
(`heatPump01_ammonia_cycle/system/postDict:93,107`,
`heatPump02_water_vacuum_cycle/system/postDict:93,107`).  That is true today
only because both cases run 1 mol/s.  Measured on the scratch run at 1 kg/s:
the KPI stays 3.2633231958 (it is in the "equal" set), the view still says
"entropy generated in the compressor, W/K", and the entropy ledger says
`S_gen_W_per_K` 191.62 for the same unit
(`reports/balances/entropyBalance_byUnit.csv`); 191.62 x 298.15 K is the
57.13 kW of the exergy ledger.  The design repeats the wrong unit
(section 2.1, "3.263 W/K (23)") and section 4.4 gives this quantity TWO
homes ("`kpi()` `:72`, ledger") for the cards and the pick card.

Decision proposed.  S1a owns both `postDict` files and changes the view's
unit to `J/(mol K)` (or drops the column and lets the ledger be the one
home).  Section 4.4: entropy generated has ONE home, the entropy ledger
(`ledgerRow`, the decision R3-R5 of C1004 the design itself cites); the
scene never reads `kpi(compressor, "dS_gen")`.  A test in S1a asserts
`ledger S_gen / F_mass` against `dS_gen / M` so the two cannot drift.

### S1-2  The fluid control is not buildable as specified

Evidence.
* Section 1 says the scene is fed by the chapter's run object; section 5.2
  adds a second CASE.  Nothing says whether the cards beside the picture
  (DevicesCard, EnergyCard, the T-s and log P-h figures) follow the fluid.
  If they do not, the picture shows water and the card under it ammonia; if
  they do, `saturationRow`, `saturationFull`, `domePoints`, `runRow` read
  `Gao2023_*.csv` of the ammonia dome case
  (`heatPumpCycleFacts.ts:51-52,143,252,267`) and return null for water.
* `cycleOverrides` writes `eta` and `P_out` with no `occurrence`
  (`heatPumpCycleFacts.ts:211-212`); `heatPump02`'s flowsheet has each key
  twice (compressor 75-76, pump 98-99) and `methodRun` refuses a key that
  matches twice (`gui/src/case/methodRun.ts:137-139`).  The design names
  occurrence 1 for `eta` only; a temperature knob on water must also move
  the PUMP's `P_out` (line 98) or the pump-to-compressor comparison of
  `cold-from-heat` is broken.
* The chapter `cold-from-heat` already runs `heatPump02` as its own run
  object (`coldFromHeatFacts.ts:49`) and its facts read the same unit names.

Decision proposed.  No fluid toggle inside `heat-pump-cycle`.  The scene
component takes a run and a small descriptor (unit and stream names, dial
scales, which knobs are live) and is mounted TWICE: in `heat-pump-cycle` on
that chapter's run (ammonia, five knobs) and in `cold-from-heat` on that
chapter's run (water, no knob in the first slice).  One scene, two chapters,
each number still read from its chapter's one run.  A water knob waits for
S1b and is a slice of its own.

### S1-3  Slice S1a does not own every place the old numbers live, and its acceptance cannot pass as written

Evidence (grep of the tree for the two cases' extensive numbers).

Owned by S1a in the design and confirmed: `0/*` of both cases (4 + 8 files),
both `expected`, both READMEs (heatPump01: lines 7, 20-34, 38-39, 45-47 and
the 32-row table 75-106; heatPump02: 5, 26-37, 43-44),
`gui/tests/heatPumpCycle.test.ts:74-76`,
`docs/tutorials-catalogue.md:329-330`, the Tutorials Guide entries
(`docs/tutorialsGuide-steady.tex:16343-16347, 16404-16408`).

NOT in the design's list:
* `tutorials/props/thermo/refEoS03_ammonia_dome/README.md:10-11`
  ("0.01703 (1 595 949.5 - 511 555.5) = 18.4672 kW") and its copy
  `docs/tutorialsGuide-props.tex:8505`.
* The recorded fixtures: `gui/tests/fixtures/c776_heatpump_base.json`
  (`F_mass 0.01703`), `c776_heatpump_runs.json` (8 named chains),
  `c776_heatpump_corners.json` (32 chains), `c776_coldfromheat_water.json`.
  Their `_comment` says "REAL ENGINE OUTPUT (native, 2026-12-19)"; NO script
  in `bin/` or `gui/` writes them (grep for the file names finds only the
  four test files).  The design lists `heatPumpFixtures.ts`, which is the
  loader and holds no number.
* `gui/tests/coldFromHeat.test.ts:106-108` (42.2, 8.651, 0.1564 W).
* The hand-anchor comment of `heatPump02/expected:123-127` (the design names
  "the hand-anchor comment and row of each `expected`": covered, said here
  because it also names the companion run, finding S2-7).
* Both `postDict` files (finding S1-1).
* The PDFs of the Tutorials Guide (CLAUDE.md section 3: rebuilt).

The acceptance "every extensive row equal to the old one times the flow
ratio to 1e-9" fails on rows the scratch runs show are round-off or new:
* `kpi evaporator Q_sensible_kW` 7.1e-15 -> 2.3e-13 (ratio 32, golden
  `heatPump01/expected:44` with a RELATIVE tolerance 1e-4);
* `boundary global Q_boundary_kW` and `residual_kW` 1.0e-12 -> 5.9e-11
  (ratio 58.78, not 58.72);
* water: the same rows, and a NEW row `utility liquidPump
  power.electricity` (0.00914 kW at 1 kg/s; not printed at 1 mol/s).
Stream `F` moves from the round 0.001 kmol/s to 0.0587199 (ammonia) and
0.0555093 (water).

Decision proposed.  Split S1a in two.  S1a-1 (cases): the `0/` files, both
`postDict` units, `--record`, both READMEs, the dome README, catalogue; the
acceptance compares the result JSON before and after and lists three sets
by name: equal, scaled, and "round-off or new" (each row of the third set
named with its reason; the measured list above is the expected content).
S1a-2 (page): a recorder `bin/curate/c776_heatpump_fixtures.py` that
rewrites the four fixtures from native runs through the overrides of
`heatPumpCycleFacts.ts` (with `--check`, a build-stage entry), the three
test files, the Tutorials Guide and its PDFs.  The 32-corner table of the
README is generated by the same recorder, not walked by hand.

### S2-1  Section 3 of CLAUDE.md: S2 puts the scene in a LIVE chapter, S3 documents it

Evidence.  `heat-pump-cycle` is live (`registry.ts:515-521`).  S2 mounts the
scene at `HeatPumpCycleTool.tsx:552`; the Theory Guide paragraph, EduTools
Guide, `docs/ai`, catalogue and PDFs are S3.  Between the two landings a
user sees a capability with no document, which is what "in the same slice"
forbids.  S3's list also omits the capability index (section 3 names it
beside the `docs/ai` file).

Decision proposed.  S2 builds the scene, its tests and its stills but does
NOT mount it in the chapter (it is reachable only from the test and the
headless render).  S3 mounts it and carries the four documents and the
capability index in the same commit.

### S2-2  The page split of the condenser's sensible duty (E3) is legal, on conditions

Evidence.  The engine's split is `latent = F dvf h_fg(Tsat)`, `sensible =
Q - latent` (`PhaseChanger.cpp:749-756`).  The rule of the builder brief is
"ratios, sums and roundings are page arithmetic, in ONE function, marked
`page`" (`docs/architecture/edutools-builder-brief.md:26-29`); the chapter
already does the same class of arithmetic on the same two runs
(`leverRule`, `heatPumpCycleFacts.ts:151`; `evaporatorFromProperties`,
`:156`).  Measured on the scratch case at 1 kg/s with `subcool 5 K`: engine
`Q_sensible_kW` -283.447971; page `m (h_4 - hV_sat)` 259.201923 plus
`m (hL_sat - h_1)` 24.246044 = 283.447967, equal to 1.6e-8 relative (the
engine's `Tsat` is 308.150001 K, the dome row 308.15 K); `Q_latent_kW`
-1122.5550827 against `hV - hL` 1122.5550871.

So: legal.  Conditions for S2.
1. ONE function in `heatPumpCycleFacts.ts`, marked page, returning the
   three parts; the scene imports it.
2. A test holds `desuperheat + subcool` to the engine's `Q_sensible_kW` at
   1e-6 relative (NOT 1e-9: two runs, measured 1.6e-8) at the two subcooled
   recorded runs; with `subcool 0` the function returns the engine row
   untouched and no dome row is read.
3. Any NUMBER shown for a sub-zone is tagged page; the zone total is the
   engine row.
4. It exists for ammonia only (it needs the dome row); on water the zones
   are the two engine rows.
5. The mirror is not needed: an evaporator with superheat has a two-phase
   inlet, so its `Q_sensible_kW` is the superheat alone, an engine row.

### S2-3  The COP badge is not physics in TypeScript, and E1 is not needed before go-live

Evidence.  `copArithmetic.ts:27-34` is three one-line ratios; the brief's
rule (above) names ratios as page arithmetic in one function; the
architect's decision 2 of C776 (2026-12-19,
`docs/design/c776-heat-pumps-and-cold-from-steam.md:986-988`) made that
file the one home and decision 3 made this chapter the home of the Carnot
value.  The chapter is live with the same four numbers in its opening
sentence, tagged page (`HeatPumpCycleTool.tsx:539-541`).  The badge adds a
fifth display of an existing page number, not a new computation.

Decision proposed.  Keep; E1 stays a convenience and blocks nothing.  Two
conditions the design does not state: the badge carries the `page` mark the
opening sentence carries; and the label-equality test of section 4.4 is
only possible if the scene uses the chapter's formatters, which are private
constants today (`g3`, `g4`, `g5`, `HeatPumpCycleTool.tsx:56-58`): S2 moves
them to the facts module and both import them.

### S2-4  The work arrow and the "motor stub": shaft work is not the electricity the same run prints

Evidence.  The run prints `utility compressor power.electricity.duty_kW
5.33062` beside `W_shaft_kW 5.06409` (`heatPump01/expected:81,22`), the
record's `driveEfficiency 0.95`.  The design draws a motor on the
compressor and one arrow "work into the compressor" labelled in kW, and
states that the case has no motor loss, citing README lines that do not say
it.  The chapter's problems already call the shaft work "Electric power"
(`HeatPumpCycleTool.tsx:432,455`).  At 1 kg/s the two numbers are 297.4 and
313.0 kW: a student who opens the case's utility table sees the second.

Decision proposed.  The arrow is labelled "shaft work"; the motor is either
not drawn or listed in the banner as a drawing; no electric number on the
scene.  The two "Electric power" lines of the problems are a defect of the
live chapter and go to the backlog as their own item (a simple fix, not
part of C1010).

### S2-5  The sign of the condenser arrow

Evidence.  The chapter's energy card shows the engine's signs, positive
INTO the fluid (`heatPumpCycleFacts.ts:94-102`): the condenser duty is
negative.  The scene's arrow points OUT and is "labelled with its kW"; the
test of 4.4 requires the scene's label to equal the card's string.  Either
the outgoing arrow carries a minus sign or the test fails.

Decision proposed.  Arrows carry magnitudes with the name the chapter
already uses for the positive number ("heat delivered", `specificEnergies`,
`:278-283`, where `qc = -Qc`); a facts function returns the three arrow
magnitudes and the test holds them to `energy()` by absolute value.

### S2-6  WASM cost: the engine is cheap; the risks are the burst at mount and the frame monitor

Evidence.  Natively the two runs of a knob release take 0.09 s and 0.18 s.
A release re-runs the PANEL chain only (the eight named chains have fixed
keys, `HeatPumpCycleTool.tsx:193,205`): two runs when a temperature moved,
one when only `eta`, superheat or subcooling moved.  At mount the page
starts nine chains = 18 engine runs, and each run spawns its own Worker and
instantiates the module (`gui/src/adapters/WasmAdapter.ts:184-186`); the
dome run prints about twenty saturation operations each time.  The kit
steps its quality tier DOWN on a median frame time above 28 ms over 60
frames and never up (`glassLab/quality.ts:60-76`).  A scene that starts
drawing while 18 workers start can be demoted for good by a load that
lasts a few seconds.

Decision proposed.  S2 acceptance: the scene module is loaded when its step
first becomes visible, and the step-down monitor is armed only after the
chapter's runs are idle (`busy` false); the WASM wall time of mount and of
one release is MEASURED (node, the shipped bundle) and written in the
slice's report.  "Pause the animation while a run is pending" is not the
remedy: the run is in a worker and the tween between two states is the
point of the banner.

### S2-7  The water "companion run" does not exist in the tree

Evidence.  `heatPump02/system/flowsheetDict:22-25` and README 6-8 name "the
steamTables operations of the companion run"; `expected:124-125` says what
it was: "scratch run of the companion operation".  Grep for 872.57 / 7384.4
finds only the case itself and its guide copy.  The five `steamTables`
cases (`tutorials/props/steam/steam01,03,04,05`,
`props/thermo/steamLevels01`) hold neither 278.15 K nor 313.15 K as a
declared line.  What exists and fits: the `plateau` operation of
`steam04_rankine_dome/system/propsDict` (a `saturation { from; to; n 2; }`
pair whose two lines the `rankine-cycle` page overrides).  `IAPWS95.dat` is
also in `data/standards/parameters/Helmholtz/` (the design lists CO2, N2,
CH4 only), but a companion on it would give a second home for water's
saturation pressure beside the cycle's IF97.

Decision proposed.  S1b adds a properties case on `steamTables` (IF97, the
cycle's own surface) with two `saturation` operations whose lines can be
overridden, on steam04's pattern, and the cycle's header and anchor comment
name it by path.  Until it lands, S1a-1 rewrites the header sentence to say
what is true (typed from a scratch saturation run).  S1b's box needs three
overrides the ammonia chapter does not have: `eta` occurrence 1, `P_out`
occurrences 1 AND 2.

### S2-8  1 kg/s: right for ammonia; for water it is a machine of 147 m3/s

Evidence.  Ammonia at 1 kg/s: 297 kW of shaft work, 1084 kW of cold, the
order of `column44`'s compressor (754 kW, `expected:29`): a plausible
industrial refrigeration set.  Alternatives: 1 kmol/s (17 kg/s, 18 MW of
cold: a plant, not a machine); a round duty (needs a design spec the case
does not have and makes the flow a result with no round digits); C1004
chose a round mass flow too (`stages01.../0/feed:13-16`, 100 kg/s).  1 kg/s
also makes the hand anchor independent of the molar mass.  Agreed.

Water at 1 kg/s (scratch run): cold 2342.5 kW, compressor 480.2 kW, outlet
529.6 K, pump 8.683 W, boiler 2624.2 kW (the same digits as the README's
"2 624 kJ/kg", line 35).  The suction vapour is `rho_V_out` 0.0068019 kg/m3
(`heatPump02` valve KPI): 147 m3/s.  The README's own sentence "a very
large volume of vapour per kilowatt of cold" (49-50) becomes a number.

Decision proposed.  Keep 1 kg/s for both (the ratios of `cold-from-heat`
are unchanged: 55 310 measured again as 480 229 / 8.683).  The water README
states the suction volume from the valve's rows, and the water picture's
banner says the compressor is drawn at the ammonia machine's size.

### S2-9  Acceptance that cannot be tested as written

* S2: "zero physics in the scene module ... held by the lesson gates".  The
  lesson gates scan `gui/src/ui/methods/**` (`bin/curate/lesson_scan.py:22-28`)
  but none of them holds "no constant with a unit"; name the test that does
  (the mapping test with a synthetic run whose every row is changed and
  every output must follow) or drop the clause.
* S2: the banner and the caption are sentences of absence in a tool file
  ("the case carries no geometry, no pressure drop and no approach
  temperature"; "an approach the case does not model").
  `check_lesson_absence_claims` pins the count per file and a new file may
  not gain an unclassified one (its docstring, states (a)-(c)): each is
  CLAIMED with a probe or rewritten to say what IS ("the organs and the
  pipes are a drawing; the two exchangers leave at the saturation
  temperature").
* S1b: "if no box is worth showing" has no measure.  State it: the box is
  shown if at least the corners of a 10 K range of each temperature exit 0
  inside IF97 with the compressor outlet inside the region the case uses;
  the measured table goes in the README as heatPump01's does.
* S4 has no acceptance.  Minimum: each line that leaves the banner is
  replaced by an engine row with a test, and the page quotient of 4.3 is
  deleted in the same commit.

### S3 notes

1. **kW and kJ/kg with the same digits.**  At 1 kg/s the energy card (kW)
   and the specific-energy card of step 7 (kJ/kg, `specificEnergies`,
   `heatPumpCycleFacts.ts:278`) print the same digits for different
   quantities.  Not a breach of "one quantity, one value", but the page
   must say once that the case circulates 1 kg/s, or the second card reads
   as a repeat.
2. **Two megawatts side by side.**  Problem 4 "A megawatt of cold" divides
   1000 kW by the base COP (`HeatPumpCycleTool.tsx:455`): 274 kW, while the
   base run itself now shows 1084 kW of cold for 297 kW.  Problem 1 asks
   for a "domestic" 10 kW on a run that prints megawatts.  Both remain
   correct; re-read their wording in S1a-2.
3. **Suction vapour density has two engine homes.**  The valve's
   `rho_V_out` 2.39071435848 (`expected:61`) and the dome row's `rhoV`
   2.390714476454 (`Gao2023_evap.csv`, read by `saturationFull`,
   `heatPumpCycleFacts.ts:267`, shown in step 10).  Equal to seven digits.
   The scene shows neither until E2; if a suction volume is ever shown it
   uses the home step 10 already uses.
4. **A second knob panel.**  `KnobPanel` keeps its own `draft` state
   (`HeatPumpCycleTool.tsx:222`) and carries `data-card="knob-panel"` and
   `data-knob` attributes; two instances give two elements with the same
   attributes (tests that query one will find two) and a slider being
   dragged in one panel does not move in the other until release.
5. **The prediction mechanism.**  The chapter's predictions are
   `LessonDoc.predictions` gating a card (`HeatPumpCycleTool.tsx:500-502,
   546`); `PredictField` of `ExperimentFrame.tsx:59` is the benches'
   mechanism.  Use the chapter's (a third entry) so the quiz and prediction
   tests of the chapter see it.
6. **CO2.**  "CO2, N2, CH4 do not condense at the chapter's condensing
   range" is true of N2 and CH4; CO2 (critical temperature 304.13 K)
   condenses at the lowest 6 K of the range.  The conclusion stands.
7. **The declared point is a refrigerator's.**  263.15 K / 308.15 K
   delivers heat at 35 C.  The picture's title follows the chapter ("the
   heat pump and the refrigerator are one machine"); a named run with a
   useful delivery temperature (`hotter`, 333.15 K, already in `NAMED`) is
   the natural second still.
8. **The tint.**  The design's own risk (45 K of 470 K on the ramp) is
   real: at the declared point the four states sit at 263, 263, 308 and
   403 K, so two of four colours are identical and a third is close.  The
   two-range ramp should be decided on the first still, before the meshes
   are finished.

## C. The seven questions of the brief, answered

1. **Rescale.**  Files listed in S1-3.  1 kg/s is the right scale (S2-8).
   Nothing intensive moves (measured, section A); what does not follow the
   ratio is round-off or a new utility row; one KPI (`dS_gen`) is molar and
   mislabelled (S1-1).
2. **COP badge.**  Page arithmetic in its one home, legal; E1 not needed
   before go-live (S2-3).
3. **E3 page split.**  Legal on five conditions; closes to 1.6e-8 on a
   measured run (S2-2).
4. **heatPump02's companion.**  A scratch run; no case in the tree (S2-7).
5. **WASM cost.**  0.27 s of native engine time per release; 18 worker
   spawns at mount; the frame monitor is the thing to protect (S2-6).
6. **Seen twice with two values.**  Entropy generated (S1-1); shaft work
   against electricity (S2-4); the condenser duty's sign (S2-5); the
   picture against the cards under a fluid toggle (S1-2).  Suction density
   is two homes with one value (S3-3).
7. **Acceptance and section 3.**  S2 goes live before its documents
   (S2-1); S1a cannot be recorded or accepted as written (S1-3); S1b, S2
   and S4 carry clauses with no test (S2-9); S3 omits the capability index.
