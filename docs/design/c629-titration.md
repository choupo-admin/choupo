# C629 S5: titration and dosing, "how much reagent takes a water to a pH"

Status: design, 2026-12-25, closed 2026-12-26.  EduTools only; no engine change, no shipped case changed.  ONE chapter, tool `titration-curve`,
title "Titration and dosing".  Engine read at `f716e772ca`; every number below is a run I made in scratch copies (scripts kept in
`/tmp/claude-0/s/399902235431/scratchpad/c629work/`: `bench.py`, `flow.py`, `t1.py` to `t10.py`, `f2.py` to `f8.py`).

## The engineering question
An acid water of 18 t/h carries 1 kmol/h of hydrochloric acid.  The permit says pH 6 to 9.  A pump adds caustic soda at 4 wt %, about one tonne per
hour.  How wide is the range of pump flow that keeps the water inside the permit, and why is the same job easy when the acid is acetic?

**Answer, with the runs.**  The dosing unit of the engine puts pH 6 at 999.902 kg/h and pH 9 at 1000.169 kg/h: the permit is a window of 267 g/h on
one tonne per hour (0.027 %), and the step from pH 6.9 to 7.0 is 1.1 g/h.  With acetic acid in place of hydrochloric the same window runs from 955.2
to 1000.1 kg/h, 45 kg/h, 168 times wider.  The reason is the slope of the titration curve.  On the bench, three waters with the same 0.10 eq/kg of
acid take the same 0.100 mol/kg of caustic in all, but the tenth of a pH unit from 6.9 to 7.0 costs 6.0e-8 mol/kg for HCl, 1.14e-4 for acetic acid and
2.0e-3 for phosphoric acid: 1 to 1900 to 34 000.  A pump that repeats within 1 % lands a strong acid anywhere between pH 3.1 and 10.9; three stages
(to 3, to 5, to 7) with the same pump land between 6.79 and 7.21. A weak reagent bends the far side of the curve: between pH 7 and 9, caustic needs
0.74 % more reagent and ammonia 52 % more.  The heat is 56.36 kJ per mole of water formed (Parker 1965: 55.84, +0.94 %), 13.5 K per mol/kg of salt
made in the mixed water.

## Bad news first
1. **"The reagent dilutes the stream" changes the flow, not the moles.**  Measured on the unit: acetic water to pH 6 with caustic at 0.5, 4 and 25 wt
   % needs 0.949432, 0.949490 and 0.949498 mol per mole of acid; the bench (no water added) gives 0.949500.  A 50-fold change of strength moves the
   moles by 0.007 %.  What the strength changes is the pump: 683.5, 85.4 and 13.7 kg/h.  Section 9 says so.
2. **A weak acid does NOT release less heat here.**  The record of acetic acid has an ionization heat of -0.41 kJ/mol (exothermic), so acetic acid +
   caustic gives 56.75 kJ/mol, slightly MORE than HCl + caustic (56.36).  The reagent that gives less is the weak BASE: acetic acid + ammonia 52.32
   kJ/mol.  The textbook line "weak acids give less heat" must not be written for this pair.
3. **The strong-acid curve of the bench carries an ion pair.**  Every bench tree with chloride holds `HClaq-formation` (logK25 -0.46): 2.04 % of 0.10
   mol/kg HCl is a neutral pair, the pH is 1.1155 where Davies alone gives 1.107, "neutral" NaCl reads 7.005; the package of `neutralisation01` has
   no such record (finding E1).  The chapter keeps ONE home per water: curves from the bench, the 18 t/h water from the unit, none from both.
4. **Polyprotic acids exist only on the bench.**  Phosphoric and citric acid are species records (`inorganicLadders01_goldberg`,
   `citricAcid01_speciation`), not flowsheet components; no package holds HCl with NH3.  So the unit sections use acetic acid and HCl.
5. **The bench dose adds no water and does no energy balance** (Theory Guide sec:dose-to-ph, Validity): heat and flows come from the units.
6. **No titration is held to a measurement.**  The engine's own design note says it (docs/design/c629-feed-ph-by-dose.md section 9: "lands on logic
   only"); the one anchor in the chapter is Parker's heat.  Papers are not available in this session: nothing was read.
7. **Nothing dynamic.**  The engine has no pH probe, no mixing time, no valve model in these cases.  "Hard to control" is shown as a STATIC
   sensitivity (pH reached for a dose that is wrong by a known fraction).  The 1 % of the pump is a DECLARED figure.
8. `bjerrum` already plots species fractions against pH; `effluent-treatment` section 4 already shows pH against dose for HCl and for HCl with
   acetic acid.  This chapter draws neither again: it reads the CURVE (equivalence, plateau, slope), counts stages, and adds the law, heat and reagents.

## Measured (scratch copies; `choupoProps` on bench trees, `choupoSolve` on flowsheets; Davies, 298.15 K)
Bench grammar, forward: `{ type speciate; activityModel davies; analyticalTotals { <acid> C; Na x; } totalsBasis stoichiometric; pH solve; }`
(`Acetate` = acetic acid, `Cl` = HCl, `PO4` = H3PO4, `H3Cit` = citric acid, `Na` = NaOH, each a NEUTRAL feed).  Inverse: the same with `pH <target>;
titrant { Na 1; }` and no Na total.  Trees: acetic in `props/electrolyte/titrate01_acetic_to_pH`; HCl and phosphoric in `inorganicLadders01_goldberg`;
citric in `citricAcid01_speciation`; carbonate in `bjerrum01_carbonate_pH`.

### Table 0. The three named cases, as shipped (brief verified)
| case | read | value |
|---|---|---|
| titrate01 `to_pH6`; `to_half`; `to_pH8` | dose, eq_per_mol (pH_before 2.8810; residual 1.1e-11) | 0.0957216, 0.997814; 0.0500068, 0.976596; 0.0999567, 0.999977 |
| titrate01 `back_to_pH5` (acetic acid into sodium acetate) | dose, eq_per_mol, pH_before | 0.0445602 mol/kg, -0.697703, 8.7716 |
| doser01 (0.09 kmol/h acetic in 1000 kmol/h water, 0.5 wt % NH3) | pH_in, dose, eq_per_mol, T_out, reaction term | 3.5418, 291.202 kg/h = 0.085497 kmol/h NH3, 0.998482, 298.2085 K, -1.2464 kW |
| doser02 (3 kmol/h acetic, 10 wt % KOH, pH 6) | dose, T_out, reaction term | 1613.19 kg/h, 300.135 K, -45.04 kW |
| neutralisation01 (1 kmol/h HCl + 1 kmol/h NaOH, mixer at 298.15 K) | duty, pH | -15.6552 kW = 56.359 kJ/mol, 7.000 |

### Table 1. Forward curves, 0.10 eq/kg of acid each (`t1.py`, `t2.py`, `t4.py`); the polyprotic acids at C = 0.033333 mol/kg against r = Na per mole of acid
| NaOH mol/kg | 0 | 0.02 | 0.05 | 0.08 | 0.09 | 0.099 | 0.0999 | 0.100 | 0.1001 | 0.101 | 0.11 | 0.15 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HCl 0.10 | 1.1155 | 1.2126 | 1.4170 | 1.8151 | 2.1162 | 3.1163 | 4.1163 | 7.0053 | 9.8943 | 10.894 | 11.892 | 12.582 |
| acetic 0.10 | 2.8810 | 4.0962 | 4.6709 | 5.2580 | 5.6065 | 6.6448 | 7.6460 | 8.7716 | 9.8968 | 10.894 | 11.892 | 12.582 |


| r | 0 | 0.5 | 0.9 | 1.0 | 1.1 | 1.5 | 1.9 | 2.0 | 2.1 | 2.5 | 2.9 | 3.0 | 3.1 | 3.5 | 4.0 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| phosphoric | 1.932 | 2.370 | 3.177 | 4.595 | 6.017 | 6.924 | 7.845 | 9.299 | 10.732 | (2.4: 11.40) | (2.8: 11.81) | 11.965 | (3.2: 12.09) | 12.255 | 12.455 |
| citric | 2.336 | 3.080 | - | 3.796 | - | 4.478 | - | 5.147 | - | 5.843 | 6.726 | 9.079 | 11.397 | 12.094 | 12.394 |

Two jumps and no third for phosphoric acid; one ramp and one jump for citric.  I stays under 0.224 mol/kg (phosphoric, r = 4).

### Table 2. Inverse law on a grid of targets, step 0.1 pH (`t5.py`; kept in `c629work/inverse.json`)
dose [mol/kg]; beta = (dose(pH+0.1) - dose(pH-0.1))/0.2 [mol/kg per pH unit]; tenth = dose(pH) - dose(pH-0.1).

| target | HCl dose | HCl beta | acetic dose | acetic beta | phosphoric dose | phosphoric beta |
|---|---|---|---|---|---|---|
| 3.0 | 0.098692888 | 3.04e-3 | 0.0007571 | - | 0.028451558 | 1.04e-2 |
| 4.0 | 0.099869286 | 3.04e-4 | 0.016510599 | 3.37e-2 | 0.032839829 | 1.29e-3 |
| 5.0 | 0.099986930 | 3.04e-5 | 0.068585637 | 5.07e-2 | 0.033622080 | 9.13e-4 |
| 6.0 | 0.099998706 | 3.07e-6 | 0.095721580 | 9.52e-3 | 0.036548333 | 6.95e-3 |
| 6.9 | 0.099999937 | 6.18e-7 | 0.099442092 | 1.29e-3 | 0.049520500 | 2.02e-2 (max) |
| 7.0 | 0.099999997 | 6.00e-7 (min) | 0.099556412 | 1.03e-3 | 0.051543070 | 2.00e-2 |
| 7.1 | 0.100000057 | 6.14e-7 | 0.099647406 | 8.17e-4 | 0.053512816 | 1.92e-2 |
| 8.0 | 0.100001262 | 2.99e-6 | 0.099956739 | 1.06e-4 | 0.064272274 | 5.23e-3 |
| 9.0 | 0.100012753 | 2.96e-5 | 0.100008299 | 4.00e-5 (min) | 0.066476732 | 7.36e-4 |

Tenth from 6.9 to 7.0: HCl 6.02e-8, acetic 1.143e-4, phosphoric 2.023e-3 mol/kg; acetic beta peaks at 5.93e-2 (pH 4.7).  Window pH 6 to 9 as a
part of the dose at 9: HCl 1.405e-5/0.1 = 0.014 %; acetic 4.287e-3 = 4.3 %; phosphoric 0.02993/0.06648 = 45 %.  `pH_before`: 1.1155, 2.8810,
1.9315.  `eq_per_mol` between 0.972 and 1.017 on all three.  `pH_residual` under 5e-7 except HCl at target 7.0: 1.7e-4 (finding E2).

### Table 3. A dose that is wrong, pH solved (`t6.py`; forward runs at Table 2's dose times 1 + error)
| water, target | -10 % | -1 % | -0.1 % | -0.01 % | 0 | +0.01 % | +0.1 % | +1 % | +10 % |
|---|---|---|---|---|---|---|---|---|---|
| HCl, 7 | 2.116 | 3.116 | 4.116 | 5.116 | 7.000 | 8.894 | 9.894 | 10.894 | 11.892 |
| acetic, 7 | 5.588 | 6.485 | 6.912 | 6.990 | 7.000 | 7.010 | 7.111 | 10.636 | 11.870 |
| phosphoric, 7 | 6.743 | 6.974 | 6.997 | 7.000 | 7.000 | 7.000 | 7.003 | 7.026 | 7.276 |
| acetic, 5 | 4.872 | 4.987 | 4.999 | 5.000 | 5.000 | 5.000 | 5.001 | 5.014 | 5.145 |

Acid in the feed 1 % low / high at the fixed dose for pH 7: HCl 10.894 / 3.117; acetic 10.64 / 6.488; phosphoric 7.027 / 6.974. Stages on HCl 0.10
(each stage knows what it receives; its OWN dose is wrong by 1 %): stage 1 to pH 3 is 98.693 % of the whole dose, lands 2.756 to 3.611; stage 2 from 3
to 5 is 1.294 %, lands 4.701 to 6.795; stage 3 from 5 to 7 is 0.0131 %, lands 6.789 to 7.212 (with 10 %: 5.995 to 8.014).

### Table 4. The charge line (`t8.py`: `pH <t>;` GIVEN, Na total x, Q = sum of z m over the species table the run writes) [eq/kg]
| x mol/kg | 0 | 0.02 | 0.04 | 0.06 | 0.08 | 0.09 | 0.0957216 | 0.10 | 0.12 |
|---|---|---|---|---|---|---|---|---|---|
| Q at pH 6 | -0.095512 | -0.075570 | -0.055618 | -0.035660 | -0.015696 | -0.005713 | 0.000000 | +0.004272 | +0.024243 |
| Q at pH 4.671 | -0.048836 | -0.029387 | -0.009820 | +0.009823 | +0.029520 | +0.039385 | +0.045034 | +0.049259 | +0.069031 |
| Q at pH 8 | -0.099954 | -0.079955 | -0.059956 | -0.039956 | -0.019956 | -0.009957 | -0.004235 | +0.000043 | +0.020043 |

Slopes between neighbors: 0.9971 to 0.9986 (pH 6), 0.9725 to 0.9889 (pH 4.671), 1.0000 (pH 8); Q(0) is `chargeNet_before` of titrate01.

### Table 5. Heat (`f6.py`, mixers: 1 kmol/h of each reagent, each in 1000 kmol/h water)
| pair | case copied | mixer | result |
|---|---|---|---|
| HCl + NaOH | neutralisation01 | at 298.15 K | -15.6552 kW, 56.36 kJ/mol, pH 7.000 |
| acetic acid + NaOH | neutralisation01, HCl replaced | at 298.15 K | -15.7648 kW, 56.75 kJ/mol, pH 8.531 |
| acetic acid + NH3 | doser01, unit replaced by a mixer | at 298.15 K | -14.5330 kW, 52.32 kJ/mol, pH 7.004 |
| HCl + NaOH, 1 / 5 / 10 kmol/h each | neutralisation01, `T` removed | adiabatic | 298.523 / 300.018 / 301.888 K; pH 6.994 / 6.970 / 6.941 |
| HCl + NaOH, 5 and 10 kmol/h | neutralisation01 | at 298.15 K | -78.276 and -156.552 kW: 56.36 kJ/mol both |

Records: water 56 359 J/mol at 298.15 K (analytic K(T); Theory Guide sec:reactive-reaction-heat); HAc formation dH +410 (ionization -410); NH4+ = NH3
+ H+ dH +52 090.  Hess: 56.36; 56.36 + 0.41 = 56.77 (run 56.75); 52.09 + 0.41 = 52.50 (run 52.32: 0.56 % of each stays unreacted at pH 7.004).

### Table 6. The dosing unit (`f2.py`, `f5.py`, `f7.py`)
(a) HCl 1 kmol/h in 1000 kmol/h water; `reagentDoser` written into a copy of neutralisation01 (its package has HCl, NaOH, acetic acid), titrant 4 wt %
NaOH at 298.15 K, `maximumDose 1 kg/kg`.  pH_in 1.3444.

| target | 2 | 3 | 4 | 5 | 6 | 6.9 | 7 | 7.1 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dose kg/h | 770.483 | 976.755 | 997.606 | 999.693 | 999.90205 | 999.92402 | 999.92512 | 999.92623 | 999.94920 | 1000.16931 | 1002.369 |

T_out 298.8589 K from pH 5 up (+0.709 K); reaction term -15.618 kW.  Same unit, acetic acid 1 kmol/h: pH_in 3.0098; 676.007 (pH 5), 955.199 (6),
995.280 (7), 999.483 (8), 1000.123 (9) kg/h.  Half HCl, half acetic: 839.381, 977.583, 997.603, 999.716, 1000.146.

(b) The doser01 water (0.09 kmol/h acetic acid, 1000 kmol/h water, pH 3.5418), two reagents at 0.5 wt %, `maximumDose 5 kg/kg`:

| target | 4 | 5 | 6 | 7 | 8 | 8.5 | 9 | 9.25 | 9.5 | 10 | 10.5 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| NH3 dose kg/h | 40.63 | 198.93 | 291.20 | 306.52 | 322.43 | 357.28 | 467.43 | 593.23 | 818.12 | 1953.5 | 5871.2 | 24 766 |
| NH3 eq_per_mol | 0.9941 | 0.9941 | 0.9985 | 0.9947 | 0.9504 | 0.8584 | 0.6572 | 0.5187 | 0.3772 | 0.1603 | 0.0557 | 0.0150 |
| NaOH dose kg/h | 95.37 | 467.09 | 683.54 | 716.16 | 719.73 | 720.34 | 721.53 | - | 725.07 | 736.19 | 771.49 | 884.69 |
| NaOH eq_per_mol | 0.9946 | 0.9943 | 0.9990 | 0.9999 | 1.0000 | 1.0000 | 0.9999 | - | 0.9996 | 0.9987 | 0.9960 | 0.9876 |

Moles of reagent per mole of acid (dose x 0.005 / M, M = 17.031 and 39.997): NH3 0.950 (6), 1.000 (7), 1.052 (8), 1.525 (9), 6.37 (10), 80.8 (11);
NaOH 0.9494, 0.9947, 0.9997, 1.0021, 1.0225, 1.229.  NH3 strength at pH 6: 0.1 / 0.5 / 2 / 5 / 10 / 25 wt % gives 1455.8 / 291.20 / 72.80 / 29.12 /
14.56 / 5.82 kg/h and 0.085505 to 0.085499 kmol/h NH3.  Mass and element (C, H, Na, O) closures 100.0000 %. Refusals met: target 3.0 ("this titrant
RAISES the pH"); target 10 with bound 0.05 ("not reached within the bound: ... the pH is 9.566"); target 6 with bound 0.01 ("... the pH is 4.889").

(c) Bench, weak reagents (`t7.py`, tree bjerrum01; closed liquid, CO2 stays dissolved), as target: mol per mol / eq_per_mol.
Na2CO3 into 0.01 mol/kg HCl: 3: 0.4445 / 2.005; 4: 0.4957 / 1.996; 5: 0.5115 / 1.953; 6: 0.5997 / 1.667; 7: 0.8593 / 1.164; 8.3: 1.0045 / 0.996;
9: 1.0708 / 0.935; 10: 1.842 / 0.549.  CO2 into 0.01 mol/kg NaOH (pH 11.955): 11: 0.4745 / -1.879; 10: 0.7076 / -1.398; 9: 0.9439 / -1.058;
8.3: 0.9973 / -1.003; 7: 1.2014 / -0.832; 6.5: 1.6395 / -0.610; 6: 3.0241 / -0.331; 5: 21.33 / -0.047.  HCl into the same caustic water:
0.9988917 (pH 9), 0.9998890 (8), 1.0000000 (7), 1.0001100 (6) mol per mol.

### Hand arithmetic used by the page (each recomputed; Davies log10 gamma = -0.51 z^2 (sqrt I/(1 + sqrt I) - 0.3 I))
* H1 strong acid, 90 % neutralized: 0.01 mol/kg left, ideal pH 2.000.  I = 0.0998: gamma = 10^(-0.51 x 0.2101) = 0.7813, pH 2.107.  With the pair of
  the record, 2.1 % of the free acid less: m_H 0.00979, pH = -log10(0.7813 x 0.00979) = 2.116 (run 2.1162).
* H2 acetic acid alone: gamma^2 m^2 = 10^-4.756 (0.1 - m), gamma 0.9594: m = 1.371e-3, pH 2.881 (run 2.8810).
* H3 half-way: pH = pK + log10 gamma(I = 0.05) = 4.756 - 0.0856 = 4.670 (run 4.6709).  At x = 0.02: 4.756 + log10(0.020092/0.079908) - 0.0601 = 4.096
  (run 4.0962).
* H4 equivalence: CH3COO- + H2O = CH3COOH + OH-, K = 10^(-14 + 4.756) = 5.70e-10; m_OH = sqrt(5.70e-10 x 0.1) = 7.55e-6 (run m_HAc 7.536e-6); pH = 14
  + log10(0.7813 x 7.55e-6) = 8.771 (run 8.7716).  Dose to pH 7 = 0.0995564/0.1 = 99.56 % of the equivalent dose.
* H5 phosphoric, r = 1.5: pH = 7.207 + log10(gamma_2/gamma_1) at I = 0.0667 = 7.207 - 3 x 0.0945 = 6.924 (run 6.9236).
* H6 slopes: HCl at 7: 2.303 x 2 x 1e-7/0.7813 = 5.9e-7 (run 6.00e-7).  Acetic at half-way: 2.303 x 0.1/4 = 0.0576 (run 0.0593; the 3 % is the salt
  changing gamma as the dose goes on: d log10 gamma/dI = -0.609 per mol/kg at I 0.05 gives 0.0597).
* H7 tenth 6.9 to 7.0: HCl (0.2589 + 0.2057)e-7/0.7813 = 5.95e-8 (run 6.02e-8); acetic, pK' = 4.649: 0.1 x (0.995563 - 0.994421) = 1.142e-4 (run
  1.143e-4); phosphoric, pK2' = 6.9225: 0.03333 x (0.54448 - 0.48705) = 1.914e-3 (run 2.023e-3, 5 % more, same cause).
* H8 window of the unit, pH 6 to 9, water 18.975 t/h, T_out 298.86 K (pKw 13.977): (1.22e-6 + 1.290e-5) x 18 975 = 0.268 mol/h of NaOH, and one mole
  is 39.997/0.04 = 1000 g of 4 % solution: 0.268 kg/h (run 0.2673).
* H9 stage rule: a dose known within p leaves at least p of what the stage removes; an unbuffered stage cannot cut the acid by more than 1/p, that is
  log10(1/p) pH units: 2 units for 1 %, 1 unit for 10 %.
* H10 temperature: 10 kmol/h of salt in 36.03 t/h of water = 0.2775 mol/kg; 3.738 K/0.2775 = 13.47 K per mol/kg; 156.55 kW over (10.221 kg/s x 3.738
  K) = 4.10 kJ/(kg K) as the heat capacity the two runs imply (no constant typed in).
* H11 ammonia: fraction that takes a proton at pH 9 = 1/(1 + 10^(9 - 9.252 - 0.03)) = 0.657 (run eq_per_mol 0.6572).

## The chapter, section by section (it opens on the question above and its two windows, 267 g/h and 45 kg/h)

1. **Three waters, one dose.**  Idea: the amount of base for full neutralization is a mole count; the road of the pH to get there is a property of the
   acid.  Hand image first: three glasses with the same number of acid protons; the same spoonfuls of base empty all three; a pH meter tells three
   different stories.  Figure 1: pH against NaOH (0 to 0.15 mol/kg), three curves (Table 1; phosphoric at C = 0.03333 so that all hold 0.10 eq/kg),
   permit band 6 to 9 shaded.  Read: all three end on the same line above 0.10; HCl crosses the band between two neighboring points; phosphoric acid
   is INSIDE the band from 0.037 to 0.066.  Does not show: time, mixing, a probe.  Links: `ionic-solutions`, `bjerrum`.
2. **A strong acid: every tenfold costs one pH unit.**  Idea: the pH is the logarithm of the acid LEFT.  Example H1; 90 %, 99 %, 99.9 % of the dose
   give 2.116, 3.116, 4.116.  Figure 2: pH against acid left (0.1 - x, log axis): engine points on a straight line of slope -1, the ideal line beside
   it, offset 0.107 (activity) + 0.009 (pair).  Read: the last 0.1 % of the dose moves the pH three units; past equivalence the same law runs on the
   base left.  Equation: HCl + NaOH -> NaCl + H2O, as ions H+ + OH- -> H2O.  Rule: the dose is the acid.  Exception: the pH at equivalence is neutral
   only for strong with strong, and 7.00 only at 25 degC (6.94 at 301.9 K, Table 5).
3. **A weak acid holds the pH.**  Idea: a weak acid hands over its protons as they are asked for; while both forms are present the pH barely moves.
   Examples H2, H3, H4.  Figure 3: the acetic curve with three marks: start 2.881, half-way 4.671 (the pK of the record less the activity term),
   equivalence 8.772; under it a strip with m_HAc and m_Acetate of the same runs.  Read: from 10 % to 90 % of the dose the pH moves 1.84 units (3.766
   to 5.606); the end point is basic because acetate takes protons from water (CH3COO- + H2O = CH3COOH + OH-).  Rule: half-way, pH = pK'.  Exception:
   "neutral" is not "equivalent": pH 7 is reached at 99.56 % of the dose.  Link: `bjerrum`, the crossings.
4. **Several protons: steps or a ramp.**  Idea: protons that differ by five pK units leave one at a time and draw steps; protons that differ by 1.6
   leave together and draw a ramp.  Figure 4: pH against r for phosphoric (jumps at 4.595 and 9.299, mid-plateau 6.924, H5) and citric acid (ramp 2.34
   to 6.73, one jump at r = 3), same C.  Read: the third proton of phosphoric acid shows no jump (pK 12.35: at r = 3 the pH is 11.96 and the water
   itself buffers).  H3PO4 + OH- -> H2PO4- + H2O; H2PO4- + OH- -> HPO4-- + H2O; HPO4-- + OH- -> PO4--- + H2O.  Rule: one jump per proton.  Exception:
   only when the pK are far apart and inside 3 to 11.
5. **The slope: reagent per tenth of pH.**  Idea: the difficulty is one number, beta = d(dose)/d(pH), the base that one pH unit costs.  Figure 5: beta
   (log axis, 1e-7 to 1e-1 mol/kg per pH) against pH for the three waters (Table 2 grid, 96 to 114 targets each). Read: the two wings are water itself
   (2.303 (m_H + m_OH)); HCl has nothing between them, minimum 6.0e-7 at 7; acetic acid adds a hill of 0.059 at 4.7; phosphoric acid a hill of 0.020
   at 6.9, right inside the permit.  Example H6, H7.  CONTROL A: a target-pH slider on the recorded grid (step 0.1); for each water it shows the dose,
   the cost of the last tenth and beta; at 7.0 it reads 6.0e-8, 1.14e-4, 2.02e-3.  Rule: aim where beta is large.  Exception: a buffer costs reagent,
   every time (phosphoric: 45 % of the dose is spent inside the window).
6. **What the slope does to a dose.**  Idea: pH error = dose error/beta, until the curve bends.  Figure 6: pH reached against dose error (-10 % to +10
   %, symmetric log axis) at target 7 for the three waters (Table 3).  CONTROL B: water x error selector over the 27 recorded runs, marker on the
   curve of Figure 1.  Read: 1 % on HCl lands at 3.12 or 10.89; on phosphoric at 6.97 or 7.03; acetic is safe below (6.49) and not above (10.64).
   Then stages (H9, Table 3): drawing of three tanks, 1.12 -> 3 -> 5 -> 7, with the band each lands in; 98.69 %, 1.29 % and 0.013 % of the caustic.
   Rule: at most log10(1/p) pH units per stage on an unbuffered water. Exception: a feed that swings 1 % does the same harm as the pump (10.89 /
   3.12), so the first stage needs a tank that averages. Stated limit: static; each stage is assumed to measure what it receives.  Links:
   `effluent-treatment` section 4, `loop-instruments` ("A line is worse than a tank"), `control-valve` (rangeability).
7. **The inverse problem: pH given, dose solved.**  Idea: searching the dose on the S-curve is searching a cliff; the engine asks a different
   question, "at the target pH, how much charge is missing?", and that is a straight line.  Figure 7: top, pH(x) of acetic acid; bottom, Q(x) at pH
   4.671, 6 and 8 (Table 4), roots marked at 0.05001, 0.09572, 0.09996.  Read: three parallel lines of slope near 1; the root of each is the dose;
   where the top curve is a cliff the bottom line is as straight as anywhere.  Example: titrate01 as shipped (Table 0); `eq_per_mol` 0.9978 is the
   slope; `back_to_pH5`: acetic acid as the reagent gives -0.698 eq per mole, so 0.04456 mol/kg removes 0.03109 eq/kg.  Rule: one mole of strong
   reagent is one equivalent.  Exception: a weak reagent supplies only its ionized part, and the run prints it.
   "In the engine:" note: the grammar of `titrant {}` and the confirming solve (residual).
8. **The heat.**  Idea: the heat belongs to the reaction that really happens, H+ + OH- -> H2O, whoever brought the ions.  Figure 8: three bars (Table
   5: 56.36, 56.75, 52.32 kJ/mol) split by Hess into the records' steps, Parker's 55.84 as a line; inset: adiabatic rise against salt molality (three
   runs, 13.5 K per mol/kg).  Read: a weak acid changes little; the weak base gives 4 kJ/mol less, the price of NH4+ keeping its proton; a pH trim
   warms by 0.06 K (doser01), a 10 % caustic dose by 2.0 K (doser02), and each mol/kg of salt by 13.5 K.  CH3COOH + OH- -> CH3COO- + H2O; CH3COOH +
   NH3 -> CH3COO- + NH4+.  Rule: 56 kJ per mole of water formed. Exception: a weak partner changes it by its own ionization heat, either way.
9. **A real doser: the reagent is a stream, and it may be weak.**  Idea: on a plant the answer is a flow with water, a temperature, a bound and a
   ledger; and the reagent chosen reshapes the far side of the curve.  Example: doser01 as shipped (block of the unit: inlet pH 3.542, 291.2 kg/h,
   0.9985 eq per mole, confirmed pH 6, T_out 298.208 K); strength (bad news 1); the two refusals as the unit prints them.  Figure 9: left, pH reached
   against moles of reagent per mole of acid for NaOH and NH3 on the same water (Table 6b, 0 to 3); right, eq_per_mol against target for NH3, Na2CO3
   and CO2 (Tables 6b, 6c).  Read: caustic jumps from 7 to 10 on 2.8 % more reagent; ammonia needs 52 % more to pass from 7 to 9 and 6.4 moles per
   mole for 10; CO2 into caustic keeps pH 9 to 6 between 0.94 and 3.02 mol per mol where HCl has 0.9989 to 1.0001.  Na2CO3 + 2 HCl -> 2 NaCl + CO2 +
   H2O (below pH 5: 2 eq per mole); Na2CO3 + HCl -> NaCl + NaHCO3 (pH 8.3: 1 eq); CO2 + NaOH -> NaHCO3; CO2 + 2 NaOH -> Na2CO3 + H2O.  Rule: a weak
   reagent cannot overshoot far. Exception: it cannot go beyond its own pK either (ammonia to pH 11: 24.8 t/h for an 18 t/h feed), and in a real tank
   the CO2 would leave as gas (closed liquid here).  Then the limits, plainly (bad news 3 to 7, the pH scale: free H+ activity, a meter reads another
   scale, as the unit prints).  Links: `sour-water`, `reactive-absorption`.

## Worked examples (9, as data cards; the section in brackets)
1 H1 (2).  2 H2 + H3 (3).  3 H4 and "neutral is not equivalent" (3).  4 H5 (4).  5 H6 + H7, the slope by hand against the grid (5).  6 The 1 % pump and
the three stages (6).  7 titrate01 line by line: Q(0), eq_per_mol, dose, residual (7).  8 Hess against the three runs, and H10 (8).  9 H8, H11 (9).

## Problems (4, solutions from the tables)
P1. Acetic acid 0.10 mol/kg to pH 5.0: estimate the dose by hand (pK' = 4.756 - 0.0954 = 4.661 at I 0.069; ionized fraction 1/(1 + 10^-0.339) = 0.686;
0.0686 mol/kg) and compare with the table (0.068586).  Then the pH if the dose is 10 % high (5.145).
P2. The permit is pH 6 to 9.  Width of the window as a part of the dose for the three waters (0.014 %, 4.3 %, 45 %); which water needs no stages with
a 1 % pump (phosphoric: 6.974 to 7.026), and what the buffer costs (its dose at 7 is 0.0515 of the 0.0667 that two protons need).
P3. The pumps repeat within 10 %.  Where does the last of the three stages land (5.995 to 8.014), and how many stages does the rule ask from pH 1.1 to
7 (one unit per stage: six)?  Why does the first stage need the largest tank (98.7 % of the reagent, and the feed swing).
P4. A caustic water (0.01 mol/kg NaOH, pH 11.96) must leave between 6 and 9.  Range of HCl (0.99889 to 1.00011 mol per mol: 0.12 %) and of CO2 (0.944
to 3.024: a factor of 3.2); CO2 per mole of base at pH 8.3 (0.997) and why it is one and not one half (bicarbonate, not carbonate, holds the sodium
there); what the closed bench leaves out (the gas).

## Quiz (7; right answer first, then why each wrong one tempts)
1. HCl, acetic and phosphoric waters with the same equivalents of acid need, for full neutralization: the same moles of caustic. ("less for the weak
   acids": they ionize less, but every proton is taken in the end; "more for phosphoric": three protons, already counted.)
2. Half of a weak acid is neutralized; the pH is close to: its pK.  ("7": the neutral habit; "half of the start pH": no such law.)
3. At the equivalence point of acetic acid with caustic the water is: basic, 8.77 here.  ("neutral": true for strong with strong only; "acid": the
   acid is gone.)
4. From pH 6.9 to 7.0 the HCl water takes 6e-8 mol/kg and the phosphoric one 2e-3 because: phosphoric acid has a pK near 7. ("it is more
   concentrated": it holds a third of the moles; "it is stronger": its first proton is, and that one is long gone.)
5. A pump that repeats within 1 % doses an unbuffered acid from pH 1 to 7 in one step; the water lands: between about 3 and 11. ("within 0.01 pH":
   that is the buffered case; "always acid": the error has two signs.)
6. The engine finds a dose for a target pH by rooting: the missing charge at that pH, a straight line in the dose.  ("the pH itself": a cliff; "a
   table of pK": the charge already holds every equilibrium.)
7. Ammonia in place of caustic for a target of 8: needs about 5 % more moles and cannot overshoot far.  ("the same moles": only 95 % of each mole
   takes a proton; "cannot reach 8": it can, its pK is 9.25.)

## Pedagogical decisions (taken by the designer; none is left open)
* The chapter's own question is the SLOPE: how much reagent one tenth of pH costs, and what that does to a dose.  Species fractions stay in `bjerrum`,
  the plant's train in `effluent-treatment`; both are linked, neither is drawn again.
* Three waters with the same equivalents (HCl, acetic, phosphoric) carry sections 1 to 6; citric acid appears once, as the ramp.  The carbonate family
  is not titrated here (it is the whole of `bjerrum`); it comes back only as a reagent in section 9.
* The x axis is the dose (mol/kg, then kg/h), never a volume of titrant: a process chapter, not a burette.  Activity coefficients are used,
  not taught: each hand example shows the ideal number first, then the Davies term, with a link to `ionic-solutions`.
* Control difficulty is static sensitivity plus a stage count (no loop, no tuning; the pump's 1 % is declared).  The inverse law has its own
  section because it is what the engine does and it turns a cliff into a line.
* Heat comes after the curve, by Hess on the records, and says plainly that the weak ACID changes almost nothing here.  Weak reagents close
  the chapter in one figure: they are the engineer's answer to the slope measured in sections 5 and 6.

## Tool, title, place, links
* Tool id `titration-curve`; title and tree label "Titration and dosing"; registry blurb "Dose against pH for three acids; why the last tenth is
  hard."; discipline Thermodynamics; origins engine, page, reference (Parker), assumption (the 1 % pump); `theory` the new label.
* Tree: node `electrolyte-solutions` (curriculumTree.ts:256), a chapter right after `bjerrum`; `why`: "How much reagent takes a water to a pH: three
  acids on one dose, the slope that makes the last tenth hard, the heat, and a dosing unit with a strong and a weak reagent." Extend the node's
  `intro` by "the dose that reaches a pH".  Why there: it is the next question after speciation, on the same solver.
* `seeAlso` into it: node `effluents-emissions` ("The neutralization step in full: the curve, the stages and the reagent") and node `instrumentation`
  ("A process whose gain changes a millionfold along its own curve").
* Links out (leadsTo): section 1 -> `bjerrum`; 6 -> `loop-instruments`; 9 -> `effluent-treatment`.  Links in, added by the builder: `bjerrum` step 3
  "Titration coordinate ..." gets a `leadsTo` to this chapter (it has none); `effluent-treatment` step 4 keeps its `leadsTo` to `loop-instruments` and
  gains one sentence that names this chapter.

## Recorder plan (`bin/curate/c629_titration_rows.py`, `--check`, registered in `generated_artefacts.py`; table `titrationCurveTable.json`)
All cases copied into temporary folders (pattern of `c206_effluent_rows.py`: class `Copy`, `run`, `state`); never written in tutorials/.
* bench/forward: one `propsDict` per tree: acetic 25 points and HCl 25 (Table 1 grid, denser near 0.10), phosphoric 42 and citric 24 in r.
* bench/inverse: targets every 0.1 pH: HCl 1.2 to 12.5, acetic 3.0 to 12.5, phosphoric 2.0 to 12.5; beta and the tenth are differences that the
  RECORDER states (12 significant digits kept: the HCl steps are 6e-8).
* bench/error: 9 errors x 3 waters at target 7, acetic at 5, HCl at 3 and 5, the six stage runs and the feed swing (Table 3).
* bench/charge: 9 values of x at three given pH; Q from the species CSV with the charges read from `constant/species/*.dat` (`charge`).
* bench/reagents: Na2CO3 and CO2 targets of Table 6c in the bjerrum01 tree (`maximumDose 5 mol/kg`); titrate01 as shipped.
* units: doser01 as shipped, target sweep and strength sweep (regex on `pH`, `massComposition`, `maximumDose`); doser02 as shipped; neutralisation01
  as shipped, with acetic acid, adiabatic at three strengths; a mixer written into doser01 (delete `0/ammoniaDose`, write `0/base`); a `reagentDoser`
  written into neutralisation01 for Tables 6a and 6b.  Flows from the result JSON (`streams.<name>.F` is kmol/s); the stream CSV rounds mole fractions
  to six decimals and must not be used.  The two refusals are recorded as text (exit 2).
* About 12 `choupoProps` runs (0.04 s each) and 60 `choupoSolve` runs (0.1 to 0.5 s): under one minute.  `--check` re-runs the three shipped cases,
  one inverse grid and Table 3's first row.

## Theory Guide section to add (label `sec:titration-curve-read`, after sec:reagent-doser, docs/theoryGuide.tex:13907-13990)
"Reading a titration curve: equivalence, slope and the dose window."  It adds no law; it derives the chapter's quantities from laws already written,
as implemented:
* Forward curve = the solved-pH closure (eq:electroneutrality) swept in one total: `pH solve;` at `src/propertyOps/Speciate.cpp:219-227`; closures
  `pH` / `solvePH` at `src/thermo/electrolyte/SpeciationSolver.H:353-354`; Davies in `src/thermo/electrolyte/AqueousActivity.cpp:79-98`.
* Inverse = eq:dose-root: `titrant {}` read at `Speciate.cpp:365-429`, diagnostics `:481-497`; the law `doseToPH` at
  `src/thermo/electrolyte/DoseToPH.cpp:68`; the dosed material and the titrant's water `:100-118`; Q(x) `:122-131`; closure 1e-9 on the normalized
  charge, `DoseToPH.H:110`; `eq_per_mol = -Q(0)/x*` at `DoseToPH.cpp:249`; refusals `:171-230`.
* beta = dx/dpH as a centered difference of the law's answers, with the ideal form 2.303 (m_H + m_OH + sum C alpha (1 - alpha)) as its check; delta pH
  = delta x/beta; the stage rule H9; the pH of the salt of a weak acid (H4); eq_per_mol of ammonia (H11).
* The unit: `src/unitOperations/mixer/ReagentDoser.cpp:146-153` (mandatory bound), `:239-245` (inlet and titrant priced), `:284` (PH state), `:57`
  (law repeated when T moves 1e-3 K), `:332-342` (KPIs); package door `src/thermo/electrolyte/ReactiveVLE.cpp:644`,
  `src/thermo/ThermoPackage.cpp:624`; stream pH written by the reporting pass, `src/unitOperations/flowsheet/Flowsheet.cpp:5265-5281`.
* Heats: eq:reactive-reaction-heat and eq:reactive-reaction-term (sec:reactive-reaction-heat, theoryGuide.tex:14063), listed by
  `ReactiveVLE::reactionHeats`, `ReactiveVLE.cpp:718`; the Hess sums of Table 5; the anchor row of neutralisation01 (`expected`, line 5).
Validity: Davies, I under 0.5 mol/kg (0.224 at most here); closed liquid; 298.15 K except where a unit warms the stream.

## References (nothing was read in this session; papers are not available here)
Only what the shipped cases and the Theory Guide already cite; entries already in `lessonReferences.json` keep their exact wording: Parker 1965,
NSRDS-NBS 2 (`\cite{Parker1965}`; heat of ionization of water, p. 1, through the anchor row of neutralisation01); Parkhurst and Appelo 2013, doi
10.3133/tm6A43 (`\cite{Parkhurst2013}`; water, phosphate, carbonate and ammonia constants, as the records state); Davies 1938, doi
10.1039/JR9380002093 (as in `bjerrum`); Goldberg, Kishore and Lennen 2002, J. Phys. Chem. Ref. Data 31, 231 (acetic and citric acid, cited by the
records and at theoryGuide.tex:14711; NOT in `lessonReferences.json`: the builder matches it at Crossref first).  No textbook is cited: none verified.

## Risks
* Figure 1 looks like figure 4 of `effluent-treatment`: keep three pure acids, the marks and the band.  A reader may take the bench curves for
  measurements: every caption says "run of the engine, Davies, held to no titration".
* The stage rule is page arithmetic on a declared precision, not a design method.  The 6e-8 steps need 12 digits from recorder to table.

## Engine findings (nothing fixed)
* E1. One quantity, two values.  HCl at 0.05551 mol/kg: bench (tree of inorganicLadders01, with `HClaq-formation`, logK25 -0.46) pH 1.3495, 6.9e-4
  mol/kg paired; stream `acidFeed` of neutralisation01 (no such record in its `constant/chemistry`) pH 1.344.  NaCl at 0.0278 mol/kg: 7.0017 against
  7.000.  At 0.10 mol/kg the pair holds 2.04 % of the acid.
* E2. `pH_residual` 1.7e-4 for HCl 0.10 mol/kg to pH 7.0 on the bench.  The dose is right to 1e-10 mol/kg; the closure 1e-9 on the normalized charge
  (`DoseToPH.H:110`) is 2e-10 eq/kg against a slope of 6e-7 mol/kg per pH.  The Theory Guide (sec:dose-to-ph, Method (5)) says "below 1e-6".
* E3. Refusal texts of the unit.  "it supplies 0.005356 eq per mol at the target" counts moles of titrant SOLUTION, the KPI `eq_per_mol` moles of
  reagent (0.998); "at maximumDose = 0.0138971 units of titrant" is not the 0.05 kg/kg the case wrote; the remedy
  "Dose an acid (e.g. `titrant { Cl 1; }`)" is bench grammar inside a unit's message.
* E4. A given-pH `speciate` without `titrant {}` publishes only the normalized `chargeResidual`; the net charge in eq/kg exists only with a titrant,
  and the species CSV has no charge column.  The Q(x) line needs a sum by the recorder.
* E5. The reporting pass speciates the neat titrant stream (doser02 `titrantDose`: "Davies activity at I = 1.98 mol/kg -- beyond its ~0.5 mol/kg trust
  range"): announced, but the stream table then shows a pH for 10 % KOH that the model cannot support.
* E6. No package holds a strong acid with ammonia and no flowsheet component is polyprotic: that heat and those doses cannot be run on a unit.
* E7. The stream table CSV writes mole fractions with six decimals: a reagent flow rebuilt from it read 0.99998 kmol/h for a dose of 1.0000001.

## What I could not verify
* Any curve against a measured titration, and the pK values against their sources (records read, papers not).
* Whether concept ids for "equivalence point" and "buffer capacity" exist, and whether the gates accept the new `leadsTo` on `bjerrum`.
* The forward curve through a plain `mixer` at zero dose (the S0 fix of the engine's design note): not run; the chapter does not use it.
* vitest, tsc and PDF builds: not run, by instruction.  After the container restart of 2026-12-26 the three shipped cases were run again
  (same numbers); the other tables are the runs of 2026-12-25 on the same commit `f716e772ca`.

## Built 2026-12-26: what the builder changed, and why

The recorder measured every number of the tables above again; they agree, and where the grid below adds points the run is the source.

* **Ten worked examples, not nine.**  The three curves of section 1 are a card of their own (Example 1), so the hand routes keep their numbers 2 to 10
  and every figure sits in a card that names its runs.
* **Past the equivalent dose.**  The text does not say that the three curves run on one line.  The hydrochloric and the acetic curve are one line; the
  phosphoric curve is already at pH 12 there and lies above them, by 0.38 at 3.2 mol for a mole and by 0.02 at 4.5.
* **Links.**  One `leadsTo` for each section: section 1 to `ionic-solutions` (pH as an activity), section 3 to `bjerrum` (fractions and crossings),
  section 6 to `loop-instruments`, section 9 to `effluent-treatment`.  `control-valve` is not linked: the tree's `seeAlso` of `instrumentation`
  carries the chapter instead.  `bjerrum` section 3 leads here; `effluent-treatment` section 4 names the chapter and links the concept `titration-curve`.
* **The tree's word on the gain.**  "A hundred thousand times", not "a millionfold": the buffer capacity of the hydrochloric water runs from 0.152 at
  pH 1.3 to 6.0e-7 at pH 7, a factor of 2.5e5.
* **Doses of the unit on the hydrochloric water** are shown as differences to the dose at pH 7, in grams per hour, because the page shows at most four
  significant digits and the whole permit lies in the fifth.
* **The window by hand** moves the pK of water to the outlet temperature (0.71 K above 25 degC, pK 13.977) with the listed heat; without it the hand
  value is 2 % low.
* **"One part in ten thousand"** leaves the permit on the low side only (pH 5.12); on the high side the same error lands at pH 8.89, inside.  The text
  says so.
* **Sodium carbonate** takes 1.95 protons for a mole at pH 5, not "two below pH 5".
* **Grid added by the recorder:** x = 0.09999 for hydrochloric acid, r = 4.5 for both ladders (the largest ionic strength of the chapter is 0.243 mol/kg
  at r = 4.5 of phosphoric acid, not 0.224), a target of pH 4 on the acetic unit, denser targets for the trim and for the weak reagents, the free ions of
  the two outlets of the hydrochloric unit, and one water run on both homes (pH 1.349 on the bench, 1.344 in the flowsheet) for the limits.
* **Three concepts defined here:** `titration-curve`, `equivalence-point`, `buffer-capacity`.
* **Reference added:** Goldberg, Kishore and Lennen (2002), matched at Crossref; the article was not read, and the limits say that no titration is
  held to a measurement.
* **Engine finding met while building (beside E1 to E7):** the closure verdicts of a run print the mass closure as a percentage of 100 and the element
  closure as a deviation from zero under the same band text "100 +- 0.1 %".
