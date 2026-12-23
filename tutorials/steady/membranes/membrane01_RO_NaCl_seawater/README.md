# membrane01_RO_NaCl_seawater — fresh water from one membrane element

Salt water (10.6 t/h with 3.3 % NaCl, 25 °C) enters a spiral-wound element with 35 m² of
reverse-osmosis membrane at 55 bar. The permeate leaves at 1 bar. How much fresh water comes
through, and how much salt with it?

The element turns **15.6 %**<!--golden: kpi ROunit water_recovery *100--> of the feed into permeate and holds back **99.78 %**<!--golden: kpi ROunit R_obs_NaCl *100--> of the salt.

## What to look at

* **Most of the pressure fights the osmosis.** The salt water has an osmotic pressure near 28.5 bar.
  Of the 54 bar across the membrane only about 15 bar pushes water at the inlet.
* **The flux falls along the element.** In the table of the log it goes from 1.53×10^-5 to
  1.05×10^-5 m/s in one metre: the water that remains is saltier (0.576 to 0.681 kmol/m³) and has
  lost 2 bar.
* **Salt piles up at the wall.** The water carries salt to the membrane faster than it can diffuse
  back. On average the wall is 29 %<!--golden: kpi ROunit Gamma_NaCl_avg *100--> more concentrated than the bulk.

## The number to check

The flux at the inlet, with the water permeability 1.0×10^-6 m/(s bar) of the membrane record:

    osmotic pressure   2 × 575.5 mol/m3 × 8.3145 × 298.15 = 28.5 bar
    at the wall        28.5 × exp(1.531×10^-5 / 5×10^-5)  = 38.7 bar
    net pressure       55 − 1 − 38.7                      = 15.3 bar
    flux               1.0×10^-6 × 15.3                   = 1.53×10^-5 m/s

The first row of the table prints 1.531×10^-5 m/s. Along the element the average is 1.285<!--golden: kpi ROunit J_w_avg *1e5-->×10^-5 m/s,
which over 35 m² is 15.6 % of the 2.886×10^-3 m³/s fed.

## What to try

With the feed at 70 bar the recovery rises to 23.8 % and the rejection to 99.83 %: more water
dilutes the same salt. With `k_film` changed to 2.0×10^-5 m/s, a poorly mixed channel, the recovery
falls to 9.8 %.

First case of reverse osmosis; `membrane03_concentration_polarization` follows and sweeps the film
coefficient. Read by the EduTools chapter "The membrane as a separator". The membrane constants come
from its record, where they were set to reproduce the rejection published for this type of membrane;
no measured element is compared here.
