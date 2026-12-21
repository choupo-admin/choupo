# C1009 design review -- optimal control of the ultrafiltration laboratory

Kind: INDEPENDENT REVIEW of `docs/design/c1009-uf-optimal-control.md` at
`f7ac479258` (branch `claude/choupo-simulator-new-session-s494v2`).
Date: 2026-12-20.  The design was read against the code of that commit; the
runs below were made with the primary checkout's `choupoBatch` and
`choupoProps` on copies of the designer's scratch (`chain.py`, `a/`, `fit/`)
and of the shipped cases `diafilter04` and `diafilter04b`.  The technical
brief the design leans on was read whole (24 pages).  Nothing here is a
golden.  The design itself was not edited.

Verdict: the numbers of the design reproduce, the engine facts are right
(three line references have drifted), and the classical result holds on the
engine's runs.  Four things block the build as written (findings 1 to 4):
the diavolume definition of E1 is wrong off the constant-volume arc, the
NaCl sieving cannot be fitted from any of the three data sets, the two
measured sets cannot carry the gel fit that slices S2 and S5 are built on,
and E3 is neither the smallest form nor needed by the chapter's core.  The
rest are changes to make before the slices are briefed.

## A. What was reproduced

| claim of the design | design | this review | |
|---|---|---|---|
| `diafilter04` base run (3.2): V_final, concentration factor, J_w_final | 0.0453022 m3, 22.068, 12.1993 LMH | 0.0453021534, 22.0680523, 12.1992505; t_end 18487 s; exit 0 | equal |
| campaign closures of that run | mass 3.6e-15, worst element 3.7e-15, energy NOT_JUDGED | 3.642e-15, 3.731e-15, mass NOT_JUDGED (judged by elements), elements HOLDS, energy NOT_JUDGED | equal |
| wall time of one campaign | 0.21 s | 0.10 s (`04`), 0.14 s (`04b`) | faster here, same order |
| C708: `diafilter04` ends at 45.30 L; `04b` restarts the same state | 44.49 L, 112.38 g/L, J 11.98 | V_initial 0.0444934 m3 (ratio 1.0182); J_w_final 11.9795 LMH; liquid density 999.12 against 1017.28 kg/m3 (ratio 1.0182) | equal: the step is the density ratio |
| gel fit refused (3.3) | fatal, text quoted | exit 1, the same sentence word for word (`FitParametersMembrane.cpp:288-292`) | equal |
| switch table, 80 g/L: t1, restart c, t2, N, wash, t3, total | 17 627, 81.06, 10 799, 3.938, 242.9, 2 544, 8.603 | 17 627, 81.06, 10 799, 3.938, 242.91, 2 544, 8.6028 | equal |
| 105 g/L | 18 356, 106.83, 10 407, 3.946, 184.7, 1 805, 8.4911 | 18 356, 106.83, 10 407, 3.946, 184.70, 1 805, 8.4911 | equal |
| 110.4 g/L | 18 487, 112.38, 10 408, 3.948, 175.7, 1 671, 8.4906 | 18 488, 112.42, 10 408, 3.948, 175.59, 1 670, 8.4906 | one trajectory row apart (the stop is read on a 1 s grid) |
| 115 g/L | 18 596, 117.22, 10 430, 3.950, 168.5, 1 560, 8.496 | 18 596, 117.22, 10 430, 3.950, 168.48, 1 560, 8.4961 | equal |
| 140 g/L | 19 121, 143.31, 10 876, 3.958, 138.1, 1 022, 8.616 | 19 121, 143.31, 10 876, 3.958, 138.11, 1 022, 8.6164 | equal |
| hand fits quoted from the backlog: group A k 17.5, c_g 249; group B 14.1, 396 | as quoted | least squares on the three highest-pressure points of each file: 17.46 LMH, 249 g/L; 14.11 LMH, 396 g/L | equal |
| "+43 % and +16 %", "about 11.5 h" | | 17.5/12.2 = 1.434; 14.1/12.2 = 1.156; 8 x 1.434 = 11.48 h | equal |

**The minimum-time switch is at `c_gel / e`, and it is flat.**  A finer grid
(asked 100 to 113 g/L in steps of 1 to 2):

| asked | wash concentration (restart) | t2, s | total, h |
|---|---|---|---|
| 104 | 105.81 | 10 410 | 8.4919 |
| 106 | 107.87 | 10 405 | 8.4903 |
| 107 | 108.91 | 10 404 | 8.4900 |
| 108 | 109.93 | 10 404 | 8.4897 |
| 109 | 111.00 | 10 405 | 8.4900 |
| 110 | 112.03 | 10 407 | 8.4906 |
| 112 | 114.08 | 10 414 | 8.4922 |

The least total is at a wash concentration of 109.9 g/L, against
`c_gel / e` = 110.36: 0.4 % apart, inside the 1 s reading.  From 105.8 to
114.1 g/L the total moves by 0.03 %.  The hand law of section 2.5 gives, at
109.93 g/L with N 3.947, `t_D = N m / (A k c ln(c_g/c))` = 10 403 s against
the run's 10 404 s.  The design's own table has its least row at "110.4
asked" (8.4906 h); that row is not the minimum (8.4897 h at 108 asked), which
changes nothing in the reading but should not be quoted as the optimum.

The algebra of 2.5 was checked: the two concentration arcs sum to an integral
from `c_0` to `c_f` that does not contain `c_D`; the two-arc optimum
`c_g exp[-N/(N-1)]` follows from `L = N (L - 1)` with `L = ln(c_g/c_D)`; the
salt law `c_s0 (c_f/c_0)^R exp[-(1-R) N]` is right for a constant observed
rejection (and see finding 1 for what N must then be).

## B. File and line references

Right as cited: `GelPolarisation.H:33-58`; `BatchUnitOperation.H:378-381`;
`BatchDiafilter.H:61-66`; `BatchDiafilter.cpp:262-277`, `:343`, `:574-590`,
`:600-668`, `:615-616`, `:655`; `choupoBatch/main.cpp:219`, `:703-711`,
`:1451-1460`, `:1495-1514`; `FitParametersMembrane.cpp:64-65`, `:284-292`,
`:346-364`, `:627-650`; `choupoSolve/main.cpp:1543-1597`;
`membrane29/system/flowsheetDict:62-75`; `ufBenchRun.json:1-6`; no
`outerDict` in `choupoBatch/main.cpp`.

Drifted or inexact:

* `bool constantVolume_` is at `BatchDiafilter.H:254`, not `:239` (`:239` is
  the blank line before `area_`).
* the diavolume count is at `BatchDiafilter.H:268-269`, not `:253-254`, and it
  is NOT `V_perm / V_0` in every run: it returns 0 unless the mode is
  `constantVolume` (`diafilter04` prints `"diavolumes": 0`).
* `choupoBatch/main.cpp` has 3522 lines; `choupoSolve` reads the outerDict at
  `:853-855` (`:888` is a later use).

## C. The technical brief, claim by claim

Confirmed as the design states them: the area formula and its sectioned form
(p. 10); batch against constant-volume diafiltration and Fig. 11 (p. 10-11);
the third mode with no equations (p. 11); `C * J_f` and its maximum, `c_g/e`
as an approximation for a standard logarithmic curve, the optimum that may be
impractical and the trade of buffer for area (p. 12); Fig. 14,
`100 exp[(R-1) N]` (p. 12); two extra diavolumes and the reasons for a lower
removal (p. 13); the characterisation experiment and its sheet (p. 13-14).
Page 6, which the design did not re-read: the product loss is printed as
`100 (1 - exp[(R-1)(ln VCF + N)])`, as the coordinator quoted it.  Page 4
defines the diavolume (finding 1).

Three points the design should carry:

* p. 11 says the third mode is "primarily used when a component that is
  partially retained is being removed" and that it optimises buffer use,
  yield and exchange together.  It is not presented as a minimum-time
  recipe.  The design's "named there the optimum diafiltration strategy" is
  right; S6 must not cite the brief as the source of a time-optimal path.
* p. 12 says the optimum is to be found in BOTH buffers and the real one
  lies between the two curves.  The chapter has one buffer (water); say so.
* p. 23, the brief's own reference list prints "Ng, Lundblad, Mitra 1976 ...
  Separation Science 2: 499-502".  So the "volume 2" of C702 is the brief's
  print; section 1.4's "11 (1976)" is from memory.  The paper decides.

Misattributed: finding 9.

## D. Findings

### S1 -- block the build as written

**1. E1's diavolume count is wrong on every arc that is not a constant-volume
wash.**  E1 proposes N = integral of `Q_d` over the volume at the start of
the wash.  The brief (p. 4) defines the diavolume as buffer introduced
"compared to the retentate volume" and gives the ratio only for the
constant-volume case; it does not define it for a moving volume.  The solute
balance of the unit does: with `dV/dt = (alpha - 1) Q_p` and an observed
rejection R, `d ln c = R d ln(1/V) - (1 - R) (Q_d / V) dt`, so

    c / c_0 = VCF^R exp[-(1 - R) N],     N = integral of Q_d / V(t) dt.

That N reduces to the brief's ratio when V is constant, makes Fig. 14 and the
p. 6 loss law hold on ANY path, and is the N of the design's own section 2.5.
With "V at the start of the wash" the count is undefined for two wash arcs at
two volumes (S6), and for `alpha` 0.5 it no longer gives the washout.
Proposed change: (a) N is the integral of `Q_d / V(t)`, carried as ONE new
state (the header at `BatchDiafilter.H:258-266` forbids two integrals for one
fact: the count stays derived for the constant-volume case, where it equals
`V_perm / V_0`, and the witness says so); (b) `washoutIdeal` is published on
every run as `VCF^R0 exp[-(1 - R0) N]` instead of being "left out by name";
(c) the goldens of `diafilter01-04b` do not move (alpha 1 from t = 0 gives the
same number; concentration runs keep 0), and the witness proves both.

**2. The NaCl sieving cannot be fitted, on any of the three sets.**  Under
the gel law `c_p = S c_m` with `c_m = c_b e / (1 - S + S e)`, so the observed
rejection is `(1 - S) / (1 - S + S e)`: never negative for S <= 1, and at the
reference S = 0.99 with k = 12.2 LMH it is 2.0e-3 at 20 LMH, 2.5e-4 at 45 LMH,
3.8e-5 at 68 LMH.  A conductivity reading with any declared noise cannot tell
that from zero, and the measured sets print -4 % to -22 % (group B) and +6 %
to -7 % (group A), which the law cannot produce.  A fit of
`transportParameters.gel.sieving.NaCl` ends on its upper bound, and the fit
refuses a record whose parameter ends on a bound.  So the E4 witness ("with
the declared noise, inside its own 95 % half-widths") fails for the sieving,
step 4.2 (3) has no engine number, and S1's "fit of a constant NaCl
rejection" meets the same wall on the measured sets (negative values).
Proposed change: the salt sieving is NOT a fitted parameter.  The chapter
shows the measured observed rejections as data, states that the law bounds
them at zero from below, and washes with a DECLARED sieving (1, or the case's
0.99 with its source).  E4 loses the sieving path; if the refusal on the
bound is wanted as a lesson, it is one recorded run, named as a refusal.

**3. The two measured sets cannot carry the gel fit that S2 and S5 need.**

* Neither set reaches a plateau: from 3 to 5 bar the flux still rises by 10,
  15 and 13 % (group A at 5, 20, 40 g/L) and 28, 18 and 21 % (group B at 5,
  40, 80 g/L); group B's file says it of its own 80 g/L curve.  The engine's
  law is `min(A_w dP, J_lim)` with a sharp corner, so no parameter set fits
  both the 3 and the 5 bar points.
* Taking the highest pressure of each curve as the plateau leaves three
  points for two parameters.  Computed here: group A k = 17.5 +/- 5.0 LMH,
  `c_gel` 249 g/L with a 95 % interval of 109 to 569, correlation of k with
  ln `c_gel` -0.954; group B 14.1 +/- 3.5 LMH, 396 g/L, 187 to 840,
  correlation -0.919.  `c_gel / e` is then 92 g/L (40 to 209) and 146 g/L (69
  to 309), both ABOVE the highest concentration either group measured (40 and
  80 g/L): both recipes are extrapolations.
* Group A has no water points and its pressure columns are ambiguous (the
  file keeps `P_a` and `P_b` because the report does not say which is the
  transmembrane pressure), so its rows cannot be given to a fit that imposes
  a pressure without choosing one: a repair the file forbids.  Group B's
  three water points give 34.7, 27.3 and 23.8 LMH/bar: not a line through the
  origin.
* The files are `property uf.bench` tables with every column unit `-`, not
  the fit's dataset grammar; "copies of the two measured sets" is a
  transcription into another format with choices in it.

The design's risk list says the fit "may refuse the record"; but S5
(`diafilter08`) is defined as three recipes, two of them from those records.
Proposed change: decide before S2 is briefed.  (a) The priced comparison of
4.4 is made on SYNTHETIC sets only, two experimental designs from the same
reference rig: three concentrations up to 40 g/L (what the groups did) and
a design that brackets `c_gel / e` (to 150 g/L).  That is the course's own
teaching point (4.1) with a known truth.  (b) The measured sets are shown
with what the engine says of them, fit or refusal, and their intervals; no
recipe is priced from them unless the fit accepts the record.  (c) The
conversion of each measured file is written down per column in the new
dataset's header, group A's pressure-controlled rows are left out by name.

**4. E3 as proposed is a new mechanism, not a reuse, and the chapter's core
does not need it.**  Read:

* the drivers call an in-process callback
  `Simulator(flowsheetDict, overrides) -> SimulationResult`
  (`OuterDriver.H:83-85`; `OptimizationDriver.cpp:719`, `:1016`, `:1356`,
  `:2064`) and read KPIs as `<unit>.<kpi>` (`ResponseExtractor.H`);
* `choupoBatch` already builds that object, with `t_end` and every unit KPI
  (`main.cpp:2546-2565`) and the campaign closures (`:2664`, `:2729`) that
  `OptimizationDriver::closureViolated` reads (`OptimizationDriver.cpp:222`);
* but a campaign writes `trajectory.csv` and its instants into the case
  folder (`main.cpp:906`), and the optimiser itself refuses its pool outside
  `choupoSolve` for that reason: "the time-integrated binaries write instants
  by default and have no inventory of the files an evaluation opens yet"
  (`OptimizationDriver.cpp:900-906`);
* `EvaluationPool` forks a body of THIS process and returns records through
  a pipe (`EvaluationPool.H`); it does not start a binary on another folder,
  and no reader turns a result file back into a `SimulationResult` (no such
  function in `src/result` or `src/outerDriver`).

So "the evaluation closure runs a campaign as a child process on a cloned
case and reads its result block" is right about WHY (the files), and it
costs: a case cloner, a process launch, a result reader, the child's output,
and no browser build.  The other form, extracting `main.cpp:317-2570` into a
function the closure calls in a scratch folder, costs the refactor the design
rejected.  Neither is small, and the design's "forked evaluations already
exist" overstates what can be reused.

What the chapter needs is less.  The plant room already runs `choupoBatch`
live with overrides (`ufPlantLive.ts`, "live since 12-14").  With E1 and E2
the one-run case takes the switch concentration as ONE scalar of its recipe,
so (i) the reader moves it and the engine answers, live; (ii) a generator
(`bin/curate/c1009_uf_optimal_runs.py`, already planned) records the grid,
one engine run per row, and the page reads the least ROW; (iii) the area for
8 h is the same grid on the area.  The script holds no physics: it writes a
scalar and reads KPIs.
Proposed change: S4 is built on the recorded grid and the live knob; the
"optimiser's `c_D`" of decision 3 becomes "the least row of the engine's
grid", named so.  E3 becomes its own backlog item with its own design
(which form, the closure guard on a campaign, the file inventory), wanted by
S6 only.  Its witness must not be "the optimum equals `c_gel / e` within
`tolX`": on a surface flat to 0.03 % over 8 g/L a step tolerance does not
bound the distance to the optimum; hold the TIME to the grid's least time.

### S2 -- change before the slices are briefed

**5. The reference rig lies outside the course's accepted range.**  The bench
case's water permeability is 6.9444e-6 m/s per bar (`ufBenchRun.json`), that
is 25.0 L/(m2 h bar); the course's accepted range (not recorded here) does not contain it.  A student who
fits the synthetic set correctly fails check 4.3 (7).  Either the checks are
made against the engine only, or the reference model is declared as a
different rig than the course's.  Decide with Q1.

**6. The course's ranges are already in a pushed file.**  Section 1.3 prints
all eight accepted ranges and then asks the owner (Q1) whether they may be
published.  The design is committed on a pushed branch.  If the answer is no,
the file and its history carry them.  The coordinator should put Q1 to the
owner now and say this.

**7. The fitted values have no home the batch cases can read (E4).**
`k_film` is an entry of the UNIT (`membrane29 flowsheetDict:65`,
`diafilter04 flowsheetDict:23`), not a field of a membrane record, and it is
a property of the channel and the crossflow, not of the membrane; the gel
block is inline in every case; the record-with-fingerprints pattern of
`membrane24` is fit and use in ONE case, and a case is self-contained.  E4
says "ONE home the batch and steady cases read with a fingerprint" and leaves
three requests inside it.  Proposed change, written into E4: (a) the written
record carries the gel block and a film entry with the conditions it was
fitted at; (b) `batchDiafilter` and the steady stage read that record in
place of inline values and refuse on a fingerprint mismatch; (c) each batch
case of the chapter carries its copy of the record and of the evidence, and
the generator's `--check` holds the copies equal; (d) moving a film
coefficient from 0.036 m2 to 5.072 m2 is a NAMED assumption on the run (same
channel, same crossflow velocity).

**8. Three routes, one of them still made in TS.**  E5 publishes
`c_gelOverE` (arithmetic on an input) and the column `cJ`; the "maximum of
`C * J`" of 4.3 (1) is then taken by the page.  Proposed: the unit also
publishes `cJ_max` and the concentration at which it was met, with the
trajectory's resolution, and only when the run passed through a maximum.  Two
TS sites compute `c_g / e` today and are not in the design:
`ufBenchModel.ts:132` (`cgOverE`) and `ufPlantLive.ts:240` (the live run's
default switch); S4 lists both, as engine KPI or as a labelled hand check.
And `c_gel / e` is the optimum only for a fully retained gel solute on three
arcs; the KPI's caption says so (with a PEG sieving above zero the law's
maximum of `c J` is elsewhere, and for two arcs it is `c_g exp[-N/(N-1)]`).

**9. The brief does not explain a negative salt rejection.**  Step 4.2 (3)
"names the reasons the brief gives (p. 13)".  Those are reasons for a removal
LOWER than Fig. 14 (retention changing, binding, micelles, a Donnan effect
that "can increase retention", dead legs): all raise the retention.  The only
supported reason in the tree is the data files' own (a calibration made in
water without PEG).  Remove the attribution.

**10. The salt target is set on the wrong state.**  `chain.py` ends the wash
when the TANK reaches 20 mg/L; the last concentration then raises it:
20.056, 20.039, 20.038, 20.035, 20.014 mg/L at the end (80 to 140 g/L).  E2's
witness "ends at the PEG target with the salt target met" fails by 0.1 to
0.3 % as posed.  The target belongs to the product: the wash ends at a
threshold below it, which is a second recipe value with a constraint on the
final salt, or a declared margin.

**11. S6 does not approximate the optimal-control solution; it searches a
declared family.**  K arcs with a constant ratio each and free switch points
is a piecewise-constant control.  It contains the three-arc recipe for K >= 3,
so its best time cannot exceed it IF the search starts there; from another
start a local method on this flat surface can stop above it.  It is an upper
bound on the minimum time, certified by nothing: the engine checks no
optimality condition.  And for this law (PEG fully retained, flux a function
of the PEG concentration alone) the singular arc is "hold `c` where `c J` is
largest", which IS `alpha` = 1; the salt's rejection does not change it.  So
on the shipped model S6 can only return S4's answer or a worse one.
Proposed: (a) the page says "the best recipe found in a declared family, from
a declared start; not a solution of the optimal-control problem"; the
argument that three arcs suffice is section 2.5 and the papers of 1.4, cited
only once read; (b) S6 is given a case where the family matters, or it is not
built: a feed above `c_gel / e` (the literature's dilution arc, which needs
`alpha` above 1, a declared upper bound and a vessel volume limit in E1), or a
PEG sieving above zero; (c) the acceptance is "not above the three-arc time
from the three-arc start, and the returned ratios printed as returned".

**12. S1 claims fits that were not run.**  2.2 says the `A_w` fit "passed the
parameter and evidence stages and stopped on a unit of my scratch dataset";
the designer's `fit/system/propsDict` asks `model solutionDiffusion` on a
`membrane.rejection` table of one row.  S1's "both exist today" is a reading.
The first act of S1 is that run to its end on noise-free water points, before
the slice is briefed as needing nothing.

### S3 -- smaller

13. Line references and the "today `V_perm / V_0`" wording: section B.
14. S4 holds two cases, six steps, a Pareto front, the course ranges and a
    Theory Guide section: more than one slice of 60 calls.  Split the optimum
    (grid, three-route row, range check) from the area and the front.
15. S6 also carries "cost per kg through the batch costing chain (its own
    short design first)": a different item; take it out of S6.
16. E1, E2 and E5 are engine capabilities and owe rule 3 themselves (Theory
    Guide label for the ratio and the diavolume definition, the recipe
    grammar in `docs/ai`, the capability index, the WASM rebuild); section 6
    lists rule 3 for the EduTools slices only.
17. With `alpha` free the diafiltrate is a boundary stream: `04b` already
    ledgers it ("drawn-in 177.926 kg", closure 2.7e-14).  E1's witness
    reports that line for an `alpha` between 0 and 1.
18. Citation.  The rule read in `project-philosophy.md:197` forbids naming a
    commercial COMPETITOR in the manuals, and the Theory Guide already cites
    this brief by its publisher (`theoryGuide.tex:35419`), so 1.2's "how it is
    cited" follows the tree.  The reviewer's brief stated the rule more widely
    (no brand or product name on a user-facing surface): the architect
    settles which holds; under the wider reading the existing line moves too.
    The device names of the brief appear nowhere in the design.
19. 3.1's sentence "the total is flat there (105 to 115 g/L within 0.07 %)"
    is right; quote the minimum from a grid fine enough to hold it (section
    A).
20. The synthetic path is honest as designed: declared model, seed, sigma and
    generating commit in each file, `source synthetic`, the fit's own
    GENERATED line, the page label, a gate.  One addition: the generator
    takes its points from the engine's bench case, and the reference's gel
    law has a sharp corner, so a noise-free set has an exactly flat plateau
    that no measured set shows (finding 3); the page says the virtual bench
    is the model, in those words, where the two are drawn together.

## E. Answers to the questions put to the review

* (a) E3: finding 4.  Right reason, not the smallest form, not needed for
  S4; a recorded grid and the live knob serve the chapter.
* (b) Diavolumes: finding 1.  `integral Q_d / V_start` is wrong off the
  constant-volume arc; `integral Q_d / V(t)` agrees with p. 4 and p. 6.
* (c) Identifiability: findings 2 and 3.  k and `c_gel` from three points,
  correlation -0.95 and -0.92, `c_gel` known within a factor of five; the
  salt sieving not at all.
* (d) One quantity, one value: finding 8 (two TS sites, the maximum of
  `C * J`).
* (e) Synthetic data: honest (20), with finding 5 on its reference.
* (f) S6: finding 11.
* (g) Slices: findings 12, 14, 15, 16.

## F. Not checked

The papers of section 1.4 (not reachable here); the `membrane24` record
pattern beyond its `propsDict` header; a full `A_w` fit run; any screen; the
C702 design's own claims.
