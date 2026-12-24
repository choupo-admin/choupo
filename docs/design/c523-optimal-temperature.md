# C523: the optimal temperature program of A -> B -> C, in 1 to 20 pieces

Status: design 2026-12-24, BUILT the same day (see the last section), measured on the built engine (commit 51283fa4c5), scratch copies only.  EduTools only; no engine change, no
shipped case changed.  The runs below were made in a scratch folder, since replaced by the recorder `bin/curate/c523_temperature_rows.py`;
`check.py` and `pmp.py`, named below, were independent checks outside the engine and are not kept in the tree.

## The engineering question

B is the product and C is waste.  A tube of 5 L takes 1 kmol/h of liquid A.  You may hold each part of the tube at its own temperature.
Which temperatures give the most B, and how much more than the best single temperature?  Measured answer for the base problem:
one temperature 54.65 % of B, ten temperatures 55.75 %, a continuous program 55.90 %.  The program falls from hot to cool.  Two percent
is the whole prize; three pieces take 62 % of it.

## Bad news first (what in the brief is wrong or cannot be done)

1. **The engine cannot optimize a batch temperature recipe.**  `choupoBatch` has no outer driver (`src/applications/choupoBatch/main.cpp`
   never reads `system/outerDict`; `setParameter` of `T_setpoint` exists, main.cpp:703, BatchReactor.cpp:1806).  The outer driver wraps
   `choupoSolve` (main.cpp:853) and the dynamic driver (`DynamicDriver.cpp:2499`: choupoCtrl, choupoSemiContinuous).  Under choupoCtrl,
   `dynamicCSTR` refuses `energy isothermal` with a reaction (DynamicCSTR.cpp:341) and has no temperature actuator (setMV, :1262); only
   `williamsOttoPlant` takes T as a schedule.  So "the single shooting that already exists (ctrl16)" cannot carry A -> B -> C.
2. **The honest route is steady: a train of plug-flow pieces.**  n pairs (`phaseChanger` with `outletT`, then an isothermal `pfr` of
   volume V/n), `choupoSolve` with `type optimization` over `units[2i].operation.outletT`, objective `product.x_isoB`.  The engine does the
   physics and the optimization.  Tube and batch are the same mathematics (length against time): the 3-piece optimum replayed in
   `choupoBatch` with a recipe gives 0.554261 against the tube's 0.554265.
3. **"1, 3 and 10 segments" is not a nested family.**  A program of n pieces contains the programs of the divisors of n.  3 does not
   divide 10, so J(10) >= J(3) is not guaranteed by the argument.  It holds here by measurement.  Use chains: 1, 2, 4, 8, 16 or
   1, 5, 10, 20 (the page shows 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20 and draws the divisor chains).
4. **"The best profile falls or rises, or the best is the highest temperature" needs the time to be stated.**  Measured:
   E2 > E1: falling.  E1 = E2: temperature does not matter, a continuum of equal optima.  E1 > E2: the highest temperature is best ONLY if
   the tube can be shortened; in a tube that is too long the optimum is cold first and hot at the end (a rising program), because
   idling is safe only while there is no B.
5. **The prize is small.**  1.5 to 3.4 % of B over the best single temperature in every E2 > E1 case measured.  The chapter says so; its
   lesson is the reason for the shape and the reading of an optimizer's answer, not a large gain.
6. **ctrl16 is not the spine.**  Run here: J = 546.8126, 530 evaluations, 91.7 s, temperatures 306.9, 294.9, 293.4, 293.3, 300.4 K (not
   monotone; a feed profile is optimized with it).  Its optimum cannot be explained by two activation energies, it costs 92 s a run, and
   it has the hole of `docs/audits/2026-11-24-optimizer-comparison.md` (J = 6497 with a broken mass balance).  Use it as one closing box.
7. Only the ratio E2/E1 and one group, (k2/k1 at a reference T) x (k1 tau)^(1 - E2/E1), fix the problem (page arithmetic: the optimizer
   in fact chooses k1(t), and k2 = beta k1^(E2/E1)).  The Python scan showed (60, 90) and (50, 75) kJ/mol give the same J to 5 digits.
8. The synthetic catalogue species cannot be used as shipped: `compA` (30 g/mol) forces 5 A -> 3 B and the liquid volume shrinks 25 %.
   The recorder writes three case-local isomers (below).  A case-local file named like a catalogue record is refused ("shadow").

## The case the recorder writes (from `tutorials/steady/reactors/pfr03_series_selectivity`)

* `constant/components/isoA.dat, isoB.dat, isoC.dat`: copies of `data/standards/components/compB.dat` with the name changed, formula
  C6H12, MW 84.16, and `standardThermochemistry { dHf_298 -100000; s_298 300.0; }` (equal for the three: heat of reaction zero; the
  block is needed because `phaseChanger` prices an enthalpy).  Synthetic, announced as such by the engine.  The builder uses the
  `choupo-record` skill for these files.  `propertyManifest` removed.  Feed 1.0 kmol/h of isoA at 300 K, 5 bar; V_R total 5.0e-3 m3.
* Reactions, first order, 1:1: `a_to_b` k1 = 0.010 1/s at 350 K, Ea 50 kJ/mol (A = 2.8958e5); `b_to_c` k2 = 0.005 1/s at 350 K,
  Ea 100 kJ/mol (A = 4.1929e12).  Bounds of every piece 300 to 400 K (the records' declared window).  A seed file in `0/` per stream.
* The liquid expands with temperature, so the residence time of the whole tube is 179.6 s at 300 K, 168.5 s at 350 K, 156.0 s at 400 K
  (engine KPI `tau_s`, 11 runs).  This is physics of a tube, kept and stated.  Mass and element closures 100.000 % / 0.0000 %.

## Measured tables

**T1.  One piece: B, A, C at the exit against temperature** (`eng.run('one',[T])`, `choupoSolve`, mole fractions of `converged/product`).

| T, K | 310 | 320 | 330 | 340 | 342.94 | 350 | 360 | 370 | 380 | 395 |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 0.8242 | 0.7046 | 0.5429 | 0.3569 | 0.3029 | 0.1855 | 0.0688 | 0.0159 | 0.0019 | 0.0000 |
| B | 0.1748 | 0.2900 | 0.4310 | 0.5384 | 0.5465 | 0.4904 | 0.2414 | 0.0399 | 0.0020 | 0.00001 |
| C | 0.0010 | 0.0054 | 0.0261 | 0.1047 | 0.1506 | 0.3241 | 0.6898 | 0.9443 | 0.9961 | 0.99998 |

**T2.  n equal pieces, start 350 K flat** (`run_study.py`; nelderMead `maxIter 20000; tolF 1e-10; tolX 1e-4`; sqp `maxIter 200; fdStep
1e-3; fdMode central`; interiorPoint `maxIter 200`).  J = `product.x_isoB`.  Share = (J_n - J_1)/(J_inf - J_1), page arithmetic, with
J_inf = 0.55904.  Times are wall seconds beside three other sessions.  IP = interior point; "not cert." = the engine's own words
"NOT a certified optimum" (exit code 1).

| n | J | share | first, last piece, K | NM runs | NM s | SQP runs | SQP s | IP runs | IP verdict |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 0.5464532 | 0 | 342.94 | 26 | 0.15 | 37 | 0.18 | 308 | not cert. (iteration limit) |
| 2 | 0.5521286 | 45 % | 346.68, 339.13 | 56 | 0.36 | 138 | 0.84 | 26 | converged |
| 3 | 0.5542649 | 62 % | 349.12, 338.33 | 94 | 0.74 | 183 | 1.4 | 42 | converged |
| 4 | 0.5553884 | 71 % | 350.94, 337.96 | 151 | 1.4 | 359 | 3.2 | 492 | not cert. (step too small) |
| 5 | 0.5560824 | 77 % | 352.39, 337.76 | 209 | 2.2 | 404 | 3.9 | 80 | converged |
| 6 | 0.5565540 | 80 % | 353.60, 337.62 | 314 | 3.6 | 454 | 5.3 | 301 | not cert. (iteration limit) |
| 8 | 0.5571546 | 85 % | 355.56, 337.46 | 467 | 7.8 | 769 | 13.1 | 109 | converged |
| 10 | 0.5575212 | 88 % | 357.12, 337.36 | 600 | 12.1 | 942 | 20.3 | 154 | converged |
| 12 | 0.5577685 | 90 % | 358.41, 337.30 | 1130 | 27.2 | 1126 | 37.6 | 384 | not cert. (step too small) |
| 16 | 0.5580811 | 92 % | 360.48, 337.22 | 1214 | 41.8 | 2267 | 81.8 | 486 | not cert. (iteration limit) |
| 20 | 0.5582705 | 94 % | 362.11, 337.17 | 2228 | 112.7 | 1768 | 116.6 | 336 | converged |

The three methods agree on J to the seventh digit at every n.  The 10-piece program: 357.12, 348.17, 344.73, 342.67, 341.19, 340.08,
339.21, 338.49, 337.88, 337.36 K (exit A 0.2931, B 0.5575, C 0.1494; the one-piece optimum leaves A 0.3029, C 0.1506).

**T3.  The same optimum from other starts, and with loose tolerances** (`run2.py`).

| run | n | J | runs | what happened |
|---|---|---|---|---|
| NM from 395 K flat (J at the start 0.00001) | 3 | 0.5542649 | 142 | right |
| NM from 305 K flat; from a rising ramp 335..360 | 3 | 0.5542649 | 102; 106 | right |
| SQP from 395 K flat | 3 | 0.5542649 | 363 | right point, verdict "stopped (line search failed)" |
| **NM from 395 K flat** | 10 | **0.5325856** | 2541 | **"converged (tolX)"; pieces 2 and 8 at 300.0 K; below the 1-piece optimum** |
| NM from 305 K flat; rising ramp | 10 | 0.5575212 | 2362; 576 | right |
| SQP from 395 K flat | 10 | 0.5575212 | 2138 | right, KKT |
| NM, `tolF 1e-3` (the setting of ctrl16), start 350 | 1,2,3,5,10,20 | 0.5462008, 0.5515102, 0.5541861, 0.5556582, 0.5571692, **0.5570752** | 12, 22, 39, 70, 181, 482 | **J(20) < J(10): stopped early, verdict "converged (tolF)"** |
| NM, `tolF 1e-5`, start 350 | 1,2,3,5,10,20 | 0.5464509, 0.5521172, 0.5542614, 0.5560747, 0.5575099, 0.5582328 | 18, 34, 57, 111, 277, 790 | monotone, 4 digits |
| the 3-piece optimum reversed (338.33, 341.12, 349.12), one run | 3 | 0.52342 | 1 | a rising program loses 3.1 points |

**T4.  Other problems** (NM tight, start 350 K flat unless said).

| problem | n = 1: J (T) | n = 3: J (pieces) | n = 10: J | gain at n = 10 |
|---|---|---|---|---|
| feed 0.5 kmol/h (twice the time) | 0.6368897 (333.84) | 0.6433590 | 0.6462378 (346.5 .. 329.0) | 1.5 % |
| base, 1 kmol/h | 0.5464532 (342.94) | 0.5542649 | 0.5575212 | 2.0 % |
| feed 2 kmol/h | 0.4548358 (352.20) | 0.4636071 | 0.4670707 (368.1 .. 345.8) | 2.7 % |
| feed 4 kmol/h | 0.3675246 (361.63) | 0.3766974 | 0.3801695 (379.5 .. 354.4) | 3.4 % |
| E2 = 75 kJ/mol (ratio 1.5) | 0.5227002 (343.78) | 0.5287263 | 0.5311439 (361.0 .. 336.3) | 1.6 % |
| E2 = 150 kJ/mol (ratio 3) | 0.5867897 (342.69) | 0.5946697 | 0.5981289 (353.1 .. 339.1) | 1.9 % |
| E1 = E2 = 50 kJ/mol, four starts, n = 3 | 0.5000000 | 0.5000000 four times: (332.56, 349.88, 351.19), (356.08, 323.11, 347.59), (347.59, 323.11, 356.08), (341.92, 331.98, 357.08) | | 0 |
| E1 = 100, E2 = 50 kJ/mol | 0.4908919 (350.55) | 0.6214960 (300, 300, 365.04) | 0.7430925 (nine at 300, then 382.0; 3767 runs, 89 s) | 51 % |
| same, piece order changed, single runs | | (365.04, 300, 300) 0.60124; (300, 365.04, 300) 0.61129 | | |
| same, feed 40 kmol/h (a tube 40 times shorter) | 0.8378967 (400.0, the bound; 6 runs) | 0.8378967 (400, 400, 400) | | 0 |

**T5.  The continuous limit by an independent route** (my scripts; a check, never shown as engine output).  Model: two exponentials per
piece, residence time of a piece from a cubic through the 11 engine values of `tau_s` (fit error 0.002 s).
* `check.py` (L-BFGS-B on the pieces): n = 1, 3, 10, 20: 0.5464543, 0.5542658, 0.5575221, 0.5582714 (engine minus script: -1e-6 each);
  n = 50, 100, 200: 0.5587326, 0.5588886, 0.5589670.  The gap halves when n doubles: n (J_inf - J_n) = 0.0152 at 10 and 0.0154 at 20.
* `pmp.py` (Pontryagin: states A, B and two costates marched by RK4, the temperature at each point the one that maximizes the
  Hamiltonian inside 300..400 K, one unknown initial costate found by a root search so that the costate of A ends at zero):
  J = 0.559041 with 600 steps and 0.559039 with 3000; the Hamiltonian is constant within 0.7 % along the path.  T = 400 K (the bound)
  over the first 0.03 to 0.2 % of the volume, then 386 K at 0.1 %, 366.8 at 1 %, 354.9 at 5 %, 350.2 at 10 %, 344.4 at 25 %,
  340.4 at 50 %, 338.3 at 75 %, 337.0 at the exit.  The discrete optima sit on this curve.
* Page arithmetic allowed for the limit: 2 J_20 - J_10 = 0.55902 (Richardson, stated as such), 2e-5 from the Pontryagin value.
* A lesson from my own check: L-BFGS-B started at 375 K flat with 1000 s returned J = 0.0 and "converged"; the gradient there is zero.

**T6.  Reversible exothermic reaction** (`wgs.py`, `wgs2.py`): the same train on `tutorials/steady/reactors/pfr02_reversible_wgs`
(CO + H2O = CO2 + H2, equimolar, 10 bar, illustrative forward rate of the case, V_R cut to 1.0e-4 m3, bounds 500 to 900 K, NM tight).
One piece at 500, 550, 600, 650, 700, 750, 800, 900 K: CO conversion 0.0437, 0.1785, 0.4380, 0.6740, 0.7446, 0.7115, 0.6718, 0.6017.

| n | CO conversion | pieces, K | runs |
|---|---|---|---|
| 1 | 0.74487 | 696.6 | 24 |
| 2 | 0.75641 | 730.3, 667.2 | 52 |
| 3 | 0.75995 | 751.8, 684.7, 657.8 | 98 |
| 5 | 0.76265 | 780.8, 708.3, 679.4, 662.8, 651.3 | 167 |
| 10 | 0.76460 | 824.4, 743.2, 711.3, 692.9, 680.3, 670.9, 663.2, 656.9, 651.6, 646.9 | 640 |

## Sections (each: idea, example with numbers, figure that the text reads, links)

Parameters in words on the page: k1 and k2 in 1/s, E1 and E2 in kJ/mol, T in K, V in L, tau in s, J = moles of B out per mole of A in.

1. **A reactor that should not be at one temperature.**  Image first: a cook sears, then simmers.  Table T1 as curves.
   *Figure 1*: A, B, C at the exit against the single temperature, 300 to 400 K.  Read: B peaks at 342.94 K (0.5465); 7 K hotter costs
   5.6 points; at 370 K almost all is C.  Does not show: whether one temperature is the best that can be done.
   *Example 1*: at 342.94 K the tube leaves 30.3 % of A unreacted and has already burned 15.1 % to C.  Both losses at once.
   Links: `reactor-balances` (the tube balance), `levenspiel`.
2. **Speed against selectivity, with two numbers.**  Hand arithmetic, shown in full: k1(330) = 0.01 exp(-6013.6 (1/330 - 1/350)) =
   0.00353, k2(330) = 0.005 exp(-12027 (1/330 - 1/350)) = 0.000623, ratio k2/k1 = 0.18; at 370 K: 0.0253 and 0.0320, ratio 1.27.
   Of each mole of A that reacts now, the fraction kept as B is 1 - (k2/k1)(B/A).  *Figure 2*: that fraction against T for three
   states of the mixture: inlet (B/A = 0: always 1), middle (B/A = 0.5), exit of the optimum (B/A = 1.90).  Read: at the inlet any
   temperature is clean, so be fast; at the exit, 337 K keeps 0.50 of what reacts, 350 K keeps 0.05, 360 K destroys B.
   *Example 2*: exit state A 0.2931, B 0.5575: at 337.36 K k2/k1 = 0.5 exp(-6013.6 (1/337.36 - 1/350)) = 0.262; 1 - 0.262 x 1.902 = 0.50.
   This is the whole physical reason for a falling program, before any optimizer.  Link: `how-do-we-know-k` (Arrhenius).
3. **Cut the tube in pieces.**  The flowsheet of the train (n = 3 drawn).  One number per piece.  *Figure 3*: the 1-, 3- and 10-piece
   optimal staircases against tube volume, with the Pontryagin curve NOT drawn (it is not engine output); instead the 20-piece staircase.
   Read: every staircase falls; the first step rises as n grows (349, 357, 362 K) while the last settles near 337 K.
   *Example 3*: 3 pieces: 349.12, 341.12, 338.33 K, J = 0.55426, +0.78 points.  The same three reversed: 0.52342.
   Link: `optimizers` (what Nelder-Mead and SQP are; not repeated).
4. **More pieces can only help, along a divisor chain.**  A 2-piece program is a 4-piece program with equal neighbors.  *Figure 4*: J
   against n (T2), the chains 1-2-4-8-16 and 1-5-10-20 joined, and the line 0.55902 marked "extrapolated, page arithmetic".
   Read: 45 % of the prize with two pieces, 62 % with three, 88 % with ten; the gap closes like 1/n.  *Example 4*: 2 J_20 - J_10.
   *Example 5*: why 1/n and not faster: the continuous optimum starts at the upper bound, and the first piece must average over the
   steepest part.  State the limit: equal pieces are a choice; unequal pieces (short first) would close faster; not run.
5. **What it costs.**  *Figure 5*: simulator runs against n for the three methods (T2), log axis.  Read: Nelder-Mead 26 to 2228,
   SQP 37 to 2267 (central differences cost 2n runs a gradient), interior point 26 to 492 but with no certificate in five of eleven.
   *Example 6*: at n = 10, 12 s for 600 runs: 20 ms a run of 20 units.  Links: `quasi-newton`, `interior-point`.
6. **Reading the optimizer's verdict.**  Three recorded failures, all with the word "converged" or the right point with a bad verdict
   (T3).  (a) Loose tolerance: J(20) = 0.55708 < J(10) = 0.55717; the nesting rule convicts it without knowing the answer.  (b) Hot
   start, n = 10: "converged" at 0.53259, below the ONE-piece optimum 0.54645; two pieces sit on the 300 K bound.  (c) The right point
   with "line search failed" or "NOT a certified optimum": the optimum is flat (one run: +1 K on piece 5 of ten moves J from 0.5575212 to 0.5574801, 0.004 points).
   *Figure 6*: the staircase of (b) beside the true 10-piece staircase.  Read: two pieces at 300 K, where the tube idles.
   Rule to keep: a program of n pieces must not lose to one of its divisors; restart from the coarser optimum.
   Link: `global-optimisation` (local optima, certificates).  Control 1: selector start = {350 flat, 395 flat, 305 flat, rising}.
7. **When the activation energies are the other way round, or equal.**  E1 = E2: J = 0.5 for four different programs; hand value
   (k1/k2)^(k2/(k2 - k1)) = 2^(-1) = 0.5: only the integral of k1 over the tube counts, a surface of equal optima.  E1 > E2: hot is
   clean.  A tube 40 times shorter at 400 K gives 0.8379 (hand: k1 = 0.733, k2 = 0.0428 1/s at 400 K; (0.733/0.0428)^(0.0428/(0.0428 - 0.733)) = 17.1^(-0.062) = 0.838).  In the long tube: one temperature
   0.4909, three pieces 0.6215 (cold, cold, 365 K), ten pieces 0.7431 (nine cold, 382 K).  Idle first, because B does not exist yet:
   the same three pieces with the hot one first give 0.6012.  *Figure 7*: the three optimal 10-piece staircases (E2/E1 = 2, 1, 0.5).
   *Example 7*: the optimizer is telling you the tube is too long.  Control 2: selector E2/E1 = {0.5, 1, 1.5, 2, 3} over recorded runs.
8. **A second family: one reversible exothermic reaction.**  Hot is fast, cold has the better equilibrium: T6.  *Figure 8 (small)*:
   conversion against the single temperature (peak 0.7449 at 696.6 K) and the 10-piece staircase 824 to 647 K (0.7646, +2.6 %).
   *Example 8*: this is what interstage cooling of a converter approximates with adiabatic beds.  Links: `approach-to-equilibrium`
   (why equilibrium falls on heating; beds in series), `reactor-ladder`.  Limit: a gas tube; the rate is the case's illustrative one.
9. **What the chapter does not do.**  Equal pieces only; no heat-transfer limit on the steps between pieces (each `phaseChanger` is a
   perfect exchanger; duties are in the runs and can be quoted); first-order kinetics; synthetic species; no price on time or energy.
   Box: the same single shooting on a dynamic plant with two profiles, `ctrl16_williams_otto_optimal` (numbers of item 6 above), and
   `uf-virtual-lab` (its optimal-control section, a different control: flux against time).  Link `stiff-chemistry` for the march.

## Problems (with solutions from the tables) and quiz

P1. From T1, estimate the best single temperature and the two losses there; why can a hotter tube not recover the A?  (342.94 K;
    A 0.303, C 0.151; hotter trades A for C faster than for B: 350 K gives A 0.186 but C 0.324.)
P2. Compute the fraction kept as B at the exit of the 10-piece optimum at 337.36 K and at 350 K (0.50; 1 - 0.5 x 1.902 = 0.05).
P3. An optimizer reports J(6) = 0.5560 after J(3) = 0.55426 and J(2) = 0.55213.  Is it wrong?  (No violation: 6 contains 2 and 3 and is
    above both; but T2 gives 0.55655, so it stopped early.  The rule convicts only one way.)
P4. E1 = 100, E2 = 50 kJ/mol, tube fixed.  Explain (300, 300, 365) and predict the order (hot last, 0.6215 against 0.6012 hot first);
    what would you change in the plant?  (Shorten the tube or raise the flow 40 times: 0.838 at 400 K.)
Quiz of seven (right answer; the tempting wrong ones):
1. Why hot at the inlet?  No B to lose, so only speed counts.  (Tempting: "A is more reactive when fresh"; "to preheat".)
2. J(20) < J(10) from one optimizer means: it stopped early.  (Tempting: "20 pieces over-fit"; "more variables, more noise".)
3. Gain of the continuous program over one temperature, base case: 2 %.  (Tempting: 20 %, the size of the temperature swing.)
4. E1 = E2: every program with the same integral of k1 is optimal.  (Tempting: "the hottest"; "the coldest".)
5. E1 > E2 in a tube that is too long: cold first, hot last.  (Tempting: "hot everywhere"; "hot first", worse by 2 points.)
6. "converged" printed by the optimizer proves: its own stopping test was met, nothing about optimality.  (Tempting: "a maximum".)
7. Reversible exothermic reaction: falling, for a different reason: equilibrium, not a second reaction.  (Tempting: "same reason".)

## Tool id, title, place

`optimal-temperature`, title "Temperature program" (two words), level core.  Place: Reaction engineering, node `ideal-reactors`,
right after `approach-to-equilibrium` (its section 8 leans on it), `seeAlso` from the `optimisation` node after `optimizers`.  Why
there: the question is a reactor question; the optimizers are tools it uses and links to.

## Recorder plan

`bin/curate/c523_temperature_rows.py` (`--check`, registered in `generated_artefacts.py`), writing every case into a temporary folder:
the three isomer records, the train for n in {1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20}.  Runs: 10 single-temperature points (figure 1,
plus the axial profiles of B for the 1- and 10-piece optima, from the `profiles` block of the result JSON); T2 with nelderMead and sqp
at every n and interiorPoint at every n (keep verdict and exit code as data); T3 (four starts at n = 3 and 10; two loose tolerances
at six n); T4 (3 feeds x 3 n, 2 ratios x 3 n, E1 = E2 four starts, E1 > E2 at n = 1, 3, 10 and the three orderings, feed 40);
T6 (8 points and five optimizations); one `choupoBatch` replay of the 3-piece optimum (copy of `batch03_consecutive`, recipe of two
`setParameter` events at 56.226 and 113.069 s, end 170.125 s, `deltaT 0.1`).  Measured wall time of all of it here, serial, beside
other sessions: about 19 minutes (T2 alone 9.6 min; SQP at n = 16 and 20 are 82 and 117 s and can be dropped to n <= 12).
The recorder FAILS if: any J differs between methods beyond 2e-7 where both certify; a mass or element closure is not 100 %; the
hot-start run at n = 10 or the loose run at n = 20 stops being below its divisor (then the section 6 text must change: the engine
was fixed).  ctrl16 is quoted from its shipped `optimization_history.csv`, not re-run.

## Theory Guide section to write

`\label{sec:optimal-temperature-program}` (Theory Guide, reactors part, after sec:pfr-integrator), with a short
`\label{sec:optimal-temperature-reversible}`.  Equations as implemented:
* piece i: dF_j/dV = sum_r nu_rj k_r(T_i) c_j, c_j = F_j / Q_loc, isothermal at the piece's inlet temperature
  (`src/unitOperations/reactor/PFR.cpp:839` thermalMode; `:1003-1004` concentrations from the local liquid volumetric flow; multi-reaction
  path from `:788`); Q from the liquid molar volume V = Vliq Rackett(T)/Rackett(298.15) (`src/thermo/ThermoPackage.cpp:3719`).
* the step between pieces: `phaseChanger` with `outletT` (`src/unitOperations/heatTransfer/PhaseChanger.cpp:397`).
* the problem: max over T_1..T_n in [T_lo, T_hi] of x_B(exit); `OptimizationDriver::runNelderMead` (`OptimizationDriver.cpp:805`),
  `runSqp` (`:1690`), `runInteriorPoint` (`OptimizationDriverIP.cpp:286`); objective path through `ResponseExtractor` (`x_<c>`, .cpp:131).
* Nelder-Mead clips a trial point to the box (`src/solver/NelderMead.cpp:42-50`) and stops on the simplex diameter scaled by the bound
  width (`:229-250`) or on the range of f (`:253-255`): the two verdicts of section 6.
* the nesting inequality J*(n) >= J*(d) for d dividing n (proof: repeat each value n/d times); the stationarity condition written
  once for reference (E1 k1 A (lambda_B - lambda_A) = E2 k2 B lambda_B), stated as NOT solved by the engine; the E1 = E2 value
  (k1/k2)^(k2/(k2 - k1)).  Validity: first order, equal pieces, perfect exchangers.  Sources below.
Also: EduTools Guide section, `docs/tutorials-catalogue.md` unchanged (no shipped case), `docs/ai` file, capability index, PDFs.

## References (verified)

* Bilous, O.; Amundson, N. R. (1956). Optimum temperature gradients in tubular reactors, I. Chem. Eng. Sci. 5, 81-92.
  doi 10.1016/0009-2509(56)80021-3 (api.crossref.org, title/authors/volume/pages matched; text not read).
* Denbigh, K. G. (1958). Optimum temperature sequences in reactors. Chem. Eng. Sci. 8, 125-132. doi 10.1016/0009-2509(58)80043-3
  (crossref matched; not read).
* Vassiliadis, V. S.; Sargent, R. W. H.; Pantelides, C. C. (1994). Solution of a class of multistage dynamic optimization problems. 1.
  Ind. Eng. Chem. Res. 33, 2111-2122. doi 10.1021/ie00033a014 (crossref matched; not read) -- piecewise-constant controls.
* Levenspiel (1999), already in `lessonReferences.json` (key `levenspiel`); the builder reads its chapter on temperature effects in
  `~/Choupo-Literature` before citing a page.  Williams and Otto (1960), doi 10.1109/tce.1960.6367296, for the closing box.

## Risks

* The prize is 2 %: a reader may ask why bother.  The page must lead with the reason for the shape and the reading of verdicts.
* Section 6 depends on two engine misbehaviours staying as they are; the recorder check above turns a fix into a visible failure.
* Synthetic isomers: three case-local records with an invented formation block; say so on the page (the engine announces them).
* Timings are from a loaded machine; show runs, not seconds, as the main cost.
* The continuous limit on the page is an extrapolation by page arithmetic; the Pontryagin value stays in the design note and tests.
* The reversible section uses the case's illustrative rate; its numbers show the shape, not a shift converter.

## Engine findings (nothing fixed)

1. Nelder-Mead reports `converged (tolX (simplex diameter))` at J = 0.5325856 (n = 10, start 395 K flat, 2541 runs) where J = 0.5575212
   exists and even one piece gives 0.5464532; two variables end clipped at the 300 K bound (`NelderMead.cpp:42-50`, verdict `:248-250`).
2. `interiorPoint` ends "NOT a certified optimum", exit code 1, on 5 of 11 smooth box-bounded problems, the ONE-variable one included
   (200 iterations, 308 runs for n = 1), each time at the objective the other two methods certify.
3. SQP from 395 K flat (n = 3) reaches the optimum and prints `stopped (line search failed)`.
4. With `tolF 1e-3` (the setting ctrl16 ships) Nelder-Mead prints `converged` at J(20) = 0.5570752, below its own J(10) = 0.5571692.
5. PFR result banner: `F_out = 0.0010 kmol/h` for an outlet of 1.0 kmol/h (KPI `F_out_kmol_h` = 1; the shipped pfr03 prints 0.0006), and
   `Reactions: 2 (RK4, 200 steps)` two lines after `integrator seulex (adaptive, rtol 1e-8): 366 accepted steps`.
6. `phaseChanger` advisory at 20 bar on a species with Pc 40 bar: "no saturation dome at 20 bar (critical pressure 40 bar: at this
   pressure it is above its critical point...)".  The synthetic record's Antoine law gives less than 20 bar at Tc; the sentence states a
   wrong cause.  (All runs of this note are at 5 bar.)
7. No batch route for an optimized recipe: `choupoBatch` reads no `outerDict`; `dynamicCSTR` cannot hold T with a reaction.
8. The optimization driver has no multistart option (none found in `OptimizationDriver.cpp`); section 6 restarts by hand.
9. ctrl16 (not re-investigated): the hole of the 11-24 audit stands; its header's "Raise K and watch it close further" is untested.

## Built, and measured again (2026-12-24)

The chapter `optimal-temperature` follows these where they differ from the text above.

* The recorder `bin/curate/c523_temperature_rows.py` makes about 225 runs, two at a time.  `--check` runs a declared subset and names the rows it
  checked.  It refuses, in words, if the hot start with ten pieces or the loose tolerance with twenty pieces stops failing.
* SQP stops at n = 12.  The cost shown is the number of runs, never seconds.
* Section 6 convicts before it shows a right answer.  Added runs: the two cold pieces of the hot start 10 K warmer (0.53634, against 0.53259: the answer was
  not even the best one near itself), each set half-way between its neighbors (0.54553, still below one temperature, because the other eight were tuned to the
  cold ones), and the restart from the best program with half as many pieces (0.55752 for ten).
* A good start does not repair a loose tolerance.  With `tolF 1e-3` and the start at its own ten-piece program the search gives 0.55739 for twenty pieces: above its own
  ten, and still below the 0.55752 of the tight search with ten.  The page says both parts of the remedy, the start and the tolerance.
* Nelder-Mead is not the method that gains with more pieces.  From 2 to 12 pieces its runs grow 20 times, those of SQP 8 times; a certified interior-point run is the
  cheapest at every n above 1.  At n = 1 the interior point needs 308 runs and does not certify.
* The mass closure of the shift rows is 100.002 %, not 100.000 %: the molar masses of the four records are rounded (46.025 against 46.026 per pair).
* `ctrl16` ships no optimization history, so the recorder runs it: 546.813 in 530 runs, the numbers of this note.
* Section 7 gained two curves of the yield against one temperature, at 1 and at 40 kmol/h, and section 8 the curve of a tube of 300 L, which stands for equilibrium.
* A fifth problem was added (slower and faster flow); the figure of section 7 shows one program at a time beside the base program, because five staircases hide one another.
