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
  thermoExperiments -- the chapter "Experiments in thermodynamics" (tool id
  `thermo-experiments`, Thermodynamics family; BACKLOG C679, slice L1: the
  shared pieces and Experiment 1, the adiabatic piston).

  WHAT IS HELD.
    (a) the model on an IDEAL-GAS ORACLE standing in for the engine (the
        orchestration, not the physics): one sudden step lands on the closed
        form T1 [1 + (R/cp)(P2/P1 - 1)], the reversible end on
        T1 (P2/P1)^(R/cp), the first law of the last step closes, N steps
        decrease monotonically toward the reversible end with S_gen > 0 for
        every finite N, the round trip reversible-up reversible-down returns
        the start, free expansion keeps u and gives R ln(V2/V1);
    (b) the engine's text: the operations are well-formed dictionaries;
    (c) the golden rows of the witness (tutorials/props/thermo/
        piston01_adiabatic_n2/expected) satisfy the identities of the page,
        on the engine's own numbers: u2 - u1 + P2 (v2 - v1) = 0 for the
        sudden step, the reversible end keeps s, the sudden end generates
        entropy;
    (d) the predict field: a typed number changes no computed value and the
        page prints both and their difference only;
    (e) the page: the experiment's six parts, the problems open with the
        solution folded apart, no multiple choice, origins marked;
    (f) the wiring.

  NOT HELD HERE: the live runs (a browser and the WASM engine).
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_FAMILIES, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import { predictionLine } from "../src/ui/methods/experiments/ExperimentFrame.js";
import {
  PISTON_WITNESS, R_GAS, pistonCycle, pistonOperationsText, pistonRun, stepPressures, suddenStepEnthalpy, workRatio,
  type PistonEngine, type PistonOp, type PistonSpec, type StateOut,
} from "../src/ui/methods/experiments/pistonModel.js";
import { chosenPath, pistonBalanceLines, pistonSpecFor } from "../src/ui/methods/experiments/PistonBench.js";
import {
  EXPERIMENTS_THEORY_LABEL, ThermoExperimentsTool, experimentsBlocks, problemSolutions, type ExperimentRuns,
} from "../src/ui/methods/ThermoExperimentsTool.js";
import {
  EXPERIMENTS_LIMITS, EXPERIMENTS_OPENING, EXPERIMENTS_STEPS, PISTON_KNOBS, PISTON_PROBLEM, PISTON_PROBLEMS,
} from "../src/ui/methods/thermoExperimentsLesson.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");

// ---- the oracle: an ideal gas with a constant heat capacity -------------------------

const CP = 29.176, T0 = 300, P0 = 1e5, S0 = 191.77;
const Hid = (T: number): number => CP * (T - T0);
const Sid = (T: number, P: number): number => S0 + CP * Math.log(T / T0) - R_GAS * Math.log(P / P0);
const out = (T: number, P: number): StateOut => ({ T, P, H: Hid(T), S: Sid(T, P), v: R_GAS * T / P, Cp_ig: CP });
let batches = 0;
const oracle: PistonEngine = async (ops: readonly PistonOp[]) => {
  batches += 1;
  const r: Record<string, StateOut> = {};
  for (const o of ops) {
    if (o.kind === "point") r[o.name] = out(o.T, o.P);
    else if (o.kind === "ps") r[o.name] = out(o.fromT * Math.pow(o.P / o.fromP, R_GAS / CP), o.P);
    else r[o.name] = out(o.H / CP + T0, o.P);
  }
  return r;
};
const spec = (Pext: number, steps: 1 | 2 | 4 | 8, ratio = 1): PistonSpec => ({ T1: 300, P1: 1e5, Pext, steps, volumeRatio: ratio });
const close = (a: number, b: number, rel = 1e-9): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));

describe("(a) the model on an ideal-gas oracle", () => {
  it("one sudden step is the closed form of the constant-heat-capacity gas", async () => {
    const r = await pistonRun(oracle, spec(10e5, 1));
    close(r.path[1]!.T, 300 * (1 + (R_GAS / CP) * 9));
    close(r.reversible!.T, 300 * Math.pow(10, R_GAS / CP));
    close(r.handSuddenT!, r.path[1]!.T);
    close(r.handReversibleT!, r.reversible!.T);
  });
  it("the first law of the last step closes, and the work is the change of internal energy", async () => {
    for (const n of [1, 2, 4, 8] as const) {
      const r = await pistonRun(oracle, spec(10e5, n));
      expect(Math.abs(r.firstLawResidual)).toBeLessThan(1e-6);
      close(r.work, (CP - R_GAS) * (r.path[n]!.T - 300), 1e-9);
    }
  });
  it("N steps decrease monotonically toward the reversible end; entropy is generated for every finite N", async () => {
    const T: number[] = [], S: number[] = [], W: number[] = [];
    for (const n of [1, 2, 4, 8] as const) {
      const r = await pistonRun(oracle, spec(10e5, n));
      T.push(r.path[n]!.T); S.push(r.Sgen); W.push(r.work);
    }
    for (let i = 1; i < T.length; i++) { expect(T[i]!).toBeLessThan(T[i - 1]!); expect(S[i]!).toBeLessThan(S[i - 1]!); expect(W[i]!).toBeLessThan(W[i - 1]!); }
    const rev = await pistonRun(oracle, spec(10e5, 8));
    expect(T[3]!).toBeGreaterThan(rev.reversible!.T);
    expect(Math.min(...S)).toBeGreaterThan(0);
    expect(W[3]!).toBeGreaterThan(rev.workReversible!);
    expect(workRatio(rev)!).toBeGreaterThan(1);
  });
  it("the reversible work is the least", async () => {
    const r = await pistonRun(oracle, spec(10e5, 1));
    expect(r.workReversible!).toBeLessThan(r.work);
    close(r.reversible!.S, r.start.S, 1e-12);
  });
  it("the pressures are of equal ratio and end exactly at P2", () => {
    const P = stepPressures(1e5, 16e5, 4);
    expect(P).toHaveLength(4);
    close(P[0]! / 1e5, 2); close(P[1]! / 1e5, 4); close(P[3]!, 16e5, 1e-15);
  });
  it("a reversible up and a reversible down return the start", async () => {
    const up = await pistonRun(oracle, spec(10e5, 1));
    const down = await pistonRun(oracle, { T1: up.reversible!.T, P1: 10e5, Pext: 1e5, steps: 1, volumeRatio: 1 });
    close(down.reversible!.T, 300, 1e-12);
  });
  it("free expansion keeps u, does no work and generates R ln(V2/V1) for an ideal gas", async () => {
    for (const ratio of [2, 5, 10]) {
      const r = await pistonRun(oracle, spec(0, 1, ratio));
      expect(Math.abs(r.work)).toBeLessThan(1e-6);
      close(r.path[1]!.T, 300, 1e-9);
      close(r.Sgen, R_GAS * Math.log(ratio), 1e-9);
      expect(Math.abs(r.volumeResidual!)).toBeLessThan(1e-9);
    }
  });
  it("sudden up then sudden down does not return to the start, and the entropy accounts close", async () => {
    const c = await pistonCycle(oracle, 280, 1.5e5, 9e5);
    expect(c.Tafter).toBeGreaterThan(280);
    expect(c.netWork).toBeGreaterThan(0);
    expect(c.up.Sgen).toBeGreaterThan(0); expect(c.down.Sgen).toBeGreaterThan(0);
    close(c.entropyWithHeat, c.SgenStrokes + c.SgenCooling, 1e-9);
    expect(c.SgenCooling).toBeGreaterThan(0);
  });
  it("the enthalpy target is the page's arithmetic on two engine numbers", async () => {
    const r = await pistonRun(oracle, spec(10e5, 1));
    close(suddenStepEnthalpy(r.start, 10e5), r.start.H + 9e5 * r.start.v);
  });
});

describe("(b) the engine's text", () => {
  const ops: PistonOp[] = [
    { name: "a", kind: "point", T: 300, P: 1e5 },
    { name: "b", kind: "ps", P: 10e5, fromT: 300, fromP: 1e5 },
    { name: "c", kind: "ph", P: 10e5, H: 22496.2336184586 },
  ];
  it("writes propertyPoint and flashSpec operations with units", () => {
    const t = pistonOperationsText(ops);
    expect(t).toContain("type propertyPoint");
    expect(t).toContain("pair PS");
    expect(t).toContain("pair PH");
    expect(t).toContain("H 22496.233618459 J/mol");
    expect(t).toContain("P 10.0000000000 bar");
    expect(t.match(/composition \{ N2 1; \}/g)).toHaveLength(3);
    expect(t.split("{").length).toBe(t.split("}").length);
  });
  it("the witness is the case the tool reads", () => {
    expect(PISTON_WITNESS).toBe("props/thermo/piston01_adiabatic_n2");
    const dict = read(`tutorials/${PISTON_WITNESS}/system/propsDict`);
    expect(dict).toMatch(/^operations\s*$/m);
    for (const n of ["start", "revUp", "suddenUp", "revDown", "suddenDown"]) expect(dict).toMatch(new RegExp(`name\\s+${n};`));
  });
});

// ---- the golden rows of the witness ----------------------------------------------------

function golden(): (op: string, key: string) => number {
  const rows = new Map<string, number>();
  for (const l of read(`tutorials/${PISTON_WITNESS}/expected`).split("\n")) {
    const m = /^diag\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
    if (m) rows.set(`${m[1]} ${m[2]}`, Number(m[3]));
  }
  return (op, key) => {
    const v = rows.get(`${op} ${key}`);
    if (v === undefined) throw new Error(`golden row '${op} ${key}' is missing`);
    return v;
  };
}

describe("(c) the golden rows of the witness hold the identities of the page", () => {
  const g = golden();
  const u = (op: string, v: number): number => g(op, "H_real") - g(op, "P") * v;
  it("the first law of the sudden step closes on the engine's numbers", () => {
    const u1 = g("start", "H_real") - g("start", "P") * g("start", "v_molar");
    const u2 = g("suddenUpEnd", "H_real") - g("suddenUpEnd", "P") * g("suddenUpEnd", "v_molar");
    const resid = u2 - u1 + g("suddenUpEnd", "P") * (g("suddenUpEnd", "v_molar") - g("start", "v_molar"));
    expect(Math.abs(resid)).toBeLessThan(1e-3);
    expect(u("start", g("start", "v_molar"))).toBeGreaterThan(-1e6);
  });
  it("the reversible end keeps the entropy; the sudden end generates it", () => {
    expect(Math.abs(g("revUp", "S") - g("start", "S_real"))).toBeLessThan(1e-6);
    expect(g("suddenUp", "S") - g("start", "S_real")).toBeGreaterThan(5);
    expect(g("suddenUp", "T")).toBeGreaterThan(g("revUp", "T"));
  });
  it("the reversible way back returns to the start; the sudden way back does not", () => {
    expect(Math.abs(g("revDown", "T") - g("start", "T"))).toBeLessThan(1e-4);
    expect(g("suddenDown", "T")).toBeGreaterThan(g("start", "T") + 50);
    expect(g("suddenDown", "S") - g("revUp", "S")).toBeGreaterThan(5);
  });
  it("the typed H of the sudden step is the page's relation applied to the start", () => {
    const H = g("start", "H_real") + (g("suddenUp", "P") - g("start", "P")) * g("start", "v_molar");
    expect(Math.abs(g("suddenUp", "H") - H)).toBeLessThan(1e-3);
  });
});

// ---- the predict field -------------------------------------------------------------------

describe("(d) the predict field", () => {
  it("prints both numbers and their difference, and only that", () => {
    const l = predictionLine(578, 1030.17, "K")!;
    expect(l).toContain("Prediction 578 K");
    expect(l).toContain("the engine gives 1030 K");
    expect(l).toContain("the difference is 452.2 K");
    expect(l).not.toMatch(/correct|wrong|well done|score|close|right/i);
  });
  it("reveals the engine's value when nothing was typed, and nothing when there is no value", () => {
    expect(predictionLine(null, 575.59, "K")).toBe("Engine: 575.6 K.");
    expect(predictionLine(580, null, "K")).toBeNull();
  });
  it("a typed number is not an input of any computed value", () => {
    expect(pistonSpecFor(10, "1", 5)).toEqual({ T1: 300, P1: 1e5, Pext: 10e5, steps: 1, volumeRatio: 5 });
  });
});

// ---- the page ------------------------------------------------------------------------------

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

async function runs(): Promise<ExperimentRuns> {
  const L = PISTON_PROBLEM.lots, C = PISTON_PROBLEM.cycle;
  return {
    piston: await pistonRun(oracle, spec(10e5, 1)),
    lots: await pistonRun(oracle, { T1: L.T1, P1: L.P1 * 1e5, Pext: L.P2 * 1e5, steps: L.N, volumeRatio: 1 }),
    once: await pistonRun(oracle, { T1: L.T1, P1: L.P1 * 1e5, Pext: L.P2 * 1e5, steps: 1, volumeRatio: 1 }),
    cycle: await pistonCycle(oracle, C.T1, C.P1 * 1e5, C.Phigh * 1e5),
  };
}

describe("(e) the page", async () => {
  const R = await runs();
  const raw = wrap(createElement(ThermoExperimentsTool as FC<{ runs?: ExperimentRuns }>, { runs: R })), h = text(raw);
  it("is a handbook chapter whose first block states the balances, not a question", () => {
    expect(EXPERIMENTS_OPENING.trim().endsWith("?")).toBe(false);
    expect(EXPERIMENTS_STEPS[0]!.title).toBe("The piston and its two balances");
    const blocks = experimentsBlocks({ piston: null, tank: null, throttle: null, boil: null, problems: null });
    expect(blocks.map((b) => b.id)).toEqual(["balances", "sudden-step", "experiment-piston", "lots", "free-expansion", "tank-balances", "lever-rule", "experiment-tank", "valve-balances", "experiment-valve", "boiling-range", "experiment-boil", "problems"]);
    expect(h).toContain("Limits and sources");
  });
  it("draws the experiment's parts: apparatus, predict, move, read, balance strip", () => {
    expect(raw).toContain('data-card="apparatus-piston"');
    expect(raw).toContain('data-piston-figure=""');
    expect(raw).toContain('data-ts-sketch=""');
    expect(raw).toContain('data-predict="piston"');
    expect(raw).toContain('data-section="move"');
    expect(raw).toContain('data-piston-table=""');
    expect(raw).toContain('data-balance-strip=""');
    expect(raw.match(/data-balance-line="/g)).toHaveLength(2);
    expect(h).toContain("All the weights for 10 bar are dropped on the piston at once");
    expect(raw.match(/data-number-of="engine"/g)!.length).toBeGreaterThan(3);
    expect(raw.match(/data-number-of="page"/g)!.length).toBeGreaterThan(5);
  });
  it("every number of the figure carries its unit", () => {
    for (const u of [" K", " bar", " L/mol"]) expect(h).toContain(u);
  });
  it("the balance strip evaluates the surviving lines with the numbers read", () => {
    const c = chosenPath(R.piston!, "1");
    const lines = pistonBalanceLines(R.piston!, c);
    expect(lines[0]!.struck[0]!.term).toBe("q");
    expect(lines[0]!.surviving).toContain("J/mol");
    expect(lines[1]!.surviving).toContain("J/(mol K)");
    expect(c.work).toBeGreaterThan(0);
  });
  it("draws two open problems, the solution apart and folded, and no multiple choice", () => {
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(PISTON_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(PISTON_PROBLEMS.length + 6);   // the tank's two, the valve's two and the boiling charge's two follow
    //  the only radios are the experiments' own knobs (the number of lots, the fill of the tank), never a question
    expect(raw.match(/type="radio"/g)?.length ?? 0).toBe(PISTON_KNOBS.steps.length + 1 + 3 + 3 + 3);
    expect(raw).not.toContain("data-lesson-quiz");
    expect(raw).not.toContain("Check your understanding");
    const sol = problemSolutions(R);
    for (const p of PISTON_PROBLEMS) {
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(5);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
      for (const l of sol[p.n]!.lines) expect(l, `problem ${p.n}`).not.toContain("—");
    }
    //  each problem is on a new state, not the experiment's default
    expect(PISTON_PROBLEM.lots.T1).not.toBe(PISTON_KNOBS.T1);
    expect(PISTON_PROBLEM.cycle.T1).not.toBe(PISTON_KNOBS.T1);
  });
  it("problem 1's paper solution: the constant-heat-capacity gas gives the same numbers as the oracle", () => {
    const sol = problemSolutions(R)[1]!.lines.join(" ");
    const L = PISTON_PROBLEM.lots;
    const rr = Math.pow(L.P2 / L.P1, 0.5);
    const T1 = L.T1 * (1 + (R_GAS / L.cp) * (rr - 1));
    expect(sol).toContain(`${Number(T1.toPrecision(5))} K after the first lot`);
  });
  it("without runs it still draws the chapter and says the engine is computing", () => {
    const e = text(wrap(createElement(ThermoExperimentsTool as FC<{ runs?: ExperimentRuns }>,
      { runs: { piston: null, lots: null, once: null, cycle: null } })));
    expect(e).toContain("The engine is computing the states of the cylinder");
    expect(e).toContain("Problem 1");
  });
  it("states its limits, the reference to the design and the equation of state", () => {
    expect(EXPERIMENTS_LIMITS.map((l) => l.id)).toContain("path-not-states");
    expect(EXPERIMENTS_LIMITS.map((l) => l.id)).toContain("heat-capacity-range");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, in the Thermodynamics family, followed by the Gibbs chapter, and opens its Theory section", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "thermo-experiments")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(EXPERIMENTS_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "thermodynamics")!;
    expect(fam.steps[fam.steps.length - 1]!.tool).toBe("gibbs-chemical-potential");
    expect(familyOf("thermo-experiments")?.id).toBe("thermodynamics");
  });
  it("its Theory Guide section and subsection exist", () => {
    const tg = read("docs/theoryGuide.tex");
    expect(tg).toContain(`\\label{${EXPERIMENTS_THEORY_LABEL}}`);
    expect(tg).toContain("\\label{sec:closed-adiabatic-step}");
  });
  it("the slider stays where the sudden path stays below 1200 K", () => {
    const hi = 300 * (1 + (R_GAS / 29.176) * (PISTON_KNOBS.PextMax_bar / PISTON_KNOBS.P1_bar - 1));
    expect(hi).toBeLessThan(1200);
    expect(PISTON_KNOBS.PextMin_bar).toBe(0);
  });
});
