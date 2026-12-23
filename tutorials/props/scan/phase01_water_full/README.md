# phase01_water_full — ice, water and steam on one map

At which pressures and temperatures is water solid, liquid or vapor? The case draws the three lines
where two phases coexist (liquid-vapor, solid-vapor, solid-liquid), from the vapor pressure of
water, its heat of fusion and the densities of ice and liquid.

The three lines meet at the **triple point, 273.16 K and 611.7 Pa**. The liquid-vapor line ends at
the critical point, 647.1 K<!--golden: diag pd Tc--> and 220.6 bar<!--golden: diag pd Pc_bar-->.

## What to look at

* **No liquid below 611.7 Pa.** Under the triple pressure, ice heated at constant pressure turns
  straight into vapor. Freeze drying works there.
* **The melting line leans to the left.** In `phase.csv` (rows `fusion`) ice melts at 269.93 K under
  357 bar. Ice takes more room than water, so pressure favors the liquid.
* **The melting line is almost vertical.** It takes more than 100 bar to move the melting point by 1
  K, because two condensed phases differ little in volume.
* **The boiling line stops.** Above the critical point there is no boundary between liquid and gas.

## The number to check

The Clausius-Clapeyron equation gives the heat of sublimation from two points of the `sublimation`
line, 89.95 Pa at 251.70 K and 611.66 Pa at 273.16 K:

    L = R ln(P2/P1) / (1/T1 − 1/T2)
      = 8.3145 × ln(611.66/89.95) / (1/251.70 − 1/273.16)
      = 8.3145 × 1.917 / 3.122×10^-4 = 51.1 kJ/mol

The log prints a heat of fusion of 6.00 kJ/mol at 273.16 K. The difference, 45.1 kJ/mol, is the heat
of vaporization of cold water: sublimation is melting plus boiling.

## What to try

In `constant/thermoPhysPropDict`, with `water` changed to `CO2`, the map ends at 304.1 K and 73.8
bar, and only the liquid-vapor line is drawn, because the record of CO2 declares no solid.

First case of pure-fluid states; `steam04_rankine_dome` follows with the temperature-entropy
diagram. Read by the EduTools chapters "States of a pure fluid" and "Freeze drying: where the vapor
goes".
