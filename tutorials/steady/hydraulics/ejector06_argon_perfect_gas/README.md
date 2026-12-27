# ejector06_argon_perfect_gas: the ejector with a pencil

A check case. Argon draws argon (`ejector01` explains what an ejector is). Argon is one atom per molecule, so its heat
capacity is a constant, 5/2 of the gas constant, and here its vapor is an ideal gas: a *perfect gas*. For such a gas
the whole ejector can be written in closed form, and the unit, which knows nothing of that formula and asks the
property package for every state, must return the same pressure.

Motive: 2 kmol/h at 600 K and 8 bar. Load: 1 kmol/h at 300 K and 2 bar. Efficiencies 0.95, 0.85 and 0.75, declared.

## The whole calculation

The record gives 20.79 J/(mol K) and 39.948 kg/kmol: cp = 520.427 J/(kg K), and R / Cp = 8.314463 / 20.79 = 0.399926.

    end of the nozzle, no loss   600 x (2 / 8)^0.399926                   = 344.645 K
    jet                          sqrt(2 x 0.95 x 520.427 x (600 - 344.645)) = 502.49 m/s
    mixture (1 kg of load per 2 of motive)
      speed                      sqrt(0.85) x 502.49 / 1.5                = 308.85 m/s
      temperature at rest        (600 + 0.5 x 300) / 1.5                  = 500 K
      temperature moving         500 - 308.85^2 / (2 x 520.427)           = 408.356 K
    diffuser                     0.75 x 308.85^2 / 2                      = 35 770.5 J/kg
      pressure ratio             (1 + 35 770.5 / (520.427 x 408.356))^(1 / 0.399926) = 1.4755

The run gives 502.49 m/s<!--golden: kpi stage1 V_jet-->, 308.85 m/s<!--golden: kpi stage1 V_mixed-->, 408.356 K<!--golden: kpi stage1 T_mixed-->, 500.00 K<!--golden: kpi stage1 T_out--> and a pressure ratio of
**1.4755**<!--golden: kpi stage1 compressionRatio-->, that is 2.951 bar<!--golden: kpi stage1 P_out *1e-5-->. `bin/curate/check_ejector.py` repeats the calculation to nine digits on every full
run of the test suite.

## What it does and does not prove

It proves that the unit solves the equations it states. It says nothing about whether a real argon ejector would do
this: the efficiencies are declared and no measured ejector is behind them. The model leaves out what `ejector01`
lists; condensation is not part of this case, because argon at these temperatures does not condense.
