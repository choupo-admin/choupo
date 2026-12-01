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
