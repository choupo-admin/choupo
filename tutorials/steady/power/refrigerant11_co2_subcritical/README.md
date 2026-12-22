# refrigerant11_co2_subcritical -- one working fluid on the cycle of heatPump01

Cycle of carbon dioxide (R-744) on Span-Wagner reference equation: saturation at 263.15 K and 298.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **48.44 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **160.4 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-208.8 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **336.63 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.38**<!--golden: kpi expansionValve vf-->
