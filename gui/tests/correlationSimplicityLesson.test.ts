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
  Why engineering correlations are simple (DEV.md 4c C119), held to the tree.

  What it holds, block by block:
    * the shelf, the kind and the dispatch;
    * the witness: the two CSV names the page reads are the ones the case
      declares, and the grid is 20 points per decade, so a decade starting on
      a grid point holds 21 of them;
    * page 1: the rank, the count and the groups of both problems on their
      default cores, the refusals (a core of the wrong size, a core whose
      columns are dependent), and that a temperature adds a dimension and no
      group while g adds one;
    * pages 3 and 5 against the engine's own sweep: the laminar local slope
      is -1, the smooth curve's slope is near -1/4 at Re = 1e4 and drifts
      toward zero, every rough curve's slope goes to zero; the Churchill-Usagi
      blend at n = 12 of the two published asymptotes reproduces the engine's
      Churchill f at every grid point to round-off; a one-decade power law
      fits Colebrook within about one percent and its exponent drifts;
      Dittus-Boelter's gap to Gnielinski opens fastest below 1e4;
    * page 4: Haken's reduced equation tracks the full pair at a large scale
      ratio and not at a small one, and the roots turn complex below 8;
    * the lesson text: nothing quoted, every equation parses, and every
      file:line it cites lands on the statement it claims;
    * the transition band (DEV.md 4c C155): Churchill's blend taught as an
      interpolation, the band as a region of instability where Re does not
      decide the regime, every friction plot shading it with that label, and
      every historical figure of step 15 given by a source that says how it
      was read.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import {
  CRITICAL_RE, SIMPLICITY_LIMITS, SIMPLICITY_OPENING, SIMPLICITY_QUIZ, SIMPLICITY_SOURCES, SIMPLICITY_STEPS,
} from "../src/ui/methods/correlationSimplicityLesson.js";
import {
  PROBLEMS, blend, curveOf, dimsOf, fitDecade, hakenEigenvalues, hakenRun, keysOf, localSlope,
  parseSweepCsv, piGroups, type DimProblem,
} from "../src/ui/methods/correlationSimplicityMath.js";
import { witnessOutput } from "./witnessRead.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tree = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");
const CASE = "tutorials/props/hydraulics/moody02_correlation_sweeps";
const TOOL = "gui/src/ui/methods/CorrelationSimplicityTool.tsx";

// ---- the registry ------------------------------------------------------------------

describe("correlation-simplicity: the shelf, the kind and the dispatch", () => {
  const t = METHOD_TOOLS.find((m) => m.id === "correlation-simplicity");
  it("is a live construction on the Modeling & scale-up shelf", () => {
    expect(t?.status).toBe("live");
    expect(t?.kind).toBe("construction");
    expect(t?.discipline).toBe("Modeling & scale-up");
    expect(typeof t?.label).toBe("string");
  });
  it("the workspace renders it", () => {
    expect(tree("gui/src/ui/MethodsWorkspace.tsx"))
      .toContain('tool === "correlation-simplicity" ? <CorrelationSimplicityTool />');
  });
  it("the page runs the witness with choupoProps and reads the CSVs the case declares", () => {
    const src = tree(TOOL);
    expect(src).toContain('SIMPLICITY_WITNESS = "props/hydraulics/moody02_correlation_sweeps"');
    expect(src).toContain('"choupoProps"');
    const props = tree(`${CASE}/system/propsDict`);
    expect(tree(`${CASE}/system/controlDict`)).toMatch(/^application\s+choupoProps;/m);
    for (const f of ["moodySweep.csv", "nusseltSweep.csv"]) {
      expect(props).toMatch(new RegExp(`^\\s*file\\s+${f.replace(".", "\\.")};`, "m"));
      expect(src).toContain(`"${f}"`);
    }
  });
  it("no correlation is re-typed on the page", () => {
    for (const rel of [TOOL, "gui/src/ui/methods/correlationSimplicityMath.ts"]) {
      const code = tree(rel).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      for (const c of ["0.316", "2.51", "3.7", "37530", "2.457", "0.023", "1.64", "0.79", "12.7"])
        expect(code, `${rel} carries ${c}`).not.toContain(c);
    }
  });
});

// ---- the witness's grid ---------------------------------------------------------------

const moody = parseSweepCsv(witnessOutput(CASE, "moodySweep.csv"));
const nusselt = parseSweepCsv(witnessOutput(CASE, "nusseltSweep.csv"));

describe("correlation-simplicity: the witness's sweeps", () => {
  it("carry every correlation, both asymptotes and the declared axes", () => {
    for (const c of ["relRough", "Re", "regime", "f_Blasius", "f_Churchill", "f_Colebrook",
      "f_Haaland", "fL_Churchill", "fT_Churchill"])
      expect(moody.cols, c).toContain(c);
    for (const c of ["Pr", "Re", "Nu_DittusBoelter", "Nu_Gnielinski", "Nu_Kern"])
      expect(nusselt.cols, c).toContain(c);
    expect(keysOf(moody, "relRough")).toEqual([0, 1e-5, 1e-4, 1e-3, 1e-2, 5e-2]);
    expect(keysOf(nusselt, "Pr").map((p) => Number(p.toPrecision(12)))).toEqual([0.7, 7, 70]);
    expect(moody.rows.length).toBe(6 * 121);
    expect(nusselt.rows.length).toBe(3 * 81);
  });
  it("is 20 points per decade, so a decade on a grid point holds 21", () => {
    const c = curveOf(moody, "relRough", 0, "f_Colebrook");
    for (let i = 1; i < c.Re.length; i++)
      expect(Math.log10(c.Re[i]! / c.Re[i - 1]!)).toBeCloseTo(0.05, 12);
    expect(fitDecade(c.Re, c.y, 1e4).n).toBe(21);
  });
});

// ---- page 1: dimensional analysis ------------------------------------------------------

const pick = (p: DimProblem, ids: readonly string[]) => p.candidates.filter((v) => ids.includes(v.id));
const expsById = (vars: { id: string }[], exps: number[]) =>
  Object.fromEntries(vars.map((v, i) => [v.id, exps[i]]).filter(([, e]) => e !== 0));

describe("correlation-simplicity: page 1, the Pi theorem by exact elimination", () => {
  it("the pipe: six variables, rank three, three groups -- f, 1/Re, eps/D", () => {
    const P = PROBLEMS.friction;
    const vars = pick(P, P.relevant);
    const r = piGroups(vars, P.defaultCore);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(vars.length).toBe(6);
    expect(r.rank).toBe(3);
    expect(r.groups.length).toBe(3);
    const g = Object.fromEntries(r.groups.map((x) => [x.head, expsById(r.vars, x.exps)]));
    expect(g.dpdL).toEqual({ dpdL: 1, rho: -1, u: -2, D: 1 });
    expect(g.mu).toEqual({ mu: 1, rho: -1, u: -1, D: -1 });
    expect(g.eps).toEqual({ eps: 1, D: -1 });
    for (const x of r.groups) expect(dimsOf(r.vars, x.exps)).toEqual([0, 0, 0, 0]);
  });
  it("the basis is not unique: mu u D gives f Re, rho mu D gives f Re^2", () => {
    const P = PROBLEMS.friction;
    const vars = pick(P, P.relevant);
    const a = piGroups(vars, ["mu", "u", "D"]);
    const b = piGroups(vars, ["rho", "mu", "D"]);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(expsById(a.vars, a.groups.find((x) => x.head === "dpdL")!.exps))
      .toEqual({ dpdL: 1, mu: -1, u: -1, D: 2 });
    expect(expsById(b.vars, b.groups.find((x) => x.head === "dpdL")!.exps))
      .toEqual({ dpdL: 1, rho: 1, mu: -2, D: 3 });
  });
  it("a temperature adds a dimension and no group; g adds one group", () => {
    const P = PROBLEMS.friction;
    const withT = piGroups(pick(P, [...P.relevant, "T"]), [...P.defaultCore, "T"]);
    expect(withT.ok && withT.rank === 4 && withT.groups.length === 3).toBe(true);
    const withG = piGroups(pick(P, [...P.relevant, "g"]), P.defaultCore);
    expect(withG.ok && withG.groups.length === 4).toBe(true);
  });
  it("convection: seven variables, rank four, Nu Re Pr; the Peclet and Stanton swaps", () => {
    const P = PROBLEMS.convection;
    const vars = pick(P, P.relevant);
    const r = piGroups(vars, P.defaultCore);
    expect(r.ok && r.rank === 4 && r.groups.length === 3).toBe(true);
    if (!r.ok) return;
    const g = Object.fromEntries(r.groups.map((x) => [x.head, expsById(r.vars, x.exps)]));
    expect(g.h).toEqual({ h: 1, k: -1, D: 1 });
    expect(g.cp).toEqual({ k: -1, mu: 1, cp: 1 });
    expect(g.u).toEqual({ rho: 1, mu: -1, u: 1, D: 1 });
    const pe = piGroups(vars, ["k", "rho", "u", "D"]);
    expect(pe.ok).toBe(true);
    if (pe.ok) expect(expsById(pe.vars, pe.groups.find((x) => x.head === "cp")!.exps))
      .toEqual({ k: -1, rho: 1, cp: 1, u: 1, D: 1 });
    const st = piGroups(vars, ["rho", "cp", "u", "k"]);
    expect(st.ok).toBe(true);
    if (st.ok) expect(expsById(st.vars, st.groups.find((x) => x.head === "h")!.exps))
      .toEqual({ h: 1, rho: -1, cp: -1, u: -1 });
  });
  it("refuses a core of the wrong size, and a core whose columns are dependent", () => {
    const P = PROBLEMS.convection;
    const vars = pick(P, P.relevant);
    const small = piGroups(vars, ["k", "rho", "D"]);
    expect(small.ok).toBe(false);
    if (!small.ok) expect(small.reason).toMatch(/exactly rank = 4/);
    const dep = piGroups(vars, ["k", "mu", "cp", "D"]);
    expect(dep.ok).toBe(false);
    if (!dep.ok) expect(dep.reason).toMatch(/not independent/);
  });
});

// ---- pages 3 and 5, against the engine's sweep --------------------------------------------

const colebrook = (e: number) => curveOf(moody, "relRough", e, "f_Colebrook", "in_Colebrook");
const slopes = (e: number) => {
  const c = colebrook(e);
  return { c, s: localSlope(c.Re, c.y, (i) => c.regime[i] !== c.regime[i - 1]) };
};
const at = (c: { Re: number[] }, s: number[], Re: number) =>
  s[c.Re.findIndex((r) => Math.abs(Math.log10(r / Re)) < 1e-9)]!;

describe("correlation-simplicity: page 3, the asymptotes in the engine's own curves", () => {
  it("the laminar slope is -1 on every roughness", () => {
    for (const e of keysOf(moody, "relRough")) {
      const { c, s } = slopes(e);
      c.regime.forEach((g, i) => { if (g === "laminar") expect(s[i]).toBeCloseTo(-1, 10); });
    }
  });
  it("the smooth slope is near -1/4 at 1e4 and drifts steadily toward zero", () => {
    const { c, s } = slopes(0);
    const seq = [1e4, 1e5, 1e6, 1e7].map((Re) => at(c, s, Re));
    expect(Math.abs(seq[0]! + 0.25)).toBeLessThan(0.02);
    for (let i = 1; i < seq.length; i++) expect(seq[i]!).toBeGreaterThan(seq[i - 1]!);
    expect(seq.at(-1)!).toBeLessThan(-0.1);
  });
  it("every rough curve goes flat: complete similarity in Re", () => {
    for (const e of [1e-3, 1e-2, 5e-2]) {
      const { s } = slopes(e);
      expect(Math.abs(s.at(-1)!), `eps/D ${e}`).toBeLessThan(1e-3);
    }
  });
});

describe("correlation-simplicity: page 5, correlations in practice", () => {
  it("the blend at n = 12 of the two published asymptotes reproduces Churchill's f", () => {
    for (const e of keysOf(moody, "relRough")) {
      const f = curveOf(moody, "relRough", e, "f_Churchill");
      const fL = curveOf(moody, "relRough", e, "fL_Churchill");
      const fT = curveOf(moody, "relRough", e, "fT_Churchill");
      f.y.forEach((y, i) => expect(Math.abs(blend(fL.y[i]!, fT.y[i]!, 12) / y - 1)).toBeLessThan(1e-12));
      //  fL is the exact laminar law, the engine's own 64/Re.
      fL.Re.forEach((Re, i) => expect(fL.y[i]! * Re).toBeCloseTo(64, 10));
    }
  });
  it("a one-decade power law fits Colebrook to about one percent, and its exponent drifts", () => {
    const c = colebrook(0);
    const fits = [1e4, 1e5, 1e6, 1e7].map((a) => fitDecade(c.Re, c.y, a));
    for (const f of fits) { expect(f.n).toBe(21); expect(f.maxRelErr).toBeLessThan(0.012); }
    for (let i = 1; i < fits.length; i++) expect(fits[i]!.m).toBeGreaterThan(fits[i - 1]!.m + 0.01);
  });
  it("Dittus-Boelter leaves its window below 1e4, where its gap to Gnielinski opens fastest", () => {
    const db = curveOf(nusselt, "Pr", keysOf(nusselt, "Pr")[1]!, "Nu_DittusBoelter", "in_DittusBoelter");
    const gn = curveOf(nusselt, "Pr", keysOf(nusselt, "Pr")[1]!, "Nu_Gnielinski", "in_Gnielinski");
    const gap = db.y.map((y, i) => Math.abs(y / gn.y[i]! - 1));
    db.Re.forEach((Re, i) => expect(db.inWindow[i], `Re ${Re}`).toBe(Re >= 1e4));
    const near = gap[db.Re.findIndex((r) => r >= 1e4)]!;
    expect(near).toBeLessThan(0.05);
    expect(gap[0]!).toBeGreaterThan(0.5);
  });
});

// ---- page 4: Haken ----------------------------------------------------------------------

describe("correlation-simplicity: page 4, master and slave", () => {
  it("the reduction is accurate in proportion to the separation of scales", () => {
    const err = (r: number) => hakenRun(1, r, 8, 0.02 * Math.sqrt(r)).maxRelErr;
    expect(err(1000)).toBeLessThan(0.01);
    expect(err(1)).toBeGreaterThan(0.1);
    expect(err(10)).toBeGreaterThan(err(100));
  });
  it("the roots turn complex below gamma = 8 eps, and approach -2 eps and -gamma above", () => {
    expect(hakenEigenvalues(1, 7.9).im[0]).toBeGreaterThan(0);
    expect(hakenEigenvalues(1, 8.1).im[0]).toBe(0);
    const ev = hakenEigenvalues(1, 1000);
    expect(ev.re[0]).toBeCloseTo(-2, 1);
    expect(ev.re[1]! / -1000).toBeCloseTo(1, 1);
  });
  it("both systems end on the shared fixed point", () => {
    const r = hakenRun(1, 100, 20, 0.02 * Math.sqrt(100));
    expect(r.x.at(-1)! / r.xStar).toBeCloseTo(1, 6);
    expect(r.xReduced.at(-1)! / r.xStar).toBeCloseTo(1, 6);
    expect(r.y.at(-1)!).toBeCloseTo(1, 6);
  });
});

// ---- the lesson text -----------------------------------------------------------------------

describe("correlation-simplicity: the lesson text", () => {
  const all = SIMPLICITY_STEPS.map((s) => [s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step)].join(" ")).join(" ");
  it("has fifteen steps, and the chapter draws every one of them as a section of its own", () => {
    expect(SIMPLICITY_STEPS.map((s) => s.n)).toEqual([...Array(15)].map((_, i) => i + 1));
    const src = tree(TOOL);
    const drawn = [...src.matchAll(/section\("[a-z-]+", (\d+)/g)].map((m) => Number(m[1]));
    expect(drawn).toEqual(SIMPLICITY_STEPS.map((s) => s.n));
    expect(src).toContain('form: "handbook"');
  });
  it("no user-visible string of the lesson addresses the reader or coaches", () => {
    const strings = [SIMPLICITY_OPENING, ...SIMPLICITY_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "",
      ...(s.derivation ?? []).map((d) => d.step), ...(s.where ?? []).map((w) => w.means)]),
    ...SIMPLICITY_LIMITS.flatMap((l) => [l.title, l.body]),
    ...SIMPLICITY_QUIZ.flatMap((x) => [x.q, x.feedback, ...x.options])];
    for (const t of strings) expect(t, t.slice(0, 60)).not.toMatch(/\b(you|your|yourself)\b/i);
  });
  it("holds six problems with a worked answer, the right option not always first or last", () => {
    expect(SIMPLICITY_QUIZ.length).toBeLessThanOrEqual(7);
    expect(new Set(SIMPLICITY_QUIZ.map((x) => x.correct)).size).toBeGreaterThanOrEqual(3);
    expect(SIMPLICITY_QUIZ.map((x) => x.id)).toEqual(["pi-count", "shape-of-phi", "which-exponent",
      "laminar-gradient", "slaving-fails", "one-decade", "transition-band"]);
  });
  it("the numerical problems are right: 2^1.75, the laminar gradient, the roots at gamma = 4 eps, the Taylor error", () => {
    expect(2 ** 1.75).toBeCloseTo(3.364, 3);
    const mu = 1.0e-3, rho = 1000, D = 0.020, Re = 1000;
    const u = (Re * mu) / (rho * D);
    expect(u).toBeCloseTo(0.05, 12);
    expect(((64 / Re) * rho * u * u) / (2 * D)).toBeCloseTo(4.0, 12);
    expect((32 * mu * u) / (D * D)).toBeCloseTo(4.0, 12);
    const ev = hakenEigenvalues(1, 4);
    expect(ev.re[0]).toBeCloseTo(-2, 12);
    expect(Math.abs(ev.im[0]!)).toBeCloseTo(2, 12);
    expect(0.5 * 0.02 * 1.15 ** 2).toBeCloseTo(0.0132, 4);
    expect(2 ** (1 / 12) - 1).toBeCloseTo(0.0595, 4);
  });
  it("every critical Reynolds number the chapter tabulates is given by a source that says how it was read", () => {
    const said = SIMPLICITY_SOURCES.map((s) => `${s.cite} ${s.used}`).join(" ");
    for (const r of CRITICAL_RE) {
      const fig = r.value >= 10000 ? "13 000" : String(r.value);
      expect(said, `figure ${r.value}`).toContain(fig);
      expect(SIMPLICITY_SOURCES.map((s) => s.id)).toContain(r.source);
    }
  });

  // ---- the transition band (DEV.md 4c C155) -----------------------------------------------
  const stepText = (n: number) => {
    const s = SIMPLICITY_STEPS.find((x) => x.n === n)!;
    return [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means)].join(" ");
  };
  it("Churchill's blend is taught as an interpolation, never as the physics of the band", () => {
    const t13 = stepText(13);
    expect(t13).toMatch(/interpolation/);
    expect(t13).toMatch(/continuous in Re/);
    expect(t13).toMatch(/not a model of the transition/);
    expect(t13).not.toMatch(/for the whole range/);
  });
  it("the band is a region of instability: puffs, disturbances, hysteresis, Re does not decide", () => {
    const t14 = stepText(14);
    for (const w of [/linearly stable/, /puffs/, /hysteresis/, /not determined by Re/,
      /vibration/, /no correlation\s+predicts f/, /interpolation that\s+keeps a solver continuous/,
      /moved out of it/])
      expect(t14, String(w)).toMatch(w);
  });
  it("every friction plot shades the band and labels it as undetermined by Re", () => {
    const src = tree(TOOL);
    expect(src).toMatch(/note: "regime not determined by Re"/);
    expect(src).not.toContain('label: "transition" }');
    //  the Moody plane, its slopes, the blend, and the spread: four plots
    expect(src.match(/bands=\{\[TRANSITION_BAND\]\}/g)?.length).toBe(4);
  });
  it("every historical figure of step 15 is given by a source that says how it was read", () => {
    const t15 = stepText(15);
    const said = SIMPLICITY_SOURCES.map((s) => `${s.cite} ${s.used}`).join(" ");
    //  2300 is the engine's own band (FrictionFactorCorrelation.cpp:52), not a
    //  historical figure; every other number in the step is one.
    const figures = [...t15.matchAll(/\b\d[\d ]*\d(?:\.\d+)?\b/g)].map((m) => m[0])
      .filter((f) => f !== "2300");
    expect(figures.length).toBeGreaterThan(6);
    for (const f of figures) expect(said, `figure ${f} has no source`).toContain(f);
    for (const id of ["reynolds-1883", "mukund-hof-2018", "avila-2011", "van-dyke-1982"])
      expect(SIMPLICITY_SOURCES.map((s) => s.id)).toContain(id);
    for (const s of SIMPLICITY_SOURCES) expect(s.used.length, s.id).toBeGreaterThan(80);
    //  what was NOT read is said, not implied
    expect(SIMPLICITY_SOURCES.find((s) => s.id === "avila-2011")!.used).toMatch(/full text was not/);
    expect(SIMPLICITY_SOURCES.find((s) => s.id === "van-dyke-1982")!.used)
      .toMatch(/online reproduction, not in the\s+printed book/);
    expect(tree(TOOL)).toContain("SIMPLICITY_SOURCES.map");
  });
  it("the sources quote nothing either", () => {
    for (const s of SIMPLICITY_SOURCES) expect(`${s.cite} ${s.used}`).not.toMatch(/["“”]/);
  });
  it("quotes nothing", () => {
    expect(all).not.toMatch(/["“”]/);
    for (const l of SIMPLICITY_LIMITS) expect(`${l.title} ${l.body}`).not.toMatch(/["“”]/);
  });
  it("every equation parses", () => {
    for (const s of SIMPLICITY_STEPS) {
      if (s.formula) expect(texParses(s.formula), `step ${s.n}`).toBe(true);
      for (const d of s.derivation ?? []) if (d.eq) expect(texParses(d.eq), `step ${s.n} derivation`).toBe(true);
      for (const g of s.where ?? []) expect(texParses(g.sym), `step ${s.n} ${g.sym}`).toBe(true);
    }
  });
  it("the engine statements the In the engine notes rely on are in the files they name", () => {
    const FR = tree("src/unitOperations/hydraulics/friction/FrictionFactorCorrelation.cpp");
    const DB = tree("src/unitOperations/heatTransfer/htc/DittusBoelter.H");
    const GN = tree("src/unitOperations/heatTransfer/htc/Gnielinski.H");
    const PI = tree("src/unitOperations/hydraulics/Pipe.cpp");
    const DL = tree("src/thermo/Dimensionless.H");
    expect(FR).toContain("scalar laminar(scalar Re) { return 64.0 / Re; }");
    const FH = tree("src/unitOperations/hydraulics/friction/FrictionFactorCorrelation.H");
    expect(FH).toMatch(/pipeLaminarBelowRe\s+= 2300\.0;\s*constexpr scalar pipeTurbulentAboveRe = 4000\.0;/);
    expect(FR).toContain("r.f = 0.316 * std::pow(c.Re, -0.25);");
    expect(FR).toContain("c.relRough > 1.0e-6");
    expect(FR).toContain("-2.0 * std::log10(c.relRough / 3.7 + 2.51 * x / c.Re);");
    expect(FR).toContain("std::abs(x_new - x) < 1.0e-10");
    expect(FR).toContain("haaland_f(c.Re, c.relRough)");
    expect(FR).toContain("const scalar inv = -2.0 * std::log10(0.01 / 3.7);");
    expect(FR).toMatch(/void churchillAB\(const FrictionContext& c, scalar& A, scalar& B\)/);
    expect(FR).toContain("A = std::pow(-2.457 * std::log(a_inner), 16.0);");
    expect(FR).toContain("B = std::pow(37530.0 / c.Re, 16.0);");
    expect(FR).toMatch(/term = std::pow\(8\.0 \/ c\.Re, 12\.0\)[\s\S]*1\.0 \/ std::pow\(A \+ B, 1\.5\);[\s\S]*r\.f = 8\.0 \* std::pow\(term, 1\.0 \/ 12\.0\);/);
    expect(FR).toContain("a.fTurbulent = 8.0 * std::pow(A + B, -1.0 / 8.0);");
    expect(DB).toContain("r.Nu = 0.023 * std::pow(r.Re, 0.8) * std::pow(r.Pr, n);");
    expect(GN).toContain("Nu = (f/8)(Re - 1000) Pr");
    expect(PI).toMatch(/addAnnouncedOnce\(\s*"pipeTransition:" \+ unitName, "validity"/);
    expect(DL).toContain("prandtl");
    //  the lesson names those files and no line number
    for (const f of ["FrictionFactorCorrelation.cpp", "DittusBoelter.H", "Gnielinski.H", "Pipe.cpp", "Dimensionless.H"])
      expect(all, f).toContain(f);
    expect(all).not.toMatch(/\.(cpp|H):\d+/);
  });
});
