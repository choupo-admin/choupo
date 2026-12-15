# C721 -- the dimensionless groups of transport: one home, and homes for the concepts that had none

Design, 2026-12-15.  Request (BACKLOG C721, a finding of the C719 measurement,
`docs/design/c719-concept-links.md` section 6, F2 and F3): Reynolds, Schmidt,
Prandtl, Sherwood, Nusselt, Biot are used across the chapters and no section
is their explanation, so a concept link (`defines` on a home step, `{@id|text}`
at a mention) has nowhere to point.  The architect left `reynolds-number`
without a home until this item (BACKLOG C719).

Adopted principles (external review 12-15, BACKLOG C720): one home per
definition and derivation; the local context (which characteristic length in
this equipment) stays in the chapter that uses it; a chapter is an
intellectual unit, not a size; no imposed path.

Everything counted below was measured on 2026-12-15 on this tree (merge of
`claude/choupo-simulator-new-session-s494v2` at `0c8b90f6a4`; 38 concepts in
`generated/conceptLinks.json`) with the script of section 10 and the scratch
case of section 11, run on the primary binary (`choupoProps`, engine commit
`549b91d00d` as printed in the result).  This design builds nothing.

## 0. Bad news first

1. **The engine has no key for any property group.**  `propertyPoint` and the
   scans know viscosity, conductivity, diffusivity, density and heat capacity
   (`src/propertyOps/PropertyEvaluator.cpp:232-322`), not Pr, Sc, Le, the
   kinematic viscosity or the thermal diffusivity; `Re` exists only inside
   units and as an INPUT of the benches.  The three functions that define
   Re, Pr and Sc exist (`src/thermo/Dimensionless.H:56,63,69`) and no
   property operation calls them.  With "zero physics in TypeScript", the
   chapter's numbers wait for an engine slice (E1, section 6).  The text,
   the homes and the links do NOT wait: they are slices G1 to G3.
2. **Liquid water's heat capacity has two values in the engine's answers.**
   With `pureFluids { water { method IF97; } }` the viscosity and the
   conductivity come from the IAPWS releases, but the only liquid c_p key,
   `Cp_liquid_<comp>`, reads the record's law
   (`PropertyEvaluator.cpp:232-242`), and water's record is the constant
   75.5 J/(mol K) (`data/standards/components/water.dat:110-115`): measured
   75.5 at 25 degC and again at 80 degC.  A Prandtl number of water built on
   it mixes two sources for one fluid (rule "one quantity, one value").  E2.
3. **There is no viscous liquid with complete, reviewed records.**
   `glycerol.dat` has no `liquidViscosity` block (the run refuses by name).
   Of 657 records, 402 carry a liquid-viscosity law, 381 a liquid
   conductivity, 516 a liquid heat capacity; the candidates that carry all
   three (ethylene glycol, n-hexadecane) are `reviewStatus interim`, so the
   run announces them under UNVERIFIED DATA.  The chapter shows them with
   that word; a glycerol record with its primary source is request E3.
4. **A vapour key answers at a liquid state for a generic component.**
   `viscosity` of pure ethylene glycol at 25 degC and 1 bar returned
   6.74e-6 Pa s (a hypothetical vapour, Chung) with no refusal; only the
   IF97 route refuses (`PropertyPoint.cpp:209-214` guards availability, not
   phase).  The witness case therefore asks liquid keys at liquid states
   and vapour keys at gas states, and E1 must not build `Pr` on a phase that
   is not there.  Reported to Main as a finding, not fixed here.
5. **No natural-convection correlation in the engine**: no Grashof or
   Rayleigh number in `src/` (grep, zero hits); the exchanger sizing takes a
   DECLARED natural-convection coefficient
   (`src/postProcessing/sizing/ShellTubeHX.cpp:671`).  The two groups are
   named in the chapter's limits and get no home and no number.
6. **Three references could not be verified in this session** (no
   `~/Choupo-Literature` on this machine, Open Library did not answer):
   Incropera & DeWitt, Schmidt 1929, Nusselt 1915.  They are not in section
   8; the builder with the PDFs may add them through
   `check_lesson_references`.

## 1. Decisions

### D1. One new chapter is the home of the groups: `dimensionless-groups`

Title: **"Dimensionless groups: ratios of mechanisms"**.  Lesson module
`gui/src/ui/methods/dimensionlessGroupsLesson.ts`, tool
`DimensionlessGroupsTool.tsx`, handbook form (`lessonDocument.tsx`, as
`rankine-cycle`).  Level `intro`.

Place: node `modelling` ("Dimensional analysis and scales",
`gui/src/ui/methods/curriculumTree.ts:261-274`), as its FIRST chapter and
its `entry`, before `correlation-simplicity` and `fast-and-slow`.  Reason for
the order: `correlation-simplicity` opens on the Pi theorem and uses Re, Pr
and Nu from its second step on (`correlationSimplicityLesson.ts:110,141`)
without saying what they compare; the new chapter is what it presupposes.
The order is a listing, not a gate: every chapter still opens alone.

Why a new chapter and not sections added to `correlation-simplicity`:

* `correlation-simplicity` is one argument in 15 steps and 6 limits (869
  lines): the Pi theorem counts the groups, similarity and slaving explain
  why the function of them is simple.  "What does Pr compare, and what is it
  for water" is a different unit.  Adding eight definitions to it would make
  it a chapter by size.
* The Pi theorem stays where it is.  Its step keeps the foundation ("why
  groups at all, and how many") and gains `defines: pi-theorem`; the new
  chapter links to it and does not repeat it.  One home per derivation.

Rejected: (a) homes scattered where each group is used most (Re in
`flow-in-a-line`, Pr in `correlation-simplicity`, Sc in `chromatography`):
measured, Schmidt's only module is `chromatography`, in "Sources and
conventions behind the numbers", which is no explanation, and the heat/mass
analogy that ties Pr, Sc, Nu and Sh has no chapter at all; (b) a glossary
page (a second home, rejected in C719 section 10).

### D2. What the chapter owns and what stays local

The chapter owns the definition, the two mechanisms compared, the derivation
of the group from the scaled balance, and the property groups' values.  The
characteristic length, the velocity and the correlation of each equipment
stay in the chapter that uses them, which links here at its first mention.

| concept id | home | today (lesson modules, word count) | terms (and `not`) |
|---|---|---|---|
| `kinematic-viscosity` | NEW step 1 | correlationSimplicity 1 | "kinematic viscosity", "momentum diffusivity" |
| `thermal-diffusivity` | NEW step 1 | psychro 2, correlationSimplicity 1 | "thermal diffusivity" |
| `reynolds-number` | NEW step 2 | 9 modules, 69 mentions; titled in correlationSimplicity ("Critical Reynolds numbers ...") and flowInALine ("Reynolds numbers between 2300 and 4000"), neither a definition | "Reynolds number", "Reynolds numbers" (NOT bare "Reynolds": 28 of the mentions in correlationSimplicity are the person and his experiment) |
| `prandtl-number` | NEW step 3 | correlationSimplicity 7 | "Prandtl number" |
| `schmidt-number` | NEW step 3 | chromatography 5 | "Schmidt number" |
| `lewis-number` | NEW step 3 | psychro 5, whichTowel 4, drying 2, oneFluxManyUnits 2, dryerSelection 1, whyDidItNotDry 1 | "Lewis number"; `lewis-factor` (home merkel, exists) is a DIFFERENT concept and the step says how they relate |
| `peclet-number` | NEW step 4 | breakthrough 6, chromatography 4, equilibriumOrRateBased 3, correlationSimplicity 1 | "Péclet number", "Peclet number" |
| `nusselt-number` | NEW step 5 | correlationSimplicity 10, drying 1, thiele 1 | "Nusselt number" |
| `sherwood-number` | NEW step 5 | batchAdsorption 8 (a step "Sherwood number of a stirred tank."), drying 2 | "Sherwood number" |
| `stanton-number` | NEW step 5 | correlationSimplicity 1 | "Stanton number" |
| `chilton-colburn-analogy` | NEW step 6 | transferUnit 10, psychro 4 (pattern `Chilton|Colburn|j-factor`) | "Chilton-Colburn", "j-factor", "j factor" |
| `biot-number` | NEW step 7 | batchAdsorption 7 (step "Intraparticle resistance and the Biot number": the MASS Biot of a particle, local context) | "Biot number" |
| `damkohler-number` | NEW step 8 | reactorBalances 3, levenspiel 1 | "Damköhler number", "Damkohler number" |
| `pi-theorem` | correlationSimplicity > "Number of dimensionless groups: the Pi theorem" (exists, `correlationSimplicityLesson.ts:68`) | correlationSimplicity 7; FastSlowTool.tsx 1 | "Pi theorem", "Buckingham" |

Groups that keep their home in the chapter of their equipment (one module
uses each; the definition IS the local derivation); the new chapter's step 9
lists them in one table, each a link:

| concept id | home (exists unless noted) | measured |
|---|---|---|
| `hatta-number` | oneFluxManyUnits > "Reaction in the liquid film" (declared, C719 S1) | 1 module |
| `thiele-modulus` | thiele > "Thiele modulus" (declare) | 1 module, 11 mentions |
| `weisz-modulus` | thiele > "Weisz modulus" (declare) | 1 module |
| `mach-number` | lavalNozzle > "Sound: the Mach number" (declare; gasLine has "Mach number and choked flow", which becomes the local use and links) | 2 modules, 33 mentions |
| `archimedes-number` | fluidisedBeds > "Minimum fluidisation velocity" (declare) | 1 module, 3 mentions |
| `friction-factor` | flowInALine > "Friction factor" (C719 second pass; titled in 3 modules, a C720 fold) | 6 modules |

Not given a home: Grashof, Rayleigh (no engine model, bad news 5), Fourier
number (zero mentions in the lessons), Froude and Weber (one mention; the
engine uses them only inside the two-phase pipe pattern,
`src/unitOperations/hydraulics/Pipe.cpp:343-344`), Bodenstein (one mention),
Euler and power number (zero).  Each is named once in step 9 as "not in this
tree" with no link.  A home is added the day a chapter uses one.

### D3. The homeless concepts that are not groups: each has another natural home

C721's title also lists the F2 concepts of C719.  None of them belongs in
this chapter; none needs new writing except where said.

| concept | decision | reason (measured) |
|---|---|---|
| mass-transfer coefficient | done | home since C719 S4: oneFluxManyUnits > "Film coefficients and their driving forces" (`generated/conceptLinks.json`) |
| Poynting factor | `defines: poynting-factor` on mixtureEquilibrium > "Two ways to write the fugacity of the liquid" | 4 of mixtureEquilibrium's 8 mentions are in that step, which derives the liquid fugacity it corrects; the step already holds `fugacity` (one step, two concepts is allowed, C719 section 6).  Six other modules mention it |
| time constant | `defines: time-constant` on bode > "The first-order lag of a stirred tank" (`bodeLesson.ts:138`) | that step derives it from the engine's own balance (it cites `DynamicCSTR.cpp:629`); fastSlow uses it ten times as a given ("the time constant of a tank is its holdup over the flow", `fastSlowLesson.ts:100`) and links.  The architect confirms (the alternative is fastSlow, same node as this chapter) |
| exergy | home `what-is-exergy`, BLOCKED | the chapter exists (`WhatIsExergyTool.tsx`, 119 mentions) but has no lesson module, so it cannot carry `defines` (C719 D1, rejected (c)); it gains the home when it becomes a lesson module (C719 follow-up "the sixteen inline-TSX chapters").  Four modules would link |
| Antoine equation | `defines` on propertyOrigins > "Correlated values: vapour pressure and the acentric factor" | 12 of 20 mentions; shares the step with `vapour-pressure` |
| KKT conditions | `defines` on the optimizers step that states them (optimizers 9, quasiNewton 9; the builder reads which) | `lagrange-multiplier` already lives in optimizers |
| Ergun equation | `defines` on fluidisedBeds > "Minimum fluidisation velocity" | 13 of 20 mentions; breakthrough, glassAdsorber, lubScaleup link |
| phase rule | NOT here | one mention in each of three modules; its home is the unwritten `toWrite: gibbs-chemical-potential` branch (`curriculumTree.ts:147`); a writing item for that branch |

### D4. Numbers come from the engine; the page divides nothing

The property groups are engine keys (request E1).  Until E1 lands the
chapter ships with its text, formulas, homes and links and NO value table
(slices G1 to G3); G4 adds the numbers.  No slice computes `c_p mu / k` in
TypeScript, not even "for now".

### D5. The witness is a properties case

`tutorials/props/transport/groups01_water_air_oil` (new, G4): one package,
`components ( water air ethyleneGlycol nHexadecane )` (`air` expands to N2,
O2, Ar: measured, the composition is then written on those three), water on
IF97, vapour transport Chung / Eucken / Fuller, liquid viscosity and
conductivity from each record's law, liquid diffusivity
`returns infiniteDilution` with Wilke-Chang.  Operations: one
`propertyPoint` per fluid state, one `propertyScan1D` over T per fluid
(the curves of the figure).  The dictionary of section 11 is the scratch
form; the builder authors the shipped one with the `choupo-record` skill.

## 2. What the engine does today (file:line)

| fact | where |
|---|---|
| Re, Pr, Sc are defined once, as stateless functions, with the basis note that c_p is mass-specific | `src/thermo/Dimensionless.H:56`, `:63`, `:69` (note at `:42-45`) |
| their only callers are three Nusselt correlations and one Sherwood correlation | `unitOperations/heatTransfer/htc/DittusBoelter.H:60-61`, `Gnielinski.H:71-72`, `Kern.H:73-74`, `unitOperations/membrane/massTransfer/SchockMiquel.H:67-68` |
| the pipe computes its own Reynolds number inline (a second spelling of the formula) | `unitOperations/hydraulics/Pipe.cpp:507` |
| laminar below 2300, a transition band to 4000, each friction correlation saying so on its own line | `unitOperations/hydraulics/Pipe.H:69-81`; `hydraulics/friction/FrictionFactorCorrelation.cpp:86,164,181,211` |
| Dittus-Boelter: Nu = 0.023 Re^0.8 Pr^n, window Re >= 1e4, 0.7 <= Pr <= 160 | `DittusBoelter.H:34,63,66` |
| Gnielinski: window 3000 < Re < 5e6, 0.5 < Pr < 2000, extrapolation announced | `Gnielinski.H:39,76-79` |
| Sherwood correlations: Sh = a Re^b Sc^c (spacer channel, stirred cell); fixed bed, Wakao & Funazkri | `SchockMiquel.H:35,69`; `massTransfer/StirredCell.H:107`; `unitOperations/batch/BedTransportCorrelations.H:47,124` |
| a drop: Nu = Sh = 2 as the starting value, Ranz-Marshall; the film Lewis number is checked against the Le = 1 assumption | `unitOperations/heatTransfer/SprayDryer.cpp:618,667,693-704` |
| Péclet of a tray's liquid, Pe = Z^2/(D_E theta_L); and the CELL Péclet number of a numerical scheme (another sense) | `unitOperations/distillation/TrayEfficiency.cpp:89`; `unitOperations/membrane/transport/PoreNernstPlanck.H:108` |
| Damköhler printed by the CSTR and the PFR for a first-order law, Da = k tau | `unitOperations/reactor/CSTR.cpp:574,585`; `PFR.cpp:600,634` |
| the batch dryer ASSUMES a small Biot number and says so; it computes none | `unitOperations/batch/BatchDryer.H:108`, `BatchDryer.cpp:435` |
| no Hatta, Stanton, Grashof or Rayleigh number anywhere in `src/` | grep, zero hits (section 10) |
| property keys: vapour `viscosity`, `thermal_conductivity`, `D_gas` (components 0 and 1); liquid `viscosity_liquid`, `thermal_conductivity_liquid`, `D_L_inf_<solute>_in_<solvent>`, `D_L_effective`; `Cp_liquid_<comp>`, `rho_liquid_<comp>`, `rho_liquid_kernel`, `Cp_ig`, `v_molar`, `surface_tension` | `src/propertyOps/PropertyEvaluator.cpp:308-322,329-330,395-401,404-406,236-242,251-256,265-270,274,300`; units at `:539-550` |
| no key for Pr, Sc, Le, kinematic viscosity, thermal diffusivity, vapour mass density | same file, read whole key list by grep (section 10) |
| the door for a unit's liquid density, viscosity, surface tension, conductivity, diffusivity | `src/thermo/LiquidPropertyDoor.H:64,113`; the props keys `viscosity_liquid` and `thermal_conductivity_liquid` call the package directly (`PropertyEvaluator.cpp:316,319`), the diffusivity of a mixture goes through the door (`:378`) |
| `propertyPoint` adds a transport key only when the package can supply it and says once when it omits one | `src/propertyOps/PropertyPoint.cpp:194-217` |
| operations registered: `propertyPoint`, `propertyScan1D`, `heatTransferBench`, `frictionBench`, `transportBench` | `src/propertyOps/PropertyOperation.cpp:213,218,284,286,296` |
| `heatTransferBench` sweeps every registered Nusselt correlation over a Reynolds grid for a LIST of Prandtl numbers and writes a CSV | `src/propertyOps/HeatTransferBench.cpp:125-146`; grid in `ReynoldsSweep.H`; shipped use `tutorials/props/hydraulics/moody02_correlation_sweeps` (Pr 0.7, 7, 70) |
| a chapter runs a witness with dictionary overrides in the browser | `gui/src/case/methodRun.ts:251` (`useMethodRun`), `:379` (sweep); used by `CorrelationSimplicityTool.tsx:1123` |

### 2.1 Measured: the fluids (scratch, section 11; 1 bar)

Engine values, read from the result's `diagnostics`.  The last four columns
are THIS DESIGN's arithmetic on them (by hand, to size the chapter); in the
product they are engine keys (E1) and the builder re-reads every one.

| fluid, state | mu, Pa s | k, W/(m K) | c_p, J/(kg K) | rho, kg/m3 | nu, m2/s | alpha, m2/s | Pr |
|---|---|---|---|---|---|---|---|
| water, 25 degC (IF97 transport; c_p the record's 75.5 J/(mol K), see E2) | 8.900e-4 | 0.6065 | 4191 | 997.0 | 8.93e-7 | 1.45e-7 | 6.15 |
| water, 80 degC | 3.540e-4 | 0.6670 | 4191 | 971.8 | 3.64e-7 | 1.64e-7 | 2.22 |
| air (N2 0.7812, O2 0.2095, Ar 0.0093), 25 degC; Chung, Eucken, ideal gas | 1.836e-5 | 0.02508 | 1006 | 1.168 | 1.57e-5 | 2.13e-5 | 0.737 |
| ethylene glycol, 25 degC (record interim) | 1.699e-2 | 0.2564 | 2403 | 1110 | 1.53e-5 | 9.61e-8 | 159 |
| ethylene glycol, 80 degC | 3.145e-3 | 0.2604 | 2662 | 1059 | 2.97e-6 | 9.24e-8 | 32.1 |
| n-hexadecane, 25 degC (record interim) | 3.093e-3 | 0.1415 | 2212 | 769.1 | 4.02e-6 | 8.32e-8 | 48.4 |

| pair, 25 degC | D, m2/s (model) | Sc | Le = alpha/D |
|---|---|---|---|
| water vapour in N2, at the air composition (`D_gas`, Fuller) | 2.611e-5 | 0.602 | 0.817 |
| O2 in liquid water (`D_L_inf_O2_in_water`, Wilke-Chang) | 2.298e-9 | 389 | 63 |
| ethylene glycol in liquid water (Wilke-Chang) | 1.372e-9 | 651 | 106 |

What the numbers teach, and the chapter says in this order:

* Air and water have nearly the same kinematic viscosity scale reversed:
  air's nu is 17.6 times water's although its mu is 48 times smaller.  The
  Reynolds number reads nu, not mu.
* Pr spans 0.74 (air) to 159 (cold glycol), and heating glycol from 25 to
  80 degC divides it by five; alpha barely moves (9.6e-8 to 9.2e-8).  The
  swing of Pr with temperature is the swing of the viscosity.
* In a gas Pr, Sc and Le are all of order one (0.74, 0.60, 0.82): momentum,
  heat and mass diffuse by the same molecular motion.  In a liquid Sc is in
  the hundreds while Pr is of order ten: mass diffuses far more slowly than
  heat, so the concentration film is the thinnest of the three.
* Water in a 25 mm tube at 0.05 m/s: Re = 1400 at 25 degC and 3430 at
  80 degC (nu ratio 2.45).  The same line, the same flow, laminar cold and
  inside the engine's 2300 to 4000 band hot.

## 3. The chapter, section by section

Handbook form.  Every step that is a home carries `defines` and a sentence
that NAMES its concept (rule L8, `gui/tests/conceptLinks.test.ts:240`: the
card quotes it).

**Opening (`lead`, ten minutes).**  A balance has terms; each term is a
mechanism (convection, molecular transport, reaction, transfer across a
film).  Dividing two terms leaves a number without units that says which
mechanism wins.  One fluid, three numbers (water at 25 degC: nu, alpha, D of
a solute), one live table.  States what the chapter is not: it does not
count groups (the Pi theorem does, link) and it gives no correlation for an
equipment (each chapter of an equipment does, links).

**Step 1 -- Three diffusivities with one unit.**  Newton's, Fourier's and
Fick's laws written as flux = diffusivity x gradient of a concentration
(momentum per volume, energy per volume, moles per volume).  Homes:
`kinematic-viscosity`, `thermal-diffusivity`.  Formula: nu = mu/rho,
alpha = k/(rho c_p); the basis note of `Dimensionless.H:42-45` (c_p per
mass) in the glossary.  Table T1 (G4): the fluids of 2.1.

**Step 2 -- Reynolds number: convection of momentum against its diffusion.**
Home `reynolds-number`.  Derivation: scale the momentum balance with U and
L; the ratio of the inertial to the viscous term is U L / nu.  Equivalent
reading as a ratio of times, L^2/nu against L/U.  The local context is
named and linked, not repeated: the pipe's diameter and the 2300 to 4000
band (`{@...}` to flowInALine), the particle's diameter (fluidisedBeds), the
history of the critical value (correlationSimplicity > "Critical Reynolds
numbers ...").  Knob K1 and K2 (G4).

**Step 3 -- Prandtl, Schmidt, Lewis: ratios of properties alone.**  Homes
`prandtl-number`, `schmidt-number`, `lewis-number`.  Pr = nu/alpha,
Sc = nu/D, Le = alpha/D = Sc/Pr.  They contain no velocity and no length:
they belong to the fluid and its state.  Figure F1 (G4): Pr against T for
the four fluids, from the scans.  The relation to the existing
`lewis-factor` (merkel) is stated here in one sentence and linked; the
factor's own derivation stays in merkel.

**Step 4 -- Péclet number: convection against diffusion of heat or mass.**
Home `peclet-number`.  Pe_h = U L/alpha = Re Pr, Pe_m = U L/D = Re Sc.
Names the forms the tree uses, each a link to its local step: axial
dispersion of a bed (breakthrough, chromatography), the liquid on a tray
(equilibriumOrRateBased; engine `TrayEfficiency.cpp:89`).  States that the
cell Péclet number of a numerical scheme is another quantity (mesh size as
the length).

**Step 5 -- Nusselt, Sherwood, Stanton: a coefficient made dimensionless.**
Homes `nusselt-number`, `sherwood-number`, `stanton-number`.  Nu = h L/k is
the wall gradient scaled by L (convection against pure conduction through
the same fluid layer); Sh = k_c L/D likewise; St = Nu/(Re Pr) is the
transferred heat over the heat carried past.  The fluid's own conductivity,
not the wall's: the contrast with Biot is announced.  Figure F2 (G5): the
engine's Nusselt correlations against Re at the Prandtl numbers of the
chapter's fluids (`heatTransferBench` sweep with the `Pr` list overridden by
the values of T1), each curve drawn only inside its window
(`Gnielinski.H:76-77`, `DittusBoelter.H:66`).  Link to
`mass-transfer-coefficient` and `overall-heat-transfer-coefficient`
(existing homes).

**Step 6 -- The analogy: why Nu(Re, Pr) and Sh(Re, Sc) have one form.**
Home `chilton-colburn-analogy`.  The scaled heat and species balances are
the same equation with Pr replaced by Sc; the j-factors.  The engine shows
the same thing by construction: the Nusselt and the Sherwood correlations
call the same `reynolds()` (`DittusBoelter.H:60`, `SchockMiquel.H:67`).
Where it fails (form drag, high flux, Pr or Sc far from the fitted range)
goes to Limits.  No number is produced by the analogy on this page: the
engine has no operation that converts a Nusselt correlation into a Sherwood
one, and the page does not do it in TypeScript.

**Step 7 -- Biot number: resistance inside against resistance outside.**
Home `biot-number`.  Bi = h L/k_solid (heat) and k_c L/D_eff (mass): the
SAME letters as Nu and Sh with the solid's property, hence the opposite
question (is the inside uniform?).  Local context linked: batchAdsorption >
"Intraparticle resistance and the Biot number" (the particle), and the
dryers, where the engine assumes a small Biot and says so
(`BatchDryer.H:108`).

**Step 8 -- Damköhler number: reaction against transport.**  Home
`damkohler-number`.  Da = tau/t_reaction; for a first-order law k tau, the
number the engine prints (`CSTR.cpp:574`, `PFR.cpp:600`).  The time-scale
reading links `time-constant` (bode) and fast-and-slow.  Thiele and Hatta
are the same idea with diffusion as the transport: introduces step 9.

**Step 9 -- The family, on one page.**  One table: group, ratio, formula,
home.  Rows link to the homes of D2 (this chapter's thirteen, plus
`hatta-number`, `thiele-modulus`, `weisz-modulus`, `mach-number`,
`archimedes-number`, `friction-factor`, `pi-theorem`).  The groups with no
home (D2, last paragraph) are listed as names without a link and the words
"not used in this tree".

**Knobs (G4; each is one override of the witness's `propsDict`).**

| knob | key | domain | default |
|---|---|---|---|
| K1 fluid | which operation's rows are read (no rerun) | water, air, ethylene glycol, n-hexadecane | water |
| K2 temperature | `state { T }` of the point | each fluid's liquid window from its records; air 250 to 600 K; a refusal is shown as the engine's sentence | 298.15 K |
| K3 velocity, K4 length | E1b's `scales {}` block | 0.001 to 30 m/s; 1 mm to 1 m | 1 m/s, 25 mm |

Buttons that write the knobs: "water in a 25 mm tube", "air over a 1 m
plate", "glycol, cold" and "glycol, hot" (the fivefold swing of Pr).

**Predictions (`lessonPredict.tsx`).**  (1) Air or water: which has the
larger kinematic viscosity?  (2) Heat ethylene glycol from 25 to 80 degC:
does Pr rise, fall by a tenth, or fall by a factor near five?  (3) In liquid
water, which film is thinnest: velocity, temperature, or the concentration
of dissolved oxygen?  (4) Water vapour in air: is Le closer to 0.01, 1 or
100?

**Problems, with closed solutions (states used nowhere else in the tree;
every number re-read from the engine in G5):**

1. Water at 0.05 m/s in a 25 mm tube, 25 and 80 degC: Re 1400 and 3430; the
   regime changes with temperature alone.
2. Ethylene glycol at 80 degC, 0.5 m/s, 40 mm tube: Re near 6700, Pr 32:
   inside Gnielinski's window, below Dittus-Boelter's 1e4
   (`DittusBoelter.H:66`); the answer is which correlation may be read.
3. n-Hexadecane at 25 degC, Pr 48: the thermal film is thinner than the
   velocity film by about Pr^(1/3) = 3.6 (the exponent is the laminar
   boundary layer's, linked to correlationSimplicity > "The boundary layer
   slaved to the outer flow", not derived again).
4. Oxygen in water, Sc 389 against Pr 6.15: Le = 63; a wall that is
   isothermal within a film thickness is not uniform in concentration.
5. Water vapour in air, Le 0.82: why the wet-bulb and the adiabatic
   saturation temperatures nearly coincide for this pair and not for an
   organic solvent in air (link `wet-bulb-temperature`, `lewis-factor`).

**Limits (each cites the engine's line).**

* The groups are ratios of ESTIMATES of terms; a group of order one decides
  nothing.
* Properties at one state: a film with a large temperature difference has
  no single Pr (the glycol swing); the engine's correlations take the
  properties they are handed (`Gnielinski.H:71-72`).
* The vapour transport is a dilute-gas estimate (Chung, Eucken, Fuller, as
  the run prints); air's Pr of 0.737 carries their error.  No measured
  transport datum is in the catalogue (`TransportBench.H`, "this catalogue
  holds NO measured transport data").
* Liquid diffusivities are Wilke-Chang at infinite dilution.
* The two interim records (UNVERIFIED DATA, as the run announces).
* No natural-convection correlation, no Grashof or Rayleigh number (zero
  hits in `src/`; a declared coefficient only, `ShellTubeHX.cpp:671`); no
  Fourier number: transient conduction in a solid is not a
  chapter.
* The analogy is stated, not computed (step 6).
* A vapour key answers for a liquid state of a generic component (bad
  news 4): the chapter's states are chosen so that none is asked.

## 4. Figures and where each number comes from

| id | what | source |
|---|---|---|
| T1 | the fluids: mu, k, c_p, rho, nu, alpha, Pr | `propertyPoint` rows of the witness; nu, alpha, Pr from E1's keys |
| T2 | the pairs: D, Sc, Le | `D_gas`, `D_L_inf_*`; Sc and Le from E1's keys |
| F1 | Pr against T, four fluids, log axis | `propertyScan1D` CSVs of the witness |
| F2 | Nu against Re at the fluids' Pr, each correlation inside its window | `heatTransferBench` sweep, `Pr` list overridden with T1's values |
| T3 | the family table of step 9 | no number; links generated from the concept index |

One shared module `gui/src/case/dimensionlessFacts.ts` parses the run once;
`gui/tests/dimensionlessGroupsOneNumber.test.ts` holds every repeated number
(Pr of water in the opening, T1, F1's marked point, problems 1 and 4; Sc of
O2 in T2 and problem 4) to one value, on the pattern of
`electrolyteSectionOneNumber.test.ts`.  Every number carries its
`OriginMark`.

## 5. The links

Measured in the comment-stripped text of the 137 lesson modules (section
10).  "Marks" = modules that mention the term and are not the home: the
upper bound of first-mention marks before other senses are removed.

| concept | marks in lesson modules | modules |
|---|---|---|
| reynolds-number | 9 | correlationSimplicity, flowInALine, fluidisedBeds, pumpSystem, gasLine, chromatography, controlValve, drying, whyDidItNotDry |
| lewis-number | 6 | psychro, whichTowel, drying, oneFluxManyUnits, dryerSelection, whyDidItNotDry |
| peclet-number | 4 | breakthrough, chromatography, equilibriumOrRateBased, correlationSimplicity |
| nusselt-number | 3 | correlationSimplicity, drying, thiele |
| sherwood-number | 2 | batchAdsorption, drying |
| damkohler-number | 2 | reactorBalances, levenspiel |
| chilton-colburn-analogy | 2 | transferUnit, psychro |
| thermal-diffusivity | 2 | psychro, correlationSimplicity |
| prandtl-number, schmidt-number, biot-number, stanton-number, kinematic-viscosity | 1 each (5) | correlationSimplicity, chromatography, batchAdsorption, correlationSimplicity, correlationSimplicity |
| **this chapter's concepts** | **35** | 20 distinct modules |
| poynting-factor | 6 | databaseToParameters, fittedModelLimits, fourWaysMixture, propertyTrust, psychro, residueCurves |
| time-constant | 5 | fastSlow, drying, vanHeerden, whatIsTemperature, whichTowel |
| antoine-equation | 3 | propertyTrust, letdown, openMolecularTools |
| kkt-conditions | 3 | of optimizers, quasiNewton, activeSetQp, interiorPoint minus the home |
| ergun-equation | 3 | breakthrough, glassAdsorber, lubScaleup |
| mach-number | 1 | gasLine |
| **the other homes of D2 and D3** | **21** | |

Total: at most 56 marks and 14 + 9 new `defines`: the fourteen of D2's
first table (thirteen in the new chapter, `pi-theorem` on its existing
step), and nine on existing steps (`thiele-modulus`, `weisz-modulus`,
`mach-number`, `archimedes-number`, `poynting-factor`, `time-constant`,
`antoine-equation`, `kkt-conditions`, `ergun-equation`).  `friction-factor`
is C719's second pass; `exergy` and the phase rule are left to their items
and are in neither count.

Also mentioned in tool TSX prose, which rule L4 does not read (C719 section
9): Reynolds in 6 tool files, Nusselt in 1 (CorrelationSimplicityTool, 22
times), Mach in 3, Damköhler, Biot, Sherwood, Péclet, Lewis in 1 or 2 each.
These take `<ConceptLink>` where the sentence introduces the group; not
counted, not required by the gate.

Predictable `other-sense` rows and how the terms avoid them:

| word | other sense in the tree | handled by |
|---|---|---|
| Reynolds | the person and the 1883 experiment (correlationSimplicity, 28 mentions) | term is "Reynolds number(s)", never bare |
| Prandtl, Nusselt, Sherwood, Schmidt, Stanton, Biot | a person, a book's author (Sherwood, Pigford & Wilke), the engine's Nusselt FILM condensation | terms always carry "number" |
| Péclet | the cell Péclet number of the numerical scheme (breakthrough > "Numerical scheme, integral check and Péclet number") | an `other-sense` row for that step if the mention precedes the physical one; the home says the cell number is another quantity |
| Lewis | `lewis-factor` (exists); "Lewis relation" | terms "Lewis number" only; psychro's and merkel's "Lewis factor" stay with the existing concept |
| Rayleigh | the `rayleigh` chapter (batch distillation) | no `rayleigh-number` concept is declared |
| Fourier, Euler, Bond | Fourier's law, Euler's method, a chemical bond | no concept declared |
| Thiele | McCabe-Thiele (9 of 10 modules, C719 D2) | term "Thiele modulus" |
| time constant | none found: control, mixing and thermal uses are the same sense | - |
| Poynting | none | - |
| Mach | none ("machine" is excluded by the case-sensitive word boundary) | - |

Not part of C721: folding the duplicated friction-factor steps and the two
Reynolds-titled steps into summaries (C720), and the symbol table of the
transport branch (C722; this chapter uses Re, Pr, Sc, Le, Pe, Nu, Sh, St,
Bi, Da upright, nu, alpha, D for the diffusivities, k for conductivity and
k_c for the mass-transfer coefficient, as oneFluxManyUnits does).

## 6. Requests to Main (engine lane; none is built by this design)

**E1 -- property groups as keys of the property evaluator.**  Evidence:
section 2, last rows; `Dimensionless.H` exists and no property operation
calls it.  Proposed keys (the grammar is Main's decision, `choupo-record`
first), available to `propertyPoint` and every scan because they live in
`PropertyEvaluator`:

| key | value | built from |
|---|---|---|
| `kinematic_viscosity_liquid` (`nu_L`), `kinematic_viscosity` (`nu`) | m2/s | the phase's viscosity over its mass density |
| `thermal_diffusivity_liquid` (`alpha_L`), `thermal_diffusivity` (`alpha`) | m2/s | k / (rho c_p), c_p per mass |
| `Pr_liquid`, `Pr` | - | `dimensionless::prandtl` |
| `Sc_liquid_<solute>_in_<solvent>`, `Sc_gas_<i>_in_<j>` | - | `dimensionless::schmidt` with `D_L_inf_*` and the binary gas D |
| `Le_liquid_<solute>_in_<solvent>`, `Le_gas_<i>_in_<j>` | - | Sc / Pr |
| `rho_vapour`, `cp_mass_liquid`, `cp_mass_vapour` | kg/m3, J/(kg K) | the inputs above, printed so the group can be recomputed from the row |

Conditions: each key refused by name where an input is refused; the liquid
keys through the liquid property door for a mixture
(`LiquidPropertyDoor.H:113`); no vapour group at a state the package places
in the liquid, and the reverse (bad news 4); the source of each input
printed as the run already prints them.

**E1b -- a Reynolds and a Péclet number from the engine for declared
scales.**  An optional block on `propertyPoint`, for example
`scales { velocity 1 m/s; length 25 mm; }`, enabling `Re_liquid`, `Re`,
`Pe_heat_*`, `Pe_mass_*` through `dimensionless::reynolds`.  If Main
prefers no such block, the chapter drops K3/K4, problems 1 and 2 become
runs of the existing pipe witness of `flow-in-a-line`, and step 2 shows no
live Reynolds number.  The design holds either way.

**E2 -- liquid water's heat capacity on the IF97 route.**  Evidence: bad
news 2.  Whatever `cp_mass_liquid` reads for a `pureFluids` IF97 component
must be the formulation's c_p (the steam operation already reports one,
`src/propertyOps/SteamTables.cpp:177`), or the run must say which it used.
The difference is small (the record's 75.5 J/(mol K) is 4191 J/(kg K)), but
it is one fluid with two sources on one row.

**E3 (data, optional) -- a liquid-viscosity law for glycerol** with its
primary source, so the chapter has a liquid with Pr in the thousands.
Without it the chapter stands on ethylene glycol.

**E4 (finding, not a request of this chapter)** -- bad news 4, the vapour
key at a liquid state.

Rule 3 for E1 is Main's: Theory Guide section with a label (proposed
`sec:property-groups`, the equations of `Dimensionless.H` as implemented and
the c_p basis), the Props Guide entry of the keys
(`docs/propsGuide-operations.tex`), `docs/ai` registry reference, capability
index, PDFs.  The chapter's Theory link opens that label (G4).

## 7. Building slices (one general each, Sonnet, about 60 tool calls, own worktree)

All slices: `git add` per file; `bin/integrate --plan` read before
launching; reach is `--gui` plus the text gates, plus `--scope` on the new
case in G4.  No engine path is touched by G1 to G5; no full sweep.

**G1 -- the chapter as text: nine steps, the homes, no number.**
Owns `dimensionlessGroupsLesson.ts` (new), `DimensionlessGroupsTool.tsx`
(new, `LessonDocument` only), the `registry.ts` entry,
`curriculumTree.ts:261-267` (first chapter and `entry` of `modelling`),
`lessonReferences.json` (section 8), `correlationSimplicityLesson.ts`
(`defines: pi-theorem` on the step at line 68, nothing else),
`docs/eduToolsGuide.tex`, generated lists.  Acceptance: thirteen new
`defines` in the new module and one in correlationSimplicity; L1, L3, L5,
L8 green (`gui/tests/conceptLinks.test.ts`), the new L4 failures written to
`conceptLinkDebt.tsv` as `debt` rows (G2 empties them);
`check_method_tools`, `check_lesson_references`, `check_lesson_symbols`,
`check_lesson_typed_numbers` (the page types no property value: it has
none yet), `check_lesson_prose_citations`, `check_edutool_form`,
`chapterOrder`, `lessonAnchors`; `check_concept_links` regenerated.  Rule 3:
(1) `docs/eduToolsGuide.tex` gains the chapter's subsection with
`\label{sec:edu-dimensionless-groups}`; (2) the chapter's guide link opens
it; (3) `docs/ai/edutools.md` and `docs/ai/edutools-concepts.md`
regenerated, capability index row; no case, so the Tutorials Guide and the
catalogue are untouched and the report says so; (4) EduTools Guide PDF
rebuilt.  A screenshot of the page is sent to Vítor with its state named
("text only, no numbers yet").

**G2 -- the links of this chapter's concepts.**  Owns the 20 lesson modules
of section 5's first block and `conceptLinkDebt.tsv`.  Edits are `{@id|...}`
insertions only (C719 section 5: no rewriting).  Acceptance: no `debt` row
for the fourteen concepts; every `other-sense` row carries its reason;
`reynolds-number` resolves from flowInALine and correlationSimplicity;
`lessonAnchors` DOM unchanged except the marks; generated JSON and AI page
regenerated.  Not in scope: folding (C720).

**G3 -- the other homes.**  Owns the home modules of D2's second table and
D3 (thiele, lavalNozzle, fluidisedBeds, mixtureEquilibrium, bode,
propertyOrigins, optimizers) for `defines`, the linking modules of section
5's second block for marks, and the family table of step 9 (rows become
links as each home exists).  Acceptance: nine new `defines`, each on a step
whose text names the concept (L8, no new pin); no `debt` row for them; the
architect has confirmed `time-constant` (bode) before the slice starts;
`exergy` and the phase rule reported as left to their items.

**E1, E1b, E2 (Main).**  G4 starts when they are on the line.

**G4 -- the witness and the numbers.**  Owns
`tutorials/props/transport/groups01_water_air_oil` (new, with
`choupo-record`), `gui/src/case/dimensionlessFacts.ts`,
`gui/tests/dimensionlessGroupsRuns.test.ts` and its fixture, T1, T2, F1,
the knobs and buttons, the predictions.  Acceptance:
`bin/runTests --scope props/transport/groups01_water_air_oil` green, golden
recorded (a properties case: no closure claimed, said in the report); the
fixture equals a native run; the page shows no number that is not an engine
key (a test reads the facts module for arithmetic on two engine values and
fails on one); WASM run time measured; every knob corner answered or
refused with the engine's sentence.  Rule 3 for the case:
`docs/tutorials-catalogue.md` row, Tutorials Guide entry; the chapter's
Theory link opens E1's label through `gui/src/case/modelDocs.ts`.

**G5 -- Nusselt figure, problems, limits, one number.**  Owns F2 (the
`heatTransferBench` sweep with the overridden `Pr` list), the five problems
with their solutions, the limits, `dimensionlessGroupsOneNumber.test.ts`.
Acceptance: every problem number re-read from a run (test); every limit
that cites a line passes `check_lesson_prose_citations`; each curve of F2
is cut at its window; EduTools Guide PDF rebuilt; BRAIN "what changed last"
and the "EduTools and GUI" row; a screenshot to Vítor with its state named.

## 8. References (verified 2026-12-15 unless marked)

| reference | verification |
|---|---|
| Reynolds, O. (1883). An experimental investigation of the circumstances which determine whether the motion of water shall be direct or sinuous, and of the law of resistance in parallel channels. Phil. Trans. R. Soc. Lond. 174, 935-982. doi:10.1098/rstl.1883.0029 | Crossref: author, title, journal, volume, pages, year |
| Buckingham, E. (1914). On Physically Similar Systems. Physical Review 4(4), 345-376 | already verified in `lessonReferences.json`; reused |
| Bird, R. B.; Stewart, W. E.; Lightfoot, E. N. (2002). Transport Phenomena, 2nd ed. Wiley. ISBN 0471410772 | already verified in `lessonReferences.json`; reused; the chapter numbers to cite are read by the builder from the book, not from memory |
| Chilton, T. H.; Colburn, A. P. (1934). Mass Transfer (Absorption) Coefficients: Prediction from Data on Heat Transfer and Fluid Friction. Ind. Eng. Chem. 26(11), 1183-1187 | NOT verified here; the tree holds only the 1935 paper of the same authors.  G1 verifies by Crossref or cites the 1935 entry |
| Dittus, F. W.; Boelter, L. M. K. (1930), reprinted Int. Commun. Heat Mass Transfer 12(1), 3-22 (1985). doi:10.1016/0735-1933(85)90003-X | Crossref (the reprint) |
| Gnielinski, V. (1975). Neue Gleichungen für den Wärme- und den Stoffübergang in turbulent durchströmten Rohren und Kanälen. Forsch. Ing.-Wes. 41(1), 8-16. doi:10.1007/BF02559682 | Crossref |
| Ruzicka, M. C. (2008). On dimensionless numbers. Chem. Eng. Res. Des. 86(8), 835-868. doi:10.1016/j.cherd.2008.03.007 | Crossref; text not read: G1 reads it before citing a statement from it |
| Wilke, C. R.; Chang, P. (1955). Correlation of diffusion coefficients in dilute solutions. AIChE J. 1(2), 264-270. doi:10.1002/aic.690010222 | Crossref |
| Chung, T.-H.; Ajlan, M.; Lee, L. L.; Starling, K. E. (1988). Ind. Eng. Chem. Res. 27(4), 671-679. doi:10.1021/ie00076a024 | Crossref; the source the run prints for the vapour viscosity |
| Fuller, Schettler & Giddings (1966), doi:10.1021/ie50677a007 | already verified in `lessonReferences.json` |
| Avila et al. (2011). The Onset of Turbulence in Pipe Flow. Science 333, 192-196. doi:10.1126/science.1203223 | Crossref; cited by correlationSimplicity, linked not repeated |

Left out because not verified: Incropera & DeWitt (the engine's headers cite
its 6th ed., eq. 8.60, `DittusBoelter.H:37`), Schmidt 1929, Nusselt 1915,
Prandtl 1910, Damköhler 1936, Eucken 1913 (no DOI found).

## 9. Risks and what stays out

| risk | consequence | answer |
|---|---|---|
| E1 slips | the chapter stays text-only | G1 to G3 deliver the homes and all 56 links without it; the page says "values with the next engine release" nowhere: it simply has no table until G4 |
| the chapter duplicates correlationSimplicity or flowInALine | a second home | D2's ownership rule; G1's acceptance reads the two chapters' Reynolds steps and writes none of their content; the fold is C720 |
| a definition card quotes a weak first sentence | a poor card on 9 chapters for Reynolds | L8 and the screenshot of the Reynolds card in G2 |
| air's Pr of 0.737 from estimates is read as a datum | a student quotes it | the limit names the models; the origin mark shows them |
| interim records | UNVERIFIED on the page | said in T1's caption and in the limits; E3 |
| Lewis number against Lewis factor | two concepts under one name | one sentence in step 3, the existing home untouched, terms disjoint |
| `time-constant` home disputed (bode or fastSlow) | G3 waits | the architect decides before G3; the mark count is the same either way |
| the tree's `entry` of `modelling` changes | `chapterOrder` pins or `?node=modelling` links | G1 runs `chapterOrder` and the tree generator; an alias is not needed (a node entry is not an address of a step) |

Out of scope: natural convection and its groups; transient conduction
(Fourier number, Heisler charts); two-phase groups (Weber, Froude, Bond);
turbulence modelling; any new correlation; computing a Sherwood number from
a Nusselt correlation; the exergy home; the phase rule; folding duplicated
explanations (C720); the notation table (C722); the Theory Guide text of E1
(Main).

## 10. The measurement, reproducible

The script of C719 section 9 (same comment stripping, same title regex),
run on `gui/src/ui/methods/*Lesson.ts`, then on `*Tool.tsx`, with the
patterns: `\bReynolds\b`; `\bPrandtl\b`; `\bSchmidt\b`; `\bSherwood\b`;
`\bNusselt\b`; `\bBiot\b`; `P[ée]clet`; `Damk[öo]hler`; `\bStanton\b`;
`Grashof`; `Rayleigh number`; `\bLewis number`; `\bFroude`;
`Fourier number`; `Archimedes`; `\bMach\b` (case-sensitive);
`Thiele modulus`; `\bHatta\b`; `Weisz`; `Chilton|j[- ]factor|Colburn`;
`friction factor`; `Bodenstein`; `Buckingham|pi theorem|dimensional
analysis`; `Poynting`; `time constant`; `\bexergy`; `\bAntoine`; `\bKKT\b`;
`\bErgun`; `phase rule`; `kinematic viscosity`; `thermal diffusivity`.  A
second pass attributes each match to the last `title:` before it (the step
it sits in); that is how the homes of D3 were chosen.

Result in lesson modules (modules, mentions): Reynolds 9, 69; Prandtl 1, 7;
Schmidt 1, 5; Sherwood 2, 10; Nusselt 3, 12; Biot 1, 7; Péclet 4, 14;
Damköhler 2, 4; Stanton 1, 1; Lewis number 6, 15; Froude 1, 1; Archimedes
1, 3; Mach 2, 33; Thiele modulus 1, 11; Hatta 1, 12; Weisz 1, 6;
Chilton/Colburn/j-factor 2, 14; friction factor 6, 45; Bodenstein 1, 1;
Poynting 7, 21; time constant 6, 17; exergy 4, 6; Antoine 4, 20; KKT 4, 23;
Ergun 4, 20; phase rule 3, 3; Grashof, Rayleigh number, Fourier number 0.
The symbols in formulas (`\mathrm{Re}` and the like) add no module to any
group except `Pr` in dataReconciliation, which is a probability
(`dataReconciliationLesson.ts:491`).

Engine greps (`src/`, `*.H` and `*.cpp`): `Grashof|Rayleigh number|Stanton`
and `Hatta` give no definition; `dimensionless::(reynolds|prandtl|schmidt)\(`
gives the eight call sites of section 2; the key list of
`PropertyEvaluator.cpp` was read by `propKey == "` matches.

Limits of the measurement: words, not senses; the sixteen inline-TSX
chapters are read only by the `*Tool.tsx` pass; the mark counts are upper
bounds until rule L4 counts on declared terms.

## 11. The scratch case behind the numbers (to reproduce)

`constant/thermoPhysPropDict`:

```
recordType    thermophysicalPropertySystem;
schemaVersion 1;
components ( water air ethyleneGlycol nHexadecane );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel ideal; standardState pureLiquid; }
    vapour { fugacityModel idealGas; }
}
pureFluids { water { method IF97; } }
transport
{
    vapour
    {
        viscosity           { model Chung; }
        thermalConductivity { model Eucken; }
        diffusivity         { model Fuller; }
    }
    liquid
    {
        viscosity { }
        thermalConductivity { }
        diffusivity { returns infiniteDilution; infiniteDilution { default { model WilkeChang; } } }
    }
}
```

`system/propsDict`: `propertyPoint` operations at 1 bar, each with
`properties ( viscosity_liquid thermal_conductivity_liquid Cp_liquid_<c>
rho_liquid_<c> )` for water (298.15 and 353.15 K), ethylene glycol (298.15
and 353.15 K) and n-hexadecane (298.15 K); for air,
`composition { N2 0.7812; O2 0.2095; Ar 0.0093; }` with
`properties ( viscosity thermal_conductivity Cp_ig v_molar D_gas )`; for
the dilute pairs, pure water with
`properties ( D_L_inf_ethyleneGlycol_in_water D_L_inf_O2_in_water )`.

Run: `choupoProps` in the case directory, exit 0; the values are the
`diagnostics` of each operation in the result block.  Refusals met on the
way, each by name and each a fact of section 0: `air` in a composition
("component 'air' not loaded": it is a blend of N2, O2, Ar), a liquid
diffusivity block with no model, glycerol's missing `liquidViscosity`.
Molar masses used for the hand arithmetic of 2.1: water 18.015, ethylene
glycol 62.068, n-hexadecane 226.441, air 28.959 g/mol (from the stated
composition).
