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
  interiorPointLesson -- the handbook chapter "How does an interior-point
  method find the minimum?", held to what it claims about itself:

    * every file:line of CITATIONS is read back against the tree; every case
      and Theory Guide label exists; no file:line stands in the chapter's prose;
    * the constants the text quotes are the engine's (IPParameters.H);
    * the recorded runs are internally consistent, and the answers of the
      problems and the arithmetic of the examples are recomputed here: the
      relation s = mu / z at the end of HS21, the update rule against every
      recorded update of WB2000, the corner of the filter, the stiffness ladder,
      the element potentials, the log slope of the mixture, the relative gap of
      HS116;
    * the chapter is a handbook chapter: the form is set, the tool is
      registered with a live Theory Guide destination, no text addresses the
      reader, and the rendered page prints no NaN and no "undefined".

  WHAT THIS CANNOT PROVE: that the recorded runs would be reproduced on another
  platform to the last digit (the trace's digits depend on the maths library),
  nor that a chapter teaches; the second is read by a person.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync, readFileSync } from "node:fs";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  CITATIONS, GIBBS, HS116, HS21, HS6, HS7, IP_CASES, IP_LABELS, IP_LIMITS, IP_OPENING, IPM_QUIZ, IPM_STEPS,
  PROVENANCE, R1_ROWS, WB2000, attemptRows, corner, iterates, lastPush, muLadder, muRule, muUpdates, r1Summary, wallDistances,
} from "../src/ui/methods/interiorPointLesson.js";
import { InteriorPointTool } from "../src/ui/methods/InteriorPointTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = new URL("../../", import.meta.url);
const text = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf-8");

describe("interior-point: what the chapter says about Choupo is true", () => {
  it("every file:line it cites is in the tree and says what it is cited for", () => {
    expect(CITATIONS.length).toBeGreaterThanOrEqual(12);
    for (const c of CITATIONS) {
      const at = text(c.file).split("\n")[c.line - 1] ?? "";
      expect(at, `${c.file}:${c.line} should contain "${c.contains}"`).toContain(c.contains);
    }
  });
  it("every case and Theory Guide label it names exists", () => {
    for (const d of IP_CASES) expect(existsSync(new URL(`${d}/system/controlDict`, ROOT)), d).toBe(true);
    const tex = text("docs/theoryGuide.tex");
    for (const l of IP_LABELS) expect(tex, l).toContain(`\\label{${l}}`);
  });
  it("the recorded run names its script and the script exists", () => {
    expect(PROVENANCE.script).toBe("bin/curate/interior_point_edutool_table.py");
    expect(existsSync(new URL(PROVENANCE.script, ROOT))).toBe(true);
  });
  it("no `File.cpp:line` stands in the prose of the chapter, and every file its engine notes name exists", () => {
    const all = [text("gui/src/ui/methods/interiorPointLesson.ts"), text("gui/src/ui/methods/InteriorPointTool.tsx")];
    const prose = IPM_STEPS.map((s) => `${s.body} ${s.note ?? ""}`).join("\n");
    expect(prose).not.toMatch(/\.(?:cpp|H):\d+/);
    expect(all[1]).not.toMatch(/\.(?:cpp|H):\d+/);
    const named = new Set([...prose.matchAll(/\b([A-Za-z]+\.(?:cpp|H))\b/g)].map((m) => m[1]!));
    const tree = ["src/solver/ip/", "src/unitOperations/reactor/gibbsMethod/"];
    for (const f of named) {
      expect(tree.some((d) => existsSync(new URL(d + f, ROOT))), f).toBe(true);
    }
  });
  it("the constants the text quotes are the engine's", () => {
    const h = text("src/solver/ip/IPParameters.H");
    expect(h).toMatch(/gammaTheta\s*=\s*1\.0e-5/);
    expect(h).toMatch(/gammaPhi\s*=\s*1\.0e-5/);
    expect(h).toMatch(/kappaMu\s*=\s*0\.2;/);
    expect(h).toMatch(/thetaMu\s*=\s*1\.5;/);
    expect(h).toMatch(/tauMin\s*=\s*0\.99;/);
    expect(h).toMatch(/tol\s*=\s*1\.0e-8;/);
    expect(h).toMatch(/dw0Bar\s*=\s*1\.0e-4;/);
    expect(h).toMatch(/kappaWPlusBar\s*=\s*100\.0;/);
    expect(h).toMatch(/kappaWPlus\s*=\s*8\.0;/);
    expect(h).toMatch(/kappaWMinus\s*=\s*1\.0 \/ 3\.0;/);
    expect(h).toMatch(/rho\s*=\s*1000\.0;/);
    expect(h).toMatch(/kappaResto\s*=\s*0\.9;/);
    expect(text("src/solver/ip/BarrierUpdate.H")).toContain("p_.tol / 10.0");
    expect(text("src/solver/ip/Restoration.cpp")).toContain("zeta_(std::sqrt(mu))");
  });
});

describe("interior-point: the recorded runs agree with each other and with the arithmetic", () => {
  it("the path has one point per row and the iterates are the start then the path", () => {
    for (const run of [HS21, WB2000, HS6, HS7]) {
      expect(run.path.length).toBe(run.rows.length);
      expect(run.rows.map((r) => r.it)).toEqual(run.rows.map((_, i) => i));
      for (const r of run.rows) expect(["phi", "theta", "resto"]).toContain(r.type);
    }
    expect(iterates(HS21).length).toBe(HS21.rows.length + 1);
  });
  it("the level curves of HS21 pass through the engine's own optimum", () => {
    const x = HS21.x!;
    const f = 0.01 * x[0]! ** 2 + x[1]! ** 2 - 100;
    expect(Math.abs(f - (HS21.fStar ?? NaN))).toBeLessThan(1e-6);
    expect(Math.abs(x[0]! - (HS21.activeBound?.at ?? NaN))).toBeLessThan(1e-6);
  });
  it("Example 1: s = mu / z at the end of HS21, and the barrier minimiser on x2 = 0 is sqrt(1 + 50 mu) - 1", () => {
    const d = wallDistances(HS21);
    const z = HS21.activeBound?.z ?? NaN;
    const mu = HS21.rows[HS21.rows.length - 1]!.mu;
    expect(z).toBeCloseTo(0.04, 6);
    expect(z).toBeCloseTo(0.02 * 2, 12);                       // the slope of f at the bound
    expect(lastPush(HS21)).toBeGreaterThan(0.038);
    expect(lastPush(HS21)).toBeLessThan(0.042);
    expect(d[d.length - 1]! / (mu / z)).toBeGreaterThan(0.95);
    expect(d[d.length - 1]! / (mu / z)).toBeLessThan(1.05);
    expect(Math.sqrt(1 + 50 * mu) - 1).toBeCloseTo(mu / z, 12);
    expect(d[0]).toBeCloseTo(0.02, 6);
    expect(muLadder(HS21)[0]).toBeCloseTo(0.1, 12);
    expect(muLadder(HS21).every((m, i, a) => i === 0 || m < a[i - 1]!)).toBe(true);
  });
  it("Example 2: the monotone rule reproduces every recorded update of WB2000", () => {
    const ups = muUpdates(WB2000);
    expect(ups.length).toBe(5);
    for (const u of ups) expect(Math.abs(muRule(u.from).value / u.to - 1), `mu ${u.from}`).toBeLessThan(2e-3);
    expect(muRule(0.1).term).toBe("linear");
    expect(muRule(0.02).term).toBe("power");
    expect(0.2 ** (1 / 0.5)).toBeCloseTo(0.04, 12);            // the crossover kappa^(1/(theta-1))
  });
  it("Example 3: iteration 8 of WB2000 took 21 trials, left by restoration, and theta then fell", () => {
    const r = WB2000.rows;
    expect(r[8]!.ls).toBe(21);
    expect(r[8]!.type).toBe("resto");
    expect(r[8]!.theta).toBeGreaterThan(0.99);
    expect(r[9]!.theta).toBeCloseTo(0.381, 2);
    expect(r[9]!.theta).toBeLessThan(0.9 * r[8]!.theta);       // the restoration exit rule
    expect(r[10]!.theta).toBeLessThan(1e-4);
    expect(WB2000.restorations).toBe(1);
  });
  it("a filter corner is the iterate a hair toward better (the problem of the quiz)", () => {
    const [ct, cp] = corner(8, 5);
    expect(ct).toBeCloseTo(7.99992, 10);
    expect(cp).toBeCloseTo(4.99992, 10);
  });
  it("Example 4: HS6 stiffness ladder is 0, 1e-4, 1e-2 then 1, each factor 100", () => {
    const a = attemptRows(HS6)[0]!;
    expect(a.attempts.map((e) => e.dw)).toEqual([0, 1e-4, 1e-2]);
    expect(a.attempts[0]!.got).toEqual([1, 2, 0]);
    expect(a.attempts[0]!.wanted).toEqual([2, 1, 0]);
    expect(a.settled).toBe(1);
    expect(1e-4 * 100).toBeCloseTo(1e-2, 15);
    expect(1e-2 * 100).toBe(1);
    expect(HS6.inertiaCorrections).toBe(2);
  });
  it("HS7 needs stiffness many times, up to a very large value", () => {
    expect(HS7.inertiaCorrections).toBeGreaterThanOrEqual(10);
    expect(Math.max(...HS7.rows.map((r) => r.dw))).toBeGreaterThan(1e6);
  });
  it("Example 7: HS116 ends below the listed value by 9.2e-6 relative", () => {
    expect(HS116.published).toBe(97.5884089805);
    expect(Math.abs(HS116.f - 97.5875096)).toBeLessThan(1e-6);
    expect((HS116.published - HS116.f) / HS116.f).toBeGreaterThan(9.1e-6);
    expect((HS116.published - HS116.f) / HS116.f).toBeLessThan(9.3e-6);
    expect(text("docs/theoryGuide.tex")).toContain("97.5875096");
    expect(text("docs/theoryGuide.tex")).toContain("97.5884090");
    expect(text("test/interior_point_hs.cpp")).toContain("97.5884089805");
  });
  it("Example 5: mu falls, and the multipliers are minus the element potentials (lambda_H = 8.496 gives pi_H = -8.496)", () => {
    const mu = GIBBS.iterations.map((r) => r["mu"] as number);
    expect(mu.length).toBeGreaterThan(3);
    expect(mu[0]).toBeCloseTo(0.1, 12);
    for (let i = 1; i < mu.length; i += 1) expect(mu[i]!).toBeLessThanOrEqual(mu[i - 1]!);
    for (const e of ["C", "H", "O"]) {
      const l = GIBBS.bridge[`lambda_${e}`] as number, p = GIBBS.bridge[`pi_${e}`] as number;
      expect(Math.abs(l + p), e).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(p)));
    }
    expect(GIBBS.bridge["lambda_H"]).toBeCloseTo(8.496, 3);
    expect(GIBBS.bridge["pi_H"]).toBeCloseTo(-8.496, 3);
    expect(Math.abs(GIBBS.bridge["pi_H"]! + GIBBS.bridge["lambda_H"]!) / Math.abs(GIBBS.bridge["pi_H"]!)).toBeLessThan(3e-9);
  });
  it("Example 6 and the problems: the default's correction is small except in three named solves; ln(1e-12) = -27.6", () => {
    expect(R1_ROWS.length).toBeGreaterThan(10);
    const def = r1Summary("condensedPhases"), all = r1Summary("everyAmount");
    expect(def.above.sort()).toEqual([
      "gibbs06_thermal_nox.burner", "gibbs14 @ 0.8336 bar (liquid absent, one outlet)", "gibbs14 @ 0.84 bar (liquid present, two outlets)",
    ]);
    expect(def.within).toBe(def.n - 3);
    expect(all.max).toBeGreaterThan(1e8);
    expect(all.within).toBeLessThan(all.n / 2);
    expect(text("bin/curate/check_gibbs_interior_point.py")).toContain('not got.get("ip_rescuedByPolish")');
    expect(Math.log(1e-12)).toBeCloseTo(-27.631, 3);
  });
  it("the problems' remaining answers: s = mu / z at 1e-6, the fraction-to-boundary limit, the restoration exit", () => {
    expect(1e-6 / 0.04).toBeCloseTo(2.5e-5, 12);
    expect(Math.sqrt(1 + 50e-6) - 1).toBeCloseTo(2.49997e-5, 10);
    expect(0.99 * 0.02 / 0.5).toBeCloseTo(0.0396, 12);         // tau s / (-d_s)
    expect(Math.max(0.99, 1 - 0.1)).toBe(0.99);
    expect(0.9 * 0.994).toBeCloseTo(0.8946, 10);
  });
});

describe("interior-point: the registry, the form and the references", () => {
  const tool = METHOD_TOOLS.find((m) => m.id === "interior-point");
  it("is a live notes page on the numerics shelf with a real Theory Guide label", () => {
    expect(tool).toBeTruthy();
    expect(tool!.kind).toBe("notes");
    expect(tool!.status).toBe("live");
    expect(tool!.discipline).toBe("Flowsheeting & numerics");
    expect(IP_LABELS).toContain(tool!.theory);
  });
  it("its reference is Wachter and Biegler 2006, verified", () => {
    const refs = JSON.parse(text("gui/src/ui/methods/lessonReferences.json")).lessons["interior-point"];
    expect(refs.references[0].doi).toBe("10.1007/s10107-004-0559-y");
    expect(refs.references[0].verified.method).toBe("crossref");
  });
  it("sets the handbook form and hands its steps and quiz to the document", () => {
    const src = text("gui/src/ui/methods/InteriorPointTool.tsx");
    expect(src).toContain('form: "handbook"');
    expect(src).toMatch(/steps:\s*IPM_STEPS\b/);
    expect(src).toMatch(/quiz:\s*IPM_QUIZ\b/);
    expect(src).toContain('<LessonDocument tool="interior-point"');
  });
});

describe("interior-point: the text", () => {
  it("eight sections titled by their quantity; seven problems with one right option each, in varied positions", () => {
    expect(IPM_STEPS.length).toBe(8);
    for (const s of IPM_STEPS) if (s.formula) expect(s.where?.length ?? 0, `step ${s.n} glosses`).toBeGreaterThan(0);
    expect(IPM_QUIZ.length).toBe(7);
    expect(new Set(IPM_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(3);
    expect(IPM_QUIZ.map((q) => q.id)).toEqual([
      "cushion-push", "filter-corner", "restoration", "bowl-saddle", "prices", "no-cushion-mixture", "book-answer",
    ]);
    expect(IP_LIMITS.length).toBeGreaterThanOrEqual(3);
  });
  it("the opening paragraph states the chapter; no text addresses the reader", () => {
    expect(IP_OPENING).toContain("barrier");
    const every = [IP_OPENING, ...IPM_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means),
      ...(s.derivation ?? []).map((d) => d.step)]),
      ...IPM_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback]), ...IP_LIMITS.flatMap((l) => [l.title, l.body])].join("\n");
    expect(every).not.toMatch(/\b(you|your|yourself)\b/i);
    const src = text("gui/src/ui/methods/InteriorPointTool.tsx").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
    expect(src.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/\b(you|your|yourself)\b/i);
  });
  it("no prediction gate, lead or anchor tag is left", () => {
    const src = text("gui/src/ui/methods/InteriorPointTool.tsx");
    expect(src).not.toMatch(/gate\(|data-waits-for-prediction|lead:|LessonPredict|LessonQuiz/);
  });
});

describe("interior-point: the rendered page", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(InteriorPointTool)));
  it("draws every section title, every example and the tables, and the problems", () => {
    for (const s of IPM_STEPS) expect(html, `step ${s.n}`).toContain(s.title);
    for (const c of ["cushion", "mu", "filter", "ladder", "gibbs", "mixture", "book"]) expect(html, c).toContain(`data-ip-card="${c}"`);
    for (const n of [1, 2, 3, 4, 5, 6, 7]) expect(html, `example ${n}`).toContain(`data-example="${n}"`);
    for (const t of ["cushion", "mu", "filter", "ladder", "gibbs-log", "gibbs-bridge", "r1", "hs116"]) expect(html, t).toContain(`data-ip-table="${t}"`);
    expect(html).toContain("data-ip-path");
    expect(html).toContain("data-ip-landscapes");
    expect(html).toContain("data-lesson-quiz");
  });
  it("the first figure stands before the first section's text", () => {
    expect(html.indexOf("data-ip-path")).toBeLessThan(html.indexOf("Stationarity of the barrier objective"));
  });
  it("says the runs are recorded, and links the algebra chapter", () => {
    expect(html).toContain("Recorded runs");
    expect(html).toContain("Linear algebra without pain");
  });
  it("draws the references and prints no NaN and no undefined", () => {
    expect(html).toContain("data-lesson-references");
    expect(html).not.toMatch(/NaN|undefined/);
  });
});
