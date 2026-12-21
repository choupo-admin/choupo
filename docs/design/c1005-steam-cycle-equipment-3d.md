# C1005 -- Boiler, condenser and deaerator in a 3D cut-away

Kind: DESIGN.  Status: DESIGNED, not built, not reviewed (an independent
reviewer challenges it against the code before slice 1).  Date: 2026-12-20.
Base: `claude/choupo-simulator-new-session-s494v2` at `699bdf20c2`.
Request (Vítor, 2026-12-20, BACKLOG row C1005): cross-sections in the
"augmented glass" style of the DEAERATOR, the CONDENSERS and the BOILER, so
that a student sees what happens inside the equipment of the steam cycle.
Sibling: `docs/design/c1004-turbine-compressor-stages-3d.md` (turbine and
compressor stage by stage; under review, not edited here).  This design
reuses its scene kit, its banner rule and its chapter conventions.

Every engine fact below carries its `file:line`; every number marked MEASURED
was produced on 2026-12-20 by the primary checkout's `choupoSolve` on scratch
cases (section 9 lists them).  Nothing here is a golden.

## 1. Decision in one paragraph

ONE new chapter, `steam-cycle-equipment` ("Inside the boiler, the condenser
and the deaerator"), with THREE glass scenes that follow the water round the
cycle: deaerator -> boiler -> (turbine: C1004) -> condenser -> back.  The
engine has no unit called boiler, surface condenser or deaerator, and the
chapter does not ask for one: each machine is a small FLOWSHEET of units the
engine already solves, and the picture is drawn from that flowsheet's rows.
MEASURED today: (a) the boiler as economiser, evaporator and superheater
(three `phaseChanger` units) with the flue gas cooled by three `heater` units
on heat wires, duties and gas temperatures as results; (b) the condenser as a
`phaseChanger` on film condensation (U, the three resistances, the wall
temperature) and, with air in the steam, as a condenser plus a hotwell flash
that gives the VENT as a named stream with its composition; (c) the deaerator
as a mixer and an adiabatic flash on the catalogue Henry pairs of O2, N2 and
CO2 in water, residual oxygen and vent as results.  The design found TWO
engine defects that exit 0 (E1, E2) and six gaps (E3-E8).  What the engine
does not solve (circulation in the drum, the pressure a condenser settles at,
the effect of air on the film coefficient, trays in the deaerator) is named
as a limit and drawn as a schematic that says so.

## 2. What the engine gives today (measured claims)

### 2.1 Units that exist

* `phaseChanger`, aliases `boiler` and `condenser`
  (`src/unitOperations/UnitOperation.cpp`, the `reg(...)` lines;
  `src/unitOperations/heatTransfer/PhaseChanger.H:29`): one stream in, one
  out, P held, EXACTLY ONE outlet coordinate among `Q`, `outletState`,
  `outletQuality`, `superheat`, `subcool`, `outletT`
  (`PhaseChanger.H:44-56`, `PhaseChanger.cpp:285-293`); the duty is the
  result and is split into `Q_latent_kW` and `Q_sensible_kW`
  (`PhaseChanger.cpp:832-833`).
* `model geometry;` of the same unit: film condensation (Nusselt) on a tube
  bank against a coolant declared by `T_in` and `h`
  (`PhaseChanger.cpp:937-942`; the coolant temperature is ONE value,
  `T_utility_in`, `PhaseChanger.cpp:1360`); a boiling branch on Rohsenow with
  the Zuber critical flux as a ceiling (`PhaseChanger.H:120-128`).  An area
  that would condense more than the feed carries is refused by name
  (`PhaseChanger.cpp:905`).
* `heatExchanger` (two streams, effectiveness-NTU): the duty is the SENSIBLE
  model's even when a side changes phase (`HeatExchanger.H:75-92`, assumption
  1; the run says "U.A.LMTD is NOT a check here", `HeatExchanger.cpp:1432-1436`).
  It does publish a segment-wise temperature profile and `dT_min_segments`
  on the package's enthalpy (`HeatExchanger.cpp:1247-1266`, `:1406-1410`).
  So it is NOT a rated evaporator or condenser today.
* Heat wires: a unit publishes a duty (`energyOutputs`) and a `heater`
  receives it as its `Q` (`energyInputs`; shipped witness
  `tutorials/steady/heat/heatlink01_condenser_to_heater`).
* `mixer`, `adiabaticFlash`, `isothermalFlash`, `splitter`
  (`UnitOperation.cpp`, same list).  `stripper` is a Kremser cascade that
  holds the solvent in the liquid and REFUSES steam as the stripping gas by
  name (MEASURED: "has no rule for solvent that arrives as VAPOUR (steam
  stripping ...)", `src/unitOperations/separation/KremserAcceptance.cpp:226`).
  `distillationColumn` always carries a condenser and a reboiler
  (`refluxRatio` and `distillateRate`, e.g.
  `tutorials/steady/distillation/stripper01_sour_water`).
* Henry pairs in the catalogue: `data/standards/parameters/Henry/O2-water.dat`
  (H_ref 4.40e9 Pa at 298.15 K, dH -14 240 J/mol, van't Hoff, `Trange
  (273 373)`, Sander 2015), `N2-water.dat` (8.6509e9 Pa, -11 868 J/mol),
  `CO2-water.dat` (1.64e8 Pa, -19 400 J/mol), `Ar-water.dat`; formulation
  `diluteSolution` (shipped witness
  `tutorials/steady/absorption/absorption01_CO2_water`).
* Natural circulation exists ONLY as the sizing sheet of a column's vertical
  thermosiphon reboiler (Fair's loop,
  `src/postProcessing/sizing/ShellTubeHX.cpp:867`, `:1625`; Theory Guide
  `sec:thermosiphon-reboiler`): case
  `tutorials/steady/distillation/column32b_thermosiphon_reboiler` pins
  `values.circulationRate 22.257 kg/s` and `values.exitVapourFraction 0.0809`
  (golden rows keyed `column25/reboiler`: `circulationRate 22.2571`,
  `exitVapourFraction 0.08093`, `expected:140`, `:153`).
* Shipped cases that already carry a "boiler": `rankine01`-`rankine05`,
  `combined01/02`, `heatPump02` under `tutorials/steady/power/`.  In
  `rankine05_condensing_cycle` the boiler is ONE `phaseChanger` on
  `outletT 773.15 K` and the condenser ONE on `outletState saturatedLiquid`:
  two duties, nothing inside.  `combined01_brayton_rankine` calls a
  `heatExchanger` of 50 m2 "HRSG" but its steam side is gas-only (its own
  header says so).  The `steamGenerationHP.dat` utility records (five cases
  under `tutorials/plant/` and `optim11`) are a latent heat per kg and a
  price; their header says the economiser, the blowdown and the losses are
  NOT counted.  No case under `tutorials/` and no file under `src/` names a
  deaerator (grep, 2026-12-20); it appears in
  `gui/src/ui/methods/utilitiesHeatLesson.ts:358`, `:404`, `:547` as text.

### 2.2 The boiler as three sections against a flue gas (MEASURED)

Scratch `boil4` (section 9): water 1 mol/s on IF97 at 80 bar, feedwater
378.15 K; economiser `subcool 5 K`, evaporator `outletState saturatedVapour`,
superheater `outletT 773.15 K`; a DRY flue gas (N2 0.87, CO2 0.10, O2 0.03)
at 1500 K and 1 atm through three `heater` units in the order superheater,
evaporator, economiser, each on the heat wire of its water section.  Exit 0;
mass, elements and energy HOLD at 1.5 mol/s of gas.

| gas / mol/s | Q superheater / kW | Q evaporator / kW (latent + sensible) | Q economiser / kW | gas T / K: in, after SH, after evap, stack | water / K: in, eco out, drum, steam |
|---|---|---|---|---|---|
| 1.50 | 11.543 | 26.468 (25.969 + 0.499) | 15.193 | 1500, 1282.24, 776.73, 461.07 | 378.15, 563.16, 568.16, 773.15 |
| 1.30 | 11.543 | 26.468 | 15.193 | 1500, 1249.09, 658.13, **281.30** | same |
| 1.25 | 11.543 | 26.468 | 15.193 | 1500, 1239.15, 621.85, **226.41** | same |

What the chapter reads: the T-Q diagram (water line with its flat evaporator,
gas line above it), the pinch at the point where the water starts to boil
(gas 776.73 K against the drum's 568.16 K: 208.6 K at 1.5 mol/s; 90.0 K at
1.3 mol/s; a difference of two engine numbers, `page`), the stack
temperature, the share of each section in the total (superheater 21.7 %, evaporator 49.7 %,
economiser 28.6 % of 53.204 kW, `page`; one order everywhere: superheater,
evaporator, economiser), and the economiser approach (5 K, the case's input).

### 2.3 The condenser (MEASURED)

(a) Film condensation, pure steam.  A scratch copy of
`tutorials/steady/heat/condenser01_film_nusselt` (IF97, 100 kmol/h, 24
horizontal tubes 25 mm x 2 m, coolant film 8000 W/m2/K) moved to 0.1 bar:

| coolant T / K | Q / kW | U / W/m2/K | h film / W/m2/K | wall T / K | vf out |
|---|---|---|---|---|---|
| 293.15 | 338.29 | 3477.1 | 10 504 | 310.41 | 0.7263 |
| 303.15 | 217.89 | 3656.2 | 12 329 | 314.27 | 0.8269 |

Tsat 318.96 K; the KPIs are `R_film`, `R_wall`, `R_coolant`, `U_overall`,
`dT_film`, `T_wall`, `Re_film`, `Q_UAdT_kW`, `Q_capacity_kW`, `vf_out`,
`controllingResistanceCode` (golden of `condenser01`).  With 200 tubes the
run is REFUSED: "the geometry demands 18157.1 kW but the feed can give at
most 1207.67 kW ... The area that already exhausts it is 20.8955 m2".

(b) Air in the steam.  Scratch `cond1`: 1 mol/s at 0.1 bar on the dilute
package (O2, N2, CO2 on Henry in water; vapour ideal gas), a `condenser` on
`outletT` followed by an `isothermalFlash` at the same T and P whose outlets
are `hotwell` and `airVent`.  Exit 0; mass, elements, energy HOLD.

| air in steam (mole) | outlet T / K | vapour fraction left | Q / kW |
|---|---|---|---|
| 0 | 318 | 0 | 44.153 |
| 0.001 | 318 / 310 / 303 | 0.0209 / 0.00265 / 0.00173 | 43.238 / 44.640 / 45.208 |
| 0.01 | 318 / 315 / 310 / 303 | 0.2090 / 0.0539 / 0.0265 / 0.0173 | 35.008 / 42.013 / 43.586 / 44.517 |

With 1 % of air (flows in kmol/h for 3.6 kmol/h of exhaust):

| T / K | vent: air | vent: steam | steam per mole of air (`page`; moves fast with the kelvin below saturation: state T beside it) | hotwell O2 (a FLOW, kmol/h; the chapter shows one unit of dissolved oxygen, ug/kg) |
|---|---|---|---|---|
| 318 | 0.0360 | 0.7165 | 19.9 | 4.54e-8 |
| 310 | 0.0360 | 0.0595 | 1.65 | 5.06e-7 |
| 303 | 0.0360 | 0.0262 | 0.73 | 8.92e-7 |

So the engine already says three things a student should see: air leaves
only with steam; cooling the air zone below the steam temperature cuts the
steam lost with the vent by a factor of 27; and the colder condensate
dissolves more oxygen (the hotwell's O2 rises twentyfold from 318 to 303 K),
which is the deaerator's job afterwards.  The partial pressure of air in the
vent is its mole fraction times the pressure (0.579 x 10 kPa at 303 K), a
quotient of rows of ONE stream (`page`); request E6 makes it a KPI.

(c) What it does not give.  `model geometry;` with air in the feed is
REFUSED ("liquid density of the constituent set {N2, O2, water}: no method
applies"), so no film coefficient with a non-condensable.  The condenser
pressure is an INPUT everywhere: the coolant of the geometry mode has one
temperature and no flow, so no cooling-water rise and no pressure that
follows the water.  No file under `src/` names an ejector (C777, C673).

(d) Process condensers.  Total against partial is shipped:
`tutorials/steady/heat/phasechange01_partial_condenser` (`outletQuality 0.4`,
`Q_latent_kW -556.38`, `Q_sensible_kW -74.02` in its golden).  A column's
condenser in zones is a sizing block (`sec:condenser-zones`).  Both are
linked, not rebuilt.

### 2.4 The deaerator (MEASURED)

Scratch `dea1`: feedwater 1000 kmol/h at 333.15 K and 1.2 bar carrying O2
4.8e-6, N2 8.7e-6 and CO2 2.4e-7 (mole fractions; the O2 value is the
record's own air-saturation figure at 298 K), steam at 420 K into a `mixer`,
then an `adiabaticFlash` at 1.2 bar with outlets `deaerated` and `vent`.
Exit 0; mass and elements HOLD (energy NOT_JUDGED: no unit declares a duty).

| steam / kmol/h | T / K | vent / kmol/h | O2 in vent (mole) | residual O2 / ug/kg | residual CO2 / ug/kg |
|---|---|---|---|---|---|
| 78 | 377.09 | 0.468 | 0.0101 | 146.4 | 134.1 |
| 80 | 377.66 | 1.427 | 0.00334 | 48.3 | 52.3 |
| 82 | 377.81 | 3.195 | 0.00150 | 21.6 | 24.6 |
| 85 | 377.87 | 6.183 | 0.00078 | 11.2 | 13.0 |
| 90 | 377.90 | 11.301 | 0.00042 | 6.1 | 7.2 |
| 100 | 377.92 | 21.619 | 0.00022 | 3.2 | 3.8 |

(ug/kg from the stream's component flows and the records' molar masses:
`page`.)  The inlet is 8.5 mg/kg of O2, so one equilibrium stage with a vent
of 0.6 % of the feed removes 99.9 %.  The order of magnitude (a few ug/kg)
is the order a deaerator is sold on; the engine's number is NOT held to any
measurement, for three stated reasons:

1. The flash runs at 377.9 K and the O2 record's window ends at 373 K; the
   law is van't Hoff with a constant heat of solution, which rises without
   limit, while the measured Henry constant of oxygen in water passes through
   a maximum near the normal boiling point (to be read: Fernandez-Prini,
   Alvarez & Harvey 2003, J. Phys. Chem. Ref. Data 32, 903).  No line of the
   scratch log announces the extrapolation.  The residual is therefore
   probably optimistic (request E7).
2. One equilibrium stage is neither a spray nor a tray section: a real unit
   is limited by mass transfer into falling water.
3. CO2 here is a molecular Henry solute; in real feedwater most of it is
   bicarbonate, which a deaerator does not strip (the reactive package of
   C631 is the tool, not used here).

Also measured: the same feedwater offered to the `stripper` is refused first
because it "is not a liquid (vapour fraction 6.02069e-06 at T = 333.15 K, P =
1.2 bar)": water saturated with air at 298 K and heated to 333 K is already
supersaturated.  That sentence is an exhibit of the chapter (why heating
alone starts the degassing).  A two-stage counter-current chain (heater
section over stripping section, the vapour of the second fed to the first
through a tear) does NOT run: the mixer's enthalpy flash stops on a
near-pure-water plateau (`src/unitOperations/mixer/Mixer.cpp:565`; residual
2.28e-6 against 1e-6 after 135 iterations) and `adiabaticFlash` takes one
feed only (request E5).

## 3. Requests to the engine session (Main)

Defects first.  Each has its scratch witness (section 9) and the goldens it
is expected to move; the builder of slice 1 does not wait for any of them.

**E1 (DEFECT, exit 0).**  A `phaseChanger` fed with the SATURATED LIQUID
made by an upstream `phaseChanger` (`outletState saturatedLiquid`) and asked
for `outletState saturatedVapour` reports `Q = 0`, `Q_latent_kW +25.969`,
`Q_sensible_kW -25.969`, `vf_in 0`, `vf_out 1` (pure water, IF97, 80 bar).
The STREAMS are right (H 23.727 -> 49.696 kW) and the first-law alarm fires
(`energy VIOLATES: 1 unit(s) outside the band: evaporator`), but the exit
code is 0 and the heat wire carries 0 W to the gas side.  Suspect: the inlet
enthalpy of a stream that sits ON the plateau with no declared phase is
priced on the vapour branch (the converged `satLiquid` file carries no
`phase` line, `satSteam` carries `phase gas`); the latent and sensible split
of `PhaseChanger.cpp:832-833` then cancels.  Witness `boil3`.  Goldens
expected to move: none found (no shipped case feeds a phase changer from
another's saturated-liquid outlet; Main confirms by reach).  The chapter's
case avoids it with `subcool 5 K` on the economiser, which is also the real
design choice (the approach of an economiser).

**E2 (DEFECT of the ledger, exit 0).**  Heat carried by a wire has no
temperature test.  In `boil4` at 1.25 mol/s the gas leaves the economiser at
226.41 K while the water it "heats" enters at 378.15 K, and the run reports
mass, elements, energy HOLD and "second law: 6 hold, 0 violate": each unit
is judged alone on "declared duty at the unit's stream temperature"
(`src/reporting/SecondLawLedger.cpp:215`).  Request: one ledger row per HEAT
WIRE that compares the giver's and the receiver's temperature ranges (the
entropy made by the transfer; a negative value VIOLATES), or a refusal of a
wire whose giver ends colder than its receiver starts.  Witness `boil4` at
1.3 and 1.25 mol/s.  Goldens: new rows only on the cases that wire heat
(the 17 flowsheets under `tutorials/` that carry heat wires, among them `heatlink01` and `heatlink02`).  Until
then the PAGE refuses to draw a crossed diagram as a boiler: it shows the
two engine temperatures and the sentence "the gas would leave colder than
the water enters: not a boiler", from a comparison of two engine numbers.

**E3 (gap, small).**  Pure-water streams on IF97 beside a gas that contains
water vapour: the energy balance is REFUSED when any phase holds water at
0 < x < 1 (`src/thermo/ThermoPackage.cpp:2096`, "IF97 cannot do mixtures").
A real flue gas is 10-20 % water.  Request: IF97 for a stream that is pure
water, the generic route for a mixture, on one datum, or a refusal of the
case at load.  Until then the chapter's flue gas is DRY and says so.
Witness `boil2`.

**E4 (gap, its own backlog item with a designer).**  A two-stream exchanger
that RATES a side changing phase: the segments of equal duty already exist
(`HeatExchanger.cpp:1247-1266`); the duty would be the root of
`UA_segments = U A`.  It is what turns the boiler sections and the surface
condenser into area and U instead of wired duties, and what makes the
condenser PRESSURE a result of the cooling-water flow and inlet temperature.
The chapter states the limit; no slice below waits for it.

**E5 (gap, small).**  The mixer's enthalpy flash on a near-pure plateau
(`Mixer.cpp:565`; witness `dea3`), or a second feed on `adiabaticFlash`.
With it a deaerator of two or three counter-current stages is a flowsheet
of flashes with one tear, and the heater section and the stripping section
of the picture each get their own engine rows.

**E6 (wanted, tiny).**  On `phaseChanger` with a mixture: KPIs for the
uncondensed gas (`y_<component>` of the vapour at the outlet and its partial
pressures).  Today the page reads them from the `airVent` stream of the
hotwell flash; the KPI removes the extra unit.

**E7 (data, with a primary source to be read).**  Henry records of O2, N2
and CO2 in water valid to about 450 K (a temperature form with a maximum),
and an announcement when a Henry law is evaluated outside its `Trange`.
Witness `dea1` (377.9 K on a 273-373 K record, silent).  Goldens: every case
on those three pairs inside the present window must not move.

**E8 (gap, its own item; links C777).**  (a) The liquid density of water
with dissolved Henry gases (a trace) so that `model geometry;` accepts steam
with air (witness `cond1`, geometry variant); (b) a film coefficient with a
non-condensable (to be read: Colburn & Hougen 1934, Ind. Eng. Chem. 26,
1178; Minkowycz & Sparrow 1966, Int. J. Heat Mass Transfer 9, 1125); (c) the
ejector of C777 for the air-removal line; (d) the thermosiphon loop of
`ShellTubeHX.cpp:1625` offered to an evaporator outside a column, which
would give the drum's circulation ratio.

Not requested: units named `boiler`, `deaerator` or `surfaceCondenser`.  A
flowsheet of visible units is the project's way; a new unit is reconsidered
only if E4 or E5 are judged dearer than a unit.

## 4. What a student sees and does

Shared with C1004: `GlassLabView` and the kit
(`gui/src/ui/glassLab/mountGlassLab.ts`, `colourRamp.ts`, `tween.ts`), dials
and thermometers of `gui/src/ui/methods/experiments/glass3dParts.ts`, frame,
`PredictField` and balance strip of `experiments/ExperimentFrame.tsx`, a PURE
scene mapping per machine (pattern `experiments/throttle3d/throttleScene.ts`,
`boil3d/boilScene.ts`), lazy load, an SVG drawing as the fallback without
WebGL2.  The banner under every picture, always visible and asserted by a
test: the states, duties and flows are the engine's; the geometry (number
and shape of tubes, sizes, levels, bubbles, droplets, arrows of circulation)
is a drawing, not to scale.  Every dial, tint and card row is an engine row;
a `page` quotient is marked `page`.

### 4.1 Boiler (`experiments/steamgen3d/`)

Scene: a water-tube boiler cut along its mid-plane.  Furnace at the left
(flame as a tinted volume, no combustion model: the gas ENTERS the case hot);
gas path furnace -> superheater coils -> evaporator bank -> economiser ->
stack, tinted by the engine's gas temperature at the four stations; water
path feedwater -> economiser coil -> steam drum -> downcomers -> risers ->
drum -> superheater -> outlet, tinted by the engine's water temperature and,
in the risers, a bubble density that is SCHEMATIC.  Dials: drum pressure,
steam temperature, stack temperature.  Cards per section: duty, latent and
sensible parts, water in and out, gas in and out.  Beside it the T-Q diagram
drawn from the same rows (cumulative duty on the abscissa, the two lines,
the pinch marked).  A badge on the drum: "circulation: schematic".  A link
card "natural circulation, solved" opens the thermosiphon reboiler of
`column32b` (circulation rate and exit vapour fraction from its golden row `column25/reboiler`; the
ratio of liquid circulated to vapour made is 1 / 0.0809 = 12.4, `page`) and
says it is a column reboiler, the same loop physics in another vessel.
Attemperation and reheat are not drawn (no engine row).  Blowdown IS drawn
once slice 1 carries it: a `splitter` on the economiser outlet with the
named stream `blowdown` and a make-up that enters `feedwater`; the mass it
removes is that named stream (not measured in this design; the builder's
first run decides, and its enthalpy is that of the economiser outlet, 5 K
below the drum, said in the README).

Knobs (all in `DOMAINS`): gas flow per mole of steam (live override of
`0/flueHot`), gas inlet temperature (live), drum pressure 20-160 bar (live:
the pump of the full cycle is outside this case, so the feedwater `P`),
steam temperature (live, `outletT`), economiser approach 2-30 K (live,
`subcool`), feedwater temperature (live), blowdown fraction 0-5 % (live).

Experiments (each a typed prediction first):
1. **Where does the heat go?**  Predict the share of the evaporator at
   80 bar, then at 20 and 160 bar: the latent share shrinks as the pressure
   rises (engine rows at three pressures).
2. **The pinch.**  Lower the gas flow: which temperature difference closes
   first, the stack end or the point where boiling starts?  Read both; go on
   until the page's sentence "not a boiler" appears (E2).
3. **Hotter feedwater.**  Raise the feedwater temperature (the deaerator's
   outlet): the economiser duty falls and the stack gets hotter; the fuel
   saved is NOT the duty saved.  Read stack temperature and total duty.
4. **Blowdown.**  Predict the extra heat per kg of steam at 2 % blowdown;
   read the named stream and the total duty.

### 4.2 Condenser (`experiments/condenser3d/`)

Scene: a horizontal surface condenser, shell cut open.  Exhaust steam enters
at the top neck (tint by temperature, mist density by the engine's `1 - vf`
of the feed when the case is the wet exhaust of `rankine05`); a tube bundle
with cooling water inside (two water boxes; water tinted at its ONE engine
temperature, with the caption that the engine holds the coolant at one
temperature); a film on the tubes whose drawn thickness is schematic and
whose card shows `h_condensation`, `dT_film`, `T_wall`, `Re_film`; three
resistance bars (`R_film`, `R_wall`, `R_coolant`) with the controlling one
named by `controllingResistanceCode`; a hotwell at the bottom (level
schematic) with the condensate's temperature and dissolved O2; a baffled
air-cooling zone at the cold end of the bundle with the vent line leaving to
"vacuum system" (no backlog number on a user-facing surface).  In the air bench a grey haze gathers in the
air-cooling zone, its density mapped to the engine's air mole fraction of
`airVent`.

Two benches because the engine gives two different things: bench A (pure
steam, geometry, U and the film) and bench B (steam with air, equilibrium,
the vent).  The page never shows a U with air or a vent on the pure bench.

Knobs: bench A -- coolant temperature (live), number of tubes (live, up to
the engine's refusal, whose sentence is shown), coolant film coefficient
(live), condenser pressure (live); bench B -- air in the steam 0-2 % mole
(live), temperature of the air-cooling zone (live, both units' T),
pressure (live).

Experiments:
1. **Which resistance rules?**  Predict film, wall or water; read the three
   bars; raise the coolant coefficient and read again.
2. **Warm cooling water.**  293 to 303 K at the same tubes: predict the loss
   of duty (338 -> 218 kW in 2.3), read the fraction left uncondensed; the
   page says what a plant does then (the pressure rises), and that this
   feedback is E4, not shown.
3. **One per cent of air.**  Predict the fraction left uncondensed at the
   steam temperature (0.21) and at 303 K (0.017); read the steam lost per
   mole of air (19.9 against 0.73).
4. **The oxygen the condensate takes with it.**  Predict whether a colder
   hotwell holds more or less oxygen; read the hotwell rows; follow the link
   to the deaerator.
5. **Total or partial** (no new run): the benzene/toluene partial condenser
   of `phasechange01` and the zoned column condenser, as two link cards.

### 4.3 Deaerator (`experiments/deaerator3d/`)

Scene: a horizontal storage tank with a vertical dome on top, both cut open.
Feedwater enters the dome through spray nozzles (droplets schematic) over a
few trays (schematic, captioned "one equilibrium stage in the engine");
heating steam enters under the trays; the vent leaves at the top through an
orifice as a small plume whose card is the engine's `vent` stream (flow,
O2 mole fraction); the tank below holds the deaerated water (level
schematic) with a thermometer and a dissolved-oxygen readout (ug/kg, a
`page` conversion of stream rows); a feed pump suction at the bottom with
the link to the boiler bench.  The water in the dome is tinted by dissolved
oxygen on a logarithmic scale from the inlet's to the outlet's value.

Knobs: steam flow per 1000 of feedwater (live, `0/steam`), feedwater
temperature (live), operating pressure 1.05-5 bar (live, three `P` values),
air content of the feedwater (live: zero, half, air-saturated).

Experiments:
1. **How much steam to reach saturation?**  Predict the steam per tonne of
   water at 60 C; read the smallest steam flow at which a vent exists (the
   78-80 row) from the recorded table.
2. **What the vent buys.**  Predict the residual O2 when the vent doubles;
   read the table (146 -> 48 -> 22 -> 11 -> 6 ug/kg): halving the oxygen
   costs about twice the vent.
3. **Heating alone.**  The stripper's refusal sentence at 333 K (vapour
   fraction 6.0e-6): air-saturated cold water heated to 60 C is already
   supersaturated.  Predict yes or no first.
4. **Pressure.**  Same steam margin at 1.2 and 5 bar: read T and the
   residual; the page states the Henry record's window beside the number
   (E7) and marks the 5 bar rows "outside the record's window".

### 4.4 Chapter text (handbook form)

Twelve steps: the water's round trip (one schematic with the four
machines, the turbine linking to `machine-stages`); boiler (four steps: the
three sections and their duties, the T-Q diagram and the pinch, the drum and
natural circulation, blowdown as a named stream); condenser (three steps:
film and resistances, air and the vent, total against partial); deaerator
(three steps: why oxygen must go -- one sentence, general knowledge, no
corrosion number; Henry's law on the record's own numbers; the flash and the
vent); recall step.  Quiz of six (keys computed from the table), three
problems with worked solutions.  Limits, each naming its request: the
circulation is a drawing (E8d); the gas is dry (E3); the sections carry
duties, not areas (E4); the condenser pressure is set, not found (E4); no
film coefficient with air (E8); one equilibrium stage and a Henry law
outside its window (E5, E7); CO2 as a molecule; no combustion, no fuel, no
boiler efficiency; no drum level or dynamics.  Homes: `economiser`,
`steam-drum` ("natural circulation"), `pinch-point` (if `pinch-composite` does not
already home it: `gui/src/ui/methods/conceptLinks*.ts` does not exist; find where `pinchLesson.ts` registers its homes first), `surface-condenser`,
`non-condensable-gas`, `deaeration`, `blowdown`.

Sources (primary; none could be opened from the cloud session, each is "to
be read" before its sentence is written, and `lessonReferences.json` takes
only what was read): Nusselt 1916 (already carried by `condenser01`); Sander
2015 (the Henry records' own source); Fernandez-Prini, Alvarez & Harvey
2003; Colburn & Hougen 1934; Minkowycz & Sparrow 1966; Fair 1960 and Serth &
Lestina 2014 sec. 10.5 (`Fair1960` and `SerthLestina2014` are `\cite` keys of `docs/theoryGuide.tex`; `lessonReferences.json` holds Serth & Lestina as a text record, lines 1403 and 4480, and no Fair 1960); Kern
1950, Process Heat Transfer (surface condensers); Kitto & Stultz (eds.)
2005, Steam: Its Generation and Use, 41st ed. (boiler circuits); IAPWS
R7-97(2012) (existing).

## 5. Cases and runs

### 5.1 Shipped cases (the `choupo-record` skill first; goldens by `bin/runTests --record`)

* `tutorials/steady/power/boiler01_three_sections` -- section 2.2 at 1.5
  mol/s of gas, plus the blowdown splitter and its make-up.  Golden rows:
  the six units' KPIs, the stream table, the closures, the second-law rows.
  README hand checks marked to golden rows: sum of the three water duties =
  H(steam) + H(blowdown) - H(feedwater); sum of gas duties equal and
  opposite; the IF97 anchor of `rankine05` at 80 bar and 773.15 K.
* `tutorials/steady/heat/condenser02_surface_vacuum` -- 2.3(a) at 0.1 bar,
  coolant 293.15 K.
* `tutorials/steady/heat/condenser03_air_in_steam` -- 2.3(b), 1 % air,
  303 K, condenser and hotwell flash, `airVent` a named stream.
* `tutorials/steady/absorption/deaerator01_single_stage` -- 2.4 at 85
  kmol/h of steam; `vent` a named stream; README states the three reasons
  of 2.4 and the record's window.

Headers carry no result number.  Each case is self-contained on catalogue
records (no case-local property data).

### 5.2 The recorded table

`bin/curate/c1005_steam_equipment_runs.py` (`--check`, an `_e(...)` row in
`generated_artefacts.py`, a `REUSE.toml` row; the pattern of
`c1001_minlp_runs.py`) copies each case to a scratch directory, runs the
sweeps of section 2 (gas flow x drum pressure x approach; coolant
temperature x tubes, including the refusal sentence; air fraction x outlet
temperature; steam flow x feedwater temperature x pressure; the stripper's
refusal sentence; the E1 witness as a recorded alarm for
`logic-and-measurement` if the architect wants it) and writes
`gui/src/ui/methods/steamCycleEquipmentTable.json`.  The rows at each case's
own knobs must equal its golden (test).  Live runs use the same cases with
scalar overrides; a test holds the live run at the case's knobs equal to the
recorded row.

### 5.3 One quantity, one value (what the reader sees twice)

Drum temperature: dial, T-Q diagram, card, table -- one facts function.
Section duties: cards, diagram, shares -- one function; the shares one
`page` function.  Stack temperature: dial, diagram, experiment text.  U and
the three resistances: bars, card, table.  Vent flow and composition:
plume card, table, quiz feedback.  Residual O2 in ug/kg: tank readout,
table, chart -- ONE `page` conversion.  The feedwater temperature of the
boiler bench and the outlet temperature of the deaerator bench are two
knobs of two cases; the page shows them as different numbers unless the
student sets them equal, and says so (no hidden coupling).  The boiler duty
here against `rankine05`'s single boiler: different feedwater temperature,
stated where both appear.

## 6. Slices (Sonnet builders, about 60 tool calls each; common part `docs/architecture/edutools-builder-brief.md`)

**S1 -- cases and table.**  The four cases with goldens, the generator and
the table, `steamCycleEquipmentFacts.ts` (facts and `page` functions) with
its test.  Acceptance: `bin/runTests` on the four cases with mass, element
and energy closures held (the deaerator's energy verdict is NOT_JUDGED by
construction: the README says why) and second-law rows held;
`generated_artefacts --check`; `case_manifest --check`;
`check_readme_numbers`, `check_header_numbers`; `docs/tutorials-catalogue.md`
and the Tutorials Guide regenerated; `docs/ai/capabilities/heat-pressure.md`
gains the three flowsheet patterns (boiler chain on heat wires, condenser
plus hotwell flash, deaerator flash) with their limits.

**S2 -- the chapter without 3D** (`status: "planned"`, in
`UNDER_CONSTRUCTION`, out of the tree).  `steamCycleEquipmentLesson.ts`,
`SteamCycleEquipmentTool.tsx` with the three SVG drawings, the T-Q diagram,
the resistance bars, the oxygen chart, knobs, experiments, quiz, problems,
limits, homes.  Theory Guide
`\subsection{The steam cycle's equipment as flowsheets}\label{sec:steam-cycle-equipment}`
after `sec:rankine-cycle` (equations as implemented: the outlet coordinates
of the phase changer and its duty split, the heat wire, the film resistances
by reference to the existing condenser text, the dilute-solution K of
`sec:henry` in the adiabatic flash; validity and the limits above; `\cite`
of existing keys only); `theory: "sec:steam-cycle-equipment"` in
`registry.ts`; the `phaseChanger` block's Theory link unchanged
(`gui/src/case/modelDocs.ts`); EduTools Guide section
`sec:edu-steam-cycle-equipment`.  Acceptance: the gate list and the vitest
list of the builder brief section 4; knob domains declared; no reader
address; `check_lesson_absence_claims` (limits written as what IS).

**S3 -- boiler and condenser scenes.**  `steamgen3d/steamgenScene.ts`,
`condenser3d/condenserScene.ts` (pure, tested), the two views, banner,
cards, lazy load, fallback kept; headless stills (SwiftShader) sent to the
architect.  Acceptance: `--gui`; each scene test holds every dial, tint and
card to a table row; banner text asserted; the "not a boiler" sentence
tested on the 1.25 mol/s row.

**S4 -- deaerator scene and go-live.**  `deaerator3d/`, then tree,
`curriculumTree.test.ts` count, `lessonQuiz`/`lessonDocument` lists,
`lessonReferences.json` (read sources only), links from the neighbours
(section 7), BRAIN "WHAT CHANGED LAST" with its WEAK line, BACKLOG row
progress; PDFs rebuilt by the architect.

**S5 -- after the engine** (each part only when its request has landed and
WASM is rebuilt): E1 -> the economiser may end at saturation; E2 -> the
page's own sentence is replaced by the engine's verdict; E5 -> a two-stage
deaerator case and its rows; E7 -> the 5 bar rows lose their mark; E4/E8 ->
a new design.

Each slice lists the four items of CLAUDE.md section 3 as acceptance; S1 and
S2 carry the catalogue, `docs/ai` and Theory Guide text, S4 the rebuild.

## 7. Place in the curriculum tree

Home (one): thermodynamics, node `pure-fluids-cycles`
(`gui/src/ui/methods/curriculumTree.ts:168`), after `rankine-cycle`
(`:172`) and after C1004's `machine-stages`, label "Boiler, condenser,
deaerator".  `seeAlso` from the heat-exchange node that holds
`reboiler-condenser-choice` and from the utilities entries
(`curriculumTree.ts:419`, `:566`).  Links INTO it (marks at first mention):
`rankine-cycle` (boiler and condenser steps), `utilities-heat-quality`
(`utilitiesHeatLesson.ts:358` "deaerated", `:404`, `:547`; and
`UtilitiesHeatQualityTool.tsx:703`), `laval-nozzle` (the ejector step: what
the ejector removes), `machine-stages` (where the wet exhaust goes),
`thermo-experiments` (bench 4, the boiling charge), `pinch-composite` (the boiler's
T-Q diagram is a two-stream composite), `what-is-entropy` (entropy made by
the gas-to-water temperature difference), `logic-and-measurement` (E1 and
E2 as recorded exhibits of an alarm that fires and one that cannot).  Links
OUT: those chapters, `column-system` (thermosiphon reboiler, zoned
condenser) and the Henry step of the absorption family.

## 8. Rejected alternatives

* Three chapters, one per machine: the water's round trip and the oxygen
  that the condenser lets in and the deaerator takes out are one story.
* New engine units `boiler`, `surfaceCondenser`, `deaerator`: a second way
  to say what flowsheets of existing units say, hiding the sections.
* The two-stream `heatExchanger` for the boiler sections today: its duty is
  the sensible model's when a side boils (2.1); wrong numbers at exit 0.
* A wet flue gas today: energy balance refused beside IF97 (E3).
* The drum's circulation or the film with air computed on the page:
  physics in TypeScript, forbidden.
* A Kremser `stripper` or a `distillationColumn` as the deaerator: the
  first refuses steam by name, the second imposes a condenser and a
  reboiler that a deaerator does not have.
* Waiting for E4 before building: the chapter would not exist for months;
  what is solved today is already the lesson, with its limits named.

## 9. Scratch runs, risks and what is not known

Scratch cases (session scratchpad, not kept): `dea1` (copy of
`absorption01_CO2_water` with O2 and the O2 pair added; mixer + adiabatic
flash; generator `mkdea.py`), `dea2` (the same feeds into `stripper`:
refused), `dea3` (two flashes and a tear: mixer failure), `boil2` (wet flue
gas beside IF97: energy refused), `boil3` (water chain with a saturated
economiser outlet: E1), `boil4` (dry gas, `subcool`, heat wires; generator
`mkboil5.py`), `cond1` (dilute package, condenser + hotwell flash; and its
geometry variant: refused), `cond2` (copy of `condenser01_film_nusselt` at
0.1 bar).

* No screen: scenes judged on headless stills, then by Vítor in a browser.
* E1 and E2 are reported from one scratch run each; the suspect cause of E1
  is a reading of two state files, not of the code path.
* The blowdown arrangement of 4.1 was NOT run.
* Live overrides of stream-state values (`0/flueHot`, `0/steam`) are
  assumed to work as the feed-temperature override of C1004; not tried.
  WASM time of the four cases not measured (native: under a second each).
* The Henry extrapolation's size is not measured (the paper was not read);
  the chapter must not quote a factor until it is.
* The deaerator's energy verdict is NOT_JUDGED (no duty declared); its
  first law is held by the adiabatic flash's own balance and the global
  boundary (residual -9.6e-9 kW in `dea1`).
* The session branch does not merge cleanly into the lote-42 base (C1004,
  section 9); this design was written on a branch cut from the session
  branch itself.

## S1a build findings (2026-12-20, branch build/c1005-s1a)

* The shipped `boiler01_three_sections` carries NO drum.  The drum of R8
  (`evaporator outletQuality 0.98` + `adiabaticFlash` `blowdown satSteam`,
  outputs in that order: liquid first) runs on a water-only package (the
  reviewer's `b3`: superheater 11.3125 kW) but NOT on the case's package of
  N2, O2, CO2 and water: the superheater prices its inlet, the drum's vapour
  outlet, as the saturated LIQUID (H_in 23.727 kW per mol/s, `vf_in 1`) and
  books 36.762 kW instead of 11.31; the gas then crosses and the heater
  refuses (exit 2).  Reproduced on the reviewer's `b3` with the component
  list widened to four.  Same family as C1007 (a pure saturated stream with
  no pinned phase on the plateau); reported to Main.
* Finding 15 applied: shares in one order, one unit of dissolved oxygen,
  the temperature beside every steam-per-air quotient, the backlog number
  off the picture, the `conceptLinks` home looked up.  Still for S2/S3: say
  that 1 % of air is exaggerated to be visible (a tight condenser leaks far
  less; no figure without a source), and the entropy card shows the three
  gas-to-water transfers read from the ledger only.
* The case therefore ships the three sections with `evaporator
  outletState saturatedVapour` (Q_latent 25.969 kW, Q 26.468 kW) and the
  `subcool 5 K` workaround; blowdown waits for the drum.

## Architect's decisions (2026-12-20, on docs/reviews/2026-12-20-c1005-design-review.md)

Every finding of the review is accepted.  What changes in the build:

* **R1.**  The deaerator's steam is fixed by its pressure and a state that
  follows it (saturated or a declared superheat), never by a fixed 420 K; the
  pressure knob's domain is measured by the builder (a run whose vent is
  empty is outside it).
* **R2.**  `condenser03` is the two-zone flowsheet of the review (main zone,
  air-cooling zone, hotwell); experiment 4 reads the hotwell of that
  flowsheet, not a whole cooled condensate.
* **R3.**  C1008 is restated: the alarm is a test on TEMPERATURES at the ends
  of a heat wire under a declared arrangement (counter- or co-current), with
  the entropy of the pair as a second row; the review's 1.39 and 1.36 mol/s
  rows (stack below the feedwater, entropy still positive) are its witnesses;
  Main measures the 17 wired cases before switching it on.
* **R4.**  Boiler experiment 2 waits for C1008.  Until then the gas-flow knob
  has a measured floor, a tested guard that does not draw below it, and one
  recorded crossed row is shown as an exhibit of what the engine does NOT yet
  catch.
* **R5.**  The boiler bench is a heat-recovery steam generator on a declared
  gas (named so, no furnace drawn, no "fuel saved" sentence); the stack
  temperature is a first-law result; a fired boiler waits for E3 and a
  combustion case.  Pinch, approach and circulation ratio wait for a primary
  text read in hand.
* **R6/R7.**  The shipped deaerator runs inside the Henry window (1.0 bar,
  steam at saturation; the review's 372.71 K, 7.6 µg/kg); the pressure
  experiment waits for E7 (an advisory that names the converged temperature)
  or is cut.
* **R8/R9.**  Blowdown is the drum of the review (`outletQuality 0.98` plus an
  `adiabaticFlash`, a named blowdown stream); nothing consumes the
  economiser's `subcool 5 K` workaround as physics: experiment 1 reads
  `Q_latent_kW`, and a recorded row at `rankine05`'s feedwater state is
  tested equal to its golden boiler duty.  Both workarounds are named limits
  that leave with C1007.
* **R10/R11.**  Mass-basis numbers (µg/kg) are divided in the GENERATOR for
  recorded rows; live runs show mol fractions until the engine gives a mass
  basis (new request E9).  E6 is dropped.  Residual oxygen is framed as "left
  by one equilibrium contact at this vent"; the lesson the engine proves is
  residual inversely proportional to the vent; one contact zone is drawn, not
  trays; no guarantee figure.
* **R12.**  Engine requests restated as the review proposes: E1 = C1007 with
  the six `outletState saturatedLiquid` cases as its delta; E3 per-stream IF97,
  full reach; E5 split; E8 four rows; E9 mass basis of streams.
* **R13.**  Condenser bench A ships just under the 20.9 m^2 the engine names;
  no mist is drawn on a wet exhaust (not measured); the card says the coolant
  side controls at the defaults.
* **R14.**  Slices: S1a boiler, S1b condensers and deaerator, S1c generator,
  table, facts, live-override and WASM-time calls first; then S2 (chapter),
  S3 (scenes), S4 (go-live).  `check_one_number` and a knob-corner test are in
  every acceptance; PDFs rebuilt in the slice that adds Theory text.  The
  review's four file:line corrections and finding 15 are done by S1a.

## S1b build findings (2026-12-20, branch build/c1005-s1b)

* **The exhausting area depends on the coolant.**  The 20.9 m2 of 2.3(a) and R13 was measured with the coolant of the scratch run at 303.15 K; at the shipped coolant (293.15 K, U 3477 W/m2/K) the engine's refusal names **13.3397 m2**, so the shipped `condenser02_surface_vacuum` carries **84 tubes** (13.19 m2); 85 tubes (13.35 m2) are refused with that sentence (run on a scratch copy).  Result: vf out 0.0109, duty 1184.03 kW of the 1197.04 kW capacity, U 3477.09, h_film 10504.3, wall 310.415 K, R_coolant 1.488e-4 > R_film 9.52e-5 > R_wall 4.36e-5 m2 K/W: the coolant side controls (R13 holds).  Any scene knob on the tube count must read the exhausting area from the run's own `Q_capacity_kW` refusal, not from a typed 20.9.
* **The Henry advisory DOES fire on the shipped deaerator** (confirms review finding 6, the second bullet): at 1 bar, 85 kmol/h of saturated steam, the case converges at 372.726 K (inside the 273-373 K window) and the log still prints three advisories "evaluated at T = 406.253 K, ABOVE the fitted Trange ... 4.61151x the fitted H_ref" -- an iterate of the PH search.  The README says so; request E7 (judge the advisory at the converged state) is the repair.  `condenser03_air_in_steam` prints only one advisory (water's vapour pressure asked at 647.14 K by a solver iterate) and no Henry advisory.
* **Deaerator result at 85 kmol/h, 1 bar** (goldens): mixed T 372.726 K, vent 12.975 kmol/h (V/F 0.01196), O2 in the deaerated water 2.662e-9 by mole = 4.73 ug/kg by the page's division (inlet 8.53 mg/kg; 99.94 % out), H = yP/x = 1.389e10 Pa, 3.2 times H_ref.  A `vaporFraction 1` pin is refused without a T ("declares vaporFraction = 1 but no T"), so the steam carries T 372.756 K (IF97 Tsat of 1 bar) beside P and the pin.
* **`--record` writes no component rows.**  The recorder emits F and T of each stream and the unit KPIs; the vent, hotwell and drain compositions are authored `stream <name> <component>` rows (mole fractions read from the run, the format of `acetone02_luyben_reactor`) that `--record` preserved on re-record.  They pin what the run prints (regression), no more.  A recorder that writes the composition of every named stream would remove the hand step (engine-side request for Main, low priority).
* **A worktree's `check_build_fresh` refuses the primary's build** (the checkout's source mtimes are newer than the primary's artefacts although `git diff` of `src/` between the built commit and HEAD is empty): the slice needed a local `make all` (about 55 minutes at -j3 on this laptop).  Not worked around by touching mtimes.
* **Not done in S1b (named):** R13's measurement of `rankine05`'s wet exhaust through the geometry condenser (so the mist stays undrawn); the recorded table and facts belong to S1c.
