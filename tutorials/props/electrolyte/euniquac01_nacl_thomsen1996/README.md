# euniquac01_nacl_thomsen1996 -- the extended UNIQUAC model on NaCl-water, held to the numbers its author prints

**What it is.**  The extended UNIQUAC model of Thomsen and co-workers -- a Debye-Hückel
term plus the standard UNIQUAC term, ion-specific volume and surface parameters, interaction
energies linear in temperature, ONE excess Gibbs function -- on the parameter SET of Thomsen,
Rasmussen & Gani (1996), `data/standards/parameters/ExtendedUNIQUAC/Thomsen1996/`, run through
the `ionActivity` operation of `choupoProps` with `model extendedUNIQUAC/Thomsen1996;`.  From the
one function the case prints the mean molal activity coefficient, the osmotic coefficient, the
water activity and the apparent relative molal enthalpy L_phi of NaCl.  Nothing is fitted here:
every number of the model is the paper's.  Tier: witness.

## Sources

| what | source | where |
|---|---|---|
| model equations | Thomsen, Rasmussen & Gani, Chem. Eng. Sci. 51 (1996) 3675-3683; Thomsen, Pure Appl. Chem. 77 (2005) 531-542 | Appendix eqs. A1-A9 (p. 3683); eqs. 1-18 (pp. 532-534) |
| parameters | Thomsen, Rasmussen & Gani 1996 | Table 1 (r, q; p. 3678), Tables 2-3 (u0, ut; p. 3679) |
| NaCl a_w, phi, gamma_pm at 25 C | Thomsen, Electrolyte Solutions (DTU, 2009) | Table 5.3, p. 30 |
| NaCl L_phi at 25 C | Parker, NSRDS-NBS 2 (1965) | Table XIV A (measured, smoothed) |
| NaCl phi, gamma_pm at 50 and 100 C | Archer, J. Phys. Chem. Ref. Data 21 (1992) 793 | Tables 9-10 (his evaluation's check values) |

No paper of the set prints NaCl values CALCULATED with the model (the 1996 paper shows KNO3,
HCl, KCl and NaOH in figures; the thesis of 1997 the same kinds of figures).  The 25 C row is
therefore held to the NaCl values the model's author prints (Table 5.3), and the hot rows to an
evaluation the set never saw (the 1996 NaCl fit used Clarke & Glew 1985 only, p. 3677).

## What it prints

At 25 C (298.15 K), against Thomsen 2009 Table 5.3 (0.0064-6 mol/kg, 10 rows):

| quantity at 1 mol/kg | model | Table 5.3 |
|---|---|---|
| gamma_pm | 0.6290<!--golden: diag nacl25_table53 gamma_pm_1m--> | 0.657 |
| phi | 0.9232<!--golden: diag nacl25_table53 phi_1m--> | 0.9355 |
| a_w | 0.96728<!--golden: diag nacl25_table53 aw_1m--> | 0.96686 |

AAD over the table: gamma_pm **1.87 %**<!--golden: diag nacl25_table53 gamma_AAD_pct-->, phi
**1.29 %**<!--golden: diag nacl25_table53 phi_AAD_pct-->.  The model is LOW in gamma_pm by about
4 % at 1 mol/kg and HIGH in phi by 3 % at 3 mol/kg; it meets the table again at 6 mol/kg.  These
are the published set's own deviations: the set was fitted to SLE, activity and thermal data of
the whole Na-K-H / Cl-NO3-SO4-OH family at 0-110 C at once (p. 3677), not to NaCl at 25 C alone.

L_phi at 25 C against Parker 1965 (29 rows, 0.1-6 mol/kg): AAD **54.5 J/mol**<!--golden: diag nacl25_phiL Lphi_AAD_abs_Jmol-->;
at 1 mol/kg the model gives **-196.9 J/mol**<!--golden: diag nacl25_phiL Lphi_1m_Jmol--> where Parker
prints -23 cal/mol (-96 J/mol); at 3 mol/kg -1263 J/mol<!--golden: diag nacl25_phiL Lphi_3m_Jmol-->
against -299 cal/mol (-1251 J/mol).

At 50 C and 100 C against Archer 1992 (0.1-6 mol/kg, 5 rows each):

| T | gamma_pm AAD | phi AAD | gamma_pm at 1 m | L_phi at 1 m [J/mol] |
|---|---|---|---|---|
| 50 C | 1.87 %<!--golden: diag nacl50_archer gamma_AAD_pct--> | 1.44 %<!--golden: diag nacl50_archer phi_AAD_pct--> | 0.6294<!--golden: diag nacl50_archer gamma_pm_1m--> | 855<!--golden: diag nacl50_archer Lphi_1m_Jmol--> |
| 100 C | 2.25 %<!--golden: diag nacl100_archer gamma_AAD_pct--> | 1.77 %<!--golden: diag nacl100_archer phi_AAD_pct--> | 0.5960<!--golden: diag nacl100_archer gamma_pm_1m--> | 2880<!--golden: diag nacl100_archer Lphi_1m_Jmol--> |

The 50 and 100 C L_phi are printed, not anchored: no measured NaCl L_phi above 25 C is in the case.

## The self-test (every op prints it)

| check | what it proves | value |
|---|---|---|
| `dev_euq_DHLL` | ln gamma_pm and phi - 1 tend to the Debye-Hückel limiting law (-\|z+z-\| A sqrt I and a third of it) for NaCl, KOH, Na2SO4 and HNO3, extrapolated to I = 0 | 1.05e-05<!--golden: diag nacl25_table53 dev_euq_DHLL--> |
| `dev_euq_gibbsDuhem` | sum_k n_k d ln a_k = 0 (water and the seven ions of the set) for a change of each species | 1.48e-09<!--golden: diag nacl25_table53 dev_euq_gibbsDuhem--> |
| `dev_euq_partialMolar` | each ln gamma is the derivative of the ONE n G*/RT | 4.33e-08<!--golden: diag nacl25_table53 dev_euq_partialMolar--> |
| `dev_euq_enthalpyFD` | the analytic enthalpy equals -R T^2 d(n G*/RT)/dT by finite difference, 0-110 C | 1.68e-10<!--golden: diag nacl25_table53 dev_euq_enthalpyFD--> |

Sabotage by hand (2026-12-23): the water's Debye-Hückel factor 2 -> 2.1 and the dA/dT term of
d ln gamma_w/dT dropped moved the four checks to 5.0e-2, 3.6e-3, 2.8e-4 and 0.31.

## What the set does NOT cover

Water and the ions H+, Na+, K+, Cl-, SO4--, NO3-, OH- only, 0-110 C (the A law (A8) holds
273.15-383.15 K).  CO3-- and HCO3- are in Table 1 but none of their interactions is printed: they
are refused by name, as is every other species (Ca++, Mg++, NH4+, any molecule).  The standard-state
heat capacities of Table 1 are not read; the model gives the EXCESS enthalpy only.  The authors
regard HCl as fully dissociated only below 6 mol/kg, HNO3 below 2, OH- below 6 (p. 3675); the
model announces a state beyond them.

Theory Guide `sec:extended-uniquac`.
