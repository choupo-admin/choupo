# Drivers: long detail (moved out of the drivers pack)

Read from the pack `drivers.md`.

## 6. paretoSweep: the front by epsilon-constraint

From `tutorials/steady/optimisation/pareto01_purity_energy`: one constrained SQP run per point, the second objective becomes a swept bound.
```
type paretoSweep;  method sqp;
variables ( { path units[0].operation.refluxRatio; min 1.5; max 6.0; initial 3.0; } );
objective { kind kpi; path column01.V_strip; sense minimise; }
tradeoff  { kpi column01.x_D_LK; bound atLeast; range ( 0.96 0.994 ); nPoints 5; }
report    { file pareto.csv; }
```
`pareto.csv` keeps failed and infeasible points, marked. The constraint multiplier printed per point is the marginal price of purity.

## 4b. What a sweep does with failures and how it draws
every row is flushed as computed, so a killed run keeps the rows done; a recycle that cannot converge a point stops after `recycleTrialFailureBudget` (default 40) trial iterates on which a unit failed, a COUNT never a clock, and the row says `reason budget_exhausted` (so a hopeless point costs seconds, not minutes; Wegstein is bounded by `recycleMaxIter`); a sweep also DRAWS itself: one figure per response against the knob under `postProcessing/` (a cross marks each failed point), or the case's own `views` in `system/postDict` over `op sweep; table points;` (columns `knob`, each response, and `<response>_failed`); the run ends with a summary (converged/failed, contiguous failed holes, knobs nothing responded to).
