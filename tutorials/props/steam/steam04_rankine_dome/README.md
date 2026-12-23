# steam04_rankine_dome — the diagram a steam cycle is drawn on

The saturation curve of water is computed from the triple point to 373.9 °C, and beside it the line
that water follows in a boiler at 80 bar, from 40 °C to 620 °C. At which temperature does the boiler
boil, and how much heat goes into boiling?

At 80 bar water boils at **568.16 K**<!--golden: diag boiler Tsat_K--> (295.0 °C), and each kilogram takes **1442 kJ** to evaporate.

## What to look at

* **The dome closes.** In `saturation.csv` the heat of vaporization `h_fg` falls from 2501 kJ/kg at
  the triple point to 66 kJ/kg at 373.9 °C. At the critical point liquid and vapor are the same.
* **Three stretches in the boiler.** In `isobar.csv` the enthalpy of the liquid climbs from 175 to
  1317 kJ/kg, jumps to 2759 kJ/kg at constant temperature, and ends at 3690 kJ/kg at 620 °C. Boiling
  takes about two fifths of the total.
* **High pressure means less boiling.** At 1 atm the jump is over 2250 kJ/kg; at 80 bar, 1442. That
  is why a boiler at high pressure needs more superheat and reheat.

## The number to check

Boiling happens at constant temperature, so the heat is h_fg = T (s_g − s_f). With the two entropies
of `plateau.csv` at 568.16 K:

    h_fg = 568.16 × (5.74485 − 3.20765) = 568.16 × 2.53720 = 1441.5 kJ/kg

The column `h_fg` prints 1441.5 kJ/kg, the difference of the two enthalpies: the first and the
second law agree.

## What to try

In the operation `boiler`, with `P` changed to 40 bar, the boiling temperature falls to 523.51 K
(250.4 °C).

Before it, `phase01_water_full` (pressure against temperature); after it,
`flashSpec01_wet_steam_expansion` (a wet state from two variables). Read by the EduTools chapters
"Electricity from heat: the steam cycle" and "States of a pure fluid". The properties are
IAPWS-IF97; each run checks them against the verification tables of the release, and prints the
deviation (3×10^-9).
