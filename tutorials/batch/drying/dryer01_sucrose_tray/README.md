# dryer01_sucrose_tray — the drying curve and its two periods

A tray holds 2.0 kg of dry sucrose wetted to 0.30 kg of water per kg of dry solid. Air at 60 °C with
0.010 kg of water per kg of dry gas passes over its 0.5 m² surface. How long does the drying take,
and how dry can the sugar get?

The constant-rate period ends at **1028 s**<!--golden: kpi dryer t_critical-->; after 3000 s the solid is at **0.0196 kg/kg**<!--golden: kpi dryer X_final-->, close to
the 0.0159 kg/kg<!--golden: kpi dryer X_equilibrium--> below which this air cannot take it.

## What to look at

* **A flat rate, then a falling one.** In `trajectory.csv` the column `dryer.R_kg_m2_s` stays at
  7.006×10^-4 kg/(m² s) while the surface is wet, and falls once the moisture passes the critical
  value, 0.12 kg/kg.
* **The wet surface is cold.** In 60 °C air it sits at the wet-bulb temperature, 300.5 K<!--golden: kpi dryer T_wb--> (27 °C),
  because evaporation takes the heat the air brings.
* **The end point belongs to the air.** The equilibrium moisture comes from the sorption isotherm at
  the air's water activity (0.078), not from the time.
* **The heat comes from outside.** The air supplies 0.865 kW<!--golden: kpi dryer latentDuty_kW--> in the first period.

## The number to check

While the rate is constant, time is water divided by rate:

    water removed = 2.0 kg × (0.30 − 0.12)       = 0.360 kg
    rate          = 0.5 m2 × 7.006×10^-4 kg/(m2 s) = 3.503×10^-4 kg/s
    time          = 0.360 / 3.503×10^-4            = 1028 s

The run prints 1027.6 s<!--golden: kpi dryer t_critical-->.

## What to try

With the air humidity `Y` changed to 0.020 the driving force falls: the first period lasts 1182 s
and the equilibrium moisture rises to 0.0268 kg/kg. With the air at 353.15 K (80 °C) the first
period takes 689 s, and the wet bulb only rises to 304.7 K.

First case of batch drying; `dryer02_characteristic_curves` follows with four shapes of the falling
period. Read by the EduTools chapters "Drying curve" and "Dryer diagnosis". The film coefficient,
the critical moisture and the linear falling rate are teaching values, and no measured drying curve
is compared.
