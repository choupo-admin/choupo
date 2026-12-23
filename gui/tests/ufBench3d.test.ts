// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C702 S6: the glass ultrafiltration bench.  Table 3.3 of the design, row by
 *  row: the state the scene draws is the recorded run's, the wall concentration
 *  is the one the case's own golden publishes, and what the run lacks is a
 *  drawing that shows no number.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import {
  BANNER, GAUGE_ARC, GAUGE_MAX_BAR, HOLD_S, T_SCALE, UF_VISUALS, collection, cylinderTag, fluxArrow, gaugeAngle, pegConcentrations, pegScale, pegTint,
  sceneCard, sceneState, sceneTags, soundMap, thermoFraction, wallConcentration,
} from "../src/ui/methods/experiments/ufBench3d/sceneParams.js";
import UfBench3D, { pressures, solutions, ufGrips } from "../src/ui/methods/experiments/ufBench3d/UfBench3D.js";
import { CYLINDER_ML, RUN, declaredCg, declaredK, fluxLMH, isOnPlateau, permeateMLs, readings, rejectionNaClPct } from "../src/ui/methods/experiments/ufBenchModel.js";

const POINTS = RUN.solutions.flatMap((s) => RUN.tmp_bar.map((t) => ({ id: s.id, C: s.c_PEG_gL, t })));
const CASE = join(__dirname, "../../tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl");
const g4 = (v: number): string => String(Number(v.toPrecision(4)));
const visual = (id: string) => UF_VISUALS.find((v) => v.id === id)!;

describe("table 3.3, row by row", () => {
  it("cylinder and stopwatch: permeate flow times time, full at the mark when the stopwatch shows the bench's own reading", () => {
    for (const { id, t } of POINTS) {
      const s = sceneState(id, t);
      expect(s.q).toBe(permeateMLs(id, t)); expect(s.dt).toBe(readings(id, t).dt_s);
      expect(collection(s, s.dt / 2).mL).toBeCloseTo(s.q * s.dt / 2, 12);
      expect(collection(s, s.dt * 0.999).mL).toBeCloseTo(CYLINDER_ML * 0.999, 1);
      expect(collection(s, s.dt)).toEqual({ mL: CYLINDER_ML, s: s.dt, full: true });
      expect(collection(s, s.dt + HOLD_S + 1).s).toBeCloseTo(1, 9);
      expect(cylinderTag(collection(s, s.dt))).toBe(`${CYLINDER_ML} mL\nin ${g4(s.dt)} s`);
    }
  });
  it("balance: a drawing without a number", () => {
    expect(visual("balance").source).toBe("drawing");
    for (const { id, t } of POINTS) expect(JSON.stringify([sceneTags(sceneState(id, t)), sceneCard(sceneState(id, t))])).not.toMatch(/\d g[^/]|kg|mS/);
  });
  it("both gauges read the transmembrane pressure of the point, inside the dial; the card says why they agree", () => {
    for (const { id, t } of POINTS) {
      const s = sceneState(id, t), r = readings(id, t);
      expect([s.Pf, s.Pr]).toEqual([r.Pf_bar, r.Pr_bar]); expect([s.Pf, s.Pr]).toEqual([t, t]);
      expect(sceneTags(s)["gauge-in"]).toContain(`${t} bar`); expect(sceneTags(s)["gauge-out"]).toContain(`${t} bar`);
      expect(sceneCard(s)[0]!.value).toMatch(/drop along the channel lies outside the model/);
    }
    expect(gaugeAngle(0)).toBe(GAUGE_ARC.from); expect(gaugeAngle(GAUGE_MAX_BAR)).toBe(GAUGE_ARC.to); expect(gaugeAngle(GAUGE_MAX_BAR / 2)).toBeCloseTo(0, 12);
    expect(Math.max(...RUN.tmp_bar)).toBeLessThanOrEqual(GAUGE_MAX_BAR);
  });
  it("salt meter: a concentration, tank and permeate, whose rejection is the run's; water shows zero", () => {
    for (const { id, t, C } of POINTS) {
      const s = sceneState(id, t), R = rejectionNaClPct(id, t);
      if (C === 0) { expect([s.cs, s.cp]).toEqual([0, 0]); expect(sceneTags(s)["salt-tank"]).toContain("0 g/L"); continue; }
      expect(s.cs).toBe(RUN.c_NaCl_gL); expect((1 - s.cp / s.cs) * 100).toBeCloseTo(R!, 9);
      expect(sceneTags(s)["salt-permeate"]).toContain(`${g4(s.cp)} g/L`);
    }
  });
  it("tint: logarithmic from the most dilute solution to c_g, in order; water has none", () => {
    expect(pegTint(0)).toBeNull();
    const u = pegConcentrations().map((c) => pegTint(c)!);
    expect(u[0]).toBe(0); expect(pegTint(declaredCg())).toBe(1);
    for (let i = 1; i < u.length; i++) expect(u[i]!).toBeGreaterThan(u[i - 1]!);
    expect(pegScale().hi).toContain(`${declaredCg()} g/L`);
  });
  it("wall: c_g on the plateau, the film model below it, and the enrichment the case's golden publishes", () => {
    const golden = readFileSync(join(CASE, "expected"), "utf8");
    for (const { id, t, C } of POINTS.filter((p) => p.C > 0)) {
      const film = C * Math.exp(fluxLMH(id, t) / declaredK()), w = wallConcentration(id, t);
      expect(isOnPlateau(id, t)).toBe(true); expect(w).toBe(declaredCg());
      expect(Math.abs(film - w) / w).toBeLessThan(0.01);
      //  the engine's Gamma = c_wall/c_bulk - 1, recorded at the base point
      const G = Number(new RegExp(`mod${id}\\s+Gamma_PEG20000_avg\\s+(\\S+)`).exec(golden)![1]);
      expect(Math.abs(C * (1 + G) - w) / w).toBeLessThan(0.01);
    }
    //  a point below its knee: the film model, never above c_g
    const k = 10 * RUN.k_film_ms, below = { ...RUN, k_film_ms: k, solutions: RUN.solutions.map((s) => (s.id === "PEG5" ? { ...s, J_ms: RUN.tmp_bar.map((t) => RUN.A_w_ms_per_bar * t) } : s)) };
    expect(isOnPlateau("PEG5", 2, below)).toBe(false);
    expect(wallConcentration("PEG5", 2, below)).toBeCloseTo(5 * Math.exp((RUN.A_w_ms_per_bar * 2) / k), 9);
    expect(wallConcentration("PEG5", 2, { ...below, k_film_ms: k / 100 })).toBe(declaredCg());
    expect(wallConcentration("water", 6)).toBe(0);
  });
  it("gel: flagged where the flux lies below the clean-membrane line, never for water; the label names it", () => {
    for (const { id, t, C } of POINTS) {
      const s = sceneState(id, t);
      expect(s.gel).toBe(C > 0 ? 1 : 0);
      expect(sceneTags(s).wall).toMatch(C > 0 ? /^gel at the wall/ : /^clean membrane/);
    }
    expect(sceneTags({ ...sceneState("PEG5", 2), gel: 0, Cw: 100 }).wall).toBe("PEG at the wall: 100 g/L");
  });
  it("permeate arrows are as long as the flux; thermometer reads the case's temperature", () => {
    for (const { id, t } of POINTS) expect(fluxArrow(sceneState(id, t).J)).toBeCloseTo(fluxLMH(id, t) / fluxLMH("water", Math.max(...RUN.tmp_bar)), 12);
    const s = sceneState("PEG20", 4);
    expect(s.T).toBeCloseTo(RUN.T_K - 273.15, 12); expect(thermoFraction(s.T)).toBeCloseTo(s.T / (T_SCALE.hi - T_SCALE.lo), 12);
  });
  it("valve, pump, tank level, layer thickness and frame are drawings, and the banner says so", () => {
    for (const id of ["valve wheel", "pump", "tank level", "wall layer thickness, streaks, dots of salt", "hand pump, tie rods, frame, pipes"]) expect(visual(id).source, id).toBe("drawing");
    for (const v of UF_VISUALS) expect(v.source === "drawing", v.id).toBe(v.key === undefined);
    expect(BANNER).toContain("recorded run"); expect(BANNER).toContain("a drawing, not to scale");
  });
  it("sound: the trickle and the hiss follow the run, the pump is steady", () => {
    const a = soundMap(sceneState("water", 6)), b = soundMap(sceneState("PEG80", 6)), c = soundMap(sceneState("water", 2));
    expect(a.trickle!.level!).toBeGreaterThan(b.trickle!.level!); expect(a.hiss!.level!).toBeGreaterThan(c.hiss!.level!); expect(a.pump).toEqual(b.pump);
  });
});

describe("the parts the reader operates", () => {
  it("step through the recorded pressures and solutions, and nothing between them", () => {
    const [p, s] = ufGrips();
    expect(p!.part.kind).toBe("wheel"); expect([p!.min, p!.max, p!.step]).toEqual([0, RUN.tmp_bar.length - 1, 1]);
    expect(pressures().map((_, i) => p!.show!(i))).toEqual([...RUN.tmp_bar].sort((a, b) => a - b).map((t) => `${t} bar`));
    expect([s!.min, s!.max]).toEqual([0, RUN.solutions.length - 1]);
    expect(solutions().map((_, i) => s!.show!(i))).toEqual(["water", ...pegConcentrations().map((c) => `PEG ${c} g/L`)]);
    //  the wheel stands at a different angle at every pressure
    expect(p!.part.kind === "wheel" && p!.part.turns).toBeLessThan(1);
  });
});

describe("the view", () => {
  const html = (id: string, tmp: number): string => renderToString(createElement(MantineProvider, null,
    createElement(UfBench3D, { id, tmp, onSolution: () => {}, onPressure: () => {}, drawing: createElement("p", null, "flow sheet") })));
  it("without WebGL shows the flow sheet, with the banner's numbers in the card", () => {
    const h = html("PEG80", 6), s = sceneState("PEG80", 6);
    expect(h).toContain("flow sheet"); expect(h).toContain("uf-bench-card");
    expect(h).toContain(`${g4(s.dt)} s`); expect(h).toContain("buys no flux");
  });
  it("names no maker and no model of the module", () => {
    const dir = join(__dirname, "../src/ui/methods/experiments");
    for (const f of ["ufBench3d/sceneParams.ts", "ufBench3d/buildUfBench.ts", "ufBench3d/UfBench3D.tsx"]) expect(readFileSync(join(dir, f), "utf8")).not.toMatch(/labstak|\bM20\b|alfa/i);
    for (const { id, t } of POINTS) expect(html(id, t)).not.toMatch(/labstak|\bM20\b|alfa/i);
  });
});
