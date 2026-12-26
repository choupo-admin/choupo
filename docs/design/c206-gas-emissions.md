# C206, chapter 2: gas emissions, from a purge to a stack that meets a limit

Status: design, 2026-12-25.  EduTools only; no engine change, no shipped case changed.  ONE chapter, tool `gas-emissions`, title
"Gas emissions", sister of `effluent-treatment` (c206-effluents.md).  What the sister teaches is linked, not repeated: a limit turned
into an efficiency, load against concentration, moved or destroyed.  Every run below was made in scratch copies with the engine built
on 2026-12-25; every limit was read by me in the EUR-Lex HTML of Decision (EU) 2022/2427 (fetched by curl, text extracted, no summarizer).

## The engineering question

The toluene plant of the tutorials purges 1575 kg/h of gas: methane with 90 kg/h of benzene in it.  The acetone plant's flash drum
sends out hydrogen that carries 461 kg/h of acetone.  The permit says 1 mg of benzene and 20 mg of organic carbon per normal cubic
meter.  Recover, burn, wash or filter: which step takes each gas there, what does each kilogram cost, and what new stream does it make?

## Bad news first

1. **The ammonia flash gas is not an emission.**  `ammoniaPEQ_baseCase` FlashGas is 93.8 mol % NH3 (29.83 of 31.79 kmol/h, 508 kg/h, 238 K,
   1 atm): product to be recompressed.  It opens section 1 as "recover first".  The absorber example is the shipped
   `packedAbsorber02` gas (5 mol % NH3), which is the stripper air of the sister chapter (4.66 mol %) in all but name.
2. **The acetone "offgas" of 417 kg/h is an artefact.**  It leaves an absorber that takes 9.7 % of the acetone (0.772 of 7.938 kmol/h);
   the plant's README says the unit recovers a sixth of what the paper does.  The chapter uses the stream BEFORE it, `flashGas`.
3. **Adsorption of a solvent cannot be run.**  The tree holds isotherms of CO2 and N2 only (zeolite 13X, one carbon in batch31).
   One number about what adsorption DOES (it concentrates) is read from `tsa01`; the rest is links.
4. **No flame near stoichiometric air.**  The catalogue heat capacities are polynomials fitted to 1500 K.  At 20 % excess air the purge
   gives 2227 K, announced as extrapolated over 727 K of the path, and it is too hot (finding E1).  Every combustion number of
   the chapter is at or below 1500 K (air ratio 2 and above), which is where a thermal oxidizer works anyway.
5. **The engine cannot give the NOx of an oxidizer.**  It gives two bounds: the equilibrium NO (a ceiling, 242 to 671 mg/Nm3 here)
   and the post-flame clock (thermal NO in one second: 80 % of the ceiling at 2125 K, 1 % at 1800 K, 0.003 % at 1500 K).  The NO a burner
   makes in its hot flame front, prompt NO and nitrogen in the fuel are not modeled for this gas.  The page says so and draws both bounds.
6. **The correction formula is an image in the decision.**  Its symbols were read (E_R, O_R, E_M, O_M); the formula is DERIVED here
   from an air balance and checked by runs to 4 digits.  And the decision applies it only to process furnaces and heaters (3 vol %
   dry): for "all other sources", an oxidizer included, it says "No correction for the oxygen level".  The page must say both.
7. **A flare cannot be shown** beyond the same equilibrium reactor: no radiation, no smoke, no destruction efficiency.  Dropped; link `overpressure`.
8. **Costs are in physical units only** (kg of fuel, of air, of water, kW of cold, kg of CO2 per kg removed).  I read no price.
9. The bag filter's efficiency comes from library defaults (`BagFilter.cpp:67`), not from a measured cloth: one number, called so.

## Measured (scratch copies under scratchpad/ge; `choupoSolve` unless said; each run under 1 s)

### Table 1. The three gases (read from `converged/` of the plant cases; kg/h and Nm3/h by hand, 22.414 Nm3/kmol)

| stream | kmol/h | what it carries | state | family | first step |
|---|---|---|---|---|---|
| `hda` Purge | CH4 90.898, H2 6.959, benzene 1.1561, toluene 0.1312 | benzene 90.3 kg/h = 40 640 mg/Nm3 in 2222 Nm3/h | 320 K, 35 bar | fuel with a carcinogen | burn as fuel |
| `acetonePlant` flashGas | H2 33.869, acetone 7.938, isopropanol 0.295, water 1.128 | acetone 461 kg/h = 488 500 mg/Nm3 dry | 318 K, 2.63 bar | solvent in a light gas | condense |
| `ammoniaPEQ_baseCase` FlashGas | NH3 29.83, H2 1.21, N2 0.72, Ar 0.03 | NH3 508 kg/h, 93.8 mol % | 238 K, 1 atm | product | recompress |

### Table 2. Burning the HDA purge with air (scratch case from `steady/gibbs/gibbs05_adiabatic_flame`: `gibbsReactor`, adiabatic,
species CH4 H2 benzene toluene O2 N2 CO CO2 water NO; feed and air at 298.15 K, 1.013 bar; air 21/79; stoichiometric O2 195.13 kmol/h)

| air ratio | air kmol/h | flame K | dry gas Nm3/h | O2 dry % | CO2 dry % | equilibrium NO ppm dry | as NO2 mg/Nm3 | CO kmol/h |
|---|---|---|---|---|---|---|---|---|
| 1.2 | 1115 | 2227 (extrapolated, not shown) | 22 916 | 3.69 | 9.37 | 6961 | | 2.98 |
| 2.0 | 1858 | 1496.7 | 39 493 | 11.03 | 5.605 | 990 | 2032 | 1.4e-3 |
| 2.2 | 2044 | 1402.0 | 43 658 | 11.99 | 5.070 | 628 | 1290 | 3.0e-4 |
| 2.5 | 2323 | 1287.0 | 49 906 | 13.13 | 4.435 | 327 | 671 | 3.3e-5 |
| 3.0 | 2788 | 1142.9 | 60 319 | 14.50 | 3.670 | 118 | 242 | 1.1e-6 |
| 3.5 | 3252 | 1036.5 | 70 733 | 15.46 | 3.129 | 45.7 | 93.7 | 5e-8 |
| 4.0 | 3717 | 954.3 | 81 146 | 16.17 | 2.728 | 18.9 | 38.7 | 3e-9 |

CO2 98.753 kmol/h = 4346 kg/h in every run (hand: 90.898 + 6 x 1.1561 + 7 x 0.1312 = 98.753): 2.76 kg per kg of purge.  Benzene and
toluene at equilibrium: zero (1e-114 mol/s).  Heat, by isothermal runs of the same reactor (boundary duty): cooled to 423.15 K at air
ratio 1.15 (O2 3.01 % dry) 20 638 kW; at 2.5, 19 359 kW; held at 1123.15 K at 2.5, 3891 kW.  Methane alone, same route: 222.6 kW per
kmol/h = 801.4 kJ/mol.  Second route: a `conversionReactor` with the four declared combustion reactions at 1123.15 K, air ratio 2.5,
gives 3896 kW; the 5 kW of difference is the 0.212 kmol/h of NO of the Gibbs run (x 90.3 kJ/mol = 5.3 kW).
Equilibrium NO held at a temperature (air ratio 2.5, isothermal): 1000 K 28.9 ppm, 1123 K 95.2, 1300 K 356, 1500 K 1090 ppm dry.
Hand check at 1000 K: K = exp(-77 800/(8.314 x 1000)) = 8.6e-5; x sqrt(0.76 x 0.121) = 26 ppm wet, 28 dry.

### Table 3. The oxygen correction, checked (`conversionReactor`, four declared reactions: CH4 and H2 100 %, benzene and toluene 99.99 %)

| air ratio | dry gas kmol/h | O2 dry % | benzene left | mg/Nm3 as measured | x 18/(21 - O2): at 3 % O2 | CO2 dry % | CO2 at 3 % O2 |
|---|---|---|---|---|---|---|---|
| 1.2 | 1018.64 | 3.8312 | 9.03 g/h | 0.3955 | 0.4147 | 9.6945 | 10.1639 |
| 2.5 | 2226.56 | 13.1454 | 9.03 g/h | 0.1810 | 0.4147 | 4.4352 | 10.1639 |
| 4.0 | 3620.32 | 16.1693 | 9.03 g/h | 0.1113 | 0.4147 | 2.7277 | 10.1639 |

Hand derivation (section 2): dry gas at stoichiometric air V0 = 98.753 CO2 + 195.127 x 79/21 N2 = 832.80 kmol/h.  Extra dry air A adds
A to the volume and 0.21 A of oxygen: x = 0.21 A/(V0 + A), so V = V0 x 21/(21 - x%).  At 3 %: 971.6 kmol/h.  Concentration scales as 1/V:
c_ref = c_meas (21 - O_ref)/(21 - O_meas).  With NO in the species list the Gibbs runs give 10.114 % (air ratio 2) to 10.162 % (4): NO
takes oxygen that the formula does not know (1.74 kmol/h of NO at air ratio 2).

### Table 4. Burning a LEAN vent (same Gibbs reactor; 1000 kmol/h of air = 22 414 Nm3/h with acetone, 298.15 K; adiabatic, then held at 1073.15 K)

| acetone g/Nm3 | kg/h | adiabatic K | rise K | heat to hold 1073 K, kW |
|---|---|---|---|---|
| 1 | 22.41 | 320.4 | 22.3 | 6547 |
| 2 | 44.83 | 342.6 | 44.5 | 6377 |
| 5 | 112.07 | 408.5 | 110.4 | 5865 |
| 10 | 224.14 | 515.8 | 217.7 | 5013 |
| 20 | 448.28 | 719.0 | 420.9 | 3308 |

Page arithmetic: the line is 6717 - 170.4 g kW (acetone gives 170.4 kW per 22.41 kg/h = 27.4 MJ/kg).  Zero at 39.4 g/Nm3.  With a
fraction r of the heat returned by an exchanger the vent carries itself at 39.4 (1 - r): 11.8 g/Nm3 at 70 %, 1.97 at 95 %.  At 1 g/Nm3
and no recovery: 6547/222.6 = 29.4 kmol/h = 472 kg/h of methane for 22.4 kg/h of acetone: 21 kg of fuel and 60 kg of CO2 per kg
destroyed (the methane's own air is neglected, so the truth is worse).

### Table 5. Thermal NO against time (`choupoBatch`, scratch copies of `batch/combustion/nox01_zeldovich_postflame`: T changed,
`totalMoles` = PV/RT in KMOL, radicals of the start set to zero, 600 s; lean H2/air burnt gas, 5.6 % O2; NO in ppm of the wet gas)

| T K | 1 s | 10 s | 60 s | 600 s | ceiling | time to half the ceiling |
|---|---|---|---|---|---|---|
| 2125 | 4098 | 5127 (6 s) | | | 5127 | 0.47 s (the shipped case: 0.48 s) |
| 1800 | 24.0 | 235 | 1153 | 2083 | 2083 | 53 s |
| 1500 | 0.018 | 0.17 | 1.04 | 10.3 | 627 (hand: K 3.26e-3 x sqrt(0.656 x 0.0564)) | hours |
| 1300 | 5e-5 | 3e-4 | 1.9e-3 | 0.018 | not computed | |

### Table 6. Ammonia injection (read from the recorded `trajectory.csv` of `batch/combustion/nox02_millerbowman_denox`, nothing run:
NO 225 ppm, NH3 450 ppm, O2 1.23 %, helium, 1.1 atm, 0.1 s; mg/Nm3 by hand: NOx as NO2 x 2.053, NH3 x 0.760)

| T K | 1100 | 1150 | 1200 | 1225 | 1250 | 1275 | 1300 | 1350 | 1400 | 1500 |
|---|---|---|---|---|---|---|---|---|---|---|
| NOx ppm | 225.0 | 190.5 | 60.2 | 16.7 | 25.0 | 40.6 | 60.1 | 125.2 | 204.2 | 319.0 |
| NH3 left ppm | 450.0 | 419.0 | 275.4 | 183.0 | 40.4 | 0.3 | 0.0 | 0.0 | 0.0 | 0.0 |
| N2O ppm | 0.0 | 0.8 | 3.6 | 5.2 | 8.5 | 11.3 | 12.7 | 11.9 | 6.4 | 0.2 |

Best removal (92.6 %, 1225 K) leaves 183 ppm = 139 mg/Nm3 of ammonia; the decision's slip is below 0.5 to 8 mg/Nm3 (10.5 ppm).  Slip
under 8 needs about 1265 K or more, where NOx is 35 to 40 ppm (82 to 85 % removed).  Above 1400 K the ammonia makes NO: 319 ppm from 225.

### Table 7. Cooling the acetone gas (scratch case: `acetonePlant/constant` and one `isothermalFlash`; UNIFAC liquid, ideal gas)

| T K | P bar | acetone left kg/h | recovered % | dry gas Nm3/h | acetone mg/Nm3 | TVOC mg C/Nm3 | cooling kW |
|---|---|---|---|---|---|---|---|
| 318 | 2.634 | 461.0 | 0 | 944 | 488 545 | 314 362 | 0 |
| 293 | 2.634 | 171.4 | 62.8 | 826 | 207 593 | 130 554 | 69.6 |
| 273 | 2.634 | 63.2 | 86.3 | 783 | 80 724 | 50 498 | 99.0 |
| 253 | 2.634 | 20.0 | 95.66 | 766 | 26 122 | 16 288 | 117.7 |
| 233 | 2.634 | 5.23 | 98.86 | 760 | 6883 | 4282 | 131.8 |
| 213 | 2.634 | 1.07 | 99.77 | 759 | 1408 | 874 | 144.1 |
| 193 | 2.634 | 0.16 | 99.97 | 758 | 207 | 128 | 155.9 |
| 183 | 2.634 | 0.05 | 99.99 | 758 | 68 | 42 | 161.8 |
| 253 | 1.013 | 52.8 | 88.6 | 779 | 67 717 | 42 236 | 112.2 |
| 253 | 10.0 | 5.17 | 98.88 | 758 | 6821 | 4253 | 120.0 |
| 213 | 10.0 | 0.28 | 99.94 | 756 | 366 | 228 | 144.2 |

Hand check at 253 K: Antoine gives 2.94 kPa for acetone; over 263.4 kPa = 1.11 mol %; times the liquid's 0.86 of acetone = 0.96 %; engine
1.008 % of the dry gas.  Limit by hand: 20 mg C/Nm3 is 20/36.03 x 22.414/1000 = 12.4 ppm of acetone, 3.3 Pa at 2.63 bar; the
Antoine line reaches 3.3 Pa near 182 K, four kelvin above the freezing point of acetone.  The vapor pressures are extrapolated below
their fitted window and the engine says so; water stays "liquid" at 183 K (finding E3).

### Table 8. Washing ammonia with water (`steady/absorption/packedAbsorber02_NH3_air_water_adiabatic`, bed height and water changed)

Gas 2 kmol/h NH3 + 37.1 N2 + 0.9 water, 298 K, 1.3 bar; 0.6 m of diameter, 50 mm metal rings; mg/Nm3 on the 831.6 Nm3/h of dry nitrogen.

| height m | water kmol/h | NH3 out g/h | mg/Nm3 dry | removed % | liquid out K |
|---|---|---|---|---|---|
| inlet | | 34 062 | 40 960 | | |
| 2 | 120 | 565 | 680 | 98.340 | 305.0 |
| 3 | 120 | 77.8 | 93.6 | 99.772 | 305.3 |
| 4 (shipped) | 120 | 10.04 | 12.08 | 99.9705 | 305.4 |
| 5 | 120 | 1.26 | 1.51 | 99.9963 | 305.4 |
| 6 | 120 | 0.15 | 0.19 | 99.9995 | 305.4 |
| 4 | 200 | 0.28 | 0.33 | 99.9992 | 302.5 |
| 4 | 90, 75, 60, 40 | refused (finding E4) | | | |

Each meter divides the outlet by 7.3 to 8.0.  The limit of 2 to 10 mg/Nm3 needs 99.976 to 99.995 %: the shipped 4 m miss it by 2 mg.
The water leaves with 1.55 wt % of ammonia (34.06 kg/h in 2196 kg/h): 63 kg of water per kg, and a liquid effluent.

### Table 9. Dust and adsorption, one number each

* `steady/gas-solid/cyclone01_dust_removal` and `bagFilter01_dust`, run as shipped: 50.0 kg/h of silica in 150 kmol/h N2 = 3362 Nm3/h:
  14 870 mg/Nm3 in.  Cyclone: 82.0 %, 8.98 kg/h out, 2670 mg/Nm3, cut 2.71 um, 4904 Pa.  Bag filter: 99.933 %, 33.3 g/h, 9.90 mg/Nm3,
  2745 Pa.  The decision: below 1 to 5 mg/Nm3 (20 where no fabric or absolute filter can be used).  For 5: 99.966 %.
* `steady/separation/tsa01_co2_twin_bed`, recorded: CO2 enters at 1.00 mol % in 1 kmol/h and leaves at 9.17 mol % in 0.109 kmol/h; the
  clean gas is 89.1 % of the helium.  Nothing is destroyed: the pollutant is 9.2 times richer in a ninth of the gas.

### Read limits (Decision (EU) 2022/2427, OJ L 318, 12.12.2022; daily average or average over the sampling period)

Standard conditions: "dry gas at a temperature of 273,15 K, and a pressure of 101,3 kPa".  Reference oxygen: process furnace or heater
with indirect heating 3 dry vol %; all other sources no correction.  TVOC below 1 to 20 mg C/Nm3 (up to 30 with recovery techniques
when no CMR substance is relevant and the abatement is at least 95 %); benzene below 0.5 to 1 (not applied under about 1 g/h); toluene
below 0.5 to 1 (up to 20 when toluene is recovered with at least 95 %); dust below 1 to 5; NOx (NO + NO2 as NO2) 5 to 130 from thermal
oxidation (up to 200 with much NOx precursor), 5 to 30 from catalytic oxidation, 30 to 150 from process furnaces; CO no level, 4 to 50
indicative; ammonia 2 to 10; ammonia slip from SCR or SNCR below 0.5 to 8.  Order of the decision: BAT 9 recover (absorption,
adsorption, condensation), which "has priority over" BAT 10, send gases of sufficient calorific value to a combustion unit with heat
recovery; BAT 11 abate.  BAT 10 names adsorption to pre-concentrate gases below about 1 g/Nm3.

## The chapter, section by section

Opening: the question, with the two stream tables (HDA Purge, acetone flashGas) as the first thing the reader sees.

1. **Three gases, three first steps.**  Idea: before any abatement, ask whether the gas is product, fuel or waste; the decision ranks them
   in that order.  Example: table 1; the ammonia flash gas is 94 % product, the purge is 21 MW of fuel, the acetone gas is 461 kg/h
   of solvent in hydrogen.  Figure 1: three horizontal bars (composition by mass), each tagged with its first step and the needed
   efficiency on the pollutant.  Read: none of the three starts with a scrubber.  Not shown: fugitive leaks, tank breathing, start-up.
   Links: `effluent-treatment` (limit to efficiency; table of what the plants emit), `recycle-and-purge`.
2. **mg per normal cubic meter, dry, at a reference oxygen.**  Image first: a spoon of salt in one glass or in three; the taste
   changes, the salt does not.  Hand example with small numbers: 100 mol of dry flue gas at 0 % O2 plus 100 mol of air is 200 mol at
   10.5 %; (21 - 10.5)/21 = 0.5.  Then the purge: table 3.  Figure 2: benzene in mg/Nm3 against air ratio, two curves: as measured
   (falling: 0.40, 0.18, 0.11) and corrected to 3 % (flat at 0.4147); the mass flow 9.03 g/h written on the plot.  Read: the flat line
   is the engine's, not the formula's; the formula was derived from an air balance and it lands on it.  Rule: correct to the reference
   oxygen before comparing.  Exception: the decision corrects only furnaces; for an oxidizer the reading counts as measured, and what
   keeps dilution honest there is the mass flow (the levels do not apply under a few g/h).  Second exception: oxygen-enriched air or
   gas near 21 % (denominator near zero; the decision says the formula does not apply).  Also: dry.  The same gas wet reads 8 % lower.
3. **Burn the purge: air, temperature, carbon dioxide.**  Idea: destruction is a reaction with its own balance: air in, heat and CO2
   out.  Example: table 2 at air ratio 2.5: 2323 kmol/h of air (43 kg per kg of purge), 1287 K, 4346 kg/h of CO2, 19.4 MW recoverable
   down to 423 K.  Figure 3: flame temperature against air ratio 2 to 4, the band 1100 to 1500 K shaded, right axis dry gas flow.
   Read: more air cools and swells the gas; each step of air ratio is about 20 000 Nm3/h more to heat, move and measure.  Rule: a
   gas that burns is a fuel: burn it where its heat is wanted (20.6 MW in a furnace at 3 % O2 against 19.4 MW at air ratio 2.5).
   Exception: the furnace then carries the benzene duty, and a fuel with chlorine, sulfur or nitrogen makes HCl, SO2 or NOx (named,
   not run).  Control 1: air ratio over the six recorded runs, showing temperature, O2, CO2 %, benzene as measured and at 3 %.
   What equilibrium does NOT say: that the benzene is gone.  Equilibrium leaves 1e-114; the 99.99 % of table 3 is DECLARED.  To meet
   1 mg/Nm3 at air ratio 2.5 the oxidizer must destroy 99.945 %, and that is a matter of time, temperature and mixing which this
   engine has no kinetics for.  Links: `equilibrium-landscapes`, `utilities-heat-quality` (what 19 MW at 1287 K is worth).
4. **Burn a lean vent: the fuel is yours.**  Idea: below a few g/Nm3 the vent does not heat itself; the oxidizer burns bought fuel to
   heat air.  Example: table 4: 22 K of rise per g/Nm3; at 1 g/Nm3, 21 kg of methane and 60 kg of CO2 per kg of acetone destroyed.
   Figure 4: heat needed to hold 1073 K against concentration, the run points, and the same line for 70 and 95 % of heat returned,
   with the three zero crossings (39.4, 11.8, 1.97 g/Nm3).  Read: where each line meets zero the vent pays for itself.  Rule: burn
   what burns.  Exception: a dilute vent; concentrate it first.  One number: `tsa01` makes the gas 9.2 times richer in a ninth of the
   volume; the decision names exactly this below 1 g/Nm3.  Safety limit, named and linked (`process-safety`): the vent must stay far
   below its flammability limit, so "more concentrated" has a ceiling; no number is quoted unless the builder reads one.
   Links: `breakthrough`, `adsorbent-selection`, `adsorption-operation`.
5. **NOx made: a ceiling and a clock.**  Idea: equilibrium says how much NO could form, kinetics say how much does in the time given.
   Example: tables 2 and 5: at 1287 K the ceiling is 327 ppm (671 mg/Nm3, five times the upper level of 130), and one second at
   1300 K makes 5e-5 ppm; at 2125 K one second makes 80 % of the ceiling.  Figure 5: log NO against temperature 1300 to 2125 K: the
   ceiling curve and the points after 1 s and 10 s.  Read: the gap is six orders at 1300 K and closes at 2100 K.  Rule: keep the gas
   cool and the time short.  Exception: the flame front is hot whatever the mean is; and nitrogen in the fuel does not need heat.
   Limits, plainly: the kinetic pool is lean hydrogen/air gas, not this flue gas; neither number is the oxidizer's emission.
   Links: `stiff-chemistry`, `methane-assembly`, `approach-to-equilibrium`.
6. **NOx unmade: the window of ammonia and the slip.**  Idea: ammonia removes NO only between two temperatures, and the best removal
   is not the best stack.  Example: table 6: 92.6 % at 1225 K with 139 mg/Nm3 of ammonia left; 82 % at 1275 K with 0.2.  Figure 6:
   NOx and NH3 left against temperature (two lines, one axis in ppm), the slip limit as a horizontal band, N2O as a thin third line.
   Read: the two curves cross; the admissible window is the 25 K to the right of the minimum.  Rule: inject near 1250 K.  Exception:
   25 K too cold and the ammonia leaves; 150 K too hot and it burns to NO (319 ppm from 225).  Control 2: temperature over the 17
   recorded vessels.  Limits: helium carrier, 0.1 s, the paper's conditions (Miller and Bowman 1989), not the purge's flue gas.
7. **Condense a solvent: the last percent is the coldest.**  Idea: a condenser leaves the vapor pressure behind.  Hand image: the
   gas leaves saturated at the coldest wall.  Example: table 7: 293 K recovers 63 %, 253 K 95.7 %, 193 K 99.97 %, and 128 mg C/Nm3
   still remain against 20.  Figure 7: TVOC (log) against temperature for 1, 2.63 and 10 bar, the 20 and 30 mg lines, cooling duty
   on a second axis.  Read: ten kelvin buy a factor of 2; pressure buys a factor of 4 from 2.6 to 10 bar; the limit sits below the
   freezing point of acetone.  Rule: condense for RECOVERY (290 kg/h back for 70 kW at 293 K).  Exception: it never finishes the job;
   and water freezes on the tubes below 273 K (not modeled).  Cold costs work: 144 kW at 213 K is at least 144 (298/213 - 1) = 57 kW
   of shaft work (stated Carnot arithmetic).  What is left is hydrogen with 1 kg/h of acetone: a fuel again (section 3).
   Links: `utilities-heat-quality`, `heat-pump-cycle`, `condensing-through-air` (why a condenser full of light gas is large).
8. **Wash it: every meter divides by eight.**  Idea: a packed bed removes a fixed FRACTION per meter, so limits in mg are reached
   by height.  Example: table 8: 40 960 mg/Nm3 in; 4 m give 12.1, 5 m give 1.5; the level is 2 to 10.  Figure 8: outlet (log)
   against height, straight line, the band 2 to 10 shaded; one point at 200 kmol/h of water.  Read: the straight line is the
   transfer unit (link); the last 2 mg cost a quarter more bed.  Rule: a soluble gas, water, enough height.  Exception: the
   scrubber makes 2.2 t/h of water with 1.55 % of ammonia, the stream the sister chapter strips: together they are a loop unless
   the ammonia is USED (the decision's BAT 15: recover and reuse).  An acid makes the back-pressure zero and a salt instead: link
   `reactive-absorption`.  Links: `transfer-unit`, `packing-correlations`, `kremser`, `effluent-treatment`.
9. **Dust, the stack, and the two trains.**  Dust, one number: the shipped bag filter takes 99.933 % and still leaves 9.9 mg/Nm3;
   the cyclone before it leaves 2670.  Limits in mg make "99.9 %" meaningless without the inlet (link `cyclones`, whose last section
   is this filter).  Then the decision table of the chapter, all from the runs.  HDA purge: burn as fuel; 43 kg of air and 2.76 kg
   of CO2 per kg of gas; benzene 0.18 mg/Nm3 IF 99.99 % is destroyed; NOx between 0 and 671 mg/Nm3, unknown.  Acetone gas: condense
   at 253 K (95.7 %, 118 kW of cold, 441 kg/h back), then burn the hydrogen.  Ammonia air: 5 m of rings, 63 kg of water per kg.
   Figure 9: both trains as drawings with the side stream of each step drawn downward (CO2 and NOx; condensate; ammonia water;
   dust).  What is left goes up: link `stack-dispersion`.  Limits of the chapter: equilibrium combustion, declared destruction, no
   NOx of the real burner, no solvent isotherm, no frost, no catalytic oxidizer, no biofilter, no SCR catalyst, no odor, no price.

## Worked examples (8)

1 From kg/h to mg/Nm3 dry for the purge and the acetone gas (section 1).  2 The correction from an air balance, small numbers, then
the purge at three air ratios (2).  3 Air, CO2 and a hand heat balance of the flame at air ratio 3 against the run (3).  4 Destruction
needed for 1 mg/Nm3 of benzene at air ratio 2.5 and 4, and why the second is not better (2, 3).  5 Fuel per kg at 1 g/Nm3 and the
self-sustaining concentration with 95 % of heat returned (4).  6 Equilibrium NO at 1000 K by hand against the run (5).  7 The
temperature at which acetone would meet 20 mg C/Nm3 (7).  8 Bed height for 10 and for 2 mg/Nm3 from the slope of table 8 (8).

## Problems (4, with solutions from the tables)

P1. A stack reads 60 ppm of NO at 13.1 % O2, dry.  In mg/Nm3 as NO2, as measured and at 3 % (123; x 18/7.9 = 281).  Which level
applies if the unit is an oxidizer, which if a furnace (130 as measured: passes; 150 at 3 %: fails).  P2. The lean vent has 5 g/Nm3 and
the exchanger returns 80 %: heat still needed for 22 414 Nm3/h (0.2 x 6717 - 852 = 491 kW) and the methane (2.2 kmol/h).  P3. The
condenser runs at 233 K, 2.63 bar: kg/h back, mg C/Nm3 left, least shaft work for 131.8 kW (455.8; 4282; 36.8 kW); what follows it.
P4. Ammonia injection at 1250 K instead of 1275 K: NOx and slip in mg/Nm3 (51 and 31 against 83 and 0.2); which one meets both
130 and 8 (only 1275 K).

## Quiz (7; right answer first, then why each wrong one tempts)

1. Twice the air in an oxidizer changes the benzene: in mg/Nm3 only.  ("in g/h": dilution removes nothing; "not at all": the reading halves.)
2. The reference oxygen exists to: undo dilution by air.  ("to account for unburnt fuel"; "to convert wet to dry": that is a separate step.)
3. Equilibrium NO at 1287 K is 327 ppm; in one second the gas makes: almost none.  ("327": a ceiling is not a rate; "more": nothing exceeds it.)
4. Ammonia injected 150 K above the window: makes NO.  ("removes more": hotter is faster, but the other way; "slips": slip is the cold side.)
5. A condenser at 253 K recovers 95.7 % of the acetone; the gas then: fails the limit by a factor of 800.  ("passes: 95 % is the
   abatement in the footnote", a condition and not the limit; "is clean": percent is not mg.)
6. The scrubber's ammonia is now: in 2.2 t/h of water.  ("destroyed"; "in the packing".)
7. A vent with 1 g/Nm3 of solvent is best: concentrated, then burnt.  ("burnt as it is": 21 kg of fuel per kg; "condensed": even at 213 K the
   saturated gas of table 7 still holds 1.4 g/Nm3.)

## Tool, title, place

Tool id `gas-emissions`, title "Gas emissions".  Tree: second chapter of the node the sister creates (`effluents-emissions`, "Effluents
and emissions", under branch 6 after `energy-integration`).  Why there: the decision is about the whole plant (recover, use as fuel
or abate, and what each makes).  `seeAlso`: `reactive-absorption`, `cyclones`, `stack-dispersion`, `stiff-chemistry`, `breakthrough`,
`utilities-heat-quality`, `overpressure`.  No existing chapter teaches excess air, flame temperature or mg/Nm3 (grep of the lessons).

## Recorder plan (`bin/curate/c206_gas_rows.py`, `--check`, registered in `generated_artefacts.py`; about 55 runs, under two minutes)

* Reads `converged/` of `hda`, `acetonePlant`, `ammoniaPEQ_baseCase/converged/MAIN` (table 1); `trajectory.csv` of `nox02` (table 6);
  `converged/` of `tsa01`.  No run.
* Writes temporary cases from `gibbs05_adiabatic_flame` (new `0/feed`, a `0/flueGas` seed, species list, `components`; the
  `propertyManifest` removed): 6 adiabatic (air ratio 2 to 4), 4 isothermal with NO, 2 for the heat (423.15 K at 1.15 and 2.5), 1
  methane; 3 `conversionReactor` runs with a written `constant/reactions` (table 3); 10 lean-vent runs.  Never a feed species at
  zero or 1e-12 (finding E6): the air-only point of table 4 is extrapolated, stated.
* 4 `choupoBatch` runs from `nox01` (T, `totalMoles` in kmol = P V/(R T)/1000, radicals zeroed, endTime 600 s, 600 prints).
  The ceilings by an isothermal Gibbs run of the same pool, not by hand.
* 11 flashes written from `acetonePlant/constant` (one `isothermalFlash`, three seeds in `0/`); 6 runs of `packedAbsorber02`;
  `cyclone01` and `bagFilter01` as shipped.  `--check` re-runs air ratio 2.5, the three of table 3, 253 K, 4 m and 1500 K.
* Units helper in the recorder, tested: mg/Nm3 dry = kmol/h x M x 1e6/(22.414 x dry kmol/h); the page states the 22.414.

## Theory Guide section (label `sec:gas-emissions-stack`)

Standard conditions and the dry basis; the oxygen correction derived from the air balance (with the term NO takes); adiabatic Gibbs
reactor (`src/unitOperations/reactor/GibbsReactor.cpp:579`, outer Newton on T; the refusal of a condensate at `:743`); declared
extents (`ConversionReactor.cpp:198`, `:385`); the heat-capacity window (`src/thermo/heatCapacity/PolynomialCp.cpp:311`); the
isothermal flash as a condenser (`src/unitOperations/flash/IsothermalFlash.cpp`); the packed bed's fraction per meter
(`src/unitOperations/separation/packed/PackedAbsorber.cpp`, lines by the builder); bag filter (`separation/BagFilter.cpp:67`, `:171`);
self-sustaining concentration with heat return; Carnot work of cold.  Sources: Decision (EU) 2022/2427 (read); Miller and Bowman
1989, doi 10.1016/0360-1285(89)90017-8 (matched at Crossref today; read by the case's author); Glarborg et al. 2018 (already in
`lessonReferences.json`); Billet and Schultes 1999 and Shepherd and Lapple 1939 (already there).  No other source is needed.

## Risks

* A reader takes 0.18 mg/Nm3 of benzene for a prediction: "declared 99.99 %" sits in the caption and the control.
* Section 5 is misread as "an oxidizer makes no NOx": both bounds are drawn in one figure and the text says neither is the answer.
* The oxidizer-without-correction rule invites "then dilute": the mass-flow thresholds are quoted beside it; the builder re-opens the decision.
* Sections 8 and 9 could drift into a table of units: one number each, then links.
* Textbook values I used only as second routes and did NOT read: Gibbs energy of NO, Antoine of acetone.  The page shows the runs.

## Engine findings (nothing fixed)

* E1. Adiabatic flame of the HDA purge at air ratio 1.2: 2227 K, 6961 ppm of NO.  The run announces that every heat capacity is
  extrapolated over 727 K above its 1500 K window, and returns the number.  Near-stoichiometric flames cannot be taught from the
  catalogue records, while the batch combustion cases carry their own NASA-9 data for the same species: two heat capacities of one
  substance live in the tree (not measured here how far apart they are below 1500 K).
* E2. No unit and no report prints a concentration in mg/Nm3, dry or at a reference oxygen; all of it is recorder arithmetic.
* E3. `isothermalFlash` at 183 to 253 K returns water and acetone as a liquid with no word about ice (water 1.128 kmol/h "liquid"
  at 183 K; acetone freezes at 178 K); only the vapor-pressure extrapolation is announced.
* E4. `packedAbsorber02` with 90, 75, 60 or 40 kmol/h of water is refused: the case's ammonia diffusivity is declared for 278.15 to
  308.15 K and the bed reaches 308.2 to 308.9 K inside, while its outlet at 120 kmol/h is 305.4 K.  An honest refusal, 0.1 to 0.8 K
  outside, that stops the study of the water rate at the interesting end.
* E5. `acetonePlant` absorber takes 9.7 % of the acetone (known: `acetone05`), so the plant's `offgas` shows 417 kg/h of a loss
  that the real plant does not have; the sister chapter's table 1 lists it.
* E6. A `gibbsReactor` feed with 1e-12 kmol/h of acetone in 1000 kmol/h of air ends "RUN NOT CONVERGED: the ELEMENT balance ...
  element H" (exit code 2): the relative band is applied to an element that is all but absent.
* E7. `bagFilter` efficiency rests on library defaults (`penetration0` 0.02); no adsorbent record holds a solvent isotherm; the
  `nox01` holdup takes `totalMoles` in kmol with no unit written (a mol value runs silently at 1000 atm; it happened to me).

## What the build changed (2026-12-25)

The chapter follows these where they differ from the text above.

* Section 3 opens with the destruction that the level asks for (99.945 % at 2.5 times the air), beside two temperatures read in the oxidizer chapter of the EPA cost manual (1350 degF for 99.99 % of benzene in 1 s,
  calculated; 1600 degF and 0.75 s for 98 % in the field).  The 99.99 % of the runs is marked as declared wherever a residue is shown.
* The explosive limit has a number after all: 2.5 % by volume (NIOSH), 64.8 g/Nm3; the quarter of it is the usual ceiling of the EPA manual.  The vent that burns without help, 39.4 g/Nm3, lies ABOVE that quarter, 16.2.  So a safe vent of acetone
  in air never carries itself without an exchanger (59 % of the heat at least).
* 20 mg of carbon at 2.63 bar is reached at 177 K, not at 182 K, and acetone freezes at 178 K.  At 10 bar it is 188 K.
* Ice: "water freezes on the tubes below 273 K" is not strict for this gas.  Water is 12 mol % of a condensate that is 84 % acetone, and its partial pressure stays below the vapor pressure of ice (ratio 0.43 at 273 K, 0.49 at 253 K, 0.96 at 183 K).
  The figure shades the range and says that the runs do not know ice; Example 8 gives the ratio; a wall that meets wet gas before the acetone condenses does freeze.
* Ammonia is part of the dry gas: the scrubber's inlet is 38 864 mg/Nm3, not 40 960.  The outlets do not move.
* The gas of `ammoniaPEQ_baseCase` and the vessels of `nox02` are read from tracked goldens, because `converged/` and `trajectory.csv` are not tracked.  Vessels below 1100 K are left out of the figure: nothing happens there.
* The clock table gained the half times; "one second gives 80 % of the ceiling at 2125 K" stands.
* Eleven worked examples instead of eight.  The furnace at 3 % oxygen is given as heat between 25 and 150 degC only.
