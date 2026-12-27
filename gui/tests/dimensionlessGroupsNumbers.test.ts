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
  dimensionlessGroupsNumbers -- the numbers of the chapter "Dimensionless groups"
  (BACKLOG C721, slices G4 and G5).

    * every number a card prints is a row of the recording, a row of the closed
      list PAGE_ARITHMETIC, a declared scale, or a word of the text listed here;
    * hand checks of one number per group, typed from the arithmetic in the test;
    * one quantity, one value: the scans and the points, the Lewis number of water
      vapor in air here and in the psychrometric chart, the Prandtl numbers handed
      to the correlations and those of the table;
    * no group of a liquid is read from a vapor's key, and none is recorded.

  The defect it would have caught: a Prandtl number typed or divided on the page
  beside the engine's own, and a liquid given the conductivity of its vapor.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

//  The marks of origin carry case names with digits in them; they are read by their own tests.
vi.mock("../src/ui/methods/origin.js", async (load) => ({ ...(await load<object>()), OriginMark: () => null }));

import TABLE from "../src/ui/methods/dimensionlessGroupsTable.json";
import {
  ABOVE, AIR, BELOW, CURVES, DECLARED, FLUID_IDS, FLUID_ROWS, HOT_GLYCOL, HOT_WATER, OXYGEN_IN_WATER, PAGE_ARITHMETIC, UNITS, VAPOR_IN_AIR, WATER, WIDE_TUBE,
  curve, fluid, nearest, s, scan, scanAt,
} from "../src/ui/methods/dimensionlessGroupsFacts.js";
import { BiotNote, FilmsCard, FluidsCard, GroupProblems, OpeningNumber, PecletCard, PropertyGroupsCard, ReactionCard, TubeCard } from "../src/ui/methods/DimensionlessGroupsCards.js";
import { NusseltFigure, PrandtlFigure } from "../src/ui/methods/DimensionlessGroupsValueFigures.js";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "../src/ui/methods");
const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const words = (h: string): string => h.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, "^").replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ");

/** The change of unit a key may take on the page: milli for a viscosity, square millimeters for a diffusivity (and its power of ten in a hand sum), kilo for a heat capacity, per cent for a conversion; every other key none. */
const scalesOf = (key: string): readonly number[] =>
  /^viscosity/.test(key) ? [1, 1e3] : /^D_/.test(key) ? [1e6, 1e9] : /kinematic|thermal_diff/.test(key) ? [1e6] : /^cp_/.test(key) ? [1, 1e-3] : key === "X_limiting" ? [100] : [1];
/** The recorded numbers a card may print: every key of every point, every golden row, and the two scan rows of problem 1.  The rest of the scans is left out: with seven hundred numbers any three digits would find a match. */
const RECORDED: number[] = [], PRINTABLE = new Set<string>();
const print = (v: number): void => { for (let n = 1; n <= 5; n++) PRINTABLE.add(s(v, n).replace(/\u202f/g, "")); };
for (const group of [TABLE.points, TABLE.golden] as unknown as Readonly<Record<string, Readonly<Record<string, number | string>>>>[])
  for (const row of Object.values(group)) for (const [key, v] of Object.entries(row)) if (typeof v === "number") { RECORDED.push(v); for (const k of scalesOf(key)) print(v * k); }
for (const r of [BELOW, ABOVE]) { RECORDED.push(r.tC, r.Re); print(r.tC); print(r.Re); }
for (const [id, x] of Object.entries(PAGE_ARITHMETIC)) print(id.endsWith("ByHand") ? 100 * x.value : x.value);
/** The numbers of the text that are no result: temperatures and lengths of the questions, the diameter in meters, the number of a section or a problem, the ten of a power of ten, the one of a formula. */
const TEXT: Readonly<Record<string, readonly number[]>> = {
  fluids: [25, 80], tube: [25, 80, 0.025, 10], prandtl: [25, 80], peclet: [25, 0.025, 10], films: [10000, 0.7], reaction: [1],
  problems: [1, 2, 3, 4, 5, 25, 80], opening: [25, 80], biot: [],
};
const CARDS: readonly (readonly [string, React.ReactElement])[] = [
  ["fluids", createElement(FluidsCard)], ["tube", createElement(TubeCard)], ["prandtl", createElement(PropertyGroupsCard)], ["peclet", createElement(PecletCard)],
  ["films", createElement(FilmsCard)], ["reaction", createElement(ReactionCard)], ["problems", createElement(GroupProblems)], ["opening", createElement(OpeningNumber)], ["biot", createElement(BiotNote)],
];

describe("(a) no number of a card is typed or computed on the way", () => {
  for (const [id, node] of CARDS) {
    it(`${id}: each number is a recorded row, a declared sum or a declared scale`, () => {
      const text = words(html(node)).replace(/(\d)\u202f(?=\d)/g, "$1");
      const tokens = text.match(/\d+(?:\.\d+)?/g) ?? [];
      if (id !== "biot") expect(tokens.length).toBeGreaterThan(2);
      const lost = tokens.filter((t) => !TEXT[id]!.includes(Number(t)) && !(Object.values(DECLARED) as number[]).includes(Number(t)) && !PRINTABLE.has(t));
      expect(lost, `${id}: ${lost.join(", ")}`).toEqual([]);
    });
  }
  it("the cards hold no function of mathematics, and divide only in the four changes of unit", () => {
    const src = readFileSync(join(SRC, "DimensionlessGroupsCards.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(src).not.toMatch(/Math\./);
    expect((src.match(/ \* 1e\d/g) ?? []).length).toBe(4);
    expect((src.match(/v \/ 1e3/g) ?? []).length).toBe(1);
  });
  it("every sum of the page names its operands, and a property among them is a recorded row", () => {
    for (const [id, x] of Object.entries(PAGE_ARITHMETIC)) {
      expect(x.operands.length, id).toBeGreaterThan(0);
      expect(x.operands.some((o) => RECORDED.includes(o)) || x.operands.every((o) => (Object.values(DECLARED) as number[]).includes(o)), id).toBe(true);
    }
  });
});

describe("(b) one number of each group, by hand", () => {
  const near = (v: number, hand: number, rel = 1e-3): void => { expect(Math.abs(v / hand - 1), `${v} and ${hand}`).toBeLessThan(rel); };
  it("water at 25 °C: nu, alpha, Pr, Re, Pe", () => {
    near(WATER.nu, 8.9004e-4 / 997.05); near(WATER.alpha, 0.60646 / (997.05 * 4181.9)); near(WATER.Pr, 8.9004e-4 * 4181.9 / 0.60646);
    near(WATER.Re, 0.05 * 0.025 / 8.9267e-7); near(WATER.PeH, 1400.3 * 6.1373);
  });
  it("oxygen in water and water vapor in air: Sc, Le", () => {
    near(OXYGEN_IN_WATER.Sc, 8.9267e-7 / 2.298e-9); near(OXYGEN_IN_WATER.Le, 1.4545e-7 / 2.298e-9);
    near(VAPOR_IN_AIR.Sc, 1.58801e-5 / 2.537e-5); near(VAPOR_IN_AIR.Le, 2.30103e-5 / 2.537e-5);
  });
  it("the sums of the page: 17.8, 48.0, 4.96, 2.45, 3.1 days, 3.64", () => {
    const p = PAGE_ARITHMETIC;
    near(p.nuAirOverWater.value, 17.79); near(p.muWaterOverAir.value, 47.97); near(p.prGlycolFall.value, 4.9557); near(p.reWaterRise.value, 2.4503);
    near(p.oxygenDays.value, 3.148); near(p.filmOil.value, 3.643); near(p.muWaterOverAir.value * p.nuAirOverWater.value, p.rhoWaterOverAir.value);
  });
  it("the reactors: the hand conversions are the runs'", () => {
    near(PAGE_ARITHMETIC.tankByHand.value, UNITS.cstr.X_limiting, 1e-6); near(PAGE_ARITHMETIC.tubeByHand.value, UNITS.pfr.X_limiting, 1e-4);
    near(UNITS.cstr.k * UNITS.cstr.tau_s, UNITS.cstr.Da_kTau, 1e-6);
  });
});

describe("(c) one quantity, one value", () => {
  it("the scan at 25 °C is the point at 25 °C; the wide tube has the glycol of the table", () => {
    for (const f of FLUID_IDS) for (const k of ["nu", "alpha", "Pr", "Re"] as const) expect(Math.abs(scanAt(f, 25)[k] / fluid(f, 25)[k] - 1), `${f} ${k}`).toBeLessThan(1e-6);
    expect(WIDE_TUBE.Pr).toBeCloseTo(HOT_GLYCOL.Pr, 6);
  });
  it("the Lewis number of water vapor in air is the psychrometric chart's", () => {
    expect(Math.abs(VAPOR_IN_AIR.Le / UNITS.psychro.Lewis_last - 1)).toBeLessThan(1e-3);
    expect(s(VAPOR_IN_AIR.Le, 3)).toBe(s(UNITS.psychro.Lewis_last, 3));
  });
  it("the correlations were asked at the Prandtl numbers of the table", () => {
    for (const c of CURVES) expect(c.Pr).toBe(fluid(c.fluid, 25).Pr);
  });
});

describe("(d) a liquid is never read from a vapor's key", () => {
  it("no liquid point of the recording carries one, and the gas carries no liquid's", () => {
    for (const [op, r] of Object.entries(TABLE.points)) {
      const keys = Object.keys(r).filter((k) => !["P", "T"].includes(k)), gas = op === "air_25C" || op === "waterInAir_25C";
      for (const k of keys) if (/viscosity|conductivity|diffusivity|^Pr|^Re|^Pe|^Sc|^Le/.test(k)) expect(k.includes("liquid"), `${op} ${k}`).toBe(!gas);
    }
  });
});

describe("(e) the figures", () => {
  it("four curves of the Prandtl number; air flat within one per cent, each liquid falling at every step", () => {
    const h = html(createElement(PrandtlFigure, { id: "glycol", tC: 80 }));
    for (const f of FLUID_IDS) expect(h).toContain(`data-curve="${f}"`);
    expect(h).toContain("data-chosen=\"glycol 80\"");
    const air = scan("air").map((r) => r.Pr);
    expect(Math.max(...air) / Math.min(...air)).toBeLessThan(1.01);
    for (const f of ["water", "oil", "glycol"] as const) scan(f).forEach((r, i, a) => { if (i > 0) expect(r.Pr).toBeLessThan(a[i - 1]!.Pr); });
  });
  it("a choice of fluid lands on a recorded temperature of it", () => {
    expect(nearest("water", 320)).toBe(95); expect(nearest("glycol", -20)).toBe(5); expect(nearest("air", 25)).toBe(25);
  });
  it("a correlation is drawn only where its own window holds; none of Dittus-Boelter for air", () => {
    expect(curve("air", "DittusBoelter").rows).toHaveLength(0);
    expect(AIR.Pr).toBeLessThan(DECLARED.dittusBoelterPrFrom);
    for (const c of CURVES) for (const [Re] of c.rows) expect(Re).toBeGreaterThanOrEqual(c.correlation === "Gnielinski" ? DECLARED.gnielinskiFrom : DECLARED.dittusBoelterFrom);
    const h = html(createElement(NusseltFigure));
    expect((h.match(/data-correlation="Gnielinski"/g) ?? []).length).toBe(4);
    expect((h.match(/data-correlation="DittusBoelter"/g) ?? []).length).toBe(3);
    expect(h).toMatch(/Kern/);
  });
  it("the two exchanger tubes stand on the full lines: the same correlation gave both", () => {
    for (const [f, u, rel] of [["air", UNITS.coolerTube, 2e-3], ["water", UNITS.waterTube, 3e-2]] as const) {
      const r = curve(f, "Gnielinski").rows, i = r.findIndex(([Re]) => Re > u.Re_tube), [a, b] = [r[i - 1]!, r[i]!];
      const w = Math.log(u.Re_tube / a[0]) / Math.log(b[0] / a[0]), Nu = Math.exp((1 - w) * Math.log(a[1]) + w * Math.log(b[1]));
      expect(Math.abs(Nu / u.Nu_tube - 1), f).toBeLessThan(rel);
    }
  });
  it("problem 2: one correlation allows the state and the other does not", () => {
    expect(WIDE_TUBE.Re).toBeGreaterThan(DECLARED.gnielinskiFrom); expect(WIDE_TUBE.Re).toBeLessThan(DECLARED.dittusBoelterFrom);
    expect(WATER.Re).toBeLessThan(DECLARED.laminarEnd); expect(HOT_WATER.Re).toBeGreaterThan(DECLARED.laminarEnd); expect(HOT_WATER.Re).toBeLessThan(DECLARED.bandEnd);
    expect(FLUID_ROWS).toHaveLength(7);
  });
});
