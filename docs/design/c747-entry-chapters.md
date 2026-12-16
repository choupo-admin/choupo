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

Revised 2026-12-15 after the independent review (Opus): section 11 lists
each finding with the architect's answer, and sections 0, 2 to 6, 9 and 10
carry the answers.  Where an older sentence and section 11 disagree,
section 11 is right and the sentence is a defect.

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
2. **The first equation of the thermodynamic chapters HAS an engine number
   for a pure fluid and for a reacting gas; it has none for a component of a
   mixture in a flash** (corrected in review, C1).  Measured 2026-12-15:
   * `referenceEoS` publishes `g` and `phi` of a (T, p) state
     (`src/propertyOps/ReferenceEoSOp.cpp:128-130`, written at `:268`).  Two
     states on declared branches at 450 K and the saturation pressure
     932 203.563628 Pa (scratch copy of `refEoS01_iapws95_verification` with
     two operations added, exit 0) give g = -1.997347160859e5 J/kg in BOTH
     phases and phi = 0.939388980131 (liquid), 0.939388980130 (vapour).  The
     shipped saturation operation `sat450` publishes psat, rho, h, s per
     phase and hLV (`:180-184`), NOT g or phi: on it g = h - T s is one
     declared subtraction (-199 734.7161 J/kg on both sides).
   * the Gibbs reactor publishes the element potentials `lambda_<element>`
     (`src/unitOperations/reactor/GibbsReactor.cpp:814`;
     `gibbs01_water_gas_shift`: lambda_C 5549.06, lambda_H -60 095.32,
     lambda_O -294 758.91 J/mol), so mu_i = sum_j a_ij lambda_j is declared
     arithmetic on engine numbers.
   * `molecularActivity` publishes `gamma_<component>`
     (`src/propertyOps/MolecularActivity.cpp:64`).

   What is still missing: f_i and ln phi_i of each component of a MIXTURE,
   per phase, in the flash report and in `propertyPoint` (C748, narrowed to
   this; the `diag_[...]` keys of `src/propertyOps/PropertyPoint.cpp` hold no
   f and no mu, and the log of `flash01_benzene_toluene` contains the word
   "fugacity" zero times); G against the extent of a reaction (C749;
   `src/propertyOps/ReactionGibbs.H:33-40`: standard quantities only); the
   flux INSIDE the pellet (C750: `pelletConcentrationField.csv` has no flux
   column).  The flux at the pellet surface IS published (`eta_flux`,
   `src/propertyOps/ThielePellet.cpp:691`; thiele01: 0.66573 against eta
   0.66574), and a thermal pellet publishes `prater_beta` (`:699`, case
   `thiele02_prater_temperature`), so the local heat balance of the pellet
   has a witness in its integral form; a local balance of momentum has
   none.  Each missing number is a request to Main (section 6); each chapter
   ships without it and says what is missing.
3. **Fundamental concepts sit in specialised chapters.**  Ten of the 62
   declared concepts are foundations whose home is a later, narrower chapter:
   vapour pressure in `property-origins` (29 chapters link it), Newton's
   method in `relaxation` (26), fugacity in the liquid-models chapter (18),
   bubble point (17), K-value (14) and dew point (5) in the flash chapter of
   Distillation, equilibrium constant in `standard-state` under a title about
   its temperature dependence (12), degrees of freedom in `column-system`
   (7), time constant in `bode` (5), speciation in `sour-water` (4).  Eight
   moves follow (section 4), ALL decided MOVE by the architect on 2026-12-15
   (BACKLOG C747), M7 and M8 included.
4. **A wrong link existed; it was removed (a558abb9e6) and its trace is a
   pinned row.**  `thermodynamic-system`, step "State and its variables",
   uses "degrees of freedom" in the phase rule's sense
   (`thermodynamicSystemLesson.ts:136, :141`); the mark that opened the COLUMN
   chapter is gone and row 34 of `gui/tests/conceptLinkDebt.tsv` pins the
   mention as `other-sense`.  The same sense is still MARKED
   `degrees-of-freedom` in `mixtureEquilibriumLesson.ts:90` and
   `residueCurvesLesson.ts:292`.  `flashOperatingLineLesson.ts:60` was read
   and is NOT that sense: "one degree of freedom left once the feed is
   given: the temperature or the vapour fraction" counts specifications (a
   vapour fraction is not an intensive variable of the phase rule); it
   stays.  The phase rule has no home (3 modules mention it, none is titled
   after it); P4 gives it one (section 2, P4).
5. **Six existing entry chapters are the home of nothing**:
   `thermodynamic-system`, `reactor-balances`, `adsorption-operation`,
   `drying-balance`, `membrane-separation`, `process-safety` each declare 0
   concepts (`generated/conceptLinks.json`, `chapters[].homes`).  The
   principle of this design applies to them too; that is one more slice (X1,
   section 5), not part of the eleven.
6. **Two tools cannot be a home; two others were wrongly listed here**
   (corrected in review, C2).  `what-is-entropy` and `what-is-exergy` exist
   as `WhatIsEntropyTool.tsx` / `WhatIsExergyTool.tsx` only (no lesson
   module): entropy and exergy have no possible home until they become
   lesson modules.  `plant-cost` and `front-end-loading` ARE lesson modules
   (`plantCostLesson.ts:52` `PLANT_COST_STEPS`, `frontEndLoadingLesson.ts`);
   they are absent from `generated/conceptLinks.json` because
   `bin/curate/concept_links.mjs:142` skips a chapter that has neither a home
   nor a mark.  Absence from the JSON does not prove absence of a module.
   The count of sixteen inline tools (C719 D1 (c)) was not re-measured.  The
   economic definitions have their homes in the two cost chapters (P9 and
   slice X2).
7. **Every chapter slice touches the same eleven shared files**
   (`registry.ts`, `curriculumTree.ts`, `MethodsWorkspace.tsx`,
   `lessonReferences.json`, three shared tests, `docs/theoryGuide.tex`,
   `docs/eduToolsGuide.tex`, `docs/ai/edutools*.md`, `generated/*.json`, two
   PDFs; measured on the files that name `column-system` and on the stat of
   33435daa52), AND files that are held EXACT in both directions:
   `gui/tests/conceptLinkDebt.tsv` (`conceptLinks.test.ts:206-231`),
   `gui/tests/conceptDuplicateDebt.tsv` (`:395-419`), the `CHAPTER_ALIASES`
   of `gui/src/ui/methods/chapters.ts:93` (`chapterOrder.test.ts:124`), the
   per-file pins of `bin/curate/debt_registry.py` (`:1121`), and two pinned
   lines of `gui/tests/curriculumTree.test.ts` (`:86` `towrite.length` 11,
   `:88` `hidden` contains "balances").  Two slices that each add or delete
   a row there cannot both be right once the other lands.  The chapter
   slices therefore run IN SERIES, one lane (section 3.3; review B2).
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
`degrees-of-freedom` (7 linkers; 5 once P4 has retargeted two of them).
Reach: 76 modules, the second largest.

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

**An ideal mixture, said in the text** (review C10).  `tank01` keeps
`activityModel ideal;` (as `ctrl21_tank_level_control/constant/thermoPhysPropDict:18`).
Step 4 and one limit say that water and ethanol release heat on mixing and
that this run does not carry it: H_in = H_out fixes the outlet temperature
with H^E = 0.  NRTL was rejected because it would not change that: the
engine adds H^E only when every pair of the activity model carries
`calorimetricFit true;` (`src/thermo/ResolvedView.cpp:651-654`) and no NRTL,
UNIQUAC or Wilson pair of the standards does (measured: 0 files), so an
NRTL tank would carry the same omission, announced by the same line ("H^E:
omitted, 0 ... the heat of mixing is an announced omission").  The chapter
quotes that line of the engine instead of hiding the hypothesis.

**Steps** (7).  1 Boundary and streams (first figure: the tank, three
arrows).  2 Stream variables and the basis.  3 Balances at steady state:
total, per component, per element; what an inert adds.  4 The energy balance
of the same boundary, by reference to `thermodynamic-system` (link, not
restated).  5 Unknowns, equations, specifications: the count (home of
`degrees-of-freedom` after M1; until M1 the step marks it; ONE sentence
separates this count of specifications from the intensive count of the
phase rule, in words: P4's slice turns the words into the mark of
`phase-rule`); under-, exactly and over-specified, each on the tank;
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
`fugacity` (18 linkers; today "Two ways to write the fugacity of the liquid"
in `mixture-equilibrium`, which is a liquid-model section).  Reach: 34
modules + 18.  It founds mu_i IN GENERAL; it does not derive the common
tangent of a binary again: that is `how-many-phases`
(`howManyPhasesLesson.ts:74` "Gibbs energy of mixing", `:111` "Common tangent
and the lever rule", `:145` the intercepts are the chemical potentials,
`:155` "Equal activities"), and P2 LINKS it (review C3).

**Engine case.**  Three runs, each for what it publishes (review C1):

* **Pure fluid, g and phi per phase.**  New properties case
  `tutorials/props/thermo/refEoS02_water_saturation_phases` (slice C0b): two
  `referenceEoS` states of IAPWS-95 at 450 K and the saturation pressure,
  `branch liquid;` and `branch vapour;`.  Measured on scratch (bad news 2):
  g equal to 13 digits, phi equal to 12.  `refEoS01` itself is not edited
  (its golden stays).  P2, P3 and P4 read this one case through one facts
  module.
* **mu_i of a component in a mixture at equilibrium.**
  `steady/gibbs/gibbs01_water_gas_shift` (exit 0) publishes lambda_C,
  lambda_H, lambda_O; mu_i = sum_j a_ij lambda_j gives CO -289 209.85,
  H2 -120 190.64, CO2 -583 968.77, water -414 949.55 J/mol (declared sums;
  the datum is the engine's element datum and the page says so).  The case
  is read by `approach-to-equilibrium` too: one-number duty.
* **g of mixing against composition.**
  `props/scan/binary04_tangent_plane_water_nbutanol` (exit 0;
  `binaryLle.csv`: `x1, gmix_J_per_mol, role, beta`), read through the SAME
  reader `how-many-phases` uses (`gui/src/ui/methods/phaseTangent.ts`); P2
  shows the curve once, with the link, and writes no second reader.

What is missing is f_i of a component of a mixture in a flash (C748).
Without it the chapter ships with the three runs above and the limit says
that the fugacity of a mixture component is not printed by the flash.

**Steps** (7).  1 From the entropy balance of the trunk to a potential at
fixed T and P (links `thermodynamic-system`; entropy has no home, bad news
6).  2 dG = -S dT + V dP + sum mu_i dn_i: the chemical potential defined;
the four mu_i of gibbs01.  3 Partial molar properties and the sum rule.
4 Gibbs-Duhem: what cannot vary independently.  5 Equilibrium as the minimum
of G (home of `equilibrium-criterion`): water at 450 K, g of the liquid
equal to g of the vapour on the engine's numbers; for a mixture, the common
tangent by LINK to `how-many-phases`.  6 Fugacity and activity: the chemical
potential on a pressure scale and on a composition scale (home of `fugacity`
after M2; until M2 the step marks it); phi of water in both phases and
f = phi p (the definition of phi, one declared product: about 875.7 kPa);
`activity` declared only if the builder's measurement shows its terms
separable from "activity coefficient" (47 modules contain the word).
7 Where the subject divides: phases (P4), reactions (P5), ions (P6).
Theory Guide: `sec:gibbs-phase` (`:5191`) exists; add
`sec:chemical-potential`.

### P3 `pure-fluid-states` -- "States of a pure fluid" (`:153`)

**Founds.**  The P-v-T surface of one substance.  NEW: `saturation`
(31/3), `critical-point` (9/0), `triple-point` (4/0), `latent-heat` (22/1),
`lever-rule` (9/6: six modules have a step whose title contains it; D1
fires only on a title EQUAL to the concept, section 4, so the builder runs
the test first; the binary and ternary levers are each chapter's own form,
the statement of the rule is here), `superheat` (9/1), `subcooling` (11/0),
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

**g and phi on the saturation line** (review C1).
`refEoS02_water_saturation_phases` (P2, slice C0b) gives g and phi of the
liquid and of the vapour at 450 K: the saturation line is where they are
equal, shown on engine numbers and linked to P2's `equilibrium-criterion`.
The values are P2's and P4's too: one facts module, one test.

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

**Founds.**  What follows from two phases sharing T, P and each
component's chemical potential, for every pair of phases and every model.
NEW: `phase-rule` (3/0), `partial-pressure` (20/0: twenty modules, no
home), `tie-line` (5/2).  MOVE: `bubble-point` (17), `dew-point` (5),
`k-value` (14) from `flash-operating-line`.  LINKED, not founded (review
C3): the criterion of equilibrium between a liquid and its vapour is step 1
of `mixture-equilibrium`, "The system and the criterion of equilibrium"
(`mixtureEquilibriumLesson.ts:60-91`); the P4 slice declares
`phase-equilibrium-condition` ON that step (a `defines` line and, if L8
asks, one sentence naming it) and P4 links it.  P4 does not redraw "The map
of the family and what lies outside it" (`mixtureEquilibriumLesson.ts:240`):
its last step links it.  STAYS:
`raoult-law`, `activity-coefficient`, `azeotrope`, `poynting-factor` in
`mixture-equilibrium`; `henry-law` in `one-flux-many-units` (C720: no move).
Reach: 29 + 36.

**Engine case.**  `steady/flash/flash01_benzene_toluene` (exit 0, V/F
0.303984, the log prints K = 1.6514 for benzene from Psat = 1.6514 bar),
`steady/flash/bubbleT01_ethanol_water` (the first bubble: exit 0, T_bubble
354.9137 K, y_ethanol 0.587069), and for the first equation the pure-fluid
form: `refEoS02_water_saturation_phases` (P2), where f = phi p is equal in
both phases on engine numbers.  For a mixture the two sides of
f_i^alpha = f_i^beta have no engine number until C748: the chapter shows
T, P, x, y and K of the run and states the equality in symbols; it must NOT
multiply x_i by Psat_i in the page (that is Raoult's law, physics).

**Shared cases, one value** (review C3).  flash01 is read by
`case-assembly` and `flash-operating-line`; bubbleT01 by `run-log` and by
P11; binary04 by `how-many-phases` and P2; refEoS02 by P2 and P3.  The slice
report lists every number P4 shows that one of those pages shows (V/F, the
two K, T_bubble, y) and a `phasesInContactOneNumber.test.ts` holds each to
the same field of the same fixture.

**The phase-rule marks** (review C6).  P4 is the home of `phase-rule` and
retargets to it the two marks of `degrees-of-freedom` in the phase rule's
sense: `mixtureEquilibriumLesson.ts:90` and `residueCurvesLesson.ts:292`;
`flashOperatingLineLesson.ts:60` stays (bad news 4).  `thermodynamic-system`
gains the mark `{@phase-rule|...}` at `thermodynamicSystemLesson.ts:136` or
`:141`.  Measured consequence, different from the decision as worded: a
stripped mark leaves its shown text (`lessonTex.ts:167-169`), so the words
"degrees of freedom" still match L4 for `degrees-of-freedom` in the three
chapters.  Row 34 of `conceptLinkDebt.tsv` therefore STAYS, its reason
rewritten ("the phase rule's count; linked as phase-rule"), and two rows of
the same kind `other-sense` are added for `mixture-equilibrium` and
`residue-curves`; `other-sense` is the permanent kind, not debt.  The row
could be deleted only by rewording the three sentences so that the term is
absent, which this slice does not do.

**Steps** (6): two phases in one closed vessel; the equalities of T, P and
mu_i, stated by link (P2 `chemical-potential`, `fugacity`;
`mixture-equilibrium` step 1) with the water numbers; the phase rule counted
from them (home), with one sentence that separates it from the count of
specifications of P1; partial pressure and the K-value; the first bubble and
the last drop of a binary on the engine's run, and the tie-line (homes of
`bubble-point`, `dew-point`, `k-value` after M4; until M4 the steps mark
them); where the subject divides (link to "The map of the family").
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

**mu_i at the engine's minimum** (review C1).  `gibbs01_water_gas_shift`
publishes lambda_C, lambda_H, lambda_O (`GibbsReactor.cpp:814`); the four
mu_i of P2 step 2 are the same numbers, and sum nu_i mu_i over CO + water =
CO2 + H2 is zero by the element balance of the reaction: the page shows the
four terms and their sum.  C749 is needed for the CURVE only.  gibbs01 is
read by `approach-to-equilibrium`: one-number duty.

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

**Engine case.**  A DILUTE case, where the engine's default activity model
is inside its stated range (review C9).  New properties case
`tutorials/props/electrolyte/composition02_nacl_dilute` (slice C0b): NaCl
0.05 mol/kg, pH solved.  Measured on scratch (`composition01_nacl` with the
molality edited, exit 0): "2 master total(s) + pH SOLVED (H+ joins the
unknowns; electroneutrality sum z_i m_i = 0 closes the system)", charge
residual -4.68e-15, pH 7.003, 5 species, I = 5.0000e-02 mol/kg, a_w =
0.99820, and "Nothing was raised on the advisory log".  The engine's own
sentence is the chapter's first equation.  `composition01_nacl` is NOT used:
at I = 2.00 mol/kg its log says "Davies activity ... beyond its ~0.5 mol/kg
trust range; speciation and SI are INDICATIVE".  Pitzer on the 2 mol/kg
case was rejected: the foundations chapter would then show a model it does
not present, and its gamma would have to be held to the one-number test of
`electrolyte-models`.  `citricAcid01_speciation` (exit 0; a weak acid
titrated, first point pH 2.083) stays for the weak acid; the builder's first
act is to read its I and its advisory log, and it is used only if no
advisory is raised.  One number to watch: I and pH appear in `bjerrum` and
in `electrolyte-models`; each page reads its own case and the entry must not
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
it (`pelletConcentrationField.csv`).  It publishes the flux AT THE SURFACE
as an effectiveness factor (`eta_flux` 0.66573 against `eta` 0.66574 from the
volume integral, `eta_volumeVsFlux` 1.8e-5; `ThielePellet.cpp:691`): the
species balance over the whole pellet, closed on engine numbers.  The
thermal pellet `props/reactor/thiele02_prater_temperature` publishes
`prater_beta` and its ingredients (`:699`): the heat balance of the same
volume in integral form.  The coefficients come from
`props/transport/transport01_gas_bench` (exit 0) and
`props/steam/steam02_water_transport`.  Missing: the flux as a column of the
pellet field, the INTERIOR profile (C750; the page must not differentiate a
profile); nu and alpha (C740); any engine local balance of momentum (NOT
asked: the chapter states the three laws as one form, shows the two the
engine solves, and its limit says momentum is not run).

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
vapour-liquid instance and stays), `equilibrium-stage` (17/9: nine steps with
it in the title; D1 lists only those whose title EQUALS it, section 4), `countercurrent-contact`
(16/3), `separating-agent` (0: named in no module).  Reach: 48.

**Engine case.**  ONE declared feed, three ways (review C8): 50 kmol/h
benzene + 50 kmol/h toluene at 370 K and 101 325 Pa, the shipped feed of
`steady/distillation/column01_benzene_toluene`.  The shipped cases do NOT
share it: `flash01_benzene_toluene` is 40 + 60 kmol/h at 370 K and 1.0 bar
(`0/feed`, `system/flowsheetDict:29`), `shortcut01_benzene_toluene` is
50 + 50 at 365 K.  DECISION: the chapter runs flash01 and shortcut01 with a
declared OVERRIDE of the feed (and of the flash pressure), not two new
cases: flash01 is read at its shipped feed by `case-assembly` and
`flash-operating-line`, shortcut01 by `fug`, and two more cases would add
two goldens for one changed line each.  Measured on scratch copies with the
dictionaries edited (exit 0 both): flash V/F 0.697242, K 1.6298 / 0.6647;
shortcut N_min 10.07, R_min 1.90, R 2.47, 20.8 stages, and its final stream
table prints the feed at vf 0.697, the flash's own number (held by the
one-number test).  The page names the variant where it shows a number and
never shows a shipped flash01 number beside it.  The builder's first act is
one native run of each override through the Tool's own run path; if that
path cannot override `0/feed`, the two variants become cases in a slice of
their own before P8, and this paragraph is corrected.  Purity is a mole
fraction of the product stream; recovery is the ratio of a component's flow
in a product to its flow in the feed -- one declared division of two engine
flows, named in a limit.  A per-unit recovery KPI would remove the division
(request E6, optional).

**Steps** (6): feed, products and the two numbers asked of a separation
(homes of `purity`, `recovery`); one stage reaches one of them, not both
(the flash run); the separating agent: energy or a second phase; the
equilibrium stage and the departure from it (links
`equilibrium-or-rate-based`, P7 `driving-force`); countercurrent repetition
(links `phase-contact` `operating-line`, `column-system`); rating and
design as the two questions, and the map of the branch: ONE step, the
chapter's only map and its "where the subject divides".
Theory Guide: `ch:flash` (`:24441`); add `sec:unit-operation-principle`.

### P9 `product-to-investment` -- "From product to investment" (branch 6; `:502`)

**Founds** (narrowed in review, C2).  The order of the decisions and the
one quantity each fixes.  NEW, three only: `economic-potential` (3/1),
`production-capacity` (0 by the strict phrases; "capacity" alone is in 58
modules with other senses: declared only if its terms separate), and the
hierarchy of decisions (`decision-hierarchy`, declared only if the builder
measures terms for it).  LINKED, homed elsewhere by slice X2 BEFORE P9:
`capital-cost` and `operating-cost` in `plant-cost` (`plantCostLesson.ts:52`,
step 1 "Fixed capital, working capital and the estimate class", `:55`);
`net-present-value` and `cash-flow` in `plant-running-cost` step 4 "Cash
flow, net present value, internal rate of return and payback"
(`plantRunLesson.ts:125`), `break-even` in its step 5 (`:163`);
`discount-rate` proposed with them in step 4.  Reach: small (17 with the
economic terms, most of which now belong to X2).

**Engine case.**  `steady/economics/economics01_esterification_dcf` (exit
0); `EconomicsPass.cpp` publishes the economic potential / gross margin (6
occurrences of the two keys).  No engine change.  Measured: no module under
`gui/src/ui/methods` or `gui/src/case` names `economics01` today, so the
one-number duty is by QUANTITY, not by case: the builder lists what P9,
`plant-cost` and `plant-running-cost` each show and holds any shared one to
one run.

**Steps** (5): product, capacity and on-stream time; input-output structure
and the economic potential (a process that loses money on raw materials is
decided here); the hierarchy of decisions (route, recycle structure,
separation, energy integration): this step IS the chapter's one map and its
"where the subject divides", each line a link; what is bought once and what
is paid every year, by link to the two homes; money in time, by link (NPV,
cash flow, break-even are not re-derived).  Theory Guide: `ch:economics`
(`:47827`).

### P10 `tank-response` -- "Response of a tank" (branch 7; `:576`)

**Founds.**  The balance of P1 with its accumulation term kept.  NEW:
`step-response` (1/0), `first-order-system` (1/1 by the strict phrases;
"first-order" alone is in 23 modules, mostly kinetics), `process-gain`
(3/1), `dead-time` (3/2), `disturbance` (11/1), `manipulated-variable`
(4/0), `controlled-variable` (1/0), `setpoint` (1/0), `self-regulation`
(self-regulating against integrating).  MOVE (decided):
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

**The same tank as P1, by construction** (review C10).  `ctrl24` takes as
its initial state the converged outlet of `tank01` (component flows, T, P),
P1's two feeds summed as its inlet, and a DECLARED volume (geometry in the
case, as `ctrl21`'s D = 2 m tank, `ctrl21_tank_level_control/system/flowsheetDict:12`),
so that the time constant is holdup / throughput of two engine numbers.  A
test holds the state of `ctrl24` at t = 0 equal to the outlet of `tank01`.
The mixture is ideal as in P1, and the chapter says so once, by link.

**Steps** (7): the same tank, accumulation kept; a step in one feed and the
composition's response; time constant = holdup / throughput read on the
engine's trajectory (home of `time-constant` after M7; until M7 the step
marks it); gain and dead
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
(decided): `newton-method` (26 linkers) from `relaxation`.  STAYS:
`jacobian` in `linear-algebra-without-pain` ("Newton step and the Jacobian
system", `linearAlgebraLesson.ts:119`), `tear-stream`, `lagrange-multiplier`,
`kkt-conditions`.  Reach: 81 modules, the largest.

**The home of `newton-method` carries the VECTOR form** (review C5), not
only the scalar one: among its 26 linkers are `element-potential`,
`interior-point`, `quasi-newton`, `linear-algebra-without-pain`,
`tear-streams` and `wegstein`, which use J dx = -F.  The step states both
forms, shows the scalar table (bubbleT01) and the vector table (process03),
and links `jacobian` for the linear system.

**Engine case.**  `steady/flash/bubbleT01_ethanol_water` (exit 0) prints
Newton on ONE unknown under "Bubble-T Newton-Raphson:", columns `it, T [K],
f(T), df/dT, dT`, FIVE rows (it 0 to 4): f = 5.52e-1, 7.47e-2, 2.12e-3,
1.85e-6, 1.42e-12, then "Iterations: 5" and "Final |f|: 1.416e-12".  The
chapter says what the engine prints: five rows, "Iterations: 5"; it does
not write "four steps" (review C4).  `steady/flowsheets/process03_recycle`
(exit 0) gives the same on a vector (table `it |r|2 alpha`, "Recycle
converged in 2 Newton iteration(s) (|r|2 = 6.734e-07)") and, with
`recycleSolver Wegstein;`, the fixed point.  DEFECT FOUND: the description
in `process03_recycle/system/controlDict:15` says "|r|2 3.9e-6" and the run
prints 6.734e-07; the P11 slice corrects the description to the run (and
re-records the golden with that reason if the header line is pinned).

**How the page reads the tables** (review C4; request E5 is dropped).  The
`run-log` chapter already reads these traces: `runLog.ts:165` cites where
the engine prints the Bubble-T trace (`bubbleNewton`,
`BubblePoint::solve`), its `MARKERS` (`:401`) classify the lines, and step 3
of `runLogLesson.ts` ("Newton trace of a unit", `:87`) explains a trace.
P11's facts module takes the rows from the lines that module classifies,
with a test that holds the header as the engine prints it; P11 LINKS
`run-log` for how a log is read and does not explain it again.  Shared
cases, one value: bubbleT01 with `run-log` and P4; process03 with
`relaxation`, `tear-streams`, `wegstein` and `run-log` (iterations and
|r|2); shortcut01 is not read here.

**Steps** (7): an equation as a residual, F(x) = 0; one unknown solved by
iteration on the engine's own table; fixed point and Newton, scalar and
vector (home of `newton-method` after M8; until M8 the step marks it): order
of convergence read in the two tables; the tolerance and what "converged"
does and does not say (links `balance-closure` of P1: the check that does
not depend on the solver); the initial estimate and failure; a measurement
and its uncertainty: a result is judged against it (links `least-squares`,
`data-reconciliation`); where the subject divides.  Theory Guide:
`sec:flash-equilibrium-residual` (`:24796`), `ch:newton-tears` (`:19029`),
`sec:conv-recycle` (`:29944`); add `sec:equations-to-result`.

### Summary

| # | chapter | new homes | moves in | reach (new + moved) | case | waits for |
|---|---|---|---|---|---|---|
| P1 | process-formulation | 7 | 1 (M1) | 76 + 7 | TO WRITE in C0b (mixer; scratch runs) | C0a, C0b |
| P2 | gibbs-chemical-potential | 5 | 1 (M2) | 34 + 18 | gibbs01, binary04 exist; refEoS02 in C0b | C0b; C748 for the mixture f_i only |
| P3 | pure-fluid-states | 9 | 1 (M3) | 45 + 29 | exist; refEoS02 in C0b | C0b |
| P4 | phases-in-contact | 3 (+1 declared on mixture-equilibrium) | 3 (M4) | 29 + 36 | exist | P2; C748 for the mixture f_i only |
| P11 | equations-to-result | 6 | 1 (M8) | 81 + 26 | exist | P1; C720 F3 |
| P10 | tank-response | 9 | 1 (M7) | ~20 + 5 | TO WRITE in C0b (twin; scratch runs) | P1, C0b |
| P6 | ionic-solutions | 5 | 1 (M6) | 13 + 4 | dilute case in C0b | P2, C0b |
| P7 | local-balance | 9 | 0 | 36 | exist | C720 F2 and F3; numbers C740, C750 |
| P8 | unit-operation-principle | 6 | 0 | 48 | exist, by override | P4; C720 F3 |
| P5 | reaction-equilibrium | 5 | 1 (M5) | 16 + 12 | exist | P2; C720 F4; C749 for the curve only |
| P9 | product-to-investment | 2 or 3 | 0 | small | exists | X2 |

Rows in the order of the lane (section 3.2).  P2
`gibbs-chemical-potential` is not titled "Entry" in the tree but is the
foundation of three entries, which is why it is built before them.  The
numbering P1-P11 follows the tree; there is no P12.  About 73 new homes
(66 or 67 in the eleven chapters, one on `mixture-equilibrium`, six by X2);
the tree goes from 62 to about 135 concepts.

## 3. Order of construction

### 3.1 Dependencies

* P2 before P4, P5, P6 (each uses mu_i in its second step).
* P1 before P10 (the same tank) and before P11, whose step 4 links
  `balance-closure`: P11 is in the second group, not the first (review B2).
* P4 before P8 (the stage is two phases in contact).
* X2 before P9 (P9 links the homes X2 declares).
* P7 after C721 G1-G3 (landed, 33435daa52); its numbers wait C740 and C750.
* A move right after its chapter, in the next place of the lane.
* **A chapter slice of a branch comes AFTER the C720 slice of that branch**
  (review C11): same lesson modules, same two debt files.  C720 has landed
  F0, F1a, F1b (30224e3c24, 1bb0a14239, d062f25c0b: the thermodynamic
  models).  F2 (flow, heat and humid air), F3 (contact, separation and
  recycle) and F4 (reaction) have not
  (`docs/design/c720-fold-duplicate-explanations.md` section 9).  So: P7
  after F2 and F3 (`dryingLesson.ts`, `oneFluxManyUnitsLesson.ts`); P8, P11
  and M8 after F3 (`mccabeLesson.ts`, `kremserLesson.ts`,
  `wegsteinLesson.ts`); P5 and M5 after F4 (`standardStateLesson.ts`,
  `reactionEnthalpyLesson.ts`).  P1, P2, P3, P4, P6, P10 and their moves
  wait for no C720 slice.

### 3.2 The lane (one queue, in this order)

| # | slice | group | waits for |
|---|---|---|---|
| 1 | C0a  tree test derived | 0 | nothing |
| 2 | C0b  four cases (beside the lane: it owns no exact file) | 0 | nothing |
| 3 | P1 `process-formulation` | 1 | C0a, C0b (tank01), WASM GUI bundle rebuilt |
| 4 | M1 `degrees-of-freedom` | 1 | P1 |
| 5 | P2 `gibbs-chemical-potential` | 1 | C0b (refEoS02) |
| 6 | M2 `fugacity` | 1 | P2 |
| 7 | P3 `pure-fluid-states` | 2 | C0b (refEoS02) |
| 8 | M3 `vapour-pressure` | 2 | P3 |
| 9 | P4 `phases-in-contact` | 2 | P2 |
| 10 | M4 `bubble-point`, `dew-point`, `k-value` | 2 | P4 |
| 11 | P11 `equations-to-result` | 2 | P1; C720 F3 |
| 12 | M8 `newton-method` | 2 | P11; C720 F3 |
| 13 | P10 `tank-response` | 3 | P1, C0b (ctrl24) |
| 14 | M7 `time-constant` | 3 | P10 |
| 15 | P6 `ionic-solutions` | 3 | P2, C0b (composition02) |
| 16 | M6 `speciation` | 3 | P6 |
| 17 | P7 `local-balance` | 3 | C720 F2 and F3 |
| 18 | P8 `unit-operation-principle` | 3 | P4; C720 F3 |
| 19 | P5 `reaction-equilibrium` | 4 | P2; C720 F4 |
| 20 | M5 `equilibrium-constant` | 4 | P5; C720 F4 |
| 21 | X2 homes in the two cost chapters | 4 | nothing |
| 22 | P9 `product-to-investment` | 4 | X2 |
| 23 | X1 homes on the entries that declare none | 4 | nothing |

A slice whose wait is not met is skipped and the lane takes the next one
whose waits are met; it never starts a second slice beside the first.  No
text slice waits for the engine: C748 (P2, P4), C749 (P5), C740 and C750
(P7) each add NUMBERS to a chapter that has shipped, in a short slice of its
own when the engine lands (N2/N4, N5, N7; not counted above).

### 3.3 One lane: why nothing here runs in parallel

A chapter slice OWNS: its `<id>Lesson.ts`, `<Id>Tool.tsx`, `<id>Facts.ts`,
its test file and fixture.  It APPENDS one entry to `registry.ts`, replaces
its own `toWrite` line in `curriculumTree.ts`, adds one line to
`MethodsWorkspace.tsx`, its references to `lessonReferences.json`, one
`\subsection` to each guide.  Those merge by union.  What does NOT merge
(bad news 7): `conceptLinkDebt.tsv` and `conceptDuplicateDebt.tsv`, exact
in both directions, so a row another slice made unnecessary is a red test;
`CHAPTER_ALIASES`; the pins of `debt_registry.py`; the marks two slices
would add to the same neighbour module; and `generated/*.json`,
`docs/ai/edutools*.md` and the two PDFs, REGENERATED at each integration,
never resolved by hand.  Rule (review B2): the chapter, move and X slices
form ONE queue; each starts from `main` after the previous one is
integrated.  C720's remaining slices are in the same queue.  Only C0b and
the engine lane (C740, C748-C750) run beside it.

## 4. Homes that move, and what stays

A mark is `{@concept-id|shown text}` and resolves by id, so a move changes
no linking chapter.  What a move does change, with the rule that catches it
(`gui/tests/conceptLinks.test.ts`): L1 one home (`:114`); L4/L6 the old
home's chapter now mentions the concept and must link it at or before the
first mention, the debt file exact in both directions (`:206-231`); L5 no
mark of a step's own concept inside it and one mark per step (`:192`); L8
the new home has a sentence that names the concept, since the card quotes
it (`:252`).

**D1 and D2, read from the test** (review C7; the first version of this
table was wrong).

* D1 (`:350-361`) fires only when a section's title, folded, is EQUAL to
  the concept's name, one of its terms or the home's title.  A title that
  merely contains the concept does not fire.  Of the eight moves only M4
  produces one: the step "K-values" of `flash-operating-line`
  (`flashOperatingLineLesson.ts:122`) stops being the home and its title
  equals the concept.
* D2 (`:365-379`) compares the equations of every section outside the
  home's tool with the equations of the HOME; a section that is itself the
  home of another concept is skipped (`:374`).  A move changes which
  equations are "the home's", so it can make an existing row stop failing
  (delete it) or a new section fail (list it).
* The kinds a row may carry are `restated`, `other-equation`, `other-sense`
  and `debt` (`:388`); "local form" is not one.  A `restated` D2 row needs
  the mark of its concept in the same step (`:413-418`).

| move | from (step) | to | linkers | old home after the move | D1 | D2 rows touched | order |
|---|---|---|---|---|---|---|---|
| M1 `degrees-of-freedom` | `column-system` "Degrees of freedom and the specifications" (`columnSystemLesson.ts:214`) | P1 step 5 | 7 (5 after P4) | gains the mark (L4) | none (title is not equal) | measure | after P1 |
| M2 `fugacity` | `mixture-equilibrium` "Two ways to write the fugacity of the liquid" | P2 step 6 | 18 | gains the mark; still the home of `poynting-factor`, so D2 skips it | none | measure | after P2 |
| M3 `vapour-pressure` | `property-origins` "Correlated values: vapour pressure and the acentric factor" | P3 step 2 | 29 | gains the mark; still the home of `antoine-equation`, so D2 skips it | none | measure | after P3 |
| M4 `bubble-point`, `dew-point`, `k-value` | `flash-operating-line` "Bubble point and dew point", "K-values" | P4 steps 4, 5 | 17, 5, 14 | both steps lose every home: each gains its marks, and each is now judged by D2 against P4's equations | ONE: "K-values".  Retitle it by what is local ("K-values of the flash") with a `CHAPTER_ALIASES` row (`chapters.ts:93`); a `debt` row only if the retitle breaks a test | the two old steps, if they print K_i = y_i / x_i or the bubble sum as P4's home does: `restated`, with the mark L4 already asks for.  The existing D1 row `psychro / dew-point` (debt, C720 F2) is keyed by concept and does not move | after P4 |
| M5 `equilibrium-constant` | `standard-state` "Temperature dependence of the equilibrium constant" | P5 step 3 | 12 | gains the mark; still the home of `vant-hoff-equation`, so D2 skips it | none | the existing row `reaction-enthalpy / kirchhoff-s-relation / equilibrium-constant` (D2, `debt`, written by C720 for F4): F4 makes that step a home and deletes the row.  M5 BEFORE F4 would change what the row is compared with | after P5 AND after C720 F4 |
| M6 `speciation` | `sour-water` "Speciation equations and electroneutrality" | P6 step 3 | 4 | gains the marks of `speciation` and of the new `electroneutrality` | none | the existing row `bjerrum / electroneutrality-and-the-ph / speciation` (D2, `other-equation`): after the move it is compared with P6's equations; it stays only if it still fails, else it is deleted (and P6's own `electroneutrality` may already have listed that section in the P6 slice) | after P6 |
| M7 `time-constant` | `bode` "The first-order lag of a stirred tank" | P10 step 3 | 5 | gains the mark | none | measure | after P10 |
| M8 `newton-method` | `relaxation` "Newton's method and the line search" | P11 step 3 | 26 | gains the mark; the line search stays there | none | every section that prints x_(k+1) = x_k - f / f' or J dx = -F in the home's canonical form; `linear-algebra-without-pain` "Newton step and the Jacobian system" is the home of `jacobian` and is skipped | after P11 AND after C720 F3 |

"Measure" means: the move's first act is to run the test with the `defines`
moved and read the D2 failures; nothing is listed by guess.  All eight are
decided MOVE (BACKLOG C747).  Between a chapter and its move, the
destination step MARKS the concept (L4 asks for it while the home is
elsewhere) and already carries the sentence that names it; the move deletes
that mark (L5), moves the `defines`, and adds the mark in the old home.

**Stays, with the reason.**  `raoult-law`, `activity-coefficient`,
`azeotrope`, `poynting-factor` (`mixture-equilibrium` is itself an entry of
the same branch); `equation-of-state` (`two-roots` is the first chapter of
its node); `vant-hoff-equation`, `antoine-equation` (each is the content of
its section); `jacobian` (linear algebra is its foundation);
`operating-line` (decided 2026-12-15 for `phase-contact`);
`relative-volatility`, `henry-law`, `mass-transfer-coefficient`,
`two-film-model`; every dimensionless group and nu, alpha
(`dimensionless-groups`, C721 D2).

**New homes on existing chapters** (no move): `phase-equilibrium-condition`
on step 1 of `mixture-equilibrium` (P4 slice); `capital-cost`,
`operating-cost` on `plant-cost`, `net-present-value`, `cash-flow`,
`break-even` (and `discount-rate`) on `plant-running-cost` (slice X2).

**Retargets, no move.**  The marks of `degrees-of-freedom` in the phase
rule's sense go to `phase-rule` when P4 lands (section 2, P4).

## 5. Slices

One general each, Sonnet, about 60 tool calls, own worktree, started from
`main` after the previous slice of the lane is integrated (section 3.3).
Every slice runs `bin/integrate --plan` first; validation by reach:
`bin/runTests --gui` for a chapter, plus `--scope <case>` and its closures
for a new case.

**A chapter is ONE slice: the chapter AND its marks in the neighbours**
(review B1).  The first version split them (A, then B); between the two,
L4/L6 (`conceptLinks.test.ts:206-231`) is red, because every chapter that
mentions a new concept and does not link it is a failure that is not in the
debt file.  If a chapter does not fit in about 60 calls (P11 with 81
candidate modules, P1 with 76, P8 with 48 are the candidates), the slice
pins the neighbours it did not reach as `debt` rows in
`conceptLinkDebt.tsv`, reports their COUNT, and the next slice of the lane
is its continuation (same id, suffix b), which deletes every one of them;
no other slice starts in between.  A chapter slice that ends with `debt`
rows it added is not done.

**Acceptance of a chapter slice.**

1. E-1 to E-8 of section 1.
2. The tool id replaces the `toWrite` line; the node gains `entry: "<id>"`;
   the tree tests (`gui/tests/curriculumTree.test.ts`,
   `methodFamilies.test.ts`) pass WITHOUT an edit after C0a (before C0a a
   chapter would have to lower the 11 at `:86`, and P1 to change `:88`).
3. `<id>Facts.ts` reads the run; a fixture of the run under
   `gui/tests/fixtures/`; no result number typed in the lesson module
   (`check_lesson_typed_numbers`); every engine claim cites `file:line`
   through a managed citation (no new pin in `debt_registry.py`).
4. Every `defines` passes L1, L3, L8.  The slice report PRINTS, for each
   new home, the text of its card: `definingSentenceOf(body, [name,
   ...terms])` (`gui/src/ui/methods/lessonTex.ts:232`), so the reader of the
   report sees the definition the student will see.
5. Marks in the neighbours at the first mention of each new concept; rows
   of another sense added as `other-sense` with the reason;
   `generated/conceptLinks.json` regenerated by
   `bin/curate/concept_links.mjs`; the link count before and after in the
   report; no sentence of a neighbour rewritten beyond the mark (a fold is
   C720's).  D1/D2 failures the new concepts raise are read one by one and
   listed with one of the four kinds (section 4).
6. A `<id>OneNumber.test.ts` for each number shown twice, in this page or in
   another page that reads the same case (the shared cases are named in
   section 2); the report LISTS what the reader sees twice.
7. References verified (`check_lesson_references`); problems open, with
   separate worked solutions; a `lead` of ten minutes as in C535.
8. Paragraph 3 of CLAUDE.md: Theory Guide `\label` named in section 2 and
   `theory:` opening it; EduTools Guide `sec:edu-<id>`; catalogue rows of
   the cases gain "read by"; `docs/ai` regenerated; capability index; both
   PDFs rebuilt.
9. BRAIN row "EduTools and GUI" and WHAT CHANGED LAST in the same commit,
   with WEAK stating: no screen seen, and the engine request outstanding.

**Acceptance of a move slice.**  The row of section 4; the linker count
unchanged before and after; the card text of the concept printed from the
new home (as item 4); both debt files exact.

| slice | content | owns | waits |
|---|---|---|---|
| C0a | `curriculumTree.test.ts:86` and `:88` DERIVED: the eleven ids are listed once in the test; `towrite` must equal those of them that are not live tools, and `hidden` contains "balances" exactly when `process-formulation` is not live.  No chapter slice edits the test afterwards | one test file | nothing |
| C0b | four cases: `steady/flowsheets/tank01_two_feeds`; `ctrl/ctrl24_tank_two_feeds_step`; `props/thermo/refEoS02_water_saturation_phases`; `props/electrolyte/composition02_nacl_dilute`.  Each: README, `postDict` view, golden recorded, closures gated (mass / element / energy and the second-law row for the two flowsheet cases); `choupo-record` skill before authoring.  Paragraph 3: Tutorials Guide rows AND its PDF rebuilt, `docs/tutorials-catalogue.md`, `docs/ai/capabilities.md` and the `docs/ai` case files regenerated | the four case directories | nothing (all four forms measured on scratch) |
| P1 ... P11 | one chapter each with its marks (section 2); P4 also the phase-rule retargets and the `defines` on `mixture-equilibrium` step 1; P7 also `dimensionless-groups` step 1 linking the flux laws; P11 also the `process03_recycle` description | as 3.3 | section 3.2 |
| M1 ... M8 | one move each (M4 is three concepts, one slice) | the two lesson modules of the move, the two tsv files, `chapters.ts` for M4 | its chapter; M5 F4; M8 F3 |
| X2 | `defines` on `plant-cost` and `plant-running-cost` (section 4), L8 sentence checked for each; first act: find which step has a sentence naming "operating cost" (`plantCostLesson.ts` has no step titled after it; `plantRunLesson.ts:47` is "Cost of manufacture: the itemised sum and the three-term form") and report it if it is not in `plant-cost` | two lesson modules, the two tsv files | nothing |
| X1 | homes on the entries that declare none (bad news 5): measured list first, then `defines` only, no prose rewritten | the lesson modules it names | nothing |

Twenty-three building slices: C0a, C0b, eleven chapters, eight moves, X1
and X2; up to three more if P1, P11 or P8 need a continuation.  The number
slices N2/N4, N5, N7 follow the engine (section 3.2).
A designer + reviewer pass is NOT needed per chapter: section 2 is the
brief; the independent review of THIS document is the one review (section
11).

## 6. Requests to Main (engine lane; none is built by this design)

| id | BACKLOG | what | evidence | blocks |
|---|---|---|---|---|
| E1 | C748, NARROWED | the flash report and `propertyPoint` publish, per phase and per component of a MIXTURE, the fugacity f_i and ln phi_i (or gamma_i as used); one door, the same value the K-value is built from.  NOT asked any more: g and phi of a pure fluid (`referenceEoS` has them), mu_i at chemical equilibrium (the Gibbs reactor's `lambda_*`), gamma_i (`molecularActivity`) | bad news 2; `ThermoPackage.H:52-58` already holds the effective fugacity per phase | the mixture numbers of P2 step 6 and P4 step 2; no text |
| E2 | C749 | G(xi) at fixed T and P for ONE declared reaction, from xi_min to xi_max, with the minimum the Gibbs reactor finds on the same surface | no operation in `PropertyOperation.cpp` produces it; `ReactionGibbs.H:33-40` | the first figure of P5 |
| E3 | C750, NARROWED | `thielePellet` writes the local flux beside `c_over_cs` in `pelletConcentrationField.csv`: the INTERIOR profile.  The surface flux (`eta_flux`) and the thermal group (`prater_beta`) are published already | the csv header; `ThielePellet.cpp:691, :699` | the flux profile of P7 steps 4-6 |
| E4 | none | a `Signal` may drive a domain inlet stream of a `quasiSteady` unit (or `mixer` becomes a dynamic pass-through) | the two refusals quoted in P10 | nothing: the one-inlet twin runs |
| E5 | -- | DROPPED (review C4): the `run-log` module already reads the traces | `runLog.ts:165, :401` | -- |
| E6 | none | recovery and purity of a named key as a unit KPI on flash and columns | `src/postProcessing` has no such KPI | nothing: one declared division |
| C740 | C740 | nu, alpha, Pr, Sc from `propertyPoint` | already in BACKLOG | numbers of P7 step 3 |

Priority for Main: C748, C749, C750.  E4 and E6 are conveniences and have
no BACKLOG row.  The BACKLOG rows C748 and C750 are to be reworded to the
narrowed scope (the coordinator's file; this design does not edit it).

## 7. Risks

| risk | consequence | mitigation |
|---|---|---|
| a chapter becomes an index of its branch | the principle fails silently; no test catches prose | E-2 and E-6 in the acceptance; the "where the subject divides" step is ONE step; the reviewer reads the step list against section 2 |
| L4 flood: a generic NEW term (flux, residual, recovery, viscosity, steady state) is mentioned in 20-50 modules | the chapter slice cannot finish in 60 calls and leaves "debt" rows | `terms` narrow and `not` contexts measured with `concept_links.mjs` BEFORE the `defines` is written; a concept whose terms cannot be separated from other senses is NOT declared (candidates: `activity`, `basis-of-calculation`, `production-capacity`, `first-order-system`); the continuation rule of section 5 (debt rows counted, deleted by the next slice of the lane) |
| D1 / D2 rows raised by a new concept: D1 only where a title EQUALS the concept (section 4); the counts of titles that merely contain it (`equilibrium-stage` 9, `gibbs-energy` 8, `recovery` 7, `flux` 7, `lever-rule` 6, `driving-force` 6, `fixed-point-iteration` 6) are an upper bound, not the D1 list | rows listed by guess make the exact file red | the slice runs the test first and lists exactly what fails, with one of the four kinds; a real repeat is handed to C720 as a `debt` row with its case, not folded here |
| a move breaks a card | the card quotes a sentence that does not name the concept (L8) | the move's acceptance shows the card text |
| two pages show one number from two runs | "one quantity, one value" broken across chapters (P3 / rankine-cycle; P2, P3, P4 on refEoS02; P4 / flash-operating-line / case-assembly; P11 / run-log / relaxation; P5 / approach-to-equilibrium; P6 / bjerrum) | acceptance 6: the list of what is seen twice, and the test |
| page arithmetic drifts into physics | x_i Psat_i, a numerical derivative of a profile, a ratio that is a model | section 2 names the forbidden operation per chapter (P4, P7); `check_lesson_typed_numbers` and the reviewer |
| the entry ships without its engine number and never gets it | a chapter that says "drawn, not printed" for a year | each WEAK line names the request id; the request rows are in BACKLOG with the chapter as their reason |
| collisions on shared files | lost registry entries, stale generated files, a red exact file | 3.3: one lane; union merges for text, regeneration for derived files |
| C720 and C722 edit the same modules | conflicting edits of the same paragraph | moves after C720's slice of the branch; new chapters use the notation of their branch's majority and are added to `measure_notation.mjs`'s next run |
| new cases and the browser | a chapter whose case is not in the bundle the browser runs | C0b lands and the WASM GUI bundle is rebuilt (`make wasm-gui`, one at a time) before P1 and P10 are called done |
| no screen seen | layout, figure and card defects unseen | each chapter slice sends headless screenshots; Vítor reads P1 before the lane goes past group 1 |

## 8. What stays out

* The empty sub-nodes (`balance-equations`, `accumulation`,
  `recycle-purge-bypass`, `momentum-transport`, `heat-transfer`,
  `mass-transfer`, `simultaneous-transport`, `identification`,
  `instrumentation`, `scenarios-layers`): their chapters are not designed
  here; each entry NAMES them as not written.
* Homes for entropy and exergy: `what-is-entropy` and `what-is-exergy` are
  inline TSX and need converting to lesson modules first.  The estimate
  classes can be homed in `plant-cost` (a lesson module); not designed here.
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

## 9. Decisions (all taken by the architect, 2026-12-15)

1. M7 (`time-constant` to `tank-response`) and M8 (`newton-method` to
   `equations-to-result`) MOVE: a foundation chapter is the right home; the
   earlier decisions were taken before one existed (BACKLOG C747).
2. `phase-rule` is homed in P4 (counted from the equalities), not in P2 as
   the pointer of `c721-dimensionless-groups.md` D3 suggested.
3. `degrees-of-freedom` leaves `column-system` (M1).
4. C748 is asked of Main in its narrowed form (section 6).
5. The answers to the independent review: section 11.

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
* Measured in the review (2026-12-15, scratch copies, primary binaries,
  `source /home/user/choupo/etc/bashrc` first: without it the standards
  database is not found and a run exits 2 with "component 'benzene' not
  found"): `refEoS01` + two states at 450 K and psat on declared branches
  (exit 0; g and phi of bad news 2); `composition01_nacl` at 0.05 mol/kg
  (exit 0; P6); `flash01` with the feed 50 + 50 kmol/h and 101 325 Pa
  (exit 0; P8); `shortcut01` with the feed at 370 K (exit 0; P8);
  `bubbleT01`, `process03_recycle`, `gibbs01`, `thiele01` re-run for the
  lines quoted.  No pair under `data/standards/parameters/{NRTL,UNIQUAC,
  Wilson}` carries `calorimetricFit` (0 files; P1).  The three
  benzene-toluene cases do NOT share one feed (P8).  No module under
  `gui/src/ui/methods` or `gui/src/case` names `economics01` (P9).
* NOT measured: whether the Tool run path can override `0/feed` (first act
  of P8); the D1/D2 failures each new concept raises (first act of each
  slice); the I and the advisory log of `citricAcid01_speciation` (P6);
  whether a golden pins the description line of `process03_recycle` (P11);
  which step of the cost chapters names "operating cost" (X2).

## 11. Review 2026-12-15

An independent reviewer (Opus) read the first version of this design
against the code.  The architect decided the answer to each finding; the
designer applied them here and checked every fact used (file:line read on
this tree, or a run on a scratch copy with the primary binaries).  Where
the check contradicted the wording of a decision, the measurement is
stated and the point is in the last table.

### 11.1 Blocking

| id | finding | answer | where |
|---|---|---|---|
| B1 | slices A (chapter) and B (marks in the neighbours) leave L4/L6 red between them: a new concept mentioned and not linked elsewhere is a failure that is not in the debt file (`conceptLinks.test.ts:206-231`) | a chapter is ONE slice, chapter and marks.  If it does not fit in about 60 calls it pins `debt` rows, reports their count, and its continuation, next in the lane, deletes them | section 5 |
| B2 | chapter slices cannot run in parallel: the two debt files are exact in both directions, `chapters.ts` and `debt_registry.py` likewise, and `curriculumTree.test.ts:86` (`towrite.length` 11) and `:88` (`hidden` contains "balances") are pinned.  P11 depends on P1's `balance-closure` | one lane, in series; C0a makes the two pinned lines derived so that no chapter edits the test; P11 moves to the second group | bad news 7, sections 3.2, 3.3, 5 |

### 11.2 Corrections

| id | finding | answer | where |
|---|---|---|---|
| C1 | bad news 2 and request E1 were wrong: the engine does publish g and phi per phase for a pure fluid, the element potentials of the Gibbs reactor, and gamma_i | corrected: `ReferenceEoSOp.cpp:128-130`, `GibbsReactor.cpp:814`, `MolecularActivity.cpp:64`; C748 is limited to f_i and ln phi_i of MIXTURES in the flash and in `propertyPoint` | bad news 2; P2, P3, P4, P5; section 6 |
| C2 | P9 claimed the homes of the economic definitions because `plant-cost` was taken for an inline tool; it is a lesson module, and `concept_links.mjs:142` skips chapters with no home and no mark | `capital-cost`, `operating-cost` homed in `plant-cost`; `net-present-value`, `cash-flow`, `break-even` in `plant-running-cost` (`plantRunLesson.ts:125, :163`); P9 founds only the economic potential, the capacity and the order of the decisions, and links the rest | bad news 6; P9; slice X2 |
| C3 | P2 re-derived the common tangent that `how-many-phases` owns; P4 re-stated the criterion of `mixture-equilibrium` step 1 and redrew its map | P2 founds mu_i in general and links `how-many-phases` (`howManyPhasesLesson.ts:74, :111, :145, :155`); P4 founds the phase rule, partial pressure, K, bubble and dew, links `mixtureEquilibriumLesson.ts:60-91` for the criterion and does not redraw "The map of the family"; the shared cases (binary04, flash01, bubbleT01) are listed with the one-value duty | P2, P4 |
| C4 | E5 asked the engine for a table the GUI already reads; "four steps" contradicted the engine's "Iterations: 5"; the description of process03 states a residual the run does not print | P11 reads the traces as `run-log` does (`runLog.ts:165`) and links `runLogLesson`; E5 dropped; the chapter says what the engine prints (five rows, "Iterations: 5"); the P11 slice corrects `process03_recycle/system/controlDict:15` (3.9e-6 against 6.734e-07 measured) | P11; section 6 |
| C5 | the design still treated M7 and M8 as open; the home of `newton-method` in P11 was scalar only, and six of its linkers use the vector form | M7 and M8 MOVE; eight moves; the home carries the vector form (Jacobian, the process03 table, link to `jacobian`); slices recounted: 23 | P11; sections 4, 5, 9 |
| C6 | the phase-rule sense of "degrees of freedom" is marked `degrees-of-freedom` in other chapters too | P4 retargets `mixtureEquilibriumLesson.ts:90` and `residueCurvesLesson.ts:292` to `phase-rule`; `flashOperatingLineLesson.ts:60` was checked and stays; the home of `degrees-of-freedom` in P1 separates the two counts in one sentence | bad news 4; P1, P4 |
| C7 | the D1/D2 columns of section 4 did not follow the test | rewritten from `conceptLinks.test.ts:350-361, :388, :395-419`: D1 only on an EQUAL title; only M4 raises one ("K-values", `flashOperatingLineLesson.ts:122`); four kinds; the moves touch existing D2 rows (bjerrum / speciation; reaction-enthalpy / equilibrium-constant, so M5 after C720 F4) | section 4 |
| C8 | P8 said "the same feed three ways"; the three cases have three feeds | one declared feed (column01's: 50 + 50 kmol/h, 370 K, 101 325 Pa), flash01 and shortcut01 by OVERRIDE; both overrides measured (V/F 0.697242 in both) | P8 |
| C9 | P6 stood on `composition01_nacl`, I = 2 mol/kg, which the engine itself calls INDICATIVE | a dilute case, `composition02_nacl_dilute` at 0.05 mol/kg (measured: no advisory); Pitzer on the concentrated case rejected, with the reason | P6; slice C0b |
| C10 | tank01 (water + ethanol, ideal) has no heat of mixing and the text did not say so; P10's tank was not tied to P1's | ideal KEPT and said in the text: NRTL would not add the heat (no pair carries `calorimetricFit`); P10's `ctrl24` starts from P1's outlet with P1's flows and a declared volume | P1, P10 |
| C11 | chapters of a branch collide with the C720 slice of that branch | each waits for it: P7 for F2 and F3; P8, P11, M8 for F3; P5, M5 for F4 | sections 3.1, 3.2 |

### 11.3 Minor, all applied

| finding | answer | where |
|---|---|---|
| Thiele already publishes `eta_flux` and `prater_beta`; "no witness of a local balance" was false | E3 / C750 asks for the interior profile only; the sentence corrected: heat has a witness in integral form, momentum has none | bad news 2; P7; section 6 |
| a moved or new home may read badly on the card | each slice's acceptance prints the card text of every new home (`definingSentenceOf`, `lessonTex.ts:232`) | section 5, item 4 |
| P9 and P8 each had two maps | one per chapter: P9's step 3, P8's last step | P8, P9 |
| linker counts | `degrees-of-freedom` 7 (was 8), `fugacity` 18 (was 19), read from `generated/conceptLinks.json` | bad news 3; P1, P2; section 4 |
| C0 omitted two paragraph-3 items | the Tutorials Guide PDF and `docs/ai/capabilities.md` listed | section 5, C0b |

### 11.4 What the check found beyond the decisions

| # | measured | consequence here | for the architect |
|---|---|---|---|
| V1 | the shipped operation `sat450` of `refEoS01` does NOT publish g or phi (`ReferenceEoSOp.cpp:180-184`: psat, rho, h, s, hLV); the keys of `:128-130` belong to a (T, p) STATE (`:268`).  Two states on declared branches at 450 K and psat do give g_L = g_V and phi_L = phi_V (run) | a new small case `refEoS02_water_saturation_phases` in C0b; `refEoS01` and its golden untouched | accept the fourth case of C0b, or ask Main to add the four keys to the saturation operation |
| V2 | a stripped mark leaves its shown text (`lessonTex.ts:167-169`), so "degrees of freedom" still matches L4 after the mark is retargeted to `phase-rule` | row 34 of `conceptLinkDebt.tsv` cannot be deleted by P4 as decided: it stays (`other-sense`, reason rewritten) and two more rows of that kind are added | accept three permanent `other-sense` rows, or allow P4 to reword the three sentences |
| V3 | `flashOperatingLineLesson.ts:60` counts specifications (temperature OR vapour fraction), not the phase rule | not retargeted | none |
| V4 | `plant-cost` has no step titled after operating cost; `plantRunLesson.ts:47` is "Cost of manufacture" | X2's first act finds the sentence that names it and reports | `operating-cost` may belong in `plant-running-cost` |
| V5 | `runLog.ts:165` is the CITATION of where the engine prints the trace (`bubbleNewton`); the lines are classified by `MARKERS` (`:401`) | P11 takes the rows from the classified lines and holds the header by a test; if the module yields no numeric rows, the facts module parses the one table under that test (no engine request) | none |
| V6 | no NRTL, UNIQUAC or Wilson pair carries `calorimetricFit` (0 files) | the reason tank01 stays ideal | the heat of mixing of molecular mixtures is an announced omission of the whole catalogue, not of this case |
| V7 | no module under `gui/src/ui/methods` or `gui/src/case` names `economics01` | P9's one-value duty is by quantity | none |
| V8 | C720 F2 has not landed either (git log: F0, F1a, F1b only) | P7 waits for F2 as well as F3 | none |
| V9 | a scratch run without `etc/bashrc` sourced exits 2 ("component 'benzene' not found") | written in section 10 for the builders | none |
