# Separations: long detail (moved out of the separations pack)

Read from the pack `separations.md`.

## 8. Example: benzene/toluene, shortcut then rigorous

Feed 100 kmol/h, 50/50, saturated liquid at 1 atm (bubble point 365.27 K, so 365 K liquid). Spec: 99 % of benzene to the top, 99 % of toluene to the bottom. Hand estimate: α ≈ 2.5, `N_min ≈ ln(99·99)/ln 2.5 ≈ 10`, N ≈ 20–22, `R_min ≈ 1.3`, D = 50 kmol/h, `Q_cond ≈ 2.7·50·30.5 MJ/kmol/3600 ≈ 1150 kW`.

Both cases share (case folders `btA` = shortcut, `btB` = rigorous):

`system/controlDict`
```
application   choupoSolve;
description   "Benzene/toluene column, designed shortcut-then-rigorous";
verbosity     3;
```
`constant/thermoPhysPropDict`
```
recordType    thermophysicalPropertySystem;
schemaVersion 1;
components    ( benzene  toluene );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel ideal; standardState pureLiquid; }
    vapour { fugacityModel idealGas; }
}
```
`0/feed`
```
componentMolarFlows
{
    benzene  50 kmol/h;
    toluene  50 kmol/h;
}
T      365 K;
P      1.01325 bar;
phase  liquid;
```
`btA/system/flowsheetDict` (shortcut)
```
units
(
    {
        name     FUG;
        type     shortcutColumn;
        in       feed;
        outputs  ( distillate  bottoms );
        operation
        {
            lightKey      benzene;
            heavyKey      toluene;
            recoveryLK    0.99;
            recoveryHK    0.01;
            refluxFactor  1.3;
        }
    }
);
```
Result: `N_min` 10.07 · `R_min` 1.294 · `R` 1.682 · `N_theoretical` 21.59 · `feed_stage` 10.79 · α 2.49 · D = B = 50 kmol/h.

`btB/system/flowsheetDict` (rigorous, from the FUG numbers: N 22, feed 11, R 1.7, D 50)
```
units
(
    {
        name     column;
        type     distillationColumn;
        in       feed;
        outputs  ( distillate  bottoms );
        operation
        {
            nStages         22;
            feedStage       11;
            refluxRatio     1.7;
            distillateRate  50 kmol/h;
            P               1.01325 bar;
            condenser       { type total; }
        }
        maxOuterIter  600;
    }
);
```
Result (WangHenke, 333 passes, converged): benzene in distillate 0.99392, toluene in bottoms 0.99392 (FUG's 0.99 met with margin), `T_top` 353.57 K, `T_bottom` 383.49 K, `Q_condenser_kW` −1173.2, `Q_reboiler_kW` 1191.6, mass balance closes 100.000 %, element balance 0.0000 %. Adding `model simultaneous;` after `type` gives the same answer in 6 iterations; `model fullMESH;` gives 0.99117 purity and Q_cond −1173.9 kW (energy balance per stage).

## 9. Acetone recovered from air (absorber, then column): what the run taught

Case shape that ran (12 repairs): mixer M1 (`inputs ( recycleWater makeup ); outputs ( leanWater );`) -> absorber A1 (`thermo henryAbs`, gas then solvent) -> `phaseChanger` H1 (`outletState saturatedLiquid`, the rich water preheated to its bubble point) -> column COL (`model simultaneous`, 32 stages, feedStage 14, R 10, `distillateRate`) -> `phaseChanger` C2 (`outletT 30 degC`) -> splitter 0.99/0.01 -> recycle (tear, Wegstein; gas inert carriers seeded 1e-12). Water leaves only by purge and distillate, so a make-up is needed. NRTL/UNIQUAC/Wilson hold no acetone-water pair: UNIFAC, labelled an estimate.

Honest results to expect and report: recovery and purity may miss the student's 98 %/99 %; `distillateRate` must match the acetone the absorber captures, and the loop moves it. The init0 seeds may print N2/O2 in the rich water (not unit-aware); harmless.

### Thermodynamics across the absorber and the column
UNIFAC refuses N2/O2: no groups. Route, verified: the absorber takes a `variants { henryAbs { equilibrium { formulation diluteSolution; ... } } }` package selected by `thermo henryAbs;` on that unit (N2/O2 ride the gas); the column on the rich liquid (no N2/O2 in it) uses the global `gammaPhi` UNIFAC/NRTL package, and N2/O2 stay in `components` under `approximations { componentOutsideActivityModel { components ( N2 O2 ); reason "..."; } }` (an inert diluent, gamma = 1). A `diluteSolution` world prices every other component ideally and no mixed-solvent Henry route exists, so a column of strong non-ideality cannot share it. Two worlds across a stream make a model boundary: the energy balance carries a residual (here -62 kW, 0.29 %) that is ANNOUNCED, not closed. State it in `DESIGN.md` §7 with its size; never hide or tune it away. ONE package for the whole flowsheet (so no step) is possible only when every unit sits in the same world (e.g. NH3 absorber + stripper in one `diluteSolution`). Do not seed N2/O2 in liquid streams (refused above 1e-12); on a tear give them 1e-12 and use Wegstein. Details: `docs/ai/separations-detail.md` §9.

### Tray hydraulics: the downcomer verdict is a CHOICE to make
The design pass prints per tray `h_b` (downcomer backup) against `h_b,max` (= 0.5 (traySpacing + weirHeight)) and marks `<- downcomer FLOODS`; KPI `downcomerFloodStages`. At defaults (`traySpacing 0.6 m`, `downcomerAreaFraction 0.12`) this column flooded on 18 trays (h_b 357 > 325 mm, dP 1.4 kPa/tray). Declared remedies, each the student's choice with its price (diameter, dP, steel): raise `traySpacing` (0.75 m: 0 flooding stages, diameter 1.50 -> 1.35 m, verified), raise `downcomerAreaFraction`, lower `weirHeight`. Change one, re-run, show the table.

### FUG does not apply (azeotropic and decanter columns, stage 1)
FUG does not apply (an azeotrope is alpha = 1). For a HOMOGENEOUS binary or ternary the props operation `minimumReflux` (boundary value method, constant molar overflow, the case's own K-values) gives feasibility, `r_min`, and the stage count and feed stage at a declared `refluxFactor` before any column runs (`docs/ai/azeotropic-column.md` §3; `tutorials/props/compare/minReflux03_benzene_toluene_xylene`); a column with a decanter has no such method yet (backlog). Never invent stages, reflux or draw: in stage 1 follow `docs/ai/azeotropic-column.md`: feasibility on the `ternary` map (`system/postDict`); lever rule, decanter tie line and water balance for the rates (the draw is FREE, the boil-up sensitive to it); stages, feed stage, reflux, draw as choices labelled `initial choice for the balances; decided in stage 3`; there, a declared `gridSweep` per stage count, `nan` points shown.

### Recycle example result (pack recycles, propane/butane with N2 purge)
Result as run: exit 0, `Recycle converged in 3 Newton iteration(s)
(|r|2 = 4.7e-14)`; liquid 98.59 kmol/h (N2 1.16 %), purge 1.41 kmol/h
(N2 60.3 %), recycle 12.71 kmol/h; global mass closure 100.000 %, energy
residual 0.0000 kW.  N2 check: 0.0116 x 98.59 + 0.6031 x 1.412 = 1.99 = 2.
Delete `solverDict` and the run refuses with `MISSING TEAR: stream 'recycle'
closes the material cycle  M1 -> F1 -> S1 --recycle--> M1`.

### Which stages carry two liquids: `liquidPhases two;` and the outer phase policy
`liquidPhases two;` in a `simultaneous` or `fullMESH` column makes the stage set an outer decision: every stage liquid is tested (tangent-plane distance on its overall `x`), unstable ones (and marginal ones whose polished pair differs by more than 1e-3) enter a set that is FROZEN for each Newton solve; a column with no unstable stage is the one-liquid column, number for number. A stage leaves only by the pinned exit (a stalled Newton, `min(beta, 1-beta) < 1e-4`, overall test not unstable). Budget: 8 set changes for seed and fullMESH together; a repeated (set, start) fails by name. The seed hands its accepted state (or its last converged round, or its one-liquid iterate) to the fullMESH. The log line `[phase policy] ... ACCEPTED` says "one stable solution found from this start; no uniqueness is claimed". The rounds and counts lines appear only when some round carried a non-empty set; the counts (pinned exits, pinned failures, exhausted budgets) are what a later complementarity formulation reads. Witnesses: `column29b_two_liquid_stages`, and `column31_heteroazeo_muller_marquardt` (SS2 accepted with an empty set; the measured high-purity state is not reached from the declared start tried). Theory Guide `sec:column-phase-policy`.
