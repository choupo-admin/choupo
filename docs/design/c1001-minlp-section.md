# C1001 -- a MINLP section in the chapter `optimizers`: what the integer changes and what the run certifies

Design, 2026-12-20.  Item C1001 of `BACKLOG.tsv` (Vítor, 2026-12-20, through
Main): the chapter `optimizers` uses integer variables (steps 6, 16, 17, 18)
and never says what a mixed-integer nonlinear program is, why half a tray
cannot be simulated, how a search over SEVERAL integer variables is made, and
what can and cannot be guaranteed at the end.  Examples asked: the column of
1993 (`optim14_column_relaxation_mt1`, Viswanathan and Grossmann, problem
MT1) and the new `optim17` of lote 44.

Kind: DESIGN.  Status: designed, not built, not reviewed.  No chapter code in
this slice.

This design decides: where the section goes, its steps and exhibits, the
numbers a reader can check by hand TODAY, the quiz and its keys, two
problems, the concept homes, the Theory Guide label, what waits for lote 44,
and (section 9) an independent check of every claim about the search against
`src/`.

## 0. Decisions and the alternative rejected

* ONE group of seven steps, appended to `optimizersLesson.ts` as steps 20-26
  under a group heading "Integer decisions (MINLP)", after the present step
  19.  Steps 6, 16, 17, 18 stay where they are and are MARKED from the new
  group (`{@...}` marks and `leadsTo`), never copied (rules D1/D2).
* REJECTED: a new chapter `minlp`.  Reason: Vítor asked for "uma secção
  própria nesse capítulo"; the exhibits (optim06, optim07, optim13-15) are
  already drawn by `OptimizersTool.tsx` and `OptimizersRelaxationFigures.tsx`;
  a second tool would show the same golden rows in a second home.
* REJECTED: rewriting step 18 (MT1) inside the new group.  Step 18 stays the
  home of the MT1 comparison table; the new step 24 reads the SAME rows for a
  different question (how much of the integer space was visited).
* The section is written so that it is TRUE of the tree as it is today and
  has two marked slots (S-L44a, S-L44b) that lote 44 fills.  It can ship
  before lote 44 with the slots as a "recorded, waits for the engine" box, or
  wait: the architect's choice (question Q1).

## 1. Facts the section stands on (measured in this slice)

Golden rows of `tutorials/steady/optimisation/optim14_column_relaxation_mt1/expected`
(recorded 2026-12-07):

| row | value |
|---|---|
| `kpi column01 nStages` | 36 |
| `kpi column01 R` | 1.32449845424 |
| `kpi column01 feedStage` | 24 (top numbering) |
| `kpi column01 D` | 0.00971387227617 kmol/s |
| `kpi column01 B` | 0.0180639055016 kmol/s |
| `kpi column01 x_D_benzene` | 0.999000029438 |
| `kpi column01 x_B_benzene` | 0.00099997934344 |
| `stream feed1 F`, `stream feed2 F` | 0.0138888888889 kmol/s each |

Not golden rows (Theory Guide `sec:column-relaxation-witnesses`, the table of
`optim14`, scratch runs of 12-07): relaxed objective 39.058 at the iteration
limit, `N* = 37.07`, KKT error 65 and 114, `cond(J_s)` about 1e8; the paper's
18.647, 30 active stages, feeds 12 and 19 from the bottom, `r` 1.646,
objective 30.646.  These enter the page only through the existing step 18 /
the Theory Guide citation, origin `reference` (paper) or quoted Theory Guide
text; none is typed anew.

Other goldens used: `optim06_integer_stages` (nStages 14, R 2.89936248984,
V_strip 0.0347899822012), `optim07_mads_mixed_column` (nStages 14, R
2.9015625, V_strip 0.0348205376337), `optim15_column_relaxation_optim06_twin`
(nStages 14, feedStage 8, R 3.160165066, Q_reboiler_kW 1179.085237),
`optim13_column_relaxation_biegler` (nStages 8, feedStage 5, R 0.928699803502).

MEASURED TODAY, a scratch copy of `optim06_integer_stages` without its
outerDict and with `nStages 12.5;` (native binary of the primary checkout):
exit 0, no message about the count, result JSON `"nStages": 12`,
`"feedStage": 8`.  The count is read by
`static_cast<int>(operDict->lookupScalar("nStages"))`
(`src/unitOperations/distillation/DistillationColumn.cpp:613`,
`ColumnSpec.cpp:126`, `ColumnWangHenke.cpp:113`, `ColumnTotalReflux.cpp:137`):
a fractional count is TRUNCATED IN SILENCE.  The dictionary already has the
refusing reader (`Dictionary::lookupCount`, `src/core/Dictionary.cpp:1152-1165`:
"a count is a positive integer"), used by `EstimateComponent.cpp:124` only.
This is request E1 to Main (section 8) and it shapes step 21: the page may
NOT say "the engine refuses 12.5" until E1 lands.

## 2. The steps

Numbering continues the chapter (present last step: 19).  Origin marks are
the chapter's four (`engine`, `page`, `reference`, `assumption`); the
registry's `origins` line does not change.

### Step 20 -- "What a mixed-integer nonlinear program is"

* One idea: the decision vector has two kinds of entries.  Continuous ones
  (reflux ratio, distillate rate) move by any amount; integer ones (number of
  stages, feed stage) move by whole units, and each value is a DIFFERENT set
  of equations.
* Formula: `min f(x, y)  s.t.  g(x, y) <= 0,  x in [lo, hi],  y in Z^p`, with
  `where` glosses for x, y, f, g, p.
* Exhibit (engine, golden rows): one table, three shipped cases, each row
  split into its integer and continuous decisions and the method declared:
  `optim06` (y = nStages in {8..14}; x = R), `optim07` (same, one MADS run),
  `optim14` (y = stage count and two feed stages; x = R, D).  Values read from
  the three `expected` files by the facts module.
* Count shown (page, one function `mt1Counts()`): the size of the integer
  space of `optim14` as posed -- see section 3, H4.
* Homes declared here: `mixed-integer-program`, `integer-variable`.
* No knob.

### Step 21 -- "Why half a tray cannot be simulated"

* One idea: the integer is a COUNT OF EQUATIONS, not a parameter inside them.
  A column of N stages is N copies of the MESH block (material, equilibrium,
  summation, enthalpy); N = 12 and N = 13 are two systems of different size,
  and 12.5 names neither.  A parameter such as R can be differentiated; a
  number of equations cannot.
* Exhibit A (engine, golden rows; page for the count): the number of unknowns
  of the stage block as the page already counts it in `column-system`
  (marked, never recomputed: `{@...}` to that chapter's home of the stage
  equations), for N = 12 and N = 13.  The builder reads the count from
  `column-system`'s facts function, never types it.
* Exhibit B (engine, RECORDED run, fixture): the scratch run of section 1,
  `nStages 12.5` giving a 12-stage column with no message.  Shown as it is,
  under the origin `engine`, with the sentence "The engine reads the whole
  part of the count" (a sentence of what IS; gate
  `check_lesson_absence_claims`).  Fixture
  `gui/tests/fixtures/c1001_half_tray.json`, generator
  `bin/curate/c1001_minlp_runs.py --check` (runs the copy, keeps `nStages`,
  `feedStage`, exit code and the stderr line count).  When E1 lands the
  fixture changes to the refusal text and the sentence follows it.
* Exhibit C (engine): the enumeration's own comment and behaviour: every
  integer value is a new unit, built again
  (`OptimizationDriver.cpp:2183-2188`, cited through `ENGINE_CITES`).
* Homes: none new (marks `equilibrium-stage`, home `unit-operation-principle`).
* No knob.

### Step 22 -- "A continuous stand-in: the relaxation"

* One idea: a relaxation replaces the integer by a continuous variable of a
  LARGER, different problem whose integer corners are the real columns.  It
  never simulates a fractional column of the original model; it simulates a
  superstructure with split streams.
* Content: the engine's relaxation is the reflux-and-feed SHARE
  superstructure (Kraemer, Kossack and Marquardt 2009, superstructure (a);
  the same device as Viswanathan and Grossmann's variable reflux location),
  already explained in step 16 -- marked, the equation
  `N_active = sum c_k (N - k + 1)` is NOT repeated (D2).  One sentence names
  the other published device, the tray-bypass / efficiency relaxation, as
  literature (origin `reference`, needs a verified reference; if none is in
  `~/Choupo-Literature` the sentence is dropped -- question Q3).
* Exhibit (engine, golden rows): `optim13` and `optim15` end on integral
  shares, so the relaxed optimum IS an ordinary column (rows nStages,
  feedStage, R of both goldens); `optim14` ends fractional (Theory Guide
  quote, `N* = 37.07`).
* The corner identity (engine, Theory Guide `sec:column-relaxation`, the
  paragraph "Measured": the eight-stage superstructure at the integer vertex
  equals the ordinary seven-stage column to the printed digits) is quoted as
  the reason a corner can be trusted.
* Home: `continuous-relaxation`.
* Knob: none (the live relaxation runs of step 17 stay there; `leadsTo` step 17).

### Step 23 -- "Searching several integer variables"

* One idea: five families of search, what each costs, which the engine runs.
* Exhibit: ONE table (the only new table of the section), columns: family |
  what it evaluates | cost in simulations | what it certifies | in the
  engine.  Rows and the engine column (each with an `ENGINE_CITES` id,
  section 9):

  | family | in the engine today |
  |---|---|
  | exhaustive enumeration | `integer;` on ONE variable with `sqp`, `interiorPoint` or `nelderMead`: one whole inner optimisation per value, full table printed (`OptimizationDriver.cpp:628`, `2190`); a second integer variable is refused by name (`2194-2201`) |
  | neighbourhood (local) search on the integer lattice | MADS: mesh and frame floor of 1 for an integer variable, any number of them, mixed with continuous (`MADS.cpp:139`, `219-230`); stop `656-659` |
  | relaxation, then rounding to neighbours | `method columnRelaxation`: loose and tight relaxed steps (`OptimizationDriverColumn.cpp:876`, `888`), then stage counts floor-1 .. floor+2 (or r-1, r, r+1 when integral) times each moving feed at b*-1, b*, b*+1 (`1011-1021`, `1041-1050`), each an ordinary column re-optimised from two starts |
  | rounding inside a surrogate | `method bayesian`: an integer variable is rounded before every simulation (`BayesOpt.cpp:364-376`) |
  | branch and bound; outer approximation | literature only (origin `reference`): the tree of relaxed subproblems with bounds, and the alternation of NLP subproblems with a linear master problem; Viswanathan and Grossmann solved MT1 with the second |

  The last row is written as what those methods ARE and where they were
  used; the table's engine cell for it reads "reference" (the origin mark),
  with no sentence of absence.
* Slot S-L44a: the row for "several integer variables with `sqp` and
  `interiorPoint`" (C654 after C781).  Until lote 44 the cell shows the
  engine's refusal text as recorded (`OptimizationDriver.cpp:2197-2201`,
  already a sentence of the engine, quoted).
* Hand count (page): simulations of an exhaustive product against a
  neighbourhood, section 3 H4/H5.
* Homes: `integer-enumeration`, `integer-neighbourhood`.
* Knob: none.

### Step 24 -- "The column of 1993: how much of the space was visited"

* One idea: on MT1 the relaxation did not converge, the neighbourhood was 36
  tuples around an unconverged point, and the best of them sits on the
  neighbourhood's edge.  An optimum on the EDGE of the visited set is the
  signature of a search that has not arrived.
* Exhibit (engine golden rows + page + reference): a strip of the stage
  count from 3 to 39 with (a) the four counts the neighbourhood visited
  (36..39, page from `N* = 37.07` by the engine's rule), (b) the engine's
  best (golden `nStages` 36), (c) the paper's 30 (reference).  Under it the
  hand checks H1-H3 and H5 of section 3.
* The rows are the ones step 18 reads: ONE facts function
  (`mt1Facts()`), both steps import it; a test holds the two equal
  (one quantity, one value).  If step 18's typed "36.324", "37.324",
  "39.058" are still literals in the prose when this is built, the builder
  moves them to the facts function in the same slice (they are engine
  numbers typed in lesson prose today: finding F2, section 9).
* Slot S-L44b: the same strip for the lote-44 algorithm on MT1 (the proof
  C654 asks for: relaxed near 18.6, 30 stages, feeds 12 and 19, r 1.646) and
  the `optim17` run.  A box titled "After the repair (lote 44)" that is drawn
  only when the fixture exists.
* Homes: none.  No knob.

### Step 25 -- "What the end of a run certifies"

* One idea: three different statements, in order of strength, and which one
  each method prints.
  1. GLOBAL optimum: only by exhausting the integer space with each
     continuous subproblem solved to ITS global optimum, or by a bounding
     method on a convex problem.  A column's MESH equations are nonconvex,
     so even the enumeration of `optim06` certifies "the best of the local
     optima the SQP found, one per stage count, all on the table".
  2. LOCAL optimum in a declared integer neighbourhood: MADS on an
     all-integer problem stops when one poll at the mesh floor fails
     ("integer neighbourhood exhausted"); the column relaxation prints the
     best row of the tuples it ran.
  3. A FEASIBLE design with its balances closed and the replay identical to
     its table row: what every run certifies, pass/fail
     (`checkReplayClosure`, the fingerprint).
* Exhibit (engine, quoted lines of recorded logs, fixture): the three
  sentences the engine prints: "The relaxed optimum is a local one; nothing
  here proves it global." (`OptimizationDriverColumn.cpp:921`); "The relaxed
  value bounds nothing unless the relaxation found its global minimum ..."
  (`1285-1286`); "REPLAY fingerprint ... IDENTICAL (bit for bit)" (`1318-1320`).
* Exhibit (golden rows, page arithmetic): MT1's signed gap has the WRONG sign
  for a bound: relaxed 39.058 (Theory Guide) above the best column's
  `R + nStages` (page sum of two golden rows, H1).  A lower bound that lies
  above a feasible point is no bound.
* A box "MADS at the floor" (assumption mark): the poll is a set of
  directions, not all 3^p - 1 lattice neighbours, so "exhausted" means "this
  poll failed".  C781 found and fixed, on the lote-43 branch, a MADS that
  stopped beside a better neighbour; the wording of this box is re-read
  against lote 43/44 before the step goes live (section 7).
* Homes: `global-optimum`, `local-optimum`.
* No knob.

### Step 26 -- "Recall" and the limits

* Four recall questions (free text, answers shown on demand): what changes
  between N = 12 and N = 13; what a relaxed share of 0.5 means physically;
  why the best row on the edge of a neighbourhood is a warning; which of the
  three statements of step 25 an `integer;` enumeration gives.
* Limits rows (the chapter's `limits` array), three new: `minlp-local`
  ("every integer answer of the engine is the best of what was visited"),
  `minlp-truncation` (the count read by its whole part; removed when E1
  lands), `minlp-lote44` (what waits).

## 3. Numbers a reader can check by hand today

All `page` arithmetic on golden rows unless said; ONE function each.

* H1  Objective of the engine's MT1 design, engine form: `R + nStages` =
  1.32449845424 + 36 = 37.3245.  Paper form (one less): 36.3245.  Against
  the paper's 30.646 (reference): ratio 1.1853, the design costs 18.5 % more.
  (The BACKLOG's "+19 %" is this number rounded.)
* H2  The split is forced by the two purities.  Benzene fed:
  50 x 0.15 + 50 x 0.55 = 35 kmol/h of 100.  `D = F (z - x_B)/(x_D - x_B)` =
  100 x (0.35 - 0.001)/(0.999 - 0.001) = 34.970 kmol/h.  Golden `D` x 3600 =
  34.9699 kmol/h; golden `B` x 3600 = 65.0301; sum 100.0000; paper 34.97 and
  65.03.  The integer decisions cannot move D: the whole search is over the
  stage count, the feed stages and R.
* H3  Feed stage in the two numberings: golden `feedStage` 24 of 36 from the
  top is `b = 36 - 24 + 1 = 13` from the bottom (Theory Guide: feeds 13, 19;
  paper 12, 19).
* H4  The size of the posed integer space (page, from the case's candidate
  lists: 39 stages, reflux candidates 1..38, feed candidates 2..38): an
  ordinary column of N' stages inside the superstructure has N' - 2
  admissible positions for each feed, N' = 3..39, so
  `sum_{m=1}^{37} m^2 = 37 x 38 x 75 / 6 = 17 575` columns.  The builder
  holds this formula against the engine's admissibility rule
  (`OptimizationDriverColumn.cpp:1058-1082`) in a test that enumerates the
  tuples with the same three refusals; if the rule gives another count the
  page shows the rule's.
* H5  The neighbourhood: fractional `N*` gives four counts, each with 3 x 3
  feed positions: 36 tuples, two starts each, 72 continuous optimisations
  (the Theory Guide's Biegler variant checks the rule: 3 counts x 3
  positions x 2 starts = 18 runs, as printed there).  36 of 17 575 is 0.20 %
  of the space.  The paper's design is 36 - 30 = 6 stage counts below the
  lowest count visited.
* H6  Enumeration against MADS on the one-integer problem: `optim07`'s
  V_strip 0.0348205376337 over `optim06`'s 0.0347899822012 = 1.00088, MADS
  ends 0.088 % above the enumeration's best, at the same 14 stages (golden
  rows of both).  The simulation counts (126 against 74) are in
  `docs/audits/2026-11-24-optimizer-comparison.md`, already cited by the
  chapter (`ENGINE_CITES` id `audit`).
* H8  The relaxation's start (engine log line, recorded fixture; page for
  the sum): uniform reflux shares over stages 1..38 of a 39-stage
  superstructure give `N_active` = mean of (39 - k + 1) = (39 + 2)/2 = 20.5,
  and with the case's R = 1.8 the objective 22.3, which is the run's printed
  "objective at the case's start: 22.300000000000".  A fractional count the
  reader can compute before any optimisation; used in step 22.
* H7  A product of two integer boxes: p variables of 7 values each cost 7^p
  inner optimisations by exhaustive enumeration (7, 49, 343); a lattice
  neighbourhood of radius 1 has 3^p - 1 neighbours (2, 8, 26).  Pure page
  arithmetic, used by quiz item 3.

## 4. Quiz (six items; keys computed from rows by the facts module)

1. "A column case declares `nStages` from 8 to 14 and a feed stage from 4 to
   10, both integer.  How many inner optimisations does an exhaustive
   product cost?"  Key: 7 x 7 = 49 (page, H7).  Distractors 14, 26, 343.
2. "The MT1 run ends with 36 stages and the visited stage counts were 36 to
   39.  What does the position of the best say?"  Key: the best is on the
   edge of what was visited, so a better design may lie below; nothing was
   tried there.  Distractors: "36 is the optimum because every neighbour is
   worse"; "the relaxation proves no column under 36 exists"; "the purity
   cannot be met under 36".
3. "The relaxed objective of the MT1 run is above the objective of the best
   ordinary column found.  What follows?"  Key: the relaxed value is not a
   bound here; the relaxed problem was not solved (iteration limit).
   Numbers: Theory Guide value against H1's sum.
4. "The distillate rate of the engine's 36-stage design and of the paper's
   30-stage design agree.  Why?"  Key: the two purities and the feeds fix
   the split (H2: 34.97 kmol/h); it says nothing about the stage count.
5. "What is a relaxed reflux share of 0.5 on stages 1 and 2?"  Key: half the
   reflux enters at each of the two stages of a superstructure; a real
   column with split reflux, not a column with half a stage.
6. "Which run of the chapter can state that its answer is the best over the
   whole integer box it was given?"  Key: the enumeration of `optim06`, for
   the local optimum the SQP found at each count; MADS (`optim07`) and the
   relaxation's neighbourhood visit a part.  The key's two V_strip values
   are H6's rows.

Keys 1, 3 (number), 4 and 6 are computed in the test from the facts module;
2 and 5 are conceptual with the count 36..39 from `mt1Counts()`.

## 5. Two problems (worked solutions on demand)

* P1 "Cost of certainty on MT1."  Given the posed space of H4 and the
  neighbourhood of H5, and taking the cost of one continuous optimisation
  as equal for every column (a declared assumption): how many times more
  work is the exhaustive enumeration than the neighbourhood?  17 575 / 36 =
  488 (two starts each in both).  Then: which three reductions would a
  designer try first (bound the count from a shortcut estimate; move the
  two feeds together; start a second neighbourhood from the edge)?  The
  third is what C654 step (3) calls an adaptive neighbourhood.
* P2 "Read the split before the search."  A two-feed column, feeds of 60 and
  40 kmol/h with light-component fractions 0.20 and 0.50, top purity 0.995,
  bottoms 0.005: compute D by the balance of H2 (page: light fed 32 kmol/h,
  D = 100 (0.32 - 0.005)/(0.995 - 0.005) = 31.82 kmol/h), then say which of
  the case's variables remain for the optimiser and which of them are
  integer.  A new state, the same method as H2.

## 6. Concept homes

Checked 2026-12-20 in `generated/conceptLinks.json`: no home for any of
these exists; `lagrange-multiplier` (this chapter) and `kkt-conditions`
(`active-set-qp`) are the only optimisation homes; `equilibrium-stage` is
homed in `unit-operation-principle`.  Other chapters that use the terms
today (they need a mark at first mention, or a reasoned debt row, rule L4):
`columnNetworkLesson.ts` ("mixed-integer", "integer variable"),
`bayesOptLesson.ts` ("branch and bound"), and the tool text of
`OptimizersTool.tsx` itself.

| id | name | terms (narrow on purpose) | declared in step |
|---|---|---|---|
| `mixed-integer-program` | mixed-integer nonlinear program | "mixed-integer nonlinear program", "mixed-integer nonlinear programme", "mixed-integer program", "MINLP" | 20 |
| `integer-variable` | integer variable | "integer variable", "integer variables", "integer decision", "integer decisions" | 20 |
| `continuous-relaxation` | continuous relaxation | "continuous relaxation", "relaxed problem", "relaxed optimum" | 22 |
| `integer-enumeration` | exhaustive enumeration | "exhaustive enumeration", "integer enumeration" | 23 |
| `integer-neighbourhood` | integer neighbourhood | "integer neighbourhood", "integer neighbourhoods", "neighbourhood of ordinary columns" | 23 |
| `global-optimum` | global optimum | "global optimum", "global minimum", "globally optimal" | 25 |
| `local-optimum` | local optimum | "local optimum", "local minimum", "local optima" | 25 |

NOT declared, with the reason: `relaxation` alone (the tool `relaxation` and
"under-relaxation" of the recycle chapters use the word for another thing),
`enumeration` alone (seven other files use it for lists), `convex` (a dozen
chapters; its home belongs to `active-set-qp` or `interior-point`, a
separate item), `lower bound`, `superstructure` (explained inside step 16;
could be homed there later), `branch and bound` / `outer approximation`
(named once as literature; a home would promise an explanation the chapter
does not give).

Rule L8: each declaring step's first sentence names its concept.  Rule L5:
steps 16-18 gain marks to the new homes; the new steps mark
`lagrange-multiplier`, `kkt-conditions`, `equilibrium-stage`.

## 7. Documentation and what waits for lote 44

In the building slice (rule §3 of CLAUDE.md):

* Theory Guide: the registry's `theory:` stays `ch:sqp`.  The section cites
  `sec:column-relaxation`, `sec:column-relaxation-neighbourhood`,
  `sec:column-relaxation-witnesses`, `sec:mads-int`.  A NEW short subsection
  is needed because none of these states the problem class or the
  guarantees in one place: `\subsection{Integer decisions: the problem class
  and what a run certifies}\label{sec:minlp-what-is-certified}`, placed
  before `sec:column-relaxation` (same chapter of `docs/theoryGuide.tex`,
  near line 23012), citing `Kraemer2009`, `BieglerGrossmannWesterberg1997`
  and the bibliography entries of Viswanathan and Grossmann already present
  (theoryGuide.tex near lines 53256-53266).  The step notes cite it.
* EduTools Guide section of `optimizers`; `docs/tutorials-catalogue.md`
  "read by" for optim06, 07, 13, 14, 15 (and optim17); `docs/ai` file of the
  chapter; BRAIN line with its WEAK.
* `lessonReferences.json`: the entries for Viswanathan and Grossmann 1993,
  1990, Kraemer 2009, Biegler et al. 1997, Audet and Dennis 2006 exist
  (lines 4126-4265, 4806-4826); the new steps reuse their ids.

WAITS FOR LOTE 44 (nothing below is written as fact before it is in the tree):

* S-L44a (step 23): the engine row for several integer variables under
  `sqp` and `interiorPoint` -- its file:line, its stop rule, its printed
  table.  Today the engine's own refusal is quoted.
* S-L44b (step 24): the `optim17` case: its `expected` rows, its outerDict,
  its header's claim; whether it is small enough for a LIVE run in the page
  (the WASM engine, serial back end `EvaluationPool.H:51`); if it is, ONE
  knob (candidate: the upper bound of one integer box, so the reader sees an
  optimum leave the edge), declared in `DOMAINS`.
* MT1 after C654: relaxed value, stage count, feeds, r of `optim14`'s
  re-recorded golden; H1, H3, H5, quiz items 2 and 3 and step 24's strip are
  all READ from rows, so they follow the golden; the PROSE of steps 18 and
  24 ("on the edge", "does not reach") must be re-read, because the
  conclusion may invert.  If MT1 then reaches 30 stages, step 24 keeps the
  12-07 run as a RECORDED fixture ("before") beside the new golden
  ("after"): the lesson about the edge is worth keeping.
* Step 25's MADS box against the lote-43 fix (C781: "MADS que parava ao lado
  de um vizinho melhor").
* E1, if Main takes it: step 21's exhibit B and the limit `minlp-truncation`.

## 8. Requests to Main (engine)

* E1  `nStages` (and `feedStage`) read through `Dictionary::lookupCount`, so
  `nStages 12.5;` is refused by name instead of truncated in silence
  (section 1; four reading sites).  Case dictionaries stay compatible: a
  whole number written `12` or `12.0` passes.
* E2  The relaxed objective, `N*`, the KKT error and the IP status of the
  loose and tight steps, and the neighbourhood table, as rows of the result
  JSON (today they are log lines and `columnRelaxation` CSV rows, so no
  golden pins them and the page can only quote the Theory Guide).
* E3  `OptimizationDriverColumn.cpp:936` cites
  `OptimizationDriver.cpp:2073-2081` for the one-integer limit; the limit is
  at `2190-2201` in this tree (a stale line reference in a comment).

## 9. Independent check: every claim about the search, against `src/`

Read in this tree (merge of `claude/choupo-simulator-new-session-s494v2` at
e48161c5b6), 2026-12-20.  A claim marked CHANGED differs from what the task
brief or an existing text says.

| claim | evidence | verdict |
|---|---|---|
| an `integer;` variable needs whole bounds | `OptimizationDriver.cpp:315-318` | holds |
| with `sqp`, `interiorPoint`, `nelderMead` an integer variable is enumerated, one fresh inner driver per value | `OptimizationDriver.cpp:627-628`, `2183-2190`, `2221` | holds |
| a second integer variable is refused there | `OptimizationDriver.cpp:2194-2201` ("more than one `integer;` variable ... the exhaustive product is not supported yet") | holds; lote 44 changes it |
| the enumeration prints every row, failures included, and replays the best | `OptimizationDriver.cpp:2397-2421` | holds |
| MADS takes integers natively, any number, mixed | `OptimizationDriver.cpp:599-604`, `1092-1098`; `MADS.cpp:139`, `219-230` | holds |
| MADS stops "integer neighbourhood exhausted" only when EVERY variable is integer and one poll at the floor fails | `MADS.cpp:657-659` (`allInt && floorAll && outcome == "unsuccessful"`) | holds; on a MIXED problem (optim07) the stop is the poll size, `655-656` |
| that stop proves all lattice neighbours worse | `MADS.cpp:235` (directions from a Householder/Halton set, not the 3^p - 1 neighbours) | DOES NOT HOLD as a proof; step 25 says "this poll failed"; C781 confirms the defect existed |
| the Bayesian method rounds integers | `BayesOpt.cpp:364-376`, announced `392-393` | holds |
| `columnRelaxation` refuses a declared `integer;` variable | `OptimizationDriver.cpp:614-624` | holds: its integers are the case's share lists, not `integer;` variables.  The message says the neighbourhood "is not built yet (C587 S-B4b)" while `OptimizationDriverColumn.cpp:930-1287` builds it: stale wording, part of E3 |
| the relaxation is a bypass/efficiency relaxation | grep `bypass` in `src/outerDriver`, `src/unitOperations/distillation`: nothing | CHANGED: the engine's relaxation is the reflux/feed SHARE superstructure (`OptimizationDriverColumn.cpp:44-70`, Theory Guide `sec:column-relaxation`); bypass/efficiency is literature only (Q3) |
| neighbourhood counts: floor-1, floor, floor+1, floor+2, or r-1, r, r+1 when within 1e-3 of an integer | `OptimizationDriverColumn.cpp:1011-1021` | holds; so "±1" is exact only for an integral relaxed count |
| each MOVING feed at b*-1, b*, b*+1; a one-stage feed fixed | `OptimizationDriverColumn.cpp:1044-1047` | holds |
| inadmissible neighbours are listed, not run | `OptimizationDriverColumn.cpp:1058-1082`, `1227-1230` | holds |
| two starts per neighbour, replay fingerprint pass/fail | `OptimizationDriverColumn.cpp:1149-1150`, `1318-1323` | holds |
| the run says the relaxed optimum is local and the gap is not a bound | `OptimizationDriverColumn.cpp:921`, `1283-1286` | holds |
| branch and bound, outer approximation in the engine | grep over `src/` for both names and for "MINLP", "mixed-integer": no hit | literature only |
| a fractional stage count is refused | `DistillationColumn.cpp:613` and three siblings: `static_cast<int>(lookupScalar)`; run of section 1 | DOES NOT HOLD: truncated in silence (E1) |
| MT1 has 115 relaxation variables (case header `flowsheetDict`, lesson step 18) | the run's own listing (scratch run of this slice, log lines 28-33): 2 declared variables, reflux shares on stages 1..38, each feed's shares on stages 2..38: 2 + 38 + 37 + 37 = 114; rows: 3 share sums, 72 cumulative rows, 2 declared constraints | DOES NOT HOLD: 114 (finding F3) |
| "+19 %" (BACKLOG C654) | H1: 36.3245 / 30.646 = 1.1853 in the paper's form; 37.3245 / 31.646 = 1.1794 in the engine's | holds in the paper's form (18.5 %); the page states the form |

Findings on the existing chapter (not this slice's to fix, listed for the
builder):

* F1  Step 16's body says the neighbours of a fractional count are listed
  from `RC.neigh`; the rule above gives FOUR counts for a fractional `N*`.
  The builder checks `RC.neigh` against `1011-1021`.
* F2  Step 18 types 36.324, 37.324, 39.058, 30.646, 31.646, 34.97 in prose.
  The first two are sums of golden rows and belong in a facts function
  (rule: no engine number typed in lesson prose); the others are Theory
  Guide / paper values and stay as marked quotes.

* F3  "115 variables with R and D" in step 18 and in the header of
  `optim14`'s `flowsheetDict`: the run lists 114 (table above).  The builder
  computes the count from the case's lists (page) and the header is
  corrected by Main with the next record of the case.

## 10. Open questions for the architect

* Q1  Ship steps 20-26 before lote 44 with the two slots boxed as "waits
  for the engine", or hold the whole group until `optim17` runs in the page?
  Recommendation: build now on today's rows (steps 20-23, 25, 26 do not
  depend on lote 44), keep step 24's "after" box and S-L44a empty.
* Q2  (closed in this slice) MT1 has 114 relaxation variables by the run's own listing; the case header and step 18 say 115 (F3).
* Q3  The bypass/efficiency relaxation: is there a verified primary source
  in `~/Choupo-Literature` to cite?  Without one, step 22 names only the
  engine's share superstructure and Viswanathan and Grossmann's device.
* Q4  E1 (refuse a fractional count): take it into lote 44, so that step 21
  can show a refusal instead of a silent truncation?
* Q5  The seven homes: `global-optimum` and `local-optimum` could instead be
  homed in `nonlinear-systems`/`active-set-qp`; here they sit where the
  student first needs them.  Accept, or move.

## 11. Acceptance of the building slice

Steps 20-26 in `optimizersLesson.ts`; facts in a new
`optimizersMinlpFacts.ts` (golden rows of five cases through the existing
golden reader; `mt1Counts()`, `mt1Facts()`); one fixture + generator
(`c1001_minlp_runs.py`, `--check`, `generated_artefacts.py`, `REUSE.toml`);
tests `gui/tests/optimizersMinlp.test.ts` (H1-H7, quiz keys, the tuple
enumeration of H4, step 18 = step 24 on shared rows);
`lessonQuiz.test.ts` counts; concept links regenerated, L4 debt zero or
reasoned; the four documentation items of section 7; gates of the builder
brief section 4.  Estimated two slices: (A) steps 20-23 and the homes, (B)
steps 24-26, quiz, problems, Theory Guide subsection.

## Architect's decisions (2026-12-20)

* Q1: build steps 20-23, 25, 26 now on today's rows; step 24's "after" box and S-L44a stay boxed as slots that name lote 44.
* Q3: no verified primary source for a bypass/efficiency relaxation is in the tree; step 22 names only the engine's share superstructure (Kraemer 2009).
* Q4: E1 (refuse a fractional stage count through `Dictionary::lookupCount`) is requested from Main for lote 44; until it lands step 21 shows the recorded silent truncation and says so.
* Q5: `global-optimum` and `local-optimum` are homed here (this is the first chapter that has to say what a run certifies); a later numerics chapter marks them.
* F3: the count of relaxation variables is 114 (the run's own listing); lesson step 18 and the case header comment are corrected in the build slice.
