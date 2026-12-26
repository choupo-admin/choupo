# C132: a chapter that reads fourteen days of a plant record and tests each diagnosis by a run

Status: design, 2026-12-25.  EduTools only; no engine change, no shipped case change.  Tool id `plant-historian`, title
"Plant historian", in the node `alarms-diagnosis` (branch 7) right after `fault-diagnosis`.
Scratch runs: `/tmp/claude-0/s/399902235431/scratchpad/c132/` (`tools/b.py` writes the cases, `tools/camp.py` chains the
segments, one script per table, named below; results in `full.json`, `rival.json`).

## The engineering question

A steam-jacketed tank heats 1.3 t/h of water from 20 to 60 °C.  For fourteen days the temperature on the panel stays within
1 K of its setpoint almost all the time, and the alarm rings eight times.  In those fourteen days the heating surface lost
30 % of its conductance, the thermometer drifted 3 K, the steam valve stuck for 18 h and the agitator stopped for 6 h.
Which of these did the alarm see?  And from the record alone: when did each begin, what was it, and how many days were
left before the tank could no longer be held at 60 °C?

## Bad news first (what in the brief is wrong or cannot be done)

1. **No fault of the list can be declared in ONE engine run except two.**  Read in src: `UA` is no manipulated variable
   (DynamicTank.cpp:428-484 accepts T_jacket, T_in, F_in, componentMolarFlow.<c>, F_out|opening; DynamicCSTR.cpp:1262-1372
   the same family), a PID's setpoint is one constant (PIDController.cpp:58), the measurement is the unit's state
   (:111).  Only the feed step (a Signal on `T_in`) and the stuck valve are single runs.
2. **Piecewise runs are enough for all five, measured.**  The 14-day record is 106 choupoCtrl runs chained end to end
   (76 s in all).  A restart drops the PID's integral (the engine says so, DynamicDriver.cpp:1068-1085); the recorder
   carries it in the next run's `bias = MV_last - (Kp - Ki dt)(SP - PV_last)`.  Measured: 1.5 days in one run against the
   same in three runs differ by 1e-6 K in T and in the jacket (table M0).  So a segment boundary is invisible.
3. **"Days" needs a 5-minute scan, not 1 minute.**  The tank costs 14 ms per step (2880 steps of 60 s took 44 s).  At 60 s
   the campaign would take 5 min; at 300 s it takes 76 s and the plant (time constant 2.9 h) loses nothing.
4. **The thermometer drift is not noise added afterwards: it is inside the loop, exactly.**  A controller that reads
   T + d and holds it at SP is the controller that holds T at SP - d.  The recorder runs setpoint stairs (0.0625 K each
   hour) and records TT = T + d.  This is exact for a drift made of stairs, and the page says the drift is made of stairs.
5. **Noise, meter bias and dropouts are the recorder's, with a declared seed, and the controller never saw them.**  The page
   says so in the first section.  Noise inside the loop has a home (`loop-instruments`, section on noise): link, not repeat.
6. **"Agitator stop" can only be a sudden fall of UA (x 0.4, a declared teaching number).**  The engine's tank is perfectly
   mixed by construction: no stratification, no dead zone, no motor current.  The page says which half is shown.
7. **"Feed composition step" is dropped.**  The witness is pure water (the one REAL substance among the ctrl cases; the
   reactor cases are synthetic).  A composition step needs a second component and teaches nothing the temperature step
   does not.  The feed temperature step is kept as the CALIBRATION event: its cause is a visible tag.
8. **The reader cannot re-run the true campaign in the browser** (106 chained runs).  What the page offers instead, and it
   is the core of C132: for each event the recorder also runs the RIVAL hypothesis on the engine, and the reader's chosen
   cause is laid over the record.  A one-case re-run waits for the engine request below; the chapter does not.
9. **No steam side.**  The manipulated variable is the jacket temperature (a condensing temperature, 120 °C at rest); no
   valve characteristic, no trap, no steam pressure.  "Failed-open steam trap" of the DEV entry is not designed.
10. **The DEV entry's "14-day normal baseline, then faults" is cut to 14 days in all**, of which the first 2.5 are normal:
    enough to calibrate (a daily cycle repeats 2.5 times); a longer baseline only makes the JSON larger.

## What already has a home, and what is left

| idea | home (tool, section) | this chapter |
|---|---|---|
| residual of a tank balance; fouling against a thermometer shift on a toy exchanger | `fault-diagnosis`, "Balance residuals", "Heat exchanger: fouling and thermometer shift" | links; does it on an engine record under a loop |
| step, drift, oscillation as shapes | `fault-diagnosis`, "Time signatures" | links |
| limits, false alarms | `fault-diagnosis`, "Limits and alarms"; `operator-panels` | counts what one limit saw in 14 days |
| reconciliation, gross-error tests | `data-reconciliation` | links from the mass balance of section 6 |
| control charts, run length | `quality-control`; `fault-diagnosis` "Control charts" | links; uses a baseline band only |
| pocket, noise, filter in a loop | `loop-instruments` | links |
| tuning, reaction curve | `plant-test` | links (the loop here is tuned by its rule) |
| tank with accumulation | `tank-response` | links (the term M cp dT/dt) |
| **left** | **here** | a LONG engine record; a loop that masks; five events with five signatures; a balance that decides between rivals; a rival RUN |

## The plant (written by the recorder from tutorials/ctrl/ctrl21_tank_level_control; its constant/ is used unchanged)

`dynamicTank`, water, D 2 m, level 2.0 m (6.283 m3, 342.9 kmol), feed 0.020 kmol/s (0.360 kg/s) at 293.15 K with a daily
sine of 3 K (Signal, period 86400 s), jacket UA 1000 W/K, T setpoint 333.15 K.  TC: PI on `T` -> `T_jacket`, Kp 10 K/K,
Ki 10/10470 1/s, limits 293.15 to 433.15 K (the steam header).  LC: PI on `level` -> `F_out`, Kp -0.343, Ki -1.7e-4.
deltaT 300 s, writeInterval 300 s, fixed RK4.  Hand: heat capacity of the holdup 342.9 x 75.32 = 25 830 kJ/K; time constant
25 830/(0.020 x 75.32 + 1.000) = 10 310 s = 2.9 h.  cp 75.32 kJ/(kmol K) is the settled run's 60.259 kW/(0.020 x 40 K).

## Measured (engine of 2026-12-25, native)

**M0. Restart is invisible** (`tools/t2.py`): 1.5 d in one run against 0.5 + 0.25 + 0.75 d: max difference T 1e-6 K, jacket
1e-6 K, level 1e-8 m.  Without the `Ki dt` term in the bias: 0.004 K and 0.059 K (so the term is needed).

**M1. The campaign** (`tools/full.py`, 106 runs, 4032 scans, 76 s; mass residual below 4e-10 kg and energy residual below
21 kJ in every run, of 1e9 kJ through).  Window means, noise-free (`tools/an.py`).  UAest = Q/(Tj - TT); Ebal =
F cp (TT - Tin) - Q with no accumulation term; "TT" is the reading, "true" the tank.

| days | what happens (hidden from the reader) | F, kmol/s | Tin, K | TT, K | true T, K | jacket, K | Q, kW | UAest, W/K | Ebal, kW |
|---|---|---|---|---|---|---|---|---|---|
| 0.25-1.25 | normal | 0.0200 | 293.15 | 333.15 | 333.15 | 393.41 | 60.26 | 1000 | -0.01 |
| 1.5-2.5 | operator: throughput +20 % at 1.25 | 0.0240 | 293.15 | 333.13 | 333.13 | 405.45 | 72.33 | 1000 | -0.06 |
| 3-4 | E1 feed 6 K colder, 2.5 to 4.0 | 0.0240 | 287.15 | 333.15 | 333.15 | 416.32 | 83.18 | 1000 | -0.03 |
| 5.5-6 | E2 fouling, 4.5 to 8.5, UA 1000 -> 700 in 48 stairs | 0.0240 | 291.2 | 332.90 | 332.90 | 416.58 | 75.57 | 903 | -0.27 |
| 7.5-8.5 | E2 (throughput back to 0.020 at 6.0) | 0.0200 | 293.15 | 333.06 | 333.06 | 414.85 | 60.11 | 735 | 0.01 |
| 8.75-9.5 | cleaned at 8.5 | 0.0200 | 293.8 | 333.30 | 333.30 | 392.70 | 59.40 | 1000 | 0.15 |
| 10.5-11.5 | E3 thermometer reads high, +1.5 K/day from 9.5 (throughput 0.022 at 10.25) | 0.0220 | 293.15 | 333.18 | 330.91 | 393.05 | 62.15 | 1039 | 4.19 |
| 12-12.75 | E4 steam valve stuck at 400.48 K (recalibrated at 11.5) | 0.0220 | 293.8 | 334.10 | 334.10 | 400.48 (output 358.4) | 66.38 | 1000 | 0.40 |
| 13.25-13.5 | E5 agitator stopped, UA x 0.4 | 0.0220 | 295.1 | 327.10 | 327.10 | 429.57 | 41.47 | 408 | 11.52 |

Extremes: normal days TT 332.88 to 333.42 K, jacket 388.96 to 397.86 K.  E1: TT never below 332.18 K (-0.97 K) while the
jacket goes to 421.6 K.  E2: jacket 417.4 K at day 8.5 (16 K below the limit).  E3: true T 329.97 K at day 11.5 with the
reading at 332.97 K.  E4: TT up to 335.10 K at day 12.34; controller output down to 333.9 K while the jacket stays at
400.48 K; after the release at 12.75 the output is 351.3 K and the tank dips to 329.24 K at 12.80.  E5: output at the
limit 433.15 K, tank 323.48 K after 6 h.
Second routes.  E1: 0.024 x 75.32 x 6 = 10.85 kW and the run gives 83.18 - 72.33 = 10.85; jacket +10.85/1.000 = 10.85 K, run
10.87.  E3: mean drift 2.25 K gives 0.022 x 75.32 x 2.25 = 3.73 kW, plus the holdup cooling 1.5 K/day: 25 830 x 1.5/86 400 =
0.45 kW; sum 4.18, run 4.19.  E5: end state (1.657 x 293.15 + 0.4 x 433.15)/2.057 = 320.4 K with a time constant of 3.5 h;
323.5 K after 6 h is on the way.

**M2. Rival runs** (`tools/rival.py`, 96 more runs, 111 s with their lead-in; `tools/an2.py`).

| window | hypothesis run | TT, K | true T, K | jacket, K | Q, kW | F in (indicated) / F out, kmol/s | UAest | Ebal, kW |
|---|---|---|---|---|---|---|---|---|
| 7.5-8.5 | E2 truth: fouling | 333.06 | 333.06 | 414.85 | 60.11 | 0.02000 / 0.02000 | 735 | 0.01 |
| 7.5-8.5 | E2 rival: thermometer drifts LOW 9.6 K in 4 d | 333.09 | 341.58 | 415.26 | 73.68 | 0.02000 / 0.02001 | 897 | -13.52 |
| 10.5-11.5 | E3 truth: thermometer high | 333.18 | 330.91 | 393.05 | 62.15 | 0.02200 / 0.02200 | 1039 | 4.19 |
| 10.5-11.5 | E3 rival: 7.4 % of the feed lost after its meter, over 2 d | 333.17 | 333.17 | 395.81 | 62.65 | 0.02200 / 0.02077 | 1000 | 3.66 |

The two E2 runs have the same reading and the same jacket trend within 0.4 K: only the duty separates them (60.1 against
73.7 kW).  The two E3 runs have the same energy residual within 0.5 kW: only the mass balance (0 against 5.6 %) and the
apparent UA (1039 against 1000) separate them.  These two pairs are the chapter.

**M3. With the recorder's noise** (`tools/an3.py`; seed 132; sigma: TT 0.05 K, feed T 0.1 K, jacket T 0.3 K, flows 1 %,
duty 2 %, level 2 mm; fixed meter errors: duty +1.5 %, feed flow -0.8 %, outflow +0.5 %).  Stored points: 30-min means.

- cp calibrated on day 1 from the meters: 77.16 kJ/(kmol K) against 75.32: the meter errors sit inside it, on purpose.
- Daily UAest, days 1 to 14: 1014, 1016, 1015, 1014, 1002, 936, 856, 782, 855, 1019, 1040, 1036, 1017, 815 W/K.
- Daily Ebal, kW: 0.02, 0.00, 0.09, 0.34, 0.13, -0.04, 0.11, 0.03, 0.03, 0.50, 3.15, 1.64, 0.36, -0.18.  Mass balance: -1.1 to -1.5 % every day.
- Six-hour UAest before day 4.5: 1009 to 1019.  First below 1000: day 4.76 (6 h after the onset, true UA 980).
- 24-h energy residual before day 9.5: -0.39 to +0.42 kW.  First above 1.0 kW: day 10.26 (18 h after the onset, drift 1.1 K).  Largest 4.28 kW at 11.49.
- One 5-minute scan: dT/dt from two readings with 0.05 K noise is 25 830 x 0.07/300 = 6 kW of false accumulation (10 % of the duty).
- Alarm |TT - 333.15| > 1 K on the 5-min reading, episodes (days): 2.56, 4.05, 6.03, 8.53, 11.50, 12.14-12.54, 12.75-12.98,
  13.26-13.73.  Causes: feed switch, feed switch back, operator's throughput change, the cleaning, the recalibration, E4,
  the valve's release, E5.  **Never during the fouling and never during the drift.**
- Fouling slope from daily UAest of days 6 to 8: -76.7 W/K per day (declared -75).

## Section by section

Every figure with time shares ONE axis, 0 to 14 days, and ONE cursor (control A).  Tag names on the page: TT-101 tank
temperature (controlled), TC-101.OP controller output (demanded jacket temperature), TI-102 jacket temperature, TI-100 feed
temperature, FI-100 feed flow, FI-102 outflow, LT-100 level, QI-103 steam duty (from the condensate; in the engine: the
ledger's `energy_heat_cum_kJ` differenced).  No fault is named in any text, key or tooltip before the reader's answer.

1. **A record is not a snapshot.**  Idea: a historian keeps every tag against one clock; "normal" is a band, not a value.
   Example: days 0 to 1.25, TT 332.88 to 333.42 K, output 389.0 to 397.9 K, both with a period of one day (the feed is 3 K
   warmer by day).  Figure 1: six stacked panels, 14 days, 672 points per tag, gaps drawn as gaps; read the daily ripple
   first, then count the places where anything leaves it; it does not show causes.  States what the recorder added (M3).
   Links: `tank-response` (accumulation), `operator-panels` (trend displays).
2. **The loop hides the trouble in its own output.**  Image: a driver holding 90 km/h uphill; the speed says nothing, the
   pedal says everything.  Example (the operator's own change at 1.25, announced): TT moves 0.59 K at most, the output
   moves 12 K (393.4 to 405.4 K).  Figure 2: TT and output over days 1 to 2.5 on two panels with the same relative scale.
   Rule: under a working loop, read the output.  Link: `plant-test`.
3. **Calibrate the method on a cause that is visible** (E1; the question first: "what changed at 2.5, and does the jacket's
   answer have the right size?").  Hand: 0.024 x 75.32 x 6 = 10.85 kW more duty, and 10.85 kW over 1000 W/K is 10.85 K more
   jacket; record 10.85 kW and 10.87 K.  The balance explains ALL of the jacket's move, so nothing else changed.
   Introduces the two tools: the energy balance and UAest = Q/(TI-102 - TT), which stays at 1000 through both load changes
   while the jacket moves 23 K.  Figure 3: jacket (moves) against UAest (flat) for days 0 to 4.5.
4. **A balance needs a window, and a baseline.**  Idea: one scan cannot close a balance; a day can.  Example: one scan
   gives 6 kW of false accumulation; over 24 h the holdup term is 25 830 x 0.1/86 400 = 0.03 kW and the daily cycle
   cancels.  The meters are not perfect (calibrated cp 77.16 against 75.32; mass balance -1.3 %), so the residual is judged
   against ITS OWN first days: -0.39 to +0.42 kW.  Figure 4: energy residual per scan (cloud), per 30 min, per 24 h, with
   the baseline band.  Links: `data-reconciliation` (what to do with the -1.3 %), `quality-control` (limits from scatter).
5. **A slow change that no alarm saw** (E2; the reader marks WHEN on Figure 1 and picks WHY among four).  The jacket climbs
   to 417 K by day 8.5 with TT on its setpoint.  Two stories fit: the surface conducts less, or the thermometer reads low and
   the tank is really hotter.  The duty decides: 60.1 kW (unchanged) against 73.7 kW in the rival run.  UAest: 1014 -> 782.
   Figure 5: UAest by 6 h and by day, the rival run's duty beside the record's, and the straight line to the limit.
   DECISION (worked): at day 8.5 UA is 700 and falls 75 a day; the header limit 433.15 K gives 100 K, so 60.26 kW needs
   603 W/K: 1.3 days left (day 9.8); on a cold night (feed 290.15 K, 64.8 kW, 648 W/K): 0.7 days.  Clean before day 9.
   Link: `fault-diagnosis` "Heat exchanger: fouling and thermometer shift" (the same pair without a loop).
6. **The panel on its setpoint, the tank somewhere else** (E3).  Nothing moves on TT; the jacket barely moves (392.3 to
   393.1 K) because a throughput change at 10.25 covers it.  The 24-h energy residual leaves its band at day 10.26 and
   reaches 4.28 kW; UAest RISES to 1040, and a surface does not clean itself.  Two stories again: the thermometer reads
   high, or water is lost between the feed meter and the tank.  The energy balance cannot tell (4.19 against 3.66 kW);
   the MASS balance can (unchanged against 5.6 %).  True tank at day 11.5: 329.97 K, 3 K below the panel.  Figure 6: energy
   residual and mass residual, record and rival, days 9 to 12.  Links: `loop-instruments` (a reading error the loop cannot
   see), `thermometer-trust`.
7. **A flat line is a signature** (E4).  For 18 h TI-102 is one number, 400.48 K, while the output walks down to 333.9 K
   and TT follows the feed's day (up to 335.10 K).  Balances close, UAest 1000: nothing is wrong with the tank; the output
   no longer reaches it.  At the release the output is 49 K away from where it is needed, and the tank dips 3.9 K: the cost
   of an integral that kept counting.  Figure 7: output, TI-102, TT and TI-100 over days 11.75 to 13.25.
   Links: `control-valve` (stiction, fail position), `plant-test`.
8. **A fault the loop cannot hide** (E5).  The output is at its limit after about an hour (432.5 K at 60 min) and TT falls 9.7 K in 6 h.  Rivals: steam
   header pressure lost (then TI-102 would be BELOW the output; it is not), cold feed (TI-100 says no), surface.  Duty 41.5 kW
   with 102 K across the wall: UAest 408, a fall of 60 % in one scan.  Fouling takes days; this took minutes.  Figure 8:
   the event with UAest, and beside it the SIGNATURE TABLE (rows: the five events and the three innocent ones; columns: TT,
   output, TI-102 against output, Q, UAest, energy residual, mass residual, how fast) filled only for events already answered.
9. **What the alarm saw, and a diagnosis as a tested run.**  Eight alarm episodes: three repairs or operator moves,
   two feed switches, E4 twice, E5; none for E2 and E3, the two that cost the most.  Then the answers as a table (event,
   start, end, mechanism, size, the balance that decided, first hour at which that balance left its baseline).  Then the
   rival runs laid over the record for the reader's own wrong picks.  In the engine: how the record was made.

Limits (plain): one tank of water, one loop that matters; the jacket temperature is the manipulated variable, no steam side;
perfect mixing; the agitator factor 0.4 and every fault size are teaching numbers; noise and meter errors are the recorder's
and never entered the loop; the drift is made of hourly stairs; faults do not overlap; no measured plant; statistics are a
baseline band, not a test with an error rate (link `quality-control`).

Worked examples (8): time constant by hand; operator's step (s2); E1 duty and jacket (s3); false accumulation of one scan
(s4); calibrated cp (s4); days left before the limit (s5); E3 residual by two terms, 3.73 + 0.45 (s6); E5 end temperature
320.4 K and UAest 408 (s8).

Controls (two): A, the time cursor, shared by all panels, with the tag values and the three balances at that time (24-h
window ending there).  B, per event, "when" (click on the axis; accepted within a stated tolerance: 6 h for E1, E4, E5,
1 day for E2, E3) and "why" (four causes); only then the deciding balance, the truth columns (true T, UA, valve) and the
rival run appear.  A "show all answers" switch gives the table for readers who cannot use the pointer.

## Problems (with solutions) and quiz

P1. The jacket is 12 K above yesterday at the same hour and TT is on its setpoint.  List the tags to read and what each
    outcome means.  (FI-100, TI-100: load; QI-103 against F cp dT: balance; UAest; M1 rows 2, 3, 5.)
P2. From the daily UAest of days 6 to 8 (936, 856, 782) find the rate and the day the output reaches 433.15 K with
    61 kW indicated.  (-77 W/K per day; 611 W/K needed; (782 - 611)/77 = 2.2 d after mid-day 8, day 9.7.)
P3. The 24-h energy residual is +3.2 kW and the mass balance is at its baseline.  By how much is TT wrong, and which way?
    (3.2/(0.022 x 77.16) = 1.9 K high; less the holdup term 0.45 kW, about 1.6 K; declared mean drift of day 11: 1.5 K.)
P4. The valve was stuck 18 h.  Why does the tank dip AFTER it is freed, and how large would the dip be had the controller
    been put on manual at the last good output?  (Output 351 K against about 400 K needed; expected none: the recorder runs it, NOT run for this design.)
Quiz (7), each with tempting wrong answers: (1) where a working loop shows a disturbance (PV is tempting: it is what is
controlled); (2) what separates fouling from a low-reading thermometer (the jacket trend is tempting: identical); (3) why
one scan cannot close the energy balance (noise is half the answer; accumulation the other); (4) UAest rises 4 % in two
days: surface, sensor or flow (cleaning itself is tempting); (5) which balance separates a lost feed from a high-reading
thermometer (energy is tempting: both leave 4 kW); (6) a tag that stops moving (a quiet plant is tempting); (7) which of
the five faults rang the temperature alarm, and why not the slow ones.

## Record on the page (JSON budget)

- Scan 300 s, 4032 scans.  Stored: the MEAN of each 6 scans (30 min): 672 points.  Means, not picks, so that flows and duty
  keep their integrals and the page's daily balances equal the recorder's.  A gap is `null` when all six scans are missing.
- 8 tags x 672 at 4 to 5 digits: 41 kB measured.  Hidden truth (true T, UA, jacket-follows-output flag): about 8 kB.
  Rival runs: 4 tags x (192 + 96) points: about 7 kB.  E4 and E5 windows at the full 5-min scan (2 x 1.5 days x 5 tags):
  about 25 kB.  Total about 80 kB (plantTest 100 kB, loopInstruments 127 kB).
- Dropouts (declared): TI-100 missing days 6.4 to 6.6; QI-103 missing days 3.20 to 3.25.  One per kind, outside the onsets.
- All balances on the page are page arithmetic on stored points: means, differences, ratios; cp is the table's
  calibrated value, never a constant in TypeScript.

## Recorder plan

`bin/curate/c132_historian_rows.py` -> `gui/src/ui/methods/plantHistorianTable.json`; imports nothing from c1062_loops (its
plant is another unit) but follows its shape (a Bench, `make`, `run`).  Runs: campaign 106 (76 s); rivals E2 and E3 96 with
shared lead-in (reuse the campaign's state at 4.5 and 9.5: about 45 s); P4's manual-mode run 3; restart check 4.  About
210 runs, 2.5 min; `--check` re-runs the campaign's first 4.5 days, E4 and the two rival windows' last day (under 1 min).
The recorder asserts: restart check below 1e-5 K; mass residual below 1e-6 kg and energy residual below 1e-6 of the
throughput in every segment; UAest of every noise-free normal window within 0.1 % of the declared UA; the alarm episodes
and the two "first outside baseline" times as in M3 (they depend on the seed: seed in the table).

## Theory Guide section

`\section{A diagnosis from a record}\label{sec:historian-diagnosis}`, after `sec:instrument-in-loop`, citing `ch:dyn-tank`:
the tank's two balances as integrated (DynamicTank.cpp:239-258; Q = (UA/1000)(T_j - T), :258; RK4, :277-280); the ledger's
heat term (DynamicTank.cpp:424, DynamicDriver.cpp:1591, column at :1769); the PI as implemented with conditional
integration (PIDController.cpp:111-137); what a restart keeps and drops (DynamicDriver.cpp:1068-1085) and the bias that
carries the integral, with M0; the equivalence "reading T + d at SP = T at SP - d"; the three residuals of the page
(energy with and without holdup term, mass, UAest) and why UAest is load-free; the sine (Signals.cpp:133-160).
EduTools Guide: `sec:edu-plant-historian`.  References (verified today at api.crossref.org): Downs and Vogel 1993,
Comput. Chem. Eng. 17, 245-255, doi 10.1016/0098-1354(93)80018-I (named as the field's benchmark, not used);
Venkatasubramanian, Rengaswamy, Yin and Kavuri 2003, Comput. Chem. Eng. 27, 293-311, doi 10.1016/S0098-1354(02)00160-6
(neither was READ: cite by record only, or drop); Seborg et al. 2017 and Narasimhan and Jordache 2000 are in
lessonReferences.json and keep their wording.

## Risks

- The reader finds E2 and E3 too hard from Figure 1 alone: that is the point, but section 3 must come first and control A
  must show UAest and the residuals at the cursor from the start (the instruments are given, the answer is not).
- The chapter overlaps `fault-diagnosis` section 8 in subject: keep the texts different (there a static toy, here a loop and
  a rival run) and link both ways; the builder adds one `leadsTo` in `fault-diagnosis`.
- Seed dependence of the detection times: the tests hold bands (day 4.6 to 5.0; day 10.0 to 10.5), not the digits.
- 106 small cases in a temp folder: the recorder must delete each after reading it (each is about 200 kB).
- The stuck valve uses a second, idle tank only so that the controller's output keeps being computed; the page must say it
  in the "In the engine" note, or drop the note and say "the controller kept computing".

## Engine findings and the engine request (nothing fixed; the chapter does not wait)

1. `UA` is not a manipulated variable of `dynamicTank` nor of `dynamicCSTR` (DynamicTank.cpp:428-484, DynamicCSTR.cpp:
   1262-1372): fouling took 48 restarts.
2. A PID's setpoint is a constant and its measurement has no offset (PIDController.cpp:58, :111): a drift took 48 restarts.
3. A restart loses the PID integral (announced, DynamicDriver.cpp:1068-1085); the exact repair is
   `bias = MV_last - (Kp - Ki dt) e_last`, which nothing documents; and at a saturated output the lost integral cannot be
   rebuilt from the record (one restart of the campaign, the agitator's return, resumes from the limit).
4. No way found to write ONLY the last state: `solutionControl write true` writes a folder every `writeInterval`.  The
   recorder rebuilt the state from the last trajectory row (9 digits).
5. The trajectory of a `dynamicTank` has no `T_jacket`, `T_in` nor duty column unless a controller happens to write them;
   the duty exists only as a cumulative ledger column.
6. Speed: 14 ms per step for a one-component water tank (2880 steps, 44 s; the same with ten times fewer writes): four
   T-from-H solves per RK4 step on the water package.
7. Energy verdict of every run: NOT_JUDGED, `NO_BAND_IN_DYNAMIC`, with a residual of 1.9e-14 relative.

REQUEST (one paragraph, grammar proposal; use the `choupo-record` skill before authoring).  Three small things make the
whole record ONE shippable choupoCtrl case and the reader's re-run real: (a) `UA` accepted by `setMV` of the two dynamic
vessels, so that a Schedule or a ramp Signal fouls a surface; (b) on a PID, `measurement { unit tank; cv T; offset
<controller name>; }` where the named Signal or Schedule is added to the reading before the error (a drift, a shift, a
stuck-at value), the trajectory then carrying both `TC.PV` (read) and the unit's true `T`; (c) on any controller,
`hold ( { from 1036800; to 1101600; } );` which freezes what reaches the actuator while `MV` keeps being computed and
written.  Later, as C132 wrote: `instruments ( { tag TT101; unit tank; cv T; noise { sigma 0.05; seed 132; } dropout
( { from ..; to ..; } ); } )` writing `historian.csv` with the tags only, and a `faults ( ... )` list that is sugar over
(a) to (c) and is NOT echoed in the run's public outputs.  The witness would be this tank; the chapter's table would then
come from one run and the page could offer "run it" on the site's choupoCtrl.

## Sketch of what is NOT in this chapter (and should stay out)

A second chapter is not needed.  Level faults (a leak from the tank, a stuck outflow valve, a level transmitter that
drifts) run on the same bench (`mode valve` exists) and would make section 6 twice as long: keep one mass-balance rival and
leave the rest to `data-reconciliation`.  The benchmark plant of the literature stays a named reference only.

## What the build changed (2026-12-25)

The chapter `plant-historian` was built the same day from this note.  Recorder `bin/curate/c132_historian_rows.py` (208 runs,
170 s; `--check` repeats 24 runs and finds 4032 stored numbers again, 41 s), table `plantHistorianTable.json` (93 kB).

1. **The energy residual carries the term of the stored heat.**  Without it the two fast events of the last days (the valve and
   the agitator) leave large residuals over 24 h, because the tank ends a window at another temperature than it began.  With
   it the energy balance stays closed through both, which is the truth of the plant, and the text can say so.
2. **The baseline is the range of days 0 to 4**, and not of days 0 to 9.5: a longer baseline would have told the reader that
   nothing touches the energy balance before day 9.5.  An event is counted from the first window that is outside its band by
   more than the width of the band.  Detection: conductance on day 4.79, energy residual on day 10.19 (this seed; the tests hold bands).
3. **The heat capacity of the balances is 77.2 J/(mol K)**, calibrated on the first ordinary day (it carries +1.5 % on the duty and
   -0.8 % on the feed), and it is worked Example 5.  With 75.3 the residual would stand at -1.5 kW on a day in order.
4. **The gap of the duty meter is at day 5.20 to 5.25** and not at 3.20: it stays out of the days on which Example 3 is worked.
5. **After the recalibration the 24 h residual goes below zero** (-0.7 kW on day 12.5), an echo of a reading that falls by 3 K at
   once.  The solution of question C says it, so that nobody takes it for a sixth event.
6. **Problem 4, the manual run, was made**: from the state at the release with the output of the last good scan (400.48 K) and a
   bumpless return, the tank goes to 332.26 K, 0.05 K below the temperature at the release (332.31), against 329.24 as it
   happened.  The dip belongs to the controller.  If the controller stays on manual for 12 h more: 332.0 to 334.8 K.
7. **Solutions are in the page from the start and not displayed.**  They open with a right answer, on request after a check, or
   with "show all answers"; a print style shows them.  Their titles are no headings, because the contents list of a page is made
   from headings and would name the events.  A test reads the page in order and fails if an event is named before its solution.
8. **The two diagnosis papers of 1993 and 2003 were dropped** (matched by record, not read).  Seborg and Narasimhan stay as
   further reading with the wording they already have.
9. The big figure keeps its six panels at 390 px; the questions show three panels at a time, chosen by the reader.

Weak: a simulated plant with one event at a time; the rule for "changed" has no known rate of false alarms; a stopped agitator is a
factor 0.4 on the conductance and not a stratified tank; noise does not pass through the controller.  The engine request above stands.
