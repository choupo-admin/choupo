# C1012 -- Optimisation EduTools: KKT shown as such, global optimisation with bilinear constraints, heat-exchanger and water-use networks

Design only (no code).  Designer's slice of 2026-12-20, branch
`design/c1012-optimisation-gaps`.  Owner's request (BACKLOG C1012): three
parts are missing from the optimisation chapters: (1) the KKT conditions
shown as such, (2) global optimisation with bilinear constraints, (3)
applications to heat-exchanger networks and water-use networks.

Every engine statement below carries its `file:line` (tree of this branch)
or the scratch run that produced it.  Scratch runs used the primary
`choupoSolve` on copies outside the tree; nothing in the tree was run or
re-recorded.  What was NOT measured is said so by name.

## 0. Decisions proposed, and what was rejected

| # | decision | reason |
|---|---|---|
| D1 | KKT is a new step group of `optimizers` (steps 27-32, "Optimality conditions (KKT)"), placed after the MINLP group | the engine already prints the certificate on the cases the chapter uses; the reader meets the multiplier at step 4 and the conditions belong beside it |
| D2 | Global optimisation with bilinear terms is a NEW chapter, `global-optimisation` (handbook form), child of the same node as `optimizers` | `optimizers` already has 26 steps; the subject has its own case, its own homes and its own honest limit (the engine has no global solver) |
| D3 | Networks are TWO new chapters: `heat-exchanger-network` (heat-integration family, after the pinch page) and `water-network` (after it, `seeAlso` to `global-optimisation`) | each has one home family; the pinch page stays the TARGETING chapter |
| D4 | The network chapters teach the SEQUENTIAL strategy (targets, matches, network, then a continuous optimisation of the fixed structure) on engine runs; simultaneous superstructure synthesis is described and named out of reach, not imitated | section 3: the engine enumerates integers over ONE topology; a match that exists or not is a change of topology |
| D5 | Lower bounds (McCormick relaxation, the branch-and-bound tree) are a GENERATED TABLE of a build-stage script, labelled on the page "arithmetic of the relaxation, not an engine run"; every upper bound is an engine run | the engine solves no linear programme for a case; the relaxation is mathematics on the instance's declared numbers, not physics, and is recomputed independently in the test |
| R1 | REJECTED: typing the instance's optima and bounds into the lesson | one quantity, one value; the engine's run is the home of every feasible point shown |
| R2 | REJECTED: claiming a second-order condition from the SQP's own Hessian | it is a damped quasi-Newton approximation kept positive definite by construction (`src/solver/SQP.cpp:886-891`, `:1623-1625`); it cannot witness curvature (request E4) |
| R3 | REJECTED: the word "global" on any engine line | no driver bounds the objective from below; the page says "best of N local runs" |

## 1. KKT

### 1.1 What the engine prints today (SQP), read from a scratch run

Scratch copy of `tutorials/steady/optimisation/optim04_membrane_recovery_scaling`
(two variables, two inequality constraints, `method sqp`, exit 0, 0.6 s,
25 simulator runs).  The lines, with their source:

| printed | example (optim04, today) | source |
|---|---|---|
| per-iteration trace: f, `||gradL||`, `max|h|`, `maxg+`, alpha, theta, mu, the active set with `lam=` | `2  3.97451e-01  1.04e-06 ... [vessel.maxSI_calcite_wall ACTIVE lam=1.181e+00]  <- KKT satisfied` | `src/outerDriver/OptimizationDriver.cpp:1772-1788` |
| history CSV: `kktStat,kktFeasEq,kktFeasIneq,kktCompl,mu,alpha` per iteration, and `g[<constraint>]` columns | `optimization_history.csv` | `OptimizationDriver.cpp:1575`, `:1799-1800` |
| status | `CONVERGED  (KKT conditions satisfied)` | `:1815-1821` |
| multipliers, one row per constraint, the active inequality marked | `vessel.maxSI_gypsum_wall (inequality) lambda = 0.0000e+00`; `vessel.maxSI_calcite_wall (inequality) lambda = 1.1808e+00   <- ACTIVE` | `:1849-1861` |
| the five-line certificate | stationarity `||grad L||inf = 1.039e-06 (tol 1.000e-05)`; primal feasibility eq `0`; ineq `0`; complementarity `max|lam g| = 5.567e-07`; dual feasibility `max(0,-lam) = 0` | `:1889-1905`; computed at `src/solver/SQP.cpp:1247-1266` |
| a refusal to certify a run that did not converge | `--- NO KKT certificate (run did NOT converge) ---`, stationarity `nan` | `OptimizationDriver.cpp:1910-1921`; `SQP.cpp:847-859` |
| error bars on multipliers (adaptive differences only) | `lambdaBar` | `OptimizationDriver.cpp:1745-1747`; `SQP.cpp:1114-1130` |

The interior-point method prints, in addition, the ACTIVE BOUNDS with their
multipliers in the user's units (`OptimizationDriverIP.cpp:476-490`), the
multipliers with the constraint's value (`:493-506`) and the sentence that an
inactive row keeps a barrier residue (`:508`).

### 1.2 What it does NOT print (each is a request in section 5)

1. **The gradients.**  The objective gradient and the constraint gradient
   rows exist in the solver (`SQP.cpp:938-939`, handed to the QP at
   `:961-964`) and only the NORM of the Lagrangian gradient reaches the
   screen.  The student cannot see stationarity as a vector sum.  (E1)
2. **Bound multipliers under SQP.**  In optim04 the optimum sits on a box
   bound: `streams.feed.P = 1000000.000000`, the declared minimum (10 bar).
   The solver has the bound's multiplier and adds it into the Lagrangian
   gradient (`SQP.cpp:1249-1256`) but drops it from what it returns
   (`SQP.cpp:1108-1110`: "drop the bound rows"); the report has no row for
   it.  With two variables, one active constraint and one active bound, the
   printed multiplier alone does not let a reader verify stationarity. (E2)
3. **Nothing of the optimiser reaches the result JSON or a golden.**  The
   only `"multiplier"` key of `src/result/ResultEmitter.cpp` (`:480`) belongs
   to data reconciliation; `expected` of optim04 and optim09 carries no
   multiplier or KKT row (grep); the chapter today holds its multipliers as
   numbers "recorded by hand" (`gui/src/ui/methods/optimizersLesson.ts:228-257`).
   A page that shows KKT rows needs them pinned. (E3)
4. **Second-order information.**  No Hessian, no projection on the active
   constraints' null space.  See R2 and E4.
5. **Equality multipliers are per tolerance unit** (read from source, NOT
   run): an `equals` constraint enters as `h = (resp - rhs) / tol`
   (`OptimizationDriver.cpp:1554`) and `R.lambdaEq[e]` is printed as it comes
   (`:1852-1854`), so the printed number is the price per `tol`, not per unit
   of the response.  To be measured by S0 on a case with an equality, then
   request E2 covers the unit.

### 1.3 The multiplier as a shadow price, measured

Perturbed re-runs of the optim04 scratch copy (the calcite limit moved, all
else as shipped; objective is the recovery, maximised):

| limit `atMost` | objective | `nMods` | lambda printed |
|---|---|---|---|
| -0.01 | 0.3818022 | 5.798736 | 1.2027 |
| 0 (shipped) | 0.3974514 | 6.113726 | 1.1808 |
| +0.01 | 0.4091590 | 6.358730 | 1.1607 |
| +0.05 | 0.4575258 | 7.446682 | 1.0855 |

* Forward: (0.4091590 - 0.3974514) / 0.01 = 1.1708; the mean of the two
  multipliers at its ends is (1.1808 + 1.1607) / 2 = 1.1708.  The price holds
  to four digits.
* Backward: (0.3974514 - 0.3818022) / 0.01 = 1.565, 33 % above the
  multiplier.  Between the two runs `nMods` crosses 6: the case marches the
  last element at a fraction of its length (the run says so: "elements
  6.11373 (continuous -- optimisation mode: the last element is marched at
  0.1137 of its length)"), and the response has a KINK at every whole
  element.  This is the best exhibit the chapter could ask for of "a
  multiplier is local": it is valid on the smooth piece the optimum sits
  on and says nothing across the kink.  The page shows both and names the
  cause; it is not a defect of the multiplier.

Second exhibit, hand-checkable (the pooling scratch case of section 2,
optimum found by SQP, objective in money per hour, flows in kmol/s):

| constraint | lambda printed | hand value | perturbed re-run |
|---|---|---|---|
| `Y.F atMost 200 kmol/h` | 7.1856e+03 per kmol/s = 1.996 per kmol/h | price of Y less the mean cost of its two feeds: 15 - (16 + 10)/2 = 2 | limit 210: objective 419.16 against 399.20, 1.996 per kmol/h |
| `Y.x_S atMost 0.015` | 1.2012e+05 per unit mole fraction | 200 x (16 - 10) / (0.02 - 0.01) = 1.2e+05 | limit 0.016: objective 519.32 against 399.20, 1.2012e+05 |

(The 0.2 % below the round numbers is the 0.001 lower bound the scratch
parametrisation needed on a split, section 2.2.)

### 1.4 The steps (group "Optimality conditions (KKT)", steps 27-32)

Every number is a row of one generated table
(`optimizersKktTable.json`, generator `bin/curate/c1012_kkt_runs.py`, build
stage, runs scratch copies of shipped cases with the native binary; the
pattern of `bin/curate/c1001_minlp_runs.py`).

| step | title | shows | rows from | needs |
|---|---|---|---|---|
| 27 | The Lagrangian and the four conditions | statement: stationarity, primal feasibility, dual feasibility, complementarity; sign convention of the engine (`g <= 0`, `lambda >= 0`, `OptimizationDriver.cpp:1551-1554`) | the engine's five certificate lines of optim04 with their tolerances | today |
| 28 | Complementarity read on a run | two constraints of optim04: gypsum slack (`g = -0.96`, lambda 0), calcite active (`g = 0`, lambda 1.18); product `lambda g` per row | history CSV `g[...]` columns and the multiplier rows | today |
| 29 | Stationarity as a vector sum | `grad f + sum lambda_i grad g_i + bound terms = 0`, component by component, residual per component | engine rows of the gradients and bound multipliers | E1, E2 (until then a NAMED SLOT: the norm only) |
| 30 | The multiplier is a price | table of 1.3: forward step agrees to four digits | four recorded runs | today |
| 31 | The price is local | the backward step across the whole-element kink; the pooling rows where the problem is piecewise linear and the price is exact until the active set changes | recorded runs | today (pooling rows wait for the case of S3) |
| 32 | What the certificate does not say | first-order only; a KKT point of a non-convex problem can be a local optimum or a saddle (link to `global-optimisation`); the run that did not converge prints no certificate (engine's own sentence); second order named as not printed | engine lines `:1910-1921` | today; a second-order box after E4 |

Quiz (five, keys computed from the table): sign of a multiplier on a slack
constraint; the predicted objective for a limit moved by +0.02 (answer from
the recorded multipliers, checked against a fifth recorded run); why the
backward step disagrees; which of two candidate vectors satisfies
stationarity (after E1); what "KKT satisfied" does not prove.  Problems: P1
verify the two pooling multipliers by hand (solution of 1.3); P2 from the
history CSV, find the iteration at which the active set stopped changing.

## 2. Global optimisation with bilinear constraints

### 2.1 The instance

The pooling problem of Haverly (C. A. Haverly, "Studies of the behavior of
recursion for the pooling problem", ACM SIGMAP Bulletin 25 (1978) 19-28).
**NOT VERIFIED AGAINST THE PRIMARY in this slice**: `~/Choupo-Literature`
does not exist in the environment this design was written in (no `INDEX.md`
to read).  The statement below is the designer's recollection, used ONLY to
measure what the engine does; the building slice reads the primary (or
asks the architect for it) before a number is committed, and cites page
and table.

Recollected statement: feeds A (3 % sulfur, cost 6), B (1 %, cost 16) into
one pool; feed C (2 %, cost 10) bypasses the pool; products X (at most 2.5 %,
price 9, demand at most 100) and Y (at most 1.5 %, price 15, demand at most
200); maximise profit.  The pool's quality times the pool's outflows is the
bilinear term.  Recollected optima: global 400 (A 0, B 100, C 100, all to
Y), a local one at 100 (A 50, C 50, all to X).  The engine's own run agrees
with the first (below); the second was NOT reproduced (2.2).

### 2.2 Does the engine accept it today?  Measured

Yes, as a FLOWSHEET: two splitters and three mixers (`pool` = mixer(A, B),
`splitP`, `splitC`, `blendX`, `blendY`), sulfur as the mole fraction of a
second component, optimised by the ordinary driver.  What made it possible:

* stream variables through the stream channel: `path streams.A.F; min 0
  kmol/h; max 300 kmol/h; initial ...;` (`OptimizationDriver.cpp:549-557`);
* objective `kind weightedSum` over stream flows, each weight carrying the
  inverse unit (`OptimizationDriver.cpp:335-360`; a bare weight is REFUSED
  by name: "term 'X.F' is dimensional; its weight must carry the inverse
  unit", seen in the run);
* composition constraints on a stream: `{ kpi Y.x_<component>; atMost
  0.015; }` (`src/outerDriver/ResponseExtractor.cpp:128-135`).

Runs (scratch, benzene as carrier and toluene as the tracked component;
7 variables, 4 constraints):

| method, start | result |
|---|---|
| sqp, A=B=C=50 kmol/h, splits even | CONVERGED, 4 iterations, 134 runs, objective 399.2, A 0, B = C = 100.1 kmol/h, both splits to Y; `Y.x` and `Y.F` ACTIVE; stationarity 1.0e-10 |
| sqp, A=10, B=C=90, splits 0.1/0.9 | CONVERGED, 7 iterations, 220 runs, same point |
| sqp, four starts on the X side (A=60 B=5 C=60; A=50 B=1 C=50; A=40 B=10 C=40; A=30 B=0 C=30) | all `stopped (QP subproblem failed: activeSetQP: active-set did not settle within 200 working-set changes (possible cycling or ill-conditioned QP))`, exit 1 |
| interiorPoint, A=45 B=5 C=45 | `stopped (iteration limit 80 reached with E_0 = 9.228e-02)`, objective 399.0 at the same corner, "NOT a certified optimum" |
| sqp, start AT the recollected local optimum (B = 0, nothing to Y) | exit 2: "the simulator threw: Mixer: total inlet flow is zero" |

Three obstacles keep the LOCAL optimum out of reach today, each a request:

1. **No complement on an optimisation variable.**  A splitter's two
   fractions were written as two variables, `fractions ( $uPX $uPY )`, which
   the splitter normalises with a warning on stderr
   (`src/unitOperations/mixer/Splitter.cpp:104-110`).  The problem gains a
   direction along which nothing changes, and the QP cycles.  The design-spec
   driver has the remedy (`complement`, `src/outerDriver/DesignSpec.cpp:83`,
   `DesignSpec.H:155`); the optimiser does not (grep `complement`
   `OptimizationDriver.*`: no hit). (E6)
2. **A product at zero flow cannot be evaluated.**  `Mixer.cpp:399` throws on
   a zero total inlet.  The local optimum delivers nothing to Y. (E7)
3. **A quality limit can only be written on a mole fraction.**  One response
   per constraint (`src/outerDriver/ConstraintSpec.H:101`).  At zero flow a
   fraction is undefined, and a sliver of Y made of the wrong pool violates
   the limit however small it is, so the X-side optimum is not even
   feasible in this form.  The textbook form is a balance,
   `(sulfur flow) - 0.015 (flow) <= 0`, a weighted sum of two responses. (E5)

Also seen: a `stopped` SQP run prints `best objective: 1.209994e+03` for an
iterate that violates a constraint (`max g+ = 8.3e-03`)
(`OptimizationDriver.cpp:1842`): a reader takes it for a result. (E9)

Environment note (not a request): the primary binary refuses the current
`water` record ("PolynomialCp: at most 5 coefficients (a0..a4)") on a copy
of `process03_recycle`; the binary is older than the data beside it.  The
scratch case therefore used the benzene/toluene package of `optim01`.

### 2.3 Multi-start

The engine has none (grep `multiStart|multistart` in `src/outerDriver`: no
hit); a start is the `initial` of each variable
(`OptimizationDriver.cpp:544-557`).  Until E8, the chapter's multi-start
table is N recorded runs of scratch copies differing only in `initial`,
made by the generator, each row with the engine's own status line.  The
sentence under the table is fixed: "the best of N local runs; no run
bounds what was not visited".

### 2.4 The chapter `global-optimisation` (handbook form)

| section | content | source of numbers | needs |
|---|---|---|---|
| 1 | The pooling case as a flowsheet; where the product of two unknowns appears (pool quality times a split flow) | the new case `optim18_pooling` (name to be confirmed against the lote in flight), its stream table and balances | S3 |
| 2 | Why it is not convex: the feasible set along a line between two feasible points, read on a recorded SWEEP of the case (pool quality on one axis, the objective of the best blend on the other) | `gridSweep` of the case with its feasibility map (`ConstraintSpec.H`: every row marked, never filtered) | S0 measures that the sweep shows two basins |
| 3 | Two starts, two answers, both with a KKT certificate | two engine runs; the certificate lines of each | E5, E6, E7 |
| 4 | Fix the bilinear variable and the rest is linear: the case re-run at a FIXED pool quality is a convex problem, and its local answer is its global one | recorded runs at fixed A:B ratios | today (S0 confirms) |
| 5 | The McCormick envelope of one product `w = q y` on a box: four inequalities, the gap at the box's centre, the gap going to zero as the box shrinks | generated table (D5), recomputed in the test | page arithmetic, labelled |
| 6 | A lower bound from the relaxed problem; an upper bound from an engine run; the gap | lower: generated; upper: engine | D5 |
| 7 | Branch and bound on the pool quality: split the interval, bound each half, discard a half whose bound is worse than the best run, stop when the gap closes; the tree as a table (node, interval, relaxed bound, best engine run in the interval, verdict) | lower bounds generated; one engine run per node at its interval's bounds on `P.x_S` (two extra constraints on a stream fraction, grammar of today) | S0 confirms the bounded runs converge |
| 8 | What is certified, by whom: the engine certified each run as a KKT point; the bound that closes the gap was computed by the page's table, not by the engine; the method is exact for this problem class and its cost grows with the number of bilinear terms | text; link to step 25 of `optimizers` ("What the end of a run certifies") | -- |

Honest claim WITHOUT a global solver in the engine: "the engine finds local
optima and certifies each as a KKT point; started in two places it finds two
answers; the relaxation table shows that no feasible point can beat the
better one by more than the stated gap".  Never: "the engine found the global
optimum".

Quiz (six): which term is bilinear; convexity of the fixed-quality problem;
compute one McCormick inequality at given bounds (key computed); read a
bound table and say which node is discarded; what two certificates with two
objectives prove; cost growth with the number of terms.  Problems: P1 write
the four envelopes for the pool quality on [1 %, 3 %] and the Y split on
[0, 200]; P2 one level of the tree by hand.

## 3. Networks

### 3.1 Heat-exchanger network: what exists (measured)

* Targets: `pinchPass` (`src/postProcessing/PinchPass.H:28-75`): problem
  table, composite curves, `pinch.Q_H_min_kW`, `Q_C_min_kW`, pinch
  temperatures, current-against-target duties, and the candidate-match
  ANALYSIS table (`reports/pinch/candidateMatches.csv`).  Scratch run of
  `tutorials/steady/heat/pinch01_four_stream_classic`: exit 0; "heating
  487.5 kW vs target 107.5 kW; cooling 420 kW vs target 40 kW"; five files
  under `reports/pinch/`.
* The pass never rewires and never ranks: "an analysis table, never a
  rewiring", area and cost targets UNAUTHORISED
  (`docs/design/pinch-programme-scope.md:3-17`); the word "optimal" is
  gate-forbidden in its output (`bin/curate/check_pinch.py`; the scoping note names it `check_pinch_p2.py`).
* Network cases: NONE.  `pinch01` and `pinch02` are four independent
  heaters and coolers.  The ingredients are shipped: a two-stream
  `heatExchanger` rated from `U` and `area`
  (`src/unitOperations/heatTransfer/HeatExchanger.cpp`), `heater`,
  `splitter`, `mixer`, `MultiStreamHX`, and the pass recognises a
  process-to-process exchanger as heat already recovered (`PinchPass.H`,
  last hypothesis).
* The pinch page has 17 steps to "Feasible matches and the CP rule" and
  stops at the unranked candidate table (`gui/src/ui/methods/pinchLesson.ts`).

### 3.2 Superstructure synthesis with the integer machinery: not feasible

An integer variable of the driver is a number written into ONE flowsheet,
enumerated value by value (`OptimizationDriver.H:137-140`, `:205`).  Whether
a match exists is a change of TOPOLOGY (a unit and two streams appear), and
`VariantSelection.H` selects a thermodynamic variant, not a unit.  A stage
superstructure would have to keep every exchanger in the flowsheet and let
its area go to zero, which meets the zero-flow and zero-duty refusals of
section 2.2 and a count of binaries (hot x cold x stages) that enumeration
does not survive.  The chapter states the simultaneous formulation in one
section, names its size on the four-stream case (a count the page computes
and the test recomputes), and says the engine does not solve it.

### 3.3 The chapter `heat-exchanger-network`: the sequential strategy on runs

| section | content | engine run | needs |
|---|---|---|---|
| 1 | From targets to a network: the three numbers a network is judged against (minimum utilities, the pinch, the minimum number of units, the last a count of the page) | `pinch01` targets | today |
| 2 | Design at the pinch, above and below, with the CP rule and the tick-off rule; each match read in the candidate table | `candidateMatches.csv` of `pinch01` | today |
| 3 | The network as a case: NEW `hen01_four_stream_mer`, the same four streams wired through two-stream exchangers, heaters and coolers; its utility duties equal the targets | new case; `pinchPass` on it reports current = target | S0 measures; S5 builds |
| 4 | A network that crosses the pinch: NEW `hen02_cross_pinch`, one match moved; the excess utility equals the heat crossing (the identity the pass already checks, `pinch-programme-scope.md:19-25`) | new case | S5 |
| 5 | Loops and paths: removing the smallest unit and restoring the approach along a path, as two more recorded cases, energy against number of units | recorded runs | S5, if S0 shows the cases converge |
| 6 | Continuous optimisation of a FIXED structure: areas (and one split ratio) as variables, outlet temperatures as constraints, annual cost as a `weightedSum` of utility duties and area terms; the multipliers of the temperature constraints read as prices (link to step 30) | `method sqp` on `hen01` | S0 measures; cost coefficients are the case's declared inputs |
| 7 | The simultaneous formulation, stated and not solved (3.2); why it is a mixed-integer NONCONVEX problem (the log-mean driving force, the bilinear heat balance of a split) | -- | text |

Constraint of the settled contract kept: the chapter's own cases carry the
network; `pinchPass` is not asked to design, rank or cost anything.

### 3.4 Water-use network with regeneration

Nothing exists (grep `waterNetwork|waterPinch` in `src`, `tutorials`,
`docs/ai`: no hit).  What can be built from shipped units, NOT measured in
this slice (S0):

* a water-using operation as a `mixer` of its water inlet with a small
  contaminant stream (the mass load is a NAMED stream, as the balances
  rule asks), its inlet and outlet limits as constraints on `x_` or `w_`
  of two streams;
* reuse as splitters and mixers between operations; fresh water as a
  stream variable; the objective the fresh-water flow;
* regeneration as a unit that removes a declared fraction of the
  contaminant: which shipped unit states this with no physics pretended is
  the open question (a declared-recovery separator if one exists; the
  membrane and ion-exchange units carry real models and would turn the
  example into something else).  If none fits, request E10.

The contaminant balance at a mixer fed by streams of unknown flow AND
unknown concentration is the bilinear term of section 2: the chapter says so
and links there.  Sections: (1) limiting water profile and the
minimum fresh-water target by the concentration-interval table (a
generated table, the analogue of the problem table; labelled page
arithmetic until an engine pass exists, request E11); (2) a network that
meets the target, as a case; (3) regeneration and reuse, as a second case,
fresh water against regenerated flow; (4) the network as a nonlinear
programme: two starts (after E5-E7), the multiplier of an inlet limit as
the litres of fresh water one ppm is worth; (5) what is not certified.

The four-operation example of the literature (Wang and Smith, Chem. Eng.
Sci. 49 (1994) 981-1006) is the obvious instance; its table is NOT typed
here, for the reason of 2.1.

## 4. Placement, homes, documents

Homes (one each; `check_concept_links.py` holds the links):

| concept | home | state |
|---|---|---|
| KKT conditions | `kkt-conditions` EXISTS in `gui/src/ui/methods/activeSetQpLesson.ts:54` (the convex quadratic programme) | MOVE to step 27 of `optimizers` (the general statement); the QP chapter keeps a first-mention link |
| Lagrange multiplier | `lagrange-multiplier` EXISTS, `optimizersLesson.ts:678` | add the term "shadow price" to its `terms`; no second home |
| complementarity | NEW `complementary-slackness`, step 28 | terms: "complementarity", "complementary slackness" |
| active constraint | NEW `active-constraint`, step 28 | |
| stationarity | NEW `stationarity-condition`, step 29 | |
| bilinear term | NEW `bilinear-term`, `global-optimisation` section 1 | |
| pooling problem | NEW `pooling-problem`, section 1 | |
| convex relaxation | NEW `convex-relaxation`, section 5 | `not:` "continuous relaxation" (home of C1001) |
| McCormick envelope | NEW `mccormick-envelope`, section 5 | |
| branch and bound | NEW `branch-and-bound`, section 7 | step 23 of `optimizers` links to it |
| lower bound / upper bound | NEW `optimality-gap`, section 6 | |
| multi-start | NEW `multi-start`, section 3 | |
| global / local optimum | EXIST (`optimizersLesson.ts:1216-1217`) | linked |
| heat-exchanger network | NEW `heat-exchanger-network`, its chapter section 1 | |
| pinch design method, loop, utility path, minimum number of units | NEW, same chapter | |
| water-use network, limiting water profile, regeneration | NEW, `water-network` | |

Documents (rule 3, acceptance of every building slice): Theory Guide
`sec:kkt-certificate` (beside `sec:sqp-shadow`, `docs/theoryGuide.tex:21583`:
the five quantities as implemented, their tolerances, the sign convention,
the scaling of an equality), `sec:pooling-bilinear` (the case, the
envelope, what is and is not certified), `sec:hen-sequential`,
`sec:water-network`; the Theory links of the three tools in
`gui/src/case/modelDocs.ts`; Tutorials Guide and
`docs/tutorials-catalogue.md` rows for each new case; EduTools Guide
sections; `docs/ai/edutools.md` and the capability index; PDFs rebuilt;
BRAIN's "WHAT CHANGED LAST" row with its WEAK list.

## 5. Engine requests

| id | request | evidence | size | blocks |
|---|---|---|---|---|
| E1 | At the SQP optimum print, per variable, the objective gradient and each active constraint's gradient, in the user's units, and the Lagrangian gradient component by component | only the norm is printed (`OptimizationDriver.cpp:1889-1891`); the vectors exist (`SQP.cpp:938-939`) | S | step 29 |
| E2 | SQP reports active bounds with their multipliers, as the interior-point method does; equality multipliers in the response's units | bound rows dropped at `SQP.cpp:1108-1110`, used at `:1249-1256`; interior point prints them (`OptimizationDriverIP.cpp:476-490`); optim04's optimum is on `feed.P` min and has no row; equality scaled by `tol` (`OptimizationDriver.cpp:1554`, `:1852`) | S | step 29 |
| E3 | An `optimisation` block in the result JSON (status, multipliers with constraint value, active set and bounds, the five certificate numbers, the gradients of E1) so a golden pins them | `ResultEmitter.cpp` has none; `expected` of optim04/optim09 has no such row; multipliers "recorded by hand" in `optimizersLesson.ts:228-257` | M | every KKT row a golden should hold |
| E4 | Optional second-order check at a certified point: finite-difference Hessian of the Lagrangian projected on the null space of the active gradients, its smallest eigenvalue printed with its noise | the stored matrix is a damped quasi-Newton approximation (`SQP.cpp:886-891`, `:1623-1625`), positive definite by construction | M | the second-order box of step 32 |
| E5 | A constraint as a weighted sum of responses (`terms`, the grammar of the objective) | one `kpi` per constraint (`ConstraintSpec.H:98-101`) | S | pooling local optimum; water network |
| E6 | `complement` on an optimisation variable | present in the design spec (`DesignSpec.cpp:83`), absent in `OptimizationDriver.*`; without it 4 of 6 starts cycle in the QP | S | pooling, networks with splits |
| E7 | A mixer whose inlets are all at zero flow returns a zero stream (its composition refused by name if asked) | `Mixer.cpp:399` throws; the pooling local optimum has an empty product | S-M (reach: every case goes through the mixer: full-sweep reason to be written) | pooling local optimum |
| E8 | Multi-start in the driver: a list or a seeded count of starts, each a child run, a table (start, status, objective, point), and the fixed sentence that the best of N is not a global certificate | none today; children and a pool exist (`OptimizationDriver.H:126-135`) | M | replaces the generator's N copies |
| E9 | A stopped run labels its last iterate as infeasible instead of "best objective" | `OptimizationDriver.cpp:1842` printed 1.21e+03 at `max g+ = 8.3e-03` | S | reading hazard |
| E10 | (only if S0 finds no fit) a declared-recovery separator for the regeneration unit | 3.4 | S | water network section 3 |
| E11 | (architect to decide; NOT recommended now) a water-targeting pass beside `pinchPass`, or any lower-bounding machinery (relaxation, branch and bound) in the engine | none exists | L | would turn D5's page table into engine rows |
| E12 | The active-set QP's "did not settle within 200 working-set changes" on the degenerate pooling starts: confirm it disappears with E6, else an anti-cycling rule | 2.2, four runs | S | robustness |

## 6. Slices (each about 60 tool calls, Sonnet, own worktree)

| slice | does | owns | acceptance (testable) |
|---|---|---|---|
| S0 measurement (no page) | (a) wire `pinch01`'s four streams as a network on scratch, run, run `pinchPass`, run `sqp` on areas; (b) a two-operation water network on scratch with reuse; (c) `gridSweep` of the pooling scratch and runs at fixed pool quality; (d) an `equals` constraint's multiplier against a perturbed run | `docs/reviews/2026-12-c1012-s0-measurements.md` only | each of (a)-(d) reported as ran / refused with the engine's sentence; no tree file but the review |
| S1 KKT group, today's rows | steps 27, 28, 30, 31, 32; generator and table; quiz, problems; homes of section 4; Theory Guide `sec:kkt-certificate`; step 29 as a named slot | `optimizersLesson.ts`, a new `optimizersKktFacts.ts`, `optimizersKktTable.json`, `bin/curate/c1012_kkt_runs.py`, guides | generator `--check` green; vitest of the facts module (forward price within 1e-3 relative of the mean multiplier, backward step flagged by the crossing of a whole `nMods`); `check_lesson_typed_numbers`, `check_lesson_prose_citations`, `check_concept_links`, `check_edutool_form`, `check_lesson_references`, `check_theory_citations`, `check_guide_pdf_fresh` green; `--gui` |
| S2 KKT vectors | step 29 on engine rows | same files | after E1-E3 land; the residual the page sums equals the engine's `kktStat` to its printed digits (`check_one_number`) |
| S3 pooling case | `tutorials/steady/optimisation/optim18_pooling` with real catalogue components and the statement READ from the primary; header states the analogy (a tracked component stands for sulfur); golden recorded; balances gated | the case, catalogue row, Tutorials Guide | mass and element closure in the golden; `check_optimiser_converged`, `check_case_records`, `check_case_tiers` green; a second start's run recorded as it ends, whatever its status |
| S4 chapter `global-optimisation` | sections 1-8, generated relaxation table with an independent recomputation in the test, quiz, problems, homes, Theory Guide `sec:pooling-bilinear` | new lesson module, tool, table, generator | every upper bound equals a golden or recorded engine row; every lower bound recomputed in vitest by a second route (vertex enumeration against the generator's); the word "global" appears on no engine row (a test greps the lesson); the gates of S1 |
| S5 HEN cases and chapter | `hen01_four_stream_mer`, `hen02_cross_pinch` (and the loop-breaking pair if S0 allows), chapter, Theory Guide `sec:hen-sequential` | `tutorials/steady/heat/hen0*`, lesson module, guides | `pinchPass` on `hen01`: current utilities equal targets (107.5 kW, 40 kW) to the golden's band; on `hen02` the excess equals the cross-pinch heat; energy closure gated; `check_pinch` green and untouched; the gates of S1 |
| S6 water chapter | cases and chapter of 3.4 | new cases, lesson module, guides | the contaminant load is a named stream and the mass closure holds; the target table recomputed in the test; the gates of S1 |
| S7 after E5-E8 | pooling local optimum and the two-start exhibit as engine rows; multi-start table from the driver | S3/S4 files | two CONVERGED runs with different objectives, each with its certificate, in goldens |

Order: S0, S1 now; S3 once the primary is in hand; S4 after S3; S5, S6 after
S0; S2 and S7 wait for the engine.

## 7. Risks

* The local optimum of the pooling case may stay unreachable even after
  E5-E7 (degenerate vertex: constraint gradients dependent at the corner).
  Then section 3 of the chapter shows two starts on a variant the primary
  literature also gives, or the sweep of section 2 alone; the claim shrinks,
  it is not replaced by typed numbers.
* The instance's numbers were not verified (no literature folder here).
  S3 is blocked on the primary; the engine run of 2.2 agrees with the
  recollected global value (399.2 against 400 with a 0.001 bound), which is
  consistency, not a citation.
* Kinks: optim04's response is piecewise smooth in `nMods`; a perturbed
  re-run chosen without looking can cross a kink and "refute" the
  multiplier.  The generator records `nMods` beside each run and the test
  asserts which side each step is on.
* The network cases are new physics-free arithmetic on a synthetic fluid
  (`hxFluid`, constant cp): honest for the method, silent on real
  exchangers; the chapter says so and links to the exchanger chapters.
* D5 puts numbers on a page that no engine run produced.  They are
  mathematics of a relaxation, labelled, recomputed twice; if the architect
  reads this as against "numbers of the engine", the alternative is E11
  and sections 5-7 of the chapter wait for it.
* `kkt-conditions` moving home changes links in two chapters; the gate
  names every orphan.
* The primary binary is older than the catalogue beside it (2.2); a
  generator that runs natively must run the worktree's own build.

## 8. Out of scope

A global solver in the engine; simultaneous superstructure synthesis of
networks; area and capital targeting inside `pinchPass` (unauthorised,
`pinch-programme-scope.md`); multi-contaminant water networks; heat-integrated
water networks; retrofit; stochastic and evolutionary search; any comparison
with other software.

## 9. Open questions for the architect

1. D5: are generated relaxation and targeting tables acceptable as labelled
   page arithmetic, or does the chapter wait for E11?
2. The home of `kkt-conditions`: move to `optimizers` (proposed) or stay in
   the QP chapter?
3. E7 reaches every case (the mixer): is a zero stream a legal state, or
   should the pooling case be posed so that no product is ever empty
   (a different instance, to be found in the primary literature)?
4. The pooling case's components: a real sulfur species of the catalogue in
   a hydrocarbon carrier, or the honest analogy stated in the header?

## 10. Architect's decisions on the review (2026-12-20)

Review: `docs/reviews/2026-12-20-c1012-design-review.md`.  Every S1 and S2
finding is accepted; these decisions replace what they contradict.

* **R1 (S1-1).** The pooling case carries a NAMED carrier stream (solvent,
  0.01 kmol/h, size measured in S0 at 1e-3 and 1e-4 too) on each blender, so
  no stream is ever zero: the engine certifies both optima today (400.31 and
  100.48, each CONVERGED with a KKT certificate).  E7 is withdrawn; slice S7
  is deleted; E5, E6 are conveniences.
* **R2 (S1-2).** The case maximises: the relaxation bounds from ABOVE, each
  engine run from below.  The relaxation generator reads prices, limits,
  bounds and carriers from the case's own dictionaries and relaxes that
  problem; its test asserts bound >= every converged run per node.
* **R3 (S1-3).** "Best of N local runs" is taken over CONVERGED runs only;
  a stopped run is shown as stopped, its "best objective" never published
  (E9 asks the engine to stop printing it).
* **R4 (S2-1).** optim04's backward step is a plateau of the constraint
  (`maxSI_calcite_wall` flat from 6.00 to about 6.075 modules) and a jump of
  the optimal value; step 31 and its test say so.  The cause is E13 below.
* **R5 (S2-2, S2-3, S2-4).** E12 is its own request (anti-cycling), measured
  first; E5 becomes "a `compute` variable readable as a response"; E2 splits
  into E2a (SQP active bounds with multipliers) and E2b (an equality's
  multiplier in the response's units).
* **R6 (S2-5).** Three HEN cases: `hen01` the MER network (areas by design
  spec, not typed), `hen02` the network with fewer units, `hen03` the area
  optimisation; all shipped units.
* **R7 (S2-6).** E10 (a declared-recovery separator for a dissolved species,
  the removed part a named stream) is firm for the water network's
  regeneration; the operations are mixers with a named load stream.
* **R8 (S2-7, S2-8).** No acceptance names a gate that does not exist (no
  `check_one_number` until C671): a vitest of the facts module instead.
  "Global" is held by typed rows with an origin and three assertions, not a
  grep.
* **R9 (S2-9).** The pooling instance is Choupo's own, with carriers, on two
  real hydrocarbons with the analogy stated; the primary is cited for the
  problem class only, and no number of a published instance ships unless
  that paper is read.
* **R10 (D5, open question 1).** Page arithmetic of a relaxation is legal
  under six conditions, written into settled-contracts.md in slice S4: inputs
  are declared case numbers or engine rows; no property, correlation,
  constant or equation of state; the engine prints no such quantity; one
  named, labelled module; computed twice by independent routes; its relation
  to every engine number asserted in the test.
* **R11 (S3).** Notes into the briefs: five certificate numbers (not four);
  pinch page is 11 steps; symbol mapping lambda/mu stated once; move the
  `kkt-conditions` home with a forward link; E8 takes a declared list of
  starts; each slice's acceptance lists the four §3 documents.
* **Engine order for Main:** E9, E12, E3, E2a, E2b, E1, E10, E6, E8, E5, E4;
  E13 (membrane vessel's fractional last element) outside C1012; E7
  withdrawn, E11 not now.
