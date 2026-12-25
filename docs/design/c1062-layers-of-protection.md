# C1062: a chapter on scenarios and layers of protection

Status: design, 2026-12-24.  EduTools only; no engine change, no shipped case changed.  Every number below is from a native run on a
scratch copy (commands named), from hand arithmetic shown, or from a named source with what was read of it.
Tool id `layers-of-protection`, title "Layers of protection", the one chapter of the empty node `scenarios-layers` (branch 8).

## The engineering question

A jacketed reactor has a temperature loop, a high-temperature alarm, a trip that stops the feed and a relief valve.  Four protections.
Is that enough, and how would one know?  The chapter answers with two things a student can compute: the TIME the process gives each
protection (from engine runs) and the FREQUENCY left after the protections that really count (arithmetic on declared numbers).

## Bad news first (what in the brief is wrong or cannot be done)

1. **The engine has no sensor, alarm or trip.**  In `choupoBatch` an event is a time in the recipe.  A trip "at 340 K" is posed in two
   runs: the first gives the instant the temperature crosses 340 K, the second places the feed stop there.  The stuck transmitter
   CANNOT be posed: with loop, alarm and trip on one frozen transmitter the engine run is simply the unprotected run.  The page says so.
2. **"Ten minutes needed, four given" does not happen on the shipped semi-batch.**  With one portion every 900 s the operator has two
   hours after the alarm.  The short window is found on the batch (3.1 min) and on fast dosing (2.9 min at one portion a minute).  This
   is better teaching than the brief's idea: the dosing interval decides whether the operator is a layer at all.
3. **Point of no return.**  For a quench of fixed size the final temperature does not depend on WHEN it acts (first law: 361.22 K for a
   quench at 60 s or at 300 s).  The deadline is the instant the mass reaches its boiling point, not a property of the quench.  For the
   feed stop the deadline is real: each portion that enters after the failure adds its heat.
4. **Frequencies and probabilities.**  The CCPS LOPA book and IEC 61511 were NOT read (not free).  Read in full or in the named parts:
   the UK regulator's worked LOPA (BSTG 2007, Appendix 1, a tank overfill), the UK regulator's page on control systems, and the US CSB
   report on T2 Laboratories.  The CCPS figures for operator response (0.1 with 10 min, 0.01 with 40 min) are quoted as the BSTG report
   quotes them.  The SIL bands are general knowledge of the standard and are marked "cited from its record, unread".  All numbers of the
   reactor's own LOPA table are DECLARED ILLUSTRATIVE, each beside the read limit that bounds it.
5. **The tank overfill is not the engine unit.**  `dynamicTank` does refuse an overflow with its time (ctrl25 copy, feed step x10:
   "OVERFLOWED at t = 856 s", 256 s after the step), but the run only confirms volume over flow.  The tank stays as the regulator's
   worked LOPA and as one problem; the reactor is the one unit followed from cause to consequence.
6. A test holds the node hidden: `gui/tests/curriculumTree.test.ts:173` expects `family=scenarios-layers` to be null.  The builder flips it.

## What already has a home (link, never explain again) and what is left

| topic | home (tool, section title) | what it shows |
|---|---|---|
| a layer is a system that can fail; hazard removed first | `process-safety` "Failure of protective layers: Gall and Kletz" | order of design questions |
| layers out of service | `process-safety` "Bhopal, 1984: the layers that existed on paper" | public summaries, no arithmetic |
| cooling failure, accumulation, MTSR, MTT, T_D24, classes | `process-safety` sections 4 to 12 | batch26/27 live; T after failure, never time |
| interlock on the feed works / fails / whole tank enters | `process-safety` "Feed failure and the dosing vessel" | 338.8 / 398.0 K; batch28 day tank |
| relief causes, set pressures, sizing, two-phase vent | `overpressure` (all), "Two-phase venting of a runaway" | the last layer's size |
| alarm definition, priority, alarm flood, rate | `operator-panels` "Alarm limits and the alarm state", "Alarm rate" | engine alarm intervals; CHIS6 targets |
| limits, false alarm against late alarm, voting 2 of 3 | `fault-diagnosis` "Limits and alarms", "Redundant sensors and voting" | toy plants |
| five kinds of measure, the bund's place | `bund` "The bund among the layers of protection" | prevention to mitigation, in words |
| radiation and dispersion after a release | `pool-fire`, `stack-dispersion` | consequence beyond the fence |
| valves, pairing of loops | `loop-placement` | the loop itself |

LEFT TO TEACH (nothing of it exists; grep of every lesson for HAZOP, LOPA, guide word, failure on demand: zero hits): (a) deviations
from guide words on a line; (b) the scenario as a clock: time from failure to alarm, to trip setting, to the limit; (c) the three tests
of a layer: in time, large enough, independent; (d) the arithmetic of frequency times probabilities against a target; (e) failure on
demand of a dormant device and its test interval; (f) why relief is last.  That is a full chapter.  It must stay out of MTSR theory.

## Measured (native runs, 2026-12-24; scratch scripts, replaced by the recorder of the chapter)

Reaction of batch26/27 (fictitious A + B -> P, first order in B, k = 1e8 exp(-70000/RT) 1/s, -60 kJ/mol B, 5 mol B, 4050 J/K).
Boiling point = `T_bubble` at 1.013 bar by `choupoProps` on a copy of `props/thermo/bubble01_reaction_mass_boiling_point` with the
reactor's composition at the failure instant.  Alarm setting 335 K and trip setting 340 K are the chapter's declared choices.

**A. Batch (batch26 copy, `setParameter reactor adiabatic 1` at t = 0, write every 1 s, `choupoBatch`).**

| event | time after the failure, s | reactor, K |
|---|---|---|
| alarm setting | 69.6 | 335 |
| trip setting | 121.1 | 340 |
| boiling point of the mass (0.2/0.2/0/0.6) | 255.2 | 369.1 |
| end, closed liquid (hypothetical) | about 400 | 404.07 |

Window from alarm to boiling: 185.6 s = 3.1 min.  Second routes: initial slope k n_B dH / C = 8.32e-4 x 5 x 60000 / 4050 = 0.0616 K/s,
so 5 K in 81 s if the rate did not grow (engine 69.6 s, it grows); a step of 0.1 s in place of 0.5 s moves no printed digit.
Failure at 600 s (shipped): alarm after 117.3 s, end 374.96 K, boiling point then 376.0 K: never boils.

**B. Quench of the batch (cold solvent S at 293.15 K charged from a `batchAccumulator` by a recipe `transfer`; failure at 0).**

| quench at, s | before, K | B left, mol | after mixing, K | final, K |
|---|---|---|---|---|
| 60 | 334.13 | 4.721 | 318.35 | 361.22 |
| 120 | 339.77 | 4.341 | 321.83 | 361.22 |
| 240 | 362.84 | 2.783 | 336.13 | 361.22 |
| 300 (after boiling would start) | 393.20 | 0.734 | 354.88 | 361.22 |

| solvent charged at 120 s, mol | final, K | hand (4050 x 404.07 + 170 n x 293.15)/(4050 + 170 n) | boiling point of the quenched mass, K |
|---|---|---|---|
| 5 | 384.83 | 384.83 | 371.3: too small |
| 10 | 371.28 | 371.28 | 373.0: margin 1.7 K |
| 15 | 361.22 | 361.22 | 374.3 |
| 20 | 353.43 at 3000 s | 353.45 | 375.4 |
| 30 | 338.50 at 3000 s, still reacting | 342.25 | 377.0 |

**C. Semi-batch (batch27 copy, recipe rewritten: 16 equal portions every `interval`; failure 1 s after the third portion; the feed
goes on unless stopped by `transfer dosingTank -> heldFeed` at the stop time).**  Window = last stop that keeps the peak under the
boiling point of the failure instant, found by bisection on the stop time (12 runs), minus the alarm time.

| interval, s | largest B in normal run, mol | peak jacket duty, W | boiling point, K | alarm after, s | free run boils after, s | last useful stop after, s | window after alarm | free end, K |
|---|---|---|---|---|---|---|---|---|
| 900 | 0.593 | 29.6 | 378.5 | 773 | 8118 | 8099 | 7326 s = 122 min | 398.0 |
| 450 | 0.998 | 49.8 | 377.8 | 512 | 3647 | 3599 | 3087 s = 51 min | 400.2 |
| 225 | 1.732 | 86.8 | 377.2 | 376 | 1807 | 1799 | 1423 s = 24 min | 401.8 |
| 120 | 2.623 | 130.9 | 376.9 | 303 | 975 | 839 | 536 s = 8.9 min | 402.8 |
| 60 | 3.530 | 176.2 | 376.7 | 243 | 629 | 419 | 176 s = 2.9 min | 403.4 |
| batch (all at once) | 5 | (0.0616 K/s x 4050 = 250) | 369.1 | 69.6 | 255.2 | none (quench only) | 186 s = 3.1 min | 404.1 |

Hand check of a duty: 8.32e-4 x 0.593 x 60000 = 29.6 W.  At 900 s: stop at the alarm gives a peak of 339.13 K (no portion entered);
a trip at 340 K (1366 s after the failure) or an operator 600 s after the alarm both give 344.34 K (one more portion entered); with 9
more portions 377.45 K, with 10 381.75 K.  At 60 s: stop at the alarm 365.15 K; operator 600 s after the alarm 403.40 K (all in).
At 120 s: stop at the alarm 354.81 K; 600 s later 378.13 K, above 376.9.

**D. Tank (for one problem).**  `ctrl/ctrl25_tank_imposed_outflow_step` copy, ethanol feed step multiplied by 10 at 600 s, `choupoCtrl`:
stops with "the vessel OVERFLOWED at t = 856 s (level 0.500922 m against a declared height of 0.5 m)", 256 s after the step.  Hand:
0.25 m x 0.0314 m2 = 7.85 L over 5.556e-4 kmol/s x about 0.0587 m3/kmol = 0.0326 L/s gives 241 s (the molar volume changes as ethanol enters).

## Sources read (and how far)

* **CSB (2009).  T2 Laboratories, Inc. Runaway Reaction.  Report 2008-3-I-FL** (csb.gov, PDF read by text search and the cited pages):
  cooling problem reported 1:23 pm, reactor burst 1:33 pm; four killed, 32 injured; findings: cooling "susceptible to single-point
  failures due to a lack of design redundancy", "No emergency source of cooling existed", relief "designed ... for normal operating
  conditions"; "CSB found no evidence that T2 ever performed the HAZOP"; a disk set at 75 psig in place of 400 psig "likely" relieves the first reaction.
* **HSE / Buncefield Standards Task Group (2007).  Safety and environmental standards for fuel storage sites, final report**, 118 p.
  (copy on icheme.org).  Read: paragraphs 16 to 25, 72 to 75 and Appendix 1 whole.  Used: paragraph 22 (the gauge of Tank 912 "remained
  static while approximately 550 m3/hr" was delivered); Appendix 1: three initiating events 0.052, 0.0052, 0.0006 per year; first layer
  (gauge alarms and operator) 0.1; independent high-level alarm 0.007, with operator 0.017; modifiers 0.4, 0.3, 0.05, 0.8; result
  5.1e-7 per year against a criterion of 1e-6; "The numbers are for illustration only"; paragraph 28: two alarms from the same gauge
  have "a common mode of failure"; paragraph 43: limits 1e-3 (employee), 1e-4 (public), broadly acceptable 1e-6 per year; paragraph 45:
  these are for all hazards together, not for one scenario; paragraph 48: definition of an independent protection layer; paragraph 54:
  operator response 0.1 with 10 minutes and 0.01 with 40 minutes (quoting the CCPS book), "typical" 0.1 in the standard's Table F3.
  MY RECOMPUTATION of paragraph 35: 0.0048 x (8.84e-5 + 8.84e-6 + 1.02e-5) = 5.16e-7 (the report prints 5.1e-7).
* **HSE, "Control systems" (technical measures document, hse.gov.uk/comah/sragtech/techmeascontsyst.htm, read 2026-12-24)**: a
  non-safety-related control system "Not better than 10^-5/hr" (x 8760 h = 0.088 per year); operator action 10^-1 per demand typical,
  10^-2 best; proof-test interval "an order of magnitude less than the mean time between failure of the system and the demand rate".
* Already in `lessonReferences.json` (keep the wording): HSE CHIS6; Crowl and Louvar 2019; Stoessel 2020; CCPS 2017 (relief).
* Verified on Crossref, NOT read, to be listed as further reading with that status: CCPS (2001) Layer of Protection Analysis, Wiley,
  doi 10.1002/9780470935590; CCPS (2015) Guidelines for Initiating Events and Independent Protection Layers, doi 10.1002/9781118948743;
  Crawley and Tyler (2015) HAZOP: Guide to Best Practice, 3rd ed., Elsevier, ISBN 978-0-323-39460-4 (chapters found on Crossref).
* NOT verified (name only if the builder verifies): IEC 61511-1 and IEC 61882.  HSE "Reducing risks, protecting people" could not be
  downloaded (404); its limits are read through BSTG paragraph 43.

## Sections (9; each one idea, one example from the tables, one figure that the text reads)

1. **Four protections and ten minutes.**  Image before any formula: the 2007 batch of the CSB report, a cooling problem at 1:23 pm
   and a burst at 1:33 pm.  It had a cooling system with no second supply, and a relief device sized for normal operation.  Counting
   devices is not the answer; the chapter asks of each one three questions (in time, large enough, independent) and then multiplies.
   Figure 1: the reactor with its loop, alarm, trip, relief valve and bund drawn as rings around the hazard, each ring labelled with
   the question it must pass.  Reads: nothing is computed yet.  Links: `process-safety` (hazard first), `bund` (five kinds of measure).
   Statement, once and plainly: the exercise does not replace a study by a qualified team with the plant's own data.
2. **From a line to a deviation.**  A deviation is a guide word applied to a quantity on a line.  Small table for the two lines of the
   reactor (cooling water, feed of B): NO cooling flow (the failure of table A, C); LESS cooling (not posable: the jacket has no
   capacity in the engine); MORE feed (the dosing interval of table C: 900 to 60 s raises the largest unreacted B from 0.593 to
   3.530 mol and the peak duty from 29.6 to 176.2 W); NO feed (harmless here: the page says why, B is the limiting reactant);
   REVERSE flow in the feed line (not run; `process-safety` Bhopal: water into a tank); OTHER THAN (wrong material; not run).
   Each row: cause, consequence, existing protection, and "run" or "not posable".  Example 1: the row MORE feed with its two numbers.
   Figure 2: normal-operation saw-tooth of unreacted B for 900 s and 225 s on one axis (mol against time as fraction of dosing).
   Reads: faster dosing is a deviation that needs no failure to store heat.  Does not show: any temperature, the jacket holds 330 K.
3. **The scenario is a clock.**  Batch, cooling lost at 0 (table A).  Figure 3: T against time, 0 to 320 s, with three horizontal
   lines (335, 340, 369.1 K) and the three instants 70, 121, 255 s; the curve beyond the boiling point dashed and labelled
   "closed liquid, hypothetical".  Example 2: the hand slope 0.0616 K/s and why the engine is faster.  Reads: the alarm leaves 186 s.
   Does not show: pressure, vapor, or what the vessel does after boiling starts (`overpressure`).
4. **Is the action in time?**  Semi-batch (table C).  A feed stop has a deadline: the last portion that may enter.  Figure 4: window
   after the alarm (minutes, log axis) against dosing interval, five recorded points and the batch, with two horizontal lines at 10
   and 40 min (operator response as BSTG paragraph 54 quotes it).  CONTROL 1: dosing interval (five recorded runs), which redraws
   T(t) of the free run with the alarm, the last useful stop and the boiling point.  Example 3: at 900 s, 9 more portions give
   377.45 K and 10 give 381.75 K against 378.5.  Example 4: at 60 s the operator who acts 600 s after the alarm finds 403.40 K.
   Reads: the same alarm is a layer at 900 s (122 min) and not at 120 s (8.9 min) or on the batch (3.1 min).
5. **Is the action large enough?**  The quench (table B).  Figure 5, two panels: left, T(t) for a 15 mol quench at 60, 120 and 240 s,
   three paths to the same 361.22 K; right, final T against moles of solvent with the boiling point of the quenched mass: 5 mol
   fails (384.83 > 371.3), 10 mol passes by 1.7 K.  Example 5: the hand formula of the table.  Reads: size is a first-law question,
   time is not, as long as it acts before 255 s.  Limit stated: a very large quench leaves unreacted B cold (30 mol: still reacting
   at 3000 s); the hazard is postponed, not removed.
6. **Is the layer independent?**  Definition from BSTG paragraph 48.  Three ways to fail it on this reactor: the alarm reads the
   loop's transmitter; the trip closes the loop's valve; both wait for the same operator.  Public case in one sentence: the level
   gauge that "remained static" while 550 m3/h entered (BSTG paragraph 22), and the regulator's own example giving ONE credit of 0.1
   to two alarms from one gauge (paragraph 28).  Engine note: with loop, alarm and trip on one frozen transmitter the run is the free
   run of table C (398.0 K at 900 s).  Hand example 6 (two trips in parallel, declared numbers): alone 0.01; two independent
   (lambda T)^2/3 = 1.3e-4; with one tenth of the failures common, 0.1 x 0.01 = 1e-3 dominates.  Figure 6: two small diagrams, one
   transmitter feeding three boxes against three transmitters, with the credits under each.  Link: `fault-diagnosis` (voting).
7. **The arithmetic of layers.**  Small numbers first: one cause in ten years, a layer that fails once in ten demands, the event
   once in a hundred years.  Then the regulator's table reproduced line by line (Example 7, with the recomputed 5.16e-7), then the
   reactor's table (below).  Figure 7: a ladder on a logarithmic frequency axis, per year, one step down per credited layer, the
   target as a line.  CONTROL 2: which layers are credited (operator, trip, relief sized for the runaway, shared transmitter); the
   operator's credit is not a switch, it follows from the window of control 1.  Reads: where the ladder ends against the target.
   Does not show: consequence size, conditional modifiers (named, in the regulator's example only), or the sum over other scenarios.
8. **A trip sleeps.**  A dormant device fails without anyone seeing; only a test or a demand finds out.  With a constant rate lambda
   of unseen dangerous failures, the chance of being failed grows as lambda t and is reset by a test every T: average lambda T / 2
   (derivation in three lines, valid for lambda T much less than 1).  Figure 8: saw-tooth of the probability against time for T = 0.5,
   1 and 5 years, with the averages.  Example 8: lambda = 0.02 per year (declared): 0.005, 0.01, 0.05; never tested, 1 - exp(-0.02 t),
   18 % after ten years.  Reading of the regulator's float switch: 0.007 with a test every six months corresponds, under this formula,
   to 0.028 per year, one unseen failure in 36 years (page arithmetic, said so).  The bands of safety integrity level as a table of
   four rows (0.1 to 0.01, ..., 1e-4 to 1e-5), marked as cited from the standard's record.  A test that does not include the valve
   tests half a trip (BSTG paragraph 24: "end to end").
9. **Why the relief valve is last, and what comes first.**  Every earlier layer keeps the material in the vessel.  The relief valve
   saves the vessel by sending the contents out, so it needs a place for them (`overpressure` "Disposal", `stack-dispersion`, `bund`),
   it must be sized for THIS scenario and its two-phase flow (`overpressure` "Two-phase venting of a runaway"; the 2007 disk was not),
   and it too has a probability of failure.  Then the answer to the opening question in two ladders side by side: the same four
   devices give 1e-6 per year on the reactor dosed every 900 s and 1e-5 on the batch, and 1e-3 when the cause is the transmitter
   that the alarm and the trip share.  The cheapest decade was the dosing interval (`process-safety`).

**The reactor's table (all DECLARED ILLUSTRATIVE; target 1e-5 per year, declared, inside the regulator's tolerable region).**

| row | value | bound that was read |
|---|---|---|
| cause: loss of cooling | 0.1 per year | control system "not better than 1e-5/hr" = 0.088 per year (HSE page) |
| alarm and operator stops the feed | 0.1 if the window is at least 10 min, else 1 | 0.1 typical, 0.01 best (HSE page); 10 and 40 min (BSTG par. 54) |
| trip on the feed, own transmitter and valve | 0.01 (0.02 per year, tested yearly) | section 8 |
| relief sized for the runaway | 0.01 | none read: declared |

| case | product, per year | against 1e-5 |
|---|---|---|
| dosed every 900 s (window 122 min) | 0.1 x 0.1 x 0.01 x 0.01 = 1e-6 | ten times below |
| dosed every 60 s or batch (window 3 min) | 0.1 x 1 x 0.01 x 0.01 = 1e-5 | on the line, no margin |
| relief sized for normal operation | 0.1 x 0.1 x 0.01 x 1 = 1e-4 | ten times above |
| cause is the shared transmitter (loop, alarm, trip) | 0.1 x 1 x 1 x 0.01 = 1e-3 | a hundred times above |
| trip never tested for five years (0.05) | 0.1 x 0.1 x 0.05 x 0.01 = 5e-6 | half the margin gone |

## Problems (4, with solutions) and quiz (7)

P1. Dosing every 225 s: is the operator a layer?  Window 1423 s = 24 min: yes at 0.1, not at 0.01; product 1e-6; what changes at 120 s.
P2. Tank of table D: an alarm at 0.40 m; time from the alarm to overflow by volume over flow (about 100 s of the 256 s); can an
    operator be credited?  No; what could (a trip on an independent switch).  Compare the regulator's "30 minutes in worst case".
P3. Quench sizing: the least solvent at 293.15 K that keeps the batch 5 K under the boiling point of the quenched mass (between 10
    and 15 mol; solve the hand formula against the recorded boiling points; state that the boiling point moves with the amount).
P4. A trip with 0.03 per year: the test interval for 0.01 (8 months); two such trips with one tenth common cause, tested yearly:
    (0.03)^2/3 + 0.1 x 0.015 = 3e-4 + 1.5e-3; which term to attack.

Quiz (right answer first; why each wrong one tempts):
1. What decides whether an alarm is a layer?  The time it leaves against the time the response needs.  (Tempting: its priority; its
   set point alone; that it exists on the panel.)
2. Alarm and trip on one transmitter, cause is that transmitter: credits?  None.  (Two; one; "the trip is automatic so it counts".)
3. A quench twice as late: final temperature?  The same, if still before boiling.  (Higher: confuses rate with energy.)
4. Halving the test interval of a trip does what to its average failure on demand?  Halves it.  (Nothing "because the device is the same"; squares it.)
5. Which change bought a decade without a device?  Dosing every 900 s in place of 60 s.  (A second alarm on the same transmitter.)
6. Why is the relief valve last?  It ends the scenario by releasing the contents.  ("It is the least reliable"; "it is the cheapest".)
7. A product of 1e-6 per year against a regulator's 1e-6 for all hazards: acceptable?  Not by itself; other scenarios add (BSTG
   paragraph 45).  ("Yes, equal"; "yes, because numbers are conservative".)

## Place in the tree and registries

`curriculumTree.ts`, node `scenarios-layers`: `entry: "layers-of-protection"`, child `{ tool: "layers-of-protection", label: "Layers of
protection", why: "Deviations, the time each layer has, and the arithmetic of independent layers." }`; keep the intro; seeAlso
`operator-panels`, `fault-diagnosis`.  Level core.  Blurb: "Deviation, time for each layer, independence and the arithmetic of
protection." (11 words).  `process-safety` section "Feed failure and the dosing vessel" and `bund` section 2 gain a `leadsTo` here;
`overpressure` "Governing scenario" too.  Accent "Process safety".

## Recorder plan

`bin/curate/c1062_layers_rows.py` (`--check`), writes `gui/src/ui/methods/layersOfProtectionTable.json`.  All cases written into a
temporary folder from shipped ones: batch26 (recipe replaced; a `batchAccumulator` `quenchTank` and its `0/internalStates` file added),
batch27 (recipe regenerated for each interval; `writeInterval` 1 s on the free runs), bubble01 (four composition lines), ctrl25 (one
step; the overflow time is parsed from the error line, exit code 2 is expected).  Runs: batch free 1; quench 4 times + 5 amounts;
per interval 1 normal + 1 free + 1 stop-at-alarm + 1 operator-at-600 s + 12 bisection = 16, times 5; about 12 bubble points; 1 tank.
About 105 runs of 0.3 s each: under two minutes, one process at a time.  The recorder FAILS if: a first-law hand value of table B
differs from the run by more than 0.01 K where the run has finished; a window is not monotonic in the interval; the batch boils
later than the 60 s semi-batch free run would suggest (ordering check); the tank does not stop.  Trajectories kept at 5 s for the
figures (about 6 curves of 300 points).  The page does only: products of declared numbers, lambda T / 2, differences of times.

## Theory Guide section to write

`\label{sec:layers-of-protection}` "Scenarios, time to act and independent layers" in the safety chapter, after the cooling-failure
section.  Equations as used: (1) window t_w = t_last - t_alarm, with t_last the largest stop time whose peak stays below T_bubble of
the failure instant; (2) quench: T_f = (C T_ad + n c_S T_q)/(C + n c_S), independent of the instant; (3) f = f_IE x product of PFD_i,
valid only for independent layers; (4) PFD_avg = lambda T / 2 from the average of 1 - exp(-lambda t); two in parallel (lambda T)^2/3
plus beta lambda T / 2.  As implemented in the engine: the cooling failure is the `adiabatic` key of `setParameter`
(`src/unitOperations/batch/BatchReactor.cpp:1847`), integrated by the adiabatic liquid energy balance with the heat of reaction
re-resolved at the vessel's T (`BatchReactor.cpp:1593`); a charge into a hot vessel is mixed by enthalpy equality, a Newton solve on
T (`src/unitOperations/batch/BatchUnitOperation.cpp:194`, loop near 255 to 275); the tank refuses an overflow
(`src/unitOperations/dynamic/VariableVolumeHoldup.cpp:141`).  (3) and (4) are NOT in the engine: say so.  EduTools Guide section
`sec:edu-layers-of-protection`; `docs/ai`; capability index unchanged (no capability).

## Limits the page states

Fictitious substances; a closed liquid with no vapor, so nothing after the boiling point is a prediction; no sensor, alarm, trip or
valve dynamics in the engine (a trip is a time read from a first run; detection delay and valve stroke are zero); no decomposition
reaction (T_D24 is `process-safety`'s assumed input); alarm 335 K and trip 340 K are choices; every frequency and probability of the
reactor's table is illustrative and bounded only by the read limits; one scenario, one consequence, no conditional modifiers, no sum
over scenarios; the simple formula for a tested device ignores repair time, test coverage and failures caused by the test; the
operator's 10 and 40 minutes are read second-hand.  The exercise does not replace a hazard study by a qualified team.

## Safety of the text itself

A chapter about protection: no real substance, no real recipe, no way to defeat a layer is described beyond what the two public
reports say happened; accident facts only from the CSB report and the UK regulator's report; no company of vendors named (the 2007
plant is named as the CSB report names it, once, in the reference).

## Risks

* The window depends on the declared alarm setting and on taking the boiling point at the failure composition (it rises by 1 to
  14 K as the mass converts: 378.5 to 392.1 K along the 900 s free run).  The page must say that the fixed value is the cautious one.
* Failure after the third portion is a choice; `process-safety` shows that the worst instant comes early.  Keep one instant, say so.
* The reader may take 1e-6 as "safe".  Section 7 must carry BSTG paragraph 45 and the word illustrative on the figure itself.
* Two controls only; the second must not become a calculator of arbitrary numbers: fixed declared values, switches only.
* The SIL band table rests on an unread standard: the builder verifies it in an official text or shows it with that status.
* Section 5 uses the batch and section 4 the semi-batch: one reactor, two ways to charge it.  The text must say this at each switch.

## Engine findings (nothing fixed)

1. `choupoBatch` reports the energy law as NOT_JUDGED on every cooling-failure run ("no adiabatic vessel is ledgered yet",
   ENERGY_BALANCE_UNAVAILABLE).  The first law does close on the runs by hand (quench finals equal to 0.01 K).
2. A `batchReactor` passes its own bubble point without a word: the 900 s free run ends at 398.0 K, 6 K above the boiling point of
   its final mass (392.1 K at 13500 s, 394.9 K at the end).  Known and stated by `process-safety`; no announcement in the log.
3. An isothermal `batchReactor` has no jacket capacity: the peak duty goes from 29.6 to 176.2 W with the dosing rate and 330 K is
   held regardless, so "more feed than the jacket can cool" and "less cooling" cannot be posed.
4. No measured variable, alarm or conditional event exists in `choupoBatch`: an action "when T crosses 340 K" needs two runs.
5. `choupoCtrl` on an overflow exits with code 2 and the time only in the error line; rows written before it remain.  Good
   behavior (refused, not clamped); a recorder must parse the message.

## 2026-12-24: the architect's review and what the build changed

These points overrule the sections above.

* **The feed trip protects nothing in the batch**, where all of B is inside from the start.  The batch has a row and a ladder of its own:
  0.1 x 1 (operator, 3.1 min) x 0.01 (quench) x 0.01 (relief) = 1e-5 per year.  The quench opens on its own thermometer and valve at 340 K
  (121 s, against boiling at 255 s) and is credited only because section 5 shows 15 mol to be enough (peak 361.2 K, boiling 374.3 K).
  With the feed trip alone the batch ends at 1e-3.
* **The feed trip at 60 s between portions was run before it was credited**: stopped at 340 K (360 s) the peak is 374.34 K against 376.7 K.
  It holds with 2.4 K and 59 s to spare, and the page says that a valve that needs a minute would miss it.
* **The last useful portion was off by one.**  At 900 s eight more portions peak at 377.4 K and the ninth takes the mass to 381.8 K
  (boiling 378.5 K); the design had nine and ten.  The recorder now runs every number of portions and the test holds the count.
* **The tank of Problem 2**: the design multiplies the STEP of the inflow of ctrl25 by ten, not the flow (overflow 256 s after the step).
* **The table of safety integrity levels stands**: a public letter of the US Defense Nuclear Facilities Safety Board (5 May 2011) prints the
  three bands.  IEC 61511-1, IEC 61882, the LOPA book and the HAZOP book are further reading, with their records checked and no number taken.
* The ten and forty minutes are named as read in the 2007 report of the Buncefield Standards Task Group, paragraph 54, which quotes a handbook.
* The boiling point at the composition of the failure is used everywhere, and the text says once that it is the cautious choice.
* Section 9 has no figure of its own: its table of seven ladders says what the bars would have said.  Nine figures, two controls.
* A seventh ladder, the trip tested every five years (5e-6), joins sections 8 and 9.
* At 60 s the trip and the last useful stop allow the same six portions, so two curves coincide; the figure draws one dashed on the other.
