# groups01_water_air_oil -- what a fluid brings to a dimensionless number

Four fluids at 1 bar: air, water, an oil (n-hexadecane) and ethylene glycol.
Each is asked for its kinematic viscosity `nu`, its thermal diffusivity `alpha`
and the Prandtl number, which is the first over the second.  The same operation
gives the Reynolds number of ONE tube, 25 mm wide, at 0.05 m/s, so the four
Reynolds numbers differ by the fluid and by nothing else.  Read by the chapter
`dimensionless-groups`.

## The fluids

| fluid | nu, 1e-6 m2/s | alpha, 1e-6 m2/s | Pr | Re in the tube |
|---|---|---|---|---|
| air, 25 C | **15.88**<!--golden: diag air_25C kinematic_viscosity *1e+06--> | **23.01**<!--golden: diag air_25C thermal_diffusivity *1e+06--> | **0.690**<!--golden: diag air_25C Pr--> | **78.7**<!--golden: diag air_25C Re--> |
| water, 25 C | **0.8927**<!--golden: diag water_25C kinematic_viscosity_liquid *1e+06--> | **0.1454**<!--golden: diag water_25C thermal_diffusivity_liquid *1e+06--> | **6.137**<!--golden: diag water_25C Pr_liquid--> | **1400**<!--golden: diag water_25C Re_liquid--> |
| water, 80 C | **0.3643**<!--golden: diag water_80C kinematic_viscosity_liquid *1e+06--> | **0.1636**<!--golden: diag water_80C thermal_diffusivity_liquid *1e+06--> | **2.227**<!--golden: diag water_80C Pr_liquid--> | **3431**<!--golden: diag water_80C Re_liquid--> |
| n-hexadecane, 25 C | **4.022**<!--golden: diag oil_25C kinematic_viscosity_liquid *1e+06--> | **0.0832**<!--golden: diag oil_25C thermal_diffusivity_liquid *1e+06--> | **48.36**<!--golden: diag oil_25C Pr_liquid--> | **310.8**<!--golden: diag oil_25C Re_liquid--> |
| n-hexadecane, 80 C | **1.577**<!--golden: diag oil_80C kinematic_viscosity_liquid *1e+06--> | **0.0750**<!--golden: diag oil_80C thermal_diffusivity_liquid *1e+06--> | **21.03**<!--golden: diag oil_80C Pr_liquid--> | **792.6**<!--golden: diag oil_80C Re_liquid--> |
| ethylene glycol, 25 C | **15.31**<!--golden: diag glycol_25C kinematic_viscosity_liquid *1e+06--> | **0.0961**<!--golden: diag glycol_25C thermal_diffusivity_liquid *1e+06--> | **159.3**<!--golden: diag glycol_25C Pr_liquid--> | **81.7**<!--golden: diag glycol_25C Re_liquid--> |
| ethylene glycol, 80 C | **2.970**<!--golden: diag glycol_80C kinematic_viscosity_liquid *1e+06--> | **0.0924**<!--golden: diag glycol_80C thermal_diffusivity_liquid *1e+06--> | **32.14**<!--golden: diag glycol_80C Pr_liquid--> | **420.9**<!--golden: diag glycol_80C Re_liquid--> |

* Air is 48 times less viscous than water, and its KINEMATIC viscosity is 18
  times larger.  The Reynolds number reads the second: in the same tube, at the
  same velocity, air has the smaller number.
* Heating the glycol from 25 to 80 C divides its Prandtl number by five.  The
  thermal diffusivity hardly moves; the viscosity does all of it.
* Water at 25 C is below 2300, the end of laminar flow in a tube; at 80 C it is
  between 2300 and 4000, where the Reynolds number alone does not say which
  kind of flow there is.

## A dissolved component

| pair, 25 C | D, m2/s | Sc | Le |
|---|---|---|---|
| water vapor in air | **2.537e-05**<!--golden: diag waterInAir_25C D_G_effective_water--> | **0.626**<!--golden: diag waterInAir_25C Sc_gas_water--> | **0.907**<!--golden: diag waterInAir_25C Le_gas_water--> |
| oxygen in water | **2.298e-09**<!--golden: diag water_25C D_L_inf_O2_in_water--> | **388.5**<!--golden: diag water_25C Sc_liquid_O2_in_water--> | **63.29**<!--golden: diag water_25C Le_liquid_O2_in_water--> |

In a gas, momentum, heat and mass spread at about the same speed.  In a liquid
a dissolved gas spreads 63 times more slowly than heat.

## By hand, one number for each group (water at 25 C)

The inputs are rows of the same operation: `viscosity_liquid` 8.900e-4 Pa s,
`thermal_conductivity_liquid` 0.6065 W/(m K), `rho_liquid_kernel` 997.05 kg/m3,
`cp_mass_liquid` 4181.9 J/(kg K), `D_L_inf_O2_in_water` 2.298e-9 m2/s.

| group | by hand | the run |
|---|---|---|
| nu = mu / rho | 8.900e-4 / 997.05 = 8.926e-7 m2/s | **8.927e-07**<!--golden: diag water_25C kinematic_viscosity_liquid--> |
| alpha = k / (rho cp) | 0.6065 / (997.05 x 4181.9) = 1.455e-7 m2/s | **1.454e-07**<!--golden: diag water_25C thermal_diffusivity_liquid--> |
| Pr = nu / alpha | 8.926e-7 / 1.455e-7 = 6.13 | **6.137**<!--golden: diag water_25C Pr_liquid--> |
| Sc = nu / D | 8.926e-7 / 2.298e-9 = 388.4 | **388.5**<!--golden: diag water_25C Sc_liquid_O2_in_water--> |
| Le = alpha / D | 1.455e-7 / 2.298e-9 = 63.3 | **63.29**<!--golden: diag water_25C Le_liquid_O2_in_water--> |
| Re = u L / nu | 0.05 x 0.025 / 8.926e-7 = 1400 | **1400**<!--golden: diag water_25C Re_liquid--> |
| Pe (heat) = Re Pr | 1400 x 6.137 = 8592 | **8594**<!--golden: diag water_25C Pe_heat_liquid--> |
| Pe (mass) = Re Sc | 1400 x 388.5 = 5.439e5 | **5.440e+05**<!--golden: diag water_25C Pe_mass_liquid_O2_in_water--> |

The heat capacity is per KILOGRAM.  With the molar one, 75.3 J/(mol K), water
would show Pr = 0.11, a number that looks like that of a liquid metal.

## The curves

Four scans give the same groups each 5 K, inside the range where the fluid is a
liquid at 1 bar and its record's laws hold: `water.csv` 5 to 95 C, `air.csv`
-20 to 320 C, `glycol.csv` 5 to 190 C, `oil.csv` 20 to 280 C.  Air stays at
0.69 over the whole range; every liquid falls.

## Models and data

* Water: the IAPWS formulations through IF97, transport and heat capacity.
* Air: the pseudo-component of `psychro02_air_water`, with the same gas models
  (Chung, modified Eucken, Fuller), so the Lewis number of water vapor in air is
  the same in the two cases.  These are estimates for a dilute gas.
* Ethylene glycol and n-hexadecane: the laws of their catalogue records, both
  `reviewStatus interim`: UNVERIFIED, as the run says.
* Oxygen in water: Wilke-Chang at infinite dilution, an estimate.
* The phase of the glycol and of the oil at 25 and 80 C is decided with a vapor
  pressure below the fitted range of its law; the run announces it, and no
  number of the tables reads that pressure.
* No number here is compared with a measurement.

## Hypotheses

1 bar; pure fluids, or one trace component; ideal gas for the density of air.
Property points: no balance applies.
