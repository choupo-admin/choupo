# C631 -- the heat of the aqueous reactions in the stream enthalpy, and strong titrants on the reactive package

> **KIND: DESIGN (architecture item).  Status: PROPOSED, REVISED after the
> independent review (`~/.cache/choupo/c631/design-review.md`, verdict ADOPT
> WITH CHANGES); nothing built.**  Section 11 says what the review changed and
> what was not taken.
> Slice S3 of C629 (`c629-feed-ph-by-dose.md` section 8).  Engine read on
> `main` at `925cc44f6d`; every engine fact carries the `file:line` it was
> read at, every "measured" a scratch run named in section 9.  No `src/` line
> was changed and no gate was run.  "Reactive package" below means the
> REACTIVE speciation shape of `formulation electrolyteGammaPhi`
> (`src/thermo/ThermoPackageBuilder.cpp:2056-2061`), not the molality shape
> (Pitzer, eNRTL, the NaOH-water correlation).

Two defects, one area:

* **(a)** a neutralisation leaves the temperature unchanged: the stream
  enthalpy of the reactive package is a sum over APPARENT components and
  does not know how far the aqueous reactions went;
* **(b)** NaOH, KOH and HCl cannot be dosed on this package: one is refused
  in the enthalpy, two have no bridge to their ions.

## 0. Decision

1. **The heat of an aqueous reaction is the temperature derivative of the
   K(T) the solver already evaluates**: `dH_r(T) = R T^2 d(ln K_r)/dT`, taken
   analytically from the one function `SpeciationSolver::logK_T`
   (`src/thermo/electrolyte/SpeciationSolver.cpp:743`).  No second number is
   stored or read: an analytic K(T) gives a T-dependent heat, a van't Hoff
   record gives its `dH`, a flat K gives zero and is announced as it is today.
   K(T) and H agree by construction.
2. **It enters the LIQUID enthalpy of the package, as a state function**:
   `H_liquid_formation(T, x)` gains one term, the reaction enthalpy of the
   solved speciation measured from each component's reference form.  No unit
   adds a heat.  A unit inherits it only if it prices on the formation
   surface, and three gates decide that today from a fact NaOH lacks
   (section 1, B1): S3a moves them to the package's predicate.
3. **Today's component legs are kept as the level.**  The term is evaluated
   only when a BRIDGED component is present; otherwise it is exactly 0 and no
   speciation runs.  The reference form is a property of the RUNG that prices
   the component, not of its class (section 4.2).
3b. **Entropy gets the term's exact partner, `H_rx / T`**, in the same slice;
   what remains wrong in the reactive liquid's entropy is C612's and is
   announced (section 4.5).
3c. **No cache.**  Measured on the sour-water columns: 22 and 54 liquid-
   enthalpy calls per run against 85 056 and 15 262 speciations
   (section 1).
4. **A strong electrolyte on the reactive package is priced on the
   ion-derived leg** `sum nu (hfAq + cpAq (T - 298.15 K))` over its declared
   bridge, the law the molality shape already uses; a bridge species the
   solver itself DERIVES (OH-) takes its enthalpy from its masters, water and
   K(T), so it has one enthalpy in H, not two.  A nonvolatile is never priced
   on a solid-datum liquid proxy.
5. **Data**: `NaOH.dat`'s `dissociatesTo { Na 1; OH 1; }` is right and stays;
   `KOH.dat` gains `dissociatesTo { K 1; OH 1; }`; `HCl.dat` gains
   `aqueousMapping ( { species H; nu 1; } { species Cl; nu 1; } )`.  No new
   grammar.
6. **Anchor**: the heat of ionisation of water, 13 345 cal/mol at 25 C
   (Parker 1965, p. 1).  The law gives 56 359 J/mol, 0.94 % above it; the
   difference is K_w(T)'s, found by this design and not corrected by it.

## 1. What the engine has today (read, with the line)

| fact | where |
|---|---|
| The reactive package is an IDEAL molecular `gammaPhi` base (it owns H, density, stream plumbing) that adopts the `ReactiveVLE` engine | `src/thermo/ThermoPackageBuilder.cpp:2064-2074` |
| Its liquid enthalpy is the general loop: `sum x_i * speciesPhaseEnthalpy(i, T, liquid)`, a function of the apparent composition alone | `src/thermo/ThermoPackage.cpp:1890-1898` |
| The single-salt branch above that loop is taken only when the activity model is an `ElectrolyteModel` (the molality shape); the reactive base's is `ideal` | `src/thermo/ThermoPackage.cpp:1838`, `:145-146` |
| That branch prices the salt on the aqueous ion reference, `aqueousSaltEnthalpy(m, T)`, and announces "L_phi OFF ... valid at low molality" when the salt is not calorimetrically fitted | `src/thermo/ThermoPackage.cpp:1849-1868`; `src/thermo/electrolyte/ElectrolyteModel.H:126-127` |
| The ion sum has one home: `ionAqReference` returns `hfAqSum = sum nu hfAq`, `cpAqSum = sum nu cpAq` (cpAq defaults to 0) | `src/thermo/electrolyte/SaltFromCatalogue.H:676-690` |
| A component's liquid leg: dissolved/crystalline rung if a `dissolutionEnthalpy` exists, else `h_formation(T, "liquid")` if it has a liquid Cp, else the Watson-slope fallback | `src/thermo/ThermoPackage.cpp:1951-1966`, `:1990-1999` |
| The fallback is FORBIDDEN to a `role nonvolatile;` component: the refusal text of defect (b) | `src/thermo/Component.cpp:1625-1634` |
| K(T): priority analytic > `dH` (van't Hoff) > flat, all anchored on `logK25`; each form is listed in the result (`flatK`, `analyticK`, `vantHoffK`, `extrapolated`) | `src/thermo/electrolyte/SpeciationSolver.H:92-101`, `:402-406`, `:535-548`; `SpeciationSolver.cpp:728-743` |
| A reaction entry carries `logK25`, `hasDH`, `dH` [J/mol] and the optional analytic coefficients; the same four on a gas-liquid entry | `src/thermo/electrolyte/SpeciationSolver.H:192-196`, `:207-211` |
| The liquid speciation door from apparent amounts (`solvePH`, stoichiometric totals); it throws on a material with no solvent water | `src/thermo/electrolyte/ReactiveVLE.cpp:222-250` (water at 226-230) |
| A resolved state is priced phase by phase, the liquid at its own composition `x`, through `H_stream_formation(T, P, 0, x)` | `src/unitOperations/flash/StreamEquilibrium.H:1219-1221`; `ThermoPackage.cpp:2164-2166` |
| The one door units price a stream through (`priceState`: split, then `hOfState`) | `src/unitOperations/flash/StreamEquilibrium.H:1464-1480` |
| PRECEDENT, package level: the acetic vapour dimer, an equilibrium inside a phase, is priced in the vapour enthalpy by the package and announced | `src/thermo/ThermoPackage.cpp:882`, `:900` |
| PRECEDENT, unit level: one flash still adds `vapDimerMolPerMolFeed * dimDH_J` itself | `src/unitOperations/flash/IsothermalFlash.cpp:396` |
| The doser announces "T_out ... EXCLUDES the heat of the aqueous reactions" | `src/unitOperations/mixer/ReagentDoser.cpp:374-377` |
| The bridge: `aqueousMapping`, else `dissociatesTo` converted to the same list | `src/thermo/Component.cpp:178-195` |
| Masters are DERIVED: the union of the bridges' targets "less H and OH -- the mediators every family shares" | `src/thermo/ThermoPackageBuilder.cpp:1299-1302`, `:1322-1328` |
| Classification: an `aqueousSpeciation` fact first; else a component with a bridge is `ApparentElectrolyte`; else `role nonvolatile` is `Nonvolatile`; else `Unknown`, refused in an electrolyte system | `src/thermo/SystemClassifier.cpp:68-83` |
| The classifier is called from the builder's electrolyte path only | `src/thermo/ThermoPackageBuilder.cpp:1188` (the one caller in `src/`) |
| The liquid ENTROPY has no reaction term and refuses an electrolyte liquid of the molality shape | `src/thermo/ThermoPackage.cpp:2218-2224` |

Records (each value with its own source line in the record):

| record | content |
|---|---|
| `data/standards/chemistry/HAc-formation.dat` | `Acetate + H = HAc`, `logK25 4.756; dH 410;` (Goldberg, Kishore & Lennen 2002) |
| `.../NH3aq-formation.dat` | `NH4 - H = NH3aq`, `logK25 -9.252; dH 52090;` (source line: "delta_h 12.48 kcal") |
| `.../water-dissociation.dat` | `OH = H2O - H`, `logK25 -14; dH 56400; analytic ( 293.29227 0.1360833 -10576.913 -123.73158 0 -6.996455e-05 )` |
| `.../aceticAcid-dissolution.dat` | `CH3COOH(g) = CH3COOH`, `logK25 3.61; dH -51500;` |
| `data/standards/species/{H,OH,Na,K,Cl}.dat` | `hfAq` 0, -229990, -240120, -252380, -167160 J/mol; `cpAq` 0, -148.5, 46.4, 21.8, -136.4 J/(mol K) |
| `.../species/{Acetate,NH4}.dat` | `hfAq` -486010, -132510 J/mol; NO `cpAq` |
| `data/standards/components/NaOH.dat:24-25` | `role nonvolatile; dissociatesTo { Na 1; OH 1; }`; `Hf_298` top-level, no `standardThermochemistry`, no liquid Cp |
| `.../components/KOH.dat:19-48` | `role nonvolatile;` `standardThermochemistry { ... referenceState pureSolid; }`, a `liquidHeatCapacity` that is "the solid Cp as a FLAGGED proxy"; NO bridge |
| `.../components/HCl.dat:18-38` | `role solute;` gas `standardThermochemistry`; NO bridge, NO `aqueousSpeciation` |
| `.../components/NH3.dat:160-161`, `aceticAcid.dat:127-128` | `aqueousMapping ( NH4 1, H -1 )`; `( Acetate 1, H 1 )` |

### Measured (scratch runs, section 9)

**N1, `doser01` as shipped.**  Inlet pH 3.5418155; "the inlet lacks 85.3672
eq/h"; titrant 0.998484 eq/mol; dose 291.20221 kg/h = 85.367239 eq/h;
outlet pH 6, residual 2.17e-12; `T_out 298.15 K -- EXCLUDES the heat of the
aqueous reactions`.

**N2, concentrated mixer (defect a).**  Package of `doser01`; `acidFeed` =
2 kmol/h acetic acid in 96 kmol/h water, `base` = 2 kmol/h NH3 in 10 kmol/h
water, both 298.15 K, one `mixer`.

| stream | T, K | H_kW | pH | species, kmol/h |
|---|---|---|---|---|
| acidFeed | 298.15 | -7906.25996882 | 2.347349 | HAc 1.99162476, Acetate = H = 0.00837524 |
| base | 298.15 | -832.067933914 | 12.191902 | NH3aq 1.997412076, NH4 = OH = 0.002587924 |
| adjusted | **298.15** | -8738.32790273 | 7.004000 | Acetate 1.991026958, NH4 1.991026954, HAc 0.008973042, NH3aq 0.008973046 |

`H(adjusted) = H(acidFeed) + H(base)` to the last printed digit, and the
outlet is at the inlets' temperature while 1.98 kmol/h of acid was
neutralised.  With both inlets at 303.15 K the outlet reads -8726.64805031
kW at 303.15 K, so the outlet's heat capacity on today's surface is
2.33597 kW/K.

*What the records' own numbers say is missing.*  Per derived species, the
enthalpy of formation from the masters is 410 (HAc), 52 090 (NH3aq) and
56 359 J/mol (OH, the analytic K_w at 298.15 K, below).  Summed over the
three speciation blocks: acidFeed 816.57, base 104 191.05, adjusted 471.10
kJ/h.  The reactions released 104 536.5 kJ/h = **29.04 kW**; on 2.33597 kW/K
that is about **12.4 K** (first order: it ignores the shift of the
equilibria with T, which the built law will include).  The net reaction is
HAc + NH3aq = Acetate- + NH4+, -410 - 52 090 = -52 500 J/mol.

**N3, NaOH as titrant (defect b).**  `doser01` with NaOH added to
`components`, its record and `species/Na.dat` copied in, titrant
`{ NaOH 0.005; water 0.995; }`.  The resolver accepts it (`[resolver] NaOH:
apparent electrolyte (typed bridge to ionic species)`, masters `Acetate NH4
Na`), then the first enthalpy call refuses, exit 2:

> `Component 'NaOH': liquidHeatCapacity missing, and this component is
> declared `role nonvolatile;` -- the ideal-gas fallback the engine uses for
> a dissolved permanent gas is FORBIDDEN here (a nonvolatile's enthalpy must
> not route through the ideal-gas reference).  Give it a liquidHeatCapacity
> block, or price it on the solid/aqueous rung.  (Refused on the
> formation-datum liquid leg.)`

A probe with a placeholder liquid Cp added to the scratch copy meets a
SECOND refusal: `Component 'NaOH': h_formation needs standardThermochemistry
block in .dat`.  Following the first message's remedy does not get a run.

**N4, KOH as shipped.**  Refused at the build, exit 2: `chemistry set cannot
map all aqueous species back to the declared apparent-component basis -- no
derived master carries the marker element 'K' of apparent component 'KOH'`
(the resolver had classified it `nonvolatile (no aqueous role declared)`).

**N5, KOH with a scratch bridge** `dissociatesTo { K 1; OH 1; }` and a 2 wt %
titrant.  It RUNS: the inlet lacks 85.3672 eq/h; 0.998998 eq/mol; dose
239.71668 kg/h = 85.367239 eq/h (the same equivalents as N1, to eight
figures: the bridge delivers one equivalent of base per mole); outlet pH 6,
residual 1.65e-13; `T_out 298.15 K`.  **Finding:** the run prices dissolved
KOH on its solid formation datum plus the solid-Cp proxy, with no heat of
solution and no announcement.  A bridge line alone would ship a silent
wrong leg.

**N6, HCl as shipped.**  Refused by the resolver, exit 2: `component 'HCl'
carries NO aqueous-speciation fact, inside an electrolyte system -- curate
`aqueousSpeciation none;` ... or `aqueousSpeciation <setName>;``.

**The heat of water's ionisation, four readings.**

| reading | J/mol | against Parker |
|---|---|---|
| Parker 1965, p. 1: 13 345 cal/mol (x 4.184) | 55 835 | -- |
| CODATA key values (file p. 3): -230.015 - (-285.830) kJ/mol, each +/- 0.040 | 55 815 | -0.04 % |
| `water-dissociation.dat`, the stored `dH` (not the form the solver uses: analytic wins) | 56 400 | +1.01 % |
| the SAME record's analytic K(T), differentiated at 298.15 K (the law of this design) | 56 359 | **+0.94 %** |

The analytic form gives 59 260 J/mol at 283.15 K and 49 863 at 333.15 K: the
heat of neutralisation falls by about 190 J/(mol K), which a constant `dH`
cannot say.

### Measured after the review (scratch runs, section 9)

**B1, the surface gates.**  `Mixer::solve` prices on the formation surface
only if EVERY component of the package has `hasGibbsData()`
(`src/unitOperations/mixer/Mixer.cpp:83-85`), else on the sensible surface
`thermo.Hliquid(T, z, Tref)` (`:150-151`), and prints which
(`:871-872`).  `ThermoPackage::hasEnthalpyDatum` has two routes, a
`standardThermochemistry` block or the single-salt model's ion reference
(`src/thermo/ThermoPackage.cpp:1783-1806`); NaOH on the reactive package has
neither.  The same `hasGibbsData()` question is asked in nine unit files:
`Mixer.cpp`, `IsothermalFlash.cpp`, `MultiStreamHX.cpp`, `ReactionHeat.cpp`,
`GibbsReactor.cpp`, `CSTR.cpp`, `PFR.cpp`, `BatchCrystalliser.cpp`,
`BatchReactor.cpp` (grep).  N2 did not meet this: its four components all
carry the block.

**P1, where the time of a reactive column goes** (callgrind on the primary
binary, scratch copies; counts are exact, instructions are Ir):

| case | wall, s | program Ir | `SpeciationSolver::solve` calls | their Ir | `H_liquid_formation` calls | `H_stream_formation` calls |
|---|---|---|---|---|---|---|
| `column13_sour_water_stage_identity` | 0.30 | 4.317e9 | 15 262 | 4.008e9 (92.9 %) | 54 | 89 |
| `stripper01_sour_water` | 0.94 | 25.871e9 | 85 056 | 24.987e9 (96.6 %) | 22 | 25 |
| `stripper02_sour_water_h2s` | 2.93 | 47.109e9 | 153 547 | 45.363e9 (96.3 %) | 22 | 25 |

One speciation costs 263 000 to 295 000 Ir (about 11 microseconds on
stripper01's wall time).  The columns run `model simultaneous` with constant
molar overflow: "no stage energy balance" (`stripper01` log), the reboiler
duty is the remainder of the stream balance.  So the liquid enthalpy is
asked for products and reports only; one more speciation per call adds 22
to 85 056 (0.03 %).  The speciation's own loop stops at a worst residual of
1e-12 (`SpeciationSolver.cpp:1864`).

**P2, the reactive-shape cases** (every tutorial with `formulation
electrolyteGammaPhi`, a `volatiles` list and a flowsheet; each run in a
scratch copy): 21 run, one is a shipped refusal (`flash15`).  Class as the
resolver printed it; record facts by a text scan of the case's own records
(a scan, not the engine's rung choice: the code-built table is S3a's Step 0).

| case | bridged components, as classified | solids / organic | second law today |
|---|---|---|---|
| column13 | CO2, NH3 molecular reactive | -- | HOLDS |
| stripper01 | CO2, NH3 molecular reactive | -- | VIOLATES |
| stripper02 | CO2, NH3, H2S molecular reactive (H2S: "no liquidHeatCapacity", fallback announced) | -- | VIOLATES |
| analysis01, analysis02 | CO2 molecular reactive; CaCO3, CaCl2 APPARENT ELECTROLYTE | -- | NOT_JUDGED |
| flash09 | NH3 | -- | HOLDS |
| flash10, flash11 | aceticAcid | -- | HOLDS; sweep not judged |
| flash12, flash25, doser01 | aceticAcid, NH3 | -- | HOLDS; sweep not judged; HOLDS |
| flash13 | aceticAcid, NH3 | -- | VIOLATES |
| flash14, flash18 | CO2; CaCO3 MOLECULAR REACTIVE `[carbonate]` | -- | NOT_JUDGED |
| flash16 | CO2; CaCO3 molecular reactive, priced "dHsoln(CaCO3): -24.5098 kJ/mol from the ADMITTED solid phase" | calcite | NOT_JUDGED |
| flash17 | aceticAcid | organic | HOLDS |
| flash19 | CO2; CaCO3 as flash16 | calcite, organic | NOT_JUDGED |
| flash21 | CO2; NaCl APPARENT ELECTROLYTE (record carries `dissolutionEnthalpy`) | -- | NOT_JUDGED |
| marcilla01 | NaCl MOLECULAR REACTIVE `[NaClSalt]` (record carries `dissolutionEnthalpy`) | organic | NOT_JUDGED |
| marcilla02 | NaCl as marcilla01 | halite, organic | NOT_JUDGED |
| basis01 | CO2, NH3 | -- | NOT_JUDGED (1 holds, 2 not judged) |

The same salt is "apparent electrolyte" in one case and "molecular reactive"
in another (NaCl, CaCO3).  A reference form read from the CLASS, as the first
version of 4.2 did, would have refused or mispriced shipped cases.

**P3, HCl with a scratch bridge.**  As a liquid titrant to pH 3 into the
acetic feed it runs: 125.44232 kg/h, -16.913337 eq/h, residual 1.31e-10,
`T_out 298.15 K`; the leg it was priced on was not announced.  Listed in
`volatiles`, exit 2: `ReactiveVLE: volatile apparent component 'HCl' has NO
gas-liquid equilibrium record (chemistry/, recordType gasLiquidEquilibrium,
gasSpecies 'HCl') -- curate the record ... before declaring it volatile.`
The remedy is in the message; refusal 7 needs no new text.

## 2. Settled contracts this design stands on (not relitigated)

* **Heat of reaction -- ONE enthalpy base** (`settled-contracts.md:204`):
  `dH_rxn = sum nu_i h_i` always; a stored `dH_rxn` is never a silent second
  source.  Here the identity holds BY CONSTRUCTION: the enthalpy of a derived
  aqueous species is DEFINED as its masters' plus the Gibbs-Helmholtz heat of
  its formation, so there is nothing for a stored number to disagree with.
  The species table's `hfAq` of a derived species is the witness, printed
  (section 5), never a source.
* **Salt formation -- ion-derived** (`:219`): a nonvolatile salt never routes
  through the ideal-gas reference; it takes the solid/aqueous rung.
* **Aqueous chemistry: declared by the case, read by the units** (`:240`):
  no unit constructs chemistry.  Hence no unit adds a reaction heat.
* **The two bases** (`:253`): apparent components ARE the state.  The
  enthalpy stays a function of (T, P, apparent composition).
* **Typed identifiers** (`:297`): the component -> species crossing goes only
  through the declared bridge.
* **ThermoResolver / SystemClassifier** (`:316`): classes come from record
  facts.  The reference form (section 4) is read from the class and the
  bridge; no new key.
* K(T)'s priority analytic > dH > flat, anchored on `logK25`
  (`SpeciationSolver.H:92-101`): untouched.
* `docs/electrolyte-enthalpy-spec.md` sections 2-4: infinite-dilution ion
  reference, water molecular, L_phi a separate, gated, announced term.

## 3. Placement: four candidates, one decision

**(A) Each unit adds `sum xi dH` to its own balance.**  REJECTED.  It is the
shape of `IsothermalFlash.cpp:396`.  The stream's `H` would not be a state
function: the energy report (`reporting/BalanceMath.H:288`) and the unit
would price the same stream differently, every unit would need the term
(mixer, doser, heater, flash, exchanger, column stage), and the one that
forgot it would close its balance on the wrong temperature with exit 0.
It is also chemistry held by a unit, against `:240`.

**(B) Price the liquid on its aqueous species**: `H = n_w h_w + sum_j n_j h_j` with
every `h_j` from `hfAq`/`cpAq`.  REJECTED on three measured grounds.
(i) Two homes for one fact: K(T) would say 56 359 J/mol for water's
ionisation and H would say `hfAq(OH) - h_w`; the record's two forms already
differ by 41 J/mol and CODATA sits 544 J/mol below (table above).
(ii) `Acetate.dat` and `NH4.dat` carry no `cpAq`, and `data/standards/species/`
holds no record at all for the neutrals `HAc`, `NH3aq`, `HClaq`: the surface cannot be evaluated for the
shipped reactive cases without a curation campaign.  (iii) It replaces the
molecular liquid legs, so the latent heat of every volatile on every
reactive case would move to `h_gas - hfAq`, a third number beside the
gas-liquid record's own `dH`.

**(C) Rebuild K(T) from the species table** (van't Hoff on `sum nu hfAq`) so
that (B) is consistent.  REJECTED: it discards the analytic K(T) forms,
moves every speciation result away from 25 C, and relitigates the K(T)
priority.

**(D) A reaction term on the package's liquid enthalpy, heats from K(T),
level from today's legs.**  DECIDED.

```
H_liq(T, x) = sum_i x_i h_i^leg(T)  +  H_rx(T, x)          [J per mol of apparent liquid]
```

* one home for the law (`logK_T`), so K(T) and H cannot disagree;
* a state function of (T, apparent composition): the PH search, the energy
  report, `priceState` and the doser inherit it with no edit;
* zero for a liquid still in its reference forms, so the term cannot move a
  case in which nothing ionises appreciably;
* the same shape as the package-level vapour dimer (`ThermoPackage.cpp:882`).

Its cost, measured (P1): one liquid speciation, about 280 000 Ir, per
enthalpy evaluation in which a bridged component is present.  On the
profiled columns that is 22 to 54 evaluations (P1) beside 15 262 to 153 547
speciations the flash already makes.  DECIDED: no cache, no stored last
state.  The condition under which that decision is reopened is written, not
built: a consumer that asks the liquid enthalpy inside a stage loop (a
full-MESH energy balance on this package) must read the term from the state
its own flash solved, through the engine, never by a second solve.  No work
counter is pinned.

**For defect (b), three candidates.**  (b1) Give NaOH a `liquidHeatCapacity`
and a `standardThermochemistry`, as the refusal suggests: REJECTED, it is the
"molten NaOH" leg the enthalpy spec section 1 calls physically empty, and N5
shows what it does (a dissolved base with no heat of solution).  (b2) Route
the reactive package's strong electrolytes through the single-salt
`ElectrolyteModel` branch: REJECTED, that branch knows ONE solute index
(`ThermoPackage.cpp:1841`) and belongs to another activity model.  (b3) The
ion-derived leg as a rung of `speciesPhaseEnthalpy` for an apparent
electrolyte of the reactive package, reading the existing ion sum: DECIDED.

## 4. The law, as it is to be implemented

### 4.1 The heat of one reaction

For every entry the solver holds (aqueous formation, and a gas-liquid entry
when a consumer asks),

```
dH_r(T) = R T^2 ln(10) * d(logK_r)/dT
```

with `logK_r(T)` the function at `SpeciationSolver.cpp:743`:

* analytic `logK = logK25 + [a(T) - a(298.15)]`,
  `a(T) = A1 + A2 T + A3/T + A4 log10 T + A5/T^2 + A6 T^2`:
  `da/dT = A2 - A3/T^2 + A4/(T ln 10) - 2 A5/T^3 + 2 A6 T` (closed form;
  checked here against a central difference on water: 56 358.927 both ways);
* van't Hoff: `dH_r = dH`, constant;
* flat: `dH_r = 0`.

It is a static function beside `logK_T`, with the same arguments, so the two
cannot be given different data.  Outside an analytic's fitted range the
existing `extrapolated` announcement covers both.

### 4.2 The reference form: a property of the RUNG

The leg `h_i^leg` prices component i as some definite dissolved thing, and
the term counts reaction progress FROM that thing.  WHICH thing is decided
by the rung `speciesPhaseEnthalpy` takes for the component, so the function
that chooses the rung returns the reference form with it (one home; P2 shows
why the class cannot decide).

| rung (in the order the code takes them) | level | reference form |
|---|---|---|
| dissolved/crystalline, from a `solution/` pair or the record's `dissolutionEnthalpy` (`ThermoPackage.cpp:1951-1966`) | `Hf_crystal + dHsoln` | the dissociated ions: the component's bridge species (NaCl -> Na + Cl) |
| dissolved/crystalline, from the ADMITTED solid phase's own reaction (`:1723-1776`) | `Hf_solid + dH` of that reaction | the PRODUCTS of the record's `dissolutionReaction`, H+ included with its sign (calcite + H+ = Ca2+ + HCO3-: `{Ca 1; HCO3 1; H -1}`), not the bridge |
| ion-derived (new, 4.3) | the ion sum | the bridge species |
| molecular liquid leg (a liquid Cp, `:1965-1970`) | the component's liquid | the NEUTRAL species whose formation stoichiometry equals the bridge (acetic acid -> `HAc`, NH3 -> `NH3aq`) |
| ideal-gas leg of a gas-only species, or the announced Watson-slope fallback (`:1990-1999`; H2S in stripper02) | the gas, or gas minus a latent heat | the same neutral species, FOR THE PROGRESS ONLY: the leg is not the dissolved species, its heat of solution is missing and is announced (section 5) |
| solvent, nonionising | itself | itself; enters no reaction |

The match "formation stoichiometry equals the bridge" is made on the solver's
own master set: both lists are reduced through the chaining the solver
already does for a non-master (`SpeciationSolver.cpp:1389-1401`), and
`nuWater` is ignored (CO2aq is `H + HCO3 = CO2aq + H2O`; water is the
solvent, not a balance).  No match is refusal 3, and refusal 3 may not land
until it has been run against the 21 cases of P2.

Let `d_j(T)` be the enthalpy of forming species j from the masters, H+ and
water: `d_j = dH_j(T)` for a derived species, 0 for a master and for H+.
Then, per kg of water and with the molalities `m_j` of the solved state,

```
H_rx = [ sum_j m_j d_j(T)  -  sum_i m_i^app * D_i(T) ] * kg_water / n_liquid
D_i  = sum over the reference form of i of  nu * d_species(T)
```

The solved state and the reference state carry the same master totals, so
the bracket is `sum_r xi_r dH_r`: pure reaction progress.  Worked on N2:
`D(aceticAcid) = 410`, `D(NH3) = 52 090`; acidFeed's term is
`0.00837524 * (-410)` kJ/h, base's is `0.002587924 * (56 359 - 52 090)`,
adjusted's is `-(1.991027 * 410) - (1.991027 * 52 090)`; the difference is the
104 536.5 kJ/h of section 1.  For NaOH, `D = d_OH`: a caustic stream has
term 0, and when its OH- meets an acid the term falls by `d_OH` per mole:
HAc + OH- = Acetate- + H2O, -410 - 56 359 = -56 769 J/mol at 298.15 K.

**Which liquid is speciated** (`ReactiveVLE::reactionEnthalpy(T, nApp)`):

* the liquid AS GIVEN, by the plain `spec_->solve`, NEVER the mineral route
  of `ReactiveVLE.cpp:245-249`: the units have already taken the solids out,
  a precipitation would break the equal-master-totals argument above, and
  the heat of precipitation has its home (`ThermoPackage.cpp:1723-1776`);
* **with a declared organic liquid the term is 0 and ANNOUNCED** ("reaction
  heat not priced with a declared organic liquid").  The two liquids leave as
  one apparent liquid (`settled-contracts.md:352-366`), so speciating what
  the enthalpy receives would put all of the acid in all of the water.
  Pricing it needs the engine's own internal split and is queued.  Cases:
  flash17, flash19, marcilla01, marcilla02;
* **only when a bridged component is present** (`x_i > 0` for some i with a
  bridge).  Otherwise exactly 0 and no speciation: a water, ethanol-water or
  organic liquid on this package cannot move, by construction.  What that
  drops is water's own ionisation in an unbridged liquid: 1e-7 mol/kg times
  56 359 J/mol, about 1e-4 J per mole of water on -285 830;
* **only above a solvent bound.**  The engine's guard is 1e-12 kg of water on
  whatever amounts it is given (`ReactiveVLE.cpp:70`, `:227`), and the
  enthalpy passes mole fractions: a liquid with `x_water = 1e-9` would be
  speciated at an absurd molality.  One named constant beside `kgwFloor`:
  below `x_solvent = 0.5` the liquid is not this package's aqueous phase, the
  term is 0, and the run says so once with the locus.  The value 0.5 is this
  design's PROPOSAL (water is the majority of what it is the declared solvent
  of), to be set against the bound the engine's existing validity
  announcement uses, which was not read.  Its cost is stated: H steps at the
  bound.  None of the 21 cases is known to cross it; S3b-2 checks;
* **a speciation that does not converge inside H is a named throw**
  (`reactionEnthalpy: the speciation did not converge at T = ..., x = ...`),
  never a zero.  A trial temperature of a PH search fails as the flash's own
  speciation failures do today.

### 4.3 The ion-derived leg

For a component on the ion-derived rung,

```
h_i^leg(T) = sum_k nu_ik h_k(T)                                  over its bridge
h_k(T)     = hfAq_k + cpAq_k (T - 298.15 K)                      k a master, or H+
h_k(T)     = sum nu h_master(T) + nuWater h_w(T) + d_k(T)        k a species the solver DERIVES
```

read through `ionAqReference`'s parse (`SaltFromCatalogue.H:676-690`),
generalised from a cation-anion pair to a bridge list in that one home.  The
third line is the review's S1: OH- is both a bridge target (NaOH) and a
derived species (`OH = H2O - H`).  Priced from `hfAq(OH)` and `cpAq(OH)` in
the leg and from `h_w + d_OH(T)` in the term, it would carry two enthalpies
whose DIFFERENCE moves with T (d_OH falls 9 397 J/mol between 283.15 and
333.15 K, section 1, while `cpAq(OH)` is -148.5 J/(mol K)); the review puts
the resulting error at 34 J/(mol K) per mole neutralised.  With the third
line a neutralised NaOH + HCl stream is Na+ + Cl- + water exactly, and
`hfAq(OH)`, `cpAq(OH)` are the witness of section 5, not a source.

The rung takes precedence over a component `liquidHeatCapacity` (KOH's proxy
is never read here); the dissolved/crystalline rungs keep their precedence.
An apparent electrolyte is wholly liquid in the two-phase blend, as a
nonvolatile is today (`ThermoPackage.cpp:2176-2191`): HCl carries an
ideal-gas Cp and a gas datum and would otherwise sit in the vapour half
about 75 kJ/mol away (-92 310 against -167 160).

`hasEnthalpyDatum` gains the same fact as route 3, gated identically
(`ThermoPackage.cpp:1783-1806`; its own comment at `:1798-1801` states the
rule: the predicate never claims a datum the kernel would throw on, nor
denies one it places).

### 4.4 Validity, and what is not in it

* **Dilute.**  The enthalpy of the activity coefficients (`-R T^2 d ln
  gamma / dT`) is omitted and ANNOUNCED.  N2's 1 mol/kg outlet is past
  Davies' own trust range and the run says so; the tutorials stay below it.
* **Heat of solution of the volatile solutes is NOT in the liquid leg.**
  NH3, CO2, H2S and acetic acid keep their liquid, ideal-gas or fallback
  datum.  On a sour-water stripper that heat is the larger aqueous heat; this
  item adds the ionisation heats.  A stripper duty that moves is not thereby
  right, and the run says which components (section 5).
* **Water of reaction.**  The molality basis is the apparent water
  (`ReactiveVLE.cpp:224-225`).  Relative size: 0.018 kg/mol times the
  molality neutralised.
* **A two-phase stream priced with no split** uses the blend at the overall
  composition (`ThermoPackage.cpp:2196-2199`), "exact only for a pure fluid"
  (`StreamEquilibrium.H:1456-1458`).  Its standing does not change.
* **Monotone in T: proven for the ideal term only.**  `dH_liq/dT =
  Cp(frozen) + sum_r dH_r d(xi_r)/dT`, and an equilibrium shifts towards its
  endothermic side.  With activity coefficients it is checked, not proven:
  S3b-2 prints `dH/dT` on every case it re-runs.
* **Consumers of a liquid Cp** (exchanger and column sizing) keep the frozen
  Cp while H now carries the reaction's apparent Cp.  Said in the Theory
  Guide section.
* **Gas-liquid heats are not rebuilt.**  One reading for scale: the engine's
  acetic-acid leg carries 51.807 kJ/mol of monomer vaporisation at 298.15 K
  (run log, N2) where the dissolution record's `dH` is -51 500.

### 4.5 Entropy: the term's partner lands with it

In an equilibrium mixture every reaction has `sum nu mu = 0`, so the Gibbs
energy of the liquid is `G = sum_i n_i mu_ref(i)`: the apparent amounts times
the chemical potential of each reference form AS IT IS in the mixture.  With
`H = sum_i n_i h_ref(i) + H_rx`,

```
S = (H - G) / T = sum_i n_i s_ref(i)  +  H_rx / T
```

exactly, for an ideal solution.  The second term is this item's and lands in
`S_liquid_formation` (`ThermoPackage.cpp:2209`) in the slice that lands the
term in H, from the same solve.  The first term is the partial molar entropy
of the reference form at its ACTUAL activity; today it is written with the
apparent mole fraction (`:2256`), which is C612's defect (the activity the
flash equilibrates with) and is not touched here.  The run announces the
split: "entropy of the reactive liquid: reaction term H_rx/T included; the
mixing term uses apparent mole fractions (C612)".

Three courses were open.  Announcing the omission alone was REJECTED: after
the term lands, a heated liquid whose equilibria shift endothermically
absorbs `xi dH_r` in H and nothing in S, and the ledger's `dS - Q/T` would be
knowingly short by `xi dH_r / T` on exactly the cases C612 already watches
(stripper01, stripper02 and flash13 VIOLATE today, P2).  Landing a `dS_r = dH_r/T + R ln
K_r` per reaction was REJECTED: `R ln K_r` is cancelled by the activities of
the species only if the mixing term uses them, which is C612; half of it
would be a third wrong formula.  `H_rx / T` is the part that is exact on its
own.  And the ledger is READ: S3b-2 records the second-law verdict and number
of every case in P2 before and after, and a verdict that turns from HOLDS to
VIOLATES is handed to C612 with its number, never re-recorded as passing.

Source of the law: the Gibbs-Helmholtz relation and the equilibrium condition,
standard chemical thermodynamics; the reference-form bookkeeping is this
design's.  Data: the records named in section 1, each with its own source
line.

## 5. What a run prints

At the build of a reactive package, once (thermo announcement):

```
[reaction heats] dH_r = R T^2 d ln K / dT of the K(T) this run solves with, at 298.15 K
    HAc      Acetate + H = HAc        van't Hoff       0.410 kJ/mol
    NH3aq    NH4 - H = NH3aq          van't Hoff      52.090 kJ/mol
    OH       H2O - H = OH             analytic        56.359 kJ/mol   species table: <sum nu h> (<difference>)
[reaction heats] reference forms: aceticAcid as HAc, NH3 as NH3aq, NaOH as Na + OH (ion-derived leg, -470.110 kJ/mol)
[reaction heats] the activity coefficients' own enthalpy is NOT included (valid at low molality)
[reaction heats] heat of solution of the volatile solutes is NOT in the liquid leg: NH3 (liquid datum), CO2 (<its rung>)
[reaction heats] <species>: no cpAq -- ion leg flat in T (<nu * (T - 298.15)> K of sensible heat per J/(mol K) not carried)
```

The "species table" column appears only where every species of the reaction
carries `hfAq` (and the solvent its liquid datum): with today's records, the
water row alone.  Its two numbers are the run's; none is written here.  It
is rule 4 of the record doctrine (two routes, the difference printed), and
it refuses nothing.  For a derived bridge species (OH-) the witness is
`hfAq`/`cpAq` against `h_w + d(T)`, printed at 298.15 K and at the run's
hottest liquid.  A flat entry prints
`flat K: no heat`.

In the energy report by unit, one more column: `aqueousReactions_kW`, the
change of the term across the unit (N2 would print about -29.04).  It is part
of H, shown apart so the student sees where the temperature came from.

The doser's line becomes `T_out <value> K  (heat of the aqueous reactions
<value> kW, in the stream enthalpy)` and the EXCLUDES sentence goes.

## 6. Refusals and announcements

| # | situation | outcome |
|---|---|---|
| 1 | a component on the ion-derived rung whose bridge names a master with no `hfAq` | REFUSED at the build: the species file and the key to curate; never a zero |
| 2 | the same, `cpAq` missing | announced once, with the size it hides at the run's hottest liquid (the molality shape's existing default, `SaltFromCatalogue.H:687`) |
| 3 | a component on a molecular, gas or fallback rung with no neutral species matching its bridge (4.2) | REFUSED at the build: the bridge, the species searched; lands only after it has been run against the 21 cases of P2 |
| 4 | a reaction held at a flat K | not refused: `dH_r = 0`, listed as `flat K: no heat` |
| 5 | an analytic K(T) used outside its fitted range | the existing `extrapolated` announcement, now naming K and the heat |
| 6 | no bridged component present | term exactly 0, no speciation, no message |
| 7 | a liquid below the solvent bound | term 0, announced once with the locus |
| 8 | a declared organic liquid | term 0, announced: "reaction heat not priced with a declared organic liquid" |
| 9 | the term's speciation does not converge | a named throw, never a zero |
| 10 | HCl listed in `volatiles` | REFUSED today with its remedy (P3, text quoted); unchanged |
| 11 | a nonvolatile with no bridge and no leg (N3's second refusal) | the refusal text is corrected to name the remedy that works: "declare its bridge to aqueous species" |
| 12 | the entropy of a reactive liquid | announced: reaction term included, mixing term on apparent mole fractions (C612) |

## 7. Slices

Five short slices, serial (they share `ThermoPackage.cpp`), each in its own
worktree.  Rule 4d's four criteria are acceptance criteria of each slice that
adds a capability: (1) Theory Guide section with a `\label`; (2) the
Theory/F1 link in `gui/src/case/modelDocs.ts` opens it; (3) Tutorials Guide,
`docs/tutorials-catalogue.md`, `docs/ai/packs/electrolytes.md`, the
capability index; (4) PDFs rebuilt.

**Reach, argued once.**  Every edit below sits behind `reactive_ != nullptr`
(`ThermoPackage.H:730`), and the term also behind "a bridged component is
present".  No other package can execute the new lines, and an unbridged
liquid on this package cannot either.  `H_liquid_formation` is a path every
case walks, but the lines added to it are not.  So the reach is the 21
reactive-shape cases of P2 by name (`--scope`), with the conservation gates
every mode runs, plus `--gui` if a lesson cites a line that moves; not a full
sweep.  If a slice finds it must edit a line outside those guards, that
finding reopens the reach.

**S3a-0 -- the table (reads and prints; no number moves).**
Owns: a build-time print in `ThermoPackageBuilder.cpp` (reactive path):
per component, the rung `speciesPhaseEnthalpy` takes and the reference form
4.2 derives; nothing else.
Evidence: the table for the 21 cases of P2, set against P2's scan; the list
of every runnable case (tutorials, props, curation) that loads `HCl.dat` or
`KOH.dat` FROM STANDARDS and of what each `hasAqueousMapping()` reader would
then print on it (`StreamStateIO.cpp:122, 1296, 2942`, `Flowsheet.cpp:4925,
4950`, `Pump.cpp:147, 429, 568`, `SpiralWoundModule.cpp:794`); the two
tutorials that list them (`tutorials/plant/tartaricAcid`,
`tutorials/steady/reactors/chlorophenol01_chlorination`) diffed against
their own sealed copies.
Reach: the build; `--scope` of the 21 (a printed line can move a golden).
Stop rule: if a bridge on the standards record changes what a non-electrolyte
case prints, the data lines do NOT land and the question returns to the
architect.

**S3a -- strong electrolytes on the reactive package (defect b).**
Needs S3a-0.
Owns: the ion-derived rung in `ThermoPackage::speciesPhaseEnthalpy` with 4.3's
three lines; route 3 of `ThermoPackage::hasEnthalpyDatum`; the blend's
vapour-half exclusion for an apparent electrolyte (`ThermoPackage.cpp`); the
bridge-list ion sum in `src/thermo/electrolyte/SaltFromCatalogue.H`; the
surface gates of the three units an aqueous stream meets,
`Mixer.cpp:83-85`, `IsothermalFlash.cpp`, `MultiStreamHX.cpp`, which ask the
package's predicate instead of `comp(i).hasGibbsData()`; refusals 1, 2, 11;
`data/standards/components/KOH.dat` and `HCl.dat` (one line each,
`reviewStatus interim;`), subject to S3a-0's stop rule.
LEFT, by name: `ReactionHeat.cpp`, `GibbsReactor.cpp`, `CSTR.cpp`, `PFR.cpp`,
`BatchCrystalliser.cpp`, `BatchReactor.cpp` keep their gate; no case puts a
reactor or a batch unit on the reactive package with a strong electrolyte,
and the six are one queued line, not this slice.
Evidence: N3, N5 and P3 re-run to an answer on an announced leg, 85.367239
eq/h returned by the two bases; a MIXER (not only the doser) with NaOH, with
`Datum: formation (H_stream)` read from its log and the energy report
available; the plant enthalpy ledger of each closed; refusal 1 fired by a
scratch species with `hfAq` removed; S3a-0's table unchanged for the 21.
Reach: the build; `--scope` of the 21; `--fast`.
Docs: (1) `\label{sec:reactive-ion-leg}` beside `sec:reagent-doser`
(`docs/theoryGuide.tex:10836`); (2) `electrolyteGammaPhi`'s entry; (3) the
electrolytes pack says which bases and acids can be dosed.

**S3b-1 -- the heats, printed (no H moves).**
Owns: the static `dH_T` beside `logK_T` (`SpeciationSolver.{H,cpp}`); the
`[reaction heats]` table of section 5 and refusal 3
(`ThermoPackageBuilder.cpp`, `ReactiveVLE.{H,cpp}` for the reference forms);
the reading of the source behind `NH3aq-formation.dat`'s `dH` (52 090 stored,
"12.48 kcal" cited = 52 216): after S3b-2 that number IS the ammonium heat of
every case, so it is settled here.
Evidence: `dH_T` against a central difference of `logK_T` for each record
form (identity); the table printed for the 21 cases; refusal 3 fires on none
of them and on a scratch record made to mismatch.
Reach: the build; `--scope` of the 21 (new log lines).

**S3b-2 -- the term, in H and in S.**  Needs S3a and S3b-1.
Owns: `ReactiveVLE::reactionEnthalpy(T, nApp)` with 4.2's five rules; the one
added term in `ThermoPackage::H_liquid_formation` and its partner in
`S_liquid_formation`; refusals 6 to 9 and 12; `ReagentDoser.cpp:374-377` and
its header; the expected files of the cases that move.
Evidence, smallest first: (i) N2 re-run: the term near -29.04 kW and a rise
near 12.4 K, the exact values being the run's; (ii) the dilute HCl + NaOH
mixer releases the law's `dH_w` per mole of water formed and the outlet's H
equals that of the same Na+, Cl- and water (4.3's identity); (iii) a liquid
with no bridged component: `reactionEnthalpy` is not called (a counter in the
test, not pinned); (iv) `dH/dT > 0` printed for every re-run case;
(v) the second-law verdict and number of every case of P2, before and after,
in one table; (vi) a concentrated dose in which the doser's law-temperature
loop (`ReagentDoser.cpp:250-290`) makes more than one pass, with the
confirmed residual at `T_out`; (vii) energy closure of every re-run case;
(viii) the speciation count of stripper01 before and after (85 056 today).
Reach: the build; `--scope` of the 21; the conservation gates.

**S3b-3 -- what the student sees.**  Needs S3b-2.
Owns: the `aqueousReactions_kW` column of the energy report by unit;
tutorials `doser02_acetic_koh` and `mixer<nn>_neutralisation_heat` (dilute
HCl + NaOH) with the `anchor` row of section 8; the four 4d items; WASM
rebuild; BRAIN's Electrolytes row.
Evidence: the anchor row at +0.94 %; the column equal to the term's change
across each unit; both tutorials in the guide and the catalogue.
Reach: the build, the two new cases, `--gui` (`gui/src/case/modelDocs.ts:197`
loses "what T_out excludes"; lesson citations into `ThermoPackage.cpp` are
re-pointed first).
Docs: (1) `\label{sec:reactive-reaction-heat}` with 4.1-4.5 as implemented,
including the frozen-Cp note of 4.4.

**Not a slice of this item:** the reference-form activity in the entropy's
mixing term (C612), K_w(T)'s 0.94 % (section 10), the gas-liquid heats, L_phi
on the reactive package, the term with a declared organic liquid, the six
left unit gates, and removing `IsothermalFlash.cpp:396` in favour of the
package.

## 8. The anchor

**One experimental anchor for the family: the heat of ionisation of water.**
Parker, V.B. (1965), *Thermal Properties of Aqueous Uni-univalent
Electrolytes*, NSRDS-NBS 2, p. 1 (abstract, read on the page image): "the
neutralization data have been critically reviewed in order to obtain the
'best' value, 13,345 cal/mole, for the heat of ionization of water at 25 C".
With 4.184 J/cal: 55 835 J/mol.  It is the right anchor for reach: every
strong acid-strong base neutralisation is this one reaction, and it is the
shared path of every case with an OH- in it.  Cross-reading in the folder:
CODATA key values (`TeamLRN_5_1_CODATA_KEY_VALUES_FOR_THERMO.pdf`, file p. 3)
give 55.815 kJ/mol by difference (+/- 0.057, the two stated uncertainties
in quadrature).  The engine's own species table, which is what the printed
witness will show, gives -229 990 - (-285 830) = 55 840 J/mol (the liquid
water value as the review read it).

The law will read 56 359 J/mol, **+0.94 %**, about ten times that uncertainty.
The row is pinned as a miss of that size with its cause named (the K_w(T)
form of `water-dissociation.dat`), not as agreement.  The weak-acid heats
(acetic 410, ammonium 52 090) are the records' own cited values and are
identities under this law, not anchors.

## 9. Scratch runs

Primary checkout's `choupoSolve` at `925cc44f6d`, under
`/tmp/claude-1000/s/617902865262/scratchpad/c631/`: **N1** `doser01/log.run`;
**N2** `mix/log.2.0`, `mix/log.T303`, `mix/converged/`; **N3**
`doserNaOH/log.run`, `probeNaOH/log.run`; **N4** `doserKOH/log.run`; **N5**
`probeKOH/log.run`; **N6** `doserHCl/log.run`.  The probes edit scratch
copies of records only.  Parker's abstract: `pk/abs-05.png`.  After the
review: **P1** `step0/<case>/cg.out` (callgrind) and `cgcalls.py`; **P2**
`step0/cases.txt`, `step0/<case>/log.run` and `reports/laws/summary.csv`;
**P3** `probeHClliq/log.run`, `probeHClvol/log.run`.  The review's own runs:
`.../scratchpad/c631rev/`.

## 10. Open questions

1. **K_w(T).**  The analytic form implies a heat 0.94 % above calorimetry
   (and the stored `dH 56400` 1.01 %).  Refit, replace or accept: a record
   decision that moves pH away from 25 C.  Until then the anchor row states
   the miss.
2. **The solvent bound** of 4.2 (0.5 proposed) against the bound of the
   engine's existing validity announcement, which was not read.
3. **The rung of CO2** on the sour-water cases: the review reads it as the
   ideal-gas leg, P2's text scan found a `liquidHeatCapacity` line in the
   case copies, and only H2S announced a fallback.  Not settled here; S3a-0's
   table settles it.
4. **The leg HCl and CaCO3 are priced on today** where no leg was announced
   (P3; flash14, flash18, analysis01/02): S3a-0.
5. Whether any FD consumer differentiates the liquid enthalpy on this
   package was not searched; on the two profiled columns none calls it in a
   loop (P1).

## 11. What the review changed, and what was not taken

Adopted, each verified at the line or by a run first:

* **B1** (blocking): the mixer's surface gate and `hasEnthalpyDatum` read at
  the lines of section 1; route 3, the three unit gates and a mixer with NaOH
  as evidence are in S3a; the six other gates are left by name with the
  reason.  Decision 2 no longer says every unit inherits the term.
* **M1**: the term speciates the liquid as given by the plain solve, never
  the mineral route; with a declared organic liquid it is 0 and announced
  (the small slice), four cases named.
* **M2**: a solvent bound as one named constant, and a named throw on a
  non-converged speciation.
* **M3**: the "byte-identical" claim is withdrawn; the presence gate replaces
  it, and what it drops is stated with its size.
* **M4**: measured (P1).  The measurement decided against the cache.
* **M5**: decided, with the derivation (4.5): the exact partner `H_rx / T`
  lands with the term, the ledger of every re-run case is read, the rest is
  announced as C612's.  "Monotone" is stated as proven for the ideal term
  only.
* **M6**: the reference form is by rung (4.2's table), with the `solution/`
  pair, the solid-phase route, the gas and fallback legs, `nuWater` ignored
  and the reduction to the solver's masters; P2 is the first Step-0 table and
  S3a-0 the code-built one; refusal 3 waits for it.
* **S1**: a derived bridge species takes `sum nu h_master + nuWater h_w +
  d(T)` (4.3).  The 34 J/(mol K) is the review's figure; this design's own
  reading is the 9 397 J/mol fall of d_OH over 50 K.
* **S2**: the other readers of `hasAqueousMapping()` and the second tutorial
  are in S3a-0, with a stop rule.
* **S3**: five slices; reach by `--scope` with the argument written in
  section 7.
* **S4, S5, S6, N2, N3, N4, N5, N6**: the heat-of-solution line, the
  concentrated dose with more than one pass, refusal 10's text (run, P3), the
  vapour-half exclusion, the frozen-Cp note, the engine's 55 840 beside
  CODATA, the ammonium `dH` settled in S3b-1, the size named in the `cpAq`
  announcement.

Not taken, with reasons:

* **R1 -- "13 reactive-shape cases".**  Measured: 21 run and one is a
  shipped refusal (P2).  The `--scope` list is the 21.
* **R2 -- M4 (3), the last-state cache.**  Not built: 22 and 54 enthalpy
  calls against 85 056 and 15 262 speciations.  A cache holds state inside a
  `const` package for a saving of 0.03 %.  The condition that reopens it is
  written in section 3.
* **R3 -- M4 (2), "state the number" for the term's convergence against its
  consumers' FD step.**  Half taken: the solver's own stop (1e-12,
  `SpeciationSolver.cpp:1864`) is stated; no FD consumer of the liquid
  enthalpy was found on the profiled columns, and none was searched for
  elsewhere, so no FD step is quoted (open question 5).
* **R4 -- M2's source for the bound** (the rule behind flash13's "delimited
  to the listed components").  That text is the authorisation of an
  approximation per component, not a composition bound; it was not read
  further.  The bound is this design's proposal and is an open question.
* **R5 -- M5's alternative "the ledger announces the omission".**  Rejected
  in favour of landing the exact partner (4.5); and the per-reaction
  `dS_r = dH_r/T + R ln K_r` is rejected as stated there.
* **R6 -- M6 (iii), "CO2 is priced as ideal gas".**  Not written as a fact:
  the scan of the case copies disagrees and no run announced it (open
  question 3).  The rule covers both outcomes.
* **R7 -- S2's fallback, "the fact goes on the reactive package's own
  declaration".**  That is new case grammar for a substance fact
  (`NaCl.dat` carries its bridge on the record).  If S3a-0 finds a reader the
  bridge harms, the slice stops and the architect decides.
