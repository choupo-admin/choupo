# C1062 (1 of 2): a chapter that asks the plant, then tunes a loop from the answer

Status: design, 2026-12-24.  EduTools only; no engine change, no shipped case change.  BUILT FIRST of the two (see the end).
Tool id `plant-test`, title "Test and tune", only child of the empty node `identification` (branch 7).
Scratch runs: `/tmp/claude-0/s/399902235431/scratchpad/c1062/` (generator `tools/mk.py`, one script per table, named below).

## The engineering question

A composition controller is to be installed on a reactor.  Nobody knows which gain to type.  You are allowed ONE test on the
running plant.  What do you do to the jacket, what do you read from the record, and how far can you trust the three numbers
you read when you close the loop tomorrow, through an analyzer that was not there during the test?

## Bad news first (what in the brief is wrong or cannot be done)

1. **Confirmed: no chapter tunes a controller from a plant test.**  `bode` only cites the `reactionCurve` operation in a limit
   (bodeLesson.ts:393-400); `loop-placement` declares "the PI recipe is an assumption" (loopPlacementLesson.ts:306-311).  The
   Theory Guide HAS the section (`sec:reactioncurve`, docs/theoryGuide.tex:58243) and the case exists; the EduTools have nothing.
2. **`choupoCtrl` identifies nothing and tunes nothing.**  It integrates and publishes SP/PV/MV finals only.  The identification
   is a property operation run afterwards by `choupoProps`: `reactionCurve` (src/propertyOps/ReactionCurve.H).  It fits K, tau,
   theta by regression, publishes the hand two-point construction beside it, and three cited rules (Ziegler-Nichols open loop,
   Cohen-Coon, IMC/lambda) in PI and PID forms.  So gain, time constant, dead time and the rules are ENGINE numbers, not page
   arithmetic.  The engine's two points are 35.3 % and 85.3 % of the rise (Sundaresan and Krishnaswamy 1978), not 28.3/63.2.
3. **`ctrl08_prbs_ident` is not an identification.**  Its PRBS drives the DISTURBANCE (feed temperature) with the PID closed, and
   no operation analyzes the record.  The chapter needs a PRBS on the jacket with the loop open: the recorder writes it from
   ctrl17 (one `Signal` block).  The analysis of a PRBS record is not in the engine: it is a correlation (statistics, stated).
4. **The engine has no noise.**  No measurement noise anywhere in src/control or src/dynamicDriver.  "Noise spoils the reading"
   is shown with what the engine can run: an unmeasured disturbance (PRBS on the feed temperature) during the step test.
5. **"Bad numbers" do not break this loop.**  The plant has no transport delay.  Three times the Ziegler-Nichols gain still
   settles (overshoot 54 %, jacket on both limits); proportional gain up to 1e7 K never goes unstable at a 1 s sample.  What
   breaks the loop is an instrument added after the test (section 6).  The chapter says this instead of inventing a failure.
6. **A PID setpoint is a constant** (PIDController.cpp:58): there is no setpoint step inside a run.  Every closed-loop run here
   starts from the settled instant of the open-loop run (the recorder copies `<2995>/` to `0/`) with the new setpoint.
7. **The controller cannot read the variable the test identified.**  The trajectory publishes `reactor.n_compB` (kmol); the PID
   reads `x_compB` (mole fraction; DynamicCSTR.cpp:1399-1405), which the trajectory does not carry.  Total holdup is constant
   (0.012 kmol, checked on four rows), so Kc[K per mole fraction] = Kc[K/kmol] x 0.012.  The page shows this conversion.
8. **Cases of the brief not used**: ctrl18/19/20/24/25/26 already have homes (`tank-response`, `bode`); ctrl21/22 levels are
   integrating and `reactionCurve` refuses a response that does not settle.  ctrl01/02 give the plant; ctrl17 is the base.

## What already has a home, and what is left

| topic | home (tool, section) | what it shows there |
|---|---|---|
| first-order lag, tau = holdup/throughput | `tank-response`, "A tracer at constant volume" | 1 - exp(-t/tau) on ctrl26, tau 240 s |
| integrator against self-regulating | `tank-response`, "Integrator or self-regulating"; `loop-placement`, "Level as an integrating variable" | the outlet law decides |
| one sine, amplitude ratio and phase | `tank-response`, "The same experiment in frequency"; `bode`, sections 1-5 | engine sweep on ctrl19/20 |
| dead time as a block; PID as a block; margins | `bode`, "Gain, integrator and dead time", "The PID controller as a block", "The open loop" | constructions, no closed-loop run |
| which valve for which variable | `loop-placement`, `column-control` | pairing, relative gain |
| PID law, derivative on PV, anti-windup | Theory Guide `ch:pid` | equations |
| reaction curve, FOPDT, three rules | Theory Guide `sec:reactioncurve` only | no EduTools chapter |
| **left to teach** | **this chapter** | the test, the hand reading, the rules, the closed loop that judges them, the cost of a test, PRBS, a spoiled reading, the model's shelf life |

Enough is left for a full chapter: all nine sections below rest on runs nobody shows today.

## Measured (engine of 2026-12-24, native, scratch copies; every run 0.1 to 2.5 s)

Plant: ctrl17/ctrl01's 1 L jacketed reactor, feed 5e-5 kmol/s at 320 K, A -> B, UA 50 W/K, synthetic components (the engine
announces "NOT a real substance"; valid 300 to 400 K).  Base: jacket 320 K, reactor 320.759 K, n_B 2.0406e-4 kmol (x_B 0.017005).

**T1. The shipped test** (`choupoCtrl` 2.4 s, then `choupoProps` 0.4 s, on a copy of ctrl17_step_reaction_curve).

| response | step, K | K | tau, s | theta, s | two-point tau / theta, s | rmse/dy |
|---|---|---|---|---|---|---|
| n_B, kmol/K | +5 | 1.2399e-5 | 238.8 | 25.9 | 232.9 / 32.8 | 0.0028 |
| n_B | -5 | 1.2398e-5 | 239.9 | 22.6 | 234.3 / 29.1 | 0.0025 |
| n_B | +20 | 1.8340e-5 | 232.8 | 31.5 | 225.9 / 39.4 | 0.0034 |
| n_B | -20 | 1.8336e-5 | 239.4 | 18.8 | 234.2 / 24.8 | 0.0021 |
| T, K/K | +5 | 0.9390 | 27.06 | 0.007 (not resolved, grid 5 s) | 26.9 / 0.37 | 0.00016 |
| T | +20 | 0.9613 | 27.98 | 0 (lower bound) | 27.9 / 0.26 | 0.00052 |

Published spreads: K 0.387 (n_B) and 0.023 (T); theta 0.52 (n_B).  For T the engine REFUSES Ziegler-Nichols and Cohen-Coon.
Hand check of the two-point reading (my interpolation in `reactionCurve.csv`, segment 1): 35.3 % at 132.26 s, 85.3 % at 479.91 s;
tau = 0.67 (479.91 - 132.26) = 232.9 s; theta = 1.3 x 132.26 - 0.29 x 479.91 = 32.8 s.  Equal to the engine's columns.

**T2. Settings from the +5 K step** (engine `reactionCurveTuning.csv`; last two columns are x 0.012 kmol and Kp/Ti).

| rule, PI | Kc, K/kmol | Ti, s | Kc K | Kp, K | Ki, K/s |
|---|---|---|---|---|---|
| Ziegler-Nichols | 668 437 | 86.35 | 8.29 | 8021.2 | 92.89 |
| Cohen-Coon | 675 158 | 70.39 | 8.37 | 8101.9 | 115.1 |
| IMC, lambda = tau | 80 653 | 251.77 | 1.00 | 967.83 | 3.844 |

Hand check: 0.9 x 238.80 / (1.23989e-5 x 25.932) = 668 400 K/kmol; 3.33 x 25.93 = 86.4 s.

**T3. The loop closed with each** (`tools/a.py`, `q.py`; x_B setpoint 0.017005 -> 0.022169, the +5 K state; feed -5 K at 1500 s;
jacket limits 280 to 420 K; overshoot, 5 % settling time and IAE are page statistics on the 5 s record).

| settings | overshoot, % | settles (5 %), s | decay ratio | jacket range, K | reactor peak, K | IAE after feed step, 1e-3 s |
|---|---|---|---|---|---|---|
| Ziegler-Nichols PI | 40.7 | 220 | 0.06 | 310.9 to 363.5 | 345.3 | 6.5 |
| Cohen-Coon PI | 47.5 | 220 | | 308.0 to 364.9 | 346.4 | 6.1 |
| IMC PI | none (-0.3) | 720 | | 320.0 to 325.6 | 325.7 | 158.5 |
| Ziegler-Nichols PID | 34.8 | 225 | | 316.6 to 374.5 | 344.3 | 3.8 |
| 3 x Ziegler-Nichols gain | 54.2 | 210 | | 280 to 420 (both limits) | 359.0 | 2.2 |
| 0.2 x Ziegler-Nichols gain | 20.8 | 435 | | 320.0 to 331.0 | 330.7 | 42.3 |

The final jacket is 325.0 K: a 5 K move.  Ziegler-Nichols gets there by swinging the jacket 43.5 K and the reactor 24.6 K.

**T4. The analyzer added after the test** (`tools/r.py`): x_B read at the end of a sample line of five well-mixed cells in series,
12 s each (60 s of line) or 24 s each (120 s); cells are `dynamicCSTR` units with no reaction and UA 0, routed product -> cell1...

| line | identified through the line: K, 1/K; tau; theta | old Ziegler-Nichols (Kp 8021) | new ZN | new Cohen-Coon | new IMC |
|---|---|---|---|---|---|
| none | 1.033e-3; 238.8; 25.9 | 40.7 % | | | |
| 60 s | 1.033e-3; 241.9; 86.6 | never settles: last 600 s x_B swings 0.0169 to 0.0584, jacket to 280 K, reactor to 377 K | Kp 2431, Ti 288.5: 43.1 %, decay 0.12 | Kp 2512, Ti 166.6: 80.6 %, decay 0.26 | Kp 968, Ti 285.2: no overshoot |
| 120 s | 1.034e-3; 252.6; 139.3 | runs away past 400 K (engine announces the property range): not shown | 21.1 % | 70.6 %, decay 0.31 | none |

Second route for "never settles" (hand, linear): plant 1.033e-3/((240 s + 1)(27 s + 1)), five lags of 12 s, PI with Kc K = 8.29
and Ti = 86.35 s.  Phase reaches -180 degrees near 0.0137 rad/s; the loop gain there is 8.29 x 1.309/(3.44 x 1.066 x 1.069) = 2.8,
above 1.  The linear loop grows; in the run the jacket limit stops the growth.

**T5. A test at the base point without leaving it** (`tools/p.py`): `Signal` prbs on the jacket, 320 +/- 2.5 K, bit 30 s, 7 registers
(127 bits = 3810 s per period), three periods (0.1 s of run).  Correlation of the second period, sampled at the end of each bit.

| | +5 K step, held 3000 s | PRBS +/- 2.5 K |
|---|---|---|
| largest move of n_B from base | 30.4 % (and it stays there) | 7.8 % |
| mean n_B over the test | +30 % at the end | +0.44 % |
| gain, kmol/K | 1.240e-5 | 1.104e-5 (a +1 K step gives 1.122e-5: the PRBS reads the local gain) |
| time to 63.2 % | 265 s (two-point curve) | about 270 s (rebuilt step response: 0.582 at 240 s, 0.630 at 270 s) |
| reactor T gain; first weight | 0.9390 | 0.9352; 0.671 = 1 - exp(-30/27.06) = 0.670 |
| plant time used | 3000 s per step | 7620 s (one period to settle, one to read) |

With +/- 5 K the PRBS gives 1.119e-5 and moves n_B by 16.2 %.  Bit 60 s, 6 registers: 1.108e-5.

**T6. A spoiled reading** (`tools/g.py`, `h.py`): the +5 K test again with the feed temperature moving as a PRBS (bit 60 s, 5 registers).

| feed moves by | engine at tolerance 0.005 | at tolerance 0.5: K, kmol/K | tau, s | theta, s | rmse/dy | Ziegler-Nichols Kc, K/kmol |
|---|---|---|---|---|---|---|
| 0 | fits | 1.240e-5 | 238.8 | 25.9 | 0.0028 | 668 437 |
| +/- 1 K | REFUSES: "stepped while the plant was still moving" (0.0064) | 1.249e-5 | 234.0 | 27.4 | 0.0076 | 614 119 |
| +/- 3 K | refuses (0.018) | 1.268e-5 | 224.1 | 31.1 | 0.020 | 511 858 |
| +/- 10 K | refuses (0.054) | 1.337e-5 | 197.3 | 40.9 | 0.060 | 324 435 |

On the same +/- 10 K record the temperature response "finds" a dead time of 7.1 s (true: none) and R2 falls to 0.18.
A test held 600 s or 1000 s after the step is refused: "will not report a time constant for a response that has not finished".

**T7. The same plant asked with other steps** (`tools/g.py`): +1 K: K 1.122e-5, theta 24.1; +2: 1.150e-5, 24.3; +5: 1.240e-5, 25.9;
+10: 1.408e-5, 27.5; +20: 1.834e-5, 31.5; -20: 18.8 s.  tau stays 233 to 240 s.  The base-point Ziegler-Nichols settings at
hotter setpoints (x_B 0.0476, 0.08, 0.15): overshoot 33, 34, 46 %, decay 0.10, 0.13, 0.06, jacket on both limits each time.

## Sections

1. **One step on the jacket.**  Idea: open the loop, move the valve once, wait.  Example: +5 K at 3000 s; reactor 320.76 -> 325.45 K;
   n_B 2.041e-4 -> 2.660e-4 kmol.  Figure 1: jacket, T and n_B against time, the four steps of T1 (two panels).  Read: T is done in
   about 2 min, the composition in about 20; the composition starts flat.  Not shown: any controller.  Link `tank-response`.
2. **Three numbers with a ruler.**  Gain = change of output / change of input (6.197e-5/5 = 1.239e-5 kmol/K); the two points
   (132.3 s and 479.9 s) give 232.9 s and 32.8 s; the engine's regression gives 238.8 and 25.9.  Figure 2: the +5 K curve
   normalized 0 to 1 with the two horizontal lines, the two times, the fitted model over it.  Read: the model starts late and
   then follows; the hand reading and the fit differ by 6 s in tau and 7 s in theta, and that is the precision of the method.
3. **Where a dead time comes from.**  Nothing in this reactor is a pipe.  The jacket heats the liquid (27 s), the warm liquid
   reacts faster (239 s): two lags in a row look like a delay and a lag.  theta 25.9 s sits beside the small lag 27.1 s.  Figure
   3: normalized T and n_B curves, first 300 s.  Read: n_B starts with zero slope while T rises.  Example: the engine refuses
   Ziegler-Nichols for the T loop because theta (0.007 s) is below the 5 s grid.  Link `bode` ("Gain, integrator and dead time").
4. **Three rules, three controllers.**  Table T2 with each formula as implemented and its hand check; the unit trap (x 0.012).
   The rules differ by 8.3 in Kc K.  Figure: none (a table read row by row).  Link Theory Guide `sec:reactioncurve`.
5. **The loop judges the rules.**  Table T3.  Figure 4: two panels, x_B and jacket against time for the three PI settings.
   Read: the fast rules reach the setpoint in 4 min by moving the jacket 43 K for a 5 K result; IMC takes 12 min with 5.6 K.
   The quarter decay the 1942 rule aims at does not appear (0.06), because the delay of the model is a lag in the plant.
   CONTROL 1: selector of the rule (recorded runs).  Not shown: which is "right"; that depends on what the jacket may do.
6. **The test must include the instrument.**  Table T4, 60 s line.  Figure 5: the old settings through the analyzer (swinging
   between the jacket limits) and the three settings identified through it.  Read: theta went from 26 to 87 s and the same
   rules now give a third of the gain; Cohen-Coon shows its quarter decay (0.26).  CONTROL 2: analyzer line absent / 60 s.
   Link forward to `loop-instruments` (C1062 part 2), which takes the instrument apart.
7. **What a test costs, and many small pulses.**  Table T5.  Figure 6: left, the PRBS and n_B (stays within 7.8 % of base); right,
   the step response rebuilt by correlation over the reaction curve of section 2.  Read: same shape, gain 11 % lower because
   the pulses stay at the base point.  The page states the statistic: covariance of input and output at each lag, divided by
   the input variance, summed.  It costs 2.5 times the plant time and tells nothing about other operating points.
8. **A reading spoiled.**  Table T6.  Figure 7: the +5 K curve clean and with the feed moving +/- 10 K, each with its fit.
   Read: the fit moves theta from 26 to 41 s and halves the Ziegler-Nichols gain; the engine refuses the record at its default
   tolerance and says why.  Also: a test stopped early is refused; theta is known only within the 5 s grid.
9. **The model of today.**  Table T7.  Figure: K against step size (five points) with the up and down dead times.  Read: K grows
   48 % from +5 to +20 K (Arrhenius); the loop still settles at hotter setpoints because the rule left margin and the jacket
   limits act.  Limits said plainly: a surrogate of one step at one operating point; synthetic substances; no delay unit.

Figures: 7 with numbers above (section 4 has a table, section 9 a small chart).  Worked examples: one per section 1 to 8.

## Problems (with solutions from the tables)

1. From Figure 2's two times compute tau and theta, then the Ziegler-Nichols PI settings in the controller's units.
   (232.9 s, 32.8 s; Kc = 0.9 x 232.9/(1.239e-5 x 32.8) = 515 800 K/kmol = 6190 K; Ti 109 s: 23 % below the regression's gain.)
2. The jacket may not exceed 330 K.  Which row of T3 can be used as it is?  (IMC: 325.6 K; 0.2 x ZN reaches 331.0 K.)
3. An analyzer adds 60 s of line.  Estimate the new Ziegler-Nichols gain before any test by adding 60 s to theta.
   (0.9 x 238.8/(1.033e-3 x 85.9) = 2422 K against the engine's 2431 from the real test: for this line, adding works.)
4. A PRBS of 127 bits of 30 s is proposed for a plant with tau = 40 min.  What is wrong?  (The period, 64 min, is shorter
   than the time the response needs to die, about 5 tau = 200 min; the correlation folds over itself.  Lengthen the bit.)

## Quiz (7; right answer first, then why the wrong ones tempt)

1. Why is the loop opened for the test?  Right: with a controller acting, the record contains the controller.  Tempting: "to
   protect the plant" (the opposite is true), "because PID is nonlinear".
2. The composition curve starts flat.  Right: a second lag in series.  Tempting: "a pipe delay" (looks identical on the curve).
3. Three rules give gains 8 times apart.  Right: they aim at different responses; none is the plant's property.  Tempting:
   "two of them are wrong", "average them".
4. The loop tuned on the reactor oscillates with the analyzer.  Right: the dead time tripled and the test did not see it.
   Tempting: "the gain K changed" (it did not: 1.033e-3 both times), "integral action is too slow".
5. PRBS against a step.  Right: same shape for a quarter of the excursion, at more plant time.  Tempting: "PRBS is always
   better", "PRBS gives the gain at every operating point".
6. The engine refuses a record with a moving feed.  Right: a gain is a ratio of two steady states.  Tempting: "the fit did
   not converge", "relax the tolerance and trust the result" (theta then reads 41 s for 26).
7. K is 48 % larger for the +20 K step.  Right: the plant is not linear; the model holds near its test.  Tempting: "a
   regression error", "use the larger K to be safe" (larger K gives a SMALLER controller gain: safe but slow).

## Recorder plan

`bin/curate/c1062_identification_rows.py` (`--check`, registered in `generated_artefacts.py`).  Writes every case in a temporary
folder from `tutorials/ctrl/ctrl17_step_reaction_curve` (flowsheetDict, controlDict, propsDict edited; `0/` copied from the
instant 2995 of the first run; cell states written in the internal-state grammar).  Runs: 1 shipped test + props; 6 closed
loops (T3); 2 identifications and 5 loops through the analyzer (60 s only on the page); 1 PRBS (3 periods) + its correlation;
4 disturbed tests + props at two tolerances; 2 short tests; 5 step sizes; 3 hot setpoints.  About 35 runs, under 1 minute in
all (each 0.1 to 2.5 s; one process at a time).  `solutionControl { write false; }` in every run except the first.
The recorder keeps curves at the write interval and the statistics it computes (overshoot, settling, IAE, decay ratio,
correlation weights), each defined in one function and stated on the page.

## Theory Guide

`sec:reactioncurve` exists and stays the home of the model and the rules.  New section `sec:plant-test-closed-loop`:
* the two-point reading, ReactionCurve.cpp:490-496; the three rules as implemented, ReactionCurve.cpp:813-818 (Ziegler-Nichols),
  830-840 (Cohen-Coon), 859-862 (IMC with first-order Pade); refusals 804-812, 823-829.
* from (Kc, Ti, Td) to the controller's (Kp, Ki, Kd) = (Kc, Kc/Ti, Kc Td), PIDController.cpp:60-76; the law and the
  conditional integration, PIDController.cpp:116-138; the unit conversion by the constant holdup.
* the statistics of a closed-loop record (overshoot, 5 % settling time, IAE, decay ratio) as the recorder defines them.
* PRBS: the sequence, Signals.H:143-166; for a maximal-length sequence of N bits of amplitude a, covariance of input and output
  at lag k equals a^2 (N+1)/N^2 (N h_k - sum h), so h_k follows up to a constant fixed by a tail where the response is zero.
* a line of n well-mixed cells as an approximation of a delay, and why it is not one.
EduTools Guide section, `docs/ai` file, capability index, tutorials catalogue (the chapter adds no shipped case), PDFs.

## References (verified)

* Ziegler and Nichols 1942, Trans. ASME 64(8), 759-765, doi 10.1115/1.4019264: in lessonReferences.json (crossref).
* Cohen and Coon 1953, "Theoretical Consideration of Retarded Control", vol. 75, 827-834, doi 10.1115/1.4015451: Crossref today
  (indexed under the publisher's later journal name; authors, title, volume, pages, year match).
* Rivera, Morari and Skogestad 1986, Ind. Eng. Chem. Process Des. Dev. 25, 252-265, doi 10.1021/i200032a041: Crossref today.
* Sundaresan and Krishnaswamy 1978, Can. J. Chem. Eng. 56, 257-262, doi 10.1002/cjce.5450560215: Crossref today.
* Seborg, Edgar, Mellichamp and Doyle 2017, 4th ed.: in lessonReferences.json (library copy).  The builder reads the chapters
  on empirical models and on PRBS in the library copy before citing a page; I did not open it.
* Skogestad 2003, J. Process Control 13, 291-309, doi 10.1016/S0959-1524(02)00062-8: Crossref today; optional (two lags read
  as lag plus delay), only if the builder reads it.

## Risks

* Statistics on a 5 s record: the recorder should write at 1 s for the closed loops; overshoots may move by a point.
* The correlation is the only analysis not made by the engine.  It is statistics, but it is close to a second identification;
  the page must call it a check of shape against the engine's curve and never quote a tau from it as an engine number.
* The 120 s line leaves the 300 to 400 K validity of the synthetic components; keep it off the page.
* Cell initial states are authored by the recorder; a change of the internal-state grammar breaks it (the `--check` catches).
* Section 6 overlaps part 2 by design; this chapter keeps one line and one picture, the mechanism lives in `loop-instruments`.

## Engine findings (for the owner; nothing fixed)

1. PID setpoint is a constant; no `Signal`/`Schedule` can drive it (PIDController.cpp:58).  A setpoint step needs a restart.
2. `reactionCurve` identifies on trajectory columns (`reactor.n_compB`, kmol), the PID measures `x_compB`, which the trajectory
   does not publish: the published Kc (668 437 K/kmol) cannot be typed into the controller without a conversion the user
   must find (x 0.012 kmol here).
3. `ctrl08_prbs_ident` is named an identification experiment; its PRBS is a disturbance under a closed loop and nothing reads it.
   No operation identifies from a PRBS record, and none from a response that does not settle (a level).
4. `choupoCtrl` publishes no closed-loop performance number (overshoot, settling time, integral of error); every chapter that
   judges a loop computes them outside the engine.
5. PIDController.cpp:123-136: the integral is advanced AFTER the output is computed, so the integral action lags one sample
   (no visible effect at 1 s on these loops; it is visible in principle at long sample times).
6. No transport-delay unit (already said by `bode`); a delay can only be approached by cells in series.

## 2026-12-24: what the build changed

* **Mole percent throughout.**  The page works in mol % of B and in K of jacket per mol %; the engine's K/kmol appear in one paragraph of Example 4.
* **The old settings through the line.**  With the full setpoint step the reactor leaves 300 to 400 K after 142 s (it falls to 284 K), so the
  "last 600 s" of the first draft were numbers outside the data.  The page shows a step of 0.01 mol %, whose swings rise 0.026, 0.136 and 0.80 mol %
  above the setpoint, and cuts it at 832 s, when the range is left.  The loop by hand gives an amplitude ratio of 2.5 at half a turn, 0.42 with the new settings.
* **The hotter state.**  The full setpoint step also leaves the range there.  Both states are compared with a step of 0.2 mol %.
* **A spoiled test is a cloud, not a number.**  The first draft had one test and "half the gain".  The direction depends on the moment of the step: 31 starts are run,
  the Ziegler and Nichols gain comes out between 53 and 171 with jumps of 3 K, and at 10 K eight of the 31 fits find no usable dead time.
* **What Ziegler and Nichols were after** is measured: the area of the error after the colder feed is 0.6 against 15.8 mol % s for IMC.
* **Problem 2** has one answer, IMC: a fifth of the Ziegler and Nichols gain reaches 331 K.
* The pulses are compared with a step of 1 K and with the derivative of the steady balances (0.0912), not only with the 5 K step.
* Added at the end of Example 9: with the sample line and the settings of 320 K, the gain of 340 K brings the loop by hand to 0.98.
* `bin/curate/c1062_loops.py` writes a case, runs it and computes the statistics of a loop; it is meant to be imported by a second recorder.
* The control book is cited for further reading, with no page and for no number.
