# Optimise an existing process, fit a model to measured data: the engineer's path

Read after `start-here.md` when the user's use is OPTIMISE or FIT, and ALWAYS
when the user is an engineer who brings plant or laboratory data.  An engineer
wants a model that agrees with the plant and an optimum that is defensible, not
a lesson: skip the teaching, state every uncertainty with its number, and never
let an optimum rest on a model nobody compared with a measurement.  The student
or engineer DECIDES (what is reasonable, what the bounds are, whether the fit
is good enough); you prepare cases and read what they report.

## 1. Optimise an existing process

What the user must bring (ask for what is missing, ONE question at a time):

1. The case: the folder as saved in the app (their files outrank your memory,
   `brief.md` section 10), or the process described well enough to rebuild it
   (then first a simple case that runs, `start-here.md` step 4).
2. The plant's operating point: measured flows, T, P, duties, product purities,
   with their instruments' uncertainty if known.  Several steady points beat one.
3. The decision knobs and their REALISTIC bounds (a reflux ratio, a feed stage,
   a pressure, a split), and what is fixed by hardware or by the market.
4. The objective in one sentence: a unit KPI (`<unit>.<kpi>`, a duty, a
   recovery), a stream quantity, or money (`cost`, `costTotal`: needs a
   `system/postDict` with sizing and costing, and the PRICES are the user's,
   written in `constant/economics` with their source; you never supply one).
   A sum of several responses is `kind weightedSum; terms ( { kpi <r>; weight
   <w>; } ... );` (every method; a dimensional response needs a weight of the
   inverse dimensions, bracket form; see `outer-drivers.md`).
5. The constraints: purity, capacity, temperature or pressure limits, a
   recovery.  A constraint nobody states is violated by the optimum.  A limit
   on several responses together takes `terms ( { kpi <r>; weight <w>; } ... );`
   in place of `kpi`.

The order, one stop after each (the user reads and decides):

1. **Run the base case; read the balances.**  Mass, element and energy closures
   first (`brief.md` section 8).  An optimum of an unbalanced case is noise.
2. **Compare it with the plant.**  Put the model's numbers beside the measured
   ones in a small table and say which agree and which do not.  If a key number
   is off, find WHICH declaration is wrong before changing anything
   (`validating-against-data.md` sections 3 and 5: the error as a function of
   something).  Fit only what the data identify (section 2 below), never a
   free parameter to make the table match.  Say what remains uncalibrated.
2b. **Count the degrees of freedom before any driver.**  Each fixed spec removes
   a knob: with `distillateRate` fixed and a purity constraint, the reflux is
   PINNED by the purity and the "optimum" is the base point, whatever the driver
   reports.  Free the spec the engineer may really move (the distillate rate, or
   replace it by a purity spec so the rate becomes an answer) and tell the engineer
   which spec you freed and why.
   A duty-based objective (reboiler or condenser duty, steam cost) needs an
   energy-rigorous column, `model fullMESH;`: CMO closes its duty by construction
   (constant molar overflow), and the run prints the gap (energy closure NOT
   VERIFIED, own-envelope reboiler duty differing from the CMO one, 14 % on
   benzene/toluene); an optimum of a CMO duty is an optimum of an assumption.
3. **Sensitivity first** (`drivers` pack, `sweep`): which knob moves the
   objective, over what range, and where the model fails (a failed point is a
   finding).  A knob the objective does not depend on is dropped.
4. **Then the driver** (`drivers` pack): `designSpec` when a target must be met
   exactly (as many knobs as targets); `optimization` for a best value, with
   `method sqp;` as soon as a constraint exists (an INTEGER knob
   such as a feed stage or the stage count: `integer true;` on the variable, with `method sqp;` or `method mads;`, snippets in
   `outer-drivers.md`, which also has the opt-in `evaluationBlock`/`threads` keys for an expensive evaluation; without `integer true;` sqp treats the knob as a real number) (an integer answer is the best of what the method VISITED: `integer true;` on one variable under sqp enumerates every value; on two or more sqp SEARCHES the combinations, all of them or by neighbourhood (`integerSearch`, `outer-drivers.md`), and the run prints which it proved; mads and `columnRelaxation` visit a neighbourhood, so a best row on the edge of the visited values asks for a wider box; write a stage count as a whole number, a fraction is read by its whole part; Theory Guide `sec:minlp-what-is-certified` and `sec:integer-search`, EduTool `minlp`; the certificate and the multipliers read as a price, EduTool `optimizers` steps 21-26, Theory Guide `sec:kkt-certificate`) (it prints the shadow price of
   each active constraint: report them, they are the answer to "what does the
   limit cost?"); `paretoSweep` when two objectives pull apart.  Without a
   constraint a minimum usually sits on a bound: that is a missing constraint.
5. **Report**: the optimum as numbers, the base case run through the SAME model
   beside it (a saving is a difference of two runs of one model, never of an
   optimum and the plant), the active constraints and their shadow prices, how
   far the optimum is from the region the plant data cover, and what was NOT
   validated.  Ask the user whether the change is operable.

A NON-CONVEX problem (a pooling blend: the quality of a pool times the flow
it sends on is a bilinear term) has several KKT points; `method sqp;` certifies
whichever one a start reaches and nothing about the others.  Write a quality
limit as a balance (`terms ( { kpi X.m_c; weight 1 h/kg; } { kpi X.F; weight
-limit*MW h/kmol; } ); atMost 0;`), so that a product may be empty, and a split as
one unknown (`complement`): `optim22_pooling_limits_in_flows`.  Beware of the answer
"make nothing": it is stationary where every product gets the same blend.  With a
limit on a mole fraction instead, keep a named carrier stream on the blender.  Run from more than one
start (`optim18_pooling_two_optima`, `optim19_pooling_two_optima_start2`:
266.69 and 40.04 money per hour, both CONVERGED), report each start's status,
and take "the best of N" over CONVERGED runs only: a stopped run prints a
`best objective` for an infeasible iterate.  The objective and multipliers are
printed lines, not result-JSON rows (C1012 request E3).  A bound over the whole range is not an
engine number: the chapter `global-optimisation` shows a McCormick relaxation and branch and
bound as the page's arithmetic on the declared numbers (contract RELAXATION ARITHMETIC), the
engine's runs being the lower bounds.

`method sqp;` updates its Lagrangian Hessian by damped BFGS; `options {
hessianUpdate dfp; }` swaps in the DFP update (C649, for teaching: same
Powell damping, announced; `optim16_sqp_dfp_vs_bfgs`, Theory Guide
`sec:sqp-dfp-bfgs`).  Keep BFGS for real work: it corrects a bad curvature
estimate faster under the inexact line search.

## 2. Fit a model to measured data

Choupo's fitting is `fitParameters` (and `kinetics1D`) under `choupoProps`: the
engine regresses, you only prepare the case; the user judges the result.  What
exists, and what does not (a boiling point measured INSIDE the model's own
miscibility gap is scored as the boiling point of two liquids, which does not
depend on the overall composition; the run counts those points and its table
gains a `liquids` column: Theory Guide sec:fit-two-liquid-boiling):

| Measured data | Operation | Witness (under `tutorials/props/`) |
|---|---|---|
| binary VLE (T-x-y or P-x-y), LLE tie lines, heats of mixing, ternary tie lines | `fitParameters`, `kind T_bubble`, `P_bubble`, `T_bubble+LLE`, `+HE`, `+ternaryLLE`, `composite` | `curation/curate04_nrtl_methanol_water`; pack `properties` |
| pure-component vapour pressure, heat capacity | `vaporPressureFit`, `heatCapacityFit` | `fit/psat01_antoine_recovery`, `fit/cp01_polynomial_recovery` |
| adsorption equilibrium points | `fitParameters`, `kind isotherm` | `adsorption/isotherm02_fit_jaschik` |
| membrane rejection or flux against pressure | `fitParameters`, `kind membrane` | `membrane/labban2017_dspmde_validation`, `membrane/dspmde02_lab_characterisation_template` |
| ultrafiltration flux on the plateau, at several concentrations (film coefficient and gel concentration) | `fitParameters`, `kind membrane`, `model gelPolarisation` | `../steady/membranes/membrane30_uf_bench_fit` |
| batch concentration against time (one or several isotherms), nth order | `kinetics1D`: several isotherms `fit ( k0 Ea )`; one isotherm, write NO `k` and the op regresses it from the points (a declared `k` is the forward model, not a fit) | `kinetics/rate01_arrhenius_recovery`, `compare/compare_kinetics_order` |
| plant flow meters that do not close a balance | `dataReconciliation` | `reconciliation/reconcile01_recycle_loop` |

MISSING, say so and do not improvise: a regression of a general rate law
(Langmuir-Hinshelwood, several reactions, a reactor outlet) against reactor
data; a fit of a flowsheet or a column efficiency to plant data.  The honest
route there is a `sweep` of the one parameter (`reactions.<name>.kinetics.A`,
drivers pack section 2) drawn against the user's points, which the USER reads;
say it is a comparison, not a fit.  A kinetic constant from memory or "typical
literature" is the failure this file exists to stop.

Every fit, whatever the data:

1. The user's measured table with its citation or its instrument and date; a
   second set kept apart (held out) when there is one: without it the verdict
   is in-sample only, and you say so.
2. Starting values zero or a stated placeholder; the acceptance band declared
   BEFORE the run, with its reason (pack `properties` section 3).
3. Run, then SHOW the fit (the app draws data, curve and residuals) and report
   the parameters with their uncertainty and the verdict; if the engine says
   `NOT individually identifiable`, say which parameters the data cannot
   separate and do not report them as numbers.  Ask the user whether the fit is
   good enough for the purpose; that judgement is theirs.
4. Use the fitted values as the user's own record (`[unreviewed]`, the
   dataset cited), never in `data/standards/`; then re-run the process case
   and compare with the plant again (section 1, step 2).  A model fitted
   on laboratory data is validated on the plant's, not on itself.
5. Outside the range of the data the model is an extrapolation: say how far
   the optimum or the design moved from it.

## 3. What an engineer must never receive

A number you recalled; a price, a Ea, a U or a parameter with no source; a
saving that compares a model with the plant; an optimum at a bound presented as
a result; a fit presented as validated without a held-out set; a verdict the
user did not see.  When Choupo cannot do it, the answer is "Choupo does not
provide it", the nearest honest route, and what is lost.
