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
  The route-screening chapter (C24; handbook form, C535), held to its witness
  and its data.

  The chapter does arithmetic on a TRANSCRIPTION -- molar masses, formation
  data and stoichiometric coefficients -- so the transcription is held here to
  the records it was copied from.  The numbers the chapter quotes are held to
  the witness's golden, the worked answers of the problems are recomputed, and
  the knobs are held to the slots the witness declares.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  RECORD, RS_OPENING, SCREEN_LIMITS, SCREEN_QUIZ, SCREEN_SECTIONS,
} from "../src/ui/methods/routeScreeningLesson.js";
import {
  FORMATION, MW, PRICE_PLACEHOLDERS, ROUTES, atomEconomy, breakEvenPrice,
  coproductPerProduct, equilibriumConversion, grossMargin, lnKConstant,
  rawPerProduct, reaction298, sumNu,
} from "../src/ui/methods/routeScreeningMath.js";
import { SCREEN_WITNESS, screenOverrides } from "../src/ui/methods/RouteScreeningTool.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const tree = (rel: string): string =>
  readFileSync(new URL(`../../${rel}`, import.meta.url), "utf-8");
const read = (rel: string): string => tree(`tutorials/${SCREEN_WITNESS}/${rel}`);

const EXPECTED = read("expected");
const REACTIONS = read("constant/reactions");

function golden(unit: string, key: string): number {
  const m = EXPECTED.match(new RegExp(`^kpi\\s+${unit}\\s+${key}\\s+(\\S+)`, "m"));
  if (!m) throw new Error(`no golden row kpi ${unit} ${key}`);
  return Number(m[1]);
}

/** The gate's rule: a typed literal equals its row to half a unit of its last digit. */
function typedMatches(literal: string, value: number): boolean {
  const mant = literal.split(/[eE]/)[0]!;
  const decimals = (mant.split(".")[1] ?? "").length;
  const exp = literal.includes("e") ? Number(literal.split("e")[1]) : 0;
  const half = 0.5 * Math.pow(10, exp - decimals);
  return Math.abs(Number(literal) - value) <= half * 1.0000001;
}

const A = ROUTES[0]!, B = ROUTES[1]!, C = ROUTES[2]!;

describe("the transcription the arithmetic runs on", () => {
  it("every molar mass is the catalogue record's", () => {
    for (const [c, mw] of Object.entries(MW)) {
      const m = tree(`data/standards/components/${c}.dat`).match(/^MW\s+([0-9.]+)/m);
      expect(m, `${c}.dat declares no MW`).not.toBeNull();
      expect(mw, c).toBe(Number(m![1]));
    }
  });

  it("every formation enthalpy and absolute entropy is the catalogue record's", () => {
    for (const [c, f] of Object.entries(FORMATION)) {
      const rec = tree(`data/standards/components/${c}.dat`);
      const h = rec.match(/^\s*dHf_298\s+(-?[0-9.]+)/m);
      const s = rec.match(/^\s*s_298\s+(-?[0-9.]+)/m);
      expect(h, `${c}.dat dHf_298`).not.toBeNull();
      expect(s, `${c}.dat s_298`).not.toBeNull();
      expect(f.dHf, `${c} dHf`).toBe(Number(h![1]));
      expect(f.s, `${c} s`).toBe(Number(s![1]));
    }
  });

  it("every route's coefficients are the witness's reaction", () => {
    for (const r of ROUTES) {
      const i = REACTIONS.indexOf(`\nroute${r.key}\n`);
      expect(i, `route${r.key}`).toBeGreaterThan(0);
      const block = REACTIONS.slice(i, REACTIONS.indexOf("\n}", i));
      const declared: Record<string, number> = {};
      for (const m of block.matchAll(/component\s+(\w+);\s+nu\s+(-?[0-9.]+);/g))
        declared[m[1]!] = Number(m[2]);
      expect(declared, `route${r.key}`).toEqual(r.nu);
    }
  });

  it("every route balances its atoms", () => {
    const atoms: Record<string, [number, number, number]> = {
      CO: [1, 0, 1], H2: [0, 2, 0], methanol: [1, 4, 1], CO2: [1, 0, 2],
      water: [0, 2, 1], CH4: [1, 4, 0], O2: [0, 0, 2],
    };
    for (const r of ROUTES) {
      const net = [0, 0, 0];
      for (const [c, nu] of Object.entries(r.nu))
        atoms[c]!.forEach((a, k) => { net[k]! += nu * a; });
      expect(net, r.key).toEqual([0, 0, 0]);
    }
  });
});

describe("the arithmetic of the filters", () => {
  it("atom economy: A and C are 1, B puts a third of its mass in water", () => {
    expect(atomEconomy(A)).toBeCloseTo(1, 6);
    expect(atomEconomy(B)).toBeCloseTo(0.640, 3);
    expect(atomEconomy(C)).toBeCloseTo(1, 3);
    expect(coproductPerProduct(B)).toBeCloseTo(MW["water"]! / MW["methanol"]!, 3);
  });

  it("with the placeholder prices C leads, A is marginal and B loses money", () => {
    const gm = ROUTES.map((r) => grossMargin(r, PRICE_PLACEHOLDERS));
    expect(gm[2]!).toBeGreaterThan(gm[0]!);
    expect(gm[0]!).toBeGreaterThan(0);
    expect(gm[1]!).toBeLessThan(0);
  });

  it("the break-even price restores a zero margin", () => {
    for (const r of [A, B]) {
      const be = breakEvenPrice(r, "H2", PRICE_PLACEHOLDERS)!;
      expect(grossMargin(r, { ...PRICE_PLACEHOLDERS, H2: be })).toBeCloseTo(0, 10);
    }
    expect(breakEvenPrice(C, "H2", PRICE_PLACEHOLDERS)).toBeNull();
  });

  it("the hydrogen per kilogram of methanol quoted in Example 1", () => {
    expect(rawPerProduct(B, "H2").toFixed(3)).toBe("0.189");
    expect(rawPerProduct(A, "H2").toFixed(3)).toBe("0.126");
  });

  it("the bisection reproduces the engine's conversion from the engine's K", () => {
    for (const [r, tol] of [[A, 1e-8], [B, 1e-8], [C, 1e-7]] as const) {
      const lnK = Math.log(golden(`equil${r.key}`, `Kp_route${r.key}`));
      const x = equilibriumConversion(r, lnK, 50);
      expect(Math.abs(x - golden(`equil${r.key}`, `conversion_route${r.key}`)), r.key).toBeLessThan(tol);
    }
  });

  it("Σν of the three routes is -2, -2 and -1", () => {
    expect([sumNu(A), sumNu(B), sumNu(C)]).toEqual([-2, -2, -1]);
  });

  it("the hand estimate is within a factor of two and a half of the engine's K at 525 K", () => {
    for (const r of ROUTES) {
      const ratio = Math.exp(lnKConstant(r, 525)) / golden(`equil${r.key}`, `Kp_route${r.key}`);
      expect(ratio, r.key).toBeGreaterThan(0.4);
      expect(ratio, r.key).toBeLessThan(2.5);
    }
  });

  it("the heat of reaction at 298.15 K from the formation data is the sign and size the engine gives at 525 K", () => {
    for (const r of ROUTES) {
      const nuP = r.nu["methanol"]!;
      const hand = reaction298(r).dH / nuP / 1000;
      const eng = golden(`stoich${r.key}`, "dHrxn_kJ_per_mol") / nuP;
      expect(Math.sign(hand), r.key).toBe(Math.sign(eng));
      expect(Math.abs(hand / eng - 1), r.key).toBeLessThan(0.25);
    }
  });
});

describe("the recorded numbers the chapter quotes", () => {
  it("each literal of RECORD is its golden row", () => {
    expect(typedMatches(RECORD.KpA, golden("equilA", "Kp_routeA"))).toBe(true);
    expect(typedMatches(RECORD.KpB, golden("equilB", "Kp_routeB"))).toBe(true);
    expect(typedMatches(RECORD.XA, golden("equilA", "conversion_routeA"))).toBe(true);
    expect(typedMatches(RECORD.XB, golden("equilB", "conversion_routeB"))).toBe(true);
    expect(typedMatches(RECORD.yCH4, golden("gibbsC", "y_CH4"))).toBe(true);
    expect(typedMatches(RECORD.yWater, golden("gibbsC", "y_water"))).toBe(true);
  });

  it("the record is the witness at its own controls", () => {
    expect(golden("equilA", "T")).toBe(RECORD.T_K);
    expect(golden("gibbsC", "P")).toBe(RECORD.P_bar * 1e5);
    expect(RECORD.case).toBe(SCREEN_WITNESS);
  });

  it("the Gibbs reactor leaves route C essentially no methanol", () => {
    expect(golden("gibbsC", "y_methanol")).toBeLessThan(1e-8);
    expect(golden("gibbsC", "y_CO2")).toBeGreaterThan(0.1);
  });
});

describe("the problems' answers, recomputed", () => {
  const q = (id: string) => SCREEN_QUIZ.find((x) => x.id === id)!;
  const answer = (id: string) => q(id).options[q(id).correct]!;

  it("hydrogen price at zero margin for route B at 0.40 and 0.05 €/kg", () => {
    const be = breakEvenPrice(B, "H2", { ...PRICE_PLACEHOLDERS, methanol: 0.40, CO2: 0.05 })!;
    expect(be.toFixed(2)).toBe("1.76");
    expect(answer("hydrogen-break-even")).toContain("1.76");
  });

  it("K of route A at 500 K from constant ΔH and ΔS", () => {
    const k = Math.exp(lnKConstant(A, 500));
    expect(k.toExponential(1)).toBe("1.0e-2");
    expect(answer("hand-estimate-K")).toContain("1.0 × 10⁻²");
    const { dH, dS } = reaction298(A);
    expect(dH / 1000).toBeCloseTo(-90.4, 1);
    expect(dS).toBeCloseTo(-219, 0);
  });

  it("heat to remove for 10 kg/s of methanol by route A", () => {
    const perMol = -golden("stoichA", "dHrxn_kJ_per_mol");
    expect(perMol.toFixed(1)).toBe("98.4");
    expect(((10 / (MW["methanol"]! / 1000)) * perMol / 1000).toFixed(1)).toBe("30.7");
    expect(answer("heat-duty")).toContain("30.7");
  });

  it("the correct options do not all stand in one position", () => {
    const positions = new Set(SCREEN_QUIZ.map((x) => x.correct));
    expect(positions.size).toBeGreaterThanOrEqual(3);
  });

  it("every problem points at a section that exists", () => {
    const ns = new Set(SCREEN_SECTIONS.map((s) => s.n));
    for (const x of SCREEN_QUIZ) for (const n of x.steps) expect(ns.has(n), x.id).toBe(true);
  });
});

describe("the chapter", () => {
  it("is registered, live, on the process design & economics shelf", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "route-screening");
    expect(t?.status).toBe("live");
    expect(t?.discipline).toBe("Process design & economics");
    expect(t?.theory).toBeTruthy();
  });

  it("parses every piece of mathematics it carries", () => {
    const tex: string[] = ROUTES.map((r) => r.tex);
    const inline = (s: string) => {
      for (const m of s.matchAll(/\\\((.+?)\\\)/g)) tex.push(m[1]!);
    };
    inline(RS_OPENING);
    for (const s of SCREEN_SECTIONS) {
      inline(s.body); inline(s.note ?? "");
      if (s.formula) tex.push(s.formula);
      for (const d of s.derivation ?? []) if (d.eq) tex.push(d.eq);
      tex.push(...(s.where ?? []).map((g) => g.sym));
    }
    for (const x of SCREEN_QUIZ) { inline(x.q); inline(x.feedback); }
    for (const t of tex) expect(texParses(t), `does not parse: ${t}`).toBe(true);
  });

  it("states that the prices are placeholders, and the case declares none", () => {
    expect(SCREEN_LIMITS.find((l) => l.id === "prices")).toBeTruthy();
    expect(read("system/flowsheetDict")).toMatch(/NO PRICE IS\s+DECLARED HERE/);
  });

  it("addresses no reader: no second person in any string of the chapter", () => {
    const text = JSON.stringify([RS_OPENING, SCREEN_SECTIONS, SCREEN_QUIZ, SCREEN_LIMITS]);
    expect(text).not.toMatch(/\b(you|your|yours|yourself)\b/i);
    const src = ["src/ui/methods/RouteScreeningTool.tsx", "src/ui/methods/routeScreeningMath.ts"]
      .map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf-8")
        .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")).join("\n");
    expect(src).not.toMatch(/\b(you|your|yours|yourself)\b/i);
  });

  it("keeps no lead, no anchor tag and no prediction gate", () => {
    const src = readFileSync(new URL("../src/ui/methods/RouteScreeningTool.tsx", import.meta.url), "utf-8");
    expect(src).toContain('form: "handbook"');
    expect(src).not.toMatch(/\blead:|predict/);
  });

  it("every knob lands on a slot the witness declares", () => {
    const files: Record<string, string> = {
      "system/flowsheetDict": read("system/flowsheetDict"),
      "0/feedSyngas": read("0/feedSyngas"),
      "0/feedCO2": read("0/feedCO2"),
      "0/feedMethane": read("0/feedMethane"),
    };
    for (const o of screenOverrides(575, 100))
      expect(() => applyDictOverride(files[o.file]!, o)).not.toThrow();
  });
});
