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

export type MethodToolId =
  | "mccabe" | "fug" | "psychro" | "kremser" | "pinch-composite" | "entu"
  | "pump-system" | "breakthrough" | "merkel" | "rayleigh" | "levenspiel"
  | "vanheerden" | "drying" | "hunter-nash" | "column-control" | "thiele"
  | "what-is-temperature" | "flash-operating-line" | "bjerrum" | "salt-mixing"
  | "thermometer-trust" | "property-trust" | "property-data-sources"
  | "database-to-parameters" | "open-molecular-tools" | "stiff-chemistry" | "interior-point"
  | "sentence-to-decision" | "optimizers" | "why-did-it-not-dry" | "which-towel-dries-first"
  | "what-is-entropy"
  | "what-is-exergy" | "utilities-heat-quality" | "property-origins" | "four-ways-mixture"
  | "cosmo-sac-theory" | "local-composition" | "unifac-theory"
  | "pcsaft-theory" | "ponchon-savarit" | "claus-gibbs"
  | "sle-pair"
  | "sour-water" | "rules-of-thumb" | "bode"
  | "tear-streams" | "relaxation" | "wegstein" | "active-set-qp" | "lub-scaleup"
  | "linear-algebra-without-pain"
  | "batch-membrane" | "approach-to-equilibrium" | "equilibrium-landscapes"
  | "declared-pathways" | "reactor-ladder" | "route-screening"
  | "least-squares" | "element-potential" | "limiting-reactant"
  | "reaction-enthalpy" | "standard-state" | "case-assembly" | "run-log"
  | "front-end-loading" | "process-safety" | "overpressure" | "letdown"
  | "plant-layout" | "gmp-layout" | "pool-fire" | "bund" | "materials" | "syngas"
  | "correlation-simplicity" | "data-reconciliation" | "solvent-mixture"
  | "sines-pta" | "ip-strategy" | "tree-of-chemistry" | "patent-expiry"
  | "economics-errors" | "demand-forecast" | "plant-cost" | "plant-running-cost"
  | "site-process-price" | "campaign-plan" | "stack-dispersion" | "residue-curves"
  | "adsorption-isotherms" | "electrolyte-models" | "batch-adsorption" | "chromatography"
  | "operator-panels" | "fluidised-beds" | "fast-and-slow" | "equilibrium-or-rate-based"
  | "one-flux-many-units" | "compression" | "adsorbent-selection" | "dryer-selection"
  | "fault-diagnosis" | "how-do-we-know-k" | "methane-assembly" | "transfer-unit" | "loop-placement"
  | "column-design" | "column-network" | "feed-stage"
  | "fitted-model-limits"
  | "control-valve" | "compressor-choice" | "calculated-to-bought"
  | "filter-press-cycle"
  | "gas-line"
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
  "Modelling & scale-up",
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
      { tool: "fug", why: "Shortcut estimate of minimum stages, minimum reflux and the feed stage before a rigorous column." },
      { tool: "equilibrium-or-rate-based", why: "Asks whether equilibrium stages with one efficiency are enough for the column, and how wrong they can be." },
      { tool: "plant-cost", why: "Turns the sized equipment into what the plant costs to build." },
    ],
  },
  {
    id: "thermodynamics",
    title: "Thermodynamics",
    intro: "From the meaning of the degree sign to how a Gibbs reactor finds its answer.",
    steps: [
      { tool: "standard-state", why: "What the degree sign fixes, and what it leaves open." },
      { tool: "four-ways-mixture", why: "Four ways to price one mixture, ordered by what each model knew beforehand." },
      { tool: "local-composition", why: "Wilson, NRTL and UNIQUAC derived as one idea carried three distances." },
      { tool: "equilibrium-landscapes", why: "What an equilibrium can reach, read from the thermicity and the mole change." },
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
      { tool: "property-origins", why: "Measured, fitted or estimated: how an estimate is made and what it costs." },
      { tool: "property-data-sources", why: "Where a measured value is found, how it is cited, and whether it may be published." },
      { tool: "property-trust", why: "Test a record against itself before you believe it." },
      { tool: "local-composition", why: "The models whose parameters the data will fix: Wilson, NRTL, UNIQUAC." },
      { tool: "least-squares", why: "How a parameter is fitted to measurements, and what the fit can and cannot tell." },
      { tool: "database-to-parameters", why: "A ThermoML file becomes an NRTL pair: the curation pipeline's rule, run by the engine on your own file." },
      { tool: "sentence-to-decision", why: "One worked example, from a request in plain language to a decision you can defend: the data, the fit, the held-out test and the verdict in context." },
      { tool: "sle-pair", why: "Fit a pair to how much solid dissolves, and see which end of the composition range solubility fixes." },
      { tool: "salt-mixing", why: "Fit Pitzer mixing parameters to a measured two-salt solubility curve, and hold other temperatures out." },
      { tool: "four-ways-mixture", why: "What a fitted pair buys against the predictive models, graded on measured data." },
    ],
  },
  {
    id: "reaction-engineering",
    title: "Reaction engineering",
    intro: "From the heat a reaction releases to the reactor that keeps it under control.",
    steps: [
      { tool: "reaction-enthalpy", why: "The heat of reaction, and how it moves with temperature." },
      { tool: "reactor-ladder", why: "The order of questions: what the atoms allow, what thermodynamics allows, then what the rate delivers." },
      { tool: "how-do-we-know-k", why: "Where the rate constant of that last rung comes from: a decay, a straight line, an Arrhenius plot and a fall-off." },
      { tool: "methane-assembly", why: "Many rate constants at once: assemble methane combustion from the reaction library, rung by rung, against a shock-tube measurement." },
      { tool: "limiting-reactant", why: "Feed ratios and the limiting reactant once a recycle closes the loop." },
      { tool: "levenspiel", why: "Sizing: the PFR integral against the CSTR rectangle for the same conversion." },
      { tool: "approach-to-equilibrium", why: "How close a reactor can get to equilibrium, and what a Gibbs reactor assumes." },
      { tool: "declared-pathways", why: "Equilibrium over the reactions you allow, against every pathway the species permit." },
      { tool: "vanheerden", why: "The hazard: heat generated against heat removed gives three steady states and an ignition." },
    ],
  },
  {
    id: "linear-solves",
    title: "Linear solves and the bowl",
    intro: "From why every Newton step is a linear system to the bowl, the constrained bowl, the optimisers that solve it at every step, and a fit whose damping keeps it a bowl.",
    steps: [
      { tool: "linear-algebra-without-pain", why: "Elimination, LU as a receipt, pivoting, conditioning, structure, the positive-definite bowl, conjugate gradient." },
      { tool: "active-set-qp", why: "The same bowl under constraints: the inner problem of every SQP step." },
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
      { tool: "wegstein", why: "The same factor, chosen for you per variable from the last two passes, on a tear that holds a flow and a temperature." },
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
      { tool: "thiele", why: "One more instance: the pellet's interior settles on the bulk, and what is left is one number, the effectiveness factor." },
    ],
  },
];

/** FAMILIES (DEV.md 4c C535): tools that are chapters of one subject under one
 *  door.  Same shape as a path; `label` is the chapter's short name.  A tool
 *  sits in at most one family.  Pilot: drying. */
export const METHOD_FAMILIES: readonly MethodPath[] = [
  {
    id: "drying",
    title: "Drying",
    intro: "Humid gas and its chart, the moisture a solid holds in equilibrium with it, the drying curve of a batch, the selection of a dryer, and the diagnosis of one that underperforms.",
    // A handbook's order (C535 rollout, 2026-12-06): each chapter uses the quantities of the ones before it.
    steps: [
      { tool: "psychro", label: "Chart", why: "Humid-gas properties and the psychrometric chart." },
      { tool: "which-towel-dries-first", label: "Equilibrium", why: "The moisture content a solid dries toward in a given gas, and what sets it." },
      { tool: "drying", label: "Curve", why: "The drying curve of a batch: two periods, and the drying time." },
      { tool: "dryer-selection", label: "Selection", why: "Dryer types for a feed, by the handbooks' rules." },
      { tool: "why-did-it-not-dry", label: "Diagnosis", why: "Which limit holds a dryer above its specification." },
    ],
  },
  {
    id: "adsorption",
    title: "Adsorption",
    intro: "Adsorption equilibrium, batch contact in a stirred tank, the fixed bed and its breakthrough curve, scale-up by the length of unused bed, elution chromatography and the selection of an adsorbent.",
    steps: [
      { tool: "adsorption-isotherms", label: "Isotherm", why: "Equilibrium loading against concentration, and its regression on laboratory points." },
      { tool: "batch-adsorption", label: "Batch", why: "Dose, stages and uptake time of a stirred tank." },
      { tool: "breakthrough", label: "Bed", why: "Breakthrough curve, front and mass-transfer zone of a fixed bed." },
      { tool: "lub-scaleup", label: "Scale-up", why: "Plant bed length and diameter from a laboratory breakthrough curve." },
      { tool: "chromatography", label: "Chromatography", why: "Retention, plate height and resolution of an elution column." },
      { tool: "adsorbent-selection", label: "Selection", why: "Classes of adsorbent, selectivity, working capacity and regeneration." },
    ],
  },
  {
    id: "distillation",
    title: "Distillation",
    intro: "From the single flash stage that defines the basics, to the McCabe-Thiele staircase, the enthalpy diagram, the shortcut estimate, choosing a design, and judging whether equilibrium stages are enough.",
    steps: [
      { tool: "flash-operating-line", label: "Flash", why: "One equilibrium stage: the balance line meets the equilibrium curve." },
      { tool: "mccabe", label: "McCabe", why: "That stage repeated down a column as a staircase." },
      { tool: "ponchon-savarit", label: "Ponchon", why: "Drops constant molar overflow by putting enthalpy on the diagram." },
      { tool: "fug", label: "Shortcut", why: "Minimum stages and reflux before a rigorous column." },
      { tool: "column-design", label: "Choose", why: "Reflux against stages and cost for a real mixture." },
      { tool: "feed-stage", label: "Feed", why: "Which stage the feed goes on, and what the wrong stage costs in steam." },
      { tool: "equilibrium-or-rate-based", label: "Diagnose", why: "Whether equilibrium stages with one efficiency are enough." },
      { tool: "column-network", label: "Network", why: "Several columns and a recycle: from the products inwards." },
    ],
  },
  {
    //  C551 (2026-11-30): the student's path through an activity model, from
    //  what kinds exist to where a fitted one may be trusted.  The first four
    //  chapters are pages that existed; they are not yet on the family skeleton
    //  (lessonDocument.tsx).  Limits is.
    id: "mixtures",
    title: "Mixtures",
    intro: "From the kinds of model that price a liquid mixture, to the local-composition idea, a pair predicted from groups, a pair fitted to measurements, and where a fitted model stops being trustworthy.",
    steps: [
      { tool: "four-ways-mixture", label: "Models", why: "Four ways to price one mixture, by what each knew beforehand." },
      { tool: "local-composition", label: "Derive", why: "Wilson, NRTL and UNIQUAC as one idea carried three distances." },
      { tool: "unifac-theory", label: "Predict", why: "A pair nobody measured, from its groups." },
      { tool: "database-to-parameters", label: "Fit", why: "Measured data become an NRTL pair, graded." },
      { tool: "fitted-model-limits", label: "Limits", why: "Where a fitted model may be trusted, and where it stops." },
    ],
  },
  {
    id: "phase-equilibrium",
    title: "Phase equilibrium",
    intro: "From one pure fluid, whose equation of state gives a liquid root and a vapour root, to a mixture, where equal fugacities are not yet proof of the phases present.",
    steps: [
      { tool: "two-roots", label: "Roots", why: "One fluid: the loop of a cubic, its spinodals, its vapour pressure, and the root the engine takes." },
      { tool: "how-many-phases", label: "Stability", why: "A mixture: the Gibbs energy, the tangent plane, and a phase that is absent from an answer." },
    ],
  },
  {
    //  C535 (2026-12-05): one question across five pages, where a plant's heat
    //  comes from, what it is worth, how much can be recovered and where the
    //  rest goes.  what-is-exergy and merkel are on the family skeleton
    //  (lessonDocument.tsx); the other three are pages that existed.
    id: "heat",
    title: "Heat",
    intro: "The rating of a heat exchanger, the cooling tower, the exergy of heat and of streams, the utilities that supply heat and cold, and the pinch that targets the utilities of a network.",
    // A handbook's order (C535 rollout, 2026-12-06): equipment first, then the exergy the utilities and the pinch are judged by.
    steps: [
      { tool: "entu", label: "Exchanger", why: "Duty and outlet temperatures of one exchanger from its inlets, U and A; effectiveness, NTU and LMTD." },
      { tool: "merkel", label: "Tower", why: "Heat rejected by evaporation: range, approach, the wet-bulb limit and the tower characteristic KaV/L." },
      { tool: "what-is-exergy", label: "Exergy", why: "The work a stream or a heat is worth against the environment, and what an irreversibility destroys." },
      { tool: "utilities-heat-quality", label: "Utilities", why: "The heating and cooling levels, the one a duty takes, and the work each costs." },
      { tool: "pinch-composite", label: "Pinch", why: "Composite curves, the problem table and the least hot and cold utility a network can use." },
    ],
  },
  {
    //  2026-12-05 (C535, the cloud's EduTools): the five chapters are moved
    //  pages; control-valve joins when a source for the installed
    //  characteristic and the authority has been read (its lesson cites none).
    id: "pressure-and-flow",
    title: "Pressure and flow",
    intro: "The pump in its system, compressible flow in a gas line, the control valve in its line, the letdown of a large pressure, the compression of a gas and the selection of a compressor.",
    // A handbook's order (C535 rollout, 2026-12-06): liquid flow, gas flow, the valve in the line, the letdown, then the machines.
    steps: [
      { tool: "pump-system", label: "Pump", why: "System curve, pump characteristic, operating point, NPSH, and control by throttling or speed." },
      { tool: "gas-line", label: "Gas line", why: "Pressure drop of a gas line when the density changes along it, and the choking limit." },
      { tool: "control-valve", label: "Valve", why: "The valve shares the pump's pressure rise with the line: authority, installed characteristic, gain, choking." },
      { tool: "letdown", label: "Letdown", why: "Isenthalpic expansion across a valve: flashing, Joule-Thomson cooling, choked flow, cavitation, energy recovery." },
      { tool: "compression", label: "Compression", why: "Work, head and discharge temperature of a gas compressor; sections and intercooling." },
      { tool: "compressor-choice", label: "Selection", why: "The compressor type from inlet volume flow and pressure ratio, its sections, its limits and its datasheet." },
    ],
  },
  {
    //  2026-12-05 (C535, the cloud's EduTools): four moved pages.
    id: "absorption-extraction",
    title: "Absorption and extraction",
    intro: "Stagewise absorption and stripping, the height of a packed column, mass-transfer coefficients, and liquid-liquid extraction on the triangular diagram.",
    steps: [
      { tool: "kremser", label: "Stages", why: "Operating and equilibrium lines, the absorption factor and the Kremser equation for ideal stages." },
      { tool: "transfer-unit", label: "Height", why: "Height of a packed column: Z = H_OG N_OG, film heights, HETP." },
      { tool: "one-flux-many-units", label: "Coefficients", why: "Film and overall coefficients, Henry's-law forms and the enhancement factor behind H_OG." },
      { tool: "hunter-nash", label: "Extraction", why: "Three components on a triangular diagram: tie lines, the difference point and the minimum solvent ratio." },
    ],
  },
];

/** THE HOME'S ONE DOOR (C535 S5): null since C535 D1 (docs/design/c535-the-door.md
 *  section 9): the home offers no "Start from the beginning"; every page is its
 *  own card and a family member says "Part of <family>". */
export const HOME_START: MethodToolId | null = null;

export const familyById = (id: string | null | undefined): MethodPath | null =>
  METHOD_FAMILIES.find((f) => f.id === id) ?? null;

export function familyOf(tool: MethodToolId): MethodPath | null {
  return METHOD_FAMILIES.find((f) => f.steps.some((s) => s.tool === tool)) ?? null;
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
   *  the set of origins -- engine, page, reference, assumption (the four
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
  {
    //  REARCHITECTED 2026-08-29 on the owner's pedagogical ruling: one page,
    //  one durable mental model, 10-15 minutes.  The boiling-point ladder
    //  moved to `property-trust`; the gas thermometer, ITS-90's own fixed
    //  points and the Chang/epistemology material moved to the deep dive
    //  `thermometer-trust`; the Newton-iteration analogy was deleted.
    id: "what-is-temperature", level: "intro", blurb: "See what temperature really decides: the direction of heat.", label: "What is a temperature?",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "First, what a temperature IS: the property that decides the "
      + "direction of heat between two bodies in thermal contact, intensive, "
      + "and not an amount of energy; equal temperatures define thermal "
      + "equilibrium where heat can pass.  Then that a temperature reading "
      + "is the END OF A MEASUREMENT CHAIN, not a number nature printed on "
      + "the system: a thermometer measures T through a signal, a "
      + "calibration and its assumptions, and decimal places are not "
      + "uncertainty.  The entropy definition, K vs T90 and pyrometry are "
      + "an optional third part.",
    theory: "sec:its90",
  },
  {
    //  ONE page, ONE mental model (the temperature page's ruling, applied to
    //  the next hard concept): an entropy value is a LEDGER.  Built AFTER
    //  the engine trace (docs/design/entropy-glass-box-trace.md) so every
    //  ledger line cites the code computing it; the live centre runs the
    //  entropy01_air_ledger witness and RE-ADDS the engine's own published
    //  lines in front of the reader.
    id: "what-is-entropy", level: "intro", blurb: "Balance entropy on two blocks: transfer in, generation never negative.", label: "What is entropy?",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The entropy BALANCE first -- variation, transfer (with heat "
      + "or matter, never with work) and generation (never negative), worked "
      + "on two blocks exchanging heat -- then that an entropy value in a "
      + "simulator is a LEDGER: a measured third-law datum (s_298), a "
      + "temperature line (integral cp/T), a pressure line (-R ln P/P0), a "
      + "mixing line (-R sum y ln y) and a model line (s_R) -- each "
      + "computed in one named place.  The floor on the work of a complete "
      + "ideal-gas separation (T times the mixing line) with its conditions, "
      + "how an adiabatic machine GENERATES entropy (dS_gen), and which "
      + "lines cancel when two states are compared.",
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
    id: "thermometer-trust", level: "core", blurb: "Judge when a thermometer reading deserves your trust.", label: "How do we know a thermometer is right?",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "That a thermometer is never right by itself -- it is right the "
      + "way a witness is credible: agreeing with itself (Regnault's "
      + "comparability), agreeing with others (convergence), and being "
      + "cross-examined by something that does not share its errors. "
      + "The gas thermometer solved live by the engine (and why its "
      + "idealised reading is Z times T), ITS-90's own fixed points and the "
      + "instruments that DEFINE the scale (not the only ones that measure "
      + "on it), what a quoted platinum melting point is worth, and Hasok "
      + "Chang's four circles, labelled as his interpretation.",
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
    id: "property-origins", level: "core", blurb: "Trace each property value to measured, fitted or estimated.",
    label: "Where do properties come from? (estimation, Joback)",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "That every number in a component's data file has a PROVENANCE "
      + "-- measured, fitted, or estimated -- and the reflex question to ask "
      + "of each: measured by whom, fitted over what window, estimated from "
      + "which groups at what typical error.  The anatomy of a .dat file by "
      + "what CONSUMES each field, and the standing rule that estimation is "
      + "a curation-time act, never a runtime one.",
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
    id: "property-data-sources", level: "intro", blurb: "Find a property datum and decide whether it may be published.",
    label: "Where to find property data",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "Which property, which system, which conditions picks the kind "
      + "of source; a map of free sources (the ThermoML archive, the NIST "
      + "Chemistry WebBook, the IUPAC-NIST Solubility Data Series, the NASA "
      + "Glenn coefficients, the CODATA Key Values, Sander's Henry's law "
      + "compilation, the ChemSep pure-component databank, PubChem for "
      + "identity) with what each holds, how to reach and cite it and what "
      + "its licence allows; the classes that cannot enter a public project "
      + "(NonCommercial, no grant, provenance laundering); read, cite, copy "
      + "a value, redistribute as four permissions; measured, fitted and "
      + "estimated values and the held-out deviation; cite the primary, "
      + "never the compiler; a real NRTL record's provenance read line by "
      + "line; and an exercise deciding whether six data may be published.",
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
    id: "open-molecular-tools", level: "advanced", blurb: "Find the open program that answers a question about a molecule.",
    label: "From molecules to properties: the open tools",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["reference"],
    teaches: "Which open-source program answers which question about a "
      + "molecule or a mixture: quantum chemistry (PySCF, Psi4, xtb) to "
      + "geometry, frequencies and ideal-gas Cp and S; COSMO-SAC and "
      + "openCOSMO-RS to activity coefficients without mixture data; UNIFAC "
      + "and PC-SAFT with ugropy, thermo and Clapeyron; Gibbs-ensemble and "
      + "grand-canonical Monte Carlo (Cassandra, GOMC, RASPA); RDKit from a "
      + "SMILES string to a structure; CoolProp and Cantera as the reference "
      + "side of a comparison.  For each: its licence and how it was read, "
      + "how to run a first example with no installation, where it meets a "
      + "Choupo record, and one thesis idea.",
    theory: "ch:cosmosac",
  },
  {
    //  WHY CHEMISTRY IS STIFF AND HOW A SOLVER GOES FAST (2026-11-22, the
    //  proposal Vitor approved): the day's measured work on combustion and NOx
    //  kinetics told as a lesson.  A NOTES page; every table is a RECORDED
    //  run (the work counters need an environment variable a browser cannot
    //  set), and the page says so.
    id: "stiff-chemistry", level: "advanced", blurb: "Why combustion chemistry needs a stiff solver, and what makes one fast.",
    label: "Why is chemistry stiff, and how do solvers go fast?",
    discipline: "Flowsheeting & numerics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Why a combustion or NOx case needs a stiff solver: time scales "
      + "from nanoseconds to milliseconds and the Jacobian's eigenvalues, why "
      + "explicit RK4 and semi-implicit Euler fail on the shipped ignition "
      + "cases, three Jacobians (finite differences, Choupo's audited analytic "
      + "one, OpenFOAM's approximate fall-off), what an implicit step's LU "
      + "does and when sparse beats dense, Rosenbrock23, Rodas4, seulex and "
      + "CVODES by their counts, the cost of one evaluation, many reactors, "
      + "dense output, and the day's journey from far slower than Cantera as "
      + "a lesson in method.",
    theory: "ch:stiff-ode",
  },
  {
    //  THE PROPERTY-DATA LESSON that used to sit inside the temperature
    //  page, teaching the right words in the wrong place: the ladder's
    //  subject is not what a temperature is, it is when a database can be
    //  believed.
    id: "property-trust", level: "core", blurb: "Test a property record for consistency before you believe it.", label: "When a property database lies to you",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "Never trust a thermophysical record merely because it exists: "
      + "test its internal consistency and read its declared validity. "
      + "Thirteen records cross-examined against themselves, live -- water's "
      + "own file disagrees with itself by 0.70 K, and a predictive glycerol "
      + "correlation that asked to be validated misses by a factor of 19.",
    theory: "ch:fitted-model-limits",
  },
  {
    //  FROM A DATABASE TO A BINARY PAIR (2026-11-12, DEV.md 4c C332 item 3,
    //  C334, Vitor's approval): the curation pipeline of C282-C300 as the
    //  lesson, and its rule run by the engine on a ThermoML file the student
    //  loads (gui/src/case/thermomlReader.ts, held to bin/choupo-thermoml).
    //  After least-squares on the shelf and on the path.
    id: "database-to-parameters", level: "advanced", blurb: "Turn a ThermoML file into an NRTL pair, and grade it.",
    label: "From a database to binary parameters",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How a binary pair is made from measurements, as Choupo's "
      + "curation pipeline makes it: name the pair by InChIKey, choose the "
      + "usable blocks (bubble temperature at a stated pressure, or bubble "
      + "pressure at a stated temperature, an uncertainty on every point), "
      + "fit every laboratory together, discard outliers by name, least "
      + "squares then the largest error, the graded acceptance and the cap "
      + "on a clean that one temperature or one laboratory cannot earn, the "
      + "one-liquid check, and what a record does not prove; a map of which "
      + "measurement constrains which parameter; and a live fit of your own "
      + "ThermoML file by the engine.",
    theory: "ch:fittable",
  },
  {
    //  FROM A SENTENCE TO A DECISION (2026-11-22, DEV.md 4c C127; Vitor,
    //  2026-10-21: "devias fazer um EduTool sobre isso das propriedades! O
    //  aluno via logo como tinha de fazer!").  ONE worked example on
    //  methanol-water, six pages, each showing a real artefact of the tree:
    //  the shipped fit case's declaration, its two measured series, its golden,
    //  the engine's per-point tables and the catalogue record the fit became.
    id: "sentence-to-decision", level: "advanced", blurb: "Walk one request from a sentence to a defensible decision.",
    label: "From a sentence to a decision: fit, test, verdict",
    discipline: "Property data & parameters",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "How a request in plain language becomes a fit, a test and a "
      + "decision, on methanol and water: what the sentence leaves out, the "
      + "two measured series and where each point came from, the fit with "
      + "its partition and its band declared before it, the held-out test "
      + "with fit and held-out points drawn apart and the residual of every "
      + "point against its condition, how independent the test is, the "
      + "verdict read for this test set, this range and this property, and "
      + "the sentence you would sign.",
    theory: "ch:fittable",
  },
  {
    //  THE MODELS LESSON the owner asked for by name (2026-08-31: "o COSMO,
    //  PC-SAFT etc tem de ser bem apresentados aos alunos").  One ladder --
    //  what did each model KNOW about the pair -- over one binary
    //  (ethanol/water), graded live against measured data by the engine's
    //  own validation block; PC-SAFT and COSMO-SAC carry their honest
    //  cards (the twin-flash cost; the synthetic-surrogate licence
    //  posture) instead of rows an AAD table could not defend.
    id: "four-ways-mixture", level: "advanced", blurb: "Compare four ways of pricing one mixture, by what each knew.",
    //  THE MODELS ARE IN THE LABEL, not only in `teaches`.  "Four ways to
    //  price a mixture" is a good title and a bad index entry: a reader
    //  looking for PC-SAFT scanned the Thermodynamics shelf, saw no model
    //  named anywhere in it, and concluded the models were not taught.
    //  They were, on this page and the next one up.
    label: "Four ways to price a mixture (NRTL · UNIFAC · COSMO-SAC · PC-SAFT)",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "reference"],
    teaches: "That every mixture model answers one question -- what did it "
      + "KNOW about this pair before it priced it: nothing (ideal), the "
      + "pair's own measured data (Wilson/NRTL), the groups (UNIFAC), the "
      + "quantum charge surface (COSMO-SAC), or molecular theory with "
      + "association (PC-SAFT).  The engine grades four of them against "
      + "12 measured ethanol/water points live; a fit wins where its "
      + "evidence was taken and loses where it was not, and the "
      + "predictive rungs buy reach at a price the page shows in kelvin.",
    theory: "ch:pcsaft",
  },
  {
    //  THE FIRST PAGE UNDER THE TEXTBOOK RULING (credo §10, 2026-08-31).
    //  It sits beside the comparison rather than inside it: `four-ways`
    //  answers "which rung, and what did it know", this answers "where does
    //  the number come from".  Growing the derivation inside a card would
    //  have made one page answer two questions badly.
    id: "cosmo-sac-theory", level: "advanced", blurb: "Follow COSMO-SAC from sigma-profile to activity coefficient.",
    label: "COSMO-SAC, derived (σ-profiles → activity coefficient)",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine", "reference"],
    teaches: "The full derivation of COSMO-SAC 2002 as the engine runs it: "
      + "the quantum charge surface, the σ-profile, the misfit and "
      + "hydrogen-bond exchange energy, the IMPLICIT segment activity "
      + "coefficient solved as a damped fixed point, the residual as a "
      + "move between environments, and Staverman-Guggenheim for size. "
      + "Every equation cited to the line of CosmoSac.cpp that runs it, "
      + "every constant quoted with its units, every assumption named "
      + "where it is made — and the licence honesty that the shipped "
      + "σ-profiles are synthetic teaching surrogates.",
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
    id: "local-composition", level: "advanced", blurb: "See Wilson, NRTL and UNIQUAC as one idea at three distances.",
    label: "Local composition, derived (Wilson · NRTL · UNIQUAC)",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["page"],
    teaches: "That Wilson, NRTL and UNIQUAC are one idea carried three "
      + "distances -- a molecule's neighbourhood is not the bulk "
      + "composition -- and that each exists because of something the "
      + "previous one could not do: Wilson STRUCTURALLY cannot produce a "
      + "liquid-liquid split, NRTL buys that with a third parameter, "
      + "UNIQUAC separates size from energy and opens the door UNIFAC "
      + "walks through.  Every equation cited to the engine line that runs "
      + "it, every assumption named where it is made -- including the one "
      + "an implementation has to make, that a pair with no parameters "
      + "does not fail but runs on a SUBSTITUTED neutral value (tau = 0 in "
      + "NRTL, Lambda = 1 set directly in Wilson, which zero energy alone "
      + "would not give), whose binary is then ideal -- announced and "
      + "refused unless the case authorised it.",
    theory: "ch:activity",
  },
  {
    //  READ AFTER `local-composition`, and the page says so in its first
    //  sentence: UNIFAC is UNIQUAC's residual evaluated on groups, so
    //  re-deriving the lattice a third time would teach that they are
    //  unrelated.  Points at sec:unifac, which already exists -- checked
    //  before writing the field, after the COSMO-SAC draft invented one.
    id: "unifac-theory", level: "advanced", blurb: "Predict a binary pair nobody measured, from its groups.",
    label: "UNIFAC, derived (a pair nobody has measured)",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: [],
    teaches: "That UNIFAC is not a new theory but UNIQUAC's residual term "
      + "moved one level down, from molecules to their groups: r and q "
      + "assembled from group counts, a liquid treated as a solution OF "
      + "GROUPS, one interaction number per ordered main-group pair, and "
      + "the pure-minus-mixture subtraction that makes a group activity "
      + "into an activity coefficient.  And that its ideal fallback is a "
      + "DIFFERENT failure from NRTL's despite identical arithmetic -- "
      + "NRTL's gap is nobody fitted your pair and closes with data, "
      + "UNIFAC's is a hole in the published table and does not.",
    theory: "sec:unifac",
  },
  {
    //  THE FIRST EQUATION OF STATE on this shelf, and the page opens on
    //  that difference rather than on a formula: the other four build an
    //  excess Gibbs energy and cannot say what a density is.
    id: "pcsaft-theory", level: "advanced", blurb: "Build a PC-SAFT surface from chain, dispersion and association.",
    label: "PC-SAFT, derived (chains, dispersion, association)",
    discipline: "Thermodynamics",
    kind: "notes", status: "live",
    origins: ["engine"],
    teaches: "That PC-SAFT builds a residual HELMHOLTZ energy from named "
      + "contributions -- hard chain, dispersion, association -- so one "
      + "surface yields both phases and their densities (an activity model "
      + "needs a separate vapour model, and a Henry standard state for a "
      + "dissolved supercritical gas).  The temperature-dependent "
      + "segment diameter, the four zeta moments, the perturbation series "
      + "in packing fraction, van der Waals one-fluid mixing with k_ij as "
      + "a CORRECTION rather than the whole interaction, and Wertheim "
      + "TPT1's site-fraction fixed point closed into a_assoc; then the "
      + "derivatives that give Z, P and ln phi, and why two density roots "
      + "are candidate phases, not an equilibrium.  And the lesson this repository "
      + "paid for: the association SCHEME is part of the fit -- water "
      + "curated as 4C instead of the paper's 2B passed a pure-density "
      + "anchor by coincidence while the mixture flash collapsed.",
    theory: "ch:pcsaft",
  },
  {
    //  BESIDE McCABE, NOT INSTEAD OF IT.  McCabe-Thiele spends constant
    //  molar overflow to get straight operating lines, and until this page
    //  that assumption could only be BELIEVED -- nothing let a reader see
    //  what it costs.  Ordered by the owner, 2026-08-31.
    id: "ponchon-savarit", level: "core", blurb: "Solve distillation on the enthalpy diagram with a difference point.",
    label: "Ponchon-Savarit, derived (the enthalpy diagram)",
    discipline: "Separations & phase equilibria",
    kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That putting ENTHALPY on the vertical axis turns the energy "
      + "balance into a point on the diagram: the difference point, whose "
      + "enthalpy is a net flow over a flow and belongs to no stream, and "
      + "from which every operating line is a ray.  The lever rule then "
      + "reads the internal reflux off the page with a ruler, total reflux "
      + "is the difference point at infinity, and minimum reflux is a ray "
      + "coinciding with a tie line.  Above all: two parallel straight "
      + "enthalpy curves are a sufficient condition for constant molar "
      + "overflow, so a departure from them shows where the internal flows "
      + "can vary -- how much that moves the reflux or the stage count "
      + "needs both models solved for the same specifications, which this "
      + "page (one ray, no staircase) does not do.",
    theory: "ch:ponchon",
  },
  {
    //  THE FIRST PROCESS PAGE on this shelf, and it earns the place because
    //  its lesson only exists BETWEEN two units: the same twelve species
    //  minimised twice, 900 K apart, and the sulfur allotrope flips.  A
    //  one-unit page could not show it, which is why it is not a method
    //  page with a worked example.
    id: "claus-gibbs", level: "advanced", blurb: "Find the sulfur allotropes a Claus plant needs but nobody declared.",
    label: "The allotrope nobody declared (a Claus plant)",
    discipline: "Reaction engineering",
    kind: "notes", status: "live",
    origins: ["engine"],
    teaches: "That a Claus stoichiometry CANNOT be written by hand, because "
      + "'3/x S_x' contains an unknown that is itself an equilibrium -- and "
      + "that the way out is to stop specifying reactions: declare the "
      + "atoms and the candidate species and minimise G subject to A n = b, "
      + "which collapses N unknowns into one element potential per ELEMENT "
      + "plus a total.  That an adiabatic temperature is a RESULT of the "
      + "air rate, not a specification.  That the 2 : 1 H2S : SO2 a "
      + "conventional Claus plant is controlled to is never entered as a "
      + "ratio: the declared air rate forces it through the O and H "
      + "balances, while the furnace's 1.04 is explained by the "
      + "hydrogen the furnace also makes.  And that a species with no formation "
      + "data has no Gibbs energy and cannot play at all -- which is why "
      + "the case writes two components of its own, one new and one an "
      + "overlay filling a gap the catalogue record honestly declares.",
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
    id: "sour-water", level: "core", blurb: "Watch dissolved H2S split into species as the pH moves.",
    label: "The same sulfur, one unit earlier (sour water)",
    discipline: "Separations & phase equilibria",
    kind: "notes", status: "live",
    origins: ["engine"],
    teaches: "That a dissolved acid gas is not one substance: H2S(aq), HS- "
      + "and S2- coexist and the pH decides the split, so a stream carries "
      + "BOTH bases -- the apparent components that close the mass balance "
      + "and a declared speciation of the liquid.  That the equilibrium is a "
      + "small Newton (mass action, master balances, electroneutrality when "
      + "the pH is solved) whose K's move with temperature by van't Hoff on "
      + "each record's own enthalpy.  That a reactive TRAY is just that "
      + "flash, reached through one K-value entry point, so the column's "
      + "Jacobian never sees an ion.  And the prediction a reader gets "
      + "wrong: stripping the acid gas makes the pH FALL, because the "
      + "ammonia leaves too and the sulfide does not follow the carbonate "
      + "out.",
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
    id: "rules-of-thumb", level: "intro", blurb: "Pick starting equipment from process-design rules of thumb.",
    label: "Rules of thumb (what equipment do I even pick?)",
    discipline: "Heat transfer & energy",
    kind: "notes", status: "live",
    origins: ["reference"],
    teaches: "Where to start when the problem stops being 'solve this flash' "
      + "and becomes 'what equipment do I even choose?' -- twenty-six "
      + "chapters of process-design heuristics, from flowsheet structure and "
      + "reactor type through separation trains, membranes, solids, "
      + "exchangers and pinch to hydraulics, relief and cost, each one click "
      + "from the chapter that states it.  And the posture that makes a "
      + "heuristic useful rather than dangerous: a rule is a starting bet, "
      + "not a verdict, this simulator is glass-box so you can falsify it in "
      + "an afternoon, and anything that could touch safety follows the "
      + "named standard instead.",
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
    id: "flash-operating-line", level: "core", blurb: "Find a single flash stage where the operating line meets equilibrium.", label: "Flash (operating line)",
    discipline: "Separations & phase equilibria",
    kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The single equilibrium stage, and the two curves that decide "
      + "it: the material balance is a straight line that PIVOTS about the "
      + "feed on the diagonal with slope -L/V, and where it cuts the "
      + "equilibrium curve is the flash. Every other construction in this "
      + "list is this step repeated, moved to other axes, or integrated.",
    theory: "ch:flash",
  },
  //  C551 (2026-11-30): the LIMITS of a fitted activity model, chapter Limits of
  //  the Mixtures family.  Engine cards are recorded choupoProps runs
  //  (bin/curate/c551_fitted_model_limits_table.py); the last card is a ternary
  //  fit made OUTSIDE the engine by the architect, recorded with its sources,
  //  and the page says so.  gui/src/case/fittedModelLimits.ts holds the arithmetic.
  {
    id: "fitted-model-limits", level: "core", blurb: "Where a fitted mixture model may be trusted, and where it stops.",
    label: "What a fitted model knows, and where it stops",
    discipline: "Thermodynamics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    theory: "ch:fitted-model-limits",
    teaches: "That a fitted activity model is a summary of its data: the "
      + "Gibbs-Duhem equation as a test of measured vapour-liquid data before "
      + "any fit (the engine's consistency operation on a shipped measured set); "
      + "the ladder of extrapolation from safest to riskiest, inside the data, "
      + "in composition, in temperature (the excess enthalpy is the slope), from "
      + "binaries to a ternary; why parameters fitted to vapour-liquid data do "
      + "not predict a liquid-liquid partition, which is a ratio of two "
      + "infinite-dilution activity coefficients; and one worked mixture, "
      + "ethanol, water and benzene, with pairs alone, with ternary terms, "
      + "against a fitted and a held-out set of tie lines, the plait point, and "
      + "the spread of the data as the floor.",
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
    id: "bjerrum", level: "core", blurb: "Plot speciation against pH from real equilibrium calculations.", label: "Speciation vs pH (Bjerrum)",
    discipline: "Thermodynamics",
    kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That in this case the pH axis of a speciation diagram is a "
      + "RESULT, not a knob: 44 separate equilibrium calculations, each a "
      + "real neutral mixture, each landing wherever its own charge balance "
      + "puts it -- and the two crossovers arriving near the two pK's "
      + "without either crossover having been imposed (the K's are data the "
      + "case reads).  An imposed-pH diagram is a different, valid "
      + "specification that must say what carries the charge.  Also the two "
      + "things the hand-drawn version cannot show: the three fractions of "
      + "the total carbon do not sum to one, because the titrant is not a "
      + "spectator (the plotted curves are renormalised onto the three and "
      + "the shortfall is printed beneath them), and the crossovers sit "
      + "below the thermodynamic pK because the engine works in activities.",
    theory: "ch:electrolytes",
  },
  //  COMMISSIONED 2026-11-11 (DEV.md 4c C316, the architect's decision on
  //  Vitor's ask): a binary pair obtained INDIRECTLY, from the solubility of
  //  a solid.  Computed on the page (no engine operation fits or predicts
  //  the solubility of a molecular solid), from cited measurements.
  {
    id: "sle-pair", level: "advanced", blurb: "Fit an NRTL pair to how much solid a solvent dissolves.",
    label: "Pair parameters from the solubility of a solid",
    discipline: "Property data & parameters", kind: "construction", status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "That a saturated solution measures an activity coefficient: "
      + "the ideal solubility from the solid's measured melting point and "
      + "enthalpy of fusion (the same in every solvent), the heat-capacity "
      + "term sized and then neglected, one gamma per measured solubility, "
      + "two NRTL parameters fitted to them with every fourth point held "
      + "out, and what such a pair cannot know -- the solvent's own "
      + "coefficient and the solid-rich end, where equally good fits "
      + "disagree by orders of magnitude.  Benzoic acid in acetone, "
      + "2-propanol, acetic acid and cyclohexane (one article), with three "
      + "predictions written before the page answers.",
    theory: "ch:activity",
  },
  {
    //  SALT MIXTURES (DEV.md 4c C316, the architect's decision at Vitor's
    //  request): the solubility of NaCl and KCl in each other's solutions,
    //  the binaries-only Pitzer prediction, and theta / psi fitted to Farelo
    //  et al. (1993) at one temperature and held out at the others.  The
    //  page's Pitzer arithmetic is its own (saltMixingMath.ts), held by a
    //  test to the engine's pitzerHMW and pitzerActivity.
    id: "salt-mixing", level: "advanced", blurb: "Fit Pitzer mixing parameters to a measured NaCl-KCl solubility curve.",
    label: "Salt mixtures: Pitzer mixing parameters from ternary solubility",
    discipline: "Property data & parameters",
    kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Why a second salt with a common ion changes a salt's "
      + "solubility (the common ion against the ionic strength), what the "
      + "single-salt Pitzer parameters already predict for NaCl + KCl + "
      + "water, and how the two mixing parameters theta and psi are read "
      + "off a measured solubility curve by a linear least-squares fit -- "
      + "in-sample at the temperature fitted, held out at the others. "
      + "Also: a solubility product from a record's van't Hoff enthalpy "
      + "against one anchored on the measured binary, the eutonic point, "
      + "six ternary chloride systems and where charge makes mixing "
      + "matter, and cooling a saturated brine to crystallise KCl.",
    theory: "ch:pitzer-hmw",
  },
  //  CHOOSING AN ELECTROLYTE MODEL (scope approved by Vitor, relayed by the
  //  coordinator, 2026-11-12).  ENGINE: Pitzer and eNRTL through the package a
  //  unit declares (electrolyteActivity), Davies through the speciation solver
  //  on free ions and with the catalogue's ion pairs, one operation per
  //  molality, plus MgSO4 under both for the refusal.  PAGE: the limiting
  //  law, phi and Pi from a_w, deviations from the tree's measured tables
  //  (gui/src/case/electrolyteModels.ts).  25 C only, by the scope.
  {
    id: "electrolyte-models", level: "advanced", blurb: "Compare Davies, Pitzer and eNRTL on one salt against measurement.",
    label: "Choosing an electrolyte activity model",
    discipline: "Property data & parameters", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Which activity model to declare for a solution of salts, and "
      + "what each alternative loses: the Debye-Hückel limit every model "
      + "shares, drawn alone against measurement; what Davies (a fixed "
      + "correction, charge only), Pitzer (short-range ion-pair virial terms) "
      + "and eNRTL (local composition) add to it; the same salt -- NaCl, KCl, "
      + "CaCl2 or Na2SO4 -- under each model against its evaluated activity "
      + "and osmotic coefficients at 25 °C, saying which comparisons are "
      + "in-sample; the difference as the osmotic pressure a membrane must "
      + "overcome; the choice as four questions (acid gases, a second "
      + "solvent, a second salt, the ionic strength); and the engine's "
      + "refusal, by name, of a pair the catalogue lacks.",
    theory: "ch:electrolytes",
  },
  {
    id: "mccabe", level: "core", blurb: "Count the stages a reflux ratio buys.", label: "Distillation (McCabe-Thiele)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Operating lines, the q-line and the staircase: how reflux R and feed quality q set the number of ideal stages.",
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
    id: "fug", level: "core", blurb: "Estimate minimum stages, minimum reflux and stages before a rigorous column.", label: "Distillation shortcut (FUG)",
    discipline: "Separations & phase equilibria",
    kind: "construction", status: "live",
    origins: ["engine", "assumption"],
    teaches: "Where the first number you type into a rigorous column comes "
      + "from: total reflux fixes N_min, minimum reflux fixes R_min, and "
      + "Gilliland — a fit, not a derivation — interpolates N(R) between those "
      + "two asymptotes, with the rigorous MESH column's own stage count for "
      + "the same separation drawn beside it.",
    theory: "ch:fug",
  },
  //  COMMISSIONED 2026-11-13 by Vitor ("Podes fazer um EduTool com estas
  //  recomendacoes e heuristicas? Isto e tremendamente importante!"), after a
  //  question on whether real columns need rate-based models.  Two engine
  //  demonstrations (column11_murphree at seven efficiencies on a bulk and a
  //  trace column; the three trayEfficiency witnesses at total reflux beside
  //  the tree's measured points), findings read in four published
  //  comparisons, and a decision table in which every row names its origin.
  //  Record: docs/design/equilibrium-or-rate-based.md.
  {
    id: "equilibrium-or-rate-based", level: "advanced", blurb: "Decide when equilibrium stages with one efficiency are enough for a column.",
    label: "Equilibrium stages or rate-based?",
    discipline: "Separations & phase equilibria", kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "When an equilibrium-stage column with one Murphree efficiency is "
      + "enough and when it is not: the engine runs one column at seven "
      + "efficiencies on a per-cent and on a ppm specification (the same 0.1 of "
      + "efficiency moves the first by a fifth and the second fourfold) and "
      + "counts the trays a target needs; it computes one sieve tray's "
      + "efficiency by three correlations beside the measurement; and published "
      + "comparisons say where one efficiency failed (components that transfer "
      + "at different rates, azeotropic boundaries, reactive absorption), "
      + "gathered in a decision table that names the origin of every row.",
    theory: "ch:ratebased",
  },
  //  C535 DRYING PILOT, slice S5 (2026-12-05): the family's first chapter.  The
  //  student predicts which of two equally wet towels dries first, then the
  //  engine dries two trays of wet sugar in two air streams (the interim of
  //  the case dryer04_two_rooms, docs/design/c535-drying-pilot.md 2.2).  The
  //  humidity ratio Y is named for a purpose, and the floor (water activity)
  //  is taught here, first.  Discipline is psychro's, so the family card
  //  stays on the same shelf.
  {
    id: "which-towel-dries-first", level: "core",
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
    origins: ["page", "reference", "assumption"],
    teaches: "The interfacial flux as a coefficient times a driving force: the forms of the film coefficients and their conversion, Henry's-law constants, the overall coefficient from two films, the enhancement factor of a reaction in the film, and where the engine's unit operations form their own flux.",
    theory: "sec:rateBasedSegment",
  },
  {
    id: "utilities-heat-quality", level: "core", blurb: "Utility levels, the level each duty takes, and the work of cold.", label: "Heating and cooling utilities",
    discipline: "Heat transfer & energy", kind: "notes", status: "live",
    origins: ["page", "assumption"],
    teaches: "The heating and cooling levels of the engine's utility catalogue (steam at three pressures, hot oil, molten salt, cooling water, chilled water, brine, evaporating ammonia) and the rule by which the engine assigns one to a duty: supply temperature at least dTmin from the duty, the closest level taken, no price compared.  The Carnot factor 1 - T0/T of heat; the saturation temperature of steam from the engine's water vapour-pressure equation; the work per unit of cold from the Carnot COP between evaporator and condenser and a fraction of it that is an input; the working range of seven refrigerants from their boiling point and critical temperature; the heat pump; the trade of exchanger area against utility as the minimum temperature difference falls; steam generation up to supercritical and its feedwater, as text.  Work per unit of heat, never money.",
    theory: "ch:pinch",
  },
  {
    id: "pinch-composite", level: "core", blurb: "Composite curves, the problem table and the minimum hot and cold utility.", label: "Pinch analysis",
    discipline: "Heat transfer & energy", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Heat integration as a handbook chapter: stream data, hot and cold composite curves, the minimum approach, the problem table and heat cascade, the minimum utility targets, the pinch and its three rules, feasible matches, the grand composite curve; each relation as the engine's pinch pass evaluates it, with worked examples on the engine's run.",
    theory: "ch:pinch",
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
    id: "fault-diagnosis", level: "core", blurb: "Find what is wrong with a plant from its measurements.",
    label: "How a plant tells you something is wrong",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "Fault detection and diagnosis from a true story: a dehumidifier that "
      + "cooled a house every 4.5 hours.  Pick the observation that separates the "
      + "explanations, diagnose with conserved quantities (absolute humidity, mass) "
      + "rather than state-dependent ones, let redundancy expose a biased sensor, "
      + "and beware a controller that measures its own effect.  Then limits and "
      + "alarms, residuals (a tank balance, a fouling exchanger against a shifted "
      + "thermometer, a pump off its curve), data reconciliation with the global "
      + "chi-square and measurement tests on a splitter, time signatures, and "
      + "control charts.  Every plant is a toy computed in the page; it ends with "
      + "seeded challenges with a hidden fault for you to name.",
    //  The Theory Guide has no fault-diagnosis or reconciliation chapter yet;
    //  the nearest real destination is the dynamic tank's mass balance, which
    //  the page's tank example is.
    theory: "ch:dyn-tank",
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
    id: "loop-placement", level: "core", blurb: "Count valves, hold the inventory, pair loops by relative gain.",
    label: "Where to put a control loop",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "How many things a plant lets you hold (independent valves against "
      + "variables), why the inventory is held first and what the engine does "
      + "when it is not, and how to choose which valve holds which variable: "
      + "the steady-state gain matrix is measured from three engine runs of a "
      + "jacketed reactor with a level, the relative gain array is computed "
      + "from it, and the recommended pairing and the swapped one are both run "
      + "so you see a loop that cannot work. Then the order of the valves: "
      + "inventory, throughput, quality.",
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
  //  COMMISSIONED 2026-10-20 (DEV.md 4c C119), Vitor: the Pi theorem only
  //  reduces the number of variables, and the real gain -- few groups AND a
  //  very simple equation that fits to a design tolerance -- seems to come
  //  from multi-scale phenomena in which low-frequency master effects
  //  dominate high-frequency slave ones.  Five pages on the scope he
  //  approved: dimensional analysis; what Pi gives and does not; asymptotic
  //  regimes and similarity; master and slave; correlations in practice.
  //  Friction and Nusselt only, SYNTHETIC data: the curves are the engine's
  //  own correlations, swept by the witness moody02_correlation_sweeps and
  //  run in the browser.  ON THE "Modelling & scale-up" SHELF, which opened
  //  for it (Vitor, 2026-10-20): the page is about method, and friction and
  //  Nusselt are only its two examples.  `theory` is the Theory Guide's
  //  transport chapter.
  {
    id: "correlation-simplicity", level: "intro", blurb: "Understand why engineering correlations stay simple.",
    label: "Why engineering correlations are simple",
    discipline: "Modelling & scale-up", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That the Buckingham Pi theorem only REDUCES the number of "
      + "variables -- f = Phi(Re, eps/D) is still an arbitrary function -- and "
      + "that the simplicity of a correlation comes from elsewhere: asymptotic "
      + "regimes where a group drops out or enters as a power (laminar 64/Re, "
      + "fully rough flow), the separation of scales in which a fast slave "
      + "follows a slow master (Haken's two-variable model, the boundary "
      + "layer), and the narrow range and generous tolerance a power law is "
      + "fitted with -- the dimensional matrix reduced exactly, the Moody "
      + "plane and its local slopes, a one-decade fit whose exponent drifts, "
      + "and Churchill's expression rebuilt from its two asymptotes as the "
      + "interpolation it is, every curve the engine's own -- and why the "
      + "laminar-turbulent transition band is a region of instability where "
      + "Re alone does not decide the regime, from Reynolds' 1883 apparatus "
      + "to the measured onset of sustained turbulence.",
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
    id: "fast-and-slow", level: "advanced", blurb: "Drop a fast variable, measure the error, see why correlations stay simple.",
    label: "When the fast obeys the slow: separation of time scales",
    discipline: "Modelling & scale-up", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Which variables of a stiff model can stop being integrated: those "
      + "whose time scale is short against the slow one, replaced by the relation "
      + "that makes their own rate zero, with an error that falls with the ratio of "
      + "the two time scales.  Three case studies, each a guess, the engine running "
      + "the full and the reduced model, and a slider that makes the fast part slower "
      + "until the reduction fails: a small tank behind a big one (the small tank as "
      + "a quasi-steady unit), a fast equilibrium feeding a slow step (one pool at "
      + "k K/(1+K)) and a reactive intermediate (a rate law in the stable species), "
      + "the last the same equation as the first.  The cost of the full model "
      + "counted from the integrator, the reduced law counted against the full one, "
      + "and its validity window at your tolerance -- which is why engineering "
      + "correlations are simple.",
    theory: "ch:stiff-ode",
  },
  //  COMMISSIONED 2026-11-21 (DEV.md 4c C462), the owner's question: "como e que os
  //  engenheiros quimicos conseguiram isolar cada reacao individual e calibrar as
  //  constantes cineticas?", scope approved 2026-11-22.  A CONSTRUCTION with one
  //  witness run in the browser (tutorials/batch/combustion/kinetics01_oh_decay:
  //  the cell of a flash-photolysis experiment, the O Conaire 2004 mechanism, a
  //  trace of OH or of H2O2) and the fits of case/knowK.ts on its signals.
  {
    id: "how-do-we-know-k", level: "core", blurb: "Measure a rate constant on the engine: decay, slope, Arrhenius, fall-off.",
    label: "How do we know k?",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "How a rate constant is isolated and read from a signal: a radical made "
      + "at t = 0 in a hot cell and followed in time, a large excess of its partner "
      + "turning the decay into a straight line on a log plot, the slope of that "
      + "line against the excess as k, the same experiment at several temperatures "
      + "as an Arrhenius plot with its apparent activation energy, and a "
      + "unimolecular reaction at growing pressure between the Lindemann limits "
      + "with Troe's broadening.  The engine runs the cell (the O Conaire 2004 "
      + "hydrogen mechanism, OH + H2 and the decomposition of H2O2), the page fits "
      + "the signal as a laboratory would and compares each recovered k with the law "
      + "the engine announced, and the last panel shows where the method breaks: a "
      + "small excess and the secondary reactions the engine's own rates of "
      + "production name.",
    theory: "ch:gas-kinetics",
  },
  //  COMMISSIONED 2026-11-22 (DEV.md 4c C458, remainder; scope approved 2026-11-22): the
  //  student ASSEMBLES methane combustion from the reaction library and watches the
  //  mechanism grow.  A CONSTRUCTION with seven shipped cases run in the browser
  //  (tutorials/batch/combustion/methane01..07: one Petersen, Davidson and Hanson 1999
  //  point, the same vessel, only the reaction sets differ) and a recorded table of 31
  //  points (docs/reviews/2026-11-22-methane-lesson/).
  {
    id: "methane-assembly", level: "advanced", blurb: "Assemble methane combustion from the reaction library, against a shock tube.",
    label: "Assemble methane combustion",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "reference", "assumption"],
    teaches: "How a mechanism is assembled and what each piece buys: the hydrogen and oxygen "
      + "core from the reaction library, then the carbon chain (the attack on methane, the "
      + "methyl step, formaldehyde to carbon monoxide, carbon monoxide to carbon dioxide, "
      + "and the ethane route), each rung a shipped case whose ignition delay the engine "
      + "prints against one shock-tube measurement.  The sensitivity of the delay to every "
      + "rate constant shows that two methyl reactions decide it, which is why a small "
      + "hand-assembled set follows a large mechanism, and the recorded comparison at 31 "
      + "points shows where the assembled set, like the mechanism it was taken from, is too "
      + "slow.  The constants are one published mechanism's, not evaluated data.",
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
    teaches: "The letdown of a liquid or a gas across a valve as an isenthalpic expansion: the outlet temperature and vapour fraction from the enthalpy balance as the engine's valve solves it, the ammonia separator liquid let down 140 -> 20 -> 1 bar (dissolved gas first, then the ammonia flashing, the volume growing about forty times); the Joule-Thomson temperature change and the choked mass flow of the purge gas at a pressure ratio of 70; the vena contracta against the vapour pressure (cavitation, flashing, the liquid choke, F_L a control); staged trims, installation, power-recovery turbines and expanders; and noise as a fraction of the dissipated power.",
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
    id: "rayleigh", level: "core", blurb: "Integrate a batch still's composition history graphically.", label: "Batch still (Rayleigh)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The graphical Rayleigh integration for a simple still: the area under 1/(y*−x) between the charge and the pot IS ln(W0/W) — drawn from the engine's own equilibrium curve, judged against the engine's time integration of the same still.",
    theory: "ch:rayleigh",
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
    teaches: "The residue curve as the path of a simple still's pot, "
      + "dx/dxi = x - y*, with the boiling temperature rising along it; the "
      + "singular points (pure components and azeotropes) as unstable "
      + "nodes, stable nodes and saddles, read from the temperatures around "
      + "them and from the eigenvalues of the Jacobian; the distillation "
      + "boundaries out of the saddles and the regions they separate; the "
      + "lever rule and the direct and indirect limiting splits of a feed you "
      + "place; and how a heavy entrainer, a decanter, a pressure change or a "
      + "recycle gets round a boundary -- on NRTL maps the engine computes "
      + "for five ternaries, with each pair's fit grade shown, a pressure "
      + "control, and published azeotropes beside the engine's.",
  },
  //  C501 (2026-11-25): column design for a REAL mixture, the ideal one as its
  //  control.  Four cards: feasibility (the lever rule and the azeotrope), the
  //  rigorous R against N curve at a fixed specification (a RECORDED engine
  //  run of a designSpec per stage count), the cost optimum, and the shortcut
  //  beside the rigorous result.  gui/src/case/columnDesign.ts holds the
  //  arithmetic, the recording is bin/curate/c501_column_design_table.py.
  {
    id: "column-design", level: "core", blurb: "Reflux against stages, cost optimum and the shortcut's error, real mixture.",
    label: "Column design (real mixture)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    theory: "ch:column-design",
    teaches: "The general case of column design with the ideal mixture as its "
      + "control: what a simple column can make from a feed (the lever rule, "
      + "and the azeotrope no column crosses); the rigorous curve of reflux "
      + "against stage count at a fixed specification, with its two "
      + "asymptotes; the cost optimum of stages against energy and how the "
      + "price of heat moves it; and the shortcut set beside the rigorous "
      + "result, agreeing on the ideal mixture and parting near the azeotrope.",
  },
  //  "Where to feed" (C560, slice A): the feed stage of a column with N stages
  //  and a fixed specification.  Four cards: the U of reboiler duty against
  //  feed stage (a RECORDED engine sweep, a designSpec per stage), why a
  //  misplaced feed costs steam (the engine's stage profile), Kirkbride's
  //  estimate against the rigorous optimum, and how the optimum moves.
  //  gui/src/case/feedStage.ts holds the arithmetic, the recording is
  //  bin/curate/c560_feed_stage_table.py.
  {
    id: "feed-stage", level: "core", blurb: "Where the feed goes, and what the wrong stage costs in steam.",
    label: "Where to feed (feed stage)",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    theory: "ch:feed-stage",
    teaches: "The feed stage of a column with a fixed number of stages and a fixed "
      + "specification: the U of reboiler duty against the feed stage, with its flat "
      + "floor and steep walls; why a misplaced feed costs steam (the feed is mixed "
      + "into a liquid of another composition and leaves a pinched block of stages); "
      + "Kirkbride's estimate set against the rigorous optimum, right on a nearly "
      + "ideal mixture and far off on a non-ideal one; and how the optimum moves "
      + "with the specification, the mixture and the stage count.",
  },
  //  C560 (2026-11-30): a PLANT of columns with a recycle, from the products
  //  inwards.  Two shipped cases (the extractive plant and the pressure-swing
  //  pair) as RECORDED engine runs; the solvent rate of the extractive plant is
  //  the tear seed and the page says so.  gui/src/case/columnNetwork.ts holds
  //  the arithmetic, the recording is bin/curate/c560_column_network_table.py.
  {
    id: "column-network", level: "advanced", blurb: "Several columns and a recycle, designed from the products inwards.",
    label: "A network of columns",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page", "reference"],
    theory: "ch:column-network",
    teaches: "Designing a plant of columns from the products inwards: the network "
      + "balance that fixes every column's job and every recycle; what each column "
      + "can make across azeotropes; the shortcut where it holds and the rigorous "
      + "curve where it does not; feed stages by sweep; the variables only the "
      + "network has (the solvent circulation of an extractive plant, the "
      + "pressure of a pressure-swing pair); and how the recycle is closed, on two "
      + "shipped plants.",
  },
  {
    id: "levenspiel", level: "core", blurb: "Compare PFR and CSTR volumes for the same conversion.", label: "Reactor sizing (Levenspiel)",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "One chart, two areas: the PFR's integral under 1/(−r) against the CSTR's rectangle at the outlet rate — why a CSTR needs more volume for the same conversion under positive-order kinetics.",
    theory: "ch:pfr",
  },
  //  The reactor ladder (C23, 2026-09-28): one feed through the three rungs
  //  a design climbs -- a declared conversion, the equilibrium limit (with
  //  its approach temperature), the rate law -- in the order industry climbs
  //  them rather than the order a rate-first course teaches them.
  {
    id: "reactor-ladder", level: "intro", blurb: "Climb from stoichiometry to equilibrium to what the rate delivers.",
    label: "The reactor ladder (stoichiometry, limit, rate)",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "assumption"],
    teaches: "That a design climbs from what the atoms allow to what "
      + "thermodynamics allows and only then to what the rate delivers, each "
      + "rung needing more information than the last; that a declared "
      + "conversion is accepted even when equilibrium forbids it, because "
      + "nothing on that rung knows K; that the equilibrium and Gibbs "
      + "reactors agree when the species permit one reaction; that the "
      + "temperature approach places a design short of the limit before any "
      + "rate law exists; and that a plug-flow bed rises toward the limit and "
      + "cannot cross it, reaching it when hot and falling short when cool — "
      + "on one water-gas-shift feed at 10 bar.",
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
    id: "approach-to-equilibrium", level: "core", blurb: "See how close a Gibbs reactor can get to equilibrium.",
    label: "Approach to equilibrium (Gibbs reactor)",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "assumption"],
    teaches: "That a Gibbs reactor declares NO reactions — it minimises G "
      + "subject to the element balances, which is its power and its trap in "
      + "one sentence; that it sits early because nobody has the KINETICS "
      + "yet, not because of the project stage; that the approach to "
      + "equilibrium evaluates the CHEMISTRY at T + ΔT while enthalpy, Psat "
      + "and the energy balance stay at the physical T; and THE SIGN — "
      + "positive is conservative only for an EXOTHERMIC reaction, which is "
      + "why the author declares a MAGNITUDE and the ENGINE assigns the "
      + "direction from the reaction's thermicity and announces it: a "
      + "reformer gets T − ΔT without anyone typing a minus.",
    theory: "sec:gibbs-maps",
  },
  //  COMMISSIONED 2026-10-02 (DEV.md 4c, C31): the tabulated reaction
  //  enthalpy is a 25 C number and no reactor runs there -- "isso é
  //  realmente importante".
  {
    id: "reaction-enthalpy", level: "core", blurb: "Move a reaction enthalpy across temperature with Kirchhoff.",
    label: "Reaction enthalpy and temperature (Kirchhoff)",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That the degree sign of a standard reaction enthalpy fixes the "
      + "standard STATE (1 bar, each species in its reference phase), not the "
      + "temperature, so there is a standard value at every temperature and "
      + "the table's is the one at 298.15 K; that Kirchhoff's law moves it by "
      + "the reaction heat capacity; that for ammonia the engine prices −45.9 "
      + "kJ per mole of NH₃ at 25 °C and −53.4 at 500 °C, so the 25 °C value "
      + "under-states a converter's heat by about 14 %; and that an energy "
      + "balance on the elements datum never needs a reaction enthalpy at all.",
    theory: "sec:elements-reference",
  },
  //  COMMISSIONED 2026-10-03 (DEV.md 4c, C32), out of a long conversation
  //  that began on the page above and kept introducing symbols before the
  //  physical need for them.  Behaviour first (how much h of real hydrogen
  //  moves with T against P, priced by the engine), then the reference and
  //  its correction, only then the degree sign.
  {
    id: "standard-state", level: "core", blurb: "See what the degree sign means for enthalpy and equilibrium.",
    label: "Enthalpy, standard state and equilibrium (what ° means)",
    discipline: "Thermodynamics", kind: "notes", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "That the enthalpy of real hydrogen rises 20.6 kJ/mol from 300 to "
      + "1000 K at 1 bar and 1.3 kJ/mol from 1 to 1000 bar at 300 K — small "
      + "against temperature, never zero; that the degree sign names a RULE OF "
      + "REFERENCE (the standard pressure and the reference phase) and not a "
      + "temperature, so a standard property is a function of T; that a "
      + "process at 150 bar uses the standard property plus the equation of "
      + "state's residual, without assuming an ideal gas; that the zero of "
      + "enthalpy is a third, separate choice, and a datum built from "
      + "conserved quantities (the elements, the usual one) makes species' "
      + "zeros consistent across every reaction; and why "
      + "equilibrium is a minimum of G, not G = 0, with Kirchhoff, "
      + "Gibbs–Helmholtz and van 't Hoff kept apart.",
    theory: "sec:elements-reference",
  },
  //  COMMISSIONED 2026-10-02 (DEV.md 4c, C30): which heuristics fix the
  //  limiting reactant and the molar ratio of a gas-phase reactor, asked by
  //  the architect "because it introduces many variables".  The page shows
  //  it introduces fewer than it seems.
  {
    id: "limiting-reactant", level: "intro", blurb: "Find the limiting reactant in a recycle loop's two ratios.",
    label: "Limiting reactant and feed ratio in a recycle loop",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["page", "assumption"],
    teaches: "That a plant with a recycle has TWO ratios: the fresh-feed ratio, "
      + "which the steady-state plant balance ties to the stoichiometry, the "
      + "extent and the losses, and the reactor-inlet ratio, which the loop sets — a "
      + "fresh-feed error divided by the purge fraction, so one part in ten "
      + "thousand moves the ammonia converter's H₂/N₂ visibly; that a "
      + "SELECTIVE loss (gas dissolved in the product) shifts it even with a "
      + "stoichiometric feed; and that which reactant is limiting is decided "
      + "by safety, selectivity, cost or equilibrium, in that order, leaving "
      + "one variable to optimise.",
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
    id: "equilibrium-landscapes", level: "core", blurb: "Read what equilibrium can reach from thermicity and mole change.",
    label: "Equilibrium landscapes (what an approach can reach)",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That an ideal-gas equilibrium landscape is fixed by two signs "
      + "you can read off the reaction — the thermicity (van 't Hoff) and "
      + "the mole change (pressure) — and the engine draws the five cases "
      + "of that table from the same Gibbs kernel; that a temperature "
      + "approach is a HORIZONTAL move along the curve whose effect is the "
      + "local slope, so one magnitude is a large shortfall on ammonia and "
      + "nothing on a combustion plateau; that the sign is assigned per "
      + "cell from the feed's OVERALL thermicity, so a minor endothermic "
      + "product inside an exothermic feed (thermal NO) is moved BEYOND its "
      + "equilibrium — the GLOBAL caveat as a curve; and that the three "
      + "overall routes to fixed nitrogen — a sugar as the electron donor, "
      + "water as the donor, hydrogen as the donor — price on ONE formation "
      + "surface with every species on a declared standard state "
      + "(`reactionGibbs`), the biological routes carrying no H₂ at all; the "
      + "equilibrium limit and the extent bookkeeping transfer to an enzyme, "
      + "the temperature approach does not.",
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
    id: "declared-pathways", level: "advanced", blurb: "Compare equilibrium over every pathway against the reactions you allow.",
    label: "Declared pathways (equilibrium over the reactions you allow)",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "assumption"],
    teaches: "That \"equilibrium\" answers two different questions: a "
      + "Gibbs reactor is told SPECIES and opens every pathway they permit, "
      + "an equilibrium reactor is told REACTIONS and moves only along them; "
      + "that declaring every independent reaction (R = N − rank A) "
      + "reproduces the Gibbs reactor, so leaving ONE off the list is a "
      + "claim about the catalyst — on one syngas at 525 K and 50 bar, "
      + "methane with every pathway open and methanol with methanation "
      + "closed; that the declared answer is a constrained minimum of the "
      + "same Gibbs energy, the Gibbs answer its bound; and that the "
      + "approach temperature is the second knob, its sign assigned PER "
      + "REACTION from the way each one runs — a shift running backward "
      + "takes its K below T while the synthesis beside it takes its K "
      + "above.",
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
    id: "syngas", level: "core", blurb: "See what H2/CO ratio and carbon content make syngas good for.",
    label: "Synthesis gas: one gas, many products",
    discipline: "Reaction engineering", kind: "notes", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That syngas is a PLATFORM -- carbon, hydrogen and oxygen handed "
      + "to a catalyst as CO and H2 -- and that two numbers decide what it is "
      + "good for: H2/CO and the module (H2 - CO2)/(CO + CO2); the four ways to "
      + "make it (steam reforming, partial oxidation, autothermal reforming, "
      + "gasification) and what each gives; why reforming is run hot and at "
      + "low pressure, and why industry still compresses the feed instead; "
      + "carbon on the catalyst at low steam-to-carbon; the water-gas shift as "
      + "the ratio knob, and why two stages when equilibrium needs one; the "
      + "ratio each product asks (methanol, Fischer-Tropsch, oxo, ammonia) and "
      + "why the module is fixed by the atoms of the feed, not by the shift; "
      + "cleaning the gas and pure hydrogen by PSA; water gas, producer gas, "
      + "town gas, and CO2 plus green hydrogen -- each part run by the engine "
      + "in the browser, and what the equilibrium model does not do.",
    theory: "ch:gibbs-reactor",
  },
  {
    id: "vanheerden", level: "core", blurb: "Find the three steady states of one reactor and its ignition.", label: "Ignition / extinction (Van Heerden)",
    discipline: "Reaction engineering", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Heat generated against heat removed: a straight line can cut a sigmoid three times, so in this example the same reactor with the same feed has three steady states — and the middle one fails the open-loop slope test, a necessary condition only: the page computes no dynamics.",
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
    id: "why-did-it-not-dry", level: "core", blurb: "Find whether air, residence time or equilibrium limits a dryer.",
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
    teaches: "The fixed-bed adsorber as a handbook chapter with a live engine: the breakthrough curve and its three times, the bed balance with axial dispersion and a linear driving force, the Langmuir isotherm and its separation factor, the stoichiometric front (retention factor, front velocity, stoichiometric time), favourable and unfavourable isotherms, the mass-transfer zone, bed utilisation and the length of unused bed, the effect of temperature and pressure, and the constant-velocity closure, each as the engine's fixedBedAdsorber evaluates it.",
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
    id: "fluidised-beds", level: "core", blurb: "Find when a bed lifts, how it bubbles and what gas bypasses.",
    label: "Fluidised beds: minimum fluidisation, regimes and bubbles",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["page", "assumption"],
    theory: "sec:fluidised-bed",
    teaches: "A bed of particles in a rising gas: the pressure drop climbs on Ergun's line "
      + "until it carries the bed's weight, which fixes the minimum fluidisation velocity "
      + "(solved, and set beside Wen and Yu's correlation); Geldart's groups on an "
      + "approximate map; the velocities that bound the regimes -- minimum bubbling, the "
      + "terminal velocity from the drag balance, the turbulent and transport onsets; the "
      + "two-phase bed, its expansion, its growing bubbles and the gas that bypasses the "
      + "solid; and which size classes the gas carries out to a cyclone -- all the page's "
      + "own arithmetic, because the engine has no fluidised bed.",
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
  {
    id: "batch-membrane", level: "core", blurb: "Compare concentration and diafiltration modes for a UF/NF batch.", label: "Batch membrane filtration (UF/NF)",
    discipline: "Separations & phase equilibria", kind: "construction",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    curator: { name: "Mónica Faria",
               affiliation: "Departamento de Engenharia Química, "
                          + "Instituto Superior Técnico" },
    teaches: "The two pure batch operations behind a UF/NF membrane and the "
      + "one line that differs between them (Q_d = 0 or Q_d = Q_p): each "
      + "mode's own clock -- the volume concentration factor and the "
      + "diavolume, never seconds -- the closed forms a student integrates by "
      + "hand for each, and why they part from the run.  Every one of them "
      + "pulls the rejection out of the integral, and the engine publishes "
      + "the observed rejection at every instant to show it moving.  Hermia "
      + "fouling as a claim about a MECHANISM, on a twin case that differs by "
      + "nothing else, and the wash-time trade whose optimum is read off the "
      + "engine's own flux rather than borrowed from a gel model this engine "
      + "does not carry.",
    theory: "ch:membrane",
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
  //  THE ENGINE SHIPPED FIRST AND NOTHING DREW IT (2026-08-19).  The
  //  `thielePellet` property operation solved the pellet BVP and published the
  //  intraparticle field on the live site for a day with no tool in this
  //  registry able to render it — a computed answer nobody could see.  This
  //  entry arrives LIVE and MOUNTED in the same change: the dispatch in
  //  MethodsWorkspace refuses an unmounted id by name now, so a `planned`
  //  placeholder here would have helped nobody.
  {
    id: "thiele", level: "core", blurb: "Watch concentration collapse inside a pellet as the Thiele modulus grows.", label: "Catalyst pellet (Thiele modulus)",
    discipline: "Reaction engineering", kind: "construction",
    status: "live",
    origins: ["engine", "assumption"],
    teaches: "The concentration field INSIDE one pellet: turn the rate "
      + "constant and watch it go from nearly flat — the whole pellet working "
      + "— to a boundary layer hugging the surface over a dead core, with the "
      + "effectiveness factor beside it as the consequence, and the closed "
      + "form drawn over the numerical answer so the method is watched being "
      + "checked.",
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
    id: "column-control", level: "core", blurb: "See which measurements a column's composition loops can use.", label: "Column control (structure & instruments)",
    discipline: "Hydraulics & control",
    kind: "selection", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Five valves around a two-product column with a total condenser, three inventories, two left for composition: the cross-section shows which measurement drives which valve, the cited authorities disagree in the open, and the sensor tray is computed from the column's own profile — the slope criterion and the sensitivity criterion, which pick different trays.",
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
    id: "bode", level: "core", blurb: "Check a loop's stability and margins before switching it on.", label: "Frequency response (Bode diagram)",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "Whether a loop will be stable BEFORE it is switched on, and how "
      + "much room is left, under the conditions the page states (a linear, "
      + "time-invariant, stable open loop whose phase crosses −180° once): the engine sweeps a real tank one frequency per "
      + "run and publishes the measured amplitude ratio and phase lag, the "
      + "first-order closed form is laid over those points as the test, and "
      + "then gain, lag, integrator, dead time and the PID terms are stacked "
      + "into an open loop whose two crossover frequencies give the gain and "
      + "phase margins.  The page states which half Choupo computes and which "
      + "half it does not.",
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
    id: "operator-panels", level: "core", blurb: "Choose what an operator sees, in what form, and which alarms.",
    label: "Operator panels and alarms",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    theory: "sec:operatorPanels",
    teaches: "How to design what an operator sees from a process that "
      + "publishes dozens of variables: start from the operator's questions "
      + "(is it normal, where is it heading, what do I do) and give each the "
      + "least information that answers it; show a value against its range "
      + "and limits, as a trend when the direction matters, with colour kept "
      + "for the abnormal and always doubled by a word or a shape; arrange "
      + "overview, unit and detail; give every alarm an action, one cause one "
      + "alarm, and watch the flood; and let a panel grow from the simplest "
      + "one that works -- on a batch electrodialysis rig the engine runs, "
      + "with the facts the engine reports about each panel.",
  },
  {
    //  DATA RECONCILIATION, AND HOW BAYES HELPS (2026-10-20, DEV.md 4c C121,
    //  Vitor: "Ha outra coisa que os meus alunos nao sabem: reconciliacao de
    //  dados em controlo de processos e como Bayes pode ajudar!").  Four
    //  pages on his approved scope; SYNTHETIC data, said on screen.  The
    //  witness reconcile01_recycle_loop runs in the browser and every number
    //  is the engine's `dataReconciliation` op, which hands its weighted least
    //  squares to the one home the active-set page already teaches.
    id: "data-reconciliation", level: "advanced", blurb: "Make noisy plant meters close a mass balance, with Bayes.",
    label: "Data reconciliation, and how Bayes helps",
    discipline: "Hydraulics & control", kind: "construction", status: "live",
    origins: ["engine", "assumption"],
    teaches: "Why noisy plant meters do not close a mass balance, and what to "
      + "believe instead -- read through Bayes from the first page: a prior "
      + "(what was known, at least the exact balances), a likelihood (what "
      + "the meters say) and a posterior (what is believed now), whose most "
      + "probable point is the weighted least squares answer and whose width "
      + "is narrower than its own meter's.  Then plant a gross error on any "
      + "meter and watch the frequentist chi-square and measurement tests "
      + "reject the snapshot and point at the meter, and the error smear "
      + "over its neighbours until the meter is taken out of service; add "
      + "yesterday's estimate as a prior; and set three answers side by "
      + "side -- classical, Bayes with a flat prior, Bayes with yesterday's "
      + "prior -- to see that Bayes represents and updates what is known.",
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
    id: "tear-streams", level: "core", blurb: "Choose which stream to cut when a flowsheet recycles.", label: "Tear streams (where to cut a recycle)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A recycle has no first unit, so one stream must be assumed -- "
      + "and WHICH one is decided by the order you declared the units in, "
      + "not by how many loops you can see.  Move a unit and watch the "
      + "streams flip from forward to backward, watch the tear count fall "
      + "when a reorder lets one cut open two cycles, and then read Choupo's "
      + "own refusal when the declaration is withdrawn: it finds the cycle, "
      + "names every unit on it, and still will not choose the cut for you.",
    theory: "ch:newton-tears",
  },
  {
    id: "linear-algebra-without-pain", level: "core", blurb: "Why Newton steps are linear solves: LU, pivoting, the bowl.",
    label: "Linear algebra without the pain",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["page", "assumption"],
    teaches: "Why a simulator is full of matrices: every Newton step solves "
      + "J dx = -F.  Seven steps in lay language, each a picture first and "
      + "a small figure you drag: two rulers crossing (the step), "
      + "elimination and LU as its RECEIPT (keep it, reuse it for a new "
      + "right-hand side), a tiny pivot losing every digit, the wobbly "
      + "table of an ill-conditioned system, why a column's block-"
      + "tridiagonal Jacobian is cheap, the bowl of a positive-definite "
      + "matrix (and the saddle when it fails), and steepest descent's "
      + "zigzag against conjugate gradient.  Every claim about the engine "
      + "carries the file and line it was read at.",
    theory: "ch:linear-algebra-without-pain",
  },
  {
    id: "relaxation", level: "core", blurb: "Why a recycle is iterated, and how a step factor tames it.",
    label: "Relaxation (the first rung of recycle numerics)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "A recycle is a fixed-point problem, and direct substitution "
      + "converges only when the loop gain is below 1 in magnitude.  Take "
      + "only a fraction w of each step and the slope becomes 1 - w + w a: "
      + "a small w tames an oscillating loop, and NO w rescues a runaway one. "
      + "Drag the gain and the factor on four live figures -- the cobweb, "
      + "the error per pass for direct, relaxed, Wegstein and Newton, the "
      + "(a, w) map -- then watch the real process03_recycle solved under "
      + "recycleRelaxation.  Wegstein is the same formula with the factor "
      + "chosen for you; Newton uses the whole slope and a line search.",
    theory: "ch:relaxation",
  },
  {
    id: "wegstein", level: "core", blurb: "Watch Wegstein accelerate a mixed tear vector, variable by variable.", label: "Wegstein acceleration (closing a recycle)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "How one accelerator serves a tear vector holding a molar flow, "
      + "a set of mole fractions and a temperature at once: it never compares "
      + "them.  Each variable gets its OWN secant slope and its own "
      + "coefficient, both dimensionless, both unchanged if you re-express "
      + "the variable -- and the page lets you check that on screen.  The "
      + "price is drawn beside it: n scalar secants are blind to the coupling "
      + "Newton's Jacobian sees, and the convergence TEST, unlike the step, "
      + "is not scale-free.",
    theory: "ch:wegstein",
  },
  {
    id: "active-set-qp", level: "advanced", blurb: "Follow the working set of a constrained quadratic program.",
    label: "Quadratic programming with constraints (active set)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "The hard part of a constrained quadratic is not the algebra -- "
      + "it is guessing which constraints the answer is pressed against. "
      + "Watch the working set change: a constraint ADDED when a step runs "
      + "into it, DROPPED when its multiplier goes negative, on the very "
      + "problem Choupo asserts to 1e-9 before every constrained "
      + "optimisation.  Then meet it for real, reconciling a laboratory water "
      + "analysis that does not balance on charge, where each law's Lagrange "
      + "multiplier IS the number of standard deviations it moved each "
      + "measurement.",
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
    id: "optimizers", level: "advanced", blurb: "Compare Nelder-Mead, SQP and MADS on a smooth and a stepped landscape.",
    label: "Three ways to optimise a flowsheet",
    discipline: "Flowsheeting & numerics", kind: "construction", status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Which optimiser to trust and how to read what it says: one problem "
      + "(a cost, a purity limit, a stage count beside a reflux ratio) drawn "
      + "whole, in a smooth and a stepped version, and Nelder-Mead, SQP and "
      + "MADS stepped on both.  Nelder-Mead compares values and takes no "
      + "constraint; SQP builds a quadratic model, honours the limit and "
      + "prints a Lagrange multiplier that is a shadow price, and on the "
      + "staircase its finite-difference slope is zero so it converges where "
      + "it started; MADS polls a mesh, keeps the integer whole and has a "
      + "convergence theory for non-smooth functions.  Then the shipped "
      + "integer-stages case optim06 read row by row, the multiplier checked "
      + "against the engine by moving the limit, and a decision card with "
      + "McKinnon's counter-example.  A last section sketches Bayesian "
      + "optimisation (a Gaussian-process model and expected improvement) "
      + "for the case where one simulation is the expensive thing, with the "
      + "engine's measured comparison against sqp stated in one sentence.",
    theory: "ch:sqp",
  },
  {
    //  HOW AN INTERIOR-POINT METHOD FINDS THE MINIMUM (2026-11-25): the iterations of
    //  Choupo-IP (src/solver/ip/) as pictures for a student with weak algebra: a
    //  cushion along the walls that deflates, a list of points never to go back to,
    //  a check that the ground is a bowl, and the Gibbs reactor's price tags.  A
    //  NOTES page; every number is a RECORDED engine run (the page runs nothing).
    id: "interior-point", level: "advanced", blurb: "See an interior-point optimizer work: cushion, filter, bowl check.",
    label: "How does an interior-point method find the minimum?",
    discipline: "Flowsheeting & numerics",
    kind: "notes", status: "live",
    origins: ["engine", "page", "reference"],
    teaches: "What the engine's interior-point optimizer does at each iteration, "
      + "told in pictures: a cushion (the barrier) along every wall that pushes the "
      + "iterates back and slowly deflates as the run closes on a wall; a list of "
      + "points the method must not be worse than (the filter) and the phase that "
      + "first gets back inside the rules (restoration); a check that the ground is "
      + "a bowl and not a saddle, with the stiffness added until it is (the inertia "
      + "correction); the Gibbs reactor's multipliers as the element potentials; why "
      + "a mixture needs no cushion on its gas species (review R1, with the table of "
      + "the finishing corrections); and a published test optimum that is not the "
      + "minimum.  Every number is a recorded run.",
    theory: "sec:ip-barrier",
  },
  {
    id: "least-squares", level: "core", blurb: "See what a fitted parameter is worth, and when it is not.",
    label: "Least squares: what a fitted parameter is worth",
    discipline: "Property data & parameters", kind: "construction",
    status: "live",
    origins: ["engine", "reference", "assumption"],
    teaches: "That Levenberg-Marquardt is the easy half.  Watch the damping "
      + "being repriced up and down on a real NRTL fit -- and then meet the "
      + "apparatus that makes the answer worth quoting: three measurements "
      + "withheld from the fitter by data flow rather than by rule, an "
      + "acceptance band declared with its reason BEFORE anything was "
      + "fitted, and a verdict published as a WORD.  Turn the band and watch "
      + "that word change while the residual does not move -- which is "
      + "exactly why a real curation declares it first.  The same run is "
      + "`validated` and NOT individually identifiable at once.",
    theory: "ch:lm",
  },
  //  COMMISSIONED 2026-09-27 (C15): how the Gibbs reactor SOLVES, not what it
  //  is -- `claus-gibbs` owns that, and this page links to it.  It sits on the
  //  numerics shelf because its question is the one that shelf exists for:
  //  how the simulator arrives at an answer.  Every iterate it draws is a row
  //  of the engine's own `newtonLog` (GibbsReactor.cpp / GibbsLog.cpp).
  {
    id: "element-potential", level: "advanced", blurb: "See how a Gibbs reactor solves with one potential per element.",
    label: "How a Gibbs reactor solves (element potentials)",
    discipline: "Flowsheeting & numerics", kind: "construction",
    status: "live",
    origins: ["engine", "assumption"],
    teaches: "That Choupo's Gibbs reactor never solves for its amounts: it solves "
      + "for ONE potential per element and the log of the total, M + 1 "
      + "unknowns however many species, with every species' stationarity "
      + "built into the change of variables -- so no amount can ever go "
      + "negative.  Watch the engine's own Newton, iterate by iterate: its "
      + "first step cut to 1/64 by the line search, then the digits doubling. "
      + "Check by hand that each species' chemical potential is the sum of "
      + "its atoms' potentials, which puts every reaction at equilibrium at "
      + "once.  See a liquid and a solid added not by a bigger Newton but by "
      + "a test on the gas answer and a one-dimensional search.  And meet "
      + "the feed on which the least-squares seed makes the Jacobian singular "
      + "at iteration 0, and the primal re-seed the engine announces.",
    theory: "ch:gibbs-reactor",
  },
  //  COMMISSIONED 2026-10-09 (DEV.md 4c C53), the first page about Choupo
  //  itself.  A NOTES page: it constructs nothing, it walks the real flash01
  //  case file by file, the engine's assembly move by move, and lets the
  //  reader break a copy and read the refusal.  First version, for Vitor's
  //  review ("Avanca que eu depois revejo e dou te feedback").
  {
    id: "case-assembly", level: "intro", blurb: "See how the dictionaries of a case assemble on disk.",
    label: "How dictionaries assemble a case",
    discipline: "How Choupo works", kind: "notes",
    status: "live",
    origins: ["engine", "assumption"],
    teaches: "What a Choupo case is on disk and how the engine puts it "
      + "together, on the real flash01 case: system/ says HOW, constant/ says "
      + "WITH WHAT, 0/ says FROM WHERE.  Click any file to see what it says "
      + "and the line of the engine that reads it, follow the assembly move "
      + "by move against the run's own log, see that topology is not state "
      + "and that a stream is fixed by N_c + 2 numbers, see what a run writes "
      + "back -- then break a copy of the case and read Choupo's refusal in "
      + "its own words.",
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
    id: "run-log", level: "intro", blurb: "Read a run's log: its header, iterations and verdict.",
    label: "How to read a run's log",
    discipline: "How Choupo works", kind: "notes",
    status: "live",
    origins: ["engine", "page"],
    teaches: "Where a run's log goes and how loud it is (verbosity 0 to 4, "
      + "measured), then the log itself, read on real runs in the browser: "
      + "the header and what was assembled, a unit's Newton iterations, a "
      + "convergence verdict in five numbers, a recycle whose units stay "
      + "quiet until the tear converges, the balances, and the two blocks at "
      + "the end.  Every line is coloured by the marker the engine printed "
      + "it with, and a click names the line of the engine that printed it. "
      + "And the three messages a student must tell apart -- an advisory, a "
      + "divergence, a refusal -- with the exit codes 0, 1 and 2 and what "
      + "each asks you to do.",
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
    id: "front-end-loading", level: "intro", blurb: "See how industry stages a design behind decision gates.",
    label: "Front-End Loading: how industry stages a design",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "How an owner buys a process design in stages separated by "
      + "gates (Front-End Loading, FEL), with FEED / basic engineering as "
      + "the engineering work inside FEL-3, and why sources number the "
      + "stages differently; what each stage decides, at what simulation "
      + "fidelity, with which deliverables and which AACE 18R-97 estimate "
      + "class; the range of ranges drawn as overlapping bands around your "
      + "own point estimate; why separated bands are sufficient, not "
      + "necessary, to choose between two options (correlated errors, the "
      + "difference estimated directly, expected cost and risk); and where "
      + "Choupo stands at "
      + "each stage, from the ammonia ladder to the ammonia base case.",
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
    id: "process-safety", level: "intro", blurb: "Remove the hazard before you pile protective layers on it.",
    label: "Process safety: remove the hazard before you add a layer",
    discipline: "Process safety", kind: "notes",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "Why every protective layer is itself a system that can fail (Gall "
      + "beside Kletz), read through Flixborough and Bhopal. Stoessel's "
      + "cooling-failure scenario run by the engine on a fictitious "
      + "reaction: accumulation, MTSR, the class of the scenario against "
      + "the class of the process, the margin to the bubble point, on a "
      + "batch and dosed, with a dosing vessel sized so its whole content "
      + "cannot take the reactor past its limits. A 50 bar ammonia loop that "
      + "carries about four times as much ammonia in the recycle stream, which the "
      + "engine cannot call safer from its inventory alone.",
    theory: "ch:batch-adiabatic",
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
    id: "overpressure", level: "core", blurb: "Pick the credible overpressure scenario that sizes a relief device.",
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
    id: "pool-fire", level: "core", blurb: "Compute how far a pool fire's radiation reaches.",
    label: "Pool-fire radiation and the distance it sets",
    discipline: "Process safety", kind: "construction",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "How far a pool fire's radiation reaches, built from the fuel "
      + "up: the heat of combustion from the catalogue's formation "
      + "enthalpies, the Burgess burning rate calibrated on one public-domain "
      + "NIST measurement and checked on another, the flame height by Thomas "
      + "and by Heskestad against measured heights, the emissive power by "
      + "energy and by Mudan and Croce's smoke correlation (and why it does "
      + "not fit a methanol flame), the point-source and solid-flame models "
      + "side by side -- apart near the fire, the same law far away -- and "
      + "the still-air distance to four published thresholds, each with the "
      + "receiver and exposure its source states, set beside the separation "
      + "the acetic-acid plant's layout declares -- a consequence for one "
      + "scenario, not a risk and not a certified siting distance.",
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
    id: "stack-dispersion", level: "core", blurb: "Find the stack height that keeps ground concentration under a limit.",
    label: "How tall must the stack be? Gaussian plume dispersion",
    discipline: "Process safety", kind: "construction",
    status: "live",
    origins: ["engine", "page", "reference", "assumption"],
    theory: "ch:stack-dispersion",
    teaches: "How tall a stack must be so the gas it emits reaches the "
      + "ground diluted enough: the Gaussian plume with the ground's "
      + "reflection derived as an image source, Pasquill's six weather "
      + "classes from Turner's day-and-night key, Briggs' spread curves for "
      + "open country and town, Briggs' buoyant plume rise, the ground "
      + "maximum and where it falls, and the least stack height for a limit "
      + "you declare, beside the good-engineering-practice height against "
      + "building downwash. Four live figures: the class picker, the plume "
      + "in side view with its image, the ground concentration of all six "
      + "classes, and a plan view with a fence. The flue gas of a Gibbs "
      + "reactor is read from a run. Which coefficients were read and which "
      + "were not is stated on the page.",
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
    id: "bund", level: "core", blurb: "Size a bund as a passive barrier among the protection layers.",
    label: "Secondary containment: designing a bund",
    discipline: "Process safety", kind: "construction",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "Why a plant limits the consequences of a failure: the bund as a "
      + "passive barrier among the layers of protection. Every cubic metre "
      + "of a spill accounted for (tank, bund, over the wall, drain); "
      + "geometric, net and useful capacity; displacement, slope, freeboard "
      + "and rain. The 110 % / 25 % rule as a teaching example traced to "
      + "HSE guidance, never a universal obligation. A rupture, a leak and "
      + "a drain left open, integrated in time, and an exercise on three "
      + "tanks.",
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
    id: "plant-layout", level: "core", blurb: "Decide where each item stands by safety, access and pipe.",
    label: "Plant layout: where each item stands, and why",
    discipline: "Process design & economics", kind: "construction",
    status: "live",
    origins: ["engine", "assumption"],
    teaches: "That a plot plan is a set of decisions about distance -- "
      + "safety (the domino effect), pipe and access (a tube bundle must be "
      + "pulled out along its own axis); what a separation distance is, why it "
      + "is keyed on pairs of equipment kinds and must say whether it is "
      + "measured edge to edge or centre to centre, and why Choupo ships no "
      + "spacing table (the published ones grant no redistribution, so the "
      + "case declares its own, with a source); a guided exercise on the "
      + "ammonia loop's declared plan, checked by the engine in the browser: "
      + "a short distance announced, an overlap refused; the prevailing wind "
      + "(ignition sources upwind of releases) and the hazardous-area zones "
      + "0, 1 and 2 as envelopes the case declares; and what the model does "
      + "not do -- pipe cost and pressure drop (the engine routes and measures "
      + "the pipes, and the page shows their lengths), structures, drainage.",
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
    id: "gmp-layout", level: "core", blurb: "Lay out a tablet plant's rooms, air grades and routes.",
    label: "The GMP interior of a tablet plant: rooms, air and the ways through them",
    discipline: "Process design & economics", kind: "construction",
    status: "live",
    origins: ["engine", "assumption"],
    teaches: "That a pharmaceutical plant is laid out inside a building: EU GMP "
      + "Annex 1 cleanliness grades as this example declares its "
      + "oral-solid-dose rooms, the pressure cascade, cascade, bubble and "
      + "sink airlocks, gowning, containment of a potent ingredient, and "
      + "one-way personnel, material and waste flows. The solvent suite as "
      + "a declared ATEX zone and escape as reachability, each an exercise "
      + "on a teaching building the engine checks in the browser. Air "
      + "changes, doors and travel distances are not modelled.",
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
    id: "materials", level: "core", blurb: "Choose materials of construction, seals and gaskets by the Pareto.",
    label: "Materials of construction, seals and gaskets: the Pareto, and how to choose",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "assumption"],
    teaches: "Why the material of every wall decides a plant -- corrosion, "
      + "strength at temperature, toughness, cost; the Pareto of the materials "
      + "chemical plants are built from, as a teaching ordering: carbon steel "
      + "first and why, austenitic stainless (304/316, molybdenum against "
      + "chlorides), duplex, nickel alloys, titanium, copper alloys in "
      + "exchangers, aluminium in the cold, linings, non-metallics and "
      + "refractories; the metallurgy behind it -- ferrite and austenite, "
      + "carbon in iron, the ductile-brittle transition, creep, the weld and "
      + "its heat-affected zone, sensitisation and the L grades, passivity; "
      + "how a material is chosen -- corrosion allowance and the wall, the "
      + "temperature window, chloride stress-corrosion cracking, pitting, "
      + "hydrogen embrittlement and high temperature hydrogen attack, "
      + "ammonia stress-corrosion cracking of carbon steel, and the material "
      + "factor in the cost; pump seals, gaskets, packing and elastomer "
      + "compatibility; and what Choupo does with a material, on a bench "
      + "where the engine re-sizes and re-prices one vessel for every "
      + "material record in the tree.",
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
    id: "route-screening", level: "core", blurb: "Screen routes to a product cheapest filter first.",
    label: "Screening routes to a product (methanol)",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That routes to a product are screened on paper in order of "
      + "cost, cheapest filter first: the stoichiometric gross margin, the "
      + "atom economy, the equilibrium limit at the catalyst's temperature, "
      + "the heat to remove, and whether the product is where the atoms go "
      + "when every species is allowed; that direct oxidation of methane "
      + "passes the first four, though it removes the most heat (127 kJ/mol "
      + "of methanol against 98 and 59) and only ties the best atom "
      + "economy, and fails the fifth, because the combustion "
      + "products lie far below methanol in Gibbs energy; that the "
      + "remaining questions (Safety, Environmental, Legal, Economics, "
      + "Control, Throughput) need no rate constant; and that the rate law "
      + "is bought last, for the one route that survives.",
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
    id: "sines-pta", level: "core", blurb: "Read the risks of a real plant's appraisal from public documents.",
    label: "Economic appraisal and project risk: lessons from the Sines PTA plant",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "The importance of economic appraisal, contractual robustness and "
      + "downside analysis, read from risks and outcomes recorded in public "
      + "documents on a world-scale PTA plant: why the price of PTA, the "
      + "paraxylene it is made from and the conversion cost are analysed "
      + "together, with the spread as the central measure of the margin; a "
      + "capital cost stated seven times with different perimeters; an "
      + "offtake contract whose 450 kt/yr is a maximum, not a guaranteed "
      + "purchase, against a 700 kt/yr plant; a simplified pre-tax, "
      + "unfinanced appraisal you move, with its break-even spread and a "
      + "tornado, labelled an illustrative teaching scenario; the risks the "
      + "lender's risk department recorded, each read as risk identified, "
      + "condition recommended, what the documents record about the decision, "
      + "and later outcome; and ten loss and price figures, each defined, "
      + "that overlap and must not be added.",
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
    id: "ip-strategy", level: "intro", blurb: "Decide between a patent and a trade secret.",
    label: "Intellectual property as competitive strategy",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "Patent or trade secret as a decision: can it be "
      + "reverse-engineered, can infringement be detected, how long it "
      + "lasts against the 20-year term, what filing costs. The clock a "
      + "filing starts (priority year, 18-month publication, the PCT's 30 "
      + "months), IP as a weapon and its counter-moves, the Unified Patent "
      + "Court, employee inventions, and the limits. Worked cases from "
      + "Whittle to the reverse-osmosis membrane patents of Loeb and "
      + "Sourirajan and Cadotte. Not legal advice.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-10-31 (DEV.md 4c C191 A); the graph it draws is the
  //  curated record data/standards/routes/ (docs/design/the-tree-of-
  //  chemistry-is-a-record.md), the architect's message is in its README.
  //  A NOTES page with no engine run: the numbers are stoichiometric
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
    id: "tree-of-chemistry", level: "intro", blurb: "See commodity chemicals as one tree from eleven roots.",
    label: "The tree of chemistry: a hundred products, eleven roots",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "That the commodity chemicals are one tree: seven organic roots "
      + "(ethylene, propylene, the C4s, benzene, toluene, the xylenes, "
      + "synthesis gas with methanol) and four inorganic ones (ammonia, "
      + "sulfuric acid, chlorine with caustic, the nitric and phosphoric "
      + "acids), read three ways from one graph of balanced routes: depth "
      + "(the kilograms of each raw material behind a kilogram of PVC, phenol "
      + "or methanol, as a band, never a point), convergence and forced "
      + "co-production (the acetone that follows every phenol, the slate a "
      + "cracker cannot refuse), and the tree of 2050 (hydrogen per carbon "
      + "derived from the stoichiometry) -- and that the sustainable "
      + "transition replaces the roots, not the leaves.  Every yield band is "
      + "the curator's estimate and the page draws it as one.",
    theory: "ch:balances",
  },
  //  COMMISSIONED 2026-11-02 (DEV.md 4c C195, the architect's scope after
  //  Vitor: in the pharmaceutical industry the market is "muito influenciado
  //  pelas patentes e pelos genericos").  A NOTES page with no engine run:
  //  the volume and price per year are arithmetic on curves the student
  //  declares and can edit (origin `page`); the points a published study
  //  states (FDA 2019; EC 2009) are `reference` and every other point is
  //  `assumption`, each with its reason (docs/design/patent-expiry-and-
  //  generic-entry.md).  NOT a freedom-to-operate analysis, said first.
  //  ON THIS SHELF because it sits upstream of the plant's economics: what
  //  `rampUp` and the one `price` of the case should be.  `theory` is the
  //  discounted-cash-flow chapter, whose present value the page uses.
  {
    id: "patent-expiry", level: "intro", blurb: "See how patent expiry and generic entry reshape price.",
    label: "Patent expiry and generic entry",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "That a generic drug plant is designed for a market its "
      + "originator's patent calendar creates: the price falls with the "
      + "number of generic producers (or with time), the volume moves to "
      + "the generics along a second curve, and the newcomer wins a share "
      + "of it -- all declared as editable curves whose points are marked "
      + "stated (a published study gives that number) or assumed -- and "
      + "what the case's economics reads from them (a rampUp list and one "
      + "discounted-volume-weighted price), with the revenue at risk if the "
      + "entry is a year or two late or the erosion deeper.  Not a "
      + "freedom-to-operate analysis.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-11-02 (DEV.md 4c C210, synthesis items E7 and E8 of
  //  docs/reviews/2026-11-02-pif-reports-synthesis.md).  Two NOTES pages for
  //  the pharmaceutical-plant project groups, no engine run, beside
  //  `patent-expiry`: the arithmetic of the economics chapter and the
  //  demand forecast upstream of it.
  {
    id: "economics-errors", level: "core", blurb: "Spot eight recurring mistakes in a plant economics chapter.",
    label: "Ways a pharmaceutical-plant economics goes wrong",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "assumption"],
    teaches: "Eight mistakes that recur in a plant-design economics "
      + "chapter -- a sold quantity that is not the plant's production, a "
      + "break-even on another revenue than the NPV's, tax charged on sales "
      + "instead of taxable income, a royalty outside its patent window, "
      + "three working capitals that differ by an order of magnitude, a "
      + "discount rate mistaken for the cause of an IRR, a utility bill in "
      + "the wrong units, an undeclared cost per square metre -- each as the "
      + "wrong and the right calculation side by side on the same editable "
      + "inputs, with what Choupo does about it read from the engine, and "
      + "where it does nothing, the statement that you must check it.",
    theory: "ch:economics",
  },
  {
    id: "demand-forecast", level: "core", blurb: "Compare three forecast methods on one editable demand history.",
    label: "Demand forecast for a drug product",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "assumption"],
    teaches: "That a demand forecast is an assumption with a method behind "
      + "it, not a measurement: three methods side by side from one "
      + "editable history -- a trend regression with its fit statistics and "
      + "prediction band, daily doses times prevalence times treatment "
      + "share, and a market-share penetration curve -- with a units check "
      + "that refuses to mix thousands and millions, the capacity factor "
      + "made explicit as an assumption beside the sold quantity and the "
      + "market, and the yearly volume in the keys and units the batch "
      + "plan's economics reads (streamFactor, rampUp).",
    theory: "ch:economics",
  },
  {
    id: "plant-cost", level: "core", blurb: "Estimate what a plant costs to build and why methods disagree.",
    label: "What a plant costs to build",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "How to put a number on the capital to build a plant from a "
      + "list of equipment, and why the methods disagree: Lang's "
      + "multiplier (his three factors, cited), a factored estimate in "
      + "which every fraction is the student's input with a pointer "
      + "to the book that tabulates it beside it, and Choupo's bare-module route read "
      + "from the engine, side by side with their spread; the working "
      + "capital by three methods with the spread printed; and a loan "
      + "year by year with the interest during construction.  A pharmaceutical "
      + "tablet plant is one of the two example lists.  Not a risk "
      + "analysis, and a factor is not a quote.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-11-03 (DEV.md 4c C212, item B): the economic
  //  evaluation of a plant, for chemical engineering with a pharmaceutical
  //  plant as one example.  A NOTES page, no engine run, beside
  //  `economics-errors`.
  {
    id: "plant-running-cost", level: "core", blurb: "Turn balances and investment into a cost of production and verdict.",
    label: "What a plant costs to run, and when it pays",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "reference", "assumption"],
    teaches: "How the balances and the investment of one plant become a "
      + "verdict: the cost of production itemised (direct, indirect, fixed, "
      + "general) with each factor a declared input and a pointer "
      + "to the book that tabulates it, set against Choupo's three-term COM_d "
      + "on the same bills; the crew from shifts and hours; depreciation by "
      + "asset class against one straight line; fixed and variable costs "
      + "and the break-even capacity; the cash flow with a discount rate "
      + "built from components, NPV, IRR and discounted payback; a "
      + "one-at-a-time sensitivity with elasticities; and the market "
      + "arithmetic (price index, currency, apparent consumption, FOB and "
      + "CIF, unit margin). Each engine statement carries the line it was "
      + "read at, and what Choupo does not compute is said.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-11-03 (DEV.md 4c C212, the market side): where to
  //  build, which route, and what the product sells for at the plant gate.
  //  A NOTES page, no engine run; ships no weight, margin or tax rate.
  {
    id: "site-process-price", level: "core", blurb: "Rank sites and processes before the cost pages begin.",
    label: "Where to build it, what to make, and what it sells for",
    discipline: "Process design & economics", kind: "notes",
    status: "live",
    origins: ["page", "assumption"],
    teaches: "The market-side decisions that come before the cost pages: a "
      + "weighted-criteria matrix for choosing a site, with the weight at "
      + "which the ranking changes for each criterion; a method for reading "
      + "patents for a route, and a patent example turned into a mass basis "
      + "per kilogram of product, a yield and a cycle time; and the margin "
      + "chain between the shelf price and the ex-factory price, computed "
      + "down and back up from stages the student declares. A "
      + "pharmaceutical product is the example. No weight, margin or tax "
      + "rate is shipped, and nothing here is legal advice or a market study.",
    theory: "ch:economics",
  },
  //  COMMISSIONED 2026-11-08 (DEV.md 4c C249 c, Vitor: "esquemas visuais
  //  com graficos manobraveis"): how a multi-product plant is organised and
  //  where a continuous machine sits in a lot regime, with the Gantt chart
  //  LIVE.  TWO HALVES, said on the page: a toy recomputed in TypeScript
  //  (held by a test to what the engine published for two cases) and the
  //  engine's own published plans drawn with the same bars.
  {
    id: "campaign-plan", level: "core", blurb: "Move a live Gantt chart: lots, campaigns, limiting stage and hours.",
    label: "How a batch plant is organised: lots, campaigns and the Gantt chart",
    discipline: "Process design & economics", kind: "construction",
    status: "live",
    theory: "sec:campaign-ledger",
    origins: ["engine", "page", "reference", "assumption"],
    teaches: "How a plant makes several products in lots: the stages of a "
      + "train, the lot as the unit QC releases, the cycle of each stage and "
      + "the limiting one, parallel units in and out of phase, campaigns and "
      + "changeovers against the year's available hours, a continuous spray "
      + "dryer inside a lot regime, and the order of two or three products "
      + "with cleans that depend on the direction. A toy plant redraws its "
      + "Gantt chart as you move the sliders, and the plans the engine "
      + "published for an apalutamide and a donepezil plant are drawn with "
      + "the same bars. One train and no stores; the order is listed, never "
      + "optimised.",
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
    id: "solvent-mixture", level: "core", blurb: "Choose a solvent or blend by Hansen distance.",
    label: "Choosing a solvent, or a solvent mixture",
    discipline: "Thermodynamics", kind: "selection", status: "live",
    origins: ["engine", "reference", "assumption"],
    teaches: "Which solvent, or which blend of two, for a given substance: "
      + "Hansen's three parameters with the temperature they were placed "
      + "at, the distance of a solvent from the solute's sphere and the "
      + "relative energy difference where a radius was measured, the "
      + "volume-fraction mixture rule as a checked rule of thumb, and the "
      + "phase check that refuses to average a pair the activity model "
      + "finds two-phase -- the student predicts the best composition "
      + "before the engine's curve is shown, on a synthetic pair whose "
      + "minimum sits at 50:50 by construction, then meets Hansen's own "
      + "polystyrene with hexane + acetone (better than either) and hexane "
      + "+ nitromethane (the rule likes it, UNIFAC refuses it), beside the "
      + "dissolution ratings he recorded; and the sentence that a small "
      + "distance is a compatibility indicator, never a saturation "
      + "concentration.",
    theory: "ch:hansen-mixture",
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
    id: "calculated-to-bought", level: "core", blurb: "Round an exchanger, pipe and driver up to what you can buy.",
    label: "From the calculated to the bought",
    discipline: "Process design & economics", kind: "construction", status: "live",
    origins: ["engine", "page", "assumption"],
    teaches: "That a calculation yields a minimum specification and a purchase yields a size: "
      + "a condenser designed by the engine with a margin you set and a stock of tube lengths "
      + "and shells the case declares, the calculated, required and bought areas side by side "
      + "with the cost priced on the bought one; the margin as a decision about an uncertainty "
      + "you must name, with the cheapest swept margin that covers it; the pipe's next nominal "
      + "size and the flow area it adds over the smallest bore the velocity window allows; and "
      + "the compressor driver's margin with a frame ladder you declare.",
    theory: "sec:hx-bought",
  },
  //  COMMISSIONED 2026-11-25 (DEV.md 4c C511): a plate-and-frame press has a
  //  dead time; the average rate over a whole cycle peaks, and flatly.  The
  //  engine's own press (filter02_caco3_pressWashing) gives K_p, B, the wash
  //  and the cycle; the curve is algebra on them (filterCycle.ts) and six more
  //  engine runs of the same case sit on it.
  {
    id: "filter-press-cycle", level: "core", blurb: "Find the cake size that gives a press its best rate.",
    label: "When do I open the press?",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "The filter-press cycle: Ruth's constant-pressure law (t/V a straight line in V, its "
      + "slope and intercept the engine's own K_p and B), the cycle as filtration, washing and a dead "
      + "time, and the average rate over the whole cycle, which has a maximum where the time that "
      + "grows as V squared equals the dead time.  The page moves the dead time and draws the average "
      + "rate against the volume per cycle with six engine runs of the case on the curve, marks the "
      + "optimum and the case's own cycle, and shows how flat the peak is: opening at half or at twice "
      + "the best volume loses exactly the same share.",
    theory: "sec:cakeFilter-batchPress",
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
  //  COMMISSIONED 2026-11-25 (SESSIONS.md, the how-many-phases EduTool): at
  //  fixed T and P equilibrium is the GLOBAL minimum of G; equal fugacities are
  //  only necessary (the trivial K = 1 pair, a local split, the wrong number of
  //  phases also meet them) and Michelsen's tangent-plane test decides whether a
  //  phase is absent.  Every curve is a table of the engine's own run of
  //  tutorials/props/scan/binary04_tangent_plane_water_nbutanol (the optional
  //  `stability` block of propertyScanBinary).
  {
    id: "how-many-phases", level: "advanced", blurb: "Find out why equal fugacities do not prove a split.",
    label: "How many phases? Gibbs energy and the tangent plane",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "Why equilibrium is the global minimum of the Gibbs energy and equal fugacities are only "
      + "necessary: the molar Gibbs energy of mixing of water and n-butanol with its two humps, the common "
      + "tangent through the two coexisting liquids and the lever rule on a feed you move, the activities "
      + "whose equality has a trivial solution and a true one, and Michelsen's tangent-plane distance along "
      + "a trial composition, negative somewhere when a phase is absent.  Every curve is the engine's own "
      + "run of a propertyScanBinary case; the page adds the lever rule and the tangent algebra.",
    theory: "sec:tangent-plane",
  },
  //  C547 (2026-11-30): the pure-fluid chapter of the Phase equilibrium family.
  //  The whole loop is the page's live algebra on the Peng-Robinson cubic with
  //  the engine's constants (gui/src/case/twoRoots.ts); the engine's part is a
  //  RECORDED choupoProps scan of pure propane (vapour-label Z along six
  //  isotherms, the cubic's own saturation pressure, the pseudo-root advisory),
  //  written by bin/curate/c547_two_roots_table.py.
  {
    id: "two-roots", level: "core", blurb: "See why a cubic gives two roots, and which the engine takes.",
    label: "Why does a fluid have two roots? The loop, the spinodals, equal areas",
    discipline: "Separations & phase equilibria", kind: "construction", status: "live",
    origins: ["engine", "page"],
    teaches: "Why a cubic equation of state returns three volumes at one temperature and pressure and what "
      + "each is: the van der Waals loop of a subcritical isotherm of propane on Peng-Robinson, the two "
      + "spinodals where the slope of the isotherm changes sign and the unstable stretch between them, "
      + "Maxwell's equal areas as the equality of fugacity that fixes the model's vapour pressure, the "
      + "metastable superheated liquid and subcooled vapour between saturation and spinodal, and the "
      + "engine's root picker: the root of the phase it was asked for, and a labelled pseudo-root at the "
      + "spinodal where that phase has stopped existing.  The loop is the page's algebra with the engine's "
      + "constants; the vapour-label roots, the saturation pressure and the advisory are a recorded engine run.",
    theory: "sec:cubic-two-roots",
  },
];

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
  + "tools run Choupo's C++ engine in your browser and set the method's answer "
  + "beside the engine's; others work a closed form on the page, quote a cited "
  + "source or a recorded run, or start from assumptions you set -- and every "
  + "result says which.  Property surfaces (T-x-y, γ, Psat) live in Explore; "
  + "the split criterion: method-construction → EduTools, property-surface → "
  + "Explore.";

/** The four origin words and their meanings, re-exported so the homepage's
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

/** Boot tool from the URL: `?workspace=methods&tool=<id>` (the contract), or
 *  the legacy Explorer deep-link `?explore=mccabe` WITHOUT a `&key=` stash
 *  (with a key it is the analyzer pop-out tab, which AppShell routes first). */
export function bootTool(): MethodToolId | null {
  if (typeof window !== "undefined") {
    const q = new URLSearchParams(window.location.search);
    if (q.get("explore") === "mccabe" && !q.has("key")) return "mccabe";
    const t = q.get("tool");
    if (METHOD_TOOLS.some((m) => m.id === t && m.status === "live"))
      return t as MethodToolId;
    // `&path=<id>` without a tool opens that sequence's first step.
    const p = pathById(q.get("path"));
    if (p) return p.steps[0]!.tool;
    // `&family=<id>` opens that family's first chapter.
    const f = familyById(q.get("family"));
    if (f) return f.steps[0]!.tool;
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
  return step && q.get("tool") === bootTool() ? step : null;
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

/** Open a tool AT a chapter (the Find, a deep link, a "continue to"). */
export function openMethodToolAt(id: MethodToolId, chapterKey: string | null): void {
  setActiveMethodTool(id);
  if (chapterKey) {
    chapterRequest = { tool: id, key: chapterKey, seq: ++chapterSeq };
    setMethodChapterInUrl(chapterKey);
    for (const fn of listeners) fn();
  }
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

/** Return to the EduTools HOME (DEV.md 4c C251): leave any guided sequence and
 *  close the open tool, so the workspace shows its home again. */
export function goToEduToolsHome(): void {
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
