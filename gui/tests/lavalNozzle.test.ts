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
  The chapter "Compressible flow in a nozzle and the steam ejector" (C673).

  WHAT IS HELD, and the defect each arm would catch:
    (a) the isentropic and normal-shock relations equal the values every
        compressible-flow table prints for k = 1.4 (a wrong exponent);
    (b) the nozzle at a back pressure conserves mass and stagnation
        temperature along its profile, through the shock too, and the shock
        it places gives back the back pressure asked (a shock put in the
        wrong place, a jump that creates mass);
    (c) the recorded engine numbers are self-consistent with the engine's own
        definition gamma = Cp_ig / (Cp_ig - R), and the molar masses are the
        catalogue records' (a mistyped record);
    (d) the ejector model conserves energy, loses entrainment as the
        compression ratio rises, and the fixed ejector's curve has its
        plateau and its break (a model that answers the impossible);
    (e) the engine has no nozzle unit and has an ejector unit, as the page says;
    (f) the chapter sits after the Gas line in its family, its Theory link
        has a label in the Theory Guide, and the page draws its figures, its
        problems and their worked solutions in the order set for it.
\*---------------------------------------------------------------------------*/

import { readFileSync, readdirSync, statSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  EJECTOR_ETA, ENGINE_GAS, ENGINE_GAS_T, RECORD_MW, R_GAS, areaRatio, backLimits, chokedFlowFunction,
  cpAt, cpMass, criticalPressureRatio, ejectorCompression, ejectorCurve, ejectorEntrainment, gammaOfCp,
  machFromArea, machFromPressure, motiveVelocity, normalShock, nozzleProfile, nozzleState, pRatio,
  parseCpCsv, recordedCp, soundSpeed, stagedEjectors, tRatio, type EjectorInput, type GasId,
} from "../src/ui/methods/lavalNozzle.js";
import { LAVAL_STEPS } from "../src/ui/methods/lavalNozzleLesson.js";
import { LavalNozzleTool } from "../src/ui/methods/LavalNozzleTool.js";
import { METHOD_FAMILIES, METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf8");

describe("(a) the perfect-gas relations at the tabulated values, k = 1.4", () => {
  it("isentropic flow at Ma = 2", () => {
    expect(tRatio(2, 1.4)).toBeCloseTo(1.8, 12);
    expect(pRatio(2, 1.4)).toBeCloseTo(7.824, 3);
    expect(areaRatio(2, 1.4)).toBeCloseTo(1.6875, 10);
    expect(areaRatio(1, 1.4)).toBeCloseTo(1, 12);
  });
  it("the sonic throat", () => {
    expect(criticalPressureRatio(1.4)).toBeCloseTo(0.5283, 4);
    expect(chokedFlowFunction(1.4)).toBeCloseTo(0.6847, 4);
  });
  it("the normal shock at Ma_1 = 2", () => {
    const s = normalShock(2, 1.4);
    expect(s.Ma2).toBeCloseTo(0.5774, 4);
    expect(s.p).toBeCloseTo(4.5, 12);
    expect(s.rho).toBeCloseTo(2.6667, 4);
    expect(s.T).toBeCloseTo(1.6875, 10);
    expect(s.p0).toBeCloseTo(0.7209, 4);
    expect(normalShock(1, 1.4).p0).toBeCloseTo(1, 12);
  });
  it("the area ratio is inverted on both branches", () => {
    expect(machFromArea(1.6875, 1.4, "sup")).toBeCloseTo(2, 8);
    const sub = machFromArea(1.6875, 1.4, "sub");
    expect(sub).toBeLessThan(1);
    expect(areaRatio(sub, 1.4)).toBeCloseTo(1.6875, 8);
    expect(machFromPressure(1 / pRatio(1.7, 1.3), 1.3)).toBeCloseTo(1.7, 10);
  });
});

describe("(b) the nozzle at a back pressure", () => {
  const AR = 1.6875, k = 1.4, lim = backLimits(AR, k);
  it("the three limiting back pressures", () => {
    expect(lim.r3).toBeCloseTo(1 / 7.824, 4);
    expect(lim.r2).toBeCloseTo(4.5 / 7.824, 4);
    expect(lim.r1).toBeGreaterThan(lim.r2);
    expect(lim.r1).toBeLessThan(1);
  });
  it("names the regime of each back pressure", () => {
    expect(nozzleState(AR, k, 0.5 * (1 + lim.r1)).regime).toBe("subsonic");
    expect(nozzleState(AR, k, 0.5 * (lim.r1 + lim.r2)).regime).toBe("shockInside");
    expect(nozzleState(AR, k, 0.5 * (lim.r2 + lim.r3)).regime).toBe("overexpanded");
    expect(nozzleState(AR, k, lim.r3).regime).toBe("design");
    expect(nozzleState(AR, k, 0.5 * lim.r3).regime).toBe("underexpanded");
  });
  it("a subsonic nozzle passes less than the choked flow, and the choked flow is the ceiling", () => {
    const s = nozzleState(AR, k, 0.99);
    expect(s.flow).toBeGreaterThan(0);
    expect(s.flow).toBeLessThan(1);
    expect(nozzleState(AR, k, lim.r1).flow).toBeCloseTo(1, 6);
    for (const r of [0.8, 0.5, 0.2, 0.05]) expect(nozzleState(AR, k, r).flow).toBe(1);
  });
  it("the shock it places gives back the back pressure asked", () => {
    for (const r of [0.6, 0.7, 0.8, 0.9]) {
      const s = nozzleState(AR, k, r);
      expect(s.regime).toBe("shockInside");
      expect(s.p0Exit / pRatio(s.MaExit, k)).toBeCloseTo(r, 8);
      expect(areaRatio(s.MaExit, k)).toBeCloseTo(AR * s.p0Exit, 8);
      expect(s.p0Exit).toBeCloseTo(normalShock(s.MaShock!, k).p0, 10);
      expect(s.shockX!).toBeGreaterThan(0);
      expect(s.shockX!).toBeLessThan(1);
    }
    //  a lower back pressure pushes the shock toward the exit
    expect(nozzleState(AR, k, 0.6).shockX!).toBeGreaterThan(nozzleState(AR, k, 0.8).shockX!);
  });
  it("mass and stagnation temperature are conserved along every profile, through the shock", () => {
    for (const r of [0.98, 0.7, 0.3, 0.05]) {
      const p = nozzleProfile(AR, k, r);
      const flux = p.x.map((_, i) => (p.p[i]! / p.T[i]!) * p.V[i]! * p.A[i]!);
      for (const f of flux) expect(f / flux[0]!).toBeCloseTo(1, 6);
      for (let i = 0; i < p.x.length; i++) expect(p.T[i]! + ((k - 1) / 2) * p.V[i]! ** 2).toBeCloseTo(1, 10);
    }
  });
  it("in a choked nozzle the velocity equals the speed of sound at the throat and only there", () => {
    const p = nozzleProfile(AR, k, 0.3, 150);
    const sonic = p.x.map((x, i) => [x, p.V[i]! - p.a[i]!] as const);
    for (const [x, d] of sonic) {
      if (x < -1e-9) expect(d).toBeLessThan(0);
      else if (x > 1e-9) expect(d).toBeGreaterThan(0);
      else expect(Math.abs(d)).toBeLessThan(1e-6);
    }
  });
});

describe("(c) the engine's record", () => {
  const gases = Object.keys(ENGINE_GAS) as GasId[];
  it("gamma is Cp_ig / (Cp_ig - R), row by row", () => {
    for (const g of gases) {
      const r = ENGINE_GAS[g];
      expect(r.cp.length).toBe(ENGINE_GAS_T.length);
      r.cp.forEach((cp, i) => expect(gammaOfCp(cp)).toBeCloseTo(r.gamma[i]!, 9));
    }
  });
  it("the molar masses are the catalogue records'", () => {
    for (const [c, mw] of Object.entries(RECORD_MW)) {
      const m = /^MW\s+([\d.]+)/m.exec(read(`data/standards/components/${c}.dat`));
      expect(Number(m?.[1]), c).toBe(mw);
    }
    expect(ENGINE_GAS.air.MW).toBeCloseTo(28.964, 3);
    expect(ENGINE_GAS.steam.MW).toBe(18.015);
  });
  it("the compositions sum to one, and the flue gas is methane burnt in the stoichiometric air", () => {
    for (const g of gases)
      expect(Object.values(ENGINE_GAS[g].composition).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    const f = ENGINE_GAS.flue.composition;
    expect(f.CO2!).toBeCloseTo(1 / 10.52, 3);
    expect(f.water!).toBeCloseTo(2 / 10.52, 4);
    expect(f.N2!).toBeCloseTo(7.52 / 10.52, 3);
  });
  it("interpolates the engine's table and reads a live scan of the same shape", () => {
    const t = recordedCp("air");
    expect(cpAt(t, 300)).toBe(ENGINE_GAS.air.cp[0]);
    expect(cpAt(t, 350)).toBeCloseTo(0.5 * (ENGINE_GAS.air.cp[0]! + ENGINE_GAS.air.cp[1]!), 12);
    const live = parseCpCsv("T,Cp_ig\n300,29.1\n400,29.4\n");
    expect(live).toEqual({ T: [300, 400], cp: [29.1, 29.4] });
    expect(parseCpCsv("P,Z\n1,1\n")).toBeNull();
    //  air at 300 K: the speed of sound every table gives, 347 m/s
    expect(soundSpeed(gammaOfCp(cpAt(t, 300)), 300, ENGINE_GAS.air.MW)).toBeCloseTo(347.1, 0);
    expect(cpMass(1.4, 28.964) * (0.4 / 1.4)).toBeCloseTo(R_GAS / 0.028964, 6);
  });
});

describe("(d) the ejector model", () => {
  const e: EjectorInput = { k: 1.31, MW: 18.015, Pm: 10e5, Tm: 453.15, Ps: 6000, Ts: 313.15, ...EJECTOR_ETA };
  it("a larger entrainment ratio reaches a smaller compression ratio", () => {
    let last = Infinity;
    for (const w of [0, 0.1, 0.3, 1, 3]) {
      const c = ejectorCompression(e, w);
      expect(c).toBeLessThan(last);
      expect(c).toBeGreaterThan(1);
      last = c;
    }
  });
  it("the entrainment ratio it finds reproduces the compression ratio asked", () => {
    for (const cr of [2, 3, 5]) {
      const w = ejectorEntrainment(e, cr)!;
      expect(w).toBeGreaterThan(0);
      expect(ejectorCompression(e, w)).toBeCloseTo(cr, 8);
    }
    expect(ejectorEntrainment(e, 1e6)).toBeNull();
  });
  it("an ideal jet's kinetic energy is the isentropic enthalpy drop", () => {
    const ideal = { ...e, etaN: 1 };
    const dh = cpMass(e.k, e.MW) * e.Tm * (1 - Math.pow(e.Ps / e.Pm, (e.k - 1) / e.k));
    expect(motiveVelocity(ideal) ** 2 / 2).toBeCloseTo(dh, 6);
  });
  it("the built stage: a plateau to the critical discharge pressure, then a fall to zero", () => {
    const c = ejectorCurve(e, 3)!;
    expect(c.PdCritical).toBeCloseTo(3 * e.Ps, 9);
    expect(c.pts[0]![1]).toBe(c.wDesign);
    expect(c.pts[1]![1]).toBe(c.wDesign);
    for (let i = 2; i < c.pts.length; i++) expect(c.pts[i]![1]).toBeLessThan(c.pts[i - 1]![1]);
    expect(c.pts[c.pts.length - 1]![1]).toBe(0);
    expect(c.PdZero).toBeGreaterThan(c.PdCritical);
  });
  it("condensers between stages save steam; without them each stage draws the steam before it", () => {
    const withC = stagedEjectors(e, 101325, 3, 50, true), without = stagedEjectors(e, 101325, 3, 50, false);
    expect(withC.stages.length).toBe(3);
    expect(withC.stages[2]!.Pd).toBeCloseTo(101325, 6);
    for (const s of withC.stages) expect(s.load).toBe(50);
    expect(without.stages[1]!.load).toBeCloseTo(50 + without.stages[0]!.steam, 9);
    expect(without.steam!).toBeGreaterThan(withC.steam!);
    expect(withC.steam!).toBeCloseTo(withC.stages.reduce((a, s) => a + s.load / s.w!, 0), 9);
  });
});

describe("(e) the engine has no nozzle unit and has an ejector unit", () => {
  it("the one unit operation source named for either is the ejector's", () => {
    const walk = (dir: string): string[] => readdirSync(new URL(dir, ROOT)).flatMap((f) => {
      const rel = `${dir}${f}`;
      return statSync(new URL(rel, ROOT)).isDirectory() ? walk(`${rel}/`) : [rel];
    });
    const hits = walk("src/unitOperations/").filter((f) => /ejector|laval|convergingDiverging/i.test(f));
    expect(hits.sort()).toEqual(["src/unitOperations/ejector/Ejector.H", "src/unitOperations/ejector/Ejector.cpp"]);
  });
});

describe("(f) the chapter in its family, and on the page", () => {
  it("follows the Gas line in Pressure and flow", () => {
    const fam = METHOD_FAMILIES.find((f) => f.id === "pressure-and-flow")!;
    const ids = fam.steps.map((s) => s.tool);
    expect(ids.indexOf("laval-nozzle")).toBe(ids.indexOf("gas-line") + 1);
  });
  it("its Theory link has a label in the Theory Guide", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "laval-nozzle")!;
    expect(t.theory).toBe("sec:laval-nozzle");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:laval-nozzle}");
  });
  it("the order set for it: ideas, derivation, examples, problems, then the interactive part and the notes", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(LavalNozzleTool)));
    const at = (needle: string): number => {
      const i = html.indexOf(needle);
      expect(i, needle).toBeGreaterThan(-1);
      return i;
    };
    const order = ['data-figure="energy"', 'data-figure="mass"', 'data-figure="sound"', 'data-card="engine-gamma"',
      'data-handbook-section="area-velocity"', 'data-example="1"', 'data-example="2"', 'data-example="3"',
      'data-problem="1"', 'data-problem="5"', 'data-card="nozzle"', 'data-card="speeds"', 'data-figure="ejector"',
      'data-card="ejector"', 'data-card="page-vs-unit"', 'data-figure="two-stage"', 'data-card="compare"', 'data-handbook-section="practical-notes"'];
    const pos = order.map(at);
    for (let i = 1; i < pos.length; i++) expect(pos[i]!, order[i]).toBeGreaterThan(pos[i - 1]!);
    for (let n = 1; n <= 5; n++) at(`data-problem-solution="${n}"`);
    //  the default back pressure stands a shock inside the nozzle of exit Mach 2
    at('data-regime="shockInside"');
    at("data-shock");
  });
  it("the derivation of the area-velocity relation leaves no line out", () => {
    const d = LAVAL_STEPS.find((s) => s.n === 4)!.derivation!;
    expect(d.length).toBeGreaterThanOrEqual(7);
    for (const line of d) expect(line.eq, line.step).toBeTruthy();
  });
});
