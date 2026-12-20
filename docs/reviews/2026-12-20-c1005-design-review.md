# C1005 design review -- boiler, condenser and deaerator in a 3D cut-away

Kind: INDEPENDENT REVIEW of `docs/design/c1005-steam-cycle-equipment-3d.md`
at `a34a5688ec` (branch `claude/choupo-simulator-new-session-s494v2`).
Date: 2026-12-20.  The design was read against the code of that commit; the
runs below were made with the primary checkout's `choupoSolve` on copies of
the designer's scratch cases (`boil3`, `boil4`, `dea1`, `cond1`, `cond2`) and
their generators (`mkboil5.py`, `mkdea.py`, `mkcond.py`).  Nothing here is a
golden.  The design itself was not edited.

Verdict: every number that was re-run is right, and both engine defects
(C1007, C1008) are real.  Four things block the build as written (findings
1 to 4): one knob produces a deaerator with no steam in it, one experiment
shows a number made by a flowsheet that is not the equipment, the request
that repairs C1008 does not catch the case it is written for, and the boiler
experiment that ends on the page's own "not a boiler" sentence is built on
that defect.  The rest are changes to make before slice 1 is briefed.

## A. What was reproduced

All runs exit 0; laws as stated.

| claim of the design | design | this review | |
|---|---|---|---|
| boiler chain, 1.5 mol/s of gas: Q superheater, evaporator, economiser | 11.543, 26.468, 15.193 kW | 11.5433, 26.4683, 15.1925 kW (`energyBalance_byUnit.csv`) | equal |
| gas T: after SH, after evaporator, stack | 1282.24, 776.73, 461.07 K | 1282.235, 776.732, 461.072 K | equal |
| water T: economiser out, drum | 563.16, 568.16 K | 563.159, 568.159 K | equal |
| laws at 1.5 mol/s | mass, elements, energy HOLD | the same; second law 6 hold | equal |
| 1.3 mol/s: stack | 281.30 K | 281.300 K; all laws HOLD, second law 6 hold | equal |
| 1.25 mol/s: stack (C1008) | 226.41 K, all HOLD | 226.414 K; mass, elements, energy HOLDS; "second law (alarm): 6 hold, 0 violate" | equal |
| C1007 (`boil3`): evaporator fed by `outletState saturatedLiquid` | Q 0, streams 23.727 -> 49.696 kW, energy VIOLATES, exit 0 | `evaporator,23.7272,49.6964,25.9692,0.0000,0.00`; "energy VIOLATES: 1 unit(s) outside the band: evaporator; an alarm, the exit code is unchanged"; exit 0 | equal |
| condenser, 0.1 bar, 24 tubes, coolant 293.15 K | Q 338.29 kW, U 3477.1, h 10 504, wall 310.41 K, vf 0.7263, Tsat 318.96 K | 338.2934, 3477.09, 10 504.3, 310.415, 0.72628, 318.958 | equal |
| condenser with 1 % air at 318 K: vent air, vent steam, hotwell O2 | 0.0360, 0.7165, 4.54e-8 kmol/h | 0.03600, 0.71646, 4.5429e-8 kmol/h; Q 35.008 kW | equal |
| the same, vent steam at 303 K | 0.0262 kmol/h | 0.02618 (reached by a second zone, finding 2) | equal |
| deaerator, 80 kmol/h of steam, 1.2 bar: T, residual O2 | 377.66 K, 48.3 ug/kg | O2 2.93399e-5 in 1078.586 kmol/h of water = 48.3 ug/kg (the reviewer's division, molar masses 31.998 and 18.015) | equal |
| stripper refusal on the feedwater | "not a liquid (vapour fraction 6.02069e-06 ...)" | `dea2/log:133`, word for word | equal |
| IF97 beside a wet gas | energy refused | `boil2/log:375`, "IF97 cannot do mixtures (v1)" with water x = 0.17 | equal |

No number differed.  ONE statement of the design is contradicted by its own
scratch log (finding 6): the Henry extrapolation IS announced.

Seen in the same runs and used below:

* The cause of C1007 can be read in the code (section B).
* Hand checks: IF97 h_fg at 80 bar is 1441.4 kJ/kg, x 18.015 g/mol = 25.97 kW
  per mol/s (engine latent 25.969); h(773.15 K, 80 bar) - h_g = 640.8 kJ/kg =
  11.54 kW (engine 11.543); the one-stage deaerator obeys x = y P / H with
  the record's van't Hoff H(377.66 K) = 1.47e10 Pa: 0.00334 x 1.2e5 / 1.47e10
  = 2.7e-8 mole fraction = 48.5 ug/kg.
* A drum WITH blowdown at the drum's own temperature runs today (finding 8).
* The water streams sit on IF97's own datum (feedwater 8.0356 kW per mol/s at
  378.15 K) and the gas streams on the elements datum in the same case; the
  log says so (`[properties] datum: the pure-fluid enthalpy and entropy sit on
  the method's own datum`).  They never mix here, so nothing is wrong, but it
  bears on E3 (finding 12).

## B. File:line claims

Checked and right: `PhaseChanger.H:29` (aliases), `:44-56`, `:120-128`;
`PhaseChanger.cpp:285-293`, `:832-833` (the two KPIs are lines 834-835; the
split is computed at 696-756), `:905`, `:937-942`, `:1360`;
`HeatExchanger.H:75-92`; `HeatExchanger.cpp:1247-1266`, `:1406-1410`,
`:1432-1436`; `SecondLawLedger.cpp:215`; `ThermoPackage.cpp:2096`;
`Mixer.cpp:565`; `ShellTubeHX.cpp:867`, `:1625`; `curriculumTree.ts:168`,
`:172`, `:419`, `:566`; `utilitiesHeatLesson.ts:358`, `:404`, `:547`;
`UtilitiesHeatQualityTool.tsx:703`; the three Henry records (H_ref, heat of
solution, `Trange (273 373)`); the kit files of section 4;
`bin/curate/c1001_minlp_runs.py`; `docs/architecture/edutools-builder-brief.md`;
the labels `sec:rankine-cycle`, `sec:henry`, `sec:thermosiphon-reboiler`,
`sec:condenser-zones`; `phasechange01` golden rows -556.38 and -74.02.

Corrections:

* The stripper's sentence about steam lives in
  `src/unitOperations/separation/KremserAcceptance.cpp:226`, not in
  `Stripper.H`.
* `column32b`'s golden rows are keyed `column25/reboiler`
  (`values.circulationRate 22.2571`, `values.exitVapourFraction 0.08093`,
  `expected:140`, `:153`): the link card must read that key.
* "Existing keys `Fair1960`, `SerthLestina2014`": they are `\cite` keys of
  `docs/theoryGuide.tex`.  `gui/src/ui/methods/lessonReferences.json` holds
  Serth & Lestina as a text record (lines 1403, 4480) and no Fair 1960.
* Heat wires are carried by 17 flowsheets under `tutorials/`, not only by
  `heatlink01` and `heatlink02` (finding 3).

The cause of C1007, read: `PhaseChanger.cpp:331-339` prices the inlet by
flashing it at its own (T, P) unless the feed DECLARES a phase
(`declaredInletEnthalpy`, `:266-270`).  A pure outlet is pinned only strictly
inside the dome (`:824`, `vf_out > 1e-9 && vf_out < 1 - 1e-9`), and the
stream writer writes nothing for a liquid (`StreamStateIO.cpp:438-439`,
"Liquid (vf~0) is the resolver default: nothing") while a saturated vapour
gets `phase gas`.  So a pure saturated liquid arrives unpinned exactly on the
plateau, the flash hands back the vapour branch, H_in = h_g = H_out and
Q = 0; the split then books +latent from the carried `vf` 0 -> 1 (`:753-754`)
and -latent as "sensible" (`:756`).  The designer's suspicion is confirmed.

## C. Findings

### 1. (S1) The deaerator's pressure knob turns the heating steam into water

Design 4.3: "operating pressure 1.05-5 bar (live, three `P` values)", with
the steam feed at 420 K (2.4).  The saturation temperature at 5 bar is about
425 K: at any pressure above about 4.4 bar a stream of water at 420 K is a
LIQUID.  Run (feeds and both units at 5 bar, 80 kmol/h of "steam"): exit 0,
mass and elements HOLD, mixed and deaerated at 339.58 K, the `vent` stream
EMPTY (`componentMolarFlows { }`), O2 in the product 0.0032 of the 0.0048
kmol/h fed.  Experiment 4 ("same steam margin at 1.2 and 5 bar") would show
a deaerator that neither heats nor vents, at exit 0 with every law HOLDS.

Change: the steam feed is fixed by its PRESSURE and a state that follows it
(a pure stream pinned `vaporFraction 1`, or a declared superheat over the
saturation temperature), never by a temperature typed beside a pressure
knob.  The recorded table carries the steam's own vapour fraction and the
facts test asserts it is 1 on every row.  The plume card and the oxygen
readout must have a tested state for "no vent" (also the rows below 78
kmol/h of steam).

### 2. (S1) Condenser experiment 4 reads a number the flowsheet invents

Design 2.3(b) and 4.2: "temperature of the air-cooling zone (live, both
units' T)".  Setting BOTH the condenser's `outletT` and the hotwell flash to
303 K cools ALL the condensate 16 K below the steam temperature and
equilibrates all of it with a vent that is 58 % air.  That is not an
air-cooling zone: in the equipment the zone is a shrouded part of the bundle
that only the vent stream crosses, and the hotwell stays near the steam
temperature.  The "twentyfold" rise of the hotwell's oxygen (4.54e-8 to
8.92e-7 kmol/h) is the result of that modelling choice.

Run of the equipment as it is built, four units the engine already has
(`condenser` at 318 K -> `isothermalFlash` -> hotwell and vent; the VENT
alone through a second `condenser` at 303 K -> `isothermalFlash` -> drain
and vent out), 1 % air, 0.1 bar, exit 0, mass, elements, energy HOLD:

| stream | water / kmol/h | O2 / kmol/h |
|---|---|---|
| hotwell (318 K) | 2.8475 | 4.54e-8 |
| vent leaving the main zone | 0.7165 | 0.007560 |
| drain of the air-cooling zone (303 K) | 0.6903 | 1.74e-7 |
| vent out | 0.0262 | 0.007560 |

Duties 35.008 kW and 8.613 kW.  The steam lost with the vent is the design's
0.0262 kmol/h; the oxygen returned to the condensate is 2.2e-7 kmol/h, a
quarter of the design's figure, and it comes back through a NAMED drain.

Change: `condenser03_air_in_steam` is this two-zone flowsheet; the scene's
air-cooling zone is the second pair of units and has its own rows; the knob
moves the second zone only.  Experiment 4 is rewritten on these rows
("where does the oxygen return: the hotwell or the drain?") and the sentence
"the colder condensate dissolves more oxygen ... twentyfold" is dropped.
Condensate subcooling as a cause of oxygen pick-up is a separate statement
that needs its own source before it is written.

### 3. (S1) E2 / C1008 as specified does not catch a crossing

The request: "one ledger row per HEAT WIRE ... (the entropy made by the
transfer; a negative value VIOLATES)"; BACKLOG C1008 writes it as
`Q(1/T_cold - 1/T_hot)`.  Measured on `boil4` (economiser water 378.15 ->
563.16 K, entropy change +32.460 W/K at every gas flow):

| gas / mol/s | stack / K | dS gas / W/K | dS water + dS gas / W/K | gas colder than the water it heats? |
|---|---|---|---|---|
| 1.42 | 395.92 | -27.632 | +4.828 | no |
| 1.40 | 378.33 | (not read) | (not read) | no, by 0.18 K |
| 1.39 | 369.32 | -28.879 | +3.581 | YES |
| 1.36 | 341.41 | -30.328 | +2.133 | YES |
| 1.25 | 226.41 | -38.573 | -6.113 | YES |

Between about 1.40 and 1.3 mol/s the gas leaves colder than the water
ENTERS and the pair still makes entropy: the hot end of the economiser (gas
at 700 K against water at 563 K) pays for the impossible cold end.  A sum of
entropies is necessary, not sufficient; the proposed alarm would stay silent
on exactly the range where a student first lowers the knob.

Change to the request: the test of a wire is on TEMPERATURES, under an
arrangement the wire declares (counter-current or co-current; without a
declaration the wire is NOT_JUDGED, by name): the giver's outlet against
the receiver's inlet and the giver's inlet against the receiver's outlet at
least, and the minimum approach along the cumulative duty of the two
units' own enthalpy curves where a side changes phase (the segment
machinery of `HeatExchanger.cpp:1247-1266` is the precedent).  The entropy
of the pair is a second, informative row.  Reach: 17 shipped flowsheets
carry heat wires; Main measures, before the alarm is switched on, which of
them would be VIOLATES or NOT_JUDGED, because a shipped case whose wire
crosses is a finding of its own.

### 4. (S1) Boiler experiment 2 is built on C1008 and on a verdict made in TypeScript

Design 3 (E2) and 4.1: until the engine judges the wire, "the PAGE refuses
to draw a crossed diagram as a boiler" and prints "not a boiler" from "a
comparison of two engine numbers"; experiment 2 asks the student to lower
the gas flow "until the page's sentence appears".  Three objections.
(i) The verdict that a set of states is thermally impossible is physics;
the page would hold the only copy of it (rule: no number or judgement the
user sees is made in TypeScript).  (ii) As written it compares the stack
with the feedwater; the same crossing can happen at the evaporator (gas
after the evaporator against the drum) and at the superheater (gas after
the superheater against the saturated steam, gas inlet against the steam
outlet) when the gas temperature or the pressure knobs move.  (iii) The
live knobs (gas flow, gas temperature, pressure, steam temperature,
feedwater temperature, approach) are free in `DOMAINS`, and no static range
of one knob keeps the others out of the crossed region.

Change: the experiment waits for C1008 (with finding 3's test).  Until
then: the gas-flow knob has a floor measured on the recorded sweep at the
worst corner of the other knobs; a live run whose six end comparisons (three
sections, two ends each, all engine rows) are not all positive is NOT DRAWN
and the page says "the engine did not judge this heat wire (C1008)", a
guard tested on recorded rows, not a physics sentence; ONE recorded crossed
row (1.25 mol/s) is shown as an exhibit of the missing alarm, labelled so.
Experiment 2 until then reads the two approaches as they close and stops at
the floor.

### 5. (S2) What the boiler bench is must be said: no fuel, no area, an order of sections that is not a fired boiler's

(g) of the brief.  The flue gas flow and its inlet temperature are KNOBS;
the three duties are fixed by the water side alone; the stack temperature is
a RESULT, but of a first-law balance only: `T_stack` follows from the gas
flow, nothing else.  No area, no coefficient, no fuel.  So:

* The "pinch" of experiment 2 is not a heat-transfer result: nothing in the
  case resists a small approach.  The step must say the bench answers "is
  there enough heat at a high enough temperature", not "how much surface".
* Experiment 3 ends on "the fuel saved is NOT the duty saved": there is no
  fuel row.  Drop the sentence or restate it on engine rows (the gas flow
  that returns the stack to its previous temperature, found on the recorded
  sweep).
* The scene draws a furnace with a flame, then superheater coils, then the
  evaporator bank.  In a fired water-tube boiler the furnace walls ARE the
  evaporator (the risers) and take the first, radiant share; the
  superheater follows.  Gas at 1500 K entering a superheater first is the
  arrangement of a heat-recovery generator with a gas that hot.  Either the
  case orders the gas evaporator -> superheater -> economiser (the wires
  allow any order; estimated gas at 1.5 mol/s: about 995 K after the
  evaporator, about 777 K after the superheater, 4 K above the steam it
  makes, which is itself the lesson of why reheaters and superheaters sit
  where they do; to be measured by S1), or the scene is a waste-heat boiler
  with no flame.  The drawing and the case's order must be the same.
* The gas (N2 0.87, CO2 0.10, O2 0.03, no water) is not the product of any
  hydrocarbon.  The engine has the tools to make the gas a result
  (`tutorials/steady/gibbs/gibbs05_adiabatic_flame`,
  `gibbs03_methane_combustion`): fuel and excess air in, flow, composition
  and flame temperature out, boiler efficiency a quotient of two engine
  rows.  It is blocked today only by E3 (water in the gas beside IF97).
  State it as the named limit and make it the first item of S5; E3 is then
  not "small", it is what lets the bench have a fuel.

Primary source for the section order and the definitions (pinch point,
approach point, circulation ratio): Kitto & Stultz is named "to be read";
none of these three definitions is written before it, or another primary
text in `~/Choupo-Literature`, is read (the rule of C1004's R6).

### 6. (S2) E7 is wrong on what the engine says, and its constraint cannot hold

"No line of the scratch log announces the extrapolation": the designer's own
`dea1/log:128-130` and `:293-295` do, for the three pairs ("[henry]
O2-water: evaluated at T = 420 K, ABOVE the fitted Trange (273 373) by 47 K
-- van't Hoff extrapolation, still returned; H(T) is 5.29385x the fitted
H_ref ..."), and the result JSON carries it as an advisory.  What is wrong
with the announcement is different and is the real request:

* it names the FIRST temperature at which the law was asked (420 K: the
  steam feed, which holds no oxygen), not the temperature of the answer
  (377.66 K, where H is 3.35x H_ref);
* it fires on a solver iterate: the same deaerator at 1 bar with steam at
  373 K converges at 372.71 K, INSIDE the window, and the log still says
  "evaluated at T = 406.102 K, ABOVE the fitted Trange" (a transit of the
  PH search).

Request restated: the advisory is judged at the converged state of each
stream or unit and names that temperature and its factor.  For the data
half: "every case on those three pairs inside the present window must not
move" cannot hold if the record's law changes; a temperature form with a
maximum is a second record (a new `model` word and its evaluator, the
`choupo-record` skill first) that a case SELECTS, so no shipped case moves.
The source (Fernandez-Prini, Alvarez & Harvey 2003) is a published
correlation of evaluated measurements; the architect decides whether it
counts as the primary under CLAUDE.md section 7 before the record is
authored.

### 7. (S2) The shipped deaerator runs outside its record's window; one inside it exists

`deaerator01_single_stage` at 1.2 bar and 85 kmol/h is designed to converge
at 377.87 K, 4.9 K above the O2 record's window: a shipped golden would pin
a number the record does not cover.  Measured: the same flowsheet at 1.0 bar
with steam at 373 K converges at 372.71 K (inside), vent 8.02 kmol/h,
residual O2 4.61e-6 kmol/h in 1071.99 kmol/h of water = 7.6 ug/kg (the
reviewer's division), mass and elements HOLD.

Change: the shipped case and the default of the bench are the atmospheric
deaerator inside the window; rows above 373 K are recorded sweep rows marked
"outside the record's window" from the engine's advisory once finding 6 is
repaired, and from the recorded T against the record's `Trange` (read by the
generator, not typed) until then.  Experiment 4 (pressure) waits for E7 or
is cut: its whole content is outside the window.

### 8. (S2) Blowdown from the economiser outlet is a workaround; the drum can be a unit today

Design 4.1 takes the blowdown with a `splitter` on the economiser outlet,
"5 K below the drum, said in the README", and did not run it.  Blowdown
leaves the DRUM, as saturated liquid, and the reason the design moved it is
C1007.  Run on the scratch chain (economiser `subcool 5 K`; evaporator
`outletQuality 0.98`; `adiabaticFlash` named `drum` at 80 bar with outlets
`blowdown` and `satSteam`; superheater): exit 0, mass, elements, energy
HOLD, second law 4 hold; blowdown 0.072 of 3.6 kmol/h at 568.16 K, steam
3.528 kmol/h carrying `phase gas`, evaporator 25.949 kW, superheater 11.3125
kW (0.98 x 11.5433).

Change: the case has a `drum` unit; the blowdown fraction is 1 - quality;
the scene's drum is drawn from that unit's rows.  Two cautions: the
`blowdown` stream is an unpinned saturated liquid, so nothing may consume it
until C1007 lands (a blowdown flash tank is S5); and why a boiler blows down
(dissolved solids concentrate) has no engine row here: one sentence of
general knowledge, no cycles-of-concentration number.

### 9. (S2) `subcool 5 K`: one quantity, one value

(b) of the brief.  The approach is a real design variable and the workaround
is honest as a default.  Three consequences to fix:

* The evaporator's duty (26.468 kW) is not the latent heat (25.969 kW).
  Experiment 1 ("the latent share shrinks as the pressure rises") must read
  `Q_latent_kW`, and the shares card must not call the evaporator's 49.7 %
  "the latent share"; both numbers are engine rows, each shown under its
  own name.
* The approach knob's floor (2 K) is the floor of a defect, not of physics.
  S5 says "E1 -> the economiser may end at saturation": that must be a knob
  domain widening only; the shipped case keeps its 5 K and its golden.
* `rankine05`'s boiler is one unit from the pump outlet; this boiler starts
  at 378.15 K.  Design 5.3 says the difference is "stated where both
  appear": make it a row, not a sentence -- the recorded table carries one
  boiler run at `rankine05`'s own feedwater state, whose total duty must
  equal `rankine05`'s golden boiler duty (test), so the reader sees the
  same boiler twice with one number.

The pinch marked on the T-Q diagram (776.73 - 568.16 = 208.6 K) pairs the
gas leaving the evaporator with the saturation temperature, while the water
at that station is 5 K colder (563.16 K).  That pairing is the usual
definition of a pinch point, but the design describes it as "the point where
the water starts to boil", which is a different abscissa.  The step states
the definition with its source and draws the mark where the definition puts
it (S3 if the source confirms the pairing).

### 10. (S2) Numbers the page would compute

(a) of the brief.  By C1004's decisions (R1, R11) a quotient or difference
of two engine rows of the SAME run is allowed if marked; a conversion that
needs a property is not.

* Residual O2 in ug/kg "from the stream's component flows and the records'
  molar masses: `page`" needs two molar masses in the browser.  Not allowed
  typed.  In the recorded table the generator divides (R11).  For LIVE runs
  the engine must give the mass basis: note that the dilute-package runs
  wrote no `reports/streams/streamTable.csv` at all (`dea1`, `cond1`:
  `reports/` holds balances, laws and summary only), so today the page
  would be reading `converged/` state files.  Request to add to section 3:
  component mass flows (or mass fractions) of every stream in the result the
  GUI reads; until then the oxygen readout is live in mole fraction and in
  ug/kg on recorded rows only.
* Circulation ratio 1 / 0.0809 = 12.4: allowed as a marked quotient, but it
  is `column32b`'s number and must not sit on the boiler's drum; it belongs
  on the link card only.
* "Steam per mole of air", the partial pressure of air in the vent, the
  section shares, the two approaches: quotients and differences of rows of
  one run; allowed, marked, each in one facts function.
* E6 (KPIs `y_<component>` on the phase changer) should be dropped: it
  creates a second home for the vent's composition beside the `airVent`
  stream and removes the named stream the balance rule wants.

### 11. (S2) How the deaerator's residual oxygen may be shown

(c) of the brief.  It is honest to show the number, on four conditions.

* It is named for what it is: "oxygen left by ONE equilibrium contact at
  this vent flow", never "the deaerator's outlet oxygen".  The sign of the
  error against a real unit is NOT known and the chapter must not suggest
  one: a counter-current tray section does better than one co-current
  contact at the same vent, finite mass transfer does worse, and the Henry
  law above its window errs in a direction the designer has not measured
  (the design's "probably optimistic" covers the third only).
* The lesson the engine does prove is the law of the stage: at fixed
  temperature and pressure the residual is inversely proportional to the
  vent (x = n_O2 P / (H V); 48.3 -> 21.6 ug/kg for a vent of 1.427 -> 3.195
  kmol/h, the product constant within 1 %).  Experiment 2 should say that,
  as a hand check in the case README held to golden rows, and conclude why
  real units are counter-current -- which the engine cannot run today (E5).
* No guarantee figure of a manufacturer or a standard is printed beside it
  until one is read; "the order a deaerator is sold on" (design 2.4) is
  such a figure in words and goes too.
* Experiment 3 quotes the refusal sentence of the `stripper`, a unit the
  chapter does not otherwise use.  The same fact as an engine ROW is an
  `isothermalFlash` of the feedwater at 333.15 K and 1.2 bar (vapour
  fraction 6.0e-6 and the vent's composition): use the row; keep the
  sentence for the limits.

Trays in the scene: the caption "one equilibrium stage in the engine" is
right; draw ONE contact zone (spray), not a stack of trays the engine does
not have.  CO2: as designed (molecular, said).  A primary source per
definition: Henry's constant and its convention from the record's own
source (Sander 2015), read before the step is written.

### 12. (S2) The engine requests: scope, specification, reach

(e) of the brief.

* **E1 (C1007).**  Right, and now located (section B).  "Goldens expected to
  move: none found" is not established: six shipped flowsheets declare
  `outletState saturatedLiquid` (`rankine02`, `rankine04`, `rankine05`,
  `heatPump01`, `heatPump02`, `phasechange02_saturated_mixture`).  If the
  repair pins the endpoint in the produced stream (`PhaseChanger.cpp:824`
  and its twins at `:1336`, `:1843`) or in the writer
  (`StreamStateIO.cpp:438`), their state files and every consumer of those
  streams are in reach; if it prices the inlet from the carried `vf`, the
  reach is every phase changer.  The request should name the witness
  (`boil3`: Q 25.969 kW, energy HOLDS), the two candidate homes, and those
  six cases as the delta to run; the mirror (a saturated vapour produced
  into a unit that condenses it) is already pinned by `phase gas`.
  Also: an energy alarm on a unit whose published `Q` is zero while its
  streams moved 26 kW is a GROSS failure by any reading; the request should
  ask whether `energy VIOLATES` on a unit that DECLARES its duty stays
  exit 0.
* **E2 (C1008).**  Finding 3.
* **E3.**  Restate: IF97 applies to a STREAM that is pure water; a stream
  that holds water among other components takes the generic route; a unit
  where the two would mix is refused by name.  "On one datum" is not needed
  for that and would move the enthalpy rows of every IF97 case; leave it
  out.  Reach: the property path of every case with a `pureFluids` block
  (a full-reach change by CLAUDE.md section 2, with no golden expected to
  move).  Not "small".
* **E4.**  Its own item with a designer; agreed.
* **E5.**  Two different things.  The mixer that fails on a near-pure
  plateau (`dea3`: residual 2.28e-6 against 1e-6 after 135 iterations) is a
  DEFECT with its own BACKLOG row and a diagnosis before any change (the
  mixer is on the path of most cases).  A second feed on `adiabaticFlash` is
  new grammar (backward compatible, record skill first).  Either gives the
  two-stage deaerator; ask for the first, mention the second.
* **E6.**  Drop (finding 10).
* **E7.**  Finding 6.
* **E8.**  Four items of very different size under one letter: (a) liquid
  density of water with a trace of Henry gas (small, `liquidProperty`), (b)
  a film coefficient with a non-condensable (a model, two papers to read, a
  designer), (c) the ejector (C777), (d) the thermosiphon loop outside a
  column (a sizing sheet moved to a unit, a designer).  Split into four
  rows.
* **Missing request.**  Mass basis of streams in the result (finding 10).

### 13. (S2) Condenser bench A: the shipped case condenses a quarter of its steam, and the wet exhaust is not measured

`condenser02_surface_vacuum` as designed (24 tubes, 3.77 m2) leaves a vapour
fraction of 0.726: a surface condenser that passes 73 % of its steam.  The
engine's own refusal names 20.9 m2 (about 133 tubes) as the area that
exhausts the feed.  Change: the shipped case sits just under that area
(vf out of a few per cent), and the undersized bundle is a knob position.
The limit to state with it: beyond that area the engine refuses, because the
pressure is an input (E4); a real condenser always has the margin and its
pressure floats.

The scene maps "mist density by the engine's `1 - vf` of the feed when the
case is the wet exhaust of `rankine05`".  The geometry mode writes
`kpis_["vf_in"] = 1.0` unconditionally (`PhaseChanger.cpp:1362`, "geometry
mode condenses a vapour feed") and the capacity it compares against was not
measured for a feed pinned at quality 0.89.  S1 runs `rankine05`'s exhaust
(its `vaporFraction` pin) through the geometry condenser first; if
`Q_capacity_kW` is not 0.89 of the dry value, that is an engine finding and
the mist is not drawn.

At the default knobs the controlling resistance is the COOLANT side
(`R_coolant` 1.488e-4 against `R_film` 9.52e-5, `R_wall` 4.36e-5 m2 K/W), not
the film the scene is built around: experiment 1's prediction should be
worded so that this is the surprise, and the film's card should not be the
largest thing on the screen.

### 14. (S2) Slices and the acceptance of CLAUDE.md section 3

(f) of the brief.

* S1 is four cases with goldens and READMEs, a generator with sweeps over
  four cases, a table, a facts module with its test, the catalogue, the
  Tutorials Guide and a `docs/ai` file: about three slices of 60 tool calls.
  Split as C1004 was: S1a the boiler case (with the drum, finding 8, and the
  gas order decided, finding 5); S1b the two condenser cases and the
  deaerator case (findings 2, 7, 13); S1c the generator, the table and the
  facts module.
* The Theory Guide text is in S2 and "PDFs rebuilt by the architect" in S4,
  while the cases land in S1.  Section 3 wants the four items in the slice
  that adds the capability: S1a/S1b carry the Tutorials Guide and catalogue
  rows of their cases; S2 carries the Theory Guide section, the `theory:`
  link and ITS PDF rebuild (Theory and EduTools Guides); S4 rebuilds only
  what S4 changes.
* Acceptance lists lack `check_one_number` (the chapter shows the drum
  temperature, the duties, U and the vent in three or four places each) and
  the knob-domain test at the corners (finding 4).
* The deaerator case's energy verdict is NOT_JUDGED.  A shipped case must
  hold an energy closure in every `bin/runTests` mode (CLAUDE.md section
  2): its golden pins the `globalEnergyBoundary` residual row, and the
  README says that this row, not the per-unit verdict, is the first law of
  the case.
* "Live overrides of stream-state values (`0/flueHot`, `0/steam`) are
  assumed to work ... not tried" and "WASM time not measured": both are
  the first two tool calls of S1c, before any knob is designed on them.
* S3's test of the "not a boiler" sentence goes with finding 4.

### 15. (S3) Small things

* 2.2: shares "28.5 %, 49.7 %, 21.7 %" are economiser, evaporator,
  superheater (15.193 / 53.204 = 28.56 %, so 28.6); the table's column order
  is superheater first.  One order everywhere.
* 2.3(b): the column "hotwell O2" is a FLOW in kmol/h (reproduced as such);
  the deaerator shows oxygen in ug/kg.  One unit for dissolved oxygen in the
  chapter.
* 2.3(b) at 318 K: the steam carried per mole of air (19.9) is p_sat / (P -
  p_sat) one kelvin below saturation and moves fast with that kelvin; say
  the temperature beside the number wherever it appears.
* One per cent of air by mole is far above any tight condenser's in-leakage
  (general knowledge; no figure without a source): say it is exaggerated to
  be visible, or put the knob's default lower.
* 4.2: "vacuum system (C777)" is a backlog number on a user-facing surface.
* 4.4: homes -- `gui/src/ui/methods/conceptLinks*.ts` does not exist; find
  where `pinch-composite` registers its homes before `pinch-point` is added.
* The second-law ledger makes the evaporator's entropy 3.9e-3 W/K at a
  tolerance of 1.8e-3 (HOLDS): the 5 K of sensible heating inside it.  Fine;
  the entropy card should show the three gas-to-water transfers (0.68 + 2.75,
  7.91 + 0.004, 7.93 + 5.48 W/K by pair), read from the ledger only (C1004
  R5).

## D. Not verified

* `HeatExchanger`'s specification words were not read; whether a two-stream
  exchanger could carry the economiser and the superheater (both sensible on
  both sides, so the engine itself would refuse a crossing there) with a
  tear was not tried.  Worth one run in S1a: it would remove two of the
  three wires from finding 4.
* The gas order evaporator-first of finding 5 is an estimate, not a run.
* The figure "H is overstated by about a factor of two at 378 K" that the
  reviewer remembers from the literature was not read and is not used above.
* The generator of 5.2 should assert each run's exit code before it reads a
  result: a run that does not start leaves the previous run's `converged/`
  and `reports/` in place (the reviewer's own slip, with the wrong `bashrc`
  sourced, read three stale results this way before noticing).
* No GUI code was run; the kit files exist, their reuse was not judged.
