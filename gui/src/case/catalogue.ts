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
  Standard-component catalogue — a build-time manifest for the Property Explorer
  compound browser.

  Vite's import.meta.glob inlines every data/standards/components/*.dat as a raw
  string (the IDENTICAL mechanism cases/tutorials.ts uses to reach the tutorials
  at the ../../../ depth).  Each is run through the dict parse->toJson port purely
  to harvest display metadata (name, formula) and the role flags the plot-type
  gating needs -- NO physics, NO new dependency.  The engine still resolves the
  FROZEN catalogue on disk / in MEMFS; this manifest is for the browser UI only.

  Role from the data (vetting: VLE-able vs not, not a fragment/pseudo zoo):
    vleAble = has a vaporPressure block AND Tc, and not `role nonvolatile`.
  A non-VLE-able component (a nonvolatile solute, or a fragment/ion .dat with no
  Tc / no vaporPressure) cannot appear in a T-x-y plot -- the gating disables
  those templates WITH a true reason.
\*---------------------------------------------------------------------------*/

import type { JsonDict } from "../dict/index.js";
import { parse, toJson } from "../dict/index.js";
import dataLocalRaw from "virtual:local-component-catalogue";

export type ComponentKind = "volatile" | "nonvolatile" | "fragment";

export interface ComponentMeta {
  name: string;
  formula: string;
  kind: ComponentKind;
  /** Where this entry came from: the frozen standard catalogue, the PRIVATE
   *  working tier `data/local/` (UNVERIFIED — the engine announces it `[local]`),
   *  a case-local constant/components/<name>.dat, or a case-local file shadowing
   *  a same-named standard component. Drives the provenance chip in the compound
   *  browser.
   *
   *  `dataLocal` and `caseLocal` are DIFFERENT tiers and must not share a word:
   *  the first is the shared private catalogue (standards beats it — it fills
   *  gaps), the second is one case's own file (it beats standards — it shadows).
   *  They were both badged "local" until 2026-08-11, which is precisely backwards
   *  about precedence for one of the two. */
  origin?: "standard" | "dataLocal" | "caseLocal" | "caseShadow" | "predicted";
  /** Can appear in a VLE plot (T-x-y, gamma, ...): vaporPressure + Tc, role not nonvolatile. */
  vleAble: boolean;
  /** Carries dissolved-ion thermodynamics (an `electrolyte{}` block, or a
   *  declared dissociation > 1 on a non-solid) — gates the RO scaling view. */
  isElectrolyte: boolean;
  /** A permanent / non-condensable carrier gas (declared `noncondensable true;`
   *  — air/N2/O2/CO2) — gates the psychrometric view (carrier + condensable). */
  isPermanentGas: boolean;
  /** A salt or mineral: the record declares its own solid (`solidPhases{}`),
   *  an `electrolyte{}` block, an ion stoichiometry (`dissociatesTo`) or a
   *  van't Hoff `dissociation > 1`.  Declared facts, never a name test. */
  isSaltOrMineral: boolean;
  /** `tags ( combustion ... )`: a combustion gas-phase species whose
   *  reason to exist is a mechanism, not a separation. */
  isCombustion: boolean;
  /** Gas at room temperature: the declared normal boiling point sits below
   *  298.15 K.  Read off Tb ALONE (0 < Tb < 298.15) -- `noncondensable` is a
   *  different, narrower claim (see isPermanentGas). */
  isRoomTemperatureGas: boolean;
  /** the record DECLARES `provenance { source synthetic; }` -- a numerical
   *  test stand-in, not a chemical.  Read, never inferred: a CAS of 00-00-0
   *  would have been a fair guess, and guessing is what philosophy 3c forbids. */
  isSynthetic: boolean;
  /** The record's own `aliases ( ... );` line (`O2.dat` declares `oxygen`).
   *  Read from the record, the ONE home the engine's alias index is
   *  generated from (bin/curate/genAliases.py -> data/standards/components/
   *  ALIASES, resolved by Database::canonicalName), so the browser finds
   *  "oxygen" exactly where a case that writes `components ( oxygen )` runs. */
  aliases: string[];
  /** Carries a `standardThermochemistry {}` block — the formation datum the
   *  Gibbs minimiser prices a species with.  Read STRUCTURALLY (the block is
   *  present), never from a name list: NaCl is the catalogue's own counter-
   *  example, and its header says why (the salt's solid enthalpy is
   *  ion-derived at build time, so storing one would be a second home).
   *  Gates the equilibrium-map lens — see case/gibbsMapSpec.ts. */
  hasThermochem: boolean;
  /** The record declares `standardThermochemistry { referenceState
   *  pureSolid; }` -- the engine's own word for a species that is its own
   *  phase (PureSolidPhase::isPureSolid), never inferred from a name.  A
   *  pure solid has no mole fraction in the fluid, so an equilibrium map
   *  never offers it as the mapped species (case/gibbsMapSpec.ts).  NOT the
   *  `isSolid` below, which reads a `phase solid` key no record in the
   *  catalogue declares (measured 2026-09-29) and gates the electrolyte
   *  flag; that one is left as it is, named here rather than reused. */
  isPureSolid: boolean;
  /** Carries a UNIFAC group decomposition in its .dat (`groups { unifac (…) }`)
   *  — the engine reads it directly, so the component is UNIFAC-able (gates the
   *  γ=UNIFAC views without a hardcoded map). */
  hasUnifac: boolean;
  /** The UNIFAC group NAMES the record decomposes into (`groups { unifac (
   *  { group OH; count 1; } ... ) }`), for the family tree in the browser
   *  (case/family.ts).  Empty when the record carries no block. */
  unifacGroups: string[];
  /** The record declares a `hansen { dD; dP; dH; }` block (three positive numbers): the
   *  component can be a solute or a solvent of the solvent-screen chapter.  Read from the
   *  record, never from a name list.  Optional so a hand-built meta need not carry it. */
  hasHansen?: boolean;
  /** Carries the three data a Hildebrand solubility parameter is DERIVED from:
   *  HvapTb, Tc and Vliq.  Not a stored delta -- the tree holds no derivative
   *  -- but the ability to compute one.  A component without all three is
   *  offered no solubility study, because the engine would refuse it by name
   *  and a study that refuses everything it is given is a dead front door. */
  deltaAble: boolean;
  /** Critical temperature [K], critical pressure [bar], normal boiling point [K]
   *  — harvested for the pure-compound P-T phase diagram (mark Tc/Pc/Tb).
   *  Undefined when the .dat omits them. */
  tc?: number;
  pc?: number;
  tb?: number;
  /** Liquid molar volume at 25 C [m3/mol] -- the Wilson model refuses a component without it. */
  vliq?: number;
  /** The correlation forms the record carries under `liquidViscosity { }` (chemsepEq101, andrade, vogel, ...).
   *  The engine's Andrade/Vogel/chemsepEq101 models each read ONE of them and refuse a record that holds another. */
  viscForms?: string[];
  /** The same under `liquidThermalConductivity { }` (chemsepEq16, ...). */
  condForms?: string[];
}

const RAW = import.meta.glob("../../../data/standards/components/*.dat", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

// The RAW body behind each catalogue name, so the Component Inspector can show
// the record verbatim ("[view raw record]") instead of re-rendering a parse of
// it.  A re-render is a SECOND copy of the record's content, and the two drift:
// the file on disk is the only thing a student can check a claim against.
//
// Standards first, then data/local/ — which is the engine's precedence, not an
// accident of insertion order (Database.cpp: standards beats local, local fills
// gaps).  A case-local file overrides both, and reaches the inspector through
// the open case's own files, not through this map.
const RAW_BY_NAME = new Map<string, string>();
//  alias -> canonical name, from each record's own `aliases ( ... );` line.
//  Exact name ALWAYS wins over an alias, as in Database::canonicalName.
const ALIAS_TO_NAME = new Map<string, string>();
function rememberRaw(body: string): void {
  const m = /^\s*name\s+([^;\s]+)\s*;/m.exec(body);
  if (m && !RAW_BY_NAME.has(m[1]!)) RAW_BY_NAME.set(m[1]!, body);
  const a = /^\s*aliases\s*\(([^)]*)\)\s*;/m.exec(body);
  if (m && a)
    for (const al of a[1]!.trim().split(/\s+/))
      if (al && !ALIAS_TO_NAME.has(al)) ALIAS_TO_NAME.set(al, m[1]!);
}

/** The canonical catalogue name a token resolves to: itself when a record
 *  carries that exact name, else the record that declares it as an alias,
 *  else the token unchanged (the caller's not-found path still fires). */
export function canonicalName(token: string): string {
  if (RAW_BY_NAME.has(token)) return token;
  return ALIAS_TO_NAME.get(token) ?? token;
}

//  Catalogue mixture STEMS (mixtures/<stem>.dat are EXPANSION TABLES, not
//  components).  A name that is BOTH a mixture stem and a standard component
//  ("air": the N2+O2+Ar table AND the lumped MW-28.96 carrier) is resolved by
//  the engine in the mixture's favour UNLESS the case declares the component
//  case-locally — the settled precedence, the case always overrides.  So a
//  synthesized explore case that means the COMPONENT must ship its body.
//
//  `?raw` + eager is LOAD-BEARING even though only the KEYS are read: a
//  bare import.meta.glob over .dat files makes Vite emit a dynamic import()
//  per match, and the production rollup then PARSES each .dat as
//  JavaScript ("Expected ';' ... mixture air;").  Dev and vitest read the
//  keys without ever materialising the modules, so both stay green -- the
//  failure appears only in `vite build`, which is the site.  It cost three
//  blocked publishes on 2026-08-31; same shape as the WASM-dialect
//  incident (CLAUDE.md §6): a green suite is not evidence about the site.
//  Gate: check_gui_static (arm check_glob_raw).
const MIXTURE_STEMS = new Set(
  Object.keys(import.meta.glob("../../../data/standards/mixtures/*.dat", {
    query: "?raw", import: "default", eager: true,
  })).map((p) => p.split("/").pop()!.replace(/\.dat$/, "")));

/** Case-local bodies for selected names shadowed by a catalogue mixture stem
 *  — `{ "constant/components/air.dat": <body> }` for each such name.  Without
 *  this the engine expands the mixture and an op asking for the component by
 *  name refuses ("carrier 'air' is not a component"), which is how the
 *  psychrometric chart broke the day the menu learned to offer air
 *  (2026-08-31).  Names not in the catalogue, or not mixture-shadowed,
 *  contribute nothing. */
export function mixtureShadowedBodies(names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of names) {
    if (!MIXTURE_STEMS.has(n)) continue;
    const body = RAW_BY_NAME.get(n);
    //  A case copy that shadows a catalogue record must say what it is, or the engine
    //  refuses the run by name ("shadows the catalogue record of the same name without
    //  declaring what it is"); measured 2026-11-25: every scan of `air` from the Explorer.
    //  The copy IS the full record, read alone, so `variationOf` is the honest word.
    if (body) out[`constant/components/${n}.dat`] =
      `variationOf ${n};\nvariationReason "Explorer: the component itself, not the catalogue mixture of the same name";\n${body}`;
  }
  return out;
}

/** The verbatim `.dat` behind a catalogue name, or null when the name is not in
 *  the shared catalogue (a case-local component is resolved by its caller). */
export function rawRecordFor(name: string): string | null {
  return RAW_BY_NAME.get(canonicalName(name)) ?? null;
}

function metaFromDat(body: string, origin: ComponentMeta["origin"] = "standard"): ComponentMeta | null {
  let j: JsonDict;
  try { j = toJson(parse(body)); } catch { return null; }
  const name = typeof j.name === "string" ? j.name : "";
  if (!name) return null;
  const formula = typeof j.formula === "string" ? j.formula : "";
  const nonvol = j.role === "nonvolatile";
  const hasTc = typeof j.Tc === "number" && j.Tc > 0;
  const hasVp = j.vaporPressure !== undefined && j.vaporPressure !== null;
  const vleAble = hasVp && hasTc && !nonvol;
  const kind: ComponentKind = nonvol ? "nonvolatile" : vleAble ? "volatile" : "fragment";
  // electrolyte: a declared electrolyte{} block, OR dissociation > 1 on a
  // non-solid (excludes solid sugars etc. that may carry a stoichiometry).
  const hasThermochem = typeof j.standardThermochemistry === "object"
    && j.standardThermochemistry !== null;
  const isSolid = hasThermochem
    && (j.standardThermochemistry as JsonDict).phase === "solid";
  const isPureSolid = hasThermochem
    && (j.standardThermochemistry as JsonDict).referenceState === "pureSolid";
  const dissoc = typeof j.dissociation === "number" ? j.dissociation : 1;
  const isElectrolyte = (j.electrolyte !== undefined && j.electrolyte !== null)
    || (dissoc > 1 && !isSolid);
  const isPermanentGas = j.noncondensable === "true" || j.noncondensable === true;
  //  `tags ( a b c )` renders as a string[] through toJson; a record with
  //  no tags line has j.tags undefined, which reads as "no tags".
  const tags: string[] = Array.isArray(j.tags) ? (j.tags as unknown[]).map(String) : [];
  //  No `isRadical` (2026-11-21, DEV.md 4c C458): a radical is NOT a
  //  component.  The 34 radicals left data/standards/components/ for the
  //  gas-species table (data/standards/thermoTables/), which this glob does
  //  not read; their view in the Explorer is C458's own later slice.
  const isCombustion = tags.includes("combustion");
  const present = (v: unknown) => v !== undefined && v !== null;
  const isSaltOrMineral = present(j.solidPhases) || present(j.electrolyte)
    || present(j.dissociatesTo) || dissoc > 1;
  //  Tb 0 is a sentinel some molten-salt records carry (hitecSalt): not a
  //  boiling point, so it must not read as "boils below 0 K".
  const isRoomTemperatureGas = typeof j.Tb === "number" && j.Tb > 0 && j.Tb < 298.15;
  const prov = j.provenance as Record<string, unknown> | undefined;
  const isSynthetic = !!prov && prov.source === "synthetic";
  const aliases: string[] = Array.isArray(j.aliases) ? (j.aliases as unknown[]).map(String)
    : typeof j.aliases === "string" ? [j.aliases] : [];
  const grp = j.groups as Record<string, unknown> | undefined;
  const hasUnifac = !!grp && grp.unifac !== undefined && grp.unifac !== null;
  const unifacGroups: string[] = hasUnifac && Array.isArray(grp!.unifac)
    ? (grp!.unifac as unknown[]).map((e) => {
        const g = (e as { group?: unknown } | null)?.group;
        return typeof g === "string" ? g : "";
      }).filter((g) => g !== "")
    : [];
  const num = (v: unknown) => (typeof v === "number" && v > 0 ? v : undefined);
  const hs = j.hansen as Record<string, unknown> | undefined;
  const hasHansen = !!hs && typeof hs === "object" && [hs.dD, hs.dP, hs.dH].every((v) => num(v) !== undefined);
  const forms = (b: unknown): string[] => b && typeof b === "object" && !Array.isArray(b)
    ? Object.entries(b as Record<string, unknown>)
        .filter(([, v]) => v !== null && typeof v === "object" && !Array.isArray(v)).map(([k]) => k)
    : [];
  //  The SAME three the engine's solubilityParameter op requires, and it
  //  refuses by name for each one missing.  Read here so a study is offered
  //  only where it can answer.
  const deltaAble = hasTc
    && typeof j.HvapTb === "number" && j.HvapTb > 0
    && typeof j.Vliq === "number" && j.Vliq > 0
    && !nonvol;
  return { name, formula, kind, vleAble, isElectrolyte, isPermanentGas, isSaltOrMineral, isCombustion, isRoomTemperatureGas, isSynthetic, aliases, hasThermochem, isPureSolid, hasUnifac, unifacGroups, hasHansen,
    deltaAble, origin, tc: num(j.Tc), pc: num(j.Pc), tb: num(j.Tb), vliq: num(j.Vliq),
    viscForms: forms(j.liquidViscosity), condForms: forms(j.liquidThermalConductivity) };
}

/** Every standard component, sorted by name. Computed once at module load. */
export const CATALOGUE: ComponentMeta[] = Object.values(RAW)
  .map((body) => { rememberRaw(body); return metaFromDat(body); })
  .filter((m): m is ComponentMeta => m !== null)
  .sort((a, b) => a.name.localeCompare(b.name));

// The PRIVATE working tier `data/local/` -- gitignored, UNVERIFIED components a
// student must review + promote to data/standards/. The build plugin aggregates
// the raw .dat strings into ONE virtual module so a broad catalogue does not
// create hundreds of Rollup modules. Parsing and classification remain here, on
// the same path as standards and case-local components.
//
// A clean public checkout ships data/local/ EMPTY, so this list is normally
// empty and the section never renders -- which is exactly why its label went on
// saying "proposed" for a month after that tier was retired: nobody could see it.

/** Every data/local/ (unverified private-tier) component, sorted by name. */
export const DATA_LOCAL_CATALOGUE: ComponentMeta[] = dataLocalRaw
  .map((body) => { rememberRaw(body); return metaFromDat(body, "dataLocal"); })
  .filter((m): m is ComponentMeta => m !== null)
  .sort((a, b) => a.name.localeCompare(b.name));

// A case-local component .dat ANYWHERE in the open case's tree (root OR nested
// sectors), captured WITH its filename stem — the canonical key the engine
// resolves (`components ( <stem> )` looks for `<stem>.dat`).  An un-promoted
// `<name>.estimate-DATE.dat` PROPOSAL is skipped: its stem is not a usable
// component name (the engine would never resolve it), so it must not appear as
// pickable — only the promoted `<name>.dat` does.
const TREE_COMPONENT_RE = /(?:^|\/)constant\/components\/([^/]+)\.dat$/;
function caseDatStem(path: string): string | null {
  const m = path.match(TREE_COMPONENT_RE);
  if (!m) return null;
  const stem = m[1]!;
  return stem.includes(".estimate-") ? null : stem;   // skip proposals
}

/** The open case's case-local components, as a SEPARATE list (the browser shows
 *  them apart from the frozen standard catalogue).  Walks the whole case tree;
 *  keyed by FILENAME STEM (the engine's canonical key); on a stem declared at
 *  several levels the SHALLOWEST path wins (the most shared, plant-level — the
 *  engine inherits it down to the sectors).  Tagged 'caseLocal' (new) or
 *  'caseShadow' (overrides a standard of the same name). */
export function caseComponents(rawFiles?: { [relPath: string]: string }): ComponentMeta[] {
  if (!rawFiles) return [];
  const stdNames = new Set(CATALOGUE.map((m) => m.name));
  const byStem = new Map<string, { meta: ComponentMeta; depth: number }>();
  for (const [path, body] of Object.entries(rawFiles)) {
    const stem = caseDatStem(path);
    if (!stem) continue;
    //  A copy of a predicted record says so in its own header, wherever it is.
    const base = metaFromDat(body, /^\s*(PREDICTED TIER|GROUP-ESTIMATE TIER)/m.test(body) ? "predicted"
      : stdNames.has(stem) ? "caseShadow" : "caseLocal");
    if (!base) continue;
    const meta = { ...base, name: stem };   // canonical key = filename stem, not the in-file name
    const depth = path.split("/").length;
    const prev = byStem.get(stem);
    if (!prev || depth < prev.depth) byStem.set(stem, { meta, depth });
  }
  return [...byStem.values()].map((v) => v.meta).sort((a, b) => a.name.localeCompare(b.name));
}

/** Case-local component bodies FLATTENED to the case root, keyed
 *  `constant/components/<stem>.dat` — so the synthesized FLAT explore case
 *  resolves a sector-nested component (the run has a single root cwd, not the
 *  sector tree).  Skips proposals; shallowest-path wins on a stem collision. */
export function caseComponentFiles(rawFiles?: { [relPath: string]: string }): { [relPath: string]: string } {
  if (!rawFiles) return {};
  const byStem = new Map<string, { body: string; depth: number }>();
  for (const [path, body] of Object.entries(rawFiles)) {
    const stem = caseDatStem(path);
    if (!stem) continue;
    const depth = path.split("/").length;
    const prev = byStem.get(stem);
    if (!prev || depth < prev.depth) byStem.set(stem, { body, depth });
  }
  const out: { [relPath: string]: string } = {};
  for (const [stem, v] of byStem) out[`constant/components/${stem}.dat`] = v.body;
  return out;
}

/** The standard catalogue MERGED with the case-local components — used ONLY for
 *  NAME LOOKUP/gating (resolve any selected name, standard or case).  The browser
 *  shows the two apart; this is the flat resolution pool.  Returns the SAME
 *  CATALOGUE reference when there is nothing case-local. */
export function mergeCatalogue(rawFiles?: { [relPath: string]: string }): ComponentMeta[] {
  const local = caseComponents(rawFiles);
  if (local.length === 0) return CATALOGUE;
  const byName = new Map<string, ComponentMeta>();
  for (const m of CATALOGUE) byName.set(m.name, m);
  for (const m of local) byName.set(m.name, m);
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Substring search over name + formula + the record's declared aliases
 *  (case-insensitive). Empty -> all.
 *  `pool` defaults to the standard catalogue; pass a merged pool for an open case. */
export function searchCatalogue(query: string, pool: ComponentMeta[] = CATALOGUE): ComponentMeta[] {
  const q = query.trim().toLowerCase();
  if (!q) return pool;
  return pool.filter(
    (m) => m.name.toLowerCase().includes(q) || m.formula.toLowerCase().includes(q)
      || (m.aliases ?? []).some((a) => a.toLowerCase().includes(q)),
  );
}

export function metaByName(name: string, pool: ComponentMeta[] = CATALOGUE): ComponentMeta | undefined {
  return pool.find((m) => m.name === name);
}

/** The formula, but ONLY when it adds information beyond the name — so an
 *  element whose name IS its formula ("He"/"He", "N2") shows a single label
 *  instead of "He He".  Case-insensitive, whitespace-stripped comparison. */
export function formulaIfDistinct(m: ComponentMeta): string | null {
  if (!m.formula) return null;
  const norm = (s: string) => s.toLowerCase().replace(/\s/g, "");
  return norm(m.formula) !== norm(m.name) ? m.formula : null;
}
