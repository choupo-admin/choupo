# C675 -- the chapter `rankine-cycle`: "Electricity from heat: the steam cycle"

Design, 2026-12-14.  Request (Vítor, 2026-12-14): "I never knew how electric
power is produced from a heat source with a steam boiler.  Is there an
EduTool?"  There is none.  The chapter is foreseen at
`gui/src/ui/methods/curriculumTree.ts:154` (`toWrite: "rankine-cycle"`,
Thermodynamics > Pure substances and cycles) and in
`docs/design/c674-edutools-home-tree.md:149`; its engine prerequisite is
BACKLOG C675 (turbine `P_out`, case `rankine05_condensing_cycle`), built in
parallel.  This document supersedes section 6.3 of
`docs/design/c674-thermodynamics-family.md` where they differ.

Every number below was measured on 2026-12-14 with the primary checkout's
`choupoSolve` (it reports commit `b9f87440c3`), `CHOUPO_HOME` on this
worktree, on scratch copies of `tutorials/steady/power/rankine02_water`.
The turbine there is still specified by `W_shaft`, so the condenser pressure
of each run is a RESULT (0.0997 bar, not 0.1): the builder re-measures every
number on `rankine05_condensing_cycle` and the page never types one.

## 1. Decisions

1. **One chapter, one witness, live.**  Every figure and table reads ONE run
   of `steady/power/rankine05_condensing_cycle` through `useMethodRun`
   (`gui/src/case/methodRun.ts:251`) with scalar overrides of its
   `system/flowsheetDict`.  Five knobs, each a dictionary key of that case.
   A second, properties run (`choupoProps`, `steamTables`) supplies the
   saturation dome and the boiler isobar.  No recorded tables.
2. **The reader starts from the plant, not from the diagram.**  Order: the
   four devices and what crosses each boundary; the four energy balances and
   their sum; THEN why heat must be rejected; THEN the T-s diagram, as the
   picture of what was just counted.  A reader who has never seen a power
   station does not begin with entropy.
3. **Per kilogram of steam, and the plant in kW beside it.**  The case
   circulates 0.018015 kg/s (1 mol/s), a flow fixed by the tear seed
   `0/condensate` and by nothing else (a closed loop has no feed).  The page
   shows the engine's kW and the specific values kJ/kg = kW / `F_mass`
   (declared page arithmetic), and says once that every kW scales with the
   circulating flow.  Flow is not a knob.
4. **Carnot twice, and both are page arithmetic on engine temperatures.**
   (a) between the hottest and coldest temperatures of the working fluid,
   `1 - T_cond / T_steam`; (b) with the mean temperature of heat addition
   `T_m = Q_boiler / (S_out - S_in)` of the boiler's ledger row.  (b) is the
   one that explains superheat, pressure, reheat and regeneration, and it is
   checkable: with both efficiencies set to 1 the cycle's efficiency must
   equal `1 - T_cond / T_m` (measured: 39.46 % against 39.45 %, the
   difference being the 0.0984 against 0.0997 bar of two `W_shaft` runs).
5. **Entropy of a stream comes from the second-law ledger**, as in the
   chapter `thermodynamic-system`: the result's `streams` carry `H` and no
   `S`, so `s = S_W_per_K / F_mass` from
   `reports/balances/entropyBalance_byUnit.csv`
   (`gui/src/ui/methods/thermodynamicSystemFacts.ts:91`, `ledgerRow`; reuse
   `deviceFacts`, do not copy it).
6. **No 3D view.**  The glass kit (`gui/src/ui/glassLab/`, consumers
   `glassColumn3d`, `glassBed3d`) shows a PROFILE inside a vessel, fed by an
   engine array (per stage, per bed slice).  The turbine is one inlet state
   and one outlet state: `Turbine.cpp` has no stage, no blade row and no
   geometry (`:153-160` builds the one produced stream), the boiler and the
   condenser are a duty.  A 3D plant would be a drawing with invented
   dimensions, teaching nothing the schematic and the T-s diagram do not,
   and it would break "every number from the engine".  The schematic is 2D
   SVG with the engine's state on each line.  A 3D turbine becomes worth
   building the day a stage-by-stage expansion exists (moisture per stage);
   that is not requested here.
7. **Reheat and regeneration are NAMED, with what the engine does today,
   and are not interactive in this chapter** (section 7).  Reheat runs by
   composing existing units (measured); a well-posed regenerative cycle needs
   C675's `P_out` plus a bleed solve.  Each is a later case and a later
   section, not a card with typed numbers.
8. **Other heat sources are a section of text with ONE live move each where
   the engine can make it** (the knobs set to the source's steam conditions),
   and a plain statement where it cannot (ORC, wet-steam nuclear turbine).
9. **Handbook form** (`LessonDoc.form: "handbook"`, `blocks`,
   `lessonDocument.tsx:83-105`), impersonal text, `lessonPredict.tsx` for
   the predictions, problems with the solution in a separate, closed block
   (the pattern of `SYSTEM_PROBLEM` in `thermodynamicSystemLesson.ts`).

## 2. What the engine does today (file:line)

| fact | where |
|---|---|
| `pump`, `boiler`, `condenser`, `turbine`, `electricLoad`, `mixer`, `splitter` registered; boiler and condenser are aliases of `phaseChanger` | `src/unitOperations/UnitOperation.cpp:195-197, 205, 206, 210, 211, 213` |
| turbine reads ONLY `W_shaft` and `eta`; `P_out` is a result | `src/unitOperations/rotating/Turbine.cpp:81-82`, `:111` |
| `0 < eta <= 1`, `W_shaft < 0` | `Turbine.cpp:83-91` |
| turbine inlet must be a vapour (a wet or liquid inlet is refused by name) | `Turbine.cpp:73-78`, `:246-258` |
| a condensing discharge is published two-phase with its vapour fraction | `Turbine.cpp:161-178` |
| exhaust moisture above `maxExhaustMoisture` (default 0.12) is an ADVISORY; no number changes | `Turbine.cpp:179-210` |
| turbine KPIs: `W_shaft_kW`, `P_out`, `T_out`, `T_out_isen`, `eta_isen`, `dS_gen` | `Turbine.cpp:214-238` |
| the compressor already takes "eta plus exactly one of `W_shaft` and `P_out`" (the form C675 copies) | `src/unitOperations/rotating/Compressor.cpp:87-105` |
| pump: `P_out` or `dP`, `eta`; KPIs `W_shaft_kW`, `W_hydraulic`, `head_m`, `dT`, `v_molar_liq`; a non-liquid feed is refused | `src/unitOperations/rotating/Pump.cpp:113`, `:282-283`, `:699-711` |
| phase changer specs: `Q`, `outletState`, `outletQuality`, `superheat`, `subcool`, `outletT`; pressure held from the inlet unless `P` is given | `src/unitOperations/heatTransfer/PhaseChanger.cpp:249-250`, `:281-286`, `:421`, `:437`, `:462-464` |
| phase changer KPIs: `Q_kW`, `Q_latent_kW`, `Q_sensible_kW`, `Tsat`, `vf_in`, `vf_out` | `PhaseChanger.cpp:830-840` |
| generator: `electricLoad` with `eta`, KPIs `W_electric_kW`, `eta_generator` | `src/unitOperations/rotating/ElectricLoad.cpp:54-91`; used in `tutorials/steady/power/combined02_brayton_rankine_shaft/system/flowsheetDict:185-191` |
| water on IAPWS-IF97 by `pureFluids { water { method IF97; } }` | `tutorials/steady/power/rankine02_water/constant/thermoPhysPropDict:44-47` |
| saturation table (`T,psat,v_f,v_g,h_f,h_g,s_f,s_g,h_fg`) and isobar (`T,region,v,h,s,cp`) as CSV, SI | `src/propertyOps/SteamTables.cpp:223`, `:300`; modes in `SteamTables.H` (head comment) |
| IF97 verification tables pinned at 1e-8 | `tutorials/props/steam/steam01_if97_verification` |
| entropy ledger: heat priced at the unit's stream temperature (hottest received, coldest rejected); exergy at T0 = 298.15 K | `reports/balances/entropyBalance.meta` (`heatTemperature`), `exergyBalance.meta` (`T0_K`), written by `src/reporting/SecondLawLedger.cpp` |

### 2.1 Measured: the condensing cycle (scratch, `W_shaft -19.44 kW`)

80 bar, 773.15 K, turbine eta 0.85, pump eta 0.80; exit 0, recycle converged
in 2 passes, 1.4 s wall on the laptop (native).

| state | stream | T / K | P / bar | vf | H / kW | h / kJ/kg (page) | s / kJ/(kg K) (page, from ledger) |
|---|---|---|---|---|---|---|---|
| 1 | `condensate` | 318.904 | 0.0997 | 0 | 3.4515 | 191.59 | 0.6485 |
| 2 | `feedwater` | 319.657 | 80 | 0 | 3.6332 | 201.68 | 0.6549 |
| 3 | `superheatedSteam` | 773.150 | 80 | 1 | 61.2397 | 3399.37 | 6.7264 |
| 4 | `wetExhaust` | 318.904 | 0.0997 | 0.8898 | 41.7997 | 2320.27 | 7.3235 |

| quantity | engine | field |
|---|---|---|
| pump work | 0.1818 kW | `kpis.feedPump.W_shaft_kW` |
| boiler duty | 57.6065 kW (latent 25.9692, sensible 31.6373) | `kpis.boiler.Q_kW`, `Q_latent_kW`, `Q_sensible_kW` |
| turbine work | -19.440 kW | `kpis.steamTurbine.W_shaft_kW` |
| condenser duty | -38.3482 kW, all latent | `kpis.condenser.Q_kW` |
| net heat = -net work | 19.2582 kW; residual 0.000000 kW | `globalEnergyBoundary.Q_heat_kW`, `W_shaft_kW`, `residual_kW` |
| saturation temperatures | 568.159 K (boiler), 318.904 K (condenser) | `kpis.boiler.Tsat`, `kpis.condenser.Tsat` |
| entropy generated | pump 0.115, boiler 34.87, turbine 10.76, condenser 0.000, plant 45.74 W/K; 4 hold | `entropyBalance_byUnit.csv` `S_gen_W_per_K` |
| exergy destroyed | pump 0.034, boiler 10.40, turbine 3.21, condenser 0.000 kW; plant efficiency 0.5854 | `exergyBalance_byUnit.csv` |
| cooling water | 0.9174 kg/s for the 38.35 kW | `utilityAllocation[condenser].kg_s` |

Page arithmetic on those: thermal efficiency (19.440 - 0.1818) / 57.6065 =
33.43 %; back-work ratio 0.1818 / 19.440 = 0.94 %; Carnot (a) 1 - 318.904 /
773.15 = 58.75 %; T_m = 57606.46 / (121.1757 - 11.7976) = 526.67 K, Carnot
(b) 39.45 %; cooling water per kg of steam 0.9174 / 0.018015 = 50.9.

### 2.2 Measured: the knobs' reach (scratch, `W_shaft` chosen by hand)

| run | boiler | steam | eta t / p | P_cond result | vf exhaust | efficiency (page) | outcome |
|---|---|---|---|---|---|---|---|
| base | 80 bar | 773.15 K | 0.85 / 0.80 | 0.0997 bar | 0.8898 | 33.4 % | exit 0 |
| both ideal | 80 bar | 773.15 K | 1 / 1 | 0.0984 bar | 0.8098 | 39.5 % | exit 0 |
| low pressure | 10 bar | 523.15 K | 0.85 / 0.80 | 0.128 bar | 0.8908 | 22.3 % | exit 0 |
| high pressure | 160 bar | 823.15 K | 0.85 / 0.80 | 0.0642 bar | 0.8548 | 36.8 % | exit 0 |
| near critical | 200 bar | 873.15 K | 0.85 / 0.80 | 0.0448 bar | 0.8557 | 38.6 % | exit 0 |
| supercritical | 250 bar | 873.15 K | | | | | REFUSED, exit 2: "IF97 region 4: Tsat(p) called at p = 25 MPa -- the backward saturation equation is valid for 611.213 Pa <= p <= 22.064 MPa only" |
| no superheat | 80 bar | saturated vapour (`outletState saturatedVapour`) | 0.85 / 0.80 | 0.244 bar | 0.7531 | 28.7 % | exit 0; the turbine accepts saturated vapour |

The rows are not a sensitivity study (the condenser pressure moves with the
hand-chosen work); they prove the engine answers across the domains of
section 5.  The clean one-variable-at-a-time numbers exist only after C675.

### 2.3 Measured: reheat and regeneration by composition

* **Reheat RUNS.**  `rankine02` topology with `hpTurbine` (-9.0 kW, lands at
  8.586 bar, 501.0 K, dry), a second `boiler` as reheater to 773.15 K (duty
  10.4622 kW) and `lpTurbine` (-15.3 kW, lands at 0.0981 bar): exit 0,
  residual 1.8e-10 kW, exhaust vf 1 (343.64 K, superheated: no moisture at
  all), efficiency (9.0 + 15.3 - 0.1817) / (57.6304 + 10.4622) = 35.4 %
  against 33.4 %.  Six ledger rows hold.  Two extra `0/` seeds were needed.
* **Regeneration runs mechanically and is not yet a case.**  Open feedwater
  heater as a `mixer` of bleed steam and pumped condensate, a `splitter`
  after the HP turbine, two pumps, two tears (`condensate`, `extraction`):
  exit 0 and energy residual -5.6e-12 kW once the bleed fraction left the
  mixer outlet liquid (at 0.18 the feed pump refused a feed of vapour
  fraction 0.044 by name, which is the right refusal).  NOT usable as it
  stands: the bleed pressure is a result of `W_shaft`, the mixer silently
  takes the lower inlet pressure (12.35 bar steam into 8.59 bar water), the
  bleed fraction that gives saturated liquid has to be found by hand, and the
  circulating flow drifted to the sum of the two seeds (1.15 mol/s): a closed
  loop with two tears has its inventory fixed by nothing.  No efficiency is
  quoted from it.
* **The turbine has no extraction port** (one produced stream,
  `Turbine.cpp:153-160`, `:211`): a bleed is two turbines and a splitter.

## 3. The chapter, section by section

Title "Electricity from heat: the steam cycle"; id `rankine-cycle`; shelf
and discipline Thermodynamics; `origins: ["engine", "page", "assumption"]`.
Opening paragraph (the `question` of the handbook form) with ONE number: of
every 100 kJ of heat given to the water, the engine's base run turns
`eta` (33.4 on the scratch run) into shaft work and gives the rest to the
cooling water.  The number is `efficiency(run)`, the same function every
other place uses.

**3.1 The plant in four devices.**  Figure F1.  A heat source (a flame, a
reactor, a solar field: outside the boundary) heats water in the BOILER
until it is steam at high pressure; the steam pushes the blades of the
TURBINE, whose shaft turns the GENERATOR; the exhausted steam is turned back
into liquid in the CONDENSER by cooling water from a river or a cooling
tower; the PUMP returns the liquid to the boiler pressure.  One paragraph on
why a liquid is pumped and not a vapour compressed: the pump's work is
`v dP` on a liquid volume (`Pump.cpp:70-72`), 0.94 % of the turbine's work in
the base run; the chapter points to `compression` for the gas case.  The
generator is named with what the engine has for it (`electricLoad`, an
efficiency on the shaft work) and no number unless the case carries one
(section 6, E4).

**3.2 The energy balance of each device.**  One table, four rows, each row
the steady balance `Q + W + H_in - H_out = 0` with the engine's four terms
and its residual (`deviceFacts(...).energyResidual`, page arithmetic on
engine flows).  Signs as in `thermodynamic-system`: positive into the
system.  The reader sees that the boiler row has no work, the turbine row no
heat, and that the pump and the turbine are adiabatic by the model.

**3.3 The balance of the cycle.**  The four rows summed: the stream terms
cancel (each outlet is the next inlet), so `Q_boiler + Q_condenser +
W_turbine + W_pump = 0`.  Shown with the four KPIs and beside it the
engine's own boundary line (`globalEnergyBoundary.Q_heat_kW`, `W_shaft_kW`,
`residual_kW`).  Definition of the thermal efficiency; figure F2 (a bar of
the boiler heat split into net work and rejected heat).  First prediction
(P-A, section 5.2).

**3.4 Why heat must be rejected.**  The question the first law leaves open:
why not condense nothing and keep the 38 kW?  The entropy balance of the
closed cycle in steady state: the working fluid returns to state 1, so all
entropy received with the heat, plus all entropy generated, must leave, and
the only exit for entropy is heat at the cold end.  Written with the
engine's ledger: entropy in with the boiler heat, generated in each device,
out with the condenser heat (`sum_Q_over_T_W_per_K` and `S_gen_W_per_K` per
row; the PLANT row closes them).  Then the limit: with no generation and
heat taken at one temperature `T_h` and rejected at `T_c`, `eta = 1 - T_c /
T_h` (Carnot), and no cycle between those two temperatures does better.
Comparison table: Carnot (a), Carnot (b) with `T_m`, the engine's cycle.
The convention is stated where the number is shown (decision 5 of the C674
review): the ledger prices the boiler heat at the steam temperature and the
condenser heat at the condensate temperature; a furnace at 1500 K and a
river at 288 K are OUTSIDE the engine's boundary, and two page inputs
(`T_source`, `T_cooling`, marked "assumption") show how much larger the loss
is when the boundary is drawn there (page arithmetic `Q/T`, the function
already used for example C of `thermodynamic-system`).

**3.5 The cycle on the T-s diagram.**  Figure F3, the centre of the chapter.
The dome and the boiler isobar from the properties run; the four state
points from the cycle run; the isentropic exhaust 4s beside the real 4.
Read on it: the area under 2-3 is the heat received per kg, under 4-1 the
heat rejected, between them the work, to the extent the processes are
reversible (stated: the area reading is exact for the two isobars and not
for the irreversible expansion); `T_m` drawn as a horizontal line, which is
why the long liquid-heating leg costs efficiency.

**3.6 The same cycle on the h-s diagram.**  Figure F4 (Mollier).  Vertical
distances are the works and heats per kg directly: the turbine's real drop
against the isentropic drop IS the efficiency `eta_t`.  Short: it exists
because turbine engineers work on it.

**3.7 Three choices of the designer** (the live part; each a knob, a
prediction first, then the run; figure F5 is F3 redrawn with the base cycle
in grey behind).
  * *Vacuum in the condenser.*  The condenser pressure is the saturation
    pressure at the temperature the cooling water allows, far below the
    atmosphere: the vacuum is made by condensation, not by a pump (air
    ejectors only remove leaks; named, not modelled).  Lower pressure, lower
    `T_c`, more work per kg, wetter exhaust, larger specific volume
    (`v_g` from the saturation table: the reason the last turbine stages are
    huge).  At 1 bar the exhaust leaves at about 100 degC: the back-pressure
    turbine of a factory that wants the steam (cross-reference to
    `utilities-heat-quality`).
  * *Superheat.*  Raises `T_m` a little and dries the exhaust a lot; limited
    by the tube metal (a stated materials limit near 600 degC for steel, an
    assumption with its source in section 8).
  * *Boiler pressure.*  Raises the boiling temperature and so `T_m`; at fixed
    steam temperature it moves state 3 to the left on T-s and the exhaust
    gets wetter.  The engine's limit is the critical pressure (refusal quoted
    from the run, section 2.2).
  * *The two efficiencies.*  The turbine's `eta` moves the cycle almost one
    for one; the pump's hardly at all (back-work ratio).  With both at 1 the
    cycle equals Carnot (b): identity I3.

**3.8 The exhaust: quality and erosion.**  The quality `x` is the stream's
`vf` (pure fluid: mole fraction of vapour equals mass fraction).  Droplets
at blade-tip speed erode the last rows; designs keep the moisture below
about 10 to 12 % (the engine's advisory threshold and its text,
`Turbine.cpp:187-203`, are shown verbatim when the run raises it).  What the
engine does NOT do is stated: the efficiency is not degraded by moisture (no
Baumann rule), the expansion is the equilibrium one.

**3.9 Reheat and regeneration (named).**  Each in one paragraph and one
static schematic, no page numbers typed.  Reheat: expand part way, reheat,
expand again: `T_m` up and the exhaust dry; "the engine runs it today by
chaining two turbines and a second boiler" with a link to the reheat case
when it exists (section 7, slice R5; the numbers of section 2.3 are the
designer's measurement, NOT page content).  Regeneration: bleed steam heats
the feedwater so the boiler no longer supplies heat at low temperature;
"not shipped as a case" with the reason (section 2.3).

**3.10 Other heat sources.**  A table of source, steam conditions, what
changes, and a button that sets the knobs where the engine can follow:

| source | what changes | in this chapter |
|---|---|---|
| fossil or biomass boiler | the base case | base knobs |
| concentrated solar | steam near 100 bar and 540 degC from a heat-transfer fluid; the cycle is the same, the source is intermittent | button: knobs to those conditions |
| nuclear (pressurised water) | saturated steam near 60 to 70 bar, about 280 degC: no superheat, very wet expansion, moisture separators and reheaters between sections | button: saturated vapour at 65 bar (the engine answers; measured at 80 bar: vf 0.753); the separators are named as not modelled |
| geothermal | flashed or low-pressure steam, 5 to 10 bar | button: 10 bar saturated |
| low-temperature heat, organic Rankine cycle | another working fluid whose saturation curve suits 100 to 300 degC and whose exhaust stays dry | text only: no engine run was made on an organic fluid for this design; it is section 7's item, not a claim |

The source conditions are "assumption" numbers with a reference each; the
builder verifies each against its source or drops the row's numbers.

**3.11 What this model leaves out** (the `limits` of the lesson): pressure
drops in boiler and condenser (`PhaseChanger.cpp:249-250`: pressure held
from the inlet); the heat source's own losses (the boiler is a bare duty);
generator and mechanical losses unless the case carries the generator;
moisture's effect on turbine efficiency; reheat, extractions and feedwater
heaters; supercritical boilers; start-up and part load.

**3.12 Problems** (solutions in a separate closed block, each solved by
engine runs the page makes with the stated knob values, plus the hand route
through steam tables in words):
 1. The cooling water warms in summer and the condenser rises from 0.05 to
    0.15 bar.  Work lost per kg of steam, and the new efficiency.
 2. A boiler delivers 60 bar steam.  Find the lowest steam temperature that
    keeps the exhaust moisture under 12 % at 0.08 bar with a 0.85 turbine.
 3. Two upgrades cost the same: the turbine from 0.85 to 0.90, or the pump
    from 0.70 to 0.90.  Which, and why is the answer obvious from one number
    of the base run?
 4. Show with the engine's ledger that the reversible cycle (both
    efficiencies 1) has the efficiency `1 - T_c / T_m`, and say where the
    remaining distance to Carnot (a) is lost.
 5. Open: the boiler pressure is raised from 80 to 160 bar at 500 degC.
    The efficiency rises and the exhaust gets wetter.  State what a designer
    does next and what the engine can and cannot compute of it today.

## 4. Figures and where each number comes from

| fig | content | numbers | origin |
|---|---|---|---|
| F1 | 2D schematic, four devices in a loop, source and cooling water outside a dashed boundary, generator on the shaft; on each line the state badge (T, P, x) | `streams[*].T`, `.P`, `.vf`; on each device its duty or work | engine: `RunResult.streams`, `kpis.<unit>.Q_kW` / `W_shaft_kW` |
| F2 | energy bar: boiler heat = net work + rejected heat (+ pump work in) | the four KPIs; efficiency | engine KPIs; page: `efficiency()` |
| F3 | T-s: dome, boiler isobar 2-3 with its plateau, expansion 3-4 and 3-4s, condenser 4-1, pump 1-2 (inset, magnified, labelled as magnified), line `T_m` | dome `T, s_f, s_g` from `saturation.csv`; isobar `T, s` from `isobar.csv`; points `T` from streams, `s` from ledger `S_in/S_out` / `F_mass`; 4s at `s3`, `kpis.steamTurbine.T_out_isen`; plateau ends at `kpis.boiler.Tsat` | engine (two runs); page: division by `F_mass`, `T_m` |
| F4 | h-s: dome `h_f(s_f)`, `h_g(s_g)`; points `h = H_kW / F_mass`; 4s at `h3 + W_shaft_kW / eta_isen / F_mass` | as F3 plus `h_f, h_g` | engine; page: the 4s enthalpy (the same arithmetic as `thermodynamicSystemFacts`, problem 1) |
| F5 | F3 with the base cycle in grey and the current cycle in ink | two runs of the same functions | engine |
| F6 | entropy account of the cycle: in with heat, generated per device, out with heat | ledger columns `sum_Q_over_T_W_per_K`, `S_gen_W_per_K`, PLANT row | engine |
| F7 | exergy destroyed per device (bar) | `exergyBalance_byUnit.csv` `Ex_destroyed_kW`, `T0_K` from the meta | engine |
| T1 | state table (section 2.1's first table) | as F3/F4 | engine + page |
| T2 | Carnot (a), Carnot (b), engine cycle; optional row with the assumed source and sink | stream T, ledger S, KPIs; `T_source`, `T_cooling` | page on engine; assumption |
| T3 | cooling water flow per kg of steam | `utilityAllocation[condenser].kg_s`, `F_mass` | engine; page ratio |

One number, one value: `rankineCycleFacts.ts` exports ONE function per
repeated quantity (`efficiency`, `quality`, `carnotExtreme`, `carnotMean`,
`specific(stream)`) and every figure, table, sentence and problem solution
calls it; a test asserts that the opening number, F2's label and T2's row
are the same reference.  The plateau of the isobar inside the dome: the
builder first checks whether `isobar.csv` carries both saturation rows at
`Tsat`; if not, the two ends are read from a `saturation` op run at
`from = to = Tsat` (engine), never interpolated on the page.

## 5. Interaction

### 5.1 Knobs (each is one key of `rankine05`'s `system/flowsheetDict`)

| knob | dict key | default | domain | why these bounds |
|---|---|---|---|---|
| boiler pressure | `feedPump.operation.P_out` (bar) | 80 | 10 to 200 | measured to answer at 10, 80, 160, 200; refused at 250 (IF97 saturation ends at 220.64 bar) |
| steam temperature | `boiler.operation.outletT` (K, shown in degC) | 773.15 | `Tsat(P_boiler) + 10 K` to 893.15 (620 degC) | lower bound from the LAST run's `kpis.boiler.Tsat` (engine); below it the boiler delivers liquid and the turbine refuses; upper bound a materials assumption, measured to answer at 873.15 |
| condenser pressure | `steamTurbine.operation.P_out` (bar) | 0.1 | 0.03 to 1.0, logarithmic | results reached 0.045 to 0.43 bar on scratch runs; 0.03 and 1.0 bar are NOT yet measured (R1 runs both ends and narrows the domain if the engine refuses); 1 bar is the back-pressure case |
| turbine efficiency | `steamTurbine.operation.eta` | 0.85 | 0.60 to 1.00 | `Turbine.cpp:83` |
| pump efficiency | `feedPump.operation.eta` | 0.80 | 0.50 to 1.00 | measured at 0.80 and 1.00 |

`ScalarOverride` with `unit` checked and `occurrence` to tell the two `eta`
and the two `P_out` apart (`methodRun.ts:70-86`); the builder writes the
occurrence numbers from the shipped `rankine05` and a test fails if the case
reorders its units.  Sliders commit on release; one run per change, the
existing debounce; while a run is in flight the figures keep the last state
greyed.  A refused run (steam temperature under saturation after a pressure
change, for instance) shows the engine's own sentence (`MethodRunState.err`
and `log`), and the page does not pre-empt it with a rule of its own beyond
the slider bounds above.

The properties run depends on the cycle run for one value only (the boiler
pressure of the isobar, the knob itself) and re-runs when that knob moves;
the dome is run once.

### 5.2 Predict first (`lessonPredict.tsx`)

* P-A (before 3.3 shows the efficiency): of 100 kJ of heat to the boiler,
  how much becomes work: about 90, 60, 33 or 10?
* P-B (before the vacuum knob): the condenser pressure is lowered.  The
  efficiency rises / falls; the exhaust gets drier / wetter.
* P-C (before the pressure knob): the boiler pressure is doubled at the same
  steam temperature.  Exhaust drier or wetter?
* P-D (before the efficiencies): which hurts more, a pump at 0.60 or a
  turbine at 0.80?
* P-E (after 3.4): with ideal turbine and pump, does the cycle reach the
  Carnot efficiency between 500 degC and 46 degC?  (No: Carnot (b).)

Each answer is checked against the run the page then makes, not against a
typed key.

## 6. What the chapter expects from the engine (C675 and beside it)

* **E1 (C675, required).**  `turbine`: `eta` plus EXACTLY ONE of `W_shaft`
  and `P_out`, both together refused by name, the compressor's contract
  (`Compressor.cpp:87-105`).  With `P_out`: the isentropic state by (P, S),
  the real one by (P, H); `W_shaft_kW` becomes the result and every KPI of
  `Turbine.cpp:214-238` keeps its name and sign.  The condensing branch
  (`disc.pureFluidState`, `:118`, `:165-174`) must hold for a discharge
  inside the dome, which is the whole point.
* **E2 (C675, required).**  `tutorials/steady/power/rankine05_condensing_cycle`
  with the unit names `feedPump`, `boiler`, `steamTurbine`, `condenser` and
  the stream names `condensate`, `feedwater`, `superheatedSteam`,
  `wetExhaust` (those of `rankine02`; the chapter's facts address them), the
  five knob keys written as plain scalars with units, `outletT` in K, and
  the second-law ledger in `reportFiles`.  Its hand anchor against printed
  IAPWS-IF97 steam tables at one state lives in the CASE (`expected`
  `anchor` row), and the chapter shows that row; the page holds no table
  value of its own.
* **E3 (new, small, owned by the chapter's slice R1).**  A properties case
  `tutorials/props/steam/steam04_rankine_dome`: `saturation { from 0.01
  degC; to 373.9 degC; n 120; }` and one `isobar` at the boiler pressure
  from the condensate temperature to 620 degC.  The saturation scan is
  documented to run to the critical point (`SteamTables.H`, head comment);
  the builder confirms the last rows and reports what the engine does at
  the upper end.  Use the `choupo-record` skill before authoring it.
* **E4 (optional, decided NO for the first slice).**  A generator
  (`electricLoad`, `eta`) on the turbine shaft of `rankine05`, so that
  "electricity" is an engine number.  Left out to keep the case the textbook
  four devices; section 3.1 names the generator and points to
  `combined02_brayton_rankine_shaft`.  If Main prefers to ship it, the
  chapter gains one row and no new arithmetic.
* **E5 (optional, not requested).**  Stream entropy in the result's
  `streams` (today only `H`): the ledger route works and has a precedent.
* **Measure before building R2:** the WASM wall time of one `rankine05` run
  (C674 risk 6).  Native is 1.4 s including start-up; if the browser run is
  above about 3 s the sliders stay commit-on-release with a visible "run"
  state, which is already the design; no recorded fallback is planned.

## 7. What the engine does not do (named; none is built in this chapter)

| missing | proof | proposed home |
|---|---|---|
| reheat as a shipped, well-posed case | runs by composition (section 2.3) but only with `W_shaft` guesses | after C675: case `rankine06_reheat` (two `P_out` turbines, a reheater), then section 3.9 goes live (slice R5) |
| regenerative feedwater heating | section 2.3: no bleed solve, mixer takes the lower pressure silently, loop inventory set by seeds; the turbine has one outlet (`Turbine.cpp:153-160`) | new engine item: an open feedwater heater spec (outlet saturated liquid, bleed flow as the result) and a closed-loop inventory rule; then `rankine07_regenerative` |
| moisture penalty on turbine efficiency; moisture separation | advisory only, "NOT changed by this advisory" (`Turbine.cpp:199-203`) | not requested; stated in limits |
| a wet-steam turbine inlet | refused (`Turbine.cpp:246-258`) | stated under nuclear |
| supercritical steam generator | refused at 25 MPa (section 2.2) | stated in limits |
| pressure drop tied to flow in boiler and condenser | pressure held or typed (`PhaseChanger.cpp:249-250`) | stated in limits |
| the heat source side (flue gas, boiler efficiency) and the cooling tower | the boiler is a duty; cooling water is a utility allocation | cross-reference to `utilities-heat-quality`; not requested |
| organic Rankine cycle | NOT MEASURED in this design: no run on an organic fluid was made, so nothing is claimed either way | a designer's step-0 run on one fluid before any promise |

## 8. References

Reused, already verified in `gui/src/ui/methods/lessonReferences.json`:
Smith, Van Ness and Abbott (2005) (`thermodynamic-system`); Bejan (2016)
(`thermodynamic-system`, `what-is-entropy`); Wagner and Pruss (2002)
(`utilities-heat-quality`, `property-trust`); Kotas (1985) (`what-is-exergy`).

To add, each to be VERIFIED by the builder against the source before it
enters the JSON (none was opened in this design, and
`~/Choupo-Literature/INDEX.md` is to be read first): the IAPWS release
R7-97(2012) on the Industrial Formulation 1997 (the document the engine
cites, `steam01_if97_verification`); Wagner et al. (2000), the IF97 paper
in J. Eng. Gas Turbines Power; Carnot (1824), Reflexions sur la puissance
motrice du feu; Rankine (1859), A Manual of the Steam Engine and Other
Prime Movers; one primary source for the exhaust-moisture limit and one for
each row of the heat-source table.  A statement whose source cannot be
verified is cut or marked "assumption" with no number.

## 9. Validation (MinMax)

Identities, as tests on the facts of a live or recorded-in-test run:
* I1: `Q_boiler + Q_condenser + W_turbine + W_pump` is zero to the engine's
  printed digits, and equals `globalEnergyBoundary.residual_kW`'s statement.
* I2: efficiency <= Carnot (b) <= Carnot (a), on every corner of the knob
  domain (a sweep of the 2^5 corners plus the default, run in the GUI test
  tier through the native binary).
* I3: with both efficiencies 1, efficiency equals Carnot (b) to the ledger's
  tolerance, and the plant `S_gen` is the boiler's and condenser's only.
* I4: every `S_gen_W_per_K` >= -tolerance (the engine's own verdict, 4 hold).
* I5: states 1 and the plateau ends lie on the saturation line of the
  properties run; `s_4s = s_3`.
* I6: exhaust quality from `vf` equals `(h4 - h_f) / h_fg` with `h_f`,
  `h_fg` from the saturation op at `T4` (two engine routes to one number).
Anchor: ONE, in the case (E2): a steam-table state by hand; the property
surface itself is already pinned by `steam01` (IAPWS Tables 5, 15, 35, 36).
No plant data.

## 10. Slices (one general each, Sonnet, about 60 tool calls, own worktree)

Rule 3's four items are acceptance in the slice that makes the capability
visible; each slice lists which of them it owns.  All slices: `git add` per
file; `bin/integrate --plan` read before launching; reach is `--gui` plus
`--scope` on the cases named.

**R0 (Main's lane, C675, not this design's): E1 + E2.**  Acceptance as its
own brief; it owns the Theory Guide text of the turbine's `P_out` and the
Tutorials Guide and catalogue row of `rankine05`.

**R1: facts, the dome case, and the chapter's skeleton.**
Owns: `tutorials/props/steam/steam04_rankine_dome` (new);
`gui/src/ui/methods/rankineCycleFacts.ts` (new, pure functions: stream
specifics, device rows via `deviceFacts`, cycle sums, the two Carnot
numbers, dome and isobar parsing); `gui/tests/rankineCycleFacts.test.ts`.
Acceptance: I1 to I6 pass on the shipped `rankine05`; the occurrence
numbers of the five overrides tested against the case text; WASM run time
of `rankine05` measured and reported; `bin/runTests --scope
props/steam/steam04_rankine_dome` green with its closures (a properties
case: none claimed) and its golden recorded; catalogue row and Tutorials
Guide entry for `steam04` (rule 3 item 3, for the case).

**R2: the chapter up to the diagram (3.1 to 3.6).**
Owns: `rankineCycleLesson.ts`, `RankineCycleTool.tsx`, `rankineFigures.tsx`
(F1 to F4, F6, T1, T2), the `registry.ts` entry, `curriculumTree.ts:154`
(`toWrite` becomes `tool`), `lessonReferences.json` entry.
Acceptance: the page opens from Home; every number carries an origin mark;
the one-number test (opening number, F2, T2 same reference);
`check_method_tools`, `check_lesson_references`, `check_lesson_symbols`,
`check_lesson_typed_numbers`, `check_lesson_prose_citations`,
`check_edutool_form`, `methodOrigins`, `chapterOrder`, `lessonAnchors`
green; no "you" in the text.  Rule 3: (1) Theory Guide NEW
`\label{sec:rankine-cycle}` beside `ch:phase-changer`
(`docs/theoryGuide.tex:24977`): the four devices as implemented, the tear,
the efficiency and the two Carnot numbers as the page computes them, the
ledger convention, what is not modelled; (2) `theory: "sec:rankine-cycle"`
in the registry entry opens it, and `gui/src/case/modelDocs.ts` only if a
unit block gains a link; (3) EduTools Guide `sec:edu-rankine-cycle`,
`docs/tutorials-catalogue.md` "read by" on `rankine05` and `steam04`,
`docs/ai/edutools.md` regenerated, capability index; (4) PDFs rebuilt.

**R3: the live part (3.7, 3.8) and predictions.**
Owns: the knob panel, F5, F7, T3, the five predictions, the refusal display.
Acceptance: each knob's domain as section 5.1, tested at both ends through
the native binary; a refused run shows the engine's sentence; P-A to P-E
checked against the run; `--gui` green; EduTools Guide subsection updated,
PDFs rebuilt.

**R4: sources, limits, problems (3.9 to 3.12).**
Owns: the heat-source table with its buttons, the limits, the five problems
and their closed solutions, the remaining references.
Acceptance: every problem's solution numbers are produced by runs the page
makes (a test re-derives each from the facts functions); every reference
verified; the heat-source numbers each cited or removed; `--gui` green;
EduTools Guide and `docs/ai` regenerated, PDFs rebuilt; BRAIN's "EduTools
and GUI" row and "WHAT CHANGED LAST" updated in the same commit.

**R5 (later, after C675 lands): reheat goes live.**  Case
`rankine06_reheat` (designer's step 0 already in section 2.3), then section
3.9's first paragraph reads it.  Its own brief, with rule 3's four items
for the case.

Order: R0, then R1, R2, R3, R4 in sequence (R2 to R4 share
`RankineCycleTool.tsx`).  No slice of this design changes engine code.

## 11. Risks

1. **`rankine05` lands with other names or key spellings** than section 6
   assumes: R1's override test fails first, by design.
2. **The steam-temperature knob below saturation** after a pressure move:
   the slider bound follows the last run's `Tsat`; the first run after the
   move can still be refused, and the refusal is shown, not hidden.
3. **The isobar's plateau** may not be in the CSV: the fallback is named in
   section 4 and stays inside the engine.
4. **The pump leg is invisible on T-s** (0.75 K): drawn in a labelled inset,
   never exaggerated in the main axes.
5. **The entropy convention** makes the boiler's `S_gen` (34.87 W/K) the
   largest and the condenser's zero only because the boundary is the fluid's
   own temperature; the page says so where the number is shown (3.4).
6. **A second efficiency definition creeping in** (per kg, per kW, in a
   problem): one exported function, one test.
7. **References**: none of the new ones was verified here; R2 and R4 carry
   that as acceptance, not as a formality.
