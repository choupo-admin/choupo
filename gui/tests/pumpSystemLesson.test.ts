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
  The pump-and-system lesson.  Its arithmetic claims are RECOMPUTED from the
  witness case's OWN sweep CSV rather than quoted, because a page that says
  "friction grows roughly as the square of the flow" beside a run where it
  does not is a page teaching against its own engine.

  The honesty claims are checked the same way, against the SOURCE: the lesson
  says the engine computes no NPSH of either kind, and that sentence is
  worthless unless something fails the day one appears.
\*---------------------------------------------------------------------------*/

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PUMP_KNOBS, findOperatingPoint, findPumpSystemSweep,
} from "../src/ui/methods/PumpSystemTool.js";
import { PUMP_LIMITS, PUMP_STEPS } from "../src/ui/methods/pumpSystemLesson.js";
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

describe("the lesson runs end to end", () => {
  it("has five steps, numbered without a gap", () => {
    expect(PUMP_STEPS).toHaveLength(5);
    expect(PUMP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    for (const s of PUMP_STEPS) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.body.length).toBeGreaterThan(120);
    }
  });

  it("opens on the misconception the whole page exists to correct", () => {
    const s1 = PUMP_STEPS[0]!;
    expect(prose(s1.title)).toContain("The pump does not set the flow");
    expect(prose(s1.body)).toContain("two different flows");
    //  The crossing is DEFINED in step 1, before either curve is drawn.
    expect(s1.formula).toContain(String.raw`\Delta p_\mathrm{pump}(Q^*) = \Delta p_\mathrm{system}(Q^*)`);
    expect(prose(s1.body)).toContain("operating point");
  });

  it("splits the system curve into a static part and a friction part", () => {
    const s2 = PUMP_STEPS.find((s) => s.n === 2)!;
    expect(s2.formula).toContain(String.raw`\rho\, g\, \Delta z`);
    expect(s2.formula).toContain(String.raw`\left( \frac{f L}{D} + \sum K \right) \frac{\rho\, v^2}{2}`);
    //  The two halves must be told apart by BEHAVIOUR, not only by name.
    expect(prose(s2.body)).toContain("does not care how fast you push");
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s2.body).toLowerCase()).toContain("grows roughly as the square of the flow");
  });

  it("gives the pump curve of the model this page actually runs", () => {
    const s3 = PUMP_STEPS.find((s) => s.n === 3)!;
    expect(s3.formula).toContain(String.raw`\Delta p_\mathrm{pump} = \frac{\eta\, W_\mathrm{shaft}}{Q}`);
    //  A real machine's curve is measured; this one is derived.  Saying so is
    //  the difference between a teaching page and a wrong claim.
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s3.body).toLowerCase()).toContain("measured on a test");
    expect(prose(s3.note!)).toContain("never a manufacturer's tested H(Q) curve");
    expect(prose(s3.note!)).toContain("no best-efficiency point");
  });
});

// ---- The design consequences -----------------------------------------------

describe("the consequences an engineer acts on", () => {
  it("throttling: steepens the system curve, moves the point left, wastes head", () => {
    const s4 = PUMP_STEPS.find((s) => s.n === 4)!;
    expect(prose(s4.body)).toContain("raises ΣK");
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s4.body).toLowerCase()).toContain("slides left to a lower flow");
    //  The cost, not just the movement: the throttled head is destroyed.
    expect(prose(s4.body)).toContain("dissipated as heat");
    expect(s4.formula).toContain(String.raw`\sum K \uparrow`);
  });

  it("speed: the affinity laws, with the cube that is the whole argument", () => {
    const s4 = PUMP_STEPS.find((s) => s.n === 4)!;
    expect(s4.formula).toContain(String.raw`Q \propto N`);
    expect(s4.formula).toContain(String.raw`H \propto N^2`);
    expect(s4.formula).toContain(String.raw`P \propto N^3`);
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s4.body).toLowerCase()).toContain("follows its cube");
  });

  it("does NOT claim the page computes either move", () => {
    //  The engine's pump has no speed and no valve knob.  A page that let a
    //  reader think the plot showed an affinity-law result would be claiming
    //  a capability that does not exist.
    const s4 = PUMP_STEPS.find((s) => s.n === 4)!;
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s4.note!).toLowerCase()).toContain("neither move is computed on this page");
    expect(prose(s4.note!)).toContain("no valve knob");
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s4.note!).toLowerCase()).toContain("this pump model has no speed");
    //  And the sharper half: the cube is a relation between homologous points
    //  on the pump's curves, not a promise about the operating point of an
    //  installation that carries a static head.
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s4.note!).toLowerCase()).toContain("homologous points");
    expect(prose(s4.note!)).toContain("all friction, no static head");
  });

  it("NPSH: the separate question, and the falling/rising pair that decides it", () => {
    const s5 = PUMP_STEPS.find((s) => s.n === 5)!;
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s5.body).toLowerCase()).toContain("suction side");
    expect(prose(s5.body).toLowerCase()).toContain("falls as flow rises");
    expect(prose(s5.body).toLowerCase()).toContain("rises with flow");
    expect(s5.formula).toContain(String.raw`\mathrm{NPSH}_a`);
    expect(s5.formula).toContain(String.raw`\mathrm{NPSH}_r`);
    //  C112 point 5: NPSH required is usually NPSH3, a point where the head
    //  has ALREADY fallen 3 %, so NPSHa > NPSHr is a minimum and a selection
    //  keeps a margin.  The old line "cavitation when NPSHa <= NPSHr" said
    //  the opposite (that no cavitation happens above NPSHr) and must not
    //  come back.
    expect(s5.formula).not.toContain(String.raw`\text{cavitation when}`);
    expect(s5.formula).toContain(String.raw`\mathrm{NPSH}_r &= \mathrm{NPSH}_3`);
    expect(s5.formula).toContain(String.raw`\mathrm{NPSH}_i &> \mathrm{NPSH}_3`);
    expect(s5.formula).toContain(String.raw`\text{minimum:}\quad \mathrm{NPSH}_a &> \mathrm{NPSH}_r`);
    expect(s5.formula).toContain(String.raw`\mathrm{NPSH}_a \ge \mathrm{NPSH}_r + \Delta\mathrm{NPSH}_\mathrm{m}`);
    const b = prose(s5.body);
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(b.toLowerCase()).toContain("has already fallen by 3 per cent");
    expect(b).toContain("incipient cavitation");
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(b.toLowerCase()).toContain("minimum, indicative condition, never the design criterion");
    expect(b).toContain("ANSI/HI 9.6.1");
    //  Every NPSH symbol the formula uses is glossed, and the margin's gloss
    //  gives no value (the guideline's table is not copied).
    const syms = s5.where!.map((w) => w.sym);
    for (const sym of ["\\mathrm{NPSH}_3", "\\mathrm{NPSH}_i",
      "\\Delta\\mathrm{NPSH}_\\mathrm{m}"]) expect(syms).toContain(sym);
    const margin = s5.where!.find((w) => w.sym.startsWith("\\Delta"))!.means;
    expect(margin).not.toMatch(/\d/);
  });
});

// ---- The claims are true of the engine that ships --------------------------

describe("the claims are true of the run the page draws", () => {
  it("the pump curve really does fall, and the system curve really does rise", () => {
    const sweep = sweepOf();
    for (let i = 1; i < sweep.F.length; ++i) {
      expect(sweep.pumpDP[i]!).toBeLessThan(sweep.pumpDP[i - 1]!);
      expect(sweep.systemDP[i]!).toBeGreaterThan(sweep.systemDP[i - 1]!);
    }
  });

  it("step 1 says the single crossing is THIS example's, not a law of pumps", () => {
    //  C112 point 8.  The page may claim one crossing only for its own pair
    //  of curves, and must say why it cannot show two.
    const s1 = PUMP_STEPS[0]!;
    //  Compared in lower case: the lesson no longer sets words in capitals for
    //  emphasis (DEV.md 4c C277); the claim is the same.
    expect(prose(s1.body).toLowerCase()).toContain("in this example one curve only rises");
    expect(prose(s1.body)).toContain("not of pumps");
    expect(prose(s1.body)).toContain("cross twice or more");
    expect(prose(s1.body)).toContain("is unstable");
    expect(prose(s1.note!)).toContain("not a measured centrifugal H(Q)");
  });

  it("a strictly falling pump curve and a strictly rising system cross at most once", () => {
    //  The argument step 1 gives for THIS example, checked as arithmetic:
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
    //  The counter-example step 1 names: H(Q) = H0 + a Q - b Q^2 rises from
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
    //  Step 1 says "exactly one place".  One sign change, and the tool's own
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
    //  Step 2 says the friction term grows a little less steeply than Q^2,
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

describe("the honest half", () => {
  it("keeps every limit, each with a body that says something", () => {
    const ids = PUMP_LIMITS.map((l) => l.id);
    for (const id of [
      "not-a-manufacturer-curve", "no-npsh", "constant-efficiency",
      "no-affinity-laws", "static-head-is-elevation-only", "no-valve-knob",
      "fixed-sweep-window", "steady-incompressible-liquid",
    ]) expect(ids, `limit ${id} went missing`).toContain(id);
    expect(new Set(ids).size).toBe(PUMP_LIMITS.length);
    for (const l of PUMP_LIMITS) expect(l.body.length).toBeGreaterThan(80);
  });

  it("the NPSH claim is TRUE of the engine, not merely written down", () => {
    //  Step 5 and the no-npsh limit both say the engine computes and
    //  publishes no NPSH.  Scan the whole C++ tree: the day a unit does, this
    //  fails and the page has to be rewritten rather than quietly lying.
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir)) {
        const p = join(dir, e);
        if (statSync(p).isDirectory()) { walk(p); continue; }
        if (!/\.(H|cpp)$/.test(e)) continue;
        //  C441 (2026-11-19): the pump unit's OPT-IN selection (Gulich Eq. T2.2.8,
        //  Table 6.2) is the one allowed NPSH home; this lesson's pump is the
        //  typed-eta one and still computes none.
        if (/rotating\/Pump(Selection)?\.(H|cpp)$/.test(p)) continue;
        if (/NPSH|cavitat/i.test(readFileSync(p, "utf-8"))) hits.push(p);
      }
    };
    walk(join(REPO, "src"));
    expect(hits, "an NPSH surface appeared — step 5 must be rewritten")
      .toEqual([]);
  });

  it("the affinity claim is TRUE of the engine: the pump has no speed", () => {
    const pump = readFileSync(
      join(REPO, "src/unitOperations/rotating/Pump.cpp"), "utf-8");
    //  The model's specification is exactly one of these three, and none of
    //  them is a speed or an impeller diameter.
    expect(pump).toContain("EXACTLY ONE of 'W_shaft', 'P_out', or 'dP'");
    //  C441: a speed appears only in the opt-in `selection` block, which
    //  estimates and never scales a curve: no affinity law is evaluated.
    expect(pump).not.toMatch(/affinity/i);
  });

  it("the static-head claim is TRUE of the pipe: elevation, and nothing else", () => {
    const pipe = readFileSync(
      join(REPO, "src/unitOperations/hydraulics/Pipe.cpp"), "utf-8");
    //  One static term, ρ·g·dz.  A terminal-pressure-difference term would
    //  appear beside it, and the limit would have to go.
    expect(pipe).toContain("const scalar dP_elevation = rho * g_standard * dz;");
    expect(pipe).toContain("dP_friction + dP_fittings + dP_elevation");
  });

  it("the throttling claim is TRUE of the panel: no knob reaches the valve K", () => {
    //  The case declares a globe valve; the knob map declares five scalars and
    //  none of them is its K.  Both halves are checked, so neither can drift.
    const flowsheet = readFileSync(
      join(WITNESS, "system/flowsheetDict"), "utf-8");
    expect(flowsheet).toMatch(/K\s+10\.0;/);
    expect(Object.keys(DEFAULT_PUMP_KNOBS).sort())
      .toEqual(["D", "L", "W_shaft", "dz", "eta"]);
  });
});

// ---- The tool renders it as a scrolling lesson ------------------------------

describe("the tool renders it as a scrolling lesson", () => {
  it("scrolls and is no longer a panel", () => {
    //  Since C535 the scroll container and its width belong to LessonDocument.
    expect(SRC).toContain("<LessonDocument");
    expect(SRC).toContain('tool="pump-system"');
    expect(SRC).not.toContain("MethodSetupRail");
  });

  it("poses the question, then draws the curves, then names what they are made of", () => {
    //  REVISED (DEV.md 4c C277): this test used to hold steps 1-3 above the
    //  plot.  The two curves are the one thing a student stays for, so step 1
    //  (the question) stays first, the plot comes second, and steps 2-3 (what
    //  each curve is made of) now explain what has just been drawn.
    //  The RENDER site, never an import at the top of the file: the point is
    //  where the chart APPEARS on the page.
    //  C535: the order is the sections of the doc: step 1 in "question", the
    //  curves block in "try", steps 2-3 in "see", steps 4-5 in "why".
    const secs = SRC.slice(SRC.indexOf("sections: {"));
    const at = (t: string): number => secs.indexOf(t);
    expect(at("question: [{ kind: \"step\", n: 1 }]")).toBeGreaterThan(0);
    expect(at("try: [{ kind: \"bench\", node: curvesBlock }]"))
      .toBeGreaterThan(at("question:"));
    expect(at("see: [{ kind: \"step\", n: 2 }, { kind: \"step\", n: 3 }]"))
      .toBeGreaterThan(at("try:"));
    expect(at("why: [{ kind: \"step\", n: 4 }, { kind: \"step\", n: 5 }]"))
      .toBeGreaterThan(at("see:"));
    //  the chart is drawn inside the curves block, built before the doc
    expect(SRC.indexOf("<PumpSystemChart")).toBeLessThan(SRC.indexOf("const doc: LessonDoc"));
    expect(SRC).toContain("limits: PUMP_LIMITS");
  });

  it("has ONE lesson renderer, reachable from every branch", () => {
    //  The empty states are panes INSIDE the one page, not returns of their
    //  own, so the lesson cannot vanish exactly when there is nothing to
    //  explain.  One renderer, one page-level return.
    expect(SRC.match(/<LessonDocument /g)).toHaveLength(1);
    expect(SRC.match(/^\s*return \(\s*$/gm)!.length).toBeGreaterThan(0);
    expect(SRC).toContain("No pump-vs-system sweep in this run.");
  });

  it("keeps every honesty surface the panel carried", () => {
    //  A layout change must not quietly drop a caveat.
    expect(SRC).toContain("{err}");                       // the engine, verbatim
    expect(SRC).toContain("no crossing inside the swept window");
    expect(SRC).toContain("derived in view");
    expect(SRC).toContain("not a manufacturer");
    expect(SRC).toContain("cannot rewrite");
    expect(SRC).toContain("range ( 0.4 1.6 );");
    expect(SRC).toContain("engine numbers, verbatim");
  });
});
