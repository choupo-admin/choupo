# C776 -- how a heat pump works, and cold from steam: two chapters, the cases under them, and what the engine owes

Design, 2026-12-19.  Backlog item C776 (Vítor, 2026-12-19: "bombas de calor
porque nunca me disseram como funcionavam"; "É possível usar vapor para gerar
frio?").  The answer to the second question is YES, in two ways: an
absorption chiller (a liquid absorbs the refrigerant vapour, a pump lifts the
liquid, steam boils the refrigerant out again) and a steam-jet chiller (a
steam ejector does the compressor's job).  This design decides two chapters
of the EduTools tree, the engine cases under each number, the live knobs, the
diagrams, the concept homes, the slices and the requests to the engine
session (Main).

Every number below was MEASURED on 2026-12-19 on this tree (worktree head
b619579a89, merge of `build/lote41`) with the primary binaries
(`/home/user/choupo/choupoSolve`, `choupoProps`; the banner of the runs prints
commit f99df708b3) on scratch cases, `CHOUPO_HOME` pointing at this tree's
`data/`.  The scratch cases are not in the tree; section 3 gives their
dictionaries so a builder reproduces them in minutes.  The design writes no
physics and moves no number.

## 0. Bad news first

1. **Cold from heat cannot be run today.  Neither working pair of an
   absorption chiller has a property model in the tree.**
   * LiBr/water: the only data are the 25 degC Pitzer parameters of the pair
     (`data/standards/parameters/Pitzer/pairs/Li-Br.dat`: beta0, beta1, Cphi,
     no temperature terms; source Appelo, Parkhurst & Post 2014).  A chiller
     works at 50 to 65 % LiBr by mass (about 11 to 21 mol/kg) between 30 and
     100 degC, far outside an ion-interaction fit made for dilute to moderate
     solutions at 25 degC, and BRAIN lists the Pitzer heat of dilution as open
     (C685-C689).  There is no eNRTL pair (`parameters/eNRTL/` has Li-I,
     Li-NO3, Li-OH, Li-SO4, Li-Acetate; no Li-Br).  Running the cycle on these
     records would be planting a number.
   * NH3/water: the only pair is the dilute Henry constant
     (`data/standards/parameters/Henry/NH3-water.dat:37` `Trange (273 373)`,
     its own header `:18` "x_NH3 < 0.05 ish").  A generator holds 30 to 50 %
     ammonia at 15 bar and above 100 degC.  No NRTL, UNIQUAC, Wilson, SRK or
     Peng-Robinson record names NH3 with water (grep over those five
     directories: zero files).
   Both are requests to Main with a cited source (section 6, M3 and M4).  The
   chapter on cold from heat ships FIRST in a reduced form that runs only
   what the engine can price today (section 2, chapter B), and says so.
2. **The engine has no ejector.**  The ejector of `laval-nozzle` is the
   page's arithmetic on a perfect gas (`lavalNozzleLesson.ts:23-26`, limits
   `:354` and `:364`; efficiencies typed at `lavalNozzle.ts:322`).  Steam-jet
   refrigeration therefore has engine numbers for the WATER side only
   (evaporator, condenser, boiler states on IAPWS-IF97) and no engine number
   for the entrainment ratio.  Request M5.
3. **`distillation-not-the-villain` is not on this tree.**
   `gui/src/ui/methods/notVillainLesson.ts` exists only at commit f2ac548ecb
   on `claude/choupo-simulator-new-session-s494v2`, which is not an ancestor
   of b619579a89.  The case `column44_klemola_mvr` IS on this tree.  The link
   from the new chapter to that chapter is written when f2ac548ecb has
   landed; until then the step reads the case's golden rows itself (section
   2, step H9) and names the chapter without a link.
4. **A defect found while measuring: on a cubic equation of state the valve
   and the phase changer disagree on the saturation temperature of a pure
   fluid at one pressure.**  Propane on Peng-Robinson (phi-phi), 3.45 bar:
   the valve's two-phase outlet is at 263.170 K, the evaporator fed by it
   prints `Tsat` 262.232 K and delivers its saturated vapour COLDER than its
   two-phase inlet, 0.94 K apart, at one pressure.  R134a, same package,
   2.006 bar: 263.226 K against 263.167 K.  On the ammonia reference
   equation both units print 263.1636 K.  Not diagnosed (the two units reach
   saturation by different routes: `Valve.cpp:133-137` by the (P, H) home,
   `PhaseChanger.cpp:655` on the pure dome).  It is "one quantity, two
   values" (CLAUDE.md section 2) on a number the page would show twice.
   Consequence: the live fluid of the chapter is ammonia on its reference
   equation; propane and the fluorinated fluids wait for M1.
5. **The refrigerant records are mostly unreviewed.**  `R134a.dat`,
   `isoButane.dat` and the other fluorinated records are `reviewStatus
   interim` (imported, "not checked against primaries"; the run prints
   UNVERIFIED DATA); `propane.dat` carries no review status at all (the run
   says so).  Only ammonia (`Gao2023`), water (IF97, `IAPWS95`), CO2
   (`SpanWagner1996`), nitrogen and methane have a reference equation in
   `data/standards/parameters/Helmholtz/`.  The "choice of working fluid"
   step can compare, on engine numbers of reference quality, ammonia and
   water today, and nothing else.
6. **The engine prints no COP.**  `grep -rnw COP src/` returns nothing.  It
   prints the work, both duties, every stream state, the entropy generated
   and the exergy destroyed per unit.  The COP is one ratio of two engine
   numbers, computed by ONE function of the page, as the thermal efficiency
   of `rankine-cycle` is (`RankineCycleTool.tsx:257, :271`, `by="page"`).
7. **A temperature cannot be typed where the cycle needs it.**  The valve
   takes `P` (`Valve.cpp:55`) and the compressor `P_out`
   (`Compressor.cpp:142`).  The student thinks in evaporating and condensing
   TEMPERATURES.  The page therefore runs a properties case first (the
   saturation pressure at both temperatures, `referenceEoS`) and writes the
   two pressures into the cycle: two engine runs chained, the pattern
   `rankine-cycle` already uses in the other direction
   (`RankineCycleTool.tsx:131-157`).  No engine change needed.
8. **`referenceEoS` gives one saturation point per operation**
   (`docs/ai/schemas-reference.md:1495-1504`: "exactly ONE mode block"; no
   sweep).  The dome of ammonia is therefore a properties case with one
   operation per temperature.  It runs (nine operations, exit 0, measured);
   a sweep is a convenience request (M2), not a blocker.
9. **The second-law ledger does not know which heat is the product.**  On
   the base cycle the PLANT row prints efficiency 0.6359, which counts BOTH
   the exergy of the cold (2.455 kW) and the exergy of the heat rejected at
   the condenser (0.764 kW) as output.  A refrigerator sells only the first
   (0.485), a heat pump only the second.  The page declares the product and
   divides; it does not show the PLANT number as "the" efficiency.
10. No screen of any of this has been seen by the designer.  The literature
    folder (`~/Choupo-Literature`) is not present in this cloud session:
    `INDEX.md` was NOT read, so whether the papers named in section 6 are in
    hand is unknown.  Every reference in section 6 is written from memory
    and must be verified (Crossref, the publisher's page) before it enters a
    record or `lessonReferences.json`.

## 1. The principle, as rules a builder can check

* **R-1  One machine, one case, every number from its run.**  The chapter on
  the heat pump stands on ONE steady case (section 3, `heatPump01`) run live
  with the knobs of the page, and ONE properties case for the dome.  A
  number the page shows is a row of a run (stream table, unit KPI, entropy
  or exergy ledger) or a DECLARED ratio/sum of such rows, marked
  `by="page"` with its arithmetic written out.  Allowed page arithmetic, the
  whole list: COP = Q/W; the Carnot COPs from two temperatures the engine
  printed; specific values (a row divided by the mass flow of the same run);
  a fraction of two exergy rows.  Nothing else.
* **R-2  The cycle closes before it is explained.**  The first table of the
  chapter is W + Q_evaporator + Q_condenser = 0 with the engine's residual
  (measured: 1.0e-12 kW).  "More heat out than work in" is that line.
* **R-3  A bound is never beaten.**  A test walks the corners of the knob
  domain and asserts COP_cooling < T_e/(T_c - T_e) on the temperatures the
  SAME run printed (section 7).
* **R-4  One quantity, one value.**  The list of what the user sees twice is
  section 5.4; each is read from one row by one reader.
* **R-5  What cannot be run is said, with its reason and its request.**  No
  COP of an absorption chiller appears as a number unless a verified source
  is quoted for it, marked as the source's number.

## 2. The two chapters

Placement (`gui/src/ui/methods/curriculumTree.ts`): both chapters go in the
sub-branch `pure-fluids-cycles` ("Pure substances and cycles", `:152`), after
`pure-fluid-states` (`:155`) and `rankine-cycle` (`:156`): the heat pump is
the steam cycle run backwards and uses the same dome, quality, superheat and
subcooling, whose homes are in `pure-fluid-states`.  Its `intro` is rewritten
to name the reversed cycle.  `seeAlso` entries: in `energy-integration`
(`:515`, beside `utilities-heat-quality`, which prices cold by a Carnot COP
times a declared fraction) and in the sub-branch that holds `laval-nozzle`
(`:364`) for the second chapter.  Decision D1 (section 9): two chapters, not
one, because the second cannot be finished until Main delivers and the first
must not wait for it.

### Chapter A -- `heat-pump-cycle`: "Heat uphill: the heat pump and the refrigerator"

Handbook form (`lessonDocument.tsx`), a ten-minute `lead`.  Fluid: ammonia on
its reference equation (`pureFluids { NH3 { method Helmholtz; equation
Gao2023; } }`, `docs/ai/thermo.md:892`).  Base case: evaporating at 263.15 K,
condensing at 308.15 K, compressor isentropic efficiency 0.75, no superheat,
no subcooling, 3.6 kmol/h (0.01703 kg/s).

Measured base run (pressures typed 2.908 and 13.50 bar; the builder's case
takes them from the properties run: 2.906396 and 13.499922 bar):

| quantity | value | source |
|---|---|---|
| compressor shaft work | 5.0621 kW | kpi `compressor W_shaft_kW` |
| evaporator duty | +18.4675 kW | kpi `evaporator Q_kW` |
| condenser duty | -23.5296 kW | kpi `condenser Q_kW` |
| first-law residual of the loop | 1.0e-12 kW | `globalEnergyBoundary residual_kW` |
| vapour fraction after the valve | 0.1634 | kpi `expansionValve vf` |
| compressor outlet / isentropic outlet | 402.84 K / 373.48 K | kpis `T_out`, `T_out_isen` |
| evaporating / condensing temperature | 263.164 K / 308.150 K | kpi `Tsat` of each exchanger |
| COP, cooling / heating | 3.648 / 4.648 | page: Q_e/W, -Q_c/W |
| Carnot COP, cooling / heating | 5.850 / 6.850 | page: T_e/(T_c-T_e), T_c/(T_c-T_e) |
| exergy destroyed: valve, evaporator, compressor, condenser | 0.3474, 0.0000, 0.9727, 0.5233 kW (sum 1.8433) | `exergyBalance_byUnit.csv`, T0 298.15 K |
| exergy of the cold / of the rejected heat | 2.4552 / 0.7636 kW | same file, `Ex_heat_kW` |

Check of the ledger by the designer: 2.4552 + 0.7636 + 1.8433 = 5.0621 kW,
the shaft work.  Cross-check of the evaporator: the properties run gives
h_V(263.15 K) - h_L(308.15 K) = 1595.950 - 511.555 = 1084.394 kJ/kg, times
0.01703 kg/s = 18.467 kW.

Steps (title, what it founds, the number and its source):

* **H1  A machine that moves heat uphill.**  The system and its boundary:
  heat in at a low temperature, work in, heat out at a high temperature.  The
  first law of the closed loop from the engine's three rows; the residual.
  Why the heat delivered exceeds the work: it is the work PLUS the heat
  picked up.  Nothing is created.  (R-2.)
* **H2  The four devices.**  Evaporator, compressor, condenser, expansion
  valve, on a schematic with the stream table of the run under it (four
  streams: T, P, vapour fraction, enthalpy flow).  What each does to the
  fluid and which keeps the pressure.  The valve: no work, no heat, the
  enthalpy unchanged (`H_kW` of `liquidHP` and `twoPhaseLP` equal:
  8.71181 kW both) and the temperature falls 45 K because part of the liquid
  flashes (vapour fraction 0.1634, the lever rule on enthalpy at 2.9 bar).
  HOME of `throttling`.
* **H3  Why the fluid boils cold and condenses hot.**  The saturation line:
  the pressure sets the temperature of the phase change.  The two pressures
  of the run against the two temperatures, from the properties case
  (`psat` at 263.15 K and 308.15 K).  Marks `vapour-pressure`, `saturation`,
  `latent-heat`.  HOME of `vapour-compression-cycle`.
* **H4  The cycle on the T-s diagram.**  The dome of ammonia (properties
  case), the four states with their entropies from the entropy ledger
  (`S_in`, `S_out` per unit divided by the mass flow, the reader of
  `rankineCycleFacts.ts:170-177`), the isentropic outlet beside the real
  one.  Areas: heat picked up under the evaporator line.  The two places the
  cycle is not a Carnot rectangle: the superheat horn at the compressor
  outlet and the valve's slanted drop.
* **H5  The cycle on the P-h diagram.**  The diagram refrigeration engineers
  use: two horizontal lines (the exchangers), one vertical (the valve), one
  slanted (the compressor).  The three lengths ARE q_e, w and q_c in kJ/kg:
  1084.4, 297.2 and 1381.7 (rows divided by 0.01703 kg/s; page).  Logarithmic
  pressure axis.
* **H6  The coefficient of performance.**  COP of cooling and of heating;
  COP_h = COP_c + 1 as a consequence of H1, shown on the run (4.648 =
  3.648 + 1).  HOME of `coefficient-of-performance` and `heat-pump`.
* **H7  The bound: Carnot.**  The reversed Carnot cycle between the same two
  temperatures: 5.850.  The run reaches 62.4 % of it.  With a perfect
  compressor (knob at 1.0; measured: COP 4.862, 83 %) the gap that remains
  is the valve and the desuperheating.  Links, without repeating them, the
  Carnot factor 1 - T0/T of `what-is-exergy` and of `utilities-heat-quality`
  (`utilitiesHeatLesson.ts:129-142`).  HOME of `temperature-lift`: the COP
  falls as T_c - T_e grows; table of measured runs (section 7).
* **H8  Where the work goes: the exergy ledger.**  The four rows of
  `exergyBalance_byUnit.csv`; the product declared (bad news 9): as a
  refrigerator 2.455/5.062 = 48.5 %; the same machine as a heat pump
  delivering at 308 K against surroundings at 298 K sells only 0.764 kW of
  exergy.  Why the two percentages (62.4 % of Carnot, 48.5 % of exergy)
  differ: the Carnot COP is taken between the fluid's own temperatures, the
  exergy against T0, and the condenser is 10 K above T0.  The evaporator row
  is 0.0000 because the ledger takes the heat at the stream's temperature
  (a lower bound; the room is warmer than the refrigerant): said on the page.
* **H9  The price of the cold utility, measured.**  The utility record
  `refrigerationNH3.dat:73-74` prices cold at 239.82 K by a Carnot COP of
  3.5097 times a DECLARED fraction 0.50.  The same cycle run at the record's
  two levels (1.013 bar, 13.50 bar; measured): W 9.141 kW, Q_e 17.924 kW,
  COP 1.961, Carnot between the run's temperatures 3.510, fraction 0.559;
  compressor outlet 485.5 K.  The page shows the declared 0.50 beside the
  run's 0.559 and says what the run leaves out (exchanger approaches,
  pressure drops, motor) and what a real machine does about 485 K (two
  stages with intercooling: named, not built).  This turns an assumption of
  the catalogue into a number a student can reproduce; the record is NOT
  changed by this slice (its price is Main's to revisit, section 6, M6).
* **H10 The working fluid.**  What a fluid must offer: a saturation pressure
  above atmospheric at the cold end and far below critical at the hot end, a
  large latent heat, a dense suction vapour (small compressor).  Table on
  engine numbers for ammonia and water at 5 degC / 40 degC: water evaporates
  at 872.6 Pa, picks up 2342.5 kJ/kg, and its compressor must swallow vapour
  under vacuum and delivers it at 529.6 K (measured, section 3,
  `heatPump02`); ammonia at the same levels is read from a run of
  `heatPump01` at those knob values.  Suction volume per kW of cold from
  `rhoV` of the properties run and the duty (page ratio, declared).
  Flammability, toxicity, ozone and climate rules are said in words with a
  verified reference or not at all.  Other fluids: named as waiting for M1
  and for reviewed records (bad news 4, 5).
* **H11 A real heat pump: the butane splitter.**  The mechanical-vapour-
  recompression loop of `tutorials/steady/distillation/column44_klemola_mvr`:
  the process vapour itself is the working fluid, the lift is only the
  column's own temperature difference plus an approach, hence a COP near 10.
  The step shows three golden rows of that case (`kpi mvrCompressor
  W_shaft_kW` 754.4, `kpi reboilerCoil Q_kW` -7468.9, and their ratio 9.90
  by the page's one COP function) and hands over to
  `distillation-not-the-villain` for the exergy and the primary energy.  It
  repeats neither.  It places the 9.90 on the COP-against-lift curve of H7.
* **H12 Limits.**  What the case assumes (no pressure drop, no approach in
  the exchangers, an adiabatic compressor with one efficiency, saturated
  states at both exits unless the knobs say otherwise); what is not built
  (two stages, economiser, a compressor map, defrost, part load); the
  ledger's lower bound; references.

Live knobs (five; each an override of one dictionary value of `heatPump01`,
the two temperatures through the properties run):

| knob | default | domain | writes |
|---|---|---|---|
| evaporating temperature | 263.15 K | 223.15 to 283.15 K | `saturation { T }` of `evap` in the props case; its `psat` into `expansionValve operation P` |
| condensing temperature | 308.15 K | 298.15 to 353.15 K | `saturation { T }` of `cond`; its `psat` into `compressor operation P_out` |
| compressor isentropic efficiency | 0.75 | 0.60 to 1.00 | `compressor operation eta` |
| superheat at the evaporator exit | 0 K | 0 to 10 K | `outletState saturatedVapour` replaced by `superheat <dT> K` (`PhaseChanger.cpp:284, :437`) |
| subcooling at the condenser exit | 0 K | 0 to 10 K | `outletState saturatedLiquid` replaced by `subcool <dT> K` (`:285, :443`) |

The page refuses T_c - T_e < 10 K in the panel (a declared rule of the page,
not physics).  The fluid is NOT a knob in this design (D2).

Diagrams (new `heatPumpFigures.tsx`; the dataviz conventions of
`rankineFigures.tsx`): the schematic of four devices with the live duties;
T-s with dome; log P-h with dome; an energy bar (W + Q_e stacked against
Q_c); the exergy bar (four destructions and the product); COP against lift
with the Carnot curve (points are runs).

Predictions (typed before the reading, `lessonPredict.tsx`): (1) the valve
is replaced by nothing: does the temperature fall if the liquid does not
flash?  (read: vapour fraction and the two enthalpies); (2) raise the
condensing temperature 25 K: COP up or down, by about how much (runs at 308
and 333 K: 3.65 -> the page's run; measured 278/333 gives 2.99); (3) a
perfect compressor: does the COP reach Carnot?  (4.862 against 5.850).

Quiz (four): COP_h - COP_c; which device destroys the most exergy in the
base run (compressor, 0.973 kW); the sign of each duty; why an electric
heater has "COP" 1.

Problems (four, closed solutions that re-run the case with the statement's
knob values, the mechanism of `rankineCycleFacts.ts`): a domestic heat pump
5 degC / 60 degC (measured: COP_h 3.994 at 278.15/333.15 K, eta 0.75); a
freezer at -50 degC (223.15/333.15 K, eta 0.6: COP_c 0.728, outlet 736 K:
why one stage is not built); the effect of 5 K subcooling; the electricity
of 1 MW of cold at -10 degC.

### Chapter B -- `cold-from-heat`: "Cold from heat: absorption and the steam jet"

Reduced form now (slice B1), complete form after Main (slices B2, B3).

* **B-1  The question.**  A plant has low-pressure steam to spare in summer
  and needs chilled water.  Can heat make cold?  The reversible answer: a
  heat engine between the heat source T_g and the surroundings T_0 driving a
  heat pump between T_e and T_0: COP_max = (1 - T_0/T_g) T_e/(T_0 - T_e), the
  product of the two factors the earlier chapters founded.  Page arithmetic
  on three declared temperatures (the steam temperature from the `steamLP`
  record, 400.3 K; the chilled level and the cooling-water return from their
  records), marked as such.
* **B-2  The compressor is the expensive part, and a liquid is cheap to
  pump.**  ONE engine case (`heatPump02`, section 3), water as the
  refrigerant on IF97 at 5 degC / 40 degC: compressing the vapour from
  872.6 Pa to 7385 Pa costs 8.652 kW for 42.20 kW of cold (0.018 kg/s) and
  delivers it at 529.6 K; pumping the same mass of LIQUID across the same
  pressures costs 0.156 W (measured: `liquidPump W_shaft` 0.15644 W).  A
  ratio of about 55 000.  If the vapour could be turned into a liquid at the
  LOW pressure, the lift would be nearly free.  That is the whole idea.
* **B-3  Absorption: dissolve, pump, boil out.**  The absorber (the vapour
  dissolves in a liquid that is hungry for it, releasing heat to cooling
  water), the solution pump, the generator (steam boils the refrigerant out
  at the high pressure), the solution heat exchanger, and the unchanged
  half: condenser, valve, evaporator.  A schematic with the compressor of
  chapter A greyed out and the three devices that replace it.  The two
  pairs: water as refrigerant with lithium bromide solution as absorbent
  (chilled water, vacuum, cannot go below 0 degC); ammonia as refrigerant
  with water as absorbent (below 0 degC, needs a rectifier because water
  also evaporates).  The refrigerant half is LIVE (the condenser, valve and
  evaporator rows of `heatPump02`); the solution half is a drawing with NO
  number, and a box says why: bad news 1, verbatim in plain words.  HOME of
  `absorption-refrigeration`.
* **B-4  What the heat costs.**  The heat ratio (cold over generator heat)
  of a single-effect machine is below 1 where a compressor's COP is 3 to 5,
  and the two must not be compared directly: one is paid in heat at 120
  degC, the other in work.  The honest comparison is in exergy or in primary
  energy (the factors of Kiss et al. 2012 already cited in `column44`'s
  README: boiler 0.85, electricity 0.42).  The reduced form shows the
  reversible bound of B-1 and the compressor machine's measured COP times
  0.42; a measured or published heat ratio (about 0.7 for single effect in
  the brief) enters ONLY as a quotation of a source the builder has read and
  verified (R-5), in the source's words and conditions; otherwise the
  sentence reads "a real machine reaches a fraction of this bound; the
  engine cannot yet say which".  HOME of `heat-ratio` (thermal COP).
* **B-5  The steam jet.**  The same water half again; the compressor
  replaced by the ejector of `laval-nozzle` (step 8, "The steam ejector",
  `lavalNozzleLesson.ts:251`): motive steam through a Laval nozzle entrains
  the cold vapour and the diffuser lifts the mixture to the condenser
  pressure.  The step LINKS that chapter and reads, through that chapter's
  own exported function (`ejectorEntrainment(e, cr)`, `lavalNozzle.ts:340`,
  which returns null where the model has no answer; never a second
  implementation), the entrainment
  ratio of its perfect-gas model at the pressure ratio of the run
  (7385/872.6 = 8.46), marked with that chapter's limits ("a model with
  assumed efficiencies", `:354`).  The heat ratio is then the evaporator's
  kJ/kg (engine) times the entrainment ratio (that model) over the boiler's
  kJ/kg (engine, a boiler unit in `heatPump02` or a row of `rankine05`),
  declared as mixed origin.  HOME of `steam-jet-refrigeration`.
* **B-6  Which one, when.**  A table of words, each cell an engine number or
  empty: electricity available and cheap (compressor); waste heat or spare
  steam above about 90 degC (absorption); steam, no moving parts, vacuum
  service (jet); what each rejects to the cooling tower per kW of cold (the
  first law: Q_cold + Q_heat; live for the compressor machine, bounded for
  the others).
* **B-7  Limits**, with the three requests named as what the chapter waits
  for.

Complete form: B2 replaces the drawing of B-3 by a live single-effect
LiBr/water case and the sentence of B-4 by its measured heat ratio (after
M3); B3 replaces the perfect-gas entrainment by an engine ejector on steam
(after M5).  NH3/water follows M4 and is last.

## 3. The cases

Conventions: `docs/ai/case-layout.md` (a case is self-contained; `0/` holds
one file per graph stream, the flowsheet refuses otherwise: measured, "0/
COMPLETENESS violated"); dictionaries authored with the `choupo-record`
skill; `constant/propertyManifest` written by `bin/choupo-import --pin`; a
sealed case carries its Helmholtz record in `constant/parameters/Helmholtz/`
(`docs/ai/thermo.md`, section pureFluids).

**`tutorials/steady/power/heatPump01_ammonia_cycle`** (new).  The scratch
dictionary that ran (exit 0):

```
// constant/thermoPhysPropDict
recordType    thermophysicalPropertySystem;
schemaVersion 1;
components    ( NH3 );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel ideal; standardState pureLiquid; }
    vapour { fugacityModel idealGas; }
}
pureFluids
{
    NH3 { method Helmholtz; equation Gao2023; }
}

// system/flowsheetDict
units
(
    { name expansionValve; type valve;        in liquidHP;   outputs ( twoPhaseLP );
      operation { P 2.906396 bar; } }
    { name evaporator;     type phaseChanger; in twoPhaseLP; outputs ( vapourLP );
      operation { outletState saturatedVapour; } }
    { name compressor;     type compressor;   in vapourLP;   outputs ( vapourHP );
      operation { P_out 13.499922 bar; eta 0.75; } }
    { name condenser;      type phaseChanger; in vapourHP;   outputs ( liquidHP );
      operation { outletState saturatedLiquid; } }
);

// system/solverDict
tearStreams ( liquidHP );  recycleSolver Wegstein;
recycleWegsteinQmin 0.0;  recycleWegsteinQmax 0.0;  recycleTol 1e-6;  recycleMaxIter 40;
```

Four stream files in `0/` (3.6 kmol/h of NH3 each; start values).  Engine
facts: the phase changer's saturated targets (`PhaseChanger.cpp:462-464`),
`superheat`/`subcool` (`:284-285`), its KPIs `Q_kW`, `Tsat`, `vf_out`
(`:829-840`); the valve's `P` (`Valve.cpp:55`) and KPIs (`:210-218`); the
compressor's `P_out`, `eta` (`Compressor.cpp:95, :142`) and KPIs `W_shaft_kW`,
`T_out`, `T_out_isen`, `dS_gen` (`:227-241`).  The run's reports include,
with no extra request, `reports/balances/{energyBalance_byUnit,
entropyBalance_byUnit,exergyBalance_byUnit}.csv` and `reports/laws/`.
The second-law verdict: 4 hold, 0 violate.  The mass-balance verdict reads
NOT_APPLICABLE, reason CLOSED_CYCLE (as `rankine05`).  Anchor rows of
`expected`: the identity Q_e = m (h_V(T_e) - h_L(T_c)) against the
properties case, and the first law of the loop; the property surface itself
is held by the record's own check values (the run prints "checkValues 100,
checksReproduced 100").  No experimental anchor is claimed for the cycle
(MinMax: the model family's anchor is the reference equation's publication).

**`tutorials/props/thermo/refEoS03_ammonia_dome`** (new).  `choupoProps`,
operations of type `referenceEoS`, `equation Gao2023`: `evap` and `cond`
(`saturation { T ...; }`, the two the knobs move, each with `output { file
...; }`), and N fixed saturation operations from 200 K to 400 K for the dome
(T, psat, rhoL, rhoV, hL, hV, sL, sV per kg; measured header of the one-row
CSV).  Measured: `psat` 290 639.6 Pa at 263.15 K, 1 349 992.2 Pa at 308.15 K,
101 252.2 Pa at 239.82 K.  A handful of `state { T; p; }` operations on the
condenser isobar for the superheat horn of the T-s diagram.  If M2 lands
first, the N operations become one sweep.

**`tutorials/steady/power/heatPump02_water_vacuum_cycle`** (new, chapter
B).  The same four units with water on `pureFluids { water { method IF97; }
}` (the dictionary of `rankine05`), valve `P 872.6 Pa`, compressor `P_out
7385 Pa; eta 0.75`, plus an open `liquidPump` (type `pump`, `P_out 7385 Pa`,
`eta 0.75`) on its own feed `coldLiquid` (water, 278.0 K, 872.6 Pa) to
`pumpedLiquid`.  Measured (3.6 kmol/h): evaporator +42.2006 kW at 278.150 K,
compressor 8.6516 kW with outlet 529.63 K, condenser -50.8522 kW at
313.151 K, vapour fraction after the valve 0.0589, pump 0.15644 W.  The two
pressures are typed here from memory of the steam tables; the builder takes
them from a `steamTables` saturation operation and says so in the header.

Not built by this design: a LiBr/water chiller case and an NH3/water case
(after M3, M4); an ejector case (after M5).

Measured domain of `heatPump01` (eight corners, all exit 0; T_e/T_c in K,
then eta, superheat, subcooling):

| T_e | T_c | eta | SH | SC | W / kW | Q_e / kW | COP_c | Carnot | outlet T / K |
|---|---|---|---|---|---|---|---|---|---|
| 263.15 | 308.15 | 0.75 | 0 | 0 | 5.064 | 18.467 | 3.647 | 5.85 | 402.9 |
| 263.15 | 308.15 | 1.00 | 0 | 0 | 3.798 | 18.467 | 4.862 | 5.85 | 373.5 |
| 263.15 | 308.15 | 0.60 | 5 | 5 | 6.480 | 19.095 | 2.947 | 5.85 | 441.2 |
| 223.15 | 333.15 | 0.60 | 0 | 0 | 21.066 | 15.329 | 0.728 | 2.03 | 736.4 |
| 283.15 | 298.15 | 1.00 | 0 | 0 | 1.111 | 19.657 | 17.688 | 18.88 | 316.3 |
| 278.15 | 333.15 | 0.75 | 0 | 0 | 5.545 | 16.606 | 2.994 | 5.06 | 431.7 |
| 278.15 | 353.15 | 0.75 | 5 | 0 | 7.679 | 14.991 | 1.952 | 3.71 | 492.9 |
| 233.15 | 298.15 | 0.75 | 10 | 10 | 9.602 | 19.757 | 2.058 | 3.59 | 498.9 |

(The Carnot column is the designer's arithmetic on the nominal temperatures;
the page uses the run's printed `Tsat`.)  The builder's corner test walks
all 32 corners of the five knobs, as `gui/tests/rankineCorners.test.ts` does.

## 4. Concept homes

Measured: `generated/conceptLinks.json` holds 96 concepts, 741 links, 124
chapters; none of the ids below exists; `rankine-cycle` and
`utilities-heat-quality` are the home of nothing.

| new home | chapter, step | terms |
|---|---|---|
| `throttling` | A, H2 | throttling, isenthalpic expansion, expansion valve |
| `vapour-compression-cycle` | A, H3 | vapour-compression cycle, refrigeration cycle |
| `coefficient-of-performance` | A, H6 | coefficient of performance, COP |
| `heat-pump` | A, H6 | heat pump |
| `temperature-lift` | A, H7 | temperature lift |
| `absorption-refrigeration` | B, B-3 | absorption chiller, absorption refrigeration, absorbent |
| `heat-ratio` | B, B-4 | heat ratio, thermal COP |
| `steam-jet-refrigeration` | B, B-5 | steam-jet refrigeration, ejector refrigeration |

Marks the chapters place on existing homes: `saturation`, `vapour-pressure`,
`latent-heat`, `vapour-quality`, `lever-rule`, `superheat`, `subcooling`,
`critical-point` (all in `pure-fluid-states`), `steady-state`,
`system-boundary`, `balance-closure` (`process-formulation`), `mach-number`
(B-5).  Marks other chapters gain: `utilitiesHeatLesson.ts:226` ("the Carnot
coefficient of performance") and the cold-utility step of the same file;
`notVillainLesson.ts` steps "The heat pump: what the loop moves" and "The
COP against the published ones" once f2ac548ecb is in.  The home of
mechanical vapour recompression belongs to that chapter, not here.  The
builder regenerates with `bin/curate/concept_links.mjs` and settles
`gui/tests/conceptLinkDebt.tsv` and `conceptDuplicateDebt.tsv` exactly (both
are held in both directions; `docs/design/c747-entry-chapters.md` section 0,
item 7).  Isentropic efficiency, Carnot efficiency and exergy still have no
home anywhere (the two tools are not lesson modules); not this item.

## 5. Slices

All chapter slices touch the shared files listed in C747 (registry, tree,
`MethodsWorkspace.tsx`, `lessonReferences.json`, three shared tests, the two
guides, `docs/ai/edutools*.md`, `generated/*.json`, the PDFs) and therefore
run IN SERIES in one lane.  Builders: Sonnet, about 60 tool calls each.

### 5.1 Chapter A

* **A0  The two cases.**  `heatPump01_ammonia_cycle` and
  `refEoS03_ammonia_dome` as in section 3: dictionaries, `0/`, READMEs with
  golden-marked numbers, `expected` recorded (closures gated: the energy
  residual of the loop and the second-law verdicts), pins, Tutorials Guide
  entries and `docs/tutorials-catalogue.md`, `docs/ai` case index.
  Acceptance: both exit 0; the README's duties and work carry `<!--golden:
  kpi ... -->` marks; the identity Q_e = m (h_V - h_L) holds to 1e-6
  relative between the two cases; `bin/integrate --plan` shows only the two
  cases and the text gates.
* **A1  Lesson module and skeleton.**  `heatPumpCycleLesson.ts` (steps H1 to
  H12, lead, limits, references), `heatPumpCycleFacts.ts` (the readers: four
  states, duties, work, ONE `cop()` function, the two Carnot functions, the
  ledger rows; the knob table and `knobOverrides`), registry, tree placement
  and `intro`, `modelDocs.ts` link, the five homes and their marks.
  Acceptance: `conceptLinks.test.ts`, `curriculumTree.test.ts`,
  `chapterOrder.test.ts` green; a facts test reads a recorded run fixture and
  reproduces the table of section 2 to the digits shown.
* **A2  The live tool.**  `HeatPumpCycleTool.tsx`: the chained runs (props,
  then cycle), the knob panel, the schematic, the tables of H1, H2, H6, H7,
  H8 with `OriginMark` on each (engine row or page arithmetic).
  Acceptance: the corner test (32 corners, exit 0, R-3 at each); the
  one-number test of section 5.4; `--gui` green.
* **A3  Diagrams and the rest.**  `heatPumpFigures.tsx` (T-s, log P-h, energy
  bar, exergy bar, COP against lift), steps H9 to H11 (the run at the utility
  record's levels; the water row of H10 waits for B0 and is added there; the
  three golden rows of `column44`), predictions, quiz, problems with closed
  solutions, Theory Guide `\label{sec:heat-pump-cycle}` (the cycle's
  equations as the units implement them, with the file lines of section 3),
  EduTools Guide section, catalogue, `docs/ai/edutools*.md`, capability
  index, PDFs rebuilt, BRAIN row.  Acceptance: the four of CLAUDE.md section
  3; `check_lesson_references` green with every reference verified.

### 5.2 Chapter B

* **B0  The water case.**  `heatPump02_water_vacuum_cycle` as in section 3,
  with the same acceptance as A0; the water row of H10 in chapter A.
* **B1  The chapter in reduced form.**  `coldFromHeatLesson.ts`,
  `ColdFromHeatTool.tsx`, steps B-1 to B-7, three homes, the link to
  `laval-nozzle` step 8 and the import of its entrainment function (no copy),
  the box that states what is not run and why, Theory Guide
  `\label{sec:cold-from-heat}`, guides, catalogue, PDFs.  Acceptance: no
  number on the page without a named source, and a test asserts the page
  contains no heat ratio of an absorption machine unless a reference id is
  attached to it; the four of section 3.
* **B2  Live absorption (after M3).**  A single-effect LiBr/water case
  (absorber, pump, solution exchanger, generator on `steamLP`, the water half
  of `heatPump02`), its closures, the measured heat ratio in B-4, the
  crystallisation limit as a refusal or an advisory of the model.  Designed
  in detail when M3's record exists: its grammar decides the case.
* **B3  Live ejector (after M5).**  Replaces the perfect-gas entrainment of
  B-5 by an engine unit on steam; `laval-nozzle` gains the same run.

Order: A0, A1, A2, A3, B0, B1; B2 and B3 when Main delivers.  A0 and B0 are
case-only and may be built beside each other (no shared GUI file; they share
`docs/tutorials-catalogue.md`: one after the other at merge).

### 5.3 Validation by reach

Text and GUI only for A1 to A3 and B1: the gates that read the lesson files,
the vitest suite, `generated_artefacts --check`, `--gui`.  A0 and B0: their
own cases plus the catalogue gates.  No slice touches `src/`; no full sweep.

### 5.4 One quantity, one value: what the user sees twice

| quantity | places | one home |
|---|---|---|
| shaft work, the two duties | H1 table, schematic, energy bar, P-h lengths, case README | kpis of the run; README by golden mark |
| evaporating and condensing temperatures | knob panel, H3, T-s and P-h plateaus, Carnot row | the knob shows what was ASKED; every other place shows `Tsat` of the run; the two differ by the saturation solve (263.150 asked, 263.164 with the pressure typed to four digits in the scratch run; with the props pressure the builder measures the difference and the test bounds it) |
| the two pressures | H3, P-h | `psat` of the props run = `P` of the cycle's streams (test: equal to 1e-9 relative) |
| COP | H6, H7, COP-lift plot, problems, README | `cop()` of the facts module; the README states the two golden rows and their ratio to three decimals |
| state entropies | T-s diagram, entropy table | the entropy ledger; the dome's `sL`, `sV` are the props run (same datum: measured, `H` of `liquidHP` 8711.806 J/mol = `hL` 511 555.47 J/kg x 0.01703) |
| the MVR's work, coil duty, COP 9.90 | H11, `column44` README, `distillation-not-the-villain` | golden rows of `column44`; the ratio by `cop()`; a test compares with the README's 9.90 |
| the water evaporator duty | H10, B-2, B-3, B-5 | kpi of `heatPump02` |

## 6. Requests to Main (the engine session)

* **M1 (defect).**  One saturation temperature for a pure fluid at one
  pressure on a cubic equation of state: the valve's two-phase outlet and the
  phase changer's `Tsat` differ (propane, Peng-Robinson, 3.45 bar: 263.170 K
  against 262.232 K; R134a, 2.006 bar: 263.226 K against 263.167 K).
  Reproduction: the `heatPump01` flowsheet of section 3 with `components (
  propane )`, `formulation phiPhi; equationOfState { model PengRobinson;
  mixingRule vanDerWaalsOneFluid; }` and the `caloric` block of
  `c3splitter01_propylene_propane`, valve `P 3.45 bar`, compressor `P_out
  12.18 bar`.  Evidence that closes it: both KPIs equal to the flash
  tolerance, and a gate that reads a two-phase pure stream and the `Tsat` of
  the unit it feeds.
* **M2 (convenience).**  `referenceEoS`: `saturation { from; to; n; }` and
  `isobar { P; from; to; n; }` sweeps writing a multi-row CSV, the grammar
  `steamTables` already has (`steam04_rankine_dome`).  Not blocking.
* **M3 (new model, blocks B2).**  Thermodynamic properties of aqueous
  lithium bromide over the working range of a chiller: vapour pressure of
  water over the solution, enthalpy, entropy, density, heat capacity, and
  the crystallisation line.  Proposed primary: J. Pátek and J. Klomfar, "A
  computationally effective formulation of the thermodynamic properties of
  LiBr-H2O solutions from 273 to 500 K over full composition range",
  International Journal of Refrigeration 29 (2006) 566-578 (written from
  memory; volume, pages and DOI to be verified before any use; the paper to
  be obtained and read from its page images, as the NaOH model was).  The
  precedent in the tree is the concentrated-solution model `OlssonNaOH`
  (`src/thermo/electrolyte/OlssonNaOH.cpp`,
  `data/standards/parameters/OlssonNaOH/`,
  `docs/design/naoh-water-olsson1997.md`): one paper's vapour pressure and
  enthalpy for one solute-water set, with the paper's own check values held
  at load.  Evidence: the publication's tabulated check values reproduced; a
  generator and an absorber closing mass and energy on it.
* **M4 (new model, last).**  Ammonia-water over the full composition range
  at generator conditions.  Proposed primary: R. Tillner-Roth and D. G.
  Friend, "A Helmholtz free energy formulation of the thermodynamic
  properties of the mixture {water + ammonia}", Journal of Physical and
  Chemical Reference Data 27 (1998) 63-96, adopted as an IAPWS guideline
  (2001) (from memory; to be verified).  It belongs beside the Helmholtz
  records; note for Main that it is built on an earlier pure-ammonia equation
  than `Gao2023`, so the pure limit will not equal the tree's ammonia record
  unless the formulation's own pure equation is carried with it.  Lower
  priority than M3: the LiBr machine is the one that answers Vítor's question
  about steam.
* **M5 (new unit, blocks B3).**  An `ejector` unit on the package's real-fluid
  properties: motive nozzle, constant-pressure mixing, diffuser, with the
  choking of both streams, publishing the entrainment ratio and the critical
  discharge pressure.  Proposed sources: J. H. Keenan, E. P. Neumann and F.
  Lustwerk, Journal of Applied Mechanics 17 (1950) 299-309 (the 1-D theory),
  and B. J. Huang, J. M. Chang, C. P. Wang and V. A. Petrenko, "A 1-D
  analysis of ejector performance", International Journal of Refrigeration
  22 (1999) 354-364, which prints measured entrainment ratios usable as the
  family's ONE experimental anchor (both from memory; to be verified).  It
  would also give `laval-nozzle` its first engine run.
* **M6 (data, Main's judgement).**  `refrigerationNH3.dat` prices its cold
  with a declared second-law fraction 0.50; the cycle of this design at the
  record's own levels gives 0.559 before any exchanger approach or pressure
  drop.  Whether the record's cost should cite the run is the curator's
  decision; this design changes no record.
* **Question, not a request.**  Can a `postDict` view publish a declared
  ratio of two KPIs (the COP) into the result, so that the README, the page
  and any report read one engine-written number?  If yes, `cop()` of the
  page becomes a reader and R-1 loses one line of allowed arithmetic.

## 7. Tests the builders write

* corners: 32 knob corners, exit 0, COP_c below the Carnot COP of the run's
  own `Tsat` pair, first-law residual below the case's tolerance (R-2, R-3);
* one number: section 5.4 row by row;
* chain: the cycle's stream pressures equal the props run's `psat`;
* origin: every numeric cell of the chapter carries an `OriginMark`;
* B: no absorption heat ratio without a reference id (R-5);
* fixtures recorded from native runs, as `gui/tests/rankineFixtures.ts`.

## 8. Risks

| risk | consequence | mitigation |
|---|---|---|
| The chained run (props, then cycle) doubles the wait of each knob move | a sluggish panel | both runs are sub-second native (measured: no perceptible time); the WASM time is the builder's first measurement in A2 |
| The reviewer reads COP/Carnot 62 % and the exergy 48.5 % as a contradiction | a "bug" report | H8 states the two reference temperatures side by side |
| H9 shows 0.559 beside the record's 0.50 | a reader concludes the record is wrong | the step lists what the run leaves out; M6 hands the judgement to the curator |
| `not-the-villain` lands with a different COP function or rounding | 9.90 in two forms | the one-number test of 5.4 compares against the README |
| Chapter B ships with a drawing where a number is expected | "the absorption part is empty" | the box says why and names M3; B-2 gives the one measured fact that carries the idea |
| M3's paper is not obtainable | B2 never lands | the chapter stays honest in reduced form; no substitute correlation from a secondary compilation (CLAUDE.md section 7) |
| The WASM bundle lacks `Gao2023` in a sealed case | the live run fails in the browser | A0 carries the record in `constant/parameters/Helmholtz/`; A2's first check is a browser-engine run |

## 9. Decisions

* **D1  Two chapters.**  The heat pump is complete on today's engine; cold
  from heat is not.  One chapter would hold the first hostage to M3 and M5.
* **D2  One live fluid: ammonia.**  It is the only refrigerant with a
  reference equation in the tree, it is the plant's own cold utility
  (`refrigerationNH3`), and it is the fluid of the reference plant.  A fluid
  selector waits for M1 and for reviewed records.
* **D3  The knobs are temperatures.**  Two chained runs instead of an engine
  change.
* **D4  COP is page arithmetic by one function**, as the thermal efficiency
  of the steam cycle is, until the question of section 6 is answered.
* **D5  The MVR is linked, not rebuilt.**  Three golden rows and a hand-over.
* **D6  No number for the absorption heat ratio without a read source.**
  The brief's "about 0.7" is not written on the page on the designer's word.
* **D7  Cases live in `tutorials/steady/power/`** beside the steam cycles
  (a heat pump is the power cycle reversed), not in `utilities/`, whose cases
  are consumers of a utility record.

## 10. What stays out

Two-stage compression, intercooling, economisers and cascades (named in H9
and H12); the transcritical CO2 cycle (the condenser has no saturation above
304.13 K; not measured here); compressor maps and part load; exchanger
sizing and approach temperatures as knobs; refrigerant regulation as data;
the economics of a heat pump against a boiler (the factors of Kiss 2012 are
quoted once in B-4, the cost chapters are not touched); double-effect
absorption; adsorption chillers; any change to `data/standards/`.

## 11. Review: what was checked against the code, and what was corrected

Checked by running or reading, 2026-12-19:

1. The cycle assembles and closes on today's units: scratch `heatPump01`,
   exit 0, residual 1.0e-12 kW, second law 4 hold; eight corners exit 0.
2. The unit keywords and KPI names of section 3 were read in
   `PhaseChanger.cpp`, `Valve.cpp`, `Compressor.cpp` at the lines cited.
3. The properties run: `referenceEoS` with `equation Gao2023`, three
   saturation operations, exit 0, 100 of 100 check values reproduced.
4. The datum of the flowsheet and of the properties case is the same for
   ammonia (enthalpy of `liquidHP` against `hL`; entropy of the valve's inlet
   34.9019 W/K over 0.01703 kg/s = 2049.4 J/(kg K) against `sL` 2049.43).
5. Water as refrigerant with the pump beside it: scratch run, exit 0.
6. The absence of LiBr/water and NH3/water models: directory listings and
   the two records read.
7. The concept ids: listed from `generated/conceptLinks.json`.
8. The tree lines, the Rankine tool's chained runs and its page-arithmetic
   efficiency, the Laval chapter's ejector step and limits: read.

Corrected against the brief:

* The brief names `gui/src/ui/methods/notVillainLesson.ts` as existing: it is
  not on this tree (bad news 3).
* The brief asks whether `utility03_glycol_brine_chiller` is a refrigeration
  case: it is one heat exchanger consuming the `refrigerationPG` utility
  record; no cycle.  The `Chiller` members of the ammonia plants are a single
  `phaseChanger` with `outletT 253.15 K`: no cycle either.  No shipped case
  is a refrigeration cycle; `heatPump01` is the first.
* The brief offers R-134a and propane as candidates: both run, neither is
  usable yet (bad news 4, 5).
* The brief's "COP about 0.7 single effect" is kept out of the page as a
  bare number (D6).
* A first reading took `exergyBalance_byUnit.csv` to need a `postDict`; it is
  written by default (the scratch run with a foreign `postDict` failed for an
  unrelated missing reference file; without it the reports are there).

Not checked: any screen; the WASM run of either case; the CO2 cycle; the
32-corner walk (8 corners run); `~/Choupo-Literature/INDEX.md` (absent in
this session); every bibliographic detail of section 6; whether
`ejectorEntrainment` (`lavalNozzle.ts:340`, signature read, body not) answers
at a compression ratio of 8.46 with steam's heat-capacity ratio or returns
null (if null, B-5 shows the ratio at which it stops and says a single stage
cannot make the lift in that model); the cause of M1.

## Independent review (2026-12-19)

Reviewer: an independent general, on this worktree after merging
`claude/choupo-simulator-new-session-s494v2` (head 6746d2d0ef).  Every run
below used the primary binaries (`/home/user/choupo/choupoSolve`,
`choupoProps`, banner commit f99df708b3) on copies of the designer's scratch
cases in an untracked `scratch_c776/` of the worktree, `CHOUPO_HOME` at this
tree.  Nothing under `tutorials/` was touched.

### What was reproduced

* **Base ammonia cycle** (`hp01`, pressures 2.908 / 13.50 bar): W 5.0621 kW,
  Q_e +18.4675 kW, Q_c -23.5296 kW, vapour fraction after the valve 0.1634,
  T_out 402.84 K, T_out_isen 373.48 K, Tsat 263.164 / 308.150 K,
  `globalEnergyBoundary residual_kW` 1.0e-12 (the CSV prints 0.000000).
  Exergy rows 0.3474 / 0.0000 / 0.9727 / 0.5233 kW, Ex_heat -2.4552 and
  -0.7636 kW, PLANT efficiency 0.6359: all as section 2.  The ledger sum
  2.4552 + 0.7636 + 1.8433 = 5.0621 holds.
* **Eight corners**: all exit 0 and every row of the section-3 table is
  reproduced to the digits shown, with the pressures taken from a
  `referenceEoS Gao2023` run (psat 290 639.6149 Pa at 263.15 K, 1 349 992.161
  Pa at 308.15 K; 100/100 check values).  With the props pressure the
  evaporator prints Tsat 263.150 K exactly: the knob-against-`Tsat` gap of
  section 5.4 is zero to three decimals, not something to bound.
* Four more corners, the extremes of the 32-corner walk: (223.15, 353.15,
  0.60, SH 10, SC 0) and (.., SC 10): exit 0, COP 0.538 / 0.575, compressor
  outlet **836.8 K**; (283.15, 298.15, 0.60, 0, 10): COP 11.048;
  (223.15, 298.15, 1.00, 0, 0): COP 2.110.  Residuals <= 2e-10 kW.
* **H9 run** (`hp02` scratch dir, 1.013 / 13.50 bar): W 9.141 kW, Q_e
  17.924 kW, COP 1.961, Tsat 239.829 K, Carnot 3.510, fraction 0.559,
  outlet 485.5 K.  Confirmed.
* **Water vacuum cycle** (rebuilt from section 3; the designer's copy was
  not in the scratchpad): exit 0, Q_e 42.201 kW, W 8.652 kW, outlet 529.6 K,
  vf after the valve 0.0589, Tsat 278.150 / 313.151 K.  Confirmed.  The pump
  was not rebuilt; 0.156 W agrees with v dP / eta = 0.018 x 1.0e-3 x 6512 /
  0.75 by hand.
* **M1 reproduced, and located.**  Propane, Peng-Robinson phi-phi, 3.45 bar:
  `twoPhaseLP` 263.170 K, `vapourLP` 262.232 K (evaporator `Tsat(P_out)`
  262.232 K).  R134a, 2.006 bar: 263.226 against 263.167 K.  The cause is
  two homes for the saturation temperature of a pure fluid:
  - the valve's outlet goes through `flashState::specifiedFlash`
    (`Valve.cpp:131-145`), whose plateau takes `pureSaturationT`
    (`src/unitOperations/flash/SpecifiedFlash.cpp:230-255`, used at `:517`):
    the root of ln K_pure(T, P) = 0 **on the package**, i.e. the
    Peng-Robinson isofugacity temperature;
  - the phase changer's `saturationT` (`PhaseChanger.cpp:109-150`, called at
    `:369`, `:427`, `:493`) returns the pure-fluid kernel's `T_sat` when one
    is declared (`:116-117`; hence ammonia and water agree) and otherwise
    **bisects the component record's vapour-pressure correlation**
    (`comp(dom).vp().Psat_Pa`, `:144-149`), ignoring the equation of state.
  Proof: propane's Antoine (`data/standards/components/propane.dat:41-48`,
  A 3.98292, B 819.296, C -24.417) gives 3.45002 bar at 262.232 K and 3.5592
  bar at 263.170 K.  So the phase changer writes a "saturated vapour" at a
  temperature where its own package says the stable phase is liquid, and
  prices its duty there.  The defect reaches every `phaseChanger` with
  `outletState`/`superheat`/`subcool`/`outletQuality` on a phi-phi (or any
  non-Raoult) package without a `pureFluids` kernel; on gamma-phi with an
  ideal liquid both homes read the same Antoine and agree.  The design's
  pointer "`PhaseChanger.cpp:655` on the pure dome" is imprecise: `:655` is
  the final flash at the already-chosen T_out.

### Findings

**S1-1  The freezer problem and the low corners run outside the validity of
the ammonia equation, and the design shows them as plain answers.**
`Gao2023.dat:40-45`: validated 195.49 K <= T <= 725 K.  The problem "a
freezer at -50 degC" (223.15/333.15 K, eta 0.6) delivers vapour at 736.4 K,
and the corner (223.15, 353.15, 0.60, SH 10) at 836.8 K; the engine prints
`[referenceEoS] Gao2023: ... is OUTSIDE the window ... EXTRAPOLATED` 29 times
in that run's log.  Neither section 2 nor section 7 mentions it; the corner
test as written would pass these runs silently.  Either the knob domain is
cut so the compressor outlet stays inside 725 K (and the problem is restated),
or the page carries the engine's extrapolation sentence on every number of
such a run and the corner test asserts the sentence is shown.  ("Why one
stage is not built" is the right lesson; it must not rest on extrapolated
numbers presented as reference-quality.)

**S1-2  A second COP function for the column's 9.90.**  H11 says the 9.90
is computed "by the page's one COP function" (`cop()` of the new facts
module).  `gui/src/ui/methods/notVillainFacts.ts:68` already exports
`copValue = () => coilKW() / workKW()` for the same two golden rows of
`column44`, shown in `distillation-not-the-villain`.  Two functions for one
quantity the user sees in two chapters breaks CLAUDE.md section 2 ("computed
in ONE home").  H11 imports `copValue` (or both chapters import one shared
`cop(Q, W)` and `copValue` becomes a call to it); section 5.4's row changes
accordingly.

**S2-1  Bad news 3 is stale.**  `notVillainLesson.ts`, `notVillainFacts.ts`,
`NotVillainTool.tsx` are on this tree (f2ac548ecb is an ancestor of
6746d2d0ef).  The link to `distillation-not-the-villain` is written in A3
now; H11 hands over by `leadsTo` instead of reading the golden rows "itself".
Section 4's counts are also stale: `generated/conceptLinks.json` now holds
108 concepts, 798 links, 130 chapters (was 96 / 741 / 124); the builder
re-measures.

**S2-2  The design does not decide its relation to `utilities-heat-quality`,
which already teaches most of H6, H7 and H10.**  Steps of
`utilitiesHeatLesson.ts`: "Refrigeration: work per unit of cold" (`:221`,
Carnot COP formula `:240`), "Refrigerants and their temperature ranges"
(`:251`, the T_b and T_c rules over seven fluids), and **"Heat pumps"**
(`:283`: COP_h = T_cond/(T_cond - T_evap), COP_h = COP_c + 1, the COP falling
with lift).  Consequences the builder will hit:
- D1 (`conceptLinks.test.ts:354-365`): if the home `heat-pump` lists the
  term "heat pumps" (the catalogue's habit of listing plurals, e.g.
  `absorption-factor`), the utilities step titled "Heat pumps" fails D1;
- D2 (`:369-380`): if H6 or H7 prints COP_Carnot = T_e/(T_c - T_e) or
  T_c/(T_c - T_e) as a formula, the utilities steps that print the same
  equation fail D2;
- `notVillainLesson.ts:78` `leadsTo` the utilities step "Heat pumps" for
  "the work a heat pump needs for a given lift and the COP it implies": once
  H7 exists that hand-over belongs to H7.
The design should say which chapter founds the Carnot COP and COP_h = COP_c
+ 1 (proposal: the new chapter, on a run; the utilities steps keep the
fraction-of-Carnot pricing, mark the new homes and leadsTo H6/H7), and list
the D1/D2 rows it creates or retitles.

**S2-3  The knob domain contradicts a rule the tree already teaches.**  The
utilities step at `:251-262` says an evaporator kept at or above 1 atm is no
colder than T_b (ammonia 239.82 K).  The evaporating-temperature knob goes to
223.15 K (psat 40 776 Pa, 0.40 bar: a vacuum evaporator).  The cycle runs,
but the page must say so when T_e < T_b (a sentence on the panel, from the
props run's psat < 101 325 Pa), or the lower bound moves to 240 K.  H10's
own criterion ("a saturation pressure above atmospheric at the cold end")
says the same thing.

**S2-4  The page refuses T_c - T_e < 10 K, but the domain cannot reach it.**
The smallest lift of the knob domain is 298.15 - 283.15 = 15 K.  The rule is
dead; drop it or widen the domain to show it (and the COP of 17.7 at 15 K
lift is already the most striking number of the chapter).

**S2-5  Tree: a second "Heat pump" label.**  `curriculumTree.ts:526` labels
`distillation-not-the-villain` "Heat pump" in `energy-integration`, and
`:416` lists it in the distillation sub-branch.  A new `heat-pump-cycle`
in `pure-fluids-cycles` (`:152-156`, lines confirmed) gives the tree two
entries a student reads as the heat pump.  Relabel `:526` (e.g. "Heat pump
on a column") and add the new chapter as `seeAlso` there.  Line references
in section 2 have moved: `energy-integration` is `:521` (not `:515`),
`laval-nozzle` `:366` and `:414` (not `:364`), `utilities-heat-quality`
`:385` and `:524`.

**S2-6  The steam jet answers, but on a perfect gas that cannot do this
expansion.**  `ejectorEntrainment` (`lavalNozzle.ts:340-349`) returns a
number at the design's compression ratio 7385/872.6 = 8.46 (the model's
zero-entrainment ratio is about 30 to 60, so it is far from null).  With the
chapter's efficiencies `EJECTOR_ETA` (0.95, 0.85, 0.85; `:322`), M = 18.015
and suction 278.15 K: motive `steamLP` 2.5 bar / 400.3 K gives w = 0.204
(k 1.30) or 0.192 (k 1.33); the Laval chapter's own motive state, 8 bar /
453.15 K (`LavalNozzleTool.tsx:95, :475`), gives 0.277 / 0.260.  So B-5's
"not checked" closes: it answers; B-5 must name its `EjectorInput` (motive
P and T, and k from the same `kOf` reader the Laval tool uses at `:364`, not
a typed constant).  But: saturated steam expanded from 2.5 bar to 872 Pa is
about a fifth liquid at the nozzle exit, and the ideal-gas enthalpy drop
cp T0 (1 - (Ps/Pm)^((k-1)/k)) is about 560 kJ/kg against roughly 750 kJ/kg
isentropic on the steam tables (reviewer's hand estimate, not an engine
number).  The mixed-origin heat ratio of B-5 therefore inherits a bias of a
quarter in the jet's energy; the step must say the model is dry and perfect
while the jet is wet, or take the isentropic drop from an engine run on IF97
and state which of the two it uses.

**S2-7  Pedagogy: the mechanism comes third.**  Vítor's words are "nunca me
disseram como funcionavam".  H1 opens on a first-law table; the one idea
that answers "how" -- a liquid boils cold at low pressure and condenses hot
at high pressure, so the compressor's job is to change the pressure -- is H3.
Proposal: the `lead` states that idea in plain words with the two numbers of
the run (2.9 bar boils at -10 degC, 13.5 bar condenses at 35 degC); H2 (the
four devices) and H3 come before the balance; H1's "more heat out than work
in" follows as the consequence.  For "É possível usar vapor para gerar
frio?" the chapter B lead answers "yes" in its first sentence and points to
the one live route (the steam jet, S2-6), with absorption explained in words
-- not a drawing with no number as the first thing he meets.

**S3-1  R-3 is not a theorem with superheat or subcooling.**  With
subcooling the fluid rejects heat down to T_c - SC; with superheat it
absorbs up to T_e + SH.  The bound T_e/(T_c - T_e) held on every measured
run by a wide margin, but the test should either use the extreme
temperatures (absorption at most T_e + SH, rejection at least T_c - SC) or
call the nominal bound what it is.

**S3-2  B-2's ratio of 55 000 compares equal masses.**  An absorption
machine pumps the solution, several times the refrigerant's mass; the page
must not imply the pump moves only the refrigerant.  Words only (no engine
number exists for the circulation ratio until M3).

**S3-3  Unverified refrigerant data origins.**  `R134a.dat:31` comments
its Antoine as "fitted to CoolProp EOS": a third-party databank as origin
(CLAUDE.md section 7), besides `reviewStatus interim`.  This supports D2 and
is a curation item for Main, not for this design.

**S3-4  Checked and correct:** `Valve.cpp:55`, `:210-218`;
`Compressor.cpp:95`, `:142`, `:227-241`; `PhaseChanger.cpp:284-285`, `:437`,
`:443`, `:462-464`, `:829-840`; `lavalNozzle.ts:322`, `:340`;
`lavalNozzleLesson.ts:23-26`, `:251`; `RankineCycleTool.tsx:257`, `:271`
(the efficiency is page arithmetic on kpis by one function,
`rankineCycleFacts.ts:226`: COP = Q/W by one function is the same pattern);
`utilitiesHeatLesson.ts:129`, `:226`; `refrigerationNH3.dat:70-73`.  The
Rankine chain (`RankineCycleTool.tsx:131-142`) runs the cycle first and the
dome from the cycle's `Tsat`; the heat pump reverses the dependency (props
first), which is fine but means the cycle cannot start before the props run
returns.  No LiBr/water or NH3/water model: `parameters/Pitzer/pairs/Li-Br.dat`
and `parameters/Henry/NH3-water.dat` are the only records naming the pairs
(listing confirmed; the designer's reading of both stands).  The
concept ids of section 4 are all free; `rankine-cycle` and
`utilities-heat-quality` are home of nothing.

### Architect's decisions needed

1. S1-1: cut the knob domain to keep the compressor outlet under 725 K, or
   keep it and show the engine's extrapolation sentence (and restate the
   freezer problem either way).
2. S1-2: one COP function shared with `notVillainFacts.ts` -- which file is
   its home.
3. S2-2: which chapter founds the Carnot COP and COP_h = COP_c + 1; what
   happens to the utilities steps "Heat pumps" and "Refrigerants" (mark and
   hand over, retitle, or pin as D1/D2 rows) and to `notVillainLesson.ts:78`.
4. S2-3: lower bound of the evaporating temperature (T_b or a vacuum
   sentence).
5. S2-5: the label of `distillation-not-the-villain` at `curriculumTree.ts:526`.
6. S2-6: whether B-5 may show a mixed-origin heat ratio on a perfect-gas
   entrainment with a known bias, or waits for M5 and shows only the water
   side plus the bias stated.
7. S2-7: step order (mechanism first) and chapter B's first sentence.
8. M1 now has its cause (two `Tsat` homes); whether Main fixes it by routing
   `PhaseChanger::saturationT` through `pureSaturationT` of the package (one
   home) is Main's design, with the gate the designer proposed.

## Architect's decisions on the review (2026-12-19)

1. **S1-1: the knob domain stays inside Gao2023's validated range.**  A0 measures
   on scratch the corner set whose compressor outlet stays at or below 725 K
   and narrows the knobs to it; the corner test FAILS on any "EXTRAPOLATED" line
   of the run's log.  The freezer problem is re-posed inside the range or
   dropped.
2. **S1-2: one COP function.**  `copValue` moves from `notVillainFacts.ts` to a
   neutral module `gui/src/ui/methods/copArithmetic.ts`; `distillation-not-the-villain`
   and the new chapters import it.  H11 adds no second function.
3. **S2-2: the new chapter `heat-pump-cycle` FOUNDS the Carnot COP** (home
   `coefficient-of-performance`, and `heat-pump`); the utilities steps
   "Refrigeration: work per unit of cold" and "Heat pumps" keep their use-side
   text, MARK the concepts and hand over to it; their formulas stay as the
   restated D2 rows the rules require, or are cut to a reference.  The home's
   terms avoid the plural that D1 would read in the utilities chapter.
4. **S2-3: the evaporating temperature starts at 240 K** (ammonia's normal
   boiling point, 239.82 K, rounded up): no vacuum evaporator on the live page.
5. **S2-4:** the refusal rule is dropped (it can never fire); the smallest lift
   is stated as a property of the knob domain.
6. **S2-5:** the tree entry at `curriculumTree.ts:526` is relabelled "Heat pump
   on a column"; "Heat pump" names the new chapter.
7. **S2-6:** B-5 may show the heat ratio from the Laval chapter's ejector at
   that chapter's motive steam (8 bar, 453.15 K), with the dry-perfect-gas bias
   stated in a limit and no claim beyond the model.
8. **S2-7:** the mechanism comes first: H3 (pressure sets the boiling
   temperature) becomes step 1, before the first-law table; chapter B opens with
   "yes" and the two ways.
9. **M1 goes to Main with the cause found** (two homes for a pure fluid's Tsat:
   `SpecifiedFlash.cpp:230-255` on the package against
   `PhaseChanger.cpp:109-150` on the Antoine record when no kernel is declared).
10. S3 accepted; R134a stays off the live page (its record's origin is a
    third-party fit).

Order: A0 (cases, with the measured domain) -> A1 -> A2 -> A3; B0, B1 after A1.
