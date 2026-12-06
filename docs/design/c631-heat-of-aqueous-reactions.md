# C631 -- the heat of the aqueous reactions in the stream enthalpy, and strong titrants on the reactive package

> **KIND: DESIGN (architecture item).  Status: PROPOSED; nothing built.**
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
   solved speciation measured from each component's reference form.  Every
   unit inherits it through the doors it already uses; no unit adds a heat.
3. **Today's component legs are kept as the level.**  The term is zero for a
   liquid in which every component is still its reference form, so vapour-
   liquid heats and every non-reacting stream stay where they are.
4. **A strong electrolyte on the reactive package is priced on the
   ion-derived leg** `sum nu (hfAq + cpAq (T - 298.15 K))` over its declared
   bridge, the law the molality shape already uses; a nonvolatile is never
   priced on a solid-datum liquid proxy.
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

**(B) Price the liquid on TRUE species**: `H = n_w h_w + sum_j n_j h_j` with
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

Its cost, stated: one liquid speciation per enthalpy evaluation.  The PH
search evaluates H at trial temperatures, and the reactive flash has already
speciated the liquid it returns.  The slice measures the added work and may
keep the last solved state (T, x) in the engine; that is an implementation
freedom, not a contract, and no work counter is pinned.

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

### 4.2 The reference form of an apparent component

The leg `h_i^leg` prices component i as some definite dissolved thing.  The
term must count reaction progress FROM that thing:

* **molecular reactive** (`aqueousSpeciation <set>;`): the leg is the
  component's molecular liquid leg, so the reference form is the NEUTRAL
  species whose formation stoichiometry in masters equals the component's
  bridge (acetic acid `{Acetate 1; H 1}` -> `HAc`; NH3 `{NH4 1; H -1}` ->
  `NH3aq`).  Found by comparing two declared lists; refused when no species
  matches (section 6).
* **apparent electrolyte** (a bridge, no speciation fact): the leg is the
  ion sum over the bridge, so the reference form is the bridge species
  themselves (NaOH -> Na + OH).
* **solvent** and **nonionising** components: themselves; they enter no
  reaction.

Let `d_j(T)` be the enthalpy of forming species j from the masters, H+ and
water: `d_j = dH_j(T)` for a derived species, 0 for a master and for H+.
Then, per kg of water and with the molalities `m_j` of the solved state,

```
H_rx = [ sum_j m_j d_j(T)  -  sum_i m_i^app * D_i(T) ] * kg_water / n_liquid
D_i  = sum over the reference form of i of  nu * d_species(T)
```

The solved state and the reference state carry the same master totals (both
obey the bridge), so the bracket is `sum_r xi_r dH_r`: pure reaction
progress.  Worked on N2: `D(aceticAcid) = 410`, `D(NH3) = 52 090`; acidFeed's
term is `0.00837524 * (-410)` kJ/h (the acid that ionised), base's is
`0.002587924 * (56 359 - 52 090)` (NH3aq + H2O = NH4+ + OH-), adjusted's is
`-(1.991027 * 410) - (1.991027 * 52 090)`; the difference is the 104 536.5
kJ/h of section 1.  For NaOH, `D = d_OH`: a caustic stream has term 0, and
when its OH- meets an acid the term falls by `d_OH` per mole: HAc + OH- =
Acetate- + H2O, -410 - 56 359 = -56 769 J/mol at 298.15 K.

### 4.3 The ion-derived leg

For an apparent electrolyte of the reactive package,

```
h_i^leg(T) = sum_k nu_ik [ hfAq_k + cpAq_k (T - 298.15 K) ]      over its bridge
```

read through `ionAqReference`'s parse (`SaltFromCatalogue.H:676-690`),
generalised from a cation-anion pair to a bridge list in that one home.  It
takes precedence over a component `liquidHeatCapacity` (KOH's proxy is never
read here), and an existing dissolved/crystalline rung
(`ThermoPackage.cpp:1951`) keeps its precedence, since by `:219` it is the
same quantity.  NaOH: -240 120 - 229 990 = -470 110 J/mol; KOH: -482 370;
HCl: -167 160.

The level of a leg and the level K(T) implies may differ by a constant per
mole of apparent component (for OH-, `hfAq(OH) - h_w(l)` against 56 359).
A constant per mole of a conserved apparent component cancels in every
balance; the heat RELEASED is the K(T) term alone.

### 4.4 Validity, and what is not in it

* **Dilute.**  The enthalpy of the activity coefficients (`-R T^2 d ln
  gamma / dT`, the L_phi of the enthalpy spec section 2) is omitted and
  ANNOUNCED on the term's first use, in the wording the molality shape
  already prints.  N2's 1 mol/kg outlet is past Davies' own trust range and
  the run says so; the tutorial stays below it.
* **Water of reaction.**  The molality basis is the apparent water
  (`ReactiveVLE.cpp:224-225`); water formed by a neutralisation is not added
  to it.  Relative size: 0.018 kg/mol times the molality neutralised.
* **A liquid with no solvent water** has `H_rx = 0`: there is no aqueous
  phase to react in.  The term must not inherit the throw at
  `ReactiveVLE.cpp:226-230`.
* **The second liquid** of a reactive LLE: the term belongs to the aqueous
  liquid.  How that surface prices each liquid is the first reading of the
  slice (`settled-contracts.md:352`), before any edit.
* **A two-phase stream priced with no split** uses the blend at the overall
  composition (`ThermoPackage.cpp:2196-2199`), "exact only for a pure fluid"
  (`StreamEquilibrium.H:1456-1458`).  The term there speciates z as a liquid.
  Units price resolved phases; the blend's standing does not change.
* **Monotone in T.**  `dH_liq/dT = Cp(frozen) + sum_r dH_r d(xi_r)/dT`, and
  an equilibrium shifts towards its endothermic side, so the second part is
  not negative for an ideal solution.  The PH search keeps a monotone
  function; the slice checks it on the cases it re-runs.
* **Entropy is NOT given a partner here.**  The reactive package's entropy
  defect is C612's.  This design adds to it the reaction entropy
  `sum_r xi_r dS_r`; section 10.
* **Gas-liquid heats are not rebuilt.**  The molecular liquid legs stay.
  One reading for scale: the engine's acetic-acid leg carries 51.807 kJ/mol
  of monomer vaporisation at 298.15 K (run log, N2) where the dissolution
  record's `dH` is -51 500.  Reconciling the two families is not this item.

Source of the law: the Gibbs-Helmholtz relation, standard chemical
thermodynamics; the reference-form bookkeeping is this design's.  Data: the
records named in section 1, each with its own source line.

## 5. What a run prints

At the build of a reactive package, once (thermo announcement):

```
[reaction heats] dH_r = R T^2 d ln K / dT of the K(T) this run solves with, at 298.15 K
    HAc      Acetate + H = HAc        van't Hoff       0.410 kJ/mol
    NH3aq    NH4 - H = NH3aq          van't Hoff      52.090 kJ/mol
    OH       H2O - H = OH             analytic        56.359 kJ/mol   species table: <sum nu h> (<difference>)
[reaction heats] reference forms: aceticAcid as HAc, NH3 as NH3aq, NaOH as Na + OH (ion-derived leg, -470.110 kJ/mol)
[reaction heats] the activity coefficients' own enthalpy is NOT included (valid at low molality)
```

The "species table" column appears only where every species of the reaction
carries `hfAq` (and the solvent its liquid datum): with today's records, the
water row alone.  Its two numbers are the run's; none is written here.  It
is rule 4 of the record doctrine (two routes, the difference printed), and
it refuses nothing.  A flat entry prints
`flat K: no heat`.

In the energy report by unit, one more column: `aqueousReactions_kW`, the
change of the term across the unit (N2 would print about -29.04).  It is part
of H, shown apart so the student sees where the temperature came from.

The doser's line becomes `T_out <value> K  (heat of the aqueous reactions
<value> kW, in the stream enthalpy)` and the EXCLUDES sentence goes.

## 6. Refusals and announcements

| # | situation | outcome |
|---|---|---|
| 1 | an apparent electrolyte whose bridge names a species with no `hfAq` | REFUSED at the build: the species file and the key to curate; never a zero |
| 2 | the same, `cpAq` missing on a bridge species | announced once: "ion leg flat in T for <species>" (the molality shape's existing default, `SaltFromCatalogue.H:687`) |
| 3 | a molecular reactive component with no neutral species matching its bridge | REFUSED at the build: the bridge, the species searched, "curate the neutral species' formation record" |
| 4 | a reaction held at a flat K | not refused: `dH_r = 0`, listed as `flat K: no heat` |
| 5 | an analytic K(T) used outside its fitted range | the existing `extrapolated` announcement, now naming K and the heat |
| 6 | a liquid with no solvent water | term 0, no message |
| 7 | HCl listed in `volatiles` on this package | REFUSED by what exists (no `HCl-dissolution` record); the slice records the text and adds the remedy if it lacks one.  Hydrochloric acid is here an involatile, fully bridged acid: a dilute titrant |
| 8 | a nonvolatile with no bridge and no leg (N3's second refusal) | the refusal text is corrected to name the remedy that works: "declare its bridge to aqueous species" |

## 7. Slices

Each in its own worktree, serial (both edit `ThermoPackage.cpp`).  Rule 4d's
four criteria are acceptance criteria of each: (1) Theory Guide section with
a `\label`; (2) the Theory/F1 link in `gui/src/case/modelDocs.ts` opens it;
(3) Tutorials Guide, `docs/tutorials-catalogue.md`,
`docs/ai/packs/electrolytes.md`, the capability index; (4) PDFs rebuilt.

**S3a -- strong electrolytes on the reactive package (defect b).**
Owns: the apparent-electrolyte rung in `ThermoPackage::speciesPhaseEnthalpy`
(`src/thermo/ThermoPackage.cpp`), the bridge-list form of the ion sum in
`src/thermo/electrolyte/SaltFromCatalogue.H`, refusals 1, 2, 8,
`data/standards/components/KOH.dat` and `HCl.dat` (one line each, with a
`reviewStatus interim;`), the schema entry if the gates ask for one.
Step 0, before any edit: count the reactive cases that carry an apparent
electrolyte and name the rung each is priced on today; a case that moves is
re-recorded with that table as its reason (a constant per mole of a conserved
component: no closure can move).
Evidence: N3 and N5 re-run to an answer, with 85.367239 eq/h returned by
both; an HCl dose into a dilute ammonia stream; the plant enthalpy ledger of
each closed; refusal 1 fired by a scratch species with `hfAq` removed.
Reach: the build, the cases of Step 0, `--fast`.  The two tutorials that
list KOH or HCl (`tutorials/plant/tartaricAcid`, one `gammaPhi` case) carry
their own sealed copies: confirmed by `diff` before the data lines land.
Docs: (1) `\label{sec:reactive-ion-leg}` beside `sec:reagent-doser`
(`docs/theoryGuide.tex:10836`); (2) `electrolyteGammaPhi`'s entry;
(3) the electrolytes pack says which bases and acids can be dosed.

**S3b -- the reaction term (defect a).**  Needs S3a.
Owns: the static `dH_T` beside `logK_T` (`SpeciationSolver.{H,cpp}`),
`ReactiveVLE::reactionEnthalpy(T, nApp)` and the reference forms
(`ReactiveVLE.{H,cpp}`, `ThermoPackageBuilder.cpp` for the build-time table
and refusal 3), the one added term in `ThermoPackage::H_liquid_formation`,
the report column, `ReagentDoser.cpp:374-377` and its header, `doser01`'s
expected file, tutorials `doser02_acetic_koh` and
`mixer<nn>_neutralisation_heat` (dilute HCl + NaOH), WASM rebuild.
Evidence, smallest first: (i) `dH_T` against a central difference of
`logK_T` for every record form (identity); (ii) the dilute HCl + NaOH mixer
releases the law's `dH_w` per mole of water formed, read from the report
column, and its `anchor` row against Parker's 55 835 J/mol (section 8);
(iii) N2 re-run: `aqueousReactions_kW` near -29.04 and a temperature rise
near 12.4 K, the exact values being the run's; (iv) a stream of reference
forms only (ethanol-water on this package) is byte-identical; (v) energy
closure of every re-run case.
Reach: every reactive case goes through `H_liquid_formation`.  FULL sweep,
alone, written reason: "the liquid enthalpy of the reactive package gains a
term; every duty and adiabatic temperature on that package can move".
Docs: (1) `\label{sec:reactive-reaction-heat}` with 4.1-4.4 as implemented;
(2) the doser's link text loses "what T_out excludes"
(`gui/src/case/modelDocs.ts:197`); (3) both tutorials in the guide and the
catalogue; BRAIN's Electrolytes row.

**Not a slice of this item:** the entropy partner (C612), K_w(T)'s 0.94 %
(a record decision, section 10), the gas-liquid heats, L_phi on the reactive
package, and removing `IsothermalFlash.cpp:396` in favour of the package
(queue it when S3b lands).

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
in quadrature).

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
copies of records only.  Parker's abstract: `pk/abs-05.png`.

## 10. Open questions

1. **K_w(T).**  The analytic form implies a heat 0.94 % above calorimetry
   (and the stored `dH 56400` 1.01 %).  Refit, replace or accept: a record
   decision that moves pH away from 25 C.  Until then the anchor row states
   the miss.
2. **`NH3aq-formation.dat`** stores `dH 52090` and cites "delta_h 12.48
   kcal", which is 52 216 J/mol at 4.184 J/cal.  126 J/mol; read the source.
3. **Entropy.**  After S3b a neutralisation carries its heat in H and nothing
   in S.  Whether the second-law ledger then misjudges a neutralising mixer
   was not measured; C612's owner should run N2 after S3b.
4. **The second liquid** on the reactive path: not read for this design.
5. **Cost** of one speciation per enthalpy call inside a PH search: not
   measured.
6. No count was made of reactive cases with an apparent electrolyte, nor of
   the rung each uses today (S3a's Step 0).
