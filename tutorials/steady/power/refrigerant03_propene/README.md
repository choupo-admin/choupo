# refrigerant03_propene -- one working fluid on the cycle of heatPump01

Cycle of propene (R-1270) on Peng-Robinson: saturation at 263.15 K and 308.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **81.32 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **279.5 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-360.8 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **330.9 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.292**<!--golden: kpi expansionValve vf-->
