# packedAbsorber06_tontiwachwuthikul_T05 -- run T5 of Tontiwachwuthikul, Meisen and Lim (1992) on the reactive packed absorber

Table 1 of Tontiwachwuthikul, Meisen and Lim, Chem. Eng. Sci. 47 (1992) 381: CO2 from N2 into aqueous NaOH, 0.1 m column,
4.35 m of 12.7 mm ceramic Berl saddles.  Liquid 13.5 m3/(m2 h), gas 14.8 kmol/(m2 h) of inert at 103.15 kPa, NaOH 0.86 kmol/m3
measured at z' = 0 (the paper's feed column says 1.2), temperature the mean of the measured liquid profile.  `interface reactiveFilm;`
with the Pohorecki and Moniuk (1988) record `PohoreckiMoniuk1988-CO2-OH`, 30 segments.  Measured recovery 78.4 %.

It is REFUSED by the slow-regime bound of the reactive film (Ha < 3 AND Da_b < 10) near the bottom, where the measured liquid has lost its hydroxide (0.05 to 0.2 kmol/m3 at the last tap).  The bulk-equilibrium hypothesis of the film model does not hold there; the bulk-reaction regime is not built (design stage R, section 7b).  The bound is not lowered.  The run exits 2 and the shipped case carries `.expect-refusal`.

These are COMPARISON rows, not anchors: nothing is tuned and the bound is not lowered.  The packing is a case-local STAND-IN
(`constant/assets/Berl-ceramic-13-hydraulics-standin.dat`): the Berl saddle's C_S, C_Fl, C_P0 are blank in Billet and Schultes
Table 2a and are borrowed from 25 mm ceramic Raschig rings (estimated, unverified); they touch holdup, flood and pressure drop,
not Onda's area and film coefficients.  Liquid density 1000 + 41.5 c kg/m3 and the water balance 40 kg/kmol NaOH are inputs of this case.

## All twelve runs (this case is run T5; the others are the sibling folders)

| run | L, m3/(m2 h) | T, C | NaOH at z'=0 (paper feed), kmol/m3 | measured recovery % (y_out %) | paper mass balance % | model recovery | model y_out | dev, points |
|---|---|---|---|---|---|---|---|---|
| T1 | 13.5 | 18.8 | 0.75 (1.2) | 75.6 (2.3) | +1.54 | 89.8 % | 0.99 % | +14.2 |
| T2 | 13.5 | 22.5 | 1.0 (1.2) | 73.1 (4.4) | -0.37 | slow-regime bound refused at cell 15 of 15 (z 3.14 m): Ha 0.610, Da_b 5.87 | - | - |
| T3 | 13.5 | 23.2 | 1.02 (1.2) | 62.2 (7.7) | +1.91 | slow-regime bound refused at cell 14 of 15 (z 2.93 m): Ha 0.511, Da_b 4.11 | - | - |
| T4 | 13.5 | 21.5 | 0.8 (1.2) | 89.4 (1.0) | +3.06 | 96.6 % | 0.33 % | +7.2 |
| T5 | 13.5 | 22.4 | 0.86 (1.2) | 78.4 (2.9) | -1.24 | slow-regime bound refused at cell 15 of 15 (z 4.21 m): Ha 0.756, Da_b 9.00 | - | - |
| T6 | 13.5 | 21.7 | 1.03 (1.2) | 86.8 (1.9) | -3.76 | outer iteration (W = A J0) stopped at 2e-6 after 40 passes, no film refusal | - | - |
| T7 | 9.5 | 25.3 | 2.0 (2.0) | 93.0 (1.25) | -1.78 | 97.9 % | 0.39 % | +4.9 |
| T8 | 9.5 | 27.1 | 2.5 (2.5) | 92.5 (1.7) | -2.23 | 98.0 % | 0.45 % | +5.5 |
| T9 | 13.5 | 23.6 | 2.0 (2.0) | 95.5 (1.0) | -5.69 | 99.2 % | 0.18 % | +3.7 |
| T10 | 13.5 | 21.6 | 1.5 (2.0) | 90.0 (1.75) | +1.50 | 98.5 % | 0.26 % | +8.5 |
| T11 | 13.5 | 26.4 | 1.53 (2.0) | 100.0 (0.0) | +1.20 | 99.94 % | 0.012 % | -0.06 |
| T12 | 13.5 | 26.4 | 1.9 (2.0) | 100.0 (0.0) | +1.42 | 99.97 % | 0.005 % | -0.03 |

AAD 5.5 points over 8 runs; the model removes more CO2 than the column in every run that gives a number below 100 % (by 3.7 to 14.2 points); T11 and T12 are measured at 100 % and the model is within 0.06 point of it

Where OH- is depleted the film model's bulk-equilibrium assumption fails and the engine refuses (T2, T3, T5; T6 stops on the
same profile).  The bulk-reaction regime is design stage R (section 7b), not built.  The five high-Ha runs (T7, T8, T10, T11, T12) converge
since C715 E1c (the film's molality step for a decreasing held solute is floored, Theory Guide); T7 and T8 end their outer iteration at
the 40-pass cap with the last change of the transfer 1.2e-10 and 8.6e-9 and W vs A J0 7.7e-10 and 5.0e-8, accepted and said so in the run.  Theory Guide `sec:reactiveFilmColumn`.
