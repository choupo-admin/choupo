# C665 -- the numbers an engineer carries in the head: one chapter, every number an engine run

Design, 2026-12-19.  Item C665 of `BACKLOG.tsv` (Vítor, 2026-12-10): an
EduTool on the numbers a chemical engineer knows without looking them up
(densities, heat capacities, latent heats, transfer coefficients, velocities
and pressure drops in lines, costs, orders of magnitude), kept by their
REASONS, by analogy, and on log and log-log charts; handbook tone, the school
of "good enough"; the balances close to the billionth, the evaluation of the
hypotheses is another matter.

This design decides: one chapter or a family, its place in the tree, its
steps, the engine run behind every number, the charts, the analogies with the
reason each holds and where it fails, the quiz and problems, the cases to
build, the slices, and what the engine lane (Main) owes.

Every number below was measured on 2026-12-19 with the primary binaries
(`/home/user/choupo/choupoProps`, `choupoSolve`; banner commit f99df708b3,
NOT the tip of this tree, b619579a89) on scratch cases whose dictionaries are
reproduced in section 10, or read from a shipped golden `expected` file named
with its row.  Arithmetic of the designer on those numbers is marked
"designer's arithmetic" and is not a claim about the engine.  The design
writes no physics and moves no number.

## 0. Bad news first

1. **The engine prints no molar mass and no mass-basis property.**
   `propertyPoint` and `propertyScan1D` answer in molar units: `Cp_liquid_<c>`
   and `Cp_ig` in J/(mol K) (`src/propertyOps/PropertyEvaluator.cpp:236,
   :274`), `Hvap_<c>` in J/mol (`:193`), `v_molar` in m3/mol (`:300`); the
   only mass density is the liquid's (`rho_liquid_kernel`, `:265`).  No key
   returns M, and the result JSON of a properties run carries none (searched
   in the scratch log).  The numbers Vítor names are per kilogram or need a
   gas density: "density about 800 times", "cp about 4 times", "kinematic
   viscosity of air 15 times that of water", "latent heat of an organic about
   one sixth of water's per kg".  Each needs M.  A molar mass typed in
   TypeScript is a planted number.  **Request N1 to Main blocks the chapter**
   (section 6); nothing else does.
2. **Water has two values of three quantities on the routes the page would
   naturally use.**  Measured at 293.15 K, 101 325 Pa:
   * liquid density: `rho_liquid_kernel` 998.2 kg/m3 (the run prints "by
     referenceEquation.IAPWS95") against `rho_liquid_water` 1002 kg/m3
     (anchored Rackett, `PropertyEvaluator.cpp:251`): 0.4 % apart, on the
     same page of the same run;
   * liquid heat capacity: the record's constant, `Cp_liquid_water`
     75.50 J/(mol K), against `steamTables` `cp` 4.18479 kJ/(kg K)
     (`src/propertyOps/SteamTables.cpp:177`); with M = 18.015 the first is
     4.191 (designer's arithmetic): 0.15 % apart;
   * latent heat at 373.15 K: `Hvap_water` 40 660 J/mol against the IF97
     saturation table's `h_fg` 2 256 473 J/kg, which is 40 650 J/mol with the
     same M (designer's arithmetic): 0.02 % apart.
   None is a defect of the engine against its own uncertainty (CLAUDE.md
   paragraph 2, Precision).  All three are a defect of a PAGE that shows the
   same quantity twice (CLAUDE.md, "one quantity, one value").  Rule H-3 of
   section 1 gives each quantity one home; `rho_liquid_<c>` and `Hvap_water`
   are not read by this chapter.
3. **Natural convection has no engine number.**  The lowest decade of the
   film-coefficient bar ("natural gas 5-10 W/(m2 K)") cannot be produced: the
   only occurrence in `src/` is an INPUT of the reboiler sizing
   (`src/postProcessing/sizing/ShellTubeHX.cpp:1323-1331`,
   `naturalConvection <W/m2/K>;`).  The bar ships with three decades, not
   four, and says which one is missing (request N2).
4. **The gas correlations are weak exactly where the chart is widest.**
   Chung gives He 1.598e-5 Pa s and H2 7.965e-6 Pa s at 293.15 K, Eucken gives
   He 0.1245 and H2 0.1551 W/(m K).  The designer's memory of handbook values
   says both light gases are low by 10 to 20 %; that memory is NOT a source
   and no measured transport value is in the catalogue
   (`src/propertyOps/TransportBench.H`, "this catalogue holds NO measured
   transport data").  The chapter shows the value with its model named and
   the spread of the two registered models (`spread_mu_pct`,
   `spread_k_pct`), and claims no accuracy.
5. **Glycerol cannot be on the fluid map.**  Its record has no
   `liquidViscosity` block; the engine refuses by name ("the record has no
   liquidViscosity block").  The viscous end of the map is ethylene glycol
   (0.02109 Pa s); the map covers 1.3 decades of liquid viscosity, not three
   (request N3, data).
6. **A props state does not expand `air`.**  `components ( water air ... )`
   loads N2, O2 and Ar through `data/standards/mixtures/air.dat`, and
   `composition { air 1; }` then fails ("component 'air' not loaded").  The
   air numbers of this design were measured with fractions the designer
   typed (N2 0.7812, O2 0.2096, Ar 0.0092), not the record's: they are
   PROVISIONAL.  The case of slice K0a takes the members' fractions from the
   record (request N6 would let the state say `air 1`).
7. **The existing chapter `rules-of-thumb` is not the home, and its rule
   binds this chapter too.**  Read as the row asks:
   `gui/src/ui/methods/rulesOfThumbLesson.ts:33-39` states "THE CHAPTER
   STATES THE METHOD OF USING A HEURISTIC, NOT ANY HEURISTIC.  The rules live
   in docs/designGuide.tex and nowhere else"; its five steps (`:60, :84,
   :110, :130, :141`) count alternatives, price a screen, compare a heuristic
   with a run, and index the guide; `rulesOfThumbBench.ts` and
   `rulesOfThumbQuiz.ts` carry no property number.  The gate
   `bin/curate/check_rules_of_thumb.py` (arm c) refuses a number beside a
   physical unit on THAT page only.  There is no overlap of content.  There
   is a consequence: the ranges of practice ("water 1000-5000", "liquid lines
   at 1 to 3 m/s") are rules, their one home is the Design Heuristics guide,
   and this chapter does not transcribe them (rule H-5).
8. **Costs are out of the first version** except one exponent.  The row says
   "preços fora ou datados".  The engine has no price index of its own and
   `plant-cost` already shows the local size exponent of the engine's
   purchased-cost curve (`gui/src/ui/methods/plantCostLesson.ts:81-84`).  The
   chapter links to that step and draws no cost chart.
9. Three forms were NOT run by the designer and are marked where they appear:
   the `points` form of `rateLawBench` with a case-carried Arrhenius law
   (read only: `src/propertyOps/RateLawBench.cpp:285-305`), a `pipe` with
   `dz 10 m`, and the diagnostics of a `referenceEoS` state.  No screen of
   anything was seen.

## 1. The principle, as rules a builder can check

A number in the head is not a constant to memorise.  It is the engine's value
of a named state, rounded, with the reason for its size and the limit of the
reason.

* **H-1  Every number has a run.**  A value the reader sees is a golden row
  or a diagnostic of a case named in section 2, read by
  `ordersOfMagnitudeFacts.ts` from a fixture of the run.  No property value,
  no ratio and no coefficient is typed in the lesson module
  (`check_lesson_typed_numbers`, registered rows for every literal that
  survives in prose).
* **H-2  The head number is computed, not typed.**  Beside each engine value
  the page prints its rounding to `digits` significant figures (1 or 2, a
  field of the row: a choice of presentation, not of physics):
  `head = roundSig(engine, digits)`.  "About 800" is `roundSig(829.1, 1)`.  A
  re-record that moves the engine value moves the head number with it, and a
  test fails if a head number is a literal.
* **H-3  One quantity, one home.**  Liquid density: `rho_liquid_kernel`.
  Every caloric number of WATER (cp, h, latent heat, saturation entropy): the
  reference equation of state (`referenceEoS`, or `steamTables` where section
  2 says so; never both for one quantity).  Latent heat of an organic:
  `Hvap_<c>`.  A `<id>OneNumber.test.ts` lists each number shown twice (in
  this page, or in `flow-in-a-line`, `heat-between-two-streams`,
  `pure-fluid-states`, `tank-response`, which read the same cases) and holds
  them equal.
* **H-4  Every number states its state.**  Temperature, pressure, phase and
  the model that priced it (the run prints the source: "liquid density ...
  by referenceEquation.IAPWS95", "liquidViscosity Vogel/GrunbergNissan" in
  the `source` rows of a golden).  A ratio states both states.
* **H-5  A reason and a limit, or the number is not on the page.**  Each row
  carries `reason` (one sentence of physics) and `fails` (the case where the
  reason stops holding, with an engine number where one exists).  A range of
  practice is not a row: it is a link into the Design Heuristics guide
  through `generated/designGuideIndex.json`, as `rules-of-thumb` does.
* **H-6  Estimate first.**  Each step that carries a number opens with a
  prediction the reader types before the engine's value is shown (the device
  of `thermo-experiments`: "a prediction typed first, then the engine's
  reading", `curriculumTree.ts:147`); the page then prints the ratio of the
  two and the decade distance `log10(estimate/engine)`.
* **H-7  A log axis is labelled as one.**  Every chart of the chapter is on
  Plotly axes `type: "log"` (the form of `BatchMembraneTool.tsx:540-542`),
  names its decades, and carries the sentence of what the scale hides (step
  11).
* **H-8  Closure and hypothesis are shown apart.**  Where a number comes from
  a flowsheet case, its closure residual is printed beside it (for the gas
  cooler of section 2: `H_closure_gap_kW` -7.5e-10 on 14.55 kW) and, in a
  different column, the spread of the models that could have priced the same
  number.  The first is the balance; the second is the hypothesis.

## 2. One chapter: `orders-of-magnitude`

**Decision: one chapter, handbook form, eleven steps, built in two slices.**
A family was considered (properties / transport / equipment / economics) and
refused: the subject IS the comparison across those four, on one ruler; split
into four pages, each would be a table of its branch, which the row rejects
("os números ficam pelas RAZÕES, não por lista").  The twelve-step
`column-case-study` is the precedent for the length.

* Tool id `orders-of-magnitude`; title "Orders of magnitude: the numbers an
  engineer carries"; label "Orders of magnitude".  Neither id exists
  (`registry.ts`, `conceptIndex.ts`: searched, zero hits).
* **Place in the tree**: node `modelling`, "Dimensional analysis and scales",
  of branch 3 (`gui/src/ui/methods/curriculumTree.ts:263-269`), SECOND, after
  `dimensionless-groups` (which is the home of the kinematic viscosity, the
  thermal diffusivity and the Prandtl, Schmidt and Lewis numbers the chapter
  reads its ruler with) and before `correlation-simplicity`.  `seeAlso` from
  the heuristics node of branch 6 (the list holding `rules-of-thumb` at
  `:535`) and from the entry of branch 1.  NOT on the Reference shelf
  (`:738-746`): that node is `lookup: true`, "no chapter bar, no teaching
  order", and this chapter is taught.
* Theory Guide `\label{sec:orders-of-magnitude}`; EduTools Guide
  `sec:edu-orders-of-magnitude`.

### The steps

Each step: the estimate asked first (H-6), the engine's numbers with their
case, the reason, the limit, the links.  `{@id|text}` marks go to the homes
named; "NEW HOME" is a `defines` of this chapter.

**1. Estimate, then compute.**  The method: a quantity is first placed in a
decade from two or three carried numbers, then computed, then the two are
compared; a disagreement of a decade is information about the model or about
the input, not noise.  The page's device is introduced here.  NEW HOME
`order-of-magnitude`.  Link to `rules-of-thumb` ("Deviation of a heuristic
from a run", its step 3) for the comparison of a heuristic with a run.  No
engine number.

**2. Water and air at 20 °C and 1 atm.**  Case A.  Six ratios, each with its
reason:

| quantity | water | air | ratio (designer's arithmetic) | reason |
|---|---|---|---|---|
| density | 998.2 kg/m3 | M / v_molar, v_molar 0.024055 m3/mol | 829 with M_air 28.96 | a liquid's molecules touch; a gas at 1 atm keeps about ten diameters between them, and 10 cubed is 1000 |
| viscosity | 1.001e-3 Pa s | 1.812e-5 Pa s | 55.2 | momentum crosses a liquid through molecular contact, a gas by flights between collisions |
| kinematic viscosity | mu/rho | mu/rho | air 15.0 times water | the gas is 55 times less viscous and 830 times lighter: it diffuses momentum FASTER |
| thermal conductivity | 0.5971 W/(m K) | 0.02475 W/(m K) | 24.1 | same mechanism as viscosity; water's hydrogen bonds raise it |
| heat capacity per kg | from the reference EoS | Cp_ig 29.14 J/(mol K) / M | 4.2 | per mole the two are within a factor 3 (75.5 against 29.1); water's small M does the rest |
| diffusivity | 1.224e-9 m2/s (ethanol in water) | 2.502e-5 m2/s (water vapour in N2) | 2.0e4 | free path against a cage: four decades |

Limits: every ratio is at 1 atm; the gas density scales with P, so at 10 bar
the density ratio is 83 and the kinematic viscosity of the gas is 1.5 times
that of water, not 15.  Links: `{@kinematic-viscosity|...}`,
`{@equation-of-state|...}`.  Needs N1.

**3. One ruler for three transports.**  Chart C1.  The kinematic viscosity,
the thermal diffusivity and the diffusivity all carry m2/s; on one log axis,
from case A: D_liquid 1.2e-9, alpha_water 1.4e-7, nu_water 1.0e-6, nu_air
1.5e-5, alpha_air 2.0e-5, D_gas 2.5e-5 (the alpha and nu are designer's
arithmetic on case A's numbers; the page computes them as declared
quotients).  The distances between marks ARE the Prandtl, Schmidt and Lewis
numbers (water Pr about 7 and Sc about 800; the gas near 1 for both).  Then
the time to cross a length, t = L^2 / D: for 1 mm, 0.04 s in the gas and
about 800 s in the liquid (designer's arithmetic).  NEW HOME `diffusion-time`.
Analogy: a random walk.  Fails as soon as the fluid moves: the Peclet number
decides (`{@peclet-number|...}`), and this is why a liquid is stirred.

**4. Fluids on a map.**  Chart C2, case B: density against viscosity on
log-log axes, seven liquids and five gases at 293.15 K and 1 atm, with the
diagonals of constant kinematic viscosity drawn.  Measured: liquids between
778 and 1499 kg/m3 (cyclohexane, chloroform) and 3.3e-4 to 2.1e-2 Pa s
(acetone, ethylene glycol); gases between 8.0e-6 and 1.75e-5 Pa s (H2, N2).
What the map shows: liquids differ little in density and much in viscosity;
gases differ by M in density and little in viscosity; the two clouds are
three decades apart on one axis and under two on the other.  Limit: bad news
4 and 5.

**5. Volume of a gas, height of a liquid, units of energy.**  Case A:
`v_molar` 0.02241 m3/mol at 273.15 K and 0.02447 at 298.15 K (ideal gas, the
case's declared `fugacityModel idealGas`), so 22.4 and 24.5 L/mol are one
number at two temperatures, and the density of any gas near ambient is M
divided by it.  Case F: the pressure under 10 m of water (`dP_elevation` of
a `pipe` with `dz 10 m`; 97.9 kPa by designer's arithmetic, the engine's row
to be recorded).  1 kWh = 3.6 MJ is a definition of the unit, shown as one
(exact, no run).  Limit: Z = 1 is the case's hypothesis; link to
`two-roots` for a state where it is not.

**6. Heating and boiling water.**  Case C.  The kettle: 1 L of water from
20 °C to the boil at 1 atm takes 335 kJ/kg (IF97: h 84.013 kJ/kg at 293.15 K,
h_f 418.989 kJ/kg at saturation) and its evaporation 2256.5 kJ/kg; on a 2 kW
element, 2.8 min and 18.8 min (designer's arithmetic; the power is the
page's declared input).  Boiling costs 6.7 times heating.  The shower: a
declared flow and two declared temperatures, the duty from two enthalpies of
the same case.  Reason: the heat capacity of water times 80 K is about one
seventh of its latent heat.  Fails: at reduced pressure the boiling point
falls and the sensible part shrinks while the latent part grows (the page
moves the pressure of the saturation row and shows both); with a solute the
boiling point rises (`bubble01_reaction_mass_boiling_point` exists; link
only).  Links: `{@latent-heat|...}`, `{@saturation|...}`, `pure-fluid-states`.

**7. Latent heat, boiling point and vapour pressure.**  Case C, chart C3.
Measured at each record's normal boiling point: toluene 33 180 J/mol at
383.78 K, water 40 660 at 373.15 K, ethanol 38 560 at 351.44 K (`T_bubble`
of the pure liquid at 101 325 Pa returns 383.8, 373.1, 351.5 K: the check
that the typed T is the engine's boiling point).  Entropy of vaporisation
(designer's arithmetic): 86.5, 109.0, 109.7 J/(mol K).  The rule of the row
(about 88) holds for toluene and fails by 25 % for the two liquids with
hydrogen bonds: the limit is on the page as an engine number.  Per kilogram
(needs N1): toluene about 360 kJ/kg against water's 2257, a factor 6.3.
Chart C3: ln P against 1/T for the three, 280 to 500 K (`propertyScan1D`,
`Psat_<c>`), then the same curves against T_b/T, where Trouton's rule is the
statement that they share a slope.  NEW HOME `trouton-rule`.  Links:
`{@vapour-pressure|...}`, `{@clapeyron-equation|...}`, `{@antoine-equation|...}`.
For water the page reads the reference EoS (H-3); `Hvap_water` appears only
in this design's measurement.

**8. Rate and temperature.**  Case D (form NOT run).  A rate constant with
an activation energy of 50 kJ/mol at 298.15 and 308.15 K: ratio 1.92
(designer's arithmetic, exp of (Ea/R)(1/T1 - 1/T2)).  Reason: the ratio is
exp(Ea dT / (R T^2)).  Fails with T and with Ea: the same Ea between 600 and
610 K gives 1.18; the page moves both and the rule "doubles every 10 K" is
seen to be one point of a surface.  Links: `{@arrhenius-law|...}`,
`how-do-we-know-k`.

**9. Film coefficients and the resistance that governs.**  Chart C4, on a
log bar, all in W/(m2 K):

| situation | value | case, row |
|---|---|---|
| N2 at 1 atm inside 16 mm tubes, Re 26 000 | 102.1 | case E (scratch), `hx h_inner` |
| water inside the same tubes, Re 46 600 | 10 959.8 | `steady/heat/heatExchanger02_geometry_U`, `kpi hx h_inner` |
| water across the bundle, Re 36 800 | 6533.4 | same, `kpi hx h_outer` |
| steam condensing as a film | 9693.1 | `steady/heat/condenser01_film_nusselt`, `kpi condenser h_condensation` |

Two decades between a gas and a liquid in the same tube at the same order of
Reynolds number, because h = Nu k / d and k differs by 24 (step 2).  The
overall coefficient of case E is 84.65 against the gas film's 102.1: the
small one governs (designer's arithmetic for the water-water exchanger from
its two films: about 4100 before the wall).  Analogy: resistances in series.
Holds because the same heat crosses each layer.  Fails with radiation (a
parallel path, not linear in the temperature difference) and with a fin (the
area is not common).  A second analogy, Chilton-Colburn
(`{@chilton-colburn-analogy|...}`): the mass-transfer coefficient from the
heat-transfer one; fails with form drag, where friction is not skin
friction.  Natural convection: absent, said (bad news 3).  Links:
`{@overall-heat-transfer-coefficient|...}`, `{@nusselt-number|...}`,
`heat-between-two-streams`, `one-flux-many-units`.

**10. Lines, tanks and the size of a plant.**  Read through the fact modules
of the chapters that own the cases (H-3): the water line of
`steady/hydraulics/pipe01_water_line` (velocity 1.278 m/s, Reynolds 149 291,
friction factor 0.01929, friction loss 7855 Pa, all golden rows) and the gas
line of `pipe09_isothermal_gas_line` (friction factor 0.01999, density
8.98 kg/m3): two fluids 110 times apart in density with the same friction
factor, because both are turbulent in a commercial pipe
(`{@friction-factor|...}`, `{@reynolds-number|...}`; the Moody chart is
`flow-in-a-line`'s and `moody02_correlation_sweeps`', not redrawn).  The tank
as a time constant tau = V/Q (`{@time-constant|...}`; `tank-response` holds
the run: 63.2 % after 240 s).  Analogy: an RC circuit.  Fails when the tank
is not mixed, or when the outflow depends on the level (ctrl24 in the same
chapter).  The cost of equipment against its size: link to `plant-cost`,
whose step gains the `defines` of `six-tenths-rule` (section 4).  The ranges
of practice for velocities and pressure drops: a link to the guide (H-5).

**11. What a logarithmic scale hides, and what a balance does not prove.**
(a) Reading the axis: halfway between 10 and 100 is their geometric mean; a
factor 2 is 0.30 of a decade and looks small.  (b) A decade that looks
straight proves no power law: chart C3 looks like three lines, and the
latent heat of water read from the same engine falls from 44 817 J/mol at
293.15 K to 40 660 at 373.15 K (measured through `Hvap_water`; on the page,
through the reference EoS).  (c) The closure of a balance is not the
accuracy of a number: the gas cooler closes to -7.5e-10 kW while its film
coefficient rests on one correlation and a gas viscosity that two models
price differently (`spread_mu_pct` of `transport02_chapman_enskog`); the
straight mole-fraction average of `mixing01_water_acetone` misses a measured
surface tension by 50 % in a run that closes every balance.  NEW HOME
`logarithmic-scale`.  Link `{@balance-closure|...}`.

### Charts

| id | axes | data | from |
|---|---|---|---|
| C1 | one log axis, m2/s, 1e-10 to 1e-4; second scale t = L^2/D for L chosen by the reader (1 um, 1 mm, 1 cm, 1 m) | six diffusivities | case A |
| C2 | log-log, viscosity against density, diagonals of constant nu | twelve fluids | case B |
| C3 | log P against 1/T; toggle to T_b/T | three `Psat` curves, 23 points each | case C, `psat.csv` as a fixture |
| C4 | one log bar, W/(m2 K), 10 to 1e5 | four film coefficients and three overall coefficients | cases E, heatExchanger02, condenser01 |

No Moody chart, no cost chart (owned elsewhere).

### Quiz (six) and problems (four)

Every keyed answer is computed by the quiz module from the facts (no typed
key).  Q1 the midpoint of a decade on a log axis.  Q2 a length ten times
larger: the diffusion time (100 times).  Q3 a gas at 10 bar: which of the
six ratios of step 2 change (density, kinematic viscosity, gas diffusivity).
Q4 a gas on one side and water on the other: which film to enlarge.  Q5 the
"doubling every 10 K" at 600 K.  Q6 three points aligned on log-log over
half a decade: what may be concluded.

Problems, open, worked solutions separate; each asks for the estimate first
and then names the case that checks it.  P1 the friction loss of
`pipe01_water_line` from f about 0.02 and the velocity, against the golden
7855 Pa.  P2 the area of the gas cooler of case E from the gas film alone,
against the case's 46.6 m2.  P3 the time for a solute to cross 1 cm of still
water, and the stirring that makes it irrelevant.  P4 the steam to bring a
10 m3 tank of water from 20 to 80 °C, from the two numbers of step 6.

## 3. The engine can and cannot (measured)

| number of the row | engine today | how |
|---|---|---|
| liquid density | yes | `rho_liquid_kernel`, `PropertyEvaluator.cpp:265` |
| gas density, anything per kg | NO | N1 |
| liquid and gas viscosity | yes | `viscosity_liquid` `:315`, `viscosity` `:308` |
| liquid and gas conductivity | yes | `:317`, `:310` |
| gas and liquid diffusivity | yes | `diffusivity` `:313`; `D_L_inf_<solute>_in_<solvent>` `:395`, with `diffusivity { returns infiniteDilution; infiniteDilution { default { model WilkeChang; } } }` (the engine's own refusal dictates the form) |
| surface tension | yes | `:404` (water 0.07231 N/m at 293.15 K); not used in the first version |
| latent heat, molar | yes | `Hvap_<c>` `:193` |
| vapour pressure against T | yes | `Psat_<c>` `:147` in `propertyScan1D` |
| normal boiling point | yes, indirectly | `T_bubble` `:408` of the pure liquid |
| molar volume of a gas | yes | `v_molar` `:300` |
| water: h, cp, v at (P, T) | yes | `steamTables` point, `SteamTables.cpp:175-178` |
| water: saturation h, s, latent | yes | `referenceEoS` saturation, `ReferenceEoSOp.cpp:179-184` |
| film coefficients, forced | yes | `heatExchanger`, `model geometry` (kpi `h_inner`, `h_outer`, `Nu_*`, `Re_*`) |
| film coefficient, condensation | yes | `condenser01_film_nusselt`, `h_condensation` |
| film coefficient, natural convection | NO | N2 |
| velocity, friction factor, pressure drop | yes | `pipe` (golden rows of pipe01, pipe09) |
| hydrostatic head | yes (form not run with 10 m) | `pipe`, `dP_elevation` |
| Arrhenius ratio | probably (not run) | `rateLawBench` `points`, `RateLawBench.cpp:285-305` |
| cost exponent | yes, owned by `plant-cost` | link |
| prices | out | row: "preços fora ou datados" |

Operation names verified in `src/propertyOps/PropertyOperation.cpp`:
`propertyPoint` `:218`, `propertyScan1D` `:223`, `steamTables` `:276`,
`referenceEoS` `:277`, `rateLawBench` `:308`, `transportBench` `:309`,
`heatTransferBench` `:296`, `frictionBench` `:299`.

## 4. Homes of concepts

New, in this chapter (each a `defines` whose card text the slice report
prints, as C747 acceptance 4):

| id | step | terms |
|---|---|---|
| `order-of-magnitude` | 1 | "order of magnitude", "decade" |
| `diffusion-time` | 3 | "diffusion time", "time of diffusion" |
| `trouton-rule` | 7 | "Trouton's rule", "entropy of vaporisation" |
| `logarithmic-scale` | 11 | "logarithmic scale", "log axis", "log-log" |

New, in another chapter: `six-tenths-rule` in `plant-cost`, on the step whose
sentence already defines it (`plantCostLesson.ts:81`); `defines` only, no
prose rewritten.

Marked, not moved (homes verified by `{ id: "<concept>"` in the lesson
files): `kinematic-viscosity`, `thermal-diffusivity`, `reynolds-number`,
`chilton-colburn-analogy` (`dimensionlessGroupsLesson.ts`), `latent-heat`,
`clapeyron-equation` (`pureFluidStatesLesson.ts`), `vapour-pressure`,
`antoine-equation` (`propertyOriginsLesson.ts`), `arrhenius-law`
(`knowKLesson.ts`), `time-constant` (`bodeLesson.ts`), `friction-factor`
(`flowInALineLesson.ts`), `overall-heat-transfer-coefficient`
(`heatBetweenTwoStreamsLesson.ts`), `equation-of-state`
(`twoRootsLesson.ts`); also `prandtl-number`, `schmidt-number`,
`lewis-number`, `peclet-number`, `nusselt-number`, `saturation`,
`balance-closure` (in `generated/conceptLinks.json`; home files not opened).

The individual film coefficient has no concept id today.  This design does
NOT give it a home here: its definition belongs to `heat-between-two-streams`
or to the entry chapter `local-balance` still to write
(`curriculumTree.ts:261`); the slice reports the mentions and pins nothing
new.

## 5. Slices

House rules of C747 section 5 apply unchanged (one lane, `bin/integrate
--plan` first, validation by reach, the nine acceptance items of a chapter
slice, the four of CLAUDE.md paragraph 3).  Models named: Sonnet builds;
the review is Fable (Opus if Fable is out).

| slice | content | owns | waits |
|---|---|---|---|
| R0 | independent review of THIS document against the code: every `file:line`, the three forms not run (bad news 9), the tree placement, H-2's rounding rule on every row of step 2 | this file | nothing |
| N1 | Main: molar mass of a state (section 6) | engine | nothing |
| K0a | cases A, B, C (section 2 and 10): README with run markers, `postDict` view where one applies, goldens recorded, `propertyManifest` pinned by `bin/choupo-import --pin`, `choupo-record` skill before authoring; Tutorials Guide rows and PDF, `docs/tutorials-catalogue.md`, `docs/ai` regenerated | three case directories | N1 (the mass-basis rows of A and C) |
| K0b | cases D, E, F; first act for D and F: run the form on scratch and report it before authoring; closures of E and F gated (mass, element, energy) | three case directories | nothing |
| K1 | the chapter with steps 1 to 6, charts C1 and C2, `ordersOfMagnitudeFacts.ts`, fixtures, tree, registry, the homes `order-of-magnitude` and `diffusion-time`, marks in the neighbours for those two, Theory Guide and EduTools Guide sections, PDFs, BRAIN row | the lesson, tool, facts and test modules of the chapter; shared files as C747 3.3 | K0a |
| K2 | steps 7 to 11, charts C3 and C4, quiz, problems, the homes `trouton-rule` and `logarithmic-scale`, `six-tenths-rule` on `plant-cost`, marks in the neighbours, the one-number test across the four chapters that share cases, PDFs, BRAIN | same modules; `plantCostLesson.ts` for one `defines` | K1, K0b |

Acceptance beyond C747's nine, for K1 and K2:

1. H-1 to H-8.  The report lists every number the reader sees with its case
   and row, and every number seen twice.
2. A test that fails if a head number or a ratio is a numeric literal in the
   lesson module.
3. Every `reason` and `fails` sentence of section 2 is on the page, and each
   `fails` that names an engine number reads it from a fixture.
4. The chapter after K1 is complete as a chapter (lead, limits, references,
   guides): K2 extends it; it is not a half page on `main`.

Evidence that closes K0a/K0b: each case exits 0, its goldens are recorded,
the numbers of section 10 are reproduced or the difference is reported with
its cause (the air fractions WILL differ: bad news 6).

## 6. Requests to Main (engine lane; none is built by this design)

| id | request | why | blocks |
|---|---|---|---|
| N1 | a property key for the molar mass of the state's composition (and, if Main prefers, mass-basis keys for the gas density and the heat capacities) in `propertyPoint` / `propertyScan1D`, with its row in the units table (`PropertyEvaluator.cpp:525-550`) | bad news 1 | steps 2, 3, 7 (per kg), chart C1 |
| N2 | a natural-convection correlation reachable from a case (a registered member of `heatTransferBench`'s family, or a unit's film model) | bad news 3 | nothing: the bar ships with the decade named as absent |
| N3 | a `liquidViscosity` block for glycerol from a primary source | bad news 5 | nothing |
| N4 | decision: is `Hvap_water` (the record's law) or the reference EoS the engine's latent heat of water where both can answer; and the same for `rho_liquid_water` against the kernel | bad news 2; BRAIN already lists the latent heats of water and ethanol as unanchored | nothing: H-3 chooses for the page |
| N5 | a second gas model's verdict on He and H2 at 293 K (`transportBench` `compare` already prints the window verdict): confirm or name the weakness | bad news 4 | nothing |
| N6 | `composition { air 1; }` in a props state expanding as `components ( air )` does | bad news 6 | nothing: the case writes the members |

## 7. Risks

| risk | likelihood | impact | mitigation |
|---|---|---|---|
| The page reads as a table of constants after all | medium | the row's first sentence is missed | H-5 as acceptance: no row without reason and limit; the reviewer R0 reads section 2 for it |
| A head number disagrees with the "known" one (k ratio 24 against the row's 23; diffusion times 0.04 s and 800 s against 0.1 and 1000) | certain | Vítor sees a number that is not his | H-2: the page shows the engine's value and its rounding; the difference is the lesson of step 1, said on the page |
| N1 slips | medium | K0a and K1 wait | K0b and R0 do not wait; no interim with a typed M |
| Engine weak values on the chart (bad news 4) are read as truth | medium | a wrong number learned | model named beside the value; `spread_*` shown; N5 |
| The chapter's marks collide with C720 folds or with a chapter slice of C747 in the lane | medium | red L4/L6 | one lane (C747 3.3); K1 and K2 enter that queue, not a second one |
| Shared cases re-recorded by another slice | low | a fixture drifts | fixtures regenerated by the slice's script; the one-number test |

## 8. What stays out

* Prices, cost indices and a cost-against-capacity chart (bad news 8).
* Any range of practice as a number on the page (H-5).
* Natural convection, radiation, boiling coefficients (`Rohsenow`, `ZuberCHF`
  exist in `heatTransferBench` as anchors only), two-phase pressure drop.
* Membranes, electrolytes, solids: no carried number of theirs is in the row.
* Surface tension (available; no step needs it).
* A Moody chart of this chapter's own.
* A film-coefficient concept home (section 4).
* Changes to `rules-of-thumb`.

## 9. Decisions (the architect's; R0 may overturn with evidence)

1. One chapter, not a family.
2. Id `orders-of-magnitude`, in `modelling` of branch 3, second.
3. The head number is the engine's value rounded by a declared rule (H-2); no
   carried number is typed.
4. One home per quantity (H-3): water's caloric numbers from the reference
   equation of state.
5. `rules-of-thumb` is a neighbour, not the home; ranges of practice stay in
   the Design Heuristics guide.
6. Costs: a link and one concept home in `plant-cost`.
7. N1 is requested first and nothing is built around its absence.

## 10. The measurement, reproducible

Scratch case A/B/C (`choupoProps <dir>`, `CHOUPO_HOME=/home/user/choupo`),
`constant/thermoPhysPropDict`:

```
recordType    thermophysicalPropertySystem;
schemaVersion 1;
components ( water air ethanol toluene );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel { model ideal; } }
    vapour { fugacityModel idealGas; }
}
transport
{
    liquid { viscosity { } thermalConductivity { }
             diffusivity { returns infiniteDilution; infiniteDilution { default { model WilkeChang; } } } }
    interface { surfaceTension { } }
    vapour { viscosity { model Chung; } thermalConductivity { model Eucken; } diffusivity { model Fuller; } }
}
```

Operations (each `type propertyPoint` unless said; state 293.15 K,
101 325 Pa unless said):

| op | composition | properties | result |
|---|---|---|---|
| water20 | water 1 | `rho_liquid_kernel`, `viscosity_liquid`, `thermal_conductivity_liquid`, `Cp_liquid_water`, `Hvap_water`, `Psat_water`, `surface_tension` | 998.2 kg/m3; 1.001e-3 Pa s; 0.5971 W/(m K); 75.50 J/(mol K); 44 817 J/mol; 2339 Pa; 0.07231 N/m |
| air20 | N2 0.7812, O2 0.2096, Ar 0.0092 (typed: provisional) | `v_molar`, `Z`, `viscosity`, `thermal_conductivity`, `Cp_ig` | 0.0240551 m3/mol; 1; 1.8124e-5 Pa s; 0.024745 W/(m K); 29.137 J/(mol K) |
| eth20 | ethanol 1 | density, viscosity, conductivity, `Cp_liquid_ethanol` | 793.4; 1.204e-3; 0.1656; 112.3 |
| tol20 | toluene 1 | the same for toluene | 866.4; 5.903e-4; 0.1330; 157.0 |
| dgas | water 0.02, N2 0.98 | `diffusivity` | 2.502e-5 m2/s |
| dliq | water 0.99, ethanol 0.01 | `D_L_inf_ethanol_in_water` | 1.224e-9 m2/s |
| v0, v25 | N2 1, at 273.15 and 298.15 K | `v_molar` | 0.02241; 0.02447 m3/mol |
| tbw, tbt, tbe | pure, P 101 325 Pa | `T_bubble` | 373.1; 383.8; 351.5 K |
| hvw, hvt, hve | pure, T = 373.15, 383.78, 351.44 K | `Hvap_<c>` | 40 660; 33 180; 38 560 J/mol |
| psat | `propertyScan1D`, T 280 to 500 K, n 23 | `Psat_water`, `Psat_ethanol`, `Psat_toluene` | CSV, 991.8 Pa to 2.639e6 Pa for water |
| w20 | `steamTables` point, 101 325 Pa, 293.15 K | | h 84.0131 kJ/kg, cp 4.18479 kJ/(kg K), v 1.001797e-3 m3/kg |
| sat | `steamTables` saturation at 373.124 K | CSV | psat 101 323.9 Pa, h_f 418 989.5, h_fg 2 256 541.5 J/kg |

Case B: `components ( water methanol acetone benzene cyclohexane
ethyleneGlycol glycerol chloroform H2 He CH4 CO2 N2 )`, the same transport
block; liquids `rho_liquid_kernel`, `viscosity_liquid`; gases `v_molar`,
`viscosity`, `thermal_conductivity`.  Results [kg/m3; Pa s]: water 998.2,
1.001e-3; methanol 793.1, 5.800e-4; acetone 795.7, 3.261e-4; benzene 878.4,
6.482e-4; cyclohexane 778.4, 9.664e-4; ethylene glycol 1115, 2.109e-2;
chloroform 1499, 5.675e-4; glycerol REFUSED (viscosity).  Gases [Pa s;
W/(m K)]: H2 7.965e-6, 0.1551; He 1.598e-5, 0.1245; CH4 1.087e-5, 0.03095;
CO2 1.466e-5, 0.01577; N2 1.753e-5, 0.02476; `v_molar` 0.02406 for all.

Case E: a copy of `tutorials/steady/heat/heatExchanger02_geometry_U` with
`components ( water N2 )`, `0/coldTube` set to `N2 60 kmol/h`, 300 K,
101 325 Pa, and `transport { vapour { viscosity { model Chung; }
thermalConductivity { model Eucken; } } }` appended (the engine refuses
without it, by name).  Exit 0: `h_inner` 102.127, `h_outer` 6533.37, `U`
84.650, `Nu_tube` 64.83, `Re_tube` 26 027, `Q_kW` 14.552,
`H_closure_gap_kW` -7.48e-10, "controlling resistance: tube-side".

Proposed case names (stems checked free: `heatExchanger01`-`05`,
`pipe01`-`10` and `rate01` exist; `headNumbers` is new):

| case | name | binary |
|---|---|---|
| A | `props/transport/headNumbers01_water_air_20C` | choupoProps |
| B | `props/transport/headNumbers02_fluid_map_20C` | choupoProps |
| C | `props/thermo/headNumbers03_boiling_and_vapour_pressure` | choupoProps |
| D | `props/kinetics/rate02_arrhenius_ten_kelvin` | choupoProps |
| E | `steady/heat/heatExchanger06_gas_in_tubes` | choupoSolve |
| F | `steady/hydraulics/pipe11_ten_metres_of_water` | choupoSolve |

## 11. Review (the designer's own, against the code, 2026-12-19)

Checked:

* Every operation type named: present in
  `src/propertyOps/PropertyOperation.cpp` at the line given.
* Every property key named: present in
  `src/propertyOps/PropertyEvaluator.cpp` at the line given, and each was
  RUN on scratch (section 10).  The three forms of bad news 9 were not.
* The golden rows quoted (heatExchanger02 `h_inner`, `h_outer`; condenser01
  `h_condensation`, `U_overall`; pipe01 `velocity`, `reynolds`,
  `frictionFactor`, `dP_friction`, `dP_elevation`; pipe09 `frictionFactor`,
  `density`): read in each case's `expected`.
* The homes of thirteen concepts: by the `defines` line in the lesson file.
* `rules-of-thumb`: lesson header and step titles read; bench and quiz
  modules not opened line by line (62 and 38 lines; their names and the
  header's statement were the evidence).
* Tree lines `:263-269`, `:535`, `:743` of `curriculumTree.ts`.

Corrected while writing:

1. The first draft took water's heat capacity and latent heat from the
   record keys beside `steamTables` numbers on the same page; the measurement
   showed two values for each (bad news 2), and H-3 was written.
2. The first draft listed four decades of film coefficients; natural
   convection was found to be an input, not a model, and was struck.
3. The first draft placed glycerol at the viscous end of the map; the engine
   refused it.
4. The first draft computed air with typed fractions and presented the
   result as the engine's air; it is now marked provisional, with N6.
5. The first draft kept an interim with a typed molar mass until N1; struck
   (decision 7).
6. The film-coefficient home was proposed here and withdrawn: the concept
   belongs to an earlier chapter.

Not checked, said plainly: the `references` the chapter will cite (none is
named; the slice verifies each, `check_lesson_references`); the prediction
device of `thermo-experiments` (named from its tree line, its component not
opened); `generated/designGuideIndex.json` (not opened); whether D1/D2
duplicate tests fire on the four new concepts (the slice reads each); the
`referenceEoS` state diagnostics; the handbook values against which bad news
4 judges the light gases.
