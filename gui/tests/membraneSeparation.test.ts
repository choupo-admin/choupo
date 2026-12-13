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
  membraneSeparation -- the chapter "The membrane as a separator", the first
  chapter of the Membranes family (tool id `membrane-separation`; BACKLOG C674).

  WHAT IS HELD.
    (a) the chapter as data: six sections in a handbook's order, the system
        before any calculation; the opening names every variant; no section
        opens on a question;
    (b) the figures: the separator schematic, the seven variants with their
        driving force and flux law, the polarisation sketch;
    (c) the engine reading, on a RECORDED run of
        steady/membranes/membrane01_RO_NaCl_seawater
        (tests/fixtures/membraneSeparationRun.json, taken from choupoSolve
        2026-12-12): its recovery, rejection, flux and stream flows equal the
        case's golden rows; the three balances close; the kpi names the page
        reads are names SpiralWoundModule.cpp publishes; the engine's
        rejection is one minus the ratio of the salt mass fractions; its
        recovery is the permeate mass over the feed mass; the flux law holds
        on the wall concentration and fails on the bulk one;
    (d) the page's balances: the four problems' solutions close;
    (e) the page: the engine route is marked, the problems are open, the
        solution is apart from the statement, and the engine's missing
        gas-separation unit is said;
    (f) the wiring: registry entry, first step of the Membranes family,
        theory label present in the Theory Guide, the references drawn.
  The recorded run stands in for a native engine in a worktree with no
  build; the golden rows tie it to the case, and a rerun of the case moves
  the golden before it moves this file.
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
  MembraneSeparationTool, SEPARATION_THEORY_LABEL, VARIANTS, problemSolutions, separationBlocks,
} from "../src/ui/methods/MembraneSeparationTool.js";
import {
  SEPARATION_LIMITS, SEPARATION_OPENING, SEPARATION_PROBLEM, SEPARATION_PROBLEMS, SEPARATION_STEPS,
} from "../src/ui/methods/membraneSeparationLesson.js";
import {
  DECLARED, SEPARATION_UNIT, SEPARATION_WITNESS, separationFacts, solveBrackish, solveGas,
  solvePolarised, solveStack, streamMass,
} from "../src/ui/methods/membraneSeparationFacts.js";
import FIXTURE from "./fixtures/membraneSeparationRun.json";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const CASE = `tutorials/${SEPARATION_WITNESS}`;

/** The golden rows of the witness: "kind name key" -> value. */
const GOLDEN = new Map<string, number>();
for (const l of read(`${CASE}/expected`).split("\n")) {
  const m = /^(\w+)\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
  if (m) GOLDEN.set(`${m[1]} ${m[2]} ${m[3]}`, Number(m[4]));
}
const gold = (k: string): number => {
  const v = GOLDEN.get(k);
  if (v === undefined) throw new Error(`no golden row ${k}`);
  return v;
};

/** The recorded run, as the RunResult the page reads. */
function recordedRun(): RunResult {
  return {
    status: "done", log: "", convergence: [], kpis: FIXTURE.kpis, profiles: FIXTURE.profiles,
    streams: FIXTURE.streams.map((s) => ({ ...s, H_kW: 0 })),
  } as unknown as RunResult;
}

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string =>
  wrap(createElement(MembraneSeparationTool as FC<{ result?: RunResult | null }>, { result: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const SECTIONS = [
  "The system: one feed, two products",
  "Recovery, stage cut and rejection",
  "Flux, permeance and driving force",
  "Concentration polarisation: the wall is not the bulk",
  "Variants and the chapters that follow",
  "Example: seawater reverse osmosis through one element",
] as const;

describe("(a) the chapter as data", () => {
  it("has six sections in a handbook's order, the system before any calculation", () => {
    expect(SEPARATION_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(SEPARATION_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = separationBlocks({ system: null, polarisation: null, variants: null, example: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the system and names every variant in its balance sentence", () => {
    expect(SEPARATION_OPENING.startsWith("A membrane separates a feed into two streams")).toBe(true);
    for (const v of ["reverse osmosis", "nanofiltration", "ultrafiltration", "microfiltration", "gas separation", "pervaporation", "electrodialysis"]) {
      expect(SEPARATION_OPENING, v).toContain(v);
    }
    expect(SEPARATION_OPENING).toContain("the concentration at the wall exceeds the concentration in the bulk");
  });
  it("its first equation is the pair of balances, the same for every variant", () => {
    const f = SEPARATION_STEPS[0]!.formula!;
    expect(f).toContain("m_F = m_P + m_R");
    expect(f).toContain("w_{F,i}");
    for (const v of ["RO", "pressure", "gas", "ion"]) expect(/reverse|pressure|gas|ion/.test(SEPARATION_STEPS[2]!.body), v).toBe(true);
  });
  it("is written as a handbook: no section opens on a question, no list of objectives, no address to the reader", () => {
    for (const s of SEPARATION_STEPS) {
      expect(s.body.split(/(?<=[.?])\s/)[0]!.endsWith("?"), s.title).toBe(false);
      expect(/you will learn|objectives|by the end of/i.test(s.body), s.title).toBe(false);
      expect(/\byou(r|rs|rself)?\b/i.test(s.body + (s.note ?? "")), s.title).toBe(false);
    }
  });
  it("every limit has a body, and the missing engine units are named", () => {
    for (const l of SEPARATION_LIMITS) expect(l.body.length, l.id).toBeGreaterThan(40);
    expect(SEPARATION_LIMITS.find((l) => l.id === "engine-units")!.body).toContain("no gas-separation or pervaporation unit");
  });
});

describe("(b) the figures", () => {
  it("lists seven variants, each with a driving force and a flux law", () => {
    expect(VARIANTS.map((v) => v.id)).toEqual(["mf", "uf", "nf", "ro", "gs", "pv", "ed"]);
    for (const v of VARIANTS) {
      expect(v.force.length, v.id).toBeGreaterThan(5);
      expect(v.law, v.id).toMatch(/=/);
    }
  });
  it("draws the schematic with the balances and the table with its caption", () => {
    const h = text(draw(null));
    expect(h).toContain("system boundary: the module");
    expect(h).toContain("m_F = m_P + m_R");
    expect(h).toContain("The membrane processes by what crosses the barrier, the driving force and the flux law");
    expect(h).toContain("Concentration polarisation of a retained species");
    for (const n of ["Gas separation", "Pervaporation", "Electrodialysis", "Reverse osmosis"]) expect(h).toContain(n);
  });
});

describe("(c) the engine reading, on the recorded run", () => {
  const r = recordedRun();
  const f = separationFacts(r);
  const kp = FIXTURE.kpis[SEPARATION_UNIT] as Record<string, number>;
  it("the recording is the case's golden", () => {
    const eq = (a: number, b: number): void => expect(Math.abs(a / b - 1)).toBeLessThan(1e-4);
    eq(kp["R_obs_NaCl"]!, gold(`kpi ${SEPARATION_UNIT} R_obs_NaCl`));
    eq(kp["water_recovery"]!, gold(`kpi ${SEPARATION_UNIT} water_recovery`));
    eq(kp["J_w_avg"]!, gold(`kpi ${SEPARATION_UNIT} J_w_avg`));
    eq(kp["Gamma_NaCl_avg"]!, gold(`kpi ${SEPARATION_UNIT} Gamma_NaCl_avg`));
    eq(kp["rho_feed"]!, gold(`kpi ${SEPARATION_UNIT} rho_feed`));
    for (const s of ["feed", "permeate", "retentate"]) {
      eq(FIXTURE.streams.find((x) => x.name === s)!.F, gold(`stream ${s} F`));
    }
  });
  it("the kpi names and the profile columns the page reads are names the unit publishes", () => {
    const src = read("src/unitOperations/membrane/SpiralWoundModule.cpp");
    for (const k of ["water_recovery", "J_w_avg", "mass_closure_rel"]) expect(src, k).toContain(`kpis_["${k}"]`);
    for (const k of ['"R_obs_"', '"Gamma_"', '"_avg"']) expect(src, k).toContain(k.replace(/"/g, ""));
    for (const c of ["J_w", "c_b_", "P_b", "Gamma_"]) expect(src, c).toContain(`"${c}`);
  });
  it("the three balances close: total, water and salt", () => {
    expect(Math.abs(f.closure.total! / f.feed.total!)).toBeLessThan(1e-9);
    expect(Math.abs(f.closure.water! / f.feed.water!)).toBeLessThan(1e-9);
    expect(Math.abs(f.closure.salt! / f.feed.salt!)).toBeLessThan(1e-9);
  });
  it("the masses of the page equal the engine's mass flow (molar masses held)", () => {
    for (const n of ["feed", "permeate", "retentate"]) {
      const m = streamMass(r, n);
      expect(Math.abs((m.water! + m.salt!) / m.total! - 1), n).toBeLessThan(1e-9);
    }
  });
  it("the engine's rejection is one minus the ratio of the salt mass fractions", () => {
    expect(f.R_obs_page!).toBeCloseTo(f.R_obs!, 9);
  });
  it("the engine's recovery is the permeate mass over the feed mass, at the feed density", () => {
    expect(f.permeate.total! / f.feed.total!).toBeCloseTo(f.recovery!, 9);
    expect(f.J_avg! * f.area! * f.rho_feed!).toBeCloseTo(f.permeate.total!, 9);
  });
  it("the area the flux implies is the case's declared area", () => {
    const area = /area\s+([0-9.]+)\s*;/.exec(read(`${CASE}/system/flowsheetDict`))!;
    expect(f.area!).toBeCloseTo(Number(area[1]), 6);
  });
  it("three fractions with three values: recovery, molar stage cut, water recovery", () => {
    const v = [f.recovery!, f.molarCut!, f.waterRecovery!];
    expect(new Set(v.map((x) => x.toFixed(4))).size).toBe(3);
    for (const x of v) expect(x).toBeGreaterThan(0.15), expect(x).toBeLessThan(0.17);
  });
  it("the intrinsic rejection is above the observed one", () => {
    expect(f.R_int!).toBeGreaterThan(f.R_obs!);
    expect(f.R_int!).toBeLessThan(1);
  });
  it("the flux law holds on the wall concentration and not on the bulk one", () => {
    expect(f.nodes.length).toBe(3);
    const rec = DECLARED.A_record * 1e6;
    for (const x of f.nodes) {
      expect(Math.abs(x.A_m / rec - 1), "wall").toBeLessThan(0.01);
      expect(Math.abs(x.A_b / rec - 1), "bulk").toBeGreaterThan(0.3);
    }
    expect(f.nodes[0]!.A_b).toBeGreaterThan(f.nodes[2]!.A_b);
  });
  it("the record's permeability is the one the membrane file declares", () => {
    expect(read("data/standards/assets/SW30HR.dat")).toMatch(/A_w\s+1\.0e-6\s+m\/s\/bar/);
  });
  it("the film model reproduces the engine's polarisation index at the feed end", () => {
    const x = f.nodes[0]!;
    const k = (FIXTURE.profiles[0]!.columns as Record<string, number[]>)["k_film"]![0]!;
    expect(Math.abs((Math.exp(x.J / k) - 1) / x.Gamma - 1)).toBeLessThan(0.02);
  });
  it("no run, no numbers", () => {
    const e = separationFacts(null);
    expect([e.recovery, e.R_obs, e.R_int, e.molarCut, e.area]).toEqual([null, null, null, null, null]);
    expect(e.nodes).toEqual([]);
    expect(e.closure.total).toBeNull();
  });
});

describe("(d) the page's balances", () => {
  it("problem 1: every balance closes, and c_F/(1-Y) is not the retentate concentration", () => {
    const a = solveBrackish();
    expect(a.Qp).toBeCloseTo(75, 9);
    expect(a.cP).toBeCloseTo(40, 9);
    expect(a.cR).toBeCloseTo(7880, 6);
    expect(a.closure).toBeCloseTo(0, 9);
    expect(a.cRwrong).toBeCloseTo(8000, 9);
  });
  it("problem 2: the flux satisfies both relations; the bulk value is the wrong one", () => {
    const B = SEPARATION_PROBLEM;
    const p = solvePolarised();
    expect(p.cm).toBeCloseTo(B.cBulk * Math.exp(p.J / B.k), 12);
    expect(p.J).toBeCloseTo(B.A * (B.dp - p.pim), 10);
    expect(p.pim).toBeCloseTo(B.nu * p.cm * 1000 * DECLARED.R * B.T / 1e5, 9);
    expect(p.Jbulk).toBeGreaterThan(p.J * 1.2);
    expect(p.cm / B.cBulk).toBeGreaterThan(1.2);
  });
  it("problem 3: the balance closes, the specified permeate is not attainable, the repeat is", () => {
    const B = SEPARATION_PROBLEM;
    const g = solveGas();
    expect(B.xF).toBeCloseTo(g.theta * B.yP + (1 - g.theta) * B.xR, 12);
    expect(g.theta).toBeCloseTo(0.3, 12);
    expect(g.recovery).toBeCloseTo(0.825, 12);
    expect(g.yMax).toBeCloseTo(0.4, 12);
    expect(g.attainable).toBe(false);
    expect(B.yP2).toBeLessThanOrEqual(g.yMax);
    expect(B.xF).toBeCloseTo(g.theta2 * B.yP2 + (1 - g.theta2) * B.xR, 12);
  });
  it("problem 4: Faraday's law returns the salt removed", () => {
    const B = SEPARATION_PROBLEM;
    const e = solveStack();
    expect(e.massKgH).toBeCloseTo(3, 12);
    expect(B.xi * B.pairs * e.I / DECLARED.Faraday).toBeCloseTo(e.nSalt, 12);
    expect(e.Amin * B.iLim).toBeCloseTo(e.I, 12);
  });
});

describe("(e) the page", () => {
  const h = text(draw(recordedRun()));
  it("draws the engine example with its tables and says whose each number is", () => {
    expect(h).toContain("One spiral-wound reverse-osmosis element (engine run)");
    expect(h).toContain("computed now by Choupo");
    expect(h).toContain("Balances of Section 1");
    expect(h).toContain("The flux law of Section 3 with the wall of Section 4");
    const f = separationFacts(recordedRun());
    expect(h).toContain(String(Number((f.J_avg! * 1e5).toPrecision(4))));
  });
  it("one quantity, one value: the recovery and the rejection of the opening are the table's", () => {
    const f = separationFacts(recordedRun());
    const pct = (v: number): string => String(Number((v * 100).toPrecision(4)));
    expect(h.split(pct(f.recovery!)).length - 1).toBeGreaterThanOrEqual(2);
    expect(h.split(pct(f.R_obs!)).length - 1).toBeGreaterThanOrEqual(2);
  });
  it("draws three tables, a stage-cut note, and the polarisation test", () => {
    const raw = draw(recordedRun());
    expect(raw).toContain("data-balance-table");
    expect(raw).toContain("data-performance-table");
    expect(raw).toContain("data-profile-table");
    expect(raw).toContain("data-profile-note");
    expect(raw).toContain("data-recovery-note");
  });
  it("without a run it draws dashes and no test", () => {
    const e = text(draw(null));
    expect(e).toContain("The test of the flux law is written here when the engine run has ended.");
  });
  it("draws four open problems, the solution apart from the statement, and no multiple choice", () => {
    const raw = draw(recordedRun());
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(SEPARATION_PROBLEMS.length);
    expect(SEPARATION_PROBLEMS.length).toBeGreaterThanOrEqual(3);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(SEPARATION_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(raw).not.toContain("Check your understanding");
    const sol = problemSolutions();
    for (const p of SEPARATION_PROBLEMS) {
      expect(p.statement).not.toContain(sol[p.n]!.lines[sol[p.n]!.lines.length - 1]!);
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
      expect(/\byou(r|rs|rself)?\b/i.test(p.statement + sol[p.n]!.lines.join(" ") + sol[p.n]!.error), p.title).toBe(false);
    }
    expect(sol[1]!.lines.join(" ")).toContain("7 880 mg/L");
    expect(sol[3]!.lines.join(" ")).toContain("cannot be attained");
  });
  it("ends with Limits and sources", () => {
    expect(h).toContain("Limits and sources");
    expect(h).toContain("Membrane Technology and Applications");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, the first chapter of Membranes, before the batch chapter", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "membrane-separation")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(SEPARATION_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "membranes")!;
    expect(fam.steps[0]!.tool).toBe("membrane-separation");
    //  C702 (12-13): the steady UF bench sits between the entry and the batch
    //  chapter -- the plateau before the batch that runs along it.
    const order = fam.steps.map((st) => st.tool);
    expect(order.indexOf("uf-virtual-lab")).toBeGreaterThan(0);
    expect(order.indexOf("batch-membrane")).toBeGreaterThan(order.indexOf("uf-virtual-lab"));
    expect(familyOf("membrane-separation")?.id).toBe("membranes");
    expect(familyOf("batch-membrane")?.id).toBe("membranes");
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "batch-membrane")!.discipline);
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${SEPARATION_THEORY_LABEL}}`);
  });
});
