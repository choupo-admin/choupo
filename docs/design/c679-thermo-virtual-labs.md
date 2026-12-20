# C679: virtual laboratories for the Thermodynamics family

Status: BUILT 2026-12-20 for L1, L3, L4 and L5 (experiments 1 to 4 of the page `thermo-experiments`); L2 (the heat pump) is covered by the chapter `heat-pump-cycle` (C776) and is not built here.  Written 2026-12-12 on the tree at `1fa6f7af5e`
(the branch `claude/choupo-simulator-new-session-s494v2` merged; it was already
contained).  Every engine fact carries the `file:line` it was read at; every
run number comes from a scratch run listed in section 9 (binary: the primary
checkout's `choupoProps`, which reports commit `c45cbdecd8`; data from this
worktree through `CHOUPO_HOME`; nothing written to the tree).

Not found in the merged tree, although the brief names them:
`gui/src/ui/methods/ThermodynamicSystemTool.tsx` and
`thermodynamicSystemLesson.ts`.  The entry chapter `thermodynamic-system` is
therefore treated here as NOT BUILT; no decision below depends on it.

The request (Vítor, 2026-12-12): a set of virtual laboratories that make
thermodynamics intuitive without going to the laboratory; the adiabatic piston
as the example; Pareto, so the student is not saturated.

## 1. The task, in one sentence

Before computing anything, the student states what a simple apparatus will do
(a number, typed), moves one variable, reads what the engine computes for that
state, and then finds the line of the balance that explains the difference
between the prediction and the reading.

A laboratory earns its place only if it holds ONE idea that students
commonly get wrong and that a static figure does not correct.

## 2. Decisions (summary)

| # | architect's proposal | decision | why |
|---|---|---|---|
| 1 | adiabatic piston, reversible against sudden | **KEEP, first.**  Widened by one knob: the number of pressure steps (1, 2, 4, 8, reversible), and the end of the expansion slider is P_ext = 0 (free expansion) | the idea "adiabatic is not isentropic; work depends on the path" is the most frequent first-law and second-law error; the engine computes both paths TODAY (section 5.1) |
| 2 | throttling valve | **KEEP, second, small.**  Gases only: N2 cools, H2 warms, CO2 cools more; the ideal gas does not change | `letdown` already holds the Joule-Thomson section and the flashing liquid (`letdownLesson.ts:232`, `:377`); the lab does not repeat them, it sets the valve BESIDE the piston of lab 1 on the same gas |
| 3 | rigid tank of water heated | **KEEP, third.**  Feasible TODAY with no engine change (measured, section 5.3) | the constant-volume path through the dome and the role of the critical density have no other home in the tree |
| 4 | mixing two streams of water; mixing two ideal gases | **DROP as a laboratory.**  One worked problem instead | `what-is-entropy` already carries two bodies exchanging heat (`WhatIsEntropyTool.tsx:131`) and the ideal mixing line with a composition knob (`:109-128`, `:443`); a fourth apparatus for the same line of the entropy balance is saturation |
| 5 | binary mixture boiled in a piston at constant pressure | **KEEP, fourth**, as the bridge to phase equilibrium | "a mixture boils at one temperature" is the error; `flash-operating-line` (`registry.ts:880`) starts at the balance and never shows the boiling RANGE of one closed charge |
| 6 | (coordinator, 2026-12-12) refrigeration / heat-pump cycle | **KEEP, fifth laboratory, built second.**  The engine runs an ammonia vapour-compression cycle TODAY (measured, section 5.5) | the only one of the set that schools were found to run on a bench (section 2.1); the idea "a heat pump delivers more heat than the work it takes, and less the higher it lifts" is wrong in most first answers |
| - | (considered) filling an evacuated tank from a line | RESERVE, not specified | the best illustration of why h appears (the tank ends hotter than the line); belongs to the unbuilt entry chapter; revisit after labs 1-4 are read by the owner |
| - | (considered) Carnot engine, isothermal against adiabatic compression, two blocks | REJECT | Rankine (C674 section 6), `compression` (`registry.ts:1125`) and `what-is-entropy` hold them |

Five laboratories (the ceiling; a sixth is added only by removing one).  No
engine change is REQUIRED by any of them.  One optional engine slice is named
in section 7.

### 2.1 Outside evidence (thin; reported by the coordinator, not read here)

Web research of 2026-12-12 by the coordinating session; only four sources
could be read (Edinburgh CHEE09016, Illinois, South Alabama, Cornell's
equipment list) and no further syllabus was reachable.  None of it was read
for this design, so each item is an ASSUMPTION until a builder reads the
source and it passes `check_lesson_references`:

* a refrigeration or heat-pump cycle (COP, compressor work) is a
  thermodynamics bench experiment (Edinburgh's menu: refrigeration cycle,
  thermoelectric heat pump, condensation).  It is the reason for laboratory
  5;
* the one published precedent found for thermodynamics virtual laboratories
  is Oregon State's interactive virtual laboratories (AIChE Concept
  Warehouse), in which the student PREDICTS first and then checks against
  the simulation.  That is the form of section 4; the page's "Limits and
  sources" names the precedent once it is read;
* no school page was found for Joule-Thomson, P-v-T and the critical point,
  the adiabatic piston or heat of mixing as bench experiments.  Laboratories
  1 to 4 are therefore justified by what they teach (the error each one
  corrects, stated in section 5), not by how often they are run.

## 3. Where the laboratories sit

**One page, five sections**: tool id `thermo-experiments`, label
"Experiments", title "Five experiments in thermodynamics", level `intro`,
form `handbook`, shelf "Thermodynamics".  It is the LAST chapter of the trunk
family `thermodynamics` once C674 S1 creates that family; until then it is
registered without a family (today `thermodynamics` is a reading path,
`registry.ts:242`, not a family; a tool sits in at most one family).

Why one page and not five, and not sections of existing chapters:

* the owner asked for a SET; a teacher gets one address and five anchors;
* three of the four owning chapters do not exist (`thermodynamic-system`,
  `pure-fluid-states`, `phases-in-contact`: C674 section 3.7).  Sections of
  unbuilt chapters would make this item wait on four others;
* the family grows by one page, not five (Pareto, the owner's word);
* each laboratory is a self-contained component with its own model file and
  test (`gui/src/ui/methods/experiments/<lab>.ts`, `<Lab>Bench.tsx`), so a
  later chapter can mount the same bench in its own section, or (preferred)
  link the anchor.  Cross-references, one line each: `what-is-entropy`
  (generation) and `compression` link the piston; `letdown` step 6 links
  the valve; `pure-fluid-states` links the sealed tank when it exists;
  `phases-in-contact` and `flash-operating-line` link the binary; the
  Rankine chapter (C674 section 6) links the heat pump as the cycle run
  backwards.
  Page order of the sections: piston, valve, heat pump, sealed tank, binary
  (the heat pump after the two devices it is made of); the numbering 5.1 to
  5.5 below is the order of this document, not of the page.

If the chapter-order rules (`gui/tests/chapterOrder.test.ts`) refuse a chapter
whose sections are five apparatus, the builder splits by slice into
`experiment-piston`, `experiment-throttle`, `experiment-heat-pump`,
`experiment-tank`, `experiment-boiling` under the same family; nothing else in this design
changes.

## 4. The form (the mold of `drying-balance`)

The mold: `dryingBalanceLesson.ts` (steps as data, opening paragraph, limits),
`DryingBalanceTool.tsx` (benches under `OriginMark`, problems with the worked
solution apart and folded, `:340-407`; a live run through `useMethodRun`,
`:442`).  Each laboratory is one section with the same six parts, in this
order:

1. **The apparatus**: one SVG, drawn from the state (piston height, level,
   bubble), slide-ready: no text smaller than the caption, the state numbers
   ON the figure, units on every number, readable in grey.
2. **Predict**: one sentence asking for ONE number, and a number field.  Not
   multiple choice.  The result is never locked: "Show" reveals it whether or
   not a number was typed; when one was, the page prints both and their
   difference, nothing else (no score, no colour of success).
3. **Move**: one primary control (two at most).
4. **Read**: the engine's state beside the hand formula, each under its
   `OriginMark` (`engine` with the run, `page` with the arithmetic,
   `assumption` with what is assumed).
5. **The line of the balance that explains it**: the three balances of the
   trunk (C674 section 4.4, in kg per review decision 2) with the terms that
   vanish struck and the surviving line evaluated with the numbers just read.
6. **Problems**: two per laboratory, each a NEW state, with the worked
   solution apart as a ledger whose lines the engine recomputes; plus the
   limits.

Live runs follow `CompressionTool.tsx:301-302`: `useCaseFilesRun` for the
state the reader sets, `useMethodRun` for the shipped witness.  Every
laboratory ships ONE props case as its witness (golden rows), and the page's
default state IS that case, so the first screen is a pinned run.

## 5. The five laboratories

### 5.1 Experiment 1: the adiabatic piston

**The one idea.**  An adiabatic process is isentropic only when it is
reversible.  Between the same two pressures the final temperature, the work
and the entropy generated depend on how the pressure is applied; the
reversible path is the limit of many small steps.

**Apparatus.**  One mole of nitrogen in an insulated cylinder at 300 K and
1 bar, under a piston loaded with weights.  Compression: the weights for the
final pressure are put on at once, or in N equal-ratio lots, or grain by
grain.  Expansion: the same in reverse, down to removing everything
(P_ext = 0, free expansion into the evacuated upper part).

**Predict.**  "All the weights for 10 bar are dropped on the piston at once.
What is the final temperature?"  (Students answer the isentropic 578 K.)

**Move.**  The final (external) pressure, 0 to 10 bar; the number of steps:
1, 2, 4, 8, reversible.

**Read.**  T_final, the work received, S_generated, each for the path chosen
and for the reversible path; the piston drawn at its final height; the two
end states on a T-s sketch (the reversible path vertical, the sudden one
displaced to the right by S_gen).

**How the engine computes it, today.**

* Reversible: `flashSpec` pair `PS` with `targetFrom` the initial state
  (pairs at `src/unitOperations/flash/SpecifiedFlash.cpp:56-69`; dictionary
  form `src/propertyOps/FlashSpec.H:38-55`).  The entropy of a closed
  adiabatic reversible change is constant, so the state is the same one a
  turbine's isentropic reference asks for.
* One sudden step against constant P_ext = P_2: the first law of the closed
  system, u_2 - u_1 = -P_2 (v_2 - v_1), rearranges to an ENTHALPY target at
  the final pressure,

      h_2(T_2, P_2) = h_1 + (P_2 - P_1) v_1

  which is `flashSpec` pair `PH` with the value TYPED (`H <J/mol>`,
  `src/propertyOps/FlashSpec.cpp:122-126`).  h_1 and v_1 come from
  `propertyPoint` (`H_real`, `v_molar`; `src/propertyOps/PropertyPoint.cpp:181-183`).
  The identity is exact for any fluid; it is page arithmetic on two engine
  numbers and is printed as such.
* N steps: the same call chained N times (each step's h and v from the
  previous state).  Free expansion: P_2 -> 0 in the identity gives
  u_2 = u_1; the page evaluates it at the final volume the reader sets, not
  at P = 0.
* Work: w = u_2 - u_1 = (h_2 - P_2 v_2) - (h_1 - P_1 v_1), page arithmetic
  on engine h and v.  S_gen = s_2 - s_1 (adiabatic, closed): the `S` the
  `flashSpec` run prints (`FlashSpec.cpp:240`) minus `S_real` of the start.

**Measured (N2, SRK, kij none needed; Z = 0.99997 at the start).**

| path, 300 K and 1 bar to 10 bar | T_final / K | work received / J mol-1 | S_gen / J mol-1 K-1 | origin |
|---|---|---|---|---|
| reversible (PS) | 575.586 | 5 810.5 | 0 | engine; work by page from h, v |
| one sudden step (PH, H = 22 496.2336 J/mol) | 1 030.170 | 16 350.6 | 18.260 | engine; H target and work by page |
| hand, constant cp = 29.176 J/(mol K), reversible | 578.2 | - | 0 | page |
| hand, constant cp, sudden: T_1 [1 + (R/cp)(P_2/P_1 - 1)] | 1 069.4 | - | - | page |

Start state: H_real 47.8587 J/mol, v_molar 0.0249426 m3/mol, S_real 191.7703
J/(mol K), Cp_ig 29.1756.  The sudden compression costs 2.81 times the
reversible work and the gas ends 455 K hotter.  The 39 K between the engine
and the constant-cp hand value is the temperature dependence of cp, and the
page says so (it is the same lesson as C674 entry problem 4).

Back down, from 575.586 K and 10 bar to 1 bar: reversible returns to
300.000 K (round trip closed, engine); one sudden step (PH, H = 3 844.9688
J/mol) ends at 429.802 K with S_gen 10.516 J/(mol K); the work delivered is
about 3.09 kJ/mol against 5.81 reversible (v_2 taken as RT/P here; the
builder reads `v_molar`).  The cycle "sudden up, sudden down" does not return
to the start: that is problem 2.

**Problems.**  (1) Argon (or the same N2) from 350 K and 2 bar to 12 bar in
two equal-ratio sudden steps: T after each, total work, S_gen; compare with
one step.  (2) Compress suddenly to 10 bar, then release suddenly to 1 bar:
final T, net work, total S_gen; what must be removed as heat to return to
300 K, and the entropy that heat carries.

**Limits.**  The gas is in internal equilibrium only at the end states; the
path between them is not a sequence of states and is drawn dashed.  No
friction, no piston mass, no heat capacity of the wall.  Keep T below 1200 K
(the pressure slider stops at ratio 10 from 300 K): C678 records that the N2
ideal-gas heat capacity falls above 1200 K, and the component's fit range is
250-1500 K (announced by the run as a trial advisory).

### 5.2 Experiment 2: the valve beside the piston

**The one idea.**  A valve does no work and exchanges no heat, so the
enthalpy is kept; the temperature of an ideal gas does not change at all,
and what a real gas does (cool or warm) is a property of the gas, not of
"expansion".  The cooling a student expects is the piston's (experiment 1),
where the gas does work.

**Apparatus.**  A cylinder of compressed gas at 300 K discharging through an
insulated valve to 1 bar, drawn beside the piston of experiment 1 expanding
the same gas between the same pressures.

**Predict.**  "Nitrogen at 300 K and 200 bar passes through the valve to
1 bar.  Outlet temperature?"  Then, after the reading: "And hydrogen?"

**Move.**  The gas (N2, H2, CO2); the upstream pressure.

**Read.**  T_out from the valve; T_out of the reversible piston between the
same pressures; the isenthalp on a T-P sketch with the ideal-gas isenthalp
as a horizontal line; S_gen = s_out - s_in.

**How the engine computes it, today.**  `flashSpec` pair `PH` with
`targetFrom` the upstream state.  The same balance the `valve` unit solves
(`src/unitOperations/UnitOperation.cpp:214`; both ends priced on the
report's surface, `src/unitOperations/valve/Valve.cpp:85-100`).  The engine
evaluates no Joule-Thomson coefficient; the page divides the finite
differences (as `LetdownTool.tsx:439` already does).  The upstream entropy
of a `PH` run was NOT printed in the measured output (`ref_S` appears only
when finite, `FlashSpec.cpp:262`; it was present for `PS` and absent for
`PH`): the builder reads `S_real` of the upstream state from a
`propertyPoint` op in the same case.

**Measured (SRK).**

| gas, upstream at 300 K | to 1 bar | T_out / K | change / K | check on the reference equation the engine carries |
|---|---|---|---|---|
| N2, 200 bar | PH | 271.833 | -28.17 | Span 2000 (`referenceEoS`, `state {T; p}`, `src/propertyOps/ReferenceEoSOp.H:41`): h(300 K, 200 bar) = 279 109.1 J/kg is met at 1 bar at 269.19 K (interpolated between 268 and 270 K): -30.81 K.  SRK gives 8.6 % less cooling |
| H2, 200 bar | PH | 305.306 | +5.31 | no reference record for H2 in `data/standards/parameters/Helmholtz/` |
| CO2, 20 bar | PH | 277.864 | -22.14 | Span and Wagner 1996: h(300 K, 20 bar) = -18 419.8 J/kg met at 277.34 K: -22.66 K.  SRK 2.3 % less |
| CO2, 60 bar | PH | 198.490 | -101.5 | within 4 K of the sublimation point at 1 atm, 194.65 K (`data/standards/components/CO2.dat:29`); the package has no solid phase |
| ideal gas, any | - | 300 | 0 | page (h of an ideal gas has no pressure term) |
| same N2 in the reversible piston, 10 bar to 1 bar from 575.586 K | PS | 300.000 | -275.6 | engine (experiment 1) |

S_gen of the N2 valve on the reference equation: 43.97 J/(mol K), against
R ln 200 = 44.05 for the ideal gas (page): nearly all of the entropy
generated is the pressure term.

**Decisions inside the lab.**  The CO2 slider stops at 40 bar (the outlet
stays well above 194.65 K); the page states that a real CO2 cylinder holds
liquid and makes solid on discharge, which this package does not describe.
The reference-equation column is printed on the page as the engine's own
second opinion (one model family, one anchor inside the engine; no outside
number is typed).  Liquid flashing across a valve is `letdown`'s (ammonia at
15 bar and 300 K flashes to 239.949 K with vapour fraction 0.2092, measured;
link, no content).

**Problems.**  (1) Methane at 280 K from 80 bar to 5 bar: T_out by the
engine's SRK and by the Setzmann and Wagner record; mean coefficient.
(2) The same N2 cooled first to 150 K, then throttled from 200 bar: why the
drop is larger (toward liquefaction), and what a heat exchanger between the
outlet and the inlet does (one sentence; Linde, not built).

**Limits.**  The sign and size are those of the equation of state in use
(the sentence `letdownLesson.ts:377-392` already states); kinetic energy of
the jet neglected; SRK's hydrogen inversion is not anchored.

### 5.3 Experiment 3: the sealed tank of water

**The one idea.**  At constant volume a two-phase fluid follows the
saturation line, and whether the liquid level rises until the tank is full
of liquid, or falls until it is dry, is decided by one number: the mean
density against the critical density.  Only a tank filled to the critical
density passes through the critical point, where the meniscus disappears in
the middle.

**Apparatus.**  A rigid, sealed, vertical cylinder of water and its vapour
(no air), heated; a sight glass shows the level; a gauge shows the pressure.

**Predict.**  "The tank is half full of liquid at 100 degC and is heated.
At what temperature is there only one phase left, and which one?"

**Move.**  The fill (mean density, 50 to 700 kg/m3, or the level at 100
degC); the temperature.

**Read.**  Level (volume fraction of liquid), quality, pressure, heat added
since the start; the path as a vertical line on the P-v diagram with the
dome.

**Feasibility, measured.**  The review's finding stands: `steamTables` has
three modes and no isochore (`src/propertyOps/SteamTables.H:36`, `:43`,
`:49`), and u only in point mode (`:61`).  The experiment does not need
either:

* INSIDE the dome the state at (T, v) is the lever rule on the saturated
  legs, and the `saturation` scan returns exactly those up to the critical
  point: columns T, psat, v_f, v_g, h_f, h_g, s_f, s_g, h_fg
  (`src/propertyOps/SteamTables.cpp:227`; "runs to the critical point",
  `SteamTables.H:69-71`).  One engine run of one op (111 points from 100
  to 373.9 degC ran) feeds every fill.  Page arithmetic, each line shown:
  x = (v - v_f)/(v_g - v_f); liquid volume fraction = (1 - x) v_f / v;
  u = (1 - x)(h_f - psat v_f) + x (h_g - psat v_g); Q = m (u - u_start).
* OUTSIDE the dome (after one phase is gone) the state is single-phase at
  known (T, rho): `referenceEoS` on IAPWS-95 takes `state { T; rho; }`
  anywhere (`src/propertyOps/ReferenceEoSOp.H:43`) and prints p and u
  (`:58`); measured at 700 K and 500 kg/m3: p = 51.325 MPa, u = 1 962.6
  kJ/kg.  (`steamTables point { rho; T; }` exists on region 3 only,
  `SteamTables.H:66-69`; measured at 322 kg/m3 and 650 K: 22.846 MPa,
  u 2 031.93 kJ/kg.)  A handful of ops in the same case draw the
  continuation; the page says that the dome is IF97 and the continuation
  IAPWS-95, and prints the pressure of both at the join.

`flashSpec` TVF fixes the vapour fraction, not the volume, and prints no
volume; it is not the route.

**Measured (from the saturation scan; lever rule by the page).**

| mean density | liquid volume fraction at 373.15 K | at 547.5 K | at 617.2 K | one phase from |
|---|---|---|---|---|
| 500 kg/m3 (above critical) | 0.521 | 0.644 | 0.805 | about 639 K, all liquid |
| 322 kg/m3 (critical) | 0.336 | 0.400 | 0.446 | 0.503 at 647.0 K; the phases merge |
| 150 kg/m3 (below critical) | 0.156 | 0.164 | 0.100 | about 635 K, all vapour |

The 150 kg/m3 tank is the instructive one: the level first RISES slightly
(0.156 to 0.167 at 512.6 K, the liquid expands) and then falls.  The page
shows it; a student who predicts "falls" is right for the wrong reason until
then.  The pressure in all three tanks is the same function of T while two
phases remain (psat: 0.1014 MPa at 373.15 K, 11.153 MPa at 592.27 K), which
is the second reading of the experiment.

**Problems.**  (1) A 50 L vessel holds 10 kg of water at 150 degC: level,
pressure; temperature at which it is full; the pressure 10 K above that
(why liquid-full vessels burst: one `referenceEoS` point).  (2) The fill for
which the level at 300 degC equals the level at 100 degC.

**Limits.**  No air in the tank; uniform temperature; equilibrium at every
instant; within 1 K of the critical point the lever rule divides two nearly
equal numbers and the page stops drawing a level (states it).  The critical
density 322 kg/m3 is IAPWS's; the builder reads it from the kernel's
constants (`src/thermo/iapws/IF97.H`), not from this document.

### 5.4 Experiment 4: a binary mixture boiled under a piston

**The one idea.**  A mixture at constant pressure boils over a RANGE of
temperature; the first bubble is richer in the volatile component than the
liquid, both phases change composition as the heat goes in, and the last
drop is poorer than the charge.  The overall composition never changes.

**Apparatus.**  One mole of benzene and toluene (0.5 / 0.5) under a piston
at 1 atm, heated; the piston rises as vapour forms; two bars show x and y of
benzene.

**Predict.**  "Benzene boils at 353 K and toluene at 384 K.  At what
temperature does the first bubble form, and what is its composition?"
(Students answer the mole-average temperature and y = 0.5.)

**Move.**  The heat added (the enthalpy of the charge); the overall
composition as the second control.

**Read.**  T, the fraction vaporised, x and y, the lever rule on a T-x-y
lens with the charge as a vertical line, the piston height.

**How the engine computes it, today.**  `flashSpec` pair `PVF` at vapour
fraction 0 (bubble), 1 (dew) and between; pair `PH` with H typed for "this
much heat added" (`FlashSpec.H:47-52`).  Package: the one of
`tutorials/steady/flash/flash01_benzene_toluene` (`constant/thermoPhysPropDict:22`,
`formulation gammaPhi`).  The lens is two PVF ops per composition; the
builder first reads how `flash-operating-line` draws its bubble and dew
lines and reuses that operation if it is one scan.

**Measured (0.5 / 0.5, 1 atm).**

| state | T / K | H / J mol-1 | x benzene | y benzene |
|---|---|---|---|---|
| H = 40 000 J/mol (subcooled) | 360.709 | 40 000.0 | 0.5000 | - |
| first bubble (V/F 0) | 365.266 | 40 666.5 | 0.5000 | 0.7136 |
| half vaporised | 368.640 | 57 367.0 | 0.3892 | 0.6108 |
| last drop (V/F 1) | 371.924 | 74 437.0 | 0.2910 | 0.5000 |

Boiling range 6.66 K; heat from first bubble to last drop 33.77 kJ/mol.

**Problems.**  (1) A charge of 0.3 benzene at 1 atm: bubble and dew
temperatures and the composition of the first bubble by hand with Raoult's
law and two vapour pressures (given), against the engine's.  (2) How much
heat gives a vapour of 0.60 benzene from the 0.5 charge, and how much liquid
is left.

**Hand-over.**  To `phases-in-contact` (why: equal chemical potentials), to
`flash-operating-line` (the same state as a continuous flash), to `mccabe`.

**Limits.**  Equilibrium at every instant, both phases uniform; nearly ideal
pair (an azeotrope makes range zero at one composition: one sentence, link
to the liquid-mixture models).

### 5.5 Experiment 5: the heat pump (a refrigeration cycle)

**The one idea.**  A heat pump moves heat; it does not make it.  The heat
delivered is the heat taken from the cold side PLUS the work, so more heat
arrives than work is paid, and the ratio (the coefficient of performance)
falls as the temperature lift grows, always below the reversible limit
T_cold / (T_hot - T_cold).

**Apparatus.**  Four devices in a loop on ammonia: compressor, condenser
(heat to the room), expansion valve (experiment 2, here with a liquid that
flashes), evaporator (heat from outside).  Drawn with the four state points
and, beside it, the cycle on a T-s diagram.

**Predict.**  "The compressor takes 1 kW of electricity.  How many kW of
heat reach the room?"  (Students answer 1, or less.)

**Move.**  The evaporating pressure (the outside temperature) and the
condensing pressure (the room side); the compressor efficiency as the
second control.

**Read.**  The four duties and the work, the two coefficients of
performance, the reversible limit between the two saturation temperatures,
the vapour fraction after the valve, and S_gen of each device from the
second-law ledger (where the gap to the reversible limit is lost).

**How the engine computes it, today.**  A `choupoSolve` flowsheet of four
registered units with the compressor suction as the tear:
`compressor` with `P_out` and `eta` (`src/unitOperations/UnitOperation.cpp:204`;
it reads `W_shaft` OR `P_out`, `src/unitOperations/rotating/Compressor.cpp:100-101`,
`:142`, unlike the turbine of C674 review decision 8), `condenser` with
`outletState saturatedLiquid` (`UnitOperation.cpp:197`,
`src/unitOperations/heatTransfer/PhaseChanger.cpp:462-464`), `valve` with
`P` (`UnitOperation.cpp:214`, `src/unitOperations/valve/Valve.cpp:55`),
`boiler` as the evaporator with `superheat` (`UnitOperation.cpp:196`,
`PhaseChanger.cpp:437`).  No shipped case does this (searched by name under
`tutorials/`; C674 section 3.3 found none either); the scratch case below
is `rankine02_water` with the units and the fluid replaced.

**Measured (ammonia, SRK, 3.6 kmol/h, evaporate at 2 bar, condense at
12 bar, compressor efficiency 0.75, 5 K of suction superheat).**

| quantity | value | origin |
|---|---|---|
| exit code, recycle | 0, converged in 2 Wegstein iterations | engine |
| compressor | W_shaft 6.220 kW; 259.27 K to 433.03 K (isentropic 395.15 K) | engine |
| condenser | -25.4833 kW (latent -20.2813, sensible -5.2020); outlet 304.346 K | engine |
| valve | 304.346 K to 254.454 K, vapour fraction 0.1827 | engine |
| evaporator | +19.2631 kW; outlet 259.273 K | engine |
| energy boundary residual | 0.0000 kW (W 6.22018, Q -6.22018) | engine |
| second-law ledger | 4 hold, 0 violate; S_gen compressor 3.757, condenser 2.672, valve 1.605, evaporator 1.401, plant 9.434 W/K | engine (heat priced at the unit's stream temperature, C674 review decision 5) |
| COP, cooling: 19.2631 / 6.220 | 3.10 | page |
| COP, heating: 25.4833 / 6.220 | 4.10 | page |
| reversible limit, cooling: 254.454 / (304.346 - 254.454) | 5.10 | page |

So 1 kW of work delivers 4.1 kW of heat, and the answer to the prediction is
on the first screen.

**Three things the run prints that the page must explain** (as C674 section
6.3 does for Rankine):

* a seeded stream with only T and P is taken as liquid (the first runs were
  refused by name: "the feed (stream 'suction') is not a vapour (vapour
  fraction 0 at T = 262.00 K, P = 2 bar)"); the vapour seeds carry
  `vaporFraction 1;`.  A case matter, said in the case header;
* an advisory on stream `liquid`: priced as liquid at 304.346 K and 12 bar
  while "its own Rachford-Rice residual there is g(V=0) = 0.0219": the
  saturated-liquid outlet sits on the equation of state's saturation line
  and the check reads another vapour-pressure source.  The builder finds
  which, and whether a subcooling of 1 to 2 K removes it honestly;
* the valve does not publish its volumetric flow: the liquid-density method
  (reference equation Gao 2023) finds ammonia a vapour at 254.454 K and
  2 bar because its saturation pressure there is 201 288 Pa against SRK's
  200 000.  Two surfaces differ by 0.6 % in the vapour pressure; no duty
  depends on it.

**Problems.**  (1) Outside 10 K colder (evaporate at 1.3 bar): new COP, and
the share of the lost work in each device.  (2) The same duty with an ideal
compressor (efficiency 1) and with a turbine replacing the valve: how much
of the gap to the reversible limit each one recovers (the second by
`flashSpec` PS, experiment 1's reversible path).

**Limits.**  No pressure drop in the exchangers; no temperature difference
to the room or to the outside (the reversible limit is taken between the
fluid's own saturation temperatures, and the page says that a real machine
needs the condenser hotter than the room); one refrigerant, on a cubic
equation of state; the thermoelectric heat pump of the bench menu is not
modelled.

### 5.6 The mixing problem that replaces proposal 4

One kilogram of water at 20 degC mixed with one kilogram at 80 degC at
1 bar, adiabatic.  Measured on IF97 (`flashSpec` PH with H the mean of the
two): 323.171 K (50.02 degC, not 50.00: cp rises with T); s = 0.296483,
1.075357 and 0.704030 kJ/(kg K); S_gen = 2 x 0.704030 - 1.371840 = 0.03622
kJ/K.  It goes into `thermodynamic-system` as a problem when that chapter is
built (or into `what-is-entropy`), not into this page.

## 6. Tutorial cases the page reads (new, props)

| case | operations | pins |
|---|---|---|
| `tutorials/props/thermo/piston01_adiabatic_n2` | `propertyPoint` start; `flashSpec` PS up; PH sudden up (H typed, the header derives it); PS and PH down | T of the four end states, S of each |
| `tutorials/props/thermo/throttle01_gas_inversion` | `flashSpec` PH for N2, H2, CO2; `propertyPoint` upstream S; `referenceEoS` points for N2 and CO2 | T_out of the three gases; the reference enthalpies |
| `tutorials/props/steam/steam04_rigid_tank_isochore` | `steamTables` saturation scan to the critical point; `referenceEoS` IAPWS-95 `state {T; rho}` points | the scan's end rows; p and u of the points |
| `tutorials/steady/power/heatpump01_ammonia_cycle` (a steady case, `0/` seeded) | compressor, condenser, valve, evaporator; tear on the suction | the four duties, the valve's vapour fraction, T of the four streams |
| `tutorials/props/thermo/boil01_binary_isobaric_charge` | `flashSpec` PVF at 0, 0.5, 1; PH at two heats | T, x, y of each |

Dictionaries are authored with the `choupo-record` skill.  The heat-pump
case is a flowsheet: its mass, element and energy closures are gated like any
steady case and it is recorded only with all three inside tolerance (energy
0.0000 kW and the ledger's 4 HOLDS measured).  Props cases carry no streams,
so there is no mass or element closure to hold; what each case
holds is an IDENTITY, tested on the page from the run's own numbers: the
first law of each path (experiment 1: u_2 - u_1 + P_2 (v_2 - v_1) = 0 to the
printed digits), h_out = h_in (2), the lever rule returning v (3), z = (1 -
V/F) x + (V/F) y (4); Q_condenser + Q_evaporator + W = 0 (5).

## 7. Engine: what is needed

Nothing is required.  Named, optional, and NOT in the slices below:

* `steamTables isochore { v; from; to; n; }` printing T, P, x, u, h, s and
  the liquid volume fraction (and `u` in the saturation scan).  It would
  replace the page's lever rule by an engine column and remove the
  IF97 / IAPWS-95 join of experiment 3.  Size: one mode in
  `src/propertyOps/SteamTables.cpp`, a Theory Guide paragraph, one case.
  Build it only if the owner, having seen experiment 3, wants the level as
  an engine number.
* A closed-system pair for `flashSpec` (U, V).  Not needed: the identity of
  5.1 turns the constant-external-pressure step into PH exactly.

## 8. Tests to write

* Per experiment, a model test (`gui/tests/experiment<Name>.test.ts`): the
  identity of section 6 on the witness numbers; the hand formula of the
  page reproduced; each problem's ledger sums to its answer.
* Experiment 1: N steps of equal ratio give T_final decreasing monotonically
  toward the PS value, S_gen > 0 for every finite N; the round trip
  reversible-up, reversible-down returns the start to the printed digits.
* Experiment 3: the liquid fraction at the critical fill stays inside
  (0.3, 0.55) over the scan; above-critical fills end at 1, below-critical
  at 0.
* Predict field: typing a number never changes a computed value (the
  prediction is display only).
* Existing gates on every slice: `check_method_tools`,
  `check_lesson_references`, `check_lesson_symbols`,
  `check_lesson_typed_numbers`, `check_lesson_prose_citations`,
  `check_edutool_form`, `tests/methodOrigins.test.ts`,
  `tests/chapterOrder.test.ts`, `tests/lessonAnchors.test.ts`.

## 9. The scratch runs behind the numbers

All `choupoProps`, 2026-12-12, primary binary (`c45cbdecd8`), cases copied
to a scratch directory and their `propsDict` replaced.

| run | package (copied from) | operations |
|---|---|---|
| gas | SRK, N2 + H2 (`props/molecular/srk01_h2n2_density`) | propertyPoint 300 K 1 bar; PS to 10 bar; PH typed 22 496.2336; propertyPoint 575.586 K 10 bar and 1 030.170 K 10 bar; PS and PH (3 844.9688) to 1 bar; PH throttles of N2 and H2 from 200 bar |
| co2 | the same dict with `components ( CO2 NH3 )` | PH throttles: CO2 from 60 and 20 bar, NH3 from 15 bar |
| ref | `props/thermo/refEoS01_iapws95_verification` | IAPWS95 `state {T 700; rho 500}`, saturation at 600 K; Span2000 at 300 K 200 bar and 266-272 K 1 bar; SpanWagner1996 at 300 K 20 and 60 bar and 276-282 K 1 bar |
| tank | `props/steam/steam01_if97_verification` | saturation scan 100 to 373.9 degC, n 111; points (rho 322, 650 K) and (1 bar, 500 K) |
| bt | `steady/flash/flash01_benzene_toluene` with a `propsDict` | PVF 0, 0.5, 1; PH 40 000 J/mol |
| mixw | `props/thermo/flashSpec01_wet_steam_expansion` | PH at 293.15 K, 353.15 K and the mean H |
| fridge (`choupoSolve`) | `steady/power/rankine02_water`, thermo replaced by SRK with `components ( NH3 )`, four units replaced, `tearStreams ( suction )`, four `0/` seeds | the cycle of 5.5 |

Every run listed ended "PROBLEM SOLVED == PROBLEM POSED" (the three refused
first attempts of the cycle are described in 5.5).  The builder re-runs each
on its own build before a number reaches a page (C674 risk 7).

## 10. Slices

One general each, about 60 tool calls, own worktree, Sonnet to build.  The
four acceptance criteria of CLAUDE.md section 3 per slice: (1) Theory Guide
section with a `\label`; (2) the page's Theory link opens it (`theory:` in
`registry.ts`; `gui/src/case/modelDocs.ts` is untouched because no unit
block is added); (3) Tutorials Guide, `docs/tutorials-catalogue.md`, the
`docs/ai` file (`bin/curate/gen_ai_edutools.py`), the capability index, and
the EduTools Guide subsection; (4) PDFs rebuilt.

| slice | content | owns | (1) label | (2) | (3) | (4) |
|---|---|---|---|---|---|---|
| L1 | page `thermo-experiments` with the piston (5.1), the shared pieces (apparatus frame, predict field, balance-line strip); case `piston01_adiabatic_n2` | new `experiments/` files, the tool and lesson files, one `registry.ts` entry, the case | NEW `sec:thermo-experiments` in the Theory Guide with subsection `sec:closed-adiabatic-step`: the first law of the closed system against constant external pressure, the enthalpy-target identity, the N-step limit, S_gen | `theory: "sec:thermo-experiments"` | Tutorials Guide entry and catalogue row for the case; EduTools Guide `sec:edu-thermo-experiments`; docs/ai; capability index | yes |
| L2 | the heat pump (5.5); case `heatpump01_ammonia_cycle`, golden-recorded with its closures | the cycle model and bench, the case, the lesson's step | subsection `sec:vapour-compression-cycle`: the four devices as implemented, the tear, the two coefficients and the reversible limit, what is not modelled | unchanged (same section) | Tutorials Guide entry and catalogue row; EduTools Guide subsection extended; docs/ai; capability index | yes |
| L3 | the sealed tank (5.3); case `steam04_rigid_tank_isochore` | the tank model and bench, the case, the lesson's step | subsection `sec:isochore-two-phase`: lever rule in v and u at constant volume, the critical fill, the two formulations at the join | unchanged (same section) | catalogue row; Tutorials Guide; EduTools Guide subsection extended; docs/ai; capability index | yes |
| L4 | the valve beside the piston (5.2); case `throttle01_gas_inversion`; one-line links from `letdown` step 6 and `compression` | the throttle model and bench, the case, two link strings | subsection `sec:isenthalpic-gas`: h kept, the finite-difference coefficient, the reference-equation comparison (cites `sec:helmholtz-eos-reach`, `docs/theoryGuide.tex:15081`) | unchanged | as L2 | yes |
| L5 | the binary under a piston (5.4); case `boil01_binary_isobaric_charge`; link from `flash-operating-line` | the boiling model and bench, the case, one link string | subsection `sec:isobaric-boiling-range`: bubble, dew, lever rule on a closed charge (cites `sec:bubble-pressure`, `:15449`) | unchanged | as L2 | yes |

Order: **L1 piston, L2 heat pump, L3 sealed tank, L4 valve, L5 binary.**  L1
first (the owner's example, and it builds the shared pieces); L2 second
because it is the one experiment with outside evidence of use and the one
that shows a whole first-law and second-law account closing; L3 before L4
because the tank has no other home in the tree and the valve already has
`letdown`; L5 last, ideally after C674 S2 (`phases-in-contact`) so its
hand-over link exists; it does not depend on it.  L2 to L5 touch disjoint
files except the lesson's step list and
`registry.ts` (`teaches` text), so they run one after another, not in
parallel.  L1 is shown to Vítor (headless render and the live page) before
L2 starts: the form is decided on one experiment.  The sentence of C674
section 3.3 "No refrigeration chapter ... a chapter the engine cannot feed"
is superseded by the measurement of 5.5: the engine feeds it; whether a full
chapter follows the experiment is a later decision, not proposed here.

Validation by reach, per slice: `bin/runTests --gui` plus
`bin/runTests --scope <the new case>`; reported with the identity held
(section 6), and for L2 with the closures held (mass, elements, energy
0.0000 kW, second law 4 hold).  One WASM rebuild after L5 (new cases only;
no engine change).

## 11. Risks

1. **Run time of chained steps in the browser** (experiment 1, 8 steps = 9
   props runs).  Measure one WASM props run first.  Fallback: one
   `propertyScan1D` of H against T at the final pressure and the page
   inverts by interpolation, marked `engine, page`.
2. **The predict field becomes a quiz.**  It holds one number and prints a
   difference; no feedback text, no storage.  A reviewer rejects anything
   that grades.
3. **A long page.**  Five apparatus in one handbook chapter; the fallback of
   section 3 (five small pages) is decided by the chapter-order test, not by
   taste.
4. **SRK as the valve's surface.**  8.6 % less cooling than the reference
   equation for N2; shown on the page as a comparison, never hidden.  The
   hydrogen warming has no second opinion in the tree.
5. **CO2 near its sublimation point.**  The slider limit of 5.2 is a
   declared limit of the page, with the component record's 194.65 K cited.
6. **Two water formulations in experiment 3.**  State it and print the join;
   or build the optional isochore mode (section 7).
7. **C678.**  N2's ideal-gas cp above 1200 K: experiment 1's range is held
   below it by the slider and by a test.
8. **The heat-pump case's two advisories** (5.5): the saturated-liquid
   stream judged above its bubble point, and two vapour-pressure surfaces
   0.6 % apart.  L2 resolves or states each before recording a golden; a
   live recycle solve in the browser is measured first (C674 risk 6).
9. **The outside evidence is second-hand** (section 2.1).  Nothing from it
   is printed on a page before a builder has read the source.
10. **Not read for this design** and therefore assumptions: the bodies of
   `flash-operating-line`, `compression`, `what-is-temperature`; the
   chapter-order rules R1 to R4; how `lessonDocument.tsx` lays out a bench
   wider than one column; whether a package can price a pure gas on its
   reference equation through `pureFluids` (`sec:helmholtz-eos-reach`), which
   would let experiment 2 run `flashSpec` on Span 2000 directly.  Each slice
   starts by reading its own.
