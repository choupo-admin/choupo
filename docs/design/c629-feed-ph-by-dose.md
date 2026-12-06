# C629 -- a stream's pH specified by dosing an acid or a base

> **KIND: DESIGN (architecture item).  Status: PROPOSED, nothing built.**
> Written from the engine as read on `main` at `ed34054b67`; every engine
> fact carries the `file:line` it was read at, every "measured" a scratch
> run named in section 9.  No `src/` line was changed, no gate was run.

The request (Vítor): *in aqueous electrolytes, how is the pH of a stream
specified through the addition of an acid, a base or an acid salt?  The input
is partial, and before running the solver must first compute the equilibrium
of the inlet stream.  (Is that also done for VLLE?)*

## 0. Decision, in five lines

1. **The pH target lives on a UNIT, not in `0/<stream>`.**  A new unit type
   `reagentDoser` takes the stream to adjust, a declared `titrant {}` and a
   target `pH`; it SOLVES the titrant flow and PRODUCES it as a named stream
   declared in `supplies ( ... )`.  The dose is a result with a mass, an
   element ledger and a price.
2. **One home for the law.**  The unit builds no chemistry.  It asks the
   package (`ThermoPackage::speciateReactiveAsLiquid`,
   `src/thermo/ThermoPackage.H:760`) through one new function beside the
   existing bridge, `ReactiveVLE::doseToPH`, a bracketed scalar root over the
   SAME `SpeciationSolver::solve` every other caller uses.  No second solver.
3. **The adjusted stream is an ordinary stream**: apparent components are its
   state, the `speciation {}` block (origin `solved:<unit>`) is its second
   basis.  Downstream units see what they see today.
4. **The feed "as received at pH X" already has its form** (`aqueousAnalysis
   {}`, a MEASURED pH); it is not touched and not duplicated.
5. **The VLLE analogy is real in principle and not shared in machinery**
   (section 7): T, P, z is a COMPLETE input whose equilibrium only decomposes
   it; a pH target is an INCOMPLETE material balance whose unknown is a flow.

## 1. What the engine has today (read, with the line)

| fact | where |
|---|---|
| The props bench imposes a pH: `pH <number>;` fixes a_H and DROPS H+'s mole balance; the answer is neutral only through a strong acid or base no total declares | `src/propertyOps/Speciate.cpp:383-405` (the comment and the two `diag_` rows) |
| That implicit titrant is published as `chargeResidual`, and it is NORMALISED (`q / qScale`, sum z m over sum \|z\| m): a fraction, not equivalents | `src/thermo/electrolyte/SpeciationSolver.cpp:2302`; `SpeciationSolver.H:371-383` |
| `SpeciationInput` has two closures only: `pH` given, or `solvePH` (H+ joins the unknowns, electroneutrality joins the equations) | `src/thermo/electrolyte/SpeciationSolver.H:292-297` |
| The flowsheet ALREADY speciates: every all-liquid stream of a package with a reactive network, inlets included, gets a `speciation {}` block with a solved pH, origin `reported:postSolve` | `src/unitOperations/flowsheet/Flowsheet.cpp:4811-4874` |
| The bridge apparent components -> master totals, `solvePH = true`, `stoichiometricTotals = true` | `src/thermo/electrolyte/ReactiveVLE.cpp:222-250` (flags at 233-234) |
| A component's bridge: `aqueousMapping ( { species X; nu n; } )`, else a salt's `dissociatesTo` | `src/thermo/Component.cpp:178-195` |
| Units that take a DECLARED pH with no titrant behind it: `ionExchanger` (`pH 7.0; // acid-dosed + controlled feed`), the membrane's `aqueousSplit` | `src/unitOperations/separation/IonExchanger.cpp:184`; `src/unitOperations/membrane/AqueousSplit.cpp:77`; `tutorials/steady/membranes/membrane08_softened_scaling/system/flowsheetDict:75` |
| A stream a unit COMPUTES and that ENTERS the plant is declared `supplies ( <stream> )` | `src/unitOperations/flowsheet/Flowsheet.cpp:2636`; `src/unitOperations/separation/IonExchanger.cpp:95-120` |
| A design spec manipulates `$variables` and targets `stream.field`; the stream fields are `F_mass`, `T`, `vf`, ...; `pH` is not one | `src/outerDriver/DesignSpec.H:30-41`; `src/outerDriver/ResponseExtractor.cpp:107-110` |
| An inlet `aqueousAnalysis {}` carries a MEASURED pH, "not a balancing variable", and closes charge by a declared `reconciliation {}` | `docs/ai/stream-state.md:158-190`; settled contract at `docs/architecture/settled-contracts.md:3261` |

Two corrections to what the brief assumed:

* BACKLOG C624 says "speciation runs only in choupoProps".  It does not: the
  post-solve pass above runs in `choupoSolve` on every reactive package.  What
  is missing is (a) a unit that SOLVES for a pH, (b) `pH` as a readable
  response, (c) units that READ the stream's species instead of a declared pH.
* The props bench does not publish the implicit titrant "in equivalents"; it
  publishes a normalised fraction.  Slice 1 adds the absolute number.

**Measured (section 9, run M1).**  A plain `mixer` on the package of
`flash12_nh3_acetic_ethanol_reactive`, acid feed 2 kmol/h acetic acid in 96
kmol/h water, base stream NH3 in 10 kmol/h water, both at 298.15 K: the run
writes the pH of all three streams in `converged/`.  Feed pH 2.347; adjusted
stream:

| NH3 dose, kmol/h | 0.5 | 1.0 | 1.8 | 2.0 | 2.2 | 4.0 |
|---|---|---|---|---|---|---|
| pH of `adjusted` | 4.147 | 4.622 | 5.602 | 7.004 | 8.351 | 9.350 |

So a titration can be done BY HAND today, one run per point.  C629 is the
inverse problem: the pH is given, the dose is the answer.

## 2. Settled contracts this design stands on (not relitigated)

* *A stream is fixed by two variables*; an unpinned stream MEANS its own
  equilibrium (`settled-contracts.md:104`).
* *Aqueous chemistry: declared by the case, read by the units*; no unit
  constructs chemistry or defaults a model (`:240`).
* *The two bases, on every stream the package can resolve*: apparent
  components ARE the state, `speciation {}` decomposes them, the inlet
  included; with no network there is NO pH (`:253`).
* *A laboratory analysis is an inlet*; `0/<stream>` is the measurement and is
  never rewritten (`:3261`).
* CLAUDE.md rule 4b: an assumption that creates or removes mass becomes a
  NAMED STREAM.

## 3. Placement: three candidates, one decision

**(A) Resolve it in the feed state.**  `0/feed` would carry a partial
material plus `pH 7.5; by KOH;`, and the reader would solve the dose before
the first unit.  REJECTED:
* the titrant is matter crossing the plant boundary (potassium, water, a
  cost); folded into a feed it has no stream, so the element ledger would show
  the feed's own file disagreeing with the feed (rule 4b);
* `0/<stream>` is the complete declared state, never rewritten; a feed whose
  inventory is a result needs a third layer that `aqueousAnalysis` already
  had to invent for a different purpose (reconciliation);
* it would be a second home for "this water has pH X": the measured-pH inlet
  exists, and inventory is not measurement;
* the titrant's temperature and the heat of neutralisation have nowhere to
  live in a state file.

**(B) A design spec around a plain mixer.**  `variables { F_base ... }`, an
outer Newton with target `adjusted.pH`.  It needs only `pH` in
`ResponseExtractor` (three lines).  NOT THE HOME, kept as a cross-check:
* it occupies the one outer-driver slot, so the sweep C624 asks for (pH from 5
  to 8, KOH as the response) cannot be written on top of it;
* it re-solves the whole flowsheet per iterate;
* a generic Newton does not know the curve it is on: in M1 the pH moves 2.75
  units between doses 1.8 and 2.2 kmol/h and 0.48 between 0.5 and 1.0.  A
  bracketed root on a monotone function is the right tool and belongs next to
  the chemistry.

**(C) A dosing unit that solves its own dose.**  DECIDED.
* The dose is a stream (`supplies`), so mass, every element and the energy
  close at the plant boundary with no new ledger rule.
* It is what the plant has: a dosing station with a pH set-point.  The
  student reads "set-point 7.5, dose 12.4 kg/h" where the process has it.
* `pH` is a scalar at `units[i].operation.pH`: a grid sweep varies it and the
  dose is a KPI, with the outer slot free.
* The hidden titrant of `ionExchanger` and `aqueousSplit` (a declared pH
  nobody dosed) gets an honest upstream source in the same flowsheet.

## 4. Grammar

Copied from existing forms: unit spec order `type`, `operation`; `supplies`
from `ionExchanger`; composition spelling from the unit-op `feed {}`
vocabulary (`massComposition` / `molarComposition`,
`docs/ai/stream-state.md` section 1, closing note).

```
{
    name        dose01;
    type        reagentDoser;
    in          wine;
    outputs     ( adjusted  kohDose );
    supplies    ( kohDose );          // computed here, enters the plant

    operation
    {
        pH            7.5;            // target of outputs[0], on the package's pH scale
        titrant
        {
            massComposition { KOH 0.10;  water 0.90; }
            T             298.15 K;
        }
        maximumDose   50 kg/h;        // of titrant solution; mandatory
    }
}
```

Every key answers "what is the other value?":
* `pH` -- the specification.  A number only.  (`pH solve;` is what a plain
  `mixer` already gives; it is refused here by name, pointing to `mixer`.)
* `titrant.massComposition` (or `molarComposition`) -- the strength is a case
  decision (0.1 M and 50 wt % are both real); components must be the
  system's.  No titrant RECORD kind: a record with one composition and one
  temperature is ceremony, and the cost already has a home (the stream's
  price in the economics, like any raw material).
* `titrant.T` -- enters the energy balance.  Its pressure is not a key: the
  dosing pump delivers at the process pressure, said once in the Theory Guide.
* `maximumDose` -- mandatory, same reason `maximumCorrection` is mandatory in
  a reconciliation: an unbounded search answers "it took the whole tank".
* No tolerance key: the root is closed to a fixed 1e-8 in pH, far inside any
  pK's uncertainty (rule 4g); one value, so doctrine, not a field.
* No `direction acid|base` key: derivable (the sign of pH(0) - target and of
  the titrant's own effect); a key that can disagree with the derivation is a
  trap.

`0/kohDose` is not authored (a produced stream, seeded by `choupo-init0` like
any other); `converged/kohDose` carries the solved flow at `titrant.T`.

**What the run prints** (verbosity 1, pinned as KPIs):

```
[reagentDoser dose01]  target pH 7.500 (scale: <package's pHScale>)
    inlet 'wine'        pH 3.214   (solved, electroneutrality)
    titrant             KOH 10.00 wt % in water, 298.15 K; its own pH 14.3
    dose                12.41 kg/h solution = 0.02212 kmol/h KOH = 22.12 eq/h
                        = 0.0832 eq per kg of inlet water
    outlet 'adjusted'   pH 7.500   residual 3e-10   T 298.31 K
    buffer capacity     d(dose)/d(pH) = 1.9 eq/h per pH unit at the answer
    root                bracketed [0, 50] kg/h, 9 evaluations of the speciation
    speciation of 'adjusted': <the species table of the block>
```
(The numbers above are placeholders of FORM, not results.)  KPIs: `dose_kg_h`,
`dose_eq_h`, `dose_eq_per_kgw`, `pH_in`, `pH_out`, `pH_residual`,
`bufferCapacity`, `T_out`, `n_speciations`.

## 5. The solve, and where each piece lives

```
g(x) = pH( mix( inlet, x * titrant ) ) - pH_target ,   x in [0, maximumDose]
```

* `mix` is the mixer's own material and energy balance (one home: the routine
  `Mixer.cpp` uses; the doser calls it, it does not copy it).  It gives
  `nApp(x)` and `T_out(x)`.
* `pH(...)` is `thermo.speciateReactiveAsLiquid(T_out, nApp)`
  (`ThermoPackage.H:760` -> `ReactiveVLE.cpp:222`), unchanged.
* The root is `ReactiveVLE::doseToPH(T-and-material callback, pH_target,
  x_max)` in `src/thermo/electrolyte/`: an Illinois / Brent bracket.  pH is
  EXPECTED monotone in the dose of one acid or one base, so a sign change on
  `[0, x_max]` brackets one root; the expectation is not trusted: the
  evaluated points are checked for monotonicity on every run and a violation
  is refused by name (a declared limit, e.g. a solid forming and redissolving
  through `cfg_.admittedSolids`, `ReactiveVLE.cpp:246`), never answered with
  "a" root.
* The unit holds policy only (which inlet, which titrant, the bound), exactly
  the split `check_no_unit_chemistry` enforces.
* The outlet gets `speciation {}` from the last evaluation, origin
  `solved:dose01`, `solvedAtT T_out` (vocabulary of
  `docs/ai/stream-state.md` section 4); the post-solve pass skips it
  (`Flowsheet.cpp:4825`, `if (s.speciation) continue;`).

**When.**  The doser is a unit in the sequence.  Fed by an authored inlet it
is the first unit to run, so the equilibrium of the inlet (`pH_in`, g(0)) is
the first thing the solve computes.  There is no separate "pre-run" stage and
none is added: section 7 shows the engine has none for phase equilibrium
either, on purpose.

**What downstream sees.**  Apparent components at `T_out`, `P` = the inlet's.
A unit that needs species reads the block or asks the package again; that
junction is C624's (the membrane reading the stream's solved pH instead of a
declared one, `AqueousSplit.cpp:77`).  C629 delivers the stream C624 needs.

## 6. Refusals (each names the remedy)

| situation | detected by | message carries |
|---|---|---|
| no aqueous chemistry declared | `ThermoPackage::speciator()` refusal (`ThermoPackage.cpp:187-192`), re-thrown with the unit's name | the `equilibrium { aqueous { ... } }` block to declare |
| package resolves ions but has no H+ network (complete dissociation) | `!hasReactiveEquilibrium()` | "no network to solve a pH from" (the settled wording) |
| a titrant component is not in `components` or has no bridge | `Component` bridge empty | the component and the `aqueousMapping` / `dissociatesTo` line it lacks |
| the titrant's masters answer to no species record | existing `ReactiveVLE` refusal (`ReactiveVLE.cpp:211-215`) | unchanged |
| wrong sign: the titrant moves pH away from the target | g(0) and g(x_max) same sign, \|g\| growing | inlet pH, target, "this titrant RAISES the pH; an acid is needed" |
| unreachable at any dose: target beyond the titrant's own pH | pH of the pure titrant solution computed once | inlet pH, titrant's own pH, target |
| reachable but not within `maximumDose` | same sign, \|g\| shrinking | pH reached at the bound, "raise maximumDose or strengthen the titrant" |
| inlet already at the target | \|g(0)\| under tolerance | NOT a refusal: dose 0, announced |
| outlet not all liquid | `vf >= 1e-6`, the post-solve pass's own rule (`Flowsheet.cpp:4844`) | "this unit speciates a liquid; flash downstream" |
| `supplies` missing or not `outputs[1]` | as `IonExchanger.cpp:107` | the two lines to write |
| `pH solve;` | parser | "a mixer already reports the solved pH" |

## 7. The VLLE question -- measured

Case: scratch copy of
`tutorials/steady/flash/vlle07_ethanol_benzene_water_azeotrope` (gammaGamma,
phase set VLLE), feed 45 / 10 / 45 kmol/h water / ethanol / benzene.

**Run V1, the shipped feed (298.15 K, 1.013 bar), unchanged.**
```
Initial stream state (all graph streams, seeded from 0/):
    feed   F = 100.0000 kmol/h   T = 298.15 K   P = 1.013 bar   vf = 0.000
...
Final stream table (all registered streams):
    feed   F = 100.0000 kmol/h   T = 298.15 K   P = 1.013 bar   vf = 0.000
```
`converged/feed` holds `componentMolarFlows`, `T`, `P` and nothing else: no
`phases {}` block, although water + benzene at 45 / 45 cannot be one liquid.

**Run V2, the feed moved to the flash's own state (339.6 K, 1.01325 bar).**
```
Initial stream state ...:   feed ... T = 339.60 K ... vf = 0.000
Final stream table ...:     feed ... T = 339.60 K ... vf = 0.334
"feed": { ..., "vf": 0.334022547662, "H_kW": -3280.23549583, ... }
"globalEnergyBoundary": { "H_feeds_kW": -3280.23549583, "Q_heat_kW": 4.19e-06, "H_products_kW": -3280.23549164, ... }
```
The flash's vapour is 33.4023 of 100 kmol/h, the same 0.334; the duty falls
from 454.74 kW (V1) to 4e-6 kW.  So:

* **The feed IS resolved to its three-phase equilibrium**, vapour fraction and
  enthalpy both, by `flashState::equilibriumAt`
  (`src/unitOperations/flash/StreamEquilibrium.H:377`).
* **Not before the run.**  Before the first unit only the stamp
  `authoredInlet` is set (`Flowsheet.cpp:3199`) and the table prints the seed
  `vf = 0.000`.  The resolution happens (i) lazily inside each consuming unit
  (`resolvedInletVaporFraction`, e.g. `Mixer.cpp:192`) and (ii) once on the
  SURFACE after the solve (`Flowsheet.cpp:4630-4642`).  This is the settled
  contract (`settled-contracts.md:104-150`), not an accident.
* **The two liquids of the feed are not reported**: `vf` and `H` only; no
  `phases {}` decomposition is written for an inlet in either run.  Whether
  V1's enthalpy is priced as two liquids was NOT measured.

**The analogy.**  Both are "a stream means its own equilibrium": T, P and the
apparent material are the state, and an equilibrium (phase split there,
speciation here) DECOMPOSES it without changing it.  The aqueous side already
follows it (`Flowsheet.cpp:4822`, report-only, "does not touch z/F/s").

**Why C629 does not share that machinery.**  In both resolutions the input is
complete.  A pH target makes the MATERIAL incomplete: one flow is unknown and
an equation replaces it.  That is a specification on a unit (the same family
as a flash solved for a vapour fraction, which the engine also refuses to
hide in a stream file, `settled-contracts.md:112-115`).  C629 shares the
principle and the two carriers (`supplies`, `speciation {}`); it does not
touch `flashState`.

Two things this measurement leaves on the table, for the architect to queue
(not part of C629): the initial table prints `vf = 0.000` for a feed that is
one third vapour; an inlet that is two liquids carries no `phases {}` block.

## 8. Slices

Every slice: its own worktree; validation by reach; rule 4d's four criteria
are acceptance criteria -- (1) Theory Guide section with a `\label`, (2) the
unit's Theory/F1 link in `gui/src/case/modelDocs.ts` opens it, (3) Tutorials
Guide + `docs/tutorials-catalogue.md` + `docs/ai/packs/electrolytes.md` +
the capability index, (4) PDFs rebuilt.

**S1 -- `pH` is a response.**  Owns `src/outerDriver/ResponseExtractor.cpp`
(one field beside `:107-110`, read from the stream's block; refuse when
`pH_valid` is false).  Evidence: a grid sweep of the base flow over the M1
mixer returns the six numbers of section 1.  Docs: one paragraph in the
drivers text of `docs/ai` and the sweep section of the Theory Guide.  This is
also candidate (B), available as the student's cross-check.

**S2 -- the doser, on titrants the package prices today.**  Owns
`src/unitOperations/mixer/ReagentDoser.{H,cpp}` (new), one `reg(...)` line in
`src/unitOperations/UnitOperation.cpp`, `ReactiveVLE::doseToPH` and its
`ThermoPackage` pass-through, `net charge in eq/kg` added to
`SpeciationResult` beside `chargeResidual`, the schema entry, one tutorial
`tutorials/steady/flowsheets/doser01_acetic_ammonia_pH` (acetic acid dosed
with aqueous ammonia: both components carry a bridge today,
`data/standards/components/NH3.dat:160-161`, `aceticAcid.dat:127-128`), WASM
rebuild.  Smallest evidence, all logic: (i) the doser at target 7.004 returns
2.0 kmol/h NH3 (M1's point, inverse of a forward run); (ii) the outlet
re-speciated by a plain mixer at that dose returns the target; (iii) plant
mass, N and C closures at 100 %; (iv) each refusal of section 6 fires on a
one-line edit of the tutorial.  Reach: build, the new case, `--fast` (factory
registration is the only shared path).

**S3 -- strong titrants (KOH, NaOH, HCl).**  This is what the request names
and it does NOT work today, measured (run M2): NaOH added to the M1 package
is classified ("apparent electrolyte (typed bridge to ionic species)",
through `NaOH.dat:25` `dissociatesTo { Na 1; OH 1; }`) and then refused at
the enthalpy: "liquidHeatCapacity missing ... declared `role nonvolatile;`".
`KOH.dat` carries no bridge at all; `HCl.dat:18` is `role solute` with none.
The slice: (a) the bridge lines on KOH and HCl (stoichiometry, a curation act
with its review), (b) the caloric rung of a dissolved strong electrolyte on
`electrolyteGammaPhi` (the ion-derived route the molality packages already
use; read `docs/electrolyte-enthalpy-spec.md` first; touches the area of
C612), (c) whether `OH` as a bridge target is accepted by the solver as a
proton-condition total was NOT measured (M2 stopped earlier) and is the
slice's first experiment.  Tutorial `doser02_acetic_koh`.  (b) is a shared
thermo path for reactive packages only: reach = the reactive cases.
S3 is the largest slice and should get its own short design read.

**S4 -- junction with C624.**  `aqueousSplit` and `ionExchanger` accept the
inlet stream's solved pH when their `pH` key is absent, and announce a
declared pH that disagrees with the stream's.  Then the C624 case: doser ->
membrane, grid sweep of `units[0].operation.pH`, responses rejection and
`dose01.dose_kg_h`.  Owned by C624; listed here so the two do not build it
twice.

**S5 -- teaching surface.**  A chapter "titration curve and buffer capacity"
in the electrolytes EduTool family on the one skeleton (C535): the doser's
curve from engine runs, pK marks, the steep region at equivalence and what it
does to a pH control loop.

## 9. Anchor, and the scratch runs

**Validation is MinMax.**  Logic first: S2's four checks are identities.
For the experiment, `~/Choupo-Literature/INDEX.md` was read; it holds NO
tabulated titration curve of a simple acid.  Two candidates, neither yet
transcribed, both to be READ by the slice's general before a number is used:

* `ExperimentalValidation/prenesti2012-white-wine-acid-base-modelling.pdf`,
  Table 5: six white wines, measured pH and the strong base consumed to the
  first inflection ("at about pH 7.5"), with the wines' measured acids,
  anions and cations in Tables 1-3.  It is exactly "dose to a pH", on the
  system C624 came from.  CONFOUNDED by 12 vol % ethanol (the pK shift is
  C406, on the roadmap), so it is a witness with a declared bias, not a
  certificate.
* `ExperimentalValidation/vandenberg1959-freezing-ph-composition-sodium-potassium-phosphate.pdf`,
  Table II: pH at 25 C of mono/di-basic phosphate mixtures by composition.
  Concentrated solutions: needs Pitzer, beyond the Davies rung of S2.

Recommended: Prenesti Table 5 as the ONE anchor, pinned as `anchor` rows with
the ethanol bias stated in the row, once S3 gives KOH.  If a dilute
strong-base titration table of acetic or phosphoric acid is added to the
literature folder it replaces it.

Scratch runs (primary checkout's `choupoSolve` at `ed34054b67`), under
`/tmp/claude-1000/s/617902865262/scratchpad/c629/`:

* **M1** `mix/` -- `flash12` package, `mixer` of `acidFeed` + `base`, six
  doses; logs `log.<dose>`.  Also seen: `T_out = 298.15 K` at every dose and
  `H_products = H_feeds`: the reactive package's enthalpy carries no heat of
  neutralisation.  Not C629's to fix; it is the caloric basis C612 is about,
  and the doser's printed `T_out` inherits it until then (say so in the
  Theory Guide section).
* **M2** `mixNaOH/` -- M1 plus NaOH; refused as quoted in S3.
* **V1** `vlle07/log.base`, **V2** `vlle07b/log` -- section 7.
