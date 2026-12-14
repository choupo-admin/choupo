# rankine05_condensing_cycle -- a closed condensing Rankine cycle, the turbine given its exhaust pressure

The textbook steam power cycle on pure water (IAPWS-IF97), four devices, loop
closed on the condensate: `feedPump` (80 bar, eta 0.80) -> `boiler` (to 500 degC)
-> `steamTurbine` (**`P_out` 0.1 bar**, eta 0.85) -> `condenser` (to saturated
liquid).  3.6 kmol/h = 64.85 kg/h of water.

`rankine02_water` gives the turbine its *work* (`W_shaft`, exhaust pressure is
then the result: 8.59 bar, dry).  A steam-cycle design starts the other way
round -- from the pressure of the condenser the turbine exhausts into -- so the
turbine takes **exactly one** of `W_shaft` and `P_out` (the compressor's
contract; both, or neither, is refused by name; `P_out` at or above the inlet
pressure is refused: "a compression is a compressor").  With `P_out` there is no
outer Newton: the isentropic state at (`P_out`, s_in) is one resolution on the
steam-table surface, `w_real = eta (h_isen - h_in)`, and `W_shaft` is the result.
The exhaust is inside the dome and is resolved by the same door as in
`rankine03_wet_exhaust`.

## What the run gives

* boiler duty Q = **57.60 kW**<!--golden: kpi boiler Q_kW-->
* condenser duty Q = **-38.35 kW**<!--golden: kpi condenser Q_kW-->
* turbine work 19.435 kW<!--golden: kpi steamTurbine W_gen_kW-->, pump work 0.1818 kW<!--golden: kpi feedPump W_shaft_kW-->
* exhaust quality x = **0.8899**<!--golden: stream wetExhaust vf-->, so 11 % of the exhaust mass is liquid (a moisture advisory fires above 12 %: not here)
* thermal efficiency (W_turbine - W_pump) / Q_boiler = (19.435 - 0.1818) / 57.602 = **33.42 %**
* cycle energy residual 0.0000 kW (report `globalEnergyBoundary`); mass and element closures 0 (`massBalance_byUnit`, `elementBalance`); second law: 4 units hold (`reports/laws`).

## Hand check (steam tables)

Values from the printed tables of Cengel & Boles, *Thermodynamics: An Engineering
Approach*, Tables A-5 (saturated water, pressure table) and A-6 (superheated
water), which are generated from the IAPWS formulation; the engine prices water
on IAPWS-IF97, so the two agree to the rounding of the printed five digits.

Inlet 8 MPa, 500 degC: h1 = 3399.5 kJ/kg, s1 = 6.7266 kJ/(kg K).  At 0.1 bar
(Tsat 45.81 degC): hf = 191.81, hfg = 2392.1 kJ/kg, sf = 0.6492,
sfg = 7.4996 kJ/(kg K).

* isentropic quality x_s = (6.7266 - 0.6492) / 7.4996 = 0.8104, h_s = 191.81 + 0.8104 x 2392.1 = 2130.3 kJ/kg
* w_isen = 1269.2 kJ/kg, w_real = 0.85 x 1269.2 = 1078.8 kJ/kg
* W_turbine = 1078.8 x 0.018015 kg/s = **19.435 kW** (engine 19.435 kW)
* h2 = 3399.5 - 1078.8 = 2320.7 kJ/kg, x = (2320.7 - 191.81) / 2392.1 = **0.8900** (engine 0.8899)
* condenser Q = x hfg m = 0.8900 x 2392.1 x 0.018015 = 38.35 kW (engine 38.349 kW)

The differences are at the rounding of the printed tables (five digits).  The
steam-table values are read from the tables, not from the engine; the two
`anchor` rows of `expected` carry them.

A draft run of the same cycle with `W_shaft` set to the work found here gives
the same cycle (boiler 57.6065 kW, condenser -38.3482 kW at the 0.0997 bar that
`W_shaft` happened to land on); the 0.0003 bar difference in the back-pressure
accounts for the 0.004 kW difference.
