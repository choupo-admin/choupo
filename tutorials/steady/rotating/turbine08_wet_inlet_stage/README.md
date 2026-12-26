# turbine08_wet_inlet_stage -- a turbine stage fed with wet steam

The last stages of a condensing steam turbine are fed with steam that is
already wet: a mixture of saturated vapor and a little saturated liquid.  This
case is one such stage.  Water (3.6 kmol/h, which is 1 mol/s; IAPWS-IF97)
enters at 5 bar with a vapor fraction (quality) of 0.95 and leaves at 1 bar;
the isentropic efficiency is 0.85.

A `turbine` accepts a vapor and nothing else unless the case says how wet its
steam may be:

    operation { P_out 1 bar;  eta 0.85;  minInletQuality 0.90; }

`minInletQuality` is the smallest vapor fraction this stage admits.  It is a
statement about the machine, so the engine offers no value of its own: without
the key a wet inlet is refused by name.

## What the run gives

| quantity | value |
|---|---|
| work generated | **3.9941**<!--golden: kpi stage W_gen_kW--> kW |
| exhaust quality | **0.8875**<!--golden: stream exhaust vf--> |
| exhaust temperature, the saturation temperature at 1 bar | 372.756<!--golden: kpi stage T_out--> K |
| entropy made | 1.8909<!--golden: kpi stage dS_gen--> J/(mol K) |

* The steam leaves wetter than it came: as it gives up work, part of the vapor
  condenses.
* The isentropic outlet and the real outlet have the SAME temperature
  (372.756<!--golden: kpi stage T_out_isen--> K).  On the saturation line of a
  pure fluid, temperature follows pressure; what the lost work changes is the
  quality, not the temperature.
* The exhaust carries 11.2 % liquid, below the 12 % default of
  `maxExhaustMoisture`, so no erosion advisory is printed.

## Hand check

On the saturation line the pressure and the quality x name the state, and every
property is a weighted mean (the lever rule), h = h_f + x (h_g - h_f).  The four
saturated values at each pressure are the engine's own IF97 values, read from a
`choupoProps` `flashSpec` at fixed pressure and vapor fraction (J/mol and
J/(mol K)); so this checks the arithmetic of the stage, not the steam tables.

| P / bar | Tsat / K | h_f | h_g | s_f | s_g |
|---|---|---|---|---|---|
| 5 | 424.9862 | 11532.94 | 49507.16 | 33.51870 | 122.87276 |
| 1 | 372.7559 | 7520.12 | 48189.22 | 23.46562 | 132.56890 |

1. Inlet: h_in = 11532.94 + 0.95 x 37974.22 = 47608.45 J/mol;
   s_in = 33.51870 + 0.95 x 89.35407 = 118.40506 J/(mol K).
2. Isentropic outlet, the state at 1 bar with the inlet's entropy:
   x_s = (118.40506 - 23.46562) / 109.10328 = 0.870180;
   h_s = 7520.12 + 0.870180 x 40669.10 = 42909.54 J/mol.
3. Work: 0.85 x (47608.45 - 42909.54) = 0.85 x 4698.91 = 3994.08 J/mol, which
   at 1 mol/s is 3.99408<!--golden: kpi stage W_gen_kW--> kW.
4. Real outlet: h_out = 47608.45 - 3994.08 = 43614.37 J/mol;
   x_out = (43614.37 - 7520.12) / 40669.10 = 0.887511<!--golden: stream exhaust vf-->.
5. Entropy made: s_out = 23.46562 + 0.887511 x 109.10328 = 120.29593, so
   120.29593 - 118.40506 = 1.89087<!--golden: kpi stage dS_gen--> J/(mol K).
   Because both outlets sit at one temperature it is also the lost work over that
   temperature: 0.15 x 4698.91 / 372.7559 = 1.89088.

If the inlet were priced as if it were all vapor, its enthalpy would be too
high by 0.05 x 37974.22 = 1898.7 J/mol, almost half of the work.

## Closures

Mass 100 %, element balance 0.0000 % off, energy boundary residual 0.0000 kW,
second law held (entropy made is positive).

## Not modeled

* Supersaturation: a real expansion is fast, and steam can stay a vapor below
  its saturation temperature before droplets form.  Here liquid and vapor are
  in equilibrium everywhere.
* Moisture loss: droplets move slower than the vapor and brake the blades, so a
  wet stage has a lower efficiency than a dry one.  Here eta is what the case
  declares, wet or dry.
* A mixture: the wet inlet is written for ONE fluid on a `pureFluids` method.

## What to try

Remove `minInletQuality`, or raise it above 0.95, and read the refusal.  Then
open `stages04_steam_turbine_chain`, where the wet steam comes out of the stage
before.
