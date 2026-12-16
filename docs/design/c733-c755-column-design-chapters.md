# C755 and C733 -- two chapters: from ideal stages to hardware, and the packing correlations against measured points

Design, 2026-12-16 (designer; not yet reviewed).  Requests (Vítor, 12-15, relayed by
the Main session; BACKLOG.tsv rows C755, C733, C753): "How a column is designed: from
ideal stages to hardware, and how to choose the column and the absorber", with the
content order fixed by him (C755); and "is there an EduTool on all the correlations?"
(C733).  C753 part 2 (trays or packing) is folded into C755; C754 hands its step 7
to it (docs/design/c754-holistic-distillation.md:204, :406).

Read against the tree at `f7102cafd2` merged into the worktree (it contains main
`73b326c25c`, lote 36: C715 and C734).  Every engine or GUI fact carries its
`file:line`.  Numbers quoted from a golden are "as pinned", not re-run here (no native
build in this worktree).

## 0. Bad news first

1. **Three things the brief names are not in main.**  `git ls-tree origin/main
   tutorials/steady/absorption/` (12-16) lists `packedAbsorber01` to `05` and the six
   refusals `90`-`95`; there is no `packedAbsorber06` or `07`, no case that runs the
   Tontiwachwuthikul, Meisen and Lim column (the name appears only as "not yet held to"
   in `packedAbsorber05_CO2_NaOH_reactive/README.md:29`), and no design specification
   on a bed height: `packedAbsorber03` declares `height 4.0 m`
   (`system/flowsheetDict:30`) and has no `outerDict`.  Chapter A is designed on what
   exists; the three are requests R3-R5 and their steps say what is absent.
2. **The engine cannot evaluate a packing correlation at a measured point from a
   case.**  The numbers of `sec:packing-anchor`, `sec:packing-wang` and
   `sec:packing-hydraulics-anchor` are computed by a gate that compiles a test harness
   (`bin/curate/check_packing_anchor.py:177-199`: `g++ test/packing_anchor.cpp
   PackingRBF.cpp PackingBS.cpp`); the four `packingAnchor*` and `packingHydraulics01`
   cases print fluid properties only (`propertyPoint`, e.g.
   `tutorials/props/transport/packingAnchor01_mellapak250Y_valenz/system/propsDict`).
   Nothing a browser can run returns a_e, k_L, k_G at (L, u_G, T).  Chapter B's three
   central steps need engine request R1; until it lands they read a recorded table
   (section 3.3).
3. **No packed distillation column with a feed, and no packed tower in the sizer.**
   `packing {}` is read by `model totalReflux;` and `model rateBased;` only
   (`src/unitOperations/distillation/DistillationColumn.cpp:480-501`), and the
   rate-based column is a binary bed at total reflux
   (`src/unitOperations/distillation/RateBasedSegment.H:35`).  The column sizer has no packing (grep `packing` over
   `src/postProcessing/sizing/ColumnSize.cpp`: none).  "The same separation in trays
   and in packing, with height, diameter, pressure drop per stage and cost" (C753
   part 2) therefore cannot be shown for a column with products.  Chapter A compares
   pressure drop per theoretical stage on runs that exist and says they are not the
   same separation (R2).
4. **Spray tower, bubble column and venturi do not exist in the engine.**  The
   registered gas-liquid contactors are `absorber`, `stripper` and `packedAbsorber`
   (`src/unitOperations/UnitOperation.cpp:224-226`).  Part 4 of chapter A has engine
   numbers for two of five contactors; the other three rows are cited rules, marked
   as having no engine number.
5. **The literature folder is not in this environment** (`~/Choupo-Literature/INDEX.md`:
   no such file, 12-16).  No page of Perry, Kister, Treybal or Seader was read for this
   design.  Kister (1992) has no entry in the Theory Guide's bibliography at all
   (`grep bibitem docs/theoryGuide.tex`: `Perry9` :50437, `SeaderHR2016` :50715,
   `Treybal1980` :50733, `Danckwerts1970` :50426, `Levenspiel1999` :50387; no Kister).
   Section 5 lists every heuristic with the source that must be read before its row is
   written; a row whose page was not read is not written (slice S0).
6. **Three existing chapters now state something lote 36 made false or incomplete.**
   `transferUnitLesson.ts:325-327` ("its absorber unit counts theoretical stages by the
   Kremser method and carries no packed height"), `columnDesignLesson.ts:295-297`
   ("Packings exist in the engine as asset records ... outside the record") and
   `equilibriumOrRateBasedLesson.ts:653` ("The engine's rate-based column is a binary
   packed bed at total reflux", true of the column and silent on `packedAbsorber`).
   Fixed first, in slice F0, as a simple fix.

## 1. Decision (a): two chapters, and where each sits

**Two chapters.**  They answer different questions and read different runs: A is a
sequence of decisions on columns and absorbers (flowsheet cases); B judges
correlations against measurements (property-level evaluations and four bed runs).
Folding B into A would put a validation table in the middle of a workflow, and A is
already fourteen steps.

| | A (C755) | B (C733) |
|---|---|---|
| tool id | `stages-to-hardware` | `packing-correlations` |
| label | "Hardware" | "Packings" |
| title | "From ideal stages to hardware: how a column is designed, and how the column and the absorber are chosen" | "Mass transfer and hydraulics of packings: the correlations against measured points" |
| family (child) | Distillation, after `equilibrium-or-rate-based` (`curriculumTree.ts:404`) and before `residue-curves` | Absorption and extraction, after `one-flux-many-units` (`:422`) and before `hunter-nash` |
| also listed | `seeAlso` of Absorption and extraction (`:425`) | `seeAlso` of Distillation (`:408`) |
| Theory Guide | new `sec:stages-to-hardware` (the workflow and the two tables, with sources) | existing `sec:packing-anchor` (`theoryGuide.tex:47080`); no new section |

A tool is a child of at most one family (`gui/tests/curriculumTree.test.ts:119`), so
each chapter has one home family and a `seeAlso` in the other.  A sits after "Models"
because it uses the Murphree efficiency, the HETP and the rate-based model that
chapter explains, and before the azeotropic and network chapters, which are other
columns.  B sits after "Coefficients" because it turns the film coefficients of that
chapter into numbers for a packing.  Both family intros change ("Twelve chapters in a
handbook's order", `curriculumTree.ts:392`; `:416`): the count is written by the
builder from the children list, and C754's `column-case-study` is not assumed present.

**A stays one chapter**, as Vítor titled and ordered it, in four titled parts.  It is
built in two slices (parts 1-2, parts 3-4) so that part 4 can become a chapter of the
Absorption family later at no cost if he asks.

Alternatives rejected: (i) one chapter for everything (above); (ii) A split now into a
Distillation chapter and an "absorber choice" chapter (his order names one chapter;
the selection rules for a column and for an absorber share the film-control argument);
(iii) B as a section of `one-flux-many-units` (that chapter is page arithmetic on the
film model, `oneFluxManyUnitsLesson.ts:729-730` "Origin of the numbers"; B is engine
runs against measurements); (iv) the trays-or-packing table kept in `column-design`
step 5 (it has no engine number there and the request is for runs, not tables).

## 2. House rules for both (from c754 section 2 and c747, unchanged)

* **Zero physics in TypeScript.**  Every number is a field of a run or of a case file,
  read by `<chapter>Facts.ts`.  Page arithmetic is declared in a limit "Arithmetic of
  the page" and is only a ratio, difference or product of two engine numbers.  The two
  relations the page evaluates are named there: lambda = m G/L and the pressure drop
  per theoretical stage.
* **One quantity, one value.**  H_OG, the recovery, the flood fraction and the HETP
  each appear in several steps: one field, one reader, a one-number test per chapter.
* **A slider drives the engine, never a curve drawn by the page.**  The lambda slider
  of A step 11 changes the liquid flow of a live run; the page shows the engine's
  `H_OG`, `m` and the HETP it computes from them.
* **No formula a home prints** (rule D2, `gui/tests/conceptLinks.test.ts:406`): HETP =
  H_OG ln(lambda)/(lambda - 1) is printed in `equilibriumOrRateBasedLesson.ts` step 4
  (`:225`, the home of `hetp`) and derived in `transferUnitLesson.ts:275`.  A and B
  mark `{@hetp|HETP}` and show numbers; neither has it in a `formula` field.  No step
  title equals a concept's name or term (rule D1, `:399`).
* **A refusal is shown verbatim** from a live run, never paraphrased.
* **A heuristic row has three fields**: the rule, its source with page, and either the
  engine number that illustrates it or the words "no engine number".  No row without a
  read source (bad news 5).
* No product names of other simulators; packing trade names appear only as the record
  names the engine already ships (`data/standards/assets/`).

## 3. Chapter B (C733): `packing-correlations`

### 3.1 Runs

| run | what it is | status |
|---|---|---|
| `steady/absorption/packedAbsorber03_CO2_water_mellapak250Y` | CO2 into water, Mellapak 250Y, `effectiveArea Tsai; filmCoefficients Wang;` (`flowsheetDict:25-31`); `H_OG_CO2_m 0.5080`, `N_OG_CO2 7.873`, `recovery_CO2 0.9359`, `floodFraction_max 3.06e-4` (`expected:14, :17, :40, :35`) | shipped; live, with dictionary overrides of the two words at `:27-28` |
| `steady/distillation/ratebased05_billetSchultes_pall25_c6c7` and `ratebased06_onda_pall25_c6c7` | the same Pall-25 bed, two models: HETP 0.4659 against 0.3495 m, `aeOverAp_mean` 0.348 against 0.856, `holdup_mean` 0.0262 in both, `dP_bed_mbar_per_m` 1.820 against 1.815 (`expected`, rows of those names) | shipped; live if S0 measures it fast enough |
| `steady/distillation/packing01_schulz_0p10bar` and `packing03_schulz_delft_0p10bar` | the same structured bed, Rocha-Bravo-Fair against Delft (`packing01 flowsheetDict:84-88`); packing01: HETP 0.1606 m, `aeOverAp_mean` 0.646, `holdup_mean` 0.0406, `dP_bed_mbar_per_m` 1.371 | shipped |
| `steady/absorption/packedAbsorber92_refusal_packing_constants_missing`, `93_refusal_flooded_bed` | two refusals, printed verbatim | shipped |
| `props/transport/packingAnchor02_wang2015` (`constant/wang2015_appendixD.dat`), `packingHydraulics01_wang2015` (`constant/wang2015_appendixC.dat`), `packingAnchor01_mellapak250Y_valenz` | the MEASURED points, as case files | shipped; read as data |
| the engine at each measured point | a_e, k_L, k_G, h_L, dP/Z, flood | **does not exist as a run: R1** |

### 3.2 Steps (nine)

| n | title | what it shows (run, field) | marks | hands to |
|---|---|---|---|---|
| 1 | What a packed bed asks of a correlation | five numbers per cell: effective area, two film coefficients, holdup, pressure drop; the profile and KPIs of packedAbsorber03 (profile fields with prefixes `ae_`, `kx_`, `ky_`, and `holdup`; KPI `dP_bed_Pa`, `expected:30`; names in `PackedAbsorber.cpp`, exact fields listed by B1 from a run) | `two-film-model`, `mass-transfer-coefficient`, **`effective-interfacial-area`** (home here) | `one-flux-many-units` > "Film coefficients and their driving forces" |
| 2 | A packing as a record: measured geometry and fitted constants | `Mellapak-250Y.dat:44-48` (a_p 250, void 0.95, 45 deg, S, B) and what it lacks (`:29-33`: no element height, no C_L, C_V); live refusal of packedAbsorber92, verbatim | -- | Theory Guide `sec:packing-record` |
| 3 | Four models on the same bed | ratebased05 against ratebased06 (Billet-Schultes, Onda): the HETP differs by a third and the difference is the area (0.348 against 0.856 of a_p), holdup and pressure drop equal; packing01 against packing03 (Rocha-Bravo-Fair, Delft).  What each model needs from the record (`sec:packing-rbf`, `sec:packing-delft`, `sec:billetSchultes`, `sec:packing-onda`) | `hetp`, `reynolds-number`, `schmidt-number`, `sherwood-number` | `equilibrium-or-rate-based` > "HETP of a packed bed" |
| 4 | Effective area against two laboratories | per measured point (Valenz Table 2, ten points; Wang Table D.1): measured, model, deviation.  As pinned: Rocha-Bravo-Fair AAD 74.1 % on Valenz and 75.1 % on Wang, every point low; the Tsai area 7.5 % and 7.3 %; Billet-Schultes 63.0 % and 57.9 % on the two Super-Rings (`theoryGuide.tex:47110-47111, :47161-47163, :47215-47219`) | `effective-interfacial-area` (own: not marked) | -- |
| 5 | Liquid-film coefficient: two errors that cancelled | k_L of Rocha-Bravo-Fair 157.9 % above Wang's seven points; k_L a went from -49.2 % to +125.9 % when the area was corrected (`:47164-47169`, `:47215`); Wang's films 16.5 % in-sample and 25.0 % on the independent Valenz fit, -55 % at 2.5 m/h (`:47371-47376`) | `mass-transfer-coefficient` | `one-flux-many-units` > "Overall coefficients" |
| 6 | Gas-film coefficient | k_G: Rocha-Bravo-Fair 27.2 % below, Billet-Schultes 27.3 % above, Wang's law 2.5 % in-sample (`:47215-47227`); in-sample against independent, said per row | `chilton-colburn-analogy` only if the step uses it (builder decides on the text) | -- |
| 7 | Pressure drop, holdup and the flood point | Wang Appendix C: Rocha-Bravo-Fair holdup -37.0 %, flood 61.0 % late; the chart (`hydraulics GPDC;`) floods 5.3 % early and overstates the irrigated drop by 60 % (`:47266-47276, :47327-47337`); live: packedAbsorber93's refusal; packedAbsorber03 run with and without `hydraulics GPDC;` (`floodFraction_max` of both) | **`loading-and-flooding`** (home here: loading point, flood point, flooding fraction of a PACKING), **`packing-factor`** (home here) | chapter A step 10 |
| 8 | What the choice of correlation costs in bed height | packedAbsorber03 run four times live: `effectiveArea` RochaBravoFair or Tsai, `filmCoefficients` RochaBravoFair or Wang (overrides of `flowsheetDict:27-28`); `H_OG_CO2_m`, `N_OG_CO2`, `recovery_CO2` of each; page arithmetic: the ratio of H_OG to the shipped run's | `hetp` not needed; `overall-mass-transfer-coefficient` | `transfer-unit` > "Differential balance and the transfer unit" |
| 9 | Which law for which service | the windows as printed: Tsai (a_p 125-500 m2/m3, load 2.5-75 m/h, sigma 30-72 mN/m; `:47148-47150`), Wang (aqueous, structured 125-500, 45-70 deg; `:47367-47368`), GPDC (F_LV 0.005-5; `:47319`); the engine's advice (`:47336-47338`); the xylene bed where Wang's law is three times off (`:47369-47370`) | -- | chapter A step 10 |

Steps 4-6 are the request ("the models over the measured points").  Steps 3, 7 (live
part) and 8 work today.

### 3.3 Steps 4-7 before R1 lands

Decision: **B1 builds steps 1-3 and 7-9 on live runs; B2 builds steps 4-6 and the
measured half of 7 on R1.**  If R1 has not landed when B2 starts, B2 reads a table
written once by `bin/curate/c733_packing_points_table.py` from the harness the gate
already builds (per point: packing, model, quantity, L, u_G, T, measured, engine), a
test holds its AADs equal to the gate's pins (`check_packing_anchor.py:54-56`,
`check_packing_hydraulics.py`), and a limit "Recorded evaluation" says so (precedent:
`columnDesignLesson.ts:551-556`).  The measured values are read from the case files
(`wang2015_appendixD.dat`, `wang2015_appendixC.dat`) in both routes, never typed.
The page is registered `status: "live"` only when every step runs in the browser.

### 3.4 Homes B defines

`effective-interfacial-area` (terms: "effective interfacial area", "effective area of
a packing"), `loading-and-flooding` (terms: "loading point", "flood point of a
packing"), `packing-factor` (term: "packing factor").  Terms are kept narrow on
purpose: "holdup", "flooding" and "wetted area" alone appear in tray, fluidised-bed and
reactor chapters in other senses, and each term costs a mark in every chapter that
uses it (rule L4, `conceptLinks.test.ts:207`).  B1 counts mentions by grep before
declaring; a term with a second sense gets a `not` row instead of marks.  `liquid
holdup` and `f-factor` are written as plain text.

### 3.5 Limits (five) and problems

Limits: (1) "Recorded evaluation" if 3.3's fallback is used; (2) independence: which
comparisons are in-sample (Billet-Schultes constants, Wang's films on Wang's points,
the six constants of the chart) and which are not (Valenz for the area; Perry's F_P 66
for the flood), from `:47170-47174, :47233-47236, :47313-47316`; (3) the two declared
substitutions of the anchor (dilute NaOH priced as water; the SO2 diffusivity by
Fuller in the gate, `:47194-47200`); (4) what is not compared and why
(`:47290-47294`); (5) arithmetic of the page.  Problems (three, each a relation
between two numbers on the page): why k_L a looked better with the worse area; which
of two beds floods first by the chart; the bed height that restores a recovery when
the film law changes (read off step 8's four runs).

## 4. Chapter A (C755): `stages-to-hardware`

### 4.1 The separation followed through part 2

**Cyclohexane / n-heptane at 34 kPa: the column of `column37_yanagi_efficiency_fullMESH`.**
It is the one column with a feed whose tray efficiency the engine computes
(`flowsheetDict:33, :46-51`), its trays are a measured geometry (Yanagi and Sakata,
Table I; `:53-65`), and the same pair runs in the random-packing beds
`ratebased05/06_*_pall25_c6c7`.  Not column14 (it is C754's; its valve trays are
refused by the hydraulics, `TrayHydraulics.cpp:180-184`) and not column21 (it is
`column-design`'s; reuse would repeat that chapter).

Witness runs are the SAME column with one declared change each (case slice S1):

| run | change | reads |
|---|---|---|
| `column37_yanagi_efficiency_fullMESH` | none | `E_MV_mean 0.8461`, `E_MV_min 0.7411`, `E_MV_max 0.9756`, `efficiencyPasses 8`, `x_D_LK 0.9042`, `floodApproach_max 0.7172`, `dP_column_kPa 4.327`, `diameter_rectifying 1.071`, `diameter_stripping 1.136` (`expected`, rows of those names) |
| `shortcut03_c6c7_34kPa` (new) | unit `shortcutColumn`, same feed and pressure, recoveries from column37's products | `N_min`, `R_min`, `N_theoretical`, `feed_stage` (rows as `shortcut01/expected:8-14`) |
| `column37a` (new) | no `efficiency {}`, no `hydraulics {}` | ideal stages: `murphreeEfficiency` defaults to 1 (`ColumnSpec.cpp:100`); the hydraulics pass returns at once (`ColumnHydraulicsPass.cpp:50`) |
| `column37b` (new) | `hydraulics {}` without `diameter`, no `efficiency {}` | DESIGN mode: area from `floodFraction` (default 0.80, `TrayHydraulics.cpp:217`; `Anet = Qv/(floodFraction uFlood)`, `:387-388`), `diameterDesigned 1` |
| `column37c` (new) | `murphreeEfficiency` declared, equal to column37's `E_MV_mean` | one number in place of ten |

Whether these are shipped siblings or copies assembled on the page by `applyBreak`
(`ProcessFormulationTool.tsx:38`) is S1's measurement: shipped if a copy cannot be
made by removing or replacing lines, and always shipped for `shortcut03`.

### 4.2 Steps (fourteen, in Vítor's four parts)

| n | title | question | numbers (run) | marks | hands to |
|---|---|---|---|---|---|
| **Part 1** | | | | | |
| 1 | Unit by unit, and all stages at once | How is a flowsheet solved, and how is one column solved? | the unit order and the tear iterations of a flowsheet with a recycle around a column, beside the Newton iterations of the column inside it (S1 chooses the shipped case and the log lines; candidates in `column-network`'s cases) | `tear-stream`, `newton-method`, `jacobian` | `tear-streams`; `relaxation` |
| 2 | What the stage model asks for, and what it never asks | Which numbers must be given before a stage is solved? | column37a's `operation`: stages, feed stage, pressure and two specifications (`ColumnSpec.cpp:126, :426, :113, :246, :269`); it runs with no diameter and no tray; the block that is absent and the line that makes it optional (`ColumnHydraulicsPass.cpp:50`) | `degrees-of-freedom`, `stream-specification` | `column-system` > "Degrees of freedom and the specifications" |
| **Part 2** | | | | | |
| 3 | A stage count before any stage is solved | How many stages, how much reflux, at least? | shortcut03: `N_min`, `R_min`, `N_theoretical` beside column37's 11 stages and R = 5 (`flowsheetDict:39-41`) | `fenske-equation`, `composition-pinch`, `relative-volatility` | `fug` > "Comparison with a stage-by-stage column" |
| 4 | Ideal stages, stage by stage | What does the rigorous solve add to the estimate? | column37a: products, profile, duties | `operating-line`, `k-value` | `glass-column` |
| 5 | A diameter from a flood fraction | How wide, before any efficiency? | column37b: `diameter`, section diameters, `floodApproach_max`, `floodStage`; the same block with the built 1.2 m is a rating (column37: `diameterDesigned 0`) | **`design-and-rating`** (home here) | `column-design` > "Column diameter from flooding" |
| 6 | From ideal stages to real trays: one declared number | What does one efficiency for the whole column change? | column37c against column37a: `x_D_LK`; declared and computed are exclusive, the refusal quoted (`ColumnTrayEfficiency.cpp:55-58`) | -- (Murphree has no home yet: plain text, marked when the Distillation homes item lands) | `equilibrium-or-rate-based` > "Murphree vapour efficiency" |
| 7 | The efficiency computed from the tray | What must be known to predict it? | column37: ten efficiencies from 0.741 to 0.976, eight passes of the outer loop; what the block requires: tray geometry, a diameter (rating mode) and transport properties (`ColumnTrayEfficiency.cpp:88-96`); three models (`:74-77`); binary or a pseudo-binary of two keys (`:82-87`); why step 5 had to come first | `schmidt-number` | Theory Guide `sec:tray-efficiency-mesh`; `equilibrium-or-rate-based` > "Point efficiency of a tray from the two film resistances" |
| 8 | Packing instead of trays: a height and a diameter | What does a rate-based bed ask for that the stage model did not? | ratebased05: bed `height` and `diameter` declared; `HETP 0.4659`, `theoreticalStages_bed 6.44`; the absorber's packing block (`PackedAbsorber.cpp:257-264`, packedAbsorber03 `flowsheetDict:29-30`); said: the column bed is at total reflux, not column37's separation (R2) | `hetp` | `equilibrium-or-rate-based` > "Rate-based model of a packed segment"; Theory Guide `sec:packedAbsorber` |
| 9 | Meeting a purity: let the engine vary one number | Which declared number is released to meet the target? | column21's specification, shipped: R and D manipulated to meet two purities (`column21 flowsheetDict:32-36, :51-52`; `system/outerDict:15-18`); the bed height of a packed absorber for a recovery: R3 (case), shown when it exists | `degrees-of-freedom` (marked in step 2: not twice) | `column-design` > "Reflux ratio and number of stages" |
| **Part 3** | | | | | |
| 10 | Trays, random packing or structured packing | Which device for which service? | the table of section 5.1.  Engine numbers where they exist: pressure drop per theoretical stage of column37 (trays), ratebased05 (random) and packing01 (structured), each the product or quotient of two KPIs of ONE run (page arithmetic, declared); liquid load and holdup of packing01 (`uL_mean_m3_m2h 4.30`, `holdup_mean 0.0406`); the other rows cited, "no engine number" | `hetp`, `loading-and-flooding` (B's home) | chapter B step 7; `column-design` > "Trays or packing" becomes a pointer here (F0) |
| 11 | Why a catalogue HETP is not a constant | Can the stage count be multiplied by one HETP? | packedAbsorber01 run live with the liquid flow on a slider: the engine's KPIs `H_OG_CO2_m` and `L_over_V` and the equilibrium slope of its profile (field prefix `m_` in `PackedAbsorber.cpp`; S1 names the exact field) at each position; lambda = m G/L and the HETP from the home's relation are page arithmetic, shown as numbers; at lambda = 1 the two heights are equal.  Then packedAbsorber05: `E_min 11.52`, `E_max 12.20`: with reaction in the film no theoretical stage describes the bed | `hetp`, `henry-law`, `enhancement-factor` | `equilibrium-or-rate-based` > "HETP of a packed bed"; `transfer-unit` > "HETP and its relation to the height of a transfer unit" |
| **Part 4** | | | | | |
| 12 | Which film holds the resistance | Is the gas or the liquid in control, and what follows for the contactor? | packedAbsorber01 (CO2 in water) against packedAbsorber02 (NH3 in water), the same Pall-50 packing at 0.6 m (`flowsheetDict:25-28`; `:26-29`): `H_OG` 0.943 against 0.376 m; the share of the liquid film from the engine's profile fields `kx_`, `ky_`, `m_` of one cell (S1 names the exact fields) (page arithmetic, declared) | `two-film-model`, `overall-mass-transfer-coefficient` | `one-flux-many-units` > "Overall coefficients" |
| 13 | Fast reaction or slow: area or liquid volume | When does interfacial area buy absorption, and when does holdup? | packedAbsorber05: `Ha_min 11.59`, `Ha_max 12.24`, `E` equal to it within 1 %: the fast regime, where area counts; packedAbsorber95's refusal of the slow regime, verbatim: there the bulk liquid reacts and a bubble column is the device, which the engine does not have (R6) | `hatta-number`, `damkohler-number` | `one-flux-many-units` > "Reaction in the liquid film" |
| 14 | The absorber and its solvent | Packed, trays, spray, bubble column or venturi; water, caustic or amine? | the table of section 5.2.  Engine numbers: water under pressure (packedAbsorber03: 30 bar, `recovery_CO2 0.936`, `P_gasIn_Pa 3e6`), caustic at 1 atm (packedAbsorber05: `recovery_CO2 0.448` in 3 m, `dP_bed_Pa 546`), the amine's equilibrium and heat of absorption (`props/electrolyte/mea01_austgen1989`: p_CO2 against loading at 40 and 120 C); stage absorber `absorber01_NH3_water` (6 stages, `recovery_NH3 0.677`); said: no amine absorber run and no measured pilot column yet (R4, R5) | **`physical-and-chemical-absorption`** (home here), `speciation`, `pitzer-equations` not used | `kremser`; `sour-water`; chapter B |

### 4.3 Homes A defines

`design-and-rating` (terms: "design mode", "rating mode"), in step 5;
`physical-and-chemical-absorption` (terms: "physical solvent", "chemical solvent"), in
step 14.  Nothing else: Murphree efficiency, flooding of a tray, the transfer unit and
the absorption factor are defined in other chapters and get their homes there (the
Distillation homes item of c754 section 8 point 9; section 6 below for the two that
block these chapters).  "Controlling resistance" is explained in `one-flux-many-units`
step 5 (`oneFluxManyUnitsLesson.ts:262`); if it becomes a concept its home is there.

### 4.4 Limits (six)

(1) The beds of steps 8 and 10 are at total reflux and are not column37's separation
(R2); (2) sieve trays only, one pass, in the hydraulics; valve and two-pass trays are
read by the efficiency alone (`TrayHydraulics.cpp:180-191`); (3) the computed
efficiency is a witness, not a validation (`column37 flowsheetDict:23-25`); (4) three
of the five absorbers of step 14 have no engine unit; (5) the sources: which pages
were read and when (written by S0); (6) arithmetic of the page.

## 5. The two tables, and the source each row waits for

No page was read for this design (bad news 5).  S0 reads them; the rows below are the
candidates and where to look, not text for the page.

### 5.1 Column type (step 10)

| criterion | rule to verify | where to read | engine number |
|---|---|---|---|
| pressure drop, vacuum | packing has the lower drop per theoretical stage; structured lowest | Perry 9th Sec. 14 (packed against tray columns); Kister 1992 ch. 8 | column37, ratebased05, packing01 (per stage) |
| liquid load | very low loads wet a packing poorly; very high loads favour trays or random packing | same; Seader, Henley and Roper 2016 ch. 6 | `uL_mean_m3_m2h`; Tsai's window 2.5-75 m3/m2h (`theoryGuide.tex:47149`) |
| diameter | small columns packed, large columns trayed; liquid distribution | Perry Sec. 14; Treybal 1980 ch. 6 | none |
| fouling, solids | trays (or grids), not structured packing | Kister 1992 | none |
| corrosion | packing in ceramic or plastic | Treybal 1980 ch. 6; Perry | records exist (`Raschig-ceramic-25`, `PallRing-plastic-*`), no rule |
| foaming | packing | Kister 1992; Perry | none |
| liquid holdup, residence time | packing low (heat-sensitive products); trays high (reaction on the tray) | Perry; Seader | `holdup_mean` |
| side draws, several feeds | trays simpler | Kister 1992 | none |
| revamp | structured packing for capacity in an existing shell | Kister 1992 | none |

### 5.2 Absorber type and solvent (step 14)

| contactor or solvent | rule to verify | where to read | engine number |
|---|---|---|---|
| packed tower | default for gas-film or mixed control, low pressure drop | Perry 9th Sec. 14 (gas absorption); Treybal 1980 ch. 6, 8 | packedAbsorber01-05 |
| tray tower | large liquid rates, solids tolerable, cooling on trays | Treybal 1980 ch. 6 | absorber01 |
| spray tower | very soluble gas, gas-film control, solids, lowest pressure drop, about one stage | Treybal 1980 ch. 6; Perry | none (R6) |
| bubble column | slow reaction in the bulk liquid, high holdup | Danckwerts 1970; Levenspiel 1999 ch. 23-24 | none (R6); packedAbsorber95's refusal |
| venturi | particulates with the gas, co-current, high pressure drop | Perry 9th Sec. 14 and 17 | none (R6) |
| water (physical) | needs pressure or a very soluble gas; regenerated by flashing | Perry Sec. 14 | packedAbsorber01, 03 |
| caustic (irreversible) | complete removal of small amounts; the reagent is consumed | Danckwerts 1970 | packedAbsorber05 |
| amine (reversible) | bulk removal at low partial pressure; regeneration costs heat | Perry Sec. 14; Austgen et al. 1989 (`theoryGuide.tex:49797`) | mea01_austgen1989 |

## 6. Decision (c): duplication against the existing chapters

| existing | what it already holds | what A or B must not do | action |
|---|---|---|---|
| `column-design` step 5 "Trays or packing" (`columnDesignLesson.ts:284-300`) and limit "Sieve trays" (`:602-609`) | the rule in one paragraph, no number; a stale sentence on the engine | repeat the paragraph | F0 cuts step 5 to the two sentences that fix what this chapter's tower is (sieve trays, declared layout) and a `leadsTo` to A step 10; the title stays (a rename would break `leadsTo`s, rule L7 `conceptLinks.test.ts:237`) |
| `column-design` steps 6-8 (diameter, efficiency, height; `:303, :358, :400`) | the rules, on ethanol/water | derive the flood velocity or the height | A steps 5-7 show order and inputs only, and hand to those steps |
| `equilibrium-or-rate-based` steps 1-5, 8 (`:79-392`) | Murphree, overall and point efficiency; the home of `hetp`; the rate-based segment; the choice of MODEL | define an efficiency or the HETP; print its relation | A marks `hetp`; step 11 shows engine numbers and the home's relation only as numbers.  A's subject is the choice of DEVICE, that chapter's is the choice of model: the two titles say so |
| `transfer-unit` step 5 "Dependence of the height of a transfer unit on the flows" (`:253`), step 6 (`:275`), step 7 "Packed column of the engine" (`:323`) | H_OG against the flows; the HETP relation derived; the engine's packed bed | re-derive | A step 11 is the live counterpart and hands to step 6; F0 corrects step 7's stale sentence and points it to B |
| `one-flux-many-units` steps 5, 7-9 (`:262, :359, :426, :484`) | overall coefficients, Hatta number, enhancement factor, the engine's flux laws | re-explain the film model | A steps 12-13 and B steps 1, 5 mark the four homes (`two-film-model`, `overall-mass-transfer-coefficient`, `hatta-number`, `enhancement-factor`) and show engine numbers |
| `kremser` (`kremserLesson.ts:196-291`), `phase-contact` | absorption factor, stage count, the operating line | -- | A step 14 hands to `kremser` |
| C754 `column-case-study` step 7 | "why trays here" | -- | when both exist, C754 step 7's `leadsTo` gains A step 10 |

Two homes that block clean links and belong to other chapters (their own small slice
H0, EduTools lane): `transfer-unit` (terms "transfer unit", "H_OG", "N_OG") at
`transferUnitLesson.ts:75`, and `absorption-factor` with `stripping-factor` at
`kremserLesson.ts:196`.  A and B name both in nearly every step; without the homes
the words stay unmarked, and rule L4 marks them for free when H0 lands.

## 7. Decision (d): engine requests to the Main session (none built here, none faked)

| id | request | evidence | what waits on it |
|---|---|---|---|
| R1 | a `choupoProps` operation that evaluates a packing model at a point: packing record, model, `effectiveArea`, `filmCoefficients`, `hydraulics`, liquid load, gas velocity, T, P and the package's fluids -> a_e, k_L, k_G, holdup, dP/Z, flooding fraction, each with its source line | the only evaluator is a test harness the gate compiles (`check_packing_anchor.py:177-199`); the anchor cases print properties only | B steps 4-6, 7 (measured half); also removes a compiler from a gate |
| R2 | a packed section in a column with a feed at finite reflux | `DistillationColumn.cpp:480-501`; `RateBasedSegment.H:35` | A steps 8, 10 compare unlike separations until then |
| R3 | a case where a design specification varies a bed height to meet a recovery (the brief names packedAbsorber03) | no `outerDict` under `packedAbsorber0*/system/`; `variables` and `manipulate` exist (`column21 .../outerDict:15-18`), so this may be case text only: S1 tries `height $Z;` and reports | A step 9, second half |
| R4 | an amine absorber run (MEA on `packedAbsorber` with the `Austgen1989` set) | `mea01_austgen1989` is a properties case (`loadedSolvent`), no bed | A step 14 |
| R5 | the measured pilot columns (Tontiwachwuthikul, Meisen and Lim 1992) as cases with `anchor` rows | `packedAbsorber05/README.md:29` "Not yet held to" | A step 14; a problem of chapter B |
| R6 | spray tower, bubble column, venturi | `UnitOperation.cpp:224-226` | A steps 13-14 stay cited rules; not asked as urgent |
| R7 | packing in the column sizer and its cost | no `packing` in `ColumnSize.cpp` | the cost row of step 10 does not exist |
| R8 | valve and two-pass trays in the hydraulics (C754's R1, in hand) | `TrayHydraulics.cpp:180-191` | A limit 2 |

Also for the architect, not the engine: Kister (1992) needs a bibliography entry and a
read copy before any row cites it.

## 8. Decision (e): slices (Sonnet builders, about 60 tool calls each)

Common acceptance of every GUI slice: `npm test` for the files it owns plus
`conceptLinks.test.ts` and `curriculumTree.test.ts`; `CHOKIDAR_USEPOLLING=1 node
bin/curate/concept_links.mjs` and `python3 bin/curate/gen_ai_concepts.py` with the
generated files committed; `docs/ai/check_lesson_typed_numbers.py`,
`check_lesson_references.py`, `check_lesson_prose_citations.py` clean; no number typed
in a lesson; the report lists what the reader SEES twice and that the two agree.

| slice | owns | does | acceptance beyond the common |
|---|---|---|---|
| **F0** stale sentences | `transferUnitLesson.ts`, `columnDesignLesson.ts`, `equilibriumOrRateBasedLesson.ts` and their tests | corrects the three sentences of bad news 6 against `PackedAbsorber.cpp` and `DistillationColumn.cpp:480-501`; no new step | the prose-citation gate; nothing else moves |
| **S0** sources (Fable or Opus, not a builder) | section 5 of this file | reads Perry 9th Sec. 14, Kister, Treybal, Seader where the architect has them; writes each row with page, or strikes it | every row has a page or is struck; Kister's `\bibitem` text |
| **S1** cases and measurements | `tutorials/steady/distillation/shortcut03_c6c7_34kPa`, the `column37a/b/c` siblings if needed, the height specification (R3 attempt), goldens, `docs/tutorials-catalogue.md`, Tutorials Guide rows | builds the witnesses of 4.1 (use the `choupo-record` skill); measures WASM time of column37, ratebased05/06, packedAbsorber01/03/05; picks step 1's flowsheet case and its log lines; tries the liquid-flow override of step 11 over the slider's range and reports where the engine refuses | each case closes mass and energy and is recorded; a table of run times; the refusals verbatim |
| **H0** two homes | `transferUnitLesson.ts`, `kremserLesson.ts`, the chapters rule L4 then marks, `conceptDuplicateDebt.tsv` | `transfer-unit`, `absorption-factor`, `stripping-factor` | link and concept counts before and after |
| **B1** chapter B, live half | `packingCorrelationsLesson.ts`, `packingCorrelationsFacts.ts`, `PackingCorrelationsTool.tsx`, tests, `registry.ts` entry (not live), `curriculumTree.ts` | steps 1-3, 7 (live part), 8, 9; the three homes of 3.4 | one-number test; four live overrides of step 8 each return a closed run |
| **B2** chapter B, measured half | the same files; `bin/curate/c733_packing_points_table.py` only if R1 is absent | steps 4-6 and 7's table; limits; problems; EduTools Guide section; `docs/ai`; `modelDocs.ts` Theory link to `sec:packing-anchor` | AADs on the page equal the gate's pins (test); status live only if every step runs |
| **A1** chapter A, parts 1-2 | `stagesToHardwareLesson.ts`, `...Facts.ts`, `StagesToHardwareTool.tsx`, tests, registry, tree | steps 1-9; home `design-and-rating` | one-number test over column37 and its siblings (rows they share are equal) |
| **A2** chapter A, parts 3-4 | the same files; `docs/theoryGuide.tex` (`sec:stages-to-hardware`), `docs/eduToolsGuide.tex`, `docs/ai` | steps 10-14, limits, problems, quiz; home `physical-and-chemical-absorption`; the two tables from S0's rows only; Theory link | every table row has its three fields; no row without S0's page |

Order: F0 now; S0 and S1 in parallel; H0; B1; A1; B2 (after R1 or with the table);
A2 (after S0).  The architect rebuilds the PDFs and the WASM bundle after B2 and A2,
adds both to `docs/tutorials-catalogue.md` and BRAIN's "what changed", and looks at
both pages in a browser before either is called done.

## 9. Decision (f): risks

| risk | consequence | mitigation |
|---|---|---|
| Heuristics written from memory | a handbook rule on the page that no one read | S0 before A2; three-field rows; a struck row is better than an unread one |
| Steps 8 and 10 compare a trayed column with a feed to beds at total reflux | the student reads it as the same separation | limit 1, said in both steps; R2 |
| The lambda slider leaves the range the absorber accepts (flooding, pinch) | a dead slider position | S1 measures the range; the slider's ends are the engine's, and a refusal is shown as the engine prints it |
| Live runs too slow in the browser (column37 loops the full MESH eight times) | a page that waits | S1 times them; above about 10 s a run is recorded once by a curate script with a test against the golden (c754 rule K-6) |
| B's fallback table drifts from the gate | two values of one AAD | the test of B2; R1 removes the table |
| New homes with wide terms | dozens of forced marks, or wrong senses linked | narrow terms, counted by grep first (3.4, 4.3) |
| Fourteen steps in A | too long to read | built as two slices; part 4 can leave for the Absorption family without rewriting |
| Main changes KPI names of `packedAbsorber` while it is young | readers break | Facts files read by name through one reader each; the one-number tests fail loudly |
| C754 and this design both add a child to the Distillation family | the intro's count is wrong | the builder writes the count from the list; `curriculumTree.test.ts` |

## 10. What stays out

Costing a packed tower (R7); internals (distributors, supports) beyond one sentence in
A's limit; extraction contactors; stripping as its own chapter (step 14 hands to
`kremser` > "Stripping"); the absorber's energy balance and temperature bulge
(`sec:packedAbsorberEnergy`; packedAbsorber02's `T_liquid_max_K` is one line in step
12, not a step); any curve computed by the page.

## 10. Independent review (2026-12-16) and the architect's decisions

An independent reviewer checked this design read-only against the code at
19da6e6577 (every line reference and pinned number above re-checked; the six
pieces of bad news hold).  Verdict: proceed with changes.  These decisions
SUPERSEDE the sections above where they disagree.

S1, fixed in the design before any builder starts:

1. **A step 10 uses `trayEfficiency01_yanagi14`, not column37.**  column37
   prints no theoretical-stage count; nTrays x E_MV is page physics and wrong
   (the overall efficiency is not the Murphree one unless lambda = 1,
   equilibriumOrRateBasedLesson.ts:698).  trayEfficiency01 prints
   `dP_column_kPa` 3.800 and `theoreticalStages_trays` 6.766 in one run; the
   three witnesses (trayEfficiency01, ratebased05, packing01) are then all at
   total reflux with a Fenske count, at 34, 50 and 10 kPa, each shown with its
   own flood fraction.
2. **No HETP or film share is computed on the page.**  New engine request
   **R9** (Main): packedAbsorber prints `lambda_<c>`, `HETP_equivalent_<c>`
   and the liquid-film share beside `ae_`, `kx_`, `ky_`, `m_`
   (PackedAbsorber.cpp:841-864).  A steps 11-12 wait for R9.
3. **Valenz's Table 2 and the kLa fit get one home in the case**
   (`packingAnchor01/constant/valenz2011_table2.dat`); the gate reads it
   (today typed at check_packing_anchor.py:75, :186-187).  A slice before B2.
4. **No recorded harness table.**  B steps 4-6 wait for **R1**, shaped as a
   `packingBench` choupoProps operation in the Bench family
   (src/propertyOps/*Bench.cpp) that reads the measured points from the case;
   check_packing_anchor and check_packing_hydraulics then read a run.

S2 and S3, accepted:

5. Ownership of the walk: **C754** = one column end to end; **column-design**
   = the cost optimum; **C755** = the hardware decisions.  A keeps only what
   is new (input order, design against rating, declared against computed
   efficiency and why the diameter comes first, what packing asks for,
   releasing a declared number to meet a target); steps 3+4 and 6+7 merge:
   **12 steps**.
6. A step 7 shows only what column37 adds (the outer loop, 8 passes; the
   per-tray spread 0.741-0.976; why a diameter is needed) and hands the
   models to equilibrium-or-rate-based's point-efficiency step.
7. The live lambda slider goes into the HETP home (equilibrium-or-rate-based
   step 4); A hands to it and shows numbers only.
8. **R3 is case text**: S1a builds the packedAbsorber03 bed-height designSpec
   (`$var` geometry works, ammoniaPEQ_baseCase Bed1; target
   `unit.recovery_CO2`); step 9 shows it first.  Escalate only if it fails.
9. S1a adds a GPDC witness near flood (packedAbsorber03 is at 3e-4 of flood).
10. A step 12 does not present the H_OG ratio of packedAbsorber01/02 as film
    control (heights, L/V and energy model differ); it uses R9's film share.
11. S0 reconciles docs/design-heuristics.md:77-88 and :120-127 with its
    sourced rows: one home per rule.
12. column37b is dropped; design against rating is taught inside column37
    (1.136 m required at 0.80 of flood, 1.2 m built).
13. A2 splits: **A2a** (steps on engine runs and sources already read: Perry
    9th Eq 14-142 and pp. 14-56/57/60, Danckwerts 1970, Austgen 1989, Tsai)
    after R9; **A2b** (the two heuristic tables) after S0; a row with neither
    an engine number nor a read page is struck.  The Kister scan has no text
    layer (Theory Guide :39972): S0 plans OCR or strikes Kister rows.
14. S1 splits: **S1a** cases and goldens, **S1b** measurements.
15. Nits: B step 3 says "two beds" and calls equal holdup "shared by
    construction"; column37c uses a live DictOverride, not a typed copy;
    `design-and-rating` is homed in column-design's "Column diameter from
    flooding"; B step 9 names packing01_schulz_0p10bar.

Order: F0 now; S0 || S1a || S1b; H0; B1; A1; A2a after R9; B2 after R1 and the
Valenz move; A2b after S0.  Engine requests to Main: R1 (packingBench), R9
(packedAbsorber KPIs) now; R2, R4-R8 registered, not urgent.
