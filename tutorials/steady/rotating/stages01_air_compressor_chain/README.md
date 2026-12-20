# stages01_air_compressor_chain -- one compressor drawn as four stages

Air (100 kg/s of air, ideal-gas vapour; 3.466 kmol/s, the feed declared as component mass flows of N2 and O2 in the 0.79 / 0.21 mole ratio) from 1 bar and 298.15 K to 16 bar through
four `compressor` units of equal pressure ratio 2 and isentropic efficiency
0.85 each.  Each stage is fixed by its outlet pressure; work and outlet
temperature are results.  `whole` is the reference machine: one compressor
over the same 1 to 16 bar at eta 1, fed by the named twin stream `feedTwin`.
Every figure is a row of the case's `expected` file.

## What the run shows

| stage | T_out / K | work / MW | isentropic work / MW | entropy made / (J/(mol K)) |
|---|---|---|---|---|
| 1 | 374.45<!--golden: kpi stage1 T_out--> | 7.745<!--golden: kpi stage1 W_shaft_kW *1e-3--> | 6.583<!--golden: kpi stage1 W_isen_kW *1e-3--> | 0.9095<!--golden: kpi stage1 dS_gen--> |
| 2 | 469.34<!--golden: kpi stage2 T_out--> | 9.720<!--golden: kpi stage2 W_shaft_kW *1e-3--> | 8.262<!--golden: kpi stage2 W_isen_kW *1e-3--> | 0.9110<!--golden: kpi stage2 dS_gen--> |
| 3 | 585.98<!--golden: kpi stage3 T_out--> | 12.16<!--golden: kpi stage3 W_shaft_kW *1e-3--> | 10.34<!--golden: kpi stage3 W_isen_kW *1e-3--> | 0.9135<!--golden: kpi stage3 dS_gen--> |
| 4 | 727.23<!--golden: kpi stage4 T_out--> | 15.15<!--golden: kpi stage4 W_shaft_kW *1e-3--> | 12.88<!--golden: kpi stage4 W_isen_kW *1e-3--> | 0.9146<!--golden: kpi stage4 dS_gen--> |
| whole (eta 1) | 646.85<!--golden: kpi whole T_out--> | 36.10<!--golden: kpi whole W_shaft_kW *1e-3--> | 36.10<!--golden: kpi whole W_isen_kW *1e-3--> | zero |

* Total work of the four stages: **44.78**<!--golden: kpi stage1 W_shaft_kW & kpi stage2 W_shaft_kW & kpi stage3 W_shaft_kW & kpi stage4 W_shaft_kW *1e-3--> MW, equal to the work of the plant boundary less that of `whole` (the boundary row `W_shaft` of the case counts both machines: 80.88 MW).
* Every later stage costs more than the one before for the same pressure ratio: it compresses a hotter gas.
* Overall isentropic efficiency of the machine (hand check, quotient of two rows): 36.10 / 44.78 = 0.8063, below the stage's 0.85: the heat each stage rejects into the gas is compressed again by the next.
* Sum of the stage isentropic works 38.06 MW over the whole machine's 36.10 MW = 1.0542 (the preheat factor; hand check).

## Closures

Mass 100 %, element balance 0.0000 % off, energy boundary residual -5.71 kW
(0.007 % of the energy exchanged).  That residual is the temperature-from-enthalpy
tolerance of the compressor outlet (about 1 J/mol per stage), not a missing term;
the per-unit rows of `energyBalance_byUnit.csv` show it on stages 1 to 3.

## What to try

Change `eta` of one stage; move one `P_out`; add `feedTwin`-style references of your own.
Next: `stages02_air_compressor_intercooled` (the same with coolers) and
`stages03_air_turbine_chain` (the expansion).
