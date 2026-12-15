/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  conceptIndex -- the concepts the EduTools lessons DECLARE (C719 S1; design
  in docs/design/c719-concept-links.md, decisions D1 and D2).

  A lesson step (or limit) that is the explanation of a concept carries
  `defines: [{ id, name, terms, not? }]`.  This module reads every exported
  list of every live tool's lesson modules, classified by shape exactly as the
  Find's index does, and returns:
    * `all`    every declaration, with its tool and the chapter key derived
               from the step's title (no address is stored anywhere);
    * `byId`   the first declaration of each id (a second one is a defect the
               test of rule L1 names);
    * `units`  every step and limit in reading order, with the text a mark
               may stand in, for the checks.
  Nothing lists concepts by hand.  Loaded lazily like the Find's index.
\*---------------------------------------------------------------------------*/

import { TOOL_LESSONS } from "virtual:edutool-lessons";

import { chapterSlug } from "./chapters.js";
import type { ConceptDef } from "./lessonStep.js";
import { METHOD_TOOLS, type MethodToolId } from "./registry.js";

type LessonModule = Record<string, unknown>;
const LESSONS = import.meta.glob<LessonModule>("./*Lesson.ts", { eager: true });

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const str = (x: unknown): string => (typeof x === "string" ? x : "");

export interface ConceptEntry {
  readonly id: string;
  readonly name: string;
  readonly terms: readonly string[];
  readonly not: readonly string[];
  readonly tool: MethodToolId;
  readonly toolLabel: string;
  /** The `&step=` key: `chapterSlug(title)`, `limits/...` for a limit. */
  readonly key: string;
  readonly title: string;
  readonly module: string;
  /** The raw body of the home section (marks included): the card draws its
   *  first sentence that names the concept, taken from this same text and never written apart (C719 S5). */
  readonly body: string;
}

/** One step or limit, in the reading order of its tool. */
export interface LessonUnit {
  readonly tool: MethodToolId;
  readonly module: string;
  readonly kind: "step" | "limit";
  readonly title: string;
  readonly key: string;
  /** The raw row, for the checks that walk every string field. */
  readonly row: Record<string, unknown>;
  /** The prose a concept mark may stand in (body, derivation steps, note, glossary means, leadsTo body). */
  readonly prose: readonly string[];
  readonly defines: readonly ConceptDef[];
}

export interface ConceptIndex {
  readonly all: readonly ConceptEntry[];
  readonly byId: ReadonlyMap<string, ConceptEntry>;
  readonly units: readonly LessonUnit[];
}

function proseOf(row: Record<string, unknown>): string[] {
  const out = [str(row.body), str(row.note)];
  if (Array.isArray(row.derivation)) for (const d of row.derivation) if (isObj(d)) out.push(str(d.step));
  if (Array.isArray(row.where)) for (const g of row.where) if (isObj(g)) out.push(str(g.means));
  if (isObj(row.leadsTo)) out.push(str(row.leadsTo.body));
  return out.filter(Boolean);
}

function definesOf(row: Record<string, unknown>): ConceptDef[] {
  if (!Array.isArray(row.defines)) return [];
  return row.defines.filter(isObj).map((c) => ({
    id: str(c.id), name: str(c.name),
    terms: Array.isArray(c.terms) ? c.terms.map(str) : [],
    not: Array.isArray(c.not) ? c.not.map(str) : [],
  }));
}

/** Build the index from the lessons.  Pure (bundled data only), for tests. */
export function buildConceptIndex(): ConceptIndex {
  const all: ConceptEntry[] = [];
  const units: LessonUnit[] = [];
  for (const tool of METHOD_TOOLS) {
    if (tool.status !== "live") continue;
    const limits: LessonUnit[] = [];
    for (const modName of TOOL_LESSONS[tool.id] ?? []) {
      const mod = LESSONS[`./${modName}.ts`];
      if (!mod) continue;
      for (const value of Object.values(mod)) {
        if (!Array.isArray(value) || value.length === 0 || !value.every(isObj)) continue;
        const rows = value as Record<string, unknown>[];
        if (!rows.every((r) => typeof r.title === "string" && typeof r.body === "string")) continue;
        const steps = rows.every((r) => typeof r.n === "number");
        for (const r of rows) {
          const title = str(r.title);
          const unit: LessonUnit = {
            tool: tool.id, module: modName, kind: steps ? "step" : "limit", title,
            key: steps ? chapterSlug(title) : `limits/${chapterSlug(title)}`,
            row: r, prose: proseOf(r), defines: definesOf(r),
          };
          (steps ? units : limits).push(unit);
          for (const c of unit.defines) {
            all.push({
              id: c.id, name: c.name, terms: c.terms, not: c.not ?? [], tool: tool.id,
              toolLabel: tool.label, key: unit.key, title, module: modName, body: str(r.body),
            });
          }
        }
      }
    }
    units.push(...limits);
  }
  const byId = new Map<string, ConceptEntry>();
  for (const c of all) if (!byId.has(c.id)) byId.set(c.id, c);
  return { all, byId, units };
}

let INDEX: ConceptIndex | null = null;
export function conceptIndex(): ConceptIndex {
  if (!INDEX) INDEX = buildConceptIndex();
  return INDEX;
}
