# throttle01_gas_inversion — a valve keeps the enthalpy; the temperature follows the gas

`choupoProps` on nitrogen, hydrogen and carbon dioxide (SRK, vapour root, pure gases).  Each gas at
300 K passes through an insulated valve to 1 bar.  The valve does no work and exchanges no heat, so
the enthalpy is kept: `flashSpec` pair `PH` with `targetFrom` the upstream state.  The same case
sets the reversible piston beside it, finds the inversion of hydrogen and nitrogen, and asks the
reference equations of nitrogen and carbon dioxide for a second opinion.

* `up_<gas>_<bar>` (`propertyPoint`): `H_real`, `S_real` of the upstream state.
* `valve_<gas>_<bar>` (`flashSpec` PH): the outlet at 1 bar.  Five upstream pressures per gas:
  10, 20, 50, 100, 200 bar for nitrogen and hydrogen; 5, 10, 20, 30, 40 bar for carbon dioxide.
* `piston_<gas>_<bar>` (`flashSpec` PS): the reversible piston between the same pressures
  (10 bar for nitrogen and hydrogen, 5 bar for carbon dioxide: carbon dioxide reversibly expanded
  from 10 bar ends two-phase in the package).
* `inv_<gas>_<T>` (`flashSpec` PH): hydrogen and nitrogen from 100 bar at six upstream
  temperatures each; the outlet is cooler than the inlet below the inversion and warmer above it.
* `refN2_*`, `refCO2_*` (`referenceEoS`, Span 2000 and Span and Wagner 1996): `h` of the upstream
  state (nitrogen at 200 bar, carbon dioxide at 20 bar) and of the 1 bar isobar on a short grid, so
  the EduTool finds the temperature at which the reference equation returns the same enthalpy.

## The lesson

1. Nitrogen at 200 bar leaves at **271.83 K**<!--golden: diag valve_N2_200 T--> and carbon dioxide
   at 20 bar at **277.86 K**<!--golden: diag valve_CO2_20 T-->: both cool.  Hydrogen at 200 bar
   leaves at **305.31 K**<!--golden: diag valve_H2_200 T-->: it warms.  An ideal gas does not
   change (its enthalpy depends on temperature alone: a statement of the page, not a run).
2. The cooling a student expects belongs to the piston: nitrogen expanded reversibly from 10 bar
   leaves at **155.80 K**<!--golden: diag piston_N2_10 T-->, the valve at 10 bar far above it.
3. The coefficient `(T_out - T_in)/(P_out - P_in)` is a finite difference of two rows, formed by the
   page; the engine evaluates none.
4. Carbon dioxide at 40 bar leaves at **247.71 K**<!--golden: diag valve_CO2_40 T-->; at larger
   pressures the outlet approaches the sublimation temperature, which the package does not describe.

## What to try

Read the rows of `expected`: `T` of every `valve_*`, `inv_*` and `piston_*` row, `S` of the
`valve_*` rows against `S_real` of the `up_*` rows (the entropy generated), and the `h` of the
`ref*` rows.  The EduTool `thermo-experiments` (Experiment 3) runs this case live.

## Limits

Sign and size are those of the cubic equation in use; the reference equations are a second route
for nitrogen and carbon dioxide only.  Kinetic energy of the jet neglected.  The ideal-gas heat
capacity of the records is fitted over 250 to 1500 K; the reversible search visits lower
temperatures and the run announces that as a trial advisory.
