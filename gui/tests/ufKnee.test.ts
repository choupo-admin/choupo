/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * C1092: the figures of the ultrafiltration chapter that carry the reasoning.  The bench at seven pressures
 * (recorded runs of membrane31), the wall at three of them, the decision between area and wash water, and the
 * last problem.  Each number is tied to its table or to arithmetic by hand.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { UfBenchTool } from "../src/ui/methods/UfBenchTool.js";
import { UF_OPENING, UF_STEPS } from "../src/ui/methods/ufBenchLesson.js";
import { concentrationColour } from "../src/ui/methods/experiments/UfBench.js";
import { KneeExplorer, WallSection, type KneeChoice } from "../src/ui/methods/experiments/UfKnee.js";
import { KNEE, filmProfile, kneeFlux, kneeK, kneeLp, kneeWall, membraneShare, modelCurve } from "../src/ui/methods/experiments/ufKneeModel.js";
import { DecisionSection, costCurve, decisionAt, gridOfCD } from "../src/ui/methods/experiments/UfDecision.js";
import { RUN, declaredCg, declaredK, fluxLMH } from "../src/ui/methods/experiments/ufBenchModel.js";
import { BLANK_COST, defaultInputs, plantPlan } from "../src/ui/methods/experiments/ufPlantModel.js";
import { ufPlantProblems } from "../src/ui/methods/experiments/UfPlant.js";

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a - b) / Math.abs(b), `${a} against ${b}`).toBeLessThan(rel);
const clean = (html: string): void => expect(html).not.toMatch(/NaN|undefined|Infinity/);
const CASE = join(__dirname, "../../tutorials/steady/membranes/membrane31_labstak_below_the_knee");

describe("the bench at seven pressures is the case's output", () => {
  it("has the pressures of the case and the constants of the other bench case", () => {
    expect(KNEE.tmp_bar).toEqual([0.25, 0.5, 1, 1.5, 2, 4, 6]);
    const values = /values\s*\(([^)]*)\)/.exec(readFileSync(join(CASE, "system/outerDict"), "utf8"))![1]!.trim().split(/\s+/).map(Number);
    KNEE.tmp_bar.forEach((t, i) => near(701325 - values[i]!, t * 1e5, 1e-9));
    near(kneeK(), declaredK(), 1e-12);
    expect(KNEE.c_gel_gL).toBe(declaredCg());
  });
  it("gives the flux of the other case where the pressures are the same: one quantity, one value", () => {
    for (const s of KNEE.solutions) for (const t of [2, 4, 6]) near(kneeFlux(s.id, t), fluxLMH(s.id, t, RUN), 2e-5);
  });
  it("stands on the membrane's line below the knee and on the plateau above it", () => {
    for (const s of KNEE.solutions) for (const t of KNEE.tmp_bar) {
      const law = s.c_PEG_gL > 0 ? Math.min(kneeLp() * t, kneeK() * Math.log(KNEE.c_gel_gL / s.c_PEG_gL)) : kneeLp() * t;
      near(kneeFlux(s.id, t), law, 2e-3);
    }
  });
  it("by hand at 20 g/L: 12.2 ln 15 = 33.04, the knee at 1.32 bar", () => {
    const corner = modelCurve(20, 6)[1]!;
    near(corner.y, 12.2 * Math.log(300 / 20), 1e-4);
    near(corner.x, 33.04 / 25, 1e-3);
    expect(kneeFlux("PEG20", 1)).toBeCloseTo(25, 2);
    expect(kneeFlux("PEG20", 1.5)).toBeLessThan(kneeLp() * 1.5 * 0.95);
  });
  it("has the wall of the film law C exp(J/k), never above the gel", () => {
    for (const s of KNEE.solutions.filter((x) => x.wall_gL)) for (const t of KNEE.tmp_bar) {
      const film = s.c_PEG_gL * Math.exp((kneeLp() * t) / kneeK());
      near(kneeWall(s.id, t), Math.min(film, KNEE.c_gel_gL), 2e-3);
    }
    near(kneeWall("PEG20", 1), 20 * Math.exp(25 / 12.2), 1e-3);
    expect(kneeWall("water", 1)).toBeNaN();
  });
});

describe("the exploration figure", () => {
  it("draws at every choice, one mark for each point seen and no curve until it is asked for", () => {
    for (const s of KNEE.solutions) for (const t of KNEE.tmp_bar) {
      const html = wrap(createElement(KneeExplorer, { start: [{ id: s.id, tmp: t }] }));
      clean(html);
      expect(html).not.toContain("<polyline");
      expect(html).toContain("1 of 7 pressures");
    }
  });
  it("shows the model over the points, one curve for each solution seen", () => {
    const all: KneeChoice[] = KNEE.solutions.flatMap((s) => KNEE.tmp_bar.map((tmp) => ({ id: s.id, tmp })));
    const html = wrap(createElement(KneeExplorer, { start: all, model: true }));
    clean(html);
    expect((html.match(/<polyline/g) ?? []).length).toBe(4);
    expect((html.match(/7 of 7 pressures/g) ?? []).length).toBe(4);
  });
  it("keeps the color of a concentration in every figure", () => {
    expect(new Set(KNEE.solutions.map((s) => concentrationColour(s.c_PEG_gL))).size).toBe(4);
  });
});

describe("the membrane in cross-section", () => {
  const html = wrap(createElement(WallSection));
  it("draws three pressures with the wall of the run", () => {
    clean(html);
    expect((html.match(/data-uf-wall="/g) ?? []).length).toBe(3);
    expect(html).toContain("wall 55.7 g/L");
    expect(html).toContain("wall 155 g/L");
    expect((html.match(/>gel layer</g) ?? []).length).toBe(1);
    near(kneeFlux("PEG20", 1) / kneeFlux("PEG20", 0.5), 2, 1e-4);
  });
  it("the membrane uses J/L_p of the pressure, 1.32 of 4 bar", () => {
    near(membraneShare("PEG20", 4), 33.01 / 25, 1e-3);
    expect(html).toContain("only the 1.32 bar of the knee");
    expect(html).toContain("The other 2.68");
  });
  it("the profile runs from the bulk to the wall", () => {
    const p = filmProfile(20, 155);
    near(p[0]!.c, 20, 1e-12); near(p[p.length - 1]!.c, 155, 1e-12);
    near(p[12]!.c, Math.sqrt(20 * 155), 1e-9);
  });
});

describe("the decision of the plant", () => {
  const i = defaultInputs(), free = { ...i, Rs: 0 };
  it("saves 1.4 % of the area and spends 41 % more water when the salt passes freely", () => {
    const d = decisionAt(free, RUN);
    expect(d.lessArea).toBeCloseTo(1.4, 1);
    near(d.moreWater, (d.Ce / d.Cs - 1) * 100, 1e-9);                    // the water is N m/C_D: only C_D moves
    expect(d.moreWater).toBeCloseTo(41, 0);
    near(d.atE.A, 5.072, 1e-3);
    near(d.atE.W, Math.log(50) * (5000 / d.Ce), 1e-9);
  });
  it("draws two panels with an empty sheet and three with a full one", () => {
    const full = { Cref_EUR: 30000, Aref_m2: 1, n_exp: 0.6, capitalCharge_perYr: 0.1, membrane_EUR_m2: 150, membraneLife_yr: 1.5, Pf_bar: 4, QfOverA_LMH: 1000,
      eta: 0.5, elec_EUR_kWh: 0.15, water_EUR_m3: 1, labour_EUR_h: 30, labour_h_cycle: 10, cycles_perYr: 660 };
    for (const [cost, n] of [[BLANK_COST, 2], [full, 3]] as const) for (const Rs of [0, 0.01, 0.3, 0.6, 0.9]) for (const csf_ppm of [20, 200]) {
      const html = wrap(createElement(DecisionSection, { hand: { ...i, Rs, csf_ppm }, valid: true, cost, run: RUN }));
      clean(html);
      expect((html.match(/data-uf-panel=/g) ?? []).length).toBe(n);
    }
    expect(wrap(createElement(DecisionSection, { hand: i, valid: false, cost: BLANK_COST, run: RUN }))).not.toContain("<svg");
    const grid = gridOfCD(free, RUN), dear = costCurve(free, { ...full, water_EUR_m3: 50 }, grid, RUN)!, cheap = costCurve(free, { ...full, water_EUR_m3: 0 }, grid, RUN)!;
    expect(dear.best.x).toBeGreaterThan(cheap.best.x);                   // dear water moves the lowest cost to a later wash
    expect(costCurve(free, BLANK_COST, grid, RUN)).toBeNull();
  });
});

describe("the last problem", () => {
  const p = ufPlantProblems().find((x) => x.n === 12)!, text = p.lines.join(" ");
  it("gives no formula in the statement and separates what is known, assumed and missing", () => {
    expect(p.statement).not.toMatch(/=|ln|exp|proportional/);
    for (const w of ["What can be settled now", "What has to be assumed", "What must be measured"]) expect(text).toContain(w);
  });
  it("its two areas and times are those of k falling as the power 1/3 and 0.8 of the velocity", () => {
    const A = plantPlan({ ...defaultInputs(), Rs: 0 }, 300 / Math.E).A_req_m2;
    for (const b of [1 / 3, 0.8]) {
      expect(text).toContain(`${Number((A * 2 ** b).toPrecision(3))} m²`);
      expect(text).toContain(`${Number(((8 * 2 ** b) / 1.2).toPrecision(3))} h instead of 8`);
    }
    expect(2 ** (1 / 3)).toBeGreaterThan(1.2);
  });
});

describe("the words of the chapter", () => {
  it("explains PEG, 10 kDa, the diavolume and the two rejections where they first appear", () => {
    const body = (n: number): string => (UF_STEPS.find((s) => s.n === n) as { body: string }).body;
    expect(UF_OPENING).toContain("polyethylene glycol");
    expect(UF_OPENING).toMatch(/10 kDa, which means/);
    expect(body(2)).toMatch(/intrinsic rejection compares it with the wall/);
    expect(body(3)).toMatch(/one being as much wash water as the vessel holds/);
    expect(body(1)).toMatch(/wall reaches the gel concentration/);
  });
  it("puts the exploration before the law and the decision before the cost sheet", () => {
    const html = wrap(createElement(UfBenchTool)), at = (s: string): number => { const k = html.indexOf(s); expect(k, s).toBeGreaterThan(0); return k; };
    expect(at("data-uf-explore=")).toBeLessThan(at("data-uf-walls="));
    expect(at("data-uf-walls=")).toBeLessThan(at("data-uf-bench="));
    expect(at("data-uf-plant=")).toBeLessThan(at("data-uf-decision="));
    expect(at("data-uf-decision=")).toBeLessThan(at("data-uf-cost="));
    clean(html);
  });
});
