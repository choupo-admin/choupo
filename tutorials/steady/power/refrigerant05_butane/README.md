# refrigerant05_butane -- one working fluid on the cycle of heatPump01

Cycle of butane (R-600) on Peng-Robinson: saturation at 263.15 K and 308.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **79.16 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **288.1 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-367.2 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **315.58 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.267**<!--golden: kpi expansionValve vf-->

The isentropic outlet is inside the dome: at the entropy of the suction the fluid leaves the compressor at its condensing
temperature with a vapour fraction of **0.982**<!--golden: kpi compressor vf_out_isen--> (Theory Guide `sec:compressor-wet-isentropic`).
