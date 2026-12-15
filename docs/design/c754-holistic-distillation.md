# C754 -- the synthesis chapter of Distillation: one industrial column followed through every decision

Design, 2026-12-15 (designer; not yet reviewed).  Request (Vítor, 12-15): "a
holistic distillation chapter with hyperlinks to everything we have done; the
student would at once see the whole of what the engineer is supposed to know."
Architect's decision (BACKLOG.tsv, row C754): not an index; ONE engine case
followed from data to operation, each paragraph with that case's numbers and
concept marks to the home of every concept it uses.

Every engine or GUI fact below carries its `file:line`.  Numbers quoted from a
golden are "as pinned", not re-run here (no native build in this worktree).

## 0. Bad news first

1. **No single shipped case prints every decision.**  The best column
   (`column14_klemola_c4_splitter`) prints the separation, the duties, the
   utilities and the closure, and nothing about diameter, height or cost: its
   `operation` block has no `hydraulics` (flowsheetDict:509-528) and its
   postDict has only `references` and `views` (postDict:33, :51).  Slice S0
   adds them to the case; that is case text, not engine work.
2. **The engine cannot price the plant's trays.**  The plant has two-pass
   valve trays (docs/design/klemola-c4-splitter-reference-case.md:42); the
   engine refuses anything but `trayType sieve`
   (src/unitOperations/distillation/TrayHydraulics.cpp:180-182).  The chapter
   shows a sieve-tray preliminary diameter beside the built 2.9 m (record :40)
   and SAYS it is a different tray.  Valve trays are an engine request (R1).
3. **Four of the twelve decisions have no engine number for this column
   today**: the tray efficiency is an input (measured 1.191, flowsheetDict:528),
   never predicted (record :164-168); no column dynamics exist (BRAIN, row
   "Dynamic, control, batch"; columnControlLesson.ts:259); no flowsheet case
   relieves (overpressureLesson.ts:780-787); no vapour-recompression case
   exists (grep over `tutorials/`, 12-15: none).  The chapter states each
   absence in the step and in a limit; it fakes none.
4. **About thirty concepts the chapter must link have no home.**  The
   generated index has 96 concepts (generated/conceptLinks.json,
   `conceptCount`); of the Distillation branch only `degrees-of-freedom`,
   `relative-volatility`, `fenske-equation`, `composition-pinch` and `hetp`
   are homed (columnSystemLesson.ts:213, fugLesson.ts:113/:160/:222,
   equilibriumOrRateBasedLesson.ts:226).  Reflux ratio, minimum reflux,
   Murphree efficiency, flooding, constant molar overflow have none.  The
   homes are made first, in their own chapters (section 4, slices H1-H2), and
   each new home costs marks in every chapter that mentions its terms (rule
   L4, gui/tests/conceptLinks.test.ts:207-231).  This is the largest part of
   the work, and it is the part that answers the request ("hyperlinks to
   everything").
5. **Step 7 (trays or packing, efficiency) waits for C753 part 2** (BACKLOG.tsv, C754 depends on C753).

## 1. The case: `steady/distillation/column14_klemola_c4_splitter`

**Chosen: the industrial i-butane/n-butane fractionator of Klemola & Ilme
(1996), 74 real trays, 2.9 m, run on its measured specification.**

Why this one:

* It is the one column in the tree held to a measured plant: two `anchor`
  rows, distillate i-butane 0.919174 and bottoms n-butane 0.979722 at 1e-2
  (expected:52-53), on the full MESH (flowsheetDict:509).  At each decision
  the page can put the plant's answer beside the engine's: 74 trays, 2.9 m,
  0.600 m spacing (record :40, :49), measured efficiencies (record :91-93),
  boiler duty 10.240 MW (expected:116).
* Its numbers force the decisions instead of illustrating them.  A close-
  boiling pair gives 75 stages and R = 11.44 (flowsheetDict:517, :522), hence
  9.76 MW of reboiler duty for 142 kmol/h of distillate (expected:10); the
  pressure 658.6 kPa (flowsheetDict:519) puts the top at 319.77 K, which
  cooling water can condense (expected, rows `T_top`,
  `cooling.coolingWater.*`); the reflux is subcooled by 26.4 K and the run
  splits the condenser duty into condensing and subcooling (expected, rows
  `refluxSubcooling_K`, `Q_condenserCondensing_kW`,
  `Q_condenserSubcooling_kW`); the whole profile spans 15.3 K over 74 trays,
  which is what makes temperature control hard and a heat pump attractive.
* The thermodynamic decision is real: gamma-phi with UNIFAC and SRK at
  6.6 bar (constant/thermoPhysPropDict:75-89), the paper's own choice.
* A sibling already isolates one decision: `column15_klemola_ideal_trays` is
  the same column with `murphreeEfficiency 1.0` and nothing else changed
  (column15 flowsheetDict:14, :143).

Why not the others:

* **MTBE (`column19/20`)**: reactive, compared to a simulation and not to a
  plant (BRAIN, Distillation row); the reaction would own half the chapter,
  and steps 3, 5 and 8 have no shortcut, no efficiency and no simple control
  count for a reactive column.
* **The benzene/toluene family** (`column02/06/09/10/17`, `shortcut01`,
  `still01`): everything exists, but it is the example of five chapters
  already (McCabeTool, FugShortcutTool, FeedStageTool, ColumnControlTool,
  RayleighTool read it), it is ideal, and it has no plant.  A synthesis on it
  repeats the chapters it should connect.
* **Ethanol/water (`column21`)**: it is `column-design`'s case
  (ColumnDesignTool.tsx; columnDesignLesson.ts:551-556); reuse would be
  duplicate explanation (risk 1).

**"One case" means one column.**  Primary run: `column14`.  Witness runs are
the SAME column with one declared change, and the page says which run each
number comes from:

| run | what differs | status |
|---|---|---|
| `column14_klemola_c4_splitter` | nothing: the measured specification | shipped; S0 adds `hydraulics`, `sizing`, `costing` |
| `column15_klemola_ideal_trays` | `murphreeEfficiency 1.0` | shipped |
| `shortcut02_klemola_c4_splitter` | unit `shortcutColumn` on the same feed and pressure, recoveries from the MEASURED products (record, Table 2) | new, S0 (form of `shortcut01_benzene_toluene`) |
| two damaged copies of `column14` | one specification made impossible each | built on the page by `applyBreak` (ProcessFormulationTool.tsx:38), not shipped |

### 1.1 What the runs print today, by decision

| decision | printed today (run, row) | not printed |
|---|---|---|
| model and data | package gammaPhi/UNIFAC/SRK (thermoPhysPropDict:75-89); property sources (constant/propertyManifest); per-stage stability certificate `stagesUnstable 0`, `tpdMin 0` (expected) | relative volatility of the keys along the column (shortcut02 will print `alpha_LK_HK`, as shortcut01 does) |
| specification | `D`, `R`, `nStages`, `feedStage`, `P`, `refluxTemperature` (flowsheetDict:517-523); `nFeeds`, `nSideDraws` | -- |
| shortcut | nothing for this column | `N_min`, `R_min`, `N_theoretical`, `feed_stage`, `theta` (shortcut02; rows as shortcut01/expected:8-14) |
| rigorous | `x_D_LK 0.92434`, `x_B_HK 0.98248`, both products' compositions, `T_top`, `T_bottom`, internal streams `overhead`, `reflux`, `boilup`, `sumpLiquid`, `boilupRatio 6.225`, `refluxInternalToExternal 1.222` (expected) | -- |
| efficiency | `murphreeEfficiency 1.191` as input; column15 at 1.0 gives `x_D_LK 0.92367` (column15/expected:21) | a predicted efficiency (R2) |
| hydraulics, diameter, height | nothing | `diameter`, `diameter_rectifying/_stripping`, `floodApproach_max`, `floodStage`, `dP_column_kPa`, `downcomerBackup_max_mm`, `weepingStages`, `nTrays` once the block exists (ColumnHydraulicsPass.cpp:72-107); height and shell from `sizing` (src/postProcessing/sizing/ColumnSize.cpp; form of column21 postDict:21-75) |
| cost | utilities: steam 4.466 kg/s and 421.7 EUR/h, cooling water 242.9 kg/s and 14.6 EUR/h (expected, `utility` rows) | bare-module cost of shell, trays, condenser, reboiler, drum (`costing { method Turton; }`, column21 postDict:78-85) |
| energy | `Q_reboiler_kW 9762.2`, `Q_condenser_kW -10153.0`, the global energy closure `residual_kW 0` on 19 915 kW (expected, `boundary` rows) | a heat-pumped variant (R4) |
| control | the stage temperature profile (postDict:197-213, views `profile`) | any dynamic response (R5) |
| relief | the condenser duty and the overhead flow, which are the cooling-failure load (overpressureLesson.ts:277-288) | a sized valve on this column (R3) |
| diagnosis | the failure classifier's four causes exist in the engine (ColumnDiagnosis.H:79-86) | which damage of column14 produces which cause: MEASURED in S0 |

### 1.2 Requests to Main (engine lane; none built by this design, none faked on the page)

* **R1  Valve trays and two-pass trays in `TrayHydraulics`.**  Evidence: (Vítor, 2026-12-15: the Main session is already working on valve trays; step 8 reads them when they land, and keeps the sieve wording until then.)
  TrayHydraulics.cpp:180-182 refuses; the plant's geometry is transcribed and
  "used by nothing" (record :170-172).  Until then step 8 shows a sieve tray
  and says so.
* **R2  A predicted tray efficiency for a multicomponent column with a feed.**
  Known (C329 part 2; record :164-168).  Step 7 shows the measured input.
* **R3  `reliefValve` sizing item fed by a column's overhead.**  The sizer
  exists (src/postProcessing/sizing/ReliefValveSize.cpp;
  EquipmentSize.cpp:114); whether it accepts a `distillationColumn` as its
  protected item was NOT measured here.  S0 measures; if it does not, step 11
  shows the load only (two engine numbers) and hands to `overpressure`.
* **R4  A vapour-recompression (heat-pumped) column case.**  None exists.
  Step 9 names the option and gives no number for it.
* **R5  Column dynamics.**  Not built (BRAIN; C205).  Step 10 is steady state.
* **R6  `hydraulics` in DESIGN and RATING mode in one run.**  The block sizes
  a diameter when none is declared and rates when one is (column09 against
  column10: `diameter 1.03; // GIVEN: this is a RATING`).  The page would
  want both for this column (the sieve design diameter, and the flood
  approach at the built 2.9 m).  Not requested as urgent: S0 declares design
  mode; the rating is named as absent.
* **R7  A reflux sweep of column14 at fixed purities** (the cost curve of
  this column).  Each point is a design specification over a 6.5 s solve
  (BRAIN, Distillation row).  Out of scope: step 6 shows the operating point
  and hands to `column-design` for the curve.

## 2. The chapter

**Tool id `column-case-study`; label "Case study"; title "One column, every
decision: an industrial butane splitter".**  Files:
`columnCaseStudyLesson.ts`, `columnCaseStudyFacts.ts`,
`ColumnCaseStudyTool.tsx`, tests `columnCaseStudy.test.ts` and
`columnCaseStudyOneNumber.test.ts`, fixture under `gui/tests/fixtures/`.
Skeleton: `lessonDocument.tsx` (LessonDocument, LessonBlock, LessonDoc), the
form of ProcessFormulationTool.tsx:32-48.

House rules (docs/design/c747-entry-chapters.md:133-166, adapted: this is a
synthesis, not an entry):

* **K-1  It defines nothing.**  No step or limit carries `defines`.  A test
  holds it (`defines` count of the tool = 0).  A concept it needs and that has
  no home is homed elsewhere first (section 4) or is not named.
* **K-2  A step is a decision, not a method.**  Each step has four parts and
  no more: the question, the numbers of this column, what the plant did, and
  one `leadsTo` to the chapter that derives it.  No derivation, no `formula`
  that a home prints (rule D2, conceptLinks.test.ts:406), no title equal to a
  concept's name, term or home title (rule D1, :399).  Body at most about 120
  words; the chapter is 12 steps and reads in fifteen minutes.
* **K-3  E-4, zero physics in TypeScript.**  Every number is a field of one
  of the runs of section 1, read by `columnCaseStudyFacts.ts`.  Page
  arithmetic is declared, each in the limit "Arithmetic of the page", and is
  only: a ratio or difference of two engine numbers, or of an engine number
  and a transcribed plant number.  The plant numbers are read from the case's
  own `constant/reference/*.csv` and its `references` block (postDict:33),
  never typed in the lesson (`check_lesson_typed_numbers`).
* **K-4  E-5, one quantity one value.**  The reboiler duty, the reflux ratio,
  the stage count and the diameter each appear in several steps: one field,
  one reader; the one-number test lists every repeated number.
* **K-5  At most one mark of a concept per step, none of a step's own**
  (rule L5, :193); every term of another chapter's concept is marked at or
  before its first mention (L4, :207).  The first mention in the whole
  chapter carries the mark; later steps may repeat a mark where the reader
  lands by `&step=`.
* **K-6  Live if it is fast.**  S0 measures the WASM time of column14 (6.5 s
  native, BRAIN).  At or under 10 s for the page's runs: live, as
  process-formulation.  Above: the page reads a table written once from the
  engine's outputs by `bin/curate/c754_case_study_table.py` (the precedent
  and its limit: columnDesignLesson.ts:551-556), a test holds the table equal
  to the case's golden rows, and a button runs column14 in the browser.

### 2.1 Steps

Marks are listed by concept id.  **Bold** ids have no home today (section 4).
"Hands to" is the step's `leadsTo` (tool, and the step title where one is
named; L7, conceptLinks.test.ts:237).

| n | title (a decision) | question | this column's numbers (run) | marks | hands to |
|---|---|---|---|---|---|
| 1 | The separation asked and whether distillation can do it | Two isomers 11.7 K apart: is a column the answer, and where must the products land? | feed and product compositions and flows, both overall balances closed (column14, `stream` rows, `boundary` rows); plant products (reference csv) | `system-boundary`, `component-balance`, `balance-closure`, `relative-volatility`, `azeotrope` (none here: said), **`key-components`** | `column-system` > "Products and the overall balances" |
| 2 | Thermodynamic model and pressure | Which model prices K at 6.6 bar, and why 6.6 bar? | the package as declared (thermoPhysPropDict:75-89); `T_top`, `T_bottom`; coolant and steam levels (utility rows); stability certificate | `k-value`, `activity-coefficient`, `unifac`, `equation-of-state`, `fugacity`, `vapour-pressure`, `bubble-point`, `dew-point`, `tangent-plane-distance`, **`utility-level`** | `mixture-equilibrium` > "Two ways to write the fugacity of the liquid"; `column-design` > "Column pressure and the condenser coolant" (named in the body) |
| 3 | What is fixed and what is left to choose | How many numbers does the engineer set, and which two did the plant set? | the specification as declared: stages, feed stage, pressure, D, R, reflux temperature (flowsheetDict:517-523) | `degrees-of-freedom`, `stream-specification`, `phase-rule`, **`reflux-ratio`**, `subcooling` | `column-system` > "Degrees of freedom and the specifications" |
| 4 | A first estimate before any stage is solved | How many stages and how much reflux, at least? | `N_min`, `R_min`, `N_theoretical`, `feed_stage` (shortcut02) beside 75 stages, R 11.44, feed stage 37 (column14); R/R_min as page arithmetic | `fenske-equation`, `composition-pinch`, **`minimum-reflux`**, **`gilliland-correlation`**, **`constant-molar-overflow`** | `fug` > "Comparison with a stage-by-stage column" |
| 5 | Stage by stage: what the estimate cannot see | What does the rigorous column add? | products and profile of column14; the subcooled reflux: external 11.44, internal/external 1.222, condenser duty split; `boilupRatio`; the two anchors against the plant | `operating-line`, `newton-method`, `jacobian`, `latent-heat`, **`mesh-equations`**, **`feed-condition`**, **`optimum-feed-stage`** | `glass-column` (the same kind of solution seen from inside); `feed-stage` named |
| 6 | Reflux against stages: where the money is | Why R = 11.44 and 74 trays, not fewer trays and more steam? | steam and cooling-water cost per hour (utility rows); bare-module cost of the five items (S0, `costing`); R/R_min from step 4 | **`total-annual-cost`**, **`bare-module-cost`**, `reflux-ratio` | `column-design` > "Annual cost and the optimum reflux"; `plant-cost` named |
| 7 | Trays or packing, and how real a stage is | 74 trays are how many equilibrium stages? | Murphree 1.191 measured, an input (flowsheetDict:528); column15 at 1.0: `x_D_LK` 0.92367 against 0.92434; the paper's overall 118.9 % and point 81.6 % (reference); why trays here (said, from C753 part 2's table) | **`murphree-efficiency`**, **`overall-efficiency`**, **`point-efficiency`**, `hetp`, `two-film-model`, **`rate-based-model`** | `equilibrium-or-rate-based` > "Murphree vapour efficiency" |
| 8 | Diameter and height | How wide, how tall? | `diameter`, per-section diameters, `floodApproach_max`, `floodStage`, `dP_column_kPa`, `downcomerBackup_max_mm`, `weepingStages` (column14 after S0, sieve tray, stated) beside the built 2.9 m and 0.600 m; height from `sizing` | **`flooding`**, **`weeping`**, **`downcomer-backup`**, **`tray-spacing`** | `column-design` > "Column diameter from flooding" |
| 9 | The two duties and what could supply them | 9.76 MW in at 335 K, 10.15 MW out at 320 K: must both be bought? | both duties, the energy closure, the steam and water flows; the 15.3 K between them (page arithmetic); the plant's 10.240 MW, a comparison and not an anchor (expected:116) | `heat-pinch`, `log-mean-difference`, `overall-heat-transfer-coefficient`, **`grand-composite-curve`**, **`exergy`** | `pinch-composite` > "Grand composite curve and the placement of utilities"; `utilities-heat-quality` > "Heat pumps" (utilitiesHeatLesson.ts:283) and `what-is-exergy` named |
| 10 | Holding the products: control | Which flows hold pressure, levels and the two compositions, and where does the thermometer go? | the stage temperature profile of column14 and its steepest tray, by the slope function `column-control` already uses on column02; R and `boilupRatio` as the measure of how large L and V are against D and B | `degrees-of-freedom` (not marked twice: mark is in step 3; here **`control-structure`**, **`sensing-tray`**, `time-constant`) | `column-control` > "Choice of the temperature-sensing tray" |
| 11 | When the cooling fails: relief | What must the relief device pass? | the overhead vapour flow and the condensing duty of column14 (rows `overhead F`, `Q_condenserCondensing_kW`); their ratio, the heat removed per kmol condensed, as page arithmetic | **`relieving-rate`**, **`set-pressure`**, `critical-point` only if the relieving state is discussed (it is not: omit) | `overpressure` > "Cooling or reflux failure" (registry.ts:2184) |
| 12 | A column that does not converge or does not perform | The run fails, or the plant misses purity: what is asked first? | two damaged copies of column14, each stopped by the engine with its own message printed verbatim, and the cause the classifier names (ColumnDiagnosis.H:79-86); the plant's own imbalance on the minor keys (BRAIN, Distillation row) as the example of data that cannot all be true | `balance-closure` (marked in step 1; here **`data-reconciliation`**), `tear-stream` not used | `fault-diagnosis` > "Balance residuals" |
| 13 | What changes for another column | Batch, an azeotrope, a train of columns, a packed bed, a reactive column | no new run: one line per variant saying which decision above changes, reusing `COLUMN_VARIANTS` (columnSystemLesson.ts:260) by import, not by copy | **`residue-curve`**, **`distillation-boundary`**, **`rayleigh-equation`**, **`column-sequence`**, `speciation` | `rayleigh`, `residue-curves`, `column-network`, `sour-water` |

Thirteen rows: the request's "shortcut then rigorous" is two steps (4, 5)
because each has its own run, and its "trays or packing" and "hydraulics"
are 7 and 8.  A bold id that section 4 leaves without a home (`weeping`,
`downcomer-backup`, `tray-spacing`, `mesh-equations`) is written as plain
text, unmarked.  If the reviewer wants twelve, 12
folds into the limits as "what the page did not survive".

Step 12's damages are chosen in S0 by measurement, not here.  Candidates: a
distillate rate above the feed's light content with the measured reflux (the
purity collapses: a result, not a refusal), a distillate rate above the feed
rate (expected cause `infeasibleSpecification`), and a feed stage outside the
column.  The page shows only refusals the engine actually prints.

### 2.2 Limits (six)

1. **Runs of the chapter**: which case each number is read from; live or
   recorded per K-6.
2. **Arithmetic of the page**: the complete list (R/R_min; the 15.3 K; the
   ratio duty/flow of step 11; the steepest slope; the differences from the
   plant).
3. **A sieve tray in place of a valve tray** (R1), and one pressure on every
   stage (ASSUMPTION A2, flowsheetDict:537).
4. **Efficiency is an input** (R2); what column15 does and does not show.
5. **No dynamics, no relief stream, no heat pump** (R3-R5).
6. **What the anchors certify**: the major split within 1 %; not the minor
   keys, not the duty, not the efficiency (BRAIN, "Validation overall").

### 2.3 Problems and quiz

Four open problems on NEW states of the same column, worked solution apart
(the form of columnSystemLesson.ts:359-388): (1) the distillate purity asked
is raised: which decisions reopen, in order; (2) the cooling water is 10 K
warmer: what moves first; (3) the feed doubles: read the flood approach and
say what limits; (4) the plant's four compositions and two flows do not close
a component balance: which are kept.  A quiz of five questions in the form
the siblings use (`lessonQuiz.ts`, as columnControlLesson.ts:39 and the `hetp`
question of C753 part 1), each answered by a relation between two numbers on
the page.

### 2.4 References

Klemola & Ilme 1996 (the case's primary; the record
docs/design/klemola-c4-splitter-reference-case.md is the transcription).
Every other reference belongs to the chapter a step hands to and is NOT
repeated here.  `check_lesson_references` holds the one record.

## 3. Placement

* `gui/src/ui/methods/curriculumTree.ts:407`: after `column-network`, add
  `{ tool: "column-case-study", label: "Case study", why: "One industrial
  column followed through every decision, each linked to the chapter that
  derives it." }`.  The node's `intro` (:392) says "Twelve chapters ...":
  reword without a count (CLAUDE.md §6: counts are generated, never copied).
  `entry` stays `column-system`.
* `column-control` stays in `seeAlso` (:409).
* **One link from the entry**: step 7 of `column-system` (columnSystemLesson.ts:239-244)
  gains `leadsTo: { tool: "column-case-study", step: "The separation asked
  and whether distillation can do it" }` and one sentence in its body ("the
  decisions of one column, in order, are followed in ...").  The table of
  variants is untouched.
* Registry entry (form of registry.ts:855-862): `level: "core"`,
  `kind: "construction"`, `origins: ["engine", "page", "assumption"]`,
  `theory: "sec:column-case-study"`.

## 4. Homes that do not exist, and where each goes

None is homed in the synthesis chapter (K-1).  A home is a `defines` on the
step that ALREADY explains the concept; where the builder finds the step does
not explain it (rule L8: a sentence of the home must name the concept,
conceptLinks.test.ts:256), the concept is dropped from the synthesis and
listed in the slice's report, not forced.

| concept id | proposed home (tool > step, file:line of the title) |
|---|---|
| `reflux-ratio` | `column-system` > "Reflux and the condenser" (columnSystemLesson.ts:93) |
| `boilup-ratio` | `column-system` > "Boil-up and the reboiler" (:118) |
| `constant-molar-overflow` | `mccabe` > "Constant molar overflow" (mccabeLesson.ts:111); the limits of the same title in mccabe, fug, ponchon, feed-stage become D1 rows or are retitled |
| `feed-condition` (q, q-line) | `mccabe` > "q-line and feed condition" (:196) |
| `minimum-reflux` | `mccabe` > "Minimum reflux and the pinch" (:316); `composition-pinch` stays in `fug` |
| `murphree-efficiency` | `equilibrium-or-rate-based` > "Murphree vapour efficiency" (equilibriumOrRateBasedLesson.ts:79); mccabe's step of nearly the same title (mccabeLesson.ts:368) is a D1 candidate |
| `overall-efficiency` | same tool > "Overall column efficiency" (:123) |
| `point-efficiency` | same tool > "Point efficiency of a tray from the two film resistances" (:171) |
| `rate-based-model` | same tool > "Rate-based model of a packed segment" (:276) |
| `key-components` | `fug` > "Key components and specification of the separation" (fugLesson.ts:64) |
| `gilliland-correlation` | `fug` > "Number of stages at an operating reflux ratio: the Gilliland correlation" (:274) |
| `optimum-feed-stage` | `feed-stage` > "Optimum feed stage on the McCabe-Thiele diagram" (feedStageLesson.ts:63); mccabe :276 is a D1 candidate |
| `flooding` | `column-design` > "Column diameter from flooding" (columnDesignLesson.ts:303) |
| `weeping`, `downcomer-backup`, `tray-spacing` | NO chapter explains them (column-design's limit "Sieve trays", :603, names them at most).  Not homed by this item: step 8 shows the engine's rows under their printed names with no mark; a hydraulics chapter is a new backlog item |
| `total-annual-cost` | `column-design` > "Annual cost and the optimum reflux" (:489); `pinch-composite` :261 is a D1 candidate |
| `bare-module-cost` | `plant-cost` > "Bare-module cost and the fixed capital of the engine" (plantCostLesson.ts:126) |
| `mesh-equations` | none of the twelve derives the MESH on a page (glass-column shows the solution, glassColumnLesson.ts:40-97).  Not homed by this item; step 5 names "the balances, equilibrium, summation and enthalpy equations of every stage" unmarked and cites the Theory Guide; a home is a new backlog item |
| `control-structure`, `sensing-tray` | `column-control` > "Control structures and their names" (columnControlLesson.ts:94), "Choice of the temperature-sensing tray" (:171) |
| `relieving-rate`, `set-pressure` | `overpressure` > "Governing scenario" (overpressureLesson.ts:150), "Operating, design, set and relieving pressure" (:342) |
| `grand-composite-curve` | `pinch-composite` > "Grand composite curve and the placement of utilities" (pinchLesson.ts:483) |
| `utility-level` | `utilities-heat-quality` > "Utility levels and the choice by temperature" (utilitiesHeatLesson.ts:95) |
| `exergy` | `what-is-exergy` (registry.ts:543): its steps were not read by this design; the builder of H2 names the step or drops the mark |
| `data-reconciliation` | `fault-diagnosis` > "Data reconciliation" (faultDiagnosisLesson.ts:184) |
| `residue-curve`, `distillation-boundary` | `residue-curves` > "Residue curve" (residueCurvesLesson.ts:67), "Distillation boundaries and regions" (:186); column-network :233 is a D1 candidate |
| `rayleigh-equation` | `rayleigh` > "Rayleigh equation" (rayleighLesson.ts:84) |
| `column-sequence` | `column-network` > "Number of sequences" (columnNetworkLesson.ts:66) |

Twenty-seven homes to make (18 in H1, 9 in H2, as listed in section 5; `boilup-ratio` and `column-sequence` included), four concepts deliberately left unmarked (`weeping`, `downcomer-backup`, `tray-spacing`, `mesh-equations`).  The
cost was NOT measured here: for each id the number of other chapters that
mention its terms (the count c747 reports per home, c747-entry-chapters.md
section 10) must be taken by the builder of H1 before starting, with
`bin/curate/concept_links.mjs`; terms that are common words (`flooding`,
`reflux`) need `not:` lists.

## 5. Slices

Order: review of this design (independent, Fable, against the code) -> S0 ->
H1 -> H2 -> K1 -> K2.  One lane; a slice starts from the branch after the
previous one is integrated (c747 section 3.3: two concept slices in parallel
collide in `conceptLinkDebt.tsv` and the generated files).  Each: Sonnet,
about 60 tool calls, own worktree, `bin/integrate --plan` read first.

**S0  The case made complete, and three measurements.**  Owns
`tutorials/steady/distillation/column14_klemola_c4_splitter/{system/flowsheetDict,system/postDict,expected}`,
new `tutorials/steady/distillation/shortcut02_klemola_c4_splitter/`,
`docs/tutorials-catalogue.md`, Tutorials Guide.
* Add `hydraulics { trayType sieve; traySpacing 0.600; weirHeight 0.051; ... }`
  in design mode (form: column09 flowsheetDict; spacing and weir from the
  record :49, :52; the rest declared as column09 declares them, each line
  saying it is a sieve stand-in); add `sizing` and `costing` to the postDict
  (form: column21 postDict:21-85) with design pressure above 658.6 kPa.
  Use the `choupo-record` skill before authoring.
* Acceptance: every EXISTING row of `expected` unchanged to the last digit
  (the hydraulics pass runs after the solution, ColumnPublish.cpp:987 -- to be
  confirmed by the run, and the slice STOPS and reports if any row moves);
  mass, element and energy closures held; new rows recorded by the architect;
  the header's "used by nothing" (record :170) and the case header updated.
* `shortcut02`: `shortcutColumn`, same feed file and thermo, recoveries from
  the measured products; golden; closures.
* Measure and report: (a) WASM time of column14 and of the page's runs
  (K-6); (b) for three damaged copies, the engine's exact message and cause;
  (c) whether `reliefValve` sizes from a column (R3).
* Reach: `--scope` the two cases and their closures; no `--gui`.

**H1  Homes inside the Distillation branch** (`reflux-ratio`, `boilup-ratio`,
`constant-molar-overflow`, `feed-condition`, `minimum-reflux`,
`murphree-efficiency`, `overall-efficiency`, `point-efficiency`,
`rate-based-model`, `key-components`, `gilliland-correlation`,
`optimum-feed-stage`, `flooding`, `total-annual-cost`, `residue-curve`,
`distillation-boundary`, `rayleigh-equation`, `column-sequence`).  Owns the
lesson modules of the twelve chapters, `gui/tests/conceptLinkDebt.tsv`,
`gui/tests/conceptDuplicateDebt.tsv`, the generated files.  After C753
part 2.  If the marks do not fit in 60 calls, the c747 rule applies: pin the
unreached neighbours as `debt`, report the count, and H1b deletes every one
before anything else starts.

**H2  Homes in the other branches** (`bare-module-cost`, `control-structure`,
`sensing-tray`, `relieving-rate`, `set-pressure`, `grand-composite-curve`,
`utility-level`, `exergy`, `data-reconciliation`).  Same acceptance.

Acceptance of H1 and H2: `gui/tests/conceptLinks.test.ts` green (L1-L8, D1,
D2) with both debt files exact; `CHOKIDAR_USEPOLLING=1 node
bin/curate/concept_links.mjs` and `python3 bin/curate/gen_ai_concepts.py`
run, `generated/conceptLinks.json` and `docs/ai/edutools-concepts.md`
committed; no prose of a home rewritten beyond the sentence L8 needs;
`bin/runTests --gui`.

**K1  The chapter, steps 1-7.**  Owns the three new files, the fixture,
`registry.ts`, `curriculumTree.ts`, `gui/src/case/modelDocs.ts` if the
Theory link needs it, the two tests.  Acceptance: K-1 to K-6; the tool
`status: "live"` only when K2 lands (until then not in the tree, so no
half chapter is reachable); tree tests (`gui/tests/curriculumTree.test.ts`,
`methodFamilies.test.ts`, `chapterOrder.test.ts`) green; no typed result
number (`check_lesson_typed_numbers`); every engine claim through a managed
citation.

**K2  Steps 8-13, limits, problems, quiz, the link from `column-system`, and
rule §3.**  Acceptance: the chapter live in the tree; `leadsTo` of every step
resolves (L7); concept links regenerated (both commands above); Theory Guide
`\section` with `\label{sec:column-case-study}` (what the chapter reads from
which run, the page arithmetic as equations, validity, the source); EduTools
Guide subsection; `docs/tutorials-catalogue.md` "read by" on column14,
column15, shortcut02; `docs/ai` entry and capability index regenerated;
BRAIN "WHAT CHANGED LAST" row with its WEAK list; `bin/runTests --gui`.
PDFs: rebuilt by the architect at integration.

Before "done": the architect lists what the reader SEES twice (CLAUDE.md §2,
one quantity one value): reboiler duty (steps 6, 9, GUI table of the case),
R (3, 4, 6), stages (3, 4, 7), diameter (8, plant), condenser duty (9, 11).

## 6. Risks

| risk | why | mitigation |
|---|---|---|
| Duplicate explanation with `column-system` and `column-design` | both already walk a column; column-design has ten steps on the same decisions (columnDesignLesson.ts:65-489) | K-1 and K-2: no `defines`, no formula of a home, titles are questions (D1), a different case from both (column36, column21), and the body budget; the reviewer reads the three chapters side by side |
| It becomes an index after all | thirteen steps each ending in a link | every step must show at least two numbers of this column and one plant number; a step that cannot (13 is the exception, by design) is cut |
| The homes cost more than the chapter | 23 homes x the chapters that mention each | measured before H1; common-word terms get `not:`; a home whose cost is out of proportion is dropped and its mark with it, reported |
| Editing the anchor case moves a pinned row | column14 is the one measured column | S0's first acceptance; fallback: the blocks go to a sibling `column14b_klemola_sizing` and the one-number test holds the shared rows equal |
| Sieve numbers read as the plant's trays | a diameter beside "2.9 m built" invites the comparison | the step and limit 3 say sieve; the difference is shown, not explained away; R1 open |
| Live runs too slow in the browser | 75 stages, full MESH, twice, plus copies | K-6 decided by S0's measurement |
| Step 7 before C753 part 2 | the "trays or packing" table is being written there | H1 and K1 start after it; K1 imports nothing from an unlanded module |
| Length | thirteen steps, six limits, problems, quiz | 120 words a step; target lesson module under 400 lines (the entries are 296-394, c747 E-7) |
| A reader takes the anchors for a validation of everything | "measured plant" is persuasive | limit 6 |

## 7. What stays out

A hydraulics chapter (weeping, downcomer backup, valve trays); a MESH
chapter; a dynamic column; a heat-pumped column; the reflux cost curve of
this column; a second case study (reactive or azeotropic).  Each is a
candidate backlog item named in the report, not part of C754.

## 8. Independent review (2026-12-15) and the architect's decisions

An independent reviewer read this design against the code (read-only; every
file:line above re-checked; the golden numbers match).  Verdict: proceed with
changes.  The decisions below SUPERSEDE sections 2-6 where they disagree.

S1, fixed before any slice:

1. **The shortcut refuses this feed.**  ShortcutColumn.cpp:198-220 refuses a
   non-key whose volatility lies between the keys; 1-butene (Tb 266.84 K) and
   isobutene (266.15 K) sit between i-butane (261.40 K) and n-butane
   (272.65 K).  Decision: S0b runs shortcut02 on the full feed first; if it is
   refused, step 4 shows the engine's refusal verbatim (it is a lesson in its
   own right) and the numbers come from a second witness whose feed lists the
   two butenes as removed, a named change the page states.  `refluxRatio
   11.440296`, not `refluxFactor`, and a test holds it equal to column14's.
   Recoveries are read from column14's engine products (the measured products
   do not close: 98.4 % against 99.3 %).
2. **The subcooled reflux is priced on cooling water that cannot reach it.**
   The reflux leaves at 291.65 K; the cooling water is supplied at 298.15 K
   (coolingWater.dat:21); the cross check of C539 reads only `decanterT_K`
   (UtilityAllocationReport.cpp:324-332).  New engine request **R8** for the
   Main session: extend the cross check to a subcooled reflux (or split the
   condenser into zones).  Until it lands, steps 2, 6 and 9 show condensing
   (about 8.33 MW near 320 K) and subcooling (1 821 kW) apart and say the
   subcooling needs a coolant colder than 18.5 C.
3. **Plant geometry and efficiencies are in no file the page may read.**  S0a
   adds `constant/reference/klemola1996_geometry_efficiency.csv` (diameter,
   spacing, trays, height, ideal trays, overall and point efficiency), cited,
   with its `references` entry in postDict.

S2 and S3, accepted:

4. **The sizing goes to a sibling, `column14b_klemola_sizing`**, by default:
   column14 stays the measured specification untouched.  The rows 14b shares
   with column14 are held equal by the one-number test.
5. Step 8 shows the diameter, the section diameters and the flood approach
   only, never the downcomer backup, weeping or pressure drop of the sieve
   stand-in, and says three things: a sieve tray in place of the built valve
   tray, one pass in place of two, a flood fraction chosen by the case.
   `downcomerAreaFraction` from the plant (0.86/6.61 m2).  Valve trays are
   with the Main session (R1); step 8 reads them when they land.
6. S0a reports every `[validity]` line; step 6 shows an EXTRAPOLATED cost
   as such.
7. R3 is answered from the code (ReliefValveSize.cpp:47, :58-60: only
   blockedOutlet and fire; coolingFailure refused by name).  Step 11 shows the
   overhead flow and the condensing duty as the load; R3 becomes "the
   coolingFailure scenario in ReliefValveSize".
8. No `exergy` mark (its chapter is not a *Lesson.ts); step 12 hands to the
   `data-reconciliation` chapter as well as fault-diagnosis.
9. **The new homes are split out** of C754 into their own item (homes of the
   Distillation branch, H1/H2).  C754 ships with marks to the homes that
   exist; rule L4 then marks the case study for free as each home lands.
   This removes the chain C753 part 2 -> H1 -> H2 -> K1.
10. **Step 13 is dropped** (one sentence hands back to column-system step 7).
   Steps 4, 6 and 8 become "engine against the built column", with no rule
   restated from column-design; step 7 is retitled.  The words freed go to
   what column-design lacks: plant data, an efficiency above 1, the subcooled
   reflux, heat integration, control, relief, diagnosis.
11. S0 is split: **S0a** = column14b + the reference CSV + golden + docs;
   **S0b** = shortcut02 (refusal and witness), WASM timings, damaged copies
   that refuse at the specification check (instant), a D > F copy recorded,
   not run live.
12. Feed condition and preheat, why two passes (the liquid load at R = 11.4),
   the pressure drop's effect on the bottom temperature, and turndown are
   named in their steps; startup in limit 5.
13. The 11.7 K is wrong (11.25 K by the records) and typed: read it from a
   property run or drop it.  Counts in the text are corrected to twelve
   steps.  Step 2 carries only the marks needed at first mention.  Step 11
   shows the overhead flow, not a latent heat computed in TypeScript.  K1
   registers the tool as not live.

Lane after the review: **S0a -> S0b -> K1 -> K2**, then the homes item.
Engine requests to the Main session: R1 (valve trays, in hand), R2, R4-R8.
