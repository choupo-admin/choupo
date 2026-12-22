# refrigerant14_co2_transcritical_100bar -- one working fluid on the cycle of heatPump01

Transcritical cycle of carbon dioxide: the gas cooler replaces the condenser (outlet 308.15 K, 100 bar).
The flowsheet is `heatPump01_ammonia_cycle`'s (valve, evaporator, adiabatic compressor at isentropic efficiency 0.75,
gas cooler), 1 kg/s; only the fluid and its property surface differ.

**Read by** the EduTool chapter `heat-pump-cycle` (C1011), through `bin/curate/c1011_fluid_runs.py`.

## What the run gives

* compressor shaft work **76.39 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **145.6 kW**<!--golden: kpi evaporator Q_kW-->
* gas cooler duty **-222 kW**<!--golden: kpi gasCooler Q_kW-->
* compressor outlet **378.08 K**<!--golden: kpi compressor T_out-->
* vapour fraction after the valve **0.437**<!--golden: kpi expansionValve vf-->
