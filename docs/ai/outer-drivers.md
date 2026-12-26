# Outer drivers — the `system/outerDict` reference

An outer driver wraps the simulator and runs it repeatedly with modified
inputs.  Drop a `system/outerDict` into the case and `choupoSolve` switches
from one pass to the driver loop automatically — nothing else changes.
One driver per case; `type` selects it.  Registered types
(`OuterDriver::registerBuiltins`):

| `type` | what it does |
|---|---|
| `sweep` | vary ONE dict scalar over a range, record responses → CSV |
| `gridSweep` | 2-D grid over two parameter{} blocks, long-form CSV |
| `paretoSweep` | Pareto front by epsilon-constraint over the SQP, one constrained optimisation per point |
| `designSpec` | Newton-ND on case `$variables` until named targets are met |
| `optimization` | Nelder-Mead or SQP min/max of a KPI / stream field / cost |
| `fitBinaryPair` | **RETIRED** — the factory throws with a pointer to `fitParameters` (choupoProps), the canonical fit engine |

## Which driver for which question

| Question | Tool |
|---|---|
| "What if T were 360 K?" (one point) | edit the dict, rerun — no driver |
| "How does V/F trend with T?" | `sweep` |
| "What area gives exactly 4500 kg/h?" (meet a spec) | `designSpec` |
| "Which reflux minimises V_strip?" (best value) | `optimization` |
| "Fit NRTL to my bubble-T data" | `fitParameters` under **choupoProps** |
| "How exposed is the NPV to the H2 price, the capital band, the discount rate?" | NO driver — the postDict's `economics { sensitivity {} }` block (`docs/ai/case-layout.md`): a driver mutates the FLOWSHEET, and prices, rates and the FCI live in the economics pass |

The unit-op schemas keep saying *"for 'I need P_out = X' wrap the unit in a
DesignSpec outerDict"* — §3 below is that pattern, spelled out.

## Path syntax (what `target` / `path` accept)

Drivers mutate the flowsheetDict between passes via
`Dictionary::setScalarAtPath(path, value)` — dot-and-bracket notation:

```
units[0].operation.refluxRatio       // the first unit's reflux (0-indexed list)
units[2].operation.T                 // third unit
reactions.myRxn.kinetics.A           // an Arrhenius prefactor
variables.A                          // a top-level $variable
streams.feed.F                       // a feed flow
```

Each pass re-reads the case from disk, writes the new value at that path,
and runs — the case on disk is never modified.  **Values written this way are
RAW canonical SI** (K, Pa, kmol/s …): a sweep `range` carries no unit suffix,
so write it in the SI units of the target (e.g. `( 360.0 385.0 )` for a T in
K).  *Reading* results back uses a different, dotted RESULT path:

```
<unitName>.<kpiName>        // e.g. flash01.V_over_F  (any KPI the unit reports)
<streamName>.<field>        // field ∈ F, F_mass, T, P, vf, pH  (F_mass in every driver)
```

KPI names are whatever the unit op publishes (run the case once at
verbosity 3 and read them off, or see `unit-ops.md`).  Stream fields come
back in canonical SI (F kmol/s, T K, P Pa).

## 1. `type sweep;` — trend over one parameter

Canonical case: `tutorials/steady/flash/flash06_sweep_T`.

```
type        sweep;

parameter
{
    target    units[0].operation.T;        // any scalar dict path
    range     ( 360.0  385.0 );            // (min max), raw SI of the target
    nPoints   26;                          // >= 2, evenly spaced
    // or an explicit list, run in the order written (replaces range+nPoints;
    // also per axis of gridSweep):   values ( 6.9 7.0 7.15 7.3 7.5 );
}

responses                                  // word list of result paths
(
    flash01.V_over_F       // <unit>.<kpi>
    flash01.Q_kW
    flash01.F_alpha
);

report
{
    format    csv;                         // csv is the only format
    file      sweep_flashT.csv;            // default: sweep_results.csv
}
```

Runs the simulator `nPoints` times; the CSV gets one row per point
(`point, <target>, <response>...`).  A point that fails to converge is
reported and written as `nan` — the sweep continues (a completed sweep exits 0: failed
points are data; exit 1 only when no point converged).  Sweep responses accept stream fields `F, F_mass, T, P, vf`, `pH` (the stream's SOLVED pH, read from its `speciation {}` block: an all-liquid stream of a reactive-aqueous package; otherwise refused by name, row `nan`; witness `tutorials/steady/flash/flash25_ph_by_nh3_dose_sweep`) and, read from the stream's
publication, a composition per component: `x_<c>` (mole fraction), `w_<c>` (mass fraction),
`m_<c>` (kg/s), `wpct_<c>` (wt %, the unit is in the publication, never in the CSV header).  Every CSV row is written as it is
computed (a killed run keeps the rows done) and ends with `status`
(`converged` / `failed`) and `reason` (the solver's refusal class, one token); failed
rows are kept.  The summary also says `Response X does not depend on knob Y` when X is
identical to 6 figures along a knob that moves another response (e.g. a purity fixed by a
balance, not by stages).  The run ends with a summary: points converged/failed, the
contiguous failed holes, and any knob no response changed along.

A point that cannot converge is bounded by a COUNT, never a clock: Newton on the
tears stops after `recycleTrialFailureBudget` (default 40) trial iterates on
which a unit failed, and the row's `reason` is `budget_exhausted`.  The sweep
also draws itself: one figure per response against the knob (a cross marks each
failed point), or the case's own `views` in `system/postDict`, which name
`op sweep; table points;` (columns `knob`, each response, `<response>_failed`).  A `gridSweep` draws the same way: one figure per response,
one curve per value of knob A against knob B (table `points`: `knob` = B, columns
`<response>_A<i>` and `<response>_A<i>_failed`).
A recorded witness of why a hole is a hole (the IPA/DIPE grid, E44): the holes
are not a continuation problem the driver can mend here; each carries its
refusal class in `reason`.

## 2. `type designSpec;` — meet N specs with N knobs

Canonical cases: `tutorials/steady/rotating/compressor02_designspec_pout`
(1×1), `tutorials/steady/optimisation/designSpec01_triple_equal_areas` (2×2). A rigorous column held on two key purities (the reflux ratio and the distillate rate as the two unknowns, `column.x_D_LK` and `column.x_B_HK` as the targets) is `tutorials/steady/distillation/column21_design_curve_ethanol_water` (2×2).

**The `$variable` pattern (required).**  The driver does NOT manipulate raw
dict paths.  Each knob is a case-level `$variable`, declared in the
flowsheetDict and referenced by the unit:

```
// system/flowsheetDict
variables
{
    W_shaft   10.0  kW;        // initial guess; the DesignSpec iterates it
}

units
(
    { name compressor;  type compressor;  in feed;  outputs ( out );
      operation { W_shaft  $W_shaft;  eta 0.75; } }
);
```

```
// system/outerDict
type         designSpec;

manipulate                                  // the knobs (bare $variable NAMES)
(
    { variable W_shaft;  initial 10.0 kW;  min 1.0 kW;  max 100.0 kW; }
);

targets                                     // the specs — SAME COUNT as knobs
(
    { path  compressor.P_out;   value 8.0 bar;   tol 200 Pa; }
);

options                                     // optional (defaults shown)
{
    maxIter      30;
    tolF         1.0;       // on the tol-scaled residual (resp-value)/tol
    fdStep       1.0e-3;    // relative FD step for the Jacobian
}

report  { file designspec_history.csv; }    // optional; iteration history
```

* `manipulate` entries take a bare `variable` name (the driver writes
  `variables.<name>`), plus optional `initial`, `min` and `max` — all with
  unit suffixes, converted to SI on read.  `initial` is OPTIONAL: left out,
  the Newton starts at the variable's CURRENT value in the case (ONE home
  for a starting point, DEV.md 4c C435).  Write it only to start somewhere
  else; the run prints, per variable, `start: case value` or `start:
  outerDict initial (the case holds <value>)`.  A `streams.` channel has no
  case value to start from and still needs `initial`.  The variable MUST exist in the
  flowsheetDict's `variables {}` block or the driver refuses loudly.
* `complement <name>;` (C767) on a case variable: the driver writes
  `variables.<name> = 1 - x` beside every `x` it writes, so the two fractions
  of a two-way split are ONE unknown (`{ variable f_PX; complement f_HP; }`,
  the splitter reading `fractions ( $f_HP $f_PX );`, a `$var` list,
  dict-syntax.md).  The complement must be declared and the case's two
  values must sum to 1 (else refused: a run without the driver would split
  on fractions the driver never writes).  Not allowed on a `streams.`
  channel.  Witness: `tutorials/plant/swro01_campoDalias`.
* `targets` entries are either a **value spec**
  `{ path <result-path>; value <X> <unit>; tol <X> <unit>; }` or an
  **equality** `{ lhs <pathA>; rhs <pathB>; tol <X>; }` (enforces
  resp(A) = resp(B) — e.g. equal areas, equal duties), or a **largest-of**
  `{ largestOf ( <pathA> <pathB> ... ); value <X>; tol <X>; }` — the LARGEST
  of the named quantities must equal `value`.  With quantities that each
  fall as the knob grows, it solves the SMALLEST knob at which every one is
  within the bound without naming in advance which one binds (e.g. a
  converter's one diameter against every bed's `dP_over_allowable`,
  `tutorials/plant/ammoniaPEQ03_basicDesign`).  The run names the one it
  found largest at the design point, and says so when a second sits within
  `tol` of it (the kink of max()).  At least two quantities; `path`/`lhs`/
  `rhs` beside it are refused.
* dim(manipulate) must equal dim(targets) — it is a square Newton-ND.
* Target stream fields: `F` (kmol/s), `F_mass` (kg/s), `T`, `P`, `vf`.
* After convergence the simulator is replayed once at the design point, so
  the case ends with the full converged output (and `reports{}` run on it).

## 3. `type optimization;` — Nelder-Mead / SQP / MADS / Bayesian min/max

Canonical cases: `tutorials/steady/optimisation/optim01_column_reflux`
(KPI objective), `optim02_process_cost` (cost objective via postDict).

```
type    optimization;
method  nelderMead;                        // | `sqp` (smooth, constrained, shadow prices) | `mads` (derivative-free, constrained, integers native) | `bayesian` (opt-in, Gaussian process, for an EXPENSIVE simulation; no multipliers)

variables                                  // 1..n knobs, RAW dict paths
(
    { path units[0].operation.refluxRatio;  min 3.0;  max 5.0;  initial 4.0; }
    { path units[0].operation.feedStage;    integer true;  min 6;  max 12; }   // a count: one search per value
);
//  `converged` under nelderMead is EARNED (C1067): from the best point one
//  variable at a time is moved up and down (the initial simplex edge and a
//  tenth of it); a gain above tolF restarts the search there, `[restart n]`.
//  A COUNT (stages, feed stage, tubes, passes) is `integer true;`: a value
//  with a fraction is refused by the unit that reads it.
//  `initial` is OPTIONAL (C435): left out, the start is the value the case
//  already holds at that path, printed as `start: case value`.  Give it only
//  to start elsewhere; the run then prints both when they differ.
//  `complement <path>;` (C1012 E6): the driver writes 1 - x there in every
//  simulation, so the two fractions of a two-way split are ONE unknown:
//  { path variables.sPX; complement variables.sPY; min 0; max 1; initial 0.5; }

objective
{
    kind     kpi;             // kpi | stream | cost | costTotal | weightedSum
    path     column01.V_strip;
    sense    minimise;        // minimise (default) | maximise
}

options                       // optional (defaults shown)
{
    maxIter     80;
    tolX        5e-3;
    tolF        1e-4;
    simplexInit 0.15;         // initial simplex size, fraction of [min,max]
}

report  { file optimization_history.csv; }
```

* `objective.kind` decides how `path` is read:
  `kpi` → `<unit>.<kpi>`; `stream` → `<stream>.{F,T,P,vf}`;
  `cost` → `<unit>.{purchasedCost,bareModuleCost,totalModuleCost}`;
  `costTotal` → path is just the cost field name, summed over all units.
  The cost kinds REQUIRE a `system/postDict` with a sizing + costing chain.
* `objective.kind weightedSum` (C587 S-B4o, every method): `terms ( { kpi
  <response>; weight <w>; } ... );` is summed in the order written, one term
  of weight 1 is bit-equal to `kind kpi`.  A response with dimensions (a stream
  flow, T, P) needs a weight of the inverse dimensions in bracket form
  (`weight [0 0 1 0 -1] 50;`, or the named `h/kmol`, `s/kmol`, `h/kg`, `s/kg`), else refused; an empty list, a repeated
  response and an unknown response are refused by name.  Theory Guide
  `sec:outer-weighted-sum`.
* `complement`: the case's two values must already sum to 1 and min/max lie in
  [0, 1]; a `streams.*` channel, a value two variables write and method
  `columnRelaxation` are refused by name.  Theory Guide `sec:outer-complement`.
* Bounds are hard box constraints; an evaluation that fails to converge gets
  an infinite penalty (the simplex contracts away from it) — announced, not
  hidden.  Inner-pass chatter is silenced; the optimum is replayed once at
  full verbosity at the end.
* Beyond the box, a `constraints ( { kpi <path>; atMost|atLeast|equals <rhs>;
  tol <x>; } ... );` block is SHIPPED for `sqp`, `interiorPoint`, `mads` and
  `bayesian` (Nelder-Mead stays unconstrained: give it a penalty term in the
  objective, or switch method).
* A constraint on a weighted SUM of responses (C1012 E5): `{ terms ( { kpi
  <response>; weight <w> [unit]; } ... ); atMost <rhs>; }`, the grammar of the
  weighted-sum objective, in place of `kpi` (exactly one of the two).  Use it
  for a budget over several streams, or to write a ratio's limit without its
  division, e.g. a mole fraction cap w on Y as `{ kpi Y.m_toluene; weight 1
  h/kg; } { kpi Y.F; weight -<w*MW> h/kmol; }` `atMost 0;`, which still has a
  value when Y is empty (but the plant that makes nothing then satisfies the
  optimality conditions: start where the product is made).  A sweep's feasibility map reads it too;
  `columnRelaxation` refuses it.  Theory Guide `sec:outer-constraint-terms`.

### Optimisation and the recycle tear (C561)

Every `type optimization` run (any method) solves with `recycleTol` 1e-10, or
`optimisationRecycleTol` from system/solverDict, when that is tighter than the case's `recycleTol`; announced once
(`optimisation: recycle tear tolerance ...`). Reason: process05's FD gradient error 2.4e-2 at 1e-5, 1.2e-4 at 1e-10.
Sweeps and plain solves are unchanged.

### `method sqp;` — `options { fdMode forward|central|auto; }` (C496)

`fdMode forward` (default, step `fdStep`, n+1 runs per iteration) and `central` are as before.
`fdMode auto;` is OPT-IN (every shipped case runs byte-identically without it; gate
`check_sqp_adaptive`).  It chooses the step of each variable from the response's own noise
(ECnoise on nine points 1e-3 apart and again a quarter as wide, never the same point twice) and
curvature, per Shi, Xuan, Oztoprak & Nocedal (arXiv 2102.09762): forward `h = 8^(1/4) sqrt(eps/L)`,
central `h = (3 eps/M)^(1/3)`, central per variable when the forward error bound exceeds a tenth
of the stationarity tolerance.  The step is FITTED TO THE BOX at every gradient evaluation (no
evaluation leaves it; a variable whose box is narrower than 8e-9 is pinned and announced).
Measured (judge set of the bench, three reads, section 10 of the results): on a clean problem it
is ahead of the shipped default (0.83/0.83/0.72 against 0.67/0.61/0.39 of the cells at tau
1e-2/1e-4/1e-6) and behind IPOPT (0.94/0.89/0.78) and, at the coarsest tolerance, SLSQP
(0.89/0.83/0.72); with noise it is ahead of every gradient code with its default step and of the
derivative-free codes at sigma 1e-4.  It costs 1.3 to 3.3 times the default's simulator runs on
the four shipped flowsheets, whose noise is about 1e-13.  On `optim05` as shipped it ends
`STATIONARY, NOT CERTIFIED`: that case varies `T_feed`, which nothing reads, and a component with
a zero gradient and the noise of a 6.6e8 objective in its bar cannot be certified (`optim09` is
the same problem without it and converges).  `fdStep` is ignored.
  - Noise is UNKNOWN when a stencil point fails, no level shows, or the two stencils disagree:
    announced, fixed steps, NO error bars.  Never a floor.
  - THE VERDICT: `CONVERGED` needs the gradient re-estimated at the point and its error bar (3 sd
    of ||grad L||inf) below the tolerance; the tolerance is scaled by the size of the gradient
    terms, PER COMPONENT (and the step must be small per variable).  It also needs the gradient
    CONFIRMED by a second step (3.7 times the first) and no unresolved multiplier large enough to
    move a tolerance.  The residuals met with a bar above its tolerance, or
    unavailable, print `STATIONARY, NOT CERTIFIED`, exit 1, with the bar beside the tolerance.
  - Multipliers print `lam (+-bar)` on a CERTIFIED run only (otherwise `bar unavailable: run not certified`; the bar omits the displacement of x*): 2 sd, first order, through the QP's B-weighted map; `NOT
    RESOLVED` when the bar exceeds the value, `error bar unavailable` when it cannot be
    defended, `inactive: exactly 0` for an inactive row.  It omits the displacement of the
    optimum, correlations between responses and the active-set uncertainty.
  - Rounding is the floor of the certificate (C561): if every response's measured noise is the rounding floor,
    a stationarity tolerance below the gradient's 3-sd rounding bar is raised to that bar, and the run prints it.
    The multiplier bars do NOT include the stopping error of the units' solvers (a bias: optim09's size-cap
    shadow price is off by 180 EUR/m3 against a bar of 0.13); the printed legend says so.
  - It also relaxes the Armijo test by the merit's noise (our simplified form, not the paper's
    eq. 2.19), restarts once (B = I, central) after a failed line search, reuses the BFGS
    gradients, and runs the QP in robust mode (a robust QP that fails is solved again by the
    default QP before anything is concluded).
The self-check also runs HS35/HS21/HS71 under auto, clean and with 1e-7 noise.  Theory: Theory
Guide `sec:sqp-adaptive-fd`.  Witness case: `tutorials/steady/optimisation/optim09_sqp_fdmode_auto`.

### Several integer variables under `sqp`, `interiorPoint`, `nelderMead` (C654)

One `integer true;` variable is enumerated (`optim06_integer_stages`).  Two or more, or
one with any key below, are SEARCHED: each combination of the integers is one run of the
declared method over the continuous variables, started where its neighbour ended (and cold
if that fails).  Nothing is relaxed.

* `options { integerSearch auto; }`: `exhaustive` (every combination), `neighbourhood`
  (from neighbour to neighbour, steps halving to 1, then two integers at a time), or `auto`
  (default): exhaustive up to `enumerateUpTo 50` combinations.
* `maxSubproblems 200`: the budget; running out exits 1 and says so.  `integerStarts 3`:
  the variables' `initial`, then Halton points.
* `threads 3;` solves a ring of neighbours in parallel; same output as the serial run.
* Output: a row per combination on the log and in `integer_search.csv`; KPIs
  `integerSearch.{subproblems,combinations,exhaustive,neighbourhood_done,unknown}`.
* WHAT IT PROVES, printed at the end: every combination tried, or no better one among those
  that differ by one in one or two integers.  A local optimum, not a global one; a
  combination with no state is counted `unknown`.
* Witness `tutorials/steady/optimisation/optim17_integer_search_column`: stages, feed stage
  and reflux; 68 of 550 combinations, the same design as all 550.  Theory Guide
  `sec:integer-search`.

### `method mads;` (C494) — nonsmooth, constrained, integer

Mesh Adaptive Direct Search with the progressive barrier (`src/solver/MADS.H` says
what was read and every deviation).  Same `variables`, `objective` and
`constraints` grammar; differences:

* `integer true;` on a variable is searched NATIVELY (mesh floor of 1) — no
  enumeration, and any number of integer variables.  Give an `initial` (default: the
  lower bound).
* `options { maxEvaluations 1000; tolX 1e-3; seed 0; initialPollSize 0.1; tau 0.5; maxIter 200; }`
  — `tolX` is the final poll size as a fraction of each variable's range; `seed` is the
  Halton index offset of the poll directions (same seed, same run); a repeated point is
  not re-simulated (cache) and not counted.
* PARALLEL EVALUATION (C587, opt-in, `choupoSolve` only, `method mads`, and see the next item for the others):
  `options { evaluationBlock 4; threads 4; evaluationCpuLimit 0; }`.  No key: today's run,
  bit for bit.  `evaluationBlock b` hands the poll to the evaluator in blocks of `b` points
  (records classified in list order); `threads` forks that many child processes at once
  (default `min(b, 4, thread rule)`, capped by `CHOUPO_THREADS`); `evaluationCpuLimit` is the
  CPU seconds of one evaluation (0 = none; a child past it is a failed evaluation of that
  point).  For a fixed `b`, the history and stdout are identical at any `threads` and with
  `CHOUPO_EVALUATION_POOL=serial`; `b = 1` through the pool equals the run without keys; a
  different `b > 1` is a different search.  Refused outside `choupoSolve`, with
  `solutionControl { write true; }`, and under `bayesian` or a `nelderMead` with no integer variable.  Measured on the cheap
  `optim07` the pool is SLOWER (whole run 1.66 s against 0.54 s for 126 simulations, about 13 ms against 4 ms per evaluation, machine loaded): it pays when one evaluation costs far more (a recycle flowsheet: witness `tutorials/steady/optimisation/optim11_mads_parallel_recycle`, 0.3 s per simulation, block 4 at 4 threads 22 % faster than at 1 thread in the case header's table).  A child writes NOTHING to the case directory: it runs in a scratch directory of links to the case, so the report files of an evaluation land in a scratch `reports/` that the parent removes.  Theory Guide `sec:mads-block`, `sec:outer-evaluation-pool`.
* THE POOL FOR THE OTHER METHODS (C587 S-A5, same keys, `choupoSolve` only): under `method sqp` or
  `interiorPoint` EVERY simulation is a forked child's (base point, noise probe, line search) and the
  `n` perturbed points of a forward gradient (`2n` central) go out as one block; the run is identical
  at any `threads`; `fdMode auto` is refused with the keys.  With an `integer;` variable (any of
  `nelderMead`, `sqp`, `interiorPoint`) each integer value's inner problem is one child, the child's
  printed text is replayed in the order of the values (stdout = the serial run's), no nested pool, and
  the best value is re-run once in the parent to publish its result.  `nelderMead` without an
  integer and `bayesian` refuse the keys.  The largest per-child `jacobianThreads` goes to stderr.
  Theory Guide `sec:outer-evaluation-pool`.
* SEARCH STEP (C587 A.5, opt-in, `method mads` only): `options { search speculative; }` tries,
  before the poll, one point further along the last dominating step (on the current mesh,
  integers stay integers); if it dominates, the poll is skipped.  Default `none`: no number
  moves.  The iteration table prints `found by search` or `found by poll`; the history gains
  `nSearch,foundBy`; the end prints search points simulated and wins.  Own rule, from memory;
  `options { search quadratic; }` (S-A4c) fits quadratic models of f and of each constraint on the cache near each centre, minimises them on the mesh, falls back to the speculative point (said); the log prints a `search:` line per iteration (model kind and points, or why none), the history gains `searchInfo` (only when the key is set), the end prints models LS/MFN/none and fallbacks.  Measured: it did NOT save simulations on optim07, HS35 or CB3 (table in `optim12_mads_search`'s header and Theory Guide `sec:mads-search`); opt-in.  Theory Guide `sec:mads-search`.
* A constraint is relaxable: an infeasible trial point is kept while its violation is
  below a falling threshold; the end prints `ACTIVE` for constraints within 1e-3 of their
  bound.  There are NO Lagrange multipliers (use `sqp` for shadow prices on a smooth
  problem).
* CLOSURE GUARD (all three methods): an evaluation whose run publishes a mass/element closure above 0.1 % is a FAILED evaluation, and a replay above it is not reported as an optimum (exit non-zero).  A steady optimum's closure is held by the run's own balance reports, not by the guard.
* Before every run a self-check (HS35 smooth, CB3 non-smooth, vs published optima) runs and
  is announced; a miss aborts the run.
* On a smooth problem MADS costs more simulations than `sqp` (measured, table in
  `docs/audits/2026-11-24-optimizer-comparison.md`); choose it for what `sqp` cannot take.
* Witness: `tutorials/steady/optimisation/optim07_mads_mixed_column` (stages integer +
  reflux continuous + purity constraint, one run, against `optim06`'s enumeration).
* A COMPLETE `system/outerDict` (integer feed stage + continuous reflux + one constraint), run and read:
  ```
  type    optimization;
  method  mads;
  variables ( { path units[0].operation.feedStage;   integer true; min 5; max 12; initial 8; }
              { path units[0].operation.refluxRatio; min 1.2; max 4.0; initial 2.0; } );
  objective   { kind kpi; path column01.Q_reboiler_kW; sense minimise; }
  constraints ( { kpi column01.x_D_LK; atLeast 0.98; } );
  options { maxEvaluations 300; tolX 1e-3; seed 0; }
  ```
  A `views` block in `system/postDict` is welcome under `optimization`: the views are drawn ONCE, on the final (optimal) pass, announced `[views] drawn once ...`.  Under a `sweep` only views of `op sweep; table points;` are drawn; a view naming a unit operation is announced once and the sweep's default figures are drawn instead.

### `method bayesian;` (C499) — an expensive simulation, few runs

A Gaussian-process surrogate of the objective and of each constraint (`src/solver/BayesOpt.H` says
what was read), the next simulation chosen by expected improvement times the probability of
feasibility; the budget counts SIMULATIONS.  Same `variables`, `objective` and `constraints`
(inequalities only: an equality is refused by name).

* `options { budget 40; seed 499; eiTol 1e-4; nInit 0; }` — `nInit` 0 means 2n+2 start points
  (the declared `initial` plus a seeded Halton design).  Same seed, same run.
* A FAILED evaluation (non-convergence, non-zero exit, the closure guard) is never a number in
  a model; the run counts it and steers away from it.
* It prints, per simulation, the next point, the prediction BEFORE the run (mean and 95 % band),
  the expected improvement and the probability of feasibility, and after the run the outcome and
  the coverage of the band.  A self-check (Branin, a constrained 2-D problem) runs first.
* NO multipliers: no shadow prices, no KKT certificate.  Finish with `method sqp` from its best
  point.
* MEASURED (median of five seeds, simulations to within 1 % of the best known value): optim04
  (0.01 s per simulation) 15 against 25 for `sqp`, but 0.1 % reached on 2 of 5 seeds; the reactive
  MTBE column column19 (about 20 s per simulation) 23 against 22, with 14 to 18 of its 25 runs
  failed.  It is the WRONG tool where part of the box does not converge.
  `docs/audits/2026-11-24-c499-results.md`.
* Witness: `tutorials/steady/optimisation/optim08_bayesian_membrane`.

### `method interiorPoint;` — the interior-point optimizer on the process problem (opt-in)

```
type    optimization;
method  interiorPoint;
options { maxIter 40; fdStep 1e-3; fdMode central; ipTol 1e-5; }
```

* Same `variables`, `objective` and `constraints` blocks as `method sqp;` (`atMost`, `atLeast`,
  `equals`).  The problem is handed to Choupo-IP (Wachter & Biegler 2006, Algorithm A): bounds
  are a logarithmic barrier, inequalities get slacks, no iterate leaves the box.
* Gradients and the constraint Jacobian: the SQP back-end's fixed-step finite differences (one
  routine, `solver::fdResponseGradients`); `fdMode forward` (default) or `central`; `fdMode auto`
  is REFUSED.  Next to a bound the outside side is not simulated (one-sided, announced).  Every
  evaluation passes the closure guard; a failed simulation is never a number.
* Hessian: damped BFGS of the Lagrangian from those gradients (no extra simulation); zero in the
  restoration phase.  Convergence is superlinear at best.
* `ipTol` (default 1e-5): tolerance on the optimizer's scaled KKT error.
* Prints: the optimizer's header and per-iteration trace, then status with the named stop,
  iterations, simulator runs, barrier parameter and KKT error at exit, BFGS updates, the optimum,
  ACTIVE BOUNDS with shadow prices, constraint multipliers (an inactive row keeps a residue of
  order mu/slack), and the caveat "the optimum is only as valid as the model at that point" (the
  replay at the optimum reports any validity window left).  Not converged: exit 1.
* MEASURED on optim04's problem: recovery 0.3974483 in 28 iterations and 125 simulations, against
  0.3974514 in 2 iterations and 25 simulations for `sqp`; same active constraint and multiplier
  (1.1808).  The iterate stops about mu/z inside an active bound.  Use it for many bounds and
  inequalities with an unknown active set, not for a small problem `sqp` solves in two steps.
* Theory Guide `sec:outer-interior-point`.  Witness:
  `tutorials/steady/optimisation/optim10_interior_point_membrane`.

### `method columnRelaxation;` — the relaxed column design (C587 S-B4a)

```
type    optimization;
method  columnRelaxation;
variables ( { path units[0].operation.refluxRatio; min 0.3; max 0.95; }
            { path units[0].operation.distillateRate; min 40 kmol/h; max 69 kmol/h; } );
objective { kind weightedSum; terms ( { kpi distillate.F; weight 1 h/kmol; } { kpi column01.R; weight -50; } ); sense maximise; }
constraints ( { kpi distillate.x_benzene; atLeast 0.95; } );
options { maxIter 60; ipTol 1e-5; gradientAudit true; }
```

* ONE-UNIT case: one `distillationColumn` with `model fullMESH;`, total condenser,
  `outputs ( <distillate> <bottoms> )`, no postDict, no evaluation pool.  The candidates are the
  case's own `refluxReturn ( { stage k; share c; } ... )` and each feed's `stages (...)` list
  (a feed is mapped by `inputs ( feed );` + `feeds ( { stream feed; stages (...); } )`; with
  `in feed;` the column reads `feedStage`); the shares on disk are the start.  Continuous
  variables: `refluxRatio`, `distillateRate` only.  Integer variables refused (the stage count and
  feed positions are enumerated by the neighbourhood below).
* Kraemer, Kossack & Marquardt 2009: rows sum c = 1, sum phi = 1, per feed and stage
  sum_{t<=s} phi_t <= sum_{j<=s} c_j; LOOSE step with the purity as declared, then TIGHT from the
  loose answer with eq. 17 (x_D,c >= p becomes sum_k c_k y_{k,c} >= p); TIGHT runs only when the
  reflux has two or more candidates and a distillate purity bound is declared.
* Responses allowed: `<col>.R`, `<col>.Q_condenser_kW`, `<col>.Q_reboiler_kW`,
  `<col>.nStagesActive`, `<product>.F`, `<product>.x_<c>`; others refused by name.
* Gradients: the column's analytic view (share and design columns closed form, State block
  differenced); one column solve per trial from the case's seed; damped BFGS Hessian.  A trial
  that fails is a FAILED evaluation, printed.
* `gradientAudit true`: at each optimum, every gradient entry against whole solves (forward
  differences at h, h/2, h/4, two Richardson levels); prints eps_L and eps_L / s_d (the IP's dual
  scaling).  MEASURED (w2, Biegler 1997 Table 17.4): eps_L / s_d = 3.6e-7 loose; 2.1e-7 and
  3.1e-7 (loose, tight) with the reflux over 1..3; `ipTol 1e-5` kept (well above the largest).
* Prints per iterate objective, E_0, nStagesActive, largest fractional share, cond(J_s), the
  constraint responses and the share strips; then the relaxed answer.  No global optimum is
  claimed.
* NEIGHBOURHOOD (C587 S-B4b), always after the relaxed answer: ordinary columns (no shares)
  with stage counts floor/ceil of nStagesActive* and one more each side (also when integral),
  each feed b*-1, b*, b*+1 in BOTTOM numbering (b = nStages - s + 1, reboiler b = 1).  A
  neighbour must map into the declared superstructure (reflux on stage nStages - N' + 1 a
  `refluxReturn` candidate, each feed a `stages` candidate, no feed on stage 1); otherwise it is
  listed INADMISSIBLE and not run.  No reflux shares = the stage count is the case's.  Each
  neighbour: (R, D) re-optimised by the same IP from the relaxed (R, D), from start A (the
  relaxed profile's wet stages as an in-memory declared `stageProfile`; no default-seed
  fallback, so no silent branch change) and start B (the unit's own seed).  Disagreeing starts
  are re-checked at the same (R, D): "two steady states" or "one steady state".  Table: every
  row, both starts, both numberings, objective, IP status, feasible, fingerprint (FNV-1a over the
  bits of outlets + stage profile).  Answer = best feasible row, REPLAYED with its winning start;
  replay fingerprint must equal its row's (else the run throws).  Then "GAP: relaxed - best
  enumerated" signed, never attributed.  Serial (no pool).  `reports/` csv gains `neighbour`,
  `best`, `gap` rows.
* MEASURED (scratch): w2: 7/9-stage rows inadmissible (no reflux shares), best 8 stages feed
  stage 5, 13.096726, gap -5.2e-6; reflux over 1..3 with a stage cost of 10: 18 runs, 538
  solves, 6-stage columns infeasible, best 7 stages feed stage 5, -66.593929, gap -1.8e-5; no
  two steady states; replay = row (fingerprint), and a hand-written plain case of the start-B
  winner gives `converged/` md5-identical to the replay's.
* Theory Guide `sec:column-relaxation` (neighbourhood: `sec:column-relaxation-neighbourhood`; witnesses: `sec:column-relaxation-witnesses`).
* TUTORIALS (C587 S-B4c), comparisons except the replay identity: `optim13_column_relaxation_biegler`
  (Biegler 1997 Table 17.4; band at 1.05/1.12/1.20 bar, feed state kept, 13.952/13.097/12.162 vs the
  book's 13.144; feed tray 4 at all three; the loose step prints `restoration failed` just above `ipTol`,
  the ordinary columns converge), `optim15_column_relaxation_optim06_twin` (optim06's question on the
  full MESH with Q_reboiler: same column as the enumeration, N 14, R 3.123023, 72 passes vs 128),
  `optim14_column_relaxation_mt1` (Viswanathan & Grossmann 1993 MT1, 39-stage superstructure: with
  `options { hessian rowSecant; maxIter 500; }` both steps converge, N* 25.54, fractional; best
  neighbour 26 stages, feeds 11/15 from the bottom, R 1.8902, vs the paper's 30 -- on a one-pressure
  model, so not a better answer to the paper's problem; the paper's design in this model has R 1.620).
* `options { hessian rowSecant; }` (columnRelaxation only, default `bfgs`): one SR1 secant per curved
  function (objective and each row), W = sigma H_f + sum lambda_k H_k (`src/solver/ip/RowSecant.H`,
  Theory Guide `sec:column-relaxation-row-secant`).
* Neighbourhood order and skip: counts evaluated outward from N*; once every admissible feed position
  of a count N is infeasible the counts below N are listed SKIPPED and not run.  An ASSUMPTION printed
  on the log, not a proof.
* A feed declared by `feedStage` is MOVED by the neighbourhood; a
  one-stage `feeds ( { stream f; stage k; } )` entry keeps it fixed (OptimizationDriverColumn.cpp:1003-1008).

## 4. Parameter estimation

**Canonical: `fitParameters` under choupoProps** — a `propsDict` operation,
NOT an outerDict.  Levenberg-Marquardt on dotted property-package parameters
vs experimental data, with identifiability statistics and an opt-in
promote-proposal writer.  Full recipe + the identifiability lesson:
`patterns.md` §4; tutorial `tutorials/steady/optimisation/fitNRTL01_ethanol_water`.

**RETIRED `fitBinaryPair`** — the factory throws, naming `fitParameters`
(choupoProps) as the replacement; `fitNRTL01_ethanol_water` was migrated to
fitParameters keeping its golden.  There is no runnable grammar to document
(historical note only).

## The sweep CSV becomes a one-click plot in the GUI

When the case runs from the GUI's Assistant console, any `.csv` written
inside the case (the sweep/designSpec/optimization `report` file) is offered
as a **one-click plot chip** above the console input.  After authoring a
sweep for a student, tell them: run the case, then click the chip to see the
trend — no external plotting tool needed.
