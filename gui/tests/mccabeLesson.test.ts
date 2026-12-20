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
  The McCabe-Thiele chapter (handbook form, C535).  Prose is the part of a
  page that rots with nothing failing, so the chapter is held as data and
  asserted: its sections by quantity, the relations as the page and the engine
  evaluate them, the worked examples' arithmetic, and the page as drawn.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { describe, expect, it, vi } from "vitest";

import { buildMccabe, constantAlphaCurve, defaultSpec } from "../src/case/mccabeThiele.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import {
  MCCABE_LIMITS, MCCABE_OPENING, MCCABE_QUIZ, MCCABE_RENAMED, MCCABE_STEPS,
} from "../src/ui/methods/mccabeLesson.js";
import {
  MCCABE_CMO_WITNESS, MCCABE_MESH_WITNESS, MCCABE_REFERENCE, McCabeTool, alphaAt, columnStaircase,
  fenskeStages, publishedColumn, rectifyingResidual, stageRows,
} from "../src/ui/methods/McCabeTool.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { breaks, headingsOf } from "./chapterOrderKit.js";
import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";

// The Plotly kit never draws under node; mock it at its one seam (as the other tool tests do).
vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: {
    background: "#1f1f1f", grid: "#3b3b3b", axis: "#828282", text: "#c9c9c9",
    accent: "#26c6da", accent2: "#80deea", warm: "#ffb74d", warm2: "#ff8a65",
    series: ["#26c6da", "#ffb74d"],
  },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {} },
}));

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const WS = readFileSync(
  new URL("../src/ui/MethodsWorkspace.tsx", import.meta.url), "utf-8");
const TOOL = readFileSync(
  new URL("../src/ui/methods/McCabeTool.tsx", import.meta.url), "utf-8");
const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ");
const step = (n: number) => MCCABE_STEPS.find((s) => s.n === n)!;
const all = (s: { body: string; note?: string }): string => prose(`${s.body} ${s.note ?? ""}`);

/** The chapter's table of contents: the sections, in order, named by their quantity or method. */
const SECTIONS = [
  "Equilibrium curve", "Constant molar overflow", "Rectifying and stripping operating lines",
  "q-line and feed condition", "Stepping off stages", "Optimum feed stage",
  "Total reflux and the minimum number of stages", "Minimum reflux and the pinch",
  "Reflux ratio as a multiple of the minimum", "Murphree tray efficiency", "Azeotrope on the x-y diagram",
  "Rigorous column of the engine",
] as const;

describe("the chapter as data: one section per quantity or method", () => {
  it("has twelve sections, numbered without a gap and titled by the quantity", () => {
    expect(MCCABE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(MCCABE_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
  });

  it("opens on a summary: the plane, the three elements, the stepping, the two limits, what the engine supplies", () => {
    const o = prose(MCCABE_OPENING);
    for (const frag of ["number of equilibrium stages", "equilibrium curve", "constant molar overflow",
      "q-line", "total reflux", "minimum reflux", "pinch", "engine's bubble-point calculation",
      "constructed geometrically on that curve"]) expect(o, frag).toContain(frag);
  });

  it("is written as a handbook: no coaching, no promise of minutes, no second person", () => {
    const text = prose([MCCABE_OPENING, ...MCCABE_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "",
      ...(s.derivation ?? []).map((d) => d.step)]), ...MCCABE_LIMITS.flatMap((l) => [l.title, l.body]),
      ...MCCABE_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options])].join(" "));
    for (const gone of [/\byou\b/i, /\byour\b/i, /ten minutes/i, /by the end of/i, /misconception/i,
      /\bprediction/i, /predict first/i, /\bnotice\b/i, /\bwatch\b/i, /\btry\b/i, /\(step \d+\)/])
      expect(text, String(gone)).not.toMatch(gone);
    // a limit is titled by a noun phrase, never by a sentence
    for (const l of MCCABE_LIMITS) expect(l.title, l.id).not.toMatch(/\.$/);
  });

  it("carries the three lines of a column, the Fenske count and the pinch relation", () => {
    const f = MCCABE_STEPS.flatMap((s) => [s.formula ?? "", ...(s.derivation ?? []).map((d) => d.eq ?? "")]).join("\n");
    for (const frag of [String.raw`\frac{R}{R+1}`, String.raw`\frac{x_D}{R+1}`, String.raw`\frac{q}{q-1}`,
      String.raw`\frac{z_F}{q-1}`, String.raw`\ln\alpha`, String.raw`\frac{x_D - y_p}{y_p - x_p}`,
      String.raw`h_{V,\mathrm{sat}} - h_F`]) expect(f, frag).toContain(frag);
    // a formula in a raw literal never ends a line with a bare backslash
    expect(f).not.toMatch(/[^\\]\\\n/);
  });

  it("states the equilibrium curve as the engine computes it and as the page reads it", () => {
    const s = all(step(1));
    for (const frag of ["choupoProps run", "bubble point", "property y_eq", "linear interpolation",
      "heteroazeotrope", "constant relative volatility"]) expect(s, frag).toContain(frag);
  });

  it("names constant molar overflow as an assumption, with its conditions and the engine's models", () => {
    const s = all(step(2));
    for (const frag of ["equal molar latent heats", "adiabatic", "Wang-Henke", "simultaneous", "fullMESH",
      "constant molar overflow -- no stage energy balance"]) expect(s, frag).toContain(frag);
    expect(all(step(3))).toContain("is never an input");
    expect(MCCABE_LIMITS.find((l) => l.id === "cmo")!.body).toContain("Constant molar overflow");
  });

  it("gives q as the textbook defines it and as the engine's column computes it, each named", () => {
    const s = prose([all(step(4)), ...(step(4).derivation ?? []).map((d) => d.step)].join(" "));
    for (const frag of ["saturated liquid has", "cmoFeedQuality", "bubble point", "dew point",
      "two-phase feed keeps its liquid fraction", "textbook definition divides by one latent heat"])
      expect(s, frag).toContain(frag);
  });

  it("ties the staircase to the flash, says which steps are equipment, and where the feed enters", () => {
    expect(all(step(5))).toContain("An equilibrium stage is a flash");
    expect(all(step(5))).toContain("the trays number");
    expect(all(step(6))).toContain("optimum feed stage");
    expect(all(step(6))).toContain("declared input (feedStage)");
  });

  it("brackets the design between the two limits and names the working range as a convention", () => {
    expect(all(step(7))).toContain("minimumStages");
    expect(all(step(7))).toContain("geometric mean");
    expect(all(step(8))).toContain("tangent pinch");
    expect(all(step(8))).toContain("spacing of the curve's points");
    expect(all(step(9))).toContain("1.1 to 1.5 times");
    expect(all(step(9))).toContain("convention of design practice");
  });

  it("states the azeotrope as a property of the equilibrium, not of the numerics", () => {
    expect(all(step(11))).toContain("not a numerical problem");
    expect(all(step(11))).toContain("findAzeotrope");
  });

  it("says where the engine's column differs: rating against design, and the energy balance", () => {
    const s = all(step(12));
    for (const frag of ["rating calculation", "design calculation", "bubble point on every stage",
      "variation of \\(L/V\\)"]) expect(s, frag).toContain(frag);
  });

  it("every engine statement a section relies on is still in the engine and in the page's geometry", () => {
    //  The column was split by concern (C566): the CMO text, the feed quality and the q relations moved.
    const col = ["ColumnCommon.cpp", "ColumnFeed.cpp", "ColumnInternal.H"]
      .map((f) => readFileSync(join(REPO, "src/unitOperations/distillation", f), "utf-8")).join("\n");
    expect(col).toContain("constant molar overflow -- no stage energy balance");
    expect(col).toContain("CmoFeedQuality cmoFeedQuality(");
    expect(col).toContain("q = (H_V,sat - H_F) / (H_V,sat - H_L,sat)");
    expect(col).toContain("fq.q = 1.0 - st.vf;");
    const ev = readFileSync(join(REPO, "src/propertyOps/PropertyEvaluator.cpp"), "utf-8");
    expect(ev).toContain('matchPerComp("y_eq", i)');
    expect(ev).toContain("BubblePoint::compute(thermo, xLiquid, P_Pa)");
    const geo = readFileSync(new URL("../src/case/mccabeThiele.ts", import.meta.url), "utf-8");
    for (const fn of ["yStar", "xForY", "rectifyingLine", "qLine", "feedIntersection", "strippingLine",
      "minimumReflux", "minimumStages", "pseudoEqCurve", "buildMccabe", "findAzeotrope", "sweepReflux"])
      expect(geo, fn).toContain(`function ${fn}(`);
    expect(geo).toContain("const STEP_CAP = 400;");
  });

  it("keeps every limit, by id", () => {
    expect(MCCABE_LIMITS.map((l) => l.id)).toEqual(
      ["where-in-code", "cmo", "ideal-stages", "binary", "one-pressure", "stage-count"]);
    expect(MCCABE_LIMITS.find((l) => l.id === "ideal-stages")!.body).toContain("efficiency");
  });

  it("keeps the problems by id, each pointing at sections the chapter has", () => {
    expect(MCCABE_QUIZ.map((q) => q.id)).toEqual(
      ["horizontal-step", "why-straight", "q-line", "reflux-limits", "azeotrope"]);
    for (const q of MCCABE_QUIZ) for (const n of q.steps) expect(step(n), `${q.id} -> ${n}`).toBeDefined();
  });
});

describe("the page's own arithmetic", () => {
  const curve = constantAlphaCurve(2.5, 401);
  const at = (R: number) => buildMccabe(curve, defaultSpec({ R }));

  it("the reference specification is the opening state of the diagram's controls", () => {
    expect(MCCABE_REFERENCE).toEqual(defaultSpec());
  });

  it("on a curve of constant relative volatility 2.5: alpha, R_min 1.10, N_min 7, Fenske 6.4", () => {
    for (const x of [0.1, 0.5, 0.9]) expect(alphaAt(curve, x)).toBeCloseTo(2.5, 6);
    expect(at(2).rMin).toBeCloseTo(1.1, 3);
    expect(at(2).nMin).toBe(7);
    expect(fenskeStages(0.95, 0.05, 2.5)).toBeCloseTo(Math.log(19 * 19) / Math.log(2.5), 12);
    expect(fenskeStages(0.95, 0.05, 2.5)).toBeCloseTo(6.4, 1);
    expect(at(2).nStages).toBe(11);
  });

  it("lists one row per stage, the pair of each on the curve, the line changing at the feed stage", () => {
    const res = at(2), rows = stageRows(res);
    expect(rows).toHaveLength(res.nStages);
    for (const r of rows) expect(r.y).toBeCloseTo(2.5 * r.x / (1 + 1.5 * r.x), 4);
    expect(rows[0]!.y).toBeCloseTo(0.95, 12);
    expect(rows.filter((r) => r.line === "rectifying")).toHaveLength(res.feedStage - 1);
    expect(rows[rows.length - 1]!.line).toBe("");
    expect(stageRows(at(0.5))).toEqual([]);          // below the minimum reflux: no staircase
  });

  /** A column as the engine publishes one, built from the page's own staircase. */
  const published = (bend: number) => {
    const res = at(2), rows = stageRows(res);
    return publishedColumn(
      [{ unit: "c", xAxis: "stage", columns: {
        stage: rows.map((r) => r.n),
        x_light: rows.map((r) => r.x), y_light: rows.map((r, i) => r.y + (i > 0 ? bend : 0)),
        x_heavy: rows.map((r) => 1 - r.x), y_heavy: rows.map((r) => 1 - r.y),
      } }],
      { c: { R: 2, D: 1, B: 1, nStages: res.nStages, feedStage: res.feedStage, feed_feed_q: 1.0000001,
        V_boilup_kmol_h: 10 } });
  };

  it("reads a column out of a run: the more volatile component, the profile, the KPIs", () => {
    const col = published(0)!;
    expect(col.light).toBe("light");
    expect(col.x).toHaveLength(col.nStages);
    expect(col.q).toBeCloseTo(1, 6);
    expect(col.boilup).toBe(10);
    expect(publishedColumn([], {})).toBeNull();
    expect(publishedColumn(undefined, undefined)).toBeNull();
  });

  it("a constant-molar-overflow profile lies on the rectifying line; a bent one leaves it by its bend", () => {
    expect(rectifyingResidual(published(0)!).max).toBeLessThan(1e-12);
    expect(rectifyingResidual(published(0.004)!).max).toBeCloseTo(0.004, 9);
  });

  it("the construction on a column's own stage pairs returns the column's rectifying stages", () => {
    //  The products are the column's (x_D the vapour of stage 1, x_B the liquid of the last stage) and
    //  the feed composition is the overall balance, so the rectifying line and the curve are the
    //  column's own and the steps above the feed are its stages; the stripping line passes through the
    //  column's x_B, which a staircase that overshoots its target does not share, so the count may
    //  differ by one below the feed.
    const col = published(0)!, s = columnStaircase(col)!;
    expect(s.xD).toBeCloseTo(0.95, 12);
    expect(s.xB).toBe(col.x[col.x.length - 1]);
    expect(s.zF).toBeCloseTo((s.xD + s.xB) / 2, 12);
    const rows = stageRows(s.res);
    for (let n = 0; n < col.feedStage - 1; n++) expect(rows[n]!.x, `stage ${n + 1}`).toBeCloseTo(col.x[n]!, 9);
    expect(Math.abs(s.res.nStages - col.nStages)).toBeLessThanOrEqual(1);
    expect(columnStaircase({ ...col, q: null })).toBeNull();
  });
});

describe("the page: a handbook chapter with the diagram first and nothing locked", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(OriginWordsProvider, { value: "words" },
      createElement(McCabeTool, { catalogue: [], localUnifac: {} as never, componentFiles: {} }))));
  const heads = headingsOf(html);
  const at = (s: string): number => html.indexOf(s);

  it("is drawn by the one renderer, in its handbook form, with no gate and no lead", () => {
    expect(TOOL).toContain('<LessonDocument tool="mccabe"');
    expect(TOOL).toMatch(/^\s+form: "handbook",/m);
    expect(TOOL).toMatch(/steps:\s*MCCABE_STEPS\b/);
    expect(TOOL).toMatch(/quiz:\s*MCCABE_QUIZ\b/);
    expect(TOOL).toMatch(/limits:\s*MCCABE_LIMITS\b/);
    for (const gone of ["usePredictionCommit", "gate(", "lead:", "MCCABE_LEAD", "data-waits-for-prediction",
      'kind: "predict"', "<LessonQuiz", "sections:"]) expect(TOOL, gone).not.toContain(gone);
    expect((TOOL.match(/<McCabePlot/g) ?? []).length, "the diagram is drawn more than once").toBe(1);
  });

  it("keeps the signature the workspace mounts it with, and is mounted lazily there", () => {
    expect(TOOL).toMatch(/export function McCabeTool\(\{ catalogue, localUnifac, componentFiles \}/);
    expect(WS).toContain('import("./methods/McCabeTool.js")');
    expect(WS).not.toContain("function McCabeTool(");
    expect(WS).not.toContain("MCCABE_");
  });

  it("draws the title, the opening and then the diagram with its controls", () => {
    expect(html).toContain(">Binary distillation: the McCabe-Thiele method</h3>");
    expect(html).toContain("The McCabe-Thiele method gives the number of equilibrium stages");
    for (const none of ["Commit my prediction", "data-waits-for-prediction", "data-lesson-lead",
      "In ten minutes", "Short of time?", "data-lesson-anchor", "Now walk it"]) expect(html, none).not.toContain(none);
    expect(at("data-handbook-opening")).toBeLessThan(at("data-opening-number"));
    expect(at("data-opening-number")).toBeLessThan(at("data-mccabe-bench"));
    expect(html.indexOf("data-handbook-section=")).toBe(at('data-handbook-section="equilibrium-curve"'));
    // the figure stands before the text of its own section
    expect(at("data-mccabe-bench")).toBeLessThan(at("its mole fraction in the vapour"));
    expect(at("data-mccabe-bench")).toBeLessThan(at('data-handbook-section="constant-molar-overflow"'));
    for (const c of ["Abscissa: liquid mole fraction x", "Ordinate: vapour mole", "Total pressure:",
      "light", "heavy", "γ (activity model)", "EoS (vapour)", "points on the curve"]) expect(html, c).toContain(c);
  });

  it("its index is the table of contents: the sections, then Problems, then Limits and sources", () => {
    expect(heads.filter((h) => h.level === 4).map((h) => h.title))
      .toEqual([...SECTIONS, "Problems", "Limits and sources"]);
    expect(heads.filter((h) => h.level === 5).some((h) => /^\d+ · /.test(h.title))).toBe(false);
    for (const t of SECTIONS) expect(heads.filter((h) => h.title === t), t).toHaveLength(1);
    expect(breaks(heads).filter((r) => r !== "R4")).toEqual([]);
  });

  it("stands each worked example where its quantity is defined, headed Example, its key the whole title", () => {
    const ex = heads.filter((h) => h.level === 5 && h.title.startsWith("Example")).map((h) => h.title);
    expect(ex).toEqual([
      "Example 1. Relative volatility along the engine's curve",
      "Example 2. Operating lines at 1.3 times the minimum reflux",
      "Example 3. Feed condition at a fixed reflux ratio",
      "Example 4. Stage compositions of the staircase",
      "Example 5. Minimum number of stages, stepped and by Fenske",
      "Example 6. Minimum reflux from the pinch",
      "Example 7. Stages against the multiple of the minimum reflux",
      "Example 8. Trays at three Murphree efficiencies",
      "Example 9. Two columns of the engine on one specification",
    ]);
    for (const t of ex) expect(t.length, t).toBeLessThanOrEqual(80);
    const inSection = (n: number, id: string, next: string): void => {
      const a = at(`data-handbook-section="${id}"`), b = at(`data-handbook-section="${next}"`);
      expect(at(`data-example="${n}"`), `Example ${n}`).toBeGreaterThan(a);
      expect(at(`data-example="${n}"`), `Example ${n}`).toBeLessThan(b);
    };
    inSection(1, "equilibrium-curve", "constant-molar-overflow");
    inSection(2, "operating-lines", "q-line");
    inSection(3, "q-line", "stepping");
    inSection(4, "stepping", "feed-stage");
    inSection(5, "total-reflux", "minimum-reflux");
    inSection(6, "minimum-reflux", "reflux-multiple");
    inSection(7, "reflux-multiple", "murphree");
    inSection(8, "murphree", "azeotropes");
    expect(at('data-example="9"')).toBeGreaterThan(at('data-handbook-section="rigorous-column"'));
    // before a run has finished an example says so; nothing is typed in its place
    expect(html).toContain("data-example-pending");
  });

  it("names its two engine columns by their bundled identifiers, and types none of their numbers", () => {
    expect(MCCABE_CMO_WITNESS).toBe("steady/distillation/column02_simultaneous");
    expect(MCCABE_MESH_WITNESS).toBe("steady/distillation/column06_fullMESH");
    expect(TOOL).toContain('useMethodRun(MCCABE_CMO_WITNESS, [], "", "choupoSolve")');
    expect(TOOL).toContain('useMethodRun(MCCABE_MESH_WITNESS, [], "", "choupoSolve")');
    expect(TOOL).not.toMatch(/\b0\.9[78]\d{2,}/);       // no product composition of either run
  });

  it("puts the problems last, pointing back to sections by name", () => {
    expect(at(">Problems</h4>")).toBeGreaterThan(at('data-handbook-section="rigorous-column"'));
    expect(at(">Problems</h4>")).toBeLessThan(at(">Limits and sources</h4>"));
    expect(html).toContain('data-chapter-anchor="check-your-understanding"');
  });

  it("marks where every number comes from: the engine, the page, what was set", () => {
    for (const kind of ["engine", "page", "assumption"]) expect(html, kind).toContain(`data-origin="${kind}"`);
  });

  it("keeps the alerts and the hand-off the page had", () => {
    expect(TOOL).toContain("Solver advisory");
    expect(TOOL).toContain("alerts={alerts}");
    expect(TOOL).toContain("<HandOffFooter");
    expect(html).toContain("Two different components required");   // an empty catalogue has no pair
  });

  it("every heading of the old page has a heading of this one to open", () => {
    const keys = new Set(heads.map((h) => chapterSlug(h.title)));
    for (const [old, now] of Object.entries(MCCABE_RENAMED)) {
      expect(keys.has(chapterSlug(now)), `${old} -> ${now}`).toBe(true);
      expect(keys.has(chapterSlug(old)), `${old} is a heading again`).toBe(false);
    }
  });
});
