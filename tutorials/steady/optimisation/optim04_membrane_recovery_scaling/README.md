# optim04_membrane_recovery_scaling — recover water until the scale stops it

A brackish groundwater (12.6 t/h, about 1.4 g/L of salts) goes through reverse-osmosis elements in series. The
more water is recovered, the more concentrated the rest, until calcite deposits on the membrane. The optimizer
may choose the feed pressure (10 to 30 bar) and the number of elements (3 to 9). What is the largest recovery
without scale?

**39.7 %**<!--golden: kpi vessel water_recovery *100-->, at 10 bar with 6.1 elements.

## What to look at

* **The limit is calcite.** At the optimum the saturation index of calcite at the membrane is 0, and that of
  gypsum −0.96<!--golden: kpi vessel maxSI_gypsum_wall *-1-->. In `optimization_history.csv` the first point, at 14 bar, recovers 52 % but breaks the limit.
* **Low pressure wins.** The pressure stops at its lower bound. A gentle flux carries less salt to the wall, so
  for the same scaling limit more elements at low pressure recover more than few at high pressure.
* **A price for the limit.** The log prints the multiplier of the calcite constraint, 1.18: allowing 0.01 more
  in the saturation index would give about 1.2 points more of recovery.
* **6.1 elements cannot be bought.** The number is treated as continuous to find the trend; a real design would
  take 6.

## The number to check

The membrane holds back nearly all the calcium, so it concentrates as the water leaves:

    calcium in the feed  0.02641 kmol/h / 12.64 m3/h = 2.09 mol/m3
    concentration factor 1 / (1 − 0.3975)            = 1.66
    in the retentate     2.09 × 1.66                 = 3.47 mol/m3

The run prints 3.47 mol/m³<!--golden: kpi vessel c_ret_Ca_elem7 *1000-->.

## What to try

With the `pH` in the `scaling` block changed from 7.0 to 6.8, the recovery rises to 59 % and the limit becomes
the nine elements: this is why plants add acid. At pH 7.5 no design in the range avoids scale, and the log says
that the optimum was not reached.

First case of optimization; `optim16_sqp_dfp_vs_bfgs` follows with another update formula. Read by the EduTools
chapters "Quasi-Newton methods: DFP and BFGS" and "Optimization of a flowsheet". The optimum belongs to this
model; the size of the elements is an estimate, and no measured plant is compared.
