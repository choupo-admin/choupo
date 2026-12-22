# refrigerant12_co2_transcritical_80bar -- one working fluid on the cycle of heatPump01

Transcritical cycle of carbon dioxide: the gas cooler replaces the condenser (outlet 308.15 K, 80 bar).
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
gas cooler), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **61.86 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **82.84 kW**<!--golden: kpi evaporator Q_kW-->
* gas cooler duty **-144.7 kW**<!--golden: kpi gasCooler Q_kW-->
* compressor outlet **356.72 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.68**<!--golden: kpi expansionValve vf-->
