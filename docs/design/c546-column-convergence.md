# C546 (remaining line): a chapter that shows a rigorous column converge, and stall

Status: design, 2026-12-24.  EduTools only; no engine change, no shipped case change.  Every number below is from a native run of
`choupoSolve` (commit 51283fa4c5) on a scratch copy of a shipped case, made today.  Not built, not seen on a screen.

Tool id `column-convergence`, title "Column convergence", level advanced, in the Distillation branch right after
`equilibrium-or-rate-based` (label "Models") and before `stages-to-hardware`, tree label "Convergence".  Reason for the place: "Models"
says which stage model describes a column; this chapter says what the solver of that model does.  It is also listed under Numerics
(the block that holds `relaxation`, `wegstein`, `tear-streams`) as a second link, with no second home.

## The engineering question

A column separates toluene from n-hexadecane: 100 kmol/h, half of each, 20 stages, reflux ratio 3.  With a distillate of 49 kmol/h the
solver finishes in 22 iterations.  With 50 it needs a better start.  With 51 it runs 242 iterations in four attempts.  The equations
are the same and the change is 2 % of the feed.  What did the solver do in each run, why did it stall, and what is the smallest thing
to declare so that it does not?

Short answer that the chapter builds: between 49 and 51 kmol/h the temperature front crosses the whole column (stage 19 to stage 2).
A start that has the front on the wrong side leaves Newton with a small residual and a long way to go.  The cure is a start with the
front in the right place: one word (`seed thermodynamic;`) or the profile of a neighbor on the same side.

## Bad news first (what in the brief is wrong or cannot be done as written)

1. **Verbosity 3 or 4 does not print the Newton iterations of the MESH models.**  Only Wang-Henke prints a table per pass (max|dx|,
   balance/F, T top, T bottom).  `simultaneous` and `fullMESH` print one line: `Converged: yes  Newton iters: 5  ||F|| = 3.879e-15`.
   No step length is printed anywhere (it exists as `NDTrace::alpha`, `src/solver/NewtonND.H:70`, and is dropped).
2. What a recorder CAN parse: (a) the result JSON on stdout, key `"convergence": { "<unit>": [ ... ] }`: the norm of the residual at
   every iteration, written only at verbosity >= 3 (`DistillationColumn.cpp:1996-1999`, `3760`; `ColumnWangHenke.cpp:460`;
   `choupoSolve/main.cpp:332`).  All attempts are concatenated with no separator (column30: 247 numbers = 80+80+80+2+5).  (b) The
   environment variable `CHOUPO_COLUMN_FREEZE=<dir>` (`ColumnWork.H:157-220`): one file per Newton solve,
   `<dir>/<unit>/solveNNNNN_<rung>.txt`, with the whole unknown vector and the whole residual vector at every iteration, as hex floats.
   This is what lets a student SEE the iterations (the profile at iteration 0, 5, 20, 80).  It is a debugging hook, not a published
   output: see Risks.  It does not record the steps of the pseudo-transient march, only the Newton solves before and after it.
3. `column01_benzene_toluene` and `column02_simultaneous` are NOT the same column: column01 is fed at 370 K (q = 0.3028), column02 at
   365 K (q = 1.0013).  "Same column, three models" is made by the recorder from column02 by changing the `model` word.
4. The "nearly singular" column is not singular in the matrix sense.  The diagnosis of `column25` prints "equilibrated condition
   number 1.2e+05 ... the failure is not a singularity" and opens with "could not tell why the column did not converge"; the
   near-singular remark is about the specification (D equal to the toluene fed).  The chapter must use the engine's meaning.
5. The whole list does not fit and most of it shows nothing.  The decanter (column26, 26b, 26c), Murphree (column27), the Young column
   (column28) and column12 converge in 3 to 6 iterations from the default start: there is no iteration story in them.  They are CUT and
   left to the User Guide section.  Kept: three models on one column; the front and the ladder (column22, 25, 30 family); a declared
   profile; the march; one section for two liquids (column29 to 29b); a box for analytic against numerical Jacobian.
6. Analytic against numerical Jacobian changes neither the iterations nor the time on the case that has both (column03: 5 and 5
   iterations, wall 0.147 and 0.139 s); it changes the residual evaluations (70 against 130).  It is a box, not a section.
7. The backlog row names `column25b`; no such case exists.

## Measured (commands)

Runner: copy the case into a scratch folder, `cd /home/user/choupo && . etc/bashrc`, then
`CHOUPO_COLUMN_FREEZE=<copy>/freeze /home/user/choupo/choupoSolve .` inside the copy; variants by `sed` on `system/flowsheetDict`
(one key) or by writing `system/solverDict` with a `distillationColumn { ... }` block.  Wall time is the whole process.

**T1. One column, three models** (column02's column: benzene/toluene, 15 stages, feed on 8, R = 2, D = 50 of 100 kmol/h, 1 atm).

| model | what iterates | iterations | residual history (norm, feed-scaled) | x_D benzene | time |
|---|---|---|---|---|---|
| WangHenke (`model` word changed) | bubble-point passes | 137 | 1.3e-2 ... 9.7e-10, ratio per pass 0.893 from pass 20 on | 0.98127 | 0.07 s |
| simultaneous (shipped) | Newton, 30 unknowns | 5 | 1.34, 0.139, 1.83e-2, 2.52e-4, 3.40e-8, then 3.9e-15 | 0.98127 | 0.05 s |
| fullMESH (column06) | Newton 30, then Newton 60 | 5 + 4 | second solve: 2.12, 2.70e-3, 2.81e-4, 1.77e-7, then 2.7e-14 | 0.97810 | 0.07 s |

**T2. The hand column: 3 stages** (same case, `nStages 3; feedStage 2;`; column01 and column06 need their `postDict` views removed,
they name stage 8; column02 has none).  Unknowns per stage: x_benzene, T.  Residual rows per stage: benzene balance divided by the
feed (out minus in), then Sum(y) - 1.  From the freeze file of the `simultaneous` run:

| iteration | x1, T1 / K | x2, T2 / K | x3, T3 / K | residual rows (bal 1, sum 1, bal 2, sum 2, bal 3, sum 3) | norm |
|---|---|---|---|---|---|
| 0 | 0.5000, 360.00 | 0.5000, 370.00 | 0.5000, 380.00 | -0.416, -0.146, -0.376, +0.147, +0.848, +0.514 | 1.16 |
| 1 | 0.5270, 364.84 | 0.3779, 369.10 | 0.2669, 374.44 | -0.0026, +0.0103, -0.1067, +0.0029, +0.1143, +0.0489 | 0.164 |
| 2 | 0.5479, 363.90 | 0.3941, 368.48 | 0.2475, 373.51 | 2.7e-4, -1.3e-4, -2.1e-3, -1.1e-4, 1.5e-3, 7.7e-4 | 2.69e-3 |
| 3 | 0.5484, 363.89 | 0.3947, 368.47 | 0.2476, 373.48 | all below 6e-7 | 7.82e-7 |
| 4 | 0.54838, 363.891 | 0.394678, 368.465 | 0.247555, 373.478 | | 2.3e-13 |

Hand check of iteration 0 (page arithmetic): sqrt(0.416^2 + 0.146^2 + 0.376^2 + 0.147^2 + 0.848^2 + 0.514^2) = sqrt(1.341) = 1.158.
Second route for the reboiler row: L2 x2 - V3 y3 - B x3 with L' = 0.05559, V' = 0.04170, B = 0.01389 kmol/s, y3 = K x = 1.06 (benzene
at 380 K, K about 2.1) gives -0.0233 kmol/s, divided by F = 0.02778 kmol/s: -0.84; the engine prints +0.848 (out minus in).
Wang-Henke on the same 3 stages: 13 passes, balance residual 1.27e-2, 2.86e-3, 6.68e-4, ... 2.99e-10, ratio 0.232 every pass, same
profile (0.54838, 363.89 K).  fullMESH on the 3 stages: 4 + 3 iterations, 12 unknowns (x, T, V, L per stage; V2 moves from 0.041667 to
0.040999 kmol/s, x_D from 0.7524 to 0.7515).

**T3. The wall: distillate rate swept on column22** (toluene/n-hexadecane, 20 stages, feed on 10, R = 3, feed 300 K, `simultaneous`).

| D, kmol/h | attempts | Newton iterations (all attempts) | answer from | final norm | time | front (largest T jump) |
|---|---|---|---|---|---|---|
| 40 | 1 | 10 | default seed | 3.0e-10 | 0.06 s | stage 19-20 |
| 45 | 1 | 11 | default seed | 8.5e-11 | 0.06 s | stage 19-20 (T20 = 488 K) |
| 48 | 1 | 16 | default seed | 2.2e-10 | 0.06 s | |
| 49 | 1 | 22 | default seed | 9.4e-11 | 0.12 s | stage 19-20 (428, 539 K) |
| 49.5 | 1 | 46 | default seed | 1.3e-10 | 0.18 s | |
| 49.9 | 1 | 66 | default seed | 9.7e-11 | 0.21 s | |
| 50 (shipped) | 2 | 80 + 7 | thermodynamic profile | 9.68e-10 (tolerance 1e-9) | 0.21 s | stages 10-12 (392, 452, 548 K) |
| 50.1 | 4 | 242 | march, tight hand-off | 2.8e-11 | 3.4 s | |
| 51 | 4 | 80 + 80 + 80 + 2 | march, tight hand-off (517 steps) | 3.6e-15 | 0.9 s | stages 1-2 (439, 536 K) |
| 55 | 4 | 242 | march, tight hand-off | 4.9e-15 | 0.6 s | stages 1-2 (475, 543 K) |

Overall balance by hand: at D = 49 the distillate is pure toluene, so the bottoms hold 1 of 51 kmol/h: x_B = 0.0196 (run: 0.020).  At
D = 51 the bottoms are pure hexadecane, so the distillate holds 1 of 51: x_D = 0.9804 (run and README: 0.9804).  At D = 50 both are
pure and the balance says nothing about where the front sits; the run puts toluene at 2.2e-13 in the reboiler.

**T4. Inside the stalled solve** (D = 50, default seed, freeze file `solve00001`): the start is 295 to 315 K (feed 300 K).

| iteration | norm | stage 17, 18, 19, 20 temperatures / K | largest step in T / K | worst row |
|---|---|---|---|---|
| 0 | 4.55 | 312, 313, 314, 315 | | |
| 5 | 1.81 | 381, 381, 381, 416 | 22.2 | balance, stage 20 |
| 10 | 0.874 | 387, 387, 389, 465 | 6.3 | balance, stage 20 |
| 20 | 0.345 | 389, 389, 405, 516 | 4.5 | balance, stage 20 |
| 40 | 0.106 | 390, 393, 467, 552 | 2.3 | balance, stage 18 |
| 60 | 0.074 | 391, 403, 510, 557 | 1.9 | balance, stage 18 |
| 80 (stop) | 0.053 | 391, 441, 545, 559 | 1.9 | balance, stage 17 |

The 470 K point of the front sits between stages 19 and 20 at iteration 20, on stage 19 at iteration 40 and near stage 18.3 at iteration 80: about one stage in 50 iterations, with 7 more to go (the answer has it at stage 11).  From the thermodynamic
profile (front already at stages 10 to 12: 392, 451, 544 K) the same Newton gives 0.254, 1.68e-2, 2.06e-4, 4.25e-6, 1.12e-6, 2.89e-7,
7.06e-9 and stops at 9.68e-10.

**T5. What to declare** (column22 variants).

| D | declared | attempts | iterations | result |
|---|---|---|---|---|
| 45 | nothing | 1 | 11 | converged |
| 45 | `seed thermodynamic;` | 1 | 4 | converged |
| 49 | `seed thermodynamic;` | 1 | 5 (was 22) | converged |
| 49.9 | `seed thermodynamic;` | 1 | 7 (was 66) | converged |
| 51 | `seed thermodynamic;` | 3 | 162 (was 242) | converged by the march; the profile itself stalls at 0.428 |
| 51 | profile of D = 52 in `0/internalStates/` | 1 | 16 | converged |
| 51 | profile of D = 55 | 1 | 24 | converged |
| 51 | profile of D = 50 (other side of the wall) | 3 | 161 | converged by the march |
| 49.9 | profile of D = 49 | 3 | 162 (was 66 with nothing) | starts at norm 1.07e-2, 80 iterations later 7.4e-3; march |
| 50 | profile of D = 49 | 3 | 240 | NOT converged, exit 2 (9.3e-3; march to 6.5e-6) |
| 50 | `pseudoTransient { }` | 1 | 70 steps, 4 rejected, 210 inner; then 21 | converged, 4.3e-10 |
| 51 | `pseudoTransient { }` | 3 | 71 steps then 80; fall-back 80 + 80 | NOT converged, exit 2 |
| 50 | `lineSearch none;` | 4 | 320 | NOT converged; best attempt stalls at 1.7e-8 |
| 50 | `model WangHenke;` | | 200 passes | NOT converged: 6.26e-9 from pass 20 to pass 200 (tolerance 1e-9) |

**T6. The refused column** (column25: the same mixture, 12 stages, feed on 6, D swept).  D = 45: 12 iterations.  D = 49: 28.  D = 50
(shipped): four attempts, 320 iterations, exit 2; the attempts stop at 5.2e-2, 6.0e-3, 3.6e-2 and 2.92e-7 (flat from iteration 15 of
the last).  D = 51: 242 iterations, converged.  D = 55: 241, converged.  `fullMESH` at D = 50 on 20 stages (column30 with D changed):
exit 2 at 1.09e-7; at D = 49: 22 + 8 iterations; at D = 51 (shipped column30): 80 + 80 + 80 + 2, then the full MESH in 5 (4.14,
0.546, 4.0e-2, 2.6e-4, 9.2e-9), Q_reboiler 4745.19 kW equal to its own envelope 4745.19.

**T7. A converged column that is wrong** (column29, water/1-butanol, 12 stages): Newton 2.41, 1.45, 0.684, 7.0e-2, 6.9e-4, 3.2e-8,
then 1.5e-14 in 6 iterations, and the run is refused: stage 7 liquid (367.42 K, water 0.8194) splits, tm = -0.0245, all 12 stages
affected.  column29b (`model fullMESH; liquidPhases two; condenser { type partial; }`): 6 + 3 + 3 iterations (the split solves start
at 5.3e-2 and 2.97), every stage at 367.747 K with liquids at water 0.9803 and 0.6513, beta 0.513 (stages 1-7), 0.880 (8-11), 0.918 (12).
Time 0.3 s each.

**T8. Jacobian** (column03, ethanol/water NRTL, 16 stages, `system/solverDict`): `jacobian analytic;` (the default here) 5 iterations,
70 residual evaluations (64 of them the dense audit of the first iteration, 4.17e-8 largest departure from finite differences);
`jacobian fd;` 5 iterations, 130 residual evaluations (124 in Jacobians, 3 colors); norms 8.3e-15 and 9.7e-15.

Other timings: column26 1.5 s, 26b 1.6 s, 26c 1.6 s, column27 0.07 s, column28 2.3 s, column12 0.05 s, column03 0.25 s.

## Sections

1. **Six numbers and six equations.**  Idea: a column is a list of unknowns and a list of rows that must be zero; converging is
   making the rows zero.  Example: the 3-stage column of T2, iteration 0: the guess, the six rows, the norm 1.16 by hand.
   Figure 1: three stacked stages, each with its two unknowns and its two rows as bars (signed), at iteration 0.  Read: the reboiler
   rows are the largest (+0.848, +0.514) because 380 K is too hot for a liquid at x = 0.5.  It does not show the answer.
   Links: `column-system` (the balances), `equations-to-result` (residual, tolerance, order): not re-explained.
2. **Two ways to drive the rows to zero.**  Idea: one stage at a time, in sweeps (bubble point, then the balances with the
   temperatures frozen), or all rows at once (Newton).  Example: T2: 13 passes at a ratio 0.232 against 4 iterations
   (1.16, 0.164, 2.7e-3, 7.8e-7).  Figure 2: norm against iteration, log scale, both methods on the 3 stages and on the 15 stages of
   T1 (137 passes at 0.893 against 5).  Read: a straight line is a fixed ratio; the Newton curve bends down (digits double).  The
   ratio goes from 0.232 to 0.893 when the stages go from 3 to 15: the sweep carries information one stage per pass.
   Links: `relaxation` (fixed-ratio iteration and its gain), `linear-algebra-without-pain` (the block-tridiagonal solve): one line each.
3. **What the energy balance adds.**  Idea: `fullMESH` doubles the unknowns (V and L per stage) and starts from the answer of the
   constant-molar-overflow Newton.  Example: T1 third row and T2 (V2 0.041667 to 0.040999 kmol/s; x_D 0.98127 to 0.97810).  Figure 3:
   the two residual histories end to end (5 then 4), with the jump back up to 2.12 when the energy rows appear.  Read: the second
   start is not zero because the first answer does not close the energy rows.  Limit: which model to choose is in
   `equilibrium-or-rate-based` and in the User Guide; not here.
4. **A front that has to travel.**  Idea: a sharp split has a temperature front; where it sits depends on D, and near D = F z_light
   it crosses the column.  Example: T3 final profiles at 49, 50 and 51, and the hand balance (0.0196, 0.9804).  Figure 4:
   temperature against stage for D = 45, 49, 50, 51, 55 (five curves).  Read: two families and one curve alone in the middle; 2
   kmol/h move the front about 18 stages.  Control 1 (slider over the recorded D values) redraws this figure and shows attempts and
   iterations.
5. **Watching a stall.**  Idea: a small residual is not a short distance.  Example: T4.  Figure 5 (the figure of the chapter): left,
   temperature against stage at iterations 0, 5, 20, 40, 80 with the answer dashed; right, the norm against iteration with the step
   in T.  Control 2: a scrubber over the 81 recorded iterates.  Read: by iteration 5 the column is hot and nearly right everywhere
   except the front; after that each iteration moves the front a fraction of a stage (steps of 2 K), and the worst row walks up from
   stage 20 to 17.  It does not show a wrong model: the same Newton finishes in 7 from a start with the front in place.
6. **The ladder the solver climbs by itself.**  Idea: default seed, thermodynamic profile, march, march with a tight hand-off; never
   another model.  Example: T3 as a chart.  Figure 6: iterations against D (log), colored by the rung that answered, with the wall at
   50.  Read: the count climbs 10, 22, 46, 66 toward the wall from the left; right of it every run needs the march.  The march is a
   false time step that lets the front move a stage at a time without overshooting (517 steps at D = 51).  Link `relaxation`.
   Limit: the march's own steps are not recorded; the page shows its start, its hand-off and its count from the log line.
7. **The smallest thing to declare.**  Idea: give the solver the front, not more iterations.  Example: T5.  Figure 7: bars of total
   iterations for D = 49.9 and D = 51 under each declaration.  Read: one word takes 66 to 7; a neighbor on the same side takes 242 to
   16; a neighbor on the other side is worse than nothing (66 becomes 162) and at D = 50 turns a converging column into a failing one.
   Rule drawn: approach the specification from the side where the answer lives.
8. **When the run stops: reading the failure.**  Idea: a failure has a value, a trend and a place.  Example: T6 and the two floors
   of T5: column25 flat at 2.92e-7 for 65 iterations, Wang-Henke flat at 6.26e-9 for 180 passes, against a tolerance of 1e-9;
   column22 passes at 9.68e-10.  Figure 8: the four attempts of column25 on one axis.  Read: falling slowly = a front still moving
   (declare a start); flat on a floor = the specification leaves a direction undetermined (move D to 45: 12 iterations); the
   diagnosis names D = toluene fed and says the matrix is not singular (1.2e5).  Link `equations-to-result` for tolerance.
9. **Zero residual, wrong column.**  Idea: convergence says the rows are zero, not that the rows are the right ones.  Example: T7.
   Figure 9: the six iterations of column29 beside tm per stage (all negative).  Read: a clean quadratic finish and a refusal; one
   declaration (`liquidPhases two;`) adds 6 iterations and gives two liquids on every stage.  Link `how-many-phases` (tangent-plane
   distance, not re-derived) and `residue-curves`, `column-network` for what such columns are for.  Box: analytic against numerical
   Jacobian (T8), link `quasi-newton` for what an approximate Jacobian costs.

Nine figures is two over the usual; figures 3 and 9 may be small.  Limits stated at the end: one mixture family for the stall
(ideal liquid, relative volatility 273); iteration counts depend on the engine version; no run here is held to a measurement.

## Worked examples (8)

E1 norm of iteration 0 by hand (1.158).  E2 the reboiler row by hand (-0.84 against 0.848).  E3 the ratio of the sweep: 0.232 on 3
stages; passes for nine decades at 0.893: ln(1e-9)/ln(0.893) = 183, the run needs 137 from 1.3e-2.  E4 Newton's order: 2.69e-3
squared is 7.2e-6, the next norm is 7.8e-7.  E5 the two overall balances at D = 49 and 51.  E6 speed of the front: 1.2 stages in 60
iterations, 7 to go, so about 350 more (the budget is 80).  E7 the neighbor's profile: 16 against 242.  E8 column25 moved to D = 45.

## Problems (4, with solutions)

P1. A history reads 0.31, 0.22, 0.16, 0.11.  Sweep or Newton, and how many more to 1e-9?  (Ratio 0.71; ln(1e-9/0.11)/ln(0.71) = 54.)
P2. Feed 100 kmol/h with 30 of the light component, sharp split.  Which D is the wall, and which neighbor's profile for D = 31?
    (30; one above 30, such as 33.)
P3. A run ends flat at 3e-7 after 80 iterations with products at 1.00000.  Two things to try, in order.  (Read the diagnosis; move D
    off the component's feed or specify a recovery; more iterations do nothing.)
P4. A column converges in 6 iterations to 1e-14 and the run is refused.  What was tested after convergence and what is declared?

## Quiz (7; right answer first, then why each wrong one tempts)

1. Residual 1e-2 from a neighbor's profile, 5e-2 from the default.  Which is closer to converging?  Neither can be told from the
   norm (T5: 1.07e-2 crawled, 0.254 finished in 7).  Tempting: "the smaller", because the norm is the stop test.
2. Sweeps take 13 passes on 3 stages and 137 on 15 because: the ratio per pass rises with the stage count.  Tempting: "harder
   thermodynamics" (same mixture); "tighter tolerance" (same).
3. What `seed thermodynamic;` changes: the start only.  Tempting: "the model" (the log says never), "the tolerance".
4. At D = 51 the best neighbor is D = 52, not 50.  Tempting: 50 is "closer in D".
5. A history flat at 2.9e-7 means: a floor set by the specification and the arithmetic.  Tempting: "needs more iterations".
6. `fullMESH` starts at 2.12 after a converged first solve because new rows appeared.  Tempting: "the first solve was wrong".
7. A column that converged to 1e-14: may still be refused (a liquid that cannot exist).  Tempting: "is solved".

## Recorder plan

`bin/curate/c546_convergence_rows.py` (`--check`; registered in `generated_artefacts.py`); writes `gui/src/ui/methods/generated/
columnConvergenceRows.json`.  It copies shipped cases to a temporary folder, edits one key, runs with `CHOUPO_COLUMN_FREEZE`, and
reads (a) the `convergence` array and the `[solver]`/`[work]`/`[diagnosis]` lines, (b) the freeze files, decoded with the layout
measured here: constant molar overflow, per stage (x_1 .. x_{n-1}, T), rows (balance per component but the last, Sum y - 1); full MESH,
per stage (x .., T, V, L) with V and L in kmol/s.  Runs: T1 3, T2 3, T3 12, T5 12 (profiles copied from the T3 runs), T6 6, T7 2, T8 2:
40 runs, the longest 3.4 s, about 20 s in all; run one at a time.  The recorder FAILS if: a run in T3 changes its answering rung;
the 3-stage iterates differ from the stored ones beyond 1e-6; a run listed as "not converged" converges (then the page's text is
false).  Iteration counts are stored as recorded and compared with a band of 2 (platform arithmetic), not bit-equal.
Zero physics in TypeScript: the page computes norms, ratios, step sizes and the two overall balances, and says so.

## Theory Guide section to write

`\subsection{Reading a column's iterations}\label{sec:column-convergence-read}` in `ch:mesh`, after `sec:column-diagnosis`.  As
implemented: the unknown vector and row order per stage (measured above; `ColumnResidual.cpp`); every material row divided by the
total feed so that 1e-9 is a fraction (`DistillationColumn.cpp:1353`, `3546`); the stop of the bubble-point method on balances
(`ColumnWangHenke.cpp:241-242`, `461`, 200 passes at `239`); the norm published per iteration (`DistillationColumn.cpp:1996-1999`,
`3760`); the ladder and its tight rung (`ColumnLadder.cpp:256-295`, `DistillationColumn.cpp:2461-2465`); the march's nine settings
(`src/solver/PseudoTransient.H:77-89`); the near-singular remark (`ColumnDiagnosis.cpp:346-379`); the `jacobian` word
(`ColumnSpec.cpp:1091`); the freeze file (`ColumnWork.H:157-220`).  It cites, not repeats: `sec:column-thermo-seed`,
`sec:column-pseudo-transient`, `sec:column-near-singular`, `sec:column-liquid-stability`, `sec:column-two-liquid-stages`.
User Guide `sec:column-practice-converge` gains one pointer to the chapter; `modelDocs.ts` unchanged.  EduTools Guide section,
`docs/ai`, capability index, catalogue, PDFs as rule 3.

References (verified today on api.crossref.org): Naphtali and Sandholm, "Multicomponent separation calculations by linearization",
AIChE Journal 17(1), 148-153 (1971), doi 10.1002/aic.690170130.  Kelley and Keyes, "Convergence Analysis of Pseudo-Transient
Continuation", SIAM J. Numer. Anal. 35(2), 508-523 (1998), doi 10.1137/S0036142996304796.  Already in `lessonReferences.json`:
Seader, Henley and Roper (2011); Henley and Seader (1981).  Wang and Henke (1966) is NOT verified (no DOI found; I did not search
further): cite the method through Seader et al. or verify first.

## Risks

* The chapter's best figure depends on `CHOUPO_COLUMN_FREEZE`, a debug hook with no gate and no promise.  If the engine's owner
  will not keep it, sections 1 and 5 lose their iterates and keep only the norms (still buildable from the `convergence` array).
* Iteration counts move with any change to the Newton, the seed or the ladder; the recorder's `--check` will go red on such a
  landing.  That is intended, and it is a cost for the other session.
* The stall is shown on one ideal, very wide-boiling pair.  A student may conclude that every stall is a front.  Section 8 names the
  second kind (a floor) and the limits say that no other kind is shown.
* Why column25 (12 stages) stalls at D = 50 while column22 (20 stages) passes at 9.68e-10 is not explained by anything I measured.
  The page must say "passes by a hair" and not give a cause.
* The march's steps cannot be drawn (not recorded).

## Engine findings (for the owner; nothing fixed)

1. `pseudoTransient { }` turns a converging column into a failing one: column22 at D = 51 converges without the block (242
   iterations, rung 3) and exits 2 with it (march 71 steps, Newton stalls at 3.2e-2, fall-back runs only the default seed and the
   thermodynamic profile, 240 iterations, 5.7e-2).  The User Guide says the fall-back prevents exactly this.
2. A declared `stageProfile` does the same: column22 at D = 50 converges in 80 + 7 with nothing declared and exits 2 with the
   converged profile of D = 49 in `0/` (9.3e-3; the thermodynamic rung is skipped by design).  At D = 49.9 it costs 162 iterations
   against 66.
3. With a declared profile whose residual is already below the hand-off (1.07e-2 < 0.1), "retry rung 2" marches 0 steps and repeats
   the identical Newton: 80 iterations for nothing (freeze files 1 and 2 are equal to every printed digit).
4. column25: the diagnosis headline is "could not tell why" while its first bullet tells why; the last attempt sits at 2.92e-7 for 65
   iterations and the run is refused at a tolerance of 1e-9.  column30 at D = 50: exit 2 at 1.09e-7.  column22 at D = 50 passes at
   9.68e-10: the shipped tutorial holds by 3 % of the tolerance.
5. `model WangHenke;` on column22 at D = 50: flat at 6.26e-9 from pass 20 to 200, exit 2; its diagnosis says "the Newton stopped after
   200 iterations" (there is no Newton) and "max|dx| = 0.000000, bubble-point residual 0.000000" (printed with too few digits).  The
   User Guide recommends this model for wide-boiling mixtures.
6. Under the analytic Jacobian the `[work]` line reports `Jacobian evaluations by kind {FD-coloured 64}`: the 64 are the dense audit.
7. The MESH Newton prints no iteration table at any verbosity and drops the step length; the `convergence` array concatenates
   attempts with no marker; column28 dumps every solve twice (two passes).
8. column29's unit is named `column25`, so its refusal reads "distillationColumn 'column25'".
9. User Guide `sec:column-practice-converge` is stale against this build: it quotes 32 steady iterations after the march on column22
   (measured 21, 4.268e-10), 8 from the thermodynamic profile (measured 7), and a duty of 4284.4 kW with envelope 3633.7 (the result
   JSON gives 4236.59 and 3656.49).
10. `column01` and `column06` cannot have `nStages` changed without editing `system/postDict` (a view names stage 8; exit 2 after a
    converged solve).

## Built, and what changed from the text above (2026-12-24)

Rows by `bin/curate/c546_convergence_rows.py`; everything above was measured again on this tree.  The chapter follows this section where the two differ.

* **"The same side helps, the other side hurts" is wrong** (table T2, section 7, P2, quiz 1 and 4, the short answer).  Neighbors on the same side of
  50 stall too: 49.9 from 49, 49 from 49.9, 49 from 49.5, 49.9 from 49.5, 49.5 from 49.9.  In 37 declared starts (34 with a front at 470 K at both ends) what orders the outcome is
  the distance the front has to move: below 0.15 stages all 10 converge in 4 to 22 iterations; beyond 0.5 all 14 stop at 80; of the 10 between, 9 converge
  in 30 to 79 and one stalls (49 from 49.5, 0.21 stages, against 0.21 for one that converges in 79).  The initial norm does not order them (50 from 50.1 starts at 9.8e-4 and
  stalls; the thermodynamic profile at 48 starts at 0.86 and needs 6), nor does the difference in D.  Figure 7 is a plot of iterations against that distance.  The rule is an
  observation on column22, and the page says so.
* The thermodynamic profile puts the front within 0.13 stages for D up to 50 and about two stages off above it: that is why `seed thermodynamic;` serves one
  side only.
* The step is shortened by the line search: far from the front a row loses 10 % and later 5 % per iteration, the lengths its safeguard `[0.1 a, 0.5 a]`
  (`src/solver/NewtonND.cpp:1009`) gives after one and two refused trials.  `lineSearch none;` stalls from the default start as well (0.054 after 80), so the page
  does not call the shortening the only cause.
* The crawl: 1.31 stages in 60 iterations with 7.1 to go, about 325 iterations more (the text above says 1.2 and 350).
* column29b: the butanol-rich share on stage 12 is 0.921; the 0.918 above belongs to the seed phase.
* Figures 3 and 9 are small.  The D control and the iterate control choose stored rows only.
* The User Guide numbers of finding 9 are corrected (21 iterations, 4.268e-10, hand-off 8.692e-02; 7; 4236.6 and 3656.5 kW), and
  `sec:column-practice-converge` points to the chapter.  The sentence of the User Guide on the fall-back, contradicted by finding 1, is left for the
  engine's owner: either the engine or the sentence has to change.
* Wang and Henke (1966) is not among the chapter's references; the Theory Guide cites it as it already did.
