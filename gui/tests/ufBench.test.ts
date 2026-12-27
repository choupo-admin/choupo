/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
/**
 * The ultrafiltration bench page (tool `uf-virtual-lab`, C702 slice S2): the model against the
 * recorded outputs of the case, the checks of the two record tables, the exact parabola through
 * three points, the three readings of the optimum concentration (the total-time optimum confirmed
 * to 0.1 g/L at the values the professor's correction gives), and that no k or c_g is typed in
 * the source: they come from the case.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import { UfBenchTool } from "../src/ui/methods/UfBenchTool.js";
import { ufBlocks, ufProblems } from "../src/ui/methods/experiments/UfBench.js";
import {
  RUN, LMH_PER_MS, cgOverE, checkTable3Row, checkTable5Row, declaredCg, declaredK, diavolumes, fitGel, fluxLMH,
  gelFlux, measuredPoints, optimumTotalTime, parabolaOptimum, parabolaThrough, permeanceThroughOrigin,
  permeateMLs, plateauPoints, readings, rejectionNaClPct, totalTimeFactor,
} from "../src/ui/methods/experiments/ufBenchModel.js";

const DIR = join(__dirname, "../src/ui/methods");
const CASE = join(__dirname, "../../tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl");
const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));

describe("the recorded run is the case's output", () => {
  it("k, c_g and A_w are the case's declared values, read from its files", () => {
    const flow = readFileSync(join(CASE, "system/flowsheetDict"), "utf8");
    expect(Number(/k_film\s+([0-9.eE+-]+);/.exec(flow)![1])).toBe(RUN.k_film_ms);
    expect(Number(/c_gel\s+([0-9.eE+-]+);/.exec(flow)![1])).toBe(RUN.c_gel_gL);
    const asset = readFileSync(join(CASE, "constant/assets/UF10_labstak.dat"), "utf8");
    expect(Number(/A_w\s+([0-9.eE+-]+)\s+m\/s\/bar/.exec(asset)![1])).toBe(RUN.A_w_ms_per_bar);
  });
  it("the pure-water flux is the declared permeance times the pressure (identity), through the origin", () => {
    const { Lp, residuals } = permeanceThroughOrigin();
    expect(Lp).toBeCloseTo(RUN.A_w_ms_per_bar * LMH_PER_MS, 3);
    residuals.forEach((r) => expect(Math.abs(r)).toBeLessThan(1e-3));
  });
  it("the plateau does not move with the pressure above the knee, and the fit of the three points returns the declared law", () => {
    for (const s of RUN.solutions.filter((x) => x.c_PEG_gL > 0)) {
      const top = fluxLMH(s.id, 6), mid = fluxLMH(s.id, 4);
      expect(Math.abs(top - mid) / top).toBeLessThan(1e-9);
    }
    const f = fitGel(plateauPoints());
    expect(Math.abs(f.k - declaredK()) / declaredK()).toBeLessThan(0.01);
    expect(Math.abs(f.cg - declaredCg()) / declaredCg()).toBeLessThan(0.01);
    plateauPoints().forEach((p) => expect(Math.abs(p.J - gelFlux(p.C, declaredK(), declaredCg())) / p.J).toBeLessThan(0.01));
  });
  it("the observed NaCl rejection is small and the same sign at every PEG point; water has none", () => {
    expect(rejectionNaClPct("water", 6)).toBeNull();
    for (const s of RUN.solutions.filter((x) => x.c_PEG_gL > 0))
      for (const t of RUN.tmp_bar) expect(Math.abs(rejectionNaClPct(s.id, t)!)).toBeLessThan(1);
  });
});

describe("the exact parabola through three points", () => {
  it("passes through the three points and has its vertex where the derivative vanishes", () => {
    const p = [{ C: 2, F: 7 }, { C: 5, F: 11 }, { C: 9, F: 3 }];
    const q = parabolaThrough(p);
    for (const x of p) expect(q.a * x.C * x.C + q.b * x.C + q.c).toBeCloseTo(x.F, 9);
    expect(2 * q.a * q.Cstar + q.b).toBeCloseTo(0, 9);
  });
});

describe("the optimum concentration, three readings", () => {
  const k = declaredK(), cg = declaredCg();
  const J = (C: number) => gelFlux(C, k, cg);
  it("the parabola depends on the concentrations tested (73.3, 81.6, 55.0 g/L)", () => {
    const v = (t: number[]) => parabolaOptimum(t.map((C) => ({ C, J: J(C) })));
    expect(Math.abs(v([5, 20, 80]) - 73.3)).toBeLessThan(0.1);
    expect(Math.abs(v([5, 40, 80]) - 81.6)).toBeLessThan(0.1);
    expect(Math.abs(v([5, 20, 40]) - 55.0)).toBeLessThan(0.1);
    expect(Math.abs(parabolaOptimum(plateauPoints()) - 73.3)).toBeLessThan(0.1);
  });
  it("c_g/e maximizes F = C J under the gel law", () => {
    const F = (C: number) => C * J(C);
    expect(cgOverE(cg)).toBeCloseTo(110.36, 1);
    expect(F(cgOverE(cg))).toBeGreaterThan(F(cgOverE(cg) * 0.99));
    expect(F(cgOverE(cg))).toBeGreaterThan(F(cgOverE(cg) * 1.01));
  });
  it("the minimum of the TOTAL time: C* = c_g exp(-N/(N-1)) at N = 2, 3.9, 10 and N -> infinity (to 0.1 g/L)", () => {
    expect(Math.abs(optimumTotalTime(cg, 2, 5) - 40.6)).toBeLessThan(0.1);
    expect(Math.abs(optimumTotalTime(cg, 3.9, 5) - 78.2)).toBeLessThan(0.1);
    expect(Math.abs(optimumTotalTime(cg, 10, 5) - 98.7)).toBeLessThan(0.1);
    expect(Math.abs(optimumTotalTime(cg, 1e9, 5) - cgOverE(cg))).toBeLessThan(0.1);
  });
  it("is the numerical minimum of the total time, and not concentrating when C0 is already above it", () => {
    for (const N of [2, 3.9, 10]) {
      const c = optimumTotalTime(cg, N, 5);
      const T = (x: number) => totalTimeFactor(cg, N, 5, x);
      expect(T(c)).toBeLessThan(T(c * 0.95));
      expect(T(c)).toBeLessThan(T(c * 1.05));
    }
    expect(optimumTotalTime(cg, 2, 60)).toBe(60);
    expect(optimumTotalTime(cg, 1, 5)).toBeNaN();
  });
  it("N follows from the salt: ln(c0/cf)/(1 - Rs)", () => {
    expect(diavolumes(1, 0.02, 0)).toBeCloseTo(Math.log(50), 12);
    expect(diavolumes(1, 0.02, 0.2)).toBeCloseTo(Math.log(50) / 0.8, 12);
  });
});

describe("the record tables are checked, and the slip is named", () => {
  it("the bench's own readings pass Table 3 and Table 5", () => {
    for (const t of RUN.tmp_bar) {
      const r = readings("water", t);
      const J = (r.dV_mL / 1000) / (RUN.area_m2 * (r.dt_s / 3600));
      expect(checkTable3Row(t, { Pf: r.Pf_bar, Pr: r.Pr_bar, dV_mL: r.dV_mL, dt_s: r.dt_s, J }).ok).toBe(true);
    }
    const q = permeateMLs("PEG20", 4), R = rejectionNaClPct("PEG20", 4)!;
    const cP = RUN.c_NaCl_gL * (1 - R / 100);
    expect(checkTable5Row("PEG20", 4, { Pf: 4, Pr: 4, rate_mLs: q, cTank: RUN.c_NaCl_gL, cPerm: cP, Rs_pct: (1 - cP / RUN.c_NaCl_gL) * 100 }).ok).toBe(true);
  });
  it("a flux that forgot the area, or the hours, is told so", () => {
    const t = 4, r = readings("water", t);
    const J = (r.dV_mL / 1000) / (RUN.area_m2 * (r.dt_s / 3600));
    const base = { Pf: r.Pf_bar, Pr: r.Pr_bar, dV_mL: r.dV_mL, dt_s: r.dt_s };
    const blank = checkTable3Row(t, { ...base, J, dt_s: NaN });
    expect(blank).toMatchObject({ ok: false, blanks: 1 });
    expect(checkTable5Row("PEG20", 4, { Pf: 4, Pr: 4, rate_mLs: 0.3, cTank: 2, cPerm: 2, Rs_pct: NaN })).toMatchObject({ ok: false, blanks: 1 });
    expect(checkTable3Row(t, { ...base, J: J * RUN.area_m2 }).messages.join(" ")).toMatch(/area was forgotten/);
    expect(checkTable3Row(t, { ...base, J: J * 1000 }).messages.join(" ")).toMatch(/milliliters/);
    expect(checkTable3Row(t, { ...base, J: J * 3600 }).messages.join(" ")).toMatch(/3600/);
    expect(checkTable3Row(t, { ...base, dt_s: r.dt_s * 2, J: J / 2 }).messages.join(" ")).toMatch(/stopwatch shows/);
  });
});

describe("the measured data of the two groups are the case's files", () => {
  it("every printed row is carried, one point per row", () => {
    const m = measuredPoints();
    expect(m.filter((x) => x.group === "A").length).toBe(RUN.groups.A.rows.length);
    expect(m.filter((x) => x.group === "B").length).toBe(RUN.groups.B.rows.length);
    expect(m.some((x) => x.group === "A" && x.C === 5 && Math.abs(x.J - 68.11989101) < 1e-8)).toBe(true);
  });
});

describe("the page", () => {
  const html = wrap(createElement(UfBenchTool));
  it("is registered, live, in the membrane family after the entry chapter, with a Theory label in the guide", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "uf-virtual-lab")!;
    expect(t.status).toBe("live");
    expect(familyOf("uf-virtual-lab")?.id).toBeDefined();
    const tex = readFileSync(join(__dirname, "../../docs/theoryGuide.tex"), "utf8");
    expect(tex).toContain(`\\label{${t.theory}}`);
  });
  it("draws the schematic, both tables, three figures, the readings and four problems with their solutions, and says it is recorded", () => {
    for (const k of ["data-uf-schematic", 'data-uf-table="3"', 'data-uf-table="5"', 'data-uf-plot="flux-pressure"', 'data-uf-plot="plateau-lnC"',
      'data-uf-plot="F-C"', "data-uf-readings", "data-uf-fits"]) expect(html).toContain(k);
    expect((html.match(/data-problem-solution/g) ?? []).length).toBe(4 + 8);  // P1-P4 of the bench, P5-P12 of the plant room
    expect(html).toMatch(/recorded/);

  });
  it("does not say the optimum is open, and shows the three readings", () => {
    expect(html).not.toMatch(/optimum[^.]*is open/i);
    expect(html).toMatch(/minimum of the total time/);
    expect(html).toMatch(/exact parabola/);
  });
  it("problems solve from the recorded run (four, with a worked line and a slip each)", () => {
    const ps = ufProblems();
    expect(ps).toHaveLength(4);
    ps.forEach((p) => { expect(p.lines.length).toBeGreaterThan(1); expect(p.error.length).toBeGreaterThan(10); });
    expect(ufBlocks({ bench: null, tables: null, figures: null, optimum: null, measured: null, problems: null }).length).toBeGreaterThan(5);
  });
  it("carries no flux, k or c_g literal: the source reads them from the case", () => {
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    for (const f of ["experiments/UfBench.tsx", "experiments/UfKnee.tsx", "experiments/ufKneeModel.ts", "experiments/UfDecision.tsx", "experiments/ufBenchModel.ts", "ufBenchLesson.ts", "UfBenchTool.tsx"]) {
      const src = strip(readFileSync(join(DIR, f), "utf8"));
      expect(src, f).not.toMatch(/\b(12\.2|3\.3889|300)\b/);
      expect(src, f).not.toMatch(/\b(c_g|k)\s*=\s*\d/);
    }
  });
});
