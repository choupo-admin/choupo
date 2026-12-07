# C587 — parallel MADS with a search step, and the analytic-unit interface

Design record (architecture item, CLAUDE.md rule 4f).  Status: DESIGN, nothing
built; REVISED after the independent review of 2026-12-07 (verdict ADOPT WITH
CHANGES; section REVIEW DISPOSITION lists every finding and what changed).  Written 2026-12-07 on `main` 673e50afdc.  Every engine fact below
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

The document has three parts and then SLICES (with the brief for S-A1),
RISKS, REVIEW DISPOSITION and STILL OPEN.  Part B's column-design method
(S-B3, S-B4) is PARKED under the column freeze of 2026-11-30.

---

## 1. What exists today (read, with file:line)

### 1.1 MADS

| fact | where |
|---|---|
| `mads(eval, x0, lo, hi, opts)`: ONE evaluator of ONE point, called synchronously | `src/solver/MADS.H` (the `MADSEvaluator` type and the `mads` declaration); `src/solver/MADS.cpp:143-163` |
| search step EMPTY | `MADS.H:95`; banner `src/outerDriver/OptimizationDriver.cpp:759` |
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
of one optim07 evaluation and nothing beside an expensive one.  It is the
BARE fork: the end-to-end cost of a forked evaluation (cold lazy caches in
the child, A.2) was not measured here and is S-A3a's to measure.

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
3. A bare `fork` is cheap beside even the cheapest witness (M4 against M1);
   `exec` is not (M3).  Whether a forked EVALUATION is, end to end, is not
   yet measured (A.2).

---

## PART A — MADS for expensive black boxes

### A.1 Can two flowsheet solves run in one process at once?  NO, not today

Measured by reading the solve path.  Each item below is, alone, a reason:

1. **The evaluator swaps the process's `std::cout` and `std::cerr`**
   (`OptimizationDriver.cpp:792-793`, restored `:833-834`; the same idiom in
   the other back-ends at `:518, 1026, 1603`).  `rdbuf` is process-wide:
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
   std::map`).  A grep for function-local mutable statics under
   `src/unitOperations`, `src/streams`, `src/solver`, `src/outerDriver`,
   `src/applications/choupoSolve` returns 38 lines, most of them registries
   written only at start-up; the four above are written during a solve with
   no lock.  (The reviewer confirmed the four sites and did not recount the
   rest.)
6. **Files in the case directory**: with `solutionControl { write true; }` a
   pass writes instants under the current directory
   (`choupoSolve/main.cpp:244-254`), and the restart hook reads them back
   (`:292-299`).
7. **The driver's own ledger** (`ledger_`, `closureKeysSaid_`,
   `OptimizationDriver.H:234-247`) is mutated inside the evaluator
   (`OptimizationDriver.cpp:776, 837-840`).

`NewtonND.H:256-258` already says it in one line: the flowsheet Newton
"mutates unit state -> leave false".

### A.2 The decision: one PROCESS per evaluation, by `fork` without `exec`

| | in-process threads | `fork`/`exec` of `choupoSolve` on a scratch copy | `fork` WITHOUT `exec` (adopted) |
|---|---|---|---|
| engine change | items 1-7 of A.1: a per-pass context object, a per-thread output stream at 1464 print sites, every latch guarded; then a thread-sanitizer campaign | none in the engine; an "evaluate this point" mode of the binary, a response file format, a scratch copy per worker | two small ones in `src/solver` (the thread cap by a setter, the lowest-index exception in the parallel Jacobian, A.3); the evaluator's body runs unchanged in the child |
| what each evaluation pays | nothing | a process start, the whole case re-read, the scratch copy (M3) | one `fork` (M4: 0.66 ms bare) plus whatever the first pass of a process pays that later passes do not (see below) |
| purity of an evaluation | must be PROVED | by construction | by construction, under the conditions of A.4 |
| a crash inside an evaluation | kills the optimisation | a failed evaluation | a failed evaluation, named |
| a hang inside an evaluation | hangs the optimisation | a limit can end it | a limit can end it (`evaluationCpuLimit`, off by default: A.3) |
| browser (WASM) and the Windows cross-build (`Makefile:57-64`) | serial / works | serial / second spawner | serial, announced |

**What the fork really shares, and what it does not** (review F5).  The
child shares the parent's loaded pages: the component database object, the
read dictionaries.  It does NOT share a built package: the package is built
INSIDE each pass (`choupoSolve/main.cpp:206`), the flowsheet dictionary is
re-read from disk per evaluation (`OptimizationDriver.cpp:780`), and the
database's alias index is lazy (`src/thermo/Database.H:173-174`).  A parent
that has run no pass has warmed none of the lazy read-only caches, so each
child pays a first-pass cost that in-process evaluations 2..N do not.  M4 is
the bare `fork`; the end-to-end cost of a forked evaluation was NOT measured
in this design.  S-A3a measures a forked optim07 evaluation against the
in-process 3.4 ms (M1); if they differ materially the parent WARMS the
read-only caches before the first fork — a package build, not a solve — and
the purity argument reads "a parent that has run no SOLVE".

**Single-threaded parent at every fork.**  The engine's only threads are the
two pools, both joined before their call returns (`ParallelFor.cpp:124-126`,
`NewtonND.cpp:291-292`); a grep for `std::thread`, `std::async`, `detach`,
`pthread_` and OpenMP finds nothing else in `src` (reviewer, answer 9).  A
per-case binary linked with user code is outside that reading, so the pool
ASSERTS it: `Threads: 1` in `/proc/self/status` before a fork, refusal by
name otherwise.

### A.3 `EvaluationPool` (new, `src/outerDriver/EvaluationPool.{H,cpp}`)

```
struct EvalRecord            // what crosses the pipe; doubles as raw bytes
{
    bool        ok = false;
    scalar      f  = 0.0;
    sVector     c;                     // constraint residuals
    int         failKind = 0;          // OptimizationDriver::Fail
    std::string cause;                 // empty when ok
    std::string closureKey;            // the closure guard's key, when it fired
    bool        closureUnpublished = false;   // the run publishes no closure (said ONCE, by the parent)
};

class EvaluationPool
{
public:
    struct Options
    {
        std::size_t threads         = 1;    // children alive at once
        std::size_t childThreadCap  = 1;    // solver::setThreadCap in each child
        scalar      cpuLimitSeconds = 0.0;  // 0 = none (RLIMIT_CPU in the child)
        std::string who;                    // for notices
    };
    explicit EvaluationPool(Options);

    // body(xs[k]) for every k; the result vector is in the ORDER OF xs
    // whatever finished first.  Throws PoolResourceFailure (never returns a
    // record) when an evaluation could not be CARRIED OUT twice.
    std::vector<EvalRecord> run(const std::vector<sVector>& xs,
                                const std::function<EvalRecord(const sVector&)>& body);

    std::string describe() const;  // "4 processes (fork)" | "serial: this build has no processes"
    static void selfCheck();       // three trivial children; throws on a miss
};
```

**The child, in this order, right after `fork`:**

1. `prctl(PR_SET_PDEATHSIG, SIGKILL)` (Linux): a child never outlives its
   parent.  The children stay in the parent's process group.
2. `dup2` of `/dev/null` onto file descriptors 1 and 2.  The pipe is the
   child's ONLY channel.  This is what silences it — not the `rdbuf` swap of
   `OptimizationDriver.cpp:792-793`, which does not reach `std::clog` (the
   closure guard writes there on purpose, `OptimizationDriver.cpp:173-185`),
   nor the 8 `printf`/`fprintf`/`puts` sites under `src`, nor the
   process-level announce-once lines (`NewtonND.cpp:126-134`,
   `ParallelFor.cpp:88-96`) that fire again in every child.
3. `solver::setThreadCap(childThreadCap)` — an explicit setter read by BOTH
   `jacobianThreads` and `workerThreads`.  NOT `setenv`: the Jacobian's cap
   is a `static const` read once per process image
   (`NewtonND.cpp:102-120`), so a child forked from a parent that has
   already built a parallel Jacobian would keep the parent's count, while
   `workerThreads` re-reads the environment each call (`ParallelFor.cpp:81`).
   One rule must have one home after a fork.
4. `setrlimit(RLIMIT_CPU)` when `cpuLimitSeconds > 0`.
5. `body(x)`; the record is written to the pipe (doubles as their 8 bytes,
   strings length-prefixed); `_exit(0)`.  `_exit` also after ANY caught
   exception (`catch (...)`; the evaluator itself catches `std::exception`
   only, `OptimizationDriver.cpp:828`), with the record saying so.  `_exit`,
   not `exit`: no destructors, no second flush of inherited stdio buffers
   (no engine code outside `applications` calls `exit` or `abort`; the
   parent's open history stream, `OptimizationDriver.cpp:730-732`, is not
   flushed by `_exit` — verified by the reviewer).

**The parent:**

* flushes `std::cout`, `std::cerr`, `std::clog` before each fork;
* closes each pipe's WRITE end immediately after its `fork` (otherwise a
  later child inherits it and the parent never sees the end of a dead
  sibling);
* `poll`s the live pipes, reads each to END OF FILE before `waitpid` (a
  record larger than the pipe buffer would block the child otherwise);
  `EINTR` is retried everywhere;
* installs, while a block runs, a SIGINT/SIGTERM handler that kills the live
  children by pid and re-raises.

**"The model failed here" is not "the evaluation was not carried out"**
(review F2.1, architect's decision).  The cache keeps a failed point for
ever (`MADS.cpp:144-146, 150-161`), so only a property of the POINT may
enter it:

| how the child ended | meaning | what the pool does |
|---|---|---|
| exit 0, complete record | the evaluation, ok or failed by the model | the record |
| SIGSEGV, SIGFPE, SIGABRT, SIGBUS, SIGILL | the model crashed at this point | `Crashed`, cause names the signal |
| SIGXCPU (the declared CPU limit) | the model did not finish at this point | `TimedOut`, cause names the limit |
| SIGKILL, SIGTERM, SIGINT, SIGHUP; a short record; a non-zero exit with no record; `fork` itself failed (EAGAIN, ENOMEM) | NOT CARRIED OUT (the machine, not the model) | the live children are drained, then the point is RE-RUN ONCE, ALONE; if it fails the same way again the run ABORTS by name (`PoolResourceFailure`: which point, which signal or errno, the available memory).  It never enters the cache and is never counted as a failed evaluation |

**Limits.**  `evaluationCpuLimit` (seconds of CPU of one evaluation, off by
default) replaces the wall-clock time-out of the first draft: for a
single-threaded evaluation, CPU time does not depend on how many siblings
run, so it is far closer to a function of the point than a wall clock.  It
is still ANNOUNCED as not bit-guaranteed (a multi-threaded child's CPU time
depends on its thread cap).  With no limit declared, a child that never
ends blocks the run exactly as an endless evaluation does today; the header
says so in one line when the pool is active and no limit is set.  The first
draft's claim that the pool by itself turns a hang into a failed evaluation
was wrong: the limit does, when declared.

**Accounting stays in the parent, in list order**: `++ledger_.total`,
`noteFailedEvaluation`, the closure guard's "said once" set
(`OptimizationDriver.cpp:150-169, 776, 837-840`), and the `[closure guard]`
paragraph, printed ONCE by the parent on the first record that carries
`closureUnpublished`.

**The failure text must not depend on the thread count** (review F2.2).
In the parallel Jacobian the exception kept is the first in TIME
(`NewtonND.cpp:287`, `if (!eptr)`), while the serial path throws at the
lowest column, and the message carries the column index.  `newtonND` gets
`parallelFor`'s rule: the exception of the LOWEST column is the one
rethrown (the columns are handed out in increasing order, so every column
below a thrower has been taken and will finish or throw).  No number moves.

**Self-check** (`EvaluationPool::selfCheck`, run at the start of every run
whose pool is active, in the style of `verifyMADS`; milliseconds, reads
nothing, solves nothing): three trivial children — two whose bodies sleep
in reverse order (the records must come back in list order), one that calls
`abort()` (must be `Crashed` with SIGABRT named), and a child that reports
its own thread cap (must equal `childThreadCap` although the parent called
`jacobianThreads` first).

**Serial back-end** (`__EMSCRIPTEN__`, `_WIN32`, or the environment switch
`CHOUPO_EVALUATION_POOL=serial` for tests): `body` in this process, one
point after another, same order; `describe()` says why.

**Scope and refusals.**

* The pool is for `choupoSolve` only.  The file inventory of M5 is of
  `choupoSolve`; the time-integrated binaries write `t/` by default
  (`settled-contracts.md:72`) and one shipped optimisation runs there
  (`tutorials/ctrl/ctrl16_williams_otto_optimal`).  Outside `choupoSolve`
  the keys are REFUSED by name until that binary has its own inventory.
* `solutionControl { write true; }` together with the pool is refused by
  name ("every evaluation would write the same instants").
* The `strace` inventory of files an evaluation opens for writing is
  repeated on every witness of S-A3a/b (today on optim07: none, M5).

**Memory** (CLAUDE.md rule 4): before each launch the parent reads
`MemAvailable`; while it is under 2 GB plus one child's measured resident
size it starts no further child.  This changes the wall clock only, and the
notice goes to `stderr`.

**Lines that are not a function of the case go to `stderr`** (review F2.3),
as the existing `[threads]` notices do (`ParallelFor.cpp:92`): the back-end,
the thread counts, the memory notice, the regime line of A.6.  No
`expected/` row may read them.  `stdout` carries only what is identical at
any thread count.

### A.4 The algorithm with blocks, and the bit-identity contract

`mads` gains a BLOCK evaluator and options:

```
using MADSBlockEvaluator =
    std::function<std::vector<MADSResponse>(const std::vector<sVector>&)>;

struct MADSOptions
{
    ...
    int  block = 1;                    // poll points handed to the evaluator together
    MADSBlockEvaluator evalBlock;      // null: the one-point evaluator, in order
    enum class Search { none, speculative, quadratic } search = Search::none;
};
```

Each iteration has two steps, each with its ORDERED list fixed before
anything in it is evaluated:

1. **Search** (when `search` is not `none`): the search points (A.5), at
   most two, ALWAYS THEIR OWN BLOCK, whatever `block` is.  If one of them
   dominates, the iteration is a success and the poll is NOT run: a search
   that succeeds must save the poll, because simulations are what an
   expensive black box costs (review, answer 2).  The price is one more
   round of waiting in the iterations where the search fails.
2. **Poll**: the primary poll in today's order (direction 0 +, 0 -, 1 +,
   ...; or the model's order, A.5), then the secondary centre's reduced
   poll, as ONE list consumed in blocks of `block` consecutive points:
   * a point already in the cache, or equal to an earlier point of the same
     block, is not sent (counted as a cache hit, in order);
   * the block is cut to the evaluations the budget still allows before it
     is sent; when the budget is reached the list STOPS BEING CONSUMED —
     later points are not looked up and not counted, as today
     (`MADS.cpp:300`), so that `block 1` reproduces today's `cached` column
     and `cacheHits` too;
   * the block's results enter the cache and are classified IN LIST ORDER;
   * after a block, if any of its points was dominating, the rest of the
     list is dropped.

This is the OPPORTUNISTIC POLL BY BLOCK.  `block 1`, `search none` is
today's algorithm, point for point (`MADS.cpp:289-305`).  `block >= 2n + 2`
is a COMPLETE poll: both centres evaluated together, the best taken from the
cache as always (`MADS.cpp:170-187`).  A larger block spends MORE
simulations per iteration and FEWER rounds of waiting; the count and the
wall clock are both printed.

**THE CONTRACT (testable).**  For a given case, seed, `search` and
`evaluationBlock`, the history file, the iteration table, the failed-
evaluation lines WITH their causes, and the optimum — the whole of `stdout`
— are BYTE-IDENTICAL for `threads` = 1, 2, ..., N.  It holds because, and
only while:

1. each step's list and its blocks are fixed before any of its points is
   evaluated, and depend on `evaluationBlock`, never on `threads`;
2. results enter the cache in list order, and every later decision reads
   the cache (`MADS.cpp:170-187, 308-328`); a tie in f keeps the earlier
   entry;
3. with the pool active EVERY simulation of the run, the start point and
   `threads 1` included, runs in a child forked from a parent that has run
   no solve (the replay at the optimum is the last thing the parent does);
4. the child's thread count does not move a number (`NewtonND.cpp:81`; M7:
   one md5 at 1, 2 and 8 threads) NOR a message (the lowest-index rule of
   A.3);
5. an evaluation that was not carried out never enters the cache (A.3): it
   is re-run, or the run aborts;
6. nothing that depends on the machine is written to `stdout` (A.3).

A declared `evaluationCpuLimit` weakens (3)-(4); a run that sets it says
that identity is no longer promised.

Identities held by reading runs (rule 4e (5)):

* no pool key in the dict: today's path, today's goldens, unmoved;
* forked against in-process, on EVERY shipped case that declares the keys:
  the case's golden is recorded natively (forked); a nightly-tier check runs
  the same case with `CHOUPO_EVALUATION_POOL=serial` and compares the
  history file.  This is the ONLY protection of the browser and the Windows
  build, which always take the in-process path (review F13); it is not a
  measurement made once.  The defect it catches by name: an evaluation whose
  result depends on the evaluations before it;
* the matrix `evaluationBlock` x `threads` is run on optim07 AND on a case
  whose evaluations FAIL (optim06's range has 2 of 74 failing, M2;
  `sensitivity03_status_failed_holes` is the other candidate), because
  optim07 has no failing evaluation (M1) and cannot show (4) or (5).

`verifyMADS` (kept, `MADS.cpp:419`) gains, on its two analytic problems:
`block 4` evaluated by `parallelFor` at 1 and at 4 threads, the histories
compared exactly; each search kind reaching the published optimum within the
same tolerance, its simulation count printed beside the count without
search.  (This makes `verifyMADS` the first code to start threads in the
parent before the pool; they are joined, and the pool's assertion of A.2
would say so if they were not.)

Kept unchanged: the progressive barrier and its threshold update, the
h = +inf of an evaluation the MODEL failed, the cache, the mesh and frame
rules, the integer floor, the termination tests.

### A.5 The search step

Two searches, in the order they are built (review F12).

**`search speculative`** (first).  After an iteration whose success came
from a poll point x + d, the next iteration's search point is x + 2d (in
mesh units, projected on the box, integers stay integers), from the centre
of the success.  One evaluation, no model, integer-native, deterministic.
It is the right FIRST search for the problems C587 is about: an integer at
its mesh floor is polled at +/- 1 (`MADS.cpp:211-223`), so the cache holds
two or three levels of it and any quadratic model is flat in that
direction — a model-based search degenerates there into "go further the way
that improved", which is this rule without the model.  (The rule is the
"speculative search" of the direct-search literature, cited from memory,
not read; stated here as Choupo's own.)

**`search quadratic`** (second, for problems with at least two continuous
variables).  Quadratic models of f and of EACH constraint on cache points
near the incumbent, minimised on the mesh — the search of the reference
derivative-free code (Conn & Le Digabel 2013, Optim. Methods Softw. 28(1)
139-158: NOT READ, not in `~/Choupo-Literature/INDEX.md`).  Every rule below
is therefore Choupo's own, held by the self-check and the witness.

Per iteration, for each centre (the feasible incumbent, then the infeasible
one):

1. *Coordinates.*  u_i = (x_i - centre_i) / frame_i, PER VARIABLE, with the
   frame of this iteration (`MADS.cpp:211-223`).  Not the range-scaled
   coordinates of the mesh: late in a run a continuous frame is 1e-4 of its
   range while an integer's frame is still one stage or more, and in range
   coordinates the quadratic terms of the two kinds differ by eight orders —
   the pivot test below would switch the model off exactly when the run
   closes in.
2. *Points.*  Every cache entry with `ok` and |u_i| <= `searchRadius`
   (default 2) in every coordinate.  Failed points enter no model.
3. *Enough?*  p points, q = (n+1)(n+2)/2 coefficients.  p < n + 1: no model
   for this centre, said in the log.  n + 1 <= p < q: the minimum-Frobenius-
   norm quadratic through the points.  p >= q: least squares.  A system
   whose smallest pivot is below 1e-10 of the largest: not used, said.
4. *Subproblem.*  minimise m_f subject to m_cj <= 0 inside the box
   intersected with |u_i| <= `searchRadius`, the integer variables INTEGER.
   Solved by `mads` itself on the models (no search, block 1, seed fixed,
   2000 model evaluations per centre).  Its cost is of the order of ONE
   optim07 evaluation (3.4 ms, M1) and nothing beside an expensive one.
5. *Onto the mesh*, relative to the centre; projected on the box; dropped if
   it is the centre or in the cache, said.

**Poll ordering.**  When a model of the primary centre exists, the primary
poll points are ordered by it (predicted feasible first, then predicted f,
ties by today's index).  Deterministic: it reads the cache.

**Cost when it does not pay.**  Up to two search points per iteration: on
optim07 (32 iterations, 126 simulations, M1) up to 64 more simulations.
Both searches stay OPT-IN; neither becomes the default on optim07's
evidence (A.7).

**Announced each iteration** (new columns of the table and of the history
file): the step that produced the success (`search` | `poll` | `poll2` |
`-`), the search kind and, for `quadratic`, the model (`LS 9` | `MFN 4` |
`none`) with the predicted f and h beside the simulated ones.  The end of
the run prints the successes by step.

Why not the Gaussian process of `src/solver/BayesOpt.H` first: it is a
global surrogate re-fitted by a seeded pattern search at every fit
(`BayesOpt.H:86-89`), its only entry point is the whole optimiser
(`BayesOpt.H:178-180`), and the project's own run found `method bayesian`
"the wrong tool on column19" (BRAIN.md, batch 1125c).  `search gp` is slice
S-A6, built only on evidence.

### A.6 Dictionary and thread budget

```
options
{
    maxEvaluations      400;
    search              speculative;  // none (default) | speculative | quadratic
    evaluationBlock     8;            // default 1 = today's opportunistic poll
    threads             4;            // default: see below
    evaluationCpuLimit  0;            // CPU seconds of one evaluation; 0 (default) = none
}
```

* No new key: today's run, bit for bit.  A search becoming the default is a
  SEPARATE decision on evidence.
* The pool is active when `evaluationBlock` or `threads` is declared;
  `threads 1` forks too (reviewer, answer 1: the only way 1..N are equal by
  construction).
* `threads` absent: `min(evaluationBlock, 4, workerThreads(0, evaluationBlock))`
  when `evaluationBlock > 1`; 1 when only `evaluationBlock 1` is declared
  (reviewer, answer 8).  The project's one rule (`ParallelFor.cpp:72-101`)
  with a ceiling of 4 from the laptop budget.  A DECLARED `threads` is also
  capped by `CHOUPO_THREADS` (`ParallelFor.cpp:81-97`), which `bin/runTests`
  sets; the tutorial's header says so, so that `threads 4` is not read as a
  promise.
* Each child's cap is `max(1, cap / threads)`, handed by
  `solver::setThreadCap` (A.3).  Measured (M7): with a cap of 8, four
  children of two threads are the best combination tried (1.67 s per solve
  against 1.96 s for one solve on eight threads) and eight of one thread are
  no better than no pool (1.87 s): for an evaluation that is a parallel-
  Jacobian column the pool is worth at most about 1.2 on this machine.
* On `stderr`: the back-end, threads, block, the per-child cap, and the
  REGIME — the first evaluation's CPU time over its wall time (above 1.5:
  "the evaluation already uses several cores; expect little from threads").

### A.7 The evidence the slices must produce

What each witness can and cannot show (review F13):

| witness | shows | cannot show |
|---|---|---|
| `optim07_mads_mixed_column` (n = 2, ONE integer of seven levels, optimum on the integer's upper bound) | byte identity; "a search is no worse here" | a search HELPING an integer-heavy problem; a wall-time gain (3.4 ms per evaluation, M1) |
| `optim06_integer_stages` and `sensitivity03_status_failed_holes` | identity when evaluations FAIL (the cause text, the cache) | — |
| a recycle flowsheet under MADS (new, S-A3b) | the wall-time gain for a single-threaded evaluation (ceiling: M6) | — |
| the IPA/DIPE column of the backlog row C587 (stages, feed, draw; not on `main`) | a search on two or more structural integers with an interior optimum | until it lands, the claim for either search is "no worse on optim07", nothing more |

| measure | how | accept |
|---|---|---|
| baseline (today) | section 2 | — |
| a forked optim07 evaluation, end to end | S-A3a, timed over the run | reported against 3.4 ms; decides whether the parent warms its caches (A.2) |
| `evaluationBlock` 1, 4, 8 x `threads` 1, 4, 8 | optim07 and a failing-evaluation case | per block: `stdout` and the history `cmp`-identical across threads |
| forked against `CHOUPO_EVALUATION_POOL=serial` | every case that declares the keys | history identical, or a named engine defect |
| `stderr` of a forked optim07 run without the pool's own notices | S-A3a | byte-equal to the in-process run's (the child is silent) |
| a child killed from outside (`kill -9` by pid, by hand) | scratch copy | the point is re-run; the history is the unkilled run's |
| `search speculative`, then `quadratic`, block 1 | optim07 | optimum no worse than today's by more than `tolX` of each range; simulations beside today's 126 |
| wall time at `threads` 1/4/8 | the recycle witness | tabulated with the simulation counts; no number predicted |
| browser | `make wasm-gui`, the case opened | the header says serial; same optimum |

---

## PART B — the analytic unit (interface PROVISIONAL)

### B.1 What it is for, and its status

A unit made of equations exposes them, so that (1) an outer-driver method
can optimise its design with derivatives (B.6), (2) its response to its
inlet streams is a matrix (C.1), (3) later, several can be stacked (C.2).

It is an ADAPTER over the residual evaluator that C566 extracts — small
functions and explicit data, as C566's accepted review asks (backlog row
C566: "no plugin framework") — beside `UnitOperation`, whose `solve` stays
the contract of every unit (`src/unitOperations/UnitOperation.H:85`).

**The interface is PROVISIONAL until the COLUMN implements it** (review
F10.7).  An interface frozen on the flash — no tail, no bordered rows, no
extents — is frozen on the easiest unit.  Until S-B2 lands it is not
published in `docs/ai/extending.md` nor in the capability index; its Theory
Guide section is marked provisional.

### B.2 The interface (`src/unitOperations/analytic/AnalyticUnit.H`, new)

```
namespace Choupo::analytic
{
enum class VarKind { State, Inlet, Design };
enum class Status  { ok, cannotPrice, leftRegime };  // never thrown
enum Block : unsigned { StateBlock = 1, InletBlock = 2, DesignBlock = 4 };

struct Variable
{
    std::string name;      // "stage[7].x[benzene]", "feed.F[toluene]", "refluxRatio"
    VarKind     kind;
    bool        integer;   // a Design variable only
    scalar      lo, hi, typical;
    std::string unit;
};

struct Row
{
    std::string name;      // "stage[7] component balance benzene"
    std::string law;       // "material" | "equilibrium" | "summation" | "energy" | "specification"
    scalar      scale;     // as the unit's OWN Newton computed it (see below)
};

struct Entry { std::size_t row, col; scalar value; };
enum class Derivative { analytic, finiteDifference };

struct Port
{
    enum class Kind    { material, heat, work };
    enum class Thermal { T, H };
    std::string stream;
    Kind        kind;
    Thermal     thermal = Thermal::T;   // material ports; T is today's tear vector
    std::string declaredPhase;          // the stream's pin, empty when none
    std::size_t first, n;               // material: n components + 2; heat, work: 1
    bool        sensitivitiesAvailable; // false: refused by name (see below)
    std::string whyNot;
};

class AnalyticUnit
{
public:
    virtual ~AnalyticUnit() = default;

    // Local columns: [0, nState) State, then Inlet, then Design.
    // Rows: nState of them -- square in State.
    virtual const std::vector<Variable>& variables() const = 0;
    virtual const std::vector<Row>&      rows() const = 0;

    // WHICH solved regime this view is of (phase set, split-tray set,
    // reaction on/off): a name, printed; a stack or an optimiser compares it.
    virtual std::string regime() const = 0;

    virtual Status residual(const sVector& v, sVector& r) const = 0;

    // d r / d v for the blocks ASKED (a mask): the State block is the
    // expensive one and C.1 needs only Inlet, a design method only Design.
    virtual Status jacobian(const sVector& v, unsigned blocks,
                            std::vector<Entry>& J) const = 0;
    virtual Derivative derivativeOf(std::size_t col) const = 0;
    virtual solver::BlockTri stateStructure() const { return {}; }

    // Outlets are FUNCTIONS of (State, Design) with their derivative
    // entries, not variables with rows: the unit's Newton and its declared
    // structure stay untouched, and a stack can manufacture identity rows
    // from them mechanically; the reverse is not true.
    virtual Status outlet(const sVector& v, sVector& o) const = 0;
    virtual Status outletJacobian(const sVector& v, std::vector<Entry>& G) const = 0;

    virtual sVector solvedPoint() const = 0;
    virtual std::vector<Port> inlets()  const = 0;
    virtual std::vector<Port> outlets() const = 0;
};
}
```

* **Material ports** are the tear vector: n component flows, T, P
  (`Flowsheet.cpp:4019-4028`).  T stays the default because C.1 must not
  change the tear vector.  But (F z, T, P) cannot carry every stream: a pure
  component in two phases is fixed by its `vaporFraction` pin, not by (T, P)
  (`settled-contracts.md:104-128`), and a saturated outlet sits where the
  downstream response to T is discontinuous.  So a unit REFUSES by name
  (`sensitivitiesAvailable = false`, `whyNot`) on a port whose stream is
  single-component two-phase or carries a pin.  The `Thermal` tag is in the
  type now so that an H port is later an addition, not a redesign; changing
  the tear vector is a separate item, to be measured first on a pure-
  refrigerant loop.
* **Heat and work are ports** (`Kind::heat`, `Kind::work`, one variable):
  heat is a stream in this project, and S-B2's evidence wants
  d(duty)/d(reflux).  The column's duties are computed after the solve
  (`DistillationColumn.cpp:6174`); as outlets they are functions of the
  state like any other.
* **Scales** are "as the unit's own Newton computed them", constants of the
  view.  NOT "frozen at the solved point": the column's energy scale is
  built from the constant-molal-overflow SEED profile
  (`DistillationColumn.cpp:6218-6222`) and `balanceScale` from the total
  feed; re-deriving them at the solved point would move the rows.
* **Integer design variables** are declared with their bounds; the residual
  does not accept a non-integer value for them.

### B.3 What the full MESH must do to implement it

Depends on C566 step 2 (the evaluator extracted, no number moved): the
lambda at `DistillationColumn.cpp:6255` cannot be handed to anyone.

| block | rows touched | derivative | new work |
|---|---|---|---|
| State | all | until C566 step 3: the coloured or dense differences of `:6567-6586`, declared `finiteDifference` | none here |
| Inlet: feed component flows | component rows `:6332-6336`, total rows `:6346-6349`, AND the bottoms row, which reads the TOTAL feed through `BfF` (`:6318-6319`, row `:6401`); in a reactive column also through `sumNuAll*xiSum` | analytic, constants | small |
| Inlet: feed T, P, composition through the feed enthalpy | energy row `:6405` via `stageFeedEnthalpy` `:6240-6244` | differences of the ONE function `feedEnthalpy` (n + 2 enthalpy calls), or analytic where the package gives it | small |
| Design: R | stage-1 rows `:6345, 6352`, the reflux enthalpy term `:6362-6398` | analytic | small |
| Design: D, B, boil-up | `:6301, 6318-6319, 6352, 6401, 6413` | analytic, linear | small |
| Outlet functions (products, duties) | — | analytic (products of state entries; duties from the stage enthalpies) | small |
| Design: nStages, feedStage | structure | not variables of this residual | — |

**The sensitivities, and what they really cost** (review F7).  At the
solved point,

    d state / d (inlet, design) = - J_s^{-1} [ J_inlet  J_design ]
    d outlet / d (inlet, design) = G_s (d state / d ...) + G_design

The first draft said "J_s already factorised by the Newton, no residual
evaluation".  That is false today: `NDResult` returns the point, the
residual, counts and audit numbers (`NewtonND.H:73-95`) — no Jacobian, no
factors — and the last Jacobian a Newton built is at the iterate BEFORE the
accepted one.  The true cost is ONE MORE STATE JACOBIAN AT THE SOLVED POINT
— 6(n + 2) residual evaluations where the three-colour structure holds,
2N(n + 2) for every column with a tail, a reaction or Murphree
(`DistillationColumn.cpp:6567-6586`) — plus one dense factorisation and one
back-substitution per inlet or design column.  Returning the factors from
`newtonND` would be a change to the frozen kernel and is not proposed.

And they are NOT EXACT while the State block is differenced: they carry the
differences' error through `J_s^{-1}`, and the solved point is known to the
Newton tolerance.  Until C566 step 3 the statement is "differenced State
block, analytic linking and design blocks".  S-B2's evidence prints the
residual evaluations spent per sensitivity and the measured departure from
central differences of whole solves; any optimiser tolerance set on these
gradients is set FROM that measurement.

### B.4 Numbering that stacks

Each unit numbers its variables locally from 0.  A stack assigns a global
column to every State variable; to every Inlet variable, EITHER a constant
(a feed of the group) OR the outlet function of the producing unit — the
stack adds one identity row per linked quantity, built from the producer's
`outlet`/`outletJacobian`; to every Design variable a global design column
or a constant.  Units whose `regime()` changed since the stack was built
invalidate it.  Nothing in a unit knows whether it is stacked.

### B.5 What a Gibbs reactor and a flash would implement later

* **Gibbs reactor.**  `GibbsNLP` carries the variables, the element rows
  with their Jacobian and the gradient of G
  (`InteriorPointGibbs.cpp:72` onwards).  As an analytic unit: State =
  (amounts, element multipliers), rows = stationarity and element balances
  at a fixed set of present phases; Inlet block = the element matrix on the
  inlet component flows, plus the inlet enthalpy derivative when adiabatic.
* **Flash.**  State (l_i, v_i, and T or the duty); rows: n component
  balances, n equal-fugacity rows, one specification; Inlet block: minus
  identity on the component rows and the feed-enthalpy derivative.

Both at a FIXED REGIME, named by `regime()`; a point that leaves it returns
`Status::leftRegime`, never a smoothed answer (smoothing and complementarity
are item C550, parked).

### B.6 Column design by relaxation — PARKED (S-B3, S-B4)

**Status.**  Under the freeze of 2026-11-30 ("consolidate what is in hand;
new methods = C550") this section is a RECORD, not a plan: it puts a new
residual form in the column kernel and a new design method on it.  It
starts only on Vítor's word, after C566 step 3 (B.3), and after the papers
below are read.  Nothing in Part A or in S-B1/S-B2 depends on it.

**Sources.**

* (a) Viswanathan & Grossmann, Comput. Chem. Eng. 14 (1990) 769-782, and
  Ind. Eng. Chem. Res. 32 (1993) 2942-2949: NOT READ.  READ as a secondary
  source: Biegler, Grossmann & Westerberg, *Systematic Methods of Chemical
  Process Design* (1997), section 17.8, pp. 587-590 (page images): the
  superstructure with the feed split to every candidate tray (Fig. 17.17),
  the model (17.30)-(17.36) with one binary z_i per candidate feed tray and
  `F_i - F z_i <= 0`, the benzene-toluene example (Table 17.4: 9 trays,
  candidates 2..8, r <= 0.95, x_D >= 0.95, objective P1 - 50 r; solution
  13.144, r 0.925, P1 59.396, feed on tray 4, "found in the first step in
  the relaxed NLP"), and the extension to the tray count by a variable
  reflux return (Fig. 17.18; the trays above it "only handle vapor flow and
  perform no separation").
* (b) Yeomans & Grossmann, Ind. Eng. Chem. Res. 39 (2000) 1637-1648;
  Barttfeld, Aguirre & Grossmann, Comput. Chem. Eng. 27 (2003) 363-383: NOT
  READ; from memory: a disjunction per tray, logic-based outer
  approximation, nonlinear subproblems over the existing trays only.
* (c) Kraemer, Kossack & Marquardt, Ind. Eng. Chem. Res. 48 (2009)
  6749-6764; Dowling & Biegler, Comput. Chem. Eng. 72 (2015) 3-20: NOT READ;
  from memory: binaries replaced by continuous variables, in the second a
  per-tray bypass in [0, 1].
* Doherty & Malone (in the literature folder): searched as text; it only
  mentions mathematical programming for reactive columns and gives no
  formulation.

| | (a) binaries, OA or NLP branch-and-bound | (b) disjunctions, logic-based OA | (c) continuous reformulation |
|---|---|---|---|
| needs a MILP master (Choupo has none, 1.4) | OA: yes | yes | no |
| the NLP it solves | the superstructure, with dry trays | a column of the existing trays | the superstructure, every tray well posed (from memory) |
| new machinery | a tree or a MILP solver; dry trays in the MESH | a MILP solver, logic cuts | one new residual form; design derivatives |

**Recommendation, as revised by the review (F8, F9): (c) in the reduced
space, as an OUTER-DRIVER METHOD on a one-unit case — never an optimiser
inside `solve()`.**

*Where it lives.*  CLAUDE.md section 4: the outer driver is the layer that
repeatedly runs the simulator core.  A unit that optimised itself inside a
flowsheet pass would be a three-deep nest under any outer optimiser, and a
unit that answered for another `nStages` than the one its dictionary poses
would be a divergence in the terms of `settled-contracts.md:3016` (the
problem solved is not always the problem posed).  So: `system/outerDict`,
`type optimization`, a new `method` that requires a case of ONE unit
implementing `AnalyticUnit`; it reuses the existing `variables` /
`constraints` / `integer` grammar (an `integer` variable on `nStages` or
`feedStage` with its `min`/`max` IS the candidate range); objectives are
restricted to analytic outlets (flows, compositions, duties).  The grammar
is drafted with the `choupo-record` skill before any slice; none is fixed
here.

*The relaxation.*  The optimiser's variables are the design only: one tray
`bypass` b_j in [0, 1] per candidate tray (b = 1: the tray exists; b = 0:
its inlets pass through), one feed fraction phi_j per candidate feed tray
(sum 1), and the declared continuous ones.  The word is BYPASS, never
"efficiency": the column already has a Murphree efficiency (`murphreeMesh`,
`DistillationColumn.cpp:6579`) and the two are not the same thing.  For each
trial design the column solves itself with the Newton it has; the optimiser
is Choupo-IP on the small dense problem with the sensitivities of B.3
(differenced State block until C566 step 3 — the tolerance is set from the
measured gradient error) and the damped BFGS of `OuterNLP`
(`OptimizationDriverIP.cpp:154-228`, moved to `src/solver/ip/`).

*Rules the first draft did not state.*

* The column at a trial design starts from the profile of the last ACCEPTED
  iterate, never of a rejected line-search trial; the four callbacks of
  `NLPProblem` at one x (`NLPProblem.H:119-123`) share ONE column solve (a
  memo keyed on x).
* The condition estimate of the State Jacobian is printed per iterate; a
  singular one (a turning point of the followed branch) is NAMED, not
  returned as a generic failed step.
* Ordering rows b_j >= b_{j+1} away from the feed remove the symmetry, and
  are right only for ONE feed and TWO products.  The method REFUSES by name:
  columns with side draws or several feeds (the corpus has four, by a
  grep of `flowsheetDict`; `column04_multifeed_sidedraw` is one),
  reactive columns (reactive stages are fixed indices, `rxStages`,
  `DistillationColumn.cpp:6307`), decanter and Murphree columns.

*From the relaxation to a design: a NEIGHBOURHOOD, not a rounding.*  A tray
at b = 0.5 is not half a tray; "the nearest whole number of sum b" can miss
the purity with every continuous variable at its bound.  So the method
ENUMERATES the neighbourhood of the relaxed answer: floor and ceiling of
the stage count, feed tray -1, 0, +1 — six ORDINARY columns, each with its
continuous variables re-optimised, through the enumeration the driver
already has (`runIntegerEnumeration`, `OptimizationDriver.H:224`).  The
table of the six is printed, infeasible ones included, the best feasible
taken.

*Two starts, and "two steady states".*  Each of the six is solved from BOTH
the relaxed profile restricted to its trays and the ordinary seed
(`DistillationColumn.cpp:6165-6168`).  If the two converge to different
columns the run says "two steady states" and prints both (C566's accepted
review: do not promise uniqueness).  The difference between the relaxed
objective and the best enumerated one is reported WITH ITS SIGN and is
never attributed to a cause: it can be a change of branch, and it can be
negative.

*What the student sees.*  Per iteration: objective, KKT error, barrier
parameter, the inner Newton's iterations, sum b, the largest fractional
bypass, the condition estimate; a strip of N bars (the trays fading from
the ends) and the feed fractions concentrating; every iterate's stage
profile (it is a converged column); then the six-column table, each row
with its two starts; then relaxed against enumerated, with the sentence
that the relaxed value bounds nothing unless the relaxation found its
global minimum, which nothing here proves; and which derivatives were
analytic and which differenced.

*Anchors — what there is and what there is not* (review F13, rule 4g).
Table 17.4's 13.144 depends on the book's own equilibrium model.  It is a
CHECK only if Choupo is run on that model (ideal liquid and vapour, the
table's vapour-pressure source) with a stated tolerance; otherwise it is a
comparison.  It exercises the feed fraction only: the tray-count half has
NO published anchor in this design, and optim06's enumeration table is its
only reference.  "A column with one tray at b = 0 equals the column with
that tray removed" holds only if the pressure profile and every
stage-indexed declaration (draws, feed stage) are remapped; the evidence
must state the remapping.

### B.7 The bilevel hazard — now a refusal

With the design method in the outer driver (B.6) there is NO self-optimising
unit and no nest.  What remains of the hazard is one rule: a case that puts
ANOTHER outer driver around the column-design method is refused by name
(there is one `outerDict`), and no unit may run an optimiser of its design
inside `solve()`.

For the record, why the nest was dropped rather than fenced: the response
F(x) = value at an inner optimum can JUMP (two inner local optima), has
KINKS (inner active-set changes), carries the inner tolerance as noise, and
can fail; a failed inner problem would have to be a failed evaluation
(h = +inf), never a least-violation column reported as converged — the
right-looking number the philosophy forbids (reviewer, answer 5).  If a
flowsheet-level variable around a self-sizing column is ever wanted, it is
a new design item starting from these four hazards.

---

## PART C — the later path to units solved together (nothing built)

**C.1 Analytic tear Jacobians, inside sequential-modular.**
Newton-on-tears builds its Jacobian by finite differences over whole loop
sweeps (`Flowsheet.cpp:3538-3541`; `:4019-4030`).  With B.3's
sensitivities an analytic unit hands d(outlets)/d(inlets) at its solved
point and the loop's Jacobian is the chain product along the sweep.  Every
unit still solves itself in sequence and the tear Newton is the one that
exists: no decision of principle (reviewer, answer 7).

**Its saving, stated correctly** (review F11).  Differencing a loop of m
units costs (n + 2) sweeps = (n + 2) solves of EACH unit.  Differencing a
non-analytic unit alone costs (n + 2) solves of it PER INLET PORT on the
tear path: the same count, and MORE for a unit with two inlets.  The gain
exists only for the units that hand their matrix, so it is worth having
only when the EXPENSIVE units are analytic.  Hence: S-C1 comes after S-B2
(the column), mixers and splitters get closed-form sensitivities in the
same slice (they are linear), and its evidence is unit SOLVES BY UNIT and
wall time — not the count of loop sweeps.

**C.2 A declared group solved as one system.**  The stack of B.4, solved by
the same `newtonND` contract with a sparse linear solve
(`src/solver/SparseLU.H` exists; `newtonND` has dense and block-tridiagonal
paths only, `NewtonND.H:181-203`), started from the units' sequential
solution.  It needs the H port and the pin handling of B.2 first: (F z, T,
P) is enough for C.1, not for C.2.  Cost in slices: sparse path in
`newtonND` with its audit (2), the stack assembler (1), the group grammar
and refusals (1), each further analytic unit (1-2), documentation and a
witness (1).

**The decision it needs from Vítor** (his alone; it amends the philosophy):

1. `project-philosophy.md:43-44` rejects "the universal solve-everything
   solver".  Is an opt-in, declared, announced GROUP inside the philosophy,
   or is it the deferred thing?
2. `settled-contracts.md:3639`: the hierarchy is never a solver within a
   solver.  A group must be a property of the flat problem (unit names in
   `solverDict`), not a sector.
3. Item C550 parks "equation-oriented" among the student topics; C.2 would
   leave that park.

---

## SLICES (re-sized after the review)

Each: one task, about 60 tool calls, in its own worktree.  **4d** = rule
4d's four criteria: (1) Theory Guide section with a `\label`; (2) the
Theory/F1 link (`gui/src/case/modelDocs.ts`; optimiser methods at
`:642-649`); (3) Tutorials Guide, `docs/tutorials-catalogue.md`, the
`docs/ai` file, the capability index; (4) PDFs at integration.  A slice
that adds nothing a user can reach says so and carries only (1).

Nothing in Part B competes with C566 (rank 1) for the column's files.

| slice | model | task | owns | smallest evidence | 4d |
|---|---|---|---|---|---|
| **S-A1** `EvaluationPool` | Sonnet | A.3 whole: fork and serial back-ends, the child's five steps, the parent's pipe discipline, carried-out against failed, re-run once then abort, `selfCheck`; `solver::setThreadCap` read by `workerThreads` and `jacobianThreads`; lowest-index exception in the parallel Jacobian | `src/outerDriver/EvaluationPool.{H,cpp}` (new); `src/solver/ParallelFor.{H,cpp}`; `src/solver/NewtonND.cpp` (`jacobianThreads` and the Jacobian's exception only) | brief below | (1) `sec:outer-evaluation-pool`; (2)-(3) none: no key yet, they land with S-A3a |
| **S-A2** block evaluation in `mads` | Sonnet | `MADSOptions::block`, `evalBlock`; the two-step iteration and the block loop of A.4 (search hook empty); `verifyMADS` at block 4, 1 and 4 threads | `src/solver/MADS.{H,cpp}` | optim07 with no new key: `optimization_history.csv` md5 `8c28382b...` (M1) and `stdout` unchanged; the self-check line prints the block identity | (1) `sec:mads-block` under `ch:mads` (`docs/theoryGuide.tex:19804`) |
| **S-A3a** MADS on the pool: wiring and identity | Sonnet | `runMads` split into the child-side `evaluatePoint` and the parent-side accounting; `Fail::Crashed`, `Fail::TimedOut`; the keys `evaluationBlock`, `threads`, `evaluationCpuLimit`; the refusals of A.3; the `stderr` header; `CHOUPO_EVALUATION_POOL=serial` | `OptimizationDriver.{H,cpp}` (`runMads`, option reading, the `Fail` enum) | A.7 rows 2-6 on optim07 and on a failing-evaluation case; the forked evaluation's end-to-end time | (1) `sec:mads-block` extended (the contract); (2) keys in `modelDocs.ts`; (3) `docs/ai/optimise-and-fit.md`, `outer-drivers.md` |
| **S-A3b** the recycle witness | Sonnet | new case `optim11_mads_parallel_recycle` (a corpus flowsheet with a recycle, an outer problem a student would pose); its goldens; the nightly forked-against-serial check | the new case; the check script | wall time and simulations at `threads` 1/4/8 and blocks 1/4/8; the `strace` inventory on it | (3) Tutorials Guide, catalogue, capability row; header says `threads` is capped by `CHOUPO_THREADS` |
| **S-A4a** `search speculative` | Sonnet | A.5 first rule; the table columns | `MADS.{H,cpp}`; `OptimizationDriver.cpp` (the `search` key, the table) | optim07: optimum, simulations beside 126; HS35/CB3 counts | (1) `sec:mads-search`; (2) key; (3) ai file |
| **S-A4b** quadratic model, solver side | Sonnet | `QuadraticModel` (frame coordinates, MFN and least squares, pivot test), the model subproblem, the self-check on an analytic problem with two continuous variables | `src/solver/QuadraticModel.{H,cpp}` (new); `MADS.cpp` | `verifyMADS` with `search quadratic`: published optima reached, counts printed | (1) `sec:mads-search` extended; the Conn & Le Digabel paper READ or "Choupo's own rule" |
| **S-A4c** quadratic search, driver side | Sonnet | the key value, poll ordering, table columns, case `optim12_mads_search` (at least two continuous variables) | `OptimizationDriver.cpp`; the new case | the case with and without; optim07 "no worse" | (2) key; (3) Tutorials Guide, catalogue, ai file, capability row |
| **S-A5** the pool for the other drivers | Sonnet | integer enumeration and the finite-difference gradients of `sqp`/`interiorPoint` through the pool, with EVERY simulation of a pooled run forked, the base point and the line-search trials included — or the contract is not claimed for them | `OptimizationDriver.cpp`, `OptimizationDriverIP.cpp` | optim06 at `threads` 1/4: `stdout` identical; wall times | (1) `sec:outer-evaluation-pool` extended; (3) ai file |
| **S-A6** `search gp` | Fable design first | only if S-A4's evidence asks | `BayesOpt.{H,cpp}`, `MADS.cpp` | `bayesOpt`'s goldens unmoved; a witness where it wins | (1) |
| **S-B1** the PROVISIONAL interface on the flash | Sonnet | `AnalyticUnit.H` as B.2; the two-phase flash at a fixed regime; sensitivities printed at verbosity 3 | `src/unitOperations/analytic/AnalyticUnit.H` (new); the flash's files | one flash case: the sensitivity matrix against central differences of whole solves | (1) `sec:analytic-unit`, marked provisional; NOT in `docs/ai/extending.md` nor the capability index |
| **S-B2** the full MESH adapter (after C566 step 2) | Fable | B.3's table over C566's evaluator; the port refusals; the interface revised if the column asks | C566's evaluator files; an adapter file | a tail-free case (column06) AND one with a tail: sensitivities against differences of whole solves, the residual evaluations spent per sensitivity printed | (1) `sec:analytic-unit-column`; then the interface is published: (3) `extending.md`, capability row |
| **S-C1** analytic tear Jacobian (after S-B2) | Sonnet | chain product; closed-form mixer and splitter; a non-analytic unit differenced alone, announced | `Flowsheet.cpp` (the tear Newton's Jacobian builder) | a recycle with a full-MESH column in the loop: same tear solution; unit solves BY UNIT and wall time before and after | (1) `sec:tear-newton` extended; (3) ai file |
| **S-B3** tray bypass in the MESH residual — **PARKED** | Fable | b_j in C566's evaluator (b = 1 reproduces the rows entry for entry) | — | — | — |
| **S-B4a/b/c** column design by relaxation — **PARKED** | Fable design, then Sonnet | (a) the problem class, the BFGS move, the memo and the condition estimate; (b) the neighbourhood enumeration, the two starts, the log; (c) the anchor case on the book's model, the tutorial, 4d | — | — | — |

S-B3 and S-B4 start only when ALL hold: Vítor's word on the freeze; C566
step 3 landed; the six unread papers read (its own task); the grammar
drafted with the `choupo-record` skill; a witness with two structural
integers and an interior optimum (IPA/DIPE) on `main`.

C.2 has no slice: it waits for the decision.

### Brief for S-A1 (`EvaluationPool`), ready to send

**Goal.**  A pool that evaluates a list of points in forked children and
returns their records in list order; nothing calls it yet (S-A3a wires it).
Worktree from `main`; read `/home/vitor/.cache/choupo/c631/common-rules.md`
and section A.3 of this document (the specification).

**You own** (and touch nothing else):
`src/outerDriver/EvaluationPool.H`, `src/outerDriver/EvaluationPool.cpp`
(new; the Makefile finds sources by `find src -name '*.cpp'`, `Makefile:31`);
`src/solver/ParallelFor.H`, `src/solver/ParallelFor.cpp`;
`src/solver/NewtonND.cpp` — ONLY `jacobianThreads` (`:100-136`) and the
parallel Jacobian's exception handling (`:279-293`); `docs/theoryGuide.tex`
(one new section).

**Facts, read at 673e50afdc:**

* `workerThreads` re-reads `CHOUPO_THREADS` on every call
  (`ParallelFor.cpp:72-101`, `getenv` at `:81`); `jacobianThreads` reads it
  ONCE into a `static const Cap` (`NewtonND.cpp:102-120`) and announces once
  (`:126-134`).  Add `solver::setThreadCap(std::size_t)` /
  `solver::threadCap()` in `ParallelFor.{H,cpp}` (0 = none); both functions
  take `min(their rule, CHOUPO_THREADS, threadCap())`.  With no cap set,
  both return exactly what they return today.
* The parallel Jacobian keeps the first exception in TIME
  (`NewtonND.cpp:287`, `if (!eptr)`); the serial loop throws at the lowest
  column (`:296`).  Keep the exception of the LOWEST column index instead
  (store the index with the pointer under the same mutex).  `parallelFor`
  already does this (`ParallelFor.cpp:107, 127`).  No number may move.
* The evaluator that will run in the child silences only `std::cout` and
  `std::cerr` by `rdbuf` (`OptimizationDriver.cpp:792-793`); the closure
  guard writes to `std::clog` (`:173-185`).  Hence `dup2(/dev/null)` on fds
  1 and 2 in the child.
* Only two thread sources exist in `src` and both join
  (`ParallelFor.cpp:124-126`, `NewtonND.cpp:291-292`).
* `__EMSCRIPTEN__` and `_WIN32` (the cross-build, `Makefile:57-64`) take the
  serial back-end; so does `CHOUPO_EVALUATION_POOL=serial`.
* M4 of this document: a bare `fork` + pipe + `waitpid` from a 20 MB parent
  is 0.66 ms.

**Build** exactly A.3: `EvalRecord`, `EvaluationPool::Options`, `run`,
`describe`, `selfCheck`; the child's five steps in their order; the parent's
discipline (flush before fork; close the write end after each fork; read to
end of file before `waitpid`; retry `EINTR`; kill live children on
SIGINT/SIGTERM and re-raise; `Threads: 1` in `/proc/self/status` asserted
before a fork, refused by name otherwise); the table "how the child ended";
re-run once alone, then `PoolResourceFailure` naming the point and the
signal or errno; the `MemAvailable` gate with its notice on `stderr`.
English, Allman braces, clean under `-Wall -Wextra -Wpedantic`, headers
compile alone, no raw `new`.

**Smallest evidence** (a scratch `main` under
`/tmp/claude-1000/s/617902865262/scratchpad/c587-a1/` linked against the
worktree's objects; paste its output in the hand-back):

1. `selfCheck()` passes; then, by hand: 8 bodies sleeping 80, 70, ... 10 ms
   at `threads` 1, 4, 8 — the records in list order each time, wall times
   printed.
2. A body calling `abort()` -> `Crashed`, SIGABRT named; a body spinning
   under `cpuLimitSeconds 1` -> `TimedOut`; a body that `kill(getpid(),
   SIGKILL)`s itself on its first run only (a flag file) -> re-run, a good
   record, nothing failed; the same always -> `PoolResourceFailure`.
3. The parent calls `solver::jacobianThreads(100)` (prints it), then a pool
   with `childThreadCap 2`: the child returns `jacobianThreads(100)` and
   `workerThreads(0, 100, "x")` in its record -> both 2.
4. A body that writes to `std::cout`, `std::cerr`, `std::clog` and `printf`:
   the parent's stdout and stderr are empty.
5. `CHOUPO_EVALUATION_POOL=serial`: evidence 1 again, same records.
6. No number moved: `./choupoSolve` on scratch copies of
   `tutorials/steady/distillation/column19_mtbe_reactive_mesh` with
   `CHOUPO_THREADS` unset and `=1`: the `converged/distillate` md5 of both
   equal to each other and to the same run on `main`'s binary (M7 found one
   md5 at 1, 2 and 8 threads).  And optim07: `optimization_history.csv` md5
   `8c28382bcffed4f2c415db3680328ce6`.

No `bin/runTests`, no `check_*`; ask the coordinator.

**Rule 4d for this slice.**  (1) Theory Guide: a new section
`\label{sec:outer-evaluation-pool}` in the outer-layer part (near
`sec:outer-layer`, `docs/theoryGuide.tex:507`): why a process and not a
thread (A.1 in five lines), what the child does, "failed" against "not
carried out", the thread cap, what is and is not promised.  (2) No
`modelDocs.ts` entry: this slice adds no dictionary key; the link lands
with the keys in S-A3a.  (3) No tutorial, catalogue row, `docs/ai` text or
capability row: nothing a user can reach yet; S-A3a/b carry them.  (4) PDFs
at integration.  Say in the hand-back that (2) and (3) are deferred to
S-A3a by design.

**Hand back**: commit hash, the evidence output, files touched, anything in
A.3 that could not be built as written.

---

## RISKS

| risk | likelihood | consequence | mitigation |
|---|---|---|---|
| An evaluation depends on the evaluations before it, so the browser and Windows (in-process) differ from the native pool | medium | a case's optimum differs between the app and the command line | the nightly forked-against-serial check on EVERY case that declares the keys (A.4) |
| A child is killed by the machine and the point is cached as failed | medium on a loaded 15 GB laptop | history differs between thread counts | carried-out against failed: re-run once, then abort by name (A.3) |
| The child's thread cap does not apply | certain with `setenv` | 4 children x 8 threads, M7's worst row | `solver::setThreadCap`; the self-check reads the child's cap |
| A child writes to the terminal | certain without `dup2` (`std::clog`, 8 C stdio sites) | interleaved output; the closure paragraph 126 times | `dup2(/dev/null)`; `closureUnpublished` in the record |
| `fork` in a parent that holds a live thread | low | a child deadlocks | the `/proc/self/status` assertion |
| A forked evaluation costs much more than in-process on a cheap case (cold caches) | open, not measured | the pool is slower than no pool | measured in S-A3a; the parent warms read-only caches |
| A hung evaluation with no limit declared | as today | the run never ends | `evaluationCpuLimit`; one header line when it is off |
| Children write a file nobody listed | medium | corrupted output in the case directory | `strace` inventory on every witness; the pool refused outside `choupoSolve` |
| Memory: 8 children of a large plant | medium; a plant-sized child's resident size is NOT measured (20 MB is a column) | the machine swaps | ceiling 4; the `MemAvailable` gate; S-A3b measures the child of its witness |
| No shipped case is an expensive black box (M1) | certain | "parallel MADS" shown on a toy | the recycle witness; the ratio reported honestly |
| A search costs more simulations than it saves | medium | no gain to show | both opt-in; the claim on optim07 is "no worse" |
| Block opportunism spends more simulations than the serial poll | certain for large blocks | "parallel is worse" read in the count | both numbers printed with the sentence of A.4 |
| Rules from memory of unread papers | certain | a rule mis-stated as the literature's | every such rule is labelled Choupo's own until read |
| The interface freezes on the flash | high if published early | a redesign when the column arrives | PROVISIONAL until S-B2; not in the ai docs before |
| Part B before C566 step 2 patches the monolith | high if the order is ignored | a third home for the MESH rows | S-B2 gated on C566 step 2; S-B3/S-B4 PARKED |
| Sensitivities taken as exact | certain while the State block is differenced | an optimiser converging to noise | "differenced State block" said; tolerance from the measured error |

---

## REVIEW DISPOSITION

Independent review of 2026-12-07 (`~/.cache/choupo/c587/design-review.md`),
verdict ADOPT WITH CHANGES.  The reviewer opened about 58 file:line claims
and found 57 holding; it did not re-run M1-M7, nor recount the 1464 print
sites and the 38 statics.

| finding | disposition | where |
|---|---|---|
| F1 the child's thread cap by `setenv` does not apply (`NewtonND.cpp:102-120`) | ACCEPTED (architect's decision 1): `solver::setThreadCap` read by both functions; the self-check reads the child's cap | A.3, A.6, S-A1 |
| F2.1 a child killed from outside is cached as failed | ACCEPTED (decision 2): carried-out against failed; re-run once alone; abort by name; never cached | A.3, A.4 item 5 |
| F2.2 the failure text depends on the child's thread count | ACCEPTED (decision 2): lowest-index exception in the parallel Jacobian; the contract now INCLUDES the cause text | A.3, A.4 item 4, S-A1 |
| F2.3 non-deterministic lines in the log | ACCEPTED: to `stderr`; no golden reads them | A.3, A.6 |
| F2 the witness has no failing evaluation | ACCEPTED: the matrix also on a failing-evaluation case | A.4, A.7 |
| F3 the child is not silenced (`std::clog`, C stdio, latches) | ACCEPTED (decision 3): `dup2(/dev/null)` on fds 1 and 2; `closureUnpublished` carried back | A.3 |
| F4 hang, orphan, time-out | ACCEPTED: CPU limit replaces the wall clock; `PR_SET_PDEATHSIG`; signal handler; pipe discipline; `_exit` after any exception; the "hang becomes a failure" claim withdrawn unless a limit is declared | A.2, A.3 |
| F5 the fork's real cost; what copy-on-write shares | ACCEPTED: the table corrected; end-to-end time measured in S-A3a; the parent warms read-only caches if needed; "has run no SOLVE" | A.2, A.7 |
| F6 purity fails for the drivers of S-A5; other binaries | ACCEPTED: every simulation of a pooled run forked, or no contract; the pool refused outside `choupoSolve` | A.3, S-A5 |
| F7 sensitivities: "already factorised", "exact" | ACCEPTED (decision 4): one more Jacobian and a factorisation at the solved point; not exact until C566 step 3 | B.3, B.6 |
| F8 round-and-re-solve unsound | ACCEPTED (decision 5): neighbourhood enumeration; two starts and "two steady states"; the difference with its sign, never attributed; condition estimate; memo and last accepted iterate; refusals | B.6 |
| F9 an optimiser inside `solve()` | ACCEPTED (decision 5): an outer-driver method on a one-unit case; grammar by the `choupo-record` skill before any slice; the bilevel section reduced to a refusal | B.6, B.7 |
| F10.1 ports cannot carry every stream | ACCEPTED: `Thermal` tag, declared phase, refusal by name | B.2 |
| F10.2 no regime identity | ACCEPTED: `regime()`, three-valued `Status` | B.2, B.5 |
| F10.3 energy streams are not ports | ACCEPTED: `Port::Kind { material, heat, work }` | B.2 |
| F10.4 all four blocks always | ACCEPTED: a block mask | B.2 |
| F10.5 "scales frozen at the solved point" | ACCEPTED: "as the unit's own Newton computed them" | B.2 |
| F10.6 the Inlet block reaches the bottoms row | ACCEPTED: row added to the table | B.3 |
| F10.7 adapter over C566; do not publish early | ACCEPTED: PROVISIONAL; not in the ai docs or the capability index before S-B2 | B.1, S-B1, S-B2 |
| F11 C.1's cost claim | ACCEPTED: corrected; S-C1 after S-B2; unit solves by unit as the meter; closed-form mixer and splitter | C.1, S-C1 |
| F12 the first search | ACCEPTED: `search speculative` first; model coordinates scaled by the frame; cost stated | A.5, S-A4a-c |
| F13 what the witnesses prove | ACCEPTED: the table of A.7; Table 17.4 a comparison unless run on the book's model with a tolerance; the remapping in the bypass identity; the pool self-check in the run; forked-against-serial on every case | A.3, A.4, A.7, B.6 |
| F14 slice sizes and order | ACCEPTED: S-A3 and S-A4 split; S-B4 three; S-B2/S-B3 Fable; S-C1 after S-B2; S-B3/S-B4 PARKED | SLICES |
| F15 low: `:759`; the list stops at the budget; "bypass", not efficiency; `threads` capped under the suite | ACCEPTED, all four | 1.1, A.4, B.6, A.6 |
| answers 1, 2, 4, 5, 7, 8, 9, 10 | ADOPTED as answered: `threads 1` forks; the search is its own block; outlets as functions; a failed inner problem is a failed evaluation (and no nest); C.1 needs no decision; default threads; no third thread source (asserted at run time); ordering rows only for one feed and two products | A.2-A.6, B.2, B.6, B.7, C.1 |
| answer 3 (H or T) | ADOPTED: T now, the tag and the refusal now, H later | B.2 |
| answer 6 (the freeze) | S-B3/S-B4 PARKED until Vítor's word | B.6, SLICES |

Not changed by the review: the fork decision, block opportunism, the
measurements of section 2 (not re-run by the reviewer; conclusions drawn
from them are conditional on them).

---

## STILL OPEN

1. **Vítor**: do S-B3/S-B4 (tray bypass, column design by relaxation) leave
   the freeze of 2026-11-30?  Until he says so they are parked.
2. **Vítor**: is a declared simultaneous group (C.2) inside the philosophy?
3. Not measured: the end-to-end cost of a forked evaluation (S-A3a); the
   resident size of a plant-sized child (S-A3b); whether in-process
   evaluations are history-independent today (the nightly check is the
   measurement).
4. Not read: Conn & Le Digabel 2013; Viswanathan & Grossmann 1990, 1993;
   Yeomans & Grossmann 2000; Barttfeld et al. 2003; Kraemer et al. 2009;
   Dowling & Biegler 2015.
5. The F2.2 counter-example was constructed from the code, not reproduced
   in a run; S-A1's change removes it either way.
