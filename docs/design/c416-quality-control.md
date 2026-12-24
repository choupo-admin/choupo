# C416: quality control of a process, with the scatter sent through the engine

Status: design, 2026-12-24, measured on the built binaries of /home/user/choupo (native runs on scratch copies).  EduTools only; no
engine change, no shipped case change.  Tool id `quality-control`, title "Quality control", branch 7, node "Alarms and diagnosis".

## The engineering question

A shift reactor turns CO and steam into CO2 and H2.  The customer accepts at most 6.5 % of CO in the dry gas.  The plant makes 6.0 % on
average, yet about one lot in eighty fails.  Which input makes the failures?  Is the process in control?  And what is cheapest: more
steam (move the mean), a better temperature loop (narrow one input), a better steam ratio, or a wider limit agreed with the customer?
Answer from 16 000 engine runs: the temperature makes them, although it shows NO correlation with the product, and the capability
index ranks the remedies in the wrong order.

## Bad news first

1. THE ENGINE HAS NO MONTE CARLO DRIVER.  `src/outerDriver/OuterDriver.H:41` names a `MonteCarloDriver` in a comment; none exists
   (`ls src/outerDriver`: sweep, gridSweep, Pareto, optimization, designSpec).  `sweep` takes `values (...)` for ONE target
   (`SweepDriver.cpp:57-65`); `gridSweep` takes two lists and runs their product (`GridSweepDriver.cpp:52-61`).  A joint random sample
   of four inputs cannot be swept in one process.  So the recorder starts one `choupoSolve` per sample.  It is fast enough: 0.044 s per
   run alone (`time choupoSolve .` on the copy), 0.065 s per run with the Python around it and two sets side by side.
2. The quality variable is an impurity, so the limit is ONE-SIDED.  Cp needs two limits and does not exist here.  The chapter teaches Cp
   on a hand example with made-up numbers (said so) and uses the one-sided index Cpk = (USL - mean)/(3 s) on the engine's lots.
3. The kinetics of the case are ILLUSTRATIVE (the case says so: `constant/reactions`, A = 1.0e6, Ea = 80 kJ/mol), the reactor is isothermal
   at the feed temperature and tiny (0.01 m3, 1 kmol/h).  The input scatters (6 K, 0.5 %, 1 %, 5 %) are DECLARED by the chapter, not
   measured on a plant.  The equilibrium side is thermodynamics from the catalogue; the kinetic side is not a real catalyst.
4. No costs exist for the four remedies.  The page gives each remedy in physical terms (1 % more steam for ever; a loop twice as tight;
   a ratio twice as tight; 0.1 point of limit) and counts the lots each saves.  Prices are the reader's.
5. Shewhart 1931 is a book with no DOI in Crossref; I verified his two papers of 1926 and 1930 instead (below).  Kane 1986 verified.
6. `economics-errors` has no Monte Carlo and no tornado.  The tornado (one input at a time, money) lives in `sines-pta` (section
   "tornado") and `economics-from-zero`.  No chapter has a Monte Carlo: this one is its home.  `fault-diagnosis` section 13 already
   states ARL = 1/p and the 370: this chapter cites it in one line and adds what it lacks (constants, a shift, skew, a drift on runs).
7. Tablets (`tutorials/batch/plant/tabletPress01_dwell_and_force`, `donepezil01_tablets`) and the dryer were NOT measured: two
   candidates were, and the reactor won clearly.

## Candidates measured

A. `tutorials/steady/flash/flash01_benzene_toluene` (isothermalFlash, 40/60 kmol/h, 1 bar), drum temperature changed, benzene in the
   liquid: 367 K 0.4000 (no vapor: the product IS the feed), 368 K 0.3951, 369 K 0.3641, 370 K 0.3339, 372 K 0.2760, 374 K 0.2211 with
   3.9 kmol/h of liquid left, 376 K no liquid.  A kink and then a line: the product would be a spike at 0.40 plus a Gaussian, and two
   kelvin higher there is no product.  Rejected: the bend is a switch, and "no liquid" is not a quality.
B. `tutorials/steady/reactors/pfr02_reversible_wgs` (pfr, CO + H2O <-> CO2 + H2, 0.5 + 0.5 kmol/h, 10 bar, V 0.01 m3).  CHOSEN.
   Reactor temperature against CO in the dry product gas (CO/(CO + CO2 + H2), mol %), command `python3 scan.py`:

| T, K | 440 | 480 | 500 | 520 | 530 | 535 | 538 | 540 | 545 | 550 | 560 | 580 | 600 | 660 | 720 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CO, % dry | 53.87 | 18.46 | 10.30 | 6.647 | 6.014 | 5.922 | 5.923 | 5.945 | 6.054 | 6.223 | 6.650 | 7.607 | 8.611 | 11.82 | 15.17 |

   A valley near 537 K (5.919 %): colder, the rate is short (steep wall); hotter, equilibrium retreats (gentle slope, 0.05 % per K).
   With V = 0.002 and 0.0005 m3 the three curves join above 660 K: that branch is equilibrium alone.  Second route: at 600 K the engine
   gives X = 0.8414, and (1 - X)/(1 + X) = 0.1586/1.8414 = 8.61 %, the engine's 8.611.

Scripts and raw rows of every table below: /tmp/claude-0/s/399902235431/scratchpad/c416.tkIP/ (`run.py` writes 0/feed, V_R and A into a
copy and reads `converged/products`; `scan.py`, `mc.py`, `mc4.py`, `dr.py`, `an.py`, `an4.py`, `consts.py`; rows in `mc_a..d.json`, `dr.json`).

## The sampled process (declared)

Lot i takes four independent Gaussian inputs, z from Python's `random.Random(416).gauss`, drawn row by row (T, steam, P, activity):
reactor temperature 537 K with sigma 6 K; steam flow 0.5 kmol/h with sigma 0.5 % (CO fixed at 0.5); pressure 10 bar with sigma 1 %;
catalyst activity (factor on A) 1 with sigma 5 %.  The SAME z rows serve every set (common random numbers), so two sets differ by
the change alone.  All 16 000 + 4 000 runs converged; none refused.

### Table 1: the four remedies, n = 4000 lots each (`python3 mc4.py c`, `mc4.py d`, `an4.py`; 260 to 370 s per set)

| set | mean | s | skewness | Cpk at 6.5 (± Bissell) | lots above 6.5 | a Gaussian with that Cpk says |
|---|---|---|---|---|---|---|
| as run (537 K) | 5.999 | 0.183 | 0.74 | 0.910 ± 0.011 | 51 = 1.27 ± 0.18 % | 0.32 % |
| temperature sigma 6 -> 3 K | 5.942 | 0.145 | 0.12 | 1.281 ± 0.015 | 1 = 0.03 % | 0.006 % |
| steam +1 % (0.505 kmol/h) | 5.762 | 0.181 | 0.80 | 1.358 ± 0.016 | 11 = 0.28 ± 0.08 % | 0.002 % |
| steam sigma 0.5 -> 0.25 % | 6.000 | 0.147 | 1.40 | 1.131 ± 0.014 | 36 = 0.90 ± 0.15 % | 0.035 % |
| limit 6.5 -> 6.6, as run | 5.999 | 0.183 | 0.74 | 1.09 | 21 = 0.53 % | 0.05 % |

Read: more steam has the BEST Cpk and nine times the failures of the tighter temperature loop.  Narrowing the steam ratio removes a
fifth of the standard deviation and almost no failures, because the failures are the tail that temperature makes.
At USL 6.4: Cpk 0.729, 111 lots (2.77 %) against a Gaussian 1.44 %.  Histogram of "as run" in bins of 0.1 from 5.4: 1, 20, 109, 363,
710, 954, 790, 560, 276, 106, 60, 30, 8, 5, 2, 3, 3.  Above mean + 3 s: 38 lots; below mean - 3 s: none; a Gaussian gives 5.4 each.

### Table 2: where the variance comes from (n = 1000 all inputs, n = 500 one input alone; `python3 mc.py a`, `an.py`)

| input alone | s of CO, % | share of the total variance (0.0349) | skewness | correlation with CO in the full set |
|---|---|---|---|---|
| temperature, 6 K | 0.118 | 40 % | 2.69 | -0.02 (with the squared deviation of T: +0.59) |
| steam, 0.5 % | 0.122 | 43 % | 0.10 | -0.69 |
| activity, 5 % | 0.061 | 11 % | 0.69 | -0.35 |
| pressure, 1 % | 0.023 | 1.5 % | 0.22 | -0.13 |

The four shares add to 94 %; the rest is interaction and the error of 500 lots.  With temperature alone, 0.8 % of lots pass 6.5; with
steam alone, none of 500.

### Table 3: slopes against Monte Carlo (`python3 dr.py`: central differences at ± one sigma; s from 1000 lots)

| set point | slope x sigma: T, steam, P, activity | half second difference in T | s by slopes | s of the lots | skewness |
|---|---|---|---|---|---|
| 537 K (valley) | +0.008, -0.122, -0.023, -0.057 | 0.075 | 0.137 | 0.187 (n=1000), 0.183 (n=4000) | 0.78 |
| 550 K (slope) | +0.222, -0.124, -0.004, -0.011 | 0.026 | 0.254 | 0.257 | 0.31 |

At 550 K the slopes are right within 1 % and the lots are near Gaussian (kurtosis 2.6): mean 6.271, 201 of 1000 above 6.5 against a
Gaussian 18.6 %.  At 537 K the slopes miss 25 % of s and all of the tail.  Second route for the valley: with CO = c0 + c z^2 and
c = 0.0748, theory gives a mean shift c = 0.075, s = c sqrt(2) = 0.106 and skewness sqrt(8) = 2.83; the 500 lots with temperature alone
give 0.080, 0.118 and 2.69.

### Table 4: statistics by a second route (`python3 consts.py`: numerical integration of the range of n normal values; no table copied)

| n | d2 | d3 | A2 = 3/(d2 sqrt n) | D3 = max(0, 1 - 3 d3/d2) | D4 = 1 + 3 d3/d2 |
|---|---|---|---|---|---|
| 2 | 1.1284 | 0.8525 | 1.880 | 0 | 3.267 |
| 3 | 1.6926 | 0.8884 | 1.023 | 0 | 2.575 |
| 4 | 2.0588 | 0.8798 | 0.729 | 0 | 2.282 |
| 5 | 2.3259 | 0.8641 | 0.577 | 0 | 2.114 |
| 10 | 3.0775 | 0.7971 | 0.308 | 0.223 | 1.777 |

These are the printed constants of Montgomery's appendix to the digit shown (the builder checks against the library copy).
Average run length, one point beyond three sigma, 1/p: no shift 370.4; shift of 0.5, 1, 1.5, 2, 3 sigma at n = 1: 155.2, 43.9, 15.0,
6.3, 2.0; a shift of one sigma with averages of 4: 6.3; of 5: 4.5.
What a sample of n Gaussian values says (200 000 samples, true sigma 1, true one-sided Cpk 1): s lies in 0.35 to 1.67 (n = 5), 0.72 to
1.28 (25), 0.86 to 1.14 (100), 0.956 to 1.044 (1000), 95 % of the time; Cpk estimates lie in 0.54 to 2.96, 0.75 to 1.42, 0.86 to 1.18,
0.95 to 1.05; their standard deviation 0.68, 0.171, 0.080, 0.025 against Bissell's sqrt(1/(9n) + Cpk^2/(2(n-1))): 0.38, 0.159,
0.079, 0.025 (the formula fails at n = 5, holds from 25).  On the engine's lots (USL 6.4, consecutive samples of the first 1000):
n = 5 gives Cpk from 0.05 to 3.43; n = 25 from 0.36 to 1.19; n = 100 from 0.56 to 0.81; the 1000 give 0.70.
DECISION ON n: 4000 for the sets whose tail is compared (the failures are counted: 51 ± 7), 1000 for the others.  At n = 4000 the
Cpk carries ± 0.011; at n = 1000, ± 0.022; the error of a failure count of 1 % is ± 0.16 % and ± 0.31 %.

### Table 5: charts, drift and tampering (`python3 an4.py`, `dr.py`)

* X-bar and R on 800 subgroups of 5 (the 4000 lots as run): grand mean 5.999, R-bar 0.419, sigma = R-bar/d2 = 0.180; limits of the
  average 5.758 and 6.241, of the range 0 and 0.886.  Averages above: 5; below: 0; a Gaussian gives 1.1 each.  Ranges above: 15 against 3.7.
* Individuals with moving range on the first 1000: MR-bar 0.204, sigma 0.181, limits 5.463 and 6.550; 10 lots above, none below
  (expected 1.35 each).  On this skewed variable the false alarm comes about every 100 lots and not every 370 (38 of 4000 above).
* DRIFT: lots 1 to 25 as run, then the activity falls 1.5 % of its first value per lot.  Limits from the 25 lots: mean 6.040, MR-bar
  0.173, 5.579 to 6.501.  Lots above the upper limit: 28, 38, 42, 46, 47, then most; eight in a row above the center line: at lot 47
  (activity 0.67).  Lot 28 (activity 0.955) is mostly luck: without drift the same lot (same z) is 6.499, a hair under the limit; lots 38 and 42 are 6.228 and 6.217 without drift and 6.847 and 6.641 with it (the builder records the twin set).
  Without noise, activity 1, 0.9, 0.8, 0.7, 0.6, 0.5 gives 5.919, 6.057, 6.260, 6.560, 7.015, 7.721 at 537 K.  With activity 0.7
  the valley has moved: 537 K 6.560, 545 K 6.367, 550 K 6.398.  So the answer to the alarm is a new set point (and later a new charge).
* TAMPERING: 400 lots; after each lot the operator corrects the steam set point by (CO - 6.0)/24.6 of its value (24.6 = the slope
  in % CO per unit relative steam, from Table 3: 0.122/0.005).  Untouched: mean 6.003, s 0.189, 3 lots above 6.5.  Corrected: mean
  6.002, s 0.257, 12 lots above.  Variance ratio 1.86; theory for a straight process with Gaussian noise: 2.

## Sections

1. **Two lots are never equal.**  Idea: the recipe is fixed and the result moves, because four things the recipe does not hold move.
   Hand example, the first five lots: 5.980, 5.956, 6.022, 6.087, 5.738 % CO; mean 5.957; deviations +0.023, -0.001, +0.065, +0.130,
   -0.219; squares sum 0.0696; divided by 4, root: s = 0.132.  Then the 4000: 5.999 and 0.183.  Figure 1: the first 100 lots in
   order, the mean, the limit at 6.5; read: no trend, a band, a few high points and no low ones.  Links: `logic-and-measurement`.
2. **What five lots say.**  Idea: a mean and an s from a sample are themselves scattered.  Example: Table 4, the engine row (five
   lots: any Cpk from 0.05 to 3.43) and the Gaussian row.  Figure 2: intervals of s for n = 5, 25, 100, 1000 as bars, with the
   engine's consecutive samples as dots.  Control A: n = 5, 25, 100 redraws the dots from the recorded lots.  Link: `least-squares`
   (the interval of a fitted parameter is the same idea; not repeated).
3. **Two kinds of limits.**  Idea: 6.5 % is the customer's; mean ± 3 sigma (5.46 to 6.55 here) is the process's own voice.  Example:
   a lot at 6.52 is out of specification and inside the control limits: nothing changed in the plant, the plant is simply not good
   enough.  A lot at 5.40 is in specification and a signal.  Figure 3: Figure 1 with both pairs of lines, named.  What it does not
   show: averages are never compared with a specification.  Links: `operator-panels` (alarm limits are a third kind), `fault-diagnosis`.
4. **Capability in one number.**  Hand example first (made up, two limits): tablets 200 ± 10 mg, mean 203, s 2.5: Cp = 20/15 = 1.33,
   Cpk = 7/7.5 = 0.93; centered, both 1.33.  Then the reactor: one limit, Cpk = (6.5 - 5.999)/(3 x 0.183) = 0.91 ± 0.011 with 4000
   lots, ± 0.15 with 25.  A Gaussian with 0.91 fails 0.32 %; the lots fail 1.27 %.  Figure 4: histogram of the 4000 with the
   Gaussian of the same mean and s over it, log scale on the right tail.  Read the tail, not the middle.  Kane's indices; Bissell's interval.
5. **Scatter goes through the process.**  Idea: the process is a curve; a bell on the x axis comes out as a bell only where the
   curve is straight.  Figure 5 (the chapter's main picture): CO against temperature (the valley, engine scan), the bell of T drawn
   below at 537 and at 550 K, and the two output histograms on the left axis.  Example: Table 3 (slopes 0.137 against 0.183 in the
   valley, 0.254 against 0.257 on the slope) and the z-squared check.  Links: `approach-to-equilibrium`, `reactor-ladder` (why a valley).
6. **Which input makes the failures.**  Idea: one input at a time, others frozen.  Example: Table 2; temperature holds 40 % of the
   variance, all of the tail, and a correlation of -0.02.  Figure 6: two scatter plots of the same 1000 lots, CO against steam (a
   line with a cloud) and CO against temperature (a cup); failed lots marked.  What it does not show: a regression of CO on the
   inputs would discard temperature.  Links: `sines-pta` (tornado: the same idea in money, one input at a time), `data-reconciliation`.
7. **The cheapest change.**  Example: Table 1, the answer to the opening question.  Figure 7: four histograms on one axis with the
   limit, or one with a selector (control B: the set; the page counts lots above a limit the reader moves, 6.3 to 6.7, over the recorded
   lots).  Also the "safe" set point 550 K: mean 6.27, a fifth of the lots fail.  Links: `economics-errors`, `useful-model`.
8. **Is it in control?**  Idea: limits from the process's own short-term scatter; a point outside asks "what changed?".  Hand example:
   one subgroup of 5, its average and range, limits with A2 = 0.577 and D4 = 2.114, and where those numbers come from (Table 4).
   Run length: 370 with nothing wrong (one line, link `fault-diagnosis` section 13), 44 for one sigma, 6.3 with averages of 4.  The
   skew costs: an alarm every 100 lots here.  Figure 8: X-bar and R charts of 60 subgroups.  Figure 9: the drift, individuals chart of
   70 lots with the activity under it; read lot 28, lot 38, and the run of eight at 47.  Link: `tank-response` (a drift is slow dynamics).
9. **Do not chase the noise, and what this chapter is not.**  Example: tampering, s 0.189 to 0.257, 3 to 12 failed lots in 400.
   Figure 10 (small): both series.  Limits: declared scatters, independent inputs (a plant's are correlated), no measurement error
   in the analysis of CO, no autocorrelation between lots, an illustrative rate law, one reactor.  Cusum and multivariate charts: named, in `fault-diagnosis`.

## Problems (with solutions from the tables)

1. Twenty-five lots give mean 6.02 and s 0.17.  Cpk and its interval?  (0.94; Bissell: sqrt(1/225 + 0.94^2/48) = 0.151; so 0.64 to
   1.24: the data cannot tell a poor process from a good one.)
2. By slopes, find s at 550 K if the temperature sigma is halved.  (sqrt(0.111^2 + 0.124^2 + 0.004^2 + 0.011^2) = 0.167; valid there;
   then say why the same sum at 537 K gives 0.137 and the truth is 0.183.)
3. Subgroups of 4, the mean shifts by one sigma.  Chance that the next average signals, and the run length?  (The shift is 2 sigma of
   the average: p = 1 - Phi(1) = 0.159, ARL 6.3; with single lots 44.)
4. The customer offers 6.6 instead of 6.5 for a lower price.  From the histogram, how many lots in 4000 does that save, and how does it
   compare with the tighter temperature loop?  (51 -> 21 against 51 -> 1.)

## Quiz (right answer first here; the builder shuffles)

1. Control limits come from: the process's own scatter | the customer (the classic confusion) | the design basis (sounds official).
2. Cpk = 1.36 guarantees under 0.01 % of failures: no, only if the lots are Gaussian (0.28 % here) | yes (the table says so) | no,
   because Cpk needs two limits (that is Cp).
3. Temperature and CO have a correlation of zero, so: nothing follows; at a valley the effect is real and even | temperature does not
   matter (the regression habit) | the thermocouple is broken.
4. A process in control with three-sigma limits alarms: about once in 370 points if Gaussian, more often if skewed | never (in
   control means no alarms) | once in 20 (the 5 % habit).
5. After each lot the operator corrects the set point by the last deviation.  The scatter: grows, variance up to twice | shrinks
   (feedback always helps) | is unchanged (the corrections average out).
6. Five lots give Cpk 1.5.  Report: "not known yet; with 5 lots the interval is 0.5 to 3" | 1.5 | 1.5 ± 0.05.
7. Slopes times sigmas, summed in squares, fail when: the curve bends over one sigma | there are more than three inputs | n is small
   (that is sampling error, another thing).

## Place in the tree

Branch 7, node `alarms-diagnosis`, after `fault-diagnosis` and before `data-reconciliation`: the subject is a RUNNING process judged
lot by lot, its charts share limits and alarms with the panel and the fault chapters, and the reader arrives from `fault-diagnosis`
section 13.  Branch 9 gets a `seeAlso` under "Regression and validation" ("what a sample of n says; Monte Carlo against slopes").
Level core.  Title "Quality control"; label in the node "Capability and charts".

## Recorder plan

`bin/curate/c416_quality_rows.py` (pattern of `c1061_chiller_rows.py`; `--check`; registered in `generated_artefacts.py`):
copies `tutorials/steady/reactors/pfr02_reversible_wgs` to a temporary folder and, per run, writes `0/feed` (steam, T, P), and the
factor on `A` in `constant/reactions`; reads `converged/products`.  Declared seed 416 and the generator named; the table stores the
four INPUTS and the CO of every lot, so the page never depends on the generator.  Sets: as run 4000; tight temperature 4000; more
steam 4000; tight steam 4000; 550 K 1000; four one-input sets of 500; drift 70 and its twin without drift 70; tampering 400 (sequential:
each run needs the last result); response curves (T 440 to 720 K at activity 1 and 0.7, steam ± 3 %) about 120.  Total about 19 700
runs: 15 min alone at 0.044 s, 21 min measured with the Python overhead.  `--check` re-runs the first 50 lots of each set and the
curves (about 30 s) and compares the stored rows.  Size: about 20 000 rows of five numbers at five digits is near 0.7 MB of JSON; store
full rows for "as run" and the scatter sets, and for the three remedy sets only CO (inputs follow from the stored z and the declared
sigmas, written in the header): about 0.3 MB, loaded with the chapter only.
Page arithmetic, in `qualityControlMath.ts` with tests: mean, s, skewness, counts above a limit, Cpk and Bissell's interval, ranges,
chart limits from d2 and d3 computed by integration (test: Table 4), normal tail, ARL = 1/p.  No physics in TypeScript.

## Theory Guide

`sec:quality-control-capability`, in the chapter that holds fault detection.  (1) The process sampled: the plug-flow balance with the
rate as implemented, r = k prod C_j^order - (k/Kc) prod C_products^nu (`src/unitOperations/reactor/PFR.cpp:355-370` reverse constant
from `Reaction::equilibriumKc`, `:399-410` the rate on concentrations F_j/Q), isothermal at the feed temperature.  (2) Estimators:
mean, s; Cp, Cpk, one-sided Cpu (Kane); Bissell's standard error.  (3) Chart constants as integrals of the range distribution,
d2 = int [1 - Phi^n - (1 - Phi)^n] dx, d3 from E[R^2], A2, D3, D4; individuals 2.66 = 3/d2(2).  (4) ARL = 1/p with p for a shift.
(5) Propagation: first order (sum of squared slope x sigma) and the second-order term of one input at a valley (c, c sqrt 2, sqrt 8).
(6) Tampering: variance 2 sigma^2 under correction by the last deviation.  EduTools Guide section, `docs/ai`, capability index, PDFs.

## References (verified)

* Kane, V. E. (1986). Process capability indices. J. Qual. Technol. 18(1), 41-52. doi:10.1080/00224065.1986.11978984 (Crossref).
* Bissell, A. F. (1990). How reliable is your capability index? Applied Statistics 39(3), 331-340. doi:10.2307/2347383 (Crossref gives
  first page 331; the builder confirms the last page).
* Shewhart, W. A. (1926). Quality control charts. Bell Syst. Tech. J. 5(4), 593-603. doi:10.1002/j.1538-7305.1926.tb00125.x; and (1930)
  Economic quality control of manufactured product. Bell Syst. Tech. J. 9(2), 364-389. doi:10.1002/j.1538-7305.1930.tb00373.x (Crossref).
  The 1931 book is cited only if the builder finds a catalogue record; Crossref has only reviews of it.
* Montgomery (2009), 6th ed.: already in `lessonReferences.json` (library copy; add the pages of the constants table and of Cpk).
* Deming's funnel is NOT verified by me (Crossref has a 2018 reissue of "Out of the Crisis", doi:10.7551/mitpress/11457.001.0001,
  pages unread): the tampering section stands on the engine runs and the two-line variance argument, with or without the citation.

## Risks

* The reader may take the valley as "how shift reactors behave".  It is how THIS rate law and this volume behave; say it in section 5.
* The scatters are mine.  With steam at 2 % and temperature at 5 K (my first try, by slopes: 0.49 against a curvature term of 0.04) the
  steam hides everything and the lots look Gaussian.  The page must say that the conclusion depends on the declared scatters.
* Lot 28 in the drift figure is a lucky early alarm; a reader may conclude the chart is fast.  The twin set without drift settles it.
* Failure counts of 1 and 11 in 4000 are small numbers; the ± is on the page (Poisson, square root of the count).
* Nineteen thousand runs in a recorder: 20 min.  If Main refuses that in `generated_artefacts --check`, the short check above stands.
* One-sided limit: a reader who wants Cp on the engine's data will not find it.

## Engine findings (nothing fixed)

1. `src/outerDriver/OuterDriver.H:41` promises a `MonteCarloDriver` that does not exist; `sweep`/`gridSweep` cannot run a list of
   joint points.  A `points ( (..) (..) )` list on several targets would put the 4000 lots in one process (start-up is most of 0.044 s).
2. `pfr02_reversible_wgs`: mass closure prints 100.0018 % (in 23.0125, out 23.0129 kg/h) while the elements close to 0.0000 %.
   The catalogue molar masses do not add up across the reaction: CO 28.010 + water 18.015 = 46.025; CO2 44.010 + H2 2.016 = 46.026.
   Inside the 0.1 % band, but it is mass made by rounding.
3. Every run of this all-gas case prints 6 to 8 advisories "vapour pressure requested at T above its critical temperature" for CO and
   H2 (declared `phase gas`): noise that hides a real advisory in 4000 logs.
4. `isothermalFlash` above the dew point writes a liquid stream of zero flow with no composition (flash01 at 376 K) and exits 0: fine
   for a run, but a sampled set needs to tell "no product" from a failed run; only the missing/zero flow does.
5. The choupoSolve needs `CHOUPO_HOME` in the environment; started without it from a script it exits non-zero and writes no
   `converged/` (my first 45 runs).  A recorder must source `etc/bashrc` or set it, as `c1061_chiller_rows.py` does.

## 2026-12-24: what the build changed

* More sets than designed.  `onlyT550` (500 lots with the temperature alone at 550 K) gives the figure of section 5 the same input at both
  set points; `wild` and `wildTightT` (1000 lots each, steam scatter 1 %) show in Example 7 that the ranking of the remedies flips with the
  scatters: 44 bad lots of 1000, 17 with the steadier temperature, 11 with the steam loop back at 0.5 %.
* The lots without drift, and those left alone in the tampering figure, are the first lots of the process as run: no set of their own.
* The factors of the charts come from the density of the range (Simpson in r); a test holds them to an independent quadrature.
  D4 for five lots is 2.114.
* The difference between 11 and 1 bad lots is tested lot by lot: 10 fail only with more steam, none only with the steadier temperature,
  chance 0.2 % for a fair coin.
* The page names no remedy the cheapest: it counts lots and says what each change asks of the plant.
* One more observation: 41 of the 51 bad lots ran cold, because the cold wall of the valley is the steeper one.
* The control of section 2 shows forty samples of 5, 25 or 100 lots.  The 1931 book of Shewhart is in a library catalogue and is cited
  for further reading, for no number.  The last page of Bissell (340) is read in a citing paper, not in the journal's own record.
* The recorder resumes from a partial file and runs two processes; `--check` reruns a sample of the lots and every point of the curves, and says so.
