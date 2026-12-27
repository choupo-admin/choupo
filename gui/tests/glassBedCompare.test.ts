// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C705 A3: the time cursor, the comparison of two beds on one clock, the
 *  question asked first, and the three open problems of "The glass adsorption
 *  column".
 *
 *  HELD
 *    (a) the clock: a declared rate, clamped to the run, a still under reduced
 *        motion; the cursor reads the engine's interpolation, and the pen of the
 *        recorder stops at it;
 *    (b) ONE NUMBER, ONE VALUE: the breakthrough time (chart mark, readout, table,
 *        problem solution), the pressure drop (gauge, readout, table) and the
 *        loading (counter, cursor reading) all equal glassBed.ts on the
 *        fixtures of the engine's runs;
 *    (c) the pair: one scene of two columns, one clock; the state of the pair
 *        splits back into the two beds' states;
 *    (d) the problems: drawn with the solution apart from the statement, no
 *        multiple choice, and their numbers close on the fixtures (hand values
 *        from the KPIs, computed here independently of the page).
 */
import { describe, expect, it } from "vitest";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import {
  GLASS_BED_LENGTH_M, GLASS_BED_UNIT, chartMarks, compareBeds, fmtMillimetres, fmtPa, fmtPercent, fmtSeconds,
  instantAt, predictionAnswer, readGlassBed, runEnd_s, type PackingId,
} from "../src/case/glassBed.js";
import {
  PAIR_GAP_M, instrumentTexts, pairState, pairStateFromRuns, recorderCurve, stateFromRun, unpair,
} from "../src/ui/methods/glassBed3d/sceneParams.js";
import { PLAY_RATE, advanceCursor, playAllowed, CompareChart } from "../src/ui/methods/glassBedTime.js";
import { GLASS_ADSORBER_PROBLEMS, GLASS_ADSORBER_STEPS } from "../src/ui/methods/glassAdsorberLesson.js";
import { glassProblemSolutions, zoneProblemSolution } from "../src/ui/methods/glassBedProblems.js";
import { GlassAdsorberTool, GlassBedCompareTable } from "../src/ui/methods/GlassAdsorberTool.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";

const fx = (id: string) => JSON.parse(readFileSync(new URL(`./fixtures/c705_${id}.json`, import.meta.url), "utf-8"));
type ToolProps = { result?: RunResult | null; pair?: readonly (RunResult | null)[]; problemRuns?: readonly RunResult[] };
const Tool = GlassAdsorberTool as FC<ToolProps>;
const resOf = (id: PackingId): RunResult => {
  const f = fx(id);
  return { status: "done", log: "", convergence: [], streams: [], kpis: { [GLASS_BED_UNIT]: f.kpis }, trajectory: f.trajectory } as unknown as RunResult;
};
const runOf = (id: PackingId) => readGlassBed(resOf(id), id);
const html = (node: React.ReactElement) =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, node)));

describe("the clock", () => {
  it("advances at the declared rate and stops at the end of the run", () => {
    expect(PLAY_RATE).toBe(100);
    expect(advanceCursor(0, 1, 4260).cursor).toBe(100);
    const r = advanceCursor(4200, 1, 4260);
    expect(r).toEqual({ cursor: 4260, ended: true });
    expect(advanceCursor(10, -5, 4260).cursor).toBe(10);
  });
  it("reduced motion: no play, a still at the cursor", () => {
    expect(playAllowed(true)).toBe(false);
    expect(playAllowed(false)).toBe(true);
  });
  it("the scene reads the engine's interpolation at the cursor, and the pen stops there", () => {
    const run = runOf("beads13X_4mm");
    const t = run.instants[40]!.t_s + 0.37 * (run.instants[41]!.t_s - run.instants[40]!.t_s);
    const it = instantAt(run, t);
    const w = 0.37;
    expect(it.yOut).toBeCloseTo(run.instants[40]!.yOut * (1 - w) + run.instants[41]!.yOut * w, 12);
    expect(stateFromRun(run, t).yOut).toBe(it.yOut);
    const curve = recorderCurve(run, t);
    expect(curve.at(-1)![0]).toBe(t);
    expect(curve.at(-1)![1]).toBe(it.cOverCin);
    // at the end of the run the pen has drawn every engine instant
    expect(recorderCurve(run).length).toBe(run.instants.length);
  });
});

describe("one number, one value", () => {
  const pairs: Array<[PackingId, PackingId]> = [["beads13X_4mm", "beads13X_1mm"], ["beads13X_2mm", "granulesCarbon_2mm"]];
  for (const [ia, ib] of pairs) {
    it(`${ia} against ${ib}: breakthrough time, pressure drop and loading on every surface`, () => {
      const a = runOf(ia), b = runOf(ib);
      const rows = compareBeds(a, b);
      const row = (id: string) => rows.find((r) => r.id === id)!;
      for (const [w, run, f] of [["a", a, fx(ia)], ["b", b, fx(ib)]] as const) {
        const t5 = f.kpis.t_breakthrough_5pct_CO2 as number;
        const dP = f.kpis.deltaP_first_to_out_Pa as number;
        // breakthrough time: the KPI, the readout, the chart mark, the table
        expect(run.readout.tBreakthrough_s).toBe(t5);
        expect(chartMarks(run)[0]!.t_s).toBe(t5);
        expect(row("tBreakthrough")[w]).toBe(t5);
        expect(row("tBreakthrough").shown[w]).toBe(fmtSeconds(t5));
        // pressure drop: the KPI, the readout, the gauge, the table
        expect(run.readout.pressureDrop_Pa).toBe(dP);
        expect(instrumentTexts(stateFromRun(run)).dP).toBe(fmtPa(dP));
        expect(instrumentTexts(stateFromRun(run, 100)).dP).toBe(fmtPa(dP));
        expect(row("pressureDrop").shown[w]).toBe(fmtPa(dP));
        // loading: the counter equals the loading of the engine's mean loading over the loading in equilibrium with the feed
        const tEnd = runEnd_s(run);
        expect(instrumentTexts(stateFromRun(run, tEnd)).loaded).toBe(fmtPercent(instantAt(run, tEnd).loadedFraction));
        const qbar = f.trajectory.vars[`${GLASS_BED_UNIT}.qbar_CO2`].at(-1) as number;
        expect(instantAt(run, tEnd).loadedFraction).toBeCloseTo(qbar / run.readout.qFeed_mol_kg, 12);
      }
      expect(row("pressureDrop").ratio).toBe(b.readout.pressureDrop_Pa / a.readout.pressureDrop_Pa);
    });
  }
  it("the rendered table and chart print the values of glassBed.ts", () => {
    const a = runOf("beads13X_4mm"), b = runOf("beads13X_1mm");
    const t = html(createElement(GlassBedCompareTable, { a, b, busy: false }));
    expect(t).toContain(fmtSeconds(a.readout.tBreakthrough_s));
    expect(t).toContain(fmtSeconds(b.readout.tBreakthrough_s));
    expect(t).toContain(fmtPa(a.readout.pressureDrop_Pa));
    expect(t).toContain(fmtPa(b.readout.pressureDrop_Pa));
    expect(t).toContain((b.readout.pressureDrop_Pa / a.readout.pressureDrop_Pa).toFixed(3));
    const c = html(createElement(CompareChart, { a, b, labelA: "A", labelB: "B", cursor: 1000 }));
    expect(c).toContain(`data-t5-a="${a.readout.tBreakthrough_s}"`);
    expect(c).toContain(`data-t5-b="${b.readout.tBreakthrough_s}"`);
  });
});

describe("the pair in one scene", () => {
  it("one clock: both beds are read at the same cursor, and the state splits back", () => {
    const a = runOf("beads13X_4mm"), b = runOf("beads13X_1mm");
    const s = pairStateFromRuns(a, b, 2700);
    expect(s["a_t_s"]).toBe(2700);
    expect(s["b_t_s"]).toBe(2700);
    expect(unpair(s, "a")).toEqual(stateFromRun(a, 2700));
    expect(unpair(s, "b")).toEqual(stateFromRun(b, 2700));
    expect(Object.keys(pairState(stateFromRun(a), stateFromRun(b))).length).toBe(2 * Object.keys(stateFromRun(a)).length);
    expect(PAIR_GAP_M).toBeGreaterThan(0.55);   // the second column clears the first's rotameter
  });
  it("the question asked first is answered by the run", () => {
    const a = runOf("beads13X_4mm"), b = runOf("beads13X_1mm");
    expect(predictionAnswer(a, b)).toEqual({ firstToBreak: "a", morePressure: "b" });
    expect(predictionAnswer(b, a)).toEqual({ firstToBreak: "b", morePressure: "a" });
  });
});

describe("the tool page", () => {
  const pair = [resOf("beads13X_4mm"), resOf("beads13X_1mm")] as const;
  const problemRuns = [resOf("beads13X_4mm"), resOf("beads13X_1mm"), resOf("powder13X")] as const;
  const page = () => html(createElement(Tool, { result: resOf("beads13X_4mm"), pair, problemRuns }));
  it("asks before it runs and draws the table, the chart and the time bar", () => {
    const h = page();
    expect(h).toContain("data-testid=\"predict-first\"");
    expect(h).toContain("which bed breaks through first, and which costs more pressure?");
    expect(h).toContain("data-testid=\"compare-table\"");
    expect(h).toContain("data-testid=\"compare-chart\"");
    expect(h).toContain("data-testid=\"time-bar\"");
    expect(h).toContain("1 s = 100 s");
    const noRun = html(createElement(Tool, { result: resOf("beads13X_4mm") }));
    expect(noRun).toContain("data-testid=\"predict-first\"");
    expect(noRun).not.toContain("data-testid=\"compare-table\"");
  });
  it("the two new steps are in the lesson", () => {
    expect(GLASS_ADSORBER_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("the problems", () => {
  const h = html(createElement(Tool, {
    result: resOf("beads13X_4mm"), pair: [resOf("beads13X_4mm"), resOf("beads13X_1mm")],
    problemRuns: [resOf("beads13X_4mm"), resOf("beads13X_1mm"), resOf("powder13X")],
  }));
  it("are drawn open: statement and worked solution apart, no multiple choice", () => {
    expect(GLASS_ADSORBER_PROBLEMS.length).toBe(4);
    for (const p of GLASS_ADSORBER_PROBLEMS) {
      expect(h).toContain(`data-problem="${p.n}"`);
      expect(p.statement.trim().length).toBeGreaterThan(80);
      expect(h.indexOf(`data-problem="${p.n}"`)).toBeLessThan(h.indexOf("data-problem-solution", h.indexOf(`data-problem="${p.n}"`)));
    }
    expect((h.match(/data-problem-solution/g) ?? []).length).toBe(4);
    expect(h).not.toContain("data-lesson-quiz");
    // the statements carry no engine result: none of the fixtures' times appears in them
    for (const p of GLASS_ADSORBER_PROBLEMS) expect(p.statement).not.toMatch(/\b2581\b|\b2791\b|\b3040\b|\b8672\b/);
  });
  it("their numbers close on the fixtures (hand values from the KPIs)", () => {
    const k = (id: string) => fx(id).kpis as Record<string, number>;
    const k4 = k("beads13X_4mm"), k1 = k("beads13X_1mm"), kp = k("powder13X");
    const sol = glassProblemSolutions({ b4: runOf("beads13X_4mm"), b1: runOf("beads13X_1mm"), powder: runOf("powder13X") });
    const L = GLASS_BED_LENGTH_M;
    const t5a = k4.t_breakthrough_5pct_CO2!, t5b = k1.t_breakthrough_5pct_CO2!, tst = k4.t_stoichiometric_CO2!;
    // problem 1: the finer bed breaks through later (ratio), costs more pressure, same capacity
    expect(t5b).toBeGreaterThan(t5a);
    expect(sol[1]!.lines[0]).toContain(`${(t5b / t5a).toFixed(3)}`);
    expect(sol[1]!.lines[0]).toContain("First to break through: the 4 mm bed");
    expect(sol[1]!.lines[1]).toContain(`${(k1.deltaP_first_to_out_Pa! / k4.deltaP_first_to_out_Pa!).toFixed(1)}`);
    expect(sol[1]!.lines[1]).toContain("Costs more pressure: the 1 mm bed");
    expect(k1.t_stoichiometric_CO2).toBe(tst);
    expect(sol[1]!.lines[2]).toContain("the same");
    // problem 2: capacity used and LUB, by hand
    const lubA = L * (1 - t5a / tst), lubB = L * (1 - t5b / tst);
    expect(sol[2]!.lines[0]).toContain(fmtPercent(t5a / tst));
    expect(sol[2]!.lines[1]).toContain(fmtMillimetres(lubA));
    expect(sol[2]!.lines[1]).toContain(fmtMillimetres(lubB));
    expect(sol[2]!.lines[2]).toContain(`${(1000 * (lubA - lubB)).toFixed(1)} mm`);
    // problem 3: the powder, the drop per metre and as a fraction of the outlet pressure
    expect(sol[3]!.lines[1]).toContain(fmtPa(kp.deltaP_first_to_out_Pa!));
    expect(sol[3]!.lines[1]).toContain(fmtPa(kp.deltaP_first_to_out_Pa! / L));
    expect(sol[3]!.lines[2]).toContain(fmtPercent(kp.deltaP_first_to_out_Pa! / kp.P_out_boundary_Pa!));
    expect(kp.deltaP_first_to_out_Pa).toBeGreaterThan(8000);   // the design's 8.7 kPa in 0.5 m
    expect(sol[3]!.lines[3]).toContain(`${(kp.deltaP_first_to_out_Pa! / k4.deltaP_first_to_out_Pa!).toFixed(1)} times`);
    // problem 4 needs no run of the page: recorded rows (their hand values are in glassBedProfile.test.ts)
    for (const l of zoneProblemSolution().lines) expect(h).toContain(l.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
    // the rendered page prints the same strings
    for (const n of [1, 2, 3]) for (const l of sol[n]!.lines) expect(h).toContain(l.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
  });
});
