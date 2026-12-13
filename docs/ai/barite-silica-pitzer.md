# Barite and amorphous silica on Pitzer-HMW (C661 data slice)

Records (all 25 C, each with its primary page in the file header):
- `data/standards/parameters/Pitzer/pairs/Ba-Cl.dat` (Monnin 1999 Table 3 evaluated with Eq. A1; replaces the earlier set), `data/standards/parameters/Pitzer/pairs/Ba-SO4.dat` (explicit zeros), `data/standards/parameters/Pitzer/psi/Ba-Na-Cl.dat` (0.0128), `data/standards/parameters/Pitzer/theta/Ba-Na.dat` (0).
- `chemistry/BaSO4aq-formation.dat`: ion pair, log K assoc 2.2654 (Monnin 1999 Eq. 15), neutral activity coefficient 1, no lambda.
- `components/barite.dat` solid phase `bariteMonnin1999`, log Ksp -10.005 (Eq. 13). It declares `sameSolidAs barite;` and the Ba-SO4 pair record names it in `solidPhases ( bariteMonnin1999 );`, so on `pitzerHMW` the row `SI_barite` is on this constant and on Davies on the catalogue's -9.88: one row per run, and the run says which. Name `barite` in the case, never the phase.
- `parameters/Pitzer/lambda/H4SiO4-{Na,K,Ca,Mg,SO4,Cl,HCO3}.dat` (Azaroual 1997 Table 1). The SiO2(am) Ksp is the unchanged `silica.dat` SiO2a (-2.71); Azaroual prints none.

A case that speciates Ba or H4SiO4 copies these records into its `constant/` (self-contained rule). Totals are entered as master ions `Ba` and `H4SiO4`. Theory: label `sec:c661-barite-silica`.
