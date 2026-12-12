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
  glassColumn (C672 S2 + S3): the reading of a run into the figure's model
  object, and the figure drawn from it.

  THE FIXTURE IS REAL ENGINE OUTPUT (tests/fixtures/c672_column35_glass_column
  .json): the benzene/toluene full-MESH column rated at 1.35 m.  It carries no
  per-stage L_j, V_j (C672 S1), so the traffic tests build a SECOND, labelled
  synthetic profile and say so.

  HAND CALCULATIONS.
    overall: F = D + B = 50 + 50 = 100 kmol/h; benzene F z = 100 x 0.5 = 50
        against D x_D + B x_B = 50 x 0.9777 + 50 x 0.0223 = 48.883 + 1.117 = 50.000
    the page's stage balance of a stage with V_(j+1) = 70, L_(j-1) = 60,
        F_j = 0, V_j = 70, L_j = 60: 70 + 60 + 0 - 70 - 60 = 0; with L_j = 59
        the residual is +1
    K of benzene on stage 1: y/x = 0.97766 / 0.94414 = 1.0355
    ramp position of 360 K in [350, 380] K: (360 - 350) / 30 = 1/3
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult, UnitProfile } from "../src/adapters/SolverAdapter.js";
import {
  componentBalance, glassGeometry, kValue, legendOf, rampPosition, readGlassColumn, stageBalance,
} from "../src/case/glassColumn.js";
import GlassColumn from "../src/ui/methods/GlassColumn.js";

interface Fx {
  kpis: { [k: string]: number };
  profile: { xAxis: string; columns: { [k: string]: number[] }; markers: { x: number; label: string }[] };
  columnParts: RunResult["columnParts"] extends infer T ? (T extends { [u: string]: infer P } ? P : never) : never;
  streams: { [n: string]: { F: number; T: number; P: number; vf: number; composition: { [c: string]: number } } };
}
const fx: Fx = JSON.parse(readFileSync(new URL("./fixtures/c672_column35_glass_column.json", import.meta.url), "utf-8"));
const U = "column35";

function run(over: { dropRating?: boolean; traffic?: boolean } = {}): RunResult {
  const columns: { [k: string]: number[] } = {};
  for (const [k, v] of Object.entries(fx.profile.columns)) {
    if (over.dropRating && ["floodApproach", "dP_Pa", "h_backup_mm", "sigma", "sigma_unpricedFraction"].includes(k)) continue;
    columns[k] = [...v];
  }
  if (over.traffic) {
    // SYNTHETIC (the full MESH publishes none yet): constant molal overflow of the case, R = 2, D = 50.
    const N = columns["T"]!.length;
    columns["L_kmol_h"] = columns["T"]!.map((_, j) => (j < 7 ? 100 : j < N - 1 ? 100 + 100 * 1.0046 : 50));
    columns["V_kmol_h"] = columns["T"]!.map((_, j) => (j < 7 ? 150 : j < N - 1 ? 150 : 100));
  }
  const kpis = { ...fx.kpis };
  if (over.dropRating) for (const k of ["diameter", "floodApproach_max", "floodStage", "dP_column_kPa", "downcomerBackup_max_mm", "downcomerFloodStages", "weepingStages"]) delete kpis[k];
  const profile: UnitProfile = { unit: U, xAxis: fx.profile.xAxis, columns, markers: fx.profile.markers };
  return {
    status: "done", log: "", convergence: [], kpis: { [U]: kpis }, profiles: [profile],
    columnParts: { [U]: fx.columnParts },
    streams: Object.entries(fx.streams).map(([name, s]) => ({
      name, role: name === "feed" ? "feed" : "product", F: s.F, T: s.T, P: s.P, vf: s.vf, composition: s.composition,
    })),
  } as unknown as RunResult;
}

const html = (props: Parameters<typeof GlassColumn>[0]): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(GlassColumn, props)));

describe("readGlassColumn on the real run", () => {
  const col = readGlassColumn(run())!;
  it("reads the stage count, the feed marker and the products", () => {
    expect(col.N).toBe(15);
    expect(col.stages).toHaveLength(15);
    expect(col.feedStage).toBe(8);
    expect(col.stages.filter((s) => s.isFeed).map((s) => s.stage)).toEqual([8]);
    expect(col.stages[14]!.isReboiler).toBe(true);
    expect(col.lightKey).toBe("benzene");
    expect(col.D).toBeCloseTo(50, 9);
    expect(col.B).toBeCloseTo(50, 9);
    expect(col.F).toBeCloseTo(100, 9);
  });
  it("reads duties, boil-up, reflux and the parts of the column", () => {
    expect(col.Q_condenser_kW).toBeLessThan(0);
    expect(col.Q_reboiler_kW).toBeGreaterThan(0);
    expect(col.V_boilup_kmolh).toBeCloseTo(fx.kpis["V_boilup_kmol_h"]!, 9);
    // the reflux stream is R D = 2 x 50 kmol/h, the engine's
    expect(col.parts["reflux"]!.F_kmolh).toBeCloseTo(100, 6);
    // the overhead is (R + 1) D = 150 kmol/h
    expect(col.parts["overhead"]!.F_kmolh).toBeCloseTo(150, 6);
    expect(col.condenserVariant).toBe("total");
    expect(col.parts["boilup"]!.vf).toBe(1);
  });
  it("the page's energy statement: boil-up equals V_N of the profile's own relation", () => {
    // L_(N-1) = V_N + B : the sump liquid leaving stage N-1 is the boil-up plus the bottoms
    expect(col.parts["sumpLiquid"]!.F_kmolh).toBeCloseTo(col.V_boilup_kmolh + col.B, 5);
  });
  it("reads the rating of every tray, none on the reboiler", () => {
    expect(col.rating!.diameter_m).toBe(1.35);
    expect(col.rating!.floodApproach_max).toBeCloseTo(0.69978, 4);
    expect(col.stages.slice(0, 14).every((s) => !!s.rating)).toBe(true);
    expect(col.stages[14]!.rating).toBeUndefined();
    expect(col.stages[13]!.rating!.floodApproach).toBeCloseTo(0.69978, 4);
    expect(col.rating!.floodStage).toBe(14);
  });
  it("publishes no stage traffic, and the page's stage balance says null, not zero", () => {
    expect(col.hasTraffic).toBe(false);
    expect(col.stages[3]!.L).toBeUndefined();
    expect(stageBalance(col, 4)).toBeNull();
  });
  it("K of benzene on stage 1 is y/x (hand: 0.97766/0.94414 = 1.0355)", () => {
    expect(kValue(col.stages[0]!, "benzene")!).toBeCloseTo(1.0355, 3);
  });
  it("the overall component balance over the engine's streams closes (hand: 50 = 48.883 + 1.117)", () => {
    const rows = componentBalance(col)!;
    expect(rows.map((r) => r.component)).toEqual(["benzene", "toluene"]);
    for (const r of rows) {
      expect(r.in_kmolh).toBeCloseTo(50, 9);
      expect(Math.abs(r.residual_kmolh)).toBeLessThan(1e-6);
    }
  });
  it("the feed is a liquid a degree below its bubble point (engine q, T_bubble)", () => {
    expect(col.feed.q).toBeGreaterThan(1);
    expect(col.feed.T_bubble!).toBeGreaterThan(col.feed.stream!.T);
    expect(col.feed.stream!.F_kmolh).toBeCloseTo(100, 6);
  });
});

describe("readGlassColumn degrades, never invents", () => {
  it("a run without hydraulics has no rating anywhere", () => {
    const col = readGlassColumn(run({ dropRating: true }))!;
    expect(col.rating).toBeUndefined();
    expect(col.stages.every((s) => s.rating === undefined)).toBe(true);
    const g = glassGeometry(col, { mode: "composition" });
    expect(g.trays.every((t) => t.flood === undefined && t.backupFraction === undefined && !t.weeps)).toBe(true);
    expect(g.trays.every((t) => !t.liquidIsEngine)).toBe(true);
  });
  it("a run with no column, or still running, reads null", () => {
    expect(readGlassColumn(null)).toBeNull();
    expect(readGlassColumn({ status: "done", log: "", streams: [], convergence: [] } as RunResult)).toBeNull();
  });
  it("with a (synthetic) stage traffic the page's stage balance closes, and a wrong L shows the residual", () => {
    const col = readGlassColumn(run({ traffic: true }))!;
    expect(col.hasTraffic).toBe(true);
    // stage 3: V_4 + L_2 + 0 - V_3 - L_3 = 150 + 100 - 150 - 100 = 0
    expect(stageBalance(col, 3)).toBeCloseTo(0, 12);
    col.stages[2]!.L = 99;
    expect(stageBalance(col, 3)).toBeCloseTo(1, 12);
    // stage 1: L_0 is the engine's reflux (100): V_2 + 100 - V_1 - L_1 = 150 + 100 - 150 - 100 = 0
    expect(stageBalance(col, 1)).toBeCloseTo(0, 9);
  });
});

describe("glassGeometry", () => {
  const col = readGlassColumn(run())!;
  it("ramp position: hand 360 K in [350, 380] K is 1/3", () => {
    expect(rampPosition(360, 350, 380)).toBeCloseTo(1 / 3, 12);
    expect(rampPosition(1e9, 0, 1)).toBe(1);
    expect(rampPosition(5, 5, 5)).toBe(0.5);
  });
  it("one tray per stage, every ramp position in [0, 1], the feed marked once", () => {
    const g = glassGeometry(col, { mode: "composition" });
    expect(g.trays).toHaveLength(15);
    for (const t of g.trays) {
      expect(t.liquidT).toBeGreaterThanOrEqual(0); expect(t.liquidT).toBeLessThanOrEqual(1);
      expect(t.vapourT).toBeGreaterThanOrEqual(0); expect(t.vapourT).toBeLessThanOrEqual(1);
    }
    expect(g.trays.filter((t) => t.isFeed).map((t) => t.stage)).toEqual([8]);
    expect(g.trays[0]!.liquidT).toBeCloseTo(col.stages[0]!.x["benzene"]!, 12);
  });
  it("the temperature legend runs from the run's coldest to its hottest stage", () => {
    const L = legendOf(col, "temperature");
    expect(L.min).toBe(col.T_top);
    expect(L.max).toBe(col.T_bottom);
    expect(L.unit).toBe("K");
    const g = glassGeometry(col, { mode: "temperature" });
    expect(g.trays[0]!.liquidT).toBe(0);
    expect(g.trays[14]!.liquidT).toBe(1);
  });
  it("arrow widths are proportional to the engine's flows (feed 100, reflux 100, boil-up ~138, D 50)", () => {
    const g = glassGeometry(col, { mode: "composition" });
    const a = Object.fromEntries(g.arrows.map((x) => [x.kind, x]));
    expect(a["feed"]!.flow_kmolh).toBeCloseTo(100, 6);
    expect(a["reflux"]!.flow_kmolh).toBeCloseTo(100, 6);
    expect(a["boilup"]!.flow_kmolh).toBeCloseTo(col.V_boilup_kmolh, 9);
    expect(a["boilup"]!.widthPx / a["reflux"]!.widthPx).toBeCloseTo(col.V_boilup_kmolh / 100, 9);
    expect(a["distillate"]!.widthPx / a["feed"]!.widthPx).toBeCloseTo(0.5, 9);
    expect(g.arrowScale.barKmolh / g.arrowScale.kmolhPerPx).toBeCloseTo(g.arrowScale.barPx, 9);
  });
  it("the downcomer level is drawn only against a declared spacing; weep drops only on a flagged tray", () => {
    expect(glassGeometry(col, { mode: "composition" }).trays.every((t) => t.backupFraction === undefined)).toBe(true);
    const g = glassGeometry(col, { mode: "composition", traySpacing_mm: 500 });
    expect(g.trays[0]!.backupFraction).toBeCloseTo(fx.profile.columns["h_backup_mm"]![0]! / 500, 12);
    col.stages[4]!.rating!.weeps = true;
    expect(glassGeometry(col, { mode: "composition" }).trays.filter((t) => t.weeps).map((t) => t.stage)).toEqual([5]);
    col.stages[4]!.rating!.weeps = false;
  });
  it("a 40-stage column compresses its spacing and drops the bubbles", () => {
    const big = { ...col, N: 40, stages: Array.from({ length: 40 }, (_, j) => ({ ...col.stages[j % 15]!, stage: j + 1, isFeed: j === 19, isReboiler: j === 39 })), feedStage: 20 };
    const g = glassGeometry(big, { mode: "composition" });
    expect(g.compressed).toBe(true);
    expect(g.viewBox.h).toBeLessThan(40 * 38 + 300);
  });
});

describe("the rendered figure", () => {
  const col = readGlassColumn(run())!;
  it("has one tray element per stage, the feed marker on stage 8, a flood gauge per tray", () => {
    const h = html({ model: col });
    expect((h.match(/data-tray="/g) ?? []).length).toBe(15);
    expect(h).toMatch(/data-tray="8" data-picked="no" data-feed="yes"/);
    expect((h.match(/data-feed="yes"/g) ?? []).length).toBe(1);
    expect((h.match(/data-part="flood-gauge"/g) ?? []).length).toBe(14);
    expect(h).toContain("feed tray 8");
  });
  it("draws no rating when the run has none, no drops when nothing weeps, no stage traffic claimed", () => {
    const bare = readGlassColumn(run({ dropRating: true }))!;
    const h = html({ model: bare });
    expect(h).not.toContain("flood-gauge");
    expect(h).not.toContain('data-part="weep"');
    expect(h).toContain("are not published by this model, and none is drawn");
    expect(html({ model: col })).not.toContain('data-part="weep"');
  });
  it("the legend's end values are the run's: composition 0 to 1, temperature T_top to T_bottom", () => {
    const hc = html({ model: col });
    expect(hc).toContain("liquid / vapour mole fraction of benzene");
    const ht = html({ model: col, mode: "temperature" });
    expect(ht).toContain(`${col.T_top.toFixed(1)} K`);
    expect(ht).toContain(`${col.T_bottom.toFixed(1)} K`);
  });
  it("shows the duties of the exchangers", () => {
    const h = html({ model: col });
    expect(h).toContain(`${col.Q_condenser_kW.toFixed(0)} kW`);
    expect(h).toContain(`reboiler +${col.Q_reboiler_kW.toFixed(0)} kW`);
  });
  it("a picked tray shows the stage's engine numbers; the feed tray adds q and the overall balance", () => {
    const h = html({ model: col, pick: { kind: "stage", stage: 8 } });
    const s = col.stages[7]!;
    expect(h).toContain(`T = ${s.T.toFixed(2)} K`);
    expect(h).toContain(s.x["benzene"]!.toFixed(4));
    expect(h).toContain(s.y["benzene"]!.toFixed(4));
    expect(h).toContain(`flood approach ${s.rating!.floodApproach.toFixed(3)}`);
    expect(h).toContain(`feed quality q = ${col.feed.q!.toFixed(4)}`);
    expect(h).toContain("overall: benzene in 50.000");
    expect(html({ model: col, pick: { kind: "stage", stage: 3 } })).not.toContain("feed quality");
    expect(html({ model: col, pick: { kind: "stage", stage: 15 } })).toContain("reboiler duty");
    expect(html({ model: col, pick: { kind: "condenser" } })).toContain("duty (heat leaves)");
  });
  it("labels decoration as decoration in the caption", () => {
    const h = html({ model: col });
    expect(h).toContain("decoration");
    expect(h).toContain("not the clear-liquid head");
  });
});
