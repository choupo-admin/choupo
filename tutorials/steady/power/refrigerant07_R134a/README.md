# refrigerant07_R134a -- one working fluid on the cycle of heatPump01

Cycle of 1,1,1,2-tetrafluoroethane (R-134a) on Peng-Robinson: saturation at 263.15 K and 308.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **41.74 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **145.4 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-187.1 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **323.93 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.302**<!--golden: kpi expansionValve vf-->

The component record's review state is `interim`.
