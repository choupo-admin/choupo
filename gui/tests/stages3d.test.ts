// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C1004 S3: the glass turbine and compressor's pure mapping.  Holds: every dial
 *  and tint equals a row of the recorded table at EVERY recorded run (stage
 *  count, machine, cooler, efficiency); every row sits inside the drawing's
 *  scales (nothing clips); the stage card prints rows and nothing else; the
 *  layout is the same for the scene and the test; the banner names what is
 *  drawn; the drawing is chosen without WebGL2.
 */
import { describe, expect, it } from "vitest";
import { ETA_SWEEP } from "../src/ui/methods/machineStagesChapterFacts.js";
import { STAGE_COUNTS, etaSweepRun, recordedRun, type MachineKey, type RunRow } from "../src/ui/methods/machineStagesFacts.js";
import {
  BANNER, RAMP_STOPS, secondLawWords, stationTag, casingSections, exchangerPlacement, lightness, rampRgb, runRange, GAUGE_ARC, MAX_STAGES, P_MAX_BAR, STAGES_DRAW, T_SCALE, casingRadius, chooseView, gaugeAngle, layout, outletStation, sceneState,
  DROPS, P_LOG_BAR, P_LOG_TICKS, bannerOf, dropCount, dropStretch, firstWetStage, gaugeAngleLog, vaporWord, type SceneMachine,
  slotKey, stageCard, stationOf, stationsShown, thermoFraction, tintPosition,
} from "../src/ui/methods/experiments/stages3d/stagesScene.js";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import Stages3D from "../src/ui/methods/experiments/stages3d/Stages3D.js";
import { probeWebGL2 } from "../src/ui/glassLab/webglProbe.js";
import { visibleBoxes } from "../src/ui/methods/experiments/glass3dParts.js";

const KEYS: MachineKey[] = ["compressor", "compressorIntercooled", "turbine", "steamTurbine"];
const allRuns = (): { key: MachineKey; run: RunRow }[] => {
  const out: { key: MachineKey; run: RunRow }[] = [];
  for (const key of KEYS) for (const n of STAGE_COUNTS) { const r = recordedRun(key, n); if (r) out.push({ key, run: r }); }
  for (const m of ["compressor", "turbine", "steamTurbine"] as const) for (const e of ETA_SWEEP) { const r = etaSweepRun(m, e); if (r) out.push({ key: m, run: r }); }
  return out;
};
const kind = (k: MachineKey): SceneMachine => (k === "compressorIntercooled" ? "compressor" : k);

describe("the scene state is the table's", () => {
  it("every recorded run: each stage slot, dial and thermometer equals a stage row", () => {
    const runs = allRuns();
    expect(runs.length).toBeGreaterThanOrEqual(21);
    for (const { key, run } of runs) {
      const s = sceneState(run, kind(key), 1), n = run.stages.length;
      expect(s.n).toBe(n);
      expect(s.down).toBe(key === "turbine" || key === "steamTurbine" ? 1 : 0);
      expect(s.steam).toBe(key === "steamTurbine" ? 1 : 0);
      expect(s.cooled).toBe(run.intercooled ? 1 : 0);
      run.stages.forEach((st, i) => {
        expect([s[slotKey("Ti", i + 1)], s[slotKey("To", i + 1)], s[slotKey("Pi", i + 1)], s[slotKey("Po", i + 1)]]).toEqual([st.T_in, st.T_out, st.P_in, st.P_out]);
      });
      //  slots past n repeat the last stage (no zero for the kit to tween from)
      for (let k = n + 1; k <= MAX_STAGES; k++) expect(s[slotKey("To", k)]).toBe(run.stages[n - 1]!.T_out);
      //  the dial at station i reads the stream of that station
      for (let i = 0; i <= n; i++) {
        const st = stationOf(s, i), ref = i === 0 ? run.stations[0]! : outletStation(run, i)!;
        expect(st.P).toBeCloseTo(ref.P, 6);
        expect(st.T).toBeCloseTo(ref.T, 6);
        expect(st.x).toBe(ref.vf);
      }
    }
  });
  it("every row is inside the drawing's scales, so no tint, needle or column clips", () => {
    for (const { run } of allRuns()) {
      for (const st of run.stages) {
        for (const T of [st.T_in, st.T_out]) { expect(T).toBeGreaterThanOrEqual(T_SCALE.lo); expect(T).toBeLessThanOrEqual(T_SCALE.hi); }
        for (const P of [st.P_in, st.P_out]) {
          const [lo, hi] = run.fluid === "water" ? [P_LOG_BAR.lo, P_LOG_BAR.hi] : [0, P_MAX_BAR];
          expect(P / 1e5).toBeGreaterThanOrEqual(lo); expect(P / 1e5).toBeLessThanOrEqual(hi);
        }
      }
    }
  });
  it("tint, thermometer and needle are monotone in the engine number and stop at the ends", () => {
    const Ts = [250, 300, 500, 900, 1200];
    for (let i = 1; i < Ts.length; i++) {
      expect(tintPosition(Ts[i]!, 250, 1250)).toBeGreaterThan(tintPosition(Ts[i - 1]!, 250, 1250));
      expect(thermoFraction(Ts[i]!)).toBeGreaterThan(thermoFraction(Ts[i - 1]!));
      expect(gaugeAngle(Ts[i]! / 100)).toBeGreaterThan(gaugeAngle(Ts[i - 1]! / 100));
    }
    expect(thermoFraction(5000)).toBe(1);
    expect(thermoFraction(Number.NaN)).toBe(0);
    expect(gaugeAngle(0)).toBe(GAUGE_ARC.from);
    expect(gaugeAngle(P_MAX_BAR)).toBe(GAUGE_ARC.to);
    expect(gaugeAngle(5 * P_MAX_BAR)).toBe(GAUGE_ARC.to);
  });
  it("the machine that heats the gas draws a hotter tint at its discharge; the one that expands it, a colder one", () => {
    const c = sceneState(recordedRun("compressor", 4)!, "compressor", 1), t = sceneState(recordedRun("turbine", 4)!, "turbine", 1);
    expect(tintPosition(stationOf(c, 4).T, c.tLo!, c.tHi!)).toBeGreaterThan(tintPosition(stationOf(c, 0).T, c.tLo!, c.tHi!));
    expect(tintPosition(stationOf(t, 4).T, t.tLo!, t.tHi!)).toBeLessThan(tintPosition(stationOf(t, 0).T, t.tLo!, t.tHi!));
  });
  it("an intercooled stage's inlet is the cooler's outlet (the tint of the cooler gap)", () => {
    const run = recordedRun("compressorIntercooled", 4)!, s = sceneState(run, "compressor", 1);
    for (let k = 2; k <= 4; k++) expect(s[slotKey("Ti", k)]).toBeCloseTo(run.stations.find((x) => x.stream === `c${k - 1}`)!.T, 6);
  });
});

describe("the stations shown and the layout", () => {
  it("every station up to four stages; the feed, the picked stage and the discharge beyond", () => {
    expect(stationsShown(4, 2)).toEqual([0, 1, 2, 3, 4]);
    expect(stationsShown(6, 3)).toEqual([0, 3, 6]);
    expect(stationsShown(12, 99)).toEqual([0, 12]);
    expect(stationsShown(8, 0)).toEqual([0, 1, 8]);
  });
  it("stages tile the length; coolers sit between them only when cooled", () => {
    for (const n of STAGE_COUNTS) for (const cooled of [false, true]) {
      const { stages, coolers } = layout(n, cooled);
      expect(stages).toHaveLength(n);
      expect(coolers).toHaveLength(cooled ? n - 1 : 0);
      expect(stages[0]![0]).toBeCloseTo(-STAGES_DRAW.len / 2, 9);
      expect(stages[n - 1]![1]).toBeCloseTo(STAGES_DRAW.len / 2, 9);
      for (let k = 1; k < n; k++) expect(stages[k]![0]).toBeGreaterThanOrEqual(stages[k - 1]![1] - 1e-9);
    }
  });
  it("the casing narrows along a compressor and widens along a turbine", () => {
    const a = -STAGES_DRAW.len / 2, b = STAGES_DRAW.len / 2;
    expect(casingRadius(b, false)).toBeLessThan(casingRadius(a, false));
    expect(casingRadius(b, true)).toBeGreaterThan(casingRadius(a, true));
    expect(casingRadius(a, false)).toBeGreaterThan(STAGES_DRAW.hubR);
  });
});

describe("the stage card prints rows of the run", () => {
  it("every stage of every recorded run: the lines are the row's numbers; a cooler line only where the run has one", () => {
    for (const { run } of allRuns()) {
      run.stages.forEach((st, i) => {
        const rows = stageCard(run, i + 1), by = Object.fromEntries(rows.map((r) => [r.label, r.value]));
        expect(rows.every((r) => r.origin === "engine")).toBe(true);
        expect(by["P in, P out"]).toBe(`${Number((st.P_in / 1e5).toPrecision(4))} bar, ${Number((st.P_out / 1e5).toPrecision(4))} bar`);
        expect(by["T in, T out"]).toBe(`${Number(st.T_in.toPrecision(5))} K, ${Number(st.T_out.toPrecision(5))} K`);
        expect(by["shaft work, isentropic"]).toBe(`${Number(Math.abs(st.W_shaft_kW).toPrecision(4))} kW ${st.W_shaft_kW < 0 ? "out" : "in"}, ${Number(Math.abs(st.W_isen_kW).toPrecision(4))} kW`);
        expect(by["entropy made"]).toBe(`${run.fluid === "water" ? `${Number(st.S_gen_W_per_K.toPrecision(3))} W/K` : `${Number((st.S_gen_W_per_K / 1000).toPrecision(3))} kW/K`} (${secondLawWords(st.second_law)})`);
        expect(by["entropy made"]).not.toContain("HOLDS");
        expect(rows.length).toBeLessThanOrEqual(7);
        expect("cooler after it" in by).toBe(run.coolers.some((c) => c.cooler === i + 1));
      });
      expect(stageCard(run, 0)).toEqual([]);
      expect(stageCard(run, run.stages.length + 1)).toEqual([]);
    }
  });
});

describe("the labels over the stations", () => {
  it("every station label of every recorded run is that station's pressure and temperature", () => {
    for (const { key, run } of allRuns()) {
      const s = sceneState(run, kind(key), 1);
      for (let i = 0; i <= run.stages.length; i++) {
        const ref = i === 0 ? run.stations[0]! : outletStation(run, i)!;
        expect(stationTag(s, i)).toBe(`${Number((ref.P / 1e5).toPrecision(3))} bar\n${Number(ref.T.toPrecision(5))} K${s.steam ? `\n${vaporWord(ref.vf)}` : ""}`);
      }
    }
  });
});

describe("the steam turbine: drops, dials and card", () => {
  it("drops stand in the wet stages only, more of them where the computed liquid fraction is larger, and within the pool", () => {
    for (const n of STAGE_COUNTS) {
      const run = recordedRun("steamTurbine", n)!, s = sceneState(run, "steamTurbine", 1);
      const counts = run.stages.map((_, i) => dropCount(s, i + 1));
      counts.forEach((c, i) => { if (run.stations[i + 1]!.vf < 1) expect(c).toBeGreaterThan(0); else expect(c).toBe(0); });
      for (let i = 1; i < n; i++) expect(counts[i]!).toBeGreaterThanOrEqual(counts[i - 1]!);
      expect(counts.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(DROPS.max);
      expect(firstWetStage(s)).toBe(run.stations.findIndex((x) => x.vf < 1));
    }
    const air = sceneState(recordedRun("turbine", 4)!, "turbine", 1);
    expect(firstWetStage(air)).toBe(0);
    expect(dropCount(air, 4)).toBe(0);
  });
  it("a stage fed dry shows its drops behind the moving blades; a stage fed wet shows them from its inlet", () => {
    const s = sceneState(recordedRun("steamTurbine", 4)!, "steamTurbine", 1);
    expect(dropStretch(s, 2)).toEqual([DROPS.dryUntil, 1]);
    expect(dropStretch(s, 3)).toEqual([0, 1]);
  });
  it("the logarithmic dial ends at its two ends and moves the same angle at every stage of equal ratio", () => {
    expect(gaugeAngleLog(P_LOG_BAR.lo)).toBeCloseTo(GAUGE_ARC.from, 12);
    expect(gaugeAngleLog(P_LOG_BAR.hi)).toBeCloseTo(GAUGE_ARC.to, 12);
    const s = sceneState(recordedRun("steamTurbine", 4)!, "steamTurbine", 1);
    const a = [0, 1, 2, 3, 4].map((i) => gaugeAngleLog(stationOf(s, i).P / 1e5));
    for (let i = 2; i < 5; i++) expect(a[i]! - a[i - 1]!).toBeCloseTo(a[1]! - a[0]!, 6);
    expect(P_LOG_TICKS.filter((t) => t.major).map((t) => t.v)).toEqual([0.1, 1, 10, 100]);
  });
  it("the banner of the steam machine says what of the drops is computed and what is drawn; air keeps its own", () => {
    const s = sceneState(recordedRun("steamTurbine", 4)!, "steamTurbine", 1);
    expect(bannerOf(s)).toContain("only where the computed steam is wet");
    expect(bannerOf(s)).toContain("number, size and motion are a drawing");
    expect(bannerOf(sceneState(recordedRun("turbine", 4)!, "turbine", 1))).toBe(BANNER);
  });
  it("the card names the stage of the first drops and gives the ideal stage beside the real one", () => {
    const run = recordedRun("steamTurbine", 4)!, text = (k: number) => stageCard(run, k).map((r) => r.value).join(" | ");
    expect(text(1)).toContain("the steam is dry");
    expect(text(2)).toContain("the first drops appear in this stage");
    expect(text(3)).toContain("wet from inlet to outlet");
    expect(text(3)).toContain(`ideal stage ${vaporWord(run.stages[2]!.vf_out_isen!)}`);
  });
});

describe("the tint ramp is scaled to the run shown", () => {
  it("lightness rises strictly along the ramp, so a hotter gas is always a lighter tint", () => {
    expect(RAMP_STOPS.length).toBeGreaterThanOrEqual(4);
    let prev = -1;
    for (let i = 0; i <= 100; i++) { const l = lightness(rampRgb(i / 100)); expect(l).toBeGreaterThan(prev); prev = l; }
  });
  it("in every recorded run the tint is strictly monotone in T over the run's own range, and the range is the run's min and max", () => {
    for (const { run } of allRuns()) {
      const s = sceneState(run, "compressor", 1), { lo, hi } = runRange(run);
      expect([s.tLo, s.tHi]).toEqual([lo, hi]);
      expect(tintPosition(lo, lo, hi)).toBe(0);
      expect(tintPosition(hi, lo, hi)).toBe(1);
      if (hi > lo) {
        let prev = -1;
        for (let i = 0; i <= 20; i++) { const l = lightness(rampRgb(tintPosition(lo + ((hi - lo) * i) / 20, lo, hi))); expect(l).toBeGreaterThan(prev); prev = l; }
      }
    }
  });
});

describe("the intercooler is outside the machine", () => {
  it("with coolers the casing has coolers + 1 sections; without, one", () => {
    for (const n of STAGE_COUNTS) {
      expect(casingSections(n, true)).toHaveLength(layout(n, true).coolers.length + 1);
      expect(casingSections(n, false)).toHaveLength(1);
    }
  });
  it("no exchanger shares the rotor axis (it stands off in z) and its x lies in the gap between two sections", () => {
    for (const n of STAGE_COUNTS.filter((k) => k > 1)) {
      const { coolers } = layout(n, true), secs = casingSections(n, true);
      coolers.forEach(([a, b], k) => {
        const ex = exchangerPlacement(a, b);
        expect(Math.abs(ex.z)).toBeGreaterThan(ex.r + STAGES_DRAW.rLarge);
        expect(ex.x).toBeGreaterThan(secs[k]![1] - 1e-9);
        expect(ex.x).toBeLessThan(secs[k + 1]![0] + 1e-9);
      });
    }
  });
});

describe("the card is not drawn over the scene", () => {
  it("the card is a sibling of the scene wrapper, not inside it (no overlay)", () => {
    const run = recordedRun("compressor", 4)!, state = sceneState(run, "compressor", 2);
    const html = renderToString(createElement(MantineProvider, null, createElement(Stages3D, { state, card: stageCard(run, 2), title: "Stage 2 of 4", fallback: null })));
    const sceneStart = html.indexOf('data-testid="stages-scene"'), cardAt = html.indexOf('data-testid="stages-card"');
    expect(sceneStart).toBeGreaterThan(-1);
    expect(cardAt).toBeGreaterThan(-1);
    //  walk the scene wrapper's div nesting: the card must come after it closes
    let depth = 0, i = html.lastIndexOf("<div", sceneStart), end = -1;
    for (const m of html.slice(i).matchAll(/<div\b|<\/div>/g)) { depth += m[0] === "</div>" ? -1 : 1; if (depth === 0) { end = i + m.index! + 6; break; } }
    expect(end).toBeGreaterThan(sceneStart);
    expect(cardAt).toBeGreaterThan(end);

  });
});

describe("the banner, the colour bar and the fallback", () => {
  it("the banner says in two sentences what is the engine's and what is a drawing", () => {
    expect(BANNER).toContain("States computed by the engine");
    expect(BANNER).toContain("a drawing, not to scale");
    expect(BANNER.split(/\.\s+/).length).toBe(2);
  });
  it("the colour bar beside the scene carries the run's range", () => {
    const run = recordedRun("compressor", 4)!, { lo, hi } = runRange(run);
    const html = renderToString(createElement(MantineProvider, null, createElement(Stages3D, { state: sceneState(run, "compressor", 1), card: stageCard(run, 1), title: "t", fallback: null }))).replace(/<!-- -->/g, "");
    expect(html).toContain("stages-scale");
    expect(html).toContain(`${Number(lo.toPrecision(5))} K`);
    expect(html).toContain(`${Number(hi.toPrecision(5))} K`);
    expect(html).toContain("linear-gradient");
  });
  it("the drawing is chosen without WebGL2, the glass with it", () => {
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => null })) })).toBe("fallback");
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => ({}) })) })).toBe("3d");
    expect(chooseView({ webgl2: true, startError: true })).toBe("fallback");
  });
});

describe("labels of fixed screen size", () => {
  it("a label that would cover a higher-ranked one, or leave the picture, is left out", () => {
    const box = (x: number, rank: number) => ({ x, y: 50, w: 40, h: 20, rank });
    expect(visibleBoxes([box(100, 0), box(120, 1), box(200, 1), box(10, 1)], 300, 100)).toEqual([false, true, true, false]);
  });
});
