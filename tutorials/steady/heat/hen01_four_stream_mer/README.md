# hen01_four_stream_mer — the network that meets the targets

The four streams of `pinch01_four_stream_classic` (H1 150 → 60 °C at CP 2 kW/K,
H2 90 → 60 °C at CP 8, C1 20 → 125 °C at CP 2.5, C2 25 → 100 °C at CP 3; the
synthetic constant-cp fluid, ΔT_min = 20 K) wired as a **network**: four
counter-current `heatExchanger` units (one declared `U`), two heaters, one
cooler, a splitter and a mixer.  Above the pinch H1 meets C1 (CP rule: 2 ≤ 2.5);
below it both cold streams reach the pinch and only H2 (CP 8) satisfies the rule
against both, so H2 is **split**, one branch per cold stream; C2's first part is
served by H1 away from the pinch and H1's last part goes to the cooler.

The areas, the three utility duties and the split are **solved**, not typed:
`system/outerDict` is a `designSpec` with eight unknowns and eight terminal
temperatures of the hand design.  The values in `system/flowsheetDict` are the
start (a poor start can land the Newton step on another solution: this is why
they are the previous solve).

## What the run shows

* The pinch pass reads the exchangers as heat already recovered, so what it
  compares with the targets is the utility units.  Current heating
  **107.5 kW**<!--golden: kpi pinch Q_heat_current_kW--> against a target of
  **107.5 kW**<!--golden: kpi pinch Q_H_min_kW-->; current cooling
  **40 kW**<!--golden: kpi pinch Q_cool_current_kW--> against
  **40 kW**<!--golden: kpi pinch Q_C_min_kW-->.  The pass reports the same pinch as
  on the unintegrated problem, hot **363.15 K**<!--golden: kpi pinch T_pinch_hot_K-->
  / cold **343.15 K**<!--golden: kpi pinch T_pinch_cold_K-->.  The two differ in the
  fifth digit because the case's enthalpy datum is synthetic (the heater's
  liquid enthalpy is not exactly linear in T).
* **Energy closure** is gated: the case-local fluid carries a declared (synthetic)
  formation datum so that the energy balance of every unit closes; the laws line
  says `energy=HOLDS`.
* The heat recovered by the four exchangers is 380 kW; the unintegrated problem
  bought 487.5 kW of heating.
* Seven heat-transfer units: the smallest number for this problem
  (N − 1 above the pinch, N − 1 below: 3 + 4).

## Try

Open `reports/pinch/candidateMatches.csv`: the candidate table of the pass lists
the pairs the network chose; the class line of the pass counts the pinch several
times (the network's segments break at the same temperature) — the targets are those
of one pinch.  Then see `hen02_cross_pinch`, where one match is moved,
and `hen03_area_optimisation`, where the cost chooses the areas.
