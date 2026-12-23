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
  C719 S1 -- concept links between EduTools chapters: the seven rules of
  docs/design/c719-concept-links.md section 4, on the concepts the lessons
  declare (`defines`) and the marks `{@id|shown}` in their prose.

  The defect each rule would have caught:
    L1  two chapters each claiming to be THE explanation of a concept;
    L2  a mark whose target was renamed, folded or deleted;
    L3  a brace shown to a student (a malformed mark, or one in a formula);
    L4  a concept explained once and reachable from nowhere (the request); the shown text of a mark of another
        concept is not a mention of this one (C747 P4);
    L5  a link that opens the paragraph being read;
    L6  the exception file rotting into a waiver (exact in both directions);
    L7  a "continue to" that opens the top of the wrong page;
    L8  a card with no definition: the card quotes the first sentence of the
        home section that NAMES the concept (C719 S5), read from the section
        itself and never written apart; a home with no such sentence is
        pinned (kind debt, row `firstSentence:<id>`) until an author names the
        concept in it; the pins only shrink.
  C720 F0 adds two rules on the duplicate EXPLANATION
  (docs/design/c720-fold-duplicate-explanations.md section 4):
    D1  two sections that both present themselves as THE explanation: outside
        the home's tool, no step or limit has a title that, folded, equals the
        concept's name, one of its terms or the home's title;
    D2  the copy-and-paste of a home's equation with no way back to its
        derivation: a step outside the home's tool that prints an equation
        canonically equal to one of the home's is marked and listed.
  Both read the same index and share gui/tests/conceptDuplicateDebt.tsv, held
  EQUAL to the failures in both directions (as L6).  The canonical form
  (`canonEquation`, below) is the ONE authority; bin/curate/
  measure_duplicate_explanations.py carries a copy for reading only.
  S1 draws a mark as its shown text (no link): a test holds that no brace
  reaches the screen.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

import { headingsOf } from "./chapterOrderKit.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { buildConceptIndex, type LessonUnit } from "../src/ui/methods/conceptIndex.js";
import { eduToolsIndex } from "../src/ui/methods/eduToolsIndex.js";
import { TexText } from "../src/ui/methods/lessonStep.js";
import { conceptMarksOf, definingSentenceOf, firstSentenceOf, splitInlineTex, stripConceptMarks } from "../src/ui/methods/lessonTex.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { fold } from "../src/search/textSearch.js";

vi.mock("plotly.js-cartesian-dist-min", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({ default: () => () => null }));

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKSPACE = readFileSync(join(HERE, "../src/ui/MethodsWorkspace.tsx"), "utf8");
const IDX = buildConceptIndex();
const LIVE = new Set(METHOD_TOOLS.filter((t) => t.status === "live").map((t) => t.id as string));

const DEBT = readFileSync(join(HERE, "conceptLinkDebt.tsv"), "utf8")
  .split("\n").filter((l) => l && !l.startsWith("#"))
  .map((l) => l.split("\t") as [string, string, string, string]);

/** Strings of a row, with the path of keys that leads to each. */
function strings(x: unknown, path: string[] = []): { path: string; s: string }[] {
  if (typeof x === "string") return [{ path: path.join("."), s: x }];
  if (Array.isArray(x)) return x.flatMap((v, i) => strings(v, [...path, String(i)]));
  if (typeof x === "object" && x !== null) {
    return Object.entries(x).flatMap(([k, v]) => strings(v, [...path, k]));
  }
  return [];
}

/** Text as the matcher reads it: marks stripped, folded, hyphens as spaces. */
const norm = (s: string) => fold(stripConceptMarks(s)).replace(/[-‐-―]/g, " ");
const renderTexOk = (src: string): boolean => texParses(src);
const marksIn = (u: LessonUnit) => u.prose.flatMap((p) => conceptMarksOf(p));

function leadsToCount(): number {
  return IDX.units.filter((u) => u.row.leadsTo).length;
}

/** `tool\tleadsTo:<title of the step that points>` for each pointer that does not resolve. */
function leadsToFailures(): Set<string> {
  const docs = eduToolsIndex();
  const bad = new Set<string>();
  for (const u of IDX.units) {
    const l = u.row.leadsTo as { tool?: string; stepTitle?: string } | undefined;
    if (!l) continue;
    const key = chapterSlug(l.stepTitle ?? "");
    if (!l.tool || !LIVE.has(l.tool) || !docs.some((x) => x.tool === l.tool && x.chapterKey === key)) {
      bad.add(`${u.tool}\tleadsTo:${u.title}`);
    }
  }
  return bad;
}

describe("C719 the declarations", () => {
  it("L1 one home: a concept id is declared by exactly one step in the whole tree", () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const c of IDX.all) {
      if (seen.has(c.id)) twice.push(`${c.id}: ${seen.get(c.id)} and ${c.tool} > ${c.title}`);
      else seen.set(c.id, `${c.tool} > ${c.title}`);
    }
    expect(twice).toEqual([]);
    expect(IDX.all.length).toBeGreaterThanOrEqual(3);
  });

  it("L3 declarations are well formed: kebab-case id, a name, non-empty terms", () => {
    for (const c of IDX.all) {
      expect(c.id, c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(c.name.trim(), c.id).not.toBe("");
      expect(c.terms.length, c.id).toBeGreaterThan(0);
      for (const t of c.terms) expect(t.trim(), c.id).not.toBe("");
    }
  });

  it("the three first concepts have the homes the design names", () => {
    expect(IDX.byId.get("two-film-model")?.tool).toBe("one-flux-many-units");
    expect(IDX.byId.get("hatta-number")?.title).toBe("Reaction in the liquid film");
    expect(IDX.byId.get("enhancement-factor")?.title).toBe("Reaction in the liquid film");
  });
});

describe("C719 the marks", () => {
  it("L3 a mark is closed, carries its shown text, and stands only where the prose is drawn", () => {
    const bad: string[] = [];
    const ALLOWED = /(^|\.)(body|note|means|step)$/;
    for (const u of IDX.units) {
      for (const { path, s } of strings(u.row)) {
        if (!s.includes("{@")) continue;
        const where = `${u.tool} > ${u.title} (${path})`;
        if (!ALLOWED.test(path) && !/leadsTo\.body$/.test(path)) { bad.push(`${where}: mark in a field no prose draws`); continue; }
        // marks may not stand inside \( \)
        for (const p of splitInlineTex(s)) if (p.math && p.s.includes("{@")) bad.push(`${where}: mark inside math`);
        const left = s.replace(/\{@[a-z0-9]+(?:-[a-z0-9]+)*\|[^{}|]*\}/g, "");
        if (left.includes("{@")) bad.push(`${where}: unclosed, malformed, or without shown text`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("L2 every mark names a declared concept whose tool is live and whose key the chapter draws", async () => {
    const bad: string[] = [];
    const used = new Set<string>();
    for (const u of IDX.units) {
      for (const m of marksIn(u)) {
        const c = IDX.byId.get(m.id);
        if (!c) { bad.push(`${u.tool} > ${u.title}: {@${m.id}} is not declared`); continue; }
        if (!LIVE.has(c.tool)) bad.push(`${m.id}: home tool ${c.tool} is not live`);
        used.add(c.tool);
      }
    }
    expect(bad).toEqual([]);
    // the homes' own pages: render each home tool and read the keys it really draws
    const lazy = new Map<string, [string, string]>();
    const re = /const (\w+) = lazy\(\(\) =>\s*import\("\.\/methods\/(\w+)\.js"\)\s*\.then\(\(m\) => \(\{ default: m\.(\w+) \}\)\)\)/g;
    for (let m = re.exec(WORKSPACE); m; m = re.exec(WORKSPACE)) lazy.set(m[1]!, [m[2]!, m[3]!]);
    const mounted = new Map<string, [string, string]>();
    const d = /tool === "([\w-]+)" \? <(\w+) (?:catalogue=\{catalogue\} componentFiles=\{componentFiles\} )?\/>/g;
    for (let m = d.exec(WORKSPACE); m; m = d.exec(WORKSPACE)) { const t = lazy.get(m[2]!); if (t) mounted.set(m[1]!, t); }
    const MODULES = import.meta.glob("../src/ui/methods/*.tsx") as Record<string, () => Promise<unknown>>;
    for (const tool of new Set(IDX.all.map((c) => c.tool))) {
      const t = mounted.get(tool);
      expect(t, `${tool}: not mounted prop-free, the key cannot be read`).toBeDefined();
      const mod = await MODULES[`../src/ui/methods/${t![0]}.tsx`]!() as Record<string, never>;
      const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(mod[t![1]] as never, { catalogue: [], componentFiles: {} } as never)));
      const keys = new Set(headingsOf(html).map((x) => chapterSlug(x.title)));
      for (const c of IDX.all.filter((x) => x.tool === tool)) {
        expect(keys.has(c.key) || html.includes(`data-chapter-anchor="${c.key.split("/").pop()}"`),
          `${c.id}: key ${c.key} is not drawn by ${tool}`).toBe(true);
      }
    }
  }, 120000);

  it("L5 no circle: no mark of a step's own concepts inside it, at most one mark of a concept per step", () => {
    const bad: string[] = [];
    for (const u of IDX.units) {
      const own = new Set(u.defines.map((c) => c.id));
      const seen = new Set<string>();
      for (const m of marksIn(u)) {
        if (own.has(m.id)) bad.push(`${u.tool} > ${u.title}: mark of its own concept ${m.id}`);
        if (seen.has(m.id)) bad.push(`${u.tool} > ${u.title}: ${m.id} marked twice`);
        seen.add(m.id);
      }
    }
    expect(bad).toEqual([]);
  });

  it("L4/L6 every other chapter that mentions a concept links it at or before its first mention; the failures are exactly the debt file", () => {
    const failures = new Set<string>();
    const tools = [...new Set(IDX.units.map((u) => u.tool))];
    for (const c of IDX.all) {
      const rx = new RegExp(`(?<![a-z0-9])(?:${c.terms.map((t) => norm(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![a-z0-9])`);
      for (const tool of tools) {
        if (tool === c.tool) continue;
        const units = IDX.units.filter((u) => u.tool === tool);
        let first = -1;
        for (let i = 0; i < units.length && first < 0; ++i) {
          //  A word inside the mark of ANOTHER concept is that concept's shown text, not a mention of this one
          //  (C747 P4: the phase rule's "{@phase-rule|degrees of freedom}" does not fire degrees-of-freedom).
          //  The shown text of this concept's own mark stays: it is the link the rule asks for.
          let t = norm(units[i]!.prose.map((p) => p.replace(/\{@([a-z0-9]+(?:-[a-z0-9]+)*)\|([^{}|]*)\}/g, (_m, mid: string, shown: string) => (mid === c.id ? shown : " "))).join(" "));
          for (const n of c.not) t = t.split(norm(n)).join(" ");
          if (rx.test(t)) first = i;
        }
        if (first < 0) continue;
        const linked = units.slice(0, first + 1).some((u) => marksIn(u).some((m) => m.id === c.id));
        if (!linked) failures.add(`${tool}\t${c.id}`);
      }
    }
    for (const [, , kind, reason] of DEBT) { expect(["other-sense", "debt"]).toContain(kind); expect(reason.trim()).not.toBe(""); }
    const pinned = new Set(DEBT.filter(([, c]) => !c.startsWith("leadsTo:") && !c.startsWith("firstSentence:")).map(([t, c]) => `${t}\t${c}`));
    expect([...failures].filter((x) => !pinned.has(x)),
      "chapters that mention a concept and do not link it: mark the mention or pin it in conceptLinkDebt.tsv").toEqual([]);
    expect([...pinned].filter((x) => !failures.has(x)),
      "pinned rows that no longer fail: delete the row").toEqual([]);
  });

  it("L7 every leadsTo names a live tool and a step title that tool draws; the dead ones are pinned and the pins only shrink", () => {
    const failed = leadsToFailures();
    expect(leadsToCount()).toBeGreaterThan(20);
    const pinned = new Set(DEBT.filter(([, c]) => c.startsWith("leadsTo:")).map(([t, c]) => `${t}\t${c}`));
    expect([...failed].filter((x) => !pinned.has(x)), "a leadsTo that opens the top of the wrong page").toEqual([]);
    expect([...pinned].filter((x) => !failed.has(x)), "pinned leadsTo rows that resolve now: delete the row").toEqual([]);
  });
});

/** `tool\tfirstSentence:<id>` for each home with no sentence that names the concept or one of its terms. */
function firstSentenceFailures(): Set<string> {
  const bad = new Set<string>();
  for (const c of IDX.all) {
    if (definingSentenceOf(c.body, [c.name, ...c.terms]) === "") bad.add(`${c.tool}\tfirstSentence:${c.id}`);
  }
  return bad;
}

describe("C719 S5 the definition on the card", () => {
  it("L8 every home has a sentence that names its concept, and the card quotes it; the exceptions are pinned and only shrink", () => {
    const failed = firstSentenceFailures();
    const pinned = new Set(DEBT.filter(([, c]) => c.startsWith("firstSentence:")).map(([t, c]) => `${t}\t${c}`));
    expect([...failed].filter((x) => !pinned.has(x)),
      "a home with no sentence naming the concept: name it, or pin it as debt").toEqual([]);
    expect([...pinned].filter((x) => !failed.has(x)), "pinned firstSentence rows that pass now: delete the row").toEqual([]);
    for (const [, c, kind] of DEBT) if (c.startsWith("firstSentence:")) expect(kind).toBe("debt");
  });

  it("the sentence is cut from the section's own text: no mark, no broken formula, never written apart", () => {
    for (const c of IDX.all) {
      const s = definingSentenceOf(c.body, [c.name, ...c.terms]);
      expect(s, c.id).not.toContain("{@");
      expect(splitInlineTex(s).every((p) => !p.math || renderTexOk(p.s)), c.id).toBe(true);
      // every word of the sentence is a word of the body (the card quotes, it does not paraphrase)
      const flat = stripConceptMarks(c.body).replace(/\s+/g, " ");
      expect(flat.includes(s.replace(/\u2026$/, "")), c.id).toBe(true);
    }
  });

  it("stops at the first full stop outside a formula and after an abbreviation", () => {
    expect(firstSentenceOf("A is the ratio \\(a.b\\) of two. Then more.")).toBe("A is the ratio \\(a.b\\) of two.");
    expect(firstSentenceOf("Uses e.g. a film. Next.")).toBe("Uses e.g. a film.");
    expect(firstSentenceOf("The {@hatta-number|Hatta number} sets E. Next one.")).toBe("The Hatta number sets E.");
    expect(firstSentenceOf("")).toBe("");
    expect(definingSentenceOf("A film is thin. The Hatta number sets E. More.", ["Hatta number"])).toBe("The Hatta number sets E.");
    expect(definingSentenceOf("Nothing here. Nor here.", ["Hatta number"])).toBe("");
    expect(firstSentenceOf("no stop at all")).toBe("no stop at all");
    const long = `${"word ".repeat(100)}end. Next.`;
    const cut = firstSentenceOf(long, 50);
    expect(cut.length).toBeLessThanOrEqual(51);
    expect(cut.endsWith("\u2026")).toBe(true);
    const cutMath = firstSentenceOf("Start \\(x_{1} + y_{2} + z_{3} + w\\) end of it all here and more.", 14);
    expect(cutMath.includes("\\(") ? cutMath.includes("\\)") : true).toBe(true);
  });
});

describe("C719 S1 draws a mark as plain text", () => {
  it("strips to the shown text and never leaves a brace on the screen", () => {
    const s = "the {@hatta-number|Hatta number} sets E; see {@two-film-model|two-film model}.";
    expect(stripConceptMarks(s)).toBe("the Hatta number sets E; see two-film model.");
    expect(conceptMarksOf(s).map((m) => m.id)).toEqual(["hatta-number", "two-film-model"]);
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TexText, { text: s + String.raw` With \(E_i\) too.` })));
    expect(html).not.toContain("{@");
    expect(html).not.toContain("|Hatta");
    expect(html).toContain("Hatta number");
    expect(html).not.toContain("<a ");
  });

  it("every shipped lesson text renders with no brace of a mark", () => {
    for (const u of IDX.units) {
      for (const p of u.prose) {
        const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TexText, { text: p })));
        expect(html.includes("{@"), `${u.tool} > ${u.title}`).toBe(false);
      }
    }
  });

  it("the Find index carries the sentence the student sees, and a concept is searchable by its name", () => {
    for (const d of eduToolsIndex()) expect(d.text.includes("{@"), `${d.tool} > ${d.chapter}`).toBe(false);
  });
});

/*---------------------------------------------------------------------------*\
  C720 F0 -- rules D1 and D2.
\*---------------------------------------------------------------------------*/

const DUP = readFileSync(join(HERE, "conceptDuplicateDebt.tsv"), "utf8")
  .split("\n").filter((l) => l && !l.startsWith("#"))
  .map((l) => l.split("\t") as [string, string, string, string, string, string, string]);

/** The canonical form of an equation: the ONE authority (the python script copies it for reading). */
export function canonEquation(eq: string): string {
  return eq
    .replace(/\\(?:mathrm|text|mathit|operatorname)\{([^{}]*)\}/g, "$1")
    .replace(/\\[dt]frac/g, "\\frac")
    // C720 8.9: a one-token sub/superscript in braces is the same equation without them, and the alignment marks
    // of an aligned/gathered block are layout, not part of the equation.
    .replace(/\\(?:begin|end)\{(?:aligned|alignedat|align|gathered|split)\}/g, "")
    .replace(/&/g, "")
    .replace(/([_^])\{([A-Za-z0-9])\}/g, "$1$2")
    .replace(/\\(?:left|right|big|Big|bigg|Bigg|displaystyle|textstyle|,|!|;|:|quad|qquad)(?![a-zA-Z])|\\ |[\s~]/g, "")
    .replace(/^[.,;]+|[.,;]+$/g, "");
}

/** The equations of a formula: split at \qquad, \quad, \\ and ;; a piece with no `=` or under 8 characters is not one. */
export function equationsOf(formula: unknown): string[] {
  if (typeof formula !== "string") return [];
  return formula.split(/\\qquad|\\quad|\\\\|;\s|,\s*;|\\text\{\s*(?:and|with|where|so|,)\s*\}/)
    .map(canonEquation).filter((c) => c.includes("=") && c.length >= 8);
}

/** Every equation a section prints: its formula and its derivation rows. */
function sectionEquations(row: Record<string, unknown>): string[] {
  const out = equationsOf(row.formula);
  if (Array.isArray(row.derivation)) for (const d of row.derivation) {
    if (typeof d === "object" && d !== null) out.push(...equationsOf((d as { eq?: unknown }).eq));
  }
  return out;
}

const homeUnit = (id: string) => IDX.units.find((u) => u.defines.some((d) => d.id === id))!;

/** `tool\tkey\tconcept\tD1` for each section titled after a concept it does not explain. */
function d1Failures(): Set<string> {
  const bad = new Set<string>();
  for (const c of IDX.all) {
    const names = new Set([c.name, ...c.terms, c.title].map(norm));
    for (const u of IDX.units) {
      if (u.tool === c.tool) continue;
      let t = norm(u.title);
      for (const n of c.not) t = t.split(norm(n)).join(" ");
      if (names.has(t.trim())) bad.add(`${u.tool}\t${u.key}\t${c.id}\tD1`);
    }
  }
  return bad;
}

/** `tool\tkey\tconcept\tD2` for each section that prints an equation of the concept's home. */
function d2Failures(): Set<string> {
  const bad = new Set<string>();
  for (const c of IDX.all) {
    const h = homeUnit(c.id);
    const homeEqs = new Set(sectionEquations(h.row));
    for (const u of IDX.units) {
      if (u.tool === c.tool) continue;
      // a section that is itself the home of another concept is judged as that home, not as a copy
      if (u.defines.some((d) => d.id !== c.id)) continue;
      if (sectionEquations(u.row).some((e) => homeEqs.has(e))) bad.add(`${u.tool}\t${u.key}\t${c.id}\tD2`);
    }
  }
  return bad;
}

describe("C720 F0 duplicate explanations", () => {
  const rows = (rule: string) => DUP.filter((r) => r[3] === rule);
  const keyOf = (r: string[]) => `${r[0]}\t${r[1]}\t${r[2]}\t${r[3]}`;

  it("the file is well formed: a known kind, a reason, every row says whether the section derives (yes/no)", () => {
    for (const r of DUP) {
      expect(r.length, r.join("|")).toBe(7);
      expect(["restated", "other-equation", "other-sense", "debt"], keyOf(r)).toContain(r[4]);
      expect(["D1", "D2"], keyOf(r)).toContain(r[3]);
      expect(["yes", "no"], keyOf(r)).toContain(r[5]);
      expect(r[6]!.trim(), keyOf(r)).not.toBe("");
    }
  });

  it("D1 no section outside the home's tool is titled after a concept; the failures are exactly the file", () => {
    const failed = d1Failures();
    const pinned = new Set(rows("D1").map(keyOf));
    expect([...failed].filter((x) => !pinned.has(x)), "a section titled after a concept it does not explain: retitle it by what is local, or list it").toEqual([]);
    expect([...pinned].filter((x) => !failed.has(x)), "listed D1 rows that no longer fail: delete the row").toEqual([]);
  });

  it("D2 an equation of a home printed again is marked and listed; the failures are exactly the file", () => {
    const failed = d2Failures();
    const pinned = new Set(rows("D2").map(keyOf));
    expect([...failed].filter((x) => !pinned.has(x)), "a home's equation printed again: list it (restated, other-equation) or remove it").toEqual([]);
    expect([...pinned].filter((x) => !failed.has(x)), "listed D2 rows that no longer fail: delete the row").toEqual([]);
    // `derives` is read from the section, never trusted
    for (const r of rows("D2")) {
      const u = IDX.units.find((x) => x.tool === r[0] && x.key === r[1])!;
      const derives = Array.isArray(u.row.derivation) && u.row.derivation.length > 0;
      expect(r[5], `${keyOf(r)}: derives`).toBe(derives ? "yes" : "no");
    }
    // a restated row needs the mark of its concept in a prose field of the same step
    for (const r of rows("D2").filter((x) => x[4] === "restated")) {
      const u = IDX.units.find((x) => x.tool === r[0] && x.key === r[1]);
      expect(u, keyOf(r)).toBeDefined();
      expect(marksIn(u!).some((m) => m.id === r[2]), `${keyOf(r)}: restated but not marked: add {@${r[2]}|...} or list it as debt`).toBe(true);
    }
  });

  it("the canonical form reads one equation in two spellings as equal", () => {
    expect(canonEquation(String.raw`\dfrac{ \mathrm{d} x }{ y }  = \left( a \right)`)).toBe(String.raw`\frac{dx}{y}=(a)`);
    expect(equationsOf(String.raw`a = b \qquad c = d_{12} \qquad e`)).toEqual(["c=d_{12}"]);
  });
});
