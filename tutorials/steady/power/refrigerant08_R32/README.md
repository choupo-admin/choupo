# refrigerant08_R32 -- one working fluid on the cycle of heatPump01

Cycle of difluoromethane (R-32) on Peng-Robinson: saturation at 263.15 K and 308.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **75.59 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **251.7 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-327.3 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **367.64 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.268**<!--golden: kpi expansionValve vf-->

The component record's review state is `interim`.
