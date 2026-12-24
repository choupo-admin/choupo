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
  velocityProfile.test.ts -- the chapter `velocity-profile` (BACKLOG C1062).

  THE DEFECTS THIS WOULD CATCH: a word of the text (which liquid costs more, how
  much of the climb is made in the outer fifth, where the water leaves the
  laminar law, when the wall layer sinks under the bumps) that a new recording
  contradicts; a drawn profile whose mean is not the engine's mean velocity or
  whose axis is not the engine's plug; a stored profile that is not the closed
  form of its flow curve; a number typed in the text that the chapter does not
  declare; a figure that breaks at one of the eight velocities.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/velocityProfileFacts.js";
import { ClimbFigure, CurvesFigure, FrictionFigure, PlugFigure, PressureFigure, ProfilesFigure, RingsFigure, StressFigure, WallFigure } from "../src/ui/methods/VelocityProfileFigures.js";
import { PROFILE_LIMITS, PROFILE_OPENING, PROFILE_QUIZ, PROFILE_STEPS } from "../src/ui/methods/velocityProfileLesson.js";
import { VelocityProfileTool } from "../src/ui/methods/VelocityProfileTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(VelocityProfileTool));
const step = (n: number): string => PROFILE_STEPS.find((s) => s.n === n)!.body;
const close = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1)).toBeLessThan(rel);
const each = (fn: (l: F.LaminarId, v: string, p: F.Profile) => void): void => { for (const l of F.THREE) for (const [v, p] of Object.entries(F.PROFILES[l])) fn(l, v, p); };
const slope = (l: F.LiquidId, a: string, b: string): number => Math.log(F.row(l, b).dP / F.row(l, a).dP) / Math.log(Number(b) / Number(a));

describe("the recorded runs", () => {
  it("one tube, eight velocities for each liquid, the question's velocity among them", () => {
    expect(F.TUBE.D).toBe(0.04); expect(F.TUBE.L).toBe(500); expect(F.SPEEDS.length).toBe(8); expect(F.SPEEDS).toContain(F.ASKED);
    for (const l of F.LIQUIDS) for (const v of F.SPEEDS) expect(F.row(l, v).v).toBeCloseTo(Number(v), 6);
  });
  it("a profile is stored for every laminar run of the three liquids and for no other", () => {
    for (const l of F.THREE) expect(Object.keys(F.PROFILES[l]).map(Number).sort((a, b) => a - b)).toEqual(F.rowsOf(l).filter((r) => r.regime === 0).map((r) => Number(r.v.toFixed(6))));
  });
  it("the wall stress the engine publishes is the balance of forces on its pressure drop", () => { for (const l of ["polymer", "clay"] as const) for (const r of F.rowsOf(l)) close(r.tauW!, F.wallStress(r.dP), 1e-6); });
  it("the flow curves are the textbook's formulas", () => { close(F.POWER.m, 3, 1e-3); close(F.POWER.n, 0.5, 1e-3); close(F.CLAY.m, 0.83, 1e-3); close(F.CLAY.n, 0.5, 1e-3); expect(F.YIELD).toBe(17); });
});

describe("the profiles close on the engine, by a second route", () => {
  it("the mean of the stored points is the engine's mean velocity", () => { each((l, v, p) => close(F.meanOf(p), F.row(l, v).v, 2e-4)); });
  it("the clay's axis moves at the engine's plug velocity, and flat out to the plug's radius", () => {
    for (const [v, p] of Object.entries(F.PROFILES.clay)) { const r = F.row("clay", v); close(p.u[0]!, r.plugU!, 1e-5); close(F.uAt(p, 0.98 * r.yieldRatio!), r.plugU!, 1e-5); expect(F.uAt(p, Math.min(0.99, r.yieldRatio! + 0.1))).toBeLessThan(0.999 * r.plugU!); close(r.plugR!, r.yieldRatio! * F.TUBE.D / 2, 1e-6); }
  });
  it("glycol and polymer follow the closed form of a power law at every point", () => {
    each((l, _v, p) => { if (l === "clay") return; const n = l === "glycol" ? 1 : 0.5; p.u.forEach((u, i) => expect(Math.abs(u / p.mean - ((3 * n + 1) / (n + 1)) * (1 - (i / 100) ** (1 + 1 / n)))).toBeLessThan(2e-3)); });
  });
  it("the clay follows the closed form of its law outside the plug", () => {
    each((l, _v, p) => { if (l !== "clay") return; const { m, n } = { m: 0.83, n: 0.5 }, e = 1 + 1 / n, amp = (0.02 / p.tauW) * m ** (-1 / n) / e;
      p.u.forEach((u, i) => { const over = Math.max(0, p.tauW * i / 100 - F.YIELD); expect(Math.abs(u - amp * ((p.tauW - F.YIELD) ** e - over ** e))).toBeLessThan(4e-3 * p.mean); }); });
  });
  it("glycol: the pressure drop is the laminar law; polymer: the power-law formula", () => {
    for (const r of F.rowsOf("glycol").filter((q) => q.regime === 0)) close(r.dP, F.laminarDrop(F.FLUIDS.glycol.mu!, r.v), 1e-3);
    for (const r of F.rowsOf("polymer")) close(r.dP, (4 * 500 / 0.04) * 3 * ((2.5 / 2) * (8 * r.v / 0.04)) ** 0.5, 1e-3);
  });
  it("every laminar run has f Re = 64, and the runs beyond lie above the line", () => {
    for (const q of F.LAMINAR) close(q.r.f * q.r.Re, 64, 1e-3); for (const q of F.BEYOND) expect(q.r.f * q.r.Re).toBeGreaterThan(64.5);
    const re = F.LAMINAR.map((q) => q.r.Re); expect(Math.log10(Math.max(...re) / Math.min(...re))).toBeGreaterThan(4);
  });
});

describe("the words of the sections", () => {
  it("opening: three pressure drops, 8 bar is too little for the clay, twice the polymer flow costs the square root of two", () => {
    expect(PROFILE_OPENING).toContain("0.85 bar"); expect(PROFILE_OPENING).toContain("14.7 bar"); expect(PROFILE_OPENING).toContain("16.8 bar"); expect(PROFILE_OPENING).toContain("41 %"); expect(F.START).toBeCloseTo(8.5e5, 3);
    close(F.row("polymer", "1").dP / F.row("polymer").dP, Math.SQRT2, 1e-3);
  });
  it("1: slopes 1, one half, almost flat, and the late rise of glycol and water", () => {
    close(slope("glycol", "0.01", "0.5"), 1, 2e-3); close(slope("polymer", "0.01", "2"), 0.5, 2e-3); expect(slope("clay", "0.01", "2")).toBeLessThan(0.2); expect(slope("glycol", "0.5", "1")).toBeGreaterThan(1.3); expect(slope("water", "0.01", "0.02")).toBeCloseTo(1, 2); expect(slope("water", "0.5", "1")).toBeGreaterThan(1.7);
  });
  it("4: three rings are exact for the glycol and a few percent short for the polymer", () => {
    for (const q of F.rings("glycol")) close(q.sum, q.exact, 1e-4); const p = F.rings("polymer"); for (const q of p) expect(q.sum).toBeLessThan(q.exact); const gap = 1 - p[2]!.sum / p[2]!.exact; expect(gap).toBeGreaterThan(0.03); expect(gap).toBeLessThan(0.05);
    expect(p[2]!.exact - p[2]!.sum - (p[1]!.exact - p[1]!.sum)).toBeGreaterThan(0.5 * (p[2]!.exact - p[2]!.sum));
  });
  it("5: axis over mean is 2, 1.667 and grows with the flow for the clay", () => {
    each((l, _v, p) => { if (l === "glycol") close(p.u[0]! / p.mean, 2, 1e-4); if (l === "polymer") close(p.u[0]! / p.mean, 5 / 3, 1e-3); });
    const r = F.rowsOf("clay").map((q) => q.plugU! / q.v); for (let i = 1; i < r.length; i++) expect(r[i]!).toBeGreaterThan(r[i - 1]!);
  });
  it("6: in the outer fifth a third, a half and most of the climb", () => {
    const [a, b, c] = F.THREE.map((l) => F.climb(F.at(l), 0.8)); expect(Math.abs(a! - 1 / 3)).toBeLessThan(0.04); expect(Math.abs(b! - 0.5)).toBeLessThan(0.03); expect(c!).toBeGreaterThan(0.8); close(a!, 0.36, 1e-3); close(b!, 1 - 0.8 ** 3, 5e-3);
  });
  it("6: the textbook's wider pipe: 110 and 41.3 kPa, 2.2 m/s on the axis", () => { expect(F.BOOK.narrow.dP / 1e3).toBeCloseTo(110.1, 1); close(F.BOOK.wide.dP / F.BOOK.narrow.dP, (25 / 37) ** 2.5, 1e-3); });
  it("7: the plug shrinks as the flow grows and never vanishes; book's rounding explains its wall stress", () => {
    const r = F.rowsOf("clay").map((q) => q.yieldRatio!); for (let i = 1; i < r.length; i++) expect(r[i]!).toBeLessThan(r[i - 1]!); expect(r[r.length - 1]!).toBeGreaterThan(0.4); expect((17 / 0.58).toFixed(2)).toBe("29.31"); expect(F.row("clay").tauW!.toFixed(2)).toBe("29.34");
  });
  it("8: the clay at 4 m/s and the undeclared turbulent polymer stop past 2100", () => { expect(PROFILE_STEPS[7]!.note).toMatch(/below 2100 and a Newtonian liquid below 2300/); expect(Number(F.STOPPED.clay4.Re)).toBeGreaterThan(2100); expect(Math.max(...F.LAMINAR.filter((q) => q.l !== "polymer" && q.l !== "clay").map((q) => q.r.Re))).toBeLessThan(2300); });
  it("9: water parts from the laminar law near 0.05 m/s; the layer thins and sinks under the bumps between 1 and 2 m/s", () => {
    const over = F.rowsOf("water").map((r) => [r.v, r.dP / F.laminarDrop(F.MU_WATER, r.v)] as const); for (const [v, k] of over) if (v < 0.045) close(k, 1, 1e-3); else expect(k).toBeGreaterThan(1.1);
    const t = (v: string): number => 1e6 * F.wallLayer(F.row("water", v)).thickness; expect(t("0.5")).toBeGreaterThan(t("1")); expect(t("1")).toBeGreaterThan(46); expect(t("2")).toBeLessThan(46);
    const w = F.wallLayer(F.row("water", "1")), x = w.thickness / 0.02; expect(w.edge).toBeCloseTo(0.28, 2); expect(2 * (1 - (1 - x) ** 2)).toBeCloseTo(0.015, 3); expect(100 * x).toBeLessThan(0.5);
  });
  it("9 and quiz: a smooth tube at the same Reynolds number is also far above the laminar law (Blasius)", () => { const re = F.row("water", "1").Re; expect((0.3164 / re ** 0.25) / (64 / re)).toBeGreaterThan(14); });
  it("10: most of the clay's pressure is spent before anything moves", () => { expect(F.START / F.row("clay").dP).toBeGreaterThan(0.5); });
});

describe("what is typed, and what is said about it", () => {
  it("the numbers in the running text are declared by the chapter or elementary", () => {
    const typed = new Set([...PROFILE_STEPS.map((s) => s.body), PROFILE_OPENING].join(" ").match(/\d+(\.\d+)?/g));
    expect([...typed].sort()).toEqual(["0.05", "0.5", "0.85", "1", "14.7", "16.8", "17", "1955", "2", "2100", "40", "41", "500", "64", "7", "8"].sort());
  });
  it("model liquids, a profile that is not the simulator's, no turbulent profile", () => {
    expect(step(1)).toMatch(/No measurement of them was made/); expect(PROFILE_LIMITS[0]!.body).toMatch(/Nothing in the chapter is held to a measurement/); expect(PROFILE_STEPS[4]!.note).toMatch(/computed for this chapter/); expect(PROFILE_LIMITS.find((l) => l.id === "turbulent")!.body).toMatch(/not drawn/);
  });
  it("section numbers named in the text are the right ones", () => { expect(step(2)).toMatch(/Section 7 returns/); expect(PROFILE_STEPS[6]!.title).toMatch(/waits for a push/); expect(step(4)).toMatch(/Section 2 gives the stress/); });
  it("four distinct options per question, one of them correct", () => { for (const q of PROFILE_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); for (const n of [...q.steps, q.hintStep!]) expect(PROFILE_STEPS.some((s) => s.n === n)).toBe(true); } expect(PROFILE_QUIZ.length).toBe(7); });
});

describe("the page and its figures", () => {
  it("ten sections, ten examples, four problems", () => {
    expect(PROFILE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); expect([...page.matchAll(/Example (\d+)\. [A-Z]/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(4); expect(page).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("every figure draws at every recorded velocity", () => {
    for (const v of F.SPEEDS) for (const fig of [CurvesFigure, ProfilesFigure, PlugFigure]) expect(html(createElement(fig, { v }))).not.toMatch(/NaN|undefined|Infinity/);
    for (const fig of [PressureFigure, StressFigure, RingsFigure, ClimbFigure, FrictionFigure, WallFigure]) expect(html(createElement(fig))).not.toMatch(/NaN|undefined|Infinity/);
  });
});
