# Li-CO3: Pitzer beta1 and its slope in T from the solubility of Li2CO3

Curation case (DEV.md 4c C696, slice S2b-1R).  Runs under `choupoProps`.
It is the trace of `data/standards/parameters/Pitzer/pairs/Li-CO3.dat`
(`origin fitted`).

## Why a fit

The set printed by Cheng, Li & Cheng (2013, Table 3) with the solubility
constant of its Table 2 does not reproduce the paper's own Table 5: read
digit for digit, the model's solubility rises with temperature (0.164 mol/kg
at 20 C, 0.427 at 40 C, no saturation above 50 C) where the measured one
falls, and beta1 runs to -13.5 at 90 C.

## What is held, and why

`K(T)` of the solid is the STANDARD-STATE constant of
`components/zabuyelite.dat` (phase `zabuyelite`): formation data of the solid
(Wagman et al. 1982, Table 98:Li, p. 2-296) and of the two ions, with a
constant heat capacity of reaction.  It is never fitted, so the pair cannot
trade against it.

| constant | log K, 25 C | log K, 90 C | gamma_pm asked at saturation, 25 C | 90 C |
|---|---|---|---|---|
| standard state (held here) | -3.1006 | -3.9481 | 0.336 | 0.287 |
| Cheng 2013, Table 2 (not used) | -2.9343 | -4.0816 | 0.382 | 0.259 |
| Debye-Hueckel term alone | | | 0.327 | 0.341 |

(gamma_pm = (K / 4 m^3)^(1/3) at the measured molality, no hydrolysis; the
ionic strength falls from 0.52 to 0.32 mol/kg over the span.)

## What is fitted

Two numbers: `beta1` at 298.15 K and its slope in T (one basis word, `T`).
The data are one molality per temperature, so they fix one number per
temperature and its trend; `beta0`, `beta1` and `Cphi` are not separable on
them.  `beta0` and `Cphi` are HELD at zero (not measured as zero).  The trend
is put on `beta1` because its weight dies with ionic strength: the fit says
least where it has no data.

| words | AAD of the solubility | largest |
|---|---|---|
| 1 (beta1 constant) | 9.7 % | 16.9 % |
| 2 (beta1 and its slope) | 0.89 % | 1.95 % |

The two laboratories (below) differ by 1.6 % on average, so a third word
would fit scatter.

## The search

`bin/curate/fit_pair_series_solubility.py data/curation/electrolytes/Li-CO3`:
Gauss-Newton on `ln(m_model / m_measured)`; each evaluation is a run of this
case's nine `speciate` operations with a trial record (pH solved, carbonate
hydrolysed: 2 % at 25 C, 11 % at 90 C).  No property operation regresses a
pair's temperature series on solubilities yet.  `--check` exits 1 when the
catalogue record's two numbers are not the fit's.

Result: beta1(298.15 K) = 0.218036 +- 0.029; slope = -0.0224225 +- 0.00088
per K; correlation -0.73.  beta1 is 0.330 at 20 C and -1.239 at 90 C.

## Evidence

| role | source | rows |
|---|---|---|
| fitted | Cheng, Li & Cheng, J. Chem. Thermodynamics 67 (2013) 74-82, Table 5 (`constant/experiments/Li-CO3.dat`) | 9, 20-90 C |
| check, not fitted | Wang, Du & Wang, J. Chem. Eng. Data 63 (2018), doi:10.1021/acs.jced.7b01012, Table 2 (anchor rows of `tutorials/props/electrolyte/lithium03_li2co3_solubility_T`) | 7, 20-80 C |

| T / C | model | Cheng (fitted) | error | Wang (check) | error |
|---|---|---|---|---|---|
| 20 | 0.17690 | 0.18041 | -1.95 % | 0.18409 | -3.91 % |
| 25 | 0.17313 | 0.17353 | -0.23 % | | |
| 30 | 0.16894 | 0.16893 | +0.00 % | 0.16756 | +0.82 % |
| 40 | 0.15953 | 0.15648 | +1.95 % | 0.15537 | +2.68 % |
| 50 | 0.14912 | 0.14819 | +0.63 % | 0.14872 | +0.26 % |
| 60 | 0.13806 | 0.13706 | +0.73 % | 0.13877 | -0.51 % |
| 70 | 0.12671 | 0.12596 | +0.60 % | 0.13104 | -3.30 % |
| 80 | 0.11536 | 0.11542 | -0.05 % | 0.11795 | -2.19 % |
| 90 | 0.10427 | 0.10622 | -1.83 % | | |
| AAD | | | 0.89 % | | 1.95 % |

## Limits

One salt in water, ionic strength 0.32 to 0.54 mol/kg.  Not a description of
concentrated Li-CO3 solutions or of Li2CO3 in a brine (that needs the mixing
terms with lithium).  The slope in T is not a heat (`calorimetricFit false`).
The heat capacity of reaction behind K(T) is known to about 40 J/(mol K),
which moves the slope between about -0.019 and -0.026 per K.
