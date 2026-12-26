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
  transferUnit.test.ts -- the `transfer-unit` EduTool, the handbook chapter
  "Height of a packed column: transfer units" (DEV.md 4c C222; C535).

  What it holds, and what it cannot.
    * Colburn's closed form AND the log-mean form against the NUMERICAL
      INTEGRAL of dy/(y - y*), the definition, so the chapter cannot state a
      relation its own algebra contradicts;
    * the divergence at A = R and the finite value at A = 1;
    * HETP = H_OG ln(lambda)/(lambda - 1) against the Kremser count (the
      derivation in the chapter) AND against the engine's own source;
    * the relations the chapter says the engine evaluates, each against the
      source file it names (the film heights, lambda, the Fenske KPI);
    * the engine half: the golden's Z = HETP x N_t equals the packing height
      the case declares, and the Fenske count of the golden's end compositions
      is the golden's stage count (read from the golden, not typed);
    * the form: a handbook chapter, the figure before the text, no gate.
  It cannot tell whether the prose MEANS what the source says; a reader does.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { chapterSlug } from "../src/ui/methods/chapters.js";
import {
  TRANSFER_UNIT_LIMITS, TRANSFER_UNIT_OPENING, TRANSFER_UNIT_QUIZ, TRANSFER_UNIT_STEPS,
} from "../src/ui/methods/transferUnitLesson.js";
import {
  colburnNOG, fenskeStages, hetpFromHog, hetpOverHog, impliedLambda, kremserStages,
  logMeanNOG, minimumAbsorptionFactor, nogByQuadrature, summariseBed,
} from "../src/ui/methods/transferUnitMath.js";
import { publishedBed, segmentFilms, TransferUnitTool } from "../src/ui/methods/TransferUnitTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "../..");
const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");
const DIST = "src/unitOperations/distillation/";

describe("Colburn's equation", () => {
  it("equals the numerical integral of the definition", () => {
    for (const [R, A] of [[0.9, 1.5], [0.95, 1.2], [0.99, 2], [0.5, 0.8], [0.8, 3]] as const) {
      const closed = colburnNOG(R, A)!;
      expect(closed).toBeCloseTo(nogByQuadrature(R, A), 3);
    }
  });
  it("is the change of composition over the log-mean driving force", () => {
    for (const [R, A] of [[0.9, 1.5], [0.95, 1.2], [0.99, 2], [0.5, 0.8], [0.8, 3], [0.95, 1]] as const) {
      expect(logMeanNOG(R, A)!).toBeCloseTo(colburnNOG(R, A)!, 9);
    }
    expect(logMeanNOG(0.99, 0.98)).toBeNull();
  });
  it("is R/(1-R) at A = 1: finite, and 99 at 99 % recovery", () => {
    expect(colburnNOG(0.99, 1)!).toBeCloseTo(99, 9);
    expect(nogByQuadrature(0.99, 1)).toBeCloseTo(99, 3);
  });
  it("diverges at A = R, not at A = 1, and has no answer below it", () => {
    const R = 0.99;
    expect(minimumAbsorptionFactor(R)).toBe(R);
    expect(colburnNOG(R, R + 1e-6)!).toBeGreaterThan(9 * colburnNOG(R, 1)!);
    expect(colburnNOG(R, R + 1e-12)!).toBeGreaterThan(colburnNOG(R, R + 1e-6)!);
    expect(colburnNOG(R, R - 1e-3)).toBeNull();
    expect(colburnNOG(R, 1)!).toBeLessThan(100);
  });
});

describe("HETP and the transfer unit", () => {
  it("Z = N_OG H_OG = N_t HETP for two straight lines", () => {
    for (const [R, A] of [[0.9, 1.5], [0.95, 1.2], [0.99, 2], [0.8, 0.9]] as const) {
      const H = 0.7;
      const Z = colburnNOG(R, A)! * H;
      expect(Z / kremserStages(R, A)!).toBeCloseTo(hetpFromHog(H, 1 / A), 9);
    }
  });
  it("is 1 at lambda = 1, below 1 above it and above 1 below it", () => {
    expect(hetpOverHog(1)).toBe(1);
    expect(hetpOverHog(2)).toBeLessThan(1);
    expect(hetpOverHog(0.5)).toBeGreaterThan(1);
  });
  it("impliedLambda inverts it", () => {
    for (const lam of [0.4, 1.3, 2.5, 8]) {
      expect(impliedLambda(hetpOverHog(lam))!).toBeCloseTo(lam, 6);
    }
  });
  it("is the point relation the packing models write", () => {
    expect(read(DIST + "TransferUnits.H")).toContain("h.HOG * std::log(lambda) / (lambda - 1.0)");
    for (const f of ["PackingRBF.cpp", "PackingDelft.cpp"]) expect(read(DIST + f), f).toContain("r.HETP = tu.HETP;");
  });
});

describe("the relations the chapter says the engine evaluates", () => {
  it("the film heights on superficial velocities, velocity coefficients and the effective area", () => {
    for (const f of ["PackingRBF.cpp", "PackingDelft.cpp"]) {
      const src = read(DIST + f);
      expect(src, f).toContain("r.HG = s.UGs / (r.kG * r.ae);");
      expect(src, f).toContain("r.HL = s.ULs / (r.kL * r.ae);");
      expect(src, f).toMatch(/transferUnits::heights\(r\.HG, r\.HL, (s\.lambda|lam)\);/);
    }
  });
  it("k_G of Rocha-Bravo-Fair goes as the 0.8 power of the summed effective velocities", () => {
    expect(read(DIST + "PackingRBF.cpp")).toContain("std::pow((Uge + ULe) * s.rhoG * S / s.muG, 0.8)");
  });
  it("the rate-based bed: lambda = m v/l, m a central difference, the columns it publishes", () => {
    const src = read(DIST + "RateBasedSegment.cpp");
    expect(src).toContain("st.lambda = c.m * vm / lm");
    expect(src).toContain("(ysOf(xlk + h) - ysOf(xlk - h)) / (2.0 * h)");
    for (const col of ["HOG", "HG", "HL", "m", "V", "L", "z"]) expect(src, col).toContain(`profile_.columns["${col}"]`);
    expect(src).toContain("transferUnits::heights(HGk, HLk, c.m * s.vm / s.lm);");
    expect(src).toContain("equimolar counter-diffusion is NOT imposed");
  });
  it("the KPI HETP of both packed beds is the bed height over the Fenske stages", () => {
    const rb = read(DIST + "RateBasedSegment.cpp"), tu = read(DIST + "ColumnTotalReflux.cpp");
    expect(rb).toContain("e.Nt = std::log((e.xT / (1.0 - e.xT)) / (e.xB / (1.0 - e.xB))) / std::log(e.alpha);");
    expect(rb).toContain("e.HETP = Hbed / e.Nt;");
    expect(rb).toContain("e.alpha = std::sqrt(alphaAt(y0, e.Ttop, Ptop) * alphaAt(xb, Tbelow, Pface.back()));");
    expect(tu).toContain("const scalar alpha = std::sqrt(alphaAt(top) * alphaAt(bot));");
    expect(tu).toContain("const scalar HETP = Hbed / Nt;");
    expect(tu).toContain('kpis_["HETP_local_mean"] = sHETP / np;');
    expect(tu).toContain("dy/dz = (y*(x = y) - y) / H_OG(z)");
  });
  it("the absorber unit solves the balances of a declared number of ideal stages", () => {
    const src = read("src/unitOperations/separation/Absorber.cpp");
    expect(src).toContain('oper->lookupScalar("stages")');
    expect(src).toContain("xs[i] = thomasSolve(a, b, c, d);");
  });
  it("the Theory Guide has the packed-bed label the registry points to", () => {
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:packed-bed}");
  });
});

describe("the engine half: the published bed", () => {
  const caseDir = "tutorials/steady/distillation/ratebased01_schulz_0p10bar";
  const expected = read(`${caseDir}/expected`);
  const kpi = (key: string): number => {
    const m = expected.match(new RegExp(`^kpi\\s+column\\s+${key}\\s+([-+0-9.eE]+)`, "m"));
    if (!m) throw new Error(`no KPI ${key} in the golden`);
    return Number(m[1]);
  };
  it("the golden's HETP times its stage count is the declared bed height", () => {
    const dict = read(`${caseDir}/system/flowsheetDict`);
    const h = Number(dict.match(/^\s*height\s+([0-9.]+)\s*m;/m)![1]);
    expect(kpi("HETP") * kpi("theoreticalStages_bed")).toBeCloseTo(h, 3);
  });
  it("the Fenske count of the golden's end compositions is the golden's stage count", () => {
    const n = fenskeStages(kpi("x_reflux_LK"), kpi("x_belowBed_LK"), kpi("alpha_mean"))!;
    expect(n / kpi("theoreticalStages_bed")).toBeCloseTo(1, 6);
    expect(fenskeStages(0.5, 0.5, 1)).toBeNull();
  });
  it("summariseBed sums dz/H_OG and takes the HETP from H_OG and lambda", () => {
    const n = 10, dz = 0.22;
    const z = Array.from({ length: n }, (_, k) => (k + 0.5) * dz);
    const HOG = Array.from({ length: n }, () => 0.5);
    const m = Array.from({ length: n }, () => 1.2), V = Array.from({ length: n }, () => 2), L = Array.from({ length: n }, () => 2);
    const s = summariseBed(z, HOG, m, V, L)!;
    expect(s.height).toBeCloseTo(2.2, 12);
    expect(s.NOG).toBeCloseTo(2.2 / 0.5, 12);
    expect(s.lambdaMean).toBeCloseTo(1.2, 12);
    expect(s.hetpFromSegments).toBeCloseTo(hetpFromHog(0.5, 1.2), 12);
  });
  it("publishedBed picks the profile that carries H_OG and the KPIs of its unit", () => {
    const b = publishedBed(
      [{ unit: "other", columns: { z: [1] } },
       { unit: "column", columns: { z: [0.1, 0.2], HOG: [0.4, 0.4], HG: [0.3, 0.3], HL: [0.2, 0.2],
         m: [1, 1], V: [1, 1], L: [2, 2] } }],
      { column: { HETP: 0.16, theoreticalStages_bed: 13.7, x_reflux_LK: 0.8, x_belowBed_LK: 0.2, alpha_mean: 1.2 } });
    expect(b?.unit).toBe("column");
    expect(b?.HETP).toBe(0.16);
    expect(b?.alpha).toBe(1.2);
    expect(publishedBed([{ unit: "x", columns: { z: [1] } }], {})).toBeNull();
    const f = segmentFilms(b!, 1)!;
    expect(f.lambda).toBeCloseTo(0.5, 12);
    expect(f.sum).toBeCloseTo(0.3 + 0.5 * 0.2, 12);
    expect(f.share).toBeCloseTo(0.5 * 0.2 / 0.4, 12);
    expect(segmentFilms({ ...b!, HG: undefined as unknown as number[] }, 0)).toBeNull();
  });
});

describe("the chapter is a handbook chapter", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TransferUnitTool)));
  const src = read("gui/src/ui/methods/TransferUnitTool.tsx");
  it("opens on its summary, with no lead box, no anchor tag and no prediction gate", () => {
    expect(html).toContain("data-handbook-opening");
    expect(html).toContain("Height of a packed column: transfer units");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-lesson-anchor-tag");
    expect(html).not.toContain("data-waits-for-prediction");
    expect(src).toContain('form: "handbook"');
    expect(src).not.toMatch(/\bgate\(/);
    expect(TRANSFER_UNIT_OPENING).toContain("Z = H_{OG} N_{OG}");
  });
  it("draws the figure and its controls before the first section's text", () => {
    const fig = html.indexOf('data-plot="nog-vs-A"');
    expect(fig).toBeGreaterThan(0);
    expect(fig).toBeLessThan(html.indexOf("In a slice"));
    expect(html.indexOf("data-handbook-opening")).toBeLessThan(fig);
  });
  it("has one section per quantity, titled by it, in order, then Problems and Limits", () => {
    const at = TRANSFER_UNIT_STEPS.map((s) => html.indexOf(`>${s.title}</h4>`));
    for (const i of at) expect(i).toBeGreaterThan(0);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html.indexOf(">Problems</h4>")).toBeGreaterThan(at[at.length - 1]!);
    expect(html.indexOf(">Limits and sources</h4>")).toBeGreaterThan(html.indexOf(">Problems</h4>"));
    //  a section's step does not repeat the section's title, and carries no step number
    expect(html).not.toMatch(/<h5[^>]*>\d+ · /);
  });
  it("stands seven worked examples in the text, each key the whole title", () => {
    const titles = [...html.matchAll(/<h5[^>]*>(Example \d+\. [^<]+)<\/h5>/g)].map((m) => m[1]!);
    expect(titles.map((t) => Number(t.match(/^Example (\d+)/)![1]))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const t of titles) expect(chapterSlug(t).length, t).toBeLessThan(80);
  });
  it("runs the engine when it opens: no button stands before the run", () => {
    expect(src).toContain('useMethodRun(TRANSFER_UNIT_WITNESS, [], "", "choupoSolve")');
    expect(html).not.toContain("data-engine-run");
    expect(html).toContain("data-example-pending");
  });
  it("the prose names files, never a line number, and no second person", () => {
    const prose = [TRANSFER_UNIT_OPENING,
      ...TRANSFER_UNIT_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.derivation ?? []).map((d) => d.step)]),
      ...TRANSFER_UNIT_LIMITS.flatMap((l) => [l.title, l.body]),
      ...TRANSFER_UNIT_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options])].join("\n");
    expect(prose).not.toMatch(/\.(cpp|H):\d/);
    expect(prose).not.toMatch(/\b(you|your)\b/i);
    expect(prose).not.toMatch(/\(step \d\)/);
  });
});

describe("the registry, the lesson and the guide", () => {
  const t = METHOD_TOOLS.find((x) => x.id === "transfer-unit")!;
  it("is a live tool with a blurb of at most twelve words and an engine origin", () => {
    expect(t.status).toBe("live");
    expect(t.blurb.split(/\s+/).length).toBeLessThanOrEqual(12);
    expect(t.origins).toContain("engine");
    expect(t.theory).toBe("sec:packed-bed");
  });
  it("the lesson has its sections in order, four problems and limits", () => {
    expect(TRANSFER_UNIT_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(TRANSFER_UNIT_QUIZ.map((q) => q.id)).toEqual(["which-number", "pole", "hetp-lambda", "why-split"]);
    expect(TRANSFER_UNIT_LIMITS.map((l) => l.id)).toEqual(["straight", "hog-constant", "bed", "axial"]);
    const ns = new Set(TRANSFER_UNIT_STEPS.map((s) => s.n));
    for (const q of TRANSFER_UNIT_QUIZ) for (const n of q.steps) expect(ns.has(n), q.id).toBe(true);
  });
  it("the chapter says 99 at 99 % recovery, and the closed form agrees", () => {
    const body = TRANSFER_UNIT_STEPS.find((s) => s.n === 3)!.body;
    expect(body).toContain("99 at 99 % recovery");
    expect(colburnNOG(0.99, 1)!).toBeCloseTo(99, 9);
  });
  it("the Tutorials Guide has its section", () => {
    const g = read("docs/eduToolsGuide.tex");
    expect(g).toContain("\\label{sec:edu-transfer-unit}");
    expect(g).toContain("tool=transfer-unit");
  });
});
