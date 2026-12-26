# packedAbsorber05_CO2_NaOH_reactive -- the packed absorber with the electrolyte reactive film

A small scrubber (0.3 m diameter, 3 m of 25 mm metal Pall rings, Billet-Schultes, 40 cells) takes CO2 out of 10 kmol/h
of N2 with 1 mol % CO2 at 1 atm, with 0.5 kg/s of 0.5 mol/kg aqueous NaOH (1 % carbonate impurity), ISOTHERMAL at
298.15 K, with `interface reactiveFilm; solutes ( CO2 );`.  Each cell's bulk liquid is speciated at full equilibrium on
Pitzer (HMW), pH solved; the liquid film between the gas and that bulk is the electrolyte film with CO2aq + OH- -> HCO3-
kinetic (k_f of Pohorecki and Moniuk 1988, eq 33-34, declared in the case), and both phases take W = A_k J0
(apparent flows; Theory Guide `sec:reactiveFilmColumn`).

## Key results (run 2026-12-15)

| quantity | reactiveFilm (this case) | same column, E = 1 |
|---|---|---|
| CO2 recovery | 44.80 % | 5.18 % |
| CO2 in the gas leaving (mole fraction) | 5.545e-3 | 9.486e-3 |
| N_OG / H_OG | 0.590 / 5.09 m | 0.053 / 56.9 m |

The E = 1 column is the same bed on `interface speciatedBulk;` (physical film on the free CO2aq), a hand run in scratch
on the corrected liquid-film coefficient of that interface (kmol/(m2 s), fixed 2026-12-15); it is not a shipped case.

Per cell: E 11.52 to 12.20, Ha 11.59 to 12.24 (pseudo-first order, E close to Ha), Da_b at least 1.19e4, bulk pH
13.48 to 13.53.  Element closure of every cell: bulk speciation 6.0e-15 (C, Na), H 1.9e-12; apparent flows of the cell
1.7e-16; max |W_k + A_k J0_k| / max |W| 1.5e-10.  Cost: 360 film solves (2 cold), bed solves on M/2 and M 3.4 s wall.

## What the numbers say, and what they do not

* The hydroxide reacts with CO2 inside the film and multiplies the liquid-side transfer about twelvefold; the
  liquid film still controls (95.3 % of the resistance to transfer, `liquidResistanceShare_CO2`), so the recovery is
  far below the gas-film limit.
* **Inside the film.**  `reports/unitOperations/scrubber/filmProfile.csv` gives the concentrations across the film at the
  top, the middle and the bottom of the bed.  In the middle cell the film is 7.7 micrometers thick; the dissolved CO2
  falls from 0.218 to 0.007 mol/m3 in its first 29 %, and carbonate carries the carbon the rest of the way.  At least
  99.997 % of the CO2 reacts before it reaches the bulk.
* No absorption factor and no equivalent HETP: m G/L is 1e-9 here, so one equilibrium stage would take all the CO2.  The
  bed is short because the CO2 crosses slowly, not because the liquid is near equilibrium with the gas.
* **Not a validation.**  Not yet held to Tontiwachwuthikul, Meisen and Lim (1992) or to Pohorecki and Moniuk (1988)
  Table 5: slice E2 does that, with the kinetics record.  The b of HCO3- is not in Pohorecki's Table 6 and is stated 0
  in the case (an assumption).  Billet-Schultes constants are in-sample.
* Isothermal: no heat of absorption or reaction.

Refusal beside it: `packedAbsorber95_refusal_reactive_film_slow_regime` (Ha < 3 and Da_b < 10).
