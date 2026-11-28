# adiabaticFlash05_if97_trace_compressor — a compressor downstream of the trace vapour

The letdown of `adiabaticFlash04_if97_trace_letdown` (IF97 water, 1e-5 mole
fraction of methanol, 450 K, 20 bar to 1 bar) with a compressor on its vapour
(`W_shaft 5 kW`, `eta 0.75`).  The vapour leaves the flash at **372.7554 K**,
1 bar, and the compressor delivers it at **421.28 K**, 1.488 bar, the global
energy balance closed (5 kW shaft in, residual 2e-5 kW).  Figures are the
case's `expected` rows.

## The lesson

1. The vapour of a mixture with a trace sits 4e-4 K under the pure fluid's
   saturation temperature, so at (T, P) alone it is beyond the saturation band
   and would be priced as liquid.  The stream functions price it at its water
   partial pressure (`pureFluidPhasePressure`, see
   `adiabaticFlash04_if97_trace_letdown`).
2. A unit that HOLDS the vapour phase (the compressor's enthalpy and entropy at
   the inlet) must use the same rule.  Before, it priced the phase at (T, P)
   and failed with "IF97: temperature below the IF97 box" at the isentropic
   search.  The phase-holding `H_real`/`S_real`, the gas transport properties
   and the density now take the same partial-pressure rule; every other state
   is priced as before.

## What to try

Change `W_shaft` to a larger value and watch the outlet leave the trace
window; the mirror case (a liquid with a less volatile trace) is not handled
and is registered as open (Theory Guide, `sec:pure-fluid-trace-vapour`).
