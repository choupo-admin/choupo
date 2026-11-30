# K-Na-Cl: a CHECK of the catalogue's theta(K,Na) and psi(K,Na,Cl) on Farelo 1993

Curation case (DEV.md 4c C570, slice S5).  Runs under `choupoProps`.  No
record is written or promoted; nothing under `data/standards/` changes.

## What it does

The catalogue carries theta(K,Na) = -0.012 and psi(K,Na,Cl) = -0.0015
(Harvie, Moller & Weare 1984 via PHREEQC `pitzer.dat`).  This case prices the
measured NaCl and KCl crystallisation fields of the NaCl + KCl + water system
with those values HELD (`hold {}` of `electrolyteMixingFit`: no fit, the
residual and the re-solved solubility of every row printed), and then, beside
them, fits theta and psi case-locally on the same rows as a diagnostic (no
proposal), with the fit on each field alone.  No temperature slope is
fitted: the K-Cl pair record is flat in T and leaves about 0.11 in ln IAP at
its own saturation near 340 K (review defect 2), far above the mixing
signal; the check therefore stays within 293.0-303.3 K.  K(T) of halite and
sylvite and both pair records are the catalogue's, held.

## Sources

| file in `constant/experiments/` | source | rows |
|---|---|---|
| `NaCl-KCl-water-Farelo1993-T1.dat`, `-T3.dat`, `-T4.dat` | Farelo, von Brachel & Offermann, Can. J. Chem. Eng. 71 (1993) 141-146: Table 1 p. 142 (the two pure-salt solubilities), Table 3 p. 143 (NaCl field at 50, 100, 150 g KCl/kg water), Table 4 p. 143 (KCl field at 50, 100, 150 g NaCl/kg water); g of salt per kg of water as published | 34, 33, 35 |
| `NaCl-KCl-water-Farelo1993-T1-molkg.dat`, `-T34-molkg.dat` | the files above converted to mol/kg (m = (g/kg)/MW, MW 58.44 and 74.551 g/mol of the catalogue), because the operation reads `m_<salt>_molkg`; arithmetic only | 34, 68 |

## What it printed (293.0-303.3 K ternary rows; run recorded in `expected`)

| held (theta -0.012, psi -0.0015) | rows | AAD | max | mean signed |
|---|---|---|---|---|
| NaCl field, solubility error | 9 | 1.22 % | 1.43 % | -1.22 % |
| KCl field, solubility error | 8 | 1.11 % | 2.84 % | -1.11 % |

The NaCl field is low everywhere by 1.0-1.4 %.  Its binary row (pure NaCl,
293-302 K) is already low by 0.9-1.1 % (ln IAP - ln K = +0.03 to +0.04), so
the catalogue K(T) of halite, not the mixing terms, carries most of it (the
same leak that made the NH4-Na-Cl fit refuse; see that case).  The KCl field
is within 0.5 % at 298 K and runs to -2.8 % at 303 K: its own binary is
+0.2 % at 298.1 K and -2.7 % at 303.8 K, i.e. the slope of the flat K-Cl
pair.  Over the whole 293-344 K range (`held_allT`) the KCl field reaches
-18.7 % and the NaCl field +5 %, and the pure KCl binary reaches -20.8 % at
362.9 K: the temperature form of the K-Cl pair, not theta or psi, is the
limit above 303 K.

Case-local fit on the 17 rows (`fit_298`): theta +0.006 +/- 0.010,
psi -0.0067 +/- 0.0020, correlation -0.993; in-sample AAD 0.59 %, max 1.8 %;
but the two fields DISAGREE (NaCl field alone theta -1.06 +/- 0.43,
KCl field alone +0.29 +/- 0.04), grade `refused`.  The fit is not a record.

## Verdict

The catalogue values are neither confirmed nor refuted at 298 K: they leave
1.1-1.2 % AAD (max 2.8 %), of which the single-salt K(T) and pair records
account for a similar amount at the pure-salt end-points, and the data cannot
fix theta and psi apart from them (the fields disagree).  Nothing is
promoted; a K-Cl temperature form held to high-temperature binary data is the
prerequisite for any slope (queued separately).
