# Energy: shaft work, heat duties, utilities, heat integration

How energy moves between units in Choupo, and how heat duties become plant
utilities.  One rule covers everything; the rest is examples.

> **The rule.** A heat **duty** is *carried by a physical stream when one is
> wired to it, otherwise it is sized to a plant utility by temperature
> level.*  Shaft **work** is a direct scalar wire (no carrier).

---

## 1. Two kinds of energy

| | **Work (W)** | **Heat (Q)** |
|---|---|---|
| Carrier | none — a direct scalar **wire** unit→unit | a **duty**; carried by a stream/utility, or allocated |
| Examples | turbine → compressor, turbine → electricLoad | reboiler, condenser, flash duty, heater Q |
| Sign | + into the consumer | + heating, − cooling |

There is **no abstract "Q stream"** travelling the flowsheet.  Heat is either
on a *physical* carrier (a steam header, cooling water, a hot process stream)
or it is a *duty* that a post-run report sizes.  This keeps the glass-box
honest: the solver never conjures a stream the topology doesn't declare.

### Who SETS a duty vs who COMPUTES it — the flash/heater rule

A duty `Q` is **either** a spec you type **or** a result the unit computes —
never both, and which one depends on the unit's *job*, not on taste.  Every
unit has a fixed number of degrees of freedom; once you spend them, the rest —
the duty included — is forced.

| Unit | You specify | The solver computes |
|---|---|---|
| `heater` | **Q** (the power delivered) | `T_out` |
| `isothermalFlash` | **T, P** | **Q** (the duty to hold T) |
| `adiabaticFlash` | **Q = 0, P** | `T` |
| `conversionReactor` / `cstr` / `pfr` / `gibbsReactor` | conversion / kinetics / equilibrium | **Q** (heat of reaction from `standardThermochemistry`, the elements datum) |

**A flash GIVES a Q; a heater TAKES a Q.**  A flash is fixed by exactly two
numbers (Duhem's theorem — an equilibrium state of known composition needs two
independent variables): spec `T,P` and the duty is whatever the energy balance
forces, surfaced as a heat stream.  A flash therefore **never takes a `Q` key**
(the option was deliberately removed) — to *impose* a known heat and then
separate, use a `heater(Q) → flash` chain, so the heat rides a visible wire into
the heater and the flash stays a pure equilibrium device.  ("Heat is a stream,
not a hidden number.")

**"I want a target T"** is a **DesignSpec**, not a third flash spec: wrap the
heater (or the flash's upstream heater) in a spec on `$Q` with a target on
`out.T`.  The outer loop is visible; the duty is never back-computed in secret.
Same pattern as outlet pressure on a compressor (spec `W_shaft`, target `P_out`)
— see `theoryGuide` §"Isothermal flash" for the degrees-of-freedom derivation.

## 2. Energy wires (the `energyInputs` / `energyOutputs` mechanism)

Energy is wired on the **CONSUMER**, with one uniform syntax — learn it once
and it works for turbines, columns, everything:

```
energyInputs ( { from <producer>.<port>;  kind <work|heat>;  target <opKey>; } );
```

The producer publishes a port.  A rotating unit declares it explicitly:

```
{ name T1; type turbine;  operation { W_shaft -0.4 kW; eta 0.8; }
  energyOutputs ( { name shaft;  kind work;  expression "-W_shaft";  unit W; } ) }

{ name G1; type electricLoad;  operation { eta 0.97; }
  energyInputs  ( { from T1.shaft;  kind work;  target W_shaft; } ) }
```

The Flowsheet evaluates the producer's port AFTER the producer solves, then
injects the scalar into the consumer's `operation.<target>` BEFORE the
consumer solves.  **Forward only:** the producer must solve first (it must
appear earlier in the unit list / topological order).  Typed ports are
checked — a `work` wire cannot connect to a `heat` input.

**Shaft node (summing several inputs).**  When two or more `energyInputs`
target the SAME key, they SUM — a shaft junction.  This is the gas-turbine
**shaft-split**: one generator nets the turbine's gross work against the
compressor's load.  Both rotating units publish `expression "-W_shaft"`, so
the turbine (W_shaft < 0) contributes `+`, the compressor (W_shaft > 0)
contributes `−`, and the generator receives the delivered power:

```
{ name gasGenerator; type electricLoad;  operation { eta 0.97; }
  energyInputs (
    { from gasTurbine.shaft;  kind work;  target W_shaft; }   // + gross
    { from compressor.shaft;  kind work;  target W_shaft; } ) }  // - load (summed)
```
Tutorial: `combined02_brayton_rankine_shaft` (1500 kW turbine − 900 kW
compressor → 600 kW net).

## 3. Heat duties → utilities (the default: "Q then allocate")

Most units that move heat just **report a duty** and let a report size the
utility.  This is the lightweight default — you don't model every steam
header to get a balanced flowsheet.

Add the report in `controlDict`:

```
reports { utilityAllocation { dTmin 10; } }     // dTmin optional (default 10 K)
```

For each duty `Q` at process temperature `T` it picks the lowest-grade
catalogue utility that still works (tightest feasible margin):

- heating duty → a steam grade with `T_in ≥ T + dTmin`;
- cooling duty → a coolant with `T_in ≤ T − dTmin`;

and converts |Q| to a utility mass flow (`|Q|/dutyPerKg`), a load (MW) and a
cost (€/h).  Two clean steps: the **physics** (the duty the unit computes)
then the **services** decision (which utility).  Utilities live in
`data/standards/utilities/` (steamLP/MP/HP, coolingWater, chilledWater,
dowthermA, hitecSalt, refrigerationPG).

**Electricity is the third tier (`power`).**  Shaft work is not free: the same
report tallies the plant's electrical bill alongside the steam and cooling-water
bills.  A MOTOR draws grid electricity
(`W_shaft / driveEfficiency`) -- billed on the published positive `W_shaft`, not on the
unit type, so a pump, a compressor and an `agitatedVessel` are all billed (a turbine
publishes it negative and is not); a turbine GENERATOR (an `electricLoad`) feeds it
back (`W_electric`, a credit) -- but an `electricLoad` fed by a unit that DRAWS
power (an electrodialysis stack publishes `drawsPower`, on any of the load's
wires) is a RECTIFIER: a consumer, billed `W_electric = W_DC / eta` as a cost
under `electricity`, the unit printing that same number and its losses
`W_DC (1/eta - 1)` (its KPI is `eta_rectifier`, not `eta_generator`).  Shaft work
supplied by a **wire** (turbine →
compressor) is mechanical, not grid, and is skipped — so a combined cycle that
exports power shows a negative €/h.  The `electricity` utility carries the
tariff (≈ 0.10 €/kWh = 27.8 €/GJ) and the motor/generator `driveEfficiency`.
Nothing to declare in the case: the report reads the `W_shaft` / `W_electric`
KPIs that already exist.

## 4. Distillation columns: reboiler + condenser heat ports

A column carries two intrinsic duties, reported as KPIs and placed
spatially — **heat at the base, cold at the top**:

- `Q_reboiler_kW`  — heating, at the bottoms T → a steam grade;
- `Q_condenser_kW` — cooling, at the top T → cooling water.

By default both auto-allocate.  Name one explicitly when you want a specific
service:

```
operation { ...  reboiler { utility steamMP; }  condenser { utility coolingWater; } }
```

(See [`unit-ops.md`](unit-ops.md) → `distillationColumn`.)

### Film-condensation duty from geometry (the condenser HTC)

A `phaseChanger`/`condenser` can also let its **duty EMERGE** from the
condensing-film physics rather than spec it: `model geometry;` builds the duty
from a **Nusselt (1916) laminar film** coefficient on the surface + the wall +
a coolant film, solving a 1-D wall-energy balance (`q_cond == q_cool`) for the
wall temperature, then `Q = h_cond · A · dT_film`.  The first-law ledger sees
the resulting Q exactly as it sees any other duty — the duty is still a RESULT,
just sourced from geometry.  Grammar (`geometry`/`condensation`/`coolant`
blocks) → [`dict-syntax.md`](dict-syntax.md); tutorial
`steady/heat/condenser01_film_nusselt`.

## 5. Heat integration: wire a duty to a carrier ("carried", not allocated)

When the heat has a real carrier it is **not** re-allocated — that is the
whole point of integration (no double-counting CW at the condenser *and*
steam at the consumer).  Two ways to give a duty a carrier:

**(a) A physical utility/process stream into a heat exchanger.**  A
`heatExchanger` fed a cooling-water stream carries its duty on that stream;
the allocation marks it `(carried: <stream>)`.

**(b) A forward heat-link** — reuse a column's condenser heat to drive a
downstream unit.  Wire it like any energy link, on the CONSUMER:

```
{ name preheater; type heater;  in coldFeed;  outputs (warmFeed );
  operation { }                                   // Q comes from the link
  energyInputs ( { from column01.condenser;  kind heat;  target Q; } ) }
```

The column's condenser (heat source, +|Q_cond| heats the consumer) and
reboiler (heat demand, −|Q_reb| cools whoever supplies it) are exposed as
heat ports automatically — no `energyOutputs` block on the column.  Both ends
then read `(carried: heat-link …)` in `utilityAllocation`, and only the
un-integrated duty (e.g. the reboiler) draws a utility — so the report shows
the **saving**.  Tutorial: `heatlink01_condenser_to_heater`.

**The temperatures are judged, not only the kilowatts.**  Every heat wire has
a row in `reports/balances/heatWires.csv` (and `law = heatWire` in
`reports/laws/units.csv`): the giver's and the taker's end temperatures, the
smallest difference, the entropy the pair makes.  A giver that leaves colder
than the taker enters, or enters colder than the taker leaves, `VIOLATES`
(`HEAT_WIRE_CROSSED`) whatever the arrangement; a crossing between the ends
(where a pure fluid starts to boil) is `HEAT_WIRE_CROSSED_INSIDE`.  An ALARM:
the exit code does not move.  The default is counter-current; a wire that
would cross co-current says so.  To have the co-current ends judged, declare
it on the wire:

```
energyInputs ( { from evaporator.duty;  kind heat;  target Q;  arrangement coCurrent; } );
```

Judged: `heater`, `phaseChanger` (one stream in, one out), `cstr`, a column's
`condenser`, and its `reboiler` at the bottom temperature.  Any other unit, or
a wire that is not the whole duty of its unit, is `NOT_JUDGED` with the reason
unless its temperatures already decide.

**Forward vs feedback.**  A *forward* link runs in one pass (the producer
column solves before its heat consumer).  A *feedback* link — the condenser
preheating the column's OWN feed — is circular: an **energy tear**.  The
Flowsheet detects it (the producer is listed after the consumer), turns the
recycle outer loop on even with no material tears, and converges the duty by
successive substitution (Wegstein); the consumer reads the previous pass's
duty (0 on the first pass).  Just list the units in feed order and wire the
link — no `tearStreams` needed.  Tutorial: `heatlink02_condenser_feed_preheat`.

## 6. In the GUI

W wires render as dashed amber edges; heat as dashed orange.  A column shows
a ♨ **reboiler** stub at its base and a ❄ **condenser** stub at its top,
labelled post-run with the duty (kW), the allocated utility and €/h; a
heat-linked port shows the link edge instead.  The `utility` show/hide chip
toggles the whole energy/utility layer so a busy plant declutters.

---

## 7. Model boundaries (when adjacent units use different thermo)

A per-unit variant (`thermo <name>;`, or one sector on eNRTL feeding another on
NRTL) creates a **model boundary**: the stream is described by model X on the
upstream side and model Y on the downstream side.  The components are the same
(the species set is a plant-wide contract); only the *model* differs.

> **The rule: `H` is the conserved truth; `T` is the model-dependent readout
> of it.**

Choupo stores stream enthalpy on the **elements / formation datum** (a single
globally-consistent zero — the same datum that makes the heat of reaction
emerge as `H_out − H_in` across a reactor).  Because of that shared zero,
"model X and model Y disagree on `H(T,P,z)`" is a real, quantifiable number.

**One enthalpy base for the heat of reaction.**  Because that datum carries each
species' ΔHf°(elements, 25 °C) via its `standardThermochemistry` block, the heat of
reaction is `dH_rxn(T) = Σ νᵢ·hᵢ(T)` in **every** reactor — steady
(`conversionReactor` / `cstr` / `pfr` / `gibbsReactor`) **and** time-dependent
(`batchReactor` / `dynamicCSTR`).  Every reacting species therefore needs a
`standardThermochemistry` block.  The reactions-dict **`dH_rxn` key is not the primary
input**: it is an explicit, **announced** override, used only when a species
deliberately lacks formation data (toy / lumped pedagogy).  When both are
present the engine cross-checks them and warns on a mismatch; it never silently
overrides the curated formation value and never runs silently
thermally-neutral.

**A MEASURED heat of reaction is declared in a block** of the reaction
(`constant/reactions`), and the engine compares it, reports the difference and
does **not** apply it:
```
heatOfReaction
{
    value    -5.67 kJ/mol;    // per mole of reaction as written; < 0 = exothermic
    T        298.15 K;        // where it was measured
    phase    liquid;          // liquid | gas (every species in that state)
    method   vantHoff;        // calorimetry | vantHoff
    source   "...";           // all six keys are required
    reason   "...";
}
```
At the declared `T` and `phase` the run prints `declared ... against ... on the
formation route ... difference ...`, adds a `substitution` to the
`problemDivergence` list of the result, and publishes the KPIs
`dHrxnDeclared_<r>_kJ_per_mol`, `T_dHrxnDeclared_<r>_K`,
`dHrxnFormation_<r>_kJ_per_mol`, `dHrxnDifference_<r>_kJ_per_mol`
(`dynamicCSTR` prints the comparison only).  The duty stays on the formation
route; the corrected isothermal duty is `Q + extent x difference`, by hand.
Refused by name: `cstr` / `pfr` with a `thermalMode` other than isothermal
(written with `reaction <name>;` or with `reactions ( ... );` alike),
`gibbsReactor`, `equilibriumReactor`, and a reaction with both the block and
`dH_rxn`.  With no formation datum for a species, `batchReactor` and
`dynamicCSTR` use the declared value as the heat.  With neither, the heat is
UNKNOWN: an adiabatic liquid batch and a `dynamicCSTR` on the convective route
stop and name what is missing.  Theory Guide `sec:heat-of-reaction-measured`.

**A crystallising SALT's enthalpy is DERIVED from the ions, never stored
(settled 2026-06-29, forum).**  A salt that dissolves / crystallises gets its
**solid formation from the ions**, not a component block:
`Hf_solid = Σνᵢ·hfAq_i − dH_soln`, where each `hfAq` lives in that ion's
`data/standards/species/<name>.dat` (one `recordType modelSpecies` file per
species) and `dH_soln` is the component's
`electrolyte { dissolutionEnthalpy }` (primary-cited).  Writing the salt a
component-level `standardThermochemistry` block is **forbidden** — it is a second source
of truth that silently drifts from the ions (*trees never store derivatives*),
and `bin/curate/check_ion_pins.py` exits 1 if it ever returns.  The crystalliser
reads the **`dissolutionEnthalpy` straight** for the heat of crystallisation
at 298.15 K, and away from it the difference between the aqueous ions and the
crystal, each with its own heat capacity (`solidHeatCapacity {}` on the salt;
without one the duty stays at 298.15 K, announced).  A fitted pair adds its heat
of dilution, in a MIXED SOLVENT too: the aqueous curve at mol per kg of WATER,
in the streams and in the duty, with one advisory that a mixed-solvent curve is
an unfitted gap (Theory Guide `sec:dissolution-anchor`), and a **nonvolatile salt never routes through the
ideal-gas reference** (`h_pure_ig`) — it takes the solid / aqueous rung.

**A model boundary is NOT a physical device.** Nothing physical happens between
"the X view" and "the Y view" of one stream — so there is no real temperature
change to absorb.  Choupo therefore makes the honest choice:

* **Default — hold (T,P,z), let H jump.** The stream carries (T,P,z,F)
  verbatim; each unit recomputes its own `H` from its own model.  The
  disagreement stays **visible in the printed enthalpy**, where you can see it
  and decide whether it matters.  Do NOT expect the solver to silently nudge
  the downstream temperature to make `H` continuous — that would hide energy in
  an invisible `T` shift (and, across a recycle, bias the converged result).
  Choosing `H`-continuity over `T`-continuity is a *convention, not a law*.

* **The audit (when you want the number).** If two adjacent units differ in
  thermo, the report prints `ΔH = H_down − H_up` at fixed (T,P,z), in **kJ/mol
  and kW**, and sums it into a *model-inconsistency* line of the first-law
  balance.  A large `ΔH` is a signal: your two models genuinely disagree there
  — reduce to ONE global model, or accept and document the boundary.  The audit
  **refuses** (loud error, not a silent flash) when the boundary also flips the
  phase (`vf`), the speciation basis (electrolyte ↔ non-electrolyte), or the
  **enthalpy datum** — a `PureFluidModel` (IAPWS-IF97 & kin) reports `h` on its
  own reference datum (the IAPWS triple point), incommensurable with the
  formation/sensible datum of the generic package, so a `ΔH` across that
  junction would subtract two unrelated gauges.  (A closed single-package loop
  — e.g. an IF97 Rankine cycle — never triggers this: the constant offset
  cancels around the loop.  The refusal fires across a sector whose dictionary
  adds `pureFluids`, or a unit that selects a variant (`thermo <name>;`) that
  adds or removes it, between adjacent units; it ENDS THE RUN (K1, 2026-11-18),
  naming the stream, both ends and both datums, held by `check_datum_flip_refused`.
  The bridge between the datums is not built.)

**Practical guidance for a case author:** default to ONE consistent global
model.  Reach for a per-unit override only when the physics demands it (a real
gas in one compressor; the ethanol-water azeotrope in a recovery column whose
plant otherwise runs an electrolyte model).  When you do, expect the printed
`H` to step at the boundary — that step is information, not a bug.

## The liquid rung of an associating vapour (acetic acid)

The formation datum is the ideal-gas monomer; the record's `HvapTb` is the
calorimetric heat to the real vapour.  For a component whose gas formula has a
curated `vapourDimerisation { logK25; dH; }` in a `chemistry/` record, the
liquid is bridged to the datum by the DERIVED heat (calorimetric + the
dissociation heat of the dimers in the saturated vapour at 298.15 K), read from
that one record and announced once per run
(`[thermo] aceticAcid: liquid bridged to the datum's ideal-gas MONOMER ...`).
A sealed case must carry that chemistry record (`bin/choupo-import` adds it);
without one, the plain Watson bridge applies.  Do not "fix" the liquid enthalpy
of such an acid by editing `HvapTb` — the other readers need the measured value.

**The vapour side is the same record's (DEV.md 4c C201 item 1, piece 2).**  On
an IDEAL-GAS vapour, that component's vapour is the equilibrium monomer + dimer
mixture -- the chemical theory of vapour imperfection -- in every unit, because
it lives in the package (`ThermoPackage::Kvec`, `stageK`, `BubblePoint`, the
flash, `H_real`/`S_real` and so `H_stream_formation`): the fugacity is the
MONOMER partial pressure, the liquid is referenced to the monomer saturation
pressure (solved from the same K and the apparent Psat, so pure acetic acid
still boils at its Antoine root), and the vapour enthalpy carries the dimer
heat (`h_dim = 2 h_mono + dH`).  Announced once per run (`[thermo] vapour
association of aceticAcid priced ...`).  The reactive flash no longer adds the
dimer heat to its duty: it is in the vapour enthalpy, once.  An EoS vapour
(SRK, PR, phi-phi) keeps its EoS and ANNOUNCES that the association is not
priced; the sensible-datum vapour (`Hvapour`, no pressure) keeps the
calorimetric latent heat and says so.  Not reached, and named: the Gibbs
reactors' own vapour chemical potentials (`gibbsReactor`, `equilibriumReactor`
call `eos().phi` directly) and the named-phase `VaporPhase::fEffective`
(three-phase answers) -- they see a monomer ideal gas.  What a case author
should expect: the latent heat the package prices for pure acetic acid at its
boiling point is the record's measured 24.39 kJ/mol BY CONSTRUCTION -- the
liquid is bridged to the datum's monomer by putting HvapTb on the monomer
basis at Tb and carrying it to 298.15 K by Kirchhoff on the record's own
Cp's, the arithmetic the package undoes (DEV.md 4c C201 item 3; the record
is docs/design/one-record-two-vapours-acetic-acid.md section 7, and the
Theory Guide's paragraph "Which vapour the latent heat speaks").

## Balance diagnostics (2607)

Three levels, engine-owned: total MASS, per-ELEMENT atoms (the true
invariant of a reacting system), and energy.  Steady: the `elementBalance`
report (plant boundary, kmol-atom/h; `spreadsheet` carries the sheet).
Batch: `kpis.campaign` (mass/elements/energy with availability; an element
whose total is not above machine epsilon times the campaign's total atoms
publishes `element_<X>_residual_kmolatom` instead of a closure and stays out
of the worst element and the verdict -- a floor never decides).  Dynamic
(choupoCtrl / choupoSemiContinuous, one driver): the accepted-step ledger writes `balanceTrajectory.csv` +
`.meta`; the dynamicCSTR's physical-energy claim honestly refuses (its ODE
is not the derivative of a canonical U/H); a dynamic run whose mass or element closure exceeds the conservation band (1e-3, `reporting::massBandPct`) raises the balance alarm, is NOT CONVERGED and exits non-zero (C495).  All three ride ONE formula
parser (`elementalComposition` props op is its glass-box surface); an
unparseable formula withholds only the elemental claim, naming itself.

## Least work of separation (C661 B1)

`reports/balances/exergyBalance_byUnit.csv` carries, on the SECTOR and PLANT
rows only, `Ex_boundary_kW` (exergy delivered to the outlets, not the least
work), `W_sep_min_kW` (sum of G of the outlets minus the inlets, each boundary
composition re-priced as a liquid at T0 and 101325 Pa through the package; an
aqueous electrolyte goes through the aqueous caloric door), `Ex_residual_kW`
(the difference: residual pressure and heat leaving), `eta_II = W_sep_min / W`
and `W_sep_min_reason` (the named refusal where the door refuses, or where a
boundary stream carries a component above its critical temperature at T0 -- a
permanent gas has no liquid to be priced as, so gas-phase plants print no
W_sep_min; the number columns are then blank).  Plots > Balance > Second law draws the work supplied
against W_sep_min at the foot of the chart.  Theory: `sec:least-work-separation`.

## Entropy of an aqueous electrolyte liquid (C661 A1, A1b)

The single-salt
electrolyte packages (`formulation electrolyteGammaPhi;` with
`aqueous { activityModel { model Pitzer; } }` or `eNRTL`) now price a
liquid's entropy.  The value is S = (H - G)/T: H is what the package already
prices, and G is built from the same a_w and gamma_pm the flash used.  Code:
`src/thermo/AqueousCaloric.{H,cpp}`.  Theory: `sec:aqueous-caloric`.  The
second-law and exergy ledgers judge these units (evaporator06/07/08/10,
model2_pitzer_evaporator: HOLDS).  No enthalpy moved.

Where it is refused, `entropyBalance_byUnit.csv` names the code in the
`detail` column:

| code | when | typical case |
|---|---|---|
| R1_NOT_ION_PRICED | a molecular co-solute (ethanol, sucrose), an ion without sAq, or ion masters before C661 A2 | crystalliser12 mother liquor, evaporator09 |
| R2_LUMPED_MOLECULAR_SALT | `gammaPhi` with NaCl as one molecular particle | evaporator01_brine (its H is refused first) |
| R3_DAVIES_NOT_GIBBS_DUHEM | Davies (solver phi = 1) | neutralisation01, ion-component membrane cases |
| R4_BELOW_SOLVENT_BOUND | reactive package, x_water < 0.5 | -- |
| R5_CHARGED_BASIS | net charge of the components > 1e-6 relative | -- |
| R6_NO_LN_GAMMA_ACCESSOR | `model OlssonNaOH;` | evaporator11, liquidDensity03/04 |

A salt-free liquid of an electrolyte package, such as the pure-ethanol
antisolvent, takes the molecular entropy loop.  Where S was already priced
(the reactive Davies cases of C631), nothing changed.

**Speciated liquids (since C661 A1b).**  A reactive package
(`formulation electrolyteGammaPhi;` with a declared aqueous chemistry) whose
solutes are all ion components, neutral aqueous masters (H3BO3, H4SiO4) or
strong titrants (NaOH), under `ionic pitzerHMW`, prices its liquid entropy
through the same door.  G is summed over the species of the package's own
plain speciation; a derived species' standard state comes from its masters
and the K(T) the solver used, so every formation has zero affinity in that G.
Theory: `sec:aqueous-caloric-speciated`.  The run announces once the number
of species, pH, ionic strength, phi and the worst |A/RT|; a liquid whose
worst affinity is above 1e-6 raises a named warning.  Refused: a molecular
co-solute or a bridged neutral salt beside the ions (R1), a master with no
`hfAq`/`sAq` (R1, naming it), a declared organic liquid (R1), Davies (R3),
a net charge (R5).  First case: `plant/swro01_campoDalias`.
