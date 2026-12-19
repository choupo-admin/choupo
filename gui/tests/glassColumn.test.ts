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
  columnScene3d, componentBalance, deriveTraffic, envelopeResidual, glassGeometry, kValue, legendOf, rampPosition, readGlassColumn, stageBalance,
} from "../src/case/glassColumn.js";
import GlassColumn, { flowText } from "../src/ui/methods/GlassColumn.js";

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
    expect(h).toContain(`reboiler (stage ${col.N}) +${col.Q_reboiler_kW.toFixed(0)} kW`);
  });
  it("the reboiler's number is on the reboiler, not on a tray: N-1 numbered trays; a pilot's small flows keep significant figures", () => {
    const h = html({ model: col });
    expect((h.match(/data-part="stage-number"/g) ?? []).length).toBe(col.N - 1);
    expect(h).toContain(`${col.N - 1} trays numbered 1 to ${col.N - 1}`);
    expect(flowText(0.05)).toBe("0.05");
    expect(flowText(0.1)).toBe("0.1");
    expect(flowText(12.345)).toBe("12.3");
    expect(flowText(1328.3)).toBe("1328");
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

// ---- G3: the traffic from the envelope balances and the 3D scene's numbers ---------------------
//
// Tolerances are stated against what the fixture prints: the profile and the streams carry 12
// significant digits, so identities of the converged solution close to ~1e-10 relative; the
// acceptance bounds (1e-6 on V_N and L_(N-1), 1e-9 on component envelopes) sit above that.
// HAND: V_1 = D (R + 1) = 50 x 3 = 150 kmol/h; L_N = B = 50; V_N = 137.954 (engine KPI);
// L_(N-1) = V_N + B = 187.954 = the sumpLiquid stream (0.0522094856 kmol/s x 3600).
describe("deriveTraffic on the real run (page derivation)", () => {
  const col = readGlassColumn(run())!;
  const t = deriveTraffic(col);
  if (t.refused !== undefined) throw new Error(t.refused);
  const N = col.N;
  const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
  it("is a page derivation (the fixture publishes no L_kmol_h)", () => {
    expect(t.origin).toBe("page");
    expect(t.L).toHaveLength(N);
    expect(t.V).toHaveLength(N);
  });
  it("V at the bottom stage equals the engine's boil-up, 1e-6 relative", () => {
    expect(rel(t.V[N - 1]!, col.V_boilup_kmolh)).toBeLessThan(1e-6);
  });
  it("the liquid leaving the last tray equals the sumpLiquid stream, 1e-6 relative", () => {
    expect(rel(t.L[N - 2]!, col.parts["sumpLiquid"]!.F_kmolh)).toBeLessThan(1e-6);
    expect(t.L[N - 1]).toBeCloseTo(col.B, 9);
  });
  it("the top vapour is D (R + 1)", () => {
    expect(rel(t.V[0]!, col.D * (col.R + 1))).toBeLessThan(1e-6);
    expect(t.V[0]!).toBeCloseTo(150, 6);
  });
  it("every envelope closes for every component to 1e-9 relative to the top vapour", () => {
    let worst = 0;
    for (let j = 1; j <= N - 1; ++j)
      for (const c of col.components) {
        const r = envelopeResidual(col, t, j, c);
        expect(r).not.toBeNull();
        worst = Math.max(worst, Math.abs(r!) / t.V[0]!);
      }
    expect(worst).toBeLessThan(1e-9);
  });
  it("the overall balance of every cut: L_j - V_(j+1) = -D above the feed, +B at and below it", () => {
    for (let j = 1; j <= N - 1; ++j) {
      const d = t.L[j - 1]! - t.V[j]!;
      expect(Math.abs(d - (j < col.feedStage ? -col.D : col.B))).toBeLessThan(1e-9 * 200);
    }
  });
  it("is not constant molar overflow: the liquid falls down the rectifying section", () => {
    expect(t.L[0]!).toBeGreaterThan(t.L[col.feedStage - 2]!);
  });
  it("an engine-published traffic is returned as is, origin engine", () => {
    const e = deriveTraffic(readGlassColumn(run({ traffic: true }))!);
    expect(e.refused).toBeUndefined();
    expect((e as { origin: string }).origin).toBe("engine");
  });
});

describe("deriveTraffic refuses and degrades honestly", () => {
  it("a pinch (two equal adjacent compositions) gives null for that cut, a number elsewhere", () => {
    const col = readGlassColumn(run())!;
    // make the vapour of stage 4 equal the liquid of stage 3: cut j = 3 is a pinch
    for (const c of col.components) col.stages[3]!.y[c] = col.stages[2]!.x[c]!;
    const t = deriveTraffic(col);
    if (t.refused !== undefined) throw new Error(t.refused);
    expect(t.L[2]).toBeNull();
    expect(t.V[3]).toBeNull();
    expect(typeof t.L[3]).toBe("number");
    expect(typeof t.V[4]).toBe("number");
  });
  it("two feeds, a side draw, an unknown feed count, a partial condenser: refused with a reason", () => {
    const base = () => readGlassColumn(run())!;
    const two = base(); two.nFeeds = 2;
    expect(typeof deriveTraffic(two).refused).toBe("string");
    const side = base(); side.nSideDraws = 1;
    expect(typeof deriveTraffic(side).refused).toBe("string");
    const unk = base(); delete unk.nFeeds;
    expect(typeof deriveTraffic(unk).refused).toBe("string");
    const part = base(); part.condenserVariant = "partial";
    expect(typeof deriveTraffic(part).refused).toBe("string");
  });
});

describe("columnScene3d", () => {
  const hyd = { traySpacing_m: 0.5, weirHeight_m: 0.05, diameter_m: 1.35, downcomerAreaFraction: 0.12 };
  const col = readGlassColumn(run())!;
  const sc = columnScene3d(col, hyd);
  it("one plate per stage, with the engine's colour inputs and flags", () => {
    expect(sc.plates).toHaveLength(15);
    expect(sc.plates[0]!.xLight).toBeCloseTo(0.94414, 4);
    expect(sc.plates[0]!.T).toBeCloseTo(354.39, 2);
    expect(sc.plates.filter((p) => p.isFeed).map((p) => p.stage)).toEqual([8]);
    expect(sc.plates[14]!.isReboiler).toBe(true);
    expect(sc.trafficOrigin).toBe("page");
  });
  it("true-scale geometry from the declared hydraulics: 13 spacings of 0.5 m, bottom tray at z = 0", () => {
    expect(sc.geometry.height_m).toBeCloseTo(6.5, 9);
    expect(sc.plates[13]!.z_m).toBe(0);
    expect(sc.plates[0]!.z_m).toBeCloseTo(6.5, 9);
    expect(sc.plates[14]!.z_m).toBeNull();
  });
  it("the clear liquid stands at the weir (50 mm) and says the crest is not published", () => {
    expect(sc.plates[3]!.clearLiquid_mm).toBeCloseTo(50, 9);
    expect(sc.plates[3]!.crestPublished).toBe(false);
    expect(sc.plates[14]!.clearLiquid_mm).toBeNull();
  });
  it("the downcomer backup is the engine's, at true scale (hand: 173.87 mm / 500 mm)", () => {
    expect(sc.plates[0]!.downcomerBackup_mm!).toBeCloseTo(173.872, 2);
    expect(sc.plates[0]!.downcomerBackupFraction!).toBeCloseTo(0.34774, 4);
  });
  it("vapour velocity by hand: V_1 = 150 kmol/h at 354.39 K, 101325 Pa, A_net = pi/4 1.35^2 0.88", () => {
    // 41.667 mol/s x 8.31446 x 354.390 / 101325 = 1.2116 m3/s; A_net = 1.4314 x 0.88 = 1.2596 m2
    expect(sc.plates[0]!.vapourVelocity_ms!).toBeCloseTo(0.9619, 3);
    expect(sc.plates[0]!.frothIntensity!).toBeGreaterThan(0);
    expect(sc.plates[0]!.frothIntensity!).toBeLessThanOrEqual(1);
  });
  it("froth height is ILLUSTRATIVE: floodApproach clamped; no flood at 0.70, no weeping flag published", () => {
    expect(sc.plates[0]!.frothHeightFraction!).toBeCloseTo(0.60489, 4);
    expect(sc.plates.slice(0, 14).every((p) => p.flooded === false)).toBe(true);
    expect(sc.plates[14]!.flooded).toBeNull();
    expect(sc.plates[0]!.weeps).toBeNull();
  });
  it("duties, reflux, boil-up and products are the engine's", () => {
    expect(sc.condenser.duty_kW).toBeCloseTo(-1307.886, 2);
    expect(sc.reboiler.duty_kW).toBeCloseTo(1328.325, 2);
    expect(sc.reflux_kmolh).toBeCloseTo(100, 6);
    expect(sc.boilup_kmolh).toBeCloseTo(137.954, 2);
    expect(sc.P_Pa).toBe(101325);
  });
  it("no hydraulics in the run: no levels, no froth, no z, null fields not invented numbers", () => {
    const bare = columnScene3d(readGlassColumn(run({ dropRating: true }))!);
    expect(bare.geometry.height_m).toBeNull();
    for (const p of bare.plates) {
      expect(p.clearLiquid_mm).toBeNull();
      expect(p.frothIntensity).toBeNull();
      expect(p.frothHeightFraction).toBeNull();
      expect(p.vapourVelocity_ms).toBeNull();
      expect(p.downcomerBackup_mm).toBeNull();
      expect(p.flooded).toBeNull();
      expect(p.z_m).toBeNull();
    }
    expect(bare.plates[3]!.downcomerFlow_kmolh).not.toBeNull();
  });
  it("a refused traffic gives null flows and carries the reason", () => {
    const c2 = readGlassColumn(run())!; c2.nFeeds = 2;
    const s2 = columnScene3d(c2, hyd);
    expect(s2.trafficRefused).toMatch(/feeds/);
    expect(s2.plates.every((p) => p.downcomerFlow_kmolh === null && p.vapourFlow_kmolh === null && p.frothIntensity === null)).toBe(true);
  });
});

// ---- C672 G2: the pilot glass column (column36_glass_pilot), a SECOND real engine fixture ----
// HAND: spacing 0.30 m, 9 trays -> height 8 x 0.30 = 2.4 m above the bottom tray; weir 25 mm;
// the rating prints weir crest 2.9..4.8 mm, so a clear liquid of 25 mm is the weir, not the crest.
describe("column36_glass_pilot fixture (pilot, 0.18 m bore)", () => {
  const f2 = JSON.parse(readFileSync(new URL("./fixtures/c672_column36_glass_pilot.json", import.meta.url), "utf-8")) as Fx;
  const U2 = "column36";
  const r2 = {
    status: "done", log: "", convergence: [], kpis: { [U2]: f2.kpis },
    profiles: [{ unit: U2, xAxis: f2.profile.xAxis, columns: f2.profile.columns, markers: f2.profile.markers }],
    columnParts: { [U2]: f2.columnParts },
    streams: Object.entries(f2.streams).map(([name, s]) => ({ name, role: name === "feed" ? "feed" : "product", F: s.F, T: s.T, P: s.P, vf: s.vf, composition: s.composition })),
  } as unknown as RunResult;
  it("deriveTraffic: V_N equals the published boil-up within 1e-9 relative", () => {
    const col = readGlassColumn(r2)!;
    expect(col.N).toBe(10);
    const t = deriveTraffic(col);
    if (t.refused !== undefined) throw new Error(t.refused);
    expect(Math.abs(t.V[col.N - 1]! - col.V_boilup_kmolh) / col.V_boilup_kmolh).toBeLessThan(1e-9);
  });
  it("columnScene3d: non-null clear-liquid heights and backup from the declared hydraulics", () => {
    const col = readGlassColumn(r2)!;
    const sc = columnScene3d(col, { traySpacing_m: 0.3, weirHeight_m: 0.025, diameter_m: 0.18, downcomerAreaFraction: 0.12 });
    expect(sc.geometry.height_m).toBeCloseTo(2.4, 9);
    for (const p of sc.plates.slice(0, 9)) {
      expect(p.clearLiquid_mm).not.toBeNull();
      expect(p.downcomerBackup_mm).not.toBeNull();
      expect(p.flooded).toBe(false);
    }
    expect(sc.plates[0]!.downcomerBackup_mm!).toBeCloseTo(85.775, 2);
  });
});
