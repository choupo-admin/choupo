# C666 -- which model to choose, and which model is worth developing: one chapter, every weight an engine run

Design, 2026-12-19.  Item C666 of `BACKLOG.tsv` (Vítor, 2026-12-10): an
EduTool that gives future engineers the criteria to choose a model and to
decide which models are worth developing; "the more rigorous usually starve
for parameters"; "reality can be extremely complex"; all models wrong, some
useful; engineer's tone, no philosophy.

This design decides: one chapter or a family, its place in the tree, its
steps, the engine run behind every claim, what each model family ASKS
(parameters, data, run time) and what it GIVES (error against the anchors the
tree already holds), the cases to build, the slices, and what the engine lane
(Main) owes.

Every number below was measured on 2026-12-19 with the primary binaries
(`/home/user/choupo/choupoProps`, `choupoSolve`; banner commit 41360cebb, NOT
the tip of this tree, 1ee2cacc99) on scratch copies outside `tutorials/`,
whose recipes are in section 10, or read from a shipped golden `expected`
file named with its row.  Arithmetic of the designer on those numbers is
marked "designer's arithmetic" and is not a claim about the engine.  The
design writes no physics and moves no number.

## 0. Bad news first

1. **The comparison Vítor asks for in point (6) cannot be run as one case.**
   "The engine runs the same case with Wilson, NRTL, UNIQUAC and UNIFAC (and
   SRK, PR, PC-SAFT)".  Measured: PC-SAFT segment parameters exist for SIX of
   the 660 component records (CH4, ethanol, nButane, nHexane, propane, water:
   `grep -l -E "^pcsaft" data/standards/components/*.dat`), and the engine
   refuses a package in which ANY loaded component lacks them, even at zero
   mole fraction: "PCSAFT: component 'CO2' carries no `pcsaft { m; sigma;
   epsilonK; }` block ... PC-SAFT needs the three segment parameters, curated
   from a primary source" (`src/thermo/equationOfState/PCSAFT.cpp:63`).  The
   chapter turns this into its first exhibit (step 2), and its equation-of-
   state comparison runs on water and methane, the two fluids that carry a
   PC-SAFT block AND a reference equation.  CO2 is compared on the cubics
   only.
2. **The density comparison needs a molar mass the engine does not print.**
   `referenceEoS` answers in kg/m3 (CSV header `T,rho,p,h,u,s,g,cp,cv,w,phi`);
   `propertyPoint` answers `v_molar` and `v_molar_liq` in m3/mol.  The ratio
   needs M.  This is request N1 of `docs/design/c665-numbers-in-the-head.md`
   (section 6 there), still open in BRAIN ("N1 (a molar-mass key ...) still
   open").  **Steps 5 and 6 are blocked by N1**; the other ten are not.  The
   deviations quoted below used M typed by the designer (CO2 44.0095, CH4
   16.0425, water 18.015 g/mol): designer's arithmetic, provisional.
3. **`propertyPoint` prints the VAPOUR root as `Z` and `v_molar` even where
   the liquid is the stable phase.**  Water at 298.15 K, 1 bar under SRK:
   `Z = 0.984686`, `v_molar = 2.44099e-02`, and the liquid only as
   `v_molar_liq = 2.38400e-05` (`Z_liquid` in the result JSON).  A builder who
   reads `v_molar` for a liquid state plants a gas.  Rule M-5 names the key.
4. **Run time could not be measured cleanly.**  The laptop ran at a load
   average of 13 to 15 during the measurement (other sessions).  The four
   classical activity models are NOT separated by the measurement (20 to 45
   microseconds per bubble point, startup noise 37 to 77 ms).  Two results
   survive any load: COSMO-SAC costs about 0.19 s per bubble point (401
   points, 77.5 s; a factor of the order of 5000 over UNIFAC), and ONE bubble
   point of ethanol + water under associating PC-SAFT took more than a minute
   (the shipped `flash20_ethanol_water_pcsaft`, two flashes: 89 s).  Six pure-
   fluid PC-SAFT points ran in 0.74 s together with 22 other operations: the
   cost is the associating MIXTURE, not the equation.  Slice K0 re-measures
   alone, three times, and the page shows ratios with the machine named, never
   seconds as a property of a model.
5. **The predictive models are held to no measured value in the two cases
   that would show their limits best.**  `unifacDortmund02_butanol_water_
   gamma_infinity` carries 32 `anchor` rows, and they are the MODEL values the
   1993 paper prints (its `controlDict` says "Table XI ... reproduced"), not
   measurements.  The case proves the implementation, not the model.  The
   chapter uses it for a statement of LOGIC only (step 5b: isomers with the
   same groups get the same number) and claims no accuracy from it.
6. **COSMO-SAC and the four classical models are scored on two different data
   sets** of the same pair at the same pressure: twelve T-x-y points
   (`compare_vle_etoh_water`, dataset `etoh_water_1atm`) against eleven bubble
   temperatures (`cosmoSAC03_ethanol_water_predictive`, op `cosmo_score`).
   The page shows them in one table with the data set named in each row, or
   request N3 (one more curve in the first case) makes them one.
7. **Much of the row is already taught.**  Read as the row asks:
   `four-ways-mixture` scores ideal, Wilson, NRTL and UNIFAC against the
   twelve points live and ends in "Selection of a model" (five items,
   `fourWaysMixtureLesson.ts:347-353`); `reactor-ladder` orders five reactor
   models "by the data each requires" (`:267`); `fitted-model-limits` owns
   extrapolation in composition and temperature (`:153, :185`);
   `electrolyte-models` owns "Selection by the composition of the solution"
   (`:313`) and `electrolyte-side-by-side` owns "Agreement is not accuracy"
   (`:119`); `packing-correlations` owns the packings against measured points;
   `equilibrium-or-rate-based` owns tray efficiency, HETP and the rate-based
   model; `column-case-study` owns shortcut against MESH against the plant.
   What NO chapter holds: the weights side by side ACROSS families, the count
   of what each family asks against what the catalogue holds, the cost of
   calculation, and the advice on where development pays.  This chapter is
   that, and it READS the neighbours' numbers through their own readers
   (rule M-4); it re-derives none.
8. **The history (van der Waals 1873 to PC-SAFT) is cut to what a run shows.**
   The row lists it under (1) and also says "no philosophy".  Dates are facts
   about papers, not about the engine, and a model the engine does not run
   (Margules, van Laar, Redlich-Kwong, Huron-Vidal, Wong-Sandler) cannot be on
   a page whose rule is "every number a run".  They appear in ONE sentence of
   step 11 as names with references, and nowhere as a timeline.  Decision D3.
9. Not run by the designer, marked where they appear: Wilson in a
   `gammaGamma` package (whether the engine refuses the model or returns one
   liquid), UNIQUAC on the twelve points, the tray-efficiency and HETP numbers
   (read in BRAIN's entry of C733 only), any screen.

## 1. The principle, as rules a builder can check

A model is judged on a scale with two pans: what it ASKS and what it GIVES,
for one decision.  "Rigorous" and "simple" are not on the scale.

* **M-1  A claim about a model is a row with six cells.**  `asks` (the
  parameters, counted), `fedBy` (the measurement that produces them), `holds`
  (how many the catalogue holds, generated), `costs` (run time as a ratio to
  a named reference on a named machine), `gives` (a deviation against a
  measured or reference value, with data set, property and statistic named),
  `breaks` (the state where it is importantly wrong, with an engine number).
  A row with an empty cell says which run would fill it; a model with no run
  in the tree is not a row.
* **M-2  Counts are generated, never typed** (CLAUDE.md §6).  The pair
  counts come from the FACTS generator's sources; the per-component counts
  (records with a `pcsaft`, `cosmo`, `groups.unifac`, `uniquac` block, with
  `Tc` and `omega`) from a new generator `bin/curate/model_appetite.py` into
  `gui/src/ui/methods/modelAppetite.json`, with `--check` and its row in
  `generated_artefacts.py`.
* **M-3  No ranking without its three choices.**  Every deviation names the
  data set, the property and the statistic, as `four-ways-mixture` step 10
  does; the page never prints "best model".
* **M-4  One quantity, one value.**  A number another chapter already shows
  is read through that chapter's reader or its golden row, and
  `choosingAModelOneNumber.test.ts` holds each pair equal: the four AADs of
  ethanol + water (`four-ways-mixture`), the Davies and Pitzer coefficients
  (`electrolyte-models`), the packing AADs (`packingCorrelationsTable.json`),
  the column's purities (`columnCaseStudyTable.json`), the phase-count runs
  and the exchanger pair of C656.
* **M-5  A liquid is read as a liquid.**  Liquid volume from an equation of
  state: `v_molar_liq` (or `Z_liquid`), never `v_molar`.  Reference density:
  `rho` of `referenceEoS`.  Their ratio through the engine's molar mass (N1),
  in one function marked `page`.
* **M-6  A recommendation is a question about the decision.**  The advice
  steps (10 to 12) are phrased as what to ask and what to run; no sentence
  says a model "is" accurate, rigorous or obsolete.  Gate:
  `check_lesson_absence_claims` and the registered literals of
  `check_lesson_typed_numbers`.

## 2. One chapter: `choosing-a-model`

**Decision D1: one chapter**, handbook form, tool id `choosing-a-model`,
title "Choosing a model, and choosing which model to develop", label
"Model choice".  A family was considered (one chapter per property family)
and rejected: those chapters exist (item 7 of section 0); what is new is the
cross-section, and a cross-section split in four is four tables nobody
compares.

**Place (D2).**  Branch 9 "Computational methods and data", node
`regression-validation`, third child after `sentence-to-decision`:
least squares gives a parameter its worth, the verdict tests one pair, this
chapter chooses between models.  The node's `intro` gains one clause ("and
the choice between models by what each asks and gives").  `seeAlso` from
`mixtures` (after `four-ways-mixture`), from `electrolyte-model-choice`, from
`equations-of-state` and from `distillation` (beside
`equilibrium-or-rate-based`).  It is NOT an entry chapter: it assumes the
reader has met an activity coefficient and an equation of state.

### The steps

Twelve.  Each lists the case, the row, and the measured value the designer
read.  "live" means the page runs the case in the browser; "golden" means a
row of `expected`; "recorded" means a fixture written by a generator from a
native run, with the reason it cannot be live.

**1. Two pans.**  No number.  The six cells of rule M-1 as a figure (a
balance with `asks`, `fedBy`, `holds`, `costs` on one pan and `gives`,
`breaks` on the other), and the sentence of the chapter: the complexity of a
model is chosen for the decision it serves.  Homes: `model-parameter` (D4).

**2. What each family asks, and what the catalogue holds.**  The appetite
table, every count generated (M-2).  Measured today on the tracked tree
(designer's `grep`, provisional until the generator exists):

| family | asks, per component | records holding it (of 660) | asks, per pair | pair records |
|---|---|---|---|---|
| cubic (SRK, PR) | Tc, Pc, omega | 544 | k_ij (optional) | SRK 1, PR 1 |
| Lee-Kesler-Ploecker | Tc, Pc, omega | 544 | k_ij | 131 |
| PC-SAFT | m, sigma, epsilon/k (+ 2 if associating) | **6** | k_ij (optional) | 0 |
| reference equation | tens of fitted terms per fluid | **5 fluids** | - | - |
| NRTL / Wilson | - | - | 2 or 3 | 794 / 790 |
| UNIQUAC | r, q | 446 | 2 | 374 |
| UNIFAC / Dortmund | groups | 427 / 44 | none (group table) | - |
| COSMO-SAC | one sigma profile | 370 | none | - |
| Pitzer / eNRTL | - | - | per ion pair | FACTS block |

The possible pairs of 660 components are 217 470 (designer's arithmetic);
794 is 0.37 % of them.  Beside the table, two LIVE refusals: a copy of the
step-5 case with CO2 added to the components under PC-SAFT (the sentence of
item 1), and `vlle01_waterButanol` with `model Wilson` and the case's pair
removed: "Wilson pair 'nButanol-water' is held by NO level of the cascade"
(exit 2; measured).  The reader sees the starvation as the engine says it.
Homes: `pair-parameter`, `predictive-model`.

**3. Parameters of the system against parameters of the molecule.**  The
right axis (the row, point 2).  Ethanol + water at 101 325 Pa, live run of
`props/compare/compare_vle_etoh_water`, read through the reader of
`four-ways-mixture` (`validation[].aad`, status ok, 12/12 points):

| model | pair parameters used | AAD T_bubble, K | AAD y_ethanol |
|---|---|---|---|
| ideal | 0 | 5.496 | 0.0874 |
| UNIFAC | 0 (groups) | 0.228 | 0.00527 |
| Wilson | 2, this pair | 0.142 | 0.00545 |
| NRTL | 3, this pair | 0.107 | 0.00752 |

and COSMO-SAC, golden `cosmo_score aad 0.960700879438` K of
`props/molecular/cosmoSAC03_ethanol_water_predictive` (11 points, the other
data set, named in the row).  What the reader takes: the step from no
information to group information is 5.5 K to 0.23 K; the step from groups to
a fitted pair is 0.23 K to 0.11 K; and the order of the last three CHANGES
with the property (NRTL is first in T and last in y).  Marks
`{@unifac|...}`, `{@nrtl|...}`, `{@wilson-equation|...}`, `{@cosmo-sac|...}`.

**4. What one parameter buys.**  Propene + propane, Laurance and Swift 1972,
seven isotherms.  `props/compare/olefins01_propane_propene_laurance1972`
(k_ij = 0; the log says "predictive-degraded", `CubicEoS.cpp:993`): bubble
pressure AAD 0.32 to 0.47 % (SRK) and 0.58 to 1.22 % (PR) on the first five
isotherms read in the scratch log.  `olefins03_..._kij_fit_...`, golden:
`kij_srk aad_heldout_pct 0.372`, `kij_pr aad_heldout_pct 0.266`, 27 points
held out of 36, verdict `validated`; fitted on the relative volatility
instead, `kij_srk_alpha aad_heldout_alpha_rel 0.00190`.  The page's point,
with the numbers: on the bubble pressure the fitted k_ij of SRK buys almost
nothing; the decision of a C3 splitter is the relative volatility, and the
parameter is worth fitting to THAT.  Bad news inside the step: the k_ij = 0
AADs are log lines, not golden rows (the goldens of `olefins01` are point
counts); request N2.  Marks `{@relative-volatility|...}`,
`{@fenske-equation|...}`.

**5. Importantly wrong (the half of the sentence that is forgotten).**
(a) NEW case K0a, liquid and gas density from three equations of state
against the reference equation of the same fluid.  Measured (scratch,
section 10; deviations designer's arithmetic, N1):

| fluid, state | reference rho, kg/m3 | SRK | PR | PC-SAFT |
|---|---|---|---|---|
| CH4 gas, 300 K, 10 bar | 6.5415 | -0.0 % | +0.5 % | +0.1 % |
| CO2 gas, 310 K, 10 bar | 17.878 | -0.0 % | +0.5 % | no parameters |
| water vapour, 450 K, 1 bar | 0.48458 | -0.1 % | -0.1 % | -0.0 % |
| CH4 liquid, 120 K, 10 bar | 410.80 | -0.6 % | **+12.2 %** | +0.2 % |
| CO2 liquid, 280 K, 60 bar | 904.68 | **-13.2 %** | -2.0 % | no parameters |
| water liquid, 298.15 K, 1 bar | 997.05 | **-24.2 %** | **-14.9 %** | -7.5 % |
| water liquid, 600 K, 150 bar | 659.41 | -32.9 % | -24.2 % | +4.0 % |

Three things on one table: every model has the right limit at low pressure
(all within 0.5 %: the ideal gas is the limit all of them were built to
keep); "the second cubic fixed the liquid density" holds for CO2 and fails
for methane, on the engine's own numbers; and two parameters more (water's
association) take the liquid of water from -24 % to -7.5 %, still not a
density to size a pump with.  The engine's own answer for a unit is neither:
`liquidProperty::evaluate` (the run prints "liquid density ... by
referenceEquation.IAPWS95").  (b) Golden rows of
`props/compare/unifacDortmund02_butanol_water_gamma_infinity`: original
UNIFAC at 25 C gives `gamma_nButanol 54.1`, `gamma_2Butanol 54.2`,
`gamma_2Methyl1Propanol 54.2`; the Dortmund form gives `gamma_nButanol 41.9`
and `gamma_2Methyl1Propanol 41.9`.  A model that counts groups gives one
number to two molecules made of the same groups.  That is a statement of
logic read off the rows; no accuracy is claimed (item 5 of section 0).
Marks `{@equation-of-state|...}`, `{@unifac|...}`.

**6. The more rigorous is not always the nearer.**  Same case K0a, one more
state: water at 650 K and 230 bar, above the record's critical temperature
(647.14 K).  Reference: one density root, 388.49 kg/m3 (the log says
"supercritical").  SRK -34.6 %, PR -29.2 %; PC-SAFT still has TWO roots
there (`v_molar 1.45906e-04`, `v_molar_liq 3.04966e-05`: 123.5 and
590.7 kg/m3, -68 % and +52 %, designer's arithmetic).  The model with the
most physics in it is the furthest, and it answers with a liquid and a
vapour where the fluid has one phase.  Near the critical point at 310 K and
80 bar CO2 the cubics do well (SRK -5.4 %, PR +0.7 %), which the existing
header of `compare_eos_co2` states with a typed "~0.49" and no reference
run (request N4).  Mark `{@critical-point|...}`; `leadsTo` C656 step 8,
which reads the same rows.

**7. The cost of calculation.**  Recorded (K0b, a fixture written by
`bin/curate/c666_model_cost.py` from native runs made alone; not a golden,
time is not a property of the model): the bubble-point scan of ethanol +
water at 3 and at 2001 points per model.  Measured under load (item 4):
ideal, Wilson, NRTL, UNIFAC 20 to 45 microseconds per point, not separated;
COSMO-SAC about 0.19 s per point; associating PC-SAFT more than a minute
for one point.  Shown as a log bar of ratios to NRTL (chart, `dataviz`
skill), with the sentence that carries the engineering: a recycle evaluates
its K-values tens of thousands of times (the engine's own count on the
acetic plant, BRAIN's Speed row, read from its source by the builder or the
sentence stays out).  Mark `{@logarithmic-scale|...}`.

**8. The range of the data against the range of use.**  Golden rows of
`props/electrolyte/davies01_band_edge` (NaCl, `gamma_Na` under Davies beside
Pitzer-HMW, the same rows `electrolyte-models` owns):

| m, mol/kg | Davies | Pitzer-HMW | ratio (page arithmetic) |
|---|---|---|---|
| 0.05 | 0.821203 | 0.820867 | 1.000 |
| 0.5 | 0.733248 | 0.681197 | 1.076 |
| 1.0 | 0.790679 | 0.657172 | 1.203 |
| 2.0 | 1.01683 | 0.668596 | 1.521 |
| 6.0 | 3.59623 | 0.990763 | 3.630 |

One parameter-free law is exact where it was derived and a factor 3.6 off
six units further.  The step links, and does not repeat, `fitted-model-
limits` (extrapolation of a fitted pair), `electrolyte-temperature` (a pair
outside its window) and `how-do-we-know-k` (A and E_a fitted over a narrow
range).  Homes: `validity-range` (D4).  Mark `{@pitzer-equations|...}`.

**9. Equipment correlations are models too.**  No new run; three links with
one number each, read from the neighbours' generated tables (M-4):
`packingCorrelationsTable.json` (effective area: one correlation 74.1 % low
against one laboratory, another 7.5 %; a film error of about +100 % hidden
by the product k_L a); `columnCaseStudyTable.json` (the shortcut REFUSES the
full feed, key `shortcutRefusal`; the stage-by-stage column gives the
distillate key at 0.9243 against the plant's 0.9192, rows `x_D_LK` and the
`anchor` row); `equilibrium-or-rate-based` (efficiency, HETP, rate-based: by
link only).  The sentence: the hierarchy shortcut / equilibrium stage / rate
based is the same scale, and the shortcut survives because it starts the
next one.

**10. The decision sets the complexity.**  Two engine pairs with opposite
outcomes, both owned by C656 and read here through its facts module:
the exchanger `steady/heat/hxWorkflow2_rate_designed` with the tube side on
Gnielinski and on Dittus-Boelter (`Nu_tube` 416.6 and 357.8, 14 % apart;
`Q_kW` 1888.4 and 1847.1, 2.2 % apart): the decision does not feel the
model; and the decanter `vlle01_waterButanol` with its UNIQUAC pair scaled
(butanol-rich product 41.23, 46.15, 54.61, 78.75 and 0 kmol/h for scale 1,
0.9, 0.8, 0.7, 0.5): the decision is the model.  The step asks the reader
which of the two would be worth a week of laboratory work, before showing
the numbers (prediction first, as `thermo-experiments` does).

**11. Where development pays.**  The advice step, each line tied to an
exhibit of the page or to a gap the tree states: parameters for the
predictive families (6 PC-SAFT records; 1 k_ij record per cubic), predictive
models WITH an error bar (step 3: 0.23 K and 0.96 K without one), cheaper
evaluation of the profile models (step 7), mixed-solvent electrolytes,
solids, membrane fouling and bioprocess kinetics (named as open, with the
BRAIN rows that say so linked in the design, not on the page), and hybrids
in which the balances are imposed and only the closure is fitted (`leadsTo`
C656: what the balances guarantee whatever the closure).  One sentence
names, with references in `lessonReferences.json`, the lineage the engine
does not run (item 8).  No count is typed; every number is a mark back to a
step.

**12. Before choosing: seven questions.**  A RECALL step in the form of
`orders-of-magnitude` step 12: the questions shown, the exhibits hidden
until asked.  Which decision, and how sensitive is it (10)?  Which
parameters does the model ask and which exist (2)?  What do the missing
ones cost to measure (3, 4)?  Is the state inside the range of the data
(8)?  Does the model keep the limits that are certain (5)?  Where is it
importantly wrong (5, 6)?  What does it cost inside the loop (7)?

### Charts

C1 the appetite table as bars on a log axis (records held, per family).
C2 AAD against number of pair parameters (step 3), four points and the
COSMO-SAC point with its data set marked.  C3 deviation of density by state
and model (step 5), a small-multiples dot plot, zero line drawn.  C4 cost
ratios on a log bar (step 7).  C5 Davies and Pitzer against molality, log x
(step 8).  All by the `dataviz` skill; no colour carries a verdict.

### Quiz (six) and problems (four)

Quiz keys computed from the facts module, never typed: which family holds
the fewest component records (2); the order of three models by AAD in T and
in y (3); the sign of the PR deviation for liquid methane (5); how many
density roots PC-SAFT returns for water at 650 K, 230 bar (6); the molality
at which Davies leaves 10 % (8); which of two decisions feels the model
(10).  Problems, each with a worked solution on engine rows: P1 a pair
missing from the catalogue: UNIFAC now or a week of VLE, on the numbers of
step 3 and a tolerance on the distillate; P2 a splitter whose relative
volatility moves by the held-out AAD of step 4: the change in minimum
stages through `{@fenske-equation|...}` (page arithmetic on golden rows);
P3 a pump sized on a cubic's liquid density of water (step 5): the error in
head and power; P4 a brine at 4 mol/kg handed to Davies: what the engine's
advisory says and what to run instead.

## 3. The engine can and cannot (measured)

| the page needs | today | how |
|---|---|---|
| AAD of four activity models against measured points | YES, live | `compare_vle_etoh_water`, `validation[].aad` |
| the same for COSMO-SAC | YES, golden, other data set | `cosmoSAC03`, `cosmo_score aad` |
| held-out AAD of a fitted k_ij | YES, golden | `olefins03` |
| AAD with k_ij = 0 | log only | N2 |
| liquid volume from SRK, PR, PC-SAFT | YES, `v_molar_liq`, `Z_liquid` in the result JSON | new case K0a |
| reference density | YES, `referenceEoS` `rho` | K0a |
| density on one basis | NO | N1 (C665) |
| PC-SAFT on CO2 or any of 654 other records | REFUSED by name | exhibit of step 2 |
| per-component parameter counts | NO generator | `model_appetite.py` (builder) |
| run time per model | not printed by the engine | recorded fixture K0b |
| Wilson in a two-liquid package | not run | R0 |
| measured gamma at infinite dilution | not in the tree | stays out |

## 4. Homes of concepts

Checked against `generated/conceptLinks.json` (118 concepts).  Already
homed and only MARKED here: `equation-of-state` (two-roots), `critical-
point` (pure-fluid-states), `nrtl`, `uniquac`, `wilson-equation` (local-
composition), `unifac`, `cosmo-sac`, `pitzer-equations`, `relative-
volatility`, `fenske-equation` (fug), `effective-interfacial-area`,
`hetp`, `arrhenius-law`, `tangent-plane-distance`, `logarithmic-scale`,
`balance-closure`.

New homes, by `defines` (D4; card text is the builder's, one sentence, no
"you"):

| id | home step | why here |
|---|---|---|
| `model-parameter` | 1 | a number a model needs that is not a state variable; no chapter defines it |
| `pair-parameter` | 2 | terms: binary interaction parameter, k_ij; used in 20+ chapters, homed nowhere |
| `predictive-model` | 2 | a model whose parameters belong to molecules or groups, not to the system |
| `validity-range` | 8 | the range of the data a parameter was fitted on; terms: fit window, extrapolation |
| `average-absolute-deviation` | NOT here | home is `four-ways-mixture` step 10, which explains it and declares nothing: slice K2 adds the `defines` there |

`identifiability` stays unhomed: its home is `least-squares`, and this
chapter mentions it once by link (rule L4 of `conceptLinks.test.ts`).

## 5. Slices

Each about 60 tool calls, Sonnet, own worktree, section 0 of
`docs/architecture/edutools-builder-brief.md` first.

* **R0 (reviewer, Fable or Opus, no code).**  Challenge this design against
  the code: re-run section 10 ALONE on the laptop; run Wilson in a
  `gammaGamma` package and UNIQUAC on the twelve points; confirm the three
  refusal sentences and their exit codes; confirm `v_molar_liq` is a
  recordable diag; decide D3 and D5.  Acceptance: a section 12 in this file.
* **K0a (cases).**  `props/compare/eosLadder01_water_methane_against_
  reference` (SRK, PR, PC-SAFT by per-operation `thermo {}` override; seven
  states of section 10; `referenceEoS` IAPWS95 and SetzmannWagner1991 at the
  same states) and `eosLadder02_co2_cubics_against_reference` (SRK, PR,
  SpanWagner1996).  `choupo-record` skill first; goldens through
  `bin/runTests --record`; README numbers marked to rows; no result number
  in a header.  Acceptance: both cases green, `check_readme_numbers`,
  `case_manifest --check`, catalogue row "read by".  NOT blocked by N1.
* **K0b (generators).**  `bin/curate/model_appetite.py` (counts) and
  `bin/curate/c666_model_cost.py` (recorded timings: three repeats, alone,
  machine and commit written in the JSON), both with `--check`, rows in
  `generated_artefacts.py` and `REUSE.toml`.  Acceptance: `--check` green;
  the counts equal `gen_brain_facts.py` where both count the same thing.
* **K1 (chapter, steps 1 to 4 and 7 to 9, 12).**  `choosingAModel{Lesson,
  Facts}.ts`, `ChoosingAModelTool.tsx`, registry, workspace, tree (D2),
  tests; `status: "planned"` until K2 lands if N1 is not in.  Acceptance: the
  four documentation items of CLAUDE.md §3 (Theory Guide `\subsection` with
  `\label{sec:choosing-a-model}`, the Theory link, EduTools Guide section +
  catalogue + `docs/ai`, PDFs by the architect), the gates and tests of the
  builder brief section 4, `choosingAModelOneNumber.test.ts`.
* **K2 (steps 5, 6, 10, 11; needs N1 and C656 slice L0).**  The density
  table through the engine's M; the two pairs of step 10 through C656's
  facts module; `defines` of `average-absolute-deviation` in
  `four-ways-mixture`; quiz and problems; BRAIN "WHAT CHANGED LAST" with a
  WEAK line; BACKLOG row progress.

Order: R0, then K0a and K0b in parallel, K1, K2.  C656's L0 before K2.

## 6. Requests to Main (engine lane; none is built by this design)

| id | request | blocks |
|---|---|---|
| N1 | a molar-mass key in `propertyPoint` (request N1 of C665, unchanged) | steps 5, 6 |
| N2 | `olefins01`: record the AAD rows the log already prints (`validation[].aad`) as goldens | step 4 reads a log line |
| N3 | `compare_vle_etoh_water`: a COSMO-SAC and a UNIQUAC curve against the same twelve points | item 6; costs 5 s of run time per record |
| N4 | `compare_eos_co2`: its header types "NIST ~0.49" and has no reference run; add `referenceEoS SpanWagner1996` at the same states or drop the number (`check_header_numbers`) | none; a defect the design found |
| N5 | PC-SAFT refuses a package for a component at zero mole fraction; say in the refusal that the component is LOADED, or allow it when the composition never touches it | none; the sentence the page quotes |
| N6 | associating PC-SAFT mixture: more than a minute per bubble point; measure where the time goes | none; a speed defect, BRAIN's Speed row |

## 7. Risks

* The chapter reads eight other chapters' numbers; a re-record in any of
  them moves it.  That is the intent (M-4), and the one-number test is what
  makes it safe.
* The advice step (11) is the only one with no number of its own; it is
  where "philosophy" can return.  Every line carries a mark to an exhibit or
  it is cut in review.
* Timings invite a table of seconds.  The page shows ratios and names the
  machine.

## 8. What stays out

The timeline of models; models the engine does not run; machine-learning
models (named once in step 11 as a hybrid inside imposed balances, no
exhibit); any accuracy claim for the predictive models beyond the two AADs;
prices of laboratory work (the row's "VLE in days, a pilot column in
months" is a statement with no source in the tree: it stays out until a
reference is in `~/Choupo-Literature`); kinetics (owned by `how-do-we-know-
k` and `reactor-ladder`, linked in step 8); the dryer example of the row's
point (4) (no engine pair shows it; the exchanger and the decanter do).

## 9. Decisions (the architect's; R0 may overturn with evidence)

* D1 one chapter.  D2 its place (branch 9, `regression-validation`).
* D3 the history is one sentence with references, not a step.
* D4 four new homes; `average-absolute-deviation` goes to `four-ways-
  mixture`.
* D5 the tool id `choosing-a-model` and the label "Model choice" (the node
  `electrolyte-model-choice` is a node id, not a tool id; no clash in
  `registry.ts`).
* D6 steps 6 and 10 share their runs with C656; C656 owns the cases, this
  chapter reads them.

## 10. The measurement, reproducible

All with `CHOUPO_HOME=/home/user/choupo`, binaries of commit 41360cebb,
scratch copies under the session scratchpad, 2026-12-19, load average 13 to
15 (timings only are affected).

* **Activity models.**  Copy of `props/compare/compare_vle_etoh_water`, run
  unchanged: the eight AAD lines of step 3 (`txy_ideal T_bubble : AAD
  5.49583 K (12/12 pts)` ...).  Timing: the same copy with ONE
  `propertyScan1D` (`x[ethanol]` 0 to 1, `T_bubble y_eq_ethanol`) per run and
  the model by `thermo { equilibrium { liquid { activityModel { ... } } } }`,
  n = 3 and n = 2001, best of three: ideal 0.0369 / 0.0919 s, Wilson 0.0523
  / 0.1239, NRTL 0.0677 / 0.1094, UNIFAC 0.0770 / 0.1620.  COSMO-SAC: copy
  of `cosmoSAC03_ethanol_water_predictive`, the same operation on the case's
  package, n = 3 and 401: 0.512 / 77.53 s.
* **Equations of state.**  `components ( CH4 water )` (and a second copy
  with `( CO2 )`), base package ideal; per state three `propertyPoint` with
  `thermo { equilibrium { formulation phiPhi; equationOfState { model SRK |
  PengRobinson | PCSAFT; } } }`, `properties ( Z v_molar )`, and one
  `referenceEoS` with `state { T; p; }`.  Raw results (m3/mol; reference in
  kg/m3):

  | state | SRK | PR | PC-SAFT | reference |
  |---|---|---|---|---|
  | CH4 300 K 10 bar (`v_molar`) | 2.45360e-03 | 2.44093e-03 | 2.44878e-03 | 6.541543674 |
  | CH4 195 K 50 bar (`v_molar`) | 1.42759e-04 | 1.33626e-04 | 1.34267e-04 | 114.9424383 |
  | CH4 120 K 10 bar (`v_molar_liq`) | 3.92967e-05 | 3.48131e-05 | 3.89902e-05 | 410.7981499 |
  | water 450 K 1 bar (`v_molar`) | 3.72315e-02 | 3.72230e-02 | 3.71916e-02 | 0.4845841105 |
  | water 298.15 K 1 bar (`v_molar_liq`) | 2.38400e-05 | 2.12296e-05 | 1.95393e-05 | 997.047039 |
  | water 600 K 150 bar (`v_molar_liq`) | 4.07362e-05 | 3.60438e-05 | 2.62815e-05 | 659.4071942 |
  | water 650 K 230 bar | 7.08875e-05 | 6.55267e-05 | 1.45906e-04 and 3.04966e-05 | 388.4927387 |
  | CO2 310 K 10 bar (`v_molar`) | 2.46273e-03 | 2.44974e-03 | refused | 17.87776397 |
  | CO2 310 K 80 bar (`v_molar`) | 1.41982e-04 | 1.33306e-04 | refused | 327.7116995 |
  | CO2 280 K 60 bar (`v_molar_liq`) | 5.60185e-05 | 4.96436e-05 | refused | 904.6781745 |

  The 28 operations of the first copy ran in 0.74 s.
* **PC-SAFT mixture.**  `steady/flash/flash20_ethanol_water_pcsaft`
  unchanged: exit 0 after 89.3 s.  One `propertyPoint` (351 K, 1.01325 bar,
  x = 0.5, `T_bubble y_eq_ethanol`) on its package: `T_bubble 352.132`,
  `y_eq_ethanol 0.6115`, more than 60 s.  A 3-point scan: 78.3 s.
* **k_ij.**  `olefins01` and `olefins03` unchanged, 0.11 s and 1.53 s.
* **Counts.**  `ls data/standards/parameters/<model> | wc -l`; `grep -l -E
  "^pcsaft|^cosmo|^ +unifac |^ +unifacDortmund |^ *Tc |^ *uniquac"` over
  `data/standards/components/*.dat`.

## 11. Review (the designer's own, against the code, 2026-12-19)

* Every refusal sentence quoted was produced by a run of this session and
  its source line found by `grep` (`PCSAFT.cpp:63`, `CubicEoS.cpp:993`); the
  Wilson sentence was produced by a run and its source line NOT located.
* The AADs of step 3 were read from the run's result JSON
  (`validation[].aad[].aadAbs`), the same field `FourWaysMixtureTool.tsx`
  reads (`:228`); the one-number rule is therefore checkable.
* Step 5's deviations depend on three molar masses typed by the designer;
  the raw volumes and densities in section 10 do not.
* The count "544 records with Tc" came from a line-anchored `grep`; a record
  that declares Tc inside a block is not counted.  The generator of K0b
  parses records; the numbers in the table of step 2 are provisional, and
  the table says so.
* The design claims the ranking of step 3 changes with the property; it is
  true of T against y on these twelve points and is NOT claimed for any
  other data set (M-3).
* Not checked: that `check_lesson_typed_numbers` accepts the page-arithmetic
  ratios of step 8 without a registered row; that the WASM engine runs the
  two refusals of step 2 (the native one does); that the associating PC-SAFT
  time is not an artefact of the machine's load (N6 asks).
* The design names no product of another vendor and types no engine number
  into a rule; the numbers in sections 2 and 10 are evidence for the
  builder, to be re-read from rows, never copied into a lesson file.

## Independent review (2026-12-19)

Reviewer: Opus, independent of the designer, on `c47cf47795` (EduTools
branch merged per section 0 of the builder brief).  Re-runs on scratch copies
under `/tmp/claude-0/s/399902235431/scratchpad/rev/` with the primary
binaries (banner commit 41360cebb), machine load 18 to 23 on 4 cores: nothing
was timed.  Re-run: `compare_vle_etoh_water` (unchanged), the designer's
`eos2` copy (water, CH4), a CO2 PC-SAFT copy, `vlle01` with Wilson,
`davies01_band_edge`.

### Confirmed against the code

* Citations: `PCSAFT.cpp` throws at line 62 (the message spans 62-66; ":63"
  is inside it); `CubicEoS.cpp:991-994` (the "predictive-degraded" message);
  `fourWaysMixtureLesson.ts:347-353` "Selection of a model"; `reactorLadderLesson.ts:267`;
  `fittedModelLimitsLesson.ts:153, :185`; `electrolyteModelsLesson.ts:313`;
  `electrolyteSideBySideLesson.ts:119`; `FourWaysMixtureTool.tsx:228`.  The
  Wilson sentence the designer could not locate is `src/thermo/PairByName.H:169`.
* The eight AADs of step 3 reproduce to every printed digit (log lines
  `txy_* : AAD ...`), and they are GOLDEN rows of the case already
  (`expected`, kind `aad`, `etoh_water_1atm txy_*.{T_bubble,y_eq_ethanol}.aadAbs`).
  COSMO-SAC `cosmo_score aad 0.960700879438` golden: confirmed.
* "6 of 660 components carry a pcsaft block": confirmed (CH4, ethanol,
  nButane, nHexane, propane, water; 660 `.dat`).  The other counts of the
  step-2 table reproduce with the designer's grep: Tc 544 (anchored and
  unanchored give the same 544), omega 544, uniquac 446, unifac 427,
  Dortmund 44, cosmo 370; parameter folders SRK 1, PengRobinson 1, LKP 131;
  Helmholtz records 5.
* PC-SAFT refusal: reproduced word for word, with CO2 at ZERO mole fraction
  (op on pure CH4, CO2 only loaded): `PCSAFT: component 'CO2' carries no
  pcsaft { m; sigma; epsilonK; } block ...`.  `runCase` exit 1 (the design
  quotes no exit code for it; the Wilson refusal is exit 2: reproduced,
  `Wilson pair 'nButanol-water' is held by NO level of the cascade`).
* Section 10's raw volumes reproduce to all six printed digits; the
  deviations of step 5 and 6 reproduce with the typed M (-0.6/+12.2/+0.2 %
  CH4 liquid; -24.2/-14.9/-7.5 % water liquid; +4.0 % PC-SAFT at 600 K;
  -34.6 %, -68.2 % and +52.1 % at 650 K).  `referenceEoS` prints `nRoots` as a
  diagnostic (1 at 650 K / 230 bar, and 2 for water at 450 K / 1 bar), and
  `v_molar_liq`/`Z_liquid` are diagnostics only when the EoS has a liquid
  root (`PropertyPoint.cpp:188-192`): recordable as golden rows.
* Davies/Pitzer rows of step 8: present in `davies01_band_edge/expected`;
  for NaCl `gamma_Na == gamma_Cl` in both models (so equal to gamma_pm by
  the convention `ionic-solutions` states).  The advisory text, from the run:
  "Davies activity at I = 0.50 mol/kg -- beyond its ~0.5 mol/kg trust range;
  speciation and SI are INDICATIVE (use Pitzer for quantitative work)".

### S1 (blocks building)

None for K0a/K0b.  K1 is blocked by S2-1 and S2-2 below only in the sense
that its step list must be re-cut first.

### S2 (must be corrected in a slice)

1. **Step 4's "bad news" and request N2 are wrong: the k_ij = 0 AADs ARE
   golden rows.**  `olefins01_propane_propene_laurance1972/expected` holds
   `aad pxy_{srk,pr}_{100..160}F.P_bubble.aadRelPct` for all seven isotherms
   (SRK 0.32 to 0.55 %, PR 0.28 to 1.22 %), recorded since `41c5c1d3a4`
   (C456).  Drop N2; step 4 reads goldens.  But the comparison it draws is
   not on one data set (rule M-3): the k_ij = 0 numbers are per-isotherm AADs
   over all points; the fitted ones (`olefins03 kij_srk aad_heldout_pct
   0.372`) are over the 27 held-out points.  And the step's punchline ("worth
   fitting to the relative volatility") has no k_ij = 0 baseline on alpha:
   `olefins03` has `kij_srk_alpha aad_heldout_alpha_rel 0.00190` and no
   alpha deviation at k_ij = 0.  The builder adds, in K0a, one op scoring
   k_ij = 0 on the same held-out points, in P and in alpha, or the step
   claims only what the rows show.
2. **The step-8 exhibit compares a model with a model, and its owner is
   misnamed.**  No file under `gui/src` reads `davies01_band_edge` (grep);
   `electrolyte-models` computes its own Davies runs by speciation, MEAN
   coefficients, to I = 2 (`gui/src/case/electrolyteModels.ts`, `DAVIES_I_MAX
   = 2`) and scores them against MEASURED Hamer & Wu tables
   (`bromley_gamma_hamer_wu/constant/experiments`).  So (a) M-4's pair
   "the Davies and Pitzer coefficients (electrolyte-models)" does not exist
   and `choosingAModelOneNumber.test.ts` has nothing to hold; (b) "a factor
   3.6 off" is off PITZER-HMW, not off a measurement (the case's own README:
   "weaker than an independent measurement and said so").  Either read the
   measured rows through `electrolyte-models`' reader (Davies against Hamer &
   Wu, the "gives" cell of rule M-1 requires a measured or reference value),
   or keep davies01 and say on the page that Pitzer-HMW stands in, held to
   Hamer & Wu for NaCl at +0.03 % (`pitzer_gamma_hamer_wu/expected` header
   line 67).
3. **The neighbours the row tells the brief to read are not in the
   overlap census (section 0 item 7).**  BACKLOG C666 names
   PropertyTrust, CorrelationSimplicity, LocalComposition, CosmoSacTheory,
   PcSaftTheory, OpenMolecularTools; the design greps none of them.  What
   they already hold: `local-composition` step 6 PROVES Wilson gives one
   liquid for every pair (the row's "Wilson 1964, sem duas fases líquidas"),
   step 7 "Pair without parameters" (the cascade and the neutral
   substitution, i.e. the exact mechanism behind step 2's refusal), step 8
   "Choice of model" (fitted vs predictive, extrapolation in composition,
   temperature and property); `cosmo-sac-theory` "Accuracy relative to a
   fitted model" (on `cosmoSAC03`, the same golden as step 3);
   `pc-saft-theory` "Pressure, density roots" and the limit "Pure-fluid
   anchors" ("a reproduced pure liquid density does not validate a mixture
   equilibrium"); `property-trust` "Gibbs-Duhem equation" and the Herington
   area test (the row's "limites certos ... Gibbs-Duhem").  Step 2 must
   link `local-composition` step 7 instead of re-explaining the refusal;
   step 5 must link `pc-saft-theory`'s roots; R0's "run Wilson in a
   gammaGamma package" is answered by `local-composition` step 6 (analytic)
   and needs no run (and cannot run on `vlle01`: no Wilson pair at any level).
4. **Two items of Vítor's row are dropped without a decision.**  Point (3)
   "identifiabilidade (A e Ea; alfa do NRTL fixo em 0,3)" and "limites
   certos (gás ideal a P->0, Gibbs-Duhem)".  The tree has the exhibits:
   `database-to-parameters` holds alpha at 0.30 in its regression
   (`databaseToParametersLesson.ts:187`); `property-trust` carries the
   Gibbs-Duhem residual.  Section 4 says `identifiability` "stays unhomed:
   its home is least-squares": it is not a concept at all in
   `generated/conceptLinks.json` (118 concepts; absent).  Either add one
   line each to step 12's questions with a link, or write in section 8 why
   they stay out.
5. **Home `validity-range` collides with `fitted-model-limits`.**  Its
   proposed terms include "extrapolation", which occurs in 24 lesson files
   (L4 debt) and is the subject of two steps of `fitted-model-limits`
   ("Extrapolation in composition", "Extrapolation in temperature") that the
   design itself says step 8 must not repeat.  The home belongs in
   `fitted-model-limits` (one `defines` there, as K2 does for
   `average-absolute-deviation` in `four-ways-mixture`, whose step 10 is
   indeed titled "Average absolute deviation"); step 8 marks it.  Terms
   without "extrapolation".
6. **Densities without N1: what waits and what does not.**  Waits for the
   molar-mass key: every percentage of step 5's table, step 6's -34.6/-29.2
   and -68/+52 %, quiz item "sign of the PR deviation for liquid methane",
   problem P3.  Can be posed now on quantities printed on one basis: (a)
   step 6's centre, the root count (`referenceEoS` diagnostic `nRoots` = 1
   against PC-SAFT's two volumes, `v_molar` 1.45906e-04 and `v_molar_liq`
   3.04966e-05, both in m3/mol); (b) the low-pressure limit as `Z` of the
   three EoS (0.9940 to 0.9951 for water at 450 K, printed) and, for the
   reference, its dimensionless `phi` beside exp((H_R - T S_R)/RT) of
   `propertyPoint` (both printed; one `page` function), no M needed; (c) the
   ordering of the EoS among themselves on the liquid (ratios of
   `v_molar_liq`, one basis).  Note for N1: `catalogueLookup` already prints
   a record's `MW` in its card (`CatalogueLookup.cpp:760`), but as card text,
   not as a diagnostic; N1 stays the clean route.
7. **The timings: what survives and how to record them.**  The designer's
   machine was this 4-core container at load 13 to 15 (not the 10-core
   laptop the section calls it).  Wall time of separate processes at
   varying load gives no ratio between the four classical models; what
   survives is the ORDER of magnitude of COSMO-SAC (10^3 to 10^4 over
   UNIFAC) and of the associating PC-SAFT mixture (tens of seconds or more
   per bubble point).  The engine prints no evaluation counter on the
   bubble-point path (`BubblePoint` carries `iterations`,
   `src/unitOperations/saturation/BubblePoint.H:153`, and
   `PropertyEvaluator.cpp:418-422` discards it); the only counters printed
   are the stability test's ("6 ln-gamma + 6 derivative evaluations") and
   the column's residual evaluations.  Proposal for K0b: record
   (i) a deterministic COUNT per model, by request N7 to Main: a
   `n_gamma_evals` / `n_lnphi_evals` diagnostic per operation (a counter in
   the package, printed like `TransportBench`'s `n_evaluated_mu`), which a
   golden can pin; and (ii) a COST PER EVALUATION measured as instructions,
   not seconds: `valgrind --tool=callgrind` (installed here) or
   `perf stat -e instructions:u` on the laptop, on a 3-point and a 401-point
   scan, the difference divided by 398; instruction counts are insensitive
   to load and reproducible to well under 1 %.  The page then shows
   count x cost as a ratio to NRTL, with the commit; no seconds.
8. **`propertyPoint`'s `v_molar` for a liquid state is a vapour root, also
   for CH4 at 120 K / 10 bar** (`Z = 0.597922`, `v_molar 5.96568e-04`
   beside `v_molar_liq 3.92967e-05`): rule M-5 is right and K0a's README
   must say which key each golden row is.

### S3 (nits)

* "the second cubic fixed the liquid density ... fails for methane" rests on
  one state (120 K, 10 bar); say "at this state".
* Step 9's packing AADs (74.1, 7.5 %) are computed by the neighbour's facts
  function from `packingCorrelationsTable.json`, not stored in it; M-4 reads
  them through that function.
* Step 3's AADs need not be "live" to be one number: the goldens exist;
  live is fine, the test can hold page = golden.
* `vlle01`'s butanol-rich golden is `F 0.0114525507776` kmol/s; step 10's
  41.23 kmol/h is a unit conversion in one `page` function.
* The PC-SAFT refusal message names the component but not that it is only
  loaded (N5 stands).

### Architect's decisions needed

* N2 withdrawn (S2-1); a k_ij = 0 op on the held-out points in K0a, yes or no.
* Step 8: Davies against measured (via `electrolyte-models`' data) or
  against Pitzer-HMW with the stand-in said (S2-2).
* `validity-range` homed in `fitted-model-limits` (S2-5).
* N7 (evaluation counter) to Main, and instruction counts instead of wall
  time for K0b (S2-7).
* Whether identifiability and the certain limits enter step 12 or section 8
  (S2-4).

## Architect's decisions on the review (2026-12-19)

1. N2 is dropped (the k_ij = 0 AADs are golden rows already).  Step 4 compares
   like with like (the same points for both AADs) and K0a adds the k_ij = 0
   baseline on the relative volatility.
2. Step 8 says what it is: one MODEL against another (Davies over Pitzer-HMW),
   never "off a measurement"; the measured score of Davies is linked to
   `electrolyte-models` (Hamer and Wu), not restated.
3. The chapter LINKS what its neighbours already hold (`local-composition`:
   Wilson has one liquid, a pair without parameters, choice of model;
   `pc-saft-theory`: density roots; `cosmo-sac-theory`: accuracy against a
   fitted model; `property-trust`: Gibbs-Duhem) and keeps only the weighing.
4. Vítor's two items come back: identifiability (A against E_a; NRTL alpha held
   at 0.30, read from `database-to-parameters`) and the certain limits (the
   ideal gas as P -> 0 through Z of the runs; Gibbs-Duhem by link).  A home
   `identifiability` is defined HERE.
5. `validity-range` is homed in `fitted-model-limits`, term "validity range"
   only (not "extrapolation").
6. What waits for the molar-mass key is every density percentage of steps 5-6,
   the PR-sign quiz item and problem P3; K1/K2 ship the root count, the
   low-pressure limit through Z and the EoS-to-EoS ratios of `v_molar_liq`.
7. NO wall time on the page.  Cost is the ratio of instruction counts to NRTL
   on a recorded run (`c666_model_cost.py`, callgrind or perf where present;
   if neither tool runs in the builder's container the cost row shows the two
   orders of magnitude that survive load, COSMO-SAC and associating PC-SAFT,
   as "recorded on a loaded machine", and nothing finer).  N7 (an
   evaluation-count diagnostic) goes to Main.
8. K0a's README names, for each golden row, which key it is (`v_molar_liq`
   for a liquid: `v_molar` is the vapour root).

Order: K0a || K0b; K1; K2 (after C656's L0).
