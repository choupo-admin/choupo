# refrigerant04_isobutane -- one working fluid on the cycle of heatPump01

Cycle of isobutane (R-600a) on Peng-Robinson: saturation at 263.15 K and 308.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **72.30 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **256.7 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-329.0 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **313.33 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.291**<!--golden: kpi expansionValve vf-->

The component record's review state is `interim`.

The isentropic outlet is inside the dome: at the entropy of the suction the fluid leaves the compressor at its condensing
temperature with a vapour fraction of **0.973**<!--golden: kpi compressor vf_out_isen--> (Theory Guide `sec:compressor-wet-isentropic`).
