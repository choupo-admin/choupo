# Case ladders: the canonical cases of each family

Written while the chapters are read on screen (C1028), at the request of the
session that consolidates the cases (C1026).  One line per case, in the order a
student climbs: one difficulty added per step, the same chemical system where
possible.  This file changes nothing: no tier, path or case.  The tiers are
applied from it by the other session.

A star marks a case placed by its name and not yet opened.  Chapters read: 156 of 156 (2026-12-23).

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
| vapour-liquid equilibrium | 1 | tutorials/props/thermo/flashSpec04_benzene_toluene_bubble_dew | bubble, dew and half vaporised |
| vapour-liquid equilibrium | 2 | tutorials/props/molecular/flash01_operating_line | equilibrium curve and operating line of a flash |
| vapour-liquid equilibrium | 3 (canonical) | tutorials/steady/flash/flash01_benzene_toluene | the flash as a unit |
| vapour-liquid equilibrium | 4 | tutorials/props/compare/compare_vle_etoh_water | azeotrope, models against a measured set |
| vapour-liquid equilibrium | 5 | tutorials/steady/flash/flash20_ethanol_water_pcsaft | equation of state in both phases |
| activity models | 1 (canonical) | tutorials/props/compare/compare_activity_etoh_water | Wilson, NRTL and UNIQUAC on one pair |
| activity models | 2 | tutorials/props/molecular/eval_nrtl_catalogue | catalogue pair scored on data |
| activity models | 3 | tutorials/steady/optimisation/fitNRTL02_thermoml_isobars | constants outside their data |
| group contribution | 1 | tutorials/props/compare/unifacDortmund02_butanol_water_gamma_infinity | infinite dilution, two UNIFAC forms |
| COSMO-SAC | 1 | tutorials/props/molecular/cosmoSAC01_water_ethanol | the mechanism, on synthetic profiles |
| COSMO-SAC | 2 (canonical) | tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive | open profiles against measurements |
| stability and liquid-liquid | 1 | tutorials/props/scan/binary04_tangent_plane_water_nbutanol | tangent plane, binary |
| stability and liquid-liquid | 2 | tutorials/props/thermo/stability01_ethanol_water | certificate, binary |
| stability and liquid-liquid | 3 | tutorials/props/thermo/stability02_water_ethanol_benzene | certificate, ternary |
| stability and liquid-liquid | 4 (canonical) | tutorials/steady/flash/vlle01_waterButanol | the same pair as a unit |
| stability and liquid-liquid | 5 | tutorials/steady/flash/vlle08_ll_local_minimum_witness | a local minimum |
| extraction | 1 | tutorials/props/scan/ternary03_lle_water_ethanol_benzene | ternary map |
| extraction | 2 | tutorials/props/scan/nrtl_ternary_ethanol_water_benzene | ternary terms, measured tie lines |
| extraction | 3 (canonical) | tutorials/steady/absorption/extract01_ethanol_water_benzene | countercurrent cascade |
| extraction | 4 * | tutorials/steady/absorption/extract02_declared_interior | internals |
| extraction | 5 * | tutorials/steady/absorption/extract03_acetic_acid_mibk_perry | a second system |
| solid-liquid | 1 | tutorials/props/thermo/phaseSplit01_freeze_water_ethanol | ice from a liquor |
| solvents | 1 (canonical) | tutorials/props/solvents/solvent01_synthetic_mixture | blend average, by hand |
| solvents | 2 | tutorials/props/solvents/solvent02_polystyrene_hexane_blends | real solvents, phase check |
| solvents | 3 | tutorials/props/solvents/solvent03_polystyrene_observed | observed ratings |
| solvents | 4 | tutorials/props/solvents/solvent04_screen_polystyrene | whole catalogue, pairs and triples |
| solubility parameter | 1 | tutorials/props/molecular/solubility01_hildebrand_ladder | from latent heat and molar volume |
| humid gas | 1 (canonical) | tutorials/props/heat/psychro02_air_water | air-water chart |
| humid gas | 2 * | tutorials/props/heat/psychro01_n2_water | another carrier |
| real-gas enthalpy | 1 | tutorials/props/thermo/standardState01_hydrogen_enthalpy_TP | ideal part plus residual, against a reference |
| water-gas shift | 1 (canonical) | tutorials/props/gibbs/reactionEquilibrium01_water_gas_shift_K | equilibrium constant from formation data |
| water-gas shift | 2 | tutorials/steady/gibbs/gibbs01_water_gas_shift | the same constant by minimising G |
| water-gas shift | 3 | tutorials/props/gibbs/landscape02_water_gas_shift | temperature-pressure map |
| ammonia equilibrium | 1 (canonical) | tutorials/props/gibbs/reactionEnthalpy01_haber_kirchhoff | reaction enthalpy against temperature |
| ammonia equilibrium | 2 | tutorials/props/gibbs/landscape01_ammonia_synthesis | temperature-pressure map |
| ammonia equilibrium | 3 | tutorials/steady/gibbs/gibbs10_ammonia_fugacity | fugacities of a real gas |
| ammonia equilibrium | 4 | tutorials/props/gibbs/landscape06_nitrogen_fixation_routes | solid and liquid standard states |
| equilibrium maps | 1 | tutorials/props/gibbs/landscape03_steam_reforming | endothermic, moles increase |
| equilibrium maps | 2 | tutorials/props/gibbs/landscape04_methane_combustion | complete reaction, dissociation |
| equilibrium maps | 3 | tutorials/props/gibbs/landscape05_thermal_no | a minor product |
| Gibbs minimisation | 1 (canonical) * | tutorials/steady/gibbs/gibbs01_water_gas_shift | one gas equilibrium |
| Gibbs minimisation | 2 * | tutorials/steady/gibbs/gibbs04_wgs_temperature_sweep | temperature |
| Gibbs minimisation | 3 * | tutorials/steady/gibbs/gibbs07_wgs_cooled | a condensing liquid |
| Gibbs minimisation | 4 * | tutorials/steady/gibbs/gibbs02_steam_reforming | two reactions |
| Gibbs minimisation | 5 | tutorials/steady/gibbs/gibbs11_carbon_deposition | a pure solid |
| Gibbs minimisation | 6 | tutorials/steady/gibbs/gibbs10_ammonia_fugacity | equation of state |
| Gibbs minimisation | 7 * | tutorials/steady/gibbs/gibbs05_adiabatic_flame | energy balance |
| Gibbs minimisation | 8 | tutorials/steady/gibbs/claus01_thermal_stage | fourteen species, adiabatic, boiler |
| declared reactions | 1 * | tutorials/steady/reactors/equil01_reforming | a list of reactions |
| declared reactions | 2 (canonical) | tutorials/steady/reactors/equil02_methanol_declared_pathways | the list against the Gibbs minimum |
| declared reactions | 3 * | tutorials/steady/reactors/equil03_ammonia_oxidation_declared_pathways | extreme constants |
| declared reactions | 4 * | tutorials/steady/reactors/equil04_reforming_carbon_declared_pathways | carbon |
| ammonia converter | 1 * | tutorials/steady/reactors/ammoniaReactor01_fixedConversion | declared conversion |
| ammonia converter | 2 * | tutorials/steady/reactors/ammoniaReactor02_equilibrium | equilibrium |
| ammonia converter | 3 * | tutorials/steady/reactors/ammoniaReactor03_equilibriumApproach | approach to equilibrium |
| ammonia converter | 4 * | tutorials/steady/reactors/ammoniaReactor04_kineticSizing | rate and size |
| ammonia converter | 5 * | tutorials/plant/ammoniaPEQ02_feasibility150bar | the loop |
| ammonia converter | 6 * | tutorials/plant/ammoniaPEQ_baseCase | kinetic beds in the whole plant |
| route screening | 1 * | tutorials/steady/reactors/screen01_methanol_routes | three routes |
| aqueous speciation | 1 * | tutorials/props/electrolyte/composition02_nacl_dilute | strong salt, charge balance |
| aqueous speciation | 2 (canonical) | tutorials/props/electrolyte/bjerrum01_carbonate_pH | weak acid, solved pH |
| aqueous speciation | 3 * | tutorials/props/electrolyte/pb82_calcite_open_co2 | open gas and a solid |
| electrolyte activity | 1 (canonical) * | tutorials/props/electrolyte/pitzer_gamma_hamer_wu | Pitzer against tables |
| electrolyte activity | 2 * | tutorials/props/electrolyte/bromley_gamma_hamer_wu | one parameter |
| electrolyte activity | 3 * | tutorials/props/electrolyte/meissner_q_curves | one parameter, a family of curves |
| electrolyte activity | 4 * | tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side | two models |
| catalyst pellet | 1 (canonical) * | tutorials/props/reactor/thiele01_sphere_first_order | profile and effectiveness factor against the closed form |
| catalyst pellet | 2 * | tutorials/props/reactor/thiele02_prater_temperature | temperature rise inside the pellet |
| pipe flow | 1 (canonical) * | tutorials/steady/hydraulics/pipe01_water_line | elevation, friction, fittings |
| heat exchange | 2 * | tutorials/steady/heat/heatExchanger02_geometry_U | coefficient from geometry and film correlations |
| cooling tower | 1 (canonical) * | tutorials/steady/heat/coolingTower01_merkel | coupled heat and mass transfer |
| film with reaction | 1 (canonical) * | tutorials/props/reactor/reactiveFilm01_testB | first-order film with a finite bulk concentration |
| rate constant | 1 (canonical) * | tutorials/batch/combustion/kinetics01_oh_decay | pseudo-first-order decay |
| rate constant | 2 * | tutorials/batch/combustion/kinetics02_h2o2_falloff | pressure fall-off |
| reactor models | 1 (canonical) * | tutorials/steady/reactors/ladder01_wgs_three_rungs | conversion, equilibrium, approach, Gibbs and tube on one feed |
| reactor multiplicity | 1 (canonical) * | tutorials/steady/reactors/cstr08_furusawa_bistable | three steady states on a measured rate law |
| reactor multiplicity | 2 * | tutorials/steady/reactors/cstr06_jacketed | removal line with a coolant |
| runaway safety | 1 (canonical) * | tutorials/batch/reactor/batch26_cooling_failure | cooling failure, whole charge |
| runaway safety | 2 * | tutorials/batch/reactor/batch27_semibatch_dosing | dosing and accumulation |
| runaway safety | 3 * | tutorials/batch/reactor/batch28_dosing_vessel_limit | bounded dosing vessel |
| electrolyte activity | 5 | tutorials/props/electrolyte/bromley_kcl_temperature_anchor | temperature, one salt from 40 to 80 °C |
| electrolyte activity | 6 | tutorials/props/electrolyte/ksp_temperature | solids, solubility products with temperature |
| salt mixtures | gap | none | mixing parameters fitted under data/curation/mixing (K-Na-Cl, NH4-Na-Cl); no case under tutorials/ |
| reverse osmosis, ion basis | 1 (canonical) | tutorials/steady/membranes/membrane30_ro_ion_basis_pitzer | six ions through the water activity |
| reverse osmosis, ion basis | 2 * | tutorials/steady/membranes/membrane30_ro_ion_basis_bromley | the other model, one word changed |
| sour water | 1 * | tutorials/props/electrolyte/edwards02_table7_vle | ammonia, carbon dioxide and water |
| sour water | 2 * | tutorials/props/electrolyte/edwards03_table8_vle | ammonia, hydrogen sulfide and water |
| sour water | 3 (canonical) | tutorials/steady/distillation/stripper01_sour_water | reactive column |
| sour water | 4 | tutorials/steady/distillation/stripper02_sour_water_h2s | hydrogen sulfide added |
| exergy | 1 (canonical) | tutorials/props/molecular/exergy01_air_dead_state | physical exergy of air |
| exergy | 2 * | tutorials/steady/rotating/compressor01_air | exergy destroyed in a machine |
| transport coefficients | 1 (canonical) | tutorials/props/transport/headNumbers01_water_nitrogen_20C | viscosity, conductivity and diffusivity side by side |
| friction | 1 (canonical) | tutorials/props/hydraulics/moody01_friction_correlations | friction correlations |
| friction | 2 | tutorials/props/hydraulics/moody02_correlation_sweeps | sweeps, Nusselt number added |
| fast and slow | 1 (canonical) | tutorials/unsteady/unsteady07_fast_tank_full | two tanks, both integrated |
| fast and slow | 2 | tutorials/unsteady/unsteady08_fast_tank_reduced | the small tank as a relation |
| fast and slow | 3 | tutorials/batch/reactor/batch30_fast_equilibrium_full | fast equilibrium |
| fast and slow | 4 | tutorials/batch/reactor/batch31_fast_equilibrium_reduced | its reduced law |
| fast and slow | 5 | tutorials/batch/reactor/batch32_fast_intermediate_full | reactive intermediate |
| fast and slow | 6 | tutorials/batch/reactor/batch33_fast_intermediate_reduced | its reduced law |
| pumps | 1 * | tutorials/steady/rotating/pump01_water | one pump |
| pumps | 2 * | tutorials/steady/rotating/pump02_pressure_spec | outlet pressure as the specification |
| pumps | 3 (canonical) | tutorials/steady/hydraulics/pumpSystem01_operating_point | pump against a line, flow sweep |
| pumps | 4 | tutorials/steady/rotating/pump04_manufacturer_curve | declared curve and suction head |
| pipe flow | 2 | tutorials/steady/hydraulics/pipe09_isothermal_gas_line | a gas, and choking |
| pipe flow | 3 | tutorials/steady/hydraulics/pipe02_airwater_twophase | two phases |
| valve | 1 (canonical) | tutorials/steady/hydraulics/letdown01_ammonia_flashing | two liquid throttles and a purge |
| valve | 2 | tutorials/props/hydraulics/letdown02_valve_fluid_properties | vapour pressure and heat-capacity ratio for the valve |
| compression | 1 * | tutorials/steady/rotating/compressor01_air | one adiabatic pass |
| compression | 2 * | tutorials/steady/rotating/compressor02_designspec_pout | discharge pressure reached by a design specification |
| compression | 3 (canonical) | tutorials/steady/rotating/compressor03_staged_design | staged, intercooled design sheet |
| compression | 4 * | tutorials/steady/rotating/stages02_air_compressor_intercooled | the stages as units |
| compression | 5 | tutorials/plant/ammonia02_full_plant | real gas, light mixture, in a plant |
| combustion kinetics | 1 | tutorials/batch/combustion/methane01_h2o2_core | hydrogen and oxygen core |
| combustion kinetics | 2 | tutorials/batch/combustion/methane02_ch4_attack | attack on methane |
| combustion kinetics | 3 | tutorials/batch/combustion/methane03_methyl | methyl radical |
| combustion kinetics | 4 | tutorials/batch/combustion/methane04_formyl | formyl radical |
| combustion kinetics | 5 | tutorials/batch/combustion/methane05_c1_chain | the one-carbon chain |
| combustion kinetics | 6 (canonical) | tutorials/batch/combustion/methane06_assembled | the whole set |
| combustion kinetics | 7 | tutorials/batch/combustion/methane07_sensitivity | sensitivities |
| stiff integration | 1 (canonical) * | tutorials/batch/combustion/ignition01_h2o2 | stiff ignition |
| stiff integration | 2 * | tutorials/batch/combustion/nox02_millerbowman_denox | seventeen vessels |
| stiff integration | 3 * | tutorials/batch/combustion/nox03_millerbowman_large | fifty-two species |
| fluidised beds | gap | none | the chapter runs no case |
| heat exchange | 1 (canonical) | tutorials/steady/heat/heatExchanger01_water_water | rating by effectiveness |
| heat integration | 1 (canonical) | tutorials/steady/heat/pinch01_four_stream_classic | energy targets and pinch |
| utilities | 1 | tutorials/props/thermo/steamLevels01_utility_ladder_supercritical | steam levels |
| distillation | 2 * | tutorials/steady/distillation/column01_benzene_toluene | rigorous stages, bubble-point method |
| distillation | 3 (canonical) | tutorials/steady/distillation/column02_simultaneous | stages solved together |
| distillation | 4 | tutorials/steady/distillation/column06_fullMESH | stage energy balances |
| distillation | 5 | tutorials/steady/distillation/column35_glass_column | sieve-tray rating at a declared diameter |
| distillation | 6 | tutorials/steady/distillation/column36_glass_pilot | the same at pilot scale |
| distillation | 7 | tutorials/steady/distillation/totalReflux03_glass_pilot | total reflux, plate efficiency |
| distillation, non-ideal | 1 * | tutorials/steady/distillation/column03_azeotrope_mesh | azeotrope |
| distillation, non-ideal | 2 | tutorials/steady/distillation/column21_design_curve_ethanol_water | fixed purities, sizing, cost |
| enthalpy-concentration | 1 | tutorials/props/scan/hxy01_ethanol_water_1atm | enthalpy against composition |
| adsorption equilibrium | 1 (canonical) | tutorials/props/adsorption/isotherm01_eval_13x_co2 | loading of one pair against temperature and pressure |
| adsorption equilibrium | 2 | tutorials/props/adsorption/isotherm02_fit_jaschik | regression on measured data |
| adsorption vessel | 1 (canonical) | tutorials/batch/adsorber/batch11_adsorber_henry | linear isotherm, closed form |
| adsorption vessel | 2 | tutorials/batch/adsorber/batch09_adsorber_co2 | Langmuir isotherm |
| adsorption vessel | 3 | tutorials/batch/adsorber/batch10_adsorber_co2_n2 | competition |
| fixed bed | 1 | tutorials/batch/adsorber/batch14_transport_only | transport alone, analytic solution |
| fixed bed | 2 (canonical) | tutorials/batch/adsorber/batch13_breakthrough_co2 | uptake, breakthrough |
| fixed bed | 3 | tutorials/batch/adsorber/batch18_ergun_conservation | pressure drop along the bed |
| fixed bed | 4 | tutorials/batch/adsorber/batch20_thermal_breakthrough | adiabatic bed |
| fixed bed | 5 | tutorials/batch/adsorber/batch22_wall_cooled | wall cooling |
| fixed bed | 6 | tutorials/batch/adsorber/batch30_bed_correlations | transport coefficients from correlations |
| fixed bed | 7 | tutorials/batch/adsorber/batch31_glass_bed_packings | choice of particle and material |
| regeneration | 1 (canonical) | tutorials/batch/adsorber/batch19_feed_switch_purge | concentration purge |
| regeneration | 2 | tutorials/batch/adsorber/batch21_tsa_hot_purge | hot purge |
| regeneration | 3 | tutorials/batch/adsorber/batch23_tsa_cycles | three cycles |
| regeneration | 4 | tutorials/batch/adsorber/batch24_tsa_until_css | cyclic steady state (its description is a copy of the previous one) |
| regeneration | 5 | tutorials/batch/adsorber/batch24_blowdown_inert | pressure step |
| regeneration | 6 | tutorials/batch/adsorber/batch25_blowdown_thermal | cooling on blowdown |
| regeneration | 7 | tutorials/steady/separation/psa01_h2_psa | pressure swing, short cut |
| chromatography | 1 | tutorials/batch/adsorber/batch29_pulse_two_schemes | a pulse, mean and variance |
| absorption | 1 | tutorials/steady/absorption/absorption01_CO2_water | one stage, Henry's law |
| absorption | 2 (canonical) | tutorials/steady/absorption/absorber01_NH3_water | six stages |
| absorption | 3 | tutorials/steady/absorption/stripper01_NH3_water | the reverse |
| packed absorption | 1 (canonical) | tutorials/steady/absorption/packedAbsorber01_CO2_N2_water_isothermal | two films |
| packed absorption | 2 | tutorials/steady/absorption/packedAbsorber02_NH3_air_water_adiabatic | heat |
| packed absorption | 3 | tutorials/steady/absorption/packedAbsorber03_CO2_water_mellapak250Y | structured packing |
| packed absorption | 4 | tutorials/steady/absorption/packedAbsorber04_NH3_water_speciated | speciation |
| packed absorption | 5 | tutorials/steady/absorption/packedAbsorber05_CO2_NaOH_reactive | reactive film |
| packed distillation | 1 | tutorials/steady/distillation/ratebased01_schulz_0p10bar | height of a transfer unit along a bed |
| batch distillation | 1 * | tutorials/batch/still/still01_benzene_toluene | simple still |
| batch distillation | 2 * | tutorials/batch/still/still04_rectifier_benzene_toluene | column at constant reflux |
| batch distillation | 3 * | tutorials/batch/still/still05_rectifier_constant_xD | constant distillate composition |
| steam distillation | 1 * | tutorials/props/thermo/steamDistillation01_benzene_water | two liquids boiling together |
| tray efficiency | 1 * | tutorials/steady/distillation/column11_murphree | declared Murphree efficiency |
| tray efficiency | 2 * | tutorials/steady/distillation/trayEfficiency01_yanagi14 | AIChE method against measurements |
| tray efficiency | 3 * | tutorials/steady/distillation/trayEfficiency05_chanFair_yanagi14 | Chan and Fair |
| tray efficiency | 4 * | tutorials/steady/distillation/trayEfficiency06_syedaChuang_yanagi14 | Syeda and Chuang |
| packed distillation | 2 * | tutorials/steady/distillation/packing01_schulz_0p10bar | transfer units, Rocha, Bravo and Fair |
| packed distillation | 3 * | tutorials/steady/distillation/packing03_schulz_delft_0p10bar | Delft model |
| packed distillation | 4 * | tutorials/steady/distillation/ratebased05_billetSchultes_pall25_c6c7 | random packing |
| packed distillation | 5 * | tutorials/steady/distillation/ratebased06_onda_pall25_c6c7 | a second law for the area |
| column networks | 1 * | tutorials/steady/distillation/column23_extractive_ethanol_water_glycol | solvent recycle |
| column networks | 2 * | tutorials/steady/distillation/column24_pressure_swing_acetone_methanol | two pressures |
| measured column | 1 | tutorials/steady/distillation/shortcut02b_klemola_without_butenes | short cut |
| measured column | 2 * | tutorials/steady/distillation/shortcut02_klemola_c4_splitter | the short cut refuses |
| measured column | 3 * | tutorials/steady/distillation/column15_klemola_ideal_trays | ideal trays |
| measured column | 4 (canonical) | tutorials/steady/distillation/column14_klemola_c4_splitter | the measured plant |
| measured column | 5 * | tutorials/steady/distillation/column14b_klemola_sizing | hydraulics and cost |
| measured column | 6 | tutorials/steady/distillation/column44_klemola_mvr | heat pump on the column |
| absorption | 4 * | tutorials/steady/absorption/acetone05_luyben_absorber | acetone absorber |
| packed absorption | 6 * | tutorials/steady/absorption/packedAbsorber03c_gpdc_near_flood | operation near flooding |
| packing laws | 1 * | tutorials/props/transport/packingAnchor01_mellapak250Y_valenz | effective area, first laboratory |
| packing laws | 2 * | tutorials/props/transport/packingAnchor02_wang2015 | effective area and liquid film |
| packing laws | 3 * | tutorials/props/transport/packingAnchor03_wang2015_gas | gas film |
| packing laws | 4 * | tutorials/props/transport/packingHydraulics01_wang2015 | pressure drop and holdup |
| packing laws | 5 * | tutorials/props/transport/packingHydraulics02_raschig_superring | the maker's sheet |
| extraction | 1 * | tutorials/steady/absorption/extract03_acetic_acid_mibk_perry | dilute solute |
| extraction | 2 * | tutorials/steady/absorption/extract01_ethanol_water_benzene | partly miscible solvents |
| residue curves | gap | none | no case found for the homogeneous maps |
| batch drying | 1 (canonical) | tutorials/batch/drying/dryer01_sucrose_tray | two periods, isotherm as the end point |
| batch drying | 2 | tutorials/batch/drying/dryer02_characteristic_curves | four falling-rate curves |
| batch drying | 3 | tutorials/batch/drying/dryer03_solid_temperature | temperature of the solid |
| batch drying | 4 | tutorials/batch/drying/dryer04_two_rooms | two gases, one target |
| continuous drying | 1 (canonical) | tutorials/steady/drying/solidDryer01_sugar | balance to the isotherm |
| continuous drying | 2 | tutorials/steady/drying/solidDryer02_starved_air | limited by the gas |
| continuous drying | 3 | tutorials/steady/drying/convDryer01_sugar_curve | rate over an area, co-current |
| continuous drying | 4 | tutorials/steady/drying/convDryer02_sugar_countercurrent | counter-current |
| continuous drying | 5 | tutorials/steady/drying/convDryer03_sugar_crossflow | cross-flow |
| crystal drying | 1 (canonical) | tutorials/steady/drying/evapDryer01_nacl | no isotherm |
| crystal drying | 2 * | tutorials/steady/drying/evapDryer02_energy_limited | limited by the heat |
| spray drying | 1 (canonical) | tutorials/steady/drying/sprayDryer01_sugar | droplets, residence time |
| spray drying | 2 * | tutorials/steady/drying/sprayDryer06_rea | coarse spray limited by time |
| press filtration | 1 (canonical) | tutorials/steady/solids/filter02_caco3_pressWashing | a cycle with through-washing |
| press filtration | 2 * | tutorials/steady/solids/filter04_leafFilter_sameAsFiltrateWash | wash along the path of the filtrate |
| drum filtration | 1 (canonical) * | tutorials/steady/solids/filter01_caco3_rotaryDrum | continuous drum |
| drum filtration | 2 * | tutorials/steady/solids/filter03_drum_area_medium_tabulatedWash | declared area, medium, tabulated wash |
| filtration tests | 1 * | tutorials/steady/solids/filter05_calciumSilicate_measuredTest | cake constants from test rows |
| reverse osmosis | 1 (canonical) | tutorials/steady/membranes/membrane01_RO_NaCl_seawater | one element |
| reverse osmosis | 2 * | tutorials/steady/membranes/membrane03_concentration_polarization | film coefficient swept |
| reverse osmosis | 3 * | tutorials/steady/membranes/membrane04_spacer_schock_miquel | spacer correlation |
| reverse osmosis | 4 * | tutorials/steady/membranes/membrane05_train | elements in series |
| ultrafiltration | 1 * | tutorials/steady/membranes/membrane19_uf_gel_polarisation | gel law, another solute |
| ultrafiltration | 2 (canonical) | tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl | bench cell, three concentrations |
| ultrafiltration | 3 | tutorials/batch/membrane/diafilter04_peg_nacl_concentrate_wash | batch concentration |
| ultrafiltration | 4 | tutorials/batch/membrane/diafilter04b_peg_nacl_wash | constant-volume wash |
| batch nanofiltration | 1 (canonical) | tutorials/batch/membrane/diafilter01_nf_desalting | constant-volume wash, two salts |
| batch nanofiltration | 2 * | tutorials/batch/membrane/diafilter02_fouling_decline | cake fouling |
| appraisal | 1 (canonical) | tutorials/steady/economics/economics01_esterification_dcf | from sizing to cash flow |
| appraisal | 2 * | tutorials/steady/economics/economics04_building_royalty_breakeven | building, royalty, break-even |
| appraisal | 3 * | tutorials/steady/economics/economics05_books_working_capital | itemised working capital |
| appraisal | 4 * | tutorials/steady/economics/economics05b_books_with_loan | loan |
| commodity routes | 1 (canonical) * | tutorials/steady/reactors/screen01_methanol_routes | routes to one product |
| bought equipment | 1 (canonical) | tutorials/steady/heat/hxBought01_margin_and_stock | margin and stock tubes |
| bought equipment | 2 | tutorials/plant/line01_pumped_drum | bore from velocity windows and prices |
| bought equipment | 3 | tutorials/steady/rotating/compressor03_staged_design | stages and driver rating |
| ammonia converter | 1 | tutorials/steady/reactors/ammoniaReactor03_equilibriumApproach | volume from space velocity |
| ammonia converter | 2 | tutorials/steady/reactors/ammoniaReactor04_kineticSizing | volume from the rate law |
| plant layout | 1 | tutorials/plant/line01_pumped_drum | few items, one line |
| plant layout | 2 (canonical) | tutorials/plant/ammonia02_full_plant | site, zones, roads |
| project stages | 1 | tutorials/plant/ammoniaPEQ02_feasibility150bar | duties only |
| project stages | 2 | tutorials/plant/ammoniaPEQ03_basicDesign | kinetic beds, exchangers |
| project stages | 3 (canonical) | tutorials/plant/ammoniaPEQ_baseCase | the full reference plant |
| GMP building | 1 * | tutorials/steady/drying/sprayDryer07_design | one line in a building |
| GMP building | 2 (canonical) * | tutorials/batch/plant/apalutamide01_tablets | a complete building |
| batch plan | 1 (canonical) * | tutorials/batch/plant/apalutamide01_tablets | one product |
| batch plan | 2 * | tutorials/batch/plant/donepezil02_two_strengths | two products, their order |
| appraisal | 5 * | tutorials/steady/economics/economics02_irr_sweep | rate of return against an input |
| appraisal | 6 | tutorials/steady/economics/economics03_startup_years | construction, ramp-up, loan |
| tablet plants | 1 (canonical) * | tutorials/batch/plant/donepezil01_tablets | mass balance, batch plan, price |
| tablet plants | 2 * | tutorials/batch/plant/donepezil02_two_strengths | two strengths |
| tablet plants | 3 | tutorials/batch/plant/apalutamide01_tablets | dispersion route, quotes, ramp-up |
| frequency response | 1 * | tutorials/ctrl/ctrl19_freq_response_cstr | one frequency |
| frequency response | 2 (canonical) * | tutorials/ctrl/ctrl20_bode_cstr | a sweep of frequencies |
| multi-loop control | 1 (canonical) * | tutorials/ctrl/ctrl22_reactor_level_and_temperature | two loops |
| batch electrodialysis | 1 (canonical) | tutorials/batch/electrodialysis/edbatch01_constant_current | constant current, with an operator's panel |
| data reconciliation | 1 (canonical) * | tutorials/props/reconciliation/reconcile01_recycle_loop | gross error, exclusion, prior |
| relief | 1 | tutorials/props/safety/relief01_ammonia_loop_gas | gas at relieving pressure |
| relief | 2 | tutorials/props/safety/relief02_acetone_fire_case | boiling liquid in a fire |
| relief | 3 * | tutorials/plant/ammoniaPEQ03_basicDesign | valves sized on a plant |
| containment | 1 * | tutorials/plant/aceticAcid02_plant | tanks, the bund left to the student |
| containment | 2 * | tutorials/plant/ammoniaPEQ_baseCase | a bund round a tank farm |
| containment | 3 * | tutorials/plant/ammonia02_full_plant | impounding in a remote pit |
| combustion emissions | 1 | tutorials/steady/gibbs/gibbs06_thermal_nox | nitric oxide in a flue gas |
| iteration | 1 * | tutorials/steady/flash/bubbleT01_ethanol_water | one unknown, Newton |
| iteration | 2 | tutorials/steady/flowsheets/process03_recycle | one tear, three solvers |
| electrolytes against published values | 1 | tutorials/props/electrolyte/borate01_felmyWeare | published values with a tolerance |
| property estimation | 1 | tutorials/props/estimate/estimate_acetone | group contributions |
| property estimation | 2 | tutorials/props/estimate/estimate_ethanol_benzene | an alcohol and an aromatic |
| data curation | 1 | tutorials/props/curation/curate02_vle_heldout_ethanol_water | points held out of one series |
| data curation | 2 | tutorials/props/curation/curate04_nrtl_methanol_water | a second study held out |
| data consistency | 1 | tutorials/props/thermo/temperature02_engineers_ladder | a record against its own boiling point |
| data consistency | 2 | tutorials/props/compare/compare_vle_etoh_water | area and Gibbs-Duhem tests |
| recycle | 1 (canonical) | tutorials/steady/flowsheets/process03_recycle | tear and relaxation |
| recycle | 2 * | tutorials/steady/flowsheets/recycle02_dominant_eigenvalue | how fast the tear converges |
| recycle | 3 * | tutorials/steady/flowsheets/cavett01_recycle_train | several nested recycles |
| optimization | 1 (canonical) | tutorials/steady/optimisation/optim04_membrane_recovery_scaling | BFGS, shadow prices |
| optimization | 2 | tutorials/steady/optimisation/optim16_sqp_dfp_vs_bfgs | the other update formula |
| integer variables | 1 (canonical) | tutorials/steady/optimisation/optim06_integer_stages | enumeration |
| integer variables | 2 | tutorials/steady/optimisation/optim07_mads_mixed_column | one direct-search run |
| integer variables | 3 | tutorials/steady/optimisation/optim12_mads_search | a search step |
| integer variables | 4 | tutorials/steady/optimisation/optim15_column_relaxation_optim06_twin | relaxation of the first step |
| integer variables | 5 | tutorials/steady/optimisation/optim13_column_relaxation_biegler | the feed stage too |
| integer variables | 6 | tutorials/steady/optimisation/optim14_column_relaxation_mt1 | two feeds, 39 stages |
| integer variables | 7 | tutorials/steady/optimisation/optim17_integer_search_column | two integers searched together |
| expensive runs | 1 * | tutorials/steady/optimisation/optim08_bayesian_membrane | Bayesian optimization |
| expensive runs | 2 | tutorials/steady/optimisation/optim11_mads_parallel_recycle | evaluations in parallel |
| Gibbs minimization | 1 | tutorials/steady/gibbs/gibbs14_interior_point | barrier on a condensed phase |
| water analysis | 1 * | tutorials/steady/flash/analysis01_water_analysis_inlet | base case |
| water analysis | 2 | tutorials/steady/flash/analysis02_weighted_least_squares | reconciliation by weighted least squares |
