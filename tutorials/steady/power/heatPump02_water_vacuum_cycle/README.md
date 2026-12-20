# heatPump02_water_vacuum_cycle -- water as the refrigerant at vacuum, and the price of lifting a liquid

The four devices of `heatPump01_ammonia_cycle` with **water** on IAPWS-IF97 (`pureFluids { water { method IF97; } }`) between
5 degC (278.15 K) and 40 degC (313.15 K): an **expansion valve**, an **evaporator** (a `phaseChanger` to saturated vapour), an adiabatic
**compressor** (`P_out`, isentropic efficiency 0.75) and a **condenser** (a `phaseChanger` to saturated liquid), the loop circulating **1 kg/s** (the feeds are `componentMassFlows`, 3600 kg/h),
the liquid as the tear (Wegstein, q = 0).  The evaporator runs under vacuum: the two pressures, 872.5748611 Pa and 7384.427487 Pa, are the
saturation pressures of the two temperatures, taken from a `steamTables` saturation operation (IAPWS-IF97, release R7-97(2012)) and typed with
their printed digits.  The work and both duties are RESULTS.

Two separate lines stand beside the loop and take no part in it:

* **`liquidPump`**, an open pump (`type pump`, `P_out` the condensing pressure, `eta 0.75`) on the SAME mass of liquid water (feed `coldLiquid`,
  278 K, at the evaporating pressure).  It is the engine's price of lifting a LIQUID across the two pressures the compressor lifts a VAPOUR
  across, the fact behind absorption cooling.  The feed is 0.15 K below the saturation temperature of its pressure, so that it is a liquid
  by declaration and not on the saturation curve.
* **`motiveBoiler`**, a `phaseChanger` on liquid at the condensing temperature (feed `boilerFeed`, 8 bar) to steam at 8 bar and 453.15 K
  (`superheat` over the saturation temperature of 8 bar).  The state is the motive steam of the steam ejector of the Laval chapter
  (`laval-nozzle`, step "The steam ejector"); the duty per kilogram is the heat a steam jet spends per kilogram of motive steam.

**Read by** the EduTool chapter `cold-from-heat` (C776 slice B1, "Cold from heat", live): it runs this case once, reads the cold, the compressor,
the pump and the boiler from its rows, and sets the compressor against the pump.  The valve `P`, the compressor `P_out` and the pump `P_out` each
stand alone on a line of `system/flowsheetDict`.

## What the run gives

* cold picked up in the evaporator **+2342.5 kW**<!--golden: kpi evaporator Q_kW--> at 278.15 K
* compressor shaft work **480.23 kW**<!--golden: kpi compressor W_shaft_kW-->, outlet **529.62 K**<!--golden: kpi compressor T_out-->
  (isentropic 468.27 K<!--golden: kpi compressor T_out_isen-->)
* condenser duty **-2822.8 kW**<!--golden: kpi condenser Q_kW--> at 313.15 K
* first law of the loop: W + Q_evaporator + Q_condenser = 0, zero to the printed digits (the engine's `globalEnergyBoundary` residual is 1.4e-10 kW against 8270 kW exchanged)
* vapour fraction after the valve **0.058866**<!--golden: kpi expansionValve vf--> (the enthalpy is kept; 6 % of the liquid flashes)
* the pump: **8.683 W**<!--golden: kpi liquidPump W_shaft--> for the same 1 kg/s across the same two pressures: the compressor's work is
  55 310 times that, unchanged by the rescale (page arithmetic, the ratio of two engine powers)
* the motive boiler: **2624.2 kW**<!--golden: kpi motiveBoiler Q_kW--> for 1 kg/s of steam at 8 bar and 453.15 K<!--golden: kpi motiveBoiler T_out-->
  (2 624 kJ/kg of motive steam, page arithmetic)
* COP of cooling (page arithmetic, one function, the engine prints no COP): 2342.5 / 480.23 = 4.878, against the Carnot value 278.15 / 35 = 7.947
  between the two saturation temperatures

The mass balance of the loop reads NOT_APPLICABLE, reason CLOSED_CYCLE (as `rankine05`); the second law holds in every unit.

## Hand check

Evaporator duty from the saturation rows of IAPWS-IF97: m (h_V(278.15 K) - h_L(313.15 K)) = 1 kg/s (2 510 071.7 - 167 541.0) J/kg
= 2342.531 kW (the molar mass does not enter); the engine prints 2342.531 kW, equal to 1e-6 relative (an `anchor` row of `expected`).  The property surface itself is held by `steam01_if97_verification` against the release's printed tables.
No experimental anchor is claimed for the cycle (MinMax: the model family's anchor is the release's publication).

## The rescale to 1 kg/s (C1010 S1a-1) and what moved

The case first circulated 1 mol/s (0.018015 kg/s).  The feeds are now `componentMassFlows` 3600 kg/h.  Every golden row of `expected` falls in
one of three sets, held by `gui/tests/heatPumpScaleGoldens.test.ts` against the rows as they were
(`gui/tests/fixtures/c1010_heatpump_goldens_before.json`):

* **equal** (66 rows, to 1e-9 relative; intensive): the eight stream temperatures; the compressor's `P_in`, `P_out`, `T_in`, `T_out`, `T_out_isen`,
  `dS_gen` (molar), `dT`, `dT_isen`, `eta_isen`, `ratio`; the condenser's, evaporator's and boiler's `P`, `T_in`, `T_out`, `Tsat`, `vf_in`, `vf_out`;
  the valve's `P_in`, `P_out`, `T_in`, `T_out`, `dP`, `dT`, `rho_in`, `rho_out`, `rho_L_out`, `rho_V_out`, `vf`, `volumeRatio`, `x_mass_out`; the pump's
  `P_in`, `P_out`, `T_in`, `T_out`, `dP`, `dT`, `eta`, `head_m`, `v_molar_liq`; `noBoundary`; the utility temperatures; the two `liquidDensity` sources.
  The COP, the Carnot value and the pump-to-compressor ratio are unchanged.
* **scaled by the mass factor 1/0.018015 = 55.5093** (51 rows, to 1e-6 relative; extensive): the stream `F` of the eight streams (now 0.0555093 kmol/s);
  the `F`, duties and powers of every unit (`W_isen`, `W_shaft`, `Q`, `Q_kW`, `Q_latent_kW`, `Q_sensible_kW` of the condenser and boiler, `W_hydraulic`);
  the valve's `Q_in`, `Q_out`, `massFlow` (0.018015 to 1); the `boundary global` rows `H_feeds_kW`, `Q_boundary_kW`, `H_products_kW`, `residual_denom_kW`,
  `W_shaft_kW`; the utility duties and costs of the condenser, evaporator, boiler and compressor.  The evaporator `Q_kW` anchor row was re-derived by
  hand (above), not scaled.
* **round-off or new** (1 + 4 rows): the evaporator's `Q_sensible_kW` (-1.4e-14 to 0.0 kW, round-off); and four NEW rows, the pump's electricity
  utility line (`utility liquidPump power.electricity`: duty 0.00914 kW, T, kg/s, cost per hour), which the run does not carry at 1 mol/s
  and carries at 1 kg/s.

The compressor's `dS_gen` view column (once labelled W/K) is gone from `system/postDict`: the KPI is per mole, and the entropy the compressor
makes is one quantity with one home, the entropy ledger.

## What the run does not say

Water at vacuum needs a very large volume of vapour per kilowatt of cold, which is why the compressor of this machine is large in practice and
the steam jet is the usual vacuum device.  The run prints the mass flow through the valve (**1 kg/s**<!--golden: kpi expansionValve massFlow-->) and the
density of the saturated vapour at the evaporating pressure (**0.0068019 kg/m3**<!--golden: kpi expansionValve rho_V_out-->); no printed row gives the
volume flow at the compressor suction (request E2: an inlet volume flow on the compressor), so this README states no volume flow.  The run has no approach
temperature, no pressure drop and no motor loss.
