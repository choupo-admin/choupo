# tank01_two_feeds -- one tank, two feeds, one outlet

The smallest posed process problem: one `mixer` with two inlets and one
outlet, water + ethanol.  Feed A is water, 1.0 kmol/h at 300 K; feed B is
0.6 kmol/h ethanol + 0.4 kmol/h water at 340 K; both at 1.013 bar.  The
golden: the outlet carries **2.0 kmol/h**<!--golden: stream outlet F *3600-->
(0.3 ethanol, 0.7 water by mole) at **323.45 K**<!--golden: stream outlet T-->.

## What it teaches

1. **A boundary and its streams.**  The tank is the boundary; `feedA`, `feedB`
   and `outlet` are the streams that cross it.  A stream is its component flows
   plus two variables (here T and P).
2. **Balances at steady state.**  Total mass (52.86 kg/h in and out), each
   component, and each element (C 1.2, H 6.4, O 2.0 kmol-atom/h in and out)
   close to 100 %: see `reports/balances/`.
3. **The energy balance of the same boundary.**  No heat, no shaft work:
   H_in = H_out = -156.22 kW, and the outlet temperature is the one that makes
   it so (the log's `specifiedFlash PH` lines solve it).
4. **The second law.**  `entropyBalance_byUnit.csv` reports S_gen = 1.36 W/K > 0
   for the mixing of two streams at different temperatures and compositions: it
   holds.
5. **What a posed problem needs.**  The engine refuses the case when
   `0/outlet` is absent (the 0/ completeness check), and every feed must be
   fixed by its component flows and two variables.

## Hypotheses (read them)

* **The liquid is ideal** (`activityModel ideal;`, `constant/thermoPhysPropDict`):
  water and ethanol in fact release heat when they mix, and this run does NOT
  carry it.  H_in = H_out fixes the outlet temperature with the heat of mixing
  H^E = 0, so the real outlet is warmer.  Choosing NRTL would not add it: the
  engine includes H^E only when every pair of the activity model carries
  `calorimetricFit true;` and the catalogue's ethanol + water pair does not
  (it was not refitted to heats of mixing).  The log says so once: "H^E: omitted, 0 ... the heat of mixing is an
  announced omission".
* The mixer merges its liquid inlets into one apparent liquid and solves no
  phase split; water + ethanol is fully miscible, so none is needed.
* The log's ethanol vapour-pressure extrapolation warning comes from the
  internal T-x-y diagnostic sweep, not from the operating point (322.57 K).

## What to try

Move feed B to 300 K: the outlet temperature follows the flow-weighted
enthalpy.  Delete `0/outlet`: the run is refused before the solve.  The
dynamic twin of this tank is `ctrl24_tank_two_feeds_step`.
