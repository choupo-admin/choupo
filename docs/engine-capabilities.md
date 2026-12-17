<!--
  Choupo — Engine capabilities (DEV reference).
  The capabilities narrative that used to live in CLAUDE.md §6/§7/§9: what the
  simulator core can do today, the standard database catalogue, the known
  numerical limitations, and the roadmap ahead.
  Audience: an LLM or human EDITING the engine (same audience as CLAUDE.md),
  NOT a case author (that is docs/ai/). Relocated from CLAUDE.md 2026-06-06 to
  keep CLAUDE.md under its session-load budget; CLAUDE.md §6 now carries the
  one-paragraph summary + pointers here.
-->

# Engine capabilities

## 1. Current state (the counts are GENERATED — do not copy them here)

**Every count lives in `generated/releaseInventory.json`**
(`bin/curate/release_inventory.py`; a `runTests` gate fails when it is
stale).  This section used to carry its own copy of the tally and it
drifted in every field it named — 331 tutorials against 341 on the day of
the correction (2026-08-10), 296 checks against 307, "one deliberate
EXPECTED-FAIL" against five — the same second-home defect CLAUDE.md §6
records for itself.  What belongs here is the SHAPE, never the size:

* **Runnable tutorials** under
  `tutorials/{steady,unsteady,ctrl,batch,props,plant}/` (a top-level folder
  is a DISCIPLINE, not a binary -- ruled 2026-09-20); `bin/runTests`
  verifies golden-master KPIs + a NaN/inf guard on every case + the
  architectural gates; deliberate EXPECTED-FAIL teaching refusals are
  counted and named, never skipped.  Batch/ctrl cases carry goldens too —
  including the campaign material/energy-ledger KPIs.
* **Standard catalogue** (`data/standards/`): components (with per-case
  overlays under `<case>/constant/components/` for sample-specific data),
  aqueous species, Henry pairs (van't Hoff), NRTL/UNIQUAC/Pitzer/eNRTL
  pair tables, materials, membranes, adsorbents, utilities — the per-kind
  tallies are in the inventory JSON.
* **A pressure per stage** (C765 S1b): `operation { P ...; pressureProfile { model linear; trayDrop | bottom; } }`
  on the full MESH and the CMO MESH -- K, enthalpies, stability and the bottoms at each stage's own
  pressure, `trayDrop 0` equal to a single pressure; Theory Guide `sec:column-pressure-profile`.
* **Columns from their internals** (2026-11-12, DEV.md 4c C329): a
  distillation column at TOTAL REFLUX (`model totalReflux;`, closed by the
  boil-up and the reboiler liquid, every stage energy balance solved); the
  tray Murphree efficiency COMPUTED from the tray geometry, traffic and
  transport (`efficiency { model AIChE | ChanFair | SyedaChuang; }`, eddy
  diffusion and Colburn/Fair entrainment); the Bolles-Fair tray pressure
  drop (`hydraulics { pressureDropModel BollesFair; }`) and Perry's
  open-area flood correction; a structured-PACKED bed at total reflux
  (`packing { model RochaBravoFair | Delft; }`, HETP and pressure drop) and, rate-based, a RANDOM packing
  by Billet & Schultes (`packing { model BilletSchultes; }`, five catalogue records).
  Held against FRI data (Yanagi & Sakata 1982 trays; Schulz et al. 2018
  Montz-Pak A3-500M) with the in-sample status of each model stated --
  Theory Guide `ch:ratebased`, record `docs/design/c329-ratebased-first-delivery.md`;
  cases `tutorials/steady/distillation/totalReflux01_c6c7_yanagiRun628`,
  `trayEfficiency01`-`07`, `packing01`-`04`.  Binary only; the efficiency
  and packing models run under total reflux only.
* **Concentration polarisation of a multi-ionic solution** (2026-09-15):
  the wall concentration has ONE home (`membrane/massTransfer/Polarisation`)
  for all three transport laws — per-ion k on each ion's own D0,
  suction-corrected (`GeraldesAfonso2006` | `filmTheory` | `none`), ions
  coupled by one interface potential fixed by electroneutrality at the wall
  (`polarisation { ionCoupling electroneutral; }`, Geraldes & Afonso, J.
  Membr. Sci. 300 (2007) 20 — no film thickness, no new parameter); the
  `StirredCell` mass-transfer model and the `polarisationIndex` props bench
  (`props/membrane/polarisation01_geraldes_afonso_table1`, the paper's own
  case study); module witness `membrane14_polarisation_multiionic`.

### Three-axiom property layout

1. INTRINSIC universal pure-compound properties (MW, Tc, Pc, ω, Tb,
   Hvap, Vliq, dHf, Cp, sorption / GAB, solid ρ_p / k_v) live in
   `data/standards/components/<name>.dat`.
2. PAIR-dependent (NRTL binary, Wilson binary, Henry's law) live in
   `data/standards/<feature>/<pair>.dat`.
3. EQUIPMENT-dependent kinetics (crystallisation k_n / k_g, drying
   curve, …) live in the case under `constant/`.
4. SAMPLE-specific measured data (a particular powder's sorption
   isotherm or critical moisture) lives in the case under
   `constant/components/<name>.dat`, which `Database` overlays
   block-by-block over the standard catalogue entry (top-level-key
   replacement of the whole reference-state block; see
   `docs/ai/data-doctrine.md` §3).

### Five binaries by problem class (see `src/applications/`)

      choupoSolve   --   steady-state simulation,  F(x) = 0
                          (root-finding, Newton-on-tears recycle by
                          default; Wegstein available)
      choupoBatch   --   batch / time-dependent simulation,  dY/dt = f,
                          with a recipe layer (time-triggered + condition-
                          triggered events, partial transfers, accumulators);
                          every FIRED action + unit status event lands in the
                          result JSON's `timeline` (t, kind, action, detail,
                          trigger) -- the machine-readable campaign sequence
                          a Gantt view reads.  Underneath: TWO structured
                          campaign ledgers (2026-07-11) -- `transfers` (the
                          material ledger: per-edge, per-package enthalpy at
                          each package's own T, monotonic H-validity) and
                          `energyLedger` (per-segment duty records: reaction /
                          reboiler / condenser / latent / impulse, every
                          integral an exact state difference on the elements
                          datum; chargeFrom solves T_mix by H-equality).  The
                          campaign closes mass (per-element), and closes
                          ENERGY only when every piece is ledgered+priceable
                          -- otherwise `energy balance UNAVAILABLE` naming
                          each gap (recipe01 closes end-to-end at 6e-16)
      choupoSemiContinuous  --  the time-integrated flowsheet of unit
                          operations connected by streams whose internal
                          states are non-stationary, WITHOUT a control loop:
                          start-up, a disturbance watched open-loop,
                          fed-batch, feed & bleed.  dY/dt = f(Y, t).  The
                          fifth problem class (ruled 2026-09-20): the same
                          driver as choupoCtrl (src/dynamicDriver/, ONE
                          home), minus the control layer -- a `controllers`
                          block is REFUSED by name.  Shares with the other
                          time-integrated binaries the ratified 0/ layout
                          (0/<stream>, 0/internalStates/<unit>, 2026-09-30),
                          the forward router, the accepted-step balance
                          ledger, the <t>/ time directories (on by default)
                          and the outerDict functor.
      choupoCtrl    --   dynamic continuous + control loops,
                          dY/dt = f(Y, u, t) with controllers writing MVs
      choupoProps   --   property evaluation + the PROPS BENCH
                          (point / 1-D / 2-D scan / LM fit / kinetics1D /
                          vleConsistency / estimateComponent)

---

## 2. Props bench (the thermo-foundation pillar)

`choupoProps` is where the student builds + decides the thermo foundation
BEFORE wiring a flowsheet, the glass-box answer to blind pick-a-method
selection: a single GUI props surface (`gui/src/ui/PropsView.tsx` — a PILL
strip, *Foundation/thermo-readiness* first and default, then Comparison /
Consistency / Estimate / Fit / Points / Scan; the older rail
`PropsNavigatorView`/`ThermoWorkspace` were retired) drives the journey
**CREATE → SEE → TEST → FIT → PROMOTE → USE**:
`estimateComponent` (Joback group contribution + Lee-Kesler ω, **+ Ambrose-Walton
Psat + Rackett/Yamada-Gunn Vliq — both corresponding states from Tc,Pc,ω**) CREATES a
component and SHOWS its error vs a `reference{}`; `experimental{}` overlays model
curves on the MEASURED data (red points) so the model is chosen from evidence;
`vleConsistency` TESTS the data (Herington area `|D−J|<10` + Gibbs-Duhem);
`fitParameters` FITS with identifiability stats.  PROMOTE: an estimate op with
`output { proposal auto; }` writes a glass-box `constant/components/<name>.estimate-<date>.dat`
(active keys ready for EoS + energy **+ VLE/flash: Psat via `vaporPressure { model
AmbroseWalton; }` and `Vliq` are now WRITTEN ACTIVE, so a Joback estimate promotes
to a FLASHABLE component** — only `standardThermochemistry.s_298` remains a commented-TODO gap,
since group contribution cannot give third-law absolute entropy; + the `mv` promote
in the header).  The corresponding-states Psat/Vliq are honest ESTIMATES (degrade for
polar/associating species) — overlay vs data before design use (tutorial
`props/compare/compare_psat_ambrose_walton`).  The GUI previews it + offers
a dated download (a `showSaveFilePicker` "Save As" on Chromium; plain download on
Firefox) — it NEVER writes the final `<name>.dat`, and the engine REFUSES to
write any proposal under `data/standards/` (FROZEN, committee-managed + audited).
No silent crutch: loading an estimate logs `[estimate]`; a case-local file
shadowing a standard logs `[overlay]`; a frozen-catalogue value backfilling a
declared gap logs `[backfill]`; and a gap-bearing estimate used where VLE/flash
needs it fails with a component-aware, remedy-bearing message.  User guide:
[`tutorials/props/README.md`](../tutorials/props/README.md).

For the property-model architecture (how the property TREE scales), see
[`docs/property-architecture.md`](property-architecture.md) — the standing
design contract that gates every property-model PR.

---

## 3. Recycle solver

Defaults to **Newton on the tear variables** (residual `r(x) = G(x) - x`,
central-difference Jacobian + Gauss + plain backtracking line search via
`solver::newtonND`); `recycleSolver Wegstein;` keeps the fixed-point
accelerator as an alternative.  Both converge to the same recycle fixed point.

---

## 4. Energy streams (Option C just-wiring)

Direct scalar wires between unit ops --- a producer declares
`energyOutputs ( { name <port>; kind work; expression <expr>; } )`, a consumer
declares `energyInputs ( { from <unit>.<port>; kind work; target <key>; } )`,
and the Flowsheet copies the resolved scalar into the consumer's operation
block before its `solve()`.  Typed ports (`work` vs `heat`), the usual sign
convention, no new ProcessStream variant.  **Shaft node:** several `energyInputs`
to the SAME target SUM (not overwrite) --- a gas-turbine shaft-split where one
generator nets the turbine's gross work (+) against the compressor's load (−);
both publish `expression "-W_shaft"`.  Tutorial `combined02_brayton_rankine_shaft`.

---

## 5. Heat / utility credo (settled)

ONE rule: a heat **duty is carried by a physical stream when one is wired to
it, else it is sized to a plant utility by temperature level** (the
`utilityAllocation` report — lowest steam grade hot enough for a heating duty;
cooling water cold enough for a cooling duty).  W = a scalar wire (no carrier);
Q = a duty (utility-or-process carrier).  No abstract "Q stream" travels the
flowsheet.

- A **distillation column** exposes its **reboiler** (heating, bottoms T)
  and **condenser** (cooling, top T) as intrinsic heat ports → duties
  auto-allocate, or name `operation { condenser { utility X; } }`.
- **Forward heat-links** (heat integration): wire the duty on the CONSUMER
  like any energy link — `energyInputs ( { from col.condenser; kind heat;
  target Q; } )`.  Both ends then read `(carried)` (no double-count → the
  report shows the saving).  FORWARD links (producer before consumer) run in
  one pass; a FEEDBACK link (condenser preheats the column's own feed) is an
  **energy tear** — the Flowsheet detects it (producer listed after consumer),
  forces the recycle loop on even with no material tears, and converges the
  duty by Wegstein successive substitution.  Tutorials: `heatlink01_…`
  (forward), `heatlink02_condenser_feed_preheat` (feedback tear).
- User guide: [`docs/ai/energy.md`](ai/energy.md).

---

## 6. Reports chain

`controlDict.reports {... }` block ships `streamTable` / `massBalance` /
`elementBalance` / `energyBalance` / `utilities` / `utilityAllocation` /
`profiles` / `computed` / `design` / `economics` / `energyStreams` /
`spreadsheet` (consolidated coloured `.ods`), all selectable per case.
**The three balances run by DEFAULT on every converged steady run**
(elementBalance since 2026-07-19; massBalance + energyBalance joined
2026-08-02) — conservation is the curriculum, so none of them depends on a
case discovering an opt-in block.  A declared block keeps full control,
including `enabled false;` to opt out per report.  Refusal posture follows
provenance: the *default* energyBalance reports a missing enthalpy datum as
`UNAVAILABLE` (same facts, curation remedy included, the machine-readable
`status,REFUSED` artefact still written); a *declared* `energyBalance {}`
keeps the hard ERROR, because its author asked for a verdict.
`utilityAllocation` sizes each duty to a utility by T-level; its result is
also emitted in the run JSON (the GUI reads it).

**Pinch targets (P1, 2026-08-03)** — the `pinchPass` post-processor
(`system/postDict`: `pinchPass { dTmin 10 K; }`) extracts every
duty-carrying unit's segment from the converged result (CP = |Q|/|ΔT|
between its process-side inlet and outlet T; a near-isothermal duty enters
as a `latentWidth` slice), prints the **Linnhoff-Flower problem table**
cascade row by row — the glass-box heart of the method — and reports
`pinch.Q_H_min_kW` / `Q_C_min_kW` / `T_pinch_K` (+hot/cold ends) beside
the honest current-vs-target line (what the unintegrated duties actually
consume).  `reports/pinch/compositeCurves.csv` carries the hot/cold and
shifted composite polylines for plotting.  **P2 (ratified + built
2026-08-03)** adds the candidate-match ANALYSIS table
`reports/pinch/candidateMatches.csv` — exhaustive hot×cold pairs per
region, the exact counter-current end-approach bound, the CP rule binding
only AT the pinch — plus the coursework violation diagnostics (heater
below / cooler above the pinch).  Every feasible row whose full duty keeps the energy targets is a
"thermodynamically admissible candidate"; one that is temperature-feasible but
raises the targets (several pinches; or a stream's pinch-end used up) is
flagged with `targetPenalty_kW` and `maximumTargetPreservingDuty_kW`, from the
problem table recomputed after the match (KPI `candidates_mer_compatible`;
witness `pinch02_two_pinches_mer`); the word "optimal" never appears
(gate-enforced).  The pass ANALYSES only — it never rewrites the network
(P3 area/cost targets stay deliberately not built;
`docs/design/pinch-programme-scope.md`).  (This paragraph said "P2 …
deliberately not built" until 2026-08-10 — written before P2 shipped and
never updated, the exact staleness this audit hunts.)
Its method hypotheses (constant CP per segment, the latent slice, first
non-utility stream pairing) are stated in `PinchPass.H`.  Witness:
`tutorials/steady/heat/pinch01_four_stream_classic` (107.5 kW / 40 kW /
pinch 90 °C hot — hand-worked in the case header); gate `check_pinch_p1`.

**Economic sensitivity (tornado, 2026-10-12)** — an opt-in
`economics { sensitivity { ... } }` block in `system/postDict` moves each
declared input ALONE to two declared ends (`relative` fractions or `absolute`
values) and prices the plant again on the same converged run: the FCI (its
ends may be the declared `accuracyBand`, which until then was printed beside
the capital and reached no NPV), any price `constant/economics` declares, any
allocated utility's bill, the labour rate, the discount and tax rates and the
stream factor.  Every bar goes through the ONE cash-flow function the base
appraisal uses (`appraise` in `EconomicsPass.cpp`), so the working capital,
COM_d's 0.180 FCI, depreciation and the start-up years follow each input as
they follow the base.  Published as a console table sorted by NPV swing,
`economics.sens_*` KPIs and `reports/economics/sensitivity.csv`, each headed by
the statement that a sensitivity is not an uncertainty analysis; since
2026-10-17 also as the result's `economics.sensitivity` block, which the GUI
draws as a tornado in Reports (the engine's rows and order, nothing
recomputed).  An outer
`sweep` varies flowsheet paths only; this block is the route for prices, rates
and the capital.  Witnesses: the two `ammoniaPEQ02_feasibility*` cases; gate
`check_economic_sensitivity` (recomputes ends from the published
`cashFlow.csv`, and holds the cash flow to one home in the source).

**One row per physical stream (steady)** — `streamTable.csv` draws one row per
pipe, under its QUALIFIED IDENTITY, and that row set is exactly the canonical
manifest's (`choupoSolve --manifest`) — the same set the state model gives a
file to, so the table and the `0/` tree cannot disagree about how many streams
a plant has.  `result.streams` is keyed by every NAME a stream answers to,
because a golden, a case file and a canvas edge each speak a different one, and
until 2026-09-07 the table emitted a row per KEY: 52 rows for 25 pipes on the
flagship plant, twenty-one of them two or three times with byte-identical
numbers.  The identity is the row because it is the only candidate present for
every stream and colliding for none — a plant label is absent on a stream that
never leaves the plant, and a bare sector label collides (`DRYING.Vapour` and
`FERMENTATION.Vapour`).  Record:
`docs/design/one-row-per-physical-stream.md`.

**Label, sector and crossing (steady, sectored plants only)** — on a case whose
units carry a stamped sector, `streamTable.csv` carries a `label` column after
`role` — the plant's OWN outlet name for the stream (`DRYING.DryPowder` is
labelled `Powder`), blank when the stream never leaves the plant, and present
only when some stream carries one — then two more: `sector`, the folder the stream's state file actually lives in — the
ownership rule's own answer, ASKED of `StreamOwnership::ownershipPath` rather
than restated, so it is the LOWEST LEVEL of the case containing every endpoint
of that stream (`MAIN` for a plant inlet or a sector crossing, the sector for
a stream internal to one) — and `crossing`, `FROM->TO` when the producing and
consuming units sit in different sectors and empty otherwise.  Until
2026-09-07 the column re-derived the retired producer rule under a comment
saying it could not disagree with the folder; it disagreed the day the rule
changed.
They exist because the wiring of a sectored plant is in the root
`connections {}` block (topology, which never lives in a state view) while
the state is scattered one folder per sector, so nothing showed the crossings
together.  Both are fed by the STAMPED `FlatUnit::sector`, never by splitting
a dotted unit name.  **A case with no sectors gets none of the three** — an
empty column would claim a structure that is not there (the 2026-09-04
ruling; verified byte-identical — 78 of the 82 corpus cases that publish a
stream table are byte-identical across their WHOLE run-output tree, and the
two that differ are the two sectored plants).  A bare report label is resolved to the
stream it names through the declared alias bridge, and a stream the flat
topology does not know at all gets an empty cell rather than `(no sector)`,
which is a fact about a unit at the plant root.  The author-facing home for
these two columns is `docs/ai/stream-state.md` §8.  Records:
`docs/design/a-sector-recovered-by-splitting-a-name.md` and
`docs/design/a-stream-belongs-to-the-graph-that-contains-both-ends.md`.

**Phase split (steady)** — `streamTable` writes a second artefact,
`phases.csv`, whenever a stream carries more than one phase: one row per
(stream, phase, component) in kmol/h, phases named `aqueous` / `organic` /
`solid`.  It is long-format because the phase set differs per stream, and it
exists ONLY when there is something to say — a case with one fluid phase and
no crystals gets no file.  The **aqueous side is derived by subtraction**
(the fluid minus the organic), exactly as the stream files store it: the
engine keeps one home for the split, so the pair cannot drift.  Without it
the table's single row per stream reported flash19's liquid — two liquids
plus a precipitate, 91 % of its benzene in the organic — as though it had one
phase.

**Element balance (steady)** — `elementBalance` is the plant-boundary ATOM
conservation diagnostic, its own artefact beside the mass balance (rows are
ELEMENTS in kmol-atom/h; the mass balance's rows are components — different
domains).  In a reacting flowsheet the species change across the boundary but
the atoms cannot: this catches a chemically wrong stoichiometry a total-mass
balance would bless.  Atoms come from THE shared formula parser
(`src/thermo/ElementComposition` — nested groups, hydrates `:`/`·`, ionic
charge, D/T isotopes; the `elementalComposition` choupoProps op is its
glass-box surface).  A species whose formula refuses withholds ONLY the
elemental claim, naming itself; the mass balance stays available.  The
`spreadsheet` report carries the matching "Element Balance" sheet.

A substance WITHOUT a single molecular formula (an assay cut, a polymer, a
mixture) may declare its composition in its component `.dat` — validated at
read, refused loudly when malformed:

```
elementalComposition
{
    basis                    massFraction;       // or formulaUnit
    massFractions            { C 0.85; H 0.148; }   // kg/kg
    unaccountedMassFraction  0.002;   // MANDATORY here, even when zero
}
provenance
{ elementalComposition { origin measured; method "ultimate analysis ..."; } }
```

`formulaUnit` declares exact `atomCounts{}` instead (legal only when the MW
IS that unit's molar mass — verified); a parseable `formula` stays the
operational source and, when both are present, must agree with the block
within a named tolerance (divergence refuses).  `unaccountedMassFraction > 0`
marks every consuming balance **PARTIAL** — the declared elements are shown,
but no complete elemental closure is ever stamped.  A sample's ultimate
analysis is case-local data (the `constant/components/` overlay), never a
universal standard.

**Dynamic balance ledger (choupoCtrl)** — the open-system laws
`M(t)−M(0) = ∫(ṁ_in−ṁ_out)dt` and, per element, `N_e(t)−N_e(0) = ∫(...)dt`,
integrated IN the engine's time loop by trapezoids on ACCEPTED states (the
adaptive integrator commits each accepted step before the ledger sees it; the
fixed-step order is controller → left sample → step → right sample, so no
area crosses an MV discontinuity).  Artefacts: `balanceTrajectory.csv` (wide:
mass + one residual series per element, starting at t = startTime) + the
`balanceTrajectory.meta` sidecar with per-claim availability and reasons;
KPIs under `kpis.balance`.  Claims are honest: toy formulas withhold the
elemental claim; the current `dynamicCSTR` energy equation is a
Cp/convective model, not the exact derivative of a stored U(n,T) or H(n,T),
so the physical first law stays UNAVAILABLE with that named reason until the
model is reformulated.  The GUI's "Dynamic balance" and batch "Campaign
balance" plots draw these engine-owned numbers verbatim — no physics in the
front-end.

**Tracer experiments (choupoCtrl, 2026-08-23)** — two measurement blocks in
`system/controlDict`, both integrating the OUTLET tracer molar flow of a
declared unit on the same accepted-step trapezoid as the balance ledger.
`rtd { unit; tracer; }` publishes the response moments (`kpis.rtd`: area,
t̄ = S1/S0, σ² = S2/S0 − t̄², plus a truncation-honesty ratio) and the E(t)
curve (`reports/rtd/E.csv`); the engine measures, it never deconvolves — the
case header does the τ arithmetic.  `frequencyResponse { unit; tracer;
reference <sineController> XOR frequency; discardCycles; fitCycles; }`
least-squares fits a + b·sin + c·cos over the fit window and publishes
amplitude, phase and an unexplained-variance residual (`kpis.
frequencyResponse`) — with `reference`, the frequency is read from the drive
itself (one datum, one home), which is what lets an outer sweep vary the
drive alone and each pass's fit window follow its own period.  The sweep
driver's `linkedTargets` writes the swept value to listed sibling paths in
lockstep (the Bode case's carrier mirror).  Witnesses with closed-form
anchors: `ctrl18_rtd_pulse_cstr` (Levenspiel moment additivity, t̄ and σ²
within stated truncation of the exact values), `ctrl19_freq_response_cstr`
(AR = 1/√2, φ = −45° at ωτ = 1) and `ctrl20_bode_cstr` (the four-point Bode
table, phase bias verified to follow the ω·Δt/2 half-sample formula at every
frequency).  Dynamic units are NOT chained unit-to-unit (each reads its own
declared feed), so tanks-in-series awaits the routing slice — said here so
nobody reads the single-vessel witnesses as more.

---

## 7. Multi-sector flowsheets

`unit ⊂ sector ⊂ plant`, a recursive `flowsheetDict` shape (leaf: `type` +
`operation` + `inputs ( … )` / `outputs ( … )`, with a `boundary { inlets;
outlets; }` block accepted as the legacy spelling; composite: `sectors` +
`connections` + `boundary`),
`Flowsheet::flattenNode` descends with namespacing, and folder-level
`controlDict` / `thermoPhysPropDict` / `constant/components` walk UP the tree so a
sector runs isolated AND the full plant runs.

---

## 8. Standard database catalogue

### `data/standards/components/`

The catalogue SIZE is generated, never written here: read
`generated/releaseInventory.json` (or run `bin/curate/release_inventory.py`).
This section describes the SHAPE of a component record; the count it used to
carry said 56 while the tree held several times that.

benzene, toluene, water, ethanol, methanol, nHexane, aceticAcid,
ethylAcetate, nButanol, **CO, CO2, H2, CH4, O2, N2, NO** (the seven
added for the Gibbs reactor), plus three synthetic-VLLE audit components
(`compA`, `compB`, `compC`), plus three non-volatile solutes for the membrane
work: **NaCl, glucose, MgSO4**.  Volatile components carry MW, Tc, Pc, ω, Tb,
Hvap_Tb, Vliq, Antoine, idealGasHeatCapacity (polynomial), liquidHeatCapacity
(polynomial when applicable), and **optionally** a
`standardThermochemistry { dHf_298; s_298; phase; }` block (the `phase` keyword ---
`gas` / `liquid` / `solid` --- declares in which phase `dHf_298` is tabulated
and is mandatory for any new component; see theoryGuide §"Which rung does the
data file pin?" and ai/thermo.md).  Non-volatile solutes carry MW +
`nonvolatile true;` + `dissociation nu;` (van't Hoff factor for osmotic
pressure); Antoine and Cp blocks are not required on solutes and the VLE
machinery treats them as K_i = 0.

### `data/standards/assets/`

ONE flat home for every piece of equipment-side material (Migration 4,
2026-07-16); a record says WHAT it is in its own `kind` field rather than by
which folder it sits in.  `grep kind data/standards/assets/*.dat` is the
authority on the lineup; the kinds and what each record carries:

- **`constructionMaterial`** — carbonSteel, SS304, SS316, aluminium.  ρ, F_M
  (Guthrie), σ_y, maxT, maxP.
- **`RO`** / **`NF`** — SW30HR (the seawater-RO archetype), NF270 and
  NF270_dspmde (loose-NF, the second carrying the DSPM-DE parameterisation).
  Two CASE-LOCAL NF270 records (membrane12/13) carry the per-ion permeances of
  Fernández de Labastida & Yaroshchuk 2021 (CC BY) for the `SDEM` transport law.
  Each carries A_w (water permeability, m/(s·bar)) + a
  `permeabilities { <solute> <B_s>;... }` sub-dict with the per-solute
  solution-diffusion permeability B_s (m/s) + ratings (P_max, T_max, pH range,
  nominal MWCO).
- **`membraneModule`** — NF270-4040, SW30HR-380 and the SEPA_CF laboratory
  cell (2026-09-16): the ELEMENT a case names instead of typing its channel
  geometry (`module <name>;`).  `format spiralWound | flatSheetCell` (a flat
  cell has ONE membrane face, so W = A/L and not A/2L), the active area, the
  channel height, the spacer porosity, the leaf length, the manufacturer's
  `limits {}` — CHECKED against the run and ANNOUNCED when exceeded, never
  refused — and the sheet's own `ratedTest {}`.  A value the document does not
  state is `origin estimated; reviewStatus unverified;` with a note saying how
  to verify it, announced on every run that reads it.  `module` beside inline
  geometry refuses by name.
- **`IEM`** — CMX_AMX, the cation/anion ion-exchange membrane pair used by the
  electrodialysis units.
- **`edStack`** — EUR2C-7P18 (the bench unit of Geraldes & Afonso 2010) and
  EurodiaED-100P-50 (2026-09-16): the STACK a case names (`stack <name>;`)
  instead of typing its hardware — the membrane pair, the cell pairs, the
  active area (which IS the cell-pair area of the whole stack), the channel
  and spacer, the hydraulic passes, the stack's own Sherwood correlation with
  its Reynolds validity band, and any `limits {}` its source states.
  Declaring any of that beside `stack` refuses by name, `linearVelocity`
  included: the crossflow velocity is derived from the diluate flow and the
  channel section.  A record that names no membrane pair requires the CASE to
  name one, and one that names a pair refuses a case that also does — the
  RECORD decides which way the refusal points, and what a record leaves out
  is a fact about its source rather than a gap.
- **`adsorbent`** — zeolite13X, zeolite5A, activatedCarbon: the isotherm and
  bed properties the fixed-bed and TSA cases run on.
- **`ionExchangeResin`** — SAC_Na, the strong-acid resin of the softener.

### `data/standards/utilities/` (10)

Plant utilities — a curated catalogue of heating + cooling + **power** services.
Each `.dat` entry carries `tier` (heating / cooling / **power**), `mechanism`
(condensation / sensible / evaporation / **electrical**), the loop fluid
(`components` + `state` + `P` + `T_in` + `T_out`), an energy density `dutyPerKg`
(J/kg delivered), a unit cost (`cost` €/GJ at a tagged `costYear`), and an
optional `driveEfficiency` (the power tier's motor/generator efficiency).
Default lineup: **steamLP / steamMP / steamHP** (saturated water vapour at
2.5 / 11 / 41 bar), **coolingWater** (25→35 °C), **chilledWater** (7→12 °C),
**dowthermA** (sensible hot-oil loop 350→270 °C), **hitecSalt** (sensible
molten-salt loop 500→400 °C), **refrigerationPG** (PG-30 brine 0→5 °C),
**refrigerationNH3** (boiling ammonia at its normal boiling point, −33.3 °C
— an evaporation service, so `T_out` equals `T_in`; it is what reaches the
250 K flash of an ammonia synthesis loop, where no brine can), and
**electricity** (grid power, ~0.10 €/kWh).  The `utilityAllocation` report
tallies the power tier too: pump/compressor MOTORS draw grid electricity
(`W_shaft / driveEfficiency`), a turbine GENERATOR (`electricLoad`) feeds it
back (`W_electric`, a credit), and shaft work supplied by a WIRE
(turbine→compressor) is mechanical and skipped — so a combined cycle shows a
net electricity CREDIT.  A case author writes
`PlantSteam { utility steamLP; F 60 kmol/h; }` in a stream block: the parser
pulls every catalogue field as a default (user keys override), marks the
stream's `category` to the utility name, and the `utilities` report aggregates
kg/s, MW and €/h by category.  Three "pseudo-component" entries support the
non-water utilities: **dowthermA**, **hitecSalt**, **propyleneGlycol30** under
`data/standards/components/` — Cp polynomials fitted from Dow TDS data,
Sohal et al. INL/EXT-10-18297 (Janz 1981 correlations), and Mokon's PG
datasheet, respectively.

---

## 9. Known limitations

* **LL flash for symmetric γ-models** would collapse to the K=1
  saddle if attempted via Newton-on-fixed-point or SS (both trapped
  there).  The `IsothermalFlash` LL path uses direct Gibbs-energy
  minimisation on the simplex via Nelder-Mead with multi-start
  instead.  Direct minimisation cannot fall into saddles
  of g (it samples g values, not roots of its gradient).
* **3-phase VLLE flash** verified after a multi-start audit fix.  The objective
  function (vapour ideal-gas Gibbs + γ-φ liquids + pure-liquid reference) was
  audited line by line --- formulas are correct.  The real bug was in the
  multi-start seeding: for ternaries the original component-by-component bias
  produced negative x_β via mass balance and every Nelder-Mead start returned
  the infeasibility penalty (1e8) on the first evaluation, paralysing the
  optimiser.  The fix in `IsothermalFlash.cpp` replaces the binary-style
  `buildStart` with `pushDerivedStart`: for each (β_V, β_α) candidate it derives
  y by mass balance from hand-chosen extreme x_α and x_β, and only adds the
  start to the list if every y_i is feasible.  With this fix the algorithm finds
  3-phase coexistence cleanly when it is the Gibbs-global minimum (verified on
  `vlle03_audit_artificial` --- 3 components with Psat_C ≫ Psat_A, Psat_B and a
  strong A-B LL gap; the result has V rich in C, Lα rich in A, Lβ rich in B,
  all three β > 18 %).  The earlier failures with water/butanol (binary) and
  water/ethanol/n-hexane were *not* solver bugs --- those hand-tuned NRTL
  parameter sets do not exhibit a Gibbs-minimum 3-phase regime at the (T, P)
  values tried.
* **NRTL distillation** with azeotrope is unstable in the bubble-point
  method (Wang-Henke) — it can pass through the ethanol/water azeotrope
  non-physically.  **RESOLVED**: select `model simultaneous;` on the column
  for the rigorous MESH Newton, which converges on azeotropic systems (tutorial
  `column03_azeotrope_mesh`).  Wang-Henke remains the default for ideal systems
  (faster to set up, no Jacobian).
* **Bubble-point distillation is slow** (O(100-500) outer iterations).
  The `simultaneous` method converges in ~5-6 Newton iterations
  (quadratic) — prefer it when speed matters.  Acceptable pedagogically; not
  for industrial-scale columns.

---

## 10. Roadmap ahead

| | |
|---|---|
| next | **Phase-change Rankine bottom cycle**: a real liquid leg --- pump → BOILER (boils water→steam; the HRSG with phase change) → steam turbine → condenser → pump.  Needs a multi-phase `boiler` unit op (the current heater/HX are sensible-only).  The combined-cycle shaft-split + HRSG ship (`combined02_brayton_rankine_shaft`); this closes the bottom cycle's phase change. |
| future | Liquid viscosity by group contribution; electrolyte transport; multi-component Pitzer (mixed-salt brines). |
| future | More solids unit ops: secondary nucleation (j > 0) in the FVM crystalliser; agglomeration and breakage kernels in the population balance. |
| future | Mathias-Copeman α-function refinement for the cubic EoS (CO2 near-critical accuracy). |
| big | **Equation-oriented sparse Newton for full flowsheet.**  Deliberately deferred: full EO conflicts with the glass-box pedagogy + needs hand-rolled sparse algebra + only pays off at industrial scale.  The Pareto step (Newton-on-tears) ships.  If pursued, do EO as an OPT-IN alternative mode (`solver eo;`) alongside SM, to TEACH the SM-vs-EO contrast --- each unit op gaining an optional `residuals()`, started small.  Not an SM replacement. |
| > v1  | Membrane NF/RO unit op refinements (research bridge). |
