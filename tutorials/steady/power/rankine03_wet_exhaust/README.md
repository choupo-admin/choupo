# rankine03_wet_exhaust -- a condensing steam turbine

Superheated steam at 10 MPa and 773.15 K (500 degC) expands in a turbine of
isentropic efficiency 0.85 and leaves **inside the saturation dome**: the wet
exhaust of every condensing steam turbine.  The working fluid is pure water on
IAPWS-IF97.

On the saturation plateau of a pure fluid, `(T, P)` does not name a state
(the temperature is Tsat(P) for every quality), so the turbine finds its
discharge by the one state-inversion door, `flashState::specifiedFlash`: the
isentropic discharge by `(P_out, S_in)` and the real one by `(P_out, H_out)`.
Before, the search for T(S) ran on the `(T, P)` surface and a wet exhaust
failed with an IF97 "temperature below the box" refusal (the trial
temperatures fell through the dome).

## What the run gives

Hardware: `W_shaft` = -19.72 kW, eta = 0.85 on 3.6 kmol/h (64.854 kg/h).
`P_out` is the result.

* back-pressure P_out = 0.0980 bar<!--golden: kpi steamTurbine P_out *1e-5-->, Tsat = 318.55 K<!--golden: kpi steamTurbine T_out-->
* exhaust quality x = **0.8735**<!--golden: stream wetExhaust vf-->, so the liquid mass fraction is 12.7 %
* the moisture advisory fires: 12.7 % is above the 12 % default of
  `maxExhaustMoisture` (the numbers are not changed by it)
* the first law closes: the report re-flashes the published stream and finds a
  residual of 0.0000 kW on the 19.72 kW exchanged

## Hand check (IAPWS-IF97 steam tables)

Inlet 10 MPa, 773.15 K: h1 = 3373.7 kJ/kg, s1 = 6.5966 kJ/(kg K).
Work per kg: 19.72 kW / 0.018015 kg/s = 1094.6 kJ/kg, so the real exhaust is
h2 = 3373.7 - 1094.6 = 2279.1 kJ/kg and the isentropic work is
1094.6 / 0.85 = 1287.8 kJ/kg (h2s = 2085.9 kJ/kg).

At 0.1 bar (Tsat 318.96 K): hf = 191.8, hfg = 2392.1 kJ/kg, so
x2 = (2279.1 - 191.8) / 2392.1 = 0.873; the isentropic exhaust has
x2s = 0.792 (sf = 0.6492, sfg = 7.5010).  The engine's 0.0980 bar and 0.8735 are the
same state: Tsat(0.098 bar) = 318.55 K, and at the lower pressure the lever
rule on the same h2 gives the same quality to 0.1 %.

Steam-table values are read from the tables (IAPWS-IF97), not from the engine.

## Not modelled

The expansion is one adiabatic step to equilibrium wet steam: no stage
efficiency drop for moisture (Baumann), no drainage or reheat.  The advisory
names that.  A condenser fed by this stream is not part of the case (see
`rankine02_water` for the closed cycle with a dry exhaust).
