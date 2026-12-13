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
  twoRoots -- the chapter "Roots of a cubic equation of state", held to the engine.

  THE CLAIM HELD.  The page draws the whole loop of a cubic isotherm with its
  own algebra (gui/src/case/twoRoots.ts) and says the algebra is the engine's
  cubic.  That sentence is true only if, wherever the engine publishes a
  number, the page's is the same:

    * the vapour-label Z of every recorded point (714 of them) equals the
      page's statement of the root picker, the metastable vapour and the
      spinodal pseudo-root included;
    * the engine's saturation pressure of the cubic (P_bubble) equals the
      page's equal-fugacity pressure;
    * the engine raised its pseudo-root advisory on exactly the isotherms
      whose scan passes the page's vapour spinodal pressure;
    * the constants the page uses are the ones in the engine's source and in
      the component record.

  And the page's own identities hold: the two areas are equal at saturation,
  and their difference over RT is the difference of ln phi at any pressure.

  Defect this would have caught: a page isotherm on a different kappa, R or
  critical constant than the engine's (a loop that looks right and is another
  fluid's), or a pseudo-root drawn as the liquid root.

  THE FORM HELD (C535).  The page is a handbook chapter: the opening paragraph,
  the figure before its own text, one section per quantity, six worked
  examples, Problems, Limits and sources; no lead box, no anchor tag, no
  prediction gate.  Its prose names engine files without line numbers, and
  each engine statement the prose makes is held to the text of the file.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { REPO } from "./witnessOutputs.js";
import {
  AofP, BofP, FLUID, ISOTHERM_TEMPERATURES, OMEGA_A, OMEGA_B, RECORD, R_GAS, criticalOfCubic,
  cubicAt, isothermRecord, labelledRoot, lnPhi, loopAreas, parseIsothermCsv, pressure, saturation, spinodals,
  stateKind, zRoots,
} from "../src/case/twoRoots.js";
import { TwoRootsTool, viewAt } from "../src/ui/methods/TwoRootsTool.js";
import { TWO_ROOTS_LIMITS, TWO_ROOTS_OPENING, TWO_ROOTS_QUIZ, TWO_ROOTS_STEPS } from "../src/ui/methods/twoRootsLesson.js";
import { METHOD_FAMILIES, METHOD_TOOLS } from "../src/ui/methods/registry.js";

const read = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");
const SUB = ISOTHERM_TEMPERATURES.filter((t) => t < FLUID.Tc_K);

const EOS = "src/thermo/equationOfState/";
//  Line citations: the comments of gui/src/case/twoRoots.ts (the page's constants).
const CLAIMS: Record<string, [string, number, number | undefined, string | RegExp]> = {
  "PR.cpp:45-46": [EOS + "PR.cpp", 45, 46, /OMEGA_A = 0\.45724;\s*constexpr scalar OMEGA_B = 0\.07780;/],
  "PR.cpp:76": [EOS + "PR.cpp", 76, undefined, "return 0.37464 + 1.54226 * omega - 0.26992 * omega * omega;"],
  "Constants.H:47": ["src/core/Constants.H", 47, undefined, "constexpr scalar R       = 8.314462618;"],
};
//  What the chapter's prose says of the engine, each held to the text of the file it names.
const ENGINE_SAYS: readonly [string, string, string | RegExp][] = [
  ["the root picker takes the phase as an argument", EOS + "CubicEoS.cpp",
    /pickRoot\(scalar A, scalar B, scalar eps, scalar sig,\s*bool liquid\)/],
  ["one generic cubic in Z", EOS + "CubicEoS.cpp", /Z³ \+ c2 Z² \+ c1 Z \+ c0 = 0[\s\S]*const scalar c0 = /],
  ["at most two Newton steps, kept only when the residual falls", EOS + "CubicEoS.cpp",
    /At most two Newton steps on f\(Z\), each kept only when \|f\| falls\.[\s\S]*for \(int k = 0; k < 2; \+\+k\)/],
  ["three roots: largest for a vapour, smallest above B for a liquid", EOS + "CubicEoS.cpp",
    "vapour: LARGEST physical root; liquid: SMALLEST above the co-volume."],
  ["zero slope is beta = h(u), whose minimum is the critical point", EOS + "CubicEoS.cpp",
    /dP\/dv = 0 is[\s\S]*h has one minimum on u > 1, at \(u_c, beta_c\) -- the critical point of/],
  ["the minimum by a golden-section search", EOS + "CubicEoS.cpp", "// golden section on h"],
  ["a monotone isotherm serves both labels", EOS + "CubicEoS.cpp", "if (!(beta > beta_c)) return { Z1, false };"],
  ["one root: liquid-like when Z/B < u_c", EOS + "CubicEoS.cpp",
    /const bool liquidLike = \(Z1 \/ B\) < u_c;\s*if \(liquid == liquidLike\) return \{ Z1, false \};/],
  ["the pseudo-root is the spinodal volume, flagged", EOS + "CubicEoS.cpp", "return { B * 0.5 * (a0 + b0), true };"],
  ["the run announces it", EOS + "CubicEoS.cpp",
    /root was asked for at a state where the cubic has no root of that[\s\S]*a PSEUDO-ROOT \(that phase's spinodal volume/],
  ["the slope is the two-branch form, break at 0.491", EOS + "PR.cpp",
    /constexpr scalar PR78_BREAK = 0\.491;[\s\S]*if \(omega <= PR78_BREAK\)\s*return 0\.37464 \+ 1\.54226 \* omega - 0\.26992 \* omega \* omega;\s*return 0\.379642 \+ 1\.48503 \* omega - 0\.164423 \* omega \* omega\s*\+ 0\.016666 \* omega \* omega \* omega;/],
  ["the header's fugacity coefficient with I = ln[(Z + sigma B)/(Z + eps B)]/(sigma - eps)", EOS + "CubicEoS.H",
    "generalised-cubic forms with I = ln[(Z + σB)/(Z + εB)] / (σ − ε)"],
  ["the header credits the labelled pseudo-root and states the difference", EOS + "CubicEoS.H",
    /Poling, Grens & Prausnitz[\s\S]*Mathias, Boston & Watanasiri[\s\S]*EXTRAPOLATING past the\s+spinodal\.\s+Holding it AT the spinodal is this code's simplification[\s\S]*its derivative in P jumps at\s+the spinodal/],
];

describe("the record is the engine's run of the component record's fluid", () => {
  it("holds six isotherms of 119 points, 1 to 60 bar, five below the critical temperature", () => {
    expect(RECORD.isotherms.length).toBe(6);
    for (const iso of RECORD.isotherms) {
      expect(iso.points.length).toBe(119);
      expect(iso.points[0]!.P_Pa).toBeCloseTo(1e5, 6);
      expect(iso.points[118]!.P_Pa).toBeCloseTo(60e5, 6);
    }
    expect(SUB.length).toBe(5);
  });
  it("carries the critical constants and the correlation window of the component record", () => {
    const rec = read(FLUID.source);
    expect(rec).toMatch(new RegExp(`^Tc\\s+${FLUID.Tc_K};`, "m"));
    expect(rec).toMatch(new RegExp(`^Pc\\s+${FLUID.Pc_Pa / 1e5};\\s+// bar`, "m"));
    expect(rec).toMatch(new RegExp(`^omega\\s+${FLUID.omega.toFixed(4)};`, "m"));
    expect(rec).toMatch(new RegExp(`model\\s+${FLUID.PsatModel};`));
    expect(rec).toContain(`Trange        (${FLUID.PsatRange_K[0]}  ${FLUID.PsatRange_K[1]});`);
  });
  it("uses the engine's constants", () => {
    expect(R_GAS).toBe(8.314462618);
    expect(OMEGA_A).toBe(0.45724);
    expect(OMEGA_B).toBe(0.0778);
    //  CubicEoS.H's own statement of the Peng-Robinson critical point of the cubic.
    expect(read(EOS + "CubicEoS.H")).toContain("PR: 5.877,");
    const { u_c, beta_c } = criticalOfCubic();
    expect(beta_c).toBeCloseTo(5.877, 3);
    expect(u_c).toBeCloseTo(3.951, 3);
    expect(beta_c).toBeCloseTo(OMEGA_A / OMEGA_B, 3);
  });
  it("names its case and the engine that ran it, as the script stamps them", () => {
    expect(RECORD.case).toContain("propertyScan1D");
    expect(RECORD.case).toContain("phiPhi");
    expect(RECORD.engineCommit).toMatch(/^[0-9a-f]{7,40}$/);
    const py = read("bin/curate/c547_two_roots_table.py");
    expect(py).toContain('"case": CASE_NAME, "engineCommit": commits.pop(),');
  });
  it("reads a live scan as the engine writes it, and nothing else", () => {
    const pts = parseIsothermCsv("P,Z,v_molar\n1.00000000e+05,9.86390328e-01,2.62441776e-02\n1.50000000e+05,9.79497083e-01,1.73738494e-02\n")!;
    expect(pts).toEqual([{ P_Pa: 1e5, Z: 0.986390328, v_m3mol: 0.0262441776 }, { P_Pa: 1.5e5, Z: 0.979497083, v_m3mol: 0.0173738494 }]);
    expect(parseIsothermCsv("P,Z\n1e5,0.9\n")).toBeNull();
    expect(parseIsothermCsv("P,Z,v_molar\n1e5,nan,0.02\n")).toBeNull();
    expect(parseIsothermCsv("")).toBeNull();
  });
  it("the recorded script names the case it writes", () => {
    const py = read("bin/curate/c547_two_roots_table.py");
    expect(py).toContain("formulation phiPhi;");
    expect(py).toContain("equationOfState { model PengRobinson; }");
    expect(py).toContain("properties  ( Z  v_molar  P_bubble  Psat_%s );");
  });
});

describe("the page's algebra is the engine's cubic", () => {
  it("every recorded vapour-label Z is the page's root for that label (1e-7), pseudo-roots included", () => {
    let pseudo = 0, metastable = 0;
    for (const T of ISOTHERM_TEMPERATURES) {
      const c = cubicAt(T), sat = saturation(c);
      for (const p of isothermRecord(T).points) {
        const r = labelledRoot(c, p.P_Pa, false);
        expect(Math.abs(r.Z / p.Z - 1), `${T} K ${p.P_Pa} Pa`).toBeLessThan(1e-7);
        expect(Math.abs(p.v_m3mol / (p.Z * R_GAS * T / p.P_Pa) - 1)).toBeLessThan(1e-7);
        if (r.pseudo) ++pseudo;
        else if (sat && p.P_Pa > sat.P) ++metastable;
      }
    }
    //  Both regimes are in the record: the claim is not vacuous.
    expect(pseudo).toBeGreaterThan(100);
    expect(metastable).toBeGreaterThan(10);
  });
  it("beyond the vapour spinodal the engine holds the spinodal volume", () => {
    for (const T of SUB) {
      const sp = spinodals(cubicAt(T))!;
      const past = isothermRecord(T).points.filter((p) => p.P_Pa > sp.PV);
      expect(past.length).toBeGreaterThan(0);
      for (const p of past) expect(Math.abs(p.v_m3mol / sp.vV - 1)).toBeLessThan(1e-7);
    }
  });
  it("the engine's saturation pressure of the cubic is the page's equal-fugacity pressure (1e-6)", () => {
    for (const T of SUB) {
      const eng = isothermRecord(T).P_bubble_Pa!;
      expect(Math.abs(saturation(cubicAt(T))!.P / eng - 1), `${T} K`).toBeLessThan(1e-6);
    }
    expect(isothermRecord(380).P_bubble_Pa).toBeNull();
    expect(saturation(cubicAt(380))).toBeNull();
  });
  it("the engine's advisory is on the scans that pass the vapour spinodal, and is the source's sentence", () => {
    const src = read(EOS + "CubicEoS.cpp");
    for (const T of ISOTHERM_TEMPERATURES) {
      const sp = spinodals(cubicAt(T)), adv = isothermRecord(T).advisories;
      const vapour = adv.filter((a) => a.includes("PR: the VAPOUR root was asked for"));
      if (sp && sp.PV < 60e5) {
        expect(vapour.length, `${T} K`).toBe(1);
        expect(vapour[0]).toContain("a PSEUDO-ROOT (that phase's spinodal volume, continuous at the spinodal)");
      } else expect(adv, `${T} K`).toEqual([]);
      //  Any other line is the liquid label's, and only where a liquid spinodal pressure is positive
      //  (a trial pressure of the bubble search can then fall below it).
      for (const a of adv) if (!vapour.includes(a)) {
        expect(a).toContain("PR: the LIQUID root was asked for");
        expect(sp!.PL).toBeGreaterThan(0);
      }
    }
    expect(src).toContain("a PSEUDO-ROOT (that phase's spinodal volume, continuous at the");
  });
});

describe("the page's own identities", () => {
  it("the spinodals are turning points of the isotherm, ordered, and the cold liquid one is under tension", () => {
    for (const T of SUB) {
      const c = cubicAt(T), sp = spinodals(c)!, sat = saturation(c)!;
      for (const v of [sp.vL, sp.vV]) {
        const h = v * 1e-6;
        const slope = (pressure(c, v + h) - pressure(c, v - h)) / (2 * h);
        const scale = pressure(c, sat.vV) / sat.vV;
        expect(Math.abs(slope / scale)).toBeLessThan(1e-5);
      }
      expect(sp.PL).toBeLessThan(sat.P);
      expect(sat.P).toBeLessThan(sp.PV);
      expect(sat.vL).toBeLessThan(sp.vL);
      expect(sp.vV).toBeLessThan(sat.vV);
    }
    expect(spinodals(cubicAt(280))!.PL).toBeLessThan(0);
    expect(spinodals(cubicAt(360))!.PL).toBeGreaterThan(0);
    expect(spinodals(cubicAt(380))).toBeNull();
  });
  it("the two areas are equal at saturation and their difference is R T (ln phi_L - ln phi_V) elsewhere", () => {
    for (const T of SUB) {
      const c = cubicAt(T), sat = saturation(c)!, sp = spinodals(c)!;
      const a0 = loopAreas(c, sat.P)!;
      expect(Math.abs(a0.above - a0.below) / (R_GAS * T)).toBeLessThan(1e-9);
      expect(a0.above).toBeGreaterThan(0);
      for (const w of [0.25, 0.5, 0.75]) {
        const P = Math.max(sp.PL, 0.05e5) * (1 - w) + sp.PV * w;
        const A = AofP(c, P), B = BofP(c, P), z = zRoots(A, B), ar = loopAreas(c, P)!;
        expect(z.length).toBe(3);
        expect((ar.above - ar.below) / (R_GAS * T)).toBeCloseTo(lnPhi(A, B, z[0]!) - lnPhi(A, B, z[2]!), 9);
      }
    }
  });
  it("names each stretch of the isotherm", () => {
    const c = cubicAt(320), sp = spinodals(c)!, sat = saturation(c)!;
    expect(stateKind(c, sat.vL * 0.99)).toBe("stable liquid");
    expect(stateKind(c, 0.5 * (sat.vL + sp.vL))).toBe("superheated liquid (metastable)");
    expect(stateKind(c, 0.5 * (sp.vL + sp.vV))).toBe("unstable");
    expect(stateKind(c, 0.5 * (sp.vV + sat.vV))).toBe("subcooled vapour (metastable)");
    expect(stateKind(c, sat.vV * 1.01)).toBe("stable vapour");
    expect(stateKind(cubicAt(380), 1e-3)).toBe("supercritical");
  });
  it("the liquid label past the liquid spinodal is a pseudo-root at the liquid spinodal volume", () => {
    const c = cubicAt(360), sp = spinodals(c)!;
    const P = 0.5 * sp.PL;
    const r = labelledRoot(c, P, true);
    expect(r.pseudo).toBe(true);
    expect(r.Z * R_GAS * 360 / P).toBeCloseTo(sp.vL, 12);
    expect(labelledRoot(c, P, false).pseudo).toBe(false);
  });
});

describe("the chapter and the page", () => {
  const LESSON = readFileSync(join(REPO, "gui", "src/ui/methods/twoRootsLesson.ts"), "utf-8");
  const PAGE = readFileSync(join(REPO, "gui", "src/ui/methods/TwoRootsTool.tsx"), "utf-8");
  it("every engine line the page's files cite says what is claimed for it", () => {
    const text = [LESSON, PAGE, readFileSync(join(REPO, "gui", "src/case/twoRoots.ts"), "utf-8")].join("\n");
    const cited = new Set([...text.matchAll(/(?:CubicEoS|PR)\.cpp:\d+(?:-\d+)?|Constants\.H:\d+/g)].map((m) => m[0]));
    for (const c of cited) expect(CLAIMS[c], `uncovered citation ${c}`).toBeDefined();
    for (const c of Object.keys(CLAIMS)) expect(cited.has(c), `claim ${c} is no longer cited`).toBe(true);
    for (const [c, [rel, a, b, want]] of Object.entries(CLAIMS)) {
      const t = read(rel).split("\n").slice(a - 1, b ?? a).join("\n");
      if (typeof want === "string") expect(t, c).toContain(want);
      else expect(t, c).toMatch(want);
    }
  });
  it("the prose names engine files without line numbers, and the engine says what the prose says", () => {
    expect(LESSON).not.toMatch(/\.(?:cpp|H):\d/);
    expect(PAGE.split("\\*---")[2]).not.toMatch(/\.(?:cpp|H):\d/);
    for (const file of ["CubicEoS.cpp", "CubicEoS.H", "PR.cpp"]) expect(LESSON).toContain(file);
    for (const [what, rel, want] of ENGINE_SAYS) {
      if (typeof want === "string") expect(read(rel), what).toContain(want);
      else expect(read(rel), what).toMatch(want);
    }
    //  the constants typed in the formula are the page's, which are the engine's (above)
    const formula = TWO_ROOTS_STEPS[0]!.formula!;
    for (const k of ["0.45724", "0.07780", "0.37464", "1.54226", "0.26992", "0.491"]) expect(formula).toContain(k);
    //  propane is on the common branch of the slope, the one the page's algebra carries
    expect(FLUID.omega).toBeLessThan(0.491);
  });
  it("is registered live in the Equations of state family with a theory label the guide defines", () => {
    const m = METHOD_TOOLS.find((t) => t.id === "two-roots")!;
    expect(m.status).toBe("live");
    expect(m.theory).toBe("sec:cubic-two-roots");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:cubic-two-roots}");
    const fam = METHOD_FAMILIES.find((f) => f.id === "equations-of-state")!;
    // C674 S1: the cubic moved from Phase equilibrium to the Equations of state node.
    expect(fam.steps.map((s) => s.tool)).toContain("two-roots");
  });
  it("has five sections titled by their quantity, each with a problem, and limits titled by a noun phrase", () => {
    expect(TWO_ROOTS_STEPS.map((s) => s.title)).toEqual([
      "Isotherm of a cubic equation of state", "Spinodals", "Saturation pressure of the equation of state",
      "Metastable states", "Root selection in the engine"]);
    for (const s of TWO_ROOTS_STEPS)
      expect(TWO_ROOTS_QUIZ.some((q) => q.steps.includes(s.n)), `step ${s.n}`).toBe(true);
    expect(TWO_ROOTS_QUIZ.map((q) => q.id)).toEqual(
      ["three-crossings", "why-unstable", "maxwell", "superheated", "engine-root", "pseudo-root"]);
    expect(TWO_ROOTS_LIMITS.map((l) => l.id)).toEqual(
      ["one-fluid-one-cubic", "cubic-is-not-the-fluid", "no-nucleation", "engine-vapour-label-only"]);
    for (const l of TWO_ROOTS_LIMITS) expect(l.title, l.id).not.toMatch(/[.!?]$/);
  });
  it("is written as a handbook chapter: no coaching, no second person", () => {
    const prose = [TWO_ROOTS_OPENING, ...TWO_ROOTS_STEPS.flatMap((s) => [s.title, s.body, s.note ?? ""]),
      ...TWO_ROOTS_LIMITS.flatMap((l) => [l.title, l.body]),
      ...TWO_ROOTS_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback])].join("\n");
    expect(prose).not.toMatch(/\b(?:you|your|we|our)\b/i);
    expect(prose).not.toMatch(/in ten minutes|by the end of|misconception|commit a prediction/i);
    expect(PAGE).not.toMatch(/data-waits-for-prediction|gate\(|lead[:,]/);
  });
  it("renders the handbook form: opening, figure first, sections, six examples, problems, limits", () => {
    const h = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TwoRootsTool)));
    expect(h).toContain("data-handbook-opening");
    expect(h).not.toContain("data-lesson-lead");
    expect(h).not.toContain("data-lesson-anchor-tag");
    expect(h).not.toContain("In ten minutes");
    const ids = [...h.matchAll(/data-handbook-section="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["isotherm", "spinodals", "saturation-pressure", "metastable-states", "root-selection"]);
    for (const s of ["check", "limits"]) expect(h).toContain(`data-lesson-section="${s}"`);
    expect(h).toContain(">Problems<");
    for (const n of [1, 2, 3, 4, 5, 6]) expect(h).toContain(`data-example="${n}"`);
    //  the figure and its controls stand before the first section's text and before every example
    const fig = h.indexOf("data-two-roots-figure"), sec = h.indexOf('data-handbook-section="isotherm"');
    expect(fig).toBeGreaterThan(sec);
    expect(fig).toBeLessThan(h.indexOf("A two-parameter cubic equation of state"));
    expect(fig).toBeLessThan(h.indexOf('data-example="1"'));
    //  each section's title is drawn once (the step does not repeat it)
    for (const s of TWO_ROOTS_STEPS) expect(h.split(`>${s.title}<`).length - 1, s.title).toBe(1);
    //  the opening number is computed, not typed
    const c = cubicAt(320), sat = saturation(c)!, sp = spinodals(c)!;
    const open = /data-opening-number[\s\S]*?<\/p>/.exec(h)![0];
    expect(open).toContain(`liquid spinodal ${(sp.PL / 1e5).toFixed(2)} bar`);
    expect(open).toContain(`saturation ${(sat.P / 1e5).toFixed(2)} bar on the page`);
    expect(open).toContain(`${(isothermRecord(320).P_bubble_Pa! / 1e5).toFixed(2)} bar in the engine`);
    expect(open).toContain(`spinodal ${(sp.PV / 1e5).toFixed(2)} bar`);
    //  the initial state: 320 K at 12 bar, three roots, the liquid one superheated
    const v = viewAt(320, 12e5);
    expect(v.roots.map((r) => r.kind)).toEqual(["superheated liquid (metastable)", "unstable", "stable vapour"]);
    expect(h).toContain("superheated liquid (metastable)");
    expect(h).toContain("data-two-roots-advisory");
    expect(h).toContain("PSEUDO-ROOT");
    //  without the engine in the process the points are the recorded run, and the page says so
  });
});
