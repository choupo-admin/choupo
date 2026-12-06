# C629 -- a stream's pH specified by dosing an acid, a base or a salt

> **KIND: DESIGN (architecture item).  Status: PROPOSED, REVISED after the
> independent review (`~/.cache/choupo/c629/design-review.md`); nothing
> built.**  Engine read on `main` at `ed34054b67`; every engine fact carries
> the `file:line` it was read at, every "measured" a scratch run named in
> section 9.  No `src/` line was changed, no gate was run.  Section 10 says
> what the review changed and what was not taken from it.

The request (Vítor): *in aqueous electrolytes, how is the pH of a stream
specified through the addition of an acid salt or a base?  The input is
partial, and before running the solver must first compute the equilibrium of
the inlet stream.  (Is that also done for VLLE?)*

## 0. Decision

1. **The pH target lives on a UNIT, not in `0/<stream>`.**  A new unit type
   `reagentDoser` takes the stream to adjust, a declared `titrant {}` and a
   target `pH`; it SOLVES the titrant flow and PRODUCES it as a named stream
   declared in `supplies ( ... )`.  The dose is a result with a mass, an
   element ledger and a price.
2. **The law is the proton condition at the target pH.**  At the imposed pH
   the solver drops H+'s balance and the answer carries a net charge Q; Q is
   the titrant still missing.  The dose x is the root of Q(x) = 0, and Q is
   very nearly LINEAR in x (measured, section 1).  One confirming speciation
   with the pH SOLVED then gives `pH_out` and the stream's block.
3. **One home.**  The law is one function in `src/thermo/electrolyte/`
   (`ReactiveVLE::doseToPH`) over the same `SpeciationSolver::solve` every
   caller uses.  Its first consumer is the props bench (`speciate` with a
   named `titrant`), its second the unit.  No second solver; the unit builds
   no chemistry.
4. **The adjusted stream is an ordinary stream**: apparent components are its
   state, `speciation {}` (origin `solved:<unit>`) its second basis.
5. **The feed "as received at pH X"** keeps its form (`aqueousAnalysis {}`, a
   MEASURED pH), untouched.
6. **The VLLE analogy is real in principle and not shared in machinery**
   (section 7).

## 1. What the engine has today (read, with the line)

| fact | where |
|---|---|
| The props bench imposes a pH: `pH <number>;` fixes a_H and DROPS H+'s mole balance; the answer is neutral only through a strong acid or base no total declares | `src/propertyOps/Speciate.cpp:383-405` |
| That implicit titrant is published as `chargeResidual`, NORMALISED (`q / qScale`): a fraction, not equivalents | `src/thermo/electrolyte/SpeciationSolver.cpp:2302`; `SpeciationSolver.H:371-383` |
| `SpeciationInput` has two closures: `pH` given, or `solvePH` | `src/thermo/electrolyte/SpeciationSolver.H:292-297` |
| The flowsheet ALREADY speciates: every all-liquid stream of a package with a reactive network, inlets included, gets a `speciation {}` block with a solved pH, origin `reported:postSolve` | `src/unitOperations/flowsheet/Flowsheet.cpp:4811-4874` |
| The bridge apparent components -> master totals (`solvePH = true`, `stoichiometricTotals = true`); it throws on a material with no solvent water | `src/thermo/electrolyte/ReactiveVLE.cpp:222-250` (water at 226-230) |
| A component's bridge: `aqueousMapping ( { species X; nu n; } )`, else a salt's `dissociatesTo` | `src/thermo/Component.cpp:178-195` |
| **The reactive flash REFUSES a material in which one declared gas-liquid family is absent** ("dissolved species 'NH3aq' absent from the speciation result") | `src/thermo/electrolyte/ReactiveVLE.cpp:1213-1217` |
| `Mixer::solve` is ONE function; it has no callable balance.  It prices inlets with `flashState::priceState` and gets its outlet from `flashState::specifiedFlash` (PH) | `src/unitOperations/mixer/Mixer.cpp:73`, `:476`, `:510-540` |
| `ionExchanger` takes `pH <number>` OR `pH solve;`; the membrane's `aqueousSplit` takes a declared `pH` in [0, 14] and a `pHSource` word | `src/unitOperations/separation/IonExchanger.cpp:172-184`; `src/unitOperations/membrane/AqueousSplit.cpp:76-80` |
| A stream a unit COMPUTES and that ENTERS the plant is declared `supplies ( <stream> )` | `src/unitOperations/flowsheet/Flowsheet.cpp:2636`; `src/unitOperations/separation/IonExchanger.cpp:95-120` |
| A design spec targets `stream.field` or a unit KPI; `pH` is not a stream field | `src/outerDriver/DesignSpec.H:30-41`; `src/outerDriver/ResponseExtractor.cpp:94-110` |
| An inlet `aqueousAnalysis {}` carries a MEASURED pH and closes charge by a declared `reconciliation {}`; reconciliation -> ONE composition -> equilibrium, "never a coupled loop", "pH stays refused" | `docs/ai/stream-state.md:158-190`; `docs/architecture/settled-contracts.md:3261`, `:3306-3312` |

Two corrections to what the brief assumed: (a) BACKLOG C624's "speciation
runs only in choupoProps" is not so (row 4 above); what is missing is a unit
that SOLVES for a pH, `pH` as a response, and units that READ the stream's
species; (b) the bench publishes a normalised fraction, not equivalents.

**Measured M1 (forward titration through a plain `mixer`).**  Package of
`flash12_nh3_acetic_ethanol_reactive`; `acidFeed` = 2 kmol/h acetic acid in
96 kmol/h water (its own pH 2.347); `base` = NH3 in 10 kmol/h water; 298.15 K.

| NH3 dose, kmol/h | 0.5 | 1.0 | 1.8 | 2.0 | 2.2 | 4.0 |
|---|---|---|---|---|---|---|
| pH of `adjusted` | 4.147 | 4.622 | 5.602 | 7.004 | 8.351 | 9.350 |

(The zero-dose limit of this table is NOT 2.347: the base stream's 10 kmol/h
of water dilutes the acid; the review reads 2.369.)  The curve is a sigmoid:
2.75 pH units between doses 1.8 and 2.2.  Three things this run also showed,
the first two missed in the first version of this design and found by the
review:

* **Dose 0 fails** (exit 2, `mix/log.0`): the mixer's PH flash refuses the
  outlet because the ammonia family is absent (`ReactiveVLE.cpp:1213-1217`).
* **Every M1 log carries 14 "could not be resolved" notices**: `acidFeed` and
  `base` each lack the other's family, so neither inlet resolves its own
  equilibrium on this package; each is priced on the state it carries.
* **`T_out = 298.15 K` at every dose and `H_products = H_feeds`**: the
  reactive package's stream enthalpy carries no heat of the aqueous
  reactions, although the chemistry records carry the dH that K(T) uses.

**Measured Q1 (the law's function, props bench, own run `q2/`).**  Acetate
total 0.10 mol/kg (`totalsBasis stoichiometric`), Davies, 25 C, `pH 6.0`
IMPOSED, sodium total varied; q = sum z m over the result rows:

| Na, mol/kg | 1e-12 | 0.03 | 0.06 | 0.09 | 0.0946 | 0.12 |
|---|---|---|---|---|---|---|
| q, eq/kg | -0.095512 | -0.065595 | -0.035660 | -0.005713 | -0.001120 | +0.024243 |

Slopes between neighbours: 0.9972, 0.9978, 0.9982, 0.9985, 0.9985 eq/eq.  A
straight line through the equivalence region; a secant from the first two
points lands within 1e-4 mol/kg of the root (about 0.0957).  The review's
independent table at pH 4.671 and 8.0 (`c629rev/q/`) says the same (one row
recomputed here from its CSV: -0.04996 at pH 8.0, Na 0.05).  The given-pH
closure accepts bridge-style stoichiometric totals on the bench; on the
flowsheet side (`ReactiveVLE`) that is the first experiment of S2a.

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

**(A) Resolve it in the feed state.**  This is the literal reading of the
request: `0/feed` carries a partial material plus a pH and a titrant, and the
reader solves the dose before the first unit.  REJECTED, on a settled
boundary:

* **The decisive argument** (`settled-contracts.md:3306-3312`, the A2
  ruling): an inlet goes *analysis -> reconciliation -> ONE admissible
  composition -> equilibrium, never a coupled loop*, enforced structurally
  (`src/streams/AnalysisReconciler` includes nothing from `thermo/`), and
  "pH stays refused -- it is on the other side of the boundary".  A feed
  whose inventory is the root of an equilibrium IS that coupled loop inside
  the stream reader.
* Supporting: the titrant has a temperature, a price and a heat of reaction,
  none of which a state file can hold; and "this water has pH X as measured"
  already has its one form.  (The first version leaned on rule 4b here; the
  review is right that it is the weaker argument, since a reconciliation also
  changes an inventory without a stream.)

What the student writes instead, for "a 0.1 mol/kg salt solution brought to
pH 5 with HCl, feeding one unit": two units.  `0/brine` is the salt solution
as it is; `dose01` (`reagentDoser`, `in brine`, target 5.0, titrant HCl
solution) produces `adjusted` and supplies `acidDose`; the unit of interest
takes `adjusted`.  The inlet's equilibrium is the first thing the run
computes, the dose is printed, and the partial input is written where the
plant has it.

**(B) A design spec around a plain mixer.**  NOT THE HOME; available as the
student's cross-check once S1 lands.  It occupies the one outer-driver slot
(`src/outerDriver/OuterDriver.cpp:76-110`, a factory of single driver types;
the review read it as one `type`, no nesting), so
C624's sweep of pH cannot sit on top of it; it re-solves the flowsheet per
iterate; and it roots the sigmoid pH(x) with a generic Newton.

**(C) A dosing unit that solves its own dose.**  DECIDED (kept by the
architect after review).  The dose is a `supplies` stream, so the plant's
mass, element and energy ledgers need no new rule; `units[i].operation.pH`
is a sweepable scalar and the dose a KPI, with the outer slot free; the
declared-pH units downstream get an honest source.

Two consequences stated once: the dose is RECOMPUTED on every pass of a
recycle and is never a tear variable; two dosers in series are two units,
each with its own titrant and target, nothing shared.

## 4. Grammar

### 4.1 The unit

Copied from existing forms: unit spec order `type`, `operation`; `supplies`
from `ionExchanger`; composition spelling from the unit-op `feed {}`
vocabulary (`massComposition` / `molarComposition`).

```
{
    name        dose01;
    type        reagentDoser;
    in          wine;
    outputs     ( adjusted  kohDose );
    supplies    ( kohDose );          // computed here, enters the plant

    operation
    {
        pH            7.5;            // target of outputs[0]
        titrant
        {
            massComposition { KOH 0.10;  water 0.90; }
            T             298.15 K;
        }
        maximumDose   0.05 kg/kg;     // titrant solution per kg of inlet; mandatory
    }
}
```

* `pH` -- a number in [0, 14].  `pH solve;` is refused, pointing to `mixer`.
* `titrant.massComposition` / `molarComposition` -- any components of the
  system that carry a bridge.  This covers Vítor's three kinds with no
  keyword for the kind:
  * an acid or a base (HCl, acetic acid, SO2, CO2; KOH, NaOH, NH3);
  * a **basic salt** (Na2CO3, NaHCO3: records exist);
  * an **acid salt** (potassium bitartrate: record exists; NaHSO4, KH2PO4:
    no component record yet, a curation act when a case needs one).
* `titrant.T` -- enters the energy balance; the titrant is delivered at the
  process pressure (doctrine, Theory Guide, not a key).
* `maximumDose` -- mandatory, and RELATIVE to the inlet (kg of titrant
  solution per kg of inlet) so that a swept or recycled feed keeps a
  meaningful bound.  One form only.
* No tolerance key, no `direction` key, no titrant RECORD kind (first
  version's reasons stand).
* **Why the titrant is not an authored `0/` inlet with a free flow**: `0/` is
  the complete declared state; an authored stream whose flow is a result
  would be a state file the run contradicts.  So its composition and
  temperature are the unit's specification and the STREAM is produced
  (`converged/kohDose`), as the ion exchanger's supplied stream is.

### 4.2 The props bench (first consumer of the law)

```
{ name to_pH8; type speciate;
  analyticalTotals { Acetate 0.10 mol/kg; }  totalsBasis stoichiometric;
  pH 8.0;
  titrant { Na 1; }                 // master totals added per mole of titrant
  output { file to_pH8.csv; } }
```

Under `totalsBasis stoichiometric` a master total is a NEUTRAL feed (the
convention of `volatileAcids01_acetic_formic` and `bjerrum01_carbonate_pH`:
`Acetate` is acetic acid, `Na` is NaOH), so `{ Na 1; }` is caustic, `{ Cl
1; }` hydrochloric acid, `{ Na 2; HCO3 1; }` sodium carbonate (two NaOH and
one carbonic acid, less water).  `titrant {}` without `totalsBasis stoichiometric` or without a
numeric `pH` is refused.  Diagnostics: `dose` (mol titrant per kg water),
`dose_eq`, `eq_per_mol` (below), `pH` of the confirming solve, `chargeNet`
(eq/kg, the absolute number that `chargeResidual` normalises).

### 4.3 What a run prints

```
[reagentDoser dose01]  target pH <t>   (scale: <the package's pHScale sentence>)
    inlet 'wine'        pH <solved>
    titrant             <composition>, <T>
    at the target pH the inlet lacks <Q0> eq/h of <positive|negative> charge
    the titrant supplies <e> eq per mol at this pH
    dose                <kg/h solution> = <kmol/h titrant> = <eq/h>
                        = <kg per kg inlet>  (bound <maximumDose>)
    confirmed           outlet 'adjusted' pH <solved>, residual <|pH - t|>
    T_out               <T> K  -- EXCLUDES the heat of the aqueous reactions
                        (this package's stream enthalpy does not carry it)
    speciation of 'adjusted': <species table>
```

Pinned KPIs: `dose_kg_h`, `dose_eq_h`, `dose_per_kg_inlet`, `eq_per_mol`,
`pH_in`, `pH_out`, `pH_residual`.  NOT pinned: the number of speciations (a
work counter, rule 4g; printed only) and `T_out` (not right until S3).

## 5. The law, and where each piece lives

At the imposed pH, with H+'s balance dropped (`SpeciationSolver.H:292-297`),
let Q(x) = kg_water(x) * sum z_i m_i be the net charge of the mixed material
[eq/h] after adding x of titrant.  The dose solves

```
Q(x ; pH_target, T_out(x)) = 0 ,        0 <= x <= maximumDose * F_inlet
```

* **Why this function.**  It is the textbook proton condition, and what the
  student should read: "at pH 8.0 this water lacks 0.09996 eq/kg of positive
  charge; the base supplies it".  At a fixed pH each family's distribution is
  fixed up to activity coefficients, so one mole of titrant always brings the
  same charge `e(pH)` and Q is a straight line of slope e: measured 0.997 to
  0.9985 eq/eq across the whole range in Q1, where pH(x) on the same system
  moves 2.25 units across 0.2 % of the dose (review, bench).  The sigmoid is
  rooted nowhere.
* **Salts need no special case.**  `e(pH)` is the titrant's own speciation at
  the target: Na2CO3 brings about one equivalent of base per mole at a target
  where bicarbonate dominates and about two below the first pK; an acid salt
  brings acid above its pK.  `e` is PRINTED (`eq_per_mol`).  An amphoteric
  salt has a pH at which e = 0: there it carries no equivalents and the unit
  says so (refusal 11).  No "monotone in one acid or one base" argument is
  needed, and the first version's monotonicity refusal is withdrawn.
* **Method.**  Secant from x = 0 and a first step Q0 / e_estimate, safeguarded
  by the bracket [0, bound]; closed when |Q| / sum |z| m (the solver's own
  normaliser) is under a fixed tolerance.  Then ONE `solvePH` speciation of
  the answer through the existing bridge gives `pH_out` and the block; its
  distance to the target is printed and pinned.  Two routes to one number in
  every run.
* **Homes.**  `ReactiveVLE::doseToPH` (new, `src/thermo/electrolyte/`) builds
  the `SpeciationInput` exactly as `speciateAsLiquid` does
  (`ReactiveVLE.cpp:222-250`) with `solvePH = false; pH = target;`, and
  returns x, Q0, e, the confirming result.  `ThermoPackage` passes it
  through.  `SpeciationResult` gains the absolute net charge beside
  `chargeResidual`.
* **Energy and state: the engine's one door, not "the mixer's routine".**
  There is no callable mixer balance (`Mixer.cpp:73`, one function).  The
  doser sums the inlet and titrant enthalpies with `flashState::priceState`
  and asks `flashState::specifiedFlash` (PH) for the outlet, the calls
  `Mixer.cpp:476` and `:510-540` make, with NO edit to `Mixer.cpp`.  So the
  unit's reach is its own file plus the factory line.
* **Evaluations at trial doses** use the liquid speciation door at a
  temperature from the enthalpy sum; the PH flash is asked for the ANSWER
  (and for an iterate only if the temperature moved enough to matter).  Until
  S0, the flash can refuse a material missing a family; the doser needs S0
  for exactly the reason M1's dose 0 failed.
* **The unit holds policy only** (which inlet, which titrant, the bound), the
  split `check_no_unit_chemistry` enforces.  The outlet's block is origin
  `solved:dose01`, `solvedAtT T_out`; the post-solve pass skips it
  (`Flowsheet.cpp:4825`).

**When.**  The doser is a unit in the sequence; fed by an authored inlet it
runs first, and Q(0) with the inlet's own solved pH is the first thing the
solve computes.  No separate pre-run stage is added (section 7: the engine
has none for phase equilibrium either).

**Downstream.**  Apparent components at `T_out`, the inlet's P.  A unit that
needs species reads the block or asks the package; that junction is C624's.

## 6. Refusals and announcements (each names the remedy)

| # | situation | test | outcome |
|---|---|---|---|
| 1 | no aqueous chemistry declared | `ThermoPackage::speciator()` (`ThermoPackage.cpp:187-192`) | refused, with the block to declare |
| 2 | ions but no H+ network (complete dissociation) | `!hasReactiveEquilibrium()` | refused: "no network to solve a pH from" |
| 3 | titrant component not in `components`, or with no bridge | empty bridge | refused, naming the `aqueousMapping` / `dissociatesTo` line |
| 4 | titrant's masters answer to no species record | existing (`ReactiveVLE.cpp:211-215`) | refused, unchanged |
| 5 | target not finite or outside [0, 14] | at read (`AqueousSplit.cpp:79-80` has the wording) | refused |
| 6 | `pH solve;` | at read | refused: "a mixer already reports the solved pH" |
| 7 | `supplies` missing or not `outputs[1]` | as `IonExchanger.cpp:107` | refused, with the two lines |
| 8 | inlet not all liquid, carrying solids, or with no solvent water | `vf >= 1e-6` (`Flowsheet.cpp:4844`), `s`, `ReactiveVLE.cpp:226-230` | refused with the unit's name: "this unit doses a liquid" |
| 9 | wrong sign: Q(0) and the titrant's `e` have the same sign | signs | refused: inlet pH, target, "this titrant RAISES the pH" |
| 10 | not reached within the bound: Q(bound) still has Q(0)'s sign, \|Q\| smaller | sign of Q at the bound | refused: pH reached at the bound (one solved speciation), "raise maximumDose or strengthen the titrant" |
| 11 | titrant carries no equivalents at the target (\|e\| below tolerance: its own buffer, or an amphoteric salt at its own pH) | slope | refused: "this titrant supplies <e> eq/mol at pH <t>" |
| 12 | inlet already at the target | \|Q(0)\| under tolerance | NOT refused: dose 0, announced |
| 13 | the answer's outlet is two-phase (volatile titrant or inlet: SO2, CO2, NH3) | PH flash of the ANSWER | refused: "the dosed stream flashes; this unit speciates a liquid" |
| 14 | the BOUND would be two-phase but the answer is not | -- | NOT refused and not tested: the law never flashes the bound (the review's case: M1 at NH3 = 200 kmol/h is two-phase, at 1000 the mixer fails) |
| 15 | a solid of the admitted set forms (lime softening, Mg(OH)2) | `cfg_.admittedSolids` non-empty | NOT refused: a precipitation plateau is a flat pH against dose, and Q(x) stays well defined; the dose is the FIRST x at which Q = 0, announced with the solid named.  First version's "refuse non-monotone" would have refused the classic process.  Whether the given-pH closure runs through `equilibrateMinerals` is NOT measured: the case is later evidence (S2b does not ship it), and until it is, a non-empty admitted set is announced as "not yet verified with solids" |

Not adopted as tests: speciating the NEAT titrant to learn "its own pH" (10
to 50 wt % caustic is far outside Davies and outside the bridge; the review
is right) -- row 10's sign at the bound is the test, and the message quotes
the pH reached there.

**The pH scale.**  The target is read on the package's scale, and the run
prints the solver's existing sentence ("the GIVEN pH is READ on this scale; a
meter reading is NBS", seen in the bench log) on the doser's block.  No
`pHScale` key and no refusal: section 10, R1.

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

## 8. Slices (the review's order, adopted by the architect)

Every slice: its own worktree; validation by reach; rule 4d's four criteria
are acceptance criteria -- (1) Theory Guide section with a `\label`
(`docs/theoryGuide.tex`), (2) the block's Theory/F1 link in
`gui/src/case/modelDocs.ts` opens it, (3) Tutorials Guide +
`docs/tutorials-catalogue.md` + `docs/ai/packs/electrolytes.md` + the
capability index, (4) PDFs rebuilt.

**S0 -- a reactive family with zero total is a valid answer.**  Owns
`src/thermo/electrolyte/ReactiveVLE.cpp` (`dissolvedActivity`, `:1213-1217`,
and wherever the row is dropped).  An absent family has activity 0; the PH
flash must answer.  Evidence: M1 at dose 0 runs; `acidFeed` and `base`
resolve their own equilibrium (the 14 notices gone); M1's six numbers
unmoved.  Reach: EVERY reactive case (shared path), so its own slice and its
own validation with a written reason.  Docs: the reactive-flash section says
what a zero family means.  Also unblocks C624 downstream of a membrane that
rejects a family completely.

**S1 -- `pH` is a response.**  Owns `src/outerDriver/ResponseExtractor.cpp`
(one stream field beside `:107-110`, read from the block; refused when the
block's pH is not valid).  Evidence: a grid sweep on the M1 mixer whose
points equal single runs at the same values (an identity).  NOTE: the sweep
path `streams.base.F` (`docs/ai/outer-drivers.md:42`) scales the whole
stream, water included, so it does NOT reproduce M1's table (NH3 varied at
fixed water); the slice records its own numbers.

**S2a -- the law, on the bench.**  Owns `ReactiveVLE::doseToPH` and the
`ThermoPackage` pass-through, the absolute net charge in `SpeciationResult`,
`titrant {}` in `src/propertyOps/Speciate.cpp`, the schema entry, one bench
tutorial.  No mixer, no enthalpy, no S0 needed, and STRONG titrants work
(a strong base is a `Na` or `K` total; `volatileAcids01` already runs it
forwards).  Evidence, all logic: (i) Q1's table reproduced and its root
returned (about 0.0957 mol/kg at pH 6.0); (ii) the inverse of
`volatileAcids01`'s half-neutralised beaker: target 4.671 returns Na 0.0500;
(iii) the confirming solve returns the target; (iv) one BASIC salt (sodium
carbonate into an acid) and one ACID salt (bitartrate, or bisulfate as
masters) with `eq_per_mol` printed and checked against the titrant's own
distribution at that pH; (v) refusals 5, 9, 10, 11.  First experiment: the
given-pH closure on the flowsheet-side bridge.  Reach: build, the bench
cases that use `speciate`.

**S2b -- the unit.**  Needs S0.  Owns
`src/unitOperations/mixer/ReagentDoser.{H,cpp}` (new), one `reg(...)` line in
`src/unitOperations/UnitOperation.cpp`, the schema entry, tutorial
`tutorials/steady/flowsheets/doser01_acetic_ammonia_pH`, WASM rebuild.  The
tutorial is DILUTE (millimoles per kg, a pH trim): there the missing heat is
millikelvins and Davies is inside its range (M1 at 1 mol/kg drew the "beyond
its ~0.5 mol/kg trust range" warning).  Evidence: (i) the doser's dose,
entered in a plain mixer, returns the target; (ii) the same number from S2a's
bench on the same totals; (iii) plant mass, N and C closures; (iv) refusals
3, 7, 8, 13.  `T_out` announced as in 4.3 and not pinned.  Reach: build, the
new case, `--fast` (factory registration is the only shared path, now true
because `Mixer.cpp` is not edited).

**S3 -- the caloric rung.**  Two things, one area (stream enthalpy of the
reactive package): (a) the heat of the aqueous reactions in H, from the dH
the chemistry records already carry, so K(T) and H agree; (b) the enthalpy of
a dissolved strong electrolyte on `electrolyteGammaPhi` (M2: NaOH is
classified, then refused, "liquidHeatCapacity missing ... `role
nonvolatile`"), by the ion-derived route of the molality packages
(`docs/electrolyte-enthalpy-spec.md` first).  With them: the bridge lines on
`KOH.dat` and `HCl.dat` (none today), a check of NaOH's `dissociatesTo { Na
1; OH 1; }` (`NaOH.dat:25`) against the masters convention `NH3.dat:160-161`
uses (H with nu -1), tutorial `doser02_acetic_koh`, `T_out` pinned and its
announcement removed.  Reach: every reactive case; its own design read.
NEEDS ITS OWN BACKLOG ROW for (a): C612 is the ENTROPY of the reactive
package ignoring gamma, a different defect (the first version mis-assigned
it).

**S4 -- junction with C624** (owned by C624).  `aqueousSplit` reads the
inlet stream's solved pH (it already carries a `pHSource` word,
`AqueousSplit.cpp:78`, a free text today; what it should accept is C624's
decision); `ionExchanger` already has `pH solve;`.  Then the C624 case: doser ->
membrane, grid sweep of `units[0].operation.pH`, responses rejection and
`dose01.dose_kg_h`.

**S5 -- teaching surface.**  A chapter "titration curve and buffer capacity"
in the electrolytes EduTool family (C535 skeleton), drawn from S2a's bench:
the straight line Q(x) beside the sigmoid pH(x), `eq_per_mol` of a salt
against pH, the steep region and what it does to a pH loop.

## 9. Anchor, and the scratch runs

**The honest state: C629 lands on LOGIC ONLY.**  Every evidence item of S2a
and S2b is an identity or a closure.  `~/Choupo-Literature/INDEX.md` was read
and holds no tabulated titration curve of a simple acid.

* Wanted, and the right anchor for the dilute rung: a primary table of pH
  against added strong base for acetic or phosphoric acid at I < 0.1, held
  on the bench through S2a.  Not in the folder.  Until it is, BRAIN's row
  says "logic only".
* In the folder, later and biased:
  `ExperimentalValidation/prenesti2012-white-wine-acid-base-modelling.pdf`,
  Table 5 (six wines, measured pH and strong base to the first inflection
  "at about pH 7.5", compositions in Tables 1-3).  It is a dose to a pH, but
  it carries 12 vol % ethanol (C406, roadmap) and many acids: a witness with
  a declared bias, usable on the bench after S2a, never a certificate.
* `.../vandenberg1959-freezing-ph-composition-sodium-potassium-phosphate.pdf`,
  Table II: concentrated phosphate mixtures, needs Pitzer; not for this item.

No number of either table was transcribed.

Scratch runs (primary checkout's binaries at `ed34054b67`), under
`/tmp/claude-1000/s/617902865262/scratchpad/c629/`: **M1** `mix/`
(`log.<dose>`, `log.0` the failure); **M2** `mixNaOH/`; **Q1** `q2/`
(`m_<k>.csv`); **V1** `vlle07/log.base`, **V2** `vlle07b/log`.  The review's
runs are under `.../scratchpad/c629rev/`.

## 10. What the review changed, and what was not taken

Adopted after verifying each: B1 (S0; `log.0` and the 14 notices are in this
design's own logs), B2 (the `flashState` door; `Mixer.cpp` is one function),
H1 (the law roots Q at the imposed pH; re-measured independently, Q1), H2
(announce `T_out`, do not pin it, dilute tutorial, own backlog row), H3
(strong bases are master totals; acid and basic salts covered), M1 (the A2
ruling as the decisive argument; the literal two-unit answer; tears and
second dosers), M2 (bench first: S2a / S2b), M3 rows 1-6, L1 (why the
titrant is not a `0/` inlet; S1's sweep path; relative `maximumDose`; work
counter unpinned; anchor stated as absent).

Not taken, with reasons:

* **R1 -- M3.7, "refuse a package whose scale is not the activity scale
  unless the case writes `pHScale <name>;`".**  The scale is a consequence of
  the package's activity model (the choupo-record rule: the property method
  is one knob, reference states are its consequences), so the key would have
  exactly one admissible value per package: doctrine written as a field.
  And the engine already converts nothing between scales, so a refusal would
  block Pitzer cases without giving them a remedy.  Kept: the scale sentence
  printed on the doser's block, the same one the bench prints.
* **R2 -- H2's "roughly 12-13 K" at about -50 kJ/mol.**  The DEFECT is
  adopted; the NUMBER is not written into the design as a fact: no source for
  the enthalpy was read, and the records' own dH will give it in S3.
* **R3 -- M1's `Topology.H:110-118` citation** for "`supplies` makes the dose
  a plant inlet in the reports": no file at
  `src/unitOperations/flowsheet/Topology.H`; the claim rests here on
  `Flowsheet.cpp:2636` and the softener case's closed ledger
  (`membrane08_softened_scaling`), and S2b's evidence (iii) tests it.
* **R4 -- M3.5 in full.**  The plateau is not refused (adopted), but the
  design does not CLAIM the law works with solids: the given-pH closure
  through the mineral door was not run by either of us.  It is announced as
  unverified until a case shows it.
