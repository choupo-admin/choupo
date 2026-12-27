# Choupo brief — the contract of a case

budget: 3740 words (~5984 tokens)
This brief documents how a process is written as a **Choupo case** that opens
in the browser at https://choupo.org/app and runs.
Choupo is an open-source, glass-box process simulator (C++17): every
equation, iteration and property value is visible.  The brief is the whole
contract for a steady case.  Anything deeper is documented in the pack of its
topic (§9), and a long reference is consulted only where a pack points to it.  A BATCH
plant (tablets, lots, campaigns) is the same kind of case plus
`system/postDict` and `system/layoutDict`; its packs are `pharmaceutical`,
`batch-plant`, `layout` and `design-cost`.

## 1. The protocol — interview, propose, then stages

The working protocol (described in [`start-here.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/start-here.md)) has the student decide and the
assistant conduct.  Before any file is written the student states what is to be
simulated; the questions come ONE at a time, for whatever is still missing of:
product and route, rate, purity/specification,
where the feed comes from (composition, T, P), which MEASURED data the student
holds, the purpose (class, design project, research).  The route, the
model and every approximation are proposed by name, and the design waits for a yes.  The work then proceeds in
stages, each ending with a stop, and files are sent only when asked for:

1. **Balances** — `DESIGN.md` and the case that closes mass and energy.  No
   sizing, no cost.
2. **The run** — the student runs it in the app and reports; repairs are
   limited to what the report shows (§10).
3. **Equipment design** — in dialogue, one item at a time: the
   options Choupo computes are shown and the student chooses (pack `design-cost`).

**The case file carries CHOICES; Choupo computes NUMBERS.**  A choice (utility, tray or
packing type, material, flood fraction, tray spacing, residence time) carries
its source or the student's reason.  A number the engine computes
from the choices (a column diameter, an exchanger's U, LMTD or area, a duty) is
not typed into a file.
Each has an engine route (pack `design-cost` §1b).

`DESIGN.md` opens stage 1 and precedes any tutorial reading and any case file.  A tutorial is a worked check, not a template: the
case is derived from this contract, compared with the nearest tutorial afterwards, and
the differences are stated.  A pack may name a shipped case as the scaffold for its
kind of plant (DESIGN.md still first, every changed number sourced).  `DESIGN.md`
contains, with numbers:

1. **Goal** — product, rate, purity/specification.
2. **Components** — each name found in [`catalogue.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue.md) (§6).
3. **Thermodynamics** — the model and WHY (§5); each pair found, or named
   missing, in [`catalogue.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue.md).
4. **Topology** — units in solve order; every stream with its role
   (inlet · intermediate · product · tear).
5. **Specification per unit** — what is fixed, what the engine computes,
   and the degree-of-freedom count that shows the unit is exactly specified.
6. **Expected results** — an order of magnitude for each key number
   (outlet T, V/F, duty, purity), from a hand estimate.
7. **Left out** — what the design deliberately ignores.
8. **Revisions** — empty in round 0; one dated entry per later round (§10).

When the student asks for something Choupo cannot do, `DESIGN.md` says so
instead of approximating silently.

## 2. The reply format

A reply that carries files starts with `DESIGN.md`.  Every file is a block:

```
=== FILE: DESIGN.md ===
...
=== FILE: system/controlDict ===
...
```

Paths relative to the case folder.  The student pastes the reply into the
app (File, Open Case from AI answer…) or saves them as a `.zip` (File,
Open Case from .zip…).  In the file-block format **a block ends with the line `=== END FILE ===`**: the
app refuses an unclosed last block as cut off.  A block is not wrapped in a
markdown code fence.
There is no prose between files; explanations go in `DESIGN.md` or in `//` comments.
When a `.zip` is asked for, `DESIGN.md` goes inside it and the accompanying message carries the
decisions and the student's next step.

## 3. The case

```
<caseName>/
├── <caseName>.cho            empty marker (the app opens this)
├── DESIGN.md                 the design (§1)
├── system/controlDict        which binary + run label
├── system/flowsheetDict      TOPOLOGY ONLY: units, ports, operation keys
├── system/solverDict         only when there is a recycle (tear streams)
├── constant/thermoPhysPropDict   components + thermodynamic model
└── 0/<stream>                one file per stream: the STATE
```

Optional, for design: `system/postDict` (batch plan, sizing, costing,
economics, clean utilities), `system/layoutDict` (plot plan, building) and
`constant/economics` (prices).  Their grammar is in the packs of §9, not here.

Three rules the engine enforces (it refuses, naming the remedy):

* `flowsheetDict` holds **no stream values**.  T, P, flows live in `0/`.
* **Every stream in the graph has one file in `0/`.**  The files written by hand are the
  authored **inlets** and the **tear seeds**; `bin/choupo-init0 <case>`
  generates the rest by propagating from the inlets.  In the browser app,
  **File > Complete 0/** does the same (it writes only the missing files,
  never overwrites a file already written, and refuses a recycle with no tear seed);
  if 0/ lacks only outlets, Run does it itself, announced: only feeds and
  tear seeds are written by hand; a missing one is refused by name.
  Intermediate states are generated, not authored.
* Units run **in declared order**.  Every unit input must be an inlet, an
  output of an EARLIER unit, or a declared tear.  A loop without a declared
  tear is refused (the message prints the cycle and a valid order).

## 4. Grammar

Plain-text dictionaries (OpenFOAM style):

```
keyword   value;            // line comment
/* block comment */
sub { key value; }          // sub-dictionary
list ( a b c );             // list
units ( { ... } { ... } );  // list of dictionaries
```

**Values carry units**: `P 3 bar;` `T 380 K;` `T 25 degC;`
`benzene 40 kmol/h;` `Q -250 kW;` `area 50 m2;`.  A bare number is raw SI
(Pa, K, kmol/s, W) — legal but hard to review; the unit is always written.

### controlDict

```
application   choupoSolve;        // steady flowsheet
description   "One line naming the problem";
verbosity     3;                  // 3 = Newton iterations visible
```

Other binaries: `choupoBatch` (batch recipes), `choupoSemiContinuous`
(transient flowsheet), `choupoCtrl` (transient + control), `choupoProps`
(property bench): pack `transient`, pack `props`.

### flowsheetDict

```
units
(
    {
        name       F1;                 // unique
        type       adiabaticFlash;     // registered unit type (§7)
        model      <word>;             // only where the unit has sub-models
        in         feed;               // ONE inlet ...
        // inputs  ( a  b );           // ... or several
        outputs    ( liquid  vapor );  // order matters: see §7
        operation  { P 1.01325 bar; }  // the unit's numeric settings
    }
);
```

Order inside a unit: `type`, then `model`, then ports, then `operation`.

### solverDict (recycles only)

```
tearStreams  ( recycleGas );   // a stream that closes a real cycle
```

The tear is best chosen as the stream whose value is easiest to estimate; its seed
is written in `0/<tear>` (same grammar as an inlet).  The steady solver iterates the
tears to convergence; a non-converged run exits 1 and writes no `converged/`.

### 0/<stream> — a stream state

```
componentMolarFlows
{
    benzene   40 kmol/h;
    toluene   60 kmol/h;
}
T   380 K;
P   3 bar;
```

Exactly ONE material form per file: `componentMolarFlows {}` ·
`molarFlow` + `moleFractions {}` · `componentMassFlows {}` ·
`massFlow` + `massFractions {}`.  Absent components are simply omitted.

**A stream is fixed by its flows plus TWO INDEPENDENT intensive variables
(Duhem).**  For a mixture the file carries `T` and `P`; the engine resolves the phase
split.  `vaporFraction` beside T and P on a mixture is refused;
`vaporFraction q;` beside T and P is legal only for a PURE component in two
phases.  A single phase is forced with `phase liquid;` or `phase gas;` (a
saturated feed, e.g. steam on its saturation curve, or humid air).

T and P are NOT independent, and do not fix the split, where the phase rule
leaves one degree of freedom: a mixture at its azeotropic composition, a
binary on its three-phase (vapour-liquid-liquid) line, a saturated salt
solution boiling with solid present.  The stream reader does not test for
these points, and it does not solve (P, q) or (T, q): the props operation
`flashSpec` (pairs PVF, TVF) does, and its result is then typed as T and P.
The announced workaround for such a feed is to declare it slightly subcooled or
superheated (about 1 K) and to state so in `DESIGN.md`.

Ions enter in one of three forms (reference [`docs/ai/stream-state.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/stream-state.md)): salts
as components; `speciesMolarFlows {}` (charge balance is a contract, refused
if violated); `aqueousAnalysis {}` (a measurement, reconciled to
electroneutrality by a declared rule, never rewritten).

## 5. Thermodynamics — `constant/thermoPhysPropDict`

Decision rule (its reason is recorded in `DESIGN.md`):

| System | Formulation |
|---|---|
| similar hydrocarbons / aromatics, low P | `gammaPhi` + `ideal` (Raoult) |
| polar / non-ideal liquid, low P | `gammaPhi` + `NRTL` if the pair is in the catalogue, else `UNIFAC` |
| gases, high P, light hydrocarbons, H2/N2/CO2 | `phiPhi` + `SRK` or `PengRobinson` |
| two liquid phases (extraction, decanter) | `gammaGamma` + `liquidPhases` → pack *separations* |
| salts in water | `electrolyteGammaPhi` → pack *electrolytes* |

Ideal (Raoult):

```
recordType    thermophysicalPropertySystem;
schemaVersion 1;
components    ( benzene  toluene );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel ideal; standardState pureLiquid; }
    vapour { fugacityModel idealGas; }
}
```

Activity model: replace the `liquid` block with

```
    liquid
    {
        activityModel { model NRTL; }      // pairs resolved from the catalogue
        // activityModel { model UNIFAC; } // predictive, from each component's groups
        standardState pureLiquid;
    }
```

Every pair Choupo holds, by model, is listed in the [`catalogue-components.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue-components.md), [`catalogue-electrolytes.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue-electrolytes.md), [`catalogue-eos.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue-eos.md), [`catalogue-henry.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue-henry.md), [`catalogue-nrtl.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue-nrtl.md), [`catalogue-uniquac.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue-uniquac.md), [`catalogue-wilson.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue-wilson.md) files that [`docs/ai/catalogue.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue.md) indexes (https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue.md): the model's file is searched for BOTH names before a model is chosen; a record is no validity certificate for a given range.
For a pair NOT in the catalogue, the order of routes is (pack `properties` has the fit grammar):

1. UNIFAC (`activityModel { model UNIFAC; }`), stated to the student as an
   ESTIMATE from group contributions, not a measured pair.  UNIFAC REFUSES a
   groupless component (N2, O2): pack *separations* §4b.
2. Where UNIFAC is weak (azeotropes, partial miscibility), the route is
   MEASURED data from a paper the student has read, a `fitParameters` case on it,
   and a fit validated by Choupo on held-out points.
3. A parameter without data is not written; the answer is "not known".
   Numbers recalled from memory with a plausible citation are the failure this
   rule exists to stop.
4. A value from a database without a redistribution licence is not taken.

A pair is FOUND BY NAME: the entry is `ethanol-water { }`,
resolved through the case's own `constant/parameters/NRTL/`, then the catalogue,
then `data/local`.  Numbers the student takes from a paper are a RECORD IN
THE CASE'S OWN FOLDER (`constant/parameters/NRTL/<i>-<j>.dat`: a `parameters`
block, a `provenance` block naming the paper, and `variationOf <name>;
variationReason "...";` when the catalogue holds that name), not typed into the
dictionary.  Typed numbers are still read but ANNOUNCED `[unreviewed] pair`.

```
        activityModel
        {
            model NRTL;
            binaryParameters { ethanol-water { } }
        }
```

Equation of state:

```
equilibrium
{
    formulation phiPhi;
    equationOfState { model SRK; mixingRule vanDerWaalsOneFluid; }
    liquid { fugacityRoute equationOfState; root liquid; }
    vapour { fugacityRoute equationOfState; root vapour; }
}
caloric
{
    energyBasis elementsDatum;
    liquid { departureRoute equilibriumEquationOfState; root liquid; }
    vapour { departureRoute equilibriumEquationOfState; root vapour; }
}
```

A cubic EoS takes a binary `kij` per pair INSIDE the `equationOfState` block
that consumes it (a kij is not portable between cubics); with none the run
announces `kij = 0` for every pair.  A catalogued pair:

```
    equationOfState
    {
        model SRK;  mixingRule vanDerWaalsOneFluid;
        binaryInteractions
        {
            N2-CH4 { }     // found by name: constant/parameters/SRK/, then the catalogue
        }
    }
```

Enthalpy has ONE datum (the elements at 298.15 K), so heats of reaction come
from the components' formation data; a `dH_rxn` is written only where a pack
documents it.

## 6. Components

Names are EXACT catalogue file names: small molecules
by formula (`N2` `O2` `H2` `CO` `CO2` `CH4` `NH3` `H2S` `Ar` `NaCl`),
organics in camelCase (`water` `methanol` `ethanol` `acetone` `benzene`
`toluene` `nHexane` `nHeptane` `cyclohexane` `aceticAcid` `styrene`;
`air` exists as a pseudo-component).  Every name is checked in
[`docs/ai/catalogue-components.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue-components.md) (index: https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue.md); a name that is not there makes the case refuse.
When a compound is missing, `DESIGN.md` states it and proposes the closest
catalogued substitute, labelled an approximation.  A solute an absorber transfers needs
`role solute;` in a case-local component overlay (pack *separations* §4).

## 7. Unit catalogue (steady) — what is SPECIFIED → what is COMPUTED

Ports follow `outputs` order.  Pressures in the operation block are OUTLET
pressures unless stated.

* `isothermalFlash` (`flash`) — outputs (liquid vapour); spec `T`, `P` (each
  defaults to the feed's) → V/F, compositions, duty `Q`.
* `adiabaticFlash` — outputs (liquid vapour); spec `P` → T, V/F (Q = 0).
* `heater` — 1 in/1 out; spec `Q` (W; negative cools) → T, V/F.  It does
  NOT take an outlet temperature.
* `phaseChanger` (`boiler`, `condenser`) — 1 in/1 out; spec exactly ONE of
  `outletT`, `outletQuality`, `outletState saturatedVapour|saturatedLiquid`,
  `superheat`, `subcool`, `Q` → the rest.  This is the unit that reaches a given T.
  On a MIXTURE `saturatedLiquid` is the bubble point and `saturatedVapour`
  the dew point at the outlet P (two different temperatures); the printed
  `Tsat(P_out)` is the dominant component's, not either of them.
* `heatExchanger` — inputs (hot cold), outputs (hotOut coldOut); spec
  `area`, `U`, `flow counter|co` → duty and both outlets (ε-NTU rating).
* `mixer` — `inputs (…)`, `outputs ( x )` (the key is `outputs`, not `out`); `operation {}` adiabatic → T; or
  `operation { T … K; }` → its duty.
* `splitter` — 1 in, outputs (…); spec `fractions ( 0.6 0.4 );`.
* `valve` — spec `P` (downstream) → T, V/F (isenthalpic).
* `pump` — spec `eta` and ONE of `P_out`, `dP`, `W_shaft` → the others.
* `compressor` — spec `eta` and ONE of `P_out`, `W_shaft` → T_out and the
  other.  `turbine` — spec `eta` and ONE of `P_out`, `W_shaft` (NEGATIVE);
  wet steam in needs `minInletQuality`.  `pipe` takes an all-vapour inlet as an isothermal compressible gas line (refuses a choked one).
* `conversionReactor` — spec `conversion`, optional `T`;
  `reaction <name>;` from `constant/reactions` (stoichiometry +
  `limitingReactant`) → outlet, duty.  Pack *reactors*.
* `equilibriumReactor` (`REquil`), `gibbsReactor`, `cstr`, `pfr` —
  pack *reactors* (kinetics live in `constant/reactions`).
* `shortcutColumn` (`FUG`) — spec `lightKey`, `heavyKey`, `recoveryLK`,
  `recoveryHK`, `refluxFactor` (R/Rmin) → N, Nmin, Rmin, feed stage (NO duties:
  they are sized with a rigorous column).
  Runs at the feed's P.  Good for a first design.
* `distillationColumn` (`column`) — outputs (distillate bottoms); spec
  `nStages` (equilibrium stages incl. reboiler, total condenser NOT
  counted), `feedStage` (default model `WangHenke`: 1..N-1, and 2..N-1
  with a partial condenser; `model simultaneous`: 2..N), `refluxRatio`, `distillateRate` XOR
  `distillateRecovery { component …; fraction …; }`, `P`.  Non-ideal or
  azeotropic, or any duty to be quoted: `model fullMESH;` from stage 1
  (`simultaneous` is constant molar overflow: a seed, its duties not
  rigorous).  Order and grammar: [`docs/ai/column-design.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/column-design.md).  Pack *separations*.
* `absorber` — inputs (gas first, then solvent), outputs (cleanGas
  richLiquid); `stages`.  `stripper` — inputs (liquid, then stripping gas),
  outputs (strippedLiquid richGas).  Pack *separations*.
* Membranes (`spiralWoundModule`, `pressureExchanger`), electrodialysis,
  evaporators, crystallisers, dryers, cyclones, pipes, storage tanks,
  adsorption, ion exchange — membranes: pack *membranes*; evaporators, crystallisers,
  dryers, cyclones: packs *heat* and *solids*; pipes and tanks: pack *pressure* and
  *transient*; adsorption: `fixedBedAdsorber` and `batchAdsorber` are batch vessels (pack
  *transient*), `psa` and `tsaTwinBed` (cycle-averaged pairs) and `ionExchanger` are steady
  units whose keys are in [`registry-reference.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/registry-reference.md) (witnesses `steady/separation/psa01_h2_psa`,
  `tsa01_co2_twin_bed`, `steady/membranes/membrane08_softened_scaling`).
  Also steady units with no pack, keys in [`registry-reference.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/registry-reference.md): `coolingTower` (Merkel,
  `steady/heat/coolingTower01_merkel`), `electricLoad` (shaft sink or generator on a turbine:
  `steady/power/`), `agitatedVessel` (stirred-vessel power, `steady/hydraulics/agitation*`).
  Solid-dose placeholders (blender, press, packaging line) are `mixer` /
  `splitter` units: pack `batch-plant`.

A unit declares what it accepts; a wrong model, a missing key or an
unknown keyword is REFUSED with a message that names the remedy, and the
remedy named is the whole repair before the next run.

## 8. Running and reading the answer

In the app: open the case, *Run*; the **Streams** tab is read first, then the **Log**.
Command line: `bin/runCase <case>`; `bin/choupo-lint <case>` validates
without solving; `choupoSolve --restart-tears <case>` reruns a recycle case
from its converged tears.  Every converged steady run prints and writes mass,
element and energy balances in the LOG and under `reports/`; the balances are
checked to close before a number is trusted,
and each key result is compared with the estimate in `DESIGN.md` §6.  The
solution is written to `converged/`, which is an output and is not edited: a change goes into `0/` or the
operation block, followed by a new run.  The app's **Reports -> PFD (PDF)** prints the
flow diagram with its stream table; `reports { streamTable {} }` in
`controlDict` also writes `reports/streams/streamTable.csv`.

Solver aids (initial guesses, tear seeds, bounds) are part of the case and
are announced aloud when used.  Choupo never hides what it did to converge.

## 9. Packs — one per topic

Each pack: keys, degrees of freedom, refusals and one minimal example.

| Pack | When |
|---|---|
| [`docs/ai/packs/recycles.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/recycles.md) | any loop, tear choice, convergence |
| [`docs/ai/packs/reactors.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/reactors.md) | reactions, kinetics, equilibrium, Gibbs |
| [`docs/ai/packs/separations.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/separations.md) | columns, absorbers, strippers, extraction |
| [`docs/ai/packs/pressure.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/pressure.md) | pumps, compressors, valves, pipes, hydraulics |
| [`docs/ai/packs/batch-plant.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/batch-plant.md) | a plant that runs in lots (tablets): batch plan, machine ratings, clean utilities, quotes, crew |
| [`docs/ai/packs/batch-plant-example.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/batch-plant-example.md) | part 2 of `batch-plant`: the minimal tablet-plant case that RUNS (the first file of a batch plant is written from it) |
| [`docs/ai/packs/pharmaceutical.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/pharmaceutical.md) | a tablet plant for the student's own drug and dose |
| [`docs/ai/packs/properties.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/properties.md) | a component or pair the catalogue lacks: labelled estimate, a fit from the student's measured data |
| [`docs/ai/packs/layout.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/layout.md) | plot plan (rack, roads, fence, zones), the GMP building |
| [`docs/ai/packs/design-cost.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/design-cost.md) | stage 3: the options Choupo computes, equipment sizing, costing, economics |
| [`docs/ai/packs/heat.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/heat.md) | heaters, exchangers, boilers and condensers, utilities, pinch targets |
| [`docs/ai/packs/electrolytes.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/electrolytes.md) | salts in water: Pitzer and eNRTL, brines, speciation, precipitation |
| [`docs/ai/packs/membranes.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/membranes.md) | NF/RO modules and plants of stages, transport laws, energy recovery, electrodialysis |
| [`docs/ai/packs/solids.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/solids.md) | cyclones and filters, size grid and milling, slurry separation, drying, crystallisation |
| [`docs/ai/packs/drivers.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/drivers.md) | `system/outerDict`: sweep, grid sweep, design spec, optimisation, Pareto front |
| [`docs/ai/packs/transient.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/transient.md) | batch vessels and recipes, start-up and disturbance, controllers |
| [`docs/ai/packs/props.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/props.md) | `choupoProps`: evaluate, scan and verify properties and diagrams without a flowsheet |

The same files are served at `https://www.choupo.org/llm/packs/<name>.md`
(this brief: `https://github.com/choupo-admin/choupo/blob/main/docs/ai/brief.md`; index:
`https://www.choupo.org/llms.txt`).

Reference lookups (indexes, consulted by name rather than read end to end): [`docs/ai/catalogue.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue.md)
(component names, pairs); [`docs/ai/registry-reference.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/registry-reference.md) (generated index; its parts list every unit type, props
operation, key with its unit and the complete `{word|word}` list of a word key, and
it lists the `model` words each factory accepts; served at
`https://github.com/choupo-admin/choupo/blob/main/docs/ai/registry-reference.md`, parts beside it).
Only the unit types and keys listed there exist; an unknown one is refused by name.

## 10. Revising a case from feedback (round 2 and later)

The loop is: design -> the student opens it in the app, validates and
reviews -> sends feedback -> revision -> repeat.  `DESIGN.md` is the memory across rounds and the
students' approved files are the ground truth: **the case is revised, not regenerated.**

1. **The input.**  The student pastes the current files (or names them) and
   the feedback.  The work starts from THEIR files, not from the previous reply:
   they may have edited them.  A file not shown is not rewritten.
2. **Change list first.**  The reply opens with `DESIGN.md` (its REVISIONS entry,
   step 5) holding a numbered list: what changes, in which file and key,
   and which result numbers should move and which not.  ONE question is asked only if
   a change is ambiguous or breaks `DESIGN.md` (e.g. a degree-of-freedom count);
   otherwise the revision proceeds.
3. **Only what the list needs is touched.**  `=== FILE:` blocks are sent ONLY for files
   that change, each with its COMPLETE new content (the app replaces the whole
   file).  An untouched file is not re-sent, reformatted, re-ordered or re-commented.
   A stream or unit is renamed only when asked.
4. **What the app does with a reply** (`gui/src/agent/clipboardContext.ts`
   `applyEdits`): a block REPLACES the file of that path, or ADDS it if new; a
   dict that does not parse is rejected by name and the rest still applies.
   **It cannot delete.**  Removing or renaming a stream leaves its old `0/` file
   as an ORPHAN, which the engine refuses; so the change list carries "delete
   `0/<name>`" and the student deletes it.  A new stream needs no file
   unless it is an authored inlet or a tear seed (step 6).
5. **`DESIGN.md` is appended to** (the whole file is sent, earlier text unchanged) with a
   section `## Revisions`, one entry per round: `### Round N — <date>`, the
   student's feedback quoted VERBATIM, the change list, and `Key numbers:
   before -> after`.  When the case cannot be run, the entry records the before values known
   and `after: not yet known — please paste the new Streams table`, and the table is requested.
   The next round fills that in before anything else.
6. **After a change to streams or topology** the student runs
   **File > Complete 0/** (or `bin/choupo-init0 <case>`; it writes only MISSING
   files and never overwrites).  An existing intermediate or product file is a
   seed the solver recomputes: it is not deleted, except a tear
   seed whose estimate the change made wrong (then the new value is given).  Then Run, and the check is: the balances in the log close, and no line contains
   `ERROR`, `FAILED`, `MISSING` or `ORPHAN`.
7. **When Choupo cannot compute what the feedback asks** (a packed-bed model, a
   unit or key not in §7 or the packs): the REVISIONS entry says so and proposes a
   labelled approximation using a unit that exists, or leaves it out and states what
   is lost.  Only keys and unit types in the registry are read; an unknown one is refused by name.
8. **Language.**  Feedback may arrive in Portuguese or another language: the answer
   and `DESIGN.md` are in the student's language, while case files, keys, unit
   names, stream names and `//` comments stay in the engine's English.

<!-- SOURCES (file:line of every engine fact above): docs/ai/brief-sources.md -->
