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

import { guideUrl } from "../help/guideLinks.js";

/*---------------------------------------------------------------------------*\
  modelDocs -- pull the prose that DESCRIBES a unit-op's model out of
  docs/ai/unit-ops.md, so the unit's Internals "Model" tab can SHOW the
  description inline (glass-box: the student reads what equations the unit
  solves right where they inspect it), with a pointer to the deeper theory.

  unit-ops.md documents each built-in under a `### \`<type>\`` heading; we
  slice from that heading to the next `### ` heading.  One copy in the bundle.
\*---------------------------------------------------------------------------*/

// Raw text of the unit-op catalogue (Vite reads it via server.fs.allow: ['..']).
const UNIT_OPS = import.meta.glob("../../../docs/ai/unit-ops.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

function catalogue(): string {
  const key = Object.keys(UNIT_OPS)[0];
  return (key ? UNIT_OPS[key] : "") ?? "";
}

// The `### <type>` section (heading + body, up to the next `### `), or null.
// Matches `### \`cstr\``, `### cstr`, with the type token anywhere in the line.
export function modelSection(type: string): string | null {
  if (!type) return null;
  const text = catalogue();
  if (!text) return null;
  const lines = text.split("\n");
  const re = new RegExp("^###\\s.*\\b" + type.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b");
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i] ?? "")) { start = i; break; }
  }
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^###\s/.test(lines[i] ?? "")) { end = i; break; }
  }
  return stripAcceptanceRegions(lines.slice(start, end)).join("\n").trim();
}

// The generated "what this unit accepts" region (bin/curate/
// gen_unit_acceptance_docs.py) is drawn from its JSON twin
// (case/unitAcceptance.ts), so the raw text drops it rather than show it
// twice -- markers included, which a plain-text panel would print verbatim.
function stripAcceptanceRegions(lines: string[]): string[] {
  const out: string[] = [];
  let inside = false;
  for (const l of lines) {
    if (/^<!-- BEGIN GENERATED unit-acceptance /.test(l)) { inside = true; continue; }
    if (/^<!-- END GENERATED unit-acceptance /.test(l)) { inside = false; continue; }
    if (!inside) out.push(l);
  }
  return out;
}

// Unit-op type -> the Theory Guide named destination (\label in the .tex,
// surfaced as a PDF dest by hyperref's destlabel option).  The URL itself is
// built by `help/guideLinks` (the ONE home): it opens Choupo's own viewer page
// at that exact section, never a bare .pdf the browser might download.
// EVERY registered unit-op type maps to its Theory-Guide section.  Keep this in
// sync with registerBuiltins() (src/unitOperations/UnitOperation.cpp) -- every
// unit a student can place must point at the chapter that derives its model.
const THEORY_DEST: Record<string, string> = {
  // reactors
  cstr: "ch:cstr",
  pfr: "ch:pfr",
  // the post-processing sizer of a catalyst converter's ONE pressure shell (C440): the beds' kinetic rate, Eq 39/40 and its 150 atm clamp, the wall
  converterShell: "sec:converter-shell",
  // the post-processing sizer of a relief valve on an item already sized: the declared causes, the area equations, the governing one (C645)
  reliefValve: "sec:relief-valve-sizing",
  gibbsReactor: "ch:gibbs-reactor",
  // the declared-reaction equilibrium reactor is derived inside the Gibbs-reactor chapter (same minimisation over the extents; its start is sec:equil-start)
  equilibriumReactor: "ch:gibbs-reactor",
  REquil: "ch:gibbs-reactor",
  // spec-driven (non-kinetic) reactors: outlet fixed by a user conversion
  // (RStoic) or by mass yields (RYield).  No kinetics -- the outlet is a pure
  // stoichiometric / yield balance.  The conversion reactor has its own chapter
  // (extent from a specified conversion, contrasted with the Gibbs reactor).
  // yieldReactor is mass-yield distribution (no kinetics, no free energy) -- it
  // belongs with the spec-driven conversion reactor, NOT the Gibbs free-energy
  // minimiser (sending a student there mis-teaches the mechanism).
  conversionReactor: "ch:conversion-reactor",
  yieldReactor: "ch:conversion-reactor",
  batchReactor: "ch:batch-adiabatic",
  // the 1-D fixed bed (choupoBatch): its finite-volume balance; the scheme's
  // words open their own equations (SLOT_MODEL_DEST, C375).
  fixedBedAdsorber: "sec:fixed-bed",
  dynamicCSTR: "ch:dyn-cstr",
  dynamicTank: "ch:dyn-tank",
  // distillation / gas contacting
  distillationColumn: "ch:distillation",
  column: "ch:distillation",
  shortcutColumn: "ch:fug",
  FUG: "ch:fug",
  absorber: "ch:absorber",
  stripper: "ch:absorber",
  packedAbsorber: "sec:packedAbsorber",
  // flash + saturation
  flash: "ch:flash",
  isothermalFlash: "ch:flash",
  //  NOT `ch:flash`.  That label sits on a section titled "Isothermal flash,
  //  vapour-liquid", and `adiabaticFlash` is a DIFFERENT engine class -- so
  //  a student clicking "Theory -- the section deriving this unit" on an
  //  adiabatic drum landed on the derivation of the isothermal one, under a
  //  link promising it derived theirs.  Vítor found it on the first case a
  //  student runs.
  //
  //  A SHARED DESTINATION IS HONEST ONLY WHEN ITS HEADING COVERS EVERY TYPE
  //  THAT LANDS ON IT.  Measured across the whole table: 54 mapped types,
  //  28 destinations, 17 of them shared -- and every other share passes that
  //  test by its own heading ("compressors, turbines, pumps"; "cyclone, bag
  //  filter, ideal splitter"; "boiler / condenser"), or is an umbrella that
  //  names none of them on purpose ("The simple unit operations").  This was
  //  the only one that named ONE sharer and excluded another.
  //
  //  The adiabatic flash IS derived, inside that same chapter: the outer
  //  Newton in T around the isothermal kernel, whose two-loop figure carries
  //  the derivation in its caption.  `destlabel=true` (docs/preamble.tex)
  //  makes every \label a PDF named destination, so this resolves without
  //  touching the guide.
  adiabaticFlash: "fig:adiabatic-flash-loops",
  //  C682: a refused saturation point near the critical point is read on the
  //  traced phase envelope, and `dewT` reads a dew PRESSURE from `T`; that
  //  section states the verdict they share and the fallback.
  bubbleT: "sec:saturation-on-envelope",
  dewT: "sec:saturation-on-envelope",
  // membrane
  spiralWoundModule: "ch:membrane",
  membraneSW: "ch:membrane",
  spiralWound: "ch:membrane",
  // heat transfer
  heatExchanger: "sec:hx-design",   // rating + design + dP (the richer section)
  // multi-stream HX (MHeatX): N hot + M cold inside one adiabatic shell -- a
  // CHECKER not a solver (user furnishes all T_out, unit verifies Sum Q = 0 and
  // reads the internal pinch off pooled hot/cold composite curves).
  multiStreamHX: "ch:mheatx",
  MHeatX: "ch:mheatx",
  evaporator: "ch:evap-mode2",
  // dome-crossing phase change (boiler / condenser are aliases): wraps the
  // isothermal-flash (vf, x, y) kernel + dome-aware enthalpy, Q is the result.
  phaseChanger: "ch:phase-changer",
  boiler: "ch:phase-changer",
  condenser: "ch:phase-changer",
  // rotating + electrical
  compressor: "ch:rotating",
  turbine: "ch:rotating",
  ejector: "sec:ejector-unit",
  pump: "sec:pump-selection",   // choosing a pump: the generic estimates and the maker's curve (C441); the unit's chapter is ch:rotating
  pressureExchanger: "sec:pressure-exchanger",
  electricLoad: "ch:simple-ops",
  // solids
  cyclone: "sec:cyclone",
  bagFilter: "ch:solids-sep",
  gasSolidSplitter: "ch:solids-sep",
  declaredSeparator: "sec:declared-separator",  // removal fractions the case states, balances and duty only (C1012 E10)
  crystalliser: "ch:crystalliser",
  batchCrystalliser: "ch:crystalliser",
  coolingTower: "ch:coolingTower",   // Merkel enthalpy driving force
  sprayDryer: "ch:drying",
  evaporativeDryer: "sec:evaporative-dryer",   // free-moisture dryer: wet-bulb floor, three limits
  psa: "sec:psa",                              // equilibrium PSA shortcut
  tsaTwinBed: "sec:tsa-twin-bed",              // TSA twin bed regeneration duty
  storageTank: "sec:storage-tank",             // steady inventory
  solidDryer: "ch:drying",
  batchDryer: "ch:drying",     // the tray's two periods; its solid-temperature word opens sec:batch-dryer-solid-T
  convectiveDryer: "sec:dryer-flow-arrangements",   // co-, counter- and cross-flow: the balances, the driving force, the book's equations
  // batch / control
  batchStill: "ch:rayleigh",
  still: "ch:rayleigh",
  batchAccumulator: "ch:rk4-packed",
  batchDiafilter: "sec:batch-diafiltration",   // three liquids, three densities; the washout law
  // simple plumbing
  mixer: "ch:simple-ops",
  reagentDoser: "sec:reagent-doser",   // the dose-to-pH law (sec:dose-to-ph) on a stream, its energy route; T_out includes the heat of the aqueous reactions, sec:reactive-reaction-heat (C629, C631)
  splitter: "ch:simple-ops",
  heater: "ch:simple-ops",
  valve: "ch:simple-ops",
  // hydraulics: the dedicated Darcy-Weisbach chapter (mechanical-energy
  // balance, laminar 64/Re + Colebrook/Haaland/Churchill turbulent factor,
  // minor losses, static head) -- pressure drop is a computed RESULT.
  pipe: "ch:hydraulics-pressure",   // the pipe chapter (it pointed at the TRAY hydraulics chapter, ch:hydraulics); C421 (7) adds its non-Newtonian subsection
  agitatedVessel: "sec:agitated-vessel",   // power of a stirred vessel: Metzner-Otto shear rate, the door's form 3, shaft work (C421 (7))
  pneumaticConveyor: "sec:pneumatic-conveying",   // particle drag+Yang+saltation+bends
  // size reduction (DEV.md 4c C361): the breakage population balance on the
  // case's size grid; each selectable model opens its own subsection through
  // SLOT_MODEL_DEST below.
  mill: "sec:mill",
  // classification on the same grid (DEV.md 4c C361 slice 3): the three
  // classifiers, each its own section; the models and the partition curves
  // open theirs through SLOT_MODEL_DEST below.
  classifier: "sec:classifier",
  screen: "sec:screen",
  hydrocyclone: "sec:hydrocyclone",
  // solid-liquid separation (DEV.md 4c C361 slice 4): the three units, each
  // its own section; every selectable word opens its own through
  // SLOT_MODEL_DEST below.
  cakeFilter: "sec:cakeFilter",
  thickener: "sec:thickener",
  sedimentingCentrifuge: "sec:sedimentingCentrifuge",
  // liquid-liquid extraction column: each theoretical stage IS one LL Gibbs-
  // minimisation flash; the cascade just tears the counter-current stages.
  // The dedicated chapter (ch:extractor) extends the LL-flash chapter
  // (ch:lle-gibbs) with the counter-current Gauss-Seidel cascade.
  extractor: "ch:extractor",
  extract: "ch:extractor",
  // electrolyte / electrochemical separations: ion activities + speciation are
  // the electrolyte chapters; the ion-exchange mass action is solved by the SAME
  // log-molality / charge-balance Newton as aqueous speciation, and the ED
  // stack's Nernst / limiting-current build on those ion activities.
  ionExchanger: "ch:speciation",
  electrodialysisStack: "ch:electrolytes",
  // aqueous-speciation property ops: mass action + electroneutrality pH closure
  // + PHREEQC percent-error, and the SI/scaling scan layered on the same Newton.
  speciate: "ch:speciation",
  scalingScan: "ch:speciation",
};

// The types above that name a SIZER of the postDict's sizing pass and no unit
// of the flowsheet: on a postDict line the section answers for the sizer
// (case/keyHelp).  A word both registries know (`compressor`) stays the unit's.
export const SIZER_SECTIONS: ReadonlySet<string> = new Set(["converterShell", "reliefValve"]);

// A link that opens the theory guide at the unit's section, or null.
export function theoryLink(type: string): string {
  // Every unit-op gets a Theory link (Vitor: none must fall through).  A mapped
  // type deep-links to its section; an unmapped one (a unit with no dedicated
  // theory chapter yet, e.g. psa, or any newly-added op) lands on the guide's
  // front so the student can still navigate -- honest, never a dead link.
  const dest = THEORY_DEST[type];
  return dest
    ? guideUrl("theoryGuide", dest)
    : guideUrl("theoryGuide");
}

// The Theory Guide section that explains the "Liquid properties used" rows
// (Property panel and Reports): where a unit takes its liquid density,
// viscosity, surface tension and diffusivity from, and what the three classes
// the engine distinguishes (kernel / bypass / declared) mean.  A real \label
// of docs/theoryGuide.tex (checked by check_guide_anchors via the test).
export const LIQUID_PROPERTY_SOURCES_DEST = "sec:liquid-property-sources";
export function liquidPropertySourcesLink(): string {
  return guideUrl("theoryGuide", LIQUID_PROPERTY_SOURCES_DEST);
}

// Props-mode item GROUP -> the Properties-Guide section that derives the theory
// behind that estimate / test / fit.  (propsGuide.tex labels via destlabel.)
const PROPS_DEST: Record<string, string> = {
  Foundation: "ch:property-package",  // the thermo-readiness panel: what the
                                      // package selects + where the data lives
  Estimate: "ch:joback",              // group contribution (Joback + Lee-Kesler)
  Comparison: "ch:pairs",             // the see-then-decide model overlay
  Fit: "ch:pairs",                    // binary-pair regression (LM)
  Consistency: "ch:consistency-props",// area + Gibbs-Duhem tests on the data
};

// A link that opens the Properties Guide at the section behind a props item, or
// null (Points / Scan have no dedicated theory section).
export function propsTheoryLink(group: string): string | null {
  const dest = PROPS_DEST[group];
  if (!dest) return null;
  return guideUrl("propsGuide", dest);
}

// Per-OP-TYPE help destination (the F1 target): what does THIS operation do?
// Maps every registered choupoProps op type to the guide section that
// explains it; falls back to the Properties Guide front (the bench: CREATE /
// SEE / TEST / FIT) so F1 always lands somewhere useful.
const OP_DEST: Record<string, { pdf: string; dest?: string }> = {
  // THEORY-FIRST (F1 = the thermophysics + the numerical method of what runs):
  packingCorrelation: { pdf: "theoryGuide.pdf", dest: "sec:packing-correlation-op" },  // the packing laws at a point list, AAD, H_OG/HETP (C733 R1+R9)
  speciate:          { pdf: "theoryGuide.pdf", dest: "ch:speciation" },    // mass action + charge balance + Newton in log-molality; its `titrant {}` form (C629) is sec:dose-to-ph of the same chapter
  scalingScan:       { pdf: "theoryGuide.pdf", dest: "ch:speciation" },    // + the speciation->SI scaling link
  freezePath:        { pdf: "theoryGuide.pdf", dest: "sec:freeze-path" },  // ice withdrawn from the speciation by an outer loop on ln W (low-T L3)
  exchange:          { pdf: "theoryGuide.pdf", dest: "ch:ion-exchange" },  // Gaines-Thomas mass action
  pitzerActivity:    { pdf: "theoryGuide.pdf", dest: "ch:electrolytes" },  // ionic strength, phi, Pitzer 1:1
  ionActivity:       { pdf: "theoryGuide.pdf", dest: "ch:pitzer-hmw" },  // gamma+-/phi of one salt by a per-ion model (Pitzer HMW)
  electrolyteActivity: { pdf: "theoryGuide.pdf", dest: "ch:electrolytes" },
  electrolyteMixingFit: { pdf: "theoryGuide.pdf", dest: "par:hmw-mixing-fit" },  // theta/psi from solubilities (C570)
  enrtlMixedSolvent: { pdf: "theoryGuide.pdf", dest: "sec:enrtl-mixed" },  // Chen & Song segment eNRTL
  enrtlMultiSalt: { pdf: "theoryGuide.pdf", dest: "ch:electrolytes" },     // Song & Chen 2009 multicomponent
  loadedSolvent: { pdf: "theoryGuide.pdf", dest: "sec:enrtl-austgen" },    // Austgen 1989 set, MEA-CO2-H2O (C715)
  gibbsMap: { pdf: "theoryGuide.pdf", dest: "sec:gibbs-maps" },                  // equilibrium maps (forum 2026-07-02)
  fitParameters:     { pdf: "theoryGuide.pdf", dest: "sec:fit-shows-itself" },  // points, curve, residuals, verdict (C581); the search is ch:lm
  vaporPressureFit:  { pdf: "theoryGuide.pdf", dest: "ch:lm" },
  heatCapacityFit:   { pdf: "theoryGuide.pdf", dest: "ch:lm" },
  kinetics1D:        { pdf: "theoryGuide.pdf", dest: "ch:lm" },
  // Workflow-first (the derivation lives in the Props Guide):
  estimateComponent: { pdf: "propsGuide.pdf", dest: "ch:joback" },
  vleConsistency:    { pdf: "propsGuide.pdf", dest: "ch:consistency-props" },
  propertyScan1D:    { pdf: "propsGuide.pdf", dest: "ch:pairs" },
  propertyScan2D:    { pdf: "propsGuide.pdf", dest: "ch:pairs" },
  propertyScanBinary:  { pdf: "propsGuide.pdf", dest: "ch:pairs" },
  propertyScanTernary: { pdf: "propsGuide.pdf", dest: "ch:pairs" },
  // The calculation map's op blocks (DEV.md 4c C151): the benches whose
  // derivation has a chapter of its own in the Theory Guide.
  poreTransport:      { pdf: "theoryGuide.pdf", dest: "sec:dspmde-model" },   // DSPM-DE pore at imposed J_v (the help index agrees, C166)
  polarisationIndex:  { pdf: "theoryGuide.pdf", dest: "sec:polarisation-multiionic" }, // Geraldes & Afonso 2007
  compactionFit:      { pdf: "theoryGuide.pdf", dest: "ch:powder-compaction" }, // Heckel, Kawakita, Ryshkewitch-Duckworth (C195)
  stabilityCertificate: { pdf: "theoryGuide.pdf", dest: "sec:stability-certificate" }, // proven liquid stability (C550 S2b2)
  isothermEval:       { pdf: "theoryGuide.pdf", dest: "ch:adsorption" },      // the curated isotherm
  thielePellet:       { pdf: "theoryGuide.pdf", dest: "ch:thiele" },          // Thiele modulus, effectiveness
  reactiveFilm:       { pdf: "theoryGuide.pdf", dest: "sec:linear-reactive-film" }, // linear reactive liquid film
  reactionCurve:      { pdf: "theoryGuide.pdf", dest: "sec:reactioncurve" },  // open-loop identification
  hansenMixture:      { pdf: "theoryGuide.pdf", dest: "ch:hansen-mixture" },
  solventScreen:      { pdf: "theoryGuide.pdf", dest: "sec:hansen-screen" },
  solubilityParameter: { pdf: "theoryGuide.pdf", dest: "ch:solubility-parameter" },
  enthalpyConcentration: { pdf: "theoryGuide.pdf", dest: "ch:ponchon" },
  rateLawBench:       { pdf: "theoryGuide.pdf", dest: "eq:ratelaw" },
  referenceEoS:       { pdf: "theoryGuide.pdf", dest: "ch:helmholtz-eos" }, // reference Helmholtz EoS (C333)
  minimumReflux:      { pdf: "theoryGuide.pdf", dest: "sec:minimum-reflux" }, // boundary value method under CMO (C582)
  saltSolutionTables: { pdf: "theoryGuide.pdf", dest: "sec:patek-libr" }, // PatekLiBr, aqueous LiBr (C776 M3)
  // steamTables and every op above without a chapter of its own: the op's own
  // entry of the Props Guide's operations reference (`op:<type>`, generated by
  // bin/curate/props_ops_reference.py) -- what it computes and every key.
};
export function propsOpHelpLink(opType: string): string {
  const m = OP_DEST[opType];
  if (!m) return guideUrl("propsGuide", `op:${opType}`);
  return guideUrl(m.pdf, m.dest);
}

// ---------------------------------------------------------------------------
// Per-PROPERTY-MODEL theory destinations.
//
// The activity / EOS / vapour-pressure / transport panels in the unit
// Internals (and the props foundation card) name the ACTIVE sub-model -- the
// exact token a student writes in `thermoPackage` and the SAME string the C++
// factory dispatches on (registerBuiltins() in ActivityModel.cpp,
// EquationOfState.cpp, VaporPressureModel.cpp, plus the transport + reference-
// state correlations).  This map lets each of those panels deep-link to the
// section that DERIVES that one model -- glass-box: read the equation right
// where you pick the model.
//
// `guide` selects which companion PDF holds the section.  The property-model
// theory currently lives in theoryGuide (ch:activity, ch:cubic-eos, ...); the
// roadmap migrates the curation-facing derivations into propsGuide.  Until a
// given chapter LANDS in propsGuide we point at its real home in theoryGuide,
// so the link never 404s.  Flip a `guide` to "props" (and the dest) in the
// SAME commit that moves the chapter -- never leave a dangling nameddest.
//
// Keep the model tokens in sync with the registerBuiltins() of each base.
type ModelDest = { guide: "theory" | "props" | "user"; dest: string };
// The guide a ModelDest opens.  "user" (C546) is for a word whose question is
// HOW TO USE it, not how it is derived: the User Guide section it opens names
// the Theory Guide sections that derive the equations.
const guideOf = (m: ModelDest): string =>
  m.guide === "props" ? "propsGuide" : m.guide === "user" ? "userGuide" : "theoryGuide";
const PROPS_MODEL_DEST: Record<string, ModelDest> = {
  // -- activity coefficient (ActivityModel.cpp) ---------------------------
  ideal:    { guide: "theory", dest: "ch:ideal-mixing" }, // Raoult / ideal solution
  NRTL:     { guide: "theory", dest: "sec:nrtl" },        // local-composition, 3 params/pair; sec:nrtl-ternary (extended form) is inside it
  Wilson:   { guide: "theory", dest: "ch:activity" },     // no LLE -- single-liquid only
  UNIQUAC:  { guide: "theory", dest: "ch:activity" },     // combinatorial + residual, r/q
  UNIFAC:   { guide: "theory", dest: "ch:activity" },     // PREDICTIVE group contribution
  COGNAC: { guide: "theory", dest: "sec:cognac-table" }, // per-atom modified UNIFAC, predicted table in the case
  UNIFAC2: { guide: "theory", dest: "sec:unifac-completed" }, // the completed tables, Hayer et al. 2025
  UNIFACDortmund2: { guide: "theory", dest: "sec:unifac-completed" },
  UNIFACDortmund: { guide: "theory", dest: "sec:unifac-dortmund" }, // modified UNIFAC (Dortmund), Gmehling 1993 Tables III-IV
  // electrolyte activity (options of the activity slot; ElectrolyteModel iface)
  pitzer:   { guide: "theory", dest: "ch:pitzer-hmw" },   // ion-interaction (HMW virial)
  eNRTL:    { guide: "theory", dest: "ch:enrtl" },        // electrolyte-NRTL (local + PDH)
  OlssonNaOH: { guide: "theory", dest: "sec:olsson-naoh" }, // NaOH-water to 80 wt % (C377 b)
  PatekLiBr: { guide: "theory", dest: "sec:patek-libr" }, // LiBr-water, Patek & Klomfar 2006; props-level (C776 M3)
  // -- equation of state (EquationOfState.cpp) ----------------------------
  idealGas:     { guide: "theory", dest: "ch:fugacity" }, // phi = 1
  SRK:          { guide: "theory", dest: "ch:cubic-eos" },// Soave-Redlich-Kwong
  PR:           { guide: "theory", dest: "ch:cubic-eos" },// Peng-Robinson (same chapter)
  PengRobinson: { guide: "theory", dest: "ch:cubic-eos" },
  MathiasCopeman: { guide: "theory", dest: "sec:cubic-alpha-mc" }, // per-component cubic alpha, fitted to the record's own Psat law (C408 slice 0)
  LeeKeslerPloecker: { guide: "theory", dest: "sec:lkp" }, // Lee-Kesler + Ploecker mixing rules (C408 d)
  Peneloux:     { guide: "theory", dest: "sec:peneloux" },
  JhaveriYoungren: { guide: "theory", dest: "sec:peneloux" }, // the PR shift (C408 a)  // volume translation of SRK/PR (C408 a)
  vanDerWaalsOneFluid: { guide: "theory", dest: "sec:cubic-mixing-rule" }, // the cubic's default mixing rule (C408 b)
  MHV1:         { guide: "theory", dest: "sec:cubic-mixing-rule" },  // zero-pressure excess-Gibbs rule, Michelsen 1990 (C408 b)
  MHV2:         { guide: "theory", dest: "sec:cubic-mixing-rule" },  // second order, Dahl & Michelsen 1990 (C408 b)
  // -- vapour pressure (VaporPressureModel.cpp) ---------------------------
  Antoine:       { guide: "theory", dest: "ch:vap" },     // log10 P = A - B/(C+T)
  AmbroseWalton: { guide: "theory", dest: "ch:vap" },     // corresponding-states, needs Tc/Pc/omega
  Wagner:        { guide: "theory", dest: "sec:water-iapws-psat" }, // IAPWS SR1-86 Eq. 1 as implemented: water's catalogue vapour pressure since 2026-11-16
  // -- reference-state / pure-component correlations ----------------------
  Rackett:     { guide: "theory", dest: "ch:rackett" },        // saturated-liquid molar volume
  sublimation: { guide: "theory", dest: "ch:sublimation" },    // solid-vapour curve, triple point
  henry:       { guide: "theory", dest: "sec:henry-caloric" },       // dilute-solute K from Henry const
  henryMixedSolvent: { guide: "theory", dest: "sec:henry-mixed" },   // a `solutes` group in a gammaPhi / gammaGamma liquid (C729)
  // -- transport (used by HX / pipe / HETP) -------------------------------
  // both the property CATEGORY (panel label) and each dispatch token map to
  // the deriving chapter (TransportModel.cpp + the Liquid*/Thermal* siblings).
  viscosity:    { guide: "theory", dest: "ch:viscosity" },
  Chung:        { guide: "theory", dest: "ch:viscosity" },     // gas viscosity, corresponding states
  Andrade:      { guide: "theory", dest: "ch:viscosity" },     // liquid viscosity, Arrhenius-in-1/T
  Vogel:        { guide: "theory", dest: "ch:viscosity" },     // liquid viscosity, VFT 3-param
  tauPower:     { guide: "theory", dest: "sec:record-laws-forms" }, // a record's stored surface-tension law (C398 slice (b))
  conductivity: { guide: "theory", dest: "ch:thermal-cond" },
  Eucken:       { guide: "theory", dest: "ch:thermal-cond" },  // gas thermal conductivity
  SatoRiedel:   { guide: "theory", dest: "ch:thermal-cond" },  // liquid thermal conductivity
  Latini:       { guide: "theory", dest: "ch:thermal-cond" },
  diffusivity:  { guide: "theory", dest: "ch:diffusivity" },
  Fuller:       { guide: "theory", dest: "ch:diffusivity" },   // gas binary diffusivity
  WilkeChang:   { guide: "theory", dest: "ch:diffusivity" },   // liquid infinite-dilution diffusivity
  //  the composition rules of a declared liquid diffusivity (C398 slice (d))
  CaldwellBabb:    { guide: "theory", dest: "sec:liquid-diffusivity-declared" },
  Vignes:          { guide: "theory", dest: "sec:liquid-diffusivity-declared" },
  LefflerCullinan: { guide: "theory", dest: "sec:liquid-diffusivity-declared" },
  AndersonBabb:    { guide: "theory", dest: "sec:liquid-diffusivity-declared" },
  //  C329 slice B2a: the rule for three or more components and its reduction
  VignesKooijmanTaylor: { guide: "theory", dest: "sec:liquid-diffusivity-multicomponent" },
  Wilke:                { guide: "theory", dest: "sec:liquid-diffusivity-multicomponent" },
  Scheibel:     { guide: "theory", dest: "ch:diffusivity" },
  // -- heat capacity (HeatCapacityModel.cpp) ------------------------------
  polynomial: { guide: "theory", dest: "ch:heat" },       // ideal-gas/liquid Cp = a + bT + cT^2 + ...
  robieHemingway: { guide: "theory", dest: "sec:dissolution-anchor" },   // mineral Cp, the USGS Bulletin 2131 form
  // -- a property given as measured points (C398 slice (c)): the law type
  //    `table` of the liquid-viscosity and heat-capacity families --------
  table:      { guide: "theory", dest: "sec:record-law-table" },
  //  a MIXTURE property given as measured rows over T and composition (C421 slice (8)): the
  //  `measured { <name> { interpolation (...); } }` entry of the three liquid properties
  measured:   { guide: "theory", dest: "sec:measured-mixture-table" },
  // -- membrane transport (NF/RO) -----------------------------------------
  solutionDiffusion: { guide: "theory", dest: "ch:membrane" }, // textbook 2-param S-D
  "DSPM-DE":         { guide: "theory", dest: "ch:dspmde" },   // Donnan-steric pore + dielectric
  DSPMDE:            { guide: "theory", dest: "ch:dspmde" },
  SDEM:              { guide: "theory", dest: "ch:sdem" },     // solution-diffusion-electromigration
  // -- the choices INSIDE a pore law and its film (the calculation map's
  //    model rows, DEV.md 4c C151): each the equation that states it.
  // -- C661: the plant's water analysis as ions ----------------------------
  package:            { guide: "theory", dest: "sec:osmotic-package" },       // osmotic { model package; }: the module's flux on ln a_w of the aqueous package
  pHSolve:            { guide: "theory", dest: "sec:aqueous-split-ph" },      // `pH solve;` of the boron split: the stream's solved pH
  sameAs:             { guide: "theory", dest: "sec:constant-rejection-sameas" }, // ( sameAs <solute> ): ions tied to one rejection
  ionVolume:          { guide: "theory", dest: "sec:aqueous-density-ions" },  // liquid density of ions from V0 in the unit door
  recordLaw:          { guide: "theory", dest: "sec:nonvolatile-liquid-density" },
  assumedEnthalpyDatum: { guide: "theory", dest: "sec:assumed-enthalpy-datum" }, // a conserved non-volatile liquid's assumed h = 0 // a record's own liquidDensity law rho(T) (non-volatile liquids)
  installedCount:     { guide: "theory", dest: "sec:px-energy" },             // declared installed rotor count (installed { count; })
  pxAdiabatic:        { guide: "theory", dest: "sec:px-energy" },             // the exchanger's adiabatic energy balance
  DechadilokDeen2006: { guide: "theory", dest: "eq:dspmde-H" },  // hindrance polynomials
  finiteDifference:   { guide: "theory", dest: "eq:dspmde-sg" }, // the pore solved at every node at once
  bulkOverPoreDavies: { guide: "theory", dest: "sec:davies" },
  davies:             { guide: "theory", dest: "sec:davies" },
  StirredCell:        { guide: "theory", dest: "eq:film" },      // film coefficient of a stirred cell
  GeraldesAfonso2006: { guide: "theory", dest: "eq:polar-xi-2006" }, // suction correction
  GeraldesAfonso2007: { guide: "theory", dest: "sec:polarisation-multiionic" },
  electroneutral:     { guide: "theory", dest: "eq:polar-electroneutral" },
  // -- isotherms, regression, estimation, fixed forms ----------------------
  langmuir:           { guide: "theory", dest: "eq:langmuir" },
  LevenbergMarquardt: { guide: "theory", dest: "ch:lm" },
  Joback:             { guide: "props",  dest: "ch:joback" },
  pitzerHMW:          { guide: "theory", dest: "ch:pitzer-hmw" },
  PPR78:              { guide: "theory", dest: "ch:cubic-eos" },
  Thiele:             { guide: "theory", dest: "ch:thiele" },
  ratelaw:            { guide: "theory", dest: "eq:ratelaw" },
  gammaPhi:           { guide: "theory", dest: "ch:fugacity" },
  // -- reference equations of state (pureFluids method Helmholtz; C333) ----
  Helmholtz:          { guide: "theory", dest: "ch:helmholtz-eos" },
  IAPWS95:            { guide: "theory", dest: "sec:helmholtz-eos-fluids" },
  SpanWagner1996:     { guide: "theory", dest: "sec:helmholtz-eos-fluids" },
  Span2000:           { guide: "theory", dest: "sec:helmholtz-eos-fluids" },
  Gao2023:            { guide: "theory", dest: "sec:helmholtz-eos-fluids" },
  SetzmannWagner1991: { guide: "theory", dest: "sec:helmholtz-eos-fluids" },
  // -- the mill's selection functions (MillModels.cpp; DEV.md 4c C361) ------
  //    unambiguous tokens; `austin` names TWO models and is resolved by its
  //    slot in SLOT_MODEL_DEST.
  herbstFuerstenau:   { guide: "theory", dest: "sec:mill-selection-hf" },
  vogelPeukert:       { guide: "theory", dest: "sec:mill-selection-vp" },
};

// THE SAME WORD IN ANOTHER SLOT IS ANOTHER EQUATION (DEV.md 4c C165).  The
// table above is keyed by the bare token, which is right while a token names
// ONE model wherever it is written -- and wrong for `ideal`: in a package's
// activity slot it is Raoult's ideal solution (ch:ideal-mixing), but in a
// DSPM-DE law's `transportParameters.activity` it is the choice of the
// activity RATIO in the pore's partition at each face (gamma = 1 both sides),
// and a student who pressed F1 there landed on the Raoult chapter.  So a slot
// that gives its words their own meaning is resolved here FIRST, keyed
// "<op type>.<slot key>:<token>"; everything else falls through to the bare
// token.  The three DSPM-DE activity words all land on the partition
// equation, whose activity ratio is what each of them chooses.
const SLOT_MODEL_DEST: Record<string, ModelDest> = {
  //  THE CRYSTALLISER'S SPECIATED SATURATION (C570 S6b): the block opens
  //  ch:crystalliser; `saturation speciated;` opens the subsection that
  //  derives it (one product salt against all the ions, the other solids'
  //  saturation indices), and `singleSalt` the single-salt Ksp it replaces.
  "crystalliser.operation.saturation:speciated":                   { guide: "theory", dest: "sec:cryst-speciated" },
  "crystalliser.operation.saturation:singleSalt":                  { guide: "theory", dest: "ch:cryst-ksp" },
  "poreTransport.transportParameters.activity:ideal":              { guide: "theory", dest: "eq:dspmde-partition" },
  "poreTransport.transportParameters.activity:wallDavies":         { guide: "theory", dest: "eq:dspmde-partition" },
  "poreTransport.transportParameters.activity:bulkOverPoreDavies": { guide: "theory", dest: "eq:dspmde-partition" },
  // THE COLUMN'S SELECTABLES (DEV.md 4c C329).  A distillation column's
  // block opens ch:distillation (THEORY_DEST); each word chosen INSIDE it
  // opens the section that derives that choice.  Keyed
  // "<unit type>.<dict path>:<token>", the path as the case writes it
  // (`model` is the unit-level slot; the rest sit under `operation`).
  "distillationColumn.pseudoTransient":                            { guide: "theory", dest: "sec:column-pseudo-transient" },
  //  The analytic MESH Jacobian (C545 and its two-liquid/decanter extension):
  //  `jacobian auto|fd|analytic;` opens the section that derives the chain rule,
  //  (sec:meshAnalyticJacobianTwoLiquids, one level down, adds the split stages).
  "distillationColumn.jacobian":                                   { guide: "theory", dest: "sec:meshAnalyticJacobian" },
  "distillationColumn.designRules.condenser":                      { guide: "theory", dest: "sec:column-parts" },
  "distillationColumn.operation.certifyLiquids":                   { guide: "theory", dest: "sec:stability-certificate" },
  "distillationColumn.liquidPhases":                               { guide: "theory", dest: "sec:column-phase-policy" },
  // the sizing block's condenser in zones, and the computed steam film (C539)
  "distillationColumn.designRules.condenser.zones":                { guide: "theory", dest: "sec:condenser-zones" },
  "shellTubeHX.design.utilitySideFilm":                            { guide: "theory", dest: "sec:utility-condensing-film" },
  //  The feed stage (C560): the chapter that sweeps it and reads the cost of a misplaced feed.
  "distillationColumn.operation.feedStage":                        { guide: "theory", dest: "ch:feed-stage" },
  "distillationColumn.operation.murphreeEfficiency":               { guide: "theory", dest: "sec:murphree-mesh" },
  "distillationColumn.operation.stageHeat":                        { guide: "theory", dest: "sec:column-stage-heat" },
  "distillationColumn.operation.pressureProfile":                  { guide: "theory", dest: "sec:column-pressure-profile" },
  //  The subcooled reflux (C603): under fullMESH inside stage 1's energy row; the section links
  //  back to the Wang-Henke phi loop (sec:subcooled-reflux) it replaces there.
  "distillationColumn.operation.refluxTemperature":                { guide: "theory", dest: "sec:fullmesh-subcooled-reflux" },
  // C599: the PFR's axial march by the engine's ODE family (`integrator seulex;` default).
  "pfr.operation.integrator":                                       { guide: "theory", dest: "sec:pfr-integrator" },
  //  Reflux and feed shares (C587 S-B3): where the reflux returns, and one feed spread over stages.
  "distillationColumn.operation.refluxReturn":                     { guide: "theory", dest: "sec:column-reflux-return" },
  "distillationColumn.operation.feeds.stages":                     { guide: "theory", dest: "sec:column-reflux-return" },
  //  The column's START (C546): `seed thermodynamic;` opens the section that
  //  derives the profile; `seed default;` has no derivation of its own, and what
  //  its reader needs is the seed ladder of the User Guide's practice chapter.
  "distillationColumn.operation.seed:thermodynamic":               { guide: "theory", dest: "sec:column-thermo-seed" },
  "distillationColumn.operation.seed:default":                     { guide: "user",   dest: "sec:column-practice-converge" },
  //  The column's NEWTON (C566 S10): the paragraph that states the bounded contract,
  //  the declared legacy word and the one named rung that leaves the contract
  //  (`reaction-off seed`, phase 1 of a column with a `reaction` block).
  "distillationColumn.operation.newton:bounded":                   { guide: "theory", dest: "sec:column-reaction-off-seed" },
  "distillationColumn.operation.newton:legacy":                    { guide: "theory", dest: "sec:column-reaction-off-seed" },
  "column.operation.seed:thermodynamic":                           { guide: "theory", dest: "sec:column-thermo-seed" },
  "column.operation.seed:default":                                 { guide: "user",   dest: "sec:column-practice-converge" },
  "distillationColumn.model:totalReflux":                          { guide: "theory", dest: "sec:total-reflux" },
  "distillationColumn.model:rateBased":                            { guide: "theory", dest: "sec:rateBasedSegment" },
  "distillationColumn.operation.feeds.height":                     { guide: "theory", dest: "sec:rateBasedProducts" },
  "distillationColumn.operation.condenser.type:decanter":          { guide: "theory", dest: "sec:column-decanter" },
  "distillationColumn.operation.efficiency":           { guide: "theory", dest: "sec:tray-efficiency-mesh" },
  "distillationColumn.operation.efficiency.lightKey":   { guide: "theory", dest: "sec:tray-efficiency-pseudobinary" },
  "distillationColumn.operation.efficiency.heavyKey":   { guide: "theory", dest: "sec:tray-efficiency-pseudobinary" },
  "distillationColumn.operation.hydraulics.passes": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "distillationColumn.operation.hydraulics.flowPathLength": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "distillationColumn.operation.hydraulics.activeArea": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "distillationColumn.operation.hydraulics.sideWeirLength": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "distillationColumn.operation.hydraulics.centreWeirLength": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "distillationColumn.operation.hydraulics.sideDowncomerArea": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "distillationColumn.operation.hydraulics.centreDowncomerArea": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "distillationColumn.operation.hydraulics.downcomerClearance": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "distillationColumn.operation.hydraulics.trayType:valve": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.deckThickness": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.valveThickness": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.valveLegs": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.valveOrifice": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.valveMaterial": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.valveMetalDensity": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.numberOfValves": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.openSlotAreaFraction": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "distillationColumn.operation.hydraulics.aerationFactor": { guide: "theory", dest: "sec:valve-tray-wet-head" },
  "distillationColumn.operation.efficiency.model:AIChE":           { guide: "theory", dest: "sec:eff-aiche" },
  "distillationColumn.operation.efficiency.model:ChanFair":        { guide: "theory", dest: "sec:eff-chanfair" },
  "distillationColumn.operation.efficiency.model:SyedaChuang":     { guide: "theory", dest: "sec:eff-syeda" },
  "distillationColumn.operation.hydraulics.pressureDropModel:BollesFair": { guide: "theory", dest: "sec:bolles-fair" },
  "distillationColumn.operation.hydraulics.pressureDropModel:Sinnott": { guide: "theory", dest: "ch:hydraulics" },
  "distillationColumn.operation.packing.model:RochaBravoFair":     { guide: "theory", dest: "sec:packing-rbf" },
  "distillationColumn.operation.packing.effectiveArea:Tsai": { guide: "theory", dest: "sec:packing-tsai" },
  "distillationColumn.operation.packing.filmCoefficients:Wang": { guide: "theory", dest: "sec:packing-wang-films" },
  "distillationColumn.operation.packing.model:Delft":              { guide: "theory", dest: "sec:packing-delft" },
  "distillationColumn.operation.packing.model:BilletSchultes":     { guide: "theory", dest: "sec:billetSchultes" },
  "distillationColumn.operation.packing.model:Onda":             { guide: "theory", dest: "sec:packing-onda" },
  //  The liquid-liquid flash's stability-driven route (C550 S3a): `model tpdNewton;`.
  //  Since C550 S3v1 the word also runs with `phaseSet VLLE;` (the Newton polish,
  //  sec:vlle-polish-newton) and, since S3v2, the stability-driven phase addition
  //  (sec:vlle-phase-addition); sec:ll-stability-driven opens with both pointers.
  "isothermalFlash.model:tpdNewton":                               { guide: "theory", dest: "sec:ll-stability-driven" },
  //  C550 S2c: the opt-in certificate of the published liquids (information only).
  "isothermalFlash.operation.certifyLiquids":                      { guide: "theory", dest: "sec:stability-certificate" },
  "flash.operation.certifyLiquids":                                { guide: "theory", dest: "sec:stability-certificate" },
  "flash.model:tpdNewton":                                         { guide: "theory", dest: "sec:ll-stability-driven" },
  //  C550 S3c: the stability-driven route is the default; the teaching word opens the same section.
  //  C550 S5: the nonsmooth VL equation (Watson 2018 eq. 4.26), opt-in.
  //  C669: the VL flash's verdict is the fugacity residual, not the step (fugacityTol).
  "isothermalFlash.operation.fugacityTol":                         { guide: "theory", dest: "sec:flash-equilibrium-residual" },
  "flash.operation.fugacityTol":                                   { guide: "theory", dest: "sec:flash-equilibrium-residual" },
  "isothermalFlash.model:nonsmooth":                               { guide: "theory", dest: "sec:flash-nonsmooth" },
  "flash.model:nonsmooth":                                         { guide: "theory", dest: "sec:flash-nonsmooth" },
  "isothermalFlash.model:gibbsMinimisation":                       { guide: "theory", dest: "sec:ll-stability-driven" },
  "flash.model:gibbsMinimisation":                                 { guide: "theory", dest: "sec:ll-stability-driven" },
  "column.model:totalReflux":                                      { guide: "theory", dest: "sec:total-reflux" },
  "column.model:rateBased":                                        { guide: "theory", dest: "sec:rateBasedSegment" },
  "column.operation.feeds.height":                                 { guide: "theory", dest: "sec:rateBasedProducts" },
  "column.operation.efficiency":                       { guide: "theory", dest: "sec:tray-efficiency-mesh" },
  "column.operation.efficiency.lightKey":   { guide: "theory", dest: "sec:tray-efficiency-pseudobinary" },
  "column.operation.efficiency.heavyKey":   { guide: "theory", dest: "sec:tray-efficiency-pseudobinary" },
  "column.operation.hydraulics.passes": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "column.operation.hydraulics.flowPathLength": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "column.operation.hydraulics.activeArea": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "column.operation.hydraulics.sideWeirLength": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "column.operation.hydraulics.centreWeirLength": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "column.operation.hydraulics.sideDowncomerArea": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "column.operation.hydraulics.centreDowncomerArea": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "column.operation.hydraulics.downcomerClearance": { guide: "theory", dest: "sec:two-pass-hydraulics" },
  "column.operation.hydraulics.trayType:valve": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.deckThickness": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.valveThickness": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.valveLegs": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.valveOrifice": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.valveMaterial": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.valveMetalDensity": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.numberOfValves": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.openSlotAreaFraction": { guide: "theory", dest: "sec:valve-tray-dry-head" },
  "column.operation.hydraulics.aerationFactor": { guide: "theory", dest: "sec:valve-tray-wet-head" },
  "column.operation.efficiency.model:AIChE":                       { guide: "theory", dest: "sec:eff-aiche" },
  "column.operation.efficiency.model:ChanFair":                    { guide: "theory", dest: "sec:eff-chanfair" },
  "column.operation.efficiency.model:SyedaChuang":                 { guide: "theory", dest: "sec:eff-syeda" },
  "column.operation.hydraulics.pressureDropModel:BollesFair":      { guide: "theory", dest: "sec:bolles-fair" },
  "column.operation.hydraulics.pressureDropModel:Sinnott":         { guide: "theory", dest: "ch:hydraulics" },
  "column.operation.packing.model:RochaBravoFair":                 { guide: "theory", dest: "sec:packing-rbf" },
  "column.operation.packing.effectiveArea:Tsai": { guide: "theory", dest: "sec:packing-tsai" },
  "column.operation.packing.filmCoefficients:Wang": { guide: "theory", dest: "sec:packing-wang-films" },
  "column.operation.packing.model:Delft":                          { guide: "theory", dest: "sec:packing-delft" },
  "column.operation.packing.model:BilletSchultes":                 { guide: "theory", dest: "sec:billetSchultes" },
  "column.operation.packing.model:Onda":                         { guide: "theory", dest: "sec:packing-onda" },
  //  THE GIBBS REACTOR'S INTERIOR-POINT METHOD (DEV.md 4c, interior-point slice B1):
  //  `model interiorPoint;` and the two words of its `interiorPoint { barrier ...; }`
  //  block open the section that derives the method (the problem, pi = -lambda, R1).
  "gibbsReactor.model:interiorPoint":                      { guide: "theory", dest: "sec:gibbs-interior-point" },
  "gibbsReactor.interiorPoint.barrier:condensedPhases":  { guide: "theory", dest: "sec:gibbs-interior-point" },
  "gibbsReactor.interiorPoint.barrier:everyAmount":        { guide: "theory", dest: "sec:gibbs-interior-point" },
  //  The continuous convective dryer's FLOW word: each arrangement opens the
  //  section that derives it (its paragraphs name each arrangement).
  "convectiveDryer.operation.flow:cocurrent":       { guide: "theory", dest: "sec:dryer-flow-arrangements" },
  "convectiveDryer.operation.flow:countercurrent":  { guide: "theory", dest: "sec:dryer-flow-arrangements" },
  "convectiveDryer.operation.flow:crossflow":       { guide: "theory", dest: "sec:dryer-flow-arrangements" },
  "convectiveDryer.operation.drivingForce:logMean": { guide: "theory", dest: "sec:dryer-flow-arrangements" },
  "convectiveDryer.operation.drivingForce:inlet":   { guide: "theory", dest: "sec:dryer-flow-arrangements" },
  //  The tray dryer's SOLID TEMPERATURE (C512): `held` is the wet bulb throughout,
  //  `integrated` the lumped solid's energy balance in the falling-rate period.
  "batchDryer.operation.solidTemperature:held":       { guide: "theory", dest: "sec:batch-dryer-solid-T" },
  "batchDryer.operation.solidTemperature:integrated": { guide: "theory", dest: "sec:batch-dryer-solid-T" },
  //  The mill (DEV.md 4c C361): the unit's `model` word is its SELECTION
  //  function, `operation.breakage.model` its BREAKAGE function -- and both
  //  can be `austin`, two different equations.
  "mill.model:austin":                      { guide: "theory", dest: "sec:mill-selection-austin" },
  "mill.model:herbstFuerstenau":            { guide: "theory", dest: "sec:mill-selection-hf" },
  "mill.model:vogelPeukert":                { guide: "theory", dest: "sec:mill-selection-vp" },
  "mill.operation.breakage.model:austin":   { guide: "theory", dest: "sec:mill-breakage-austin" },
  //  Classification (DEV.md 4c C361 slice 3): the unit's `model` word, and the
  //  `partition { model ...; }` curve every classifier takes -- `declared` and
  //  `tabulated` are words other places use, so they are resolved by slot.
  "screen.model:karra":                     { guide: "theory", dest: "sec:screen-karra" },
  "screen.model:declared":                  { guide: "theory", dest: "sec:screen-declared" },
  "hydrocyclone.model:declared":            { guide: "theory", dest: "sec:hydrocyclone-declared" },
  "classifier.operation.partition.model:whiten":             { guide: "theory", dest: "sec:partition-whiten" },
  "classifier.operation.partition.model:rosinRammler":       { guide: "theory", dest: "sec:partition-rr" },
  "classifier.operation.partition.model:tabulated":          { guide: "theory", dest: "sec:partition-tab" },
  "screen.operation.partition.model:whiten":                 { guide: "theory", dest: "sec:partition-whiten" },
  "screen.operation.partition.model:rosinRammler":           { guide: "theory", dest: "sec:partition-rr" },
  "screen.operation.partition.model:tabulated":              { guide: "theory", dest: "sec:partition-tab" },
  "hydrocyclone.operation.partition.model:whiten":           { guide: "theory", dest: "sec:partition-whiten" },
  "hydrocyclone.operation.partition.model:rosinRammler":     { guide: "theory", dest: "sec:partition-rr" },
  "hydrocyclone.operation.partition.model:tabulated":        { guide: "theory", dest: "sec:partition-tab" },
  //  The packed absorber's `energy adiabatic;` (C715 S3b).
  "packedAbsorber.operation.energy:adiabatic": { guide: "theory", dest: "sec:packedAbsorberEnergy" },
  //  The packed absorber with a speciated bulk liquid (C715 E0b-1).
  "packedAbsorber.operation.interface:speciatedBulk": { guide: "theory", dest: "sec:speciatedFilm" },
  //  The packed absorber with a reaction source (C715 R1b).
  "packedAbsorber.operation.reaction": { guide: "theory", dest: "sec:packedAbsorberReaction" },
  "packedAbsorber.operation.reaction.locus:liquid": { guide: "theory", dest: "sec:packedAbsorberLiquidReaction" },
  "packedAbsorber.operation.catalyst": { guide: "theory", dest: "sec:packedAbsorberReaction" },
  "packedAbsorber.operation.interface:reactiveFilm": { guide: "theory", dest: "sec:reactiveFilmColumn" },
  //  The packed absorber on a structured packing and the aqueous laws (C715 S4f).
  "packedAbsorber.operation.packing.effectiveArea:Tsai":     { guide: "theory", dest: "sec:packing-tsai" },
  "packedAbsorber.operation.packing.filmCoefficients:Wang":  { guide: "theory", dest: "sec:packing-wang-films" },
  "packedAbsorber.operation.packing.hydraulics:GPDC":        { guide: "theory", dest: "sec:packing-gpdc" },
  //  Solid-liquid separation (DEV.md 4c C361 slice 4): the unit's `model` word
  //  and the washing law of a cake filter.
  "cakeFilter.model:rotaryDrum":            { guide: "theory", dest: "sec:cakeFilter-rotaryDrum" },
  "cakeFilter.model:batchPress":            { guide: "theory", dest: "sec:cakeFilter-batchPress" },
  "cakeFilter.operation.washing.model:displacement": { guide: "theory", dest: "sec:wash-displacement" },
  "cakeFilter.operation.washing.model:tabulated":    { guide: "theory", dest: "sec:wash-tabulated" },
  "thickener.model:talmageFitch":           { guide: "theory", dest: "sec:thickener-talmageFitch" },
  "thickener.model:coeClevenger":           { guide: "theory", dest: "sec:thickener-coeClevenger" },
  "sedimentingCentrifuge.model:tubularBowl": { guide: "theory", dest: "sec:centrifuge-tubularBowl" },
  "sedimentingCentrifuge.model:discStack":   { guide: "theory", dest: "sec:centrifuge-discStack" },
  //  The fixed bed's convection scheme (DEV.md 4c C375): `upwind` opens the
  //  derivation of its numerical dispersion v dz/2, `vanLeer` the limited
  //  slope that removes it -- both inside the section on the scheme.
  "fixedBedAdsorber.operation.convectionScheme:upwind":  { guide: "theory", dest: "eq:bed-numdisp" },
  "fixedBedAdsorber.operation.convectionScheme:vanLeer": { guide: "theory", dest: "eq:bed-vanleer" },
  //  The fixed bed's transport correlations (DEV.md 4c C450): each chosen
  //  word opens its own equation inside the section that derives them.
  "fixedBedAdsorber.operation.transportCorrelations.dispersion.model:WakaoFunazkri":     { guide: "theory", dest: "eq:bed-dax-wakao" },
  "fixedBedAdsorber.operation.transportCorrelations.dispersion.model:EdwardsRichardson": { guide: "theory", dest: "eq:bed-dax-edwards" },
  "fixedBedAdsorber.operation.transportCorrelations.dispersion.model:ChungWen":          { guide: "theory", dest: "eq:bed-dax-chungwen" },
  "fixedBedAdsorber.operation.transportCorrelations.dispersion.model:Gunn":              { guide: "theory", dest: "eq:bed-dax-gunn" },
  "fixedBedAdsorber.operation.transportCorrelations.film.model:WakaoFunazkri":           { guide: "theory", dest: "eq:bed-sh-wakao" },
  "fixedBedAdsorber.operation.transportCorrelations.film.model:WilsonGeankoplis":        { guide: "theory", dest: "eq:bed-sh-wilson" },
  "fixedBedAdsorber.operation.transportCorrelations.film.model:none":                    { guide: "theory", dest: "eq:bed-ldf-series" },
};

// The theory link of a word chosen INSIDE a unit block -- `model
// totalReflux`, `efficiency { model ChanFair; }`, ... -- or the unit's own
// section when the word has no section of its own.  `path` is the dotted
// dict path of the key that holds the word (e.g. "operation.efficiency.model").
// The unit's block link (theoryLink) is unchanged by this.
export function unitSlotTheoryLink(type: string, path: string, token: string): string {
  const m = SLOT_MODEL_DEST[`${type}.${path}:${token}`];
  return m ? guideUrl(guideOf(m), m.dest) : theoryLink(type);
}


// A link that opens the section deriving the model a UNIT's slot names --
// ONLY when that slot is listed above (no fall-through to the bare token: a
// word in a unit means what its slot says, and an unlisted slot keeps the
// unit's own theory link).
export function unitModelTheoryLink(type: string, key: string, word: string): string | null {
  const m = SLOT_MODEL_DEST[`${type}.${key}:${word}`];
  return m ? guideUrl(guideOf(m), m.dest) : null;
}

// A link that opens the theory at the section deriving a given property MODEL
// (activity / EOS / vapour-pressure / transport / reference-state token), or
// null if the model has no dedicated section yet.  `model` is the exact dict
// token (NRTL, SRK, AmbroseWalton, ...) -- the same string the C++ factory
// dispatches on.  `slot`, when the caller knows it, names WHERE the token was
// written (an op type and its model-slot key): a slot that gives the word its
// own meaning is resolved first (SLOT_MODEL_DEST).
export function propsModelTheoryLink(model: string, slot?: { opType: string; key?: string }): string | null {
  if (!model) return null;
  const s = slot?.key ? SLOT_MODEL_DEST[`${slot.opType}.${slot.key}:${model}`] : undefined;
  const m = s ?? PROPS_MODEL_DEST[model];
  if (!m) return null;
  return guideUrl(guideOf(m), m.dest);
}

// The postDict REQUESTS that expand into views (C541, C542): the key opens
// the Theory Guide section that states what the figure is and how to read it.
// A real \label of docs/theoryGuide.tex (guideAnchorsExist holds it).
const POSTDICT_KEY_DEST: Record<string, string> = {
  calibration: "sec:calibration-evidence",   // measured T-x-y beside the case's own model
  ternary: "sec:ternary-case-view",          // residue curves, singular points, column paths, lever lines
};

// The Theory link of a postDict key, or null for a key with no section of its own.
export function postDictKeyTheoryLink(key: string): string | null {
  const dest = POSTDICT_KEY_DEST[key];
  return dest ? guideUrl("theoryGuide", dest) : null;
}

// The props-operation KEYS with a section of their own.  A real \label of
// docs/theoryGuide.tex.  `compareWith` (C698 S5) is now REFUSED by the engine
// (its only family was retired on 2026-12-23); its link opens the note that
// says so.
const OP_KEY_DEST: Record<string, string> = {
  compareWith: "sec:retired-electrolyte-models",
};

// The Theory link of such a key, or null for a key with no section of its own.
export function opKeyTheoryLink(key: string): string | null {
  const dest = OP_KEY_DEST[key];
  return dest ? guideUrl("theoryGuide", dest) : null;
}

// The solverDict RECYCLE keys whose word chooses a METHOD with a section of
// its own (C587 S-C1): `recycleJacobian chain;` opens the chain-product tear
// Jacobian.  A real \label of docs/theoryGuide.tex (recycleKeyTheoryLink test).
const RECYCLE_KEY_DEST: Record<string, string> = {
  recycleJacobian: "sec:tear-newton",   // chain product of the units' blocks, the audit, the meter
};

// The Theory link of a solverDict recycle key, or null for a key with no
// section of its own.
export function recycleKeyTheoryLink(key: string): string | null {
  const dest = RECYCLE_KEY_DEST[key];
  return dest ? guideUrl("theoryGuide", dest) : null;
}

// The keys of a REACTION (constant/reactions) with a section of their own (C288): `heatOfReaction {}`
// opens what the engine compares, what each reactor does with it and what it refuses.
const REACTION_KEY_DEST: Record<string, string> = {
  heatOfReaction: "sec:heat-of-reaction-measured",
  dH_rxn: "sec:heat-of-reaction-measured",
};

// The Theory link of a reaction's key, or null for a key with no section of its own.
export function reactionKeyTheoryLink(key: string): string | null {
  const dest = REACTION_KEY_DEST[key];
  return dest ? guideUrl("theoryGuide", dest) : null;
}

// The METHOD an outerDict's optimisation block names (`method sqp;`,
// `method interiorPoint;`, ...): the Theory Guide section that derives it.
// Real \labels of docs/theoryGuide.tex.
const OUTER_METHOD_DEST: Record<string, string> = {
  nelderMead: "ch:nelder-mead",
  sqp: "ch:sqp",
  mads: "ch:mads",
  bayesian: "ch:bayesopt",
  interiorPoint: "sec:outer-interior-point",   // Choupo-IP on the process problem, FD gradients, damped BFGS
  columnRelaxation: "sec:column-relaxation",   // C587 S-B4a: relaxed column design (Kraemer et al. 2009), loose then tight
};

// The Theory link of an optimisation method, or null for an unknown word.
export function outerMethodTheoryLink(method: string): string | null {
  const dest = OUTER_METHOD_DEST[method];
  return dest ? guideUrl("theoryGuide", dest) : null;
}

// The Theory link of an `objective { kind weightedSum; terms (...) }` key
// (C587 S-B4o): `kind` and `terms` open the weighted-sum section.  Real \label
// of docs/theoryGuide.tex.
const OUTER_OBJECTIVE_KEY_DEST: Record<string, string> = {
  terms: "sec:outer-weighted-sum",
  weightedSum: "sec:outer-weighted-sum",
};

export function outerObjectiveKeyTheoryLink(key: string): string | null {
  const dest = OUTER_OBJECTIVE_KEY_DEST[key];
  return dest ? guideUrl("theoryGuide", dest) : null;
}

// The Theory link of an `options { ... }` key of `method mads` that belongs to
// the evaluation pool (C587 A.6), or null.  `evaluationBlock` is the block of
// the poll (sec:mads-block); `threads` and `evaluationCpuLimit` are the pool's
// (sec:outer-evaluation-pool).  Real \labels of docs/theoryGuide.tex.
const OUTER_POOL_KEY_DEST: Record<string, string> = {
  evaluationBlock: "sec:mads-block",
  search: "sec:mads-search",
  threads: "sec:outer-evaluation-pool",
  evaluationCpuLimit: "sec:outer-evaluation-pool",
  // C649: `hessianUpdate bfgs | dfp;` of `method sqp` (an options key read by the
  // same lookup): the DFP/BFGS subsection.
  hessianUpdate: "sec:sqp-dfp-bfgs",
};

export function outerPoolKeyTheoryLink(key: string): string | null {
  const dest = OUTER_POOL_KEY_DEST[key];
  return dest ? guideUrl("theoryGuide", dest) : null;
}

// Which postDict request a published view came from, or null: a ternary
// view's op is `ternary:<name>`; a calibration view is named `calibration_...`.
export function postDictKeyOfView(item: { op: string; name: string }): string | null {
  if (item.op.startsWith("ternary:")) return "ternary";
  if (item.name.startsWith("calibration_")) return "calibration";
  return null;
}
