# Dict syntax — the language a Choupo case is written in

Choupo dicts: hierarchical, plain-text, **comma-free** (one statement
per logical entry, terminated by `;`).  Parser lives in
`src/core/Dictionary.{H,cpp}`.  Component-aware tokenizer: `[` and `]`
are treated as word characters (used in unit-bracket dimensions and
in path syntax).

## Top-level structure

A dict file has NO outer braces.  It is a sequence of statements:

```
type        crystalliser;
model       MSMPR;

operation
{
    operatingTemperature  293.15 K;
    volume                  5.0 m3;
}
```

This is a generic dictionary block, not a complete case.  In a case,
`system/flowsheetDict` contains topology and unit operations only.  Material
states are separate files under `0/`; for example `0/feed`:

```
componentMolarFlows
{
    water      85 kmol/h;
    sucrose    15 kmol/h;
}
T    353.15 K;
P    1 bar;
```

## Four primitive constructs

### 1. Scalar / word assignment

```
keyword  value;
```

The value is one token (a number with optional unit, a word, or a
quoted string).  Examples:

```
verbosity    3;                       // integer
T            293.15 K;                // number + named unit
T_init       293.15;                  // raw number (SI; parser stores
                                       // dimensions as expected)
P            [1 -1 -2 0 0]  101325;   // bracket form: M L T Theta N exps
                                       // + raw SI value
fluid        water;                   // word
description  "isothermal flash";      // quoted string
```

### 2. Sub-dictionaries

```
keyword  { statement1; statement2;... }
```

```
operation
{
    refluxRatio    2.5;
    feedStage      6;
    nStages        12;
}
```

### 3. Lists

```
keyword  (v1 v2 v3... );
```

The values are tokens (numbers or words):

```
outputs    ( liquid  vapor );
components (water  ethanol  sucrose );
fractions  ( 0.6  0.4 );
```

### 4. Lists of sub-dicts

```
keyword
(
    {... }
    {... }
...
);
```

Used for collections of structured items (units, reactions, recipe
events, equality targets):

```
units
(
    { name flash01; type isothermalFlash;
      in feed; outputs (liquid vapor );
      operation { T 370 K; P 1 bar; } }

    { name cstr01;  type cstr;
      in vapor;  outputs (product );
      operation { V_R 0.004; }
      reaction isomerization; }
);
```

## Comments

```
// single-line comment to end of line

/* multi-line
   comment */
```

**`#` is NOT a comment character.**  The tokenizer knows only the two forms
above; a pasted `# note` line parses as tokens and errors.  (Until
2026-08-23 this kit's own examples used `#` inline comments -- 203 of them,
converted after the benchmark re-run flagged the inconsistency.)

## FoamFile header (optional, skipped)

A `FoamFile` header at the top is tolerated for compatibility with files
carried over from other tools;
the parser reads and ignores it:

```
FoamFile
{
    version  2.0;
    format   ascii;
    class    dictionary;
    object   flowsheetDict;
}
```

Most Choupo tutorials omit it.  Don't write one unless asked.

## Units on numeric scalars

EVERY numeric scalar in Choupo carries dimensions internally (a 5-int
exponent vector `[M L T Theta N]` for mass / length / time /
temperature / amount).  Three input forms are accepted by the parser
; when in doubt, prefer the **named-unit** form.

### Named units (recommended)

```
P                    1.0 bar;
T                  370.0 K;
F                  100.0 kmol/h;
area                35.0 m2;
volume               5.0 m3;
length               1.0 m;
mu                 1.0e-3 Pa.s;
A_w                1.0e-6 m/s/bar;         // water permeability of a membrane (SW30HR RO)
k_film             5.0e-5 m/s;
W_shaft           10000.0 W;                // or `10 kW`
duty                160.0 kW;
```

Registry of ~90 named units lives in `src/core/Units.cpp`.  Only the
suffixes below are accepted -- anything else is a parse error.  Includes:

- **Pressure:** `Pa`, `kPa`, `MPa`, `bar`, `atm`, `psi`, `mmHg`, `torr`
  (lower-case only).
- **Flow (molar):** `kmol/s`, `kmol/h`, `mol/s`, `mol/h`.
- **Flow (mass):** `kg/s`, `kg/h`, `g/s`, `g/h`, `t/h`.
- **Temperature:** `K`, `degC` (`C`/`Celsius`), `degF` (`F`/`Fahrenheit`)
  -- note: degC/degF are affine, so a difference and an absolute differ;
  use `K` when in doubt.
- **Length:** `m`, `mm`, `um`, `cm`, `km`, `in` (`inch`), `ft`.  (No `nm`.)
- **Area:** `m2`, `cm2`, `mm2`.
- **Volume:** `m3`, `L` (`l`), `mL` (`ml`).
- **Volumetric flow:** `m3/s`, `m3/h`, `m3/d`, `m3/yr` (a year is 365 d),
  `L/s`, `L/h`, `L/min`.
- **Inverse time (a rate of events):** `1/s`, `1/min`, `1/h`, `rpm` (= `1/min`;
  DEV.md 4c C195, C269; a design sheet declares a tablet or pack rate, or an
  atomiser wheel's speed, with them).
- **Time:** `s` (`sec`), `min`, `h` (`hr`), `day`, `yr` (365 d).
- **Mass:** `kg`, `g`, `t` (`ton`/`tonne`).
- **Energy / power:** `J`, `kJ`, `MJ`, `W`, `kW`, `MW_power` (`MW_power`,
  not `MW` -- a bare `MW` would collide with `MPa`'s milli-prefix logic).
- **Heat-transfer coefficient:** `W/m2/K` (the one parseable spelling --
  `^`, `(`, `)` are not word characters, so forms like `W/(m2.K)` never
  survive the tokenizer).  (No `kW/m2/K`.)
- **Mass-transfer coefficient / velocity:** `m/s`, `cm/s`, `mm/s`.
  (No `um/s` -- use `mm/s`, or `m/s` with the numeric value, e.g.
  `5.0e-5 m/s`.)
- **Water permeability:** `m/s/bar`, `m/s/Pa`.
- **Viscosity:** `Pa.s`, `cP`, `mPa.s`.
- **Diffusivity:** `m2/s`, `cm2/s` (the unit of the published tables).
- **Concentration:** `kmol/m3`, `mol/m3`, `mol/L`, `mmol/L`, `M`.
- **Molality:** `mol/kg`, `mmol/kg` (per kg of solvent -- water analyses,
  electrolyte `totals`).
- **Density / mass concentration:** `kg/m3`, `g/cm3`, `g/mL`, `mg/L`, `g/L`,
  `ppm` (= mg/L, the w/v water-analysis convention -- NOT a fraction).
- **Molar mass:** `kg/kmol`, `g/mol`.
- **Molar energy:** `J/mol`, `kJ/mol`, `J/kmol`, `kJ/kmol`, `cal/mol`, `kcal/mol` (the
  thermochemical calorie, 4.184 J -- for a rate law written in calories).
- **Reaction rate** (a `type expression` rate law's value): `kmol/m3/s`, `kmol/m3/h`,
  `mol/m3/s`, `mol/L/s` per reactor volume; `kmol/kg/s`, `kmol/kg/h`, `mol/g/s`,
  `mol/kg/s` per catalyst mass.
- **Molar heat capacity:** `cal/mol/K` (the R a calorie rate law is written with);
  otherwise no parseable named unit (`^`, `(`, `)` are not
  word characters) -- use the bracket form or raw SI (J/mol/K).
- **Dimensionless:** `-`, `%`.

### Bracket form (when no named unit fits)

```
keyword  [M L T Theta N]  value_SI;
```

The value is in canonical SI; the brackets declare its dimensions:

```
A_w   [-1 2 1 0 0]   1.0e-11;     // M^-1 L^2 T^1: kg^-1 m^2 s ≡ m/(Pa·s)
                                  // (= 1.0e-6 m/s/bar, the SW30HR value above)
```

Useful for uncommon dimensions where a named unit would be invented
just for one parameter.

### Raw SI (caller-asserts)

```
keyword  value;          // no unit suffix
```

Accepted: the parser stores the number with **expected dimensions**.
If the caller later does a dim-checked lookup, an inconsistency is
caught.  Avoid this form for clarity; named units are pedagogically
better.

**A few keys are NOT raw SI when bare** -- they were written in a working
unit before the parser converted units, and their bare meaning is kept so no
record moves (DEV.md 4c C454).  For these, writing the unit is accepted and
converted; the bare number is read in the working unit:

| key | where | bare means |
|---|---|---|
| `Pc` | component records, a `vaporPressure {}` block, an estimate's `reference {}` | bar |
| `pressureDesign` | every `designRules {}` in `system/postDict` | bar (gauge) |
| `projectLife`, `depreciableLife`, `constructionPeriod` | `economics {}` in `system/postDict` | years |
| `operatorAnnualHours` | `economics {}` | hours |
| `chargeDensity` | a membrane `poreModel {}`; the `poreTransport` op | mol/m3 (signed) |
| `P_max` | a membrane class record; a module record's `limits {}` | bar |
| `wheelSpeed` | a rotary atomizer | rpm |
| `m`, `from`, `to`, `totalMolality`, `fromMolality`, `toMolality` | the Pitzer, freezing-point and eNRTL ops' molality series and grids; an Olsson record's `handover {}` | mol/kg |
| `phiL` | a Pitzer op's data points | cal/mol |
| `spaceVelocity` | `designRules {}` of a vessel (with its `spaceVelocityBasis`) | 1/h |
| `baffleCutPercent` | a Bell-Delaware `bellDelaware {}` block | per cent |
| `wtAlcohol` | an eNRTL mixed-solvent op's `systems` | wt per cent |
| `targetSize` | a spray dryer's `design {}` | um |
| `TminC`, `TmaxC` | the psychrometric chart | degC (read as a TEMPERATURE when a unit is declared: `TminC 273.15 K;` is 0) |
| `maxAAD` | a validation record's `acceptance {}` (display) | per cent |
| `Q` | a `gibbsReactor` | kJ/kmol (= J/mol); a POWER (`Q -500 kW;`) is REFUSED by its dimensions |

So `Pc 220.64;` and `Pc 220.64 bar;` are the same value, and
`pressureDesign 2;` and `pressureDesign 2 bar;` are too; so are
`wheelSpeed 20000;` and `wheelSpeed 20000 rpm;`, `baffleCutPercent 25;` and
`baffleCutPercent 25 percent;`.

**A temperature DIFFERENCE takes `K` or a bare number, never `C` or `F`.**
`C` and `F` are affine: `10 C` converts to the TEMPERATURE 283.15 K, which is
not a difference of 10 degrees.  So `temperatureApproach`, `superheat`,
`subcool`, `dTmin`, `latentWidth` and `LMTD` refuse an affine word by name;
write `dTmin 10 K;` (a kelvin is a degree Celsius of difference) or
`dTmin 10;`.

### Dim-checked lookup error message

When a downstream `lookupScalar(key, expectedDims)` sees a mismatch,
the error is crystal-clear:

```
ERROR: Dictionary 'feed' ():
  parameter 'P' expected dimensions [1 -1 -2 0 0] (Pa)
  but the dict declared [1 0 0 0 0] (kg).  Check the unit
  suffix on this entry.
```

## `$variables` — live references

A top-level `variables {... }` block in any dict lets you reference
its entries from anywhere else in the same root dict (via `$name`):

```
variables { A 100; F_steam 5000 kg/h; }

units
(
    { name effect1; type evaporator;
      in feed; outputs (concentrated vapor );
      operation { area $A m2;... } }

    { name effect2; type evaporator;
      in concentrated; outputs (... );
      operation { area $A m2;... } }   // SAME $A
)
```

`$A` is resolved at LOOKUP TIME — so an outer driver
(`DesignSpec`, `SweepDriver`) that mutates `$variables.A` at runtime
sees the change reflected in every reader on the next call.  This is
how a 2-D DesignSpec problem reduces to two scalars (`$A` + `$F_steam`).

**A reference may be an element of a scalar list** (C767):
`fractions ( $f_HP $f_PX );` or `( 0.3 $f_PX 1e-3 )`.  Such a list is kept
as the words it was written in and `lookupList` resolves each `$name` through
the same resolver as a scalar reference (`Dictionary::resolveReference_`),
live, so a driver's write to `variables.f_PX` is seen on the next lookup.  An
undeclared name in a list is refused naming the entry and the variable; a
list with no `$` parses exactly as before, and a word list with no `$` is
still not a scalar list.  Witness: `test/c767_list_reference_check.cpp`.

References inherit the variable's declared dimensions — the
dim-check upstream still works through the indirection.

**A unit or sector FOLDER reaches the plant's variables.**  In a sectored
case a member that lives in its own folder (`<case>/CONVERTER/Bed1/system/flowsheetDict`)
and declares no `variables {}` of its own resolves its `$name` references
against the enclosing level's block — through a sector that declares none,
the plant's — and the binding is live,
so a DesignSpec at the plant can manipulate a value written in a unit folder
(`V_R $V_Bed1;` in the folder, `V_Bed1 8.72 m3;` in the plant's
`variables {}`; see `tutorials/plant/ammoniaPEQ03_basicDesign`).  A response
of a unit inside a sector is written with its whole name, `CONVERTER.Bed1.T_out`
(the driver tries each dot against the run's own units and streams).  A member that
declares its own block keeps it, and a name it shares with an enclosing level
is REFUSED: the driver would write one and the unit would read the other.  A
folder run alone (no `controlDict` of its own) resolves against the nearest
ancestor flowsheetDict that declares the block, and says which.

## Computed `$variables`

For post-processing arithmetic, a variable can be a `compute`
expression evaluated against the simulation result:

```
variables
{
    Q_total       { compute "effect1.duty + effect2.duty + effect3.duty"; unit kW; }
    water_evap    { compute "effect1.F_vap_mass + effect2.F_vap_mass + effect3.F_vap_mass"; unit kg/h; }
    economy       { compute "water_evap / effect1.F_steam"; }
}
```

The evaluator (`src/core/ExprEval.{H,cpp}`) supports `+ − * /`,
parentheses, unary sign, numbers, and identifiers.  Identifiers
resolve as `<unit>.<kpi>`, `<stream>.<field>`, an earlier computed
var, or a plain input `$variable`.  Values land in
`reports/computed/values.csv` and in the JSON result.

## Path syntax (programmatic access)

When an outer driver mutates a value, it uses dot-and-bracket
notation:

```
units[0].operation.refluxRatio       // the first unit's reflux
reactions.myRxn.kinetics.A           // an Arrhenius prefactor
variables.A                          // a top-level $variable
streams.feed.F                       // a feed flow
```

A reaction sub-dict carries its `kinetics { … }` (`Arrhenius`, `LHHW`, or `type
expression;` -- the rate law written in the dict as a formula over named parameters,
every number with its unit; see `unit-ops.md`); the **heat of
reaction is computed from the species' `standardThermochemistry`** (the one enthalpy base),
not from the dict.  An optional `dH_rxn <J/mol>;` (negative = exothermic) is an
**announced override**, honoured only when a reacting species lacks
`standardThermochemistry` (toy / lumped components); the steady reactors ignore it and
cross-check it against the formation value when both are present (see
`energy.md`).  A measured heat goes in `heatOfReaction { value <kJ/mol>; T <K>;
phase liquid|gas; method calorimetry|vantHoff; source "..."; reason "..."; }`
(all six required, never together with `dH_rxn`): compared with the computed one
and reported, not applied; refused where the heat decides the temperature of a
steady reactor (`energy.md`).

This is the language `Dictionary::setScalarAtPath(path, v)` reads.
End-users don't write this in dict files; outer drivers do, on their
behalf.

## Reserved keywords inside a unit-op entry

Inside a `{... }` block representing one unit operation (in a `units
(...)` list), some keys are special and MUST appear in this slot
ordering:

| Position | Key | Required? | Meaning |
|---|---|---|---|
| 1 | `name`      | yes | instance name -- referenced by `in:`/`outputs:` of other units |
| 2 | `type`      | yes | unit op type (`isothermalFlash`, `cstr`, `crystalliser`,...) |
| 3 | `model`     | opt | sub-model selector (cyclone `Lapple`, distillation `WangHenke`/`simultaneous`, gibbs `directMin`, crystalliser `MSMPR`,...) |
| 4 | `in`        | one-of | single input stream name |
| 4 | `inputs`    | one-of | list of input stream names |
| 5 | `outputs`   | yes | list of output stream names |
| 6 | `operation` | yes | sub-dict of operating parameters (the numeric knobs) |
| 7+ | `reaction` / `crystallisation` / `dryingCurve` | opt | reference to a constant/<lib>/<name> block |
| 7+ | `thermo`    | opt | `thermo <name>;` selects a named variant of `constant/thermoPhysPropDict`; an inline `thermo { ... }` in a unit is refused by name (C402) |

`name` and `type` are mandatory; the rest depend on the unit.  See
`unit-ops.md` for per-op required fields.

## How `inputs` and `outputs` map to streams — the ONE rule that bites

Inputs and outputs are identified by **two DIFFERENT mechanisms**.  This is the
single most common source of "why is my product mislabelled?" — learn it once.

* **Inputs — by NAME.**  `in feed;` or `inputs ( hot cold );` name the streams the
  unit CONSUMES.  Which physical role each plays is either the unit's own
  convention (a `heatExchanger` reads `tubeStream` to say which named inlet is in
  the tubes; a `distillationColumn` reads a `feeds ( { stream feed1; stage 10; }
  ... )` block to place each named feed at a stage) or, for a two-inlet unit with a
  symmetric role, positional.  The point: an input is wired by the name you gave it.
  `feed F1;`, `composition { }` and `inputStreams ( );` inside a unit's block are not wires: the run refuses
  them by name and prints the spelling to use.

* **Outputs — by POSITION.**  `outputs ( a b c )` does NOT match by name.  Every
  unit produces its streams in a **FIXED internal order** (its `producedStreams()`),
  and `outputs[k]` simply **RENAMES** `producedStreams()[k]` to your label.  The
  engine does literally this:

  ```cpp
  for (k = 0; k < outputs.size(); ++k) { s = produced[k]; s.name = outputs[k]; }
  ```

  So the ORDER of your `outputs` list must match the unit's emission order:

  | unit | `producedStreams()` order |
  |---|---|
  | `isothermalFlash` / `flash` (VL) | **`liquid`, `vapor`** |
  | `isothermalFlash` in LL mode (the decanter) | `liquid_alpha`, `liquid_beta` |
  | `isothermalFlash` in VLLE mode | `vapor`, `liquid_alpha`, `liquid_beta` — note the vapour moves FIRST here |
  | `extractor` | `extract`, `raffinate` |
  | `crystalliser` | `crystals`, `motherLiquor` |
  | `cyclone` | `cleanGas`, `capturedSolids` |
  | `distillationColumn` | `distillate`, `bottoms`, then side draws by **ascending stage** (on one stage: liquid draw before vapour draw) |

  This table was WRONG once — until 2026-08-23 the flash row said `vapor,
  liquid`, and two independent LLM-authored cases shipped with exit 0 and the
  phase labels silently swapped (the vf column of the run's own stream table
  is what exposed it).  Each row above is now transcribed from the emitting
  code itself.  If a run's `vf` disagrees with your label, trust the vf and
  swap your `outputs` — and please report the row.

  Example — a 4-way column `outputs ( distillate bottoms drawC4 drawC5 )` with
  side draws declared at stage 13 then 23: `drawC4` (position 2) binds to the
  stage-13 draw, `drawC5` (position 3) to the stage-23 draw.  Swap the two names
  and the labels stick to the WRONG physical stream — **the engine does not warn**
  (the counts still match).  The only guard is arity: declaring MORE names than the
  unit produces is a loud error (`produced N streams but M names declared`); you may
  declare FEWER (a trailing product you don't wire is dropped).

Rule of thumb: to know a unit's output order, read its `producedStreams()` in the
source (glass-box) or the per-op entry in `unit-ops.md`.  Never assume the name you
wrote selects the stream — position does.

## `isothermalFlash` `operation { certifyLiquids no; }` (the proof is the default for LL and VLLE, C655)

For `phaseSet LL` and `VLLE` the flash PROVES its published liquids by
default: the stability certifier bounds the tangent-plane distance on every
box of the composition simplex, at the flash's own T and P, with the
liquid phase's own activity model, on the components present, and with the
flash's own decision threshold (eps = 1e-3) and a budget of 200000 boxes.
`PROVEN STABLE`: published, one line at verbosity >= 2.  `UNDECIDED` (the
budget is spent; four- and five-component liquids measured so far are proven
inside it): published, a NOTE.
`NOT CERTIFIABLE` (an activity model with no interval enclosure -- NRTL and
UNIQUAC have one --, an equation-of-state liquid, a reactive package): published, one
line saying why.  `UNSTABLE`: the search restarts from the certificate's
composition on the stability-driven route (announced; at most two rounds) and
the new answer is certified again; still unstable, the run stops, not
converged (exit 2), naming the composition below the threshold.  Every verdict is "proven for the model
and parameters as stored, at (T, P)", not about the real mixture.  The
marginal band of the search (tm between -1e-3 and -1e-8) is announced by the
search, not proven.  Not run for `phaseSet VL`, nor inside a column, an
extractor or a scan.  `no`: the unproven answer, output byte-identical to
before C655.  `yes`: the default plus the older per-liquid block (C550 S2c).
Any other word is an error.  Theory: `sec:stability-certificate`.

## `isothermalFlash` model slot: `nonsmooth` (vapour-liquid, opt-in, C550 S5)

`model nonsmooth;` (needs `phaseSet VL;`, the default) solves the inner
Rachford-Rice equation in the nonsmooth form `mid{a, -g(a), a-1} = 0`
(Watson 2018, eq. 4.26): one equation for subcooled (a = 0), two-phase and
superheated (a = 1), by a semismooth Newton.  Same regime and the same numbers
as the default to the flash tolerance; refused with a reactive package, with
`LL`/`VLLE`.  Theory: `sec:flash-nonsmooth`.

## `distillationColumn` `operation { certifyLiquids yes; }` (opt-in, information only)

Column half of the same certificate.  After an accepted solve, on the printed pass, each
stage's published liquid (the two liquids `xI_`/`xII_` of a split stage under
`liquidPhases two;`, the stage `x` otherwise) is handed to the stability certifier at that
stage's own T and the column P, and a table headed `proven (model, T, P)` is printed, one
line per stage, with the count line (stages proven / unstable / undecided / not
certifiable), the box count, eps and the certificate's own time.  The profile gains the
numeric column `proven` (1 proven stable, 0 undecided, -1 unstable, -2 not certifiable;
the worst of a split stage's two liquids) and the KPIs `stagesProven`,
`stagesCertUnstable`, `stagesUndecided`, `stagesNotCertifiable`.  A stage whose model has
no interval enclosure (UNIQUAC, ideal, NRTL with ternary terms), a zero component or a
reactive package is NOT CERTIFIABLE, by name, never an error.  "Proven" is a statement
about the model's Gibbs surface as stored, not about the column.  The phase policy never
reads it; answer and exit code are what they are without the key; absent or `no`: output
byte-identical.  Cost: seconds on a 40-stage NRTL column (a stage costs ~0.1 s).
Theory: `sec:stability-certificate`.

## `isothermalFlash` model slot: `tpdNewton` (liquid-liquid and VLLE, the DEFAULT since C550 S3c)

With `phaseSet LL;` or `VLLE;` the flash's default machine is `model
tpdNewton;` (implied; the word stays accepted).  `model gibbsMinimisation;`
selects the earlier machine, a multi-start Nelder-Mead minimisation of the
Gibbs energy, verified afterwards, for teaching and comparison.  The default
runs the stability-driven route first: the second-order tangent-plane test names the incipient phase,
Rachford-Rice and successive substitution place the split, the
equal-activity Newton solves it (with the liquids' analytic d ln gamma / d n
when the activity model has them, forward differences otherwise), and the
usual verification judges it.  The Nelder-Mead minimisation runs only when
that route gives no split below the feed, and the run says so.  Refused with
`phaseSet VL`.  A case that does not write the word takes this route (C550
S3c); `model gibbsMinimisation;` restores the earlier route byte for byte.
Theory: `sec:ll-stability-driven`.

With `phaseSet VLLE;` the default runs a stability-driven phase addition
INSTEAD of the multi-start three-phase search: (LL first) tangent-plane test
of the feed as one liquid -> liquid-liquid split from the negative-tm trial
-> the vapour as trial phase over the pair -> the three phase fractions at
those K-values -> the three-phase Newton below -> verification (inside the
search's box, G below the feed's and not above the two-phase state's, alpha
liquid not unstable); if that does not hold, (VL first) VL flash of the feed
-> tangent-plane test of its liquid -> that liquid split in two -> Newton ->
verification.  When neither route verifies the multi-start search runs as
before, announced with both reasons (`NOTE: VLLE flash (model tpdNewton): the
stability-driven phase addition did not verify (...)`); expect that on a
binary and on a feed whose answer is not three phases.  At `verbosity 4` the
line `[flash] VLLE sequence work:` itemises the sequence's property calls.
Theory: `sec:vlle-phase-addition`.

When the search does run, its polish (five tight Nelder-Mead restarts of the
best start) is replaced
by an equal-fugacity Newton at the fixed set (V, L_alpha, L_beta): unknowns
the mole numbers of each condensable in the vapour and the alpha liquid,
equations mu_V = mu_beta and mu_alpha = mu_beta, Jacobian the Hessian of G/RT
(analytic d ln gamma / d n where the model has it, ideal-gas vapour exact,
forward differences otherwise), steps halved until the residual falls and G
does not rise.  Accepted only if converged (1e-12), inside the search's box
and not above the best start; otherwise the five restarts run, announced
(`NOTE: VLLE flash (model tpdNewton): ... not accepted (...)`).  A binary has
no isolated three-phase state at a free (T, P): expect the fall-back there.
The LL re-solves the VLLE flash hands over to (vapour below 1 %) take the
stability-driven route above.  At `verbosity 4` the line
`[flash] VLLE work:` gives search and polish evaluations apart.
Theory: `sec:vlle-polish-newton`.

## `heatExchanger` model slot: `epsNTU` (default) vs `geometry`

The two-stream `heatExchanger` accepts a `model` selector (the slot right
after `type`):

* **`model epsNTU;`** (the default — omit `model` entirely): the classic
  RATING form.  `operation` supplies `area` and `U` directly; the duty Q and
  the outlet temperatures are RESULTS (eps-NTU).

  ```
  {
      name hx; type heatExchanger;          // model epsNTU is the default
      inputs ( hot cold ); outputs ( hotOut coldOut );
      operation { area 10 m2; U 500 W/m2/K; flow counter; }
  }
  ```

* **`model geometry;`**: U and area are **COMPUTED** from the tube-bundle
  geometry + per-side convective correlations, then fed into the *same*
  unchanged eps-NTU duty.  `operation` then carries:

  | key | req? | meaning |
  |---|---|---|
  | `flow`        | opt | `counter` (default) / `co` |
  | `tubeStream`  | **yes** | which named inlet is inside the tubes (must match an `inputs` name) |
  | `geometry {}` | **yes** | the bundle dimensions (below) |
  | `tubeSide  { model ...; }` | opt | tube correlation, default `Gnielinski` |
  | `shellSide { model ...; }` | opt | shell correlation, default `Kern` |

  The `geometry {}` block:

  ```
  geometry
  {
      tubeID         0.016 m;       // tube inside diameter
      tubeOD         0.019 m;       // tube outside diameter (> tubeID)
      tubeLength     4.88  m;
      nTubes         160;
      passes         1;             // tube passes (default 1)
      shellID        0.387 m;
      baffleSpacing  0.305 m;
      tubePitch      0.025 m;       // centre-to-centre (> tubeOD)
      wallK          50;            // wall k [W/(m.K)]  -- OR:
      // wallMaterial carbonSteel;  // pull k from the material catalogue
  }
  ```

  Correlations available in `tubeSide`/`shellSide`: `DittusBoelter`,
  `Gnielinski` (tube-side default), `Kern` (shell-side default).  Each prints
  Re, Pr, Nu, h, its validity tick/WARN; the unit then prints the
  R_inner/R_wall/R_outer split with the controlling resistance named, and U
  + area as RESULTS.  Supply `wallK` **or** `wallMaterial`, never spec `U`/
  `area` in geometry mode (they are outputs).

### `phaseChanger` `outletState` on a MIXTURE — the bubble and the dew point

On a mixture `outletState saturatedLiquid;` (or `outletQuality 0;`) lands the
outlet on the mixture's **bubble point** at the outlet pressure and
`saturatedVapour;` (or `outletQuality 1;`) on its **dew point** — two different
temperatures, the dome has a width.  Both are solved by the package's own
bubble/dew solvers and checked against the unit's flash; if the point cannot be
found the unit refuses by name.  The liquid is therefore HEATED to its bubble
point from a cold feed (Q > 0).  Witness: `phasechange02_saturated_mixture`.
A pure fluid is saturated at one temperature, as before.

### `phaseChanger` (condenser) `model geometry;` — film-condensation HTC

The dome-crossing `phaseChanger` (aliases `condenser` / `boiler`) has a
SEVENTH resolution alongside its six outlet-coordinate specs
(`Q | outletState | outletQuality | superheat | subcool | outletT`): with
`model geometry;` the **duty EMERGES** from the condensing film, the wall and a
coolant, instead of being specified.  A **Nusselt (1916) laminar film**
coefficient is computed on the surface, the wall conducts, and the coolant
film carries the heat away; because the film coefficient itself depends on the
driving `dT_film = Tsat − T_wall`, the unit solves a 1-D energy balance at the
wall (`q_cond == q_cool`, the wall temperature the unknown — a bracketed Newton
in `(T_cool, Tsat)`), then `Q = h_cond · A · dT_film` and the outlet is the
dome-flash at that duty.  A `coolant {}` block selects the **condensation**
branch (below); a `boiling {}` block selects the **pool-boiling** branch
(further below).

`operation` then carries three blocks:

```
operation
{
    geometry
    {
        orientation   horizontalTube;   // horizontalTube | verticalPlate | verticalTube
        tubeOD        0.025 m;           // outside diameter (horiz: also the char length)
        tubeID        0.021 m;           // inside diameter  (or `wallThickness`)
        tubeL         2.0   m;           // tube length (vertical: use `charLength`/height)
        nTubes        24;
        wall          carbonSteel;       // -> k from the material catalogue  -- OR:
        // wallK       50;               // wall k [W/(m.K)] directly
        // plateWidth  1.0 m;            // (verticalPlate only, default 1 m)
    }
    condensation { model NusseltFilm; }  // the only v1 model
    coolant      { T_in 300 K;  h 8000 W/m2/K; }   // cold-side T + film coeff
}
```

Char length is the tube **diameter** for `horizontalTube` (coefficient 0.729)
and the **height** (`charLength`/`tubeL`) for vertical surfaces (coefficient
0.943).  The film properties (rho_l, mu_l, lambda_l, cp_l) are evaluated at the
film temperature T_f = (Tsat+T_wall)/2; `h_fg` and rho_v at Tsat; everything
on the case thermo package (IF97 for water).  The mandatory SEE prints Tsat,
h_fg, the per-iteration wall-T trace, the film h + Re_film + regime (WARN if
the laminar bound binds — wavy/turbulent is v2, never silently clamped), the
coolant side, the three resistances (film / wall / coolant) + which controls,
and the duty as a RESULT with a U·A·ΔT cross-check.  Reference: Nusselt (1916);
Incropera & DeWitt, *Fundamentals of Heat and Mass Transfer*, Ch. 10
(Ex. 10.3 vertical plate, Ex. 10.4 horizontal tube).  Tutorial:
`steady/heat/condenser01_film_nusselt`.

### `phaseChanger` (boiler) `model geometry;` — nucleate pool boiling

Swap the `coolant {}` block for a `boiling {}` + `heatingMedium {}` pair and
the *same* `model geometry;` resolution drives a **pool reboiler**: the duty
EMERGES from the **Rohsenow (1952) nucleate-boiling flux** on a heated surface,
with the **Zuber (1959) critical heat flux (CHF)** as the design ceiling.
Because the nucleate flux is the **cube** of the wall superheat
`dT_excess = T_surface − Tsat`, the unit solves a 1-D energy balance at the
surface (`q_boil == q_heat`, the surface temperature the unknown — a bracketed,
step-capped Newton in `(Tsat, T_medium)`, monotone increasing), then
`Q = q″ · A` and the outlet is the dome-flash at that duty.

```
operation
{
    geometry
    {
        orientation   horizontalTube;   // horizontalTube | verticalPlate | verticalTube
        tubeOD        0.025 m;
        tubeID        0.021 m;           // (or wallThickness)
        tubeL         2.0   m;
        nTubes        8;
        wallK         400;               // copper k [W/(m.K)]  (or `wall <material>;`)
    }
    boiling
    {
        model     Rohsenow;              // nucleate pool boiling (the only v1 model)
        Csf       0.013;                 // surface-fluid constant -- NO DEFAULT
        s         1.0;                   // Prandtl exponent: 1.0 water / 1.7 others
        citation  "Incropera & DeWitt Tab 10.1, water-copper polished";  // MANDATORY
    }
    heatingMedium { T_in 393 K;  h 8000 W/m2/K; }   // hot-side T + film coeff
}
```

**HONESTY-AS-STRUCTURE — the binding rule of the boiling path.** The nucleate
flux is **±100 % uncertain**: `C_sf` is surface-FINISH lab data (polish,
oxidation, wetting), not a fluid property. So the boiling path **refuses to
default**:

* **`Csf` has NO default and NO catalogue in v1** — omit it and the run
  REFUSES (with the remedy + an example value).
* **`citation` is MANDATORY** — omit it and the run REFUSES. The provenance of
  a ±100 % number must be stated.
* The result **carries the `[q/2, 2q]` scatter band** (a ±25 % move in `C_sf`,
  cubed). The indicative flux is never read as a reliable number.
* The **RELIABLE** figure is the Zuber CHF ceiling, printed **FIRST**. A design
  whose flux exceeds CHF is **HARD-REFUSED (burnout)** — a pool boiler cannot
  operate above the critical heat flux; the refusal states by how much and what
  to reduce (dT_excess, area, or heating-medium T).

Boiling film properties (`mu_l`, `lambda_l`, `cp_l`, `rho_l`, `rho_v`, `h_fg`,
`sigma`) are evaluated at `Tsat` on the case thermo package (IF97 for water,
incl. `sigma` via IAPWS R1-76). The mandatory SEE leads with the CHF ceiling,
spells out the wall superheat `dT_excess` (never reusing the condensation
`dT_film` label), calls out the cube, prints the scatter band, the per-iteration
surface-T trace, and `q/q_CHF` with a `SAFE`/`BURNOUT` tag. References: Rohsenow
(1952); Zuber (1959); Incropera & DeWitt, *Fundamentals of Heat and Mass
Transfer*, Ch. 10 (Table 10.1 `C_sf`, the nucleate worked example, the CHF
anchor). Tutorial: `steady/heat/reboiler_water_copper`. **Not in v1:** film
boiling (Bromley), flow boiling (Chen), any `C_sf` default or catalogue.

## The `thermoPhysPropDict` record grammar

`constant/thermoPhysPropDict` is a typed RECORD — the file IS the case's
whole thermophysical system, inline and self-contained (there is no selector
into a shared catalogue; each case carries its own declaration).  The record
keys:

```
recordType     thermophysicalPropertySystem;   // typed record marker
schemaVersion  1;                               // the one stamp of every record type; a 2 (releases
                                                // up to Choupo-2608) still runs and is announced once

components     ( water CO2 );

equilibrium
{
    formulation diluteSolution;     // the VLE world: gammaPhi |
                                    //   diluteSolution | phiPhi |
                                    //   electrolyteGammaPhi
    liquid
    {
        solvent { component water;   standardState pureLiquid; }
        solutes { components ( CO2 ); standardState infiniteDilution;
                  solutionModel henryDilute;
                  binaryParameters                     // optional: a pair is
                  {                                    //   found BY NAME (case
                      CO2-water { }                    //   folder, catalogue,
                  } }                                  //   local); refused if none holds it
    }
    vapour { fugacityModel idealGas; }
}

// caloric {} (energy routes) and transport {} (mu/k/D/sigma) are the other
// top-level slots — see thermo.md for every formulation's shape.
```

Semantics, worked examples and the four-formulations table:
[`thermo.md`](thermo.md) → "The formulations".

## Named variants and the per-unit `thermo` selection (C398)

A case declares its properties in ONE file, `constant/thermoPhysPropDict`.
Its blocks are the case's system; it may add `variants {}`, named variants
that state ONLY what differs and derive DIRECTLY from the file's own system
(never from another variant):

```
// constant/thermoPhysPropDict
transport
{
    liquid    { viscosity      { model Andrade;   } }
    interface { surfaceTension { model BrockBird; } }
}
variants
{
    vogelLaw { transport { liquid { viscosity { model Vogel; } } } }
}

// system/flowsheetDict -- a unit selects it by name
{ name line; type pipe; thermo vogelLaw; in feed; outputs ( delivered ); operation { ... } }

// system/propsDict -- a property check selects the same one
{ name muVariant; type propertyPoint; thermo vogelLaw;
  state { T 300 K; P 3 bar; composition { ethanol 0.2; water 0.8; } }
  properties ( viscosity_liquid surface_tension ); }
```

Rules (refused by name otherwise): a variant names no other (`thermo`,
`inherits`, `derivedFrom`, `base`, `from` inside a variant), carries no
`components`, `chemistry` or `volumetric` (the last until slice (c)); an
unknown name lists the declared variants.  A variant nobody selects is
ANNOUNCED by the unread-key audit, not refused.  THE ATOM inside
`transport` is the property block: the variant above replaces
`transport.liquid.viscosity` and keeps the surface tension.  A sector's own
dictionary may hold its own variants; a unit in a sector resolves the name
against its sector's file.  Witness:
`tutorials/steady/thermo/variants01_ethanol_water_line`.

A unit's own property world is ALWAYS a named variant -- e.g. a real gas for
one unit only (components stay global):

```
// constant/thermoPhysPropDict
variants { srkVapour { equilibrium { vapour { fugacityModel SRK; } } } }

// system/flowsheetDict
{ name turbine; type turbine;  in feed;  outputs ( expanded );
  operation { W_shaft -3 kW; eta 0.8; }
  thermo    srkVapour; }                        // real gas here only
```

The old inline form, `thermo { equilibrium { ... } }` written inside the unit,
is REFUSED by name (DEV.md 4c C402) with these lines to write: move the body of
the block into `variants { <name> { ... } }` and select it with `thermo <name>;`.
A unit inside a sector declares the variant in the SECTOR's own
`constant/thermoPhysPropDict` (variants are not inherited).  A property
operation in `propsDict` keeps its own inline `thermo { }`, the props bench's
grammar.

**A part of a unit on its own variant.**  One sub-block reads the same word
today, the overhead decanter of a distillation column:

```
condenser { type decanter; T 313.15 K; reflux organic; thermo tieLines; }
```

The variant (declared under `variants { }` like any other; an inline block is
refused) decides the decanter's liquid-liquid split ONLY: its seed, its
equal-activity rows, its closure, the stability test of the distillate.  The
stages and EVERY enthalpy stay on the column's package, so no stream is priced
on the variant and there is no model boundary and no `H` step (the resolved
view says "used INSIDE a unit only").  The variant must list the column's
components in the same order.  `thermo` in a `condenser` that is not
`type decanter`, or in a sub-block of any unit that reads no package for it,
is refused by name before any package is built.  Witness:
`column26c_butanol_water_decanter_thermo`.

A stream crossing from a unit with model X into one with model Y is
**re-interpreted at the boundary**: (T,P,z) are held and each unit recomputes
its own enthalpy, so `H` STEPS at the boundary — visibly, in the printed
enthalpy.  That step is the two models disagreeing on `H(T,P,z)`; it is
information, not a bug.  `H` is the conserved truth, `T` is the
model-dependent readout — the solver never silently nudges `T` to paper over
the step.  Default is ONE consistent global model; the override is a
deliberate advanced act.  See [`energy.md`](energy.md) §7 (model boundaries).

Per-UNIT thermo is the fifth legal axis of the ratified heterogeneous-thermo
grammar — models per PHASE, conventions per GROUP, correlations per
COMPONENT, parameters per PAIR, **packages per UNIT** — and the model
boundary it creates is auditable (the opt-in model-boundary AUDIT prints
`ΔH = H_down − H_up` at fixed (T,P,z) into the first-law ledger).

## Pinning the phase of an inlet — `vaporFraction` and `phase`

**The phase is normally a CONSEQUENCE, not a declaration.**  A stream of known
composition is fixed by exactly two variables (Duhem's theorem): give `(T, P, z)`
and the phase (vf) is determined — you read it off, you don't type it.  Declaring
`T`, `P` AND `vaporFraction` together on a MIXTURE is over-specification (three
numbers on a two-variable state) and the reader **REFUSES** it by name (since
2026-10-03; the message quotes the three values and the two remedies).  Declare
`(T, P, z)`; the engine resolves the unpinned stream at its own state and the
stream table and result JSON show that `vf`.

**When you DO pin the phase** (the two legitimate cases — never a decorative
`vaporFraction 1`):

* `phase gas;` (or `phase liquid;`) — a **phase-intent boundary**: "this feed enters
  as a gas".  Needed when the cheap screen cannot recover the phase — Choupo marks a
  stream a permanent gas only when `T` exceeds *every* present component's critical
  temperature `Tc` (Vítor's rule: you can only speak of *vapour* below `Tc`).  A gas
  mixture holding a sub-critical species — steam in a water-gas-shift feed, `T` below
  water's `Tc` — is all-vapour but the screen can't prove it, so you say `phase gas;`.
  A declared phase is honoured, never re-solved (R-E2), and priced as declared
  -- except that a PURE stream on a `pureFluids` formulation whose (T, P) lie
  more than 1e-6 of p_sat(T) across the line from its declared phase is
  refused by name (see pitfalls.md).
  `vaporFraction 0;` or `1;` on a mixture is refused naming this spelling.
* `vaporFraction 0.25;` — a **two-phase split**, for a PURE component only: on its
  saturation curve `T` and `P` are *not* independent, so the split is a genuine
  free variable there (wet steam, a partly condensed pure vapour).  For a mixture
  `(T, P)` between bubble and dew fix the split, and the line is refused.  If the
  quality is what you know, the state is `(P, q)` or `(T, q)` and the other
  variable must be solved — which the engine does not do today; declare the `T`
  at which the `(T, P)` flash gives your `q`.

The reader stores only these pins; the *permanent-gas* case (hot air, combustion gas)
carries **nothing** — the engine's `Tc` screen recovers `vf = 1` on its own.

The two pins are keys of the stream's own `0/<stream>` file, beside the material
block:

```
// 0/chest1
componentMolarFlows { water 277.6 kmol/h; }
T               393.36 K;
P               200 kPa;
phase           gas;                  // saturated-vapour supply, declared
category        LP_steam_200kPa;      // for utility aggregation
```

**There is no `state <word>;` key on a stream, and no `vf` spelling.**  A
`state saturatedVapour;` spec (with its parse-time Antoine inversion) and the
short spelling `vf` were both readers of the **retired** `flowsheetDict
streams {}` block; that block is refused loudly since the stream-state
migration of 2026-07-10, and its two solvers (`invertPsat`,
`solveStateForVf`) were deleted with it — one home, no dual reader.  Write
the saturation temperature you mean, or let a `phaseChanger` produce it.  The
four words `saturatedVapour` / `saturatedLiquid` / `subcooledLiquid` /
`superheatedVapour` are still live, but as `phaseChanger`'s **`outletState`**
— a unit-operation specification, not a stream one.  (Should a saturated-state
inlet spec ever return, it returns through the `0/` grammar, where the code is
not that code.)

## Stream `category` for utility aggregation

A `0/<stream>` file may carry `category <word>;`.  At end of solve, the
simulator sums F (kmol/s) and mass flow (kg/s) by category and emits
the totals on `SimulationResult.utilities` + `reports/utilities/consumption.csv`
— so a triple-effect cascade reports total `LP_steam_170kPa` even
though three different stream names feed the three chests.

## `utility <name>;` — the catalogue is read by a unit PORT, not by a stream

`data/standards/utilities/<name>.dat` carries a service's `components`,
`state`, `P`, `T_in`, `T_out`, `dutyPerKg` (J/kg delivered) and `cost`
(€/GJ).  **Nine** utilities ship: `steamLP` / `steamMP` / `steamHP`,
`coolingWater`, `chilledWater`, `dowthermA`, `hitecSalt`,
`refrigerationPG`, `electricity` (`ls data/standards/utilities/` is the
authority — this list is a convenience, not a second home for the count).

The key is declared **on a unit's port**, where it says which service pays
for that port's duty; the allocation report and the costing chain read it
there.  It is **not** a stream key and it expands no stream fields — a
utility loop is written as ordinary streams in `0/`, with `category` tying
them to the service.  See `tutorials/steady/utilities/utility01_dowtherm_preheat`
for the worked shape.

## `utilities ( ... )` — declaring a CIRCUIT in the flowsheetDict

A top-level block beside `units ( ... )`, one entry per auxiliary circuit:

```
utilities
(
    { name CW1; service coolingWater; supply cw; return cwOut;
      note "closed cooling-water circuit"; }     // `note` is OPTIONAL
);
```

It declares that `cw`/`cwOut` are the two ends of a circuit that serves the
plant without transferring matter across the process boundary — so the
plant-level material SUMMARY can be presented on process matter beside the
total.  It is TOPOLOGY (which edges form the circuit), which is why it is here
and not in `0/<stream>`.  The full contract, the refusals and what it does NOT
change are in [`case-layout.md`](case-layout.md).

**How it differs from `category`, above.**  They answer two questions and
neither replaces the other: `category` is an AGGREGATION LABEL on a stream's
state file — *how much of this service does the plant draw?*, summed into
`reports/utilities/consumption.csv` — while a `utilities` entry is a
declaration about the plant's BOUNDARY — *does this pair carry process matter
in or out?*.  A case may carry both; `category` on its own changes no balance,
and a `utilities` entry on its own does not aggregate a consumption total.

## Tear seeds, and the convergence aids a stream does NOT carry

**A stream has no `bounds {}` block.**  A cage on a tear iterate (absolute or
frozen-reference limits on `F` / `T`) was designed and is described in the
solver-aid literature of this project, but **no reader for it exists in the
engine** — do not write one into a case expecting it to bind.  What is live is
the announcement side of the same credo: auto-init, equipment ratings and
similar aids report aloud when they act (see below), and the seed itself is
authored, never invented.

**Tear seeds are authored `0/` files; `solverDict tearStreams` only NAMES
them.**  The split of responsibilities: `tearStreams ( recycle );` in
`solverDict` declares WHICH streams are torn (a numerical-strategy choice),
while the seed VALUES live in the stream's own `0/<stream>` file like every
other stream state.  A tear named in `tearStreams` MUST have its `0/` file
(completeness is fatal before the solve), and `bin/choupo-init0` refuses to
invent one — the seed is the author's.  (The old `streams {}` reader, which
could auto-seed a missing tear from the feed aggregate, was REMOVED in the
`0/` migration; there is no auto-seed path any more.)

**Equipment ratings.**  A `spiralWoundModule` (membrane) WARNs if the feed
P/T exceeds the element's catalogue `P_max`/`T_max`; vessel sizing WARNs (no
longer aborts) if the design pressure exceeds the material rating.  These are
WARN-only — a rating never clamps a stream.

**Sizing `designRules {}` keys** live with the postDict grammar in
[`case-layout.md`](case-layout.md) (§`system/postDict`), one block per sizer
word -- `distillationColumn` and, since 2026-09-26, `pfr` (`pressureDesign`
REQUIRED; `L_over_D` else announced default; `catalystBulkDensity` and
`catalystPrice` optional, each enabling one half of the catalyst charge and
refused by name at cost time when absent), and `vessel`, whose
`spaceVelocity` REQUIRES `spaceVelocityBasis normal|actual;` since 2026-10-05;
and, since 2026-10-11, `reliefValve` (one more item of a unit already sized:
`scenarios ( { scenario blockedOutlet|fire|coolingFailure|tubeRupture|thermalExpansion|controlValveFailure; ... } )` REQUIRED,
`notCredible ( { scenario <word>; reason "..."; } )` for a cause ruled out, the set
pressure READ from the protected item, the coefficients announced when
defaulted, NOT costed).

Auto-init and ratings are emitted in the result JSON (`advisories`) and
surfaced by the GUI (an amber run-complete toast + a list in the Streams
summary band), not just printed to the log — alongside the durable caveat
surface (extrapolations, unverified records, estimates), which is replayed
once, grouped, at the end of every run.

## estimateComponent: the `derived {}` closure block

The estimate is a visible chain: `groups → constants → omega(Tb,Tc,Pc) →
Psat(Tc,Pc,omega) → Vliq(Tc,Pc,omega)`.  Each closure is a named, selectable
method; omitting the block keeps the honest defaults (announced on console):

```
derived
{
    omega   LeeKesler;        // only method today
    Psat    AmbroseWalton;    // or `none` — refuses the fill, proposal carries a loud GAP
    Vliq    Rackett;          // or `none`
}
```

`validation { ... }` is the proper name of the compare-only reference block
(`reference` stays accepted as the legacy alias — it never feeds the estimate).

## Optimisation: `method sqp` + the `constraints {}` block (outerDict)

The `optimization` outer driver minimises (or maximises) a scalar objective
over design variables.  Three methods:

* `method nelderMead;` — derivative-free simplex, **unconstrained** (box
  bounds only, by clipping).  The default.
* `method sqp;` — hand-rolled line-search **Sequential Quadratic
  Programming** (damped-BFGS on the Lagrangian, L1 merit, active-set convex
  QP; Nocedal & Wright Ch.18 / 16.5).  Adds nonlinear **constraints**.

* `method mads;` — **Mesh Adaptive Direct Search** with the progressive barrier
  (derivative-free; `integer true;` variables native; options `maxEvaluations`,
  `tolX`, `seed`; no multipliers).  For non-smooth or integer problems; witness
  `optim07_mads_mixed_column`.

* `method bayesian;` — **Bayesian optimisation** (Gaussian process, expected improvement x
  probability of feasibility) for an expensive simulation; options `budget`, `seed`, `eiTol`,
  `nInit`; no equality constraints and no multipliers; witness `optim08_bayesian_membrane`.

* `method interiorPoint;` — **interior point** (Choupo-IP, primal-dual with a filter line
  search) for a smooth problem with bounds, equalities and inequalities; gradients by the
  SQP's finite differences (`fdMode forward` or `central`, not `auto`), damped BFGS Hessian;
  options `maxIter`, `fdStep`, `fdMode`, `ipTol` (KKT-error tolerance, default 1e-5); prints
  active bounds and multipliers; witness `optim10_interior_point_membrane`.

`sqp`, `mads` and `bayesian` accept a `constraints (...)` list (asking Nelder-Mead for
constraints is a loud error — add a penalty term or switch method):

```
type    optimization;
method  sqp;

variables
(
    { path variables.P_feed;  min 10 bar;  max 30 bar;  initial 14 bar; }
    { path variables.nMods;   min 3;       max 9;       initial 5;      }
    //  the two fractions of a split as one unknown: complement <path>; gets 1 - x
);

objective
{
    kind   kpi;                       // kpi | stream | cost | costTotal | weightedSum (terms ( { kpi r; weight w; } ... ))
    path   vessel.water_recovery;
    sense  maximise;                  // minimise (default) | maximise
}

constraints
(
    { kpi vessel.maxSI_gypsum_wall;   atMost  0.0;            }
    { kpi vessel.maxSI_calcite_wall;  atMost  0.0;            }
    { kpi column.recovery;            atLeast 0.99;           }
    { kpi column.purity;              equals  0.75;  tol 1e-4; }
    { terms ( { kpi X.F; weight 1 h/kmol; } { kpi Y.F; weight 1 h/kmol; } ); atMost 200; }   // a weighted sum: `terms` in place of `kpi`
);

options
{
    maxIter  40;
    fdStep   1e-3;                    // relative FD step (default 1e-5)
    fdMode   central;                 // forward (n+1 sim/iter, default) | central (2n) | auto (noise-aware step per variable, error bars on the shadow prices; outer-drivers.md)
}
```

* The keywords are **`atLeast` / `atMost` / `equals`** — deliberately NOT
  `min`/`max` (those collide with the objective `sense minimise`).  Each
  constraint carries exactly one of the three.
* The RHS is **unit-aware** (canonical SI, same as a DesignSpec target — e.g.
  `atMost 1.5 bar;`).  `equals` takes an optional `tol` (default `1e-4`) that
  scales the equality residual.  With `sqp` or `interiorPoint` the run prints
  under the multipliers what an equality's sign means, L = F + SUM lambda
  (response - rhs), and `d(objective)/d(<response> = <rhs>)` for each equality,
  per SI unit of the response (-lambda for `minimise`, +lambda for `maximise`).
* `kpi <path>` is the same dotted resolver used everywhere — `unit.kpi` or
  `stream.{F|F_mass|T|P|vf}`.
* **Variable scaling is automatic and announced** (`xs = x / s`): variables
  spanning orders of magnitude (feed pressure ~1e6 Pa vs a module count ~5)
  are solved in scaled coordinates so the QP stays well-conditioned.
* The run prints a **glass-box trace** per iteration — objective, KKT
  residuals, the active set, the **Lagrange multipliers (shadow prices)**, the
  merit penalty `mu`, the BFGS damping `theta`, and the Armijo `alpha` — and
  ends with the 5-line **KKT certificate** (stationarity, primal feasibility
  ×2, complementarity, dual feasibility).
* A **sim-noise-floor probe** at start-up evaluates `F(x0)` twice and prints
  the repeatability; an **infeasible start** is reported honestly (SQP drives
  toward feasibility — it does not silently guess a feasible point).
* v1 limits (deliberate): FD gradients only (no analytic sensitivities); the
  watchdog is the only Maratos mitigation; no feasibility restoration (an
  infeasible start that cannot recover is reported, not patched).

## Where solver options live — the four homes are LEVELS, not scatter

Numerical options deliberately live in FOUR places, one per configuration
LEVEL (Vítor's 2026-08-02 ruling: the levels are intentional and must be
explicit; what must NOT exist is a solver option ignored in silence):

| home | level | carries |
|---|---|---|
| `system/solverDict` | steady FLOWSHEET numerics (choupoSolve only) | per-unit-TYPE subdicts merged into each unit; `tearStreams (…)`; recycle-driver scalars (`recycleSolver`, tolerances) |
| unit `solver {}` (inside its flowsheetDict entry) | per-UNIT integrator choice (batch vessel units) | `integrator`, `rtol`, per-unit `verbosity` |
| `controlDict` `minEngine <YYMM>;` | the first release whose engine reads everything the case uses | an engine of an earlier release refuses: "this case needs engine >= YYMM"; a development build accepts; read in `core/Citation.cpp` with the case's citations |
| `controlDict` `timeStepping` / `timeSteppingControl {}` | TIME control of the transient binaries (choupoBatch/choupoSemiContinuous/choupoCtrl) | `adaptive;` + `rtol/atol/deltaT0/deltaTmax/maxGrowth/maxSteps`; on batchReactor-only runs `deltaTmax` is uncapped when absent and write points come from dense output; `solutionControl { interval T; }` = cadence of choupoBatch's `<t>/` (default at most 100) |
| `fixedBedAdsorber` sub-stepping | that unit's own inner discretisation | reads BOTH its `solver{rtol, samplingInterval, jacobian}` and controlDict timing |

The anti-silence contract (probe group `solverdict-lint` of `check_refusal_probes`, all four
binaries): a `system/solverDict` in a batch/ctrl/props case is announced
by name with its cost stated ("every value in it had NO effect"), and a
transient `timeStepping`/`timeSteppingControl` in a steady case is
announced by choupoSolve the same way.  Announced, never refused — the
unread-keys posture.  Consolidation of the homes stays open ONLY if this
table proves unteachable (DEV.md §4b decision 3).

### The `solverDict` grammar of a steady case (C246)

`system/solverDict` is read by `choupoSolve` only.  Its top-level entries are
these, and ANY OTHER key is refused by name (a key nothing reads is an
instruction the author believes is in force):

| key | meaning | default |
|---|---|---|
| `tearStreams ( a b );` | which streams the recycle iteration cuts | detected |
| `recycleSolver` | `Newton`, `Wegstein`, `DominantEigenvalue` or `directSubstitution` | `Newton` |
| `recycleTol` | convergence of the tear loop | `1e-5` |
| `optimisationRecycleTol` | tear tolerance used inside an optimisation run when tighter than `recycleTol` | `1e-10` |
| `recycleMaxIter` | maximum passes of the tear loop | `100` |
| `recycleTrialFailureBudget` | Newton on the tears: trial iterates on which a unit failed before the solve stops with `budget_exhausted` (a count, never a clock) | `40` |
| `recycleWegsteinQmin`, `recycleWegsteinQmax` | clamp of Wegstein's q; every cut is counted and printed (verbosity 2 per iteration, verbosity 1 "q clamped to [qMin, qMax] in N of M updates on tear X") | `-1`, `0` |
| `recycleRelaxation w;` | fixed relaxation factor, `0 < w <= 1`; ONLY with `directSubstitution` | `1` |
| `recycleMaxStep f;` | Newton on the tears: no tear unknown moves more than `f` x its scale per step | no cap |
| `recycleJacobian chain;` | Newton on the tears: the Jacobian as the CHAIN PRODUCT of the units' own sensitivities (flash and full-MESH column by their analytic views, mixer and splitter in closed form; any other unit differenced alone), audited once against whole-loop differences; `chainUnaudited` skips the audit; `finiteDifference` is the default's name. Declaring it prints the unit-solve meter | `finiteDifference` (word absent: nothing printed) |
| `recycleDELambdaMax`, `recycleDEMinCosine`, `recycleDELambdaTol`, `recycleDEDamping` | the `DominantEigenvalue` aid | see theory guide |
| `reactiveEquilibrium { tolerance relTol maxIter }`, `modelBoundaryClosure { ... }` | convergence triple of those solvers | announced defaults |
| `<unitType> { ... }` | a block per unit TYPE, merged into every unit of that type whose own dict does not declare the key | per unit |

**Wegstein's q is a relaxation factor in disguise.**  The update is
`x+ = q x + (1 - q) G(x)`, i.e. relaxation with `w = 1 - q`:
`q = 0` is direct substitution (`w = 1`), `q = 0.5` the 50/50 average of
the iterate and its image (`w = 0.5`, under-relaxation), `q = -1` a step
twice as long as direct substitution (`w = 2`, over-relaxation) and `q < -1`
stronger acceleration.  The default clamp `[-1, 0]` therefore keeps `w` in
`[1, 2]`: Wegstein never under-relaxes unless the case raises
`recycleWegsteinQmax` above zero.  A fixed `w < 1` (under-relaxation, the OpenFOAM
`relaxationFactors` idea) is what `recycleSolver directSubstitution;
recycleRelaxation 0.5;` declares.

**Per-type Newton knobs** (block named by the unit's declared `type`; every
declared value is ANNOUNCED at verbosity >= 1 and a value out of range is
refused by name):

```
distillationColumn            // the `simultaneous` MESH model
{
    lineSearch  armijo;       // armijo (default) | none = the legacy Newton;
                              // the SAME choice as operation `newton bounded|legacy`
                              // -- declare it once, both at once is refused
    maxStepT    10 K;         // largest stage-temperature change per Newton step
    maxStepX    0.1;          // largest mole-fraction change per Newton step
    murphreeEfficiency 0.7;   // operation key, every column model (C538): in the MESH rows y_j = y_{j+1} + E (K_j x_j - y_{j+1}) on the trays; reboiler and partial condenser at equilibrium; dense FD Jacobian, announced
    liquidPhases two;         // operation key: stages whose liquid splits carry two liquids (simultaneous | fullMESH; with a decanter condenser too, C538 P3c)
    condenser                 // operation block: total (default) | partial | decanter
    {
        type    decanter;     // the condensate is cooled to T and split into two liquids
        T       313.15 K;
        reflux  organic;      // organic | aqueous: the layer that returns WHOLE; specify distillateRate only, R is a result
        aqueous               // OPTIONAL block named after the OTHER layer: its return policy
        {
            reflux   0.30;    // none (default) | a fraction below 1: the share returned; replaces the reflux-ratio row
            // product 28 kmol/h;   // INSTEAD of `reflux`: the layer's product (= the distillate); then `refluxRatio` is REQUIRED
            returnT  353.15 K;      // optional, >= T: the recycle is heated; its duty is the KPI Q_refluxHeater_kW
        }
        // organic { returnT 320 K; }   // the whole layer's block takes returnT only
    }
    jacobian    auto;         // auto (default) | fd | analytic: the MESH Jacobian (C545);
                              // auto = chain rule on the activity model's analytic
                              // d ln gamma where the package allows (NRTL, non-reactive,
                              // gamma-phi, no decanter), else coloured finite differences;
                              // fd forces the differences; analytic refuses where it cannot apply
    pseudoTransient           // march to the steady state, then the Newton (C538 P1)
    {   Co0 1;  maxCo 1e6;  growthMax 4;  serExponent 1;  nOuterCorrectors 3;
        maxSteps 500;  handOffTol 0.1;  acceptRatio 0.9;  maxRejected 60;   // all optional
    }                         // absent: today's path, plus retry rung 2 when the ladder fails, then rung 3 (the same march to handOffTol x 1e-4, >= 3000 steps)
}
cstr                          // the multi-reaction CSTR
{
    maxStepExtent 0.5;        // an extent moves at most 0.5 x the feed flow per step
}
isothermalFlash { tolerance 1e-9; maxIter 100; maxOuterIter 50;
                  outerAccelerator wegstein; compositionTol 1e-8;
                  fugacityTol 1e-8; }
```

`fugacityTol` (default 1e-8) is the VL flash's VERDICT: the outer loop is
converged when `max_i |ln f_i^L - ln f_i^V|` at the published state is below
it (phi-phi: `ln(x phi^L) - ln(y phi^V)`; gamma-phi: the same through
`K(x, y)`).  `compositionTol` on the step `|dx|` only TRIGGERS that test: a
small step is not an equilibrium (near a critical point the substitution
contracts slowly).  When the residual is not met the loop is finished by
Newton on ln K; a residual left inside 100 x `fugacityTol` because the
package's K-values carry numerical noise is published with the warning
`flash equilibrium at the K-function's resolution`; above that the flash is
UNCONVERGED (`flash outer loop exhausted`).

The saturation routines (`bubbleT`, `dewT`, the bubble pressure every column
and sizer reads) are judged the same way, with the same 1e-8 and no keyword
of their own: the verdict is `max_i |ln(K_i x_i / w_i)|` at the published T
(or P) and incipient phase `w`, finished by Newton on (ln K, ln T) when the
search's own stop does not meet it; warning `saturation point at the
K-function's resolution` inside the band, NOT converged with the residual
printed otherwise.  Witness of the defect: `flash26_ch4_ethane_near_critical`.  On a `phiPhi`
package the point is then also held to the tangent-plane certificate (Hessian of
the given phase positive definite, no negative distance from the Wilson pair, the
incipient phase, the pure components and the perturbed feed: a search from N
starts, not a proof), and a refused point is read on the traced phase envelope
instead of left NOT converged (witness `bubbleT03_ch4_ethane_near_critical`,
Theory `sec:saturationStabilityCertificate`, `sec:saturation-on-envelope`).

`maxStepT` / `maxStepX` cap the bounded Newton; with `lineSearch none` they
are refused (the legacy Newton never reads a cap).  Defaults are today's
behaviour exactly: no knob declared, no change.  A fixed relaxation factor is
the right tool for the tear loop (a fixed-point problem) and the wrong
default for a unit's Newton, where the line search damps only the steps that
need it; the step CAP is Newton's honest analogue.

## `networkScope restricted` — a deliberately smaller speciation network

By default a speciation run activates every curated chemistry record
reachable from the feed (`networkScope full`).  A case whose physics
DEMANDS a reduced network — e.g. an HMW Pitzer verification whose θ/ψ
were fitted to a non-pairing treatment, so admitting the sulfate ion
pairs would double-count — declares it, in the props `speciate` op or in
`equilibrium { aqueous { speciation {} } }`:

```
networkScope restricted;
network      ( water-dissociation );   // admitted chemistry records, by file stem
reason       "HMW theta/psi were fitted to a NON-pairing major-ion treatment; ...";
```

Rules (each refusal exists because its absence produces a wrong answer):
`restricted` requires a non-empty `network` AND a non-empty `reason`; every
admitted name must match a loaded chemistry record AND be reachable from
the feed; `full` alongside a `network` list refuses (two authorities).
The run announces the restriction and quotes the reason; results carry a
`networkRestricted` label; `bin/choupo-import` seals exactly the admitted
records, so a re-import can never silently un-restrict the physics.  The
reduced network passes the same charge/stoichiometry verification as the
full one.  Reference: `tutorials/props/electrolyte/pitzer_seawater_verify`;
probe group `restricted-network` of `check_refusal_probes`.  (The old `constant/electrolyte/`
sidecar is fully retired.)

## Views: the figures and tables of a props run (choupoProps, DEV.md 4c C147, C149)

EVERY operation publishes its DEFAULT views with nothing declared: a fit
(`fitParameters`) its parity (fitted against measured), its residuals, its
parameter table (value, standard error, 95 % half-width) and, for an
isotherm, the isotherm itself (data markers, fitted lines, every T); a bench
its model curves (`poreTransport`: the observed rejection of every ion
against J_v, and the pore's ions and potential at its last point -- every op
since DEV.md 4c C165;
`polarisationIndex`: Gamma, the observed and real rejections, the dataset
row by row).  A case adds the views its paper needs in a `views ( ... );`
list in the SAME propsDict, after the operations, over what the run
PUBLISHES -- an op's diagnostics, an op's published tables, and case-local
REFERENCE files under `constant/` declared in `references ( ... );` with
their citation.  The engine refuses any name it cannot resolve (listing what
IS published), holds every unit the source publishes to the declared one,
computes differences, and writes `postProcessing/<op>/<view>.csv` + `.json`
(titles, units, series roles, sources) every run -- `postProcessing/case/`
for a view across operations or beside a reference -- listing them in
`postProcessing/views.index`.  The GUI's review screen draws them and
computes nothing.

```
references ( { name nf; file "constant/reference/x.csv"; role reference;   // | experiment
               citation "..."; units { N "-"; Na_molm3 "mol/m3"; } } );
views
(
    //  the shorthand: one source, one x, a list of y (one series per y)
    { name gamma; type series; op table1; table rows; x C_b_Cl_molm3; y ( Gamma_Na Gamma_Cl ); }
    //  the long form: any sources, a reference set over the model
    {
        name   gridStudy;  type series;  title "...";
        xAxis  { label "N"; unit "-"; scale log; }        // unit/label optional: the
        yAxis  { label "permeate Na+"; unit "mol/m3"; }   //   series' published unit
        series
        (
            { name choupo; label "Choupo"; ops ( N10 N20 N50 ); x poreNodes_p1; y c_perm_Na_p1; }
            { name pore;   label "pore";   op N50; table pore; select { point 1; } x x_um; y psi_V; }
            { name d;      label "Choupo vs paper"; difference ( choupo paper ); relative yes; }
        );
        overlay ( { name paper; label "Table 2"; reference nf; select { variant paper; } x N; y Na_molm3; style markers; } );
    }
    { name grid; type table; x N; y ( ... ); }                       // a series table: one row per x
    { name t2;   type table; columns ( { name Na; label "Na+"; unit "mol/m3"; } );   // one row per record
      rows ( { name paper; label "Table 2"; reference nf; select { variant paper; N 350; } cells { Na Na_molm3; } }
             { name choupo; label "Choupo"; op N350; cells { Na c_perm_Na_p1; } }
             { name d; label "Choupo vs Table 2"; difference ( choupo paper ); relative yes; } ); }
);
```

`type` is `series | profile | parity | residuals | table` (a parity view
holds its x and y to one unit).  A view's folder is its top-level `op`, or
the ONE op every series draws from; anything else is `case/`.  A declared
view of a default's name in the same folder REPLACES it, said once.  A
reference file lives under `constant/` (never outside the case); a key
nothing reads is REFUSED (not warned); every file the last run wrote is
removed before the next writes (and nothing else).  Witnesses:
`tutorials/props/membrane/nanofiltran_geraldesAlves2008` (the NanoFiltran
paper's tables and figures), `polarisation01_geraldes_afonso_table1`,
`tutorials/props/adsorption/isotherm02_fit_jaschik` (the fit defaults);
gate `check_postprocessing`; record
`docs/design/a-post-processing-dictionary.md`.

### The same views in a STEADY case (choupoSolve, C271)

A steady case declares the SAME two lists at the top level of
`system/postDict` (a postDict holding only them runs no pass).  The sources
are the run's UNITS and STREAMS, two namespaces, so a view names which:
`unitOp <name>;` (its KPIs as diagnostics; its profile as the table
`profile`; a KPI key spelt `<name>_<unit>`, e.g. `Q_reboiler_kW`, publishes
that unit) or `stream <name>;` (`T`, `P`, `F`, `F_mass`, `vf` and, per
component, `x_<c>` mole fraction, `w_<c>` mass fraction, `m_<c>` mass flow),
wherever a props view says `op <name>;`.  A declared unit of the same
dimensions SCALES a published one (a fraction drawn in `"%"`, kg/s in
`"kg/h"`, kW in `"MW_power"`, K in `"degC"`): the engine converts, never the
author.  Two forms are new: a series of `pairs` (the parity of a table
against a run -- each pair a measured cell, `reference <r>; select { ... };
x <column>;`, set against a model number, `stream <s>; y <diagnostic>;`) and a
rows-table row whose `cells` each name their own source (`cells { duty {
unitOp splitter; key Q_reboiler_kW; } iC4 { reference klemola; select { item
isoButane; } key top_wt; } }`).  Views are parsed before the solve; unit and
stream names are held to the run after it (a refusal lists what exists).
An axis may declare a drawing range (`yAxis { unit "%"; scale log; min 0.05; max 150; }`); the CSV keeps every point. Not under an `outerDict`, except a `sweep`, which publishes `op sweep; table points;` (columns `knob`, each response, `<response>_failed`) and draws one default figure per response, failed points marked.  Witness: `tutorials/steady/distillation/
column14_klemola_c4_splitter` (the measured plant, drawn against the run).

### The measurements a pair stands on (`calibration`, choupoSolve, C541)

A third top-level key of `system/postDict`, beside `views`: draw the measured
T-x-y (or x-y) points of the pair the case prices with, beside the model, with
the deviations.  It expands into ordinary views over tables published on the
named unit (nothing new to draw; not under an `outerDict`).

```
calibration
(
    { name methanolWater;  unitOp drum;  pair ( methanol water );  kind txy;   // txy | xy
      data ( "constant/experiments/methanol-water-bubble-je200341c.dat" ); }   // IN the case
);
```

The model is never written: it is the case's own package, asked at EACH
MEASURED POINT's own x and pressure (the dataset's `P` column, else its
`pressure`), never at a unit's pressure.  The dataset is the props grammar
(`columns` `x[<first of pair>]`, `T_bubble`, `y_eq_<first>`; `provenance {
citation ...; }` required).  The run prints the record that priced the pair,
the citation, AAD and max |dT|, |dy|, and whether the record's own `evidence`
lists the dataset as `fit` (in-sample), `validation` (held out) or not at all.
A deviation never fails the run; a missing file, a pair outside the case, no
citation, an unknown key are refused by name.  v1: the case-level package
(a unit's own variant is not read).  Witness
`tutorials/steady/flash/flash24_methanol_water_calibration`; Theory Guide
`sec:calibration-evidence`.

### The ternary map of a process case (`ternary`, choupoSolve, C542)

A top-level key of `system/postDict`, beside `views` and `calibration`: draw the
triangle of three components with the residue curves of the package the case
prices with, the singular points, each named column's liquid stage profile as
a path and its lever line (distillate, total feed, bottoms).  It expands into
ordinary views under `postProcessing/ternary_<name>/` (not under an `outerDict`).

```
ternary
(
    { name ethanolWaterGlycol;
      components ( ethanol water ethyleneGlycol );     // exactly three: top, left, right
      units ( extractiveColumn recoveryColumn );       // distillationColumn units
      residueCurves on;                                // on | off
      // pressure 1.01325 bar;  grid 24;  seeds 10;    // optional; P defaults to the first unit's
    }
);
```

The model is never written.  Refused by name: a binary case, more than three
components (no projection rule in v1), a unit that is not a distillationColumn,
`boundaries` and `decanter` (not built), an unknown key.  The run prints the
singular points (T, type) and the lever residual.  Witness
`tutorials/steady/distillation/column23_extractive_ethanol_water_glycol`;
Theory Guide `sec:ternary-case-view`.

`units` is optional: without it the request declares `pressure` and draws the
map alone (no path, lever line or closure).  Heterogeneous systems (C627): when
the case's package declares two `liquidPhases`, a node whose liquid is unstable
at its bubble point is solved as two liquids under one vapour, and the
publication gains the tables `liquids`, `binodal` and `tielines`; a package
with one liquid phase prints a WARNING with the count of unstable nodes and
draws the one-liquid map.  A node with no stable pair of liquids (a third
liquid of the model) is left out of the field, marked on the map (table
`nopair`) and named in a WARNING: check the pair sets (for water + ethanol +
benzene at the boil, `set hotVLE;` on the two benzene pairs).  Witness
`tutorials/steady/flash/rcm01_water_ethanol_benzene`; Theory Guide
`sec:ternary-heterogeneous`.

Threads: the grid nodes and the residue-curve seeds are evaluated in parallel when
their probed serial cost exceeds 20 ms (not a dictionary key: the environment
variable `CHOUPO_THREADS` caps the thread count, default allowed CPUs - 2, and
`CHOUPO_PARALLEL_MIN_MS` changes the 20 ms threshold, 0 forces the pool).  The
published files and printed numbers are byte-identical at any thread count; the
run prints cost per slot and threads used on stderr.
