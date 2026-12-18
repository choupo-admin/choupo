# shortcut03_c6c7_34kPa -- the Fenske-Underwood-Gilliland shortcut of the column37 separation

The cyclohexane / n-heptane feed of `column37_yanagi_efficiency_fullMESH` (25 kmol/h equimolar liquid at
320 K, 34 kPa; the FRI system of Yanagi & Sakata 1982) cut by the FUG shortcut (`shortcutColumn`) instead of
the full MESH.  The ONE declared difference from column37 is the method: the keys, pressure and operating
reflux (R = 5, `refluxRatio 5;`) are column37's, and the recoveries are what column37's full MESH delivered
(0.8954 of the cyclohexane and 0.1046 of the n-heptane to the distillate: x_D = 0.89538, D = B = 12.5 kmol/h).

## Key results (run 2026-12-16)

| quantity | value |
|---|---|
| N_min (Fenske, total reflux) | 6.81 |
| R_min (Underwood, theta = 1.305) | 1.590 |
| R / R_min | 3.14 |
| N (Gilliland, at R = 5) | 8.88 theoretical stages |
| feed stage (Kirkbride) | 4.44 from the top |
| alpha(LK/HK) at the feed bubble point (328.86 K) | 1.879 |
| mass closure / element closure | 100.000 % / 0.0000 % |

Compare column37: 11 stages (10 trays + reboiler) at Murphree efficiencies 0.71-0.91 (mean 0.80), feed on
stage 6.  The shortcut asks for 8.9 theoretical stages; the 11 physical stages of column37 are 8.9 only if the
overall efficiency is about 0.8 -- the order of the mean E_MV, no more: constant alpha at the feed bubble
point, sharp split, and Gilliland's correlation are each a few-percent approximation.

## What it does not do

Constant relative volatility at one temperature (the column's range is 323-336 K); the recoveries are the
full MESH's, so this is a consistency check of the shortcut against the rigorous column, not an independent
design; no tray efficiency, no hydraulics.

## Sources

Feed, pressure, reflux: column37 (assumed there, no source).  Antoine/ideal-gas thermodynamics as column37.
FUG: Fenske 1932, Underwood 1948, Gilliland 1940 (Theory Guide, shortcut column).
