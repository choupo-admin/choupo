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
  Bundle every tutorial under Choupo/tutorials/<category>/<name>/ at
  build time so the GUI can switch between them without a backend.
  Vite's import.meta.glob inlines the dict files as raw strings.

  Tutorial layout -- a top-level folder is a DISCIPLINE a student studies,
  never a binary (ruled 2026-09-20); the binary is each case's own
  controlDict.application:
      tutorials/
        steady/    <subclass>/<name>/...  steady-state process simulation
        unsteady/  <name>/...             transient process simulation, no loop
        ctrl/      <name>/...             process control (control loops)
        batch/     <subclass>/<name>/...  batch processes
        props/     <subclass>/<name>/...  thermophysical properties
        plant/     <name>/...             integrated plant design (sectors)

  All five binaries are built as WASM (see make/wasm.mk) and runnable
  in the browser.
\*---------------------------------------------------------------------------*/

import { parse, toJson } from "../dict/index.js";
import type { CaseFiles } from "../case/types.js";
import ALIASES_RAW from "../../../tutorials/ALIASES?raw";

// Raw dict text bundled at build time.  Keys look like
//   "../../../tutorials/steady/process01_reactor_flash/system/controlDict"
//
// The `**` patterns capture nested case-local artefacts under
// `constant/<sub>/<file>` (e.g. user-defined components at
// constant/components/<name>.dat introduced ).  Files at
// the top level of system/ or constant/ also match.
// Bundle the INPUT files under each case.  Sectored cases nest
// their sectors / units in subfolders (`<sector>/system/...`,
// `<sector>/<unit>/system/...`), so we can no longer restrict the glob to
// system/ + constant/ at the case root --- we grab the whole tree.  But we
// EXCLUDE generated run output at the glob level (negative patterns), not
// just in `ingest`: an eager glob inlines every match as a raw string, so
// leaving logs / reports / per-case binaries in would bloat the bundle and
// (worse) bake stale content into it --- e.g. an old `log.*` carrying the
// project's former name and absolute paths.  Inputs only.
export const CASE_FILES = import.meta.glob(
  [
    "../../../tutorials/*/*/**/*",
    "!../../../tutorials/**/reports/**",
    // Equipment specification sheets: a RUN OUTPUT, regenerated whole on
    // every run like `converged/`.  Gitignored, so today the glob cannot
    // reach one -- this line is the second lock, because the first is one
    // `.gitignore` edit away from being gone and the failure is invisible:
    // a committed sheet becomes a raw string in the shipped bundle, and one
    // machine's stale sizing is served to every visitor before they run
    // anything.
    "!../../../tutorials/**/design/**",
    // `props/curation/fixtures` is a folder of raw XML FIXTURES (read by the
    // Database-to-parameters tool through its own `?raw` import), not a case:
    // it has neither dictionary, so the index skipped it with a console
    // warning on every page load (browser pass 2026-11-24).  Left out at the
    // glob, the warning has no source and the XML is not bundled twice.
    "!../../../tutorials/props/curation/fixtures/**",
    // The SOLVED state view.  Gitignored, so the glob cannot reach one today
    // -- but since 2026-09-06 it also carries each unit's INTERIOR
    // (`converged/internalStates/<SECTOR>/<unit>`), which is exactly the sizing-sheet
    // failure again: one machine's stale stage profile baked into the shipped
    // bundle.  Locked here for the same reason `design/` is, and the two now
    // stand or fall together.
    "!../../../tutorials/**/converged/**",
    // The measured points a C282 curation case REGENERATES from the DOIs it
    // declares (`bin/choupo-curate fetch`).  Gitignored -- the series are NOT
    // copied into the tree (Vitor, 2026-11-10) -- and locked here too: a
    // site built on a machine that fetched them would otherwise inline the
    // articles' measurements into the shipped bundle.
    "!../../../tutorials/**/archiveExtracts/**",
    // The interior a case DECLARES is NOT excluded, and that is the point: it
    // lives in `0/internalStates/<SECTOR>/<unit>`, it is tracked, it is a case INPUT,
    // and the browser must read it exactly as the native run does.
    // postProcessing/ is RUN OUTPUT (the views a run writes, with their
    // views.index): gitignored, never a case input.  A gate or a test that runs
    // a case in the tree leaves it there, and it must not reach the bundle.
    "!../../../tutorials/**/postProcessing/**",
    "!../../../tutorials/**/.build/**",
    "!../../../tutorials/**/log.*",
    // Solver-generated CSVs, by the SAME rule `.gitignore` uses for them:
    // every `tutorials/**/*.csv` is a run output EXCEPT a dataset shipped at
    // `constant/experimental/*.csv` (a case INPUT -- membrane12's digitised
    // figures, the Farelo solubilities, a measured breakthrough curve the Lub
    // scale-up tool reads through `extraFiles`).  The filename is chosen in
    // each case's dicts (`ternary.csv`, `txy.csv`, a sweep's output), so no
    // list of names can be complete; only the location rule is.  Fast-glob
    // cannot re-include after an ignore, so the exception is written as the
    // two ignores it implies: a CSV is dropped unless its parent is
    // `experimental` AND that folder's parent is `constant`.
    // Why it matters beyond size: every bundled file is written verbatim into
    // MEMFS before a run, and the worker harvests EVERY `*.csv` under the case
    // root as a run output -- so a stale `txy.csv` from one machine's native
    // run would be drawn as this run's answer, even by a run that wrote none.
    // (`trajectory.csv` was the one name excluded before; the rule covers it.)
    //  `constant/reference/*.csv` is the same kind of INPUT (DEV.md 4c C147):
    //  the reference data a case's views set beside its run.
    "!../../../tutorials/**/!(experimental|reference)/*.csv",
    "!../../../tutorials/**/!(constant)/experimental/*.csv",
    "!../../../tutorials/**/!(constant)/reference/*.csv",
    // The sidecar of balanceTrajectory.csv, gitignored beside it and harvested
    // by the worker the same way.
    "!../../../tutorials/**/balanceTrajectory.meta",
    // Golden-master KPI files (bin/runTests --record): regression fodder,
    // never a case input the solver reads -- keep them out of the bundle.
    "!../../../tutorials/**/expected",
    // Transient time-snapshot dirs (choupoBatch/choupoCtrl `solutionControl
    // { write true; }`): the authored `0/` is the initial state and stays, but
    // `50/ 100/ ... 1000/` and `1/ 2/ 3/ ...` are RUN OUTPUTS -- never bundle
    // them (they bloat the tree and bake in one machine's run state; the browser
    // regenerates the transient in MEMFS when the case is run).
    "!../../../tutorials/**/[1-9]*/**",
    // Case DOCUMENTS (a project brief, a thermodynamic-basis note): LaTeX
    // sources and the PDFs built from them, for the human reading the case,
    // never inputs the solver reads.  A PDF matched by this eager `?raw` glob
    // becomes several hundred kilobytes of binary inlined as a JavaScript
    // string in the shipped bundle -- the `ai/**` failure one file type worse,
    // because the string is not even readable.  The case's README.md is what
    // the GUI shows as its lesson, and that stays.
    "!../../../tutorials/**/docs/**",
    // Agent-teaching artefacts: an in-GUI / local console may scaffold these
    // into a case (born-taught), but they are NOT case inputs the solver reads,
    // and ai/choupo-authoring.md is ~113 KB -- inlining one per tutorial would
    // bloat the bundle by megabytes.  Exclude them outright.
    "!../../../tutorials/**/ai/**",
    "!../../../tutorials/**/.claude/**",
    "!../../../tutorials/**/AGENTS.md",
    "!../../../tutorials/**/CLAUDE.md",
    // Sealed self-containment snapshots (bin/choupo-import): the corpus-wide
    // sealing wave puts a constant/propertyData/ tree (records + manifest)
    // in every case -- ~5 MiB raw over ~284 cases if inlined.  The browser
    // build ships the standards catalogue anyway, so excluding the snapshot
    // just means the GUI runs the case UNSEALED (manifest absent -> the
    // engine's normal standards resolution) with identical physics.  The
    // sealed leg stays a native-audit feature, not a bundle tax.
    "!../../../tutorials/**/constant/propertyData/**",
    // Archived tutorials (pre-2026-05-27 reorganisation): kept as
    // regression fodder for bin/runTests, hidden from the GUI to keep
    // the menu aligned with the new comparison-first philosophy.
    "!../../../tutorials/props/old/**",
  ],
  { query: "?raw", import: "default", eager: true },
) as { [path: string]: string };

// Tutorials whose setup leans on sub-directories under constant/ that
// the current browser-side adapter does not propagate into MEMFS.
// Listed by full identifier "category/shortName".
const UNSUPPORTED_PATHS_IN_BROWSER: ReadonlySet<string> = new Set([
  // fitNRTL01 stays: its outerDict fitBinaryPair requires INLINE pairs (known
  // limitation #4) and it ships constant/experiments/ -- a genuine browser gap.
  // process04 was removed (2026-06-03): its only special file is a nested
  // constant/binaryPairs/NRTL/ethanol-water.dat, which the worker mkdir-p's into
  // MEMFS via extraFiles -- the "subdirectories not bundled" reason is stale.
  // (Key carries the sub-class folder since the 2026-06-03 reorganisation.)
  "steady/optimisation/fitNRTL01_ethanol_water",
]);

export type Category = "steady" | "unsteady" | "batch" | "ctrl" | "props" | "plant";

/** The `application` word of a controlDict's raw text -- ONE home for the
 *  folder-independent reading of which binary a case runs on.  The regex is
 *  the one bin/runTests and bin/runCase use; the default is the engine's own
 *  (a case that omits the key runs choupoSolve).  Exported pure for the test. */
export function applicationOf(controlDictText: string | undefined): string {
  const m = /^\s*application\s+(\w+)/m.exec(controlDictText ?? "");
  return m?.[1] ?? "choupoSolve";
}

export interface TutorialEntry {
  /** Full identifier including category, e.g. "steady/flash01_benzene_toluene". */
  name: string;
  /** Just the leaf name, e.g. "flash01_benzene_toluene". */
  shortName: string;
  /** The tutorial's category folder. */
  category: Category;
  /** Pedagogical sub-class WITHIN the category (e.g. "Membranes (NF/RO)"),
   *  derived from the leaf name -- a GUI-only grouping, NOT a folder on disk
   *  (the identifier stays `<category>/<shortName>`).  "" if the category is
   *  not sub-classed (unsteady / ctrl / plant: too few to bother). */
  subclass: string;
  /** A drilled sub-node only: the `0/` paths the registry PROJECTED from
   *  the root case's own `0/` (the parent's seed, never the sub-case's
   *  authored state).  A drill's converged feed replaces them (C50). */
  projectedZero?: string[];
  /** One-line description extracted from controlDict.description (may be empty). */
  description: string;
  /** The binary this case runs on -- `controlDict.application`, read from the
   *  case's own text (the same `^\s*application\s+(\w+)` bin/runTests reads),
   *  `choupoSolve` ONLY when the key is absent, NEVER inferred from the folder
   *  (a folder is a discipline: steady/ holds choupoProps cases, unsteady/
   *  runs choupoSemiContinuous). */
  application: string;
  /** The case's audience, the `tier` word of its controlDict ("witness" /
   *  "tutorial" / "showcase" -- bin/curate/check_case_tiers owns the
   *  vocabulary); "" when undeclared.  `tutorial` is the FIRST PATH: the
   *  cases a student meets first, each carrying a README.md lesson. */
  tier: string;
  /** The case's README.md, raw -- the lesson (case/lesson.ts renders it).
   *  Undefined when the case has none. */
  readme?: string;
  files: CaseFiles;
  /** If set, the WASM solver cannot run this --- greys it out. */
  unsupportedReason?: string;
}

// Sub-node index (sectored cases): every node WITH a `.cho` below the case
// root (a sector or unit) becomes a CASE in its own right --- re-rooted, with
// thermoPackage/controlDict inherited from the nearest ancestor (the cascade).
// Keyed by full path "plant/ChemicalPlantTutorial/CONCENTRATION".  Not shown
// in the File->Open list (would clutter it); reachable via tutorialByName so a
// "?case=<sub-node>" URL (opened by clicking a sector) loads it.
const SUBNODES: { [name: string]: TutorialEntry } = {};

export const TUTORIALS: TutorialEntry[] = buildIndex();

/** Tutorials grouped by category, in the order they should appear. */
export const TUTORIALS_BY_CATEGORY: {
  category: Category;
  label: string;
  entries: TutorialEntry[];
}[] = [
  // A folder is a DISCIPLINE, never a binary (ruled 2026-09-20): steady/
  // holds two choupoProps cases and unsteady/ runs choupoSemiContinuous, so
  // a label naming a binary per folder would be the restatement that went
  // false.  Each entry carries its own `application`, read from its dicts.
  { category: "steady",   label: "Steady-state process simulation", entries: [] },
  { category: "unsteady", label: "Unsteady (transient, no control loop)", entries: [] },
  { category: "ctrl",     label: "Process control", entries: [] },
  { category: "batch",    label: "Batch processes", entries: [] },
  { category: "props",    label: "Thermophysical properties", entries: [] },
  { category: "plant",    label: "Plant design (sectors)", entries: [] },
];
for (const t of TUTORIALS) {
  const g = TUTORIALS_BY_CATEGORY.find((x) => x.category === t.category);
  if (g) g.entries.push(t);
}


// -- Sub-classes (folders on disk + GUI grouping) ---------------------------
// The 2026-06-03 reorganisation put steady/batch/props cases into sub-class
// SUBFOLDERS on disk (e.g. tutorials/steady/membranes/membrane01_...).  The
// case identifier therefore INCLUDES the sub-class (<cat>/<subclass>/<case>)
// and the slug IS the folder name.  unsteady/, ctrl/ and plant/ stay flat (few
// cases, and a plant is organised by sectors).  Below: which categories are sub-classed, the menu order
// of the slugs, and a pretty label per slug for the Open-Case dialog.
function isSubclassed(cat: string): boolean {
  return cat === "steady" || cat === "batch" || cat === "props";
}
const SUBCLASS_ORDER: Partial<Record<Category, string[]>> = {
  steady: ["flash", "distillation", "absorption", "reactors", "gibbs",
           "membranes", "electrodialysis", "heat", "gas-solid", "crystallisation", "evaporation",
           "drying", "rotating", "power", "utilities", "flowsheets",
           "optimisation", "thermo", "userops"],
  batch: ["reactor", "still", "recipes"],
  props: ["compare", "estimate"],
};
const SUBCLASS_LABEL: { [slug: string]: string } = {
  flash: "Phase equilibrium & flash",
  distillation: "Distillation & shortcut",
  absorption: "Absorption, stripping & extraction",
  reactors: "Reactors (CSTR / PFR)",
  gibbs: "Gibbs reactors",
  membranes: "Membranes (NF / RO)",
  electrodialysis: "Electrodialysis",
  heat: "Heat transfer & integration",
  "gas-solid": "Gas–solid separation",
  crystallisation: "Crystallisation",
  evaporation: "Evaporation",
  drying: "Drying",
  rotating: "Rotating equipment",
  power: "Power cycles",
  utilities: "Utilities & heat sources",
  flowsheets: "Flowsheets & recycle",
  optimisation: "Optimisation, sensitivity & fitting",
  thermo: "Thermodynamic models",
  userops: "Custom unit ops",
  reactor: "Batch reactor",
  still: "Rayleigh still",
  recipes: "Recipes",
  compare: "Compare & overlay",
  estimate: "Estimate a component",
  //  Unlabelled folders rendered as raw slugs in the Open Case browser --
  //  "economics" and "thermoTest" sat beside "Phase equilibrium & flash"
  //  (found walking the modal, 2026-08-29).  A key may serve two categories
  //  (steady/hydraulics + props/hydraulics), so those names stay neutral.
  economics: "Process economics",
  hydraulics: "Hydraulics & piping",
  separation: "Adsorption (PSA / TSA)",
  solids: "Pneumatic conveying",
  thermoTest: "Thermo model verification",
  adsorption: "Adsorption isotherms",
  curation: "Curation & evidence",
  electrolyte: "Electrolytes & speciation",
  fit: "Parameter fitting",
  kinetics: "Kinetics",
  molecular: "Molecular models (γ / EoS)",
  scan: "Property scans & diagrams",
  steam: "Steam & water",
  adsorber: "Fixed-bed adsorption",
  combustion: "Combustion",
  membrane: "Diafiltration & batch membranes",
  //  batch/plant/ (DEV.md 4c C106): a WHOLE plant that runs in lots.  The
  //  slug is used only under batch/ -- plant/ is a flat category -- and its
  //  cases run whatever binary their controlDict names (choupoSolve today).
  plant: "Plant design (run in lots)",
};

/** A label for ONE category's folder, where the slug alone would borrow
 *  another category's meaning.  The plain table above is keyed on the slug,
 *  and two folders share a slug across categories: `membrane` is the batch
 *  diafiltration rig under batch/ and the DSPM-DE / polarisation benches
 *  under props/, so props/membrane was listed as "Diafiltration & batch
 *  membranes" (found 2026-10-24, walking the dialog for the membranes Vítor
 *  could not find); `reactor` is the batch reactor under batch/ and the
 *  catalyst-pellet (Thiele) benches under props/.  Looked up first. */
const SUBCLASS_LABEL_IN: { [catSlash: string]: string } = {
  "props/membrane": "Membrane transport (DSPM-DE / polarisation)",
  "props/reactor": "Catalyst pellet (Thiele / Prater)",
};

/** The label a sub-class is shown under ("" for none) -- read by the folder
 *  browser AND the Open Case search, so a result names its folder as the
 *  browser does.  `category` selects a category-specific label where one is
 *  declared (see SUBCLASS_LABEL_IN). */
export function subclassLabel(slug: string, category?: string): string {
  if (!slug) return "";
  return (category ? SUBCLASS_LABEL_IN[`${category}/${slug}`] : undefined)
    || SUBCLASS_LABEL[slug] || slug;
}

/** The folder a tutorial lives in ON DISK, as a reader would type it after
 *  `tutorials/`: `steady/membranes/`, or `ctrl/` for a flat category.  The
 *  dialog prints it beside every label, because the label is a description
 *  and the path is what a README, a terminal and `runCase` say. */
export function tutorialFolderPath(category: string, slug: string): string {
  return slug ? `${category}/${slug}/` : `${category}/`;
}

export interface SubclassGroup {
  slug: string;
  label: string;
  entries: TutorialEntry[];
}

/** The sub-class groups for a category, in menu order, each with its entries.
 *  Empty sub-classes are dropped; any slug not in the order list is appended
 *  (alphabetically) at the end.  Returns `null` when the category is NOT
 *  sub-classed -- the modal then shows a flat case list (ctrl / plant). */
export function subclassGroupsFor(category: Category): SubclassGroup[] | null {
  const order = SUBCLASS_ORDER[category];
  if (!order) return null;
  const cat = TUTORIALS_BY_CATEGORY.find((g) => g.category === category);
  const entries = cat ? cat.entries : [];
  const make = (slug: string): SubclassGroup => ({
    slug,
    label: subclassLabel(slug, category),
    entries: entries.filter((e) => e.subclass === slug),
  });
  const groups: SubclassGroup[] = [];
  const seen = new Set<string>();
  for (const slug of order) {
    seen.add(slug);
    const g = make(slug);
    if (g.entries.length) groups.push(g);
  }
  const leftovers = [...new Set(entries.map((e) => e.subclass))]
    .filter((s) => s && !seen.has(s))
    .sort();
  for (const slug of leftovers) groups.push(make(slug));
  // Alphabetical by the DISPLAYED label (Vítor's ask): the SUBCLASS_ORDER
  // above is kept only as the set of known slugs (for the leftover split) --
  // the menu itself sorts by what the student reads, not a curated sequence.
  groups.sort((a, b) => a.label.localeCompare(b.label));
  return groups;
}

/** THE FIRST PATH: every `tier tutorial;` case, in category order, then in
 *  the SUBCLASS_ORDER above (flash before distillation before reactors --
 *  the one curriculum-shaped order the module already declares), then by
 *  name.  It is a SET, not a sequence -- the tree declares no order, and
 *  each README names the case to open next in prose; a declared order would
 *  be a case-format decision and is not taken here.  Read by the Open Case
 *  dialog's "start here" folder; the four welcome cards are the hand-picked
 *  entrance and must all lie inside it (tests/firstPath.test.ts). */
export const FIRST_PATH: TutorialEntry[] = TUTORIALS_BY_CATEGORY.flatMap((g) => {
  const order = SUBCLASS_ORDER[g.category] ?? [];
  const rank = (e: TutorialEntry) => {
    const k = order.indexOf(e.subclass);
    return k < 0 ? order.length : k;
  };
  return g.entries
    .filter((e) => e.tier === "tutorial")
    .sort((a, b) => rank(a) - rank(b) || a.shortName.localeCompare(b.shortName));
});

function buildIndex(): TutorialEntry[] {
  type Collected = { [rel: string]: string };
  const collected: {
    [key: string]: { category: Category; shortName: string; files: Collected };
  } = {};

  const ingest = (absPath: string, body: string) => {
    // The case root is <cat>/<name> for FLAT categories (unsteady, ctrl, plant) and
    // <cat>/<subclass>/<name> for SUB-CLASSED ones (steady, batch, props).
    // `rel` is ANY path under the case root --- system/, constant/, OR a
    // sector subfolder (concentration/system/flowsheetDict,...).  The case
    // IDENTIFIER (`key`) includes the sub-class, matching the folder on disk.
    const m = /\/tutorials\/(.+)$/.exec(absPath);
    if (!m || !m[1]) return;
    const segs = m[1].split("/");
    const cat = segs[0];
    if (cat !== "steady" && cat !== "unsteady" && cat !== "batch"
        && cat !== "ctrl" && cat !== "props" && cat !== "plant")
      return;
    const rootLen = isSubclassed(cat) ? 3 : 2; // segments forming the case root
    if (segs.length <= rootLen) return;        // not a file inside a case
    const rel = segs.slice(rootLen).join("/");
    // Skip generated output (reports/, per-case build dirs).
    if (rel.startsWith("reports/") || rel.includes("/.build/")) return;
    const key = segs.slice(0, rootLen).join("/");
    const shortName = segs[rootLen - 1]!; // the case leaf folder
    if (!collected[key]) collected[key] = { category: cat as Category, shortName, files: {} };
    collected[key].files[rel] = body;
  };

  for (const [absPath, body] of Object.entries(CASE_FILES)) ingest(absPath, body);

  const out: TutorialEntry[] = [];
  for (const key of Object.keys(collected).sort()) {
    const { category, shortName, files } = collected[key]!;
    const bin = applicationOf(files["system/controlDict"]);

    //: all three binaries are built as WASM, so batch/ctrl
    // cases ARE runnable in the browser.  The only remaining cases
    // that cannot run in the browser are the few with nested
    // sub-directories under constant/ that the worker does not yet
    // propagate into MEMFS (fitNRTL01 needs constant/experiments/,
    // process04 needs constant/binaryPairs/).
    let unsupportedReason: string | undefined;
    if (UNSUPPORTED_PATHS_IN_BROWSER.has(key)) {
      unsupportedReason =
        "This case can be viewed in the GUI, but the browser solver"
        + " cannot run it (it needs subdirectories under constant/"
        + " that are not bundled for the browser yet)."
        + `  To run it from a terminal:./${bin} tutorials/${key}`;
    }
    // A data-only folder (e.g. a curated experimental dataset under
    // constant/ with no system/ yet -- a curation artefact, not a runnable
    // case) must NEVER kill the whole catalogue at module eval: warn loudly
    // and skip it.  It becomes a tutorial the day it gains its dicts.
    let cf: CaseFiles;
    try {
      cf = filesToCaseFiles(key, files);
    } catch (e) {
      console.warn(`[tutorials] skipping '${key}':`, e instanceof Error ? e.message : e);
      continue;
    }
    const rawDesc = cf.controlDict["description"];
    const description = typeof rawDesc === "string" ? rawDesc : "";
    const rawTier = cf.controlDict["tier"];
    const entry: TutorialEntry = {
      name: key,
      shortName,
      category,
      // The sub-class slug is the middle path segment for sub-classed
      // categories (key = <cat>/<subclass>/<case>), "" for flat ones.
      subclass: isSubclassed(category) ? key.split("/")[1]! : "",
      description,
      application: bin,
      tier: typeof rawTier === "string" ? rawTier : "",
      files: cf,
      unsupportedReason,
    };
    if (files["README.md"] !== undefined) entry.readme = files["README.md"];
    out.push(entry);
    for (const sn of subNodesFor(key, category, shortName, files)) SUBNODES[sn.name] = sn;
  }
  return out;
}

// Build a CASE for every sub-node (a folder below the case root carrying its
// own `.cho`): re-root the files under that folder, and inherit the
// thermoPackage / controlDict from the nearest ancestor that has them (the
// same cascade the C++ engine does with resolveUp).
// Project a plant's 0/ stream state onto a drilled sub-case.  The root stores
// streams sector-OWNED (`0/BRINE/liquor`); a drilled sector or unit is re-rooted
// at `sectors/<S>/...` and reads its OWN streams by NAME, so return the streams
// the sub-case's flowsheetDict NAMES (a composite's `connections` edge keys, a
// leaf's `inputs`+`outputs`) as a flat `0/<stream>` map pulled from the root 0/.
// Only the referenced streams -- a run's completeness check rejects extra 0/ files.
// Resolve a member's LOCAL stream name up the ancestor chain to the name the
// root 0/ stores it under.  A boundary INLET is renamed at every level the
// parent wires `<parentName> { to <child>/<localName> }` (root ToConcentration
// -> CONCENTRATION DilutedJuice -> Evap1 Feed); an internal/outlet stream is
// stored under its own name, so the chain stops at the first level with no `to`
// match and the basename wins.  `memberDir` is the sub-case's folder path
// relative to the case root (e.g. "CONCENTRATION/Evap1").
function resolveRootStreamName(
  name: string, memberDir: string, rootFiles: { [p: string]: string },
): string {
  const segs = memberDir.split("/").filter(Boolean);
  let cur = name;
  for (let i = segs.length - 1; i >= 0; i--) {
    const child = segs[i]!;
    const pdir = segs.slice(0, i).join("/");
    const pfs = rootFiles[(pdir ? pdir + "/" : "") + "system/flowsheetDict"]
             ?? rootFiles[(pdir ? pdir + "/" : "") + "flowsheetDict"];
    if (!pfs) break;
    let mapped: string | null = null;
    try {
      const pj = toJson(parse(pfs, { sourceName: "anc" })) as { [k: string]: unknown };
      const pconns = pj["connections"];
      if (pconns && typeof pconns === "object" && !Array.isArray(pconns))
        for (const [key, val] of Object.entries(pconns as { [k: string]: unknown })) {
          const to = (val as { to?: unknown })?.["to"];
          if (typeof to === "string" && to === `${child}/${cur}`) { mapped = key; break; }
        }
    } catch { /* unparseable ancestor -- stop chaining */ }
    if (mapped === null) break;
    cur = mapped;
  }
  return cur;
}

export function projectRootStreamState(
  subFsText: string,
  rootFiles: { [relPath: string]: string },
  memberDir?: string,
): { [relPath: string]: string } {
  const out: { [relPath: string]: string } = {};
  try {
    const j = toJson(parse(subFsText, { sourceName: "sub" })) as { [k: string]: unknown };
    // The streams this sub-case NAMES.  A COMPOSITE names them as connection
    // edge keys (its boundary block may use different labels -> an orphan, so we
    // do NOT read it).  A LEAF has no connections: its boundary inlets/outlets
    // (or inputs/outputs) ARE its streams.  ONLY these -- a run's completeness
    // check rejects a 0/ file the graph does not name.
    const wanted = new Set<string>();
    const conns = j["connections"];
    const hasConns = !!conns && typeof conns === "object" && !Array.isArray(conns);
    if (hasConns) for (const k of Object.keys(conns as object)) wanted.add(k);
    const bnd = j["boundary"] as { [k: string]: unknown } | undefined;
    const named = hasConns
      ? [j["inputs"], j["outputs"]]
      : [j["inputs"], j["outputs"], bnd?.["inlets"], bnd?.["outlets"]];
    for (const src of named)
      if (Array.isArray(src)) for (const s of src) if (typeof s === "string") wanted.add(s);

    const root0: { [base: string]: string } = {};
    for (const [r, body] of Object.entries(rootFiles))
      if (r.startsWith("0/")) root0[r.slice(r.lastIndexOf("/") + 1)] = body;
    for (const nm of wanted) {
      const src = memberDir ? resolveRootStreamName(nm, memberDir, rootFiles) : nm;
      if (root0[src]) out[`0/${nm}`] = root0[src];
    }
  } catch { /* unparseable flowsheetDict -- no projection */ }
  return out;
}

function subNodesFor(rootName: string,
  category: Category,
  shortName: string,
  files: { [rel: string]: string },
): TutorialEntry[] {
  const out: TutorialEntry[] = [];
  for (const rel of Object.keys(files)) {
    if (!rel.endsWith(".cho")) continue;
    const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
    if (dir === "") continue; // the root.cho -- that's the case itself

    const sub: { [r: string]: string } = {};
    for (const [r, body] of Object.entries(files))
      if (r.startsWith(dir + "/")) sub[r.slice(dir.length + 1)] = body;

    // Cascade the single-file required dicts from the nearest ancestor.
    for (const need of ["constant/thermoPhysPropDict", "constant/propertyDict",
                        "system/controlDict"]) {
      if (sub[need]) continue;
      let p = dir;
      while (p !== "") {
        p = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
        const cand = (p ? p + "/" : "") + need;
        if (files[cand]) { sub[need] = files[cand]; break; }
      }
    }
    // Cascade EVERY constant/ asset from each ancestor folder.  Without
    // this the sub-case ships to MEMFS without files like
    // constant/components/<name>.dat or constant/binaryPairs/<pair>.dat
    // that the parent provides; the native engine walks up the real
    // filesystem to find them but the WASM build sees only what is
    // written into MEMFS, so the sector would die on the first lookup.
    // A sub-case's own file at the same relative path wins over the
    // ancestor's (already populated above by the prefix grab).
    let p = dir;
    while (p !== "") {
      p = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
      const prefix = p ? `${p}/constant/` : "constant/";
      for (const [r, body] of Object.entries(files)) {
        if (!r.startsWith(prefix)) continue;
        const local = "constant/" + r.slice(prefix.length);
        if (!sub[local]) sub[local] = body;
      }
    }

    // Flatten `inherits` in the drilled sub-case's propertyDict.  A sector's
    // propertyDict carries `inherits "../../../constant"`, but the parent
    // constant/ lives OUTSIDE this flattened sub-case, so that path no longer
    // resolves (the engine would die: "Cannot open .../constant/propertyDict").
    // Each sector's propertyDict already declares a COMPLETE world (components +
    // chemistry + property methods) and the cascade above copied its
    // propertyData/, so the effective config is fully materialised here -- drop
    // the now-dangling inherits.  This is the "standalone export" step (resolve
    // includes, materialise the effective property configuration).
    for (const pd of ["constant/thermoPhysPropDict", "constant/propertyDict"])
      if (sub[pd] && /^\s*inherits\s/m.test(sub[pd]!))
        sub[pd] = sub[pd]!.replace(
          /^\s*inherits\s+.*$/m,
          "// inherits flattened for the standalone drilled sub-case (effective config materialised)");

    // Project the plant's 0/ stream state into the drilled sub-case (the root
    // stores streams sector-OWNED under 0/<SECTOR>/; a re-rooted sector/unit
    // reads them by NAME -- without this the drilled tab shows no values).
    const subFsText = sub["system/flowsheetDict"];
    //  The projected paths are REMEMBERED: they are the parent's seed, not
    //  the sub-case's own state, and a drill's converged feed must replace
    //  them on Run (drillSeed.applyDrillFeeds, C50).
    let projectedZero: string[] = [];
    if (subFsText && !Object.keys(sub).some((r) => r.startsWith("0/"))) {
      // `dir` (the member's folder path under the case root) lets the projection
      // resolve boundary-inlet renames up the whole ancestor chain, so a nested
      // unit's feed traces to the root 0/ it is stored under.
      const projection = projectRootStreamState(subFsText, files, dir);
      projectedZero = Object.keys(projection);
      Object.assign(sub, projection);
    }

    // The sub-node's identifier is the ROOT case's FULL name + the folder path,
    // so a drill lookup (`${tutorialName}/${child}`) matches.  Using shortName
    // dropped the sub-class segment (steady/CRYSTALLISATION/...), so a subclassed
    // case's units were registered under the wrong key and never drilled.
    const name = `${rootName}/${dir}`;
    try {
      const cf = filesToCaseFiles(name, sub);
      const rawDesc = cf.controlDict["description"];
      out.push({
        name,
        shortName: `${shortName}/${dir}`,
        category,
        subclass: "", // sector sub-nodes are reached by URL, not the menu
        description: typeof rawDesc === "string" ? rawDesc : "",
        // A drilled sub-node runs on the binary its inherited controlDict
        // names (the cascade above copied the nearest ancestor's), read the
        // same way as a root case -- never from the folder.
        application: applicationOf(sub["system/controlDict"]),
        tier: "",   // a sub-node inherits no audience; the ROOT case declares it
        files: cf,
        ...(projectedZero.length ? { projectedZero } : {}),
      });
    } catch {
      // a sub-node missing a required dict (no flowsheetDict,...) -- skip it
    }
  }
  return out;
}

// Exported so the workspace client (cases/workspace.ts) can turn a case's
// {relPath: rawText} map -- whether bundled here or fetched live from the
// bridge -- into a CaseFiles through the SAME contract (throws on a missing
// required dict; keeps raw text + extras).
export function filesToCaseFiles(name: string,
  files: { [rel: string]: string },
): CaseFiles {
  const required = (rel: string): string => {
    const t = files[rel];
    if (t === undefined) {
      throw new Error(
        `Tutorial '${name}' is missing required file '${rel}'`,
      );
    }
    return t;
  };
  const optional = (rel: string): string | undefined => files[rel];

  // Either flowsheetDict (solve/batch/ctrl) or propsDict (props) is
  // required; pick whichever exists.
  const fsText = optional("system/flowsheetDict");
  const psText = optional("system/propsDict");
  if (!fsText && !psText)
    throw new Error(
      `Tutorial '${name}' has neither system/flowsheetDict nor system/propsDict`,
    );

  // The thermo source is constant/thermoPhysPropDict -- THE case grammar
  // since the 2026-07-18 consolidation (the v1 constant/propertyDict was
  // retired; the engine refuses it with a migration pointer).  The v1 name
  // is still read here as a courtesy for user cases mid-migration.
  const v2Text = optional("constant/thermoPhysPropDict");
  const pdictText = optional("constant/propertyDict");
  const thermoText = v2Text ?? pdictText;
  if (!thermoText)
    throw new Error(
      `Tutorial '${name}' is missing required file 'constant/thermoPhysPropDict'`,
    );
  const cf: CaseFiles = {
    controlDict: toJson(parse(required("system/controlDict"), { sourceName: "controlDict" })),
    // Thermo foundation for the Props view.  All three forms declare
    // `components ( ... )`; without this a propertyDict/propertyPackage plant
    // would show "Components (none)".
    thermoPackage: toJson(parse(thermoText, {
      sourceName: v2Text ? "thermoPhysPropDict" : "propertyDict" })),
  };
  if (fsText) cf.flowsheet = toJson(parse(fsText, { sourceName: "flowsheetDict" }));
  if (psText) cf.propsDict = toJson(parse(psText, { sourceName: "propsDict" }));
  const r = optional("constant/reactions");
  if (r !== undefined) cf.reactions = toJson(parse(r, { sourceName: "reactions" }));
  const sd = optional("system/solverDict");
  if (sd !== undefined) cf.solverDict = toJson(parse(sd, { sourceName: "solverDict" }));
  const od = optional("system/outerDict");
  if (od !== undefined) cf.outerDict = toJson(parse(od, { sourceName: "outerDict" }));
  const pd = optional("system/postDict");
  if (pd !== undefined) cf.postDict = toJson(parse(pd, { sourceName: "postDict" }));

  // Anything not recognised (e.g. case-local component files under
  // constant/components/, the.cho marker, etc.) is preserved as raw
  // passthrough.  The WASM adapter writes these verbatim into MEMFS so
  // the solver can read them from disk.
  const KNOWN = new Set<string>([
    "system/controlDict",
    "system/flowsheetDict",
    "system/propsDict",
    "system/solverDict",
    "system/outerDict",
    "system/postDict",
    "constant/propertyDict",
    "constant/reactions",
  ]);
  const extras: { [k: string]: string } = {};
  for (const [rel, body] of Object.entries(files)) {
    if (KNOWN.has(rel)) continue;
    extras[rel] = body;
  }
  if (Object.keys(extras).length > 0) cf.extraFiles = extras;

  // Keep every file's ORIGINAL raw text (with comments) for the Case
  // viewer.  The `.cho` marker is kept too (was skipped when always empty):
  // it is the GUI's home for the saved canvas layout -- FlowCanvas seeds the
  // arrangement from its JSON, "Save layout to case" writes it (see layout.ts).
  const raws: { [k: string]: string } = {};
  for (const [rel, body] of Object.entries(files)) {
    raws[rel] = body;
  }
  cf.rawFiles = raws;
  return cf;
}

export const DEFAULT_TUTORIAL = "plant/ChemicalPlantTutorial";

// -- Renamed cases: the alias map (DEV.md 4c C68) ---------------------------
// A tutorial renamed in the tree keeps a shared `?case=<old>` link working.
// The mapping has ONE home, `tutorials/ALIASES` (bin/runCase reads the same
// file); it is imported raw here.  An alias is NEVER a second case: it is not
// an entry of TUTORIALS (the index is built from directories, and an old name
// has none), so the Open-Case list, the catalogue and every listing show the
// canonical name only -- the map is consulted when a NAME is looked up.  A
// static import, so a missing file breaks the build instead of emptying the
// map in silence.
/** Parse the ALIASES text: `<old> <new>` per line, `#` comments.  Exported
 *  pure for the test. */
export function parseCaseAliases(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const [oldName, newName, ...rest] = line.split(/\s+/);
    if (!oldName || !newName || rest.length > 0)
      throw new Error(`tutorials/ALIASES: malformed line '${raw}'`);
    out[oldName] = newName;
  }
  return out;
}

export const CASE_ALIASES: Readonly<Record<string, string>> = parseCaseAliases(ALIASES_RAW);

/** The canonical identifier of a case name that may be a FORMER name: the
 *  name itself when it is not aliased; the current name when it is; and for a
 *  drilled sub-node of an aliased case (`plant/<old>/Converter`) the same
 *  sub-path under the current root.  Pure; `aliases` defaults to the map. */
export function canonicalCaseName(
  name: string, aliases: Readonly<Record<string, string>> = CASE_ALIASES,
): string {
  if (aliases[name]) return aliases[name];
  for (const [oldName, newName] of Object.entries(aliases))
    if (name.startsWith(oldName + "/")) return newName + name.slice(oldName.length);
  return name;
}

/** The answer of a case-name lookup: the canonical full name, nothing, or
 *  SEVERAL candidates (never a guess among them). */
export type CaseNameResolution =
  | { status: "found"; name: string }
  | { status: "ambiguous"; candidates: string[] }
  | { status: "none" };

/** THE ONE RESOLVER of a case name (2026-11-24 browser pass: the
 *  demonstration path's URLs and the EduTool witnesses are written by BARE
 *  name, `flash01_benzene_toluene`, while the registry keys by path,
 *  `steady/flash/flash01_benzene_toluene`).  A full path (or a former name,
 *  or a drilled sub-node) resolves as before.  A name with no `/` is matched
 *  against the last segment of every bundled case: exactly one match
 *  resolves, several are refused BY NAME with the candidates listed, none is
 *  "none".  `names` defaults to the bundled corpus; pure for the test. */
export function resolveCaseName(
  name: string,
  names: readonly string[] = TUTORIALS.map((t) => t.name),
): CaseNameResolution {
  const canon = canonicalCaseName(name);
  if (names.includes(canon) || SUBNODES[canon]) return { status: "found", name: canon };
  if (canon.includes("/") || canon === "") return { status: "none" };
  const hits = names.filter((n) => n.slice(n.lastIndexOf("/") + 1) === canon);
  if (hits.length === 1) return { status: "found", name: hits[0]! };
  if (hits.length > 1) return { status: "ambiguous", candidates: [...hits].sort() };
  return { status: "none" };
}

export function tutorialByName(name: string): TutorialEntry | undefined {
  const r = resolveCaseName(name);
  if (r.status !== "found") return undefined;
  return TUTORIALS.find((t) => t.name === r.name) ?? SUBNODES[r.name];
}

/** Resolve a (possibly drilled) view name to its registered ROOT case + the
 *  sub-path within it.  `plant/Plant/DRYING/BD` -> { root = the Plant tutorial
 *  (whole-tree files), subPath = "DRYING/BD" }.  The root's `files.rawFiles`
 *  carry every nested flowsheetDict, so the absolute stream numbering can walk
 *  the whole plant from any drilled view.  null for external:/local:/focus:
 *  views (no registry root) -> caller falls back to local numbering. */
export function rootCaseAndPath(
  name: string,
): { rootFiles: CaseFiles; subPath: string } | null {
  if (!name || name.includes(":")) return null;
  const segs = name.split("/").filter(Boolean);
  for (let i = segs.length; i >= 1; i--) {
    const cand = segs.slice(0, i).join("/");
    const t = TUTORIALS.find((e) => e.name === cand);
    if (t) return { rootFiles: t.files, subPath: segs.slice(i).join("/") };
  }
  return null;
}
