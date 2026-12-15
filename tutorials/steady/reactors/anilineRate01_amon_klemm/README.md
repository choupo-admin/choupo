# anilineRate01_amon_klemm -- the nitrobenzene hydrogenation rate law against its own paper

Gas-phase nitrobenzene + 3 H2 -> aniline + 2 H2O on Pd/alumina, the law of
Amon et al., Chem. Eng. Process. 38 (1999) 395, Eq. 7 and Table 1 (the same
numbers in Klemm et al., Chem. Eng. Sci. 56 (2001) 1347, Eq. 1 and Table 1),
integrated in nine isothermal plug-flow reactors (`pfr`, 548.15 K, 101.325 kPa,
0.15 g of catalyst: `V_R` 1.5e-7 m3 x `catalystLoading` 1000 kg/m3) against the
nine integral runs of the paper's Figs. 7/8.

## The reading this case rests on

Taken as printed, `r = k K_NB K_H2 p_NB p_H2^0.5 / (1 + K_NB p_NB + K_H2 p_H2^0.5)^2`
with `k = 1.86e-4 exp(-10 kJ/mol / RT)` under-predicts Figs. 7/8 by a factor of
270 to 500.  Read with the printed k as the LUMPED constant k K_NB K_H2 (unit
kmol kg-1 s-1 kPa-1.5), the numerator carries no K_NB K_H2 and the law
reproduces the figures with the printed numbers and NO rescale.  This is
Choupo's reading of a printed table, tested by the nine rows below.

## What is declared

* Flow: 1095 ml/min metered at 298.15 K and 101.325 kPa = 2.685425e-03 kmol/h,
  nitrogen the balance.  The paper does not say at which temperature the
  1095 ml/min is metered: at 548 K the same comparison needs a multiplier of
  0.57 on k; the void fraction of Eq. 6 (eps beside rho) is the second
  unresolved factor.  Together: scale uncertain within a factor of about 1.8.
* Hydrogen is allowed to deplete: at p_NB 6.8 / p_H2 10.1 the feed is at
  H2:NB = 1.49, below stoichiometric (3), and 79 % of the hydrogen is used.
* Validity: T 548-698 K announced (698 K is the end of the paper's range).
  The inlet pressure plan 1.7-6.8 / 10.1-40.4 kPa is not enforced on LOCAL
  pressures along the bed, which fall below it by reaction.  No pellet, no
  coking (Klemm Eqs. 6-8); eta = 1 is announced by the run.

## The nine runs

dp_NB = p_NB,in x X_NB, the convention of the figures (drop of the
nitrobenzene partial pressure).  "Read" is Choupo's own reading of the plotted
points of Figs. 7/8 (p. 399) on the page image, uncertainty about 0.1 kPa
(7 % at 1.4 kPa, 12 % at 0.8 kPa).

| p_NB in, kPa | p_H2 in, kPa | X_NB | X_H2 | computed dp_NB, kPa | read dp_NB, kPa | deviation |
|---|---|---|---|---|---|---|
| 1.7 | 10.1 | 0.4575 | 0.231 | 0.778 | 0.80 | -2.8 % |
| 1.7 | 20.2 | 0.5017 | 0.127 | 0.853 | 0.95 | -10.2 % |
| 1.7 | 40.4 | 0.5230 | 0.066 | 0.889 | 0.95 | -6.4 % |
| 3.4 | 10.1 | 0.4385 | 0.443 | 1.491 | 1.40 | +6.5 % |
| 3.4 | 20.2 | 0.4917 | 0.248 | 1.672 | 1.65 | +1.3 % |
| 3.4 | 40.4 | 0.5172 | 0.131 | 1.759 | 1.85 | -4.9 % |
| 6.8 | 10.1 | 0.3911 | 0.790 | 2.659 | 2.75 | -3.3 % |
| 6.8 | 20.2 | 0.4692 | 0.474 | 3.191 | 3.20 | -0.3 % |
| 6.8 | 40.4 | 0.5050 | 0.255 | 3.434 | 3.50 | -1.9 % |

Deviations -10.2 % to +6.5 %.  An independent integration at constant
total flow gave -10.5 % / +5.8 %; the engine keeps the mole change (4 -> 3 per
unit extent), and the 3.4 / 10.1 point is 0.7 points above that band, inside
the 0.1 kPa reading error.

## What it is not

Not a plant: the intrinsic rate law at 548 K against the integral reactor the
authors fitted it on.  At 300 kPa and 573 K the same law is an extrapolation in
hydrogen pressure.  Mass and element balances close to 0.0000 %.
