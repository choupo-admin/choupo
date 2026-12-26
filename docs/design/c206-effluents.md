# C206: liquid effluents and gas emissions, in Pareto mode

Status: design, 2026-12-25.  EduTools only; no engine change, no shipped case changed.  DECISION: TWO chapters.
Chapter 1 `effluent-treatment`, title "Liquid effluents", is designed in full below.  Chapter 2 `gas-emissions`, title "Gas emissions",
is sketched at the end.  Why two: the limits (mg/L against mg/Nm3 dry at a reference oxygen), the steps and the engine cases do not
overlap, and one chapter would give three sections to each side, which is the one-line-per-unit table that WAVE.md forbids.  The ideas
they share (a limit turned into an efficiency, load against concentration, moved or destroyed) are taught once, in chapter 1, and linked.

## The engineering question

The aniline plant of the tutorials sends out 5 t/h of water that carries 200 kg/h of aniline.  The permit says 100 mg/L of COD.  Which
steps, in which order, take 96 000 mg/L down to 100, what does each kilogram removed cost, and where does the aniline end up?

## Bad news first

1. **"The engine has no growth kinetics" (brief) is wrong.**  `kinetics { type expression; }` with mass-unit pseudo-components (the
   pattern of `tutorials/ctrl/ctrl23_fedbatch_yeast_mazzoleni2015`) carries Monod growth and decay.  I ran an aerated basin with it
   (table 4).  But only under `choupoCtrl`: the steady `cstr` REFUSES the same reactor (finding E1).
2. **No settler with sludge return can be run.**  No steady unit splits a liquid stream by component (`splitter` takes fractions of the
   whole stream; `thickener`, `cakeFilter`, `hydrocyclone` work on a declared solid with a settling test or a size distribution).  The
   chapter runs the basin WITHOUT a settler, where the sludge age equals the residence time of the water, and says so; the settler is
   page arithmetic, stated (section 7).  The substrate left, the oxygen used and the sludge made depend on the sludge age only, so the
   run gives all three for the plant with a settler; only the tank volume differs.
3. **The kinetic numbers are SYNTHETIC.**  mu_max 6 1/d, K_s 20 mg COD/L, yield 0.57 g COD/g COD, decay 0.1 1/d are of the order of
   textbook values for sewage at 20 degC, but I read no open source that prints them.  The page calls them synthetic unless the builder
   reads one.  The aniline water itself is NOT run through the basin: aniline is toxic to an unadapted sludge and I have no rate for it.
4. **The corpus plants emit little water.**  Of 15 plant cases, two have a real waste water (aniline, acetone), two a brine (reverse
   osmosis, lithium), one a slurry (tartaric acid).  Most of what leaves is purge GAS (table 1).  The chapter says so; it is the reason
   for chapter 2.  No plant case carries metals, oil, phosphorus or suspended solids in its water.
5. **No aeration energy, no oxygen transfer, no nitrification, no anaerobic digestion, no metal hydroxide equilibria** can be shown
   by run.  They are named in the limits section, never drawn.  An energy per kg of oxygen is a number that needs a read source.
6. **The stripper holds the water in the liquid** (finding E3), so an air stripper's largest cooling term, the evaporation of water, is
   missing.  The page says it where the temperature is read.
7. The two EU decisions below were read through a fetch that summarizes; the builder must open both and check each number quoted.

## Measured (all runs in scratch copies; engine of 2026-12-25, after the build finished)

### Table 1. What leaves the plant cases (read from `converged/<stream>` of the shipped cases, nothing run)

Script: parse every `flowsheetDict` of a case, keep the outlets that feed no unit, read their recorded state; kg/h by hand from molar masses.

| case | stream | total kg/h | what makes it an effluent | family |
|---|---|---|---|---|
| aniline01_gas_phase | wasteWater (liquid, 313 K) | 5025 | aniline 199.9 kg/h = 3.98 wt % | water with a dissolved organic |
| acetonePlant | waterProduct (liquid, 366 K) | 667 | isopropanol 30.8 kg/h = 4.61 wt % | water with a dissolved organic |
| ChemicalPlantTutorial | Purge (liquid, 320 K) | 1299 | ethanol 513 kg/h = 39.5 wt %, sucrose 13 | water with a dissolved organic |
| swro01_campoDalias | spentBrine | 3.019e5 kmol/h | all the salt of the intake in 57 % of its water | brine |
| lithiumBrinePlant | raffinate | 1931 | NaCl 376 kg/h = 19.5 wt %, LiCl 17 | brine |
| tartaricAcid | product | 3396 kmol/h | CaSO4 2.7 mol %, KOH, H2SO4 | slurry, acid and base |
| ammonia02_full_plant | purge (gas, 200 bar) | 11362 | NH3 385 kg/h, H2 1416, Ar 3050 | purge gas |
| ammoniaPEQ_baseCase | FlashGas / LetdownGas / Purge | 532 / 127 / 95 | NH3 508 / 22.9 / 5.4 kg/h | purge gas with ammonia |
| hda | Purge (gas, 35 bar) | 1575 | CH4 1459 kg/h, benzene 90.6, toluene 12.1 | purge gas, fuel with an aromatic |
| acetonePlant | offgas / ventGas | 523 / 12 | acetone 417 / 10.5 kg/h | vent with a solvent |
| aceticAcid02_plant | purge / offgas | 122 / 76 | CO 121 kg/h / acetic acid 57.7, CO 18.5 | toxic combustible gas |
| aniline01_gas_phase | purge / vent | 16.1 / 0.03 kmol/h | H2 97 %, aniline traces | purge gas |
| boiler01_three_sections (steady) | stack | 2.998e4 kmol/h | CO2 10 %, O2 3 % | flue gas |
| ChemicalPlantTutorial | ExhaustClean, Dust | 323 kmol/h | moist air; dust stream is zero | dryer exhaust |

Count: 9 gas streams with a combustible or ammonia, 3 waters with 4 to 40 wt % of an organic, 2 brines, 1 slurry, 1 flue gas.

### Table 2. Neutralization (`steady/flowsheets/neutralisation01_hcl_naoh_heat`, NaOH flow in `0/base` changed; `choupoSolve`)

Acid feed 1 kmol/h HCl in 1000 kmol/h water, base in 1000 kmol/h water, mixer at 298.15 K.  pH from `reports/streams/streamTable.csv`.

| NaOH kmol/h | 0 | 0.5 | 0.9 | 0.99 | 0.999 | 1.000 | 1.001 | 1.01 | 1.1 |
|---|---|---|---|---|---|---|---|---|---|
| pH, HCl 1 kmol/h | 1.625 | 1.926 | 2.625 | 3.625 | 4.625 | 7.000 | 9.375 | 10.375 | 11.373 |
| duty kW | 0 | -7.83 | -14.09 | -15.50 | -15.64 | -15.66 | -15.66 | -15.66 | -15.66 |

Same total acid, half of it acetic (HCl 0.5 + acetic acid 0.5 kmol/h):

| NaOH kmol/h | 0 | 0.25 | 0.5 | 0.6 | 0.75 | 0.9 | 0.99 | 1.0 | 1.01 | 1.1 |
|---|---|---|---|---|---|---|---|---|---|---|
| pH | 1.909 | 2.208 | 3.316 | 4.115 | 4.698 | 5.293 | 6.379 | 8.381 | 10.375 | 11.373 |

Heat: 15.655 kW for 1 kmol/h = 56.36 kJ/mol (the case's anchor: Parker 1965, 55.84, +0.94 %).
Hand check of the window: the mix is 0.0277 mol/L of salt (1 kmol in 36.1 m3).  pH 6 means 1e-6 mol/L of acid left: 1e-6/0.0277 =
3.6e-5 of the dose.  A discharge window of pH 6 to 9 is a dose right within 0.004 % on the acid side and 0.04 % on the base side.

### Table 3. Air stripping of ammonia (`steady/absorption/stripper01_NH3_water`, N2 flow and stages changed; `choupoSolve`)

Liquid 5 kmol/h NH3 + 95 kmol/h water at 330 K; N2 at 330 K, 1 atm.  The engine prints K_NH3 = 3.629 at the feed temperature.

| N2 kmol/h | stages | S = K G/L (hand, K of the feed) | NH3 left kmol/h | removed % | liquid out K | Kremser with constant K, removed % |
|---|---|---|---|---|---|---|
| 10 | 6 | 0.363 | 3.229 | 35.4 | 321.8 | 36.2 |
| 20 | 2 | 0.726 | 2.655 | 46.9 | 319.6 | |
| 20 | 6 | 0.726 | 1.990 | 60.2 | 316.2 | 69.3 |
| 20 | 20 | 0.726 | 1.689 | 66.2 | 314.6 | 72.6 (the ceiling is S) |
| 30 | 6 | 1.089 | 1.294 | 74.1 | 313.3 | 89.1 |
| 30 | 20 | 1.089 | 0.932 | 81.4 | 311.4 | |
| 50 | 6 | 1.814 | 0.609 | 87.8 | 311.3 | 98.7 |
| 100 (shipped) | 6 | 3.629 | 0.1066 | 97.87 | 313.2 | 99.97 |
| 200 | 6 | 7.258 | 0.00158 | 99.97 | 322.5 | 100.0 |

Kremser by hand: fraction left = (S - 1)/(S^(N+1) - 1); at S = 3.629, N = 6: 2.629/8288 = 3.2e-4.  The engine leaves 2.13e-2, 67 times
more, because desorption cools the liquid by 17 K and K falls with it (stage energy balance, `KremserStageEnergy.H`).
At 100 kmol/h: the water still holds 1.82 kg/h NH3 in 1711 kg/h = 1060 mg/kg; the air carries 83.3 kg/h NH3 at 4.66 mol %.

### Table 4. Aerated basin without settler (scratch case: `dynamicCSTR`, constant volume, two `expression` laws; `choupoCtrl`, 0.25 s a run)

Components: water (real) and three mass-unit pseudo-components (MW 1, volume about 0, copied from ctrl23): `substrateCOD`, `biomassCOD`,
`oxygenUsed`.  Reactions: growth, 1 substrate -> 0.57 biomass + 0.43 oxygenUsed, rate (mu_max/Y) S/(K_s + S) X; decay, 1 biomass ->
1 oxygenUsed, rate k_d X.  All in g COD, so `oxygenUsed` IS the oxygen consumed.  Feed 5550.9 kmol/h water (100.18 m3/h) with 50 kg/h
COD (499.2 mg/L), no biomass; start with 10 mg/L biomass; run to 40 residence times (60 d at least); steady when two prints agree.

| residence time = sludge age, d | S out mg COD/L | biomass mg COD/L | oxygen kg/h | sludge kg COD/h | removed % |
|---|---|---|---|---|---|
| 0.15 | 499.2 (washout) | 0 | 0 | 0 | 0 |
| 0.18 | 338 (still moving after 60 d) | 90 | 7.1 | 9.0 | 32 |
| 0.2 | 114.5 | 215.0 | 16.97 | 21.50 | 77.1 |
| 0.3 | 26.85 | 261.4 | 21.09 | 26.14 | 94.6 |
| 0.5 | 10.80 | 265.2 | 22.33 | 26.52 | 97.8 |
| 1 | 4.498 | 256.4 | 23.83 | 25.64 | 99.10 |
| 2 | 2.226 | 236.1 | 26.08 | 23.61 | 99.55 |
| 5 | 1.054 | 189.4 | 30.87 | 18.94 | 99.79 |
| 10 | 0.690 | 142.2 | 35.63 | 14.22 | 99.86 |
| 20 | 0.513 | 94.9 | 40.38 | 9.49 | 99.90 |

At 5 d, feed strength changed: 249.6 / 499.2 / 998.4 / 1996.9 mg/L in -> S out 1.054 mg/L in all four; oxygen 15.40 / 30.87 / 61.82 /
123.70 kg/h; sludge 9.45 / 18.94 / 37.92 / 75.88 kg COD/h.  COD closes in every run: in = out + sludge + oxygen (499.20 mg/L).
Second route (hand, steady balances of substrate and biomass): S = K_s (1 + k_d t)/(t (mu_max - k_d) - 1); at t = 4.991 d (12000 m3 over
100.18 m3/h): 20 x 1.4991/(4.991 x 5.9 - 1) = 1.054 mg/L, the engine's value.  Washout: 1/t = mu_max S0/(K_s + S0) - k_d = 5.669 1/d,
t = 0.176 d; the engine washes out at 0.15 d and not at 0.18 d.

### Read limits (EUR-Lex, fetched 2026-12-25; to be re-opened by the builder)

Commission Implementing Decision (EU) 2016/902 (waste water, chemical sector), yearly averages for direct discharge: COD 30 to 100 mg/L
when the emission exceeds 10 t/yr (TOC 10 to 33 mg/L, above 3.3 t/yr; one of the two applies); TSS 5 to 35 mg/L above 3.5 t/yr; total
nitrogen 5 to 25 mg/L above 2.5 t/yr; total phosphorus 0.5 to 3 mg/L above 300 kg/yr.  The upper end of COD may be 300 mg/L if the
abatement efficiency is at least 90 % as a yearly average and the biological step is low-loaded (at most 0.25 kg COD per kg of organic
dry matter of sludge; the fetched text gave no "per day", to be checked).  Directive 91/271/EEC, Article 2(6): one population
equivalent is 60 g of oxygen of BOD5 per day (Annex I, the table of limits, was not in the fetched page).

### Hand arithmetic used by the page

* COD of aniline: C6H7N + 7 O2 -> 6 CO2 + 2 H2O + NH3 (C 6 = 6; H 7 = 4 + 3; N 1 = 1; O 14 = 12 + 2): 224/93.13 = 2.405 g O2/g.
  Waste water of the aniline plant: 199.9 x 2.405 = 481 kg O2/h, in about 5 m3/h: 96 g/L.  3850 t/yr at 8000 h.
* COD of isopropanol: C3H8O + 4.5 O2 -> 3 CO2 + 4 H2O: 144/60.10 = 2.396 g/g; acetone plant water 73.8 kg O2/h, about 110 g/L.
* COD of cell mass written C5H7NO2: + 5 O2 -> 5 CO2 + 2 H2O + NH3: 160/113.1 = 1.415 g O2/g (the 1.42 of the textbooks).
* Dilution: to bring 96 g/L to 100 mg/L by water alone takes 960 volumes, 4800 m3/h, and the load stays 481 kg O2/h.

## The chapter, section by section

Opening: the question above, with the stream table of the aniline plant's `wasteWater` as the first thing the reader sees.

1. **What a plant sends out.**  Idea: before any treatment, list the streams that feed no unit, and sort them by family.  Example: table 1.
   Figure 1: horizontal bars, one per boundary stream of the plant cases, length = kg/h of the unwanted species (log axis), color = family
   (water with organic, brine, slurry, purge gas, vent, flue gas).  Read: most bars are gas; the three waters carry percent, not mg/L.
   Does not show: toxicity, and nothing that the cases do not model (wash water, rain, cooling-tower blowdown, spills).
   Links: `recycle-and-purge` (why a purge exists), `process-formulation`.
2. **A limit is a concentration, a permit is a load.**  Idea: efficiency needed = 1 - limit/inlet; the load in kg/h is what the river
   receives.  Example: aniline water 96 000 mg/L against 100: 99.90 %; the 90 % abatement of the decision would leave 9600 mg/L.
   COD from stoichiometry, worked for aniline with the atom count.  Figure 2: needed efficiency against inlet concentration (log x) for
   limits of 30, 100 and 300 mg/L, with the three plant waters and a sewage of 500 mg/L marked.  Read: 500 mg/L needs 80 %, the plant
   waters need "three nines".  Rule: quote both mg/L and kg/h.  Exception taught with it: dilution lowers the first and not the second
   (960 volumes of water, same 481 kg/h); the decision's thresholds are loads per year for that reason.
3. **The first step is not a treatment.**  Idea: a water with percent of a product is a product stream; recover, then treat the rest.
   Example: 200 kg/h of aniline is 1.6 % of the plant's 12 259 kg/h of product (131.9 kmol/h x 0.998 x 93.13); the ethanol purge of
   the sugar plant is 513 kg/h.  Figure 3: the standard train as a drawing, left to right: recover (strip, distill, extract) ->
   equalize and neutralize -> take out solids -> biological step -> polish (adsorb, filter, membrane) -> discharge, with the side
   streams each step makes (vent gas, sludge, spent carbon, brine) drawn DOWNWARD.  Read: every step has a second outlet.  Each box is
   marked "run in this chapter", "has its own chapter" or "not in the engine".  Rule: order by concentration, coarse before fine.
   Exception: a toxic species goes out before biology even when it is dilute.  Links: `water-network` (use less water first),
   `hunter-nash` and `kremser` (extraction), `steam-distillation`.
4. **Neutralization.**  Idea: one mole of base per mole of acid, and the heat that comes with it.  Example: table 2; 56.4 kJ/mol; the
   window of pH 6 to 9 is 0.004 % of the dose for a strong acid.  Figure 4: pH against NaOH/acid ratio from 0 to 1.1, two curves (HCl;
   HCl with acetic acid), band 6 to 9 shaded, inset from 0.99 to 1.01.  Read: the strong acid crosses the band between two points of
   the run; the buffered water rises through pH 4 to 6.4 over forty percent of the dose.  Rule: dose by moles.  Exception: an
   unbuffered water cannot be dosed in one step; two stages, a tank that averages, or a buffer.  Control 1: selector over the recorded
   doses, shows pH, duty and the reagent in kg per kg of acid (40.00/36.46 = 1.097).  Links: `bjerrum` (speciation, precipitation),
   `ionic-solutions`, `control-valve` and `loop-instruments` (why this loop is hard).
5. **Stripping: out of the water, into a gas.**  Idea: a volatile solute leaves if S = K G/L is above 1; below 1 the ceiling is S
   whatever the height.  Example: table 3 (20 kmol/h: 60 % with 6 stages, 66 % with 20, ceiling 72.6 %).  Figure 5: removed % against
   gas flow, engine points for 6 stages, the constant-K Kremser curve behind them, the 20-stage points.  Read: the gap between curve and
   points is the cooling (liquid out 313 K for a feed of 330 K); at 100 kmol/h the hand rule promises 3e-4 left and the engine leaves
   2e-2.  Rule: S of 1.5 to 3.  Exception: K is that of the COLD liquid; and ammonia strips only as NH3, so the pH decides (not in
   this run: the case is molecular; link `sour-water`, which solves it).  Moved, not destroyed: 83.3 kg/h of NH3 now in 2.8 t/h of
   gas at 4.7 mol %; it goes to chapter 2.  Not shown: the water that evaporates (E3).  Links: `kremser`, `sour-water`, `phase-contact`.
6. **Make it a solid, then settle it.**  Idea: precipitation turns a dissolved species into a solid; the solid still has to leave the
   water, and the water left holds the solubility.  Example from recorded cases, read by the recorder: `steady/flash/flash16_calcite_
   precipitation` (729 mg/kg of calcite, pH 6.63 -> 6.02, per its description), `steady/solids/thickener01_settlingTest_talmageFitch`
   (area from the test).  Figure 6: the two recorded numbers on one drawing of a reactor-clarifier: dissolved in, solid made, dissolved
   left, sludge volume.  Rule: raise the pH to drop a metal.  Exception: the solubility left is not zero, and the engine has no metal
   hydroxide here, so no metal number is shown.  This section is SHORT and mostly links: `solid-liquid-separation` (thickener, filter,
   centrifuge), `filter-press-cycle`, `crystallization`, `bjerrum`.
7. **The biological step: a reactor that grows its own catalyst.**  Idea: the organisms hold the substrate at a level that depends on
   how long THEY stay, not on how much arrives.  Hand image first: a tank that loses a fifth of its sludge a day must grow a fifth a
   day; the growth rate fixes S.  Example: table 4 at 5 d: 1.054 mg/L left for 250, 500, 1000 or 2000 mg/L in; hand formula gives the
   same.  Figure 7: S out (log) against sludge age, engine points, the washout wall at 0.176 d as a vertical line.  Read: nothing below
   0.176 d, 95 % by 0.3 d, then little gain.  Rule: a few days of sludge age remove the degradable COD.  Exception: washout, and what
   is not degradable passes (the model has one substrate, all degradable).  The settler, as stated page arithmetic: with return of the
   settled sludge the water stays 6 h and the sludge 5 d, the same 2273 kg COD of organisms sit in 600 m3 instead of 12 000, at 3788
   mg COD/L (2670 mg/L of cell mass at 1.42).  Control 2: sludge age over the ten recorded runs.  Links: `reactor-balances`,
   `levenspiel` (autocatalytic shape), `vanheerden` (several steady states), `tank-response`.
8. **Oxygen or sludge: the COD goes somewhere.**  Idea: every gram of COD removed is either burnt with oxygen or leaves as sludge.
   Example: at 2 d 26.1 kg/h oxygen and 23.6 kg COD/h sludge; at 20 d 40.4 and 9.5; the sum is 49.7 to 49.9 in all runs.  Figure 8:
   stacked bars against sludge age: COD left, COD in sludge, oxygen.  Read: the bar height never changes.  Rule: old sludge, less
   sludge, more air.  Exception: the sludge is itself a waste with a cost (link section 6), and the oxygen costs power that this page
   cannot compute (no oxygen-transfer model in the engine).  F/M as page arithmetic: 1198 kg COD/d over 1601 kg of cell mass = 0.75
   per day at 5 d, 0.37 at 20 d; the model has no inert solids, so the real ratio is lower (said, not computed).
9. **The train for the aniline water, and what the chapter leaves out.**  Decision table with numbers from the runs: recovery must
   take at least 99 % (96 g/L to about 1 g/L) before a basin of this kind is thinkable; then a basin of 5 d of sludge age would
   need 2 kg/h aniline x 2.405 x 0.62 = 3.0 kg/h oxygen (0.62 kg oxygen per kg COD removed at 5 d).  Cost per kg removed, from the
   runs: 1.10 kg NaOH per kg HCl; 33.6 kg of stripping gas per kg NH3; 0.62 kg oxygen and 0.38 kg COD of sludge per kg COD.
   Brine: `swro01` sends ALL the salt back in 57 % of the water; a membrane moves, it does not remove (link `membrane-separation`).
   Limits, plainly: synthetic kinetics; one substrate; no toxicity, no nitrogen removal, no oxygen transfer, no settler, no anaerobic
   step, no metals, no oil; the limits quoted are one EU decision, not a permit.  Links: `breakthrough` and `adsorption-operation`
   (carbon polish), `process-safety`, `bund` (spills are not effluents).

## Worked examples (8)

1 COD of aniline and of the plant's water (section 2).  2 Efficiency from a limit, and dilution (2).  3 Value of the aniline lost (3).
4 The dose window of pH 6 to 9 (4).  5 Kremser by hand against the engine at 100 and at 20 kmol/h (5).  6 Washout time by hand (7).
7 S from the sludge age by hand against the run at 5 d (7).  8 COD closure and the settler's tank volume (8, 7).

## Problems (4, with solutions from the tables)

P1. The acetone plant's water: COD in g/L and kg/h, efficiency for 100 mg/L, t/yr against the 10 t/yr threshold (110 g/L, 73.8 kg/h,
99.91 %, 590 t/yr).  P2. Half of the acid is acetic: which dose range keeps pH between 6 and 9, from table 2 (between 0.99 and
1.0; the reader interpolates and states that two recorded points bound it).  P3. A stripper has S = 0.73: the foreman adds 14
stages.  Removed before and after (60.2 %, 66.2 %); what should change instead (gas flow or temperature).  P4. The feed COD doubles
at a sludge age of 5 d: S out, oxygen, sludge (1.054 mg/L, 61.8 kg/h, 37.9 kg COD/h); then the flow doubles at the same tank:
sludge age 2.5 d, S from the formula 20 x 1.25/(2.5 x 5.9 - 1) = 1.82 mg/L.

## Quiz (7; right answer first, then why each wrong one tempts)

1. Diluting an effluent tenfold changes: the concentration only.  (Tempting: "the load", because the limit is in mg/L; "the COD per
   kg", which is a property of the molecule.)
2. With S = 0.7, more stages take the removal to: at most 70 %.  ("100 % with enough stages": true only above 1; "no removal": S below
   1 still strips.)
3. Feed COD doubles in a basin at fixed sludge age; the outlet COD: stays.  ("doubles": true for a first-order reactor without
   growth; "halves": confuses with percent removal, which does rise.)
4. Longer sludge age gives: less sludge and more oxygen.  ("less of both": forgets that COD closes; "more sludge": more organisms in
   the tank is not more leaving it.)
5. An unbuffered strong acid neutralized in one step fails because: the pH window is a few 1e-5 of the dose.  ("the heat": 56 kJ/mol
   warms 0.03 mol/L by 0.4 K; "the base is weak": it is not.)
6. After the air stripper the ammonia is: in the air.  ("destroyed"; "in the sludge".)
7. The first step for water with 4 wt % of product is: recovery.  ("biology": 96 g/L and toxic; "dilution": question 1.)

## Tool, title, place

* Tool id `effluent-treatment`, title "Liquid effluents"; later `gas-emissions`, "Gas emissions".
* Tree: no node holds them today.  New node under branch 6 (`design-economics`), after `energy-integration`:
  `id: "effluents-emissions", title: "Effluents and emissions"`, children the two chapters; `seeAlso`: `water-network`, `sour-water`,
  `solid-liquid-separation`, `cyclones`, `reactive-absorption`, `stack-dispersion`.  Why there: the question is a design decision
  about the whole plant (which train, in which order, at what cost), asked after the flowsheet exists; the units have homes in branch 5.

## Recorder plan (`bin/curate/c206_effluent_rows.py`, `--check`, registered in `generated_artefacts.py`)

* Boundary streams: read `converged/` of the 15 plant cases and the listed steady ones; no run.  Emits table 1 with kg/h.
* Neutralization: 9 + 10 runs of a temporary copy of `neutralisation01` (about 0.5 s each).
* Stripper: 9 runs of a temporary copy of `stripper01_NH3_water` (under 1 s each).
* Basin: the recorder WRITES the case into a temporary folder: component records from ctrl23's `glucoseMass.dat` with the name replaced,
  `thermoPhysPropDict` and `propertyManifest` from ctrl23, two reactions, `0/internalStates/basin` with `T, P, totalMoles, V,
  molarComposition`, `volumeMode constant`, no `energy isothermal` (refused with a reaction), deltaT 120 s.  14 runs of 0.25 s.
  Set the water flow so that the feed is exactly 100 m3/h (mine was 100.18).  `--check` re-runs 5 d, 0.3 d and one feed strength.
* Recorded `flash16` and `thickener01` numbers are read, not run.  Total: about 45 runs, under one minute.

## Theory Guide section (label `sec:effluent-treatment-train`)

Efficiency from a limit; COD by stoichiometry; Kremser with the stage energy balance (`src/unitOperations/separation/Stripper.cpp:321-350`
prints S per component, `KremserStageEnergy.H:76`); the expression rate law (`src/thermo/reaction/ExpressionRate.cpp`, registered at
`ReactionRate.cpp:156`); the holdup balance of `dynamicCSTR` (`src/unitOperations/dynamic/DynamicCSTR.cpp`, line to be cited by the
builder); the steady solution S(t), X(t), washout, oxygen = (1 - Y) uptake + decay; pH of a stream (stream table column `pH`); why the
steady `cstr` cannot find this root (`CSTR.cpp:870-882`, its own comment on autocatalytic laws).  Sources: Lawrence and McCarty 1970,
doi 10.1061/jsedai.0001126; Herbert, Elsworth and Telling 1956, doi 10.1099/00221287-14-3-601 (both matched by record at Crossref,
NOT read); Mazzoleni et al. 2015, doi 10.1186/s12934-015-0295-4 (the pattern; read by the case's author); Decision (EU) 2016/902.

## Risks

* A reader takes the synthetic kinetics for a design basis: the word "synthetic" sits in every caption of sections 7 and 8.
* The chapter drifts into a table of units: sections 3, 6 and 9 are the ones at risk; each keeps one number and links out.
* The EU numbers were read through a summarizer: check before print.  Monod's 1949 paper did not resolve at Crossref in my query.
* Section 6 depends on numbers I did not measure myself (recorded descriptions only).

## Engine findings (nothing fixed)

* E1. Steady `cstr`, two `expression` reactions (Monod growth and decay), 12 000 m3, feed 50 kmol/h substrate with 0.1, 1, 5 or 20
  kmol/h of biomass: "the extent equations have no root inside the feasible region, so this reactor has no steady state" (residual
  0.0249 mol/s).  `choupoCtrl` reaches a stable steady state for the same reactor (S 1.054 mg/L).  The message states a falsehood;
  a seed in `0/out` near the root does not help (Newton starts from zero extents, `CSTR.cpp:870-882`).
* E2. `dynamicCSTR` refuses `energy isothermal;` with any reaction, also when every heat of reaction is zero by construction.
* E3. `stripper` keeps all the solvent in the liquid (water 95.000 kmol/h in and out) while it prints K_water = 0.170; gas leaving at
  315 K saturated would carry about 8 kmol/h of water, and its latent heat is the main cooling of a real air stripper.
* E4. `stripper` prints K_NH3 = 3.629 at the feed temperature only; the liquid leaves 17 K colder and the K that decides is not printed.
* E5. No unit splits a liquid by component, so a settler with sludge return cannot be drawn in a steady flowsheet.
* E6. The feed "500 mg/L in 100 m3/h" needs care: the pseudo-components add no volume, the water flow sets it (100.18 m3/h here).

## Chapter 2, sketched: `gas-emissions`, "Gas emissions"

Question: the HDA purge carries 90.6 kg/h of benzene in 1.5 t/h of methane; the acetone vent 417 kg/h of acetone; the ammonia flash gas
508 kg/h of NH3.  Burn, absorb, adsorb or filter, and what leaves the stack in mg/Nm3?
Sections: (1) table 1's gas rows by family: fuel-rich purge, solvent vent, ammonia, dust, flue gas.  (2) mg/Nm3 dry at a reference
oxygen: Decision (EU) 2022/2427 (fetched): standard conditions 273.15 K, 101.3 kPa, dry; 3 vol % oxygen for process furnaces, NO
correction for thermal oxidizers; the usual formula (21 - O_ref)/(21 - O_measured) is an image in the source and must be read by
the builder; `boiler01` stack (O2 3 %, CO2 10 %) as the worked case; dilution with air is section 2 of chapter 1 again.
(3) Burn it: a `gibbsReactor` on the HDA purge or the acetone vent with air (temporary case from `gibbs06_thermal_nox`); destruction
is a reaction, and it makes CO2 and NOx.  (4) NOx made and unmade: `gibbs06` (equilibrium NO at 1800 K), `nox01_zeldovich` (rate),
`nox02_millerbowman_denox` (the temperature window of ammonia injection, and the slip); links `stiff-chemistry`, `methane-assembly`.
(5) Absorb it: `packedAbsorber02` (NH3, 99.971 % recorded), the flash gas of the ammonia plant; acid gases with caustic: link
`reactive-absorption`, `packing-correlations`, `transfer-unit`.  (6) Adsorb or condense a solvent: `tsa01_co2_twin_bed`, `batch/adsorber`
cases; link `breakthrough`, `adsorbent-selection`; a flash of the acetone vent at low temperature as the condenser.  (7) Dust: link
`cyclones` (its last section is the bag filter); one number against the 1 to 5 mg/Nm3 of the decision.  (8) What is left goes up
the stack: link `stack-dispersion`; and the train with cost per kg (fuel, caustic, steam).
Quoted levels to verify: dust below 1 to 5 mg/Nm3; TVOC below 1 to 20; NOx 5 to 130 from thermal oxidation; NH3 2 to 10; ammonia slip
below 0.5 to 8.  Measured by me for this sketch: nothing beyond table 1; every case named is shipped and recorded, none was run.
Doubt to settle first: whether `gibbsReactor` gives a meaningful NOx for an oxidizer at 1100 K (equilibrium NO is small and kinetics
decide), and whether the flare of a purge can be shown at all.  Rule and exception pairs: "burn what burns" / halogens and nitrogen in
the fuel; "a scrubber removes" / it makes a liquid effluent (back to chapter 1); "a cyclone first" / fine dust passes.

## What the build changed (2026-12-25)

The chapter follows these where they differ from the text above.

* The growth values are no longer synthetic.  An open training deck of the Oak Ridge National Laboratory was read (Moore 2020, slide 12: 5.0 1/d, 60 mg/L
  of BOD5, 0.08 1/d, 0.6 g of volatile solids per g of BOD5, typical of sewage at 20 degC).  In oxygen units K_s = 89.6 mg/L and Y = 0.571.  Table 4 and every
  number taken from it (0.176 d, 1.054 mg/L, 600 m3, 0.75 per day) are replaced: washout 0.240 d, 5.31 mg/L left at 5 d, 680 m3, 0.70 per day.
* The basin of table 4 was fed 100.18 m3/h with 499.2 mg/L.  The constant-volume vessel keeps its total moles, and a substance counted by mass is one kilomole
  per kilogram, so it displaces 18 kg of water per kilogram.  The feed is now written with a constant sum of moles, and the runs return the hand formula within 1e-5.
* `tartaricAcid/product` (13.9 t/h of tartaric acid) is the product of its plant, no effluent, and it leaves the figure.  The boiler stack leaves it too: chapter 2.  Eleven streams of nine plants remain.
* `converged/` is not tracked, so the recorder runs the plants (the aniline plant alone over ten minutes); `--check` holds the slow ones to their goldens.
* The aniline water is stripped with steam, by page arithmetic on the K of a flash (3.45 at the boiling point, 0.331 at 40 degC): the stripper cannot take aniline
  with nitrogen, because N2 has no UNIQUAC parameters.  The condensed steam returns to the tower, so G = S F/(K - S) = 3.7 t/h.  Without the return the answer would be 2.1 t/h and wrong.
* Open steam ends in the treated water: 8.8 m3/h leave instead of 5.0.  One percent of the strength is 3.5 kg/h of aniline, not 2.0.
* The water that a real air stripper evaporates: 9.5 kmol/h for a gas saturated at 315.6 K, beside the design's 8.
* Eleven worked examples instead of eight.  The tree node carries one chapter and no to-write line, because a test keeps those lines to the eleven entry chapters.
* Directive 91/271/EEC is not quoted, so it was not reopened.
