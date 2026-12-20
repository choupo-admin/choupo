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
  steamDistillation -- the chapter "Steam distillation" (tool id
  `steam-distillation`, BACKLOG C674).

  WHAT THESE TESTS HOLD.
    (a) the generated table equals the case's `expected` file, its component
        records and its pair record, cell by cell;
    (b) the physics the chapter asserts, on the engine's rows: two liquids below
        the bracket and vapour above it, the three-phase boiling below both pure
        boiling points, the hand rule within a kelvin of the engine and below it,
        the vapour richer in benzene than the charge;
    (c) the page arithmetic recomputed by hand;
    (d) one quantity, one value: the bracket of the opening equals the table's,
        the steam ratio of Example 3 equals the worked solution's;
    (e) the wiring and the rendered page.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { SteamDistillationTool, problemSolutions, steamDistBlocks } from "../src/ui/methods/SteamDistillationTool.js";
import {
  ABOVE_ROWS, FLAT_ROWS, MEASURED, MOLAR_MASS, PSAT_ROWS, STEAMDIST_WITNESS, STILLS, aboveRow, bracket, cell, chargeBenzene, firstVapour,
  flatLine, handRule, leverVapour, measuredT_K, pressure, psatRow, psatTable, pureBoiling, steamPerKg, waterMassPercent,
} from "../src/ui/methods/steamDistillationFacts.js";
import { STEAMDIST_LIMITS, STEAMDIST_PROBLEMS, STEAMDIST_QUIZ, STEAMDIST_STEPS } from "../src/ui/methods/steamDistillationLesson.js";
import table from "../src/ui/methods/steamDistillationTable.json";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const CASE = join(ROOT, "tutorials", STEAMDIST_WITNESS);

describe("(a) the table is the case's golden rows and records", () => {
  const expected = readFileSync(join(CASE, "expected"), "utf-8").split("\n").map((l) => l.trim().split(/\s+/));
  it("every csv cell of the table is a csv row of `expected`, and every csv row is in the table", () => {
    const rows = expected.filter((p) => p[0] === "csv");
    expect(rows.length).toBeGreaterThan(80);
    let n = 0;
    for (const p of rows) {
      const [row, col] = [p[2]!.slice(0, p[2]!.indexOf(":")), p[2]!.slice(p[2]!.indexOf(":") + 1)];
      expect(cell(p[1]!.replace(/\.csv$/, ""), Number(row), col)).toBe(Number(p[3]));
      n += 1;
    }
    const inTable = Object.values(table.csv as Record<string, Record<string, Record<string, number>>>)
      .reduce((s, f) => s + Object.values(f).reduce((t, r) => t + Object.keys(r).length, 0), 0);
    expect(inTable).toBe(n);
  });
  it("the molar masses are the MW lines of the two sealed component records", () => {
    for (const c of ["water", "benzene"] as const) {
      const txt = readFileSync(join(CASE, "constant", "components", `${c}.dat`), "utf-8");
      expect(Number(/^MW\s+([0-9.]+)\s*;/m.exec(txt)![1])).toBe(MOLAR_MASS[c]);
    }
  });
  it("the quoted measurement is on the line of the pair record the table names", () => {
    const line = readFileSync(join(ROOT, "tutorials", MEASURED.file), "utf-8").split("\n")[MEASURED.line - 1]!;
    expect(line).toContain(`water + benzene, ${MEASURED.T_C} C, ${MEASURED.water_wt_percent} weight per cent of water`);
    expect(line).toContain("Judged, not fitted");
  });
  it("the pressures are the ones the two scans declare", () => {
    const dict = readFileSync(join(CASE, "system", "propsDict"), "utf-8");
    expect(dict).toMatch(/name\s+boil_atm;[^}]*?state\s+\{ P 101325 Pa;/s);
    expect(pressure(STILLS.atm)).toBe(101325);
    expect(dict).toMatch(/name\s+boil_50kPa;[^}]*?state\s+\{ P 50 kPa;/s);
    expect(pressure(STILLS.low)).toBe(50000);
  });
});

describe.each(Object.values(STILLS))("(b) the physics on the engine's rows, still $id", (s) => {
  it("two liquids and no vapour at the lower grid value, vapour and no benzene-rich liquid at the next", () => {
    expect(cell(s.boil, s.lastLL, "V")).toBe(0);
    expect(cell(s.boil, s.lastLL, "L1") + cell(s.boil, s.lastLL, "L2")).toBeCloseTo(1, 9);
    expect(firstVapour(s).V).toBeGreaterThan(0.5);
    expect(cell(s.boil, s.firstV, "L2")).toBe(0);
    expect(s.firstV).toBe(s.lastLL + 1);
    expect(bracket(s).hi - bracket(s).lo).toBeLessThan(0.06);
  });
  it("the composition scan is flat inside the gap and agrees with the bracket of the phase-split scan", () => {
    const rows = FLAT_ROWS.map((r) => flatLine(s, r));
    for (const r of rows) { expect(r.T).toBe(rows[0]!.T); expect(r.yA).toBe(rows[0]!.yA); }
    expect(flatLine(s).T).toBeGreaterThan(bracket(s).lo);
    expect(flatLine(s).T - bracket(s).hi).toBeLessThan(0.03);
    expect(Math.abs(flatLine(s).yA - firstVapour(s).yA)).toBeLessThan(2e-3);
  });
  it("the three-phase boiling is below the boiling point of each pure liquid", () => {
    const p = pureBoiling(s);
    expect(bracket(s).hi).toBeLessThan(p.benzene);
    expect(bracket(s).hi).toBeLessThan(p.water);
  });
  it("the hand rule lies below the engine's bracket by less than half a kelvin", () => {
    const h = handRule(s);
    expect(h.T).toBeLessThan(bracket(s).lo);
    expect(bracket(s).hi - h.T).toBeLessThan(0.5);
    expect(h.water + h.benzene).toBeCloseTo(pressure(s), 6);
  });
  it("the vapour is richer in benzene than the charge and its two fractions add up to one", () => {
    const v = firstVapour(s);
    expect(v.yA).toBeGreaterThan(chargeBenzene());
    expect(v.yA + v.yW).toBeCloseTo(1, 9);
    expect(Math.abs(v.yA - handRule(s).yA)).toBeLessThan(0.02);
  });
  it("the engine's vapour fraction is the lever rule's, less the benzene left in the water", () => {
    const v = firstVapour(s);
    expect(leverVapour(chargeBenzene(), v.yA)).toBeGreaterThan(v.V);
    expect(leverVapour(chargeBenzene(), v.yA) - v.V).toBeLessThan(2e-3);
  });
});

describe("(b') the measured boiling point and the rows above the plateau", () => {
  it("the engine's bracket is within a tenth of a kelvin of the measured boiling point the record quotes", () => {
    const b = bracket(STILLS.atm);
    expect(Math.abs((b.lo + b.hi) / 2 - measuredT_K())).toBeLessThan(0.1);
  });
  it("the engine's condensate is within half a mass per cent of the measured one", () => {
    const v = firstVapour(STILLS.atm);
    expect(Math.abs(waterMassPercent(v.yW, v.yA) - MEASURED.water_wt_percent)).toBeLessThan(0.5);
  });
  it("above the plateau the vapour grows and leans in benzene, down to the charge", () => {
    const rows = ABOVE_ROWS.map(aboveRow);
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i]!.T).toBeGreaterThan(rows[i - 1]!.T);
      expect(rows[i]!.V).toBeGreaterThan(rows[i - 1]!.V);
      expect(rows[i]!.yA).toBeLessThan(rows[i - 1]!.yA);
    }
    expect(rows[rows.length - 1]!.V).toBe(1);
    expect(chargeBenzene()).toBeCloseTo(0.5, 9);
  });
  it("the lower pressure lowers the boiling temperature and enriches the vapour in benzene", () => {
    expect(bracket(STILLS.low).hi).toBeLessThan(bracket(STILLS.atm).lo);
    expect(firstVapour(STILLS.low).yA).toBeGreaterThan(firstVapour(STILLS.atm).yA);
  });
});

describe("(c) the page arithmetic, by hand", () => {
  it("the sum row is the two vapour pressures added, and the table has every row of the scan", () => {
    const rows = psatTable();
    expect(rows.length).toBe(PSAT_ROWS);
    for (const r of rows) expect(r.sum).toBe(r.water + r.benzene);
    expect(psatRow("psat", 0).T).toBeLessThan(rows[PSAT_ROWS - 1]!.T);
  });
  it("the steam ratio and the mass per cent follow from mole fractions and molar masses", () => {
    expect(steamPerKg(0.3, 0.7)).toBeCloseTo(0.3 * MOLAR_MASS.water / (0.7 * MOLAR_MASS.benzene), 14);
    const w = waterMassPercent(0.3, 0.7), r = steamPerKg(0.3, 0.7);
    expect(w).toBeCloseTo(100 * r / (1 + r), 10);
  });
  it("the hand rule interpolates linearly between its two rows", () => {
    const s = STILLS.atm, a = psatRow(s.psat, s.below), b = psatRow(s.psat, s.above), h = handRule(s);
    expect(a.sum).toBeLessThanOrEqual(pressure(s));
    expect(b.sum).toBeGreaterThanOrEqual(pressure(s));
    expect(h.T).toBeCloseTo(a.T + (pressure(s) - a.sum) / (b.sum - a.sum) * (b.T - a.T), 10);
    expect(s.above).toBe(s.below + 1);
  });
});

const html = renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(SteamDistillationTool))));
const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("(d) one quantity, one value", () => {
  it("the bracket of the opening is the bracket of Example 2", () => {
    const b = bracket(STILLS.atm);
    for (const v of [b.lo.toFixed(2), b.hi.toFixed(2)])
      expect((text.match(new RegExp(`\\b${v.replace(".", "\\.")}\\b`, "g")) ?? []).length).toBeGreaterThanOrEqual(3);
  });
  it("the steam ratio of Example 3 is the one of the worked solution of problem 2", () => {
    const v = firstVapour(STILLS.atm), r = String(Number(steamPerKg(v.yW, v.yA).toPrecision(4)));
    expect(problemSolutions()[2]!.lines.join(" ")).toContain(`${r} kg/kg`);
    expect((text.match(new RegExp(`\\b${r.replace(".", "\\.")}\\b`, "g")) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});

describe("(e) the wiring and the page", () => {
  it("the entry is live and carries the Theory section it names", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "steam-distillation");
    expect(t?.status).toBe("live");
    expect(t?.theory).toBe("sec:steam-distillation");
  });
  it("every step is in a block, and the quiz and the problems are as declared", () => {
    const blocks = steamDistBlocks({ sum: null, temperature: null, vapour: null, plateau: null, low: null, problems: null });
    const stepsInBlocks = blocks.flatMap((b) => b.pieces).filter((p) => p.kind === "step").length;
    expect(stepsInBlocks).toBe(STEAMDIST_STEPS.length);
    expect(STEAMDIST_QUIZ.length).toBe(5);
    expect(STEAMDIST_PROBLEMS.map((p) => p.n)).toEqual(Object.keys(problemSolutions()).map(Number));
    expect(STEAMDIST_LIMITS.length).toBeGreaterThan(0);
  });
  it("the page renders the five examples, the figure and both problems", () => {
    for (const id of ["sum", "temperature", "vapour", "plateau", "low"]) expect(html).toContain(`data-card="${id}"`);
    expect(html).toContain('data-figure="sum"');
    expect((html.match(/data-problem="/g) ?? []).length).toBe(STEAMDIST_PROBLEMS.length);
    expect(text).not.toMatch(/NaN|undefined/);
  });
});
