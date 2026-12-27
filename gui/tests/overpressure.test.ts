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
  The overpressure EduTool (C61), held to the tree and to the published
  worked examples.

  What it holds, block by block:
    * the shelf, the kind, and the links both ways with process-safety;
    * the sizing arithmetic against API 520 Part I's own Examples 1, 2 and 5
      as the open `fluids` implementation reproduces them (the standard was
      not read; these numbers are the ones that implementation's doctests
      print), and the three constants against their own DERIVATION;
    * the fire coefficient's SI conversion against the Design Guide's 43.2;
    * the pressure ladder against the Design Guide's percentages and its
      design-pressure rule of thumb;
    * the loop witness's copied converter feeds and operating states against
      the plants' own converged/PreheatedFeed, and its shipped relieving
      pressures against this page's rule;
    * the fire witness's shipped temperature against its own T_bubble golden;
    * the overrides the page writes, applied to the real witnesses;
    * the "about four and a half times" of the registry line, recomputed from
      the loop witness's goldens;
    * the lesson text: no quotation marks, every equation parses, every
      engine citation lands on the line it names.
\*---------------------------------------------------------------------------*/


import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import {
  ACCUMULATION, API520_C0, API520_LIQUID, API520_SUBCRITICAL,
  DESIGN_GUIDE_RELIEF, FIRE_C_USC, FIRE_COMPONENT, FIRE_DEFAULT_MAWP_BARG,
  FIRE_OP, FIRE_SHIPPED_T_K, LOOP_OPERATING,
  LOOP_OPS, LOOP_PLANT, PSI_PA, P_ATM_PA, RELIEF_WITNESS_FIRE,
  RELIEF_WITNESS_LOOP, WATER_REF_DENSITY, accumulatedEnergy, criticalCoefficient,
  criticalPressureRatio, derivedCriticalConstant, derivedLiquidConstant,
  derivedSubcriticalConstant, designPressureGauge, fireCoefficientSI,
  fireHeatInput, fireOverrides, fireRunState, gasArea, governingScenario,
  liquidArea, liquidMassFlow, loopGas, loopOverrides,
  loopRelievingPressure, maxAccumulatedGauge, opComposition, preliminaryLadder,
  readPoint, recordScalar, relievingPressureAbs, subcriticalCoefficient,
  ventMassFlow, type ReliefScenario,
  RELIEF_ROWS, RELIEF_SWEEP, sizedRows,
} from "../src/ui/methods/overpressure.js";
import {
  LETDOWN_PROPS, LETDOWN_WITNESS, chokedLiquidOutletPressure, liquidRegime,
} from "../src/ui/methods/letdown.js";
import { LETDOWN_STEPS } from "../src/ui/methods/letdownLesson.js";
import {
  OVERPRESSURE_LIMITS, OVERPRESSURE_OPENING, OVERPRESSURE_SOURCES, OVERPRESSURE_STEPS,
} from "../src/ui/methods/overpressureLesson.js";
import { SAFETY_STEPS } from "../src/ui/methods/processSafetyLesson.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import { METHOD_DISCIPLINES, METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { witnessOutput } from "./witnessRead.js";
import { readCaseRecord } from "./caseRecordRead.js";

/** A raw-files view holding a component's record as the engine resolves it for a
 *  case (its own copy, else the catalogue's): a case that REFERENCES the
 *  catalogue (C413) carries no `constant/components/<c>.dat` of its own. */
const recordsOf = (caseName: string, comp: string): { [rel: string]: string } => ({
  [`constant/components/${comp}.dat`]:
    readCaseRecord(new URL(`../../tutorials/${caseName}/constant/components/${comp}.dat`, import.meta.url).pathname),
});

const tree = (rel: string): string =>
  readCaseRecord(new URL(`../../${rel}`, import.meta.url).pathname);   // C413: a case's record, else the catalogue's
const prose = (s: string): string =>
  s.replace(/\{@[a-z0-9-]+\|([^}]*)\}/g, "$1").replace(/\s+/g, " ").trim();
const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);
const PROPS = "system/propsDict";

/** A `diag <op> <key> <value>` golden row of a witness. */
function golden(caseDir: string, op: string, key: string): number {
  const m = new RegExp(`^diag\\s+${op}\\s+${key}\\s+([-+0-9.eE]+)`, "m")
    .exec(tree(`${caseDir}/expected`));
  if (!m) throw new Error(`${caseDir}: no golden ${op}.${key}`);
  return Number(m[1]);
}

/** kmol/h of one species, and a scalar, in a converged stream file. */
function convergedFlow(text: string, comp: string): number {
  const m = new RegExp(`^\\s*${comp}\\s+([-+0-9.eE]+)\\s+kmol/h;`, "m").exec(text);
  if (!m) throw new Error(`no ${comp} in a converged stream`);
  return Number(m[1]);
}
function convergedScalar(text: string, key: string, unit: string): number {
  const m = new RegExp(`^${key}\\s+([-+0-9.eE]+)\\s+${unit};`, "m").exec(text);
  if (!m) throw new Error(`no ${key} in a converged stream`);
  return Number(m[1]);
}

/** The numbers of every `key <n> [unit];` line in a dict, in file order. */
function values(text: string, key: string): number[] {
  const re = new RegExp(`^[ \\t]*${key}[ \\t]+([-+0-9.eE]+)`, "gm");
  return [...text.matchAll(re)].map((m) => Number(m[1]));
}

//  Emphasis capitals in the lesson text lowered (DEV.md 4c C277); the claims they carried are unchanged.
describe("overpressure: the shelf, the kind and the links", () => {
  it("is a live construction on the Process safety shelf", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "overpressure");
    expect(METHOD_DISCIPLINES).toContain("Process safety");
    expect(t?.discipline).toBe("Process safety");
    expect(t?.kind).toBe("construction");
    expect(t?.status).toBe("live");
  });
  it("links to process-safety and process-safety links back", () => {
    expect(tree("gui/src/ui/methods/OverpressureTool.tsx"))
      .toContain('setActiveMethodTool("process-safety")');
    expect(tree("gui/src/ui/methods/ProcessSafetyTool.tsx"))
      .toContain('setActiveMethodTool("overpressure")');
    //  ... and the process-safety page no longer calls this page "planned".
    expect(tree("gui/src/ui/methods/processSafetyLesson.ts"))
      .not.toMatch(/overpressure page planned/);
  });
  it("deep-links a Design Guide chapter that exists", () => {
    expect(tree("docs/designGuide.tex"))
      .toContain(`\\label{${DESIGN_GUIDE_RELIEF}}`);
  });
  it("names witnesses the bundled corpus carries", () => {
    for (const w of [RELIEF_WITNESS_LOOP, RELIEF_WITNESS_FIRE])
      expect(tutorialByName(w), w).toBeDefined();
  });
});

describe("overpressure: the sizing arithmetic against the published examples", () => {
  //  The values the fluids doctests print for API 520 Part I's Examples 1
  //  and 2 (critical and subcritical gas) and 5 (liquid), in mm2.
  const ex = { W_kg_h: 24270, T_K: 348, Z: 0.90, M: 51, k: 1.11, P1_kPa: 670,
    Kd: 0.975, Kb: 1, Kc: 1 };
  it("Example 1, critical gas: 3699.046 mm2", () => {
    const s = gasArea({ ...ex, P2_kPa: 101.325 });
    expect(s.regime).toBe("critical");
    expect(rel(s.A_mm2, 0.0036990460646834414e6)).toBeLessThan(1e-9);
  });
  it("Example 2, the same gas against 532 kPa: subcritical, 4248.359 mm2", () => {
    const s = gasArea({ ...ex, P2_kPa: 532 });
    expect(s.regime).toBe("subcritical");
    expect(rel(s.A_mm2, 0.004248358775943481e6)).toBeLessThan(1e-9);
  });
  it("Example 5, liquid: 3066.136 mm2", () => {
    const A = liquidArea({ Q_L_min: 6814, G: 0.9 * 999 / WATER_REF_DENSITY,
      P1_kPag: 1.1 * 1724, P2_kPag: 0.2 * 1724, Kd: 0.65, Kw: 0.97, Kc: 1, Kv: 1 });
    expect(rel(A, 0.0030661356203e6)).toBeLessThan(1e-9);
  });
  it("C(1.35) and F2(1.8, 0.7) as fluids prints them", () => {
    expect(rel(criticalCoefficient(1.35), 0.02669419967057233)).toBeLessThan(1e-12);
    expect(rel(subcriticalCoefficient(1.8, 0.7), 0.8600724121105563)).toBeLessThan(1e-12);
    //  The k -> 1 limits are continuous.
    expect(rel(criticalCoefficient(1 + 1e-7), criticalCoefficient(1))).toBeLessThan(1e-6);
    expect(rel(criticalPressureRatio(1 + 1e-7), criticalPressureRatio(1))).toBeLessThan(1e-6);
  });
  it("the three constants are unit bookkeeping: derived, they round to the published ones", () => {
    expect(rel(derivedCriticalConstant(), API520_C0)).toBeLessThan(5e-5);
    expect(derivedSubcriticalConstant().toFixed(1)).toBe(API520_SUBCRITICAL.toFixed(1));
    expect(derivedLiquidConstant().toFixed(2)).toBe(API520_LIQUID.toFixed(2));
  });
});

describe("overpressure: the fire case", () => {
  it("the published coefficients, converted, are the Design Guide's 43.2 (kW)", () => {
    expect(FIRE_C_USC).toEqual({ adequate: 21000, inadequate: 34500 });
    expect((fireCoefficientSI(true) / 1000).toFixed(1)).toBe("43.2");
    expect(prose(tree("docs/designGuide.tex"))).toContain("43.2");
    //  The lesson prints the conversions to two decimals.
    const s3 = OVERPRESSURE_STEPS.find((s) => s.n === 3)!.body;
    expect(s3).toContain(`${(fireCoefficientSI(true) / 1000).toFixed(2)} kW`);
    expect(s3).toContain(`${(fireCoefficientSI(false) / 1000).toFixed(2)} kW`);
    expect(s3).toContain("21 000");
    expect(s3).toContain("34 500");
  });
  it("heat grows as A^0.82 and the two-phase vent as 1/x", () => {
    expect(rel(fireHeatInput(2, 1, true) / fireHeatInput(1, 1, true), 2 ** 0.82)).toBeLessThan(1e-12);
    expect(rel(ventMassFlow(1e6, 4e5, 0.1), 10 * ventMassFlow(1e6, 4e5, 1))).toBeLessThan(1e-12);
  });
});

describe("overpressure: the pressure ladder", () => {
  it("allowances, with the psi floor winning at low MAWP", () => {
    expect(rel(maxAccumulatedGauge(10e5, "single"), 11e5)).toBeLessThan(1e-12);
    expect(rel(maxAccumulatedGauge(10e5, "multiple"), 11.6e5)).toBeLessThan(1e-12);
    expect(rel(maxAccumulatedGauge(10e5, "fire"), 12.1e5)).toBeLessThan(1e-12);
    expect(rel(maxAccumulatedGauge(1e5, "single"), 1e5 + 3 * PSI_PA)).toBeLessThan(1e-12);
    expect(rel(PSI_PA, 6894.757293168361)).toBeLessThan(1e-12);
  });
  it("agrees with the Design Guide's percentages and its design-pressure rule", () => {
    const g = prose(tree("docs/designGuide.tex"));
    for (const c of ["single", "multiple", "fire"] as const)
      expect(g).toContain(`+${Math.round(ACCUMULATION[c].frac * 100)}\\%`);
    expect(g).toMatch(/design P = max\(1\.1 \\\(\\times\\\) operating P, operating P \+ 1\.7 bar\)/);
    //  The two branches cross where 10 % of the operating pressure is
    //  1.7 bar, i.e. at 17 barg.
    expect(rel(designPressureGauge(20e5), 22e5)).toBeLessThan(1e-12);
    expect(rel(designPressureGauge(10e5), 11.7e5)).toBeLessThan(1e-12);
    expect(rel(designPressureGauge(17e5), 18.7e5)).toBeLessThan(1e-12);
  });
});

describe("overpressure: the loop witness against the plants", () => {
  const raw = tutorialByName(RELIEF_WITNESS_LOOP)?.files.rawFiles;
  for (const op of LOOP_OPS) {
    it(`${op}: the copied converter feed is the plant's converged PreheatedFeed`, () => {
      const conv = witnessOutput(`tutorials/${LOOP_PLANT[op]}`, "converged/PreheatedFeed");
      const flows = opComposition(raw![PROPS]!, op);
      expect(Object.keys(flows).sort()).toEqual(["Ar", "H2", "N2", "NH3"]);
      for (const [c, f] of Object.entries(flows))
        expect(rel(f, convergedFlow(conv, c))).toBeLessThan(1e-9);
      expect(convergedScalar(conv, "T", "K")).toBe(LOOP_OPERATING[op].T_K);
      expect(rel(convergedScalar(conv, "P", "Pa"), LOOP_OPERATING[op].P_Pa)).toBeLessThan(1e-12);
    });
  }
  it("ships the relieving pressures and temperatures this page computes", () => {
    const d = raw![PROPS]!;
    const P = values(d, "P"), T = values(d, "T");
    expect(P).toHaveLength(2);
    expect(rel(P[0]!, loopRelievingPressure("loop150"))).toBeLessThan(1e-9);
    expect(rel(P[1]!, loopRelievingPressure("loop50"))).toBeLessThan(1e-9);
    expect(T).toEqual([LOOP_OPERATING.loop150.T_K, LOOP_OPERATING.loop50.T_K]);
  });
  it("the override moves each operation's pressure, in order", () => {
    const d = methodCase(RELIEF_WITNESS_LOOP, loopOverrides(2e7, 7e6)).rawFiles![PROPS]!;
    expect(values(d, "P")).toEqual([2e7, 7e6]);
  });
  it("prices the feed with the records' molar masses", () => {
    const g = loopGas(raw, "loop150")!;
    expect(rel(g.F_kmol_h, 19567.4666449)).toBeLessThan(1e-9);
    expect(g.M).toBeGreaterThan(7.5);
    expect(g.M).toBeLessThan(8.5);
  });
  it("'about four and a half times': the 50 bar valve against the 150 bar one, from the goldens", () => {
    const caseDir = `tutorials/${RELIEF_WITNESS_LOOP}`;
    const area = (op: "loop150" | "loop50") => {
      const g = loopGas(raw, op)!;
      return gasArea({ W_kg_h: g.W_kg_h, T_K: golden(caseDir, op, "T"),
        Z: golden(caseDir, op, "Z"), M: g.M, k: golden(caseDir, op, "gamma"),
        P1_kPa: golden(caseDir, op, "P") / 1000, P2_kPa: P_ATM_PA / 1000,
        Kd: 0.975, Kb: 1, Kc: 1 });
    };
    const a = area("loop150"), b = area("loop50");
    expect(a.regime).toBe("critical");
    expect(b.regime).toBe("critical");
    const ratio = b.A_mm2 / a.A_mm2;
    expect(ratio).toBeGreaterThan(4.4);
    expect(ratio).toBeLessThan(4.9);
    expect(METHOD_TOOLS.find((m) => m.id === "overpressure")!.teaches)
      .toContain("about four and a half times larger");
  });
});

describe("overpressure: the fire witness", () => {
  const caseDir = `tutorials/${RELIEF_WITNESS_FIRE}`;
  const raw = tutorialByName(RELIEF_WITNESS_FIRE)?.files.rawFiles;
  it("ships the default relieving pressure, evaluated AT its own boiling temperature", () => {
    const d = raw![PROPS]!;
    expect(values(d, "P")).toEqual([relievingPressureAbs(FIRE_DEFAULT_MAWP_BARG * 1e5, "fire")]);
    expect(Math.abs(values(d, "T")[0]! - golden(caseDir, FIRE_OP, "T_bubble"))).toBeLessThan(1e-6);
    //  ... and the page's starting temperature is the same number.
    expect(FIRE_SHIPPED_T_K).toBe(values(d, "T")[0]);
  });
  it("the override writes P then T in the dict's own units", () => {
    const d = methodCase(RELIEF_WITNESS_FIRE, fireOverrides(9e5, 400)).rawFiles![PROPS]!;
    expect(values(d, "P")).toEqual([9e5]);
    expect(values(d, "T")).toEqual([400]);
  });
  it("the latent heat the page divides by is the engine's, and the vapour chokes", () => {
    const lambda = golden(caseDir, FIRE_OP, `Hvap_${FIRE_COMPONENT}`);
    const M = recordScalar(recordsOf(RELIEF_WITNESS_FIRE, FIRE_COMPONENT), FIRE_COMPONENT, "MW")!;
    expect(M).toBe(58.08);
    const W = fireHeatInput(40, 1, true) / (lambda / (M / 1000)) * 3600;
    const s = gasArea({ W_kg_h: W, T_K: golden(caseDir, FIRE_OP, "T"),
      Z: golden(caseDir, FIRE_OP, "Z"), M, k: golden(caseDir, FIRE_OP, "gamma"),
      P1_kPa: golden(caseDir, FIRE_OP, "P") / 1000, P2_kPa: P_ATM_PA / 1000,
      Kd: 0.975, Kb: 1, Kc: 1 });
    expect(s.regime).toBe("critical");
    expect(s.A_mm2).toBeGreaterThan(500);
    expect(s.A_mm2).toBeLessThan(5000);
  });
  it("the bench's two-run settle: off-state, then at state, then still", () => {
    const P1 = relievingPressureAbs(FIRE_DEFAULT_MAWP_BARG * 1e5, "fire");
    const at = (T: number, Tb: number, P = P1) =>
      ({ T, P, Z: 0.9, k: 1.1, T_bubble: Tb, Hvap: 2.5e4 });
    //  The first run at a guessed T reports the boiling temperature: not yet
    //  at state, run again there.
    expect(fireRunState(at(470, 394.109436036), 470, P1))
      .toEqual({ atState: false, nextT: 394.109436 });
    //  The second run, at it: at state, nothing more to run.
    expect(fireRunState(at(394.109436, 394.109436036), 394.109436, P1))
      .toEqual({ atState: true, nextT: null });
    //  A result for another pressure (the reader just moved the MAWP) is not
    //  drawn as the relieving state.
    expect(fireRunState(at(394.109436, 394.109436036, 8e5), 394.109436, P1).atState)
      .toBe(false);
    expect(fireRunState(null, 400, P1)).toEqual({ atState: false, nextT: null });
  });
  it("reads a propertyPoint result", () => {
    const r = { operationResults: [{ name: FIRE_OP, type: "propertyPoint",
      diagnostics: { T: 400, P: 7e5, Z: 0.9, gamma: 1.1, T_bubble: 399,
        Hvap_acetone: 25000 } }] } as never;
    expect(readPoint(r, FIRE_OP, "Hvap_acetone"))
      .toEqual({ T: 400, P: 7e5, Z: 0.9, k: 1.1, T_bubble: 399, Hvap: 25000 });
    expect(readPoint(r, "nope")).toBeNull();
  });
});

describe("overpressure: the lesson text", () => {
  const all = prose(OVERPRESSURE_STEPS.map((s) => `${s.title} ${s.body} ${s.note ?? ""}`).join(" "));
  it("quotes nothing: no quotation mark in a step, a limit or a source", () => {
    expect(all).not.toMatch(/["“”]/);
    for (const l of OVERPRESSURE_LIMITS) expect(l.body).not.toMatch(/["“”]/);
    for (const s of OVERPRESSURE_SOURCES) expect(`${s.cite} ${s.used}`).not.toMatch(/["“”]/);
  });
  it("every equation parses", () => {
    for (const s of OVERPRESSURE_STEPS) {
      if (s.formula) expect(texParses(s.formula), `step ${s.n}`).toBe(true);
      for (const d of s.derivation ?? [])
        if (d.eq) expect(texParses(d.eq), `step ${s.n} derivation`).toBe(true);
    }
  });
  it("says, for each standard it cites, that the standard was not read", () => {
    for (const id of ["api520", "api521", "asme-viii", "diers-manual", "leung-1986"])
      expect(OVERPRESSURE_SOURCES.find((s) => s.id === id)!.used).toContain("NOT READ");
  });
  it("the cited engine functions are in the files they name", () => {
    const ev = tree("src/propertyOps/PropertyEvaluator.cpp");
    expect(all).toContain("src/propertyOps/PropertyEvaluator.cpp");
    expect(ev).toContain('matchPerComp("Hvap"');
    const comp = tree("src/thermo/Component.cpp");
    expect(all).toContain("Component::Hvap_latent (src/thermo/Component.cpp)");
    expect(comp).toContain("Component::Hvap_latent");
    expect(comp).toContain("closures::watsonLatent");   // the 0.38 exponent has one home, src/thermo/DerivedClosures.H
    const th = tree("src/thermo/ThermoPackage.H");
    expect(all).toContain("ThermoPackage::latentHeat (src/thermo/ThermoPackage.H)");
    expect(th).toContain("scalar latentHeat(std::size_t i, scalar T_K, scalar P_Pa,");
    const rv = tree("src/postProcessing/sizing/ReliefScenarios.cpp");
    expect(rv).toContain("lambda += y[i] * c.tp.latentHeat(i, T, P, y);");
    expect(rv).toContain("lambda += y[i] * ci.Hvap_latent(T);");
    const pp = tree("src/propertyOps/PropertyPoint.cpp");
    expect(all).toContain("src/propertyOps/PropertyPoint.cpp");
    expect(pp).toContain("Cp_ig / (Cp_ig - constant::R)");
    expect(pp).toContain("eos().Z(");
  });
});

//  ---- DEV.md 4c C112: the external review's points 1-4, 10, 11 ------------

/** A golden row `<kind> <name> <key> <value>` of a case. */
function goldenRow(caseDir: string, kind: string, name: string, key: string): number {
  const m = new RegExp(`^${kind}\\s+${name}\\s+${key}\\s+([-+0-9.eE]+)`, "m")
    .exec(tree(`${caseDir}/expected`));
  if (!m) throw new Error(`${caseDir}: no golden ${kind} ${name} ${key}`);
  return Number(m[1]);
}
const step = (n: number) => OVERPRESSURE_STEPS.find((s) => s.n === n)!;
const stepText = (n: number) => {
  const s = step(n);
  return prose(`${s.title} ${s.body} ${s.note ?? ""} `
    + `${(s.where ?? []).map((w) => w.means).join(" ")}`);
};
const BASIC = "tutorials/plant/ammoniaPEQ03_basicDesign";

describe("overpressure (C112 point 1): the governing scenario is the largest AREA", () => {
  //  API 520's Examples 1 (gas) and 5 (liquid), the published numbers above.
  const gasEx = { W_kg_h: 24270, T_K: 348, Z: 0.90, M: 51, k: 1.11, P1_kPa: 670,
    P2_kPa: 101.325, Kd: 0.975, Kb: 1, Kc: 1 };
  const G5 = 0.9 * 999 / WATER_REF_DENSITY;
  it("a liquid fifteen times heavier than a gas needs the smaller valve", () => {
    const Ag = gasArea(gasEx).A_mm2;
    const Al = liquidArea({ Q_L_min: 6814, G: G5, P1_kPag: 1.1 * 1724,
      P2_kPag: 0.2 * 1724, Kd: 0.65, Kw: 0.97, Kc: 1, Kv: 1 });
    const Wl = liquidMassFlow(6814, G5);
    const ratio = Wl / gasEx.W_kg_h;
    expect(ratio).toBeGreaterThan(14.5);
    expect(ratio).toBeLessThan(15.5);
    expect(stepText(1)).toContain("about fifteen times");
    const g = governingScenario([
      { id: "liquid", W_kg_h: Wl, A_mm2: Al, method: "liquid" },
      { id: "gas", W_kg_h: gasEx.W_kg_h, A_mm2: Ag, method: "vapour" },
    ]);
    expect(g.byFlow).toBe("liquid");
    expect(g.byArea).toBe("gas");
  });
  it("a scenario needing a two-phase method is listed, never compared", () => {
    const s: ReliefScenario[] = [
      { id: "a", W_kg_h: 100, A_mm2: 50, method: "vapour" },
      { id: "runaway", W_kg_h: 1e6, A_mm2: 1e9, method: "twoPhase" },
      { id: "b", W_kg_h: 10, A_mm2: null, method: "liquid" },
    ];
    expect(governingScenario(s))
      .toEqual({ byArea: "a", byFlow: "runaway", unsized: ["runaway", "b"] });
    //  strictly larger, the first declared winning a tie (the engine's `A > Agov`)
    expect(governingScenario([
      { id: "x", W_kg_h: 1, A_mm2: 5, method: "vapour" },
      { id: "y", W_kg_h: 2, A_mm2: 5, method: "liquid" },
    ]).byArea).toBe("x");
  });
  it("the engine's sizer decides the same way, by the test the lesson names", () => {
    expect(stepText(1)).toContain("the test rs.A_mm2 > Agov in src/postProcessing/sizing/ReliefValveSize.cpp");
    expect(tree("src/postProcessing/sizing/ReliefValveSize.cpp"))
      .toMatch(/if \(rs\.A_mm2 > Agov\) \{ Agov = rs\.A_mm2; d\.relief\.governing = rs\.prefix; \}/);
  });
  it("on the basic design's goldens, the page's rule names the engine's governing scenario", () => {
    const exp = tree(`${BASIC}/expected`);
    const items = new Set([...exp.matchAll(/^equipment\s+(\S+\/psv)\s/gm)].map((m) => m[1]!));
    expect(items.size).toBeGreaterThanOrEqual(5);
    let disagreeWithFlow = 0;
    for (const item of items) {
      const esc = item.replace("/", "\\/");
      const rows = [...exp.matchAll(new RegExp(
        `^equipment\\s+${esc}\\s+values\\.(\\S+)_A\\s+([-+0-9.eE]+)`, "gm"))];
      const sc: ReliefScenario[] = rows.map((m) => {
        const p = m[1]!;
        const liquid = new RegExp(`^equipment\\s+${esc}\\s+values\\.${p}_rho\\s`, "m").test(exp);
        return { id: p, W_kg_h: goldenRow(BASIC, "equipment", esc, `values\\.${p}_W`),
          A_mm2: Number(m[2]), method: liquid ? "liquid" : "vapour" };
      });
      const basis = new RegExp(
        `^equipment\\s+${esc}\\s+basis\\s+\\S*largest_area_\\((\\S+?)\\)`, "m").exec(exp);
      expect(basis, item).not.toBeNull();
      const g = governingScenario(sc);
      expect(g.byArea, item).toBe(basis![1]);
      expect(rel(Math.max(...sc.map((s) => s.A_mm2!)),
        goldenRow(BASIC, "equipment", esc, "values\\.A_relief"))).toBeLessThan(1e-9);
      if (g.byArea !== g.byFlow) disagreeWithFlow++;
    }
    //  On this case the two rules happen to agree on every valve; what
    //  separates them is the mass a square millimetre passes, which on
    //  LetdownHP's one valve is about ten times larger for the liquid.
    expect(disagreeWithFlow).toBe(0);
    const flux = (p: string) => goldenRow(BASIC, "equipment", "LetdownHP\\/psv", `values\\.${p}_W`)
      / goldenRow(BASIC, "equipment", "LetdownHP\\/psv", `values\\.${p}_A`);
    expect(flux("blocked_LetdownLiquid") / flux("blocked_LetdownGas")).toBeGreaterThan(8);
  });
  it("the page and the registry say AREA, not the largest flow", () => {
    expect(step(1).formula).not.toMatch(/W_\\mathrm\{relief\} = \\max_s W_s/);
    expect(step(1).formula).toMatch(/A_\\mathrm\{relief\} = \\max_s A_s/);
    expect(METHOD_TOOLS.find((m) => m.id === "overpressure")!.teaches)
      .toContain("largest required relief area");
  });
});

describe("overpressure (C112 point 2): operating, design, MAWP and set are four quantities", () => {
  it("the heuristic gives a preliminary design pressure; the MAWP is an assumption on it", () => {
    const l = preliminaryLadder(10e5);
    expect(l.design).toBe(designPressureGauge(10e5));
    expect(l.mawp).toBe(l.design);
    expect(l.set).toBe(l.mawp);
    const l2 = preliminaryLadder(10e5, 1.2);
    expect(rel(l2.mawp, 1.2 * l2.design)).toBeLessThan(1e-15);
    expect(() => preliminaryLadder(10e5, 0.95)).toThrow(/below the design pressure/);
  });
  it("MAWP = design pressure is the conservative assumption for a gas valve", () => {
    const opG = LOOP_OPERATING.loop50.P_Pa - P_ATM_PA;
    const area = (ratio: number) => gasArea({ W_kg_h: 1e5, T_K: 600, Z: 1.02, M: 8,
      k: 1.4, P1_kPa: relievingPressureAbs(preliminaryLadder(opG, ratio).mawp, "single") / 1000,
      P2_kPa: 101.325, Kd: 0.975, Kb: 1, Kc: 1 }).A_mm2;
    expect(area(1)).toBeGreaterThan(area(1.1));
  });
  it("the loop's shipped relieving pressures are unchanged: only the WORDS moved", () => {
    for (const op of LOOP_OPS) {
      const opG = LOOP_OPERATING[op].P_Pa - P_ATM_PA;
      expect(loopRelievingPressure(op))
        .toBe(relievingPressureAbs(designPressureGauge(opG), "single"));
    }
  });
  it("step 6 keeps them apart and certifies nothing", () => {
    const t = stepText(6);
    expect(t).toMatch(/preliminary design pressure and nothing more/i);
    expect(t).toMatch(/No rule of thumb gives a MAWP/);
    expect(t).toMatch(/assume a MAWP/i);
    expect(t).not.toMatch(/used on the loop below, is the larger of 10 %/);
    expect(tree("src/postProcessing/sizing/VesselMechanics.H"))
      .toMatch(/t_wall = P_g D \/ \(2 sigma_allow E - 1\.2 P_g\)/);
    expect(t).toContain("src/postProcessing/sizing/VesselMechanics.H");
    expect(OVERPRESSURE_SOURCES.find((s) => s.id === "design-guide")!.used)
      .toMatch(/preliminary design pressure.*assumed, never derived/i);
    const tool = tree("gui/src/ui/methods/OverpressureTool.tsx");
    expect(tool).not.toContain("MAWP (rule of thumb)");
    //  Emphasis capital lowered (DEV.md 4c C277); the label still says assumed.
  expect(tool).toContain("MAWP — assumed");
  });
});

describe("overpressure (C112 point 3): a liquid chokes at the vena contracta, as the letdown page says", () => {
  const P1 = goldenRow(`tutorials/${LETDOWN_WITNESS}`, "kpi", "ValveLP", "P_in");
  const Pv = goldenRow(`tutorials/${LETDOWN_PROPS}`, "diag", "liquidLP", "Psat_NH3");
  const Pc = recordScalar(recordsOf(LETDOWN_PROPS, "NH3"), "NH3", "Pc")! * 1e5;
  it("vapour forms at the vena contracta with the outlet above the vapour pressure", () => {
    expect(5e5).toBeGreaterThan(Pv);
    expect(liquidRegime(P1, 5e5, Pv, 0.9)).toBe("cavitation");
  });
  it("the flow chokes with the outlet still above the vapour pressure: 5.39 against 2.124 bar", () => {
    const P2ch = chokedLiquidOutletPressure(P1, Pv, Pc, 0.9);
    expect(P2ch).toBeGreaterThan(Pv);
    //  The overpressure page names the pointer and types neither number;
    //  the letdown page states them.
    expect(stepText(10)).not.toContain(`${(P2ch / 1e5).toFixed(2)} bar`);
    const ld = prose(LETDOWN_STEPS.find((s) => s.n === 10)!.body);
    expect(ld).toContain((P2ch / 1e5).toFixed(2));
    expect(ld).toContain((Pv / 1e5).toFixed(3));
  });
  it("step 10 no longer says a liquid does not choke, and names the four cases", () => {
    const t = stepText(10);
    expect(t).not.toMatch(/A liquid does not choke/);
    for (const w of ["single-phase liquid", "cavitation with recovery", "flashing",
      "choked liquid flow"])
      expect(t.toLowerCase()).toContain(w);
    expect(t).toMatch(/not universal/);
    expect(step(10).formula).toMatch(/P_\\mathrm\{vc\} > P_v/);
  });
  it("the engine finding is cited by the functions it names", () => {
    const text = stepText(10);
    const src = tree("src/postProcessing/sizing/ReliefScenarios.cpp");
    expect(text).toContain("reliefMath::liquidArea in src/postProcessing/sizing/ReliefScenarios.cpp");
    expect(src).toContain("reliefMath::liquidArea");
    expect(text).toContain("flashingOf in the same file");
    expect(src).toContain("Flashing flashingOf(");
    expect(src).toContain("TWO-PHASE");
  });
  it("the governing liquid of LetdownHP is a lower bound on its golden, StorageFlash's is not", () => {
    const exp = tree(`${BASIC}/expected`);
    expect(exp).toMatch(/LetdownHP\/psv\s+basis\s+\S*LOWER_BOUND\S*\(blocked_LetdownLiquid\)/);
    expect(exp).not.toMatch(/StorageFlash\/psv\s+basis\s+\S*LOWER_BOUND/);
  });
  it("section 4's numbers are the column witness's goldens (C645)", () => {
    const COL = "tutorials/steady/distillation/column17b_relief_scenarios";
    const g = (k: string) => goldenRow(COL, "equipment", "column17\\/psv_shell", `values\\.${k}`);
    const t = stepText(4);
    expect(t).toContain(`${Math.round(g("cooling_W")).toString().replace(/(\d)(\d{3})$/, "$1 $2")} kg/h`);
    expect(t).toContain(`${Math.round(g("cooling_W_overhead")).toString().replace(/(\d)(\d{3})$/, "$1 $2")} kg/h`);
    expect(t).toContain(`${Math.round(g("cooling_A"))} mm2`);
    expect(t).toContain(`${Math.round(Math.max(g("blocked_bottoms_A"), g("blocked_distillate_A")))} mm2`);
    expect(t).toContain(`${g("cooling_T_utility").toFixed(1)} K`);
    expect(t).toContain(`${g("cooling_T_bottoms").toFixed(1)} K`);
    expect(g("P_set_gauge")).toBe(2);
  });
  it("the basic design's liquid scenarios come from drums at or above the sizer's back pressure", () => {
    for (const drum of ["Separator", "LetdownHP", "StorageFlash"]) {
      const dict = tree(`${BASIC}/${drum}/system/flowsheetDict`);
      expect(dict).toMatch(/type\s+isothermalFlash;/);
      const op = /operation\s*\{[^}]*\bP\s+([0-9.eE+-]+)\s+bar;/.exec(dict);
      expect(goldenRow(BASIC, "equipment", `${drum}\\/psv`, "values\\.P_back_gauge")).toBe(0);
      expect(Number(op![1]) * 1e5).toBeGreaterThanOrEqual(P_ATM_PA - 1);
    }
    //  ... and two of the governing areas are those liquids.
    const exp = tree(`${BASIC}/expected`);
    expect(exp).toMatch(/LetdownHP\/psv\s+basis\s+\S*largest_area_\(blocked_LetdownLiquid\)/);
    expect(exp).toMatch(/StorageFlash\/psv\s+basis\s+\S*largest_area_\(blocked_ProductNH3\)/);
  });
});

describe("overpressure (C112 point 4): an accumulated ENERGY is not a released POWER", () => {
  it("the accumulation fixes joules, linear in X_ac", () => {
    expect(rel(accumulatedEnergy(0.5, 100, 2e5), 1e7)).toBeLessThan(1e-15);
    expect(rel(accumulatedEnergy(0.2, 100, 2e5) / accumulatedEnergy(0.1, 100, 2e5), 2))
      .toBeLessThan(1e-15);
  });
  it("the same energy released at two rates: one integral, two peaks, two vents", () => {
    const E = accumulatedEnergy(0.3, 1000, 1.5e5);
    const peak = (k: number) => {
      //  a first-order release Q(t) = E k exp(-k t), integrated by trapezoids
      const n = 20000, h = 40 / k / n;
      let I = 0;
      for (let i = 0; i < n; i++)
        I += 0.5 * h * E * k * (Math.exp(-k * i * h) + Math.exp(-k * (i + 1) * h));
      expect(rel(I, E)).toBeLessThan(1e-3);
      return E * k;
    };
    const slow = peak(1e-3), fast = peak(1e-2);
    expect(rel(fast / slow, 10)).toBeLessThan(1e-12);
    expect(rel(ventMassFlow(fast, 4e5, 0.1) / ventMassFlow(slow, 4e5, 0.1), 10))
      .toBeLessThan(1e-12);
  });
  it("steps 13 and 14 say so, and drop the proportionality", () => {
    expect(step(14).formula).not.toMatch(/\\propto/);
    expect(step(14).formula).toMatch(/E_\\mathrm\{ac\}.*\\int \\dot Q_\\mathrm\{r\}/);
    const t14 = stepText(14);
    expect(t14).toMatch(/energy, in joules/i);
    expect(t14).toMatch(/power, in watts/i);
    expect(t14).toMatch(/peak power cannot be read off the accumulation/);
    const t13 = stepText(13);
    expect(t13).toMatch(/not DIERS sizing/);
    expect(t13).toMatch(/enthalpy out/i);
    expect(t13).toMatch(/flashes/i);
    expect(step(13).where!.find((w) => w.sym === "\\dot Q_\\mathrm{r}")!.means).toMatch(/power/i);
  });
  it("the accumulation means what the Process-safety page says it means", () => {
    const ours = step(14).where!.find((w) => w.sym === "X_\\mathrm{ac}")!.means;
    const theirs = SAFETY_STEPS.find((s) => s.n === 5)!.where!
      .find((w) => w.sym === "X_\\mathrm{ac}")!.means;
    const core = "of all the limiting reactant the batch will receive";
    expect(prose(theirs)).toContain(core);
    //  a term may carry a concept link, {@id|words}: the reader sees the words
    expect(prose(ours.replace(/\{@[^|}]+\|([^}]+)\}/g, "$1"))).toContain(core);
    //  ... and the classes are read as that page reads them.
    expect(stepText(14))
      .toMatch(/provided the condenser or vent it relies on is designed for that duty/);
  });
});

describe("overpressure (C112 points 10, 11): disposal, and the compressor's flow", () => {
  it("the disposal inequality is necessary, not sufficient", () => {
    expect(step(12).formula).toMatch(/necessary, not sufficient/);
    const t = stepText(12);
    expect(t).toMatch(/necessary, and nowhere near sufficient/i);
    for (const w of ["knock-out drum", "flare", "scrubber", "back pressure"])
      expect(t).toContain(w);
  });
  it("the blocked-outlet compressor's nominal flow is a declared hypothesis", () => {
    const t = stepText(2);
    expect(t).toMatch(/declared hypothesis/i);
    expect(t).toMatch(/nominal flow/i);
    for (const w of ["curve", "antisurge", "trips", "topology"]) expect(t).toContain(w);
    expect(tree("gui/src/ui/methods/OverpressureTool.tsx"))
      .toContain("declared hypothesis: the compressor&apos;s nominal flow");
  });
});

describe("overpressure: the handbook chapter", () => {
  const tool = tree("gui/src/ui/methods/OverpressureTool.tsx");
  const lesson = tree("gui/src/ui/methods/overpressureLesson.ts");
  it("Example 7 keeps the claims its prose makes about the recorded rows", () => {
    for (const v of ["column17/psv_shell", "hx/psv_tube", "hx/psv_shell", "FuelDrum/psv"]) {
      const rows = sizedRows(v);
      expect(rows[0]!.status, v).toBe("GOVERNS");
      expect(rows.slice(1).every((r) => r.status === "sized"), v).toBe(true);
    }
    expect(RELIEF_ROWS.filter((r) => r.A !== undefined)).toHaveLength(8);
    const at = (v: string, c: string) => sizedRows(v).find((r) => r.cause === c)!;
    const rup = at("hx/psv_tube", "tubeRupture"), gas = at("hx/psv_tube", "blockedOutlet");
    expect(rup.W! / gas.W!).toBeGreaterThan(6);
    expect(rup.A! / gas.A!).toBeLessThan(0.34);
    //  Bernoulli by hand: two ends of a 16 mm tube, water of 996.6 kg/m3.
    const dP = (4.31325 - rup.P1!) * 1e5;
    expect(rup.W! / (0.61 * 2 * Math.PI / 4 * 0.016 ** 2 * Math.sqrt(2 * 996.646 * dP) * 3600)).toBeCloseTo(1, 3);
    expect(at("hx/psv_shell", "thermalExpansion").A!).toBeLessThan(0.4);
    expect(at("FuelDrum/psv", "controlValveFailure").W! / at("FuelDrum/psv", "blockedOutlet").W!).toBeGreaterThan(2);
    for (let i = 1; i < RELIEF_SWEEP.length; ++i) {
      expect(RELIEF_SWEEP[i]!.W).toBeGreaterThan(RELIEF_SWEEP[i - 1]!.W);
      expect(RELIEF_SWEEP[i]!.A).toBeLessThan(RELIEF_SWEEP[i - 1]!.A);
    }
    for (const r of RELIEF_SWEEP) expect(r.bottomsT).toBeGreaterThan(r.steamT);
    const lo = RELIEF_SWEEP[0]!, hi = RELIEF_SWEEP.at(-1)!;
    expect(hi.W / lo.W).toBeCloseTo(1.2, 1);
    expect(hi.A / lo.A).toBeLessThan(1 / 3);
  });
  it("is a handbook chapter with seven worked examples, numbered in page order", () => {
    expect(tool).toContain('form: "handbook"');
    const heads = [...tool.matchAll(/<Example n=\{(\d+)\}/g)].map((m) => Number(m[1]));
    expect(heads).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(tool).not.toMatch(/gate\(|data-waits-for-prediction|lead:/);
  });
  it("addresses nobody: no second person, no coaching imperative in the user-visible text", () => {
    //  string literals and JSX text only; code comments are not user-visible
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const src of [strip(tool), strip(lesson)]) {
      expect(src).not.toMatch(/\b[Yy]ou(r|rs|rself)?\b/);
      expect(src).not.toMatch(/\b(Try|Notice|Watch|Imagine|Raise|Choose)\b/);
    }
    //  the bench frame and the page as actor are gone from the prose
    expect(strip(lesson)).not.toMatch(/\bbench(es)?\b|\bthis page\b|\bthe page\b/);
  });
  it("the opening paragraph carries the three results and the source caveat", () => {
    expect(OVERPRESSURE_OPENING).toContain("largest");
    expect(OVERPRESSURE_OPENING).toMatch(/not read/);
    expect(OVERPRESSURE_OPENING).toContain("P_1");
  });
  it("the limits are titled by noun phrases", () => {
    for (const l of OVERPRESSURE_LIMITS) expect(l.title, l.id).not.toMatch(/\b(is|are|does|do|not|no)\b/i);
  });
});
