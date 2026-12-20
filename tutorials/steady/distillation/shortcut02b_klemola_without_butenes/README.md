# shortcut02b_klemola_without_butenes -- the FUG shortcut of the Klemola C4 cut, three butenes removed

The witness of `shortcut02_klemola_c4_splitter` (which is refused).  **Named change:** 1-butene, isobutene and
trans-2-butene are deleted from the component list and the feed (2.335548 of 452.710957 kmol/h, 0.52 %).  The other
six molar flows are kept unchanged -- not renormalised -- so the keys' flows, and with them column14's recoveries
(0.99027894 / 5.2512e-05), are exactly those of shortcut02; the feed total is 450.375409 kmol/h.  Pressure,
feed temperature (329.5214 K), UNIFAC + SRK thermodynamics, keys and `refluxRatio 11.440296;` are column14's.

## Key results (run 2026-12-19)

| quantity | value |
|---|---|
| N_min (Fenske, total reflux) | 52.42 |
| R_min (Underwood, theta = 1.204) | 9.921 |
| R / R_min | 1.153 |
| N (Gilliland, at R = 11.44) | 113.06 theoretical stages |
| feed stage (Kirkbride) | 97.24 from the top |
| alpha(LK/HK) at the feed bubble point (329.26 K) | 1.3181 |
| condenser / reboiler duty | 8498 / 8273 kW |
| mass closure / element closure | 100.000 % / 0.0000 % |

Compare column14: 74 real trays + reboiler at E_MV = 1.191 (about 88 theoretical-equivalent), feed on stage 37.
The shortcut asks for 113 theoretical stages with the feed on stage 97: constant alpha at one temperature on a
close-boiling pair at R/R_min = 1.15 sits on the steep part of Gilliland's curve, so N is very sensitive to R_min
and the number is an order-of-magnitude check, not a design.

## What it does not do

Constant relative volatility at the feed bubble point; the butenes are absent (named change); the recoveries are the
full MESH's of the column WITH butenes, so this is a consistency check, not an independent design; no efficiency,
no hydraulics, no subcooled reflux.

## Sources

Column14 (Klemola and Ilme, IECR 35 (1996) 4579, Table 2).  FUG: Fenske 1932, Underwood 1948, Gilliland 1940
(Theory Guide, shortcut column).
