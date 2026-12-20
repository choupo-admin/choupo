# Pack: drivers (sweeps, design specs, optimisation, Pareto fronts: `system/outerDict`)

budget: 1440 words (~2304 tokens)
Companion to the brief (`docs/ai/brief.md`). A driver wraps `choupoSolve`: drop a `system/outerDict` into a steady case and the binary loops the simulator with modified inputs, one driver per case, selected by `type`. Full reference: `docs/ai/outer-drivers.md`; "I need P_out = X" is section 3. The CSV is plotted by one click in the app: tell the student to run and click the chip. A transient case (`choupoBatch`, `choupoCtrl`) is varied by editing its dicts, not by a driver of this kind. Fitting measured data is NOT a driver (`fitParameters` under `choupoProps`, pack `properties`). Optimising a process that EXISTS, with plant data: first `optimise-and-fit.md` section 1 (what to ask, calibrate before optimising, how to report).

## 1. Which driver

| Question | `type` |
|---|---|
| "How does X trend with T?" (one knob, a range) | `sweep` |
| "A map over two knobs" | `gridSweep` |
| "What area gives exactly 4500 kg/h?" (as many knobs as specs) | `designSpec` |
| "Which reflux minimises the reboiler vapour?" (a best value) | `optimization` (`method nelderMead;` (default), `sqp;`, `mads;`, `interiorPoint;` or `bayesian;`, section 5) |
| "The purity-energy trade-off curve" | `paretoSweep` |
| "One more point" | edit the dict and rerun; no driver |
| "How exposed is the NPV to the price or the discount rate?" | NO driver: `economics { sensitivity {} }` in the postDict (pack `design-cost`) |

## 2. Paths: how a driver reaches a number

Each pass re-reads the case from disk, writes the new value at a dot-and-bracket path, and runs; the case on disk is never changed.
```
units[0].operation.refluxRatio     // first unit (0-indexed); `units[0].operation.T`
streams.feed.P                     // a feed stream's field (F, T, P), applied over the 0/ value each pass
variables.nMods                    // a case $variable
reactions.myRxn.kinetics.A         // an Arrhenius prefactor
```
Values written to a path are RAW canonical SI (K, Pa, kmol/s): a `sweep` `range` carries NO unit suffix (a `designSpec` `manipulate`, `value` and `tol` do take them). RESULTS are read back by a different, dotted path: `<unitName>.<kpi>` (any KPI the unit publishes; run the case once at verbosity 3 and read them off) or `<streamName>.<field>` (`F`, `F_mass` (kg/s), `T`, `P`, `vf`, `pH` (the stream's solved pH, from its `speciation {}` block; refused by name where the stream has none; witness `flash25_ph_by_nh3_dose_sweep`), and a composition `x_<c>` | `w_<c>` | `m_<c>` | `wpct_<c>`; served to every driver, ResponseExtractor.cpp:107-125).

## 3. designSpec: N knobs, N targets (the Newton-ND)

The knob is a case-level `$variable`, declared in `flowsheetDict` and referenced by the unit. From `tutorials/steady/rotating/compressor02_designspec_pout`:
```
// system/flowsheetDict
variables { W_shaft 10.0 kW; }                              // initial guess
units ( { name compressor; type compressor; in feed; outputs ( out );
          operation { W_shaft $W_shaft; eta 0.75; } } );
```
```
// system/outerDict
type designSpec;
manipulate ( { variable W_shaft; min 1.0 kW; max 100.0 kW; } );   // `initial` is optional: absent, it starts at the case value
targets    ( { path compressor.P_out; value 8.0 bar; tol 200 Pa; } );
options    { maxIter 30; tolF 1.0; fdStep 1.0e-3; }
```
- `dim(manipulate)` MUST equal `dim(targets)`; the variable MUST exist in `variables {}` or the driver refuses.
- A target is a value (`path`, `value`, `tol`), an equality (`lhs`, `rhs`, `tol`: equal areas, equal duties; `tutorials/steady/optimisation/designSpec01_triple_equal_areas`) or `largestOf ( a b ... ); value; tol;` (the smallest knob at which every named quantity is within the bound).
- A stream can be the knob: `{ variable streams.utilitySteam.F; initial 400 kmol/h; min ..; max ..; }` (here `initial` is required).
- After convergence the simulator is replayed once at the design point, so the case ends with its full output and its `reports {}`.
- A recycle inside the loop is fine; the driver converges the recycle in every pass. A feasible box is needed: an evaluation that fails is an infinite penalty (announced).

## 4. sweep and gridSweep

From `tutorials/steady/flash/flash06_sweep_T`:
```
type sweep;
parameter { target units[0].operation.T; range ( 360.0 385.0 ); nPoints 26; }   // raw SI, nPoints >= 2
responses ( flash01.V_over_F  flash01.Q_kW  flash01.F_alpha  flash01.F_beta );
report { format csv; file sweep_flashT.csv; }
```
An approved list of points: `values ( 6.9 7.0 7.15 );` replaces `range` and `nPoints` (also per `gridSweep` axis; `outer-drivers.md`). A point that fails is written as `nan` with `status failed` and a short `reason` (one token, spaces as `_`) (the last two columns, appended; `status converged` otherwise), the sweep continues and, completed, exits 0 (the failures are data; exit 1 only when NO point converged); rows are flushed as computed; a hopeless recycle point stops by COUNT (`reason budget_exhausted`); the sweep DRAWS one figure per response under `postProcessing/` (failed points marked) and ends with a summary of failed holes and knobs nothing responded to (detail: `drivers-detail.md`). Responses are unit KPIs or stream `F F_mass T P vf` (no compositions: use a unit KPI such as `column01.x_D_LK`). A distillation trend: `tutorials/steady/optimisation/sensitivity01_column_reflux`; a feasibility map beside it: `sensitivity02_feasibility_map`. Two knobs, from `tutorials/steady/flash/flash07_gridsweep_TP`:
```
type gridSweep;
parameters ( { target units[0].operation.T; range ( 355.0 385.0 ); nPoints 7; }
             { target units[0].operation.P; range ( 50000.0 200000.0 ); nPoints 7; } );
responses ( flashDrum.V_over_F );
report { format csv; file gridsweep_TP.csv; }
```
`gridSweep` does not run the postDict chain; `sweep` does, per converged point.

## 5. optimization

From `tutorials/steady/optimisation/optim01_column_reflux`:
```
type optimization;  method nelderMead;                 // | sqp
variables ( { path units[0].operation.refluxRatio; min 3.0; max 5.0; initial 4.0; }
            { path units[0].operation.feedStage;   min 6;   max 12; } );
objective { kind kpi; path column01.V_strip; sense minimise; }    // kind: kpi | stream | cost | costTotal; sense minimise (default) | maximise
options   { maxIter 80; tolX 5e-3; tolF 1e-4; simplexInit 0.15; }
report    { file optimization_history.csv; }
```
- `cost` and `costTotal` objectives REQUIRE a `system/postDict` with sizing and costing (`tutorials/steady/optimisation/optim02_process_cost`, `optim05_reactor_npv`). A driver reports on its run header whether the postDict chain is applied.
- Nelder-Mead is unconstrained (bounds are a hard box). Constraints are `method sqp;` (smooth, shadow prices) or `method interiorPoint;` (opt-in, smooth, barrier on the bounds, same FD gradients, `options { ipTol; }`, witness `optim10_interior_point_membrane`) or `method mads;` (derivative-free, integer variables native, `options { maxEvaluations; tolX; seed; }`, witness `optim07_mads_mixed_column`) or `method bayesian;` (opt-in, for a simulation that takes minutes; `options { budget; seed; }`; inequality constraints only, no multipliers, finish with `sqp`; witness `optim08_bayesian_membrane`); `options { fdMode auto; }` on `sqp` is the opt-in noise-aware differences (step from the measured noise, shadow prices with error bars, `CONVERGED` only with a fresh gradient and its bar below the tolerance, else `STATIONARY, NOT CERTIFIED`; witness `optim09_sqp_fdmode_auto`):
```
constraints ( { kpi vessel.maxSI_gypsum_wall; atMost 0.0; } );        // atMost | atLeast | equals <rhs>; tol
```
  Witness `tutorials/steady/optimisation/optim04_membrane_recovery_scaling` (`variables ( { path streams.feed.P; min 10.0 bar; max 30.0 bar; } { path variables.nMods; ... } )`, objective maximise `vessel.water_recovery`).
- An INTEGER knob (`feedStage`, `nStages`) among the variables means `method mads;` with `integer true;` on it (full snippet: `outer-drivers.md`, `method mads;`); `sqp`, `interiorPoint` and `nelderMead` run the problem once per value of one variable declared `integer true;`, and with several of them search the combinations (`options { integerSearch auto|exhaustive|neighbourhood; enumerateUpTo 50; maxSubproblems 200; integerStarts 3; }`, witness `tutorials/steady/optimisation/optim17_integer_search_column`); an integer knob NOT declared so is floated as continuous (zero gradient). `views` in `system/postDict` are drawn once on an optimiser's final pass; a sweep draws only `op sweep` views.
- MADS search: `options { search quadratic; }`; `tutorials/steady/optimisation/optim12_mads_search`.
- A variable the objective does not depend on just floats (the header of `optim01_column_reflux` says so): an integer variable such as `feedStage` is carried as continuous and rounded by the unit; a true integer search: `tutorials/steady/optimisation/optim06_integer_stages`.
- Without a constraint a minimum often sits on a bound (R at the floor): add a purity constraint under `sqp`, or use the Pareto front.

## 6. paretoSweep: the front by epsilon-constraint

`type paretoSweep; method sqp;`: epsilon-constraint front, one SQP run per point; failed points kept, marked. Grammar, witness `pareto01_purity_energy`: `docs/ai/drivers-detail.md`.

## 7. Pitfalls

- A `sweep` range with a unit suffix (`360 K`): not accepted; write the SI number.
- A sweep over a `$variable` target, a stream target and a unit target all work; a path that does not exist is refused by name: check the index (`units[0]` is the FIRST unit of `flowsheetDict`).
- `designSpec` with more knobs than targets (or fewer): refused. One knob per spec is the rule.
- A composition response is a stream field `<stream>.x_<component>` (also `w_`, `m_`, `wpct_`); a component the stream does not publish is refused by name.
- `fitBinaryPair` is retired and refused: use `fitParameters` in `choupoProps`.

<!-- RUN: flash06, compressor02, optim01, pareto01 and flash07 are golden-checked by bin/runTests.
     SOURCES: docs/ai/outer-drivers.md sections 1-4; docs/ai/unit-ops.md lines 4635-4690; the outerDict of every case named above.
-->
