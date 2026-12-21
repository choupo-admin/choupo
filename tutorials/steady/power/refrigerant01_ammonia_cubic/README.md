# refrigerant01_ammonia_cubic -- one working fluid on the cycle of heatPump01

Cycle of ammonia (R-717) on Peng-Robinson: saturation at 263.15 K and 308.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **303.9 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **1104 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-1408 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **411.17 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.165**<!--golden: kpi expansionValve vf-->
