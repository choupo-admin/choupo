# C1081 design: `model-fitting` -- "One table, many measurements"

STATUS: design only, 2026-12-26.  Nothing built, nothing committed, no vitest, no compile.  Every number below was computed
on 2026-12-26 either by an engine run on a scratch copy (tree a scratch copy, commit
`fad605456e`, binary `choupoProps` of that tree, `CHOUPO_HOME` = the tree) or by the script beside this file:

- a scratch copy (hand examples; output in `c1081_design_numbers.out`)
- a scratch copy (16 engine runs, 1.2 s; output in `c1081_engine_scan.out`)

The real fit (learning curves, held-out scores, the antisolvent example) does NOT exist in the tree.  It has marked SLOTS
(section 12) and no number of it is written anywhere in this file.

## 0. Bad news first

1. **The engine cannot fit a parameter of extended UNIQUAC.**  `fitParameters` fits molecular pairs (bubble points, tie lines,
   heats of mixing, composite blocks, `docs/theoryGuide.tex` `sec:fit-composite`); `electrolyteFit` fits ONE salt in water at ONE
   temperature to gamma and phi, for Pitzer and eNRTL only (`src/propertyOps/ElectrolyteFit.H:56`).  No operation fits several
   salts, several temperatures or a heat together.  The chapter therefore shows the engine EVALUATING a set while one of its
   numbers is moved by hand (a declared variation of the set in the case, which the engine accepts, see 2.1), and does the
   fitting itself on two miniatures.  This is honest and it is enough to teach; it is not "the engine trains a model".
2. **No engine operation holds out a whole salt or a whole ion.**  `electrolyteFit.heldOut` takes interleaved points of the same
   table and says itself that this is no validation (`ElectrolyteFit.H:70`).  The held-out salts of section 7 are page
   statistics made by the recorder on measured values that are in the tree.
3. **Step three (the small network) cannot be shown on real data today** without inventing something.  The design shows WHY
   it is needed (a whole ion held out leaves the vectors without a value) and leaves its score to a slot.
4. **Extended UNIQUAC with a second solvent stops in the engine** (stated by `two-electrolyte-rulers`, section "Another solvent,
   or a salt with no data?"; I did not re-run the refusal, the builder records its message).  The antisolvent section runs on the
   eNRTL mixed-solvent case that exists, and says that the example model of the chapter is not the one that runs there.
5. With more product terms than the data can fix, the held-out value of some salts **has no stable number** (it grows with the
   number of passes of the fit).  This is the phenomenon, not a bug, but the builder must define the statistic (2.4, doubts).

## 1. Identity and place

- id `model-fitting`; title **"One table, many measurements"**; label in the tree "Fitting"; level core;
  discipline "Property data & parameters"; kind construction; origins engine, page, reference, assumption.
- Node `property-estimation` ("Properties and estimation"), fifth chapter, right after `networks-in-thermodynamics`
  (`gui/src/ui/methods/curriculumTree.ts:863-870`).  Also listed as seeAlso under the electrolyte node beside
  `electrolyte-parameter-sets`.
- Theory Guide: `\subsection{One table fitted to many kinds of measurement}\label{sec:fitting-one-table}` placed after
  `sec:networks-inside-thermodynamics` (`docs/theoryGuide.tex:7767`).
- Blurb (<= 12 words): "How one table of numbers is fitted to every kind of measurement."
- Opening question (to be felt): *A crystallizer throws salt out of water by adding alcohol.  The model that sizes it is a
  formula with a table of numbers.  Nobody measured those numbers: they were chosen so that the formula agrees with
  measurements.  Chosen how, from what, and how far can each be trusted where nothing was measured?*

What it does NOT tell again (link instead):

| already told in | what | this chapter |
|---|---|---|
| `networks-in-thermodynamics` s4-s6 | hinge, weight, loss, one step of training with one number and one point, learning rate, the words test set and overfitting | starts from that step; adds a second number, a second family, the balance, and SHOWS overfitting with numbers |
| `networks-in-thermodynamics` s7 | a molecule as numbers (groups, graph, text) | used in section 6 in one sentence, linked |
| `excess-properties` s2-s3 | slope with composition = gamma; slope with T = heat | used, linked, not derived |
| `electrolyte-property-ledger` s1, s8 | extended UNIQUAC as one function; r, q, u0, ut; a salt is not assembled from its ions | section 1 counts the numbers and moves one; no formula of the model is repeated |
| `two-electrolyte-rulers` s3, s6 | sets are never mixed; second solvent; a salt with no data | linked from sections 2 and 8 |
| `least-squares` | sum of squares, weighting as an error model, Levenberg-Marquardt, covariance, held-out verdict of ONE pair | section 4 links "Weighting and the error model"; the chapter adds the balance BETWEEN families |
| `sentence-to-decision`, `property-data-sources` | held-out test of one fitted pair | section 7 generalizes to whole salts and ions |
| `choosing-a-model` | general equations against the reference equation of a fluid | section 9 uses one row and links |
| `crystallization` s2 | antisolvent yield by mass balance | section 8 supplies the thermodynamics it takes as given |

## 2. Measured tables

### 2.1 Engine: one number of the table moved, every family read (16 runs)

Case: copy of `tutorials/props/electrolyte/euniquac01_nacl_thomsen1996` with the set `Thomsen1996` copied into
`constant/parameters/ExtendedUNIQUAC/Thomsen1996/` and each of its three files declaring `variationOf <its name>;` and a
`variationReason "...";`.  Without that declaration the run stops (`src/thermo/PinCheck.cpp:801`, "shadows the catalogue
record of the same name without declaring what it is"); with it the run goes on.  A set under a new name is refused
(`unknown aqueous activity model 'extendedUNIQUAC/Teaching'`).  The pair moved is Na-Cl: `u0 1443.23 K; ut 15.635 K/K`
(`data/standards/parameters/ExtendedUNIQUAC/Thomsen1996/interactions.dat:45`), `u = u0 + ut (T - 298.15)`
(`src/thermo/electrolyte/ExtendedUNIQUAC.cpp:260`).  The case compares with the measured files it ships: gamma and phi at
25 C (Thomsen 2009 Table 5.3 as transcribed), L_phi at 25 C (Parker 1965), gamma and phi at 50 and 100 C (Archer 1992).
Command: `python3 c1081_engine_scan.py <copy> <tree>/choupoProps`.  Mean absolute deviations:

| u0 (K) | ut (K/K) | gamma 25 C, % | phi 25 C, % | L_phi 25 C, J/mol | gamma 50 C, % | gamma 100 C, % | phi 100 C, % |
|---|---|---|---|---|---|---|---|
| 1403.23 | 15.635 | 5.526 | 1.827 | 478.3 | 5.509 | 4.091 | 1.236 |
| 1413.23 | 15.635 | 4.421 | 1.449 | 363.6 | 4.460 | 3.323 | 1.235 |
| 1423.23 | 15.635 | 3.323 | 1.156 | 253.6 | 3.418 | 2.562 | 1.417 |
| 1433.23 | 15.635 | 2.230 | 1.221 | 148.0 | 2.384 | 2.177 | 1.594 |
| 1438.23 | 15.635 | 1.929 | 1.254 | 96.9 | 1.870 | 2.199 | 1.682 |
| **1443.23** | **15.635** | **1.869** | **1.285** | **54.5** | **1.875** | **2.254** | **1.768** |
| 1448.23 | 15.635 | 2.126 | 1.425 | 65.0 | 2.210 | 2.498 | 1.854 |
| 1453.23 | 15.635 | 2.395 | 1.570 | 94.6 | 2.545 | 2.741 | 1.938 |
| 1463.23 | 15.635 | 3.072 | 1.853 | 167.7 | 3.215 | 3.225 | 2.104 |
| 1443.23 | 14.635 | 1.869 | 1.285 | 1021.6 | 3.938 | 6.833 | 2.280 |
| 1443.23 | 15.135 | 1.869 | 1.285 | 490.1 | 2.642 | 3.898 | 1.206 |
| 1443.23 | 15.385 | 1.869 | 1.285 | 237.4 | 1.999 | 2.468 | 1.439 |
| 1443.23 | 15.885 | 1.869 | 1.285 | 313.8 | 2.294 | 3.164 | 2.084 |
| 1443.23 | 16.135 | 1.869 | 1.285 | 580.9 | 2.713 | 4.066 | 2.386 |
| 1443.23 | 16.635 | 1.869 | 1.285 | 1115.1 | 3.550 | 5.836 | 2.953 |

What the table says, in three sentences the chapter uses:
- One energy moved by 10 K in 1443 (0.7 %) moves every family: gamma at 25 C from 1.87 to 2.40 %, the heat from 54 to 95 J/mol,
  gamma at 100 C from 2.25 to 2.74 %.  Point values at 25 C (run of 1443.23 against 1453.23): at 2.44 mol/kg gamma 0.6823 ->
  0.6930, phi 1.0338 -> 1.0412, a_w 0.91300 -> 0.91240, L_phi -1024 -> -912 J/mol.
- The slope `ut` changes NOTHING at 25 C (1.869 and 1.285 in every row) and changes the heat at 25 C twenty-fold (54 -> 1022
  J/mol for 1 K/K) and gamma at 100 C threefold (2.25 -> 6.83 %).  Activities at one temperature cannot fix the slope.
- The families do not agree on the best value: gamma at 25 C is best at 1443, phi at 25 C near 1423 (1.156), phi at 100 C at
  1413 or below (1.235), the heat at 1443.  A table that serves all of them is a compromise, and the weights decide it.

The solid.  Same method on a copy of `euniquac05_halite_gypsum_leal2025` (set `Leal2025`, four files with `variationOf`;
Na-Cl `u0 1443.229`, `interactions.dat:84`), operation `halite_293p1` (7 mol/kg NaCl let to equilibrium with halite):

| u0 Na-Cl (K) | NaCl left in solution at 293.1 K, mol/kg | at 323.4 K |
|---|---|---|
| 1433.229 | 6.2798 | 6.4102 |
| 1443.229 (the set) | 6.1358 | 6.2935 |
| 1453.229 | 6.0033 | 6.1846 |

10 K in the energy is 2.2 % in the solubility of the solid.  The same number that sets a vapor pressure sets a crystal yield.

Other engine facts measured (one run each):
- `electrolyteFit01_nacl`, Pitzer, 18 fitted points and 5 interleaved held-out points of the same table: seen AAD gamma 0.074 %,
  phi 0.063 %; held out 0.060 %, 0.063 %.  The run prints "HELD OUT (5 interleaved points of the SAME source, never handed to
  the fitter; not a validation)".  eNRTL with two numbers on the same table misses by up to about 3 %.
- `enrtl_mixed_nacl_ethanol_esteso` (eNRTL, mixed solvent, nothing refitted): AAD of gamma of NaCl 1.01, 5.27, 5.27, 2.70, 1.19,
  7.81, 7.79 % at 0, 20, 40, 60, 70, 80, 90 mass % ethanol; the run states "reference = infinite dilution in the MIXED solvent
  (no Born on this route)".
- `eosLadder01_water_methane_against_reference`: liquid water at 298.15 K, 1 bar: reference equation 997.05 kg/m3 (81 of 81
  check values reproduced, worst 5e-7); liquid roots of three general equations give molar volumes 2.384e-5, 2.123e-5,
  1.954e-5 m3/mol = 755.7, 848.6, 922.0 kg/m3 (-24.2, -14.9, -7.5 %).  These rows already feed `choosing-a-model`
  (`choosingAModelFacts.ts:265`): section 9 imports ONE of them from the same home, it does not record a second copy.

### 2.2 Hand miniature A: one function, two numbers, two families (synthetic, declared)

Model (the smallest with "an energy linear in temperature"): `gE/RT = A x1 x2`, `A = (u0 + ut (T - T0))/T`, `T0 = 300 K`.
From this ONE function: `ln gamma1 = A x2^2`; heat of mixing `hE = R (u0 - ut T0) x1 x2` (from `hE/RT = -T d(gE/RT)/dT`, the T
cancels: a clean hand result); bubble pressure `P = x1 gamma1 P1s + x2 gamma2 P2s`; solubility of solid 1 from
`x gamma1(x) = x_ideal`.  Writing `p = u0/T0`, `q = ut`: `A(300) = p`, `A(330) = (p + 0.1 q)/1.1`, `hE/R = 300 (p - q) x1 x2`.
The model is LINEAR in p and q, so every fit below is a 2 x 2 system the reader can solve.

Four quantities from one table (declared: P1s 40 kPa, P2s 20 kPa, ideal solubility 0.100; x1 = 0.5; 300 K):

| table | A | gamma1 | hE, J/mol | P bubble, kPa (ideal 30) | solubility x (ideal 0.100) |
|---|---|---|---|---|---|
| u0 300 K, ut 0.5 | 1.0000 | 1.2840 | 311.8 | 38.52 | 0.0398 |
| u0 330 K, ut 0.5 | 1.1000 | 1.3165 | 374.2 | 39.50 | 0.0360 |
| u0 300 K, ut 0.6 | 1.0000 | 1.2840 | 249.4 | 38.52 | 0.0398 |
| u0 300 K, ut 0.6, at 330 K | 0.9636 | 1.2724 | 249.4 | 38.17 | 0.0412 |

Row 3 is the miniature of the engine finding of 2.1: the slope moves the heat by 20 % and nothing else at 300 K.

The "measurements" (SYNTHETIC: computed from a liquid whose energy BENDS with temperature, `u = 300 + 0.5 d + 0.02 d^2`,
`d = T - 300`, which the straight-line model cannot follow; no noise added):

| family | T, K | x1 | value |
|---|---|---|---|
| activity, ln gamma1 | 300 | 0.2, 0.5, 0.8 | 0.64000, 0.25000, 0.04000 |
| activity, ln gamma1 | 330 | 0.2, 0.5, 0.8 | 0.64582, 0.25227, 0.04036 |
| heat, hE | 300 | 0.3, 0.5 | 261.9, 311.8 J/mol (hE/R = 31.5, 37.5 K) |

Each condition alone asks: p = 1 (activities at 300 K); p + 0.1 q = 1.110 (activities at 330 K), hence q = 1.10; p - q = 0.5
(heats), hence q = 0.50.  Two numbers, three demands.  Fits (scales declared: 0.01 in ln gamma, 10 J/mol in heat):

| objective | p | q | mean error ln gamma | mean error heat, J/mol |
|---|---|---|---|---|
| activities alone | 1.0000 | 1.1000 | 0.0000 | 344.2 |
| heats alone (p from the cold activities) | 1.0273 | 0.5273 | 0.0085 | 0.0 |
| scaled sum, 6 activity points + 2 heats | 1.0272 | 0.5290 | 0.0084 | 1.0 |
| scaled sum, 60 + 2 | 1.0265 | 0.5437 | 0.0082 | 9.9 |
| scaled sum, 600 + 2 | 1.0211 | 0.6578 | 0.0065 | 78.4 |
| scaled sum, 6000 + 2 | 1.0069 | 0.9551 | 0.0021 | 257.1 |
| scaled and BALANCED (each family divided by its count), any count | 1.0272 | 0.5278 | 0.0084 | 0.3 |

("60, 600, 6000" = the same six points counted 10, 100, 1000 times, as if more laboratories had repeated them: a declared
device of the page.)  With 6000 activity points the two heats are off by 257 J/mol, 26 times their scale, and the fit looks
better than ever on the activities (0.0021).  Balanced, both families stay inside their scales whatever the count.

One step by hand at the ideal liquid p = q = 0 (balanced; weight of an activity row 1/(6 x 0.01^2) = 1666.7, of a heat row
(R/10)^2/2 = 0.34565 per K^2):

| row | d model/dp | d model/dq | error | to dL/dp | to dL/dq |
|---|---|---|---|---|---|
| ln gamma1, 300 K, 0.2 | 0.6400 | 0 | -0.64000 | -1365.33 | 0 |
| 300 K, 0.5 | 0.2500 | 0 | -0.25000 | -208.33 | 0 |
| 300 K, 0.8 | 0.0400 | 0 | -0.04000 | -5.33 | 0 |
| 330 K, 0.2 | 0.5818 | 0.0582 | -0.64582 | -1252.50 | -125.25 |
| 330 K, 0.5 | 0.2273 | 0.0227 | -0.25227 | -191.12 | -19.11 |
| 330 K, 0.8 | 0.0364 | 0.0036 | -0.04036 | -4.89 | -0.49 |
| hE/R, 0.3 | 63.0 K | -63.0 K | -31.5 K | -1371.89 | +1371.89 |
| hE/R, 0.5 | 75.0 K | -75.0 K | -37.5 K | -1944.29 | +1944.29 |
| sum | | | | -6343.7 | +3171.3 |

Step with learning rate 2e-5: p = 0.1269, q = -0.0634; loss 1593.4 + 829.0 -> 1240.7 + 318.1.  What the reader must see in the
table: a cold activity sends its error to p only; a warm one sends a tenth of it to q; a heat sends it to both with opposite
signs.  That routing IS the chain rule.  Path (balanced): step 5 (0.3915, -0.1326), 20 (0.6560, 0.0664), 100 (0.9904,
0.4820), 200 (1.0252, 0.5253), 500 (1.0272, 0.5278).  Note q goes the WRONG way for five steps, then turns: the first steps
serve the larger error.  Unbalanced with 600 points (rate 2e-7): the heat loss falls 1658 -> 37 in two steps, then RISES to
1451 at step 10 while the total falls, and ends at 123 (step 2000) against 0.001 in the balanced fit: one family's error
rising while the sum falls is the picture of drowning.

### 2.3 Hand miniature B: a table of salts, a vector per ion (measured values in the tree)

Mean ionic activity coefficient at 1 mol/kg and 25 C, the evaluated values of Hamer and Wu (1972) as transcribed in
`data/curation/electrolytes/<cation>-<anion>/constant/experiments/*.dat` (each file names its table and page; reference
already in `lessonReferences.json`).  No model stands between the reader and these numbers.

| | Cl | Br | I | NO3 | acetate |
|---|---|---|---|---|---|
| Li | 0.775 | 0.803 | 0.912 | 0.743 | 0.689 |
| Na | 0.657 | 0.687 | 0.734 | 0.549 | 0.757 |
| K | 0.604 | 0.617 | 0.646 | 0.444 | 0.783 |
| Rb | 0.583 | 0.578 | 0.574 | 0.430 | 0.792 |
| Cs | 0.546 | 0.540 | 0.534 | 0.421 | 0.802 |

(Hydroxides are in the tree for Li, Na, K, Cs: 0.522, 0.674, 0.733, 0.782; fluorides for K, Rb.  Kept for a problem.)
Read the table: down the first four columns gamma FALLS from Li to Cs; down the acetate column it RISES.

One number per ion ("a vector of length one"): `ln gamma(MX) = a_M + b_X`.  Then a missing corner of any square is
product over quotient, by hand:

| predicted | from | arithmetic | measured | error |
|---|---|---|---|---|
| KBr | NaCl, KCl, NaBr | 0.604 x 0.687 / 0.657 = 0.632 | 0.617 | +2.4 % |
| KI | NaBr, KBr, NaI | 0.617 x 0.734 / 0.687 = 0.659 | 0.646 | +2.0 % |
| RbBr | KCl, RbCl, KBr | 0.583 x 0.617 / 0.604 = 0.596 | 0.578 | +3.0 % |
| K acetate | NaCl, KCl, Na acetate | 0.604 x 0.757 / 0.657 = 0.696 | 0.783 | -11.1 % |
| CsI | LiCl, CsCl, LiI | 0.546 x 0.912 / 0.775 = 0.643 | 0.534 | +20.3 % |
| Cs acetate | LiCl, CsCl, Li acetate | 0.546 x 0.689 / 0.775 = 0.485 | 0.802 | -39.5 % |

Near neighbors: 2 to 3 %.  Far neighbors, or across the reversal: 11 to 40 %.  One number per ion cannot hold an order that
reverses; a second number per ion (a product term `c_M d_X`) can.

### 2.4 Whole salts held out: seen error falls, unseen error turns (same 25 values)

Model `ln gamma = mu + a_M + b_X + sum_k c_Mk d_Xk`, K product terms; fitted to 24 salts, asked for the 25th, 25 times.
Errors in per cent of gamma.  Procedure of the script: the unseen cell is filled with the model's own value and the fit
(row and column means, then the K largest singular terms of what is left) repeated to a fixed point.

| freedom | numbers | seen: mean (max) | held out: median | held out: mean (max) | salts with no stable value |
|---|---|---|---|---|---|
| one number for all | 1 | 17.6 | - | 18.4 (53) | 0 |
| a number per ion, K = 0 | 9 | 6.48 (36.3) | 5.66 | 10.25 (62.2, Li acetate) | 0 |
| + one product, K = 1 | 16 | 1.33 (4.70) | 3.35 | 5.64 (15.3, Cs acetate) | 0 |
| + two products, K = 2 | 21 | 0.40 (1.44) | 4.28 | not defined | 4 of 25 (Li, Na, K nitrate; CsI) |
| + three, K = 3 | 24 | 0.12 (0.50) | about 19 | not defined | 15 of 25 |
| a free table | 25 | 0 | no value at all | no value | 25 |

"No stable value": between 3 000 and 30 000 passes the predicted cell moved by more than 0.5 % (CsI at K = 2: +181 %, then
+763 %, then +9392 % at 300 000 passes).  The 24 seen salts do not fix it; the fit is free to say anything there, and its
seen error is 0.40 %.  This is overfitting with nothing hidden: **seen 6.5 -> 1.3 -> 0.40 -> 0.12 -> 0; unseen median 5.7 ->
3.4 -> 4.3 -> 19 -> none.**  The step from 9 to 16 numbers earns its place; the step to 21 does not.

A whole ION held out (all five acetates removed before the fit): the vectors of the cations exist, `b_acetate` does not.
Using the mean anion in its place gives errors of +17, -14, -27, -32, -37 % (Li to Cs).  Vectors fill a hole in a table;
they do not make a row that was never there.

### 2.5 The electric term in a mixed solvent (measured values in the tree)

`tutorials/props/electrolyte/enrtl_mixed_nacl_ethanol_esteso/system/propsDict`: gamma of NaCl in ethanol-water at 25 C and the
Debye-Hueckel coefficient A_phi of each solvent mixture, both from Esteso et al. (1989), Tables I and II (reference in
`lessonReferences.json`; values as typed in the case, paper not opened by me).  Hand arithmetic: the Debye-Hueckel term in
Pitzer's form for a 1:1 salt, `ln gamma = -A_phi [ sqrt(m)/(1 + b sqrt(m)) + (2/b) ln(1 + b sqrt(m)) ]`, b = 1.2:

| ethanol, mass % | A_phi | m, mol/kg | measured gamma | electric term alone | electric term with water's A_phi |
|---|---|---|---|---|---|
| 0 | 0.3910 | 0.2000 | 0.735 | 0.675 | 0.675 |
| 20 | 0.4878 | 0.1999 | 0.668 | 0.612 | 0.675 |
| 40 | 0.6434 | 0.1998 | 0.600 | 0.523 | 0.675 |
| 60 | 0.8962 | 0.2000 | 0.492 | 0.406 | 0.675 |
| 70 | 1.0790 | 0.1889 | 0.438 | 0.345 | 0.680 |

Measured fall from water to 60 %: 0.735 -> 0.492 (-33 %).  Electric term that feels the solvent: 0.675 -> 0.406 (-40 %).
Electric term that keeps water's coefficient: no change at all.  Most of the effect of the alcohol on the ions is in the
electric term; a model whose electric term is blind to the solvent has to push all of it into the short-range table.

## 3. The argument, section by section (9 sections + 1 slot section)

Every section: one idea, one example, one figure the text reads.  "E" = number from an engine run, "P" = page arithmetic
recorded by the recorder, "D" = declared.

### S1. A formula with a table of numbers
Idea: a physical model is a function with empty boxes.  The physics fixes the shape; the boxes are filled from measurements.
Image before formula: a recipe with blanks for the amounts.
Example (P, 2.2 first table): the miniature model, four quantities at 300 K from A = 1: gamma 1.284, heat 311.8 J/mol, bubble
pressure 38.52 kPa where the ideal liquid gives 30, solubility 0.040 where the ideal gives 0.100.
Engine (E): the boxes of NaCl in water in the set of 1996: two size numbers for each ion (Na 1.4034, 1.1990; Cl 10.386, 10.197;
`species.dat:30,32`) and four energies each with a slope (Na-water, Cl-water, Na-Cl, Cl-Cl; `interactions.dat:36-47`): 12
numbers.  The counts are read from the record by the recorder, never typed.
Figure 1: left a table (boxes), middle one function, right four instruments (a cell, a boiling flask, a calorimeter, a flask
with crystals), an arrow from the function to each.  The eye must see ONE box in the middle.
Links: `electrolyte-property-ledger` "One function and its slopes"; `excess-properties` "The slope with temperature gives the
heat of mixing".

### S2. One table must serve every measurement
Idea: because all quantities come from one function, a number cannot be chosen for one of them alone.
Example (E, 2.1): Na-Cl energy moved by 10 K; every column moves; halite solubility 6.136 -> 6.003 mol/kg.  Then the slope:
nothing moves at 25 C, the heat goes from 54 to 1022 J/mol, gamma at 100 C from 2.25 to 6.83 %.  Hand twin: row 3 of 2.2.
Figure 2 (CONTROL 1): five small panels sharing one horizontal axis, the value of the energy (1403 to 1463 K), vertical axis
the mean deviation of one family (gamma 25 C, phi 25 C, heat 25 C, gamma 100 C, phi 100 C); a marker moved by one slider over
the nine recorded runs; a toggle switches the axis to the slope (seven recorded runs).  The eye must see that the valleys
are not at the same place, and, on the slope axis, that two panels are flat lines.
What it does not show: the other eleven numbers were kept; a real fit moves all at once.
Links: `two-electrolyte-rulers` "Why is a set never mixed with another?" (the reason is this section); `electrolyte-temperature`.

### S3. Sending each error back to the table
Idea: backpropagation is the chain rule through the equations of the model; each kind of measurement has its own route back.
Bridge: C1075 s6 did it for one number and one point.  Here two numbers and two families.
Example (P, 2.2 step table): the eight rows.  The heat rows send -1372 and -1944 to dL/dp and +1372, +1944 to dL/dq; the
step goes against the slope, so p rises and q falls at first (q turns back after step 5).
Figure 3: the computation drawn as boxes left to right (p, q -> u(T) -> A -> gE -> ln gamma | hE), and under it the same boxes
with arrows reversed, each arrow labelled with the factor of the hand table (0.64; 0.0582; 63 K; -63 K).  Thick arrow = large
factor.  The eye must see that the heat reaches q with weight one and a warm activity with weight one tenth.
Formula: `dL/dp = sum_k 2 w_k e_k (d model_k/dp)`; where-list with units.
Note "in the engine": the fitters of the engine take this slope by finite differences (`sec:fit-composite`: forward-difference
Jacobian), which is the same chain rule done by trial; the engine has no fitter for this model (bad news 1).
Links: `networks-in-thermodynamics` "One step of training, by hand"; `least-squares` "Finite-difference Jacobian".

### S4. Unlike things in one sum: a scale and a balance
Idea: a heat in J/mol and a logarithm of gamma cannot be added.  Each error is divided by a scale of its family (what counts
as "one unit wrong"), and each family is divided by its number of points, so that every family weighs the same.
Example (P, 2.2 fit table): activities alone leave the heats 344 J/mol off; with 6000 activity points against 2 heats the
plain sum leaves them 257 J/mol off; balanced, 0.3 J/mol at any count, with the activities at 0.0084.
Figure 4a (CONTROL 2): the plane (p, q) with the three lines p = 1, p + 0.1 q = 1.11, p - q = 0.5 (they do not meet in one
point: the triangle IS the conflict) and the fitted point; a selector "activity points: 6, 60, 600, 6000" and a switch
"balanced".  Unbalanced, the point walks from the heat line toward the corner of the two activity lines; balanced, it stays.
Recorded: 8 fitted points (P).  Figure 4b: loss of each family against the step number (log axis), balanced and unbalanced
(600): in the second the heat curve dips, climbs back by a factor of forty and stays high while the total falls.
Honest sentence: the balance is a choice, not a law; `least-squares` gives the statistical reading of a weight
("Weighting and the error model"), which is exact only when the scatter of each measurement is known.
Links: `least-squares`; `database-to-parameters` "Objective function".

### S5. Three steps of freedom: a table, then a vector for each species
Idea: how many boxes?  (a) one box per pair: free, and empty wherever nobody measured; (b) a short list of numbers per
species and a rule that builds the pair from two lists: fewer numbers, and a value for a pair nobody measured.
Example (measured values, 2.3): the 25 salts; squares by hand: KBr +2.4 %, KI +2.0 %, RbBr +3.0 %; then K acetate -11 %,
CsI +20 %, Cs acetate -40 %.  One number per ion cannot reverse an order; two can.
Say plainly: in this miniature the "pair quantity" is a measured gamma, not an energy of the model; the idea carried over
is the form (pair built from two lists), nothing else.
Figure 5: the 5 x 5 table as tiles (color = gamma) with one tile removed and the three used for it outlined; beside it,
gamma against the cation (Li to Cs) with one line per anion: four lines fall, the acetate line rises and crosses them.
The crossing is what the eye must find.
Links: `electrolyte-property-ledger` "Where the numbers of the model come from" (there: a salt is not assembled from its
ions in the published sets; here: what it would take to do so, and what it costs).

### S6. The third step: a small network, and when it is needed
Idea: a vector exists only for a species that was in the data.  For a species never seen, the vector must be COMPUTED from
what is known about it (charge, size, the atoms it is made of): that computing function is where a small network enters.
Example (P, 2.4 last paragraph): all five acetates removed; no `b_acetate`; with the mean anion: +17, -14, -27, -32, -37 %.
Second reason, in one paragraph without numbers: an energy linear in temperature is itself a restriction (2.2: the synthetic
liquid bends and the straight line cannot follow, the residue 0.0084 never goes away); a network may bend, and must then be
watched for bending where no data are.
Figure 6: three drawings side by side with a count under each: a table with holes (25 boxes for 5 x 5); two strips of
vectors and a product sign (16); the same strips fed by a small box "from what the ion is" (count: SLOT).
Rule stated here and used in S7: each step is KEPT only if it lowers the error on data the fit never saw.
SLOT S6-a: one sentence and one row per step with the held-out score of the real fit (see 12).
Links: `networks-in-thermodynamics` "A molecule as numbers" (how a species becomes numbers), "From a straight line to a bent line".

### S7. The honest test, written before the fit
Idea: the only error that counts is on data the fit never saw, and "never saw" has degrees.
Three degrees, each with its number:
1. points of the same table left out (E): seen 0.074 %, left out 0.060 %.  The test is passed and says nothing: the points
   left out lie between points that were seen, from the same hand.  The engine prints that itself.
2. a whole salt left out (P, 2.4): median 3.4 % at the best freedom, with single salts at 15 %.
3. a whole ion left out (P): 14 to 37 %.
(Whole SOURCES left out is the fourth degree and the one that catches a laboratory's own bias; the tree has no miniature
for it with independent sources of one salt in a form I checked.  Stated in words; number in SLOT S7-b.)
The curve (P, 2.4): seen 17.6, 6.5, 1.3, 0.40, 0.12, 0 against unseen 18.4, 5.7, 3.4, 4.3, about 19, none.
Figure 7 (CONTROL 3): horizontal axis the count of numbers (1, 9, 16, 21, 24, 25), two curves: seen error falling to zero,
unseen error with its lowest point at 16 and broken where no stable value exists (drawn as an open band, not as a point).
Control: click a tile of the 5 x 5 table to hold that salt out and choose the freedom; the panel shows the predicted and the
measured value from the recorded table (4 x 25 rows) and marks "no stable value" where the recorder found one.
The protocol, as a box of five lines: what is held out is decided and written down BEFORE the first fit; the held-out data
are opened once; nothing is tuned after opening; if something is tuned, a fresh set is needed; the score is reported by
family and with its worst case, never as one mean.  Why "sealed": every look at the held-out score while choosing the freedom
turns it, a little, into training data.  Hand illustration with the same table: choosing K by looking at the unseen curve
uses those 25 answers; the honest score of the chosen K then needs salts outside the 25 (the four hydroxides: Problem 5).
Learning curve over training steps: SLOT S7-a (the real fit); the page says that the same picture is seen along the steps
of a long fit, and that training is stopped where the unseen error turns.
Links: `sentence-to-decision` "Held-out error"; `least-squares` "Independence of the held-out evidence"; `property-data-sources`.

### S8. The hardest target: salt, water, alcohol, a solid, and temperature
Idea: an antisolvent crystallizer asks one function for everything at once, and each kind of measurement fixes a different
part of the table.
Example by hand (2.5): at 0.2 mol/kg the measured gamma of NaCl falls 0.735 -> 0.668 -> 0.600 -> 0.492 from water to 60 %
ethanol; the electric term with the solvent's own coefficient gives 0.675 -> 0.612 -> 0.523 -> 0.406; with water's
coefficient 0.675 throughout.  So the electric term must feel the mixed solvent, or the short-range numbers are asked to
imitate electricity.
Engine (E): the mixed-solvent model that runs today holds these measurements within 1.0 to 7.8 % depending on the alcohol
content, worst above 80 %, where the case's own header says the ions pair up, which a model of fully separated ions cannot
represent.  The sets of extended UNIQUAC stop when a second solvent is declared (builder records the message).
Figure 8: a matrix, rows = entries of the table (ion-water, ion-alcohol, water-alcohol, ion-ion, slopes with temperature,
the constant of the solid, the electric term), columns = kinds of measurement (activity in water, activity in the mixture,
boiling of water-alcohol, heat of dilution, solubility in water against temperature, solubility in the mixture).  A dot where
the measurement moves the entry.  The eye must see that no column fills all rows and no row is filled by one column: only
the linked fit closes the table.  The dots are DECLARED by the designer of the page from the equations (which term contains
which entry), stated as such; two of them are backed by engine rows (2.1: slope <- heat; energy <- solubility).
SLOT S8-a: the antisolvent example of the real parameter set (solubility against alcohol content and temperature, beside
measurements, with its case).  Until then the section ends on the matrix and on the yield link.
Links: `crystallization` "Yield and mass balance: cooling, evaporation, antisolvent"; `two-electrolyte-rulers` "Another
solvent, or a salt with no data?"; `sle-pair`; `electrolyte-parameter-sets` "What the measurements can decide".

### S9. What stays outside
Idea: a model for everything is not the model for the few fluids on which whole industries meter energy.  Water and steam,
the refrigerants, the working pairs of absorption cycles have equations of their own with many fitted numbers and far
tighter agreement; a general table neither replaces them nor should be trained to imitate them.
Example (E, shared row of `choosing-a-model`): liquid water at 25 C: 997.05 kg/m3 from its reference equation; 756, 849, 922
from three general equations.  One sentence, one small bar figure (Figure 9), and the link.
Rule of the page: the general fit begins where the dedicated equations end, and a case says which one it used.
Links: `choosing-a-model` "The more physical model is not always the nearer"; `pure-fluid-states`; `absorption-chiller`;
`networks-in-thermodynamics` "A tolerance, and what it costs" (last paragraph says the same in one line: do not repeat).

### S10 (slot section, hidden until the parameter set lands): The fit of the engine's own set
Content, all from the record and the case that arrive: the families of measurement used and the weight of each; the protocol
as it was sealed (what was held out: sources, salts, ions); learning curves; held-out scores by family with the worst case;
the three steps and which were kept; SLOT S10-data: the ONE sentence on where the measurements come from (wording settled
with the record; until then the page prints nothing about it).

## 4. Controls (three, all over recorded rows)

| control | moves | rows | where the arithmetic is |
|---|---|---|---|
| C1 energy / slope of one pair (S2) | a marker over 9 + 7 recorded engine runs | `scan.u0[]`, `scan.ut[]` | engine; page only selects |
| C2 count of activity points and balance (S4) | among 8 recorded fits; loss curves of 2 recorded paths | `mini.fits[]`, `mini.paths[]` | recorder (python); page only selects |
| C3 freedom and held-out salt (S7) | among 4 x 25 recorded predictions | `salts.heldOut[K][i][j]` | recorder (python); page only selects |

Zero physics in TypeScript.  The only page arithmetic: ratios and per cents of recorded values, stated where used.  (The
alternative for C2, solving the 2 x 2 system live in the page as "declared arithmetic of the training step itself", is allowed
by the brief; recorded rows are chosen because they need no second implementation to keep equal to the recorder.)

## 5. Worked examples (ten)

1. Four quantities from one A (2.2).  2. Counting the boxes of NaCl in water (E).  3. Ten kelvin in one energy (E).
4. The slope that 25 C cannot see (E + row 3 of 2.2).  5. One step for two numbers and two families (step table).
6. Six thousand activities against two heats (fit table).  7. A missing salt from its neighbors, three squares (2.3).
8. The square that fails, and why (Cs acetate).  9. Seen and unseen error against the count of numbers (2.4).
10. What the alcohol does to the electric term (2.5).

## 6. Problems (six, sketched solutions)

P1. In the miniature, u0 = 300 K and ut = 0.5.  A colleague proposes ut = 0.6 because "the activities at 300 K fit as well".
What changes?  -> A(300) unchanged, gamma 1.2840 unchanged; hE at x = 0.5 goes from 311.8 to 249.4 J/mol (-20 %); at 330 K
A goes from 0.9545 to 0.9636.  Activities at one temperature carry no information on the slope.
P2. Redo the first step of the hand table with a learning rate five times larger (1e-4).  -> p = 0.634, q = -0.317; loss
273.5 (activities) + 676.0 (heats) against 1240.6 + 318.1 with the small step.  The total is lower and the heat family is
twice worse: p - q = 0.951 where the heats ask 0.5.  A step is judged family by family, not by the sum alone.
P3. Solve by hand the fit "activities alone" and "heats alone" from the three demands p = 1, p + 0.1 q = 1.11, p - q = 0.5.
-> q = 1.10 and q = 0.50; heat error of the first at x = 0.5: 300 x 0.6 x 0.25 x 8.314 = 374 J/mol.
P4. Predict gamma of RbI at 1 mol/kg from KBr, RbBr and KI.  -> 0.578 x 0.646 / 0.617 = 0.605; measured 0.574; +5.4 %.
Then from LiCl, RbCl, LiI: 0.583 x 0.912 / 0.775 = 0.686; +19.5 %.  Which do you trust, and what told you BEFORE seeing the
answer?  (The distance of the neighbors; the spread between two routes, 0.605 against 0.686, is itself a warning.)
P5. The four hydroxides (Li 0.522, Na 0.674, K 0.733, Cs 0.782) were in no fit of section 7.  Is hydroxide like chloride or
like acetate?  Use the square LiCl, CsCl, LiOH to predict CsOH.  -> 0.546 x 0.522 / 0.775 = 0.368 against 0.782 (-53 %).
A whole ion unseen: the table knew nothing of it.  What would a vector for OH have needed?  (At least two hydroxides.)
P6. A fit reports 0.4 % on its own data with 21 numbers for 24 salts.  List three questions to ask before using it for a
25th salt.  -> what was held out and when it was chosen; the unseen error and its worst case; whether the 25th has near
neighbors in both its row and its column.

## 7. Quiz (seven; right answer first here, shuffled in the page; each with why the wrong ones tempt)

Q1 (S2, engine).  The slope of the Na-Cl energy with temperature is changed.  What moves at 25 C?  -> the heat of dilution
only (54 -> 1022 J/mol for 1 K/K), gamma and phi not at all.  Tempting: "everything" (true for the energy itself).
Q2 (S1).  Why can the Na-Cl energy not be tuned to the solubility of halite alone?  -> the same number enters gamma, the
vapor pressure and the heat (6.136 -> 6.003 mol/kg comes with gamma 1.87 -> 2.40 %).  Tempting: "because solubility is not
in the model".
Q3 (S3).  In the hand step, which rows send their error to q?  -> the heats fully, the warm activities by a tenth, the cold
activities not at all.
Q4 (S4).  Six thousand activity points and two heats in a plain sum: what happens to the heats?  -> 257 J/mol off while the
activity error improves; the cure is a scale per family and a division by its count.  Tempting: "more data always help".
Q5 (S5).  Cs acetate predicted from LiCl, CsCl, Li acetate is 40 % low.  Why?  -> one number per ion cannot reverse the
order of the cations between chloride and acetate.  Tempting: "the measurements are bad".
Q6 (S7).  A fit leaves out every fourth point of a table and finds the same error on them.  What was shown?  -> that the
curve passes smoothly between its own points; nothing about another salt, another laboratory or another temperature.
Q7 (S7).  Seen error 0.40 %, 21 numbers, 24 salts.  Unseen?  -> for 4 of the 25 salts there is no stable value at all, and
the median of the others is worse than with 16 numbers (4.3 against 3.4 %).  Tempting: "about 0.4 %".
Spare (S9): which fluid should NOT get its properties from the general table?  -> water and steam in a power cycle.

## 8. Limits (printed on the page)

- Two miniatures.  The first has two numbers and synthetic data; the second fits measured values of 25 salts at one
  concentration and one temperature.  Neither is the model of the chapter's title; they show the method, not its accuracy.
- The engine moved one number at a time and kept the others; a fit moves all, and their errors compensate each other.
- The deviations of section 2 are against the measured files the case ships; whether those files were used to make the set
  is not established here (the run says so itself).
- Whole sources held out: argued, not shown.
- The balance between families is a choice; another choice gives another table.
- The matrix of section 8 is read from the equations, not from a fit.
- The network of step three is described and not run.
- No score of the real fit is on the page until its record arrives.

## 9. What can be published before the real numbers arrive

Sections 1 to 9 are whole without them: every number is from the engine today, from the tree's measured files or from
declared arithmetic.  Three sentences name what is coming without a number (end of S6, S7, S8).  S10 is not rendered and is
not in the table of contents until its rows exist; a test fails if a slot key is rendered empty or if a slot holds a
number without a `source` pointing to the arrived record.

## 10. Recorder and files

`bin/curate/c1081_fitting_rows.py` (model: `bin/curate/c1075_network_rows.py:110` `run(case, ops)`): writes scratch copies
under a temporary folder, runs `choupoProps`, writes `gui/src/ui/methods/modelFittingTable.json`; `--check` re-runs.
- scan: 9 + 7 runs of the variation of `euniquac01_nacl_thomsen1996`; 3 runs of the variation of
  `euniquac05_halite_gypsum_leal2025`; counts of r, q, u0, ut of Na, Cl, water read from the set files.
- one run each: `electrolyteFit01_nacl`; `enrtl_mixed_nacl_ethanol_esteso`; the refusal of a set with a second solvent
  (builder finds the smallest case; if none can be written from a shipped one, the sentence cites `two-electrolyte-rulers`).
- miniature A: fits, paths, step table (exact fractions, as in `c1081_design_numbers.py`).
- miniature B: reads the 25 (+4) values at 1 mol/kg from `data/curation/electrolytes/*/constant/experiments/*.dat` with
  their table and page; squares; held-out table for K = 0..3 with the stability flag.
- 2.5: A_phi and gamma read from the shipped case's dictionary; Debye-Hueckel arithmetic in the recorder.
About 25 engine runs, under 5 s in all (measured: 16 runs in 1.2 s).

## 11. Slices (each one general, short; Sonnet builds; owned files; closing evidence)

| slice | owns | closes on |
|---|---|---|
| A recorder | `bin/curate/c1081_fitting_rows.py`, `gui/src/ui/methods/modelFittingTable.json`, the line in `bin/curate/generated_artefacts.py` | `--check` green; the table reproduces every number of section 2 of this file to the digits shown, or the difference is reported |
| B text | `modelFittingLesson.ts`, `modelFittingFacts.ts`, `gui/tests/modelFitting.test.ts`, entries in `lessonReferences.json` (all already present: reuse) | chapter tests; lesson gates (`check_lesson_references`, the words-to-table test); no number typed in the text |
| C figures and controls | `ModelFittingFigures.tsx`, `ModelFittingTool.tsx`, line in `gui/src/ui/MethodsWorkspace.tsx` | page at 1280 px and 390 px read as pictures by the architect, light and dark; the three controls move |
| D place and documents (rule 3) | `registry.ts` (id, teaches, theory, fedBy), `curriculumTree.ts`, links BOTH ways (leadsTo added in `networksInThermodynamicsLesson.ts` s6 or s9, `electrolytePropertyLedgerLesson.ts` s8, `twoElectrolyteRulersLesson.ts` s6, `crystallizationLesson.ts` s2, `leastSquaresLesson.ts` weighting), `docs/theoryGuide.tex` (`sec:fitting-one-table`), `docs/eduToolsGuide.tex`, `docs/tutorials-catalogue.md`, `docs/ai/edutools.md`, `docs/ai/edutools-concepts.md`, generated files, PDFs, BRAIN row | the Theory link of the tool opens the section; `generated_artefacts --check`; preflight by reach (text + `--gui`) |
| E slots (later, when the set and its case land) | S10 and the three slot sentences; table keys `real.*` | every slot number carries the record's path; the data sentence is the settled one |

Validation by reach: no `src/`, no case, no golden moves: GUI suite and the gates that read the lesson files.

Theory Guide section content: the objective with a scale and a balance,
`L = sum_f (1/N_f) sum_{k in f} ((y_model,k - y_k)/s_f)^2`; the chain rule to a parameter; the pair built from vectors,
`ln gamma(MX) = mu + a_M + b_X + sum_k c_Mk d_Xk`, and the held-out statistic exactly as the recorder computes it; the
Debye-Hueckel term used in 2.5; validity (miniatures; what the engine can fit today, with `ElectrolyteFit.H:56,70`,
`sec:fit-composite`, `ExtendedUNIQUAC.cpp:260`, `PinCheck.cpp:801`); sources.

## 12. Slots (nothing in them today)

| slot | place | what arrives | until then |
|---|---|---|---|
| S10-data | S10 | the one sentence on where the measurements of the real fit come from | nothing printed; the page names no collection, no handbook, no data bank and no count |
| S6-a | S6 | which of the three steps were kept, with held-out score per step | "each step is kept only if it earns its place on unseen data; the result for the engine's set is not yet on this page" |
| S7-a | S7 | learning curves of the real fit, seen and unseen, per family | the miniature's curve against the count of numbers |
| S7-b | S7 | scores with whole sources, salts and ions held out, per family, with the worst case | degrees 1 to 3 on the miniatures; sources in words |
| S8-a | S8 | antisolvent example with its case | hand table 2.5 and the engine's eNRTL row |

Never printed, slot or not: a share of measured systems inside a tolerance.

## 13. References (none opened by me today; all are already in `gui/src/ui/methods/lessonReferences.json`)

Reused from the file, read by me only as transcribed in the tree's records and cases: Thomsen, Rasmussen and Gani (1996) (the
set, tables as in `data/standards/parameters/ExtendedUNIQUAC/Thomsen1996`); Leal et al. (2025) (set `Leal2025`); Hamer and Wu
(1972) (25 + 4 values, per-salt files); Parker (1965), Archer (1992), Thomsen (2009) (the comparison files of the case);
Esteso et al. (1989) (case dictionary); Wagner and Pruss (2002) (reference equation of water).  NOT read and NOT to be cited
unless a builder opens them: any paper on backpropagation, on completing a table of pair values from species vectors, or on
the matching of ion sizes behind the reversal of 2.3 (the page describes the reversal from the numbers and names no theory).

## 14. Doubts

1. The held-out statistic at K = 2 and 3.  "No stable value" is true and instructive, but a reviewer may prefer a fit with a
   small declared penalty that always returns a number.  I recommend keeping the unstable cells as such (the page shows a
   band) and reporting medians; the builder must fix the two pass counts (3 000 and 30 000) and the 0.5 % rule in the recorder.
2. Miniature B fits gamma itself, not an energy inside a model.  It is the cleanest thing the tree holds, but a reader may
   take "vector per ion" too literally.  The text must say twice that only the FORM is carried over.
3. The synthetic liquid of miniature A was made to disagree with its model (a bend in temperature).  The conflict between
   families is therefore built in.  It is declared; the engine table 2.1 shows the same conflict on real measurements
   (valleys at 1443, 1423, 1413), which is why S2 comes before S4.
4. C1 needs a case-local variation of a closed set.  It runs today, but the engine session may consider that door a
   curation tool, not a teaching one.  If it closes, S2 loses its engine rows and the chapter loses its best figure: ask Main.
5. "Count of data": the rule forbids counts for the real fit.  The miniatures state their own sizes (8 synthetic points, 25
   salts).  If Vítor wants no count at all on the page, the salts become "a table of five by five" with no total.
6. Whole sources held out has no miniature.  A candidate exists (two independent tables of NaCl at 25 C are in the tree:
   the per-salt file and the comparison file of `euniquac01`), not examined by me.
7. The title.  Alternatives: "Fitting one function", "Training a thermodynamic model".  Mine avoids "training" in the title
   because the chapter's point is that it is least squares with other names.
8. Section 9 is thin by design (one row, one link).  If it reads as an afterthought it can become the closing paragraph of S8.

## 15. Engine findings (for Main; nothing fixed)

- No fitter for extended UNIQUAC, and no fitter that takes several salts, temperatures and a heat in one problem.
- `electrolyteFit.heldOut` knows only interleaved points; a held-out salt or source cannot be declared.
- A case-local variation of a closed set is accepted with `variationOf <file name>` in each file; the first refusal message
  suggests `variationOf set;` for every file, which is wrong for `species.dat`, `interactions.dat` and `solids.dat` (the second
  message corrects it).  Small wording defect.
- In the run with a varied set, the word "variation" appears nowhere in the log (grep count 0) and the block "ASSUMPTIONS AND
  CAVEATS" reads "none raised": a run on a modified closed set looks, in its output, like a run on the published one.
  Measured on one case (`euq_perturbed` scratch copy); worth a look by the engine session.
