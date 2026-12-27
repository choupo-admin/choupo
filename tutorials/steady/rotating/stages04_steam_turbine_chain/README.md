# stages04_steam_turbine_chain -- a condensing steam turbine drawn as four stages

Steam (3.6 kmol/h of water, which is 1 mol/s; IAPWS-IF97) expands from 80 bar
and 773.15 K to 0.1 bar through four `turbine` units of equal expansion ratio
(800^(1/4) = 5.318) and isentropic efficiency 0.85 each.  Each stage is fixed
by its outlet pressure; work and outlet state are results.  `whole` is the
reference machine: one turbine over the same 80 to 0.1 bar at eta 1, on the
twin stream `steamTwin`.  The
figures of the run are rows of `expected`.

The steam becomes wet inside the second stage, so stages 3 and 4 are fed with
WET steam.  A turbine refuses that unless the case says how wet its steam may
be; these two declare `minInletQuality 0.90`.

## What the run shows

| stage | outlet T / K | outlet quality | work generated / kW | entropy made / (J/(mol K)) |
|---|---|---|---|---|
| 1 | 557.30<!--golden: kpi stage1 T_out--> | dry | 7.147<!--golden: kpi stage1 W_gen_kW--> | 2.3278<!--golden: kpi stage1 dS_gen--> |
| 2 | 404.68<!--golden: kpi stage2 T_out--> | 0.9947<!--golden: stream s2 vf--> | 5.259<!--golden: kpi stage2 W_gen_kW--> | 2.2933<!--golden: kpi stage2 dS_gen--> |
| 3 | 356.01<!--golden: kpi stage3 T_out--> | 0.9266<!--golden: stream s3 vf--> | 4.175<!--golden: kpi stage3 W_gen_kW--> | 2.0696<!--golden: kpi stage3 dS_gen--> |
| 4 | 318.96<!--golden: kpi stage4 T_out--> | 0.8743<!--golden: stream exhaust vf--> | 3.527<!--golden: kpi stage4 W_gen_kW--> | 1.9514<!--golden: kpi stage4 dS_gen--> |
| whole (eta 1) | 318.96<!--golden: kpi whole T_out--> | 0.8103<!--golden: stream wholeOut vf--> | 22.865<!--golden: kpi whole W_gen_kW--> | zero |

* Total work of the four stages: **20.108**<!--golden: kpi stage1 W_gen_kW & kpi stage2 W_gen_kW & kpi stage3 W_gen_kW & kpi stage4 W_gen_kW--> kW.
* Overall isentropic efficiency (hand check, quotient of two rows): 20.108 / 22.865 = 0.8794, ABOVE the stage's 0.85.  What one stage loses to friction stays in the steam as heat, and the next stage turns part of it into work.
* Sum of the stage isentropic works (each stage's work over 0.85, hand check) 23.657 kW over the whole machine's 22.865 kW = 1.0346 (the reheat factor).
* The same expansion in ONE unit at eta 0.85 (`rankine05_condensing_cycle`) gives 19.435<!--golden: @steady/power/rankine05_condensing_cycle kpi steamTurbine W_gen_kW--> kW.  An efficiency of 0.85 per stage makes a better machine than 0.85 for the whole, so a quoted efficiency must say which of the two it is.
* More work leaves wetter steam: 12.6 % liquid in the exhaust, above the 12 % default of `maxExhaustMoisture`, so stage 4 prints the erosion advisory.  Real plants reheat the steam or drain the liquid between stages.

## Hand check of the two wet stages

On the saturation line the pressure and the quality x name the state, and
h = h_f + x (h_g - h_f), s the same.  The saturated values are the engine's own
IF97 values, read from a `choupoProps` `flashSpec` at fixed pressure and vapor
fraction (J/mol and J/(mol K)); so this checks the arithmetic of the stages, not
the steam tables.

| P / bar | Tsat / K | h_f | h_g | s_f | s_g |
|---|---|---|---|---|---|
| 2.82843 | 404.6781 | 9960.78 | 49040.12 | 29.73844 | 126.30717 |
| 0.531830 | 356.0116 | 6250.54 | 47699.83 | 19.98329 | 136.40956 |
| 0.1 | 318.9575 | 3455.50 | 46548.72 | 11.69566 | 146.80231 |

Stage 3, inlet quality 0.994714:

1. h_in = 9960.78 + 0.994714 x 39079.34 = 48833.55 J/mol; s_in = 29.73844 + 0.994714 x 96.56872 = 125.79670 J/(mol K).
2. x_s = (125.79670 - 19.98329) / 116.42627 = 0.908845; h_s = 6250.54 + 0.908845 x 41449.29 = 43921.51 J/mol.
3. Work 0.85 x 4912.03 = 4175.23 J/mol = 4.17523<!--golden: kpi stage3 W_gen_kW--> kW at 1 mol/s.
4. h_out = 44658.32 J/mol, x_out = (44658.32 - 6250.54) / 41449.29 = 0.926621<!--golden: stream s3 vf-->.

Stage 4, inlet quality 0.926621: s_in = 127.86630, x_s = 0.859844,
h_s = 40508.95, work 0.85 x 4149.37 = 3526.96 J/mol =
3.52697<!--golden: kpi stage4 W_gen_kW--> kW,
x_out = 0.874287.

The four works add up to the enthalpy the steam lost between the two ends:
61239.70 - 41131.37 = 20108.33 J/mol.

## Closures

Mass 100 %, element balance 0.0000 % off, energy boundary residual 0.0000 kW,
second law held in every unit.

## Not modeled

* Supersaturation: fast-expanding steam can stay a vapor below its saturation
  temperature before droplets form.  Here liquid and vapor are in equilibrium.
* Moisture loss: droplets brake the blades, so a real wet stage has a lower
  efficiency than a dry one.  Here every stage has the declared 0.85.
* Drains and extraction between stages: all the water goes through all stages.

## What to try

Raise `minInletQuality` of stage 4 above its inlet quality and read the
refusal.  Lower the inlet temperature and watch the wet region start earlier.
Compare with `stages03_air_turbine_chain`, the same chain on a gas.
