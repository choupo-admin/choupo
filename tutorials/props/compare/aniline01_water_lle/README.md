# aniline01_water_lle -- the aniline + water liquid-liquid pair, fitted by the engine

**Status: FIT-CONSISTENCY ONLY.  This pair has no independent experimental
anchor yet.**  Every number below reproduces the evaluators' curve the pair was
fitted to; none of it is a test against a measurement the fit did not see.  The
independent check is the heteroazeotrope of aniline + water at 1 atm
(Griswold et al. 1940, vapour-liquid data), which is outside the evaluators'
regression and tests the pair and both vapour pressures together.  That paper
has been requested and is not read; until it is, the heteroazeotrope below is a
PREDICTION and nothing more.

## What it does

`fitParameters` (`kind composite`, one `LLE` block, `sigmaRelative 0.01`) fits two
candidate models to the same twenty numbers (ten temperatures, 283.15-373.15 K
every 10 K, both liquids), then the case reads the answer back:

| model | form | free numbers | worst relative error of x_aniline | judged against the band `maxLLE 0.001` |
|---|---|---|---|---|
| UNIQUAC | A_ij = a + b T + c T^2 (`UNIQUAC.cpp:96`), r, q from the records | 6 | 0.11 % (6.4e-4 absolute) | fitConsistent |
| NRTL | tau = a + b/T, alpha 0.3 fixed (`NRTL.cpp:116`) | 4 | 8.1 % (0.031 absolute) | notFitConsistent |

**Chosen: UNIQUAC.**  NRTL's misfit is systematic (a different shape in T, not
noise) and is the temperature form, not the data.  The band was declared in
`system/propsDict` before the run.  The UNIQUAC pair is the case's own record,
`constant/parameters/UNIQUAC/aniline-water.dat`; the NRTL result stays in the
log and in `fit_nrtl`'s tables only.

UNIQUAC, chi2 0.0599, 14 degrees of freedom, 60 iterations:
a_ij = -584.399 K, b_ij = 5.22610, c_ij = -0.0092075 1/K;
a_ji = -74.4143 K, b_ji = 0.956439, c_ji = -0.00112379 1/K
(i = aniline, j = water).  The six numbers are correlated to 0.999: they are ONE
smooth curve, not six physical quantities.  NRTL: a_ij -2.1267, b_ij 924.576 K,
a_ji 3.14506, b_ji 332.548 K.

## The evidence

The targets are the evaluators' smoothing curve (Goral et al., J. Phys. Chem.
Ref. Data 41 (2012) 043108, section 2.1, Eqs. 1-2 on p. 043108-4: T_c 439.0 K,
x_c 0.16, a = 2.40, -4.003, -4.63, b = 2.08, -0.573, -6.01), evaluated on the
10 K grid; no table is transcribed.  The equations reproduce the printed
reference values of Table 2 (p. 043108-5) and Table 3 (p. 043108-6) to the last
digit (298.2 K: 7.27e-3 / 0.2205 against 7.26e-3 / 0.220; 333.2 K: 9.30e-3 /
0.2674 against 9.30e-3 / 0.267).  The grid is declared in the dataset's header
before the run.

## Residuals per point

Relative error of x_aniline in each liquid, in per cent of the curve
(= the engine's scaled residual, sigma 1 %).  Water-rich liquid = x1 of Eq. 1;
aniline-rich liquid = 1 - x2 of Eq. 2.

| T, K | UNIQUAC water-rich | UNIQUAC aniline-rich | NRTL water-rich | NRTL aniline-rich |
|---|---|---|---|---|
| 283.15 | -0.09 | +0.02 | -7.32 | +3.93 |
| 293.15 | +0.04 | +0.01 | -2.51 | +2.31 |
| 303.15 | +0.08 | +0.00 | +1.18 | +0.92 |
| 313.15 | +0.06 | -0.01 | +3.67 | -0.23 |
| 323.15 | +0.01 | -0.02 | +4.90 | -1.10 |
| 333.15 | -0.04 | -0.04 | +4.84 | -1.64 |
| 343.15 | -0.08 | -0.04 | +3.48 | -1.80 |
| 353.15 | -0.07 | -0.03 | +0.85 | -1.49 |
| 363.15 | -0.01 | +0.01 | -3.03 | -0.60 |
| 373.15 | +0.11 | +0.10 | -8.11 | +1.05 |

## The 333.15 K tie line of Grenner et al. 2006 (FIT-CONSISTENCY, not an anchor)

Grenner et al. (Ref. 4 of Goral) measured 333.15 K: water in aniline x2 = 0.265
and 0.285 (both "R", recommended, Table 3, p. 043108-6; reference value 0.267);
aniline in water 8e-3 (flagged "D", doubtful, Table 2, p. 043108-5; reference
9.30e-3).  The UNIQUAC pair gives x2 = 0.2676 and x1 = 0.00929 at 333.15 K.
Those recommended points are INSIDE the evaluators' regression, so this
agreement is fit-consistency: it shows the fit follows the curve, which was
already built through those points.  Griswold et al. 1940 (298-323 K mutual
solubility) is inside it too.

## Prediction: the heteroazeotrope at 1 atm (a PREDICTION)

From the same UNIQUAC pair, the catalogue's vapour pressures (ideal-gas vapour)
and the two-liquid state: the bubble pressure is the same on both liquid layers
at every temperature (checked to 1e-8 relative), and crosses 101.325 kPa at

**T = 372.25 K (99.1 C); the vapour holds x_aniline = 0.0422 (mole), about 18 %
by mass; the layers are x_aniline = 0.0144 (water-rich) and 0.640
(aniline-rich).**

Not an anchor: the aniline vapour pressure here is the record's Antoine law
evaluated 48 K below its declared range (420.7-623.15 K), the engine announces
this, and the vapour composition moves by about its own relative error (the
spec's estimate: 15 %).  Reading Griswold 1940 closes this question; until
then, "no independent anchor yet".

## Infinite dilution and out-of-grid behaviour (the guard against six numbers
being a polynomial through a curve)

gamma_inf of aniline in water 137.8 (298.15 K), 108.1 (333.15 K), 79.5
(363.15 K), 70.3 (373.15 K); gamma_inf of water in aniline 6.60, 5.54, 4.54,
4.21: smooth and monotone in T.  Outside the grid, against Eqs. 1-2:
at 393.15 K UNIQUAC gives 0.5673 / 0.01988 (water-rich x_aniline) against the
evaluators' 0.5637 / 0.01981 (+0.6 % / +0.4 %), NRTL 0.607 / 0.0155 (+8 % /
-22 %).  At 421.15 K (48 K past the grid; the evaluators' curve is 0.410 / 0.0370,
the critical point is 439 K) UNIQUAC predicts ONE liquid, NRTL 0.559 / 0.0190.
**Declared validity: 283-373 K, usable to about 393 K; do not use above.**

## Not here

No data/standards record: the pair stays in this case.  No vapour-liquid
evidence enters the fit.  The aniline and nitrobenzene record values are third-party
imports (separate curation row).  Two-liquid family: this is the only case with a
fitted aniline-water pair; no other case anchors it.

## Run

`runCase tutorials/props/compare/aniline01_water_lle` (about one second).
