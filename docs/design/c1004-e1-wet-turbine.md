# C1004 / E1 -- a turbine stage fed with wet steam (`minInletQuality`), and what E7 really is

Kind: DESIGN of an ENGINE slice.  Status: DESIGNED, not built, not reviewed.
Date: 2026-12-26.  Read against the tree at `76c7d5512a` (branch
`claude/choupo-simulator-new-session-s494v2`); every run below was made with the
primary checkout's binaries (`build/linux64Gcc`, stamped commit `b0834fb00d`;
`git diff --stat b0834fb00d HEAD -- src` is empty, so the binary is today's
source) on scratch copies under
a scratch copy.  Nothing here is a golden.
Nothing in the repository was changed.

Hard limits honored by every slice below: NOTHING under `src/thermo/`, NOTHING
under `data/standards/`.  The twelve cases whose manifest pins the whole
component catalogue (674 or 657 `components/` pins: `euniquac03`, `euniquac06`,
`membrane30`, `crystalliser13`, `packedAbsorber05`, `packedAbsorber95`,
`lithium03`, `freeze01`, `freeze02`, `euniquac05`, `euniquac07`, `swro01`) carry
no turbine and are not touched.

Vocabulary: x = vapor fraction of a pure fluid (quality; mole = mass for one
component); y = 1 - x = wetness (liquid mass fraction); eta = isentropic
efficiency of one stage; h, s per mole on the engine's datum (IF97's own for
water); subscript f, g = saturated liquid, saturated vapor; subscript s = the
isentropic outlet state.

---------------------------------------------------------------------------

## 1. Bad news first: what the code does today

### 1.1 Wet inlet: refused, twice over, by a CLASS-level contract

* The turbine prices its inlet on the VAPOR root, whatever the stream is:
  `h_in = thermo.H_real(T_in, P_in, y, DensityPhase::Vapour)`,
  `s_in = thermo.S_real(T_in, P_in, y, DensityPhase::Vapour)`
  (`src/unitOperations/rotating/Turbine.cpp:125-126`).
* Because of that it declares a vapor-only inlet: `a.phases.liquid = false`
  (`Turbine.cpp:281`, declaration `:277-293`) and checks it at its own solve
  (`Turbine.cpp:73-78`).
* The declaration is DATA OF THE CLASS, not of the unit:
  `virtual UnitAcceptance acceptance() const` takes no dictionary
  (`src/unitOperations/UnitOperation.H:343`).  Three readers:
  1. the flowsheet's pre-solve pass on every AUTHORED inlet, before any unit
     runs: `probe->acceptance()`
     (`src/unitOperations/flowsheet/FlowsheetAcceptance.cpp:87`, judged at
     `:178-181`);
  2. the hand-over to each unit, for a computed pure stream far across the
     saturation band (`src/unitOperations/flowsheet/Flowsheet.cpp:1258-1282`);
  3. the unit's own solve (`checkAcceptance`,
     `src/unitOperations/UnitAcceptance.cpp:305-314`).
* The phase clause is two booleans: "vapour only refuses any liquid (vf < 1)"
  (`UnitAcceptance.cpp:195-199`; struct `UnitAcceptance.H:106-112`).  There is
  no place today where "wet down to a declared vapor fraction" can be said.
  **So E1 cannot be a turbine-local change: it adds one clause to the shared
  acceptance contract** (design in section 3.3; reach in section 5.4).

MEASURED, run A (single stage, pure water on IF97, AUTHORED wet inlet: 5 bar,
`vaporFraction 0.95`, `T 424.986243877 K`; `P_out 1 bar; eta 0.85`), exit code 2:

    ERROR: Flowsheet: an AUTHORED inlet is not accepted by the unit that consumes it (checked before any unit runs -- DEV.md 4c C188, docs/design/what-a-unit-accepts.md):
      turbine 'stage' (type turbine): the feed (stream 'wetSteam') is not a vapour (vapour fraction 0.95 at T = 424.99 K, P = 5 bar).  The turbine prices its inlet and its isentropic path with the VAPOUR root of the package at the overall composition; a liquid or two-phase inlet would be expanded as if it were all vapour, hiding the latent heat of its liquid.  REMEDY: superheat the stream (a `heater`) so it arrives as vapour, or separate the liquid first with a `flash` and expand only its vapour; a liquid that must lose pressure goes through a `valve`.
      [laws] NOT JUDGED for this run (RUN_REFUSED): ...

MEASURED, run B (the four-stage machine: 80 bar, 773.15 K to 0.1 bar, equal
pressure ratio 5.3183, eta 0.85, 1 mol/s of water on IF97; outlet pressures
1504241.237, 282842.7125, 53182.95897, 10000 Pa), exit code 2 at stage 3:

    [turbine] 'stage2': the discharge CONDENSES at 404.68 K, 2.8284 bar: V/F = 0.9947, condensate 9.5220e-05 kg/s (...)
    ERROR: turbine 'stage3' (type turbine): the feed (stream 's2') is not a vapour (vapour fraction 0.994714 at T = 404.68 K, P = 2.828 bar).  The turbine prices its inlet and its isentropic path with the VAPOUR root of the package at the overall composition; a liquid or two-phase inlet would be expanded as if it were all vapour, hiding the latent heat of its liquid.  REMEDY: superheat the stream (a `heater`) so it arrives as vapour, or separate the liquid first with a `flash` and expand only its vapour; a liquid that must lose pressure goes through a `valve`.

Stages 1 and 2 of run B: 7.14726 kW and 5.25888 kW, `T_out` 557.302 K and
404.678 K, `dS_gen` 2.32776 and 2.29327 J/(mol K).  The backlog's statement is
confirmed word for word.

A remark the brief did not expect: for a PURE fluid "lower the superheat until
the feed is wet" does not exist.  (T, P) names no state on the plateau, so an
authored wet inlet is `P`, `vaporFraction` AND `T = Tsat(P)` typed to the
engine's own curve; a T 0.014 K off is refused before anything else (measured):

    ERROR: stream turbine 'stage' is OVER-SPECIFIED: a wet pure stream is fixed by TWO variables (...) Tsat(5 bar) = 424.9862 K (IF97); the declared T differs by 0.0138 K (|ln K| = 0.000365 > 1e-08).  Remedy: keep T, P and vaporFraction but write T = Tsat(P) on this package's own curve, T = 424.986243877 K at P = 500000 Pa (...)

(Side finding, not this slice: that sentence says "stream turbine 'stage'"
where the stream's name belongs; `acceptanceInletOf` hands the UNIT locus to
`pinnedPureQuality`, `UnitAcceptance.cpp:169`.  One line, its own fix.)

### 1.2 Wet outlet: already right (C493 and the state-inversion door)

* The discharge is priced on its EQUILIBRIUM state: `rotating::outletH` /
  `outletS` resolve the split and call `flashState::hOfState` / `sOfState`
  (`src/unitOperations/rotating/IsentropicCore.cpp:157-171`; contract
  `IsentropicCore.H:86-105`).  That was the C493 repair: proxy01's turbine had
  priced a condensing outlet on `H_real` / `S_real` and published `vf 1`, and
  the report found 3927 J/mol of latent heat missing.
* Every EXPANSION takes its isentropic and its real state through ONE door,
  `flashState::specifiedFlash`, pair PS at (P_out, s_in) then pair PH at
  (P_out, h_out) (`IsentropicCore.cpp:341-362`, used at `:426-427`, `:449-452`,
  `:466-469`).  For a pure fluid the door returns the saturation plateau in
  closed form (T = Tsat, vapor fraction by the lever rule;
  `src/unitOperations/flash/SpecifiedFlash.H:53-57`), and the result is
  published with its vapor fraction (`IsentropicCore.cpp:475-481`,
  `Turbine.cpp:195-206`).  A fully liquid discharge is refused by name
  (`IsentropicCore.cpp:138-153`, `:471-474`).
* `solveDischarge` receives `h_in` and `s_in` as ARGUMENTS
  (`IsentropicCore.H:140-151`).  It never asks what phase the inlet is.

**What C493 means for a wet INLET:** the outlet was moved to the surface the
energy report uses; the inlet was not, and the acceptance refusal of slice D
(`Turbine.cpp:64-72`, "the compressor's wet-suction defect one machine along")
is the guard that stands in for it.  E1 is C493 applied to the other port.

### 1.3 The doors a wet inlet needs already exist (nothing is missing in `src/thermo/`)

* Enthalpy and entropy of a pure fluid at a quality:
  `ThermoPackage::H_stream_formation(T, P, vf, z)` and
  `S_stream_formation(T, P, vf, z)` (`src/thermo/ThermoPackage.H:559`, `:633`);
  for a pure-fluid method both blend the saturated legs at the stream's T
  (`ThermoPackage.cpp:2951-2961`, `:3240-3251`).  These are THE functions the
  reports price such a stream with: the energy report
  (`src/reporting/BalanceMath.H:351`) and the second-law ledger
  (`src/reporting/SecondLawLedger.cpp:123-125`).
* The quality an inlet MEANS, authored (pinned) or produced:
  `flashState::resolvedInletVaporFraction`
  (`src/unitOperations/flash/StreamEquilibrium.H:1459-1496`) through
  `pinnedPureQuality` (`:676-738`); the turbine's acceptance check already
  calls it (`UnitAcceptance.cpp:167-170`).
* The same state by another route, for the hand check: `specifiedFlash` pair
  PVF (`SpecifiedFlash.H:88`); the props operation `flashSpec` prints it.

MEASURED identity (run B2, stages 1 and 2 only, exit 0): stream `s2` is
published with `vf 0.994714395223`, `H 48833.5605438` J/mol; the lever rule on
the engine's own saturated legs at 2.828427125 bar (hf 9960.78066741,
hg 49040.1184784 J/mol, props `flashSpec` PVF) gives 48833.56054378.  Equal to
twelve digits: pricing stage 3's inlet with `H_stream_formation` IS the
published number, by construction.

---------------------------------------------------------------------------

## 2. The physics as it will be coded

### 2.1 Equilibrium expansion of a two-phase mixture (slice S1)

Inlet state (P_in, x_in), a pure fluid on its saturation line at T_in = Tsat(P_in):

    h_in = (1 - x_in) h_f(T_in) + x_in h_g(T_in)      [thermo.H_stream_formation(T_in, P_in, x_in, y)]
    s_in = (1 - x_in) s_f(T_in) + x_in s_g(T_in)      [thermo.S_stream_formation(T_in, P_in, x_in, y)]

Isentropic outlet: the state (P_out, s_in), door PS.  On the plateau

    x_s = (s_in - s_f(P_out)) / (s_g(P_out) - s_f(P_out)),   h_s = h_f + x_s (h_g - h_f)

Real outlet, eta on the enthalpy drop (unchanged code, `IsentropicCore.cpp:434-436`):

    h_out = h_in - eta (h_in - h_s),   W_shaft = n (h_out - h_in) < 0

then the state (P_out, h_out), door PH: x_out = (h_out - h_f)/(h_g - h_f) when
it is on the plateau, a superheated vapor otherwise (the door decides).  With
`W_shaft` given instead of `P_out` the existing outer Newton on P_out runs on
the same door (`IsentropicCore.cpp:364-374`); nothing in it reads the inlet
phase.

The ONLY new arithmetic is the two inlet lines; everything after them is
today's code.  A dry inlet keeps `H_real` / `S_real` with
`DensityPhase::Vapour` character for character (gate
`check_pure_fluid_phase_asked` arm (e) reads those two calls by regex,
`bin/curate/check_pure_fluid_phase_asked.py:398-406`).

Scope of S1: a PURE-FLUID working fluid (a `pureFluids { <c> { method ...; } }`
component that is effectively the whole stream: the `pureDoor` predicate of
`IsentropicCore.cpp:316-322`).  Reasons: (i) it is what the item needs
(steam); (ii) there quality is unambiguous (mole = mass) and (P, x) is the
state; (iii) a single component that is NOT on a pure-fluid method keeps a
T(S) search with no root across the latent jump (`IsentropicCore.cpp:330-340`,
gate text `check_pure_fluid_phase_asked.py:59-66`), so a wet inlet there
would fail inside the solver.  A wet MIXTURE inlet is refused by name in S1
(section 3.4) and is open question Q2.

### 2.2 What a wet stage really loses (stated honestly)

The model of 2.1 is an EQUILIBRIUM expansion at a constant declared eta.  A
real wet stage differs in three ways, none of which S1 models and all of which
the run must say:

1. Supersaturation: expanding steam does not condense at the saturation line;
   it stays a subcooled vapor until droplets nucleate further down (the
   "Wilson line").  Not modelled.
2. Moisture loss: the droplets lag the steam, strike the blades at the wrong
   angle and brake the rotor; stage efficiency falls with wetness.  The rule of
   thumb is Baumann's: about one percent of stage efficiency for each percent
   of mean wetness in the stage.  OPTIONAL declared correction, default OFF,
   slice S4 (2.3).
3. Erosion: a design limit on wetness (the existing `maxExhaustMoisture`
   advisory, default 0.12, `Turbine.cpp:210-241`; Theory Guide paragraph
   "Exhaust moisture advisory", `docs/theoryGuide.tex:42670-42685`, "typical
   design practice, no single citation").  A design remark, not a model; S1
   changes nothing in it.

### 2.3 The Baumann correction (slice S4, BLOCKED on a text read in hand)

As it would be coded (one declared number `a`, the Baumann factor):

    ybar    = ( y_in + y_out ) / 2            y = liquid MASS fraction, 0 for a dry state
    eta_wet = eta ( 1 - a ybar )
    h_out   = h_in - eta_wet ( h_in - h_s )

`y_out` is the wetness of the REAL outlet, which depends on `eta_wet`: one
scalar equation, solved by successive substitution starting from `eta`,
printed at verbosity 3.  It is a contraction: d(eta_wet)/d(eta) =
-(eta a / 2)(h_in - h_s)/h_fg, about -0.05 on the witness (seven iterations to
1e-12 measured in the arithmetic of 5.2).  A dry stage (y_in = y_out = 0) is
untouched; the stage that crosses the saturation line has y_in = 0.

What is NOT known here and must not be written until read: **the repository
cites Baumann nowhere a reader can check.**  `docs/theoryGuide.tex` and
`gui/src/ui/methods/lessonReferences.json` contain no "Baumann" (grep, 0
hits); the name appears only in `tutorials/steady/power/rankine03_wet_exhaust/README.md:46`
("no stage efficiency drop for moisture (Baumann)"),
`docs/design/c675-rankine-chapter.md:266` and
`docs/reviews/2026-12-20-c1004-design-review.md:198`, `:238`, none with a
reference.  No paper or textbook was read for this design
(`~/Choupo-Literature` does not exist on this machine).  From the designer's
MEMORY, unverified: the rule is attributed to K. Baumann, 1921 (Journal of the
Institution of Electrical Engineers), is usually quoted with a factor near 1,
and texts differ on whether the mean wetness is the arithmetic mean of inlet
and outlet.  The definition of `ybar`, the default of `a` (none: it must be
declared) and the citation wait for ONE text read in hand that states the rule
with its page (the rule of C1004's R6).  Until then S4 is not briefed and the
Theory Guide says "no moisture loss is applied".

---------------------------------------------------------------------------

## 3. The dictionary

Grammar skill read first (`.claude/skills/choupo-record/SKILL.md`): one
quantity one name; a key with only one possible value is doctrine, not a
setting; missing data is a named refusal; case dictionaries stay backward
compatible.

### 3.1 `minInletQuality` (S1)

    operation
    {
        P_out             53182.95897 Pa;
        eta               0.85;
        minInletQuality   0.90;     // optional.  Absent = 1 = a vapor only (today)
    }

* Name: as decision R2 fixed it.  It agrees with the engine's existing
  `...Quality` keys (`outletQuality` on `phaseChanger`,
  `src/unitOperations/heatTransfer/PhaseChanger.cpp:259`; `feedQuality` on
  the column).  It sits beside `maxExhaustMoisture` (a liquid mass fraction,
  an ADVISORY): the two are different kinds of statement (a limit that
  refuses; a limit that warns), so two words is not one quantity under two
  names.  For a pure fluid quality = 1 - moisture exactly.
* Meaning: the smallest vapor fraction of the inlet this stage admits.  A wet
  inlet at or above it is ACCEPTED and priced as in 2.1; below it the run is
  refused.
* Unit: dimensionless.  Bounds: `0 < minInletQuality <= 1`, refused by name
  outside.  Default 1.0: with the key absent (every shipped case: `git grep
  minInletQuality -- tutorials src gui/src` is empty) the phase clause
  evaluates exactly as today and the two inlet lines are today's.
* The amplifier test ("what is the other value?"): any quality in (0, 1); a
  stage that takes steam at 0.99 and one that takes 0.90 are different
  declarations.  No engine default below 1 is offered: the minimum is a
  statement about the machine that only the case can make.
* Schema: `gui/schemas/operations/turbine.schema.json` gains the property
  (`exclusiveMinimum 0`, `maximum 1`, `default 1`); its `description` loses
  "Gas-phase".

### 3.2 `baumannFactor` (S4 only, after the reading)

    operation { ...; minInletQuality 0.85;  baumannFactor 1.0; }

One scalar, dimensionless, `>= 0`; absent or 0 = no correction (today).  No
`model` word: with one law the word would be a field with one value.  `eta`
stays the DRY stage efficiency.  Refused by name: a negative factor;
`baumannFactor > 0` together with `W_shaft` (S4 supports the stage grammar
`P_out` only; the work-specified branch would need the correction inside the
outer Newton); `eta_wet <= 0`.

### 3.3 The acceptance clause (shared contract; the part a reviewer must read)

The contract stays DATA of the class; the class declares WHICH unit key may
relax it.  Additions, all with defaults that reproduce today:

    struct UnitAcceptance::Phases        (UnitAcceptance.H:106-112)
        std::string wetDownToKey;        // "" (every unit but the turbine).  The `operation {}` key in
                                         // which the CASE may admit a wet inlet to a vapor-only unit
        std::string wetWhy;              // what the model does with such an inlet (one sentence)

    struct AcceptanceInlet               (UnitAcceptance.H:84-96)
        scalar minVapourFraction = 1.0;  // the limit in force for THIS inlet of THIS unit

    scalar declaredWetLimit(const UnitAcceptance::Phases&, const DictPtr& unitDict,
                            const std::string& where);     // UnitAcceptance.cpp, the ONE reader of the key:
                                         // 1.0 when wetDownToKey is empty or the key is absent;
                                         // bounds refusal otherwise

The phase clause of `acceptanceFindings` (`UnitAcceptance.cpp:195-213`, the one
place a refusal is written) becomes, for a vapor-only port:

    liquidPresent = vf < 1
    admitted      = minVapourFraction < 1  &&  vf > 0  &&  vf >= minVapourFraction
    if (!ph.liquid && liquidPresent && !admitted)
        minVapourFraction == 1  or  vf <= 0   ->  today's sentence, verbatim ("is not a vapour ...")
        otherwise                              ->  the new sentence (3.4, R2)

With `minVapourFraction == 1` `admitted` is false for every wet inlet: the
branch taken and the text produced are today's, for all 63 unit types.

Callers that set the limit (two): the pre-solve pass
(`FlowsheetAcceptance.cpp:178`, from the unit's own dict `ud->second`) and
`Turbine.cpp:73-78`.  The hand-over check (`Flowsheet.cpp:1264-1282`) is
unchanged: the turbine still "holds one phase", and a stream far across the
band on the liquid side is still refused with the two-worlds sentence.

`describeAcceptancesJson` (`UnitAcceptance.cpp:495-502`) prints, only when the
key is declared, `"wetDownTo": { "key": "minInletQuality", "default": 1, "why": "..." }`
inside `"phases"`; `"accepted": ["vapour"]` is unchanged, so
`check_unit_acceptance` arm (o) (`bin/curate/check_unit_acceptance.py:973-975`)
and sabotage S10 keep their meaning.  `bin/curate/gen_unit_acceptance_docs.py`
(`:141-146`, `:307-308`) gains one line for it; its three generated artefacts
move for the turbine only (`docs/ai/unit-ops.md` region,
`gui/schemas/unitAcceptance.json`, `docs/theoryGuide-unitAcceptanceTable.tex`).

Rejected alternative: a dict-aware virtual `acceptance(const DictPtr&)` on
`UnitOperation`.  It hides the rule in code where `--describe-units` and the
generated documentation cannot print it, and it invites every unit to make its
contract depend on its dictionary.

### 3.4 Refusals, by name (text composed by `acceptanceFindings` unless said)

* R1, default (no key): today's sentence, byte for byte (the text of 1.1).
  The turbine's `remedy` gains a final clause: "; wet steam on a pure-fluid
  package may be admitted by declaring `operation { minInletQuality <q>; }`".
* R2, inlet quality below the declared minimum:
  "turbine 'stage3' (type turbine): the feed (stream 's2') is WETTER than this
  unit admits (vapour fraction 0.83 < `minInletQuality` 0.9 at T = ... K,
  P = ... bar).  <wetWhy>  REMEDY: raise the superheat upstream, reheat
  between stages, drain the liquid with a `flash`, or declare a lower
  `minInletQuality` if the machine is built for it."
* R3, liquid inlet (vf = 0, saturated or subcooled), whatever the key: the R1
  sentence ("is not a vapour"), whose remedy already names the `valve`.  A
  subcooled liquid produced by another unit in another world is still caught
  at the hand-over.
* R4, a wet inlet the key admits but the working fluid is not a pure-fluid
  package: a `refusesAlso` condition of `Turbine::acceptance()`, id
  `wetInletNeedsPureFluid` ("carries liquid (vapour fraction ...) in a
  mixture, or in a fluid with no `pureFluids` method: the wet-inlet expansion
  is written for one fluid on its saturation line ...  REMEDY: separate the
  liquid with a `flash`, or declare the fluid's `pureFluids` method").  Its
  test reads `inlet.minVapourFraction`, so it is silent at the default.
* R5, the key's own bounds (thrown by `declaredWetLimit`): "`minInletQuality`
  must satisfy 0 < q <= 1 (a vapour fraction; 1, the default, admits a vapour
  only; a liquid goes through a `valve`); got ...".

### 3.5 What is printed

Only on a stage whose inlet is wet (so no shipped log, KPI or advisory moves):

* one advisory, category `model`, severity `info`, key
  `turbineWetInlet:<unit>` (`addAnnouncedOnce`), also printed as a
  `[turbine]` line:
  "WET INLET admitted: quality 0.9947 >= minInletQuality 0.9000.  The inlet is
  priced on its equilibrium state, the surface the energy report uses
  (h_in = ... J/mol, s_in = ... J/(mol K)); isentropic discharge quality
  0.9088, real discharge quality 0.9266.  EQUILIBRIUM expansion at the
  declared eta: no supersaturation and no moisture loss are modelled."
* NO new KPI in S1.  Inlet and outlet quality already have ONE home, the
  stream table (`vf` of each stream); a KPI copy would be a second.  The
  isentropic quality has no home today; as a KPI (`vf_out_isen`) it belongs
  with E2 (`W_isen_kW`), which reaches every turbine case and is its own
  slice (C1004 R10).  S1 adds `scalar vf_isen` to `rotating::DischargeResult`
  (`IsentropicCore.H:67-84`, set at `IsentropicCore.cpp:475`) for the
  sentence above; the compressor never reads it.
* S4 adds, only when `baumannFactor > 0`: KPIs `eta_wet`, `wetness_mean`,
  and the sentence "moisture loss applied: Baumann factor a, mean wetness
  ybar, stage efficiency eta -> eta_wet".

---------------------------------------------------------------------------

## 4. Balances

* Mass, elements: `out.F = F`, `out.z = y` (`Turbine.cpp:188-191`), unchanged:
  closed by identity.  No stream is created or removed.
* Energy, per unit: the report computes `H_out - H_in` from the two STREAMS
  and compares with the unit's energy item `W_shaft_kW`
  (`src/result/EnergyItems.H:95`; KPI written at `Turbine.cpp:256`).  With
  `h_in` taken from `H_stream_formation` -- the very function the report uses
  for that stream (`BalanceMath.H:351`) -- and `h_out` from the door, the
  residual is the door's tolerance (run B2 today: 9.6e-10 kW on 12.4 kW).  The
  plant row is `globalEnergyBoundary.W_shaft_kW`.
* If the inlet were admitted and still priced on the vapor root (the defect
  this slice must not create), the witness would carry a residual of
  (1 - x_in)(h_g - h_f) = 0.05 x 37974.22 = 1898.71 J/mol, 1.899 kW against
  3.994 kW of work: `check_energy_closure` reads that in every mode.
* Second law: at one pressure (ds/dh)_P = 1/T > 0 and
  h_out - h_s = (1 - eta)(h_in - h_s) >= 0, so s_out >= s(P_out, h_s) = s_in:
  entropy made is non-negative for every eta <= 1, zero at eta = 1.  When both
  outlet states are on the plateau, exactly
  dS_gen = (1 - eta)(h_in - h_s)/Tsat(P_out).  The ledger row
  (`reports/balances/entropyBalance_byUnit.csv`, outcome HOLDS) prices both
  streams with `S_stream_formation`, the function the unit's own `s_in` now
  comes from, so KPI `dS_gen` (`Turbine.cpp:149-151`, `:268`) and the ledger
  agree.  With the Baumann correction eta_wet < eta: more entropy, same sign.
* `--record` refuses a closure above tolerance; both new cases are recorded
  only with mass, element, energy and second-law rows held.

---------------------------------------------------------------------------

## 5. The cases

### 5.1 Witness: `tutorials/steady/rotating/turbine08_wet_inlet_stage`

One `turbine`, pure water on IF97 (the `constant/` of `rankine03_wet_exhaust`),
1 mol/s (3.6 kmol/h).  Authored inlet `wetSteam`: `P 500000 Pa`,
`vaporFraction 0.95`, `T 424.986243877 K` (the engine's own Tsat, from the
refusal sentence of 1.1 and from props `flashSpec` PVF).  Unit:
`operation { P_out 1 bar; eta 0.85; minInletQuality 0.90; }`.

Saturated states as the ENGINE prints them (props `flashSpec`, pair PVF, run P
of the scratch directory; kJ/kg = J/mol / 18.015):

| P | Tsat / K | h_f | h_g | s_f | s_g |
|---|---|---|---|---|---|
| 5 bar | 424.9862439 | 11532.9388 J/mol (640.185 kJ/kg) | 49507.1587 (2748.108) | 33.518696 J/(mol K) (1.86060) | 122.872763 (6.82058) |
| 1 bar | 372.7559186 | 7520.1183 (417.436) | 48189.2178 (2674.950) | 23.465622 (1.30256) | 132.568902 (7.35881) |

Hand arithmetic:

    h_in  = 11532.9388 + 0.95 (49507.1587 - 11532.9388) = 11532.9388 + 0.95 x 37974.2199 = 47608.4477 J/mol
    s_in  = 33.518696  + 0.95 (122.872763 - 33.518696)  = 33.518696  + 0.95 x 89.354067  = 118.405059 J/(mol K)
    x_s   = (118.405059 - 23.465622) / (132.568902 - 23.465622) = 94.939437 / 109.103280 = 0.8701795
    h_s   = 7520.1183 + 0.8701795 x 40669.0995 = 42909.5350 J/mol
    drop  = 47608.4477 - 42909.5350 = 4698.9127 J/mol            (260.83 kJ/kg)
    w     = 0.85 x 4698.9127 = 3994.0758 J/mol                    (221.71 kJ/kg)
    h_out = 47608.4477 - 3994.0758 = 43614.3719 J/mol
    x_out = (43614.3719 - 7520.1183) / 40669.0995 = 0.8875105     (wetness 11.25 %)
    s_out = 23.465622 + 0.8875105 x 109.103280 = 120.295930 J/(mol K)
    dS    = 120.295930 - 118.405059 = 1.890871 J/(mol K)
    check (1 - eta) drop / Tsat = 0.15 x 4698.9127 / 372.7559186 = 1.890881   (5e-6 apart: IF97's liquid and
          vapor regions are two fits, h_fg and T s_fg differ by 0.2 J/mol at 1 bar)

The door already returns these states today: props `flashSpec` PS at 1 bar with
S = 118.405059497 gives V/F 0.8701795021, H 42909.5350339; PH with
H = 43614.3719315 gives V/F 0.8875105201, S 120.295930415 (run P2, exit 0).

Expected rows at 1 mol/s:

| row | value |
|---|---|
| kpi `W_shaft_kW` / `W_gen_kW` | -3.9940758 / 3.9940758 kW |
| kpi `T_out` = `T_out_isen` | 372.7559186 K |
| kpi `dS_gen` | 1.890871 J/(mol K) |
| kpi `ratio`, `eta_isen` | 5, 0.85 |
| stream `exhaust` `vf`, `H` | 0.8875105, 43614.3719 J/mol |
| stream `wetSteam` `vf`, `H` | 0.95, 47608.4477 J/mol |
| boundary `H_feeds_kW`, `H_products_kW`, `W_shaft_kW`, residual | 47.6084477, 43.6143719, -3.9940758, 0 |
| ledger `S_in`, `S_out`, `S_gen` | 118.40506, 120.29593, 1.89087 W/K, HOLDS |
| advisories | the wet-inlet line; NO erosion advisory (11.25 % < 12 %) |

What the witness proves is LOGIC (the lever rule, eta on the drop, the
identity of the unit's inlet price with the stream's published one) on a
property surface already held to its printed tables
(`tutorials/props/steam/steam01_if97_verification`, 1e-8).  No `anchor` row is
written: the numbers above come from the engine's own legs, not from a table
read in hand.  (From memory the printed tables give 640.1 / 2748.1 and
417.5 / 2675.0 kJ/kg; not re-read here, not to be typed into a README without
the book.)

For S4, the same stage with `baumannFactor 1.0` (arithmetic only): eta_wet
0.7841743, mean wetness 0.0774420, w 3684.7666 J/mol, x_out 0.8951160,
dS 2.720657 J/(mol K).

### 5.2 The four-stage machine: `tutorials/steady/rotating/stages04_steam_turbine_chain`

Spec as C1004 fixed it (design 5.1, decision R1): water on IF97, 1 mol/s,
80 bar and 773.15 K to 0.1 bar, four `turbine` units of equal ratio
(P_out 1504241.237, 282842.7125, 53182.95897, 10000 Pa), eta 0.85 each, plus
the `whole` reference turbine at eta 1 on the twin feed (the form of
`stages03_air_turbine_chain/system/flowsheetDict`).  Stages 3 and 4 declare
`minInletQuality 0.90`; stages 1 and 2 declare nothing.

Stages 1 and 2 are run B's numbers.  Stages 3 and 4 by the arithmetic of 5.1
on the engine's legs (2.828 bar: Tsat 404.6781426 K, legs 9960.7807 / 49040.1185
J/mol, 29.738442 / 126.307165 J/(mol K); 0.5318 bar: 356.0116184 K,
6250.5402 / 47699.8299, 19.983287 / 136.409558; 0.1 bar: 318.9575482 K,
3455.4985 / 46548.7232, 11.695664 / 146.802312):

| stage | P_out / bar | inlet x | x_s | W / kW | outlet x | T_out / K | dS_gen / J/(mol K) |
|---|---|---|---|---|---|---|---|
| 1 | 15.0424 | 1 (773.15 K) | dry | 7.14726 | 1 | 557.302 | 2.32776 |
| 2 | 2.82843 | 1 | on the plateau | 5.25888 | 0.994714 | 404.678 | 2.29327 |
| 3 | 0.531830 | 0.994714 | 0.908845 | 4.17523 | 0.926621 | 356.012 | 2.06960 |
| 4 | 0.100000 | 0.926621 | 0.859844 | 3.52697 | 0.874288 | 318.958 | 1.95138 |

Sum of the four works 20.10833 kW = H(steam) - H(exhaust) = 61239.6973 -
41131.3664 J/mol (to the digits shown).  The `whole` machine at eta 1 gives
22.86476 kW (rankine05's golden 19.4350443 kW at eta 0.85, divided by 0.85), so
the overall efficiency is 0.87945 (above the stage's 0.85) and the sum of the
stage isentropic works over the machine's is 1.03464.  One unit at eta 0.85
gives 19.435 kW and quality 0.8899 (`rankine05`); four stages give 20.108 kW
and 0.8743: the exhaust wetness is 12.57 %, above the 12 % default, so stage 4
prints the existing erosion advisory.  Entropy made: 8.64201 J/(mol K) against
10.7529 for the single unit.

With `baumannFactor 1.0` (S4, arithmetic only): stage efficiencies 0.85,
0.84790, 0.81842, 0.77181; works 7.14726, 5.24585, 4.02139, 3.21593 kW, sum
19.63044 kW (2.4 % less), overall 0.85855, exhaust wetness 11.46 %.

Ownership: C1004's S4 (EduTools) lists `stages04` as its own.  This design
proposes that the ENGINE slice ships it, because it is the only thing in the
suite that would hold the PRODUCED wet-inlet route (a produced stream reaches
the unit through `pinnedPureQuality`'s produced branch and the hand-over
check, an authored one through the pre-solve pass); EduTools S4 then adds the
table rows and the page.  Main decides; if EduTools keeps it, S2 below ships
only `turbine08` and the produced route is unheld until S4 lands.

### 5.3 Cases the change can reach, and why none moves at the default

Nineteen flowsheets carry a `turbine`: `proxy01_gas_loop`, `brayton01`,
`combined01`, `combined02`, `rankine01` to `rankine05`,
`compressorTurbine01_turbo_booster`, `stages03_air_turbine_chain`,
`turbine01` to `turbine07`, `perUnitThermo01_srk_nrtl`.  None declares
`minInletQuality`; every one of their turbine inlets is a vapor today (a wet
one would be refused, 1.1), so each takes: phase clause with limit 1 (today's
branch), `H_real` / `S_real` with `DensityPhase::Vapour` (today's two lines),
no new advisory, no new KPI.  `rankine03/04/05`, `turbine03` to `07` and
`proxy01` have wet OUTLETS: the outlet code is not edited.

Every other case compiles against the changed `UnitAcceptance.H` but takes the
empty-key path: `declaredWetLimit` returns 1.0 without reading the dictionary.

### 5.4 Reach and validation (to be read from `bin/integrate --plan`, not from here)

Files that move in S1 are on a path every flowsheet goes through
(`UnitAcceptance.{H,cpp}`, `FlowsheetAcceptance.cpp`).  The designer's reading:
the behavioral delta is keyed on a word no shipped dictionary contains, so the
reach is the 19 turbine cases, the two new cases, the gates that read the
changed files (`check_unit_acceptance`, `check_pure_fluid_phase_asked`,
`generated_artefacts --check`, the schema gates) and `--gui`
(`gui/schemas/` moves).  If the plan answers "full sweep", the written reason
is the shared acceptance contract, and it needs Vítor's explicit yes; the
slice can also ride a lote that already carries a sweep (five branches are
moving `src/thermo/`).

---------------------------------------------------------------------------

## 6. The gate: `bin/curate/check_turbine_wet_inlet.py` (POST lane, reads the walk's output)

The real defect it would catch: **a wet inlet whose isentropic reference is
not the entropy of the state the stream is published in** -- for instance
`s_in` left on the vapor root while `h_in` is priced right.  Every closure
then HOLDS (the first law closes for any `s_in`; entropy made stays positive)
and the run exits 0 with the wrong work.  It is the turbine form of the
2026-10-21 wet-suction defect.

What it READS (no run of its own), for every shipped turbine unit whose inlet
stream carries 0 < vf < 1: the stream table (`H`, `vf`, `F`), the unit KPIs
(`T_out`, `eta_isen`, `eta_wet` when present, `dS_gen`), the ledger row of
`reports/balances/entropyBalance_byUnit.csv`, and the unit's dictionary.

* arm (a), the plateau identity.  When the real outlet is wet, both outlet
  states sit on one plateau where dh = T ds, so
  h_out - h_s = Tsat (s_out - s_in) and
  eta = dH / (dH + T_out dS), dH = H_in - H_out, dS = (S_out - S_in)/F,
  all published numbers.  Band 1e-5 absolute (measured floor on the witness:
  0.85000065, the IF97 two-region mismatch).
* arm (b), one entropy: KPI `dS_gen` equals the ledger's `S_gen/F` to 1e-6
  relative.
* arm (c), the declaration: the unit's dict declares `minInletQuality` and
  the inlet's `vf` is not below it (a wet stream that reached a turbine
  without the declaration means the acceptance clause was bypassed for a
  PRODUCED stream; `check_unit_acceptance` arm (n) only tries an authored
  liquid).
* a floor: at least the two shipped witnesses are found, or the gate fails
  (an empty walk must not pass).

`check_unit_acceptance` gains arm (p) on scratch copies of the witness, as its
arms (n) do: quality above the minimum runs; below it refuses with R2;
`vaporFraction 0` refuses with R1; a mixture refuses with R4; the key absent
refuses with the sentence of 1.1 byte for byte; `minInletQuality 0` and `1.2`
refuse with R5.

Sabotage tests (each by hand, restored, rebuilt):

* S-a: in the wet branch use `S_real(..., DensityPhase::Vapour)` for `s_in`.
  Expected on the witness: W 2.5785 kW instead of 3.9941, outlet quality
  0.92232; energy closure HOLDS, second law HOLDS; arm (a) FAILS (implied eta
  0.5487 against 0.85) and arm (b) FAILS (KPI 1.2207 against ledger 5.6884
  J/(mol K)).
* S-b: use `H_real(..., Vapour)` for `h_in` too (the unit as it would be if
  only the acceptance were relaxed).  Expected: unit residual 1898.71 J/mol,
  45 % of the work: `check_energy_closure` FAILS; arm (a) FAILS.
* S-c: `admitted = true` whenever the key is declared (limit ignored).
  Expected: arm (p) FAILS ("below the minimum: ran to exit 0").
* S10 of `check_unit_acceptance` (`a.phases.liquid = true` in the turbine)
  must still fail its three arms.

---------------------------------------------------------------------------

## 7. E7: what it asks, what the code does today, and why it is not this slice

**It is not in the C1004 note.**  That note holds E1, E2, E3, V1 and E4 (its
addendum).  E7 is a request of C1005's design
(`docs/design/c1005-steam-cycle-equipment-3d.md:291-295`), restated by its
review (`docs/reviews/2026-12-20-c1005-design-review.md:252-278`, finding 6) and
kept by decision R6/R7 (`c1005-...md:684-687`).  The "5 bar lines" of the
backlog row are the ROWS of the deaerator's pressure experiment at 5 bar
(experiment 4, `c1005-...md:437-440`), not pipes.

It asks two things:

1. Code: the Henry out-of-window advisory judged at the CONVERGED state and
   naming that temperature and its factor (it used to name a solver iterate,
   and to fire when the answer was inside the window).
2. Data: Henry records of O2, N2, CO2 in water valid to about 450 K (a
   temperature form with a maximum; van't Hoff with a constant heat of
   solution rises without limit), as a SECOND record a case selects.

What the code does today (three runs on scratch copies of
`tutorials/steady/absorption/deaerator01_single_stage`, all exit 0):

| run | converged T | result JSON `advisories` on the Henry pairs | ASSUMPTIONS AND CAVEATS block | `summary.flags` |
|---|---|---|---|---|
| 1 bar, 85 kmol/h steam (shipped) | 372.724 K (inside 273-373) | 3 entries, all `status "trial"`, T = 406.253 K | "none raised about the answer"; THE SOLVER'S PATH (3) | "3 validity/warning advisories; first: evaluated at T = 406.253 K ..." |
| 5 bar, 85 kmol/h (no vent: vf 0) | 380.452 K | 3 trial (424.986 K) + 3 `accepted` at 380.452 K, O2 factor 3.46481 | lists the three accepted | counts 6, quotes the trial first |
| 5 bar, 250 kmol/h (vent 69.1 kmol/h) | 424.974 K | 3 trial (424.986 K) + 3 `accepted` at 424.974 K, O2 factor 5.55264 | lists the three accepted | counts 6, quotes the trial first |

So request 1 is ALREADY TRUE where the generator reads: the advisory log
stamps `trial` / `accepted` and promotes the answer's raise
(`src/core/Advisory.H:253-285`, PO-02 of 2026-11-12; the flash and mixer
searches open trial frames, `src/unitOperations/flash/SpecifiedFlash.cpp:452`,
`AdiabaticFlash.cpp:193`).  The review of 12-20 and the S1b finding read the
console line and the first advisory, which still show the iterate.  **The
5 bar rows do not wait for the engine to carry their mark**: the generator
`bin/curate/c1005_steam_equipment_runs.py` can mark a row "outside the
record's window" from an advisory with `status "accepted"` and locus
`Henry pair '...'` today.

What is still wrong, in order of size:

* (a) `advisoryFlags` counts trial and accepted alike and quotes the first
  (`src/postProcessing/views/CaseSummary.cpp:338-350`): the same run says "none
  raised about the answer" in one block and "3 ... advisories; first:
  evaluated at T = 406.253 K" in its summary, which the GUI shows.  A few
  lines, outside `src/thermo/`.  Reach: the summary text of every case that
  carries a trial advisory (no KPI, no stream).  ITS OWN SLICE (E7-a), not
  E1's: different files, different reach, a text-only validation.
* (b) the `[henry]` console line is printed on the first raise of the
  process, which is the trial (`src/thermo/henrysLaw/HenrysLaw.cpp:136-140`;
  the fix is `echoUnderTrial = false`).  One argument, but in `src/thermo/`:
  BLOCKED by the limit of this session.
* (c) one accepted entry per pair and side per pass, the FIRST, not the worst
  and not one per unit (`HenrysLaw.cpp:92-97` says so itself).  Enough for a
  one-unit deaerator; a different slice, also in `src/thermo/`.
* (d) the data half: a new record under `data/standards/` and a new `model`
  word with its evaluator in `src/thermo/henrysLaw/`, plus a primary source
  read in hand.  BLOCKED twice by the limits, and by the reading.  Until it
  lands the 5 bar NUMBERS (residual oxygen priced with H at 5.55 times H_ref
  by extrapolation) stay marked and unanchored.

---------------------------------------------------------------------------

## 8. Documentation owed in the same lote (CLAUDE.md section 3)

1. Theory Guide, `docs/theoryGuide.tex`:
   * `\subsection{A turbine on its outlet pressure}\label{sec:turbine-pout}`
     (`:42207`): its "Validity: a vapour inlet" sentence gains "or wet steam
     down to a declared quality, Section~\ref{sec:turbine-wet-inlet}".
   * NEW `\subsection{A turbine stage fed with wet steam}\label{sec:turbine-wet-inlet}`,
     directly after `sec:turbine-pout` and before `sec:machine-stages`
     (`:42229`): the equations of 2.1 as implemented, with the file names; the
     acceptance clause and its key; validity (pure-fluid package; equilibrium
     expansion; constant eta; no supersaturation, no moisture loss, erosion
     only as the existing advisory); the witness with the hand arithmetic of
     5.1; source: the first and second law and the IF97 surface
     (`\cite{IAPWS_R797}`, bibliography `:55091`); NO citation for the
     moisture loss until one is read.
   * `sec:machine-stages` (`:42229-42300`): one sentence, the steam chain and
     `stages04`.
   * the generated table `docs/theoryGuide-unitAcceptanceTable.tex` (turbine
     row, by the generator).
2. The block's Theory link: `gui/src/case/modelDocs.ts:176`
   (`turbine: "ch:rotating"`).  The new subsection lies inside that chapter,
   so the link already opens the right place; S3 checks it and changes
   nothing unless the architect prefers `sec:turbine-wet-inlet`.
3. Tutorials Guide and catalogue: `docs/tutorialsGuide-steady.tex` (entries
   for `turbine08_wet_inlet_stage` and `stages04_steam_turbine_chain`, by its
   generator, beside `:20895` and `:20944`); `docs/tutorials-catalogue.md`
   (two lines beside `:706-709`).
4. `docs/ai`: `docs/ai/unit-ops.md` (the `turbine` prose at `:1191-1208` and
   the generated region `:1210-1221`); `docs/ai/capabilities/heat-pressure.md`
   (`:20-21`); `docs/ai/registry-reference-units-i-v.md` and
   `docs/ai/schemas-reference.md` (generated from the schema); the capability
   index if it lists keys.
5. Also true only if edited: `docs/userGuide.tex` `sec:rotating` (`:2068`),
   one sentence; `src/unitOperations/rotating/Turbine.H` description
   (`:31-69`, "Credo-pure gas-phase turbine", no `P_out`, no moisture key: it
   is already stale).
6. Text another session owns and that becomes false or stale; Main tells
   EduTools, the engine slice does not rewrite lessons:
   `gui/src/ui/methods/rankineCycleLesson.ts:249-255` (limit `wet-inlet`: "The
   turbine accepts a vapor and nothing else (Turbine.cpp:64)"), `:241-247`
   (limit `no-moisture-penalty`), `rankineCycleFacts.ts:110`.
7. LINE CITATIONS into `Turbine.cpp` that a shift would break (tests and gates
   read them): `gui/tests/rankineSources.test.ts:135-137` (`:186` "ProcessStream
   out;", `:210-235` "ANNOUNCED only", `:64` "THE INLET MUST BE A VAPOUR");
   `docs/theoryGuide.tex:1296` (`:161`), `:6844` (`:81, 130`), `:29291`
   (`:82--112`), `:42246` (line 84, 154);
   `bin/curate/check_lesson_knob_domains.py:235` (`:83`);
   `docs/ai/packs/pressure.md:72`, `:265` and `docs/ai/brief-sources.md:10`
   (`:78-86`, already drifted).  S1's brief: keep every cited anchor on its
   line (new code goes into `IsentropicCore.{H,cpp}` as an appended helper,
   the acceptance call and the two inlet lines are edited in place without
   changing the line count, the announcement goes after `Turbine.cpp:242`); if
   one line cannot be held, re-point its citations in the same commit and say
   which.
8. BRAIN.md row "Flowsheets and recycle" or a new line under WHAT CHANGED
   LAST with its WEAK line; `BACKLOG.tsv` rows C1004 and C1005 (the E7
   finding of section 7); PDFs rebuilt by the architect; `make wasm-gui` after
   the lote lands (never two at once).

---------------------------------------------------------------------------

## 9. Building slices (each about 60 tool calls; Sonnet builds, in a worktree)

**S0 -- independent review of this design against the code** (Fable/Opus, no
build).  Closes with: findings, each with file:line; a verdict on 3.3 and on
the ownership of `stages04`.

**S1 -- the engine** (COMPILE: one `make all`, the only heavy job).
Owns: `src/unitOperations/UnitAcceptance.H`, `UnitAcceptance.cpp`,
`src/unitOperations/flowsheet/FlowsheetAcceptance.cpp`,
`src/unitOperations/rotating/Turbine.cpp`, `Turbine.H`,
`IsentropicCore.H`, `IsentropicCore.cpp`.
Does: 3.3 (clause, limit, JSON), 3.4 (R1 to R5), 2.1 (the two inlet lines
behind `x_in < 1`), 3.5 (advisory, `vf_isen`).
Smallest evidence: (i) the dictionary of 5.1 in a scratch directory, run with
the worktree's `./choupoSolve` (never `runCase`: it runs the primary binary),
gives W 3.99408 kW, exhaust vf 0.887511, `dS_gen` 1.89087, energy residual 0,
ledger HOLDS; (ii) run B's scratch chain with `minInletQuality 0.90` on stages
3 and 4 exits 0 with the table of 5.2; (iii) the dictionary of run A WITHOUT
the key refuses with the text of 1.1, compared with `diff`; (iv)
`choupoSolve --describe-units` differs from the primary's only in the
turbine's `wetDownTo` and `remedy`; (v) `bin/runTests` on the 19 turbine cases:
PASS, no `expected` touched; (vi) `bin/curate/check_pure_fluid_phase_asked.py`
and `check_unit_acceptance.py` (the latter is expected red on arm (m) only,
generated text, closed by S2).

**S2 -- cases, gate, generated artefacts** (no compile; needs S1's binary).
Owns: `tutorials/steady/rotating/turbine08_wet_inlet_stage/**`,
`tutorials/steady/rotating/stages04_steam_turbine_chain/**` (if Main gives it
to the engine slice), `bin/curate/check_turbine_wet_inlet.py`, its line in
`bin/curate/suite_lanes.txt`, `bin/curate/check_unit_acceptance.py` (arm (p),
header text), `bin/curate/gen_unit_acceptance_docs.py`, the three generated
artefacts of 3.3, `gui/schemas/operations/turbine.schema.json`, the generated
registry and schema references, the two cases' pins (`bin/choupo-import --pin`).
Uses the `choupo-record` skill for every dictionary.  READMEs carry the hand
check of 5.1 / 5.2 marked to golden rows; headers carry no result number.
Smallest evidence: `bin/runTests --record` on the two cases with mass,
element, energy and second-law rows held; the gate green; sabotages S-a, S-b,
S-c each red on the arm named in section 6 and restored (one `make all` each:
S-a and S-b may share a build only if reported separately); `generated_artefacts
--check`; `case_manifest --check`; `check_readme_numbers`,
`check_header_numbers`, `check_schema_coverage`.

**S3 -- documentation** (no compile; PDFs by the architect).
Owns: `docs/theoryGuide.tex` (the three places of 8.1),
`docs/tutorials-catalogue.md`, the Tutorials Guide regeneration,
`docs/ai/unit-ops.md` (prose), `docs/ai/capabilities/heat-pressure.md`,
`docs/userGuide.tex`, any citation re-pointing S1 declared.
Smallest evidence: `check_theory_citations`, the label resolves
(`sec:turbine-wet-inlet`), `modelDocs` test for the turbine link,
`generated_artefacts --check`, the text gates of the preflight.

**E7-a -- the summary flags** (COMPILE; its own lote line, after or beside).
Owns: `src/postProcessing/views/CaseSummary.cpp` (`advisoryFlags` skips or
separately counts `status "trial"`).  Evidence: the deaerator at 1 bar prints
no flag that quotes 406.253 K; reach read from the plan (summary text).
A gate if one is wanted: a run whose caveat block says "none raised about the
answer" has no `advisory` flag (reads the shipped deaerator's output).

**S4 -- the Baumann correction** (COMPILE).  NOT briefed until one text that
states the rule is read in hand and its definition of mean wetness is written
into this design.  Owns then: `Turbine.cpp`, the schema,
`tutorials/steady/rotating/turbine09_wet_stage_baumann/**`, a gate arm
(eta_wet = eta (1 - a ybar) from published rows), Theory Guide paragraph with
the citation.

Order: S0, S1, S2, S3 into one lote (preflight on the merged, built lote);
E7-a independent; S4 later.  E2 / E3 / E4 of C1004 are other slices.

---------------------------------------------------------------------------

## 10. Open questions, and what the reviewer should attack first

Attack first:

1. **The acceptance clause (3.3).**  Is the default path identical for all 63
   unit types in text and in control flow (`UnitAcceptance.cpp:195-213`)?  Is
   a key name in `Phases` the right carrier, or does the reviewer find a
   reader of `acceptance()` this design missed (three were found: 1.1)?  Does
   the pre-solve pass have the unit's dictionary in the shape `operation { }`
   at `FlowsheetAcceptance.cpp:89-91` for a unit inside a sector?  And the
   reach: is a full sweep owed (5.4)?
2. **The inlet price (2.1).**  `H_stream_formation` / `S_stream_formation`
   blend the legs at the stream's T; the door builds the outlet plateau from
   Tsat(P).  They agreed to twelve digits on ONE stream (1.3).  What does a
   produced stream carry when its T is at the edge of the 1e-8 band, and
   through a recycle?  Should the inlet go through the door instead
   (`specifiedFlash` PVF at (P_in, x_in)), at the price of a second home
   beside the report's?  And is "pure-fluid package only" (R4) the right cut,
   or should a wet mixture inlet be priced by `rotating::outletH` / `outletS`
   at (T_in, P_in, y) in the same slice?
3. **The gate's identity (6, arm (a)).**  It holds only where the REAL outlet
   is wet and rests on dh = T ds along a plateau that IF97 honors to 6.5e-7.
   Is 1e-5 the right band, and what holds a wet inlet whose real outlet is
   dry (a reheated or very efficient stage)?  Is a gate that needs the ledger
   CSV reading "output a run already produced" in every `bin/runTests` mode?

Open questions:

* Q1.  `stages04`: engine slice or EduTools S4 (5.2)?
* Q2.  Wet MIXTURE inlets, and whether `minInletQuality` is then a mole or a
  mass fraction (`maxExhaustMoisture` is mass, `Turbine.cpp:214-217`; the
  contract's `vf` is molar).
* Q3.  `minInletQuality` has no lower engineering floor: 0.3 is admitted if
  declared (a flashing two-phase expander).  Announce below some value, or
  leave it to the case?  No source was read for a number.
* Q4.  Baumann: the definition of mean wetness, the source, and whether the
  engine should carry it at all or keep "no moisture loss" as a named limit
  (the chapter's reheat arithmetic divides by ONE stage efficiency; with
  eta_wet per stage that sentence changes).
* Q5.  The work-specified branch (`W_shaft`) with a wet inlet is covered by
  logic only (same door); S2 should add one round-trip row (the witness's W as
  `W_shaft` returns 1 bar) or the gate should refuse the combination.
* Q6.  Line-number discipline for the lesson citations (8.7): hold the lines,
  or re-point and move the vitest pins in the engine slice?
* Q7.  E7-a changes the summary text of every case with a trial advisory:
  does any gate or golden read `summary.flags`?  Not checked here.
* Q8.  A wet-inlet turbine with `sizing` or economics blocks: the sizing
  sheets read `W_shaft_kW` only (`src/postProcessing/sizing/RatedMachineSize.cpp:177`);
  E3 (volume flow) would need the two-phase volume.  Not this slice.

Not read for this design: any paper or textbook (none is reachable here); the
GUI sources beyond the lines cited; `bin/integrate`.  Not run: any build, any
test suite, any vitest.  Scratch runs: A (wet authored inlet, exit 2), B (four
stages, exit 2), B2 (two stages, exit 0), P and P2 (props `flashSpec`, exit 0),
D1, D5, D5b (deaerator at 1 and 5 bar, exit 0).
