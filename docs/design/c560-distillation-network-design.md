# C560 -- Distillation network design: two chapters of the Distillation family

Designer's output, 2026-11-30. Read-only on the tree; every number below is an
engine run made on COPIES of shipped cases, engine commit `a9f2188d18`
(worktree `agent-adc5aef25e0b7bfb6`, branch `robust2`, as printed in each
result's `citation.commit`). Run files are beside this document
(directory `c560/`, named per table). Scripts edit dict scalars, run
`choupoSolve`, copy KPIs; none computes a result.

NOTE: the worktree's `build/` directory disappeared while I worked (HEAD moved
to `c4f8fe5ec4`, `build/` gone). All measurements below were finished before
that, except one optional probe (section 1.4, marked NOT MEASURED).

Family order proposed (registry.ts `METHOD_FAMILIES` 'distillation', line 350):
Flash, McCabe, Ponchon, Shortcut, Choose, **Feed** (new, `feed-stage`),
**Network** (new, `column-network`), Diagnose. Reason: `column-design` ends on
the limit "the feed stage is a fixed fraction, not an optimum"
(columnDesignLesson.ts:299, id `feed-placement`); the next chapter answers it,
and the network chapter uses both.

---------------------------------------------------------------------------

## 1. Chapter "Where to feed" (tool id `feed-stage`, family label "Feed")

### 1.1 The task, one sentence

"My column has N stages and must meet two purities: on which stage do I put
the feed, and what does the wrong stage cost me in steam?"

### 1.2 What was measured (the numbers the page will carry)

Method: `c560/feed_sweep.py` imports `bin/curate/c501_column_design_table.py`
(`scratch`, `point`): a scratch copy of `column21_design_curve_ethanol_water`
(for bt: with column02's thermo and feed, exactly the control of the
column-design page), `model simultaneous`, the designSpec finds R and D for the
two purities at each feed stage. Every point is ON specification (the script
refuses a point off it by 1e-3). No point failed in any of the four sweeps.

**A. benzene/toluene 50/50, sat. liquid, 1 atm, N = 20, x_D = 0.95, x_B(HK) = 0.95**
(`c560/bt_N20.json`, log `bt_N20.log`)

| NF | R | Q_reb kW | above minimum |
|---|---|---|---|
| 2 | 4.6205 | 2479.6 | +157.6 % |
| 5 | 1.4609 | 1094.3 | +13.7 % |
| 7 | 1.2313 | 993.6 | +3.2 % |
| 8 | 1.1881 | 974.7 | +1.3 % |
| 9 | 1.1666 | 965.2 | +0.3 % |
| **10** | **1.1606** | **962.6** | **0** |
| 11 | 1.1692 | 966.4 | +0.4 % |
| 12 | 1.1956 | 978.0 | +1.6 % |
| 13 | 1.2480 | 1001.0 | +4.0 % |
| 15 | 1.5109 | 1116.2 | +16.0 % |
| 17 | 2.4018 | 1506.8 | +56.5 % |
| 19 | 6.5496 | 3325.5 | +245.5 % |

A U with a flat floor: one stage off costs 0.3-0.4 %, two stages 1.3-1.6 %,
five stages 14-16 %, the ends of the column 2.6 to 3.5 times the duty.

**B. WHY: the stage profiles of sweep A** (`c560/bt_N20_profile_NF5.csv`,
`_NF10.csv`, `_NF15.csv`; the engine's `reports/unitOperations/column/profile.csv`,
liquid benzene mole fraction per stage; feed z = 0.500)

| NF | x on the feed stage | what the profile shows |
|---|---|---|
| 10 (optimum) | 0.497 | the feed meets a liquid of its own composition; the profile bends smoothly: 0.536, 0.517, 0.505, **0.497**, 0.488, 0.472 |
| 5 (too high) | 0.551 | a plateau below the feed: stages 5 to 10 read 0.551, 0.550, 0.549, 0.548, 0.545, 0.540 -- six stages doing 0.011 of separation (a pinch) |
| 15 (too low) | 0.394 | a plateau above the feed: stages 10 to 15 read 0.407, 0.401, 0.398, 0.396, 0.395, 0.394 |

That is the explanation the page gives: a misplaced feed (a) is mixed into a
liquid of another composition (0.500 into 0.551 or into 0.394: separation
already made is undone), and (b) leaves a block of stages pinched against the
feed, working on nothing; the column pays for both with reflux.

**C. Kirkbride against the rigorous optimum** (`c560/kirkbride.json`: the
engine's `shortcutColumn`, ShortcutColumn.cpp:312-333, run on the same feed and
products AT THE REFLUX the rigorous optimum found; its N is Gilliland's)

| system, spec | N | rigorous optimum NF | Gilliland N at that R | Kirkbride feed / N | Kirkbride stage on the N-stage column | cost of feeding there |
|---|---|---|---|---|---|---|
| bt, 0.95/0.95 | 20 | 10 | 20.20 | 10.10 / 20.20 = 0.500 | 10 | 0 % |
| bt, 0.99/0.99 | 30 | 16 | 32.19 | 16.10 / 32.19 = 0.500 | 15 | +0.07 % |
| bt, 0.99/0.95 (unsymmetrical) | 24 | 14 | 24.42 | 16.21 / 24.42 = 0.664 | 16 | +1.0 % (R 1.3929 against 1.3678; Q 1012.5 against 1002.1 kW) |
| ethanol/water NRTL, 0.85/0.99 | 30 | 28 | 7.90 | 2.43 / 7.90 = 0.308 | 9 | **+198 %** (R 9.086 against 2.351; Q 3978 against 1334 kW) |

Run files: `bt_N30_99.json`, `bt_N24_asym.json`, `ew_N30.json`.
Reading: on the ideal mixture Kirkbride is right to within two stages and 1 %
of duty (and Gilliland's N at the rigorous R is within 2 of the true N: 20.2,
32.2, 24.4 against 20, 30, 24). On ethanol/water, whose volatility collapses
towards the azeotrope, Kirkbride puts the feed near the top third and the
rigorous optimum is two stages above the reboiler: the same lesson as
column-design step 4, now for the feed.

**D. The column-design page's own placement, checked.** The recorded
column-design curve uses fraction 0.9 (NF 27 at N 30,
`gui/src/case/columnDesignRecorded.json`): R 2.3671, Q 1340.5 kW against the
optimum's 2.3511, 1334.2 kW at NF 28: **+0.47 %**. Its limit "a little above
the best placement" is true, and this chapter puts the number on it.

**E. Sharper specification, wider U** (`bt_N30_99.json`): at 0.99/0.99, N 30,
the floor is flatter in stages (NF 13 to 19 within 2.7 %) and the walls are
higher (NF 5: +82 %; NF 25: +79 %).

### 1.3 Card sequence (LessonStep data in `feedStageLesson.ts`; no run number in prose)

Lead (ten minutes): the question of 1.1; the one idea ("feed where the column's
liquid already has the feed's composition, and let the engine confirm it with a
sweep"); one worked number read from the record (sweep A: optimum stage, the
+% of five stages off) -- drawn from the JSON, not typed.

1. **"At fixed stages and fixed purities, the feed stage sets the reflux."**
   Shows: Q_reb(NF) and R(NF), sweep A, the U. Formula: the two-residual
   designSpec of column-design step 2 with NF as the parameter,
   g(R, D; N, N_F) = 0; Q_reb follows R. Numbers: `feedStageRecorded.json`
   (sweep A). Engine claims: DesignSpec.cpp:375 (Newton on the specs),
   DistillationColumn.cpp:707-708 (x_D_LK, x_B_HK), :6517 (Q_reboiler_kW) --
   the same three citations columnDesignLesson holds in its CLAIMS table; the
   builder re-reads the lines on `main` (the merge of the column branch moved
   lines in this file).
   Interactive: a stage slider over the recorded points (a visualiser of a
   record): the marker moves on the U, chips print R, Q_reb, "+x % above the
   minimum" for that stage.
2. **"Why: the feed should meet its own composition."** Shows: the three
   recorded liquid profiles (NF 5, 10, 15) with the feed composition as a
   horizontal line; the pinch plateaus are visible. The slider of card 1
   selects which profile is drawn (the record holds the profile of every NF of
   sweep A; 18 x 20 numbers). Prose: mixing loss and the pinched block; the
   McCabe-Thiele picture (feed stage = the step that crosses the intersection
   of the operating lines) with `leadsTo` the `mccabe` chapter.
   Formula: none new; the feed-stage material balance
   L_{f-1} x_{f-1} + V_{f+1} y_{f+1} + F z = L_f x_f + V_f y_f, symbols glossed.
3. **"Kirkbride's estimate, and where it holds."** Shows: table C (four rows),
   the Kirkbride stage marked on each U. Formula: Kirkbride as implemented
   (ShortcutColumn.cpp:313, N_R/N_S = [(z_HK/z_LK)(x_LK,B/x_HK,D)^2 (B/D)]^0.206),
   `leadsTo` the `fug` chapter (its limit `kirkbride-feed-stage`,
   fugLesson.ts:404). Origins: engine (both the shortcut and the rigorous runs),
   reference (Kirkbride 1944).
4. **"The optimum moves: with the specification, the mixture and N."** Shows:
   the four U curves normalised (Q/Q_min against NF/N), sweeps A, bt 0.99/0.99,
   bt 0.99/0.95, ew; the optimum fraction 0.50, 0.53, 0.58, 0.93. Says what to
   do in practice: sweep the feed stage on the rigorous column once the stage
   count is chosen (three or four runs around Kirkbride's stage on a nearly
   ideal mixture; a full sweep on a non-ideal one), and that an optimiser over
   the integer stage is the general answer (`leadsTo` chapter 2, and the
   references of 2.5).
5. (optional live card, see 1.4) **"Try it on the engine: same reflux, another
   feed stage."**

Limits card (`FEED_STAGE_LIMITS`):
- `recorded-run`: every U is a recorded run (`bin/curate/c560_feed_stage_table.py`),
  about 1 s per point natively, twenty designSpec solves each; the page reads
  a table. Names the command.
- `constant-overflow`: `model simultaneous`, CMO, ideal vapour; duty is the
  overall first law closed on the reboiler (the run prints
  `Q_reboiler_ownEnvelope_kW` beside it: 1209 against 1116 kW at NF 15 of
  sweep A); same wording as column-design's limit.
- `saturated-liquid-feed`: all four sweeps feed a saturated liquid; a
  subcooled or partly vaporised feed moves the optimum (the q-line), not swept.
- `single-feed`: one feed, no side draw; two feeds (solvent and mixture) are in
  the network chapter, measured there on column23.
- `equilibrium-stages`: stages are ideal; with a Murphree efficiency the tray
  number scales, the composition argument does not.
- `kirkbride-range`: Kirkbride was run at the rigorous optimum's reflux; it is
  an empirical fit and for a very sharp split it leaves the column (measured in
  chapter 2 on a water/glycol split: "stage" 0.4 to 1.2).
- `duty-not-cost`: the criterion is reboiler duty at fixed N; with N free the
  criterion is annual cost (column-design step 3).

Quiz (5): why a U; what a plateau in the profile means; which side of the feed
the pinch sits when the feed is too high; when Kirkbride can be trusted; what
"one stage off" costs near the optimum (order of magnitude, read from the page).

### 1.4 Data path and the interactive element

- RECORDED (the headline): `gui/src/case/feedStageRecorded.json`, written by a
  new `bin/curate/c560_feed_stage_table.py` (a 120-line script: my
  `feed_sweep.py`, `profile.py` and `kirk.py` folded, importing c501's
  `scratch`, `point`, `shortcut_case`, `run`). The tool imports the JSON
  exactly as ColumnDesignTool imports `columnDesignRecorded.json`
  (ColumnDesignTool.tsx:28, 366) through a small reader module
  `gui/src/case/feedStage.ts` (no physics: minimum, percent, nearest stage).
  Size: 4 sweeps x up to 28 points x 6 numbers + 18 profiles x 20 + 4 shortcut
  rows: about 15 kB.
- LIVE (optional card 5, the FUG pattern): `useEngineSeries`
  (gui/src/case/engineSeries.ts:109) on `FUG_RIGOROUS_WITNESS`
  (`steady/distillation/column02_simultaneous`, N 15, R 2, D 50 kmol/h;
  gui/src/case/fugShortcut.ts:129) with `rigorousOverrides(15, nf, 2.0)`
  (fugShortcut.ts:199) for nf = 2..14: thirteen single MESH solves, x_D(NF) at
  FIXED reflux, an inverted U whose maximum is the same optimum seen from the
  other side ("at the same steam, the right stage buys purity"). NOT MEASURED
  by me (the build vanished); the builder runs it once natively before writing
  the card's claim, and the card states only what the live answer shows. If it
  is not clean, drop card 5: the chapter stands on the record.

### 1.5 Files

Create: `gui/src/ui/methods/feedStageLesson.ts` (steps, limits, quiz; ~330
lines), `gui/src/ui/methods/FeedStageTool.tsx` (~420 lines, LessonDocument with
`lead`, OriginMark per panel), `gui/src/case/feedStage.ts` (~90),
`gui/src/case/feedStageRecorded.json`, `bin/curate/c560_feed_stage_table.py`
(~150), `gui/tests/feedStage.test.ts` (~260, the columnDesign.test.ts shape:
record is on spec and has one interior minimum per sweep; the page's arithmetic
by hand; rendered page prints the record's numbers; lesson registered, live,
origins; no run number in prose; CLAIMS table for every `file.cpp:line`).

Modify: `gui/src/ui/methods/registry.ts` (MethodToolId union line ~89, family
step after `column-design` line 358, METHOD_TOOLS entry after line 1546 with
`theory: "ch:feed-stage"`, origins `["engine","page","reference"]`),
`gui/src/ui/MethodsWorkspace.tsx` (mount, line ~664),
`gui/src/ui/methods/lessonReferences.json` (key `feed-stage`),
`gui/tests/lessonQuiz.test.ts` (table entry, line ~683),
`gui/tests/methodFamilies.test.ts` (line 55 list),
`gui/src/ui/methods/columnDesignLesson.ts` (limit `feed-placement` gains a
`leadsTo`/sentence pointing at the new chapter; its test counts limits: keep
eight), `gui/src/case/modelDocs.ts` (a
`"distillationColumn.operation.feedStage"` entry -> `ch:feed-stage`, pattern of
line 483), `generated/methodTools.json` (regenerated by
`bin/curate/method_tools.mjs`), `bin/curate/check_lesson_knob_domains.py` (the
stage slider's domain, pattern of line 268).

Docs (rule 4d): Theory Guide `\section{Where to feed: the optimum feed stage}\label{ch:feed-stage}`
after `ch:column-design` (theoryGuide.tex:35472 section): the designSpec
formulation, the U (table A), the profile argument, Kirkbride as implemented
and table C, validity; `\bibitem{Kirkbride1944}` (see 2.5). EduTools Guide
`\subsection{...}\label{sec:edu-feed-stage}` after `sec:edu-column-design`
(eduToolsGuide.tex:3671) with `\declaredanchor{ch:feed-stage}`.
`docs/ai/capabilities.md` (row after line 454), `docs/ai/unit-ops.md` (one
paragraph after line 1881: "sweep feedStage under a designSpec"),
`docs/tutorials-catalogue.md` / Tutorials Guide: no new case, so one sentence
in column21's entry (catalogue line 53; README.md of column21 feeds
`\tutreadme`) saying the feed-stage sweep is the same case with `feedStage`
edited. PDFs rebuilt (theoryGuide, eduToolsGuide, tutorialsGuide).

---------------------------------------------------------------------------

## 2. Chapter "A network of columns" (tool id `column-network`, family label "Network")

### 2.1 The task, one sentence

"Given the product specifications of a plant with several columns and a
recycle, how do I fix each column's separation, reflux, number of stages and
feed stage, and close the recycles?"

### 2.2 The procedure (outside-in), as the page states it

1. Product specifications and the NETWORK material balance: every recycle is an
   unknown of the balance; the balance (not any column) fixes each column's
   distillate and bottoms rates.
2. Feasibility per column: azeotropes and distillation boundaries decide which
   split each column can make (`leadsTo` `residue-curves`, and column-design
   step 1).
3. Per column, shortcut limits: Fenske N_min, Underwood R_min (`leadsTo`
   `fug`); where the mixture is non-ideal the rigorous R(N) curve replaces them
   (`leadsTo` `column-design`).
4. R as a multiple of R_min (capital against energy), Gilliland N.
5. Feed stage by minimum duty (`leadsTo` `feed-stage`).
6. The N-R trade by annual cost (`leadsTo` `column-design` step 3).
7. Sequence: which split first (heuristics; Underwood minimum vapour as the
   comparison).
8. Close the recycles: tear and iterate (Wegstein, Theory Guide `ch:wegstein`;
   Newton on the tear, `ch:newton-tears`), or hand N, N_F, R and the recycle to
   an optimiser (references 2.5).
9. Check on the rigorous flowsheet: purities, closures, and one sensitivity per
   free variable.

### 2.3 What was measured on the two shipped cases

Base runs (`c560/c23/base.log`, `c560/c24/base.log`): both converged; column23
in 1.0 s, 3 Wegstein iterations; column24 in 5.9 s, 8 Wegstein iterations.

#### column23_extractive_ethanol_water_glycol (extractive + recovery + solvent recycle)

How its numbers WERE fixed (README, flowsheetDict header): N 40/20 and R 1.5/2
by scale from a textbook example of another system; solvent ratio "by a scratch
sweep for the purity, not by an economic optimum"; D1 + D2 = feed + make-up
found after a tear that grew 0.5 kmol/h per iteration; feed stages 3 / 28 / 10
declared, not swept.

**S1. Solvent circulation against purity and duty** (`c560/c23_sweep.json`,
logs `c23/S*.log`; R1 1.5, everything else as shipped)

| circulating solvent kmol/h | S/F | x_D ethanol | Q_reb extractive kW | Q_reb recovery kW | solvent cooler kW |
|---|---|---|---|---|---|
| 21 | 0.21 | 0.9179 | 2437.7 | 682.5 | -115.6 |
| 41 | 0.41 | 0.9545 | 2489.6 | 739.9 | -228.3 |
| 61 | 0.61 | 0.9776 | 2573.1 | 765.7 | -341.1 |
| 91 | 0.91 | 0.9939 | 2725.0 | 778.4 | -510.2 |
| 120.5 (shipped) | 1.2 | 0.99865 | 2876.7 | 790.7 | -676.5 |
| 151 | 1.5 | 0.99973 | 3032.7 | 805.9 | -848.4 |
| 201 | 2.0 | 0.99997 | 3293.5 | 826.9 | -1130.3 |
| 301 | 3.0 | 0.99992 | 3830.3 | 853.3 | -1693.6 |

The solvent buys purity steeply up to S/F about 1.2 and almost nothing after;
each kmol/h of glycol costs about 5.2 kW of extractive reboiler (sensible heat
360 -> 434 K) and 5.6 kW of cooler. A specification of 0.995 needs S/F about
0.95, not 1.2 (interpolated between two runs; the page shows the points, not
the interpolation).

**THE STRUCTURAL FINDING (the chapter's centre).** The circulating solvent rate
in this case is not a result: it is the value typed in the tear seed
`0/solventRecycle`. In every run the converged recycle equals the seed
(seed 20 -> solvent 21; 119.5 -> 120.5; 300 -> 301; column `solvent_kmolh` of
`c23_sweep.json`), in 2 to 3 Wegstein iterations. Reason: with D1 and D2 fixed
and D1 + D2 = feed + make-up, the total-flow map of the tear is the identity
(recycle_new = recycle + 100 + 0.5 - 84.5 - 16), so ANY solvent inventory is a
steady state. The loop has one degree of freedom that no equation of the
flowsheet fixes; the designer fixes it (here: by the seed). This is exactly
step 1 of the procedure: "recycles are variables of the network balance", and
the solvent rate is the design variable of an extractive system.

**S2. Reflux of the extractive column** (same file, logs `c23/R*.log`; solvent 120.5)

| R1 | x_D ethanol | glycol in distillate | Q_reb extractive kW |
|---|---|---|---|
| 0.5 | 0.99864 | 1.35e-5 | 1921.8 |
| 1.0 | 0.99892 | 4.3e-6 | 2400.0 |
| 1.5 (shipped) | 0.99865 | 2.3e-6 | 2876.7 |
| 2.5 | 0.99746 | 1.2e-6 | 3828.5 |
| 4.0 | 0.99456 | 6.5e-7 | 5253.8 |
| 8.0 | 0.98347 | 2.9e-7 | 9051.4 |

In an extractive column MORE reflux gives a WORSE product above an optimum
(reflux dilutes the solvent on the stages); "R = 1.2 R_min" of step 4 has no
meaning here, and the reflux's own job is to keep glycol out of the distillate
(the third column). R 1.0 beats the shipped 1.5 on purity with 17 % less duty.

**S3. Feed stages of the extractive column** (logs `c23/NF*.log`, `NS*.log`)

| mixture feed stage (solvent on 3) | x_D ethanol | Q_reb kW |
|---|---|---|
| 10 | 0.98523 | 2844.5 |
| 16 | 0.99405 | 2865.0 |
| 22 | 0.99727 | 2873.1 |
| 28 (shipped) | 0.99865 | 2876.7 |
| 34 | 0.99923 | 2878.2 |
| 38 | 0.99918 | 2878.1 |

Solvent on stage 2 instead of 3: x_D 0.99868 but glycol in the distillate
1.2e-4 (50 times more): the stages above the solvent feed exist to wash the
solvent out. Solvent on stage 1 is refused by name by the engine; solvent on
stages 6 and 10: the RECOVERY column did not converge (see section 4).

**S4. The recovery column redesigned by the procedure**
(`c560/c23_shortcut_recovery.json`: the engine's `shortcutColumn` on the
converged `bottoms1`, keys water / ethylene glycol; `c560/c23_recovery.json`:
whole-plant reruns)

Shortcut: alpha 19.4, N_min 5.19, **R_min 0.414**; Gilliland N 14.5 at
1.2 R_min, 10.0 at 2 R_min. The shipped column runs R = 2.0 = **4.8 R_min**
with 20 stages.

| recovery column | Q_reb recovery kW | water in the recycled glycol | x_D ethanol of the PLANT |
|---|---|---|---|
| R 2.0, N 20, NF 10 (shipped) | 790.7 | 0 | 0.998648 |
| R 0.5, N 20, NF 10 | 501.6 | 1.05e-4 | 0.998538 |
| R 0.5, N 20, NF 5 | 501.5 | 2e-6 | 0.998645 |
| R 0.5, N 20, NF 3 | 501.5 | 1e-6 | 0.998647 |
| R 0.5, N 20, NF 15 | 505.7 | 3.57e-3 | 0.994918 |
| R 0.5, N 12, NF 4 | 502.1 | 5.0e-4 | 0.998125 |
| R 0.45, N 20, NF 5 | 491.9 | 1e-5 | 0.998638 |

The procedure (R = 1.2 R_min from the shortcut, feed stage by sweep) cuts the
recovery reboiler from 790.7 to 501.5 kW, **-36.6 %**, with the plant's ethanol
unchanged to the fifth decimal. And it shows what "the specification comes from
the network" means: the recovery column's bottoms specification is the
extractive column's solvent purity (0.36 % water in the recycle, from a feed
stage too low, costs the PLANT 0.4 points of ethanol purity).

#### column24_pressure_swing_acetone_methanol (two columns, recycle)

How its numbers WERE fixed: all of it is Luyben's 2008 design scaled (N 52/62,
NF 37/41, R 2.84/3.11, D 84.94/34.89 kmol/h, 1 and 10 atm); R and D are given,
purities are results (README table).

**P1. The recycle is the lever rule between two azeotropes.** From the base run:
D2 = B2 (x_B2 - x1)/(x1 - x2) = 50.05 (0.99897 - 0.75617)/(0.75617 - 0.40787)
= 34.89 kmol/h, the declared distillate rate, to four figures. The network
balance fixes the recycle once the two distillate compositions (each held just
short of its pressure's azeotrope) are chosen.

**P2. High-pressure column's pressure against the recycle and the duty**
(`c560/c24_sweep.json`, logs `c24/P*.log`; N, NF, R as shipped; rows marked
"balance" have D2 re-set by P1 from the compositions the previous run printed,
two substitutions, D1 = D2 + 50.05)

| P_HP bar | D2 recycle kmol/h | x2 (HP distillate, acetone) | methanol / acetone product | Q_reb LP + HP kW | T bottom HP K |
|---|---|---|---|---|---|
| 3 | 34.89 (shipped D) | 0.619 | 0.860 / 0.859 | 2871 + 1326 | - |
| 5 | 34.89 (shipped D) | 0.535 | 0.918 / 0.917 | 2872 + 1379 | - |
| 5 | 53.99 (balance) | 0.539 | 0.9992 / 0.9982 | 3516 + 2088 = **5604** | - |
| 7.5 | 34.89 (shipped D) | 0.463 | 0.967 / 0.967 | 2874 + 1427 | - |
| 7.5 | 40.88 (balance) | 0.466 | 0.99967 / 0.99867 | 3076 + 1654 = **4730** | - |
| 10.1325 | 34.89 (shipped) | 0.408 | 0.99997 / 0.99897 | 2877 + 1468 = **4344** | 416.2 |
| 10.1325 | 32.0 (below the balance) | 0.407 | 0.9856 / 0.9847 | 2777 + 1357 | 415.6 |
| 15 | 28.6 (balance) | 0.333 | 0.99995 / 0.99895 | 2665 + 1279 = **3943** | 436.4 |

Reading: the pressure does not act on a column, it acts on the NETWORK. The
azeotrope moves with pressure (x2 0.54, 0.47, 0.41, 0.33), the lever arm
x1 - x2 opens, the recycle falls 54 -> 41 -> 35 -> 29 kmol/h and both columns'
duties fall with it (5604 -> 3943 kW, -30 % from 5 to 15 bar); the price is
the reboiler temperature of the high-pressure column (416 K at 10 atm, 436 K
at 15 bar: a dearer steam level) and the shell. With the shipped recycle kept
at a lower pressure the products go off specification (0.92 at 5 bar); 8 % too
little recycle at 10 atm costs 1.4 points of purity. At 3 bar the balance asks
for about 85 kmol/h (lever rule on the row's compositions; not run to
convergence: the shipped tear seed makes the first pass infeasible, refused by
name).

### 2.4 Card sequence (`columnNetworkLesson.ts`)

Lead: the sentence of 2.1; the one idea ("design from the products inwards: the
network balance gives every column its job, the shortcut and the rigorous
curve give it its size, and the recycle is a variable you choose or close");
one worked number from the record (P1: the lever rule gives the recycle the
case declares).

1. **"Start from the products: the network balance."** Shows: the two block
   diagrams (the cases' own flowsheets, drawn from the recorded streams) with
   each stream's flow; the degrees of freedom counted. Numbers: recorded base
   runs. For column24: P1 with its formula. For column23: D1 + D2 = F + make-up
   and the solvent inventory left free (the structural finding, S1's first
   column equal to the seed). Engine claim: the tear is declared in
   `system/solverDict` (`tearStreams`), Wegstein.
2. **"What each column can do: boundaries."** Shows: the azeotrope compositions
   at the two pressures (x1, x2 from the recorded runs) on a composition axis
   with the feed and the products: each column crosses the other's azeotrope.
   For column23: with no solvent the top stops at the azeotrope (the README's
   0.8714/0.8827 are scratch runs of the case's author: the recorder re-runs
   them or the card does not print them). `leadsTo` `residue-curves`.
3. **"Size each column: shortcut where it holds, rigorous curve where it does
   not."** Shows: S4 (the recovery column: R_min 0.414, shipped 4.8 R_min,
   -36.6 % duty by the procedure) as the place where Fenske-Underwood-Gilliland
   works (alpha 19); and says, with `leadsTo` `column-design` step 4, why they
   do not for the three azeotropic columns. Formula: R = f R_min, Gilliland
   (as `fug`), no new symbols beyond the glossary.
4. **"Feed stages by sweep."** Shows: S3 (two feeds: the mixture feed stage and
   the solvent stage do different jobs) and S4's feed rows. `leadsTo`
   `feed-stage`.
5. **"The variables only the network has."** Two panels, each a slider over
   recorded runs: (a) solvent circulation -> purity and three duties (S1) plus
   the reflux panel (S2: purity has a maximum in R); (b) HP pressure -> recycle,
   products, duties (P2). This is the interactive of the chapter.
6. **"Sequence: which split first."** Prose and one table of heuristics with
   their source (Seader, Henley & Roper 4th ed., the section on sequencing; the
   Design Guide's `sequencing-multicomponent-splits`, designGuide.tex:374:
   hazardous first, most plentiful first, difficult last, favour equimolar
   splits) and Underwood's minimum vapour as the quantitative comparison.
   Page-origin "reference"; NO engine number: the engine has no sequencing
   study and the card says so (Limits).
7. **"Close the recycle: iterate, or optimise."** Shows: the Wegstein iteration
   counts recorded (3 and 8) and the convergence history of column24's tear
   (the result's `convergence` block); then the two ways to choose N, N_F, R
   and the recycle together: sweeps as on this page, or a mixed-integer
   optimisation (references 2.5). Says what Choupo's optimisers do today
   (continuous variables; the integer stage is swept), to be checked by the
   builder against `src/outerDriver/` before the sentence is written.
8. **"The same two plants, as a student would have fixed them."** A two-column
   table per case: "as shipped (and why: the source it was scaled from)" /
   "by the procedure" with the measured consequence (S4, S2, S3; column24:
   Luyben's design is already the result of his optimisation; the page's
   contribution is P2).

Limits card (`COLUMN_NETWORK_LIMITS`):
- `recorded-run`: every number is a recorded run of copies of the two shipped
  cases (`bin/curate/c560_column_network_table.py`); the cases reproduce them.
- `not-an-optimum`: one variable moved at a time; no annual cost; the "by the
  procedure" column is better than the shipped design, not optimal.
- `thermo-quality`: both glycol pairs are auto-promoted regressions (water/EG
  graded severe); acetone/methanol is fitted near 1 atm and used at 10 atm with
  an ideal vapour: read shapes (README texts of both cases).
- `cmo-duty`: column23 runs `model simultaneous` (CMO); its duties are the
  overall first law, the stage traffic is not rigorous (envelope 3904 against
  2877 kW, printed by the run); column24 runs `fullMESH`.
- `sequencing-not-computed`: the sequencing card is rules and references; no
  engine study of alternative sequences exists.
- `no-heat-integration`: the pressure-swing pair is not heat-integrated
  (condenser of the HP column at 407 K against the LP reboiler at 338 K is the
  obvious match; not modelled).
- `tear-seed-is-a-specification`: in column23 the solvent rate is the tear
  seed; the page says it plainly.
- `convergence`: some swept points did not converge and are absent from the
  record (listed in section 4).

Quiz (6): who fixes a column's distillate rate in a network; why the solvent
rate is a design variable; what more reflux does in an extractive column; why
the recycle falls when the pressure rises; where the shortcut may be used; what
"converged in 3 iterations" does and does not prove.

### 2.5 References (verified today on Crossref; entries for `lessonReferences.json`)

Checker's rules (bin/curate/check_lesson_references.py:20-36): `verified.method`
in crossref | pdf | catalogue | official | web, evidence, ISO date; bare DOI;
same DOI -> same text across lessons.

- Viswanathan, J.; Grossmann, I. E. (1990). A combined penalty function and
  outer-approximation method for MINLP optimization. Computers & Chemical
  Engineering 14(7), 769-782. doi 10.1016/0098-1354(90)87085-4. Crossref
  2026-11-30: authors, title, journal, volume, issue, pages, year matched.
  **This is the paper "Viswanathan & Grossmann 1990"; it is the ALGORITHM paper
  (AP/OA/ER).** I could not read its text (no literature folder in this
  environment), so the claim "it treats the optimal feed tray" is NOT verified
  from the paper. The two papers whose TITLES carry the claim are:
- Viswanathan, J.; Grossmann, I. E. (1993). Optimal feed locations and number
  of trays for distillation columns with multiple feeds. Industrial &
  Engineering Chemistry Research 32(11), 2942-2949. doi 10.1021/ie00023a069
  (Crossref: title, journal, volume, pages, year matched).
- Viswanathan, J.; Grossmann, I. E. (1993). An alternate MINLP model for
  finding the number of trays required for a specified separation objective.
  Computers & Chemical Engineering 17(9), 949-955.
  doi 10.1016/0098-1354(93)80076-y (Crossref matched).
  Recommendation: cite the 1993 pair for "optimal N and feed tray by MINLP" and
  the 1990 paper for the method; the architect confirms the 1990 paper's
  examples in `~/Choupo-Literature` before the note says more.
- Luyben, W. L. (2008). Comparison of Extractive Distillation and
  Pressure-Swing Distillation for Acetone-Methanol Separation. Industrial &
  Engineering Chemistry Research 47(8), 2696-2707. doi 10.1021/ie701695u
  (Crossref matched; already the source of column24).
- Already in `lessonReferences.json` with their verification (reuse the SAME
  text): Fenske 1932, Underwood 1949, Gilliland 1940, Molokanov (fug);
  Doherty & Perkins 1978, Levy et al. 1985, Julka & Doherty 1990 (column-design).
- Kirkbride, C. G. (1944), Petroleum Refiner 23(9), 321: no DOI, NOT verified
  by me. The `fug` lesson's block may already carry it: reuse its text and
  record; if absent, it needs a `pdf`/`catalogue` verification or is cited
  through Seader, Henley & Roper (already used by column-design's limit).
- Theory Guide style (theoryGuide.tex:40619-40630):
  `\bibitem{ViswanathanGrossmann1990} Viswanathan, J., \& Grossmann, I. E., ``A combined ...,'' \emph{Comput. Chem. Eng.}\ \textbf{14}(7), 769--782 (1990).`

### 2.6 Files

Create: `gui/src/ui/methods/columnNetworkLesson.ts` (~420),
`gui/src/ui/methods/ColumnNetworkTool.tsx` (~520),
`gui/src/case/columnNetwork.ts` (~110, readers; the lever rule is the only
arithmetic and the test holds it by hand),
`gui/src/case/columnNetworkRecorded.json` (~12 kB),
`bin/curate/c560_column_network_table.py` (~220: my `c23_sweep.py`,
`c23_recovery.py`, `shortcut_recovery.py`, `c24_sweep.py` folded; a failed
point is recorded as `failed` with the engine's message, never dropped
silently), `gui/tests/columnNetwork.test.ts` (~300).

Modify: the same shared files as 1.5 (registry, MethodsWorkspace,
lessonReferences.json, lessonQuiz.test.ts, methodFamilies.test.ts,
generated/methodTools.json, check_lesson_knob_domains.py for the two sliders).
Docs: Theory Guide `\section{Designing a network of columns}\label{ch:column-network}`
(the procedure, the degrees-of-freedom count of both cases, P1, tables S1, S2,
S4, P2, references), EduTools Guide `\label{sec:edu-column-network}`,
`docs/ai/capabilities.md`, `docs/ai/unit-ops.md`; Tutorials: no new case; the
catalogue rows of column23 and column24 (docs/tutorials-catalogue.md:55-56)
gain "see EduTool Network"; PDFs rebuilt.

NOT in this item (queued as their own slices, rule 4e): re-designing column23
itself (R1 1.0, recovery R 0.5 / NF 5 would re-record its golden); the README
sentence that the solvent rate lives in the tear seed; the engine findings of
section 4.

---------------------------------------------------------------------------

## 3. Gates each lesson must pass, and validation by reach

No `src/` change, no WASM rebuild. `gui/` moves, so `bin/runTests --gui` once
at the end of the batch. Before that, per slice:

- `cd gui && npx vitest run tests/feedStage.test.ts tests/columnNetwork.test.ts tests/columnDesign.test.ts tests/methodFamilies.test.ts tests/lessonQuiz.test.ts tests/methodOrigins.test.ts` and `npm run typecheck`.
- `bin/curate/check_method_tools.py` (registry -> generated/methodTools.json ->
  site; regenerate with `bin/curate/method_tools.mjs`).
- `bin/curate/check_edutool_form.py` (a page you scroll; the interactive earned
  by the paragraphs above it).
- `bin/curate/check_lesson_references.py` (records, DOI form, same text per
  DOI, the tool DRAWS its references).
- `bin/curate/check_lesson_symbols.py` (every formula symbol in a `where`).
- `bin/curate/check_lesson_prose_citations.py` + `repoint_lesson_citations.py`
  (every `File.cpp:line` covered by a CLAIMS key; the count of unmanaged tokens
  may not rise: new files must have zero).
- `bin/curate/check_lesson_typed_numbers.py` (no run number typed in prose;
  both lessons follow column-design's "NO NUMBER FROM THESE RUNS IS QUOTED").
- `bin/curate/check_lesson_knob_domains.py` (declare the three sliders).
- `bin/curate/check_lesson_absence_claims.py` (the Limits say "no sequencing
  study", "not heat-integrated": each must be true of the tree, and the
  builder greps before writing).
- `bin/curate/check_scan_roots.py` (only if a new gate is added: none is).
- Curator parity / origins: `tests/methodOrigins.test.ts` holds `origins` equal
  to the OriginMarks drawn.
- Docs gates that read the guides' labels (`\declaredanchor`, modelDocs
  destinations) and `check_brain_fresh` (FACTS: EduTool lesson files 98 -> 100).

---------------------------------------------------------------------------

## 4. Things in the engine or the cases that looked wrong (for the architect)

1. **Kirkbride publishes a feed "stage" below 1.**
   `src/unitOperations/distillation/ShortcutColumn.cpp:322-333`: for column23's
   recovery split (water/glycol, x_LK,B about 1e-6) the KPI `feed_stage` is
   1.21, 0.95, 0.78, 0.65, 0.54, 0.45, 0.40 at R/R_min 1.05 to 10
   (`c560/c23_shortcut_recovery.json`). The comment at lines 314-319 says stage
   0 is not a stage and withholds the KPI when Kirkbride cannot be formed, but
   a value in (0, 1) is published with no announcement. Suggest: announce and
   withhold (or clamp with the reason) when the result is outside [1, N-1].
2. **column23: the solvent circulation is the tear seed, and nothing says so.**
   The tear's total-flow map is the identity (section 2.3); the run reports
   "Recycle converged in 3 Wegstein iteration(s)" for ANY seed, and the product
   purity goes 0.918 -> 0.99997 with the seed (`c560/c23_sweep.json`). The file
   `0/solventRecycle` is headed "tear seed", which a reader takes for an
   estimate. Suggest (own slice): the recycle solver announces a tear whose
   flow the iteration left where the seed put it (a singular direction), and
   the case states the solvent rate as a specification.
3. **Recovery column fails to converge on mild changes** (robustness, C184
   family): column23 with recovery R = 1.0 (N 20, NF 10) fails
   ("unit 'recoveryColumn' failed to converge", `c560/c23/rec_R1_N20_NF10.log`)
   while R = 0.5 and R = 2.0 converge; with the solvent on stage 6 or 10 of the
   extractive column the recovery column fails likewise
   (`c560/c23/NS6.full.log`).
4. **`feedStage` KPI of a two-feed column** reports the first-listed feed
   (3, the solvent) for `extractiveColumn`
   (`DistillationColumn.cpp:6723`, `kpis_["feedStage"] = NF`): ambiguous for a
   multi-feed column; per-feed KPIs or no KPI would be honest.
5. **column24 `hpColumn.x_D_LK` = 0.592 is methanol**, while
   `lpColumn.x_D_LK` = 0.756 is acetone (base run KPIs): the key assignment
   flips between the two columns of one case (correct physically, each side of
   its azeotrope), but the KPI name does not say which component is "LK"; a
   reader comparing the two columns misreads it. To check whether the run
   prints the assignment.
6. Case-level (not engine): column23's recovery column runs at 4.8 R_min
   (-36.6 % duty available, S4); its extractive reflux 1.5 is above the purity
   optimum (S2); mixture feed stage 34 beats 28 (S3).
7. Housekeeping: the worktree's `build/` was removed under a running designer.

---------------------------------------------------------------------------

## 5. Slice plan (two Sonnet builders, each in its own worktree)

**Slice A -- `feed-stage`** (owner of: feedStageLesson.ts, FeedStageTool.tsx,
case/feedStage.ts, feedStageRecorded.json, c560_feed_stage_table.py,
tests/feedStage.test.ts; the Theory/EduTools Guide sections of chapter 1).
Real size: about 1250 new lines + 1 JSON + ~40 lines in shared files + ~150
lines of LaTeX. Recorder wall time: under 2 minutes natively (70 designSpec
points measured at under 1 s each). Smallest evidence: the six vitest files,
typecheck, the gates of section 3, the two PDFs. Acceptance = rule 4d's four
criteria + "every number on the page is the record's" test + CLAIMS for each
`file:line` re-read on `main`.

**Slice B -- `column-network`** (owner of: columnNetworkLesson.ts,
ColumnNetworkTool.tsx, case/columnNetwork.ts, columnNetworkRecorded.json,
c560_column_network_table.py, tests/columnNetwork.test.ts; its guide sections).
Real size: about 1550 new lines + 1 JSON + ~40 shared + ~220 LaTeX. Recorder
wall time: about 3 minutes (column23 1 s/run x ~30; column24 6 s/run x ~14).
Depends on A only through the `leadsTo` to `feed-stage` and the shared files.

Order: A and B may run in parallel (disjoint owned files); the shared files
(registry.ts, MethodsWorkspace.tsx, lessonReferences.json, lessonQuiz.test.ts,
methodFamilies.test.ts, generated/methodTools.json, check_lesson_knob_domains.py,
eduToolsGuide.tex, theoryGuide.tex, capabilities.md) merge by UNION; integrate
A first, then B rebased, ONE `bin/runTests --gui` for the pair. B's `leadsTo`
to `feed-stage` needs A's tool id in the union: B adds the id to the
MethodToolId union itself if it builds first (union merge removes the
duplicate).

Before either builder writes a claim: re-read every `file.cpp:line` on `main`
(the column branch merge moved DistillationColumn.cpp), confirm column23 and
column24 are in the GUI's bundled corpus only if a live card is wanted (the
design does not need it), and confirm what `src/outerDriver/` optimises
(continuous only?) for card 7 of chapter 2.
