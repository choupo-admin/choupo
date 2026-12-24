# euniquac04_nacl_kcl_thomsen1999_garcia2006 -- two later extended UNIQUAC sets beside the 1996 set, on NaCl and KCl at 25 C

**What it is.**  The extended UNIQUAC model of Thomsen and co-workers (Theory Guide
`sec:extended-uniquac`) run through the `ionActivity` operation of `choupoProps` with three
parameter SETS, one per operation, nothing mixed between them:
`extendedUNIQUAC/Thomsen1996`, `extendedUNIQUAC/Thomsen1999` and `extendedUNIQUAC/Garcia2006`
(records under `data/standards/parameters/ExtendedUNIQUAC/<set>/`).  NaCl is run with each of the
three sets, KCl with the two Thomsen sets (Garcia2006 has no K+).  Every curve is held to the same
evaluation, Hamer & Wu 1972.  The case shows two things: the 1999 set gives the 1996 numbers
IDENTICALLY on these ions, and by how much Garcia2006 differs from them.  Nothing is fitted here.
Tier: witness.

## Sources

| what | source | where |
|---|---|---|
| set Thomsen1996 | Thomsen, Rasmussen & Gani, Chem. Eng. Sci. 51 (1996) 3675-3683 | Tables 1-3 (pp. 3678-3679) |
| set Thomsen1999 | Thomsen & Rasmussen, Chem. Eng. Sci. 54 (1999) 1787-1802; r, q of the 1996 ions from Thomsen's thesis (1997) | Tables 8-10 (pp. 1796-1797); thesis Table 1, p. 72 |
| set Garcia2006 | Garcia, Thomsen & Stenby, Geothermics 35 (2006) 239-284 | Tables 2-4 (pp. 243-245) |
| NaCl, KCl gamma_pm and phi at 25 C | Hamer & Wu, J. Phys. Chem. Ref. Data 1 (1972) 1047-1100, recommended values | Table 16, p. 1067 (`constant/experiments/Na-Cl.dat`, copied unchanged from `electrolyteFit01_nacl`); Table 28, p. 1073 (`K-Cl.dat`, rows of `data/curation/electrolytes/K-Cl` unchanged; citation, reprint sha256 and subject added as `Na-Cl.dat` has them) |

## What it prints

At 25 C (298.15 K), NaCl 0.1-6 mol/kg (23 rows of Hamer & Wu) and KCl 0.1-4.5 mol/kg (20 rows); nothing is fitted, so every
row is a comparison (the held-out note in the two files' headers is about the cases they come from):

| op | set | gamma_pm AAD | phi AAD | gamma_pm at 1 m | phi at 1 m |
|---|---|---|---|---|---|
| NaCl | Thomsen1996 | 2.65 %<!--golden: diag nacl25_thomsen1996 gamma_AAD_pct--> | 1.62 %<!--golden: diag nacl25_thomsen1996 phi_AAD_pct--> | 0.6290<!--golden: diag nacl25_thomsen1996 gamma_pm_1m--> | 0.9232<!--golden: diag nacl25_thomsen1996 phi_1m--> |
| NaCl | Thomsen1999 | 2.65 %<!--golden: diag nacl25_thomsen1999 gamma_AAD_pct--> | 1.62 %<!--golden: diag nacl25_thomsen1999 phi_AAD_pct--> | 0.6290<!--golden: diag nacl25_thomsen1999 gamma_pm_1m--> | 0.9232<!--golden: diag nacl25_thomsen1999 phi_1m--> |
| NaCl | Garcia2006 | 2.66 %<!--golden: diag nacl25_garcia2006 gamma_AAD_pct--> | 1.63 %<!--golden: diag nacl25_garcia2006 phi_AAD_pct--> | 0.6297<!--golden: diag nacl25_garcia2006 gamma_pm_1m--> | 0.9237<!--golden: diag nacl25_garcia2006 phi_1m--> |
| KCl | Thomsen1996 | 1.94 %<!--golden: diag kcl25_thomsen1996 gamma_AAD_pct--> | 1.46 %<!--golden: diag kcl25_thomsen1996 phi_AAD_pct--> | 0.5896<!--golden: diag kcl25_thomsen1996 gamma_pm_1m--> | 0.8900<!--golden: diag kcl25_thomsen1996 phi_1m--> |
| KCl | Thomsen1999 | 1.94 %<!--golden: diag kcl25_thomsen1999 gamma_AAD_pct--> | 1.46 %<!--golden: diag kcl25_thomsen1999 phi_AAD_pct--> | 0.5896<!--golden: diag kcl25_thomsen1999 gamma_pm_1m--> | 0.8900<!--golden: diag kcl25_thomsen1999 phi_1m--> |

**Thomsen1999 = Thomsen1996 on these ions.**  All 36 pairs of the 1996 set are in the 1999 set
with the same u0 and ut, and the r, q of H+, Na+, K+, Cl-, SO4--, NO3-, OH- are the same numbers.
The NaCl and KCl CSVs of the two sets are byte-identical (`nacl25_thomsen1996.csv` and
`nacl25_thomsen1999.csv`; `kcl25_thomsen1996.csv` and `kcl25_thomsen1999.csv`), and so is every
number in the table above.

**Garcia2006 against Thomsen1999 on NaCl** (the 60 points of the 0.1-6 mol/kg grid): gamma_pm
differs by at most 0.26 % (at 6 mol/kg: 0.98805 against 0.98546), phi by at most 0.073 % (near
3 mol/kg), a_w by at most 0.017 %, L_phi by at most 6.7 J/mol (at 6 mol/kg: -2073.7 against
-2067.1 J/mol); at 1 mol/kg L_phi is -199.1 against -196.9 J/mol.  The cause is the set's own
numbers: r and q printed to two decimals (Na+ 1.40, 1.20 against 1.4034, 1.1990; Cl- 10.39, 10.20
against 10.386, 10.197), and three NaCl energies re-printed with other digits (Na+-H2O u0 733.2863,
ut 0.48719 against 733.286, 0.4872; Cl--H2O u0 1523.393 against 1523.39; Na+-Cl- u0 1443.2 against
1443.23).  Over the whole of the two sets, 21 of the 45 shared pairs differ.  The two contributions are not
separated here.  The difference is about a tenth of either set's deviation from Hamer & Wu
(2.65-2.66 % in gamma_pm, 1.6 % in phi): it is not a quality judgement between the sets.

## The self-test (every op prints it, on the species of its own set)

| check | Thomsen1996 | Thomsen1999 | Garcia2006 |
|---|---|---|---|
| `dev_euq_DHLL` | 1.05e-05<!--golden: diag nacl25_thomsen1996 dev_euq_DHLL--> | 1.05e-05<!--golden: diag nacl25_thomsen1999 dev_euq_DHLL--> | 6.8e-06<!--golden: diag nacl25_garcia2006 dev_euq_DHLL--> |
| `dev_euq_gibbsDuhem` | 1.48e-09<!--golden: diag nacl25_thomsen1996 dev_euq_gibbsDuhem--> | 1.57e-09<!--golden: diag nacl25_thomsen1999 dev_euq_gibbsDuhem--> | 3.2e-09<!--golden: diag nacl25_garcia2006 dev_euq_gibbsDuhem--> |
| `dev_euq_partialMolar` | 4.33e-08<!--golden: diag nacl25_thomsen1996 dev_euq_partialMolar--> | 1.16e-08<!--golden: diag nacl25_thomsen1999 dev_euq_partialMolar--> | 3.97e-08<!--golden: diag nacl25_garcia2006 dev_euq_partialMolar--> |
| `dev_euq_enthalpyFD` | 1.68e-10<!--golden: diag nacl25_thomsen1996 dev_euq_enthalpyFD--> | 2.14e-10<!--golden: diag nacl25_thomsen1999 dev_euq_enthalpyFD--> | 6.96e-10<!--golden: diag nacl25_garcia2006 dev_euq_enthalpyFD--> |

The self-test of the 1999 set differs from that of the 1996 set although the NaCl numbers are the
same: its mixture holds the 1999 set's other species too (NH4+, HSO4-, HCO3-, CO3--, CO2(aq), at
0.1 mol/kg) and its limiting-law salts are those of its usable species.  All are at round-off.

## What the case does NOT show

Only the ions the two Thomsen sets share are anchored here.  No ammonium or carbonate activity table
is in the tutorials, so the 1999 set's NH4+, HCO3-, CO3--, NH2COO- and the solutes NH3, CO2 are not
witnessed; NH3(aq) and NH2COO- have no species record and are refused by name at use.  Garcia2006's
Ca++, Ba++, Sr++, Mg++ and its pressure parameters (not carried) are not witnessed here either.
