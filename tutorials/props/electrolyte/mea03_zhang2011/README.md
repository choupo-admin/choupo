# mea03_zhang2011 -- the Zhang, Que & Chen (2011) eNRTL set for MEA + CO2 + water, beside Austgen's

**What it is.**  The reactive package of 30 wt % monoethanolamine (MEA) + CO2 + water on the parameter
SET of Zhang, Que & Chen, Fluid Phase Equilib. 311 (2011) 67-75 (registered key `eNRTL/Zhang2011`,
`data/standards/parameters/eNRTL/Zhang2011/`), run through the `loadedSolvent` operation of
`choupoProps` on the same kernel as mea01 (Austgen 1989).  Four operations: `jou40`, `jou120`, `heat40`
(FIT CONSISTENCY) and `boettinger40` (INDEPENDENT).  Nothing is tuned here.

## Which numbers are what

* **FIT CONSISTENCY.**  Zhang et al. regressed Jou, Mather & Otto 1995 (124 points) and Kim & Svendsen 2007
  (84 points), Table 9 p. 72.  Agreement with those data says the set was loaded as printed; it is not a test of the model.
* **INDEPENDENT.**  Boettinger, Maiwald & Hasse 2008 (NMR speciation) was EXCLUDED from their regression (p. 72).
  Their Table 3 (p. 137), 313.15 K, 0.30 g/g MEA, 13 loadings, is a test the set did not see.

## The set as run: printed, derived, and declared stand-ins

| piece | status |
|---|---|
| H2O-MEA, MEA-H2O, the four molecule-electrolyte rows, defaults (8, -4), alpha 0.2 | PRINTED (Tables 8, 10, p. 69-73) |
| reactions 2 (MEAH+) and 3 (carbamate): ln K(T) | DERIVED from the paper's Gibbs energies (Tables 2, 3, 10) by exact dCp integration, `bin/curate/derive_zhang2011_lnK.py`; ln K differs from Austgen's 6a/7a by +0.18/+0.23/+0.37 and +0.57/+0.67/+1.35 at 298/313/393 K |
| HCO3- heat capacity in that derivation | taken as ZERO (not printed; -84 J/mol/K would move ln K of reaction 3 at 393 K by -0.35) |
| reactions 1, 4, 5 | STAND-IN: Austgen's 1a, 4a, 5a (Edwards 1978); the paper's databank values are not printed |
| Henry constant of CO2 in water | STAND-IN: Chen 1979 as Austgen prints it (the paper's is Yan & Chen 2010, not printed) |
| H2O-CO2 NRTL pair | STAND-IN: Chen & Evans 1986 (the paper's is Yan & Chen 2010, not printed) |
| rho, Born radius, MEA permittivity mixing | ASSUMED: 14.9, 3 A, mass-fraction average of MEA 37.72 and water |
| eNRTL variant | the paper's, the 2009 refined derivative (Song & Chen; Bollas, Chen & Barton 2008): `derivative refinedBollas2008`.  The refined ln gamma exists on electroneutral states only; at the speciation's cold start (every master free, not neutral) the Chen-Evans derivative serves as the seed, announced; every converged state is neutral (imbalance below 1e-13) and served refined |
| CO2 reference for the VLE | water (infinite dilution).  The paper uses a MIXED-SOLVENT Henry constant (eqs 8-10, p. 69), NOT carried: a hand estimate at 40 C, 30 wt % puts the paper's p_CO2 about 0.7 times the water-referenced one |
| vapour | ideal gas (the paper: PC-SAFT); the Jou comparison stays within 300 kPa total |

## FIT CONSISTENCY -- CO2 partial pressure against Jou et al. 1995 Table 2

At 40 C (313.15 K):

| loading | group | measured p_CO2 [kPa] | Zhang model p_CO2 [kPa] | model/measured |
|---|---|---|---|---|
| 0.0888 | within40 | 0.00147 | 0.001284<!--golden: diag jou40 j40_P200_a0p0888_p_kPa--> | 0.874<!--golden: diag jou40 j40_P200_a0p0888_ratio--> |
| 0.203 | within40 | 0.00896 | 0.008228<!--golden: diag jou40 j40_P200_a0p203_p_kPa--> | 0.918<!--golden: diag jou40 j40_P200_a0p203_ratio--> |
| 0.365 | within40 | 0.0677 | 0.07464<!--golden: diag jou40 j40_P300_a0p365_p_kPa--> | 1.103<!--golden: diag jou40 j40_P300_a0p365_ratio--> |
| 0.461 | within40 | 0.604 | 0.5212<!--golden: diag jou40 j40_P210_a0p461_p_kPa--> | 0.863<!--golden: diag jou40 j40_P210_a0p461_ratio--> |
| 0.513 | within40 | 2.57 | 2.334<!--golden: diag jou40 j40_P220_a0p513_p_kPa--> | 0.908<!--golden: diag jou40 j40_P220_a0p513_ratio--> |
| 0.557 | within40 | 8.09 | 8.53<!--golden: diag jou40 j40_P230_a0p557_p_kPa--> | 1.055<!--golden: diag jou40 j40_P230_a0p557_ratio--> |
| 0.609 | within40 | 36.1 | 31.34<!--golden: diag jou40 j40_P210_a0p609_p_kPa--> | 0.868<!--golden: diag jou40 j40_P210_a0p609_ratio--> |
| 0.646 | within40 | 103 | 68.23<!--golden: diag jou40 j40_P110_a0p646_p_kPa--> | 0.662<!--golden: diag jou40 j40_P110_a0p646_ratio--> |
| 0.709 | within40 | 293 | 210.0<!--golden: diag jou40 j40_P300_a0p709_p_kPa--> | 0.717<!--golden: diag jou40 j40_P300_a0p709_ratio--> |
| 0.794 | above40 | 593 | 713.9<!--golden: diag jou40 j40_P600_a0p794_p_kPa--> | 1.204<!--golden: diag jou40 j40_P600_a0p794_ratio--> |
| 0.844 | above40 | 993 | 1281<!--golden: diag jou40 j40_P1000_a0p844_p_kPa--> | 1.290<!--golden: diag jou40 j40_P1000_a0p844_ratio--> |

AAD of ln p over the 9 rows within 300 kPa: **0.167**<!--golden: diag jou40 AADlnp_within40--> (Austgen: 0.997); the 2 rows above 300 kPa: **0.220**<!--golden: diag jou40 AADlnp_above40--> (Austgen 0.961).

At 120 C (393.15 K):

| loading | group | measured p_CO2 [kPa] | Zhang model p_CO2 [kPa] | model/measured |
|---|---|---|---|---|
| 0.00333 | within120 | 0.00202 | 0.007142<!--golden: diag jou120 j120_P250_a0p00333_p_kPa--> | 3.536<!--golden: diag jou120 j120_P250_a0p00333_ratio--> |
| 0.0112 | above120 | 0.0221 | 0.05778<!--golden: diag jou120 j120_P350_a0p0112_p_kPa--> | 2.614<!--golden: diag jou120 j120_P350_a0p0112_ratio--> |
| 0.0247 | above120 | 0.0984 | 0.2380<!--golden: diag jou120 j120_P400_a0p0247_p_kPa--> | 2.418<!--golden: diag jou120 j120_P400_a0p0247_ratio--> |
| 0.119 | within120 | 2.29 | 4.632<!--golden: diag jou120 j120_P300_a0p119_p_kPa--> | 2.023<!--golden: diag jou120 j120_P300_a0p119_ratio--> |
| 0.349 | above120 | 46.8 | 75.6<!--golden: diag jou120 j120_P350_a0p349_p_kPa--> | 1.616<!--golden: diag jou120 j120_P350_a0p349_ratio--> |
| 0.403 | within120 | 122 | 130.2<!--golden: diag jou120 j120_P300_a0p403_p_kPa--> | 1.067<!--golden: diag jou120 j120_P300_a0p403_ratio--> |
| 0.444 | above120 | 222 | 195<!--golden: diag jou120 j120_P400_a0p444_p_kPa--> | 0.879<!--golden: diag jou120 j120_P400_a0p444_ratio--> |
| 0.473 | above120 | 422 | 258.3<!--golden: diag jou120 j120_P600_a0p473_p_kPa--> | 0.612<!--golden: diag jou120 j120_P600_a0p473_ratio--> |
| 0.536 | above120 | 822 | 459.0<!--golden: diag jou120 j120_P1000_a0p536_p_kPa--> | 0.558<!--golden: diag jou120 j120_P1000_a0p536_ratio--> |

AAD of ln p over the 3 rows within 300 kPa: **0.677**<!--golden: diag jou120 AADlnp_within120--> (Austgen 0.591); the 6 rows above 300 kPa: **0.588**<!--golden: diag jou120 AADlnp_above120--> (Austgen 0.526).  Three rows only: thin.
Zhang's set is closer than Austgen's at 40 C and 0.9 to 1.3 in ln p above 0 at the lowest loadings at 120 C; its model p_CO2 at 120 C is 2.0 to 3.5 times high at low loading and 0.56 low at the highest.  At 120 C the Zhang set is NOT better than Austgen's within 300 kPa (0.677 against 0.591): the carbamate of the derived K is less stable at high T (+1.35 in ln K at 393 K).  Its fit window includes these data, so the engine's gap to the paper's own fit is the declared stand-ins and the missing mixed-solvent Henry constant, not a tuned difference.

## FIT CONSISTENCY -- differential heat of absorption at 40 C, Kim & Svendsen 2007 Table 1 (kJ/mol CO2)

| loading | Kim run | measured | Zhang | Zhang - measured | Austgen | Austgen - measured |
|---|---|---|---|---|---|---|
| 0.211 | 1 | 85.31 | 91.43<!--golden: diag heat40 kim_run1_L0p211_q_kJmol--> | +6.12<!--golden: diag heat40 kim_run1_L0p211_qdev_kJmol--> | 84.54 | -0.77 |
| 0.210 | 2 | 81.53 | 91.43<!--golden: diag heat40 kim_run2_L0p210_q_kJmol--> | +9.90<!--golden: diag heat40 kim_run2_L0p210_qdev_kJmol--> | 84.52 | +2.99 |
| 0.494 | 1 | 84.07 | 69.50<!--golden: diag heat40 kim_run1_L0p494_q_kJmol--> | -14.57<!--golden: diag heat40 kim_run1_L0p494_qdev_kJmol--> | 78.12 | -5.95 |
| 0.507 | 2 | 73.57 | 64.78<!--golden: diag heat40 kim_run2_L0p507_q_kJmol--> | -8.78<!--golden: diag heat40 kim_run2_L0p507_qdev_kJmol--> | 74.93 | +1.37 |

Against Kim's own uncertainty (+-2.2 %) none of the four Zhang heats agrees (+7.2 %, +12.1 %, -17.3 %, -11.9 %); Austgen's two agree.  The heat is a prediction from K(T), the Henry constant and the temperature derivative of the activity model; the derived ln K of reactions 2-3 sets the Zhang heat of reaction, and the paper regressed these heats with its own databank values and mixed-solvent Henry constant, which are not here.  No row is an `anchor`.

## INDEPENDENT -- true mole fractions against Boettinger, Maiwald & Hasse 2008 Table 3 (313.15 K, 0.30 g/g)

NMR sees MEA + MEAH+ as one signal and HCO3- + CO3-- as one.  The 2-oxazolidone column (x <= 0.0033) is not a model species and is left out; 0.0000 = not detected.  The Austgen columns come from a scratch copy of mea01 with the same `boettinger40` operation added (mea01's own record is unmoved); they are not pinned by this case.

| loading | MEA+MEAH+ meas | Zhang | Austgen | MEACOO- meas | Zhang | Austgen | HCO3-+CO3-- meas | Zhang | Austgen |
|---|---|---|---|---|---|---|---|---|---|
| 0.125 | 0.1009 | 0.0984 | 0.0986 | 0.0144 | 0.0138 | 0.0136 | 0.0000 | 0.0002 | 0.0005 |
| 0.205 | 0.0934 | 0.0898 | 0.0899 | 0.0241 | 0.0225 | 0.0223 | 0.0000 | 0.0006 | 0.0007 |
| 0.236 | 0.0876 | 0.0865 | 0.0865 | 0.0271 | 0.0257 | 0.0257 | 0.0000 | 0.0007 | 0.0007 |
| 0.280 | 0.0840 | 0.0819 | 0.0817 | 0.0327 | 0.0303 | 0.0305 | 0.0000 | 0.0011 | 0.0009 |
| 0.343 | 0.0758 | 0.0755 | 0.0748 | 0.0396 | 0.0367 | 0.0374 | 0.0000 | 0.0018 | 0.0011 |
| 0.354 | 0.0749 | 0.0745 | 0.0737 | 0.0410 | 0.0377 | 0.0386 | 0.0000 | 0.0020 | 0.0012 |
| 0.460 | 0.0650 | 0.0660 | 0.0633 | 0.0492 | 0.0462 | 0.0489 | 0.0000 | 0.0054 | 0.0027 |
| 0.466 | 0.0663 | 0.0657 | 0.0629 | 0.0502 | 0.0465 | 0.0493 | 0.0040 | 0.0058 | 0.0030 |
| 0.487 | 0.0646 | 0.0650 | 0.0618 | 0.0511 | 0.0473 | 0.0504 | 0.0052 | 0.0074 | 0.0042 |
| 0.508 | 0.0647 | 0.0648 | 0.0617 | 0.0483 | 0.0474 | 0.0505 | 0.0091 | 0.0095 | 0.0064 |
| 0.663 | 0.0759 | 0.0752 | 0.0743 | 0.0347 | 0.0369 | 0.0378 | 0.0428 | 0.0371 | 0.0356 |
| 0.683 | 0.0739 | 0.0771 | 0.0762 | 0.0323 | 0.0350 | 0.0359 | 0.0382 | 0.0411 | 0.0394 |
| 0.762 | 0.0807 | 0.0843 | 0.0829 | 0.0188 | 0.0277 | 0.0290 | 0.0596 | 0.0562 | 0.0532 |

Mean absolute deviation in mole fraction (13 points): MEA+MEAH+ Zhang **0.0015**<!--golden: diag boettinger40 MADx_boettinger40_MEAtotal--> against Austgen 0.0022; MEACOO- Zhang **0.0029**<!--golden: diag boettinger40 MADx_boettinger40_MEACOO--> against 0.0024; HCO3-+CO3-- Zhang **0.0022**<!--golden: diag boettinger40 MADx_boettinger40_HCO3total--> against 0.0021; CO2 Zhang 0.0002<!--golden: diag boettinger40 MADx_boettinger40_CO2--> against 0.0004.

## The findings, in plain words

1. **The speciation does not tell the two sets apart.**  Both reproduce the NMR to a few 0.001 in mole fraction, with the same shape (carbamate peaking near loading 0.5, bicarbonate taking over above 0.66).  Zhang's derived carbamate constant is less stable, which shows at loading 0.76 (carbamate 0.028 against measured 0.019, Austgen 0.029).  Both put a little HCO3- (0.0002-0.0007) where the NMR sees none below loading 0.46.
2. **p_CO2 at 40 C is far closer to Jou for Zhang (AAD ln p 0.17 against 0.997), but this is fit consistency**, and the missing mixed-solvent Henry constant would lower the model by about 0.7.  At 120 C Zhang is not better than Austgen (0.68 against 0.59).
3. **The heat of absorption is worse than Austgen's**, 6 to 15 kJ/mol off at all four points.

## What is open

* CLOSED 2026-12-15: the refined derivative had stopped this case (ln gamma(MEAH+) -1.65e6, Newton singular).  The cause was the speciation's cold start, not an absent ion: the refined derivative carries X_a / sum X_c' (Bollas et al. 2008 eq 6, p. 1611), and the cold start held HCO3- 4.97 mol/kg against H+ 1e-7 as the only cation, a charge imbalance of 1 (the value scales as sum X_a / sum X_c, x100 per decade of H+; at the same state made neutral it is -1.07).  The kernel serves the Chen-Evans derivative off the neutral states (relative imbalance above 1e-3) as a seed, announced.  The switch from the Chen-Evans deviation to the refined derivative moved AAD ln p 0.179 -> 0.167 and 0.029 -> 0.220 (40 C), 0.720 -> 0.677 and 0.578 -> 0.588 (120 C); the Kim heats by -0.18 to +0.58 kJ/mol; the Boettinger MADs by at most 0.0002.
* The mixed-solvent Henry constant of the paper (eqs 8-10) is not in the engine.
* The stand-ins above, in particular Austgen's reactions 1, 4, 5 and the HCO3- heat capacity of zero.
* Window: the 120 C rows extrapolate Austgen's Henry window (0-100 C) and the permittivity window; the run announces it.
