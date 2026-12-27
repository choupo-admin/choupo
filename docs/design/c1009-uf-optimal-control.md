# C1009: optimal control of the ultrafiltration laboratory on a model fitted to lab data

Kind: DESIGN.  Status: DESIGNED, nothing built, NOT yet reviewed (an
independent reviewer challenges sections 2 and 5 against the code before any
slice starts).  Written 2026-12-20 on the tree of
`claude/choupo-simulator-new-session-s494v2`.  Every engine fact carries the
`file:line` it was read at.  Every number marked RUN was produced in this
session by the primary binaries on scratch copies of shipped cases (section 3);
nothing in the tree was changed besides this file and its index row.

The request (Vítor, 2026-12-20, BACKLOG C1009): in the ultrafiltration
laboratory (C702: PEG 20 000 + NaCl on the plate-and-frame bench of the IST
session) the student measures flux and rejection, fits a model, lets the
engine choose the operating recipe (minimum time, or minimum wash water, for a
salt removal and a final PEG concentration), and checks the recipe back on the
bench, including what a wrong fitted model costs.

## 0. Decisions in short

1. **The decision variable is the diafiltrate ratio `alpha = Q_d / Q_p`**, a
   scalar the recipe sets: 0 is concentration, 1 is constant-volume washing.
   One engine addition (E1) answers C709 and is the control variable of the
   optimal-control literature at once.
2. **The first optimum is a parameter optimum** (the PEG concentration at
   which the wash is made, `c_D`), found by the engine's existing optimisers
   run over `choupoBatch` (E3).  The "optimal control" case proper is the same
   machinery with more arcs and a free `alpha` per arc (slice S6); no
   trajectory optimiser is requested.
3. **Three routes to the same concentration, all engine numbers**: the
   optimiser's `c_D`, the maximum of `C * J` along one concentration run, and
   `c_gel / e` from the fitted `c_gel`.  They agree when the flux follows the
   logarithmic law and the page says when they must not.
4. **The lab data are of two declared kinds**: the two student groups' bench
   tables already in the tree (`source measured`), and a NAMED synthetic set
   generated from the engine's bench case plus seeded, declared noise
   (`source synthetic`).  Only the synthetic set has a known truth, so only it
   can price a wrong model; the measured sets show that two real groups
   disagree.
5. **Four engine requests, each small, each with a witness** (section 5).
   Nothing of the request's core (fit of the gel law, one-run recipe,
   optimisation of a batch recipe) runs today; section 3 measures that.
6. **Zero physics in TypeScript**: the page's present quadrature of the gel
   law (`gui/src/ui/methods/experiments/ufPlantModel.ts:17-34`) stays a
   labelled hand check and stops being the source of `C*`.

## 1. What lab data exists

### 1.1 In the tree

| what | where | note |
|---|---|---|
| Bench table of student group A (PEG 5/20/40 g/L, three pressures, timed permeate, permeate conductivity) | `tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl/constant/experimental/m20_groupA_peg_nacl.dat:42-81` | `source measured`, transcribed as printed (`:45-52`); five inconsistencies recorded, not repaired (`:25-39`): sample volume, nominal tank salt, negative rejections, a "permeability" through three different solutions, two calibrations |
| Bench table of group B (pure water at 1/3/5 bar, PEG 5/40/80 g/L) | same folder, `m20_groupB_water_peg_nacl.dat` (data block at the end of the file) | the only pure-water points in the tree (three), hence the only measured basis of a water permeability |
| The bench case | `tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl` (`system/flowsheetDict:62-75`: area 0.036 m2, `k_film` 3.3889e-6 m/s, `c_gel` 300 kg/m3, sieving PEG 0 / NaCl 0.99) | the values are the owner's solution report's, not a fit made by the engine (`:35-48`, `:75`) |
| The recorded bench run of the page | `gui/src/ui/methods/experiments/ufBenchRun.json:1-6` (case, commit `7edc85d33e`, recorded 2026-12-13, command) | recorded, because the pressure sweep does not run in the browser build (BACKLOG C702) |
| The plant pair | `tutorials/batch/membrane/diafilter04_peg_nacl_concentrate_wash`, `diafilter04b_peg_nacl_wash` | two cases chained by a file (README of the first, section "How the two stages are chained") |
| The C702 design | `docs/design/c702-uf-virtual-lab.md` (sources read: protocol, solution report, module data sheet, the tangential-flow technical brief, the 2008 mass-transfer paper) | its section 9 lists what was still unread |
| Fits already quoted | BACKLOG C702: group A `k` 17.5 L/(m2 h), `c_g` 249 g/L; group B 14.1, 396; solution report 12.2, 300 | these are hand fits quoted in the backlog row; the engine has fitted none of them (section 3.3) |

No isotherm-like flux table exists in a `diafilter0*` case: those cases carry
parameters, not data.

### 1.2 Read in this session

The manufacturer's technical brief "Protein Concentration and Diafiltration by
Tangential Flow Filtration" (24 pages; pages 9-14 read here; C702 tag [M]):

* p. 10: membrane area = filtrate volume / (flux x process time), sectioned
  when a concentration, a diafiltration and a second concentration have
  different fluxes;
* p. 10-11: batch against constant-volume diafiltration (Fig. 11); a third
  mode in which volume and concentration both follow a controlled path, named
  there the optimum diafiltration strategy, with no equations given;
* p. 12: the diafiltration optimisation parameter `C * J_f`, evaluated on the
  measured flux curve and maximised over `C` (Fig. 13), gives the
  concentration of minimum area; the rule `c_g / e` is called an
  approximation valid when the flux follows the standard logarithmic curve;
  the optimum may be impractical (minimum recirculation volume) and a higher
  concentration trades buffer for area;
* p. 12, Fig. 14: contaminant remaining = 100 exp[(R - 1) N]; p. 13: add a
  safety margin of at least two diavolumes; reasons for a removal below the
  ideal one (retention changing during the wash, binding, Donnan effect at low
  ionic strength, dead legs);
* p. 13-14: the characterisation experiment (flux against pressure at about
  three crossflows and three concentrations spanning the process range, at
  least five pressures each, total recycle) and its data sheet.

Not re-read here (the coordinator quoted it): p. 6, product loss
`100 (1 - exp[(R - 1)(ln VCF + N)])`.  A builder reads p. 6 before using it.

**How it is cited.**  In the Theory Guide and in the chapter's reference list:
by title, document type, document number and year, with the publisher as the
bibliographic record requires, exactly as the module data sheet is cited
today.  The rule against naming products concerns other simulators and
product names in prose; the brief's device names are not repeated anywhere.

### 1.3 Supplied by the owner on 2026-12-20, and how it may be used

Two assessed student reports and the course's accepted ranges for the design
project.  **No name, number or table of those reports enters the repository**
(private assessments).  What the design takes from them is the task and three
teaching points: the student fits a water permeability and a flux curve, finds
the diafiltration concentration, the diavolumes, an area for a batch time and
a cost; an optimum can fall outside the range of concentrations that were
measured; the optimum depends on the pressure when part of the curve is
pressure controlled; and an observed salt rejection can be negative.

The course's accepted ranges are NOT recorded here (owner's answer to Q1,
end of this document: each year the students receive new conditions).

### 1.4 To be read on the laptop (`~/Choupo-Literature`, not reachable here)

Bibliographic details below are from memory and are NOT verified; `INDEX.md`
is read first.

| to read | for |
|---|---|
| Ng, Lundblad & Mitra, Separation Science 11 (1976) 499-502 (C702 quotes volume 2: check) | the statement that constant-volume diafiltration on the gel law is fastest at `c_g / e` |
| Paulen, Fikar, Foley, Kovács & Czermak, J. Membr. Sci. 411-412 (2012) 160-172 (title on the optimal feeding of diafiltration buffer in batch membrane processes) | time-optimal control as concentrate / constant-volume wash on a singular arc / concentrate; when a dilution arc comes first |
| Paulen, Fikar, Kovács & Czermak, Chem. Eng. Process. 50 (2011) 815-821 | the same control problem with time-varying water addition |
| Foley, J. Membr. Sci. 163 (1999) 349-355 | minimum time with incomplete rejection of the macrosolute |
| the laboratory protocol (`CourseMaterial/LabUltrafiltration/`), the part on the optimum concentration before diafiltration | the protocol's parabola against the engine's optimum (C702 left it open) |
| the 2008 mass-transfer paper of the module (already read for C702) | nothing new; `k_film` stays declared |

Until they are read, section 2.5 is "computed here", not "published".

## 2. The engine, measured

### 2.1 `batchDiafilter` (`src/unitOperations/batch/BatchDiafilter.H`, `.cpp`)

* A well-mixed retentate vessel, an ODE on moles, permeated volume and one
  integral per solute (`.H:163-169`, `.H:256-266`).  The local flux comes from
  the same transport laws as the steady module (`.H:44-56`).
* **Flux laws**: any registered transport law.  For this laboratory,
  `gelPolarisation` (`src/unitOperations/membrane/transport/GelPolarisation.H:33-58`):
  `J = A_w dP` until the wall reaches `c_g`, then
  `J_lim = k ln(c_g (1 - S) / (c_b - S c_g))`, Michaels' `k ln(c_g / c_b)` at
  `S = 0`; the osmotic pressure of the macrosolute is neglected (`:37-41`).
  The osmotic laws (van 't Hoff, Pitzer) serve the other transport laws.
  Fouling by two of Hermia's laws, resistance in series (`.H:104-128`).
* **Rejection**: a declared intrinsic sieving per solute for the gel law
  (`GelPolarisation.H:43-46`); the unit publishes the OBSERVED rejection at
  every instant and its time average (`.cpp:590`, `.cpp:615-616`, `.cpp:655`).
* **Modes**: two, fixed for the run: `concentration` (`Q_d = 0`) and
  `constantVolume` (`Q_d = Q_p`) (`.H:61-66`, `bool constantVolume_` at
  `.H:239`).  `setOperationParameter` is not overridden (`.H:157-208` lists
  the overrides), so the base class refuses every key
  (`BatchUnitOperation.H:378-381`).
* **Prints**: trajectory columns `V_m3`, `J_w_LMH`, `Q_p_m3s`, `diavolumes`,
  `V_perm_m3`, `TMP_bar`, `c_b_<s>`, `c_p_<s>`, `R_obs_<s>` (`.cpp:574-590`);
  KPIs `V_final_m3`, `concentrationFactor`, `diavolumes`, `V_permeated_m3`,
  `J_w_final_LMH`, `R_initial/final/avg_<s>`, `recovery_<s>`, pooled permeate
  concentration, `washoutActual/Ideal_<s>` (`.cpp:600-668`), and `t_end`.
* **Energy**: the pump work is not ledgered and the run says so
  (`.H:95-102`); the campaign's energy verdict is NOT_JUDGED (RUN).
* **C708** (density): `rho_` is evaluated once at the initial composition
  (`.cpp:262-277`) and closes every volume (`volumeOf`, `.cpp:343-348`).
  Reproduced (RUN, section 3.1): a restart from the 110.4 g/L state reads
  112.38 g/L and 44.49 L where the first run ended at 45.30 L.
* **C709** (one run): confirmed by reading.  The recipe has two actions,
  `transfer` and `setParameter` (`src/applications/choupoBatch/main.cpp:703-711`);
  the second calls `setOperationParameter` with a SCALAR value (`:1451-1460`),
  which this unit refuses; a mode is a word, not a scalar.  A `when` condition
  reads only `T`, `total`, `n_<comp>`, `x_<comp>` (`:1495-1514`), not a
  concentration, a volume or a diavolume count; and no action ends a run.  The
  `transfer` route into a second unit filters from t = 0 (README of
  `diafilter04`, measured on 12-14).  So concentrate / wash / concentrate in
  one run is not possible today.

### 2.2 The fitting machinery

`fitParameters` with `residual { kind membrane; }`
(`src/propertyOps/FitParametersMembrane.cpp:28-80`): Levenberg-Marquardt on a
membrane record's fields or on a law's `transportParameters`, datasets under
`constant/experimental/` with a frozen fit/validation partition, fingerprints,
95 % half-widths, correlations, a refusal when a parameter ends on its bound,
and a written record the process mode reads
(`tutorials/steady/membranes/membrane24_fit_then_simulate/system/propsDict`).
A dataset that declares `source synthetic` is announced as GENERATED and its
verdict as "a statement about the machinery, never about physics" (RUN).

* **The gel law is refused by name** (`FitParametersMembrane.cpp:284-292`;
  RUN, section 3.3).  Accepted laws: DSPM-DE, SDEM, solutionDiffusion,
  constantRejection.
* The film coefficient is a fixed entry of `residual {}` (`:627-650`), not a
  parameter path; the known paths are record fields and
  `transportParameters.<path>` (`:346-364`).
* By reading, not run to the end: the water permeability can be fitted today
  (path `A_w`, a record field) and a constant observed salt rejection too
  (`transportParameters.rejection.<solute>`, `:64-65`).  A scratch run with
  path `A_w` passed the parameter and evidence stages and stopped on a unit of
  my scratch dataset.
* No generic curve fit exists in `src/propertyOps/` (no expression residual,
  no linear regression operation), so `J = a - k ln C` cannot be fitted by
  another door.

### 2.3 The optimisers

`OptimizationDriver` (`src/outerDriver/OptimizationDriver.H:28-90`): variables
are paths into `flowsheetDict`, the objective a KPI, a stream value, a cost or
a weighted sum, with constraints (`ConstraintSpec`), methods Nelder-Mead, SQP,
MADS, interior point; `ParetoSweepDriver`, `GridSweepDriver`, `DesignSpec`
beside it.  **Only `choupoSolve` reads `system/outerDict`**
(`src/applications/choupoSolve/main.cpp:888`, `:1543-1597`; no occurrence in
`src/applications/choupoBatch/main.cpp`, one `main` from `:219` to `:3518`).
No driver optimises a batch run today.  One campaign of the plant case costs
0.21 s wall (RUN), so an optimiser over runs is cheap.

### 2.4 What the page does today

`ufPlantModel.ts:17-34` integrates the gel law in TS as a declared hand check
and `ufPlantEngine.ts` reads the recorded pair `diafilter04` + `04b`.  The
bench page computes `C*` as a function of the inputs in TS (BACKLOG C702,
12-13).  After slice S4 that number comes from the engine.

### 2.5 The classical result, computed here (TO BE CONFIRMED on the sources of 1.4)

Assume the gel plateau `J = k ln(c_g / c)`, PEG fully retained, a constant
salt rejection `R`.  With `m` the PEG mass, the wash at `c_D` holds
`V_D = m / c_D` and takes `t_D = N V_D / (A J(c_D)) = N m / (A k c_D ln(c_g / c_D))`.

* **Three arcs** (concentrate to `c_D`, wash, concentrate to `c_f`): the two
  concentration arcs together cost the same time whatever `c_D` is, and the
  final salt concentration is `c_s0 (c_f / c_0)^R exp[-(1 - R) N]`,
  independent of `c_D`.  So only `t_D` depends on `c_D`, and it is minimal
  where `c J` is maximal: `c_D = c_g / e` for the logarithmic law, provided
  `c_0 <= c_g / e <= c_f`; otherwise the nearest end.  This is the brief's
  `C * J_f` rule (p. 12) and the singular arc of the optimal-control papers.
* **Two arcs** (the wash is the last step, as in `diafilter04`/`04b`): the
  optimum is lower, `c_g exp[-N / (N - 1)]`, the result Vítor asked to be
  checked on 12-13 (BACKLOG C702).
* **Wash water** is `N m / c_D`: it only falls as `c_D` rises.  Time and water
  pull apart above `c_g / e`: a Pareto front, not one optimum.

## 3. What was run here

Scratch folder `/tmp/claude-0/s/399902235431/scratchpad/c1009/` (not kept).

### 3.1 The switch concentration by chaining three runs per point

A script chained, for each `c_D`, a concentration run of `diafilter04`'s
vessel (5.072 m2, 5 bar, the 1000 L feed), a constant-volume run restarted
from the state at `c_D` until the tank salt reached 20 mg/L, and a
concentration run to 200 g/L.  Each restart crosses the C708 step.

| `c_D` asked, g/L | `c_D` after restart | t1, s | t2, s | diavolumes | wash, L | t3, s | total, h |
|---|---|---|---|---|---|---|---|
| 40 | 40.25 | 15 468 | 14 120 | 3.924 | 487.5 | 4 717 | 9.529 |
| 60 | 60.58 | 16 801 | 11 799 | 3.931 | 324.5 | 3 377 | 8.883 |
| 80 | 81.06 | 17 627 | 10 799 | 3.938 | 242.9 | 2 544 | 8.603 |
| 95 | 96.49 | 18 091 | 10 479 | 3.943 | 204.3 | 2 074 | 8.512 |
| 105 | 106.83 | 18 356 | 10 407 | 3.946 | 184.7 | 1 805 | 8.4911 |
| 110.4 | 112.38 | 18 487 | 10 408 | 3.948 | 175.7 | 1 671 | 8.4906 |
| 115 | 117.22 | 18 596 | 10 430 | 3.950 | 168.5 | 1 560 | 8.496 |
| 125 | 127.60 | 18 816 | 10 542 | 3.953 | 154.9 | 1 335 | 8.526 |
| 140 | 143.31 | 19 121 | 10 876 | 3.958 | 138.1 | 1 022 | 8.616 |
| 170 | 174.89 | 19 673 | 12 234 | 3.969 | 113.5 | 447 | 8.987 |
| 200 | 206.85 | 20 203 | 15 053 | 3.980 | 96.2 | 0 | 9.793 |

Read: the wash time `t2` is least between 106.8 and 112.4 g/L (restart
values), around `c_g / e` = 110.36; the total is flat there (105 to 115 g/L
within 0.07 %).  The wash water falls fivefold from 40 to 200 g/L.  Every
diavolume count lies inside the course's 3.7-4.3.  The table is NOT shippable:
it is three cases glued by a script, each glue changing the concentration by
1.8 %, and the stop is read from a 1 s trajectory instead of ended by the
engine.  That is exactly what E1 and E2 remove.

What a wrong model costs, read off the same table: a recipe placed at 95 g/L
loses 0.25 % of time and one at 140 g/L 1.5 %.  The optimum is forgiving; the
PREDICTION is not: time scales as `1 / k`, and the two groups' `k` differ from
the reference by +43 % and +16 % (17.5 and 14.1 against 12.2, BACKLOG C702).
A plant sized for 8 h on the first value takes about 11.5 h on the reference
(computed here, 8 x 17.5 / 12.2, concentration time only roughly so because
`c_g` differs too).  This is the chapter's last lesson, to be made with engine
runs in S5.

### 3.2 The base run

`diafilter04` scratch copy: exit 0, 0.21 s, `V_final` 0.0453022 m3,
concentration factor 22.068, `J_w_final` 12.1993 L/(m2 h), campaign mass
closure 3.6e-15, worst element 3.7e-15; energy NOT_JUDGED (pump work).

### 3.3 The fit

`fitParameters`, `kind membrane`, `model gelPolarisation`, free
`transportParameters.gel.c_gel`: fatal, "`model gelPolarisation;` is not a law
this fit evaluates.  Accepted: DSPM-DE, SDEM, solutionDiffusion,
constantRejection."

## 4. The student path

One chapter section, "From the bench to the recipe", inside the UF laboratory
(tool `uf-virtual-lab`, Membranes family; placed after the plant room).  Four
parts; each step asks a typed prediction before it shows the engine's number
(the tolerance of each check is a declared entry of the lesson, with its
reason).

### 4.1 Measure

The student chooses concentrations and pressures on the glass bench (as today)
and reads flux and permeate conductivity.  The readings are the recorded
engine runs of the bench case plus the declared noise of the synthetic set
(4.4).  Prediction typed: at which pressure the 20 g/L curve leaves the
straight line of water.  Teaching point from the course: choose points that
bracket the concentration you expect to operate at.

### 4.2 Fit

1. Water permeability from the pure-water points (path `A_w`); typed: the
   slope by two points, checked against the fit within its 95 % half-width.
2. `k` and `c_gel` from the plateau points (E4); typed: `c_gel` by
   extrapolating the semi-log line to zero flux.  The page shows the engine's
   half-widths and the correlation between the two (a line through three
   concentrations fixes `k` far better than `c_gel`).
3. Observed salt rejection (sieving of NaCl, E4); typed: sign and size.  The
   measured sets give negative values; the page names the reasons the brief
   gives (p. 13) and the calibration reason recorded in the data file, and
   does not correct the data.
4. The same fit on the two measured sets: two groups, two answers.

### 4.3 Optimise

1. One concentration run on the fitted model; the column `C * J` against `C`
   (E5) and its maximum; typed: the concentration of the maximum.
2. The engine's optimiser on the three-arc recipe, objective `t_end`, variable
   the switch concentration (E1, E2, E3); beside it `c_gel / e` printed by the
   unit from the fitted `c_gel` (E5).  The three numbers in one row, one
   quantity, with the reason they agree here (logarithmic law, plateau at the
   operating pressure).  A second recorded run at a low pressure, where part of
   the curve is pressure controlled, shows the maximum of `C * J` leaving
   `c_gel / e`: the brief's caution, made with numbers.
3. Range check: the optimum against the lowest and highest concentration of
   the evidence the fit used (both printed by the fit).  When it is outside,
   the page says the recipe rests on an extrapolation.
4. Diavolumes for the salt target (the run's own count at the end event);
   typed: `N` by the exponential law with the fitted rejection.
5. Area for the batch time: a constraint `t_end <= 8 h`, objective the area
   (same driver); typed: the area by the sectioned formula of the brief
   (p. 10) with the three average fluxes.
6. Time against water: the Pareto front over the switch concentration, with
   the minimum-water end bounded by a declared minimum working volume.
7. The course's ranges as the check of each answer (if Q1 is yes).

### 4.4 Validate, and price a wrong model

The recipe optimised on a fitted model is run on the reference rig model (the
declared parameters the synthetic data came from).  Three recipes: from the
synthetic fit, from group A's fit, from group B's fit.  Shown per recipe: the
time the fitted model predicted, the time the reference takes, the salt
reached, and the regret against the reference's own optimum.  Typed: which is
larger, the loss from a misplaced switch or the error of the predicted time.
The measured sets have no known truth: the page says that their "cost" is
priced on the reference model as a what-if, not on the real rig.

### 4.5 One quantity, one value (what the user sees twice)

| quantity | home | shown in |
|---|---|---|
| fitted `A_w`, `k`, `c_gel`, sieving | the record the fit writes | fit card, every later case (read from the record, fingerprinted), plots |
| `C*` | the optimisation run's KPI | optimum card, `C * J` plot marker, Pareto plot, plant room |
| `c_gel / e` | the unit's KPI (E5) | the comparison row only |
| diavolumes, wash volume, times | the one-run case (E1) | plant room table, trajectory plot, KPI check |
| course ranges | the case's declared file | the checks only |

The TS quadrature keeps the label "hand check" and a test holds it to the
engine at the engine's inputs, as today.

### 4.6 Cases and recorded runs

| case | binary | content | depends on |
|---|---|---|---|
| `steady/membranes/membrane30_uf_bench_fit` | choupoProps (+ process mode) | datasets (synthetic; copies of the two measured sets), fits of `A_w`, `k`, `c_gel`, NaCl sieving; three written records | E4 for the gel fit |
| `batch/membrane/diafilter05_cdc_one_run` | choupoBatch | concentrate / wash / concentrate in one run, ended by the engine at the target; witness of E1, E2 | E1, E2 |
| `batch/membrane/diafilter06_optimal_switch` | choupoBatch + outerDict | minimum time over the switch concentration; then area under the 8 h constraint | E3 |
| `batch/membrane/diafilter07_time_water_front` | same | Pareto front time against wash water | E3 |
| `batch/membrane/diafilter08_fitted_recipes_on_reference` | choupoBatch | the three recipes of 4.4 on the reference model | S2, S4 |
| `batch/membrane/diafilter09_free_alpha` | choupoBatch + outerDict | K arcs with a free `alpha` each (S6) | E1-E3 |

Synthetic data: `bin/curate/c1009_synthetic_bench.py` runs the bench case at
declared (concentration, pressure) points and multiplies each reading by a
seeded Gaussian of declared relative sigma (flux and conductivity; values and
their reason, the reading uncertainty of the timed cylinder and of the meter,
are entries of the script's header and of each dataset's header), writes
`constant/experimental/synthetic_*.dat` with `provenance { source synthetic; }`
naming the generating case, commit and seed, and has a `--check` mode.  The
page calls them "virtual bench readings (generated)", never measurements.
Course ranges: `constant/courseAcceptance` in `membrane30` (a plain dictionary
of ranges with a provenance block; the builder uses the `choupo-record` skill
before fixing its grammar), exported to the page by the recorder.

Recorded runs for the page: one generated JSON per case by
`bin/curate/c1009_uf_optimal_runs.py` (native runs, `--check` in the build
stage), following `record_uf_plant_run.py`.  Nothing of the optimisation runs
live in the browser in the first version (E3 forks processes).

## 5. Engine requests (Main lane)

| id | request | where | witness | goldens that move |
|---|---|---|---|---|
| **E1** (answers C709) | `batchDiafilter` accepts `setParameter` of key `diafiltrateRatio` (`alpha`, `Q_d = alpha Q_p`; `mode concentration` and `constantVolume` stay as the initial 0 and 1).  The diavolume count becomes the integral of `Q_d` over the volume at the start of the wash (today `V_perm / V_0`, `.H:253-254`); `washoutIdeal` is published only for a run washed from t = 0, otherwise left out by name | `BatchDiafilter.H:239`, `:253-254`; `.cpp` evaluate | `diafilter05`: the one run equals the chain of 3.1 without its steps; `alpha` 0 and 1 from t = 0 reproduce `diafilter01-04b` | none expected (single-mode runs keep their definitions); `diafilter05` new |
| **E2** | a recipe `when` reads any quantity the unit publishes in its trajectory (`c_b_<s>`, `V_m3`, `diavolumes`), and an action `end` stops the campaign at the event, so `t_end` is the time to the target | `choupoBatch/main.cpp:703-711`, `:1495-1514` | `diafilter05` ends at the PEG target with the salt target met; `t_end` equals the 1 s trajectory reading within the write interval | none (new grammar; absent keys mean what they meant) |
| **E3** | `choupoBatch` honours `system/outerDict` for `optimization`, `gridSweep`, `paretoSweep`, `designSpec`: variables as paths into `flowsheetDict` (recipe values, `operation.area`), objective and constraints on campaign KPIs.  Smallest form to be judged by the reviewer: the evaluation closure runs a campaign as a child process on a cloned case and reads its result block, so the 3300-line `main` is not refactored; forked evaluations already exist (`EvaluationPool`) | `choupoSolve/main.cpp:1543-1597` (the pattern); `OptimizationDriver.H:28-90` | `diafilter06`: the optimum switch equals the unit's `c_gel / e` within the optimiser's `tolX`, and the total time equals the minimum of a recorded grid | none; new cases |
| **E4** | `fitParameters` (`kind membrane`) evaluates `model gelPolarisation`: free paths `transportParameters.gel.c_gel`, `transportParameters.gel.sieving.<solute>` and the film coefficient (today fixed, `:627-650`); rows impose pressure at a declared feed and observe flux and observed rejection; the fitted values get ONE home the batch and steady cases read with a fingerprint, as `membrane24`'s record is read; the result prints the concentration range of the evidence | `FitParametersMembrane.cpp:284-292`, `:346-364` | `membrane30`: on noise-free synthetic points the fit returns the generating `k` and `c_gel` to the solver tolerance; with the declared noise, inside its own 95 % half-widths | none; new case |
| **E5** (small, with E1) | with the gel law the unit publishes the trajectory column `cJ_<gelSolute>` (bulk concentration times flux) and the KPI `c_gelOverE_<gelSolute>` | `BatchDiafilter.cpp:574-590`, `:600-668` | `diafilter05` | new rows on gel cases only (`diafilter04`, `04b` trajectories gain a column: re-record, reason "new column") |
| **C708** | the retentate density follows the composition, or the step is announced by name | `BatchDiafilter.cpp:262-277`, `:343-348` | `diafilter04` then `04b`: one volume for one state (today 45.30 against 44.49 L) | `diafilter01-04b` and their page JSON |

Order: E1+E5, E2, E4, E3, C708.  With E1 and E2 a single run has no restart,
so C708 stops showing in this chapter; it stays a defect of the unit (the
concentration at 200 g/L is still built on the feed's density) and its landing
re-records the chapter's cases once.

Not requested: a trajectory (dynamic) optimiser, a pump model, a predicted
`k_film`, a viscosity-dependent flux law.

## 6. Slices (EduTools lane; Sonnet builder, about 60 tool calls each)

Every slice carries the four acceptance items of CLAUDE.md section 3: Theory
Guide section with a `\label`; the block's Theory link opening it
(`gui/src/case/modelDocs.ts`); Tutorials Guide, `docs/tutorials-catalogue.md`,
the `docs/ai` file and capability index; PDFs rebuilt.  And: balances reported
(mass and element closure of every batch case; energy NOT_JUDGED named), the
list of numbers the user sees twice checked, no screen claimed as seen.

| slice | content | needs | evidence that closes it |
|---|---|---|---|
| S0 | independent review of this design against the code (E3's closure, E1's diavolume definition, E4's home of the fitted values) | - | a review file under `docs/reviews/` with each claim confirmed or corrected |
| S1 | `membrane30`: synthetic generator and datasets, copies of the measured sets, fits of `A_w` and of a constant NaCl rejection (both exist today); steps 4.1 and 4.2 (1, 3); Theory Guide `sec:uf-fit-from-bench` | nothing | fit of noise-free synthetic water points returns the case's `A_w`; `--check` of the generator |
| S2 | gel fit of `k`, `c_gel`, sieving on the three sets; steps 4.2 (2, 4); half-widths and correlation on the page | E4 | the E4 witness; the page's fitted numbers equal the record's |
| S3 | `diafilter05` in the plant room, replacing the glued pair on the page (the pair stays shipped); `C * J` step 4.3 (1) | E1, E2, E5 | closures; one-run time against the sectioned hand check |
| S4 | `diafilter06`, `07`: optimum, the three-route row, range check, diavolumes, area under 8 h, Pareto front, course ranges (if Q1); steps 4.3 (2-7); Theory Guide `sec:uf-optimal-diafiltration` with section 2.5 and its sources once read | E3, S2, S3, the reading of 1.4 | optimum equals `c_gel / e` within `tolX` at 5 bar; differs, with its number, at the low pressure |
| S5 | `diafilter08`: the three fitted recipes on the reference; step 4.4; quiz and two problems with worked solutions | S4 | regret and prediction error as engine numbers; the hand estimate of 3.1 replaced |
| S6 | `diafilter09`: K arcs with free `alpha`; the optimiser returns 0 / 1 / 0 or the page shows what it returned; cost per kg through the batch costing chain (its own short design first) | S4 | the K-arc optimum's time not above the three-arc one |

## 7. Risks

* **E3 is the large unknown.**  The child-process closure is a proposal made
  from reading two headers, not from the driver's internals; if the driver
  needs an in-process result object the request grows.  S0 decides.  Fallback
  that still serves S4: `gridSweep` only (a recorded curve whose minimum the
  engine reports), the optimiser later.
* **A flat optimum.**  0.07 % between 105 and 115 g/L (3.1): a derivative-free
  method stops anywhere in that band at a loose tolerance.  The acceptance
  compares TIMES tightly and concentrations within the band the run's own
  tolerance implies (CLAUDE.md, precision).
* **`c_gel` is poorly identified** from three concentrations far below it; the
  fit may refuse the record (bound reached) on a measured set.  That refusal
  is a result the page shows, not a failure to hide.
* **The measured tables are inconsistent** (sample volume, calibration); a fit
  on them is a fit on what was printed.  The page says so in the group's own
  terms and never repairs a number.
* **The synthetic set can be mistaken for data.**  Its provenance, the page
  label and the fit's own GENERATED line are the three guards; a gate reads
  that no dataset of the case marked `synthetic` is cited as measured.
* **The gel law itself**: no osmotic pressure, no viscosity effect on `k`, `k`
  declared.  The optimum the chapter finds is the optimum of that law; the
  low-pressure run and the brief's caution are the honest limit.
* **Browser**: no optimisation live; recorded runs only, said on the page.
* **Privacy**: the two assessed reports stay out of the tree; the ranges wait
  for Q1.
* **Sources unread** (1.4): section 2.5 ships as "computed here" with the
  engine run as its proof, and the names of the papers are added only after
  they are read.

## 8. Questions only the owner can answer

* **Q1.** May the course's accepted ranges be published on the public page as
  the check of the student's answers, or do they stay out (the page then
  checks against the engine's numbers only)?
* **Q2.** May the two new reports' bench tables be added as anonymous measured
  sets, as the first two were (C702), or are they assessment material only?

## 9. Rejected alternatives

* **Fit the flux law in a script or in TS** (a straight line in `ln C`):
  physics outside the engine, and a second home for `k` and `c_gel`.
* **A `mode` word switched by the recipe**: the recipe's value is a scalar,
  and a ratio is the control variable anyway; a word would need new grammar
  and give less.
* **Keep chaining cases by file**: section 3.1 shows the 1.8 % step at every
  joint and a stop read from a trajectory.
* **A dynamic-optimisation (trajectory) solver**: for this law the optimum is
  three arcs, which a parameter optimum over switch points finds; a solver
  nobody else needs is breadth the project does not aim at.
* **Plant the synthetic readings as if measured**, or tune the reference model
  until the groups' data fit: forbidden (never plant data).
* **Put the course ranges in the lesson module**: a second home, typed in TS.
* **Refactor `choupoBatch`'s `main` into a callable campaign for E3**: right in
  the long run, not the smallest request; left to the engine session's
  judgement after S0.

## Owner's answer to Q1 (2026-12-20)

Vítor: every year the students receive NEW conditions, so that they have to
think.  Architect's decision: the chapter does not ship one year's accepted
ranges as the answer.  The conditions (feed volume and concentrations, salt
and PEG targets, pressure window, batch time, prices) are the case's DECLARED
inputs; the page lets the conditions be changed and the engine computes the
answer for whatever conditions are set; the student's answer is checked
against the engine's own result for those conditions (with its uncertainty
band from the fit), not against a typed range.  The course's current ranges
stay out of the repository.  Q2 is moot until bench tables of new reports are
supplied.

## Architect's decisions on docs/reviews/2026-12-20-c1009-design-review.md (2026-12-20)

Every finding is accepted.
* **R1.**  E1 defines diavolumes as N = integral of Q_d / V(t) dt (one new
  state); `washoutIdeal` = VCF^R exp[-(1-R)N] is published on every run;
  `diafilter01-04b` goldens do not move.
  *Amended 2026-12-26 (C709, built):* that expression is the ratio of
  CONCENTRATIONS and `washoutActual_<s>` is a ratio of AMOUNTS; `washoutIdeal`
  is `exp[-(1-R)(N + ln VCF)]`, published for a run that made up solvent
  (`docs/architecture/settled-contracts.md`, "ONE MEMBRANE BATCH, SEVERAL ARCS").
* **R2.**  NaCl sieving is DECLARED, not fitted (the gel law cannot produce
  the negative observed rejections of the measured sets); the measured
  negative rejection is a teaching exhibit with its causes from the brief
  framed correctly (R9).
* **R3.**  The gel fit (k, c_gel) is shown on two SYNTHETIC experimental
  designs generated by the engine from the declared reference model (points
  up to 40 g/L against points bracketing c_gel/e), so the page prices what a
  data range costs; the measured sets are shown with what the engine says of
  them (no plateau, wide intervals, c_gel/e above the highest point measured).
* **R4.**  E3 (an optimiser over a batch campaign) leaves C1009's critical
  path and becomes its own engine item, wanted only by S6.  The chapter's
  optimum is a recorded grid of engine runs (one run per row, generator), the
  switch concentration a live knob in the plant room (`ufPlantLive.ts`), the
  page reads the least row; a future witness holds the TIME, not c_D.
* **R5/R6.**  The course ranges are removed from this design and from the
  review (owner, Q1); a check against them does not exist; the student's
  answer is checked against the engine's result for the conditions set.
* **R7.**  E4 restated as the review says (record carries gel and film, the
  batch unit reads it with a fingerprint, the bench-to-plant transfer of
  k_film is a NAMED assumption).
* **R8.**  New request E6: KPI `cJ_max` and its concentration; the two TS
  sites that compute c_g/e today (`ufBenchModel.ts:132`, `ufPlantLive.ts:240`)
  are moved to the engine's KPI in S3; the page says c_gel/e is the optimum
  only for a fully retained solute on three arcs.
* **R10.**  E2's witness sets the salt target on the PRODUCT, not on the tank.
* **R11.**  S6 is a search in a declared family of piecewise-constant
  recipes: an upper bound, no optimality certified; it is built only on a
  case where the family matters (feed above c_gel/e with alpha > 1, or PEG
  sieving above zero), framed so on the page.
* **S3.**  S4 is split; cost per kg is its own slice; citation of the brief
  by its title in user-facing surfaces (owner's instruction, wider than the
  tree's rule).
