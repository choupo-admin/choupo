# headNumbers01_water_nitrogen_20C -- water and nitrogen side by side

Water and nitrogen at 20 C and 1 atm, every number an engine row.  Water is
read from the reference equation IAPWS-95 and nitrogen from Span et al. 2000
(`referenceEoS`, mass basis); the transport rows (viscosity, conductivity,
diffusivity) come from `propertyPoint` on the package's transport block.
Nitrogen stands for air ("four fifths of it"), because one reference equation
gives its density and heat capacity; air itself, with its molar mass and density,
is a point of `headNumbers02_fluid_map_20C`, 3 % denser.

Read by the chapter `orders-of-magnitude` (step "Water and air at 20 C and
1 atm"), whose ratios are the arithmetic of the rows below, never typed.

## The rows

| quantity | water | nitrogen |
|---|---|---|
| density, kg/m3 | **998.207**<!--golden: diag refWater20 rho--> | **1.1648**<!--golden: diag refN2_20 rho--> |
| heat capacity per kg, J/(kg K) | **4184.1**<!--golden: diag refWater20 cp--> | **1041.3**<!--golden: diag refN2_20 cp--> |
| dynamic viscosity, mPa s | **1.0011**<!--golden: diag water20 viscosity_liquid *1000--> | **0.01741**<!--golden: diag n2gas20 viscosity *1000--> |
| thermal conductivity, mW/(m K) | **597.1**<!--golden: diag water20 thermal_conductivity_liquid *1000--> | **26.26**<!--golden: diag n2gas20 thermal_conductivity *1000--> |

* kinematic viscosity: mu / rho gives 1.0029e-6 m2/s for water and
  1.494e-5 m2/s for the gas, so the gas diffuses momentum about 15 times
  FASTER although it is 58 times less viscous: it is 857 times lighter;
* the gas is an ideal gas in the package (Z = **1**<!--golden: diag n2gas20 Z-->), its molar volume at
  293.15 K is **0.02406**<!--golden: diag n2gas20 v_molar--> m3/mol, and one volume serves every gas near ambient:
  **0.02241**<!--golden: diag v273 v_molar--> m3/mol at 273.15 K and **0.02447**<!--golden: diag v298 v_molar--> at 298.15 K (22.4 and 24.5 L/mol are
  one number at two temperatures);
* water vapour diffusing in nitrogen: **2.5016**<!--golden: diag dgas diffusivity *100000--> x 1e-5 m2/s (Fuller); ethanol at
  infinite dilution in water: **1.224**<!--golden: diag dliq D_L_inf_ethanol_in_water *1e+09--> x 1e-9 m2/s (Wilke-Chang): four decades
  apart;
* water's surface tension: **0.07231**<!--golden: diag water20 surface_tension--> N/m.

The ratios (arithmetic on the rows): density 857, viscosity 58, kinematic
viscosity 15 the other way, conductivity 23, heat capacity per kg 4.0.

## Models, announced

* Gas viscosity: Chapman-Enskog over Svehla's fitted Lennard-Jones pair
  (the case-local record of nitrogen, copied from `transport02_chapman_enskog`;
  the public catalogue carries none).  Gas conductivity: the modified Eucken,
  the model the engine recommends for a polyatomic gas.
* Water's viscosity and conductivity: the catalogue record's liquid laws.
  Water's density: the reference equation (the kernel reads it).
* The run prints "omitted" notes for the vapour viscosity and conductivity of
  WATER: the record carries no Lennard-Jones pair and the case never asks
  for them.

## Hypotheses and limits

* 1 atm, 20 C.  The gas density scales with pressure, so every ratio that
  contains it changes at 10 bar (density ratio 86, kinematic ratio 1.5).
* Nitrogen at 293.15 K is supercritical: the reference equation has one root
  and no branch word.
* No balance applies (a property point); the reference equations reproduce
  81 and 67 of their publications' check values at load (rows `checkValues`
  and `checksReproduced`).
