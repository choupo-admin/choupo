/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  Abstract solver adapter.  Same interface for MockAdapter (Phase 1),
  WasmAdapter (Phase 1.5) and RemoteAdapter (Phase 4).

  RunResult carries both the streaming log (for the Log tab) and
  structured arrays / tables (for the Streams + Plots tabs).
\*---------------------------------------------------------------------------*/

import type { MembraneBank } from "../case/membraneBank.js";
import type { GmpBuilding } from "./buildingPayload.js";
import type { PhaseSplitScanBlock } from "./phaseSplitPayload.js";
import type { PostProcessingBlock } from "../case/postProcessing.js";
import type { BatchPlan } from "./batchPlanPayload.js";
import type { PanelReport } from "./panelPayload.js";
import type { PropertySourcesReport } from "./propertySourcesPayload.js";
import type { CaseFiles } from "../case/types.js";
import type { DynamicInstants } from "../case/dynamicInstants.js";
import type { BedProfiles } from "../case/bedProfiles.js";

export interface StreamResult {
  name: string;
  role: "feed" | "intermediate" | "product";
  /** True for a feed consumed ONLY by observer units (a saturation calc
   *  declaring `outputs ( )`): a state under observation, not matter
   *  crossing the boundary.  The balance surfaces skip it -- counting it
   *  showed bubbleT01 as a 100 % mass-balance violation.  Mirrors the
   *  engine's one-home rule in src/reporting/Topology.H. */
  observed?: boolean;
  /** OVERALL molar flow in canonical SI: kmol/s -- the stream's whole
   *  material inventory, solids included, exactly what converged/<stream>
   *  stores as componentMolarFlows.  ONE STREAM, ONE SEMANTICS (ruled
   *  2026-08-08): this field used to carry the engine-internal fluid-only
   *  flow, which made the phase decomposition read as failing to close. */
  F: number;
  /** Temperature in canonical SI: K */
  T: number;
  /** Pressure in canonical SI: Pa */
  P: number;
  /** Vapour fraction OF THE FLUID PORTION (0 = pure liquid, 1 = pure
   *  vapour, 0..1 = two-phase).  It deliberately says nothing about a
   *  solid the stream also carries -- the phase decomposition owns the
   *  physical state; vf answers only the vapour question.  Authoritative
   *  -- written by every flash / saturation / column unit. */
  vf?: number;
  /** OVERALL molar enthalpy [J/mol] on the elements/formation datum:
   *  total enthalpy flow over total molar flow, so H and H_kW are one
   *  consistent pair (H_kW = F*H) rather than a fluid-only H beside an
   *  overall H_kW.  Absent for streams whose thermo blocks can't be
   *  evaluated. */
  H?: number;
  /** Total FLOW enthalpy [kW] over the OVERALL material (a solid
   *  product's crystals included).  = F*H.  The boundary energy balance
   *  reads this.  Absent => fall back to F*H. */
  H_kW?: number;
  /** OVERALL mass flow in canonical SI: kg/s (fluid + solid).  Optional
   *  --- only present when the solver emitted `F_mass`. */
  F_mass?: number;
  /** Utility category (populated by `utility <name>;` in a stream block).
   *  Non-empty means this stream is a plant utility -- the GUI uses it
   *  to differentiate visually (dashed grey edge, chama/floco terminal
   *  icon) and to populate the utility-consumption report. */
  category?: string;
  /** THE OTHER NAMES A STREAM ANSWERS TO.  The engine emits one entry per
   *  NAME -- the qualified identity, the bare sector label the relabel pass
   *  mints, the plant's own boundary label -- because a golden, a case file
   *  and a canvas edge each speak a different one and all three must resolve.
   *  On a label entry this carries the identity it copies; a surface that
   *  draws a TABLE skips those, so one physical stream gets one row.  The
   *  engine decides the equivalence (`SimulationResult::boundaryAliases`); the
   *  GUI only applies it, or the rule would have two homes. */
  aliasOf?: string;
  /** The DOMAIN'S OWN outlet name for this stream, where the plant declared
   *  one (`DRYING.DryPowder` -> `Powder`).  Set on the IDENTITY, so the table
   *  can draw the author's boundary vocabulary as a column beside the row.
   *  Absent means this stream carries no plant-boundary name -- a fact about
   *  the flowsheet, not a gap. */
  boundaryLabel?: string;
  /** The DECLARED utility circuit this stream belongs to (`utilities ( ... )`
   *  in the flowsheetDict), decided by the engine and only carried here.
   *  A surface that must present the PROCESS material apart from the
   *  auxiliary circuits groups by this -- ammonia02's cooling water is 99.2 %
   *  of the mass crossing its boundary, so a plot drawn on the total scope
   *  shows nothing else.  Absent on every stream of a case declaring none. */
  utilityCircuit?: string;
  /** OVERALL mole fractions -- the whole material inventory, a
   *  precipitated crystal's share included (flash19: the stream's CaCO3
   *  is dissolved + crystal, and this says so).  Sums to 1. */
  composition: { [component: string]: number };
  /** Total solid-phase mass flow in canonical SI: kg/s -- an explicitly
   *  named PART of the overall material above, never a second inventory.
   *  Per-component solid mass [kg/s] in `solids`. */
  F_solid_mass?: number;
  solids?: { [component: string]: number };
  /** Particle-size distribution of the solid phase.  Populated by
   *  units that produce a distribution (MSMPR/FVM crystalliser,
   *  spray dryer, cyclone-fed cut, bag filter cake, ...).  `diameter`
   *  bin centres in metres; `massFrac` fraction of total solid mass
   *  per bin (sums to 1).  Absent for solid-bearing streams whose
   *  producer does not compute one (e.g. equilibrium crystalliser). */
  psd?: {
    diameter: number[];
    massFrac: number[];
    /** Class edges [m] (n+1, the first 0 = the pan) when the stream lives on
     *  the case's size grid (`sizeGrid {}`, DEV.md 4c C361). */
    edges?: number[];
    /** The moments, computed by the ENGINE from one home (`psdMoments`):
     *  mass-passing sizes and the Sauter mean [m], S_v [m2/m3].  The GUI
     *  draws them and never recomputes them. */
    moments?: { d10: number; d50: number; d80: number; d90: number;
                d32: number; Sv: number; edgesInferred: boolean };
  };
  /** Components genuinely PRESENT in this stream that carry NO elements-datum
   *  enthalpy (no standardThermochemistry, no aqueous-ion reference).  When non-empty,
   *  H / H_kW are absent BY MISSING DATA, not by composition -- the energy
   *  balance must REFUSE and name these, never silently skip the stream.
   *  Absent for fully-curated streams (and for run logs from an older solver
   *  that did not yet emit the field). */
  H_missing?: string[];
  /** The SPECIATION the thermo package solved for this stream: the ions the
   *  apparent components resolve into, in the aqueous phase.  Report-only,
   *  exactly as on disk (converged/<stream>, nested under phases.aqueous):
   *  `composition` above stays the APPARENT material and is untouched by it.
   *  `flows` in kmol/s, the same basis as F.  Absent on a stream with no
   *  chemistry -- and on every stream of a non-reactive case. */
  speciation?: {
    network: string;
    basis: string;
    pH?: number;
    flows: { [species: string]: number };
  };
  /** The SECOND LIQUID, per component [kmol/s] -- the ORGANIC side ONLY,
   *  exactly as the engine stores it.  The aqueous side is derived by
   *  subtraction (overall F*z minus the solid's molar share minus this),
   *  so the decomposition closes by construction instead of by
   *  independently-rounded vectors agreeing: one home, no drift.
   *  Absent when the package declares no second liquid, or declares one that
   *  is not PRESENT -- the absence of a phase, never a phase of zero. */
  organicLiquid?: { [component: string]: number };
}

export interface ConvergenceCurve {
  label: string;
  residuals: number[];
}

/** One choupoProps operation's structured diagnostics (a flat key->number
 *  map straight from the engine's `operationResults` JSON).  For a
 *  `fitParameters` op this carries chi2 / reduced chi2 / RMS, the
 *  per-parameter standard error + 95% (Student-t) CI under `fit.<i>.*`, the
 *  parameter correlation matrix under `corr.<i>.<j>`, and identifiability
 *  flags (cond_JtJ, max_abs_corr, params_at_bound).  The GUI Fit view maps
 *  index <i> back to its parameter path via the propsDict it already holds. */
export interface OperationResult {
  name: string;
  type: string;
  diagnostics: { [key: string]: number };
  /** The op's OWN ranking of its answer (which diagnostic keys are the
   *  headline) -- emitted by the engine's headline(); shown first/emphasised
   *  in the Results epilogue.  Absent = show all equally. */
  headline?: string[];
  /** The WHY behind the decision: model used, author rationale, source
   *  ("fitted"/"literature"/"assumed"/"undeclared"). Feeds the decision ledger. */
  provenance?: { [key: string]: string };
  /** The CURATION axis: what MATURITY this answer claims, as words.
   *
   *  `verdict` is one of validated / notValidated / heldOutPerformed /
   *  validationRefused / notClaimed, computed by the engine from a held-out
   *  pass against a band declared BEFORE the fit, plus the band itself
   *  (`acceptanceMaxAADPct`, its unit word `acceptanceUnit` -- `percent` or
   *  `points`, the unit of the statistic it judges, DEV.md 4c C172 -- and
   *  `acceptanceOrigin`) and the evidence partition's `partitionFingerprint`.
   *
   *  It is a DIFFERENT question from the identifiability verdict FitStatsPanel
   *  already draws, and the two must never be merged: identifiability asks
   *  whether the parameters are separately determined, this asks whether the
   *  model survived evidence it never saw.  A fit can be green on one and red
   *  on the other.
   *
   *  Absent = the op claims no maturity (not "the block did not run" -- every
   *  op that computes a verdict publishes one, `notClaimed` included). */
  curation?: { [key: string]: string };
  /** Each diagnostic's unit as the op declares it (`diagnosticUnit`), for
   *  the keys that have one -- a number drawn with its unit, never a guessed
   *  one (DEV.md 4c C154).  Absent = the engine published none. */
  units?: { [key: string]: string };
  /** The op's own NON-ZERO return code; absent = it ran to its end.  The run
   *  status, kept apart from the status of the evidence (`curation`). */
  rc?: number;
  /** Record values the op read and did NOT use (DEV.md 4c C154): the record it
   *  came from (`membrane <name>`), the key, and the engine's reason -- e.g. a
   *  membrane's `A_w` when the bench imposes the flux.  Absent = none claimed. */
  inactiveProperties?: { source: string; key: string; reason: string }[];
}

/** Provenance of a raw experimental dataset (B1): where the lab data came from. */
export interface ExperimentalDataset {
  name: string;
  kind: string;
  component: string;
  source: string;
  citation: string;
  nPoints: number;
}

/** One model-vs-measured deviation, computed by the engine (the "validation
 *  weapon").  `aadAbs`/`aadRelPct` are null when not meaningful or status != ok
 *  (a wrong AAD is worse than none).  See choupoProps AadCompare. */
export interface AadRecord {
  model: string;
  property: string | null;
  kind: string | null;            // temperature | fraction | relative | null
  aadAbs: number | null;
  aadAbsUnit: string | null;
  aadRelPct: number | null;
  nMeas: number;
  nUsed: number;
  nOutOfRange: number;
  nNearZeroSkipped: number;
  nNonFinite: number;
  status: string;                 // ok | partialCoverage | abscissaMismatch | ...
}

/** A validation block: the AAD records of one experimental{} entry's models
 *  against its measured dataset.  Feeds the Comparison view's data-vs-models
 *  decision ("see, then decide" -> now with a NUMBER). */
export interface ValidationBlock {
  dataset: string;
  abscissa: string;
  aad: AadRecord[];
}

/** Provenance of one binary-interaction pair: HOW it resolved and the file it
 *  came from.  The `source` path itself reveals the owning node
 *  (".../SEPARATION/constant/..." vs ".../standards/...").  `provSource` is the
 *  file's own provenance.source ("placeholder"/"literature"/"fitted"/...).
 *  Feeds the foundation navigator + pair-coverage matrix. */
export type PairOrigin =
  | "literature" | "regressed" | "predictive" | "estimated"
  | "assumed" | "placeholder" | "unattributed";

export interface Range { min: number; max: number; }

export interface ValidityDomain {
  temperature?: Range;
  pressure?: Range;
  composition?: Record<string, Range>;
  note?: string;
}

/** The auditable record of a human promoting past a diagnostic (E2):
 *  reason and authorship travel to every consumer, never reduced to a flag. */
export interface PromotionOverride {
  identifiable: number;
  reason: string;
  by: string;
  date: string;
}

export interface PairResolution {
  model: string;
  i: string;
  j: string;
  /** "inline" | "perNode" | "caseRoot" | "standard" | "idealDefault" */
  status: string;
  source: string;
  provSource: string;
  /** The TYPED provenance class (forum #77/#79): ranking/badge policy uses
   *  THIS.  provSource stays the raw source label / legacy detail.  All audit
   *  fields are optional: absent on results emitted before they existed. */
  origin?: PairOrigin;
  method?: string;
  methodVersion?: string;
  validity?: ValidityDomain;
  promotedDespite?: PromotionOverride;
}

/** Per-component thermo coverage: which capabilities the loaded data provides,
 *  so the GUI can show whether a component is flowsheet-ready or a gap. */
export interface ComponentCoverage {
  name: string;
  criticals: boolean;   // Tc, Pc
  psat: boolean;        // Antoine / vapour pressure -> VLE
  vliq: boolean;        // liquid molar volume -> pump / density
  cpIdealGas: boolean;  // ideal-gas Cp -> energy balances
  gibbs: boolean;       // formation data -> Gibbs reactor
  nonvolatile: boolean; // solute with no Psat by design
}

export interface TxyData {
  P: number;
  components: [string, string];
  /** liquid mole fractions of component[0] on the bubble curve */
  xBubble: number[];
  /** bubble-point temperature (K) for each xBubble */
  Tbubble: number[];
  /** vapour mole fractions of component[0] on the dew curve */
  yDew: number[];
  /** dew-point temperature (K) for each yDew */
  Tdew: number[];
}

/**
 * 1-D internal profile of a unit op (PFR axial sweep, distillation
 * stage table,...).  `xAxis` names the independent column; every
 * other column is plotted against it.  `markers` are vertical
 * annotations the unit wants drawn (e.g. the column's feed stage).
 */
export interface ProfileMarker {
  x: number;
  label: string;
}

export interface UnitProfile {
  unit: string;
  xAxis: string;
  columns: { [name: string]: number[] };
  markers?: ProfileMarker[];
}

/** One fired event of a batch campaign (the sequence/Gantt feed). */
export interface TimelineEvent {
  t: number;
  kind: "recipe" | "status";
  action: string;      // transfer | setParameter | <status name>
  detail: string;      // pre-formatted human line
  trigger: string;     // "time" | "when: <unit.q op v>" | "" (status)
  from: string;        // acting unit (transfer source / setParameter unit / status unit)
  to: string;          // transfer destination; "" otherwise
  /** > t: a CONTINUOUS action's interval end (dischargeTo / externalOutlet);
   *  absent for instantaneous events.  The Gantt draws these as bars. */
  tEnd?: number;
}

/*  THE TWO BATCH CAMPAIGN LEDGERS (`transfers`, `energyLedger`).
 *
 *  THE ABSENCE CONTRACT, and it is the honesty half of both interfaces.
 *  `src/result/ResultEmitter.cpp` writes `H_kJ` ONLY when the engine's
 *  `H_valid` is true, and `E_kJ` ONLY when `E_valid` is true; an unpriceable
 *  record instead carries `H_missing` / `E_missing` naming why.  The booleans
 *  themselves are NOT emitted -- measured on the JSON, not assumed -- so on
 *  this side the number's PRESENCE *is* its validity.
 *
 *  Therefore: an absent `H_kJ`/`E_kJ` means UNPRICEABLE, never zero.  A reader
 *  that writes `r.E_kJ ?? 0` fabricates a closed balance out of a refusal, and
 *  the corpus contains both states at once -- `still06_ledger_mixed_validity`
 *  has priceable and refused records on the same vessel, and three adsorber
 *  cases publish a record whose E_kJ is EXACTLY 0, which is a measurement and
 *  not an absence.  Defaulting the one to the other makes them the same
 *  picture.  `campaignLedger.ts` is the ONE home that reads these. */

/** One material edge of the campaign: a discrete recipe `transfer`, one
 *  window of a continuous `dischargeTo`, an `external` outlet, an
 *  `externalIntake`, or a `feedAmendment` (a re-declared feed's datum jump).
 *  `kind` is the engine's own stable word -- NOT validated against a list
 *  here, see campaignLedger.ts. */
export interface TransferRecord {
  tStart: number;
  tEnd: number;
  from: string;
  to: string;
  kind: string;
  /** The engine's own one-line reason this stream exists (named streams and
   *  unrouted outlets, C258).  Absent for a plain transfer.  Drawn verbatim,
   *  never composed on this side. */
  why?: string;
  /** kmol moved, per component. */
  dn: { [component: string]: number };
  /** Transported enthalpy (kJ), integrated at each package's own instant and
   *  temperature.  ABSENT = the engine refused to price this edge. */
  H_kJ?: number;
  /** Named species/reasons the price is missing.  Present with `H_kJ` absent. */
  H_missing?: string[];
}

/** One SEGMENT of constant physics on one vessel.  A recipe `setParameter`
 *  closes the running segment and opens a new one, so `E_kJ` is always an
 *  EXACT integral over an interval the stated `basis` covers. */
export interface EnergyRecord {
  tStart: number;
  tEnd: number;
  unit: string;
  /** The engine's own stable word (`reaction`, `reboiler`, `condenser`,
   *  `adsorption`, `latent`, `impulse`, `wallHeat`, ...).  Deliberately typed
   *  as a free string: the canon in `SimulationResult.H`'s comment is STALE
   *  (measured 2026-09-20) and nothing in the engine reads it, so a closed
   *  union here would be a second stale home. */
  kind: string;
  /** SIGN IS DIRECTION: > 0 is heat ADDED to the vessel.  ABSENT = the engine
   *  refused to price this segment; 0 is a priced, genuinely zero duty. */
  E_kJ?: number;
  /** Named reasons the price is missing.  Present with `E_kJ` absent. */
  E_missing?: string[];
  /** The glass-box statement of the physics used.  Present on every corpus
   *  record, including refused ones (where it says so). */
  basis: string;
  /** The process temperature a utility must beat to serve this duty.  Absent
   *  when unknown -- and present on some REFUSED records, so it is not a
   *  proxy for validity. */
  T_service_K?: number;
}

/**
 * Time-series trajectory emitted by the dynamic binaries
 * (choupoBatch, choupoCtrl).  `t` is the time vector (s).  `vars`
 * maps the CSV column name (e.g. "reactor.T", "TC1.MV") to its
 * sampled values, one per t[i].
 */
export interface TrajectoryData {
  t: number[];
  vars: { [name: string]: number[] };
}

export interface EquipmentCost {
  purchased: number;
  bareModule: number;
  totalModule: number;
  currency: string;
  sizeKey?: string;
  correlation?: string;
  factors?: { [k: string]: number };
}

/** One row of the engine's equipment list (`result/EquipmentList`), the rows of
 *  `reports/equipment/equipmentList.csv`.  The GUI draws and prints these and
 *  computes none of them; `null` is a number the item does not have (no
 *  pressure on its sheet, no cost). */
export interface EquipmentListRow {
  tag: string;
  /** The item id (the CSV column is `item`; the JSON key differs so a reader
   *  matching `"item":` finds only the equipment block's rows). */
  itemId: string;
  unit: string;
  sector: string;
  equipment: string;
  installed: number;
  sizeKey: string;
  sizeValue: number | null;
  sizeUnit: string;
  dimensions: string;
  pressureDesign: number | null;
  pressureUnit: string;
  material: string;
  currency: string;
  purchased: number | null;
  bareModule: number | null;
  totalModule: number | null;
  costNote: string;
  tagBy: string;
}

export interface EquipmentListBlock {
  columns: string[];
  rows: EquipmentListRow[];
}

export interface EquipmentItem {
  unit: string;
  /** THE PHYSICAL ITEM this row is, as the engine identifies it
   *  (`EquipmentSizing::itemId()`): the unit name where a unit realises one
   *  piece of equipment, `<unit>/<tag>` where it realises several.  It is the
   *  identity the golden `equipment` kind resolves on, and the only thing that
   *  tells a column condenser from its reboiler. */
  item: string;
  /** The item WITHIN the unit -- `shell`, `trays`, `condenser`, `reboiler`,
   *  `refluxDrum`.  Absent where the unit realises one item, so its ABSENCE is
   *  the positive statement "this unit is one piece of equipment". */
  tag?: string;
  /** THE PLANT TAG (`P-101A`, the engine's `EquipmentTags` rule), the name
   *  this item answers to in the equipment list, the cost table and the
   *  sheets.  NOT `tag` above, which is the item word inside a unit.  Absent
   *  only from a result of an engine before the tags existed. */
  tagNo?: string;
  /** Absent for a flat case, which has no hierarchy to report. */
  sector?: string;
  type: string;
  material: string;
  /** The design ARGUMENT that produced the size -- a residence time, a space
   *  velocity, or the author setting it.  A volume whose rule is invisible can
   *  be reported and not defended. */
  basis?: string;
  values: { [k: string]: number };
  cost?: EquipmentCost;
}

/** One object, one line in the result JSON (`globalEnergyBoundary`), pinned by
 *  the `boundary` golden kind.  Field names are the engine's. */
export interface GlobalEnergyBoundary {
  H_feeds_kW: number;
  Q_boundary_kW: number;
  H_products_kW: number;
  //  Q_boundary_kW TOLD APART (2026-09-12), so a reader can draw the first law
  //  as the equation a student writes -- dH = Q - W -- and not only as its
  //  total.  `Q_heat_kW + W_shaft_kW === Q_boundary_kW` exactly: the engine
  //  accumulates the work and derives the heat by subtraction, so the two
  //  cannot drift from the number they decompose.
  //
  //  OPTIONAL, and the FirstLawPlot says so rather than filling the gap: a
  //  result from an engine before this existed carries neither, and deriving
  //  them here from per-unit KPIs would be the second home the 2026-09-05
  //  slice removed, one level down.
  //
  //  SIGN: + is energy ADDED to the process streams, so the textbook W (work
  //  done BY the fluid) is `-W_shaft_kW` and a turbine's is negative.
  Q_heat_kW?: number;
  W_shaft_kW?: number;
  residual_kW: number;
  //  NULL when the plant supplies no exchanged-energy scale: a percentage
  //  of nothing is not a percentage, and the engine says so rather than
  //  dividing by its numerical floor (2026-09-08 -- the triple-effect
  //  evaporator published -6.16e14 %).  Read `residual_pct_available`
  //  BEFORE this: an older result carries neither and its number stands.
  residual_pct: number | null;
  residual_pct_available?: boolean;
  //  WHAT residual_pct IS A PERCENTAGE OF, published by the engine so no
  //  reader restates it.  Optional: a result from an older engine has
  //  neither, and the panel says so rather than inventing a formula.
  residual_denom_kW?: number;
  residual_basis?: string;
  n_feeds: number;
  n_products: number;
  /** boundary streams with no enthalpy datum -- skipped and announced by the engine */
  n_gap: number;
  /** a fully closed loop: nothing crosses the boundary and the first law is vacuous */
  noBoundary: boolean;
  /** the enthalpy reference every term is on -- "elements" (dHf of formation inside each h,
   *  so no heat-of-reaction term appears in the equation) */
  datum?: string;
}

/** One object, one line in the result JSON (`globalMassBoundary`).  Emitted
 *  ONLY when the case declares a utility circuit: its PRESENCE is the answer
 *  to "was anything declared here?", and a reader that does not find it reads
 *  the single TOTAL scope, which is then the whole balance.  Field names are
 *  the engine's; the closure fields are null when nothing crosses (a closure
 *  needs a boundary, and 0.0000 reads as the gravest violation possible). */
export interface GlobalMassBoundary {
  declared: boolean;
  n_circuits: number;
  total_in_kg_per_h: number;
  total_out_kg_per_h: number;
  total_closure_pct: number | null;
  process_in_kg_per_h: number;
  process_out_kg_per_h: number;
  process_closure_pct: number | null;
  utility_excluded_kg_per_h: number;
  utility_fraction_pct: number;
}

/** One declared tear's loop, as published by the engine (`recycleLoops`). */
export interface RecycleLoop {
  tear: string;
  units: string[];
  streams: string[];
}

export interface RunResult {
  status: "done" | "error";
  log: string;
  /** THE ENGINE'S OWN VERDICT (`converged` in the result JSON): whether the
   *  steady flowsheet -- every unit and every declared tear -- converged.
   *  Absent where the binary publishes none; the run summary then says it
   *  is not published rather than reading `status` in its place. */
  converged?: boolean;
  /** SET ONLY ON A DRILLED-IN SECTOR'S SEEDED RESULT (case/resultSlice.ts):
   *  the sector's name.  The numbers were solved inside the PARENT run, so
   *  `converged` is that run's verdict, not a test of the sector's own, and the
   *  engine publishes no first law for a sector at all.  The strip says so
   *  instead of "not published".  Absent on every real run. */
  inheritedFrom?: string;
  /** ONE ENTRY PER PHYSICAL STREAM.  The engine's payload is keyed by every
   *  NAME a stream answers to, so the flagship plant arrived as 52 entries for
   *  25 pipes; the adapter keeps the identity and moves the other names into
   *  `streamAliases`.  Every surface that TABULATES or SUMS streams therefore
   *  counts each pipe once without a filter of its own -- the alternative was
   *  the same de-duplication rule in eight places. */
  streams: StreamResult[];
  /** The OTHER names, alias -> the identity in `streams` above.  A canvas edge
   *  and a case file speak the author's vocabulary (`Stack`, `Magma`) while
   *  the row is the identity (`DRYING.ExhaustClean`), so a lookup BY NAME
   *  resolves through this.  The engine decides the equivalence
   *  (`SimulationResult::boundaryAliases`); this is its transport, not a
   *  second derivation.  Absent when the case has no labels. */
  streamAliases?: { [alias: string]: string };
  convergence: ConvergenceCurve[];
  /** Per-unit KPIs from the structured JSON (yield, c_sat, supersaturation,
   *  Q_removed,...).  Keyed by unit name as written in flowsheetDict.
   *  Empty / absent on cases that don't have a flowsheet (props runs). */
  kpis?: { [unitName: string]: { [key: string]: number } };
  /** Post-processing computed expressions from the case's variables{} block
   *  (`compute "..."` entries -- W_net, eta_thermal, ...), evaluated by the
   *  solver after the run.  Keyed by variable name.  Feeds the Variables
   *  workspace's "solved value" column. */
  computed?: { [name: string]: number };
  profiles?: UnitProfile[];
  /** Which SECTOR owns each unit, keyed by the flattened dotted unit name
   *  (`CONCENTRATION.Evap1` -> `CONCENTRATION`).  Stamped by the engine at
   *  the flatten seam, where the hierarchy is actually known, and carried
   *  here rather than recovered by splitting the dotted name -- that would be
   *  name identity, right on today's corpus and silently wrong for the first
   *  unit whose name carries a dot for another reason.
   *  ABSENT for a flat case, which has no hierarchy: an empty map would be a
   *  claim about a structure that is not there. */
  unitSectors?: { [unitName: string]: string };
  /** The plant's EQUIPMENT LIST as the sizing and costing passes concluded it:
   *  one entry per sized unit, carrying its owning sector, the design values
   *  (vessel volume, exchanger area, wall thickness, weight...), the BASIS
   *  that produced the size, and -- nested, not in a second array to be joined
   *  by name -- the cost that follows from it.
   *  ABSENT unless the case declares a `sizing {}` block in system/postDict. */
  equipment?: EquipmentItem[];
  /** The equipment list as the engine built it (slice S1 of the plant
   *  document set); absent when the case declares no sizing. */
  equipmentList?: EquipmentListBlock;
  txy?: TxyData;
  trajectory?: TrajectoryData;
  /** OpenFOAM-style real-time INSTANTS harvested from MEMFS after a dynamic run
   *  (choupoBatch / choupoCtrl with `solutionControl { write true; }`): the
   *  per-time holdup state (mole inventory, T, V, conversion) + outlet faces.
   *  Feeds the TIME SCRUBBER -- scrub a time, see the reactor's actual state at
   *  that instant.  Absent for steady runs / solutionControl-off cases. */
  instants?: DynamicInstants;
  /** C706: the profile along each fixed bed at every written instant
   *  (`<t>/<unit>.profile`), by unit.  An engine built before C706 leaves only
   *  the start; absent when the run has no fixed bed. */
  bedProfiles?: BedProfiles;
  /** C482 part 1: the instant directories of a time-integrated run AS FILES
   *  (`<t>/<stream>`, `<t>/internalStates/<unit>`) plus `trajectory.csv`,
   *  for the Case tree (read-only, beside 0/).  CAPPED by the worker: at
   *  most 200 directories, the first and last always, the rest evenly
   *  spread by index; `written` is how many the run wrote, `shown` how many
   *  are here.  Its own field, never folded into convergedFiles. */
  instantTree?: { files: { [relPath: string]: string }; written: number; shown: number };
  /** Per-component molar mass (kg/kmol) emitted by the solver since
   *.  Lets the GUI derive mass fractions w_i locally
   *  (w_i = z_i * MW_i / Sigma_j z_j * MW_j). */
  componentMolarMass?: { [component: string]: number };
  /** Generic bag of CSV files the run wrote into the case directory.
   *  Keys are paths relative to the case root (e.g. "psat.csv",
   *  "scan/Z_co2.csv", "fit_history.csv").  Populated by choupoProps
   *  scans + fits; also redundantly carries trajectory.csv
   *  for the dynamic binaries. */
  csvFiles?: { [relPath: string]: string };
  /** The SOLVED stream-state files the run wrote under converged/ (one per
   *  stream, exactly what a native run leaves on disk beside 0/).  Keys are
   *  case-root-relative ("converged/liquid").  The Case tab shows them
   *  read-only so a browser run's answer is inspectable file-by-file, the
   *  glass-box way -- without this the WASM run wrote the solution into
   *  MEMFS and discarded it with the worker. */
  convergedFiles?: { [relPath: string]: string };
  /*  A STATE VIEW CARRIES ITS UNIT INTERIORS TOO (2026-09-06).  Since a state
   *  directory is a restartable snapshot, `convergedFiles` also holds
   *  `converged/internalStates/<SECTOR>/<unit>` -- ONE file per unit, what it
   *  publishes about its own inside, filed under its own root beside the
   *  streams that bound it.  They ride the SAME field
   *  because they are ONE snapshot: the argument that gave `design/` its own
   *  channel ("no sizing pass" must not read as "did not solve") does not
   *  apply, since an interior only exists where a stream table does.  */
  /** The EQUIPMENT SPECIFICATION SHEETS the run wrote under design/ -- one
   *  Choupo dictionary per physical item, at
   *  `design/<SECTOR>/<unit>/<equipmentTag>` (no sector level on a flat
   *  case), written only when a `sizing {}` pass ran and regenerated whole
   *  on every run.  Keys are case-root-relative, like convergedFiles.  A
   *  SEPARATE field on purpose: convergedFiles' non-empty guard is read as
   *  "the run converged", and "no sizing pass" must stay a different fact
   *  from "did not solve". */
  designFiles?: { [relPath: string]: string };
  /** The run's reports/ tree (balances/, laws/, pinch/, economics/ ...), case-root
   *  relative ("reports/<view>/<file>"), shown read-only in the Case tree (C638).
   *  The CSVs the pages read ALSO stay in `csvFiles`. */
  reportFiles?: { [relPath: string]: string };
  /** A props run's postProcessing/ tree (each view's CSV + JSON), case-root
   *  relative ("postProcessing/<view>/..."), shown read-only and dimmed in
   *  the Case tree (DEV.md 4c C183).  Its own field, like designFiles: no
   *  views must not read as "did not solve".  The CSVs ALSO stay in
   *  `csvFiles`, which the plotting reads. */
  postProcessingFiles?: { [relPath: string]: string };
  /** Per-duty utility allocation from the solver: each heat duty (a unit's
   *  Q, or a column reboiler/condenser port) sized to a plant utility by
   *  temperature level, or flagged carried.  Lets the GUI show "which
   *  utility, how much, how much €" next to the duty. */
  utilityAllocation?: UtilityAllocationRow[];
  /** The plant-boundary FIRST LAW as the engine's energyBalance report
   *  decided it (Σ H feeds + Q_boundary = Σ H products + residual).  The GUI
   *  DRAWS this and computes no balance of its own: until 2026-09-05 it
   *  re-derived Q from the utility allocation and showed the flagship plant
   *  at 372.5 kW (1.79 %) where the engine closes at 34.4 kW (0.163 %) --
   *  two cooling duties no utility served were absent from its sum.  Absent
   *  when the report did not run (or refused): say so, never recompute. */
  globalEnergyBoundary?: GlobalEnergyBoundary;
  globalMassBoundary?: GlobalMassBoundary;
  /** The engine that wrote this result: the `citation` block's version and
   *  commit.  The PFD sheet's title block names it; absent = not published. */
  engine?: { version: string; commit?: string };
  /** Batch campaign timeline: every recipe action that FIRED (with the
   *  trigger that fired it -- the scheduled time or the tripped `when`
   *  condition, verbatim) plus unit status events (a rectifier hitting
   *  refluxMax).  `from` is the acting unit (the Gantt lane); `to` the
   *  transfer destination.  Absent unless the run fired events. */
  timeline?: TimelineEvent[];
  /** The batch MATERIAL ledger: one record per material edge, with the
   *  per-component `dn` and the transported `H_kJ`.  The `timeline` above is
   *  a PROJECTION of this (choupoBatch builds it by iterating these records),
   *  and the projection throws the quantities away -- which is why the Gantt
   *  reads THIS for what moved and what it carried.  Absent for steady runs. */
  transfers?: TransferRecord[];
  /** The batch ENERGY ledger: one record per segment of constant physics on
   *  one vessel.  Absent for steady runs, and absent for a batch run whose
   *  units ledger no segment -- which is a different fact from "no heat". */
  energyLedger?: EnergyRecord[];
  /** Solver "speak-up" advisories: a bound active at the converged solution, an
   *  equipment rating exceeded, an auto-initialised tear, a thermo model used
   *  outside its fitted range, an omitted electrolyte enthalpy channel.  The
   *  same events the log carries (`[bound]`/`[rating]`/`[init]`/`[thermo]`/
   *  `[electrolyte]`), surfaced so a student who never opens the Log still
   *  sees them ("no silent crutch"). */
  advisories?: Advisory[];
  /** Problem divergences -- see the Divergence interface.  Kept apart from
   *  `advisories` deliberately; merging them buries the one entry that changes
   *  what the numbers mean among the ones that only qualify them. */
  divergences?: Divergence[];
  /** Model-boundary audit: internal streams where adjacent units use different
   *  thermo models -- the enthalpy the two models disagree about (or a refusal
   *  across a speciation change).  H is conserved, T is the model-dependent
   *  readout; surfaced so the student SEES the inconsistency, never a silent
   *  T-nudge. */
  modelBoundaries?: ModelBoundary[];
  /** C589: per column, the parts the engine published (shell, condenser, drum/decanter, reboiler) and the top's internal streams. */
  columnParts?: { [unit: string]: ColumnPartsRecord };
  /** CLOSURES BY CONSTRUCTION (DEV.md 4c C174, engine
   *  `closuresByConstruction`): the terms a unit computed as the REMAINDER of
   *  its own balance, so that balance's closure over the unit is not
   *  evidence about them.  Drawn as the engine's word (`verified` |
   *  `notVerified`); nothing here recomputes a gap.  Absent when no unit
   *  declares one. */
  closuresByConstruction?: ClosureByConstruction[];
  /** The loop each declared tear cuts -- its units and streams, qualified
   *  names, as the engine's sequential-plan validator FOUND them (DEV.md 4c
   *  C42).  The canvas highlights a loop from this and never re-detects one. */
  recycleLoops?: RecycleLoop[];
  /** Per-operation diagnostics from a choupoProps run (fit stats, scan
   *  counts).  Empty/absent for choupoSolve runs.  The Fit view reads the
   *  `fitParameters` entries. */
  operationResults?: OperationResult[];
  /** Binary-pair resolution provenance (which pairs resolved, from where).
   *  Emitted by both choupoSolve and choupoProps when an activity model
   *  (NRTL) is in play.  Feeds the foundation navigator + pair-coverage map. */
  thermoResolution?: PairResolution[];
  /** Per-component thermo coverage (criticals / Psat / Vliq / Cp / Gibbs) so
   *  the thermo view shows which components are flowsheet-ready vs a gap. */
  componentCoverage?: ComponentCoverage[];
  /** Raw experimental datasets a choupoProps run declared (with provenance).
   *  Feeds the decision ledger. */
  experimentalDatasets?: ExperimentalDataset[];
  /** Engine-computed model-vs-measured AAD per experimental{} entry (the
   *  validation weapon).  Feeds the Comparison view. */
  validation?: ValidationBlock[];
  /** Component proposal .dat files written by an `estimateComponent` op with
   *  `output { proposal auto; }` -- harvested from the run dir (keyed by path
   *  relative to the case root, e.g. "constant/components/acetone.estimate-
   *  2026-06-02.dat").  The GUI previews them read-only and offers a download
   *  of the DATED file; promotion to the bare <name>.dat stays an off-GUI act. */
  proposals?: { [relPath: string]: string };
  /** Files the run wrote INTO THE CASE at a path a props op declares it
   *  writes (the engine's file-traffic table, kind `record` -- a fitted membrane record at
   *  `output.record`), read back from MEMFS after the run.  The caller carries
   *  them into the open case (case/caseWrites.ts); absent = nothing declared
   *  or nothing written. */
  caseWrites?: { [relPath: string]: string };
  /** The 0/ files the engine's own `-init0` WROTE (a run with
   *  `opts.init0`), keyed by case-relative path -- new paths only, an
   *  existing file is never in here.  Carried into the case by
   *  case/completeZero.ts, marked generated and announced. */
  init0Files?: { [relPath: string]: string };
  /** Discounted-cash-flow appraisal (Perry / Turton Ch.10) from an economics
   *  postDict: the headline scalars (FCI / TCI / COM_d / revenue / NPV / IRR /
   *  payback + AACE accuracy band) AND the year-by-year DCF table.  Absent for
   *  cases without an economics report.  Feeds the Reports "Economic appraisal"
   *  section. */
  economics?: Economics;
  /** The PLANT LAYOUT (DEV.md 4c C75): the plot plan the case declared in
   *  `system/layoutDict`, as the engine read and checked it -- every item's
   *  position and extents (its own sizing, or a declared footprint), the
   *  sector areas, the separation tables, the wind, the hazardous-area zones
   *  and the findings.  Absent unless the case declares a layout.  The GUI
   *  draws it and computes no footprint, position or distance. */
  layout?: PlantLayout;
  /** THE GMP INTERIOR (DEV.md 4c C97): the `building {}` block of the same
   *  layoutDict, as the engine read and checked it (adapters/buildingPayload).
   *  Absent unless the case declares one; the GUI draws it and computes
   *  nothing. */
  building?: GmpBuilding;
  /** The phase splits a choupoProps `phaseSplitScan` published (DEV.md 4c
   *  C118): per point the amount and composition of every phase, pH where the
   *  package speciates, refused points by name, the appearance events.  Read
   *  by the Explorer's phase-split lens; absent when no such op ran. */
  phaseSplitScans?: PhaseSplitScanBlock[];
  /** THE RUN'S VIEWS (DEV.md 4c C147, C149): each op's defaults and the views a
   *  propsDict declares, as the engine resolved them -- titles, axes, units, each
   *  series' role and source.  The numbers are the CSVs the engine wrote under
   *  postProcessing/<op>/ (in `csvFiles`); the review screen draws them and
   *  computes nothing.  Absent where no operation published a view. */
  postProcessing?: PostProcessingBlock;
  /** THE BATCH PLAN (DEV.md 4c C99, C110 G2): the `batchPlan {}` postDict
   *  pass's trains, stages, findings and Gantt bars as data -- one product's
   *  first campaign, or several products' year in single-product campaigns
   *  (adapters/batchPlanPayload).  Absent unless the case declares one; the
   *  GUI draws it (Reports, case/batchGantt) and computes nothing. */
  batchPlan?: BatchPlan;
  /** THE OPERATOR PANEL (DEV.md 4c C371 S1): the facts the engine reported
   *  about the case's `system/panelDict` (adapters/panelPayload).  Absent
   *  unless the case declares one; a reader draws it and derives no fact. */
  panel?: PanelReport;
  /** WHERE EACH UNIT TOOK ITS LIQUID PROPERTIES FROM (DEV.md 4c C378): the
   *  engine's `propertySources` block, types policed and unknown fields kept
   *  (adapters/propertySourcesPayload).  Absent on an older result. */
  propertySources?: PropertySourcesReport;
}

/** One hazardous-area zone envelope: a vertical cylinder about the item's
 *  plan centre, from its base elevation to `height` above it. */
export interface LayoutZone { zone: number; radius: number; height: number }

/** One placed item, in metres.  (x, y) is its plan centre, z its base
 *  elevation; dx / dy / dz its extents along plan x, plan y and up. */
export interface LayoutItem {
  id: string;
  nonProcess: boolean;
  kind: string;
  sector: string;
  shape: "cylinder" | "box";
  orientation: "vertical" | "alongX" | "alongY";
  footprintFrom: "published" | "declared";
  x: number; y: number; z: number;
  dx: number; dy: number; dz: number;
  /** The case's reason this item ignites; absent when it is not one. */
  ignition?: string;
  release?: { source: string; reason: string; zones: LayoutZone[] };
  /** A non-process item's own `source` and `reason` (DEV.md 4c C90): where
   *  its size and place come from, and why it is there. */
  source?: string;
  reason?: string;
  /** The room of the declared GMP building it stands in (DEV.md 4c C100):
   *  its base `z` is that room's floor.  Absent for an item in the open. */
  room?: string;
  /** DEV.md 4c C272: an item of a typical train carries its group, its train
   *  index and, for a repeat (trains 2..N), the train-1 item it repeats. */
  typical?: string;
  trainIndex?: number;
  repeatOf?: string;
  /** A `membraneBank` item's vessel geometry, ATTACHED BY THE GUI from the
   *  item's own design sheet (`case/withBanks.ts`); the engine's layout block
   *  carries only the envelope.  Absent when the sheet could not be read. */
  bank?: MembraneBank;
}

export interface LayoutArea {
  sector: string; xMin: number; xMax: number; yMin: number; yMax: number;
}

export interface LayoutFinding {
  id: string;
  kind: string;          // separation | outsideArea | ignitionInZone | ignitionDownwind | deadRule | sizingRefused
  a: string; b: string;
  value: number; limit: number;
  message: string;
}

export interface LayoutWind {
  /** True bearings in degrees: where the wind blows FROM, and where the
   *  plan's +y axis points. */
  from: number; planNorth: number; halfAngle: number; reach: number;
  source: string; reason: string;
}

export interface PlantLayout {
  items: LayoutItem[];
  /** DEV.md 4c C272: one plan box per repeated train and room, published
   *  apart from `items` (which stays complete).  Absent when the case
   *  declares no `typicals`. */
  typicalOutlines?: LayoutItem[];
  areas: LayoutArea[];
  separation: { source: string; reason: string; measure: string;
                rules: { a: string; b: string; distance: number }[] }[];
  wind?: LayoutWind;
  findings: LayoutFinding[];
  unplaced: string[];
  internal: string[];
  /** THE PIPES (DEV.md 4c C80), routed by the engine.  Absent on a result
   *  written before C80; the GUI then draws no pipe and routes none. */
  pipeRack?: LayoutPipeRack;
  junctions?: LayoutJunction[];
  pipes?: LayoutPipe[];
  /** DEV.md 4c C229: the sentence that says the pipe ports are a drafting
   *  convention, not a vendor's nozzle schedule (engine-written, once). */
  portConvention?: string;
  notRouted?: LayoutNotRouted[];
  /** Streams inside a placed shell: no pipe, one line in the register. */
  insideShell?: LayoutInsideShell[];
  /** UTILITY LINES (DEV.md 4c C268 slice 2): the lines the case declared
   *  (cooling water, refrigerant, flare header), routed on the rack above
   *  the process pipes and checked like them.  Absent when the case declares
   *  none; the GUI draws them and routes none. */
  utilityLines?: LayoutUtilityLine[];
  /** THE LINE LIST (DEV.md 4c C207): one sheet per routed pipe, present only
   *  when the case declares `lineDesign {}`.  `id` is `line:<stream>`. */
  lines?: LayoutLineSheet[];
  /** The engine's own counts (DEV.md 4c C81 carries them to the exported
   *  page); absent on a result written before the engine published them. */
  summary?: LayoutSummary;
  /** THE PLOT (DEV.md 4c C82): the ground the layout occupies, by the
   *  engine's one rule (quoted in `rule`); absent on a result written
   *  before the engine published it.  The GUI computes no area. */
  plot?: LayoutPlot;
  /** THE ROADS (DEV.md 4c C90): the network the case declared, as the engine
   *  checked it; absent when the case declares no `roads {}`.  The GUI
   *  measures nothing: lengths, the paved area and every access distance
   *  are the engine's. */
  roadNetwork?: LayoutRoadNetwork;
  roads?: LayoutRoad[];
  rackCrossings?: LayoutRackCrossing[];
  access?: LayoutAccess[];
  /** THE FENCE (DEV.md 4c C93): the perimeter the case declared, drawn by the
   *  engine FROM the plot (the plot's boundary moved `inset` inward), its gate
   *  openings and the point where every boundary pipe crosses it, with the
   *  case's label for where the stream comes from or goes to.  Absent when
   *  the case declares no `fence {}`.  The GUI computes no position. */
  fence?: LayoutFence;
  fenceOpenings?: LayoutFenceOpening[];
  fenceCrossings?: LayoutFenceCrossing[];
  /** THE TRUCKS (DEV.md 4c C96): the design vehicle the case declared, its
   *  turning areas, and every truck route the engine walked -- the path, the
   *  length, the corners with their radii and the verdict.  Absent when the
   *  case declares none.  The GUI walks no route and measures no corner. */
  designVehicle?: LayoutDesignVehicle;
  turningAreas?: LayoutTurningArea[];
  truckRoutes?: LayoutTruckRoute[];
  routeCorners?: LayoutRouteCorner[];
  /** THE CAR PARKS (DEV.md 4c C96): each `carPark` item's bays as the engine
   *  laid them out; absent when none is placed. */
  carParks?: LayoutCarPark[];
  /** SECONDARY CONTAINMENT (DEV.md 4c C134): every bund or impounding area the
   *  case declared, as the engine checked it -- its outline, its wall, the
   *  volumes it holds and needs, and the verdict -- with the engine's rule in
   *  `bundRule`.  Absent when the case declares none.  The GUI computes no
   *  volume. */
  bunds?: LayoutBund[];
  bundRule?: string;
}

/** A bund (a wall round the items) or an impounding area (a kerbed catch
 *  area sloped to a remote pit), as the engine checked it (DEV.md 4c C134).
 *  Volumes in m3, lengths in m; `outline` the wall's plan corners. */
export interface LayoutBund {
  bund: string;
  containment: "bund" | "impounding";
  verdict: string;          // adequate | inadequate | holdsNothing | notChecked
  regionFrom: string;       // rectangle | polygon
  area: number;
  wallHeight: number;
  grossVolume: number;
  displacedVolume: number;
  netVolume: number;
  requiredVolume: number;
  largestHeld: number;
  totalHeld: number;
  basis: string;            // vesselVolume | heldLiquid
  governing: string;        // largest | total
  drain: string;
  pit?: { x: number; y: number; length: number; width: number; depth: number };
  items: string[];
  outline: [number, number][];
  held: { item: string; volume: number; displaced: number }[];
  terms: { fraction: number; of: string; volume: number }[];
  allowances: { name: string; from: string; depth: number; volume: number; reason: string }[];
  ruleSource: string;
  ruleReason: string;
  source: string;
  reason: string;
}

/** The vehicle every truck route is checked against (DEV.md 4c C96). */
export interface LayoutDesignVehicle {
  /** The engine's sentence for how a route is walked. */
  rule?: string;
  turningDiameter: number;
  source: string;
  reason: string;
}

/** A paved disc where a vehicle may turn round. */
export interface LayoutTurningArea {
  area: string;
  x: number; y: number;
  diameter: number;
  reason: string;
}

/** One truck route as the engine walked it: its path in plan (x, y) metres in
 *  the order driven (from the `from` gate's fence opening), its length and
 *  its verdict -- `clear`, or `announced` when the walk raised a finding. */
export interface LayoutTruckRoute {
  route: string;
  from: string;
  to: string;
  verdict: "clear" | "announced";
  length: number;
  turns: number;
  reversals: number;
  weighbridge: string;
  reason: string;
  roads: string[];
  serves: string[];
  path: [number, number][];
}

/** A turn a route makes: where, which way, the centre-line radius the case
 *  declared, the outer radius the pavement gives (radius + half the narrower
 *  road), the one the design vehicle needs, and whether it suffices. */
export interface LayoutRouteCorner {
  route: string;
  turn: "left" | "right" | "reverse";
  inRoad: string;
  outRoad: string;
  x: number; y: number;
  radius: number;
  outerRadius: number;
  required: number;
  turningArea: string;
  ok: boolean;
}

/** A car park's bays (DEV.md 4c C96): the declared count, what the footprint
 *  holds by the engine's rule, and each bay as [x, y, ux, uy] -- its plan
 *  centre and the direction a car leaves it by. */
export interface LayoutCarPark {
  item: string;
  bays: number;
  capacity: number;
  rows: number;
  perRow: number;
  bayWidth: number;
  bayLength: number;
  aisle: number;
  angle: number;
  arrangement: "doubleLoaded" | "driveThrough";
  entry: "reverse" | "forward";
  exitsForward: boolean;
  depth: number;
  pitch: number;
  usableLength: number;
  area: number;
  source: string;
  reason: string;
  stalls: [number, number, number, number][];
}

/** The fence line (a rectangle, metres) and its perimeter, as the engine
 *  drew it, with the case's source and reason and the engine's rule. */
export interface LayoutFence {
  inset: number;
  insetDeclared: boolean;
  xMin: number; xMax: number; yMin: number; yMax: number;
  length: number;
  source: string;
  reason: string;
  rule: string;
}

/** A gate's opening in the fence: its centre on the fence line, its width
 *  along it, the road that serves the gate, and how far inside the gate
 *  stands. */
export interface LayoutFenceOpening {
  gate: string;
  side: "north" | "south" | "east" | "west";
  x: number; y: number;
  width: number;
  road: string;
  gateDistance: number;
  /** DEV.md 4c C96: the paved approach that carries the road on to the
   *  opening, from (approachX, approachY) -- the road's end -- to (x, y);
   *  absent on a result written before C96. */
  approachX?: number;
  approachY?: number;
  approach?: number;
}

/** Where a boundary pipe crosses the fence, and the case's label for where
 *  it comes from (`direction` in) or goes to (out); `labelDeclared` false
 *  when the case declared none (the engine announced it). */
export interface LayoutFenceCrossing {
  stream: string;
  direction: "in" | "out";
  side: "north" | "south" | "east" | "west";
  x: number; y: number; z: number;
  positionFrom: "declared" | "statedDefault" | "waypoints";
  labelDeclared: boolean;
  label: string;
}

/** The road network as a whole: the headroom and access distance the case
 *  declared, the zones it closes to traffic, the placed gates, and the
 *  engine's totals -- centre-line length (m) and paved area (m2, the union
 *  of the paved rectangles, counted once where roads meet). */
export interface LayoutRoadNetwork {
  headroom: number;
  accessDistance: number;
  noTraffic: number[];
  entrances: string[];
  roads: number;
  components: number;
  length: number;
  pavedArea: number;
  source: string;
  reason: string;
  accessSource: string;
  accessReason: string;
}

/** One declared road: its centre line in plan (x, y) metres, every segment
 *  along one plan axis; `fromEntrance` false when no gate reaches it. */
export interface LayoutRoad {
  road: string;
  width: number;
  length: number;
  component: number;
  fromEntrance: boolean;
  reason: string;
  centreline: [number, number][];
  /** DEV.md 4c C96: the centre-line radius of its corners (0: none declared)
   *  and whether traffic runs only in the order of its waypoints. */
  cornerRadius?: number;
  cornerRadiusDeclared?: boolean;
  oneWay?: boolean;
}

/** Where a road's paved surface passes under the pipe rack (plan
 *  rectangle, m) and the rack's lowest tier above it. */
export interface LayoutRackCrossing {
  road: string;
  xMin: number; xMax: number; yMin: number; yMax: number;
  clearance: number;
}

/** Per placed item, the nearest road a gate reaches: the clear distance
 *  (m) from its footprint to the paved edge and the nearest point on that
 *  road's centre line; `road` empty when none.  `onDeck`: a weighbridge
 *  whose deck the road crosses. */
export interface LayoutAccess {
  item: string;
  road: string;
  distance?: number;
  roadX?: number;
  roadY?: number;
  onDeck?: boolean;
}

/** The plot the engine published: its rectangle (margin included, metres),
 *  its area and the area the footprints cover (m2), and per sector the
 *  declared area or the envelope of the sector's footprints. */
export interface LayoutPlot {
  margin: number;
  marginDeclared: boolean;
  marginReason: string;
  xMin: number; xMax: number; yMin: number; yMax: number;
  plotArea: number;
  footprintArea: number;
  /** footprintArea / plotArea, as the engine divided it. */
  footprintShare: number;
  stackedPairs: number;
  declaredAreasUnion: number;
  declaredAreasOverlap: number;
  /** The engine's own sentence for the rule. */
  rule: string;
  sectors: { sector: string; from: string; plotArea: number; footprintArea: number }[];
}

/** A stream the engine could NOT route (DEV.md 4c C93): why, the units at
 *  its two ends ("" at a battery limit), and the plan point of its one
 *  reachable end, where the 3D view marks the missing pipe -- absent when
 *  neither end is reachable.  A missing pipe must never look like a finished
 *  drawing. */
/** A stream whose two ends are units inside the SAME placed shell (a
 *  converter's catalyst beds): no pipe, listed apart by the engine
 *  (`layout.insideShell`).  `item` is the shell's item id. */
export interface LayoutInsideShell {
  stream: string;
  item: string;
  fromUnit: string;
  toUnit: string;
}

export interface LayoutNotRouted {
  stream: string;
  reason: string;
  fromUnit?: string;
  toUnit?: string;
  anchor?: [number, number, number];
  /** Not a missing pipe (DEV.md 4c C97): the stream carries only solids,
   *  moved in containers or by conveyor.  No anchor; nothing is marked. */
  solids?: boolean;
  /** An end stands inside the declared building (DEV.md 4c C100): indoor
   *  piping is not routed.  With both ends indoors there is no anchor and
   *  nothing is missing; with one end in the open the anchor marks that
   *  end, whose outdoor leg the case has not declared. */
  indoor?: boolean;
}

/** What the engine counted on the layout it checked: items placed, sized but
 *  unplaced, internal, findings, pipes routed and not routed, and the total
 *  routed length (m). */
export interface LayoutSummary {
  placed: number; unplaced: number; internal: number; findings: number;
  pipes: number; notRouted: number; pipeLength: number;
  /** Only when the case declares utility lines. */
  utilityLines?: number; utilityLength?: number;
}

/** The rack the pipes run on: along plan x, its centre line at plan `y`, the
 *  lowest tier at `elevation`; `xStart` / `xEnd` are the battery limits. */
export interface LayoutPipeRack {
  declared: boolean;
  y: number; elevation: number; laneSpacing: number; lanesPerTier: number;
  tierSpacing: number; xStart: number; xEnd: number; reason: string;
}

/** An unsized mixer, splitter or valve, drawn as a node on the rack. */
export interface LayoutJunction { unit: string; type: string; x: number; y: number; z: number }

/** One line sheet (DEV.md 4c C207).  Sized lines carry the `line*` numbers
 *  (NPS in inches, velocity m/s, drops Pa); an unsized one carries `reason`. */
export interface LayoutLineSheet {
  id: string; stream: string; from: string; to: string;
  service: string; sizeState: string; length: number; lineBends?: number;
  reason?: string;
  lineNps?: number; lineSchedule?: number; lineInsideDiameter?: number;
  lineVelocity?: number; lineVelocityMax?: number;
  lineDropFriction?: number; lineDropStatic?: number; lineDrop?: number;
  lineGovernedBy?: string; flags?: number; flagText?: string[];
}

/** One routed pipe.  `route` runs IN THE DIRECTION OF FLOW (plan x, plan y,
 *  elevation z, metres); `length` is the engine's own.  The stream's state
 *  (`F_mass` kg/s, `T` K, `P` Pa, `vf`) is the stream table's. */
/** WHERE ONE END OF A PIPE LANDS ON ITS ITEM (DEV.md 4c C229): a port, the
 *  engine's conventional position from the item's kind, its sized dimensions
 *  and the stream's role in its unit.  `origin` is convention | declared |
 *  default (the top centre, no rule for the unit type). */
export interface LayoutPortInfo {
  item: string; port: string; origin: string; role: string;
  point: [number, number, number];
}

/** One declared utility line (DEV.md 4c C268 slice 2).  `route` runs in the
 *  direction of flow; `length` is the engine's.  `sizeState` is "unsized":
 *  the layout sizes no pipe.  `utilityFlow` (kg/s) is the run's own
 *  allocation row where the case named one. */
export interface LayoutUtilityLine {
  id: string;
  name: string;
  service: string;
  family: string;
  fromKind: string; from: string;
  toKind: string; to: string;
  fromPort?: LayoutPortInfo;
  toPort?: LayoutPortInfo;
  lane: number; tier: number;
  length: number;
  sizeState: string;
  sizeNote: string;
  carries?: string;
  utilityFlow?: number;
  flowSource?: string;
  reason: string;
  route: [number, number, number][];
}

export interface LayoutPipe {
  /** The engine's identity for the pipe: `pipe:<stream>`, or
   *  `pipe:<stream>@<item>` for a branch of a header (DEV.md 4c C268).
   *  Absent in a result written before C268, where it is `pipe:<stream>`. */
  id?: string;
  stream: string;
  /** A HEADER (DEV.md 4c C268): a main along the row of a unit's parallel
   *  items (a store's vessels, a tank farm) with a branch to each.  On the
   *  main, `header` names the unit it serves and `branches` counts them; on a
   *  branch, `header` names it and `branch` the item it serves (`routedBy`
   *  "header", no lane, no mass flow: a store fills and empties by it). */
  header?: string;
  branches?: number;
  branch?: string;
  fromPort?: LayoutPortInfo;
  toPort?: LayoutPortInfo;
  label?: string;
  fromKind: string; from: string; fromUnit: string;
  toKind: string; to: string; toUnit: string;
  routedBy: string;
  lane: number;
  length: number;
  F_mass?: number; T?: number; P?: number; vf?: number;
  route: [number, number, number][];
}

/** One row of the year-by-year discounted-cash-flow table (the income / cash-
 *  flow statement).  Years <= 0 are construction (the capital outflows; year 0
 *  is the end of construction, the start-up instant, where the working capital
 *  is invested); years 1..N are operating years.  One construction year gives
 *  rows 0..N.  Monetary fields in the report currency. */
export interface CashFlowRow {
  year: number;
  investment: number;     // capital outflow (construction years), <0
  /** Production fraction of the ramp-up (0 in construction).  Present only
   *  when the case declared the start-up years (DEV.md 4c C63). */
  productionFraction?: number;
  revenue: number;
  opex: number;           // COM_d (no depreciation)
  /** Start-up cost, an expense of operating year 1.  Present only when the
   *  case declared the start-up years. */
  startupCost?: number;
  /** THE LAND (DEV.md 4c C82): its outlay at the start of construction
   *  (< 0) and its recovery in the last year (> 0), kept OUT of
   *  `investment`.  Present only when the case declared a land price. */
  land?: number;
  depreciation: number;
  taxableIncome: number;
  tax: number;
  afterTaxProfit: number;
  cashFlow: number;
  discountFactor: number;
  discountedCF: number;
  cumulativeDCF: number;  // running sum of discountedCF
}

export interface EconomicWorkingCapitalLine { key: string; label: string; rule: string; value: number }
export interface EconomicWorkingCapital {
  assets: EconomicWorkingCapitalLine[]; liabilities: EconomicWorkingCapitalLine[];
  gross: number; net: number; fractionRule: number; fractionUsed: number;
}
export interface EconomicFinancing {
  equityNPV: number; equityIRR: number | null; equityInvested: number;
  interestPaidTotal: number; loanDrawn: number; equityDiscountRate: number;
}

/** Headline economic appraisal + the full DCF table.  Mirrors the C++
 *  EconomicsSummary (reports/economics/cashFlow.csv).  IRR is null when no real
 *  internal rate exists (no sign change); payback is null when never recovered. */
export interface Economics {
  currency: string;
  FCI: number;
  WC: number;
  TCI: number;
  COM_d: number;
  revenue: number;
  depreciation: number;
  NPV: number;
  IRR: number | null;          // fraction; null when none
  irrAmbiguous: boolean;
  discountedPayback: number | null;  // years; null when never
  simplePayback: number | null;
  discountRate: number;        // fraction
  taxRate: number;             // fraction
  projectLife: number;
  estimateClass: number;       // AACE class
  accLo: number;               // accuracy band low  (%)
  accHi: number;               // accuracy band high (%)
  cashFlow: CashFlowRow[];
  /** THE LAND (DEV.md 4c C82), present ONLY when the case declared a land
   *  price: price x area as non-depreciable capital, NOT in TCI, bought in
   *  year `investedAtYear` (the start of construction) and recovered at its
   *  purchase value in `recoveredAtYear`. */
  land?: EconomicsLand;
  /** The one-at-a-time economic sensitivity (DEV.md 4c C68), present ONLY
   *  when the case declared `economics { sensitivity { ... } }`.  The engine
   *  publishes the inputs IN TORNADO ORDER (largest NPV swing first, a tie in
   *  declared order) -- the GUI draws that order and sorts nothing. */
  sensitivity?: EconomicSensitivity;
  /** The price break-evens (2026-11-13), present ONLY when the case declared
   *  `economics { breakEven { price ( <stream> ... ); } }`: per stream, the
   *  price at which the engine's NPV is zero with every other price held.
   *  The engine's numbers; the GUI computes none of them. */
  breakEvenPrices?: EconomicBreakEvenPrice[];
  /** The itemised working capital, present ONLY when the case declared the
   *  block: each line with the engine's own label and rule sentence. */
  workingCapital?: EconomicWorkingCapital;
  /** The loan and the owners' view of it, present ONLY when the case declared
   *  `financing`: the project's NPV and IRR stay in the fields above. */
  financing?: EconomicFinancing;
  /** Operating years with a negative taxable income. */
  lossYears?: number;
  /** WHERE EACH PRICE CAME FROM (C389, PR-07): every price the engine read
   *  from constant/economics with the case's own citation and the kind of
   *  number it is.  Absent from an older payload -- then no table is drawn. */
  priceOrigins?: EconomicPriceOrigin[];
  /** THE ANNUAL BASIS the engine used (DEV.md 4c C264): every annual FLOW
   *  (raw materials, utilities, revenue) is its hourly figure x
   *  `operatingHours`; `operatingHoursFrom` says where those hours came from
   *  (`batchPlan`: the plan's equivalent hours; `declared`: a stream factor
   *  in constant/economics; `default`: the stated 0.90).  `utilityBill` is
   *  C_UT, the year's utilities as the engine priced them.  Absent from an
   *  older payload -- then no annual figure is drawn, never a guessed one. */
  operatingHours?: number;
  operatingHoursFrom?: string;
  utilityBill?: number;
  /** THE PLANT'S BOOKS (DEV.md 4c C524): the income statement, balance sheet
   *  and cash-flow statement of the same appraisal, as the engine wrote them.
   *  Absent from an older payload -- then no statement is drawn. */
  books?: EconomicsBooks;
}

/** One account over all the years of a statement (accounts down, years
 *  across); `help` is the engine's one-line plain-language definition. */
export interface BooksRow {
  key: string;
  label: string;
  help: string;
  subtotal: boolean;
  values: number[];
}

/** The three statements, tied together, and the identities that tie them. */
export interface EconomicsBooks {
  basis: string;              // "project" | "equity"
  years: number[];
  incomeStatement: BooksRow[];
  balanceSheet: BooksRow[];
  cashFlowStatement: BooksRow[];
  checks: {
    balanceError: number; cashTieError: number; incomeTieError: number;
    retainedEarningsError: number; ownersError: number; worstError: number;
    worstIdentity: string; worstYear: number; closingCash: number;
    shareCapitalPaidIn: number; cashOverdrawn: boolean;
  };
}

/** The land as the engine priced it.  `areaFrom` is "layoutPlot" (the plot
 *  area the layout published) or "declared" (the land block's own `area`). */
export interface EconomicsLand {
  price: number;            // currency per m2
  area: number;             // m2
  areaFrom: string;
  cost: number;             // price x area
  investedAtYear: number;
  recoveredAtYear: number;
  source: string;
  reason: string;
}

/** One price break-even: the minimum selling price of a product, or the
 *  highest purchase price of a raw material the plant can bear (NPV = 0). */
export interface EconomicBreakEvenPrice {
  stream: string;
  role: string;             // "product" | "rawMaterial"
  declared: number;         // the case's price, currency per kg
  breakEven: number;        // currency per kg at which NPV = 0
}

/** One price and its origin, as the engine read it (C389, PR-07).  `kind` is
 *  "published" (a price a source publishes), "quote" (a quotation the case
 *  declares), "assumption" (a figure the case states) or "undeclared". */
export interface EconomicPriceOrigin {
  name: string;
  role: string;             // "product" | "rawMaterial" | "labour"
  price: number;
  unit: string;             // EUR/kg | EUR/h
  costYear: string;         // "" when the case states none
  kind: string;
  origin: string;           // the case's citation, verbatim
}

/** The economic sensitivity as the engine published it: one row per declared
 *  input, exactly the rows of reports/economics/sensitivity.csv.  Every
 *  number is the engine's; the GUI computes none of them. */
export interface EconomicSensitivity {
  /** The engine's own sentence: a sensitivity, NOT an uncertainty analysis. */
  caveat: string;
  inputs: EconomicSensitivityInput[];
}

export interface EconomicSensitivityInput {
  input: string;            // as declared: FCI, price.H2Feed, utility.electricity, ...
  kpiKey: string;           // the `sens_<kpiKey>_...` KPI stem (golden rows)
  mode: string;             // "relative" | "absolute"
  fromBand: boolean;        // FCI { relative accuracyBand; }
  declaredLow: number;      // as declared (a fraction when relative)
  declaredHigh: number;
  unit: string;             // of the input's VALUE: EUR, EUR/kg, EUR/h, x bill, EUR/GJ, -
  baseValue: number;
  valueLow: number;         // the input's value at each end
  valueHigh: number;
  NPV_low: number;          // the NPV with the input at each end
  NPV_high: number;
  NPVswing: number;         // |NPV_high - NPV_low|, the engine's sort key
  /** "" | "low" | "high" | "both": which end turns the NPV's sign against
   *  the base case's (the engine decides; an NPV of exactly zero is a
   *  break-even, not a flip). */
  NPVsignFlip: string;
}

/** A PROBLEM DIVERGENCE: the run solved something other than what the case
 *  describes on its face (engine contract, 2026-08-11 --
 *  docs/design/problem-divergence-contract.md).  A DIFFERENT thing from an
 *  Advisory: an advisory qualifies the answer, a divergence says the answer is
 *  to a different question, which is why the two never share a surface here
 *  any more than they do in the engine's own output.
 *
 *  `kind` is "substitution" (the engine delivered other than what was
 *  requested -- authorised, or it would have refused) or
 *  "declaredApproximation" (what the case asked for, recorded because a stream
 *  table cannot show it).  The GUI RENDERS this verdict; it never infers one. */
export interface Divergence {
  kind: string;
  locus: string;
  requested: string;
  solved: string;
  reason: string;
}

export interface Advisory {
  category: string;   // "bound" | "rating" | "init" | "thermo" | "electrolyte"
  severity: string;   // "info" | "warning"
  locus: string;      // "tear 'recycle'" | "membrane 'SW30HR'" | "vessel 'reactor'"
  message: string;
}

/** Model-boundary audit finding: an internal stream whose producer and consumer
 *  use different thermo models.  H is the conserved truth, T the model-dependent
 *  readout; dH is the enthalpy the two models disagree about at the stream's
 *  (T,P,z).  `refused` = a speciation change (electrolyte<->molecular) where a
 *  single dH would lie, so no number is computed (only `reason`). */
/** One closure by construction, field names the engine's
 *  (src/result/ClosureVariable.H). */
export interface ClosureByConstruction {
  unit: string;
  balance: "energy" | "material" | "element" | string;
  variable: string;
  status: "verified" | "notVerified" | string;
  rule: string;
  blindTo: string;
  check: string;
  checkValue?: number;
  gap?: number;
  tolerance?: number;
  mustAgree?: boolean;
  units: string;
  note?: string;
}

export interface ModelBoundary {
  stream: string;
  producer: string;
  consumer: string;
  refused: boolean;
  reason?: string;          // present when refused
  dH_kJ_per_mol?: number;   // present when not refused
  dH_kW?: number;
  implied_dT_K?: number;
}

export interface UtilityAllocationRow {
  unit: string;
  port: string;        // "reboiler" / "condenser" / "" (generic)
  tier: string;        // "heating" / "cooling"
  utility: string;     // catalogue name, or "(carried: ...)" / "(none adequate)"
  duty_kW: number;
  T: number;
  kg_s: number;
  MW: number;
  eur_h: number;
  allocated: boolean;
  /** Typed since 2026-09-03: a duty that is NOT allocated is either CARRIED
   *  (met by the unit's own process streams or a heat link -- nothing to buy)
   *  or UNSERVED (no catalogue utility can meet it).  The engine emits it
   *  (`ResultEmitter.cpp`), and the record's own comment says why it exists:
   *  "prose is not a field a reader may test".  It was published and not
   *  declared here, so the canvas had only `utility`'s prose to draw and drew
   *  it -- a sentence in a slot sized for `steamLP`.  OPTIONAL, because a
   *  result written before the flag existed genuinely does not carry it, and
   *  `case/dutyUtility.ts` refuses to guess which of the two it was. */
  carried?: boolean;
  /** Plot-plan zone the unit stands in (`ResultEmitter.cpp`, emitted only when
   *  the case declares a layout); absent otherwise. */
  zone?: string;
}

export interface SolverAdapter {
  run(caseFiles: CaseFiles,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal,
    /** Force a specific binary regardless of controlDict.application.  The
     *  Props view passes "choupoProps" so a flowsheet case (application
     *  choupoSolve) can run its property comparisons -- one case, two run
     *  paths chosen by the view you are in. */
    binaryOverride?: string,
    /** `init0`: run the engine's own `-init0` (choupoSolve only) instead of
     *  a solve -- the browser's `bin/choupo-init0`.  The files it wrote come
     *  back in `RunResult.init0Files`.  An adapter that cannot do it (the
     *  mock) ignores the flag and returns no `init0Files`.
     *  `expectFailure`: the page runs this case to SHOW a refusal or a failed
     *  run (a chapter's worked example); the reason is what the page says.  The
     *  run ledger counts such a failure as `expected`, not `failed`, and counts a
     *  run that finishes instead as `failed` (the page's claim no longer holds). */
    opts?: { init0?: boolean; expectFailure?: string },
  ): Promise<RunResult>;
}

/** One column's published parts (engine `columnParts`, C589 S2; Theory Guide sec:column-parts). */
export interface ColumnPartRecord {
  kind: string; tag: string; variant: string; dutyKpi: string; in: string[]; out: string[];
}
export interface ColumnPartStream {
  F: number; T: number; P: number; vf: number;
  composition: { [c: string]: number }; organicLiquid?: { [c: string]: number };
}
export interface ColumnPartsRecord {
  parts: ColumnPartRecord[];
  streams: { [name: string]: ColumnPartStream };
  refluxHeated?: { F: number; wholeShare: number; T_whole: number; T_split: number; Q_kW: number };
}
