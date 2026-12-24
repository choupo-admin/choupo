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
  operatingWindow.test.ts -- the chapter `operating-window` (BACKLOG C417).

  THE DEFECTS THIS WOULD CATCH: a recorded equilibrium that breaks an element
  balance or its own constant; a word of the text (which line crosses first,
  that pressure hardly helps SO3, that the best temperature falls as the gas
  reacts, that three products vanish when every reaction may run, that no NO is
  made on cooling) that a new recording contradicts; a card whose equation is
  not the record's or whose window is not the document's; a control that does
  not move the figure.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import table from "../src/ui/methods/operatingWindowTable.json";
import * as F from "../src/ui/methods/operatingWindowFacts.js";
import { CARDS, equationOf, familyOf } from "../src/ui/methods/operatingWindowCards.js";
import { BedsFigure, FIGURE_IDS, HillFigure, LNK_LINES, LnKFigure, PressureFigure, RaceFigure, RivalFigure } from "../src/ui/methods/OperatingWindowFigures.js";
import { EQUATIONS, OperatingWindowTool } from "../src/ui/methods/OperatingWindowTool.js";
import { WINDOW_LIMITS, WINDOW_OPENING, WINDOW_QUIZ, WINDOW_STEPS, WORDS } from "../src/ui/methods/operatingWindowLesson.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(OperatingWindowTool));
const step = (n: number): string => { const s = WINDOW_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const falls = (v: readonly number[]): boolean => v.every((x, i) => i === 0 || x < v[i - 1]!);

/** Atoms C, H, N, O, S of every species of the table. */
const ATOMS: Record<string, Record<string, number>> = {
  N2: { N: 2 }, H2: { H: 2 }, NH3: { N: 1, H: 3 }, SO2: { S: 1, O: 2 }, SO3: { S: 1, O: 3 }, O2: { O: 2 }, NO: { N: 1, O: 1 }, NO2: { N: 1, O: 2 }, water: { H: 2, O: 1 }, CO: { C: 1, O: 1 }, CO2: { C: 1, O: 2 }, methanol: { C: 1, H: 4, O: 1 },
  ethylene: { C: 2, H: 4 }, ethyleneOxide: { C: 2, H: 4, O: 1 }, benzene: { C: 6, H: 6 }, propylene: { C: 3, H: 6 }, cumene: { C: 9, H: 12 }, pDiisopropylbenzene: { C: 12, H: 18 },
};

describe("the recorded rows are chemistry", () => {
  it("each of the eleven reactions balances every element", () => {
    expect(table.reactions.rows.length).toBe(11);
    for (const r of table.reactions.rows) {
      const sum: Record<string, number> = {};
      for (const [s, nu] of Object.entries(r.nu as unknown as Record<string, number>)) for (const [e, n] of Object.entries(ATOMS[s]!)) sum[e] = (sum[e] ?? 0) + nu * n;
      for (const v of Object.values(sum)) expect(v).toBeCloseTo(0, 12);
    }
  });
  it("each printed equation is the recorded reaction", () => {
    const sub = "₀₁₂₃₄₅₆₇₈₉", atoms = (side: string): Record<string, number> => {
      const out: Record<string, number> = {};
      for (const term of side.split(" + ")) {
        const m = /^(?:(\d+|½) )?(.+)$/.exec(term)!, n = m[1] === "½" ? 0.5 : Number(m[1] ?? 1);
        for (const a of m[2]!.replace(/[₀-₉]/g, (d) => String(sub.indexOf(d))).matchAll(/([A-Z])(\d*)/g)) out[a[1]!] = (out[a[1]!] ?? 0) + n * Number(a[2] || 1);
      }
      return out;
    };
    for (const r of table.reactions.rows) {
      const [left, right] = EQUATIONS[r.id as F.ReactionId].split(" = ") as [string, string], want: Record<string, number> = {};
      for (const [s, nu] of Object.entries(r.nu as unknown as Record<string, number>)) if (nu > 0) for (const [e, n] of Object.entries(ATOMS[s]!)) want[e] = (want[e] ?? 0) + nu * n;
      expect(atoms(left)).toEqual(want); expect(atoms(right)).toEqual(want);
    }
  });
  it("each map keeps the ratio of the elements of its feed", () => {
    const ratio = (q: Record<string, number>, a: string, b: string): number => { let x = 0, y = 0; for (const [s, v] of Object.entries(q)) if (ATOMS[s]) { x += v * (ATOMS[s]![a] ?? 0); y += v * (ATOMS[s]![b] ?? 0); } return x / y; };
    for (const q of table.maps.so2) expect(ratio(q, "O", "S")).toBeCloseTo(4.2, 3);
    for (const q of table.maps.no2) expect(ratio(q, "O", "N")).toBeCloseTo((10 + 12) / (10 + 168), 4);
    for (const q of [...table.maps.eoOnly, ...table.maps.eoAll]) expect(ratio(q, "O", "C")).toBeCloseTo(0.5, 4);
    for (const q of table.maps.dialkyl4) expect(ratio(q, "C", "H")).toBeCloseTo(27 / 30, 4);
  });
  it("ammonia against van 't Hoff: the slope of ln K gives the recorded heat within 6 %", () => {
    const k = F.reaction("ammonia"), slope = (k.lnK[1]! - k.lnK[0]!) / (1 / F.T_LNK[1]! - 1 / F.T_LNK[0]!);
    expect(Math.abs(slope * 8.314462618e-3 / F.heatOf("ammonia") - 1)).toBeLessThan(0.06);
  });
  it("ideal ammonia obeys the constant of the first table", () => {
    const T = 500, k = Math.exp(F.lnK("ammonia", T)), t = T - F.KELVIN; expect(t).toBeLessThan(350);
    for (const r of F.NH3.filter((q) => q.t === 450)) expect(F.kFromFractions(r.ideal, r.bar) / F.kFromFractions(F.nh3(450, 10).ideal, 10)).toBeCloseTo(1, 2);
    expect(F.kFromFractions(F.nh3(350, 10).ideal, 10)).toBeLessThan(k);
  });
});

describe("the words of the sections", () => {
  it("1: the window is a word of the chapter, and the opening quotes the documents", () => { expect(WINDOW_STEPS[0]!.defines![0]!.id).toBe("operating-window"); expect(WINDOW_OPENING).toContain("749 to 899 °C"); expect(WINDOW_OPENING).toContain("138 to 345 bar"); });
  it("2: six lines fall and one rises; methanol and ammonia cross below 200 °C; sulfur trioxide near 1050 K; ethylene oxide not", () => {
    expect(LNK_LINES.length).toBe(7);
    for (const id of LNK_LINES) { const v = F.reaction(id).lnK; expect(id === "airNO" ? falls([...v].reverse()) : falls(v)).toBe(true); expect(F.heatOf(id) > 0).toBe(id !== "airNO"); }
    expect(F.c(WORDS.methanolZero)).toBeLessThan(200); expect(F.c(WORDS.ammoniaZero)).toBeLessThan(200); expect(WORDS.methanolZero).toBeLessThan(WORDS.ammoniaZero);
    expect(Math.abs(WORDS.so3Zero - 1050)).toBeLessThan(10); expect(F.crossing("ethyleneOxide")).toBeNull();
    for (const id of ["ammoniaToNO", "ammoniaToN2", "ethyleneBurnt"] as const) for (const v of F.reaction(id).lnK) expect(v).toBeGreaterThan(36);
  });
  it("3: a quarter at 200 bar, little at 10; pressure buys less each time; the gap opens; SO3 needs no pressure", () => {
    expect(WORDS.quarter).toBeGreaterThan(0.25); expect(F.nh3(450, 10).real).toBeLessThan(0.03); expect(F.so2At(700, 1)).toBeGreaterThan(0.98); expect(F.so2At(700, 10) - F.so2At(700, 1)).toBeLessThan(0.012);
    const y = (b: number): number => F.nh3(450, b).real, gap = (b: number): number => F.nh3(450, b).real / F.nh3(450, b).ideal; expect(y(300) - y(200)).toBeLessThan(y(200) - y(100));
    expect(gap(100)).toBeLessThan(gap(200)); expect(gap(200)).toBeLessThan(gap(300)); expect(gap(10)).toBeLessThan(gap(100));
  });
  it("3: methanol condenses at the cold end of 80 and 100 bar only", () => {
    expect(new Set(F.LIQUID.map((r) => r.bar))).toEqual(new Set([80, 100]));
    for (const l of F.LIQUID) for (const r of F.METHANOL) if (r.bar === l.bar && r.t < l.t) expect(r.real).toBeNull();
  });
  it("4: the top falls in height and in temperature with conversion; more pressure lifts the line; the rows match the hill", () => {
    for (const l of F.LOCI) { expect(falls(l.locus.map((q) => q.T))).toBe(true); expect(falls(l.locus.map((q) => q.r))).toBe(true); }
    for (const q of F.locus(200, 0.15) ? F.LOCI[0]!.locus : []) { expect(F.locus(200, q.X).T).toBeGreaterThan(q.T); expect(F.locus(300, q.X).T).toBeGreaterThan(F.locus(200, q.X).T); }
    for (const [h, X] of [[F.HILLS.low, 0.15], [F.HILLS.high, 0.3]] as const) { const top = Math.max(...h.map((q) => q.r)); expect(Math.abs(top / F.locus(200, X).r - 1)).toBeLessThan(0.01); expect(F.zeroRate(h)).toBeGreaterThan(F.locus(200, X).T); }
    expect(Math.abs(F.c(F.locus(200, 0.3).T) - 450)).toBeLessThan(5);
  });
  it("4: the rate vanishes where the equilibrium of the gas says so, within 15 K (a second route)", () => {
    //  15 % of the nitrogen of a 1:3 feed: y = 0.30 / 3.70.  200 atm = 202.65 bar; the real-gas curve, read between 450 and 550 °C, must reach it hotter than 550 °C.  The rate law carries its own
    //  constant (Dyson and Simon) and the curve is SRK on formation data, so the two zeros need not coincide: they stand about 12 K apart.
    expect(0.3 / 3.7).toBeLessThan(F.nh3(550, 200).real); expect(F.c(F.zeroRate(F.HILLS.low))).toBeGreaterThan(550);
    const y = 0.6 / 3.4, a = F.nh3(500, 200).real, b = F.nh3(475, 200).real, t = 475 + 25 * (b - y) / (b - a); expect(Math.abs(F.c(F.zeroRate(F.HILLS.high)) - t)).toBeLessThan(15);
  });
  it("5: each wanted product all but vanishes when every reaction may run", () => {
    expect(F.EO(600).alone).toBeGreaterThan(0.99); expect(F.EO(600).all).toBeLessThan(1e-9); expect(F.GAUZE.noAll / F.GAUZE.nh3All).toBeLessThan(0.001); expect(F.PATHWAYS.all).toBeLessThan(1e-6); expect(F.PATHWAYS.declared).toBeGreaterThan(0.5);
    expect(falls(F.DIALKYL.map((d) => d.twice))).toBe(true); for (const d of F.DIALKYL) expect(d.cumene + d.twice).toBeLessThanOrEqual(1.0001);
  });
  it("6: the beds climb with one slope and stop on the curve, and the absorber moves the curve", () => {
    const s = F.BEDS.series, at = (t: number): number => { const i = F.SO2_CURVE.findIndex((q) => q.t > t), a = F.SO2_CURVE[i - 1]!, b = F.SO2_CURVE[i]!; return a.X + (b.X - a.X) * (t - a.t) / (b.t - a.t); };
    for (let i = 0; i < 4; i++) { expect(Math.abs(at(s[i]!.tOut) - s[i]!.X)).toBeLessThan(0.002); expect(Math.abs((s[i]!.tOut - s[i]!.tIn) / (s[i]!.X - (i ? s[i - 1]!.X : 0)) / F.RISE_PER_X - 1)).toBeLessThan(0.05); }
    expect(s[4]!.tIn).toBe(s[3]!.tIn); expect(1 - s[4]!.X).toBeLessThan((1 - s[3]!.X) / 20); expect(s[2]!.X).toBeLessThan(0.98); expect(s[3]!.X).toBeGreaterThan(0.98);
    const t = F.GAUZE_ZERO - F.KELVIN; expect(t).toBeGreaterThan(F.PUBLISHED.nitric.t[0]); expect(t).toBeLessThan(F.PUBLISHED.nitric.tMax);
  });
  it("6: the heat of the oxide with a quarter burned is the sum by hand", () => { expect(F.eoHeat(0.25)).toBeCloseTo(0.75 * 104.91 + 0.25 * 1322.97, 1); });
  it("7: faster keeps more, slow loses more than half, nothing moves below 1800 K, no NO is made", () => {
    expect(F.STAIRS.length).toBe(5); expect(falls(F.STAIRS.map(F.kept))).toBe(true); expect(F.kept(F.stairAt(1))).toBeLessThan(0.5);
    for (const s of F.STAIRS) { expect(Math.abs(s.steps.find((q) => q.T === 1800)!.kept - F.kept(s))).toBeLessThan(0.005); for (const q of s.steps) expect(q.kept).toBeLessThanOrEqual(1); expect(F.kept(s)).toBeCloseTo(F.lastPpm(s) / F.NOX.hotPpm * s.moles, 3); }
    expect(F.lastPpm(F.STAIRS[0]!)).toBeGreaterThan(F.NOX.hotPpm); expect(F.STAIRS[0]!.moles).toBeLessThan(1);
    for (const d of F.NOX.decay) expect(d.points[d.points.length - 1]!.ppm).toBeLessThan(d.points[0]!.ppm / 1.8);
    expect(F.no2At(500, 1)).toBeGreaterThan(F.no2At(800, 1)); expect(F.airNO(2500)).toBeGreaterThan(F.airNO(1500));
  });
  it("numbers typed in the bodies are inputs of the runs or of the documents", () => {
    const typed = new Set([...WINDOW_STEPS.map((s) => s.body)].join(" ").replace(/\{@[^|]*\|/g, "").match(/\d+(\.\d+)?/g));
    expect([...typed].map(Number).sort((a, b) => a - b)).toEqual([1, 10, 20, 25, 80, 100, 200, 300, 450, 700, 1050, 1800, 2500]);
  });
});

describe("the six cards", () => {
  it("the equation and the family come from the route's record", () => {
    expect(CARDS.map(equationOf)).toEqual(["N₂ + 3 H₂ → 2 NH₃", "NH₃ + 2 O₂ → HNO₃ + H₂O", "SO₂ + ½ O₂ → SO₃", "CO + 2 H₂ → CH₄O", "C₂H₄ + ½ O₂ → C₂H₄O", "C₆H₆ + C₃H₆ → C₉H₁₂"]);
    expect(CARDS.map(familyOf)).toEqual(["synthesis", "oxidation", "oxidation", "synthesis", "oxidation", "alkylation"]);
  });
  it("the converted units are those of the documents", () => {
    const N = F.PUBLISHED.nitric, celsius = (x: number): number => Math.round((x - 32) / 1.8), bar = (psia: number): number => psia * 0.0689476;
    expect([celsius(1380), celsius(1470), celsius(1650), celsius(100)]).toEqual([N.t[0], N.t[1], N.tMax, N.coolTo]);
    expect([bar(58), bar(116), bar(116), bar(203)].map(Math.round)).toEqual([N.oxidizeBar, N.coolBar, N.absorbBar[0], N.absorbBar[1]]); expect(F.PUBLISHED.ammonia.bar).toEqual([138, 345]);
  });
  it("every card answers four questions and names a source; five of six say there is no rate law", () => {
    for (const r of CARDS) for (const v of [r.far, r.fast, r.rival, r.heat, r.published, r.open, r.source]) { expect(v.length).toBeGreaterThan(5); expect(v).not.toMatch(/NaN|undefined/); }
    expect(CARDS.filter((r) => /No rate law/.test(r.fast)).length).toBe(5); expect(CARDS.find((r) => r.id === "cumene")!.published).not.toMatch(/°C|\d bar/);
  });
  it("the recycle ratio is the flow of the loop over its make-up", () => { expect(WORDS.recycle).toBeCloseTo(19735.9 / 8000, 3); });
});

describe("the page, its figures and its controls", () => {
  it("nine sections, ten examples, four problems, seven figures", () => {
    expect(WINDOW_STEPS.length).toBe(9); expect([...page.matchAll(/Example (\d+)\. /g)].map((m) => Number(m[1])).filter((v, i, a) => a.indexOf(v) === i).length).toBe(10);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(4); expect((page.match(/data-route=/g) ?? []).length).toBe(6); expect(FIGURE_IDS.length).toBe(7); expect(page).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("every stored row of the two controls draws another figure", () => {
    expect(new Set([150, 200, 300].map((atm) => html(createElement(HillFigure, { atm })))).size).toBe(3); expect(new Set(F.STAIRS.map((stair) => html(createElement(RaceFigure, { stair })))).size).toBe(5);
  });
  it("figures carry their rows", () => {
    expect((html(createElement(LnKFigure)).match(/data-crossing=/g) ?? []).length).toBe(5); expect((html(createElement(PressureFigure)).match(/data-stops=/g) ?? []).length).toBe(2); expect((html(createElement(RivalFigure)).match(/data-pair=/g) ?? []).length).toBe(3); expect((html(createElement(BedsFigure)).match(/data-bed="after"/g) ?? []).length).toBe(1);
  });
  it("seven questions with four distinct options; the limits name what is not claimed", () => {
    expect(WINDOW_QUIZ.length).toBe(7); for (const q of WINDOW_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); }
    expect(WINDOW_LIMITS.length).toBe(5); expect(step(4)).toMatch(/intrinsic/);
  });
});
