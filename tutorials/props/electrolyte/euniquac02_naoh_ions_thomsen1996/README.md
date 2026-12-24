# euniquac02_naoh_ions_thomsen1996 -- the heat of dilution of sodium hydroxide from the ions alone

**What it is.**  The owner's acceptance test of the extended UNIQUAC set of Thomsen, Rasmussen &
Gani (1996): water, Na+ and OH- on the set's Tables 1-3, nothing fitted here, and the apparent
relative molal enthalpy L_phi of NaOH at 25 C from the analytic temperature derivative of the ONE
excess Gibbs function (L_phi = -R T^2 sum n_i d ln gamma_i/dT / n_NaOH, eqs. 6 and 9 of the
paper).  Held to the measured values of Parker, NSRDS-NBS 2 (1965), Table XIV A, over the WHOLE
printed range (0.000111-22.2 mol/kg, 67 rows), in three bands.  Tier: witness.

## What it prints

| band | rows | extended UNIQUAC (ions alone) AAD | Pitzer NaOH case (`enthalpy_naoh_water`, Na-OH dbeta/dT fitted to this table 0.1-6 m) AAD |
|---|---|---|---|
| m <= 1 mol/kg | 28 | **66.5 J/mol**<!--golden: diag naoh25_phiL Lphi_AAD_band0_Jmol--> | 15.9 J/mol |
| 1 < m <= 6 mol/kg | 18 | **64.7 J/mol**<!--golden: diag naoh25_phiL Lphi_AAD_band1_Jmol--> | 23.6 J/mol |
| m > 6 mol/kg | 21 | **3256 J/mol**<!--golden: diag naoh25_phiL Lphi_AAD_band2_Jmol--> | 4101 J/mol |

Inside the set's own OH- window (6 mol/kg, 1996 p. 3675) the model draws the shape of the table
from the ions alone: the rise to a maximum near 0.2-0.3 mol/kg, the fall below zero near
3 mol/kg and the recrossing near 4 mol/kg.  It is low at the maximum (380 against 490 J/mol at
0.2 mol/kg).  ABOVE 6 mol/kg IT FAILS: it falls short of the steep rise, -32 % at 6.9 mol/kg and
-60 % at 22.2 mol/kg (7150 against 17824 J/mol).  The Pitzer case, fitted to this very table up
to 6 mol/kg, is closer below 6 and overshoots above (+126 % at 22.2 mol/kg).  Nothing was tuned.

The rows are printed in the run log (`L_phi row ...`); the Pitzer column was measured by evaluating
the `pitzerActivity` op of `enthalpy_naoh_water` at the same 67 molalities (design note
`docs/design/extended-uniquac-thomsen1996.md`).

Theory Guide `sec:extended-uniquac` (paragraph `sec:extended-uniquac-package`).
