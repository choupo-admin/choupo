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

Revised 2026-12-15 after an independent review; section 12 lists every
finding and the answer.  Where this text and the first commit differ, this
text is the design.

## 0. Bad news first

1. **The engine has no key for any property group.**  `propertyPoint` and the
   scans know viscosity, conductivity, diffusivity, density and heat capacity
   (`src/propertyOps/PropertyEvaluator.cpp:232-322`), not Pr, Sc, Le, the
   kinematic viscosity or the thermal diffusivity; `Re` exists only inside
   units and as an INPUT of the benches.  The three functions that define
   Re, Pr and Sc exist (`src/thermo/Dimensionless.H:56,63,69`); only four
   correlation files call them, every other unit writes the formula inline
   (section 2), and no property operation calls them.  With "zero physics in TypeScript", the
   chapter's numbers wait for an engine slice (E1, section 6).  The text,
   the homes and the links do NOT wait: they are slices G1a to G3.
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
   is not there.  Reported to Main (BACKLOG C742); it lands BEFORE G4, and
   until it does and after, `dimensionlessFacts.ts` never reads `viscosity`
   or `thermal_conductivity` from a liquid row: `propertyPoint` adds both
   keys to EVERY point (`PropertyPoint.cpp:209-214`), asked or not, so the
   wrong number is in the result beside the right one.  A test holds it
   (G4).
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
measured, the Schmidt number is named in NO lesson module (the five
"Schmidt" of `chromatographyLesson.ts:144,312,524,525,529` are the author
Schmidt-Traub) and the Stanton number in one sentence, so a scattered
scheme has no place for either; and the heat/mass analogy that ties Pr,
Sc, Nu and Sh is one formula inside psychro's wet-bulb step
(`psychroLesson.ts:235,252`) and has no explanation anywhere; (b) a glossary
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
| `schmidt-number` | NEW step 3 | none (chromatography's five "Schmidt" are Schmidt-Traub, the author) | "Schmidt number" |
| `lewis-number` | NEW step 3 | psychro 5, whichTowel 4, drying 2, oneFluxManyUnits 2, dryerSelection 1, whyDidItNotDry 1 | "Lewis number"; `lewis-factor` (home merkel, exists) is a DIFFERENT concept and the step says how they relate |
| `peclet-number` | NEW step 4 | breakthrough 6, chromatography 4, equilibriumOrRateBased 3, correlationSimplicity 1 | "Péclet number", "Peclet number" |
| `nusselt-number` | NEW step 5 | correlationSimplicity 10, drying 1 (`dryingLesson.ts:509`); thiele's one is "Nusselt correlation" (`thieleLesson.ts:253`), not the number | "Nusselt number", "Nusselt numbers" |
| `sherwood-number` | NEW step 5 | batchAdsorption 8 (a step "Sherwood number of a stirred tank."), drying 2 | "Sherwood number" |
| `stanton-number` | NEW step 5 | correlationSimplicity 1 | "Stanton number" |
| `chilton-colburn-analogy` | NEW step 6 | psychro 4 (`psychroLesson.ts:235,252`).  transferUnit's ten matches are Colburn's closed form for the number of transfer units and the 1935 paper (`transferUnitLesson.ts:65,197,259`): another sense | "Chilton-Colburn analogy", "Chilton-Colburn", "j-factor", "j factor"; `not: ["Colburn's equation", "Colburn's closed form"]` |
| `biot-number` | NEW step 7 | batchAdsorption 7 (step "Intraparticle resistance and the Biot number": the MASS Biot of a particle, local context) | "Biot number" |
| `damkohler-number` | NEW step 8 | reactorBalances 3, levenspiel 1 | "Damköhler number", "Damkohler number" |
| `pi-theorem` | correlationSimplicity > "Number of dimensionless groups: the Pi theorem" (exists, `correlationSimplicityLesson.ts:68`) | correlationSimplicity 7; FastSlowTool.tsx 1 | "Pi theorem", "Buckingham" |

`kinematic-viscosity` and `thermal-diffusivity` against the unwritten entry
of the branch.  The tree holds `toWrite: "local-balance"` ("Entry: local
balance, convection, molecular transport, fluxes, gradients, boundary
conditions", `curriculumTree.ts:259`), which will state Newton's, Fourier's
and Fick's laws.  DECISION (architect, 12-15): nu and alpha have their home
HERE, in step 1; the future `local-balance` is the home of the three flux
laws and links nu and alpha.  Step 1 of this chapter writes the three laws
in one line each, as what the diffusivities are read from, and derives
none.  G1a appends to that `toWrite` title the note "(flux laws; nu and
alpha are defined in dimensionless-groups)" so the next author sees it.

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
| KKT conditions | `defines: kkt-conditions` on the activeSetQp step that states them (`activeSetQpLesson.ts:40` names the Karush-Kuhn-Tucker conditions, `:105` the KKT system) | architect, 12-15; optimizers keeps `lagrange-multiplier` and links |
| Ergun equation | `defines` on fluidisedBeds > "Minimum fluidisation velocity" | 13 of 20 mentions; breakthrough, glassAdsorber, lubScaleup link |
| phase rule | NOT here | one mention in each of three modules; its home is the unwritten `toWrite: gibbs-chemical-potential` branch (`curriculumTree.ts:147`); a writing item for that branch |

Terms of the nine concepts that take a home on an existing step:

| id | home | `terms` | `not` |
|---|---|---|---|
| `thiele-modulus` | thiele > "Thiele modulus" | "Thiele modulus", "Thiele moduli" | "McCabe-Thiele" |
| `weisz-modulus` | thiele > "Weisz modulus" | "Weisz modulus", "Weisz-Prater" | - |
| `mach-number` | lavalNozzle > "Sound: the Mach number" | "Mach number", "Mach numbers" | - |
| `archimedes-number` | fluidisedBeds > "Minimum fluidisation velocity" | "Archimedes number" | "Archimedes' principle" |
| `poynting-factor` | mixtureEquilibrium > "Two ways to write the fugacity of the liquid" | "Poynting factor", "Poynting correction", "Poynting" | - |
| `time-constant` | bode > "The first-order lag of a stirred tank" | "time constant", "time constants" | - |
| `antoine-equation` | propertyOrigins > "Correlated values: vapour pressure and the acentric factor" | "Antoine equation", "Antoine" | - |
| `kkt-conditions` | activeSetQp, the step of `activeSetQpLesson.ts:40` | "KKT conditions", "Karush-Kuhn-Tucker conditions", "Karush-Kuhn-Tucker" (never bare "KKT") | "KKT system", "KKT multiplier", "KKT multipliers" (the last two are terms of `lagrange-multiplier`) |
| `ergun-equation` | fluidisedBeds > "Minimum fluidisation velocity" | "Ergun equation", "Ergun" | - |

### D4. Numbers come from the engine; the page divides nothing

The property groups are engine keys (request E1).  Until E1 lands the
chapter ships with its text, formulas, homes and links and NO value table
(slices G1a to G3); G4 adds the numbers.  No slice computes `c_p mu / k` in
TypeScript, not even "for now".

A number that compares TWO engine answers (two fluids, two temperatures)
cannot be an engine key.  Each such number is page arithmetic, DECLARED:
origin "page" on its `OriginMark`, and a row of the nominal list
`PAGE_ARITHMETIC` exported by `dimensionlessFacts.ts`.  The list is closed;
G4's test fails on any derived number of the page that is not a row of it
and on any row whose operands are not engine keys.

| id | what the page computes | operands (engine keys) | where shown |
|---|---|---|---|
| PA1 | nu(air) / nu(water) | two `kinematic_viscosity*` | step 1 |
| PA2 | mu(water) / mu(air) | `viscosity_liquid`, `viscosity` | step 1 |
| PA3 | Pr(glycol, 25 degC) / Pr(glycol, 80 degC) | two `Pr_liquid` | step 3, prediction 2 |
| PA4 | Re(80 degC) / Re(25 degC), same line | two `Re_liquid` | problem 1 |
| PA5 | Pr^(1/3) of n-hexadecane | `Pr_liquid` | problem 3 |
| PA6 | (engine value - reference) / reference, in percent | an engine key and a cited reference value | limits: air's Pr, k and Le; glycol's viscosity; glycol's diffusivity in water |

Nothing else is computed on the page.  Le, Sc, nu, alpha, Re and Pe are
never page arithmetic: they are E1's keys or they are not shown.

### D5. The witness is a properties case

`tutorials/props/transport/groups01_water_air_oil` (new, G4): one package,
`components ( air water ethyleneGlycol nHexadecane )`, with ONE air for this
chapter and for psychrometry: the single pseudo-component `air` exactly as
`tutorials/props/heat/psychro02_air_water` carries it (its own
`constant/components/air.dat`: MW 28.96, Fuller volume 19.7, `:19,24`).
Reasons, measured: (a) psychrometry already shows a Lewis number of water in
this air, computed by the engine (`PsychrometricChart.cpp:304-312`), and a
second air would give the student two; (b) the catalogue's blend (`air`
listed with the standard records became N2, O2, Ar in the package) cannot
price water's diffusivity: `D_G_effective_water` is refused, "component
'Ar' has no diffusionVolume"; (c) with the pseudo-component
`D_G_effective_water` answers 2.537e-5 m2/s at 25 degC, 1 bar.  Water on
IF97, vapour viscosity Chung, vapour conductivity `modifiedEucken` (2.1),
diffusivity Fuller, liquid viscosity and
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
| everywhere else the groups are written inline, each site its own spelling: the pipe four times, the electrodialysis stack, the spray dryer, the psychrometric chart | `unitOperations/hydraulics/Pipe.cpp:289-290,507,692,881`; `unitOperations/electrochem/ElectrodialysisStack.cpp:440-442` (Re, Sc and a Sherwood law); `unitOperations/heatTransfer/SprayDryer.cpp:673-676` (Pr, Sc, Nu, Sh); `propertyOps/PsychrometricChart.cpp:304-312` (alpha and Le).  A declaration pattern (section 10) finds 69 lines in 30 files that declare a local named Re, Pr or Sc without the helper; it also counts result fields and other senses, so it is an upper bound: the reviewer's reading is about twenty formula sites |
| `Pr` is also the REDUCED PRESSURE in the boiling correlations | `unitOperations/heatTransfer/htc/Cooper.H:92`, `Mostinski.H:108`: a note for the notation table of C722, no concept is declared on the bare symbol |
| the engine already computes a Lewis number of the carrier gas for the wet-bulb lines, with the package's conductivity and Fuller's diffusivity | `propertyOps/PsychrometricChart.cpp:304-312` |
| a named effective gas diffusivity exists; `D_gas` is positional (components 0 and 1) | `PropertyEvaluator.cpp:357-359` (`D_G_effective_<c>`); `:313-314` |
| two vapour-conductivity models are registered: Eucken and the modified Eucken (`model modifiedEucken;`) | `src/thermo/transport/Eucken.H:85,90`; `transport/ModifiedEucken.H:29-32` |
| `heatTransferBench`'s sweep evaluates Kern, a SHELL-side correlation, on the same grid and says it is not a tube correlation | `src/propertyOps/HeatTransferBench.cpp:119-124` |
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
| air (the pseudo-component of psychro02), 25 degC; Chung, MODIFIED Eucken, ideal gas | 1.855e-5 | 0.02692 | 1001 | 1.168 | 1.59e-5 | 2.30e-5 | 0.690 |
| the same air with plain Eucken (what psychro02 declares today) | 1.855e-5 | 0.02524 | 1001 | 1.168 | 1.59e-5 | 2.16e-5 | 0.736 |
| ethylene glycol, 25 degC (record interim) | 1.699e-2 | 0.2564 | 2403 | 1110 | 1.53e-5 | 9.61e-8 | 159 |
| ethylene glycol, 80 degC | 3.145e-3 | 0.2604 | 2662 | 1059 | 2.97e-6 | 9.24e-8 | 32.1 |
| n-hexadecane, 25 degC (record interim) | 3.093e-3 | 0.1415 | 2212 | 769.1 | 4.02e-6 | 8.32e-8 | 48.4 |

| pair, 25 degC | D, m2/s (model) | Sc | Le = alpha/D |
|---|---|---|---|
| water vapour in air (`D_G_effective_water`, Fuller, x_water 0.01; alpha of dry air, modified Eucken) | 2.537e-5 | 0.626 | 0.907 (0.850 with plain Eucken) |
| O2 in liquid water (`D_L_inf_O2_in_water`, Wilke-Chang) | 2.298e-9 | 389 | 63 |
| ethylene glycol in liquid water (Wilke-Chang) | 1.372e-9 | 651 | 106 |

**The model of air's conductivity (review finding 1).**  The reviewer's
reference for dry air near 300 K is Pr 0.707 to 0.708.  Plain Eucken gives
0.736 (+4 %), the modified Eucken 0.690 (-2.4 %): the conductivity moves
from 0.02524 to 0.02692 W/(m K), the viscosity is the same.  DECISION: the
chapter's package declares `modifiedEucken`; the page shows 0.690 with the
model's name on its origin mark, and the Limits give the reference value,
its source and the deviation (PA6).  The reference value itself is READ by
G1b from Lemmon & Jacobsen 2004 (section 8, verified by Crossref, text not
read here) with Lemmon et al. 2000 for c_p; this design does not vouch for
0.707, it reports it as the reviewer's figure.  The Lewis number inherits
the choice: 0.907 here against 0.850 with plain Eucken, the model psychro02
declares.  Two chapters would then show two Lewis numbers for one air, so
request E6 moves psychro02 to the same model; until E6 lands, the Lewis row
of T2 names both models and both values.

What the numbers teach, and the chapter says in this order (every ratio
below is a row of `PAGE_ARITHMETIC`, D4; the values here are this design's
hand arithmetic and are re-read by G4):

* Air's kinematic viscosity is larger than water's although its dynamic
  viscosity is far smaller (PA1 about 17.8, PA2 about 48).  The Reynolds
  number reads nu, not mu.
* Pr spans 0.69 (air) to 159 (cold glycol), and heating glycol from 25 to
  80 degC lowers it from 159 to 32.1 (PA3); alpha barely moves (9.6e-8 to
  9.2e-8).  The swing of Pr with temperature is the swing of the viscosity.
  Caveat for the caption: the glycol record is interim and the reviewer
  reads its viscosity 5 to 6 % high (Pr 159 against about 151); the page
  says UNVERIFIED and quotes a deviation only with a source (PA6).
* In a gas Pr, Sc and Le are all of order one (0.69, 0.63, 0.91): momentum,
  heat and mass diffuse by the same molecular motion.  In a liquid Sc is in
  the hundreds while Pr is of order ten: mass diffuses far more slowly than
  heat, so the concentration film is the thinnest of the three.
* Water in a 25 mm tube at 0.05 m/s: Re = 1400 at 25 degC and 3430 at
  80 degC (PA4, about 2.45).  The same line and the same flow leave the
  laminar range on heating: the hot state is inside the engine's 2300 to
  4000 band, where the engine says the regime is not determined by Re
  (`Pipe.H:69-73`).  The page does not say "turbulent".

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
Fick's laws written in one line each as flux = diffusivity x gradient of a
concentration (momentum per volume, energy per volume, moles per volume),
stated and not derived: their home is the future `local-balance` (D2).  Homes:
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
factor's own derivation stays in merkel.  The Lewis number of water in air
is the SAME quantity the psychrometric chart computes
(`PsychrometricChart.cpp:304-312`): one air, one model, one value (D5, E6).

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
the engine's `Pr` keys at full precision, never a rounded value typed on the
page), each curve drawn only inside its window (`Gnielinski.H:76-77`,
`DittusBoelter.H:66`).  Kern is NOT drawn: it is a shell-side correlation
that the bench evaluates on the same numbers
(`HeatTransferBench.cpp:119-124`); the caption says it was left out and
why.  Link to
`mass-transfer-coefficient` and `overall-heat-transfer-coefficient`
(existing homes).

**Step 6 -- The analogy: why Nu(Re, Pr) and Sh(Re, Sc) have one form.**
Home `chilton-colburn-analogy`.  The scaled heat and species balances are
the same equation with Pr replaced by Sc; the j-factors.  In the engine,
three tube-side or shell-side Nusselt correlations and one Sherwood
correlation call the same `reynolds()` (`DittusBoelter.H:60`,
`SchockMiquel.H:67`); the other sites write their own (section 2), and the
step says only what is true: the shared helper exists and four files use
it.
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
   flow leaves the laminar range with temperature alone and enters the band
   where Re does not decide the regime (`Pipe.H:69-73`).
2. Ethylene glycol at 80 degC, 0.5 m/s, 40 mm tube: Re near 6700, Pr 32:
   inside Gnielinski's window, below Dittus-Boelter's 1e4
   (`DittusBoelter.H:66`); the answer is which correlation may be read.
3. n-Hexadecane at 25 degC, Pr 48: the thermal film is thinner than the
   velocity film by about Pr^(1/3) = 3.6 (PA5, page arithmetic; the exponent is the laminar
   boundary layer's, linked to correlationSimplicity > "The boundary layer
   slaved to the outer flow", not derived again).
4. Oxygen in water, Sc 389 against Pr 6.15: Le = 63; a wall that is
   isothermal within a film thickness is not uniform in concentration.
5. Water vapour in air, Le 0.91: why the wet-bulb and the adiabatic
   saturation temperatures nearly coincide for this pair and not for an
   organic solvent in air (link `wet-bulb-temperature`, `lewis-factor`).

**Limits (each cites the engine's line).**

* The groups are ratios of ESTIMATES of terms; a group of order one decides
  nothing.
* Properties at one state: a film with a large temperature difference has
  no single Pr (the glycol swing); the engine's correlations take the
  properties they are handed (`Gnielinski.H:71-72`).
* The vapour transport is a dilute-gas estimate (Chung, modified Eucken,
  Fuller, as the run prints).  Air's Pr of 0.690 is shown beside the
  reference value with its source and the deviation (PA6; -2.4 % against
  the reviewer's 0.707; plain Eucken would be +4 %), and the Lewis number
  likewise.  No measured
  transport datum is in the catalogue (`TransportBench.H`, "this catalogue
  holds NO measured transport data").
* Liquid diffusivities are Wilke-Chang at infinite dilution; the reviewer
  reads ethylene glycol in water 18 % high.  T2's caption says "estimate"
  and quotes the deviation only with its source (PA6).
* The two interim records (UNVERIFIED DATA, as the run announces); glycol's
  viscosity is read 5 to 6 % high by the reviewer (Pr 159 against about
  151): the caption of T1 says UNVERIFIED.
* No natural-convection correlation, no Grashof or Rayleigh number (zero
  hits in `src/`; a declared coefficient only, `ShellTubeHX.cpp:671`); no
  Fourier number: transient conduction in a solid is not a
  chapter.
* The analogy is stated, not computed (step 6).
* A vapour key answers for a liquid state of a generic component (bad
  news 4, C742): the page never reads one from a liquid row, and a test
  holds that.

## 4. Figures and where each number comes from

| id | what | source |
|---|---|---|
| T1 | the fluids: mu, k, c_p, rho, nu, alpha, Pr | `propertyPoint` rows of the witness; nu, alpha, Pr from E1's keys |
| T2 | the pairs: D, Sc, Le | `D_G_effective_water` (named, not the positional `D_gas`), `D_L_inf_*`; Sc and Le from E1's keys |
| F1 | Pr against T, four fluids, log axis | `propertyScan1D` CSVs of the witness |
| F2 | Nu against Re at the fluids' Pr, each correlation inside its window | `heatTransferBench` sweep, `Pr` list overridden with T1's values |
| T3 | the family table of step 9 | no number; links generated from the concept index |

One shared module `gui/src/case/dimensionlessFacts.ts` parses the run once;
`gui/tests/dimensionlessGroupsOneNumber.test.ts` holds every repeated number
(Pr of water in the opening, T1, F1's marked point, problems 1 and 4; Sc of
O2 in T2 and problem 4) to one value, on the pattern of
`electrolyteSectionOneNumber.test.ts`.  That vitest file IS the guard: no
gate named `check_one_number` exists in `bin/` (grep), whatever the project
guide says.  Every number carries its `OriginMark`; the rows of
`PAGE_ARITHMETIC` carry origin "page".

## 5. The links

Measured in the comment-stripped text of the 137 lesson modules (section
10).  "Marks" = modules that mention the term and are not the home: the
upper bound of first-mention marks before other senses are removed.

| concept | marks in lesson modules | modules |
|---|---|---|
| reynolds-number | 9 | correlationSimplicity, flowInALine, fluidisedBeds, pumpSystem, gasLine, chromatography, controlValve, drying, whyDidItNotDry |
| lewis-number | 6 | psychro, whichTowel, drying, oneFluxManyUnits, dryerSelection, whyDidItNotDry |
| peclet-number | 4 | breakthrough, chromatography, equilibriumOrRateBased, correlationSimplicity |
| nusselt-number | 2 | correlationSimplicity, drying (thiele writes "Nusselt correlation": no term matches, no mark) |
| sherwood-number | 2 | batchAdsorption, drying |
| damkohler-number | 2 | reactorBalances, levenspiel |
| chilton-colburn-analogy | 1 | psychro (transferUnit: Colburn's NTU equation, `other-sense`) |
| thermal-diffusivity | 2 | psychro, correlationSimplicity |
| prandtl-number, biot-number, stanton-number, kinematic-viscosity | 1 each (4) | correlationSimplicity, batchAdsorption, correlationSimplicity, correlationSimplicity |
| schmidt-number | 0 | none: the number is not named in any lesson module today |
| **this chapter's concepts** | **32** | 18 distinct modules |
| poynting-factor | 6 | databaseToParameters, fittedModelLimits, fourWaysMixture, propertyTrust, psychro, residueCurves |
| time-constant | 5 | fastSlow, drying, vanHeerden, whatIsTemperature, whichTowel |
| antoine-equation | 3 | propertyTrust, letdown, openMolecularTools |
| kkt-conditions | 3 at most | optimizers, quasiNewton, interiorPoint (bare `\bKKT\b` matched; with the terms of D3 a module that writes only "KKT system" takes no mark) |
| ergun-equation | 3 | breakthrough, glassAdsorber, lubScaleup |
| mach-number | 1 | gasLine |
| **the other homes of D2 and D3** | **21** | |

Total: at most 53 marks (32 + 21) and 14 + 9 new `defines`: the fourteen of D2's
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
| Schmidt | Schmidt-Traub, the author (chromatography, 5) | term "Schmidt number" |
| Colburn | Colburn's equation for the number of transfer units and the 1935 paper (transferUnit, 10) | terms and `not` of D2; one `other-sense` row for transferUnit if "Chilton-Colburn" is matched in its reference |
| Nusselt | "Nusselt correlation" (thiele) | term carries "number" |
| Pr | the reduced pressure of the boiling correlations (`Cooper.H:92`), a probability (dataReconciliation) | no term is a bare symbol; a note for C722 |
| KKT | "KKT system", "KKT multiplier" | terms and `not` of D3 |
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

**E1 (BACKLOG C740) -- property groups as keys of the property evaluator,
through ONE helper.**  Evidence: section 2.  Proposed keys (the grammar is
Main's decision, `choupo-record` first), in `PropertyEvaluator`, so
`propertyPoint` and every scan have them:

| key | value | built from |
|---|---|---|
| `kinematic_viscosity_liquid` (`nu_L`), `kinematic_viscosity` (`nu`) | m2/s | the phase's viscosity over its mass density |
| `thermal_diffusivity_liquid` (`alpha_L`), `thermal_diffusivity` (`alpha`) | m2/s | k / (rho c_p), c_p per mass |
| `Pr_liquid`, `Pr` | - | `dimensionless::prandtl` |
| `Sc_liquid_<solute>_in_<solvent>` | - | `dimensionless::schmidt` with `D_L_inf_<solute>_in_<solvent>` |
| `Sc_gas_<i>` | - | `dimensionless::schmidt` with the NAMED effective diffusivity `D_G_effective_<i>` (`PropertyEvaluator.cpp:359`), never the positional `D_gas` (`:313-314`) |
| `Le_liquid_<solute>_in_<solvent>`, `Le_gas_<i>` | - | alpha / D, one helper |
| `rho_vapour`, `cp_mass_liquid`, `cp_mass_vapour` | kg/m3, J/(kg K) | the inputs, printed so a row can be recomputed |

Conditions:

* each key refused by name where an input is refused;
* the liquid inputs through `liquidProperty::evaluate`
  (`LiquidPropertyDoor.H:113`) for PURE fluids as for mixtures: today
  `viscosity_liquid` and `thermal_conductivity_liquid` call the package
  directly (`PropertyEvaluator.cpp:316,319`);
* no vapour group at a state the package places in the liquid, and the
  reverse (C742);
* `Dimensionless.H` gains the helpers it lacks (thermal diffusivity, Lewis,
  Péclet), and the psychrometric chart (`PsychrometricChart.cpp:304-312`)
  and the spray dryer (`SprayDryer.cpp:673-698`) are moved onto them: an
  identity refactor, so the same doubles are expected and a golden that
  moves is a finding.  The other inline sites of section 2 are counted, not
  moved, by this request;
* the source of each input printed as the run already prints them.

**E1b (C740) -- Reynolds and Péclet numbers for declared scales.**  An
optional block on `propertyPoint`, for example
`scales { velocity 1 m/s; length 25 mm; }`, enabling `Re_liquid`, `Re`,
`Pe_heat*`, `Pe_mass*` through the helper.  Without it the chapter drops
K3/K4, problems 1 and 2 become runs of the pipe witness of
`flow-in-a-line`, and PA4 goes.  The design holds either way.

**E2 (C741) -- liquid water's heat capacity on the IF97 route.**  Bad news
2.  `cp_mass_liquid` of an IF97 component is the formulation's c_p (the
steam operation reports one, `SteamTables.cpp:177`), or the run says which
it used.

**E3 (data) -- two liquid-viscosity records.**  (a) glycerol has none
(optional: a liquid with Pr in the thousands).  (b) ethylene glycol's is
`interim` and the reviewer reads it 5 to 6 % high at 25 degC (Pr 159
against about 151): a review of that record against its primary.  Until
then the page says UNVERIFIED.

**E4 (C742) -- the vapour key at a liquid state.**  Bad news 4.  Lands
before G4.

**E5 (data, finding) -- argon has no `diffusionVolume`** in the standard
records, so Fuller refuses the effective diffusivity of anything in the
N2/O2/Ar blend (measured: `D_G_effective_water` refused by name).  Not
needed by this chapter (D5 uses the pseudo-component), needed by anyone who
wants humid air on the blend.

**E6 -- one conductivity model for air in psychrometry and here.**
`tutorials/props/heat/psychro02_air_water` declares plain `Eucken`; this
chapter declares `modifiedEucken` (2.1).  Moving psychro02 changes its
Lewis number from about 0.850 to about 0.907 and its wet-bulb lines with
it: a golden re-record with the reason written (the conductivity moves
from -4 % to +2 % of the reference, to be confirmed on the value G1b
reads).  The lane (Main or EduTools) is the architect's.

Rule 3 for E1: the Props Guide entry of the keys
(`docs/propsGuide-operations.tex`), the `docs/ai` registry reference, the
capability index, PDFs.  The Theory Guide subsection is written by G1b
(below); Main adds to it the paragraph of the keys.

## 7. Building slices (one general each, Sonnet, about 60 tool calls, own worktree)

All slices: `git add` per file; `bin/integrate --plan` read before
launching; reach is `--gui` plus the text gates, plus `--scope` on the new
case in G4.  No engine path is touched by a G slice; no full sweep.
Screenshots are taken with the CDP harness `gui/tools/checkGui/cdp.mjs`,
`CHOUPO_CHROMIUM=/usr/bin/google-chrome`, and sent to Vítor with their
state named.

Order: G1a, G1b, then G2 and G3 IN SERIES (both edit the same lesson
modules and the same debt file), then, after C740, C741, C742 (and E6
decided), G4, G5.

**G1a -- the chapter as a lesson module: nine steps, the homes, no
number.**  Owns `dimensionlessGroupsLesson.ts` (new),
`DimensionlessGroupsTool.tsx` (new, `LessonDocument` only), the
`registry.ts` entry (without `theory:`), `curriculumTree.ts:259` (the note
on the `local-balance` title, D2) and `:261-267` (first chapter and `entry`
of `modelling`), `correlationSimplicityLesson.ts` (`defines: pi-theorem` on
the step at line 68, nothing else), `conceptLinkDebt.tsv`.  Acceptance:
thirteen new `defines` in the new module and one in correlationSimplicity,
with the terms of D2; L1, L3, L5, L8 green
(`gui/tests/conceptLinks.test.ts`); the new L4 failures written as `debt`
rows (G2 empties them); `check_method_tools`, `check_lesson_symbols`,
`check_lesson_typed_numbers` (the page types no property value),
`check_lesson_prose_citations`, `check_edutool_form`, `chapterOrder`,
`lessonAnchors`; a screenshot, state "text only, no numbers yet".

**G1b -- the guides, the references, the PDFs.**  Owns
`docs/theoryGuide.tex`: a subsection with
`\label{sec:dimensionless-groups}` INSIDE
`\section{Why transport ...}\label{ch:why-transport}`
(`docs/theoryGuide.tex:22424`), holding the definitions as the engine
implements them (`Dimensionless.H:56,63,69`, the c_p basis note `:42-45`),
which files use the helper and that the others write the same formulas
inline, and validity (properties at one state).  Owns the ONE line
`theory: "sec:dimensionless-groups"` of the chapter's registry entry (the
form of `registry.ts:495`; not `modelDocs.ts`, which is for blocks of a
case), `docs/eduToolsGuide.tex` (`\label{sec:edu-dimensionless-groups}`),
`lessonReferences.json` (section 8; reads the reference value of air's Pr
and k from the verified source), the generated lists.  Acceptance (rule 3):
(1) the Theory Guide label exists and the chapter's Theory link opens it;
(2) the EduTools Guide subsection; (3) `docs/ai/edutools.md`,
`docs/ai/edutools-concepts.md`, capability index regenerated; no case, so
the Tutorials Guide and the catalogue are untouched and the report says so;
(4) BOTH PDFs rebuilt, Theory Guide and EduTools Guide;
`check_lesson_references` green.

**G2 -- the links of this chapter's concepts.**  Owns the 18 lesson modules
of section 5's first block and `conceptLinkDebt.tsv`.  Edits are
`{@id|...}` insertions only (C719 section 5: no rewriting).  Acceptance: no
`debt` row for the fourteen concepts; every `other-sense` row carries its
reason (transferUnit's Colburn, the cell Péclet number); `reynolds-number`
resolves from flowInALine and correlationSimplicity; `lessonAnchors` DOM
unchanged except the marks; generated JSON and AI page regenerated; a
screenshot of the Reynolds card.

**G3 -- the other homes (starts when G2 is merged).**  Owns the home
modules of D3's table (thiele, lavalNozzle, fluidisedBeds,
mixtureEquilibrium, bode, propertyOrigins, activeSetQp) for `defines` with
the `terms` and `not` written there, the linking modules of section 5's
second block for marks, and the family table of step 9.  Acceptance: nine
new `defines`, each on a step whose text names the concept (L8, no new
pin); no `debt` row for them; the architect has confirmed `time-constant`
(bode) before the slice starts; `exergy` and the phase rule reported as
left to their items.  Coordination with C714 (the Hatta card): G3 does not
edit the step "Reaction in the liquid film" of `oneFluxManyUnitsLesson.ts`;
step 9 links `hatta-number` as declared today, and whichever of C714 and G3
lands second regenerates `generated/conceptLinks.json`.

**C740, C741, C742 (Main), E6 decided.**  G4 starts when they are on the
line.

**G4 -- the witness and the numbers.**  Owns
`tutorials/props/transport/groups01_water_air_oil` (new, with
`choupo-record`; the pseudo-component air of D5), 
`gui/src/case/dimensionlessFacts.ts` (with `PAGE_ARITHMETIC`),
`gui/tests/dimensionlessGroupsRuns.test.ts` and its fixture, T1, T2, F1,
the knobs and buttons, the predictions.  Acceptance:
`bin/runTests --scope props/transport/groups01_water_air_oil` green, golden
recorded (a properties case: no closure claimed, said in the report); the
fixture equals a native run; three tests on the facts module: (i) every
derived number of the page is an engine key or a row of `PAGE_ARITHMETIC`
whose operands are engine keys; (ii) no read of `viscosity` or
`thermal_conductivity` from a row whose state is liquid, and no read of a
`*_liquid` key from a gas row; (iii) the Lewis number of water in air
equals the psychrometric witness's to the golden's tolerance, or the row
names both models (E6 not landed).  WASM run time measured; every knob
corner answered or refused with the engine's sentence.  Rule 3 for the
case: `docs/tutorials-catalogue.md` row, Tutorials Guide entry.

**G5 -- Nusselt figure, problems, limits, one number.**  Owns F2 (the
`heatTransferBench` sweep with the `Pr` list overridden by the engine's
full-precision keys; Kern left out and said), the five problems with their
solutions, the limits with the reference values and deviations (PA6),
`dimensionlessGroupsOneNumber.test.ts` (the guard: there is no
`check_one_number` gate).  Acceptance: every problem number re-read from a
run (test); every limit that cites a line passes
`check_lesson_prose_citations`; each curve of F2 is cut at its window;
EduTools Guide PDF rebuilt; BRAIN "what changed last" and the "EduTools and
GUI" row; a screenshot with its state named.

## 8. References (verified 2026-12-15 unless marked)

| reference | verification |
|---|---|
| Reynolds, O. (1883). An experimental investigation of the circumstances which determine whether the motion of water shall be direct or sinuous, and of the law of resistance in parallel channels. Phil. Trans. R. Soc. Lond. 174, 935-982. doi:10.1098/rstl.1883.0029 | Crossref: author, title, journal, volume, pages, year |
| Buckingham, E. (1914). On Physically Similar Systems. Physical Review 4(4), 345-376 | already verified in `lessonReferences.json`; reused |
| Bird, R. B.; Stewart, W. E.; Lightfoot, E. N. (2002). Transport Phenomena, 2nd ed. Wiley. ISBN 0471410772 | already verified in `lessonReferences.json`; reused; the chapter numbers to cite are read by the builder from the book, not from memory |
| Chilton, T. H.; Colburn, A. P. (1934). Mass Transfer (Absorption) Coefficients: Prediction from Data on Heat Transfer and Fluid Friction. Ind. Eng. Chem. 26(11), 1183-1187. doi:10.1021/ie50299a012 | Crossref (the tree holds only the 1935 paper of the same authors, which is the transfer unit, another subject) |
| Lemmon, E. W.; Jacobsen, R. T (2004). Viscosity and Thermal Conductivity Equations for Nitrogen, Oxygen, Argon, and Air. Int. J. Thermophys. 25(1), 21-69. doi:10.1023/B:IJOT.0000022327.04529.f3 | Crossref; text not read: G1b reads air's viscosity and conductivity near 300 K from it before any reference value is printed |
| Lemmon, E. W.; Jacobsen, R. T; Penoncello, S. G.; Friend, D. G. (2000). Thermodynamic Properties of Air and Mixtures of Nitrogen, Argon, and Oxygen From 60 to 2000 K at Pressures to 2000 MPa. J. Phys. Chem. Ref. Data 29(3), 331-385. doi:10.1063/1.1285884 | Crossref; text not read: the c_p of the reference Prandtl number |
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
| E1 slips | the chapter stays text-only | G1a to G3 deliver the homes and all 53 links without it; the page says "values with the next engine release" nowhere: it simply has no table until G4 |
| the chapter duplicates correlationSimplicity or flowInALine | a second home | D2's ownership rule; G1a's acceptance reads the two chapters' Reynolds steps and writes none of their content; the fold is C720 |
| a definition card quotes a weak first sentence | a poor card on 9 chapters for Reynolds | L8 and the screenshot of the Reynolds card in G2 |
| air's Pr of 0.690 from estimates is read as a datum | a student quotes it | the limit gives the reference value, its source and the deviation; the origin mark names the models |
| E6 does not land | two Lewis numbers for one air in two chapters | T2 names both models and both values until it does (G4 test iii) |
| interim records | UNVERIFIED on the page | said in T1's caption and in the limits; E3 |
| Lewis number against Lewis factor | two concepts under one name | one sentence in step 3, the existing home untouched, terms disjoint |
| `time-constant` home disputed (bode or fastSlow) | G3 waits | the architect decides before G3; the mark count is the same either way |
| the tree's `entry` of `modelling` changes | `chapterOrder` pins or `?node=modelling` links | G1a runs `chapterOrder` and the tree generator; an alias is not needed (a node entry is not an address of a step) |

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
`properties ( viscosity thermal_conductivity Cp_ig v_molar D_gas )` (the
first commit's air; superseded by the review runs below); for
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

Review runs (2026-12-15, same binary), behind the air rows of 2.1:
`components ( air water )` with psychro02's `constant/components/air.dat`
copied into the case, vapour `viscosity { model Chung; }`,
`thermalConductivity { model Eucken; }` then `{ model modifiedEucken; }`,
`diffusivity { model Fuller; }`; `propertyPoint` at 298.15 K, 1 bar on
`composition { air 1.0; }` (viscosity 1.85523e-5, conductivity 0.0252367
then 0.0269208, Cp_ig 29.0012 J/(mol K)) and on
`composition { air 0.99; water 0.01; }` with
`properties ( ... D_G_effective_water D_gas )` (both 2.53700e-5 m2/s).  On
the catalogue's blend (`components ( water N2 O2 Ar )`,
`composition { water 0.01; N2 0.7734; O2 0.2074; Ar 0.0092; }`) the same
key is refused: "Fuller diffusivity: component 'Ar' has no
`diffusionVolume`".  The inline-site pattern of section 2:
`\b(const )?(scalar|double) +(Re|Pr|Sc)[A-Za-z_0-9]* *= ` over `src/`,
lines without `dimensionless::`: 69 lines, 30 files.

## 12. Review 2026-12-15 (independent reviewer, Opus; decisions of the architect)

| # | finding | answer in this design |
|---|---|---|
| 1 | air's Pr 0.737 is 4 % above 0.707 to 0.708 (plain Eucken, k 4 % low); Le inherits it | measured with the engine's modified Eucken: k 0.02692, Pr 0.690 (-2.4 %), Le 0.907 against 0.850.  The chapter declares `modifiedEucken`; the limits give the reference with a verified primary (Lemmon & Jacobsen 2004; value read by G1b) and the deviation.  Section 2.1, D5, Limits, section 8 |
| 2 | ratios made by hand in the text (17.6, 48, 2.45, "by five", Pr^(1/3)) | D4: the closed list `PAGE_ARITHMETIC` (PA1 to PA6), origin "page", held by G4's test (i); Le, Sc, nu, alpha, Re, Pe are engine keys or not shown |
| 3 | rule 3: Theory Guide subsection inside `ch:why-transport`, `theory:` on the registry entry, not `modelDocs.ts`; Theory Guide PDF; G1 split | G1a (module, registry, tree, defines) and G1b (Theory Guide `sec:dimensionless-groups` at `theoryGuide.tex:22424`, the `theory:` line as `registry.ts:495`, EduTools Guide, references, both PDFs).  Section 7 |
| 4 | C742 before G4; the facts module never reads a vapour key on a liquid row | order of section 7; G4 test (ii); bad news 4 cites `PropertyPoint.cpp:209-214` (both keys are added to every point) |
| 5 | one air for the chapter and psychrometry; named keys on the effective D; the chart and the spray dryer on the helper | D5: the pseudo-component `air` of psychro02, with three measured reasons (the blend refuses water's diffusivity for want of argon's Fuller volume, E5).  E1: `Sc_gas_<i>` and `Le_gas_<i>` on `D_G_effective_<i>`; `PsychrometricChart.cpp:304-312` and `SprayDryer.cpp:673-698` moved to `Dimensionless.H`.  New E6: psychro02 on the same conductivity model |
| 6 | KKT's home is activeSetQp; terms never bare "KKT"; terms and `not` for the nine concepts of D3 | D3's row and the table of nine below it |
| 7 | collision with `toWrite: local-balance` | D2: nu and alpha live here; `local-balance` will hold the flux laws and link them; G1a appends the note to that title (`curriculumTree.ts:259`); step 1 states the laws and derives none |
| 8 | counts: "Schmidt" is Schmidt-Traub, "Colburn" in transferUnit is the NTU equation, thiele writes "Nusselt correlation"; real marks at most 33 | D2's rows, section 5 (32 marks, 18 modules; total 53), the `other-sense` table; D1's rejected (a) rewritten: the Schmidt number is named in no lesson module, which strengthens the case for one home |
| 9 | the text must not say the engine shares one Reynolds function | bad news 1, section 2 (the inline sites with file:line, the 69-line upper bound), step 6, G1b's Theory Guide text |
| 10 | G2 then G3 in series | section 7 |
| minor | glycol's viscosity interim, +5 to 6 % | 2.1, Limits, E3 (b) |
| minor | Wilke-Chang, glycol in water, +18 % | Limits and T2's caption, PA6 with a source |
| minor | problem 1: "leaves the laminar range" | 2.1 and problem 1, with `Pipe.H:69-73` |
| minor | F2: Kern, and the engine's full Pr | step 5 and G5 (`HeatTransferBench.cpp:119-124`) |
| minor | `Pr` as reduced pressure | section 2 (`Cooper.H:92`), `other-sense` table, note for C722 |
| minor | coordinate with C714 | G3 |
| minor | `check_one_number` does not exist | section 4 and G5: the vitest file is the guard |
| minor | screenshots | section 7: `gui/tools/checkGui/cdp.mjs`, `CHOUPO_CHROMIUM=/usr/bin/google-chrome` |
| minor | `liquidProperty::evaluate` for pure fluids too | E1's conditions (`PropertyEvaluator.cpp:316,319`) |

Not verified by this revision and said so where used: the reference values
themselves (0.707, the +5 to 6 % of glycol, the +18 % of Wilke-Chang) are
the reviewer's; the design prints a deviation only where G1b or G4 has
read the source.
