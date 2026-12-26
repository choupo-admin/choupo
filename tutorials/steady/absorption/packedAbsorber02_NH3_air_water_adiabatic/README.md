# packedAbsorber02_NH3_air_water_adiabatic -- a packed tower scrubbing NH3 from N2 with water, NOT held isothermal

A 0.6 m diameter, 4 m bed of 50 mm metal Pall rings.  40 kmol/h of gas (5 mol % NH3,
2.25 mol % water vapour, balance N2) enters the bottom at 298.15 K and 1.3 bar; 120 kmol/h
of water enters the top at 298.15 K (L/V = 3).  `energy adiabatic;` makes the bed solve its
own energy: three temperatures per cell (gas, liquid, interface), the solvent crossing the
gas film, and the film heat conductances from the heat/mass analogy on the packing record.
`packedAbsorber01` is the isothermal twin of this case (CO2); this one shows the bed's
temperature profile and the heat of absorption that the isothermal unit only prices as a duty.

## Key results (run 2026-12-15)

| quantity | value |
|---|---|
| NH3 recovery | 99.970 % (y 0.0500 -> 1.55e-5) |
| N_OG / H_OG | 10.64 / 0.376 m |
| absorption factor A = L/(m G) | 3.755 (mean; 4.14 at the top, 2.91 at the bottom, where the liquid is hot) |
| theoretical stages / equivalent HETP | 5.87 / 0.681 m |
| liquid film, part of the resistance | 17.5 % |
| liquid leaves at | 305.40 K, equal to the liquid maximum (at z = 4.0 m, the gas inlet end) |
| gas temperature maximum | 303.38 K at z = 3.4 m from the top; the gas leaves at 298.19 K |
| heat of absorption, solutes | 18.717 kW |
| heat of solution per mole absorbed | 33700.0 J/mol (the kernel's number) |
| staged `absorber` dHdiss298_NH3, same package | 33700 J/mol |
| solvent evaporated | 8.24e-6 kmol/s |
| energy closure of the four end streams | gap -1.8e-12 kW (relative 1.9e-16) |
| flood fraction, maximum | 0.235 |

## What to look at

1. **The liquid has no interior bulge here.**  With 120 kmol/h of water the liquid is a large
   heat sink: its temperature rises monotonically towards the gas inlet and its maximum is the
   outlet.  The GAS temperature does pass through a maximum inside the bed (303.38 K at 3.4 m)
   and cools again against the cold liquid; the position is printed with the profile.
2. **The heat of absorption is a result.**  It is not a source term anywhere: it is
   W (Hbar^V - Hbar^L) at the interface on the package's own liquid surface.  The per-mole
   value it returns, 33700 J/mol, equals the staged absorber's `dHdiss298_NH3` on the same
   package: one reference, one count.
3. **The closure.**  The four end streams close the first law to 1.9e-16 relative.

## Sources and honesty

* Packing constants: `data/standards/assets` record PallRing-metal-50 (Billet and Schultes
  1999, Table 2a).  In-sample: no measured packed-absorber anchor.
* Henry constant and heat of solution of NH3 in water: the catalogue's pair and its caloric rung.
* Gas diffusivity: Fuller with the NH3 diffusion volume 20.7, Poling, Prausnitz and O'Connell,
  The Properties of Gases and Liquids, 5th ed., Table 11-1 (p. 11.11), read on the page image;
  carried by the case's overlay `constant/components/NH3.dat` because the frozen catalogue
  record has none.  (An earlier draft used 14.9 from memory: wrong; the recovery moved from
  99.982 % to 99.970 %, N_OG 11.32 -> 10.64.)
* Liquid diffusivity of NH3 in water: the engine's Wilke-Chang route is REFUSED for NH3 (a
  Henry solute has no pure-liquid density at its normal boiling point in this package), so the
  case declares a measured datum: Treybal, Mass-Transfer Operations, 3rd ed., Table 2.4, NH3
  in water, 15 C, 1.0 kmol/m3: 1.77e-9 m2/s (read on the page image).  It is a finite-
  concentration value used for the dilute limit (the liquid here stays below 0.8 kmol/m3).
  An earlier draft had 1.64e-9 at 285 K "from Treybal": that number is not in the table.
* Film heat coefficients: the heat/mass analogy, not a measured quantity.  This case is NOT
  a validation.

## What the unit does NOT do

* Refused with `energy adiabatic;`: `limit dilute;`, a non-ideal activity model, no film
  heat-conductivity models in the package, no carrier gas.
* No reaction, no enhancement factor; no measured temperature profile to compare with.
* The liquid's properties are the solvent's; the solvent and carrier do not otherwise transfer.

Refusal cases beside it: `packedAbsorber90`-`93` (the isothermal refusals).
