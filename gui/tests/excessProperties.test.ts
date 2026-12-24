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
  excessProperties -- the chapter `excess-properties` (BACKLOG C1050, part 1).
  Defects it would catch: a tangent whose ends are not the logarithms of the
  engine's coefficients; a sign lost between hE, sE and gE; a headline number
  that moved away from the recorded rows; the omission line of the mixer gone
  from the run while the page still quotes it; a section of the ledger
  that shows a row before the section that finds it.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { MIXING } from "../src/ui/methods/calorimetryFacts.js";
import { CURRICULUM_TREE, isChapterRef, isTreeNode, type TreeNode } from "../src/ui/methods/curriculumTree.js";
import {
  AT_50, AT_75, BOILING, BUBBLE_ONLY, BY_X, COOL, CP_E, CP_E_MEASURED, CP_IDEAL, CURVE, DILUTE, G_IDEAL, G_MIX, HEATS, IDEAL_MIXER, IN_USE, LEDGER, MEASURED_V, MIXER_CASE, NRTL_MIXER,
  PREHEAT, R, RECORDED_SLOPE, RISE, RISE_MEASURED, STATE, STEP_CHECK, S_E, S_IDEAL, T_SE, T_ZERO, V_IDEAL, V_MIX, X_KNOB, f, rowAt, tangent, tsE,
} from "../src/ui/methods/excessPropertiesFacts.js";
import { FIGURE_IDS, TangentFigure } from "../src/ui/methods/excessPropertiesFigures.js";
import { EXC_ENGINE_SOURCES, EXC_STEPS } from "../src/ui/methods/excessPropertiesLesson.js";
import { EXC_QUIZ } from "../src/ui/methods/excessPropertiesQuiz.js";
import ExcessPropertiesTool from "../src/ui/methods/ExcessPropertiesTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const near = (a: number, b: number, tol: number): void => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(tol);
const page = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(ExcessPropertiesTool)));

describe("one function, its slopes", () => {
  it("gE is RT sum x ln gamma on every row, and hE - T sE", () => {
    for (const r of [STATE, AT_50, AT_75, ...BY_X]) {
      near(r.gE, R * r.T * (r.x * Math.log(r.gamma1) + (1 - r.x) * Math.log(r.gamma2)), 0.02);
      near(r.gE, r.hE - tsE(r), 1e-9);
    }
    near(S_E * STATE.T, T_SE, 1e-9);
  });
  it("the ends of the tangent are ln gamma at every composition, and its slope at the state is the recorded one", () => {
    for (const r of BY_X) { const t = tangent(r); near(t.atEthanol, Math.log(r.gamma1), 1e-5); near(t.atWater, Math.log(r.gamma2), 1e-5); }
    near(tangent(STATE).slope, RECORDED_SLOPE, 1e-4);
  });
  it("the slope of gE/T in 1/T over the curve is hE, the slope of gE in T is -sE", () => {
    for (let i = 1; i < CURVE.length - 1; i++) {
      const a = CURVE[i - 1]!, r = CURVE[i]!, b = CURVE[i + 1]!;
      near((b.gE / b.T - a.gE / a.T) / (1 / b.T - 1 / a.T), r.hE, 8);
      near((b.gE - a.gE) / (b.T - a.T), -tsE(r) / r.T, 0.05);
    }
  });
  it("the recorder's step in temperature is small enough", () => { expect(STEP_CHECK.halved).toBeLessThan(STEP_CHECK.step); expect(Math.abs(STEP_CHECK.hE)).toBeLessThan(0.1); });
  it("the drawing puts the two heights where the coefficients are, over the whole range of the control", () => {
    for (const r of BY_X.filter((q) => q.x >= X_KNOB.min - 1e-9 && q.x <= X_KNOB.max + 1e-9)) {
      const svg = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TangentFigure, { row: r })));
      const ends = [...svg.matchAll(/data-value="([^"]+)"/g)].map((m) => Number(m[1]));
      near(ends[0]!, Math.log(r.gamma2), 1e-5); near(ends[1]!, Math.log(r.gamma1), 1e-5);
      for (const e of ends) { expect(e).toBeGreaterThan(0); expect(e).toBeLessThan(0.8); }
    }
  });
});

describe("headline numbers", () => {
  it("are the recorded rows", () => {
    near(STATE.gamma1, 1.307, 5e-4); near(STATE.gamma2, 1.3645, 5e-4); near(STATE.gE, 717.0, 0.1); near(STATE.hE, -425.7, 0.1); near(T_SE, -1142.7, 0.2); near(S_E, -3.83, 0.005);
    near(G_IDEAL, -1718.3, 0.1); near(G_MIX, -1001.2, 0.1); near(CP_E, 13.9, 0.05); near(CP_E_MEASURED, 11.32, 0.01); near(CP_IDEAL, 93.7, 0.05);
    near(BOILING.nrtl, 353.0, 0.05); near(BOILING.ideal, 359.9, 0.05); near(T_ZERO - 273.15, 56, 0.6); near(V_MIX, V_IDEAL, 1e-3); near(MEASURED_V.vE, -1.07, 0.01); near(MEASURED_V.x, 0.5, 0.002);
  });
  it("the measured heats are those of the calorimetry chapter, and their shares of gE at the two ends are 155 % and 33 %", () => {
    expect(HEATS.map((h) => h.measured)).toEqual(MIXING.map((m) => m.measured));
    expect(HEATS.map((h) => f(100 * h.share, 0))).toEqual(["155", "114", "101", "60", "33"]);
    for (const h of HEATS) expect(Math.abs(h.hE - h.measured)).toBeLessThan(36);
  });
  it("the two fits are the numbers in the header of the pair record, and the engine's heat is that of the fit in use", () => {
    const rec = readFileSync(join(ROOT, "data/standards/parameters/NRTL/ethanol-water.dat"), "utf8");
    expect(rec).toContain("298"); expect(rec).toContain("0.317"); expect(rec).toContain("0.353");
    near(STATE.hE, IN_USE.hE, 0.5); expect(BUBBLE_ONLY.meanError).toBeLessThan(IN_USE.meanError); expect(Math.sign(BUBBLE_ONLY.hE)).toBe(-Math.sign(COOL.measured));
    expect(rowAt(DILUTE.x).hE - DILUTE.hE).toBeGreaterThan(200);
  });
  it("the mixer returns the temperature of its feeds and says why; its entropy is ideal mixing less gE/T", () => {
    expect(existsSync(join(ROOT, "tutorials", MIXER_CASE))).toBe(true);
    for (const m of [IDEAL_MIXER, NRTL_MIXER]) near(m.T_out, STATE.T, 0.005);
    expect(NRTL_MIXER.line).toContain("H^E: omitted");
    near(IDEAL_MIXER.sGen, S_IDEAL, 1e-3); near(NRTL_MIXER.sGen, S_IDEAL - STATE.gE / STATE.T, 1e-3);
    near(RISE, 4.0, 0.05); near(RISE_MEASURED, 3.7, 0.05);
  });
  it("Problem 2: the second set with a margin of 10 % stays below the first", () => { expect(1.1 * PREHEAT.other).toBeLessThan(PREHEAT.inUse); });
});

describe("the page", () => {
  const html = page();
  it("holds seven figures, eight examples, four problems with solutions, seven questions", () => {
    for (const id of FIGURE_IDS) expect(html, id).toContain(`data-figure="${id}"`);
    expect(FIGURE_IDS.length).toBe(7);
    for (let i = 1; i <= 8; i++) expect(html).toContain(`Example ${i}. `);
    expect((html.match(/data-problem="/g) ?? []).length).toBe(4); expect((html.match(/Worked solution/g) ?? []).length).toBe(4);
    expect(EXC_QUIZ.length).toBe(7); expect(EXC_STEPS.length).toBe(8);
  });
  it("the ledger grows by one row per section and is whole in the last", () => {
    for (let n = 1; n <= 6; n++) {
      const part = html.split(`data-ledger="${n}"`)[1]!.split("</table>")[0]!;
      expect((part.match(/data-known="true"/g) ?? []).length).toBe(n); expect((part.match(/data-known="false"/g) ?? []).length).toBe(6 - n);
    }
    expect(LEDGER.map((r) => r.section)).toEqual([1, 2, 3, 4, 5, 6]);
    const full = html.split('data-table="ledger-model"')[1]!.split("</table>")[0]!;
    for (const r of LEDGER) expect(full).toContain(r.name);
  });
  it("the answers of the quiz follow the numbers", () => {
    const q = (id: string): string => { const x = EXC_QUIZ.find((e) => e.id === id)!; return x.options[x.correct]!; };
    expect(STATE.gE > 0 && STATE.hE < 0).toBe(true); expect(q("exc-sign")).toBe("the heat may have either sign");
    expect(-S_E).toBeGreaterThan(0); expect(q("exc-slope")).toBe("minus the excess entropy");
    expect(q("exc-temperature")).toBe(`about ${f(100 * HEATS[4]!.share, 0)} %`);
    expect(q("exc-entropy")).toContain("nothing"); expect(q("exc-volume")).toContain("silent"); expect(q("exc-fit")).toContain("never tested"); expect(q("exc-part")).toBe("the excess part alone");
  });
  it("stands after the local-composition chapter, live, with its Theory Guide section and its engine lines", () => {
    const nodes: TreeNode[] = []; const walk = (n: TreeNode): void => { nodes.push(n); for (const c of n.children) if (isTreeNode(c)) walk(c); };
    walk(CURRICULUM_TREE);
    const chapters = nodes.find((n) => n.id === "mixtures")!.children.filter(isChapterRef).map((c) => c.tool as string);
    expect(chapters.indexOf("excess-properties")).toBe(chapters.indexOf("local-composition") + 1);
    const tool = METHOD_TOOLS.find((m) => m.id === "excess-properties")!;
    expect(tool.status).toBe("live"); expect(readFileSync(join(ROOT, "docs/theoryGuide.tex"), "utf8")).toContain(`\\label{${tool.theory}}`);
    for (const s of Object.values(EXC_ENGINE_SOURCES)) expect(readFileSync(join(ROOT, s.file), "utf8").split("\n")[s.line - 1]).toContain(s.contains);
  });
});
