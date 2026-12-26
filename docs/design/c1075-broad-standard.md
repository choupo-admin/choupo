# C1075: the ruler, the ceiling of a fitted pair, and a network placed inside the laws of thermodynamics

Status: design, 2026-12-25.  EduTools only; no engine change, no shipped case changed.  ONE chapter.
Tool id `networks-in-thermodynamics`, title "Networks inside thermodynamics", fourth child of the node `property-estimation`
("Properties and estimation", branch 9 of `gui/src/ui/methods/curriculumTree.ts`), after `property-trust`; `seeAlso` from the node that
holds `local-composition`, `excess-properties`, `unifac-theory` and `cosmo-sac-theory`.  Why there: the chapter answers "no measurement
exists: what is a prediction worth, and how is one built", which is the question of that node; its thermodynamics is one page of
`excess-properties` used backwards.  READER (binding addition of the owner): knows gE, gamma and phase equilibrium, has never seen a
neural network and has never programmed.  Every word of machine learning is avoided or explained once with a thing the reader knows.
REASON TO EXIST, one sentence: `fitted-model-limits` says where a pair fitted to measurements stops being valid and `property-trust`
tests measured data, but neither says what to do when there is NO measurement, how a prediction can be built so that it cannot break
the Gibbs-Duhem relation, nor judges a prediction in the units of a design (kelvin and mass per cent of each layer).

## The engineering question (the hook)

A decanter must split ethyl acetate from water at 25 degC and the still above it boils the two layers at 1 atm.  The catalogue has no
pair for these two liquids.  The engine refuses to run [true when designed; since the predicted tier (2026-12-26, below) it runs on
the catalogue's predicted pair by default and stops only when the case forbids predictions].  Three ways out exist: pretend the liquids are ideal, take a prediction, or go
to the laboratory.  How wrong is each, counted in what the design needs: the boiling temperature and the mass per cent of each layer?

## Bad news first (what in the brief is wrong or cannot be done)

1. **The predicted pair MISSES the ruler on the water layer, by far, at every temperature.**  Ester in the water layer, mass %:
   10.71 predicted against 7.4 +/- 0.3 recommended at 298 K (+45 %); +27 % at 273 K to +74 % at 333 K; mean +50 % over nine
   temperatures.  The ruler allows 15 % mean and 30 % maximum.  The other three numbers pass: water in the ester layer mean 10 %,
   max 23 %; boiling pressure of the two layers -0.37 %; boiling temperature +0.1 to +0.3 K.  This is the chapter's finding.
2. **On this pair the engine's own group-contribution models do better on the water layer** (298.15 K): modified UNIFAC +4.1 % and
   +12.8 % (inside the ruler on both layers); original UNIFAC -15.5 % and +23.7 %.  The chapter cannot say "the network wins" here.
3. **I cannot separate the network from its conversion.**  The six numbers are "predicted by HANNA and converted to UNIQUAC".  HANNA
   was not run here (no network in the tree, code host not reachable from this session), so the +45 % may be the network's, or the
   refit to UNIQUAC putting the answer back under the ceiling of section 3 (the general paper itself names UNIQUAC's weakness at
   infinite dilution, arXiv v2 p. 6).  The page must say "this pair, in this form", never "HANNA is 45 % off".
4. **The ruler has no source I could find.**  Neither paper uses it: they score the mean absolute error of ln gamma, or of a mole
   fraction.  The chapter states it as the project's declared tolerance, shows what it costs, and CONVERTS it to the papers' unit:
   2 K is 7 % in pressure is 0.07 in ln gamma; 15 % in a small solubility is 0.14 in ln gamma at infinite dilution.
5. **"Hoffmann" is not an author of the first paper.**  Chemical Science 2024: Specht, Nagda, Fellenz, Mandt, Hasse, Jirasek.  Nature
   Communications 2026: Hoffmann, Specht, Goettl, Burger, Mandt, Hasse, Jirasek.  GRAPPA appeared in Chem. Eng. J. Advances 22 (2025).
6. **"The networks do not cover salts and ions, polymers, very heavy compounds" is only partly what the papers say.**  General HANNA
   (p. 12): strong electrolytes NO; polymers NO (also a technical limit of 512 tokens); weak electrolytes and ionic liquids were IN
   the training set, without explicit ions; "small and large molecular components" are claimed, so "very heavy" is NOT a stated
   limit of HANNA.  It is GRAPPA's (p. 22): accuracy falls below 1 kPa, "e.g., for very large molecules"; and GRAPPA admits only
   C, N, O, Cl, S, F, Br, I, P, at least one carbon, no formal charge (so no salt, no ion), 250 to 600 K, 1 Pa to 1e7 Pa (p. 7).
7. **The ladder as written is not all true today.**  The run labels an inline pair only "[unreviewed] ... typed in the case, NOT
   reviewed"; a `provenance { origin predictive; method ...; }` block typed in the inline pair is accepted in silence and printed
   nowhere (run ef).  No typical error is printed for any prediction.  A prediction is never taken by the engine itself: the case
   must declare it.  Of the pair records of NRTL, UNIQUAC and Wilson, 1963 say `fitted`, 3 `literature`, 1 `assumed`, 0 `predictive`.
8. **No citable vapor composition of the heteroazeotrope was read.**  Its temperature is: 70.40 degC and 70.25 degC at 760 mm Hg
   in two studies (SDS 48, pp. 108 and 117).  The run's vapor (91.6 mass % ester) is shown as the model's, beside no measurement.
9. **The papers name a commercial data collection on almost every page.**  The page says "a large collection of published
   measurements" and never prints its name; the references carry only the papers' own titles.

## What already has a home (link, never repeat)

| subject | chapter | what this chapter takes from it |
|---|---|---|
| gamma as the two ends of a tangent to gE; hE as a slope in 1/T | `excess-properties` | the differentiation, used here from gE to gamma |
| Wilson, NRTL, UNIQUAC as the engine evaluates them; what `idealBinaryPair` is | `local-composition` | the form of the pair |
| groups, r and q, one number per pair of groups | `unifac-theory` | the molecule cut into groups, beside the graph of section 7 |
| sigma profiles | `cosmo-sac-theory` | named as the third way to a prediction |
| Gibbs-Duhem test of MEASURED data, the area test | `property-trust`, `fitted-model-limits` | the area test, applied here to a MODEL |
| window of a fitted pair, gamma at infinite dilution weakly fixed by bubble points, tie lines of ethanol-water-benzene | `fitted-model-limits` | cited for the ternary; section 3 is a binary and a count of numbers |
| measured, correlated, estimated; Joback | `property-origins` | the words of the ladder |
| Levenberg-Marquardt, covariance, held-out verdict | `least-squares`, `database-to-parameters`, `sentence-to-decision` | "fit" and "held out" |
| why a correlation is simple | `correlation-simplicity` | one link in section 4 |
| water and steam, LiBr-water by dedicated formulations | `steam-cycle-equipment`, `absorption-chiller` | the other tier of the ruler |
`how-do-we-know-k` (the brief's `know-k`) is about rate constants: not linked.  No chapter mentions a neural network (grep of
`curriculumTree.ts` and `registry.ts` for neural, machine learn, backprop, gradient descent: nothing).

## Measured tables (every run in a copy under the scratchpad, `choupoProps .`, one process at a time, each under 1 s)

Scratch folder `/tmp/claude-0/s/399902235431/scratchpad/c1075.RQMc`.  Case `ea`: `tutorials/props/compare/aniline01_water_lle` with
`components ( ethylAcetate water )`, UNIQUAC, `formulation gammaGamma`, two liquid phases, ideal-gas vapor, the pair inline
(i ethylAcetate, j water: a_ij 643.53, b_ij -0.358229, c_ij -0.000837885, a_ji -478.097, b_ji 2.56216, c_ji -0.00279691).

**T1. The brief's four statements, reproduced.**
| what | brief | my run |
|---|---|---|
| `propertyScanBinary` 298.15 K, feed water 0.5: mole fraction of ester in the two liquids | 0.866, 0.0239 | 0.86640, 0.023940 (run ea) |
| `propertyPoint P_bubble` at 343.55 K on each layer (0.810462, 0.022637 from the scan at 343.55 K) | 100.95 kPa on both | 100 952 Pa and 100 952 Pa; y ester 0.6913 on both (run eb) |
| pair removed | refuses | exit 1, "1 binary pair(s) have no parameters and would therefore run as IDEAL ... refused" (run ec) |
| `approximations { idealBinaryPair { pairs ( ethylAcetate-water ); reason "..."; } }` | one liquid, 73.3 kPa | one liquid; 73 294 Pa at the ester layer's composition, 36 034 Pa at the water layer's (run ed) |
Second route for 100 952 Pa, by hand from the same run: x gamma Psat = 0.8105 x 1.063 x 81 021 + 0.1895 x 5.180 x 31 746 = 69 803 +
31 162 = 100 965 Pa.  `T_bubble` at 101.325 kPa on the ester layer: 343.7 K (4 digits printed).  gamma at infinite dilution, 298.15 K:
ester in water 55.91, water in ester 13.07.  Sensitivity (run ee, same liquid): P_bubble 93 942 Pa at 341.55 K, 108 375 Pa at
345.55 K: 2 K is +7.4 % or -6.9 % in pressure, d ln P/dT = 0.0357 per K (hand check: 35 000/(8.314 x 343.55^2) = 0.0357).

**T2. The predicted pair against recommended mutual solubilities** (measured: IUPAC Solubility Data Series vol. 48, critical
evaluation by G. T. Hefter, Table 2 pp. 63-64 and Table 3 pp. 66-67, "best" values, mass %; M 88.105 and 18.015 g/mol).
| T, K | ester in water: run | measured | error | water in ester: run | measured | error |
|---|---|---|---|---|---|---|
| 273 | 12.48 | 9.8 +/- 0.3 | +27 % | 2.49 | 2.27 +/- 0.08 | +10 % |
| 283 | 11.58 | 8.7 +/- 0.3 | +33 % | 2.70 | 2.57 +/- 0.05 | +5 % |
| 293 | 10.95 | 8.0 +/- 0.4 | +37 % | 2.93 | 2.98 +/- 0.09 | -2 % |
| 298 | 10.71 | 7.4 +/- 0.3 | +45 % | 3.06 | 3.16 +/- 0.08 | -3 % |
| 303 | 10.52 | 7.1 +/- 0.3 | +48 % | 3.19 | 3.46 +/- 0.11 | -8 % |
| 313 | 10.25 | 6.5 +/- 0.4 | +58 % | 3.48 | 3.90 +/- 0.11 | -11 % |
| 323 | 10.11 | 6.2 +/- 0.4 | +63 % | 3.80 | 4.36 +/- 0.18 | -13 % |
| 333 | 10.09 | 5.8 +/- 0.4 | +74 % | 4.16 | 5.07 +/- 0.09 | -18 % |
| 343 | 10.17 | 6.0 +/- 0.4 | +70 % | 4.55 | 5.9 +/- 0.2 | -23 % |
Mean / max of the absolute error: water layer 50 % / 74 % (ruler 15 / 30: MISSED); ester layer 10 % / 23 % (MET).  The laboratories'
own scatter is 4 to 7 %.  In MOLE fraction the water-layer error at 298 K is 0.0239 - 0.0161 = 0.008.  The 303 and 313 K labels of
Table 2 were lost by the text extraction and read by row order: the builder reads pp. 63-64 as an image before typing them.
Same quantity at 298.15 K with the engine's own predictive models (runs u_UNIFAC, u_UNIFACDortmund; `activityModel { model ...; }`):
| model | ester in water, mass % | error | water in ester, mass % | error |
|---|---|---|---|---|
| pair of the brief (UNIQUAC form) | 10.71 | +45 % | 3.06 | -3 % |
| `UNIFAC` | 6.25 | -16 % | 3.91 | +24 % |
| `UNIFACDortmund` | 7.70 | +4 % | 3.56 | +13 % |
| ideal (authorized) | one liquid | no second layer | | |
Heteroazeotrope: run 100.95 kPa at 343.55 K (-0.37 %); measured boiling of the two layers at 760 mm Hg 70.40 degC (343.55 K) and
70.25 degC (343.40 K) (SDS 48, pp. 108, 117): +0.1 to +0.3 K.  Ideal: 73.3 kPa, -28 %, which is 9 K by the slope of T1.

**T3. The ceiling: 1-butanol + water, NRTL, on the measurements shipped in `tutorials/props/curation/curate14_nrtl_butanol_water`.**
Case copied; `fitParameters` with b_ij and b_ji only (a_ij = a_ji = 0, alpha 0.30 fixed): TWO numbers; then `propertyScanBinary`
(feed water 0.8) at the 16 temperatures of the 38 complete tie lines found in the 23 `-lle-` files (288 to 366 K; a row at x.20 K is
scored at x.15 K), scored in mass fraction by a script.  Bubble sets: the homogeneous series of doi 10.1021/je700411p (15 points,
366 to 390 K, 101.3 kPa) and the heteroazeotrope points of j.jct.2014.07.021 and j.jct.2016.04.013 (2 each).
| pair (numbers) | fitted to | b_ij, b_ji (K) | bubble T, fit set mean / max | bubble T, held out mean / max | butanol in water layer, mean / max | water in butanol layer, mean / max |
|---|---|---|---|---|---|---|
| A (2) | the boiling series only | 22.44, 1521.35 | 0.14 / 0.25 K | 1.59 / 1.74 K (4 heteroazeotrope points) | 62 % / 81 % (all too low) | 29 % / 47 % |
| B (2) | 14 tie lines + 2 heteroazeotrope points | -75.62, 1360.06 | 1.27 / 2.11 K | 2.21 / 2.89 K (the series) | 32 % / 66 % | 7 % / 24 % |
| C (2) | all of the above | -0.37, 1308.88 | 0.91 / 2.38 K | 1.00 / 1.71 K | 32 % / 63 % | 22 % / 38 % |
| catalogue record (5: a, b each way and alpha) | as B | see record | 0.35 / 0.49 K | series 1.92 / 2.94 K; heteroazeotrope 0.48 / 0.62 K (`expected`) | 6.0 % / 16 % | 4.0 % / 24 % |
Read: pair A is the sentence of the order, measured.  It holds the boiling temperature to 0.14 K where it was fitted and to 1.6 K
where it was not (inside the ruler, verdict `validated` by the engine against a 0.55 % band), and puts 1.80 mass % of butanol in the
water layer at 298.15 K where the 38 measured lines (23 files, all temperatures) put 6.2 to 8.5.  No pair of two numbers meets the ruler on the water layer; with B the
solubility climbs from 3.7 to 12.7 mass % between 288 and 366 K where the measurements stay flat.  Five numbers meet it.

**T4. From the papers (read as PDF text; page = arXiv page).**
| figure | value | where |
|---|---|---|
| first HANNA: data | 317 421 points of ln gamma, 35 012 binary systems, 2 677 components; pressures above 10 bar excluded | arXiv 2407.18011 p. 17 |
| first HANNA: split | 80 % of the SYSTEMS to train, 10 % to tune, 10 % (3 502) to test | pp. 9, 17-18 |
| first HANNA: size | input 384 numbers per molecule, 96 "nodes" per layer, one to two hidden layers, smooth bend SiLU; about one hour of training | pp. 17-18 |
| first HANNA: score | median error of ln gamma per system 0.05 against 0.09 for the group method; error under 0.1 for about 74 % of systems against 54 % | pp. 10, 12 |
| first HANNA: reach | all 3 502 test systems, 1 658 by the group method | p. 10 |
| first HANNA: the constraint | gE/RT = g_NN x1 (1 - x1) (1 - cosine of the two molecules' vectors); gamma by differentiation | Eq. 5-7, pp. 8-9 |
| general HANNA: data | 824 481 points, 46 543 systems, 4 114 components; binary LLE 76 041 points, hE 256 489 | arXiv 2509.06484v2 p. 4, Table 2 p. 20 |
| general HANNA: score, binary | ln gamma (VLE) mean/median 0.11/0.07 against 0.13/0.08; at infinite dilution 0.21/0.11 against 0.73/0.18; LLE mole fraction 0.05/0.04 against 0.08/0.06 | Fig. 2a p. 7, text p. 6 |
| general HANNA: finds the gap | 89 % of LLE systems against 74 %; 83 % on all | p. 6 |
| general HANNA: scope | 95 % of data 273 to 428 K; no pressure effect; strong electrolytes and polymers excluded; fewer than 1 % of binary LLE systems get a second, unobserved two-liquid region, mostly with methanol, ethanol or water | pp. 12-13 |
| GRAPPA: data and output | 227 062 points, 24 753 components; 24 numbers per atom, 9 per bond; returns Antoine A, B, C | arXiv 2501.08729 pp. 8, 9, 12 |
| GRAPPA: score | test error of the pressure per component 16.42 % (components with two or more points); normal boiling point mean 4.76 K against 7.88 K for a group method | Table p. 15, p. 20 |
Read against the ruler by page arithmetic: a median 0.04 in mole fraction is a 250 % error on a layer that holds 0.016; 0.11 in
ln gamma at infinite dilution is 12 % in a small solubility; 4.76 K is more than twice the ruler.  The licences are MIT: stated for
the first HANNA (p. 19) and read in the LICENSE files of the two other repositories.

## Section by section

**1. A decanter without a pair.**  Idea: three ways out, three sizes of error.  Example 1 (T1): refusal, ideal, predicted.  FIGURE 1,
"the first picture": mass % against temperature, 273 to 343 K, log scale 1 to 20, two panels (water layer, ester layer); the nine
recommended points with their own bars, the prediction as a line, a band of +/- 15 % and a wider one of +/- 30 % around the points.
Read: the lower panel's line stays in the band; the upper one never enters it and goes the wrong way with temperature (measured
falls from 9.8 to 5.8, predicted from 12.5 to 10.1).  A side card: boiling of the two layers, 100.95 against 101.325 kPa.  Not shown: the vapor.

**2. The ruler: 2 K and 15 % of each mass fraction, the maximum twice that.**  Idea: a tolerance is a price.  Example 2, by hand: a
reboiler with 10 K between steam and liquid; 2 K less is 10/8 = 1.25, a quarter more area; the same 2 K is 7 % of the pressure of a
vacuum column (T1).  Example 3, by hand from T2: 1000 kg/h of water layer carries 74 kg/h of ester; 15 % is 11 kg/h of product or of
stripper load; the pair says 107 kg/h, a stripper 45 % too large.  Why EACH mass fraction and why relative: the small one is the
loss and the specification.  Why the maximum counts: a design is one point, not an average.  Conversion card to ln gamma (bad news 4).
One paragraph, no figure: water and steam, ammonia with water, LiBr with water are bought by the tonne and metered to 0.1 K, so they
get formulations of their own with dozens of numbers (links `steam-cycle-equipment`, `absorption-chiller`); in the engine today:
IAPWS-95 for water and a LiBr-water formulation; none for ammonia with water.

**3. The ceiling of two numbers.**  Idea: two numbers can be spent on the boiling curve or on the layers, not on both.  Example 4
(T3, pair A): 0.14 K on the boiling curve, 1.80 against about 7.3 mass % in the water layer at 298 K.  FIGURE 2: left panel T against
mole fraction of butanol, 15 measured boiling points and the curve of the selected pair; right panel mass % of butanol in the water
layer against T, 38 measured points with the ruler band and the pair's line.  CONTROL 1: pair A, B, C or the five-number record.
Read: with A the left panel is perfect and the right line lies at a quarter of the points; with B the right line crosses the points
and climbs away; with five numbers both hold.  Why, in one image: the boiling curve of a butanol-rich liquid feels gamma of water in
butanol; the water layer is 1/gamma of butanol at infinite dilution in water, a place the boiling points never visit
(`fitted-model-limits` for the general statement).  What it does not show: that five numbers are right elsewhere.

**4. From a straight line to a bent line.**  Idea: a neural network is a correlation with adjustable numbers whose shape is not chosen
in advance; it is built by adding bent pieces.  Step a: y = b + w x through points, least squares (`least-squares`).  Step b: a
"hinge" max(0, x - c) is zero up to c and a ramp after it.  Example 5, by hand: f(x) = 0.5 + 1.0 max(0, x - 0.2) - 1.5 max(0, x - 0.6)
gives 0.5, 0.5, 0.7, 0.9, 0.8, 0.7 at x = 0, 0.2, ..., 1.  Five adjustable numbers; this IS a neural network with two "neurons" (one
neuron = one hinge), and the numbers are its "weights".  A "layer" = a row of hinges fed by the same inputs; "deep" = the outputs of
one row fed to the next.  FIGURE 3: the two hinges, their sum, and the same with 2, 4 and 8 hinges approaching a curve.  Read: more
hinges, any curve; nothing in it knows any chemistry.  The published networks use a smooth bend instead of a sharp one, so that
slopes exist everywhere, and 96 of them per row (T4).

**5. The network returns gE, and thermodynamics does the rest.**  Idea: let the flexible function N be ONE function, placed as
gE/RT = x1 x2 N(x1), and get both gammas by the tangent rule of `excess-properties`: ln gamma1 = g + x2 dg/dx1, ln gamma2 = g - x1 dg/dx1.
For ANY N: ln gamma1 = x2^2 (N + x1 N'), ln gamma2 = x1^2 (N - x2 N'), and x1 dln gamma1/dx1 + x2 dln gamma2/dx1 = 0 identically
(derivation of six lines in the Theory Guide section).  The factor x1 x2 makes gamma = 1 for a pure liquid.  Example 6, pocket
calculator, N = a + b x1 with a = 1.2, b = 0.8, x1 = 0.3: ln gamma1 = 0.49 x 1.68 = 0.8232; ln gamma2 = 0.09 x 0.88 = 0.0792; slopes
-1.568 and +0.672; 0.3 x (-1.568) + 0.7 x 0.672 = -0.4704 + 0.4704 = 0.  THE OTHER WAY: two separate functions fitted straight to
ln gamma1 = x2^2 (p + q x1) and ln gamma2 = x1^2 (r + s x1), FOUR free numbers; the law leaves two (r = p - q/2, s = q); with noise a
fit sets the other two wrong.  Area test of `property-trust`, here in closed form: integral of ln(gamma1/gamma2) = p/3 + q/12 - r/3 - s/4.
FIGURE 4 with CONTROL 2 (page arithmetic, declared): one slider.  Left, "inside the laws": the slider moves b; both curves move; the
two shaded areas stay equal; readout 0.000.  Right, "guessing gamma directly": the same slider moves s alone; only ln gamma2 moves;
readout departs (s = 1.0 gives +0.150, s = 2.2 gives -0.150 with p 1.2, q 1.6, r 0.4).  A third trace on the right: ln gamma1 computed
BACK from the model's own gE = x1 ln gamma1 + x2 ln gamma2; it no longer lies on ln gamma1.  Plain words: the direct model has two
answers for one liquid, so a flash that equates activities and a flash that minimizes the Gibbs energy return different layers; the
gE model cannot do that.  WHAT CAN STILL GO WRONG: every value of a and b passes the test; consistent is not true (section 8).

**6. One step of training, by hand.**  Idea: "training" = least squares done by small steps; "loss" = the squared error;
"backpropagation" = the chain rule, used to know which way to move each number.  Example 7: one number, g = a x1 x2; one synthetic
datum, ln gamma1 = 0.60 at x1 = 0.3.  Start a = 1.0: model 0.49, error -0.11, loss 0.0121.  Chain: d loss/da = 2 x error x
d ln gamma1/da, and d ln gamma1/da = x1 x2 + x2 (1 - 2 x1) = 0.21 + 0.28 = 0.49 (the differentiation of section 5 is one link of the
chain: this is "through the physics").  So d loss/da = -0.1078; step: a = 1.0 - 2 x (-0.1078) = 1.2156; model 0.5956, error -0.0044,
loss 0.000019.  FIGURE 5: the loss against a as a bowl, the two points, the slope arrow.  Then in words: when the measurement is a
pressure, a heat of mixing or the composition of a layer, the chain has one more link; the general paper trains on all four (T4).
"Test set" = systems kept aside and never used to move a number (`database-to-parameters`); "overfitting" = hinges spent on the
noise of the points, seen as a small error on the fitted systems and a large one on those kept aside.

**7. Where does it get the molecule from.**  Idea: a structure must become numbers before any function can read it.  Three ways, on
ethyl acetate.  (a) `unifac-theory`: cut into groups 1 CH3 + 1 CH2 + 1 CH3COO (the engine's record); the table must hold the group
pair.  (b) A graph: atoms are points, bonds are lines, each atom starts with a short list (GRAPPA: 24 numbers; T4).  Example 8, by
hand with ONE number per atom, its count of hydrogens: C(3)-C(2)-O(0)-C(0)(=O(0))-C(3).  One round, "each atom adds the mean of its
neighbors": 5, 3.5, 1, 1, 0, 3.  The two CH3 now differ (5 and 3): each knows what sits beside it; after a second round, two bonds
away.  Sum over atoms = 13.5: one list for the molecule whatever its size ("pooling"); GRAPPA turns that list into Antoine's A, B
and C.  (c) A string: CCOC(C)=O read by a function trained beforehand on 77 million such strings, which returns 384 numbers
("embedding" = a list of numbers standing for the molecule); this is HANNA's entry.  FIGURE 6: the molecule three times, as groups,
as a graph with the numbers before and after one round, as a string and a bar of numbers.  Read: (a) fails when a group is
missing from the table; (b) and (c) accept any structure and are only as good as the molecules they were trained on.

**8. The published methods, and the first picture judged.**  Idea: HANNA and GRAPPA are sections 4 to 7 with many more numbers and
very many measurements.  Table of T4 with pages, the authors named.  HANNA's own form beside the miniature: the same x1 (1 - x1), and
one more factor that makes gE zero when the two molecules are the same.  Example 9: the ruler in the papers' units, and FIGURE 7:
the four errors of the first picture as bars against the ruler (boiling T +0.1 to +0.3 K of 2; ester layer 10 % / 23 % of 15 / 30;
water layer 50 % / 74 %), beside the three rows of the 298 K table.  Read: consistent, three out of four inside, and the fourth far
out; absolute error 0.008 in mole fraction, small by the paper's median 0.04, large by the ruler.  The page says in words what is
not known (bad news 3).

**9. The ladder, as the engine stands today.**  Idea: measured first, then a named prediction, then a refusal.  Shown on the first
picture's four runs: (1) a record fitted to measurements is found by name, silently; (2) no record: exit 1 and four ways out, in the
engine's words; (3) a predictive MODEL declared by the case (`UNIFAC`, `UNIFACDortmund`, COSMO-SAC) or a pair typed in the case, which
the run announces as not reviewed; (4) `idealBinaryPair`, run and recorded as a divergence.  True today and said so: the engine never
picks a prediction by itself; it prints the method but no typical error; the catalogue holds no predicted pair.  Scope table of T4
(bad news 6) closes the section.  Links `property-origins`, `local-composition`.

LIMITS (stated on the page): one predicted pair, in a converted form, is a single case and not a score of the method; the network
itself was not run; the miniature has two numbers and proves the mechanism, not the accuracy; no share of systems inside the ruler
is given because none was measured here; the butanol tie lines were transcribed from an archive and not read back against the
articles (the case says so); vapor ideal, no pressure effect on the liquid, in every run.

## Problems (worked solutions on the page) and quiz

P1. By the slope of T1, what error in gamma moves a boiling point by 2 K at 343.55 K, and what error in ln gamma at infinite
dilution moves a 7.4 % solubility by 15 %?  (7 %; 0.14.)
P2. N = a + b x1 with a = 2.0, b = -0.5, x1 = 0.6: both ln gamma and the Gibbs-Duhem sum.  (ln gamma1 = 0.16 x 1.4 = 0.224;
ln gamma2 = 0.36 x 1.9 = 0.684; slopes -0.8 x 1.4 - 0.16 = -1.28 and 1.2 x 1.9 - 0.36 = 1.92; 0.6 x (-1.28) + 0.4 x 1.92 = 0.)
P3. Second step of Example 7 from a = 1.2156 with the same step size.  (gradient 2 x (-0.004356) x 0.49 = -0.00427; a = 1.2241;
model 0.5998.)  Then: what happens with a step size of 5?  (a jumps to 1.539, error +0.154: larger than before; too long a step.)
P4. From T3, which pair for (i) a decanter at 298 K, (ii) the reboiler of a butanol column, and what does each cost on the other
duty?  (five-number record or B; A; numbers of the table.)
Quiz of seven, each wrong answer a real temptation: (1) a pair that reproduces the boiling curve is good for the decanter [no: T3];
(2) Gibbs-Duhem consistent means accurate [no: any a, b]; (3) backpropagation is a new law of learning [the chain rule]; (4) more
hinges are always better [fits the noise; kept-aside systems tell]; (5) a network needs no thermodynamics because it has data
[direct form: two answers for one liquid]; (6) 0.04 in mole fraction is a small error [250 % on a layer of 0.016]; (7) the engine
uses a prediction when no pair exists [it refuses; the case must declare one].

## Recorder plan

`bin/curate/c1075_network_rows.py`, 13 runs of `choupoProps`, each under 1 s, serial; `--check` re-runs three.  It writes two
temporary cases: `ea` from `tutorials/props/compare/aniline01_water_lle` (components, inline pair, the operations of T1 and T2: 11
scans, the P_bubble pairs, the variants without pair, ideal, `UNIFAC`, `UNIFACDortmund` at the nine temperatures) and `bw` from
`tutorials/props/curation/curate14_nrtl_butanol_water` (three `fitParameters` runs of two numbers, then four scan runs with the
fitted numbers copied from each printout, `feed { water 0.8; }`).  The measured rows of ethyl acetate + water are literature rows of
the table with page numbers.  The miniature, the training step and the graph round are page arithmetic in `...Facts.ts`, held by
the test to the values above.  ONE LINE for the day the table of predicted pairs lands: the inline pair of case `ea` becomes
`ethylAcetate-water { }` found by name, the sentence "typed in the case, not reviewed" becomes the record's own label, and the
recorder asserts the six numbers; no figure changes unless the record's numbers do.

## Theory Guide section to write

`\label{sec:networks-inside-thermodynamics}` in the chapter of activity models, after `sec:excess-properties-from-gamma`
(theoryGuide.tex:7715).  Content: gE/RT = x1 x2 N; the two gammas and the proof for any N; the direct form and its area
p/3 + q/12 - r/3 - s/4; the gradient step; HANNA's Eq. 5 and GRAPPA's Antoine head as published; the ruler and its conversion.
Engine as implemented, to cite: UNIQUAC with tau = exp(-(a + b T + c T^2)/T) `src/thermo/activityCoefficient/UNIQUAC.cpp:96, 271`;
the inline-pair announcement `src/thermo/ThermoPackageBuilder.cpp:100-112`; the refusal of an uncovered pair
`src/thermo/ApproximationAuthorisation.cpp:70`; the origin word `predictive` `src/core/Origin.H:63`; the scan
`src/propertyOps/PropertyScanBinary.cpp`.  EduTools Guide section and `docs/ai` row as usual.

## References (all verified)

- Specht, Nagda, Fellenz, Mandt, Hasse, Jirasek (2024), Chemical Science 15, 19777-19786, doi 10.1039/D4SC05115G (Crossref; arXiv 2407.18011 read).
- Hoffmann, Specht, Goettl, Burger, Mandt, Hasse, Jirasek (2026), Nature Communications 17, 3485, doi 10.1038/s41467-026-71430-y (Crossref; arXiv 2509.06484v2 read).
- Hoffmann, Hasse, Jirasek (2025), Chem. Eng. J. Advances 22, 100750, doi 10.1016/j.ceja.2025.100750 (Crossref; arXiv 2501.08729 read).
- Getzen, Hefter, Maczynski, eds. (1992), Esters with Water, Part I, IUPAC Solubility Data Series 48, Pergamon (Crossref lists the
  book, doi stem 10.1016/b978-0-08-041908-4; PDF read at srdata.nist.gov/solubility/IUPAC/SDS-48/SDS-48.pdf, pp. 60-68, 108, 117).
- Lladosa, Monton, Burguet, Munoz (2008), J. Chem. Eng. Data, doi 10.1021/je700411p: as cited by the shipped data file, not re-read.
- Fredenslund, Jones, Prausnitz (1975): already in `lessonReferences.json`, exact wording kept.

## Risks

- The owner may expect the network to win the first picture.  It does not; the design leads with it.
- Section 4 to 7 must stay by hand.  If a builder adds layer diagrams or the words tensor, epoch, optimizer, the chapter fails its reader.
- Figure 1 on a log axis at 390 px: two panels stacked, nine points each, band shaded, no label over a mark.
- T3's scores are mine (a script over the scans); the recorder must recompute them and the test must hold the counts (38 lines, 23 files).
- The predicted pair may change when the table lands; every number of T1 and T2 then moves and the finding may soften or harden.

## Engine and data findings (nothing fixed)

1. `propertyScanBinary` prints "the chosen activity model predicts MISCIBILITY ... the g_mix curve stays convex" when the feed lies
   outside a gap that exists: NRTL b -75.62 / 1360.06, alpha 0.30, 288.15 K, default feed 0.5 gives that line; `feed { water 0.8; }`
   gives two liquids at 0.0091 and 0.486 (`PropertyScanBinary.cpp:204`).  All 16 temperatures of run fB read "one liquid" at first.
2. An inline pair accepts a `provenance { origin predictive; method "..."; }` block in silence and prints none of it (run ef).
3. `tutorials/steady/flowsheets/esterification2sector` ships an ethyl acetate + water NRTL pair marked `source placeholder`
   (b 600 / 1200 K, alpha 0.40), at the case root and in the SEPARATION sector.
4. `data/standards/parameters/NRTL/nButanol-water.dat` says in its header that the homogeneous series reads 2.18 K high (max 3.2 K);
   the case's `expected` pins 1.92 K (max 2.94 K) since the refit of 2026-11-16.
5. The pair of the brief: +27 to +74 % of ester in the water layer against the IUPAC recommended values; `UNIFACDortmund` +4 % at
   298.15 K.  For the table of predicted pairs: a typical error given as a pressure would have hidden this.
6. No run prints a typical error for a predictive model or a predicted pair.

## What the build changed (2026-12-25)

Built the same day as designed; tool `networks-in-thermodynamics`, recorder `bin/curate/c1075_network_rows.py`, table
`gui/src/ui/methods/networksInThermodynamicsTable.json`.  No hand number of the design moved.  Departures, each with its reason:

1. **The boiling scores do not use `propertyPoint T_bubble`.**  In a package with two liquids that operation is inconsistent near and
   inside the gap: with pair A it returns the three-phase temperature (365.66 K) for a mole fraction of butanol of 0.005, which is one
   liquid that boils near 369.5 K; with pair B it returns one-liquid values inside the gap (366.29 K at 0.2) where the two layers boil at
   366.71 K.  The recorder finds a boiling temperature by Newton steps on ln `P_bubble`: of one liquid for the series, of both layers of a
   scan for the two-layer temperature, and it refuses a result whose two layers differ by more than 1e-4 in pressure.  The series scores
   equal those of the engine's own fit (A 0.142 / 0.249 K; B 2.21 / 2.89; record 1.92 / 2.94).
2. **The boiling of the two butanol layers is judged on the pair's own three-phase temperature**, against the two measured values
   (365.72 and 365.85 K): A 365.65 K, B 366.71, C 366.07, record 366.46.  The design's "1.59 / 1.74 K held out" for pair A and
   "0.48 / 0.62 K" for the record are the fit scorer's numbers, which prices each measured layer composition as ONE liquid; they are not
   printed.  The sentence "0.14 K where fitted, 1.6 K where not" became "0.14 K on the series, and the two layers boil within 0.2 K of
   the measurements it never saw".
3. **Scans at the 24 distinct measured temperatures of the 38 tie lines**, not at 16 rounded ones; the scores did not move at the
   printed digits (62 / 81 and 29 / 47; 32 / 66 and 7 / 24; 32 / 63 and 22 / 38; 6.0 / 16 and 4.0 / 24).
4. **Molar masses are the records' own** (88.106, 74.122, 18.015 g/mol), read by the recorder, not 88.105 and 74.123.
5. **About 45 short runs, not 13**, and `--check` re-runs all of them (2 s in all).
6. **The ideal pair's boiling temperature is a run** (353.02 K, 9.5 K above the measured 343.55 K), not "9 K by the slope".
7. **The second measured boiling temperature (70.25 degC, SDS 48 p. 117) is printed without a pressure**: the page read does not
   state 760 mm Hg beside it.  The recorder holds the words "not printed on the page".
8. **Ten examples, not nine**: the four runs of section 9 and the scope of the published methods are a card of their own.
9. **The word of the page is "tolerance"**, the architect's, not "ruler"; `conceptLinkDebt.tsv` pins it as another sense of the
   convergence tolerance, as two other chapters do.
10. **Section 3 gives the reason in the count of numbers** (two numbers give the model one way of changing with temperature, and the
    measured solubility hardly moves over 80 K), not in "gamma of water in butanol against 1/gamma of butanol in water"; that image
    stays in `fitted-model-limits`, which the section points to.
11. **Every figure of a paper printed in the running text carries its page in the same sentence**, beside the table of Example 9.
12. **The shares "89 % against 74 %" of systems whose gap is found are not printed**, to stay clear of the rule on shares.
13. **Who rewrote the network's answer as six UNIQUAC numbers is not said**: the page says "was rewritten", because the brief does
    not say who did it.

## What the predicted tier changed (2026-12-26)

The branch of the predicted tier (`docs/design/predicted-tier.md`) serves a UNIQUAC pair that no record holds from
`data/standards/parameters/UNIQUAC-predicted.dat` (original UNIFAC converted to the UNIQUAC form), so the case without a pair no longer
stops by default, and the recorder's refusal arm failed.  The chapter keeps its argument and its finding (the typed pair misses the water
layer by +45 % at 298.15 K) and now shows the four faces of the case, each a recorded run:

1. **No pair, predictions forbidden** (`predictedPairs refuse;`): exit 1, the same words and four ways out (`stopped`).
2. **No pair, as written by default**: served by the table (`predicted`).  The recorder holds what the run prints about it, verbatim:
   that it is a prediction, the method and its source, and the ruler's level (`not verified`: the table has no figure in the ruler's
   units).  Its layers and boiling, beside the evaluated values: ester in the water layer 6.39 mass % at 298.15 K against 7.4 (-14 %),
   25 % on average and 45 % at worst over 273-343 K (typed pair 51 / 74 %); water in the ester layer 19 / 44 % (typed pair 10 / 23 %);
   two layers boil at 343.91 K (+0.36 and +0.51 K), boiling pressure at 343.55 K 100.01 kPa.  Better than the typed pair on the water
   layer, as both group methods of section 8 are; worse on the ester layer; inside the tolerance on neither.
3. **The pair typed in the case**: unchanged.
4. **The ideal pair authorized**: unchanged; the authorization wins over the table.

Section 9 says the three true things of today: the engine takes a prediction by itself only where no record exists, from its own table,
announced on every run, and a case can forbid it; the table's pairs come from a group-contribution method, not from the network of
section 8; the typed pair is still typed in the case.  The quiz question on the ladder now has the default as its answer.  The line of
the recorder plan above ("the inline pair becomes `ethylAcetate-water { }` found by name") does not apply: the table does not hold the
network's pair (the HANNA table is held back), so the typed pair stays in the case.  The absence claim of the gate
`check_lesson_absence_claims` moved from "and it refuses to run" to the sentence of section 9, with probes for the table, the switch and
the announcement.  Bad news 6 and quiz item (7) above describe the engine before this change.
