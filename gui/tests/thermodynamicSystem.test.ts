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
  thermodynamicSystem -- the chapter "System, state and balances", the first
  chapter of the Thermodynamics family (tool id `thermodynamic-system`;
  BACKLOG C674 point 4).

  WHAT IS HELD.
    (a) the chapter as data: seven sections in a handbook's order, the system
        before any device; the first equation is the general balance written
        for mass in kg, energy and entropy; no section opens on a question;
    (b) the figure: one control volume, both signs stated, three switches,
        no fluid and no machine named;
    (c) the engine reading, on the GOLDEN rows of the two witnesses
        (tutorials/steady/power/rankine03_wet_exhaust and
        rankine04_wet_condenser, `expected`): the energy balance of the
        turbine and of the condenser closes on the golden enthalpy flows,
        work and duty; the ledger rows of the fixtures (typed from the run of
        2026-12-12, the ledger not being a golden kind) agree with the golden
        dS_gen and with Q / T of the golden duty and temperature;
    (d) the page's arithmetic: the isentropic reference, the generation at a
        second boundary, the three problems' ledgers (each closes on its own
        lines), the flashSpec case the page builds;
    (e) the page: the examples with their origin marks, the convention
        stated, the problems with the solution apart and no multiple choice;
    (f) the wiring: registry entry, first step of a flat family, the path of
        the same id untouched, theory label present, references drawn.

  NOT HELD HERE: the live runs themselves (a browser and the WASM engine);
  the states of problems 1 and 2 are a fixture typed from a native run of
  2026-12-12, cross-checked against the golden `throttle` rows of
  tutorials/props/thermo/flashSpec01_wet_steam_expansion where they overlap.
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
import { METHOD_FAMILIES, METHOD_PATHS, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import {
  SYSTEM_FIGURE, SYSTEM_THEORY_LABEL, ThermodynamicSystemTool, problemSolutions, systemBlocks,
  type SystemRuns,
} from "../src/ui/methods/ThermodynamicSystemTool.js";
import {
  SYSTEM_LIMITS, SYSTEM_OPENING, SYSTEM_PROBLEM, SYSTEM_PROBLEMS, SYSTEM_STEPS,
} from "../src/ui/methods/thermodynamicSystemLesson.js";
import {
  AIR_WITNESS, CONDENSER, CONDENSER_WITNESS, COOLING_WATER_T, FLASH_WITNESS, HEATER, LEDGER_COLUMNS, TURBINE,
  TURBINE_WITNESS, deviceFacts, firstOperations, flashState, generationAt, isentropicReference, ledgerRow,
  realExhaustH, secondOperations, solveHeater, solveTurbine, solveValve,
} from "../src/ui/methods/thermodynamicSystemFacts.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");

/** The golden rows of a witness: "kind name key" -> value. */
function golden(witness: string): (k: string) => number {
  const rows = new Map<string, number>();
  for (const l of read(`tutorials/${witness}/expected`).split("\n")) {
    const m = /^(\w+)\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
    if (m) rows.set(`${m[1]} ${m[2]} ${m[3]}`, Number(m[4]));
  }
  return (k) => {
    const v = rows.get(k);
    if (v === undefined) throw new Error(`${witness}: no golden row ${k}`);
    return v;
  };
}
const gT = golden(TURBINE_WITNESS), gC = golden(CONDENSER_WITNESS), gA = golden(AIR_WITNESS), gF = golden(FLASH_WITNESS);

const LEDGER_HEAD = "unit,type,S_in_W_per_K,S_out_W_per_K,sum_Q_over_T_W_per_K,S_gen_W_per_K,tolerance_W_per_K,"
  + "Q_heat_kW,T_heat_received_K,T_heat_rejected_K,S_gen_without_implied_heat_W_per_K,outcome,reason,detail,heat_basis";
const BASIS = "declared duty at the unit's stream temperature (hottest for a heat received; coldest for a heat rejected)";
/** Ledger rows as the engine wrote them on 2026-12-12 (native runs of the three cases as shipped). */
const LEDGER = {
  turbine: "steamTurbine,turbine,1.188868e+02,1.298112e+02,0.000000e+00,1.092441e+01,2.653269e-03,0.000000e+00,773.150,318.555,1.092441e+01,HOLDS,,,none",
  condenser: `condenser,phaseChanger,1.298112e+02,1.160051e+01,-1.182105e+02,-1.731996e-04,1.580406e-03,-3.765651e+01,318.555,318.555,-1.731996e-04,HOLDS,,,${BASIS}`,
  heater: `airHeater,heater,1.987949e+02,2.120512e+02,1.067284e+01,2.583437e+00,4.274750e-03,5.000000e+00,468.479,298.150,2.583437e+00,HOLDS,,,${BASIS}`,
};
const M_WATER = 0.018015;   // kg/s for the witnesses' 0.001 kmol/s, as the run's F_mass

const stream = (name: string, T: number, P: number, vf: number, H_kW: number, F_mass: number) =>
  ({ name, role: "feed" as const, F: 0.001, T, P, vf, H_kW, F_mass, composition: {} });
const run = (streams: unknown[], kpis: Record<string, Record<string, number>>, rows: string[]): RunResult => ({
  status: "done", log: "", convergence: [], kpis, streams,
  reportFiles: { "reports/balances/entropyBalance_byUnit.csv": [LEDGER_HEAD, ...rows].join("\n") + "\n" },
} as unknown as RunResult);

const steamIn = stream(TURBINE.inlet, gT("stream superheatedSteam T"), gT("kpi steamTurbine P_in"), 1, gT("boundary global H_feeds_kW"), M_WATER);
const exhaust = stream(TURBINE.outlet, gT("stream wetExhaust T"), gT("kpi steamTurbine P_out"), gT("stream wetExhaust vf"), gT("boundary global H_products_kW"), M_WATER);
const turbineKpis = { steamTurbine: { W_shaft_kW: gT("kpi steamTurbine W_shaft_kW"), eta_isen: gT("kpi steamTurbine eta_isen") } };
const turbineRun = run([steamIn, exhaust], turbineKpis, [LEDGER.turbine]);
const condenserRun = run(
  [steamIn, exhaust, stream(CONDENSER.outlet, gC("stream condensate T"), gC("kpi condenser P"), 0, gC("boundary global H_products_kW"), M_WATER)],
  { ...turbineKpis, condenser: { Q_kW: gC("kpi condenser Q_kW") } }, [LEDGER.turbine, LEDGER.condenser]);
const airRun = run(
  [stream(HEATER.inlet, gA("stream feed T"), 1e5, 1, 0, 0.02896), stream(HEATER.outlet, gA("stream hot T"), 1e5, 1, 5, 0.02896)],
  { airHeater: { Q_kW: 5 } }, [LEDGER.heater]);

/** flashSpec diagnostics of the problems' states, native run of 2026-12-12. */
const op = (name: string, T: number, x: number, H: number, h: number, s: number) =>
  ({ name, type: "flashSpec", diagnostics: { T, vaporFraction: x, H, H_per_mass: h, S_per_mass: s } });
const firstRun = { operationResults: [
  op("turbineInlet", 723.15, 1, 59499.2851416, 3302.76353825, 6.72163379017),
  op("turbineIsentropic", 354.466735997, 0.8659897235, 42089.4311424, 2336.35476783, 6.72163379017),
  op("valveInlet", 450, 0, 13499.1526066, 749.328482186, 2.1088547),
  op("valveOutlet", 372.755918611, 0.14701663892, 13499.1526066, 749.328482186, 2.19292917394),
] } as unknown as RunResult;
const secondRun = { operationResults: [
  op("turbineOutlet", 354.466736, 0.9498525402, 45571.4019422, 2529.6365, 7.2669062),
] } as unknown as RunResult;

/** The gas run of Example 1 and problem 4, built from the case's golden rows (the numbers the engine printed). */
const gasGolden = golden("props/thermo/stateFunction01_two_paths_ideal_gas");
const gasRun = { operationResults: ["A", "C1", "B", "C2", "D", "E"].map((name) => ({
  name, diagnostics: Object.fromEntries(["T", "P", "H_real", "S_real"].map((k) => [k, gasGolden(`diag ${name} ${k}`)])),
})) } as unknown as RunResult;

const RUNS: SystemRuns = { turbine: turbineRun, condenser: condenserRun, first: firstRun, second: secondRun, air: airRun, gas: gasRun };
const NONE: SystemRuns = { turbine: null, condenser: null, first: null, second: null, air: null };

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: SystemRuns): string =>
  wrap(createElement(ThermodynamicSystemTool as FC<{ runs?: SystemRuns }>, { runs: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("(a) the chapter as data", () => {
  it("has seven sections in a handbook's order, the system before any device", () => {
    expect(SYSTEM_STEPS.map((s) => s.title)).toEqual([
      "System and boundary", "Mass, energy and entropy balances", "State and its variables",
      "State functions and path quantities: d and δ",
      "Energy balance of a steady flow device: enthalpy",
      "Entropy balance of a steady flow device: entropy generation", "Where the subject divides",
    ]);
    const ids = systemBlocks({ figure: null, stateFunctions: null, turbine: null, condenser: null, problems: null }).map((b) => b.id);
    expect(ids).toEqual(["boundary", "balances", "state", "state-functions", "enthalpy", "entropy-generation", "divides", "problems"]);
  });
  it("opens on the boundary and the three balances", () => {
    expect(SYSTEM_OPENING.startsWith("A thermodynamic calculation begins with a boundary.")).toBe(true);
    for (const w of ["mass is conserved", "energy is conserved", "entropy is generated"]) expect(SYSTEM_OPENING).toContain(w);
  });
  it("the first equation is accumulation = in - out + generation, for mass in kg, energy and entropy", () => {
    const s = SYSTEM_STEPS[1]!;
    expect(s.derivation![0]!.eq).toContain(String.raw`\text{accumulation} = \text{in} - \text{out} + \text{generation}`);
    for (const lhs of [String.raw`\frac{\mathrm{d}m}{\mathrm{d}t}`, String.raw`\frac{\mathrm{d}U}{\mathrm{d}t}`, String.raw`\frac{\mathrm{d}S}{\mathrm{d}t}`]) expect(s.formula).toContain(lhs);
    expect(s.formula).toContain(String.raw`\dot S_\mathrm{gen} \ge 0`);
    expect(s.where!.find((w) => w.sym === "m")!.unit).toBe("kg");
    expect(s.where!.find((w) => w.sym === "\\dot m_j")!.unit).toBe("kg/s");
    // the balance is not written in moles (a molar balance has a generation term with reaction)
    expect(s.formula).not.toMatch(/\\dot n|dn/);
    expect(s.body).toContain("generation term");
  });
  it("names the state pairs as the engine does", () => {
    for (const p of ["PH", "PS", "TVF", "PVF"]) expect(SYSTEM_STEPS[2]!.body).toContain(p);
    const src = read("src/unitOperations/flash/SpecifiedFlash.cpp");
    for (const p of ["PH", "PS", "TVF", "PVF"]) expect(src).toContain(`return "${p}";`);
  });
  it("states the heat-temperature convention in the words of the ledger", () => {
    expect(SYSTEM_STEPS[5]!.body).toContain("a heat received is priced at the hottest stream of the unit and a heat rejected at the coldest");
    const src = read("src/reporting/SecondLawLedger.cpp");
    expect(src).toContain("hottest for a heat received; coldest for a heat rejected");
    for (const c of LEDGER_COLUMNS) expect(src).toContain(c);
  });
  it("is written as a handbook: no section opens on a question", () => {
    for (const s of SYSTEM_STEPS) expect(s.body.split(/(?<=[.?])\s/)[0]!.endsWith("?"), s.title).toBe(false);
    expect(SYSTEM_OPENING).not.toContain("?");
  });
  it("every limit has a body", () => {
    expect(SYSTEM_LIMITS.length).toBeGreaterThanOrEqual(4);
    for (const l of SYSTEM_LIMITS) expect(l.body.length, l.id).toBeGreaterThan(40);
  });
});

describe("(b) the figure", () => {
  const all = [...SYSTEM_FIGURE.inside, ...SYSTEM_FIGURE.streamIn, ...SYSTEM_FIGURE.streamOut,
    ...SYSTEM_FIGURE.heat, ...SYSTEM_FIGURE.work, ...SYSTEM_FIGURE.switches.map((s) => `${s.title} ${s.effect}`)].join(" ");
  it("draws streams, heat and work with units, both positive into the system, and the generation inside", () => {
    for (const w of ["kg/s", "kJ/kg", "kJ/(kg K)", "Q (kW)", "W (kW)", "T_b (K)", "S_gen ≥ 0"]) expect(all).toContain(w);
    expect(SYSTEM_FIGURE.heat).toContain("positive into the system");
    expect(SYSTEM_FIGURE.work).toContain("positive into the system");
  });
  it("has the three switches", () => {
    expect(SYSTEM_FIGURE.switches.map((s) => s.id)).toEqual(["closed", "steady", "adiabatic"]);
  });
  it("names no fluid and no machine", () => {
    expect(all).not.toMatch(/water|steam|air|turbine|condenser|piston|cylinder/i);
  });
});

describe("(c) the engine reading, on the witnesses' golden rows", () => {
  const t = deviceFacts(turbineRun, TURBINE), c = deviceFacts(condenserRun, CONDENSER);
  it("the turbine's energy balance closes: W + H_in - H_out = 0", () => {
    expect(t.W).toBe(gT("kpi steamTurbine W_shaft_kW"));
    expect(Math.abs(t.energyResidual!)).toBeLessThan(1e-9);
    expect(t.vf_out).toBeCloseTo(0.87348, 5);
  });
  it("the turbine's ledger row is the golden dS_gen, and the page's second reading agrees", () => {
    const fromGolden = 1000 * gT("kpi steamTurbine dS_gen") * gT("kpi steamTurbine F");   // J/(mol K) x kmol/s -> W/K
    expect(t.ledger.S_gen! / fromGolden).toBeCloseTo(1, 5);
    expect(t.SgenPage! / fromGolden).toBeCloseTo(1, 4);
    expect(t.ledger.heatBasis).toBe("none");
  });
  it("the condenser's duty is the enthalpy change, and its Q / T is the golden duty over the golden temperature", () => {
    expect(c.Q).toBe(gC("kpi condenser Q_kW"));
    expect(Math.abs(c.energyResidual!)).toBeLessThan(1e-9);
    expect(c.ledger.SQ! / (1000 * gC("kpi condenser Q_kW") / gC("kpi condenser T_out"))).toBeCloseTo(1, 5);
    expect(c.ledger.T_rejected).toBeCloseTo(gC("stream condensate T"), 2);
    expect(c.ledger.heatBasis).toContain("coldest for a heat rejected");
  });
  it("at the engine's boundary the condenser generates nothing; at the cooling water it generates", () => {
    expect(Math.abs(c.ledger.S_gen!)).toBeLessThan(2e-3);
    expect(Math.abs(c.SgenPage!)).toBeLessThan(2e-3);
    const g = generationAt(c, COOLING_WATER_T)!;
    expect(g).toBeGreaterThan(5);
    expect(g).toBeCloseTo(c.ledger.S_out! - c.ledger.S_in! - 1000 * c.Q! / COOLING_WATER_T, 9);
  });
  it("the kpi and stream names the page reads are the witnesses'", () => {
    for (const w of [TURBINE_WITNESS, CONDENSER_WITNESS]) {
      const fs = read(`tutorials/${w}/system/flowsheetDict`);
      expect(fs).toContain(`name        ${TURBINE.unit};`);
      expect(fs).toContain(TURBINE.inlet); expect(fs).toContain(TURBINE.outlet);
    }
    const fs = read(`tutorials/${CONDENSER_WITNESS}/system/flowsheetDict`);
    expect(fs).toContain(`name        ${CONDENSER.unit};`); expect(fs).toContain(CONDENSER.outlet);
    const air = read(`tutorials/${AIR_WITNESS}/system/flowsheetDict`);
    expect(air).toContain(`name        ${HEATER.unit};`); expect(air).toMatch(/Q\s+5\.0 kW/);
  });
  it("no run, no numbers", () => {
    const f = deviceFacts(null, TURBINE);
    expect(f.m).toBeNull(); expect(f.W).toBeNull(); expect(f.energyResidual).toBeNull();
    expect(ledgerRow(null, "x").S_gen).toBeNull();
    expect(isentropicReference(f)).toBeNull();
  });
});

describe("(d) the page's arithmetic", () => {
  it("the isentropic reference: w = W / m, w_s = w / eta, h_s = h_in + w_s", () => {
    const t = deviceFacts(turbineRun, TURBINE), r = isentropicReference(t)!;
    expect(r.w).toBeCloseTo(-19.72 / M_WATER, 6);
    expect(r.ws * 0.85).toBeCloseTo(r.w, 9);
    expect(r.hs).toBeCloseTo(t.h_in! + r.ws, 9);
    expect(r.hs).toBeLessThan(t.h_out!);
  });
  it("the page's flashSpec case asks the pairs the turbine asks, on the problems' states", () => {
    const ops = firstOperations();
    expect(ops.match(/type\s+flashSpec;/g)?.length).toBe(4);
    expect(ops).toMatch(/name\s+turbineIsentropic;[\s\S]*?pair\s+PS;\s+P\s+0\.5 bar;\s+targetFrom\s+\{ T 723\.15 K;\s+P 60 bar; \}/);
    expect(ops).toMatch(/name\s+valveOutlet;[\s\S]*?pair\s+PH;\s+P\s+1 bar;\s+targetFrom\s+\{ T 450 K;\s+P 10 bar; \}/);
    expect(secondOperations(45571.4019422)).toMatch(/pair\s+PH;\s+P\s+0\.5 bar;\s+H\s+45571\.4019422 J\/mol;/);
    // the grammar the page writes is the grammar the operation reads
    const src = read("src/propertyOps/FlashSpec.cpp");
    for (const k of ['"targetFrom"', '"pair"', '"H"']) expect(src).toContain(k);
  });
  it("the valve fixture is the golden `throttle` operation of the flashSpec witness", () => {
    const v = flashState(firstRun, "valveOutlet");
    expect(v.h! / gF("diag throttle H_per_mass")).toBeCloseTo(1, 7);
    expect(v.s! / gF("diag throttle S_per_mass")).toBeCloseTo(1, 7);
    expect(v.x! / gF("diag throttle vaporFraction")).toBeCloseTo(1, 7);
    expect(v.T! / gF("diag throttle T")).toBeCloseTo(1, 7);
  });
  it("problem 1: the real exhaust carries h_in - eta (h_in - h_s), and generates entropy", () => {
    const H2 = realExhaustH(firstRun)!;
    expect(H2).toBeCloseTo(45571.4019, 3);
    const t = solveTurbine(firstRun, secondRun);
    expect(t.w!).toBeCloseTo(SYSTEM_PROBLEM.turbine.eta * t.ws!, 9);
    expect(t.hOut! / t.outlet.h!).toBeCloseTo(1, 6);        // the page's h_out is the state the engine returned
    expect(t.isen.s).toBe(t.inlet.s);
    expect(t.outlet.x!).toBeGreaterThan(t.isen.x!);
    expect(t.sgen!).toBeGreaterThan(0.5);
    expect(realExhaustH(null)).toBeNull();
  });
  it("problem 2: h is conserved, part of the water flashes, entropy is generated", () => {
    const v = solveValve(firstRun);
    expect(Math.abs(v.dh!)).toBeLessThan(1e-6);
    expect(v.outlet.x!).toBeCloseTo(0.147, 3);
    expect(v.sgen!).toBeGreaterThan(0.05);
  });
  it("problem 3: constant heat capacity beside the engine, and two boundaries", () => {
    const a = solveHeater(airRun), h = SYSTEM_PROBLEM.heater;
    expect(a.Tout).toBeCloseTo(h.Tin + 5000 / h.cp, 9);
    expect(a.dS).toBeCloseTo(h.cp * Math.log(a.Tout / h.Tin), 9);
    expect(a.sgenAtOutlet).toBeGreaterThan(0);
    expect(a.sgenAtSource).toBeGreaterThan(a.sgenAtOutlet);
    expect(a.engineTout).toBe(gA("stream hot T"));
    expect(a.engineTout!).toBeLessThan(a.Tout);             // the engine's heat capacity rises with temperature
    expect(a.engineCp!).toBeGreaterThan(h.cp);
    expect(a.engineSgen! / (a.engineDS! - 5000 / a.engineTb!)).toBeCloseTo(1, 3);
    expect(a.engineSgenAtSource!).toBeCloseTo(a.engineDS! - 5000 / h.Tsource, 9);
  });
});

describe("(e) the page", () => {
  const raw = draw(RUNS), h = text(raw);
  it("draws the figure with its caption and the three switches", () => {
    expect(raw).toContain('data-card="control-volume"');
    expect(raw.match(/data-switch="/g)?.length).toBe(3);
    expect(h).toContain("positive into the system");
    expect(h).toContain("A system and its boundary.");
  });
  it("draws both examples with the engine's numbers and says whose each number is", () => {
    expect(raw).toContain('data-card="example-turbine"');
    expect(raw).toContain('data-card="example-condenser"');
    expect(h).toContain("-19.72");
    expect(h).toContain("-37.657");
    expect(h).toContain("0.8735");
    expect(raw.match(/data-number-of="engine"/g)!.length).toBeGreaterThan(20);
    expect(raw.match(/data-number-of="page"/g)!.length).toBeGreaterThan(15);
    expect(raw.match(/data-number-of="assumption"/g)!.length).toBe(1);
  });
  it("states the convention and shows the second boundary as the page's", () => {
    expect(raw).toContain('data-heat-convention=""');
    expect(h).toContain("The engine prices the heat rejected at the coldest stream of the unit");
    expect(h).toContain("no engine run prices this boundary");
    expect(h).toContain(String(COOLING_WATER_T));
  });
  it("without a run it draws dashes", () => {
    const e = text(draw(NONE));
    expect(e).toContain("—");
    expect(e).not.toContain("-19.72");
  });
  it("draws four open problems, the solution apart from the statement, and no multiple choice", () => {
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(SYSTEM_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(SYSTEM_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(raw).not.toContain("Check your understanding");
    const sol = problemSolutions(RUNS);
    for (const p of SYSTEM_PROBLEMS) {
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(4);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
      for (const l of sol[p.n]!.lines) expect(l, `problem ${p.n}`).not.toContain("—");
      expect(p.statement).not.toContain(sol[p.n]!.lines[sol[p.n]!.lines.length - 1]!);
    }
    expect(sol[1]!.lines.join(" ")).toContain("x_s = (s_in − s_f) / (s_g − s_f) = 0.866");
    expect(sol[2]!.lines.join(" ")).toContain("= 0.147");
    expect(sol[3]!.lines[0]).toContain("469.97 K");
  });
  it("ends with Limits and sources", () => {
    expect(h).toContain("Limits and sources");
    expect(h).toContain("Introduction to Chemical Engineering Thermodynamics");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool and the first chapter of a flat Thermodynamics family", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "thermodynamic-system")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(SYSTEM_THEORY_LABEL);
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "what-is-entropy")!.discipline);
    const fam = METHOD_FAMILIES.find((x) => x.id === "thermodynamics")!;
    expect(fam.steps.map((s) => s.tool)).toEqual(["thermodynamic-system", "what-is-temperature", "thermometer-trust", "what-is-entropy", "thermo-experiments", "calorimetry", "gibbs-chemical-potential"]);
    expect(fam.steps.map((s) => s.label)).toEqual(["Balances", "Temperature", "Thermometry", "Entropy", "Experiments", "Calorimetry", "Gibbs energy"]);
    expect("parent" in fam).toBe(false);
    for (const s of fam.steps) expect(familyOf(s.tool)?.id).toBe("thermodynamics");
  });
  it("the reading path of the same id is untouched", () => {
    const path = METHOD_PATHS.find((p) => p.id === "thermodynamics")!;
    expect(path.steps.map((s) => s.tool)).toEqual([
      "standard-state", "four-ways-mixture", "local-composition", "equilibrium-landscapes", "element-potential"]);
  });
  it("its Theory Guide section exists and cites the ledger section", () => {
    const tg = read("docs/theoryGuide.tex");
    expect(tg).toContain(`\\label{${SYSTEM_THEORY_LABEL}}`);
    const at = tg.indexOf(`\\label{${SYSTEM_THEORY_LABEL}}`);
    expect(tg.slice(at, at + 6000)).toContain("\\ref{sec:second-law-ledger}");
  });
});
