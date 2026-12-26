# C1004 -- Turbine and compressor in a 3D cut-away, stage by stage

Kind: DESIGN.  Status: reviewed 2026-12-20 (section 10); S1 to S3 built 2026-12-21,
S4 (steam) built 2026-12-26.  Date: 2026-12-20.
Base: `claude/choupo-simulator-new-session-s494v2` at `035e122425`.
Request (Vítor, 2026-12-20, BACKLOG row C1004): a 3D cross-section in the
"augmented glass" style of a steam or gas turbine and of a compressor, so
that a student can test the expansion and compression stages in the EduTools.

Every engine fact below carries its `file:line`; every number marked MEASURED
was produced on 2026-12-20 by the primary checkout's `choupoSolve` on scratch
copies of shipped cases (the scripts are in section 9).  Nothing here is a
golden.

## 1. Decision in one paragraph

One new chapter, `machine-stages` ("Turbine and compressor, stage by stage"),
with ONE glass scene (`experiments/stages3d/`) drawn for three machines: an
air compressor, a gas (air) turbine and a steam turbine.  A stage of the
picture is ONE `turbine` or `compressor` unit of the engine, on its outlet
pressure and its own isentropic efficiency; a machine is a chain of such
units in one flowsheet.  The engine solves that chain TODAY for every dry
stage (measured); it REFUSES a turbine stage whose inlet is wet steam
(measured), so the steam turbine past the saturation line waits for one small
engine change (request E1).  The chapter is the THERMODYNAMIC stage view:
pressure, temperature, enthalpy, entropy made, vapour fraction and work per
stage.  Blade angles, blade speed and the degree of reaction are not modelled
by the engine (no file under `src/` names a velocity triangle, a degree of
reaction or a stage loading: grep of 2026-12-20), and the chapter does not
need them; the rows of blades in the picture are SCHEMATIC and the picture
says so.  Surge is out: the compressor unit and its staged design say nothing
about it (no `surge` in `src/unitOperations/rotating/` or in
`src/postProcessing/sizing/CompressorDesign.*`).

## 2. What the engine gives today (measured claims)

### 2.1 The two units

* Both machines share one discharge solver (`src/unitOperations/rotating/IsentropicCore.H:122-131`).
* Turbine: exactly one of `W_shaft` or `P_out` (`Turbine.cpp:86-95`), `eta`
  in (0, 1] (`Turbine.cpp:96-100`), `P_out < P_in` strictly
  (`Turbine.cpp:106-111`).  With `P_out` the work is the result: isentropic
  state at (P_out, s_in), `h_out = h_in - eta (h_in - h_s)`
  (`Turbine.cpp:81-84`; C675).
* Compressor: exactly one of `W_shaft` or `P_out`
  (`Compressor.cpp:100-101`), `P_out > P_in` (`Compressor.cpp:143-145`);
  `w_real = w_isen / eta` (`Compressor.H:104-106`).
* The outlet is priced on its equilibrium state (C493,
  `IsentropicCore.H:79-94`); a pure fluid on an expansion goes through the
  state-inversion door, pairs PS and PH (`IsentropicCore.H:65-74`,
  `IsentropicCore.cpp:367`, `:451`, `:468`), and the exhaust is published with its
  vapour fraction (`Turbine.cpp:186-201`).  A condensing discharge is
  announced (`Turbine.cpp:202-204`, `Compressor.cpp:218-221`); moisture above
  `maxExhaustMoisture` (default 0.12) raises an advisory that changes no
  number (`Turbine.cpp:207-238`).
* The INLET of both machines must be a vapour (`Turbine.cpp:64-78`,
  `Turbine.cpp:275-289`; `Compressor.cpp:67-83`, `:249-257`): the inlet
  enthalpy and entropy are the vapour root at (T, P)
  (`Turbine.cpp:125-126`).
* KPIs per unit.  Turbine (`Turbine.cpp:243-266`): `W_shaft`, `W_shaft_kW`,
  `W_generated`, `W_gen_kW`, `eta_isen`, `P_in`, `P_out`, `ratio`, `T_in`,
  `T_out`, `T_out_isen`, `dT`, `dT_isen`, `dS_gen`, `F`.  Compressor
  (`Compressor.cpp:227-241`): the same plus `W_isen`, `W_isen_kW`.  The
  turbine prints its isentropic work in the log only (`Turbine.cpp:154`,
  `:175`), not as a KPI.
* Per stream the result carries `F`, `T`, `P`, `vf`, `H`, `H_kW`, `F_mass`
  (measured on the result JSON of the scratch runs); entropy per unit is in
  the second-law ledger (`reports/balances/entropyBalance_byUnit.csv`:
  `S_in_W_per_K`, `S_out_W_per_K`, `S_gen_W_per_K`, outcome), which the
  steam-cycle chapter already reads (`gui/src/ui/methods/rankineCycleFacts.ts:173-174`).
* An intercooler to a temperature is the `phaseChanger` on `outletT`, duty
  the result (`src/unitOperations/heatTransfer/PhaseChanger.cpp:286`,
  `:421-422`).  The `heater` takes a duty only (measured refusal: "Heater:
  must specify 'Q'").
* The staged compressor DESIGN (sections, intercoolers, driver) is a
  post-processing sheet of ONE compressor unit after Brown
  (`src/postProcessing/sizing/CompressorDesign.H:19-58`; case
  `tutorials/steady/rotating/compressor03_staged_design`).  It is the
  subject of the chapters `compression` and `compressor-choice` and is not
  repeated here; this chapter solves the stages as units.

### 2.2 A chain of stages is expressible today when every stage is dry

MEASURED, air (N2 0.79, O2 0.21, ideal-gas vapour, the package of
`compressor01_air`), 100 kg/s of air, equal pressure ratio per stage, stage
efficiency 0.85, overall ratio 16, exit code 0, laws HOLD:

| run | stages | P / bar | T_out / K per stage | W / kW per stage | sum W / kW |
|---|---|---|---|---|---|
| compressor, one unit | 1 | 1 -> 16 | 705.99 | 12.253 | 12.253 |
| compressor, one unit, eta 1 | 1 | 1 -> 16 | 646.85 | 10.415 | 10.415 |
| compressor chain | 4 | 2, 4, 8, 16 | 374.45, 469.34, 585.98, 727.23 | 2.234, 2.804, 3.509, 4.370 | 12.918 |
| compressor chain, intercooled to 298.15 K | 4 | 2, 4, 8, 16 | 374.45 each | 2.234 each | 8.938 (three coolers of 2.235 kW) |
| turbine from 1200 K, one unit | 1 | 16 -> 1 | 683.23 | 16.899 | 16.899 |
| turbine, one unit, eta 1 | 1 | 16 -> 1 | 586.37 | 19.881 | 19.881 |
| turbine chain | 4 | 8, 4, 2, 1 | 1038.89, 897.35, 772.32, 662.12 | 5.401, 4.670, 4.026, 3.457 | 17.554 |

What the chapter reads from these (page arithmetic on engine numbers, one
function, marked `page`):

* Compressor: the sum of the four stage isentropic works (KPI `W_isen_kW`:
  1.899 + 2.383 + 2.983 + 3.715 = 10.980 kW) against the isentropic work of
  the whole machine (10.415 kW): preheat factor 1.054; overall isentropic
  efficiency 10.415 / 12.918 = 0.806, BELOW the stage's 0.85.
* Turbine: sum of stage isentropic works 20.652 kW against 19.881 kW: reheat
  factor 1.039; overall efficiency 17.554 / 19.881 = 0.883, ABOVE the
  stage's 0.85.
* Each later compressor stage costs more for the same pressure ratio (2.23
  to 4.37 kW): it compresses a hotter gas.  Intercooling returns every stage
  to the first one's work (8.94 against 12.92 kW).
* Entropy made per stage: KPI `dS_gen` (0.9095 to 0.9146 J/(mol K) in the
  compressor chain).

### 2.3 A steam chain stops at the first wet inlet

MEASURED on a scratch copy of `tutorials/steady/power/rankine05_condensing_cycle`
(water, IF97) with the one turbine (80 bar, 773.15 K to 0.1 bar, eta 0.85)
replaced by four turbines of equal pressure ratio: stages 1 and 2 solve;
stage 2 exhausts wet and says so ("the discharge CONDENSES at 404.68 K,
2.8284 bar: V/F = 0.9947"); stage 3 stops the run, exit 2:

    turbine 'stage3' (type turbine): the feed (stream 's2') is not a vapour
    (vapour fraction 0.994714 at T = 404.68 K, P = 2.828 bar). ...

So the answer to "where does the steam start to condense" is available today
as the first stage whose exhaust is wet, and the stages after it are not
(the limit the steam-cycle chapter already names:
`gui/src/ui/methods/rankineCycleLesson.ts:241-255`).

## 3. Requests to the engine session (Main)

**E1 (needed by slice 3; small).**  A turbine stage fed with wet steam.  The
turbine accepts an inlet that is a vapour OR a two-phase mixture above a
declared minimum vapour fraction (`minInletQuality`, default to be decided by
Main; a liquid stays refused), and prices that inlet on its EQUILIBRIUM
state, the surface it already uses for the outlet (C493):

    h_in = x h_g(P) + (1 - x) h_f(P),   s_in = x s_g(P) + (1 - x) s_f(P)

for a pure fluid with x the stream's vapour fraction, and
`flashState::hOfState` / `sOfState` for a mixture; the isentropic path and
the outlet are unchanged (doors PS and PH).  Witness: the four-stage scratch
case of 2.3 must run, the sum of the four works must equal `H_in - H_out` of
the chain to the closure tolerance, and each stage's second-law row must
HOLD.  Source for the wet expansion: any steam-table text the project already
cites for `rankine05` (Wagner & Kruse 1998; IAPWS R7-97(2012)).  Until E1
lands the steam bench of the chapter is not built (slice 3 is blocked, slices
1, 2 and 4 are not).

**E2 (wanted, tiny).**  KPI `W_isen_kW` (and `W_isen`) on the turbine, the
mirror of `Compressor.cpp:229-230`: the number is already computed
(`Turbine.cpp:151`).  Until then the page divides `W_gen_kW` by `eta_isen`
and marks it `page`.

**E3 (wanted, small).**  The actual volume flow at inlet and outlet as KPIs
of both machines (`Qvol_in`, `Qvol_out`, m3/s, from the package's molar
volume on the same surface as h).  It lets the picture draw the annulus of
each stage in proportion to an engine number; until then the taper of the
casing is a fixed drawing and the caption says so.

**V1 (a separate backlog item, NOT part of C1004).**  A mean-line stage
model: Euler's work `w = U (c_theta,1 - c_theta,2)`, flow coefficient
`phi = c_x / U`, stage loading `psi = dh0 / U^2`, degree of reaction
`R = dh_rotor / dh_stage`, and a diffusion limit for a compressor row.  It
is what makes the STAGE COUNT a result and what explains, with a number, why
a compressor row can take a smaller pressure rise than a turbine row.  It
needs a designer, a primary source in hand (a turbomachinery text; none was
read for this design and `~/Choupo-Literature` is not reachable from the
cloud session) and an anchor.  The chapter of C1004 states the thermodynamic
half only and names this as its limit.

## 4. What a student sees and does

### 4.1 The scene (`gui/src/ui/methods/experiments/stages3d/`)

Built on the shared kit exactly as the four benches are:
`GlassLabView` + `Kit`/`KitScene` (`gui/src/ui/glassLab/mountGlassLab.ts`,
imported as in `experiments/throttle3d/Throttle3D.tsx:15-20`), dials and
thermometers from `experiments/glass3dParts.ts:48` (`buildDial`) and `:85`
(`buildThermometer`), frame, prediction field and balance strip from
`experiments/ExperimentFrame.tsx:38`, `:59`, `:96`; a pure mapping
`stagesScene.ts` from engine rows to scene state (the pattern of
`throttle3d/throttleScene.ts:42`), lazy-loaded (`ThrottleBench.tsx` pattern),
with a 2D SVG strip as the fallback without WebGL2.

* A horizontal machine, the upper half of the glass casing cut away along
  the shaft.  A rotor drum on a shaft; N stages, each a fixed row (stator,
  attached to the casing) and a moving row (rotor, turning with the shaft).
  The casing widens along an expansion and narrows along a compression.
* The gas between two rows is a translucent ring tinted by the engine's
  temperature at that station (the kit's `colourRamp.ts`); the scale is on
  screen.
* Steam turbine: a stage whose exhaust is wet shows mist, its density mapped
  to the engine's moisture `1 - vf` of that stage's outlet stream; a dry
  stage shows none.  The first wet stage carries a marker.
* Over each interstage station a dial (pressure) and a thermometer
  (temperature), both engine numbers.  A click on a stage opens its card:
  `P_in`, `P_out`, `T_in`, `T_out`, `T_out_isen`, work, `dS_gen`, outlet
  `vf`, stream `H`, each tagged engine.
* Intercooled compressor: a cooler loop drawn between two casings, with its
  duty.
* A banner under the picture, always visible: the states are the engine's;
  the blades, their number, their shape, the taper and the speed of rotation
  are a drawing, not to scale.  (After E3 the taper leaves that sentence.)
* Beside the picture: the h-s line of the machine (stage steps from the
  stream `H` and the ledger's `S_out`), with the single isentropic drop of
  the whole machine drawn from its own run; and a bar per stage of real and
  isentropic work.

### 4.2 The knobs (all declared in `DOMAINS` of `check_lesson_knob_domains.py`)

| knob | how it reaches the engine |
|---|---|
| machine: compressor / gas turbine / steam turbine | selects the case |
| stage efficiency | live run: override of every `eta` of the flowsheet (`occurrence` 1..N, the scalar override of `rankineCycleFacts.ts:100-104`) |
| overall pressure ratio | live run: the N `P_out` values, equal ratio per stage; the split `P_k = P_in r^(k/N)` is the page's rule for WRITING the spec, in one function, marked `page`, and the readout shows the engine's own `ratio` KPI of each stage |
| inlet temperature (and pressure for steam) | live run: override of the feed's `T` (`P`) |
| intercooling on / off and the cooler outlet temperature | the intercooled case, override of `outletT` |
| number of stages: 1, 2, 3, 4, 6, 8, 12 | RECORDED: a generated table of native runs of scratch chains (section 5.2); the live case has 4 stages |

The stage count cannot be a live override: a unit cannot be removed by a
scalar override and a stage of ratio 1 is refused (`Turbine.cpp:106`,
`Compressor.cpp:143`).  The picture at N other than 4 is drawn from the
recorded table and says "recorded run".

### 4.3 The experiments (each a typed prediction first, `PredictField`)

1. **Same stage, different machine.**  Four stages of 0.85 over a ratio of
   16: is the whole compressor better or worse than 0.85?  And the turbine?
   Reads the two overall efficiencies (0.806 and 0.883 in 2.2).
2. **The reheat and the preheat factor.**  Sum of stage isentropic works
   against the machine's own isentropic work, both machines; then the same
   with 1, 2, 4, 8, 12 stages from the recorded table (the limit the sum
   tends to is the polytropic view of `sec:compressor-design`).
3. **Which stage costs most.**  Work per stage of the compressor chain, then
   with the intercoolers on.
4. **Where the steam starts to condense** (after E1).  Predict the stage;
   read the first wet exhaust, its pressure and quality; raise the superheat
   until the last stage is the only wet one; read the engine's moisture
   advisory at the exhaust.
5. **A turbine against a valve** over one stage's pressure drop: link to
   `letdown` and to experiment 3 of `thermo-experiments` (no new run).
6. **Same ratio, how many stages?**  A thermodynamic statement only: at
   equal ratio per stage the engine shows the enthalpy step of each stage of
   both machines.  Why a real compressor row is given a smaller step than a
   turbine row is aerodynamics; the chapter says that in its limits and
   points at V1.  No stage count is computed by the page.

Quiz of five (keys computed from the runs), two problems with worked
solutions, limits: schematic blades; equal stage efficiency by assumption;
moisture changes no efficiency (`Turbine.cpp:207-238`); no extraction; no
surge or choke; no blade speed.

## 5. Cases and runs

### 5.1 Shipped cases (authored with the `choupo-record` skill, goldens by `bin/runTests --record`)

Under `tutorials/steady/rotating/`, each a chain of four units on `P_out`
and `eta 0.85`, self-contained, 100 kg/s of air:

* `stages01_air_compressor_chain` -- air 1 bar, 298.15 K to 16 bar.
* `stages02_air_compressor_intercooled` -- the same with three
  `phaseChanger` coolers on `outletT 298.15 K`.
* `stages03_air_turbine_chain` -- air 16 bar, 1200 K to 1 bar.
* `stages04_steam_turbine_chain` -- water (IF97), the inlet of `rankine05`,
  80 bar and 773.15 K to 0.1 bar.  BLOCKED on E1.

Golden rows: every stage KPI above, the stream table, the closures and the
second-law rows.  Hand checks in each README, marked to golden rows: sum of
stage works = `H_in - H_out` of the chain; for `stages04` the IF97 anchor of
`rankine05` at the inlet.  Headers carry no result number.

The whole-machine reference (ONE unit over the same overall ratio, at the
stage efficiency and at eta 1) is not a second unit of these cases: it is a
row set of the recorded table (5.2), so each number has one home.

### 5.2 The recorded table

`bin/curate/c1004_stage_runs.py` (with `--check`, an `_e(...)` row in
`generated_artefacts.py`, a `REUSE.toml` row) copies each shipped case to a
scratch directory, rewrites the unit list for N in {1, 2, 3, 4, 6, 8, 12}
and for the one-unit references (stage efficiency and eta 1), runs the native
engine and writes `gui/src/ui/methods/machineStagesTable.json`: per run and
per stage `P_in`, `P_out`, `T_in`, `T_out`, `T_out_isen`, `vf`, `H`, `S_in`,
`S_out`, work, isentropic work, `dS_gen`, plus the laws' verdicts.  The N = 4
rows must equal the shipped cases' goldens (test).  This is the pattern of
`c1001_minlp_runs.py` and `c656_logic_measurement.py`.

### 5.3 One quantity, one value (what the reader sees twice)

Stage outlet T and P: dial, thermometer, card, table -- one facts function.
Stage work: card, bar chart, sum -- one function.  Overall efficiency, reheat
and preheat factor: one `page` function, shown in the text, the quiz feedback
and the table.  The N = 4 live run at the case's own knobs against the
recorded N = 4 row: a test holds them equal.

## 6. Slices (Sonnet builders, about 60 tool calls each; common part: `docs/architecture/edutools-builder-brief.md`)

**S1 -- cases and table.**  The three air cases with goldens, the generator
and `machineStagesTable.json`, `machineStagesFacts.ts` (facts and the `page`
functions) with its test.  Acceptance: `bin/runTests` on the three cases with
mass, element and energy closures and second-law rows held;
`generated_artefacts --check`; `case_manifest --check`; `check_readme_numbers`,
`check_header_numbers`; `docs/tutorials-catalogue.md` and the Tutorials Guide
regenerated; `docs/ai/capabilities/heat-pressure.md` gains the chain pattern;
User Guide `sec:rotating` one paragraph.

**S2 -- the chapter, without 3D** (`status: "planned"`, in
`UNDER_CONSTRUCTION`, out of the tree).  `machineStagesLesson.ts`,
`MachineStagesTool.tsx` with the SVG strip, the h-s line, the knobs, the
experiments 1-3 and 6, quiz, problems, limits; homes `reheat-factor`,
`preheat-factor`, `stage-efficiency`, `intercooling` (if `compression` does
not already home it: check `conceptLinks` first).  Theory Guide
`\subsection{A machine as a chain of stages}\label{sec:machine-stages}` after
`sec:turbine-pout` (equations as implemented: the stage on `P_out`, the sums,
the two factors, the wet inlet rule once E1 exists; validity; sources by
existing `\cite` keys), `theory: "sec:machine-stages"` in `registry.ts`, the
`turbine` and `compressor` blocks' Theory links unchanged
(`gui/src/case/modelDocs.ts`), EduTools Guide section
`sec:edu-machine-stages`.  Acceptance: the gate list and the vitest list of
the builder brief section 4; knob domains declared; no reader address.

**S3 -- the glass scene.**  `stages3d/stagesScene.ts` (pure, tested:
`gui/tests/stages3d.test.ts`), `Stages3D.tsx`, the banner, the stage card,
lazy load, fallback kept; headless stills (SwiftShader) for the compressor
and the gas turbine, sent to the architect.  Acceptance: `--gui`; the scene
test holds every dial and tint to a table row; the banner text is asserted.

**S4 -- steam** -- BUILT 2026-12-26 on E1 (`minInletQuality`).  Recorded rows only:
no live steam run is offered, so the published WASM is not read.  Sections 6 and 7
of the chapter, the third machine of the scene (drops in the wet stages, logarithmic
dials), the runs of `stages04` at seven stage counts, seven efficiencies and four
inlet temperatures.  The text below is the plan as it was written.

**S4 as planned** (after E1 lands and WASM is rebuilt).  `stages04`, its rows
in the table, the mist, experiment 4, the update of the limit
`no-moisture-penalty` of `rankineCycleLesson.ts:241`.  Then the chapter goes
live: tree, `curriculumTree.test.ts` count, `lessonQuiz`/`lessonDocument`
lists, `lessonReferences.json`, BRAIN "WHAT CHANGED LAST" with its WEAK line,
BACKLOG row, PDFs rebuilt by the architect.  If E1 is late the architect may
take the chapter live after S3 with the steam bench named as a limit.

Each slice lists the four items of CLAUDE.md section 3 as acceptance; S1 and
S2 carry the Theory Guide and catalogue text, S4 the final rebuild.

## 7. Place in the curriculum tree

Home (one): thermodynamics, node `pure-fluids-cycles`, directly after
`rankine-cycle` (`gui/src/ui/methods/curriculumTree.ts:172`), label "Stages".
`seeAlso` from the hydraulics node that holds `compression` and
`compressor-choice` (`curriculumTree.ts:403-404`).  Links INTO it (marks at
first mention, rules L1-L8): `rankine-cycle` (turbine step and the limit
"Moisture changes no number"), `compression` (N sections with intercooling:
the same sum solved as units), `compressor-choice`, `thermo-experiments`
(the piston compressed in 2, 4 or 8 lots, `registry.ts:532`: the same idea in
a closed system), `what-is-entropy` (entropy made per stage), `letdown`
(turbine against valve), `heat-pump-cycle` and `cold-from-heat` (their
compressor).  Links OUT: those chapters and `pure-fluid-states` (quality).

## 8. Rejected alternatives

* A `stages { n; }` keyword inside the turbine and compressor units: it
  makes N a live knob and solves the wet interior in one place, but it is a
  second way to say what a chain of units already says, and it hides the
  stages inside a unit (the project shows them).  Reconsider only if Main
  prefers it to E1.
* Velocity triangles in TypeScript: forbidden (physics on the page).
* Reusing the staged design sheet of `CompressorDesign`: it is a design
  estimate with polytropic efficiency from a source, not a solved chain, and
  it has no turbine.
* Shipping one case per stage count: twenty-odd near-identical cases; the
  recorded table says the same with one generator.
* A separate chapter per machine: the comparison between the two is the
  lesson.

## 9. Risks and what is not known

* No screen: the scene will be judged on headless stills first, by Vítor on
  a browser after.
* WASM time of a four-unit chain is not measured (native: well under a
  second).
* The live override of N `P_out` values by `occurrence` is used as in the
  steam-cycle chapter but has not been tried with eight overrides in one run.
* E1's default minimum inlet quality and its sentence are Main's.
* The scratch runs of section 2 used `mk.py` (a throwaway generator, the
  logic of 5.2) on copies of `compressor01_air`, `turbine01_air` and
  `rankine05_condensing_cycle`; they are measurements for this design, not
  records.
* The session branch does not merge cleanly into the lote-42 worktree base
  (conflict in `tutorials/props/heat/psychro02_air_water/expected`); this
  design was written on a branch cut from the session branch itself.

## 10. Architect's decisions (2026-12-20, on docs/reviews/2026-12-20-c1004-design-review.md)

Every finding of the review is accepted.  What changes in the build:

* **R1 (S1).**  The whole-machine isentropic reference is a UNIT of each
  shipped case (`whole`: one turbine or compressor, eta 1, on a twin of the
  inlet stream, same overall `P_out`), so every factor and overall efficiency
  on the page is a quotient of two engine rows of the SAME run, live or
  recorded, at any knob position.  The twin feed is a named stream.
* **R2 (S1).**  E1 (wet turbine inlet) is not part of C1004's build.  It is an
  engine item for the engine session, with its own design and review, under
  the constraints of the review: `minInletQuality` default 1 (no shipped case
  or golden moves; dry inlet bit for bit), a wet inlet priced on the state's
  own h and s, the compressor untouched, the two acceptance gates and the
  generated unit manual moved with it.  Until it lands the steam machine is a
  named limit of the live chapter (go-live does not wait for it).
* **R3-R5.**  Total shaft work and cooler duty are read from
  `globalEnergyBoundary` (`W_shaft_kW`, `Q_heat_kW`); the page's sum is a
  tested hand check against the engine's residual row, not a second value.
  Entropy made per stage is read from the second-law ledger only.
* **R6.**  The names and definitions of the reheat and preheat factors wait
  for ONE primary text read in hand (laptop literature); S2a does not write
  them before that; the slices before it do not need them.
* **R7.**  The equal-ratio rule has one home, the generator
  (`bin/curate/c1004_stage_runs.py`); the TypeScript writer is tested against
  its rows, writes nothing at the case's own ratio, and a live run is compared
  with the recorded one on a band.
* **R8.**  The intercooling optimum (two stages, 1 to 16 bar, minimum at the
  geometric mean) is an experiment on a recorded sweep.
* **R9.**  The steam bench states its two limits (equilibrium expansion: no
  supersaturation, no moisture loss) and reads the crossing pressure, not the
  first wet stage; its card shows the isentropic vapour fraction.
* **R10.**  E2 and E3 go to the engine session as one slice; E3 can wait.
* **R11.**  The h-s line in kJ/kg: one division, in the generator.
* **R12.**  Slices: S1a (three air cases with the `whole` reference units and
  goldens), S1b (generator, recorded table with the intercooling sweep, facts
  module and test), S2a (chapter without 3D: lesson, tool, knobs, experiments),
  S2b (quiz, problems, limits, homes, Theory Guide, guides), S3 (glass scene),
  S3b (go-live), S4 (steam, after E1).  The five drifted line citations of
  the review are corrected by S1a.

**Addendum to R3 (2026-12-20, after S1a).**  The `whole` reference unit sits
in the same flowsheet, so `globalEnergyBoundary` counts it with the chain
(stages01: 23.333 kW).  The chain's total has no engine home today.  Request
E4 to the engine session: an energy boundary over a NAMED set of units (W_shaft,
Q_heat, residual).  Until it lands, the chain total is the sum of the stage
`W_shaft_kW` rows in ONE tagged function, written once in the generator for
recorded rows and once in TypeScript for live runs, the two tested equal, and
the boundary row is not shown on the page.
