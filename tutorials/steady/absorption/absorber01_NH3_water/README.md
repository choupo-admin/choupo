# absorber01_NH3_water — the heat of absorption spoils the absorption

A gas of 100 kmol/h, 10 % ammonia in nitrogen, is washed with 150 kmol/h of water in a
countercurrent column of six ideal stages at 1 atm. Both streams enter at 25 °C. How much ammonia
does the water take?

The column recovers **67.7 %**<!--golden: kpi scrubber recovery_NH3 *100--> of the ammonia. At constant temperature it would recover 97 %.

## What to look at

* **The liquid heats up.** Each mole of ammonia that dissolves releases 34 kJ. The liquid leaves
  17.2 K<!--golden: kpi scrubber dT_rise--> hotter than it entered.
* **The temperature has a bulge.** In `reports/unitOperations/scrubber/profile.csv` it reads 308.8 K
  at the top, 317.7 K on stages 4 and 5, and 315.4 K at the bottom, where the cold gas cools the
  liquid.
* **Hot water is a poor solvent.** Ammonia is less soluble when warm, so K rises on every stage and
  the absorption factor falls. Industrial ammonia absorbers are cooled.
* **Nitrogen stays in the gas**: its K is near 85 000.

## The number to check

The isothermal estimate, by the Kremser equation with the values at the feed:

    K = H/P       = 0.990 bar / 1.01325 bar          = 0.977
    A = L/(K V)   = 150 / (0.977 × 100)              = 1.535
    recovery      = (A^7 − A)/(A^7 − 1) = (20.1 − 1.5)/(20.1 − 1) = 0.97

The run prints K = 0.9771<!--golden: kpi scrubber K_NH3--> and A = 1.535<!--golden: kpi scrubber A_NH3-->. The gap between 0.97 and 0.677<!--golden: kpi scrubber recovery_NH3--> is the heat of absorption.

## What to try

With `stages` changed to 12 the recovery stays at 67.8 %: the hot bottom of the column is already at
equilibrium. With the water doubled to 300 kmol/h (`0/solvent`) it rises to 99.6 %, and with the
water at 283.15 K instead of 298.15 K to 86.2 %. Here the cure is cold, not height.

Before it, `absorption01_CO2_water` (one stage, a sparingly soluble gas); after it,
`stripper01_NH3_water` (the reverse). Read by the EduTools chapters "Two phases in counter-current
contact" and "Stagewise absorption and stripping". The heat of solution is checked against a
published value; the column itself is not compared with a measurement.
