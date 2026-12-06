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
  The element-potential lesson (commission C15): the page's numbers are the
  ENGINE'S, and this file is what makes that sentence true.

    1. Every number the prose quotes (`EP_QUOTED`) is recomputed from the
       witnesses' own `newtonLog` files, written by THIS tree's engine before
       the test runs (witnessOutputs.ts).  The engine moves a printed digit,
       this goes red.
    2. Every engine file the chapter names contains the statement the text
       relies on (ANCHORS: file, needle; no line numbers).
    3. The labels the page draws the log with -- elements, species, atom
       counts -- are the witnesses' own declarations, and the knobs land on
       the slots the witness declares.
    4. The witness's reactors are the problems they say they are: each
       reproduces its source case's golden row for row.
\*---------------------------------------------------------------------------*/

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  EP_LIMITS, EP_OPENING, EP_QUIZ, EP_QUOTED, EP_STEPS,
} from "../src/ui/methods/elementPotentialLesson.js";
import {
  EP_LIQUID_WITNESS, EP_LOGS, EP_UNITS, EP_WITNESS, LOG_HEADER, SHIFT_ATOMS,
  bisection, elementPotentialOverrides, newtonRoute, pick, readNewtonLog,
  routeEnd, type LogRecord,
} from "../src/ui/methods/elementPotentialRun.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { witnessOutput } from "./witnessRead.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CASE = `tutorials/${EP_WITNESS}`;
const LIQ = `tutorials/${EP_LIQUID_WITNESS}`;
const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf-8");

const logOf = (caseDir: string, file: string): LogRecord[] => {
  const r = readNewtonLog(witnessOutput(caseDir, file));
  if (!r.ok) throw new Error(r.why);
  expect(r.read.skipped).toBe(0);
  return r.read.records;
};

/** A number as the page prints it: the quoted string, compared at ITS OWN
 *  precision -- "0.499" means |x - 0.499| < 0.0005. */
/** A converged residual in the round-off tail (below 1e-12) is solver arithmetic:
 *  the last digits differ between two math libraries (the CI runner printed another
 *  3.0e-15 than the maintainer's machine), so a GUI test never pins them (C384).
 *  The page quotes its ORDER OF MAGNITUDE and that is what is asserted: the value is
 *  within a decade of the quoted one.  Anything above the tail is pinned as printed. */
function sameAsPrintedOrMagnitude(quoted: string, value: number): boolean {
  const q = Number(quoted.replace("−", "-").replace(/\s/g, ""));
  if (Math.abs(q) >= 1e-12) return sameAsPrinted(quoted, value);
  return value > 0 && Math.abs(Math.log10(value) - Math.log10(Math.abs(q))) < 1;
}

function sameAsPrinted(quoted: string, value: number): boolean {
  const s = quoted.replace("−", "-").replace(/\s/g, "");
  const m = /^(-?\d+(?:\.(\d+))?)(?:e(-?\d+))?$/.exec(s);
  if (!m) throw new Error(`cannot read the quoted number '${quoted}'`);
  const decimals = (m[2] ?? "").length;
  const exp = m[3] ? Number(m[3]) : 0;
  const half = 0.5 * 10 ** (exp - decimals);
  return Math.abs(Number(s) - value) <= half * (1 + 1e-12);
}

const prose = (s: string): string => s.replace(/\s+/g, " ").trim();
const allText = (): string => prose([
  ...EP_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step)]),
  ...EP_LIMITS.flatMap((l) => [l.title, l.body]),
].join(" "));

describe("the lesson's shape", () => {
  it("has five steps, numbered without a gap, each drawn by the shared renderer", () => {
    expect(EP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    for (const s of EP_STEPS)
      if (s.formula) expect(s.where?.length ?? 0).toBeGreaterThan(0);
  });

  it("is registered live on the numerics shelf", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "element-potential");
    expect(t?.status).toBe("live");
    expect(t?.theory).toBe("ch:gibbs-reactor");
  });

  it("is a handbook chapter: the tool draws a LessonDocument of the handbook form, with no coaching", () => {
    const tool = read("gui/src/ui/methods/ElementPotentialTool.tsx");
    expect(tool).toContain('form: "handbook"');
    expect(tool).toContain("<LessonDocument");
    expect(tool).not.toMatch(/gate\(|data-waits-for-prediction|LessonPredict/);
    //  The owner's ruling (2026-12-06): no user-visible string addresses the reader.
    const texts = [
      read("gui/src/ui/methods/ElementPotentialTool.tsx"),
      read("gui/src/ui/methods/elementPotentialLesson.ts"),
      read("gui/src/ui/methods/elementPotentialRun.ts"),
    ].join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(texts).not.toMatch(/\b[Yy]ou(r|rself)?\b/);
    expect(EP_OPENING).toMatch(/\\\(M\+1\\\)/);
  });

  it("says the phases are searched, not added to the Newton", () => {
    //  ElementPotential.H said "the larger M+2 two-phase system is solved"
    //  until 2026-09-27; the code bisects the liquid amount.  The chapter says
    //  what the code does.
    expect(prose(EP_STEPS[3]!.body)).toContain("Neither a liquid nor a solid "
      + "makes the Newton larger");
    expect(allText()).not.toMatch(/M\s*\+\s*2/);
  });

  it("says the liquid witness's first law closes only while the gate says so", () => {
    //  Until 2026-10-20 (DEV.md 4c C112 point 6) this limit said gibbs07's
    //  energy balance did NOT close, and it was true: the reactor priced its
    //  two-phase feed as a vapour.  The claim now follows the gate's own
    //  ledger -- a case pinned in check_energy_closure.KNOWN_OPEN is a plant
    //  that does not close, so the chapter may not say it does.
    const gate = read("bin/curate/check_energy_closure.py");
    const pinned = gate.match(/^KNOWN_OPEN = \{([\s\S]*?)^\}/m)?.[1] ?? "";
    expect(gate).toMatch(/UNIT_DUTY_IS_DH = \{[^}]*"gibbsReactor"/);
    expect(pinned).not.toContain(EP_LIQUID_WITNESS);
    const limit = EP_LIMITS.find((l) => l.id === "equilibrium-not-duty");
    expect(prose(limit?.body ?? "")).toContain("its first law closes");
    expect(allText()).not.toMatch(/does not close/);
  });
});

describe("every number the prose quotes is the engine's own", () => {
  const shift = logOf(CASE, EP_LOGS.shift);
  const coking = logOf(CASE, EP_LOGS.coking);
  const ammonia = logOf(CASE, EP_LOGS.ammonia);
  const liquid = logOf(LIQ, EP_LOGS.liquid);
  const Q = EP_QUOTED;

  it("reads a log the engine wrote, with the engine's header", () => {
    const raw = witnessOutput(CASE, EP_LOGS.shift);
    expect(raw.split("\n")[0]).toBe(LOG_HEADER);
    expect(readNewtonLog("a,b\n1,2").ok).toBe(false);
  });

  it("the shift Newton: its seed, its first cut step, its |F| and its end", () => {
    const rows = newtonRoute(shift, "leastSquaresSeed",
      EP_UNITS.shift.elements, EP_UNITS.shift.species);
    const end = routeEnd(shift, "leastSquaresSeed")!;
    expect(end.converged).toBe(true);
    expect(end.iteration).toBe(Q.shiftIterations);
    expect(sameAsPrinted(Q.shiftSeedLnnCO, rows[0]!.lnn[0]!)).toBe(true);
    expect(sameAsPrinted(Q.shiftSeedNormF, rows[0]!.normF!)).toBe(true);
    expect(rows[0]!.alpha).toBe(1 / 64);
    expect(Q.shiftFirstAlpha).toBe("1/64");
    //  From iteration 1 on, every full step is accepted.
    for (const r of rows.slice(1)) if (r.alpha !== null) expect(r.alpha).toBe(1);
    expect(Q.shiftNormF.length).toBe(rows.length - 1);
    Q.shiftNormF.forEach((q, k) =>
      expect(sameAsPrintedOrMagnitude(q, rows[k + 1]!.normF!), `|F| at iteration ${k + 1}`)
        .toBe(true));
    //  ln N does not move: the shift neither makes nor destroys moles.
    for (const r of rows) if (r.dlnN !== null) expect(Math.abs(r.dlnN)).toBeLessThan(1e-8);
  });

  it("the element potentials at the answer, and the hand check of step 3", () => {
    const it = routeEnd(shift, "leastSquaresSeed")!.iteration;
    const pi = EP_UNITS.shift.elements.map((e) => pick(shift, "leastSquaresSeed", it, `pi_${e}`)!);
    expect(sameAsPrinted(Q.shiftPiC, pi[0]!)).toBe(true);
    expect(sameAsPrinted(Q.shiftPiH, pi[1]!)).toBe(true);
    expect(sameAsPrinted(Q.shiftPiO, pi[2]!)).toBe(true);
    const lnN = pick(shift, "leastSquaresSeed", it, "lnN")!;
    expect(sameAsPrinted(Q.shiftLnN, lnN)).toBe(true);
    const lnP = pick(shift, "standardState", 0, "lnP")!;
    const g: { [sp: string]: number } = {};
    for (const sp of EP_UNITS.shift.species) {
      g[sp] = pick(shift, "standardState", 0, `gRT_${sp}`)!;
      expect(sameAsPrinted(Q.shiftGRT[sp as keyof typeof Q.shiftGRT], g[sp]!)).toBe(true);
      const lnY = pick(shift, "leastSquaresSeed", it, `lnn_${sp}`)! - lnN;
      expect(sameAsPrinted(Q.shiftLnY[sp as keyof typeof Q.shiftLnY], lnY)).toBe(true);
      //  THE CLAIM OF STEP 3: mu/RT = sum_k pi_k A_ki, on the published numbers.
      const sum = SHIFT_ATOMS[sp]!.reduce((s, a, k) => s + a * pi[k]!, 0);
      expect(Math.abs(g[sp]! + lnP + lnY - sum)).toBeLessThan(1e-9);
    }
    //  ln K of CO + H2O -> CO2 + H2, and the outlet ratio beside it.
    const lnK = -(g.CO2! + g.H2! - g.CO! - g.water!);
    expect(sameAsPrinted(Q.shiftLnK, lnK)).toBe(true);
    const lny = (sp: string) => pick(shift, "leastSquaresSeed", it, `lnn_${sp}`)! - lnN;
    const ratio = Math.exp(lny("CO2") + lny("H2") - lny("CO") - lny("water"));
    expect(sameAsPrinted(Q.shiftK, Math.exp(lnK))).toBe(true);
    expect(sameAsPrinted(Q.shiftK, ratio)).toBe(true);
  });

  it("the liquid: the test on the gas answer and the search on L", () => {
    expect(sameAsPrinted(Q.liquidYP, pick(liquid, "liquidTest", 0, "yP_water")!)).toBe(true);
    expect(sameAsPrinted(Q.liquidPsat, pick(liquid, "liquidTest", 0, "Psat_water")!)).toBe(true);
    const L = bisection(liquid, "liquidBisection", "L", "r");
    expect(L.length).toBe(Q.liquidSolves);
    expect(sameAsPrinted(Q.liquidL, L[L.length - 1]!.x)).toBe(true);
  });

  it("the ratio of the liquid test, and the answers of the problems", () => {
    const yP = pick(liquid, "liquidTest", 0, "yP_water")!;
    const ps = pick(liquid, "liquidTest", 0, "Psat_water")!;
    expect(sameAsPrinted(Q.liquidRatio, yP / ps)).toBe(true);
    //  The distractor of the problem "new-phase" is the inverse ratio.
    expect(ps / yP).toBeCloseTo(0.834, 3);
    //  pi_C + 2 pi_O of CO2 is the CO2 row of the stationarity table.
    const it = routeEnd(shift, "leastSquaresSeed")!.iteration;
    const piC = pick(shift, "leastSquaresSeed", it, "pi_C")!;
    const piO = pick(shift, "leastSquaresSeed", it, "pi_O")!;
    expect(sameAsPrinted(Q.shiftMuCO2, piC + 2 * piO)).toBe(true);
    //  The problems' other distractors are what their wrong readings give.
    expect(piC + piO).toBeCloseTo(-43.48, 2);
    expect(2 * piO).toBeCloseTo(-88.63, 2);
    expect(Math.exp(-3)).toBeCloseTo(0.0498, 4);
    expect(Math.exp(2 * Number(Q.shiftLnK.replace("-", "-")))).toBeGreaterThan(17);
  });

  it("the feeds the text quotes: CO of the shift reactor and the ammonia feed's total", () => {
    const feedShift = read(`${CASE}/0/feedShift`);
    const co = Number(/CO\s+([\d.]+) kmol\/h/.exec(feedShift)![1]) * 1000 / 3600;
    expect(sameAsPrinted(Q.shiftFeedCO, co)).toBe(true);
    const feedAmm = read(`${CASE}/0/feedAmmonia`);
    const tot = [...feedAmm.matchAll(/^\s+(?:NH3|O2|N2)\s+([\d.]+) kmol\/h;/gm)]
      .reduce((a, m) => a + Number(m[1]), 0) * 1000 / 3600;
    expect(sameAsPrinted(Q.ammoniaFeedTotal, tot)).toBe(true);
    const wq = Number(Q.ammoniaSeedNWater.replace(" × 10", "e").replace("⁷", "7"));
    expect(sameAsPrinted(Q.ammoniaSeedRatio.replace(" × 10", "e").replace("⁶", "6"),
      wq / tot)).toBe(true);
  });

  it("the solid: pi_C - g_C/RT is the activity the engine tested, then the search", () => {
    const it = routeEnd(coking, "leastSquaresSeed")!.iteration;
    const piC = pick(coking, "leastSquaresSeed", it, "pi_C")!;
    const gC = pick(coking, "solidTest", 0, "gRT_graphite")!;
    const lnA = pick(coking, "solidTest", 0, "lnActivity_graphite")!;
    expect(Math.abs(piC - gC - lnA)).toBeLessThan(1e-9);
    expect(sameAsPrinted(Q.cokingPiC, piC)).toBe(true);
    expect(sameAsPrinted(Q.cokingGRT, gC)).toBe(true);
    expect(sameAsPrinted(Q.cokingLnA, lnA)).toBe(true);
    expect(sameAsPrinted(Q.cokingA, Math.exp(lnA))).toBe(true);
    const S = bisection(coking, "solidBisection", "n_graphite", "lnActivity_graphite");
    expect(S.length).toBe(Q.cokingSolves);
    expect(sameAsPrinted(Q.cokingNs, S[S.length - 1]!.x)).toBe(true);
    expect(Math.abs(S[S.length - 1]!.r)).toBeLessThan(1e-10);
  });

  it("the ammonia feed: the seed stops at iteration 0, the primal re-seed answers", () => {
    const first = routeEnd(ammonia, "leastSquaresSeed")!;
    expect(first).toEqual({ iteration: 0, converged: false });
    //  No step was taken from the seed: the Newton stopped before stepping.
    expect(pick(ammonia, "leastSquaresSeed", 0, "alpha")).toBeNull();
    const lnnW = pick(ammonia, "leastSquaresSeed", 0, "lnn_water")!;
    const lnnN2 = pick(ammonia, "leastSquaresSeed", 0, "lnn_N2")!;
    expect(sameAsPrinted(Q.ammoniaSeedLnnWater, lnnW)).toBe(true);
    expect(sameAsPrinted(Q.ammoniaSeedLnnN2, lnnN2)).toBe(true);
    const sci = (s: string) => s.replace(" × 10", "e").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/g,
      (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹".includes(c) ? String("⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)) : "-");
    expect(sameAsPrinted(sci(Q.ammoniaSeedNWater), Math.exp(lnnW))).toBe(true);
    expect(sameAsPrinted(sci(Q.ammoniaSeedNN2), Math.exp(lnnN2))).toBe(true);
    expect(sameAsPrinted(Q.ammoniaSeedNormF, pick(ammonia, "leastSquaresSeed", 0, "normF")!)).toBe(true);
    expect(routeEnd(ammonia, "primalSeed")).toEqual(
      { iteration: Q.ammoniaPrimalIterations, converged: true });
    expect(routeEnd(ammonia, "primalReseed")).toEqual(
      { iteration: Q.ammoniaReseedIterations, converged: true });
    expect(sameAsPrintedOrMagnitude(Q.ammoniaReseedNormF, pick(ammonia, "primalReseed", 0, "normF")!)).toBe(true);
    //  The re-seed Newton starts exactly where the primal left off.
    expect(sameAsPrinted(Q.ammoniaReseedLnnNH3, pick(ammonia, "primalReseed", 0, "lnn_NH3")!)).toBe(true);
    for (const q of ["pi_N", "pi_H", "pi_O", "lnN"])
      expect(pick(ammonia, "primalReseed", 0, q)).toBe(pick(ammonia, "primalSeed",
        Q.ammoniaPrimalIterations, q));
  });
});

// ---- engine statements the text relies on -----------------------------------------

function resolve(file: string): string {
  const hits: string[] = [];
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith("/" + file)) hits.push(p);
    }
  };
  walk(join(ROOT, "src"));
  if (hits.length !== 1) throw new Error(`${file} resolves to ${hits.length} files`);
  return hits[0]!;
}

//  [file, the statement the chapter relies on]; each file is named in an
//  "In the engine" note of the chapter.
const ANCHORS: readonly [string, string][] = [
  ["GibbsMethod.cpp", "clampArg"],
  ["GibbsMethod.cpp", "std::exp(clampArg(arg))"],
  ["GibbsMethod.cpp", "r[M] = Ntot - std::exp(ln_N)"],
  ["GibbsMethod.cpp", "ndo.tolerance = 1.0e-8"],
  ["GibbsMethod.cpp", "ndo.maxIter   = 80"],
  ["GibbsMethod.cpp", "gaussSolve(AAt, Arhs)"],
  ["GibbsMethod.cpp", "gibbsPrimalSeed(A, b, gTilde, N0)"],
  ["GibbsMethod.cpp", "scalar lambda = (big > 2.0)"],
  ["NewtonND.cpp", "fdJacobian(Fcount, x, Fx"],
  ["NewtonND.cpp", "Singular Jacobian"],
  ["NewtonND.cpp", "Backtracking line search"],
  ["NewtonND.cpp", "if (normFNew < normF) break"],
  ["ElementPotential.cpp", "if (y_i * P > Psat)"],
  ["ElementPotential.cpp", "const scalar sat_y = PsatC / P"],
  ["ElementPotential.cpp", "L = 0.5 * (Llo + Lhi)"],
  ["GibbsSolidPhase.cpp", "scalar a = -g_over_RT"],
  ["GibbsSolidPhase.cpp", "const scalar lim = p.b[k] / p.A[k][c]"],
  ["GibbsSolidPhase.cpp", "if (rn > 0.0) lo = n; else hi = n;"],
  ["GibbsReactor.cpp", "kpis_[\"lambda_\" + elems[j]]"],
];

describe("every engine file the chapter names carries the statement it relies on", () => {
  it("finds each statement in its file, and the chapter names the file", () => {
    const text = EP_STEPS.map((s) => s.note ?? "").join(" ") + " "
      + EP_STEPS.map((s) => s.body).join(" ");
    for (const [file, needle] of ANCHORS) {
      expect(readFileSync(resolve(file), "utf-8"), `${file} should carry ${JSON.stringify(needle)}`)
        .toContain(needle);
      expect(text, `the chapter does not name ${file}`).toContain(file.replace(/\.cpp$/, ""));
    }
  });
});

// ---- the witness is what the page says it is ---------------------------------

describe("the witnesses", () => {
  const FS = read(`${CASE}/system/flowsheetDict`);
  const unitBlock = (fs: string, name: string): string => {
    const a = fs.indexOf(`name        ${name};`);
    expect(a, `unit ${name}`).toBeGreaterThan(0);
    const b = fs.indexOf("name        ", a + 10);
    return fs.slice(a, b < 0 ? undefined : b);
  };
  const declared = (block: string) => ({
    elements: block.match(/elements\s*\(([^)]*)\)/)![1]!.trim().split(/\s+/),
    species: [...block.matchAll(/\{\s*name\s+(\w+);\s*atoms\s*\(([^)]*)\)/g)]
      .map((m) => ({ name: m[1]!, atoms: m[2]!.trim().split(/\s+/).map(Number) })),
    log: block.match(/newtonLog\s+(\S+);/)?.[1],
  });

  it("each reactor's labels and log are the ones the dict declares", () => {
    for (const unit of ["shift", "coking", "ammonia"] as const) {
      const d = declared(unitBlock(FS, unit));
      expect(d.elements).toEqual([...EP_UNITS[unit].elements]);
      expect(d.species.map((s) => s.name)).toEqual([...EP_UNITS[unit].species]);
      expect(d.log).toBe(EP_LOGS[unit]);
    }
    const shift = declared(unitBlock(FS, "shift"));
    for (const s of shift.species) expect(s.atoms).toEqual([...SHIFT_ATOMS[s.name]!]);
    const liq = declared(read(`${LIQ}/system/flowsheetDict`));
    expect(liq.elements).toEqual([...EP_UNITS.liquid.elements]);
    expect(liq.species.map((s) => s.name)).toEqual([...EP_UNITS.liquid.species]);
    expect(liq.log).toBe(EP_LOGS.liquid);
  });

  it("the knobs write the shift and ammonia temperatures and nothing else", () => {
    let fs = FS;
    const files: { [f: string]: string } = {
      "0/feedShift": read(`${CASE}/0/feedShift`),
      "0/feedAmmonia": read(`${CASE}/0/feedAmmonia`),
    };
    for (const o of elementPotentialOverrides(650, 950)) {
      if (o.file === "system/flowsheetDict") fs = applyDictOverride(fs, o);
      else files[o.file] = applyDictOverride(files[o.file]!, o);
    }
    expect(unitBlock(fs, "shift")).toMatch(/^\s*T\s+650 K;/m);
    expect(unitBlock(fs, "coking")).toMatch(/^\s*T\s+1000 K;/m);
    expect(unitBlock(fs, "ammonia")).toMatch(/^\s*T\s+950 K;/m);
    expect(files["0/feedShift"]).toMatch(/^T\s+650 K;/m);
    expect(files["0/feedAmmonia"]).toMatch(/^T\s+950 K;/m);
  });

  it("each reactor reproduces its source case's golden, row for row", () => {
    //  The witness re-poses three corpus problems; if one drifted from its
    //  source, the page's "gibbs01's problem" would be a false label.
    const rows = (rel: string, unit: string) => {
      const out: { [k: string]: number } = {};
      for (const l of read(rel).split("\n")) {
        const c = l.trim().split(/\s+/);
        if (c[0] === "kpi" && c[1] === unit) out[c[2]!] = Number(c[3]);
      }
      return out;
    };
    const pairs: [string, string, string][] = [
      ["tutorials/steady/gibbs/gibbs01_water_gas_shift/expected", "wgs", "shift"],
      ["tutorials/steady/gibbs/gibbs11_carbon_deposition/expected", "reformerLow", "coking"],
    ];
    for (const [src, srcUnit, unit] of pairs) {
      const a = rows(src, srcUnit), b = rows(`${CASE}/expected`, unit);
      const keys = Object.keys(a).filter((k) => k.startsWith("y_")
        || k.startsWith("lambda_") || k === "Q_kW" || k.startsWith("n_solid"));
      expect(keys.length).toBeGreaterThan(3);
      for (const k of keys)
        expect(Math.abs(a[k]! - b[k]!), `${unit}.${k} vs ${srcUnit}.${k}`)
          .toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(a[k]!)));
    }
  });
});

//  C150 R07 (2026-10-25): two condensables are REFUSED by the reactor, not
//  answered with the gas-only state.  The limit used to say "the run does not
//  announce it", which the engine no longer does; the page must say what the
//  engine does, and must not offer reactiveFlash as the general remedy (its
//  liquid is chosen on the gas-only answer and it is refused the same way).
describe("the one-condensable limit says the engine stops the run", () => {
  const l = EP_LIMITS.find((x) => x.id === "one-condensable")!;
  it("states the refusal and its remedy", () => {
    expect(l.body).toMatch(/stops the run/);
    expect(l.body).toMatch(/directMin/);
    expect(l.body).not.toMatch(/does not\s+announce it/);
  });
  it("the engine's refusal carries the same remedy", () => {
    const src = read("src/unitOperations/reactor/GibbsReactor.cpp");
    expect(src).toMatch(/so it is not the equilibrium, and no answer/);
    expect(src).toMatch(/Use `model directMin;`/);
  });
});

describe("the problems", () => {
  it("each names steps that exist, with its correct option inside the list", () => {
    const ns = EP_STEPS.map((x) => x.n);
    for (const q of EP_QUIZ) {
      for (const n of q.steps) expect(ns).toContain(n);
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThan(q.options.length);
    }
  });
  it("the correct options are not all in one position", () => {
    expect(new Set(EP_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(3);
  });
  it("keeps the ids of the earlier questions", () => {
    const ids = EP_QUIZ.map((q) => q.id);
    for (const id of ["unknowns", "positive", "potential-meaning", "new-phase", "seed"])
      expect(ids).toContain(id);
  });
});
