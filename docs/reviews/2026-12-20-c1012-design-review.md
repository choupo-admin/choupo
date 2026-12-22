# C1012 design review -- KKT shown as such, bilinear global optimisation, heat-exchanger and water networks

Kind: INDEPENDENT REVIEW of `docs/design/c1012-optimisation-kkt-global-networks.md`
at `ace6f18516` (branch `design/c1012-optimisation-gaps`).  Date: 2026-12-20.
The design was read against the code of that commit and was not edited.
Runs below are scratch copies OUTSIDE the tree; nothing here is a golden.
Two binaries were used and every number says which:

* **P** = the primary checkout's `choupoSolve` (banner commit `369bdaa37a`);
* **W** = this worktree's own build of `ace6f18516` (`make all -j4`).

Verdict: the design is sound in its decisions (D1-D5, R1-R3) and nearly
every `file:line` is right.  Its measurements reproduce.  Three things
change the plan: (1) the pooling case's "two starts, two certified answers"
is reachable TODAY with no engine change, by a formulation the design did
not try, so E5, E6 and E7 stop being blockers and E7 (the change that
reaches every case) is not needed; (2) the optim04 "kink" is a plateau of
the constraint and a JUMP of the optimal value, and the page must say that;
(3) the relaxation table of D5 must be computed on the case AS RUN, and the
design speaks of lower bounds on a problem that is a maximisation.

Grades: S1 must change before building, S2 should change, S3 note.

## A. What was reproduced

### A.1 `file:line` claims (read at `ace6f18516`)

| claim | review |
|---|---|
| `OptimizationDriver.cpp` 335-360 (weightedSum), 544-557 (starts, stream channel), 1551-1554 (sign convention, `tol`-scaled equality), 1575, 1745-1747, 1772-1788, 1799-1800, 1815-1821, 1842, 1849-1861, 1889-1905, 1910-1921 | equal |
| `SQP.cpp` 847-859, 886-891, 938-939, 961-964, 1108-1110, 1114-1130, 1247-1266, 1623-1625 | equal |
| `OptimizationDriverIP.cpp` 476-490, 493-506, 508 | equal |
| `DesignSpec.cpp:83`, `DesignSpec.H:155`; no `complement` in `OptimizationDriver.*`; no `multiStart` in `src/outerDriver` | equal |
| `Mixer.cpp:399`, `Splitter.cpp:104-110`, `ConstraintSpec.H:98-101`, `ResponseExtractor.cpp:128-135`, `OptimizationDriver.H:126-135`, `:137-140`, `:205` | equal |
| `ResultEmitter.cpp:480` the only `"multiplier"` key; `expected` of optim04 and optim09: no multiplier or KKT row | equal (grep count 0 and 0) |
| `optimizersLesson.ts:228-257` (hand-recorded multipliers), `:678`, `:1216-1217`; `activeSetQpLesson.ts:54`; `theoryGuide.tex:21583` | equal |
| `PinchPass.H:28-75`; `pinch-programme-scope.md:3-17`, `:19-25`; the word "optimal" forbidden in `check_pinch.py` (lines 297, 680); `check_pinch_p2.py` does not exist | equal |
| "The pinch page has 17 steps to 'Feasible matches and the CP rule' and stops at the unranked candidate table" | **NOT equal**: `pinchLesson.ts` has 11 steps; the CP rule is step 10; step 11 is the grand composite curve; step 5 is already "Total annual cost and the choice of the approach" (finding S3-2) |
| `VariantSelection.H` | exists at `src/unitOperations/flowsheet/VariantSelection.H` (the design gives no path) |
| gate `check_one_number` (acceptance of S2) | **no such script in the tree** (`git ls-files` has no `check_one_number*`; CLAUDE.md names it, nothing implements it) (finding S2-7) |

### A.2 optim04: the multiplier against perturbed re-runs

Scratch copy of `optim04_membrane_recovery_scaling`, the calcite limit moved.

| limit | objective | `nMods` | lambda | design | P | W |
|---|---|---|---|---|---|---|
| -0.01 | 0.3818022 | 5.798736 | 1.2027 | equal | yes | equal to P |
| 0 | 0.3974514 | 6.113726 | 1.1808 | equal | yes | equal to P |
| +0.01 | 0.4091590 | 6.358730 | 1.1607 | equal | yes | equal to P |
| +0.05 | 0.4575258 | 7.446682 | 1.0855 | equal | yes | equal to P |
| +0.02 (the quiz's fifth run) | 0.4206675 | 6.605053 | 1.1411 | new | yes | equal to P |

All four rows of the design reproduce to the printed digits (P: exit 0,
2 iterations, 25 simulator runs at the shipped limit, stationarity 1.039e-06,
complementarity 5.567e-07, `streams.feed.P = 1000000.000000` on its minimum).
Forward price 1.17076 against the mean multiplier 1.17075.  The fifth run
gives the quiz its key: the mean of the two end multipliers predicts
0.3974514 + 0.02 x (1.1808 + 1.1411)/2 = 0.4206704 against 0.4206675 run
(3e-6); the shipped multiplier alone predicts 0.4210674 (4e-4 high).

The backward step is NOT a kink (finding S2-1).  Plain runs of the same
copy with the optimiser removed, `feed.P` 10 bar (P):

| `nMods` | `water_recovery` | `maxSI_calcite_wall` |
|---|---|---|
| 5.90 | 0.386919 | -0.005729 |
| 5.99 | 0.391430 | -0.001939 |
| 5.999 | 0.391879 | -0.001560 |
| 6.000 | 0.391929 | -0.00151770 |
| 6.04 | 0.393878 | -0.00151770 |
| 6.07 | 0.395335 | -0.00151770 |
| 6.08 | 0.395820 | -0.001381 |
| 6.10 | 0.396788 | -0.000562 |

The objective is continuous through the whole element.  The CONSTRAINT is
flat from 6.00 to about 6.075 (the maximum over elements stays on the last
whole element until the fractional one overtakes it).  For a limit at the
plateau's value the optimum moves from 6.00 to about 6.075 at no cost in the
constraint, so the OPTIMAL VALUE jumps by about 0.0037 (0.3919 to 0.3956).
That jump, not a change of slope, is the 33 % of the backward step:
(0.3974514 - 0.3818022) = 0.01565 = 0.0119 (the price over 0.01) + 0.0037.
Inside one piece the price holds: limits -0.004 and -0.006 give 0.3889808
and 0.3865962, slope 1.1923, mean multiplier 1.19225.  A limit of -0.002
(inside the plateau's reach) ended `stopped (line search failed ...)`,
exit 1.

### A.3 The pooling flowsheet (reconstructed from the design's section 2.2)

Benzene/toluene package of `optim01`, three feeds at 3 / 1 / 2 mol % toluene,
two splitters, three mixers, seven variables (three feed flows 0-300 kmol/h,
four split fractions 0.001-1), four constraints, `weightedSum` objective,
`options { maxIter 80; }`.  The design does not print its dictionaries, so
this is the reviewer's reconstruction.

| start | design | P | W |
|---|---|---|---|
| sqp, A=B=C=50, splits even | CONVERGED, 4 it., 134 runs, 399.2 | CONVERGED, 4 it., **71 runs**, 3.992000e+02, lambda 1.2012e+05 and 7.1856e+03, stationarity 7.6e-10 | equal to P (71 runs) |
| sqp, A=10 B=C=90, 0.1/0.9 | CONVERGED, 7 it., 220 runs, same | CONVERGED, 7 it., **115 runs**, same point | equal to P (115 runs) |
| sqp, four X-side starts (60/5/60, 50/1/50, 40/10/40, 30/0/30; splits 0.9/0.1) | all four: QP did not settle within 200 changes, exit 1 | all four the same sentence, exit 1; "best objective" 1.2097e+03, 1.1764e+03, 1.2280e+03, 1.2600e+03 | equal to P, all four |
| interiorPoint, A=45 B=5 C=45 | iteration limit 80, 399.0, not certified | **CONVERGED**, 51 it., 417 runs, 3.991999e+02 (splits 0.9/0.1: the design does not give its splits) | equal to P |
| sqp at the X-side point (B=0, nothing to Y, bounds at 0) | exit 2, "Mixer: total inlet flow is zero" | exit 2, the same sentence | equal to P |

Agreement: the optimum, both multipliers to five digits, the QP sentence on
the four X-side starts, the infeasible "best objective" of a stopped run
(E9) and the zero-flow refusal.  Not equal: the simulator-run counts (71 and
115 against 134 and 220) and the interior-point ending; the design's options
block is not in the document, so neither is a contradiction, and neither
changes a conclusion.

### A.4 What the design did not try (decides E5, E6, E7)

**A named carrier stream.**  The same flowsheet with one more inlet on each
blender (`KX`, `KY`: 0.01 kmol/h of the carrier component, 0 % tracked
component), split bounds at 0.  No product is ever empty, a product's
fraction is always defined, no mixer sees a zero inlet.

| start | P | W |
|---|---|---|
| A=B=C=50, splits even | CONVERGED, 3 it., 56 runs, **4.003100e+02**, A 0, B = C = 100 kmol/h, all to Y | equal to P |
| A=10 B=C=90, 0.1/0.9 | CONVERGED, 3 it., 55 runs, 4.003100e+02 | equal to P |
| A=50 B=0 C=50, all to X | CONVERGED, 6 it., 100 runs, **1.004800e+02**, A = C = 50.0 kmol/h, B 0; `X.x`, `X.F`, `Y.x` ACTIVE | equal to P |
| A=45 B=0 C=55, all to X | CONVERGED, 6 it., 100 runs, 1.004800e+02 | equal to P |
| A=50 B=1 C=50, 0.99/0.01 | QP did not settle within 200 changes, exit 1 | equal to P |
| A=50 B=0 C=50, 0.95/0.05 | the same sentence, exit 1 | equal to P |

Two starts, two answers (400.31 and 100.48), each with the engine's KKT
certificate, with the grammar and the units of today.  The basin the SQP
sees around the lower one is narrow: a start that sends anything to Y from
the 3 % pool ends in the QP's cycling sentence.

**One variable per splitter.**  `fractions ( $u 1 )`, the splitter's own
normalisation making the share u/(1+u), u in [0.001, 1000]; five variables,
no direction along which nothing changes.  P: the even start converges to
399.2 (6 it., 76 runs); of five X-side starts two end in the same "did not
settle within 200 working-set changes" and three in "QP subproblem
INFEASIBLE at this iterate".  W: equal to P, run for run.  So the cycling does NOT disappear when the
redundant direction is removed (the parametrisation differs from a true
complement, so this is evidence, not proof): E12 is a request in its own
right, not a consequence of E6.

## B. Findings

### S1 -- must change before building

**S1-1. The pooling exhibit does not wait for E5, E6, E7; E7 is not needed.**
Evidence: A.4.  The design makes section 3 of `global-optimisation` and the
whole of S7 wait for three engine requests, one of which (E7) changes what a
mixer returns in every case and would need a full sweep.  A carrier stream
on each blender is a NAMED stream (the balances rule), it keeps every
product defined, and the engine then certifies both points today.  Cost: the
objective carries the carrier (400.31 and 100.48 where the pure statement
gives 400 and 100), stated in the case header and on the page; a smaller
carrier flow was not measured.  Decision proposed: S3 ships the case with
the carrier streams and TWO recorded starts with their certificates; S7 is
deleted; E7 is withdrawn (open question 3 of the design: a zero stream does
not need to become a legal state for this item); E5 and E6 lose "blocks".

**S1-2. The relaxation table of D5 must be the relaxation of the case AS
RUN, and its direction is wrong in the text.**  Evidence: the case is
`sense maximise` (profit).  For a maximisation the convex relaxation gives
an UPPER bound and an engine run a LOWER bound; the design says the
opposite throughout ("lower bounds (McCormick relaxation) ... every upper
bound is an engine run", sections 0, 2.4 rows 6-7, S4's acceptance).  And
the engine's point is not the textbook's: 399.2 with the 0.001 split bounds,
400.31 with carriers.  A table computed "on the instance's declared numbers"
from the published statement would bound 400: with the carriers the engine's
run (400.31) would EXCEED the page's bound, and with the split bounds the gap
would never close.  Decision proposed: (a) pose the page in one direction and
say it once (either the case minimises cost less revenue, or the page says
"the relaxation bounds the profit from above"); (b) the generator reads
prices, limits, bounds and carrier flows from the case's dictionaries, never
from typed constants, and relaxes THAT problem; (c) the test asserts, per
node, bound >= best CONVERGED engine objective in the node minus the
golden's band, and equality within the stated gap at the closing node.

**S1-3. "Best of N" must be taken over CONVERGED rows only, and the test
must say so.**  Evidence: the four stopped X-side runs print `best
objective: 1.209722e+03` to `1.259957e+03` (P) for infeasible iterates,
three times the true optimum.  A generator that takes the maximum of the
objective column would publish 1259.96 as the best of N.  Decision proposed:
each row carries the engine's status word; the "best" is computed over rows
whose status is CONVERGED; a stopped row shows its status and NO objective
in the comparison column; the vitest holds exactly this.  This stands with
or without E9.

### S2 -- should change

**S2-1. optim04's backward step is a plateau and a jump, not a kink.**
Evidence: A.2.  The response the optimum rides (`maxSI_calcite_wall`, a
maximum over elements) is flat for about 0.075 of an element after each
whole one; the optimal value is DISCONTINUOUS in the limit there.  The
design's sentence ("the response has a KINK at every whole element ...
valid on the smooth piece") and the test ("flagged by the crossing of a
whole `nMods`") must be rewritten: the generator records the plateau (two
plain runs either side, as in A.2) and step 31 shows the jump with its
size.  It is a better exhibit than a kink: a price says nothing about a
limit at which the active element changes.  The same structure makes a
limit near the plateau end `stopped` (measured at -0.002): the generator's
limits must be chosen away from it and the test must assert each run's
status.  For the engine session (new, not for this item): whether a
fractional last element should be allowed to lower a maximum-over-elements
response is a modelling question of the membrane vessel (request E13 below).

**S2-2. E12 is not a consequence of E6.**  Evidence: A.4, second block.
Decision proposed: E12 is measured first (which rows cycle; the working-set
history of one failing QP), then fixed; E6 is kept as a convenience (it
removes the stderr warning of `Splitter.cpp:104-110` on every evaluation and
the 0/0 the same lines produce when both fractions reach a zero bound: read
from the source, not run).

**S2-3. E5 has a second, smaller locus, and neither exhibit needs it.**
Evidence: the engine already evaluates declared expressions of responses
after a solve (`src/core/ExprEval.H:32-51`, `src/reporting/ComputedReport.cpp:55-135`,
`variables { X { compute "a.Q + b.Q"; } }`), but `extractResponse` does not
read them (no `computed` in `src/outerDriver`).  Stream responses already
include component mass flows (`m_<c>`, `ResponseExtractor.cpp:131`, `:170`).
A constraint on a computed variable would give the balance form
(`Y.m_S - 0.015 * Y.F_mass`) AND products of responses with one grammar and
one home, where `terms` in `ConstraintSpec` would be a second grammar for a
linear case only.  The water network does not need E5 either: its limits are
inlet and outlet concentrations of operations that are never empty, which is
`w_<c>` of a stream, today's grammar.  Decision proposed: E5 becomes
"a declared computed variable is readable as a response", priority low,
blocks nothing in C1012.

**S2-4. E2 is two requests, and the second one blocks the network chapter.**
Evidence: a `heater`'s outlet temperature is a RESULT, never a spec
(`src/unitOperations/heatTransfer/Heater.cpp:71-78`), and a `heatExchanger`
is rated from `U` and `area` only (its dictionary keys: `U`, `area`, `model`,
geometry; no duty or outlet-temperature key).  So section 6 of
`heat-exchanger-network` (areas as variables, target temperatures as
constraints) has utility DUTIES as variables too and the four target
temperatures as `equals` constraints, whose multipliers are printed per
`tol` (`OptimizationDriver.cpp:1554`, `:1852-1854`; the design's own 1.2
item 5).  "The multipliers of the temperature constraints read as prices"
therefore waits for the equality half of E2, which the design lists only
under step 29.  Decision proposed: E2a = active bounds with multipliers
under SQP; E2b = an equality's multiplier in the response's units (and the
same check for the interior-point rows, not read here); E2b is named as a
dependency of S5 section 6, or that section uses `atLeast`/`atMost` pairs.

**S2-5. `hen01` cannot be both the MER network and the optimisation case,
and its areas must not be typed.**  Evidence: a case has one `outerDict`
with one `type`; the design asks `hen01` to show "current = target" (S5
acceptance) and to run `method sqp` on its areas (section 3.3 row 6).  With
rated exchangers the utilities equal the targets only for the exact areas.
Decision proposed: `hen01` carries a design spec that SOLVES the areas for
the terminal temperatures of the hand design (precedent
`designSpec01_triple_equal_areas`), `hen02` the cross-pinch variant, and a
third case (`hen03_fixed_structure_cost`) the optimisation.  Feasibility
checked by the reviewer by hand on `pinch01`'s own table (arithmetic, not a
run; S0 (a) runs it): below the pinch both cold streams reach the pinch and
only H2 satisfies the CP rule, so H2 is SPLIT (H2-C1 125 kW, H2-C2 115 kW,
H2 exhausted at 240 kW), C2's first 20 kW come from H1 (90 to 80 C, away
from the pinch), H1's last 40 kW go to the cooler; above, H1-C1 120 kW, C1
heater 17.5 kW, C2 heater 90 kW: 107.5 and 40 kW with seven heat-transfer
units (four exchangers, two heaters, one cooler), one splitter and one
mixer on H2 (branch CP between 2.5 and 5.0 kW/K keeps both approaches), and
the unit order is acyclic (no tear stream).  All shipped units.

**S2-6. The water chapter's regenerator needs E10; say so now.**  Evidence:
the 63 registered unit operations hold no declared-recovery separator for a
dissolved species; the only specification-driven separator is gas-solid
(`src/unitOperations/separation/GasSolidSplitter.H`, "applies the split the
user states").  A `conversionReactor` (declared `conversion`,
`ConversionReactor.cpp:216`) destroys a contaminant but leaves its product
in the water, which is treatment, not regeneration to a lower concentration
of everything tracked; a flash or stripper makes the removal a result of
real physics.  The operation itself is feasible today as the design says
(`mixer` of the water with a load stream; limits on `w_<c>`).  Decision
proposed: E10 is a firm request (the liquid sibling of `gasSolidSplitter`,
the removed contaminant leaving as a NAMED stream), S6's sections 1-2 (reuse
without regeneration) do not wait for it, section 3 does.  Water cases need
binary W: P refuses the current `water` record (reproduced on a copy of
`process03_recycle`: "PolynomialCp: at most 5 coefficients (a0..a4)").
The same copy runs with W (exit 0), so the refusal is the age of the primary
binary, not a defect of the record.

**S2-7. Acceptance of S2 (KKT vectors) names a gate that does not exist.**
Evidence: A.1 last row.  Decision proposed: the acceptance is a vitest of the
facts module: the component-by-component residual summed from the engine's
rows equals the engine's `kktStat` row to its printed digits.

**S2-8. "The word 'global' appears on no engine row" cannot be a grep.**
Evidence: the chapter id, its title and two existing homes contain the word,
and the engine's own sentences use it in the negative
(`OptimizationDriverColumn.cpp:921`: "nothing here proves it global";
`:1285`).  Decision proposed: rows are typed (`origin: "engine" | "page"`);
the test asserts (i) no engine-origin row has a field or label claiming a
global optimum, (ii) the fixed sentence "the best of N local runs; no run
bounds what was not visited" stands under every multi-start table, (iii) the
statement that closes the gap is a page-origin row.  With S1-3 this makes the
claim honest and testable.

**S2-9. The instance.**  Evidence: no literature folder in this environment
either; the design's numbers are a recollection.  The reviewer's own
arithmetic on the recollected statement (not a citation): the three
variants usually attributed to the same paper all leave ONE product empty at
the best point (in the base statement X is empty at 400 and Y at 100), so an
empty product is intrinsic to that instance and no sibling removes it.
Options, in the order proposed: (a) the case is Choupo's OWN instance (its
own declared prices and qualities, with the carrier streams), the primary
cited for the PROBLEM CLASS and for the phenomenon only, so no number waits
for a paper and none is typed from memory; the page's own bound table then
certifies its best point; (b) the published statement, read from the primary
by the architect (ACM SIGMAP Bulletin; whether the publisher's archive is
open was NOT checked here), with the header saying which numbers are the
paper's.  A compilation or a model library is never the origin of the
numbers.  Species (open question 4): the catalogue holds real sulfur
species (`3Methylthiophene`, `2Ethylthiophene`, `benzoBThiophene`, `H2S`),
but a blend limit in mole per cent of one thiophene is not the refinery's
weight per cent of sulfur, so a real species would add a unit conversion
that teaches nothing here.  Decision proposed: two real hydrocarbons, the
header and the page stating "the mole fraction of <component> plays the part
of the quality that is limited"; no species named sulfur.

### S3 -- notes

**S3-1.** `optimizersLesson.ts:270` says "A KKT certificate with four
numbers"; the engine prints five (`OptimizationDriver.cpp:1889-1905`).  S1
reconciles the sentence with step 27 (four conditions, five printed
quantities because primal feasibility is split).

**S3-2.** The pinch page is 11 steps, ends on the grand composite curve and
already has a cost step (step 5).  `heat-exchanger-network` section 6 must
link to it and not restate the trade-off; its cost is a `weightedSum`, so
LINEAR in area (declared so), since no area-to-cost response is read here.

**S3-3.** Symbols.  The QP chapter writes lambda for equalities and mu for
inequalities (`activeSetQpLesson.ts:70-72`), the Theory Guide mu_k
(`theoryGuide.tex:21581`), the engine prints `lambda` for both.  Step 27
states the mapping once; `check_lesson_notation` holds it.

**S3-4.** Home of `kkt-conditions` (open question 2): move it, as proposed.
`active-set-qp` stands BEFORE `optimizers` in the tree
(`curriculumTree.ts:801`, `:803`), so its first mention links forward; its
step 1 keeps the specialised derivation.  Both chapters use `g <= 0`.

**S3-5.** D1 places KKT after the MINLP group although the reader meets
"KKT satisfied" from step 4 on.  Renumbering 26 steps is churn; keep 27-32
and add a forward link at step 4 and at step 25.

**S3-6.** E8: a "seeded count of starts" puts a random draw in a golden.
A declared LIST of starts only.

**S3-7.** S0 should add: (e) the carrier-stream pooling runs of A.4 with a
smaller carrier (1e-3, 1e-4 kmol/h) to choose its size; (f) one failing QP's
working-set history for E12.

## C. The six challenges, answered

1. **Requests.**  Minimal and well located, with four corrections: E7
   withdrawn (S1-1); E5 relocated and demoted (S2-3); E2 split, E2b blocking
   S5 section 6 (S2-4); E12 independent of E6 (S2-2).  E10 firm (S2-6).
   Order in section D.
2. **Open question 1 (D5).**  Legal page arithmetic, under a rule the tree
   already follows (`gui/src/ui/methods/copArithmetic.ts:15-25`: "No physics
   is computed here"; `bin/curate/c633_page_arithmetic.py`: a ratio or a sum
   never scores, a property law or a physical constant does).  Proposed rule,
   to be written in `settled-contracts.md` with this item: a page may compute
   a number when ALL hold: (i) its inputs are the case's declared numbers
   read from its dictionaries, or engine rows; (ii) it uses no property, no
   correlation, no physical constant, no equation of state (zero on the K and
   N signals of the C633 measure); (iii) the engine prints no such quantity
   (if it does, the page reads the engine's row); (iv) it lives in ONE named
   module and is labelled on the page as the page's arithmetic; (v) it is
   computed twice by independent routes (build-stage generator and test);
   (vi) where it meets an engine number, the test asserts the relation
   between the two (S1-2 (c)).  McCormick envelopes and a bound by vertex
   enumeration satisfy (i)-(vi); the concentration-interval table of the
   water chapter satisfies them only until an engine pass exists (E11), as
   the problem table did before `pinchPass`.
3. **"Best of N" and "global".**  Honest; testable only as S1-3 and S2-8.
4. **Networks.**  HEN: feasible with shipped units, three cases instead of
   two, areas solved by a design spec, E2b for the prices (S2-4, S2-5).
   Water: the operation is a `mixer` with a named load stream; no shipped
   unit is a regenerator (S2-6).
5. **Instance and species.**  S2-9.
6. **Slices.**  S1 testable as written once S2-1 changes its backward-step
   assertion; S2 names a missing gate (S2-7); S4 by S1-2, S1-3, S2-8; S5 by
   S2-5; S7 deleted (S1-1).  Rule 3 is listed in section 4 of the design but
   not in each slice's acceptance column: every building slice's row must
   carry the four (Theory Guide label, the tool's Theory link in
   `modelDocs.ts`, Tutorials Guide and catalogue and `docs/ai`, PDFs).

## D. Requests in the order proposed for the engine session

| # | id | request | why here |
|---|---|---|---|
| 1 | E9 | a stopped run does not call an infeasible iterate "best objective" | S; four of six pooling starts print it; every multi-start table reads this line |
| 2 | E12 | the active-set QP's "did not settle within 200 working-set changes" on the pooling starts: measure, then an anti-cycling rule | decides how many of N starts end with a certificate; not cured by removing the redundant variable (A.4) |
| 3 | E3 | an `optimisation` block in the result JSON (status, multipliers with constraint values, active set, the five certificate numbers) | the home of every KKT row; replaces hand-recorded multipliers and the generator's log scraping |
| 4 | E2a | SQP prints active bounds with their multipliers | step 29; optim04's optimum is on `feed.P` min |
| 5 | E2b | an equality's multiplier in the response's units | step 29 and the HEN prices (S2-4) |
| 6 | E1 | gradients of the objective and of each active constraint at the optimum, and the Lagrangian gradient by component (inside E3's block) | step 29 |
| 7 | E10 | a declared-recovery separator for a dissolved species, the removed part a named stream | water chapter section 3 |
| 8 | E6 | `complement` on an optimisation variable | removes the splitter's warning and the 0/0 at two zero fractions; no longer a blocker |
| 9 | E8 | multi-start from a declared LIST of starts | replaces the generator's N copies |
| 10 | E5 | a declared computed variable readable as a response | general; blocks nothing here |
| 11 | E4 | second-order check at a certified point | one box of step 32 |
| 12 | E13 (new) | membrane vessel: a fractional last element lowers a maximum-over-elements response for about 0.075 of an element after each whole one (A.2); decide whether the continuous module count should do that | found by this review; not needed by C1012 |
| -- | E7 | WITHDRAWN (S1-1) | reaches every case; not needed |
| -- | E11 | not now (as the design says) | D5's rule covers the tables |
