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
  reactorBalances -- the chapter "Mole and energy balances of a chemical
  reactor", the first chapter of the Reactors family (tool id
  `reactor-balances`; BACKLOG C674).

  WHAT IS HELD.
    (a) the chapter as data: eight sections in a handbook's order, the balance
        before any reactor; no section opens on a question;
    (b) the figures: the three ideal reactors with their balances, and the
        industrial variants, every chapter they name a chapter of the family;
    (c) the engine reading, on the GOLDEN rows of the three witnesses
        (tutorials/steady/reactors/{cstr01_first_order, pfr01_first_order,
        pfr04_adiabatic}/expected and their 0/feed): the kpi names the page
        reads are names CSTR.cpp and PFR.cpp publish; the stoichiometry typed
        on the page is that of the cases; the tank's extent closes the balance
        of every species; the closed forms reproduce the engine's
        conversions; the duty is the extent times the heat of reaction;
    (d) the four problems' solutions close;
    (e) the page: the three runs drawn with their origin marks, the problems
        with the solution apart from the statement, no multiple choice;
    (f) the wiring: registry entry, first step of the family, the family's
        order, theory label present in the Theory Guide.

  THE GOLDEN ROWS CARRY NO OUTLET COMPOSITION.  The outlet stream of each
  synthetic run is the authored feed moved by the golden conversion along the
  case's stoichiometry.  The tank's balance is still a test, because the
  extent it is closed with is a separate golden row (xi_mol_per_s).  The
  adiabatic case has no golden conversion: X_ADIABATIC below was read once
  from a run of the engine (2026-12-12) and only exercises the arithmetic.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_FAMILIES, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import {
  IDEAL_REACTORS, REACTOR_THEORY_LABEL, REACTOR_VARIANTS, ReactorBalancesTool, problemSolutions, reactorBlocks,
  type ReactorRuns,
} from "../src/ui/methods/ReactorBalancesTool.js";
import {
  REACTOR_LIMITS, REACTOR_OPENING, REACTOR_PROBLEM, REACTOR_PROBLEMS, REACTOR_STEPS,
} from "../src/ui/methods/reactorBalancesLesson.js";
import {
  EXCESS_WITNESS, PARALLEL_WITNESS, SELECTIVITY_SPECIES, SERIES_TANK_WITNESS, SERIES_TUBE_WITNESS,
  excessFacts, yieldFacts,
} from "../src/ui/methods/reactorYieldFacts.js";
import {
  ADIABATIC_WITNESS, CSTR_WITNESS, LIMITING, PFR_WITNESS, REACTOR_STREAMS, REACTOR_UNIT, STOICHIOMETRY,
  adiabaticFacts, batchTime, cstrConversion, pfrConversion, reactorFacts,
  solveBatch, solveExcess, solveHeat, solveTank, solveTube, solveYield,
} from "../src/ui/methods/reactorBalancesFacts.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");

/** The golden rows of a witness: "kind name key" -> value. */
function golden(witness: string): Map<string, number> {
  const g = new Map<string, number>();
  for (const l of read(`tutorials/${witness}/expected`).split("\n")) {
    const m = /^(\w+)\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
    if (m) g.set(`${m[1]} ${m[2]} ${m[3]}`, Number(m[4]));
  }
  return g;
}
const kpi = (g: Map<string, number>, k: string): number => {
  const v = g.get(`kpi ${REACTOR_UNIT} ${k}`);
  if (v === undefined) throw new Error(`no golden kpi ${k}`);
  return v;
};

/** The authored molar flows of a witness's 0/feed, kmol/h. */
function authoredFeed(witness: string): Record<string, number> {
  const raw = read(`tutorials/${witness}/0/feed`).replace(/\/\*[\s\S]*?\*\//g, "");
  const blk = /componentMolarFlows\s*\{([^}]*)\}/.exec(raw)![1]!;
  const out: Record<string, number> = {};
  for (const m of blk.matchAll(/(\w+)\s+([-+0-9.eE]+)\s+kmol\/h/g)) out[m[1]!] = Number(m[2]);
  return out;
}

const X_ADIABATIC = 0.7362505716; // read once from a run of pfr04_adiabatic; not a golden row

/** A RunResult of GOLDEN kpis, the authored feed, and the outlet as the feed moved by X along the stoichiometry. */
function goldenRun(witness: string, X?: number): RunResult {
  const g = golden(witness);
  const kp: Record<string, number> = {};
  for (const [k, v] of g) if (k.startsWith(`kpi ${REACTOR_UNIT} `)) kp[k.split(" ")[2]!] = v;
  const feed: Record<string, number> = { aceticAcid: 0, ethanol: 0, ethylAcetate: 0, water: 0, ...authoredFeed(witness) };
  const conv = X ?? kpi(g, "X_limiting");
  const moved = feed[LIMITING]! * conv; // kmol/h reacted
  const out = Object.fromEntries(Object.entries(feed).map(([c, v]) => [c, v + (STOICHIOMETRY[c] ?? 0) * moved]));
  const tot = (f: Record<string, number>): number => Object.values(f).reduce((a, b) => a + b, 0);
  const frac = (f: Record<string, number>): Record<string, number> =>
    Object.fromEntries(Object.entries(f).map(([c, v]) => [c, v / tot(f)]));
  const s = (name: string, f: Record<string, number>, T: number) =>
    ({ name, role: "feed" as const, F: tot(f) / 3600, T, P: 101325, composition: frac(f), H_kW: 0 });
  return {
    status: "done", log: "", convergence: [], kpis: { [REACTOR_UNIT]: kp },
    streams: [
      s(REACTOR_STREAMS.feed, feed, g.get("stream feed T")!),
      s(REACTOR_STREAMS.out, out, g.get("stream reactorOut T")!),
    ],
  } as unknown as RunResult;
}

const RUNS: ReactorRuns = {
  cstr: goldenRun(CSTR_WITNESS), pfr: goldenRun(PFR_WITNESS), adiabatic: goldenRun(ADIABATIC_WITNESS, X_ADIABATIC),
};

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: ReactorRuns | null): string =>
  wrap(createElement(ReactorBalancesTool as FC<{ results?: ReactorRuns | null }>, { results: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const SECTIONS = [
  "Mole balance of a species on a reacting volume",
  "Stoichiometry, extent of reaction and conversion",
  "Excess, yield and selectivity",
  "Batch reactor",
  "Continuous stirred-tank reactor",
  "Plug-flow reactor",
  "Energy balance and the adiabatic temperature rise",
  "Industrial reactors and the chapters that treat them",
  "Example: one reaction in a stirred tank and in a tube",
] as const;

const FAMILY = ["reactor-balances", "how-do-we-know-k", "levenspiel", "reactor-ladder", "approach-to-equilibrium",
  "optimal-temperature", "limiting-reactant", "heat-of-reaction", "vanheerden", "operating-window", "thiele", "methane-assembly"] as const;
// C674 S1: fluidised-beds is fluid-particle mechanics and lives in Unit operations; the branch is one
// `sequence` whose last development is the mechanism of a reaction network.

describe("(a) the chapter as data", () => {
  it("has nine sections in a handbook's order, the balance before any reactor", () => {
    expect(REACTOR_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(REACTOR_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = reactorBlocks({ figure: null, variants: null, tank: null, tube: null, batch: null, adiabatic: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the reacting volume and its balance, not on a model menu or a chart", () => {
    expect(REACTOR_OPENING.startsWith("A chemical reactor is a volume in which species are formed and consumed by reaction")).toBe(true);
    expect(REACTOR_OPENING).toContain("the molar flow that enters, less the molar flow that leaves, plus the amount generated");
    expect(/reactor models|Levenspiel|plot/i.test(REACTOR_OPENING)).toBe(false);
  });
  it("the first equation is the general balance, and each ideal reactor has its design equation", () => {
    expect(REACTOR_STEPS[0]!.formula).toBe(String.raw`F_{j0} - F_j + \int_V r_j\,\mathrm{d}V = \frac{\mathrm{d}N_j}{\mathrm{d}t}`);
    expect(REACTOR_STEPS[3]!.formula).toContain(String.raw`t = N_{A0}\int_0^X`);
    expect(REACTOR_STEPS[4]!.formula).toContain(String.raw`V = \frac{F_{A0}\,X}{(-r_A)_\mathrm{out}}`);
    expect(REACTOR_STEPS[5]!.formula).toContain(String.raw`V = F_{A0}\int_0^X`);
    expect(REACTOR_STEPS[6]!.formula).toContain(String.raw`\Delta T_\mathrm{ad}`);
    expect(REACTOR_STEPS[5]!.leadsTo?.tool).toBe("levenspiel");
  });
  it("is written as a handbook: no section opens on a question, no list of objectives", () => {
    for (const s of REACTOR_STEPS) {
      expect(s.body.split(/(?<=[.?])\s/)[0]!.endsWith("?"), s.title).toBe(false);
      expect(/you will learn|objectives|by the end of/i.test(s.body), s.title).toBe(false);
    }
  });
  it("every limit has a body", () => {
    for (const l of REACTOR_LIMITS) expect(l.body.length, l.id).toBeGreaterThan(40);
  });
});

describe("(b) the figures", () => {
  it("the first figure carries the three ideal reactors, each with its balance and design equation", () => {
    expect(IDEAL_REACTORS.map((r) => r.id)).toEqual(["batch", "cstr", "pfr"]);
    expect(IDEAL_REACTORS[0].balance).toBe("dN_j/dt = r_j V");
    expect(IDEAL_REACTORS[1].balance).toBe("F_{j0} − F_j + r_j V = 0");
    expect(IDEAL_REACTORS[2].balance).toBe("dF_j/dV = r_j");
    const h = text(draw(null));
    expect(h).toContain("in − out + generation = accumulation");
    expect(h).toContain("Mole balance of species j on a reacting volume (top) and its three ideal forms (bottom)");
    expect(h).toContain("mol/(m³ s)");
  });
  it("the variants name homogeneous, fixed-bed, fluidised, multiphase and semibatch reactors", () => {
    expect(REACTOR_VARIANTS.map((v) => v.id)).toEqual(
      ["batch", "semibatch", "cstr", "tube", "fixed-adiabatic", "multitubular", "fluidised", "gas-liquid"]);
    const thermal = REACTOR_VARIANTS.map((v) => v.thermal).join(" ");
    for (const w of ["adiabatic", "cooled", "jacket"]) expect(thermal).toContain(w);
  });
  it("every chapter a variant names is a live chapter of the Reactors family, under the family's label", () => {
    const fam = METHOD_FAMILIES.find((f) => f.id === "reactors")!;
    for (const v of REACTOR_VARIANTS) for (const c of v.chapters) {
      const step = fam.steps.find((s) => s.tool === c.tool);
      // C674 S1: the fluidised-bed chapter is read from this page but lives in Unit operations.
      if (c.tool === "fluidised-beds") { expect(step, c.tool).toBeUndefined(); continue; }
      expect(step, `${v.id}: ${c.tool}`).toBeDefined();
      expect(step!.label, c.tool).toBe(c.label);
    }
    const h = text(draw(null));
    expect(h).toContain("not treated in this family");
    expect(REACTOR_VARIANTS.filter((v) => v.chapters.length === 0).map((v) => v.id)).toEqual(["semibatch", "gas-liquid"]);
  });
});

describe("(c) the engine reading, on the witnesses' golden rows", () => {
  const tube = reactorFacts(RUNS.pfr);
  const tank = reactorFacts(RUNS.cstr, tube.dHrxn_kJmol);
  const gT = golden(CSTR_WITNESS), gP = golden(PFR_WITNESS);
  it("the kpi names the page reads are names the units publish, and golden rows", () => {
    const cstr = read("src/unitOperations/reactor/CSTR.cpp"), pfr = read("src/unitOperations/reactor/PFR.cpp");
    for (const k of ["V_R", "tau_s", "k", "Da_kTau", "xi_mol_per_s", "X_limiting", "Q_kW"]) {
      expect(cstr, k).toContain(`kpis_["${k}"]`);
      expect(gT.has(`kpi ${REACTOR_UNIT} ${k}`), k).toBe(true);
    }
    expect(cstr).toContain('kpis_["minus_r_" + limiting]');
    expect(gT.has(`kpi ${REACTOR_UNIT} minus_r_${LIMITING}`)).toBe(true);
    for (const k of ["V_R", "tau_s", "Da_kTau", "X_limiting", "dHrxn_kJ_per_mol", "Q_kW"]) {
      expect(pfr, k).toContain(`kpis_["${k}"]`);
      expect(gP.has(`kpi ${REACTOR_UNIT} ${k}`), k).toBe(true);
    }
    expect(pfr).toContain('kpis_["dT_rise"]');
    expect(golden(ADIABATIC_WITNESS).has(`kpi ${REACTOR_UNIT} dT_rise`)).toBe(true);
  });
  it("the three cases carry one reaction and one feed, and the page's stoichiometry is theirs", () => {
    const rx = (w: string): string => read(`tutorials/${w}/constant/reactions`);
    for (const w of [CSTR_WITNESS, PFR_WITNESS, ADIABATIC_WITNESS]) {
      for (const [c, nu] of Object.entries(STOICHIOMETRY))
        expect(rx(w), `${w} ${c}`).toMatch(new RegExp(`component\\s+${c};\\s+nu\\s+${nu};`));
      expect(rx(w)).toMatch(new RegExp(`limitingReactant\\s+${LIMITING};`));
      expect(authoredFeed(w)).toEqual(authoredFeed(CSTR_WITNESS));
    }
    expect(kpi(gT, "V_R")).toBe(kpi(gP, "V_R"));
    expect(kpi(gT, "tau_s")).toBeCloseTo(kpi(gP, "tau_s"), 9);
  });
  it("the tank: the engine's extent closes the balance of every species", () => {
    expect(tank.xiFrom).toBe("engine");
    expect(tank.rows.length).toBe(4);
    expect(tank.FA0).toBeCloseTo(0.5 * 1000 / 3600, 9);
    for (const r of tank.rows) expect(Math.abs(r.residual!) / tank.FA0!, r.species).toBeLessThan(1e-6);
    expect(tank.X_streams).toBeCloseTo(kpi(gT, "X_limiting"), 10);
    expect(tank.rateTimesV! / tank.xi!).toBeCloseTo(1, 6);
  });
  it("the tube publishes no extent: the page takes it from ethanol and says so", () => {
    expect(tube.xi_kpi).toBeNull();
    expect(tube.xiFrom).toBe("page");
    expect(tube.xi).toBeCloseTo(tube.FA0! * kpi(gP, "X_limiting"), 10);
    expect(tube.worstResidual!).toBeLessThan(1e-12);
  });
  it("the closed forms reproduce the engine's conversions", () => {
    expect(cstrConversion(kpi(gT, "Da_kTau"))).toBeCloseTo(kpi(gT, "X_limiting"), 6);
    expect(pfrConversion(kpi(gP, "Da_kTau"))).toBeCloseTo(kpi(gP, "X_limiting"), 6);
    expect(kpi(gP, "X_limiting")).toBeGreaterThan(kpi(gT, "X_limiting"));
    // at constant density the batch time for the tube's conversion is the tube's space time
    const k = kpi(gP, "Da_kTau") / kpi(gP, "tau_s");
    expect(batchTime(k, kpi(gP, "X_limiting")) / kpi(gP, "tau_s")).toBeCloseTo(1, 5);
    expect(k).toBeCloseTo(kpi(gT, "k"), 9);
  });
  it("the duty is the extent times the heat of reaction, in both isothermal runs", () => {
    expect(tube.Q_fromExtent! / kpi(gP, "Q_kW")).toBeCloseTo(1, 4);
    expect(tank.dHrxn_kJmol).toBeNull();
    expect(tank.Q_fromExtent! / kpi(gT, "Q_kW")).toBeCloseTo(1, 4);
  });
  it("the adiabatic tube: the rise per unit conversion and the heat capacity it implies", () => {
    const f = reactorFacts(RUNS.adiabatic, tube.dHrxn_kJmol);
    const a = adiabaticFacts(f, tube.dHrxn_kJmol);
    expect(a.dT).toBeCloseTo(kpi(golden(ADIABATIC_WITNESS), "dT_rise"), 9);
    expect(a.X).toBeCloseTo(X_ADIABATIC, 9);
    expect(a.perUnitConversion).toBeCloseTo(a.dT! / X_ADIABATIC, 9);
    expect(a.cpImplied! * a.perUnitConversion!).toBeCloseTo(-tube.dHrxn_kJmol! * 1000 * 0.5, 6);
    expect(a.cpImplied!).toBeGreaterThan(80);   // J/(mol K): a liquid of small organic molecules
    expect(a.cpImplied!).toBeLessThan(200);
  });
  it("no run, no numbers", () => {
    const e = reactorFacts(null);
    expect([e.X_kpi, e.xi, e.FA0, e.X_streams, e.worstResidual, e.Q_fromExtent]).toEqual([null, null, null, null, null, null]);
    expect(e.rows).toEqual([]);
    expect(adiabaticFacts(e, null).perUnitConversion).toBeNull();
  });
});

describe("(d) the problems", () => {
  const B = REACTOR_PROBLEM;
  it("problem 1: the batch time, and twice it for 0.99", () => {
    const b = solveBatch();
    expect(b.t).toBeCloseTo(191.882, 2);
    expect(b.tHigh / b.t).toBeCloseTo(2, 9);
    expect(1 - Math.exp(-B.k * b.t)).toBeCloseTo(B.X, 12);
    expect(b.wrong).toBeLessThan(b.t / 2);
  });
  it("problem 2: the tank's mole balance closes, and two tanks reach the same conversion in less volume", () => {
    const k = solveTank();
    expect(k.FA0).toBeCloseTo(3.0, 12);
    expect(k.V).toBeCloseTo(1.125, 9);
    expect(k.FA0 - k.FA0 * (1 - B.X) - k.rateOut * k.V).toBeCloseTo(0, 9); // in - out + r V
    expect(1 - 1 / (1 + B.k * k.tau2) ** 2).toBeCloseTo(B.X, 12);
    expect(k.V2).toBeCloseTo(0.5406, 3);
    expect(k.V2).toBeLessThan(k.V);
    expect(k.V / k.wrong).toBeCloseTo(10, 9);
  });
  it("problem 3: the tube is smaller than the tank and its space time is the batch time", () => {
    const u = solveTube();
    expect(u.V).toBeCloseTo(0.28782, 4);
    expect(u.tau).toBeCloseTo(solveBatch().t, 12);
    expect(u.ratio).toBeCloseTo(3.909, 2);
    expect(u.tubes).toBe(98);
    expect(u.tubes * u.oneTube).toBeGreaterThanOrEqual(u.V);
  });
  it("problem 4: the adiabatic rise and the isothermal duty", () => {
    const h = solveHeat();
    expect(h.dTad).toBeCloseTo(59.524, 2);
    expect(h.Tout).toBeCloseTo(60 + 0.9 * 59.5238, 2);
    expect(h.Q).toBeCloseTo(-202.5, 9);
    // energy balance: the heat released heats the stream by dT at rho cp v0
    expect(-h.Q).toBeCloseTo(B.rho * B.cp * (B.v0 / 1000) * h.dT, 6);
  });
});

describe("(e) the page", () => {
  const raw = draw(RUNS);
  const h = text(raw);
  it("draws the three engine runs with their numbers and says whose each number is", () => {
    expect(h).toContain("Run 3. Isothermal stirred tank (engine run)");
    expect(h).toContain("Run 4. Isothermal plug-flow reactor of the same volume (engine run)");
    expect(h).toContain("Run 5. The same tube, adiabatic (engine run)");
    expect(h).toContain("computed now by Choupo");
    expect(h).toContain(String(Number(kpi(golden(CSTR_WITNESS), "X_limiting").toPrecision(5))));
    expect(h).toContain(String(Number(kpi(golden(PFR_WITNESS), "X_limiting").toPrecision(5))));
    expect(h).toContain(String(Number(kpi(golden(ADIABATIC_WITNESS), "dT_rise").toPrecision(4))));
  });
  it("closes the mole balance on screen: four species per isothermal run, in, out, generation, residual", () => {
    expect(raw.match(/data-species-balance="(cstr|pfr)"/g)?.length).toBe(2);
    expect(raw.match(/data-species="/g)?.length).toBe(8);
    expect(h).toContain("in − out + generation (mol/s)");
    expect(raw.match(/data-residual=""/g)?.length).toBe(8);
  });
  it("marks the batch time as the page's closed form, not a run", () => {
    expect(h).toContain("The batch reactor for the same conversion (closed form of the page)");
    expect(h).toContain("no batch run stands behind this number");
  });
  it("without a run it draws dashes and no balance rows", () => {
    const e = draw(null);
    expect(e).not.toContain('data-species="');
    expect(text(e)).toContain("The balance is written here when the engine run has ended.");
  });
  it("draws four open problems, the solution apart from the statement, and no multiple choice", () => {
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(REACTOR_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(REACTOR_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(raw).not.toContain("Check your understanding");
    const sol = problemSolutions();
    for (const p of REACTOR_PROBLEMS) {
      expect(p.statement).not.toContain(sol[p.n]!.lines[sol[p.n]!.lines.length - 1]!);
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
    }
    expect(REACTOR_PROBLEMS.map((p) => p.title)).toEqual(
      ["Batch time", "Volume of a stirred tank", "Volume of a tubular reactor", "Adiabatic temperature rise and cooling duty",
        "Excess of one reactant", "Yield and selectivity"]);
    expect(sol[1]!.lines.join(" ")).toContain("191.9 s");
    expect(sol[2]!.lines.join(" ")).toContain("1.125 m³");
    expect(sol[3]!.lines.join(" ")).toContain("98 tubes");
    expect(sol[4]!.lines.join(" ")).toContain("59.5 K");
    // C771: problem 5, CO + 2 H2 -> CH3OH, 280 mol/s of H2 against a need of 200
    expect(sol[5]!.lines.join(" ")).toContain("40.0 %");
    expect(sol[5]!.lines.join(" ")).toContain("0.357");
    const ex5 = solveExcess();
    expect(ex5.CO + ex5.MeOH).toBeCloseTo(REACTOR_PROBLEM.exCO, 12);
    expect(ex5.H2 - (REACTOR_PROBLEM.exH2 - 2 * ex5.MeOH)).toBeCloseTo(0, 12);
    // C771: problem 6, Y = S X and the mole balance of one-for-one reactions closes
    const y6 = solveYield();
    expect(y6.Y).toBeCloseTo(y6.S * y6.X, 14);
    expect(y6.closure).toBe(0);
    expect([y6.X, y6.Y, y6.S].map((v) => Number(v.toPrecision(3)))).toEqual([0.8, 0.5, 0.625]);
  });
  it("ends with Limits and sources", () => {
    expect(h).toContain("Limits and sources");
    expect(h).toContain("Chemical Reaction Engineering");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool and the first chapter of the Reactors family", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "reactor-balances")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(REACTOR_THEORY_LABEL);
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "levenspiel")!.discipline);
    expect(familyOf("reactor-balances")?.id).toBe("reactors");
  });
  it("the family is in a handbook's order and every chapter is a live tool", () => {
    const fam = METHOD_FAMILIES.find((x) => x.id === "reactors")!;
    expect(fam.steps.map((s) => s.tool)).toEqual([...FAMILY]);
    expect(fam.steps.map((s) => s.label)).toEqual(
      ["Balances", "Rate constants", "Sizing", "Models", "Equilibrium limit", "Temperature program", "Feed ratio", "Heat of reaction", "Stability", "Operating windows", "Pellet", "Mechanism"]);
    for (const s of fam.steps) expect(METHOD_TOOLS.find((m) => m.id === s.tool)?.status, s.tool).toBe("live");
    expect(fam.intro.startsWith("The mole balance of a species on a reacting volume")).toBe(true);
    // thermodynamics keeps its own pages
    for (const id of ["reaction-enthalpy", "standard-state", "equilibrium-landscapes", "declared-pathways", "claus-gibbs"])
      expect(fam.steps.some((s) => s.tool === id), id).toBe(false);
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${REACTOR_THEORY_LABEL}}`);
  });
});

// ---- C771: excess, yield and selectivity, on four more shipped cases ----------

/** Outlet flows (kmol/h) read once from a run of each case on 2026-12-19 (the `converged/product` file the
 *  engine writes); the sum of each is held to the case's golden F_out row below, so a changed case fails here. */
const OUTLET_KMOL_H: Record<string, Record<string, number>> = {
  [SERIES_TANK_WITNESS]: { compA: 0.3096969862, compB: 0.3726505954, compC: 0.04153121286 },
  [SERIES_TUBE_WITNESS]: { compA: 0.1076400331, compB: 0.4969880556, compC: 0.03842792453 },
  [PARALLEL_WITNESS]: { compA: 0.2, compB: 0.36, compC: 0.12 },
  [EXCESS_WITNESS]: { toluene: 25, H2: 225, benzene: 75, CH4: 75 },
};

function yieldRun(witness: string): RunResult {
  const g = golden(witness);
  const feed = authoredFeed(witness), out = OUTLET_KMOL_H[witness]!;
  const tot = (f: Record<string, number>): number => Object.values(f).reduce((a, b) => a + b, 0);
  const frac = (f: Record<string, number>): Record<string, number> =>
    Object.fromEntries(Object.entries(f).map(([c, v]) => [c, v / tot(f)]));
  const s = (name: string, f: Record<string, number>) =>
    ({ name, role: "feed" as const, F: tot(f) / 3600, T: g.get(`stream ${name} T`)!, P: 101325, composition: frac(f), H_kW: 0 });
  const kp: Record<string, number> = {};
  for (const [k, v] of g) if (k.startsWith(`kpi ${REACTOR_UNIT} `)) kp[k.split(" ")[2]!] = v;
  return {
    status: "done", log: "", convergence: [], kpis: { [REACTOR_UNIT]: kp },
    streams: [s("feed", feed), s("product", out)],
  } as unknown as RunResult;
}

describe("(g) excess, yield and selectivity (C771)", () => {
  it("the outlet flows read from the engine sum to each case's golden F_out and close the element count", () => {
    for (const w of [SERIES_TANK_WITNESS, SERIES_TUBE_WITNESS, PARALLEL_WITNESS]) {
      const sum = Object.values(OUTLET_KMOL_H[w]!).reduce((a, b) => a + b, 0);
      expect(sum, w).toBeCloseTo(golden(w).get("kpi reactor F_out_kmol_h")!, 6);
    }
    const hda = Object.values(OUTLET_KMOL_H[EXCESS_WITNESS]!).reduce((a, b) => a + b, 0);
    expect(hda).toBeCloseTo(golden(EXCESS_WITNESS).get("kpi reactor F_out_kmol_h")!, 9);
  });
  it("the cases' first step is 5 compA -> 3 compB, as the page types it", () => {
    const rx = read("tutorials/steady/reactors/cstr03_series_selectivity/constant/reactions");
    expect(rx).toMatch(/component compA;\s+nu -5;/);
    expect(rx).toMatch(/component compB;\s+nu\s+3;/);
    expect(SELECTIVITY_SPECIES).toMatchObject({ nuA: 5, nuD: 3 });
    const hda = read("tutorials/steady/reactors/conversion01_hda/constant/reactions");
    expect(hda).toMatch(/limitingReactant\s+toluene;/);
  });
  it("the tube gives more B than the tank at the same volume, and Y = S X in every case", () => {
    const tank = yieldFacts(yieldRun(SERIES_TANK_WITNESS)), tube = yieldFacts(yieldRun(SERIES_TUBE_WITNESS));
    const par = yieldFacts(yieldRun(PARALLEL_WITNESS));
    expect(tank.X!).toBeCloseTo(0.69030, 4); expect(tube.X!).toBeCloseTo(0.89236, 4);
    expect(tank.Y!).toBeCloseTo(0.62108, 4); expect(tube.Y!).toBeCloseTo(0.82831, 4);
    expect(tank.S_A!).toBeCloseTo(0.89969, 4); expect(tube.S_A!).toBeCloseTo(0.92824, 4);
    expect(tank.S_DU!).toBeCloseTo(8.9729, 3); expect(tube.S_DU!).toBeCloseTo(12.933, 3);
    expect(tube.Y!).toBeGreaterThan(tank.Y!);
    expect(tube.S_A!).toBeGreaterThan(tank.S_A!);
    for (const f of [tank, tube, par]) expect(Math.abs(f.identity!)).toBeLessThan(1e-12);
    // parallel: B/C is the ratio of the declared extents, 0.12 / 0.04 kmol/h (the case's own kpis)
    const g = golden(PARALLEL_WITNESS);
    expect(par.S_DU!).toBeCloseTo(g.get("kpi reactor extent_a_to_b_kmol_h")! / g.get("kpi reactor extent_a_to_c_kmol_h")!, 10);
    expect(par.S_DU!).toBeCloseTo(3, 10);
    expect([par.X, par.Y, par.S_A].map((v) => Number(v!.toPrecision(3)))).toEqual([0.8, 0.6, 0.75]);
  });
  it("hydrodealkylation: hydrogen fed at 200 % excess, converted 25 % while toluene is converted 75 %", () => {
    const f = excessFacts(yieldRun(EXCESS_WITNESS));
    expect(f.FBst! * 3.6).toBeCloseTo(100, 9);            // kmol/h: the need of the 100 kmol/h of toluene
    expect(f.excessPct!).toBeCloseTo(200, 8);
    expect(f.XA!).toBeCloseTo(0.75, 10); expect(f.XB!).toBeCloseTo(0.25, 10);
    expect(f.XB!).toBeCloseTo(f.XB_predicted!, 12);
    expect(f.X_kpi!).toBeCloseTo(f.XA!, 10);
  });
  it("the page draws the three tables, the yield identity and the excess, with origin marks", () => {
    const runs: ReactorRuns = { ...RUNS, seriesTank: yieldRun(SERIES_TANK_WITNESS), seriesTube: yieldRun(SERIES_TUBE_WITNESS),
      parallel: yieldRun(PARALLEL_WITNESS), hda: yieldRun(EXCESS_WITNESS) };
    const h = draw(runs);
    expect(h).toContain('data-card="example-yield"');
    expect(h).toContain('data-card="example-excess"');
    expect(h.match(/data-yield-case="/g)?.length).toBe(3);
    const t = text(h);
    expect(t).toContain("0.6211");
    expect(t).toContain("0.8283");
    expect(t).toContain("200");
    const blocks = reactorBlocks({ figure: null, variants: null, tank: null, tube: null, batch: null, adiabatic: null, problems: null });
    expect(blocks.map((b) => b.id)[2]).toBe("excess-yield");
  });
  it("step 3 defines excess, yield and selectivity with both bases of the yield", () => {
    const st = REACTOR_STEPS[2]!;
    expect(st.defines?.map((d) => d.id)).toEqual(["percent-excess", "yield", "selectivity"]);
    expect(st.formula).toContain("Y_D");
    expect(st.body).toContain("The two differ by the conversion");
    expect(REACTOR_STEPS[1]!.defines?.map((d) => d.id)).toEqual(["extent-of-reaction", "limiting-reactant", "conversion"]);
  });
});
