# vlle12_h2_aniline_water_separator -- how much H2 each liquid carries away

The cold separator after nitrobenzene hydrogenation: feed 5 H2 / 10 aniline /
20 water kmol/h at 353.15 K, drum at 313.15 K and 10 bar.  Two liquids on one
UNIQUAC surface (aniline-water, the case's own record copied from
`aniline01_water_lle`), H2 a mixed-solvent Henry solute over (aniline water)
(Theory Guide `sec:henry-mixed`), ideal-gas vapour.

## Result

| stream | flow (kmol/h) | x_H2 | other |
|---|---|---|---|
| vapour | V/F = 0.1436 | y_H2 = 0.9924 | |
| anilineRich | 12.943 | 8.34e-4 | x_aniline 0.7620 |
| waterRich | 17.032 | 1.35e-4 | x_aniline 0.00795 |

Duty -43.015 kW (cooling water).  Mass 100.000 %, element 0.0000 %, energy
residual 0.000 kW: the closures hold.

## What it is not

Not a validated solubility.  H2-aniline is one measurement (Srebniak et al.
2017), with no second source; the mixed rule in a wet aniline is Poling's
exception (aqueous-organic solvents); the family's anchor (Radhakrishnan et al.
1983) is not in hand.  The comparison with Srebniak's Fig. 9 in
`henry_mixed02_h2_aniline_nitrobenzene` cannot discriminate rules, because the
paper's mixtures lie below both of its own pure constants.  Both liquids are
announced NOT certifiable: the decorator has no interval enclosure.  The UNIQUAC
pair is fit-consistency only (fitted to Goral et al. 2012 in
`aniline01_water_lle`).
