# coolingTower01_merkel — how cold can a cooling tower make the water?

Water at 45 °C (1802 kg/h) returns from a condenser and falls through a packing against air at 25 °C
with 0.0129 kg of water per kg of dry gas. The size of the packing is given by its Merkel number,
1.5. At what temperature does the water leave, and how much of it is lost?

The water leaves at **300.9 K**<!--golden: kpi tower01 T_water_out--> (27.7 °C), and 2.4 %<!--golden: kpi tower01 evaporation_pct_of_L--> of it evaporates.

## What to look at

* **The floor is the wet bulb.** The air could cool the water at most to its wet-bulb temperature,
  293.0 K<!--golden: kpi tower01 T_wb_in-->. The water stops 7.8 K<!--golden: kpi tower01 approach_K--> above; that distance, the approach, is what a larger tower buys.
* **Evaporation does the cooling.** The air only warms from 25 to 34.5 °C, but its water content
  almost triples, from 0.0129 to 0.0368 kg/kg<!--golden: kpi tower01 Y_out-->.
* **Four points are enough.** The Merkel number is an integral over the driving force. The
  four-point hand method (Chebyshev) gives 1.5000<!--golden: kpi tower01 merkelNumber_chebyshev4-->, the same as the fine integration.

## The number to check

Two balances with the values of the result block (0.5004 kg/s of water, 0.5058 kg/s of dry gas):

    heat         0.5004 × 4.18 × (318.15 − 300.87)  = 36.1 kW
    evaporation  0.5058 × (0.03677 − 0.01286)       = 0.0121 kg/s

The run prints 36.1 kW<!--golden: kpi tower01 Q_kW--> and 0.0121 kg/s<!--golden: kpi tower01 evaporation_kg_s-->.

## What to try

With `merkelNumber` changed to 3.0, twice the packing, the water leaves at 297.5 K: the approach
only falls from 7.8 to 4.5 K. With 2.0 kmol/h of water in the air instead of 1.3, a humid day, the
wet bulb rises to 297.6 K and the water leaves at 303.1 K.

Only case of its family. Read by the EduTools chapter "Cooling towers (Merkel)". The dry gas is
nitrogen in place of air. Merkel's method takes the water flow as constant inside the tower and the
exit air as saturated; no measured tower is compared.
