# C668 (point 4): the Thermodynamics family of the EduTools and its entry chapter

Status: DESIGN, nothing built.  Written 2026-12-12 on the tree at `ee5d918b92`.
Every engine fact carries the `file:line` it was read at; every run number
names the run it came from (section 5.2).  The format of a chapter is the one
of `docs/design/c535-handbook-chapter.md` (`form: "handbook"` in
`gui/src/ui/methods/lessonDocument.tsx:37-45`); this document decides WHICH
chapters, in WHICH order, and what the first one says.

## 1. The student's task, in one sentence

Given a physical system (a vessel, a device with streams, two phases in
contact, a reacting gas, a salt solution), the student draws its boundary,
writes its mass, energy and entropy balances, fixes its state with the right
number of variables, computes the answer on paper, and checks every line of
that calculation against an engine run of the same state.

The teacher's task is the same sentence read from the other side: every
section is one slide (a figure, an equation, a worked line with numbers).

## 2. What exists today (measured)

### 2.1 The defect

| family | opens on | what its first figure and first equation hold for | verdict |
|---|---|---|---|
| `phase-equilibrium` (`registry.ts:386-394`) | `two-roots` | Peng-Robinson, pure propane (`twoRootsLesson.ts:51-60`); equal fugacity arrives in step 3 "Saturation pressure of the equation of state" (`twoRootsLesson.ts:176`) | wrong door: a calculation device for one fluid on one model |
| `phase-equilibrium`, chapter 2 | `how-many-phases` | the general principle (lowest G at fixed T, P; `howManyPhasesLesson.ts:55-57`), then water + 1-butanol on UNIQUAC, liquid-liquid only (registry `teaches`, `registry.ts:2357`) | right principle, one phase pair |
| `mixtures` (`registry.ts:374-384`) | `four-ways-mixture` | "A liquid-mixture model supplies the activity coefficients that enter the phase-equilibrium relation" (`fourWaysMixtureLesson.ts:34-36`): starts inside modified Raoult, never states f_i^L = f_i^V | title wider than its chapters (five chapters, all liquid activity models) |

There is also a reading PATH called `thermodynamics` (`registry.ts:241-250`:
standard-state, four-ways-mixture, local-composition, equilibrium-landscapes,
element-potential).  It is a list of five advanced pages with no trunk.

### 2.2 Pages that exist and belong to the subject

All ids confirmed in `METHOD_TOOLS`; "family today" read from
`METHOD_FAMILIES` (`registry.ts:327-441`).

| id (`registry.ts` line) | level | opens on | engine read | family today |
|---|---|---|---|---|
| `what-is-temperature` (562) | intro | heat direction between bodies in contact (`whatIsTemperatureLesson.ts:56`) | none (origins page, reference, assumption) | none |
| `what-is-entropy` (576) | intro | the entropy balance on two blocks (`WhatIsEntropyTool.tsx:479`) | `props/molecular/entropy01_air_ledger` (`WhatIsEntropyTool.tsx:77`) | none |
| `what-is-exergy` (590) | core | exergy of a stream and of heat | `props/molecular/exergy01_air_dead_state` (`WhatIsExergyTool.tsx:94`) | `heat` (`registry.ts:407`) |
| `thermometer-trust` (602) | core | gas thermometer, ITS-90 | engine | none |
| `standard-state` (1423) | core | enthalpy of real hydrogen against T and P (`standardStateLesson.ts:53`) | engine | none |
| `reaction-enthalpy` (1410) | core | standard reaction enthalpy, Kirchhoff (`reactionEnthalpyLesson.ts:50`) | engine | none |
| `equilibrium-landscapes` (1454) | core | equilibrium composition at given T and P by Gibbs minimisation (`equilibriumLandscapesLesson.ts:37`) | engine | none |
| `approach-to-equilibrium` (1399) | core | the Gibbs reactor (`approachToEquilibriumLesson.ts:38`) | engine | none |
| `element-potential` (1884) | advanced | unknowns of the element-potential method (`elementPotentialLesson.ts:95`) | engine logs | none |
| `claus-gibbs` (821) | advanced | the Claus thermal stage (`clausGibbsLesson.ts:46`) | engine | none |
| `two-roots` (2372) | core | see 2.1 | engine | `phase-equilibrium` |
| `how-many-phases` (2357) | advanced | see 2.1 | engine | `phase-equilibrium` |
| `sle-pair` (918) | advanced | saturation condition of a solid in a liquid (`slePairLesson.ts:92`) | engine | none |
| `pcsaft-theory` (794) | advanced | residual Helmholtz energy (`pcSaftTheoryLesson.ts:47`) | engine | none |
| `four-ways-mixture` (724), `local-composition` (768), `unifac-theory` (782), `database-to-parameters` (693), `fitted-model-limits` (888) | advanced | see 2.1 | engine | `mixtures` |
| `cosmo-sac-theory` (743) | advanced | activity coefficient from surface contacts (`cosmoSacTheoryLesson.ts:45`) | engine | none |
| `electrolyte-models` (948) | advanced | the Debye-Hückel limiting law (`electrolyteModelsLesson.ts:74`) | engine | none |
| `bjerrum` (906) | core | dissolved CO2 as three forms (`bjerrumLesson.ts:53`) | 44 engine equilibria | none |
| `salt-mixing` (932) | not read | solubility product (`saltMixingLesson.ts:51`) | engine record | none |
| `sour-water` (839) | not read | weak-electrolyte equilibria of dissolved gases (`sourWaterLesson.ts:61`) | engine | none |
| `flash-operating-line` (875) | not read | the x-y diagram of a binary flash (`flashOperatingLineLesson.ts:49`) | `propertyScan1D` | `distillation` (`registry.ts:359`) |
| `compression` (1105), `letdown` (1285) | not read | compression path; isenthalpic expansion | `choupoSolve` live (`CompressionTool.tsx:301-302`) | `pressure-and-flow` |
| `solvent-mixture` (2300) | core | Hansen distance (`solventMixtureLesson.ts:74`) | engine | none |

`solvent-mixture` is a selection method on an empirical distance, not
thermodynamics of equilibrium: it STAYS outside (cross-referenced from the
liquid-mixture models).  `thermometer-trust` is metrology: it STAYS outside,
cross-referenced from Temperature.

## 3. The family: one trunk, four branches

### 3.1 The structural decision

`MethodPath` is a linear list of steps (`registry.ts:217-223`) and "a tool
sits in at most one family" (`registry.ts:324-325`, held by
`gui/tests/methodFamilies.test.ts:43`).  A bifurcation is therefore NOT a new
skeleton.  It is:

* one family `thermodynamics` holding the TRUNK (four chapters);
* four branch families, each an ordinary `MethodPath` with its own first
  chapter;
* the last section of the trunk's entry chapter, "Where the subject divides",
  which names the four branches with the one sentence that separates them and
  links each branch's first chapter;
* one optional field `parent?: string` on `MethodPath` so the home draws the
  four branches indented under Thermodynamics.  If the builder finds that the
  home cannot take it inside the slice, the branches stay top-level families
  and only the entry chapter's last section carries the links.  Nothing else
  depends on the field.

The reading path `thermodynamics` (`registry.ts:241`) is RETIRED in the same
slice that creates the family: same id, and the family supersedes it (its five
steps all become chapters of a branch).  Check first whether any URL, test or
`methodTools.json` consumer keys a path and a family by the same id space.

### 3.2 Trunk: family `thermodynamics`, title "Thermodynamics"

| # | label | page | state |
|---|---|---|---|
| 1 | System and balances | `thermodynamic-system` | MISSING, the entry chapter (section 4) |
| 2 | Temperature | `what-is-temperature` | exists, moved in |
| 3 | Entropy | `what-is-entropy` | exists, moved in |
| 4 | Enthalpy datum | `standard-state` | exists, moved in: real enthalpy as ideal-gas part plus residual, the zero of enthalpy, the elements datum; every branch needs it |

Cross-referenced, not moved: `what-is-exergy` (stays in `heat`, where the
utilities and the pinch are judged by it; linked from Entropy and from the
entry's section on entropy generation), `thermometer-trust` (outside, linked
from Temperature).

### 3.3 Branch (i): family `pure-fluids-cycles`, title "Pure fluids and cycles"

| # | label | page | state |
|---|---|---|---|
| 1 | Pure fluid | `pure-fluid-states` | MISSING: the P-v-T surface of one substance, the dome, saturation tables, quality and the lever rule, the pairs of variables that fix a state; fed by `steamTables`, `purePhaseDiagram`, `flashSpec` (section 5.1) |
| 2 | Rankine cycle | `rankine-cycle` | MISSING: pump, boiler, turbine, condenser on steam tables; it RUNS in the engine (section 6) |
| 3 | Gas-turbine cycle | `gas-turbine-cycle` | MISSING, LATER and optional: the engine has `tutorials/steady/power/brayton01_gas_turbine` and `combined01_brayton_rankine`; not read for this design, so it is named and not specified |

Cross-referenced, not moved: `compression`, `letdown` (stay in
`pressure-and-flow`; the entry chapter and Pure fluid link them as the
adiabatic machine and the isenthalpic valve), `two-roots` (stays in branch ii;
linked from Pure fluid as "the dome from an equation of state").

No refrigeration chapter: no shipped refrigeration-cycle case was found by
name under `tutorials/`, and a chapter the engine cannot feed is a book.

### 3.4 Branch (ii): family `phase-equilibrium`, title "Phase equilibrium" (kept id), and `mixtures`

| # | label | page | state |
|---|---|---|---|
| 1 | Two phases in contact | `phases-in-contact` | MISSING, the branch's first chapter (section 5.2) |
| 2 | Cubic roots | `two-roots` | exists; becomes ONE INSTANCE (one component, both phases on the same equation of state) |
| 3 | Stability | `how-many-phases` | exists; the liquid-liquid instance and the general test |
| 4 | Solid-liquid | `sle-pair` | exists, moved in: the solid-liquid instance |
| 5 | PC-SAFT | `pcsaft-theory` | exists, moved in: the equation of state of the phi-phi route beyond the cubic |

`mixtures` keeps its id and its five chapters, gains `cosmo-sac-theory` after
`unifac-theory`, and is RETITLED "Liquid-mixture models" (the title was wider
than the chapters).  Its entry stays `four-ways-mixture`, with ONE sentence
added to the opening: the activity coefficient enters f_i^L = f_i^V, derived in
"Two phases in contact" (link).  It hangs under branch (ii) as its
continuation (`parent: "phase-equilibrium"` or a closing cross-reference).

Cross-referenced, not moved: `flash-operating-line` (stays the first chapter
of `distillation`; it is the material balance on top of the equilibrium
relation, and "Two phases in contact" hands over to it).

### 3.5 Branch (iii): family `chemical-equilibrium`, title "Chemical equilibrium"

| # | label | page | state |
|---|---|---|---|
| 1 | Reacting system | `reaction-equilibrium` | MISSING, first chapter (section 5.3) |
| 2 | Reaction enthalpy | `reaction-enthalpy` | exists, moved in |
| 3 | Maps | `equilibrium-landscapes` | exists, moved in |
| 4 | Approach | `approach-to-equilibrium` | exists, moved in |
| 5 | Element potentials | `element-potential` | exists, moved in |
| 6 | Claus furnace | `claus-gibbs` | exists, moved in: the worked industrial instance |

Builder's first act in this slice: read `equilibriumLandscapesLesson.ts:52-98`
(step 1, "Equilibrium composition by Gibbs minimisation") in full.  If it
already states the closed reacting system, the element balance and the
minimum of G for a GENERAL mixture with a first figure that is not one
reaction's map, promote it to chapter 1 and do not write `reaction-equilibrium`.
Only its opening and title were read for this design.

### 3.6 Branch (iv): family `electrolyte-solutions`, title "Electrolyte solutions"

| # | label | page | state |
|---|---|---|---|
| 1 | Ions in solution | `ionic-solutions` | MISSING, first chapter (section 5.4) |
| 2 | Speciation | `bjerrum` | exists, moved in |
| 3 | Activity models | `electrolyte-models` | exists, moved in |
| 4 | Salt solubility | `salt-mixing` | exists, moved in |
| 5 | Volatile weak electrolytes | `sour-water` | exists, moved in |

### 3.7 Count

Five MISSING pages are required (`thermodynamic-system`, `pure-fluid-states`,
`rankine-cycle`, `phases-in-contact`, `ionic-solutions`), one is conditional
(`reaction-equilibrium`), one is later (`gas-turbine-cycle`).  Fifteen
existing pages are moved into a family; none is rewritten by this design.

## 4. The entry chapter: `thermodynamic-system`, "System, state and balances"

Level `intro`.  Form `handbook`.  Origins: engine, page, reference.

### 4.1 Opening paragraph (the chapter's summary)

A thermodynamic calculation begins with a boundary.  What is inside is the
system; mass, heat and work cross the boundary and nothing else does.  Three
balances hold for every system: mass is conserved, energy is conserved, and
entropy is generated and never destroyed.  The state of what is inside or of
what flows is fixed by a small number of variables, and every other property
follows from them.  The chapter writes the three balances once, applies them
to a closed vessel and to a flowing device on steam, and ends where the
subject divides.

### 4.2 Sections

1. **System and boundary.**  Closed, open, isolated; what may cross.
2. **The three balances.**  First figure, first equation (4.3, 4.4).
3. **State and its variables.**  Intensive and extensive; phases; the phase
   rule F = C - P + 2 for the intensive state; with the amounts known, two
   independent variables fix the state (Duhem).  The engine's form of the
   same statement: a stream is its component flows and two variables, and the
   `flashSpec` operation takes the pair as (T, P), (P, S), (P, H) or (P,
   vapour fraction) and returns one state
   (`tutorials/props/thermo/flashSpec01_wet_steam_expansion/system/propsDict`,
   header; `src/unitOperations/flash/SpecifiedFlash.H:181`).
4. **First law on a closed system: heat and work.**  Worked example A (4.5).
5. **First law on a flowing device: enthalpy.**  Why h = u + Pv appears: the
   flow work of pushing a stream across the boundary.  Worked example B.
6. **Second law: entropy generation.**  The same device, its S_gen, the
   reversible limit as the isentropic reference, the efficiency as the ratio.
   Link to Entropy (chapter 3) and to Exergy (Heat family).
7. **What a balance does not give.**  The balances need h(T, P, x), s(T, P,
   x) and the equilibrium state; those are the four branches.
8. **Where the subject divides.**  The bifurcation (section 5.5).
9. **Problems**, with worked solutions separate (4.6).
10. **Limits and sources.**

### 4.3 First figure

One control volume, drawn once, valid for every case of the chapter and of
the four branches.

* A closed contour (dashed) labelled "boundary".
* Inside: "system", with its inventories n (mol), U (J), S (J/K) and the
  generation term S_gen >= 0 (W/K) written inside the contour.
* One arrow in and one arrow out for matter, each labelled with its flow and
  specific properties: n_in (mol/s), h_in (J/mol), s_in (J/(mol K)); the same
  at "out".  A note: "any number of streams".
* One arrow for heat, Q (W), crossing the boundary where the boundary is at
  T_b (K), positive INTO the system.
* One arrow for shaft and boundary work, W (W), positive INTO the system.
* Under the figure, three switches drawn as small captions, not as separate
  figures: "closed: no stream arrows", "steady: inventories constant",
  "adiabatic: no Q arrow".

The sign convention is the engine's and is stated on the figure: a duty added
prints positive and a turbine's shaft work prints negative ("DUTY (result):
57.6065 kW (+ = added, - = removed)" and "W_shaft = -19.440 kW (extracted)"
in the run of section 6.2).

It is not a piston-cylinder and not a turbine: those are the two worked
examples, each obtained from the figure by a switch.

### 4.4 First equation

The balance of an extensive quantity, written once and instantiated three
times (one display, three lines):

    accumulation = in - out + generation

    dn/dt = sum_in n_j  -  sum_out n_j                                   (mass; no reaction)
    dU/dt = Q + W + sum_in n_j h_j  -  sum_out n_j h_j                    (energy; generation 0)
    dS/dt = sum_k Q_k / T_b,k + sum_in n_j s_j - sum_out n_j s_j + S_gen  (entropy; S_gen >= 0)

Kinetic and potential energy of the streams are omitted and NAMED as omitted
(Limits).  With reaction the mass line is written per element (branch iii).
These are the lines the engine reports for every steady run: the energy
boundary (`src/reporting/EnergyBalanceReport.cpp:1058`,
`reports/balances/globalEnergyBoundary.csv`) and the second-law ledger per
unit with columns `S_in_W_per_K, S_out_W_per_K, sum_Q_over_T_W_per_K,
S_gen_W_per_K` (`src/reporting/SecondLawLedger.cpp:445-461`,
`reports/balances/entropyBalance_byUnit.csv`; Theory Guide
`sec:second-law-ledger`, `docs/theoryGuide.tex:6239`).

### 4.5 Worked examples and the engine runs they read

**A. Closed system, heat and work (switch: closed).**  One kilogram of water
in a cylinder under a piston at 1 bar, heated from 20 degC to 300 degC.
W = -P (v2 - v1), Q = h2 - h1, U2 - U1 = Q + W; the heating crosses the
boiling point and the latent step is visible in h and v.
Engine read: `tutorials/props/steam/steam01_if97_verification`, operation
`isobar_1bar` (`system/propsDict:85-89`: `isobar { P 1 bar; from 20 degC; to
300 degC; n 57; }`, columns T, region, v, h, s, cp per
`src/propertyOps/SteamTables.H:44-48`).  The page reads h and v at the two
ends and at the saturation crossing; u = h - P v is computed on the page from
those two engine numbers (origin: page) because the operation prints no u.

**B. Flowing device, enthalpy and entropy generation (switches: steady,
adiabatic).**  Superheated steam at 10 MPa and 773.15 K expands in a turbine
of isentropic efficiency 0.85.  First law: W = n (h_out - h_in).  Second law:
S_gen = n (s_out - s_in) > 0; the isentropic outlet is the S_gen = 0 state at
the same outlet pressure.
Engine read: `tutorials/steady/power/rankine03_wet_exhaust` (one unit,
`system/flowsheetDict:32-46`).  Numbers the page reads from the run, all
pinned by the case's README golden marks: W_shaft -19.72 kW on 3.6 kmol/h,
P_out 0.0980 bar, T_out 318.55 K, exhaust quality 0.8735
(`README.md`, "What the run gives").  The README's hand check from the steam
tables (h1 3373.7 kJ/kg, s1 6.5966 kJ/(kg K), h2 2279.1, x2 0.873) is the
worked solution on the page, line by line.  The turbine's own printed
`dS_gen` (`src/unitOperations/rotating/Turbine.cpp:120,148`) is the entropy
generation here because the machine is adiabatic; for a unit with heat the
ledger's `S_gen_W_per_K` is read instead (the distinction is already stated
in `WhatIsEntropyTool.tsx:969-971`).

**C. The same balance with heat (switches: steady).**  The condenser after
that turbine: Q = n (h_f - h_exhaust) = -n x h_fg.
Engine read: `tutorials/steady/power/rankine04_wet_condenser`: Q -37.66 kW,
condensate saturated at 318.55 K (`README.md`, golden marks), hand value
0.8735 x 0.018015 x 2393.5 = 37.66 kW.

Run mode: A is a properties run, B and C are `choupoSolve` runs; all three
are small enough to run live in the browser the way
`CompressionTool.tsx:301-302` runs its two witnesses (`useCaseFilesRun` for
the state the reader sets, `useMethodRun` for the shipped case).

### 4.6 Problems, with separate worked solutions

Each problem is a NEW state, solvable with a steam table or an ideal-gas heat
capacity, and each solution is a ledger (every intermediate value on its own
line) whose numbers the engine computes for the state the student typed, so a
wrong line is found by comparison, not only a wrong answer.

1. Closed, isobaric: water at 1 MPa from 20 degC to 250 degC.  Q, W, the
   change of U, the fraction of Q that is latent.  Engine:
   `steam01_if97_verification` operation `isobar_1MPa`
   (`system/propsDict:92-96`).
2. Turbine, new inlet: steam at 60 bar and 450 degC, efficiency 0.80,
   exhaust at 0.5 bar.  Isentropic quality, real quality, work per kg, S_gen
   per kg.  Engine: `flashSpec` pair PS for the isentropic state and PH for
   the real one (the two calls the turbine itself makes,
   `src/unitOperations/rotating/IsentropicCore.H:76`).
3. Valve (switches: steady, adiabatic, W = 0): water at 10 bar and 450 K
   throttled to 1 bar.  h is constant; fraction flashed; S_gen > 0 with no
   heat and no work.  Engine: operation `throttle` of `flashSpec01` (header
   hand check: flash fraction 0.147).
4. A gas mixture, no phase change: 5 kW added to 1 mol/s of air at 1 bar and
   298.15 K.  Outlet temperature with a constant heat capacity, and what the
   engine's temperature-dependent one changes.  Engine:
   `tutorials/steady/thermo/air01_heater_expand`
   (`system/flowsheetDict`, unit `airHeater`, `Q 5.0 kW`).
5. Degrees of freedom: for each of five systems (pure liquid; boiling pure
   liquid; binary vapour-liquid; binary with two liquids and a vapour; a
   pure fluid at its triple point) give F and name a valid set of variables.
   Solution on the page (origin: page).

Problem 4 is there on purpose: the chapter's examples are steam, and the
balance must be seen to hold on something that is not.

### 4.7 Limits

* Kinetic and potential energy omitted; the engine's unit balances omit them
  too (state this once, with the size for a 100 m/s steam jet as a number).
* Steady state for the flowing devices; the unsteady form is the first
  equation with its left side kept (dynamic binaries; link, no content).
* Equilibrium states only: the wet exhaust is equilibrium wet steam; the
  case says the same ("no stage efficiency drop for moisture",
  `rankine03_wet_exhaust/README.md`, "Not modelled").
* Enthalpy and entropy are differences here; pure water on IF97 carries the
  triple-point datum (`src/thermo/pureFluid/IF97WaterFluid.H:46`), a mixture
  the elements datum.  Chapter 4 (Enthalpy datum) is where a datum matters.
* IF97 regions 1 to 4 only; region 5 (above 1073.15 K) is not implemented
  (`src/thermo/iapws/IF97.H:50`).

## 5. The bifurcation

### 5.1 (i) Pure fluids and cycles: first chapter `pure-fluid-states`

Starts from: one substance in a closed vessel, heated at constant pressure
(example A of the entry, now as the subject).  First figure: the P-v plane of
water with the saturation dome, three isotherms, the critical point; axes v
(m3/kg, logarithmic) and P (bar, logarithmic); liquid, two-phase and vapour
regions labelled.  First equation: on the plateau, v = (1 - x) v_f + x v_g,
and the same for h and s (the lever rule), which holds for every pure fluid.
Engine: `steamTables` modes `saturation` (T, psat, v_f, v_g, h_f, h_g, s_f,
s_g, h_fg) and `isobar` (`src/propertyOps/SteamTables.H:28-48`, registered at
`src/propertyOps/PropertyOperation.cpp:261`); `purePhaseDiagram` for the P-T
view with fusion and sublimation (`src/propertyOps/PurePhaseDiagram.H:28-37`,
registered `:235`); `flashSpec` for "which pair fixes the state"
(`:216`).  The kernel: IAPWS-IF97 regions 1, 2, 3, 4 and the B23 boundary
(`src/thermo/iapws/IF97.H:41-48`).  The rule that (T, P) does not name a
state on the plateau, and how the engine prices such a stream, is already
written (Theory Guide `sec:pure-fluid-density-phase`,
`docs/theoryGuide.tex:3990`; `rankine04_wet_condenser/README.md`).

### 5.2 (ii) Mixtures and phase equilibrium: first chapter `phases-in-contact`

Starts from: two phases alpha and beta in one closed vessel at rest, C
components, free to exchange heat, volume and matter.  First figure: that
vessel, two regions separated by an interface, each labelled with its T, P
and composition vector, and arrows for the three exchanges; the caption gives
the three equalities.  It is not a T-x-y diagram: that is one pair.
First equation, for every pair of phases and every model:

    T^alpha = T^beta,   P^alpha = P^beta,   f_i^alpha = f_i^beta   (i = 1..C)

from the entropy maximum of the isolated pair (the trunk's third balance with
S_gen = 0 at equilibrium).  Then the phase rule, counted from these
equations.  Then the MAP, one table:

| pair | how each fugacity is written | name | engine |
|---|---|---|---|
| vapour-liquid, low pressure | liquid by gamma_i x_i f_i^0, vapour by phi_i y_i P | gamma-phi | `gammaPhi` |
| vapour-liquid, high pressure | both by phi from one equation of state | phi-phi | `phiPhi` |
| liquid-liquid | both by gamma | gamma-gamma | `gammaGamma` |
| gas dissolved in a liquid | solute by a Henry constant | dilute solution | `diluteSolution` |
| vapour over an ionic solution | ions on the molality scale | (branch iv) | `electrolyteGammaPhi` |
| solid-liquid | pure solid against the liquid's gamma | (chapter 4) | `src/thermo/solidEquilibrium/` |
| one component, liquid-vapour | both roots of one equation | (chapter 2) | the cubic's saturation pressure |

The engine is built the same way and the page cites it: one Gibbs surface per
phase, each phase answering its effective fugacity, and the K-value between
any two phases is their ratio, K_i = fEff_alpha / fEff_beta
(`src/thermo/ThermoPackage.H:52-58`, `Kvec_phases` at `:344-349`); the five
formulations are listed at `src/thermo/ThermoPackage.H:60-62`.  Theory Guide:
`ch:fugacity` (`docs/theoryGuide.tex:12095`), `eq:gamma-phi-here` (`:12225`).

Worked example: ONE binary read through two rows of the map, so the student
sees the equation is the same and only the way of writing f changes.
Candidates that exist: `tutorials/steady/flash/flash01_benzene_toluene`
(gamma-phi), `flash10_ch4propane_pcsaft` or `flash09_n2ch4_stryjek` (an
equation of state on both phases), `vlle01_waterButanol` (two liquids).  The
builder reads their `thermoPhysPropDict` and picks the pair of cases whose
K-values a student can reproduce by hand (Raoult with a vapour-pressure
equation; one activity coefficient given).  Problems: bubble pressure of a
new binary by hand from two vapour pressures and two activity coefficients;
count F for three systems; decide the formulation for four described systems.
Hand-over: to `flash-operating-line` for the material balance, to `two-roots`
for the one-component instance, to `how-many-phases` for "is it really two
phases", to Liquid-mixture models for where gamma comes from.

`two-roots` changes by ONE sentence at the top (its opening names it as the
one-component instance of the equal-fugacity condition and links back).  Its
body is not touched.

### 5.3 (iii) Chemical equilibrium: first chapter `reaction-equilibrium`

Starts from: a closed system at fixed T and P in which species react.  First
figure: G of the system against the extent of reaction for one reaction, with
the minimum marked and the slope equal to sum_i nu_i mu_i (axes: extent, mol;
G, kJ).  First equation, general: at fixed T and P, G is a minimum subject to
the element balances A n = b; for one reaction this is sum_i nu_i mu_i = 0,
and with mu_i = mu_i^0 + R T ln a_i it becomes K = exp(-Delta_r G^0 / R T) =
product of a_i^nu_i.  Engine: `reactionGibbs`
(`src/propertyOps/PropertyOperation.cpp:255`) for Delta_r G^0 and K against
T; `gibbsReactor` (`src/unitOperations/UnitOperation.cpp:182`) on
`tutorials/steady/gibbs/gibbs01_water_gas_shift` for the composition; the
page solves the same state by K and extent by hand.  Problems: a new
temperature; a new feed ratio; an inert added.  Conditional on the reading
named in 3.5.

### 5.4 (iv) Electrolyte solutions: first chapter `ionic-solutions`

Starts from: a salt dissolved in water; the species inside are ions.  First
figure: a beaker with the species list and two closing conditions written
beside it (material balance per component; sum of z_i m_i = 0).  First
equation: electroneutrality with the material balances, then the chemical
potential on the molality scale, mu_i = mu_i^0 + R T ln(gamma_i m_i / m^0),
the mean ionic activity coefficient and the ionic strength
I = 1/2 sum m_i z_i^2.  Holds for strong and weak electrolytes, one salt or
many.  Engine: `speciate` (`src/propertyOps/PropertyOperation.cpp:259`) and
`electrolyteActivity` (`:257`); Theory Guide `ch:electrolytes`
(`docs/theoryGuide.tex:8421`) and `ch:speciation` (`:10444`).  The builder
picks the shipped case under `tutorials/props/electrolyte/` (directory
confirmed; its cases were not read for this design).  `electrolyte-models`
then opens, correctly, on Debye-Hückel as the first MODEL of gamma.

### 5.5 The section "Where the subject divides" of the entry chapter

Four lines, one per branch, each saying which term of section 4.4 the branch
supplies:

* one substance: h, s, v from tables or one equation of state, and the
  cycles built from the four devices;
* several components, more than one phase: which phases, of what
  composition (equal fugacities);
* species that react: how far (minimum G under the element balances);
* ions: the same two questions with charge as one more balance.

## 6. Rankine: it runs in the engine

### 6.1 Evidence in the tree

* Steam tables: IAPWS-IF97 regions 1 to 4, `src/thermo/iapws/IF97.H:41-48`;
  the pure-fluid wrapper `src/thermo/pureFluid/IF97WaterFluid.H:62-68`;
  selected by `pureFluids { water { method IF97; } }`
  (`tutorials/steady/power/rankine02_water/constant/thermoPhysPropDict:44-47`).
* Units: `pump`, `boiler`, `condenser`, `turbine` registered at
  `src/unitOperations/UnitOperation.cpp:206, 196, 197, 205` (boiler and
  condenser are aliases of `phaseChanger`, `:195`); the phase changer takes
  `outletState saturatedLiquid` (`src/unitOperations/heatTransfer/PhaseChanger.cpp:462-464`);
  the pump is the incompressible v dP model
  (`src/unitOperations/rotating/Pump.cpp:71`); a condensing discharge is
  found by the (P, S) and (P, H) state inversion
  (`src/unitOperations/rotating/IsentropicCore.H:76`,
  `IsentropicCore.cpp:179`).
* A shipped closed cycle: `tutorials/steady/power/rankine02_water`
  (`system/flowsheetDict:50-105`: feedPump to 80 bar, boiler to 773.15 K,
  turbine W_shaft -9.0 kW at eta 0.85, condenser to saturated liquid, the
  condensate as tear), with goldens (`expected`: boiler Q_kW 47.837362502,
  condenser Q_kW -39.0172479639, turbine P_out 858590.397 Pa).
* Witnesses of the wet end: `rankine03_wet_exhaust`, `rankine04_wet_condenser`.
* `rankine01_water` is gas-phase only by its own header and is NOT a Rankine
  cycle; it is not used.

### 6.2 Measured on 2026-12-12

Binary: the primary checkout's `choupoSolve` (it reports commit
`c45cbdecd8`), data from this worktree (`CHOUPO_HOME`), cases copied to a
scratch directory.  Nothing was written to the tree.

| quantity | `rankine02_water` as shipped | same case, `W_shaft -19.44 kW` (scratch) |
|---|---|---|
| exit code, recycle | 0, converged in 2 passes | 0, converged in 2 passes |
| pump W_shaft | 0.180 kW | 0.182 kW |
| boiler duty | 47.8374 kW | 57.6065 kW (latent 25.9692, sensible 31.6373) |
| turbine | -9.000 kW, P_out 8.586 bar, dry (vf 1) | -19.440 kW, P_out 0.0997 bar, T_out 318.90 K, V/F 0.8898 |
| condenser duty | -39.0172 kW | -38.3482 kW, all latent |
| sum of Q and W | 0.0002 kW (printed digits) | 0.0003 kW (printed digits) |
| energy boundary residual | 0.0000 kW | 0.0000 kW |
| second-law ledger | 4 hold, 0 violate | 4 hold, 0 violate; S_gen pump 0.115, boiler 34.87, turbine 10.76, condenser 0.000, plant 45.74 W/K |
| thermal efficiency (W_turbine - W_pump) / Q_boiler | 18.4 % | 33.4 % |

The scratch variant is the textbook condensing cycle (80 bar, 500 degC, 0.1
bar).  Its numbers agree with a steam-table hand calculation: boiler duty per
kg 57.6065 / 0.018015 = 3197.7 kJ/kg against h(80 bar, 500 degC) - h(feed) =
3399.4 - 201.7 = 3197.7 kJ/kg (3399.4 from the header of `flashSpec01`; 201.7
is the engine's 3633.24 J/mol feedwater enthalpy).  The turbine announces the
wet discharge and the erosion advisory; it changes no number.

### 6.3 Decision

Rankine ENTERS the family, as chapter 2 of branch (i).  Its slice ships the
condensing variant as a tutorial case (proposed name
`tutorials/steady/power/rankine05_condensing_cycle`: `rankine02_water` with
`W_shaft -19.44 kW` and re-seeded `0/`), because the shipped `rankine02`
keeps its exhaust dry at 8.6 bar and gives an efficiency no textbook shows.
The chapter's first figure is the four devices in a loop with the four state
points, beside the T-s diagram with the dome (s in kJ/(kg K), T in K), both
drawn from the run's stream table and the `steamTables` saturation line.
Problems: a new boiler pressure; a new condenser pressure; efficiency 1.0
against 0.85 (the Carnot comparison by the mean temperature of heat
addition).

Three things the page must explain because the run prints them:

* the turbine is specified by W_shaft and eta and RETURNS P_out
  (`rankine02_water/system/flowsheetDict:83-87`), the reverse of the textbook
  statement; problems are posed with a target back-pressure and the student
  is told the engine finds the work that lands there (or the problem is
  checked through `flashSpec` pair PS);
* the case's `thermoPhysPropDict` says `fugacityModel idealGas` and the log
  says the vapour density law is the ideal gas, while water's properties come
  from IF97 through `pureFluids`: the override replaces the routes on that
  component ("the declared surface REPLACES the component-correlation routes
  it covers", printed by the run);
* four EXTRAPOLATION lines about the vapour pressure of water asked above its
  critical temperature at 773.15 K appear in every run; the case header
  already states that no printed number depends on them
  (`rankine02_water/constant/thermoPhysPropDict:15-18`).

## 7. Risks

1. **Id clash.**  A path and a family both named `thermodynamics`
   (`registry.ts:241`).  Retire the path in slice S1; check
   `bin/curate/check_method_tools.py:370` (it walks paths and families
   together) and the site artefact `methodTools.json`.
2. **Pinned openings.**  `gui/tests/methodFamilies.test.ts:73` asserts that
   the phase-equilibrium URL opens the Roots chapter, "the pure fluid before
   the mixture"; `:65` pins the mixtures opening.  S2 rewrites the first on
   purpose (the test encodes the defect) and leaves the second.
3. **A tool in one family only.**  Exergy cannot be both in Heat and in the
   trunk; flash-operating-line cannot be both in Distillation and in branch
   (ii).  Resolved by cross-reference; do not relax the rule.
4. **Shelf against family.**  `two-roots` and `how-many-phases` sit on the
   shelf "Separations & phase equilibria", the trunk pages on
   "Thermodynamics".  Families already cross shelves (Heat); no change, but
   the new pages take the shelf "Thermodynamics".
5. **A steam-only entry.**  Examples A to C are all water.  Problem 4 (air)
   and the first figure (no fluid named) carry the generality; a reviewer
   checks that no sentence of sections 1 to 3 says "steam".
6. **Run time in the browser.**  The closed cycle is a recycle solve
   (2 passes); the entry uses single-unit cases only, the cycle belongs to
   the Rankine chapter.  Measure the WASM time of `rankine02_water` before
   deciding live against recorded.
7. **The binary used for 6.2 is not this tree's build** (primary checkout,
   `c45cbdecd8`).  The S4 builder re-runs both columns on its own build
   before writing a number on a page; the shipped column is golden-pinned and
   should not move.
8. **Not read in this design** and therefore assumptions: the bodies of
   `equilibrium-landscapes` (3.5), `salt-mixing`, `sour-water`,
   `compression`, `letdown`; the cases under `tutorials/props/electrolyte/`;
   `brayton01_gas_turbine`.  Each slice starts by reading its own.
9. **Chapter-order debt.**  `gui/tests/chapterOrder.test.ts:111` holds the
   failing pages to a pinned list that only shrinks; a new handbook page must
   pass R1 to R4 on arrival, and a moved page keeps its pin.
10. **Rewriting by stealth.**  Moving fifteen pages is registry work.  Any
    page whose own opening fails the owner's criterion (for example
    `electrolyte-models` as a first chapter) is fixed by a new first chapter
    in front of it, not by editing it inside a move slice.

## 8. Tests to write

* `methodFamilies.test.ts`: the `thermodynamics` family opens
  `thermodynamic-system`; `phase-equilibrium` opens `phases-in-contact` and
  `two-roots` follows it; each branch family's first chapter is the one named
  here; `mixtures` title is "Liquid-mixture models"; no tool in two families
  (existing test, re-run).
* Entry-chapter invariants, one test per new first chapter, as data: the
  first figure's caption and the first equation contain no component name and
  no model name (a word list: water, steam, propane, Peng-Robinson, NRTL,
  UNIQUAC ...).  This is the 2026-12-12 defect as a machine, on the five new
  entries and (pinned as debt) on the existing family openings.
* `thermodynamic-system`: the three worked examples' page numbers equal the
  engine's (A: h and v at 20 degC, saturation, 300 degC of `isobar_1bar`; B:
  the four golden-marked numbers of `rankine03_wet_exhaust`; C: Q of
  `rankine04_wet_condenser`); each problem's ledger sums to its answer; the
  first-law line of every example closes to the printed digits.
* `rankine-cycle`: sum of the four unit duties and works is zero to the
  printed digits; efficiency recomputed from the four KPIs; the T-s points
  lie on the `steamTables` saturation line where the state is saturated.
* `phases-in-contact`: for the worked binary, the hand K-values equal the
  engine's `K` to the stated digits in both formulations; the map table's
  formulation names are exactly the five of `ThermoPackage.H:60-62` (read
  from a generated list, not typed twice).
* Existing gates that must hold on every slice: `check_method_tools`,
  `check_lesson_references`, `check_lesson_symbols`,
  `check_lesson_typed_numbers`, `check_lesson_prose_citations`,
  `check_edutool_form`, `tests/methodOrigins.test.ts`,
  `tests/chapterOrder.test.ts`, `tests/lessonAnchors.test.ts`; validation by
  reach is `bin/runTests --gui` (plus `--scope` on the new case in S4).

## 9. Slices

Each is one general, about 60 tool calls, its own worktree.  The four
criteria of rule 4d are listed per slice: (1) Theory Guide section with a
`\label`; (2) the page's Theory link (`theory:` in `registry.ts`) opens it;
(3) Tutorials Guide, `docs/tutorials-catalogue.md`, the `docs/ai` file
(`bin/curate/gen_ai_edutools.py`), the capability index, and the EduTools
Guide subsection `sec:edu-<id>`; (4) PDFs rebuilt.

| slice | content | owns | 4d (1) label | 4d (2) | 4d (3) | 4d (4) |
|---|---|---|---|---|---|---|
| S1a | `thermodynamic-system`: sections 1 to 8, first figure, examples A to C live | new lesson and tool files; `registry.ts` entry | NEW `sec:thermo-system-balances` in the Theory Guide: the three balances as the engine reports them, sign convention, omitted terms; cites `sec:second-law-ledger` | `theory: "sec:thermo-system-balances"` | EduTools Guide `sec:edu-thermodynamic-system`; catalogue rows of steam01, rankine03, rankine04 gain "read by"; docs/ai regenerated; capability index | yes |
| S1b | problems 1 to 5 with ledgers; family `thermodynamics` (trunk of four), path retired, optional `parent` field; family tests; the no-component-name test | `registry.ts` families block, `methodFamilies.test.ts`, the new test | none new (text and registry) | unchanged | EduTools Guide family paragraph; docs/ai regenerated | yes |
| S2 | `phases-in-contact`; reorder `phase-equilibrium` (five chapters); one-sentence openings of `two-roots` and `four-ways-mixture`; `mixtures` retitled, `cosmo-sac-theory` added | new lesson and tool; two opening strings; registry; `methodFamilies.test.ts:73` | existing `ch:fugacity` (`docs/theoryGuide.tex:12095`) gains a labelled subsection `sec:phases-in-contact` with the map table | `theory: "sec:phases-in-contact"` | EduTools Guide `sec:edu-phases-in-contact`; catalogue rows of the two or three flash cases; docs/ai; capability index | yes |
| S3 | `pure-fluid-states`; family `pure-fluids-cycles` with one chapter | new lesson and tool; registry | existing `sec:pure-fluid-who-governs` (`:3937`) and `sec:pure-fluid-density-phase` (`:3990`); add `sec:lever-rule-pure` if the lever rule has no labelled home (check first) | `theory:` the label that holds the lever rule | EduTools Guide `sec:edu-pure-fluid-states`; catalogue rows steam01, steam03, flashSpec01; docs/ai; capability index | yes |
| S4 | case `rankine05_condensing_cycle` (golden-recorded, closures gated) and `rankine-cycle` chapter | the new case; new lesson and tool; registry | NEW `sec:rankine-cycle` beside `ch:phase-changer` (`:23395`): the four devices as implemented, the tear, what is not modelled | `theory: "sec:rankine-cycle"`; `gui/src/case/modelDocs.ts` only if a unit block gains a link | Tutorials Guide entry and catalogue row for the new case; EduTools Guide `sec:edu-rankine-cycle`; docs/ai; capability index | yes |
| S5 | read `equilibrium-landscapes` step 1; then `reaction-equilibrium` or the promotion; family `chemical-equilibrium` | new lesson and tool (if needed); registry | existing `sec:gibbs-maps`; add `sec:reaction-equilibrium-k` if K by extent has no labelled home | `theory:` that label | EduTools Guide subsection; catalogue row gibbs01; docs/ai; capability index | yes |
| S6 | `ionic-solutions`; family `electrolyte-solutions` | new lesson and tool; registry | existing `ch:electrolytes` (`:8421`), `ch:speciation` (`:10444`); add `sec:molality-scale` if absent | `theory:` that label | EduTools Guide subsection; catalogue row of the case chosen; docs/ai; capability index | yes |
| S7 (later) | `gas-turbine-cycle` from `brayton01_gas_turbine` | new lesson and tool; registry | to be named after the case is read | to follow | to follow | yes |

Order: S1a, S1b first (the door), then S2 (it removes the judged S1 defect),
then S3 and S4 in sequence (S4 needs S3's family), S5 and S6 in parallel with
them (disjoint files except `registry.ts`, which merges by union of array
entries).  Validation per slice: `bin/runTests --gui`; S4 adds
`bin/runTests --scope steady/power/rankine05_condensing_cycle` and reports
the closures it held (mass: closed cycle, per-unit; elements; energy 0.0000
kW; second law 4 hold).  One WASM rebuild after S4 (a new case only, no
engine change in any slice).

No slice changes engine code.

## Independent review and the architect's decisions (2026-12-12)

An independent reviewer (shown the design, not the architect's judgement) re-ran the Rankine numbers
(all reproduced: shipped 47.8374 / -39.0172 kW at 8.586 bar, 18.4 %; condensing variant 57.6065 /
-38.3482 kW at 0.0997 bar, V/F 0.8898, 33.4 %) and challenged the rest.  Re-read by the architect at
the cited lines; these decisions SUPERSEDE the sections above where they differ:

1. **No `parent` field, no retirement of the path `thermodynamics`, no word-list test.**  Families stay
   flat (`?path=` and `?family=` are separate namespaces, registry.ts:2450-2453, so there is no id clash);
   a `parent` would reach bin/buildSite:407-428, PathBar.tsx:76, method_tools.mjs and
   check_method_tools.py for no reader gain.  The proposed test that an entry's first caption names no
   component would fail the good Drying entry (DryingBalanceTool.tsx:198-203 names water, rightly).
   The 2026-12-12 defect stays a REVIEW criterion (C668 step 0), not a word list.
2. **The first equation is written in kg (or per element)**, not moles: with reaction a molar balance
   has a generation term, which is the branch-iii trap.
3. **A trunk chapter on Gibbs energy and chemical potential is added** between the pure fluid and the
   equilibria: three branches start from equal mu_i (f_i is a definition on top, awkward for ions and
   solids).  The phase-equilibrium entry starts from equal mu_i, then f_i.
4. **Branch order i, ii, iii, iv is stated** (electrolytes need K; sour water needs ii and iii).
   `two-roots` and `pcsaft-theory` go to branch i (pure-fluid equation of state), not to mixtures.
5. **Entropy generation of a unit with heat is printed as a convention**: the ledger prices Q at the
   unit's stream temperature (hottest received, coldest rejected), so the boiler's 34.87 W/K and the
   condenser's 0.000 depend on that boundary.  The figure and section 6.2 say so; a student who puts
   the furnace at 1500 K must be shown why their number differs.
6. **`standard-state` does not enter the trunk as written**: it opens on hydrogen on SRK
   (standardStateLesson.ts:52-55) and holds half of branch iii; it is placed in branch iii and its
   opening is revised there.
7. **Example A** (Q = h2 - h1) moves after enthalpy is introduced.  Entry problem 5 (F of a binary VLLE)
   is dropped from the entry.
8. **The Rankine chapter waits on an engine slice**: the turbine reads only `W_shaft` and `eta`
   (Turbine.cpp:81-82), so a student cannot type a condenser pressure.  Queued as its own engine item
   (Main's lane); `rankine05_condensing_cycle` ships with it.
9. **Corrections**: flashSpec pairs are PH, PS, TVF, PVF (SpecifiedFlash.cpp:56-69); the column header
   of the per-unit ledger is SecondLawLedger.cpp:336-337; rankine03 pins three golden rows and its hand
   check is at 0.1 bar against the engine's 0.0980 bar; registry lines in 2.1-2.2 are stale by +3 after
   `drying-balance`; `equilibrium-landscapes` opens on the gibbsMap operation, so `reaction-equilibrium`
   must be written.
10. **First slice (S1), smaller**: `thermodynamic-system` with examples B (turbine, rankine03) and C
    (condenser, rankine04) and problems 2-4 through flashSpec and air01; flat registry; nothing else.
    It waits until Vítor has read the Drying entry, whose form it repeats.
