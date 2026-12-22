# stages03_air_turbine_chain -- one gas turbine drawn as four stages

Air (100 kg/s of air, ideal-gas vapour; 3.466 kmol/s, declared as component mass flows of N2 and O2 in the 0.79 / 0.21 mole ratio) from 1200 K and 16 bar to 1 bar through four
`turbine` units of equal expansion ratio 2 and isentropic efficiency 0.85
each.  Each stage is fixed by its outlet pressure; work and outlet
temperature are results.  `whole` is the reference machine: one turbine over
the same 16 to 1 bar at eta 1, on the twin stream `feedTwin`.  Every figure
is a row of `expected`.

## What the run shows

| stage | T_out / K | work generated / MW | entropy made / (J/(mol K)) |
|---|---|---|---|
| 1 | 1038.89<!--golden: kpi stage1 T_out--> | 18.72<!--golden: kpi stage1 W_gen_kW *1e-3--> | 0.9304<!--golden: kpi stage1 dS_gen--> |
| 2 | 897.35<!--golden: kpi stage2 T_out--> | 16.19<!--golden: kpi stage2 W_gen_kW *1e-3--> | 0.9317<!--golden: kpi stage2 dS_gen--> |
| 3 | 772.32<!--golden: kpi stage3 T_out--> | 13.95<!--golden: kpi stage3 W_gen_kW *1e-3--> | 0.9335<!--golden: kpi stage3 dS_gen--> |
| 4 | 662.12<!--golden: kpi stage4 T_out--> | 11.98<!--golden: kpi stage4 W_gen_kW *1e-3--> | 0.9353<!--golden: kpi stage4 dS_gen--> |
| whole (eta 1) | 586.37<!--golden: kpi whole T_out--> | 68.91<!--golden: kpi whole W_gen_kW *1e-3--> | zero |

* Total work of the four stages: **60.85**<!--golden: kpi stage1 W_gen_kW & kpi stage2 W_gen_kW & kpi stage3 W_gen_kW & kpi stage4 W_gen_kW *1e-3--> MW.
* Every later stage generates less work for the same expansion ratio: it expands a colder gas.
* Overall isentropic efficiency (hand check, quotient of two rows): 60.85 / 68.91 = 0.8830, ABOVE the stage's 0.85: the heat each stage loses to friction is partly recovered by the next, which expands a hotter gas than the isentropic path would give.
* Sum of the stage isentropic works (each stage's work over 0.85, hand check) 71.58 MW over the whole machine's 68.91 MW = 1.0388 (the reheat factor).
* The turbine publishes no isentropic-work row; the stage's isentropic work is its work over `eta_isen` (request E2 of the design asks for the row).

## Closures

Mass 100 %, element balance 0.0000 % off, energy boundary residual 0.0000 kW.

## What to try

Change `eta` of one stage; lower the inlet temperature; compare with `turbine01_air`.
