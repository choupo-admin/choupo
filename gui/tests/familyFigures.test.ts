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
  The figures of the family cards of the EduTools entry page (BACKLOG C535
  item 3; docs/design/c535-the-door.md section 4 and section 9 point 4).

  THE DEFECT THIS HOLDS SHUT: a small curve on a card that looks like a run
  and is not one -- a drawing that drifted from its data, a figure filed under
  a family none of whose chapters runs its case, a caption that says more
  than the columns do, or markup that carries more than a drawing.

  Held, reading files only (no engine run here; the recorder's `--check` runs
  the engine):
    * the grammar of every stored drawing is the closed one, and the grammar
      itself refuses a script, a link, a style, a color and a text;
    * every plotted point, guide and mark is the recorded column mapped by a
      straight scale, to the one decimal the drawing keeps;
    * every `held` value is the value that the case's golden file pins,
      within the tolerance that file states, AND is where the figure shows it;
    * each caption's words against the columns;
    * each figure belongs to a family, its chapters are chapters of that
      family and its case is the witness of one of them;
    * the artifact generated/methodTools.json carries the same drawings, and
      the entry page prints them on the right cards and on no other.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { EduToolsHome } from "../src/ui/methods/EduToolsHome.js";
import { FAMILY_FIGURE_BOX, familyFigureFault } from "../src/ui/methods/familyFigureGrammar.js";
import { FAMILY_FIGURES, axisWords, familyFigure, type FamilyFigureRecord } from "../src/ui/methods/familyFigures.js";
import { METHOD_FAMILIES } from "../src/ui/methods/registry.js";
import { HUMID_AIR_KNOB } from "../src/ui/methods/whichTowelFacts.js";

const ROOT = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf-8");
const FIG = FAMILY_FIGURES.figures;
const ids = Object.keys(FIG);
const fig = (id: string): FamilyFigureRecord => FIG[id]!;
const F = FAMILY_FIGURES.frame;
const REMEDY = "run bin/curate/c535_family_figures.py, then node bin/curate/method_tools.mjs";

/** The golden file of a case: "kind name key" -> [expected, tolerance text]. */
function golden(caseId: string): Map<string, [string, string]> {
  const m = new Map<string, [string, string]>();
  for (const line of read(`tutorials/${caseId}/expected`).split("\n")) {
    const p = line.trim().split(/\s+/);
    if (p.length >= 5 && !line.startsWith("#")) m.set(`${p[0]} ${p[1]} ${p[2]}`, [p[3]!, p[4]!]);
  }
  return m;
}
/** A run's value against a golden row, by the rule of that row (relative, or `abs:`). */
function withinGolden(value: number, row: [string, string]): boolean {
  const want = Number(row[0]);
  return row[1].startsWith("abs:") ? Math.abs(value - want) <= Number(row[1].slice(4))
    : Math.abs(value - want) <= Number(row[1]) * Math.max(Math.abs(want), 1e-300);
}
const X = (f: FamilyFigureRecord, v: number): string =>
  (F.left + (v - f.x.min) / (f.x.max - f.x.min) * (F.right - F.left)).toFixed(1);
const Y = (f: FamilyFigureRecord, v: number): string =>
  (F.bottom - (v - f.y.min) / (f.y.max - f.y.min) * (F.bottom - F.top)).toFixed(1);
/** One rounding step of the drawing: python and JavaScript may round a tie apart. */
const near = (a: string, b: string): boolean => Math.abs(Number(a) - Number(b)) <= 0.1001;
const heldValue = (f: FamilyFigureRecord, key: string): number => {
  const h = f.held.find((x) => x.golden.join(" ") === key);
  if (!h) throw new Error(`no held value ${key}`);
  return h.value;
};

describe("the recording", () => {
  it("has the four figures the architect decided, and refuses the two it must", () => {
    expect(ids.sort()).toEqual(["adsorption", "drying", "energy-integration", "pressure-and-flow"]);
    expect(FAMILY_FIGURES.about).toMatch(/REFUSED: Phase equilibrium .* and Distillation/);
    expect(FAMILY_FIGURES.engineCommit).toMatch(/^[0-9a-f]{7,40}$/);
    expect([F.width, F.height]).toEqual([FAMILY_FIGURE_BOX.width, FAMILY_FIGURE_BOX.height]);
  });

  it("every figure belongs to a family, and its chapters are chapters of that family", () => {
    for (const id of ids) {
      const fam = METHOD_FAMILIES.find((f) => f.id === id);
      expect(fam, `${id} is not a family of the tree`).toBeDefined();
      expect(fig(id).chapters.length).toBeGreaterThan(0);
      for (const c of fig(id).chapters)
        expect(fam!.steps.map((s) => s.tool as string), `${id}: ${c}`).toContain(c);
      expect(existsSync(new URL(`tutorials/${fig(id).case}/expected`, ROOT)), fig(id).case).toBe(true);
    }
  });

  it("the case of each figure is the witness that a chapter of the family runs", () => {
    const witness = (file: string, name: string): string =>
      new RegExp(`export const ${name} = "([^"]+)"`).exec(read(`gui/src/ui/methods/${file}`))?.[1] ?? "";
    expect(witness("DryingCurveTool.tsx", "DRYING_WITNESS")).toBe(fig("drying").case);
    expect(witness("whichTowelFacts.ts", "TOWEL_WITNESS")).toBe(fig("drying").case);
    expect(witness("PumpSystemTool.tsx", "PUMP_WITNESS")).toBe(fig("pressure-and-flow").case);
    expect(witness("PinchCompositeTool.tsx", "PINCH_WITNESS")).toBe(fig("energy-integration").case);
    expect(witness("BreakthroughTool.tsx", "BREAKTHROUGH_WITNESS")).toBe(fig("adsorption").case);
    // The humid tray is the second gas of the chapter equilibrium-moisture at its default.
    expect(fig("drying").changed.join(" ")).toContain(`-> ${HUMID_AIR_KNOB.def} kg/kg`);
  });
});

describe("the closed grammar", () => {
  it("accepts every stored drawing", () => {
    for (const id of ids) expect(familyFigureFault(fig(id).svg), id).toBeNull();
  });

  it("refuses what a drawing must not carry", () => {
    const ok = fig("pressure-and-flow").svg;
    const put = (s: string): string => ok.replace("</svg>", `${s}</svg>`);
    expect(familyFigureFault(ok)).toBeNull();
    for (const bad of [
      put("<script>alert(1)</script>"),
      put('<a href="https://example.org">x</a>'),
      put("<text x=\"1.0\" y=\"1.0\">x</text>"),
      put('<line class="fig-guide" x1="1.0" y1="1.0" x2="2.0" y2="2.0" style="stroke:red"/>'),
      put('<line class="fig-guide" x1="1.0" y1="1.0" x2="2.0" y2="2.0" stroke="red"/>'),
      put('<line class="fig-guide" x1="1.0" y1="1.0" x2="2.0" y2="2.0" onclick="x()"/>'),
      put('<circle class="fig-other" cx="1.0" cy="1.0" r="2.0"/>'),
      put('<polyline class="fig-a" points="1.0,1.0 900.0,2.0"/>'),
      put('<image href="x.png"/>'),
      ok.replace('class="fam-fig"', 'class="fam-fig" onload="x()"'),
      ok.replace("<title>", "<title>&lt;"),
      `${ok}<script>1</script>`,
      ok.replace(/<polyline[^>]*>/g, "").replace(/<line[^>]*>/g, "").replace(/<circle[^>]*>/g, ""),
      "", 3 as unknown as string,
    ]) expect(familyFigureFault(bad), String(bad).slice(-90)).not.toBeNull();
    // ...and the reader of the recording never hands out a figure it refuses.
    expect(familyFigure("no-such-family")).toBeNull();
    expect(familyFigure("constructor")).toBeNull();
  });
});

describe("every plotted point is the run's column", () => {
  it("curves, guides and marks equal the recorded numbers through a straight scale", () => {
    for (const id of ids) {
      const f = fig(id);
      const lines = [...f.svg.matchAll(/<polyline class="(fig-a|fig-b)" points="([^"]+)"\/>/g)];
      expect(lines.length, id).toBe(f.curves.length);
      f.curves.forEach((c, k) => {
        expect(lines[k]![1], `${id} curve ${k}`).toBe(c.class);
        expect(c.x.length).toBe(c.y.length);
        expect(c.x.length).toBeGreaterThanOrEqual(3);
        expect(c.x.length, "at most 120 points a curve").toBeLessThanOrEqual(120);
        const pts = lines[k]![2]!.split(" ").map((p) => p.split(","));
        expect(pts.length, `${id} curve ${k}: every row is drawn`).toBe(c.x.length);
        pts.forEach((p, i) => {
          expect(near(p[0]!, X(f, c.x[i]! * c.xFactor + c.xShift)), `${id} curve ${k} x[${i}]`).toBe(true);
          expect(near(p[1]!, Y(f, c.y[i]! * c.yFactor)), `${id} curve ${k} y[${i}]`).toBe(true);
        });
      });
      const guides = [...f.svg.matchAll(/<line class="fig-guide" x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"\/>/g)];
      expect(guides.length, id).toBe(f.guides.length);
      f.guides.forEach((g, k) => {
        const m = guides[k]!;
        expect(near(m[1]!, X(f, g.x1)) && near(m[2]!, Y(f, g.y1)) && near(m[3]!, X(f, g.x2)) && near(m[4]!, Y(f, g.y2)),
          `${id} guide ${k}`).toBe(true);
      });
      const marks = [...f.svg.matchAll(/<circle class="fig-mark" cx="([^"]+)" cy="([^"]+)" r="[^"]+"\/>/g)];
      expect(marks.length, id).toBe(f.marks.length);
      f.marks.forEach((mk, k) =>
        expect(near(marks[k]![1]!, X(f, mk.x)) && near(marks[k]![2]!, Y(f, mk.y)), `${id} mark ${k}`).toBe(true));
      // Nothing else is drawn: the frame, the curves, the guides, the marks.
      expect((f.svg.match(/<(polyline|line|circle) /g) ?? []).length, id)
        .toBe(1 + f.curves.length + f.guides.length + f.marks.length);
      expect(f.svg).toContain(`<title>${f.caption}</title>`);
    }
  });
});

describe("held to the values the golden files pin", () => {
  it("every held value is a row of the case's golden file, within that row's tolerance", () => {
    for (const id of ids) {
      const g = golden(fig(id).case);
      expect(fig(id).held.length, id).toBeGreaterThanOrEqual(3);
      for (const h of fig(id).held) {
        const row = g.get(h.golden.join(" "));
        expect(row, `${id}: ${h.golden.join(" ")} is not in the golden file -- ${REMEDY}`).toBeDefined();
        expect(withinGolden(h.value, row!), `${id}: ${h.golden.join(" ")} = ${h.value}, golden ${row![0]} -- ${REMEDY}`).toBe(true);
      }
    }
  });

  it("drying: the solid curve starts, ends and breaks where the golden file says", () => {
    const f = fig("drying"), a = f.curves[0]!, b = f.curves[1]!;
    expect(a.y[0]).toBeCloseTo(heldValue(f, "kpi dryer X_initial"), 8);
    expect(a.y.at(-1)).toBeCloseTo(heldValue(f, "kpi dryer X_final"), 8);
    expect(a.x.at(-1)).toBe(heldValue(f, "kpi dryer t_end"));
    expect(f.marks).toEqual([{ x: heldValue(f, "kpi dryer t_critical"), y: heldValue(f, "kpi dryer X_critical") }]);
    // The dot is on the curve: the two rows around its time hold its height between them.
    const i = a.x.findIndex((t) => t > f.marks[0]!.x);
    expect(a.y[i - 1]!).toBeGreaterThanOrEqual(f.marks[0]!.y);
    expect(a.y[i]!).toBeLessThanOrEqual(f.marks[0]!.y);
    // "dries slower and stops higher": never below the solid curve, and above it at the end.
    expect(b.x).toEqual(a.x);
    b.y.forEach((v, k) => expect(v, `row ${k}`).toBeGreaterThanOrEqual(a.y[k]! - 1e-12));
    expect(b.y.at(-1)!).toBeGreaterThan(a.y.at(-1)! * 1.2);
    // "constant rate": before the dot the solid curve is a straight line.
    const slope = (k: number): number => (a.y[k + 1]! - a.y[k]!) / (a.x[k + 1]! - a.x[k]!);
    for (let k = 1; k < i - 1; k++) expect(slope(k) / slope(0), `row ${k}`).toBeCloseTo(1, 6);
  });

  it("pressure-and-flow: the two curves pass through the golden point and cross where the caption says", () => {
    const f = fig("pressure-and-flow"), pump = f.curves[0]!, line = f.curves[1]!;
    const flow = heldValue(f, "stream feed F");
    const i = pump.x.findIndex((v) => Math.abs(v - flow) < 1e-9);
    expect(i, "the sweep has a row at the golden flow").toBeGreaterThan(0);
    // The sweep's file prints six digits.
    expect(pump.y[i]! / heldValue(f, "kpi pump01 dP")).toBeCloseTo(1, 4);
    expect(line.y[i]! / heldValue(f, "kpi P1 deltaP")).toBeCloseTo(1, 4);
    expect([pump.yFactor, line.yFactor, f.y.unit]).toEqual([1e-3, 1e-3, "kPa"]);
    // Falling and rising, one crossing, between the two rows the caption names.
    for (let k = 1; k < pump.x.length; k++) {
      expect(pump.y[k]!).toBeLessThan(pump.y[k - 1]!);
      expect(line.y[k]!).toBeGreaterThan(line.y[k - 1]!);
    }
    const sign = pump.y.map((v, k) => Math.sign(v - line.y[k]!));
    const cross = sign.flatMap((s, k) => (k > 0 && s !== sign[k - 1] ? [k] : []));
    expect(cross.length).toBe(1);
    const [lo, hi] = [pump.x[cross[0]! - 1]!, pump.x[cross[0]!]!];
    expect(f.caption).toContain(`between ${lo} and ${hi.toFixed(1)} kmol/s`);
    // At the golden flow the pump gives less than the line asks for: the crossing is below it.
    expect(heldValue(f, "kpi pump01 dP")).toBeLessThan(heldValue(f, "kpi P1 deltaP"));
    expect(hi).toBeLessThanOrEqual(flow);
    // The crossing is not marked, because the run does not print it.
    expect(f.marks).toEqual([]);
  });

  it("energy-integration: the cold curve is moved by the cooling target, and the targets and the pinch follow", () => {
    const f = fig("energy-integration"), hot = f.curves[0]!, cold = f.curves[1]!;
    expect([hot.class, cold.class]).toEqual(["fig-b", "fig-a"]);
    expect(hot.xShift).toBe(0);
    expect(cold.xShift).toBe(heldValue(f, "kpi pinch Q_C_min_kW"));
    expect(hot.x[0]).toBe(0);
    expect(cold.x[0]).toBe(0);
    expect(cold.x.at(-1)! + cold.xShift - hot.x.at(-1)!).toBeCloseTo(heldValue(f, "kpi pinch Q_H_min_kW"), 6);
    const tHot = heldValue(f, "kpi pinch T_pinch_hot_K"), tCold = heldValue(f, "kpi pinch T_pinch_cold_K");
    expect(tHot - tCold).toBeCloseTo(heldValue(f, "kpi pinch dTmin_K"), 9);
    expect(f.marks.map((m) => m.y)).toEqual([tHot, tCold]);
    expect(f.guides).toEqual([{ x1: f.marks[0]!.x, y1: tCold, x2: f.marks[0]!.x, y2: tHot }]);
    // Both dots are ON their curves: the temperature of each curve at the pinch's heat.
    const at = (c: typeof hot, h: number): number => {
      const xs = c.x.map((v) => v + c.xShift), k = xs.findIndex((v) => v >= h);
      return k === 0 ? c.y[0]! : c.y[k - 1]! + (c.y[k]! - c.y[k - 1]!) * (h - xs[k - 1]!) / (xs[k]! - xs[k - 1]!);
    };
    expect(at(hot, f.marks[0]!.x)).toBeCloseTo(tHot, 6);
    expect(at(cold, f.marks[0]!.x)).toBeCloseTo(tCold, 6);
    // The caption says that the page slides the cold curve, and by how much.
    expect(f.caption).toContain("The page slides the cold curve to the right");
    expect(f.caption).toContain(`by the ${cold.xShift} kW that the run prints`);
    expect(f.caption).toContain(`${heldValue(f, "kpi pinch dTmin_K")} K apart`);
    // The page does slide it: the chapter adds the run's offset to the cold curve.
    expect(read("gui/src/ui/methods/PinchCompositeTool.tsx")).toContain("H_kW: p.H_kW + offset");
  });

  it("adsorption: the two lines are the golden times, and the curve crosses 5 % and 95 % between the rows around them", () => {
    const f = fig("adsorption"), c = f.curves[0]!;
    const feed = (f as unknown as { feed: { y_CO2: number } }).feed.y_CO2;
    expect(f.y.max).toBe(feed);
    const t5 = heldValue(f, "kpi bed t_breakthrough_5pct_CO2"), t95 = heldValue(f, "kpi bed t_breakthrough_95pct_CO2");
    expect(f.guides.map((g) => [g.x1, g.x2])).toEqual([[t5, t5], [t95, t95]]);
    expect(c.x.at(-1)).toBe(heldValue(f, "kpi bed t_end"));
    expect(c.y.at(-1)! / feed).toBeCloseTo(heldValue(f, "kpi bed c_out_over_cin_final_CO2"), 6);
    for (const [level, t] of [[0.05, t5], [0.95, t95]] as const) {
      const k = c.y.findIndex((v) => v >= level * feed);
      expect(c.x[k - 1]!, `${level}`).toBeLessThanOrEqual(t);
      expect(c.x[k]!, `${level}`).toBeGreaterThanOrEqual(t);
    }
    // "none for a long time": nothing above a thousandth of the feed in the first half of the run.
    c.x.forEach((t, k) => { if (t <= c.x.at(-1)! / 2) expect(c.y[k]!).toBeLessThan(1e-3 * feed); });
    expect(f.changed.join(" ")).toMatch(/writeInterval 100 s -> \d+ s/);
  });
});

describe("where the figures are shown", () => {
  const html = (node: string): string =>
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(EduToolsHome, { initialNode: node })));
  const shownOn = (page: string): string[] =>
    [...page.matchAll(/data-method-family-figure="([^"]+)"/g)].map((m) => m[1]!);

  it("the artifact carries the same drawing for these families and for no other", () => {
    const doc = JSON.parse(read("generated/methodTools.json")) as {
      families: { id: string; figure?: { svg: string; caption: string; case: string; engineCommit: string; x: unknown; y: unknown } }[] };
    expect(doc.families.filter((f) => f.figure).map((f) => f.id).sort(), REMEDY).toEqual([...ids].sort());
    for (const f of doc.families.filter((x) => x.figure)) {
      const r = fig(f.id);
      expect(f.figure, `${f.id} -- ${REMEDY}`).toEqual({
        caption: r.caption, x: r.x, y: r.y, case: r.case, binary: r.binary,
        engineCommit: FAMILY_FIGURES.engineCommit, svg: r.svg });
    }
  });

  it("a branch page prints the figure on each family that has one, and on no other", () => {
    const page = html("separations");
    expect(shownOn(page).sort()).toEqual(["adsorption", "drying"]);
    for (const id of ["adsorption", "drying"]) {
      const at = page.indexOf(`data-method-family-figure="${id}"`);
      const section = page.lastIndexOf("data-method-family=", at);
      expect(page.slice(section, section + 40)).toContain(`data-method-family="${id}"`);
      expect(page).toContain(fig(id).svg);
    }
    expect(page).toContain('data-method-family="distillation"');
    expect(shownOn(html("thermodynamics"))).toEqual([]);
  });

  it("a family opened as a node prints its figure once, with the axes and the run in words", () => {
    for (const id of ids) {
      const page = html(id);
      expect(shownOn(page), id).toEqual([id]);
      expect(page).toContain(`Across: ${axisWords(fig(id).x)}. Up: ${axisWords(fig(id).y)}.`);
      expect(page).toContain(fig(id).case.split("/").pop()!);
      expect(page).toContain(FAMILY_FIGURES.engineCommit);
    }
    expect(axisWords(fig("drying").x)).toBe("time, 0 to 3000 s");
    expect(axisWords(fig("pressure-and-flow").y)).toBe("pressure, 0 to 200 kPa");
    expect(axisWords(fig("adsorption").y)).toBe("mole fraction of carbon dioxide at the outlet, 0 to 0.15");
  });

  it("the page's style sheet colors the classes from theme tokens, with a second channel", () => {
    const css = read("gui/src/theme-overrides.css");
    const rule = (sel: string): string => new RegExp(`${sel.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";
    expect(rule(".fam-fig .fig-a")).toContain("var(--choupo-plot-1)");
    expect(rule(".fam-fig .fig-b")).toContain("var(--choupo-plot-5)");
    expect(rule(".fam-fig .fig-b")).toContain("stroke-dasharray");
    const block = css.slice(css.indexOf(".choupo-fam-figure {"), css.indexOf(".fam-fig .fig-mark"));
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
