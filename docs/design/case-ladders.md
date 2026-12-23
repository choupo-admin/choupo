# Case ladders: the canonical cases of each family

Written while the chapters are read on screen (C1028), at the request of the
session that consolidates the cases (C1026).  One line per case, in the order a
student climbs: one difficulty added per step, the same chemical system where
possible.  This file changes nothing: no tier, path or case.  The tiers are
applied from it by the other session.

A star marks a case placed by its name and not yet opened.  Chapters read: 20 of 156 (2026-12-23).

| family | step | case path | what it adds |
|---|---|---|---|
| temperature | 1 (canonical) | tutorials/props/thermo/temperature01_gas_thermometer | the gas-thermometer limit |
| temperature | 2 * | tutorials/props/thermo/temperature02_engineers_ladder | engineers' thermometers |
| entropy | 1 (canonical) | tutorials/props/molecular/entropy01_air_ledger | entropy of air, term by term |
| entropy | 2 | tutorials/steady/rotating/compressor01_air | entropy generated in a machine |
| closed and open balances | 1 (canonical) | tutorials/props/thermo/piston01_adiabatic_n2 | adiabatic piston |
| closed and open balances | 2 | tutorials/props/steam/steam05_rigid_tank_isochore | rigid tank, constant volume |
| closed and open balances | 3 | tutorials/props/thermo/throttle01_gas_inversion | valve, Joule-Thomson inversion |
| closed and open balances | 4 | tutorials/props/thermo/boil01_binary_isobaric_charge | binary boiling at constant pressure |
| chemical potential | 1 (canonical) | tutorials/props/thermo/refEoS02_water_saturation_phases | equal potential, pure fluid |
| chemical potential | 2 | tutorials/props/scan/binary04_tangent_plane_water_nbutanol | mixture, tangent plane |
| chemical potential | 3 | tutorials/steady/gibbs/gibbs01_water_gas_shift | reaction, element potentials |
| pure-fluid states | 1 (canonical) | tutorials/props/scan/phase01_water_full | pressure-temperature diagram of water |
| pure-fluid states | 2 | tutorials/props/steam/steam04_rankine_dome | temperature-entropy dome |
| pure-fluid states | 3 | tutorials/props/thermo/flashSpec01_wet_steam_expansion | wet state from two variables |
| steam power | 1 * | tutorials/steady/power/rankine01_water | first cycle |
| steam power | 2 * | tutorials/steady/power/rankine02_water | second cycle |
| steam power | 3 * | tutorials/steady/power/rankine03_wet_exhaust | wet exhaust |
| steam power | 4 * | tutorials/steady/power/rankine04_wet_condenser | wet condenser |
| steam power | 5 (canonical) | tutorials/steady/power/rankine05_condensing_cycle | the closed loop |
| steam power | 6 * | tutorials/steady/power/combined01_brayton_rankine | a gas turbine on top |
| refrigeration | 1 (canonical) | tutorials/steady/power/heatPump01_ammonia_cycle | vapour-compression loop |
| refrigeration | 2 | tutorials/steady/power/heatPump02_water_vacuum_cycle | water under vacuum |
| cubic equation of state | gap | none | the chapter runs a scratch scan; no shipped case |
| PC-SAFT | 1 (canonical) * | tutorials/props/molecular/pcsaft01_pure_nhexane | no association |
| PC-SAFT | 2 * | tutorials/props/molecular/pcsaft03_association_pure | association |
| PC-SAFT | 3 | tutorials/steady/flash/flash20_ethanol_water_pcsaft | mixture flash against NRTL |
| flash | 1 (canonical) | tutorials/steady/flash/flash01_benzene_toluene | first case: isothermal, near-ideal pair |
| flash | 2 | tutorials/steady/flash/bubbleT01_ethanol_water | unknown temperature |
| flash | 3 | tutorials/steady/flash/flash13_acetic_ethanol_vacuum_flash | reaction in the liquid |
| distillation | 1 | tutorials/steady/distillation/shortcut01_benzene_toluene | shortcut column |
| heat exchange | 1 | tutorials/steady/heat/heatExchanger01_water_water | one exchanger |
| mixing | 1 | tutorials/steady/flowsheets/tank01_two_feeds | balances alone |
| recycle | 1 (canonical) | tutorials/steady/flowsheets/process03_recycle | one loop, one tear |
| recycle | 2 | tutorials/steady/flowsheets/ammonia01_synthesis_loop | inert and purge |
| recycle | 3 | tutorials/plant/ammoniaPEQ_baseCase | whole plant, three kinetic beds |
| reactor | 1 (canonical) | tutorials/steady/reactors/cstr01_first_order | first order, stirred tank |
| reactor | 2 | tutorials/steady/reactors/pfr01_first_order | profile along a tube |
| reactor | 3 | tutorials/steady/reactors/pfr04_adiabatic | energy balance |
| reactor selectivity | 1 | tutorials/steady/reactors/conversion01_hda | one reactant in excess |
| reactor selectivity | 2 | tutorials/steady/reactors/conversion02_parallel_selectivity | parallel reaction |
| reactor selectivity | 3 | tutorials/steady/reactors/cstr03_series_selectivity | series reaction |
| reactor selectivity | 4 | tutorials/steady/reactors/pfr03_series_selectivity | the same network in a tube |
| tank dynamics | 1 (canonical) | tutorials/ctrl/ctrl25_tank_imposed_outflow_step | level only, imposed outflow |
| tank dynamics | 2 | tutorials/ctrl/ctrl24_tank_two_feeds_step | two feeds |
| tank dynamics | 3 | tutorials/ctrl/ctrl26_tank_tracer_step | composition |
| tank dynamics | 4 | tutorials/ctrl/ctrl19_freq_response_cstr | frequency response |
| properties | 1 (canonical) | tutorials/props/thermo/stateFunction01_two_paths_ideal_gas | states of an ideal gas |
| properties | 2 | tutorials/props/thermo/flashSpec01_wet_steam_expansion | states from (P, H) and (P, S), two phases |
| air | 1 | tutorials/steady/thermo/air01_heater_expand | heated gas stream |
