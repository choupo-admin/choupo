# mea01_austgen1989 -- the Austgen (1989) eNRTL model of MEA + CO2 + water, held to two independent measurements

**What it is.**  The reactive package of 30 wt % monoethanolamine (MEA) + CO2 + water on the
parameter SET of Austgen, Rochelle, Peng & Chen (1989), `data/standards/parameters/eNRTL/Austgen1989/`
(true species MEA, MEAH+, MEACOO-, HCO3-, CO3--, CO2, water; the set's own K(T), Henry
constant for CO2 and vapour pressure of MEA), run through the `loadedSolvent` operation
of `choupoProps`.  The operation takes the solvent at a CO2 loading (mol CO2 per mol MEA),
speciates it, and returns (a) the CO2 partial pressure of the incipient vapour and
(b) the differential heat of absorption, the central difference of the package's liquid
enthalpy at constant T and P minus the ideal-gas enthalpy of CO2.  Nothing is fitted
here: the set is the paper's, the measurements are not in its regression (Austgen
fitted Lee et al. 1976; Jou et al. 1995 and Kim & Svendsen 2007 came later).

## Sources

| what | source | where |
|---|---|---|
| model, parameters | Austgen, Rochelle, Peng & Chen, Ind. Eng. Chem. Res. 28 (1989) 1060-1073 | Tables I-V, pp. 1064-1067 |
| p_CO2 over 30 wt % MEA, 40 and 120 C | Jou, Mather & Otto, Can. J. Chem. Eng. 73 (1995) 140-147 | Table 2, pp. 142-143 (the columns total P, p_CO2, loading by gas chromatography, read from the page images) |
| differential heat of absorption at 40 C | Kim & Svendsen, Ind. Eng. Chem. Res. 46 (2007) 5803-5809 | Table 1, 30 wt % MEA, two runs |

## What it prints

**CO2 partial pressure against Jou et al. 1995, Table 2** (model/measured; the ideal-vapour
package is trusted to 300 kPa total, so the rows with a total pressure up to 300 kPa form the
group of the AAD, the rows above are printed beside it and not counted).

At 40 C (313.15 K):

| total P [kPa] | loading | group | measured p_CO2 [kPa] | model p_CO2 [kPa] | model/measured |
|---|---|---|---|---|---|
| 200 | 0.0888 | within40 | 0.00147 | 0.001976<!--golden: diag jou40 j40_P200_a0p0888_p_kPa--> | 1.34<!--golden: diag jou40 j40_P200_a0p0888_ratio--> |
| 200 | 0.203 | within40 | 0.00896 | 0.01108<!--golden: diag jou40 j40_P200_a0p203_p_kPa--> | 1.24<!--golden: diag jou40 j40_P200_a0p203_ratio--> |
| 300 | 0.365 | within40 | 0.0677 | 0.1103<!--golden: diag jou40 j40_P300_a0p365_p_kPa--> | 1.63<!--golden: diag jou40 j40_P300_a0p365_ratio--> |
| 210 | 0.461 | within40 | 0.604 | 1.217<!--golden: diag jou40 j40_P210_a0p461_p_kPa--> | 2.01<!--golden: diag jou40 j40_P210_a0p461_ratio--> |
| 220 | 0.513 | within40 | 2.57 | 11.51<!--golden: diag jou40 j40_P220_a0p513_p_kPa--> | 4.48<!--golden: diag jou40 j40_P220_a0p513_ratio--> |
| 230 | 0.557 | within40 | 8.09 | 57.14<!--golden: diag jou40 j40_P230_a0p557_p_kPa--> | 7.06<!--golden: diag jou40 j40_P230_a0p557_ratio--> |
| 210 | 0.609 | within40 | 36.1 | 188.8<!--golden: diag jou40 j40_P210_a0p609_p_kPa--> | 5.23<!--golden: diag jou40 j40_P210_a0p609_ratio--> |
| 110 | 0.646 | within40 | 103 | 346.2<!--golden: diag jou40 j40_P110_a0p646_p_kPa--> | 3.36<!--golden: diag jou40 j40_P110_a0p646_ratio--> |
| 300 | 0.709 | within40 | 293 | 762.1<!--golden: diag jou40 j40_P300_a0p709_p_kPa--> | 2.60<!--golden: diag jou40 j40_P300_a0p709_ratio--> |
| 600 | 0.794 | above40 | 593 | 1670<!--golden: diag jou40 j40_P600_a0p794_p_kPa--> | 2.82<!--golden: diag jou40 j40_P600_a0p794_ratio--> |
| 1000 | 0.844 | above40 | 993 | 2409<!--golden: diag jou40 j40_P1000_a0p844_p_kPa--> | 2.43<!--golden: diag jou40 j40_P1000_a0p844_ratio--> |

AAD of ln p over the 9 rows within 300 kPa: **0.997**<!--golden: diag jou40 AADlnp_within40--> (all rows the same sign: the model is HIGH, a factor e^0.997 = 2.7 on the geometric mean); the 2 rows above 300 kPa: **0.961**<!--golden: diag jou40 AADlnp_above40-->.

At 120 C (393.15 K):

| total P [kPa] | loading | group | measured p_CO2 [kPa] | model p_CO2 [kPa] | model/measured |
|---|---|---|---|---|---|
| 250 | 0.00333 | within120 | 0.00202 | 0.005312<!--golden: diag jou120 j120_P250_a0p00333_p_kPa--> | 2.63<!--golden: diag jou120 j120_P250_a0p00333_ratio--> |
| 350 | 0.0112 | above120 | 0.0221 | 0.04632<!--golden: diag jou120 j120_P350_a0p0112_p_kPa--> | 2.10<!--golden: diag jou120 j120_P350_a0p0112_ratio--> |
| 400 | 0.0247 | above120 | 0.0984 | 0.1844<!--golden: diag jou120 j120_P400_a0p0247_p_kPa--> | 1.87<!--golden: diag jou120 j120_P400_a0p0247_ratio--> |
| 300 | 0.119 | within120 | 2.29 | 3.138<!--golden: diag jou120 j120_P300_a0p119_p_kPa--> | 1.37<!--golden: diag jou120 j120_P300_a0p119_ratio--> |
| 350 | 0.349 | above120 | 46.8 | 85.51<!--golden: diag jou120 j120_P350_a0p349_p_kPa--> | 1.83<!--golden: diag jou120 j120_P350_a0p349_ratio--> |
| 300 | 0.403 | within120 | 122 | 199.5<!--golden: diag jou120 j120_P300_a0p403_p_kPa--> | 1.64<!--golden: diag jou120 j120_P300_a0p403_ratio--> |
| 400 | 0.444 | above120 | 222 | 378.8<!--golden: diag jou120 j120_P400_a0p444_p_kPa--> | 1.71<!--golden: diag jou120 j120_P400_a0p444_ratio--> |
| 600 | 0.473 | above120 | 422 | 572.5<!--golden: diag jou120 j120_P600_a0p473_p_kPa--> | 1.36<!--golden: diag jou120 j120_P600_a0p473_ratio--> |
| 1000 | 0.536 | above120 | 822 | 1159<!--golden: diag jou120 j120_P1000_a0p536_p_kPa--> | 1.41<!--golden: diag jou120 j120_P1000_a0p536_ratio--> |

AAD of ln p over the 3 rows within 300 kPa: **0.591**<!--golden: diag jou120 AADlnp_within120-->; the 6 rows above 300 kPa: **0.526**<!--golden: diag jou120 AADlnp_above120-->.  Only three rows of Jou's 120 C isotherm lie within the package's ideal-vapour limit, so this AAD is thin.

**Differential heat of absorption at 40 C against Kim & Svendsen 2007** (kJ per mol CO2):

| loading | Kim run | measured | model | model - measured |
|---|---|---|---|---|
| 0.211 | 1 | 85.31 | 84.54 | -0.77<!--golden: diag heat40 kim_run1_L0p211_qdev_kJmol-->|
| 0.210 | 2 | 81.53 | 84.52 | +2.99<!--golden: diag heat40 kim_run2_L0p210_qdev_kJmol-->|
| 0.494 | 1 | 84.07 | 78.12 | -5.95<!--golden: diag heat40 kim_run1_L0p494_qdev_kJmol-->|
| 0.507 | 2 | 73.57 | 74.93 | +1.37<!--golden: diag heat40 kim_run2_L0p507_qdev_kJmol-->|

The four measured values are judged against ONE band, Kim & Svendsen's own stated
uncertainty of the molar heat of absorption, +-2.2 % (p. 5806: 1.9 % in the heat released,
1.2 % in the CO2 added).  The band was not chosen from the deviations.  Two rows agree
(loading 0.211 run 1, -0.9 %; 0.507 run 2, +1.9 %) and are `anchor` rows.  Two do NOT
(0.494 run 1, -7.1 %; 0.210 run 2, +3.7 %): they are pinned as the model's own value
(a self-recorded row, like the Jou rows), not as anchors, because the model misses the
measurement beyond its uncertainty.  The Jou rows are not anchored either (below).

## The two findings, in plain words

1. **Austgen's p_CO2 runs above Jou's: 1.2 to 7 times at 40 C, 1.4 to 2.6 times at 120 C.**
   Close at low loading (1.2 at 0.203, 1.6 at 0.365), worst around loading 0.5-0.6 (4.5 at
   0.513, 7.1 at 0.557, 5.2 at 0.609), 2.6 at 0.709.  This is a property of the 1989 model, not of
   the engine: the engine reproduces Austgen's own model (the Table V mole-fraction
   constants K_mc 0.03941 at 40 C and 0.1802 at 120 C to 4 digits, the paper's Fig. 9 by
   hand) and the set was regressed on earlier data (Lee et al. 1976), not on Jou's.  The
   discrepancy is stated, not tuned away.  Rows with a model p_CO2 above 300 kPa (loading
   0.646 and above at 40 C) are beyond the ideal-vapour package's own limit and
   weigh little.
2. **The heat of absorption agrees with Kim's measurement within its 2.2 % uncertainty at 2
   of 4 points; the other two miss (-7.1 %, +3.7 %), though inside the scatter of Kim's two runs.**  At 0.21 the model (84.5) is 0.8 kJ/mol below run 1 (85.3) and
   3.0 kJ/mol above run 2 (81.5); at 0.507 it is 1.4 above run 2 (73.6); at 0.494 it is 6.0 kJ/mol below
   run 1 (84.1), a point where Kim's own two runs differ by about 10 kJ/mol between
   neighbouring loadings.  The set was fitted to VLE only: this heat is a PREDICTION from
   K(T), the Henry constant and the activity-coefficient temperature derivative.

## What is held beside it (not this case's golden)

* `test/enrtl_mixed_aqueous_check.cpp:308-322`: the Table V identity, K_mc through the
  kernel's gamma_MEA at infinite dilution, 0.03941 (40 C) and 0.1802 (120 C) against the paper.
* `test/enrtl_caloric_check.cpp`: H^ex against the central difference of the Gibbs energy
  on T (Gibbs-Helmholtz on every set K), the h^E,inf of MEA in water at 25 C =
  -11.994 kJ/mol (calorimetry near -12), and the heat at 40 C quoted above.
* Touhara et al. 1982 (excess enthalpy of MEA-water) is NOT in hand: the excess-enthalpy
  leg of the model is held by the identity above and by h^E,inf, not by that data.

## Limits

* Austgen's windows: step 6a (MEA protonation) is fitted 0-50 C, the CO2 gas-liquid K
  0-100 C, water's permittivity law 0-100 C.  The 120 C rows extrapolate all three; the run
  announces it.
* The ideal-vapour package is limited to 300 kPa total; above it the model p_CO2 is not a
  fugacity.
* MEA has no liquid heat capacity record: its liquid enthalpy falls back to h_ig - Hvap(T)
  (announced).  MEA's vapour pressure record is interim (auto-promoted, not reviewed).
