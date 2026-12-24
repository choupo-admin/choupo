# C1062 (2 of 2): what a film coefficient is, and what it costs to raise it

Status: design, 2026-12-24.  EduTools only; no engine change, no case change.  Built SECOND (after `c1062-momentum.md`, tool `velocity-profile`,
whose wall layer and wall stress this chapter reads).
Tool id `film-coefficient`, title "Film coefficients", the one chapter of the node `heat-transfer` (branch 3, Transport phenomena).

## The engineering question

Two exchangers with the same tubes stand side by side.  One cools water with water and passes 3400 W through each square meter per kelvin.
The other cools nitrogen with water and passes 131.  Pumping four times more water through the second one raises its 131 to 135.  Doubling the gas
raises it to 216, and makes the fan pay 7.5 times more.  Where does the heat get stuck, why there, and what is it worth changing?

## Bad news first

1. **The brief's opening example cannot be run.**  The engine has NO radiation between surfaces, NO natural convection, NO insulation layer and no
   heat loss of a pipe or a vessel to a room (searched `src/` for Stefan, emissivity, Grashof, Rayleigh, insulation, heat loss: only unrelated hits).
   A warm pipe in a room is therefore hand arithmetic from end to end.  If it opened the chapter, the chapter would open on numbers that no run made.
   Decision: the chapter opens on two exchangers the engine does compute, and the pipe in a room is ONE section near the end, computed by the recorder with the
   engine's gas properties and two cited formulas, labelled as not the engine's.
2. **"Where is the resistance?" already has a home.**  `heat-between-two-streams` s.3 writes the series sum, the tube form and "the largest resistance controls";
   `orders-of-magnitude` s.9 already draws five film coefficients of three shipped exchangers on a log bar and names the governing one.  Repeating either
   would explain twice.  What neither does (the first says so in its limits: "takes each film coefficient as given ... ranking stated without numbers")
   is say what a film coefficient IS, why each one has its size, what moves it and at what price.  That is this chapter.
3. **"Four decades" is not in the engine.**  Its forced-convection, condensing and boiling coefficients span 56 to 28 000 W/(m2 K) over the runs below,
   2.7 decades; the lowest decade (still air, 7 W/(m2 K)) exists only in the hand section.
4. **Conduction through layers:** one wall only (tube wall, by material record or `wallK`), and declared fouling.  Four wall materials are loaded:
   carbonSteel, SS304, SS316, aluminium (`copper` is refused by name; reboiler_water_copper passes `wallK 400`).
5. **The boiling film has part of a home** in `reboiler-condenser-choice` (kettle, thermosiphon, "less temperature difference, more").  Here boiling
   and condensing share one section, about one idea only (the temperature difference changes the film itself), with a link.

## What already has a home, and what is left

| topic | home (tool id, section) | what it shows there | here |
|---|---|---|---|
| Fourier's law | `local-balance` s.2 | flux = conductivity x gradient | link |
| gradient at a wall -> transfer coefficient, delta = D/k_c | `local-balance` s.6 | on a catalyst pellet (mass) | link; heat version in section 2 |
| 1/U = sum of resistances, tube form, fouling, wall temperature | `heat-between-two-streams` s.3 | formula and words | link; never rewritten |
| energy balances, log-mean, effectiveness | `heat-between-two-streams` s.1-5, `entu` | the exchanger | see-also |
| Nusselt, Prandtl, Stanton, Biot; Chilton-Colburn | `dimensionless-groups` s.3, 5, 6, 7 | definitions | link |
| Nu against Re as curves, Dittus-Boelter vs Gnielinski windows, exponents | `correlation-simplicity` s.11-14 | form of a correlation | link |
| five film coefficients on a log bar; which governs | `orders-of-magnitude` s.9 | the sizes, one card | link; this chapter explains them |
| kettle and thermosiphon, critical flux margin, condenser variants | `reboiler-condenser-choice` | equipment choice | link |
| margin on area for an uncertain coefficient | `calculated-to-bought` s.3 | cost of the margin | link from section 7 |
| flame radiation, view factor | `pool-fire` | a fire, not a warm surface | see-also |
| evaporation and heat through one film | `merkel`, `psychro` | cooling tower | see-also |
| **the film as a layer: thickness D/Nu and the fluid's conductivity** | none | | section 2 |
| **why a gas film is 66 times worse than a water film** | sizes only | | section 3 |
| **h against velocity, and the pressure drop it costs** | none | | section 4 |
| **changing the film that does not control** (with runs) | words only | | sections 1, 5 |
| **the wall material: when it matters** | formula only | | section 5 |
| **films made by a phase change: h depends on the temperature difference** | partly (reboilers) | | section 6 |
| **how sure a coefficient is: two correlations on one exchanger** | none with runs | | section 7 |
| **still air and radiation; insulation and the critical radius** | none | | section 8 (hand) |

Enough is left for a chapter of eight sections, on the condition that the series sum itself is linked and not re-taught.

## Measured (engine of 2026-12-24, commit 51283fa4c5; scratch copies; `choupoSolve .`; KPIs of the result JSON)

Published by `heatExchanger` (model geometry): Re_tube, Pr_tube, Nu_tube, h_inner, Re_shell, Nu_shell, h_outer, R_inner (= r_o/(r_i h_i)), R_wall,
R_outer, U (outer area), controllingResistanceCode, dP_tube_kPa, dP_shell_kPa, f_tube (Fanning), Q_kW, outlet temperatures.  By `condenser`: h_condensation,
dT_film, T_wall, Re_film, R_film, R_wall, R_coolant, U_overall.  By `boiler`: q_nucleate, dT_excess, T_surface, q_CHF, chf_margin.

**Table A: the two exchangers as shipped** (same tubes 16/19 mm, 160 tubes, 2 passes, carbon steel).  delta = D_i/Nu and k = h D_i/Nu are page ratios.

| | `heatExchanger02_geometry_U` (water / water) | `heatExchanger06_gas_cooler_in_tubes` (N2 1 atm in tubes / water) |
|---|---|---|
| tube side: Re, Pr, Nu | 46 603, 5.857, 287.4 | 34 626, 0.6908, 77.85 |
| h inside, W/(m2 K) | 10 949 | 164.8 |
| film thickness D_i/Nu, micrometers | 55.7 | 205.5 |
| conductivity of the fluid h D_i/Nu, W/(m K) | 0.6095 | 0.03386 |
| h outside (Kern), W/(m2 K) | 6530 (Re 36 847) | 2589 (Re 5283) |
| R inside, wall, outside, 1e-4 m2 K/W | 1.085, 0.327, 1.531 | 72.07, 0.327, 3.862 |
| shares of the sum, % | 36.9, 11.1, 52.0 | 94.5, 0.4, 5.1 |
| U, W/(m2 K) (1/sum of the three) | 3398.4 | 131.13 |
| tube pressure drop, kPa | 65.5 | 17.8 |

Second route: 1/(72.073 + 0.327 + 3.862)e-4 = 131.13; R_inside = 0.0095/(0.008 x 164.76) = 72.07e-4.  The gas film is 66.4 times worse than the water
film = 18.0 (conductivity) x 3.69 (thickness).

**Table B: flow sweeps** (edit of one molar flow in `0/`; everything else as shipped).

| run | h inside | h outside | U | tube dP, kPa | shell dP, kPa | Q, kW |
|---|---|---|---|---|---|---|
| gas cooler, N2 25 kmol/h | 55.80 | 2589 | 46.08 | 1.27 | 1.40 | 23.3 |
| 50 | 96.52 | 2589 | 78.61 | 4.74 | 1.40 | 45.4 |
| 100 (shipped) | 164.8 | 2589 | 131.1 | 17.8 | 1.40 | 86.7 |
| 200 | 281.5 | 2589 | 215.7 | 67.1 | 1.40 | 162.1 |
| 400 | 484.0 | 2589 | 348.2 | 255.0 (above the 101.3 kPa of the feed: finding 1) | 1.40 | 293.5 |
| gas cooler, water 750 kmol/h | 164.8 | 1769 | 128.1 | 17.8 | 0.40 | 85.2 |
| 1500 (shipped) | 164.8 | 2589 | 131.1 | 17.8 | 1.40 | 86.7 |
| 3000 | 164.8 | 3791 | 133.3 | 17.8 | 4.90 | 87.6 |
| 6000 | 164.8 | 5551 | 134.8 | 17.8 | 17.2 | 88.1 |
| water/water, tube water 2000 kmol/h | 3256 | 6530 | 1817 | 5.16 | 50.0 | 940 |
| 4000 | 6018 | 6530 | 2610 | 18.3 | 50.0 | 1487 |
| 7993 (shipped) | 10 949 | 6530 | 3398 | 65.5 | 50.0 | 2062 |
| 16 000 | 19 872 | 6530 | 4072 | 236.6 | 50.0 | 2532 |

Exponents (page arithmetic on two rows): gas 100 -> 200: h x 1.709 (exponent 0.77), dP x 3.78 (1.92), fan power dP x flow x 7.55; U x 1.645.
Water in tubes 4000 -> 16 000: h x 3.30 (0.86), dP x 12.9 (1.85); U x 1.56.  Water on the gas cooler x 8: h outside x 3.14, U + 5.2 %.

**Table C: the wall** (`wallMaterial` edited; h unchanged in every run).

| wall (conductivity, W/(m K)) | water/water: R_wall, 1e-4 | U | wall share | gas cooler: U |
|---|---|---|---|---|
| aluminium (205) | 0.080 | 3710 | 3.0 % | 131.55 |
| carbonSteel (50) | 0.327 | 3398 | 11.1 % | 131.13 |
| SS304 (16.2) | 1.008 | 2760 | 27.8 % | 129.97 |

**Table D: a film made by condensation** (`condenser01_film_nusselt`, steam at 1 bar on 25 mm horizontal tubes, coolant h 8000 declared; coolant `T_in` edited).

| coolant, K | 300 (shipped) | 320 | 340 | 355 | 365 | 370 |
|---|---|---|---|---|---|---|
| dT across the film, K | 25.39 | 17.13 | 9.56 | 4.50 | 1.61 | 0.44 |
| h condensation, W/(m2 K) | 9693 | 10 807 | 12 616 | 15 315 | 19 867 | 27 543 |
| duty, kW | 928 | 698 | 455 | 260 | 120 | 45 |

h x dT^(1/4) = 21 760 at 25.4 K and 22 400 at 0.44 K (constant within 3 %; the rest is the film's viscosity at its own temperature).

**Table E: a film made by boiling** (`reboiler_water_copper`, water at 1 bar on copper, Rohsenow; heating medium `T_in` edited).  h = q/dT is a page ratio.

| heating medium, K | 380 | 385 | 393 (shipped) | 400 | 410 | 420 | 440 |
|---|---|---|---|---|---|---|---|
| wall superheat dT, K | 5.00 | 6.73 | 8.63 | 9.88 | 11.29 | 12.45 | 14.32 |
| flux q, kW/m2 | 17.2 | 42.2 | 89.0 | 133.2 | 199.0 | 266.7 | 405.7 |
| h = q/dT, W/(m2 K) | 3450 | 6271 | 10 307 | 13 483 | 17 623 | 21 426 | 28 339 |
| share of the critical flux (1254 kW/m2) | 1.4 % | 3.4 % | 7.1 % | 10.6 % | 15.9 % | 21.3 % | 32.4 % |

Second route: (8.6346/4.9957)^3 = 5.163 and 88 997/17 236 = 5.163.

**Table F: two correlations on one exchanger** (`hxWorkflow2_rate_designed` and `hxWorkflow2b_rate_designed_dittus_boelter`, unedited): tube-side h 15 852
(Gnielinski) and 13 615 (Dittus-Boelter), 14.1 % apart; U 4130 and 3930 (4.8 %); duty 1885 and 1844 kW (2.2 %).  Bench (`htbench01_correlations`, choupoProps):
at Re 36 933, Pr 5.20 the two give Nu 223.7 and 200.5 against the textbook's 224 and 205.

**Table G: a pipe in a room: HAND arithmetic by the recorder, not the engine.**  Bare steel pipe, 60 mm outside, surface 120 degC, room and walls 20 degC.
Gas properties: `propertyPoint` on N2 (standing for air, as `orders-of-magnitude` does) at the film temperature 343.15 K, 1 atm: mu 1.9459e-5 Pa s,
k 0.029352 W/(m K), Cp 29.177 J/(mol K), v 0.028158 m3/mol; so rho 0.9949 kg/m3, nu 1.956e-5 m2/s, alpha 2.833e-5 m2/s, Pr 0.6905.
Ra = g (1/T_film) dT D^3/(nu alpha) = 9.81 x 100 x 0.06^3/(343.15 x 1.956e-5 x 2.833e-5) = 1.115e6.
Nu = (0.60 + 0.387 Ra^(1/6)/(1 + (0.559/Pr)^(9/16))^(8/27))^2 = 14.93 (Churchill and Chu 1975); h = 14.93 x 0.029352/0.06 = 7.31 W/(m2 K).
Radiation, emissivity 0.9: h_r = 0.9 x 5.670e-8 x (393.15^2 + 293.15^2)(393.15 + 293.15) = 8.42 W/(m2 K); with 0.1 (polished): 0.94.
Loss per meter: (7.31 + 8.42) x pi x 0.06 x 100 = 296 W; polished 155 W.  Radiation is 54 % of the loss of the dark pipe.
Resistances per meter of a 60.3 x 3.9 mm steam pipe, K m/W: steam film (h 9693 of Table D) 0.00063, steel wall 0.00044, outside 0.336: 99.7 % outside.
Insulation k 0.04 W/(m K), outside coefficient DECLARED 10 W/(m2 K) (a round number: the true one falls as the surface cools), dT 100 K:

| insulation thickness, mm | 0 | 5 | 10 | 25 | 50 | 100 |
|---|---|---|---|---|---|---|
| 60 mm pipe: loss, W/m | 189 | 94 | 65 | 37 | 24 | 17 |
| 1 mm wire: loss, W/m (critical radius k/h = 4 mm) | 3.14 | 8.04 | 7.34 | 6.15 | 5.35 | 4.70 |

The wire's loss peaks at 8.16 W/m with a 3.5 mm coat (outer radius 4 mm), 2.6 times the bare wire.

## Sections

Notation (shared with the momentum note; D, v, f Darcy, Re, mu, rho, tau_w as there): h film coefficient, W/(m2 K); k thermal conductivity, W/(m K);
q heat flux, W/m2; U overall coefficient, W/(m2 K), and R resistance, m2 K/W, exactly as `heat-between-two-streams` s.3 (h_i, h_o, r_i, r_o); R' resistance
per meter of pipe, K m/W; delta_T film thickness, m; Nu, Pr; T_w wall temperature; dT_e wall superheat; emissivity written epsilon_r (epsilon is roughness).

1. **Two exchangers, one set of tubes.**  Idea: the heat crosses three layers and one of them decides.  Example 1: Table A, 3398 against 131 W/(m2 K), and the
   two knobs of Table B (water x 8: + 5.2 %; gas x 2: + 64.5 %).  Figure 1: for each exchanger one bar split into its three resistances (shares 37/11/52 and
   94.5/0.4/5.1).  Read: in the gas cooler nothing done to the water or the wall can matter.  The sum itself: link to `heat-between-two-streams` s.3, not rewritten.
2. **A film coefficient is a conductivity over a thickness.**  Image first: a window pane; then a still layer of fluid stuck to the wall, through which heat can
   only conduct.  h = k/delta_T, and the Nusselt number is the tube diameter counted in film thicknesses.  Example 2: water 16 mm/287.4 = 55.7 micrometers; nitrogen
   205.5.  Figure 2: the tube wall and the two films drawn to scale beside a 16 mm bore.  It is an equivalent still layer, not a measured one.  Link back:
   `velocity-profile` s.8, where the wall layer of water at 1 m/s is about 77 micrometers (same order; heat needs a thinner one because Pr is 6);
   `local-balance` s.6; `dimensionless-groups` s.5.
3. **Why gas films are poor.**  Idea: 66 = 18 x 3.7: the gas conducts 18 times worse AND its film is 3.7 times thicker, at similar Reynolds numbers.
   Example 3: the two ratios from Table A.  Figure 3: the coefficients of the chapter on one log axis, each labelled with its k and its thickness (N2 in tubes
   56 to 484; water in tubes 3256 to 19 872; water across tubes 1769 to 6530; condensing steam 9693 to 27 543; boiling water 3450 to 28 339; still air 7.3 and
   radiation 8.4 marked as hand values).  Link: `orders-of-magnitude` s.9 for the sizes; `dimensionless-groups` s.3 for Pr.
4. **Thinning the film costs pressure.**  Idea: more velocity makes more turbulence and a thinner film; the same turbulence is friction.  Example 4: gas x 2
   gives h x 1.71, pressure drop x 3.78, fan power x 7.55; water x 4 gives h x 3.30 and pressure drop x 12.9.  Figure 4: h and tube pressure drop against flow, log-log,
   both sweeps, slopes written (0.77 and 1.92; 0.86 and 1.85).  One page ratio ties the two chapters: Nu/(Re Pr^(1/3)) against f/8 with Gnielinski's own friction
   factor (0.00342 and 0.00266 for the water, 0.00254 and 0.00286 for the gas): the same layer carries both, within 30 %.  Limit said: the gas rows above
   100 kmol/h ask for more pressure than the gas has.  Links: `velocity-profile` s.8; `dimensionless-groups` s.6; `correlation-simplicity` s.11.
5. **Work on the film that controls; the wall rarely does.**  Example 5: Table C: stainless instead of carbon steel costs the water exchanger 18.8 % of U and the gas
   cooler 0.9 %.  Figure 5: U against the multiplier of each side's flow for both exchangers (four curves from Table B): two rise, two are flat.  States the rule
   for fins in one sentence (area is added on the poor side) and that the engine has no finned tube.
6. **Films made by a phase change.**  Idea: here the film is not set by the flow but by the heat itself, so h changes with the temperature difference, in opposite
   directions.  Condensing: the liquid film is the resistance, more condensate makes it thicker, h falls as dT^(-1/4).  Boiling: bubbles stir the liquid at the
   wall, more superheat makes more bubbles, q rises as dT^3 until vapor blankets the surface.  Example 6: Tables D and E (9693 at 25 K against 27 543 at 0.44 K;
   17.2 against 405.7 kW/m2 between 5.0 and 14.3 K).  Figure 6: two panels, h against dT (log-log), slopes -1/4 and +2, with the critical flux as a ceiling on the
   second.  Link: `reboiler-condenser-choice` (kettle, margin to the critical flux).
7. **How sure is a coefficient?**  Example 7: Table F: 14 % between two accepted correlations becomes 4.8 % in U and 2.2 % in duty, because that film holds 31 %
   of the resistance there; on the gas cooler the same 14 % would pass almost whole.  Figure 7: bars of the three differences.  Link: `calculated-to-bought` s.3
   (the margin); `correlation-simplicity` s.14 (windows).
8. **A pipe in a room: still air and radiation (hand calculation).**  Idea: outside the exchanger the poor film is still air, and radiation works beside it as a
   second path of the same size.  Example 8: Table G, 296 W per meter, 54 % radiated, 99.7 % of the resistance outside; 25 mm of insulation leave 37 W/m; a thin wire
   loses MORE with a coat up to 4 mm outer radius.  Figure 8: loss against insulation thickness for the pipe and the wire.  A box says which numbers are the
   engine's (gas properties, the steam film) and which are the page's, and that the engine computes none of the three (free convection, radiation, insulation).
   Links: `pool-fire` (radiation from a flame), `dimensionless-groups` s.7 (Biot).
9. **Answer and where it goes.**  The opening question answered; a short table "film, typical h here, what moves it, what it costs"; then the exchanger itself:
   `heat-between-two-streams`, `entu`; heat with evaporation: `merkel`.

Control (one): the flow multiplier of the gas cooler (gas side 0.25, 0.5, 1, 2; water side 0.5, 1, 2, 4), over recorded runs; it moves Figures 1, 4 and 5.
A second control only if it earns its place: the coolant temperature of the condenser (six recorded values) on Figure 6.

Limits (plain): single-phase coefficients are Gnielinski (tubes) and Kern (shell), fully developed, constant properties at the mean temperature; tube pressure drop
on a constant density, which fails for the gas rows above the shipped one; the condensing film is laminar on a single tube (no vapor shear, no inundation); the
boiling law needs a surface constant (0.013, water on polished copper) and is good to a factor, not to a percent; fouling is zero in every run; section 8 is a
hand estimate with nitrogen standing for air, a gray surface in a large room, and a declared outside coefficient under the insulation; nothing is held to a
measured exchanger.

## Problems (worked solutions; numbers from the table)

1. The gas cooler removes too little.  Rank four changes by the gain in U: water x 4 (+ 2.8 %), aluminium tubes (+ 0.3 %), gas velocity x 2 by halving the tubes per
   pass (+ 64.5 %, taken from the gas x 2 row and said to be that row), stainless tubes (- 0.9 %).  Then the price of the winner: pressure drop x 3.78.
2. Water/water: the tube flow goes from 7993 to 16 000 kmol/h.  h inside x 1.815, U x 1.198, tube pressure drop x 3.61, pumping power x 7.2.  Is it worth it?  The shell
   film now holds 62 % of the resistance.
3. The condenser's cooling water warms from 300 to 340 K.  The film coefficient RISES from 9693 to 12 616 and the duty falls from 928 to 455 kW.  Explain both.
4. A 1 mm heater wire in still air (outside coefficient 10 W/(m2 K), 100 K above the room) is given a 3.5 mm plastic coat (k 0.04).  Loss before and after
   (3.14 and 8.16 W/m), the critical radius (4 mm), and why the 60 mm pipe has no such effect (its radius is already 7.5 times the critical one).

## Quiz of seven (right answer; why each wrong one tempts)

1. Nu = 287 in a 16 mm tube means the film is as thick as?  1/287 of the diameter, 56 micrometers.  Tempting: "287 micrometers", "the tube radius".
2. Gas inside, water outside, U = 131.  Doubling the water flow gives about?  133.  Tempting: 262 ("U follows the flow"), 185 ("the average of the two films").
3. Doubling the gas flow multiplies h by about?  1.7.  Tempting: 2 (proportional), 1.4 (a square root).
4. ...and the fan power by about?  7.5.  Tempting: 2, 3.8 (the pressure drop alone, forgetting the flow).
5. Steam condensing on a colder tube (larger dT): the condensing coefficient?  Falls.  Tempting: "rises, more driving force" (the DUTY rises, the coefficient falls).
6. Pool boiling of water, superheat raised from 5 to 10 K: the flux grows about?  8 times.  Tempting: 2 times (a constant coefficient), 4 times.
7. A dark bare pipe at 120 degC in a room loses most of its heat by?  Radiation and still air in nearly equal parts (54 and 46 %).  Tempting: "convection, radiation
   needs a red-hot surface", "conduction through the steel".

## Place in the tree, registry

`curriculumTree.ts`, node `heat-transfer`: `children: [{ tool: "film-coefficient", label: "Film coefficients", why: "What a film coefficient is, why a gas film is
poor and a boiling film good, what raising one costs in pressure drop, and which film is worth changing." }]`, `entry: "film-coefficient"`, `seeAlso`:
heat-between-two-streams, entu, reboiler-condenser-choice, pool-fire, merkel.  Node intro: "radiation" stays true only through section 8; propose "... convection
at a film, and still air with radiation, ...".  `heat-between-two-streams` limit "Film coefficients" gains a pointer here; `orders-of-magnitude` s.9 a second
leadsTo.  Level: core.  Blurb: "What a film coefficient is, and the price of raising one."

## Recorder plan

`bin/curate/c1062_film_rows.py` -> `gui/src/ui/methods/filmCoefficientTable.json`; `--check`.  Runs, one at a time, 1 to 3 s each, about 45, under 5 minutes:
the seven shipped cases unedited (heatExchanger02, 06, condenser01, reboiler_water_copper, hxWorkflow2, 2b; htbench01 with choupoProps); Table B (4 + 3 + 3 edits of
one flow in `0/`); Table C (2 x 2 edits of `wallMaterial`); Table D (5 edits of coolant `T_in`); Table E (6 edits of heating `T_in`); one `propertyPoint` copy of
`headNumbers01_water_nitrogen_20C` at 343.15 K for Table G.  Assertions: 1/U = R_inner + R_wall + R_outer within 1e-6 in every exchanger run; h unchanged on the
side not edited; q_nucleate/dT_e^3 constant within 1e-3; Table G recomputed from the property rows, every intermediate (Ra, Nu, h, h_r) written to the table.
Gnielinski's friction factor for the section 4 ratio is recomputed by the recorder from Re (Gnielinski.H:63) and labelled so.

## Theory Guide

`\subsection{Film coefficients compared: what each run publishes}\label{sec:film-coefficients-compared}`, in the heat-exchanger chapter, pointing to the existing
sec:condenser-zones and the reboiler sections instead of repeating them.  Equations as implemented: Gnielinski with Petukhov's f (htc/Gnielinski.H:63-65);
Dittus-Boelter (htc/DittusBoelter.H:63); Kern (htc/Kern.H:65); the three resistances on the outer area and the controlling one (htc/ShellTubeDesign.cpp:128-131,
141-142); tube friction 0.079 Re^-0.25, Fanning (htc/ShellTubeDesign.cpp:214); laminar film condensation, 0.729 horizontal and 0.943 vertical
(htc/NusseltFilm.H:134-139) with the wall-temperature iteration (PhaseChanger.cpp:828-837) and its wall and coolant resistances (PhaseChanger.cpp:988-1011);
Rohsenow (htc/Rohsenow.H:164-167); the critical flux (htc/ZuberCHF.H:38).  A closing paragraph, marked as NOT in the engine: Churchill and Chu, the linearized
radiation coefficient, the cylindrical insulation layer and k/h.  EduTools Guide section; `docs/ai`; no `modelDocs.ts` change.

References: Churchill and Chu 1975, Int. J. Heat Mass Transfer 18(9) 1049-1053, 10.1016/0017-9310(75)90222-7 (Crossref matched); Rohsenow 1952, Trans. ASME
74(6) 969-975, 10.1115/1.4015984 (matched); already in lessonReferences.json: Kern 1950, Serth and Lestina 2014, Chilton and Colburn 1935, Bird, Stewart and
Lightfoot 2002.  NOT verified by me (builder verifies or omits): Gnielinski 1976, Dittus and Boelter 1930, Nusselt 1916, Zuber 1959, the heat-transfer textbook
that the engine's bench names as its anchor.

## Risks

* Section 8 is the only part with no engine run behind its physics.  If the reviewer judges that a hand section does not belong, the chapter stands on sections 1
  to 7 and 9, and the node's intro loses the word radiation.
* Overlap with `orders-of-magnitude` s.9: Figure 3 must add the k and the thickness to each coefficient, or it is the same picture twice.
* The gas rows at 200 and 400 kmol/h are not physical (pressure); the control stops at 200 and the page says what the row is.
* The boiling coefficient h = q/dT is a page ratio on a correlation that is good to a factor; show three significant digits at most and say so.
* "Film thickness" invites a literal reading; the text calls it the equivalent still layer each time.

## Engine findings (nothing fixed)

1. `heatExchanger` (geometry) publishes a tube pressure drop of 255.0 kPa for nitrogen entering at 101.3 kPa (N2 at 400 kmol/h) and 67.1 kPa at 200, with exit 0;
   the shipped case already takes 17.8 kPa, 17.5 % of the inlet pressure, on a constant density.  It announces that the drop is not applied to the outlet; it does
   not announce that the drop exceeds, or is a large share of, the pressure available.  The `pipe` unit refuses the same situation.
2. Friction factor conventions: `f_tube` of the exchanger is Fanning (0.00538 at Re 46 603; ShellTubeDesign.cpp:214) while `frictionFactor` of `pipe` is Darcy; and
   one tube has three friction laws in the engine (0.079 Re^-0.25 for the exchanger's pressure drop, Petukhov inside Gnielinski, Churchill in `pipe`), about 1 % apart here.
3. `wallMaterial copper` is refused ("Loaded: SS304 SS316 aluminium carbonSteel") while the shipped reboiler names copper in its comments and passes `wallK 400.0`
   with no unit and no material record.
4. No radiation, natural convection, insulation or loss to ambient anywhere in the unit operations: a heated vessel or a steam line cannot lose heat to a room.
   Not a defect; a capability the tree's node intro ("and radiation") promises in words.

## What the build changed (2026-12-24)

* The engine evaluates each coefficient with the properties at the INLET temperature of the stream (HeatExchanger.cpp:461-475), not at the mean one.  The limits say so.
* The table of the insulated pipe and wire kept h = 10 W/(m2 K) and contradicted the section above it: 189 W/m for the pipe that loses 296, and 3.14 W/m for a bare wire of 1 mm
  whose own coefficient is 31 and whose loss is 12.3.  The recorder now solves the surface temperature for each thickness, with free convection and radiation.  The coat of the wire is
  rubber (0.2 W/(m K)); a plastic of 0.04 is a foam.  The best coat is 11 mm (27.9 W/m).  The rule k/h with the coefficient at that coat gives a radius of 16 mm where the curve has 11.
* Problem 1 took "half the tubes per pass" for the row "twice the gas".  Half the tubes per pass is also twice the way, so the pressure drop grows eight times and at the shipped flow exceeds
  what the gas has.  The problem now stands on five runs at 50 kmol/h: four passes give U +67 % and 7.5 times the pressure drop, and the heat rises only from 45.4 to 47.9 kW, because the gas
  already leaves near the temperature of the water.
* The flows of the water exchanger run at exactly 0.25, 0.5, 1 and 2 times the shipped ones, in the tubes and around them.  The control has all sixteen pairs of the gas cooler, up to 200 kmol/h.
* The turns take 65 % of the pressure drop of the gas cooler.  The page says it: a part of the price buys no film.
* "One set of tubes" is one kind of tube: the lengths differ (1.5 and 4.88 m).
* Figure 3 has three columns, conductivity, equivalent still layer and coefficient, with one width for a factor of ten.
* Lienhard and Lienhard (2024) was read for sections 7 and 8; Gnielinski, Churchill and Chu, Rohsenow, and Dittus and Boelter are cited from their records, and Nusselt and Zuber are left out of the page.
