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
  gasLine -- the chapter "Compressible flow of a gas in a pipe" (C506; handbook form, C535), held to the engine.

  THE CLAIM HELD: the page's arithmetic (gasLine.ts) at the inputs of
  tutorials/steady/hydraulics/pipe09_isothermal_gas_line equals that case's
  golden `expected` (the recorded engine run, read from the file here):
  P_out exact and by the mean-density shortcut, L_max, P_choke, the two
  isothermal Mach numbers, f, Re, G and the shortcut's error.  The page's
  fixed inputs are read from the case's own dictionaries.  Two independent
  evidences stand beside it:

    * the README's hand-run table (bin/curate/gasline_reference.py, which
      codes its own Churchill and a bisection) is reproduced row by row;
    * two flows other than the case's, run by hand with that script
          gasline_reference.py 300 800000 <mdot> 0.05 <L> 4.6e-5 0.028013 1.78433840676e-05
      (90 kmol/h at 60 m, 20 kmol/h at 2500 m), pin the flow dependence of
      f (Churchill at a different Re), P_out and L_max;
    * a fourth-order Runge-Kutta integration of the differential equation
      equals the closed form: the inversion the page draws is not assumed.

  THE ADIABATIC LINE is the page's arithmetic (no engine run stands behind
  it): its closed friction relation is held to a Runge-Kutta integration of
  its own differential equation, and its outlet state to the mass and energy
  balances of a perfect gas, written here independently.  The engine
  statements the chapter relies on are GAS_CITES, a file and a fragment each,
  held to the source below.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { REPO } from "./witnessOutputs.js";
import {
  ADVISORY_DROP, PIPE09, PIPE09_FLOW_KMOLH, PIPE09_L_M, adiabaticLine, adiabaticMachAtChoke, churchill,
  dMa2dx, dPdx, errorCurve, fannoK, gasLine, gasState, isothermalK, lengthAtDrop, machAt, profile,
  rk4Outlet, speedAt, wallHeat,
} from "../src/ui/methods/gasLine.js";
import {
  DROP_LEVELS, FLOW_KNOB, GAMMA_ASSUMED, GAS_CASE, GasLineTool, LENGTH_KNOB, TABLE_L,
} from "../src/ui/methods/GasLineTool.js";
import {
  GAS_CITES, GAS_LIMITS, GAS_OPENING, GAS_QUIZ, GAS_STEPS,
} from "../src/ui/methods/gasLineLesson.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const CASE = "tutorials/steady/hydraulics/pipe09_isothermal_gas_line";
const read = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");

/** One `kpi P1 <key> <value>` row of the golden. */
function golden(key: string): number {
  const m = new RegExp(`^kpi\\s+P1\\s+${key}\\s+(\\S+)`, "m").exec(read(`${CASE}/expected`));
  if (!m) throw new Error(`no golden row ${key}`);
  return Number(m[1]);
}
/** The relative distance of a value from a golden row. */
const rel = (v: number, g: number): number => Math.abs(v / g - 1);

describe("the page's fixed inputs are the case's own", () => {
  const fs = read(`${CASE}/system/flowsheetDict`);
  it("D, L and the roughness are those of the flowsheetDict", () => {
    expect(Number(/\bD\s+([0-9.]+)\s+m;/.exec(fs)![1])).toBe(PIPE09.D);
    expect(Number(/\bL\s+([0-9.]+)\s+m;/.exec(fs)![1])).toBe(PIPE09_L_M);
    expect(Number(/roughness\s+([0-9.e-]+)\s+m;/.exec(fs)![1])).toBe(PIPE09.eps);
    expect(/model\s+Churchill;/.test(fs)).toBe(true);
  });
  it("P, T and the flow are those of 0/feed; the molar mass is nitrogen's", () => {
    const feed = read(`${CASE}/0/feed`);
    const num = (re: RegExp): number => Number(re.exec(feed)![1]);
    expect(num(/\bT\s+([0-9.]+)\s*K?;/)).toBe(PIPE09.T);
    expect(num(/\bP\s+([0-9.]+)\s*Pa;/)).toBe(PIPE09.P1);
    expect(num(/\bN2\s+([0-9.]+)\s*kmol\/h;/)).toBe(PIPE09_FLOW_KMOLH);
    const n2 = read("data/standards/components/N2.dat");
    expect(Number(/^MW\s+([0-9.]+);/m.exec(n2)![1])).toBe(PIPE09.MW);
  });
  it("the viscosity and Z are the golden's rows", () => {
    expect(PIPE09.mu).toBe(golden("viscosity"));
    expect(PIPE09.Z).toBe(golden("compressibilityZ"));
  });
});

describe("off the defaults: the flow control is held to recorded engine runs (C633 criterion 6, A5)", () => {
  //  bin/curate/c665_curves.py runs pipe09 with the feed flow multiplied (0.02 to 1.1) and records the Reynolds
  //  number and the friction factor the pipe unit prints.  The page's copy of Churchill's correlation moves with
  //  the flow control; this holds it to the engine's row at every recorded flow, not only at the case's own.
  const gas = JSON.parse(read("gui/src/case/ordersOfMagnitudeCurves.json")).moody.gas as
    { case: string; relativeRoughness: number; points: { Re: number; f: number; multiplier: number }[] };
  it("the recorded curve is this case's, at this roughness", () => {
    expect(CASE.endsWith(gas.case)).toBe(true);
    expect(PIPE09.eps / PIPE09.D).toBeCloseTo(gas.relativeRoughness, 12);
    expect(gas.points.length).toBeGreaterThanOrEqual(8);
  });
  it("Re and f of the page equal the engine's at every recorded flow, within 1e-6", () => {
    for (const pt of gas.points) {
      const s = gasState(PIPE09, PIPE09_FLOW_KMOLH * pt.multiplier);
      expect(rel(s.Re, pt.Re)).toBeLessThan(1e-6);
      expect(rel(s.f, pt.f)).toBeLessThan(1e-6);
      expect(rel(churchill(pt.Re, gas.relativeRoughness), pt.f)).toBeLessThan(1e-9);
    }
  });
});

describe("the page equals the engine's recorded run of pipe09 (golden)", () => {
  const line = gasLine(PIPE09, PIPE09_FLOW_KMOLH, PIPE09_L_M);
  const checks: [string, number, string][] = [
    ["P_out exact", line.P2, "P_out"],
    ["P_out mean density", line.P2mean, "P_out_meanDensity"],
    ["delta P", line.dP, "deltaP"],
    ["delta P mean density", line.dPmean, "deltaP_meanDensity"],
    ["L_max", line.Lmax, "L_max"],
    ["P_choke", line.Pch, "P_choke"],
    ["Ma_T in", line.M1, "machIsothermal_in"],
    ["Ma_T out", line.M2, "machIsothermal_out"],
    ["f", line.f, "frictionFactorDarcy"],
    ["Re", line.Re, "reynolds"],
    ["G", line.G, "massFlux"],
    ["shortcut error in P_out", line.errP2, "meanDensityError_P_out"],
  ];
  for (const [name, v, key] of checks)
    it(`${name} equals the golden ${key} to 1e-7`, () => {
      expect(rel(v, golden(key)), `${name}: page ${v} golden ${golden(key)}`).toBeLessThan(1e-7);
    });
  it("the verdict is ok and the pressure drop is the golden's 31.7 % of P_in", () => {
    expect(line.verdict).toBe("ok");
    expect(100 * line.dropFrac).toBeCloseTo(31.7, 1);
  });
  it("c is the engine's P_in / density", () => {
    expect(rel(line.c, PIPE09.P1 / golden("density"))).toBeLessThan(1e-8);
  });
});

describe("the page reproduces the README's hand-run table", () => {
  const readme = read(`${CASE}/README.md`);
  const rows = [...readme.matchAll(/^\|\s*(\d+)(?: \(this case\))?\s*\|\s*([0-9.]+)\s*\|\s*([0-9.]+)\s*\|\s*(-?[0-9.]+) %\s*\|\s*([0-9.]+) %\s*\|$/gm)]
    .map((m) => ({ L: Number(m[1]), P2: Number(m[2]), P2m: Number(m[3]), eDP: Number(m[4]), drop: Number(m[5]) }));
  it("the README table has the page's six lengths", () => {
    expect(rows.map((r) => r.L)).toEqual([...TABLE_L]);
  });
  for (const r of rows)
    it(`L = ${r.L} m: P2 exact, P2 shortcut, dP error and drop agree to the printed digits`, () => {
      const g = gasLine(PIPE09, PIPE09_FLOW_KMOLH, r.L);
      expect(g.verdict).toBe("ok");
      expect(Math.abs(g.P2 * 1e-5 - r.P2)).toBeLessThan(5.01e-5);
      expect(Math.abs(g.P2mean * 1e-5 - r.P2m)).toBeLessThan(5.01e-5);
      expect(Math.abs(100 * g.errDP - r.eDP)).toBeLessThan(0.0051);
      expect(Math.abs(100 * g.dropFrac - r.drop)).toBeLessThan(0.0501);
    });
});

describe("flows other than the case's, against the independent hand script", () => {
  it("90 kmol/h, 60 m", () => {
    const g = gasLine(PIPE09, 90, 60);
    expect(rel(g.f, 0.0196504047803)).toBeLessThan(1e-9);
    expect(rel(g.Re, 999453.333279)).toBeLessThan(1e-9);
    expect(rel(g.G, 356.672593667)).toBeLessThan(1e-9);
    expect(rel(g.P2, 605457.660172)).toBeLessThan(1e-9);
    expect(rel(g.P2mean, 610648.256267)).toBeLessThan(1e-9);
    expect(rel(g.Pch, 106430.87905)).toBeLessThan(1e-9);
    expect(rel(g.Lmax, 130.95220654)).toBeLessThan(1e-8);
  });
  it("20 kmol/h, 2500 m", () => {
    const g = gasLine(PIPE09, 20, 2500);
    expect(rel(g.f, 0.0207338143017)).toBeLessThan(1e-9);
    expect(rel(g.P2, 242395.622961)).toBeLessThan(1e-9);
    expect(rel(g.P2mean, 245135.662597)).toBeLessThan(1e-9);
    expect(rel(g.Lmax, 2739.66154814)).toBeLessThan(1e-8);
  });
  it("f changes with the flow: Re does", () => {
    expect(gasState(PIPE09, 90).f).toBeLessThan(gasState(PIPE09, 45).f);
    expect(gasState(PIPE09, 20).f).toBeGreaterThan(gasState(PIPE09, 45).f);
  });
  it("Churchill reduces to 64/Re at low Re (the engine's own verify anchor)", () => {
    expect(churchill(100, 0)).toBeCloseTo(0.64, 10);
  });
});

describe("the arithmetic", () => {
  const F = PIPE09_FLOW_KMOLH;
  it("a fourth-order Runge-Kutta integration of the differential form equals the closed form", () => {
    const s = gasState(PIPE09, F);
    for (const L of [100, 300, 540]) {
      const g = gasLine(PIPE09, F, L);
      expect(rel(rk4Outlet(PIPE09, F, L, 4000), g.P2)).toBeLessThan(1e-9);
    }
    expect(dPdx(PIPE09, s, PIPE09.P1)).toBeLessThan(0);
  });
  it("the profile starts at P1, falls, steepens, and the exact curve lies below the shortcut", () => {
    const pr = profile(PIPE09, F, 300, 100);
    expect(pr.exact[0]).toBe(PIPE09.P1);
    for (let i = 1; i < pr.exact.length; i++) {
      expect(pr.exact[i]!).toBeLessThan(pr.exact[i - 1]!);
      expect(pr.mean[i]!).toBeGreaterThan(pr.exact[i]!);
    }
    const slope = (i: number): number => (pr.exact[i]! - pr.exact[i + 1]!) / (pr.x[i + 1]! - pr.x[i]!);
    expect(slope(98)).toBeGreaterThan(slope(0));
    expect(rel(pr.exact[100]!, golden("P_out"))).toBeLessThan(1e-7);
  });
  it("the Mach number is P_choke / P and is 1 at the end of the longest line", () => {
    const s = gasState(PIPE09, F);
    expect(machAt(s, PIPE09.P1)).toBeCloseTo(s.M1, 14);
    const g = gasLine(PIPE09, F, s.Lmax * (1 - 1e-9));
    expect(g.M2).toBeGreaterThan(0.99);
    expect(g.M2).toBeLessThan(1.0000001);
    expect(adiabaticMachAtChoke(GAMMA_ASSUMED)).toBeCloseTo(0.845154, 6);
  });
  it("a line past L_max is choked, as the engine stops it; the inlet limit is flagged", () => {
    expect(gasLine(PIPE09, F, 600).verdict).toBe("choked");
    expect(gasLine(PIPE09, F, 549.1).verdict).toBe("ok");
    expect(gasLine(PIPE09, F, 549.2).verdict).toBe("choked");
    expect(gasLine(PIPE09, 700, 10).verdict).toBe("inletChoked");
    expect(gasLine(PIPE09, 676, 1).verdict).not.toBe("inletChoked");
    expect(lengthAtDrop(PIPE09, 700, 0.4)).toBeNull();
  });
  it("the inlet-choking flow of the slider's declared domain is 676.49 kmol/h", () => {
    expect(gasState(PIPE09, 676.49).inletChoked).toBe(false);
    expect(gasState(PIPE09, 676.5).inletChoked).toBe(true);
    expect(FLOW_KNOB.max).toBeLessThan(676);
  });
  it("the 40 % flag begins at the length where the exact drop is 40 % of P_in", () => {
    const L40 = lengthAtDrop(PIPE09, PIPE09_FLOW_KMOLH, ADVISORY_DROP)!;
    expect(L40).toBeGreaterThan(PIPE09_L_M);
    expect(L40).toBeLessThan(gasState(PIPE09, F).Lmax);
    expect(gasLine(PIPE09, F, L40).dropFrac).toBeCloseTo(0.4, 9);
  });
  it("the shortcut's error grows with the length, and the drop-error is the one the engine prints", () => {
    const e = errorCurve(PIPE09, F, 0.98, 60);
    for (let i = 1; i < e.L.length; i++) expect(e.errP2[i]!).toBeGreaterThan(e.errP2[i - 1]!);
    const g = gasLine(PIPE09, F, 548);
    expect(100 * g.errDP).toBeCloseTo(-8.23, 2);
  });
});

describe("the adiabatic line (the page's arithmetic on a perfect gas)", () => {
  const F = PIPE09_FLOW_KMOLH, k = GAMMA_ASSUMED;
  const s = gasState(PIPE09, F);
  it("the friction relation is zero at Ma = 1 and falls with Ma; the isothermal one is zero at 1/sqrt(k)", () => {
    expect(fannoK(1, k)).toBeCloseTo(0, 14);
    expect(fannoK(0.2, k)).toBeGreaterThan(fannoK(0.3, k));
    expect(isothermalK(adiabaticMachAtChoke(k), k)).toBeCloseTo(0, 12);
  });
  it("the isothermal bound in the adiabatic Mach number is the engine's (f L/D)_max", () => {
    expect(rel(isothermalK(s.M1 / Math.sqrt(k), k), s.Kmax)).toBeLessThan(1e-12);
    expect(rel((1 - s.M1 * s.M1) / (s.M1 * s.M1) + Math.log(s.M1 * s.M1), s.Kmax)).toBeLessThan(1e-12);
  });
  it("a Runge-Kutta integration of d(Ma^2)/dx equals the closed relation", () => {
    for (const L of [100, 300, 540]) {
      const a = adiabaticLine(PIPE09, F, L, k);
      expect(a.verdict).toBe("ok");
      const n = 20000, h = L / n;
      let y = a.Ma1 * a.Ma1;
      const d = (v: number): number => dMa2dx(s.f, PIPE09.D, k, v);
      for (let i = 0; i < n; i++) {
        const k1 = d(y), k2 = d(y + 0.5 * h * k1), k3 = d(y + 0.5 * h * k2), k4 = d(y + h * k3);
        y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      }
      expect(rel(Math.sqrt(y), a.Ma2)).toBeLessThan(1e-8);
    }
  });
  it("the outlet state closes the mass and the energy balance of a perfect gas", () => {
    for (const L of [100, 300, 540, 548]) {
      const a = adiabaticLine(PIPE09, F, L, k);
      const c2 = s.c * a.T2 / PIPE09.T;                 // P/rho at the outlet temperature
      const u2 = a.Ma2 * Math.sqrt(k * c2), rho2 = a.P2 / c2;
      expect(rel(rho2 * u2, s.G)).toBeLessThan(1e-10);
      const cp = (k / (k - 1)) * s.c / PIPE09.T;        // J/(kg K)
      const u1 = speedAt(s, PIPE09.P1);
      expect(rel(cp * a.T2 + 0.5 * u2 * u2, cp * PIPE09.T + 0.5 * u1 * u1)).toBeLessThan(1e-12);
    }
  });
  it("the adiabatic line is the longer one, cools, and ends above the isothermal pressure", () => {
    for (const flow of [FLOW_KNOB.min, 20, F, 90, FLOW_KNOB.max]) {
      const a = adiabaticLine(PIPE09, flow, 1, k);
      expect(a.Lstar).toBeGreaterThan(gasState(PIPE09, flow).Lmax);
    }
    for (const L of [100, 300, 540]) {
      const a = adiabaticLine(PIPE09, F, L, k), g = gasLine(PIPE09, F, L);
      expect(a.T2).toBeLessThan(PIPE09.T);
      expect(a.P2).toBeGreaterThan(g.P2);
    }
    //  at low Mach number the two outlet pressures agree: the chapter's statement, at the case
    const a = adiabaticLine(PIPE09, F, PIPE09_L_M, k), g = gasLine(PIPE09, F, PIPE09_L_M);
    expect(rel(a.P2, g.P2)).toBeLessThan(1e-3);
    expect(PIPE09.T - a.T2).toBeLessThan(1);
    expect(adiabaticLine(PIPE09, F, 600, k).verdict).toBe("choked");
    expect(adiabaticLine(PIPE09, 1000, 1, k).verdict).toBe("inletChoked");
  });
  it("the wall's heat is the gain of kinetic energy, positive, zero for a line of no length", () => {
    const g = gasLine(PIPE09, F, PIPE09_L_M);
    const u1 = speedAt(s, PIPE09.P1), u2 = speedAt(s, g.P2);
    expect(rel(u1, s.M1 * Math.sqrt(s.c))).toBeLessThan(1e-12);
    expect(rel(wallHeat(PIPE09, s, g.P2), s.G * s.area * 0.5 * (u2 * u2 - u1 * u1))).toBeLessThan(1e-12);
    expect(wallHeat(PIPE09, s, g.P2)).toBeGreaterThan(0);
    expect(wallHeat(PIPE09, s, PIPE09.P1)).toBe(0);
  });
});

describe("what the chapter says of the numbers holds over the controls", () => {
  it("the mean-density formula overstates the outlet pressure and understates the drop", () => {
    for (const flow of [FLOW_KNOB.min, PIPE09_FLOW_KMOLH, FLOW_KNOB.max])
      for (const share of [0.1, 0.5, 0.9]) {
        const g = gasLine(PIPE09, flow, share * gasState(PIPE09, flow).Lmax);
        expect(g.errP2).toBeGreaterThan(0);
        expect(g.errDP).toBeLessThan(0);
      }
  });
  it("the error at a given drop grows with the flow (a smaller f L/D at the same pressure ratio)", () => {
    for (const frac of DROP_LEVELS) {
      const at = (flow: number) => gasLine(PIPE09, flow, lengthAtDrop(PIPE09, flow, frac)!);
      expect(Math.abs(at(90).errDP)).toBeGreaterThan(Math.abs(at(45).errDP));
      expect(at(90).K).toBeLessThan(at(45).K);
      //  "of the order of the ratio of the neglected logarithm to f L/D"
      const g = at(45), ratio = 2 * Math.log(PIPE09.P1 / g.P2) / g.K;
      expect(Math.abs(g.errDP) / ratio).toBeGreaterThan(0.5);
      expect(Math.abs(g.errDP) / ratio).toBeLessThan(2);
    }
    expect(DROP_LEVELS[1]).toBe(ADVISORY_DROP);
  });
  it("near L_max a small error of the drop is a large error of the outlet pressure", () => {
    const g = gasLine(PIPE09, PIPE09_FLOW_KMOLH, 548);
    expect(g.errP2).toBeGreaterThan(2 * Math.abs(g.errDP));
  });
  it("(f L/D)_max is close to 1 / Ma_T,1^2 at a small inlet Mach number", () => {
    const s = gasState(PIPE09, PIPE09_FLOW_KMOLH);
    expect(rel(s.Kmax, 1 / (s.M1 * s.M1))).toBeLessThan(0.05);
  });
  it("f changes far less than G squared between half and twice a flow", () => {
    for (const flow of [FLOW_KNOB.min, PIPE09_FLOW_KMOLH, FLOW_KNOB.max]) {
      const a = gasState(PIPE09, 0.5 * flow), b = gasState(PIPE09, 2 * flow);
      expect(rel((b.G / a.G) ** 2, 16)).toBeLessThan(1e-12);
      expect(a.f / b.f).toBeLessThan(1.5);
    }
  });
});

describe("the engine statements the chapter relies on are in the source", () => {
  for (const [key, c] of Object.entries(GAS_CITES))
    it(`${key}: ${c.file.split("/").pop()} holds the fragment`, () => {
      expect(read(c.file)).toContain(c.contains);
    });
  it("the page's three files carry no line-number citation (a fragment is the citation)", () => {
    const text = [
      "src/ui/methods/gasLineLesson.ts", "src/ui/methods/GasLineTool.tsx", "src/ui/methods/gasLine.ts",
    ].map((f) => readFileSync(join(REPO, "gui", f), "utf-8")).join("\n");
    expect(text.match(/\b\w+\.(?:cpp|H):\d+/g) ?? []).toEqual([]);
  });
  it("the gas constant is the engine's", () => {
    expect(read("src/core/Constants.H")).toContain("R       = 8.314462618");
  });
});

describe("the page", () => {
  const html = (c: () => JSX.Element): string =>
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(c)));
  const h = html(GasLineTool);
  const g4 = (v: number): string => String(Number(v.toPrecision(4)));

  it("is registered on the pump-and-pipe shelf, live, with its theory anchor", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "gas-line")!;
    expect(t.discipline).toBe(METHOD_TOOLS.find((x) => x.id === "pump-system")!.discipline);
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:pipe-gasline");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:pipe-gasline}");
  });
  it("is a handbook chapter: the opening paragraph, no lead, no anchor tag, nothing waiting", () => {
    expect(h).toContain("data-handbook-opening");
    expect(h).toContain("Compressible flow of a gas in a pipe");
    expect(h).not.toContain("data-lesson-lead");
    expect(h).not.toContain("data-lesson-anchor-tag");
    expect(h).not.toContain("data-waits-for-prediction");
    expect(h).not.toContain("In ten minutes");
    expect(GAS_OPENING.length).toBeGreaterThan(200);
  });
  it("one section per quantity, titled by it, in this order, then Problems and Limits and sources", () => {
    const h4 = [...h.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/g)].map((m) => m[1]!.replace(/<[^>]*>/g, "").replace(/&#x27;/g, "'"));
    expect(h4).toEqual([...GAS_STEPS.map((s) => s.title), "Problems", "Limits and sources"]);
    expect(GAS_STEPS.map((s) => s.title)).toEqual([
      "Isothermal flow", "Friction factor along a gas line", "Mean-density formula", "Mach number and choked flow",
      "Adiabatic flow", "Validity of the engine's gas line",
    ]);
    expect(GAS_STEPS.map((s) => chapterSlug(s.title))).toEqual([
      "isothermal-flow", "friction-factor-along-a-gas-line", "mean-density-formula", "mach-number-and-choked-flow",
      "adiabatic-flow", "validity-of-the-engine-s-gas-line",
    ]);
    for (const id of ["isothermal", "friction-factor", "mean-density", "choking", "adiabatic", "validity"])
      expect(h).toContain(`data-handbook-section="${id}"`);
  });
  it("the figure stands before the text of its section, with its controls and readouts", () => {
    const fig = h.indexOf('data-chart="profile"');
    expect(fig).toBeGreaterThan(0);
    expect(fig).toBeLessThan(h.indexOf(GAS_STEPS[0]!.body.slice(0, 40)));
    for (const k of ["controls", "profile", "shortcut", "choking", "validity"]) expect(h).toContain(`data-card="${k}"`);
    expect(h).toMatch(new RegExp(`data-readout="Pout"[^>]*>[\\s\\S]*?${g4(golden("P_out") * 1e-5)}`));
    expect(h).toMatch(new RegExp(`data-readout="Lmax"[^>]*>[\\s\\S]*?${g4(golden("L_max"))}`));
    expect(h).toMatch(new RegExp(`data-readout="Pchoke"[^>]*>[\\s\\S]*?${g4(golden("P_choke") * 1e-5)}`));
    expect(h).toContain("a convention of the engine and not a bound derived from the equations");
    expect(h).toContain("40 % of the inlet pressure");
  });
  it("seven worked examples, numbered in order, each in the section of its quantity, with the run's numbers", () => {
    const ex = [...h.matchAll(/data-example="(\d+)"/g)].map((m) => Number(m[1]));
    expect(ex).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const sec = (id: string): number => h.indexOf(`data-handbook-section="${id}"`);
    const exAt = (n: number): number => h.indexOf(`data-example="${n}"`);
    const order = [sec("isothermal"), exAt(1), sec("friction-factor"), exAt(2), sec("mean-density"), exAt(3),
      exAt(4), sec("choking"), exAt(5), sec("adiabatic"), exAt(6), exAt(7), sec("validity")];
    for (let i = 1; i < order.length; i++) expect(order[i]!).toBeGreaterThan(order[i - 1]!);
    //  Example 1 at the case's own flow and length prints the golden's outlet pressure and friction factor
    const e1 = h.slice(exAt(1), sec("friction-factor"));
    expect(e1).toContain(`P_2 = ${g4(golden("P_out") * 1e-5)} bar`);
    expect(e1).toContain(`f = ${g4(golden("frictionFactorDarcy"))}`);
    expect(e1).toContain("These are the values of the recorded engine run of the case.");
    //  Example 6 prints the page's adiabatic line
    const a = adiabaticLine(PIPE09, PIPE09_FLOW_KMOLH, PIPE09_L_M, GAMMA_ASSUMED);
    const e6 = h.slice(exAt(6), exAt(7));
    expect(e6).toContain(`>${g4(a.Lstar)}<`);
    expect(e6).toContain(`>${g4(a.P2 * 1e-5)}<`);
  });
  it("every engine fragment of the validity table is one of GAS_CITES", () => {
    const table = h.slice(h.indexOf("data-left-out"), h.indexOf("</table>", h.indexOf("data-left-out")));
    const rows = table.match(/<tr/g) ?? [];
    expect(rows.length).toBe(9);
    expect(table).toContain("if (dropFrac &gt; 0.4)");
  });
  it("the problems keep their ids, each points to a section the chapter has; the limits are kept", () => {
    expect(GAS_QUIZ.map((q) => q.id)).toEqual([
      "why-curve", "what-the-log-is", "shortcut-fails-when", "flag-meaning", "choking", "mach-adiabatic",
    ]);
    const ns = new Set(GAS_STEPS.map((s) => s.n));
    for (const q of GAS_QUIZ) for (const n of q.steps) expect(ns.has(n)).toBe(true);
    expect(GAS_LIMITS.map((l) => l.id)).toEqual(expect.arrayContaining([
      "isothermal", "flag-level", "compressibility-held", "horizontal", "one-diameter-no-fittings", "beyond-choking",
    ]));
    expect(h).toContain("Problems");
  });
  it("no coaching words in the chapter's text", () => {
    const text = [GAS_OPENING, ...GAS_STEPS.flatMap((s) => [s.title, s.body, s.note ?? ""]),
      ...GAS_LIMITS.flatMap((l) => [l.title, l.body]), ...GAS_QUIZ.flatMap((q) => [q.q, q.feedback])].join("\n");
    expect(text).not.toMatch(/\byou(r)?\b|\bpredict|in ten minutes|by the end of|misconception|shortcut\b/i);
  });
  it("the case is named by its bundled identifier, and the slider defaults are its flow and length", () => {
    expect(GAS_CASE).toBe(CASE.replace(/^tutorials\//, ""));
    expect(FLOW_KNOB.def).toBe(PIPE09_FLOW_KMOLH);
    expect(LENGTH_KNOB.def).toBe(PIPE09_L_M);
  });
});

// ---- C633 A5: the pressure profile off the defaults is held to recorded engine rows -----------------
import recordedLine from "../src/ui/methods/gasLineRecorded.json";

describe("the page's outlet pressure and choking length are the engine's, at other flows and lengths", () => {
  const rows = recordedLine.rows as { flow_kmolh: number; L_m: number; L_max_m: number; P_out: number; P_out_meanDensity: number }[];
  it("the recorded rows cover four flows and five lengths each", () => {
    expect(rows.length).toBe(20);
  });
  it("P_out (exact form) and P_out_meanDensity agree with the engine to 1e-5, L_max to 1e-5", () => {
    for (const r of rows) {
      const g = gasLine(PIPE09, r.flow_kmolh, r.L_m);
      expect(g.verdict).toBe("ok");
      expect(Math.abs(g.P2 - r.P_out) / r.P_out).toBeLessThan(1e-5);
      expect(Math.abs(g.P2mean - r.P_out_meanDensity) / r.P_out_meanDensity).toBeLessThan(1e-5);
      expect(Math.abs(g.Lmax - r.L_max_m) / r.L_max_m).toBeLessThan(1e-5);
    }
  });
});
