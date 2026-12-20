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
  reaction-enthalpy (DEV.md 4c, C31; C535): the chapter's claims, the page's
  arithmetic (the straight line of a constant reaction heat capacity, the
  integral of the catalogue polynomials) and that the page's integral
  reproduces the witness golden, read from the golden file itself, so a moved
  engine number cannot leave the chapter behind.  The chapter's prose carries
  no engine number: the figure and the examples read the run.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ENTHALPY_LIMITS, ENTHALPY_OPENING, ENTHALPY_STEPS } from "../src/ui/methods/reactionEnthalpyLesson.js";
import {
  BASE_DATA_DH, ENTHALPY_TEMPERATURES, ENTHALPY_WITNESS, NH3_PER_REACTION,
  diagKey, kirchhoffConstant,
} from "../src/ui/methods/ReactionEnthalpyTool.js";
import {
  kirchhoffFromRecords, reactionCp, reactionSpecies, sensibleTerms, inRange,
} from "../src/ui/methods/reactionEnthalpyBench.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";

const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ").trim();
const step = (n: number) => ENTHALPY_STEPS.find((s) => s.n === n)!;
const all = (n: number): string => {
  const s = step(n);
  return prose([s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step)].join(" "));
};

/** The witness golden: `diag  haberT  <key>  <value>  <tol>`. */
const GOLDEN = readFileSync(
  new URL(`../../tutorials/${ENTHALPY_WITNESS}/expected`, import.meta.url), "utf-8");
const golden = (key: string): number => {
  const row = GOLDEN.split("\n").find((l) => l.split(/\s+/)[2] === key);
  if (!row) throw new Error(`no golden row ${key}`);
  return Number(row.split(/\s+/)[3]);
};
const perNH3 = (T: number) => golden(diagKey(T)) / NH3_PER_REACTION;

describe("the lesson", () => {
  it("has seven steps, numbered without a gap, and a summary as its first paragraph", () => {
    expect(ENTHALPY_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(ENTHALPY_OPENING).toContain("function of temperature");
  });

  it("says the degree sign fixes the state, not the temperature, with its source", () => {
    const s = all(1);
    expect(s).toContain("It fixes nothing about temperature");
    expect(s).toContain("leave temperature out of the definition of a standard state");
    expect(s).toContain("Pure Appl. Chem. 54 (1982) 1239");
  });

  it("states Kirchhoff's relation", () => {
    expect(prose(step(2).formula!)).toContain(
      String.raw`\frac{\mathrm{d}\,\Delta_r H^\circ}{\mathrm{d}T} = \Delta_r c_p^\circ`);
  });

  it("states the engine's evaluation and names the files that hold it", () => {
    const s = all(3);
    for (const f of ["ReactionGibbs.cpp", "Component.cpp", "ReactionHeat.cpp"]) expect(s).toContain(f);
    expect(s).toContain("exactly 298.15 K");
  });

  it("cites the reactors that call reactionHeat, without a line number", () => {
    const s = all(6);
    for (const f of ["PFR.cpp", "BatchReactor.cpp", "DynamicCSTR.cpp", "reactionHeat"]) expect(s).toContain(f);
    expect(s).not.toMatch(/\.cpp:\d+/);
  });

  it("types no engine number: the golden's rounded values do not appear in the prose", () => {
    const text = prose(ENTHALPY_STEPS.map((s) => all(s.n)).join(" "));
    for (const T of ENTHALPY_TEMPERATURES) {
      expect(text).not.toContain(Math.abs(perNH3(T)).toFixed(2));
    }
  });

  it("names its limits by a noun phrase", () => {
    expect(ENTHALPY_LIMITS.map((l) => l.id)).toEqual(
      ["standard-pressure", "one-phase-path", "cp-polynomials", "base-data"]);
  });
});

describe("the page's arithmetic", () => {
  it("reads one diagnostic key per declared temperature", () => {
    expect(ENTHALPY_TEMPERATURES.map(diagKey)).toContain("haberBosch_T773K_dH_kJ_mol");
    for (const T of ENTHALPY_TEMPERATURES) expect(Number.isFinite(perNH3(T))).toBe(true);
  });

  it("draws a straight line through the 298.15 K point", () => {
    expect(kirchhoffConstant(-45.94, -21, 298.15, 298.15)).toBe(-45.94);
    expect(kirchhoffConstant(-45.94, -20, 298.15, 398.15)).toBeCloseTo(-47.94, 10);
  });

  it("integrates the catalogue polynomials to the golden at every declared temperature", () => {
    const sp = reactionSpecies();
    for (const T of ENTHALPY_TEMPERATURES) {
      expect(Math.abs(kirchhoffFromRecords(sp, T) - perNH3(T))).toBeLessThan(5e-4);   // kJ/mol: the golden's digits
      expect(inRange(sp, T)).toBe(true);
    }
  });

  it("has a negative reaction heat capacity that rises towards zero", () => {
    const sp = reactionSpecies();
    expect(reactionCp(sp, 298.15)).toBeLessThan(0);
    expect(reactionCp(sp, 800)).toBeLessThan(0);
    expect(reactionCp(sp, 800)).toBeGreaterThan(reactionCp(sp, 298.15));
  });

  it("closes the two paths of the isothermal balance", () => {
    const sp = reactionSpecies();
    for (const T of [500, 700, 773.15]) {
      const { reactants, product } = sensibleTerms(sp, T);
      expect(Math.abs((-reactants + perNH3(298.15) + product) - perNH3(T))).toBeLessThan(0.02);
    }
  });

  it("gives the base-data value as a tabulated 298.15 K figure close to the engine's", () => {
    expect(Math.abs(BASE_DATA_DH - perNH3(298.15))).toBeLessThan(0.5);
    expect(Math.abs(perNH3(773.15))).toBeGreaterThan(Math.abs(BASE_DATA_DH));
  });

  it("is live, a lesson, on the reaction-engineering shelf", () => {
    const e = METHOD_TOOLS.find((t) => t.id === "reaction-enthalpy")!;
    expect(e.status).toBe("live");
    expect(e.kind).toBe("notes");
    expect(e.theory).toBe("sec:elements-reference");
  });
});
