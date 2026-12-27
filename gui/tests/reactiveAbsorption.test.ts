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
  reactiveAbsorption.test.ts -- the chapter `reactive-absorption` (BACKLOG C1065).

  THE DEFECTS THIS WOULD CATCH: a balance of CO2 or hydroxide that a new
  recording no longer closes; a derived film number that no longer returns the
  printed one; a word of the text (which gap is rate, where E leaves Ha, how many
  runs give a number, by how much they are off) that a new recording contradicts;
  a sentence that turns the bound of section 8 into a cause or a validation; a
  figure drawn from something else than the rows; a share of the film (C677) that no
  longer follows from the ends of the film, or an illustrative constant that the page
  forgets to call so.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/reactiveAbsorptionFacts.js";
import { ColumnFigure, DepletionFigure, FilmFigure, HattaFigure, HeightFigure, LadderFigure, ParityFigure, SHARES, ShareFigure, ThreeFilmsFigure, WhereFigure } from "../src/ui/methods/ReactiveAbsorptionFigures.js";
import { REACTIVE_LIMITS, REACTIVE_OPENING, REACTIVE_QUIZ, REACTIVE_STEPS } from "../src/ui/methods/reactiveAbsorptionLesson.js";
import { ReactiveAbsorptionTool } from "../src/ui/methods/ReactiveAbsorptionTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const step = (n: number): string => { const s = REACTIVE_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const page = html(createElement(ReactiveAbsorptionTool));
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="([\\d.]+)"`, "g"))].map((m) => Number(m[1]));
const rel = (a: number, b: number): number => Math.abs(a / b - 1);
const cells = (id: string): Required<F.Cell>[] => F.solved(id).cells as Required<F.Cell>[];

describe("the balances and the derived numbers", () => {
  it("CO2 lost by the gas is carbonate and bicarbonate gained, and hydroxide lost is twice and once that", () => {
    const l = F.LEDGER, c = l.CO3[1]! - l.CO3[0]!, h = l.HCO3[1]! - l.HCO3[0]!, oh = l.OH[0]! - l.OH[1]!;
    expect(rel(c + h, l.gas)).toBeLessThan(1e-4); expect(rel(2 * c + h, oh)).toBeLessThan(1e-4); expect(h / c).toBeLessThan(0.01);
  });
  it("Ha, E and Da come back from the derived film numbers in every cell", () => {
    for (const id of ["base", "m-2", "T07", "rich-10-0.5"]) for (const c of cells(id)) {
      const D = F.solved(id).D; expect(rel(F.thickness(c, D) / F.depth(c, D), c.Ha)).toBeLessThan(2e-3); expect(rel(c.E * c.kL * c.cI, c.J)).toBeLessThan(2e-3);
    }
  });
  it("water leaves saturated, at the ceiling of Henry's law, whatever the height", () => {
    expect(rel(F.waterCeiling(), F.recovery("water-3"))).toBeLessThan(0.005); expect(rel(F.recovery("water-12"), F.recovery("water-3"))).toBeLessThan(0.005);
    expect(rel(F.TOWER.y / F.run("water-3").slope!, F.run("water-3").xOut!)).toBeLessThan(0.005);
  });
  it("transfer units from the end values are the run's, and doubling the cells does not move the answer", () => {
    for (const id of ["base", "half-12", "two-6"]) expect(rel(F.unitsFor(F.recovery(id)), F.solved(id).Nog)).toBeLessThan(0.01);
    expect(rel(F.recovery("grid-80"), F.recovery("base"))).toBeLessThan(1e-3);
  });
  it("the gas-side flux and the simple film agree with the solved film", () => {
    expect(rel(F.TOP.ky * (F.TOP.y - F.TOP.yI), F.TOP.J)).toBeLessThan(0.01); expect(rel(F.BENCH.E, F.C0.E)).toBeLessThan(0.01);
  });
});

describe("the numbers a reader repeats (BACKLOG C1096)", () => {
  it("the moles left at the top are one minus the recovery, in every run with a result; the mole fraction is not", () => {
    for (const id of ["base", "m-2", "rich-10-0.5", ...F.WITH_NUMBER]) { const r = F.solved(id); expect(Math.abs(100 * (1 - F.gasLeft(r.cells[0]!.y, r.yIn)) - r.recovery), id).toBeLessThan(2e-3); }
    const r = F.RICH, y = r.cells[0]!.y; expect(F.f(F.gasLeft(y, r.yIn), 3)).toBe("0.645"); expect(F.f(y / r.yIn, 3)).toBe("0.669"); expect(page).toContain("it is 0.669 of its first value and the moles are 0.645");
    expect(html(createElement(ColumnFigure, { id: "rich-10-0.5", name: "x", height: 3 }))).toContain("not caught: 0.645"); expect(F.upperFace(r.cells, r.cells[0]!)).toBe(0);
  });
  it("the logarithm for still nitrogen gives the flux of the run", () => { expect(rel(F.stagnantFlux(F.TOP.ky, F.TOP.y, F.TOP.yI), F.TOP.J)).toBeLessThan(1e-4); });
  it("the printed factors of a stronger liquid multiply to the printed product", () => {
    const s = F.STRONGER, [a, b, c] = [s.hydroxide, s.salt, s.solubility].map((v) => Number(v.toFixed(3))); expect((a! * b! * c!).toFixed(2)).toBe(s.liquid.toFixed(2)); expect(page).toContain(`= ${F.f(s.liquid, 2)}.`);
    expect((Number(F.solved("m-2").Hog.toFixed(3)) * Number(F.unitsFor(90).toFixed(3))).toFixed(1)).toBe(F.heightFor(90, F.solved("m-2").Hog).toFixed(1));
  });
  it("three films: water level, a straight line with an empty bulk, the printed curve E times steeper; fluxes are D times the slope", () => {
    for (const { id } of F.FILM_STRENGTHS) {
      const q = F.threeFilms(id), p = q.film.profile!, D = F.BASE.D; expect(q.water.cB / q.water.cI).toBeGreaterThan(0.999); expect(q.water.J).toBeLessThan(1e-3 * q.bulk.J);
      expect(rel((D * q.bulk.cI) / q.thickness, q.bulk.J)).toBeLessThan(1e-3); expect(rel(q.film.J, (q.E * D * q.film.cI) / q.thickness)).toBeLessThan(0.01); expect(rel(p[0]!.CO2, q.film.cI)).toBeLessThan(1e-3);
      expect(rel((D * (p[0]!.CO2 - p[1]!.CO2)) / ((p[1]!.s - p[0]!.s) * q.thickness), q.film.J)).toBeLessThan(0.04);
      const h = html(createElement(ThreeFilmsFigure, { id })); expect(h).not.toMatch(/NaN|undefined/); expect((h.match(/data-film-line=/g) ?? []).length).toBe(3); expect((h.match(/data-flux=/g) ?? []).length).toBe(3); expect(h).toContain("a film without reaction");
    }
    expect(rel(F.threeFilms("base").film.J / F.threeFilms("base").bulk.J, 10.73)).toBeLessThan(0.01);
  });
  it("the feed is water with the hydroxide in it: 0.9 kmol/h, 22.5 % of a gas with 20 % CO2, 15 % of one with 30 %", () => { expect(page).toContain("0.5 × 0.5 × 3.6 = 0.9 kmol/h"); expect(page).toContain("after 22.5 % of the CO₂"); expect(page).toContain("which is 15 % of the CO₂"); expect(rel(F.LEDGER.OH[0]!, 0.9)).toBeLessThan(0.03); });
});

describe("the words of the sections", () => {
  it("opening: 0.6 and 45 %, and CO2 dissolves worse in the caustic", () => {
    expect(REACTIVE_OPENING).toContain("0.6 %"); expect(REACTIVE_OPENING).toContain("45 %"); expect(REACTIVE_OPENING).toContain("90 %"); expect(F.lessSoluble()).toBeGreaterThan(5); expect(F.lessSoluble()).toBeLessThan(15);
  });
  it("1: capacity is the first gap and rate the second, and the gas film would allow nearly all", () => {
    const [w, b, c, two, gas] = F.LADDER.map((r) => r.rec); expect(w!).toBeLessThan(b!); expect(b!).toBeLessThan(c!); expect(c!).toBeLessThan(two!); expect(gas!).toBeGreaterThan(99.9);
    expect(step(1)).toMatch(/name is capacity/); expect(step(1)).toMatch(/This is rate/);
  });
  it("2: the share of the gas grows down the bars, and the last two films are almost equal partners", () => {
    for (let i = 1; i < SHARES.length; i++) expect(SHARES[i]!.gas).toBeGreaterThan(SHARES[i - 1]!.gas); expect(SHARES[1]!.gas).toBeLessThan(0.1); expect(SHARES[3]!.gas).toBeGreaterThan(0.4); expect(SHARES[3]!.gas).toBeLessThan(0.6);
  });
  it("3: a tenth of the film is a little more than the reaction depth", () => {
    expect(F.depth(F.C0) / F.thickness(F.C0)).toBeLessThan(0.1); expect(Math.exp(-F.C0.Ha / 10)).toBeLessThan(0.5); expect(Math.exp(-F.C0.Ha / 3)).toBeLessThan(0.05);
    expect(step(3)).toMatch(/tangent and not the path/); expect(step(3)).toContain(`${F.f(100 * F.freeAt(1 / F.C0.Ha) / F.freeAt(0), 0)} %`);
    /* the printed profile falls all the way, along the tangent at first, and its two ends are the values worked back */
    for (let i = 1; i < F.PROFILE.length; i++) expect(F.PROFILE[i]!.CO2).toBeLessThan(F.PROFILE[i - 1]!.CO2 + 1e-12);
    const last = F.PROFILE[F.PROFILE.length - 1]!; expect(rel(F.PROFILE[0]!.CO2, F.C0.cI)).toBeLessThan(0.01); expect(rel(last.OH, F.C0.cOH)).toBeLessThan(0.01); expect(rel(F.PRINTED_THICKNESS, F.thickness(F.C0))).toBeLessThan(0.01);
    expect(last.CO2 / F.PROFILE[0]!.CO2).toBeLessThan(0.001);
  });
  it("4: E is Ha while hydroxide is plentiful, and E times the film coefficient hardly moves with the liquid", () => {
    for (const c of cells("base")) expect(rel(c.E, c.Ha)).toBeLessThan(0.02);
    const p = F.WASHES.map((w) => { const c = cells(w.id)[0]!; return c.E * c.kL; }), a = F.WASHES.map((w) => F.solved(w.id).ae), k = F.WASHES.map((w) => cells(w.id)[0]!.kL);
    expect(Math.max(...p) / Math.min(...p)).toBeLessThan(1.01); expect(a[3]! / a[0]!).toBeGreaterThan(2); expect(k[3]! / k[0]!).toBeGreaterThan(1.4); expect(k[3]! / k[0]!).toBeLessThan(1.6);
    const slow = F.CLOUD.filter((c) => c.Ha < 1.5); expect(slow.length).toBeGreaterThan(0); for (const c of slow) expect(c.E).toBeLessThan(1.8);
    for (const c of F.CLOUD) expect(c.E / c.Ha).toBeLessThan(c.Ha > 3 ? 1.03 : 2);
  });
  it("5: hydroxide and Ha fall all the way, E leaves Ha near 3.5 m, and the limit is close above E in the last cell", () => {
    const c = cells("T07"); for (let i = 1; i < c.length; i++) { expect(c[i]!.cOH).toBeLessThan(c[i - 1]!.cOH); expect(c[i]!.Ha).toBeLessThan(c[i - 1]!.Ha); }
    const leaves = c.find((q) => q.E < 0.9 * q.Ha)!.z; expect(leaves).toBeGreaterThan(3); expect(leaves).toBeLessThan(4);
    expect(F.T7_TOP.Ei).toBeGreaterThan(1000); expect(F.T7_END.E).toBeLessThan(F.T7_END.Ei); expect(F.T7_END.Ei).toBeLessThan(F.T7_END.Ha); expect(F.T7_END.E / F.T7_END.Ei).toBeGreaterThan(0.9);
    const steep = (i: number): number => (c[i]!.cOH - c[i + 1]!.cOH) / (c[i]!.cOH * (c[i + 1]!.z - c[i]!.z)); expect(steep(c.length - 2)).toBeGreaterThan(3 * steep(0));
  });
  it("6: at 0.5 mol/kg the bed works alike; at 0.01 most hydroxide goes and E falls almost to 1; three strengths stop", () => {
    const b = cells("base"), w = cells("m-0.01"); expect(b[b.length - 1]!.cOH / b[0]!.cOH).toBeGreaterThan(0.85); expect(b[b.length - 1]!.E / b[0]!.E).toBeGreaterThan(0.9);
    expect(w[w.length - 1]!.cOH / w[0]!.cOH).toBeLessThan(0.3); expect(w[w.length - 1]!.E).toBeLessThan(1.6);
    expect(F.STRENGTHS.filter((s) => !F.run(s.id).cells).map((s) => s.m)).toEqual([0.0003, 0.001, 0.003]);
  });
  it("7: more bed and more hydroxide pay less and less, and the recorded bed of 12 m brackets 90 %", () => {
    const h = F.HEIGHTS.find((q) => q.id === "film")!.at, gain = h.slice(1).map(([z, id], i) => (F.recovery(id) - F.recovery(h[i]![1])) / (z - h[i]![0])); for (let i = 1; i < gain.length; i++) expect(gain[i]!).toBeLessThan(gain[i - 1]!);
    expect(F.recovery("half-12")).toBeGreaterThan(90); expect(F.recovery("half-6")).toBeLessThan(90); expect(F.recovery("two-6")).toBeLessThan(90); expect(F.unitsFor(90)).toBeCloseTo(2.3, 1);
    /* the hand estimate reads the top cell only */ expect(rel(F.STRONGER.height, F.STRONGER.recorded)).toBeLessThan(0.03); expect(F.STRONGER.solubility).toBeLessThan(1); expect(F.STRONGER.salt).toBeGreaterThan(1);
  });
  it("8: eight of twelve runs give a number; two complete, six high by 4 to 14 points; the scatter does not reach the measurement", () => {
    expect(F.WITH_NUMBER.length).toBe(8); expect(F.WITHOUT).toEqual(["T02", "T03", "T05", "T06"]);
    const full = F.WITH_NUMBER.filter((t) => F.paper(t).measured === 100), rest = F.WITH_NUMBER.filter((t) => F.paper(t).measured < 100); expect(full.length).toBe(2); for (const t of full) expect(F.recovery(t)).toBeGreaterThan(99.9);
    expect(rest.length).toBe(6); for (const t of rest) { expect(F.deviation(t)).toBeGreaterThan(3.5); expect(F.deviation(t)).toBeLessThan(14.5); }
    expect(F.WITH_NUMBER.reduce((a, t) => (F.deviation(t) > F.deviation(a) ? t : a))).toBe("T01"); expect(F.T1_BAND[0]).toBeGreaterThan(F.paper("T01").measured + 5);
    const k = F.FACTORED.map((t) => F.factorFor(t)); expect(Math.min(...k)).toBe(F.factorFor("T10")); expect(Math.max(...k)).toBe(F.factorFor("T09")); expect(Math.max(...k)).toBeLessThan(1);
  });
  it("8: a bound and never a cause; the four stopped runs stay on the page; the source was not read", () => {
    expect(step(8)).toMatch(/does not validate the model/); expect(step(8)).toMatch(/names no cause/); expect(step(8)).toMatch(/paper itself was not read/);
    const said = [step(8), ...REACTIVE_LIMITS.map((l) => l.body)].join(" "); expect(said).not.toMatch(/\b(wrong|too fast|overestimat|to blame|culprit|agrees well)\b/i);
    expect((page.match(/<li>/g) ?? []).length).toBeGreaterThanOrEqual(4); for (const t of F.WITHOUT) expect(page).toContain(`${F.short(t)}, measured`);
  });
  it("9: the hand film gives the printed share, the shares close, and Ha goes with the square root of the constant", () => {
    const h = F.BY_HAND; expect(rel(h.Ha, F.HALFWAY.Ha)).toBeLessThan(1e-3); expect(rel(h.N0, F.HALFWAY.N0)).toBeLessThan(0.01); expect(rel(h.Nd, F.HALFWAY.Nd)).toBeLessThan(0.01); expect(Math.abs(h.share - h.printed)).toBeLessThan(0.3);
    expect(rel((F.HALFWAY.N0 - F.HALFWAY.Nd) * F.HALFWAY.area, F.HALFWAY.film)).toBeLessThan(2e-3);
    for (const kx of F.KX) { const r = F.liquidRun(kx); expect(rel(r.Ha, F.haOf(kx)), String(kx)).toBeLessThan(0.03);
      const sum = r.cells.reduce((s, c) => s + c.film + c.bulk, 0) * (F.LIQUID_BED.Z / r.cells.length); expect(rel(sum, r.film + r.bulk), String(kx)).toBeLessThan(1e-3); }
  });
  it("9: the film does its share of the volume when slow and all when fast; the bulk alone flattens and the whole goes on rising", () => {
    const part = F.KX.map((k) => F.filmPart(F.liquidRun(k))), rec = F.KX.map((k) => F.liquidRun(k).recovery), only = F.KX_BULK.map((k) => F.regime(`bulk-${k}`).recovery);
    for (let i = 1; i < part.length; i++) { expect(part[i]!).toBeGreaterThan(part[i - 1]! - 0.05); expect(rec[i]!).toBeGreaterThan(rec[i - 1]!); }
    expect(Math.abs(part[0]! - 100 * F.liquidRun(F.KX[0]!).filmVolume)).toBeLessThan(0.5); expect(part[part.length - 1]!).toBeGreaterThan(99.9); expect(rec[0]! - F.NO_REACTION).toBeLessThan(3);
    const flat = only[only.length - 1]!; expect(flat - F.regime("bulk-600").recovery).toBeLessThan(2); expect(flat).toBeLessThan(80); expect(rec[rec.length - 1]!).toBeGreaterThan(99);
    for (const k of [0.6, 6]) expect(F.liquidRun(k).recovery - F.regime(`bulk-${k}`).recovery, String(k)).toBeLessThan(1.5); expect(F.MIDDLE.recovery - F.regime("bulk-600").recovery).toBeGreaterThan(5);
    expect(F.KX_BULK).toEqual(expect.arrayContaining([40, 60, 200, 300])); expect(F.KX_BULK.length).toBe(F.KX.length + 2);
  });
  it("9: the constant is called illustrative in the text, on the card and among the limits", () => {
    expect(step(9)).toMatch(/rate constant is illustrative/); expect(step(9)).toMatch(/no measurement stands behind it/); expect(page).toMatch(/the rate constant is illustrative: chosen for the example and never measured/); expect(REACTIVE_LIMITS.some((l) => l.id === "illustrative")).toBe(true);
  });
  it("10: the three ends, and the amine row says what it is", () => {
    expect(F.GAS_NTU).toBeGreaterThan(10); expect(F.run("m-0.001").stopped).toBe("slow"); expect(F.run("rich-20-0.5").stopped).toBeTruthy();
    expect(page).toMatch(/It is not a shipped case/); expect(page).toMatch(/two hypotheses/); expect(page).toMatch(/Nothing measured stands beside it/);
  });
  it("numbers typed in the opening are the case's", () => { expect(F.TOWER).toEqual({ Z: 3, diameter: 0.3, naoh: 0.5, gas: 10, y: 0.01, wash: 0.5 }); expect(rel(F.BASE.yIn, 0.01)).toBeLessThan(1e-6); });
});

describe("the page and its figures", () => {
  it("ten sections with one example each, six problems, quiz of eight, no broken number", () => {
    expect(REACTIVE_STEPS.length).toBe(10); expect([...page.matchAll(/Example (\d+)\. /g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(6); expect(page).not.toMatch(/NaN|undefined|Infinity/);
    expect(REACTIVE_QUIZ.length).toBe(8); for (const q of REACTIVE_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); }
  });
  it("the film figure draws the printed profile, its two ends and two slopes", () => {
    const h = html(createElement(FilmFigure)); expect((h.match(/data-slope=/g) ?? []).length).toBe(2); expect(data(h, "data-profile")).toEqual([F.PROFILE.length]); expect((h.match(/<circle/g) ?? []).length).toBe(2);
    expect(data(h, "data-reach")[0]!).toBeCloseTo((F.thickness(F.C0) * 1e6) / F.C0.E, 6);
  });
  it("bars and dots are the rows", () => {
    expect(data(html(createElement(LadderFigure)), "data-rec")).toEqual(F.LADDER.map((r) => r.rec)); expect(data(html(createElement(ShareFigure)), "data-gas")).toEqual(SHARES.map((s) => s.gas));
    const p = html(createElement(ParityFigure)); expect((p.match(/data-dot=/g) ?? []).length).toBe(8); expect((p.match(/data-cross=/g) ?? []).length).toBe(4); expect((p.match(/data-factored=/g) ?? []).length).toBe(4);
    expect((html(createElement(DepletionFigure)).match(/data-line=/g) ?? []).length).toBe(4); expect((html(createElement(HeightFigure)).match(/data-curve=/g) ?? []).length).toBe(4);
    expect((html(createElement(HattaFigure)).match(/<circle/g) ?? []).length).toBe(F.CLOUD.length);
  });
  it("the figure of film and bulk draws every recorded constant", () => {
    for (const kx of F.KX) { const h = html(createElement(WhereFigure, { kx })); expect(h).not.toMatch(/NaN|undefined/); expect(data(h, "data-film")).toEqual(F.KX.map((k) => F.filmPart(F.liquidRun(k)))); expect(data(h, "data-recovery")).toEqual(F.KX.map((k) => F.liquidRun(k).recovery)); }
  });
  it("every choice of the two controls can be drawn, or says why it stopped", () => {
    for (const id of [...F.STRENGTHS.map((s) => s.id), "rich-10-0.5", ...F.TAGS]) { const r = F.run(id); if (r.cells) expect(html(createElement(ColumnFigure, { id, name: id, height: r.cells[0]!.z + r.cells[r.cells.length - 1]!.z }))).not.toMatch(/NaN|undefined/); else expect(F.stopWords(r)).toMatch(/^stopped/); }
  });
});
