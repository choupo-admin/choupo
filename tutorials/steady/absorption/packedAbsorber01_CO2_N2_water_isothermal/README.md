# packedAbsorber01_CO2_N2_water_isothermal -- a packed tower washing CO2 out of N2 with water

A 0.6 m diameter, 8 m bed of 50 mm metal Pall rings; 36 kmol/h of 10 mol % CO2 in N2
enters at the bottom (298.15 K, 30 bar), 2160 kmol/h of water at the top.  The bed is
solved in space (two films, box scheme, 40 cells), with the Billet-Schultes
hydraulics and mass transfer of the packing record.

## Key results (run 2026-12-15)

| quantity | value |
|---|---|
| CO2 in the gas, in -> out | 0.1000 -> 6.283e-3 mole fraction |
| CO2 recovery | 94.31 % |
| N_OG / H_OG | 8.485 / 0.943 m |
| absorption factor A = L/(m G) | 1.162 (mean; 1.21 at the top, 1.10 at the bottom) |
| theoretical stages / equivalent HETP | 7.88 / 1.016 m |
| liquid film, part of the resistance | 88.4 % |
| gas pressure drop | 58.1 Pa |
| flood fraction, maximum | 0.475 |
| cells above the loading point | 0 of 40 |
| element closure (CO2) | 0 |
| heat removed to stay isothermal | 20.29 kW |

## What to look at

1. **Where the transfer happens.**  The profile table: y_CO2 falls from 0.1 to
   6.3e-3 over the bed; the liquid leaves with x_CO2 = 1.57e-3.
2. **H_OG against the bed.**  N_OG x H_OG is the height the bed needs; 8.485 x 0.943 = 8.0 m.
3. **The hydraulic margin.**  Flooding fraction 0.475 at the worst cell: the bed is at about half its flood.

## Sources and honesty

* Packing constants: `data/standards/assets` record PallRing-metal-50 (Billet and
  Schultes 1999, Table 2a).  Billet-Schultes is IN-SAMPLE here: no measured anchor.
  The kernel is checked against Kremser and Geankoplis 22.5-3 (gate `check_packed_section`).
* D of CO2 in water: Versteeg and van Swaaij (1988), J. Chem. Eng. Data 33, 29, Eq. 8 (p. 31),
  D = 2.35e-6 exp(-2119/T) m2/s = 1.925e-9 m2/s at 298.15 K.
* Henry constant of CO2 in water: the catalogue's pair (Sander 2015).
* Surface tension: water's record law, 71.5 mN/m.  (The predictive Brock-Bird gives
  106.5 mN/m for water and moves N_OG from 8.5 to 6.3; do not use it for aqueous liquids.)

## What the unit does NOT do

* **Isothermal.**  No heat balance in the bed; the heat of absorption is reported
  as a duty that is removed, not priced into a temperature profile.
* **Dilute.**  The solute stays below 0.5 mole fraction in the gas and 0.10 in the liquid;
  beyond that the unit refuses (cases 90, 91).
* **No chemical reaction** in the film (no enhancement factor).
* **The liquid's properties are the solvent's** (density, viscosity, surface tension, molar mass).
* Solvent and carrier do not transfer; ideal-gas vapour.

Refusal cases beside it: `packedAbsorber90` (concentrated liquid), `91` (gas with a
large transferring fraction), `92` (packing constants missing), `93` (flooded bed).
