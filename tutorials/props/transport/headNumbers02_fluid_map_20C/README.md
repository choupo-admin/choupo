# headNumbers02_fluid_map_20C -- the map of fluids

Density against viscosity at 20 C and 1 atm: eight liquids and four gases,
every number an engine row.  Read by the chapter `orders-of-magnitude` (step
"Fluids on a map", chart C2: log-log axes with the diagonals of constant
kinematic viscosity).

## Liquids (density: property kernel; viscosity: each record's own law)

| liquid | density, kg/m3 | viscosity, mPa s |
|---|---|---|
| water | **998.2**<!--golden: diag L_water rho_liquid_kernel--> | **1.001**<!--golden: diag L_water viscosity_liquid *1000--> |
| methanol | **793.1**<!--golden: diag L_methanol rho_liquid_kernel--> | **0.580**<!--golden: diag L_methanol viscosity_liquid *1000--> |
| acetone | **795.7**<!--golden: diag L_acetone rho_liquid_kernel--> | **0.326**<!--golden: diag L_acetone viscosity_liquid *1000--> |
| benzene | **878.4**<!--golden: diag L_benzene rho_liquid_kernel--> | **0.648**<!--golden: diag L_benzene viscosity_liquid *1000--> |
| cyclohexane | **778.4**<!--golden: diag L_cyclohexane rho_liquid_kernel--> | **0.966**<!--golden: diag L_cyclohexane viscosity_liquid *1000--> |
| chloroform | **1499.4**<!--golden: diag L_chloroform rho_liquid_kernel--> | **0.568**<!--golden: diag L_chloroform viscosity_liquid *1000--> |
| ethylene glycol | **1114.6**<!--golden: diag L_ethyleneGlycol rho_liquid_kernel--> | **21.090**<!--golden: diag L_ethyleneGlycol viscosity_liquid *1000--> |
| 1,3-butanediol | **1011.2**<!--golden: diag L_13Butanediol rho_liquid_kernel--> | **133.015**<!--golden: diag L_13Butanediol viscosity_liquid *1000--> |

Density spans a factor 1.9 (cyclohexane to chloroform); viscosity spans a
factor of about 410 (acetone to 1,3-butanediol), 2.6 decades: liquids differ
little in density and much in viscosity.  Every viscosity is inside its law's
declared window at 293.15 K (1,3-butanediol's window starts at 293.15 K, its
edge).  Glycerol is NOT here: its record has no viscosity law and the engine
refuses it by name.

## Gases (viscosity and conductivity: Chapman-Enskog and modified Eucken; density: reference equations)

| gas | viscosity, uPa s | conductivity, mW/(m K) | density, kg/m3 |
|---|---|---|---|
| nitrogen | **17.406**<!--golden: diag G_N2 viscosity *1e+06--> | **26.3**<!--golden: diag G_N2 thermal_conductivity *1000--> | **1.165**<!--golden: diag R_N2 rho--> |
| carbon dioxide | **14.865**<!--golden: diag G_CO2 viscosity *1e+06--> | **17.7**<!--golden: diag G_CO2 thermal_conductivity *1000--> | **1.839**<!--golden: diag R_CO2 rho--> |
| methane | **10.970**<!--golden: diag G_CH4 viscosity *1e+06--> | **34.4**<!--golden: diag G_CH4 thermal_conductivity *1000--> | **0.668**<!--golden: diag R_CH4 rho--> |
| hydrogen | **8.745**<!--golden: diag G_H2 viscosity *1e+06--> | **181.5**<!--golden: diag G_H2 thermal_conductivity *1000--> | no row (no molar mass yet) |

Gas viscosity spans a factor 2.0 (hydrogen to nitrogen), gas density a factor
2.8 among the three with a reference equation (its molar-mass ratio): gases
differ by M in density and little in viscosity.  Hydrogen's density waits for
a molar-mass row in the property route; its viscosity is kept because it is
the lightest gas the page quotes.  One molar volume (****0.02406**<!--golden: diag G_N2 v_molar-->** m3/mol, ideal gas)
serves all four.

## The two clouds

The liquid cloud and the gas cloud are three decades apart in density
(about 780-1500 against 0.67-1.8 kg/m3) and under two decades apart in
viscosity at the nearest (acetone to nitrogen: 19; the viscous end: 7600).

## Models, announced

* Gas models as in `headNumbers01_water_nitrogen_20C`: the four gas records
  are the case-local ones of `transport02_chapman_enskog` (Lennard-Jones pair).
  The run prints "omitted" notes for the vapour keys of the liquids and for
  the surface tension of records without a law: no key is asked that the
  record cannot answer.
* Helium is not here: no Lennard-Jones record exists for it.

## Hypotheses

1 atm, 293.15 K, ideal gas for `v_molar`.  A property point: no balance applies.
