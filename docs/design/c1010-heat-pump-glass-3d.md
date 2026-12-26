# C1010 -- A typical heat pump in augmented glass, interactive (design)

Status: DESIGN, no code.  Waits for an independent review against the code
before any slice starts (CLAUDE.md section 1).
Owner's request (2026-12-20): "A par das turbinas de vapor era interessante ter
uma bomba de calor típica também em 3D aumentado, e interativa."
Related: C776 (the chapter `heat-pump-cycle` and the cases), C1004 (the
turbine and compressor stage scene, same glass kit), C679 (the glass benches).
Line numbers were read on `claude/choupo-simulator-new-session-s494v2` at
`3cc44bb972`.

## 1. Decision in one paragraph

The scene is NOT a new chapter and runs NOTHING of its own.  It is a glass
drawing of the four devices mounted inside the live chapter `heat-pump-cycle`
at the step that today shows the flat schematic, fed by the SAME run object
and moved by the SAME five knobs the chapter already has.  Every number on it
is a row of that run read through the functions of `heatPumpCycleFacts.ts`;
the scene module is a pure mapping from those rows to needle angles, tints and
levels.  The engine has no geometry for this machine, so no organ is drawn to
scale and the picture says so; what IS proportional to an engine number is
listed in section 4.3.  Two case edits come first (slice S1): the two cycle
cases move from 1 mol/s to 1 kg/s of working fluid, the scale of a process
heat pump, so that the picture is of a megawatt machine and not of a 5 kW one.
Three engine requests are named (E1 to E3); none blocks the first scene.

## 2. What exists today (measured claims)

### 2.1 The two cases

`tutorials/steady/power/heatPump01_ammonia_cycle`:

* Four units in a closed loop, `system/flowsheetDict:36-77`: `expansionValve`
  (`valve`, `P 2.906396 bar`, line 42), `evaporator` (`phaseChanger`,
  `outletState saturatedVapour`, line 53), `compressor` (`P_out 13.499922
  bar`, line 64; `eta 0.75`, line 65), `condenser` (`phaseChanger`,
  `outletState saturatedLiquid`, line 76).  Streams `liquidHP`, `twoPhaseLP`,
  `vapourLP`, `vapourHP`.
* Ammonia on its reference equation, `constant/thermoPhysPropDict:39-42`
  (`method Helmholtz; equation Gao2023;`).
* Flow: `0/vapourLP:15`, `NH3 3.6 kmol/h` (0.01703 kg/s, `expected:59`,
  `kpi expansionValve massFlow`).
* What the run prints (`expected`): shaft work 5.064 kW (line 22), evaporator
  duty +18.467 kW (42), condenser duty -23.531 kW (31) of which latent -19.117
  and sensible -4.414 (32-33), compressor outlet 402.88 K against the
  isentropic 373.51 K (17-18), entropy generated in the compressor 3.263 W/K
  (23), pressure ratio 4.645 (27), the two `Tsat` (36, 47), vapour fraction
  after the valve 0.1634 (64), and the valve's volumes: `Q_in`, `Q_out`,
  `rho_in` 587.6, `rho_out` 14.36, `rho_L_out` 652.0, `rho_V_out` 2.391 kg/m3,
  `volumeRatio` 40.92 (53-66).  Boundary: `W_shaft_kW` and a residual of
  1.0e-12 kW (67-72).
* Second law: `reports/balances/exergyBalance_byUnit.csv` and the entropy
  ledger, quoted in `README.md:31-34` (valve 0.348, evaporator 0.000,
  compressor 0.973, condenser 0.524 kW destroyed; cold 2.456 and rejected heat
  0.764 kW of exergy; the sum is the shaft work).
* The engine prints NO coefficient of performance (`README.md:29-30`).
* Not in the case (`README.md:114-120`): pressure drop, an approach
  temperature in either exchanger, a source or a sink stream, a compressor
  map, motor loss, any size.

`tutorials/steady/power/heatPump02_water_vacuum_cycle`: the same four unit
and stream names (`system/flowsheetDict:46-89`) with water on IAPWS-IF97
between 872.57 Pa and 7384.4 Pa (lines 53, 75), plus two separate lines
(`liquidPump`, `motiveBoiler`, lines 91-112).  Cold 42.201 kW, compressor
8.651 kW, outlet 529.62 K, vapour fraction after the valve 0.0589
(`README.md:26-31`).  Read by the chapter `cold-from-heat`
(`gui/src/ui/methods/coldFromHeatFacts.ts:49`).  Its README says what the
scene must not pretend: "the case shows the work and the temperatures, not
the machine's size" (`README.md:49-51`).

### 2.2 The knobs that already re-run the engine

`gui/src/ui/methods/heatPumpCycleFacts.ts:174-180` declares five knobs with a
MEASURED domain (the 32 corners of `heatPump01.../README.md:49-106`, walked by
`gui/tests/heatPumpLive.test.ts`): evaporating temperature 240 to 283.15 K,
condensing temperature 298.15 to 343.15 K, isentropic efficiency 0.60 to 1.00,
superheat 0 to 10 K, subcooling 0 to 10 K.  Each release of a slider chains
two engine runs (`HeatPumpCycleTool.tsx:189-198`): the properties case
`props/thermo/refEoS03_ammonia_dome` with the two temperatures written into
its `evap` and `cond` lines (`heatPumpCycleFacts.ts:188-193`) gives the two
saturation pressures, which the cycle case takes as the valve's `P` and the
compressor's `P_out` together with `eta` and the `superheat` / `subcool`
words (`:207-223`).  The domains are declared in
`bin/curate/check_lesson_knob_domains.py:194-207`.

Two consequences for the request:

* "Source and sink temperature" as the owner said it do not exist in the
  engine's case: the knobs are the EVAPORATING and CONDENSING temperatures.
  The scene keeps the chapter's names and states in its caption that the
  source must be warmer than the first and the sink colder than the second,
  by an approach the case does not model.
* "Fluid" is not a scalar override.  Live fluids on a reference surface are
  ammonia (`heatPump01`) and water (`heatPump02`).  The other reference
  equations in the tree (`data/standards/parameters/Helmholtz/`: CO2, N2,
  CH4) do not condense at the chapter's condensing range, and fluids on a
  cubic equation of state wait for request M1 of C776
  (`docs/design/c776-heat-pumps-and-cold-from-steam.md:597-607`: two homes for
  a pure fluid's saturation temperature).  The fluid control of the scene is
  therefore a choice between two CASES (section 5.2).

### 2.3 Where the chapter draws the machine today

`HeatPumpCycleTool.tsx:552`: the block `devices` (step 2, "The four devices")
is `<HeatPumpSchematic run={run.cycle} />` over `DevicesCard`.  The schematic
(`heatPumpFigures.tsx:44`) is an SVG of four boxes with the engine's state on
each line.  `run` (`HeatPumpCycleTool.tsx:522`) is the knob-following run,
with the last solved state kept on screen while a new one solves
(`:518-521`).  The numbers come from `state()` (`heatPumpCycleFacts.ts:85`),
`energy()` (`:96`), `cops()` (`:120`), `carnot()` (`:128`),
`statesSpecific()` (`:239`) and `exergyLedger()` (`:312`).

### 2.4 The glass kit and its pattern

* Kit: `gui/src/ui/glassLab/mountGlassLab.ts:22-41` (`Kit`: materials, colour
  ramp, see-through layer, instance pool, `schematicTwin`, `schematicOnly`,
  `pickable`), `:43-46` (`KitScene`: `update(state, dt, t)`, `dispose()`);
  three view modes `real | augmented | schematic` (`glassLab/modes.ts:14`);
  number-record tween (`glassLab/tween.ts:36`); quality tiers with step-down
  (`glassLab/quality.ts:60-79`).
* Shared instruments: `experiments/glass3dParts.ts:48` (`buildDial`) and
  `:85` (`buildThermometer`).
* The pattern of a scene (C679 L4): a PURE module
  (`experiments/throttle3d/throttleScene.ts:42`, `sceneState` from engine
  rows; `:37-39`, needle angle, thermometer fraction, tint position), a
  component that builds meshes (`throttle3d/Throttle3D.tsx:33`), lazy-loaded
  by the consumer (`experiments/ThrottleBench.tsx:50`), the SVG drawing kept
  beside it as the fallback without WebGL2 (`glassLab/webglProbe.ts:9,20`),
  a banner stating what is schematic (`Throttle3D.tsx:25`), tests on the pure
  module (`gui/tests/throttle3d.test.ts`, `boil3d.test.ts`).
* Live knobs on a glass scene: `glassColumnKnobs.ts:73-89` (scalar overrides,
  a knob at the case's value writes nothing, out of range refuses) and the
  transition banner `:99` ("Moving between two steady states (interpolated,
  not simulated)").
* One arrow scale for every flow: `glassColumn3d/arrows.ts:6-7`.

### 2.5 C1004 decisions that bind this design

`docs/design/c1004-turbine-compressor-stages-3d.md`, section 10: totals are
read from `globalEnergyBoundary`, entropy from the second-law ledger only
(R3-R5); a quotient shown on the page is of two engine rows of the SAME run
(R1); the stage scene (`experiments/stages3d/`, section 4.1) is not built yet
(no such directory on the branch).  Scale: C1004 moved its cases from 1 mol/s
to 100 kg/s of air because a 10 kW machine is not an industrial one (BACKLOG
C1004).

## 3. Scale: what "typical" means here

Measured: `heatPump01` circulates 0.01703 kg/s and its compressor takes
5.06 kW.  That is a household appliance.  The process heat pumps the tree
already carries are three orders larger: the vapour-recompression compressor
of `tutorials/steady/distillation/column44_klemola_mvr` takes 754.4 kW
(`expected:29`) to deliver 7469 kW at the reboiler (`expected:55`); the
ammonia refrigeration duty of the reference plant's chiller is 21 873 kW
(`tutorials/plant/ammoniaPEQ_baseCase/expected:3048`).

**Decision: both cycle cases circulate 1 kg/s of working fluid.**

* Ammonia at the declared point then reads (the golden rows times
  1/0.01703, to be RECORDED by S1, not typed): shaft work 297.4 kW, cold
  1084.4 kW, heat delivered 1381.8 kW, suction volume 0.418 m3/s.  A
  megawatt-class process machine, the same order as column44's compressor.
* At 1 kg/s a duty in kW and a specific energy in kJ/kg are the same digits:
  the lengths on the log P-h diagram (`specificEnergies`,
  `heatPumpCycleFacts.ts:278`) ARE the duties of the energy card.  The page
  shows fewer distinct numbers, each in one home.
* Nothing intensive moves: temperatures, pressures, vapour fractions, both
  coefficients of performance and the Carnot bounds are ratios of extensive
  rows or state properties (pure fluid, no pressure drop, flow-independent
  specifications).  S1 proves it row by row (section 7).
* Rejected: 20 kg/s (the reference plant's chiller duty).  It loses the
  kW = kJ/kg reading for no gain in the picture, which is not to scale.

Grammar: `componentMassFlows { NH3 3600 kg/h; }`, as
`tutorials/steady/rotating/stages01_air_compressor_chain/0/feed` declares its
air.  Four stream files in `heatPump01/0/`, eight in `heatPump02/0/` (the
pump and boiler lines move with the loop so that the pump-to-compressor ratio
of `cold-from-heat` is unchanged).

## 4. What the student sees

### 4.1 The scene (`gui/src/ui/methods/experiments/heatPump3d/`)

One closed glass loop on the bench, the four organs where the SVG schematic
puts them (`heatPumpFigures.tsx:77-80`), so the fallback and the scene read
alike.

* **Evaporator** (cold, low pressure): a horizontal glass shell cut open,
  one pass.  The fluid enters as mist over a film of liquid and leaves as
  clear vapour; the liquid thins along the pass.  Bubbles rise from the film
  while both phases are present (the pool of `boil3d`).
* **Compressor**: a glass casing with one moving element on a shaft and a
  motor stub.  Suction pipe wide, discharge pipe narrow (schematic until
  E2).  The discharge glows by the engine's outlet temperature; a ghost
  marker on the discharge thermometer shows the isentropic outlet
  (`T_out_isen`), so the knob "efficiency" is seen as the gap between two
  marks.
* **Condenser** (hot, high pressure): the twin of the evaporator, drawn in
  zones along the pass: a dry superheated zone, then a zone where liquid
  gathers, then (with subcooling) a flooded zone.  The zone lengths are in
  proportion to the DUTY of each (section 4.3), not to an area.
* **Expansion valve**: the needle valve of `throttle3d`, liquid in, a jet of
  mist out.  No arrow of heat or work touches it.
* **Flow direction**: beads carried along the pipes (the kit's instance
  pool), dense and slow where the fluid is liquid, sparse and fast where it
  is vapour.  Their speed is a drawing.
* **Instruments**, all engine rows: a thermometer at each of the four states
  (stream `T`), one dial on the low-pressure side and one on the
  high-pressure side (stream `P`).  Fixed scales chosen from the knob domain:
  230 to 700 K (the hottest corner prints 688.9 K, `README.md:85`); dials to
  5 bar and 40 bar (the saturation pressure at the domain's ends is 1.022 bar
  and 33.12 bar, `refEoS03_ammonia_dome/expected:35,71`).
* **Energy arrows** (schematic and augmented modes): heat into the
  evaporator, work into the compressor, heat out of the condenser, widths on
  ONE scale (the rule of `glassColumn3d/arrows.ts:6-7`), each labelled with
  its kW.  The picture of the first law: the wide arrow out is the two
  arrows in.
* **Badge** beside the picture: coefficient of performance of cooling and of
  heating, each beside its Carnot bound and the fraction reached.
* **Pick**: a click on an organ opens its card: the unit's KPIs, its row of
  the exergy ledger (exergy destroyed), each tagged engine or page as the
  chapter's tables are (`HeatPumpCycleTool.tsx:66-73`).

### 4.2 The three modes

* `real`: clear glass, the fluid as it would look (colourless vapour, clear
  liquid, mist), instruments only.
* `augmented` (default): the fluid tinted, see 4.3.
* `schematic`: the kit's flat twins, the energy arrows and the state numbers
  1 to 4 of `STATES` (`heatPumpCycleFacts.ts:61-66`).

### 4.3 What is an engine number and what is a drawing

Two channels, never mixed: **colour is temperature, body is phase.**

| what is drawn | driven by | origin |
|---|---|---|
| tint of the fluid in each pipe and zone | stream `T` on the kit's ramp over the fixed 230-700 K scale, legend on screen | engine |
| thermometers, dials | stream `T`, `P` | engine |
| isentropic mark on the discharge thermometer | `kpi compressor T_out_isen` | engine |
| mist density after the valve | stream `vf` of `twoPhaseLP` (mass fraction) | engine |
| the liquid's share of the pipe after the valve, BY VOLUME | `(1 - x_mass_out) * rho_out / rho_L_out` of the valve (`Valve.cpp:314-322`, homogeneous, no slip, `:234`) | page quotient of three rows of one unit; removed by E2 |
| condenser zones | `Q_sensible_kW` and `Q_latent_kW` of the condenser (`PhaseChanger.cpp:832-833`); with subcooling the sensible part is split by the page as `m (hL_sat - h_1)` from the dome row and the stream (section 6, E3) | engine; page split until E3 |
| width of the three energy arrows | `energy()` | engine |
| coefficient of performance, Carnot bound | `cops()`, `carnot()` (one home, `copArithmetic.ts`) | page arithmetic on engine rows; E1 |
| size and shape of every organ, tube counts, pipe bores, the compressor's type and speed, bead speed, bubble and mist sprites | nothing | DRAWING |

The volume line is the scene's own lesson: after the valve 16 % of the MASS
is vapour and, from the same valve rows, under 2 % of the VOLUME is liquid
(0.8366 x 14.36 / 652.0 = 0.018 at the declared point).  One typed prediction
(`PredictField`, `experiments/ExperimentFrame.tsx:59`) asks for it before the
card shows it.  No other prediction is added: the chapter has two.

Banner under the picture, always visible (the form of `Throttle3D.tsx:25`):
"States, duties and work computed by the engine.  The tint is temperature,
the liquid and mist follow the engine's vapour fraction, the condenser zones
follow its duties.  The organs, their sizes, the pipes, the compressor's
mechanism and the speed of the flow are a drawing, NOT to scale: the case
carries no geometry, no pressure drop and no approach temperature."

### 4.4 One quantity, one value (what the reader sees twice)

| quantity | shown in | one home |
|---|---|---|
| T, P, vapour fraction of states 1-4 | SVG labels, DevicesCard, thermometers, dials, pick cards, T-s and P-h points | `state()` `:85` |
| W, Q_e, Q_c | EnergyCard, opening sentence, energy arrows, pick cards | `energy()` `:96` |
| both COP and both Carnot bounds | opening sentence, CopCard, CarnotCard, badge | `cops()` `:120`, `carnot()` `:128` |
| isentropic outlet, entropy generated | cards, discharge mark, pick card | `kpi()` `:72`, ledger |
| exergy destroyed per device | ExergyCard, ExergyBar, pick cards | `exergyLedger()` `:312` |
| vapour fraction after the valve | DevicesCard, mist, pick card | `kpi(VALVE, "vf")` |

The scene module imports these functions and declares no reader of its own.
A test asserts that every label string of the scene equals the string the
chapter's card prints for the same run.

## 5. Interaction

### 5.1 Knobs

The scene mounts a second view of the chapter's `KnobPanel`
(`HeatPumpCycleTool.tsx:219-261`) beside the picture, bound to the same
`knobs` state (`:513`), so a slider moved in either place is one value and
one engine run.  No new knob, no new domain row.  While a run is pending the
picture tweens from the last solved state under the column's banner text
(`glassColumnKnobs.ts:99`); a refused run leaves the last state, greyed, with
the engine's sentence (`HeatPumpCycleTool.tsx:254-259`).

What each knob does to the picture, all through engine rows: evaporating
temperature moves the low dial and the cold tints; condensing temperature the
high dial and the hot tints; efficiency opens the gap between the discharge
mark and its isentropic ghost and widens the work arrow; superheat adds a dry
zone at the evaporator's end; subcooling a flooded zone at the condenser's
end and thins the mist after the valve.

### 5.2 Fluid

A two-way control: ammonia (`heatPump01`, all five knobs) or water under
vacuum (`heatPump02`).  Water is requested only when chosen (one extra live
run).  In S2 its picture follows the case at its declared temperatures with
the efficiency knob live (`eta`, occurrence 1 of `flowsheetDict`; occurrence
2 is the pump's, line 99); its temperature knobs are disabled with the reason
on screen.  They need a saturation companion for water whose two `T` lines
can be overridden: the flowsheet names "the companion run" without a path
(`heatPump02.../system/flowsheetDict:22-25`) and none was found under
`tutorials/props` with those temperatures.  S1b measures this and, if it
holds, adds the companion and the measured box.  The low dial changes scale
with the fluid (kPa for water) and says so.

## 6. Requests to the engine session

None blocks S1 or S2.  Each removes a piece of page arithmetic or a
"drawing" row of section 4.3.

* **E1 (convenience): the cycle's coefficient of performance as an engine
  row.**  Evidence: the run prints no COP (`heatPump01.../README.md:29-30`);
  the views of `system/postDict` "compute nothing" and read only unit KPIs
  and stream T, P, F, vf (`postDict:12-16`, `:26-30`); the page's one home is
  `copArithmetic.ts` (`heatPumpCycleFacts.ts:36-40`).  Request: a view cell
  that is the declared quotient of two cells of the same view (duty over
  shaft work; a temperature over a temperature difference), printed by the
  engine and golden-pinned.  Until then the badge reads `cops()` and
  `carnot()` and is tagged page.
* **E2 (needed for any "to scale" pipe): volumes at the compressor.**
  Evidence: `Compressor.cpp:225-241` publishes work, temperatures, ratio and
  `dS_gen` and no density or volumetric flow; the valve publishes both ends
  (`Valve.cpp:314-322`); a stream result carries no density
  (`gui/src/adapters/SolverAdapter.ts:47-84`).  Request: `Q_in`, `Q_out`,
  `rho_in`, `rho_out` on the compressor under the valve's names and the
  valve's refusal rule, and the liquid volume fraction of a two-phase end on
  the valve.  With them the suction and discharge bores are drawn in the
  ratio of the two volumetric flows and the "by volume" line is one engine
  row.  Today the suction density is printed only by accident of a saturated
  suction (`rho_V_out` of the valve), wrong as soon as superheat is not zero.
* **E3 (small): the phase changer's sensible duty by side.**  Evidence:
  `PhaseChanger.cpp:832-833` publishes `Q_latent_kW` and ONE
  `Q_sensible_kW`; with subcooling the condenser's sensible duty is
  desuperheating plus subcooling and cannot be split from the KPIs.
  Request: `Q_desuperheat_kW` and `Q_subcool_kW` (and their mirror on an
  evaporator with superheat), summing to the sensible row.

Not a request but a follow-up to measure (not part of C1010): a cycle whose
evaporator and condenser exchange with a real source and sink stream at an
approach, which is what "source and sink temperature" means to an engineer.
Whether the shipped exchanger units close such a loop is not measured here.

## 7. Slices (Sonnet builders, about 60 tool calls each)

**S1a -- scale (cases).**  Owns: `heatPump01.../0/*`, `heatPump02.../0/*`,
both `expected` (by `bin/runTests --record`, never typed), both READMEs (the
32-corner table re-walked), the hand-anchor comment and row of each
`expected`, `gui/tests/heatPumpCycle.test.ts:74-76`, `heatPumpFixtures.ts`,
`heatPumpLive.test.ts`, the fixtures of `cold-from-heat`,
`docs/tutorials-catalogue.md:329-330`, the two Tutorials Guide entries.
Acceptance: every INTENSIVE golden row (T, P, vf, ratio, eta, Tsat, the
valve's densities and `volumeRatio`) equal before and after to 1e-9
relative, listed in the commit; every extensive row equal to the old one
times the flow ratio to 1e-9; boundary residual at round-off; the anchor row
re-derived by hand (`1 kg/s x (1 595 949.5 - 511 555.5) J/kg`); reach from
`bin/integrate --plan`: the two cases, the two chapters' tests, `--gui`.

**S1b -- water companion (measure, then build or refuse).**  Finds or adds
the properties case that gives water's two saturation pressures from two
overridable `T` lines; measures the largest box that exits 0 inside IF97 for
`heatPump02`; records it in the README as `heatPump01`'s is.  If no box is
worth showing, the water picture stays at its declared point and the slice
says so.

**S2 -- the scene.**  Owns: `experiments/heatPump3d/heatPumpScene.ts` (pure:
scene state from a `RunResult` through the facts functions; scales; zone
fractions; readout strings), `HeatPump3D.tsx` (meshes on the kit), additions
to `experiments/glass3dParts.ts` shared with C1004 S3 (a glass pipe along a
path with tinted segments, the bead stream, the energy arrow), the mount in
`HeatPumpCycleTool.tsx:552` (lazy, the SVG schematic kept as fallback and
beside it), the second knob view, the fluid control, the prediction,
`gui/tests/heatPump3d.test.ts`.  Acceptance: zero physics in the scene
module (no constant with a unit other than the two display scales, held by
the lesson gates); the label-equality test of 4.4; mapping tests at the
declared point and at four corners of the box; no WebGL2 gives the SVG and
the kit's fallback line; headless stills (software GL) of the three modes at
the declared point, at `eta 1` and at the hottest corner, sent to the owner
with their state named; `--gui` green.  Whichever of this slice and C1004 S3
lands second imports the other's parts and adds none twice.

**S3 -- go-live and documents (CLAUDE.md section 3).**  Theory Guide: a
paragraph in `sec:heat-pump-cycle` (`docs/theoryGuide.tex:27651`) stating
the mapping of 4.3 as implemented and the homogeneous volume relation with
its source line; the chapter's Theory link already opens that label
(`registry.ts:521`).  EduTools Guide (`docs/eduToolsGuide.tex`, the
paragraph above line 1206).  `docs/ai/edutools.md:38`.  Catalogue rows.
PDFs rebuilt.  BRAIN row.  Acceptance: the four items of section 3 of
CLAUDE.md; `check_one_number` and the lesson gates green; the owner has seen
the screen (no architect has a browser: the stills are named as stills).

**S4 -- after E2/E3.**  Bores from volumetric flows, the volume fraction and
the zone split as engine rows; the corresponding lines leave the banner.

## 8. Rejected alternatives

* A separate tool with its own runs: a second home for every number of the
  chapter.
* Organ sizes computed in TypeScript from a typed heat-transfer coefficient
  or a swept volume: physics in the page, and a constant standing in for a
  property.
* A fluid list on a cubic equation of state: shows two saturation
  temperatures at one pressure until M1 lands.
* Reusing the multi-stage casing of C1004 as the compressor: this case has
  ONE machine with one efficiency; rows of blades would claim stages the
  engine does not have.

## 9. Risks and what is not known

* No screen has been seen; stills are software-GL renders.
* The chapter already keeps nine chained runs alive
  (`HeatPumpCycleTool.tsx:200-206`); the WASM time of a knob release with a
  3D scene on the same page is not measured.  S2 measures it and, if it is
  slow, the scene pauses its animation while a run is pending.
* S1a moves numbers that two live chapters, two READMEs and the guides
  quote.  The acceptance is written so that only extensive rows may move.
  If the review prefers not to touch the shipped cases, the fallback is to
  keep them and say on the picture that it is a 5 kW machine; the design
  does not recommend it.
* Tint by temperature over 230-700 K makes the 45 K between evaporator and
  condenser a small step of colour beside the discharge; the thermometers
  carry the reading.  A two-range ramp is a drawing choice for S2 to try on
  a still.
* The compressor's mechanism is a drawing of no particular machine type;
  a reader may take it for a statement.  The banner says it is not.
* Water under vacuum: the suction volume per kW is the fact that matters
  and it is exactly what the picture cannot show to scale before E2.
* The "by volume" quotient uses the valve's homogeneous no-slip volume; a
  real two-phase line slips.  The card names the assumption with the
  engine's own words.
* The predicted megawatt numbers of section 3 are the goldens multiplied by
  hand; they are not results until S1a records them.

## 10. Architect's decisions on the review (2026-12-20)

Review: `docs/reviews/2026-12-20-c1010-design-review.md`.  Every S1 and S2
finding is accepted; these decisions replace the sections they contradict.

* **R1 (S1-1).** The compressor's `dS_gen` is molar (J/(mol K)); the view
  column that labels it W/K is removed from both `postDict` in S1a-1.  The
  entropy made by the compressor is shown from the second-law ledger only
  (one home).
* **R2 (S1-2).** No fluid toggle.  The same scene mounts in two chapters,
  each on its own chapter's run: `heat-pump-cycle` (ammonia, five knobs) and
  `cold-from-heat` (water under vacuum, its own knobs).  Section 5's "fluid
  choice" is withdrawn.
* **R3 (S1-3).** S1a is split.  S1a-1: the two cases to 1 kg/s by
  `componentMassFlows`, re-recorded by `--record`, the `postDict` fix of R1,
  READMEs, and a written list of every golden row in three named sets
  (equal; scaled by the mass factor; round-off or new), the ratio test at
  1e-6 relative on the scaled set.  S1a-2: a recorder
  `bin/curate/c776_heatpump_fixtures.py` with `--check` for the four
  recorded fixtures, `refEoS03_ammonia_dome/README.md` and its Tutorials
  Guide copy, `coldFromHeat.test.ts`, the guides and PDFs.
* **R4 (S2-1).** S2 builds the scene unmounted (tests, headless stills); S3
  mounts it and documents it in one commit (Theory Guide, EduTools Guide,
  catalogue, docs/ai, capability index, PDFs).
* **R5 (S2-2).** The desuperheat/subcool split of the condenser's sensible
  duty is one page function in the facts module, marked page, ammonia only,
  held to the engine's `Q_sensible_kW` at 1e-6; E3 stays a request.
* **R6 (S2-3).** The COP badge reads `copArithmetic.ts` and carries the page
  mark; `g3/g4/g5` move from `HeatPumpCycleTool.tsx` to the facts module.
  E1 is not needed before go-live.
* **R7 (S2-4).** The work arrow is labelled "shaft work"; no electric number
  and no motor in the scene.  The chapter's "Electric power" lines are a
  separate fix in S1a-2 (they must name the drive efficiency the run uses).
* **R8 (S2-5).** Arrows carry magnitudes from one facts function (as
  `specificEnergies`), the sign is the arrow's direction.
* **R9 (S2-6).** The scene loads when its step is visible; the quality
  monitor is armed after the chained runs are idle; the WASM time of one
  knob release is measured in S2 and written in the design.
* **R10 (S2-7).** S1b adds a `steamTables` (IF97) saturation case for the
  water cycle on the `plateau` pattern of `steam04_rankine_dome` (never
  IAPWS95: a second saturation home), with `eta` occurring once and `P_out`
  once per compressor stage so the knobs can address them.
* **R11 (S2-8).** 1 kg/s for both fluids.  The water cycle's suction volume
  (about 147 m3/s) is stated in its README and in the scene's caption.
* **R12 (S2-9).** Each slice names the gates it must pass by name; banner and
  caption sentences are worded as what the scene draws, not as absences; S1b
  ends with a measured yes/no (the case runs and its saturation rows equal
  the cycle's to 1e-6); S4 is cut until E2/E3 land.
* **R13 (S3 notes).** Taken as written into the S2/S3 briefs: say once that
  the case circulates 1 kg/s; re-read Problems 1 and 4 after the rescale;
  the scene's prediction uses `LessonDoc.predictions`; one `KnobPanel`
  state (the scene reads it, it does not own a second); the tint ramp is
  decided on the first still.

## 11. The scene on water, and the volume beside it (2026-12-25)

S3 for `cold-from-heat`, after R2, R11 and R13.

* **What is mounted.**  The scene of `heat-pump-cycle` in the second section,
  on water.  `HP_DIALS` gives each fluid its dials (ammonia in bar, water in
  kPa, 4 and 12 full scale); nothing else of the scene knows the fluid.
* **Recorded states, not live ones.**  R10 asked for a chained saturation case
  and live knobs.  Replaced: `bin/curate/c1010_cold_water_rows.py` stores
  sixteen pairs of temperatures (evaporating 278.15 to 293.15 K, condensing
  303.15 to 318.15 K, steps of 5 K) on water AND on ammonia, each row in the
  shape of a run result, so the page reads it with the functions it uses on a
  live run.  The knobs step through the rows and the scene follows the hand.
  Reason: the comparison needs a second fluid at the same temperatures, which a
  live page would pay with four engine runs a step.
* **The volume has its own picture.**  The loop is not to scale and cannot be
  made so: at the size at which the compressor is legible the ammonia pipe would
  be a hair or the water pipe wider than the machine.  `vaporVolume3d` draws
  only the two suction pipes (one vapor speed, 20 m/s, assumed) and the cube of
  the vapor of one second, both at 1 to 5, beside a ruler of 1 m.  It opens after
  a prediction (3, 30, 300 or 3000 times).
* **Same cold, not same mass.**  R11 fixed 1 kg/s for both fluids.  The scene of
  the loop keeps it; the comparison uses 100 kW of cold, because a buyer asks for
  cold.  The ratio is 278 at 278.15 / 313.15 K (605 for the same mass) and 175 to
  285 over the table.
* **Found while comparing.**  The two compressors take almost the same power
  (20.5 and 19.4 kW): vacuum costs size, not power.  The text says so.
* Not done: a real suction line under vacuum is sized by its pressure drop, and
  the comparison uses one speed for both; the scenes were seen in a headless
  browser at 1280 and 390 px, not on a graphics card.
