# C1065: absorption with chemical reaction in a packed column, solved in space

Status: design, 2026-12-24, measured on the built engine of the tree (branch claude/choupo-simulator-new-session-s494v2).
Amended 2026-12-26 (C677): the unit now writes filmProfile.csv, so section 3 draws the concentration (finding 3 below is history), and a section on Ha about 1
(packedAbsorber08_liquid_reaction, illustrative constant) stands before the last one.
EduTools only; no engine change, no shipped case change. About 70 engine runs made, all in scratch copies
(/tmp/claude-0/s/399902235431/scratchpad/c1065.rciG/, scripts `var.py`, `tvar.py`, `an.py`, `runT.sh` there).
Tool id `reactive-absorption`, title "Reactive absorption", node `absorption-extraction`, after `packing-correlations`.

## The engineering question

A 3 m tower of 25 mm metal rings must take carbon dioxide out of nitrogen (1 mol %, 10 kmol/h, 1 atm, 25 degC).
Washed with 0.5 kg/s of water it takes 0.6 % of the CO2. Washed with the same flow of 0.5 mol/kg caustic soda it takes 45 %.
CO2 dissolves 10 % WORSE in that caustic soda than in water. What did the hydroxide change, and how much bed or
hydroxide does 90 % cost?

The answer has two parts, and the chapter keeps them apart: (1) the hydroxide empties the bulk liquid of free CO2
(capacity: the water leaves saturated, the caustic never does); (2) it reacts inside the film and steepens the
profile there (rate: 12 times the physical flux). Part 1 alone gives 5.2 %; part 2 brings 45 %.

## Bad news first (what in the brief is wrong or cannot be done)

1. "The other takes almost all" is false for the shipped tower: 44.8 %. 90 % needs 12 m at 0.5 mol/kg (90.4 %)
   or 6 m at 2 mol/kg (88.7 %). The opening uses the true 0.6 % against 45 % and makes 90 % the design target.
2. The water tower is not a slow-film story. It is pinched: recovery 0.617 % equals L/(mV) = 9.992/1627 = 0.614 %;
   the water leaves saturated and 12 m of bed give the same 0.617 %. The brief's question mixes capacity and rate.
3. The film's concentration profile cannot be shown from the engine: the film solver holds it
   (`ElectrolyteFilmSolution::s`, `nodes`, ElectrolyteFilm.H:137) and no unit or operation writes it. With zero physics in
   TypeScript the page draws only what is printed: the interface and bulk values, the two end slopes (flux/D), and the
   reaction depth as a ratio. Section 3 is designed around that.
4. The derivation of E, Ha, E_i and the van Krevelen-Hoftijzer approximation already has a home:
   `one-flux-many-units` steps 7 and 8 (with the bench of the linear film). `stages-to-hardware` step 9 already shows the
   Ha and E range of packedAbsorber05. This chapter derives nothing again; it uses them on a column and links.
5. The twelve measured runs are in the tree only as END values (recovery, outlet y, the paper's mass-balance closure,
   in the READMEs). The measured profiles of NaOH and temperature along the bed are not in the tree and the paper is not
   on this machine (~/Choupo-Literature absent in this session). So the cause of the overshoot can be BOUNDED by
   sensitivity runs, not identified. The page must say so.
6. No shipped case uses the amine film (the record `Aboudheir2003-CO2-MEA` is in data/standards/assets, read by no
   tutorial). A whole MEA absorber does run in a scratch copy assembled from shipped parts: 43.99 %, the Theory Guide's number.
7. `chemical-competition` is an economics chapter (cost curve, marginal producer); it is not a neighbor.
8. A tower in which the hydroxide runs out cannot be shown: the engine refuses it (finding 5). Depletion IS reached
   short of that, in shipped cases: bottom cell of T7 (E 4.10, Ha 6.89) and T8 (E 2.92, Ha 3.86).

## Measured (every row a run of this session; base = copy of packedAbsorber05_CO2_NaOH_reactive)

Command for a base variant: `python3 var.py <name> m=<mol/kg> yco2=<y> water=<kmol/h> Z=<m> seg=<even> iface=<word>`
(copies the case, rewrites 0/gasIn, 0/liquidIn and three words of flowsheetDict, runs /home/user/choupo/choupoSolve).
Carbonate impurity kept at 1 % of the sodium; molality kept when the liquid rate changes.

Shipped case rerun (7.4 s): recovery 44.803 %, y 0.010000 to 0.0055446, N_OG 0.590, H_OG 5.087 m, E 11.517 to 12.196,
Ha 11.591 to 12.237, Da_b >= 1.187e4, pH 13.531 to 13.478, 6 outer passes. Equal to the README.

Top cell, read or derived from reports/unitOperations/scrubber/profile.csv (row 1):

| quantity | value | route |
|---|---|---|
| a_e | 89.85 m2/m3 (packing 223.5) | column ae_CO2 |
| k_y, k_G | 1.8027 mol/(m2 s), 0.04434 m/s | column ky_CO2; k_G = k_y R T/P |
| k_f | 10 222 m3/(kmol s) | column kf; by hand 10^(11.916 - 2382/298.15) = 8447, times 10^0.083 (Na+, OH-, CO3--) = 10 220 |
| k_L | 2.507e-4 m/s | NOT printed; k_L = D a_e Da_b/(h_L Ha^2), D = 1.925e-9 m2/s |
| film thickness D/k_L | 7.68 um | arithmetic |
| c_OH, k' = k_f c_OH | 478 mol/m3, 4890 1/s | k' = Ha^2 k_L^2/D |
| reaction depth sqrt(D/k') | 0.63 um (film/Ha) | arithmetic |
| J0 | 4.9368e-4 mol/(m2 s) | column J0 |
| c_I = J0/(E k_L) | 0.1614 mol/m3 at p_I 535.6 Pa | arithmetic (circular through k_L) |
| gas share of the resistance (y - y_I)/y | 4.9 % | box-mean y 5.5868e-3, y_I 5.3145e-3 |
| E_i = 1 + D_OH c_OH/(2 D c_I) | 4057 (bottom cell 2041) | hand, D_OH 5.27e-9 (species record) |

Hand checks. (a) Gas film: k_y (y - y_I)/(1 - y) = 1.8027 x 2.7237e-4 x 1.0055 = 4.93684e-4 against the engine's
4.93684e-4 (six digits). (b) Declared Hatta estimate: `choupoProps` on a copy of `props/reactor/reactiveFilm01_testB`
with D_A 1.925e-9, kL 2.50735e-4, kG 0.04458, kprime 4890.2, mc 1.33834, CGb 0.22714, Cb 0: Ha 12.2367, E 12.2367,
J0 4.9526e-4, +0.32 % on the solved electrolyte film (E 12.196). (c) E k_L = 3.058e-3 m/s against sqrt(k' D) = 3.068e-3.
(d) Column closure, reports/streams/streamTable.csv: CO2 lost by the gas 0.0448029 kmol/h; CO3-- 0.00899857 to 0.0537932
(+0.0447947), HCO3- +0.0000082, sum 0.0448029; OH- 0.882001 to 0.792404, lost 0.0895975 = 2 x 0.0447947 + 0.0000082.

The ladder (same tower, same flows):

| liquid, film | 3 m | 6 m | 12 m | 24 m | H_OG, m |
|---|---|---|---|---|---|
| water (package of packedAbsorber01, `molecularHenry`) | 0.617 % | | 0.617 % | | 52 (meaningless: pinched) |
| 0.5 mol/kg NaOH, no reaction in the film (`speciatedBulk`) | 5.18 % | 10.08 % | 19.05 % | | 57 |
| 0.5 mol/kg NaOH, reactive film | 44.80 % | 69.19 % | 90.43 % | 99.10 % | 5.1 |
| 2 mol/kg NaOH, reactive film | 66.36 % | 88.67 % | 98.72 % | | 2.8 |
| gas film alone (k_y a_e A_T Z/V = 12.36) | 99.9996 % | | | | 0.243 |

1 m at 0.5 mol/kg: 18.18 %. 1 mol/kg, 6 m: 80.46 %. Henry: water 2963 Pa m3/mol (m = 1627 at 100 784 Pa);
0.5 mol/kg NaOH 3.2406e6 Pa kg/mol against water's 2.954e6 (pStar/m_free columns): 10 % less soluble.

Hydroxide sweep, 3 m:

| NaOH, mol/kg | recovery % | E (top to bottom) | Ha | H_OG, m | note |
|---|---|---|---|---|---|
| 1e-4 (case 95), 3e-4, 1e-3, 3e-3 | refused | | 0.155, 0.27, 0.29, 0.29 | | Da_b 2.1, 6.6, 7.3, 7.7 (< 10) |
| 0.01 | 7.76 | 1.70 to 1.14 | 1.59 to 0.65 | 37.5 | OH 9.6 to 1.6 mol/m3: 86 % used |
| 0.03 | 12.79 | 2.74 to 2.06 | 2.76 to 2.01 | 22.1 | |
| 0.1 | 23.09 | 5.06 to 4.36 | 5.11 to 4.41 | 11.5 | |
| 0.2 | 31.41 | 7.31 to 6.62 | 7.36 to 6.68 | 8.02 | |
| 0.5 | 44.80 | 12.20 to 11.52 | 12.24 to 11.59 | 5.09 | |
| 1 | 55.91 | 18.73 to 18.04 | 18.75 to 18.12 | 3.69 | |
| 2 | 66.36 | 30.85 to 30.11 | 30.84 to 30.17 | 2.77 | |
| 4 | 73.85 | 57.15 to 56.24 | 57.00 to 56.20 | 2.25 | outside "dilute" (finding 4) |

Liquid rate at 0.5 mol/kg (x0.25, 0.5, 1, 2): recovery 27.82, 35.75, 44.80, 54.80 %; a_e 51.6, -, 89.8, 118.6 m2/m3;
k_L 1.945e-4, -, 2.507e-4, 2.848e-4 m/s; E k_L 3.046e-3, -, 3.058e-3, 3.062e-3 m/s (constant: the flux per area forgets k_L).
Rich gas: 10 % CO2, 0.5 mol/kg: 35.46 % (E 11.61 to 5.12, Ha 12.17 to 5.44, OH 474 to 97 mol/m3, E_i 334 to 46);
same without film reaction 5.20 %; 10 % CO2, 2 mol/kg: 63.46 %; 5 % CO2, 0.2 mol/kg: 25.73 % (E 7.04 to 3.72);
20 % CO2, 0.5 mol/kg: REFUSED at cell 13 of 20 (Ha 0.305, Da_b 8.26): 2 kmol/h of CO2 need 4 of NaOH, 0.9 are fed.
Grid: 80 cells give 44.803 % (40 cells 44.803 %).

The twelve measured runs (`runT.sh`: each shipped case copied and run; 16 to 69 s each):

| run | measured % | model % | dev. | top cell E / Ha | bottom cell E / Ha | bottom pH | gas share, flux-weighted |
|---|---|---|---|---|---|---|---|
| T1 | 75.6 | 89.76 | +14.2 | 44.1 / 44.8 | 10.88 / 13.26 | 12.82 | 0.23 |
| T4 | 89.4 | 96.65 | +7.2 | 48.4 / 48.5 | 9.51 / 11.82 | 12.59 | 0.24 |
| T7 | 93.0 | 97.88 | +4.9 | 113.7 / 113.1 | 4.10 / 6.89 | 11.72 | 0.30 |
| T8 | 92.5 | 98.03 | +5.5 | 140.0 / 138.8 | 2.92 / 3.86 | 11.12 | 0.30 |
| T9 | 95.5 | 99.19 | +3.7 | 94.7 / 94.2 | 27.5 / 33.0 | 13.29 | 0.32 |
| T10 | 90.0 | 98.54 | +8.5 | 74.0 / 73.9 | 17.1 / 21.3 | 13.03 | 0.29 |
| T11 | 100.0 | 99.94 | -0.06 | 80.7 / 80.3 | 18.7 / 22.9 | 12.87 | 0.31 |
| T12 | 100.0 | 99.97 | -0.03 | 94.9 / 94.3 | 43.4 / 48.5 | 13.51 | 0.36 |

T2, T3, T5 refused (Ha 0.611, 0.511, 0.757; Da_b 5.89, 4.12, 9.03 at the last cells); T6 stops (W against A J0 2e-6 after
40 passes). AAD 5.5 points over eight, as the README says. T7 along the bed (`an.py`, D 1.94e-9): c_OH 1837 to 7.9 mol/m3,
Ha 113 to 6.9, E 113.7 to 4.10; at the bottom cell E_i by hand 4.3 and the van Krevelen-Hoftijzer value 3.46; at
z = 3.99 m Ha 21.6, E 16.2, E_i 36.7, approximation 16.3. Gas share of the resistance in T7: 0.46 at the top, 0.045 near the bottom.
k_L 7.0e-5 m/s (film 28 um), a_e 183 m2/m3.

What would explain T1 (`tvar.py`; bed height scaled = effective area scaled, exact in this model apart from pressure drop):

| change to the T1 case | model recovery % (measured 75.6) |
|---|---|
| as shipped | 89.76 |
| area x 0.8 / 0.6 / 0.5 / 0.4 | 84.08 / 75.31 / 69.23 / 61.55 |
| rate constant of the 1976 form (A 11.895) | 89.36 |
| rate constant x 10^-0.233 (the worst row of the record's own table) | 84.83 |
| rate constant x 10^+0.233 | 93.43 |

Same proxy on three more runs (interpolated on -ln(1 - recovery)): T4 0.6 gives 86.55, 0.5 gives 81.35, needs 0.67;
T9 0.6 gives 93.41, 0.5 gives 89.36, needs 0.68; T10 0.6 gives 91.05, 0.5 gives 86.48, needs 0.57; T1 needs 0.60.
So: the kinetic scatter alone cannot reach T1; an area (or any factor multiplying the flux everywhere) of 0.57 to 0.68
of Onda's would reach all four. That is a bound, not a cause: the gas-film coefficient (a quarter to a third of the
resistance), the isothermal mean temperature, and the choice of NaOH "measured at z' = 0" (0.75 where the feed column says 1.2)
are not separable with end values. The paper's own closures are -5.7 to +3.1 %.

MEA (scratch: constant/ of props/electrolyte/mea01_austgen1989 plus N2.dat, N2-dissolution.dat, the two asset records and the
transport block of case 05 with a declared amine D 1e-9 m2/s; 20 cells, 313.15 K, 3 % CO2, 50/6.32/1.264 kmol/h
water/MEA/CO2): recovery 43.989 %, E 35.22 to 37.74, Ha 35.84 to 38.10, 40.7 s.

## Sections

1. **One tower, two liquids.** Idea: the opening numbers, and the fact that solubility is not the reason (Henry 10 % worse).
   Example 1: water leaves at x 6.17e-6, the equilibrium with the inlet gas is 0.01/1627 = 6.15e-6: saturated; four times the bed
   changes nothing. Figure 1: bars of recovery for the five rows of the ladder at 3 m (log axis from 0.1 to 100 %).
   Read: two gaps, 0.6 to 5.2 (capacity) and 5.2 to 45 (rate); a third, 45 to 99.9996, still open. Links: `phase-contact`
   (minimum solvent, the pinch), `kremser` (absorption factor).
2. **Where the resistance sits.** Idea: two films in series; with E = 1 the liquid film holds 99.6 % of it, with the
   reaction 95 %, so the reaction has 12 times less to fight but still fights the liquid. Example 2: the top cell by
   hand, y 5.587e-3 in the gas, 5.314e-3 at the interface: 4.9 % of the drop in the gas. Figure 2: the two films of the top cell
   to scale in resistance (a bar split gas/liquid) for E = 1 (gas 0.4 %), the shipped tower (4.9 %), 4 mol/kg (10.6 %), and the top of T7 (46 %).
   Link: `one-flux-many-units` (overall coefficient, step on two films), `diffusion-and-films` (what a film thickness is).
3. **Inside eight micrometers.** Idea: the film is 7.7 um thick; CO2 lives 0.2 ms (1/k') and gets 0.63 um before it meets
   a hydroxide; the slope at the interface is 12 times steeper. Example 3: time to cross the film delta^2/D = 31 ms against
   0.2 ms: the ratio is Ha^2 = 150. Figure 3: the film drawn to scale with what the engine prints: c_I 0.161 mol/m3 at the
   interface, zero at the bulk, the tangent of the physical film (flux k_L c_I = 4.05e-5) and of the reacting film
   (4.94e-4), the reaction depth marked. It does NOT draw the curve between (finding 2). Link: `one-flux-many-units` step 7
   for the curve and its derivation.
4. **The Hatta number of this tower, by hand.** Idea: Ha from four numbers; E equals Ha when the hydroxide is plentiful.
   Example 4: k_f from the record's law (8447 times 1.21 = 10 220 m3/(kmol s)), k' 4890 1/s, sqrt(k' D) 3.07e-3 m/s,
   Ha 12.24; engine E 12.196; the declared estimate (props operation `reactiveFilm`) +0.32 % in flux. Consequence, measured:
   E k_L is 3.05e-3 m/s at three liquid rates, so k_L drops out and the liquid rate acts only through the wetted area
   (51.6 to 118.6 m2/m3). Figure 4: E against Ha for every recorded cell (sweep and T runs, log-log) with the diagonal.
5. **When the hydroxide runs out.** Idea: the second limit; hydroxide must diffuse to meet the CO2, E_i = 1 + D_B c_B/(2 D_A c_Ai).
   Example 5: bottom cell of T7: Ha 6.89 but E 4.10, E_i 4.3; top cell E_i 49 000 and E = Ha. The points that fall off the
   diagonal of Figure 4 are these cells. Example 6: the rich-gas run, E 11.6 at the top, 5.1 at the bottom, 79 % of the
   hydroxide spent. Figure 5: along T7's bed, c_OH, Ha, E and E_i (log axis) against height.
6. **The column in space.** Idea: gas, hydroxide and enhancement along the height; closure. Example 7: carbonate formed
   0.0447947 + bicarbonate 0.0000082 = 0.0448029 kmol/h = CO2 lost by the gas; hydroxide lost = twice that. Figure 6: y, pH or
   c_OH and E against z for the shipped tower and the rich-gas run, two panels. Control 1: selector of the hydroxide
   molality (the nine recorded runs; the refused ones show the refusal text). Link: `equilibrium-or-rate-based`, `transfer-unit`.
7. **What 90 % costs.** Idea: height, hydroxide, or both; the returns fall. Example 8: H_OG 5.1 m gives 11.8 m for 90 %
   (run: 12 m, 90.4 %); without film reaction H_OG 57 m gives 131 m. Four times the hydroxide (0.5 to 2) halves H_OG
   (5.09 to 2.77), not more, because k_f rises (E 12.2 to 30.9) while CO2 dissolves worse and the gas film takes more.
   Figure 7: recovery against height, four curves (ladder rows); inset H_OG against molality. Link: `packing-correlations`
   (the area law is the largest uncertainty), `stages-to-hardware`.
8. **Beside twelve measured runs.** Idea: honest comparison. The table above; always too high where a number exists;
   what one factor on the flux would explain (0.57 to 0.68) and what kinetics cannot; what the end values cannot separate.
   Figure 8: parity plot, eight points, T1 with its two bands (kinetics 84.8 to 93.4, area 0.6 at 75.3); the four runs without
   a number listed under it with their refusal. Control 2: run selector (profiles of the eight). Not an anchor.
9. **When the reaction does not help, and what the engine refuses.** Three cases: gas film in control (top of T7: 46 %; the
   bound is 99.9996 % whatever the liquid); too slow for the film (Ha < 3) with too little holdup (Da_b < 10): refused,
   case 95 and four runs here; hydroxide exhausted in the bed: refused (20 % CO2 run, T2, T3, T5). Then one paragraph and one
   row on another reagent: 30 wt % MEA, E 35 to 38, 44 % in the same tower, with its two announced hypotheses. Limits: isothermal
   (1.2 kW removed, not priced), film theory, bulk at equilibrium, dilute-liquid properties, one packing law.

## Problems (with solutions from recorded runs) and quiz

P1. From the top-cell table compute Ha, the film thickness and the gas share. (12.24; 7.7 um; 4.9 %.)
P2. The tower must reach 90 % at 2 mol/kg. Height? (H_OG 2.77 m, N_OG 2.30: 6.4 m; recorded 6 m gives 88.7 %.)
P3. Halve the liquid rate at 0.5 mol/kg. Does the flux per area change? The recovery? (E k_L unchanged within 0.5 %;
    recovery 44.8 to 35.7 % through the area.)
P4. In T7's bottom cell Ha is 6.9 and E is 4.1. Compute E_i from c_OH 7.9 and c_I 3.27 mol/m3 and say which limit rules. (4.3; instantaneous.)
Quiz (7): why water takes 0.6 % (pinch; tempting: slow film); solubility in caustic (worse; tempting: better);
where the reaction happens at Ha 12 (first 0.6 um; tempting: bulk); what doubling k_L does at Ha 12 (nothing per area;
tempting: doubles); what E < Ha at the bottom means (hydroxide short; tempting: reaction slow); the largest recovery the
gas film allows (99.9996 %; tempting: 100 % always reachable by more hydroxide at fixed height); what the model's +14 points
on T1 prove (nothing about one cause; tempting: the kinetics are wrong).

## Recorder plan

`bin/curate/c1065_reactive_rows.py` (with `--check` on a sample; registered in `generated_artefacts.py`): 34 variants of
case 05 written into a temporary folder (ladder 9, molality 9 + 3 refusals, liquid rate 3, rich gas 5, grid 1, water on
the package of packedAbsorber01 2: its 0/gasOut and 0/liquidOut must be rewritten without NaOH), the 12 shipped T cases as they
are, 13 T variants (height, rate constant), one `choupoProps` run of the linear film, one MEA assembly. Measured wall on a
loaded machine: 2 to 70 s each, about 17 min in one lane. Rows keep per cell: z, y, y_I, pH, E, Ha, Da_b, a_e, J0, k_f and the
derived k_L, c_OH, c_I, E_i (page arithmetic stated in the legend). Refusals are rows with the engine's text.

## Theory Guide

The engine sections exist (sec:reactiveFilmColumn, sec:reactiveFilmAmine, sec:linear-reactive-film). New section
`sec:reactive-absorption-read` ("Reading a reactive absorber"): the ladder; the derived quantities and their arithmetic;
the three refusals; the comparison's bound. Equations as implemented: Ha = sqrt(k' D)/k_L (ElectrolyteFilm.cpp:260),
delta = D/k_L (:243), E = J0/(k_L (C_I - C_b)) (:605), Da_b = k' h_L/(k_L a_e) (ReactiveFilmInterface.cpp:529), refusal
Ha < 3 and Da_b < 10 (:530, bounds ReactiveFilmInterface.H:207-208), k_OH (ReactiveFilmInterface.cpp:318), W = A J0 test
(PackedAbsorber.cpp:1256), linear film a = Ha/tanh Ha (LinearReactiveFilm.cpp:53). Also EduTools Guide, catalogue, docs/ai,
capability index, PDFs. `one-flux-many-units` step 7 and `stages-to-hardware` step 9 gain a link to this chapter.

References (verified on api.crossref.org today): Tontiwachwuthikul, Meisen, Lim, Chem. Eng. Sci. 47 (1992) 381-390,
10.1016/0009-2509(92)80028-b; Pohorecki, Moniuk, Chem. Eng. Sci. 43 (1988) 1677-1684, 10.1016/0009-2509(88)85159-5;
van Krevelen, Hoftijzer, Recl. Trav. Chim. Pays-Bas 67 (1948) 563-586, 10.1002/recl.19480670708; Versteeg, van Swaaij,
J. Chem. Eng. Data 33 (1988) 29-34, 10.1021/je00051a011; Onda, Takeuchi, Okumoto, J. Chem. Eng. Japan 1 (1968) 56-62,
10.1252/jcej.1.56. Already in lessonReferences.json: Billet and Schultes 1999; Missen, Mims, Saville 1999.
Aboudheir et al. 2003 was NOT checked by me (cited in the Theory Guide); check before use.

## Risks

* The water row runs on another package (case 01) than the caustic rows; its Henry constant (2963 Pa m3/mol) and the reactive
  package's free-CO2 constant are two records. The page compares recoveries, and says the 10 % comes from the reactive package alone.
* k_L, c_OH, c_I and E_i are derived by the recorder from printed columns; c_I assumes a bulk free of CO2 (true to 1e-13 mol/kg here).
* E_i by hand uses the film-theory form with D_OH of the species record and stoichiometry 2; it is an estimate beside the
  solved film, never a check of it. The engine's E exceeds Ha by up to 0.5 % at high Ha (finding 6).
* Section 8 can be read as "the area law is wrong". It must be written as a bound.
* Not seen by Vítor; no browser check by the designer.

## Engine findings (nothing fixed)

1. profile.csv under `reactiveFilm` prints the secant's numbers as if physical: xI_CO2 = 451 822 (a mole fraction),
   m_CO2 1.18e-8, kx_CO2 1.09e-12 (case 05, row 1).
2. Not printed anywhere: k_L, D, the film thickness, c_OH, c_I, k', the gas share, and the film's node profile, which is solved
   and kept (ElectrolyteFilm.H:137). A chapter on the film cannot draw the film.
3. Water alone on the reactive package: `interface speciatedBulk;` stops with "the element closure has no formula for the
   species 'HCO3' (InterfaceModel.cpp elementTable)", although the same interface runs once NaOH is present; `molecularHenry`
   is refused on that package by design. So the water wash needs a second package.
4. Density and viscosity are the solvent's at every strength ("dilute", announced): the film uses 977 kg of water per m3 at
   0.5 mol/kg, i.e. water's 997.05 kg/m3 as the solution's density. At 4 mol/kg the run is accepted without a word about it.
5. A bed in which the hydroxide runs out is refused (20 % CO2 at 0.5 mol/kg; T2, T3, T5) or stops (T6): no result for the most
   instructive tower. The refusal names "cell 13 of 20" in a case with 40 segments (the half grid), with no word that it is the coarse grid.
6. E above Ha, hence above Ha/tanh Ha, in cells far from depletion: 113.67 against 113.09 (T7 top), 140.0 against 138.8 (T8),
   57.15 against 57.00 (4 mol/kg). Unexplained here (Ha is built on the bulk hydroxide; k_f depends on ionic strength).
7. Every run prints the kinetics record's own check as failed ("worst |log10 ratio| 0.233 against the record's band 0.200
   OUTSIDE") and goes on.
8. T7 and T8 end at the 40-pass cap (accepted, said in the run); 55 and 69 s on the loaded machine.
9. The amine record is shipped and no tutorial reads it; the MEA absorber needed five files copied by hand into a sealed case.

## As built, 2026-12-24

What the build changed or measured differently from the note above:

* Solubility: free CO2 dissolves 8 % less in the caustic of the shipped tower than in 0.01 mol/kg (Henry constant 3.2406e6 against 2.9816e6
  Pa kg/mol, 9 % higher), not 10 % less.  The weakest caustic with a result stands in for water, because the reactive package needs an alkali.
* The bed for 90 % is 11.7 m (H_OG 5.09 m, 2.29 units), not 11.8 m; the recorded bed of 12 m gives 90.4 %.
* The factor on the flux of the whole bed that returns the measured recovery is 0.61 (T1), 0.67 (T4), 0.67 (T9) and 0.57 (T10).  It is read
  between recorded beds of other heights on ln(1 - recovery) and it names no cause.
* Capacity and rate are two paragraphs with two images (a full sponge, a side door), as the coordinator asked.
* The figure of the film holds two ends, two slopes and the reaction depth.  The test refuses a `path` element in it.
* Four times the hydroxide by hand: 1.94 (root of c_OH) x 1.30 (root of k_f) x 0.77 (solubility) = 1.96 on the liquid film, 0.53 of the
  height against 0.54 recorded; the gap is the top cell standing for the bed.
* The run with the rate law of 1976 was dropped: a second law beside the scatter of the first adds a number and no idea.
* The amine row is in: 43.99 %, one run, two announced hypotheses, nothing measured beside it.
* The controls choose stored runs with buttons that wrap at 390 px.  Table: `reactiveAbsorptionTable.json`, 57 runs plus the linear film,
  ten minutes to record; `--check` re-runs ten in under a minute.
* Tontiwachwuthikul 1992, Pohorecki and Moniuk 1988, van Krevelen and Hoftijzer 1948, Versteeg and van Swaaij 1988, Onda 1968 and Aboudheir 2003
  were matched on Crossref and not read here.
