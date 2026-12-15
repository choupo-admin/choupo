# C747 -- the entry chapters of the EduTools tree still to write: what each founds, on which engine case, in which order

Design, 2026-12-15.  The curricular tree (`gui/src/ui/methods/curriculumTree.ts`)
holds ELEVEN `toWrite` nodes (`:113, :147, :153, :172, :209, :227, :259,
:353, :502, :576, :673`; the brief said twelve, the file has eleven).  Five
entry chapters exist already
(`thermodynamic-system`, `column-system`, `phase-contact`,
`adsorption-operation`, `mixture-equilibrium`; designs
`docs/design/c674-thermodynamics-family.md`, `c674-edutools-home-tree.md`).
This design decides the eleven: the concepts each one founds, the
engine case under it, its steps, the links it creates, the homes that move,
the order of construction, the slices, and what the engine lane (Main) owes.

Every count below was measured on 2026-12-15 on this tree (merge of
`claude/choupo-simulator-new-session-s494v2` at 30224e3c24; 138
`gui/src/ui/methods/*Lesson.ts` modules; `generated/conceptLinks.json`: 62
concepts, 447 links, 114 chapters) with the script of section 10.  Every case
named as "runs" was run with the primary binaries
(`/home/user/choupo/choupoSolve`, `choupoProps`, `choupoCtrl`) on a scratch
copy.  The design writes no physics and moves no number.

## 0. Bad news first

1. **Branch 1 is empty.**  `balances` ("1. Process formulation and
   balances") has no chapter at all: its only child with content is the
   `toWrite` at `curriculumTree.ts:113`; `balance-equations`, `accumulation`
   and `recycle-purge-bypass` (`:115-128`) have empty `children`.  The first
   branch of the curriculum is drawn nowhere.  `process-formulation` is the
   chapter that makes it exist, and the case it needs (a tank with two feeds
   and one outlet) is NOT in `tutorials/`: no shipped case is a lone mixer.
   The scratch case runs (section 2, P1).
2. **Four of the eleven chapters cannot show their first equation with an
   engine number today.**  The engine publishes no chemical potential, no
   Gibbs energy and no fugacity per phase (`propertyPoint` publishes Cp_ig,
   H_R, H_ig, H_real, P, S_R, S_ig, S_real, T, Z, Z_liquid, gamma, v_molar,
   v_molar_liq: the `diag_[...]` keys of `src/propertyOps/PropertyPoint.cpp`,
   `gamma` at `:181`; the log of `flash01_benzene_toluene` contains the word
   "fugacity" zero times); no operation gives G against the extent of a
   reaction (`src/propertyOps/ReactionGibbs.H:33-40`: standard quantities
   only); the pellet field carries no flux column
   (`pelletConcentrationField.csv`: geometry, phi, phi_char, xi, c_over_cs,
   c_over_cs_closedForm, absDeviation); there is no engine witness of a local
   balance of heat or of momentum.  Each of these is a request to Main
   (section 6); each chapter has a form that ships without it and says what
   is missing.
3. **Fundamental concepts sit in specialised chapters.**  Ten of the 62
   declared concepts are foundations whose home is a later, narrower chapter:
   vapour pressure in `property-origins` (29 chapters link it), Newton's
   method in `relaxation` (26), fugacity in the liquid-models chapter (19),
   bubble point (17), K-value (14) and dew point (5) in the flash chapter of
   Distillation, equilibrium constant in `standard-state` under a title about
   its temperature dependence (12), degrees of freedom in `column-system`
   (8), time constant in `bode` (5), speciation in `sour-water` (4).  Eight
   moves are proposed (section 4); two of them reverse decisions the
   architect took today (time constant in `bode`; "Newton untouched") and are
   listed as HIS call, not built by default.
4. **A wrong link exists today.**  `thermodynamic-system`, step "State and
   its variables", marks "degrees of freedom" (the phase rule's intensive
   count) and the mark opens the COLUMN chapter (the only home of
   `degrees-of-freedom`, `columnSystemLesson.ts:211-213`).  The phase rule
   has no home (3 modules mention it, none is titled after it).
5. **Six existing entry chapters are the home of nothing**:
   `thermodynamic-system`, `reactor-balances`, `adsorption-operation`,
   `drying-balance`, `membrane-separation`, `process-safety` each declare 0
   concepts (`generated/conceptLinks.json`, `chapters[].homes`).  The
   principle of this design applies to them too; that is one more slice (X1,
   section 5), not part of the eleven.
6. **Sixteen tools are inline TSX and cannot be a home** (C719 D1 (c)):
   among them `what-is-entropy`, `what-is-exergy`, `front-end-loading`,
   `plant-cost` (absent from `conceptLinks.json` `chapters`).  Entropy,
   exergy, capital cost and the estimate classes therefore have no possible
   home until those tools become lesson modules; `product-to-investment`
   takes the economic ones it legitimately founds, not the rest.
7. **Every chapter slice touches the same eleven shared files**
   (`registry.ts`, `curriculumTree.ts`, `MethodsWorkspace.tsx`,
   `lessonReferences.json`, three shared tests, `docs/theoryGuide.tex`,
   `docs/eduToolsGuide.tex`, `docs/ai/edutools*.md`, `generated/*.json`, two
   PDFs; measured on the files that name `column-system` and on the stat of
   33435daa52).  Parallel building is possible only under the rule of
   section 3.3.
8. **C720 is open on the same lesson files.**  Its slices F1-F5 fold repeats
   branch by branch and its design states "no home moves".  The moves of
   section 4 come AFTER the C720 slice of the same branch, never beside it.
9. No screen of any of this has been seen by the designer; the counts of
   mentions are module counts by regular expression, upper bounds with noise
   named where it was seen ("integrates", "IRR", "gain", "quality").

## 1. The principle, as a rule a builder can check

An entry chapter is not an introduction, a summary or an index of the
chapters after it (external review adopted 2026-12-15).  It is the scientific
foundation from which the specialisations emerge.  As acceptance:

* **E-1  One system, stated before any equation.**  The chapter opens on a
  boundary and what crosses it, as the four existing entries do
  (`columnSystemLesson.ts:42-53`).
* **E-2  The equations hold for every chapter of the branch.**  A step whose
  equation is true for one equipment only belongs to that equipment's
  chapter.  The test: each later chapter of the branch can cite a step of
  the entry as the general form of what it writes.
* **E-3  It is the home (`defines`) of the concepts the branch presupposes**
  and that no chapter derives.  It never re-explains a concept that has a
  home: it links (C719), or the home moves here by a named slice.
* **E-4  One engine run under it.**  Every number comes from a shipped case
  run in the browser and read by a `*Facts.ts` module; the page does
  declared arithmetic only (a difference, a ratio of two engine numbers,
  stated in the limit that names it).  No property, no equilibrium, no
  kinetics in TypeScript.
* **E-5  One quantity, one value**: a number shown twice comes from one
  field of one run; a `*OneNumber.test.ts` holds each repeated number.
* **E-6  No imposed path, no multiple choice.**  Text impersonal.  Problems
  are open, on new states, the worked solution apart from the statement
  (the form of `columnSystemLesson.ts:359-388`).  A last step names where
  the subject divides and which chapter treats what; it is one step, not
  the chapter.
* **E-7  Size by the intellectual unit.**  The existing entries have 7 to 10
  steps and 5 or 6 limits (296-394 lines of lesson module); none of the
  eleven needs more, three need fewer.
* **E-8  CLAUDE.md §3 in the same slice**: Theory Guide section with a
  `\label`, the page's `theory:` opening it, EduTools Guide subsection,
  `docs/tutorials-catalogue.md` rows ("read by"), `docs/ai` regenerated,
  capability index, PDFs rebuilt.

## 2. The eleven chapters

Notation: "n/t" after a concept is (modules that mention it / modules with a
step titled after it), of 138; a NEW concept has no `defines` today; MOVE
names a concept whose home changes (section 4).  The reach of a chapter is
the number of distinct modules that mention at least one of its NEW concepts
(an upper bound on the chapters that gain a link) plus the chapters that
already link its MOVED concepts (unchanged by the move: a mark is keyed by
the concept id).

Theory Guide labels were read on this tree (`docs/theoryGuide.tex`); the line
numbers quoted in the C674 design are stale (`ch:fugacity` is at `:13287`,
`ch:electrolytes` at `:8583`), so slices cite LABELS.

### P1 `process-formulation` -- "Process formulation" (branch 1; `curriculumTree.ts:113`)

**Founds.**  The problem before any equation: a boundary, the streams that
cross it, a basis, the unknowns, the specifications, and the count that says
whether the problem is posed.  NEW: `system-boundary` (3/1),
`steady-state` (32/6), `component-balance` (mass / material / species
balance, 35/4), `element-balance` (11/2), `balance-closure` (18/3),
`stream-specification` (a stream is its component flows and two variables,
11/1), `basis-of-calculation` (0 by the strict phrase; "basis" alone is in 42
modules and means dry basis, mass basis, per-kilogram basis: the builder
measures with the `not` contexts before declaring).  MOVE:
`degrees-of-freedom` (8 linkers).  Reach: 76 modules, the second largest.

**Engine case.**  None shipped.  Minimal case to write:
`tutorials/steady/flowsheets/tank01_two_feeds` -- one `mixer`, inputs
`( feedA feedB )`, output `( outlet )`.  Measured on a scratch twin (thermo
and feed of `process03_recycle`, feed A 0.5 + 0.5 kmol/h ethanol + acetic
acid at 350 K, feed B 0.2 + 1.0 kmol/h at 300 K): exit 0; mass per component
in = out (ethanol 32.2483 kg/h, acetic acid 90.0780 kg/h); elements C 4.4,
H 10.2, O 3.7 kmol-atom/h, closure 100.0000 %; H_in = H_out = -253.9543 kW;
`entropyBalance_byUnit.csv`: S_gen 0.5443 W/K, HOLDS.  The engine refuses the
case when `0/outlet` is absent ("0/ COMPLETENESS violated BEFORE the
solve"): the refusal is itself material for the step on what a posed problem
needs.  The shipped case uses water (feed A) and ethanol + water (feed B) so
that P10's dynamic twin is the same tank (`dynamicTank` on water + ethanol
ran, P10).  No engine change.

**Steps** (7).  1 Boundary and streams (first figure: the tank, three
arrows).  2 Stream variables and the basis.  3 Balances at steady state:
total, per component, per element; what an inert adds.  4 The energy balance
of the same boundary, by reference to `thermodynamic-system` (link, not
restated).  5 Unknowns, equations, specifications: the count (home of
`degrees-of-freedom`); under-, exactly and over-specified, each on the tank;
the engine's two refusals as the over- and under-posed cases.  6 Closure: how
a solved problem is checked, and what the engine reports (the three balance
files of the run).  7 Where the subject divides: accumulation, reaction,
recycle (the three empty sub-nodes named as not written).
Problems: three tanks on new states, one redundant specification (form of
`columnSystemLesson.ts:381`).

**Links created.**  From `column-system` step 6 (keeps the column's own count
and links the general one), `thermodynamic-system`, `reactor-balances`,
`adsorption-operation`, `drying-balance`, `membrane-separation`,
`phase-contact`, `tear-streams`, `data-reconciliation`
(`element-balance`, `balance-closure`); the six "other-sense" rows of
`degrees-of-freedom` in `gui/tests/conceptLinkDebt.tsv` (statistics) stay.
Theory Guide: `ch:balances` (`:24320`) gains `sec:process-formulation`.

### P2 `gibbs-chemical-potential` -- "Gibbs energy and chemical potential" (`:147`, last chapter of the trunk)

**Founds.**  Why G is the potential of a system held at T and P, and what
each component contributes to it.  NEW: `gibbs-energy` (30/8),
`chemical-potential` (16/0: sixteen modules use it and none explains it),
`partial-molar-property` (7/0), `gibbs-duhem` (11/2),
`equilibrium-criterion` (minimum G at fixed T and P, 11/1).  MOVE:
`fugacity` (19 linkers; today "Two ways to write the fugacity of the liquid"
in `mixture-equilibrium`, which is a liquid-model section).  Reach: 34
modules + 19.

**Engine case.**  Partly.  `props/scan/binary04_tangent_plane_water_nbutanol`
runs (exit 0) and writes `binaryLle.csv` with `x1, gmix_J_per_mol, role,
beta`: the molar Gibbs energy of mixing against composition and the common
tangent -- the chemical potentials as the tangent's two intercepts, read
from the engine's curve.  `propertyPoint` gives H_real and S_real of a
state, so g = h - T s is one declared subtraction of two engine numbers.
What is missing is mu_i of a component in a mixture as a number: request E1.
Without E1 the chapter ships with the curve, the tangent and g of a pure
state, and the limit says that mu_i is drawn, not printed.

**Steps** (7).  1 From the entropy balance of the trunk to a potential at
fixed T and P (links `thermodynamic-system`; entropy has no home, bad news
6).  2 dG = -S dT + V dP + sum mu_i dn_i: the chemical potential defined.
3 Partial molar properties and the sum rule.  4 Gibbs-Duhem: what cannot
vary independently.  5 Equilibrium as the minimum of G; the tangent on the
engine's curve.  6 Fugacity and activity: the chemical potential on a
pressure scale and on a composition scale (home of `fugacity`; `activity`
declared only if the builder's measurement shows its terms separable from
"activity coefficient": 47 modules contain the word).  7 Where the subject
divides: phases (P4), reactions (P5), ions (P6).
Theory Guide: `sec:gibbs-phase` (`:5191`) exists; add
`sec:chemical-potential`.

### P3 `pure-fluid-states` -- "States of a pure fluid" (`:153`)

**Founds.**  The P-v-T surface of one substance.  NEW: `saturation`
(31/3), `critical-point` (9/0), `triple-point` (4/0), `latent-heat` (22/1),
`lever-rule` (9/6: six modules title a step after it; D1 will list them and
each is read once: the binary and ternary levers are local forms, the
statement of the rule is here), `superheat` (9/1), `subcooling` (11/0),
`vapour-quality` (2 by the strict phrase), `clapeyron-equation` (2/0).
MOVE: `vapour-pressure` (29 linkers, the most linked concept of the tree;
today in `property-origins` "Correlated values: vapour pressure and the
acentric factor", where `antoine-equation` stays).  Reach: 45 + 29.

**Engine case.**  Exists, all run (exit 0): `props/steam/steam04_rankine_dome`
(the dome, already read by `rankine-cycle`),
`props/thermo/flashSpec01_wet_steam_expansion` (which pair fixes a state),
`props/scan/phase01_water_full` (`purePhaseDiagram`: the P-T view with
fusion and sublimation).  Operations and kernel as cited in
`c674-thermodynamics-family.md` section 5.1.  No engine change.  One-number
duty: the dome is shown in `rankine-cycle` too; both pages read
`steam04_rankine_dome` and a test holds the shared saturation values.

**Steps** (6): the surface and its three projections; the saturation line as
vapour pressure against temperature (home of `vapour-pressure`), ending at
the critical point and starting at the triple point; inside the dome,
quality and the lever rule for v, h, s; latent heat and the Clapeyron slope;
which pair of variables names a state (T and P do not on the plateau: the
engine's `flashSpec` pairs); where the subject divides (cycles; equations of
state in `two-roots`; mixtures in P4).  Theory Guide:
`sec:pure-fluid-who-governs` (`:3937`), `sec:pure-fluid-density-phase`
(`:3990`).

### P4 `phases-in-contact` -- "Phases in contact" (`:172`)

**Founds.**  Equality of T, P and of each component's chemical potential
between phases, for every pair of phases and every model (design:
`c674-thermodynamics-family.md` section 5.2, kept).  NEW:
`phase-equilibrium-condition` (5/0), `phase-rule` (3/0),
`partial-pressure` (20/0: twenty modules, no home), `tie-line` (5/2).
MOVE: `bubble-point` (17), `dew-point` (5), `k-value` (14) from
`flash-operating-line`.  STAYS: `raoult-law`, `activity-coefficient`,
`azeotrope`, `poynting-factor` in `mixture-equilibrium` (an entry of the
same branch); `henry-law` in `one-flux-many-units` (C720: no move).
Reach: 29 + 36.

**Engine case.**  Exists: `steady/flash/flash01_benzene_toluene` (exit 0,
V/F 0.303984, the log prints K = 1.6514 for benzene from Psat = 1.6514 bar),
`bubbleT01_ethanol_water` (the first bubble: exit 0).  The first equation
f_i^alpha = f_i^beta has no engine number on either side: request E1.
Without E1 the chapter shows T, P, x, y and K of the run and states the
equality in symbols; it must NOT multiply x_i by Psat_i in the page (that is
Raoult's law, physics).  The phase-rule fix of bad news 4 lands here: the
mark in `thermodynamic-system` is retargeted to `phase-rule`.

**Steps** (7): two phases in one closed vessel; the three equalities from
the entropy maximum (links P2); the phase rule counted from them; the map of
formulations (the table of C674 5.2, each row a link); partial pressure and
the K-value; the first bubble and the last drop of an ideal binary (homes of
`bubble-point`, `dew-point`) on the engine's run; where the subject divides.
Theory Guide: `ch:fugacity` gains `sec:phases-in-contact`.

### P5 `reaction-equilibrium` -- "Reaction equilibrium" (`:209`)

**Founds.**  How far a reaction goes at fixed T and P.  NEW:
`extent-of-reaction` (7/1), `stoichiometric-coefficient` (13/0),
`reaction-gibbs-energy` (5/0), `reaction-quotient` (2/0), `le-chatelier`
(1/0).  MOVE: `equilibrium-constant` (12 linkers; today in `standard-state`
"Temperature dependence of the equilibrium constant", shared with
`vant-hoff-equation`, which stays).  Reach: 16 + 12.

**Engine case.**  Exists for the two ends: `props/gibbs/…` `reactionGibbs`
(`reactionEnthalpy01_haber_kirchhoff`, exit 0), `steady/gibbs/gibbs01_water_gas_shift`
(exit 0), `props/gibbs/landscape02_water_gas_shift` (exit 0).  The first
figure of the C674 design, G against the extent with its minimum, has no
engine source: request E2.  Without E2 the chapter gives Delta_r G0 and K
from `reactionGibbs`, the equilibrium composition from `gibbs01`, the extent
as (n_i - n_i0)/nu_i (one declared division per species, and a test that
every species gives the same extent), and draws no curve.

**Steps** (6): species, stoichiometry and the extent (one number replaces C
amounts); G along the extent and its slope sum nu_i mu_i (links P2); the
equilibrium constant from mu_i = mu_i0 + R T ln a_i (home); Q against K and
the direction of change; several reactions and the element balances
(links `element-potential`, `declared-pathways`); where the subject divides.
Theory Guide: `sec:gibbs-maps` (`:30650`), `ch:gibbs-reactor` (`:30094`);
add `sec:reaction-equilibrium-k`.

### P6 `ionic-solutions` -- "Ionic solutions" (`:227`)

**Founds.**  A solution whose species are ions: one more balance (charge)
and another composition scale.  NEW: `electroneutrality` (4/2),
`ionic-strength` (7/1), `molality` (9/1), `mean-ionic-activity-coefficient`
(5/0), `ph` (8/2).  MOVE: `speciation` (4 linkers; today in `sour-water`,
the LAST and most specialised chapter of the branch).  Reach: 13 + 4, the
smallest of the thermodynamic four.

**Engine case.**  Exists, runs: `props/electrolyte/composition01_nacl` (exit
0; the log states "2 master total(s) + pH SOLVED (H+ joins the unknowns;
electroneutrality sum z_i m_i = 0 closes the system)", charge residual
-6.39e-17, pH 7.133, 5 species, I = 2.0000 mol/kg, a_w = 0.93048) and
`citricAcid01_speciation` (exit 0; a weak acid titrated, first point pH
2.083).  The engine's own sentence is the chapter's first equation.  No
engine change.  One number to watch: I and pH appear in `bjerrum` and in
`electrolyte-models`; each page reads its own case and the entry must not
quote theirs.

**Steps** (6): the species inside; material balances per master total;
electroneutrality as the closing equation (home); the molality scale and the
chemical potential of an ion (links P2); ionic strength and the mean
activity coefficient, stated as a need (the MODELS are `electrolyte-models`:
link, nothing derived); pH as an activity; where the subject divides.
Theory Guide: `ch:speciation` (`:11582`), `ch:electrolytes` (`:8583`).

### P7 `local-balance` -- "Local balances and fluxes" (branch 3; `:259`)

**Founds.**  The balance on a differential volume and the three linear flux
laws; the branch's only chapters today are the three of "Dimensional
analysis and scales", and `dimensionless-groups` states the flux laws
without deriving them (`c721-dimensionless-groups.md` D2: "the future
`local-balance` is the home of the three flux laws").  NEW: `flux` (21/7),
`ficks-law`, `fouriers-law`, `newtons-law-of-viscosity` (1 module each BY
NAME; their coefficients are everywhere: `diffusion-coefficient` 11/1,
`viscosity` 15/1, `thermal-conductivity` 5/0), `boundary-condition` (3/0),
`driving-force` (18/6), `boundary-layer` (5/1).  STAYS: nu, alpha and every
group in `dimensionless-groups`; `mass-transfer-coefficient`,
`two-film-model` in `one-flux-many-units`.  Reach: 36.

**Engine case.**  One solved local balance ships:
`props/reactor/thiele01_sphere_first_order` (exit 0), a diffusion-reaction
balance in a sphere solved by finite differences with its closed form beside
it (`pelletConcentrationField.csv`).  The coefficients come from
`props/transport/transport01_gas_bench` (exit 0) and
`props/steam/steam02_water_transport`.  Missing: the flux as a column of the
pellet field (request E3; the page must not differentiate a profile); nu and
alpha (C740, already asked); any engine local balance of heat or momentum
(NOT asked: the chapter states the three laws as one form, shows the one the
engine solves, and its limit says the other two are not run).

**Steps** (7): the differential volume and what enters by convection and by
molecular transport; the three flux laws as one statement (homes); the
coefficients and their units, linked to the three diffusivities of
`dimensionless-groups`; the local balance of a species in a sphere with
reaction, as the engine solves it; boundary conditions (symmetry, fixed
value, flux); from the gradient at a wall to a transfer coefficient
(`driving-force`; links `one-flux-many-units`, `heat-between-two-streams`);
where the subject divides (the four empty sub-nodes `:277-292`, named as not
written).  Theory Guide: `ch:why-transport` (`:22424`), `ch:thiele`
(`:26559`); add `sec:local-balance`.

### P8 `unit-operation-principle` -- "The principle of a unit operation" (branch 5; `:353`)

**Founds.**  What every operation of the branch does to a feed and what is
asked of it.  NEW: `recovery` (25/7), `purity` (15/2),
`separation-factor` (2/0 by name; `relative-volatility` in `fug` is its
vapour-liquid instance and stays), `equilibrium-stage` (17/9: nine titled
steps, the heaviest D1 reading of this design), `countercurrent-contact`
(16/3), `separating-agent` (0: named in no module).  Reach: 48.

**Engine case.**  Exists, the same feed three ways, all exit 0:
`flash01_benzene_toluene` (one stage), `shortcut01_benzene_toluene`,
`column01_benzene_toluene` (many stages).  Purity is a mole fraction of the
product stream; recovery is the ratio of a component's flow in a product to
its flow in the feed -- one declared division of two engine flows, named in
a limit.  A per-unit recovery KPI would remove the division (request E6,
optional).  The builder verifies before writing that the three cases share
one feed; if not, the chapter's own variants are produced by the override
mechanism the Tool pages use, never by a typed number.

**Steps** (6): feed, products and the two numbers asked of a separation
(homes of `purity`, `recovery`); one stage reaches one of them, not both
(the flash run); the separating agent: energy or a second phase; the
equilibrium stage and the departure from it (links
`equilibrium-or-rate-based`, P7 `driving-force`); countercurrent repetition
(links `phase-contact` `operating-line`, `column-system`); rating and
design as the two questions, and the map of the branch (one step).
Theory Guide: `ch:flash` (`:24441`); add `sec:unit-operation-principle`.

### P9 `product-to-investment` -- "From product to investment" (branch 6; `:502`)

**Founds.**  The order of the decisions and the one quantity each fixes.
NEW: `economic-potential` (3/1), `capital-cost` (9/3), `operating-cost`
(5/0), `cash-flow` (7/1), `discount-rate` (5/1), `net-present-value` (4/3),
`break-even` (6/3), `production-capacity` (0 by the strict phrases;
"capacity" alone is in 58 modules with other senses).  Reach: 17, the
smallest.  `front-end-loading` and `plant-cost` are inline TSX (bad news 6):
this chapter is the only possible home of the economic definitions today.

**Engine case.**  Exists: `steady/economics/economics01_esterification_dcf`
(exit 0); `EconomicsPass.cpp` publishes the economic potential / gross
margin (6 occurrences of the two keys).  No engine change.  One-number duty
is heavy here: NPV, capital and operating cost of economics01 may already be
shown by `plant-running-cost`; the builder lists what both pages show and a
test holds them equal.

**Steps** (6): product, capacity and on-stream time; input-output structure
and the economic potential (a process that loses money on raw materials is
decided here); the hierarchy of decisions (route, recycle structure,
separation, energy integration: each a link); what is bought once and what
is paid every year; money in time: discounting, cash flow, NPV, break-even;
where the subject divides.  Theory Guide: `ch:economics` (`:47827`).

### P10 `tank-response` -- "Response of a tank" (branch 7; `:576`)

**Founds.**  The balance of P1 with its accumulation term kept.  NEW:
`step-response` (1/0), `first-order-system` (1/1 by the strict phrases;
"first-order" alone is in 23 modules, mostly kinetics), `process-gain`
(3/1), `dead-time` (3/2), `disturbance` (11/1), `manipulated-variable`
(4/0), `controlled-variable` (1/0), `setpoint` (1/0), `self-regulation`
(self-regulating against integrating).  MOVE (architect's call):
`time-constant` (5 linkers) from `bode`.  Reach: about 20 (the measured 38
is inflated by the word "integrates").

**Engine case.**  Three shipped cases run: `ctrl21_tank_level_control` (exit
0; the integrating level and its PI), `unsteady05_tank_valve_drain` (exit 0;
the self-regulating twin), `ctrl17_step_reaction_curve` (exit 0;
`reactionCurve` identifies gain, time constant and dead time engine-side,
`src/propertyOps/ReactionCurve.H`).  "The tank of the balances" needs P1's
tank with its holdup.  Measured: a `dynamicTank` on water + ethanol with a
`Signal` step on `componentMolarFlow.ethanol` runs (exit 0; trajectory
columns `tank.n_water, tank.n_ethanol, tank.T, tank.level, tank.F_in,
tank.F_out`).  A two-inlet dynamic tank does not: `mixer` is not a dynamic
type ("unknown type 'mixer'.  Registered: dynamicCSTR dynamicTank
quasiSteady williamsOttoPlant"), and a `Signal` on a `quasiSteady` mixer is
refused ("unit 'mix' has no MV 'F_in'").  So the twin
`tutorials/ctrl/ctrl24_tank_two_feeds_step` has ONE inlet carrying the sum
of P1's two feeds and steps the component flows of feed B; the chapter says
so.  Request E4 (optional) removes the detour.

**Steps** (7): the same tank, accumulation kept; a step in one feed and the
composition's response; time constant = holdup / throughput read on the
engine's trajectory (home if moved, else a link to `bode`); gain and dead
time (the engine's identification); a level that does not come back
(integrating) against one that does (the valve); the measurement and the
manipulated variable: what a loop adds (links `loop-placement`, `bode`,
`control-valve`); where the subject divides.  Theory Guide:
`sec:dynamic-views` (`:54591`); add `sec:tank-response`.

### P11 `equations-to-result` -- "From equations to a result" (branch 9; `:673`)

**Founds.**  What a numerical answer is: a point where a residual is small,
reached by iterations, to a tolerance, and checked.  NEW: `residual`
(53/5), `convergence-criterion` (tolerance, 26/4), `fixed-point-iteration`
(successive / direct substitution, 16/6), `initial-estimate` (3/0),
`order-of-convergence` (1/0), `measurement-uncertainty` (28/4).  MOVE
(architect's call): `newton-method` (26 linkers) from `relaxation`.  STAYS:
`jacobian` in `linear-algebra-without-pain`, `tear-stream`,
`lagrange-multiplier`, `kkt-conditions`.  Reach: 81 modules, the largest.

**Engine case.**  Exists and is exact for the purpose:
`steady/flash/bubbleT01_ethanol_water` (exit 0) prints Newton on ONE
unknown, `log.choupoSolve:133-140`, columns `it, T [K], f(T), df/dT, dT`:
f = 5.52e-1, 7.47e-2, 2.12e-3, 1.85e-6, 1.42e-12 in four steps -- the
residual, the derivative, the step and quadratic convergence in one table.
`steady/flowsheets/process03_recycle` (exit 0) gives the same on a vector
(table `it |r|2 alpha` at `log.choupoSolve:151`, "Recycle converged in 2
Newton iteration(s) (|r|2 = 6.734e-07)") and, with `recycleSolver
Wegstein;`, the fixed point.  The tables are in the LOG; no file under
`reports/` carries them (`reports/` holds `balances`, `laws`).  The builder
reads how the `run-log` chapter exposes unit traces; if the page would have
to parse free text, request E5.

**Steps** (7): an equation as a residual, F(x) = 0; one unknown solved by
iteration on the engine's own table; fixed point and Newton: order of
convergence read in the two tables; the tolerance and what "converged" does
and does not say (links `balance-closure` of P1: the check that does not
depend on the solver); the initial estimate and failure; a measurement and
its uncertainty: a result is judged against it (links `least-squares`,
`data-reconciliation`); where the subject divides.  Theory Guide:
`sec:flash-equilibrium-residual` (`:24796`), `ch:newton-tears` (`:19029`),
`sec:conv-recycle` (`:29944`); add `sec:equations-to-result`.

### Summary

| # | chapter | new homes | moves in | reach (new + moved) | case | engine request |
|---|---|---|---|---|---|---|
| P1 | process-formulation | 7 | 1 | 76 + 8 | TO WRITE (mixer; scratch runs) | none |
| P11 | equations-to-result | 6 | 1* | 81 + 26* | exists | E5 optional |
| P3 | pure-fluid-states | 9 | 1 | 45 + 29 | exists | none |
| P8 | unit-operation-principle | 6 | 0 | 48 | exists | E6 optional |
| P2 | gibbs-chemical-potential | 5 | 1 | 34 + 19 | partly | E1 for mu_i |
| P4 | phases-in-contact | 4 | 3 | 29 + 36 | exists | E1 for f_i |
| P7 | local-balance | 9 | 0 | 36 | partly | E3, C740 |
| P10 | tank-response | 9 | 1* | ~20 + 5* | TO WRITE (twin; scratch runs) | E4 optional |
| P5 | reaction-equilibrium | 5 | 1 | 16 + 12 | exists | E2 for the curve |
| P9 | product-to-investment | 8 | 0 | 17 | exists | none |
| P6 | ionic-solutions | 5 | 1 | 13 + 4 | exists | none |

(* architect's call.)  P2 `gibbs-chemical-potential` is not titled "Entry"
in the tree but is the foundation of three entries, which is why it is
built before them.  The numbering P1-P11 follows the tree; there is no P12.  73 new homes; the tree goes from 62 to about 135 concepts.

## 3. Order of construction

### 3.1 Dependencies

* P2 before P4, P5, P6 (each writes mu_i in its second step).
* P1 before P10 (the same tank) and before P11's step 4 (`balance-closure`).
* P4 before P8 (the stage is two phases in contact); not strict: P8 can link
  `phase-contact` meanwhile.
* P7 after C721 G1-G3 (landed, 33435daa52); its numbers wait C740.
* Every move slice after the C720 slice of its branch (bad news 8).

### 3.2 The order

| wave | chapters | why |
|---|---|---|
| 1 | P1, P11, P2 | the two largest reaches and the root of the thermodynamic three; no engine dependency for the text; P1 opens an empty branch |
| 2 | P3, P4, P7 | P3 carries the most linked concept; P4 needs P2 and fixes the wrong link; P7 has a home waiting for it since C721 |
| 3 | P8, P5, P10 | P8 after P4; P5 after P2; P10 after P1 |
| 4 | P6, P9 | smallest reach; no dependency outstanding |

### 3.3 What may run in parallel

A chapter slice OWNS: its `<id>Lesson.ts`, `<Id>Tool.tsx`, `<id>Facts.ts`,
its test file and fixture, its case directory.  It APPENDS one entry to
`registry.ts`, replaces its own `toWrite` line in `curriculumTree.ts`, adds
one line to `MethodsWorkspace.tsx`, its references to
`lessonReferences.json`, one `\subsection` to each guide.  Within a wave the
chapters are in different branches of the tree file and different chapters
of the guides, so the text merges by union.  What never merges:
`generated/*.json`, `docs/ai/edutools*.md` and the two PDFs -- they are
REGENERATED at each integration, never resolved by hand.  Rule: at most
three chapter slices at once (one wave), integrated one at a time, each
integration regenerating the derived files; the B slices (marks in OTHER
chapters) of one wave run in series, because two of them may edit the same
neighbour module.

## 4. Homes that move, and what stays

A mark is `{@concept-id|shown text}` and resolves by id, so a move changes
no linking chapter.  What a move does change, with the rule that catches it
(`gui/tests/conceptLinks.test.ts`): L1 one home (`:114`), L4/L6 the old
home's chapter now mentions the concept and must link it at or before the
first mention, the debt file exact in both directions (`:206`), L5 no mark
of a step's own concept inside it and one mark per step (`:192`), L8 the
first sentence of the new home names the concept, since the card quotes it
(`:252`), D1 no section outside the home's tool titled after the concept
(`:395`), D2 a home's equation printed again is marked (`:402`).  L2, L3, L7
are not touched by a move.

| move | from (step) | to | linkers | L1 | L4 | L5 | L8 | D1 | decision |
|---|---|---|---|---|---|---|---|---|---|
| M1 `degrees-of-freedom` | `column-system` "Degrees of freedom and the specifications" | P1 step 5 | 8 | remove the old `defines` in the same commit | old step gains the mark | the new step must not mark itself | new first sentence | old title names the concept: keep the title, one row "local form" in `conceptDuplicateDebt.tsv` (a retitle would need a `CHAPTER_ALIASES` row and breaks nothing else) | MOVE |
| M2 `fugacity` | `mixture-equilibrium` "Two ways to write the fugacity of the liquid" | P2 step 6 | 19 | as M1 | old step gains the mark; it also homes `poynting-factor`, which stays | check the old step's other marks | new sentence | title names it: row "local form" | MOVE |
| M3 `vapour-pressure` | `property-origins` "Correlated values: vapour pressure and the acentric factor" | P3 step 2 | 29 | as M1 | old step gains the mark; `antoine-equation` stays there | -- | new sentence | title names it: row "local form" (it is the correlation, not the concept) | MOVE |
| M4 `bubble-point`, `dew-point`, `k-value` | `flash-operating-line` "Bubble point and dew point", "K-values" | P4 steps 5, 6 | 17, 5, 14 | as M1 | the flash chapter has 10 marks already; three more first mentions | highest L5 risk: three concepts, two steps | three sentences | two titles: fold candidates for C720 (the flash chapter keeps the CALCULATION, the entry the definition) | MOVE |
| M5 `equilibrium-constant` | `standard-state` "Temperature dependence of the equilibrium constant" | P5 step 3 | 12 | the step keeps `vant-hoff-equation` | old step gains the mark | -- | new sentence | title names it: row "local form" | MOVE |
| M6 `speciation` | `sour-water` "Speciation equations and electroneutrality" | P6 step 3 | 4 | as M1 | old step links both `speciation` and the new `electroneutrality` | -- | new sentence | title names both: row "local form" | MOVE |
| M7 `time-constant` | `bode` "The first-order lag of a stirred tank" | P10 step 3 | 5 | as M1 | bode gains the mark | -- | new sentence | none (title does not name it) | ARCHITECT: decided for `bode` on 2026-12-15 "because it is derived there from the engine's balance"; P10 derives it from the same balance one chapter earlier.  Default: NOT moved; P10 links |
| M8 `newton-method` | `relaxation` "Newton's method and the line search" | P11 step 3 | 26 | as M1 | relaxation gains the mark | -- | new sentence | title names it: row "local form" (the line search stays) | ARCHITECT: C720 says "Newton untouched".  Default: NOT moved; P11 links and explains order of convergence only |

**Stays, with the reason.**  `raoult-law`, `activity-coefficient`,
`azeotrope`, `poynting-factor` (`mixture-equilibrium` is itself an entry of
the same branch); `equation-of-state` (`two-roots` is the first chapter of
its node); `vant-hoff-equation`, `antoine-equation` (each is the content of
its section); `jacobian` (linear algebra is its foundation);
`operating-line` (decided 2026-12-15 for `phase-contact`);
`relative-volatility`, `henry-law`, `mass-transfer-coefficient`,
`two-film-model`; every dimensionless group and nu, alpha
(`dimensionless-groups`, C721 D2).

**New link, no move.**  The mark "degrees of freedom" in
`thermodynamic-system` "State and its variables" is retargeted to
`phase-rule` when P4 lands (bad news 4).

## 5. Slices

One general each, Sonnet, about 60 tool calls, own worktree.  Every slice
runs `bin/integrate --plan` first; validation by reach: `bin/runTests --gui`
for a chapter, plus `--scope <case>` and its closures for a new case.

**Acceptance common to every A slice** (the chapter live):

1. E-1 to E-8 of section 1.
2. The tool id replaces the `toWrite` line; the tree tests
   (`gui/tests/curriculumTree.test.ts`, `methodFamilies.test.ts`) pass; the
   node gains `entry: "<id>"`.
3. `<id>Facts.ts` reads the run; a fixture of the run under
   `gui/tests/fixtures/`; no result number typed in the lesson module
   (`check_lesson_typed_numbers`); every engine claim cites `file:line`
   (`check_lesson_prose_citations`).
4. Every `defines` passes L1, L3, L8; the chapter marks every declared
   concept it uses at its first mention (L4) and none of its own in its own
   step (L5).
5. A `<id>OneNumber.test.ts` for each number shown twice, in this page or in
   another page that reads the same case; the slice report LISTS what the
   reader sees twice.
6. References verified (`check_lesson_references`); problems open, with
   separate worked solutions; a `lead` of ten minutes as in C535.
7. §3: Theory Guide `\label` named in section 2 and `theory:` opening it;
   EduTools Guide `sec:edu-<id>`; catalogue rows of the cases gain "read
   by"; `docs/ai` regenerated; capability index; both PDFs rebuilt.
8. BRAIN row "EduTools and GUI" and WHAT CHANGED LAST in the same commit,
   with WEAK stating: no screen seen, and the engine request outstanding.

**Acceptance common to every B slice** (the links the chapter creates):
marks added in the chapters of the branch at the first mention of each new
concept; `conceptLinkDebt.tsv` exact (rows of another sense added with the
reason, no "debt" row added); `generated/conceptLinks.json` regenerated by
`bin/curate/concept_links.mjs`; the link count before and after in the
report; no sentence of a neighbour rewritten beyond the mark (a fold is
C720's).

| slice | content | owns | engine |
|---|---|---|---|
| C0 | the two cases: `steady/flowsheets/tank01_two_feeds` and `ctrl/ctrl24_tank_two_feeds_step`; README, `postDict` view, golden recorded, mass / element / energy closures gated, second-law row; Tutorials Guide and catalogue rows; `choupo-record` skill before authoring | the two case directories | none (measured: both forms run) |
| P1-A, P1-B | chapter; marks in the linkers named in P1 | as 3.3 | none |
| P11-A, P11-B | chapter; marks (81 candidate modules: B is split in two by branch if the plan exceeds 60 calls) | as 3.3 | E5 if the log cannot be read as data |
| P2-A, P2-B | chapter on binary04 + propertyPoint; marks | as 3.3 | E1 for the mu_i number (text ships without) |
| P3-A, P3-B | chapter; marks | as 3.3 | none |
| P4-A, P4-B | chapter; marks; retarget of the `thermodynamic-system` mark | as 3.3 | E1 for f_i |
| P7-A, P7-B | chapter; marks; `dimensionless-groups` step 1 links the flux laws instead of stating them | as 3.3 | E3; C740 |
| P8-A, P8-B | chapter; marks (nine titled "equilibrium stage" steps read one by one for D1) | as 3.3 | E6 optional |
| P5-A, P5-B | chapter; marks | as 3.3 | E2 for the curve |
| P10-A, P10-B | chapter; marks | as 3.3 | E4 optional |
| P6-A, P6-B | chapter; marks | as 3.3 | none |
| P9-A, P9-B | chapter; marks | as 3.3 | none |
| M1 ... M6 | one move each (M4 is three concepts, one slice), after the destination's A slice and after the C720 slice of the branch; acceptance: the row of section 4, the linker count unchanged before and after, the card of the concept quoting the new sentence | the two lesson modules of the move, the two tsv files | none |
| X1 | homes on the six entries that declare none (bad news 5): measured list first, then `defines` only, no prose rewritten | six lesson modules | none |

Thirty building slices: twenty-two for the eleven chapters (A and B), six
moves, C0 and X1.
A designer + reviewer pass is NOT needed per chapter: section 2 is the
brief; the independent review of THIS document is the one review.

## 6. Requests to Main (engine lane; none is built by this design)

| id | what | evidence | blocks |
|---|---|---|---|
| E1 | `propertyPoint` (and the flash report) publish, per phase and component, the fugacity f_i, ln phi_i or gamma_i as used, and the chemical potential mu_i on the package's own Gibbs surface; one door, the same value the K-value is built from | `PropertyPoint.cpp` `diag_` keys (no g, mu, f); "fugacity" absent from `flash01`'s log; `ThermoPackage.H:52-58` already holds the effective fugacity per phase | the numbers of P2 step 2 and P4 step 2 |
| E2 | G(xi) at fixed T and P for ONE declared reaction, from xi_min to xi_max, with the minimum the Gibbs reactor finds on the same surface (a mode of `reactionGibbs` or of `gibbsMap`) | no operation in `PropertyOperation.cpp` produces it; `ReactionGibbs.H:33-40` | the first figure of P5 |
| E3 | `thielePellet` writes the local flux beside `c_over_cs` in `pelletConcentrationField.csv` (the solver has the gradient) | the csv header, measured | flux numbers of P7 steps 4-6 |
| E4 | a `Signal` may drive a domain inlet stream of a `quasiSteady` unit (or `mixer` becomes a dynamic pass-through) | the two refusals quoted in P10 | nothing: the one-inlet twin runs |
| E5 | the iteration history of a scalar Newton solve and of the tear solve published as a table under `reports/` | `bubbleT01` `log.choupoSolve:133-140`; `reports/` has no such file | nothing if `run-log`'s reader exposes the trace; else the tables of P11 |
| E6 | recovery and purity of a named key as a unit KPI on flash and columns | `src/postProcessing` has no such KPI ("purity" appears in `ColumnDiagnosis`, `PSA`, `TSATwinBed` only) | nothing: one declared division |
| C740 | nu, alpha, Pr, Sc from `propertyPoint` | already in BACKLOG | numbers of P7 step 3 |

Priority for Main: E1 (two chapters, the root of the thermodynamic branch),
E2, E3.  E4-E6 are conveniences.

## 7. Risks

| risk | consequence | mitigation |
|---|---|---|
| a chapter becomes an index of its branch | the principle fails silently; no test catches prose | E-2 and E-6 in the acceptance; the "where the subject divides" step is ONE step; the reviewer reads the step list against section 2 |
| L4 flood: a generic NEW term (flux, residual, recovery, viscosity, steady state) is mentioned in 20-50 modules | the B slice cannot finish in 60 calls, or the debt file fills with "debt" rows | `terms` narrow and `not` contexts measured with `concept_links.mjs` BEFORE the `defines` is written; a concept whose terms cannot be separated from other senses is NOT declared (candidates: `activity`, `basis-of-calculation`, `production-capacity`, `first-order-system`); B slices split by branch |
| D1 flood: a concept titled in many modules (`equilibrium-stage` 9, `gibbs-energy` 8, `recovery` 7, `flux` 7, `lever-rule` 6, `driving-force` 6, `fixed-point-iteration` 6) | each title is read one by one, as C720 did (16 of 59 were real repeats) | the reading is part of the B slice; local forms go to `conceptDuplicateDebt.tsv` with the reason; real repeats are handed to C720 as new rows, not folded here |
| a move breaks a card | the card quotes a sentence that does not name the concept (L8) | the move's acceptance shows the card text |
| two pages show one number from two runs | "one quantity, one value" broken across chapters (P3 / rankine-cycle; P9 / plant-running-cost; P6 / bjerrum) | acceptance 5: the list of what is seen twice, and the test |
| page arithmetic drifts into physics | x_i Psat_i, a numerical derivative of a profile, a ratio that is a model | section 2 names the forbidden operation per chapter (P4, P7); `check_lesson_typed_numbers` and the reviewer |
| the entry ships without its engine number and never gets it | a chapter that says "drawn, not printed" for a year | each WEAK line names the request id; the request rows are in BACKLOG with the chapter as their reason |
| collisions on shared files | lost registry entries, stale generated files | 3.3: union merges for text, regeneration for derived files, one integration at a time |
| C720 and C722 edit the same modules | conflicting edits of the same paragraph | moves after C720's slice of the branch; new chapters use the notation of their branch's majority and are added to `measure_notation.mjs`'s next run |
| new cases and the browser | a chapter whose case is not in the bundle the browser runs | C0 lands and the WASM GUI bundle is rebuilt (`make wasm-gui`, one at a time) before P1-A and P10-A are called done |
| no screen seen | layout, figure and card defects unseen | each A slice sends headless screenshots; Vítor reads the first chapter of wave 1 before wave 2 starts |

## 8. What stays out

* The empty sub-nodes (`balance-equations`, `accumulation`,
  `recycle-purge-bypass`, `momentum-transport`, `heat-transfer`,
  `mass-transfer`, `simultaneous-transport`, `identification`,
  `instrumentation`, `scenarios-layers`): their chapters are not designed
  here; each entry NAMES them as not written.
* Homes inside the sixteen inline-TSX tools (entropy, exergy, estimate
  classes): they need those tools converted to lesson modules first.
* Any fold of a repeated explanation (C720) and any notation change (C722).
* Homes outside the foundations: Debye-Hückel, osmotic coefficient,
  solubility product, Rachford-Rice, compressibility factor, conversion /
  selectivity / yield (the last three belong to `reactor-balances`, slice
  X1).
* Engine local balances of heat and momentum; a dynamic mixer; reheat or
  any new physics.
* Entries of branches that already have one (4 Reaction engineering, 8
  Process safety) are not rewritten against the principle; X1 only gives
  them homes.

## 9. Decisions asked of the architect

1. M7 (`time-constant` to `tank-response`) and M8 (`newton-method` to
   `equations-to-result`): both reverse a decision of 2026-12-15.  The
   design's default is NOT to move; the argument for moving is the principle
   itself (the derivation from the tank balance and the method on one
   unknown are the foundations; `bode` and `relaxation` are their uses).
2. `phase-rule` is homed in P4 (counted from the equalities), not in P2 as
   the pointer of `c721-dimensionless-groups.md` D3 suggested.
3. `degrees-of-freedom` leaves `column-system` (M1), which the brief left
   open: the entry of branch 1 is titled after it.
4. The request E1 is asked of Main with the two chapters as its reason.

## 10. The measurement, reproducible

* Concepts and their homes by branch: `generated/conceptLinks.json`
  (`concepts[].tool`, `.title`, `.linkedFrom`) joined to the first labelled
  occurrence of each tool under a top-level `id:` of
  `curriculumTree.ts:95-745`.  Chapters per branch by that join: thermo 34,
  unit-operations 47, design-economics 17, computation-data 14, reactors 9,
  control 6, safety 5, transport 3, balances 0.
* Mentions: for each candidate concept one case-insensitive regular
  expression (the phrases quoted in section 2) over
  `gui/src/ui/methods/*Lesson.ts`; "n" = modules matching, "t" = modules
  matching inside a `title: "..."`.  Noise seen and named: "integrates"
  (self-regulation), "IRR" inside other words, "gain", "quality", "basis",
  "capacity", "activity".  A builder re-measures with
  `bin/curate/concept_links.mjs`, whose `terms` / `not` are the real test.
* Runs (primary binaries, scratch copies, 2026-12-15, all exit 0, each
  under 4 s): neutralisation01_hcl_naoh_heat, flash01_benzene_toluene,
  bubbleT01_ethanol_water, gibbs01_water_gas_shift, steam04_rankine_dome,
  flashSpec01_wet_steam_expansion, phase01_water_full,
  binary04_tangent_plane_water_nbutanol, bjerrum01_carbonate_pH,
  composition01_nacl, citricAcid01_speciation, thiele01_sphere_first_order,
  reactiveFilm01_testB, transport01_gas_bench,
  reactionEnthalpy01_haber_kirchhoff, landscape02_water_gas_shift,
  standardState01_hydrogen_enthalpy_TP, economics01_esterification_dcf,
  ctrl21_tank_level_control, ctrl17_step_reaction_curve,
  unsteady05_tank_valve_drain, process03_recycle, process01_reactor_flash,
  column01_benzene_toluene, shortcut01_benzene_toluene.
* Scratch cases (not in the tree): `tank01` = `process03_recycle`'s
  `constant/` and `controlDict`, two feed files, `0/outlet`, and a
  `flowsheetDict` of one `mixer` (exit 0); `tank03` =
  `ctrl21_tank_level_control` with `components ( water ethanol )`, feed
  0.18 + 0.02 kmol/s and the `Signal` on `componentMolarFlow.ethanol` (exit
  0); `tank02` = the same with a `mixer` upstream (exit 2, the two refusals
  quoted in P10).
* NOT measured: whether the three benzene-toluene cases share one feed;
  whether `plant-running-cost` already shows economics01's numbers; how the
  GUI exposes iteration traces; the D1 reading of each titled step.  Each is
  the first act of its slice.
