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
/*---------------------------------------------------------------------------*\
  ufOptimalControl.test.ts -- the chapter `uf-optimal-control` (BACKLOG C1009).

  THE DEFECTS THIS WOULD CATCH: a hand sum of an example that a new recording no
  longer meets; a word of the text (which switch is least, why the two plans
  differ, that the valley is flat, that the poor design loses seconds and
  promises hours) that a new recording contradicts; a reading or a fit shown
  without the word synthetic; c_g/e computed on the page instead of read from
  the unit; a course's accepted range on the page; a figure drawn from something
  else than the rows.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/ufOptimalControlFacts.js";
import { AfternoonFigure, FIGURE_IDS, FitsFigure, FrontFigure, PressureFigure, ProductFigure, PromiseFigure, RoutesFigure, TimesFigure } from "../src/ui/methods/UfOptimalControlFigures.js";
import { UFOC_LIMITS, UFOC_QUIZ, UFOC_STEPS } from "../src/ui/methods/ufOptimalControlLesson.js";
import { P1, UfOptimalControlTool, handFit } from "../src/ui/methods/UfOptimalControlTool.js";
import { cgOverE, declaredCg } from "../src/ui/methods/experiments/ufBenchModel.js";
import { ENGINE_PLANT } from "../src/ui/methods/experiments/ufPlantEngine.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const step = (n: number): string => { const s = UFOC_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const page = html(createElement(UfOptimalControlTool));
const text = page.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="(-?[\\d.e-]+)"`, "g"))].map((m) => Number(m[1]));
const near = (a: number, b: number, rel: number): void => { expect(Math.abs(a / b - 1), `${a} beside ${b}`).toBeLessThan(rel); };
const E = F.GEL_OVER_E, best = F.recipe("thenConc", E);

describe("the hand sums meet the runs", () => {
  it("1: the volumes and the washes", () => {
    for (const end of ["last", "thenConc"] as const) for (const r of F.GRID[end]) { near(F.MASS / r.at, r.V, 1e-5); near(r.N * r.V, r.water, 1e-3); }
    const N = F.diavolumesByHand(F.TASK.salt0, F.TASK.saltEnd); near(best.N, N, 0.007); expect(best.N).toBeGreaterThan(N); near(F.FIRST.N, N, 0.003);
  });
  it("2: each solution leaves the water line where its plateau says", () => {
    for (const id of ["c5", "c20", "c80"] as const) { const top = F.BENCH[F.BENCH.length - 1]![id]; for (const r of F.BENCH) near(r[id], Math.min(r.water, top), 1e-6); }
    for (const r of F.BENCH) near(r.water, F.LP * r.tmp, 1e-6);
  });
  it("3: the line through two mean readings is near the fit, and 5 % on the last reading moves the poor design much more", () => {
    const a = handFit("A"), b = handFit("B"); near(a.fit.cg, F.FITS.A.cg, 0.06); near(b.fit.cg, F.FITS.B.cg, 0.03);
    expect(a.off.cg / a.fit.cg - 1).toBeGreaterThan(0.15); expect(b.off.cg / b.fit.cg - 1).toBeLessThan(0.07);
  });
  it("4: the summit of C J by the gel law, at its corner below k/L_p, and the flux there equal to k", () => {
    for (const p of [5, 1]) { near(F.law(p).best, E, 1e-6); near(F.law(p).max, E * F.K, 1e-6); expect(F.law(p).passed).toBe(1); }
    near(F.law(0.4).best, F.cornerByHand(0.4), 1e-5); expect(F.law(0.4).best).toBeGreaterThan(E); near(F.plateauByHand(E, F.K, F.CG), F.K, 1e-6);
  });
  it("5: the wash time, the constant climb, the formula of the last wash and the flatness", () => {
    for (const r of F.GRID.thenConc) near(F.washByHand(r.N, r.at, F.plateauByHand(r.at, F.K, F.CG)), r.t2, 1e-3);
    const late = F.recipe("thenConc", 200); for (const r of F.GRID.thenConc) near(r.t1 + r.t3, late.t1, 1e-5);
    near(F.least("last").at, F.LAST_BY_HAND, 0.03);
    for (const c of [90, 100, 120, 130]) expect(Math.abs(F.recipe("thenConc", c).t2 / best.t2 - 1 - F.flatByHand(c))).toBeLessThan(0.0015);
  });
  it("7: the area for eight hours, by proportion and by a run", () => { near(F.AREA_RUN.m2, F.areaFor(best.t, F.TASK.budget), 1e-5); near(F.AREA_RUN.t, F.TASK.budget, 1e-5); });
  it("8: the test on the bench", () => {
    const a = F.AFTERNOON; near(a.V0 * a.C0 / a.at, a.V, 1e-3); expect(Math.abs(a.kept - Math.exp(-1))).toBeLessThan(0.003); near(F.plateauByHand(a.C0, F.lmh(F.FITS.B.k), F.FITS.B.cg), a.J0, 1e-3);
    expect(a.t1).toBeGreaterThan(1.8); expect(a.t1).toBeLessThan(2.2); expect(a.t - a.t1).toBeLessThan(1); expect(a.t).toBeLessThan(4);
  });
  it("every recipe closed its balance and met the salt of the product", () => {
    for (const r of [...F.GRID.last, ...F.GRID.thenConc]) { expect(r.closure).toBeLessThan(1e-9); near(r.salt, F.TASK.saltEnd, 1e-4); }
    for (const r of F.GRID.thenConc) near(r.C, F.TASK.final, 1e-4);
  });
});

describe("the words of the sections", () => {
  it("1: washing first is the worst by far, the other two are below ten hours and 200 L", () => {
    expect(F.FIRST.t).toBeGreaterThan(20); expect(F.FIRST.water).toBeGreaterThan(3900); for (const r of [best, F.recipe("thenConc", 200)]) { expect(r.t).toBeLessThan(10); expect(r.water).toBeLessThan(200); }
  });
  it("3: both lines fit well, one interval is several times the other", () => {
    expect(F.FITS.A.rms).toBeLessThan(0.04); expect(F.FITS.B.rms).toBeLessThan(0.04); expect(F.FITS.A.cg_ci / F.FITS.B.cg_ci).toBeGreaterThan(4);
    for (const d of ["A", "B"] as const) expect(Math.abs(F.FITS[d].cg - F.CG)).toBeLessThan(F.FITS[d].cg_ci);
  });
  it("5: the least rows of the two plans, and the band of one percent", () => {
    expect(F.least("thenConc").at).toBe(110); expect(3600 * (best.t - F.least("thenConc").t)).toBeLessThan(1); expect(F.least("last").at).toBe(80); expect(F.LAST_BY_HAND).toBeLessThan(E);
    const low = F.least("thenConc").t; for (const r of F.GRID.thenConc) expect(r.t / low < 1.01, String(r.at)).toBe(r.at >= 85 && r.at <= 130);
    for (const end of ["last", "thenConc"] as const) { const t = F.GRID[end].map((r) => r.t), i = t.indexOf(Math.min(...t)); for (let j = 1; j < t.length; j++) expect(Math.sign(t[j]! - t[j - 1]!)).toBe(j <= i ? -1 : 1); }
  });
  it("6: seconds lost, hours promised; the short bar misses the rig, and the text says so", () => {
    for (const d of ["A", "B"] as const) { expect(3600 * F.regret(F.MODELS[d].comes)).toBeLessThan(15); expect(F.regret(F.MODELS[d].comes)).toBeGreaterThan(0); }
    const span = (d: F.DesignId): number => F.MODELS[d].promised[0]!.t - F.MODELS[d].promised[2]!.t; expect(span("A")).toBeGreaterThan(1.5); expect(Math.abs(span("B"))).toBeLessThan(0.25);
    expect(Math.min(...F.MODELS.B.promised.map((r) => r.t))).toBeGreaterThan(F.MODELS.B.comes.t); expect(step(6)).toMatch(/just outside the short bar/);
    expect(Math.abs(F.MODELS.A.promised[1]!.t - F.MODELS.B.promised[1]!.t)).toBeLessThan(0.02);
    expect(step(6)).toMatch(/One assumption is hidden/);
  });
  it("7: the front begins at the least row; later switches trade time for water", () => {
    const fr = F.front("thenConc"); expect(fr[0]!.at).toBe(110); expect(fr[fr.length - 1]!.at).toBe(200); expect(F.within(9).at).toBe(170);
    for (let i = 1; i < fr.length; i++) { expect(fr[i]!.t).toBeGreaterThan(fr[i - 1]!.t); expect(fr[i]!.water).toBeLessThan(fr[i - 1]!.water); }
  });
});

describe("what the page may not say", () => {
  it("the readings are called synthetic in the sections, the cards and the limits that use them", () => {
    for (const n of [3, 6]) expect(step(n)).toMatch(/synthetic/i);
    for (const id of ["fit", "price", "compare"]) { const i = page.indexOf(`data-card="${id}"`), j = page.indexOf("data-card=", i + 10); expect(page.slice(i, j > 0 ? j : undefined), id).toMatch(/synthetic/i); }
    expect(UFOC_LIMITS.find((l) => l.id === "synthetic")!.body).toMatch(/No batch of the page was compared with a measured one/); expect(html(createElement(FitsFigure))).toMatch(/synthetic/);
  });
  it("no accepted range, no grade", () => { expect(text).toMatch(/gives no range in which a result is right/); expect(text).not.toMatch(/accepted range|within the accepted|\bmarks\b out of|\bgrade\b/i); });
  it("no price is stated", () => { expect(text).not.toMatch(/€|EUR|USD|\$\d/); expect(UFOC_LIMITS.map((l) => l.id)).toContain("cost"); });
  it("c_g/e is the unit's number, here and in the bench chapter", () => {
    expect(cgOverE(declaredCg())).toBe(ENGINE_PLANT.c_gelOverE_gL); near(E, ENGINE_PLANT.c_gelOverE_gL, 1e-6); near(E, F.CG / Math.E, 1e-6); expect(() => cgOverE(250)).toThrow();
  });
  it("no number on the page carries more than five significant digits", () => {
    const long = (text.replace(/doi:\S+/g, " ").match(/\d+\.\d+|\d+/g) ?? []).filter((n) => n.replace(".", "").replace(/^0+/, "").length > 5); expect(long, long.join(" ")).toEqual([]);
  });
});

describe("the page and its figures", () => {
  it("eight example cards, six problems with their solutions, seven questions, eight sections", () => {
    expect((page.match(/data-card="/g) ?? []).length).toBe(9); for (let n = 1; n <= 8; n++) expect(text).toContain(`Example ${n}. `);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(6); expect(UFOC_QUIZ).toHaveLength(7); expect(UFOC_STEPS).toHaveLength(8);
    for (const q of UFOC_QUIZ) expect(new Set(q.options).size).toBe(4);
  });
  it("problem 1 places its best concentration above its last reading, as its solution says", () => {
    const p = F.twoPoints(P1.a, P1.b); expect(p.cg / Math.E).toBeGreaterThan(P1.b.C); expect(p.cg / Math.E).toBeLessThan(1.6 * P1.b.C);
  });
  it("problem 6: the lower gel concentration also lengthens the climb by about 6 %, the lower k by 11 %", () => {
    const a = F.AFTERNOON, cg = a.at * Math.exp(0.9), climb = (c: number): number => { let t = 0; const n = 4000, h = (a.at - a.C0) / n; for (let i = 0; i < n; i++) { const C = a.C0 + (i + 0.5) * h; t += h / (C * C * Math.log(c / C)); } return t; };
    near(a.J, F.lmh(F.FITS.B.k), 1e-4); expect(climb(cg) / climb(F.FITS.B.cg)).toBeGreaterThan(1.055); expect(climb(cg) / climb(F.FITS.B.cg)).toBeLessThan(1.065); expect(1 / 0.9 - 1).toBeCloseTo(0.11, 2); expect(text).toMatch(/about 6 % longer/); expect(text).toMatch(/11 % longer/);
  });
  it("every figure is on the page", () => { for (const id of FIGURE_IDS) expect(page).toContain(`data-figure="${id}"`); });
  it("links to the chapters it does not redraw", () => { const lead = UFOC_STEPS.map((s) => s.leadsTo?.tool); for (const t of ["uf-virtual-lab", "batch-membrane", "least-squares"]) expect(lead).toContain(t); });
  it("the blurb fits a card", () => { const b = METHOD_TOOLS.find((t) => t.id === "uf-optimal-control")!.blurb; expect(b.length).toBeLessThanOrEqual(90); expect(b.split(/\s+/).length).toBeLessThanOrEqual(12); });
  it("no figure holds a NaN, at any choice of the three controls", () => {
    const bad = /NaN|undefined|Infinity/;
    for (const el of [RoutesFigure, PressureFigure, FitsFigure, PromiseFigure, AfternoonFigure]) expect(html(createElement(el))).not.toMatch(bad);
    for (const p of [5, 1, 0.4]) expect(html(createElement(ProductFigure, { tmp: p }))).not.toMatch(bad);
    for (const r of F.GRID.last) { expect(html(createElement(FrontFigure, { at: r.at }))).not.toMatch(bad); for (const end of ["last", "thenConc"] as const) expect(html(createElement(TimesFigure, { end, at: r.at }))).not.toMatch(bad); }
  });
  it("the figures draw the rows", () => {
    expect(data(html(createElement(TimesFigure, { end: "last", at: 60 })), "data-total")).toEqual([F.recipe("last", 60).t]);
    expect(data(html(createElement(FitsFigure)), "data-reading")).toEqual([...F.DESIGNS.A, ...F.DESIGNS.B].map((r) => r.J)); expect(data(html(createElement(ProductFigure, { tmp: 0.4 })), "data-summit")).toEqual([F.law(0.4).best]);
    expect(data(html(createElement(FrontFigure, { at: 80 })), "data-front")).toEqual(F.front("thenConc").map((r) => r.at));
  });
});
