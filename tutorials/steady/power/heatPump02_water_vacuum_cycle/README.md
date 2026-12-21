# heatPump02_water_vacuum_cycle -- water as the refrigerant at vacuum, and the price of lifting a liquid

The four devices of `heatPump01_ammonia_cycle` with **water** on IAPWS-IF97 (`pureFluids { water { method IF97; } }`) between
5 degC (278.15 K) and 40 degC (313.15 K): an **expansion valve**, an **evaporator** (a `phaseChanger` to saturated vapour), an adiabatic
**compressor** (`P_out`, isentropic efficiency 0.75) and a **condenser** (a `phaseChanger` to saturated liquid), 3.6 kmol/h = 0.018 kg/s,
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

* cold picked up in the evaporator **+42.201 kW**<!--golden: kpi evaporator Q_kW--> at 278.15 K
* compressor shaft work **8.6513 kW**<!--golden: kpi compressor W_shaft_kW-->, outlet **529.62 K**<!--golden: kpi compressor T_out-->
  (isentropic 468.27 K<!--golden: kpi compressor T_out_isen-->)
* condenser duty **-50.852 kW**<!--golden: kpi condenser Q_kW--> at 313.15 K
* first law of the loop: W + Q_evaporator + Q_condenser = 0, the engine's residual 2.6e-12 kW (`globalEnergyBoundary`)
* vapour fraction after the valve **0.058866**<!--golden: kpi expansionValve vf--> (the enthalpy is kept; 6 % of the liquid flashes)
* the pump: **0.15643 W**<!--golden: kpi liquidPump W_shaft--> for the same 0.018 kg/s across the same two pressures: the compressor's work is
  55 310 times that (page arithmetic, the ratio of two engine powers)
* the motive boiler: **47.275 kW**<!--golden: kpi motiveBoiler Q_kW--> for 0.018 kg/s of steam at 8 bar and 453.15 K<!--golden: kpi motiveBoiler T_out-->
  (2 624 kJ/kg of motive steam, page arithmetic)
* COP of cooling (page arithmetic, one function, the engine prints no COP): 42.201 / 8.6513 = 4.878, against the Carnot value 278.15 / 35 = 7.947
  between the two saturation temperatures

The mass balance of the loop reads NOT_APPLICABLE, reason CLOSED_CYCLE (as `rankine05`); the second law holds in every unit.

## Hand check

Evaporator duty from the saturation rows of IAPWS-IF97: m (h_V(278.15 K) - h_L(313.15 K)) = 0.018015 kg/s (2 510 071.7 - 167 541.0) J/kg
= 42.2007 kW (molar mass 18.015 kg/kmol of the water record); the engine prints 42.2007 kW, equal to 1e-6 relative (an `anchor` row of `expected`).  The property surface itself is held by `steam01_if97_verification` against the release's printed tables.
No experimental anchor is claimed for the cycle (MinMax: the model family's anchor is the release's publication).

## What the run does not say

Water at vacuum needs a very large volume of vapour per kilowatt of cold, which is why the compressor of this machine is large in practice and
the steam jet is the usual vacuum device; the case shows the work and the temperatures, not the machine's size.  The run has no approach
temperature, no pressure drop and no motor loss.
