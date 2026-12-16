# packedAbsorber04_NH3_water_speciated -- the packed absorber with a SPECIATED bulk liquid

The tower of `packedAbsorber02` (0.6 m diameter, 4 m of 50 mm metal Pall rings, 40 kmol/h of gas with 5 mol % NH3 in N2,
120 kmol/h of water, 1.3 bar, 298.15 K) run **isothermal** with `interface speciatedBulk; solutes ( NH3 );`.  In every cell
the bulk liquid is speciated on the package's reactive network (NH3 + H2O = NH4+ + OH-, Davies activity, pH solved) and
the physical liquid film carries the FREE ammonia: p* = 101325 a / K, with the film resistance H_c / (k_L rho_w)
(Theory Guide `sec:speciatedFilm`).

## Key results (run 2026-12-15, after the kmol/mol unit fix of the liquid-film coefficient)

| quantity | speciatedBulk (this case) | molecularHenry twin |
|---|---|---|
| NH3 recovery | 99.9882 % | 99.9808 % |
| NH3 in the gas leaving (mole fraction) | 6.235e-6 | 1.010e-5 |
| NH3 in the liquid leaving (mole fraction) | 1.6393e-2 | 1.6390e-2 |
| N_OG / H_OG | 10.99 / 0.364 m | 10.83 / 0.369 m |

The twin is the same bed on the molecular Henry interface (the `packedAbsorber02` package with its adiabatic line
removed); it is a hand run in scratch, not a shipped case.

Free NH3 fraction of the dissolved ammonia: 0.375 in the top cell (clean water, the base takes up the ammonia) to 0.995
in the bottom cell.  Maximum ionic strength 4.10e-3 mol/kg (far inside the Davies window, I < 0.5).  Element closure of
every cell's speciation: N 4.2e-15, H 1.4e-10, charge 1.2e-15 (the unit refuses above 1e-8).  420 speciations (one per
cell per outer pass), 0.20 s.

## What the numbers say, and what they do not

* The ionisation holds ammonia in the liquid as NH4+, so the free-species activity at the top is lower and the driving
  force at the dilute end is larger: the gas leaves with about 1.6 times less NH3 than the molecular run, and N_OG is
  1.5 % larger (10.99 against 10.83).  At the bottom the liquid is nearly all molecular (0.995) and both laws agree.
* The liquid film is PHYSICAL (enhancement E = 1) on the free species.  For a liquid that reacts in the film E >= 1, so
  the speciated recovery is a LOWER BOUND; the run says so.  NH3 + H2O is a fast, reversible, buffered reaction, but
  no film-reaction (Hatta) model is in this slice.
* Isothermal only: no heat of reaction, no enthalpy of speciation (the adiabatic speciated bed is the next slice).
* Sources: the dissociation constant and the NH3 Henry K(T) are the package's own records; Davies is the activity model;
  Billet-Schultes constants for the Pall ring are in-sample.  **Not a validation**: no measured profile of a packed
  ammonia absorber is in the repository; the check is the element and charge closure of every speciation and the limit
  that the two interfaces agree where the liquid is molecular.

Identity held by `bin/curate/check_packed_section.py` (arm 8): on a loaded liquid (free fraction 0.992) the speciated and the molecular interface agree in N_OG to 1.5 % (10.909 against 10.746); a mol/kmol slip in the liquid-film coefficient (corrected 2026-12-15) put them 20 % apart.

Refusal beside it: `packedAbsorber94_refusal_davies_ionic_strength`.
