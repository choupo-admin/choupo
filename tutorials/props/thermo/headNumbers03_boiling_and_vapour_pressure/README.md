# headNumbers03_boiling_and_vapour_pressure -- the kettle, the latent heat, the vapour pressure

Water, ethanol and toluene at their normal boiling points, every number an
engine row; water's caloric numbers from IAPWS-95 (`referenceEoS`, mass
basis), the other two from the records.  Read by the chapter
`orders-of-magnitude` (steps "Heating and boiling water" and "Latent heat,
boiling point and vapour pressure"; chart C3).

## The boiling point the package finds

`T_bubble` of the pure liquid at 101 325 Pa: water **373.124**<!--golden: diag tb_water T_bubble--> K, ethanol **351.453**<!--golden: diag tb_ethanol T_bubble--> K,
toluene **383.773**<!--golden: diag tb_toluene T_bubble--> K.  Each later row is evaluated at THAT temperature (typed to
three decimals): one state per liquid.

## The kettle (water, IAPWS-95, per kilogram)

| state | h_f, kJ/kg | h_fg, kJ/kg | saturation pressure, Pa |
|---|---|---|---|
| at 20 C | **83.91**<!--golden: diag satWater_20C hL *0.001--> | **2453.52**<!--golden: diag satWater_20C hLV *0.001--> | **2339.3**<!--golden: diag satWater_20C psat--> |
| at 40 C | **167.53**<!--golden: diag satWater_40C hL *0.001--> | **2405.98**<!--golden: diag satWater_40C hLV *0.001--> | **7384.9**<!--golden: diag satWater_40C psat--> |
| at the boiling point | **419.06**<!--golden: diag satWater_boil hL *0.001--> | **2256.47**<!--golden: diag satWater_boil hLV *0.001--> | **101323.9**<!--golden: diag satWater_boil psat--> |

The liquid at 20 C and 1 atm has h = **84.01**<!--golden: diag liquid20 h *0.001--> kJ/kg, so heating 1 kg to the
boil takes 335.0 kJ/kg and boiling it takes 2256.5: boiling costs 6.7 times
heating.  On a 2 kW element (the page's declared power): 2.8 min and 18.8 min.
Vapour density at the boil: **0.5977**<!--golden: diag satWater_boil rhoV--> kg/m3 against **958.37**<!--golden: diag satWater_boil rhoL--> kg/m3 of liquid.  At 40 C
(a reduced pressure) the sensible part shrinks and the latent part is
**2405.98**<!--golden: diag satWater_40C hLV *0.001--> kJ/kg.

## Latent heat and Trouton's row

| liquid | latent heat at its boiling point, J/mol | entropy of vaporisation (arithmetic), J/(mol K) |
|---|---|---|
| water | **40661.5**<!--golden: diag hv_water Hvap_water--> | 109.0 |
| ethanol | **38558.8**<!--golden: diag hv_ethanol Hvap_ethanol--> | 109.7 |
| toluene | **33180.4**<!--golden: diag hv_toluene Hvap_toluene--> | 86.5 |

The rule of the row (about 88 J/(mol K)) holds for the non-polar liquid and
is exceeded by 24-25 % by the two with hydrogen bonds.

Per kilogram the order changes.  The molar latent heat over the molar mass `MW`
that the same operation prints:

| liquid | molar mass, kg/kmol | latent heat, kJ/kg (arithmetic) |
|---|---|---|
| water | **18.015**<!--golden: diag hv_water MW--> | 40661.5 / 18.015 = 2257 |
| ethanol | **46.069**<!--golden: diag hv_ethanol MW--> | 38558.8 / 46.069 = 837 |
| toluene | **92.141**<!--golden: diag hv_toluene MW--> | 33180.4 / 92.141 = 360 |

A mole of the three takes about the same heat to boil; a kilogram of toluene
takes six times less than a kilogram of water, because it holds five times
fewer moles.  Water's 2257 kJ/kg comes from its record; the table of the kettle
has 2256.5 from IAPWS-95, and the two agree to 0.03 %.

## The vapour pressure

Three `propertyScan1D`, each over the window of its OWN law (water: Wagner,
280-500 K; ethanol: Antoine, 280-369 K; toluene: Antoine, 280-380 K), so no
drawn point is an extrapolation.  Honest limit: toluene's normal boiling
point (383.8 K) lies 3.8 K ABOVE its Antoine window (273-380 K): `T_bubble` of
toluene and its latent heat there rest on an announced extrapolation, and the
chapter says so; ethanol's boiling point is inside its window.

## Hypotheses

Ideal gas and Raoult declared (pure liquids: no mixing).  No balance applies
(property points); the reference equations reproduce 81 of their check values
at load.  Water's latent heat is the IAPWS-95 difference of the two phases'
enthalpies, not the record's `Hvap_water` (that row prints **40661.5**<!--golden: diag hv_water Hvap_water--> J/mol at its
own boiling point: the two routes agree to 0.03 %).
