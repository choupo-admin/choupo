# batch13_breakthrough_co2 — when does the CO2 come out of the bed?

A clean bed of zeolite 13X, 0.5 m long and 0.01 m² in section, is fed 15 % CO2 in helium at 298 K, 1
bar and a superficial velocity of 0.05 m/s. The bed is isothermal, helium does not adsorb and CO2
follows a Langmuir isotherm. How long does the bed keep the outlet gas clean?

The outlet reaches 5 % of the feed concentration at **2934 s**<!--golden: kpi bed t_breakthrough_5pct_CO2-->, against a stoichiometric time of
3041 s<!--golden: kpi bed t_stoichiometric_CO2-->.

## What to look at

* **The front moves 304 times slower than the gas fed.** The retention factor is 304.1<!--golden: kpi bed retention_factor_CO2-->: nearly all
  the CO2 in the bed sits on the solid. The log prints it before the integration starts.
* **The front is not a step.** The outlet goes from 5 % to 95 % of the feed between 2934 s and 3166
  s<!--golden: kpi bed t_breakthrough_95pct_CO2--> (column `bed.c_out_CO2` of `trajectory.csv`). Axial dispersion and the uptake rate spread it;
  the curved isotherm sharpens it.
* **The price of a constant velocity.** The gas should slow down where 15 % of it disappears.
  Holding u constant implies 9.19 mol<!--golden: kpi bed carrier_fabricated_mol--> of helium that nobody fed, booked as the inlet stream
  `carrierMakeUp`.

## The number to check

The stoichiometric time is a balance: what the feed brings fills the bed.

    c_in = 0.15 × 10^5 / (8.3145 × 298)      = 6.054 mol/m3
    q*   = 5 × 9 × 0.15 / (1 + 9 × 0.15)    = 2.872 mol/kg
    R    = ε + rho_b q*/c_in = 0.4 + 640 × 2.872 / 6.054 = 304.0
    t_st = (L/u) R = 10 s × 304.0           = 3040 s

The run prints 3040.5 s<!--golden: kpi bed t_stoichiometric_CO2-->.

## What to try

With `u` changed to 0.1 m/s the stoichiometric time halves (1520 s) and the 5 % point comes at 1445
s, a larger fraction of the bed being unused. With the rate constant changed to 0.01 1/s the
stoichiometric time stays where it was, but the front spreads from 2684 s to 3493 s: slow uptake
wastes bed, not capacity.

Before it, `batch14_transport_only` (a tracer without adsorption); after it,
`batch18_ergun_conservation` (pressure drop along the bed). Read by the EduTools chapters "Fixed-bed
adsorption: the breakthrough curve" and "Scale-up of a fixed-bed adsorber". The isotherm is a
representative teaching fit, and no measured breakthrough curve is compared.
