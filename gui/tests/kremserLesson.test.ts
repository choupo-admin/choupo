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
  Stagewise absorption and stripping: the handbook chapter (C535).  The
  arithmetic claims are RECOMPUTED here, not quoted: a section that asserted
  "the fraction tends to A when A < 1" while the closed form said otherwise
  would be a page teaching against its own arithmetic.  The statements about
  the ENGINE are those read in src/unitOperations/separation/Absorber.cpp
  (2026-12-06) and are held here by their words.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  KREMSER_LIMITS, KREMSER_OPENING, KREMSER_QUIZ, KREMSER_STEPS,
} from "../src/ui/methods/kremserLesson.js";
import {
  KremserTool, equivalentAbsorptionFactor, keySolute, kremserRecovery, kremserStageCount,
  stageRows, xyDiagram,
} from "../src/ui/methods/KremserTool.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/KremserTool.tsx", import.meta.url), "utf-8");
const LESSON = readFileSync(
  new URL("../src/ui/methods/kremserLesson.ts", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => KREMSER_STEPS.find((s) => s.n === n)!;

describe("the chapter's sections", () => {
  it("has ten sections, numbered without a gap, each titled by its quantity or method", () => {
    expect(KREMSER_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(KREMSER_STEPS.map((s) => s.title)).toEqual([
      "Counter-current absorber",
      "Equilibrium line: Henry's law",
      "Operating line of the absorber",
      "Minimum liquid-to-gas ratio",
      "Absorption factor and stripping factor",
      "Kremser equation: fraction absorbed",
      "Kremser equation: number of ideal stages",
      "Stripping",
      "Stagewise solution with an energy balance",
      "Validity of the straight-line solution",
    ]);
  });

  it("a section title is short enough to be its own chapter key", () => {
    for (const s of KREMSER_STEPS) expect(s.title.length, s.title).toBeLessThanOrEqual(80);
    expect(new Set(KREMSER_STEPS.map((s) => chapterSlug(s.title))).size).toBe(KREMSER_STEPS.length);
  });

  it("the opening paragraph is the summary: both lines, A, S and the Kremser equation", () => {
    const o = prose(KREMSER_OPENING);
    for (const needle of ["equilibrium line", "operating line", "Henry's law",
      "absorption factor", "stripping factor", "Kremser equation"])
      expect(o).toContain(needle);
  });

  it("writes the operating line in mole ratios and in the engine's total flows", () => {
    const s3 = step(3);
    expect(s3.formula).toContain(String.raw`y_{j+1} = \frac{L}{V}\,x_j`);
    expect(s3.derivation!.map((d) => d.eq).join(" ")).toContain(String.raw`Y = \frac{y}{1-y}`);
    expect(prose(s3.note!)).toContain("total flows of the two entering streams");
  });

  it("defines the absorption factor, the stripping factor and what A < 1 means", () => {
    const s5 = step(5);
    expect(s5.formula).toContain(String.raw`A = \frac{L}{K\,V}`);
    expect(s5.formula).toContain(String.raw`S = \frac{K\,V}{L} = \frac{1}{A}`);
    expect(prose(s5.body)).toContain("tends to \\(A\\)");
    //  the design consequence: below one, more stages do not raise the bound
    expect(prose(s5.body)).toContain("more stages do not");
  });
});

describe("the tone is a handbook's", () => {
  it("no coaching, no second person, in the lesson's prose", () => {
    const text = [KREMSER_OPENING,
      ...KREMSER_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "",
        ...(s.where ?? []).map((w) => w.means), ...(s.derivation ?? []).map((d) => d.step)]),
      ...KREMSER_LIMITS.flatMap((l) => [l.title, l.body]),
      ...KREMSER_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback])].join(" ");
    for (const banned of [/\byou\b/i, /\byour\b/i, /\bpredict/i, /misconception/i,
      /by the end of/i, /in ten minutes/i, /\bstaircase\b/i])
      expect(text, String(banned)).not.toMatch(banned);
  });

  it("limits are titled by a noun phrase, not a sentence", () => {
    for (const l of KREMSER_LIMITS) {
      expect(l.title.endsWith("."), l.title).toBe(false);
      expect(l.title.split(" ").length, l.title).toBeLessThanOrEqual(6);
    }
  });

  it("no formula line ends with a bare backslash", () => {
    for (const line of LESSON.split("\n")) expect(line.trimEnd().endsWith("\\ "), line).toBe(false);
    for (const s of KREMSER_STEPS)
      for (const line of (s.formula ?? "").split("\n"))
        expect(/(^|[^\\])\\$/.test(line.trimEnd()), line).toBe(false);
  });
});

describe("the claims are true of the closed form the page evaluates", () => {
  it("A < 1: the fraction absorbed tends to A as N grows", () => {
    const A = 0.6;
    expect(kremserRecovery(A, 200)).toBeCloseTo(A, 6);
    expect(kremserRecovery(A, 40)).toBeLessThan(A + 1e-9);
    expect(kremserRecovery(A, 40) - kremserRecovery(A, 10)).toBeLessThan(0.01);
  });

  it("A > 1: the fraction absorbed tends to one", () => {
    expect(kremserRecovery(1.4, 5)).toBeGreaterThan(kremserRecovery(1.4, 3));
    expect(kremserRecovery(1.4, 40)).toBeGreaterThan(0.999);
  });

  it("A = 1 is a removable singularity, and the branches meet there", () => {
    const N = 7;
    expect(kremserRecovery(1, N)).toBeCloseTo(N / (N + 1), 12);
    expect(kremserRecovery(1 - 1e-6, N)).toBeCloseTo(N / (N + 1), 5);
    expect(kremserRecovery(1 + 1e-6, N)).toBeCloseTo(N / (N + 1), 5);
  });

  it("the formula the page prints is the formula the code evaluates", () => {
    const s6 = step(6);
    expect(s6.formula).toContain(String.raw`\frac{A^{N+1} - A}{A^{N+1} - 1}`);
    expect(s6.formula).toContain(String.raw`\frac{N}{N+1}`);
    for (const [A, N] of [[0.8, 4], [1.4, 6], [2.5, 3]] as const) {
      const p = Math.pow(A, N + 1);
      expect(kremserRecovery(A, N)).toBeCloseTo((p - A) / (p - 1), 12);
    }
  });

  it("the derivation's geometric series sums to the printed fraction", () => {
    //  y_{j+1} - y_j = A (y_j - y_{j-1}), y_0 = 0, y_{N+1} = 1: walk the
    //  differences and read 1 - y_1.
    for (const [A, N] of [[0.7, 5], [1.535, 6], [3, 2]] as const) {
      let sum = 0;
      for (let k = 0; k <= N; ++k) sum += Math.pow(A, k);
      const y1 = 1 / sum;
      expect(1 - y1).toBeCloseTo(kremserRecovery(A, N), 12);
    }
  });

  it("the stage-count equation inverts the fraction equation", () => {
    expect(step(7).formula).toContain(String.raw`\ln A`);
    for (const [A, N] of [[0.8, 4], [1.4, 6], [2.5, 3], [1, 5]] as const)
      expect(kremserStageCount(A, kremserRecovery(A, N))).toBeCloseTo(N, 8);
    //  out of reach: a fraction at or above A when A < 1
    expect(kremserStageCount(0.6, 0.6)).toBeNaN();
    expect(kremserStageCount(0.6, 0.7)).toBeNaN();
    expect(kremserStageCount(1.2, 1)).toBeNaN();
  });

  it("the minimum liquid-to-gas ratio is the limit of the stage count", () => {
    //  (L/V)min = K phi  <=>  A_min = phi: just above it the count is large
    //  and finite, at it there is none.
    expect(step(4).formula).toContain(String.raw`K\,\varphi`);
    expect(kremserStageCount(0.5 * (1 + 1e-6), 0.5)).toBeGreaterThan(15);
    expect(kremserStageCount(0.5, 0.5)).toBeNaN();
  });

  it("the equivalent absorption factor reproduces the fraction it was found from", () => {
    for (const [phi, N] of [[0.675, 6], [0.9, 3], [0.2, 10]] as const)
      expect(kremserRecovery(equivalentAbsorptionFactor(phi, N), N)).toBeCloseTo(phi, 9);
    expect(equivalentAbsorptionFactor(1, 6)).toBeNaN();
    expect(equivalentAbsorptionFactor(0.5, 0)).toBeNaN();
  });

  it("the stripping form is the absorption form in S", () => {
    expect(step(8).formula).toContain(String.raw`\frac{S^{N+1} - S}{S^{N+1} - 1}`);
  });
});

describe("the relations are stated as the engine evaluates them (read 2026-12-06)", () => {
  //  Absorber.cpp: L_in and V_in are the declared stream F (total flows);
  //  Kstage[j] = Kvec(Tprof[j], P, x_in, y_in); Kref = Kvec(T_gas, ...);
  //  frac = (V y_in - gasOut)/(V y_in); relax 0.5, tolT 1e-3.
  const gloss = (n: number, sym: string): string =>
    prose(step(n).where!.find((w) => w.sym === sym)!.means);

  it("L and V are the total entering flows, and the chapter case shows the difference", () => {
    expect(gloss(1, "V")).toContain("gas feed stream");
    expect(gloss(3, "L")).toContain("solute included");
    const n3 = prose(step(3).note!);
    expect(n3).toContain("150/100");
    expect(n3).toContain("150/90");
  });

  it("K is evaluated at the stage temperature and the feed compositions; the published K at the gas feed temperature", () => {
    const n2 = prose(step(2).note!);
    expect(n2).toContain("stage temperature");
    expect(n2).toContain("compositions of the two feeds");
    expect(n2).toContain("temperature of the gas feed");
    expect(prose(step(5).note!)).toContain("at the temperature of the gas feed");
  });

  it("the engine's fraction is referred to the gas feed alone", () => {
    expect(step(1).formula).toContain(String.raw`1 - \frac{y_1}{y_{N+1}}`);
    expect(prose(step(6).note!)).toContain("only for a solute-free solvent");
  });

  it("the stage equations and the energy balance are the tridiagonal systems of the source", () => {
    const s9 = step(9);
    expect(s9.formula).toContain(String.raw`-L\,x_{j-1} + \left(L + V K_j\right) x_j - V K_{j+1}\,x_{j+1} = 0`);
    const eqs = s9.derivation!.map((d) => d.eq).join(" ");
    expect(eqs).toContain(String.raw`-C_L\,T_{j-1} + \left(C_L + C_V\right) T_j - C_V\,T_{j+1} = Q_j`);
    const n9 = prose(s9.note!);
    expect(n9).toContain("under-relaxed by one half");
    expect(n9).toContain("0.001 K");
    expect(n9).toContain("does not evaporate");
  });

  it("with one K the stage equations give the Kremser fraction (solved here, not quoted)", () => {
    //  The engine's tridiagonal, constant K, solute-free solvent, by Thomas.
    const solve = (A: number, N: number): number => {
      const L = A, V = 1, K = 1, yIn = 0.1;
      const a = Array(N).fill(-L), b = Array(N).fill(L + V * K), c = Array(N).fill(-V * K);
      const d = Array(N).fill(0);
      d[N - 1] += V * yIn;
      for (let j = 1; j < N; ++j) { const m = a[j] / b[j - 1]; b[j] -= m * c[j - 1]; d[j] -= m * d[j - 1]; }
      const x = Array(N).fill(0);
      x[N - 1] = d[N - 1] / b[N - 1];
      for (let j = N - 2; j >= 0; --j) x[j] = (d[j] - c[j] * x[j + 1]) / b[j];
      return 1 - (K * x[0]) / yIn;
    };
    for (const [A, N] of [[0.7, 5], [1.535, 6], [1, 4], [2, 1]] as const)
      expect(solve(A, N)).toBeCloseTo(kremserRecovery(A, N), 12);
  });

  it("the validity section says which departure the engine carries", () => {
    const n10 = prose(step(10).note!);
    expect(n10).toContain("carries the first effect and neither of the others");
  });

  it("keeps every limit", () => {
    const ids = KREMSER_LIMITS.map((l) => l.id);
    expect(ids).toEqual(["straight-equilibrium", "isothermal", "dilute", "ideal-stages"]);
    expect(KREMSER_LIMITS.find((l) => l.id === "straight-equilibrium")!.body)
      .toContain("geometric series");
    expect(prose(KREMSER_LIMITS.find((l) => l.id === "straight-equilibrium")!.body))
      .toMatch(/refuses/);
    expect(KREMSER_LIMITS.find((l) => l.id === "ideal-stages")!.body).toMatch(/HTU|HETP/);
  });
});

describe("the problems", () => {
  it("keep their ids and name sections of the chapter", () => {
    expect(KREMSER_QUIZ.map((q) => q.id))
      .toEqual(["ratios", "absorption-factor", "closed-form", "temperature-rise"]);
    const ns = new Set(KREMSER_STEPS.map((s) => s.n));
    for (const q of KREMSER_QUIZ) for (const n of q.steps) expect(ns.has(n)).toBe(true);
  });
});

describe("the page's reading of the engine's profile", () => {
  const profile = {
    unit: "scrubber", xAxis: "stage",
    columns: {
      stage: [1, 2, 3], T_K: [300, 304, 302],
      y_NH3: [0.02, 0.05, 0.08], x_NH3: [0.01, 0.02, 0.04],
    },
  };

  it("xyDiagram: stage points, passing streams, and the ends only where they are known", () => {
    const bare = xyDiagram(profile, "NH3")!;
    expect(bare.x).toEqual([0.01, 0.02, 0.04]);
    expect(bare.y).toEqual([0.02, 0.05, 0.08]);
    //  passing streams (x_j, y_{j+1}), j = 1..N-1
    expect(bare.opX).toEqual([0.01, 0.02]);
    expect(bare.opY).toEqual([0.05, 0.08]);
    const full = xyDiagram(profile, "NH3", { x0: 0, yFeed: 0.1 })!;
    expect(full.opX).toEqual([0, 0.01, 0.02, 0.04]);
    expect(full.opY).toEqual([0.02, 0.05, 0.08, 0.1]);
    //  the stairs alternate operating point and stage point, top to bottom
    expect(full.stairX).toEqual([0, 0.01, 0.01, 0.02, 0.02, 0.04, 0.04]);
    expect(full.stairY).toEqual([0.02, 0.02, 0.05, 0.05, 0.08, 0.08, 0.1]);
    expect(xyDiagram(profile, "CO2")).toBeNull();
    expect(xyDiagram(undefined, "NH3")).toBeNull();
  });

  it("stageRows: temperature, both fractions and their ratio", () => {
    const rows = stageRows(profile, "NH3");
    expect(rows.map((r) => r.stage)).toEqual([1, 2, 3]);
    expect(rows[1]!.T).toBe(304);
    expect(rows[2]!.ratio).toBeCloseTo(2, 12);
  });

  it("keySolute: the species with a recovery and the largest A, never the carrier", () => {
    const k = keySolute({
      unit: "scrubber", stages: 6, nonIsothermal: true,
      components: [
        { name: "N2", A: 1.7e-5, recovery: 0 },
        { name: "NH3", A: 1.5, recovery: 0.67 },
      ],
    });
    expect(k!.name).toBe("NH3");
    expect(keySolute(undefined)).toBeUndefined();
  });
});

describe("the page is a handbook chapter", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(KremserTool)));
  const at = (needle: string): number => html.indexOf(needle);

  it("sets form handbook, with no lead and no prediction gate", () => {
    expect(SRC).toContain('form: "handbook"');
    expect(SRC).toContain('<LessonDocument tool="kremser"');
    expect(SRC).not.toMatch(/\blead\s*[:,]/);
    expect(SRC).not.toContain("gate(");
    expect(SRC).not.toContain("data-waits-for-prediction");
    expect(html).not.toContain("data-waits-for-prediction");
  });

  it("opens with the summary, then its number, then the figure, before any section text", () => {
    expect(at("data-handbook-opening")).toBeGreaterThan(0);
    expect(at("data-handbook-opening")).toBeLessThan(at("data-opening-number"));
    expect(at("data-opening-number")).toBeLessThan(at("data-kremser-bench"));
    expect(at("data-kremser-bench")).toBeLessThan(at("data-example=\"1\""));
    expect(html).toContain("data-chart-caption");
  });

  it("draws every section under its own title, and nine examples in order", () => {
    for (const s of KREMSER_STEPS) expect(html, s.title).toContain(s.title.replace("'", "&#x27;"));
    const ns = [...html.matchAll(/data-example="(\d+)"/g)].map((m) => Number(m[1]));
    expect(ns).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    //  with no engine result (node), every example says so and none shows a number
    expect(html.split("data-example-pending").length - 1).toBe(9);
  });

  it("names the source 'Chapter case' and the case by its bundled identifier", () => {
    expect(SRC).toContain('label: "Chapter case"');
    expect(SRC).not.toMatch(/label: "Classroom"/);
    expect(SRC).not.toContain("tutorials/{KREMSER_WITNESS}");
  });

  it("still prints the engine's message verbatim", () => {
    expect(SRC).toContain("{classroom.err}");
    expect(SRC).toContain('title="choupoSolve (WASM)"');
  });

  it("every example and the figure carry an origin mark", () => {
    const examples = SRC.split("<Example n={").slice(1);
    expect(examples).toHaveLength(9);
    for (const e of examples) {
      expect(e.slice(0, 400), e.slice(0, 60)).toMatch(/liveMark\(SIX\)/);
      expect(e.slice(0, 700), e.slice(0, 60)).toContain('<OriginMark of="page" arithmetic=');
    }
  });
});
