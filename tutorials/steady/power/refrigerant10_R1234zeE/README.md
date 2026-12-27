# refrigerant10_R1234zeE -- one working fluid on the cycle of heatPump01

Cycle of trans-1,3,3,3-tetrafluoropropene (R-1234ze(E)) on Peng-Robinson: saturation at 263.15 K and 308.15 K.
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
condenser), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **37.77 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **130.3 kW**<!--golden: kpi evaporator Q_kW-->
* condenser duty **-168.1 kW**<!--golden: kpi condenser Q_kW-->
* compressor outlet **315.28 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.318**<!--golden: kpi expansionValve vf-->

The component record's review state is `interim`.

The isentropic outlet is inside the dome: at the entropy of the suction the fluid leaves the compressor at its condensing
temperature with a vapour fraction of **0.984**<!--golden: kpi compressor vf_out_isen--> (Theory Guide `sec:compressor-wet-isentropic`).
