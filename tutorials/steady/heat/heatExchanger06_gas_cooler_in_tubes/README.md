# heatExchanger06_gas_cooler_in_tubes -- the gas film governs

A gas COOLER sized from geometry: 100 kmol/h of nitrogen at 1 atm, 420 K,
inside the tubes of the same bundle `heatExchanger02_geometry_U` uses for
water (160 tubes, 16 mm ID, two passes, here 1.5 m long), cooling water at
300 K on the shell side (1500 kmol/h).  The overall U and the area are
COMPUTED from the geometry (Gnielinski tube side, Kern shell side); the gas
properties are the engine's nitrogen (Chapman-Enskog viscosity, modified
Eucken conductivity), the water's the records'.  Read by the chapter
`orders-of-magnitude` (step "Film coefficients and the resistance that
governs", chart C4).

## What the run says

| quantity | value |
|---|---|
| gas film h_inner, W/(m2 K) | **164.8**<!--golden: kpi hx h_inner--> |
| water film h_outer, W/(m2 K) | **2589**<!--golden: kpi hx h_outer--> |
| overall U, W/(m2 K) | **131.1**<!--golden: kpi hx U--> |
| duty, kW | **86.71**<!--golden: kpi hx Q_kW--> |
| NTU | **2.32**<!--golden: kpi hx NTU--> |
| effectiveness | **0.891**<!--golden: kpi hx effectiveness--> |
| gas outlet / water outlet, K | **313.1**<!--golden: kpi hx T_hot_out--> / **302.8**<!--golden: kpi hx T_cold_out--> |
| Reynolds number in the tubes | **34626**<!--golden: kpi hx Re_tube--> |
| tube-side pressure drop, kPa | **17.8**<!--golden: kpi hx dP_tube_kPa--> |

The gas film is 16 times smaller than the water's, because
h = Nu k / d and the gas conductivity is 23 times smaller (see
`headNumbers01_water_nitrogen_20C`).  The overall coefficient (**131.1**<!--golden: kpi hx U--> W/(m2 K))
is close to the small film: the gas film carries about 95 % of the total
resistance (R_inner **0.00721**<!--golden: kpi hx R_inner-->, R_outer **0.00039**<!--golden: kpi hx R_outer-->, R_wall **0.000033**<!--golden: kpi hx R_wall--> m2 K/W; the unit prints
"controlling resistance: tube-side"); the same bundle with water in the tubes
gives 3400 W/(m2 K) in `heatExchanger02_geometry_U`.  Resistances in series:
the small coefficient governs.

## Why NOT pinched

The design scratch of this case (a gas HEATER, nitrogen 300 to 330 K) had NTU 8.1 and an
effectiveness of 0.998: the gas left at the water's temperature, the duty was
the gas's heat capacity times its temperature drop, and a better film would
not have moved it.  Here NTU is **2.32**<!--golden: kpi hx NTU--> and the outlet is **313.1**<!--golden: kpi hx T_hot_out--> K against the
water's 300 K: the duty is set by the exchanger.  By eps-NTU arithmetic on the
unit's own rows (counterflow, C_r 0.026) doubling the gas film (U 131 to 249,
NTU 4.4) would raise the effectiveness from 0.90 to 0.99, about +10 % of the
duty; halving the water's film would barely change it.

## Hypotheses and limits

* Nitrogen at 1 atm is an ideal gas; the exchanger is clean (no fouling);
  radiation and natural convection are not modelled.
* The tube-side pressure drop is **17.8**<!--golden: kpi hx dP_tube_kPa--> kPa on a 101 kPa inlet (17 %): the gas
  properties are evaluated at the mean state, not along the tube.  A real
  design would raise the gas pressure.
* The unit's `H_closure_gap_kW` (-3.8e-10 kW) is the first-law closure; mass and
  element balances close to 100.000 % and 0.0000 %.
* Natural convection is absent from the engine: the film numbers are forced
  convection only.
