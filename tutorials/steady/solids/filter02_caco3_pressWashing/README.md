# filter02_caco3_pressWashing — the working day of a filter press

A plate-and-frame press with 17.46 m² filters a slurry of calcium carbonate at 338 kPa. Each cycle collects 3.37
m³ of filtrate, washes the cake with a tenth of that volume and then takes 20 min to open, empty and close. How
long is a cycle?

**27.7 min**, of which filtration takes 4.5 min and washing 3.2 min. The rest is cleaning.

## What to look at

* **The cake resists more than the cloth.** The filtration time has a part that grows with the square of the
  volume (the cake, 214 s) and a part in proportion to it (the cloth, 54 s).
* **Washing is slow.** The wash water is ten times less than the filtrate and takes almost as long. It crosses
  the whole cake through half the area, so it runs at a quarter of the final filtration rate.
* **Cleaning rules the day.** It takes 72 % of the cycle. One press treats the declared flow with nothing to
  spare: 0.998<!--golden: kpi press pressesRequired--> presses are needed.

## The number to check

The log gives the two constants of the filtration law, K = 37.72 s/m^6 and B = 16.01 s/m³. With V = 3.37 m³:

    filtration   37.72 × 3.37²/2 + 16.01 × 3.37  = 214.2 + 54.0 = 268.2 s
    final rate   1 / (37.72 × 3.37 + 16.01)      = 6.986×10^-3 m3/s
    washing      0.337 / (6.986×10^-3 / 4)       = 193.0 s
    cycle        268.2 + 193.0 + 1200            = 1661 s = 27.7 min

The run prints 268.2 s, 193.0 s and 1661 s. The textbook example gives 269.7 s<!--golden: kpi press filtrationTime_s-->, 194.0 s<!--golden: kpi press washTime_s--> and 27.73 min.

## What to try

With `cleaningTime` changed to 5 min the cycle falls to 12.7 min and less than half a press (0.46) is enough.
With 2.00 m³ of filtrate per cycle the filtration takes 107 s, but 1.40 presses are needed: short cycles spend
their time on cleaning.

First case of press filtration; `filter04_leafFilter_sameAsFiltrateWash` follows, where the wash takes the path
of the filtrate. Read by the EduTools chapter "Cake filtration: the filter-press cycle". Compared with the
worked Examples 24.2-1 to 24.2-3 of Geankoplis, Hersel and Lepek (5th ed.) and within 1 % of all five printed
results; the small gap is the viscosity of water. This checks the calculation, since the resistances of cake and
cloth are those of the same example.
