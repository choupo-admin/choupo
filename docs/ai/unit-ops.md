# Unit-op catalogue — every shipped type, what it does, how to write it

One entry per type registered in `UnitOperation::registerBuiltins()`
(steady) / `BatchUnitOperation::registerBuiltins()` (batch) /
`DynamicUnitOperation::registerBuiltins()` (ctrl) /
`PropertyOperation::registerBuiltins()` (props).  Grouped by binary,
then by family.

A unit declares the unit each of its KPIs is published in
(`UnitOperation::kpiUnits()`; DEV.md 4c C443), and a case's `views` read it:
`column.N_min` is "-", a heater's `T_out` is K.  A KPI the unit does not
declare publishes no unit and the view states its own, said on the console.
Declared so far: `shortcutColumn`, `heater`, `heatExchanger`, `cstr`.

The keys `name` / `type` / `in` (or `inputs`) / `outputs` are
required on every steady/batch/ctrl unit; they are listed once at the
top of each entry and elided in per-op examples.

```
{ name <free>;  type <type>;  in <streamIn>;  outputs ( <s1> <s2>... );
  operation {... }  // per-op contents below
  reaction <ref>;     // when needed
  crystallisation <ref>;  // when needed
  dryingCurve <ref>;  // when needed
  thermo <name>;     // optional: a named variant of the property dictionary (a per-unit world)
}
```

# choupoSolve (steady)

## Flash / saturation

### `isothermalFlash`  (alias: `flash`)
Vapour-liquid (or LL, or VLLE) flash at fixed (T, P).  Newton in V/F
(`Kvec` + Rachford-Rice) with `Wegstein` outer loop on γᵢ.  The VL outer loop
ends on the EQUILIBRIUM RESIDUAL, not on the step: see "A SMALL STEP IS NOT A
SOLUTION" below.

`operation` — all optional (a flash is a KNOB-LESS separator):
```
operation { }            // inherits T and P from the feed, just separates
```
or pin the drum's state:
```
T  <K>;     // optional; omitted -> inherits the feed T
P  <Pa>;    // optional; omitted -> inherits the feed P (use a valve upstream to drop P)
phaseSet  VL;    // default; also LL or VLLE
```
The flash reports its duty as a `Q` KPI (the heat to hold T): + heating,
- cooling.  A knob-less flash that just separates an equilibrated feed reads
Q ≈ 0; an isothermal condenser-flash reads Q < 0.  That duty is sized to a
utility by the `utilityAllocation` report (see [`energy.md`](energy.md)).

**Degrees of freedom.**  A flash is fixed by exactly two numbers (Duhem's
theorem) — here `T` and `P`.  The duty `Q` is therefore a **result, never a
spec**: a flash *gives* a Q (read it; see it as a heat stream), it never *takes*
one.  To impose a known heat, chain a `heater(Q) → flash`; for a target outlet
T, a DesignSpec on the heater's `$Q`.  See [`energy.md`](energy.md) → "the
flash/heater rule".

Outputs convention: `(liquid vapor )` for VL; `(vapor liquid_alpha liquid_beta )`
for VLLE (the absent phase carries F=0 so the contract stays fixed).
LL: `(liquid_alpha liquid_beta )`.

LL and VLLE need the two named liquids on ONE activity surface (one shared
`equilibrium.liquid.activityModel`, or the same model in both `liquidPhases`
entries): two different models are refused by name, because the stability
test, the starts and the labelling assume one surface (C173).  The VLLE
vapour carries the declared EoS's ln phi.  A VLLE search that finds nothing
below the feed no longer publishes "single liquid" on that alone: the TPD and
the incipient-vapour test decide, and when only one fires the narrower LL or
VL solve is used, announced (C173).  `phaseSet auto` on a package with no
vapour goes to LL (one stable liquid, or the split).

**A FLAT RACHFORD-RICE FUNCTION** (a nearly pure feed, or K-values all close to
1: a close boiler or near-azeotrope) can satisfy the residual test at the seed
while V/F is far from the root (|dg/dV| 8e-9 at the seed, 1.3e-8 at the root,
in the review's z = 1e-8 benzene state).  The flash requires the Newton step
on V to be <= 1e-10 and otherwise bisects g(V); it prints and records the
warning "the Rachford-Rice function g(V) is nearly flat" only when the V the
residual test had accepted moved by more than 1e-6.  A close boiler Newton
solved well (alpha 1.02, |dg/dV| ~ 1e-4) prints nothing.  Theory Guide
`sec:rr-ill-conditioned`.

**A SMALL STEP IS NOT A SOLUTION** (C669).  The VL outer loop is converged when
`max_i |ln f_i^L - ln f_i^V|` at the PUBLISHED state is below `fugacityTol`
(default 1e-8; `operation { fugacityTol ...; }`, see `dict-syntax.md`); the step
`|dx| < compositionTol` (1e-6) only triggers the test.  Not met: Newton on
ln K finishes the root; inside 100 x `fugacityTol` the state is published with
the warning "flash equilibrium at the K-function's resolution" (PC-SAFT density
roots, differenced ln phi); above that the flash is UNCONVERGED ("flash outer
loop exhausted", non-zero exit), never a published equilibrium.  Near a critical
point the substitution contracts slowly and a 1e-6 step stood 7e-3 (in ln f)
from the answer: methane + ethane, Peng-Robinson, 295 K, 53 bar, z_CH4 0.15,
V/F 0.7306 before, 0.794659 now (witness
`tutorials/steady/flash/flash26_ch4_ethane_near_critical`).  The same verdict
holds for `bubbleT`/`dewT` and the column's bubble and dew points.  A column
distillate with no bubble point carries the vapour fraction of its own
equilibrium at the published (T, P, z), so a dew-point stream is not priced on
the flash's last digit.  Theory Guide `sec:flash-equilibrium-residual`.

**When the answer is SINGLE-PHASE** (the (T, P) sits outside the two-phase
band), the flash does not refuse: it reports the regime (`Regime:
superheated vapor` / `subcooled liquid`), the absent phase leaves with
F = 0, and V/F reads 1 (or 0) exactly.  The K column it still prints is
then the INCIPIENT ratio (phi_L/phi_V evaluated at the converged state --
"what the split would be at the phase boundary"), NOT a ratio of two
coexisting phases; read it as the direction the split would open from, and
move T or P to enter the band if a real split is what you wanted.


<!-- BEGIN GENERATED unit-acceptance isothermalFlash,flash -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `isothermalFlash` (alias `flash`) accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the feed, split among the phases the package's equilibrium finds at the specified conditions (a vapour, one or two liquids, and any solid phase the case declares); a nonvolatile stays in the liquid (K = 0).
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance isothermalFlash,flash -->

### `adiabaticFlash`
Same as isothermalFlash but the outlet is the (P, H) flash of the inlet's
enthalpy (`flashState::specifiedFlash`): T such that `H_out = H_in`, to 0.01 J/mol.  A pure fluid
flashed into its saturation plateau leaves at Tsat(P) with the lever-rule vapour
fraction (`adiabaticFlash02_wet_water_letdown`; a near-pure mixture: `adiabaticFlash03_near_pure_letdown`; the same on IF97 water: `adiabaticFlash04_if97_trace_letdown`).
If the (P, H) flash cannot answer, the unit reports `Converged: NO` and still publishes.  Spec the pressure only:
```
operation { P <Pa>; }
```
This *is* the `Q = 0, P` corner of the flash DOF — the only duty value that
needs no external device.  A non-zero imposed heat is a `heater(Q)` **upstream**,
not a `Q` key here (the key was removed on purpose: "heat is a stream").

<!-- BEGIN GENERATED unit-acceptance adiabaticFlash -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `adiabaticFlash` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the feed, split among the phases the package's equilibrium finds at the outlet pressure and the inlet's enthalpy (a vapour, one or two liquids, and any solid phase the case declares).
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance adiabaticFlash -->

### `bubbleT`
Newton-1D in T on `Σᵢ Kᵢ(T) xᵢ = 1` at fixed P.  On a `phiPhi` package the
incipient vapour is iterated at every T (Wilson-seeded; EX-05).  On a `phiPhi`
package a point the verdict refuses (the K-function's search lost near the
mixture's critical point, or the stability certificate failing it) is read on the
traced phase envelope of the liquid's composition and the run says so: `fast path
refused (...); the point was located on the traced phase envelope` (C682 S2);
above the cricondenbar it is refused quoting the cricondenbar (Theory
`sec:saturation-on-envelope`; witness `bubbleT03_ch4_ethane_near_critical`).
```
operation { P <Pa>; }
```

### `dewT`
Newton-1D in T on `Σᵢ yᵢ / Kᵢ(T) = 1` at fixed P.  On a `phiPhi` package
(an EoS liquid) the incipient liquid is iterated at every T from Wilson's seed;
a root whose liquid equals the vapour on COINCIDENT cubic roots (the trivial
root, pure components included) or an incipient liquid that does not settle is
reported NOT converged with the physics named; a pure fluid below its critical
point and an azeotrope (two roots) are genuine; the T bracket is 100-700 K (EX-05).
A refused point is read on the traced phase envelope as for `bubbleT` (both dew
temperatures between the critical pressure and the cricondenbar are returned).
`operation { T <K>; }` in place of `P` returns the dew PRESSURE of the vapour at
that T, always read on the envelope: between the critical temperature and the
cricondentherm there are two roots, the ordinary dew point and the retrograde one
above it (C682 S2; phi-phi package only, refused by name otherwise).
```
operation { P <Pa>; }   // or { T <K>; }
```

## Reactors

### `cstr`
Continuous stirred-tank reactor.  **One or many reactions.**
- ONE: Newton-1D in the extent ξ (`reaction <name>;`).
- MANY: the R coupled design equations `ξ_j = r_j(ξ) V_R` solved together by the
  multivariate Newton (`reactions ( r1 r2 ... );`) — this is what makes
  **selectivity** modellable (series A→B→C, parallel A→B / A→C).

```
operation { V_R  <m^3>; }
reaction  <name>;              // single         -> constant/reactions
reactions ( r1 r2 ... );       // MULTI (same grammar as batch/dynamicCSTR)
```
THE VOLUMETRIC FLOW (C378 pilot): Q = F M / rho at the FEED state, rho the
property kernel's liquid density over the constituents PRESENT in the feed
(the same methods as the pump's; an absent component needs no volume); an
all-vapour feed takes the equation of state's vapour volume.  tau = V_R / Q.
A constituent with no volume needs the case's `massWithoutVolume`, else the
kernel refuses by name.
Reversible: add `reversible true;` to a reaction entry — detailed balance
`k_rev = k_fwd / K_eq(T)`.  Duty from the enthalpy balance (formation datum).
Detailed balance is REFUSED on a reaction that changes the number of moles
(Σν ≠ 0): the engine's Kc is the ideal-gas one and these reactors' concentrations
are liquid-basis, so the two meet only when Σν = 0 (C131 reactors review,
2026-10-25) -- give the reverse leg its own `A_rev`/`Ea_rev`, or use an
`equilibriumReactor`/`gibbsReactor`.  An AUTOCATALYTIC (or negative-order) law
on a one-reaction `reactions ( ... )` set has several steady states at one T;
the run reports the one its Newton reaches from the feed and ANNOUNCES every
root of the extent equation at the reported T -- with its stability when the
reactor is isothermal; under an energy balance the other roots do not satisfy it at
that T and are announced as NOT steady states.
Example: `tutorials/steady/reactors/cstr03_series_selectivity` (A→B→C).

**The volumetric flow follows the feed's phase (2026-11-13, C378 pilot).**
Concentrations are `F_i / Q` with `Q` fixed at the feed, `tau = V_R / Q`.
The feed's vapour fraction is the one `resolvedInletVaporFraction` returns:
an UNPINNED authored feed is resolved at its own (T, P, z); a feed that
DECLARES its phase (`phase liquid;` / `phase gas;`, or a vaporFraction) is
taken at the declaration and not re-solved -- so a gas declared
`phase liquid;` is put on the liquid basis, at exit 0 (cstr02 so edited:
tau 1344 s against 7.2 s).  All liquid -> `Q = F sum z_i Vliq_i` (each record's 25 C
volume, as before); all vapour -> `Q = F / rho_molar` from the case's
equation of state (`kernel.vapourVolume.equationOfState` in the property
table, property `vapourVolume`); two-phase -> the liquid basis, announced
once per unit with the vapour fraction (`[cstr] the feed is TWO-PHASE ...`).
A gas-phase CSTR therefore needs a `V_R` sized for the gas: see
`cstr02_reversible_wgs` (V_R 1e-2 m^3, tau ~7.2 s at 600 K, 10 bar).
Theory Guide `sec:cstr-volumetric-basis`.

**The extent is bounded by every consumed species (C498).**  The single-reaction
extent runs on `[-min(F_p/nu_p), min(F_r/-nu_r)]` over all products / reactants
(the reverse bound only when the reaction runs backwards at the feed), the converged
extent must satisfy `xi = r(xi) V_R` with every outlet flow >= 0 BEFORE any clip, and a
law with no root inside the interval (a zero order in the reactant that runs out)
is refused naming it.  The multi-reaction probe tolerance is relative to the feed.
`limitingReactant` is only the reference of X.  Theory Guide `sec:cstr-feasible-extent`.
In the multi-reaction path a direct solve that misses (Monod growth with
decay) is followed by the reactor's own start-up from a vessel full of feed,
announced; "no steady state" is said only where the exhausted reactant's
balance proves it (C1067).

**THE OUTLET IS ITS OWN EQUILIBRIUM (2026-10-17, DEV.md 4c C73)** -- for the
`cstr` and the `pfr` as for the `conversionReactor` (C72, one home:
`src/unitOperations/reactor/ReactorOutlet.H`): the outlet's vapour fraction is
resolved at its own (T, P, z), at the pressure the outlet carries (the feed's,
or a `pfr`'s Ergun-marched one), and no longer copied from the feed under
"a reactor is not a phase-change device" -- a liquid feed whose product boils
used to leave labelled liquid.  A `phase liquid;`/`phase gas;` on the FEED is
not carried; a departure from it is announced (`[cstr] ... the inlet DECLARES
...`).  The isothermal duty `Q_kW` is `H_out - H_in` priced on exactly the
states published (the `pfr` single-reaction path too since C73; it was
`ξ·ΔH_rxn` on the feed's phase rung, which paid no latent heat when the
product left part vapour).  **The `adiabatic` and `heatExchange` energy
balances are on that surface too (2026-10-17, DEV.md 4c C77):** `T_out` is
found with the outlet's enthalpy resolved at each trial T and priced as the
report prices it (`reactorOutlet::pricedOutlet`), so a product that boils or
condenses carries its latent heat INTO the balance -- an adiabatic reactor
publishes `Q_kW = 0` and a jacketed one exactly `UA (T_c - T_out)`, whatever
phase the product leaves in.  A reactor meant to hold its feed's phase is
still declared at a pressure where its product does: the balance is now
right about a boiling product, the liquid-basis kinetics are not (they read
liquid concentrations whatever the phase).  One case is announced rather
than closed: a PURE product at its own saturation temperature, where (T, P)
do not fix its quality (`[cstr|pfr] ... found no outlet temperature at which
the published state carries the enthalpy it conserved`).
A non-isothermal `pfr` whose enthalpy inversion the shared home (`flashState::specifiedFlash`, PH) refuses prints `Converged: NO` with the home's reason and publishes the feed as the outlet (witness `pfr06_refusal_unreachable_enthalpy`: there one step of a coarse 100-step RK4 march overshoots; 400 steps converge); the exception never leaves a recycle.

**Rate laws** (`kinetics { type ... }`, shared by `cstr` and `pfr` via `RateLaw`).
Two families, one formula.  With `theta_i` the concentration (mol/m³) or, when
`basis activity;`, the activity `a_i = γ_i x_i`; and `abar_i = K_i(T)·theta_i` the
adsorbed species (`K_i = K0·exp(B/T)`, `K_i = 1` where none is declared):

```
       k_f ∏ abar_i^{order_i}  −  k_r ∏ abar_i^{orderRev_i}
r  =  ─────────────────────────────────────────────────────
                ( vacantSite + Σ_ads abar_i ) ^ exponent
```

* `type Arrhenius` — no `adsorption` block, denominator ≡ 1: the plain power law.
* `type LHHW` — Langmuir-Hinshelwood-Hougen-Watson.  The denominator is the vacant
  site fraction raised to the number of sites the rate-determining step needs.  It is
  what lets a product **inhibit** its own reaction by covering the surface — something
  no power law reproduces at any order.
```
kinetics
{
    type LHHW;  basis activity;
    A <k_f0>;  Ea <J/mol>;   A_rev <k_r0>;  Ea_rev <J/mol>;   // regressed pair
    adsorption
    {
        exponent 2;  vacantSite 0;         // vacantSite 1 (default) = the "1 +" form
        species ( { component water; K0 0.29086872; B 0; } ... );
    }
}
```
The reverse leg is EITHER `reversible true` (detailed balance off `Kc` — concentration
basis only) OR a regressed `A_rev`/`Ea_rev` pair; asking for both is refused.
`orderRev` defaults to the product stoichiometry.  `operation { catalystLoading <kg/m^3>; }`
converts rate constants reported per gram of dry catalyst into a volumetric rate.
Example: `cstr07_lhhw_methylAcetate` — methyl-acetate synthesis over an ion-exchange
resin, activity basis on UNIQUAC, kinetically limited at 49 % against the 76 %
activity-based equilibrium the same rate law converges to as `V_R` grows.
(`batchReactor`/`dynamicCSTR` remain power-law only.)

**Non-isothermal** (`reactions ( ... );`, or one `reaction <name>;`, which then takes the same path).  `thermalMode isothermal` (default) ·
`adiabatic` · `heatExchange` (with flat `UA;` and `T_coolant;` keys beside it in
`operation`), plus `T_guess` (K).
```
operation { V_R <m^3>;  thermalMode adiabatic;  T_guess 350; }
```
No `ΔH_rxn` source term: on the elements datum the reaction heat already lives inside
`H`, so an adiabatic reactor is simply `H_out = H_in` (`Q_kW = 0` exactly -- while the
outlet stays in the feed's phase; see *THE OUTLET IS ITS OWN EQUILIBRIUM* above).  The extents
are eliminated first — at a **fixed** `T` the design equations are monotone and Newton
lands on the one root — leaving a single function of temperature,
`φ(T) = H_out(T) − H_in − Q_ext(T)`.  That is the textbook *heat generated vs heat
removed* balance, and it can have **three** roots.  Choupo does not hide that: it
**scans** the bracket, prints every steady state it finds, and reports the one nearest
`T_guess`.  Requires `standardThermochemistry` on every reacting species.  Example:
`cstr04_adiabatic` (esterification, +6.1 K — nearly thermoneutral after the acetic-acid
correction; the PFR on the same reaction reaches +7.5 K) · `cstr05_multiplicity` (the scan
counts the steady states in KPI `steadyStates`; the shipped nearly thermoneutral case has
ONE, 300.04 K — a case with three needs a genuinely exothermic reaction, planned) · `cstr06_jacketed` (`Q_kW` equals `UA (T_coolant − T_out)` to the digit).

**CHEMKIN laws in the MULTI path (C-CHEMKIN slice 3).**  `kinetics { type modifiedArrhenius | thirdBody | falloff; ... }`
(`ElementaryRate`) is read here with the SAME grammar as `batchReactor` (`A`, `b`, `Ea`, `units { A "cm3/mol/s"; Ea "kcal/mol"; }`,
`thirdBody { species eff; }`, `low { }`, `troe ( ... )`, `reversible true`), so one `reactions` file runs in both.  A is converted to
the reactor's amount unit (mol/m3 here: 1e-6 per order beyond the first; the batch vessel's kmol/m3: 1e-3).  Refused by name:
`adsorption`, `basis activity`, `A_rev`/`Ea_rev`.  Witnesses: `elementary01..03` (a pair each, CHEMKIN law vs the Arrhenius law it equals).
**PLOG (`kinetics { type plog; plog ( { P 1 atm; A; b; Ea; } ... ); units { A "cm3/mol/s"; Ea "kcal/mol"; } }`).**  The CHEMKIN-II
pressure table: k_i(T) is a modified Arrhenius at each tabulated P (P with its unit, `atm` read as 101325 Pa); between two
pressures ln k is linear in ln P; below the lowest / above the highest k is that end's value (no extrapolation); lines at
the SAME P are summed.  The reaction line's own A b Ea is ignored; `reversible true` is detailed balance.  Reads the bed /
feed pressure (a feed with no P refuses it by name); `thirdBody`/`low`/`troe` on it are refused.  Theory Guide `sec:plog-rate`.
Witnesses: `plog01..04` (each equals `elementary01a` at 3 bar; gate `check_plog`).
**CHEMKIN forms read since 2026-11-21 (Theory Guide `sec:chemkin-forms`), here and in `batchReactor`.**  A species on BOTH sides of a
reversible reaction: one stoichiometry entry with `nu` = the net, `order` = its reactant count, `orderRev` = its product count
(`{ component H2O; nu 0; order 1; orderRev 1; }`; accepted when order - orderRev = -nu).  A single collider (CHEMKIN `(+AR)`):
`thirdBody { AR 1; }  defaultEfficiency 0;` (unlisted species take `defaultEfficiency`, 1 when absent; thirdBody/falloff only).
SRI fall-off: `sri ( a b c [d e] );` instead of `troe` (F = d [a e^(-b/T) + e^(-T/c)]^X T^e).  Explicit (FORD) orders: a declared
`order` on an IRREVERSIBLE reaction, a species outside the reaction listed with `nu 0`; A converts by the sum of the orders.
Gate `check_elementary_rates` (s, d, b, B).
**THE REACTION LIBRARY (C458, C339; Theory Guide `sec:kinetics-library`).**  One FOLDER per elementary gas-phase reaction under
`data/standards/kinetics/` and one FILE per published SOURCE in it (`recordType elementaryReaction`; the folder name is the CANONICAL
EQUATION -- species sorted within each side, reversible oriented smaller side first, `+M` / `(+M)` suffix, `~` for an irreversible one,
`@1`/`@2` for a summed duplicate; the folder is the equation and the file is the source: folder `H+O2=O+OH`, files `OConaire2004.dat` and `MillerBowman1989.dat`, so two published
rate constants of one reaction coexist; no `: * ? < > " \ |` or space in a name, no two names equal ignoring case).  Species are the
catalogue's (`water`, `ethane`); `printedEquation "H + O2 = O + OH";` is the equation as the source prints it, shown beside the canonical
name wherever the run names a reaction.  A species on both sides (`2H+H2=2H2`) is a `spectators true;` record (`order` left, `orderRev`
right).  The grammar is the same `stoichiometry` / `kinetics` grammar as a case, WITHOUT `order` (derived = -nu; an
`order` is refused unless the record says `global true;`), plus `sets { OConaire2004 R1_H_O2_O_OH; }` (the set and the mechanism's own
label), `source { citation; doi; table; page; }` and `provenance`.  A case asks for a set in its `constant/reactions`:
`reactionSet OConaire2004;` (or `reactionSets ( A B );`, or `reactionRecords ( { record "H+O2=O+OH"; source MillerBowman1989; name myR1; } );`
-- `source` is REQUIRED when the library holds the equation from more than one source: the run is refused, listing them, a set draws one source
per equation) and its units list
the labels (`reactions ( R1_H_O2_O_OH ... )`) exactly as before -- inline entries beside it stay legal.  Precedence: the case's
`constant/kinetics/` (a record there declares `variationOf "<stem>";`), then `data/standards/kinetics/`, then `data/local/kinetics/`
(UNVERIFIED), per (equation, source).  Sources: `OConaire2004` (21 entries, Table I, journal p. 607), `Glarborg2018` (Zeldovich and N2O,
Tables 2 and 5, pp. 34 and 41, read twice 2026-11-25) and `MillerBowman1989` (the whole of Appendix A, 235 reactions, and Appendix B, 73;
sets `MillerBowman1989_AppA`, `MillerBowman1989_AppB`, the C1 chain `MillerBowman1989` and its stage sets; Appendix B's differing values in
`MillerBowman1989_B.dat`).
Read by `batchReactor`, `dynamicCSTR`, the flowsheet reactors and `reactionGibbs`.  The run prints the sets used and, for a set whose
declared thermo is a catalogue home, K_c(set)/K_c(run) per reaction; for an explicit reverse (`A_rev`/`Ea_rev`, or two irreversible
entries that are each other's reverse) k_f/k_r against K_c(T) in `batchReactor`.  Witnesses: `ignition01_h2o2` and its variants,
`nox01_zeldovich_postflame` (two sets); `kinetics01_oh_decay` keeps its reactions inline.  Gate `check_kinetics_library`.

### `pfr`
Plug-flow reactor.  The axial march runs on the engine's ODE family (C599): `integrator seulex;`
(default, implicit and adaptive) | `Rosenbrock23` | `Rodas4` | `EulerSI` | `RK4` (the old fixed-step
march of `nSteps` steps, kept to teach its failure: `pfr07_fast_wgs_adaptive` jumps the equilibrium on RK4);
`nSteps` is the number of profile points.  A march that cannot finish is refused by name.  Supports reversible
reactions.  **One or many reactions** — with many it marches
`dF_i/dV = Σ_j ν_ij r_j(F)` (an IVP, no Newton).
```
operation { V_R  <m^3>; nSteps  100; integrator seulex; }
reaction  <name>;              // single
reactions ( r1 r2 ... );       // MULTI
```
For a SERIES network the PFR beats the CSTR (no back-mixing keeps the intermediate):
`pfr03_series_selectivity` gives 79 % of B where `cstr03` gives 53 %, same τ.
**Where its liquid properties come from (C421).**  The liquid basis of a concentration law
(`Q = F v`, `tau_s = V_R / Q`) is `v = M / rho`, `rho` the property door's liquid density of
the feed at the feed's own T, P and composition -- no longer the sum of each component's stored
25 C `Vliq`.  The run's liquid-properties table names the unit and the method.  The bed's gas
side (Ergun) was never on the liquid basis.  A property typed in `operation` is not read.

**Non-isothermal** (`reactions ( ... );`, or one `reaction <name>;`, which then takes the same path).  `thermalMode isothermal` (default — T imposed,
duty a result) · `adiabatic` · `heatExchange` (with flat `U;`, `areaPerVolume;` and
`T_coolant;` keys beside it in `operation`).
```
operation { V_R <m^3>; nSteps 100;  thermalMode adiabatic; }
```
The reactor marches the **total enthalpy** `H` (elements datum) beside the species and
**recovers `T` by inverting it** — so there is **no `ΔH_rxn` source term**: on the formation
datum the heat of reaction is already inside `H`, and an adiabatic reactor conserves it
(`Q_kW = 0` exactly, whatever phase the product leaves in: since C77 every point of the
march is resolved at its own (T, P, z) -- local phase equilibrium along the bed -- and `T`
is recovered on the surface the outlet is published and priced on, see `cstr`).
`T(V)` lands in the axial profile — a hot spot is something you
*see*.  Requires `standardThermochemistry` on every reacting species (a fictitious toy has no
elements datum → refused, loudly).  Example: `pfr04_adiabatic` (esterification, +7.5 K).
**A packed bed's geometry and pressure drop** (multi-reaction path, opt-in, C66):
```
operation
{
    V_R          <m^3>;
    L_over_D     1.5;                                  // the bed's slenderness -- ONE home
    catalyst     { particleDiameter 8 mm; }            // Ergun's equivalent-sphere diameter
    pressureDrop { model Ergun;  voidFraction 0.40;  allowable 1 bar; }   // allowable optional
}
```
`L_over_D` gives the bed a cross-section (D, L, A published as KPIs) and the `pfr`
sizer builds its shell on it, refusing a second `L_over_D` in its designRules.
`diameter <length>;` in its place (C69) DECLARES the cross-section and the length
follows, L = V_R / (pi D^2 / 4) (`D_bed_declared_m` published) -- the form a multibed
converter's beds take, every bed reading ONE plant variable (`diameter $D_converter;`):
a `converterShell` refuses a bed at its own `L_over_D`.  `L_over_D` or `tubes` beside
`diameter` refuse.
A `converterShell`'s sheet carries `T_service` (the hottest port state of its members, a
lower bound on the metal temperature) and its basis states that the wall is NOT de-rated for
temperature and that hydrogen attack / nitriding are NOT checked (no Nelson curve is shipped).
Eq 39 below Table I's 150 atm: written in the case as `Pxi "max(P, Pfloor)"` (a declared clamp
to the 150 atm column, announced by the `P` window), never a table extrapolation
(`ammoniaRate01_dyson_simon`).
`pressureDrop` marches `dP/dV = (dP/dz)/A` from Ergun's equation with the species
(density from the package's EoS, viscosity from its declared `transport` — required,
dilute-gas); the rate law and `T` read the local `P`; the outlet leaves at `P_in − ΔP`
(`dP_bed_bar`, `P_out_bar`, `Re_p_in`, `u_superficial_in/out`, `mu_gas_in`, `rho_gas_in`;
a `P` profile column).  A drop above `allowable` is ANNOUNCED with the remedy — at a
fixed volume the drop goes as (L/D)² (at a declared diameter, as D⁻⁴ to D⁻⁶); nothing
is clamped.  Absent both keys the bed is
the constant-pressure march it always was.  The single-reaction path refuses them.
Example: `tutorials/plant/ammoniaPEQ03_basicDesign` (three beds at the converter's ONE
diameter, solved by its DesignSpec as the smallest at which every bed is within its
1 bar; C66 had each bed at its own L/D 1.5, and at L/D 6 the loop did not converge).
**A cooled MULTITUBULAR bed** (multi-reaction path, `thermalMode heatExchange`, C69):
```
operation
{
    thermalMode      heatExchange;
    catalystLoading  1300;                         // kg/m3, a per-kg rate's bulk density
    tubes   { count $nTubes; innerDiameter 25 mm; length 2 m;    // length XOR V_R
              wallThickness 1.65 mm; wallConductivity 16; }      // wall: both or neither
    catalyst         { particleDiameter 2 mm;  shape sphere; }  // sphere | cylinder
    wallHeatTransfer { model LiFinlayson; }       // OR `U <W/m2/K>;` (overall) -- not both
    coolant { arrangement coCurrent;              // coCurrent | counterCurrent | boiling
              T_in 625 K;  flow 20 kg/s;  cp 1299.13;   // or `utility <sensible record>;`
              film 1000; }                        // W/m2/K, coolant side -- declared
}
```
The tubes ARE the geometry: area per volume 4/d_i, Ergun per tube on N pi d_i^2/4,
the volume N pi d_i^2/4 L (`V_R` beside `tubes.length` refuses; `L_over_D` and
`areaPerVolume` beside `tubes` refuse).  The bed side of U is Li & Finlayson's 1-D
correlation at the LOCAL gas (needs `transport { viscosity; thermalConductivity; }`),
in series with the wall and the declared film; a point outside its window is announced.
A sensible coolant has its own energy balance marched with the bed; counter-current is
SHOT (announced: marches, bracket, residual — a counter-current bed can have several
steady states).  KPIs: `T_max`, `hotSpot_V_m3`, `hotSpot_z_m`, `T_coolant_out`,
`Q_coolant_kW`, `U_in/U_out`, and every number U was computed from at the inlet; profile
columns `T_coolant`, `U`.  The `pfr` sizer then builds a tube bundle in a shell
(`reactor`, needs `tubePitch` and `tubePattern` in designRules) plus the catalyst charge
on the unit's own `catalystLoading`.  Without a `coolant {}` block the flat `U;`,
`areaPerVolume;`, `T_coolant;` form runs as before.  Example:
`tutorials/steady/reactors/pfr05_cooled_multitubular` (o-xylene oxidation; the tube
count SOLVED for a 665 K hot spot).
NOTE: `cstr` computes concentration on the **liquid** molar volume
(Vliq); the `pfr` does so only for a liquid feed and re-prices Q along the bed from the
equation of state for a vapour feed (C461).  For a GAS-phase CSTR prefer
`conversionReactor` (below) — unless its rate law is written in T, P and mole
fractions (a `type expression` with no `c[i]`, next), which reads no Vliq.

**A RATE LAW WRITTEN IN THE CASE: `kinetics { type expression; }`** (the
multi-reaction paths of `cstr` and `pfr`, `batchReactor`, `dynamicCSTR`; since
2026-10-12, DEV.md 4c C67).  Every law reaches a reactor through ONE factory
(`thermo/reaction/ReactionRate`): `Arrhenius`, `LHHW`, `expression`, or a word a
case's `code/` folder registers from `registerUserTypes()` (C++, built by
`bin/buildCode`, LOCAL ONLY — the site cannot compile it; example
`tutorials/steady/userops/userOp03_case_rate_law`).  An expression law is a formula
in `constant/reactions`, compiled once, dimension-checked, and printed back AS PARSED
in the run log:
```
<reaction>
{
    stoichiometry ( { component A; nu -1; } ... );     // no `order`: the formula is the law
    kinetics
    {
        type     expression;
        source   "<the citation the numbers come from>";      // required
        basis    reactorVolume;      // or catalystMass (then the reactor needs catalystLoading)
        rateOf   extent;             // or <component>: the formula is its net formation rate
        parameters  { k0 1.5e3 kmol/m3/h;  E 60 kJ/mol;  Kelvin 1 K; }   // EVERY one with a unit (`-` = pure number)
        tables      { TI { x ( 150 225 300 ); xUnit atm;  b0 ( ... ); yUnit -; } }   // optional; linear, never extrapolated
        definitions { TK "T / Kelvin";  k "k0*exp(-E/(8.314*T))"; }   // dependency order; a cycle refuses
        rate     "k * c[A] / (1 + c[A]/Ksat)";               // dimensions MUST equal the basis
        //  or:  forward "..."; reverse "...";   -- net = forward - reverse; their balance is the law's equilibrium
        rateConstant  { name k; unit kmol/m3/h; }             // optional: published as k_<reaction>
        validity      { P { min 150 atm; max 300 atm; outside announce; unit atm; } }   // or `outside refuse`
        // fugacityCoefficients { N2 gN2; }   equilibriumTemperatureWindow { min 300 K; max 1500 K; }   caveats ( "..." );
    }
}
```
Symbols a formula may read — what the REACTOR supplies, nothing chosen by the law:
`T` [K], `P` [Pa], `x[i]` (mole fraction of the reacting fluid), `p[i]` = x_i P [Pa],
`c[i]` [kmol/m3, as the reactor forms it — `cstr`: liquid basis F_i/Q; `pfr`: F_i/Q, Q local for a vapour feed (C461), the feed's for a liquid;
`batchReactor`/`dynamicCSTR`: n_i/V].  Functions: `exp ln log10 sqrt pow min max`, and
every table column.  NOT supplied: the package's fugacities or activities (a law fitted
with its own writes them as definitions; one fitted on the package's activities is
`LHHW` with `basis activity`).  `batchReactor` and `dynamicCSTR` carry no pressure a law
can read: a formula using `P`/`p[i]` refuses there.  A bare number is dimensionless, so
an empirical correlation "in kelvin and atmospheres" says so in itself (`T / Kelvin`).
Refused by name: an unknown symbol, a dimension mismatch, a parameter with no unit, a
definition cycle, a non-finite value (naming the definition), a table read outside its
points, a `validity` declared `refuse` and left, a basis the reactor's loading contradicts.
**On a GAS bed** (`pfr`, every law in T, P and x — no `c[i]`): the bed reads no `Vliq`, and
every expression law publishes `X_<reactant>`, `y_<product>_out`, `rate_in/out_kmol<S>_m3_h`
(and an `r_<S>_kmol_m3_h` profile column), `GHSV_normal_h`, `tau_gas_s`; with declared
legs and an `equilibriumTemperatureWindow`, `T_eq_outlet_K` and `approach_K` (the
effluent's approach to the LAW's own equilibrium, US 5,352,428's per-bed definition — not
the package's Gibbs surface); with `fugacityCoefficients`, `phi_law_over_pkg_<i>_in`.
Wire `V_R` to a DesignSpec on `approach_K` to SIZE the bed.  Example: the Dyson & Simon
(1968) ammonia law, written in `tutorials/steady/reactors/ammoniaReactor04_kineticSizing` (rung 4
of 4 of the ammonia reactor-model ladder: the engine SOLVES the bed volume),
`ammoniaPEQ03_basicDesign`, and with Eq 39 in the props bench
`tutorials/props/kinetics/ammoniaRate01_dyson_simon` (`rateLawBench`).
An ISOTHERMAL `cstr` or `pfr` written with one `reaction <name>;` reads `Arrhenius` only; with another
`thermalMode` it goes through the `reactions ( )` path and reads any law.  The key `mode` is refused on both.

**CHEMKIN laws in the MULTI path (C-CHEMKIN slice 3).**  `kinetics { type modifiedArrhenius | thirdBody | falloff; ... }`
(`ElementaryRate`) is read here with the SAME grammar as `batchReactor` (`A`, `b`, `Ea`, `units { A "cm3/mol/s"; Ea "kcal/mol"; }`,
`thirdBody { species eff; }`, `low { }`, `troe ( ... )`, `reversible true`), so one `reactions` file runs in both.  A is converted to
the reactor's amount unit (mol/m3 here: 1e-6 per order beyond the first; the batch vessel's kmol/m3: 1e-3).  Refused by name:
`adsorption`, `basis activity`, `A_rev`/`Ea_rev`.  Witnesses: `elementary01..03` (a pair each, CHEMKIN law vs the Arrhenius law it equals).
**PLOG (`kinetics { type plog; plog ( { P 1 atm; A; b; Ea; } ... ); units { A "cm3/mol/s"; Ea "kcal/mol"; } }`).**  The CHEMKIN-II
pressure table: k_i(T) is a modified Arrhenius at each tabulated P (P with its unit, `atm` read as 101325 Pa); between two
pressures ln k is linear in ln P; below the lowest / above the highest k is that end's value (no extrapolation); lines at
the SAME P are summed.  The reaction line's own A b Ea is ignored; `reversible true` is detailed balance.  Reads the bed /
feed pressure (a feed with no P refuses it by name); `thirdBody`/`low`/`troe` on it are refused.  Theory Guide `sec:plog-rate`.
Witnesses: `plog01..04` (each equals `elementary01a` at 3 bar; gate `check_plog`).
**CHEMKIN forms read since 2026-11-21 (Theory Guide `sec:chemkin-forms`), here and in `batchReactor`.**  A species on BOTH sides of a
reversible reaction: one stoichiometry entry with `nu` = the net, `order` = its reactant count, `orderRev` = its product count
(`{ component H2O; nu 0; order 1; orderRev 1; }`; accepted when order - orderRev = -nu).  A single collider (CHEMKIN `(+AR)`):
`thirdBody { AR 1; }  defaultEfficiency 0;` (unlisted species take `defaultEfficiency`, 1 when absent; thirdBody/falloff only).
SRI fall-off: `sri ( a b c [d e] );` instead of `troe` (F = d [a e^(-b/T) + e^(-T/c)]^X T^e).  Explicit (FORD) orders: a declared
`order` on an IRREVERSIBLE reaction, a species outside the reaction listed with `nu 0`; A converts by the sum of the orders.
Gate `check_elementary_rates` (s, d, b, B).
**Mole-changing gas reactions (C461).**  A `pfr` fed all-vapour prices every concentration as F_i/Q with Q the LOCAL
volumetric flow, F_t v_vapour(T, P, z) from the case's equation of state at each RK4 stage, so a gas reaction that changes the mole
count (cracking +40 %, ammonia synthesis falling), a moving T or an Ergun pressure drop changes the concentrations as it must; a liquid
feed keeps its feed volumetric flow.  `cracking01_ethane_sundaram_froment` is ONE `pfr`.  The bed still has no declared temperature or
pressure profile (only isothermal, adiabatic, `heatExchange`, Ergun), so the industrial coil of the source paper is not a case.
Theory Guide `sec:pfr-volumetric-flow`, `sec:cracking-molecular`; gate `check_cracking_yields`.

### `conversionReactor`
Stoichiometric reactor: you **specify the per-pass conversion** of the
limiting reactant; the outlet follows the reaction stoichiometry.  NO
kinetics, NO liquid molar volume — the **honest choice for a gas-phase
reactor** (HDA, hydrotreating, …) where per-pass conversion is set by the
catalyst / residence time, not by equilibrium.  It keeps a **finite**
per-pass conversion, so it is the right reactor when a **recycle** is the
point of the flowsheet (unlike `gibbsReactor`, which runs to ~complete
conversion for an irreversible reaction).  Isothermal only (`mode adiabatic;` is refused by name); the heat of reaction is
**computed from each species' `standardThermochemistry`** (elements datum) — it reports the
resulting `dHrxn_kJ_per_mol` KPI and the duty `Q`.  A `dH_rxn` key in the reactions
dict is **ignored** by the steady reactors; it is an announced override only for
batch/dynamic toy components that lack formation data (see the heat-of-reaction
rule in `energy.md`).
**One or many reactions.**  With many, each extent is a SPEC (there is no solver):
```
operation { conversion  <0..1>;  T  <K>; }   // SINGLE (T optional; default = feed T)
reaction  <name>;        // needs only stoichiometry + limitingReactant (no kinetics)
```
**The `constant/reactions` library file itself** (referenced everywhere,
shown nowhere until 2026-08-23 -- an LLM benchmark agent had to guess it):

```
esterification_etac                       // one block per NAMED reaction
{
    stoichiometry
    (
        { component ethanol;      nu -1; }
        { component aceticAcid;   nu -1; }
        { component ethylAcetate; nu  1; }
        { component water;        nu  1; }
    );
    limitingReactant  aceticAcid;         // conversionReactor: required
    // kinetics { A ...; Ea ...; }         // cstr/pfr/batch only
}
```
Reactants carry `nu < 0`, products `nu > 0`; the block's NAME is what
`reaction <name>;` / `reactions ( ... )` select.

**THE OUTLET IS ITS OWN EQUILIBRIUM (2026-10-17, DEV.md 4c C72)** -- the
outlet's vapour fraction is resolved at its OWN (T, P, z): liquid, vapour or
a split, whichever that state is.  It is never stamped (the unit once
hard-wrote `phase gas;`, which put a spurious ENERGY BALANCE FAILED banner on
liquid-phase duties) and no longer copied from the feed (the 2026-08-24
posture, which carried a liquid feed's `vf = 0` onto an all-gas product).  A
`phase liquid;`/`phase gas;` on the FEED describes the feed only: it is not
carried to the product, and when the product's own equilibrium is a
different phase the run says so (`[conversionReactor] ... the inlet DECLARES
...`).  A reactor meant to hold one phase is declared at a pressure where its
product does.  `outlet vf = ...` is printed with the unit.

**THE DUTY IS PRICED ON THE PACKAGE'S OWN ENTHALPY SURFACE (2026-09-25)** --
`Q_kW`, `Q_reaction_kW` and `Q_sensible_kW` are enthalpy differences taken
through the SAME resolve-then-price rule the energy report applies to these
streams, so a liquid inlet keeps its latent heat inside the duty and a
cubic-EoS package keeps its departure function there.  Both terms used to be
ideal-gas sums (`h_pure_ig`) while the stream the unit publishes was priced by
the package, which is why this unit used to print a `[rating]` line warning
that its own ledger would not reconcile; that line is gone with the gap.
`dHrxn_kJ_per_mol` is a DIFFERENT number and deliberately keeps the doctrine's
rung -- the heat of reaction is `SUM nu_i h_i(T)` on the elements datum -- so
`Q_reaction_kW / extent` equals it under an ideal gas and not otherwise.
```
operation                                     // MULTI -- a PARALLEL network
{
    T <K>;
    conversions
    (
        { reaction r1;  conversion 0.60; }    // fraction of the FEED limiting reactant
        { reaction r2;  extent 0.04; }        // ... or a direct extent [kmol/s]
    );
}
reactions ( r1 r2 );
```
Selectivity is then a **spec** (what the catalyst does), not a result — the honest reactor
when you have neither rate data nor an equilibrium.  Example:
`tutorials/steady/reactors/conversion02_parallel_selectivity` (75 % selectivity).

### `equilibriumReactor`  (alias `REquil`)

When no reaction can give a species a foothold from the feed, the start is refused BY NAME: the species and the reactions that touch them are listed (witness `equil06_refusal_no_carbon_feed`).
Stoichiometric **equilibrium** reactor (the "REquil" of process simulators): you give a
**set of reactions**, each driven to **simultaneous** chemical equilibrium via its
`Kp(T)` (from the species' `standardThermochemistry`, `K = exp(-ΔG°/RT)`) — **no kinetics, no
residence time**.  The R extents are a **result**: the coupled gas-phase ideal system
`Kp_j = ∏_i (p_i/P°)^ν_ij`, `n_i = n_i0 + Σ_j ν_ij ξ_j`, is solved by a Newton on
`ln n_i` (since 2026-09-27) -- with each `p_i` carrying the vapour's own fugacity
coefficient under a real-gas package (`y_i φ_i P`, successive substitution, as the
`gibbsReactor` does; an ideal-gas package evaluates no φ, since 2026-10-25) -- so a
reaction that runs almost to completion is solved like
any other: ammonia burned to NO at 1100 K (ln K 121.5) leaves its NH3 at 1e-14 of the
outlet, and that number is resolved, not lost to a subtraction.  A species below the
smallest double (ln n < about -745) is published as 0 and ANNOUNCED with its ln n.  The
reforming / shift / synthesis workhorse.  Distinct from
`conversionReactor` (extent **given**), `gibbsReactor` (Gibbs minimisation, **no reactions
specified** — cannot restrict *which* reactions equilibrate), and `cstr`/`pfr` (equilibrium
reached only **kinetically**, needing rate data + residence).
```
operation
{
    T                    <K>;   // ISOTHERMAL only (default = feed T); `mode adiabatic;` is refused (C1067)
    temperatureApproach  <K>;   // optional MAGNITUDE >= 0; the sign is the engine's, per reaction
}
reactions   ( r1 r2 ... );      // names from constant/reactions (stoichiometry only;
                                // NO kinetics needed -- Kp(T) comes from standardThermochemistry)
```
The `reactions ( ... )` list is the **one multi-reaction grammar** across the engine
(the `batchReactor` / `dynamicCSTR` take the same); stoichiometry lives in the reactions
library, never repeated inside a unit.  **The list is kinetic knowledge**: a reaction left
out is one the author declares too slow to matter here, and leaving it out changes the
answer -- a `gibbsReactor` over the same species runs every pathway the species list
permits, and a COMPLETE set of independent reactions reproduces it exactly.

**Temperature approach (2026-09-27).**  `temperatureApproach <dT>;` is a MAGNITUDE; a
reaction's own entry in constant/reactions may carry `temperatureApproach <dT>;`,
overriding the global value for that reaction (0 exempts it, and the run says so).  The
direction is assigned PER REACTION on the rule `gibbsReactor` uses (one home,
`src/unitOperations/reactor/TemperatureApproach.H`): a probe solve at the physical T says which way each
reaction RUNS from this feed; exothermic as it runs -> Kp at `T + dT`, endothermic ->
`T - dT`, so every shift pushes Kp against the direction its reaction runs (a reaction
running BACKWARD takes the opposite side from its as-written thermicity).  The reactor stays
ISOTHERMAL at T -- the outlet and the duty stay at the physical T.  A negative value is
REFUSED by name.  The duty `Q_kW` is `H_out - H_in` on the package's own surface
(the feed on its own state, the outlet at its own equilibrium, both priced as the
energy report prices them; since 2026-10-25 -- it used to be the heat of reaction
alone).  A gas-phase equilibrium that leaves a condensable SUPERSATURATED
(`y_i P > Psat_i`, below its Tc), or whose outlet the package resolves with a
liquid (the condensables together above their dew point), is REFUSED, naming the
`gibbsReactor` that carries a liquid.  NOT here: an adiabatic mode, and a liquid phase.
KPIs: `Kp_<name>` (the Kp actually used; withheld, and announced with its ln Kp, when a
double cannot carry it), `extent_<name>_kmol_h`, `conversion_<name>`,
`Q_kW`, `newtonResidual`; with an approach, `T_Kp_<name>` (where each Kp was evaluated)
and `temperatureApproach_K` (the global magnitude, when declared).
Examples: `tutorials/steady/reactors/equil01_reforming` (SMR + water-gas-shift together);
`tutorials/steady/reactors/equil05_order_independent_a` / `_b` (the order of the `reactions` list does not change the start or the answer);
`tutorials/steady/reactors/equil02_methanol_declared_pathways` (one syngas, three
equilibria: Gibbs over every species makes methane, the declared list without methanation
makes methanol, the complete list reproduces Gibbs);
`tutorials/steady/reactors/equil03_ammonia_oxidation_declared_pathways` (ammonia in air:
Gibbs burns it to N2, the NO route declared alone makes NO, its NH3 left at 1e-14);
`tutorials/steady/reactors/equil04_reforming_carbon_declared_pathways` (a reformer that
cokes: see below).

**A PURE SOLID IN A DECLARED REACTION (2026-09-27, C14).**  A reaction may name a
component whose record declares `referenceState pureSolid;` -- `graphite` in methane
cracking (`CH4 <-> C(gr) + 2 H2`) or Boudouard (`2 CO <-> C(gr) + CO2`).  The solid is
its own phase: activity 1, no mole fraction, it leaves ln Q and enters ln Kp through its
pure-solid standard potential, and its amount may be zero.  The phase set is decided as
the `gibbsReactor` decides it: the declared set is solved with the solid ABSENT, the
activity that leaves is read, and the solid APPEARS (the set re-solved with it present,
at activity 1) only where that activity exceeds 1; both verdicts are printed, logged and
published in the `gibbsReactor`'s own KPIs (`n_solid_<name>_mol_s`, `activity_<name>`,
`F_solid_kmol_h`), and the deposit leaves in the outlet's solid phase, priced on the
solid rung.  A pure-solid COMPONENT that no declared reaction touches cannot form; its
activity is still read off the outlet's element potentials and published -- above one,
the declared list is holding a gas SUPERSATURATED in it, a metastable state the
declaration asserts.  That activity exists only where the outlet's fluid is in complete
internal equilibrium; where a species present is not equilibrated (fed past a list that
declares no reaction touching it), it depends on the route and is refused by name.
Refused by name: two solids supersaturated at once, a solid in the feed.  The same
rules, one home: `src/unitOperations/reactor/PureSolidPhase.H`.

### `gibbsReactor`
A feed species with non-zero flow that is missing from `operation.species` is REFUSED by name (it would silently leave the Gibbs inventory).
Equilibrium by direct Gibbs minimisation with atom-balance
constraints.  Four selectable `model`s:
- `elementPotential` (default; Lagrange multipliers; gas + 1 ideal
  condensable; + a pure solid, see below).  A gas below its dew point with
  NO species supersaturated on its own -- a MIXED liquid -- is refused by
  name (C173), naming `reactiveFlash` / `directMin`.
- `reactiveFlash`     (multi-condensable + NRTL; carries a mixed-liquid
  onset too).
- `directMin`         (multi-start Nelder-Mead on the reaction-extent
  null space; its vapour carries the declared EoS's ln phi, so an SRK
  package is not minimised as an ideal gas -- C173).
- `interiorPoint`     (the minimisation solved by Choupo-IP, the primal-dual
  interior-point filter line search of `src/solver/ip/`: min G/RT over the gas
  amounts and the ideal-liquid amounts of the condensables s.t. the element
  balances, analytic gradient and Hessian, no primal seed needed; gas + IDEAL
  liquid (several condensables allowed: Raoult, an activity model of the package
  is not read), ideal-gas package.  The multipliers of the element balances ARE
  the element potentials, **pi = -lambda** (printed in the run, published as
  `lambda_<element>` = pi RT and `ip_lambda_<element>`).  REFUSED BY NAME, with the
  slice that will carry it: a pure solid (B2), a fugacity model / real-gas EoS (B3),
  `barrierUpdate adaptive` (A3), `globalization merit` (A4), a gas phase that vanishes
  entirely.  Optional unit-level block, refused under any other `model`:
  `interiorPoint { barrier condensedPhases | everyAmount; barrierUpdate monotone;
  globalization filter; log ipLog.csv; }` -- `barrier condensedPhases` (the default)
  puts NO barrier on the species of the gas phase (the entropy term already repels
  zero: review R1) and a barrier on the ideal-liquid mixture's amounts; `everyAmount` puts one on every amount.
  In both the answer is FINISHED by the element-potential Newton from pi = -lambda: the liquid is decided at the polished
  gas-only state on the full element totals (never at the barrier-biased point); absent -> that state, present -> the
  element-potential two-phase solve (a mixed liquid keeps the interior point's amounts); a feasible stop on an invisible
  trace species is rescued the same way and announced.  `log` writes the
  per-iteration table (mu, theta, inf_du, compl, steps), the bridge and the amounts as
  a CSV (refused inside `data/standards/`).  The run prints the bridge, the largest
  change the finish makes and, at verbosity 3, the iteration table.  KPIs
  `ip_iterations`, `ip_inertiaCorrections`, `ip_restorations`,
  `ip_polishLargestRelativeChange`.  Theory: `sec:gibbs-interior-point`; witness
  `tutorials/steady/gibbs/gibbs14_interior_point`; gate `check_gibbs_interior_point`.)

```
operation
{
    T  <K>;
    P  <Pa>;
    elements (C H O N );
    species
    (
        { name CH4; atoms ( 1 4 0 0 ); }
        { name CO2; atoms ( 1 0 2 0 ); }
        { name H2;  atoms ( 0 2 0 0 ); }
...
    );
}
```
Optional **`temperatureApproach  <|ΔT| K>;`** — a MAGNITUDE — evaluates
the REACTION equilibrium at `T ± ΔT` while the physical state stays at `T`
— enthalpy, Psat and the energy balance do not move.  It models an
**incomplete approach to equilibrium** for reversible reactions (WGS /
reforming / ammonia) without kinetics; default 0 = full equilibrium.  (No
effect on an essentially irreversible reaction whose K is huge — use
`conversionReactor` there.)  It is ANNOUNCED on every run and the SIGNED
value the engine used is published as the KPI `temperatureApproach_K`.

**YOU DECLARE THE MAGNITUDE; THE ENGINE ASSIGNS THE SIGN (ruled
2026-09-26).**  A real reactor falls SHORT of equilibrium, and which
direction under-predicts depends on the thermochemistry: an **exothermic**
reaction (ammonia synthesis) converts less as temperature rises, so it
under-predicts at a HIGHER evaluation temperature — the engine evaluates at
**T + ΔT**; an **endothermic** one (steam reforming) converts more as
temperature rises, so it under-predicts at a LOWER one — the engine
evaluates at **T − ΔT**.  Positive is conservative only for an exothermic
reaction, which is exactly why the sign is not the author's to choose.  The
engine reads the thermicity of the OVERALL transformation from the feed to
its equilibrium at the physical T (the isothermal enthalpy change on the
package's surface — never the published `Q_kW`, whose sign carries the
feed's sensible heat when feed and reactor differ in T), announces the
direction and the number it read (console + advisories), and where it
cannot decide (no conversion at all) takes `T + ΔT` and says so.  **A
negative value is REFUSED by name** — a bed never crosses its own
equilibrium curve, so the approach has no sign of its own.  Announced, never
judged: a feed already past the equilibrium at T (a quench stage) runs the
transformation the other way, and the approach then lands on the feed's
side.  A `gibbsMap` applies the same rule at every cell.

**A `gibbsMap` cell says `converged 1` only on an equilibrium (C1067).**  A
cell whose gas-only answer leaves a liquid of SEVERAL species unformed is
solved again by `reactiveFlash` (KPI `n_mixed_liquid`; the mole fractions
are those of the gas beside the liquid); a cell with no answer is written
`converged 0` with `nan` and its cause is printed, and the other cells
stand.  A map with no converged cell is refused.  A pure solid that would
deposit above the window of the LIQUID heat capacity it is priced on, with
no `solidHeatCapacity` in its record, is such a cell (glucose above 327 K).

Three limits the engine states itself: the parameter is EMPIRICAL
(calibrated against a real unit, never predicted); it is GLOBAL (one number
for the whole reactor, so it cannot resolve per-reaction approaches such as
shift inside reforming -- `equilibriumReactor`, which DECLARES its reactions,
reads the approach per reaction); and at high pressure **it will absorb missing
fugacity corrections**, so on a 200 bar converter it can silently become a
correction for a poor equation of state rather than the
closeness-to-equilibrium it claims to be.

**`approachTemperature` is RETIRED (2026-09-26) and REFUSED by name.**  It
was a second key read by the same solve and a DIFFERENT model — it shifted
the whole equilibrium evaluation, so Psat and the fugacity coefficients
moved with the chemistry — and it announced nothing, published no KPI, and
ADDED to `temperatureApproach` when both were declared.  A case declaring it
now stops with a message naming `temperatureApproach`, the difference
between the two models and the sign convention; nothing reads it as a
value.  `temperatureApproach` is the one approach key.  (This file used to
name only `approachTemperature`; it named both on 2026-09-25.)

Choupo has **no FRACTIONAL (extent) approach to equilibrium** — a different
definition, not interchangeable with the temperature one — and no pellet
effectiveness factor: η is announced as 1 and judged by nothing.

**A PURE SOLID IS ITS OWN PHASE (2026-09-27, C14).**  A species whose record
declares `referenceState pureSolid;` — `graphite` (solid carbon, alias
`carbon`) is the one this was built for — is listed in `species ( … )` like
any other, but it never enters the gas or liquid mixture: it is a phase of
its own, activity 1, chemical potential = its pure-solid standard potential,
amount ≥ 0.  The reactor solves the fluid WITHOUT it, reads its activity
there (`a = exp(Σ π_k A_ks − g_s/RT)`; for graphite in a reformer,
`a_C = K_cracking·p_CH4/p_H2²`), and deposits it only where `a > 1`, then
re-equilibrates the fluid to `a = 1`.  Both verdicts — APPEARS / ABSENT, with
the activity that decided them — are printed and logged, and published as
KPIs `n_solid_<name>_mol_s`, `activity_<name>`, `F_solid_kmol_h`.  The
deposit leaves in the SAME outlet as its solid phase (the stream's solids,
priced on the solid rung by the energy report and counted by the mass and
element balances).  Limits, refused or unbuilt: one solid present at a time
(two supersaturated at once REFUSES by name); `directMin` REFUSES (it
publishes no element potentials, so the test has nothing to read); the
`gibbsMap` props op carries it cell by cell (CSV column `s_<name>`), and so does
`equilibriumReactor` (C14 slice 2 -- see its section).  Witness `tutorials/steady/gibbs/gibbs11_carbon_deposition`
(S/C 0.8 cokes, S/C 3 does not); gate `check_gibbs_solid_phase`.

**THE SOLVE, LOGGED: `newtonLog <file>;` (2026-09-27, C15).**  Optional, in
`operation`.  The reactor writes its method's structured log as a long-form
CSV (`stage,iteration,quantity,value,unit`) once the solve ends, whether or
not it converged: every Newton iterate's element potentials `pi_<element>`,
`lnN`, residuals `f_<element>` / `f_total`, `normF`, `lnn_<species>`, the
step (`alpha`, `dpi_*`, `dlnN`), the seed route (`leastSquaresSeed`,
`primalSeed`, `primalReseed`), the standard-state terms, and the liquid /
solid tests and searches.  Absent, nothing is collected and every output is
unchanged.  Only `model elementPotential;` writes one (any other method
REFUSES the key by name, because its log would look complete and not be); in
adiabatic mode it covers the final solve at the converged T.  A path under
`data/standards/` is refused.  Witness
`tutorials/steady/gibbs/gibbs12_element_potential_newton`; the EduTool
`element-potential` draws it.

A condensable species ABOVE ITS CRITICAL TEMPERATURE is never tested for
condensation and never given a liquid fraction (C256 (b), `canCondenseAt`): a pure
liquid does not exist there, so H2, N2, Ar -- and NH3 above 405.5 K -- stay in the
gas by rule, not because the continued Psat happens to be large.  Theory:
`sec:gibbs-supercritical`.

For an adiabatic Gibbs reactor (the flame temperature problem), declare
`mode adiabatic;` (an outer Newton on T balances `H_out = H_in + Q`), or wrap
in a DesignSpec that varies `$T`.

## Heat transfer

### `heater`  (1-stream, furnished duty)
Single-stream heater/cooler.  Operation block carries the absolute
thermal power Q (W); T_out AND vf_out are RESULTS: the outlet is the state
whose enthalpy (elements datum, over the state (T, P, z) resolves to) is
H_in + Q, so a stream heated past its bubble point leaves two-phase.  A PURE
stream whose H_in + Q lies inside its latent jump leaves AT Tsat(P) with its
vapour fraction PINNED (for one component (T, P) do not fix the split).
Without an elements-datum enthalpy it falls back to a sensible H_ig /
H_liquid inversion, announced, and refuses to cross the dome.
```
operation { Q  <W>; }   // positive heats, negative cools
```
For "I need T_out = 360 K", wrap in a DesignSpec on `$Q`.  The heater is the
unit that **takes** a Q (its hardware knob); a flash **gives** one.  That makes
"impose 500 kW then separate" a `heater → flash` chain — see [`energy.md`](energy.md)
→ "the flash/heater rule".

On a speciating electrolyte package a duty that passes the boiling point ends in
the two-phase state the isothermal flash finds; one that passes every state the
package can resolve is refused with the last state and the duty it takes
(Theory Guide `sec:heater-refused-state`).

**A package that declares two liquids** (`liquidPhases ( … … )` beside a
`vapour`): the outlet of a heater, `phaseChanger`, valve, exchanger, mixer
or `adiabaticFlash` is resolved with its two liquids when the liquid splits, and
the duty is that of the vapour plus each layer; the log says `the liquid
leaving is TWO liquids`.  The stream still carries only T, P, composition and
vapour fraction.  A BINARY that ends exactly on its three-phase line (one
temperature at one pressure, any vapour fraction) is refused by name: ask for a
temperature or a duty off the line.  Theory Guide `sec:two-liquid-outlet`.

### `phaseChanger`  (aliases `boiler`, `condenser`)
The dome-crossing phase-change unit: one stream in, one (two-phase-aware) stream
out, the heat duty Q a **result**.  Where a `heater` takes a duty and returns the
state, a `phaseChanger` takes a target state and lands the outlet **anywhere** on the
(T, vf) surface — subcooled liquid, inside the dome (0 < vf < 1), or superheated
vapour.  It wraps the isothermal-flash (vf, x, y) kernel + the dome-aware
enthalpy `h = (1−vf)·h_f + vf·h_g`; the KPI `Tsat` of a mixture is its DOMINANT component's, alone at the
TOTAL pressure (the report says so: with air in a steam condenser the dew point is lower); Tsat(P) comes from the pure-fluid (IF97)
kernel for an effectively-pure feed, else from inverting the **dominant**
component's Antoine Psat curve.  `boiler`/`condenser` are the SAME class — the
direction (and the role label `boiler` / `partial boiler` / `condenser` /
`partial condenser`) is **emergent** from the converged vf and sign of Q, not a
model switch.  Q is always reported as `DUTY (result)`, split into latent +
sensible.  The inlet's enthalpy is its DECLARATION when it declares one
(`phase gas;` saturated steam is priced as the saturated vapour, in every
mode, whatever the last digits of P say about the side of the curve); an
undeclared inlet is resolved at its own (T, P, z).  The `heatExchanger`
prices a declared inlet the same way.

P is **held** from the inlet (or set `P`).  Then pick **exactly ONE** outlet
coordinate (a DOF guard rejects zero or two); every mode but `Q` is a built-in
self-target inverse solve (Choupo announces it — no `outerDict` needed):
```
operation
{
    P            <Pa>;   // optional; held from inlet otherwise
    // --- pick exactly ONE of: ---
    Q            <W>;            // duty given → T_out, vf_out are results
    outletT      <K>;           // → Q result
    outletQuality <0..1>;       // target vapour fraction (partial b/c) → Q
    outletState  saturatedVapour;   // or saturatedLiquid → Q
    superheat    <K>;           // T = Tsat(P) + ΔK (vapour side) → Q
    subcool      <K>;           // T = Tsat(P) − ΔK (liquid side) → Q
}
```
**A dominant component above its critical point has no Tsat** (C256 (a)): a dome exists
iff P < Pc of the dominant component AND its Psat curve reaches P at or below Tc (CO2's
Antoine reaches 100 bar below Tc, so the second test alone is not enough); the root is
searched from min(150 K, 0.4 Tc), so N2/H2/CO/Ar get their real Tsat below Tc.  A mixture
dominated by a gas with Tc <= 150 K has no dome centre either.  Without a dome the unit
reports no `Tsat` (no KPI, `none` in the result block), says so once with the true reason,
solves `Q` / `outletT` on the single-phase branch, prices the phase change at the COLD end
(cooling: inlet phases frozen T_in -> T_out, then re-partitioned at T_out; heating:
re-partitioned at T_in, then the outlet's phases frozen; zero when vf does not change), and
REFUSES by name the specs that are a distance from Tsat (`superheat`, `subcool`,
`outletState`, `outletQuality` on a pure dome, the geometry condensation / boiling models).
Theory: `sec:pc-no-dome`.

For an area/HTC **rating** (duty EMERGES from geometry + a coolant/heating
medium) use `model geometry;` with a `geometry{}` + `coolant{}` block (Nusselt
film condensation) or a `boiling{}` + `heatingMedium{}` block (Rohsenow nucleate
flux, Zuber CHF ceiling — a design above CHF is hard-refused).  Theory:
[`theoryGuide`](../theoryGuide.tex) → "Phase changer: the dome-crossing
boiler / condenser".
`model geometry;` REFUSES BY NAME when the film flux x area exceeds the feed's latent
(+ sensible-to-saturation) capacity (message gives the largest duty, the area that
exhausts it, the remedy); it never publishes an outlet beyond the coolant's / heating
medium's inlet temperature.  KPIs `T_utility_in`, `Q_capacity_kW`.  Theory
`sec:phasechanger-exhaustion`.

### `heatExchanger`  (2-stream, ε-NTU rating)
Two process streams; hardware-only (`area` + `U`).  Outputs the duty Q
(ε-NTU) and both streams' new STATE, each inverted from its own enthalpy
H_in ± Q (so a side may leave two-phase).  A PURE stream whose target lies
inside its latent jump leaves AT Tsat(P) with its vapour fraction PINNED —
for one component (T, P) on the saturation curve do not fix the split
(witness `heatExchanger03_pure_water_plateau`).  The inversion brackets the
outlet enthalpy outward from the ε-NTU temperature; an end the package
cannot price (IF97 below 273.15 K, for instance) is a wall and the other end
walks on, so a condensing steam against cold water finds its plateau
(witness `hx02_condensing_steam`).  Only when no bracket exists, or a stream
has no enthalpy datum, does the outlet fall back to the ε-NTU temperature —
announced in the caveat block, with `H_closure_gap_kW` carrying the
difference.  The DUTY stays the sensible ε-NTU's (no latent term): a side
that changes phase is announced, and its Q is not a condenser's.
The published profile is computed SEGMENT BY SEGMENT (20 segments of equal duty,
each side's state from the enthalpy inversion at H_in -/+ q_k/n; plateaus show as
T = Tsat with a vapour-fraction column; energy closes per segment, KPI
`profile_residual`).  KPIs `dT_min_segments` (the minimum approach over the nodes;
negative = internal temperature cross) and `UA_segments` come from it, not from the
terminal pair.  Theory `sec:hx-segment-profile`; gate `check_utility_limits`.

```
inputs  (hot  cold );
outputs (hot_out  cold_out );
operation
{
    area   <m^2>;
    U      <W/m^2/K>;
    flow   counter;     // or `co` / `cocurrent`; default counter
}
```

**A DESIGN MARGIN AND A STOCK LIST ON A DESIGNED EXCHANGER (C503).**  The sizer
route's `design {}` (the `shellTubeHX` sizing of `postDict`, flowsheet exchangers
and column condensers and reboilers alike) takes two optional blocks beside the
bundle: `margin { area <fraction>; reason "..."; }` and `stock { source "...";
reason "..."; tubeLengths ( { length <m>; } ... ); shellIDs ( { insideDiameter
<m>; } ... ); }`.  Absent: the design is unchanged, number for number.  Present:
the calculated area stays what it was, the loop asks the duty times (1 + area) on
each listed length, buys the length of smallest installed area and the smallest
listed shell that holds the bundle, and the sheet shows `A_calculated`,
`A_margined`, `A_bought` (the area the cost is priced on), `A_neededByBought` (what the
bought bundle needs with its own U; `A_calculated` is at the DECLARED tube length).  `overdesign` keeps its
key and is named the rounding surplus on the sheet.  Case:
`tutorials/steady/heat/hxBought01_margin_and_stock`; theory `sec:hx-bought`.

**A pressure drop at or above the inlet pressure of its side is REFUSED**, and
one above a tenth of it is announced for a vapour side: both correlations take
the inlet density all along (C1067).

`model geometry;` rates a declared tube bundle (U and area COMPUTED from the
tubes, Gnielinski/Kern films and the wall) and `model design;` sizes one for a
target outlet temperature; both read `operation.geometry {}` and both accept,
OPTIONALLY, `foulingTubeSide <R> m2.K/W;` and `foulingShellSide <R> m2.K/W;`
there (absent = a clean bundle, the run as it always was; declared, U falls
and `U_clean`, `R_foul_inner`, `R_foul_outer` are published).  The Kern
arithmetic is the same kernel the sizing pass's `shellTubeHX` `design {}`
route uses (`htc/ShellTubeDesign`).  Witnesses
`hxWorkflow1_design_from_duty`, `hxWorkflow2_rate_designed`.

`model BellDelaware;` rates the same declared bundle (`operation.geometry {}`
as above, `tubePattern square|triangular`, `tubeStream` mandatory) with the
Bell-Delaware shell side of Hewitt, Shires & Bott, *Process Heat Transfer*,
Section 6.3.2, instead of Kern: the cross-flow ideal bank (Eq 2.218, Table
2.5) times the baffle-cut factor Jc (Eqs 6.13-6.14), the leakage factor JL
and the bypass factor JB, and a shell pressure drop that sums the cross-flow
and window zones (Eqs 6.20-6.31).  The tube side (`tubeSide { model ...; }`),
the wall, fouling and the eps-NTU duty are unchanged.  It needs an extra
block, and **each of JL, JB (and RL, RB for the pressure drop) is EITHER Bell's
chart reading, declared as a number as the textbook takes it, OR the word
`auto`**, which computes Taborek's closed form (HEDH 3.3, as printed in
Goncalves, Costa & Bagajewicz, AIChE J. 2019, and Mohammadi et al., arXiv
1810.02243; Serth Eqs 6.48-6.53 print the same).  Neither is the default: a
factor left out REFUSES by name, and the run announces which route each took:

```
operation
{
    tubeStream coldTube;
    geometry { tubeID ..; tubeOD ..; tubeLength ..; nTubes ..; passes ..;
               shellID ..; baffleSpacing ..; tubePitch ..;
               tubePattern square; wallMaterial carbonSteel; }
    bellDelaware
    {
        baffleCutPercent     25;       // 15 to 45, else refused
        bundleShellClearance 0.035 m;  // diametral: D_otl = D_s - this
        tubeBaffleClearance  0.0008 m; // diametral
        shellBaffleClearance 0.005 m;  // diametral
        sealingStripRatio    0.2;      // N_ss/N_c (or sealingStripPairs)
        baffleThickness      0.005 m;  // with tubeLength gives the baffle count
        idealBank            Hewitt;   // or Serth (Table 6.1)
        JL 0.58;  JB 0.92;             // Hewitt Figs 6.8, 6.9 -- or `auto`; REQUIRED
        RL 0.33;  RB 0.76;             // Figs 6.10, 6.11 -- or `auto`; both or neither
    }
}
```

The run publishes the chart coordinates a student needs to read the charts
(`BD_leakageRatio` = (Ssb+Stb)/Sm, `BD_leakageSplit` = Ssb/(Ssb+Stb),
`BD_Fbp`) and `BD_Sm`, `BD_Vmax`, `BD_Re`, `BD_h_ideal`, `BD_Fc`, `BD_Jc`,
`BD_JL`, `BD_JB`, `BD_J_combined`; with RL/RB also `BD_Kf`,
`BD_dp_cross_Pa`, `BD_dp_window_Pa` and `dP_shell_kPa`.  Carried and refused
BY NAME: the Hewitt bank for square (in-line) and triangular (staggered,
Re > 300) pitch; the pressure drop for square pitch at P_T/D_o = 1.25 and
cross-flow Re > 2000; rotated layouts, the laminar window drop and the
triangular K_f are not carried.  Properties are the package's at each
stream's inlet temperature; in the default form Jr is not applied and Js is 1.
`auto` on Hewitt's Example 6.2 geometry gives J_L 0.555, J_B 0.916, R_L 0.327,
R_B 0.771 against the book's chart readings 0.58, 0.92, 0.33, 0.76 (h -4.6 %
and shell dP +0.3 % from the printed 769 W/m2K and 4501 Pa); the end-zone
spacing factor R_s is not used there (Hewitt's end zones carry R_B only).
The textbook's own worked example (Example 6.2, a light hydrocarbon) is
reproduced digit by digit by the props bench `bellDelawareBench`
(`tutorials/props/heat/bellDelaware01_hewitt_example62`, declared fluid
properties, gate `check_bell_delaware`); the rating witnesses are
`tutorials/steady/heat/heatExchanger04_bell_delaware_rating` (chart
readings) and `heatExchanger05_bell_delaware_auto` (`auto`).

`form Serth;` (with `idealBank Serth;`) takes the method as Serth, *Process
Heat Transfer* (2007), Sections 6.3-6.7 print it: his F_c through the central
tube limit (Eqs 6.25, 6.35), his leakage areas (Eqs 6.22, 6.36), and J_S, R_S
(Eqs 6.54-6.55, with the factor 0.5) and J_R (Eqs 6.56-6.57) COMPUTED, plus
the end-zone assembly of Eq 6.15 and the ideal-bank friction factor of Eqs
6.2, 6.4 (`BD_JS`, `BD_JR`, `BD_RS`, `BD_f_ideal`, `BD_dp_end_Pa`).  It
requires `clearanceBasis radial|diametral;` -- never defaulted, because Serth
uses d_tb and d_sb as the gap itself while inserting TEMA's diametral values;
`radial` is the reading that reproduces his Example 6.1.  Optional
`jIdeal`/`fIdeal` (chart readings of Fig 6.1, as the example reads them) and
`baffleSpacingInlet`/`baffleSpacingOutlet`.  The central spaces carry R_L as
in Serth Eq 6.9 and the example's arithmetic; the printed summary Eq 6.16
omits it (a candidate erratum, recorded in DEV.md).  Not carried, refused by
name: the laminar window drop (Eq 6.12, shell Re < 100) and the 45 degree
Re 10-100 row of Table 6.1 (a1 printed 0.498, probably 1.498).  Witness:
`tutorials/props/heat/bellDelaware02_serth_example61` (Serth Example 6.1,
every factor computed, 20 printed steps within 0.1 %).

<!-- BEGIN GENERATED unit-acceptance heatExchanger -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `heatExchanger` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of both streams, by the effectiveness-NTU method on a constant heat capacity per stream (re-evaluated at its mean temperature); a phase change inside the exchanger is not modelled by the eps-NTU relation -- the outlet is re-resolved at the package's equilibrium and the change is announced.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance heatExchanger -->

### `evaporator`  (Mode-2 credo-pure)
Single-effect.  Hardware = `area` + `U`.  Heating-side `inputs[1]` is
the chest (steam -- declare `phase gas;` on a saturated supply); the unit
propagates mass + energy through the vessel; T_boil, V/F, P_op all RESULTS.
The duty is `F_chest [h(chest) - h(condensate)]` and the process side is
balanced on the same enthalpy surface the energy report prices, so the
unit's energy row closes.  A component with no enthalpy datum drops the sensible
heats to ideal pure-liquid Cp integrals, announced; the latent heat is still the
package's (`ThermoPackage::latentHeat`) unless the SOLVENT has no datum either,
and only then the record's Watson correlation.

```
inputs  (feed  steam );
outputs (concentrated  vapour  condensate );
operation
{
    area      <m^2>;
    U         <W/m^2/K>;
    Tref      <K>;        // no-datum path only (default 298.15)
}
```

**Several effects, an electrolyte liquor** (`evaporator10_naoh_triple_effect`):
chain the units as in `evaporator03` (the vapour of effect i is the chest of
effect i+1, declare `phase gas;` on the live steam) and close the design with
a `designSpec` on the common `$A` and `streams.liveSteam.F`.  With a
calorimetrically fitted salt (`calorimetricFit true;` in the Pitzer pair) the
unit prints `heat of dilution = X kW` per effect: it is
`n_salt [L_phi(m_out, T_out) - L_phi(m_in, T_in)]`, a REPORTED PART of the
duty (the liquor's enthalpy already carries it), so it contains the
temperature change of L_phi as well as the concentration step and may be
negative.  It is trustworthy only to the record's `lphiValidityMax` (6 mol/kg
for NaOH, 19.4 wt %): beyond it the run announces `EXTRAPOLATED`, and for
caustic the BPE and the dilution heat then drift far from the measurements
(the case header carries the numbers).  Steam above 373 K: the catalogue
water's Antoine fit is +2.5 % at 373 K; a case-local ADOPTED water record
with `vaporPressure { model Wagner; reducing {..} exponents (..) coefficients (..); }`
puts the vessel pressures on the IAPWS saturation equation
(`docs/design/what-water-dat-does-not-say.md` 3.2).  `pureFluids { water
{ method IF97; } }` cannot be combined with a dissolved salt (the
electrolyte formulation refuses the block).

<!-- BEGIN GENERATED unit-acceptance evaporator -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `evaporator` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * One volatile solvent (the single feed component whose role is `volatile` or `solute`), evaporated, and every other component as a nonvolatile solute that stays in the concentrate and raises its boiling point.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed failing `oneVolatileSolvent` -- This single-effect model evaporates ONE solvent: with two volatile components the vapour would be a mixture whose composition the unit has no equilibrium for, and with none there is nothing to evaporate.  (Wine, with its ethanol, is two volatiles.).
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance evaporator -->

## Rotating equipment

### `compressor`
Credo: hardware = `eta` plus **exactly one** of `W_shaft` (the motor;
P_out / T_out are RESULTS, an outer Newton-1D on P_out matching the
isentropic enthalpy) and `P_out` (the header it discharges into; W_shaft is
the RESULT -- the isentropic path to that pressure is ONE inner solve and
the work follows, the pump's precedent; since 2026-10-21, DEV.md 4c C123).
The discharge is priced on its EQUILIBRIUM state: if the gas crosses its dew
point the outlet is published two-phase (vf < 1, announced once with V/F and the
condensed mass; DEV.md 4c C493); a dry outlet is unchanged.

```
operation { W_shaft  <W>;    eta 0.75; }   // motor given -> P_out, T_out results
operation { P_out    30 bar; eta 0.75; }   // header given -> W_shaft, T_out results
```
Both or neither refuses; `P_out <= P_in` refuses (a let-down is a `valve`).
Volumes under the valve's names: `massFlow`, `Q_in`, `Q_out` [m3/s], `rho_in`, `rho_out`, `volumeRatio`; read the
suction volume here, never from an upstream valve.  Theory Guide `sec:compressor-volume`.
**The isentropic outlet may be WET** (C1011 E3): `vf_out_isen` stands beside `T_out_isen`; below 1 the run announces
"WET ISENTROPIC COMPRESSION".  One fluid whose suction entropy is below its saturated vapour's at `P_out` (isobutane,
butane, R-1234yf ... from a saturated suction) ends on the plateau: `T_out_isen` = Tsat(P_out), the vapour fraction by
the lever rule, the work priced there; the real outlet likewise (vf < 1 published).  A mixture whose vapour-branch
answer is not dry goes to the (P, S) and (P, H) flashes too.  Witnesses `refrigerant04_isobutane`, `column44_klemola_mvr`; Theory Guide `sec:compressor-wet-isentropic`.
**Liquid in the suction refuses** (2026-10-21): the inlet is read by what it
means -- an authored stream at its own (T, P, z), a produced one at its
producer's answer -- and a vapour fraction below 1 stops the run, quoting it.
Put a knock-out drum (an `isothermalFlash` at the suction's T and P) in
front and send its vapour to the compressor, or use a `pump` for a liquid.
A recycle TEAR that feeds a compressor is its suction on the first pass:
its seed in `0/` declares `phase gas;` (an undeclared seed carries vf = 0).

**Detailed design** (sizing pass, C440; Theory Guide `sec:compressor-design`): the unit is ONE adiabatic
pass; to see the machine it would be, add `design { ... }` to the compressor's `designRules` in
`postDict`.  It selects the type from Brown's chart (inlet cfm and overall ratio; `machine centrifugal|axial|
reciprocating|screw;` overrides), splits the duty into equal-ratio stages with intercooling, prints per stage the
ratio, T, polytropic head, power and the real-gas Z from the case's package, lists the intercoolers' duties, and
sizes an electric motor at `driverMargin` (1.10).  Keys, all optional: `maxDischargeT`, `maxRatioPerStage`,
`stages`, `intercoolTemperature`, `etaPolytropic` | `etaAdiabatic`, `mechLossFraction`, `coolerDropFraction`,
`coolerDropMin`, `driverMargin`, `motorEfficiency`.  A screw or axial machine has no source limit: declare
`maxDischargeT`.  Every key not declared is read from Brown (2005) at the page the run prints.  The unit's
`W_shaft` stays the costing size; `powerShaft` (staged) is beside it on `design/<unit>/compressor`.
Witness: `tutorials/steady/rotating/compressor03_staged_design`, and `ammonia02_full_plant` (two compressors).

<!-- BEGIN GENERATED unit-acceptance compressor -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `compressor` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the suction, as one vapour mixture priced by the package's enthalpy and entropy.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed that is not a vapour -- A compressor is a vapour machine: its isentropic path (`H_real`, `S_real`) is the VAPOUR root at the overall composition, so a liquid or two-phase suction would be compressed as if it were all vapour while the energy report, resolving the same stream, finds the latent heat of its liquid unaccounted (slugging, erosion and a broken valve plate in a real machine).
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance compressor -->

### `turbine`
Mirror of compressor.  `eta` plus EXACTLY ONE of `W_shaft` (NEGATIVE, energy out; the
discharge pressure is the result) or `P_out` (the shaft work is the result: a local
closed-form inversion, isentropic state at (P_out, s_in), h_out = h_in - eta (h_in - h_s); the
pump's grammar; both, neither, or P_out >= P_in refused by name).  Witness
`rankine05_condensing_cycle` (0.1 bar, quality 0.8899, anchored to the steam tables).  A wet-gas expansion that crosses its dew point is priced on its
equilibrium phases and published two-phase, announced once (C493).
A two-phase discharge whose liquid MASS fraction (moisture) exceeds
`operation { maxExhaustMoisture 0.12; }` (dimensionless, default 0.12, the
usual last-stage erosion limit) prints an ADVISORY once; it changes no number
and adds no KPI (witness `turbine05_exhaust_moisture_advisory`).
A turbine on a MIXTURE finds both discharge states through the same door (PS, PH), never a Newton on T(S): S(T) has a kink at the dew point and the root can sit in its two-phase sliver (witnesses `turbine06_mixture_near_dew`, `turbine07_mixture_near_dew_low_p`, `turbine04_wet_expansion_deeper`); a single component keeps the T search, and so does a compressor whose outlet is dry; inside the dome it uses the door (`vf_out_isen` < 1).
A turbine on a PURE-FLUID package (IF97 water) finds its discharge by the state-inversion door
(`flashState::specifiedFlash`, pairs PS then PH), so a wet exhaust inside the dome is exact
(T = Tsat, vf by the lever rule); witness `rankine03_wet_exhaust` (quality 0.8735).
A unit FED that wet exhaust (phaseChanger, heater, heatExchanger) prices its inlet at the vapour fraction the stream carries
(`flashState::pinnedPureQuality` answers for a pinned or a produced pure stream; `declaredInletEnthalpy` prices it), never by a (T, P) flash on
the plateau; witness `rankine04_wet_condenser` (condenser Q = -37.66 kW = m x h_fg, closure 100 %).
**A WET INLET** is refused unless the case types `operation { minInletQuality q; }` (0 < q <= 1, default 1 = a
vapour only): the smallest vapour fraction this stage admits.  Only ONE pure fluid on a `pureFluids` method
(water: IF97): there a plain lever rule IS the stream's h and s, the price the reports use; a wet mixture needs
its equilibrium split and is refused by name.  Also refused: steam wetter than the limit, a liquid at any limit, a
limit out of bounds (judged before any unit runs, also on a stage fed by another unit).  The run announces the wet
inlet once.  The expansion is an EQUILIBRIUM one at the declared `eta`: no supersaturation and no moisture loss, so
declare an `eta` that allows for them.  In a steam chain only the stages after the saturation line need the key.
Witnesses `turbine08_wet_inlet_stage` (5 bar, quality 0.95, to 1 bar, eta 0.85: 3.994 kW per mol/s, exhaust quality
0.8875) and `stages04_steam_turbine_chain` (80 to 0.1 bar in four stages: 20.11 kW against 19.44 for one unit at the
same eta).  The compressor has no such key: its wet suction stays refused, and the key typed there is announced as
unread.  Theory Guide `sec:turbine-wet-inlet`.

<!-- BEGIN GENERATED unit-acceptance turbine -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `turbine` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the inlet: a dry inlet as one vapour mixture priced by the package's enthalpy and entropy, an admitted wet inlet as one pure fluid on its saturation line.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed that is neither a vapour nor wet down to `minInletQuality` (default 1: vapour only) -- The turbine prices a dry inlet and its isentropic path with the VAPOUR root of the package at the overall composition; a liquid or two-phase inlet priced that way would be expanded as if it were all vapour, hiding the latent heat of its liquid.  An admitted wet inlet is priced on its equilibrium state (the lever rule between saturated liquid and saturated vapour), and the expansion is an equilibrium one at the declared eta: no supersaturation and no moisture loss are modelled.
  * A feed failing `wetInletNeedsPureFluid` -- The wet-inlet expansion is written for ONE fluid on its saturation line, on a `pureFluids` method, where the vapour fraction and the pressure name the state.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance turbine -->

**A computed inlet across the saturation line (pump, compressor, turbine).**
A unit that holds ONE phase of its inlet (its declared acceptance: the pump a
liquid, the compressor and the turbine a vapour) refuses, at the hand-over, a
pure stream that its OWN world places beyond the 1e-6 band on the other side
of the saturation line -- priced at (T, P) there it is the other phase.  It
arises where a saturated state crosses a model boundary (a producer under its
own variant puts it on ITS line).  The message names the stream, the unit,
T, P, p_sat(T) and the formulation in the unit's own world, P/p_sat - 1
against the band, and the producing unit with its formulation; the remedy is
one world for producer and consumer.  One home:
`flashState::heldPhaseBeyondBandRefusal`, applied in `Flowsheet.cpp` where a
unit is handed its inlets.

### `pump`
Incompressible: `ΔP = η W_shaft / Q_vol`, `Q_vol = ṅ·v_molar` (set by the
feed).  The discharge T solves the STREAM balance
`H(T_out, P_out) = H(T_in, P_in) + w_real` on the generic liquid enthalpy, which
carries the pressure term `v (1 - alpha T) dP` (C390, Theory Guide
`sec:liquid-enthalpy-pressure`), so the pump first law closes (pump01/pump02
left the energy-closure KNOWN_OPEN list); a stream with no liquid-enthalpy route
(a salt with no liquid Cp) keeps the closed form `dT = (1-η) w_real / Cp_liq`,
announced.  `ΔP` itself is closed form, no EoS.  Because the relation inverts in closed form
(`W_shaft = Q_vol·ΔP/η`), give `eta` **plus exactly ONE** of:
```
operation { eta 0.65;  P_out 30 bar; }   // header it feeds -> W_shaft is the RESULT (common)
operation { eta 0.65;  dP    29 bar; }   // rise it adds    -> W_shaft is the RESULT
operation { eta 0.65;  W_shaft 2 kW;  }  // motor power      -> P_out/dP is the RESULT
```
Specifying `P_out` is NOT a DesignSpec (the target is local, one-shot) ---
the natural way to size a plant's many pumps without an outer loop each.
A let-down (`P_out < P_in`) is a `valve`, not a pump.
On a PURE-FLUID working fluid (`pureFluids { water { method IF97; } }`) the
discharge T solves `H_real(T_out, P_out) = H_real(T_in, P_in) + w_real`, and
both enthalpies are asked AS LIQUID (2026-11-13, C378 defect 3): a suction
on the saturation line -- a condenser's saturated liquid -- is the saturated
liquid at T_in whatever the last bit of P, never the vapour root (which once
put a closed Rankine loop's pump 125 K hot on another compiler).  The pump
never publishes an outlet it did not find: when that enthalpy lies above the
saturated liquid's at `P_out` (the losses heat the liquid past `T_sat(P_out)`,
measured at 550 K with `eta 0.01`) it REFUSES by name, naming `T_sat(P_out)`,
both enthalpies, `eta` and the remedies (raise the discharge pressure or the
efficiency; a flashing discharge is not this unit's model); a search that
fails otherwise raises its non-convergence -- the inlet temperature is never
published in its place.  A computed inlet that the pump's own world puts on
the vapour side beyond the band is refused when it is handed over (the note
just above this section).  Theory
Guide `sec:pure-fluid-caloric-phase`; gate `check_pure_fluid_phase_asked`.
THE DENSITY (C378 pilot): `v_molar = M / rho`, rho the property kernel's
liquid density at the INLET state through its methods (`liquidProperty::
density`): pure water by its IAPWS-95 reference equation with pressure (the
fact that a record names water; no `pureFluids` needed), a mixture by
`idealMixing` over one leaf per constituent, a solution with a record
(`parameters/solution/<set>.dat`) by its law, a case's marked measurement
inside its box.  A component with no volume (a dissolved ion, a Henry solute)
is REFUSED unless the case declares `approximations { massWithoutVolume {
components ( ... ); maxMassFraction <w>; reason "..."; } }`; the heat-capacity
share leaves those components out too.  The 1000 kg/m3 fallback is gone.
The run's table names the method and its words; "pressure not applied" is
announced only above 2 MPa.  A caustic (NaOH) cannot be pumped yet: the
discharge temperature needs its liquid heat capacity, which the record lacks.
Theory Guide `sec:liquid-density-methods`; cases `tutorials/steady/thermo/liquidDensity0*`.

**Choosing the pump: two levels (C441; Theory Guide `sec:pump-selection`; Gulich,
*Centrifugal Pumps*, 4th ed. 2020, every equation read at its page).**  Neither
changes a case that types `eta`.
```
// LEVEL 1, the generic pump: every number `estimated`, the efficiency from Gulich Eq. T3.9.1
operation {
    P_out 7 bar;                 // or dP; W_shaft is refused (the head would depend on eta)
    efficiency estimated;        // instead of `eta` (typing both is refused)
    selection {
        speed 2900 rpm;
        impeller standardAxialInlet;       // Table D6.1 row (lower limit of nss), or
        // suctionSpecificSpeed 190;       // a maker's nss;  classes: standardAxialInlet,
        //                                 // suctionImpellerAxial, betweenBearings, highPressure, inducer
        // Qbep 55 m3/h;                   // best-efficiency flow of the pump chosen (default: the duty)
        // preferredRange ( 0.85 1.1 );    // Q/Qbep window (default: Gulich's contract example, p. 806)
    }
    suction { staticHead 1 m; lineLoss 0.8 m; inletVelocity 0 m/s; }   // z_e, H_v,s, c_e (default 0)
}
// LEVEL 2, a real pump: the maker's curve is a record of the case
operation { curve myPump;  suction { staticHead -2 m; } }   // constant/experiments/myPump.dat
```
Level 1 prints, each marked `estimated` with its equation and page: `nq` (T3.4.15),
`eta_opt` and its band (T3.9.1, T3.9.10; refused outside `Q >= 0.005 m3/s`,
`10 <= nq <= 100`), `NPSH3` at the BEP from the suction specific speed (Eq. 6.7),
the `NPSHA` of the inlet stream (T2.2.8; `p_v` the Raoult bubble pressure), the margin
against `max(1.25 NPSH3, NPSH3 + 0.6 m)` (Table 6.2) and whether `q* = Q/Qbep` lies in the
preferred range.  With `eta` typed the block is a report and the typed `eta` is used.
Off the BEP the efficiency and `NPSH3` printed are the BEP values (not estimated off-BEP).
Level 2: the record has `property pumpCurve;`, `provenance { kind measured|adopted|illustrative; basis; citation; sha256; }`,
`conditions { speed; fluid; npshCriterion NPSH3; }` and four columns `Q`, `H`, `eta`, `NPSHr`
(units declared per column); the pump is on its curve (`P_out = P_in + rho g H(Q)`,
`W_shaft = Q dP / eta(Q)`), `W_shaft`/`P_out`/`dP` are refused beside it, and a flow
outside the curve's rows is REFUSED by name (no extrapolation; no speed or viscosity
correction).  KPIs: `nq`, `eta_estimated`, `eta_uncertainty`, `npsh3_m`, `npsha_m`,
`npsh_min_m`, `npsh_margin`, `npsh_adequate`, `p_vapour`, `q_star`, `in_preferred_range`.
Standards (Hydraulic Institute, API 610 / ISO 13709, ISO 9906) are cited for what they rule; none of
their numbers is here.  Cases `tutorials/steady/rotating/pump03_generic_selection`,
`pump04_manufacturer_curve` (the curve there is ILLUSTRATIVE, not a maker's).

<!-- BEGIN GENERATED unit-acceptance pump -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `pump` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component the stream carries.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed that is not a liquid -- The pump model is the incompressible one, W = v dP / eta on the LIQUID molar volume, and its outlet is a liquid; a vapour fed to it would be priced on a volume it does not have (and a real pump fed vapour loses its prime).
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance pump -->

### `pressureExchanger`  (the seawater-RO energy-recovery device)
The rotary ceramic pressure exchanger (the ERI PX class): two LIQUIDS
exchange pressure by displacement in a rotor's ducts, the high-pressure
brine pushing out the seawater a duct holds at nearly its own pressure.
Four ports, positional -- `inputs ( highPressureIn lowPressureIn )`: the
brine, then the seawater; `outputs ( highPressureOut lowPressureOut )`: the
pressurised seawater (to the booster), then the spent brine.  THREE
DECLARED PARAMETERS, all REQUIRED with a `source` (a maker's numbers, or
Stover, Desalination 203 (2007) 168-175 -- no default for any):
```
operation
{
    efficiency      0.96;       // pressure-transfer (energy) efficiency, (0, 1]
    mixing          0.03;       // VOLUMETRIC: the brine share of the HP outlet, [0, 1)
    leakage         0.015;      // the HP->LP lubrication flow, share of HP in, [0, 1)
    P_LPout         1.3 bar;    // the drain pressure (REQUIRED: the device sets it by nothing of its own)
    targetPressure  55 bar;     // optional; absent, the brine inlet's pressure is read and announced
    source          "...";
}
```
Three algebraic balances, volumetric (`Q = F v`, a dissolved solute's
volume the solvent's -- the pump's reading): `Q_HPout = (1 - leakage)
Q_HPin`, `Q_LPout = Q_LPin + leakage Q_HPin`; the HP outlet's composition
`mixing` x brine + `(1 - mixing)` x seawater by volume and the LP outlet the
remainder (matter closes by construction; the feed's salinity rise is a
KPI, `feedSalinityIncrease` -- the device's hidden penalty); and Stover's
`eta = (Q_HPout P_HPout + Q_LPout P_LPout) / (Q_HPin P_HPin + Q_LPin
P_LPin)` solved for `P_HPout` with the drain pressure declared.  T is
unchanged (the two inlets must be within 0.5 K; the model is isothermal).
No heat, no work: `Q_kW 0`; the dissipation `(1 - eta)` of the pressure
energy in is published (`dissipation_kW`, `specificEnergy_kWh_m3`) and NOT
put on any stream, like the pump's useful work.  KPIs: `P_recovered_bar`,
`dP_HP_bar` (what the booster restores), `boosterDuty_kW` (HYDRAULIC, to
`targetPressure`), `leakageFlow_m3h`, `mixedBrineFlow_m3h`,
`flowImbalance` (a rotary device runs with `Q_LPin ~ Q_HPin`; the imbalance
is published, never corrected; a feed that cannot fill the duct is
ANNOUNCED as under-flushed, with the effective mixing).  Its design sheet
(`type pressureExchanger` in the postDict's `sizing { units ( ... ) }`,
`designRules { ratedFlowPerUnit 60 m3/h; source "..."; }`) is an array of
rotors, `ceil(Q_LP / ratedFlowPerUnit)` or, declared, `installed { count N;
source "..."; reason "..."; }` (announced; refused when Q_LP/N leaves
[minFlowPerUnit, ratedFlowPerUnit]), NOT costed (no Turton set covers
it).  Witness `membrane27_swro_energy_recovery`: HP pump + exchanger +
booster + one SW30HR-380 stage, the specific energy decomposed.  Record:
`docs/design/a-pressure-exchanger-is-three-balances.md`.

<!-- BEGIN GENERATED unit-acceptance pressureExchanger -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `pressureExchanger` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component the two streams carry, in a liquid whose density the property door can price at the inlet's state.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed that is not a liquid -- The exchanger moves pressure between two LIQUIDS by displacement in a duct: its balances are volumetric on the liquid molar volume, and a vapour has no duct volume to exchange.
  * A feed carrying no aqueous solvent -- the device is the seawater-RO energy-recovery device: both streams are aqueous solutions, the salinity it moves between them is the solute mass fraction on the aqueous solvent, and the stream's volume is its liquid density's (the property door's).
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance pressureExchanger -->

### `electricLoad`  (shaft-work sink)
A stream-less sink for the shaft work a turbine produces (or any `work`
energy port).  No material streams; it just consumes the wired W.
```
**Liquid properties (C421).**  Each inlet's volume per mole is `M / rho`, `rho` the property
door's liquid density of THAT inlet at its own T, P and composition; a dissolved salt's volume
is in the solution's density (the old dilute-solution sum, which gave a salt no volume, is
gone), and a state the door cannot price refuses by name.
{ name G1; type electricLoad;
  operation   { eta  0.97; }                       // generator efficiency
  energyInputs ( { from turbine01.shaft;  kind work;  target W_shaft; } ) }
```
KPIs: `W_shaft` (the wire's work), `W_electric` (= η·W_shaft, the grid feed of a generator),
`W_losses`, `eta_generator`.  Fed by a unit that draws power (an electrodialysis stack, which
publishes `drawsPower`) it is a RECTIFIER instead: `W_shaft` is the DC power in,
`W_electric` = W_shaft/η the grid draw (a cost, not a credit), `W_losses` = W_shaft (1/η − 1),
`eta_rectifier`, `drawsPower`.  See [`energy.md`](energy.md).

## Distillation / absorption (staged separations)

### `distillationColumn`  (alias `column`)
Rigorous multistage MESH column (Mass / Equilibrium / Summation / entHalpy)
with three selectable `model`s.  `WangHenke` and `simultaneous` solve the
*same* constant-molal-overflow (CMO) stage equations -- the flows `L`, `V` fixed
section by section from each feed's quality `q`, no stage energy balance --
and differ only in the numerical strategy; `fullMESH` adds the energy
balance.  (Wang & Henke's 1966 method updates `V_j` from the energy balance
each pass; the `WangHenke` model here keeps the bubble-point loop and drops
that step.)  A single-phase feed's `q` is its ENTHALPIC quality,
`q = (H_V,sat - H_F)/(H_V,sat - H_L,sat)` on the column's enthalpy surface
(the saturated liquid at the feed's bubble point, the saturated vapour at
its dew point): `q > 1` for a subcooled liquid, which condenses vapour on
the feed stage, `q < 0` for a superheated vapour (since 2026-10-26, C169;
until then `q = 1 - vf`, so a subcooled feed counted as saturated and its
sensible heat reached only the reboiler plug).  It is announced whenever it
differs from `1 - vf`.  A two-phase feed keeps `q = 1 - vf`, its resolved
liquid fraction.  A package that resolves reactive equilibrium keeps
`1 - vf` too, announced: its bubble and dew points are the reactive
flash's.  A declared `feedQuality` / `feeds.quality` is a cross-check
against the `q` the column uses and refuses when it disagrees.  Every
enthalpy the column computes with -- duties, and the full MESH's stage
rows -- is the one its streams are priced on (C169), and every stage's K
is the package's at the vapour that stage sends up.

- `WangHenke`     (**default**; sequential bubble-point).  Each outer pass
  solves the component balances by a tridiagonal (Thomas) sweep at frozen
  K, then updates every stage T from its bubble point.  Cheap per pass but
  O(100–500) outer iterations, and it can step *through* an azeotrope
  non-physically.  Use it for **ideal / wide-boiling** systems (Raoult,
  ideal-γ); it is the pedagogical default because each step is inspectable.
  It **stops on the balances, not on the step**: a pass is accepted only
  when every stage's component balance and the column's balance over its
  ports close to 1e-9 of the feed, every bubble point to 1e-9, and the step
  `max|Δx|` is under the declared `compositionTol` (default 1e-6).  The
  report prints all three residuals; `maxOuterIter` (default 200) is what a
  slowly contracting close-boiling column may need to raise.
- `simultaneous`  (constant molal overflow, like `WangHenke`).  Newton-ND on the
  whole block at once — unknowns are the per-stage `(x_{1..n-1}, T_j)`,
  residuals the n−1 component balances plus the bubble-point
  `Σ Kᵢxᵢ − 1 = 0` per stage with `Kⱼ(Tⱼ)` live (Armijo backtracking).
  **Quadratic** (≈5–6 iterations) and **stable through azeotropes** — the
  required choice for **non-ideal / azeotropic** systems (NRTL ethanol/water:
  Wang-Henke fails, `simultaneous` finds the physical sub-azeotrope cut and
  refuses to invent a "past the azeotrope" answer).  Restriction:
  no feed and no side draw on stage 1 -- `feedStage`, every `feeds` entry
  and every `sideDraws` entry take 2..nStages; stage 1 is refused by name
  (its balance carries no feed term, so the feed would be lost).
  `newton bounded|legacy;` in `operation` picks the Newton it runs:
  `bounded` (default) is the Armijo line search with bounds on x and T and
  infeasible trials refused; `legacy` (monotone search, no bounds, clamped
  residual) is declared only where the bounded one is known to stall --
  stripper02, a heel case -- and is announced when declared.
  ONE solve leaves the bounded contract on the engine's own account, as the
  named rung `reaction-off seed`: the constant-molal phase 1 (reaction off) of
  a column that carries a `reaction` block, under the default `newton bounded`
  (`simultaneous` and `fullMESH` alike).  It runs the legacy search with no
  bounds and no fraction refusals, because the products nobody feeds sit on
  x = 0 and the bounded search stalls on that face; it only seeds, phase 2 and
  the full MESH run the bounded contract.  Announced in a `[solver]` line at
  verbosity >= 1 (Theory Guide `sec:column-reaction-off-seed`).
  `seed default|thermodynamic;` in `operation` picks the starting profile
  (C184 slice 2): `default` is the feed-temperature ramp every column has
  always had; `thermodynamic` starts from the package's own equilibrium (the
  feed's bubble point, relative volatilities at it, a Fenske-like split that
  honours `distillateRate`, each stage at the bubble point of its liquid;
  Theory Guide `sec:column-thermo-seed`).  Without the key the thermodynamic
  profile is still the FIRST RUNG OF A RETRY: when the MESH from the default
  seed returns not converged (`simultaneous`, and `fullMESH` separately), the
  SAME equations are re-solved from it, announced in the log and as an
  advisory, the verdict is that model's own residual, and the `[diagnosis]`
  block says a retry was tried when it fails too.  A converged column is never
  retried.  A declared `stageProfile` always wins.  When that ladder fails too
  (`simultaneous`, non-reactive), RETRY RUNG 2 marches the column by pseudo-transient
  continuation and hands off to the steady Newton at |F| <= 0.1 (C538 P1; Theory Guide
  `sec:column-pseudo-transient`; announced with rung, steps, rejections and the hand-off
  residual); `distillationColumn { pseudoTransient { ... } }` in system/solverDict asks for it
  as the first attempt (9 keys, all defaulted and printed: Co0, maxCo, growthMax, serExponent,
  nOuterCorrectors, maxSteps, handOffTol, acceptRatio, maxRejected).  It never changes the
  answer, only the path; it is refused on a reactive column and on `fullMESH`.  `WangHenke` has neither.
- `fullMESH`  (aliases `MESH`, `NaphtaliSandholm` -- they are NOT aliases of
  `simultaneous`: `DistillationColumn.cpp` runs all three names as the full
  MESH).  Converges the `simultaneous` CMO problem first, then promotes the
  stage flows `V_j`, `L_j` to unknowns and adds a per-stage total-mass and
  ENERGY balance, so the traffic follows the real latent heats instead of
  CMO.  A two-phase feed enters each energy row at its own equilibrium
  (x, y), the same pricing the duty and the energy report use.  Same stage-1
  restriction.  A declared `murphreeEfficiency` enters the rows (below).  With a
  `reaction {}` block the full MESH carries the reaction (since C231): see
  **Reactive distillation** below -- it is the model for a reaction that
  CHANGES THE NUMBER OF MOLES (Σν ≠ 0).  A kinetic `reaction` under the full
  MESH is refused by name.  The column may be specified by
  (`bottomsRate`, `boilupRatio`) instead of (`refluxRatio`, `distillateRate`):
  the distillate is then an unknown closed by the top balance (PARTIAL
  condenser only; any mixture of the two pairs refuses by name).

See theory: §Distillation (Wang-Henke) and §Rigorous MESH Newton.
Reference: Wang & Henke, *Hydrocarbon Process.* 45 (1966) 155;
Naphtali & Sandholm, *AIChE J.* 17 (1971) 148.

```
operation
{
    nStages          12;           // (NOT `stages`).  nStages counts the
                                   // EQUILIBRIUM stages, top to bottom, the
                                   // reboiler (stage nStages) included.  A
                                   // TOTAL condenser (the default) is NOT an
                                   // equilibrium stage and is NOT counted:
                                   // stage 1 is the top tray, so 11 trays +
                                   // reboiler = nStages 12.  A PARTIAL
                                   // condenser IS stage 1.  profile.csv has
                                   // 12 rows.  A source that counts its
                                   // total condenser as "stage 1" means
                                   // nStages one LESS here.
    feedStage         6;
    refluxRatio      2.5;          // refluxRatio is REQUIRED; beside it give
    distillateRate 50 kmol/h;      // distillateRate XOR distillateRecovery
                                   // (the XOR is between those two, NOT with
                                   // refluxRatio -- a stray comment here said
                                   // otherwise until 2026-08-23)
    P              1.01325 bar;
}
```

**Subcooled reflux** (`refluxTemperature 18.5 degC;`, optional, `model
WangHenke;` or `model fullMESH;` with a total condenser only; `simultaneous` and a
partial condenser refuse it by name).  Without the key the reflux returns at its bubble point.
With it, the cold reflux is heated to saturation on the top tray by condensing
vapour there, so the liquid running down the rectifying section is
`refluxRatio x D x (1 + phi)`, `phi = [hL(xD, T_bubble) - hL(xD, T_reflux)] /
[hV(y1, T_1) - hL(xD, T_bubble)]`, solved by re-running the column until `phi`
settles (each pass is printed).  `refluxRatio` stays the EXTERNAL ratio (what
the flow meters give); the KPIs add `R_internal` and `refluxSubcooling_K`; the
distillate leaves the same drum and is published at `refluxTemperature`; both
duties carry the subcooling.  A temperature above the reflux's bubble point is
refused.  Witness: `column14_klemola_c4_splitter` (a measured plant: reboiler
8.09 MW on saturated reflux, 9.77 MW with the plant's 18.5 C, 10.24 MW
measured).
`column38_klemola_computed_efficiency` is the same plant with `efficiency { model AIChE; }` (the E_MV computed, mean 1.41 against the measured 1.191); it publishes the dry N_tG, N_tL, N_tOG, E_OG (profile columns, KPI means, per-width variants) and compares them with Klemola's Table 4; the per-width reading puts N_tG within 8 % of Klemola, the per-path default is 2.2 times larger (a comparison, default unchanged).
`column46_jakobsson_dehexaniser` is a second measured plant (40 NYE valve trays, 25
hydrocarbons, SRK, `pressureProfile`, reflux at 35 C): one fitted E_MV = 0.767, tray
temperatures within 0.7 K.

Under `model fullMESH;` (C603; Theory Guide `sec:fullmesh-subcooled-reflux`) there is
no phi loop: stage 1's energy row prices the reflux `R D` at `hL(y_D, T_R)` and the
internal reflux `L_1` is the unknown that row solves (`L_1 > R D`: the cold reflux
condenses vapour on the top tray).  Refused also with a decanter, `refluxReturn`
shares, `liquidPhases two;`, and a `T_R` above the converged distillate's bubble
point.  The CMO phase that seeds the full MESH is re-solved at `R (1 + phi_0)`
(phi_0 priced once at its first top), announced.  KPIs: `refluxSubcooling_K`,
`Q_condenserCondensing_kW` (V_1 down to the bubble point), `Q_condenserSubcooling_kW`
((R+1) D from the bubble point to T_R), `refluxInternalToExternal` (`L_1/(R D)`); the
run prints their sum against `Q_condenser_kW` (zero difference when V_1 = (R+1) D).
column14 on fullMESH: L_1/(R D) 1.2108 (Wang-Henke 1 + phi 1.2092), condensing
-8705.3 + subcooling -1820.9 = -10526.2 kW, Q_reboiler 10125.6 kW against 10240 kW
measured (-1.1 %, a comparison: the paper does not give the feed temperature, and
a q = 1 feed moves it by 267 kW).

**A decanter that returns BOTH liquids** (the organic layer whole and part of
the aqueous one) is not `condenser { type decanter; }`, which sends the whole
second layer out as distillate.  Write the reflux loop as units: the column
with `condenser { type partial; }` and a small `refluxRatio`, a `phaseChanger`
(condenser and sub-cooler), an `isothermalFlash` with `phaseSet LL` (the
decanter, on its own property variant when the paper fits one), a `splitter`,
a `mixer`, a `phaseChanger` (reflux temperature), the returned liquid a
declared tear fed on stage 2 (a feed on stage 1 is refused).  Witness:
`column31_heteroazeo_muller_marquardt` (a measured ethanol / water /
cyclohexane column; the state with one liquid in the decanter is solved, the
state with two liquids on the top trays is not reached from the declared
start tried; the case declares `liquidPhases two;`, and the run is then
"not converged" with the diagnosis, last converged set named).

**The condenser type** (`operation { condenser { type total|partial; } }`,
the same block that names its utility; default `total`, announced).  Both
types solve the same material equations; they differ in what stage 1 IS.
`total`: stage 1 is the top tray, the condenser above it condenses all of
its vapour, and reflux and distillate leave as ONE saturated liquid of that
vapour's composition, `x_D = y_1 = K_1 x_1`, at its bubble point
(`Q_condenser` condenses `(R+1)D` of it).  `partial`: stage 1 is the
condenser, an equilibrium stage; the reflux is its liquid `x_1` and the
distillate leaves as a saturated VAPOUR `y_1` at `T_1` (`Q_condenser` closes
that stage's own envelope; stage 1 is not a tray in the hydraulics).  Under
`fullMESH` a total condenser's stage 1 balances its enthalpy like any tray,
with the reflux entering at the condensate's bubble point.

**A distillate specified by RECOVERY instead of a rate.**  `distillateRate` is a
number, and a number stops being a specification the moment the column sits
inside a **recycle**: the feed changes on every pass, so a rate feasible on the
first is infeasible on the third and the flowsheet fails on arithmetic rather
than physics.  What a design actually fixes is usually a recovery.

```
operation
{
    nStages 66;  feedStage 54;  refluxRatio 2.78;  P 1 atm;
    distillateRecovery { component acetone;  fraction 0.97; }   // XOR distillateRate
    // optional: tolerance 1e-6;  maxIter 40;
}
```

"send 97 % of the acetone in the feed overhead".  It is an **announced outer
secant** on the rate around the ordinary solve, so it wraps either method and
prints every trial at `verbosity >= 2`; it also announces when it has to
retreat from a rate the column cannot solve at (asked for more light material
than the feed carries, the MESH has no solution — a real boundary, not a
wobble).

It **refuses** rather than guess: both distillate specifications declared at
once (they claim the same degree of freedom), a `fraction` outside (0, 1), a
component the feed does not carry, and a **multi-feed** column — there a
recovery must state which feed it is referenced to, and that is not declarable
today, so use `distillateRate` or merge the feeds upstream with a `mixer`.

It is **expensive**: each outer trial is a full column solve.  Inside a
recycle prefer `recycleSolver Wegstein;`, whose pass costs one search, over
`Newton`, whose Jacobian perturbs the tear once per variable and so triggers
one search each.  Witness: `tutorials/plant/acetonePlant`.

**Multiple feeds + side draws (`simultaneous` only).**  A multi-feed column takes
its feeds as **flowsheet streams** — `inputs ( feed feed2 )` — so the plant-boundary
mass + energy balance sees them (information follows the streams; an inline-composition
feed would be a hidden side channel that breaks the boundary balance).  `operation.feeds`
maps each input stream to a stage.  Liquid/vapour side draws are outputs (the rate is
in the operation; they follow distillate + bottoms in `outputs`, in stage order).  The
CMO flow profile `L[j], V[j]` is rebuilt per stage; one feed + no draw reduces exactly
to the single-feed case (existing cases unchanged).
```
// each feed is a real stream with its OWN authored 0/ file (0/feed, 0/feed2)
units ( { ... inputs ( feed feed2 );  outputs ( distillate bottoms intermediateCut );
  operation
  {
    nStages 15;  refluxRatio 3.0;  distillateRate 42 kmol/h;  P 1.013 bar;
    feeds      ( { stream feed;  stage 5;  quality 1.0; }      // stream -> stage
                 { stream feed2; stage 11; quality 1.0; } );
    sideDraws  ( { stage 8;  phase liquid;  rate 15 kmol/h; } );   // phase liquid|vapor
  } } )
```
(A single feed keeps the legacy `in feed;` + `feedStage`.)

**Pressure per stage** (optional `operation { P <p1>; pressureProfile { model linear; trayDrop <dP>; } }`
or `bottom <P_N>;` -- exactly one; C765 S1b; Theory Guide `sec:column-pressure-profile`).  `operation.P` is the
pressure of stage 1 and is REQUIRED with the block; stage 1 (partial condenser: stages 1-2) carries P, each tray
below adds one drop, the reboiler is stage N; `bottom` is assigned to stage N.  No condenser or reboiler drop: the
distillate leaves at P_1.  Read by `model fullMESH;` (+ aliases) and `model simultaneous;`; REFUSED by name on
Wang-Henke / totalReflux / rateBased, with `reaction {}`, beside `efficiency {}` or `hydraulics {}`, with
`model hydraulic;` (not built), on the sensible-datum surface, for a stream feed below its stage's pressure, and
by the sizer when `pressureDesign` (gauge) is below P_N.  Published only when declared: profile column `P` [kPa],
KPIs `P_top_bar`, `P_bottom_bar`.  `trayDrop 0` prints what a single pressure prints.

**Heat on a stage** (side reboiler, side condenser, interheater, intercooler; C1016 S1; Theory Guide
`sec:column-stage-heat`; witness `column45_side_reboiler_intercooler`).  `model fullMESH;` only:
```
operation { nStages 15; feedStage 8; refluxRatio 2.0; distillateRate 50 kmol/h; P 1.01325 bar;
    stageHeat ( { name intercooler;  stage 4;  duty -150 kW; utility coolingWater; }     // negative cools
                { name sideReboiler; stage 12; duty  300 kW; utility steamLP; } );        // positive heats
}
```
`name`, `stage`, `duty` required, `utility` optional (inside the entry; else picked by the stage's temperature).
Stages 2 to nStages-1.  Several entries on one stage add up.  The term is in that stage's energy row only;
`Q_reboiler_kW = dH - Q_condenser_kW - sum of the stage duties`, checked against the reboiler's own envelope.
Publishes `Q_<name>_kW`, `T_<name>`, a `columnParts` entry (kind `stageExchanger`), and the profile columns
`V_kmol_h`, `L_kmol_h`, `Q_stage_kW` (the heat each interior stage took, read back).  In the energy balance, the
second-law ledger (at the stage's T) and the utility allocation.  REFUSED by name: every other model; stage 1 under
every condenser; the reboiler stage; a repeated name or one the column uses (`reboiler`, `condenser`, `top`,
`bottom`, ...); an unknown key; `from <column>.<name>;` heat wires (not built).  The exchanger is not sized (said by
the sizer).  A duty too large ends not converged and names the stage that ran dry and the nearest duty.

**Murphree tray efficiency** (optional `operation { murphreeEfficiency <E>; }`, E > 0,
every model: `WangHenke`, `simultaneous`, `fullMESH`).
`y_j = E·K_j·x_j + (1−E)·y_{j+1}`, folded into an effective K with `y_{j+1}` lagged one
outer pass (exact at convergence).  Default `1` = the ideal stage, byte-exact.  With
`E < 1`, `nStages` counts **real trays** — which is what the hydraulics pass then sizes.
`E` is DECLARED (O'Connell, a chart, or plant data); the engine never invents it.
Example: `column11_murphree` (E = 0.70 → distillate 98.12 % → 95.05 %).
Under `simultaneous` / `fullMESH` (C538) the vapour is eliminated by the recursion
`y_N = K_N x_N; y_j = y_{j+1} + E (K_j x_j − y_{j+1})` from the reboiler up, on the trays
only (reboiler and a partial condenser stay equilibrium devices; stage 1 is the top tray
under a total condenser or a decanter).  The Jacobian is not block-tridiagonal: since
C603 it is built by the chain rule `dF/du = H_u + H_y M Y*_u` (`M_lk = E (1-E)^(k-l)`;
Theory Guide `sec:murphree-chain-jacobian`; audit `CHOUPO_MURPHREE_AUDIT=1` against the
dense FD; column14 fullMESH 158.5 s -> 6.51 s single thread, same answer), dense FD only
with a decanter, reflux shares, reaction or `jacobian fd;`.  `E > 1` is accepted
(measured on industrial trays) and announced; the smallest tray vapour fraction of the
answer is printed, never clamped.  On a two-liquid stage `y*` is the vapour in equilibrium with both
liquids (`K^I x^I = K^II x^II`), printed.  The computed `efficiency { model ...; }` is on
`WangHenke` / `totalReflux` and, since C734 S3, on `model fullMESH;`: the full MESH is
re-solved at the efficiencies the kernel computes from its own traffic until they stop
moving (a fixed point: stop by the a-posteriori bound `dE rho/(1-rho) < 1e-8`, final pass
at the settled E so the printed residual is below it, Wegstein only if rho > 0.5, refusal
by name on rho >= 1, 30 passes or Fair psi >= 1; Theory Guide `sec:tray-efficiency-mesh`;
refused with decanter, two liquids, reaction, shares and side draws).  Witness of the
computed arm: `column37_yanagi_efficiency_fullMESH` (8 passes, rho 0.07-0.10, E_MV 0.741
to 0.976).  Witness: `column27_murphree_fullMESH`; gate
`check_murphree_mesh` (simultaneous vs Wang-Henke at E = 0.7, E = 1 bytes, monotone sweep).

**A column that does not converge says which of four things it is** (C184 slice 1;
Theory Guide `sec:column-diagnosis`).  When a Newton returns NOT converged the run prints
a `[diagnosis]` block, on failure only (a converged column prints nothing of it and no
number moves): **(A)** the specification is physically infeasible -- the declared
distillate plus side draws is not less than the feed (B <= 0), a negative reflux ratio, or
constant-molal-overflow flows that starve a stage; **(B)** a stage could not be priced at
a state the solve reached (the stage pricing's own refusal is quoted); **(C)** the Jacobian
at the best iterate is singular or ill-conditioned (row- and column-scaled
condition number above 1e9) -- the weakest equations and least-determined unknowns are
NAMED as stage, component and kind of equation, with the physics when it is readable (a
component all but absent from a stage); **(D)** a residual or derivative that is not
finite, an empty equation, an unknown in no equation -- a defect of the engine, not the
case.  Else it says it could not tell and lists what it tried.  It never prints a row
number of the flattened system.  Extrapolation notices (a vapour pressure outside its
declared `Trange`) are listed as notes, never as a cause by themselves.  A failed column whose declared `distillateRate` (or the bottoms, feed minus
distillate) is within 5 % of ONE component's feed is also told so, by name, as the FIRST LINE of the
diagnosis (a named suspect, never the verdict's letter: a hard feasible column sits in the same window): "the specification pair (distillateRate = ..., refluxRatio = ...) is NEAR-SINGULAR:
the distillate rate equals the toluene fed ..." with the way out (a rate a few percent away,
or a purity/recovery spec of a key component); read from the declared numbers only
(Theory Guide `sec:column-near-singular`; case `column25_near_singular_spec_refusal`, `.expect-refusal`).
Limits: a purity
the feed cannot reach is NOT detected (`distillateRate` with `refluxRatio` declares no
purity, and an unconverged iterate cannot testify to the specification); `WangHenke` has
no Jacobian and reports (A) or could-not-tell only; failures thrown before the first
Newton iterate (the seed cannot be priced) keep the thrower's own refusal.  Held by gate
`check_column_diagnosis`.

**Total reflux** (`model totalReflux;`, C329): no feed, no products, no `in`/`outputs`
wires.  The c degrees of freedom a closed column leaves open (how much of each
component circulates) are closed by `operation { totalReflux { boilupRate <kmol/h> |
fFactor <(m/s)(kg/m3)^0.5>; specifiedAt reboiler; composition { a 0.3; b 0.7; } } }`
-- the boil-up and the reboiler liquid.  On every cut y = x and V = L exactly, and
every stage energy balance is solved (the vapour flow follows the latent heat); the
condenser is total, `fFactor` needs `hydraulics { diameter; }`.  KPI
`overallTrayEfficiency` is a test report's definition: the Fenske slope of
ln(x/(1-x)) per tray over ln(alpha).  Pressure drop is not fed back (every stage at
`P`).  The energy closure is published as CONSISTENT BY CONSTRUCTION, NOT VERIFIED:
the march defines every V_j from Q_R, so -Q_C = Q_R identically and there is no second
route (the packed bed assigns Q_C = -Q_R, same word).  Examples: `totalReflux01_c6c7_yanagiRun628`, `totalReflux03_glass_pilot`.
`efficiency {}` and `packing {}` are read ONLY under `model totalReflux;`: on any other
column model they are REFUSED before solving (the column would otherwise run on ideal
stages), and `packing {}` with `efficiency {}` on one column is refused too.
```
{ name column; type distillationColumn; model totalReflux;
  operation {
    nStages 11;  P 34 kPa;  condenser { type total; }
    totalReflux { fFactor 1.47; specifiedAt reboiler;
                  composition { cyclohexane 0.284; nHeptane 0.716; } }
    hydraulics  { diameter 1.2; ... }      // fFactor needs the diameter
  } }
```

**Computed tray efficiency** (`operation { efficiency { model AIChE; lightKey a;
entrainment FairMedian|none; } }`, exclusive with
`murphreeEfficiency`; implemented under `model totalReflux;`, binary only, and under `model fullMESH;` (C734 S3), where a mixture of more than two components takes `efficiency { lightKey a; heavyKey b; }` (or the operation's own pair, refused if they differ; refused if absent or not in the package) and ONE E_MV per tray on the pseudo-binary Y = y_a/(y_a + y_b) with the local slope m printed per tray; Theory Guide `sec:tray-efficiency-pseudobinary`); `hydraulics { trayType valve; }` in the efficiency path stays `model AIChE; entrainment none;` (Perry Eq. 14-99 was tested on sieve trays only; Theory Guide `sec:tray-efficiency-twopass`); with the Klein keys (`holeDiameter`, `valveThickness`, `valveLegs`, `valveMaterial`|`valveMetalDensity`, `deckThickness`, `numberOfValves`|`holeAreaFraction`) the valve tray is RATED (C737 S2): Klein's dry head and regime per tray (`sec:valve-tray-dry-head`), and with `aerationFactor` DECLARED (beta, Perry Fig. 14-38b upper curve, no default) the wet head h_t = h_d + beta (h_w + h_ow), stage dP and downcomer backup (`sec:valve-tray-wet-head`); without it the run prints the trays' F_va range (chart units) and publishes no `dP_column_kPa`/`downcomerBackup_max_mm`/`downcomerFloodStages`; weeping has NO correlation (C764: Klein's closing point is published instead as `F_CBP_hole_Pa05`, `F_CBP_active_Pa05`, `uOverCBP_min` and the profile column `U_CBP`, and every tray with all valves closed gets a named ADVISORY, not a refusal; fixed valves refused; Theory Guide `sec:valve-tray-closing-point`; case `column43_valve_turndown`); KPIs `traySpacing` (the ONE home of the spacing: a `designRules traySpacing` that differs is refused), `valvesPerTray`, `trayTypeValve`, `floodApproach_mean` (Fair, NET area, mean over the trays), `valvesClosedStages`, `valvesFullyOpenStages`, `U_CBP_min`; profile columns `valveRegime`, `uOverCBP`, `h_d_mm`, `F_va`, `h_wet_mm`; a valve tray with no Klein keys is not rated and the pass names the missing keys; `hydraulics { passes 2; diameter; flowPathLength; activeArea; sideWeirLength; centreWeirLength; sideDowncomerArea; centreDowncomerArea; [downcomerClearance;] }` on a SIEVE tray is RATED (C737 S1: F_LV per pass, each outlet weir and apron q/2, `sideDowncomerArea` is the SUM of the two side downcomers and each weir length ONE weir, downcomer backup paired tray-above/tray-below per Kister 1992 pp. 351-352, stage dP the mean of the two tray kinds, flood/backup/residence the worse; DESIGN of a two-pass tray refused; the efficiency reads the same layout and every model is legal; Theory Guide `sec:two-pass-hydraulics`): each tray's
E_MV from the `hydraulics` geometry, its own traffic and the package's transport
(Chung + Fuller in the vapour; in the liquid the viscosity and the EFFECTIVE
diffusivity the property dictionary declares, see "Liquid properties of a column"
below) -- AIChE transfer units
(Treybal 3ed 6.38, 6.61-6.64), point efficiency (6.51-6.52), eddy diffusion along the
flow path (6.57-6.59), then Colburn's entrainment loss with Fair's median psi at the
tray's approach to flood (Perry 9ed 14-98/14-99).  The correlations carry NO hole
area: open area acts only through the hydraulics.  Examples:
`trayEfficiency01_yanagi14`, `trayEfficiency02_yanagi08` (FRI data, Yanagi & Sakata 1982).
`model ChanFair;` (Chan & Fair 1984, Eqs 9-26; open area only through the approach to
flood) and `model SyedaChuang; holePitch <m>;` (Syeda, Afacan & Chuang 2007, Eqs 1-35;
sees hole velocity, open area and pitch) are selectable beside it; both were fitted on
data that include these FRI trays (in-sample), whereas AIChE is out-of-sample on them.
A measured load the model cannot reach (Fair's psi >= 1: the column refuses) is a MODEL
MISS and is counted as one in the design record, not set aside.  Examples: `trayEfficiency05_chanFair_yanagi14`,
`trayEfficiency06_syedaChuang_yanagi14`, `trayEfficiency07_syedaChuang_yanagi08`.
```
efficiency { model SyedaChuang;      // or AIChE | ChanFair
             lightKey cyclohexane;
             holePitch 0.0302;         // m, SyedaChuang only
             entrainment FairMedian; } // or none
hydraulics { pressureDropModel BollesFair; ... }   // default Sinnott
```

**Packed bed at total reflux** (`model totalReflux;` + `operation { packing { model
RochaBravoFair; diameter; height; specificArea; voidFraction; corrugationAngle;
corrugationSide; surface gauze|sheetMetal; [surfaceEnhancement]; lightKey; } }`,
no `nStages`): the composition is integrated up the bed,
dy/dz = (y* - y)/H_OG, with Rocha-Bravo-Fair holdup, pressure drop and flooding
(IECR 32 (1993) 641) and HETP (IECR 35 (1996) 1660); the top pressure is the
specification and the bed's own pressure drop sets the bottom.  KPI `HETP` = bed
height / Fenske stages.  Binary only.  Examples: `packing01_schulz_0p10bar`,
`packing02_schulz_0p02bar` (Montz-Pak A3-500M, Schulz et al. 2018).
`model Delft;` (Olujic et al. 1999, working equations of Fair et al. 2000) reads
`corrugationBase`, `corrugationHeight`, `elementHeight`, `holeFraction` instead of
`corrugationSide`/`surface`: `packing03_schulz_delft_0p10bar`, `packing04_schulz_delft_0p02bar`.
**`model BilletSchultes;`** (Billet & Schultes, Trans IChemE 77A (1999) 498; `model rateBased;` ONLY -- the
transfer-unit bed refuses it by name) is the law for a RANDOM packing (also serves a structured one): loading
and flooding points, holdup, pressure drop, film coefficients and interfacial area from `specificArea`,
`voidFraction` and the six constants of the packing `CS CFl Ch CP0 CL CV` (typed inline in `packing {}` or, with a
`record`, from `correlations { BilletSchultes { ... } }`).  A bed past the flooding point is refused (`FLOODS`);
a state outside the paper's Table 1 window is ANNOUNCED with its range, never refused; the system is taken as
neutral or positive in surface tension (no Marangoni correction).  The published flooding fraction is the KPI
`uV_over_uVFl_max` (not `dP_over_dPflood_max`).  The six constants are the authors' fit: every packing of the
paper's Table 2 is in-sample.  Catalogue (random): `PallRing-metal-50`, `PallRing-metal-25`,
`PallRing-plastic-50`, `PallRing-plastic-25`, `Raschig-ceramic-25`.  Example:
`ratebased05_billetSchultes_pall25_c6c7`.  Theory Guide: sec:billetSchultes.
**`model Onda;`** (Onda, Takeuchi & Okumoto, J Chem Eng Japan 1 (1968) 56; `model rateBased;` ONLY) gives `a_w`, `k_L`, `k_G` of a RANDOM packing from its Eqs (1)-(3); needs `nominalSize` and `criticalSurfaceTension` (Bravo & Fair 1982 p. 163) under `correlations { Onda { } }` of the record, and takes hydraulics from Billet-Schultes on the same record (refused by name without its six constants).  `k_G` constant 2.00 below 15 mm, else 5.23, announced.  Stated scatter +-20 % (k_L), +-30 % (k_G); Table 1 check worst -34.7 % (fit-consistency, `check_onda`).  Same bed as ratebased05: HETP 0.3496 m against 0.4658 m (wetted fraction 0.856 against 0.348).  Example `ratebased06_onda_pall25_c6c7`, props `onda01_table1_liquids`.  Theory Guide: sec:packing-onda.

**Packing records for measured columns** (C715 S4): `Berl-ceramic-13` (Billet-Schultes 1999 Table 2a: `Ch`, `CL`, `CV` only; `CS`, `CFl`, `CP0` are blank in the paper, so `model BilletSchultes;` and `model Onda;` refuse it by name) and `Mellapak-250Y` (Tsai 2011 Table 2 geometry, `surfaceEnhancement` 0.350 from Rocha 1996 Table 1; no element height, no `CL`/`CV`: Delft and Billet-Schultes refuse by name).  Valenz et al. 2011 measured kLa and a on Mellapak 250Y in water; Rocha-Bravo-Fair answers for aqueous liquids since C715 S4b (cos gamma = 5.211e-16.835 sigma above 0.055 N/m, Rocha 1996 Eq 12): a_e AAD 74.1 % and kLa AAD 49.2 % against the measurements (model below at every point), pinned by `check_packing_anchor`.  `effectiveArea Tsai;` in a `model RochaBravoFair;` packing (default `RochaBravoFair`) swaps the area for Tsai et al. 2011 Eq 21 (reads `corrugationSide`, `corrugationBase`, `corrugationHeight`; no `surface`, no `surfaceEnhancement`; k_L, k_G, hydraulics stay Rocha-Bravo-Fair's: a combination); window ap 125-500, 2.5-75 m/h, sigma 30-72 mN/m; on Valenz: a_e AAD 7.5 %, kLa AAD 125.9 % (film coefficient high).  `filmCoefficients Wang;` (default `RochaBravoFair`) in the same block replaces k_L and k_G by Wang 2015 Eqs 5-16, 5-17 (Sh_L = 1.79 Re^0.74 Mi^0.42 Sc^0.5, Sh_G = 0.83 Re^0.58 Mi^0.30 Sc^0.5, Mi = 6/(a_p^3 B^2 h tan theta); reads `corrugationBase`, `corrugationHeight`; aqueous data, outside that window the law is not held); in-sample on Wang's Appendix D: k_L AAD 16.5 % (Mellapak 250Y), k_G 2.5 % (fit-consistency, not validation); independent, Tsai area x Wang k_L against Valenz: kLa AAD 25.0 % (signed -55 % at 2.5 m/h to +3 % at 100).  Theory Guide: sec:packing-anchor, sec:packing-tsai, sec:packing-wang-films.

**Packing hydraulics against measurement** (C715 S4g): Wang 2015 Table C.1 measured dP/Z and holdup in air/water (Mellapak 250Y, Super-Ring #0.3, #0.7; case `props/transport/packingHydraulics01_wang2015`, gate `check_packing_hydraulics`).  AAD of the engine: Rocha-Bravo-Fair on Mellapak 250Y dry dP 11.6 %, irrigated dP below flood 22.9 % (+2.7 % signed: no loading region, high below loading and 35-80 % low in it), holdup 37.0 % low, F_G at 1630 Pa/m 61 % high; Billet-Schultes on Super-Ring #0.3 dry dP 37.3 % high, irrigated 28.6 % low, holdup 24.9 % low, flood F_G 41.5 % high (11 % at 12 m/h, 82 % at 73 m/h).  Not comparable: Delft (no h_pe), Billet-Schultes on Mellapak 250Y (no C_L, C_V) and on #0.7 (no Table 2a row); Table C.1 has no #0.5.  Theory Guide: sec:packing-hydraulics-anchor.  Second anchor (C715 S4i, case `props/transport/packingHydraulics02_raschig_superring`): the manufacturer's measured dP curves, RASCHIG Product Bulletin 250 p. 7 (Super-Ring #0.3, #0.5; 0.288 m; air/water, 20 C assumed; digitised from the PDF vectors, 128 points): Billet-Schultes dry dP +10.8 % / +7.4 %, irrigated AAD 10.2 % / 10.0 % (high at low F_V, low towards loading).  No packing factor is printed (bulletin or Perry Table 14-13 for #0.3-#0.7): the GPDC has no Super-Ring row; never back-calculate one from the curves.

**GPDC flood law** (C715 S4h): `hydraulics GPDC;` with `packingFactor` (1/m; Mellapak 250Y 66, Perry 9th Table 14-14) in the `packedAbsorber` packing block replaces only the pressure drop, flood fraction and flood refusal with the GPDC fit of Wang 2015 Eqs. 6-22..6-25 and the Kister-Gill flood drop 0.12 F_P^0.7 H2O/ft (Perry Eq. 14-142); F_LV outside 0.005-5 is announced EXTRAPOLATED; the packed column segments and the total-reflux column refuse it.  Against Wang App. C (Mellapak 250Y): flood F_G AAD 6.3 % (5.3 % early at the Kister-Gill drop; Rocha-Bravo-Fair 61 %), irrigated dP AAD 63.6 % (+60 %): use GPDC for the flood check, the packing model for the drop.  Theory Guide: sec:packing-gpdc.

**The packing as a record** (`packing { record <name>; model ...; diameter; height;
[installed { <field> <v>; source "..."; }] [borrowed { <field> { from <record>;
reason "..."; } }] lightKey; ... }`, both `totalReflux` and `rateBased`): the geometry
comes from an asset record `kind packing;` (`data/standards/assets/` or the case's
`constant/assets/`) holding the NOMINAL values its source prints, and
`correlations { RochaBravoFair { surfaceEnhancement; } }` for F_SE of a sheet-metal
packing.  A value measured on this bed goes under `installed {}` (with its source) and
REPLACES the nominal one; another packing's value goes under `borrowed {}` (a stated
hypothesis).  `surface` is the record's alone (neither installed nor borrowed);
`surfaceEnhancement` may be borrowed, never installed.  The run prints every value as
nominal / installed / borrowed (with the lender's estimate mark, and a note when the
lender is a random packing) and publishes the resolved geometry as KPIs
`packing_specificArea_m2_m3`, `packing_voidFraction`, `packing_corrugationAngle_deg`.
REFUSED by name: an unknown `model` word (first); a key typed beside `record`; a field
the chosen correlation reads that nothing supplies (RochaBravoFair reads
`corrugationSide` and `surface`, plus `surfaceEnhancement` on `sheetMetal`; Delft reads
`corrugationBase`, `corrugationHeight`, `elementHeight`, `holeFraction`; BilletSchultes reads `specificArea`,
`voidFraction` and the six constants); `installed`
without `source`; `borrowed` without `reason`; RochaBravoFair or Delft on a record with `arrangement random;`
(select `model BilletSchultes;`); a record whose `name` is not its file name; a value out of
range in a record, `installed`, `borrowed` or an inline block (void fraction and hole
fraction below 1, angle between 0 and 90 deg).  Catalogue: `SulzerBX` (serves RochaBravoFair), `MontzB1-250` (serves
Delft).  Example: `packing05_schulz_record_0p10bar` (same numbers as packing01).
Theory Guide: "The packing as a record".

**Rate-based packed bed** (`model rateBased;`, the SAME `totalReflux {}` and
`packing {}` blocks, or a wired feed with two products, below): the bed as M non-equilibrium segments (`packing { segments
100; }`), each with bulk vapour and liquid, interface compositions, the two
fluxes and three temperatures; two films (the packing model's k_G, k_L, a_e),
interface equilibrium, and the interface energy balance that fixes the two
fluxes of a binary.  Needs the thermal conductivity of both phases in the package
(`transport { vapour { thermalConductivity {...} } liquid { thermalConductivity
{...} } }`).  Binary, packed; refused by name: a third component, trays, a non-ideal vapour, a reboiler composition
with a component at zero (both components must be present; the transfer-unit
`totalReflux` bed refuses it too), a non-positive height, diameter, pressure or
F-factor, and a non-integer `segments`.  A non-ideal liquid
RUNS with the thermodynamic factor taken as 1, announced with the liquid film's
share of the resistance.  `limit transferUnits;` is a check mode that reduces it to
the transfer-unit bed.  Publishes the interface temperatures, the flux ratio and
the liquid film's share along the bed.  Examples:
`ratebased01_schulz_0p10bar` .. `ratebased04_schulz_delft_0p02bar`.
Theory Guide: "The rate-based packed segment".

**The same bed with ONE FEED AND TWO PRODUCTS** (no `totalReflux {}`): wire the
feed (`in feed; outputs ( distillate bottoms );`) and write in `operation {}`
`condenser { type total; }`, `feeds ( { stream feed; height 2.5 m; } );` (the
height from the TOP of the packing, inside it), one specification at each end,
and `packing {}` with its own `height`.  Pairs accepted: (`refluxRatio`,
`distillateRate`) = bottoms by difference, (`refluxRatio`, `bottomsRate` or
`boilupRatio` or `fFactor`), (`distillateRate`, `boilupRatio` or `fFactor`).
`refluxTemperature` (K) subcools the reflux.  The bed HEIGHT is given and the
PURITIES are results: there is no `nStages`, `feedStage`, efficiency or HETP to
declare.  Put the feed stream at a pressure at least that of the bed at its
height (top `P` plus the drop; 1.05 bar for a 1 atm column), or the run refuses it.
Published per section (`_rectifying`, `_stripping`): `N_OG`, `H_OG`, `lambda`,
`theoreticalStages`, `HETP`, `height`; and `x_D_LK`, `x_B_HK`, `boilupRatio`,
`Q_condenser_kW`, `Q_reboiler_kW`.  Refused by name: a second feed (mix
upstream), a partial condenser, `sideDraws`, `distillateRecovery`, a wired feed
beside `totalReflux {}`.  With `limit transferUnits;` the feed must be saturated.
Example: `ratebased07_feed_products_benzene_toluene`.
Theory Guide: "A rate-based column with a feed and two products".
```
{ name column; type distillationColumn; model totalReflux;
  operation {
    P 0.10 bar;  condenser { type total; }          // TOP pressure; no nStages
    totalReflux { fFactor 1.5; specifiedAt reboiler; composition { pXylene 0.2; oXylene 0.8; } }
    packing { model RochaBravoFair; diameter 1.22 m; height 2.2 m;
              specificArea 478; voidFraction 0.92; corrugationAngle 60;
              corrugationSide 0.009 m; surface gauze;  // Delft: corrugationBase, corrugationHeight, elementHeight, holeFraction
              lightKey pXylene; }
  } }
```

**Liquid properties of a column (C398 slice (d), A4).**  The packed bed, the
rate-based segment and the computed tray efficiency take the liquid's density,
viscosity, thermal conductivity and diffusivity from the PACKAGE, never from a
column block: a property word typed in `operation` or any block of it
(`liquidViscosity`, `liquidDiffusivity`, `liquidDensity`, `surfaceTension`, ...)
is REFUSED with the line to write, at any depth of the column's `operation` tree
and under every spelling (`sigma`, `rhoL`, `muL`, `DL`, ...).  The column needs the
EFFECTIVE liquid diffusivity, declared in `constant/thermoPhysPropDict` (Theory
Guide "The liquid diffusivity a package returns"); a paper's one liquid viscosity
for the run is a stated mixture value (Theory Guide "A stated liquid viscosity of
a constituent set"), named by its file's `basis`:
```
transport { liquid {
    viscosity { measured { schulz2018_0p10bar_liquidViscosity
                           { use method; reason "one value for the run, stood over the bed"; } } }
    diffusivity { returns effective; composition { rule AndersonBabb; }
                  infiniteDilution { default { model WilkeChang; } }
                  thermodynamicFactor { take 1; } }
} }
// constant/experiments/schulz2018_0p10bar_liquidViscosity.dat:
//   property liquidViscosity; system ( pXylene oXylene ); solvent oXylene;
//   columns ( { name T; unit K; } { name mu; unit Pa.s; } { name w[pXylene]; unit -; } );
//   data ( 347.15 3.91e-4 0.54 ); box { T ( 320 370 ); w[pXylene] ( 0 1 ); }
//   provenance { citation "..."; basis "representative values as employed by the authors"; }
```
`AndersonBabb` (D mu linear in x) on Wilke-Chang IS the infinite-dilution values
taken in the mixture's viscosity and combined linearly: the rule every shipped
column uses.  A ternary liquid is refused for `returns effective` under every rule
but `VignesKooijmanTaylor` (with `reduction Wilke`: one effective diffusivity per
component, props keys `D_L_effective_<component>`; the column does not read it yet,
the three-component rate-based segment is slice B2b of C329).
Wilke-Chang's solute volume V_A is the pure liquid's molar volume AT ITS NORMAL BOILING
POINT (Poling 5th ed. Eq. 11-9.1), M / rho(Tb) from the package's liquid density, once per
component, printed in the resolved view (C398 slice d2).  A solute with no `Tb` in its record
or no liquid density there is refused by name; the remedy is an `entries` row for the pair
with a value and its source -- the 25 C `Vliq` is never substituted.

**Sieve-tray hydraulics** (optional `operation { hydraulics { ... } }`, works with BOTH
methods).  The MESH equations contain no diameter — a column of any width converges to
the same distillate, and a flooded one converges just as prettily.  This is a **rating
pass on the converged profile**, never a coupled unknown (the reported ΔP is NOT fed back
into the stage temperatures).  A stage with no vapour traffic identifies itself as
not-a-tray, so a partial condenser and the reboiler drop out on their own
(under a total condenser stage 1 is the top tray and is rated).

```
hydraulics
{
    trayType               sieve;    // only sieve
    diameter               1.10;     // m -- GIVE it => RATING;  OMIT it => DESIGN
    traySpacing            0.50;     // m
    weirHeight             0.050;    // m
    holeDiameter           5.0e-3;   // m
    holeAreaFraction       0.10;     // A_holes / A_active
    downcomerAreaFraction  0.12;     // A_downcomer / A_tower
    weirLengthFraction     0.77;     // l_weir / D
    orificeCoefficient     0.84;     // C_o -- a CHART (Liebson 1957); declared, printed back
    floodFraction          0.80;     // design target
    K2                     30.7;     // optional CHART constant (Eduljee 1959 weep chart); absent => weep check skipped, announced
    roundTo                0.15;     // optional (DESIGN only): round D UP to this step, rate the trays at the rounded D
    // no property here: the surface tension is the package's (C398 A4; a typed `sigma` is refused)
}
```
Flooding: Souders-Brown `u_flood = C_SB (σ/20)^0.2 √((ρL−ρV)/ρV)` on the net area, with
Fair's (1961) capacity parameter in the algebraic form of Lygeros & Magoulas (1986).
That fit misbehaves for `F_LV < 0.03` and the pass **says so** rather than reporting a
number it does not believe.  Pressure drop / weir crest / residual head / downcomer
backup / weep point follow Sinnott (mm of clear liquid).  Kister & Haas (1990) is
deliberately NOT implemented — two of its constants are unverified against a primary
source.  **σ is required, from the package**: add `transport { interface { surfaceTension {
model StoredCorrelation; } } }` (or `tauPower`; the record's own fit) for water and alcohols --
`BrockBird` is a corresponding-states estimate that does not suit associating liquids
(Poling 12.8).  The surface-tension models are `tauPower`, `StoredCorrelation` (record law, else
Brock-Bird announced) and `BrockBird`.  Geometry keys the case does not write print as `assumed
(default)`; entrainment is NOT checked and the run says so.  With `roundTo` the report prints the
computed, the rounded and the RATED diameter.  A `sigma` typed in `hydraulics {}` is
REFUSED (C398 A4): the hydraulics and the computed efficiency take ONE surface tension per
tray.  KPIs: `diameter`, `floodApproach_max`, `floodStage`,
`dP_column_kPa`, `downcomerBackup_max_mm`, `downcomerFloodStages`, `weepingStages`;
profile gains `floodApproach`, `dP_Pa`, `h_backup_mm`.
Examples: `column09_tray_hydraulics` (design → D = 1.222 m) · `column10_flooding`
(same column at 1.03 m: identical stream table, stage 7 at 112.6 % of flood).

**Reactive distillation.**  An equilibrium reaction on named catalytic stages.
Under `model simultaneous;` it is restricted to **mole-conserving (Σν = 0)**
reactions (esterification, transesterification, metathesis) so the CMO flow
profile is untouched; a Σν ≠ 0 reaction there REFUSES by name and points to
`model fullMESH;` (below).  Each reactive stage gains a molar extent ξ_j closed
by the activity-based equilibrium `Σ_i ν_i ln(γ_i x_i) = ln K_a`.  Converged by homotopy
(solve non-reactive, then switch the reaction on): every species in the quotient is
seeded to at least 1e-4 on the reactive stages, and K_a is reached from the seed's
own quotient in continuation steps (the full step first, halved on failure) —
announced with the steps it took.  Under `simultaneous` the reaction heat is not
fed back into the flows — an honest bubble-point screening model.

**Reactive full MESH (`model fullMESH;`, C231) — a reaction that changes the
number of moles.**  The extents are unknowns of the rigorous column: component
rows carry `-ν_i ξ_j`, the stage TOTAL rows carry `-Σν ξ_j`, and the stage energy
rows carry NO reaction-heat term because they price on the elements (formation)
datum, which already holds the heat of reaction — every reacting species needs
`standardThermochemistry`, else the column REFUSES by name.  The seed is the
NON-reactive constant-molal-overflow column, then the non-reactive full MESH, and
the reaction enters by the same K_a homotopy (announced, with its steps).
`equilibrium {}` takes exactly ONE of: `Ka298` (+ `dHrxn`), `Ka`, `fromRecords
true;` (ln K_a(T) = −Σν_i [g_ig,i(T)/RT + ln(Psat_i(T)/P0)] from the SAME records
that price the energy rows; an ESTIMATED formation datum is announced) or
`lnKa "<formula>"; parameters { ... }` (the law written in the case, dimension
checked, `T` the only state symbol, optional `validity { Tmin; Tmax; }`
announcing extrapolation).  Specification: `bottomsRate` + `boilupRatio` (partial
condenser; D unknown, B + D = F + Σν Σξ) or `refluxRatio` + `distillateRate`
(then B = F + Σν Σξ − D − draws).  Witness `column19_mtbe_reactive_mesh`
(methanol + isobutene ⇌ MTBE, Σν = −1; nothing validated against a measurement);
gate `check_reactive_mesh`.

**A RATE-LIMITED reaction in the full MESH (C233).**  `reaction { kinetics {
model expression; catalystMass <kg>; <the law's own keys> } }` under `model
fullMESH;` computes the extent of each reactive stage, xi_j = r(T_j, x_j,
gamma_j) x m_cat,j (catalyst spread equally over `reactiveStages`), with no
extent unknown and NO heat-of-reaction term (as for the equilibrium form).  The
law is the `type expression` law of the reactors (formula over declared
parameters with units, `basis catalystMass;`, `rateOf extent;`, `source`) plus
the symbol `a[<component>]` = gamma_i x_i, the PACKAGE's activity at the stage;
ONLY the column offers `a[i]` -- a cstr/pfr/batch law that reads it refuses by
name.  The catalyst mass enters by an announced continuation (s = 0.01, 0.03,
..., 1); a trial where the law has no value (a_MeOH -> 0 in a 1/a_MeOH law) is an
ANNOUNCED infeasible trial, never a floor: a floor, if wanted, is written in the
law with `max(...)`.  `pseudoHomogeneous` and `adsorption` (native words) are no longer
refused under `fullMESH` (no case exercises them there); `model simultaneous` still refuses Sum nu != 0.  The
profile publishes `gamma_`, `a_`, `r_mol_gcat_s` (mol per g catalyst per s) and
`extent_kmol_h` per stage.  Witness `column20_mtbe_kinetic_mesh` (Rehfinger &
Hoffmann 1990, activities UNIQUAC in the paper, UNIFAC here, catalyst mass
illustrative, no effectiveness factor); gate `check_kinetic_mesh`.
```
operation { nStages 15; bottomsRate 240 kmol/h; boilupRatio 5; P 7 bar;
            condenser { type partial; } feeds ( ... ); }
reaction  { stoichiometry ( ... ); reactiveStages ( 6 7 8 9 10 );
            equilibrium { lnKa "dSK / RK - dH / (RK * (T / Kelvin))";
                          parameters { dH -39100 J/mol; dSK -85.3 J/mol; RK 8.314462 J/mol; Kelvin 1 K; } } }
```

A design curve by `designSpec` (no new unit): `column21_design_curve_ethanol_water` declares `variables { R; D; }`, writes `refluxRatio $R;` and `distillateRate $D;` on a `model simultaneous` column and gives `system/outerDict` `type designSpec;` with the targets `column.x_D_LK` and `column.x_B_HK`; it returns the reflux that meets both purities at the written `nStages`, so a sweep over `nStages` is the curve R(N).  The `hydraulics {}` block (diameter designed) and the postDict `sizing`/`costing` give the engine's own tower diameter and Turton cost at each point; the EduTool `column-design` reads the recorded sweep (`bin/curate/c501_column_design_table.py`).

**Every MESH row is dimensionless.**  Each component balance is divided by the
column's total feed (and, under `fullMESH`, each energy row by the feed times the
stage liquids' mean latent heat), so the 1e-9 tolerance is a fraction of what the
column balances — the same on a 1e-5 kmol/s laboratory column as on a plant one.
Announced at verbosity ≥ 2.  The Wang–Henke path is not a Newton, and stops on
the same 1e-9 fraction of the feed, measured on the balances of the state it
publishes (its `compositionTol` on the step is kept as an additional
condition).
```
reaction
{
    stoichiometry ( { component methanol; nu -1; } { component aceticAcid; nu -1; }
                    { component methylAcetate; nu 1; } { component water; nu 1; } );
    reactiveStages ( 11 12 13 14 15 16 17 18 19 );
    equilibrium { Ka 5.2; }       // activity-based equilibrium constant
}
```
Compared against Pöpken, Steinigeweg & Gmehling, *Ind. Eng. Chem. Res.* 40
(2001) 1566 (methyl acetate, run S-1): with the correct equilibrium K_a the model
gives 96 % conversion — the equilibrium ceiling — vs 87.6 % measured; the gap is
thermodynamic (predictive UNIFAC vs the paper's fitted UNIQUAC, whose reactive
MESH does not yet converge here).  KPIs: `conversion`, `reactionExtent`.

A **kinetic (rate-limited)** alternative replaces `equilibrium {}` with a
`kinetics {}` block (pseudo-homogeneous or adsorption LHHW); the per-stage extent
becomes `rate × catalyst mass` (no extent unknown):
```
stoichiometry ( { component methanol;   nu -1; order 1; }   // forward order: REQUIRED
                { component aceticAcid; nu -1; order 1; }   //   on every reactant
                { component methylAcetate; nu 1; } { component water; nu 1; } );
kinetics
{
    model adsorption;                       // or pseudoHomogeneous (any other word refuses)
    forward { A 8.497e6; Ea 60470; }        // mol/(g_cat·s), J/mol
    reverse { A 6.127e5; Ea 63730; }
    adsorption ( { component aceticAcid; K 3.15; } ... );   // K_i for a'_i = K_i a_i / M_i
    catalystMass 0.45 kg;                   // total over the reactive stages
}
```
The forward order is a fact about the mechanism, read through the same rule as
every reactor (`Reaction::forwardOrder`): a reactant with no `order` refuses.
The reverse leg is mass action on the products at their stoichiometry.  Under
`model adsorption` every species with `nu ≠ 0` must declare its `K` (an explicit
`K 0;` is honoured); a missing one refuses rather than switching a rate leg off.
A species whose activity is zero contributes zero to its leg — forward AND
reverse (fixed 2026-09-27; the reverse leg used to price an absent product at
unit activity).
Caveat: for a **fast** rate (catalyst-rich, near-equilibrium) the explicit rate is
stiff and the FD-Jacobian Newton is slow / may not converge — use `equilibrium {}`
there; the kinetic mode is for genuinely rate-limited columns.  A Σν ≠ 0 reaction
needs `model fullMESH;` (`equilibrium {}`, or `kinetics { model expression; }`
-- C233, below; the native words are no longer refused there but no case exercises them); VLLE on a tray is not carried.

**Heat ports.**  A column carries two intrinsic duties: a **reboiler**
(heating, at the bottoms T) and a **condenser** (cooling, at the top T),
reported as `Q_reboiler_kW` / `Q_condenser_kW` KPIs.  By default each is
sized to a plant utility by temperature level (the `utilityAllocation`
report — steam grade for the reboiler, cooling water for the condenser).
Name one explicitly, or reuse the heat by a forward heat-link:
```
operation { ...  condenser { utility coolingWater; } }   // name the utility
// or, reuse the condenser heat downstream (heat integration) — wire it on
// the CONSUMER, like any energy link:
//   energyInputs ( { from column01.condenser; kind heat; target Q; } )
```
See [`energy.md`](energy.md) for the heat-port / heat-link / utility model.

<!-- BEGIN GENERATED unit-acceptance distillationColumn,column -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `distillationColumn` (alias `column`) accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of every feed, equilibrated stage by stage on the package's K-values under constant molar overflow (a nonvolatile, K = 0, goes to the bottoms); the stage energy balance is NOT solved by the CMO method (the full MESH route solves it), and a Murphree efficiency only where declared (`model rateBased;`: a binary packed bed, at total reflux or with one feed and two products, as non-equilibrium segments).
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance distillationColumn,column -->

### `shortcutColumn`  (alias `FUG`)
Fenske-Underwood-Gilliland **design** method (constant α, no azeotropes):
Fenske gives `N_min` at total reflux, Underwood gives `R_min` (the θ root),
Gilliland correlates the actual N to R.  Use it to **size first** (a quick
N, R, feed-stage estimate), then hand those to `distillationColumn` for a
rigorous rating.  For azeotropic systems skip FUG and go straight to the
`simultaneous` MESH column.  References: Fenske, *Ind. Eng. Chem.* 24 (1932)
482; Underwood, *Chem. Eng. Prog.* 44 (1948) 603; Gilliland, *Ind. Eng.
Chem.* 32 (1940) 1220.

```
operation
{
    lightKey       benzene;
    heavyKey       toluene;
    recoveryLK     0.99;           // fraction of feed LK to the distillate
    recoveryHK     0.01;           // fraction of feed HK to the distillate
    refluxFactor   1.3;            // = R / R_min -- MANDATORY (this or
                                   //   refluxRatio); there is no default
}
// P is NOT an operation key: the column runs at the FEED stream's declared
// pressure.  (This example once said `LK_component / recovery_LK / P ...` --
// keys the engine never read.  Nothing checked a doc example against the
// engine, and an LLM following this file authored a case that refused.)
```
N_min, R_min, N, feed_stage are RESULTS.

<!-- BEGIN GENERATED unit-acceptance shortcutColumn,FUG -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `shortcutColumn` (alias `FUG`) accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the feed, at the constant relative volatilities of the feed bubble point (Fenske-Underwood-Gilliland); no azeotrope is representable, and the model is a declared approximation, recorded on every run.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance shortcutColumn,FUG -->

### `absorber`
Counter-current multistage gas absorber.  Coupled mass + energy by
the Thomas tridiagonal.
```
inputs  (liquidIn  gasIn );
outputs (richLiquid  cleanGas );
operation { stages  6; }
```
Solute(s) must have a Henry pair (`role solute;` in their.dat).

<!-- BEGIN GENERATED unit-acceptance absorber -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `absorber` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * The declared solvent (held in the liquid, never evaporated), every `role solute` component that has a Henry pair against it (moved between the phases by the Kremser cascade), and every other gas component as an insoluble carrier that leaves in the gas.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * The gas feed inlet carrying something that is not a vapour -- The Kremser cascade carries the gas as a vapour and takes its flow and heat capacity as such; a liquid fed to this port would be counted as gas.
  * The liquid wash inlet carrying something that is not a liquid -- The Kremser cascade holds the solvent in the liquid (it never evaporates) and takes this stream's flow and heat capacity as a liquid's; a vapour fed to this port would be counted as liquid.
  * A feed failing `noSolvent` -- The Kremser method here reads HENRY'S LAW, not the activity model -- a `gammaPhi` package with UNIFAC or NRTL carries no answer it can use -- and it needs a package that names a SOLVENT to tell which component washes and which is washed out.  With no solvent every component is inert, so the gas would leave unchanged and the liquid stream would vanish.
  * A feed failing `noSolute` -- A component transfers only when its record declares `role solute;` AND a Henry pair <component>-<solvent> exists.  With no such component there is nothing to transfer: the gas would leave unchanged and the liquid stream would vanish, which is an answer only in the sense that it is a number.
  * A feed failing `soluteWithoutHenryPair` -- A component is transferred only when its record declares `role solute;` AND a Henry pair against the solvent exists.  A solute with no pair is not transferred -- the cascade would carry it through as an inert, in silence, and report a gas it never washed (or a liquid it never stripped) at exit 0.
  * A feed failing `nonSoluteInTheLiquid` -- The cascade moves SOLUTES (`role solute;` with a Henry pair against the solvent) between the phases, holds the solvent in the liquid and every other component in the gas.  It has no rule for a non-solute that arrives in the LIQUID (absorbed, stripped or carried through are three different answers, and Kremser makes none of them), so that component would leave in neither outlet.  A TRACE (below 1e-12 of the stream) is carried through.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance absorber -->

### `packedAbsorber`
Packed gas absorber solved in SPACE (two films, box scheme), not by stages;
Billet-Schultes or Onda packing record.  Isothermal, dilute, no reaction; the
liquid's properties are the solvent's.  A bed that floods or a liquid beyond
the dilute bound is refused by name.  `energy adiabatic;` (default `isothermal`)
solves the bed's energy in space: gas, liquid and interface temperature per cell,
the solvent crossing the gas film, heat of absorption emerging from the interface
enthalpies (never added); needs a carrier gas, an ideal activity model, `transport
{ vapour { thermalConductivity } liquid { thermalConductivity } }`; refused with
`limit dilute;`.  A Henry solute's liquid diffusivity must be a declared datum
(Wilke-Chang needs a pure-liquid volume at Tb).
```
inputs  (gasIn  liquidIn );
outputs (gasOut  liquidOut );
operation { packing { record PallRing-metal-50; model BilletSchultes; diameter 0.6 m; height 8 m; segments 40; } }
```
Structured packing: `model RochaBravoFair;` (record `Mellapak-250Y`) accepts `effectiveArea Tsai;` and `filmCoefficients Wang;` (aqueous laws; Theory Guide sec:packing-tsai, sec:packing-wang-films); `filmCoefficients Wang;` also under `model BilletSchultes;` on a random record with `correlations { Wang { MkL; MkG; } }` (Raschig Super-Ring #0.3, #0.5; Wang 2015 Table 5.3).  Refused by name: Tsai with any other model, Wang with Onda or Delft, Wang on a random record without the densities.  Measured on water: Tsai area within 6-7 %, Wang films 2-19 % in-sample, Valenz 2011 k_L a AAD 25 %; Rocha-Bravo-Fair's k_L ~2.6x measured.  Case `tutorials/steady/absorption/packedAbsorber03_CO2_water_mellapak250Y`.
Speciated bulk (C715 E0b-1): `interface speciatedBulk; solutes ( NH3 );` on a reactive package speciates each cell's liquid (Davies, pH solved) and the physical film carries the FREE species, p* = 101325 a/K, E = 1 (a lower bound); isothermal only; default `interface molecularHenry;`.  Refused: I >= 0.5 mol/kg (use `ionic pitzerHMW`), non-reactive package, non-volatile solute.  Cases `packedAbsorber04_NH3_water_speciated` (recovery 99.9882 % vs 99.9808 % molecular), `packedAbsorber94_refusal_davies_ionic_strength`; Theory Guide sec:speciatedFilm.
Reactive film (C715 E1b): `interface reactiveFilm; solutes ( CO2 ); kinetics { model PohoreckiMoniuk1988; A 11.916; B 2382; b { Na 0.12; OH 0.22; CO3 0.085; HCO3 0.0; } }` (optional `filmCells` 40, `filmGrading` 4) on a Pitzer reactive package: per cell the bulk is speciated at equilibrium and the electrolyte film (CO2aq + OH- -> HCO3- kinetic) is solved; W = -A J0 on both phases through a per-pass secant; isothermal.  Ha and Da_b printed per cell; Ha < 3 AND Da_b < 10 refused; element closures gated (1e-8 speciation, 1e-12 apparent), W + A J0 consistency 1e-6.  The report `profiles {}` also writes `filmProfile.csv` (no key): the film nodes of the top, middle and bottom cell (`z_m`), columns `s_over_delta`, `s_m`, `c_<species>_mol_m3`, `rate_CO2aq_mol_m3_s`, `pH`, `I_mol_kg`, `potential_F_RT`, `pStar_CO2_Pa`; s = 0 is the interface (p* = yI P), s = delta the bulk; KPIs `filmReactedShare_min`, `filmProfile_fluxGap_max`; Theory Guide sec:reactiveFilmProfile.  Cases `packedAbsorber05_CO2_NaOH_reactive` (recovery 44.80 % against 5.18 % at E = 1, E 11.5-12.2), `packedAbsorber95_refusal_reactive_film_slow_regime`; Theory Guide sec:reactiveFilmColumn.
High-flux gas film (C715 E4b): `gasFilm highFlux;` (default `drift`, unchanged) replaces the linearised drift 1/(1-ytilde) and its 0.5 cap with the film at a finite total flux, N_i = y_I N_t + ky Xi(N_t/ky)(y_I - y), Xi = Phi/(e^Phi - 1), carrier stagnant (Taylor & Kooijman 2014 eqs 3.78-3.82); under `energy adiabatic;` the solvent carries it too and h_G gets Ackermann's Xi(sum W Cp / Gam_V) (Treybal 1980 eq 3.70); isothermal it is a frozen factor (1/(1-y)_logmean for one solute).  Refused: with `limit dilute;`; an isothermal film with no carrier left.  Code `src/unitOperations/separation/packed/HighFluxFilm.H`; test `test/high_flux_film.cpp` (gate check_packed_section arm 9); Theory Guide sec:packedHighFluxFilm.  The reactive film with `energy adiabatic;` stays refused.
Reaction source (C715 R1b): `catalyst { mass 150 kg; }` and `reaction { locus liquid|bulk|catalyst; stoichiometry ( { component methanol; nu -1; } ... ); kinetics { model expression; ... } }` (or `equilibrium { Ka ...; }`, never both; ONE `locus`, a list is refused).  The source nu r (times m_cat dz/Z, locus catalyst) enters the liquid row of every cell: no extent unknown, no -dH_r r term (energy rows are on the elements datum), V_L,b = holdup less the film printed, film share printed, element closures gated; a species absent from both inlets is stepped to zero by a fraction-to-boundary rule.  A declared diffusivity absent from the catalogue is announced (Stokes-Einstein to T).  Cases `packedAbsorber07_catalytic` (methyl acetate hydrolysis on Amberlyst 15, extent -5.905e-6 kmol/s, 12.5 % of the absorbed ester), refusals `packedAbsorber96_refusal_two_loci`, `packedAbsorber97_refusal_ka_and_rate`; Theory Guide sec:packedAbsorberReaction.
Reaction in the liquid, film AND bulk (C677 S1): `reaction { locus liquid; ... kinetics { model expression; basis reactorVolume; rateOf extent; ... } }`, `energy adiabatic;`: one homogeneous law, the film in closed form per cell (a = Ha coth Ha, b = Ha/sinh Ha, Ha = sqrt(k' D)/k_L), the bulk = holdup less the reactant's film.  The law must be first order in ONE dissolved reactant (the solvent may react too) and independent of the products; refused by name otherwise, and with `gasFilm highFlux;`, `energy isothermal;`, `interface speciatedBulk|reactiveFilm;`, a `catalyst` block, or a liquid inlet whose reactant would be lost more than 1.8 times over in the first cell (the message gives the `segments`).  `locus bulk;` is the same liquid with an inert film: it prints Ha and announces when the film is not inert (Ha > 0.3).  KPIs `Ha_min`, `Ha_max`, `cells_Ha_below_0p3`, `cells_Ha_0p3_to_3`, `cells_Ha_above_3`, `filmConsumed_<s>_kmol_s`, `bulkConsumed_<s>_kmol_s`, `filmConsumedShare_<s>`, `reactantClosure_<s>`, `theta_max`; profile columns `Ha`, `N0_<s>_kmol_m2_s`, `Ndelta_<s>_kmol_m2_s`, `filmConsumed_<s>_kmol_s`, `bulkConsumed_<s>_kmol_s`, `filmEnhancement_<s>`, `theta`.  Case `packedAbsorber08_liquid_reaction` (illustrative constant: Ha 1, recovery 82.5 %, 36.9 % of the reaction in the film); Theory Guide sec:packedAbsorberLiquidReaction.
Case: `tutorials/steady/absorption/packedAbsorber01_CO2_N2_water_isothermal`; adiabatic: `tutorials/steady/absorption/packedAbsorber02_NH3_air_water_adiabatic` (Theory Guide sec:packedAbsorberEnergy).
KPIs per transferring solute `<s>`: `recovery_<s>`, `N_OG_<s>`, `H_OG_<s>_m`; `absorptionFactor_<s>` (A = L/(m G), a mean over the bed), `HETP_equivalent_<s>_m` (bed height over its theoretical stages, counted cell by cell) and `liquidResistanceShare_<s>` (0-1, the liquid film's part of the resistance to transfer; not the volume share `filmShare`).  A and HETP are absent, with the reason printed, on `interface speciatedBulk|reactiveFilm` and when the driving force changes sign; HETP also with a `reaction` in the bed.  Profile columns `lambda_<s>` (= m G/L), `liquidResistanceShare_<s>`.  `packedAbsorber01`: A 1.162, HETP 1.016 m, share 0.884; `02`: 3.755, 0.681 m, 0.175; `05`: share 0.953 only.  Theory Guide sec:packedAbsorberStages.
Theory Guide: sec:packedAbsorber (equations, validity, refusals, evidence: identities plus an in-sample correlation, no measured anchor yet).  Refusal cases `packedAbsorber90`-`93`.

<!-- BEGIN GENERATED unit-acceptance packedAbsorber -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `packedAbsorber` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * The declared solvent (held in the liquid, never evaporated), every `role solute` component that has a Henry pair against it (moved between the phases by the Kremser cascade), and every other gas component as an insoluble carrier that leaves in the gas.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * The gas feed inlet carrying something that is not a vapour -- The Kremser cascade carries the gas as a vapour and takes its flow and heat capacity as such; a liquid fed to this port would be counted as gas.
  * The liquid wash inlet carrying something that is not a liquid -- The Kremser cascade holds the solvent in the liquid (it never evaporates) and takes this stream's flow and heat capacity as a liquid's; a vapour fed to this port would be counted as liquid.
  * A feed failing `noSolvent` -- The Kremser method here reads HENRY'S LAW, not the activity model -- a `gammaPhi` package with UNIFAC or NRTL carries no answer it can use -- and it needs a package that names a SOLVENT to tell which component washes and which is washed out.  With no solvent every component is inert, so the gas would leave unchanged and the liquid stream would vanish.
  * A feed failing `noSolute` -- A component transfers only when its record declares `role solute;` AND a Henry pair <component>-<solvent> exists.  With no such component there is nothing to transfer: the gas would leave unchanged and the liquid stream would vanish, which is an answer only in the sense that it is a number.
  * A feed failing `soluteWithoutHenryPair` -- A component is transferred only when its record declares `role solute;` AND a Henry pair against the solvent exists.  A solute with no pair is not transferred -- the cascade would carry it through as an inert, in silence, and report a gas it never washed (or a liquid it never stripped) at exit 0.
  * A feed failing `nonSoluteInTheLiquid` -- The cascade moves SOLUTES (`role solute;` with a Henry pair against the solvent) between the phases, holds the solvent in the liquid and every other component in the gas.  It has no rule for a non-solute that arrives in the LIQUID (absorbed, stripped or carried through are three different answers, and Kremser makes none of them), so that component would leave in neither outlet.  A TRACE (below 1e-12 of the stream) is carried through.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance packedAbsorber -->

### `stripper`
Mirror of absorber.  The solvent does NOT evaporate: the run says so and prints
the mole fraction the leaving gas could hold and its share of the solvent fed
(9.7 % on `stripper01_NH3_water`).  KPIs `K_<c>` at the feed's temperature,
`K_top_<c>` and `K_bottom_<c>` at the two ends of the solved profile.
```
inputs  (liquidIn  strippingGas );
outputs (strippedLiquid  richGas );
operation { stages  6; }
```

<!-- BEGIN GENERATED unit-acceptance stripper -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `stripper` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * The declared solvent (held in the liquid, never evaporated), every `role solute` component that has a Henry pair against it (stripped out of the liquid by the Kremser cascade), and every other gas component as an inert carrier that leaves in the gas.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * The rich liquid inlet carrying something that is not a liquid -- The Kremser cascade holds the solvent in the liquid (it never evaporates) and takes this stream's flow and heat capacity as a liquid's; a vapour fed to this port would be counted as liquid.
  * The stripping gas inlet carrying something that is not a vapour -- The Kremser cascade carries the gas as a vapour and takes its flow and heat capacity as such; a liquid fed to this port would be counted as gas.
  * A feed failing `noSolvent` -- The Kremser method here reads HENRY'S LAW, not the activity model -- a `gammaPhi` package with UNIFAC or NRTL carries no answer it can use -- and it needs a package that names a SOLVENT to tell which component washes and which is washed out.  With no solvent every component is inert, so the gas would leave unchanged and the liquid stream would vanish.
  * A feed failing `noSolute` -- A component transfers only when its record declares `role solute;` AND a Henry pair <component>-<solvent> exists.  With no such component there is nothing to transfer: the gas would leave unchanged and the liquid stream would vanish, which is an answer only in the sense that it is a number.
  * A feed failing `soluteWithoutHenryPair` -- A component is transferred only when its record declares `role solute;` AND a Henry pair against the solvent exists.  A solute with no pair is not transferred -- the cascade would carry it through as an inert, in silence, and report a gas it never washed (or a liquid it never stripped) at exit 0.
  * A feed failing `nonSoluteInTheLiquid` -- The cascade moves SOLUTES (`role solute;` with a Henry pair against the solvent) between the phases, holds the solvent in the liquid and every other component in the gas.  It has no rule for a non-solute that arrives in the LIQUID (absorbed, stripped or carried through are three different answers, and Kremser makes none of them), so that component would leave in neither outlet.  A TRACE (below 1e-12 of the stream) is carried through.
  * A feed failing `solventInTheStrippingGas` -- The cascade holds the solvent in the liquid and has no rule for solvent that arrives as VAPOUR (steam stripping, if the solvent is water): whether it condenses and pays the stripping heat or passes overhead is the solvent's own vapour-liquid equilibrium, which a Kremser cascade on Henry's law does not solve, so that solvent would leave in neither outlet.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance stripper -->

## Membrane (NF/RO)  — `spiralWoundModule`  (alias `membraneSW`)

```
operation
{
    module           SW30HR-380;    // a RECORD of the hardware (assets/, kind membraneModule):
                                    // area, channel geometry, leaf length, the membrane it is
                                    // wound with, the manufacturer's limits -- OR type them:
    membrane         SW30HR;        // -> data/standards/assets/<name>.dat  (refused beside a
                                    //    spiral `module`; REQUIRED beside a flat-cell `module`)
    area             35 m2;          // per element      (refused beside `module`)
    length           1 m;            //                  (refused beside `module`)
    elements         1;              // in SERIES in each vessel (allowed beside a spiral
                                     //   `module`; a REAL count marches a short last element)
    vessels          1;              // identical vessels in PARALLEL: one unit = one STAGE
    interElementDP   0.5 bar;        // gap loss between elements
    P_permeate       1.01325 bar;
    dP_feed_total    2 bar;          // constant drop (used when no pressureDrop block)

    // Selectable sub-models (factory pattern):
    massTransfer
    {
        model         SchockMiquel;  // spacer channel (or `StirredCell`, below);
                                     // for a constant coefficient OMIT this block
                                     // and give `k_film`
        channelHeight 0.7 mm;        // (refused beside `module` -- the record's)
        spacerPorosity 0.9;          // (idem)
                                     // NO viscosity, diffusivity or rho here (REFUSED by
                                     // name): the feed's viscosity and density and each
                                     // lumped solute's D come from thermoPhysPropDict
                                     // (`transport { liquid { viscosity { measured {} }
                                     // diffusivity { returns infiniteDilution; ... } } }`,
                                     // `approximations { massWithoutVolume {} }`); an
                                     // ION's k is priced on its own species D0
    }
    pressureDrop  { model SchockMiquel; }   // in-block default SchockMiquel; omit the
                                            // block for the constant dP_feed_total
    osmotic       { model Pitzer; beta0 0.0765; beta1 0.2664; Cphi 0.00127; }  // the salt's coefficients are REQUIRED (these: NaCl, 25 C); or `vanHoff` (default)
    transport     solutionDiffusion;        // default | DSPM-DE | SDEM | gelPolarisation | constantRejection (below)

    // The FILM'S POLICY -- one block whichever way k arrives (a correlation
    // or a bare `k_film`); NOT inside massTransfer {} (refused there).
    polarisation
    {
        suctionCorrection  GeraldesAfonso2006;  // | filmTheory (default) | none
        ionCoupling        electroneutral;      // | none (default)
    }
}
```

**`module <name>;` — the hardware as a RECORD** (2026-09-15).  Three ship in
`data/standards/assets/` with `kind membraneModule;`: **`NF270-4040`** and
**`SW30HR-380`** (DuPont FilmTec spiral elements, `format spiralWound;`,
each wound with its membrane record — `NF270` / `SW30HR`) and **`SEPA_CF`**
(the Sterlitech laboratory flat-sheet crossflow cell, `format
flatSheetCell;`, which takes ANY coupon: declare `membrane <name>;` beside
it).  The record supplies `activeArea`, `channelHeight`, `spacerPorosity`,
`leafLength` (spiral) or `slotWidth`/`slotDepth` (cell — the channel length
is `activeArea/slotWidth`, derived, never stored), its `limits {}` (P_max,
T_max, dP_max per element, feedFlow_max, pH band — each checked against the
run and ANNOUNCED as `[limit]`, never refused: a student may exceed a rating
on purpose) and, for an element, the sheet's `ratedTest {}`.  **A flat cell
has ONE membrane face over its channel, so the channel width is A/L; a
spiral leaf has two, A/(2L)** — the `[spec]` line says which was used, and
the run publishes `u_crossflow_inlet` (the SEPA CF manual runs spacer
channels at 0.1–0.5 m/s).  **What the sheet does not state is an ESTIMATE,
announced:** every value the record marks `origin estimated; reviewStatus
unverified;` prints an `[estimate] module '...'` line with the record's own
note on how to verify it (NF270-4040: spacer 28 mil, porosity 0.90, leaf
0.95 m; SW30HR-380: porosity and leaf — its 28 mil spacer is a sheet fact;
SEPA_CF: the installed 31 mil spacer and porosity).  Copy a record to the
case's `constant/assets/` to set your own.  Declaring `area`, `length`,
`feedSpacer`, or `channelHeight`/`spacerPorosity` inside
`massTransfer`/`pressureDrop` beside `module` REFUSES by name (one home); an
unknown module name refuses with the registered list.  Witnesses:
`membrane15_module_nf270_4040`, `membrane16_module_sw30hr_8040`,
`membrane17_sepa_cf_flat_cell` (a laboratory cell in five lines).

**THE MODULE'S LIQUID PROPERTIES COME FROM THE PROPERTY DICTIONARY** (C402,
2026-11-15; Theory Guide, "Where a membrane unit's liquid properties come
from").  A density, a viscosity or a solute diffusivity typed in the unit's
block (`rho_feed`, `viscosity`, `diffusivity`, at any depth) is REFUSED BY NAME
with the line to write instead; the 1000 kg/m3, 1 mPa s and 1.6e-9 m2/s the
module used to keep when a case typed none are gone.  The case declares, in
`constant/thermoPhysPropDict`:

```
approximations { massWithoutVolume { components ( NaCl ); maxMassFraction 0.005; reason "..."; } }   // the feed density
transport { liquid {
    viscosity { measured { <name> { use method; reason "..."; } } }       // the feed's stated viscosity, constant/experiments/<name>.dat
    diffusivity { returns infiniteDilution; infiniteDilution { entries (   // ONE entry per lumped solute, a value with its source
        { solute NaCl; solvent water; kind infiniteDilution; value 1.611e-9 m2/s; T 298.15 K; box { T (297.65 298.65); }
          reason "..."; source "..."; } ); } }
} }
```
The viscosity is asked only under a `massTransfer` or `pressureDrop` model; the
module publishes the density and viscosity it used as the KPIs `rho_feed` and
`mu_feed`.  The batch diafilter asks for three densities, each at the
liquid's own composition: the retentate at every instant, the permeate, and
the make-up solvent.  An ion's film coefficient is priced on its species
record's D0, scaled to temperature by Stokes-Einstein when the case declares
a liquid viscosity.

**A STAGE, AN ARRAY, AND THE HARDWARE BY SIZE** (2026-10-24, C146).  One
`spiralWoundModule` is one STAGE: `vessels <n>;` identical pressure vessels in
parallel, each holding `elements <m>;` in series.  The vessels see the same
feed state, so the engine solves ONE on F/n and scales its retentate and
permeate by n (`[array]`, announced).  A multi-stage array is built in the
flowsheet, one unit per stage, the interstage booster a `pump` of its own
(a dissolved ion carries no Vliq: the pump reads the solvent's volume and
heat capacity, announced).  Per element the run publishes `J_w_avg_elemK`,
`dP_elemK`, `feedFlow_elemK`, `Re_in_elemK` and `Gamma_<solute>_elemK`;
the `dP_max` limit is checked per element, `feedFlow_max` per vessel.  The
standard sizes are RECORDS: **`Generic-2540` / `Generic-4040` /
`Generic-8040` / `Generic-16040`** (`kind membraneModule`, 2.6 / 7.9 / 37.2 /
148.6 m2, a leaf count and leaf length, every value an announced estimate,
NO membrane -- declare it beside `module`); the leaf WIDTH is derived,
A/(2 n L), and a record storing it refuses.  `moduleDiameter` + `nModules`
(the hand table they replace) REFUSE, naming them.

**HOW A PLANT OF STAGES IS LAID OUT** (2026-11-02, C199; full text with
sources and limits: User Guide, `spiralWoundModule`, "How an RO/NF plant is
laid out").  A big plant is N identical TRAINS (each: its HP pump, its
pressure-exchanger array, its vessel racks), or a pressure centre (few large
pumps, many racks on a header; not yet a tutorial); the trade is efficiency
against redundancy (author's judgement, no number read).  Machines have
maxima: Sulzer MSD-RO 1000-1600 m3/h, up to 90 bar, SWRO trains of
20 000-30 000 m3/d; Energy Recovery PX Q-series 4.5-147.6 m3/h per series,
up to 83 bar -- so a train gets `ceil(Q/Q_device)` devices and
`ceil(Q/Q_pump)` pumps.  A vessel holds 1-8 elements; ratings vary by
position (Carlsbad 1200/600/450 psi; its 2236 vessels hold 8 elements; the
28.4 ft vessel is Santa Barbara's); Torrevieja stands its second pass on both
sides of the first.  NO open source gave a loading clearance, rack pitch or
aisle; the usual practice (one vessel length free at a rack end) is stated
as the author's, and the case DECLARES every such number `origin assumed;`.
In `system/postDict`: `sizing { trains { count N; source; reason; } }` and
`perTrain yes;` on each replicated entry (pump `ratedMachine`
`kind volumeRate; rating { maxFlowPerUnit; pressureRating; origin; source;
reason; }`; `pressureExchanger` `ratedFlowPerUnit`/`minFlowPerUnit`/
`pressureRating`; `membraneBank` `vessel {}`/`rack {}`/`loadingClearance
{ vesselLengths }`); the engine publishes counts, per-pump and per-train
numbers and the bank envelope, and the racks stand in a `building {}` of
`layoutDict`.  Witness `swro01_campoDalias` (6 trains; 233+54+18 vessels of
7 elements per train; 5+2+1 racks; one 1530.8 kW HP pump and 6 PX devices per
train; loading clearance 7.642 m; numbers from the C199 phase A record).

**The feed spacer is a record** (`kind feedSpacer`): `thickness` (the
channel height), `porosity` XOR `filamentDiameter` + `meshLength` (Schock &
Miquel Eqs. 19-22), `filamentDiameter` XOR `hydraulicDiameter`; d_h is
DERIVED by Schock & Miquel's Eq. 17, `4 eps / (2/h + (1 - eps) 4/d_F)` --
the inline channel's `2 h eps` is not that diameter and is announced as such
wherever a correlation reads it.  The record carries its correlations as
data (`massTransfer { model SchockMiquel; a; b; c; validity { Re ( 100 1000
); } }`, the same for `pressureDrop`): the case NAMES the model in its own
block, the record supplies the coefficients (a case `a`/`b`/`c` beside it
refuses, so does a model it does not carry) and the window, outside which
`[window] ... EXTRAPOLATED` is announced and the run continues.  Shipped:
the five spacers of Schock & Miquel's Tab. 1 (`SchockMiquel-FilmTecFT30`,
`-TorayPEC1000`, `-Naltex1228`, `-DesalRO`, `-DesalUF`, primary-read) and
`Spacer-28mil` (SW30HR-380's, porosity and filament estimated).  An element
names one with `feedSpacer <name>;`; with the explicit `area` + `length`
form the CASE may.  No viscosity correction: the paper uses bulk properties.
Witness `membrane21_two_stage_nf_array`; gate `check_spiral_array`.

**A module in a feed-and-bleed loop** is the module plus a `mixer` and a
`splitter` and one declared tear (`tearStreams ( Recycle );` in
`system/solverDict`); witness `membrane18_nf_feed_and_bleed`.  The module works
on the MIXED loop concentration, not the feed's, and its `R_obs` is against
that, not against the fresh feed.  A loop needs the recirculation pressure
restored on every pass: the mixer takes the LOWEST inlet pressure.  Glucose
has `Vliq` and a `liquidHeatCapacity` since 2026-09-29, so the `pump` no longer
refuses it -- but the adiabatic mixer still prices glucose through the
ideal-gas route and refuses, and the isothermal one publishes no duty, so that
witness declares `dP_feed_total 0` and says so.  The same loop IN TIME is
`tutorials/unsteady/unsteady03_nf_feed_and_bleed_startup` (the module wrapped
as `quasiSteady`, see the dynamic units below).  A loop runs its whole
membrane near the bleed concentration, so it recovers less than one pass of the
same area -- physics, the price of feed-and-bleed; what it buys is cross-flow,
which a DECLARED `k_film` cannot show, so a single-pass comparator with a
declared `k_film` is flattered.  The case's header states both.

**Concentration polarisation** has ONE home for every transport law
(`massTransfer/Polarisation`): the wall concentration `c_m` per solute.
`suctionCorrection` picks the correction of the film coefficient for the
permeation — `GeraldesAfonso2006` (Ξ = φ + (1 + 0.26 φ^1.4)^−1.7, φ = J_v/k,
valid φ < 20, announced beyond), `filmTheory` (Ξ = φ + φ/(e^φ − 1), the
classical film model — the DEFAULT, so an undeclared case keeps its answer),
or `none` (Ξ = 1, the uncorrected impermeable-wall coefficient).
`ionCoupling electroneutral` applies the multi-ionic model of Geraldes &
Afonso, *J. Membr. Sci.* 300 (2007) 20: each ion's k priced on its OWN
diffusivity (the species record's `D0`, through the component's
`aqueousMapping`; an ion without one refuses by name), the ions coupled by
ONE interface potential gradient ξ fixed by electroneutrality at the wall —
no film thickness, no new parameter.  Needs ≥ 2 charged solutes.  The
default `none` polarises each ion alone and field-free, and on an
ion-declared feed the engine ANNOUNCES that default naming the remedy.
Published: `Gamma_<solute>_avg` (the polarisation index (c_m − c_b)/c_b,
channel average) and profile columns `Gamma_<solute>`; with a correlation
on an ion-declared feed `k_film_<solute>` per ion (else the single
`k_film`); when coupled `xi_V_per_m_avg` and the column `xi_V_per_m`.  A
wall concentration below the bulk is legitimate (a lightly rejected anion
pulled by the field); a negative one is refused, never clamped.
Witnesses: `membrane14_polarisation_multiionic` (module) and the props
bench `polarisation01_geraldes_afonso_table1` (below).
**D(T).**  The species `D0` is a 25 C value; every membrane reader of it
(this film's per-ion k, the DSPM-DE pore) corrects it to the unit's T by
Stokes-Einstein, `D(T) = D0 (T/298.15)(mu(298.15)/mu(T))`, on the
package's OWN liquid viscosity -- declare it in the case's
thermoPhysPropDict, `transport { liquid { viscosity { model Vogel; } } }`.
Undeclared, D0 is used as it is and the run ANNOUNCES it (`[D(T)]`, the
caveat block); at 298.15 K the factor is 1 exactly.  The massTransfer
`viscosity` key prices Re and Sc only, not D(T).

**`massTransfer` models:** `SchockMiquel` (spacer channel, Sh = a Re^b Sc^c
on the local crossflow, defaults 0.065/0.875/0.25) and `StirredCell`
(Sh = a (ω r²/ν)^b Sc^c, k = Sh D/r, for an Amicon-type stirred cell;
`omega` [rad/s] and `radius` are REQUIRED parameters of the block, defaults
a 0.23, b 0.567, c 0.33 — Bowen et al. 1997, as used by Geraldes & Afonso
2007).  Both are evaluated per solute on the solute's own D.

Inputs (`feed`), outputs (`retentate permeate`).  KPIs: `J_w_avg`,
`R_obs_<solute>`, `recovery_volume` (permeate volume over feed volume, both at the
feed's density; also published under its older name `water_recovery`),
`recovery_water` (water in the permeate over water in the feed), `dP_feed`, etc.

**Transport laws** (`transport <word>;`, the local J_w–c_m–c_p problem at
each channel node):

* `solutionDiffusion` (default) — per-solute `J_s = B_s (c_m − c_p)`, film
  polarisation, van't Hoff/Pitzer osmotic back-pressure.  On an
  **ion-declared feed** (Ca Mg Na K Cl SO4 HCO3 + water, each ion a
  component with an `aqueousMapping`) every ion gets its own `B_s` and
  NOTHING couples them, so the permeate carries a net charge; the engine
  announces it (`per-ion solution-diffusion without charge coupling`).
* `DSPM-DE` — the charged-pore Donnan-steric model with dielectric
  exclusion; needs a membrane record with a `poreModel {}` tier and SALT
  components carrying `electrolyte { cation; anion; }`.  The pore is
  SOLVED — the extended Nernst-Planck equations on 101 nodes across the
  pore, electroneutrality at every node, zero current — and, in the SAME
  Newton, the wall (the film's interface balance, closed with that pore's
  own permeate) and the water flux J_w = A_w (dP − dpi): one Newton per
  channel station on a block-tridiagonal structure with an analytic
  Jacobian.  With the hindrance pair below, each default is announced in the
  run.  Nothing need be declared; to make the choices visible, or to change
  them, declare in the unit's operation:

  ```
  transportParameters
  {
      poreSolver { method finiteDifference; nodes 101;   // the defaults
                   grid uniform;                        // default; or graded, adaptive
                   wallClosure porePermeate; }          // or solutionDiffusion
      hindrance  DechadilokDeen2006;             // the default, and the only word
      activity   bulkOverPoreDavies;             // default wallDavies; or ideal
      bulkDielectric 80;                         // default epsWater(T)
  }
  ```

  `nodes` counts grid points, faces included (default 101, announced; the
  corpus cases' grid error there is 1e-8..1e-7, but an interior
  ion-exchange front — a trace counter-ion handing over to a divalent one —
  needs some 400 nodes for 1e-4); `grid` is `uniform` (default), `graded`
  (with `grading` 0 < beta <= 6, the beta of a tanh map toward both faces,
  measured NOT to help on any case in the corpus) or `adaptive` (the nodes
  equidistribute the curvature of the solved potential, re-solved until no
  node moves by more than `gridTolerance` of its cell, default 0.1, in at
  most `gridPasses` re-solves per station, default 8; measured at 0.76x the
  uniform error on an interior front and the same error on the corpus
  cases, so it is an option, not the default; the run says how many
  re-solves it took and whether every station settled).  The run prints the node count, the first station's Newton
  iterations and residual, the structure and the analytic Jacobian audited
  against finite differences on an 11-node copy of that station, and a
  per-unit pore summary.  A station whose osmotic pressure at vanishing flux
  is not below dP has no water flux (J_w = 0, announced).  `method
  closedForm;` (the default until 2026-10-24) is RETIRED and refuses by
  name: it did not solve the pore, and with the corrected K_d its
  transmission tends to K_c > 1 at low Peclet number.

  `DechadilokDeen2006` is the cross-section-averaged pair (K_d = H/Phi) and
  the default since 2026-10-24; `hindrance legacy` — the old default, which
  took the Dechadilok-Deen polynomial H (= Phi K_d) itself as K_d and so
  counted the steric partition twice in diffusion — REFUSES by name.
  `wallClosure porePermeate` closes the wall with the solved pore's own
  permeate; `solutionDiffusion` closes it with the salts' B_s, a permeate
  the pore does not make (`membrane20_dspmde_pore_finite_difference` runs
  both: NaCl R_obs 49.7 % against 30.8 %, MgSO4 equal); `activity
  bulkOverPoreDavies` puts gamma_bulk/gamma_pore at both faces, the pore
  gammas at the pore's end nodes with A(eps_p).  Together they are
  NanoFiltran's model (Geraldes & Alves 2008), the reference the solver is
  compared with; the golden is the paper's one case
  `tutorials/props/membrane/nanofiltran_geraldesAlves2008`, which runs the
  law at IMPOSED J_v through the `poreTransport` props op.  Any other key or
  word refuses.  Cost (C142): a few hundred milliseconds per module (it was
  seconds before the station became one Newton with an analytic Jacobian).
  `polarisation { ionCoupling electroneutral; }` on a feed of SALTS is
  ACCEPTED under DSPM-DE (since C148): the law decomposes the salts and the
  film couples their ions -- under solutionDiffusion the same declaration
  still refuses.  In a MIXED salt feed the pore conserves charge, not salts,
  so a salt's two legs differ (an Mg2+ crossing with Cl-, its SO4 2- held
  back); the module's salt basis carries the CATION leg and the run
  ANNOUNCES each salt whose legs differ -- the permeate stream's anions are
  then not the pore's, and the ion-by-ion permeate is the props bench's.
  Witness on module hardware: `membrane22_two_stage_nf_array_dspmde`
  (membrane21's 4:2 array of Generic-8040 elements, NaCl + CaCl2 + MgSO4,
  D(T) declared; under a second).
  An ion as large as the pore (lambda >= 1, e.g. a dye whose Stokes radius
  equals the pore radius) is EXCLUDED, announced: it is not a pore unknown,
  its permeate is 0, and it stays in the film -- its wall concentration the
  interface balance at zero permeate, counted in the wall's
  electroneutrality and osmotic pressure.  The `poreTransport` op also takes
  `chargeDensity <mol/m3>;` (replaces the record's X_d for that op, for a
  charge FITTED as a function of the feed) and `profile <file>.csv;` (the
  solved c_i(x) and psi(x)), and publishes `dPsi_m_V_p<p>`, the potential
  difference across the membrane (permeate against the feed-side solution
  at the wall, both Donnan jumps included).  Because J_v is imposed the record's
  `A_w` is never used: the op publishes it as `inactiveProperties` (source
  `membrane <name>`, key, reason) in its `operationResults` entry, and the case
  tab dims that line in the record (a structured fact, not a log line).  It publishes two named TABLES
  a view draws (`points`: one row per J_v; `pore`: the solved profile), and
  its default views (rejection against J_v; the pore, where it writes one).  THE BENCH'S OTHER OPERATIONS DRAW THEMSELVES TOO (C480): `steamTables` (saturation and isobar tables; its diagnostics speak the release's table units), `psychrometricChart` (table `chart`: T_C, Y, `family`, `param`), `propertyScanBinary` (tables `gmix` and `binodal`: the LLE map with its common tangent; an optional `stability { feed { <comp> <z>; } }` block adds the tables `activity` (ln gamma and a_i along the grid), `binodalActivity` (a_i in the two liquids), `tpd` (tm(y) of the declared feed, `tm = sum y_i [ln a_i(y) - ln a_i(z)]`) and `stationary` (the verdict of the engine's own `michelsenTPD` on that feed), runs the flash at verbosity 3 so its Michelsen line is in the log, and is absent -> byte-identical output; case `props/scan/binary04_tangent_plane_water_nbutanol`, EduTool `how-many-phases`; Theory Guide `sec:tangent-plane`), `propertyScan1D` (a T-x-y diagram where the scan holds `T_bubble`, `y_eq_<c>` and `x_<c>`, else one figure per unit), `vaporPressureFit` (table `fitPoints`: data, fitted Antoine curve, parity, residuals, A, B, C), `phaseEnvelope`, `purePhaseDiagram`, `pitzerActivity`, `gibbsMap` (up to six pressures) and `scalingScan` each publish the rows of their CSV as a named table and write default views over it, so a case declares nothing and the Studies page still opens on a figure; a case adds its own `references`, `studies` and `views` beside them (steam01 sets the IAPWS verification tables beside Choupo's).  The NanoFiltran paper is ONE case,
  `nanofiltran_geraldesAlves2008`: part A code to code, part B Bowen &
  Mohammad's measured CA30 rejections (a comparison with EXPERIMENT, several
  inputs being fits to those data), part C its Table 2 (which carries
  NanoFiltran's ln-10 Davies defect, accounted for term by term) -- the
  paper's tables and figures generated by the `views` of its propsDict
  (dict-syntax.md, "Views").
* `SDEM` — **solution-diffusion-electromigration** (Yaroshchuk 2013): the
  SAME per-ion `B_s` as above, coupled by the electric field that zero
  current imposes — the permeate is electroneutral **by construction, with
  no new parameter**.  Needs an ion-declared feed (≥ 2 charged solutes, each
  with an aqueous bridge and a permeance in the record) and an
  electroneutral analysis (an unbalanced one is refused — reconcile it with
  `aqueousAnalysis {}` first).  Publishes the membrane potential
  (`membranePotential_mV_avg`, profile column `psi_mV`).  A single salt
  reduces exactly to `R = J_v/(J_v + P_s)` with the AMBIPOLAR
  `P_s = (z₊+|z₋|)P₊P₋/(z₊P₊+|z₋|P₋)`, which is how per-ion permeances are
  calibrated from single-salt tests.  Witnesses:
  `membrane12_sdem_nf270_nacl_traces`, `membrane13_sdem_nf270_mgso4_traces`
  (NF270 permeances from Fernández de Labastida & Yaroshchuk 2021, CC BY).
  The polarisation film is per ion and field-free by default (announced);
  `polarisation { ionCoupling electroneutral; }` couples it by the
  Geraldes & Afonso 2007 interface field (`membrane14_polarisation_multiionic`).
* `gelPolarisation` — **ultrafiltration by gel polarisation** (Michaels 1968;
  Blatt et al. 1970): the flux is pressure-controlled, `J = A_w dP`, until the
  gel-forming solute's wall concentration reaches its gel concentration
  `c_g`; from there the wall is pinned at `c_g` and
  `J = k ln(c_g (1 - S)/(c_b - S c_g))` -- independent of pressure (the
  plateau).  `S` is each solute's INTRINSIC sieving coefficient
  (`c_p = S c_m`), DECLARED -- there is no MWCO model -- and `source` must say
  where `c_g` and `S` come from.  The protein's osmotic pressure is neglected
  (the gel model's own assumption).  Needs a `kind UF` membrane record (its
  `A_w`) and:
  ```
  transport  gelPolarisation;
  transportParameters
  {
      gel { solute BSA; c_gel 250; sieving { BSA 0.01; } source "..."; }
  }                                   // c_gel in kg/m3
  ```
  `transportParameters {}` is the same block `batchDiafilter` hands its law.
  A FITTED membrane record may carry the gel and the film (`gel {}`, `film {}`,
  written by `fitParameters` with `model gelPolarisation`): then write neither
  `transportParameters {}` nor `k_film`.  Its film was measured on a bench, so a
  unit of another area or temperature must say `filmTransfer "why it holds";`
  (`docs/ai/membrane-research.md` section 6).
  Witness `membrane19_uf_gel_polarisation` (every UF number in it is a
  HYPOTHETICAL teaching value, said in its header).
* `constantRejection` — **a constant INTRINSIC rejection per solute**
  (Geraldes & Afonso, J. Membr. Sci. 300 (2007) 20, Eq. 1, R an input):
  `c_p,i = (1 - R_i) c_m,i` against the WALL, `N_i = J_v c_p,i`, the water
  flux `J_v = A_w (dP - dpi)` by the same Newton as `solutionDiffusion` and
  the wall from the same `polarisation {}` policy.  The membrane record
  gives `A_w` only (its `permeabilities {}` are not read).  R in [0, 1] for
  EVERY solute present, keyed by the component name:
  ```
  transport  constantRejection;
  transportParameters
  {
      rejection { NaCl 0.60;  MgSO4 0.98; }
      source    "...";            // where the R's come from -- required
  }
  ```
  A feed declared by SALTS is electroneutral by construction.  On a feed
  declared ION by ION a constant R per ion generally CHARGES the permeate
  (`sum z (1 - R) c_m` vanishes only for equal R's or a set tuned to one wall
  composition) and the law REFUSES it at the station where the relative
  charge exceeds 1e-6, naming the remedies (R per salt, or `transport
  SDEM;`).  Taken by the spiral module, the flat cell and `batchDiafilter`.
  Witness `membrane23_constant_rejection_nf8040`; gate
  `check_constant_rejection`.
  **A data sheet's rejection is OBSERVED, not intrinsic** (feed to permeate;
  the wall is richer than the feed).  Do not paste it as R.  On a
  `spiralWoundModule` whose `module <name>;` record carries a `ratedTest {}`,
  write `rejection { MgSO4 fromRatedTest; }` for the RATED solute: the engine
  runs that element at the sheet's test (its solute in water at
  `feedMassFraction`, its P and T, the case's `P_permeate`, one element, the
  feed `permeateFlow / recovery`) and finds by a bracketed solve the R_int
  whose predicted observed rejection is the sheet's -- announced
  (`[ratedTest]` on stdout and stderr, a provenance advisory) and published
  (`R_int_fromRatedTest_<s>`, `ratedTest_R_obs_<s>`,
  `ratedTest_cm_over_cb_<s>`, `ratedTest_recovery`,
  `ratedTest_permeateFlow`).  It REFUSES by name: no module record, a record
  with no `ratedTest`, a solute other than the rated one, a case declared ion
  by ion (a salt test says nothing about the ions' split), a rated rejection
  the film model cannot reach, and any unit with no module record (the batch
  diafilter).  Every other solute keeps its declared number.  Witness
  `membrane25_rated_test_inversion_nf270_4040`; gate
  `check_rejection_inversion`.
  **Several rated tests** (C189 slice 2): a record may carry `ratedTests (
  { ... } { ... } );` -- each test kept as the sheet states it, never
  averaged (`ratedTest {}` is a list of one; both on one record refuse).
  Besides the seven required numbers a test may state `id`,
  `rejectionValueType typical|minimum|maximum|approximate|range` (a range
  is `rejection ( lo hi );`), `pressureBasis feedAbsolute|feedGauge|netDriving`,
  `pH`, `permeateFlowBasis sameTest|separateTest`, `soluteBasis <formula>`
  and its own `source`; what it does not state stays ABSENT.
  `fromRatedTest` takes the one test of that solute; when two share it,
  name one: `rejection { MgSO4 ( fromRatedTest <id> ); }` (an unnamed
  request refuses listing the ids).  The inversion ANNOUNCES an undeclared
  value type, pressure meaning or permeate-flow basis with the reading it
  takes (absolute feed pressure; flow from the same test), makes a gauge
  pressure absolute with the standard atmosphere (announced), and REFUSES a
  range, a net driving pressure, a permeate flow from a separate test and a
  solute stated as another formula.  The run prints every test (`Rated
  test <id>:`).  Gate `check_rated_tests`.
  **A membrane chosen by WHAT IT DOES** (C189 slice 3): six functional
  CLASSES -- `NF_OPEN`, `NF_DIVALENT_SELECTIVE`, `NF_TIGHT`,
  `BWRO_HIGH_FLUX`, `BWRO_HIGH_REJECTION`, `SWRO` (`kind membraneClass`
  records in `data/standards/assets/`) -- are named where an element is:
  `module NF_DIVALENT_SELECTIVE;`, with `transport constantRejection;` and
  `rejection { NaCl fromRatedTest; MgSO4 fromRatedTest; }`.  A class is an
  ILLUSTRATIVE teaching profile, not a product (no manufacturer) and not a
  measurement (`reviewStatus illustrative;`, announced `[illustrative]` on
  every run): one OBSERVED rejection per salt at its own reference test (the
  middle of a stated screening window, kept in `bands {}`), a water
  permeance `A_w`, and its generic element by reference (`element
  Generic-4040;`, geometry and estimates adopted, never restated).  The
  INTRINSIC rejection of a rated salt is DERIVED (`fromRatedTest`); typing a
  number for it REFUSES (copy the class into `constant/assets/` to change
  it).  A salt the class does not rate takes a typed R with its source.
  Only `constantRejection` runs a class: `solutionDiffusion`, `SDEM` and
  `DSPM-DE` REFUSE by name (a class has no B_s, no per-ion permeance, no
  pore); so does a class named as a bare `membrane` beside another element.
  Witness `membrane26_class_sulphate_removal`; gate `check_membrane_classes`.

**Props bench `polarisationIndex`** (choupoProps) — the glass-box surface of
the multi-ionic polarisation model: given `massTransfer { model StirredCell;
omega; radius; viscosity; density; }`, a `polarisation {}` policy, `ions ( … )`
(components with an aqueous bridge; z and D from their species records), an
optional `closeBy <ion>;` (that ion's bulk AND permeate derived from
electroneutrality) and a `dataset "<path>"` in the experiments grammar
(columns `C_b_<ion>`, `C_p_<ion>` in mol/m3 and `J_v` in m/s), it prints per
row k_c,i, φ_i, Ξ_i, C_m,i, Γ_i, ξ and the wall-electroneutrality residual.
Diagnostics `Gamma_<ion>_r<n>`, `xi_r<n>`, `k_<ion>`, `Re`, `n_rows`,
`chargeResidual_max`.  Witness `polarisation01_geraldes_afonso_table1`
(the paper's Table 1, data of Bowen & Mohammad 1998).

**Props bench `compactionFit`** (choupoProps; DEV.md 4c C195) — the three
standard powder-compaction models of ONE material, each fitted by ordinary
least squares on its authors' straight line: **Heckel** `ln(1/(1-D)) = K P +
A`, `Py = 1/K` (block `heckel { Pmin 50 MPa; Pmax 200 MPa; reason "..."; }`
— the linear region is DECLARED, never chosen by the op); **Kawakita**
`P/C = P/a + 1/(a b)`, `C = (V0-V)/V0` (block `kawakita { Pmin; Pmax; }`, C
from a `C` column, from `V` [mL] with `initialVolume`, or from D with
`initialRelativeDensity` as `C = 1 - D0/D`); **Ryshkewitch-Duckworth**
`sigma_t = sigma_0 exp(-k_b eps)` fitted on `ln sigma_t` (block `ryshkewitch
{ }`, optional `porosityMin/Max`; sigma_t tabulated or `2F/(pi d t)`, Fell &
Newton, flat faces only).  Dataset in the experiments grammar: `P` [MPa];
exactly one of `D` [-], `porosity` [-] or `density` [g/cm3] (then the op's
`trueDensity`); optional `sigma_t` [MPa] or `F` [N] + `d` [mm] + `t` [mm];
optional `V` [mL] or `C` [-]; any block may name its own `dataset`.  A
window with no point, or fewer than 4, REFUSES by name.  `reported { Py 90
MPa; A; a; invb; sigma0; kb; source; }` prints the source's own values
beside the fitted ones (`paper_<key>`, `dev_<key>_pct`), never tuned.
Diagnostics `heckel_Py_MPa`, `heckel_A`, `heckel_DA`, `heckel_K_perMPa`,
95 % half-widths, `kawakita_a`, `kawakita_invb_MPa`, `ryshkewitch_sigma0_MPa`,
`ryshkewitch_kb`, each model's `_R2` and `n_<model>`; tables `heckel`,
`kawakita`, `ryshkewitch` with default views.  NO mixture rule: an excipient
stands in for the blend, and no curation verdict is claimed.  Witnesses
`tutorials/props/powder/compaction01_mcc` and `compaction02_dcpd_brittle`; gate
`check_compaction_bench`.



<!-- BEGIN GENERATED unit-acceptance spiralWoundModule,membraneSW -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `spiralWoundModule` (alias `membraneSW`) accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * The aqueous solvent (water unless the case declares another) and the solutes the case declares `role nonvolatile;`, each with its own permeance.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed carrying no aqueous solvent -- this module's transport and its outlet closure are written for an AQUEOUS feed -- the solvent permeates, the nonvolatile solutes are rejected.
  * A component outside what it models -- any other component would leave in NEITHER outlet, its mass re-counted as the solvent.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance spiralWoundModule,membraneSW -->

## Solids separators

### `cyclone`
PSD-aware centrifugal classifier.  Five selectable `model`s:
`Lapple` (default), `LeithLicht`, `IoziaLeith`, `Barth`,
`Muschelknautz` (the last adds the solids-loading effect).
Every solid of the feed MUST declare `solid { rho_p; }` (refused by name
otherwise); several solids give the volume-additive (harmonic) particle density,
announced.  Same rule in `pneumaticConveyor` and `sprayDryer` (one home,
`thermo/SolidMixture`).

```
operation
{
    bodyDiameter   0.5 m;
    numberOfTurns  5;
}
inputs (feed );  outputs (cleanGas  capturedSolids );
```

### `bagFilter`
Cake-dominated, near-total collection.  Headline KPI is `dP_filter`.
```
operation
{
    filterArea   30 m2;
    arealDustLoad 0.5;  // kg/m^2
    K1  1e9;  K2 1e10;  // Darcy resistances
    penetration0 0.02;  dCharacteristic 1e-6;  // m (no `um` unit; bare SI)
}
```

### `gasSolidSplitter`
Ideal spec'd split; PSD passes UNCHANGED into both outlets (does NOT
classify by size).
```
operation { solidsRecovery 0.9; gasCarryover 0.01; }
```

### `pneumaticConveyor`
Dilute-phase pneumatic conveying of solids in a gas (the conveying LINE).
Total pressure drop = sum of contributions (gas + solids acceleration,
gas + solids wall friction, gas + solids static head over the vertical
rise `dz`, plus one re-acceleration term per bend).  The particle velocity
comes from a FORCE BALANCE, not a fitted slip: in developed flow the gas drag
on a particle (Schiller–Naumann `C_D` at the slip Reynolds number, iterated)
balances its wall friction plus the gravity component along the pipe,
`slip² C_D = (4/3) d_p ρ_p g (sin θ + μ_w cos θ)/ρ_g` with `sin θ = dz/L` and
`u_p = u_g − slip` (≈ `u_t` vertical, ≈ `u_t √μ_w` horizontal).  `μ_w` is
`operation.particleWallFriction`; undeclared, the unit uses 0.4 and
ANNOUNCES it as an assumption (site line, end-of-run caveat block, result
JSON) — a declared value announces nothing.  It is published as a KPI and
printed in the verbosity ≥ 2 banner.  Gas friction Fanning (Blasius above
Re 2300, 16/Re below); solids friction Yang (1974), on the voidage
`1−ε = ρ*/ρ_p` and `u_t/u_p` — his vertical equation when `|dz/L| > 0.5`,
else the horizontal one, which adds the Froude number `u_g/√(gD)`; a voidage
outside the window the unit applies (0.994 ≤ ε ≤ 0.9995, printed with the
message) is announced as an extrapolation on the advisory log at every
verbosity.  REPORTS the Rizk
saltation velocity and **warns aloud if `u_g` falls below it** (settling /
blockage risk) — never a silent clip.  Hardware-only operation block;
every velocity, the suspended density and ΔP are results.  The particle size
is the Sauter mean of the inlet PSD.  Needs a gas viscosity,
`transport { vapour { viscosity { model Chung; } } }` in the
thermoPhysPropDict (absent, the run refuses naming that block), and the solid component's `solid { rho_p; }` (a missing
density refuses by name; several solids: volume-additive mean).
```
type      pneumaticConveyor;
operation { geometry { D 0.1 m;  L 8 m;  dz 2 m;          // diameter, length, rise
                       bends ( { type longRadius; } ) } }
// the feed stream (0/<stream>) carries the solids as a phase of its overall
// componentMolarFlows, plus a PSD:
//   phases { vapour { componentMolarFlows { N2 50 kmol/h; } }
//            solid  { componentMolarFlows { silica 46.6 kmol/h; } } }
//   particleSizeDistribution { diameter ( 0.0001 0.0002 0.0005 ); massFrac ( 0.3 0.5 0.2 ); }
```
Each `bends` entry takes a `type` — `longRadius` (**default**, exit ratio
0.75), `shortRadius` (0.50) or `blindTee` (0.25, the solids nearly stop: high
dP, near-zero erosion) — and, optionally, an `exitRatio` that overrides the
type's ratio.  An unrecognised `type` REFUSES, naming the three; the word is
checked even when `exitRatio` overrides the ratio, because the run PRINTS it
beside the bend's loss.  Any OTHER key in a bend entry (a radius `RoverD`, an
angle) REFUSES by name: no bend geometry enters the re-acceleration loss, so
such a key would do nothing.

KPIs: `deltaP` (+ the five-way breakdown), `u_gas`, `u_particle`,
`u_terminal`, `u_saltation`, `solidsLoading`, `suspensionDensity`.

The terminal velocity is found by substitution on the Schiller-Naumann drag
(stopping rule: relative change of a pass below 1e-6, at most 60 passes); a run
that does not meet it is ANNOUNCED on the advisory log with the last pass's
relative change.  The drag law has a STEP at Re = 1000: `24/Re (1 + 0.15
Re^0.687)` is 0.43829 there and the Newton branch is 0.44, a jump of 0.39 %
(measured).  A sweep across Re ~ 1000 can therefore show a small kink, and a
particle whose u_t sits there can make the substitution cycle between the two
branches (measured: sand in N2 at 3 bar, d_p near 1.056 mm -- the announcement
fires).

_(Solid–liquid separation lives in the `crystalliser`: declare two
outputs and it discharges a wet cake + the drained mother liquor —
see the Crystallisation section.)_

## Size distribution and size reduction

### `sizeGrid` (in `system/flowsheetDict`) — the case's ONE size axis
Declared once; every authored inlet with a `particleSizeDistribution` is put on
it before the first unit runs (a `RosinRammler`/`logNormal` law INTEGRATED over
the classes; a measured table RE-BINNED from its `edges`, uniform in ln x inside
each of its classes), mass exact, each mapping printed (`[psd-grid] ... sum in,
out`).  Class 0 is the pan `[0, x_1]`; the representative size of a cut is its
geometric mean.  The `mixer` blends gridded streams class by class; two
different grids are refused.  Every stream with a distribution publishes
`psd.moments` (`d10`, `d50`, `d80`, `d90`, Sauter `d32`, `Sv`); the mixer
publishes them as `psd_*` KPIs.  No `sizeGrid`: nothing of this runs.
```
sizeGrid { xMax 2.36 mm; ratio 1.41421356; nClasses 13; }   // pan included
// a measured sieve table on its own edges (0/<stream>, inside phases { solid { } }):
particleSizeDistribution { edges ( 0 45e-6 90e-6 ); diameter ( 31.8e-6 63.6e-6 ); massFrac ( 0.4 0.6 ); }
```
Theory: `sec:size-grid`.  Case: `tutorials/steady/solids/psd01_grid_and_moments`.

### `mill`
Size reduction as a breakage population balance on the case's `sizeGrid`
(Austin 1971): one pass with extents `kappa_i` from the SELECTION function (the
unit's `model` word) and fragments distributed by the BREAKAGE function;
`residence plugFlow` (p = exp(M) f, Austin eq. 49) or `perfectlyMixed` (eq. 44a).
Mass is conserved class by class by construction (`sizeMassClosure` ~1e-16);
the chemistry passes through.  Exactly ONE of `W_shaft` / `specificEnergy`;
adiabatic, T_out from H(out) = H(in) + W, published `W_shaft_kW` (and `W_shaft` in W, the item the utility report bills as grid electricity, C445).  Only
`herbstFuerstenau` lets the energy break particles; for the rate laws it is
priced as heat, and the run says so.  Bond's third theory is printed BESIDE it
(`bond { workIndex ...; }`), never instead.

Selection functions (`model`):
- `austin` — S = S1 (x/x1)^alpha / (1 + (x/mu)^Lambda); keys `S1` [1/time],
  `x1` (default 1 mm), `alpha`, optional `mu`, `Lambda`.  Needs `residenceTime`
  or `holdup`.
- `herbstFuerstenau` — energy-specific: kappa = S^E E, ln(S^E/S1E) =
  zeta1 ln(x/x1) + zeta2 ln^2(x/x1); keys `S1E` [t/kWh], `x1`, `zeta1`,
  `zeta2` (<= 0).  No residence time.
- `vogelPeukert` — S = f [1 - exp(-fMat x k (Wkin - xWmMin/x))], zero below the
  threshold size; keys `fMat` [kg/(J m)], `xWmMin` [J m/kg], `Wkin`,
  `stressFrequency`, `impacts`.  Needs `residenceTime` or `holdup`.

Breakage function: `breakage { model austin; phi; gamma; beta; }`,
B(u) = phi u^gamma + (1-phi) u^beta.
```
type      mill;
model     herbstFuerstenau;                 // the selection function
in        feed;   outputs ( product );
operation
{
    specificEnergy  1.82 kWh/t;             // or W_shaft (exactly one)
    residence       plugFlow;               // or perfectlyMixed
    selection { S1E 0.857143 t/kWh; x1 1.98451 mm; zeta1 0.75; zeta2 0; }
    breakage  { model austin; phi 0.456; gamma 0.75; beta 2.2; }
    bond      { workIndex 12.74 kWh/shortTon; }   // optional cross-check
}
```
Refused: a feed not on the grid, a rate law without (or with two) residence
times, an energy law with one, both or neither energy keys, no solids.
KPIs: `feed_*`/`product_*` `d10_um d50_um d80_um d90_um d32_um Sv_m2_m3`,
`reductionRatio80`, `topClassRemaining`, `sizeMassClosure`, `T_out`, `dT_K`,
`W_shaft_kW`, `specificEnergy_kWh_t`, `bond_specificEnergy_kWh_t`,
`bond_ratio`, `bond_operatingWorkIndex_kWh_t`, `anchor_*_dev`.  Profile:
feed and product per class (`x_um` = upper edge), the extents.
Theory: `sec:mill`.  Cases: `tutorials/steady/solids/mill01_limestone_herbstFuerstenau`,
`tutorials/steady/solids/mill02_bond_crosscheck`,
`tutorials/steady/solids/mill03_impact_vogelPeukert`.

### `classifier`
A size classifier defined by its PARTITION CURVE alone, on the case's `sizeGrid`
(King 2001 section 4.2, Herbst & Fuerstenau 1980 p. 18: their "classifier matrix
C"): the coarse product takes `a_k = R + (1 - R) c_k` of each class (`c_k` the
corrected curve, `R` the bypass), the fine product is the DIFFERENCE, so the
products close on the feed class by class (`sizeMassClosure` 0).  The liquid, if
any, splits by `fluidToCoarse`.  ONE solid population (every solid component
splits in the same proportion); no work, no heat, both products at the feed's T
and P.  Inputs `in`; outputs `( coarse fine )`.
```
type      classifier;
in        millDischarge;   outputs ( recycle product );
operation
{
    partition { model tabulated;     // whiten | rosinRammler | tabulated
                corrected ( 0 0 0 0 1 1 1 1 1 1 1 1 1 ); }   // pan first, one per class
    bypass 0.3;              // R: fraction of EVERY class to the coarse product
    // fluidToCoarse 0.5;    // only when the feed carries a liquid
}
```
Partition curves (`partition { model ...; }`, shared by the three classifiers):
- `whiten` — `c = 1 - (e^a - 1)/(e^(a d/d50c) + e^a - 2)`; keys `d50c`, `alpha`.
- `rosinRammler` — `c = 1 - exp(-0.693 (d/d50)^m)`; keys `d50`, `m`.
- `tabulated` — `c_k` class by class on the case's own grid (`corrected ( ... )`,
  exactly nClasses values, pan first, each in [0, 1]; never interpolated).

Refused: a feed off the grid, no solids, a vapour-bearing fluid, a bypass outside
[0, 1), a liquid with no `fluidToCoarse`.  KPIs: `solidsTo_coarse`, `fluidTo_coarse`,
`bypass`, `d50c_um d50_um imperfection` (not published when the bypass
leaves no d25), `feed_`/`coarse_`/`fine_` `d10_um .. d90_um d32_um Sv_m2_m3`,
`sizeMassClosure`, `fluidMassClosure`.  Profile: feed fractions, corrected and
actual partition, both products' fractions per class.
Theory: `sec:classifier` (the curves `sec:partition-curve`).  Case:
`tutorials/steady/solids/circuit01_herbstFuerstenau_closedCircuit` (the closed
grinding circuit; see `docs/ai/patterns.md`) and
`tutorials/steady/solids/classifier01_whiten_quartzSlurry` (the `whiten` curve on
a slurry with `fluidToCoarse`, held to an independent closed form).

### `screen`
A vibrating screen on the case's `sizeGrid`; the unit's `model` word selects how
the partition is obtained.  Outputs `( oversize undersize )`; one solid
population; no work, no heat; a liquid needs `fluidToOversize`.
- `karra` — King (2001) sections 4.2.1-4.2.2, eqs. 4.30-4.48 (Karra 1979), no
  fitted parameter: effective aperture `h_T = (h + d_w) cos(theta) - d_w`, basic
  capacity A times the oversize, half-size, deck, wet-screening, bulk-density
  and near-size factors B C D E F G_c, loading K, cut size `d50 = h_T G_c / K^0.148`,
  partition `rosinRammler` with m = 5.9.  Publishes the area utilisation factor
  (`areaUtilisationFactor`: above 1 the screen is overloaded, and the run
  ANNOUNCES it on the advisory log with the number), the theoretical
  and the transmitted undersize, the screening efficiency and every factor
  (`karra_A .. karra_Gc`, `karra_K`, `karra_d50_um`).  Keys `aperture`,
  `wireDiameter`, `inclination` (write `20 deg`), `area`, `deck` (1 = top),
  `wetScreening yes|no`, `bulkDensity`, optional `openArea`.  Window enforced by
  name: the aperture inside the grid, h_T > 0, A > 0 (h_T above about 0.6 mm).
- `declared` — the case's `partition { }` curve and `bypass` (fines misplaced to
  the oversize), optional `aperture` checked against the grid.
```
type      screen;
model     karra;
in        feed;   outputs ( oversize undersize );
operation
{
    aperture 1.25 in;  wireDiameter 0.5 in;  inclination 20 deg;
    area 1.308055 m2;  deck 1;  wetScreening no;  bulkDensity 1762.04 kg/m3;
}
```
Theory: `sec:screen` (`sec:screen-karra`, `sec:screen-declared`).  Case:
`tutorials/steady/solids/screen01_dolomite_karra` (King's Example 10.1, measured;
compared, NOT anchored: Karra states no accuracy; the area utilisation factor 1.08
against King's own 1.58 is unexplained) and
`tutorials/steady/solids/screen02_declared_rosinRammler` (`model declared` with a
case-declared Rosin-Rammler curve, illustrative, held to an independent closed
form).

### `hydrocyclone`
A hydrocyclone classifying a SLURRY on the case's `sizeGrid`.  Outputs
`( underflow overflow )`.  A dry feed is refused (a powder is a `screen`'s or a
`classifier`'s), as is a vapour-bearing fluid.  Model `declared` (the only one):
the case gives the corrected `partition { }` curve (with its cut size) and
`waterToUnderflow` R_f, the fraction of the feed water to the underflow, which is
ALSO the solids bypass (Kelsall; Wills & Napier-Munn 2006 eq. 9.15):
`a_k = R_f + (1 - R_f) c_k`.  The solid density is volume-additive from the
components' `rho_p`; the unit publishes the feed's solids by weight and volume,
the pulp density and the dilution (water/solids by mass) of the feed and both
products.  The empirical correlation of Nageswararao, Wiseman & Napier-Munn
(2004) is NOT built: the paper prints no values of its constants and no worked
example, and prints its water-split equation with opposite signs in eqs. 15 and
18 (Theory Guide, `sec:classification-deferred`).
```
type      hydrocyclone;
model     declared;
in        feed;   outputs ( underflow overflow );
operation
{
    waterToUnderflow 0.39;
    partition { model tabulated; corrected ( 0 0.0377 0.0885 0.1803 0.3574 0.7967 0.7967 1 1 1 1 ); }
}
```
KPIs: those of `classifier` (names `underflow_`/`overflow_`) plus
`feedSolids_wt_pct`, `feedSolids_vol_frac`, `rho_pulp`, `rho_solid`, `rho_liquid`,
`feed_dilution`, `underflow_dilution`, `overflow_dilution`.
Theory: `sec:hydrocyclone` (`sec:hydrocyclone-declared`).  Case:
`tutorials/steady/solids/hydrocyclone01_quartz_willsTable91` (Wills & Napier-Munn
Table 9.1 run forward, IN SAMPLE: its two `anchor` rows return the book's own
inputs -- an identity check of the bookkeeping, not a validation -- and its one
computed number, U/F, carries the stated gap from Kelsall's assumption failing
on the finest class).

### `cakeFilter`
A cake filter on a SLURRY (a liquid carrying solids; not a gas-borne powder),
constant pressure, the two-resistance law of Geankoplis, Hersel & Lepek 5th ed.
section 24.2: `t/V = K_p V/2 + B`, `K_p = mu alpha c_S/(A^2 dp)`,
`B = mu R_m/(A dp)`; a compressible cake `alpha = alpha0 dp^s`.  THE CAKE LAW,
THE MEDIUM RESISTANCE AND `m` ARE THE SAMPLE'S, NOT THE UNIT'S: `operation {
sample <name>; }` names a record `constant/experiments/<name>.dat` (property
`filtrationTest`) and the unit asks it at its `pressureDrop`; typing
`specificCakeResistance`, `alpha0`, `compressibility`, `mediumResistance` or
`wetToDryCakeRatio` in the unit is REFUSED by name with the line to write.  The
record (src/samples/SampleBehaviour.H, design R6): `provenance { citation;
kind measured|adopted|estimated; basis }` (kind REQUIRED, printed in the run),
`subject { suspension; medium }`, `conditions { ... }` (pH, flocculant, age ...,
printed), then EITHER `tests ( { pressureDrop; area; solidsMassFraction;
wetToDryRatio; filtrateViscosity; filtrateDensity; linearRegion { fromRow;
toRow; reason }; columns ( {name t; unit s;} {name V; unit m3;} ); data ( ... ) } )`
(`measured`: the raw t-V rows; alpha and R_m are DERIVED by the line t/V against
V, Wakeman & Tarleton Ex 4.1) OR `stated { specificResistance | (alpha0
compressibility); mediumResistance; wetToDryRatio }` (`adopted` or `estimated`:
the values a source prints), and `authorised { pressureDrop { min; max }; rule
nearest; reason }` (required for a stated record; wider than the rows' support
only with a reason; outside it the service REFUSES).  A different medium is a
different sample: a different record.  A negative
`compressibility` is REFUSED by name (alpha would fall as dp rises); s above 1
runs and is ANNOUNCED (K_p then grows as dp^(s-1): where the cake dominates the
medium, a higher pressure drop gives LESS filtrate); 0 <= s <= 1 is silent.  Inlets
`( slurry [wash] )`, outlets `( cake filtrate [spentWash] )`.  `model rotaryDrum`
is continuous (declare `cycleTime` XOR `area`; the other is the result, eq.
24.2-26); `model batchPress` is cyclic (declare `area`, `filtratePerCycle`,
`cleaningTime`; the filtration, washing and cycle times and `pressesRequired` are
results).  THE STREAMS ARE CYCLE-AVERAGED FLOWS: the cycle is a design result on
the steady balance, never a second time axis.  The cake moisture is the SAMPLE's, never predicted
(`wetToDryRatio` m, kg wet per kg dry); the liquid viscosity and density are
the package's (a case that declares no liquid viscosity model is refused).  A
wash is a real second inlet and the spent wash a real third outlet: the solute
left in the cake is the washing law's answer, `washing { model displacement; }`
(R = max(0, 1 - N), ideal displacement) or `washing { model tabulated;
washRatio ( ... ); remaining ( ... ); }` (the case's own wash test, ln R linear
in N, no extrapolation); NO source in hand prints a washing law with constants.
NONE of the keys has a default.  Every outlet is the difference, so the mass
closes exactly; products leave at the feed's T and P.
```
type      cakeFilter;
model     rotaryDrum;
in        slurry;   outputs ( cake filtrate );
operation
{
    pressureDrop      67.0 kPa;
    submergence       0.33;
    cycleTime         250 s;
    sample            caco3_geankoplis_ex24_2_4;   // the cake law, R_m, m: constant/experiments/
}
```
A press with a through-washed cake: `model batchPress; inputs ( slurry washWater );
outputs ( cake filtrate spentWash );` with `sample caco3_geankoplis_ex24_2_1;`, `area`, `filtratePerCycle`,
`cleaningTime`, `washFlowPath throughWashing;` (one quarter of the final rate,
eq. 24.2-20; `sameAsFiltrate` is eq. 24.2-19) and a `washing { }` block.
KPIs: `alpha_m_kg`, `cS_kg_m3` (beside `cS_eq24_2_10_kg_m3`), `filtrate_m3_s`,
`Kp_s_m6`, `B_s_m3`, `area_m2`, `cycleTime_s`, `filtrationTime_s`,
`cakeThickness_mm`, `cakePorosity`, `washRatio`, `soluteRemaining`, `washTime_s`,
`pressesRequired`, `componentMassClosure`; the profile is the t/V vs V line.
Theory: `sec:cakeFilter` (`sec:cakeFilter-rotaryDrum`, `sec:cakeFilter-batchPress`,
`sec:cakeFilter-washing`, `sec:wash-displacement`, `sec:wash-tabulated`).  Cases:
`tutorials/steady/solids/filter01_caco3_rotaryDrum` (Geankoplis Example 24.2-4:
all four rows anchored, area 6.6434 vs 6.60 m2) and
`tutorials/steady/solids/filter02_caco3_pressWashing` (Examples 24.2-1 to 24.2-3:
five rows anchored, -0.16 to -0.58 %, one cause: the package's water viscosity);
`tutorials/steady/solids/filter05_calciumSilicate_measuredTest` (a `measured` sample:
the raw t-V rows of Wakeman & Tarleton Example 4.1, alpha 7.43e9 vs 7.4e9 m/kg and
R_m 1.538e10 vs 1.54e10 1/m derived from them at 69 kPa, anchored);
`tutorials/steady/solids/filter03_drum_area_medium_tabulatedWash` (a drum with a
declared `area`, `mediumResistance` > 0 and a `tabulated` wash) and
`tutorials/steady/solids/filter04_leafFilter_sameAsFiltrateWash` (`washFlowPath
sameAsFiltrate`): illustrative values, each held to an independent recomputation
of Ruth's law, not validations.

### `thickener`
A gravity thickener sized from the case's ONE batch settling test by Kynch's
construction; the result is the AREA (no depth, no compression zone, no safety
factor).  Inlet `in`, outlets `( underflow overflow )`.  The test is
`settlingTest { initialConcentration C_0 kg/m3; time ( ... ); height ( ... ); }`
(lists in SI, s and m; first point t = 0), the target `underflowConcentration`
C_u, and, for `talmageFitch`, the DECLARED `compressionTime` (every way of picking
it is empirical, Perry 9th ed. p. 18-64).  `model talmageFitch`: the tangent at
the compression point meets the underflow line H_u = C_0 H_0/C_u at t_u,
A = W t_u/(C_0 H_0) (Talmage & Fitch 1955 eqs. 7-10; Wills & Napier-Munn 2006
eq. 15.6).  `model coeClevenger`: the largest over the test's layers of
W (1/C - 1/C_u)/v (Wills eq. 15.5) with (C, v) from Kynch's construction.  The
underflow carries every solid; the overflow is the difference.  A C_u outside what
the test reached is refused.  A test run more than 5 % away from the feed's own
concentration is used as declared and ANNOUNCED on the advisory log at every
verbosity (both concentrations and the deviation; Talmage & Fitch p. 40).  The
printed compression slope names its method: the derivative at t of the parabola
through the test point nearest t and its two neighbours.
```
type      thickener;
model     talmageFitch;
in        feed;   outputs ( underflow overflow );
operation
{
    settlingTest
    {
        initialConcentration 250 kg/m3;
        time   ( 0 1800 3600 6300 10800 18000 43200 72000 );   // s
        height ( 0.360 0.285 0.211 0.150 0.125 0.113 0.102 0.090 );   // m
    }
    compressionTime        1.75 h;
    underflowConcentration 700 kg/m3;
}
```
KPIs: `area_m2`, `unitArea_m2_per_tpd`, `areaTalmageFitch_m2`, `areaCoeClevenger_m2`,
`underflowLine_Hu_m`, `curveCrossesHu_s`, `compression_H_m`, `compression_v_m_s`,
`tangentIntercept_Hi_m`, `compression_C_kg_m3`, `tu_s`, `anchor_TFequalsCC_dev`
(Coe-Clevenger at the compression layer equals the tangent area: 0),
`componentMassClosure`; the profile carries the construction for the GUI to draw.
Theory: `sec:thickener` (`sec:thickener-talmageFitch`,
`sec:thickener-coeClevenger`).  Case:
`tutorials/steady/solids/thickener01_settlingTest_talmageFitch` (Geankoplis
Problem 30.1-11's data; NO printed answer exists: held by the identity and a
self-recorded golden only).

### `sedimentingCentrifuge`
A sedimenting centrifuge by Sigma theory on the case's `sizeGrid`; the feed must be
a slurry on the grid.  Inlet `in`, outputs `( sediment centrate )`.  The cut size
is `d50 = sqrt(9 mu Q/(drho g Sigma))` and Stokes' window is enforced (Re < 1 at
the cut size, else refused, naming the remedy: a faster bowl or a lower
throughput).  The grade efficiency per class is DERIVED here from the trajectories
Geankoplis and Ambler print; no source prints a grade curve.  `model tubularBowl`:
`bowlRadius`, `liquidRadius`, `bowlLength`; Sigma by Ambler's equal-volume cut,
with Geankoplis's half-layer `D_pc` beside it (`cutSizeHalfLayer_Dpc_um`, the
62.8 % size on the same curve).  `model discStack`: `discSpaces`, `outerRadius`,
`innerRadius`, `discHalfAngle` (`deg` accepted); Sigma = 2 pi n w^2
(r_2^3 - r_1^3)/(3 g tan theta) (de Haan et al. eq. 9.52, Ambler's flow factor
C = 1).  Both need `speed` (`rpm` accepted) and the declared `sedimentSolids`
(the sludge's solids mass fraction).  No hindered settling, no drive power: the
feed's solids volume fraction is printed, published (`solidsVolumeFraction_feed`)
and ANNOUNCED with its number on the advisory log -- unhindered (dilute) Stokes
settling is assumed at that fraction; no threshold is set and the engine does not
judge whether the feed is dilute.
```
type      sedimentingCentrifuge;
model     discStack;
in        feed;   outputs ( sediment centrate );
operation
{
    discSpaces 100;   outerRadius 0.10 m;   innerRadius 0.04 m;
    discHalfAngle 40 deg;   speed 6000 rpm;   sedimentSolids 0.2;
}
```
KPIs: every classifier KPI (`sediment_`/`centrate_` names, the actual-curve d50 in um, the closures)
plus `omega_rad_s`, `gForce_wall`, `sigma_m2`, `cutSize_d50_um`, `Re_cut`,
`vWall_cut_m_s`, `gradeEfficiency_at_d50`, `solidsVolumeFraction_feed`, and for the tubular bowl
`bowlVolume_m3`, `residenceTime_s`, `sigmaHalfLayer_m2`,
`cutSizeHalfLayer_Dpc_um`, `gradeEfficiency_at_Dpc`.
Theory: `sec:sedimentingCentrifuge` (`sec:centrifuge-tubularBowl`,
`sec:centrifuge-discStack`).  Cases:
`tutorials/steady/solids/centrifuge01_tubularBowl_geankoplis` (Geankoplis Example
30.2-2: omega, V and D_pc anchored) and
`tutorials/steady/solids/centrifuge02_discStack_sigmaIdentity` (a DECLARED
ILLUSTRATION: no printed or measured result holds it; its one anchor is an
identity, the printed Sigma formula evaluated by hand).

## Drying

### `sprayDryer`
Hardware: wheel atomiser geometry + chamber.  Atomisation by
Friedman, drying kinetics by Ranz-Marshall + Lewis falling rate,
equilibrium by GAB sorption isotherm.  A solid with no `rho_p` REFUSES by name
(no 1500 kg/m3 default); a drying-air temperature of 0 K or below REFUSES (no 1.2 kg/m3
air); a `sorption {}` block must carry Xm, C and K.

**The feed's liquid properties come from the property dictionary, through the door**
(`liquidProperty::evaluate`, DEV.md 4c C421 slice B), at the feed's own T and composition:
the droplet density is the SOLUTION's (dissolved solids counted: 40 wt % sucrose is 1178
kg/m3, not water's 997), the viscosity is `transport { liquid { viscosity { ... } } }`
(a model, or a `measured` table of the solution: `kind measured | adopted`), the surface
tension is `transport { interface { surfaceTension { ... } } }` taken on the volatile
solvent (the dissolved solid is not counted: an announced approximation), and the rotary
wheel's windage uses the vapour-viscosity model at the air's inlet state.  A package that
holds no viscosity or surface tension for the feed REFUSES by name with the line to write:
there is no water default (1 mPa s, 0.072 N/m) and no 1.8e-5 Pa s air.  A property word
(`liquidViscosity`, `viscosity`, `density`, `sigma`, `surfaceTension`, ...) typed in
`operation`, at any depth, is REFUSED by name.  Witnesses: `sprayDryer01_sugar` (NBS table,
`kind measured`), `sprayDryer05_whey` (an `adopted` row held below its range, announced),
`apalutamide01_tablets` (one `adopted` row), the sugar plant (a variant, `thermo sdMagma;`).

Selectable chamber `model`s (an unrecognised word REFUSES, naming these):
- `marshall` (**default**, alias `lumped`).  The inlet/outlet short-cut plus a
  PSD (Marshall 1954).
- `langrishKockel` (alias `distributed`).  The 1-D axial droplet trajectory —
  profiles of gas humidity, particle moisture, diameter and temperature ALONG
  the chamber — with the Characteristic Drying Curve (Langrish & Kockel 2001).
- `chen`.  The same 1-D trajectory with the Reaction Engineering Approach
  (Chen & Xie 1997 / Chen 2008): a smooth activation-energy rate, no
  critical-moisture break.

The KPIs of `marshall` and `langrishKockel` can agree to the byte on the same
case — the difference is the axial `profile.csv` — so read the profile, not
only the summary, when you change this word.  And the three kinetics agree
to the byte wherever the residence time dwarfs the drying time (sprayDryer01:
6.4 s against 0.15 s): the kinetics only show where the two are comparable
(`sprayDryer06_rea`, coarse droplets in the same chamber).

**Which air the isotherm reads.**  `X_equilibrium` is the GAB moisture at the
water activity of the EXHAUST air — the air the powder leaves with in a
co-current, well-mixed chamber — and the KPI `water_activity` is the
exhaust's (`T_out`, the exhaust humidity).  The `solidDryer` publishes a KPI
of the same name that is the INLET air's (below); the key is shared, the air
state is not.

```
inputs  (feed  dryingAir );
outputs (powder  exhaustAir );
operation
{
    wheelDiameter   0.1 m;
    wheelSpeed     20000;           // rpm (no frequency unit; bare number)
    chamberDiameter  1 m;
    chamberHeight    5 m;
    flow  co;                       // or counter
}
dryingCurve  sucroseDrying;          // -> constant/dryingKinetics
```
Component must have a `sorption {}` block (typically case-local
overlay per axiom 4) for the GAB isotherm + Xc.

**Fines on the exhaust** (opt-in, C512, Theory Guide `sec:spray-dryer-fines`,
record `docs/design/spray-dryer-fines.md`).  By default every particle is
powder and a cyclone behind the dryer is idle.  `operation { carryOver { fraction
f; } }` or `carryOver { cutDiameter d; }` (exactly one) moves a share of the dry
solid to the exhaust stream's own `solids` (and `psd`): the case DECLARES it, the
engine does not predict it (no source read gives a share, and the unit has no
chamber exit velocity).  With a cut, the size classes of the powder's own
distribution below `d` leave with the exhaust.  Mass, elements and energy close
(the solid only changes outlet, both at `T_out`); the residual water stays on the
powder (announced); `powder_dry` and `powder_flow` become the powder outlet's and
`fines_flow`, `carryOver` are added.  The profile column of `model
langrishKockel` for the particle temperature is `T_particle_drawn`: an
interpolation between the wet bulb and the gas, labelled as a drawing.  Witness:
`tutorials/steady/drying/sprayDryer08_fines` (a 20 µm cut on the sugar case:
11.2 % of the solid on the exhaust).

**Several solids** (2026-10-18, DEV.md 4c C97): every non-volatile the feed
carries, dissolved or suspended, leaves in the powder (the polymer of an
amorphous solid dispersion beside its drug); the particle density is their
mass-weighted harmonic mean, announced.  A powder of several solids with a
`sorption {}` block on any of them REFUSES (the moisture model is per kg of
ONE material).  The wet bulb is solved with the Lewis relation Le = 1; when
the package prices the gas conductivity and the solvent's diffusivity, the
film Le = Sc/Pr is computed and, beyond +/-20 % of 1 (an organic solvent in
nitrogen: acetone/N2 is about 1.6), ANNOUNCED.  The liquid viscosity and
surface tension still default to water when neither a model nor the
`operation` knob declares them.  Worked case:
`tutorials/batch/plant/apalutamide01_tablets`.

### `solidDryer`
Polish a HYGROSCOPIC powder (sugar, food) toward the equilibrium
moisture set by a real hot-air stream + the solid's **GAB sorption
isotherm** (`sorption {}` on the component).  Two real streams — the air
brings the heat and carries the moisture; the outlet T is a RESULT, no duty.
The powder and the exhaust leave at one T, never below the air's WET-BULB
temperature (the floor, published as the KPI `T_wetbulb`).  The water
evaporated is the least of three, and the result block names the one that
binds: `[isotherm-reached]` (the powder reaches X_eq), `[heat-bound]` (the
air cannot pay for X_eq even with the solid at the floor) or
`[saturation-bound]` (the exhaust would be supersaturated at its own T_out:
the evaporation stops at a_w = 1, i.e. Y = Y_sat(T_out) -- a physical limit,
not a knob like `evaporativeDryer`'s `maxExhaustHumidity`).  The last two
leave the powder wetter and raise a WARNING into the caveat block; the
exhaust's a_w is the KPI `exhaust_humidity`.  Witness of the saturation
limit: `solidDryer02_starved_air`.

**Which air the isotherm reads.**  `X_equilibrium` is the GAB moisture at
the water activity of the INLET (hot) air, and the KPI `water_activity` is
the inlet air's — the result block says so on every run.  The reason (DEV.md
4c C269): a solid finished by the fresh air — a batch dried to its end point
(a fluid-bed dryer of granules: evaporation falls to nothing and the exhaust
tends to the inlet air), or a through-circulation bed the fresh air meets
last — ends in equilibrium with the INLET air; a well-mixed co-current dryer
discharges with its exhaust, which is what `sprayDryer` reads.  Same KPI
name, two air states: read the unit, not the key.
```
inputs  (wetSolid  hotAir );   outputs (drySolid  humidExhaust );
```
The isotherm is ONE solid's (the one carrying `sorption {}`; two refuse) and
the moisture ratio X is per kg of it; every other solid of the wet feed rides
through as a DRY SPECTATOR -- heated to T_out, priced, holding no water --
and the run says so (2026-10-18; until then it was lost from the outlet).  A
non-volatile in the wet feed's LIQUID refuses: declare it as a solid.

### `evaporativeDryer`
Dry a NON-sorbing solid (a crystalline inorganic — e.g. Li₂CO₃) of its
**free surface moisture**.  The honest counterpart of `solidDryer`: no
sorption isotherm exists or is consulted.  Free water evaporates into a real
hot-air stream (constant-rate) until the **first of three announced limits**
binds: all water gone · the exhaust air saturates (`maxExhaustHumidity`,
default 0.95) · the air runs out of heat (energy floor: the solid leaves at
the gas's WET-BULB temperature, the KPI `T_wetbulb`, and only the water the
air can pay for there evaporates).  A wet solid fed BELOW that wet bulb is
warmed up to it, which is what makes a starved gas run out of heat before its
exhaust saturates.
Saturation and the adiabatic outlet T are solved coupled (evaporation cools
the air); the limit announced is the one the answer satisfies.  No duty.  Its
energy balance is the unit's own hand surface (constant air Cp; the latent heat
is the package's, `ThermoPackage::latentHeat`), and a heat capacity it must default (a salt with no
`solidHeatCapacity`) is announced.
```
inputs  (wetSolid  hotAir );   outputs (drySolid  humidExhaust );
operation { maxExhaustHumidity 0.95; }   // optional
```
Every solid of the feed counts (mass, moisture ratio, sensible heat), in any
component order.  A `maxExhaustHumidity` the gas cannot meet even with nothing
evaporated is REFUSED by name with the feasible range (before, the exhaust left
above the cap while the run announced the cap).  `convectiveDryer` dries ONE
solid and refuses a second by name; `coolingTower` prices the whole dry-gas
mixture (molar mass, humid heat), not its majority component.
Use `solidDryer` when the moisture is sorbed (an isotherm governs it);
`evaporativeDryer` when it is free surface water (a crystal loses it by
plain evaporation).

## Crystallisation

### `crystalliser`
Three selectable `model`s (an unrecognised word REFUSES, naming these):
- `equilibrium` (default).  Cooling crystalliser.  Mother
  liquor leaves saturated; yield = `solute_in − c_sat(T)·solvent`.
- `MSMPR`.  Steady continuous, method of moments → the crystal-size
  distribution n(L) (mean sizes, CV, magma PSD).  S is a RESULT (Newton-1D
  on the solute balance); needs kinetics in `constant/crystallisation` and a
  `solid { rho_p; k_v; }` block on the solute.  A record with no `k_v` gets the
  sphere (pi/6), ANNOUNCED naming the component; no `rho_p` refuses.
- `FVM`.  Discretised population balance n(L) on a size grid (size-dependent
  growth); same inputs as MSMPR.

The **MSMPR/FVM models read the SAME saturation as `equilibrium`** — so they
run for an **electrolyte** salt (the eNRTL/Pitzer m_sat(T), incl. the
antisolvent drowning-out supersaturation), not only a solubility curve.  The
population balance then operates on `S = c/c_sat` regardless.  See
`crystalliser08_nacl_antisolvent_msmpr` (a continuous antisolvent NaCl MSMPR
that returns the PSD the equilibrium model cannot).

**Liquid properties (C421).**  The residence time of `MSMPR` and `FVM` is `tau = V / Q`, `Q = F M / rho`
with `rho` the property door's liquid density of the feed liquor at `operatingTemperature`, the
unit's pressure and the liquor's composition (it was the sum of each component's stored 25 C
`Vliq`, which gave a dissolved salt with none a zero volume).  The antisolvent's molar volume in
the mixed-solvent activity term is `M / rho` of the pure antisolvent at `operatingTemperature`,
also from the door.

**Multiple feeds** — declare `inputs (brine antisolvent);` and the
crystalliser combines them internally (no separate `mixer` node), e.g. a
brine + an antisolvent for drowning-out.  Single feed = `in feed;`.

<!-- BEGIN GENERATED unit-acceptance crystalliser -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `crystalliser` accepts** (generated from `choupoSolve --describe-units`; judged on the combined feed it makes of its inlets):

* **Models:**
  * Every component the stream carries.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed failing `crystallisableSolute` -- A crystalliser needs a solute whose saturation the package can compute: the package's electrolyte salt, or a component with a `solubility {}` curve.
  * A feed failing `volatileCarrier` -- The saturation is a solute mass per mass of a SOLVENT, a volatile carrier (water, an alcohol).
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance crystalliser -->

A feed that is not supersaturated at the operating temperature is NOT an
acceptance question -- the saturation is the model's answer -- and is refused
by the MSMPR/FVM solve itself.

**Which salt (multi-salt feeds)** — `operation { solute <name>; }` names the
species this unit crystallises when the feed carries more than one (two
crystallisers in series, each pulling out a different salt).  The saturation
route is decided PER SOLUTE: if the target IS the package's electrolyte salt it
uses the ion-activity Ksp; any other named solute uses its own `solubility {}`
curve.  So a single `activityModel { model eNRTL; }` package can hold KCl (eNRTL,
antisolvent) and potassium bitartrate (solubility curve, cooling) at once — see
`crystalliser09_KHT_KCl_series` (cool to drop KHT, then ethanol to drop KCl).
Omit `solute` and the unit auto-picks (the electrolyte salt, else the lone
`solubility {}` component).

**One salt out of a liquor of several** — `operation { solute NH4Cl;
saturation speciated; }` (default `singleSalt`, the route above; steady
`model equilibrium` only; Theory Guide `sec:cryst-speciated`).  The product
salt is saturated against ALL the ions of the liquor through the package's
speciator (a `model Pitzer;` package: multi-ion Pitzer/HMW with the theta and
psi records), on the Ksp of its phase's `solidPhases.<phase>.equilibrium`.
The case admits every solid that could form and names the one the single-salt
adapter stands on (it still prices the liquor's enthalpy and the heat of
crystallisation, announced):
```
// constant/chemistryDict
equilibria { solidPhases ( halite salammoniac );  singleSaltPhase salammoniac; }
```
The run prints the Ksp home and three saturations of the product at T_op:
(i) the single-salt home, pure salt in water (if the record has one);
(ii) this liquor with theta = psi = 0 (diagnostic); (iii) this liquor with
the records' theta and psi (used).  (i)-(ii) is the common-ion effect,
(ii)-(iii) what the mixing parameters are worth.  KPIs: `m_sat`,
`m_sat_noMixing`, `m_sat_singleSalt` (when available), `m_feed`,
`logK_product`, `ionicStrength`, and `SI_<phase>` for every other admitted
solid in the liquor that leaves.  REFUSED by name: `SI_<phase> > 0` for a
non-product solid (the unit has one product); `model MSMPR` / population
balance; an antisolvent in the feed; an ionic model other than Pitzer; a
hydrate product; a product that also carries a `solubility {}` curve; a
dissolved component with no `dissociatesTo`.  `singleSaltPhase` beside a
one-phase list is refused, and so is the single-salt saturation (steady or
batch) on a package that admits several phases.

**One OR two products** — the equilibrium model adapts to the declared
`outputs`:
- `outputs (magma);` → one **magma** slurry (crystals in the solid phase
  + mother liquor), the default; the MSMPR/FVM models need this so the
  crystal-size distribution travels with the slurry.
- `outputs (crystals motherLiquor);` → a **solid–liquid split**: a wet
  crystal **cake** + the drained saturated mother liquor.  The crystals
  leave WET — they carry the mother liquor clinging to them
  (`cakeMoisture`), so the cake is never perfectly pure (perfectly-dry
  solids are unphysical).  `solidsRecovery < 1` lets fines escape with
  the liquor.

```
operation
{
    operatingTemperature  293.15 K;
    volume                5.0 m3;        // MSMPR only
    cakeMoisture          0.10;          // kg liquor / kg dry solid (two-output mode; default 0.10)
    solidsRecovery        1.0;           // fraction of crystals to the cake (two-output mode)
}
crystallisation  sucroseKinetics;        // MSMPR only -> constant/crystallisation
```
KPIs (two-output mode): `cakeMoisture`, `cakeWetness_pct`,
`soluteInCake_mass` (dissolved solute leaving on the wet cake — the
cake-washing target), `solidsRecovery`.
Component must carry `solubility { coefficients (a b c); dHcryst; }`
and `solid { rho_p; k_v; }` — or, for a salt, an `electrolyte {}` block
(saturation from the ion-activity Ksp; see `crystalliser05/06`).

## Mixer / splitter (flow primitives)

### `mixer`
Adiabatic stream merge.  `P_out = min(P_in)` (a higher-pressure feed
expands to the lowest inlet pressure — no silent throttling penalty
invented); solids summed.  **The outlet is the state of equal enthalpy,
RESOLVED at its own equilibrium** (2026-10-24): every inlet is priced as the
energy report prices it (an unpinned authored inlet at its own (T, P, z), a
two-phase one on its equilibrium phases, crystals on the solid rung), T_out
is the temperature at which the outlet, resolved at (T_out, P_out, z_out),
carries that enthalpy, and the outlet is published with the vapour fraction
it resolves to — a two-phase merge leaves as ONE combined two-phase stream
(the mixer does not SEPARATE; put a flash after it to split the phases).  A
pure fluid inside its saturation jump (steam into condensate) leaves at its
saturation T with its quality pinned.  Since 2026-11-28 (D9) a fluid-only merge takes
that state from `flashState::specifiedFlash` (PH at (P_out, SUM H_in), 1e-6 J/mol absolute;
witness `mixer01_water_steam_plateau`: 36 kmol/h water 300 K + 36 kmol/h steam 450 K, IF97, 1 bar -> 372.756 K, vf 0.46678);
a failed flash reports `Converged: NO` and publishes the seed T.  A merge carrying crystals keeps
the older inversion (the home does not price solids).  The same inversion (`reactorOutlet::temperatureOfEnthalpy`, the PFR's march too) takes a fluid stream's T from `specifiedFlash` since 2026-11-28 (C532 c).  Until 2026-10-24 the balance used one
dominant phase and published that label, which the report contradicted: the
first law of `cavett01` was open by 88 % on its two mixers.  Without
formation data on every component the sensible dominant-phase balance is
kept (the report is UNAVAILABLE there too).

**Declare each inlet's phase** in its `0/` file with `phase gas;` /
`phase liquid;` where it is a declaration (there is no `state` key; a
mixture's `vaporFraction` beside T and P is refused as over-specified — see
dict-syntax "Pinning the phase of an inlet").  An undeclared authored inlet
means its own equilibrium; an undeclared recycle-tear SEED carries vf = 0 on
the first pass.

**Optional `operation { T <K>; }` → isothermal.** The mixer then DECLARES
the mix temperature instead of solving the adiabatic energy balance — it is
a mixer and a heater (or cooler) in one box, and it PUBLISHES the duty that
temperature implies, `Q_kW = H(outlet) − Σ H(inlets)`, priced the way the
energy report prices the same streams.  That duty is a boundary energy item
(it closes the plant's first law and is offered to the utility allocation at
`T_out`, like a heater's); if a merged stream has no enthalpy datum the duty
is announced UNAVAILABLE and no `Q_kW` is published.  Use it when (a) a furnace/heater downstream fixes T
anyway (e.g. a reactor feed whose furnace is lumped into the reactor's
`operation.T`), or (b) the author wants the mixed temperature as a
specification.  Where every inlet is of ONE phase the outlet is published in
its own equilibrium at the declared T (two cold liquids at a T above their
bubble point leave part or all vapour, with that duty; announced, C1067);
with inlets of UNLIKE phases it carries the flow-weighted DOMINANT phase and
is not resolved.  Mixing (F, composition, P) is
exact either way; only the T datum is the question, and here the author
owns it.
```
inputs  (s1  s2  s3 );  outputs (merged );
operation {}                  // adiabatic: T_out is a result
operation { T 330 K; }        // isothermal: T_out declared, its duty published as Q_kW
```

**Every inlet at zero flow** (C1012 E7): the outlet is an EMPTY stream, F = 0
with no composition, announced once; its T (the declared one, or the first
inlet's) and P (the lowest inlet's) are labels, nothing carries them.  It was
refused before ("total inlet flow is zero"), so an optimizer could not visit a
plant that makes nothing of one product.  A driver that asks an empty stream
for `x_<c>`, `w_<c>` or `wpct_<c>` is refused by name; `F`, `F_mass` and
`m_<c>` are zero.  A `splitter` and another `mixer` pass it on; a unit that
needs a composition refuses in its own words.

**Powders alone** (2026-10-18): a merge whose inlets carry ONLY solids (a
blender) is solved on the solid rung -- adiabatic, SUM H_solid(in) =
H_solid(out) bracketed between the inlet temperatures, or at a declared `T`
with its duty published as `Q_kW` -- and the outlet carries no fluid.  It was
refused before ("total inlet flow is zero").  The FLUID branch still balances
the fluid alone: crystals entering a fluid merge at another temperature are
summed but their heat is not in the balance, so give such a merge a declared
`T` (its duty then prices the solids) or keep the inlets at one temperature.

<!-- BEGIN GENERATED unit-acceptance mixer -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `mixer` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of every inlet, summed; the outlet is the package's equilibrium at the outlet pressure, at the temperature that closes the adiabatic balance or at the declared one (then the duty it implies is published and the outlet carries the dominant phase's label).
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance mixer -->

### `reagentDoser`
Brings ONE liquid, aqueous inlet to a target pH by dosing a titrant whose
flow is the unit's answer (C629).  Needs a reactive aqueous package
(`formulation electrolyteGammaPhi;` with an acid-base network).

```
{
    name        dose01;
    type        reagentDoser;
    in          acidFeed;
    outputs     ( adjusted  ammoniaDose );
    supplies    ( ammoniaDose );          // computed here, enters the plant
    operation
    {
        pH            6.0;                // target of outputs[0]; a number
        titrant
        {
            massComposition { NH3 0.005;  water 0.995; }   // or molarComposition
            T             298.15 K;       // delivered at the process pressure
        }
        maximumDose   0.05 kg/kg;         // mandatory: titrant solution per kg of inlet
    }
}
```

* outputs[1] is the titrant STREAM (its flow is a result, so it is produced,
  not authored; it still needs its `0/` seed file like every graph stream).
  `supplies` makes the plant's mass and element balances count it as a feed.
* The dose is the root of the net charge at the imposed pH (the same law as
  `speciate` with `titrant {}`), through each component's declared bridge;
  the outlet is the (P, H) state of the dosed material, as an adiabatic
  mixer's, and carries the solved-pH speciation of the answer.
* KPIs: `dose_kg_h`, `dose_eq_h`, `dose_per_kg_inlet`, `eq_per_mol` (per mole
  of titrant less its water), `pH_in`, `pH_out`, `pH_residual`, `T_out`.
* `T_out` INCLUDES the heat of the aqueous reactions (C631: it is a term of
  this package's liquid enthalpy); the block prints the term's change across
  the unit in kW.  Not in it, announced: the activity coefficients' own
  enthalpy and the heat of solution of volatile solutes.
* Refused, each with its remedy: `pH solve;` (a `mixer` reports the solved pH:
  read `<outlet>.pH`); `supplies` missing or not outputs[1]; a titrant
  component outside `components` or, other than water, with no
  `aqueousMapping`/`dissociatesTo`; an inlet that is not all liquid, carries
  solids or no water; an answer whose outlet flashes; a titrant that moves
  the pH the wrong way; a target not reached within `maximumDose`; a titrant
  with no equivalents at the target.  An inlet already at the target: dose 0.
* Case: `tutorials/steady/flowsheets/doser01_acetic_ammonia_pH`.

<!-- BEGIN GENERATED unit-acceptance reagentDoser -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `reagentDoser` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the one liquid, aqueous inlet; the titrant's components must each carry a bridge to the aqueous masters, and the outlet is the package's (P, H) state of the dosed material.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance reagentDoser -->

### `splitter`
Single inlet → multiple outlets at user-spec'd fractions.  All
branches share inlet T/P/composition + vapour fraction (flow split, not
separation); solids split by the same fractions.
```
inputs  (in );  outputs (s1  s2 );
operation { fractions ( 0.6  0.4 ); }
```

<!-- BEGIN GENERATED unit-acceptance splitter -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `splitter` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the inlet, divided by ONE fraction per outlet: it separates nothing, so every outlet has the inlet's composition, temperature and pressure.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance splitter -->

### `declaredSeparator`
A separation STATED BY ITS RESULT: for each component, the fraction of the
inlet that leaves with the second outlet, written by the case.  Use it for a
step whose equipment is not chosen yet (a regeneration of water, a clean-up);
the run says "the removal fractions are DECLARED by the case, not predicted".
Both outlets keep the inlet's T and P and take their own phase there.
```
in  dirty;  outputs ( treated  removed );
operation { removal { phenol 0.90;  water 0.01; } }
```
A component left out stays with `treated` and is named in the run.  A
fraction outside [0, 1], a name that is no component, any other key, or a
number of outlets other than two is refused.  KPIs: `removal_<component>`,
`removedMassFlow` (kg/s), `removedMassFraction`, `Q` / `Q_kW` (the heat that
holds the outlets at the inlet's T: zero for an ideal liquid, the latent heat
when the removed part is a vapour there).  It declares no separation work, so
the second-law table marks the unit; T0 times its entropy is the least power a
real separation with that split needs.  Theory Guide `sec:declared-separator`;
cases `tutorials/steady/separation/declaredSep01_used_water` and
`tutorials/steady/optimisation/optim21_water_network_regeneration`.

<!-- BEGIN GENERATED unit-acceptance declaredSeparator -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `declaredSeparator` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the one inlet, in any fluid phase, divided between two outlets by the fraction the case declares for it (none declared: all of it stays in the treated stream); the split is declared, never predicted, and both outlets keep the inlet's temperature and pressure.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance declaredSeparator -->

### `valve`
Isenthalpic throttle (outlet = the (P, H) flash via `flashState::specifiedFlash`; a pure fluid thrown into its saturation plateau leaves at Tsat(P) with the lever-rule vapour fraction: `valve02_wet_letdown_water`, and on an equation of state `valve03_propane_letdown_evaporator`): drops pressure to `P` at constant enthalpy; `T_out`
and the vapour fraction are RESULTS (a real-gas EoS flashes the let-down).
Use it upstream of a flash to set the drum pressure.  REFUSES by name if `P > P_in` (a raise has w = 0 and delta s < 0; use a `pump` or `compressor`).
```
in  feed;  outputs (throttled );
operation { P  1.0 bar; }          // the downstream pressure (the only knob)
```
KPIs: `P_in`, `P_out`, `dP`, `T_in`, `T_out`, `dT`, `vf`, `F`, and --- since
2026-10-11 --- what the throttle does to the volume the stream occupies,
homogeneous (no slip) on the package's own phase densities: `massFlow`
[kg/s], `Q_in`, `Q_out` [m3/s], `rho_in`, `rho_out` [kg/m3], `volumeRatio`
(`Q_out/Q_in`), `x_mass_out` (vapour mass fraction out), and `rho_L_out` /
`rho_V_out` when that phase is present.  A dissolved gas with no liquid
density (H2 in liquid ammonia) is priced at the density of the rest,
announced; when no density can be had the volumetric KPIs are NOT published
and the run says why.  The energy balance is priced on the SAME surface the
plant's energy report uses (`flashState::priceState`, since 2026-10-11), so
the report finds the valve closed, and a GAS throttled on a cubic equation of
state shows its Joule-Thomson cooling (on an ideal-gas vapour there is none,
by definition).  Worked example:
`tutorials/steady/hydraulics/letdown01_ammonia_flashing`.

<!-- BEGIN GENERATED unit-acceptance valve -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `valve` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the feed, throttled isenthalpically: the outlet is the package's equilibrium at the lower pressure carrying the inlet's enthalpy, in whatever phase the feed is.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * No package capability beyond the components' own records.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance valve -->

### `ejector`
Steam-jet ejector, one stage: a stream at high pressure (the MOTIVE) leaves a
nozzle as a fast jet, drags a stream at low pressure (the LOAD) along, and the
mixture is slowed in a diffuser, where its velocity becomes pressure.  No
shaft, no moving part, adiabatic.  Three efficiencies, all REQUIRED and all
DECLARED by the case (no default; the run announces them as declared), and no
geometry.
```
inputs  ( motive  load );          // THE ORDER IS THE MEANING; both all vapour
outputs ( discharge );
operation { eta_nozzle 0.90;  eta_mixing 0.85;  eta_diffuser 0.80; }   // each in (0, 1]
```
* **The discharge pressure is a RESULT.**  There is no `P_out` key.  To reach a
  given pressure, let a `designSpec` in `system/outerDict` move the motive
  flow (`streams.<motive>.F`) until `<unit>.P_out` is the target
  (`ejector02_two_stage_intercondenser`, `ejector03_single_stage_to_atmosphere`).
* Equations, per kilogram, `omega` = kg of load per kg of motive (on MASS):
  `V_jet^2/2 = eta_n [h_m - h(P_s, s_m)]`; mixing at the suction pressure with
  the load at rest, `V_mixed = sqrt(eta_x) V_jet / (1 + omega)`;
  `h_0 = (h_m + omega h_s)/(1 + omega)`; the discharge pressure is the one with
  `h(P_out, s_mixed) - h_mixed = eta_d V_mixed^2/2`; the discharge leaves at
  `(P_out, h_0)`.  Every state is the package's equilibrium state
  (`flashState::specifiedFlash`), so a wet jet and a wet mixture are priced
  with their liquid.
* REFUSES by name: other than two inlets, one of them with no flow or not all
  vapour, a motive pressure not above the load's, an efficiency missing or
  outside (0, 1], a `P_out` typed in `operation`, a state inside the unit that
  is fully condensed, and one with liquid below the triple point of the
  condensing component
  (`ejector07_suction_below_triple_point_refused`).
* KPIs: `omega`, `P_out`, `compressionRatio`, `P_out_zeroLoad` (the highest
  discharge pressure the efficiencies allow, at no load), `V_jet`, `V_mixed`,
  `T_nozzleExit`, `vf_nozzleExit`, `T_mixed`, `vf_mixed`,
  `T_out`, `vf_out`, `Sgen_nozzle` / `Sgen_mixing` / `Sgen_diffuser` /
  `Sgen_total` [W/K], and the throat on two routes, `_equilibrium` (the vapor
  condenses at once) and `_dryVapour` (it does not have the time):
  `P_throat_`, `A_throat_`, `d_throat_`.
* It publishes NO duty and NO shaft work, so its energy verdict reads
  `NOT_JUDGED` (as a `valve`'s does); its own first law is the KPI
  `energyIdentity_W`.
* What it does not say: how the ejector behaves away from its design point, or
  when it stops (that needs the geometry).  Held to no measured ejector.

Worked example: `tutorials/steady/hydraulics/ejector01_steam_jet_air_load`; the
whole vacuum system of a column head (condensers, vent condenser, two stages or
three, each motive flow found by one `designSpec`):
`vacuum01_column_head_two_stage`, `vacuum02_deep_vacuum_three_stage`, Theory
Guide `sec:vacuum-system-column`.


<!-- BEGIN GENERATED unit-acceptance ejector -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `ejector` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of the two inlets, mixed into one discharge and priced at phase equilibrium by the package.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed that is not a vapour -- Both inlets are entrained or expanded as a vapour.
  * The motive inlet carrying something that is not a vapour -- The motive's nozzle starts from a vapour.
  * The suction inlet carrying something that is not a vapour -- The load is entrained as a vapour.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance ejector -->

## Storage and inventory

### `storageTank`
A BUFFER, and deliberately almost nothing: the outlet IS the inlet --- same
`F`, `z`, `T`, `P` and vapour fraction --- so mass and energy close over it by
construction.  Adding a tank to a flowsheet moves NO process number; what it
adds is the HOLDUP the plant's working capital rests on, and which no unit
could report before.

```
V_holdup = Q_volumetric * residenceTime          [m^3]
m_holdup = V_holdup * rho                        [kg]
V_vessel = V_holdup / fillFraction               [m^3]
```

`residenceTime` is **REQUIRED and has no default** --- a holdup nobody
declared is not a holdup, and a default would put working capital on a
student's balance sheet that no engineer chose.  `fillFraction` DOES default
(0.80: the working volume of a tank is not its geometric volume) and is
ANNOUNCED whenever the default is used.

The phase is READ from the feed's own `vf`, not guessed.  A TWO-PHASE feed is
refused by name: a buffer holding a boiling mixture has a level, a vapour
space and a duty, and none of those are modelled here.

```
{ name T201;  type storageTank;  in productNH3;  outputs ( productStored );
  operation {
    residenceTime  48 h;      // REQUIRED, no default
    fillFraction   0.85;      // optional; default 0.80, announced when used
  }
}
```
KPIs: `residenceTime_s`, `fillFraction`, `density_kg_m3`,
`densityPricedFraction`, `massFlow_kg_s`, `volumetricFlow_m3_s`,
`holdupVolume_m3`, `holdupMass_kg`, `vesselVolume_m3`, and
`holdupMass_<component>_kg` for every component --- because the ammonia in a
product tank and the syngas in a feed tank are not worth the same per tonne,
and a single total would hide that.

`densityPricedFraction` is the share of the stream the density was actually
priced over: 1 when every component has a molar volume on that rung, less
when a dissolved supercritical gas does not (announced, and the holdup MASS
still counts every component).

Worked examples: `tutorials/plant/ammonia02_full_plant` carries a product
tank (T201, liquid ammonia, 48 h) -- its raw-material tank (T101, syngas,
0.5 h) was removed in DEV.md 4c C93, the syngas arriving by pipeline -- and
`tutorials/steady/reactors/ammonia03_quench_converter` still holds both.

This unit has no sizer of its own.  The tank the plant BUYS is a postDict
`storage ( ... )` item, sized, split into tanks and costed on the CAPCOST
fixed-roof row (`docs/ai/case-layout.md`, "A STORAGE TANK IS ATTACHED TO A
BOUNDARY STREAM").  An item that LINKS this unit (`unit <name>;`, since
2026-10-18) is sized on the unit's own `residenceTime_s`, `fillFraction` and
inlet -- the hold time is declared ONCE, here, and declaring it in the item
too is refused by name (`tutorials/plant/aceticAcid02_plant`).  A unit that
holds a GAS or a PRESSURISED LIQUID is linked the same way from a
`gasStorage` or a `liquefiedGasStorage` item -- pressure vessels costed by
their steel (`tutorials/plant/ammonia02_full_plant`, T201; no shipped case
links a gas store since C93, so `check_design_sheet` arm (w) holds that link
on a probe).  Both ask the
package for the density over the SAME components (`thermo/PricedDensity`,
one home).

## Hydraulics

### `pipe`
Single-phase incompressible PIPE element.  The pressure DROP is a COMPUTED
RESULT of the geometry + flow --- NEVER a spec (a pipe has no shaft, no
knob; a `pump` raises P, a `valve` sets a let-down).  Mechanical-energy
balance with the Darcy-Weisbach friction term, the minor-loss (fittings)
term and the static head:
```
deltaP = [ f*(L/D) + sum K ] * (rho v^2 / 2)  +  rho g dz
         \___distributed + minor___/             \_elevation_/
```
with `v = Q/A`, `A = pi D^2/4`, `Q = (F*MW)/rho`, `Re = rho v D / mu`,
`eps/D = roughness/D`.  T is held (incompressible; the dissipation is
accounted as the P drop, not re-injected as heat --- the valve credo).
Friction-factor sub-models via the `model` slot:
- `Churchill` (DEFAULT) --- one explicit correlation across laminar /
  transition / turbulent, all eps/D (Churchill 1977).
- `Haaland`   --- explicit turbulent fit to Colebrook (~2 %); laminar
  branch `64/Re` below Re = 2300.
- `Colebrook` --- implicit Colebrook-White solved by fixed-point; the
  classical turbulent reference; same laminar branch.

Viscosity comes from the property dictionary (`transport { liquid { viscosity {
model Vogel; } } }`, or a `measured` record), asked through the one liquid-property
door at the line's own T, P and composition (Re needs it).  A pipe block does not
carry a property: `viscosity`, `surfaceTension`, `gasViscosity` (and every other
property word) typed in `operation` or in `twoPhase` is REFUSED by name, with the
line to write in the property dictionary (DEV.md 4c C421).
```
{ name P1;  type pipe;  model Churchill;   // Churchill (default) | Haaland | Colebrook
  in feed;  outputs ( downstream );
  operation {
    geometry {
      D 0.1 m;  L 50 m;  roughness 4.6e-5 m;  dz 2 m;   // dz: rise costs P
      fittings ( { K 0.9; count 2; }   // two elbows
                 { K 10.0;         } ); // one globe valve
    }
  }
}
```
KPIs: `deltaP`, `dP_friction`, `dP_fittings`, `dP_elevation`, `P_in`,
`P_out`, `velocity`, `reynolds`, `frictionFactorDarcy` (f of `dP = f L/D rho v^2/2`;
`frictionFactor` is the same number under its older name; a Fanning factor, the kind of an
exchanger's `f_tube`, is a quarter of it), `regime` (0 laminar, below Re 2300 / 1 transition /
2 turbulent, above 4000), `head_loss_m`, `density`, `viscosity`.

**A NON-NEWTONIAN liquid (C421 (7); Theory Guide `sec:pipe-nonnewtonian`).**  When the
property dictionary declares the liquid's flow curve (`transport { liquid { rheology {
measured { <name> { use method; interpolation logLog; fit { model powerLaw; } } } } } }`,
an experiment record of kind `flowCurve`; Newtonian by ABSENCE) the pipe takes the LAMINAR
non-Newtonian path.  The wall stress `tau_w` that carries the flow is the root of the
generalised Rabinowitsch-Mooney integral `V = (R/tau_w^3) * integral tau^2 f(tau) dtau`
(eq. 3.46, `f` = the curve's inverse, 0 below a yield stress), found from the curve itself;
`-dP/L = 4 tau_w / D`; the Metzner-Reed `Re_MR = rho V^(2-n') D^n' / (8^(n'-1) m')`
(eq. 3.57) with `n' = d ln tau_w / d ln(8V/D)`; laminar `f_Fanning = 16/Re_MR`.  The door's
form 3 is asked at the wall stress (state, time dependence and domain refused there).  The laminar line ends at `Re_MR = 2100`
(book p. 133).  PAST IT THE PIPE REFUSES unless `operation { turbulent { method DodgeMetzner; } }`
(eqs. 3.70-3.73, window `2900 <= Re_MR <= 36000`, `0.36 <= n' <= 1`; the book: methods differ by
+-50 %).  Fittings take the Newtonian K with a warning.  Extra KPIs: `wallShearStress`,
`wallShearRate`, `nPrime`, `mPrime`, `viscosityApparentWall`, `tailShare` (the part of the flow
standing on the chord below the lowest measured rate) and `viscosityEffective` = `tau_w D/(8V)` (older name
`viscosity`), which is NOT `viscosityApparentWall` = tau/rate at the wall; `reynolds` is `Re_MR`, laminar below
2100 where a Newtonian line uses 2300, and `frictionFactorDarcy` is the Darcy factor.  Witnesses:
`tutorials/steady/hydraulics/pipe04_powerlaw_polymer_solution` (Example 3.1),
`pipe05_herschelbulkley_clay_slurry` (Example 3.3).


**A GAS LINE (C506; Theory Guide `sec:pipe-gasline`).**  An ALL-VAPOUR inlet (`V/F = 1`; a feed that
declares `phase gas;` is not flashed) takes the steady, horizontal, constant-area, ISOTHERMAL compressible
equation instead of the old refusal: with `c = P1/rho1` (= `Z R T / M`, `Z` held at its inlet value, from the
package's vapour density), `G = mdot/A` and ONE Darcy `f` (Re = `G D / mu` is the same at every section: the gas
viscosity depends on T only),
`P1^2 - P2^2 = c G^2 [ f L/D + sum K + 2 ln(P1/P2) ]`, solved for `P2` by a bracketed Newton.  The run prints the
exact `P_out`, the MEAN-DENSITY shortcut `P2^2 = P1^2 - c G^2 (f L/D + sum K)` beside it and the difference, the
isothermal Mach numbers, the choking pressure `G sqrt(c)` (where `dP/dL -> infinity`) and `L_max`.  Needs a gas
viscosity: `transport { vapour { viscosity { model Chung; } } }`.  REFUSED by name: a choked inlet
(`P_in <= G sqrt(c)`), a line longer than `L_max` (it prints `L_max`), `dz != 0`, no gas viscosity.  A drop above
40 % of `P_in` raises a `validity` advisory.  **Adiabatic and Joule-Thomson effects are NOT modelled.**  A liquid
and a two-phase inlet keep their paths byte-identical.  Extra KPIs: `gasLine` (1), `massFlux`, `compressibilityZ`,
`velocity_out`, `P_choke`, `L_max`, `machIsothermal_in`, `machIsothermal_out`, `P_out_meanDensity`,
`deltaP_meanDensity`, `meanDensityError_P_out`.  Witness: `tutorials/steady/hydraulics/pipe09_isothermal_gas_line`;
independent hand computation `bin/curate/gasline_reference.py`.  The EduTool `gas-line` ("How far can a gas line go?",
`gui/src/ui/methods/GasLineTool.tsx`) draws the profile, the shortcut's error and the choking limit; its numbers equal the
witness's golden.

**Gas-liquid two-phase flow (Layer 1).**  When the feed flashes two-phase at
`(T,P)` (i.e. `0 < V/F < 1` — the inlet vapour fraction the flowsheet resolves;
a feed that DECLARES a single phase, `phase liquid;` / `phase gas;`, is not
flashed: its regime is the declaration, so a pure liquid on its saturation
curve takes the liquid path whatever the last digits of P),
the pipe AUTOMATICALLY switches to a gas-liquid model.  A single-phase feed uses
the liquid path above, unchanged.  Select the model with an `operation { twoPhase
{ model ...; } }` sub-block (the `model` slot stays the phase-alone friction
factor):
- `LockhartMartinelli` (DEFAULT) — phase-alone gradients → Martinelli `X` →
  Chisholm multiplier `phi_L^2 = 1 + C/X + 1/X^2` (`C` = 20/12/10/5 by tt/vt/tv/vv
  regime) → two-phase `deltaP`; liquid holdup from the Butterworth (1975) fit of
  the Lockhart–Martinelli (1949) void fraction; elevation uses the holdup mixture
  density.
- `homogeneous` — no-slip pseudo-fluid: mixture density `1/(x/rho_G+(1-x)/rho_L)`,
  McAdams viscosity, single-phase Darcy.  Holdup = no-slip void.
- `Friedel` (Layer 2) — Friedel (1979) general multiplier `phi_LO^2` on the total
  mass flux flowing as liquid; needs surface tension (Weber/Froude).
- `BeggsBrill` (Layer 2) — Beggs & Brill (1973): flow-pattern map (segregated /
  intermittent / distributed), holdup per pattern, **inclination** correction, and
  a two-phase friction-factor ratio; needs surface tension.

Needs both phase properties: `rho_G`/`rho_L` from `density()` (idealGas vapour +
Rackett liquid), `mu_L` from the liquid door (`transport { liquid { viscosity { model Vogel; } } }`;
a supercritical trace in the liquid is dropped for the property), `mu_G` from
`transport { vapour { viscosity { model Chung; } } }`.  Friedel/BeggsBrill also need
`transport { interface { surfaceTension { model BrockBird; } } }`.  None of the three is
typed in the pipe (`operation { viscosity }`, `twoPhase { gasViscosity }` and
`twoPhase { surfaceTension }` are refused by name, C421).  Scope: **adiabatic**
(the inlet `vf` is held along the pipe — no flashing in the line).  Extra two-phase KPIs: `vaporFraction`, `quality_mass`, `holdup_liquid`,
`voidFraction`, `X_martinelli`, `phi_L2`, `jG`, `jL`, `rho_G`, `rho_L`, `Re_Ls`,
`Re_Gs`.  Validated framework: Lockhart & Martinelli, Chem. Eng. Prog. 45 (1949)
39 (air-water).  Tutorial: `steady/hydraulics/pipe02_airwater_twophase`.
```
{ name P1;  type pipe;  model Churchill;  in feed;  outputs ( downstream );
  operation {
    geometry { D 0.05 m;  L 10 m;  roughness 4.6e-5 m; }   // horizontal (dz 0)
    twoPhase { model LockhartMartinelli; } // LockhartMartinelli | homogeneous
  }
}
```
GAS / compressible flow is a future extension (rho varies along the pipe).

# choupoBatch (time-dependent)

Common shape:
```
{ name <free>;  type <type>;
  initial   { T <K>; P <Pa>; V <m^3>; totalMoles <kmol>; molarComposition {...} }
  operation { mode isothermal | adiabatic;  T_setpoint <K>;... }
  reaction  / crystallisation / dischargeTo... }
```

`choupoBatch --describe-units` prints what each vessel ACCEPTS -- the same
contract a steady unit declares, and each declaring vessel's section below
carries it, generated.  choupoBatch has no pre-solve pass, so a vessel that
declares one judges its initial holdup in its own `initialise`, before any
vessel takes a step.

### `agitatedVessel`
A stirred vessel whose SHAFT POWER is computed and enters the energy balance (C421 (7), R7-R10;
Theory Guide `sec:agitated-vessel`).  One liquid in, one out, mixed; no reaction.  The power
belongs to the UNIT (not the `stirredTank` sizer, which runs after the pass): it publishes
`W_shaft_kW`, an energy item of kind Work exactly as a pump's (and, as a pump's, BILLED as grid electricity in the utility report, C445), and leaves as heat in the
contents (`thermalMode isothermal`, default: `T_out = T_in`, the jacket's duty `Q_kW = -W` is
published; `adiabatic`: the outlet warms).  Who owns what: the FLUID's flow curve is the property
dictionary's (Newtonian by absence); the impeller's `k_s` (with its stated uncertainty) and `K_p`
(or `Po_t`) are an ASSET record of kind `impeller` (`constant/assets/` or
`data/standards/assets/`); the speed and `D_T` are the unit's.  Metzner-Otto: `gamma_avg = k_s N`
(eq. 8.9); `mu_app` from the door (form 3); `Re = rho N D^2 / mu_app`; laminar `Po Re = K_p`,
`P = K_p mu_app N^2 D^3`; the laminar line ends at the record's `Re_cr` (eq. 8.24); above it the
record's `Po_t` from `Re = 6370 Po_t^-1/3` (eq. 8.8), refused in between.  The printed power
carries `k_s`'s uncertainty and `K_p`'s as `P_low_W .. P_high_W`.  REFUSED BY NAME: a yield stress
(unyielded regions), a shear-thickening curve, a viscoelastic or time-dependent fluid, a
transitional `Re`, a helical-ribbon geometry outside eq. 8.7's data unless
`outsideCorrelationWindow { reason "..."; }`.  `cstr` takes no agitator in this slice.
```
{ name M1;  type agitatedVessel;  in feed;  outputs ( stirred );
  operation {
    vessel   { D_T 2.2 m; }
    impeller { record helicalRibbonEx85;  tipSpeed 1.0 m/s; }   // or N 9.1 rpm;   D defaults to D_T/(1+clearanceRatio)
    thermalMode isothermal;                                      // | adiabatic
  } }
```
KPIs: `W_shaft`, `W_shaft_kW`, `Q_kW` (isothermal), `P_low_W`, `P_high_W`, `Re`, `Po`, `Kp`,
`gamma_avg`, `mu_app`, `N`, `D`, `tipSpeed`, `k_s`, `T_out`, `density`.
Witness: `tutorials/steady/hydraulics/agitation01_helical_ribbon_polymer_melt` (Example 8.5).

### `batchReactor`
Closed vessel, RK4 in time.  `mode isothermal` (T held) or `adiabatic`
(T integrated via Σ rᵢΔH/ΣnᵢCp).  **No vapour is modelled in a liquid vessel**:
at the first step where the liquid would boil at the vessel's P the run
announces `ABOVE ITS BUBBLE POINT` with the time, T and bubble pressure, once,
and goes on (C1067); nothing is said when the package cannot price the bubble
point or the listed components do not fill the declared V.  Single or list of reactions
(`reactions (A B );`).
**Adiabatic energy basis** `operation { mode adiabatic; energy liquidDH | gasConstantV | gasConstantP; }`:
`liquidDH` (default) = sum r V dH(T) over liquid Cp, dH re-read at the vessel's T at every step so H = const on the canonical surface (a restart from a written instant reproduces the uninterrupted run; a declared `dH_rxn` override stays constant); `gasConstantV` = closed rigid ideal gas, dU = 0,
dT/dt = -sum u_i ndot_i / sum n_i Cv_i; **`gasConstantP`** = closed ideal gas at the holdup's FIXED P,
dH = 0, dT/dt = -sum h_i(T) ndot_i / sum n_i Cp_i(T), V = n R T / P at every state (so the holdup
declares NO `V`; a declared one that disagrees is refused; the time directories and the rate-of-production
report carry the V of their own state).  Both gas bases take h_i = `h_pure_ig` on the formation datum and
need `idealGasHeatCapacity` + `standardThermochemistry`.  The campaign energy ledger names a gap for
adiabatic vessels.  Theory Guide
`sec:batch-gas-constp`; example `ignition03_h2air_constp` (constant-P ignition is slower and cooler than
`ignition01_h2o2`'s constant-V one; witnessed against Cantera's IdealGasConstPressureReactor to 1 mK).
`kinetics { type ... }`: `Arrhenius` · `modifiedArrhenius` · `thirdBody` · `falloff` · `plog`
(the CHEMKIN gas forms; a species on both sides as `order` + `orderRev`, a single collider as `thirdBody { AR 1; }
defaultEfficiency 0;`, SRI as `sri ( a b c [d e] );`, FORD orders as declared `order`s on an irreversible reaction --
Theory Guide `sec:chemkin-forms`; `plog` -- the CHEMKIN-II pressure table, ln k linear in ln P, clamped at the ends, same-P lines summed -- reads P = nRT/V and is accepted with `energy gasConstantV` (the rising pressure) or `gasConstantP` (the fixed P), refused by name in a liquid vessel; Theory Guide `sec:plog-rate`) · **`LHHW`** — the SAME shared `RateLaw` the steady `cstr`/`pfr`
evaluate, so a batch vessel and a continuous one cannot disagree about what an
adsorption denominator means.  With `basis activity` it needs an activity model.
`operation { catalystLoading <kg/m^3>; }` turns per-gram rate constants volumetric
(with c in kmol/m³ the factor IS the loading: mol/(g·s)·kg/m³ = kmol/(m³·s)).
Example: `batch07_lhhw_methylAcetate` (Pöpken 2000 Eq 16 on UNIQUAC activities;
X → 76.6 %, the activity equilibrium the steady CSTR also reaches).

**`integrator seulex;`** (batchReactor, BatchAdsorber; the fixed bed and `sensitivity` refuse it by name): the extrapolated linearly-implicit Euler method of Hairer & Wanner (1996, IV.9), variable order 1-12, the default of OpenFOAM's chemistry (Theory Guide `sec:seulex`, `src/solver/ODE/Seulex.cpp`).  It reads the same analytic Jacobian (dense or sparse, audited) and positivity guard as the Rosenbrock integrators, but tolerates an OLD Jacobian: a convergence monitor theta rebuilds it only when it has aged (threshold min(1e-4, rtol) as in Hairer's seulex.f; on chemistry that is nearly every step, on a linear problem once), where Rodas4 builds one per step; W = I - h_j J is factored once per extrapolation column and step.  Measured (nox03, 235 reactions): at step-end accuracy 4e-7 it is 4.5x cheaper (CPU) than Rodas4, at 4e-5 1.4x, at rtol 1e-6 it is 300x less accurate; on nox02 (17 vessels) 1.7-3.9x cheaper, on ignition01 equal; the rows the driver writes BETWEEN steps come from seulex's own dense output, the polynomial through the sub-steps of the step (Hairer & Wanner IV.9; Rodas4 and Rosenbrock23 likewise use their stage polynomials, RK4 and EulerSI the cubic Hermite), grid error on nox03 2.4e-4 at rtol 1e-8.  `CHOUPO_ODE_STATS=1` prints steps, Jacobians, factorisations, right-hand sides and their timers.  Cases: `nox03_millerbowman_large_seulex`, `ignition01_h2o2_seulex`; gate `check_seulex`.  Missing: error control of the dense output, order carried across output intervals, factor reuse when H repeats.

**Jacobian of the stiff integrators** `solver { integrator Rosenbrock23 | Rodas4; jacobian analytic | finiteDifference; }`.
Absent `jacobian`: ANALYTIC when every reaction's law has a derivative (the vessel's `Arrhenius`,
`modifiedArrhenius`, `thirdBody`, `falloff`, and the factory's `plog`/ElementaryRate words), else the
finite difference (a vessel with an `LHHW`, `type expression`, explicit `A_rev`/`Ea_rev` or case law).
The analytic matrix is complete in closed form: species columns from the rate laws, the T column from
dk/dT (every Arrhenius leg, Troe with F_cent(T), PLOG between and clamped), d ln Kc/dT = sum nu h/(RT^2)
- sum nu/T, the energy row by the chain rule (only the heat capacity's slope dCp/dT is a central
difference of the record's law); every energy basis, `gasConstantP` included (V = nRT/P makes a
rank-one term).  It is AUDITED against a central difference at analytic Jacobians 1, 2, 4, 8, ...
and a column above 1e-4 of its scale refuses the run; the first audit line says whether it is
the default.  `jacobian analytic;` forces it beside a law without a derivative, whose columns are a
forward difference of that reaction alone (announced once by name); `jacobian finiteDifference;`
selects the integrator's dense difference.  Declared `analytic` beside `integrator RK4`/`EulerSI`,
or on a fixed-step run left on the default RK4, is refused by name.  Theory Guide
`sec:batch-analytic-jacobian`; gate `bin/curate/check_kinetics_jacobian.py`.
**`denseOutput integrator | hermite`** (same block, default `integrator`; C473 h, Theory Guide `sec:batch-dense-output`): how the rows BETWEEN two accepted steps are written in an adaptive free-stepping `choupoBatch` run.  `integrator` takes the integrator's own dense output (Rodas4: Hairer & Wanner's stage cubic; Rosenbrock23: Shampine & Reichelt's `ntrp23s`; seulex: the extrapolated polynomial through its sub-steps; RK4 and EulerSI have none and keep the cubic Hermite); `hermite` forces the driver's cubic Hermite of the step's ends and slopes, the interpolant of every integrator before 2026-11-22, and the run says so.  On a stiff network the Hermite multiplies the end-state difference of a trace radical by lambda*h (nox03 under seulex, 1 ms grid: 4e-2 of a column maximum against 6.8e-5), so the pair is a lesson in what an interpolant can do.  Anything else is refused by name.

**`vessels independent | coupled`** (same block, default `independent`; C473 g, Theory Guide `sec:batch-vessels-separate`): a `choupoBatch` run of two or more closed `batchReactor` vessels with no `dischargeTo`, no recipe event, no condition and no cycle integrates EACH VESSEL ON ITS OWN STEP (own integrator, step history, Jacobian audit and LU) and spreads them over `solver { threads N; }` (default allowed CPUs - 2; `CHOUPO_THREADS` caps it); the results are the same bits at any thread count (standard output and error too).  The run prints `N independent vessels integrated separately (each its own step)`; a declared `vessels` key that has no effect, and vessels that declare different `threads` (the largest is used), are announced; a failing vessel is written up to the last time every vessel passed, then its error (the first in time) is raised.  `vessels coupled;` (or a recipe event) keeps the historic single-step sweep of the block-diagonal W, announced `N vessels integrated TOGETHER`.  nox02 is the witness.  Measured wall of the integration and the comparison with Cantera: `docs/reviews/2026-11-22-fair-timing/README.md`.

**`linearSolver dense | sparse | auto`** (same block, default `auto`): how W = I - h d J is factored.
`sparse` = the in-house SparseLU on the mechanism's pattern (minimum-degree ordering and symbolic
factorisation once, a left-looking numeric factorisation on diagonal pivots with row
equilibration every step, each factor accepted on its backward error (<= 1e-12 on W x = 1) or
refactored dense, counted at verbosity 4; a constant-P gas's rank-one term by Sherman-Morrison); in a run of several vessels W is factored on the union of their patterns (`dense` on any vessel wins), and the adaptive sweep steps the declared `integrator Rosenbrock23 | Rodas4` (two vessels declaring different ones are refused); it needs the analytic
Jacobian and is refused by name beside the finite difference.  `auto` = sparse from 100 packed
rows (the break-even measured on synthetic networks; on AramcoMech 1.3, 254 rows, the sparse factor
costs 7.3x fewer multiply-adds and 5.8x less linear-algebra time), dense below, so every small
tutorial is unchanged.  An adaptive sweep factors
sparse only when the vessel is its one unit.  Sparse and dense agree to round-off (1.4e-11 on
the combustion tutorials).  Theory Guide `sec:sparse-lu`.

**Rates of production (opt-in, the glass box of a mechanism).**  A block on the
unit, beside `operation` and `solver`:
```
rateOfProduction { times ( 3.0e-6 7.0e-6 1.5e-5 ); top 5; }
```
At the first committed step that reaches each time (the run prints requested and
reached) it prints, per species, the net rate, the gross production and
consumption, and the `top` reactions on each side with their share, where
`c_ij = nu_ij r_j V` [kmol/s] is what reaction j does to species i and
`r_j` is the very rate the integrator uses (third body, fall-off, reverse leg
included).  The whole matrix goes to `rateOfProduction.csv` in the case directory
(`t_s, species, reaction, nu, rate_kmol_m3_s, contribution_kmol_s`, plus a `NET`
row and the integrator's own `DNDT_ODE` row per species: sum_j c_ij = dn_i/dt).
A time outside `[startTime, endTime]` and an unknown key are refused by name;
absent, nothing changes.  Witness `ignition01_h2o2_rop`
(`bin/curate/check_rate_of_production.py`); Theory Guide, "Rates of production
of a reaction mechanism".

**Element path flux (`pathFlux`, phase 2, same block).**
```
rateOfProduction { times ( 3.0e-6 7.0e-6 1.5e-5 ); top 5; pathFlux ( H O ); }
```
At each reported instant, for each listed element and reaction, the atoms of the
element go from each reactant A to each product B at
`f_AB = |r_j| V (nu' a)_A (nu'' a)_B / N_ej` [kmol atoms/s], `N_ej` the atoms of the
element on one side of the step; a reverse-dominated step (`r_j < 0`) runs from
products to reactants.  Summed over reactions and netted per pair, the run prints
per element the `top` largest net paths (from -> to, value, share of the element's
throughput, leading reaction), appends `pathFlux.csv` (`t_s, element, from, to,
reaction, flux_kmol_atoms_s`; per-reaction rows plus a `NET` row per pair) and writes
`pathFlux_<element>_<t>.dot` (Graphviz, plain text, `dot -Tpng` renders it).  The
split is read from the stoichiometry entries: `nu < 0` reactant, `nu > 0` product; a
species on both sides of one step must be listed as two entries (one entry carries
only its net).  Refused by name: an element in no species, an entry with `nu = 0`, a
species with no elemental composition, a step that does not conserve the element.
Identity held by the gate: atoms in minus atoms out of species i = a_ei * net_i.
Theory Guide `sec:path-flux`.

**`tauIgnition` (KPI, C477, Theory Guide `sec:ignition-delay-dense`).**  An adiabatic
`batchReactor` whose T rose by more than 200 K publishes `tauIgnition` [s], the time
of the steepest rise of T, evaluated on the integrator's dense output (step ends and
8 samples per accepted step), not on the write grid; the run prints it and says so.
Published only on the free-stepping adaptive path (nox03); the fixed-step and
write-grid-bounded runs keep the printed write-grid value and publish nothing.  A
view marks it with `markers ( { label "ignition delay"; unitOp vessel; key tauIgnition; } )`.
Not the `sens_tau0` of `sensitivity` (time T first exceeds T0 + rise).

**`routeIntegral` (batchReactor, C477, Theory Guide `sec:route-integrals`).**  Where a
product comes from, by DECLARED sets of reactions:
```
routeIntegral
{
    species NO;
    routes { thermal ( A232 A233 A234 ); nitrousOxide ( A197 A202 A207 ); }
}
```
Per route the net production of the species, `integral nu_s r_j V dt` summed over the
listed reactions (net: what they destroy counts), by Simpson on the dense output; the
reactions in no route are `other`.  Trajectory columns `<unit>.cum<species>_<route>`,
`..._other`, `..._total` [kmol] (a view column `cumNO_thermal`), KPIs `cum..._final` and
`cum<species>_closure_kmol` (routes against the inventory's own change).  A route is a
reaction class, not a traced atom path.  Refused by name: an unknown key, a label that is
no reaction of the vessel or has none of the species, a reaction in two routes, `other`/`total`
as a route name, a fixed-step, write-grid-bounded or per-vessel (two or more vessels) run.
Witness `nox03_millerbowman_large`.

**Ignition-delay sensitivity (opt-in, brute force, `sensitivity { }`).**  Which
reaction governs an ignition?  A block on an adiabatic `batchReactor` with a
Rosenbrock23 / Rodas4 integrator:
```
sensitivity { response tauIgnition; factor 1.1; reactions all; top 6; rise 400; }
```
`reactions` is `all` or a list of the vessel's reaction names; `rise` [K] defaults to
400, `top` to 10, `factor` to 1.1 (must be > 1).  The engine integrates the vessel
from its initial state N + 1 times (base, then once per reaction with its NET rate
multiplied by `factor`: forward and reverse together, so K_c and the final
equilibrium are unchanged; the same as Cantera's `set_multiplier`) and prints a table
sorted by |S|: `S_j = d ln tau / d ln k_j = (ln tau_j - ln tau_0) / ln factor`, with
tau = the time T first exceeds T0 + rise, linearly interpolated between the two
accepted integrator states that bracket it (NOT the write-grid maximum of dT/dt).
S < 0 means a faster reaction shortens the delay.  Files and KPIs: `sensitivity.csv`
(`reaction,S,tau_s,tau0_s,factor,T_end_K,T_end0_K`, every reaction) and
`sens_tau0`, `sens_S_<reaction>` for the top N.  Refused by name: an unknown key,
`factor <= 1`, a reaction name the vessel lacks, a non-adiabatic vessel, RK4 or
another integrator, a base run that never reaches T0 + rise by `endTime`.  Cost: N + 1
integrations (about 7 s for 21 reactions).  **Threads**: the N perturbed integrations run side by
side on `solver { threads N; }` threads (default: allowed CPUs - 2, at least 1; the environment's
`CHOUPO_THREADS` caps it); the base run goes first and alone; each worker keeps its multiplier in
thread-local storage, so `sensitivity.csv` is the same bytes on any thread count (gate arm (c));
the run prints how many threads it used.  The browser build runs them serially.  Measured on 4
cores: ignition04 1.81x / 2.17x / 3.05x on 2 / 3 / 4 threads; AramcoMech with 7 reactions perturbed
1.74x / 2.25x on 2 / 3 (the serial base run bounds the gain).
Absent the block nothing changes.
Witness `ignition04_h2air_sensitivity`, checked against Cantera 3.2.0 to 2e-5 in S
and held by `bin/curate/check_ignition_sensitivity.py`; Theory Guide
`sec:ignition-sensitivity`.  Not available: sensitivity of another response,
adjoint or direct methods.

**Analytic kinetics Jacobian (opt-in, `solver { jacobian analytic; }`).**
```
solver { integrator Rosenbrock23; jacobian analytic; }   // or Rodas4
```
The stiff Rosenbrock integrators then build `W = I - h d J` from the rate laws'
own derivatives instead of differencing every state column (N + 1 right-hand
sides per Jacobian): species columns `dn_i'/dn_k = sum_j nu_ij dr_j/dc_k`
(mass action by the product of the other factors; third body `k0 eff_k`;
Lindemann exactly; Troe by one central difference in [M]; the reverse leg with
`Kc` once per reaction; LHHW / `expression` laws by a per-reaction difference over
every species), the energy row by the chain rule (`gasConstantV` and `liquidDH`),
the T column by ONE difference (zero, and free, when isothermal).  Words:
`finiteDifference` (default) | `analytic`; anything else is refused by name, as
is `analytic` beside an explicit `RK4`/`EulerSI` or on a fixed-step run whose
integrator is the default RK4.  Under `timeStepping adaptive;` the sweep uses it
when every ODE unit supplies one.  AUDITED: at analytic Jacobians 1, 2, 4, 8, ...
it is compared with a central difference (on row sizes max(|n_k|, 1e-2 of the
inventory)) and a column off by more than 1e-4 of its scale refuses the run,
naming row and column; the audits print as `[jacobian] ... AUDITED` (the first at
verbosity 1, all at 3), and solver verbosity 4 prints the right-hand-side count.
Same answer, fewer evaluations: `ignition01_h2o2_jac` 8252 right-hand sides
against 27668 for `ignition01_h2o2`, KPIs equal to 6e-12.  Gate
`bin/curate/check_kinetics_jacobian.py`; Theory Guide
`sec:batch-analytic-jacobian`.

### `fixedBedAdsorber`
One-dimensional isothermal adsorption with conservative finite volumes,
axial dispersion and declared LDF kinetics.  `flowModel ergun` activates the
A4 continuity contract: every gas component is an ODE state,
`P_j = R T sum(c_ij)`, and signed superficial velocity is solved at each face
from Ergun.  It requires `dParticle` (and optional `sphericity`) in the
adsorbent identity, gas viscosity from the thermo transport model (taken at
the face's own temperature when `energyBalance` is thermal, at `T` otherwise),
and a declared downstream `P_out`.  The announced thermal-wave velocity
`u_th` is that of the loaded bed (the adsorbed phase's heat capacity is in the
denominator).  A loading written with a unit (`initialLoading`, `q_max`) is
converted: `5 mol/kg` equals a bare `5`; `H_298` takes a bare number only.
```
operation {
  adsorbent zeolite13X_A4; flowModel ergun;
  L 0.5 m; area 0.01 m2; eps 0.4; u 0.05 m/s;
  T 298.15 K; P 1 bar; P_out 1 bar;
  Dax [0 2 -1 0 0] 1e-4; nCells 25;
  feed { molarComposition { CO2 0.15; He 0.85; } }
  initial { molarComposition { He 1.0; } }
  kLDF { basis solidFilm; scope "declared pellet"; source "cited or assumed";
         k { CO2 [0 0 -1 0 0] 0.05; } }
}
```
`convectionScheme upwind | vanLeer;` (in `operation`, beside `nCells`) picks
the face value of the convective flux; absent, the stated default is
`vanLeer`, and the run says so.  `upwind` is first order and adds a
numerical dispersion `v dz/2` (v = u/eps) to `D_L = Dax/eps`.  `Dax` is on the BED (superficial) basis, `Dax = eps D_L`: a textbook interstitial D_L (Edwards-Richardson, Wakao-Funazkri) goes in as `eps D_L`, never as `Dax` itself (pasting it overstates the dispersion by 1/eps); every run
announces it (header, advisory, KPIs `D_numerical`,
`numerical_dispersion_ratio`, `nCells_numerical_ratio_0p1`; the ratio falls
under 0.1 only for nCells > 5 Pe).  `vanLeer` is a MUSCL face value with the
van Leer limiter: no `v dz/2` term, bounded (no over- or undershoot), second
order where smooth; its declared Jacobian gathers two cells per block, and
explicit RK4 is bounded by `6 u_i/dz` instead of `2 u_i/dz`.
`schemeDiagnostics true;` adds the outlet moments (`outlet_m0_<i>`,
`outlet_mean_<i>`, `outlet_variance_<i>`) and the field extremes
(`c_max_over_feed_<i>`, `c_min_<i>`, `q_max_over_qstar_feed_<i>`, `q_min_<i>`).
Witness: `batch29_pulse_two_schemes` (a linear pulse, both schemes, against
the closed-form moments); Theory Guide, section "The convection scheme and its
numerical dispersion".

The field along the bed is `<t>/<unit>.profile`, one file per bed in every
`<t>/` the run writes, the last instant included, plus `0/<unit>.profile` at
the start: one row per cell, columns `z` (cell center, m), `P` (ergun, Pa),
`c_<i>` (mol/m3), `q_<i>` (mol/kg), `T` (thermal, K).  Its last `c_<i>` is
`c_out_<i>` and its mean `q_<i>` is `qbar_<i>` of the `trajectory.csv` row at
that time.  `solutionControl { interval T; }` in controlDict (a whole multiple
of `writeInterval`) sets how many there are, at most 100 by default;
`solutionControl { write false; }` writes none.  It is a result, not restart
state: a bed's `<t>/` renamed `0/` is refused.

`transportCorrelations { }` (in `operation`; DEV.md 4c C450) answers "where
would `Dax`, `k_f` and `k_LDF` come from?" from the literature, evaluated at
the FEED state (T, P, feed composition, superficial u; Re = rho u dp / mu with
dp from the adsorbent identity, so the packed sample's `dParticle` is needed;
mu from the thermo's gas viscosity or `operation.muGas`; Sc from the carrier
pair's Fuller diffusivity or a declared `Dm`):
```
transportCorrelations {
  dispersion { model EdwardsRichardson; species CO2; }  // fills Dax ONLY if Dax is absent
  film       { model WakaoFunazkri; }                   // or WilsonGeankoplis, or `none`
  series { CO2 { scope "..."; source "..."; epsP 0.35; tauP 3;
                 micropore { DcOverRc2 1e-3; } } }      // fills kLDF.k.CO2 ONLY if absent
  Dm { CO2 [0 2 -1 0 0] 1.6e-5; }                       // else Fuller vs the inert carrier
  compare true;                                         // default: publish EVERY model
}
```
Dispersion models: `WakaoFunazkri` (eq 2), `EdwardsRichardson` (gas, eq 17),
`ChungWen` (liquids, eqs 15-16), `Gunn` (eq 1 + eq 3, spheres); film models:
`WakaoFunazkri` (eq 12), `WilsonGeankoplis` (liquids, eqs 8-9); the series is
Ruthven 1984 eq 8.41 (`1/k = K Rp/(3kf) + K Rp^2/(15 epsP Dp) + rc^2/(15 Dc)`,
`K = epsP + rho_p q*/c` at the feed, `Dp = Dm/tauP`, Glueckauf's 15 in the
internal terms).  A declared `Dax` or `kLDF.k.<sp>` always WINS: the estimate
is announced and published beside it (KPIs `corr_Dax_<Model>`,
`corr_Dax_inWindow_<Model>`, `corr_Dax_declared`, `corr_Dax_used`,
`corr_kf_<sp>_<Model>`, `corr_Sh_<sp>_<Model>`, `corr_kLDF_series_<sp>`,
`corr_kLDF_share_film|macropore|micropore_<sp>`, `corr_K_<sp>`, `corr_Re`,
`corr_Sc_<sp>`, `corr_anchor_dev_*`).  An estimate outside the author's window
(or a liquid correlation asked about this gas bed) is ANNOUNCED with the
reason, not refused.  The basis is stated in the run: `Dax = eps D_L`, the
correlations' interstitial `D_L` is converted.  A `series` entry needs a
`film` model (a missing film resistance is never dropped silently: use
`film { model none; }`) and carries a `scope` and a `source` like `kLDF`.
Witness: `batch30_bed_correlations`; gate `check_bed_correlations`; Theory
Guide, section "Where Dax, k_f and k_LDF come from".

Per species the bed publishes its ledger closure `mass_closure_<i>`
(`|M_in + hold0 - holdup - M_out| / (M_in + hold0)`; the trajectory column
`model_closure_<i>`) only for a species IN PLAY (fed now or ever, or present
in the initial gas or loading) whose scale is not zero.  A component the case neither feeds nor holds
has the exact answer zero: its rows are held at exactly zero after every
accepted step (announced once), it publishes `mass_residual_<i>_mol` instead
of a ratio, and its trajectory cell is empty -- no ratio where there is no
scale.  A recipe `feed.<i>` that feeds it later releases it from that
instant on.

`constantVelocity` remains an explicit A3 teaching/compatibility mode and
announces its carrier-fabrication residual.  Examples: `batch16_ergun_profile`
(closed-form pressure profile), `batch17_dilute_ergun_limit`, and
`batch18_ergun_conservation`.

Integration (`timeStepping adaptive;`) is the unit's own Rosenbrock23,
configured in a per-unit `solver {}` block:
```
solver { samplingInterval 0.5; rtol 1e-6; jacobian blockTridiagonal; }
```
`jacobian blockTridiagonal` (the stated default) declares the bed's
structure -- one block per cell, the ledger rows as a border -- so the
Jacobian costs 3*nv evaluations instead of one per state row; the run
AUDITS that declaration on its first step and prints `Jacobian structure
VERIFIED`.  `jacobian dense;` integrates the same problem dense (to compare;
it is many times slower on a 100-cell bed).

### `batchStill`
Rayleigh batch distillation; constant offtake `F_vap` per step;
bubble-T re-solved each step.  Optional `dischargeTo  receiver;`
routes condensed vapour to a `batchAccumulator`.

`model rectifier;` adds the classical batch rectification: `nStages`
ideal stages above the pot + a total condenser at constant reflux.
`F_vap` then means the internal BOILUP `V`; the product is
`D = V/(R+1)` and the pot loses `D·x_D(t)` only, with `x_D` solved
each instant from the quasi-steady cascade (announced on failure).
Trajectory gains `xD_<comp>`, `R`, `D` columns; the receiver
accumulates the run-average distillate (a different composition from
the instantaneous `x_D` -- both are visible on purpose).

```
{ name still;  type batchStill;  model rectifier;
  dischargeTo receiver;
  initial   { T 365 K; P 1.013 bar; totalMoles 1e-3;
              molarComposition { benzene 0.5; toluene 0.5; } }
  operation { P 1.013 bar;  F_vap 1.5e-6;      // boilup V, kmol/s
              nStages 3;  refluxPolicy constantReflux;  refluxRatio 3.0; } }
```
`refluxPolicy constantComposition;` holds a light-key purity instead:
`lightKey benzene; x_D_target 0.93; refluxMax 8; onRefluxLimit
stopDistillation;` (XOR with `refluxRatio`).  R(t) is solved each step
by a bracketed search over [0, refluxMax] on a feasibility map;
distinct refusals for a target below the R=0 floor, unreachable at
refluxMax (azeotrope barrier included), or a non-monotone x_D(R).  At
the ceiling the run announces stopDistillation: D = 0, inventory
freezes, `refluxLimitReached` appears in trajectory + KPIs.  With
`nStages 0` and `refluxRatio 0` the model reproduces plain Rayleigh
exactly.

### `batchAccumulator`
Passive receiver vessel (a "tank with no chemistry").  Step is a
no-op; only changes by being charged.

### `batchCrystalliser`
Closed vessel with supersaturated charge → desupersaturation curve.
RK4 on packed `(μ0, μ1, μ2, μ3, n_solute)` with the same kinetics
library (`constant/crystallisation`) the steady MSMPR uses.

```
{ name cryst;  type batchCrystalliser;
  initial { T 293.15 K; P 1.013 bar; V 1.3; totalMoles 31.4;
            molarComposition { water 0.8838; sucrose 0.1162; } }
  crystallisation  sugarBatchKinetics;
}
```

<!-- BEGIN GENERATED unit-acceptance batchCrystalliser -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `batchCrystalliser` accepts** (generated from `choupoBatch --describe-units`; judged on the vessel's initial holdup, in its initialise -- choupoBatch has no pre-solve pass):

* **Models:**
  * Every component the stream carries.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed failing `crystallisableSolute` -- A crystalliser needs a solute whose saturation the package can compute: the package's electrolyte salt, or a component with a `solubility {}` curve.
  * A feed failing `volatileCarrier` -- The saturation is a solute mass per mass of a SOLVENT, a volatile carrier (water, an alcohol).
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance batchCrystalliser -->

### `convectiveDryer`
A CONTINUOUS convective dryer: a wet sorbing solid (a component with a
`sorption {}` isotherm in `s[]`, its moisture as liquid) and a hot-air
stream meet over a declared gas–solid contact `area`, `flow cocurrent`,
`flow countercurrent` or `flow crossflow`.  Along the area the solid dries at the local rate
`R = R_c f(Φ)` of its characteristic drying curve (`dryingCurve {}`, as in
`batchDryer`; absent = linear), with `R_c = k_Y (Y_sat(T_wb) − Y)` and
`X_eq` (GAB) read at the LOCAL air, which cools and humidifies as it goes.
The air's humidity and temperature are algebraic in the solid's moisture
(water and enthalpy balances on the package's own formation surface), so
the unit's first law closes by construction and is published as
`energyResidual_kW`; counter-current shoots on the outlet moisture.  The
air inlet must declare `phase gas;` (refused otherwise — an undeclared
phase is priced as a liquid).  Announced hypotheses: the solid sits at the
local wet bulb in both periods (its falling-rate warm-up is not modelled),
Lewis = 1, one `k_Y`, no axial mixing, no re-wetting, adiabatic.

```
{ name dryer;  type convectiveDryer;
  inputs  ( wetSolid  hotAir );  outputs ( drySolid  humidExhaust );
  operation
  {
      flow              countercurrent;        // or cocurrent | crossflow
      // drivingForce   logMean;             // crossflow only: logMean (default) | inlet
      area              300 m2;                // gas-solid contact area
      k_Y               [1 -2 -1 0 0] 0.05;    // kg/(m2 s) per (kg/kg)
      criticalMoisture  0.12;                  // kg/kg dry solid -- MEASURED
      dryingCurve { shape power; exponent 1.5; source "..."; }   // optional
      nSteps            100;                   // optional (default 100, announced)
  }
}
```
KPIs: `X_initial`, `X_final`, `X_equilibrium_inlet_air`, `X_critical`,
`water_removed_kg_s`, `T_air_out`, `T_solid_out`, `Y_air_in`, `Y_air_out`,
`energyResidual_kW`, `position_critical`; profile along `position` (area
fraction).  Witnesses on the SAME feed and air: `convDryer01_sugar_curve` (co- beside
counter-current, each on half the feed), `convDryer02_sugar_countercurrent`
and `convDryer03_sugar_crossflow` (one dryer each on that half; gates
`check_convective_dryer`, `check_dryer_arrangements`).
**`flow crossflow`** (Mujumdar 2006 s.3.6.2.3.1, Eq. 3.66-3.78): solid in plug
flow, EVERY length element fed with the inlet air (uniform, Eq. 3.76), the
exhaust the mix of the elements; the rate depends on `X` alone, the solid sits
at the inlet air's wet bulb.  `drivingForce logMean` (default, Eq. 3.73) or
`inlet` (Eq. 3.72).  Refused by name: `recirculation`, `axialDispersion`, a
two-dimensional bed, a non-`uniform` `airDistribution`, an element whose air
would saturate.  Theory: `sec:dryer-flow-arrangements`.

### `batchDryer`
A tray of wet solid losing its moisture into air of DECLARED, CONSTANT
condition (the air is an environment, not a ledgered stream).  State:
`X = m_moisture / m_drySolid`.  Above the critical moisture the wetted
surface sits at the air's wet-bulb temperature and the flux is gas-film
controlled, `R_c = k_Y (Y_sat(T_wb) − Y)`; below it the flux follows the
material's CHARACTERISTIC DRYING CURVE (van Meel 1958), `R = R_c f(Φ)`,
`Φ = (X − X_eq)/(X_c − X_eq)`, declared in `operation.dryingCurve {}` as
`shape linear;` (`f = Φ`, the default when the block is absent — announced
at run time as a modelling CHOICE), `shape power; exponent n;` (`f = Φⁿ`)
or `shape table; phi ( 0 … 1 ); f ( 0 … 1 );` (a measured curve from
(0, 0) to (1, 1), f non-decreasing, interpolated linearly).  A `power` or
`table` curve is a claim about the material and must declare
`source "…";` (a hypothetical teaching curve says so).  `X_eq` is the GAB
equilibrium moisture at the air's water activity, read from the solid
component's `sorption {}` record (a solid without one is refused by name);
`criticalMoisture` must lie above it or the falling-rate law has no domain.
The evaporated water leaves the campaign across the air boundary and is
reported as the unit's declared material residual; the latent heat is
published as `latentDuty_kW` while the energy ledger refuses to claim a
verdict (the heat is the air's, from outside the campaign).

```
{ name dryer;  type batchDryer;
  operation
  {
      area              0.5 m2;                // exposed tray surface
      k_Y               [1 -2 -1 0 0] 0.05;    // kg/(m2 s) per (kg/kg) -- equipment data
      criticalMoisture  0.12;                  // kg/kg dry solid -- MEASURED
      air { T 333.15 K;  Y 0.010;  carrier N2; }   // declared, constant
      dryingCurve                              // optional; absent = linear
      {
          shape     power;                     // linear | power | table
          exponent  2;                         // power: f = Phi^n
          source    "hypothetical teaching curve -- not a measured material";
      }
  }
}
```
**The solid's temperature** (opt-in, C512, Theory Guide `sec:batch-dryer-solid-T`):
`solidTemperature held;` (default, byte-identical) keeps the surface at the wet
bulb for the whole run; `solidTemperature integrated;` keeps it there while
`X > X_c` and then integrates one lumped temperature for the solid and its water,
`C(X) dT_s/dt = h A (T_air − T_s) − R A λ(T_s)`, `C = m_s (cp_s + X cp_w)`,
`h = k_Y (cp_c + Y cp_v)` (Chilton-Colburn at Lewis = 1, the wet bulb's own
relation, so the temperature leaves the wet bulb continuously at `X_c`).  `R`
is the drying curve and does not read `T_s`; the solid has no internal
gradient; `X → X_eq` gives `T_s → T_air`.  Needs the solid's
`solidHeatCapacity {}` and the moisture's `liquidHeatCapacity {}` (refused by
name otherwise).  Adds the KPIs `T_solid_final`, `h_conv`,
`solidEnergy_conv_kJ`, `solidEnergy_out_kJ`, `solidEnergy_stored_kJ`,
`solidEnergy_closure_rel` (the unit's heat balance closes: heat in − heat out
with the vapour = sensible storage) and the trajectory column `dryer.T_solid_K`.

The EduTool `drying-balance` (the Drying family's first chapter since C674, Theory Guide
`sec:drying-balance`) starts at the wet solid: water to remove `m_s (X_in − X_out)`, the heat it takes,
and a dryer classified by heat supply and vapour destination. Its convective route is a live run of
`steady/drying/solidDryer01_sugar` (kpis `X_initial`, `X_final`, `water_removed`, `drySolid_flow`,
`T_out`, `T_wetbulb`); its contact route under vacuum is a balance of the page, because the engine
has no contact or vacuum dryer (C664).

The EduTool `equilibrium-moisture` (the Drying family's Equilibrium chapter, Theory Guide
`sec:drying-two-rooms`) runs this unit twice, the air's `Y` moved, and reads `R_constant`
(`R_c = k_Y (Y_sat(T_wb) − Y)`), `X_equilibrium` (the floor at the air's water activity) and
`t_critical`.

KPIs: `X_initial`, `X_critical`, `X_equilibrium`, `X_final`, `T_wb`,
`R_constant`, `latentDuty_kW`, `latentEnergy_kJ`.  Witnesses:
`tutorials/batch/drying/dryer01_sucrose_tray` (the linear curve, hand
estimate in its header) and
`tutorials/batch/drying/dryer02_characteristic_curves` (one tray, four
curve shapes; gate `check_drying_curve`),
`tutorials/batch/drying/dryer03_solid_temperature` (dryer01 with the solid's
temperature integrated: 300.52 K to 331.78 K, the ledger closing to 1e-9, a
hand and an independent integration in its header).

### `batchDiafilter`
A stirred RETENTATE vessel behind a membrane — the batch half of the
pressure-driven separation the steady `spiralWoundModule` solves.  It adds
no architecture: it asks the same `TransportModel::localFluxes` (the law
comes through the factory: `solutionDiffusion`, `DSPM-DE` and
`constantRejection` have shipped witnesses or gates, `SDEM` was run on a
probe and has no batch case -- with the same `membrane` asset
record, the same `osmotic {}` and `polarisation {}` blocks) once per instant
instead of once per channel node.
Well mixed, so one bulk composition.  Three liquids, each priced by the
package at its OWN composition and all at `P_feed`: the retentate as it is
now, the permeate, the make-up (pure solvent).  The solvent that left is
make-up minus what the vessel gained, so mass closes as an identity.  Two
modes, one line apart: `concentration` (no make-up: the vessel shrinks,
solutes concentrate) and `constantVolume` (make-up at the permeate's
VOLUMETRIC rate, `Q_d = Q_p`: solutes wash out; the level drifts only by a
volume of mixing, published as `V_drift_rel`).  The mode is only where the run
STARTS: a recipe changes the make-up ratio `Q_d/Q_p` while the vessel filters,
so ONE run concentrates and then washes:

```
recipe
(
    { time 18487; action setParameter; unit retentate; key diafiltrateRatio; value 1; }
);
```

`diafiltrateRatio` takes any value from 0 (concentration) to 1 (constant
volume); above 1, `key mode` and any other key are refused by name.  A run of
more than one ARC (a stretch at one ratio, no transfer) also publishes, per arc
`k`: `arc<k>_tStart_s`, `_tEnd_s`, `_diafiltrateRatio`, `_V_initial_m3`,
`_V_final_m3`, `_V_permeated_m3`, `_diavolumes`, `_m_permeated_kg`,
`_m_diafiltrate_kg`, `_J_w_mean_LMH`, `_R_avg_<s>`, `_recovery_<s>`,
`_washoutIdeal_<s>` (and `_V_drift_rel` at ratio 1).
The vessel is open in BOTH directions, so the make-up enters the campaign
ledger under its own kind word `externalIntake` (never as a re-declared
feed).  Initial holdup comes from `0/internalStates/<unit>` (a `holdup {}`
block) — an inline `initial {}` is refused.

```
{ name retentate;  type batchDiafilter;
  operation
  {
      membrane     NF270;               // the curated asset record
      transport    solutionDiffusion;   // or DSPM-DE, SDEM, ...
      mode         constantVolume;      // or concentration
      area         5.0;                 // m2
      P_feed       10 bar;  P_permeate 0 bar;
                                        // no `rho` here (REFUSED by name): the density
                                        // comes from thermoPhysPropDict
      k_film       1.0e-4 m/s;          // DECLARED: no correlation is invented
      osmotic { model vanHoff; }        // or pitzer
      fouling                           // OPTIONAL -- absent = no fouling, byte-identical run
      {
          law     cake;                 // or intermediate; standard/complete REFUSE by name
          k       4.0e11;               // s.Pa/m2 per (m3/m2) -- equipment-and-feed data
          reason  "why this blocking law describes this feed";   // REQUIRED
      }
  }
}
```
**The lesson is the point.**  The hand derivation of constant-volume
diafiltration, `c/c0 = exp(−(1−R)·N)` with `N = ∫Q_d/V dt` the diavolumes, assumes a
CONSTANT rejection; it is not constant (the solute leaves, the osmotic
pressure falls, the flux climbs, the observed rejection rises).  So the
unit publishes `R_obs_<solute>` at every instant and, for a run that made up
solvent, `washoutActual_<solute>` beside `washoutIdeal_<solute>` — the ideal
evaluated from THIS RUN's own initial R and its own diavolumes, computed
and never declared, so the gap cannot have been arranged.  Both are ratios of
AMOUNTS; with the volume moving the ideal is `exp(−(1−R)·(N + ln(V0/V)))`.  Fouling is
resistance in series on the permeance handed to the transport law,
`1/A_eff = 1/A_w + r_f(v)`, `v = V_permeated/A`, by one of Hermia's
blocking laws (`cake`: `r_f = k·v`; `intermediate`: `1/A_eff = e^{k v}/A_w`);
a blocking law is a claim about a MECHANISM, hence the mandatory `reason`.
KPIs: `J_w_LMH`/`J_w_final_LMH`, `TMP_bar`, `R_initial_<s>`/`R_final_<s>`,
`recovery_<s>`, `diavolumes`, `concentrationFactor`, `washoutActual_<s>`,
`washoutIdeal_<s>`, `A_eff_over_A_w_final` (with fouling), and the
campaign's TIME-AVERAGED rejection (the batch counterpart of the spiral
module's spatial `R_obs_<s>`): `c_permPooled_<s>` = (n0 − n)/V_perm (the
pooled permeate), `c_bMeanPerm_<s>` = ∫c_b dV_perm / V_perm (the bulk
averaged over what permeated), `c_bInitial_<s>` = n0/V0, `R_avg_<s>` =
1 − c_permPooled/c_bMeanPerm (a `c_b Q_p`-weighted mean of R_obs) and
`R_avgVsInitialFeed_<s>` = 1 − c_permPooled/c_bInitial (the collected
permeate against the charge: below `R_avg` when the retentate concentrates,
above it when the solute is washed out) -- the integral advanced by the same
integrator as the inventory; definitions in `docs/ai/membrane-research.md`
§5.  The liquids: `rho_initial_kgm3`, `rho_final_kgm3`, `m_permeated_kg`,
`m_diafiltrate_kg`; columns `rho_kgm3`, `m_perm_kg`, `diafiltrateRatio`
(`Q_d/Q_p`, 0 to 1).  With `transport gelPolarisation`: column `cJ_<gel>`
(bulk concentration × flux, g/(m2 h)) and `c_gelOverE_<gel>` (c_gel/e),
`cJ_max_<gel>` with `c_atCJmax_<gel>` (kg/m3; found on the flux law between the
written rows) and `cJ_max_passed_<gel>` (1 only if the run went through the
maximum; 0 = its largest value is where it stopped).  c_gel/e is the best
concentration to wash at only if S = 0, the flux is at the gel limit there and a
last concentration follows.  Declare `timeStepping adaptive;` with
`timeSteppingControl { rtol 1.0e-9; atol 1.0e-14; }` in the case's
`controlDict`: without it choupoBatch advances this vessel by a fixed RK4 step
of `deltaT`.  The `V` of the holdup file is NOT read (the moles are; the run
prints both when they differ).  A recipe `transfer` into or out of the vessel
during the run opens a new arc and is never counted as permeate: `recovery_<s>`
is then what did not cross the membrane over what was charged, and
`concentrationFactor` and the washout pair are given by arc only.  A charge at
another temperature and a continuous feed (another vessel's `dischargeTo`) are
refused by name.  NOT modelled,
said plainly: any k_film correlation, temperature transients, critical
flux, gel layers, cleaning/backwash cycles, any prediction of `k`, and the
pump work (`energyLedgerGap` names it; the campaign energy balance is
UNAVAILABLE rather than closed with a term quietly zero).  Witnesses:
`tutorials/batch/membrane/diafilter01_nf_desalting` (5.44 diavolumes: NaCl
washed to 50.2 %, MgSO4 held at 99.2 %, actual 0.5019 vs ideal 0.4966) and
`diafilter02_fouling_decline` (same run plus a HYPOTHETICAL `cake` law:
permeance to 72.5 % of clean, 4.74 diavolumes, 53.4 % of the NaCl left)
and `diafilter03_dspmde_batch` (DSPM-DE, the pore solved at every instant,
in batch concentration to a factor 3.9 under the adaptive sweep: the NaCl
rejection falls 0.691 → 0.554 as the retentate concentrates; R_avg 0.635,
against the charge 0.466), and the chained pair
`diafilter04_peg_nacl_concentrate_wash` -> `diafilter04b_peg_nacl_wash`
(ultrafiltration on the gel law, 1 m3 to 45.31 L, then the salt washed to
20 ppm; the retentate goes from 999.1 to 1016.9 kg/m3 and the second case
begins at the volume the first ended at), and `diafilter05_peg_nacl_one_run`,
the same process in ONE run (22.06 times smaller, 3.932 diavolumes, 19.66 ppm;
9.051e-4 of the salt kept against the ideal 8.899e-4), and
`diafilter07_peg_nacl_fitted_bench`, the film and the gel read from a fitted
record with a named transfer from 0.036 to 5.072 m2.  Gates:
`check_diafiltration`, `check_fit_then_simulate`.

<!-- BEGIN GENERATED unit-acceptance batchDiafilter -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `batchDiafilter` accepts** (generated from `choupoBatch --describe-units`; judged on the vessel's initial holdup, in its initialise -- choupoBatch has no pre-solve pass):

* **Models:**
  * The aqueous solvent (water unless the case declares another) and the solutes the case declares `role nonvolatile;`, each with its own permeance.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed carrying no aqueous solvent -- the transport laws in this tree assume an aqueous carrier and price the solvent flux on it.
  * A component outside what it models -- any other component would never permeate -- it would stay in the vessel whole, through every diavolume, with no permeance and no word said.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance batchDiafilter -->

### `batchElectrodialysis`
A RECIRCULATING BATCH electrodialysis rig: two well-mixed tanks — diluate
and concentrate — pumped through the same stack the steady
`electrodialysisStack` runs.  It adds no architecture: it asks
`edCell::predictiveLimitingCurrent` — the same assembly of Geraldes &
Afonso (2010) Eqs. A13/12/13/15/16, the same `kind edStack` record, the
same Nernst / ohmic / Faraday relations — once per instant instead of once
per pass.  Its liquid properties are the steady stack's: tank volumes and the
molality-to-concentration factor from the property door's density, the
kinematic viscosity from the declared liquid-viscosity model (refused when
absent), a typed property in `operation` refused by name.  **That is the point of it.**  `i_lim` is a PREDICTION from the
DILUATE COMPOSITION, so in a batch run it FALLS as the tank depletes, and a
constant-current run crosses into the over-limiting regime part way
through.  No steady case can show that.

The unit holds BOTH tanks: `state()` is the diluate (the product), the
concentrate is internal state it publishes in full, and
`materialInventory()` is the SUM — the rig is CLOSED, so the campaign
material balance is exact by construction.  Initial state comes from
`0/internalStates/rig` (its `holdup {}` block), the concentrate as a
`concentrate {}` sub-block; an
inline `initial {}` is refused, and a `T` or `P` inside `concentrate {}` is
refused too (the rig is isothermal and has ONE temperature).

```
{ name rig;  type batchElectrodialysis;
  operation
  {
      stack          EUR2C-7P18;        // REQUIRED -- no inline-geometry form here
      diluateFlow    175 L/h;           // the pump setting: there is no inlet stream
      current        3.5;               // A -- constant current  \  exactly
      // voltage     4;                 // V -- constant voltage  /   one
      xi             0.9;               // current efficiency (default 0.9, announced)
      E_electrodes   1.5;               // V, lumped, announced
      overLimiting   { model saltFluxPlateau; }   // OPTIONAL; default `none`, announced
  }
}
```
```
// 0/internalStates/rig
recordType internalState;  unit "rig";  equipment batchElectrodialysis;
holdup {
    T 298.15 K;  P 1.5 bar;  V 0.005;
    totalMoles 0.2785418672;  molarComposition { water ...; Na ...; Cl ...; }
    concentrate { totalMoles 0.2825418672;  molarComposition { ... } }
}
```
**The lesson is the point.**  The hand calculation for a batch
electrodialysis is Faraday's law at the INITIAL current,
`n(t) = n(0) − ξ·I·N·t/(z·F)` — a straight line hitting zero at a finite
time.  The unit publishes it as `demin_ideal`, evaluated from THIS RUN's
own `I_initial`, own inventory and own declared ξ (computed, never
declared), beside `demin_actual`, and NAMES the reason they part: at
constant current, `i` crossing `i_lim`; at constant voltage, the current
decaying as the diluate loses conductivity and the Nernst back-EMF grows.

`overLimiting { model saltFluxPlateau; }` is OPT-IN and adds no parameter:
at `i = i_lim` the film delivers the counter-ion as fast as it can, so a
larger current is carried by water-splitting products instead of by salt
and `ξ_eff = ξ·min(1, i_lim/i)`.  The DEFAULT is `none` — ξ stays put, the
run warns that it is then EXTRAPOLATING a model outside its validity, and
the current is NEVER clamped either way.

KPIs: `I_initial`/`I_final`, `U_final`, `i_density_final`,
`i_lim_initial`/`i_lim_final`, `i_over_ilim_initial`/`_final`,
`overLimitingReached`, `t_overLimiting_s`, `xi_eff_final`, `demin_actual`,
`demin_ideal`, `t_idealComplete_s`, `m_dil_final`/`m_conc_final`,
`concentrationFactor`, `energy_electric_kJ`,
`specificEnergy_kWh_per_m3`, plus the model's own derived inputs
(`D_eff`, `k_c_eff`, `Sh`, `Re`, `Sc`, `u_superficial`, `film_thickness`).

`trajectory.csv` publishes the molality of every ion either tank holds at
t = 0 (`m_dil_<ion>`, `m_conc_<ion>`) as columns FIXED at t = 0: a concentrate
primed without an ion the diluate carries writes 0 for it from the first row,
and the header never widens (before 2026-11-12 it did, and the rows were wider
than the header).

A diluate with SEVERAL cations or anions runs (since 2026-10-05): the
counter-ions of each membrane share its current by `|z_i| D_i c_i` (the
limiting transport numbers of Geraldes & Afonso 2010 Eqs. 12/13, applied at
every current; D_i the ions' curated D0; no new parameter), each membrane
moves `xi I N / F` equivalents, and a membrane with several counter-ions
takes the mean of their own Nernst potentials (announced).  It then
publishes `demin_<ion>` for every ion and `t_transfer_final_<ion>`; the hand
calculation `demin_ideal` uses the reference cation's INITIAL share.
Witness `edbatch03_multiionic_split`.

NOT modelled, said plainly, and each is REFUSED or ANNOUNCED rather than
assumed: any selectivity the MEMBRANES add between counter-ions beyond that
share (no `kind IEM` record carries one); back-diffusion from the
concentrate (it needs a membrane salt permeability no record carries);
water transport, osmotic or electro-osmotic; a falling current efficiency
from co-ion leakage; any temperature transient (the rig is isothermal and
the Joule heat is removed by no modelled duty, so `energyLedgerGap` names
it and the campaign energy balance is UNAVAILABLE); the pumps; the
electrode reactions (lumped into `E_electrodes`, no Butler-Volmer).
Witnesses: `tutorials/batch/electrodialysis/edbatch01_constant_current`
(i_lim 643.04 → 88.26 A/m2, the crossing at t = 1593 s, 86.27 % actual
against the hand calculation's 91.41 %) and `edbatch02_constant_voltage`
(the same rig at 4 V: I decays 4.365 → 2.018 A, i/i_lim never reaches 1,
61.59 % against 85.51 %).  The steady network twins are
`tutorials/steady/electrodialysis/ed06_stages_in_series` (four stages, the limiting
current falling 15.6× along the train) and `ed07_feed_and_bleed` (a recycle:
the stack never sees the feed).

<!-- BEGIN GENERATED unit-acceptance batchElectrodialysis -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `batchElectrodialysis` accepts** (generated from `choupoBatch --describe-units`; judged on the vessel's initial holdup, in its initialise -- choupoBatch has no pre-solve pass):

* **Models:**
  * The aqueous solvent and the IONS -- every other component must cross its declared component -> species bridge (`aqueousMapping`) to ONE aqueous species with a record in the species catalogue.
  * At least one of them besides the solvent.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed carrying no aqueous solvent -- electrodialysis needs an aqueous carrier: the molality closure and the conductivity are both built on it.
  * A component outside what it models -- the rig's transport is written ion by ion: a component that is not one ion has no charge, no diffusivity and no share of the current.
  * A feed carrying none of the components it acts on -- A tank with no ion carries no current -- nothing to transport.  REMEDY: charge the tank with its ions.
* **Needs:**
  * `aqueousActivityModel` -- The Nernst membrane potential is a function of the aqueous activities, and choosing their model is the case's: no default is applied.
<!-- END GENERATED unit-acceptance batchElectrodialysis -->

## Recipe events (in `flowsheetDict`)

A `recipe` is executed by `choupoBatch` ONLY.  `choupoSemiContinuous` and
`choupoCtrl` share a driver that has no reader for it, and since 2026-11-12
(review row TI-03) a flowsheetDict that declares one is REFUSED by name there
instead of being accepted at exit 0 and ignored.  For a timed change in a
continuous process use a `Schedule` controller under `choupoCtrl`
(`ctrl05_disturbance_transient`).

```
recipe
(
    { time 400;  action transfer;     from reactor;  to still; fraction 0.5; }
    { time 200;  action setParameter; unit reactor;  key T_setpoint; value 350.0; }
    { when { unit reactor; quantity x_ethanol; op lt; value 0.30; }
      action transfer; from reactor; to still; fraction 0.5; }
    { when { unit retentate; quantity c_b_NaCl; op le; value 3.4e-4; }
      action end; }
);
```
Actions: `transfer` (partial via `fraction`), `setParameter`, `end` (stops
the campaign; no other key).  An event has ONE trigger, `time` or `when`.

`when { unit; quantity; op; value; tolerance; }`: `quantity` is `T`, `total`,
`n_<comp>`, `x_<comp>`, or any column the unit writes to `trajectory.csv`, by
its own name and in its own unit (`value` is then a bare number: a unit word on
it is refused); `op` is `gt`/`ge`/`lt`/`le`.  It fires once.
* `timeStepping adaptive;`: the event acts at the INSTANT the condition starts
  to hold, located by integrating again inside the step to `tolerance` [s]
  (optional; 1e-6 of `writeInterval`).  The run prints `[event] ... LOCATED at
  t = ...`.  If a vessel of the run steps itself (a still, a fixed bed) it acts
  at the next write point, and the run says so.
* `timeStepping fixed;` (the default): it acts at the end of the step of
  `deltaT` in which it happens; `tolerance` is refused.
`action end` makes `t_end` the time to the target and publishes
`campaign.ended_by_recipe` 1; 0, with a WARNING, if the condition never came
(`t_end` is then `endTime`).  Refused if it already holds at the start.
Witness: `tutorials/batch/membrane/diafilter06_peg_nacl_to_targets`.

A `batchReactor` accepts `setParameter` keys `T_setpoint` and `T` (an
announced T impulse) and, since 2026-10-11, `adiabatic`: `value 1` is a
COOLING FAILURE -- from that instant the jacket removes no heat and the
reactor integrates T by the adiabatic energy balance, starting from the
temperature it was held at (announced `[cooling failure]`); `value 0` keeps
the jacket working (a no-op, so one recipe can be run with and without the
failure).  Bringing the cooling back is refused.  Witnesses, all on a
FICTITIOUS reaction (A + B -> P in a solvent, case-local records):
`tutorials/batch/reactor/batch26_cooling_failure` (batch),
`batch27_semibatch_dosing` (the same reaction dosed in portions, with a
feed event at the failure written as a transfer: the remaining feed held
back, dosed on, or the whole tank entering) and
`batch28_dosing_vessel_limit` (a day tank holding a quarter of the feed).

A `batchDiafilter` accepts `diafiltrateRatio` (0 to 1, the make-up over the
permeate by volume): `tutorials/batch/membrane/diafilter05_peg_nacl_one_run`.

# choupoCtrl / choupoSemiContinuous (dynamic continuous, with / without control)

The dynamic units below run under BOTH binaries (one driver,
`src/dynamicDriver/`): `choupoSemiContinuous` integrates them with NO
`controllers` block (a start-up, a disturbance watched open-loop, fed-batch,
feed & bleed -- `application choupoSemiContinuous;`), `choupoCtrl` adds the
control layer (`controllers (...)`).  The class boundary is refused one way
(a `controllers` block under choupoSemiContinuous) and announced the other
(no controllers under choupoCtrl).

### `dynamicCSTR`
Constant-volume continuous CSTR, optional jacket (UA·(T_j-T)).  RK4 on packed
`(nᵢ, T)`.  MV/CV string-keyed registry so controllers bind by name.  Its outflow
keeps the liquid volume (below), so a reaction that changes the number of moles
(Σν ≠ 0) reaches a steady state.  `reversible true;` or `A_rev`/`Ea_rev` on its `Arrhenius` word is read by
the shared `RateLaw` (both legs; before 2026-10-25 the reverse leg was dropped).
`kinetics { type Arrhenius; }` or **`type LHHW;`** (the shared `RateLaw`; same
`catalystLoading` key as the batch reactor).  Example: `ctrl07_lhhw_inhibition` — the
product adsorbs, the exotherm FADES as conversion proceeds, and the PID must hold a
setpoint against a shrinking disturbance.

```
{ name reactor;  type dynamicCSTR;
  initial { T 320 K; P 1.013 bar; V 0.001; totalMoles 0.0185;
            molarComposition { compA 1.0; } }
  inlet { F 5e-5 kmol/s; T 320 K; composition { compA 1.0; } }
  operation { UA 30;  T_jacket 320 K; }   // flat jacket keys, UA in W/K
  reactions ( a_to_b );
}
```

**`dynamicCSTR` with a LEVEL -- `operation { volumeMode variable; }`** (C205 slice
2; the default `constant` is the vessel above, byte-identical).  The liquid
inventory becomes a state with a level, exactly as in `dynamicTank` (same
geometry, same `outflow {}`, same refusals, same arithmetic -- it is
`VariableVolumeHoldup`'s, called and not copied), and the vessel REACTS:
`V = sum n_i MW_i / rho` (the case's package), `h = V/(pi D^2/4)`, and every
rate law is evaluated at `c_i = n_i / V` with the CURRENT volume.  Declare
```
operation
{ volumeMode variable;
  geometry { shape verticalCylinder; diameter 0.5 m; height 1.0 m; }
  outflow  { mode flow; F 0.0 kmol/s; }        // or: mode valve; opening ..; valve { Cv ..; downstreamPressure .. Pa; }
  UA 300.0;  UAScaling wetted;                 // optional jacket; wetted is the default
}
```
`outflow` is REQUIRED (no default: the outflow is what the student decides).
`mode flow` -> `mv F_out` (the level integrates); `mode valve` -> `mv opening`
(it self-regulates); the other mode's key, and either key on a `constant`
vessel, refuse by name.  CV additionally: `level`, `volume`, `density`,
`F_out`, `opening` (valve).  trajectory.csv gains `level`, `volume`,
`density`, `F_out` after the inlet columns (constant-volume cases unchanged).
**The jacket rule:** a declared `UA` is the value with the vessel FULL and
scales with the wetted area, `UA(h) = UA A_w(h)/A_w(H)`, `A_w(h) = pi D h +
pi D^2/4` (side wall plus flat bottom), announced at start-up with the
starting value; `UAScaling fixed;` keeps it constant.  **Energy:** the route
is still PROBED and announced (canonical per species / mixture-H / Cp-
convective); on the canonical and Cp routes the outlet term cancels whatever
`F_out` is, on the mixture-H route `Hout = F_out h(x,T)`; the ledger claims
mass and energy on the first two as before.  **Start-up from "empty":** a
declared HEEL -- `0/internalStates/<unit>` gives `level <m>` (or
`totalMoles`/`holdupMolar`) > 0; exactly zero, running dry and overflowing are
REFUSED by name at that instant (no clamp), as is a declared `V` that
disagrees with the inventory's volume and `start steadyState`.  A step that
drives a mole number negative is refused too (the constant-volume vessel
clips and announces).  The variable vessel keeps its own fixed RK4 step even
under `timeStepping adaptive`.  Examples: `unsteady06_reactor_fill_and_react`
(fills from a heel while a first-order isomerisation runs; closed form) and
`ctrl22_reactor_level_and_temperature` (PI level on `F_out` + PI temperature
on `T_jacket`, one unit, after an inflow step).
`ctrl23_fedbatch_yeast_mazzoleni2015` is the FED-BATCH form: `outflow { mode flow; F 0.0 kmol/s; }` (nothing leaves),
a `Signal` `staircase` on `inletField F` for the exponential feed, and a published model of seven pools written as eight
`type expression` reactions over mass-unit pseudo-components (MW 1: kmol = kg, kmol/m3 = g/l; a molar volume of 1e-9 m3/mol so
the volume is the water's) with a named `lostMass` component for the mass its efficiencies < 1 take out, so the mass balance
closes (1.6e-14).  The paper's V(t) is its own; Theory Guide `sec:fedbatch-mazzoleni` says which equations and tables were read.
A `batchReactor` cannot carry a fed-batch: it has no continuous feed and its volume does not follow a recipe `transfer`.
**Constant volume (the default):** the outflow keeps the LIQUID volume of the
charge, `F_out = (dV/dt with the outlet shut) / (V/n)`, on the package's liquid
density; it equals the molar inflow only when nothing (reaction, temperature,
composition) changes the volume.  A package with no liquid density gives
`F_out = F_in`, announced.  A declared `V` that differs from the volume of the
charge by more than 2 % is announced: the rate laws divide by the declared V.
`operation { energy isothermal; }` holds T (no jacket: `UA` is refused).  With
a reaction the duty that does it is computed and published at every instant as
`Q_hold_kW` (needs per-species enthalpies, refused by name otherwise) and the
first law is claimed.  Without one no energy equation is solved (announced; the
first law is withheld), e.g. the recirculation tank of a feed-and-bleed loop
whose solute carries no heat capacity (`unsteady04_uf_feed_and_bleed_startup`).
Absent, the energy equation is chosen by probing, as before.

### `dynamicTank` — a liquid tank with a LEVEL (inventory)
A vertical-cylinder tank whose liquid volume moves: state = the inventory `n_i`
and the stored enthalpy `H` (elements datum, the package's mixture liquid
surface; `T` is a readout), so the first-law ledger CLAIMS closure.  Volume =
`sum n_i MW_i / rho` from the CASE's package (a package that cannot price a
liquid density refuses by name; declare `Vliq` + critical constants), level =
volume over the declared cross-section.  A tank that runs dry or overflows is
REFUSED at that instant (never clamped).  No reaction (a `reaction(s)` key
refuses).  ONE feed face (merge several feeds with a `quasiSteady` mixer).
The outflow is DECLARED, one of two behaviours:
- `mode flow; F <kmol/s>;` -- a manipulated flow (`mv F_out`): the level
  INTEGRATES (a constant imbalance drains or floods it).
- `mode valve; opening <0..1>; valve { Cv <m2>; downstreamPressure <Pa>; }` --
  `Q = Cv * opening * sqrt(dP/rho)`, `dP = P + rho g h - P_down`, `F_out =
  Q rho / MW` (`mv opening`): the level SELF-REGULATES to
  `h* = (Q/(Cv opening))^2/g - (P - P_down)/(rho g)`.  `Cv` is an effective flow
  AREA in m2 (the orifice equation's Cd A), not the US gpm coefficient.
MV: `F_in`, `T_in`, `T_jacket`, `componentMolarFlow.<c>`, and `F_out` (flow) or
`opening` (valve) -- the other mode's key refuses by name.  CV: `level` [m],
`volume`, `density`, `T`, `F_in`, `F_out`, `n_total`, `x_<c>`, `opening`.
A level controller on `F_out` is REVERSE acting: with the direct-acting PID
(`error = setpoint - level`) the gains are NEGATIVE.  Initial holdup
(`0/internalStates/<unit>`, `equipment dynamicTank;`): `T`, `P` (Pa over the
liquid), `molarComposition {..}` and EITHER `totalMoles`/`holdupMolar` OR
`level <m>`.  Optional `UA` (W/K) and `T_jacket` in `operation`.  Examples:
`unsteady05_tank_valve_drain` (self-regulating, no controller) and
`ctrl21_tank_level_control` (PI on `F_out`; Ki = 0 settles 0.05 m off).

```
{ name tank;  type dynamicTank;  in feed;  outputs ( drain );
  operation
  { geometry { shape verticalCylinder; diameter 2.0 m; height 4.0 m; }
    outflow  { mode valve; opening 0.5;
               valve { Cv 2.3e-3 m2; downstreamPressure 101325.0 Pa; } } }
}
// 0/internalStates/tank :  holdup { T 293.15; P 101325.0; level 1.0;
//                                   molarComposition { water 1.0; } }
```

### `quasiSteady` — a steady unit inside a transient
Wraps ANY steady unit (a membrane module, an ED stack, a mixer, a splitter)
and re-solves it on its inlets at every accepted state -- the unit holds NO
inventory, so on the loop's time scale it is at steady state at each instant
(announced on the run).  Topology (`in`/`inputs`/`outputs`) and the name sit
on the `quasiSteady` block; the inner `unit {}` is the steady unit exactly as
choupoSolve would read it, WITHOUT topology (refused there).  Several inlets
and outlets are allowed; a VESSEL (`dynamicCSTR`) keeps ONE feed face, so two
streams into a tank go through a `mixer` wrapped as `quasiSteady` in front of
it.  A loop is routable only with a vessel on it (a loop of quasi-steady units
alone has no time constant and is refused).  Every inlet stream needs its
file `0/<stream>` (its t = 0 value when routed); it has no
`0/internalStates/` entry (one declared for it is refused -- it accumulates
nothing).  The first law across it is NOT claimed (the ledger
withholds the rung, naming why).  Example:
`unsteady03_nf_feed_and_bleed_startup` (the start-up of membrane18's loop; it
ends on membrane18's steady answer).  The quasi-steady form of a small MIXING TANK
is a `storageTank` wrapped as `quasiSteady` (outlet = inlet, its declared
`residenceTime` only sizes the holdup it publishes): `unsteady08_fast_tank_reduced`
is `unsteady07_fast_tank_full` with its small tank reduced that way (the
`fast-and-slow` EduTool compares them).  A `mixer` with ONE inlet is not a
pass-through: it reads `inputStreams`, which a single inlet does not supply.

**WHO SETS THE FLOW OF A LOOP (refused before integrating since 2026-11-12,
review row TI-02).**  A constant-volume `dynamicCSTR` follows what it is fed
and a quasi-steady unit's outflow follows its inflow, so on a loop made only
of such units nothing says how much circulates.  The flow is determined when
(i) the loop is FED from outside -- a domain inlet or a stream from another
part of the plant enters one of its units, typically a `mixer` wrapped as
`quasiSteady` with a `Feed` in front of the vessel, so the circulating flow is
the balance of the feed and the splitter fractions (unsteady03, unsteady04);
or (ii) a vessel on it has an OUTFLOW LAW (`volumeMode variable` with an
`outflow {}` block, or a `dynamicTank`); or (iii) nothing leaves the loop, in
which case the flow is the one `0/` declares and stays.  A closed loop with
NO feed, NO flow-setting vessel and material LEAVING it (a membrane's
permeate, a bleed) has a circulating flow that shrinks at every accepted step
by what leaves, so the answer depends on the time step; the driver REFUSES it
by name, listing the loop's units and streams and the remedies above.  The
test is structural (a cycle of the routes, the declared `in`/`inputs`/
`outputs`, and `DynamicUnitOperation::setsOutletFlow()`), not a reading of the
numbers.  Held by `bin/curate/check_time_integrated_layout.py`, which also runs the
shipped loops to show they are not refused.

```
{ name NF;  type quasiSteady;
  in ModuleIn;  outputs ( Retentate  Permeate );
  unit { type spiralWoundModule;
         operation { membrane NF270; area 15.0; length 1.0;
                     P_permeate 1.0 bar; k_film 5.0e-5; } }
}
```

## Controllers (in `flowsheetDict.controllers (... )`)

```
controllers
(
    {
        name  TC1;
        type  PID;
        measurement { unit reactor;  cv T; }
        actuator    { unit reactor;  mv T_jacket; }
        setpoint    350 K;
        gains  { Kp 4.0;  Ki 0.04;  Kd 0.0; }
        output { min 280;  max 420;  bias 320; }
    }
    {
        name  noise;
        type  Schedule;
        actuator { unit reactor;  mv T_in; }
        schedule ( { time 0; value 320; }  { time 700; value 305; }
                   { time 1300; value 335; } );
    }
);
```
Controller types: `PID` (clamping anti-windup, derivative-on-PV),
`Schedule` (open-loop piecewise constant — for step-disturbance
injection), and `Signal` (open-loop, the FULL forcing-function
vocabulary).

A `Signal` controller owns a `signal { type ...; }` block and writes
`signal.value(t)` to its actuator MV at each sample.  The signal types:

| `type` | params | shape |
|---|---|---|
| `step` | mean, step, tStep | `t<tStep ? mean : mean+step` |
| `staircase` (alias `schedule`) | `schedule( {time .. value ..} … )` | ZOH staircase (the `Schedule` math) |
| `ramp` | mean, slope, tStart, [tEnd] | linear ramp, optional saturation |
| `pulse` | mean, amplitude, tStart, width | rectangular pulse |
| `sine` (alias `sinusoidal`) | mean, amplitude, period XOR frequency, [phase], [tStart] | `mean + amplitude·sin(2π(t−tStart)/period + phase)` |

```
{
    name      FeedDist;
    type      Signal;
    actuator  { unit reactor;  mv T_in; }
    signal    { type sinusoidal;  mean 320 K;  amplitude 15 K;  period 600 s; }
}
```

Inject a sinusoid on an inlet, watch the PID chase the moving target →
the **forced sinusoidal response** (attenuated + phase-lagged); sweep
the `period` to build a one-point Bode by trial-and-error
(`ctrl06_sine_disturbance`).  `Schedule` stays a first-class spelling
(it delegates to the `staircase` signal, so legacy cases are unchanged).

The dynamic unit's streams are written at every `writeInterval` (time
directories are on by default; `solutionControl { write false; }` turns them
off): each `<t>/` carries one file per declared stream -- the feed the unit
HOLDS at t (a driven inlet included) and its product -- and
`<t>/internalStates/<unit>` records the holdup, with the controller-driven
jacket among its `extras` — so the live overlay shows input and output flux
at once (accumulation is visible when in-flux ≠ out-flux).

A dynamic unit can also SEED its t=0 from the steady operating point:
add `start steadyState;` inside its `holdup {}` block in
`0/internalStates/<unit>`.  The engine
relaxes the holdup ODE at the declared feed/UA/jacket to its fixed point
and PRINTS the seeded `(T0, x_i)` (default `start explicit;` keeps the
literal `initial{}` — byte-identical to every existing case).

# choupoProps (property evaluations)

A `propsDict` carries `operations (... )` instead of `units (...)`:

### `propertyPoint`
Single-point property evaluation.  Emits to STDOUT (no CSV).
```
{ name p1;  type propertyPoint;
  state { T 298.15 K;  P 1 bar;  composition { N2 1.0; } } }
```

### `propertyScan1D`
1-D sweep, long-form CSV.
```
{ name psat;  type propertyScan1D;
  vary { variable T; from 250 K; to 400 K; n 51; }
  properties (Psat_ethanol  Psat_water );
  output { file psat.csv; } }
```

### `propertyScan2D`
2-D sweep on a grid; LONG-form CSV (pivots into a heatmap in the GUI).
```
{ name Zgrid;  type propertyScan2D;
  varyX { variable T; from 290 K; to 600 K; n 21; }
  varyY { variable P; from   1 bar; to 150 bar; n 21; }
  state { composition { CO2 1.0; } }
  properties (Z  v_molar  H_R  S_R );
  output { file Z_grid.csv; } }
```

### `propertyScanTernary`
Walk the ternary composition simplex (x1+x2+x3=1) at a FIXED (T, P) and, at
every interior node, run the isothermal VLLE flash to classify the phase regime
(ONE_PHASE / VL / LL / VLLE) and collect liquid-liquid tie-lines.  REUSE, not
reimplementation: each node calls the same `IsothermalFlash::solveCore` the
`isothermalFlash` unit op calls, so the diagram and a single flash cannot
disagree.  Needs EXACTLY 3 components and a VLLE-capable property package — an
explicit `phases` block with a vapour + TWO liquid phases and an activity model
with a real LL gap (NRTL), exactly like the `vlle03_audit_artificial` tutorial
(the legacy `activityModel`+`equationOfState` form builds only one liquid and
will NOT split).  LONG-form CSV `x1,x2,x3,region,region_id,kind,tieline_id,
beta_vapor,beta_alpha,beta_beta` (`kind` = node | tie); the GUI's `TernaryPlot`
renders it.  NO composition under `state` — the grid IS the composition.
```
{ name lle;  type propertyScanTernary;
  state { T 350 K;  P 1 bar; }
  grid  { n 24; }            // intervals per triangle edge (interior nodes)
  tieStride 3;               // a tie-line every k-th split node
  output { file ternary.csv; } }
```
Tutorial: `tutorials/props/scan/ternary01_audit_vlle`.

### `pairLookup`  /  `componentLookup`  (ONE TOOL CALL, ONE EVIDENCE CARD)
Ask the INSTALLATION catalogue what it holds, in at most 2048 bytes, and
paste what it returns instead of reasoning about the pair:
```
{ name p1; type pairLookup;      components ( ethanol water ); }
{ name c1; type componentLookup;  component  ethanol; }      // or a CAS
```
`pairLookup` walks an honesty ladder, first rung wins, never a number
invented: tier `curated` (a catalogue pair record: the paste-ready
`source` entry, model, validity, reviewStatus, citation) -> `regressed`
(Choupo's own regression: plus `fittedInCase`, the held-out verdict, the
studies by DOI) -> `estimate` (no record, both components carry UNIFAC
groups: the line `activityModel { model UNIFAC; }`, SAID to be an ESTIMATE,
weak for azeotropes and partial miscibility) -> `none` ("I do not have this
pair" and what to bring: measured data from a paper you read, for a
`fitParameters` case).  The archive rung (servable but not fitted) does not
exist yet.  `componentLookup` resolves by catalogue name, alias or CAS (never
by similarity): tier `catalogue` (which properties the record has and which
it lacks, never their values), `estimateLake` (identity and UNIFAC groups
only, "not reviewed", no estimated value) or `none`.  Fields the C16 chain
will add are listed under `announcedAbsent`, never filled.  The result JSON
block `lookupCards` carries the same card text.  Reads `$CHOUPO_HOME`'s
catalogue, not the case's `constant/`, so every card carries ONE line,
`catalogue { source ...; release R; case sealed|unsealed; sealedRelease S; }`,
and the JSON block a `catalogue` object: the source, the installation's
release and the case's seal state; when a sealed case's manifest names a
DIFFERENT release the line adds `differs "..."` (the card is not from the
case's own release).  Witnesses `pairLookup01_catalogue_ladder`,
`componentLookup01_catalogue_ladder`, `pairLookup03_provenance_stale_seal`.
Record: `docs/design/the-evidence-card.md`.

### `fitParameters`
LM regression of property-package scalars against experimental data.
Writes `fit_log.csv` (chi² + parameter trajectory) and `parity.csv`
(model vs experiment at the optimum).
```
{ name fit_nrtl;  type fitParameters;
  parameters
  (
      { path activityModel.pairs[0].a_ij; initial -0.5; min -5; max 5; }
      { path activityModel.pairs[0].b_ij; initial 200; min -1500; max 1500; }
...
  );
  residual
  {
      kind  T_bubble;  P  1.01325 bar;
      data ( 0.05 361.95   0.10 359.95   0.20 358.05...  );
  } }
```
Residual kinds: `T_bubble`, `P_bubble`, `T_bubble+LLE` (bubble temperatures
AND measured binodal tie lines in one fit, for a partially miscible binary --
needs `weighting uncertainty`, `residual.liquidLiquid { sigma; origin }`, a
package with two liquid phases and, for held-out tie lines, `acceptance {
maxLLE }`; see `patterns.md`), `isotherm`, `membrane`.  A `P_bubble` fit can ALSO fit
the relative volatility alpha = (y1/x1)/(y2/x2) (from the engine's bubble point at each
(T, x), relative to a dataset column): add `weights { P 1; alpha 1; alphaColumn alpha; }`
to `residual` -- chi2 = wP sum rP^2 + wA sum rA^2, BOTH weights must be written (no
default), 0 drops a family; the evidence must carry the column (witness
`olefins03_propane_propene_kij_fit_laurance1972`, SRK kij on alpha 0.00927; Theory
Guide `sec:fit-alpha-residual`; held-out AAD is over all held-out rows).  The pair models are
NRTL, UNIQUAC and Wilson; the proposal record carries each model's own keys.

Supported property keywords (in `propertyPoint.state` selectors and
in `propertyScanND.properties`): `T`, `P`, `Psat_<comp>`, `T_bubble`,
`gamma_<comp>`, `y_eq_<comp>`, `P_bubble` and `y_eqT_<comp>` (the FIXED-T
mirror of `T_bubble` / `y_eq_<comp>`: the bubble pressure [Pa] of the liquid at
the state T and the incipient vapour at it, per component, from `BubblePoint::pressure`; the
state P only starts the bracket; swept along `x[<comp>]` they draw a P-x-y,
`tutorials/props/scan/pxy01_ethanol_water_70C`; one liquid assumed), `Cp_liquid_<comp>` (pure-component liquid Cp,
per compound — fails loudly if a compound has no `liquidHeatCapacity`),
`Hvap_<comp>` (pure-component latent heat, J/mol: the record's `HvapTb`
carried to T by Watson — refuses without Tc/Tb/HvapTb or at T >= Tc),
`Cp_ig`, `H_ig`, `S_ig`, `Z`, `v_molar`, `H_R`, `S_R`,
`H_real`, `S_real`, `viscosity` / `mu`, `thermal_conductivity` / `k`,
`diffusivity` / `D`, `mu_L`, `k_L`, `D_L`, `D_L_inf_<solute>_in_<solvent>` (one
infinite-dilution value, the direction named), `D_L_effective` (the binary liquid's
value by the declared rule), `D_L_effective_<c>`, `D_L_MS_<i>_<j>`, `Gamma_<i>_<j>`,
`D_L_Fick_<i>_<j>`, `D_G_effective_<c>` (three or more components: Theory Guide
"The multicomponent liquid diffusivity").  A transport key belongs to one phase:
a vapour key at a liquid state is refused, and the reverse; for a liquid's curve
over T past its boiling point write `liquidAt saturation;` in `state {}`.
Transport groups (`Pr`, `Pr_liquid`, `nu`, `nu_L`, `alpha`, `alpha_L`,
`Sc_gas_<c>`, `Sc_liquid_<solute>_in_<solvent>`, the same for `Le`,
`cp_mass_liquid`, `cp_mass_vapour`, `rho_vapour`; `Re`, `Pe_heat`,
`Pe_mass_...` with `scales { velocity; length; }`): list in `thermo.md`.
`MW` (molar mass of the composition, kg/kmol), `MW_<comp>`, `Psat_<comp>`, `gamma_<comp>`,
`y_eq_<comp>`, `Cp_liquid_<comp>`, `Hvap_<comp>` are PER-COMPONENT (one value per named
compound); the rest are mixture scalars at `state.composition`.

`fitParameters` REPLAY (a test-suite facility, never authored in a case; C432):
with `CHOUPO_FIT_REPLAY=<file>` set, an operation named in the file (lines
`<operation> TAB <parameter path> TAB <value>`) starts at those values, runs no
Levenberg-Marquardt step and no minimax stage, and publishes its statistics at
them; an operation not named refuses.  `bin/curate/suite_reuse.py` uses it to ask
"did the engine move THIS fit?" before refitting; the run prints a `REPLAY` line.

# More steady units (choupoSolve)

### `multiStreamHX`  (alias: `MHeatX`)
Multi-stream heat exchanger (the LNG / cold-box pattern): several hot and
cold inlets exchange in one shell.  Each inlet declares its OUTLET target
T in the `outlet {}` block except one, which the enthalpy balance closes.
```
operation { outlet { hot1 { T 330.0 K; }  hot2 { T 340.0 K; } } }
                       // the cold stream's outlet is the balance's result
```
Example: `mheatx01_two_hot_one_cold`.

### `extractor`  (alias `extract`)
Multi-stage counter-current liquid-liquid extractor on the package's LLE
gammas (the declared solvent defines the extract phase).
```
operation { stages 5;  solvent benzene;  temperature 298.15 K; }
```
Example: `extract01_ethanol_water_benzene`.

Beside the rigorous count the unit prints and publishes a Kremser-Souders-Brown
ESTIMATE of the stage number (Perry's 9th ed. Eq. 15-43, case A, straight line,
immiscible solvents, molar solute-free ratios; the printed solvent/feed is
kmol/kmol with the kg/kg beside it): KPIs `N_shortcut`, `E_shortcut`,
`Kp_feedEnd`, `Kp_raffinateEnd`, with K' = Y/X read from the two end stages the
cascade solved.  It can differ from the declared count by two or three stages
and is not a design; not published when a stage did not split.  An optional declared HETS
turns stages into a height, a rating on the case's own number (none ships):
```
operation { stages 5;  solvent methylIsobutylKetone;
            hets 1.5 m;  hetsSource "where the number comes from"; }
```
KPIs `hets_m`, `height_m` = stages x HETS; `hets` without `hetsSource` (or the
reverse) refuses by name.  No stage efficiency: stages are theoretical.
Example: `extract03_acetic_acid_mibk_perry` (Perry's Example 15-1 problem).
The measured check of the package's LLE is `lle01_acetic_mibk_perry`
(`op:lleTieLines`; UNIFAC misses Perry's Table 15-8 by 3-6 mass percent), and
`op:extractionShortcut` evaluates the shortcut on declared numbers.

<!-- BEGIN GENERATED unit-acceptance extractor,extract -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `extractor` (alias `extract`) accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * Every component of both streams, split between the extract and the raffinate by the package's liquid-liquid equilibrium at the column's one temperature.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * The feed inlet carrying something that is not a liquid -- The cascade equilibrates LIQUID against liquid on the package's liquid-liquid model, at one temperature and with no energy balance; a vapour fed to it would enter the stage balances as if it were a liquid.
  * The solvent inlet carrying something that is not a liquid -- The cascade equilibrates LIQUID against liquid on the package's liquid-liquid model, at one temperature and with no energy balance; a vapour fed to it would enter the stage balances as if it were a liquid.
* **Needs:**
  * No package capability beyond the components' own records.
<!-- END GENERATED unit-acceptance extractor,extract -->

### `ionExchanger`
Fixed-bed ion exchange on a declared RESIN record (resolved by exact name in
case-local `constant/assets/`): softening/polishing to the resin's selectivity
and capacity, hardware announced.  The capacity NAMEPLATE (`CEC` eq/L bed,
`CEC_dry` eq/kg dry) lives in the resin `.dat`; the operation declares the
CONTACT via `resinDose` (`L/kg` = bed litres per kg water, or `kg/kg` = dry
resin per kg water) and the engine derives + announces
`X_total = CEC × resinDose` in eq/kg water — no hidden ρ≈1 shortcut.
```
operation { resin SAC_Na;  resinDose 1.0 L/kg;  bedVolume 1.5 m3;  pH 7.0; }
```

THE RESIN IS TWO NAMED STREAMS (C500).  Three outputs are REQUIRED and the
last one is declared a supplied inlet; a one-output softener is refused:
```
outputs  ( softened  resinTaken  resinReleased );
supplies ( resinReleased );       // computed here, enters the plant: the Na the resin gives back
```
`resinTaken` = the cations the resin takes up (Ca, Mg, K), `resinReleased` =
the sodium it releases; both non-negative, equal in equivalents (KPIs
`resin_taken_eq_h`, `resin_released_eq_h`; the unit refuses a gap above 1e-6),
so the plant's mass, element and charge ledgers close.  Theory Guide
`sec:ix-resin-streams`.

<!-- BEGIN GENERATED unit-acceptance ionExchanger -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `ionExchanger` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * The aqueous solvent and the IONS of a water analysis (Ca, Mg, Na, K, Cl, SO4, HCO3, ...) -- every other component must cross its declared component -> species bridge (`aqueousMapping`) to ONE aqueous species with a record in the species catalogue.
  * At least one of them besides the solvent.
* **May pass through:**
  * Nothing: no pass-through is offered, so every component it is handed enters its equations or is refused.
* **Refuses:**
  * A feed carrying no aqueous solvent -- a softener exchanges the ions of an AQUEOUS solution: the speciation and the resin equilibrium are written on molalities in the aqueous carrier.
  * A component outside what it models -- the speciation and the resin equilibrium are written ion by ion; a component that is not one ion has no place in either.
  * A feed carrying none of the components it acts on -- A softener needs a water analysis to soften.  REMEDY: feed the water's ions.
* **Needs:**
  * `aqueousActivityModel` -- The speciation and the exchange equilibrium are written on aqueous activities, and choosing their model is the case's: no default is applied.
<!-- END GENERATED unit-acceptance ionExchanger -->

Example: `membrane08_softened_scaling` (the softening pre-treatment).

### `psa`
Pressure-swing adsorption on a declared adsorbent
(`data/standards/assets/`): equilibrium loading split between P_high
and P_low, derated by a declared utilisation factor; the light key defines
the raffinate product.
```
operation { adsorbent zeolite5A;  P_high 20 bar;  P_low 1.2 bar;
            T 313 K;  lightKey H2;  purgeRatio 0.15;
            eta 0.80;  bedCapacity 2.0; }
```
Example: `psa01_h2_psa`.

### `tsaTwinBed`
Cycle-averaged twin-bed temperature-swing adsorption.  One bed adsorbs while
the other regenerates; `tCycle` is one bed's adsorption interval.  The model
uses the declared isotherms at `T_ads` and `T_regen`, reports working capacity
and gross sensible/desorption duties, and refuses a feed that exceeds the
available working capacity.  `cpSolid` is required in the adsorbent record.
```
operation { adsorbent zeolite13X_tsaAnchor;  mAdsPerColumn 3 kg;
            tCycle 300 s;  T_ads 298 K;  T_regen 398 K;
            lightKey He;  purgeRatio 0.10; }
```
The two output streams are the cooled product and combined regeneration gas;
this steady shortcut does not resolve breakthrough, thermal fronts, pressure
drop, or step timing.  Examples: `tsa01_co2_twin_bed` and the intentional
capacity refusal `tsa02_refused_capacity`.

### `electrodialysisStack`
ED stack (ion-exchange membrane pair): applied CURRENT drives salt from
diluate to concentrate channels; an over-limiting demand is announced, never
clamped.  **Name the stack** — the hardware is a record, not something you
type:
```
operation { stack EUR2C-7P18;    // a `kind edStack` record in assets/
            current 2.0;         // OR targetDemin <fraction>; OR targetConductivityRemoval <fraction>;
                                 // exactly one of the three (conductivity is what a plant MEASURES)
            xi 0.9;
            E_electrodes 1.5;
            limitingCurrent { model GeraldesAfonso2010; }   // optional; see below
}
```
**Liquid properties (C421).**  The unit holds none: a density, viscosity or
diffusivity typed in `operation` is refused by name.  The solution density of
each channel and the pure solvent's viscosity come from the property door;
the case declares `transport { liquid { viscosity { model Vogel; } } }` (without
a viscosity model the unit is refused, it no longer assumes 1e-6 m2/s) and
`approximations { massWithoutVolume { components ( Na Cl ); maxMassFraction
0.06; reason "..."; } }` for the dissolved ions (they keep their mass and add
no volume).
The record supplies the cell pairs, the active area, the channel (height,
width, spacer porosity and type), the hydraulic passes, the stack's own
Sherwood correlation and its limits.  **Declaring any of `N_cellpairs`,
`membraneArea`, `channelThickness`, `channelLength`, `spacerPorosity`,
`hydraulicPasses` or `linearVelocity` beside `stack` REFUSES by name**, and an
unknown stack name refuses with the registered list.

**The membrane pair may be the record's or the case's, and the RECORD decides
which.**  A record whose source names the pair (`EUR2C-7P18`) carries
`membranes <name>;` and a case that also declares `membrane` is refused; a
record whose source names none (`EurodiaED-100P-50`) leaves the field out and
a case that declares no `membrane` is refused.  Neither side guesses.

**The channel length may be absent from the record**, in which case it is
`activeArea / (cellPairs * channelWidth)`, derived and printed as derived.

A record may declare the Reynolds band its correlation was fitted over
(`massTransfer { validity { Re ( 50 86 ); } }`); a run outside it is
ANNOUNCED as an extrapolation, never refused.

**There is no crossflow velocity to declare.**  It is derived from the diluate
flow on the inlet stream and printed with its arithmetic:
`u = Q_diluate / ((cellPairs/hydraulicPasses) * channelWidth * channelHeight)`
(superficial; the interstitial value `u/spacerPorosity` is printed beside it),
and the flow path is `channelLength * hydraulicPasses`.  Change the feed and
the velocity, the Reynolds number and the limiting current all follow.

`activeArea` on the record is **the cell-pair area of the whole stack**: a
50 m² stack has 50 m² of anion-exchange membrane AND 50 m² of cation-exchange
membrane.  The area per cell pair, the area per membrane kind and the total
membrane area are derived and announced; the current density is taken on the
area one cell pair presents.

**`limitingCurrent { model ... }`** selects how `i_lim` is found.  Accepted:

* `GeraldesAfonso2010` — the PREDICTION (*J. Membr. Sci.* 360 (2010)
  499–508).  Computes the effective diffusivity of the multi-ionic solution,
  the film, and the limiting transport number of every ion at each membrane
  from the ion diffusivities and the diluate composition, then the limiting
  current of both membranes; the lowest absolute value applies and the run
  says which membrane set it.  **No transport number is declared.**  Needs a
  `stack` record (for the Sherwood correlation) and a curated diffusivity for
  every ion.
* `CowanBrown` — the LEGACY single-salt working form on the membrane record's
  declared `t_cu`, with a Lévêque estimate for `k` and a declared
  `linearVelocity`.  This is what a case with no `stack` gets.

Omit the block and the engine picks `GeraldesAfonso2010` when it can and
`CowanBrown` otherwise, **announcing which and why** in both cases.  Asking
for `GeraldesAfonso2010` where it cannot be evaluated refuses by name.

Declare `transport { liquid { viscosity { model Vogel; } } }` in the case's
`thermoPhysPropDict` if you want the ion diffusivities corrected from their
curated 25 °C reference to the run temperature (Stokes–Einstein); with no
model declared there is no correction and the run says so.

Examples: `ed01_nacl_desalination` and `ed02_over_limiting_current` (the
legacy route, no stack record), `ed03_stack_record` (a bench stack as a record, the
derived velocity), `ed04_limiting_current_multiionic` (the prediction against
a published measurement), `ed05_industrial_stack` (an industrial stack whose
record names no membrane pair and stores no channel length, two hydraulic
passes), `ed09_wine_multiionic` (thirteen ions sharing two membranes'
current).

**Several counter-ions on one membrane.**  The counter-ions of each membrane
SHARE its current by `|z_i| D_i c_i` (Eqs. 12/13 of the 2010 paper, applied
at every current; no new parameter), integrated along the pass, so each
membrane moves exactly `xi I N / F` equivalents and both outlets stay
electroneutral.  Every ion on such a membrane needs a D0 (a case-local
species record is enough); a missing one refuses by name.  Such a unit
publishes `demin_<ion>`, `t_transfer_<ion>` (the pass-average share) and
`eq_transferred_cem` / `eq_transferred_aem`.  A single salt is unchanged.

<!-- BEGIN GENERATED unit-acceptance electrodialysisStack -- GENERATED by bin/curate/gen_unit_acceptance_docs.py from `choupoSolve --describe-units` and `choupoBatch --describe-units` (the one home: each unit's acceptance() declaration).  Do not edit; regenerate. -->
**What `electrodialysisStack` accepts** (generated from `choupoSolve --describe-units`; judged on each process inlet, before any unit runs when the inlet is authored, else at the unit's own solve):

* **Models:**
  * The aqueous solvent and the IONS -- every other component must cross its declared component -> species bridge (`aqueousMapping`) to ONE aqueous species with a record in the species catalogue.
  * At least one of them besides the solvent.
* **May pass through:**
  * A component it does not model, when the case DECLARES it: `passThrough { <component> { fate diluate | concentrate; }  reason "..."; }` -- A fate is the outlet that carries ALL of the component the stack is fed, both channels together.  No split fraction is offered: dividing a component between the channels is a transfer across the membranes, a partition the declaration says the stack does not perform -- a fraction would be a fitted number with no mechanism behind it.  A fate that moves a component out of the channel it was fed in is the case's claim, and the run prints the amount.
* **Refuses:**
  * A feed carrying no aqueous solvent -- electrodialysis needs an aqueous carrier: the molalities, the channel conductivities and the Nernst potentials are all built on it.
  * A component outside what it models -- the stack's transport is written ion by ion: a component that is not one ion has no charge, no diffusivity and no share of the Faraday transfer.
  * A feed carrying none of the components it acts on -- A channel with no ion carries no current -- nothing to transport.  REMEDY: feed the channel its ions.
* **Needs:**
  * `aqueousActivityModel` -- The Nernst membrane potential and the channel conductivities are computed from aqueous activities, and choosing their model is the case's: no default is applied.
<!-- END GENERATED unit-acceptance electrodialysisStack -->

The contract applies to BOTH channel feeds; an authored feed that breaks it
is refused before any unit runs (and by `choupo-lint`), a produced one at the
stack's own solve.

**A component the stack does not model may be DECLARED to pass through it**
-- a declared approximation, never a default:
```
{ name edStack;  type electrodialysisStack;  inputs ( dil con );  outputs ( diluate concentrate );
  operation { ... }
  passThrough
  {
      benzene { fate diluate; }        // diluate | concentrate
      reason  "trace organic in a second liquid phase; the stack's ion transport does not act on it";
  }
}
```
The component enters none of the stack's equations; EVERY mole of it fed to
the stack (both channels together) leaves in the declared outlet, so it is in
the mass, element and energy balances.  The fates are `diluate` and
`concentrate`; **no split fraction is offered** -- dividing a component
between the channels is a transfer across the membranes, which is the
transport the declaration says does not happen (a fate that moves it out of
the channel it was fed in is the case's claim, and the run prints the
amount).  Each pass-through is recorded once on the problem-divergence
channel as a `declaredApproximation` (printed above the KPIs, in the result
JSON and in `converged/problemDivergence`).  Refused by name: a component
the stack MODELS (an ion), the aqueous solvent, a fate not offered, a
missing `fate`, a missing `reason`, a name that is not a component, and the
block on any unit that offers no pass-through.  Example:
`ed10_passthrough_benzene`.

# Outer drivers (in `outerDict`)

When you want to do a SWEEP / OPTIMISATION / DESIGN SPEC / FIT around a
steady simulation, add a `system/outerDict`.  Selected by `type`:

### `sweep`  (1-D parameter scan)
```
type       sweep;
parameter
{
    target    units[0].operation.T;      // dot-path into the flowsheetDict
    range     ( 360.0  385.0 );          // (min max)
    nPoints   26;
}
responses  ( flash01.V_over_F  vapor.F );  // unit.kpi or stream.field per point
report     { file  sweep_flashT.csv; }
```
A `streams.<name>.<field>` target is applied through the StreamOverrides
channel to the SEEDED registry each pass (legal over 0/; the 0/ file stays
the authored base value).  2-D grids: `gridSweep` (two parameter{} blocks,
long-form CSV the GUI pivots into a heatmap).

### `optimization`  (Nelder-Mead n-D)
```
type       optimization;
variables
(
    { path units[0].operation.refluxRatio;  initial 2.5;  min 1.5;  max 5.0; }
    { path units[0].operation.feedStage;    integer true;  min 3;  max 10; }
);
objective  { kind kpi; path units[0].V_strip;  sense minimize; }
report     { file opt_history.csv; }
```
`objective.kind` can be `kpi`, `stream`, `cost`, `costTotal` (the last
two run the postDict chain on each evaluation).  Whether and where a
`system/postDict` is applied is the loaded driver's own statement, printed on
the run header's `postDict:` line: `optimization` and `designSpec` run the
chain on their representative pass (the replay at the answer; `designSpec`
since 2026-09-26), `sweep` per converged point, `gridSweep` not at all.

### `designSpec`  (Newton on `$variables` against targets)
```
type   designSpec;
manipulate
(
    { variable A;                              initial 100 m2;    min 20 m2;   max 500 m2; }
    { variable streams.utilitySteam.F;         initial 400 kmol/h; min 100 kmol/h; max 1500 kmol/h; }
);
targets
(
    { path productConc.F_mass;  value 5000 kg/h;  tol 0.01; }   // value form
    { lhs  effect1.area;  rhs effect2.area;       tol 0.001; }  // equality form
);
```

### `fitBinaryPair`  — RETIRED (the factory throws; use `fitParameters`)

Removed from the engine: `OuterDriver::New` throws on this name and points
at `fitParameters`, which subsumes it (LM regression + identifiability
diagnostics + mode evaluate + the GUI Fit view).  Kept here as a one-line
HISTORICAL (legacy) note only — there is no runnable grammar to document.

## A column's parts (C589)

A `distillationColumn` publishes, beside its streams, its PARTS (`columnParts` in the result JSON): condenser, reflux drum or decanter, reboiler, with the internal streams `overhead`, `condensate`, `reflux` of the top as solved (never re-flashed; the product is named, not copied). They are not in `result.streams`, `0/` or `converged/`. The sizer and the layout read them (one home); The reboiler adds `sumpLiquid` (liquid from the tray above) and `boilup` (vapour back) beside the named bottoms; at total reflux no part names a product; a feed or draw on the reboiler stage, or a packed bed, publishes no bottom streams. `check_column_parts` holds overhead = condensate = reflux + draw and sumpLiquid = boilup + bottoms. Theory Guide `sec:column-parts`.
