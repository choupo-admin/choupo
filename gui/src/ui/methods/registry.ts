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
  registry — the EduTools (classical method constructions) tool registry, and
  the one home of "which tool is open".

  It lives in its OWN module (2026-08-16): once the permanent 252px tool rail
  was ruled out in favour of a top-bar dropdown, the registry gained a SECOND
  reader — the workspace body (MethodsWorkspace.tsx) and the menu bar
  (MenuBar.tsx) both need it.
  MethodsWorkspace reaches Plotly at module scope, so a MenuBar that imported
  the registry FROM it would drag the plotting bundle into the menu bar (and
  out of the node test runner's reach).  One registry, one selection, two
  readers — never a second hand-written tool list in the menu.

  The SELECTION is module state rather than component state because the menu
  that sets it and the workspace that renders it are siblings, mounted
  independently (the workspace is lazy, and the menu exists before it).  A
  React-external store with useSyncExternalStore keeps them in step without
  the tool id having to become global application state: it is a property of
  this workspace, and it stays here.

  The deep link `?workspace=methods&tool=<id>` is a CONTRACT (gui-credo §4:
  the address bar is a shareable bookmark of what is on screen).  It keeps the
  `methods` key even though the workspace is now LABELLED EduTools — a URL
  already in a student's notes must not stop working because a caption changed.
\*---------------------------------------------------------------------------*/

import { useSyncExternalStore } from "react";
import { guideUrl } from "../../help/guideLinks.js";
import type { OriginKind } from "./originKinds.js";
import { CURRICULUM_TREE, indexTree, type TreeIndex } from "./curriculumTree.js";
export { CURRICULUM_TREE };

export type MethodToolId =
  | "mccabe" | "fug" | "psychro" | "kremser" | "pinch-composite" | "entu"
  | "pump-system" | "breakthrough" | "merkel" | "rayleigh" | "steam-distillation" | "levenspiel"
  | "vanheerden" | "drying" | "hunter-nash" | "column-control" | "thiele"
  | "what-is-temperature" | "flash-operating-line" | "bjerrum" | "salt-mixing"
  | "thermometer-trust" | "property-trust" | "property-data-sources" | "networks-in-thermodynamics" | "model-fitting"
  | "database-to-parameters" | "open-molecular-tools" | "stiff-chemistry" | "interior-point"
  | "sentence-to-decision" | "optimizers" | "minlp" | "quasi-newton" | "dryer-diagnosis" | "equilibrium-moisture" | "drying-balance" | "column-system" | "process-formulation" | "recycle-and-purge" | "economics-from-zero" | "stages-to-hardware" | "gibbs-chemical-potential" | "pure-fluid-states" | "phases-in-contact" | "column-case-study" | "column-exergy-heat-pump" | "glass-column" | "glass-adsorber" | "heat-between-two-streams" | "reactor-balances" | "phase-contact" | "adsorption-operation" | "packing-correlations" | "tank-response" | "ionic-solutions" | "unit-operation-principle" | "local-balance" | "kinetic-theory" | "reaction-equilibrium" | "equations-to-result"
  | "what-is-entropy" | "thermodynamic-system" | "thermo-experiments" | "rankine-cycle" | "machine-stages" | "steam-cycle-equipment" | "global-optimisation" | "heat-exchanger-network" | "water-network" | "heat-pump-cycle" | "orders-of-magnitude" | "reboiler-condenser-choice" | "why-did-it-not-dry" | "which-towel-dries-first" | "distillation-not-the-villain" | "chemical-competition" | "logic-and-measurement" | "choosing-a-model" | "cold-from-heat" | "absorption-chiller" | "effluent-treatment" | "gas-emissions" | "vacuum-system" | "operating-window"
  | "what-is-entropy" | "chemical-network" | "thermodynamic-system" | "thermo-experiments" | "rankine-cycle" | "machine-stages" | "steam-cycle-equipment" | "global-optimisation" | "heat-exchanger-network" | "water-network" | "heat-pump-cycle" | "orders-of-magnitude" | "reboiler-condenser-choice" | "why-did-it-not-dry" | "which-towel-dries-first" | "distillation-not-the-villain" | "chemical-competition" | "logic-and-measurement" | "choosing-a-model" | "cold-from-heat" | "absorption-chiller" | "operating-window"
  | "what-is-entropy" | "thermodynamic-system" | "thermo-experiments" | "rankine-cycle" | "machine-stages" | "steam-cycle-equipment" | "global-optimisation" | "heat-exchanger-network" | "water-network" | "heat-pump-cycle" | "orders-of-magnitude" | "reboiler-condenser-choice" | "why-did-it-not-dry" | "which-towel-dries-first" | "distillation-not-the-villain" | "chemical-competition" | "logic-and-measurement" | "choosing-a-model" | "cold-from-heat" | "absorption-chiller" | "effluent-treatment" | "operating-window"
  | "quality-control" | "layers-of-protection"
  | "plant-test"
  | "plant-historian"
  | "titration-curve"
  | "uf-optimal-control"
  | "loop-instruments"
  | "diffusion-and-films"
  | "velocity-profile"
  | "condensing-through-air"
  | "extractor-hardware"
  | "film-coefficient"
  | "reactive-absorption"
  | "biorefinery-reactions"
  | "what-is-exergy" | "utilities-heat-quality" | "property-origins" | "mixture-equilibrium" | "four-ways-mixture"
  | "cosmo-sac-theory" | "local-composition" | "excess-properties" | "unifac-theory"
  | "pcsaft-theory" | "ponchon-savarit" | "claus-gibbs"
  | "sle-pair"
  | "product-to-investment"
  | "sour-water" | "rules-of-thumb" | "bode"
  | "tear-streams" | "relaxation" | "wegstein" | "active-set-qp" | "lub-scaleup"
  | "linear-algebra-without-pain"
  | "membrane-separation" | "batch-membrane" | "uf-virtual-lab" | "approach-to-equilibrium" | "optimal-temperature" | "equilibrium-landscapes"
  | "declared-pathways" | "reactor-ladder" | "route-screening"
  | "least-squares" | "element-potential" | "limiting-reactant"
  | "reaction-enthalpy" | "standard-state" | "case-assembly" | "run-log"
  | "front-end-loading" | "process-safety" | "overpressure" | "letdown"
  | "plant-layout" | "gmp-layout" | "pool-fire" | "bund" | "materials" | "syngas"
  | "dimensionless-groups" | "correlation-simplicity" | "data-reconciliation" | "solvent-mixture" | "solvent-screen"
  | "sines-pta" | "ip-strategy" | "tree-of-chemistry" | "patent-expiry"
  | "economics-errors" | "demand-forecast" | "plant-cost" | "plant-running-cost"
  | "site-process-price" | "campaign-plan" | "stack-dispersion" | "residue-curves"
  | "adsorption-isotherms" | "isopiestic-method" | "electrolyte-models" | "electrolyte-parameter-sets" | "electrolyte-temperature" | "electrolyte-property-ledger" | "two-electrolyte-rulers" | "electrolyte-side-by-side" | "batch-adsorption" | "chromatography"
  | "operator-panels" | "fluidised-beds" | "fast-and-slow" | "equilibrium-or-rate-based" | "column-convergence"
  | "one-flux-many-units" | "compression" | "adsorbent-selection" | "dryer-selection"
  | "fault-diagnosis" | "how-do-we-know-k" | "methane-assembly" | "transfer-unit" | "loop-placement"
  | "column-design" | "column-network" | "feed-stage"
  | "fitted-model-limits"
  | "control-valve" | "compressor-choice" | "calculated-to-bought"
  | "filter-press-cycle" | "crystallization" | "freeze-drying" | "calorimetry" | "heat-of-reaction"
  | "particle-size-milling"
  | "solid-liquid-separation"
  | "cyclones"
  | "useful-model"
  | "gas-line"
  | "laval-nozzle"
  | "flow-in-a-line"
  | "how-many-phases"
  | "two-roots";

/** WHAT KIND OF TOOL THIS IS, and the field exists to keep a boundary legible
 *  rather than to switch behaviour.
 *
 *  The settled placement criterion is *method-construction -> EduTools;
 *  property-surface -> Explorer*, and it does real work: it settled the g_mix
 *  tangent into Explore and moved McCabe-Thiele out of it.  A SELECTION aid is
 *  NEITHER — it does not construct an answer from a diagram and it does not
 *  show what a substance is; it helps a reader choose between defensible
 *  alternatives.  Forcing it into `construction` to avoid adding a kind would
 *  be the criterion bent by the first case that does not fit it, which is how a
 *  boundary stops meaning anything (heuristics-as-a-third-kind, 1 and 7).
 *
 *  It lives inside EduTools and does NOT get a third top-level surface: one
 *  building for one tenant is how a shell acquires rooms nobody visits. */
//  ONE HOME for the kinds, and the TYPE is derived from it rather than the
//  other way round.  A test used to carry its own literal list
//  (`["construction", "selection"]`) and therefore had to be edited every time
//  a kind was added -- a second home for a fact this file owns, which failed
//  the day `notes` arrived.  Reading this array cannot drift from it.
export const METHOD_TOOL_KINDS = ["construction", "selection", "notes"] as const;

export type MethodToolKind = typeof METHOD_TOOL_KINDS[number];

//  ONE HOME for the disciplines, in DISPLAY ORDER -- the curriculum shelf a
//  student scans, not a fact about the code (the props-ops-reference rule:
//  grouping is editorial and lives once).  23 tools had outgrown a flat
//  list (owner, 2026-08-30).  The type is derived from the array, so a new
//  tool MUST declare its discipline or it does not compile -- no "Other"
//  bucket, because an unshelved tool here is a decision dodged, not a
//  discovery surfaced.
export const METHOD_DISCIPLINES = [
  //  THE SHELF ABOUT THE TOOL ITSELF (2026-10-09, DEV.md 4c C53).  Vitor,
  //  after a class: the students felt the EduTools said nothing about how
  //  Choupo works -- what a case is on disk, who reads which file, what a
  //  refusal means.  None of that is chemical engineering, so no existing
  //  shelf can hold it without bending its name.  It sits FIRST because it
  //  is what every page after it assumes.
  "How Choupo works",
  //  THE SHELF FOR HOW AN ENGINEER BUILDS AND TRUSTS A MODEL (2026-10-20,
  //  DEV.md 4c C119, Vitor's ruling -- "Ok!" to the proposal).  Dimensional
  //  analysis, similarity, asymptotic regimes and the correlation that
  //  carries a lab result to a plant: none of it is hydraulics or heat
  //  transfer, though it is illustrated with both, and filing it under
  //  either bends that shelf's name for the first page that uses the other
  //  example.  "Transport phenomena" was considered and set aside -- the
  //  page is about method, and the name is the one a student most dreads.
  //  "Scale-up" is the chemical engineer's word for what the method buys
  //  (Zlokarnik's title).  It sits BEFORE the physics shelves because every
  //  one of them uses it.  It opened with ONE tenant, an exception to the
  //  shelf rule taken by the owner and recorded here; its natural company is
  //  a stirred-tank scale-up (the power number) or a pilot plant's choice.
  "Modeling & scale-up",
  "Thermodynamics",
  //  THE SHELF FOR WHERE A PROPERTY NUMBER COMES FROM (2026-11-12, DEV.md
  //  4c C322, Vitor's approval relayed by the coordinator).  How a value is
  //  estimated, where a measured one is found and what its licence allows,
  //  when a record can be believed, and how a measurement becomes a fitted
  //  parameter: none of it is a thermodynamic MODEL, which is what the
  //  shelf above teaches, though every page uses one.  It sits right after
  //  Thermodynamics because every model there needs the parameters this
  //  shelf is about.  It opened with three tenants moved or added at once:
  //  property-origins and property-trust (moved from Thermodynamics) and
  //  property-data-sources (new).
  "Property data & parameters",
  "Separations & phase equilibria",
  "Heat transfer & energy",
  "Reaction engineering",
  "Hydraulics & control",
  //  THE SHELF FOR HOW A DESIGN IS STAGED AND PAID FOR (2026-10-10, DEV.md
  //  4c C58).  Front-End Loading -- the owner's stage-gate frame, the AACE
  //  estimate classes, when an estimate can choose between two options -- is
  //  project methodology, not reaction engineering, heat transfer or
  //  numerics; filing it under any of them would bend that shelf's name for
  //  the first tool that does not fit it.  It sits AFTER the physics shelves
  //  and BEFORE the numerics because it is the question a student meets once
  //  the unit operations are known: in what order, and at what fidelity, is
  //  a whole process designed and costed.  Route screening MOVED here on
  //  2026-10-10 (owner-delegated): its deciding filter is the gross margin
  //  per route, Douglas' first economic potential, which is FEL-1 screening.
  //  The pinch targets stay on "Heat transfer & energy": a composite curve
  //  is a heat-integration construction first, whatever it later saves.
  //  Moving a tool is an editorial act, taken by the owner, never by drift.
  "Process design & economics",
  //  THE SHELF FOR PROCESS SAFETY (2026-10-11, DEV.md 4c C60, and C61 --
  //  designing for overpressure -- beside it).  Thermal runaway, the
  //  cooling-failure scenario, inherent safety against protective layers:
  //  none of it is reaction engineering's question (how fast, how much) or
  //  design-and-economics' (in what order, at what cost), though it borrows
  //  from both.  Filing it under either would bend that shelf's name for the
  //  first tool that does not fit.  It sits after design & economics because
  //  a student meets it once a process exists to be made safe, and before
  //  the numerics, which are about how the simulator answers.
  "Process safety",
  //  THE SHELF THE NUMERICS LIVE ON (2026-09-12).  Three tools arrived at
  //  once -- choosing a tear, closing it with Wegstein, and the constrained
  //  QP inside every SQP step -- and not one of them is hydraulics, control,
  //  separations or thermodynamics.  Filing them under an existing heading to
  //  avoid adding one is the criterion bent by the first case that does not
  //  fit it, which is how a boundary stops meaning anything.  It sits LAST
  //  because it is the shelf a student reaches once the physics is settled
  //  and the question has become how the simulator arrives at an answer.
  "Flowsheeting & numerics",
] as const;

export type MethodDiscipline = typeof METHOD_DISCIPLINES[number];

/** PEDAGOGICAL PATHS (DEV.md 4c C221, the architect's decision): an ordered
 *  walk through tools that already exist, one sentence per step saying what
 *  that step adds.  A path is a READING ORDER and nothing else -- it owns no
 *  tool, no page and no state beyond "which path, which step".  ONE HOME,
 *  beside the disciplines: the app's path bar, the landing's paths section
 *  (via methodTools.json) and the gate all read this array.
 *
 *  Three paths are shipped.  Steps the architect asked for that have no tool
 *  were DROPPED, not faked: distillation has no dedicated T-x-y tool (the
 *  equilibrium curve is drawn by the flash and McCabe-Thiele pages), no
 *  rigorous-column page and no tray-hydraulics page; the single-tool pages
 *  those would be stay in the roadmap, not here.  check_method_tools holds
 *  that every step names a live tool, a path has at least three steps and no
 *  tool repeats inside one. */
export interface MethodPathStep { tool: MethodToolId; why: string; label?: string }
export interface MethodPath {
  id: string;
  title: string;
  intro: string;
  steps: MethodPathStep[];
}

export const METHOD_PATHS: MethodPath[] = [
  {
    id: "distillation",
    title: "Distillation",
    intro: "From what a standard state means to the cost of the column: one separation, seen seven ways.",
    steps: [
      { tool: "standard-state", why: "Fixes what the enthalpies and equilibrium constants behind every later page are measured from." },
      { tool: "flash-operating-line", why: "One equilibrium stage: the material balance line meets the equilibrium curve, the building block of a column." },
      { tool: "mccabe", why: "Stacks those stages: reflux ratio and feed quality decide how many are needed." },
      { tool: "ponchon-savarit", why: "Drops the constant-molar-overflow assumption by putting enthalpy on the diagram." },
      { tool: "fug", why: "Shortcut estimate of minimum stages, minimum reflux, stage count and feed stage before a stage-by-stage column." },
      { tool: "equilibrium-or-rate-based", why: "Equilibrium stages with an efficiency or a rate-based model: what each computes and when each is adequate." },
      { tool: "plant-cost", why: "Turns the sized equipment into what the plant costs to build." },
    ],
  },
  {
    id: "thermodynamics",
    title: "Thermodynamics",
    intro: "From the meaning of the degree sign to how a Gibbs reactor finds its answer.",
    steps: [
      { tool: "standard-state", why: "What the degree sign fixes, and what it leaves open." },
      { tool: "four-ways-mixture", why: "Mixture models by the information each requires, compared on measured data." },
      { tool: "local-composition", why: "Wilson, NRTL and UNIQUAC: activity coefficients from a local-composition excess Gibbs energy." },
      { tool: "equilibrium-landscapes", why: "Composition against T and P by Gibbs minimization, and the temperature approach." },
      { tool: "element-potential", why: "How the engine solves it: one potential per element instead of one unknown per species." },
    ],
  },
  {
    //  C322/C332 (2026-11-12, Vitor's approval relayed by the coordinator).
    //  "From a database to binary parameters" (C334) follows least-squares;
    //  sle-pair and salt-mixing follow it the day they land.
    id: "measurement-to-parameter",
    title: "From a measurement to a parameter",
    intro: "From where a number comes from to the model parameter fitted to it.",
    steps: [
      { tool: "property-origins", why: "Measured, correlated or estimated: how an estimate is made and what it costs." },
      { tool: "property-data-sources", why: "Where a measured value is found, how it is cited, and whether it may be published." },
      { tool: "property-trust", why: "Consistency of a property record, tested before it is used." },
      { tool: "local-composition", why: "The models whose binary parameters the data fix: Wilson, NRTL, UNIQUAC." },
      { tool: "least-squares", why: "How a parameter is fitted to measurements, and what the fit can and cannot tell." },
      { tool: "database-to-parameters", why: "A ThermoML block becomes an NRTL pair: the curation pipeline's rule, run by the engine in the browser." },
      { tool: "sentence-to-decision", why: "Fit, held-out test and verdict of a binary pair: weights, held-out error, band and coverage, on a shipped case." },
      { tool: "sle-pair", why: "A pair fitted to how much solid dissolves; the engine's ice condition beside the relation, and the composition range solubility fixes." },
      { tool: "salt-mixing", why: "Pitzer mixing parameters from a measured two-salt solubility curve, with other temperatures held out." },
      { tool: "four-ways-mixture", why: "Mixture models by the information each requires, compared on measured data." },
    ],
  },
  {
    id: "reaction-engineering",
    title: "Reaction engineering",
    intro: "From the heat a reaction releases to the reactor that keeps it under control.",
    steps: [
      { tool: "reaction-enthalpy", why: "The heat of reaction as a function of temperature: Kirchhoff's relation and the engine's evaluation." },
      { tool: "reactor-ladder", why: "Conversion, equilibrium and kinetic reactor models, ordered by the data each requires." },
      { tool: "how-do-we-know-k", why: "Where the rate constant of that last rung comes from: a transient decay, the excess series, an Arrhenius plot and fall-off." },
      { tool: "methane-assembly", why: "Many rate constants at once: a methane mechanism assembled stage by stage from library reactions, against a shock-tube delay." },
      { tool: "limiting-reactant", why: "Fresh-feed and reactor-inlet ratios of a recycle loop, and which reactant to limit." },
      { tool: "levenspiel", why: "Reactor volume as an area: the PFR integral against the CSTR rectangle for the same conversion." },
      { tool: "approach-to-equilibrium", why: "Equilibrium by Gibbs minimization, the temperature approach and the sign the engine assigns." },
      { tool: "declared-pathways", why: "Equilibrium over the declared reactions, against every pathway the species permit." },
      { tool: "vanheerden", why: "Heat generated against heat removed: three steady states, ignition and hysteresis." },
    ],
  },
  {
    id: "linear-solves",
    title: "Linear solves and the bowl",
    intro: "From why every Newton step is a linear system to the bowl, the constrained bowl, the optimizers that solve it at every step, and a fit whose damping keeps it a bowl.",
    steps: [
      { tool: "linear-algebra-without-pain", why: "Elimination, LU as a receipt, pivoting, conditioning, structure, the positive-definite bowl, conjugate gradient." },
      { tool: "active-set-qp", why: "The same bowl under constraints: the inner problem of every SQP step." },
      { tool: "quasi-newton", why: "How the SQP learns the curvature it never computes: DFP and BFGS from the secant, side by side." },
      { tool: "optimizers", why: "The outer loop that uses that inner problem: SQP with shadow prices beside Nelder-Mead and MADS, on a smooth and a stepped landscape." },
      { tool: "least-squares", why: "Gauss-Newton's step is a linear solve too, and its damping is what keeps the table a bowl." },
    ],
  },
  {
    id: "recycle-numerics",
    title: "Recycle numerics",
    intro: "From why a recycle is iterated to how the cut is chosen: relaxation, Wegstein, and the tear.",
    steps: [
      { tool: "relaxation", why: "Why a recycle must be iterated, and how a step factor tames an oscillating loop but never a runaway one." },
      { tool: "wegstein", why: "The same factor, chosen per variable from the last two passes, on a tear that holds a flow and a temperature." },
      { tool: "tear-streams", why: "Which stream to cut in the first place: the engine detects every cycle and leaves the cut to the author." },
    ],
  },
  {
    //  2026-11-13 (the fast-and-slow commission): one argument across three
    //  pages, the owner's framing -- the question, the mechanism, an instance.
    id: "fast-and-slow",
    title: "Why correlations are simple",
    intro: "The question, the mechanism at work on running models, and one more instance of it.",
    steps: [
      { tool: "correlation-simplicity", why: "Asks the question: dimensional analysis alone does not make a correlation simple, so what does?" },
      { tool: "fast-and-slow", why: "Shows the mechanism at work: the engine runs a full and a reduced model, and the reduced one is a simple law inside a window of the ratio of time scales." },
      { tool: "thiele", why: "The pellet's interior settles on the bulk concentration, and what remains is the effectiveness factor." },
    ],
  },
];

/** THE HOME'S ONE DOOR (C535 S5): null since C535 D1 (docs/design/c535-the-door.md
 *  section 9): the home offers no "Start from the beginning"; every page is its
 *  own card and a family member says "Part of <family>". */
export const HOME_START: MethodToolId | null = null;

/** FAMILIES (DEV.md 4c C535; C674 S1, 2026-12-12): DERIVED from the curricular
 *  tree (curriculumTree.ts, the one home) -- a node that holds two or more
 *  published chapters, or the sequence they belong to.  A tool sits in at most
 *  one family; a single-chapter node and the reference shelf have none, hence
 *  no chapter bar.  The tree is indexed once, lazily, because it needs
 *  METHOD_TOOLS (declared below) to know which chapters are live. */
let treeIndexCache: TreeIndex | null = null;
export function treeIndex(): TreeIndex {
  if (!treeIndexCache) {
    const live = new Set(METHOD_TOOLS.filter((m) => m.status === "live").map((m) => m.id as string));
    treeIndexCache = indexTree(CURRICULUM_TREE, (t) => live.has(t));
  }
  return treeIndexCache;
}

export const familyById = (id: string | null | undefined): MethodPath | null =>
  treeIndex().families.find((f) => f.id === id) ?? null;

export function familyOf(tool: MethodToolId): MethodPath | null {
  return treeIndex().familyOf(tool);
}

/** The id that keys the student's-words pilot for a tool: its family, else the
 *  node that holds it (a one-chapter node has no family and no chapter bar,
 *  but its page keeps the words it already spoke). */
export function wordsFamilyId(tool: MethodToolId): string | null {
  return treeIndex().familyOf(tool)?.id ?? treeIndex().homeOf.get(tool)?.id ?? null;
}

/** The chapter that `?family=<node id>` or `?node=<node id>` opens: any node of
 *  the tree, not only a family.  An unknown or unpublished id gives null (the
 *  home opens, no error). */
export function nodeEntryTool(id: string | null | undefined): MethodToolId | null {
  return treeIndex().entryTool(id);
}

export const pathById = (id: string | null | undefined): MethodPath | null =>
  METHOD_PATHS.find((p) => p.id === id) ?? null;

/** HOW MUCH A TOOL ASSUMES OF ITS READER (C548).  Three steps, in reading
 *  order: `intro` asks for no prerequisite (first year), `core` is a topic of
 *  a standard undergraduate course, `advanced` is graduate or research
 *  material, or needs a derivation.  ONE HOME: the app's EduTools home and
 *  the site's catalogue (through methodTools.json) both print the label from
 *  here and the catalogue filters and orders by it. */
export const METHOD_LEVELS = ["intro", "core", "advanced"] as const;

export type MethodLevel = typeof METHOD_LEVELS[number];

export const METHOD_LEVEL_LABEL: Record<MethodLevel, string> = {
  intro: "Introductory",
  core: "Core",
  advanced: "Advanced",
};

/** The catalogue card prints `blurb` alone; this is the length it is held to
 *  (characters), beside the twelve-word rule. */
export const METHOD_BLURB_MAX_CHARS = 90;

export interface MethodTool {
  id: MethodToolId;
  /** What the tool assumes of its reader (METHOD_LEVELS). */
  level: MethodLevel;
  label: string;
  /** TWELVE WORDS, NOT SIXTY (DEV.md 4c C221): what the tool lets a student
   *  DO or SEE, never the label.  The landing card prints it large;
   *  `teaches` (which the Find index reads) stays below, dimmed. */
  blurb: string;
  kind: MethodToolKind;
  /** The curriculum shelf this tool sits on (grouped pickers, landing). */
  discipline: MethodDiscipline;
  status: "live" | "planned";
  /** One line: what this construction teaches. */
  teaches: string;
  /** Theory Guide named destination (hyperref destlabel), when one exists. */
  theory?: string;
  /** Planned entries: the engine output that will feed the tool. */
  fedBy?: string;
  /** WHERE THIS PAGE'S NUMBERS COME FROM (DEV.md 4c C112, points 15 and 18):
   *  the set of origins -- engine, page, reference, assumption, simulation (the five
   *  words and their meanings: originKinds.ts) -- that the page's result
   *  panels carry.  Every result panel draws its own OriginMark; this list
   *  is their union, and tests/methodOrigins.test.ts holds the two equal in
   *  both directions, so the legend the tool frame draws from it and the
   *  homepage's tool list (methodTools.json) cannot claim an origin the
   *  page does not draw, or miss one it does.
   *
   *  EMPTY is a statement, not an omission: the page computes and quotes
   *  no result -- its symbols and constants are definitions, cited where
   *  they are made -- and it draws no mark. */
  origins: readonly OriginKind[];
  /** WHO REVIEWED THIS TOOL FOR CORRECTNESS, and answers for that review.
   *
   *  Vitor's ask, 2026-09-24: *"como isto tem grande potencial de expansao,
   *  convinha que a pessoa que cura cada EDUTOOL estivesse mencionada"*.  A
   *  curator was named on the GUIDE's front matter and nowhere a student
   *  actually looks -- they open the TOOL.
   *
   *  CURATION IS NOT AUTHORSHIP.  A curator holds no copyright in the work
   *  and is deliberately absent from `docs/preamble.tex`'s `\manualauthors`,
   *  which feeds every guide's copyright line.  That separation is enforced:
   *  `check_curator_parity` refuses a curator who appears in that macro, and
   *  holds this field, `AUTHORS` and the guide's front matter to ONE roster.
   *  Three homes in three languages, one gate -- the `check_verdict_parity`
   *  precedent, taken because no single home is reachable from LaTeX, plain
   *  text and TypeScript at once.
   *
   *  A name appears here only after the person has consented; `AUTHORS`
   *  records that, and no check can verify it. */
  curator?: { name: string; affiliation: string };
}

// ---- The method-tool registry ----------------------------------------------
// One entry per classical construction.  `status: "planned"` entries are
// VISIBLE but disabled — the menu is the roadmap, stated rather than implied —
// and each names the engine output that will feed it (zero physics in TS is
// the standing rule for a planned tool exactly as for a live one).
//
// `theory` must name a REAL `\label{...}` in docs/theoryGuide.tex: the
// preamble sets destlabel=true, so each label becomes a PDF named destination
// the viewer can jump to.  An anchor the guide does not define opens the PDF
// at page 1 with no error — tests/methodTheoryAnchors.test.ts is the gate that
// makes that failure loud (it caught `sec:mccabe-tray-efficiency`, an anchor
// that never existed in any build of the guide).

export const METHOD_TOOLS: MethodTool[] = [
  //  THE FIRST TOOL OF THE NOTES KIND (2026-08-27).  It constructs nothing and
  //  helps choose nothing: it is a chapter you scroll, with the engine running
  //  inside it.  The owner's ask was for support material across several
  //  courses, and the first subject is the one he named as still bothering him
  //  after a career of teaching it -- what a temperature actually is.
  //
  //  NOT A NEW WORKSPACE, deliberately.  `kind` is an axis this registry
  //  already has (`selection` was added the same way on 2026-08-18), the
  //  landing page already renders the registry, and the deep link already
  //  works.  A third plane would have been a bigger system before the small
  //  one had been shown to teach anybody anything -- which is the wrong order,
  //  and the owner named the rule: Gall's law, simple first.
  //  C674 point 4 (2026-12-12): the DOOR of the Thermodynamics family.  One control volume with no
  //  fluid named, the balance of an extensive quantity written for mass (kg), energy and entropy,
  //  the two variables that fix a state; the turbine and the condenser of the worked examples are
  //  live runs of steady/power/rankine03_wet_exhaust and rankine04_wet_condenser, and the three
  //  problems read the flashSpec operation and steady/thermo/air01_heater_expand.
  {
    id: "thermodynamic-system", level: "intro",
    blurb: "System and boundary; mass, energy and entropy balances; state variables.",
    label: "System, state and balances",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A system and its boundary with the three switches closed, steady and adiabatic; the balance of an extensive quantity written for mass in kg, for energy and for entropy, with heat and work positive into the system; the phase rule and the two variables that fix the state of a stream, with the pairs the flashSpec operation takes; the energy balance of a steady flow device and the enthalpy; the entropy generated, the isentropic reference and the efficiency of a turbine, and the temperature at which the engine prices a heat; a steam turbine and its condenser on engine runs; three open problems (turbine, valve, gas heater) with worked solutions on engine states.",
    theory: "sec:thermo-system-balances",
  },
  {
    //  C675 (2026-12-14, slice R2; docs/design/c675-rankine-chapter.md): electricity from heat.  A
    //  closed condensing steam cycle read from live runs of steady/power/rankine05_condensing_cycle
    //  and of the saturation dome props/steam/steam04_rankine_dome; the knobs are slice R3.
    id: "rankine-cycle", level: "intro",
    blurb: "Boiler, turbine, condenser and pump: the steam cycle on the T-s diagram.",
    label: "Electricity from heat: the steam cycle",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The four devices of a steam power plant and the working fluid between them, with the engine's state on each line; the energy balance of each device and of the cycle, the thermal efficiency and the back-work ratio; why heat must be rejected, by the entropy account of the second-law ledger, and the Carnot efficiencies of the extreme temperatures and of the mean temperature of heat addition against the engine's cycle; the cycle on the temperature-entropy and the enthalpy-entropy diagrams drawn on the saturation dome of the same steam equations, with the isentropic exhaust beside the real one; four open problems with worked solutions on engine runs.",
    theory: "sec:rankine-cycle",
  },
  //  C1004 S2a (2026-12-20): the chain of stages of a compressor and a turbine, on recorded runs, and the glass scene of S3.
  //  Live 2026-12-21, in the tree beside the steam cycle.
  {
    id: "machine-stages", level: "core",
    blurb: "Compressor, gas turbine and steam turbine, stage by stage.",
    label: "Stages",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "A compressor, a gas turbine and a steam turbine split into stages of equal pressure ratio: the pressure and temperature at every station on a schematic strip, the path of the gas on the enthalpy-entropy plane, the overall efficiency of the machine against the efficiency of its stage at several stage counts and stage efficiencies, the work of each stage with and without cooling between the stages, the interstage pressure of least work, the stage of a steam turbine where the first drops of water appear, why each steam stage gives less work than the one before, and the reheat factor, each read from a recorded engine run after a prediction; a quiz of seven and four problems with worked solutions.",
    theory: "sec:machine-stages",
    fedBy: "gui/src/case/machineStagesTable.json (bin/curate/c1004_stage_runs.py, native runs of stages01_air_compressor_chain, stages02_air_compressor_intercooled, stages03_air_turbine_chain and stages04_steam_turbine_chain)",
  },
  //  C1005 S2 (2026-12-21): the boiler, the surface condenser and the deaerator as flowsheets of the engine's own units,
  //  on recorded runs, with the glass scenes of S3 and S4.  Live 2026-12-21, in the
  //  tree beside the machine-stages chapter.
  {
    id: "steam-cycle-equipment", level: "core",
    blurb: "Boiler, condenser and deaerator read as flowsheets of recorded runs.",
    label: "Boiler, condenser, deaerator",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "Three machines of the steam cycle read as short flowsheets of units the engine already solves: the heat-recovery boiler as economizer, evaporator section and superheater on heat wires against a declared dry gas (duties, latent and sensible parts, gas temperatures, shares, the gap at the start of boiling, the stack, and a recorded crossed row the engine does not flag); the surface condenser as three resistances in series on a Nusselt film, the coolant sweep and the engine's own stop; the same condenser with air in the steam and an air-cooling zone, the vent, the steam lost per mole of air and the dissolved oxygen of the hotwell and the drain; and the deaerator as one equilibrium contact of feedwater with steam on Henry's law, the vent against the residual oxygen.",
    theory: "sec:steam-cycle-equipment",
    fedBy: "gui/src/case/steamCycleEquipmentTable.json (bin/curate/c1005_steam_equipment_runs.py, native runs of boiler01_three_sections, condenser02_surface_vacuum, condenser03_air_in_steam and deaerator01_single_stage)",
  },
  //  C1012 S6 (2026-12-21; design section 3.4): the least fresh water of operations with a fixed contaminant load, as arithmetic
  //  of the declared numbers, and the network the engine finds.  Live 2026-12-21.
  {
    id: "water-network", level: "advanced",
    blurb: "Least fresh water of operations with a fixed load.",
    label: "Fresh water and reuse",
    discipline: "Flowsheeting & numerics", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "Water-using operations with a fixed contaminant load, each a mixer with a named load stream: the limiting flow of an operation, the concentration intervals and the running load, the least fresh water as the largest ratio at an interval boundary (the pinch), and the network of three operations that the engine's optimizer finds with its mass closure gated, against that target; then a declared cleaning step (regeneration of water) by hand and by the optimizer, when it pays, and five starts of which one ends at a point where the optimality conditions hold and the bill is higher; a quiz of six.",
    theory: "sec:water-network",
    fedBy: "gui/src/case/waterTarget.json (bin/curate/c1012_water_target.py: arithmetic of the target on the declared numbers of optim20_water_network_reuse, and its golden rows) and gui/src/case/waterRegeneration.json (bin/curate/c1012_regeneration_runs.py: recorded runs of optim21_water_network_regeneration)",
  },
  //  C1012 S4 (2026-12-21; docs/design/c1012-optimisation-kkt-global-networks.md section 2): several local optima of a blend with
  //  bilinear quality limits, two certified engine runs, and a bound computed on the page by branch and bound.
  //  Live 2026-12-21, in the tree beside `optimizers`.
  {
    id: "global-optimisation", level: "advanced",
    blurb: "Local optima of a blend, and the bound that closes the gap.",
    label: "Local optima and a bound",
    discipline: "Flowsheeting & numerics", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "A pooling problem on two real hydrocarbons whose quality limits are products of two unknowns: why it has several local optima, the two answers the engine certifies as KKT points from two starts side by side (each certificate local), the starts that end in the active-set program's own sentence and the best of the converged runs, the carrier stream that keeps every product defined and its measured effect, the same limits written in flows with no carrier and the third answer that makes nothing, the McCormick envelope of one product on a box, the relaxation of the whole instance as an upper bound of the profit, branch and bound on the pool quality until the bound meets the better engine run, and what each author (the engine, the page's arithmetic of the relaxation) does and does not state; a quiz of seven and three problems with worked solutions.",
    theory: "sec:pooling-bilinear",
    fedBy: "gui/src/case/poolingRuns.json (bin/curate/c1012_pooling_runs.py, native runs of optim18_pooling_two_optima and optim19_pooling_two_optima_start2), gui/src/case/poolingFlowRuns.json (bin/curate/c1012_pooling_flow_runs.py, native runs of optim22_pooling_limits_in_flows) and gui/src/case/poolingRelaxation.json (bin/curate/c1012_pooling_relaxation.py, exact arithmetic of the relaxation on the case's declared numbers)",
  },
  //  C1012 S5 (2026-12-21; docs/design/c1012-optimisation-kkt-global-networks.md section 3.3): the four-stream pinch
  //  problem wired as a network, the pinch pass's current against target on it, one match across the pinch.
  //  Live 2026-12-21, in the tree beside `pinch-composite`.
  {
    id: "heat-exchanger-network", level: "advanced",
    blurb: "From pinch targets to a network that meets them.",
    label: "From targets to a network",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "The four-stream pinch problem wired as a network of exchangers, heaters and a cooler that the engine solves: the three numbers a network is judged against (minimum heating and cooling, the pinch, the smallest number of units as a page count), design above and below the pinch with the CP rule and a split of the second hot stream, the network as a case whose areas and utility duties a design specification solves, the pinch pass's current utilities equal to its targets, and a second network with one match across the pinch whose excess utility equals the heat that crossed; then the areas, the split and the utility duties of the first network chosen at the least yearly cost, for four charges on area, beside a closed form with a direct search, and the price of one degree at each outlet; a quiz of six and three problems with worked solutions.",
    theory: "sec:hen-sequential",
    fedBy: "gui/src/case/henNetworkTable.json (bin/curate/c1012_hen_table.py, the goldens of hen01_four_stream_mer and hen02_cross_pinch); gui/src/case/henOptimumTable.json (bin/curate/c1012_hen_optimum.py, runs of hen03_area_optimisation)",
  },
  //  C776 A1-A3 (2026-12-19; docs/design/c776-heat-pumps-and-cold-from-steam.md): "How a heat pump works",
  //  live: five knobs over two chained runs (the properties case at the two temperatures, then the cycle),
  //  the T-s and log P-h diagrams, the exergy ledger, the cold utility, the working fluid and the butane splitter.
  {
    id: "heat-pump-cycle", level: "intro",
    blurb: "Why a change of pressure moves heat uphill, and what it costs.",
    label: "How a heat pump works",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "A vapor-compression machine on ammonia read from live runs: why a fluid boils cold at low pressure and condenses hot at high pressure, the four devices and the valve that keeps the enthalpy, the first law of the closed loop, the coefficient of performance of cooling and of heating, the Carnot bound with the fraction a real machine reaches, the cycle on the T-s and log P-h diagrams, where the work goes in the exergy ledger, the cold utility's declared fraction against the run's, the working fluid, and the butane splitter's heat pump; which fluid the law of the European Union admits, as a dated reading of the regulation on fluorinated gases (global warming potentials, the phase-down quota, the prohibitions of Annex IV with a finder, flammable fluids and the product standard, what is still moving); five knobs, a typed prediction before two readings, a quiz of eight and five problems with worked solutions.",
    theory: "sec:heat-pump-cycle",
  },
  //  C776 B1 (2026-12-20; docs/design/c776-heat-pumps-and-cold-from-steam.md, chapter B, reduced form):
  //  "Cold from heat", live: the bound of a heat-driven refrigerator, the water half of the machine on the engine
  //  (the compressor against the pump), absorption drawn with the box that says why it carries no number, and the
  //  steam jet through the Laval chapter's own ejector function, beside the engine's ejector unit (C777).
  {
    id: "cold-from-heat", level: "intro",
    blurb: "Cold from steam, and why water vapor needs a huge compressor.",
    label: "Cold from heat",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Whether spare steam can chill water: yes, by an absorption machine or a steam jet; the reversible bound of a heat-driven refrigerator from three temperatures; water as the refrigerant at vacuum on the engine, with the compressor's kilowatts against the watts of a pump lifting the same mass of liquid; that machine in glass with two temperatures to move, and the volume of vapor it takes in beside an ammonia machine of the same cold, at one scale after a prediction; the absorption machine drawn, with its heat ratio quoted from a reference and the records of its two working pairs; the steam jet priced by hand with the perfect-gas ejector of the Laval chapter, and beside it the engine's ejector unit, whose condensing steam entrains nearly twice as much; which machine suits which site; a quiz of four and three problems with worked solutions.",
    theory: "sec:cold-from-heat",
  },
  //  C1061 (2026-12-24): the machine that cold-from-heat draws, closed state by state on libr04_single_effect_chiller; rows
  //  recorded by bin/curate/c1061_chiller_rows.py.
  {
    id: "effluent-treatment", level: "core",
    blurb: "One waste water followed from plant to river, step by step.",
    label: "Liquid effluents",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "How the treatment of a liquid effluent is put together, on the waste water of an aniline plant: the list of streams that leave a plant; chemical oxygen demand from a balanced equation; the efficiency a limit asks for, and why dilution changes nothing; recovery before treatment and the usual order of the steps; neutralization and its narrow window; stripping with the stripping factor, the cooling of the water and the water that evaporates; precipitation and settling with a calcium balance; the biological basin, washout, sludge age, the settler, and the load shared between oxygen and sludge; and the route chosen for that water.  Eleven worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:effluent-treatment-train",
    fedBy: "gui/src/ui/methods/effluentTreatmentTable.json (bin/curate/c206_effluent_rows.py: nine plants, neutralisation01, stripper01, flash16, thickener01 and an aerated basin on choupoCtrl)",
  },
  {
    //  NETWORKS INSIDE THERMODYNAMICS (2026-12-25, BACKLOG C1075): one predicted
    //  pair judged in the units of a design, and a neural network built by
    //  hand and placed inside the Gibbs-Duhem relation.  Fourth chapter of
    //  "Properties and estimation".
    id: "networks-in-thermodynamics", level: "core",
    blurb: "A neural network by hand, and one predicted pair put on trial.",
    label: "Networks inside thermodynamics",
    discipline: "Property data & parameters", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "What a neural network is, for a reader who knows activity coefficients and has never seen one, and how far one published prediction can be trusted in a design: a decanter of ethyl acetate and water without a pair fitted to measurements; a map that keeps measured, fitted and predicted numbers apart and the two routes from a network to a decanter; a declared tolerance of 2 K and 15 % of each mass fraction, and what it costs; how much a pair of two fitted numbers can hold, on 1-butanol and water; hinges added into a bent line; one function placed as the excess Gibbs energy so that the Gibbs-Duhem relation holds for any network; one step of training by the chain rule; a molecule turned into numbers as groups and as a graph; the published methods with their own scores; and what the engine does today with two liquids that its catalogue of pairs does not list.",
    theory: "sec:networks-inside-thermodynamics",
    fedBy: "gui/src/ui/methods/networksInThermodynamicsTable.json (bin/curate/c1075_network_rows.py: runs of copies of props/compare/aniline01_water_lle and props/curation/curate14_nrtl_butanol_water; literature rows with their pages)",
  },
  {
    //  ONE TABLE, MANY MEASUREMENTS (2026-12-26, BACKLOG C1081): how the
    //  numbers of one model are fitted to every kind of measurement at once,
    //  and how far they can be trusted where nothing was measured.  Fifth
    //  chapter of "Properties and estimation".
    id: "model-fitting", level: "core",
    blurb: "How one table of numbers is fitted to every kind of measurement.",
    label: "One table, many measurements",
    discipline: "Property data & parameters", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How the numbers of a physical model are found when one table has to serve every kind of measurement: a formula with blanks, done by hand for a liquid of two numbers; one energy of a published set for table salt in water moved by hand while activity, osmotic coefficient, heat of dilution and the solubility of the crystal are read again; the error of each measurement sent back to the table by the chain rule, eight rows by hand; a scale and a balance, so that six thousand activities do not drown two heats; a number for each pair against a short list for each species, on 25 measured salts; when a small network is needed; what an honest test is, from a point left out to a whole ion never seen; and what a crystallizer with an antisolvent asks of such a table.",
    theory: "sec:fitting-one-table",
    fedBy: "gui/src/ui/methods/modelFittingTable.json (bin/curate/c1081_fitting_rows.py: runs of copies of props/electrolyte/euniquac01_nacl_thomsen1996, euniquac05_halite_gypsum_leal2025, electrolyteFit01_nacl, enrtl_mixed_nacl_ethanol_esteso and steady/thermo/euniquac03_nacl_kcl_heater; literature rows of data/curation/electrolytes; declared arithmetic)",
  },
  {
    id: "gas-emissions", level: "core",
    blurb: "Which step takes a waste gas to its limit, and what remains.",
    label: "Gas emissions",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "How the gases that leave a plant are taken to a level in milligrams, on the purge of a benzene plant and the solvent gas of an acetone plant: product, fuel or waste; the normal cubic meter, dry gas and the correction to a reference oxygen level derived from an air balance; the destruction that a level asks of a flame, in a furnace and in an oxidizer, with its air, temperature, heat and carbon dioxide; a lean vent, bought fuel, returned heat and the explosive limit; thermal nitrogen oxides, their equilibrium at one temperature and what one second makes; ammonia injection, its window and its two limits; condensing a solvent, with the work of cold and the question of ice; washing ammonia out in a packed bed; dust; and the train chosen for each gas.  Eleven worked examples, five problems with solutions and a quiz of seven.",
    theory: "sec:gas-emissions-stack",
    fedBy: "gui/src/ui/methods/gasEmissionsTable.json (bin/curate/c206_gas_rows.py: two plants, gibbs05, nox01, nox02, packedAbsorber02, cyclone01, bagFilter01, tsa01 and a flash of the acetone gas)",
  },
  {
    id: "absorption-chiller", level: "core",
    blurb: "Hot water in, cold out: one chiller and its two walls.",
    label: "Absorption chiller",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How a single-effect absorption chiller on water and lithium bromide works, state by state: why a warm salt solution takes vapor from cold water; the ten states of the loop; the salt balance and the circulation ratio; the four heats and the heat ratio beside its reversible bound; what the solution heat exchanger saves and the surface it needs; the lowest generator temperature, where no vapor leaves, and the highest, where the strong solution crystallizes; the entropy made in each device as cold lost; and the choice of generator temperature and exchanger.  The machine is drawn in four steps.  Eight worked examples, five problems with solutions, the last with no formula given, and a quiz of seven.",
    theory: "sec:absorption-chiller-single-effect",
    fedBy: "gui/src/ui/methods/absorptionChillerTable.json (bin/curate/c1061_chiller_rows.py: runs of steady/power/libr04_single_effect_chiller and saltSolutionTables)",
  },
  {
    id: "titration-curve", level: "core",
    blurb: "Dose against pH for three acids; why the last tenth is hard.",
    label: "Titration and dosing",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "How much reagent takes a water to a pH: three acid waters with the same equivalents on one dose; the logarithmic law of a strong acid; the buffer of a weak acid and its basic equivalence point; steps and ramps of acids with several protons; the buffer capacity and what one tenth of a pH unit costs; where a wrong dose lands and why neutralization is staged; the dose as the root of a charge that is linear in the reagent; the heat of neutralization from its steps; and a dosing unit with a strong and a weak reagent.",
    theory: "sec:titration-curve-read",
    fedBy: "gui/src/ui/methods/titrationCurveTable.json (bin/curate/c629_titration_rows.py: runs of props/electrolyte/titrate01_acetic_to_pH, inorganicLadders01_goldberg, citricAcid01_speciation, bjerrum01_carbonate_pH and of steady/flowsheets/neutralisation01_hcl_naoh_heat, doser01_acetic_ammonia_pH, doser02_acetic_koh)",
  },
  {
    id: "operating-window", level: "core",
    blurb: "Six routes, four questions: what sets their temperature and pressure.",
    label: "Operating windows",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Why ammonia, nitric acid, sulfuric acid, methanol, ethylene oxide and cumene plants run at such different temperatures and pressures, by four questions asked of any reaction: how far equilibrium lets it go, how fast it gets there, what else the feed can become, and how much heat it makes.  Main reactions compared by the logarithm of the equilibrium constant; what pressure buys for ammonia, methanol and sulfur trioxide; the best temperature of ammonia synthesis against conversion; products that equilibrium rejects and a catalyst makes; staged beds, the self-heated gauze and cooled tubes; the quench as a race between cooling and reaction; six cards with the published windows.  Ten worked examples, four problems with solutions and a quiz.",
    theory: "sec:operating-windows-of-routes",
    fedBy: "gui/src/ui/methods/operatingWindowTable.json (bin/curate/c417_window_rows.py: reactionGibbs, gibbsMap, rateLawBench, gibbsReactor, equilibriumReactor and batchReactor on copies of shipped cases)",
  },
  {
    //  C679 (2026-12-12, slice L1; docs/design/c679-thermo-virtual-labs.md): the experiments of the
    //  Thermodynamics family.  One page; each experiment is the same six parts (apparatus, predict,
    //  move, read, the line of the balance, problems).  L1 builds the shared pieces and the piston.
    id: "thermo-experiments", level: "intro",
    blurb: "Predict, then read the engine: piston, tank, valve and a boiling mixture.",
    label: "Experiments in thermodynamics",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "An adiabatic change of a closed gas is isentropic only when it is reversible: the same gas compressed to the same pressure in one sudden step against a constant external pressure, in 2, 4 or 8 lots of equal pressure ratio, or reversibly, ends at different temperatures with different work and entropy generated; the enthalpy target of a sudden step, h2 = h1 + (P2 - P1) v1, taken from the first law of the closed system and run on the engine's flash by pressure and enthalpy; free expansion into a vacuum; a typed prediction before every reading, the state read from the engine and the balance line that explains the difference; two open problems on new states with their worked solutions; a sealed tank of water heated at constant volume (Experiment 2): the level in the sight glass rises to a liquid-full tank or falls to a dry one according to the mean density against the critical density, the pressure is the saturation pressure of the temperature while two phases remain, and the state after the last phase is gone is read from the reference equation; a valve beside the piston (Experiment 3): the valve keeps the enthalpy, an ideal gas keeps its temperature, nitrogen and carbon dioxide cool, hydrogen at room temperature warms, the sign changes at an inversion temperature read between two engine rows, the mean Joule-Thomson coefficient is the page's finite difference, and the reference equations of nitrogen and carbon dioxide give a second outlet temperature; a closed binary charge boiled under a piston at constant pressure (Experiment 4): the first bubble is richer in the volatile component, the last drop poorer, the boiling range and the heat across it are differences of engine rows, and the lever rule divides the charge.",
    theory: "sec:thermo-experiments",
  },
  {
    //  C1040 (2026-12-23, Vítor: how can calorimetry tell so much about molecules?): one kind of heat
    //  per section; rows recorded by bin/curate/c1040_calorimetry_rows.py, measured values quoted.
    id: "calorimetry", level: "intro",
    blurb: "Molecular shape, disorder, strain, ions and equilibrium read from measured heat.",
    label: "Calorimetry: what measured heat says about molecules",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "What each kind of measured heat reveals about molecules: the heat capacity of a gas as a sum of translation, rotation and vibration, with the temperature as a control; the absolute entropy of benzoic acid as the area under C/T from 0 K, with the jump at the melting point; the residual entropy of ice and carbon monoxide as frozen disorder; the enthalpy of formation from the heat of combustion; ring strain and the stability of benzene; the ideal solubility of a solid from its heat of fusion; the entropy of vaporization of plain, hydrogen-bonded and pairing liquids; the heat of mixing of ethanol and water as the slope of the excess Gibbs energy; the heat of neutralization as evidence of complete dissociation; the equilibrium constant of the ammonia synthesis from thermal data beside the measured one. Ten worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:calorimetry-molecules",
    fedBy: "gui/src/ui/methods/calorimetryTable.json (bin/curate/c1040_calorimetry_rows.py: props runs on the catalogue and neutralisation01_hcl_naoh_heat) and the solubilities of slePairData.ts",
  },
  {
    //  REARCHITECTED 2026-08-29 on the owner's pedagogical ruling: one page,
    //  one durable mental model, 10-15 minutes.  The boiling-point ladder
    //  moved to `property-trust`; the gas thermometer, ITS-90's own fixed
    //  points and the Chang/epistemology material moved to the deep dive
    //  `thermometer-trust`; the Newton-iteration analogy was deleted.
    id: "what-is-temperature", level: "intro", blurb: "Heat direction, units and scales, thermometer measurement, reported value.", label: "Temperature",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "Temperature as the property that fixes the direction of heat between bodies in thermal contact, its thermodynamic definition from the entropy, the kelvin and ITS-90, and the measurement chain from the physical state through signal, bridge and calibration to a reported value with its uncertainty, with worked examples for contact, platinum resistance thermometry, uncertainty and emissivity error.",
    theory: "sec:its90",
  },
  {
    //  ONE page, ONE mental model (the temperature page's ruling, applied to
    //  the next hard concept): an entropy value is a LEDGER.  Built AFTER
    //  the engine trace (docs/design/entropy-glass-box-trace.md) so every
    //  ledger line cites the code computing it; the live centre runs the
    //  entropy01_air_ledger witness and RE-ADDS the engine's own published
    //  lines in front of the reader.
    id: "what-is-entropy", level: "intro", blurb: "Entropy balance, third-law datum, the ledger of a gas, generation.", label: "Entropy",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The balance (variation, transfer with heat or matter and never with work, generation never negative) on two blocks exchanging heat; the thermodynamic definition along a reversible path and the third-law datum s298; the entropy of an ideal-gas mixture as named lines (datum, integral of cp/T, mixing line -R sum y ln y, pressure line -R ln P/P0) read from the explainProperty operation at a set temperature and pressure; the work floor T*Δs_mix of a complete ideal-gas separation with its conditions; the residual line of SRK, PR and PC-SAFT; the entropy generated by an adiabatic machine (dS_gen); the items a reported entropy states.",
    theory: "sec:integral-entropy",
  },
  {
    //  THE SEQUEL the entropy ledger buys: exergy is the PRICE TAG -- what
    //  a state is worth in work, against a DECLARED environment.  The live
    //  centre runs exergy01_air_dead_state and re-adds the engine's two
    //  published legs (dh and T0*ds); the structural zero at the dead state
    //  is on screen.  Built the day the `exergy` bench op landed, so every
    //  claim has an engine surface to cite (the citation-first rule).
    id: "what-is-exergy", level: "core", blurb: "Exergy of heat and of a stream, its destruction, second-law efficiency.", label: "Exergy",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The exergy of a stream, of heat and of an irreversibility, as a handbook chapter with a live engine.  Physical flow exergy b_ph = (h - h0) - T0*(s - s0) against a restricted dead state the case DECLARES, evaluated by the exergy property operation on a stream whose temperature and pressure the reader sets; its entropy term signed, its value negative below P0, zero identically at the dead state, datum-independent but not model-independent.  The exergy of heat, Q(1 - T0/T), and the Carnot factor.  Gouy-Stodola: the exergy destroyed is T0 times the entropy generated, from a machine's dS_gen and from the exergy balance every steady run writes.  The second-law efficiency as that balance defines it, beside the isentropic efficiency of the same compressor.  Chemical exergy is refused by the engine, not set to zero.",
    theory: "sec:exergy",
  },
  {
    //  THE DEEP DIVE behind the page above, for the reader who wants the
    //  metrology and the epistemology after the engineering -- split out so
    //  nobody has to cross the philosophy of science to learn to interrogate
    //  a Pt100.
    id: "thermometer-trust", level: "core", blurb: "Gas thermometer, ITS-90 and the limits of agreement as validation.", label: "Thermometer validation",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The constant-volume gas thermometer solved by the engine, with the error of its idealized reading and the extrapolation to zero pressure; the realization of ITS-90 by fixed points and overlapping defining instruments; the range of the platinum resistance thermometer; the status of a quoted platinum melting point; comparability and convergence as tests that detect disagreement and leave a shared error in place; and Chang's four circles of validation.",
    theory: "sec:its90",
  },
  {
    //  THE STEP BEFORE the trust page: before a reader can judge whether a
    //  record lies, they must know which KIND of number they are holding.
    //  Requested by the owner (2026-08-31): the estimation methods and the
    //  data each component carries, presented to students.  The live centre
    //  runs the Joback estimation of acetone beside the case's own cited
    //  reference values, so the method's error is on screen, computed on
    //  the page from the engine's published numbers.
    id: "property-origins", level: "core", blurb: "Measured, correlated and estimated property values; Joback group contribution.",
    label: "Origin of property data (measurement, correlation, Joback)",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "That a property value is measured, correlated (a fitted model parameter, valid inside its window) or estimated from structure; the first-order Joback group-contribution relations and their error against cited values; and the rule that an estimate enters the catalogue by curation, never at run time.",
    theory: "sec:data-provenance-questions",
  },
  {
    //  WHERE TO FIND A NUMBER, AND WHETHER IT MAY BE PUBLISHED (2026-11-12,
    //  DEV.md 4c C322, scope approved by Vitor): the question that picks a
    //  source, a map of free sources each with the licence read on its own
    //  page and the date, the project's licence classes with the line each
    //  rule is written at, measured / fitted / estimated, a real catalogue
    //  record quoted line by line, and an exercise.  Between the page that
    //  says how an estimate is made and the page that tests a record.
    id: "property-data-sources", level: "intro", blurb: "Where property data come from, their licenses, and a held-out fit.",
    label: "Sources of property data (selection, license, provenance)",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Which property, system and conditions select the kind of source; a map of free sources read on their own pages (the ThermoML archive, the NIST Chemistry WebBook, the IUPAC-NIST Solubility Data Series, NASA Glenn coefficients, CODATA Key Values, Sander's Henry's law compilation, the ChemSep pure-component databank, PubChem for identity) with what each holds, how it is reached and cited, and what its license allows; the license classes and the four permissions (read, cite, copy, redistribute); measured, fitted and estimated values; the acceptance band of a fit derived from the measurements' uncertainty and the held-out deviation, with the engine's run of one measured series; a catalogue record read line by line.",
    theory: "sec:data-provenance-questions",
  },
  {
    //  FROM A MOLECULE TO A PROPERTY, WITH OPEN PROGRAMS (2026-11-22).  A
    //  student who knows only process simulation meets, on this shelf, where a
    //  number comes from and may be published; this page names the open
    //  programs that start one level lower, from the structure (quantum
    //  chemistry, COSMO-type models, group contribution, force-field Monte
    //  Carlo, a cheminformatics toolkit, a reference-fluid and a kinetics
    //  library), says what each computes, what its licence is and how that
    //  was read, how to run a first example in a browser, where it meets a
    //  Choupo record or comparison, and one thesis idea.  Every example says
    //  whether it was run.  It sits beside `property-data-sources`: that page
    //  is about measured values, this one about computed ones.
    id: "open-molecular-tools", level: "advanced", blurb: "Open programs that compute properties from molecular structure, with licenses.",
    label: "From molecular structure to properties: the open tools",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Ideal-gas entropy from structure by rigid-rotor harmonic-oscillator statistics beside the engine's record; COSMO-SAC, UNIFAC and Dortmund UNIFAC as the engine evaluates them, against measured bubble temperatures and Table XI; Gibbs-ensemble acceptance; structure identity; the open programs with their licenses.",
    theory: "ch:cosmosac",
  },
  {
    //  WHY CHEMISTRY IS STIFF AND HOW A SOLVER GOES FAST (2026-11-22, the
    //  proposal Vitor approved): the day's measured work on combustion and NOx
    //  kinetics told as a lesson.  A NOTES page; every table is a RECORDED
    //  run (the work counters need an environment variable a browser cannot
    //  set), and the page says so.
    id: "stiff-chemistry", level: "advanced", blurb: "Stability limits, Jacobians and the cost of stiff integrators in kinetics.",
    label: "Stiff chemical kinetics and stiff integrators",
    discipline: "Flowsheeting & numerics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Stiffness and the stability function of classical Runge-Kutta, derived (limit 2.785); the Jacobian by finite differences and by the audited analytic form; the linear system of an implicit step and the cost of dense and sparse LU; the step-size law of Rodas4 and the step counts of Rosenbrock23, Rodas4, seulex and CVODES; the cost of one evaluation; many vessels in one run; the error of the written output and the integrators' own dense output; and the profiling and verification of a speed-up. A live ignition run under a chosen integrator, and recorded runs of the 52-species NOx mechanism.",
    theory: "ch:stiff-ode",
  },
  {
    //  THE PROPERTY-DATA LESSON that used to sit inside the temperature
    //  page, teaching the right words in the wrong place: the ladder's
    //  subject is not what a temperature is, it is when a database can be
    //  believed.
    id: "property-trust", level: "core", blurb: "Consistency tests of property records and measured equilibrium data.", label: "Consistency of property data",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The internal consistency of property data without an outside measurement: a pure record's vapor pressure at its own normal boiling point must give one atmosphere, and binary equilibrium data must satisfy the Gibbs-Duhem equation (Herington area test). Thirteen records are tested live, then measured ethanol-water data.",
    theory: "ch:fitted-model-limits",
  },
  {
    //  FROM A DATABASE TO A BINARY PAIR (2026-11-12, DEV.md 4c C332 item 3,
    //  C334, Vitor's approval): the curation pipeline of C282-C300 as the
    //  lesson, and its rule run by the engine on a ThermoML file the student
    //  loads (gui/src/case/thermomlReader.ts, held to bin/choupo-thermoml).
    //  After least-squares on the shelf and on the path.
    id: "database-to-parameters", level: "advanced", blurb: "Regress an NRTL pair on measured bubble points, and grade it.",
    label: "Binary parameters from measured data",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "The regression of an NRTL binary pair on measured bubble points, as the engine and the curation pipeline carry it out: the NRTL equation with b in kelvin; the bubble-point relation with the modified Raoult K-value of an ideal-gas vapor; the join of archive compounds to catalogue components by InChIKey; the admissible blocks; every laboratory regressed together; least squares, then the largest scaled residual; the grade on the largest residual and the cap of a single temperature or laboratory; the liquid-phase stability check; what a curated record establishes; which measurement constrains which parameter. The example file, or a ThermoML file loaded from disk, is regressed by the engine in the browser.",
    theory: "ch:fittable",
  },
  {
    //  FROM A SENTENCE TO A DECISION (2026-11-22, DEV.md 4c C127; Vitor,
    //  2026-10-21: "devias fazer um EduTool sobre isso das propriedades! O
    //  aluno via logo como tinha de fazer!").  ONE worked example on
    //  methanol-water, six pages, each showing a real artefact of the tree:
    //  the shipped fit case's declaration, its two measured series, its golden,
    //  the engine's per-point tables and the catalogue record the fit became.
    id: "sentence-to-decision", level: "advanced", blurb: "Fit, held-out test and verdict of a binary pair, run live.",
    label: "Fitting and testing a binary pair: from a request to a decision",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "The specification of a fit request, the weighted least-squares fit of an NRTL pair and the weights the engine uses, the held-out error and its measurement floor, the independence of the test, the acceptance band declared before the fit, the coverage of the verdict over the requested range, and the statement of a decision, on the shipped methanol-water case.",
    theory: "ch:fittable",
  },
  //  C674 (2026-12-13), review finding S2 of 2026-12-12: the DOOR of the Liquid-mixture models family.  The
  //  chapter starts at the system, a liquid mixture in contact with its vapour, writes the equality of
  //  fugacities, the gamma-phi and phi-phi routes, modified Raoult as the low-pressure case, the activity
  //  coefficient as the derivative of the excess Gibbs energy (Gibbs-Duhem as a check), deviations, the
  //  azeotrope and the split into two liquids, and the map of the family; its worked example is a live run
  //  of two composition scans of choupoProps on ethanol + water at 343.15 K.
  {
    id: "mixture-equilibrium", level: "core",
    blurb: "Fugacity, gamma-phi and phi-phi, activity, and the map of the models.",
    label: "A liquid mixture and its vapor: fugacity, activity and the models",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The system of every liquid-mixture model: a liquid in contact with its vapor at fixed temperature and pressure and the criterion of equal fugacities; the two ways to write the fugacity of the liquid (gamma-phi with the saturated-vapor coefficient and the Poynting factor in the reference, and phi-phi with one equation of state); modified Raoult's law as the low-pressure case and Raoult's law as gamma = 1; the activity coefficient as the derivative of the excess Gibbs energy and the Gibbs-Duhem equation as a check; positive and negative deviations, the azeotrope and the condition for a liquid to split in two; the map of the family (which model asks for which information, and what lies outside it: electrolytes and dissolved gases). One live engine run, ethanol and water at 343.15 K with the ideal solution and NRTL, with the modified Raoult reconstruction, the Gibbs-Duhem residual and the azeotrope read on its rows, and four problems on new states.",
    theory: "sec:mixture-equilibrium",
  },
  {
    //  THE MODELS LESSON the owner asked for by name (2026-08-31: "o COSMO,
    //  PC-SAFT etc tem de ser bem apresentados aos alunos").  One ladder --
    //  what did each model KNOW about the pair -- over one binary
    //  (ethanol/water), graded live against measured data by the engine's
    //  own validation block; PC-SAFT and COSMO-SAC carry their honest
    //  cards (the twin-flash cost; the synthetic-surrogate licence
    //  posture) instead of rows an AAD table could not defend.
    id: "four-ways-mixture", level: "advanced", blurb: "Liquid-mixture models, ordered by the information each requires about a pair.",
    //  THE MODELS ARE IN THE LABEL, not only in `teaches`.  "Four ways to
    //  price a mixture" is a good title and a bad index entry: a reader
    //  looking for PC-SAFT scanned the Thermodynamics shelf, saw no model
    //  named anywhere in it, and concluded the models were not taught.
    //  They were, on this page and the next one up.
    label: "Mixture models by the information they require (NRTL · UNIFAC · COSMO-SAC · PC-SAFT)",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "reference"],
    teaches: "Liquid-mixture models ordered by the information each requires about the pair: pure-component vapor pressures (ideal solution), constants regressed on the pair (Wilson, NRTL), groups (UNIFAC), sigma-profiles (COSMO-SAC), molecular constants with an association scheme (PC-SAFT).  Four are evaluated live on ethanol and water at 101.325 kPa against measured points, after an area test of the data; a fitted pair holds over the data it was regressed on.",
    theory: "ch:pcsaft",
  },
  {
    //  THE FIRST PAGE UNDER THE TEXTBOOK RULING (credo §10, 2026-08-31).
    //  It sits beside the comparison rather than inside it: `four-ways`
    //  answers "which rung, and what did it know", this answers "where does
    //  the number come from".  Growing the derivation inside a card would
    //  have made one page answer two questions badly.
    id: "cosmo-sac-theory", level: "advanced", blurb: "Activity coefficients from sigma-profiles, with the engine.",
    label: "COSMO-SAC",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Activity coefficient of a liquid mixture from the sigma-profiles of its molecules, as src/thermo/activityCoefficient/CosmoSac.cpp evaluates it: exchange energy of a segment pair, damped fixed-point segment activity coefficient, residual and Staverman-Guggenheim combinatorial parts, infinite dilution, and the 2002 and LVPP-HFTZVP-2018 constant sets; ethanol and water are computed live, each intermediate is printed beside the engine's result.",
    //  THE GUIDE SECTION WAS WRITTEN FOR THIS PAGE, not pointed at.
    //  COSMO-SAC had NO theory anchor at all -- every other model on the
    //  comparison page has one (ch:pcsaft and the rest) and this one did
    //  not, which is why the first draft here invented `ch:cosmosac` and
    //  methodTheoryAnchors refused it: the viewer would have opened the PDF
    //  at page 1 and said nothing.  Two tests then made the contract
    //  explicit -- a live tool MUST name a section -- so the credo §10
    //  worry about two homes is settled by the project's own rule rather
    //  than by preference: both exist, and they are checked against each
    //  other.  The guide carries the formal statement, this page carries
    //  the taught one; equations \eqref{eq:cosmo-dw} and
    //  \eqref{eq:cosmo-gamma} are the same two the steps below derive.
    theory: "ch:cosmosac",
  },
  {
    //  ONE PAGE, THREE MODELS -- and that is the pedagogy, not a shortcut.
    //  Wilson, NRTL and UNIQUAC share a trunk (local composition, Boltzmann
    //  weighting); three pages would repeat it three times and bury what
    //  actually separates them, which is what each is willing to pay for.
    id: "local-composition", level: "advanced", blurb: "Wilson, NRTL and UNIQUAC: the equations as the engine evaluates them.",
    label: "Local-composition models (Wilson · NRTL · UNIQUAC)",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The activity coefficient and the excess Gibbs energy; the local-composition relation; the Wilson, NRTL and UNIQUAC equations as the engine evaluates them, each beside its textbook form, worked on acetone + methanol with the catalogue's records; why the Wilson equation gives one liquid phase only; what the engine substitutes for a pair without parameters, and where a case authorizes it; the choice among the three.",
    theory: "ch:activity",
  },
  {
    //  C1050 part 1 (2026-12-24, Vítor: how do the excess properties come out of the activity model?): one state,
    //  one slope of gE per section, one ledger; rows recorded by bin/curate/c1050_excess_rows.py, measured values quoted.
    id: "excess-properties", level: "intro",
    blurb: "From one Gibbs function to heat, entropy, heat capacity and volume.",
    label: "Excess properties: what one Gibbs function gives an energy balance",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How every excess property of a liquid mixture comes out of the excess Gibbs energy of an activity model, one slope at a time, on equal moles of ethanol and water at 25 °C: the activity coefficients as the ends of a tangent, with the composition as a control; the excess enthalpy as the slope of gE/T against 1/T, beside measured heats; the excess entropy as what is left, and its share of the deviation from 25 to 110 °C; the excess heat capacity as the slope of the slope; the excess volume, on which a model without pressure is silent, beside measured densities; why parameters fitted to boiling points alone can give a heat of the wrong sign; the ledger of what comes from the model, what comes from the component records and which equipment reads each row; and what a mixer of the engine counts today. Eight worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:excess-properties-from-gamma",
    fedBy: "gui/src/ui/methods/excessPropertiesTable.json (bin/curate/c1050_excess_rows.py: props runs on the ethanol-water pair and two runs of tank01_two_feeds) and the temperature curve of calorimetryTable.json",
  },
  {
    //  READ AFTER `local-composition`, and the page says so in its first
    //  sentence: UNIFAC is UNIQUAC's residual evaluated on groups, so
    //  re-deriving the lattice a third time would teach that they are
    //  unrelated.  Points at sec:unifac, which already exists -- checked
    //  before writing the field, after the COSMO-SAC draft invented one.
    id: "unifac-theory", level: "advanced", blurb: "Activity coefficients of a liquid mixture from its structural groups.",
    label: "UNIFAC (activity coefficients from groups)",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The UNIFAC activity coefficient as the engine evaluates it: molecular r and q summed from group parameters, the Staverman-Guggenheim combinatorial part, one interaction parameter per ordered main-group pair entering as Psi = exp(-a/T), the group activity coefficient, and the residual part as the change of each group from the pure liquid to the mixture.  Seven worked examples on a live engine scan, with a hand calculation set beside the engine's gamma, and the engine's treatment of a main-group pair the published table does not list.",
    theory: "sec:unifac",
  },
  {
    //  THE FIRST EQUATION OF STATE on this shelf, and the page opens on
    //  that difference rather than on a formula: the other four build an
    //  excess Gibbs energy and cannot say what a density is.
    id: "pcsaft-theory", level: "advanced", blurb: "Residual Helmholtz energy: chains, dispersion, association, roots.",
    label: "PC-SAFT equation of state",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "The PC-SAFT equation of state as the engine evaluates it: the reduced residual Helmholtz energy as a hard-chain, a dispersion and an association term, the temperature-dependent segment diameter and packing fraction, the dispersion series and combining rules with k_ij as a correction, Wertheim's site fractions closed to the association term, and the derivatives that give Z, P, the density roots and ln phi. Six worked examples: a live scan of the vapor root, the page's arithmetic set beside the engine's liquid roots and site fractions, and the recorded ethanol-water flash against a fitted model. The association scheme is part of the fit.",
    theory: "ch:pcsaft",
  },
  {
    //  BESIDE McCABE, NOT INSTEAD OF IT.  McCabe-Thiele spends constant
    //  molar overflow to get straight operating lines, and until this page
    //  that assumption could only be BELIEVED -- nothing let a reader see
    //  what it costs.  Ordered by the owner, 2026-08-31.
    id: "ponchon-savarit", level: "core", blurb: "Enthalpy-concentration diagram, difference points, stages and minimum reflux.",
    label: "Ponchon-Savarit method",
    discipline: "Separations & phase equilibria",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The enthalpy-concentration diagram of a binary and the Ponchon-Savarit construction on it: saturated-liquid and saturated-vapor enthalpy as the engine prices them, tie lines, the difference points of the rectifying and stripping sections, internal flows by the lever rule, stages stepped off between them, minimum and total reflux, and the same column under constant molar overflow on the same equilibrium data.",
    theory: "ch:ponchon",
  },
  {
    //  THE FIRST PROCESS PAGE on this shelf, and it earns the place because
    //  its lesson only exists BETWEEN two units: the same twelve species
    //  minimised twice, 900 K apart, and the sulfur allotrope flips.  A
    //  one-unit page could not show it, which is why it is not a method
    //  page with a worked example.
    id: "claus-gibbs", level: "advanced", blurb: "Gibbs minimization of a Claus furnace and boiler, run live.",
    label: "Gibbs equilibrium: the Claus thermal stage",
    discipline: "Reaction engineering",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Equilibrium by Gibbs-energy minimization under element balances: element potentials, the standard-state Gibbs energy of a species, an adiabatic temperature as the root of an enthalpy balance, the sulfur allotropes of a Claus furnace and boiler, and the H2S to SO2 ratio against the air rate, each worked on the bundled case claus01_thermal_stage.",
    theory: "ch:gibbs-reactor",
  },
  {
    //  THE PAIR IS THE POINT.  Read beside `claus-gibbs`: that page
    //  minimises a Gibbs energy over ideal gases with no solvent and no
    //  charge; this one solves an aqueous equilibrium where the same sulfur
    //  wears three names and the pH decides which.  A student who meets only
    //  one of them learns that "the model" is whichever one they met.
    //
    //  It does NOT claim the two streams join, and its last box says so --
    //  a rich-amine acid gas is not a sour-water overhead, and the tidy
    //  story would be worth less than the distinction.
    id: "sour-water", level: "core", blurb: "Speciation of H2S, CO2 and NH3 on each stage of a stripper.",
    label: "Sour-water stripping: speciation and the reactive column",
    discipline: "Separations & phase equilibria",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Weak-electrolyte equilibria of dissolved gases (H2S(aq) and HS-, the pH decides the split), the speciation equations with electroneutrality, the effective K-value a reactive stage returns to the MESH equations, and the pH profile of a three-family sour-water stripper, each worked on the bundled case stripper02_sour_water_h2s at a reflux ratio set by the control.",
    theory: "ch:speciation",
  },
  {
    //  ASKED FOR by the owner the same evening he could not find the Design
    //  Guide in the Help menu -- and the two are one problem: that guide IS
    //  the rules-of-thumb reference and was unreachable from the app.
    //
    //  The page carries NO rule text, deliberately.  Transcribing heuristics
    //  into TypeScript would be a second home for numbers a student acts on,
    //  several beside named safety standards; the index is DERIVED and every
    //  row deep-links into the guide's own chapter.  What it adds is a filter
    //  across all sixty titles at once and the guide's framing kept in front
    //  of the reader.
    id: "rules-of-thumb", level: "intro", blurb: "Design heuristics and the index of the Process Design Heuristics guide.",
    label: "Design heuristics (choosing equipment before simulating)",
    discipline: "Heat transfer & energy",
    kind: "notes", status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "Design heuristics as hypotheses: the number of designs a problem carries (the product of the options of its decisions), the condition under which a heuristic screen repays its cost, the deviation of a stated range from a simulated value, and the decisions that belong to a standard. The figure indexes the chapters of the Process Design Heuristics guide, each row opening the guide at the chapter that states the rule.",
    //  The Theory Guide derives no heuristic, so Help lands on its MAP
    //  (which chapter derives what) -- an index for an index.  It used to
    //  carry "ch:gibbs-reactor", copied from the entry above (C277).
    theory: "ch:theory-map",
  },
  {
    //  FIRST among the constructions, deliberately.  Until this existed the
    //  list went from "what is a temperature" straight to McCabe-Thiele, so a
    //  student met the STAIRCASE before ever meeting one STEP -- which is how
    //  people end up able to draw the construction without being able to say
    //  what either line means.
    id: "flash-operating-line", level: "core", blurb: "Flash balance, operating line, K-values, Rachford-Rice, bubble and dew points.", label: "Equilibrium flash",
    discipline: "Separations & phase equilibria",
    kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The equilibrium flash as one stage: the component balance as an operating line of slope -L/V through (z, z) on the x-y diagram, the vapor fraction by the lever rule, K-values as the engine's thermodynamics gives them, the Rachford-Rice equation with the engine's phase test and solver, and the bubble and dew points as its two limits.",
    theory: "ch:flash",
  },
  //  C747 P1 (2026-12-15): the entry chapter of the branch "Process formulation and balances".
  //  A tank with two feeds and one outlet, the case steady/flowsheets/tank01_two_feeds run live:
  //  boundary, streams, basis, steady state, component and element balances, the energy
  //  balance, the count of specifications and the closure of a solved problem.
  {
    id: "process-formulation", level: "core",
    blurb: "Boundary, streams, basis, unknowns and specifications, and the closure of a balance.",
    label: "Process formulation",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A process problem before any equation: the system boundary and the streams that cross it, the stream specification and the basis of calculation, steady state with the component and element balances, the energy balance of the same boundary, the count of unknowns, equations and specifications that says whether the problem is posed, and the closure of a solved problem; one tank with two feeds run live, the engine's stop on an absent outlet file and on an absent temperature, and three open problems on new states with worked solutions.",
    theory: "sec:process-formulation",
  },
  //  C755 A1 (2026-12-19): "From ideal stages to hardware", steps 1-7 of 12.  NOT LIVE until slice A2
  //  adds steps 8-12 (the device, the catalogue HETP, the controlling film, the fast reaction, the
  //  absorber's solvent); then status becomes "live" and the tool enters the Distillation family of
  //  the curriculum tree after "equilibrium-or-rate-based".
  {
    id: "stages-to-hardware", level: "core",
    blurb: "The decisions that turn a stage model into a real column.",
    label: "Hardware",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "One cyclohexane and n-heptane splitter followed through the decisions of a design: the flowsheet loop and the all-stage column solve, what the stage model is given and never asked, a stage count before any stage is solved, a diameter before an efficiency, one declared efficiency against one computed for every tray, a bed's height and diameter in place of trays, and the engine varying one declared number to meet a target, then trays against packing, fast and slow reaction, three absorbers and their solvents, and which film holds the resistance.",
    theory: "sec:stages-to-hardware",
    fedBy: "gui/src/case/stagesToHardwareTable.json (bin/curate/c755_stages_table.py, golden rows of shortcut03, column37, column21, "
      + "ratebased05, packing01, trayEfficiency01 and packedAbsorber01-05) and live copies of column37 and process05",
  },
  //  C1000 (2026-12-20), slice K1: how chemical companies compete; branch 6, node `economics`, after the demand.
  {
    id: "chemical-competition", level: "core",
    blurb: "Cost curve, marginal producer, capacity cycle, contracts and barriers to entry.",
    label: "Competition",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "One ammonia flowsheet run as eight producers that differ in the cost of the hydrogen they buy and in scale (a declared teaching construction), each with its direct variable cost, cash cost and full cost; the producers sorted by cash cost into a cost curve with the demand as a knob, the marginal producer and the price it sets, who earns and who closes at that price, the public price drawn on the curve, the lump of capacity that moves the demand line to a cheaper step, and live runs of one producer at each price; then what decides the cost (the hydrogen price and the capital exponent that the costing method gives, with the correlations the engine extrapolates named), commodity against specialty on the variable share of the yearly cost, integration read as the hydrogen the plant can afford, contracts as three families of runs (the operating rate, take-or-pay on the bought feed, a formula price that follows the hydrogen cost), two regions with a freight per tonne and one ad valorem duty solved as a transport problem with import parity and netback, a license as the royalty row of another case, barriers to entry as the band between cash and full cost, ten questions each answered by a row, a quiz and four problems with worked solutions.",
    theory: "sec:chemical-competition",
  },
  {
    id: "chemical-network", level: "core",
    blurb: "Plant recipes, a price along a chain, coupled products and what travels.",
    label: "Network",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The industry as recipes joined together: the feed that three shipped plants and one cell take for each tonne of product, set against the least of the reaction equation; a price that walks down a chain by the product of the recipe factors, from natural gas to ammonia and urea, set against the yearly unit values of public statistics; the spread that a link keeps, positive in three links and negative in the one from toluene to benzene; chlorine and caustic soda as coupled products, whose sum alone has a cost, with the plane of the two prices and the electricity line of four years; the year in which the caustic soda buyer leaves, on a price control with the hydrogen vented or burned; three plants side by side, first the heat inside one plant and then the hydrogen and steam that can cross the fence; the share of production that crosses the border against the boiling point; four placements of a cell room; four problems with worked solutions and a quiz of seven.",
    theory: "sec:chemical-network-recipes-and-pairs",
  },
  //  C666 (2026-12-20), slices K1-K2: which model to choose and which is worth developing, on two pans (what a model
  //  asks, what it gives), every weight an engine run or a count of the catalogue.  Branch 9, node
  //  `regression-validation`, third child after `sentence-to-decision`.
  {
    id: "choosing-a-model", level: "core",
    blurb: "What a model asks and what it gives, weighed for one decision.",
    label: "Model choice",
    discipline: "Property data & parameters", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Models weighed on two pans for one decision: what each family asks (parameters of the molecule or of the pair, the measurement that produces them, how many the catalogue holds, the engine's stop sentence for a parameter that no source holds), what it gives (the average absolute deviation of four models of one pair against twelve measured points, two data sets named; what a binary parameter buys on held-out points, scored on the quantity the decision reads; whether the data can fix it), what a calculation costs (instruction counts as a ratio to NRTL, never seconds), how far a parameter-free law stretches beyond its derivation, the equipment correlations as models, where a model is importantly wrong (three equations of state against the reference equation, the roots they answer with, two forms of UNIFAC), two decisions of which one feels the model, where development pays, and seven questions to ask before choosing.",
    theory: "sec:choosing-a-model",
    fedBy: "gui/src/ui/methods/choosingAModelTable.json (bin/curate/c666_choosing_table.py, golden rows of sixteen cases), modelAppetite.json and modelCost.json",
  },
  //  C665 (2026-12-19), slices K1-K2: the numbers an engineer carries; LAST in the node `modelling`.
  {
    id: "orders-of-magnitude", level: "core",
    blurb: "The numbers an engineer carries, each with its reason and its limit.",
    label: "Orders of magnitude",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Water against a gas at ambient conditions in six ratios with the reason for each, the three transports on one logarithmic ruler of m2/s and the time to diffuse a length, twelve fluids on a map of viscosity against density, the molar volume of an ideal gas, the pressure under a head of water and the kilowatt-hour, the kettle, the entropy of vaporization and the vapor pressure of three liquids, the ratio of a rate for ten kelvin, film coefficients and the resistance that governs, two lines and the cost rule, what a logarithmic axis hides, and a recall of the numbers; every value is a golden row of a case rounded by one rule to two significant figures, and each estimate is asked before the engine's value is shown.",
    theory: "sec:orders-of-magnitude",
    fedBy: "gui/src/case/ordersOfMagnitudeTable.json (bin/curate/c665_head_numbers_table.py, golden rows of headNumbers01-03, rate02, three exchangers and two lines; ordersOfMagnitudeScans.json is a recorded run)",
  },
  //  C747 P2 (2026-12-15): the last chapter of the trunk of the branch "Thermodynamics".  The Gibbs
  //  energy as the potential at fixed T and P, the chemical potential, the partial molar property,
  //  the Gibbs-Duhem relation and the criterion of equilibrium, on water on its saturation line
  //  (props/thermo/refEoS02_water_saturation_phases), the element potentials of the water-gas shift
  //  (steady/gibbs/gibbs01_water_gas_shift) and the liquid pair of binary04.
  {
    id: "gibbs-chemical-potential", level: "core",
    blurb: "Gibbs energy as the potential at fixed T and P; chemical potential.",
    label: "Gibbs energy and chemical potential",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The Gibbs energy as the potential of a system at fixed temperature and pressure, the chemical potential as the change of it per mole added, the partial molar property and the sum over components, the Gibbs-Duhem relation, and the criterion of equilibrium for phases and for a reaction; read on water on its saturation line (the Gibbs energy and the fugacity coefficient equal in the liquid and the vapor at 450 K), on the element potentials of the water-gas shift (the stoichiometric sum of the chemical potentials), and on the liquid pair of water and 1-butanol (equal activities and the Gibbs-Duhem terms of the engine's table); three open problems with worked solutions.",
    theory: "sec:chemical-potential",
  },
  //  C747 P3 (2026-12-15): the entry chapter of the sub-branch "Pure substances and cycles" of
  //  Thermodynamics.  The pressure-temperature plane of one substance, the saturation line with its
  //  triple and critical points, the quality and the lever rule, the latent heat and the Clapeyron
  //  equation, superheat and subcooling, and the four pairs of variables that fix a state, on water
  //  (props/steam/steam04_rankine_dome, flashSpec01, phase01 and refEoS02).
  {
    id: "pure-fluid-states", level: "core",
    blurb: "Saturation line, quality, lever rule and latent heat of water.",
    label: "States of a pure fluid",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "How one substance divides the pressure-temperature plane into solid, liquid and vapor; the saturation line from the triple point to the critical point (vapor pressure against temperature); the vapor quality and the lever rule inside the dome, checked on the exhaust of an expansion; the latent heat as the temperature times the entropy difference and the Clapeyron slope of the line, checked on the engine's table; superheat and subcooling at the boiler pressure; and the four pairs of variables that fix a state on the plateau, read on a flash; three open problems with worked solutions.",
    theory: "sec:pure-fluid-states",
  },
  //  C747 P4 (2026-12-15): the entry chapter of the sub-branch "Phase equilibrium" of Thermodynamics.
  //  What two phases in contact share, the phase rule counted from it, the partial pressure and the
  //  K-value, and the first bubble and the last drop of an ideal binary with the tie line between them
  //  (props/thermo/flashSpec04_benzene_toluene_bubble_dew and refEoS02).  Also the home of the bubble
  //  point, the dew point and the K-value (move M4, from the flash chapter of Distillation).
  {
    id: "phases-in-contact", level: "core",
    blurb: "Phase rule, partial pressure, K-value, bubble and dew points.",
    label: "Phases in contact",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "What a liquid and a vapor in contact share (temperature, pressure and the chemical potential of each component); the phase rule counted from those equalities; the partial pressure and the K-value; and the first bubble and the last drop of an ideal binary of benzene and toluene at 101325 Pa, with the tie line and the lever rule between them, read on the engine's flash specified by a vapor fraction; three open problems with worked solutions.",
    theory: "sec:phases-in-contact",
  },
  //  C775 (2026-12-19): the entry chapter of the branch "Dynamics, instrumentation and control".  The
  //  steady tank of "Process formulation" with its accumulation term kept: a ramp with the outlet imposed
  //  (ctrl25), the tracer lag at constant volume (ctrl26), the same lag as the Bode point at omega tau = 1
  //  (ctrl19), and the valve that makes the level settle (ctrl24).
  {
    id: "tank-response", level: "core",
    blurb: "The tank with accumulation: ramp, first-order lag, Bode point, self-regulation.",
    label: "The tank in time",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "The tank of the steady balances with its accumulation term kept: the moles held ramp when a pump imposes the outlet flow, a tracer at constant volume follows a first-order lag of time constant N/F (63 per cent after one), the same tank driven sinusoidally gives the Bode point at omega tau = 1, and a valve outlet makes the level settle where a pump lets it integrate.",
    theory: "sec:tank-response",
  },
  //  C215 (2026-12-25): the key reactions of a biorefinery as three ways of taking oxygen out of a sugar, tied by the electron
  //  count; rows by bin/curate/c215_biorefinery_rows.py on copies of landscape06_nitrogen_fixation_routes.
  {
    id: "biorefinery-reactions", level: "core",
    blurb: "From sugar to fuel: what leaves with the oxygen, what stays.",
    label: "Biorefinery reactions",
    discipline: "Modeling & scale-up", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How a fuel is made from a sugar or a fat by taking its oxygen out: heating value per kilogram against oxygen; the three exits of oxygen (water, water with bought hydrogen, CO2) as directions on the map of hydrogen and oxygen per carbon, with the lever rule on carbon; the electron count of a molecule, its conservation and the band of heat per mole of electrons; why energy yields lie near 95 % while mass yields do not; the ceiling of the carbon yield without outside hydrogen and the acid that passes it; the hydrogen bill of a sugar and of a fat, with the CO2 of that hydrogen; the equilibrium of the atoms of sugar and water from charcoal to hydrogen, with and without solid carbon; which species have a heat of formation; and four numbers for choosing a route.  Nine worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:oxygen-removal-biorefinery",
    fedBy: "gui/src/ui/methods/biorefineryReactionsTable.json (bin/curate/c215_biorefinery_rows.py: reactionGibbs and gibbsMap runs on copies of props/gibbs/landscape06_nitrogen_fixation_routes)",
  },
  //  C747 (2026-12-20): the first chapter of the sub-node `recycle-purge-bypass`; golden rows of two shipped loops.
  {
    id: "recycle-and-purge", level: "core",
    blurb: "Two boundaries of a loop: recycle ratio, conversion per pass, purge.",
    label: "Recycle and purge",
    discipline: "Modeling & scale-up", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A flowsheet with a stream that returns has two boundaries: the outer one balances the fresh feed against the products, the mixer's adds the recycle and gives what the reactor is fed.  The conversion per pass divides the extent by the reactant entering the reactor, the overall conversion by the fresh reactant only; an inert leaves a loop only by its purge and rises until the purge carries out what the make-up brings; total moles are counted with a generation term; a bypass is the same splitter joined downstream.",
    theory: "sec:conv-recycle",
  },
  //  C656 (2026-12-20): what a run proves and what it assumes; THIRD child of the node `how-choupo-works`.
  //  The laws file, the closures, entropy per unit, an assumed efficiency on the steam-cycle knob, a correlation,
  //  the three values of a verdict, a damaged pair, the critical point, an electrolyte outside its range, the
  //  anchor rows, the four questions; LIVE since slice L2 (quiz of five, three problems).
  {
    id: "useful-model", level: "intro", blurb: "One motor sized by a law, a correlation and a rule.",
    label: "What makes a model useful?",
    discipline: "Modeling & scale-up", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "When a model changes a decision: the motor of a pump that lifts water through a line, answered by the bound of a law, by semi-empirical correlations (friction factor with its theoretical form and its calibrated numbers in two colors, the measurements that theory saves, the expected pump efficiency with its uncertainty) and by two rules of thumb, each with its margin on one axis of motor sizes; the decision margin of each quantity set beside its uncertainty, and where each kind of knowledge stops. One knob, the flow of water, runs pipe01_water_line and pump03_generic_selection; two worked problems and a quiz of four.",
    theory: "sec:useful-model",
  },
  {
    id: "logic-and-measurement", level: "core",
    blurb: "What a run proves for any input, what only a measurement gives.",
    label: "Proof and assumption",
    discipline: "Modeling & scale-up", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "The two kinds of sentence a run says: the verdicts of the laws (mass, elements, energy, second law, exergy), true for any input and read from the file the engine writes, and the declared assumptions (an efficiency, a correlation, a pair of parameters) that only a measurement supplies; how far an assumed efficiency and a correlation move an answer (two numbers from two runs), a decanter whose every balance closes while the second liquid is lost, three equations of state near the critical point, a simple activity law outside its range, and the anchor rows, a hand check against a measurement; a quiz of five and three open problems with worked solutions.",
    theory: "sec:logic-and-measurement",
  },
  //  C754 K1 (2026-12-18): the case-study chapter of the Distillation branch, steps 1-6 (the separation and its
  //  balances, the model and the pressure, what the plant fixed, the shortcut's refusal and estimate, the
  //  rigorous column against the plant, the utilities and the bare-module costs), read from the five Klemola
  //  cases.  LIVE since slice K2 (steps 7-12, problems, quiz), the last child of the Distillation node.
  {
    id: "column-case-study", level: "core",
    blurb: "One measured butane splitter, from the feed to the money.",
    label: "Case study",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "One industrial i-butane / n-butane splitter taken through the decisions of its design in order, each step with the numbers the engine gives for this column, the number the plant gave, and the chapter that teaches the method: the separation and the balances that must close, the model of the equilibrium and the pressure, what the plant fixed, a first estimate by shortcut (the engine's stop on the full feed and the answer without the butenes), the stage-by-stage column against the plant's measured products, the utilities and bare-module costs, how real a tray is, the rated valve tray and its flooding, the two duties, the temperature profile a controller starts from, the relief load when the cooling fails, and three live damaged copies that stop at the specification check.",
    theory: "sec:column-case-study",
  },
  //  C759 (2026-12-19): the exergy chapter of the Distillation case study: column14 (the measured splitter) beside
  //  column44 (the same column with a mechanical-vapour-recompression heat pump), read from their goldens and the
  //  twin's README ledger; the three engine limits of the twin stated on the page.
  {
    id: "column-exergy-heat-pump", level: "core",
    blurb: "Where a column's exergy goes, and what a heat pump saves.",
    label: "Not the villain",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The second-law ledger of one measured industrial butane splitter before and after a mechanical-vapor-recompression heat pump: the exergy the column itself destroys against the exergy the purchased steam loses in the drop to the reboiler, the duties, the compressor work and the COP, why a close-boiling split suits a heat pump, the COP against the published ones, primary energy and exergy bought and the second-law efficiency before and after, the heat-pump loop's own ledger, the three engine defects of the case stated as they are, and what a fair comparison with a membrane or another separation would need.",
    theory: "sec:not-the-villain",
  },
  //  C588 (2026-12-19): the reboiler-condenser-choice chapter, after "column-design" in the Distillation node
  //  once slice K2 lands (status "planned" until then).  One column, two reboiler routes the engine designs
  //  (a kettle and a vertical thermosiphon) and the condenser variants (live since slice K2), on goldens of column32 / column32b /
  //  column17 and recorded native runs with one key changed.
  {
    id: "reboiler-condenser-choice", level: "core",
    blurb: "A kettle and a thermosiphon on one duty, and the condenser.",
    label: "Reboiler and condenser",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "One column and one duty, the reboiler designed two ways by the engine: a kettle (a pool around a bundle) and a vertical thermosiphon (a loop driven by a density difference), with the coefficients, the critical flux and the circulation read from the engine's rows, the areas side by side, the effect of a hotter or colder steam and of the column pressure, the condenser variants (total or partial, the orientation of the tubes, the coolant) and the sentences the engine prints where it does not size an item; the engine rows of the decision tables; three open problems with worked solutions.",
    theory: "sec:reboiler-condenser-choice",
  },
  //  C777 (2026-12-26): the vacuum system of a column, third piece of equipment at the column head.  Its rows are
  //  runs of vacuum01, vacuum02 and copies; the leak and every efficiency are declared, and no capital is counted.
  {
    id: "vacuum-system", level: "core",
    blurb: "What a condenser cannot hold, and what pumping it out costs.",
    label: "Vacuum system",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Why a column under vacuum needs ejectors or a pump although its condenser turns the vapor into liquid, on one column head at 0.10 bar: the gas that does not condense; a declared air leak, the choked hole that explains it and the pressure rise test that measures it; the vapor that saturated air carries, against temperature; a vent condenser and what it saves; the entrainment and compression ratios of one steam ejector stage and its limit; two and three stages with and without condensers between them; the pressure between the stages, its lower limit and its flat best value; 20 mbar in three stages; the column pressure when the leak doubles and the steam stays; ejectors against a liquid ring and a dry pump by the energy of a year.  Ten figures, ten worked examples, three controls on recorded runs, six problems with their solutions and a quiz of seven.  The leak and the efficiencies are declared; nothing is held to a measured ejector and no machine is priced.",
    theory: "sec:vacuum-system-column",
    fedBy: "gui/src/ui/methods/vacuumSystemTable.json (bin/curate/c777_vacuum_rows.py: vacuum01, vacuum02 and copies with other condenser temperatures, stages, pressures, leaks and steam; a compressor on the same load; the utilities records)",
  },
  //  C733 (2026-12-19): the packing-correlations chapter, a child of Absorption and extraction (seeAlso in
  //  Distillation): what a packed bed asks of a correlation, the packing as a record, two models on one bed, the
  //  effective area, the two films, the pressure drop, the holdup and the flood point against measured points,
  //  what the choice of law costs in bed height, and which law for which service.  Numbers are golden rows of
  //  the five packing cases and recorded native runs.
  {
    id: "packing-correlations", level: "core",
    blurb: "What the packing correlations say against what was measured.",
    label: "Packings",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "What a packed bed asks of a correlation (the effective area, two film coefficients, the holdup and the pressure drop), a packing as a record and the sentence the engine prints for a packing declared with too few constants, two models on one bed, the effective area against two laboratories, the liquid and the gas film, the pressure drop, the holdup and the flood point, what the choice of law costs in the height of one bed, and the window of each law; three open problems with worked solutions.",
    theory: "sec:packing-correlations-chapter",
  },
  //  C1065 (2026-12-24): CO2 absorbed by caustic soda in a packed tower, from the film to the height of the bed; rows by
  //  bin/curate/c1065_reactive_rows.py on copies of packedAbsorber05 and on the twelve cases of packedAbsorber06.
  //  C677 (2026-12-26): section 9, the reaction shared between film and bulk, on copies of packedAbsorber08.
  {
    id: "reactive-absorption", level: "advanced",
    blurb: "A gas that reacts in the liquid film, and its tower.",
    label: "Reactive absorption",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Absorption with chemical reaction in a packed column, solved along the bed: why water ends saturated and caustic soda does not (capacity) and why the reaction in the film speeds up the transfer (rate); where the resistance sits; the film thickness, the reaction depth and the two clocks of the film; the free CO₂ across one film for water, for a reaction in the bulk only and for a reaction in the film; the Hatta number from four numbers and the enhancement factor on every recorded cell; the limit set by the supply of hydroxide; gas, hydroxide and enhancement along the bed with the balance closed; the height or the hydroxide that 90 % costs; twelve measured runs of a laboratory column beside the model, as a bound and not a validation; a slower reaction shared between the film and the bulk, from almost no reaction to one that ends in the film, with an illustrative constant; and the three situations in which the reaction does not help.  Ten worked examples, six problems with solutions and a quiz of eight.",
    theory: "sec:reactive-absorption-read",
    fedBy: "gui/src/ui/methods/reactiveAbsorptionTable.json (bin/curate/c1065_reactive_rows.py: runs of packedAbsorber05_CO2_NaOH_reactive, packedAbsorber06_tontiwachwuthikul_T01 to T12, packedAbsorber08_liquid_reaction and the props operation reactiveFilm)",
  },
  //  C747 P6 (2026-12-19): the entry chapter of the sub-branch "Electrolyte solutions" of Thermodynamics.
  //  C747 P5 (2026-12-19): the entry chapter of the node "Chemical equilibrium" of Thermodynamics.
  //  How far a reaction goes at fixed temperature and pressure: the extent, the slope of the Gibbs
  //  energy along it, the equilibrium constant, the quotient and the direction, the element
  //  balances; read on the water-gas shift reaction by two routes of the engine
  //  (steady/gibbs/gibbs01_water_gas_shift and props/gibbs/reactionEquilibrium01_water_gas_shift_K).
  {
    id: "reaction-equilibrium", level: "core",
    blurb: "Extent of reaction, Gibbs energy slope, equilibrium constant, quotient.",
    label: "Reaction equilibrium",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "How far a reaction goes at fixed temperature and pressure: the extent that replaces the amounts of all species, the slope of the Gibbs energy along it as the sum of the stoichiometric coefficient times the chemical potential, the equilibrium constant from the standard Gibbs energy, the reaction quotient and the direction of change with Le Chatelier's principle, and the element balances that count the independent reactions; read on the water-gas shift reaction solved by two independent routes of the engine that meet at one number; three open problems with worked solutions.",
    theory: "sec:reaction-equilibrium-k",
  },
  //  What an ion adds to a balance and to a scale of composition: the charge balance, the molality, the
  //  ionic strength, the mean activity coefficient and the pH, read on a dilute sodium chloride solution
  //  (props/electrolyte/composition02_nacl_dilute).  The models of the coefficient are the chapter on the
  //  electrolyte models; `speciation` is homed here (moved from the sour-water chapter by M6).
  {
    id: "ionic-solutions", level: "core",
    blurb: "Charge balance, molality, ionic strength, mean coefficient, pH.",
    label: "Ionic solutions",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "What an ion adds to a balance and to a scale of composition: the species of a sodium chloride solution and the balance of each total, the charge balance that closes the system and fixes the pH, the molality and the activity of an ion, the ionic strength and the mean ionic activity coefficient, and the pH as an activity, read on one dilute run of the engine; three open problems with worked solutions.",
    theory: "sec:ionic-solutions",
  },
  //  C525 (2026-12-19): "The books of a plant, from zero", the first chapter of the node "Costs and risk".  The three
  //  statements of one spray-drying plant on a ladder of three runs (economics04, 05, 05b), thirteen steps, one knob per step.
  {
    id: "economics-from-zero", level: "core",
    blurb: "The three statements of one plant, one change at a time.",
    label: "Books from zero",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "The money of one spray-drying plant read year by year from the engine's three statements: the income statement from revenue to profit after tax, the cash-flow statement from profit to closing cash and the balance sheet that ties the two to the plant and its owners, with one number changed at a time (depreciable life, tax rate, discount rate, days of credit, the loan's rate and share) to see which rows move and which stay, then the internal rate of return, the payback, the break-even price, the itemized working capital, the sensitivity bars and a loan.",
    theory: "sec:economics-from-zero",
  },
  //  C747 P8 (2026-12-19): the entry chapter of the branch "Unit operations".  What every separation does to
  //  a feed and what is asked of it: the purity and the recovery, the separation factor of one stage, the
  //  separating agent, the equilibrium stage and countercurrent contact, read on ONE feed taken to a flash,
  //  a shortcut design and a rigorous column (flash01, shortcut01 and column01 of the tutorial set).
  {
    id: "unit-operation-principle", level: "core",
    blurb: "Purity, recovery, separation factor, agent, stage, countercurrent.",
    label: "The principle of a unit operation",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "What every separation does to a feed and what is asked of it: the purity and the recovery of a product, the separation factor that one equilibrium stage makes, energy or a material as the separating agent, the equilibrium stage and its departure, and countercurrent contact as the stage repeated against a flow, read on one benzene and toluene feed taken to a flash, a shortcut design and a rigorous column.",
    theory: "sec:unit-operation-principle",
  },
  //  C747 P7: the entry chapter of the branch "Transport phenomena".  The balance on a differential volume,
  //  the three flux laws with their coefficients, and the species and heat balances of one catalyst pellet
  //  (props/reactor/thiele01_sphere_first_order, thiele02_prater_temperature), with the boundary conditions
  //  and the flux at the surface.  The groups, nu and alpha stay in the chapter on dimensionless groups.
  {
    id: "local-balance", level: "core",
    blurb: "Balance on a small volume, three flux laws, boundary conditions, wall flux.",
    label: "Local balances and fluxes",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The balance on a differential volume, the three molecular flux laws of momentum, heat and a species with their coefficients at one state, the species and heat balances of a catalyst sphere as the engine solves them, the boundary conditions, and the flux at a surface read as a transfer coefficient and a layer thickness; three open problems with worked solutions.",
    theory: "sec:local-balance",
  },
  //  C1088 (2026-12-27): where the coefficients of the three flux laws come from in a gas.  Five moving drawings replay recorded
  //  simulations (bin/curate/c1088_kinetic_discs.py); the engine's rows and the reference values by bin/curate/c1088_kinetic_rows.py.
  {
    id: "kinetic-theory", level: "core",
    blurb: "Why a gas has the viscosity, conductivity and diffusivity it has.",
    label: "Kinetic theory of gases",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption", "simulation"],
    teaches: "Pressure as impacts and temperature as kinetic energy, the spread of molecular speeds, the mean free path, and the one picture that gives the viscosity, the conductivity and the self-diffusivity of a gas, shown by five moving recordings of a model gas; why the viscosity of a gas ignores the pressure and rises with temperature; the Knudsen number; Chapman and Enskog's theory with its collision integral, the two Eucken forms and Wilke's mixture rule as the engine applies them, held against reference values for eight gases and for helium with argon; four worked problems.",
    theory: "sec:kinetic-theory-gases",
  },
  //  C1062 (2026-12-24): the chapter of the node "Mass transfer".  Distance and time of diffusion, the size of D in gases and
  //  liquids, its estimates held to measurements, and the film thickness D/k; rows by bin/curate/c1062_diffusion_rows.py.
  {
    id: "diffusion-and-films", level: "core",
    blurb: "How far molecules diffuse, and how thin a flow makes the way.",
    label: "Diffusion and films",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Molecular diffusion and the film that a flow leaves at a surface: the random walk, a cloud of walkers and why the square of the distance grows with time; why the diffusivity is near 1e-5 m2/s in a gas and 1e-9 in a liquid, and how it moves with temperature, pressure, viscosity and the size of the molecule; why pressure changes D and not the flux for the same mole fractions; the correlations of Fuller and of Wilke and Chang held to measured gas and liquid pairs, with the cases where they fail; a mixture with more than one D; the film thickness D/k on two packings and in a stirred cell, different for each solute in one flow; the film, penetration and boundary-layer pictures told apart by the exponent of D; and the wall of a membrane, with and without solute that passes.  Ten worked examples, five problems with solutions and a quiz of seven.",
    theory: "sec:diffusion-and-films",
    fedBy: "gui/src/ui/methods/diffusionFilmsTable.json (bin/curate/c1062_diffusion_rows.py: 20 runs of choupoProps on copies of shipped cases)",
  },
  //  C1062 (2026-12-24): the chapter of the node "Momentum".  One tube, four liquids, native runs of the pipe unit; the profile
  //  between wall and axis is the recorder's integral, closed on the engine's mean and plug velocities.
  {
    id: "velocity-profile", level: "core",
    blurb: "Shear stress and velocity across a tube, for three kinds of liquid.",
    label: "Velocity profiles",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How fast a liquid moves between the wall and the middle of a tube, and what that costs in pressure: the shear stress as a straight line across the tube for any fluid, the flow curve of a Newtonian, a shear-thinning and a yield-stress liquid, the velocity profile as the sum of the shear rates from the wall inward, first by three rings by hand and then as an integral; the parabola, the flattened profile and the plug; the pressure below which a clay slurry stands still; the effective viscosity of Metzner and Reed against the apparent one; and the thin viscous sublayer of a turbulent flow estimated from the wall stress.  Ten worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:velocity-profile-from-stress",
    fedBy: "gui/src/ui/methods/velocityProfileTable.json (bin/curate/c1062_profile_rows.py: runs of steady/hydraulics/pipe01, pipe04 to pipe08 and copies)",
  },
  //  C1062 (2026-12-24): the chapter of the node "Simultaneous transport".  Steam that condenses through air: the condensation
  //  curve by engine runs, the balance at the surface of the condensate by the page (no unit of the engine has it), its film
  //  held to a measurement, and the wet bulb as the same balance; rows by bin/curate/c1062_condensing_rows.py.
  {
    id: "condensing-through-air", level: "core",
    blurb: "Why a little air spoils a condenser, and when it hardly matters.",
    label: "Condensing through air",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Heat and mass through one gas film: pure steam on a tube, where nothing stands before the surface; the condensation curve of steam with air at 0.1 and 1 bar and the air that collects as the steam leaves; the richer layer of air at the surface and its logarithm; the balance of two fluxes that fixes the interface temperature, solved by the page; what 1 % of air costs behind four gas films, from 1.4 % of the flux to 78 % at 0.1 bar, with the uncertainty of the diffusivity; film thicknesses read from measured heat fluxes in a closed vessel and along a plate; the local flux down a bundle; the wet bulb as the same balance turned round, where the film cancels; and the vent, the cold corner and the ejector.  Nine worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:condensing-through-air",
    fedBy: "gui/src/ui/methods/condensingThroughAirTable.json (bin/curate/c1062_condensing_rows.py: 153 runs of choupoSolve and choupoProps on copies of shipped cases, and the page's balance)",
  },
  //  C1062 (2026-12-24): the chapter of the node "Heat transfer".  Two exchangers with the same tubes, one with a gas; a condenser and a
  //  boiler; and a pipe in a room, which is hand arithmetic of the recorder, for the engine has no free convection and no radiation.
  {
    id: "film-coefficient", level: "core",
    blurb: "What a film coefficient is, and the price of raising one.",
    label: "Film coefficients",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Where the heat gets stuck between two fluids and what it costs to free it: the shares of two films and a wall in two exchangers with the same tubes, one with water on both sides and one with nitrogen; the film coefficient as a conductivity over the thickness of an equivalent still layer, and the Nusselt number as the count of such layers across the tube; why a gas film is 66 times poorer than a water film; what a faster flow buys in film coefficient and costs in pressure drop and power; why only the film that controls is worth changing, and when the tube material is felt; films made by condensing and by boiling, whose coefficients move in opposite directions with the temperature difference; how the difference between two accepted correlations passes into the overall coefficient and the heat; and, by hand calculation, a steam pipe in a room with free convection, radiation, insulation and the critical radius of a coated wire.  Nine worked examples, five problems with solutions and a quiz of seven.",
    theory: "sec:film-coefficients-compared",
    fedBy: "gui/src/ui/methods/filmCoefficientTable.json (bin/curate/c1062_film_rows.py: 47 runs of copies of steady/heat and props cases)",
  },
  //  C747 P9 (2026-12-19): the entry chapter of branch 6 "Synthesis, design and economics of processes".
  //  The order in which the decisions of a process are taken and the one quantity each fixes: the product and
  //  its capacity, the economic potential, the hierarchy of decisions, read on one appraised plant
  //  (steady/economics/economics01_esterification_dcf); the capital, the operating cost and the cash flow are
  //  linked to the chapters that are their homes.
  {
    id: "product-to-investment", level: "core",
    blurb: "Capacity, economic potential and the order of design decisions.",
    label: "From product to investment",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The order in which the decisions of a process are taken and the quantity each fixes: the product, its capacity and the hours on stream, the economic potential of the input-output structure before any equipment, the hierarchy of the design decisions (route, recycle, separation, energy) with the annual money at each level, what is bought once against what is paid every year, and the investment decision in time, read on one appraised plant and sent to the chapter that treats each line.",
    theory: "sec:product-to-investment",
  },
  //  C747 P11 (2026-12-19): the entry chapter of the branch "Equations, measurements and numerical results": the
  //  residual, the iteration and its order, the tolerance and the initial estimate, and a result against a
  //  measurement, read on the engine's own tables (bubbleT01_ethanol_water; process03_recycle under three solvers).
  {
    id: "equations-to-result", level: "core",
    blurb: "Residual, iteration, order, tolerance and measurement uncertainty.",
    label: "From equations to a result",
    discipline: "Flowsheeting & numerics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "What a numerical answer is: a point where a residual is small, reached by iteration from an initial estimate; the scalar Newton table of a bubble point and the tear loop of a recycle under Newton, Wegstein and direct substitution, read as printed; the order of convergence from three successive values; the tolerance and what converged says, checked against the closure of the balance; a failed run; and a result judged against the uncertainty of a measurement; three open problems with worked solutions.",
    theory: "sec:equations-to-result",
  },
  //  C674 (2026-12-13): the DOOR of the Distillation family.  The chapter starts at the column as
  //  a system (feed, two products, reflux, two duties), writes the balances that hold for every
  //  variant of it, and says which chapter of the family treats which variant.  Its example is a
  //  live run of steady/distillation/column36_glass_pilot.  KIND "construction" like its
  //  neighbours; it is registered AFTER the flash, so the rule "the flash comes first among the
  //  constructions" (flashOperatingLineTool.test.ts) is read on registry order, while the family
  //  order of the chapters is the curriculum tree's.
  {
    id: "column-system", level: "core",
    blurb: "Balances of feed, products, reflux and duties that hold for every column.",
    label: "The column as a system",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A distillation column as a system with one boundary: the overall and component balances of feed, distillate and bottoms, the reflux and the condenser, the boil-up and the reboiler, the energy balance with the two duties and the state of the feed, the balance on a section as the operating line, the degrees of freedom and the independence of specifications; the variants of industry (packing, batch, reactive, azeotropic, vacuum, several feeds) and the chapter that treats each; the pilot column of the engine run live with every balance closing, and five open problems on new states with worked solutions.",
    theory: "sec:column-system",
  },
  {
    id: "glass-column", level: "core",
    blurb: "A distillation column in 3D: whole, plate by plate, and as numbers.",
    label: "The glass column: a distillation column seen from inside",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "A distillation column as a stack of plates, drawn in three dimensions from the engine's full MESH solution of a pilot glass column of benzene and toluene (or the industrial column of the same mixture): the temperature, liquid and vapor composition and the flows of every stage, the condenser, reflux, boil-up and reboiler; what the engine computed (profiles, flows, duties, tray rating), what the page derives from engine numbers (stage flows where unpublished) and what is drawn for the eye (froth, bubbles, motion, the timbre of the sound); the motion as the animation of a steady state; the same pilot at total reflux, where each setting of the heater adds a run to a table and the end compositions give the overall efficiency of the plates.",
    theory: "sec:column-as-a-system",
  },
  //  C705 A2 (2026-12-13): the glass adsorption column, real mode.  The page runs
  //  batch/adsorber/batch31_glass_bed_packings LIVE with one of seven packings
  //  written as dictionary overrides and draws the bed at true scale on the
  //  glass lab kit; the time cursor and the comparison are slice A3.
  {
    id: "glass-adsorber", level: "core",
    blurb: "A glass adsorption column with seven packings, drawn at true scale.",
    label: "The glass adsorption column",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A fixed bed of adsorbent in a 50 mm glass column at true scale, from the engine's run of the bed in time with one of seven packings (13X beads of 1, 2 and 4 mm, extrudates, powder, 5A beads, activated-carbon granules): the pressure drop of the Ergun equation read on a differential gauge, the breakthrough time and the stoichiometric time, the capacity used and the length of unused bed; a time cursor that replays the engine's instants, two beds on one clock with their comparison table and both curves on one chart, a prediction asked before the run, four open problems with the worked solution apart, and an optional synthesized sound; an augmented mode that colors each particle by its loading and marks the mass-transfer zone, a schematic mode with the gas and the solid against height, the values at one height picked by click, tap or slider, and the length and velocity of the zone against the stoichiometric front; what each packing changes (pressure drop, width of the front, capacity) and what it does not; what the engine computed, what the page divides, what is assumed sample data and what is drawn for the eye.",
    theory: "sec:packing-of-a-fixed-bed",
  },
  //  C551 (2026-11-30): the LIMITS of a fitted activity model, chapter Limits of
  //  the Mixtures family.  Since 2026-12-06 a handbook chapter:
  //  Examples 2 and 6 run shipped cases live; Examples 3 to 5 are recorded runs
  //  (bin/curate/c551_fitted_model_limits_table.py, engine commit in the record);
  //  Example 7 is the architect's note on the regression, marked as a reference.  gui/src/case/fittedModelLimits.ts holds the arithmetic.
  {
    id: "fitted-model-limits", level: "core", blurb: "Tests and limits for the use of a fitted activity-coefficient model.",
    label: "Validity of fitted activity-coefficient models",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    theory: "ch:fitted-model-limits",
    teaches: "The validity of an activity model with regressed parameters: NRTL as the engine evaluates it and the window a pair record declares; the Gibbs-Duhem test of measured vapor-liquid data as the vleConsistency operation applies it (area test over the measured span, modified Raoult's law, isothermal point form); the infinite-dilution limit and why bubble points determine it weakly; the Gibbs-Helmholtz relation and the temperature slope a pair carries; pair additivity and the ternary term of the extended NRTL; the liquid-liquid partition as a ratio of two infinite-dilution activity coefficients; and ethanol, water and benzene at 298.15 K on the catalogue pairs and on the shipped set with ternary terms, against a fitted and a held-out set of tie lines and the spread between the two laboratories.",
  },
  {
    //  THE OWNER ASKED FOR THIS ONE BY NAME, and for a reason that is the
    //  tool's whole subject: speciation against pH in a single-family
    //  electrolyte is the diagram he has always found magical.  What makes it
    //  worth a page rather than a picture is that Choupo DECLINES to draw it
    //  the way a book does.  A book puts pH on the axis and substitutes it
    //  into the mass-action expressions; the engine will accept a given pH
    //  too, but doing so DROPS the electroneutrality row and the points stop
    //  being solutions anybody could make.  The witness declares `pH solve;`,
    //  so every point had to be a beaker and the abscissa came back out of
    //  charge.  The diagram is the same; the lesson is not.
    id: "bjerrum", level: "core", blurb: "Carbonate speciation against pH from 44 engine equilibrium calculations.", label: "Carbonate speciation against pH (Bjerrum)",
    discipline: "Thermodynamics",
    kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Dissociation exponents, electroneutrality and the pH of a titration, and where the two crossings of a distribution diagram fall: below the exponents by the logarithm of the activity-coefficient ratio, with the exponents moved by temperature.",
    theory: "ch:electrolytes",
  },
  //  COMMISSIONED 2026-11-11 (DEV.md 4c C316, the architect's decision on
  //  Vitor's ask): a binary pair obtained INDIRECTLY, from the solubility of
  //  a solid.  Computed on the page (no engine operation fits or predicts
  //  the solubility of a molecular solid), from cited measurements.
  {
    id: "sle-pair", level: "advanced", blurb: "NRTL pair fitted to the solubility of a solid.",
    label: "Pair parameters from the solubility of a solid",
    discipline: "Property data & parameters", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "That a saturated solution measures an activity coefficient: the saturation condition of a solid, its Gibbs energy of fusion and ideal solubility, the heat-capacity term neglected, one gamma per measured solubility, two NRTL parameters fitted with points held out, and the composition range such a pair leaves open; the engine's own ice condition is run live beside the relation.",
    theory: "ch:activity",
  },
  {
    //  SALT MIXTURES (DEV.md 4c C316, the architect's decision at Vitor's
    //  request): the solubility of NaCl and KCl in each other's solutions,
    //  the binaries-only Pitzer prediction, and theta / psi fitted to Farelo
    //  et al. (1993) at one temperature and held out at the others.  The
    //  page's Pitzer arithmetic is its own (saltMixingMath.ts), held by a
    //  test to the engine's pitzerHMW and pitzerActivity.
    id: "salt-mixing", level: "advanced", blurb: "Pitzer mixing parameters θ and ψ from measured NaCl-KCl solubility.",
    label: "Salt mixtures: Pitzer mixing parameters from ternary solubility",
    discipline: "Property data & parameters",
    kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Why a second salt with a common ion changes a salt's solubility (common ion against ionic strength); what the single-salt Pitzer parameters predict for NaCl + KCl + water; how θ and ψ follow from a measured solubility curve by linear least squares, in-sample at the fitted temperature and held out at the others; the solubility product from a record or from the measured binary; the eutonic point; other second salts; a cooling crystallization.",
    theory: "ch:pitzer-hmw",
  },
  //  C1046 (2026-12-23, Vítor: should the isopiestic method appear?): where a measured activity coefficient
  //  of a salt comes from; rows recorded by bin/curate/c1046_isopiestic_rows.py, weighings of Stokes quoted.
  {
    id: "isopiestic-method", level: "advanced", blurb: "Weighed dishes that share one vapor give a salt's activity coefficient.",
    label: "The isopiestic method: where electrolyte data come from",
    discipline: "Property data & parameters", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How the activity coefficient of a salt is measured: the water activity as the quantity an experiment reaches; the isopiestic chamber, in which dishes of several salts exchange water through the vapor until their vapor pressures agree and are then weighed; the osmotic coefficient from the ratio of two molalities, on Stokes's weighings of CaCl2 against NaCl; the Gibbs-Duhem integral in the square root of the molality, and why its lower end needs the limiting law; the reference salts and the absolute measurements under them; freezing points, vapor pressures and cell voltages with the range of each; the fit of Pitzer parameters to the resulting table. Seven worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:isopiestic-method",
    fedBy: "gui/src/ui/methods/isopiesticTable.json (bin/curate/c1046_isopiestic_rows.py: ionActivity runs on the catalogue's pairs, fpd01_nacl_freezing and electrolyteFit01_nacl)",
  },
  //  CHOOSING AN ELECTROLYTE MODEL (scope approved by Vitor, relayed by the
  //  coordinator, 2026-11-12).  ENGINE: Pitzer and eNRTL through the package a
  //  unit declares (electrolyteActivity), Davies through the speciation solver
  //  on free ions and with the catalogue's ion pairs, one operation per
  //  molality, plus MgSO4 under both for the refusal.  PAGE: the limiting
  //  law, phi and Pi from a_w, deviations from the tree's measured tables
  //  (gui/src/case/electrolyteModels.ts).  25 C only, by the scope.
  {
    id: "electrolyte-models", level: "advanced", blurb: "Davies, Pitzer and eNRTL against measured activities; the model a solution needs.",
    label: "Activity models for aqueous electrolytes",
    discipline: "Property data & parameters", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The Debye-Hückel limiting law, derived, and what Davies (charge-only correction), Pitzer (fitted virial terms) and eNRTL (local composition) add to it; each equation as the engine evaluates it, with Davies and Pitzer also computed by hand beside the engine; NaCl, KCl, CaCl2 or Na2SO4 at 25 °C against evaluated activity and osmotic coefficients, with in-sample comparisons stated; the osmotic pressure a membrane must overcome, derived; the selection of a model by a few questions about the solution, with the threshold of Davies beside it; and the engine's refusal, by name, of a pair the catalogue lacks.",
    theory: "ch:electrolytes",
  },
  //  C704 chapter 4 (docs/design/c704-electrolyte-models-section.md): where the temperature
  //  dependence of an electrolyte model comes from.  ENGINE: three ionActivity runs of KCl scored
  //  against Snipes, Manly and Ensor (1975), a Pitzer grid over temperature per salt, one run for
  //  the validity sentence, nine speciate runs of gypsum and anhydrite.  PAGE: the counts of the
  //  catalogue's Pitzer records and three declared steps (a per-cent difference, a mean enthalpy
  //  between two temperatures, a total minus a precipitated amount).
  {
    id: "electrolyte-temperature", level: "advanced", blurb: "Where an electrolyte model's temperature dependence comes from.",
    label: "Temperature dependence of electrolyte models",
    discipline: "Property data & parameters", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The Gibbs-Helmholtz route from an excess enthalpy to an activity coefficient and from a heat of solution to a solubility constant; the counts of the catalogue's Pitzer pair records by what they declare about temperature; KCl at 40, 60 and 80 °C against measured activity coefficients on Pitzer, where the deviation of a record fitted at 25 °C grows with temperature; a pair used outside the span of its record, with the engine's own sentence, and the molality its slopes reach; gypsum and anhydrite from 10 to 150 °C, where the change of stable solid and of solubility comes from the constants of the solids while the Ca-SO4 coefficients stay at 25 °C.",
    theory: "sec:pitzer-temperature-forms",
  },
  //  C1049 (2026-12-24, asked by Vítor): which electrolyte model a task needs.  Rows, records and the lines of
  //  the runs recorded by bin/curate/c1049_ruler_rows.py; the decision path is src/case/electrolyteChoice.ts.
  {
    id: "two-electrolyte-rulers", level: "core", blurb: "Which electrolyte model a task needs, by fineness and by reach.",
    label: "Choosing an electrolyte model: the two rulers",
    discipline: "Property data & parameters", kind: "selection", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How to choose among the electrolyte models of the engine by two properties, the distance from a measured table and the reach over salts, mixtures, temperatures and concentrations: Pitzer and extended UNIQUAC on the same rows of NaCl at 25 °C; the closed set of extended UNIQUAC as a triangle of pairs, with what a mixture gets free and what a new ion needs; why published sets are never merged; NaCl from 0 to 100 °C and KCl from 25 to 80 °C, where the order of the two models depends on the record of the salt; the heat of dilution of NaOH beyond the limit of the set, beside the formulation of that one mixture; a second solvent on eNRTL and on Pitzer; the lines with which runs announce or stop; the heat of mixing in a brine heater; one map of tasks by models; and the choice as a path of questions, the same that the chapter on the equations asks. Eight worked examples, four problems, a quiz.",
    theory: "sec:two-electrolyte-rulers",
    fedBy: "gui/src/ui/methods/twoElectrolyteRulersTable.json (bin/curate/c1049_ruler_rows.py: ionActivity runs on NaCl, KCl, NaOH and LiCl, the records of the three sets, and six shipped cases)",
  },
  //  C1050 part 2: one brine on the extended UNIQUAC set of 1996, one row of a ledger per section; rows recorded by
  //  bin/curate/c1050_ledger_rows.py, measured values quoted.
  {
    id: "electrolyte-property-ledger", level: "advanced", blurb: "What one brine model gives a heater, evaporator, membrane and crystallizer.",
    label: "From one function to an equipment: the property ledger of a brine",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How the properties that an equipment needs come out of the one excess Gibbs function of the extended UNIQUAC model, on one brine of 1 mol/kg of NaCl at 25 °C: the three rulers of an electrolyte (infinite dilution, molality, the mean of the two ions) and the osmotic coefficient; the charges against size and neighbors, with the molality as a control; the relative enthalpy as the slope of GE/T against 1/T, beside measured heats of dilution, and a mixer that uses it; the excess heat capacity as the gap between two temperatures; the excess entropy as what is left; the volume, on which the model is silent; the second ledger, of water, ions and solid, that the model does not hold; the duty of a heater cut into its rows; the boiling point of an evaporator, an osmotic pressure and a saturation, each from one row of the model and one of the records; and the parameters behind it all, by ion and by pair. Eight worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:electrolyte-property-ledger",
    fedBy: "gui/src/ui/methods/electrolytePropertyLedgerTable.json (bin/curate/c1050_ledger_rows.py: ionActivity runs and small flowsheets on extendedUNIQUAC/Thomsen1996, and the golden rows of euniquac03_nacl_kcl_heater)",
  },
  //  C704 chapter 5, rewritten for C1047: Pitzer and eNRTL on one solution.
  //  ENGINE: one run per salt with both models on one grid and both fitted to the measured table.
  //  REFERENCE: the evaluated tables, the weighings of Stokes, the records' counts and ranges.
  //  PAGE: relative differences, their means and maxima.  ASSUMPTION: the salt.
  {
    id: "electrolyte-side-by-side", level: "advanced", blurb: "Pitzer and eNRTL on the same salt, beside measurement, at 25 °C.",
    label: "Pitzer and eNRTL side by side",
    discipline: "Property data & parameters", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Why Pitzer and eNRTL can be judged on one salt in water at 25 °C; NaCl, KCl, CaCl2 and Na2SO4 at 25 °C with Pitzer and eNRTL, run live beside evaluated activity and osmotic coefficients, with the mean deviation of each; the difference of the two up to 6 mol/kg and why it grows beyond the data; the isopiestic weighings of CaCl2 that decide between them; why agreement of two models is no proof of accuracy; both models fitted again to the same table with every fourth row kept aside; and the heat of dilution that the enthalpy of a speciated package still omits. Four problems with solutions.",
    theory: "sec:electrolyte-pitzer-enrtl",
  },
  //  C704 chapter 3 (docs/design/c704-electrolyte-models-section.md): parameter sets and the
  //  history of gypsum.  ENGINE: `speciate` with equilibrate, four runs (three Pitzer sets, Davies).
  //  PAGE: one subtraction (total less precipitated); the records are read as text.
  {
    id: "electrolyte-parameter-sets", level: "advanced", blurb: "Why ion pairs, coefficients and solubility constants are one parameter set.",
    label: "Parameter sets and solubility",
    discipline: "Property data & parameters", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "An attraction between two ions written as an ion pair or as a virial coefficient, and the parameter set that declares which; the solubility of gypsum at 25 °C on three states of the Pitzer records and on Davies, run by the engine from pure water to 6 mol/kg of NaCl; the lists a record declares (complexes, solid phases fitted with it) read from the catalogue; one solid with one saturation index.",
    theory: "sec:pitzer-set-complexes",
  },

  {
    id: "mccabe", level: "core", blurb: "Equilibrium stages of a binary column by the McCabe-Thiele construction.", label: "Distillation (McCabe-Thiele)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Equilibrium curve from the engine, operating lines under constant molar overflow, the q-line, stepping, the optimum feed stage, minimum stages and minimum reflux, and the engine's column beside them.",
    theory: "ch:distillation",
  },
  //  THE CAPABILITY WAS ALREADY IN THE SIMULATOR (2026-08-19).  `shortcutColumn`
  //  has computed Fenske, Underwood and the Molokanov form of Gilliland since
  //  long before this registry existed; what was missing was the LENS — the
  //  student who types 22 into a rigorous column's `nStages` had nowhere to see
  //  where that first number comes from.  So this entry adds no physics: both
  //  curves it draws are engine runs of bundled tutorials
  //  (shortcut01_benzene_toluene and column02_simultaneous), one solve per
  //  point, and the juxtaposition it exists for — the shortcut's stage count
  //  beside the rigorous column's — is two engine answers to one question, tied
  //  together by the protocol written out in case/fugShortcut.ts.
  //
  //  THE LABEL IS SHORT BECAUSE THE ROW HAS A WIDTH BUDGET, and this entry
  //  spent it.  A tool tab's menu row LEADS with `Tool: <label>` and the row is
  //  a wrapping Group; MenuBar.tsx measured that budget at 390 px and named the
  //  longest label it was sized for ("Ignition / extinction (Van Heerden)",
  //  242 px of text).  This entry first read "Distillation shortcut
  //  (Fenske-Underwood-Gilliland)" -- half as long again -- and checkGui found
  //  exactly the failure that comment predicts: the row wrapped, `Help` landed
  //  under the caption and came back COVERED at 390x844.  So the menu carries
  //  the engine's own alias (`shortcutColumn`, alias `FUG`) and the three names
  //  are spelled out one line below, in `teaches`, where there is room for
  //  them.  Do not lengthen it back without re-running bin/checkGui.
  {
    id: "fug", level: "core", blurb: "Fenske, Underwood, Gilliland and Kirkbride against the engine's shortcut column.", label: "Shortcut column design (FUG)",
    discipline: "Separations & phase equilibria",
    kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The shortcut design of a multicomponent column: light and heavy keys and their recoveries, the relative volatility, the Fenske minimum stages and the distribution of the non-key components, the Underwood root and minimum reflux ratio, the Gilliland correlation for the stages at an operating reflux ratio, the Kirkbride feed stage and the duties; each relation as the engine's shortcut column evaluates it (one relative volatility at the feed bubble point, one Underwood root between the keys, Molokanov's closed form), with worked examples from the live runs and the stage-by-stage column on the same separation.",
    theory: "ch:fug",
  },
  //  COMMISSIONED 2026-11-13 by Vitor ("Podes fazer um EduTool com estas
  //  recomendacoes e heuristicas? Isto e tremendamente importante!"), after a
  //  question on whether real columns need rate-based models.  Two engine
  //  demonstrations (column11_murphree at seven efficiencies on a bulk and a
  //  trace column; the three trayEfficiency witnesses at total reflux beside
  //  the tree's measured points), findings read in four published
  //  comparisons, and a decision table in which every row names its origin.
  //  Record: docs/design/equilibrium-or-rate-based.md.  C677 (2026-12-26): section 7, the column with a feed.
  {
    id: "equilibrium-or-rate-based", level: "advanced", blurb: "Tray efficiency, HETP and the rate-based model of a column.",
    label: "Equilibrium-stage and rate-based column models",
    discipline: "Separations & phase equilibria", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The Murphree and overall efficiencies of a tray column, the point efficiency from the two film resistances, the HETP of packing and its relation to H_OG through the stripping factor, and the rate-based model of a packed segment, each as the engine evaluates it; where one efficiency or one HETP fails (a trace specification, lambda crossing 1 along a bed, components that transfer at different rates); a packed column with a feed and two products, the same separation by stages and by transfer units, with the count of transfer units by hand and the HETP of each section over five reflux ratios; and which model to choose.",
    theory: "ch:ratebased",
    fedBy: "gui/src/ui/methods/feedColumnTable.json (bin/curate/c677_feed_column_rows.py: runs of ratebased07_feed_products_benzene_toluene and of the same feed on equilibrium stages), for section 7; the rest runs on the page",
  },
  //  C546 (2026-12-24): how the Newton of a rigorous column converges and why it stalls, on recorded
  //  iterates of shipped columns (column02, 22, 25, 29).  Record: docs/design/c546-column-convergence.md.
  {
    id: "column-convergence", level: "advanced", blurb: "Why a column solver stalls, and what to declare so it finishes.",
    label: "Column convergence: watching the solver work",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "The residuals of a stage model and their norm, sweeps against Newton, the jump when the energy balances join, the temperature front that carries the difficulty of a sharp split, the four starts the engine tries, what a declared start changes, how to read a flat or a falling norm, and why a converged column can still be rejected.",
    theory: "sec:column-convergence-read",
  },
  //  C535 DRYING PILOT, slice S5 (2026-12-05): the family's first chapter.  The
  //  student predicts which of two equally wet towels dries first, then the
  //  engine dries two trays of wet sugar in two air streams (the interim of
  //  the case dryer04_two_rooms, docs/design/c535-drying-pilot.md 2.2).  The
  //  humidity ratio Y is named for a purpose, and the floor (water activity)
  //  is taught here, first.  Discipline is psychro's, so the family card
  //  stays on the same shelf.
  //  C674 (2026-12-10, the owner's correction): the family's DOOR.  The chapter starts at the wet
  //  solid (water to remove, heat it takes), classifies a dryer by heat supply and vapour
  //  destination, and writes the balance of each destination; the convective route of its worked
  //  example is a live run of steady/drying/solidDryer01_sugar, the contact route under vacuum a
  //  balance of the page (the engine has neither unit; C664).  Discipline is psychro's, so the
  //  family card stays on the same shelf.
  {
    id: "drying-balance", level: "core",
    blurb: "Water to remove, heat required, heat supply and vapor destination of dryers.",
    label: "Moisture and heat balances of a dryer",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Moisture content on the dry and wet bases, the water to remove from a conserved flow of dry solid, and the least heat the evaporation takes; the classification of dryers by two independent choices, heat supply (hot gas, heated wall, radiation) and vapor destination (carrier gas, condenser under vacuum, superheated steam), with the water balance of each destination; one solid carried through a direct dryer on an engine run and through a contact dryer under vacuum on a balance of the page; four open problems with worked solutions.",
    theory: "sec:drying-balance",
  },
  {
    id: "equilibrium-moisture", level: "core",
    blurb: "The moisture a solid dries toward in a gas of given state.",
    label: "Equilibrium moisture content",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Equilibrium moisture content and the sorption isotherm as the engine evaluates it (GAB at the water activity of the gas), free moisture, and the constant drying rate from the humidity difference across the gas film: two trays of one wet solid dried in two gases that differ in humidity ratio show that the gas state sets both the rate and the moisture content no drying time passes.",
    theory: "sec:drying-two-rooms",
  },
  {
    id: "psychro", level: "core", blurb: "Humid-gas properties and the psychrometric chart, computed at the pressure set.", label: "Psychrometrics",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Humidity ratio, saturation and relative humidity, dew point, adiabatic-saturation and wet-bulb temperatures and the enthalpy of humid gas: each defined with its relation as the engine evaluates it and its validity, on the chart of any carrier gas and condensable at a set total pressure; heating, cooling below the dew point, adiabatic humidification and mixing as paths on the chart.",
    theory: "ch:drying",
  },
  //  C674 (2026-12-13): the Absorption and extraction family's DOOR.  The chapter starts at the
  //  system, two immiscible phases in counter-current contact and one solute passing between them,
  //  and writes the balances that hold for absorption, stripping and liquid-liquid extraction (the
  //  solute balance, the operating line, the equilibrium line, the minimum solvent, the driving
  //  force); its worked example is a live run of steady/absorption/absorber01_NH3_water.
  {
    id: "phase-contact", level: "core",
    blurb: "Absorption, stripping and extraction: one solute balance, two lines, least solvent.",
    label: "Two phases in counter-current contact",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The system common to absorption, stripping and liquid-liquid extraction: two immiscible phases in counter-current flow and a solute passing from the feed phase to the solvent phase; composition as a ratio to the solute-free phase, the solute balance of the whole equipment and of a section (the operating line), the equilibrium line and its dependence on temperature, the minimum solvent ratio, the driving force at the two ends, and the variants (physical and chemical absorption, stripping, dilute and ternary extraction, plates, packing and mixer-settlers) with the chapter of the family that treats each; one column carried through the engine's absorber on a live run, with the operating line checked stage by stage, and four problems on new states.",
    theory: "sec:phase-contact",
  },
  //  COMMISSIONED 2026-12-12 (C674, the review finding S2): the FIRST chapter of the Adsorption family, at
  //  the system (a fluid, a solid and a capacity) before the isotherm regression; two live runs of
  //  choupoBatch (the closed vessel batch11_adsorber_henry and the bed batch31_glass_bed_packings).
  {
    id: "adsorption-operation", level: "core",
    blurb: "Adsorption as a system: capacity, tank, bed and regeneration cycle.",
    label: "Adsorption as an operation: a fluid, a solid and a capacity",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The system common to every adsorption equipment: a fluid with a solute, a porous solid and the solute balance between them; capacity as the isotherm and the kinds of it (Henry, Langmuir, Freundlich, BET, Sips, Toth, Dubinin-Radushkevich and Astakhov) with when each is used; several solutes, the extended Langmuir form, selectivity and displacement; the stirred tank as an operating line that meets the isotherm; the fixed bed as a front with a stoichiometric time t_st = L (eps + rho_b q / c) / u, a breakthrough and a length of unused bed; the resistances in series that set the rate; gas and liquid as the fluid; regeneration and why a bed works in cycles (temperature swing, pressure swing, elution); the map of the family. Two live engine runs, a closed vessel and the glass bed, and four problems on new states.",
    theory: "sec:adsorption-operation",
  },
  {
    id: "kremser", level: "core", blurb: "Absorption factor and Kremser equation against the engine's stagewise absorber.", label: "Stagewise absorption and stripping",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The operating line and the equilibrium line (Henry's law), the minimum liquid-to-gas ratio, the absorption factor A = L/(KV) and the stripping factor S = KV/L, the Kremser equation for the fraction absorbed and for the number of ideal stages, and its validity; each relation as the engine's absorber evaluates it (total entering flows, K at the stage temperature, a lumped energy balance), with worked examples from the live stage-by-stage solution.",
    theory: "ch:absorber",
  },
  //  COMMISSIONED 2026-11-22 (DEV.md 4c C222): why Chilton and Colburn split a
  //  packed height into N_OG (the separation) and H_OG (the equipment).  TWO
  //  HALVES, said on the page: Colburn's closed form and the HETP relation
  //  are the page's arithmetic (held by a test to a numerical integral and
  //  to the engine's source line); the last step runs the shipped rate-based
  //  bed ratebased01 and reads its published H_OG, m, V, L and KPIs.
  {
    id: "transfer-unit", level: "core", blurb: "Packed height as transfer units: N_OG, H_OG, film heights and HETP.",
    label: "Height of a packed column: transfer units",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Z = H_OG N_OG from the differential balance on a slice of packing; the two film resistances added into H_OG = H_G + lambda H_L; N_OG for straight lines by the log-mean driving force and by Colburn's equation, with its divergence at A = R (the minimum liquid rate), not at A = 1; HETP = H_OG ln(lambda)/(lambda - 1) for straight lines, beside the engine's KPI, bed height over the Fenske stages. Each relation as the engine's packed column evaluates it; three examples read a live run of the rate-based bed.",
    theory: "sec:packed-bed",
  },
  //  COMMISSIONED 2026-11-14 by Vitor (DEV.md 4c C401: "eu tenho imensas
  //  dificuldades com lidar com a enormidade de formas de unidades com que os
  //  coeficientes de transferencia de massa e globais sao definidos").  A notes
  //  page: one interfacial flux, the forms of its film coefficients, Henry's
  //  constants and overall coefficients, the overall coefficient's failure on a
  //  curved line, a reaction in the liquid film, and six exercises.  ALL OF IT
  //  IS THE PAGE'S ARITHMETIC (gui/src/case/oneFluxManyUnits.ts), every formula
  //  read in a filed source at the equation it names; the engine is cited where
  //  its rate-based segment and Henry records use one of the forms.
  {
    id: "one-flux-many-units", level: "core", blurb: "Film coefficients, Henry constants, overall coefficients and reaction in the film.",
    label: "Mass-transfer coefficients",
    discipline: "Separations & phase equilibria", kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The interfacial flux as a coefficient times a driving force: the forms of the film coefficients and their conversion, Henry's-law constants, the overall coefficient from two films, the enhancement factor of a reaction in the film, the reacting film with a finite bulk concentration (its two fluxes, from a run of the engine's case, and why the flux at the bulk edge can reverse), and where the engine's unit operations form their own flux.",
    theory: "sec:rateBasedSegment",
  },
  {
    id: "utilities-heat-quality", level: "core", blurb: "Utility levels, the level each duty takes, and the work of cold.", label: "Heating and cooling utilities",
    discipline: "Heat transfer & energy", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The heating and cooling levels of the engine's utility catalogue (steam at three pressures, hot oil, molten salt, cooling water, chilled water, brine, evaporating ammonia) and the rule by which the engine assigns one to a duty: supply temperature at least dTmin from the duty, the closest level taken, no price compared.  The Carnot factor 1 - T0/T of heat; the saturation temperature of steam from the engine's water vapor-pressure equation; the work per unit of cold from the Carnot COP between evaporator and condenser and a fraction of it that is an input; the working range of seven refrigerants from their boiling point and critical temperature; the heat pump; the trade of exchanger area against utility as the minimum temperature difference falls; steam generation up to supercritical and its feedwater, as text.  Work per unit of heat, never money.",
    theory: "ch:pinch",
  },
  {
    id: "pinch-composite", level: "core", blurb: "Composite curves, the problem table and the minimum hot and cold utility.", label: "Pinch analysis",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Heat integration as a handbook chapter: stream data, hot and cold composite curves, the minimum approach, the problem table and heat cascade, the minimum utility targets, the pinch and its three rules, feasible matches, the grand composite curve; each relation as the engine's pinch pass evaluates it, with worked examples on the engine's run.",
    theory: "ch:pinch",
  },
  //  C674 (2026-12-12): the DOOR of the Heat family.  The chapter starts at the wall between two
  //  fluids (energy balance of each stream, local rate equation, U as film, fouling and wall
  //  resistances in series, temperature profiles), names the log-mean difference and the
  //  effectiveness as the two integrated forms `entu` teaches, and lists the industrial variants
  //  with the ones the engine and the family treat.  Its worked example is a live run of
  //  steady/heat/heatExchanger02_geometry_U (U from the films, both balances closed).
  {
    id: "heat-between-two-streams", level: "core",
    blurb: "Energy balance of each stream, local rate equation, U from series resistances.",
    label: "Heat transfer between two streams",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Heat transfer between two fluids separated by a wall: the energy balance of each stream on its enthalpy flow, with the sensible and the condensing or boiling forms; the local rate equation dQ = U (T_h - T_c) dA; the overall coefficient as film, fouling and wall resistances in series for a plane wall and for a tube wall referred to its outer surface, the controlling film and the wall temperature; the temperature profiles of co-current and counter-current flow and of a condensing stream; the log-mean difference with its correction factor and the effectiveness named as the two integrated forms; the industrial variants (sensible, condensing, boiling, plate, air-cooled, jacketed vessel, fired heater, direct contact) with the ones the engine and the family treat; a shell-and-tube exchanger on an engine run with both balances closed and U rebuilt from its resistances; four open problems with worked solutions.",
    theory: "sec:heat-between-two-streams",
  },
  {
    id: "entu", level: "core", blurb: "Rate a heat exchanger: effectiveness, NTU and the link to LMTD.", label: "Heat exchanger rating (ε-NTU)",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Heat capacity rates, effectiveness and NTU, the effectiveness relations of three flow arrangements, the outlet temperatures, the log-mean difference and its correction factor, each as the engine's exchanger evaluates it, with worked examples computed from the run on screen.",
    theory: "ch:hx-entu",
  },
  {
    id: "pump-system", level: "core", blurb: "System curve, pump curve, operating point, NPSH and flow control.", label: "Centrifugal pump in its system",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The system curve (static head, Darcy-Weisbach friction, fittings), the pump characteristic (head, efficiency, shaft power), the operating point at their intersection, the net positive suction head available against required, and flow control by throttling and by speed, each as the engine's pipe and pump units evaluate it, with worked examples computed from the runs on screen.",
    theory: "ch:rotating",
  },
  //  COMMISSIONED 2026-11-19 (DEV.md 4c C442), Vitor: "Parece que os EduTools
  //  precisam de um em compressores?" -- measured: no lesson was about
  //  compression.  Built AFTER the staged compressor design of C440 so it
  //  cites the sheet the engine prints (sections, discharge temperatures,
  //  intercooler duties) and not a single power number.  On the pump's shelf:
  //  rotating equipment moving a fluid against a pressure.  `theory` is the
  //  Theory Guide's compressor-design section.
  {
    id: "compression", level: "core", blurb: "Gas compression: head, efficiencies, discharge temperature, real gas, staging.",
    label: "Gas compression: work, head, efficiency and staging",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Isentropic work and head on the property package; isentropic and polytropic efficiency and the relation between them; the discharge temperature and the ratio limit it sets on one section; the mean compressibility and the exponent of a real gas; N sections with intercooling at equal pressure ratios (derived) and the power that saves; each relation as the engine's compressor unit and staged design evaluate it, on a live air compressor and on the make-up compressor of an ammonia plant.",
    theory: "sec:compressor-design",
  },
  //  COMMISSIONED 2026-11-19 (DEV.md 4c C460), Vitor: "E outra sobre heuristicas
  //  de seleccao de secadores? Tambem estilo Pareto e com os esquemas mais
  //  comuns pelos quais sao esquematicamente conhecidos".  A SELECTION aid in
  //  the registry's own sense: it constructs nothing and the engine computes
  //  nothing here; every rule and every table cell is read from Mujumdar,
  //  Perry or van 't Land at its page, a cell they do not give says "not
  //  cited", and the nine schematics were drawn for the page.  The types the
  //  engine models open their tutorial case.  `theory` is the Theory Guide's
  //  drying chapter.
  {
    id: "dryer-selection", level: "core", blurb: "Dryer types by feed form, heat sensitivity, scale, mode and heat supply.",
    label: "Selection of dryers",
    discipline: "Separations & phase equilibria", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The variables that select a dryer (form of the feed, heat sensitivity, scale, batch or continuous, direct or indirect heat) and a selection tree that applies the rules of Mujumdar, Perry, van 't Land and Towler to them, each rule with the page it was read at. The nine common types drawn and compared, \"not cited\" where the books are silent; co-current, counter-current and cross-flow contact from the engine's own runs, with the balances as the engine solves them; the handbooks' selection tables; the tests that precede a purchase.",
    theory: "ch:drying",
  },
  //  C1034 (2026-12-23, Vítor): the condenser takes the water, the pump the gas that stays a gas; the
  //  choked duct on lavalNozzle.ts, the vapour pressure of ice from phase01_water_full.
  {
    id: "freeze-drying", level: "core", blurb: "Condenser, vacuum pump, choked duct, air and valve of a freeze dryer.",
    label: "Freeze drying: where the vapor goes",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Why the condenser of a freeze dryer removes the water vapor and the vacuum pump only the gas that does not condense: the vapor pressures of ice at the temperatures of the product and of the coils; the volume of a kilogram of vapor at the chamber pressure against the volume at the pump; the choked flow of vapor through the duct and the largest drying area it serves, with the duct diameter as a control; the layer of air or nitrogen at the ice and its share of the flow in the duct; the isolation valve and the pressure rise test; the nitrogen bleed that sets the chamber pressure. Seven worked examples, three problems with solutions and a quiz of six.",
    theory: "sec:freeze-dryer-vapor",
    fedBy: "gui/src/ui/methods/freezeDryingTable.json (bin/curate/c1034_freeze_drying_rows.py: the sublimation line of phase01_water_full) and the gas records of lavalNozzle.ts",
  },
  //  COMMISSIONED 2026-11-21 (DEV.md 4c C464), Vitor's own story: a home
  //  dehumidifier whose temperature dips every ~4.5 h turned out to be a full
  //  tank stopping the unit, a narrow band on a sensor that watched the
  //  unit's own heating, and a sensor reading ~15 points high, found by
  //  comparing in ABSOLUTE humidity.  Fault detection and diagnosis in lay
  //  language, one original diagram per step and a live figure per method,
  //  every computation in TypeScript in the page (no engine run), and
  //  seeded CHALLENGES with a hidden fault at the end.  The sources are two
  //  textbooks read at the page; the diagnosis literature is named only.
  {
    id: "fault-diagnosis", level: "core", blurb: "Limits, residuals, redundancy, reconciliation and control charts for plant faults.",
    label: "Fault detection and diagnosis",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Fault detection and diagnosis as a handbook chapter: limits and alarms, balance residuals, absolute humidity as a conserved comparison, redundant sensors and voting, data reconciliation with the global chi-square and measurement tests, exchanger conductance (fouling against a shifted thermometer), a pump against its catalogue curve, time signatures, control charts and average run length, a dehumidifier case history, and seeded exercises with a hidden fault. Every plant is a toy computed in the chapter; no engine is run.",
    //  The Theory Guide has no fault-diagnosis or reconciliation chapter yet;
    //  the nearest real destination is the dynamic tank's mass balance, which
    //  the page's tank example is.
    theory: "ch:dyn-tank",
  },
  //  C132 (2026-12-25): fourteen days of a tank under two loops, asked about before they are explained; chained native runs recorded by
  //  bin/curate/c132_historian_rows.py.  The text of this entry names no event: it is read before the chapter is.
  {
    id: "plant-historian", level: "core",
    blurb: "Fourteen days of a plant record: when did trouble begin, and what?",
    label: "Plant historian",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The diagnosis of a plant from its long record, on fourteen simulated days of a steam-heated water tank under two controllers: what a process historian keeps and why normal is a band; why a working loop hides a disturbance in its own output; the energy balance, the mass balance and the conductance of the wall as three witnesses; why a balance needs a window of a day and a baseline; two slow and three fast events that the reader dates and explains before the solution opens; a rival explanation tested by a second run of the plant; how many days are left before a limit is reached; and what the alarm saw of all this.  Eight worked examples, one time cursor and five questions, four problems with solutions and a quiz of seven.",
    theory: "sec:historian-diagnosis",
    fedBy: "gui/src/ui/methods/plantHistorianTable.json (bin/curate/c132_historian_rows.py: some 210 runs of a tank written from ctrl/ctrl21_tank_level_control)",
  },
  //  C416 (2026-12-24): a running process judged lot by lot; four declared random inputs sent through pfr02_reversible_wgs, one
  //  native run per lot, recorded by bin/curate/c416_quality_rows.py.
  {
    id: "quality-control", level: "core",
    blurb: "Why lots differ, which input makes the bad ones, and what helps.",
    label: "Quality control",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Quality control of a running process on 4000 simulated lots of a shift reactor whose temperature, steam flow, pressure and catalyst scatter: mean and standard deviation and what five lots are worth; the customer's limit against the control limits; the capability indices and why an index does not give the share of bad lots when the tail is not Gaussian; the scatter of the inputs sent through a curved process by Monte Carlo sampling against slopes and squares; which input makes the variance and which makes the failures; four remedies compared by the lots they save; averages and ranges charts with their factors computed; average run length; a slow loss of catalyst seen on a chart; and why correcting after every lot doubles the variance.  Ten worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:quality-control-capability",
    fedBy: "gui/src/ui/methods/qualityControlTable.json (bin/curate/c416_quality_rows.py: some 22 000 runs of steady/reactors/pfr02_reversible_wgs)",
  },
  //  C1062 (2026-12-24): identification and tuning on the reactor of ctrl17; native runs recorded by bin/curate/c1062_identification_rows.py,
  //  whose helpers (bin/curate/c1062_loops.py) write, run and judge a closed loop.
  {
    id: "plant-test", level: "core",
    blurb: "One step on a plant, three numbers, and controller settings to judge.",
    label: "Test and tune",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Identification of a process for control on a jacketed stirred reactor: a step test with the loop open read with a ruler, by two crossings and by a fit; gain, time constant and apparent dead time, and the second lag that the dead time hides; the settings of Ziegler and Nichols, Cohen and Coon and internal model control, what each rule was made for, and the loop closed with each through a setpoint change and a colder feed; the same test and loops through a sample line of 60 s, where the old settings make a swing that grows; a test with 127 small pulses and the average that recovers the step response; 31 tests spoiled by a restless feed and the check for rest that stops them; and the gain at other steps and states.  Nine worked examples, five problems with solutions and a quiz of seven.",
    theory: "sec:plant-test-closed-loop",
    fedBy: "gui/src/ui/methods/plantTestTable.json (bin/curate/c1062_identification_rows.py: some 430 runs of copies of ctrl/ctrl17_step_reaction_curve)",
  },
  //  C1062 (2026-12-24): the instrument inside the loop, on the reactor of plant-test; native runs recorded by bin/curate/c1062_instrument_rows.py.
  {
    id: "loop-instruments", level: "core",
    blurb: "How a pocket, noise and a filter spoil a loop.",
    label: "Loop instruments",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "What stands between a process and its controller, on one temperature loop of a jacketed stirred reactor and one change at a time: a thermometer pocket as a first-order lag that makes the reactor swing and hides part of the swing; the same residence time as a tube, where the loop never settles; less gain, a phase margin by hand and derivative action as remedies; a pocket that loses heat, whose steady error the loop moves into the product; noise that the controller turns into movement of the jacket and of the reactor; a filter as one more lag, which calms the reading and not the plant; the sample time; and a jacket at its limit, with integral windup.  Nine worked examples, two controls, five problems with solutions and a quiz of seven.",
    theory: "sec:instrument-in-loop",
    fedBy: "gui/src/ui/methods/loopInstrumentsTable.json (bin/curate/c1062_instrument_rows.py: some 50 runs of copies of ctrl/ctrl17_step_reaction_curve)",
  },
  //  COMMISSIONED (DEV.md 4c C204; scope decided by the architect): where to
  //  put a control loop.  The ENGINE runs the shipped two-loop reactor
  //  (ctrl22) re-wired by the page: three gain runs, the wirings (natural,
  //  swapped, no level loop, feed fixed).  The page counts valves, writes the
  //  2x2 relative gain array from the measured gains, and says which move is
  //  cited (inventory first) and which is its own reading (then throughput).
  //  The Theory Guide has no section on pairing: the anchor is the dynamic
  //  reactor chapter whose controller contract the runs use, and a limit
  //  says so.
  {
    id: "loop-placement", level: "core", blurb: "Valve count, inventory first, loop pairing by relative gain.",
    label: "Where to put a control loop",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The number of variables a plant can hold (independent valves against variables), the level as an integrating variable and the engine stopping a run whose vessel lacks a level loop, the steady-state gain matrix measured from three engine runs of a jacketed reactor, the relative gain array computed from it, the recommended and the swapped pairing run on the engine, and the order of allocation: inventory, throughput, quality.",
    theory: "ch:dyn-cstr",
  },
  //  COMMISSIONED (C263, built C510): "which compressor, and how far can I turn
  //  it down?".  A CONSTRUCTION on two live engine runs (the air machine of
  //  compressor03 and the ammonia plant's make-up compressor, both sized) plus
  //  a RECORDED run of the reference plant's four compressors.  The engine
  //  publishes the machine chart it selects from (Brown 2005 Fig 1-2) in its
  //  design sheet and the page draws THAT; the seven practitioner questions
  //  are AUTHORED text; the surge flow and the shut-off head are the
  //  student's, because the engine has no characteristic map (so surge itself,
  //  speed control and suction throttling are not built, and the page says why).
  {
    id: "compressor-choice", level: "core", blurb: "Type from inlet volume flow and pressure ratio; sections, limits, datasheet.",
    label: "Compressor selection",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "A compressor type (reciprocating, screw, centrifugal, axial) is selected from the actual inlet volume flow and the pressure ratio, on the chart the engine selects from and publishes in its design sheet. The chapter gives the duty and the head as the engine evaluates them, what the engine takes for each type with its page in the source, the impellers per section and the specific speed, the number of sections set by the discharge temperature, the operating limits of each type (surge and stonewall, discharge temperature, rod load), the highest pressure against a closed outlet, the cost of the anti-surge recycle from two engine runs, and the datasheet the engine writes. The engine holds no characteristic map, no shaft speed and no cylinder size, and the chapter says what follows from each.",
    theory: "sec:compressor-choice",
  },
  //  COMMISSIONED 2026-11-25 (C509): "why does a correctly sized valve still
  //  control badly?".  A CONSTRUCTION with two engine runs in the browser
  //  (pumpSystem01 swept over the flow: the pump's rise and the line's drop
  //  fix the valve's authority; purelaws02: the water's vapour pressure) and
  //  the page's own model of a valve (three inherent characteristics by
  //  convention, the installed flow, the gain, the turndown).  Choking and
  //  cavitation are letdown.ts's.  The last card, the fail position, is
  //  authored text and says so.
  {
    id: "control-valve", level: "core", blurb: "Flow coefficient, authority, installed characteristic, gain and choking of a valve.",
    label: "Control valves: installed characteristic and gain",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The flow coefficient and the liquid sizing equation; the three inherent characteristics; the authority of a valve that shares a pump's pressure rise with its line, formed from the engine's pump-and-pipe sweep; the installed characteristic q = f/sqrt(a + (1-a) f^2) and its derivation; the installed valve gain, its largest-to-smallest ratio over the travel and the gain margin it leaves; rangeability against installed turndown; the choked pressure drop and cavitation at minimum flow; and, as authored text, the fail position.",
    theory: "sec:control-valve",
  },
  //  C721 (2026-12-15, slice G1a; docs/design/c721-dimensionless-groups.md): the home of the
  //  dimensionless groups of transport, text and formulas; the one engine result it draws is the
  //  friction factor of recorded pipe runs (C1030).  `theory` is the Theory Guide subsection of slice G1b.
  {
    id: "dimensionless-groups", level: "intro", blurb: "What Reynolds, Prandtl, Schmidt, Nusselt and the other groups compare.",
    label: "Dimensionless groups: ratios of mechanisms",
    discipline: "Modeling & scale-up", kind: "construction", status: "live",
    origins: ["engine"],
    teaches: "That a dimensionless group is the quotient of two terms of a balance, each term a mechanism: the three diffusivities of momentum, heat and mass; the Reynolds number as inertia against viscous diffusion; the Prandtl, Schmidt and Lewis numbers as ratios of properties; the Péclet number as convection against diffusion; the Nusselt, Sherwood and Stanton numbers as a film coefficient made dimensionless; the Chilton-Colburn analogy between heat and mass; the Biot number as the resistance inside a body against the one outside; the Damköhler number as reaction against transport; and which groups keep their home in the chapter of their equipment.",
    theory: "sec:dimensionless-groups",
  },
  //  COMMISSIONED 2026-10-20 (DEV.md 4c C119), Vitor: the Pi theorem only
  //  reduces the number of variables, and the real gain -- few groups AND a
  //  very simple equation that fits to a design tolerance -- seems to come
  //  from multi-scale phenomena in which low-frequency master effects
  //  dominate high-frequency slave ones.  Five pages on the scope he
  //  approved: dimensional analysis; what Pi gives and does not; asymptotic
  //  regimes and similarity; master and slave; correlations in practice.
  //  Friction and Nusselt only, SYNTHETIC data: the curves are the engine's
  //  own correlations, swept by the witness moody02_correlation_sweeps and
  //  run in the browser.  ON THE "Modeling & scale-up" SHELF, which opened
  //  for it (Vitor, 2026-10-20): the page is about method, and friction and
  //  Nusselt are only its two examples.  `theory` is the Theory Guide's
  //  transport chapter.
  {
    id: "correlation-simplicity", level: "intro", blurb: "Why dimensional analysis leaves correlations arbitrary, and what makes them simple.",
    label: "Dimensional analysis and the form of correlations",
    discipline: "Modeling & scale-up", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "That the Buckingham Pi theorem fixes the arguments of a correlation and not its form, and that the simplicity of engineering correlations comes from asymptotic regimes (laminar 64/Re, fully rough flow), from the slaving of fast variables to slow ones, and from the narrow range and generous tolerance of a fit; the engine's friction and Nusselt sweeps are read beside the arithmetic.",
    theory: "ch:why-transport",
  },
  //  COMMISSIONED 2026-11-13 by Vitor ("isto e tremendamente importante e
  //  devia de ser dado de uma forma tao compelling com case studies que os
  //  alunos deviam de querer ler mais aquilo que um livro de aventura!"),
  //  then sharpened the same day: the page must come back to the charge on
  //  WHY correlations are simple.  Three case studies, each a FULL and a
  //  REDUCED tutorial case run by the engine in the browser (two tanks under
  //  choupoSemiContinuous, two batch reactors under choupoBatch); the page
  //  subtracts the two curves.  It continues `correlation-simplicity`'s page
  //  4 and leads to `thiele`.  Record: docs/design/fast-and-slow.md.
  {
    id: "fast-and-slow", level: "advanced", blurb: "Reduced models from fast and slow variables, with error and window.",
    label: "Separation of time scales",
    discipline: "Modeling & scale-up", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A fast variable that has settled is replaced by an algebraic relation; the error of the reduction is ε^(1/(1−ε)) for first-order parts, read from engine runs of the full and the reduced model, inverted into a validity window at a stated tolerance, and set against the explicit step bound of the full model.",
    theory: "ch:stiff-ode",
  },
  //  COMMISSIONED 2026-11-21 (DEV.md 4c C462), the owner's question: "como e que os
  //  engenheiros quimicos conseguiram isolar cada reacao individual e calibrar as
  //  constantes cineticas?", scope approved 2026-11-22.  A CONSTRUCTION with one
  //  witness run in the browser (tutorials/batch/combustion/kinetics01_oh_decay:
  //  the cell of a flash-photolysis experiment, the O Conaire 2004 mechanism, a
  //  trace of OH or of H2O2) and the fits of case/knowK.ts on its signals.
  {
    id: "how-do-we-know-k", level: "core", blurb: "Rate constants from decays: pseudo-first order, Arrhenius, fall-off.",
    label: "Measurement of rate constants",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Determination of a rate constant from a transient experiment: a radical produced at t = 0 in a closed isothermal cell and followed by a signal proportional to its concentration; pseudo-first-order decay under an excess of the partner; the slope of k' against the partner's concentration as the bimolecular constant; the Arrhenius plot of the modified law with its apparent activation energy Ea + bRT; and pressure fall-off between the Lindemann limits with Troe's broadening factor. The engine's batch reactor is the cell (hydrogen mechanism of O Conaire et al. 2004, OH + H2 and the decomposition of H2O2), the recovered constants are compared with the law the engine announced, and the validity of the method is examined against a small excess and the secondary reactions listed by the engine's rates of production.",
    theory: "ch:gas-kinetics",
  },
  //  COMMISSIONED 2026-11-22 (DEV.md 4c C458, remainder; scope approved 2026-11-22): the
  //  student ASSEMBLES methane combustion from the reaction library and watches the
  //  mechanism grow.  A CONSTRUCTION with seven shipped cases run in the browser
  //  (tutorials/batch/combustion/methane01..07: one Petersen, Davidson and Hanson 1999
  //  point, the same vessel, only the reaction sets differ) and a recorded table of 31
  //  points (docs/reviews/2026-11-22-methane-lesson/).
  {
    id: "methane-assembly", level: "advanced", blurb: "Methane mechanism assembled from library reactions, checked against a shock tube.",
    label: "Assembly of a methane combustion mechanism",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The definition of the ignition delay and what the engine reports; the rate constant of an elementary reaction as the engine evaluates it; and a methane mechanism assembled stage by stage from the reaction library (hydrogen abstraction, chain branching of the methyl radical, oxidation of CH2O to CO and CO2, the fall-off recombination into ethane), each stage a shipped case whose delay is read against one shock-tube measurement. The sensitivity of the delay to every rate constant shows that two methyl reactions decide it, and the recorded comparison at 31 points shows where the assembled set, like the mechanism it was taken from, is too slow. The constants are one published mechanism's, not evaluated data.",
    theory: "ch:gas-kinetics",
  },
  //  COMMISSIONED 2026-10-11 (DEV.md 4c C64): "sabes como habitualmente se
  //  da a reducao de pressao de mais de 10x de uma corrente num processo
  //  quimico? ... pode ser um problema de desgaste e de ruido", then "Faz e
  //  se puder coloca muitas imagens e esquemas!".  A CONSTRUCTION with two
  //  witnesses run in the browser (letdown01: the ammonia separator
  //  liquid and purge through the engine's `valve`; letdown02: the purge's
  //  k and ammonia's vapour pressure) and the valve arithmetic of
  //  letdown.ts on their numbers.
  //  ON THIS SHELF, NOT ON "Process safety", where the brief offered to put
  //  it: the question the page answers is how a restriction takes a pressure
  //  drop and what the fluid does in it -- choked flow, the vena contracta,
  //  the control-valve sizing standard -- which is the hydraulics of the
  //  pump-and-system page beside it.  Erosion, noise and a valve passing gas
  //  it was not sized for are CONSEQUENCES, and the page links both ways
  //  with the overpressure page for them rather than bending the safety
  //  shelf's name around a valve.
  //  `theory` is the Theory Guide's valve item (an isenthalpic let-down as
  //  an adiabatic flash), the closest chapter it has.  First version, for
  //  Vitor's review.
  {
    id: "letdown", level: "advanced", blurb: "Pressure letdown across a valve: flashing, choked flow, cavitation, energy recovery.",
    label: "Large pressure letdown: throttling, flashing, choked flow and cavitation",
    discipline: "Hydraulics & control", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The letdown of a liquid or a gas across a valve as an isenthalpic expansion: the outlet temperature and vapor fraction from the enthalpy balance as the engine's valve solves it, the ammonia separator liquid let down 140 -> 20 -> 1 bar (dissolved gas first, then the ammonia flashing, the volume growing about forty times); the Joule-Thomson temperature change and the choked mass flow of the purge gas at a pressure ratio of 70; the vena contracta against the vapor pressure (cavitation, flashing, the liquid choke, F_L a control); staged trims, installation, power-recovery turbines and expanders; and noise as a fraction of the dissipated power.",
    theory: "ch:bubble-dew-ref",
  },
  {
    id: "merkel", level: "core", blurb: "Range, approach, wet bulb and the Merkel number of a cooling tower.", label: "Cooling towers (Merkel)",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Range and approach, the wet-bulb temperature of the inlet air, the enthalpy driving force, the operating line and L/G, Merkel's integral KaV/L, the evaporation and the design wet bulb, each relation as the engine's coolingTower unit evaluates it.",
    theory: "ch:coolingTower",
  },
  {
    id: "rayleigh", level: "core", blurb: "Rayleigh equation for a batch still, graphical and rectified.", label: "Batch distillation (Rayleigh)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The Rayleigh equation for a binary batch still as the engine evaluates it: the area under 1/(y*-x) against the engine's holdup ratio, the closed form for a constant relative volatility, batch rectification with a moving staircase, and the two reflux policies.",
    theory: "ch:rayleigh",
  },
  //  C674 (2026-12-20): the Distillation family's gap "steam distillation".  Golden rows of
  //  props/thermo/steamDistillation01_benzene_water (three-phase flash scans of water + benzene, the two
  //  vapour-pressure laws) through a generated table; the hand rule, the steam ratio and the lever rule are the page's.
  {
    id: "steam-distillation", level: "core", blurb: "Two immiscible liquids boil where their vapor pressures add up.",
    label: "Steam distillation",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Why water and an organic liquid that stay apart boil together below the boiling point of either: the sum of the two vapor pressures against the pressure of the still, the three-phase boiling temperature read from the engine's flash of water and benzene beside the hand rule and one measured boiling point, the vapor and the mass of steam per kilogram of organic from the molar masses, the plateau and the lever rule that says which liquid goes first, the same still at a lower pressure, and when the method is the choice; a quiz of five and two problems with worked solutions.",
    theory: "sec:steam-distillation",
  },
  //  The ternary sequel of the batch still (residue curve maps): the
  //  ENGINE supplies T_bubble and y* at every composition of a triangular
  //  grid (choupoProps, one propertyPoint per node, run in the browser on a
  //  case the page writes); the PAGE integrates dx/dxi = x - y*, finds and
  //  classifies the singular points, draws the boundaries and the lever
  //  rule (gui/src/case/residueCurves.ts).  The proposal for a durable
  //  engine home is in docs/design/residue-curve-maps.md.
  {
    id: "residue-curves", level: "advanced", blurb: "Map where a boiling ternary goes and which products a column reaches.",
    label: "Residue curve maps (azeotropic and extractive distillation)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    theory: "ch:residue-curves",
    teaches: "The residue curve as the path of a simple still's pot, dx/dxi = x - y*, with y* from the engine's bubble point (NRTL, ideal-gas vapor) and the boiling temperature rising along it; the singular points (pure components and azeotropes) as unstable nodes, stable nodes and saddles, read from the temperatures around them and from the eigenvalues of the Jacobian; the distillation boundaries out of the saddles and the regions they separate; the lever rule and the direct and indirect limiting splits of a feed, with the component balance checked; the two-liquid check of the single-liquid map; and the ways round a boundary (entrainer, decanter, pressure, recycle), on maps the engine computes for five ternaries, with each pair's fit grade shown and published azeotropes beside the engine's.",
  },
  //  C501 (2026-11-25): column design for a REAL mixture, the ideal one as its
  //  control.  Four cards: feasibility (the lever rule and the azeotrope), the
  //  rigorous R against N curve at a fixed specification (a RECORDED engine
  //  run of a designSpec per stage count), the cost optimum, and the shortcut
  //  beside the rigorous result.  gui/src/case/columnDesign.ts holds the
  //  arithmetic, the recording is bin/curate/c501_column_design_table.py.
  {
    id: "column-design", level: "core", blurb: "Reflux against stages, diameter, height, installed cost and the optimum reflux.",
    label: "Column design",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    theory: "ch:column-design",
    teaches: "The design of a distillation column in the order it is fixed: the products a feed can give (lever rule, azeotrope); the rigorous curve of reflux against stages at fixed purities and its two limits; the shortcut limits beside it, with an ideal pair as control; column pressure from the coolant; trays or packing; diameter from flooding; tray efficiency and tray count; height; the Turton cost of the five items; and the annual cost whose minimum gives the optimum reflux, with the arithmetic that sets it.",
  },
  //  "Feed-stage location" (C560, slice A; a handbook chapter since 2026-12-06): the feed stage of a column with N stages
  //  and a fixed specification.  Four cards: the U of reboiler duty against
  //  feed stage (a RECORDED engine sweep, a designSpec per stage), why a
  //  misplaced feed costs steam (the engine's stage profile), Kirkbride's
  //  estimate against the rigorous optimum, and how the optimum moves.
  //  gui/src/case/feedStage.ts holds the arithmetic, the recording is
  //  bin/curate/c560_feed_stage_table.py.
  {
    id: "feed-stage", level: "core", blurb: "Optimum feed stage, and the penalty of a misplaced feed.",
    label: "Feed-stage location",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    theory: "ch:feed-stage",
    teaches: "The location of the feed stage of a distillation column: the optimum on the McCabe-Thiele diagram, where the staircase changes operating line at the intersection; the feed quality q and the q-line as the engine derives them from the feed stream; the penalty of a misplaced feed, as separation lost at fixed reflux (a live rigorous column, one run per feed stage) and as reflux and reboiler duty at fixed purities (recorded designSpec sweeps); composition matching on the stage profile; Kirkbride's estimate against the rigorous optimum; and how the optimum moves with the specification, the mixture and the stage count.",
  },
  //  C560 (2026-11-30): a PLANT of columns with a recycle, from the products
  //  inwards.  Two shipped cases (the extractive plant and the pressure-swing
  //  pair) as RECORDED engine runs; the solvent rate of the extractive plant is
  //  the tear seed and the page says so.  gui/src/case/columnNetwork.ts holds
  //  the arithmetic, the recording is bin/curate/c560_column_network_table.py.
  {
    id: "column-network", level: "advanced", blurb: "Column sequences and plants with a recycle, on two recorded plants.",
    label: "A network of columns",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    theory: "ch:column-network",
    teaches: "The number of sequences of simple columns for N products, direct and indirect; the sequencing heuristics; the vapor load of a sequence against the reboiler duty the engine publishes; the network balance that fixes every column's job and every recycle; azeotropes and boundaries; the shortcut as the engine evaluates it and where it holds; feed stages by sweep; the solvent circulation and the pressure as network variables; closing the recycle; two shipped plants against the procedure.",
  },
  //  C674 (2026-12-12): the DOOR of the Reactors family.  The chapter starts at the reacting
  //  volume (in - out + generation = accumulation, the rate as generation), specialises the
  //  balance to the batch reactor, the stirred tank and the tube, writes the energy balance
  //  beside it, and names the industrial variants with the chapter that treats each.  Its worked
  //  example is three live runs on one reaction: steady/reactors/cstr01_first_order,
  //  pfr01_first_order and pfr04_adiabatic, with the species balance closed on screen.
  {
    id: "reactor-balances", level: "core",
    blurb: "Mole balance of a reacting volume; batch, tank and tube design equations.",
    label: "Mole and energy balances of a chemical reactor",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The mole balance of a species on a reacting volume, in less out plus generation equal to accumulation, with the rate of reaction as the generation term; stoichiometry, extent and conversion; the design equations of the batch reactor, the continuous stirred tank and the plug-flow reactor and their closed forms for one first-order reaction; the energy balance, the duty of an isothermal reactor and the adiabatic temperature rise; the industrial reactors by phases, flow pattern and thermal mode with the chapter that treats each; one reaction through a stirred tank, a tube and an adiabatic tube on three engine runs with the species balance closed; four open problems with worked solutions.",
    theory: "sec:reactor-balances",
  },
  {
    id: "levenspiel", level: "core", blurb: "Reactor volume as an area: plug-flow integral against CSTR rectangle.", label: "Reactor sizing: the Levenspiel plot",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The design equations of the plug-flow reactor and the perfectly mixed tank as the area under and the rectangle on one plot of 1/(−r_A) against conversion; the rate law and concentration basis as the engine evaluates them, with the plug-flow march and the tank's extent equation; the two reactors compared at equal conversion and tanks in series; the reversal of the order for a rate that rises with conversion (autocatalysis); the tank followed by a tube.",
    theory: "ch:pfr",
  },
  //  The reactor ladder (C23, 2026-09-28): one feed through the three rungs
  //  a design climbs -- a declared conversion, the equilibrium limit (with
  //  its approach temperature), the rate law -- in the order industry climbs
  //  them rather than the order a rate-first course teaches them.
  {
    id: "reactor-ladder", level: "intro", blurb: "Conversion, equilibrium and kinetic reactor models, chosen by the data at hand.",
    label: "Reactor models by the data available",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The five reactor models of one reaction, ordered by the data each requires: the conversion reactor (a declared conversion, accepted even where equilibrium forbids it), the equilibrium reactor (K(T) from formation data, the conversion no reactor exceeds), the Gibbs reactor (same limit from elements and species, one independent reaction here), the temperature approach (K taken at T plus or minus a magnitude, the outlet kept at T) and the plug-flow reactor (a measured rate law, a profile that rises toward the equilibrium conversion and cannot cross it); each relation as the engine evaluates it, with five worked examples on one live run of the water-gas shift at 10 bar.",
    theory: "ch:conversion-reactor",
  },
  //  COMMISSIONED 2026-09-25, and the origin is worth keeping beside the
  //  entry: the architect of this project met the temperature approach to
  //  equilibrium for the first time that day and asked for a page about it.
  //  The engine has read the key since 2026-07-02 and announces it in three
  //  sentences; nothing anywhere carried the teaching, and on that day no
  //  flowsheet case in the corpus declared an approach of any kind
  //  (`ammoniaReactor03_equilibriumApproach` declares one since; it runs at 200 bar
  //  under SRK, where the page's two-run equivalence does not hold, so it is
  //  named in the prose and is not a witness).  Since 2026-09-26 the author
  //  declares a MAGNITUDE and the ENGINE assigns the sign; the page teaches
  //  that.
  //
  //  `notes` rather than `construction`: there is no classical graphical
  //  construction here.  It is a chapter you scroll with the engine running
  //  inside it, which is the shape `what-is-temperature` established.
  {
    id: "approach-to-equilibrium", level: "core", blurb: "The Gibbs reactor, the temperature approach and its sign.",
    label: "Gibbs reactor and approach to equilibrium",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Gibbs-energy minimization with element balances and element potentials; the reactor models by the data available; the temperature approach, with chemistry evaluated at T plus or minus ΔT while enthalpy, saturation pressure and the energy balance stay at T; the sign assigned by the engine from the thermicity, plus for exothermic and minus for endothermic; the restrictions of one empirical, global parameter; the fractional approach and the effectiveness factor; Gibbs beds in series; published approach values; each relation as the engine's gibbsReactor evaluates it, with worked examples on two engine runs.",
    theory: "sec:gibbs-maps",
  },
  //  C523 (2026-12-24): the temperature program of consecutive reactions, and how an optimizer's answer is tested; rows
  //  recorded by bin/curate/c523_temperature_rows.py.
  {
    id: "optimal-temperature", level: "core",
    blurb: "Hot first, then cool: why, and how to test an optimizer's answer.",
    label: "Temperature program",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Which temperatures along a tube give the most B when A turns into B and B into C: the best single temperature; the part of the reacting A that is kept as B, and why the entrance should be hot and the exit cool; the tube cut into pieces, one temperature each, optimized by the engine; the nesting rule and the yield of very many pieces; the runs that three optimizers need; how an answer that ends with the word converged is shown to be wrong without knowing the right one, and how it is repaired; equal and reversed activation energies; the falling program of a reversible exothermic reaction; the same program as a batch recipe.",
    theory: "sec:optimal-temperature-program",
    fedBy: "gui/src/ui/methods/optimalTemperatureTable.json (bin/curate/c523_temperature_rows.py: runs of steady/reactors/pfr03_series_selectivity cut into pieces, of pfr02_reversible_wgs, of a batch recipe and of ctrl/ctrl16_williams_otto_optimal)",
  },
  //  COMMISSIONED 2026-10-02 (DEV.md 4c, C31): the tabulated reaction
  //  enthalpy is a 25 C number and no reactor runs there -- "isso é
  //  realmente importante".
  {
    id: "reaction-enthalpy", level: "core", blurb: "Standard reaction enthalpy at any temperature: Kirchhoff and the engine.",
    label: "Reaction enthalpy and temperature",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "That the standard reaction enthalpy is a function of temperature, the degree sign fixing the state and not the temperature; Kirchhoff's relation, and how the engine evaluates it by integrating each species' heat-capacity polynomial from its formation enthalpy at 298.15 K; the engine's values for ammonia synthesis from 298.15 K to 800 K; the isothermal balance by two paths, the inlet temperature of an adiabatic bed, and the energy balance on the elements datum that needs no reaction enthalpy.",
    theory: "sec:elements-reference",
  },
  {
    //  C288 (2026-12-27): how well the heat of a reaction is known and what that does to the cooling;
    //  rows recorded by bin/curate/c288_reaction_heat_rows.py.  Kirchhoff and the elements datum stay above.
    id: "heat-of-reaction", level: "core",
    blurb: "How well a reaction's heat is known, and what its error costs.",
    label: "Heat of reaction: computed, measured, and the cooling it sets",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Where the heat of a reaction in the liquid comes from and how far it can be trusted: four values for one esterification; the sum of enthalpies of formation on a level diagram; the step from gases to liquids and the pairs of acetic acid vapor; the small effect of temperature; the heat as a small difference of large numbers, with an error placed on one record as a control over eleven recorded runs; the reaction calorimeter, the slope of the equilibrium constant and the heat of neutralization beside its measured value; the duty of a tank at one temperature and the rise of an insulated batch, by hand beside the runs; a measured heat declared in a case, compared by the engine and not applied, with the corrected duty worked out on the page over five recorded runs; the final temperature of a batch that loses its cooling against its boiling point. Nine worked examples, four problems with solutions and a quiz of seven.",
    theory: "sec:heat-of-reaction-measured",
    fedBy: "gui/src/ui/methods/heatOfReactionTable.json (bin/curate/c288_reaction_heat_rows.py: props runs on the catalogue, copies of cstr07_lhhw_methylAcetate, batch07_lhhw_methylAcetate, batch02_adiabatic and batch26_cooling_failure) and two rows of calorimetryTable.json",
  },
  //  COMMISSIONED 2026-10-03 (DEV.md 4c, C32), out of a long conversation
  //  that began on the page above and kept introducing symbols before the
  //  physical need for them.  Behaviour first (how much h of real hydrogen
  //  moves with T against P, priced by the engine), then the reference and
  //  its correction, only then the degree sign.
  {
    id: "standard-state", level: "core", blurb: "Enthalpy, standard state, zero of enthalpy and equilibrium constant.",
    label: "Enthalpy, standard state and equilibrium",
    discipline: "Thermodynamics", kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The enthalpy of real hydrogen against temperature and pressure, engine against a reference equation of state; the standard state as a rule of reference that leaves temperature free; the real enthalpy as the ideal-gas part plus the equation of state's residual; the zero of enthalpy as a separate convention, and the elements datum that makes reaction enthalpies consistent; the engine's three-term enthalpy; equilibrium as a minimum of G; and Kirchhoff, Gibbs-Helmholtz and van 't Hoff kept apart.",
    theory: "sec:elements-reference",
  },
  //  COMMISSIONED 2026-10-02 (DEV.md 4c, C30): which heuristics fix the
  //  limiting reactant and the molar ratio of a gas-phase reactor, asked by
  //  the architect "because it introduces many variables".  The page shows
  //  it introduces fewer than it seems.
  {
    id: "limiting-reactant", level: "intro", blurb: "Fresh-feed and reactor-inlet ratios of a recycle loop; the limiting reactant.",
    label: "Limiting reactant and feed ratio in a recycle loop",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The fresh-feed ratio fixed by the plant balance, the reactor-inlet ratio set by the loop (a fresh-feed error divided by the purge fraction), the shift of a selective loss measured on the ammonia converter, and the four reasons that decide the limiting reactant.",
    theory: "sec:conv-recycle",
  },
  //  COMMISSIONED 2026-09-27, the day after the page above shipped: the
  //  architect saw the Gibbs reactor under an approach for the first time
  //  and asked what else the same model can reach -- and that biological
  //  ammonia production can be read off the same equilibrium.  Not a
  //  second page on the reactor: a SURVEY over five reaction systems the
  //  corpus already solves (five `gibbsMap` witnesses under
  //  tutorials/props/gibbs/, each carrying a steady case's own species list
  //  and feed), the whole curve at three pressures, the per-cell sign the
  //  engine assigns, where the approach matters and where it cannot, the
  //  GLOBAL caveat drawn on thermal NO, and the enzyme-versus-converter
  //  contrast read off the ammonia witness's own anchor cells.
  {
    id: "equilibrium-landscapes", level: "core", blurb: "Equilibrium composition against T and P, and the approach temperature.",
    label: "Equilibrium composition maps and the temperature approach",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The equilibrium composition of a reacting mixture as a Gibbs minimization under the element balances, mapped over temperature and pressure: its shape follows from the sign of the reaction enthalpy and of the mole change. A temperature approach displaces the chemistry along the curve, its effect is the local slope times the magnitude, the engine assigns its sign at every cell from the overall thermicity, and a minor product of opposite thermicity is moved beyond equilibrium. The standard Gibbs energy of three overall routes to ammonia, the biological routes carrying no H₂ feed, closes the chapter; the temperature approach does not transfer to an enzyme.",
    theory: "sec:gibbs-maps",
  },
  //  COMMISSIONED 2026-09-27 (C11), in the architect's words: "assume
  //  equilibrium, but now declare which reaction pathways are the ONLY ones
  //  possible".  The level above the species list: `equilibriumReactor`
  //  takes a DECLARED reaction list, and since the same day reads the
  //  temperature approach PER REACTION.  One witness, one syngas, three
  //  reactors side by side -- Gibbs over every species makes methane, the
  //  complete reaction set reproduces it, the list without methanation
  //  makes methanol.  The exclusion is the student's premise, cited to
  //  nothing, because nothing in the tree documents a catalyst's
  //  selectivity.
  {
    id: "declared-pathways", level: "advanced", blurb: "Equilibrium along the declared reactions against every pathway the species permit.",
    label: "Equilibrium over declared reactions",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Equilibrium specified by species (the Gibbs reactor, every pathway the species permit open) against equilibrium specified by reactions (the equilibrium reactor, moving along the declared reactions only); that declaring every independent reaction (R = N − rank A) reproduces the Gibbs reactor, while omitting one is a statement about the catalyst and gives a constrained minimum of the same Gibbs energy, bounded below by the Gibbs result; and an approach temperature whose sign is assigned per reaction from the way each reaction runs: on one syngas at 525 K and 50 bar, a shift running backward takes its K below T while the synthesis beside it takes its K above.",
    theory: "sec:gibbs-maps",
  },
  //  COMMISSIONED 2026-10-19 (DEV.md 4c C109), after Vitor asked why syngas
  //  is so widely used: "Eu sempre senti que nunca ninguem me explicou isso
  //  bem!".  Syngas AS A PLATFORM, not as the vehicle for an equilibrium
  //  method -- five pages above already use reforming that way, and this one
  //  links to them instead of repeating them.  A NOTES page in eight parts,
  //  seven with an exercise on an in-browser COPY of a bundled tutorial (no
  //  new case, the standing rule): gibbs11 (reforming, carbon), screen01
  //  (partial oxidation, autothermal), equil01 (two shift stages written in;
  //  the reverse shift on CO2 and H2) and psa01 (pure hydrogen).  `theory`
  //  is the Gibbs-reactor chapter: the Theory Guide has no syngas section.
  {
    id: "syngas", level: "core", blurb: "Synthesis gas: H2/CO ratio, module, reforming, shift and cleaning.",
    label: "Synthesis gas: one gas, many products",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Synthesis gas as a handbook chapter with a live engine: the H2/CO ratio and the stoichiometric module (H2 - CO2)/(CO + CO2); steam reforming, partial oxidation, autothermal and CO2 reforming as equilibria of the Gibbs and equilibrium reactors; the effect of temperature and pressure and the industrial choice of pressure; carbon activity and deposition against the steam-to-carbon ratio; the water-gas shift and its staging; the ratio each product requires and the module fixed by the atoms of the feed; gas cleaning and the hydrogen PSA; the reverse shift of CO2 and electrolytic hydrogen; each relation as the engine evaluates it, with seven worked examples on engine runs.",
    theory: "ch:gibbs-reactor",
  },
  {
    id: "vanheerden", level: "core", blurb: "Heat generated against heat removed: steady states, ignition, extinction.", label: "Multiple steady states of an adiabatic CSTR (Van Heerden)",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Heat generated against heat removed for one exothermic reaction in an adiabatic stirred tank, as a handbook chapter with a live engine: the energy balance split into G(T) and R(T); the engine's exact enthalpy difference against the textbook line; the slope condition at each steady state, evaluated by finite difference; ignition, extinction and hysteresis on a recorded sweep of the reactor volume; the multiplicity criterion for one first-order reaction; each relation as the engine evaluates it, with five worked examples.",
    theory: "ch:cstr",
  },
  //  COMMISSIONED 2026-11-25 (DEV.md 4c C508), page A of the dryer redesign
  //  ("The water, the air, the clock"): ten percent of what (the two moisture
  //  bases), three ceilings (the air, the clock, the isotherm, each read from
  //  the ENGINE's numbers by ordering them against declared tolerances) and
  //  the humid day (the floor that time cannot pass).  Every physical number
  //  is a run of a bundled witness; the TypeScript orders, takes ratios and
  //  converts bases (dryingBalance.ts).  The tray page `drying` and the
  //  selection page `dryer-selection` keep their ids and links.
  {
    id: "dryer-diagnosis", level: "core", blurb: "Find whether air, residence time or equilibrium limits a dryer.",
    label: "Dryer diagnosis",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The diagnosis of a dryer whose product leaves wetter than specified: the wet and the dry basis of a moisture specification; air-limited operation (exhaust saturated, or gas at its wet-bulb temperature), time-limited operation and equilibrium-limited operation, each with its relation as the engine evaluates it and the rule by which the page assigns it from the run's own numbers against stated tolerances; four engine runs side by side, a sweep of the inlet air, the four dryers given twice the residence time, a tray in five airs of rising humidity, and four remedies applied to one co-current dryer.",
    theory: "sec:drying-three-ceilings",
  },
  {
    id: "drying", level: "core", blurb: "Batch drying: the drying curve, its two periods and the drying time.", label: "Drying curve (batch dryer)",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The drying curve of a batch under constant drying conditions, as a handbook chapter with a live engine: moisture content on the dry and wet bases; the constant-rate flux from the wet-bulb balance and a declared gas-film coefficient; the critical moisture content, a declared input; the falling-rate period as a declared characteristic curve; the equilibrium moisture content from the GAB isotherm; the drying time as the integral over both periods; and the cycle that sizes a batch dryer. Ten worked examples on engine runs.",
    theory: "ch:drying",
  },
  //  THE EQUILIBRIUM BEHIND THE BED (2026-11-12): laboratory (c, q) points,
  //  the linear, Langmuir and Freundlich isotherms fitted to them by the
  //  classical straight lines AND by direct least squares on q, with the
  //  residuals, the standard errors and whether the measured range can tell
  //  the models apart; used once, for a single-stage batch dose.  ALL of it
  //  is the page's arithmetic (gui/src/case/adsorptionIsotherms.ts): the
  //  engine's isotherms are gas-phase, in partial pressure, and it has no
  //  Freundlich -- measured and proposed in
  //  docs/design/adsorption-isotherms-from-laboratory-data.md.
  {
    id: "adsorption-isotherms", level: "core", blurb: "Linear, Langmuir and Freundlich isotherms regressed on laboratory equilibrium points.",
    label: "Adsorption isotherms from laboratory data",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["page", "assumption"],
    teaches: "Adsorption equilibrium of one solute: concentration and loading with their units and the flask balance; the linear, Langmuir and Freundlich isotherms, each beside the engine's gas-phase form where one exists; regression by the classical straight lines (1/q against 1/c, log q against log c) and by direct least squares on q with absolute or relative residuals; RMS residual, largest relative error and the standard errors from s²(JᵀWJ)⁻¹; whether the measured range separates the models; the single-stage batch dose on the fitted isotherm. Nine worked examples computed from a generated data set with stated parameters and noise, or from pasted points.",
    theory: "sec:adsorption-isotherm-fitting",
  },
  //  THE ISOTHERM, USED (2026-11-12): a stirred tank of solution dosed with an
  //  adsorbent whose isotherm is known -- the equilibrium where the operating
  //  line meets the isotherm, the dose for a target, crossflow and
  //  countercurrent stages and the best split, the film-resistance uptake
  //  time and the Biot number that says what the film model leaves out.  ALL
  //  of it is the page's arithmetic (gui/src/case/batchAdsorption.ts, on the
  //  isotherm functions of the page above): the engine's batch adsorber and
  //  fixed bed contact a gas -- measured and proposed in
  //  docs/design/batch-adsorption-in-a-stirred-tank.md.
  {
    id: "batch-adsorption", level: "core", blurb: "Adsorbent dose, cross-current and countercurrent stages, and uptake time.",
    label: "Batch adsorption in a stirred tank",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["page", "assumption"],
    teaches: "Batch (contact) adsorption of a solute from a liquid in a stirred tank: the solute balance as an operating line of slope -V/M meeting the isotherm (linear, Langmuir or Freundlich), solved by bisection beside the closed forms; the adsorbent dose for a specified removal and its equilibrium limit for a pre-loaded adsorbent; cross-current stages and the best split of two; countercurrent stages; the uptake rate with external film resistance, in closed form for a linear isotherm and by Runge-Kutta otherwise; the Biot number that compares intraparticle with film resistance; and the engine's gas-phase batch adsorber with its solid-phase linear driving force, set beside the page's film model.",
    theory: "sec:batch-adsorption-stirred-tank",
  },
  //  WHICH ADSORBENT FOR WHICH SEPARATION (2026-11-21, DEV.md 4c C459,
  //  Vitor 2026-11-19: "nas minhas aulas de adsorcao eu falo dos adsorventes
  //  mais comuns na industria e a sua utilizacao").  A SELECTION aid: eight
  //  industrial adsorbents (pore size, polarity, printed heats of adsorption,
  //  regeneration), a matrix of five separations against them with the
  //  dominant adsorbent marked and one cited line of why, a COUNT in the
  //  place of a Pareto (no source in the folder gives tonnes or shares, and
  //  the page says so), and the three catalogue adsorbents each opened with
  //  the case that uses it.  Every value sits beside the printed page of
  //  Perry 9th ed., Ruthven 1984, Ruthven-Farooq-Knaebel 1994 or Wankat
  //  2nd ed. (gui/src/ui/methods/adsorbentSelectionData.ts); the only
  //  arithmetic is Wankat's Eq. (17-25), marked page.  No engine run.
  {
    id: "adsorbent-selection", level: "core", blurb: "Classes, selectivity, working capacity and regeneration of eight industrial adsorbents.",
    label: "Selection of an adsorbent",
    discipline: "Separations & phase equilibria", kind: "selection", status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "The selection of an adsorbent: the classes (activated carbon, zeolites 3A, 4A, 5A and 13X, silica gel, activated alumina, carbon molecular sieve) by pore size, polarity, heat of adsorption and reactivation temperature, each value beside the book page it was read at; the Langmuir isotherm and its mixture form as the engine evaluates them on the catalogue pair records; selectivity by equilibrium, rate or sieving; the working capacity of a temperature and of a pressure swing; the temperature rise of a bed; a matrix of five separations with a count in place of a market Pareto; and the catalogue records with the cases that use them.",
    theory: "sec:adsorbent-selection",
  },
  {
    id: "breakthrough", level: "core", blurb: "Breakthrough curve, stoichiometric front and mass-transfer zone of a fixed bed.", label: "Fixed-bed adsorption: the breakthrough curve",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The fixed-bed adsorber as a handbook chapter with a live engine: the breakthrough curve and its three times, the bed balance with axial dispersion and a linear driving force, the Langmuir isotherm and its separation factor, the stoichiometric front (retention factor, front velocity, stoichiometric time), favorable and unfavorable isotherms, the mass-transfer zone, bed utilization and the length of unused bed, the effect of temperature and pressure, and the constant-velocity closure, each as the engine's fixedBedAdsorber evaluates it.",
    theory: "ch:adsorption",
  },
  //  THE DESIGN METHOD BESIDE THE CURVE (2026-09-15, Vítor: an EduTool on
  //  breakthrough curves that explains how experimental data are used to
  //  size a column).  `breakthrough` teaches what the S-curve IS; this one
  //  starts from a curve and sizes the plant bed by the length-of-unused-bed
  //  method -- the two times read off the data, the capacity checked against
  //  the isotherm through the engine's own R_f, the unused length carried to
  //  full scale at the same velocity.  Same witness, same engine knobs, same
  //  activation predicate, all IMPORTED from BreakthroughTool (one home).
  //  Arrives live AND mounted in one change, as every tool after hunter-nash
  //  must.
  {
    id: "lub-scaleup", level: "core", blurb: "Plant bed length and diameter from a laboratory breakthrough curve.", label: "Scale-up of a fixed-bed adsorber (length of unused bed)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The breakthrough time and the stoichiometric time of a laboratory breakthrough curve, the equilibrium loading they imply checked against the isotherm, the length of unused bed LUB = L(1 − t_b/t_st), the constant-pattern assumption that makes it independent of bed length (two bed lengths run by the engine), the scale-up at constant superficial velocity L_full = L_es + LUB with the diameter from the design flow, and where the method fails.",
    theory: "ch:adsorption",
  },
  //  THE PULSE BESIDE THE STEP (preparative chromatography, scope approved
  //  by the project owner): the same kind of bed as `breakthrough`, fed a
  //  short injection.  The ENGINE runs the linear pulse of two solutes
  //  (choupoBatch, fixedBedAdsorber, a case the page writes, the feed
  //  switched back to carrier by a recipe); the PAGE carries the closed forms
  //  (retention, moments, plate model, van Deemter, resolution, cuts) and its
  //  own integration of the overloaded Langmuir column
  //  (gui/src/case/chromatography.ts).  Liquid chromatography has no engine
  //  route; the page says so.  Record:
  //  docs/design/chromatography-peaks-and-resolution.md.
  {
    id: "chromatography", level: "core", blurb: "Retention, plate height, resolution and overload of an elution column.",
    label: "Elution chromatography",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    theory: "sec:chromatography",
    teaches: "Elution chromatography on a packed column: the bed equations as the engine's fixed-bed adsorber integrates them; the retention factor k' and the retention time t_R = t0(1 + k') beside the engine's stoichiometric time; the moments of the peak, with the closed-end dispersion term and the numerical dispersion of the declared scheme; the plate number N and the plate height H; the van Deemter equation H = A + B/v + Cv from the bed's dispersion and uptake rate; resolution and the fundamental resolution equation; purity and recovery of a fraction; and the overloaded column on a competitive Langmuir isotherm, integrated by the page, with the recovery at a purity target against load.",
  },
  //  THE BED THAT LIFTS (2026-11-12, scope approved by the project owner):
  //  the same particles as the breakthrough and chromatography beds, with the
  //  gas blown up through them fast enough to carry them.  ON THIS SHELF,
  //  beside the other bed pages, because that is where a student looking for
  //  beds scans; "Hydraulics & control" was the other candidate (Ergun is a
  //  pressure drop) and was set aside so the bed pages stay together.  ALL
  //  OF IT IS THE PAGE'S ARITHMETIC (gui/src/case/fluidisedBeds.ts): the
  //  engine has no fluidised bed.  The page writes the engine's Ergun
  //  gradient (PFR.cpp) and Schiller-Naumann terminal velocity
  //  (PneumaticConveyor.cpp) in the same form and says so.  Record:
  //  docs/design/fluidised-bed-hydrodynamics.md.
  {
    id: "fluidised-beds", level: "core", blurb: "Minimum fluidization, Geldart groups, regimes, bubbles and gas bypass.",
    label: "Fluidized beds: minimum fluidization, regimes and bubbles",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["page", "assumption"],
    theory: "sec:fluidised-bed",
    teaches: "Ergun's pressure drop against the weight of a bed fixes the minimum fluidization velocity, set beside Wen and Yu's correlation; Geldart's groups on an approximate map; the terminal velocity from the drag balance and the velocities that bound the regimes; bubble growth, bed expansion and the gas that bypasses the solid; the size classes the gas carries out. Every number is the chapter's own arithmetic: the engine lacks a fluidized bed.",
  },
  //  THE BATCH HALF of the membrane physics (2026-09-22).  Everything this
  //  page needs was already in the engine -- the transport laws, the osmotic
  //  models, the film, the Hermia fouling and `batchDiafilter` itself -- and
  //  all of it was reachable only from a case file.  A module at steady state
  //  has an operating point; a batch rig has a HISTORY, and every classical
  //  result taught for one (the exponential washout, the power law of a
  //  concentration, the loss over a concentrate-then-wash) is an integral
  //  taken with the rejection held constant.  The unit already publishes the
  //  measurement that shows it is not: `R_obs_<s>` at every instant, and
  //  `washoutIdeal_<s>` built from THIS run's own initial R, so the gap
  //  cannot have been arranged.
  //  C674 (2026-12-12, step-0 verdict S1): the family's DOOR.  The chapter starts at the system, a feed
  //  split in two by a selective barrier, with the balances every variant obeys; its worked example is
  //  a live run of steady/membranes/membrane01_RO_NaCl_seawater.  The engine has no gas-separation or
  //  pervaporation unit; Problem 3 is the page's.
  {
    id: "membrane-separation", level: "core",
    blurb: "Balances, recovery, rejection, flux and wall concentration of any membrane process.",
    label: "The membrane as a separator",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "A feed split into permeate and retentate by a selective barrier: the overall and component balances that hold for every membrane process (reverse osmosis, nanofiltration, ultrafiltration, microfiltration, gas separation, pervaporation, electrodialysis), recovery, stage cut, observed and intrinsic rejection; the driving force and flux law of each variant; concentration polarization as the difference between the wall and the bulk; one spiral-wound reverse-osmosis element read live from the engine, its balances closed and its flux law tested on the wall concentration; four open problems with worked solutions.",
    theory: "sec:membrane-separation",
  },
  {
    id: "uf-virtual-lab", level: "core", blurb: "Ultrafiltration bench: tables, plateau and optimum concentration.", label: "Ultrafiltration bench: PEG and salt on a plate-and-frame module",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The gel-polarization flux of an ultrafiltration module against pressure and concentration, found point by point at seven pressures from below the knee, with the polymer at the wall drawn at three of them, and as the laboratory protocol records it (two tables and three figures), on recorded runs of the engine; the salt rejection; and the concentration to stop at before washing, by three readings: the parabola of the protocol, c_g/e, and the minimum of the total time, C* = c_g exp(-N/(N-1)); the plant room runs live one batch in one vessel (it concentrates, then its recipe turns the wash water on) for the C_D, salt target, R_s and polymer sieving the reader sets, with the page's quadrature kept as a marked hand check; the area saved against the wash water spent when the washing begins earlier; and a last problem with a film coefficient that nobody has measured.",
    theory: "sec:uf-batch-plant",
    fedBy: "gui/src/ui/methods/experiments/ufKneeTable.json (bin/curate/c1092_uf_knee_rows.py: runs of steady/membranes/membrane31_labstak_below_the_knee) and experiments/ufBenchRun.json (the sweep of steady/membranes/membrane29_labstak_m20_peg_nacl)",
  },
  {
    id: "batch-membrane", level: "core", blurb: "Concentration and diafiltration of a UF/NF batch: closed forms and engine.", label: "Batch membrane filtration (UF/NF)",
    discipline: "Separations & phase equilibria", kind: "construction",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    curator: { name: "Mónica Faria",
               affiliation: "Departamento de Engenharia Química, "
                          + "Instituto Superior Técnico" },
    teaches: "Batch membrane filtration as a handbook chapter: concentration and constant-volume diafiltration as one solute balance under two volume balances (Q_d = 0 or Q_d = Q_p) and a make-up ratio between them, the clocks VCF and N, the closed forms at constant rejection against the engine's observed-rejection trajectory, Hermia fouling declared by the case, the flux-concentration optimum read from the engine's own flux, and product loss as a function of ln VCF + N.",
    theory: "ch:membrane",
  },
  {
    id: "uf-optimal-control", level: "core",
    blurb: "When to start washing a batch, from the bench to the plant.",
    label: "When to turn the wash water on",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Measure, fit, optimize and validate the ultrafiltration of a polymer and a salt: what the bench measures and the gel law by hand from two points; two synthetic sets of readings and what a poor one costs in the interval of the gel concentration; the product of concentration and flux and its summit at c_g/e; the switch that ends the batch first, for a product of fixed concentration and for a wash that comes last, on grids of engine runs; what a wrong model costs in the recipe and in the promised time; wash water against time and the area for a time budget; and what to compare with a run of one's own.  Eight worked examples, six problems with solutions and a quiz of seven.",
    theory: "sec:uf-optimum-switch",
    fedBy: "gui/src/ui/methods/ufOptimalControlTable.json (bin/curate/c1009_uf_rows.py: runs of steady/membranes/membrane29_labstak_m20_peg_nacl, membrane30_uf_bench_fit and batch/membrane/diafilter06_peg_nacl_to_targets, diafilter07_peg_nacl_fitted_bench)",
  },
  //  MOUNTED 2026-08-19.  This entry arrived deliberately `planned` with the
  //  mount written out below it, because the host's dispatch was a hand-written
  //  `tool === "…" ? <X/>` chain whose FALLBACK was the breakthrough tool:
  //  flipping the status before the mount landed would have published a page
  //  captioned Hunter-Nash drawing an adsorption breakthrough curve.  Both are
  //  now done — MethodsWorkspace lazy-imports TieTriangleTool and dispatches on
  //  the id — and the fallback itself REFUSES BY NAME, so the trap that made
  //  the caution necessary is closed for every tool after this one.
  {
    id: "hunter-nash", level: "core", blurb: "Ternary diagram, tie lines and the difference point of an extraction cascade.", label: "Liquid-liquid extraction (Hunter-Nash)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Liquid-liquid extraction on the triangular diagram: the lever rule and the mixing point, the binodal curve and tie lines from the engine's two-liquid flash, the plait point, one equilibrium stage, the countercurrent cascade with its difference point Δ = F − E₁ = R_N − S, the Hunter-Nash stepping, and the minimum solvent-to-feed ratio; each relation as the engine evaluates it.",
    theory: "sec:hunter-nash",
    fedBy: "ui/methods/TieTriangleTool.tsx over case/hunterNash.ts: propertyScanTernary `mode lle` "
      + "(x1,x2,x3,region,kind,tieline_id) of props/scan/ternary03_lle_water_ethanol_benzene, and the "
      + "extractor's stage profile (xE_<comp>/xR_<comp>) and terminal-flow KPIs of "
      + "steady/absorption/extract01_ethanol_water_benzene, both run in the browser.",
  },
  //  C218, C219 (2026-12-25): from ideal extraction stages to a vessel.  The cascade and the liquids are engine runs; the engine
  //  sizes no extractor, so drops, holdup, flooding, diameter and settler are the page's arithmetic, and the slip relation is held
  //  to ten measured runs; rows by bin/curate/c218_extractor_rows.py.
  {
    id: "extractor-hardware", level: "core",
    blurb: "Drops, flooding, diameter and height of a liquid-liquid extractor.",
    label: "Extractor hardware",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "How a number of ideal extraction stages becomes a machine: the recovery of acetic acid against the stage count and what the model never asks; which of the two liquids to disperse; the speed of one drop by Stokes' law and by a full drag law; holdup, slip and the characteristic velocity, held to seven measured runs of a stirred column; flooding as the top of a curve, derived, with the flow ratio as a control; a diameter that is a range of 1.0 to 2.3 m until a pilot column is run; the trade between surface and capacity when the rotor turns faster; stage efficiency, HETS and interfacial tension from open reports; and the settling time that decides between a column and a row of mixer-settlers.  Nine worked examples, five problems with solutions and a quiz of seven.",
    theory: "sec:extractor-hardware-read",
    fedBy: "gui/src/ui/methods/extractorHardwareTable.json (bin/curate/c218_extractor_rows.py: 17 runs of choupoSolve and choupoProps on copies of a shipped case, ten measured runs, and the page's arithmetic of the vessel)",
  },
  //  THE ENGINE SHIPPED FIRST AND NOTHING DREW IT (2026-08-19).  The
  //  `thielePellet` property operation solved the pellet BVP and published the
  //  intraparticle field on the live site for a day with no tool in this
  //  registry able to render it — a computed answer nobody could see.  This
  //  entry arrives LIVE and MOUNTED in the same change: the dispatch in
  //  MethodsWorkspace refuses an unmounted id by name now, so a `planned`
  //  placeholder here would have helped nobody.
  {
    id: "thiele", level: "core", blurb: "Catalyst pellet: Thiele modulus, concentration profile and effectiveness factor.", label: "Catalyst pellet (Thiele modulus)",
    discipline: "Reaction engineering", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The steady concentration profile inside a catalyst pellet in three shapes, the Thiele modulus on the characteristic dimension and on V/S, the effectiveness factor by volume integral, surface flux and closed form, the limiting regimes, the Weisz modulus and the Prater temperature excursion, each computed by the engine.",
    theory: "ch:thiele",
  },
  //  THE FIRST TOOL OF THE SELECTION KIND (heuristics-as-a-third-kind, ruled
  //  2026-08-18).  It constructs nothing and shows no property surface: it
  //  helps a reader CHOOSE a control structure among the several defensible
  //  ways of doing it, which is the difficulty the owner reported.  Its
  //  content is curated records under data/standards/heuristics/ — zero
  //  heuristics in TypeScript, the standing "zero physics in TS" rule applied
  //  to guidance.
  {
    id: "column-control", level: "core", blurb: "Control structures of a two-product column and its temperature-sensing tray.", label: "Distillation column control",
    discipline: "Hydraulics & control",
    kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Five valves around a two-product column with a total condenser, three inventories and two valves left for composition: the cross-section draws which measurement drives which valve, the cited authorities are shown where they disagree, and the sensing tray is computed from the column's own stage temperatures by the slope and the sensitivity criteria.",
    theory: "sec:column-control",
  },
  //  THE FREQUENCY-DOMAIN PAGE (2026-09-12, Vitor: "nas EduTools ficaria bem
  //  em controlo uma explicacao do diagrama de Bode com exemplos interativos
  //  educativos").  It is a `construction` and not `notes` because there IS a
  //  classical construction on it -- two crossovers read off two curves, and
  //  a margin measured between a curve and a line -- and because its measured
  //  half is an engine answer the construction is laid over, which is the
  //  ep-NTU shape exactly.
  //
  //  THE THEORY ANCHOR IS AN HONEST MISMATCH AND THE PAGE SAYS SO.  Every
  //  live tool must name a real \label{} in docs/theoryGuide.tex, and that
  //  guide has NO frequency-response section (searched 2026-09-12 for bode /
  //  frequency response / amplitude ratio: one passing mention of a sinusoid
  //  inside the PRBS paragraph, no section).  `ch:pid` is the nearest true
  //  destination -- it derives the controller whose three terms the page
  //  draws -- and BODE_LIMITS carries the gap in its own words rather than
  //  leaving a reader to find it by following the link.  Writing the guide
  //  section is the remedy and it is not a gui/ change.
  {
    id: "bode", level: "core", blurb: "Frequency response of loops: Bode diagram, crossover frequencies, stability margins.", label: "Frequency response (Bode diagram)",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Frequency response of a stable linear system and the stability margins read from an open loop: the engine sweeps a real stirred tank one frequency per run and publishes the measured amplitude ratio and phase, the first-order closed form is compared with those points, and gain, lag, integrator, dead time and PID terms are then stacked into an open loop whose gain and phase crossover frequencies give the gain and phase margins; the chapter states which half Choupo computes.",
    theory: "ch:pid",
  },
  //  OPERATOR PANELS AND ALARMS (DEV.md 4c C371, slice S5: the lesson on
  //  good practice; scope approved by the project owner).  The ENGINE runs
  //  the batch electrodialysis rig (choupoBatch, the shipped
  //  edbatch01_constant_current with at most one declared value changed) and
  //  reports FACTS about the panelDict the page writes; the page draws the
  //  worked panel and four display forms as lesson-local illustrations and
  //  counts alarm onsets over the engine's intervals against an assumption
  //  it labels.  Not the panel workspace (slices S2-S4, not built).  Record:
  //  docs/design/operator-panels-good-practice.md.
  {
    id: "operator-panels", level: "core", blurb: "Panel elements, display forms and alarm limits on an engine-run batch rig.",
    label: "Operator panels and alarms",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    theory: "sec:operatorPanels",
    teaches: "Operator panels as a design from the operator's tasks: the least information per task; a value against its range and limit with the closest approach as a fraction of the scale; overview, unit and detail displays; the alarm state with its delay on the write grid, one cause one alarm, and the onset rate against an assumed handling rate; and the growth and audit of a panel, on a batch electrodialysis rig the engine runs with the facts it reports about each panel.",
  },
  {
    //  DATA RECONCILIATION, AND HOW BAYES HELPS (2026-10-20, DEV.md 4c C121,
    //  Vitor: "Ha outra coisa que os meus alunos nao sabem: reconciliacao de
    //  dados em controlo de processos e como Bayes pode ajudar!").  Four
    //  pages on his approved scope; SYNTHETIC data, said on screen.  The
    //  witness reconcile01_recycle_loop runs in the browser and every number
    //  is the engine's `dataReconciliation` op, which hands its weighted least
    //  squares to the one home the active-set page already teaches.
    id: "data-reconciliation", level: "advanced", blurb: "Reconciled plant flows, gross-error tests and priors, from the engine.",
    label: "Data reconciliation, and how Bayes helps",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "assumption"],
    teaches: "Weighted least-squares reconciliation of plant flows under exact mass balances, read as the Bayesian posterior mode with its width; the global and measurement tests for a gross error, removal of a meter, and an informative prior such as yesterday's estimate, compared with the classical answer.",
    //  No chapter of the Theory Guide treats reconciliation yet; Help opens
    //  the active-set QP section, the solver every answer on the page comes
    //  from (the reconciler hands its weighted least squares to it).
    theory: "ch:active-set-qp",
  },
  //  THE THREE NUMERICS PAGES (2026-09-12, Vitor: "falta o EduTools sobre
  //  como escolher Tear Streams.  E sobre o metodo de usar o Wegstein para
  //  fazer convergir a simulacao ... Tambem era engracado ter um EduTool
  //  sobre programacao quadratica com constrangimentos, usando o metodo mais
  //  famoso").  All three are `construction`: each draws a classical
  //  construction -- a cut set over a directed graph, a secant fixed point,
  //  an active set over a feasible region -- and each lays it over a real
  //  engine answer, which is the ep-NTU shape.
  //
  //  Each names a REAL destination in docs/theoryGuide.tex, and in these
  //  three cases the guide genuinely has the chapter (unlike `bode`, whose
  //  anchor is an honest mismatch its own limits block declares):
  //  ch:newton-tears, ch:wegstein and ch:active-set-qp all exist.
  {
    id: "tear-streams", level: "core", blurb: "Where to cut a recycle: tears, declared order and the engine's refusals.", label: "Tear streams (where to cut a recycle)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Handbook chapter on the tear streams of a sequential-modular flowsheet. The units are solved once in declared order, so a stream needs a tear exactly when its consumer is at or before its producer; the tear set of an order is forced, and the fewest tears over valid orders equals a minimum feedback arc set. Sections derive the fixed-point problem x = G(x), the backward-edge criterion, cycles against declaration-order mistakes, the tear variables and sweeps of the Newton and Wegstein branches, the minimum tear count, the invariance of the iteration matrix under the cut of a single loop, and the engine's seven named refusals. The engine sections run process03_recycle with Newton, with Wegstein, and with the tear withdrawn.",
    theory: "ch:newton-tears",
  },
  {
    id: "linear-algebra-without-pain", level: "core", blurb: "LU factorization, pivoting, conditioning, block structure and definiteness.",
    label: "Linear algebra of the Newton step",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["page", "assumption"],
    teaches: "The linear algebra under every Newton step J Δx = −F: LU factorization and its reuse, partial pivoting, the condition number, block-tridiagonal structure, the quadratic form and its definiteness, and conjugate gradient. Each section states its relation and validity, derives it, and gives a worked example; the figures evaluate the chapter's own two- and three-equation tables, and each statement about the engine carries its source file and line.",
    theory: "ch:linear-algebra-without-pain",
  },
  {
    id: "relaxation", level: "core", blurb: "Relaxation factor and loop gain of a recycle, with measured engine runs.",
    label: "Relaxation (the first rung of recycle numerics)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Handbook chapter on closing a recycle by successive substitution. A recycle is the fixed-point problem x = G(x); direct substitution multiplies the error by the loop gain a and converges only for |a| < 1. Relaxation takes a fraction w of each step, giving the effective slope 1 - w + w a: a factor below 1 brings a gain below -1 into the convergent range and no positive factor helps a gain of 1 or more. Sections derive the range of convergent factors, the optimal factor 1/(1 - a), Wegstein's method as relaxation with w = 1 - q, Newton's method with a line search, segregated CFD solvers and inexact inner solves. The engine section runs process03_recycle under directSubstitution at three factors and reads the iteration counts and decay ratios from the engine's own log.",
    theory: "ch:relaxation",
  },
  {
    id: "wegstein", level: "core", blurb: "Wegstein acceleration of a recycle: secant, coefficient and clamp per tear variable.", label: "Wegstein acceleration (closing a recycle)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Handbook chapter on Wegstein's acceleration of a recycle. The recycle is the fixed-point problem x = G(x); Wegstein fits a secant of slope s to the last two passes of each tear variable and takes its crossing of the diagonal, x_next = q x + (1 - q) G(x) with q = s/(s - 1). Sections derive the coefficient, its invariance to the unit of each variable, the clamp [q_min, q_max] of the engine (recycle default [-1, 0]), the coupling that scalar secants ignore against the Jacobian of Newton, and the unscaled stopping test. Figures run the recursion on a two-variable linear loop; the last section solves process03_recycle under direct substitution and Wegstein at three clamps and reads passes, clamp cuts and decay ratios from the engine's log.",
    theory: "ch:wegstein",
  },
  {
    id: "active-set-qp", level: "advanced", blurb: "The working set of a constrained quadratic program, and its multipliers.",
    label: "Quadratic programming with constraints (active set)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The active-set method for a convex quadratic program: the equality-constrained step on the working set, the blocking step length, and the release of a constraint whose multiplier is negative, on the check problem Choupo asserts to 1e-9 before every constrained optimization. The same solver reconciles a laboratory water analysis that does not balance on charge, and each law's multiplier is the number of standard deviations it moves each measurement.",
    theory: "ch:active-set-qp",
  },
  //  COMMISSIONED 2026-11-24 (DEV.md 4c C494), Vitor, scope approved: three
  //  ways to optimise a flowsheet.  Nelder-Mead and SQP are in the engine
  //  (`method nelderMead;` / `method sqp;` / `method mads;`); the MADS card is written from the
  //  papers and says where it differs from the engine's.
  //  On the numerics shelf because its question is how the simulator
  //  arrives at a design, and on the linear-solves path after the page whose
  //  QP every SQP step solves.
  {
    id: "optimizers", level: "advanced", blurb: "Nelder-Mead, SQP, MADS, Bayesian optimization; shadow prices; one integer enumerated.",
    label: "Optimization of a flowsheet",
    discipline: "Flowsheeting & numerics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Optimization of a flowsheet by three methods and the selection among them. A cost, a purity limit and two variables (stage count, reflux ratio) form one test problem, smooth and stepped. The closed-form optimum and the Lagrange multiplier as a shadow price are derived. Nelder-Mead (with McKinnon's non-stationary termination), SQP and MADS are applied to both landscapes. The shipped integer case optim06 shows the enumeration, with the multiplier checked against the engine. The selection by the shape of the problem and the no free lunch theorem follow. Bayesian optimization with a Gaussian process and expected improvement follows, with the engine's measured comparison against sqp. A closing group reads the engine's MADS in parallel blocks, its quadratic search step, and column design by relaxation, with optim14, the column problem of 1993. Integer decisions have a chapter of their own.",
    theory: "ch:sqp",
  },
  //  C1059 (2026-12-24; docs/design/c1059-minlp-chapter.md): the integer decisions left `optimizers` for a chapter that
  //  starts from a problem solved by hand.
  {
    id: "minlp", level: "core", blurb: "Whole-number and yes-or-no decisions: rounding, bounds, the search tree, proof.",
    label: "Integer decisions (MINLP)",
    discipline: "Flowsheeting & numerics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Optimization with whole-number and yes-or-no decisions, from the beginning. Two sizes of reactor in a hall show why rounding a fractional answer fails; the relaxed problem gives a bound; branch and bound solves the example in five small problems; a binary variable, a fixed charge and the big-M limit write the choice of a recovery unit; the number of effects of an evaporator is found by a tree and by outer approximation. Then the engine's recorded runs: the 550 columns of optim17 and the walk over them, the column problem of 1993 (optim14) with its superstructure and relaxation, and what the last line of each run proves. A quiz of seven and worked problems.",
    theory: "sec:minlp-what-is-certified",
  },
  //  COMMISSIONED 2026-12-07 (DEV.md 4c C641), the owner: "esse e um algoritmo importante ... Eu quero entender
  //  tudo so indo la".  The first chapter written to the plain-words rule (C652 addenda 3 and 4): the walker in
  //  the fog, a picture before each equation, and a last section on every device the engine adds to the formula.
  //  It runs optim04 (BFGS) beside optim16 (DFP) and draws the page's own DFP and BFGS on two variables.
  {
    id: "quasi-newton", level: "advanced", blurb: "How an optimizer learns curvature from its steps: DFP and BFGS.",
    label: "Quasi-Newton methods: DFP and BFGS",
    discipline: "Flowsheeting & numerics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "How an optimizer that is given no curvature learns it from the steps it takes. The chapter goes from a walker in fog, to the secant in one variable, to the secant condition in many, to the two rules that fill in what the condition leaves open: DFP changes the curvature matrix least, BFGS its inverse. A worked example by hand on a quadratic, the learned bowl after zero, one and two steps, the paths of both rules on Rosenbrock's valley under an exact and an inexact line search, and the engine's own optim04 (BFGS) beside optim16 (DFP) follow. The last section names every device the engine adds to the textbook formula, with the line of the run that announces it.",
    theory: "sec:sqp-dfp-bfgs",
  },
  {
    //  HOW AN INTERIOR-POINT METHOD FINDS THE MINIMUM (2026-11-25): the iterations of
    //  Choupo-IP (src/solver/ip/) as pictures for a student with weak algebra: a
    //  cushion along the walls that deflates, a list of points never to go back to,
    //  a check that the ground is a bowl, and the Gibbs reactor's price tags.  A
    //  NOTES page; every number is a RECORDED engine run (the page runs nothing).
    id: "interior-point", level: "advanced", blurb: "Interior-point optimizer: barrier, filter, restoration and inertia, from recorded runs.",
    label: "Interior-point method: barrier, filter and restoration",
    discipline: "Flowsheeting & numerics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "The interior-point optimizer of the engine as a handbook chapter: the barrier problem and the relation s z = μ derived from stationarity, the monotone barrier-parameter rule and the fraction-to-the-boundary step limit, the filter and its corners, the restoration phase, the inertia of the step system with the stiffness ladder, the Gibbs reactor's multipliers as element potentials with the sign flip, the mixture that needs no barrier on its gas amounts, and published test optima beside the engine's. Every number is a recorded run.",
    theory: "sec:ip-barrier",
  },
  {
    id: "least-squares", level: "core", blurb: "Fitted parameters: Levenberg-Marquardt, covariance, intervals, held-out verdict.",
    label: "Least squares: what a fitted parameter is worth",
    discipline: "Property data & parameters", kind: "construction",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Parameter estimation by least squares as the engine's fitParameters carries it out: the sum of squares and its weighting, the normal equations, the Levenberg-Marquardt damping and its update, the finite-difference Jacobian, the covariance and interval of each parameter derived, identifiability, and the held-out deviation judged against a band declared before the fit. Eight worked examples on one live run; six numerical problems with answers.",
    theory: "ch:lm",
  },
  //  COMMISSIONED 2026-09-27 (C15): how the Gibbs reactor SOLVES, not what it
  //  is -- `claus-gibbs` owns that, and this page links to it.  It sits on the
  //  numerics shelf because its question is the one that shelf exists for:
  //  how the simulator arrives at an answer.  Every iterate it draws is a row
  //  of the engine's own `newtonLog` (GibbsReactor.cpp / GibbsLog.cpp).
  {
    id: "element-potential", level: "advanced", blurb: "Newton on element potentials, with live engine logs.",
    label: "Element potentials: how a Gibbs reactor solves",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That the Gibbs reactor solves for one potential per element and the logarithm of the total, M + 1 unknowns whatever the number of species, with every species' stationarity built into the change of variables so that no amount can be negative; the engine's own Newton iterates (finite-difference Jacobian, line search), the meaning of the potentials at the answer (every reaction at equilibrium at once), the test-and-search treatment of a liquid and a solid phase, and the feed on which the least-squares seed gives a singular Jacobian and the primal re-seed answers.",
    theory: "ch:gibbs-reactor",
  },
  //  COMMISSIONED 2026-10-09 (DEV.md 4c C53), the first page about Choupo
  //  itself.  A NOTES page: it constructs nothing, it walks the real flash01
  //  case file by file, the engine's assembly move by move, and lets the
  //  reader break a copy and read the refusal.  First version, for Vitor's
  //  review ("Avanca que eu depois revejo e dou te feedback").
  {
    id: "case-assembly", level: "intro", blurb: "Folders, grammar, order of reading and record precedence of a case.",
    label: "Assembly of a case from its dictionaries",
    discipline: "How Choupo works", kind: "notes",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The structure of a Choupo case on disk and the order in which the engine assembles it, on the bundled flash01 case: system/, constant/ and 0/; dictionary grammar and units; topology against state, n_spec = N_c + 2; precedence of component records; the files a run writes; the engine's message on four damaged copies.",
    //  The Theory Guide's account of the architecture the case's files
    //  encode: the flowsheet as a graph (topology first), every inlet fully
    //  specified, units solved in order.
    theory: "ch:sm-architecture",
  },
  //  COMMISSIONED 2026-10-09 (DEV.md 4c C54), the second page about Choupo
  //  itself, and the one the first page ends on: a run has been made, and
  //  it said a great deal.  A NOTES page: real runs of seven witnesses in
  //  the browser, every line classified by the marker the engine printed it
  //  with.  First version, for Vitor's review ("Faz esse!").
  {
    id: "run-log", level: "intro", blurb: "Header, unit traces, verdicts and exit codes of an engine run.",
    label: "The run log",
    discipline: "How Choupo works", kind: "notes",
    status: "live",
    origins: ["engine", "page"],
    teaches: "The log of an engine run, classified line by line on real runs in the browser: its verbosity levels, the header and assembled property package, a unit's Newton trace, the convergence verdict in five numbers, the recycle loop with its quiet iterations, the balances and the two end blocks, and the three messages that differ in what they say of the answer (advisory, divergence, refusal) with the exit codes 0, 1 and 2.",
    //  The same Theory Guide chapter as the first page: the architecture a
    //  run walks through, which is what its log narrates.
    theory: "ch:sm-architecture",
  },
  //  COMMISSIONED 2026-10-10 (DEV.md 4c C58): "Podes fazer um EduTool sobre
  //  O que a industria usa: Front-End Loading (FEL)? Isso e muito
  //  importante!".  A NOTES page built from one research record
  //  (docs/design/how-a-process-design-is-staged.md); its AACE table is held
  //  to the engine's one home (src/postProcessing/EstimateClass.H) by its
  //  test.  First version, for Vitor's review.
  {
    id: "front-end-loading", level: "intro", blurb: "Estimate classes, stage gates and when two cost bands separate options.",
    label: "Front-end loading and estimate classes",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Front-End Loading as stage-gate governance with FEED as the engineering of FEL-3 and the differing stage numberings; AACE 18R-97 estimate classes as a range of ranges, drawn as overlapping bands and read against the engine's printed band; the separation condition C_B/C_A > (1+H)/(1+L) and why it is sufficient, not necessary (correlated errors, P(C_A<C_B)); the sizing of a reactor at successive stages; and the position of the engine at each stage, with the fixed capitals of the green-ammonia stage cases.",
    //  The Theory Guide's discounted-cash-flow section: the appraisal the
    //  estimate class qualifies, and its own warning that a DCF inherits
    //  every uncertainty upstream of it.
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-10-11 (DEV.md 4c C60): "Então acho que podes por
  //  isso num edutool de segurança".  A NOTES page with the engine running
  //  in it: three cooling-failure witnesses on a FICTITIOUS reaction
  //  (batch26/27/28, the batchReactor's `setParameter adiabatic 1`), their
  //  bubble points (bubble01), the two C57 feasibility loops and Z at each
  //  converter feed (relief01).  Corrected twice on reviews Vitor relayed.
  {
    id: "process-safety", level: "intro", blurb: "Removal of the hazard before protective layers are added.",
    label: "Process safety: inherent safety and layers of protection",
    discipline: "Process safety", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Inherent safety and layers of protection as a handbook chapter with a live engine: Gall beside Kletz, Flixborough and Bhopal; Stoessel's cooling-failure scenario on a fictitious reaction (accumulation, MTSR, technical limit as a bubble point, T_D24, the five criticality classes); a batch and a dosed reactor, the class of a scenario against the class of the process, the margin along the run; a dosing vessel that bounds a feed failure; a 150 bar and a 50 bar ammonia loop with volumetric flow, a partial inventory and, at 50 bar, about four times as much ammonia in the recycle stream; each relation as the engine evaluates it, with nine worked examples.",
    theory: "ch:batch-adiabatic",
  },
  //  C1062 (2026-12-24): one reactor that loses its cooling, followed from the deviation to the frequency; copies of batch26 and
  //  batch27, recorded by bin/curate/c1062_layers_rows.py.
  {
    id: "layers-of-protection", level: "core",
    blurb: "Deviation, time for each layer, independence and the arithmetic of protection.",
    label: "Layers of protection",
    discipline: "Process safety", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Scenarios and layers of protection on one reactor that loses its cooling: guide words on two lines of the drawing and the deviations they give; the scenario as a clock, from the failure to the alarm, the trip setting and the boiling point; the three tests of a layer, in time (the last useful stop of the feed at five dosing rates, and why a trip on the feed protects no batch), large enough (a quench by the first law, whose final temperature does not depend on its instant) and independent (one thermometer for three devices); the frequency of the cause times the probabilities of failure on demand, first on the UK regulator's worked tank overfill and then on seven ladders of the reactor; a trip that sleeps, its test interval, two trips with a common cause and the safety integrity levels; and why the relief valve is last.  Ten worked examples, four problems with solutions and a quiz of seven.  All frequencies are declared.",
    theory: "sec:layers-of-protection",
    fedBy: "gui/src/ui/methods/layersOfProtectionTable.json (bin/curate/c1062_layers_rows.py: runs of copies of batch26_cooling_failure, batch27_semibatch_dosing, bubble01_reaction_mass_boiling_point and ctrl25_tank_imposed_outflow_step)",
  },
  //  COMMISSIONED 2026-10-11 (DEV.md 4c C61): "E depois outro sobre design
  //  de sistemas para lidar com a sobre pressão".  A CONSTRUCTION beside the
  //  C60 page: the reader drives the sizing on fluid properties two
  //  propertyPoint witnesses compute in the browser (relief01, the ammonia
  //  loop gas; relief02, an acetone drum in a fire).  The sizing arithmetic
  //  is the page's own (overpressure.ts); since C62 the engine's
  //  `reliefValve` sizer carries the same equations, held to them by
  //  check_relief_valve.
  //  `theory` is the SRK chapter, because the Theory Guide has no relief
  //  chapter and the Z the gas equation needs is the SRK vapour root; the
  //  Design Guide's relief chapter is deep-linked from the page itself.
  //  First version, for Vitor's review.
  {
    id: "overpressure", level: "core", blurb: "Relief scenarios, pressure levels and sizing of gas, liquid and fire devices.",
    label: "Designing for overpressure: scenarios, devices and relief sizing",
    discipline: "Process safety", kind: "construction",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Why a relief device is sized for the credible cause "
      + "(blocked outlet, external fire, cooling or reflux failure, runaway, "
      + "tube rupture, thermal expansion) that needs the largest required "
      + "relief area, not the largest flow; operating, design pressure, "
      + "MAWP and set pressure kept apart, and the allowed accumulation; the "
      + "devices and the back pressure behind them; the published gas, liquid "
      + "and fire-case equations worked on fluid properties the engine "
      + "computes, and where the liquid one stops holding -- an acetone drum "
      + "in a fire, and an ammonia loop whose 50 bar version, on the same "
      + "loop circulation, needs a relief valve about four and a "
      + "half times larger in the sizing arithmetic (about 1.7 from the larger flow and 3 from the lower pressure) (a comparison under one "
      + "teaching hypothesis, not of two real relief systems) -- where the "
      + "relief goes after the valve, and why a runaway vent is often "
      + "two-phase and, under a restricted energy estimate, must pass more "
      + "mass.",
    theory: "ch:cubic-eos",
  },
  //  COMMISSIONED 2026-10-17 (DEV.md 4c C83): "Faz essa EduTool da radiacao
  //  do incendio de poca, se achares importante" -- where a separation
  //  table's numbers come from, the risk-based half of the C75 prescriptive
  //  layout.  A CONSTRUCTION with no engine run: every substance property is
  //  read from the catalogue record the engine reads, and the fire is the
  //  page's own arithmetic (poolFire.ts) on published correlations, each
  //  with its source and licence status on the page.  ON THIS SHELF and not
  //  on "Process design & economics" beside the layout page: the question is
  //  what a fire does to the people and equipment around it.  `theory` is
  //  the integral-properties section, where the formation enthalpy and the
  //  Watson latent heat the heat of combustion is built from are derived;
  //  the Theory Guide has no fire chapter.  First version, for Vitor's
  //  review.
  {
    id: "pool-fire", level: "core", blurb: "Radiant flux of a pool fire and the distance to each threshold.",
    label: "Pool-fire radiation and the distance it sets",
    discipline: "Process safety", kind: "construction",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "How far a pool fire's radiation reaches, evaluated from the fuel upward: heat of combustion from the catalogue's formation enthalpies, the Burgess burning rate calibrated on one NIST measurement and checked on another, flame height by Thomas and by Heskestad against measured heights, emissive power by energy balance and by Mudan and Croce, the point-source and solid-flame receiver models with their far-field limit, and the still-air distance to four published thresholds, each with the exposure its source states, beside the separation a layout case declares. A consequence for one scenario, not a siting distance. No engine run.",
    theory: "ch:integrals",
  },
  //  COMMISSIONED 2026-11-08 (DEV.md 4c C247, Vitor: the design of chimneys,
  //  Gaussian equations with dispersion coefficients and the famous tables as
  //  a function of the weather, day or night).  A CONSTRUCTION whose
  //  arithmetic is the PAGE's (stackDispersionMath.ts, the pool-fire
  //  precedent): the engine has no dispersion model and no stack as a sized
  //  item, so its half READS the flueGas stream of a Gibbs reactor and only
  //  converts units.  On the Process-safety shelf beside the pool fire: what
  //  a plant sends to its neighbours.  Which coefficients were read and which
  //  were not is stated on the page itself.
  {
    id: "stack-dispersion", level: "core", blurb: "Least stack height that keeps the ground concentration under a limit.",
    label: "Stack height: Gaussian plume dispersion",
    discipline: "Process safety", kind: "construction",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    theory: "ch:stack-dispersion",
    teaches: "The height of a stack for a declared ground-level limit: the Gaussian plume with the ground's image source, Pasquill's six stability classes from Turner's key, Briggs' spread fits for open country and town, Briggs' buoyant plume rise, the ground-level maximum and where it falls, and the least stack height beside the good-engineering-practice height against building downwash. Four live figures and seven worked examples; the last reads the flue gas of a Gibbs reactor from an engine run. The sources list states which coefficients were read.",
  },
  //  COMMISSIONED 2026-10-21 (DEV.md 4c C136): "Regista isto para fazer no
  //  Sabado porque e muito importante" -- secondary containment, the bund a
  //  plant needs for the day the primary containment fails.  A CONSTRUCTION
  //  with no engine run: the capacity arithmetic is bund.ts, whose engine
  //  half is the twin of src/postProcessing/layout/BundArithmetic.H and is
  //  held to it by check_bund_arithmetic (the C62 relief-valve precedent).
  //  ON THIS SHELF beside the pool fire: the question is what happens when
  //  something goes wrong; the plant-layout page, where a bund is declared,
  //  is linked from it.  `theory` is the vessel-sizing section for the
  //  plant-layout page's reason: a tank's D and H -- what it displaces in a
  //  bund -- are what that section derives, and the Theory Guide has no
  //  containment chapter (the Design Guide's section is linked from the
  //  page).  First version, for Vitor's review.
  {
    id: "bund", level: "core", blurb: "Geometric, net and useful capacity of a bund, and four failure scenarios.",
    label: "Secondary containment: designing a bund",
    discipline: "Process safety", kind: "construction",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "Secondary containment as a passive barrier among the layers of protection; the volume balance of a spill (tank, bund, over the wall, drain); geometric, net and useful capacity with displacement, floor slope, freeboard and rain; the 110 % / 25 % rule as an example traced to HSE guidance; the level a spill reaches; rupture, leak, rain first and an open drain integrated in time; wall load; and a worked example on three tanks of 20, 15 and 10 m3. The arithmetic is the chapter's own, the twin of the engine's BundArithmetic.H.",
    theory: "ch:size-vessel",
  },
  //  COMMISSIONED 2026-10-17 (DEV.md 4c C75, slice 2): "Podes fazer um
  //  EduTool com isso, criar esse dicionario e criar uma tool para gerar o
  //  layout 3D?", the outline approved the same day with the prevailing wind
  //  and the ATEX zones added.  A CONSTRUCTION: the reader moves items on the
  //  ammonia loop's declared plot plan and the engine re-checks it in the
  //  browser.  ON THIS SHELF and not on "Process safety": a plot plan is a
  //  design deliverable, and two of the three things it decides (pipe and
  //  access) are not safety questions; the page links the safety shelf for
  //  the third.  `theory` is the vessel-sizing section because the Theory
  //  Guide has no layout chapter, and a vessel's D and H -- the footprint the
  //  layout reads -- are what that section derives.
  {
    id: "plant-layout", level: "core", blurb: "Separation, wind and zone checks and pipe lengths of a plot plan.",
    label: "Plant layout: where each item stands, and why",
    discipline: "Process design & economics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The plot plan as three quantities (safety distance, pipe length, access): item extents from the sizer, separation edge to edge or center to center and its keying on kinds of equipment, why no spacing table is shipped, the draft arrangement, the downwind sector and zone-envelope checks on declared sources, and routed pipe lengths and plot area, each computed on the ammonia loop's declared plan by the engine in the browser and set beside the chapter's own arithmetic.",
    theory: "ch:size-vessel",
  },
  //  COMMISSIONED 2026-10-19 (DEV.md 4c C101): "Sera que podes fazer um
  //  EduTool sobre este layout de processos farmaceuticos?", the eight-part
  //  scope approved the same day ("Avanca como achares melhor").  A
  //  CONSTRUCTION, beside plant-layout and linked both ways: the plot plan is
  //  the site OUTSIDE a building, this is the GMP interior INSIDE one, and the
  //  reader changes one declaration of a teaching building at a time while
  //  the engine re-checks it in the browser.  `theory` is the vessel-sizing
  //  section for the same reason as plant-layout's: the Theory Guide has no
  //  layout chapter (the Design Guide's GMP section is the prose home, and it
  //  names this tool).
  {
    id: "gmp-layout", level: "core", blurb: "Rooms, cleanliness grades, pressures and routes of a tablet plant building.",
    label: "The GMP interior of a tablet plant: rooms, air and the ways through them",
    discipline: "Process design & economics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A pharmaceutical plant laid out inside a building: cleanliness grades as this example declares its oral-solid-dose rooms, the pressure cascade, cascade, bubble and sink airlocks, gowning, containment of a potent ingredient and one-way personnel, material and waste flows; the solvent suite as a declared ATEX zone and escape as reachability, each worked on a teaching building the engine checks in the browser beside the chapter's own arithmetic. Air changes, doors and travel distances are outside the check.",
    theory: "ch:size-vessel",
  },
  //  COMMISSIONED 2026-10-17 (DEV.md 4c C84): "Temos algum EduTools sobre
  //  materiais selantes de bombas vedantes etc? ... sem aço carbono não havia
  //  engenharia química ... uma forma pareto de explicar quais os materiais
  //  mais usados ... e como se escolhem.  Uma secção de metalurgia seria
  //  importante".  A NOTES page in six parts with ONE bench: a corpus case's
  //  vessel re-sized and re-priced by the engine in the browser for every
  //  construction-material record.  ON THIS SHELF, not on "Process safety"
  //  and not on a new one: what a material decides first is the wall and the
  //  price of an item, which is what this shelf is about, and its safety
  //  content (cracking, hydrogen attack) is part of how a design chooses; a
  //  "Materials" shelf would hold one tool, and a discipline label with one
  //  tenant is what the shelf rule forbids.  `theory` is the vessel-sizing
  //  section, where the wall the bench changes is derived.
  {
    id: "materials", level: "core", blurb: "Materials of construction, seals and gaskets: wall and cost in each material.",
    label: "Materials of construction, seals and gaskets",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The wall of a vessel and its bare-module cost as functions of the material (allowable stress, material factor, pressure factor), run by the engine on one vessel in every material record; the families of materials in the order of use; metallurgy (crystal structure, iron-carbon diagram, ductile-brittle transition, creep, welding, sensitization); corrosion allowance, cracking mechanisms, hydrogen attack and ammonia cracking; gaskets, seals and elastomers.",
    theory: "ch:size-vessel",
  },
  //  Route screening (C24, 2026-09-29): three known routes to methanol
  //  through the paper filters, cheapest first -- margin, atom economy,
  //  equilibrium, heat, selectivity, SELECT -- with kinetics last.
  //  MOVED to this shelf from "Reaction engineering" (2026-10-10, owner-
  //  delegated, after C58): the page's first and deciding filter is the
  //  stoichiometric gross margin per route -- Douglas' first economic
  //  potential -- and choosing among routes on paper before any rate law is
  //  FEL-1 screening, the stage the Front-End Loading page above names it
  //  under.  Its reaction-engineering filters (equilibrium, heat,
  //  selectivity) are the content of that screening, not its question.
  {
    id: "route-screening", level: "core", blurb: "Screening routes to a product, cheapest filter first.",
    label: "Screening routes to a product (methanol)",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The order of the filters that remove a route to a product before any rate is measured: stoichiometric gross margin, atom economy, equilibrium conversion at the catalyst's temperature, heat of reaction, composition at the Gibbs minimum over every species; the criteria that need no rate constant; and kinetics last. Applied to three routes to methanol, where direct oxidation of methane passes the first four and fails the fifth.",
    theory: "ch:gibbs-reactor",
  },
  //  COMMISSIONED 2026-10-24 (DEV.md 4c C143), revised the same day on an
  //  external review relayed by Vitor.  A NOTES page built from one research
  //  record (docs/design/the-sines-pta-plant-appraisal-and-project-risk.md):
  //  every fact with its primary public source and page, every number
  //  labelled documented / attributed / own calculation / assumption, and
  //  information available at the decision told apart from what came later.
  //  ONE interactive, a simplified pre-tax, unfinanced DCF the student moves,
  //  marked beside its results as an illustrative teaching scenario.
  //  `theory` is the discounted-cash-flow section, the appraisal the page
  //  uses.
  {
    id: "sines-pta", level: "core", blurb: "Appraisal of a commodity plant: spread, offtake, NPV and break-even.",
    label: "Economic appraisal and project risk: lessons from the Sines PTA plant",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The spread over the feedstock as the margin of a commodity plant; a capital cost stated with different perimeters; the merchant share of an offtake contract whose 450 kt/yr is a maximum; a simplified pre-tax, unfinanced discounted cash flow with its break-even spread, a tornado and downside cases, set beside the engine's own NPV line in the selling price on a bundled case; the risks a lender's risk department recorded, each read as risk identified, condition recommended, decision recorded and later outcome; ten loss and price figures, each defined, that overlap and are not added; and a conclusion of seven questions to ask of a project before signing, each stated as an action and linked to the section that answers it. The case is told first: what was decided, on which numbers, what went wrong and what was on record. Read from public documents; an illustrative teaching scenario, not the business plan.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-10-24 (DEV.md 4c C140), with two addenda and two
  //  worked cases from Vitor; dispatched 2026-10-26.  A NOTES page on law and
  //  history: every legal statement carries the article it was read against
  //  (ipStrategyLesson.ts IP_SOURCES), every company outside a cited decision
  //  is fictitious, and the page says it is not legal advice.  On this shelf
  //  because whether to patent, keep secret or publish is a design-stage
  //  decision with a price, beside Front-End Loading and the Sines appraisal.
  //  `theory` is the discounted-cash-flow chapter, the nearest the Theory
  //  Guide comes: it has no chapter on intellectual property, and an
  //  exclusive period or a licence enters a project only through the
  //  appraisal.
  {
    id: "ip-strategy", level: "intro", blurb: "Patent, trade secret and filing timing: criteria, cases and legal limits.",
    label: "Intellectual property as competitive strategy",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "Patent or trade secret as a decision by five criteria: reverse engineering, detectability, useful life against the 20-year term, filing and enforcement cost, staff turnover. The filing clock (priority year, 18-month publication, PCT 30 months) and the period of exclusion it leaves. IP as a weapon and its counter-moves, the Unified Patent Court, employee inventions, unlawful conduct. Cases from insufficiency of disclosure and Whittle's turbojet to the reverse-osmosis membrane patents. Not legal advice.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-10-31 (DEV.md 4c C191 A); the graph it draws is the
  //  curated record data/standards/routes/ (docs/design/the-tree-of-
  //  chemistry-is-a-record.md), the architect's message is in its README.
  //  A NOTES page; since C535 one engine run (a conversion reactor on CO2 + 3 H2)
  //  sits beside the records.  The numbers are stoichiometric
  //  arithmetic over the records (origin `page`), every yield band is the
  //  curator's estimate (`assumption`, drawn as one, with its reason) and
  //  the IEA volumes and ammonia intensities are `reference`.
  //  ON THIS SHELF because choosing the chemistry route to a product is the
  //  first design decision, beside route screening (which filters the routes
  //  to one product) and Front-End Loading (which stages what follows); no
  //  other shelf is about the chemical industry as a whole.  `theory` is the
  //  balances chapter: the page's one equation is the element balance and
  //  the mass arithmetic built on it.
  {
    id: "tree-of-chemistry", level: "intro", blurb: "Commodity chemicals as one graph of routes from eleven roots.",
    label: "The tree of chemistry: a hundred products, eleven roots",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Commodity chemicals as one directed graph of balanced routes from seven organic and four inorganic roots: the mass of each raw material behind a kilogram of product as a band (stoichiometric floor over the curator's yield), forced co-products from the equation, hydrogen per carbon atom derived from the stoichiometry, a filter by reaction family that shows what its routes share and the heat of each, and the finding that the transition replaces the roots, not the leaves; one engine run (a conversion reactor on CO2 + 3 H2) sets the stoichiometry beside the records. Every yield band is the curator's estimate and is drawn as one.",
    theory: "ch:balances",
  },
  //  COMMISSIONED 2026-11-02 (DEV.md 4c C195, the architect's scope after
  //  Vitor: in the pharmaceutical industry the market is "muito influenciado
  //  pelas patentes e pelos genericos").  A NOTES page; since C535 the engine's
  //  appraisal of a plant with a ramp-up sits beside the market arithmetic:
  //  the volume and price per year are arithmetic on curves the student
  //  declares and can edit (origin `page`); the points a published study
  //  states (FDA 2019; EC 2009) are `reference` and every other point is
  //  `assumption`, each with its reason (docs/design/patent-expiry-and-
  //  generic-entry.md).  NOT a freedom-to-operate analysis, said first.
  //  ON THIS SHELF because it sits upstream of the plant's economics: what
  //  `rampUp` and the one `price` of the case should be.  `theory` is the
  //  discounted-cash-flow chapter, whose present value the page uses.
  {
    id: "patent-expiry", level: "intro", blurb: "Price erosion, generic volume and the economics of an expiring patent.",
    label: "Patent expiry and generic entry",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Patent expiry and generic entry: the generic price ratio against the number of producers or time, the generic share and the newcomer's volume, revenue and its present value at the launch and at first entry, and the rampUp list and single price the case's economics reads, set beside the engine's appraisal of a plant with a ramp-up. Curve points are marked stated or assumed. Not a freedom-to-operate analysis.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-11-02 (DEV.md 4c C210, synthesis items E7 and E8 of
  //  docs/reviews/2026-11-02-pif-reports-synthesis.md).  Two NOTES pages for
  //  the pharmaceutical-plant project groups, no engine run, beside
  //  `patent-expiry`: the arithmetic of the economics chapter and the
  //  demand forecast upstream of it.
  {
    id: "economics-errors", level: "core", blurb: "Eight recurring economics errors against the engine's cash flow of a plant.",
    label: "Errors in the economics of a plant",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Eight errors that recur in a plant-design economics chapter, each as the wrong and the right calculation on the same inputs: a quantity sold above the production, a break-even on another revenue than the NPV's, tax charged on sales, a royalty outside its patent window, a working capital chosen for its result, a discount rate read as the cause of an IRR, a utility bill in the wrong unit, and a cost per square meter without a declaration. Each is set beside the engine's own printed numbers for a spray-drying plant (cash flow, break-evens with the price put back, tax of the first year, royalty, working capital, IRR, building by room grade), with editable illustrations, and with what the engine refuses, announces or leaves unchecked.",
    theory: "ch:economics",
  },
  {
    id: "demand-forecast", level: "core", blurb: "Three demand forecasts on one history, set beside two engine runs.",
    label: "Demand forecast for a drug product",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Three forecasts of the yearly volume of a drug product on one history, each with its assumption: a least-squares trend with its prediction interval, a count of doses from the patients and a logistic share of the market. The units of the series are checked, the capacity factor is tabulated as an assumption beside the sold quantity and the market, and the volume is turned into the production fractions (rampUp) and the design production that the economics of a case reads. Two engine runs show what the engine does with them: the cash flow of the ammonia plant at its declared ramp-up (revenue proportional to the fraction, the cost of manufacture linear in it) and the batch plan of the tablet plant for the design production (whole lots, train occupancy, the revenue at the declared price).",
    theory: "ch:economics",
  },
  {
    id: "plant-cost", level: "core", blurb: "Fixed capital from purchased cost: size, index, bare-module, Lang, loan.",
    label: "Capital cost of a plant",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Purchased cost as a function of size, the cost index, the bare-module chain and the fixed capital as Choupo evaluates them from its own sized and costed ammonia loop (live engine run); Lang's multiplier and the multiplier the engine's route implies; the factored estimate; working capital by three rules; and the loan with interest during construction beside the engine's financing table.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-11-03 (DEV.md 4c C212, item B): the economic
  //  evaluation of a plant, for chemical engineering with a pharmaceutical
  //  plant as one example.  A NOTES page, no engine run, beside
  //  `economics-errors`.
  {
    id: "plant-running-cost", level: "core", blurb: "Cost of manufacture, cash flow, NPV, payback and break-even of a plant.",
    label: "Operating cost, cash flow and break-even of a plant",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "The cost of manufacture itemized and in the engine's three terms; the crew from shifts and hours; straight-line depreciation and asset classes; the cash flow with construction years, ramp-up, start-up cost and a loan; NPV, IRR and paybacks; the operating, NPV and price break-evens; one-at-a-time sensitivity and the price elasticity; price levels, currency and market arithmetic. Two bundled cases run in the browser and the engine's printed terms are set beside the chapter's relations.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-11-03 (DEV.md 4c C212, the market side): where to
  //  build, which route, and what the product sells for at the plant gate.
  //  A NOTES page, no engine run; ships no weight, margin or tax rate.
  {
    id: "site-process-price", level: "core", blurb: "Site ranking, patent mass basis and the margin chain to shelf price.",
    label: "Where to build it, what to make, and what it sells for",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The market-side decisions that precede the cost chapters: the weighted score of a site and the crossing weight at which the ranking changes; a method for reading patents for a route; the process mass intensity, E-factor, yield, cycle time and scale factor of a patent example, set beside the mass balance and batch plan of an engine run of a tablet plant; and the margin chain between the shelf price and the ex-factory price, evaluated downward and upward on declared stages, beside the engine's declared price. No weight, margin or tax rate is shipped as a fact.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-11-08 (DEV.md 4c C249 c, Vitor: "esquemas visuais
  //  com graficos manobraveis"): how a multi-product plant is organised and
  //  where a continuous machine sits in a lot regime, with the Gantt chart
  //  LIVE.  TWO HALVES, said on the page: a toy recomputed in TypeScript
  //  (held by a test to what the engine published for two cases) and the
  //  engine's own published plans drawn with the same bars.
  {
    id: "campaign-plan", level: "core", blurb: "Lots, limiting cycle time, campaigns and yearly hours of a batch plant.",
    label: "Batch plant organization: lots, campaigns and the Gantt chart",
    discipline: "Process design & economics", kind: "construction",
    status: "live",
    theory: "sec:campaign-ledger",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Organization of a batch plant: the stages of a train, the lot and the number of lots, the cycle and limiting cycle time of a stage, units in and out of phase, campaigns and changeovers against the year's available hours, a continuous spray dryer inside a lot regime, and the order of several products with directional cleans. The chapter derives the limiting cycle time, the campaign span and the order independence, and reads the plans that the engine published for an apalutamide and a donepezil plant, in eight worked examples.",
  },
  //  WHICH SOLVENT, OR WHICH SOLVENT MIXTURE (2026-10-21, DEV.md 4c C128,
  //  Vitor: the student PREDICTS the best composition before the curve is
  //  revealed, then sees the measurements; synthetic -> real -> experiment).
  //  A SELECTION by the registry's own criterion: the page helps a reader
  //  choose between solvents and blends, each defensible; the curve it draws
  //  is the engine's, not a construction the reader performs.  On the
  //  Thermodynamics shelf because a cohesive-energy density is what the
  //  three parameters are, beside the Hildebrand lesson.  `theory` is the
  //  Theory Guide subsection written for it.
  {
    id: "solvent-mixture", level: "core", blurb: "Hansen distance of solvents and blends from a solute.",
    label: "Choosing a solvent, or a solvent mixture",
    discipline: "Thermodynamics", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Hansen parameters and the reference temperature of a placement; the distance and the relative energy difference to the sphere of a solute; the volume-fraction mixture rule, derived within regular-solution theory; the conversion of a declared basis to volume fractions; the Teas fractions; the phase check that declines to average a pair the activity model finds two-phase; the comparison with Hansen's observed dissolution ratings.",
    theory: "ch:hansen-mixture",
  },
  //  C766 (2026-12-19): the sibling's question asked the other way round --
  //  one solute against EVERY catalogue solvent and the best blends of two and
  //  three, by the engine's `solventScreen` operation run in the browser.
  {
    id: "solvent-screen", level: "core", blurb: "Every catalogue solvent and its blends, ranked for one solute.",
    label: "Every solvent in the catalogue",
    discipline: "Thermodynamics", kind: "selection", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The Hansen distance and the relative energy difference of every solvent of the catalogue against one solute; the ranked list and the count inside the sphere; the best blends of two and of three by the volume-fraction rule; the radius a solute without a measured one has to be given; why a blend not tested for one liquid is a candidate and not a recipe.",
    theory: "sec:hansen-screen",
  },
  //  COMMISSIONED 2026-11-24 (DEV.md 4c C503), from a reading of a practitioner's
  //  design book: a calculation gives a minimum specification and a purchase
  //  gives a size.  The exchanger is the engine's (a declared design margin and
  //  a declared stock list in the shell-and-tube sizer, three areas side by
  //  side, the cost on the bought one); the pipe's next nominal size and the
  //  compressor driver's margin are read from the engine's line list and
  //  sizer.  The minimum pipe bore, the rating at the student's margin and the
  //  cover test are the page's arithmetic and say so.
  {
    id: "calculated-to-bought", level: "core", blurb: "Margin and stock between a calculated size and a bought one.",
    label: "From the calculated to the bought",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Margin and stock between the calculated and the bought size: the calculated, required and bought area of a condenser designed by the engine with a stock of tube lengths and shells, and the cost priced on the bought area; the margin as a decision about a named uncertainty, with the cheapest swept margin that covers it and the fall of the overall coefficient the bought bundle tolerates; the next nominal size of a pipe and the flow area it adds over the smallest bore the velocity ceiling allows; the compressor driver's margin, rating and frame.",
    theory: "sec:hx-bought",
  },
  //  COMMISSIONED 2026-11-25 (DEV.md 4c C511): a plate-and-frame press has a
  //  dead time; the average rate over a whole cycle peaks, and flatly.  The
  //  engine's own press (filter02_caco3_pressWashing) gives K_p, B, the wash
  //  and the cycle; the curve is algebra on them (filterCycle.ts) and six more
  //  engine runs of the same case sit on it.
  {
    id: "filter-press-cycle", level: "core", blurb: "Best volume per cycle of a filter press and its flat maximum.",
    label: "Cake filtration: the filter-press cycle",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Constant-pressure cake filtration: Ruth's law derived, K_p and B from the engine's own properties and set beside the printed answers of the textbook example, the cycle as filtration, washing and a dead time, and the average rate over the whole cycle, whose maximum lies where the time that grows as V squared equals the dead time. Seven worked examples on the engine's run of filter02_caco3_pressWashing, one more engine run at the best volume, the loss of rate by opening early or late, and the number of presses.",
    theory: "sec:cakeFilter-batchPress",
  },
  //  C1033 part 1 (2026-12-23, Vítor: the chapter must treat the MOMENTS of the size
  //  distribution): solubility, yield, rates, population balance, moments and their closure,
  //  on the crystalliser cases that ship; one live run (crystalliser02_msmpr, vessel volume).
  {
    id: "crystallization", level: "core", blurb: "Yield, population balance and moments of the crystal size distribution.",
    label: "Crystallization",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Crystallization from solution: solubility, supersaturation and the metastable zone; the yield as a solute balance and the choice between cooling, evaporation and an antisolvent from the slope of the solubility curve; nucleation and growth rates; the population balance of the stirred continuous crystallizer, derived, and its exponential solution read as a straight line of ln n; the moments of the size distribution (number, length, surface, volume), the mean sizes and the coefficient of variation as ratios of moments; the moment equations, why they close when growth is independent of size, which growth laws leave them open, and the solution by classes; the supersaturation from the solute balance; the residence time against mean size, yield and nucleation, with a live run of crystalliser02_msmpr. Ten worked examples, five problems with solutions and a quiz of seven.",
    theory: "ch:crystalliser",
    fedBy: "gui/src/ui/methods/crystallizationTable.json (bin/curate/c1033_crystallization_rows.py: golden rows and recorded native runs of crystalliser01 to 08 and batch05), and one live run of crystalliser02_msmpr",
  },
  //  C1033 part 3 (2026-12-23): the size distribution, the mill as a balance over the size classes, the screen's partition
  //  curve and the closed circuit, on native runs of the solids cases (bin/curate/c1033_milling_runs.py).
  {
    id: "particle-size-milling", level: "core", blurb: "Size distributions, breakage in a mill, screens and the closed circuit.",
    label: "Particle size, milling and screening",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "Particle size and its reduction: the equivalent diameters of an irregular particle, the size distribution by class and cumulative, d10, d50, d80 and the mean surface size d32 as a ratio of moments, the specific surface; breakage as a balance over the size classes (selection and breakage functions), the grinding extent with and without mixing, the specific energy beside Bond's law; the partition curve of a screen with its cut size and bypass; and the closed grinding circuit with its circulating load, set beside one pass of the same mill to the same d80. One knob runs the two mills of mill02_bond_crosscheck; four worked problems and a quiz of seven.",
    theory: "sec:size-grid",
  },
  //  C1033 part 4 (2026-12-23): Stokes' velocity, the batch settling test, the thickener, the centrifuges by Sigma and the
  //  hydrocyclone, on native runs of the solids cases (bin/curate/c1033_separation_runs.py).
  {
    id: "solid-liquid-separation", level: "core", blurb: "Thickener area, centrifuge cut size and the hydrocyclone.",
    label: "Settling, thickening and centrifuging",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Separation of a solid from a liquid by the difference of density: Stokes' law and the size at which it ends; hindered settling and the batch settling test read by its tangents; the area of a thickener by Coe and Clevenger and by Talmage and Fitch on the same test; the acceleration, the residence time and the cut size of a tubular bowl; the Sigma factor and what a disc stack adds to it; the partition curve, the cut size and the water split of a hydrocyclone beside its measured points; and the machines set side by side by cut size against flow. One knob runs thickener01_settlingTest_talmageFitch at another underflow concentration; four worked problems and a quiz of seven.",
    theory: "sec:solidliquid",
  },
  //  C1033 part 2 (2026-12-23): gas cyclones, on native runs of the gas-solid cases (bin/curate/c1033_cyclone_runs.py).
  {
    id: "cyclones", level: "core", blurb: "Cut size, grade efficiency and pressure drop of gas cyclones.",
    label: "Cyclones for removing dust from a gas",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Cyclones for a dusty gas: the double spiral and the seven lengths of the standard design; Lapple's cut size derived from the drift of a particle across the layer of gas; the grade efficiency of one cyclone by five models on one graph; the overall efficiency as a sum over the size classes, on two dusts; the effect of the dust loading above the limit loading; the pressure drop in inlet velocity heads and the fan power; cut size against pressure drop for one, four and sixteen cyclones in parallel; and the cyclone in front of a bag filter, by dust load and by emission. One knob runs cyclone01_dust_removal at another body diameter; four worked problems and a quiz of seven.",
    theory: "sec:cyclone",
  },
  //  COMMISSIONED 2026-11-25 (DEV.md 4c C506, the page of its engine half): an
  //  all-vapour inlet to the `pipe` unit is a compressible isothermal gas line.
  //  The page is the engine's own equations (Pipe::solveGasLine) at the inputs
  //  of tutorials/steady/hydraulics/pipe09_isothermal_gas_line, held to its
  //  golden by gasLine.test.ts.  On the pump and pipe shelf.
  {
    id: "gas-line", level: "core", blurb: "Pressure drop, choking and the longest line of a gas pipe.",
    label: "Compressible flow of a gas in a pipe",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Compressible flow of a gas in a pipe of constant area: the isothermal equation as the engine's pipe evaluates it, the Darcy friction factor at a Reynolds number that is the same at every section, the mean-density (incompressible) formula and its error, the isothermal Mach number, the choking pressure and the longest line a flow can use, and the adiabatic line of a perfect gas beside it (the page's arithmetic; the engine's line is isothermal).  Two controls (flow and length); numbers equal to the recorded run of pipe09_isothermal_gas_line at the case's own flow and length.",
    theory: "sec:pipe-gasline",
  },
  //  COMMISSIONED 2026-12-09 (BACKLOG C673, Vítor: "nunca percebi nada disso"): the
  //  nozzle and the ejector, in the order he set (three ideas, the derivation, worked
  //  examples, problems on paper, then the interactive part and the practical notes).
  //  The engine supplies the ideal-gas heat capacity of the gas (a live propertyScan1D, a
  //  recorded propertyPoint as fallback) and every flow relation is the page's arithmetic
  //  (lavalNozzle.ts).  The engine has no nozzle unit; its ejector unit (C777) stands beside
  //  the page's perfect-gas ejector in one table of stored results (ejectorUnit.ts).
  //  C674 (2026-12-12): the DOOR of Pressure and flow.  The family opened on the centrifugal pump
  //  (a machine and a graphical intersection); this chapter starts at the line: the
  //  mechanical-energy balance between two sections, Darcy-Weisbach, the friction factor the
  //  engine's pipe evaluates, fittings, gravity flow between two reservoirs, and the later
  //  chapters as particular cases.  Its worked example is a live run of
  //  steady/hydraulics/pipe01_water_line; the gravity flow and the problems are the page's.
  {
    id: "flow-in-a-line", level: "core", blurb: "Mechanical-energy balance of a line, friction factor, fittings, gravity flow.",
    label: "Flow of a fluid in a line",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The mechanical-energy balance of a fluid between two sections of a line (pressure, elevation, velocity, friction loss, shaft work), for a liquid and for a gas; the Darcy-Weisbach friction loss, the Reynolds number, the laminar friction factor 64/Re and the Churchill expression the engine's pipe evaluates, with the transition band between Reynolds numbers of 2300 and 4000; fittings and valves as loss coefficients; the flow between two open reservoirs by gravity, found by iteration; the pump, the gas line, the nozzle, the valve, the letdown and the compressor as particular cases of the balance; a shipped water line run by the engine with the balance closed term by term; three open problems (laminar, turbulent, a line that requires a pump) with worked solutions.",
    theory: "sec:flow-in-a-line",
  },
  {
    id: "laval-nozzle", level: "core", blurb: "Area-velocity relation, the Laval nozzle at a back pressure, the steam ejector.",
    label: "Compressible flow in a nozzle and the steam ejector",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Compressible flow of a gas through a passage of varying area: the stagnation enthalpy, the continuity equation and the speed of sound, the area-velocity relation derived line by line, isentropic flow of a perfect gas and the choked throat, the normal shock, the converging-diverging nozzle at a varying back pressure (subsonic throughout, choked, a normal shock inside the diverging part, over- and under-expanded jets), the steam ejector on a one-dimensional model with constant-pressure mixing (entrainment ratio, critical discharge pressure), staged ejectors with and without condensers against a dry vacuum pump, and practical notes.  The heat-capacity ratio of air, steam and a flue gas is the engine's (its ideal-gas heat capacity); every flow relation is the page's arithmetic on a perfect gas.  A table sets the engine's ejector unit, whose steam condenses in the nozzle, beside the page's estimate on the same duty, and says why the unit's jet is faster.",
    theory: "sec:laval-nozzle",
  },
  //  COMMISSIONED 2026-11-25 (SESSIONS.md, the how-many-phases EduTool): at
  //  fixed T and P equilibrium is the GLOBAL minimum of G; equal fugacities are
  //  only necessary (the trivial K = 1 pair, a local split, the wrong number of
  //  phases also meet them) and Michelsen's tangent-plane test decides whether a
  //  phase is absent.  Every curve is a table of the engine's own run of
  //  tutorials/props/scan/binary04_tangent_plane_water_nbutanol (the optional
  //  `stability` block of propertyScanBinary).
  {
    id: "how-many-phases", level: "advanced", blurb: "Gibbs energy, common tangent and tangent-plane distance of a binary liquid.",
    label: "Phase stability and the tangent plane",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "Phase stability of a liquid mixture at fixed temperature and pressure: the molar Gibbs energy of mixing of water and 1-butanol on UNIQUAC, the common tangent and the lever rule, the equal-activity conditions and their trivial solution, local stability and the spinodal compositions, the tangent-plane distance, the engine's stability test as its code evaluates it (the modified distance on mole numbers, its starts, threshold and marginal band) and the engine's liquid-liquid flash (stability test, Gibbs minimization, equal-activity Newton, verification).  Every curve is the engine's run of a propertyScanBinary case; the tangents, the lever rule, the second differences and the distance for the feed of the control are the page's arithmetic.",
    theory: "sec:tangent-plane",
  },
  //  C547 (2026-11-30): the pure-fluid chapter of the Phase equilibrium family.
  //  The whole loop is the page's live algebra on the Peng-Robinson cubic with
  //  the engine's constants (gui/src/case/twoRoots.ts); the vapour-label Z along
  //  the chosen isotherm is a LIVE choupoProps scan of pure propane (2026-12-06,
  //  handbook chapter), with the recorded scan as fallback; the cubic's own
  //  saturation pressure and the pseudo-root advisory stay RECORDED, written by
  //  bin/curate/c547_two_roots_table.py.
  {
    id: "two-roots", level: "core", blurb: "Roots of a cubic equation of state: spinodals, saturation, the engine's root.",
    label: "Roots of a cubic equation of state",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "The roots of a cubic equation of state at one temperature and pressure, for propane on Peng-Robinson: the equation and its constants as the engine evaluates them, the cubic in Z, the two spinodals from beta = h(u) and the unstable interval between them, the saturation pressure of the equation as equal fugacity on the liquid and vapor roots (Maxwell's equal areas), the metastable superheated liquid and subcooled vapor, and the engine's root selection: the root of the named phase, and past that phase's spinodal its spinodal volume as an announced pseudo-root.  The loop is the page's algebra with the engine's constants; the vapor-label Z along the isotherm is the engine's run in the browser; the cubic's saturation pressure and the advisory are a recorded engine run.",
    theory: "sec:cubic-two-roots",
  },
];

/** The families, in tree order (see `treeIndex`).  Derived, never written. */
export const METHOD_FAMILIES: readonly MethodPath[] = treeIndex().families;

/** The workspace's own caption.  The URL key stays `methods` (deep-link
 *  contract); this is the word a student reads. */
export const EDUTOOLS_LABEL = "EduTools";

/** The one-paragraph blurb: what this plane is, and where the OTHER half of
 *  the material lives.  Published to the homepage's EduTools section through
 *  generated/methodTools.json (bin/curate/method_tools.mjs).
 *
 *  MADE TRUE, NOT AMBITIOUS (DEV.md 4c C112, point 15).  It used to say every
 *  tool was "constructed over curves the engine computes -- the method's
 *  answer beside the engine's".  Measured against the `origins` the pages
 *  draw: most tools do run the engine, but several run none (a closed form on
 *  the page, a cited source, a derivation with no result), and a few quote a
 *  recorded run instead of making one.  So the sentence says what is true of
 *  all of them, and points at the mark that says which is which. */
export const EDUTOOLS_BLURB =
  "Classical methods and the reasoning behind them, worked on examples.  Most "
  + "tools run Choupo's C++ engine in the browser and set the method's answer "
  + "beside the engine's; others work a closed form on the page, quote a cited "
  + "source or a recorded run, or start from declared assumptions -- and every "
  + "result says which.  Property surfaces (T-x-y, γ, Psat) live in Explore; "
  + "the split criterion: method-construction → EduTools, property-surface → "
  + "Explore.";

/** The five origin words and their meanings, re-exported so the homepage's
 *  tool list (bin/curate/method_tools.mjs imports this module) can print the
 *  legend from the same home the app's legend reads. */
export { ORIGIN_KINDS, ORIGIN_MEANING } from "./originKinds.js";

/** The Theory Guide deep link for a tool's named destination.
 *
 *  BASE-AWARE.  Every other PDF link in the GUI already builds on
 *  `import.meta.env.BASE_URL` (helpMap.helpUrl, modelDocs, the Help menu);
 *  this one used to hardcode a leading "/", so under a deployed base (the
 *  landing serves the app at /app) it pointed outside the app and 404'd —
 *  which a browser answers by downloading or erroring, never by jumping to a
 *  section. */
export const theoryUrl = (dest: string): string =>
  guideUrl("theoryGuide", dest);

/** OLD TOOL ADDRESSES (C535).  A tool renamed by the quantity or decision it
 *  teaches keeps its old id here, so a bookmark, a citation or a printed link
 *  `?tool=<old id>` still opens the tool.  old id -> current id; an old id
 *  never shadows a live one (tests/toolAliases.test.ts). */
export const TOOL_ALIASES: Readonly<Record<string, string>> = {
  "which-towel-dries-first": "equilibrium-moisture",
  "why-did-it-not-dry": "dryer-diagnosis",
  "distillation-not-the-villain": "column-exergy-heat-pump",
  //  2026-12-23 (C1047): the chapter on Bromley and Meissner was withdrawn; its reader lands on the comparison of models.
  "electrolyte-engineering": "electrolyte-side-by-side",
};

/** The current id for an address's tool id (itself when it is not an alias). */
export function resolveToolId(
  id: string | null,
  aliases: Readonly<Record<string, string>> = TOOL_ALIASES,
): string | null {
  if (id === null) return null;
  return Object.prototype.hasOwnProperty.call(aliases, id) ? aliases[id]! : id;
}

/** Boot tool from the URL: `?workspace=methods&tool=<id>` (the contract), or
 *  the legacy Explorer deep-link `?explore=mccabe` WITHOUT a `&key=` stash
 *  (with a key it is the analyzer pop-out tab, which AppShell routes first). */
export function bootTool(): MethodToolId | null {
  if (typeof window !== "undefined") {
    const q = new URLSearchParams(window.location.search);
    if (q.get("explore") === "mccabe" && !q.has("key")) return "mccabe";
    const t = resolveToolId(q.get("tool"));
    if (METHOD_TOOLS.some((m) => m.id === t && m.status === "live"))
      return t as MethodToolId;
    // `&path=<id>` without a tool opens that sequence's first step.
    const p = pathById(q.get("path"));
    if (p) return p.steps[0]!.tool;
    // `&family=<id>` and `&node=<id>` open that node's entry chapter, for ANY
    // node of the curricular tree; an unknown id falls back to the home.
    const n = nodeEntryTool(q.get("family") ?? q.get("node"));
    if (n) return n;
  }
  // No tool named: the workspace opens on its HOME (DEV.md 4c C251), not on
  // whichever tool happened to be first.
  return null;
}

/** Boot chapter from the URL: `&step=<chapter key>` (DEV.md 4c C113), read
 *  only beside a tool the boot accepted.  The key is a chapter slug
 *  (methods/chapters.ts), `limits`, `sources`, or `limits/<slug>`. */
export function bootChapter(): string | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const step = q.get("step");
  return step && resolveToolId(q.get("tool")) === bootTool() ? step : null;
}

// ---- The selection (one home, two readers) ---------------------------------

let activeTool: MethodToolId | null = bootTool();
const listeners = new Set<() => void>();

/* THE CHAPTER REQUEST (DEV.md 4c C113).  A Find hit, a `&step=` deep link or
 * a "continue to" link asks for a tool AT a chapter.  The tool is lazy and
 * its chapters exist only once it has rendered, so the request is HELD here
 * until the chapter index (ChapterIndex.tsx) finds the heading and takes it.
 * A sequence number makes two requests for the same chapter two requests. */
let chapterRequest: { tool: MethodToolId; key: string; seq: number } | null =
  (() => { const k = bootChapter(); return k && activeTool ? { tool: activeTool, key: k, seq: 0 } : null; })();
let chapterSeq = 0;

export function getMethodChapterRequest(): typeof chapterRequest {
  return chapterRequest;
}

/** The chapter index took the request (found the heading, or gave up). */
export function clearMethodChapterRequest(seq: number): void {
  if (chapterRequest && chapterRequest.seq === seq) {
    chapterRequest = null;
    for (const fn of listeners) fn();
  }
}

/** Write the chapter the reader is now at into the address (`&step=`), or
 *  drop it -- so the URL stays a bookmark of what is on screen. */
export function setMethodChapterInUrl(key: string | null): void {
  if (typeof window === "undefined"
    || typeof window.history?.replaceState !== "function") return;
  try {
    const url = new URL(window.location.href);
    if (key) url.searchParams.set("step", key);
    else url.searchParams.delete("step");
    window.history.replaceState(window.history.state, "", url.toString());
  } catch { /* opaque URL / blocked history */ }
}

/** Open a tool AT a chapter (the Find, a deep link, a "continue to").  A new
 *  reading: the return stack of the concept links is cleared. */
export function openMethodToolAt(id: MethodToolId, chapterKey: string | null): void {
  returnStack = [];
  openKeepingReturn(id, chapterKey);
}

function openKeepingReturn(id: MethodToolId, chapterKey: string | null): void {
  activate(id);
  if (chapterKey) {
    chapterRequest = { tool: id, key: chapterKey, seq: ++chapterSeq };
    setMethodChapterInUrl(chapterKey);
    for (const fn of listeners) fn();
  }
}

// ---- The return stack of the concept links (C719 S2) -----------------------
// A jump from a concept link (or a "continue to") remembers where it left: the
// tool, the chapter in view and the scroll offsets, so the destination page can
// offer one line "Back to ...".  Module state beside `chapterRequest`, capped at
// eight; cleared by anything that is a NEW reading (the menu, the home, the
// Find: every path through `setActiveMethodTool` / `openMethodToolAt`).
// The browser's Back button is wired below (C746 = C719 S6; design D3.4).

export interface MethodReturn {
  readonly tool: MethodToolId;
  readonly toolLabel: string;
  /** The chapter key in view at the origin, or null (top of the page). */
  readonly key: string | null;
  readonly title: string;
  /** Scroll offset of the page's scroller, and where to find it again: child indices from the page root. */
  readonly scrollTop: number;
  readonly scrollerPath: readonly number[];
}

export const RETURN_STACK_CAP = 8;
let returnStack: MethodReturn[] = [];

/** Jump to a section and remember the origin. */
export function openMethodToolWithReturn(
  origin: MethodReturn, id: MethodToolId, chapterKey: string | null,
): void {
  returnStack = [...returnStack, origin].slice(-RETURN_STACK_CAP);
  openKeepingReturn(id, chapterKey);
  pushConceptEntry();
  for (const fn of listeners) fn();
}

// ---- The browser's Back button (C746 = C719 S6) ----------------------------
// A concept jump pushes ONE history entry tagged `choupoConceptJump` (with its
// depth: how many jumps deep).  The application's single `popstate` listener
// (state/store.ts) hands every event to `handleConceptPopstate` first: an entry
// tagged, or any event while a jump is outstanding, is consumed here and never
// reaches the case navigator.  The "Back to ..." line calls `requestConceptBack`,
// which asks the browser to go back, so the line and the Back button consume
// the same entry.  In an isolated tab (pop-out, embed, iframe) nothing is pushed.

export const CONCEPT_JUMP_TAG = "choupoConceptJump";
let conceptDepth = 0;
let conceptBackHook: (() => void) | null = null;

/** The page registers how to go back one origin (pop the stack, restore the scroll). */
export function setConceptBackHook(fn: (() => void) | null): void {
  conceptBackHook = fn;
}

function isolatedForHistory(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.has("case") || q.has("focus") || q.has("internals") || q.has("layout")
      || q.has("panel") || q.has("key") || (q.has("step") && q.has("id"))) return true;
    return window.self !== window.top;
  } catch { return true; }
}

function pushConceptEntry(): void {
  if (isolatedForHistory() || typeof window.history?.pushState !== "function") return;
  try {
    window.history.pushState({ [CONCEPT_JUMP_TAG]: true, depth: conceptDepth + 1 }, "");
    conceptDepth += 1;
  } catch { /* blocked history: the "Back to" line still works */ }
}

function isConceptState(state: unknown): state is { depth: number } {
  return typeof state === "object" && state !== null
    && (state as Record<string, unknown>)[CONCEPT_JUMP_TAG] === true
    && typeof (state as { depth?: unknown }).depth === "number";
}

/** The "Back to ..." line: one step back in the browser history when a jump
 *  entry is outstanding (the popstate then pops the stack); false = no entry,
 *  the caller pops the stack itself. */
export function requestConceptBack(): boolean {
  if (conceptDepth <= 0 || typeof window === "undefined"
    || typeof window.history?.back !== "function") return false;
  try { window.history.back(); return true; } catch { return false; }
}

/** First look at every popstate.  Returns true when the event belongs to a
 *  concept jump (consumed: the case navigator must not see it). */
export function handleConceptPopstate(state: unknown): boolean {
  const tagged = isConceptState(state);
  if (!tagged && conceptDepth === 0) return false;
  const dest = tagged ? state.depth : 0;
  const steps = conceptDepth - dest;
  conceptDepth = dest;
  for (let i = 0; i < steps; i++) {
    if (conceptBackHook) conceptBackHook();
    else popMethodReturn();
  }
  return true;
}

/** The origin the "Back to ..." line leads to, or null. */
export function getMethodReturn(): MethodReturn | null {
  return returnStack.length ? returnStack[returnStack.length - 1]! : null;
}

/** Take the top origin off and reopen its tool (no chapter request: the
 *  caller restores the scroll offset itself).  Returns it, or null. */
export function popMethodReturn(): MethodReturn | null {
  const r = returnStack[returnStack.length - 1];
  if (!r) return null;
  returnStack = returnStack.slice(0, -1);
  activate(r.tool);
  chapterRequest = null;
  setMethodChapterInUrl(r.key);
  for (const fn of listeners) fn();
  return r;
}

export function clearMethodReturns(): void {
  if (!returnStack.length) return;
  returnStack = [];
  for (const fn of listeners) fn();
}

export function useMethodReturn(): MethodReturn | null {
  return useSyncExternalStore(subscribe, getMethodReturn, getMethodReturn);
}

/** The pending chapter request as React state. */
export function useMethodChapterRequest(): typeof chapterRequest {
  return useSyncExternalStore(subscribe, getMethodChapterRequest, getMethodChapterRequest);
}

export function getActiveMethodTool(): MethodToolId | null {
  return activeTool;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Select a tool.  Also writes the deep link back into the URL
 *  (history.replaceState — no history spam), so the address bar stays a
 *  shareable bookmark of what is on screen; bootTool() reads it back.  The
 *  legacy `?explore=mccabe` param is dropped on the way (it would otherwise
 *  out-vote `tool=` on the next boot). */
export function setActiveMethodTool(id: MethodToolId | null): void {
  returnStack = [];
  activate(id);
}

function activate(id: MethodToolId | null): void {
  activeTool = id;
  // A plain tool switch carries no chapter: a pending request for another
  // tool is dropped, and so is a `&step=` that described the previous page.
  if (chapterRequest && chapterRequest.tool !== id) chapterRequest = null;
  if (typeof window !== "undefined"
    && typeof window.history?.replaceState === "function") {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("workspace", "methods");
      if (id) url.searchParams.set("tool", id);
      else url.searchParams.delete("tool");
      url.searchParams.delete("explore");
      url.searchParams.delete("step");
      window.history.replaceState(window.history.state, "", url.toString());
    } catch { /* opaque URL / blocked history — the selection alone is fine */ }
  }
  for (const fn of listeners) fn();
}

/** The active tool as React state, for any component that renders it (the
 *  workspace body and the top-bar dropdown's check mark). */
export function useActiveMethodTool(): MethodToolId | null {
  return useSyncExternalStore(subscribe, getActiveMethodTool, getActiveMethodTool);
}

// ---- The active path (DEV.md 4c C221) --------------------------------------
// Which pedagogical path is being walked, or none.  Module state like the
// tool, for the same reason (the path bar and the menus are siblings), and
// written to the address as `&path=<id>` so a link carries it; the STEP is
// not stored -- it is where the active tool sits in the path.

/** Boot path from the URL: `&path=<id>` of a path that exists. */
export function bootPath(): string | null {
  if (typeof window === "undefined") return null;
  const id = new URLSearchParams(window.location.search).get("path");
  return pathById(id) ? id : null;
}

let activePath: string | null = bootPath();

export function getActivePath(): string | null {
  return activePath;
}

/** Choose a path (or null to leave it).  Choosing a path whose steps do not
 *  include the open tool opens its first step; the open tool is otherwise
 *  left alone, so picking the path you are already inside moves nothing. */
export function setActivePath(id: string | null): void {
  const p = pathById(id);
  activePath = p ? p.id : null;
  if (typeof window !== "undefined"
    && typeof window.history?.replaceState === "function") {
    try {
      const url = new URL(window.location.href);
      if (activePath) url.searchParams.set("path", activePath);
      else url.searchParams.delete("path");
      window.history.replaceState(window.history.state, "", url.toString());
    } catch { /* opaque URL / blocked history */ }
  }
  if (p && (!activeTool || !p.steps.some((s) => s.tool === activeTool)))
    setActiveMethodTool(p.steps[0]!.tool);
  else for (const fn of listeners) fn();
}

/** The active path id as React state. */
export function useActivePath(): string | null {
  return useSyncExternalStore(subscribe, getActivePath, getActivePath);
}

/** The tree node the HOME shows (C674 S2): null is the index (the branches).
 *  Module state like the tool, because the menu, the home and the chapter
 *  breadcrumb are siblings.  Not written to the address: `?node=<id>` already
 *  means "open that node's entry chapter". */
let homeNode: string | null = null;
export function getEduToolsHomeNode(): string | null {
  return homeNode;
}
/** The home node as React state. */
export function useEduToolsHomeNode(): string | null {
  return useSyncExternalStore(subscribe, getEduToolsHomeNode, getEduToolsHomeNode);
}
/** Open the home AT a node (a menu item, a breadcrumb step); an unknown or
 *  unpublished id opens the index. */
export function goToEduToolsNode(id: string | null): void {
  const rec = id ? treeIndex().byId.get(id) : undefined;
  homeNode = rec && treeIndex().published(rec.node) ? rec.node.id : null;
  setActivePath(null);
  setActiveMethodTool(null);
  for (const fn of listeners) fn();
}

/** The titles from the first branch down to the node that holds a tool
 *  ("Unit operations", "Separations"): the root is not part of the path. */
export function treePathOf(tool: MethodToolId): { id: string; title: string }[] {
  const home = treeIndex().homeOf.get(tool);
  const rec = home ? treeIndex().byId.get(home.id) : undefined;
  return rec ? rec.path.slice(1).map((n) => ({ id: n.id, title: n.title })) : [];
}

/** Return to the EduTools HOME (DEV.md 4c C251): leave any guided sequence and
 *  close the open tool, so the workspace shows its home again (the index). */
export function goToEduToolsHome(): void {
  homeNode = null;
  setActivePath(null);
  setActiveMethodTool(null);
}

/** Start a guided sequence at its first step (the home's "Start" button). */
export function startGuidedSequence(id: string): void {
  const p = pathById(id);
  if (!p) return;
  setActiveMethodTool(p.steps[0]!.tool);
  setActivePath(p.id);
}

/** Open one tool from the home's shelves: no sequence is being walked. */
export function openToolFromHome(id: MethodToolId): void {
  setActivePath(null);
  setActiveMethodTool(id);
}
