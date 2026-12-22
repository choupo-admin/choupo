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
  C1023: the glass column at total reflux.

  The fixtures are REAL native runs of steady/distillation/
  totalReflux03_glass_pilot (boil-up 1.7 and 2.6 kmol/h).  What each check
  would catch: a feed, a product or a distillate line drawn in a column that
  has none; the two flows of a cut unequal; the efficiency table showing a
  number that the end compositions do not give; a control that writes a state
  outside the range the case measured, or a composition that does not sum to 1.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement, type FC } from "react";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { columnScene3d, componentBalance, deriveTraffic, glassGeometry, readGlassColumn } from "../src/case/glassColumn.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { TOTAL_CASE_KNOBS, TOTAL_KNOBS, totalKnobsFromValues, totalOverrides } from "../src/ui/methods/glassColumnKnobs.js";
import { addRun, GLASS_CASES, GlassColumnTool, totalRefluxGrips, totalRunRow, type GlassCase } from "../src/ui/methods/GlassColumnTool.js";
import { columnLayout, flowLabels, layoutKey, pickCard, stateFromScene } from "../src/ui/methods/glassColumn3d/sceneParams.js";
import { flowArrows } from "../src/ui/methods/glassColumn3d/arrows.js";

const C = GLASS_CASES.totalReflux;
const dict = readFileSync(new URL(`../../tutorials/${C.witness}/system/flowsheetDict`, import.meta.url), "utf-8");
function run(f: string): RunResult {
  const fx = JSON.parse(readFileSync(new URL(`fixtures/${f}`, import.meta.url), "utf-8"));
  return {
    status: "done", log: "", convergence: [], kpis: { [C.unit]: fx.kpis }, streams: [],
    profiles: [{ unit: C.unit, xAxis: "stage", columns: fx.profile.columns, markers: {} }], columnParts: { [C.unit]: fx.columnParts },
  } as unknown as RunResult;
}
const BASE = run("c1023_totalReflux_pilot.json"), HOT = run("c1023_totalReflux_pilot_V2p6.json");
const col = readGlassColumn(BASE)!, hot = readGlassColumn(HOT)!;
const scalar = (t: string, key: string): number => Number(new RegExp(`\\b${key}\\s+([0-9.]+)\\s*(?:kmol/h)?\\s*;`).exec(t)![1]);
const page = (r: RunResult, initial: GlassCase = "totalReflux"): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(GlassColumnTool as FC<{ result?: RunResult | null; initial?: GlassCase }>, { result: r, initial })));

describe("the run read as a glass column", () => {
  it("has no feed and no product, and the same flow up and down on every cut", () => {
    expect([col.D, col.B, col.F, col.feedStage]).toEqual([0, 0, 0, 0]);
    expect(col.stages.some((s) => s.isFeed)).toBe(false);
    expect(componentBalance(col)).toBeNull();
    const t = deriveTraffic(col);
    if (t.refused !== undefined) throw new Error(t.refused);
    for (let j = 0; j < col.N - 1; j++) {
      expect(t.L[j]).toBe(t.V[j + 1]);
      //  what makes it total reflux, on the engine's own compositions: y below the plate = x on it
      expect(col.stages[j + 1]!.y["benzene"]!).toBeCloseTo(col.stages[j]!.x["benzene"]!, 9);
    }
    expect(t.L[col.N - 1]).toBe(0);
    expect(t.V[0]).toBeCloseTo(col.parts["reflux"]!.F_kmolh, 6);
  });
  it("the overall efficiency is Fenske's between the two liquids the table shows", () => {
    for (const c of [col, hot]) {
      const t = c.totalReflux!;
      expect(t.xTopPlate).toBeCloseTo(c.stages[0]!.x["benzene"]!, 9);
      expect(t.xBottomPlate).toBeCloseTo(c.stages[c.N - 2]!.x["benzene"]!, 9);
      const n = Math.log((t.xTopPlate / (1 - t.xTopPlate)) * ((1 - t.xBottomPlate) / t.xBottomPlate)) / Math.log(t.alpha);
      expect(t.theoretical).toBeCloseTo(n, 6);
      expect(t.Eo).toBeCloseTo(n / t.platesBetween, 6);
      expect(t.platesBetween).toBe(c.N - 2);
    }
  });
  it("more heat, less efficiency, nearer to flood", () => {
    const a = totalRunRow(col)!, b = totalRunRow(hot)!;
    expect(b.boilup).toBeGreaterThan(a.boilup);
    expect(b.Eo).toBeLessThan(a.Eo);
    expect(b.flood!).toBeGreaterThan(a.flood!);
    expect(b.flood!).toBeLessThan(1);
  });
});

describe("what is drawn", () => {
  const scene = columnScene3d(col, C.hyd), s = stateFromScene(scene);
  it("no label, arrow or number of a feed, a distillate or a bottoms", () => {
    expect(flowLabels(scene, s)).toMatchObject({ D: "", B: "", F: "" });
    expect(Object.values(s).every(Number.isFinite)).toBe(true);
    const arrows = flowArrows(columnLayout(scene), s, 0, s.F, 4);
    expect(arrows.filter((a) => a.kind === "feed").every((a) => a.width === 0)).toBe(true);
    expect(arrows.filter((a) => a.kind !== "feed").every((a) => a.width > 0)).toBe(true);
    expect(glassGeometry(col, { mode: "composition" }).arrows.map((a) => a.kind)).toEqual(["reflux", "boilup"]);
    expect(layoutKey(scene)).toContain("total");
  });
  it("the card of a plate carries its Murphree efficiency, the flask's does not", () => {
    const row = (j: number) => pickCard(scene, j)!.rows.find((r) => r.label === "Murphree efficiency");
    expect(row(1)).toMatchObject({ value: col.stages[0]!.EMV!.toFixed(3), origin: "engine" });
    expect(row(col.N)).toBeUndefined();
  });
});

describe("the controls", () => {
  it("start at the case's own state, and write it back unchanged as nothing", () => {
    expect(TOTAL_CASE_KNOBS).toEqual({ boilupRate: scalar(dict, "boilupRate"), nStages: scalar(dict, "nStages"), benzene: scalar(dict, "benzene") });
    expect(totalOverrides(totalKnobsFromValues({}))).toEqual([]);
  });
  it("a moved state rewrites the case, and the composition still sums to one", () => {
    let t = dict;
    for (const o of totalOverrides({ boilupRate: 2.3, nStages: 14, benzene: 0.32 })) t = applyDictOverride(t, o);
    expect([scalar(t, "boilupRate"), scalar(t, "nStages"), scalar(t, "benzene")]).toEqual([2.3, 14, 0.32]);
    expect(scalar(t, "benzene") + scalar(t, "toluene")).toBeCloseTo(1, 9);
    expect(t).toMatch(/boilupRate\s+2\.3 kmol\/h;/);
    expect(t).toMatch(/lightKey\s+benzene;/);
  });
  it("are clamped to the measured ranges, and a state outside them is refused", () => {
    expect(totalKnobsFromValues({ boilupRate: 9, nStages: 6.4, benzene: Number.NaN })).toEqual({ boilupRate: 2.6, nStages: 6, benzene: 0.1 });
    expect(() => totalOverrides({ ...TOTAL_CASE_KNOBS, boilupRate: 3 })).toThrow(/boilupRate/);
  });
  it("the two parts of the picture have the range of their knob", () => {
    for (const g of totalRefluxGrips()) {
      const k = TOTAL_KNOBS.find((q) => q.id === g.id)!;
      expect([g.min, g.max, g.step]).toEqual([k.min, k.max, k.step]);
    }
  });
});

describe("the page", () => {
  it("shows the efficiency under the picture and the run in the table, the same number", () => {
    const h = page(BASE), eo = col.totalReflux!.Eo.toFixed(3);
    expect(h).toContain('data-total-runs="1"');
    expect(h).toContain(`Overall efficiency <b>${eo}</b>`);
    expect(h.split(eo).length - 1).toBe(2);
    expect(h).not.toContain("Reflux ratio R");
  });
  it("with another column selected it offers the experiment instead of a number of it", () => {
    const h = page(BASE, "pilot");
    expect(h).toContain("Shut the distillate valve and run");
    expect(h).not.toContain("Overall efficiency <b>");
  });
  it("the table keeps twelve runs, each once, the latest last", () => {
    const r = totalRunRow(col)!;
    let rows = [r];
    for (let i = 0; i < 14; i++) rows = addRun(rows, { ...r, key: `k${i}` });
    rows = addRun(rows, { ...r, key: "k5" });
    expect(rows.length).toBe(12);
    expect(rows.at(-1)!.key).toBe("k5");
    expect(new Set(rows.map((q) => q.key)).size).toBe(12);
  });
});
