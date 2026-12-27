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
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { anchorRowsOf, collectAnchorRows } from "../scripts/anchorRowsPlugin.js";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import {
  ANCHOR_SOURCE, deviationOf, meanAbsDeviation, measuredColumns, measuredComparison, pointsCsv, publishedValue,
  quantitiesOf, wantsLog,
} from "../src/case/measuredComparison.js";
import { shapePostProcessing } from "../src/case/postProcessing.js";
import { reportSections } from "../src/case/reportSections.js";
import { parse, toJson } from "../src/dict/index.js";
import type { JsonDict } from "../src/dict/index.js";

//  C718: predicted against measured, from published rows and nothing else.
const TUT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "tutorials");
const dict = (c: string, f: string) => toJson(parse(
  readFileSync(join(TUT, c, "system", f), "utf8"), { sourceName: f })) as JsonDict;
const run = (r: Partial<RunResult>): RunResult => ({ status: "done", streams: [], ...r } as unknown as RunResult);

//  RECORDED from the engine's run of props/curation/curate03_thermoml_fixture_bubble:
//  the two views of the fit and the diagnostics it prints beside them.
const CASE = "props/curation/curate03_thermoml_fixture_bubble";
const OP = "thermoml_fixture_bubble";
const PARITY = `series,x,y,yError
points,361.95,361.971031463,
points,359.95,359.806821223,
points,358.05,358.293143684,
points,357.3,357.432203343,
points,356.2,355.869694377,
points,354.5,354.2984543,
points,351.85,352.499129438,
heldOut,356.85,356.644707448,
heldOut,355.3,355.095704997,
heldOut,353.3,353.443393331,
`;
const RESIDUALS = `series,x,y,yError
residual,0.05,0.0210314631357,
residual,0.1,-0.14317877712,
residual,0.2,0.24314368432,
residual,0.3,0.132203342775,
residual,0.5,-0.33030562336,
residual,0.7,-0.201545699711,
residual,0.9,0.649129438234,
heldOutResidual,0.4,-0.205292552178,
heldOutResidual,0.6,-0.204295003489,
heldOutResidual,0.8,0.143393331206,
`;
const view = (type: string, xl: string, xu: string, series: string[]) => ({
  kind: "plot", op: OP, origin: "default", type, name: type, title: type, file: `postProcessing/${OP}/${type}.csv`,
  xAxis: { label: xl, unit: xu, scale: "linear" }, yAxis: { label: "model", unit: "K", scale: "linear" },
  series: series.map((name) => ({ name, label: name, role: "computed", x: { unit: xu }, y: { unit: "K" }, points: 1 })),
});
const recorded = () => run({
  operationResults: [{ name: OP, type: "fitParameters",
    diagnostics: { bubble_aad_fit: 0.245791146951, bubble_aad_heldout: 0.184326962291 } }],
  csvFiles: { [`postProcessing/${OP}/parity.csv`]: PARITY, [`postProcessing/${OP}/residuals.csv`]: RESIDUALS },
  postProcessing: shapePostProcessing({ items: [
    view("parity", "measured", "K", ["points", "heldOut"]),
    view("residuals", "x_1", "-", ["residual", "heldOutResidual"])] }),
} as Partial<RunResult>);

describe("a fit's points", () => {
  const c = measuredComparison(recorded(), { propsDict: dict(CASE, "propsDict") })!;

  it("carry their explanatory variable, their data set and whether the fit saw them", () => {
    expect(c.points).toHaveLength(10);
    expect(c.points.filter((p) => p.heldOut)).toHaveLength(3);
    expect(c.points[0]).toMatchObject({ measured: 361.95, x: 0.05, xLabel: "x_1", unit: "K", by: OP });
    expect(new Set(c.points.map((p) => p.source)).size).toBe(2);
    expect(c.points.filter((p) => p.heldOut).every((p) => p.source.endsWith("(held out)"))).toBe(true);
  });

  it("show the engine's statistic, and it is the mean a hand takes of the same rows", () => {
    for (const heldOut of [false, true]) {
      const mean = c.means.find((m) => m.source.endsWith("(held out)") === heldOut)!;
      expect(mean).toMatchObject({ origin: "engine", unit: "K" });
      const rows = PARITY.trim().split("\n").slice(1).map((l) => l.split(","))
        .filter((r) => (r[0] === "heldOut") === heldOut);
      let sum = 0;
      for (const r of rows) sum += Math.abs(Number(r[2]) - Number(r[1]));
      expect(mean.value).toBeCloseTo(sum / rows.length, 9);
      expect(mean.n).toBe(rows.length);
    }
  });

  it("the same points in the operation's own file are not counted twice", () => {
    const r = recorded();
    r.csvFiles!["parity.csv"] = "x_1,P_Pa,T_exp,T_model,residual\n" + PARITY.trim().split("\n").slice(1)
      .map((l) => { const [, x, y] = l.split(","); return `0.1,101325,${x},${Number(y).toPrecision(6)},0`; }).join("\n");
    expect(measuredComparison(r, { propsDict: dict(CASE, "propsDict") })!.points).toHaveLength(10);
  });
});

describe("anchor rows", () => {
  it("only a sixth column `anchor` is one, and every shipped one is read", () => {
    expect(anchorRowsOf("# x y z 1 2 anchor\ndiag a P 5e2 2e-2 anchor\ndiag a T 300 1e-3\n")).toEqual([["diag", "a", "P", 500]]);
    const all = collectAnchorRows();
    expect(Object.values(all).flat().length).toBeGreaterThanOrEqual(400);
    expect(all["steady/power/rankine05_condensing_cycle"]!.length).toBeGreaterThan(0);
  });

  it("stand beside the run's value of the same name, whatever kind it is", () => {
    const r = run({
      kpis: { U: { deltaP: 110 } },
      operationResults: [{ name: "op", type: "speciate", diagnostics: { m_Na: 0.9 } }],
      streams: [{ name: "s", T: 301, P: 1e5, F: 1, composition: { water: 0.5 } }] as unknown as RunResult["streams"],
      csvFiles: { "sweep_results.csv": "tau,u.gain\n1,0.25\n2,0.125\n" },
    });
    const rows = [["kpi", "U", "deltaP", 100], ["diag", "op", "m_Na", 1], ["stream", "s", "T", 300],
      ["stream", "s", "water", 0.4], ["csv", "sweep_results.csv", "1:u.gain", 0.1], ["kpi", "U", "gone", 1]] as const;
    expect(rows.map((x) => publishedValue(r, x))).toEqual([110, 0.9, 301, 0.5, 0.125, undefined]);
    const c = measuredComparison(r, { anchors: rows })!;
    expect(c.points).toHaveLength(5);
    expect(c.points.every((p) => p.source === ANCHOR_SOURCE)).toBe(true);
    expect(c.unmatched).toEqual(["U gone"]);
    expect(deviationOf(c.points[0]!)).toBeCloseTo(10, 12);           // per cent
    expect(deviationOf(c.points[2]!)).toBeCloseTo(1, 12);            // kelvin, not 0.33 %
  });
});

describe("the statistic", () => {
  const p = (measured: number, predicted: number) =>
    ({ quantity: "q", unit: "", model: "m", by: "o", source: "s", measured, predicted });
  it("is the mean of the absolute deviations, and a measured zero has none", () => {
    expect(meanAbsDeviation([p(100, 110), p(100, 80), p(0, 3)])).toEqual({ value: expect.closeTo(15, 12), n: 2 });
    expect(meanAbsDeviation([p(0, 3)])).toBeNull();
  });
  it("comes from the engine where the engine publishes it with no points", () => {
    const c = measuredComparison(run({ operationResults: [{ name: "g", type: "pitzerActivity",
      diagnostics: { gamma_AAD_pct: 0.11, gamma_nMeas: 8 } }] }))!;
    expect(c.points).toHaveLength(0);
    expect(c.means).toEqual([expect.objectContaining({ quantity: "gamma", value: 0.11, n: 8, unit: "%", origin: "engine" })]);
  });
  it("of a table with a published total is that total, once", () => {
    const c = measuredComparison(run({ operationResults: [{ name: "e", type: "enrtlMixedSolvent", diagnostics: { AAD_total_pct: 4.3 } }],
      csvFiles: { "e.csv": "wt,m,gamma_exp,gamma_calc,err_pct\n0,0.1,0.8,0.82,2.5\n20,0.2,0.7,0.71,1.4\n" } }))!;
    expect(c.points).toHaveLength(2);
    expect(c.means).toEqual([expect.objectContaining({ quantity: "gamma", value: 4.3, origin: "engine" })]);
  });
});

describe("the view is earned", () => {
  it("a run with nothing measured has none, and a case that has not run has none", () => {
    expect(measuredComparison(run({ kpis: { U: { Q_kW: 3 } }, csvFiles: { "t.csv": "x,y_model\n1,2\n" } }))).toBeNull();
    expect(measuredComparison({ ...recorded(), status: "error" } as RunResult)).toBeNull();
    expect(measuredComparison(undefined)).toBeNull();
    const facts = { equipment: false, sheets: false, layout: false, trains: false, columns: false, exchangers: false,
      economics: false, sensitivity: false, batchPlan: false };
    expect(reportSections(facts).some((s) => s.id === "comparison")).toBe(false);
    expect(reportSections({ ...facts, comparison: true }).some((s) => s.id === "comparison")).toBe(true);
  });
  it("reads a pair of columns, and picks a log scale only for a wide positive range", () => {
    expect(measuredColumns(["x", "T_exp", "T_model"])).toEqual({ measured: 1, model: 2, quantity: "T" });
    expect(measuredColumns(["x", "T_exp", "P_model"])).toBeNull();
    expect(wantsLog([1, 1000])).toBe(true);
    expect(wantsLog([1, 5])).toBe(false);
    expect(wantsLog([-1, 1000])).toBe(false);
  });
  it("downloads every point with its deviation", () => {
    const c = measuredComparison(recorded(), { propsDict: dict(CASE, "propsDict") })!;
    expect(pointsCsv(c.points).trim().split("\n")).toHaveLength(11);
    expect(quantitiesOf(c.points)[0]).toMatchObject({ n: 10 });
  });
});
