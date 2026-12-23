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
/*---------------------------------------------------------------------------*\
  crystallization -- the chapter "Crystallization" (C1033), held to the goldens.

  Held: every golden value the page reads is the row of the case's `expected`
  file; the orders of the two rates, the crystal density and the shape factor
  are the ones the case and the sucrose record declare; the moments rebuilt from
  the published KPIs give back the KPIs; the closed form of the linear growth law
  has the general solution's moments (checked by integrating the power-law
  distribution); the quiz keys and the scaling law follow from the goldens; the
  live control starts at the case's own volume.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import table from "../src/ui/methods/crystallizationTable.json";
import {
  CASES, ORDERS, UM, VOLUME_KNOB, VOLUME_ROWS, classMoment, classes, exponentialMassBelow, golden, goldenSource, halfTime, linearGrowth,
  lineOf, meanSizes, momentsOf, scaling, sizeExponent, soluteBalance, volumeRow, type CaseId,
} from "../src/ui/methods/crystallizationFacts.js";
import { CRYST_QUIZ } from "../src/ui/methods/crystallizationQuiz.js";
import { CRYST_STEPS } from "../src/ui/methods/crystallizationLesson.js";
import CrystallizationToolDefault, * as Tool from "../src/ui/methods/CrystallizationTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const read = (p: string): string => readFileSync(join(ROOT, p), "utf8");
const expected = (c: CaseId): Map<string, number> => new Map(read(`tutorials/${CASES[c]}/expected`).split("\n")
  .map((l) => l.trim().split(/\s+/)).filter((w) => w[0] === "kpi").map((w) => [w[2]!, Number(w[3])]));
const close = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(rel);
const word = (text: string, key: string): number => Number(new RegExp(`^\\s*${key}\\s+([-+.\\deE]+)`, "m").exec(text)![1]);

describe("the rows of the page are the goldens", () => {
  for (const c of Object.keys(CASES) as CaseId[]) {
    it(c, () => {
      const e = expected(c), row = table.golden[c] as Record<string, number>;
      const shared = Object.keys(row).filter((k) => e.has(k));
      expect(shared.length).toBeGreaterThan(5);
      for (const k of shared) expect(Math.abs(row[k]! - e.get(k)!)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(e.get(k)!)));
    });
  }
  it("the recorded volume of the case is the golden, and the control starts there", () => {
    const own = volumeRow(VOLUME_KNOB.def);
    close(own.L_meanMass, expected("msmpr").get("L_meanMass")!, 1e-6);
    close(own.yield, expected("msmpr").get("yield")!, 1e-6);
    expect(word(read(`tutorials/${CASES.msmpr}/system/flowsheetDict`), "volume")).toBe(VOLUME_KNOB.def);
    expect(VOLUME_ROWS.every((r) => r.V_magma >= VOLUME_KNOB.min && r.V_magma <= VOLUME_KNOB.max)).toBe(true);
  });
});

describe("what the page states of a case is what the case declares", () => {
  it("the orders of nucleation and growth, primary nucleation", () => {
    for (const c of ["msmpr", "fvm", "sizeDependent"] as const) {
      const k = read(`tutorials/${CASES[c]}/constant/crystallisation`);
      expect([word(k, "b"), word(k, "g"), word(k, "j")]).toEqual([ORDERS.nucleation, ORDERS.growth, 0]);
    }
  });
  it("the sugar crystal is a sphere of 1590 kg/m3 and M_T = rho kv m3", () => {
    const kv = word(read("data/standards/components/sucrose.dat"), "k_v");
    close(kv, Math.PI / 6, 1e-9);
    for (const c of ["msmpr", "fvm", "sizeDependent"] as const) close(golden(c, "magmaDensity") / (kv * golden(c, "mu3")), 1590, 1e-6);
  });
});

describe("moments", () => {
  it("the five moments of case 02 are j! n0 (G tau)^(j+1)", () => {
    const m = momentsOf(goldenSource("msmpr")), Gt = golden("msmpr", "growthRate") * golden("msmpr", "residenceTime");
    const n0 = golden("msmpr", "nucleationRate") / golden("msmpr", "growthRate");
    [1, 1, 2, 6, 24].forEach((f, j) => close(m[j]!, f * n0 * Gt ** (j + 1), 1e-6));
    const s = meanSizes(m); close(s.L10, Gt, 1e-6); close(s.L32, 3 * Gt, 1e-6); close(s.L43, 4 * Gt, 1e-6);
  });
  it("the sums over the classes of cases 03 and 04 are their KPIs", () => {
    for (const c of ["fvm", "sizeDependent"] as const) {
      close(classMoment(classes(c), 0), golden(c, "mu0"), 1e-3);
      close(classMoment(classes(c), 3), golden(c, "mu3"), 1e-3);
    }
  });
  it("slope and intercept of the distribution give the two rates", () => {
    const l = lineOf(classes("msmpr"), 5, 17), G = l.scale / golden("msmpr", "residenceTime");
    close(G, golden("msmpr", "growthRate"), 1e-3); close(l.n0 * G, golden("msmpr", "nucleationRate"), 1e-3);
  });
  it("the linear law closes: its moments equal the integrals of its own distribution", () => {
    // n = n0 (1 + a L)^(-1/(a G0 tau) - 1) solves d(Gn)/dL + n/tau = 0 with G = G0 (1 + a L).
    const x = linearGrowth("sizeDependent"), Gt = golden("sizeDependent", "growthRate_L0") * golden("sizeDependent", "residenceTime");
    const a = golden("sizeDependent", "sizeFactor"), q = 1 / (a * Gt) + 1, h = Gt / 400, M = [0, 0, 0, 0, 0];
    for (let i = 0; i < 40000; i++) { const L = (i + 0.5) * h, n = (1 + a * L) ** -q; for (let j = 0; j < 5; j++) M[j]! += n * L ** j * h; }
    close(x.L10, M[1]! / M[0]!, 1e-4); close(x.L43, M[4]! / M[3]!, 1e-4);
    close(x.CV, Math.sqrt(M[0]! * M[2]! / M[1]! ** 2 - 1), 1e-4);
    close(golden("sizeDependent", "L_meanMass"), x.L43, 0.02);
  });
  it("the share of mass below a size is the incomplete integral", () => {
    let s = 0; const N = 2000, X = Math.LN2; for (let i = 0; i < N; i++) { const u = (i + 0.5) * X / N; s += u ** 3 * Math.exp(-u) * X / N; }
    close(exponentialMassBelow(X), s / 6, 1e-5);
  });
  it("in the batch each moment lags the one before", () => {
    const t = ([0, 1, 2, 3] as const).map(halfTime);
    expect([...t].sort((a, b) => a - b)).toEqual(t);
  });
});

describe("balance and lever", () => {
  it("crystals made equal solute removed", () => { const b = soluteBalance(); close(b.made, b.removed, 1e-4); });
  it("from 5 to 20 m3 the scaling law gives the computed ratio", () => {
    const s = scaling(volumeRow(5), volumeRow(20));
    close(s.withMass, s.engine, 2e-3);
    expect(sizeExponent(ORDERS.nucleation / ORDERS.growth)).toBeCloseTo(0.2, 12);
  });
});

describe("quiz", () => {
  const key = (id: string): string => { const q = CRYST_QUIZ.find((x) => x.id === id)!; return q.options[q.correct]!; };
  it("the keys follow from the `expected` files", () => {
    const s = expected("sugar"), m = expected("msmpr"), d = expected("sizeDependent");
    const load = s.get("solute_in")! * s.get("c_sat")! / s.get("solute_dissolved")!;
    expect(Number(key("cr-ratio"))).toBeCloseTo(load / s.get("c_sat")!, 2);
    expect(parseFloat(key("cr-yield"))).toBeCloseTo(100 * s.get("yield")!, 1);
    expect(parseFloat(key("cr-magma"))).toBeCloseTo(d.get("magmaDensity")!, 0);
    expect(parseFloat(key("cr-mass-mean"))).toBeCloseTo(m.get("L_meanMass")! * UM, 0);
    expect(key("cr-method")).toMatch(/^cooling for A, evaporation/);
    expect(key("cr-closure")).toMatch(/L²/);
    expect(Number(key("cr-time"))).toBeCloseTo(2 ** 0.2, 2);
  });
  it("the options of a question differ", () => { for (const q of CRYST_QUIZ) expect(new Set(q.options).size, q.id).toBe(q.options.length); });
});

describe("page", () => {
  const Page = (CrystallizationToolDefault ?? (Tool as Record<string, unknown>)["CrystallizationTool"]) as () => JSX.Element;
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(Page)));
  it("every figure and ten examples are on it", () => {
    for (const f of ["vessel", "solubility", "line", "moments", "batch", "growth-law", "lever"]) expect(html, f).toContain(`data-figure="${f}"`);
    for (let i = 1; i <= 10; i++) expect(html).toContain(`Example ${i}. `);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("is live, with the theory chapter, and defines the moments once", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "crystallization")!;
    expect([t.status, t.theory]).toEqual(["live", "ch:crystalliser"]);
    expect(CRYST_STEPS.flatMap((s) => s.defines ?? []).filter((d) => d.id === "distribution-moments")).toHaveLength(1);
  });
});
