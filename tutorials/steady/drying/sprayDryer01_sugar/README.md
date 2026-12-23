# sprayDryer01_sugar — a drop dries in tenths of a second

A solution with 40 % sugar (100 kg/h, 25 °C) is thrown from a disc turning at 20 000 rpm into a
chamber 5 m high, with 50 kmol/h of dry air at 200 °C. How large are the drops, how long do they
take to dry, and how wet is the powder?

The powder leaves with **1.52 % moisture**<!--golden: kpi dryer moisture_pct_wb-->, on a wet basis. The drops (74 µm<!--golden: kpi dryer d_droplet_micron-->) lose their free water
in 0.12 s<!--golden: kpi dryer t_constant_rate--> and stay 6.5 s<!--golden: kpi dryer residenceTime--> in the chamber.

## What to look at

* **Small drops are fast.** At this size the heat-transfer coefficient is near 1000 W/(m² K),
  because the film around a drop is as thin as the drop. The log prints it with its dimensionless
  numbers.
* **Hot air, cool drop.** While the surface is wet the drop stays at 318 K<!--golden: kpi dryer T_wetbulb--> (45 °C) in air that
  enters at 200 °C. This is why sensitive products can be spray dried.
* **The exhaust air sets the end point.** With so much time available, the powder reaches
  equilibrium with the outlet air, 0.0154 kg/kg<!--golden: kpi dryer X_equilibrium-->. A taller chamber would not dry it more.

## The number to check

The water evaporated is a balance on the 40.0 kg/h of dry sugar:

    in with the feed    1.500 kg/kg
    out with the powder 0.0154 kg/kg
    evaporated          40.0 × (1.500 − 0.0154) / 3600 = 0.0165 kg/s

The run prints 0.0165 kg/s<!--golden: kpi dryer water_evaporated-->.

## What to try

With `wheelSpeed` changed to 10 000 rpm the median particle grows from 39 to 59 µm and the first
drying period doubles, to 0.25 s; the moisture does not change. With the air reduced to 40 kmol/h
the exhaust is cooler and more humid, and the powder leaves with 3.4 % moisture: the air matters
more than the disc.

First case of spray drying; `sprayDryer06_rea` follows, with coarse drops that run out of time. Read
by the EduTools chapters "Moisture and heat balances of a dryer" and "Selection of dryers". The
liquid viscosity comes from measured data for sugar solutions; the critical moisture is a teaching
value, and no measured dryer is compared.
