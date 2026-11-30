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
  twoRoots -- "Why does a fluid have two roots?", held to the engine.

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
  cubicAt, isothermRecord, labelledRoot, lnPhi, loopAreas, pressure, saturation, spinodals,
  stateKind, zRoots,
} from "../src/case/twoRoots.js";
import { TwoRootsTool, viewAt } from "../src/ui/methods/TwoRootsTool.js";
import { TWO_ROOTS_LIMITS, TWO_ROOTS_QUIZ, TWO_ROOTS_STEPS } from "../src/ui/methods/twoRootsLesson.js";
import { METHOD_FAMILIES, METHOD_TOOLS } from "../src/ui/methods/registry.js";

const read = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");
const SUB = ISOTHERM_TEMPERATURES.filter((t) => t < FLUID.Tc_K);

const EOS = "src/thermo/equationOfState/";
const CLAIMS: Record<string, [string, number, number | undefined, string | RegExp]> = {
  "CubicEoS.cpp:244-245": [EOS + "CubicEoS.cpp", 244, 245, /pickRoot\(scalar A, scalar B, scalar eps, scalar sig,\s*bool liquid\)/],
  "CubicEoS.cpp:247-252": [EOS + "CubicEoS.cpp", 247, 252, /Z³ \+ c2 Z² \+ c1 Z \+ c0 = 0[\s\S]*const scalar c0 = /],
  "CubicEoS.cpp:292": [EOS + "CubicEoS.cpp", 292, undefined, "vapour: LARGEST physical root; liquid: SMALLEST above the co-volume."],
  "CubicEoS.cpp:314-318": [EOS + "CubicEoS.cpp", 314, 318, /dP\/dv = 0 is[\s\S]*h has one minimum on u > 1, at \(u_c, beta_c\) -- the critical point of/],
  "CubicEoS.cpp:342": [EOS + "CubicEoS.cpp", 342, undefined, "if (!(beta > beta_c)) return { Z1, false };"],
  "CubicEoS.cpp:344-345": [EOS + "CubicEoS.cpp", 344, 345, /const bool liquidLike = \(Z1 \/ B\) < u_c;\s*if \(liquid == liquidLike\) return \{ Z1, false \};/],
  "CubicEoS.cpp:363": [EOS + "CubicEoS.cpp", 363, undefined, "return { B * 0.5 * (a0 + b0), true };"],
  "CubicEoS.cpp:388-394": [EOS + "CubicEoS.cpp", 388, 394, /root was asked for at a state where the cubic has no root of that[\s\S]*a PSEUDO-ROOT \(that phase's spinodal volume/],
  "PR.cpp:45-46": [EOS + "PR.cpp", 45, 46, /OMEGA_A = 0\.45724;\s*constexpr scalar OMEGA_B = 0\.07780;/],
  "PR.cpp:76": [EOS + "PR.cpp", 76, undefined, "return 0.37464 + 1.54226 * omega - 0.26992 * omega * omega;"],
  "Constants.H:47": ["src/core/Constants.H", 47, undefined, "constexpr scalar R       = 8.314462618;"],
};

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

describe("the lesson and the page", () => {
  it("every engine line the page cites says what the page claims for it", () => {
    const text = ["src/ui/methods/twoRootsLesson.ts", "src/ui/methods/TwoRootsTool.tsx", "src/case/twoRoots.ts"]
      .map((f) => readFileSync(join(REPO, "gui", f), "utf-8")).join("\n");
    const cited = new Set([...text.matchAll(/(?:CubicEoS|PR)\.cpp:\d+(?:-\d+)?|Constants\.H:\d+/g)].map((m) => m[0]));
    for (const c of cited) expect(CLAIMS[c], `uncovered citation ${c}`).toBeDefined();
    for (const c of Object.keys(CLAIMS)) expect(cited.has(c), `claim ${c} is no longer cited`).toBe(true);
    for (const [c, [rel, a, b, want]] of Object.entries(CLAIMS)) {
      const t = read(rel).split("\n").slice(a - 1, b ?? a).join("\n");
      if (typeof want === "string") expect(t, c).toContain(want);
      else expect(t, c).toMatch(want);
    }
  });
  it("is registered live in the Phase equilibrium family with a theory label the guide defines", () => {
    const m = METHOD_TOOLS.find((t) => t.id === "two-roots")!;
    expect(m.status).toBe("live");
    expect(m.theory).toBe("sec:cubic-two-roots");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:cubic-two-roots}");
    const fam = METHOD_FAMILIES.find((f) => f.id === "phase-equilibrium")!;
    expect(fam.steps.map((s) => s.tool)).toEqual(["two-roots", "how-many-phases"]);
  });
  it("has five steps, each tested by a question, and limits", () => {
    expect(TWO_ROOTS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    for (const s of TWO_ROOTS_STEPS)
      expect(TWO_ROOTS_QUIZ.some((q) => q.steps.includes(s.n)), `step ${s.n}`).toBe(true);
    expect(TWO_ROOTS_LIMITS.length).toBeGreaterThanOrEqual(3);
  });
  it("renders the skeleton with the lead's numbers computed, not typed", () => {
    const h = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TwoRootsTool)));
    for (const s of ["question", "try", "see", "why", "check", "limits"])
      expect(h).toContain(`data-lesson-section="${s}"`);
    for (const n of [1, 2, 3, 4, 5]) expect(h).toContain(`data-two-roots-card="${n}"`);
    const c = cubicAt(320), sat = saturation(c)!, sp = spinodals(c)!;
    const lead = /data-lesson-lead[\s\S]*?<\/div><\/div>/.exec(h)![0];
    expect(lead).toContain(`${(sat.P / 1e5).toFixed(2)} bar on the page`);
    expect(lead).toContain(`${(isothermRecord(320).P_bubble_Pa! / 1e5).toFixed(2)} bar in the engine`);
    expect(lead).toContain(`from ${(sp.PL / 1e5).toFixed(2)} to ${(sp.PV / 1e5).toFixed(2)} bar`);
    //  the initial state: 320 K at 12 bar, three roots, the liquid one superheated
    const v = viewAt(320, 12e5);
    expect(v.roots.map((r) => r.kind)).toEqual(["superheated liquid (metastable)", "unstable", "stable vapour"]);
    expect(h).toContain("superheated liquid (metastable)");
    expect(h).toContain("data-two-roots-advisory");
    expect(h).toContain("PSEUDO-ROOT");
  });
});
