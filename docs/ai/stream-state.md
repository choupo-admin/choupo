# Stream state — what a `0/<stream>` file may say

`flowsheetDict` declares the **topology**; the numbers live in the stream's own
file under `0/`.  This file documents the grammar those files actually accept.

**Completeness is a contract.**  N streams in the flattened graph means N files
in `0/`; a missing or orphan file is FATAL for `choupoSolve` before any solve
starts.  `bin/choupo-init0` materialises the directory by propagating the
authored inlets through the topology, and refuses to invent a tear seed — that
one is yours.

A stream's ROLE is inferred from the topology, never declared: no producer and
a consumer → inlet; both → internal; a producer and no consumer → outlet.
There is no `fixed` / `guess` / `boundary` mini-language.

---

## 1. The material — exactly ONE of seven canonical forms

A stream's material may be written seven ways.  They are **mutually
exclusive**: two material blocks in one file cannot say which one the author
meant, so the reader REFUSES rather than applying a precedence rule nobody
declared.

| Form | Grammar | When |
|---|---|---|
| A | `componentMolarFlows { benzene 40 kmol/h; … }` | the canonical inventory |
| A′ | `componentFlows { … }` | LEGACY alias of A, fluid-only |
| B | `molarFlow 100 kmol/h;` + `moleFractions { … }` | flow plus composition |
| C | `componentMassFlows { water 900 kg/h; … }` | → molar via MW |
| D | `massFlow 1000 kg/h;` + `massFractions { … }` | mass basis |
| E | `speciesMolarFlows { network <set>; <species> <kmol/h>; … }` | the AQUEOUS-SPECIES basis — a water written in the ions a laboratory measures |
| F | `aqueousAnalysis { … }` | a laboratory MEASUREMENT (§5) |
| G | `totalMassFlow <kg/h>;` | a mass-only anchor |

Note that `molarComposition` / `massComposition` — the spellings a batch or
dynamic vessel uses in its `holdup {}` record (`0/internalStates/<unit>`) or a
unit-op `feed {}` — are **not** stream
keys.  Two readers, two vocabularies.

**E and F are different KINDS of claim, and that is why they are two forms.**
`speciesMolarFlows` is an INVENTORY that has already been reconciled: charge
closure is a contract there, and a violation is refused.  `aqueousAnalysis` is
a MEASUREMENT: charge closure is the thing to be reconciled, in the open,
within a declared limit.  Inventory is not measurement.

### The optional `material {}` wrapper

Any of the seven may be wrapped:

```
material
{
    componentMolarFlows { water 110.8 kmol/h; }
}
```

Declaring the wrapper AND a bare material form at top level is ambiguous and
REFUSES, naming the offending top-level keys.

---

## 2. The state keys

```
T               313.15 K;
P               101325 Pa;
phase           gas;             // optional PIN: this feed enters as gas (or liquid)
vaporFraction   0.55;            // optional PIN, PURE component only (two-phase split)
category        LP_steam_200kPa; // optional, for utility aggregation
```

`vaporFraction` is spelled in full — **`vf` is not a dict key** (it is the
field name inside `ProcessStream`), and there is no `state saturatedVapour;`
keyword; both belonged to the retired `flowsheetDict streams {}` block.

**`T` + `P` is the closure, and a stream is fixed by TWO variables (Duhem).**
A MIXTURE's `(T, P)` fix its vapour fraction, so a `vaporFraction` beside them
is REFUSED by name (since 2026-10-03; the message quotes the three values and
the two remedies).  Leave it out: the engine resolves the unpinned stream at
its own `(T, P, z)` and the stream table / result JSON show that `vf`.  A
single-phase declaration is `phase gas;` / `phase liquid;` (R-E2 — a pin is
honoured, never re-solved; `vaporFraction 0` / `1` on a mixture is refused
naming it).  The ONE place `vaporFraction q` is a pin is a PURE component in
two phases, whose `(T, P)` sit on its saturation curve and do not fix the
split.  `(P, vaporFraction)` and `(T, vaporFraction)` — solving `T` or `P`
from a declared quality — are REFUSED by name (the missing variable is never
defaulted to 0); get it from choupoProps `flashSpec` (pair `PVF` / `TVF`) and
declare both; see `pitfalls.md`.

---

## 3. `phases {}` — a decomposition, never a second material

`componentMolarFlows` stays the OVERALL material, all phases, and the apparent
basis is never disturbed.  A `phases {}` block decomposes it and **must sum
back to it exactly**; splits close by SUBTRACTION (one side stored, the other
derived) so two roundings cannot drift apart.

The three names are `aqueous`, `organic`, `solid`, and each is checked against
what it names:

* a **precipitate is a PHASE, not a species** — a mineral listed among the
  aqueous species reports a crystal as dissolved, and closes, which is why the
  error is invisible.  The owning component comes from its own `solidPhases {}`
  record, never matched by name;
* a **size distribution belongs to its population** — inside `phases.solid`,
  never at the top level, where it could only describe "the combined solid";
* outlets bind POSITIONALLY, so an `aqueous` outlet holding less solvent than
  the `organic` one is refused, and the name `aqueous` is refused outright in a
  system with no solvent.

---

## 4. `speciation {}` — the second basis

Where the package resolves ions, a stream carries BOTH bases: the apparent
components (which ARE the state) and the species decomposition.  **The inlet
included** — a feed nobody speciates is exactly the stream a student compares
an outlet against.

```
speciation
{
    network   ( carbonate );
    basis     stoichiometric;
    origin    "reported:postSolve";   // or "solved:<unit>" / "transported:<unit>"
    solvedAtT 313.15 K;
    pH        7.907745048;

    HCO3    0.005357769121 kmol/h;
    Ca      0.003988768889 kmol/h;
    …
}
```

* It decomposes the **liquid**.  A precipitated crystal stays in the solid
  phase; dissolving it here is an error.
* It attaches to the AQUEOUS material: top level when there is one liquid (the
  stream *is* that material), inside `phases.aqueous` when a second liquid or a
  solid is named.
* The reader VERIFIES `m = A n` against the same declared bridges the writer
  used, so the block closes by construction.  A block declaring no `network`
  and no `basis` is refused; so is a case with neither a network nor any
  declared bridge (names that answer to nothing).
* With no equilibrium network the block is COMPLETE DISSOCIATION through each
  component's declared bridge — `network ( completeDissociation ); basis
  stoichiometric;` and **no pH**, because there is no H⁺ network to solve one
  from and a neutral 7 would be a number with no model behind it.
* `origin` says who produced it, and a CARRIED block also states `solvedAtT` —
  an outlet at 332 K may carry a block solved at 313 K, and saying
  "transported" without saying from where leaves the reader to assume the two
  agree.
* A molecular case gets NO block: one basis is its whole structure.

---

## 5. `aqueousAnalysis {}` — the inlet that is a measurement

This is the form for what a laboratory actually sends: milligrams per litre,
with uncertainties, partly on surrogate formulae, and **not closing in
charge**, because every number on the sheet carries measurement error.

```
aqueousAnalysis
{
    network            carbonate;   // WHICH chemistry set these names belong to
    basis              mg/L;        // ...and what KIND of quantity they are
    defaultQualifier   dissolved;   // what the sheet's numbers MEAN

    sampleTemperature  293.15 K;

    density   { value 998.4 kg/m3;  provenance measured; }
    volumetricFlow     2.0 m3/h;    // the flow anchor -- one, never two

    pH                 7.6;         // MEASURED, carried; not a balancing variable
    closureTolerance   0.5 percent;

    reconciliation
    {
        method             adjustChloride;   // sugar for adjustSingleSpecies + Cl
        maximumCorrection  10 percent;
    }

    analytes
    {
        Ca    { value  84.0 mg/L;  uncertainty 2 percent; }
        Cl    { value  45.0 mg/L;  uncertainty 5 percent; }

        alkalinity
        {
            species         HCO3;     // what the row actually reports
            value          143.0 mg/L;
            as             CaCO3;     // ...on the CaCO3 mass basis
            perFormulaUnit   2;       // 2 HCO3 per CaCO3 -- a CONVENTION, declared
            uncertainty      4 percent;
        }
    }
}
```

Five things the engine will not infer for you:

1. **`defaultQualifier` has no default.**  `dissolved` computes.  `total` and
   `freeIon` parse, and then REFUSE at resolution — they are named so a sheet
   can be transcribed faithfully, not so the engine can guess what a number
   means.  A per-analyte `qualifier` overrides the default for one row.
2. **The density route is required and explicit.**  `mg/L` is per VOLUME and a
   stream carries a FLOW; two facts close the gap:
   * `provenance measured;` with a `value` — the laboratory's number;
   * `provenance derived;` **plus** `volumetric { method <name>; }`, which
     selects a formulation from the volumetric-model slot:
     `standardStateVolumes` (ideal V^E = 0 mixing on each species' cited
     infinite-dilution standard-state volume) or `diluteVolume` (the
     zero-solute-volume closure, weakest and honest about it).  There is no
     default — the formulation is a claim about the physics, and it is yours.
   * `provenance derivedDiluteVolume;` is readable SUGAR for the pair, expanded
     aloud;
   * **`provenance iterative;` is REFUSED**, by name.  The only closure the
     engine owns is independent of ρ, so an iteration over it would be a direct
     calculation wearing a loop.  A real fixed point needs a
     composition-dependent volume model, which does not exist yet, and the
     refusal states that rather than hiding it.
3. **One flow anchor, never two.**  `volumetricFlow` (or an equivalent single
   anchor) sets the scale; a second one would over-determine it.
4. **The reconciliation rule is declared or the case refuses.**  If the charge
   balance error exceeds `closureTolerance`, the two legal remedies — declare a
   rule, or fix the analysis — are the author's to choose.  A rule bounds how
   far it may move a species (`maximumCorrection`, in percent of the reported
   value or in σ of its declared uncertainty; a single-species rule bounds its
   own correction).
5. **This file is layer 1 and is NEVER rewritten.**  Reconciling into the
   measurement would destroy the measurement, and the next run would reconcile
   the reconciliation.

---

## 6. `calculated {}` — engine output, in `converged/`, never authored

The solved state is written to `converged/<stream>` (not `final/`, not a
number).  Beside the material and the `speciation {}` block it carries
`calculated {}`, which is where the engine records what the authored file
resolved to.

**`analysisReconciliation`** holds the measurement layer: the reported values,
the corrections, `chargeImbalanceBefore` / `After`, the method as written and
as expanded.  Every quantity in it is a MEASUREMENT or the distance a
measurement had to move — **not one of them is a chemistry result**.  Three
structural marks keep the two apart without the reader having to remember
which is which: a corrected row carries `reportedValue` and nothing in
`speciation {}` ever can; corrections are quoted in `correctionSigma`, a
measurement-quality unit meaningless for a calculated quantity; and the two use
different KEY SPACES — sheet labels (`alkalinity`, `totalHardness`) here,
species ids (`HCO3`, `CaCO3aq`) there.  A label is not a species.

**`equilibriumState`** is a CROSS-REFERENCE, not a copy:

```
equilibriumState
{
    target       speciation;
    fingerprint  "18815332ce905004";
}
```

The fingerprint is recomputed from the canonical `speciation {}` block of the
same file on every read.  Edit the state and leave the reference behind, and
the mismatch REFUSES — a reference must never outlive what it references.
Deleting the canonical block refuses too; so does one that cannot be resolved
unambiguously within the sealed snapshot.

**`densityDerivation`** records a derived density term by term — the water
density at T, each species' contribution with the standard-state volume and
the convention profile it is stated on, the solute volume fraction and the
solute mass — so the sum can be re-derived by hand.  Single-ion volumes are
CONVENTIONAL (V⁰(H⁺) = 0 in `MilleroConventional-v1`); only electroneutral sums
are physical, which is exactly why the reconciliation closes charge first: a
convention shift adds λ·zᵢ to every V⁰ᵢ and cancels over a charge-closed
inventory.  Mixing two conventions in one sum is refused — the result would be
neither convention's number.

---

## 7. The other state directories

| Directory | Holds |
|---|---|
| `0/` | the COMPLETE initial state: one FILE per stream, plus (optionally) `internalStates/<SECTOR>/<unit>` — ONE file per unit — holding the interior the case declares |
| `converged/` | the steady solution, both halves |
| `iterations/` | optional numerical history — NEVER physical time |
| `0.01/` `0.02/` … | physical transient snapshots |
| `design/` | equipment realisation |
| `economics/` | cost and value |

**WHERE A STREAM'S FILE LIVES — one rule, recursive (2026-09-07).**

> A stream's state file lives at the **LOWEST LEVEL of the case whose subtree
> contains EVERY ENDPOINT of that stream.**

Internal to a sector → that sector.  Crossing two sectors → their common
parent.  A plant-boundary inlet → the plant's own level.  Shared by consumers
in several sectors → their lowest common ancestor.  Every stream is stored
ONCE, at exactly one address.

```
0/MAIN/RawJuice        a plant inlet: its other end is the plant's own boundary
0/MAIN/PlantSteam      likewise -- even though only CONCENTRATION consumes it
0/MAIN/Magma           CONCENTRATION -> DRYING: it belongs to neither
0/CONCENTRATION/Vap1   Evap1 -> Evap2, both inside CONCENTRATION
0/DRYING/DryPowder     DRYING's product; the plant only LABELS it `Powder`
```

`MAIN/` is **the domain's own level**, not a sector like the others: plant-level
units live there and so do plant-level streams.  A **FLAT case has no `MAIN/`**
— its units ARE the plant, so its files sit flat in `0/`.  A plant OUTLET does
NOT rise: the plant's `Powder { from DRYING/DryPowder; }` is a LABEL for a
stream DRYING already owns, and a boundary alias never gets a file of its own.

Ask the engine rather than working it out — `choupoSolve --manifest <case>`
prints `streamId TAB path` for every stream, and it works on an incomplete `0/`.
If a file is at the wrong address the run REFUSES and names the move:

```
RELOCATED  0/CONCENTRATION/Magma  ->  0/MAIN/Magma   (the same file, at the
           level that now contains every endpoint of its stream)
```

That happens legitimately: wire one new cross-sector consumer and the level
rises.  Move the file with `mv`; its contents do not change.

Drilling into a sector changes the DOMAIN, not the stream: a producer leaving
the domain flips a stream's role from internal to inlet — and its file moves
with the role, from the parent's level to the CHILD'S own `0/MAIN/`.  The child
`0/` is materialised from the parent's persisted state — `converged/` by
default, never a silent "latest".

**A state view is a RESTARTABLE SNAPSHOT** (2026-09-06), the way an OpenFOAM
time directory is: the streams are files, flat under their sectors — the
boundary — and each unit's interior is ONE file under the view's own root,
`<view>/internalStates/<SECTOR>/<unit>`, with one block per kind
(`stageProfile { … }`).  Copy `converged/internalStates/<SECTOR>/<unit>` into
`0/internalStates/` at the same address and the next run STARTS from it; a
declared profile that does not satisfy the balances
is a SEED, not an answer, and the unit announces which route it took either
way.  Only units that DECLARE the kind they read accept one (today the
distillation column and the counter-current LL extractor, both
`stageProfile`); anything else refuses by name.  Witnesses:
`tutorials/steady/distillation/column16_declared_interior` and
`tutorials/steady/absorption/extract02_declared_interior`.

**`bin/choupo-init0` materialises the interior half too** (2026-09-07): a unit
that reads one gets its OWN seed written to `0/internalStates/…` — the guess it
would otherwise have made in silence, on disk where you can own it, never a
better one chosen for you.  A unit that reads none gets no file.  And once a
case declares an interior tree, it must be COMPLETE for the units that read one:
declaring half of them refuses by name (`MISSING 0/internalStates/<unit>`), because a snapshot that restores half a
plant and re-invents the other half is not a restart.  So declaring ONE column's interior obliges you to declare every other column's.  The refusal names `bin/choupo-init0` as the remedy, but a column publishes no seed: init0 prints `reads an interior and publishes no seed` and writes nothing for it.  A column's seed is a file you copy from `converged/internalStates/` after a run (a run that never converged writes none), or remove the whole `0/internalStates/` tree.  (This corrects the sentence above for columns: init0 writes the interior only of units that publish a seed.)

**Column seed grammar and its limits** (ledger E25, E26, E39).  A column's
file is `0/internalStates/<SECTOR>/<unit>` holding one `stageProfile { ... }`
block: `xAxis stage;` and columns `stage`, `T` and one `x_<component>` per
component of the case, all of one length.  Write one by copying
`converged/internalStates/<SECTOR>/<unit>` after a run (a run that never
converged writes none: copy the last iterate from the log by hand).
`bin/choupo-init0` does NOT write a column's seed today (it says so, by unit
name): a column publishes no seed of its own, so an interior declared for ONE
unit needs a hand-made or copied file for EVERY other column.  **A profile
declared for another stage count is resampled** onto this column's `nStages`
by linear interpolation on the relative height j/(N-1), and the run says
`seed resampled from N1 to N2 stages`; a profile whose count matches is read
as written, and a profile whose own columns disagree in length is refused.  A
sweep or optimiser integer over `nStages` therefore needs ONE declared seed.
It is a start only: the balances decide.

## 8. Reading a sectored plant's stream table

`reports { streamTable; }` writes **one row per PHYSICAL stream** — one pipe,
one row, under its QUALIFIED IDENTITY, which is exactly the set
`choupoSolve --manifest` gives a state file to.  A stream answers to more
names than that (the bare sector label the engine mints, the plant's own
boundary label), and until 2026-09-07 each name got a row: the flagship plant
printed 52 rows for 25 pipes.  The identity is the row because it is the only
candidate that exists for every stream and collides for none — a plant label
is absent on the streams that never leave the plant, and the bare label
collides (`DRYING.Vapour` and `FERMENTATION.Vapour` are different pipes
sharing one word).

On a case that HAS sectors the table carries three extra columns, and they
answer three different questions:

| column | what it answers |
|---|---|
| `label` | **the plant's OWN name for this stream**, where the plant declared one (`Powder { from DRYING/DryPowder; }` → the row `DRYING.DryPowder` is labelled `Powder`).  Blank means the stream never leaves the plant under another name — a fact, not a gap.  A row with a label is a `product`. |
| `sector` | **where the stream's state FILE is** — the level the ownership rule above put it at, so `MAIN` for a plant inlet or a crossing, the sector for a stream internal to one.  It is the same answer `choupoSolve --manifest` gives; the column asks that one home rather than restating it. |
| `crossing` | `FROM->TO` for each sector boundary the stream is handed across, blank when it crosses none.  A stream with consumers in two foreign sectors gets one entry per sector, space-separated. |

```
CONCENTRATION.Magma,intermediate,,MAIN,CONCENTRATION->DRYING,...
CONCENTRATION.Vap1,intermediate,,CONCENTRATION,,...
DRYING.DryPowder,product,Powder,DRYING,,...
```

The wiring itself is in the root `connections {}` block (topology never lives
in a state view) and the state is one folder per level, so these two columns are
the only place the two are shown together.  A **FLAT case gets NONE of the three** —
not three empty ones, which would claim a structure it does not have; `label`
likewise appears only when some stream actually carries one.  A stream
the topology does not know at all gets an EMPTY `sector` cell, never
`(no sector)`: that phrase is a fact about a UNIT at the plant root.

## Carried quantities (C427)

A stream carries, beside its molar part, an ordered set of carried quantities of a CLOSED list of kinds; each kind owns its basis, its law of mixing, its law of division, its balance (whether a production term may exist) and its state-file form.  In a state file they are one top-level block; an old file without it reads as "none carried":

```
carried
{
    flour   { kind materialMass; carrier wheatFlour; values ( 1.25 ); }   // kg/s, no production term
    PS_mu0  { kind chainMoment;  carrier PS; order 0; values ( 0.002 ); } // kmol/s of chains
    PS_mu2  { kind chainMoment;  carrier PS; order 2; values ( 8.5 ); }
}
```

Kinds: `materialMass`, `chainMoment` (order 0 or 2 only; the first moment is derived from the segments), and `sizeDistribution` (the existing `particleSizeDistribution`, unchanged).  The mixer and the splitter model every kind; the units that read or write a size distribution (mill, hydrocyclone, screen, classifier, sedimenting centrifuge, cyclone, bag filter, gas-solid splitter, cake filter, thickener, pneumatic conveyor, crystalliser, spray dryer) declare it in `UnitAcceptance::carried` with a sentence of what they do to it, and `choupoSolve --describe-units` prints every unit's declaration.  A unit that does not model a kind REFUSES a stream that carries it, naming the kind, the unit and the stream (before the solve) -- a heater fed a slurry with a size distribution is refused, not silently stripped of it; the time-integrated drivers and `choupoBatch` refuse any.  Nothing is ignored and nothing is copied through a unit.  A kind whose total is a mass (`materialMass`) is counted in the plant-boundary mass balance (a `carried.<name>` row in `massBalance.csv`).  A kind's own attributes (a distribution's diameters and class edges, a moment's order) live in a named block the kind validates; the stream's core type knows none.  Witness: `tutorials/steady/solids/splitter01_slurry_sizeDistribution`; gate: `bin/curate/check_carried_kinds.py`.

---

Full contract: `docs/architecture/stream-state-architecture.md`.
