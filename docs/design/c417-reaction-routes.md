# C417 (with the parts of C218 and C215 that belong to it): why each route runs at ITS temperature and pressure

Status: design, 2026-12-24.  EduTools only; no engine change, no case change.  Every number below is from a run I made on the built
binaries (scratch copies under `/tmp/claude-0/s/399902235431/scratchpad/c417.0lHt/`), from hand arithmetic shown, or from a named source.
Tool id `operating-window`, title "Operating windows", ONE chapter.  Not built.

## The engineering question

Three plants make three bulk chemicals from gases over a solid catalyst.  One burns ammonia on a metal gauze near 800 to 900 °C at a few bar
and then cools the gas to 40 °C before anything else is done.  One works at 140 to 345 bar and sends about two moles of gas back round for
each mole it is fed.  One lets its gas leave the reactor with 1 to 2 % of product, on purpose, from tubes bathed in a coolant.  None of these choices is a
tradition.  Each follows from four readings that are the same for every route: **how far** equilibrium lets the reaction go, **how fast** it
goes, **what else** the same feed can become, and **how much heat** it makes.  The chapter takes the four readings on six routes with
the engine and shows that the published window of each route is where the four readings leave room.

## Bad news first (what in the brief is wrong or cannot be done)

1. **Only ONE of the six routes has a rate law in the tree: ammonia** (Dyson and Simon 1968, `tutorials/props/kinetics/ammoniaRate01_dyson_simon`).
   No case and no record carries a rate for SO2 oxidation, ammonia oxidation on gauze, methanol synthesis, ethylene epoxidation or benzene
   alkylation (`grep -rl` over `tutorials/` for SO3, ethyleneOxide, cumene in reactions: only the gas-phase NOx mechanisms and equilibrium
   cases).  So "how fast" is measured for ammonia and for thermal NO; for the other five the page shows equilibrium, competitor and heat,
   and says in each card "no rate law here: the lower temperature limit of this window is the catalyst's, quoted, not computed".
2. **"A recycle of six" is not what the shipped loop does.**  `ammonia03_quench_converter` (200 bar): 25 438 kmol/h enter the last bed for
   8000 kmol/h of make-up, so 2.18 mol recycled per mol of make-up; NH3 1.62 % in, 17.21 % out.  The page prints the measured 2.2.
3. **"850 °C" for the gauze has to be a range.**  The source I could read gives 1380 to 1470 °F (749 to 799 °C), "can vary" to 1650 °F (899 °C).
4. **"Conversion of ten per cent on purpose at 250 °C"**: no source I could read prints ten.  Ethylene oxide: the reactor effluent holds "1 to 2 mole
   percent ethylene oxide" and burning is held "to less than 30 percent" per pass.  Methanol: single-pass CO conversion "still less than 20 %".  I print those.
5. **The quench cannot be run as a cooling ramp**: `batchReactor` has two modes, isothermal and adiabatic (`BatchReactor.cpp:100-109`).  It CAN be
   run as a staircase of isothermal holds, each starting from the end of the one above (measured below, 72 runs, 7 s).  The page says "staircase".
6. **Cumene has no published temperature or pressure I could verify.**  The document I read gives the feed ratio and the catalyst only.  The
   cumene card prints no T and no P window; its equilibrium map is shown as the engine's, at temperatures I chose.
7. **Operating windows: what "verified" means here.**  I read four public documents in full text (three sections of the US EPA emission-factor
   compilation AP-42, two EPA "Locating and Estimating" reports) and one open-access review; DOIs checked at api.crossref.org.  I could not open
   any encyclopedia or textbook, so none is cited for a window.  The EU reference documents were unreachable today (server down).
8. **C215 (classes of organic reactions) is out of scope, and should not become a chapter.**  A class (alkylation, oxidation, hydrogenation...)
   is a label; the engine cannot measure a label, and the label already has ONE home: the field `family` of every route in
   `data/standards/routes/*.dat` (meanings in `graph.dat`, `processFamilies`), which `tree-of-chemistry` reads.  The right slice for C215 is a
   filter "by family" on `tree-of-chemistry`, and a link from each card of this chapter to its family there.  Two of the six routes are organic
   (EO: oxidation; cumene: alkylation) and they are treated like the others: by the four readings.
9. **One chapter, not two.**  Reversibility-and-quench (C218) is the fourth consequence of the same readings (a product that equilibrium takes
   back on cooling) and needs the "how fast" section before it; it gets one section and one control.  A chapter of its own becomes worth writing
   when the engine has a temperature programme for the batch reactor (finding 4).

## What already has a home (link, never redraw)

| existing tool | what it already shows | how this chapter uses it |
|---|---|---|
| `equilibrium-landscapes` | T-P maps for ammonia, shift, reforming, methane burner, thermal NO (`landscape01..05`); the approach | link for the ammonia and NO maps at 1, 10, 100 bar; this chapter adds only real-gas ammonia at 100 to 300 bar and four NEW systems |
| `declared-pathways` | methanol against methane (`equil02`), NO against N2 from ammonia (`equil03`): "the list of reactions is a statement about the catalyst" | section 4 quotes its two numbers in one line each and links; the new instance here is ethylene oxide |
| `reaction-equilibrium`, `standard-state`, `reaction-enthalpy` | K, extent, Kirchhoff | glossary links; no derivation here |
| `approach-to-equilibrium`, `reactor-ladder` | Gibbs bed, temperature approach, model ladder | "a bed stops short of the curve": link |
| `recycle-and-purge`, `limiting-reactant` | per-pass and overall conversion, purge, loop ratios (ammonia loop) | section 6 links; prints only the two loop numbers it needs |
| `vanheerden`, `levenspiel` | ignition and extinction; volume as an area | the catalyst's lower temperature limit ("light-off") links to `vanheerden` |
| `syngas` | reforming, shift, module, methanol's feed ratio | methanol card links for the feed; not repeated |
| `claus-gibbs` | a furnace that is at equilibrium because it is hot | one sentence in section 3 |
| `route-screening`, `tree-of-chemistry` | which route; atoms, yields, families | each card links its route record; the stoichiometry on a card is READ from `data/standards/routes` (one home) |
| `methane-assembly`, `fast-slow`, `stiff-chemistry` | mechanisms, time scales | section 7 links for the NOx mechanism and for "two times" |

## Measured tables

All ideal-gas maps: `choupoProps` on scratch copies of `tutorials/props/gibbs/landscape01_ammonia_synthesis` with the `gibbsMap` operation rewritten
(script `mk.sh` in the scratch folder: components, elements, species, feed, grids).  Conversions are page arithmetic on the mole fractions of `map.csv`.

**A. Reaction enthalpy and ln K** (`reactionGibbs` on a copy of `reactionEnthalpy01_haber_kirchhoff`, ideal gas, 13 reactions, one run):

| reaction (as written) | ΔH 298 K, kJ | ln K at 298 / 500 / 700 / 1000 K |
|---|---|---|
| N2 + 3 H2 = 2 NH3 | -91.88 | 13.2 / -2.29 / -9.33 / -14.9 |
| SO2 + ½ O2 = SO3 | -99.07 | 28.6 / 12.5 / 5.65 / 0.58 |
| 4 NH3 + 5 O2 = 4 NO + 6 H2O | -906.2 (-226.5 per NH3) | at 1100 K: 121.5 |
| 4 NH3 + 3 O2 = 2 N2 + 6 H2O | -1267.2 (-316.8 per NH3) | at 1100 K: 154.9 |
| 2 NO + O2 = 2 NO2 | -114.14 | 28.4 / 9.66 / 1.64 / -4.40 |
| N2 + O2 = 2 NO | +180.50 | -69.8 / -40.4 / -28.0 / -18.7 |
| CO + 2 H2 = CH3OH | -90.41 | 10.1 / -5.14 / -12.0 / -17.3 |
| C2H4 + ½ O2 = C2H4O | -104.91 | 32.8 / 15.6 / 8.32 / 2.84 |
| C2H4 + 3 O2 = 2 CO2 + 2 H2O | -1322.97 | 530 / 315 / 224 / 156 |
| C6H6 + C3H6 = cumene | -99.34 | 22.0 / 5.91 / -0.76 / -5.65 |
| cumene + C3H6 = p-diisopropylbenzene | -102.01 | 21.3 / 4.76 / -2.11 / -7.15 |

Second route for two of them (hand): SO2 at 700 K, feed 10/11/79, X = 0.9863: K = X/(1-X)·sqrt((100-5X)/(11-5X)) = 72.0 × 3.958 = 285 = e^5.65.
Methanol at 500 K, 50 bar, X = 0.686: K = 0.4214/(0.1929 × 0.3857² × 2500) = 5.87e-3 = e^-5.14.  Both agree with the map.

**B. Ammonia at pressure, three gas models** (`choupoSolve` on copies of `steady/gibbs/gibbs10_ammonia_fugacity`, feed N2:H2 = 1:3, script `sweep.py`,
108 runs, 30 ms each).  Mole fraction of NH3 at equilibrium, SRK / ideal gas (Peng-Robinson agrees with SRK within 0.003 everywhere):

| °C | 1 bar | 10 bar | 100 bar | 150 bar | 200 bar | 300 bar |
|---|---|---|---|---|---|---|
| 350 | 0.0091 | 0.079 / 0.079 | 0.388 / 0.369 | 0.471 / 0.438 | 0.532 / 0.487 | 0.623 / 0.554 |
| 400 | 0.0044 | 0.041 / 0.040 | 0.260 / 0.248 | 0.332 / 0.312 | 0.390 / 0.360 | 0.480 / 0.429 |
| 450 | 0.0023 | 0.022 / 0.022 | 0.168 / 0.161 | 0.225 / 0.213 | 0.274 / 0.255 | 0.353 / 0.319 |
| 500 | 0.0013 | 0.013 / 0.013 | 0.107 / 0.104 | 0.150 / 0.143 | 0.187 / 0.176 | 0.252 / 0.230 |
| 550 | 0.0008 | 0.008 / 0.008 | 0.070 / 0.068 | 0.100 / 0.096 | 0.128 / 0.121 | 0.177 / 0.164 |

Held to: `nh3_equilibrium_map` pins Larson and Dodge (1923) at 10 atm (engine 2.22 % against 2.11 % at 450 °C, +5 %); nothing here is held to
a measurement above 50 atm.  The ideal gas is 7 % low at 200 bar and 10 % low at 300 bar (450 °C).

**C. Ammonia: how fast** (`rateLawBench`, copy of `ammoniaRate01_dyson_simon`, base mixture of the paper's Eq 39, 12.7 % inert).  Temperature of the greatest
intrinsic rate V3, and that rate in kmol/(m³ h), against conversion of N2:

| conversion | 150 atm | 200 atm | 300 atm |
|---|---|---|---|
| 0.10 | 832 K, 439 | 868 K, 1036 | 927 K, 3676 |
| 0.20 | 749 K, 64.8 | 779 K, 155 | 826 K, 558 |
| 0.30 | 700 K, 16.2 | 726 K, 39.2 | 767 K, 144 |
| 0.40 | 662 K, 4.67 | 685 K, 11.4 | 722 K, 42.7 |

The hill at 200 atm (`points` generated by the script, 26 states): at conversion 0.15 the rate is 18.8 at 600 K, 119 at 700 K, 345 at 800 K, 350 at 825 K,
242 at 850 K, **negative at 875 K**; at conversion 0.30 it is 6.4 at 600 K, 39.1 at 725 K, 29.6 at 750 K, negative at 775 K.

**D. Sulfur dioxide.**  Equilibrium conversion at 1 bar, feed 10 % SO2, 11 % O2, 79 % N2: 0.999 at 600 K, 0.986 at 700 K, 0.959 at 750 K, 0.899 at 800 K,
0.795 at 850 K, 0.651 at 900 K, 0.353 at 1000 K, 0.164 at 1100 K.  Feed 9 % SO2, 12 % O2 at 430 °C: **0.987** (the source prints "98 percent" for 9 % and 430 °C).
Four adiabatic beds at equilibrium (`gibbsReactor`, `mode adiabatic`, ideal gas, 1.2 bar; script `so2beds.py`, each bed fed by the one before):

| bed | in, °C | out, °C | rise, K | conversion after the bed |
|---|---|---|---|---|
| 1 | 420 | 620.5 | 200.5 | 0.689 |
| 2 | 440 | 510.4 | 70.4 | 0.930 |
| 3 | 440 | 454.0 | 14.0 | 0.977 |
| 4 | 420 | 423.5 | 3.5 | 0.9884 |
| 4, after the SO3 made so far is removed | 420 | 428.6 | 8.6 | **0.9997** |

One bed alone: inlet 400 °C gives 0.720, 420 °C 0.689, 450 °C 0.643, 500 °C 0.563.  Rise per unit conversion: 200.5/0.689 = 291 K.  The inlet
temperatures are MY choice (no rate law, no light-off in the engine); only 430 °C and the conversions 95 to 98 % and 99.7 % are the source's.

**E. Nitric acid.**  Gauze: `equil03_ammonia_oxidation_declared_pathways` (10 % NH3 in air, 1100 K, 5 bar): with only the NO reaction declared,
2.5 kmol/h NO from 2.5 of NH3 (all of it); with N2 allowed (Gibbs), NO is 0.0035 of 5 kmol/h NH3, **0.07 %**.  Self-heating: the same declared reactor
fed at 200 °C has duty -23.2 kW at 1050 K, -10.9 at 1100 K, +1.5 at 1150 K, +14.0 at 1200 K: zero duty at 1144 K = **871 °C** (linear between 1100 and 1150).
NO to NO2 (feed 10 % NO, 6 % O2): fraction of NOx that is NO2 at equilibrium, 1 / 10 / 100 bar: 300 K 1.000; 400 K 0.998 / 0.999 / 1.000; 500 K 0.936 / 0.977 / 0.992;
600 K 0.668 / 0.840 / 0.935; 700 K 0.324 / 0.565 / 0.772; 800 K 0.130 / 0.303 / 0.543; 1000 K 0.026 / 0.077 / 0.199.

**F. Methanol** (CO:H2 = 1:2).  Conversion of CO at equilibrium, SRK / ideal gas (`gibbsReactor`, copy of gibbs10 with the species changed):

| °C | 50 bar | 80 bar | 100 bar |
|---|---|---|---|
| 225 | 0.739 / 0.696 | liquid forms (run refused) / 0.786 | liquid forms / 0.819 |
| 250 | 0.576 / 0.542 | 0.734 / 0.674 | 0.800 / 0.724 |
| 275 | 0.387 / 0.366 | 0.573 / 0.527 | 0.658 / 0.596 |
| 300 | 0.222 / 0.211 | 0.394 / 0.364 | 0.486 / 0.442 |

Ideal-gas map at 1 / 10 bar: 500 K 0.003 / 0.184; 550 K 0.0003 / 0.029.  The competitor is in `equil02`: 61.0 % to methanol with two reactions declared, none with methane allowed.

**G. Ethylene oxide** (feed C2H4 : O2 = 1 : 0.5).  Only the epoxidation allowed: EO mole fraction 0.99994 at 500 K, 0.9990 at 600 K, 0.9927 at 700 K (1 bar).  With CO2 and
water allowed: EO 2.3e-17 at 500 K, 2.2e-15 at 600 K; all the oxygen is in CO2 and water (0.222 each), ethylene 0.556 left.  Heat: 1322.97/104.91 = 12.6 (the source says "13 times").

**H. Cumene.**  Benzene + propylene only, conversion at 1 / 10 / 100 bar: 500 K 0.948 / 0.984 / 0.995; 600 K 0.655 / 0.885 / 0.963; 700 K 0.175 / 0.581 / 0.856; 800 K 0.029 / 0.210 / 0.623.
With p-diisopropylbenzene allowed, 500 K, 1 bar, share of the propylene that ends in cumene against moles of benzene per mole of propylene: 1 → 0.470; 2 → 0.714; 4 → 0.849; 8 → 0.921.

**I. Thermal NO: the two times** (`choupoBatch`, copies of `batch/combustion/nox01_zeldovich_postflame`, isothermal, 1 atm, burnt lean H2-air gas; scripts `nox.py`, `stair.py`).
Air alone at equilibrium (`gibbsMap`, N2 79 : O2 21, no atoms): 36 ppm at 1000 K, 1350 at 1500 K, 8600 at 2000 K, 28 450 at 2500 K, 72 260 at 3000 K.

| T, K | NO formed from none: end value and time to half of it | NO decaying from 20 000 ppm |
|---|---|---|
| 2500 | 10 550 ppm, 0.009 s | 15 230 at 6 ms, 10 780 at 36 ms |
| 2300 | 7 460 ppm, 0.066 s | 12 040 at 0.06 s, 7 520 at 0.36 s |
| 2125 (the shipped case) | 5 161 ppm, 0.48 s | 12 440 at 0.3 s, 5 530 at 1.8 s |
| 1900 | 2 870 ppm, 10.8 s | 11 140 at 6 s, 3 340 at 36 s |
| 1700 | 1 475 ppm, 330 s | 9 280 at 150 s, 1 950 at 900 s |
| 1500 | | 18 480 at 300 s, 10 460 at 3000 s |
| 1300 | | 19 880 at 900 s, 19 530 at 3000 s |

The times grow about tenfold for each 200 K.  **The race** (gas equilibrated at 2500 K, 10 583 ppm NO, then twelve isothermal holds 2400, 2300 ... 1300 K, each for the same dwell,
each started from the end composition of the hold above):

| dwell per 100 K | 2500 to 1300 K in | cooling rate, K/s | NO left at 1300 K | share kept |
|---|---|---|---|---|
| 0.1 ms | 1.2 ms | 1e6 | 10 666 ppm | 100.8 % |
| 1 ms | 12 ms | 1e5 | 10 526 ppm | 99.5 % |
| 10 ms | 0.12 s | 1e4 | 9 466 ppm | 89.4 % |
| 0.1 s | 1.2 s | 1e3 | 6 704 ppm | 63.3 % |
| 1 s | 12 s | 1e2 | 4 516 ppm | 42.7 % |

In every staircase the NO stops changing below about 1800 K (at 1 s per step: 8963 at 2400 K, 5180 at 2100 K, 4530 at 1800 K, 4516 at 1500 K).

**J. The loop** (README of `ammonia03_quench_converter`, golden-pinned): three beds, inlets 665 to 666 K, exits 821 / 780 / 760 K, NH3 1.62 → 10.85 → 14.83 → 17.21 %;
16.8 K of rise per point of NH3 in bed 1 (155.5 K for 9.23 points).  Measured plant in `ammoniaConverter01_industrial` (Shamiri and Aliabadi 2021, 85.9 atm): bed inlets
368 / 394 / 367 °C, outlets 472 / 434 / 401 °C, NH3 4.13 → 15.35 %.

**Published windows I read (the only ones the page may print):**

| route | printed in the source | source |
|---|---|---|
| ammonia | synthesis gas compressed to 13 800 to 34 500 kPa; iron oxide catalyst; ammonia condensed and the gas recycled | AP-42, 5th ed., section 8.1 (7/93, reformatted 1/95) |
| ammonia, one plant | 85.9 atm; beds 367 to 394 °C in, 401 to 472 °C out | Shamiri and Aliabadi 2021, doi:10.1016/j.ceja.2021.100177 (tables read by the case's author, case README) |
| nitric acid | 1:9 ammonia/air; 749 to 799 °C, up to 899 °C; gauze 90 % Pt 10 % Rh; yield 93 to 98 %; "higher catalyst temperatures increase reaction selectivity toward NO", lower ones favor N2 and N2O; gas cooled to 38 °C or less at up to 8 bar; NO oxidation "slow, homogeneous", favored by low T and high P; dual pressure: oxidation up to about 4 bar, absorption 8 to 14 bar | AP-42, section 8.8 (2/98) |
| sulfuric acid | vanadium pentoxide; 9 % SO2 and 430 °C give 98 %; single absorption 95 to 98 %; dual absorption 99.7 % and higher | AP-42, section 8.10 (7/93, reformatted 1/95) |
| methanol | 5.0 to 8.0 MPa, 240 to 270 °C on Cu/ZnO/Al2O3; the first process 300 to 400 °C, 30 MPa; single-pass CO conversion "still less than 20 %" | Liu, Hagelin-Weaver, Welt (2023), Waste 1(1) 228-248, doi:10.3390/waste1010015 (open access) |
| ethylene oxide | silver in tubes, heat taken by a heat-transfer fluid; 220 to 280 °C, 1 to 3 MPa; 25 to 30 % of the ethylene lost to CO2 and water; that reaction releases "13 times as much heat"; conversion to CO2 and water held under 30 % per pass; halide inhibitors | US EPA, EPA-450/4-84-007L (September 1986), process description |
| cumene | vapor phase over solid phosphoric acid; "at least four moles of benzene per mole of propylene ... to inhibit side reactions"; propylene completely consumed; diisopropylbenzene in the heavy ends; propane recycled to the reactor for cooling.  NO temperature, NO pressure printed | US EPA, EPA-454/R-98-011 (June 1998), section 5.3 |

## Sections

1. **Four questions for any reaction.**  Idea: a window is what is left after four cuts.  Hand example with small numbers before any engine: a reversible exothermic
   reaction with K = 4 at 500 K and 1 at 600 K, equimolar A = B: conversions 0.80 and 0.50; a rate that doubles every 20 K: 2^5 = 32 times faster at 600 K.  "Cold gets you far
   and slowly; hot gets you quickly and not far."  Figure 1: a blank T-P plane with four cuts drawn schematically (too cold: no rate; too hot: equilibrium or the competitor;
   too low P; too high P: compression and steel) and the window between.  Read: the axes, and that each later section replaces one cut by a measured curve.  Not shown: any number.
2. **How far: six reactions on one sheet.**  Table A as a figure.  Figure 2: ln K against 1/T for the reactions of the six routes (plus N2 + O2 = 2 NO), each line labeled;
   the level ln K = 0 marked.  Read: slope = sign and size of the heat (all but one fall with T; the NO line rises); where each line crosses zero (ammonia near 460 K, methanol
   near 410 K, SO2 near 1050 K, NO2 near 760 K, cumene near 670 K; the two total oxidations never).  Example 1: the three crossing temperatures by linear interpolation of
   the table in 1/T, shown.  Does not show: pressure, feed ratio (next section).  Links `reaction-equilibrium`, `standard-state`, `reaction-enthalpy`.
3. **Pressure and the feed pay for what temperature costs.**  Moles fall in ammonia (4 → 2), methanol (3 → 1), SO2 (1.5 → 1), cumene (2 → 1).  Figure 3: equilibrium NH3 fraction
   against T at 100, 150, 200, 300 bar, SRK solid and ideal gas dashed (table B); beside it methanol at 50, 80, 100 bar (table F).  Read: at 450 °C, 10 bar gives 2 %, 200 bar 27 %;
   the dashed line is 7 % low at 200 bar; the missing methanol points at 225 °C are where the product condenses.  Example 2: K from the 200 bar, 450 °C cell with mole fractions
   only gives a number 1.3 times the ideal one: the gas is not ideal (fugacity link `equilibrium-landscapes`).  Example 3: SO2 needs no pressure: 0.986 at 700 K and 1 bar already.
   Link, not redrawn: the 1, 10, 100 bar ammonia map of `equilibrium-landscapes`.
4. **How fast: the hill.**  Ammonia only (the one rate law).  Figure 4: rate against T at 200 atm for conversions 0.15 and 0.30 (table C hill), the zero crossing marked
   "equilibrium".  Read: the left flank is the rate constant, the right flank is equilibrium arriving; the top moves from 815 K to 726 K as conversion goes from 0.15 to 0.30
   and the rate at the top falls ninefold (357 → 39).  Example 4: at 0.30 the best temperature is 726 K = 453 °C: this is the "450 °C" of every textbook, and it is a property of
   conversion 0.30 at 200 atm, not of ammonia.  Control A: pressure 150 / 200 / 300 atm over the recorded loci (table C).  States: intrinsic rate; the pellet factor is in
   `thiele`.  For the five other routes a gray box: "no rate law in the tree; the cold limit is the catalyst's".
5. **What else the feed can become.**  The competitor decides when equilibrium of the wanted reaction is irrelevant.  Figure 5: three pairs of bars (wanted reaction alone /
   everything allowed): ethylene oxide 0.999 against 2e-15 (table G, new), NO from ammonia 100 % against 0.07 % (`equil03`), methanol 61 % against none (`equil02`).  Read: in all
   three the product exists only because the catalyst does not open the other door, so the window is set by selectivity, which falls as T rises; the bars do NOT say how
   selective a real catalyst is.  Example 5: EO at 600 K, both runs.  Example 6: cumene and the feed ratio (table H): 47 % at one benzene per propylene, 85 % at four (the
   source's "at least four"), 92 % at eight: an excess reactant is a selectivity tool, paid in the recycle column.  Links `declared-pathways`, `limiting-reactant`.
6. **How much heat: beds, tubes and cold shots.**  Hand image first: heat of reaction divided by heat capacity of the gas = degrees per unit conversion.  Figure 6: the
   conversion-temperature plane for SO2: equilibrium curve (table D), four adiabatic lines and three coolings as a staircase, a fifth dashed step after absorption.  Read: slope
   of every adiabatic line 291 K per unit conversion; bed 1 does 69 % and bed 4 one point; removing SO3 moves the curve, not the bed (0.9884 → 0.9997).  Example 7: the gauze heats
   itself: zero duty at 871 °C for a 10 % feed at 200 °C (table E), inside the source's 749 to 899 °C: the "temperature of the route" is set by the feed composition.
   Example 8: EO: at the source's 25 % of ethylene burned, the heat per mole of ethylene reacted is 0.75 × 104.91 + 0.25 × 1322.97 = 409.4 kJ, four times the
   epoxidation alone, and 81 % of it comes from the competitor: tubes in a coolant, and little reacted per pass.  Ammonia's
   staircase: link `equilibrium-landscapes` and the case `ammonia03_quench_converter` (16.8 K per point of NH3).  Link `vanheerden` for ignition.
7. **A product that equilibrium takes back: the race of two times.**  NO from hot air: the line of Figure 2 that rises.  Table I.  Figure 7 (two panels): left, NO against log time
   at 2500, 2125, 1900, 1700, 1500 K starting above equilibrium; right, NO kept against the cooling rate (the staircases).  Read: the chemical time grows tenfold per 200 K;
   cooled through 1200 K in 12 ms the gas keeps 99.5 % of its NO, in 12 s 43 %; below 1800 K nothing moves in any staircase.  The same race read the other way is the
   nitric-acid plant: NO is not at equilibrium with N2 at 900 °C either, it is simply slower to decompose than the gas takes to reach the boiler; and NO2 forms only after
   cooling because its equilibrium (section 2) and its rate (the source: "slow, homogeneous", faster cold) both want it cold.  Control B: dwell per step over the five recorded
   staircases.  States: a burnt H2-air gas at 1 atm, steps not a ramp, 1 % NO not the 7 % of air at 3000 K.  Links `fast-slow`, `methane-assembly`, `syngas` (a reformer outlet
   is cooled in a boiler for the same reason: stated, not measured).
8. **Six cards.**  One card per route, same five rows: how far (engine), how fast (engine or "no rate law"), competitor (engine), heat (engine), published window (source or
   "not verified, not printed").  The card component is data-driven (`operatingWindowCards.ts`: route id from `data/standards/routes`, the recorded rows, the source id), so the next
   routes are data.  Example: the ammonia card closes on "140 to 345 bar, beds 370 to 470 °C, 2.2 mol recycled per mol of make-up (the 200 bar case), NH3 17 % out, which in that case IS the equilibrium of its last bed (its beds are equilibrium beds; the measured plant
   reaches 15 % at 86 atm)".  Each card ends with the questions it leaves open.
9. **What the readings do not price.**  Compression work and steel, catalyst life and poisons, explosion limits (EO feeds are kept outside them: `process-safety`), absorber
   chemistry of nitric and sulfuric acid, the liquid-phase zeolite route to cumene.  The window is necessary, not sufficient.

## Problems (with solutions from the tables)

1. A converter leaves at 480 °C with 15 % NH3 at 150 bar.  How far from equilibrium?  (Table B by interpolation between 450 and 500 °C: 0.180; approach in composition 3 points;
   as a temperature: the 15 % line is met at 500 °C, so 20 K.)
2. A sulfur burner gives 10 % SO2 and 11 % O2.  Show that one bed cannot reach 98 %, and find the bed count that does with inlets at 420 to 440 °C (tables D: 0.69, 0.93, 0.977, 0.988).
3. A furnace gas with 1 % NO at 2500 K must keep 90 % of it.  What cooling rate?  (Table I: 1e4 K/s keeps 89 %, 1e5 keeps 99.5 %.)  And why is the same table good news for a
   boiler flame (slow cooling destroys little below 1800 K, so NO must be prevented, not destroyed: link `methane-assembly`).
4. Propose the benzene to propylene ratio for 90 % of the propylene in cumene at equilibrium at 500 K, and say what the ratio costs (table H: between 4 and 8; benzene recycle).

## Quiz (7; right answer first, then why the wrong ones tempt)

1. Why not make ammonia at 25 °C, where equilibrium gives 94 %?  **Nothing makes it at a useful rate there: on the one rate law in the tree the rate at 600 K is already 18 times below
   its top (18.8 against 350 at 200 atm, conversion 0.15), and it falls with every kelvin below.**  Tempting: "equilibrium is worse cold" (sign error), "pressure would be too high" (it helps).
2. The best temperature for ammonia at 200 atm is: **lower the further the gas has reacted (815 K at 0.15, 726 K at 0.30).**  Tempting: "450 °C" (one point of the locus),
   "as hot as the catalyst survives" (true only at zero conversion).
3. Ethylene oxide plants convert little per pass because: **the competitor is total oxidation, 12.6 times more exothermic and thermodynamically complete; low conversion and
   cooled tubes keep selectivity.**  Tempting: "equilibrium limits it" (0.999), "the rate is slow".
4. SO3 is absorbed before the last bed because: **removing product moves the equilibrium conversion of what is left from 0.988 to 0.9997 at the same 420 °C.**  Tempting:
   "to cool the gas", "to protect the catalyst".
5. Nitric acid plants oxidize ammonia hot and at low pressure, then cool and compress, because: **step 1 is a selectivity race that likes hot and gains nothing from pressure;
   steps 2 and 3 lose moles and want cold and pressure.**  Tempting: "NO is the equilibrium product at 900 °C" (0.07 %).
6. Gas at 2500 K with 1 % NO cooled in one second per 100 K keeps: **about 43 %.**  Tempting: "all, NO is stable" (true only below 1800 K), "the equilibrium value at 1300 K" (never reached).
7. For cumene an excess of benzene is used because: **the product alkylates again; at four to one 85 % of the propylene stops at cumene against 47 % at one to one.**
   Tempting: "to shift the equilibrium conversion of propylene" (already 0.95 or more), "to cool the reactor" (the source cools with recycled propane).

## Tool, place, controls

`operating-window`, title "Operating windows", level core.  Tree: "4. Reaction engineering" → "Ideal and non-isothermal reactors", last child after `vanheerden` (it needs
equilibrium limit, feed ratio and stability before it); `seeAlso` from "Chemical equilibrium" and from "Synthesis" (after `route-screening`: once the route is chosen, where does
it run).  `equilibrium-landscapes`, `declared-pathways`, `tree-of-chemistry` and `recycle-and-purge` get a one-line pointer.  Controls: A (pressure of the rate locus), B (dwell of the
quench), both selectors over recorded runs.  No live run needed; a "run this cell" button on one map may reuse `useMethodRun` as `equilibrium-landscapes` does.

## Recorder plan

`bin/curate/c417_window_rows.py`, `--check`, registered in `generated_artefacts.py`, writes `operatingWindowRecorded.json`.  All cases are written into a temporary folder
from shipped ones (no new tutorial): (1) `reactionGibbs`, 11 reactions, from `reactionEnthalpy01_haber_kirchhoff` (1 run); (2) seven `gibbsMap` runs from
`landscape01_ammonia_synthesis` (SO2 two feeds, methanol, EO restricted and full, cumene at four ratios with and without the dialkylate, NO2, air); (3) `gibbsReactor` sweeps from
`gibbs10_ammonia_fugacity`: ammonia 6 T × 6 P × 2 models, methanol 4 T × 3 P × 2 models, a refused run recorded as "liquid forms"; (4) SO2 staircase, 5 + 4 runs; (5) gauze: 4 runs of
`equil03` at four T with the feed at 473.15 K, zero of the duty by linear interpolation (stated); (6) `rateLawBench`: 3 loci + 26 points; (7) `choupoBatch` on `nox01`: 5 formation, 7 decay,
1 + 5 × 12 staircase runs.  About 190 engine runs; measured wall time of all of mine under one minute (the maps 1 to 3 s each, everything else under 0.3 s).  The recorder fails
if a refused methanol cell starts to run or a recorded cell reports `converged 0`.

## Theory Guide section to write

`\label{sec:operating-windows-of-routes}` (Reactors part, after the equilibrium-approach section), with `\label{sec:quench-two-times}` as its last subsection.  Equations as implemented:
ln K = -ΔG°/(RT) (`src/propertyOps/ReactionGibbs.cpp:241`); the map's cell and metric (`src/propertyOps/GibbsMapOp.cpp:167-204`, mole fraction in the GAS); the Gibbs reactor's modes
(`src/unitOperations/reactor/GibbsReactor.cpp:183-184`, adiabatic search `:502`) and its refusal of a liquid with one outlet (`:743`); the declared-reaction reactor's duty H_out - H_in
(`EquilibriumReactor.cpp:897`); the rate bench and its locus of maximum rate (`src/propertyOps/RateLawBench.cpp:171-191`; the law itself is the case's `constant/reactions`); the batch
reactor's two modes (`src/unitOperations/batch/BatchReactor.cpp:100-109`).  Page arithmetic to state: conversions from mole fractions; rise per conversion; zero of a duty; "share kept".
Also: EduTools Guide entry, `docs/tutorials-catalogue.md` (no new case, the chapter is listed against the seven cases it copies), `docs/ai` file, capability index, PDFs,
`gui/src/case/modelDocs.ts` unchanged (no new block).  References to add to `lessonReferences.json`: the five documents of the windows table, Dyson and Simon 1968
(doi:10.1021/i160028a013, already there), Larson and Dodge 1923 (already there), Glarborg, Miller, Ruscic, Klippenstein 2018 (doi:10.1016/j.pecs.2018.01.002, checked), Shamiri and Aliabadi 2021 (checked).

## Limits the page states

Equilibrium for five routes of six; ideal gas in every map (real gas only in tables B and F); a gas-phase metric (a cell where a liquid forms is marked, not drawn); SO2 bed inlets and
all cumene temperatures are the designer's; no explosion limits; the quench is a staircase on one burnt gas at 1 atm with the radical pool of 2125 K at the start of the
single-temperature runs; nothing here is held to a plant except the one ammonia converter the case already carries; the AP-42 sections are emission documents of the 1990s, used for
their process descriptions, and newer plants differ (zeolite cumene, liquid-phase, lower-pressure ammonia loops).

## Risks

* Six routes in nine sections can turn into six lectures.  The rule that prevents it: sections are READINGS, each with one figure over several routes; routes appear whole only
  on the cards.  A builder who writes a section per route has missed the design.
* The fast staircases end 0.8 % ABOVE the start (10 666 against 10 583 ppm): NO still forms in the first cold steps from the radicals of the hot gas.  True to the engine, odd to a
  reader; the figure's axis must start at "share kept" with 100 % marked and one sentence saying so.
* Emission-factor documents as sources of windows may be judged thin by a colleague.  They are primary public documents read in full; an encyclopedia entry would be better and
  needs a human with access (the ammonia entry by Appl is already in `lessonReferences.json` for other chapters, unread by me).
* The decay rows start from 20 000 ppm with the 2125 K radical pool at every temperature: the first milliseconds are radical relaxation.  The staircase does not have this defect.
* `gibbsMap` at 100 bar is ideal gas: the cumene and NO2 columns at 100 bar are shapes.  Prefer 1 and 10 bar on the page.

## Engine findings (nothing fixed)

1. **A reaction set of rank lower than the element count is refused by a count, not by rank.**  CO, H2, methanol with `elements ( C H O )`: "need more species than elements" in both
   `gibbsMap` (`GibbsMapOp.cpp:100`) and `gibbsReactor` (`GibbsReactor.cpp:244-245`); C and O are the same row, rank 2.  Works when O is left out of `elements` and `atoms`,
   which then no longer state the oxygen balance.  Same for C2H4, O2, C2H4O (C and H dependent).
2. **`equilibriumReactor` accepts `mode adiabatic;` and ignores it**: feed at 473.15 K, outlet at the declared 1100 K, exit 0, no word.  It has no adiabatic mode (keys read: T, P, F,
   reactions, temperatureApproach, phasePinned).  An unknown key in `operation` should be refused as elsewhere.
3. **The shipped view of `ammoniaRate01_dyson_simon` labels the pellet factor as the conversion.**  View `locus_of_maximum_rate`, column "conversion of nitrogen", prints -0.094, 0.234,
   0.532; those are the keys `locus<n>_xi` (Dyson's ξ).  The conversions are 0.05, 0.15, 0.25.  Also: ξ = 1.08 to 1.29 at conversions 0.35 to 0.40 at 150 atm and 1.14 at 200 atm, above
   the law's declared window 0 to 1 (the bench announces the low side at 300 atm; check that it announces the high side).
4. **No temperature programme in `batchReactor`** (isothermal or adiabatic only): a quench, a cooling crystallizer ramp or a heated coupon cannot be posed as T(t).
5. **README of `nox01_zeldovich_postflame` is stale by 0.3 %**: it prints 5178 ppm (ceiling and plateau); the shipped `trajectory.csv` and a fresh run end at 5161.4 ppm at 6 s.
6. **Methanol at 225 °C and 80 to 100 bar under SRK is refused** ("a LIQUID formed ... 100 % of the outlet", one outlet): correct behavior and physically right (below methanol's
   critical point), but the ideal-gas model at the same cell returns 0.79 to 0.82 as a gas with no warning.  The `gibbsMap` shows the same thing as a dip (450 K, 100 bar: 0.43).
7. Ammonia equilibrium is 5 % above Larson and Dodge at 10 atm (known, in `nh3_equilibrium_map`); nothing new.

## Measured again while building (2026-12-24)

The chapter follows these where they differ from the text above.

* **The "100.8 % kept" is not NO formed on cooling.**  The mole fraction rises because radicals recombine and the gas loses 1.1 % of its moles.  Per atom
  of nitrogen the shares kept are 99.7, 98.3, 88.4, 62.6 and 42.2 % for 1e6 to 1e2 K/s, and none passes 100 %.  Problem 3 gives about 1.4e4 K/s for 90 %.
* **The recycle ratio of `ammonia03_quench_converter` is 2.47** (19 736 over 8 000 kmol/h), not 2.18, which ignored the moles lost in the beds.
* **The chemical time grows 7 to 30 times per 200 K**, not tenfold throughout.
* **`gibbsMap` reports `converged 1` on a wrong composition** for benzene, propylene, cumene and p-diisopropylbenzene at 500 K and 10 bar (cumene share 0.596
  against 0.470 at 1:1 by the constants) and at 4:1, 450 K, 10 bar (0.865 against 0.842).  The table keeps that system at 500 K and 1 bar, and the recorder
  holds every ideal-gas cell to the ln K of `reactionGibbs` within 0.01.
* `gibbsMap` is ideal gas and its mole fractions are those of the gas: NO2 at 300 K and 10 bar has condensed in part, so the NO2 map starts at 350 K.
* The zero of the Dyson and Simon rate at 200 atm and conversion 0.30 stands about 12 K from the equilibrium of the same gas on SRK: two sources of K.
* The two controls are selectors of stored rows (three pressures, five cooling rates).  The table is `operatingWindowTable.json`; the page has ten examples.
* No live run on the page, and no column at 100 bar for an ideal gas.
