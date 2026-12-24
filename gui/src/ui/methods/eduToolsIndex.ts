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
  eduToolsIndex -- the text index the EduTools Find searches (DEV.md 4c
  C113, part 2).  LOADED LAZILY: the Find imports this module the first time
  it opens, so the lesson text is not in the bundle a reader downloads to
  open a case, and no Tool component is imported (the tools stay `lazy()`).

  BUILT FROM THE LESSONS, never from a list kept beside them:
    * the registry (`METHOD_TOOLS`) gives each live tool its name, its
      discipline shelf and its `teaches` line;
    * every `methods/*Lesson.ts` module is read whole, and its exports are
      classified by SHAPE -- an array of `{ n, title, body }` is a list of
      steps, `{ id, title, body }` a list of limits, `{ cite }` a list of
      sources -- so a new lesson, or a new export in an old one, is indexed
      without anyone touching this file;
    * which tool draws which lesson is read off the source at build time
      (scripts/eduToolLessonsPlugin.ts), as are the plain-text headings of
      the pages that carry their chapters inline.

  WHAT A STEP CONTRIBUTES: its title, its body, its note, every derivation
  sentence, and its equation glossary (`where[].means`, `where[].unit`, and
  the symbol with its backslashes dropped) -- the brief's "equation glossary
  terms".  The LaTeX of an equation itself is not indexed: `\frac{\Delta
  p}{\rho g}` is not a word anyone types.

  RANKING.  Each term scores the best field it matched in -- the tool's name
  100, the chapter title 50, the glossary 12, the discipline / teaches line
  10, the chapter text 5 -- and the record's score is the sum.  A chapter
  must match at least one term in its OWN fields, or every chapter of a tool
  whose name matches would be listed: the tool's own row answers that.
  On the same score a tool's own row comes before any chapter: a Portuguese
  stem reaches more words than its English one ("destil" also finds
  "distillate"), and the chapters it adds must not push a whole tool past
  the display limit.
\*---------------------------------------------------------------------------*/

import { TOOL_HEADINGS, TOOL_LESSONS } from "virtual:edutool-lessons";

import { RANK, TOOL_ALTERNATIVES, rankRecord } from "../../search/eduSearchCore.js";
import { excerptAround, fold, parseQuery, termMatches, type Term } from "../../search/textSearch.js";
import { chapterSlug, isSourcesHeading } from "./chapters.js";
import { stripConceptMarks } from "./lessonTex.js";
import { METHOD_TOOLS, familyOf, treePathOf, type MethodToolId } from "./registry.js";

export type EduDocKind = "tool" | "step" | "limit" | "source" | "heading" | "problem";

export interface EduDoc {
  tool: MethodToolId;
  toolLabel: string;
  discipline: string;
  kind: EduDocKind;
  /** The chapter as the page titles it (null for the tool's own row). */
  chapter: string | null;
  /** The `&step=` key that opens the page there (null: the top). */
  chapterKey: string | null;
  /** The prose an excerpt is cut from. */
  text: string;
  /** Folded haystacks. */
  f: { title: string; glossary: string; text: string; toolName: string; shelf: string; alt: string; family: string; teaches: string; label: string; defines: string };
}

type LessonModule = Record<string, unknown>;

// Every lesson module, eagerly INSIDE this lazily-loaded chunk.
const LESSONS = import.meta.glob<LessonModule>("./*Lesson.ts", { eager: true });

function lessonModule(name: string): LessonModule | undefined {
  return LESSONS[`./${name}.ts`];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const str = (x: unknown): string => (typeof x === "string" ? x : "");

/** A symbol as words: `\Delta p_{\mathrm{v}}` -> "Delta p v". */
function symbolWords(sym: string): string {
  return sym.replace(/\\(mathrm|text|mathit|operatorname|ce)\b/g, "")
    .replace(/\\/g, "").replace(/[{}_^$]/g, " ").replace(/\s+/g, " ").trim();
}

function glossaryOf(o: Record<string, unknown>): string {
  const where = Array.isArray(o.where) ? o.where : [];
  const glossary = where.filter(isObj)
    .map((g) => `${symbolWords(str(g.sym))} ${stripConceptMarks(str(g.means))} ${str(g.unit)}`).join(" · ");
  // C719: the concepts this step is the home of are searchable by name and terms.
  return [glossary, definedNames(o)].filter(Boolean).join(" · ");
}

/** The names and terms of the concepts this step is the home of ("" for none). */
function definedNames(o: Record<string, unknown>): string {
  return Array.isArray(o.defines) ? o.defines.filter(isObj)
    .map((c) => [str(c.name), ...(Array.isArray(c.terms) ? c.terms.map(str) : [])].join(" ")).join(" · ") : "";
}

function stepText(o: Record<string, unknown>): string {
  const deriv = Array.isArray(o.derivation)
    ? o.derivation.filter(isObj).map((d) => str(d.step)).join(" ") : "";
  return stripConceptMarks([str(o.body), deriv, str(o.note)].filter(Boolean).join(" "));
}

/** Classify one export of a lesson module by its shape. */
function docsOfExport(value: unknown): { kind: EduDocKind; title: string; key: string;
  text: string; glossary: string; defines?: string }[] {
  if (!Array.isArray(value) || value.length === 0 || !value.every(isObj)) return [];
  const rows = value as Record<string, unknown>[];
  if (rows.every((r) => typeof r.title === "string" && typeof r.body === "string")) {
    const steps = rows.every((r) => typeof r.n === "number");
    return rows.map((r) => {
      const title = str(r.title);
      return {
        kind: steps ? "step" as const : "limit" as const,
        title,
        key: steps ? chapterSlug(title) : `limits/${chapterSlug(title)}`,
        text: steps ? stepText(r) : stripConceptMarks(str(r.body)),
        glossary: glossaryOf(r),
        defines: definedNames(r),
      };
    });
  }
  // C774: a list of problems, `{ n, title, statement }`: found by its title.
  if (rows.every((r) => typeof r.n === "number" && typeof r.title === "string" && typeof r.statement === "string")) {
    return rows.map((r) => ({
      kind: "problem" as const,
      title: `Problem ${str(r.n)}. ${str(r.title)}`,
      key: "problems",
      text: stripConceptMarks(str(r.statement)),
      glossary: "",
    }));
  }
  if (rows.every((r) => typeof r.cite === "string")) {
    return rows.map((r) => ({
      kind: "source" as const,
      title: "Sources",
      key: "sources",
      text: [str(r.cite), str(r.used), str(r.text)].filter(Boolean).join(" — "),
      glossary: "",
    }));
  }
  return [];
}

/** A family member's hit reads "Drying > Diagnose" (family title > chapter label). */
function familyHitLabel(tool: (typeof METHOD_TOOLS)[number]): string {
  const f = familyOf(tool.id);
  if (!f) return tool.label;
  const st = f.steps.find((x) => x.tool === tool.id);
  return `${f.title} > ${st?.label ?? tool.label}`;
}

function makeDoc(
  tool: (typeof METHOD_TOOLS)[number], kind: EduDocKind, chapter: string | null,
  chapterKey: string | null, text: string, glossary: string, defines = "",
): EduDoc {
  return {
    tool: tool.id, toolLabel: familyHitLabel(tool), discipline: tool.discipline, kind,
    chapter, chapterKey, text,
    f: {
      title: fold(chapter ?? ""),
      glossary: fold(glossary),
      text: fold(text),
      toolName: fold(`${tool.label} ${tool.id}`),
      // C674 S2: the titles on the tool's path in the tree ("Unit operations",
      // "Separations") are searchable beside the discipline it still folds.
      shelf: fold(`${tool.discipline} ${treePathOf(tool.id).map((n) => n.title).join(" ")} ${tool.teaches} ${tool.blurb}`),
      label: fold(tool.label),
      alt: fold((TOOL_ALTERNATIVES[tool.id] ?? []).join(" ")),
      // C774: the family and branch names on the tool's path, apart from what it teaches.
      family: fold(`${tool.discipline} ${treePathOf(tool.id).map((n) => n.title).join(" ")} ${familyOf(tool.id)?.title ?? ""}`),
      teaches: fold(`${tool.teaches} ${tool.blurb}`),
      defines: fold(defines),
    },
  };
}

/** Build the index.  Exported pure (it reads only bundled data) for tests. */
export function buildEduToolsIndex(): EduDoc[] {
  const docs: EduDoc[] = [];
  for (const tool of METHOD_TOOLS) {
    if (tool.status !== "live") continue;
    docs.push(makeDoc(tool, "tool", null, null, tool.teaches, ""));
    const seenTitles = new Set<string>();
    for (const modName of TOOL_LESSONS[tool.id] ?? []) {
      const mod = lessonModule(modName);
      if (!mod) continue;
      for (const value of Object.values(mod)) {
        for (const d of docsOfExport(value)) {
          if (d.kind !== "source") seenTitles.add(chapterSlug(d.title));
          docs.push(makeDoc(tool, d.kind, d.title, d.key, d.text, d.glossary, d.defines));
        }
      }
    }
    // The page's own headings: a chapter no lesson module titles.
    for (const h of TOOL_HEADINGS[tool.id] ?? []) {
      const key = chapterSlug(h);
      if (!key || seenTitles.has(key)) continue;
      seenTitles.add(key);
      const k = isSourcesHeading(h) ? "sources" : key;
      docs.push(makeDoc(tool, "heading", h, k, "", ""));
    }
  }
  return docs;
}

let INDEX: EduDoc[] | null = null;
export function eduToolsIndex(): EduDoc[] {
  if (!INDEX) INDEX = buildEduToolsIndex();
  return INDEX;
}

/** Own fields of a chapter: a chapter must match one term in these, or every
 *  chapter of a tool whose name matches would be listed. */
const OWN_FIELDS = ["title", "glossary", "text"] as const;

export interface EduHit {
  doc: EduDoc;
  score: number;
  excerpt: { before: string; hit: string; after: string } | null;
}

/** Every chapter (and tool) matching ALL the terms, best first. */
export function searchEduTools(docs: readonly EduDoc[], query: string, limit = 80): EduHit[] {
  const terms = parseQuery(query);
  if (terms.length === 0) return [];
  const scored: { doc: EduDoc; score: number }[] = [];
  for (const doc of docs) {
    const s = scoreDoc(terms, doc, query);
    if (s !== null) scored.push({ doc, score: s });
  }
  scored.sort((a, b) => b.score - a.score
    || (a.doc.kind === "tool" ? 0 : 1) - (b.doc.kind === "tool" ? 0 : 1)
    || a.doc.toolLabel.localeCompare(b.doc.toolLabel)
    || (a.doc.chapter ?? "").localeCompare(b.doc.chapter ?? ""));
  return scored.slice(0, limit).map(({ doc, score }) => ({
    doc, score,
    excerpt: excerptAround(doc.text, terms.filter((t) => termMatches(t, doc.f.text)), 60),
  }));
}

/** C774: the ranking is the shared core's (exact title > title > alternative
 *  name > section or problem title > family > body); the tool's own name is
 *  the record's title, the chapter's title its section. */
function scoreDoc(terms: readonly Term[], doc: EduDoc, query: string): number | null {
  const isTool = doc.kind === "tool";
  if (!isTool && !terms.some((t) => OWN_FIELDS.some((k) => termMatches(t, doc.f[k])))) return null;
  const score = rankRecord(terms, {
    title: doc.f.toolName,
    alt: doc.f.alt,
    section: isTool ? "" : doc.f.title,
    family: doc.f.family,
    body: isTool ? doc.f.teaches : `${doc.f.glossary} ${doc.f.text} ${doc.f.teaches}`,
  });
  if (score === null) return null;
  const exact = isTool && doc.f.label === fold(query).replace(/\s+/g, " ").trim() ? RANK.exactTitle : 0;
  // Same score: a step before a source, and the step that defines the concept
  // asked for before every page that only uses its name (half a body hit, so
  // no higher field is ever overtaken).
  const home = doc.f.defines !== "" && terms.every((t) => termMatches(t, doc.f.defines)) ? RANK.body / 2 : 0;
  return (doc.kind === "source" ? score - 1 : score) + home + exact;
}

/** The deep link a hit opens: `?workspace=methods&tool=<id>[&step=<key>]`,
 *  on the current page's path. */
export function eduHitHref(doc: EduDoc, base = ""): string {
  const q = new URLSearchParams({ workspace: "methods", tool: doc.tool });
  if (doc.chapterKey) q.set("step", doc.chapterKey);
  return `${base}?${q.toString()}`;
}
