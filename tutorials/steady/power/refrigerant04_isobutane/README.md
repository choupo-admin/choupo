# refrigerant04_isobutane -- one working fluid on the cycle of heatPump01

Cycle of isobutane (R-600a) on Peng-Robinson: saturation at 263.15 K and 308.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **72.39 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **256.7 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-329.1 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **313.38 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.291**<!--golden: kpi expansionValve vf-->

The component record's review state is `interim`.

The isentropic outlet lies below the condensing temperature (inside the dome); the run prices it on the vapour branch.
