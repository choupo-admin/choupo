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
  Local-composition models, the handbook chapter (C535 rollout, Mixtures).

  The defects each group would have caught:
    * a relation stated in the chapter that the engine no longer evaluates
      (every ENGINE fragment must still be in the engine's source);
    * the page's arithmetic drifting from the engine's (the three equations
      are held to a run of choupoProps on the chapter's own scratch case, and
      to identities no parameter can break);
    * the Wilson curvature written wrongly (the closed form of the section on
      liquid-liquid separation is held to a numerical second derivative);
    * coaching chrome coming back (a lead box, anchor tags, second-person
      prose), or the figure leaving the head of the chapter;
    * a link written to the old page's headings opening nothing.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { describe, expect, it } from "vitest";

import { chapterSlug } from "../src/ui/methods/chapters.js";
import {
  LC_MODELS, LC_PAIR, LC_ROWS, curvature, excessGibbs, gammaScanFromCsv, lcCaseRaw, lcCsv, lcPropsDict,
  lcRecords, mixingGibbs, nrtlLnGamma, pageLnGamma, uniquacParts, wilsonLnGamma, wilsonSizeOnly,
  type GammaScan, type LcModel,
} from "../src/ui/methods/localCompositionBench.js";
import { LC_LIMITS, LC_OPENING, LC_QUIZ, LC_STEPS } from "../src/ui/methods/localCompositionLesson.js";
import { LocalCompositionTool } from "../src/ui/methods/LocalCompositionTool.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");
const flat = (s: string): string => s.replace(/\s+/g, " ");

const SECTION_TITLES = [
  "Activity coefficient and excess Gibbs energy", "Local composition", "Wilson equation", "NRTL equation",
  "UNIQUAC equation", "Liquid-liquid separation", "Pair without parameters", "Choice of model",
] as const;
const EXAMPLE_TITLES = [
  "Example 1. Activity coefficients and excess Gibbs energy at one composition",
  "Example 2. Wilson coefficients and activity coefficients",
  "Example 3. NRTL energies, weights and activity coefficients",
  "Example 4. UNIQUAC combinatorial and residual parts",
  "Example 5. Curvature of the Gibbs energy of mixing",
  "Example 6. Wilson equation with zero energy parameters",
  "Example 7. Three models at mid-composition and at infinite dilution",
] as const;

describe("the chapter states the relations the engine evaluates", () => {
  const D = "src/thermo/activityCoefficient/";
  const ENGINE: readonly (readonly [string, string])[] = [
    [D + "Wilson.cpp", "L[i*n_+j] = (V_[j] / V_[i]) * std::exp(-Amat_[i*n_+j] / RT);"],
    [D + "Wilson.cpp", "if (idealPair_[i*n_+j]) { L[i*n_+j] = 1.0; continue; }"],
    [D + "Wilson.cpp", "lnGamma[i] = 1.0 - std::log(S[i]) - sum2;"],
    [D + "Wilson.cpp", "comps[k].hasVliqT() && comps[k].VliqT() != 298.15"],
    [D + "Wilson.cpp", "V_[i] = comps[i].Vliq();"],
    [D + "NRTL.cpp", "scalar t = a(i,j) + b(i,j) / T;"],
    [D + "NRTL.cpp", "G [i*n_+j] = std::exp(-alpha(i,j) * t);"],
    [D + "NRTL.cpp", "alphaMat_[i*n_ + j] = alphaMat_[j*n_ + i] = 0.3;"],
    [D + "NRTL.cpp", "if (!dgMat_.empty()) return gammaTernary(T, x);"],
    [D + "UNIQUAC.cpp", "tau[i*n_ + j] = std::exp(-(a(i,j) + b(i,j) * T + c(i,j) * T * T) / T);"],
    [D + "UNIQUAC.cpp", "l[i] = (z_coord_ / 2.0) * (r_[i] - q_[i]) - (r_[i] - 1.0);"],
    [D + "UNIQUAC.cpp", "const scalar phiOverX = r_[i] / sumRx;"],
    [D + "UNIQUAC.cpp", "scalar lnGammaR = q_[i] * (1.0 - std::log(sumThetaTau) - sumFrac);"],
    [D + "UNIQUAC.H", "static constexpr scalar z_coord_ = 10.0;"],
    [D + "UNIQUAC.cpp", 'resolveIdealPairSubstitution("UNIQUAC", idealDefaulted);'],
    [D + "NRTL.cpp", 'resolveIdealPairSubstitution("NRTL", idealDefaulted);'],
    [D + "Wilson.cpp", 'resolveIdealPairSubstitution("Wilson", idealDefaulted);'],
    ["src/core/Constants.H", "constexpr scalar R = 8.314462618;"],
  ];
  it.each(ENGINE)("%s still holds: %s", (file, fragment) => {
    expect(flat(read(file))).toContain(flat(fragment));
  });
  it("the authorisation of a substituted pair lives where the chapter says", () => {
    const h = flat(read("src/thermo/ApproximationAuthorisation.H"));
    expect(h).toContain("`approximations { ... }` stays at the TOP LEVEL");
    expect(h).toContain("A model MUST refuse an unauthorised substitution.");
  });
});

describe("the records are the catalogue's, read and never typed", () => {
  const rec = lcRecords();
  it("reads the three pair records and the two component records", () => {
    for (const v of [...rec.V, ...rec.r, ...rec.q]) expect(v).toBeGreaterThan(0);
    expect(rec.wilson.file).toMatch(/parameters\/Wilson\/acetone-methanol\.dat$/);
    expect(rec.nrtl.file).toMatch(/parameters\/NRTL\/acetone-methanol\.dat$/);
    expect(rec.uniquac.file).toMatch(/parameters\/UNIQUAC\/acetone-methanol\.dat$/);
    expect(rec.nrtl.alpha).toBeGreaterThan(0);
    expect(rec.fittedInCase).toContain("acetone-methanol");
  });
  it("orients each record's i and j on the chapter's components 1 and 2", () => {
    for (const m of LC_MODELS) {
      const raw = read(`data/standards/parameters/${m}/acetone-methanol.dat`);
      expect(raw).toMatch(new RegExp(`\\bi\\s+${LC_PAIR[0]};`));
    }
    expect(read("data/standards/parameters/Wilson/acetone-methanol.dat"))
      .toMatch(new RegExp(`A_ij\\s+${rec.wilson.A12.toFixed(8)};`));
  });
});

describe("the page's arithmetic is the engine's", () => {
  const rec = lcRecords();
  //  Rows of gamma_<model>.csv written by choupoProps (the build of the
  //  primary checkout at f5a205847e, 2026-12-06) on the chapter's scratch
  //  case at 323.15 K: x1, gamma_acetone, gamma_methanol.
  const ENGINE_ROWS: Readonly<Record<LcModel, readonly (readonly [number, number, number])[]>> = {
    Wilson: [[0, 1.89046351, 1], [0.5, 1.17228543, 1.17081806], [1, 1, 1.90024732]],
    NRTL: [[0, 1.89543909, 1], [0.5, 1.17136854, 1.17287427], [1, 1, 1.88567475]],
    UNIQUAC: [[0, 1.88297581, 1], [0.5, 1.17225569, 1.17144303], [1, 1, 1.89029315]],
  };
  it.each(LC_MODELS)("%s reproduces the engine's rows to the printed digits", (m) => {
    for (const [x1, g1, g2] of ENGINE_ROWS[m]) {
      const ln = pageLnGamma(m, x1, 323.15, rec);
      expect(Math.abs(Math.exp(ln[0]) - g1), `${m} γ1 at ${x1}`).toBeLessThan(2e-8);
      expect(Math.abs(Math.exp(ln[1]) - g2), `${m} γ2 at ${x1}`).toBeLessThan(2e-8);
    }
  });
  it.each(LC_MODELS)("%s satisfies the Gibbs-Duhem equation", (m) => {
    const h = 1e-5;
    for (const x1 of [0.1, 0.35, 0.6, 0.9]) {
      const a = pageLnGamma(m, x1 - h, 310, rec), b = pageLnGamma(m, x1 + h, 310, rec);
      const d1 = (b[0] - a[0]) / (2 * h), d2 = (b[1] - a[1]) / (2 * h);
      expect(Math.abs(x1 * d1 + (1 - x1) * d2)).toBeLessThan(1e-7);
    }
  });
  it("the neutral values of a pair without parameters give what the chapter says", () => {
    const x = [0.3, 0.7] as const;
    for (const v of wilsonLnGamma(x, [[1, 1], [1, 1]])) expect(Math.abs(v)).toBeLessThan(1e-15);
    for (const v of nrtlLnGamma(x, [[0, 0], [0, 0]], [[1, 1], [1, 1]])) expect(Math.abs(v)).toBeLessThan(1e-15);
    const u = uniquacParts(x, rec.r, rec.q, [[1, 1], [1, 1]]);
    for (const v of u.lnR) expect(Math.abs(v)).toBeLessThan(1e-14);
    expect(Math.abs(u.lnC[0])).toBeGreaterThan(1e-4);   // athermal, and other than ideal
  });
  it("NRTL at α = 0 is the two-suffix Margules equation", () => {
    const t12 = 0.4, t21 = 0.7, x1 = 0.3;
    const ln = nrtlLnGamma([x1, 1 - x1], [[0, t12], [t21, 0]], [[1, 1], [1, 1]]);
    expect(ln[0]).toBeCloseTo((1 - x1) ** 2 * (t12 + t21), 12);
    expect(ln[1]).toBeCloseTo(x1 ** 2 * (t12 + t21), 12);
  });
  it("Example 6: zero Wilson energies leave the size term", () => {
    const [a, b] = wilsonSizeOnly(0.5, 2);
    expect(a).toBeCloseTo(1 - Math.log(1.5) - 1 / 1.5, 12);
    expect(b).toBeCloseTo(1 - Math.log(0.75) - 2 / 1.5, 12);
    expect(a).toBeLessThan(0);
  });
  it("the Wilson curvature of the chapter is the second derivative of its Gibbs energy of mixing", () => {
    const gM = (x1: number, L12: number, L21: number): number => {
      const x2 = 1 - x1;
      return x1 * Math.log(x1) + x2 * Math.log(x2) - x1 * Math.log(x1 + L12 * x2) - x2 * Math.log(x2 + L21 * x1);
    };
    const closed = (x1: number, L12: number, L21: number): number => {
      const x2 = 1 - x1;
      return (L12 / (x1 + L12 * x2)) ** 2 / x1 + (L21 / (x2 + L21 * x1)) ** 2 / x2;
    };
    const h = 1e-4;
    for (const [L12, L21] of [[0.2, 0.3], [0.05, 0.02], [2, 0.5], [0.7134, 0.7009], [5, 4]] as const)
      for (const x1 of [0.05, 0.3, 0.5, 0.8, 0.95]) {
        const num = (gM(x1 + h, L12, L21) - 2 * gM(x1, L12, L21) + gM(x1 - h, L12, L21)) / (h * h);
        expect(num / closed(x1, L12, L21), `Λ ${L12}, ${L21} at ${x1}`).toBeCloseTo(1, 4);
        expect(closed(x1, L12, L21)).toBeGreaterThan(0);
      }
  });
  it("Examples 1 and 5 read a scan as the engine writes it", () => {
    const s: GammaScan = { x1: [], g1: [], g2: [] };
    for (let i = 0; i < LC_ROWS; i += 1) {
      const x1 = i / (LC_ROWS - 1), ln = pageLnGamma("NRTL", x1, 323.15, rec);
      s.x1.push(x1); s.g1.push(Math.exp(ln[0])); s.g2.push(Math.exp(ln[1]));
    }
    const csv = [`x[${LC_PAIR[0]}],gamma_${LC_PAIR[0]},gamma_${LC_PAIR[1]}`,
      ...s.x1.map((x, i) => `${x.toExponential(8)},${s.g1[i]!.toExponential(8)},${s.g2[i]!.toExponential(8)}`)].join("\n");
    const back = gammaScanFromCsv(csv)!;
    expect(back.x1.length).toBe(LC_ROWS);
    expect(back.g1[0]).toBeCloseTo(s.g1[0]!, 7);
    expect(gammaScanFromCsv("a,b\n1,2")).toBeNull();
    expect(mixingGibbs(back)[0]).toBe(0);
    const c = curvature(back);
    expect(c.length).toBe(LC_ROWS - 2);
    for (const p of c) { expect(p.d2).toBeGreaterThan(0); expect(p.d2).toBeLessThan(1 / (p.x1 * (1 - p.x1))); }
    expect(excessGibbs(0.5, back.g1[10]!, back.g2[10]!)).toBeGreaterThan(0);
  });
});

describe("the engine's case", () => {
  it("declares one composition scan per model, each naming the pair with an empty block", () => {
    const d = lcPropsDict(323.15);
    for (const m of LC_MODELS) {
      expect(d).toContain(`model ${m};`);
      expect(d).toContain(`output      { file ${lcCsv(m)}; }`);
    }
    expect(d.match(/binaryParameters \{ acetone-methanol \{ \} \}/g)?.length).toBe(3);
    expect(d.match(/T {12}323\.15 K;/g)?.length).toBe(3);
    expect(d).toContain(`n ${LC_ROWS};`);
  });
  it("is a scratch copy of the bundled host with its components replaced", () => {
    const raw = lcCaseRaw(298.15);
    expect(Object.keys(raw).sort()).toEqual(["constant/thermoPhysPropDict", "system/controlDict", "system/propsDict"]);
    expect(raw["constant/thermoPhysPropDict"]).toMatch(/components\s+\( acetone {2}methanol \)/);
    expect(raw["constant/thermoPhysPropDict"]).not.toMatch(/components\s*\([^)]*\b(ethanol|water)\b/);
    expect(raw["system/controlDict"]).toContain("application   choupoProps;");
  });
});

describe("the chapter is a handbook chapter", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(LocalCompositionTool)));
  const src = read("gui/src/ui/methods/LocalCompositionTool.tsx");
  it("opens on its summary, with the figure in the first section", () => {
    expect(html).toContain("data-handbook-opening");
    expect(html).toContain("Local-composition models: Wilson, NRTL, UNIQUAC");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-lesson-anchor-tag");
    expect(html).not.toContain("In ten minutes");
    const first = html.indexOf('data-handbook-section="activity-coefficient"');
    const figure = html.indexOf('data-card="local-composition-figure"');
    const second = html.indexOf('data-handbook-section="local-composition"');
    expect(first).toBeGreaterThan(0);
    expect(figure).toBeGreaterThan(first);
    expect(figure).toBeLessThan(html.indexOf("partial molar properties of one function"));
    expect(second).toBeGreaterThan(figure);
    expect(src).toMatch(/form:\s*"handbook"/);
    expect(src).not.toMatch(/\blead\b\s*[:,]/);
  });
  it("has one section per quantity or model, in order, and seven examples where their quantity is defined", () => {
    expect(LC_STEPS.map((s) => s.title)).toEqual([...SECTION_TITLES]);
    let at = 0;
    for (const t of SECTION_TITLES) {
      const i = html.indexOf(`>${t}</h4>`, at);
      expect(i, t).toBeGreaterThan(at);
      at = i;
    }
    at = 0;
    for (const t of EXAMPLE_TITLES) {
      const i = html.indexOf(`>${t}</h5>`, at);
      expect(i, t).toBeGreaterThan(at);
      at = i;
      expect(chapterSlug(t).length, `${t}: the key is the whole title`).toBeLessThan(80);
    }
    expect(html.indexOf(">Problems</h4>")).toBeGreaterThan(at);
    expect(html.indexOf(">Limits and sources</h4>")).toBeGreaterThan(html.indexOf(">Problems</h4>"));
  });
  it("keeps the ids of the page's questions, each pointing to a section", () => {
    expect(LC_QUIZ.map((q) => q.id)).toEqual(["two-assumptions", "boltzmann", "wilson", "nrtl-alpha", "uniquac"]);
    for (const q of LC_QUIZ) expect(html).toContain(`data-quiz-question="${q.id}"`);
  });
  it("is written without coaching, and titles each limit by a noun phrase", () => {
    const prose = [LC_OPENING, ...LC_STEPS.flatMap((s) => [s.title, s.body, s.note ?? ""]),
      ...LC_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options]), ...LC_LIMITS.flatMap((l) => [l.title, l.body])].join("\n");
    expect(prose).not.toMatch(/\b(you|your|we|let us|imagine|notice)\b/i);
    expect(prose).not.toMatch(/misconception|by the end|in ten minutes|prediction/i);
    expect(prose).not.toMatch(/\.(cpp|H):\d/);
    for (const l of LC_LIMITS) expect(l.title, l.id).not.toMatch(/[.!?]$|\b(is|are|does|cannot)\b/);
  });
  it("marks every number: the engine's run, the page's arithmetic, what the reader set", () => {
    const kinds = new Set<string>();
    for (const m of src.matchAll(/<OriginMark\s+of=(?:\{\[([^\]]*)\]\}|"(\w+)")/g)) {
      if (m[2]) kinds.add(m[2]);
      else for (const w of (m[1] ?? "").matchAll(/"(\w+)"/g)) kinds.add(w[1]!);
    }
    expect([...kinds].sort()).toEqual(["assumption", "engine", "page"]);
  });
  it("old links to the page's headings have a heading to open", () => {
    //  old chapter key -> the heading it must open now (the table handed to the architect)
    const ALIASES: Readonly<Record<string, string>> = {
      "the-idea-a-molecule-does-not-see-the-bulk-composition": "Local composition",
      "boltzmann-does-the-weighting": "Local composition",
      "nrtl-buy-back-the-non-randomness-with-a-third-parameter": "NRTL equation",
      "uniquac-split-the-problem-in-two-before-modelling-either-half": "UNIQUAC equation",
      "which-one-and-the-honest-answer": "Choice of model",
      "the-question": "Activity coefficient and excess Gibbs energy",
      "what-you-see": "Wilson equation",
      "why-it-goes-wrong": "Pair without parameters",
    };
    for (const t of Object.values(ALIASES)) expect(html, t).toContain(`>${t}</h4>`);
    expect(SECTION_TITLES.map((s) => chapterSlug(s))).toEqual([
      "activity-coefficient-and-excess-gibbs-energy", "local-composition", "wilson-equation", "nrtl-equation",
      "uniquac-equation", "liquid-liquid-separation", "pair-without-parameters", "choice-of-model",
    ]);
  });
});
