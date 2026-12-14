# rankine05_condensing_cycle -- a condensing Rankine cycle with the turbine on P_out

`rankine02_water`'s loop (pump, boiler, turbine, condenser; pure water on
IAPWS-IF97, 80 bar / 773.15 K, pump eta 0.80) with the **turbine written the
way the plant owner states it**: `P_out 0.1 bar; eta 0.85;`.  The condenser
pressure is the specification and the shaft work is the result, a local
closed-form inversion (no DesignSpec, no outer loop): the isentropic state at
`(P_out, s_in)`, `h_out = h_in - eta (h_in - h_s)`, the exhaust at `(P_out, h_out)`.
`W_shaft` and `P_out` together, or neither, are refused by name.

## What the run gives

* turbine shaft work **-19.435 kW**<!--golden: kpi steamTurbine W_gen_kW--> extracted, exhaust quality 0.8899, 11 % moisture (below the 12 % advisory)
* boiler duty **57.602 kW**<!--golden: kpi boiler Q_kW-->, condenser duty **-38.349 kW**<!--golden: kpi condenser Q_kW-->, pump 0.182 kW
* thermal efficiency (19.435 - 0.182)/57.602 = 33.4 %; mass and energy residual 0

## Hand check (IAPWS-IF97 steam tables)

m = 3.6 kmol/h = 0.018015 kg/s.  Inlet (8 MPa, 500 degC): h = 3399.5 kJ/kg,
s = 6.7240 kJ/(kg K).  At 10 kPa: sf = 0.6492, sfg = 7.4996 kJ/(kg K), hf = 191.81,
hfg = 2392.1 kJ/kg.  x_s = (6.7240 - 0.6492)/7.4996 = 0.8100, h_s = 2129.4;
h_out = 3399.5 - 0.85 (3399.5 - 2129.4) = 2319.9 kJ/kg; x = 0.8896.
W = 0.018015 (2319.9 - 3399.5) = -19.45 kW (engine -19.435, 0.08 %);
Q_condenser = 0.018015 (191.81 - 2319.9) = -38.34 kW (engine -38.349, 0.02 %).
Source: Wagner and Kruse, Properties of Water and Steam (Springer, 1998) /
IAPWS-IF97 (IAPWS R7-97(2012)).  The three `anchor` rows of `expected` carry
these hand values; steam-table values are read from the tables, not the engine.
