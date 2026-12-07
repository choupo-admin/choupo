# C587 — parallel MADS with a search step, and the analytic-unit interface

Design record (architecture item, CLAUDE.md rule 4f).  Status: DESIGN, nothing
built.  Written 2026-12-07 on `main` 673e50afdc.  Every engine fact below
carries the `file:line` it was read at in that tree; every number comes from a
run named in section 2 or from a cited source; what was not read says so.

Decided with Vítor (2026-12-07) and NOT reopened here:

* Choupo stays sequential-modular.  The equation-oriented flowsheet is
  deferred by the philosophy (`docs/architecture/project-philosophy.md:43-44`;
  `docs/architecture/settled-contracts.md:3633-3637`).  This design builds
  none of it; Part C only keeps the door open.
* The sector hierarchy is authoring and namespace only, "never a recursive
  solver-within-a-solver" (`settled-contracts.md:3639` onwards, SETTLED
  2026-06-08).
* The full MESH declares its structure and keeps its dense linear solve
  (`settled-contracts.md:2186-2201`).
* The column numerics are consolidated, not extended, and the column's MESH
  core is being extracted by item C566 (backlog row C566, PARTIAL; its order of
  work is fixed).  Part B is written to SIT ON C566's extracted residual
  evaluator, never to patch the monolith.

The document has three parts and then SLICES, RISKS and OPEN QUESTIONS.

---

## 1. What exists today (read, with file:line)

### 1.1 MADS

| fact | where |
|---|---|
| `mads(eval, x0, lo, hi, opts)`: ONE evaluator of ONE point, called synchronously | `src/solver/MADS.H` (the `MADSEvaluator` type and the `mads` declaration); `src/solver/MADS.cpp:143-163` |
| search step EMPTY | `MADS.H:95`; banner `src/outerDriver/OptimizationDriver.cpp:758` |
| opportunistic poll: the first dominating trial ends the poll | `MADS.H:96`; `MADS.cpp:289-302` (`&& !dominating` in both loops) |
| poll order: direction j = 0..n-1, sign + then -; then the secondary centre, first direction only, and only when the primary poll did not dominate | `MADS.cpp:289-305` |
| incumbents are recomputed from the WHOLE cache after each iteration; a tie in f keeps the entry inserted first | `MADS.cpp:170-187` (`e->f < xF->f`, strict) and `all.push_back` at `MADS.cpp:161` |
| barrier threshold update reads the whole cache | `MADS.cpp:308-328` |
| bounds by projection; integers rounded in `project`, mesh floor 1 | `MADS.cpp:133-140, 211-223` |
| failed evaluation = h = +inf, counted | `MADS.cpp:150-159` |
| cache keyed on the projected point; a hit is not re-simulated | `MADS.cpp:130, 144-146` |
| the budget is tested inside the poll loop | `MADS.cpp:300` |
| self-check HS35 and CB3, two runs compared for determinism | `MADS.cpp:340-419`; called every run at `OptimizationDriver.cpp:709-716` |
| the driver's evaluator: re-read the flowsheet dict, write the variables, SWAP `std::cout`/`std::cerr` to a sink, call the simulator closure, read objective and constraints, account a failure in the ledger | `OptimizationDriver.cpp:774-843` (the stream swap: `:792-793`, restored `:833-834`) |
| MADS options in the driver | `src/outerDriver/OptimizationDriver.H:206-210` |
| integer variables: declared `integer`, native under MADS, enumerated under the other methods | `OptimizationDriver.cpp:242-264, 440` |
| ONE shipped case uses `method mads` | `tutorials/steady/optimisation/optim07_mads_mixed_column/system/outerDict` (grep over `tutorials/`, 2026-12-07: 1 hit) |

### 1.2 The thread helper and who uses it

`solver::workerThreads(declared, jobs, who)` and `solver::parallelFor(n,
threads, body)` (`src/solver/ParallelFor.H:70-74`).  The rule
(`src/solver/ParallelFor.cpp:72-101`): `declared > 0 ? declared : allowed CPUs
- 2`, capped by `CHOUPO_THREADS` and by the number of jobs; 1 under
`__EMSCRIPTEN__`.  `parallelFor` rethrows the exception of the lowest index
(`ParallelFor.cpp:105-140`), so the error does not depend on the thread count.

Callers today (grep, 2026-12-07): the batch plant's per-vessel loop
(`src/applications/choupoBatch/main.cpp:2053-2068`), the ternary view
(`src/postProcessing/views/Ternary.cpp:105-113`), the brute-force sensitivity
of the batch reactor (`src/unitOperations/batch/BatchReactor.cpp:911-915`).
None of them runs a FLOWSHEET per job.

A second, older thread pool lives in `newtonND`: the finite-difference
Jacobian, opt-in by `NDOptions::parallel`, "set ONLY when the residual F is
thread-safe ... The recycle / flowsheet Newton mutates unit state -> leave
false" (`src/solver/NewtonND.H:256-258`; the pool `src/solver/NewtonND.cpp:276-292`).
It is switched on by the column's MESH (`src/unitOperations/distillation/DistillationColumn.cpp:4425`
and `:6492`) and the pellet model (`src/unitOperations/reactor/pellet/PelletDiffusion.cpp:279`).
So the THERMO layer under a `const ThermoPackage` is already built for
concurrent readers (`src/core/CacheGuard.H:30-44`), and the advisory sink
carries a mutex for that reason (`src/core/Advisory.H:128-137`).  The
flowsheet layer was never asked to be.

### 1.3 The full-MESH column: what its Newton exposes

Read in `DistillationColumn::solveSimultaneous`
(`DistillationColumn.cpp:2819-7855`, one function).

* **Unknowns** (`:6184-6193`): N stage blocks of `mv = n + 2` =
  `[x_0..x_{n-2}, T, V, L]`, then the equilibrium extents (`iXi`), then the
  distillate `D` when the specification is `bottomsRate`/`boilupRatio`
  (`iD`), then the decanter's tail (`iDecF`).
* **Residual**: a LAMBDA, `residualFwith` (`:6255`), closed over the locals of
  the function; wrapped as `residualF` (`:6438`).  Rows per stage: n-1
  component balances (`:6322-6338`), the summation (`:6340`), the total
  balance or the stage-1 vapour rule (`:6341-6350`), and the energy balance
  or a specification row (`:6351-6409`); rows beyond the blocks for D and the
  extents (`:6413-6429`).  Every row is scaled to a fraction (`:6207-6231`).
  It is NOT a member, has no name outside the function, and cannot be called
  by anything but the Newton twelve lines below it.
* **Jacobian**: FINITE DIFFERENCES with respect to the INTERNAL unknowns only.
  Three-colour differences when the column carries no tail, no reaction and no
  Murphree efficiency (`:6567-6586`), dense differences otherwise; the one
  closed-form piece is the `ln x` term of a chemical-equilibrium row
  (`:6444-6452`, `:6587-6588`).  The analytic band assembler that exists
  (`:4624-4707`, `analyticBands`) belongs to the constant-molal-overflow MESH
  (the seed), not to the full MESH, and is also with respect to the stage
  unknowns only.
* **Inlet streams**: enter as captured CONSTANTS — `Ffeed[j]`, `zfeed[j][i]`
  in the component and total rows (`:6332-6336, 6346-6349`) and
  `stageFeedEnthalpy[j]` in the energy row (`:6240-6244, 6405`).  No
  derivative of any row with respect to a feed's flow, composition,
  temperature or pressure is formed anywhere.
* **Design variables**: `R`, `D`, `Bspec`, `boilup` enter as captured constants
  (`:6299-6301, 6345, 6349-6352`); the duties are computed after the solve
  ("The free duties are computed post hoc", `:6174`).  No derivative with
  respect to any of them.  The stage count N and the feed stage are
  STRUCTURE: N sizes the unknown vector (`:6187`), a feed's stage is the index
  `r.j` (`:6241-6242`).  A changed `nStages` is a new column
  (`tutorials/steady/optimisation/optim06_integer_stages/system/outerDict`,
  header: "each one a NEW run").
* **The audit hook**: one `JacobianAuditLedger` per unit per run, handed by the
  flowsheet (`src/unitOperations/flowsheet/Flowsheet.cpp:1281-1288`), read by
  the full MESH (`DistillationColumn.cpp:6589-6590`); it records the
  structure and analytic-against-difference measurements of a system
  (`src/solver/NewtonND.H:140-150`).  It audits a Jacobian; it does not
  export one.

**Verdict.**  Today the full MESH exposes NOTHING outside its own function:
a residual lambda and a finite-difference Jacobian in the internal state.
The linking blocks (d rows / d inlet stream) and the design blocks
(d rows / d reflux, rates) do not exist; the two structural integers are not
variables of any equation.

### 1.4 Choupo-IP

`solver::InteriorPoint::solve(const NLPProblem&, const IPOptions&)`
(`src/solver/ip/InteriorPoint.H:143`): Algorithm A of Wächter & Biegler
2006 (`InteriorPoint.H`, Description).  The problem type
(`src/solver/ip/NLPProblem.H:86` onwards): `min f(x)` s.t. `cL <= c(x) <= cU`,
`xL <= x <= xU`; the caller WRITES the gradient of f and the Jacobian of c;
the Jacobian is a DENSE row-major matrix (`NLPProblem.H:84`); the Hessian of
the Lagrangian defaults to central differences of the analytic gradient, 2n
gradient evaluations (`NLPProblem.H`, Description, and `:125-128`), or is whatever the
problem supplies.  A failed evaluation returns `false` and the optimiser
halves the step (`NLPProblem.H:116-118`).

Two problems implement it: the Gibbs reactor (`GibbsNLP`,
`src/unitOperations/reactor/gibbsMethod/InteriorPointGibbs.cpp:72`, analytic
derivatives) and the process optimiser (`OuterNLP`,
`src/outerDriver/OptimizationDriverIP.cpp:90`: finite-difference gradients
over whole simulations and a damped BFGS Hessian, `:45-59, 154-228`).

There is no LP and no MILP solver in `src/solver/` (listing, 2026-12-07:
ActiveSetQP, BayesOpt, BlockTridiagonal, LU, MADS, NelderMead, NewtonND,
NewtonRaphson, ODE, PseudoTransient, SparseLU, SQP, StabilityTest, Wegstein,
ip).  A sparse LU exists (`src/solver/SparseLU.H`), used by the stiff
integrators.

---

## 2. MEASURED for this design (2026-12-07, worktree build of 673e50afdc)

Machine: the laptop, 10 allowed CPUs (`nproc`), load average 0.6-3.7 during
the runs (other work on the machine; times are single runs, not means).  All
runs with `./choupoSolve` of the worktree on scratch copies under
`/tmp/claude-1000/s/617902865262/scratchpad/c587/`.

**M1. The MADS witness today** (`optim07_mads_mixed_column`, unchanged):
converged, "poll size below tolerance", 32 iterations, **126 simulations**, 27
cache hits, optimum `nStages = 14`, `refluxRatio = 2.901563`, objective
`3.482054e-02` kmol/s, feasible.  Wall **0.46 s** for the whole run (user 0.43
s), peak resident memory 20 MB.  Two runs give the same
`optimization_history.csv` (md5 `8c28382bcffed4f2c415db3680328ce6`, 33 lines).
So one evaluation of this witness costs about 3.4 ms (0.43 s / 127 passes,
self-check included).

**M2. The enumeration today** (`optim06_integer_stages`, unchanged): best
`nStages = 14`, objective `3.47900e-02`; 3 of 7 stage counts converged
feasible; "failed evaluations across the enumeration: 2 of 74"; wall 0.26 s.

**M3. One column solve** (optim07 without its `outerDict`): wall 0.05 s whole
process, 20 MB; with `model fullMESH;` added: 0.03 s.  The process start, the
case read and the reports are inside these numbers: an `exec` per evaluation
would cost about ten times the evaluation itself on this witness.

**M4. `fork` + pipe + `waitpid`** from a parent holding 20 MB of touched
memory (a 25-line C++ test, 1000 repetitions): **0.66 ms** each.  That is 19 %
of one optim07 evaluation and nothing beside an expensive one.

**M5. Files written by a MADS run** (`strace -f -e trace=openat,creat,mkdir,rename,unlink`
on optim07): `optimization_history.csv`, then `reports/balances/*`,
`reports/laws/*` and `converged/*` — EACH ONCE, by the replay at the optimum.
The 126 evaluations write no file in the case directory.

**M6. Throughput of independent solves, evaluation single-threaded** (the
recycle plant `tutorials/plant/ammoniaPEQ02_feasibility50bar`; user time
equals wall time, so one thread): one alone 0.17 s; FOUR at once, each in its
own copy, 0.164 s for the four.  Four processes, four times the work, the
same wall clock.

**M7. Throughput when the evaluation already uses the cores** (the reactive
full MESH `tutorials/steady/distillation/column19_mtbe_reactive_mesh`, whose
Jacobian runs on the `newtonND` thread pool):

| processes at once | `CHOUPO_THREADS` | wall for all | wall per solve |
|---|---|---|---|
| 1 | unset (8 threads) | 1.96 s | 1.96 s |
| 1 | 1 | 9.38 s | 9.38 s |
| 4 | 1 | 9.35 s | 2.34 s |
| 8 | 1 | 15.0 s | 1.87 s |
| 4 | 2 | 6.68 s | 1.67 s |

All eight copies wrote the same `converged/distillate` (one md5), at 1, 2
and 8 Jacobian threads and under contention: the thread count of the inner
Jacobian does not move a bit here.  And: ONE solve with the cores to itself
(1.96 s) is as fast per solve as eight at once (1.87 s); four processes of
two threads are 1.17 times better.  Where the evaluation is a parallel-
Jacobian column, the cores are already spent and the pool buys almost
nothing.

**What the measurements say about the design.**

1. No shipped optimisation case is an expensive black box (optim07: 3.4 ms
   per evaluation).  The byte-identity contract can be shown on optim07; the
   WALL-TIME gain cannot.  The evidence needs a witness whose evaluation is
   expensive AND single-threaded — a flowsheet with a recycle (M6 scales) —
   and slice S-A3 must build it (A.7).
2. The pool and the MESH's Jacobian threads compete for the same cores (M7).
   The per-child cap of A.6 is not a detail: it decides whether the pool
   helps.
3. `fork` without `exec` is cheap enough even for the cheapest witness (M4
   against M1); `exec` is not (M3).

---

## PART A — MADS for expensive black boxes

### A.1 Can two flowsheet solves run in one process at once?  NO, not today

Measured by reading the solve path.  Each item below is, alone, a reason:

1. **The evaluator swaps the process's `std::cout` and `std::cerr`**
   (`OptimizationDriver.cpp:792-793`, restored `:833-834`; the same idiom in
   the other four back-ends at `:518, 1026, 1603`).  `rdbuf` is process-wide:
   two evaluators would write into each other's sink and restore each other's
   buffer.  The engine prints from 1464 `std::cout` sites under
   `src/unitOperations`, `src/thermo`, `src/streams`, `src/solver` (grep
   count, `.cpp` only), so "give each thread its stream" is a change at every
   one of them.
2. **Three per-PASS logs are process singletons**, cleared at the start of
   each pass and drained at its end: `AdvisoryLog`, `ThermoResolutionLog`,
   `ProblemDivergence` (`src/applications/choupoSolve/main.cpp:195, 196, 200`;
   drained `:347` and the two lines after).  `AdvisoryLog` is mutex-guarded
   (`Advisory.H:128-137`) but SHARED: pass B's `clear()` erases pass A's
   advisories.  The other two are unguarded vectors
   (`src/core/ThermoResolution.H:160-171`, `src/core/ProblemDivergence.H:108-125`):
   a data race.
3. **The simulator closure writes unguarded shared state**: the pass counter
   and the two lazily built package caches
   (`choupoSolve/main.cpp:1071-1074, 1076, 1093-1113`).
4. **The balance alarm is a process-wide set**
   (`src/reporting/BalanceAlarm.H:95-99`), read after the reports
   (`choupoSolve/main.cpp:1131`).
5. **Unguarded announce-once latches on the unit path**:
   `Flowsheet.cpp:1438` (a `static std::set`), `Valve.cpp:259`,
   `DistillationColumn.cpp:799`, `RateBasedSegment.cpp:788` (a `static
   std::map`).  The column's other latches are guarded
   (`DistillationColumn.cpp:201-202, 664-665, 1161-1162`); the unit
   registries are written only at start-up (`UnitOperation.cpp:101` and its
   siblings).  A grep for function-local mutable statics under
   `src/unitOperations`, `src/streams`, `src/solver`, `src/outerDriver`,
   `src/applications/choupoSolve` returns 38 lines, most of them registries;
   the four above are the ones that are written during a solve with no lock.
6. **Files in the case directory**: with `solutionControl { write true; }` a
   pass writes instants under the current directory
   (`choupoSolve/main.cpp:244-254`), and the restart hook reads them back
   (`:292-299`); see section 2 for what a MADS run of the witness actually
   opens for writing.
7. **The driver's own ledger** (`ledger_`, `closureKeysSaid_`,
   `OptimizationDriver.H:234-247`) is mutated inside the evaluator
   (`OptimizationDriver.cpp:776, 837-840`).

`NewtonND.H:256-258` already says it in one line: the flowsheet Newton
"mutates unit state -> leave false".

### A.2 The decision: one PROCESS per evaluation, by `fork` without `exec`

Three ways to evaluate a block of points concurrently were weighed.

| | in-process threads | `fork`/`exec` of `choupoSolve` on a scratch copy | `fork` WITHOUT `exec` (recommended) |
|---|---|---|---|
| engine change | items 1-7 of A.1: a per-pass context object threaded through the flowsheet and the reports, a per-thread output stream at 1464 print sites, every latch guarded; then a thread-sanitizer campaign | none in the engine; a new "evaluate this point and write the response" mode of the binary, a response file format, a scratch copy of the case per worker | none in the engine; the evaluator's body runs unchanged in the child |
| what each evaluation pays | nothing | a process start, the whole case re-read and the catalogue re-resolved, the scratch copy (measured start-up: section 2) | one `fork` (copy-on-write: the loaded catalogue, dictionaries and packages are shared pages) and one pipe |
| purity of an evaluation | must be PROVED (hidden state between evaluations would make the result depend on the schedule) | by construction | by construction: every child starts from the same parent image |
| a crash or a hang inside an evaluation | kills the optimisation | a failed evaluation | a failed evaluation (signal or time-out), named |
| browser (WASM, no threads, no processes) | serial | serial | serial |
| Windows cross-build (`Makefile:57-64`) | works | works with a second spawner | serial, announced (as the browser) |

`fork` without `exec` is recommended: it is the only one that changes nothing
in the engine, it makes each evaluation a pure function of its point BY
CONSTRUCTION (which the bit-identity contract of A.4 rests on), and it turns
a segmentation fault or an endless inner loop into a failed evaluation —
which is what "expensive black box" optimisation needs and what the
in-process path can never give.  Its cost is that the Windows build and the
browser run the block serially; both ANNOUNCE it.  In-process threads remain
possible later; the list in A.1 is the bill, and nothing in this design
depends on it.

The parent is single-threaded when it forks: the only threads the engine
creates are joined before their call returns (`ParallelFor.cpp:124-126`,
`NewtonND.cpp:291-292`), and with the pool active the parent runs no
simulation between forks.

### A.3 `EvaluationPool` (new, `src/outerDriver/EvaluationPool.{H,cpp}`)

```
struct EvalRecord            // what crosses the pipe; doubles as raw bytes
{
    bool        ok = false;
    scalar      f  = 0.0;
    sVector     c;            // constraint residuals
    int         failKind = 0; // OptimizationDriver::Fail
    std::string cause;        // empty when ok
    std::string closureKey;   // the closure guard's key, when it fired
};

class EvaluationPool
{
public:
    // threads: the declared count (0 = the rule of A.6).  who: for notices.
    EvaluationPool(std::size_t threads, scalar timeoutSeconds, std::string who);

    // Evaluate body(xs[k]) for every k; the result vector is in the ORDER OF
    // xs whatever finished first.  At most `threads` children alive at once.
    std::vector<EvalRecord> run(const std::vector<sVector>& xs,
                                const std::function<EvalRecord(const sVector&)>& body);

    std::string describe() const;  // "4 processes (fork)" | "serial: this build has no processes"
};
```

* **Child**: after `fork`, set `CHOUPO_THREADS` to the per-child share (A.6),
  run `body(x)` — the present evaluator body with the ledger lines taken out
  — write the record to its pipe (doubles as their 8 bytes, strings
  length-prefixed), `_exit(0)`.  `_exit`, not `exit`: no destructors, no
  second flush of the parent's inherited stdio buffers.  The parent flushes
  `std::cout` and `std::cerr` before every fork.
* **Parent**: `poll` over the live pipes; `waitpid` each child.  A child that
  ended on a signal, exited non-zero, wrote a short record, or outlived
  `evaluationTimeout` (then `kill(SIGKILL)`) yields `ok = false` with the
  cause named ("the evaluation process ended on signal 11", "exceeded
  evaluationTimeout 600 s").  Two new members of `Fail`: `Crashed`,
  `TimedOut`.
* **Accounting stays in the parent, in list order**: `++ledger_.total`,
  `noteFailedEvaluation`, the closure guard's "said once" set
  (`OptimizationDriver.cpp:776, 837-840`).  So the printed failures are in the
  same order at any thread count.
* **Serial back-end** (`__EMSCRIPTEN__`, `_WIN32`): `body` in this process,
  one point after another, same order; `describe()` says why.
* **Files**: an evaluation that writes into the case directory would collide
  with its siblings.  The pool REFUSES by name a case with `solutionControl
  { write true; }` under an outer driver that declares it ("every evaluation
  would write the same instants"); the slice that builds the pool lists, with
  `strace -f -e trace=openat` on its witness, every file an evaluation opens
  for writing, and each is either absent, refused, or moved to the parent.
  Measured today on optim07 (M5): the evaluations write none; every file is
  the replay's or the history, both the parent's.
* **Memory** (CLAUDE.md rule 4: nothing new starts under 2 GB available):
  before each launch the parent reads `MemAvailable`; while it is under 2 GB
  plus one child's measured resident size it starts no further child and says
  so once.  This changes the wall clock only.

The pool is not MADS's: the integer enumeration (`runIntegerEnumeration`,
`OptimizationDriver.H:224`, one whole SQP per integer value), the
finite-difference gradients of `sqp` and `interiorPoint` (n or 2n simulations
per gradient, `OptimizationDriverIP.cpp:386-387`) and the sensitivity sweep
are the same shape — a list of independent points — and take the same pool
in later slices (S-A5).

### A.4 The algorithm with blocks, and the bit-identity contract

`mads` gains a BLOCK evaluator and one integer option:

```
using MADSBlockEvaluator =
    std::function<std::vector<MADSResponse>(const std::vector<sVector>&)>;

struct MADSOptions
{
    ...
    int  block = 1;                    // points handed to the evaluator together
    MADSBlockEvaluator evalBlock;      // null: the one-point evaluator, in order
    enum class Search { none, quadratic } search = Search::none;
};
```

Each iteration builds ONE ORDERED TRIAL LIST before anything is evaluated:

1. the search points (A.5), at most two;
2. the primary poll, in today's order (direction 0 +, 0 -, 1 +, ...; or the
   model's order, A.5);
3. the secondary centre's reduced poll (+ and - the first direction).

The list is consumed in BLOCKS of `block` consecutive points:

* a point already in the cache, or equal to an earlier point of the same
  block, is not sent (counted as a cache hit, in order);
* the block is cut to the evaluations the budget still allows, before it is
  sent;
* the block's results are inserted in the cache and classified IN LIST ORDER;
* after a block, if any of its points was dominating, the rest of the list is
  dropped (the iteration is a success).

This is the OPPORTUNISTIC POLL BY BLOCK.  `block 1` is today's algorithm,
point for point (the same loop conditions as `MADS.cpp:289-305`, and the
budget test of `:300`).  `block >= 2n + 4` is a COMPLETE iteration: search
and both polls evaluated together, the best point taken from the cache as
always (`MADS.cpp:170-187`).  In between, a block is the unit of opportunism.
What the student is told: a larger block spends MORE simulations per
iteration and FEWER rounds of waiting; the count and the wall clock are both
printed so the trade is seen.

**THE CONTRACT (testable).**  For a given case, seed, `search` and
`evaluationBlock`, the history file, the iteration table and the optimum are
BYTE-IDENTICAL for `threads` = 1, 2, ..., N.  It holds because:

1. the trial list and its blocks are fixed before any point is evaluated, and
   depend on `evaluationBlock`, never on `threads`;
2. results enter the cache in list order, and every later decision
   (incumbents, the barrier threshold, the outcome) reads the cache
   (`MADS.cpp:170-187, 308-328`); a tie in f keeps the earlier entry;
3. each evaluation is a function of its point only: with the pool active
   EVERY evaluation, the start point and `threads 1` included, runs in a child
   forked from a parent that has run no simulation;
4. the per-child thread cap does not change a number: the column's parallel
   Jacobian is the same matrix "bit for bit at any thread count"
   (`NewtonND.cpp:81`).

A wall-clock `evaluationTimeout` breaks (3) under load; it is OFF by default
and a run that sets it says that identity across runs is no longer promised.

Two further identities, each a gate that READS a run the suite already makes
(rule 4e (5)):

* no `parallel` keys in the dict: today's path, today's goldens, unmoved
  (optim07's `expected/` rows);
* `evaluationBlock 1; threads 1;` (forked) against no keys (in-process): the
  same history.  If they differ, an evaluation in this engine depends on the
  evaluations before it — a defect found, to be named and queued, and the
  reason the pool isolates.

`verifyMADS` (kept, `MADS.cpp:419`) gains, on its two analytic
problems: `block 4` evaluated by `parallelFor` at 1 and at 4 threads, the two
histories compared exactly; and `search quadratic` reaching the published
optimum within the same tolerance, its simulation count printed beside the
count without search.

Kept unchanged: the progressive barrier and its threshold update, the
h = +inf of a failed evaluation (now also a crash or a time-out), the cache,
the mesh and frame rules, the integer floor, the termination tests.

### A.5 The search step: quadratic models on the cache

**Choice.**  Quadratic models of f and of EACH constraint, built on cache
points near the incumbent and minimised on the mesh — the search of the
reference derivative-free code (its description is cited from memory: Conn &
Le Digabel 2013, "Use of quadratic models with mesh-adaptive direct search
for constrained black box optimization", Optim. Methods Softw. 28(1) 139-158
— NOT READ; not in `~/Choupo-Literature/INDEX.md`).  Everything below is
therefore stated as Choupo's own rule, to be held by the self-check and the
witness, not by the citation.

Why not the Gaussian process of `src/solver/BayesOpt.H` first: it is a GLOBAL
surrogate whose hyperparameters are re-fitted by a seeded pattern search at
every fit (`BayesOpt.H:86-89`) and its only entry point is the whole
optimiser (`BayesOpt.H:178-180`: `bayesOpt(...)`; no fit/predict type in the
header), so using it as a search step means first extracting a
`GaussianProcess` from `BayesOpt.cpp`.  The quadratic model is a linear
solve, has no hyperparameter, and is local — which is what a search step
inside a locally convergent method needs.  The project's own measurement
points the same way: `method bayesian` was "the wrong tool on column19 (23
against 22, half its runs fail)" (BRAIN.md, 2026-11-25 batch 1125c).  A
`search gp` is slice S-A6, built only if the witness shows the quadratic
search failing on a non-smooth response.

**The rule, per iteration, for each centre (the feasible incumbent, then the
infeasible one):**

1. *Points.*  Every cache entry with `ok` whose scaled distance to the centre
   is within `searchRadius` (default 2) frames in every coordinate; scaled
   coordinate = (x - lo) / range, as the mesh already is (`MADS.H:90-92`).
   Failed points enter no model.
2. *Enough?*  p points, q = (n+1)(n+2)/2 coefficients.  p < n + 1: no search
   for this centre, said in the log.  n + 1 <= p < q: the
   minimum-Frobenius-norm quadratic through the points (the Hessian of least
   norm that interpolates; one dense symmetric solve).  p >= q: least
   squares.  A model whose system is numerically singular (pivot below 1e-10
   of the largest) is not used, said in the log.
3. *Subproblem.*  minimise m_f(x) subject to m_cj(x) <= 0, inside the box
   intersected with the trust box (centre +/- searchRadius frames), with the
   integer variables INTEGER.  Solved by `mads` itself on the models (no
   search, block 1, seed fixed, 2000 model evaluations — microseconds): the
   one solver in the tree that takes quadratic constraints and integers
   together, and deterministic.
4. *Onto the mesh.*  The minimiser is moved to the nearest mesh point
   relative to the centre (an integer variable's mesh is whole numbers, so it
   stays integer) and projected on the box.  If it is the centre or is in the
   cache it is dropped, said in the log.
5. *Into the list.*  It goes FIRST in the iteration's trial list (A.4).

**Poll ordering.**  When a model of the primary centre exists, the primary
poll points are ordered by it: predicted feasible before predicted
infeasible, then by predicted f, ties by today's index.  With `block 1` this
is what makes opportunism pay; with a complete block it changes nothing but
ties.  Deterministic: it reads the cache.

**Announced each iteration** (new columns of the iteration table and of the
history file): the step that produced the success (`search` | `poll` |
`poll2` | `-`), the model kind and its point count (`LS 9` | `MFN 4` |
`none`), and for a search point its predicted f and h beside the simulated
ones.  The end of the run prints how many successes came from each step.

**Integer-aware** in three places: the model's subproblem keeps integers
integer (3), the mesh projection keeps them (4), and a quadratic through
fewer than three distinct levels of an integer variable is flat in its
curvature by the minimum-norm rule (2) — no curvature is invented.

### A.6 Dictionary and thread budget

```
options
{
    maxEvaluations   400;
    search           quadratic;   // none (default) | quadratic
    evaluationBlock  8;           // default 1 = today's opportunistic poll
    threads          4;           // default: see below
    evaluationTimeout 0;          // seconds; 0 (default) = none
}
```

* No new key: today's run, bit for bit (dictionary compatibility, CLAUDE.md
  section 5).  `search quadratic` becoming the default is a SEPARATE decision,
  taken on the evidence of A.7 and costing the re-record of optim07's rows.
* The pool is active when `evaluationBlock` or `threads` is declared.
* `threads` absent: `min(evaluationBlock, 4, workerThreads(0, evaluationBlock))`
  — the project's one rule (`ParallelFor.cpp:72-101`: allowed CPUs - 2,
  capped by `CHOUPO_THREADS`), with a ceiling of 4 from the laptop budget
  ("at most 4 compiles or suites at once").  `bin/runTests` already sets
  `CHOUPO_THREADS` so that cases times threads stays within the machine
  (`ParallelFor.H:50-51`).
* Each child gets `CHOUPO_THREADS = max(1, cap / threads)` so that a column's
  parallel Jacobian inside an evaluation does not multiply the thread count.
  Measured (M7): on a 10-CPU machine with a cap of 8, four children of two
  threads are the best of the combinations tried (1.67 s per solve against
  1.96 s for one solve with eight threads) and eight children of one thread
  are no better than no pool at all (1.87 s).  So for an evaluation that is a
  parallel-Jacobian column the pool is worth at most about 1.2 on this
  machine, and the header SAYS which regime the run is in: it prints the
  first evaluation's user time over its wall time (above 1.5: "the
  evaluation already uses several cores; expect little from threads").
* The run header prints: the back-end (`describe()`), threads, block, the
  per-child thread cap, and — when the back-end is serial — "the block of 8 is
  evaluated one point after another: same result, wall clock only".

### A.7 The evidence the slices must produce

Witnesses: `tutorials/steady/optimisation/optim07_mads_mixed_column` (integer
`nStages` 8..14 and reflux 1.5..6, purity on the barrier) and
`optim06_integer_stages` (the same problem by enumeration, the reference
optimum).  They carry the OPTIMUM, the SIMULATION COUNT and the BYTE
IDENTITY.  They cannot carry the wall time: an optim07 evaluation is 3.4 ms
(M1) and a fork is 0.66 ms (M4).  The wall-time witness is new and is
S-A3's to build: MADS over a flowsheet with a recycle, whose evaluation is
single-threaded (M6 is the ceiling it can approach: four at once in the
time of one).  The backlog row C587 names one more, the IPA/DIPE column with
stages, feed and draw; it enters when that case is on `main`, and M7 says
what to expect of it if its column is a full MESH: little from the pool.

| measure | how | accept |
|---|---|---|
| baseline (today) | section 2 | — |
| `search quadratic`, block 1, no pool | scratch copy of optim07 | optimum no worse than today's by more than `tolX` of each range; simulations printed beside today's; if MORE simulations, the search does not become the default |
| `evaluationBlock` 1, 4, 8 x `threads` 1, 4, 8 | scratch copies of optim07 AND of the recycle witness | per block: the three history files `cmp`-identical; simulation count tabulated; wall time tabulated on the recycle witness (on optim07 it is reported and expected flat) |
| forked `block 1 threads 1` against in-process | scratch copy | history identical (or a named finding) |
| a child killed mid-run (`kill -9` on one evaluation, by hand) | scratch copy | the run continues, the evaluation is listed failed with its cause |
| browser | `make wasm-gui`, the case opened | the header says serial; same optimum |

No number is predicted here.  The wall-time gain is bounded above by M6 for
a single-threaded evaluation and by M7 for one that already uses the cores.

---

## PART B — the analytic unit

### B.1 What it is for

A unit made of equations exposes them, so that

1. it can be OPTIMISED INSIDE ITSELF with exact derivatives (this part);
2. its response to its inlet streams is a matrix, not a cloud of
   finite-difference probes (C.1);
3. later, several of them can be stacked into one sparse system (C.2).

It is an OPTIONAL interface beside `UnitOperation` (whose `solve` stays the
contract of every unit, `src/unitOperations/UnitOperation.H:85`); a unit that
does not implement it is exactly what it is today.

### B.2 The interface (`src/unitOperations/analytic/AnalyticUnit.H`, new)

```
namespace Choupo::analytic
{
enum class VarKind { State, Outlet, Inlet, Design };

struct Variable
{
    std::string name;      // "stage[7].x[benzene]", "feed.F[toluene]", "refluxRatio"
    VarKind     kind;
    bool        integer;   // a Design variable only
    scalar      lo, hi;    // -inf / +inf when absent
    scalar      typical;   // the scale the Newton and the optimiser use
    std::string unit;      // display unit word
};

struct Row
{
    std::string name;      // "stage[7] component balance benzene"
    std::string law;       // "material" | "equilibrium" | "summation" | "energy" | "specification" | "outlet"
    scalar      scale;     // a CONSTANT of the solve (never a function of the variables)
};

struct Entry { std::size_t row, col; scalar value; };   // one Jacobian entry

enum class Derivative { analytic, finiteDifference };

class AnalyticUnit
{
public:
    virtual ~AnalyticUnit() = default;

    // Local numbering: columns [0, nState) State, then Outlet, then Inlet,
    // then Design.  Rows: nState + nOutlet of them -- square in (State, Outlet).
    virtual const std::vector<Variable>& variables() const = 0;
    virtual const std::vector<Row>&      rows() const = 0;

    // r(v), every row already divided by its scale.  false: the trial point
    // cannot be priced (the caller shortens its step; nothing is thrown).
    virtual bool residual(const sVector& v, sVector& r) const = 0;

    // d r / d v for ALL columns, as entries.  The four blocks are the column
    // ranges: state, outlet (identity on the outlet rows), inlet (the LINKING
    // block), design.
    virtual bool jacobian(const sVector& v, std::vector<Entry>& J) const = 0;

    // How each column's derivative is formed; printed, never hidden.
    virtual Derivative derivativeOf(std::size_t col) const = 0;

    // The declared structure of the State block, when it has one.
    virtual solver::BlockTri stateStructure() const { return {}; }

    // The converged point of the unit's own solve, in this numbering.
    virtual sVector solvedPoint() const = 0;

    // Which stream each Outlet / Inlet group belongs to, and its layout.
    struct Port { std::string stream; std::size_t firstCol; std::size_t n; };
    virtual std::vector<Port> inlets()  const = 0;
    virtual std::vector<Port> outlets() const = 0;
};
}
```

**Stream variables.**  A port is the flowsheet's tear vector: the n component
flows F z_i, then T, then P (`Flowsheet.cpp:4019-4028`).  One layout for the
tear Newton and for a unit's ports means a link is an identity of columns
(B.4), and it keeps the settled default at a model boundary — hold T, let H
jump, visibly (`settled-contracts.md:3639` onwards).

**Outlet variables with their own rows.**  An outlet stream is a function of
the state (the distillate is D y_1 at T_1; the bottoms L_N x_N at T_N).  The
unit declares each outlet quantity as a variable with one defining row,
`o - g(state) = 0`, law `outlet`.  The cost is n + 2 trivial rows per outlet;
what it buys is that every unit's outlets look the same from outside.

**Scales are constants.**  The full MESH divides its material rows by the
total feed (`DistillationColumn.cpp:6207-6231`).  As an analytic unit the
scale is FROZEN at the unit's solved point; otherwise the derivative with
respect to a feed flow would carry the derivative of the scale.

**Design variables that are integer** are declared (`integer = true`) with
their bounds; the residual does not accept a non-integer value for them
unless the unit offers a relaxation (B.6), which it names.

### B.3 What the full MESH must do to implement it

Depends on C566 step 2 (the residual evaluator extracted from the monolith
with no number moved) — the lambda at `DistillationColumn.cpp:6255` cannot be
handed to anyone as it stands.  On the extracted evaluator:

| block | rows touched | derivative | new work |
|---|---|---|---|
| State | all | what C566 step 3 settles (analytic thermo derivatives of C545 plus numeric remainder); until then the coloured differences of `:6567-6586`, declared `finiteDifference` | none here |
| Inlet: feed component flows | component rows `:6332-6336` (-F z_i, scaled), total rows `:6346-6349` | analytic, constants | small |
| Inlet: feed T, P and composition through the feed enthalpy | energy row `:6405` via `stageFeedEnthalpy` `:6240-6244` | differences of the ONE function `feedEnthalpy` (n + 2 enthalpy calls, no column solve), or its analytic derivative where the package gives one | small |
| Design: R | stage-1 rows `:6345, 6352`, the reflux enthalpy term `:6362-6398` | analytic (the row is linear in R at fixed state) | small |
| Design: D, B, boil-up | `:6301, 6318-6319, 6352, 6401, 6413` | analytic, linear | small |
| Outlet rows | new | analytic (products of state entries) | small |
| Design: nStages, feedStage | structure | not variables of this residual; see B.6 | — |

**First use, before any optimisation: the unit's sensitivities.**  At the
solved point, with J_s the state block already factorised by the Newton,

    d(state, outlet) / d(inlet, design) = - J_s^{-1} [ J_inlet  J_design ]

costs one back-substitution per column on the right, and no residual
evaluation.  Checked against central differences of whole column solves on
one case: the slice's evidence (S-B2).

### B.4 Numbering that stacks

Each unit numbers its variables locally from 0.  A stack assigns:

* a global column to every State and Outlet variable (offset + local);
* to every Inlet variable, the global column of the Outlet variable of the
  unit that produces that stream — a LINK IS AN IDENTITY OF COLUMNS, no row is
  added — or a constant when the stream is a feed of the group;
* to every Design variable, a global design column, or a constant.

The stacked Jacobian is the sum of the units' entries mapped through that
table; the stacked residual is the concatenation.  Nothing in a unit knows
whether it is stacked.

### B.5 What a Gibbs reactor and a flash would implement later

* **Gibbs reactor.**  `GibbsNLP` already carries the variables (species
  amounts per phase), the element rows with their Jacobian, and the gradient
  of G (`InteriorPointGibbs.cpp:72` onwards).  As an analytic unit its State
  is (amounts, element multipliers) and its rows are the stationarity
  conditions and the element balances — the KKT system at a FIXED set of
  present phases; the Inlet block is the element matrix times the inlet
  component flows (constant entries) plus, when adiabatic, the inlet enthalpy
  derivative.
* **Flash.**  State (l_i, v_i, and T or the duty); rows: n component
  balances, n equal-fugacity rows, one specification row; Inlet block: minus
  identity on the component rows and the feed-enthalpy derivative on the
  energy row.

Both at a FIXED PHASE SET.  A phase that appears or disappears changes which
rows exist; the interface does not hide that inside a smoothing or a
complementarity function (those are item C550, parked).  The unit's own
solve decides the phase set, as it does today; the analytic view is of the
solved regime, and it says which.

### B.6 The in-unit MINLP for the column: three formulations

Sources and what was read:

* (a) Viswanathan & Grossmann, "A combined penalty function and outer
  approximation method for MINLP optimization", Comput. Chem. Eng. 14 (1990)
  769-782, and "Optimal feed locations and number of trays for distillation
  columns with multiple feeds", Ind. Eng. Chem. Res. 32 (1993) 2942-2949:
  NOT READ (neither is in `~/Choupo-Literature/INDEX.md`).  READ instead, as
  a secondary source: Biegler, Grossmann & Westerberg, *Systematic Methods of
  Chemical Process Design* (1997), section 17.8, pp. 587-590
  (`Books/biegler-systematic-methods-chemical-process-design-1ed.pdf`, page
  images): the superstructure with the feed split to every candidate tray
  (Fig. 17.17), the model (17.30)-(17.36) with one binary z_i per candidate
  feed tray and `F_i - F z_i <= 0`, the statement that all other variables
  are continuous, the worked benzene-toluene example (Table 17.4: 9 trays,
  candidates 2..8, r <= 0.95, x_D >= 0.95, objective P1 - 50 r; solution
  objective 13.144, r 0.925, P1 59.396, feed on tray 4, "found in the first
  step in the relaxed NLP where the binary variables are continuous"), and
  the extension to the number of trays by returning the reflux to a variable
  tray (Fig. 17.18, binary w_i; the trays above the return point "only
  handle vapor flow and perform no separation").
* (b) Yeomans & Grossmann, "Disjunctive programming models for the optimal
  design of distillation columns and separation sequences", Ind. Eng. Chem.
  Res. 39 (2000) 1637-1648; Barttfeld, Aguirre & Grossmann, "Alternative
  representations and formulations for the economic optimization of
  multicomponent distillation columns", Comput. Chem. Eng. 27 (2003)
  363-383: NOT READ.  Described from memory: each tray is a disjunction
  (the tray exists and its equilibrium equations hold, or it does not and its
  inlets pass through), solved by logic-based outer approximation whose
  nonlinear subproblems contain only the trays that exist.
* (c) Kraemer, Kossack & Marquardt, "Efficient optimization-based design of
  distillation processes for homogeneous azeotropic mixtures", Ind. Eng.
  Chem. Res. 48 (2009) 6749-6764; Dowling & Biegler, "A framework for
  efficient large scale equation-oriented flowsheet optimization", Comput.
  Chem. Eng. 72 (2015) 3-20: NOT READ.  Described from memory: the binaries
  are replaced by continuous variables — in the second, a bypass efficiency
  per tray in [0, 1] that mixes the tray's equilibrium outlets with its
  untouched inlets — and the problem is solved as one or a few nonlinear
  programs.
* Doherty & Malone, *Conceptual Design of Distillation Systems*
  (`Books/doherty-conceptual-design-of-distillation-systems-1ed.pdf`):
  searched as text for MINLP / mixed-integer; it only MENTIONS mathematical
  programming for reactive columns (Ciric & Gu 1994) and judges that such
  methods "do not provide much insight compared to geometric or
  difference-point methods".  It gives no formulation.

Every "NOT READ" above must be read before the slice that implements it
(S-B4 lists it as an acceptance criterion); the comparison below uses only
what is stated in the read pages and what follows from Choupo's own code.

| | (a) binaries, OA or NLP branch-and-bound | (b) disjunctions, logic-based OA | (c) continuous reformulation |
|---|---|---|---|
| needs a MILP master | OA: yes.  Choupo has none (1.4) | yes | no |
| needs only NLP solves | branch-and-bound: yes, many | no | yes, one or a few |
| the NLP it solves | the whole superstructure, with trays carrying zero liquid or zero vapour (the dry trays above the reflux return, read p. 590) | a column of the EXISTING trays only | the whole superstructure, every tray's equations well posed at any efficiency (from memory) |
| what the student sees | a tree of relaxations, or master/subproblem bounds | a sequence of ordinary columns and a master's proposals | the trays' efficiencies moving from 1 towards 0 or 1, then a rounding and its gap |
| new machinery in Choupo | a tree manager (or a MILP solver), zero-flow trays in the MESH | a MILP solver, logic cuts | one new residual form (efficiency), design derivatives |

**Recommendation: (c), solved in the REDUCED SPACE.**

* The variables of the optimiser are the DESIGN variables only: one bypass
  efficiency eps_j in [0, 1] per candidate tray, one feed fraction phi_j >= 0
  per candidate feed tray (sum 1 — the relaxed z_i of the read model
  (17.36)), and the continuous ones the case declares (reflux, a rate).
* For each trial design the column solves ITSELF, with the Newton it has
  (frozen kernel, declared structure — a bypass is local to its tray, so the
  block-tridiagonal claim of `settled-contracts.md:2186` still holds and is
  still audited), from the previous iterate's profile.
* The optimiser is Choupo-IP on that small problem (tens of variables,
  dense, which is what `NLPProblem.H:84` is), with EXACT gradients from the
  sensitivities of B.3 and the damped BFGS that `OuterNLP` already carries
  (`OptimizationDriverIP.cpp:154-228`; to be moved to `src/solver/ip/` so two
  callers share it).  A column that fails to converge at a trial design is an
  evaluation that returns `false`: Algorithm A halves the step
  (`NLPProblem.H:116-118`) — no new failure path.
* Trays vanish from the ENDS: linear rows eps_j >= eps_{j+1} going away from
  the feed zone in each section remove the symmetry by which any tray could
  be the one to disappear (Choupo's own rule; the read source obtains the
  same by moving the reflux return, p. 590).
* Then ROUND AND RE-SOLVE: the efficiencies are rounded (stage count = the
  nearest whole number of sum eps_j, feed on the tray of largest phi_j), the
  ORDINARY full MESH of that structure is solved with the continuous
  variables re-optimised, and the run prints the relaxed objective, the
  rounded objective and their difference — THE GAP — with the fractional
  trays that caused it.

Why this one, for Choupo as it is:

1. It needs no solver Choupo does not have.  (a) by outer approximation and
   (b) both need a MILP master; (a) by branch-and-bound needs a tree and
   solves the superstructure with dry trays, which the frozen column kernel
   was never asked to do.
2. The full-space alternative (every stage unknown a variable of the
   interior-point problem) needs the Hessian of the Lagrangian of the MESH:
   by differences that is 2n Jacobians per iteration (`NLPProblem.H:125-128`),
   by quasi-Newton it is a dense matrix in hundreds of variables with a
   handful of true degrees of freedom.  The reduced space keeps the Hessian
   in the handful.
3. Every iterate is a CONVERGED COLUMN — profiles, balances closed, the
   second-law ledger valid — so every iteration can be drawn.  A full-space
   iterate is an infeasible point with no physical reading.
4. It is the sequential-modular idea applied inside one unit: the unit
   solves itself, the optimiser asks for its derivatives.  And its
   subproblem at integer efficiencies is exactly (b)'s nonlinear subproblem
   and exactly today's column — which is what makes the rounding step honest.

**What the student SEES** (the glass box):

* a table per iteration: objective, KKT error, barrier parameter, the inner
  Newton's iterations, sum eps (the "number of trays" as a real number), the
  largest fractional efficiency;
* a strip of N bars, one per candidate tray, its efficiency from 0 to 1,
  redrawn each iteration — the trays at the ends fading out; beside it the
  feed fractions concentrating on one tray;
* the stage profile of every iterate (it is a converged column);
* at the end: relaxed optimum, rounded optimum, the GAP in the objective's
  own unit and in percent, and the sentence that the relaxed value is a
  bound only if the relaxation found its global minimum, which nothing here
  proves;
* which derivatives were analytic and which were differenced (B.2
  `derivativeOf`), and the audit of the design block against differences of
  whole solves on the first iteration, announced as the Jacobian audits are.

**Check value** (MinMax: a published number, not a plant): the feed-tray
problem of Table 17.4 read above — benzene-toluene, ideal, 9 trays,
objective 13.144 at r = 0.925 with the feed on tray 4.  It is small, ideal
and published with its data; it is the self-check of the feed-fraction half
before any Choupo tutorial is touched.  (The table's remaining data — feed
state, pressures — are on the read page p. 590; the cost coefficients are in
the objective as printed.)

### B.7 The bilevel hazard

A unit that optimises itself inside each evaluation of an outer optimiser
gives the outer one the response F(x) = value at the inner optimum.

1. **It can jump.**  If the inner problem has two local optima, a small
   change of x can move the inner solver from one to the other: F is
   discontinuous.  MADS survives a jump (that is its ground, `MADS.H:38-43`);
   `sqp` and `interiorPoint`, which difference F, do not.
2. **It has kinks** where the inner active set changes (a bound of an
   efficiency, the purity constraint going slack).  Continuous, not
   differentiable.
3. **It carries the inner tolerance as noise**: F is known to the inner
   tolerance times its scale; the outer mesh must not be asked to resolve
   below it.
4. **It can fail.**

Rules:

* **One owner per variable.**  A design variable optimised inside the unit
  cannot also be a variable of the outer driver: refused by name at the
  start.
* **The inner problem starts from its DECLARED start at every evaluation**,
  never from the previous evaluation's optimum: otherwise F(x) depends on
  the order of the evaluations, the cache (`MADS.cpp:144-146`) is wrong and
  the contract of A.4 is void.  (Under the pool this holds by construction;
  it is stated because the serial builds have no such protection.)
* **What the unit returns when the inner problem fails**: NOT the
  un-optimised design, not the last iterate dressed as a result.  The unit's
  `solve` returns not converged with the inner status by name ("inner
  optimisation: locally infeasible" / "iteration limit" / "restoration
  failed" — the names of `InteriorPoint.H:82-91`).  For a plain run that is
  exit 1.  For an outer evaluation it is a failed evaluation through the
  path that exists (`OptimizationDriver.cpp:799-800`): h = +inf under MADS.
* **The outer method is checked**: `sqp` or `interiorPoint` over a flowsheet
  that contains a self-optimising unit prints a warning naming hazards 1-2
  and the remedy (`method mads`), every run.
* **Prefer not to nest.**  When the outer variables are only the unit's own,
  there is no outer problem: the unit's relaxation is the optimisation.  The
  nest is for a flowsheet-level variable (a recycle purge, a pressure) around
  a column that sizes itself.

---

## PART C — the later path to units solved together (nothing built)

**C.1 First, and inside sequential-modular: analytic tear Jacobians.**
Newton-on-tears builds its Jacobian by finite differences over whole loop
sweeps (`Flowsheet.cpp:3538-3541` selects it; `:4019-4030` packs the tear
vector and speaks of "the thousands of finite-difference Jacobian probes").
With B.3's sensitivities, a unit that is analytic hands d(outlets)/d(inlets)
at its solved point; the loop's Jacobian is the chain product along the
sweep, and a unit that is not analytic is differenced ALONE (n + 2 solves of
that unit, not of the loop).  No simultaneous solve, no change of what a
unit is, the same tear Newton.  This is the first consumer of Part B outside
optimisation and needs no decision of principle.

**C.2 Then: a declared group solved as one system.**  The stack of B.4: the
residuals of the group's units concatenated, the links removed by column
identity, one sparse Jacobian assembled from the units' entries, solved by
the SAME `newtonND` contract (globalisation, audits, announced bounds) with a
sparse linear solve (`src/solver/SparseLU.H` exists; `newtonND` has dense and
block-tridiagonal paths only, `NewtonND.H:181-203`).  Start: the units'
sequential solution — the group is a REFINEMENT of a converged sweep, as the
full MESH is a refinement of its constant-molal-overflow seed
(`DistillationColumn.cpp:6165-6168`).

Cost, in slices of the usual size: sparse path in `newtonND` with its audit
(2), the stack assembler and its numbering table (1), the group grammar and
its refusals (1), each further unit made analytic (1-2 each; the column
rides on C566), documentation and one witness (1).

**The decision it needs from Vítor** (his alone, because it amends the
philosophy):

1. `project-philosophy.md:43-44` rejects "the universal solve-everything
   solver" and names the equation-oriented flowsheet as deferred.  A declared
   group is NOT universal — the student names the units, the run announces
   the group, its size and its start — but it IS the first step on that road.
   Is an opt-in, declared, announced group inside the philosophy, or is it
   the deferred thing?
2. `settled-contracts.md:3639`: the hierarchy is "never a recursive
   solver-within-a-solver".  A group must therefore NOT be a sector; it is a
   property of the flat problem (a list of unit names in `solverDict`), and
   the sector tree stays authoring only.  This design assumes so; it should
   be said by him.
3. Item C550 parks "equation-oriented" among the future student topics.
   C.2 would be taken out of that park.

C.1 needs none of the three.

---

## SLICES

Each: one task, about 60 tool calls, Sonnet-buildable, in its own worktree.
Rule 4d applies to every slice that adds a capability; its four criteria are
listed once here and referenced as **4d** below:

1. Theory Guide section with a `\label` (equations as implemented, validity,
   what was read);
2. the Theory/F1 link opens it (`gui/src/case/modelDocs.ts`; the optimiser
   methods map at `modelDocs.ts:642-649`, where `mads: "ch:mads"`);
3. Tutorials Guide, `docs/tutorials-catalogue.md`, the `docs/ai` file
   (`docs/ai/optimise-and-fit.md`, `docs/ai/outer-drivers.md`,
   `docs/ai/column-design.md` as it applies), the capability index
   (`docs/ai/capabilities.md`);
4. PDFs rebuilt at integration.

Order: S-A1 -> S-A2 -> S-A3 -> S-A4 are a chain; S-A5, S-A6 after; S-B1 can
start at once; S-B2 onwards wait for C566 step 2.

| slice | task | owns | smallest evidence | 4d |
|---|---|---|---|---|
| **S-A1** block evaluation in `mads` | `MADSOptions::block`, `evalBlock`; the ordered trial list and the block loop of A.4; `verifyMADS` gains block 4 at 1 and 4 threads (via `parallelFor`), histories equal | `src/solver/MADS.{H,cpp}` | `./choupoSolve` on a scratch copy of optim07 with no new key: `optimization_history.csv` byte-identical to today's (section 2 keeps today's); the self-check line prints the block identity | Theory Guide `sec:mads-block` (new subsection of `ch:mads`, after `sec:mads-poll`, `docs/theoryGuide.tex:19834`); link unchanged; no case yet |
| **S-A2** `EvaluationPool` (fork back-end, serial back-end) | A.3 whole; `Fail::Crashed`, `Fail::TimedOut`; the `strace` inventory of files an evaluation writes, each disposed of; the `solutionControl` refusal | `src/outerDriver/EvaluationPool.{H,cpp}` (new); `OptimizationDriver.H` (the `Fail` enum only) | a 40-line driver-free test in `verifyMADS`'s style is NOT enough (no flowsheet): the evidence is S-A3's.  Here: unit evidence that `run` returns records in list order when the bodies sleep in reverse order, that a body calling `abort()` yields `Crashed`, that a body sleeping past the time-out yields `TimedOut` — run by hand from a scratch `main`, output in the hand-back | Theory Guide `sec:outer-evaluation-pool` (what a process buys, the contract); `docs/ai/outer-drivers.md` |
| **S-A3** MADS on the pool | `runMads` split into `evaluatePoint` (child side) and the accounting (parent side); the keys `evaluationBlock`, `threads`, `evaluationTimeout`; header lines; the per-child `CHOUPO_THREADS` | `OptimizationDriver.cpp` (`runMads` and option reading only); `gui/src/case/modelDocs.ts` (keys) | A.7 rows 3-5 on scratch copies of optim07: `cmp` of the history files across threads 1/4/8 for blocks 1/4/8; the wall times; forked-against-in-process identity; a killed child | `sec:mads-block` extended (the contract, the trade); Tutorials Guide and catalogue: new case `optim11_mads_parallel_recycle` (MADS over a recycle flowsheet, `evaluationBlock 8; threads 4;` — the expensive single-threaded witness of A.7; `optim09` and `optim10` are taken); `docs/ai/optimise-and-fit.md`; capability row |
| **S-A4** quadratic search | A.5 whole: point selection, MFN and least-squares models, the model subproblem by `mads`, mesh projection, poll ordering, the new table columns; `verifyMADS` with search | `src/solver/QuadraticModel.{H,cpp}` (new); `MADS.{H,cpp}`; `OptimizationDriver.cpp` (the `search` key, the table) | A.7 row 2: optim07 with `search quadratic`: optimum, simulations, successes by step, beside the baseline; HS35 and CB3 counts with and without | `sec:mads-search`; `modelDocs.ts` key `search:quadratic`; new case `optim12_mads_search`; ai file; capability row.  The Conn & Le Digabel paper READ or the section says "Choupo's own rule" |
| **S-A5** the pool for the other drivers | integer enumeration children and the finite-difference gradients of `sqp` / `interiorPoint` through `EvaluationPool`; same contract (results in list order) | `OptimizationDriver.cpp` (`runIntegerEnumeration`, `fdResponseGradients` call sites), `OptimizationDriverIP.cpp` | optim06 with `threads 1/4`: the integer table byte-identical; wall times | `sec:outer-evaluation-pool` extended; ai file |
| **S-A6** `search gp` (only if S-A4's evidence asks) | extract a `GaussianProcess` (fit, predict) from `BayesOpt.cpp`; a search point by expected improvement times probability of feasibility on the mesh | `src/solver/BayesOpt.{H,cpp}`, `MADS.cpp` | `bayesOpt`'s own goldens unmoved; a non-smooth witness where it beats `quadratic` | `sec:mads-search` extended |
| **S-B1** the interface, on a small unit | `AnalyticUnit.H`; implemented by the two-phase flash at a fixed phase set (B.5); the sensitivity `d outlet / d inlet` printed at verbosity 3 and checked against central differences of whole flash solves | `src/unitOperations/analytic/AnalyticUnit.H` (new); the flash's files | one flash case: the sensitivity matrix against differences, largest relative departure printed | Theory Guide `sec:analytic-unit` (variables, rows, blocks, the sensitivity formula); `docs/ai/extending.md`; capability row; no GUI key |
| **S-B2** the full MESH as an analytic unit (after C566 step 2) | B.3's table on the extracted evaluator: inlet and design blocks, outlet rows, frozen scales, `solvedPoint`; sensitivities checked against differences of whole column solves | the files C566 creates for the evaluator; `DistillationColumn.{H,cpp}` (the adapter only) | one tail-free full-MESH case (column06 is in the settled contract's measured list, `settled-contracts.md:2196-2198`): d(x_D, x_B, duties)/d(R, feed flow) against differences | `sec:analytic-unit-column`; ai `column-design.md` |
| **S-B3** bypass efficiency in the MESH residual | eps_j per tray in the extracted evaluator (eps = 1 everywhere must reproduce the full MESH rows exactly); feed fractions; their design derivatives | the evaluator's files | residual at eps = 1 equal to the full MESH residual entry for entry on one case; a column with one tray at eps = 0 equal (profiles, to the Newton tolerance) to the column with that tray removed | `sec:column-bypass-efficiency`; the Dowling & Biegler and Kraemer papers READ, or the section says what is Choupo's own |
| **S-B4** the column's design relaxation | the reduced-space problem of B.6 as an `NLPProblem`; damped BFGS moved to `src/solver/ip/`; ordering rows; round and re-solve; the iteration table and the efficiency strip in the log; the check value of Table 17.4 as a self-check | `src/unitOperations/distillation/ColumnDesignNLP.{H,cpp}` (new); `src/solver/ip/DampedBFGS.H` (moved) | the Table 17.4 problem: objective, r, feed tray beside the published 13.144, 0.925, tray 4; optim06's problem: stage count and reflux beside the enumeration's table, the gap printed | `sec:column-design-relaxation`; `modelDocs.ts` key; new case `optim13_column_relaxation`; Tutorials Guide, catalogue, ai `column-design.md`, capability row; an EduTool chapter is a SEPARATE item (Distillation family, C535) |
| **S-C1** analytic tear Jacobian (after S-B1) | chain product of unit sensitivities in Newton-on-tears; a non-analytic unit differenced alone; announced per unit | `Flowsheet.cpp` (the tear Newton's Jacobian builder only) | one recycle case with a flash in the loop: same tear solution, the count of loop sweeps before and after | `sec:tear-newton` extended; ai file |

C.2 has no slice: it waits for the decision.

---

## RISKS

| risk | likelihood | consequence | mitigation |
|---|---|---|---|
| An evaluation is not a pure function of its point in the SERIAL builds (browser, Windows), so their result differs from the native pool's | medium | a case's optimum differs between the app and the command line | the forked-against-in-process identity of A.4 is measured in S-A3; a difference is a named engine defect, queued, and the reason is printed in the serial header |
| `fork` in a parent that holds a live thread | low (read: every pool joins before returning) | a child deadlocks on a lock held at fork | the pool asserts it is called from a single-threaded parent where the platform can tell (`/proc/self/status` Threads: 1) and refuses otherwise by name |
| Children write a file nobody listed | medium | corrupted output in the case directory | the `strace` inventory is an acceptance criterion of S-A2, repeated on a plant-sized optimisation case, not only the column |
| Memory: 8 children of a large plant on a 15 GB laptop | medium | the machine swaps, other generals die | default ceiling 4; the `MemAvailable` gate of A.3; `CHOUPO_THREADS` honoured |
| No shipped case is an expensive black box (M1): the gain is shown on a case built for the purpose | certain | "parallel MADS" demonstrated on a toy | the recycle witness is a real flowsheet from the corpus with an outer problem a student would pose (a purge or a loop pressure against a cost); if its evaluation is still under 50 ms the slice says so and reports the ratio honestly |
| The quadratic search costs more simulations than it saves on a mixed-integer problem with 2 variables | medium (optim07 is small and already near its bound) | no gain to show | the search stays opt-in until A.7's row shows a gain; the default flips only on evidence |
| Block opportunism spends more simulations than the serial poll | certain for large blocks | a student reads "parallel is worse" in the count | both numbers printed side by side with the sentence of A.4; the case's header says which it optimises |
| The minimum-Frobenius-norm rule and the search radius are from memory of unread papers | certain | a rule mis-stated as the literature's | every such rule is labelled Choupo's own until the paper is read (S-A4's criterion) |
| Part B before C566 step 2 means patching the monolith | high if the order is ignored | a third home for the MESH rows | S-B2 onwards are gated on C566 step 2; S-B1 uses the flash |
| The column freeze (Vítor, 2026-11-30: consolidate, no new numerical methods) read against S-B3/S-B4 | open | work started that he parked | S-B3 and S-B4 are a new FORMULATION on the frozen Newton, not a new solver; still, they start only on his word (open question 6) |
| The relaxation returns a fractional design whose rounding is far from optimal | medium | a "design optimiser" that is beaten by the enumeration | the gap is printed; optim06's enumeration table is the reference in S-B4's evidence; if the gap is not small there, branch-and-bound on the fractional trays is the named next step, not built |
| A self-optimising unit under `sqp` gives wrong shadow prices silently | medium | a right-looking number with no provenance | the warning of B.7, every run |

---

## OPEN QUESTIONS for the reviewer

1. **Pool activation.**  The design forks even at `threads 1` once
   `evaluationBlock` or `threads` is declared, so that 1..N are identical by
   construction.  Is "declared keys change the mechanism, not the result" the
   right line, or should `threads 1` stay in-process and the identity be an
   empirical gate only?
2. **Search points and the poll in ONE list** (A.4).  It makes a complete
   block one round per iteration at the price of polling even when the search
   would have succeeded.  Should the search always be its own block?
3. **Ports as (F z, T, P)** follow the tear vector.  Should a port carry H
   instead of T, given the settled sentence that H is the conserved truth and
   T the readout?  That would change the tear vector too, which this design
   does not propose.
4. **Outlet variables with trivial rows** (B.2) against outlets as declared
   functions of the state with their own derivative entries.  The first
   stacks more simply and is larger.
5. **A locally infeasible inner problem** (B.7): failed evaluation (h = +inf,
   proposed) or a converged least-violation column whose violated
   specification the outer barrier can see as a finite h?  The second gives
   MADS information and blurs "converged".
6. **Does Part B's column relaxation fall under the freeze of 2026-11-30 and
   the park of C550?**  The design argues it is a formulation over the frozen
   kernel; only Vítor can say.
7. **Is C.1 (analytic tear Jacobians by the chain rule) inside
   sequential-modular beyond doubt?**  The design says yes — the units still
   solve themselves in sequence — and asks for no decision; a reviewer who
   reads the philosophy otherwise should say so.
8. **The default thread count when `threads` is absent**: the project rule
   capped at 4 (proposed) or 1 (nothing concurrent unless written)?
9. **The claim "the parent is single-threaded at fork"** was read at two
   pools (`ParallelFor.cpp:124-126`, `NewtonND.cpp:276-292`); the reviewer
   should look for a third (a detached thread, a library) that this reading
   missed.
10. **Monotone efficiencies** (B.6) remove the symmetry but also forbid a
    design with an inactive tray in the middle of a section.  No physical
    design wants one; is there a column in the corpus (side draws,
    pump-arounds) for which the ordering rows are wrong?
