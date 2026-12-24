# C1062 (2 of 2): a chapter on what stands between the process and its controller

Status: design, 2026-12-24.  EduTools only; no engine change, no shipped case change.  Built SECOND, after `plant-test`.
Tool id `loop-instruments`, title "Loop instruments", only child of the empty node `instrumentation` (branch 7).
Scratch runs: `/tmp/claude-0/s/399902235431/scratchpad/c1062/` (`tools/b.py` builds the cases; one script per table, named below).

## The engineering question

A temperature loop was tuned on the reactor itself and it is perfect: no overshoot, settled in 18 s.  Then the thermometer goes
into a pocket, the pocket loses a little heat to the room, the signal is noisy, somebody adds a filter, and the controller
is moved to a slower card.  The controller still shows a good trend.  What is the reactor really doing, and which of these five
changes can the panel not see?

## Bad news first (what in the brief is wrong or cannot be done)

1. **The engine has no instrument model at all.**  Read in src/control (Controller, PIDController, SignalController,
   ScheduleController, signal/) and src/dynamicDriver: the PID reads the unit's state exactly (`getCV`, PIDController.cpp:111)
   and writes the manipulated variable exactly (`setMV`, :137).  There is NO measurement lag, noise, dead time, filter,
   quantization, range or span, drift, and NO valve dynamics, stiction, deadband, rate limit or fail position.  What exists:
   output limits with conditional integration (PIDController.cpp:129-136), derivative on the measurement (:117-126), and a
   fixed sample time (`deltaT`; with `timeStepping adaptive` the plant is integrated finely between samples,
   DynamicDriver.cpp:568-575).  There is no transport-delay unit either (`bode` already says so).
2. **A chapter is still honest with engine runs, because an instrument can be built from units.**  A thermometer pocket, a
   sample cell and a filter volume are small well-mixed vessels: a `dynamicCSTR` with no reaction, routed after the reactor,
   with the PID measuring in it.  Measured below: this gives lag (one cell), an approximate dead time (cells in series), a
   steady reading error with a physical cause (a cell that loses heat to the room), and noise that only the sensor sees (the
   room temperature of that cell driven by a PRBS).  Sampling and actuator limits are native.  Six of the brief's items run.
3. **What cannot be shown and must not be drawn as if computed**: quantization and range/span (hand arithmetic only, stated),
   drift in time (only a constant error), integral windup (the protection cannot be switched off), stiction, deadband, valve
   lag, rate limit, fail position.  The valve half of the brief shrinks to ONE section (limits) plus links to `control-valve`.
   The chapter is a sensor chapter with a short valve end; the title says "instruments", the text says which.
4. **"One closed loop" holds**: every run is the ctrl01 reactor (temperature by the jacket), the same controller settings, one
   change at a time.  The composition loop through an analyzer line belongs to `plant-test`, section 6.
5. **The noise is not white and not a sensor's electronics.**  It is a heat-loss fluctuation of the pocket (PRBS, bit 2 s).
   The page says so; the lesson (noise passes through the controller to the valve and to the process) does not depend on it.
6. **Synthetic substances** (the engine announces it; valid 300 to 400 K).  Two unstable runs leave that range: the page shows
   them only until they reach it.

## What already has a home, and what is left

| topic | home (tool, section) | what it shows there |
|---|---|---|
| temperature scale, fixed points, two instruments that agree and are both wrong | `thermometer-trust`, sections 1-7 | gas thermometer, ITS-90, shared error; no loop |
| valve characteristic, authority, installed gain, rangeability, choking | `control-valve`, sections 1-8 | static, on a pumped line |
| fail position | `control-valve`, "Fail position on loss of actuator air" | authored text, six services |
| stiction and hysteresis | `control-valve`, limit "Stiction and hysteresis" | one sentence: not modeled |
| a meter's random error and its standard uncertainty | `data-reconciliation`, "Measurement model" | seven flow meters, steady state |
| a wrong sensor found from others | `fault-diagnosis`, "Redundant sensors and voting", "Heat exchanger: fouling and thermometer shift" | residuals, voting |
| alarm limits on a reading | `operator-panels`, "Alarm limits and the alarm state" | limits, alarm rate |
| a lag and a dead time as frequency-response blocks; the held sine's half-step lag | `bode`, "Gain, integrator and dead time", "Phase bias of the measurement" | constructions |
| tuning from a test; an analyzer line added after the test | `plant-test` (C1062 part 1), sections 4-6 | composition loop |
| **left to teach** | **this chapter** | the instrument INSIDE a running loop: lag against delay, the reading error the loop cannot see, noise through the controller, the filter's price, the sample time, the actuator at its limit |

Enough is left for a chapter of eight sections; none of the homes above closes a loop around an instrument.

## Measured (engine of 2026-12-24, native, scratch cases written from ctrl17_step_reaction_curve; each run about 0.1 s)

Plant and baseline.  Reactor of ctrl01/ctrl17 (1 L, feed 5e-5 kmol/s at 320 K, UA 50 W/K).  From the engine's own identification
(`reactionCurveSegmentsT.csv`, +5 K step): K = 0.9390 K/K, tau = 27.06 s, no dead time.  IMC with lambda = tau/4:
Kc = tau/(K lambda) = 27.06/(0.9390 x 6.765) = 4.26, Ti = 27.07 s, so Kp 4.26, Ki 0.157 1/s.  Start: the settled base
(reactor 320.759 K), setpoint 325.454 K (a 4.695 K step); feed temperature 320 -> 310 K at 1000 s; jacket limits 280 to 420 K.
"True T" is `reactor.T`; "PV" is what the controller reads.  Overshoot in % of the 4.695 K step.  Page statistics on 1 s records.

**M1. A pocket: one cell of residence time tau_m between reactor and controller** (`tools/c.py`).

| tau_m, s | overshoot of true T, % | overshoot the controller sees, % | settles (5 %), s | IAE of true T, K s | dip after the feed step, K | jacket range, K |
|---|---|---|---|---|---|---|
| 0 | 0.1 | 0.1 | 18 | 27 | -0.18 | 320.0 to 340.0 |
| 5 | 26.4 | 17.0 | 26 | 34 | -0.27 | 320.0 to 340.9 |
| 15 | 85.5 | 39.6 | 124 | 152 | -0.36 | 318.3 to 341.9 |
| 30 | 146.4 | 53.0 | 266 | 438 | -0.43 | 315.3 to 343.2 |
| 60 | 234.2 | 64.8 | 567 | 1281 | -0.53 | 311.4 to 345.7 |
| 120 | 361.4 | 74.8 | 990 | 3629 | -1.21 | 306.0 to 350.0 |

With a 30 s pocket the reactor goes 6.9 K above its setpoint while the trend on the panel shows 2.5 K.
Second route (hand, linear): with Ti = tau the loop is 0.1478/s times the pocket.  With tau_m = 30 s the gain is 1 at
0.066 rad/s (0.1478/0.066/sqrt(1 + 3.92) = 1.01) and the phase there is -90 - 63 = -153 degrees: 27 degrees of margin
left of the original 90.  An oscillating but stable loop, as the run shows.

**M2. The same 30 s as a line, and two remedies** (`tools/c.py`).

| case | true T overshoot, % | PV overshoot, % | what happens |
|---|---|---|---|
| one cell of 30 s | 146.4 | 53.0 | settles in 266 s |
| five cells of 6 s (30 s of line) | does not settle | | the jacket hits 280 and 420 K; the run leaves the valid range |
| six cells of 10 s (60 s of line) | does not settle | | same |
| one cell of 30 s, gain divided by 4 (Kp 1.065, Ki 0.0393: lambda = tau) | 37.3 | 20.4 | settles in 197 s; dip after the feed step -0.64 K instead of -0.43 |
| one cell of 30 s, derivative Kd = Kp x 30 s | 51.9 | 32.1 | settles in 210 s; dip -0.21 K |
| one cell of 60 s, gain divided by 4 | 78.6 | 34.8 | settles in 397 s; dip -0.73 K |

Second route for the line (hand): five lags of 6 s.  Gain 1 near 0.084 rad/s (0.1478/0.084 x (1 + 0.254)^-2.5 = 1.00); phase there
-90 - 5 x 26.7 = -224 degrees, beyond -180: unstable.  The same 30 s of holdup; the shape of the instrument decides.

**M3. A pocket that loses heat** (`tools/e.py`): cell of 5 s with UA_cell to a room at 300 K, no noise, long after the start.

| UA_cell, W/K | controller reads | reactor really at | jacket |
|---|---|---|---|
| 0 | 325.454 | 325.454 | 325.00 |
| 0.3 | 325.454 | 326.727 (+1.27 K) | 326.34 |
| 1.0 | 325.454 | 329.696 (+4.24 K) | 329.46 |

Hand check: heat carried by the sample = heat lost.  F cp (T - T_cell) = UA (T_cell - 300), with F cp = 6.0 W/K (from the
row: 0.3 x 25.45/1.273).  For UA 1.0: T - T_cell = 1.0 x 25.45/6.0 = 4.24 K.  Equal to the run.

**M4. Noise that only the sensor sees** (`tools/e.py`): same pocket (5 s, UA 0.3 W/K), room temperature 300 +/- 20 K as a PRBS
(bit 2 s, 9 registers), standard deviations over 1500 to 3000 s.

| controller | PV, K | jacket, K | true T, K | jacket range, K |
|---|---|---|---|---|
| Kp 4.26, Ki 0.157 | 0.46 | 1.97 | 0.40 | 322.6 to 331.6 |
| gain divided by 4 | 0.43 | 0.49 | 0.18 | 325.2 to 327.5 |
| Kp 4.26 with derivative Kd = Kp x 5 s | 0.36 | 4.87 | 0.39 | 318.4 to 334.2 |

Without the controller the reactor would not move at all: the 0.40 K is made by the loop.

**M5. A filter volume after the noisy pocket** (`tools/f.py`; a second cell of residence time tau_f, no heat loss; standard
deviations over 1500 to 2000 s; then the feed steps -10 K at 2000 s).

| tau_f, s | PV, K | jacket, K | true T, K | true T after the feed step: lowest / highest, K from its mean |
|---|---|---|---|---|
| 0 | 0.48 | 2.05 | 0.40 | -0.99 / +1.00 |
| 5 | 0.50 | 2.16 | 0.58 | -1.27 / +1.52 |
| 15 | 0.42 | 1.92 | 0.73 | -1.57 / +1.79 |
| 30 | 0.26 | 1.31 | 0.60 | -2.14 / +2.64 |

The trend on the panel gets calmer (0.48 to 0.26 K) while the reactor gets worse (0.40 to 0.60 K, and twice the excursion
after a disturbance): the filter is one more lag in a tight loop.  The recorder must take whole PRBS periods (1022 s).

**M6. The sample time** (`tools/d.py`; `timeStepping adaptive`, plant steps at most 1 s, controller every deltaT; no pocket).

| deltaT, s | 1 | 5 | 10 | 15 | 20 | 30 | 60 |
|---|---|---|---|---|---|---|---|
| overshoot of true T, % | 0.1 | 1.1 | 23.7 | 70.4 | 109.4 | 169.2 | does not settle |
| dip after the feed step, K | -0.18 | -0.22 | -0.35 | -0.48 | -0.59 | -0.93 | |

Fixed RK4 at 1 s and adaptive at 1 s agree to all digits shown.  These were read on the sample grid; the recorder writes at 1 s.

**M7. The actuator at its limit** (`tools/d.py`; jacket upper limit lowered, no pocket).

| jacket upper limit, K | settles (5 %), s | IAE of the setpoint step, K s | after the feed step |
|---|---|---|---|
| 340 or more | 18 | 27 | back on setpoint; dip -0.18 K |
| 330 | 41 | 56 | back on setpoint |
| 327 | 56 | 80 | back on setpoint |
| 326 | 65 | 96 | stays 0.19 K below setpoint (325.265 K), jacket on 326.0 K: the loop is open |

No overshoot in any row: the engine stops the integral while the output is limited.

## Sections

1. **The loop with a perfect instrument.**  Idea: the baseline is what a simulator gives by default, and no plant has it.
   Example: the settings by hand from K and tau (above); 18 s, no overshoot, dip 0.18 K.  Figure 1: block drawing process ->
   pocket -> signal -> controller -> jacket, with each later section marked on it.  Link `plant-test` (where K, tau come from).
2. **A sensor is a small tank.**  Physical image: the pocket holds liquid that must be replaced before it shows the new
   temperature.  Table M1.  Figure 2: true T and PV against time for 0, 15 and 30 s.  Read: the two curves part; the
   controller is content at +53 % while the reactor is at +146 %.  Example: the 27 degrees of margin by hand.
   CONTROL 1: tau_m over the six recorded values.  Link `tank-response` (the lag) and `bode` (phase).
3. **A line is worse than a tank.**  Table M2, first three rows.  Figure 3: Bode-style phase of one 30 s cell and of five 6 s
   cells drawn by hand formula over the frequency where the gain is 1, with the two runs beside it.  Read: at 0.084 rad/s one cell lags 68 degrees and the line 134: same holdup, 65
   degrees more lag.  Not shown: a true delay (the engine has none; five cells are an approximation and the page says it).
4. **Slow down or look ahead.**  Table M2, last three rows.  Figure 4: the 30 s pocket with the three controllers.  Read:
   a quarter of the gain cuts the overshoot from 146 to 37 % and pays with a deeper dip (-0.64 for -0.43 K); derivative keeps
   the dip small (-0.21 K) and pays in section 6.  The cheap remedy is a faster pocket.
5. **A reading that is wrong and steady.**  Table M3 and its hand balance.  Figure 5: bars of "panel" and "reactor" for the
   three heat losses.  Read: the loop holds the READING on the setpoint, so the error goes whole into the process, and no
   trend shows it.  Then by hand, stated as arithmetic and not run: range and resolution (a 0 to 200 degC transmitter on 12
   bits resolves 200/4095 = 0.049 K; on a 0 to 1000 degC range, 0.24 K), accuracy against repeatability (a repeatable error
   of 1.27 K moves the operating point; an unrepeatable one moves the valve, next section).  Links `thermometer-trust`
   (which scale), `fault-diagnosis` (a second sensor finds it), `data-reconciliation`.
6. **Noise goes through the controller.**  Table M4.  Figure 6: three rows, PV, jacket and true T, for the three controllers.
   Read: the jacket moves four times more than the signal (1.97 for 0.46 K) because Kp is 4.26; derivative makes it 4.87 K.
   The reactor's own 0.40 K is the loop's work.  Link `control-valve` (a valve that moves all day wears; stiction).
7. **The filter and its price.**  Table M5.  Figure 7: PV standard deviation falling and true-T standard deviation rising
   against tau_f, with the disturbance excursion on a second axis.  Read: the panel improves, the process does not.
   CONTROL 2: tau_f over the four recorded values.  Rule the reader takes away: a filter is a pocket; count it in the tuning.
8. **A controller that looks every deltaT.**  Table M6.  Figure 8: true T for 1, 10 and 30 s with the held jacket as stairs.
   Read: at 10 s (0.37 tau) the overshoot is already 24 %; an analyzer that reports every minute cannot close this loop.
9. **The valve end.**  Table M7.  A valve at its limit is an open loop: 0.19 K of error that no tuning removes.  The engine
   protects the integral, so the classic windup overshoot does not appear, and the page says it cannot show one.  What a
   valve adds besides (characteristic and gain, fail position, stiction): links to `control-valve`, nothing drawn here.

Figures: 8 (one per section 1 to 8).  Worked examples: 8, one per section 1 to 8 with the numbers above.

## Problems (with solutions from the tables)

1. A pocket of 2 mL holds liquid of the reactor's stream, 5e-5 kmol/s, 12 kmol/m3 (0.012 kmol in 1 L).  Its lag?
   (holdup 2.4e-5 kmol / 5e-5 kmol/s = 0.48 s: harmless.  The 30 s pocket of M1 holds 125 mL, an eighth of the reactor.)
2. The pocket loses 0.5 W/K to a room at 300 K and the controller holds 325.454 K.  Where is the reactor?
   (T - T_cell = 0.5 x 25.45/6.0 = 2.12 K; reactor at 327.58 K.  Between the rows 0.3 and 1.0 W/K of M3.)
3. With the 30 s pocket, find by hand the gain that gives 45 degrees of margin.  (Phase -135 degrees where atan(30 w) = 45: w =
   1/30 rad/s; gain 1 there needs Kc K/Ti = (1/30) x sqrt 2 = 0.0471 1/s, so Kc = 0.0471 x 27.07/0.939 = 1.36: a third of 4.26.)
4. The noise is 0.46 K at the sensor.  The valve may not move more than 0.5 K (standard deviation).  Largest Kp?
   (About 0.5/0.46 = 1.1 by proportion; the run at Kp 1.065 gives 0.49 K.)

## Quiz (7; right answer first, then why the wrong ones tempt)

1. The trend shows 53 % overshoot.  The reactor's is: Right: larger (146 %), the sensor lags it.  Tempting: "the same, the
   sensor is the truth", "smaller, the sensor exaggerates".
2. The same 30 s as five cells in a line: Right: unstable; a line adds phase without cutting the gain as much.  Tempting:
   "the same, 30 s is 30 s", "better, small cells are fast".
3. A sensor reads 1.27 K low.  The controller: Right: holds the reading on the setpoint and the reactor 1.27 K above.
   Tempting: "integral action removes the error" (it removes the error it sees), "the alarm will show it".
4. Derivative action on a noisy signal: Right: the valve moves 2.5 times more (4.87 for 1.97 K).  Tempting: "derivative
   anticipates, so it calms the loop".
5. A 30 s filter halved the noise on the trend.  Right: the reactor is worse; the filter is a lag in the loop.  Tempting:
   "the process is calmer because the trend is calmer".
6. The jacket is on its upper limit and the temperature is 0.19 K low.  Right: no controller setting helps; the actuator has
   no more to give.  Tempting: "raise the gain", "add integral action" (it is there).
7. The controller samples every 30 s on a plant with tau = 27 s.  Right: 169 % overshoot; the sample time is a delay.
   Tempting: "slow sampling is gentle", "only the plant's tau matters".

## Recorder plan

`bin/curate/c1062_instrument_rows.py` (`--check`, registered in `generated_artefacts.py`).  Cases written in a temporary folder
from `tutorials/ctrl/ctrl17_step_reaction_curve`: one run of the shipped case (2.4 s) plus `choupoProps` (0.4 s) for K, tau and
the settled instant; then about 32 closed-loop runs of 0.1 s each (M1: 6, M2: 5, M3: 3, M4: 3, M5: 4, M6: 7, M7: 4).  Under
30 s in all, one process at a time.  Each cell is a `dynamicCSTR` block (no `reaction`, `UA` and `T_jacket` as the room),
its `0/internalStates/<cell>` and the routed stream files written by the recorder.  Noise windows are whole PRBS periods.
The two recorders share the base run; whoever builds second imports the first's helper instead of copying it.

## Theory Guide

New section `sec:instrument-in-loop` (after `sec:reactioncurve`), equations as implemented:
* the controller: e = SP - PV, u = bias + Kp e + Ki integral - Kd dPV/dt, clamped; integral advanced only inside the limits
  (PIDController.cpp:111-137); one evaluation per `deltaT`, held between (DynamicDriver.cpp:568-575, 1849-1851).
* a measuring cell: holdup n_m, tau_m = n_m/F; energy balance with a loss UA_m (T_room - T_m); steady reading error
  T - T_m = UA_m (T_m - T_room)/(F cp).  The cell is a `dynamicCSTR` (src/unitOperations/dynamic/DynamicCSTR.cpp); routing in
  DynamicDriver.cpp:736-830.
* n cells in series against a delay: phase -n atan(w tau/n) against -w tau; gain (1 + (w tau/n)^2)^(-n/2) against 1.
* the noise source: PRBS of Signals.H:143-166 on the cell's room temperature.
* what the engine does not model (the list of bad news 1 and 3), so that the Theory Guide does not promise it.
EduTools Guide section, `docs/ai` file, capability index, tutorials catalogue (no new shipped case), PDFs.

## References (verified)

* Seborg, Edgar, Mellichamp and Doyle 2017, Process Dynamics and Control, 4th ed.: in lessonReferences.json (library copy
  `Books/seborg-process-dynamics-control-4ed.pdf`).  The builder reads its chapter on control-system instrumentation in the
  library copy and cites pages for: transmitter range and span, sensor lag, filters, sampling.  I did not open the copy.
* Ziegler and Nichols 1942 (in lessonReferences.json) only where the page recalls the tuning.
* Rivera, Morari and Skogestad 1986, doi 10.1021/i200032a041 (Crossref today): the baseline settings.
No instrument standard and no maker's data are cited; I verified none.

## Which is built first, and the links

`plant-test` first: it produces K, tau and the settings this chapter starts from, and its section 6 (the analyzer line) raises
the question this chapter answers.  Links: `plant-test` section 6 -> `loop-instruments` sections 2-3 ("why the line tripled the
dead time"); `loop-instruments` section 1 -> `plant-test` sections 2-4 ("where K, tau and the rule come from"), section 4 ->
`plant-test` section 5 (fast against gentle settings), section 3 -> `plant-test` section 3 (two lags read as a delay).
The curriculumTree `seeAlso` of the branch keeps `thermometer-trust`; the node gains `control-valve` as a see-also.

## Risks

* A reader may take the cell for a sensor model of the engine.  Every figure caption says "a small vessel placed after the
  reactor"; the limits list says the engine has no instrument block.
* The noise is a PRBS on a heat loss: periodic and two-valued.  Standard deviations depend on bit time and window; the
  recorder fixes both and the page states them.
* Unstable rows leave 300 to 400 K; record them only up to the engine's range announcement.
* Sampling rows: the recorder must write at 1 s under a larger deltaT (not tried; if `writeInterval < deltaT` is refused,
  read the peak from an extra cell-free run with the trajectory of the adaptive integrator, or state the grid).
* The valve half is thin by necessity.  If Vítor wants stiction or a failing valve in a loop, that is an engine item first.

## Engine findings and requests (for the owner; nothing fixed)

Findings.
1. No measurement or actuator model in the control layer (bad news 1).  A default closed loop of the engine is the ideal one
   of table M1, row 0; the run does not announce that sensor and valve are ideal.
2. The anti-windup cannot be switched off and the derivative has no filter (PIDController.cpp:123-136): windup cannot be
   taught, and with Kd the valve noise is 2.5 times larger with no way to limit it.
3. The setpoint is a constant (PIDController.cpp:58); a setpoint step needs a restart from an instant.
4. A unit placed as a measuring cell needs hand-written `0/internalStates/<cell>` and `0/<stream>` files; a missing or an
   extra stream file is refused by name (good), but nothing offers "start this cell at its inlet's state".
Requests, in the order the chapter would use them.
1. A `measurement { }` block on the controller: first-order lag, dead time, bias, seeded noise, resolution, range limits.
2. A transport-delay unit (or a delay on a routed stream).
3. On the actuator: lag, rate limit, deadband or stiction, fail position; a switch for the integral protection.
4. A derivative filter and a setpoint that a `Signal` can drive.
5. Closed-loop statistics published by `choupoCtrl` (overshoot, settling time, integral of error, standard deviations over
   a declared window), so that the page stops computing them.

## Accepted, 2026-12-24, with these remarks

* The recorder imports the bench of `plant-test` (`bin/curate/c1062_loops.py`); nothing that chapter teaches is repeated, only linked.
* The scatter of a noisy loop is read on whole periods of the PRBS.  A lag is called "a small vessel placed after the reactor" in every caption.
* The valve half stays one section with links to `control-valve`.  The textbook is further reading, without pages.

## What the build changed (2026-12-24)

* **The slowest pocket was cut short.**  With the colder feed at 1000 s the 120 s pocket had not settled (the 990 s of the draft was the cut).
  The feed now changes at 2500 s: the loop settles after 1325 s, and the sag is 0.61 K.
* **The tube does not run away before the feed changes.**  Five vessels of 6 s end as a steady cycle between the two limits of the jacket
  (81 K peak to peak, first limit after 60 s) and stay between 300 and 400 K; the range is left only 75 s after the colder feed.
  A quarter of the gain settles the tube (62 %, 384 s), which the page shows.
* **Whole PRBS periods change the filter's verdict.**  One period is 1022 s and the sixth is read (successive periods agree within 0.2 %).
  With the strong controller a filter of 30 s calms the reading only from 0.45 to 0.35 K (the draft said it halved) and doubles the scatter of
  the reactor, 0.40 to 0.81 K (draft 0.60).  Its real gain is the travel of the jacket, 43 to 5.7 K/min.  With the gentle controller the reading
  goes from 0.42 to 0.18 K, the reactor stays near 0.2 K, and the sag grows from 0.49 to 0.70 K.  Sags are read on runs with a quiet room.
* **Why derivative action works here** is derived on the page: with a derivative time equal to the residence time of the pocket, the
  proportional part acts on the true temperature.
* Added: the gain by hand for a phase margin of 45 degrees and its run (1.36 K/K; 51 % in the reactor, 26 % on the panel); the noisy pocket with
  the controller off (0.41 K, reactor still); a sample time of 30 s with a quarter of the gain (26 %); a heat balance for the limit of 326 K
  (the jacket needs 326.2 K); a last table that sets the panel beside the reactor for each change.
* Second routes, held by the test: the linear second-order loop gives 11, 33, 46, 59 and 69 % on the panel against 17, 40, 53, 65 and 75 % of the
  run, whose controller also looks once a second; the recurrence look by look gives the overshoots of all sample times within 1.6 points.
