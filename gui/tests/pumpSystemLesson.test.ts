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
  The chapter "Centrifugal pump in its system" (C535, the handbook form).
  Its arithmetic claims are RECOMPUTED from the witness case's own sweep CSV
  and from the committed goldens of the two cases it runs; its statements
  about the engine are checked against the SOURCE they were read in, so the
  day the engine changes, the sentence fails here.
\*---------------------------------------------------------------------------*/

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { applyScalarOverride } from "../src/case/methodRun.js";
import {
  DEFAULT_PUMP_KNOBS, findOperatingPoint, findPumpSystemSweep,
} from "../src/ui/methods/PumpSystemTool.js";
import {
  PUMP_LIMITS, PUMP_OPENING, PUMP_QUIZ, PUMP_STEPS,
} from "../src/ui/methods/pumpSystemLesson.js";
import { LINE_STEPS } from "../src/ui/methods/flowInALineLesson.js";
import { witnessOutput } from "./witnessRead.js";
import { readCaseRecord } from "./caseRecordRead.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const WITNESS = join(REPO, "tutorials", "steady", "hydraulics",
  "pumpSystem01_operating_point");

const SRC = readFileSync(
  join(HERE, "../src/ui/methods/PumpSystemTool.tsx"), "utf-8");

/** Prose is wrapped in the source; assert against it with its line breaks
 *  normalised, never against one particular wrapping. */
const prose = (s: string): string => s.replace(/\s+/g, " ");

// ---- The witness's own engine output, generated for this run ---------------
//  `sweep_pumpSystem.csv` is a RUN OUTPUT (gitignored, never committed): the
//  vitest globalSetup generates it from this tree's native choupoSolve, and
//  `witnessOutput()` refuses by name, with the remedy, when it could not
//  (tests/witnessOutputs.ts).  Read LAZILY, inside the tests that need it, so
//  a refusal fails those tests by name and the source-honesty tests below
//  still run.  It used to be read at module load, straight off disk, so a
//  fresh clone lost the whole file to a bare ENOENT.

let sweepMemo: NonNullable<ReturnType<typeof findPumpSystemSweep>> | undefined;
const sweepOf = () => sweepMemo ??= findPumpSystemSweep({
  "sweep_pumpSystem.csv": witnessOutput(
    "tutorials/steady/hydraulics/pumpSystem01_operating_point",
    "sweep_pumpSystem.csv"),
})!;
const col = (name: string): number[] => sweepOf().columns[name]!;

/** Least-squares slope of ln(y) against ln(x) — the exponent of a power law,
 *  measured over the whole swept window rather than from its two ends. */
function logLogSlope(x: number[], y: number[]): number {
  const lx = x.map(Math.log), ly = y.map(Math.log);
  const mx = lx.reduce((a, b) => a + b, 0) / lx.length;
  const my = ly.reduce((a, b) => a + b, 0) / ly.length;
  let num = 0, den = 0;
  for (let i = 0; i < lx.length; ++i) {
    num += (lx[i]! - mx) * (ly[i]! - my);
    den += (lx[i]! - mx) ** 2;
  }
  return num / den;
}

// ---- The lesson runs end to end --------------------------------------------

/** A golden row `kind unit key value tol` of a case's committed `expected`. */
function golden(caseDir: string, kind: string, unit: string, key: string): string {
  const text = readFileSync(join(REPO, caseDir, "expected"), "utf-8");
  const re = new RegExp(`^${kind}\\s+${unit}\\s+${key}\\s+(\\S+)`, "m");
  const m = re.exec(text);
  if (!m) throw new Error(`no golden row ${kind} ${unit} ${key} in ${caseDir}`);
  return m[1]!;
}

// ---- The chapter's contents --------------------------------------------------

describe("the chapter is a handbook chapter", () => {
  it("has one section per quantity or method, titled by it", () => {
    expect(PUMP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(PUMP_STEPS.map((s) => s.title)).toEqual([
      "Pump and system characteristics",
      "System curve",
      "Friction factor and fittings",
      "Pump characteristic: head, efficiency and power",
      "Operating point",
      "Net positive suction head",
      "Flow control: throttling and speed",
    ]);
    for (const s of PUMP_STEPS) {
      expect(s.body.length).toBeGreaterThan(120);
      expect(s.formula, `section ${s.n} states its relation`).toBeDefined();
      expect(s.where!.length).toBeGreaterThan(0);
    }
  });

  it("the opening paragraph is the summary: the relation, the head, the run", () => {
    expect(PUMP_OPENING).toContain("operating point");
    expect(PUMP_OPENING).toContain("\\rho g\\,\\Delta z");
    expect(PUMP_OPENING).toContain("H = \\Delta p/(\\rho g)");
    expect(PUMP_OPENING).toContain("net positive suction head");
    expect(PUMP_OPENING).toContain("engine run");
  });

  it("addresses nobody and coaches nobody", () => {
    const strings: string[] = [PUMP_OPENING];
    for (const s of PUMP_STEPS) {
      strings.push(s.title, s.body, s.note ?? "");
      for (const w of s.where ?? []) strings.push(w.means);
    }
    for (const l of PUMP_LIMITS) strings.push(l.title, l.body);
    for (const q of PUMP_QUIZ) strings.push(q.q, q.feedback, ...q.options);
    for (const t of strings) {
      expect(t).not.toMatch(/\b(you|your|you'll)\b/i);
      expect(t).not.toMatch(/misconception|by the end|in ten minutes|you predict/i);
      expect(t).not.toMatch(/\(step \d\)/);
    }
    for (const t of [/\byour\b/, /\byou\b/, /data-waits-for-prediction/, /\bgate\(/, /\blead[,:]/])
      expect(SRC.slice(SRC.indexOf("export function PumpSystemTool"))).not.toMatch(t);
  });

  it("states the system curve as the pipe unit sums it", () => {
    const s2 = PUMP_STEPS.find((s) => s.n === 2)!;
    expect(s2.formula).toContain(String.raw`f\,\frac{L}{D}\,\frac{\rho v^2}{2} + \sum K\,\frac{\rho v^2}{2} + \rho\, g\, \Delta z`);
    //  The three differences from the textbook balance are named.
    expect(prose(s2.note!)).toContain("(p_2 - p_1)");
    expect(prose(s2.note!)).toContain("velocity head between the two ends");
    expect(prose(s2.note!)).toContain("the pipe unit holds the temperature");
  });

  it("states the pump relation on both of the engine's paths", () => {
    const s4 = PUMP_STEPS.find((s) => s.n === 4)!;
    expect(s4.formula).toContain(String.raw`\Delta p_\mathrm{pump} &= \frac{\eta\, W}{Q}`);
    expect(s4.formula).toContain(String.raw`\rho\, g\, H(Q)`);
    expect(prose(s4.body)).toContain("measured on a test stand");
    expect(prose(s4.note!)).toContain("no shut-off head");
    expect(prose(s4.note!)).toContain("no best-efficiency point");
    expect(prose(s4.note!)).toContain("no correction for speed, impeller trim or viscosity");
  });

  it("states the affinity laws as the textbook's, evaluated nowhere", () => {
    const s7 = PUMP_STEPS.find((s) => s.n === 7)!;
    expect(s7.formula).toContain(String.raw`\frac{Q_2}{Q_1} &= \frac{N_2}{N_1}`);
    expect(s7.formula).toContain(String.raw`\left(\frac{N_2}{N_1}\right)^{3}`);
    expect(prose(s7.note!)).toContain("stated here and evaluated nowhere on this page");
    expect(prose(s7.note!)).toContain("only when the system curve passes through the origin");
  });

  it("keeps the four problems by id, each pointing at a section that exists", () => {
    expect(PUMP_QUIZ.map((q) => q.id)).toEqual(["who-sets-flow", "system-curve", "throttle", "npsh"]);
    const ns = new Set(PUMP_STEPS.map((s) => s.n));
    for (const q of PUMP_QUIZ) {
      for (const n of q.steps) expect(ns.has(n)).toBe(true);
      expect(q.correct).toBeLessThan(q.options.length);
    }
  });
});

// ---- The claims, recomputed from the run the figure draws --------------------

describe("the claims are true of the run the page draws", () => {
  it("the pump curve really does fall, and the system curve really does rise", () => {
    const sweep = sweepOf();
    for (let i = 1; i < sweep.F.length; ++i) {
      expect(sweep.pumpDP[i]!).toBeLessThan(sweep.pumpDP[i - 1]!);
      expect(sweep.systemDP[i]!).toBeGreaterThan(sweep.systemDP[i - 1]!);
    }
  });

  it("the Operating point section claims one crossing for monotonic curves only", () => {
    const s5 = PUMP_STEPS.find((s) => s.n === 5)!;
    expect(prose(s5.body)).toContain("intersect once at most");
    expect(prose(s5.body)).toContain("can give two intersections");
    expect(prose(s5.body)).toContain("stable when the system curve is the steeper");
    expect(prose(s5.note!)).toContain("The engine does not solve this equation");
    expect(prose(s5.note!)).toContain("never extrapolated");
  });

  it("a strictly falling pump curve and a strictly rising system cross at most once", () => {
    //  The argument the Operating point section gives, checked as arithmetic:
    //  the difference of a falling and a rising function falls, so it
    //  changes sign at most once.  The model's curve is eta W/Q, which falls
    //  for EVERY positive eta and W -- it cannot droop.
    const Q = Array.from({ length: 200 }, (_, i) => 0.001 + i * 0.0005);
    for (const [eta, W] of [[0.5, 1e3], [0.8, 5e4], [0.3, 2e5]] as const) {
      const pump = Q.map((q) => (eta * W) / q);
      for (let i = 1; i < Q.length; ++i) expect(pump[i]!).toBeLessThan(pump[i - 1]!);
      for (const [s0, k] of [[1e4, 1e9], [5e5, 1e8], [0, 4e9]] as const) {
        const sys = Q.map((q) => s0 + k * q * q);
        let changes = 0;
        for (let i = 1; i < Q.length; ++i)
          if ((pump[i - 1]! - sys[i - 1]!) * (pump[i]! - sys[i]!) < 0) ++changes;
        expect(changes).toBeLessThanOrEqual(1);
      }
    }
  });

  it("a DROOPING pump curve can cross a flat system curve twice, and the first crossing is unstable", () => {
    //  The counter-example the Operating point section names: H(Q) = H0 + a Q - b Q^2 rises from
    //  shut-off, peaks, then falls; a nearly flat system curve above H0
    //  meets it twice.  The tool's own finder returns ONE of the two, which
    //  is why the page may not call a single crossing general.
    const Q = Array.from({ length: 401 }, (_, i) => i * 0.003);        // 0..1.2, no node on a root
    const pump = Q.map((q) => 40 + 20 * q - 30 * q * q);              // peak at Q = 1/3
    const sys = Q.map((q) => 42 + 2 * q * q);                          // static-dominated
    const crossings: number[] = [];
    for (let i = 1; i < Q.length; ++i) {
      const a = pump[i - 1]! - sys[i - 1]!, b = pump[i]! - sys[i]!;
      if (a * b < 0) crossings.push(Q[i - 1]! + (a / (a - b)) * (Q[i]! - Q[i - 1]!));
    }
    expect(crossings).toHaveLength(2);
    const op = findOperatingPoint(Q, pump, sys)!;
    expect(op.F).toBeCloseTo(crossings[0]!, 6);                       // only the first
    //  Stability: a point is stable when the system's slope exceeds the
    //  pump's.  At the first crossing the pump curve is still climbing faster
    //  than the system's, so it is NOT; at the second it is.
    const slopePump = (q: number) => 20 - 60 * q;
    const slopeSys = (q: number) => 4 * q;
    expect(slopeSys(crossings[0]!)).toBeLessThan(slopePump(crossings[0]!));
    expect(slopeSys(crossings[1]!)).toBeGreaterThan(slopePump(crossings[1]!));
  });

  it("they cross EXACTLY once inside the swept window", () => {
    //  The figure shows one intersection.  One sign change, and the tool's own
    //  bracket sits inside the window rather than at an end.
    const sweep = sweepOf();
    let changes = 0;
    for (let i = 1; i < sweep.F.length; ++i) {
      const a = sweep.pumpDP[i - 1]! - sweep.systemDP[i - 1]!;
      const b = sweep.pumpDP[i]! - sweep.systemDP[i]!;
      if (a * b < 0) ++changes;
    }
    expect(changes).toBe(1);
    const op = findOperatingPoint(sweep.F, sweep.pumpDP, sweep.systemDP)!;
    expect(op.F).toBeGreaterThan(sweep.F[0]!);
    expect(op.F).toBeLessThan(sweep.F[sweep.F.length - 1]!);
  });

  it("the static head does NOT change with flow, and the demand does", () => {
    const elev = col("P1.dP_elevation");
    const spread = (Math.max(...elev) - Math.min(...elev)) / Math.min(...elev);
    //  Not exactly zero, and the page does not claim zero: the pumped liquid's
    //  temperature (hence density) shifts a little across the sweep.  What the
    //  page claims is that it is flat in FLOW, and 2e-5 against a demand that
    //  grows six-fold is that claim measured.
    expect(spread).toBeLessThan(1e-4);
    const demand = sweepOf().systemDP;
    //  The BAND, not the claim, moved on 2026-08-29: the liquid-density fix
    //  (the record's own Vliq anchoring Rackett) raised rho from 877 to
    //  ~997 kg/m3, which grows the static term and shrinks the velocity at
    //  the same mass flow -- so the demand ratio fell from ~6.4 to ~5.5.
    //  The claim under test (static flat, demand grows severalfold) is
    //  untouched; a band hand-picked around the WRONG density was the only
    //  casualty.
    expect(demand[demand.length - 1]! / demand[0]!).toBeGreaterThan(4);
  });

  it("friction grows ROUGHLY as the square — and the 'roughly' is real", () => {
    //  The Friction factor section says the exponent is somewhat below 2,
    //  because f falls as Re rises.  Measured over the whole window: the
    //  exponent is below 2 and not far below it.
    const n = logLogSlope(sweepOf().F, col("P1.dP_friction"));
    expect(n).toBeLessThan(2);
    expect(n).toBeGreaterThan(1.8);
    //  And the mechanism the step names: Reynolds really does rise with flow
    //  across this window, which is what moves f at all.
    const re = col("P1.reynolds");
    expect(re[re.length - 1]!).toBeGreaterThan(re[0]!);
  });

  it("the pump column IS the constant-power hyperbola the step prints", () => {
    //  Δp = η·W_shaft/Q with Q = F·v_molar, so Δp·F is a constant — recomputed
    //  from the case's OWN declared eta and W_shaft and the liquid molar volume
    //  the pump itself used, not from a number remembered off the plot.  Since
    //  the C378 pilot the pump's density is the property kernel's (pure water
    //  by IAPWS-95, with pressure), no longer the record's Vliq: the pump
    //  publishes it through its head, rho = dp / (head·g), and v = M/rho.
    const mw = Number(
      /^\s*MW\s+([0-9.eE+-]+)\s*;/m.exec(
        readCaseRecord(join(WITNESS, "constant/components/water.dat")),
      )![1]);
    const rho = col("pump01.dP")[0]! / (col("pump01.head_m")[0]! * 9.80665);
    expect(rho).toBeGreaterThan(997.0);
    expect(rho).toBeLessThan(997.3);
    const vliq = (mw / 1000) / rho;
    // W_shaft is declared in kW and F in kmol/s; Q = F·1000·v  [m3/s].
    const predicted = (DEFAULT_PUMP_KNOBS.eta * DEFAULT_PUMP_KNOBS.W_shaft * 1000)
      / (1000 * vliq);
    const sweep = sweepOf();
    for (let i = 0; i < sweep.F.length; ++i)
      expect(sweep.pumpDP[i]! * sweep.F[i]!).toBeCloseTo(predicted, -1);
  });
});

// ---- The honest half, checked against the engine source --------------------

// ---- The statements about the engine, checked against its source -------------

describe("the engine is as the chapter states it", () => {
  const pumpCpp = readFileSync(join(REPO, "src/unitOperations/rotating/Pump.cpp"), "utf-8");
  const selH = readFileSync(join(REPO, "src/unitOperations/rotating/PumpSelection.H"), "utf-8");
  const pipeCpp = readFileSync(join(REPO, "src/unitOperations/hydraulics/Pipe.cpp"), "utf-8");
  const fricCpp = readFileSync(
    join(REPO, "src/unitOperations/hydraulics/friction/FrictionFactorCorrelation.cpp"), "utf-8");
  const CURVE_CASE = "tutorials/steady/rotating/pump04_manufacturer_curve";

  it("keeps every limit, each with a body that says something", () => {
    const ids = PUMP_LIMITS.map((l) => l.id);
    for (const id of [
      "not-a-manufacturer-curve", "illustrative-curve", "no-npsh", "constant-efficiency",
      "no-affinity-laws", "static-head-is-elevation-only", "no-valve-knob",
      "fixed-sweep-window", "steady-incompressible-liquid",
    ]) expect(ids, `limit ${id} went missing`).toContain(id);
    expect(new Set(ids).size).toBe(PUMP_LIMITS.length);
    for (const l of PUMP_LIMITS) expect(l.body.length).toBeGreaterThan(80);
  });

  it("NPSH lives in the pump unit and nowhere else: no pipe computes a suction line", () => {
    //  The NPSH section says the suction-line loss is a declared number and
    //  that the typed-efficiency pump reports no NPSH.  The day another unit
    //  forms an NPSH, this fails and the section is rewritten.
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir)) {
        const p = join(dir, e);
        if (statSync(p).isDirectory()) { walk(p); continue; }
        if (!/\.(H|cpp)$/.test(e)) continue;
        if (/rotating\/Pump(Selection)?\.(H|cpp)$/.test(p)) continue;
        //  The CODE: a comment that names the pump as a reader (PureSaturation.H) forms no NPSH.
        const code = readFileSync(p, "utf-8").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
        if (/NPSH|cavitat/i.test(code)) hits.push(p);
      }
    };
    walk(join(REPO, "src"));
    expect(hits, "an NPSH surface appeared outside the pump: rewrite the NPSH section").toEqual([]);
    //  ... and inside the pump it is formed only with a selection or a curve.
    expect(pumpCpp).toContain("if (hasSel || hasCurve)");
  });

  it("the NPSH available is the relation of the section, with its declared suction terms", () => {
    expect(selH).toContain("NPSHA = (p_e,abs - p_v)/(rho g) + z_e + c_e^2/(2 g) - H_v,s");
    expect(pumpCpp).toContain("pumpSelection::npshAvailable(P_in, p_v, rho, z_e, c_e, Hv_s)");
    expect(pumpCpp).toContain('lookupScalarOrDefault("staticHead", 0.0)');
    expect(pumpCpp).toContain('lookupScalarOrDefault("inletVelocity", 0.0)');
    expect(pumpCpp).toContain('lookupScalarOrDefault("lineLoss", 0.0)');
    //  Raoult's bubble pressure.
    expect(pumpCpp).toContain("p_v += x[i] * saturationPressureOrCurve(thermo, i, T_in)");
    expect(prose(PUMP_STEPS.find((s) => s.title === "Net positive suction head")!.where!
      .find((w) => w.sym === "p^\\mathrm{sat}_i")!.means)).toContain("one saturation relation");
    //  The minimum of the section.
    expect(selH).toContain("NPSHA >= max(1.25 NPSH3, NPSH3 + 0.6 m)");
    const s6 = PUMP_STEPS.find((s) => s.n === 6)!;
    expect(s6.formula).toContain(String.raw`\max\left(1.25\,\mathrm{NPSH}_3,\ \mathrm{NPSH}_3 + 0.6\ \text{m}\right)`);
  });

  it("Example 6's arithmetic reproduces the golden of the curve case", () => {
    //  The page forms rho from the engine's own rise and head, then the
    //  section's relation with the case's declared z_e = -2 m, H_v,s = 0.5 m.
    const g = (key: string): number => Number(golden(CURVE_CASE, "kpi", "pump04", key));
    const rho = g("dP") / (9.80665 * g("head_m"));
    const npsha = (g("P_in") - g("p_vapour")) / (rho * 9.80665) + (-2) - 0.5;
    expect(npsha).toBeCloseTo(g("npsha_m"), 4);
    expect(Math.max(1.25 * g("npsh3_m"), g("npsh3_m") + 0.6)).toBeCloseTo(g("npsh_min_m"), 6);
    expect(g("npsha_m") / g("npsh3_m")).toBeCloseTo(g("npsh_margin"), 6);
    //  Example 4: P_h = dP Q and W = P_h / eta, with Q = F v.
    const Q = g("F") * 1000 * g("v_molar_liq");
    expect(g("dP") * Q).toBeCloseTo(g("W_hydraulic"), 3);
    expect(g("dP") * Q / g("eta")).toBeCloseTo(g("W_shaft"), 3);
  });

  it("a declared curve is read as it is: linear between rows, no speed correction", () => {
    expect(selH).toContain("Piecewise-linear value of each column at Q");
    expect(pumpCpp).toContain("no viscosity or speed correction: head in metres is used as read");
    expect(pumpCpp).toContain("dP  = rho * pumpSelection::g * pt.H;");
    expect(pumpCpp).toContain("W_shaft = Q_vol * dP / eta;");
  });

  it("the engine evaluates no affinity law: the pump has no speed variable", () => {
    expect(pumpCpp).toContain("EXACTLY ONE of 'W_shaft', 'P_out', or 'dP'");
    expect(pumpCpp).toContain("dP = (Q_vol > 0.0) ? (eta * W_shaft / Q_vol) : 0.0;");
    expect(pumpCpp).not.toMatch(/affinity/i);
    expect(selH).not.toMatch(/affinity/i);
  });

  it("the system curve is the pipe's three terms, the temperature held", () => {
    expect(pipeCpp).toContain("const scalar dP_friction = f * (L / D) * velHead;");
    expect(pipeCpp).toContain("const scalar dP_fittings = sumK * velHead;");
    expect(pipeCpp).toContain("const scalar dP_elevation = rho * g_standard * dz;");
    expect(pipeCpp).toContain("dP_friction + dP_fittings + dP_elevation");
    expect(pipeCpp).toMatch(/out\.T\s+= T;\s+\/\/ incompressible, T held/);
    expect(pipeCpp).toContain("sumK += K * count;");
  });

  it("Churchill's expression is the home's (Flow in a line, step 3), and the regime limits are those of the Friction factor section", () => {
    //  C720 F2: this section no longer writes the expression; the Friction factor section of
    //  the chapter Flow in a line does, and the engine's constants are held against it there.
    const home = LINE_STEPS.find((s) => s.n === 3)!;
    const homeEq = home.formula + home.derivation!.map((d) => d.eq).join("");
    for (const c of ["2.457", "37530", "0.27", "0.9"]) {
      expect(homeEq).toContain(c);
      expect(fricCpp).toContain(c);
    }
    const s3 = PUMP_STEPS.find((s) => s.n === 3)!;
    expect(prose(s3.body)).toContain("the case of the figure declares Churchill's");
    expect(s3.body).toContain("{@friction-factor|");
    expect(fricCpp).toContain("r.f = 8.0 * std::pow(term, 1.0 / 12.0);");
    expect(pipeCpp).toMatch(/Re_laminar = pipeLaminarBelowRe;/);
    expect(pipeCpp).toMatch(/Re_turb\s+= pipeTurbulentAboveRe;/);
    const fricH = readFileSync(join(REPO, "src/unitOperations/hydraulics/friction/FrictionFactorCorrelation.H"), "utf-8");
    expect(fricH).toMatch(/pipeLaminarBelowRe\s+= 2300\.0;/);
    expect(fricH).toMatch(/pipeTurbulentAboveRe\s+= 4000\.0;/);
    expect(prose(s3.note!)).toContain("laminar below Re = 2300 and turbulent from 4000");
    //  The case of the figure declares Churchill.
    expect(readFileSync(join(WITNESS, "system/flowsheetDict"), "utf-8")).toMatch(/model\s+Churchill;/);
  });

  it("both units take the density from the same method (the run's own source rows)", () => {
    //  Section 1 says so; the committed golden of the case records it.
    const c = "tutorials/steady/hydraulics/pumpSystem01_operating_point";
    expect(golden(c, "source", "P1", "liquidDensity")).toBe("referenceEquation.IAPWS95");
    expect(golden(c, "source", "pump01", "liquidDensity")).toBe("referenceEquation.IAPWS95");
    expect(prose(PUMP_STEPS[0]!.where!.find((w) => w.sym === "\\rho")!.means)).toContain("IAPWS-95");
  });

  it("no control reaches a fitting coefficient", () => {
    //  The case declares a globe valve; its K sits inside a list entry, where
    //  the scalar override finds no declared key.
    const flowsheet = readFileSync(join(WITNESS, "system/flowsheetDict"), "utf-8");
    expect(flowsheet).toMatch(/K\s+10\.0;/);
    expect(() => applyScalarOverride(flowsheet,
      { file: "system/flowsheetDict", key: "K", value: 20 })).toThrow(/not found/);
    expect(Object.keys(DEFAULT_PUMP_KNOBS).sort())
      .toEqual(["D", "L", "W_shaft", "dz", "eta"]);
  });
});

// ---- The page -----------------------------------------------------------------

describe("the page draws the chapter", () => {
  it("is a handbook chapter on the one skeleton", () => {
    expect(SRC).toContain("<LessonDocument");
    expect(SRC).toContain('tool="pump-system"');
    expect(SRC).toContain('form: "handbook"');
    expect(SRC).toContain("question: PUMP_OPENING");
    expect(SRC).toContain("openingNumber:");
    expect(SRC).not.toContain("sections: {");
    expect(SRC.match(/<LessonDocument /g)).toHaveLength(1);
  });

  it("the figure stands first, then one section per step with its examples", () => {
    const b = SRC.slice(SRC.indexOf("const blocks: LessonBlock[]"), SRC.indexOf("const doc: LessonDoc"));
    expect(b).toContain('{ id: "characteristics", title: PUMP_STEPS[0]!.title, pieces: [bench(benchCard), { kind: "step", n: 1 }] }');
    const order = ["characteristics", "system-curve", "friction-factor", "pump-characteristic",
      "operating-point", "npsh", "flow-control"];
    let at = -1;
    for (const id of order) {
      const i = b.indexOf(`"${id}"`);
      expect(i, `section ${id}`).toBeGreaterThan(at);
      at = i;
    }
    expect(b).toContain('section("pump-characteristic", 4, bench(examplePump), bench(exampleCurve))');
    expect(b).toContain('section("npsh", 6, bench(exampleNpsh))');
  });

  it("carries seven worked examples, numbered in the order they are met", () => {
    const ns = [...SRC.matchAll(/<Example n=\{(\d+)\}/g)].map((m) => Number(m[1]));
    expect(ns).toEqual([1, 2, 3, 4, 5, 6, 7]);
    //  Every example carries its origin marks: the engine's run and the page's arithmetic.
    expect(SRC.match(/\{marks\(/g)!.length).toBe(5);
    expect(SRC.match(/\{curveMarks\(/g)!.length).toBe(2);
  });

  it("names both cases by their bundled identifier", () => {
    expect(SRC).toContain('PUMP_WITNESS = "steady/hydraulics/pumpSystem01_operating_point"');
    expect(SRC).toContain('PUMP_CURVE_WITNESS = "steady/rotating/pump04_manufacturer_curve"');
    expect(SRC.slice(SRC.indexOf("export function PumpSystemTool"))).not.toContain("tutorials/");
  });

  it("keeps every statement of what the figure is and is not", () => {
    expect(SRC).toContain("{err}");                       // the engine, verbatim
    expect(SRC).toContain("{curveErr}");
    expect(SRC).toContain("no crossing inside the swept window");
    expect(SRC).toContain("derived in view");
    expect(SRC).toContain("not a manufacturer");
    expect(SRC).toContain("range ( 0.4 1.6 );");
    expect(SRC).toContain("No pump-and-system sweep in this run.");
    expect(SRC).toContain("limits: PUMP_LIMITS");
  });
});
