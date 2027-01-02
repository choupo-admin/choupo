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
  The chapter `extractor-hardware` (BACKLOG C218, C219).  Balances and formulas
  are recomputed here from the recorded rows by a second route, and the words
  of the lesson are held to those rows.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  ALLOWED, AT_180, BASE, BY_SPEED, CASCADE, CURVES, CURVE_VK, DESIGN, DIAMETERS, DOUBLED, DROPS, EFFICIENCY, HEIGHT, HETS_HIGH, HETS_LOW, HETS_RUN, MEAN_VK, NEAREST, OWN_HIGH, OWN_LOW, PAIR, PARTS, READ_HETS, RUNS, RUN_SECTION, SOLVENT, STOP, STREAMS, TENSION,
  TESTS, TEST_D_HIGH, TEST_D_LOW, TOLUENE, TOTAL_M3, VKS, areaOf, cascade, curve, design, diameterAt, drop, f, holdupOff, phiFlood, ratio, run, settler, slip, units, type CurveId, type DesignRow,
} from "../src/ui/methods/extractorHardwareFacts.js";
import { DESIGN_ROWS, DesignFigure, DiameterFigure, FloodFigure, HetsFigure, IdealStageFigure, StagesFigure, type Known } from "../src/ui/methods/ExtractorHardwareFigures.js";
import { EXTRACTOR_LIMITS, EXTRACTOR_OPENING, EXTRACTOR_QUIZ, EXTRACTOR_STEPS } from "../src/ui/methods/extractorHardwareLesson.js";
import { ExtractorHardwareTool } from "../src/ui/methods/ExtractorHardwareTool.js";

const G = 9.80665;
const say = (n: number): string => EXTRACTOR_STEPS.find((s) => s.n === n)!.body.replace(/\s+/g, " ");
const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const near = (a: number, b: number, rel: number): void => { expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(rel); };

describe("the engine's runs", () => {
  it("each accepted cascade closes its acid balance", () => {
    for (const c of CASCADE) {
      expect(Math.abs(c.closure)).toBeLessThan(1e-6);
      expect(c.recovery).toBeGreaterThan(0.9); expect(c.recovery).toBeLessThan(1);
    }
    const w = STREAMS, acid = (s: { kg: number; w: { aceticAcid: number } }): number => s.kg * s.w.aceticAcid;
    near(w.feed.kg + w.solvent.kg, w.extract.kg + w.raffinate.kg, 2e-5);
    near(acid(w.feed) + acid(w.solvent), acid(w.extract) + acid(w.raffinate), 5e-4);
    near(acid(w.extract) / (acid(w.feed) + acid(w.solvent)), cascade(5).recovery, 5e-4);
  });
  it("recovery grows with the stages, 8 is absent and nothing starts at one stage", () => {
    CASCADE.slice(1).forEach((c, i) => { expect(c.recovery).toBeGreaterThan(CASCADE[i]!.recovery - 1e-6); });
    expect(CASCADE.map((c) => c.N)).toEqual([2, 3, 4, 5, 6, 7, 9, 10]);
    expect(STOP.N).toBe(8); expect(() => cascade(8)).toThrow();
    expect(html(createElement(StagesFigure))).not.toContain('data-dot="8"');
  });
  it("more solvent recovers more and widens the density difference", () => {
    SOLVENT.slice(1).forEach((s, i) => { expect(s.recovery).toBeGreaterThan(SOLVENT[i]!.recovery); expect(s.difference).toBeGreaterThan(SOLVENT[i]!.difference); });
  });
  it("a declared HETS is multiplied by the stages and nothing else", () => { near(HETS_RUN.height, 5 * HETS_RUN.value, 1e-4); expect(HETS_RUN.value).toBe(NEAREST.hets); });
});

describe("the arithmetic of the vessel, by a second route", () => {
  it("each drop is in balance: weight less buoyancy equals drag", () => {
    for (const r of [...DROPS]) {
      const d = r.d / 1000, u = r.u / 1000, Re = (PAIR.rho * u * d) / PAIR.mu, CD = (24 / Re) * (1 + 0.15 * Re ** 0.687);
      near((Math.PI / 6) * d ** 3 * PAIR.drho * G, (CD * Math.PI * d * d * PAIR.rho * u * u) / 8, 2e-3);
      near(r.stokes / 1000, (PAIR.drho * G * d * d) / (18 * PAIR.mu), 1e-3); near(r.seconds, 0.5 / u, 1e-3); expect(Re).toBeLessThan(1000);
    }
  });
  it("the top of every curve is where the formula says", () => {
    for (const c of CURVES) {
      let best = 0, at = 0;
      for (let p = 0.0005; p < 0.999; p += 0.0005) { const v = CURVE_VK * p * (1 - p) - (p / (1 - p)) * c.Vcf; if (v > best) { best = v; at = p; } }
      expect(Math.abs(at - c.phif)).toBeLessThan(1e-3); near(best, c.Vdf, 1e-3); near(c.Vcf / c.Vdf, c.R, 1e-3); near(phiFlood(c.R), c.phif, 1e-3);
      near(slip(c.Vdf, c.Vcf, c.phif), CURVE_VK * (1 - c.phif), 2e-3);
    }
  });
  it("each design carries its flow and its holdup satisfies the slip relation on the working side", () => {
    for (const k of ["solvent", "water"] as const) for (const r of DESIGN[k].rows as readonly DesignRow[]) {
      near(DESIGN[k].Qd / 3600 / r.area, (r.part * r.Vdf) / 1000, 2e-3); near((Math.PI * r.D ** 2) / 4, r.area, 2e-3);
      near(slip(r.part * r.Vdf, r.part * r.Vcf, r.phi), r.VK * (1 - r.phi), 3e-3); expect(r.phi).toBeLessThan(DESIGN[k].phif);
    }
    for (const VK of VKS) for (const p of PARTS) near(diameterAt("solvent", VK, p), design("solvent", VK, p).D, 2e-3);
  });
  it("scale lengths, settlers and unit counts", () => {
    for (const q of TENSION) near(q.length / 1000, Math.sqrt(q.sigma / 1000 / ((q.heavy - q.light) * G)), 1e-3);
    const s = settler(0.1); near(s.volume, (TOTAL_M3 * drop(0.1).seconds) / 3600, 1e-9); near(s.floor * 0.5, s.volume, 1e-9);
    expect([units(5, 0.75), units(5, 0.99), units(5, 0.15), units(5, 0.02)]).toEqual([7, 6, 34, 250]);
    expect(EFFICIENCY).toEqual({ mixerSettler: [0.75, 0.99], perforatedPlate: [0.02, 0.15] });
  });
});

describe("the measured rows", () => {
  it("slip, characteristic velocity and surface follow from the printed flows, drop sizes and holdups", () => {
    near(RUN_SECTION, (Math.PI * 0.113 ** 2) / 4, 1e-3);
    for (const r of RUNS) {
      near(r.Vd, r.Qd / 3.6 / 1000 / RUN_SECTION, 2e-3); near(r.Vc, r.Qc / 3.6 / 1000 / RUN_SECTION, 2e-3);
      near(r.slip, slip(r.Vd, r.Vc, r.phi), 2e-3); near(r.VK, r.slip / (1 - r.phi), 2e-3); near(r.area, areaOf(r.phi, r.d32), 1e-3); near(r.area, r.areaPrinted, 0.02);
    }
    for (const r of BY_SPEED) near(r.slip, r.slipPrinted, 0.015);
  });
  it("one characteristic velocity gives the seven holdups back within ten per cent", () => {
    expect(AT_180).toHaveLength(7); expect(BY_SPEED.map((r) => r.rpm)).toEqual([140, 160, 180, 200]);
    near(MEAN_VK, AT_180.reduce((a, r) => a + r.VK, 0) / 7, 1e-3); expect(holdupOff).toBeGreaterThan(0.08); expect(holdupOff).toBeLessThan(0.1);
    for (const r of AT_180) near(slip(r.Vd, r.Vc, r.phiFromMean!), MEAN_VK * (1 - r.phiFromMean!), 3e-3);
    expect(Math.max(...AT_180.map((r) => r.phiFromMean! / r.phi))).toBe(run(7).phiFromMean! / run(7).phi);
  });
  it("faster stirring: more surface, slower drops, more metal", () => {
    BY_SPEED.slice(1).forEach((r, i) => { const b = BY_SPEED[i]!; expect(r.area).toBeGreaterThan(b.area); expect(r.VK).toBeLessThan(b.VK); expect(r.extracted).toBeGreaterThan(b.extracted); });
  });
  it("the test columns with the chapter's own liquids give diameters inside the declared range", () => {
    expect(TESTS).toHaveLength(7);
    const both = STREAMS.feed.kg + STREAMS.solvent.kg, lb = 0.45359237 / 0.3048 ** 2, printed = [2140, 2140, 2140, 3800, 3340, 4100, 8100], inches = [3.9, 5.1, 3.7, 5.5, 2.2, 9, 10];
    TESTS.forEach((q, i) => { near(q.load, printed[i]! * lb, 1e-3); near(q.hets, inches[i]! * 0.0254, 1e-3); near((q.load * Math.PI * q.D ** 2) / 4, both, 2e-3); });
    expect(TEST_D_LOW).toBeGreaterThan(0.95 * design("solvent", 100).D); expect(TEST_D_HIGH).toBeLessThan(design("solvent", 20).D);
    expect(Math.min(...READ_HETS.filter((h) => h.own).map((h) => h.low))).toBe(OWN_LOW); expect(Math.max(...READ_HETS.filter((h) => h.own).map((h) => h.high))).toBe(OWN_HIGH);
  });
});

describe("the words", () => {
  const D = (vk: number, c: "solvent" | "water" = "solvent"): string => f(design(c, vk).D, 1);
  it("opening and sections 1 to 3", () => {
    expect(EXTRACTOR_OPENING).toContain(`${f(100 * cascade(5).recovery, 1)} %`);
    expect(say(1)).toContain(`fifth stage adds ${f(100 * (cascade(5).recovery - cascade(4).recovery), 1)} points, the sixth ${f(100 * (cascade(6).recovery - cascade(5).recovery), 1)}`);
    expect(cascade(10).recovery).toBeLessThan(0.998); expect(cascade(10).recovery - cascade(7).recovery).toBeLessThan(5e-4); expect(f(100 * STREAMS.solvent.w.aceticAcid, 1)).toBe("0.1");
    expect(say(1)).toContain("no result was accepted for 8");
    expect(say(2)).toContain(`${f(STREAMS.extract.m3, 1)} m³/h at the feed end and the water ${f(STREAMS.feed.m3, 1)} m³/h`);
    const a = design("solvent", 50), b = design("water", 50);
    expect(say(2)).toContain(`the holdup is ${f(100 * a.phi, 1)} % with solvent drops and ${f(100 * b.phi, 0)} % with water drops`); expect(say(2)).toContain(`${f(areaOf(a.phi, 2), 0)} m² or ${f(areaOf(b.phi, 2), 0)} m²`);
    const two = drop(2); expect(say(3)).toContain(`promises ${f(two.stokes, 0)} mm/s, and the full drag law gives ${f(two.u, 0)} mm/s`); expect(say(3)).toContain(`factor of ${f(two.stokes / two.u, 1)}`);
    expect(f(drop(0.1).u, 0)).toBe("1"); expect(say(3)).toContain("It sizes no extractor");
  });
  it("sections 4 to 6", () => {
    expect(say(4)).toContain(`One value, ${f(MEAN_VK, 0)} mm/s`); expect(say(4)).toContain(`falls from ${f(run(1).VK, 0)} to ${f(run(4).VK, 0)} mm/s`);
    expect(CURVES.map((c) => c.R)).toEqual([...CURVES.map((c) => c.R)].sort((x, y) => x - y)); CURVES.slice(1).forEach((c, i) => { expect(c.Vdf).toBeLessThan(CURVES[i]!.Vdf); expect(c.phif).toBeLessThan(CURVES[i]!.phif); });
    expect(say(6)).toContain(`give ${D(100)}, ${D(50)} and ${D(20)} m`); expect(say(6)).toContain(`this range, ${D(100)} to ${D(20)} m`); expect(f(drop(3).u / 10, 0)).toBe("10");
    expect(say(6)).toContain(`would need ${f(TEST_D_LOW, 1)} to ${f(TEST_D_HIGH, 1)} m`); expect(TESTS.map((q) => q.load / 1000).every((v) => v > 9.9 && v < 40)).toBe(true);
    expect(f(Math.sqrt(5), 1)).toBe("2.2"); const s = areaOf(design("water", 50).phi, 2) / areaOf(design("solvent", 50).phi, 2); expect(s).toBeGreaterThan(0.45); expect(s).toBeLessThan(0.55);
  });
  it("sections 7 to 9", () => {
    const a = run(1), b = run(4);
    expect(say(7)).toContain(`from ${f(a.d32, 1)} to ${f(b.d32, 1)} mm`); expect(say(7)).toContain(`grows ${f(b.area / a.area, 1)} times`); expect(say(7)).toContain(`from ${f(a.extracted, 0)} to ${f(b.extracted, 0)} %`);
    expect(say(7)).toContain(`falls by ${f(100 * (1 - b.VK / a.VK), 0)} %`); expect(say(7)).toContain(`${f(100 * (Math.sqrt(a.VK / b.VK) - 1), 0)} % wider`);
    expect(say(8)).toContain(`${f(OWN_LOW, 2)} to ${f(OWN_HIGH, 2)} m`); expect(say(8)).toContain(`five stages in ${f(5 * OWN_LOW, 1)} to ${f(5 * OWN_HIGH, 1)} m`); expect(say(8)).toContain(`up to ${f(HETS_HIGH, 1)} m`); expect(f(HETS_LOW, 2)).toBe("0.05");
    expect(say(8)).toContain(`${f(NEAREST.hets, 2)} m in the one ${f(NEAREST.width, 0)} mm wide`); near(0.5 / NEAREST.hets, 2, 0.15);
    const l = TOLUENE.liquids; expect(say(8)).toContain(`about ${f(1000 * (l.water.tension - l.toluene.tension), 0)} mN/m, and the measured value is ${TENSION[0]!.sigma}`);
    const s = settler(0.1); expect(say(9)).toContain(`hold ${f(s.volume, 1)} m³ each, and seven of them ${f(7 * s.volume, 0)} m³`); expect(say(9)).toContain(`holds ${f(design("solvent", 20).area * 2.5, 0)} m³`);
    const low = ratio(1); expect(say(9)).toContain(`by ${f(ratio(2).difference, 0)} kg/m³ here, and by ${f(low.rhoWater - low.rhoSolvent, 0)} with half`); expect(drop(0.5).seconds).toBeLessThan(35); expect(drop(0.05).seconds).toBeGreaterThan(1800);
    expect(say(9)).toContain(`${D(100)} to ${D(20)} m wide`); expect(say(9)).toContain(`at most ${f(OWN_HIGH, 2)} m`);
  });
});

describe("the page", () => {
  const page = html(createElement(ExtractorHardwareTool)), text = page.replace(/<[^>]+>/g, " ");
  it("ten cards, nine sections, five solved problems, seven questions, and no broken number", () => {
    expect(page.match(/data-card="/g)).toHaveLength(10); expect(EXTRACTOR_STEPS).toHaveLength(9); expect(page.match(/data-problem="/g)).toHaveLength(5); expect(page.match(/Worked solution/g)).toHaveLength(5);
    expect(EXTRACTOR_QUIZ).toHaveLength(7); expect(EXTRACTOR_LIMITS).toHaveLength(6); expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("both controls draw at each of their positions", () => {
    for (const id of ["0.2", "solvent", "1", "water", "5"] as CurveId[]) expect(html(createElement(FloodFigure, { on: id }))).toContain(`${f(curve(id).Vdf, 1)} mm/s`);
    for (const p of PARTS) expect(html(createElement(DiameterFigure, { part: p }))).toContain(`${f(design("solvent", 20, p).D, 2)} m`);
    expect(html(createElement(HetsFigure, { own: true })).match(/data-hets="own"/g)).toHaveLength(4); expect(html(createElement(HetsFigure, { own: false })).match(/data-hets="other"/g)).toHaveLength(3);
  });
  it("the design fills up in the order of the chapter, with the values of the facts and none before its section", () => {
    const at = [...page.matchAll(/data-design-stage="(\d)"/g)].map((m) => Number(m[1])); expect(at).toEqual([1, 2, 3, 4, 5]);
    for (const known of at as Known[]) {
      const svg = html(createElement(DesignFigure, { known })), words = svg.replace(/<[^>]+>/g, " "); expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      expect((svg.match(/not yet<\/td>/g) ?? []).length).toBe(DESIGN_ROWS.filter((q) => q.from > known).length); for (const q of DESIGN_ROWS) if (q.from > known) expect(words).not.toContain(q.value);
    }
    expect(DESIGN_ROWS.every((q) => q.from <= 5)).toBe(true); expect(html(createElement(IdealStageFigure))).not.toMatch(/NaN|undefined/);
  });
  it("its velocities, diameters and height by hand: range and middle case", () => {
    ALLOWED.forEach((v, i) => { near((DESIGN.solvent.Qd / 3600 / (v / 1000)) * 4 / Math.PI, DIAMETERS[i]! ** 2, 3e-3); }); near(ALLOWED[1]!, 0.5 * design("solvent", BASE.VK).Vdf, 1e-9); expect(HEIGHT).toBe(2.5);
    const say5 = DESIGN_ROWS.map((q) => q.value).join(" | "); expect(say5).toContain("1.0 to 2.3 m; 1.44"); expect(say5).toContain("5 × 0.5 = 2.5 m"); expect(say5).toContain("99.5 %");
    const svg = html(createElement(DesignFigure, { known: 5 })), halves = [...svg.matchAll(/data-half="([\d.]+)"/g)].map((m) => 2 * Number(m[1])); near(Math.min(...halves), design("solvent", 100).D, 1e-9); near(Math.max(...halves), design("solvent", 20).D, 1e-9);
  });
  it("twice both flows: twice the section, root two of the diameter, and a height that is only assumed", () => {
    near(DOUBLED.D, Math.SQRT2 * design("solvent", BASE.VK).D, 2e-3); near((2 * DESIGN.solvent.Qd) / 3600 / DOUBLED.area, (0.5 * design("solvent", BASE.VK).Vdf) / 1000, 2e-3); expect(text).toContain("2.04 m"); expect(NEAREST.hets).toBeGreaterThan(3 * OWN_LOW); expect(text).toContain("Nothing computed here says so");
  });
  it("every example begins with the unknown it finds, and no table counts sweeps", () => { expect(page.match(/The unknown is /g)).toHaveLength(9); expect(text).not.toMatch(/sweep/); });
  it("says which liquids were measured and that the slip is recomputed", () => {
    expect(page).toContain("Kerosene drops in a nitrate solution, not MIBK in water"); expect(EXTRACTOR_STEPS[3]!.note).toContain("recomputed from the printed flows and holdups");
  });
});
