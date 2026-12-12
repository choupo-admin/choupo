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
  heatBetweenTwoStreams -- the chapter "Heat transfer between two streams",
  the first chapter of the Heat family (tool id `heat-between-two-streams`;
  BACKLOG C674).

  WHAT IS HELD.
    (a) the chapter as data: seven sections in a handbook's order, the balance
        of each stream before the rate equation, U before any integrated
        form; the opening starts at the wall; no section opens on a question;
    (b) the figures and the table of variants: every variant of the brief is
        a row, and each row says where it is treated;
    (c) the engine reading, on the GOLDEN rows of the witness
        (tutorials/steady/heat/heatExchanger02_geometry_U/expected): the kpi
        names the page reads are names HeatExchanger.cpp publishes; the three
        resistances sum to 1/U; R_inner is r_o/(r_i h_i) and R_wall is
        r_o ln(r_o/r_i)/k on the case's own geometry; both balances close on
        the duty; Q/(U A LMTD) is a correction factor below one;
    (d) the page's problems close (series sum, U_o A_o = U_i A_i, duty on
        both streams, eps = 1 - exp(-NTU) at C_r = 0);
    (e) the page: the example with its numbers and whose each is, four open
        problems with the solution apart, no multiple choice;
    (f) the wiring: registry entry, first step of the family before `entu`,
        theory label present in the Theory Guide, references drawn.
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
  HEAT_VARIANTS, HeatBetweenTwoStreamsTool, TWO_STREAMS_THEORY_LABEL, twoStreamsBlocks, twoStreamsSolutions,
} from "../src/ui/methods/HeatBetweenTwoStreamsTool.js";
import {
  TWO_STREAMS_LIMITS, TWO_STREAMS_OPENING, TWO_STREAMS_PROBLEM, TWO_STREAMS_PROBLEMS, TWO_STREAMS_STEPS,
} from "../src/ui/methods/heatBetweenTwoStreamsLesson.js";
import {
  TWO_STREAMS_KPIS, TWO_STREAMS_STREAMS, TWO_STREAMS_UNIT, TWO_STREAMS_WITNESS,
  controllingSide, exchangerFacts, logMean, solveCondenser, solveCooler, solvePlane, solveTube,
} from "../src/ui/methods/heatBetweenTwoStreamsFacts.js";
import { ENTU_STEPS } from "../src/ui/methods/epsilonNtuLesson.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const CASE = `tutorials/${TWO_STREAMS_WITNESS}`;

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
const kpi = (k: string): number => gold(`kpi ${TWO_STREAMS_UNIT} ${k}`);

/** A RunResult made of GOLDEN rows: the kpis of the unit; the four streams with enthalpy flows
 *  whose LEVELS are arbitrary (the golden pins only the plant's sums) and whose differences are
 *  the golden duty, less the golden gap on the cold side. */
function goldenRun(): RunResult {
  const kp: Record<string, number> = {};
  for (const [k, v] of GOLDEN) if (k.startsWith(`kpi ${TWO_STREAMS_UNIT} `)) kp[k.split(" ")[2]!] = v;
  const Q = kpi("Q_kW"), gap = kpi("H_closure_gap_kW");
  const s = (name: string, T: number, H_kW: number) =>
    ({ name, role: "feed" as const, F: 1, T, P: 3e5, composition: { water: 1 }, H_kW });
  const S = TWO_STREAMS_STREAMS;
  return {
    status: "done", log: "", convergence: [], kpis: { [TWO_STREAMS_UNIT]: kp },
    streams: [
      s(S.hotIn, kpi("T_hot_in"), 7000), s(S.hotOut, kpi("T_hot_out"), 7000 - Q),
      s(S.coldIn, kpi("T_cold_in"), 4000), s(S.coldOut, kpi("T_cold_out"), 4000 + Q - gap),
    ],
  } as unknown as RunResult;
}

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string =>
  wrap(createElement(HeatBetweenTwoStreamsTool as FC<{ result?: RunResult | null }>, { result: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const SECTIONS = [
  "Energy balance of each stream",
  "Local rate equation",
  "Overall coefficient: resistances in series",
  "Temperature profiles along the exchanger",
  "Integrated forms: log-mean difference and effectiveness",
  "Industrial variants and the ones this family treats",
  "Example: a shell-and-tube exchanger",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections in a handbook's order, the balance before the rate, U before the integrated forms", () => {
    expect(TWO_STREAMS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(TWO_STREAMS_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = twoStreamsBlocks({ wall: null, profiles: null, variants: null, balances: null, resistances: null, rate: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the wall between two fluids, not on a method", () => {
    expect(TWO_STREAMS_OPENING.startsWith("Heat passes from a hot fluid to a cold fluid through a wall")).toBe(true);
    expect(/NTU|effectiveness|log-mean/i.test(TWO_STREAMS_STEPS.slice(0, 4).map((s) => s.body + (s.formula ?? "")).join(" "))).toBe(false);
    expect(TWO_STREAMS_OPENING).toContain("resistances the heat meets in series");
  });
  it("its first equation is the energy balance of both streams, its second the local rate equation", () => {
    expect(TWO_STREAMS_STEPS[0]!.formula).toBe(String.raw`Q = H_{h,\mathrm{in}} - H_{h,\mathrm{out}} = H_{c,\mathrm{out}} - H_{c,\mathrm{in}}`);
    expect(TWO_STREAMS_STEPS[0]!.derivation!.map((d) => d.eq).join(" ")).toContain(String.raw`Q = m\,\lambda`);
    expect(TWO_STREAMS_STEPS[1]!.formula).toBe(String.raw`dQ = U\,(T_h - T_c)\,dA`);
  });
  it("builds U from films, fouling and wall, plane and tube", () => {
    const s = TWO_STREAMS_STEPS[2]!;
    expect(s.formula).toContain(String.raw`\frac{1}{h_h} + R_{f,h} + \frac{\delta}{k} + R_{f,c} + \frac{1}{h_c}`);
    expect(s.derivation![0]!.eq).toContain(String.raw`\frac{r_o \ln(r_o/r_i)}{k}`);
    expect(s.derivation![0]!.eq).toContain(String.raw`\frac{r_o}{r_i}\left(R_{f,i} + \frac{1}{h_i}\right)`);
    expect(s.body).toContain("the largest resistance controls");
  });
  it("names the two integrated forms and hands them to the next chapter, at a step that exists", () => {
    const s = TWO_STREAMS_STEPS[4]!;
    expect(s.formula).toContain(String.raw`Q = U\,A\,F\,\Delta T_\mathrm{lm}`);
    expect(s.derivation!.map((d) => d.eq).join(" ")).toContain(String.raw`\varepsilon = 1 - \exp(-\mathrm{NTU})`);
    expect(s.leadsTo?.tool).toBe("entu");
    expect(ENTU_STEPS.map((x) => x.title)).toContain(s.leadsTo!.stepTitle);
  });
  it("is written as a handbook: no section opens on a question, no list of objectives", () => {
    for (const s of TWO_STREAMS_STEPS) {
      expect(s.body.split(/(?<=[.?])\s/)[0]!.endsWith("?"), s.title).toBe(false);
      expect(/you will learn|objectives|by the end of/i.test(s.body), s.title).toBe(false);
    }
    for (const l of TWO_STREAMS_LIMITS) expect(l.body.length, l.id).toBeGreaterThan(40);
  });
});

describe("(b) the figures and the variants", () => {
  it("lists every variant and says where each is treated", () => {
    expect(HEAT_VARIANTS.map((v) => v.id)).toEqual(["sensible", "condensing", "boiling", "plate", "air", "jacket", "fired", "direct"]);
    for (const v of HEAT_VARIANTS) {
      expect(v.differs.length, v.id).toBeGreaterThan(20);
      expect(v.treated, v.id).toMatch(/engine|Engine/);
    }
  });
  it("the engine units the table names are registered in the engine's factory", () => {
    const src = read("src/unitOperations/UnitOperation.cpp");
    for (const u of ["heatExchanger", "phaseChanger", "boiler", "condenser", "evaporator", "coolingTower", "heater"])
      expect(src, u).toContain(`reg("${u}"`);
    const named = HEAT_VARIANTS.map((v) => v.treated).join(" ");
    for (const u of ["heatExchanger", "phaseChanger", "evaporator", "coolingTower"]) expect(named).toContain(u);
  });
  it("draws the wall element, the three profiles and the table, each with caption and units", () => {
    const raw = draw(null), h = text(raw);
    expect(h).toContain("An element of wall of area dA between a hot and a cold fluid");
    expect(h).toContain("fouling resistances R_f,h and R_f,c in m² K/W");
    expect(raw.match(/data-profile="/g)?.length).toBe(3);
    expect(h).toContain("measured from the end at which the hot stream enters");
    expect(raw.match(/data-heat-variant="/g)?.length).toBe(HEAT_VARIANTS.length);
  });
});

describe("(c) the engine reading, on the witness's golden rows", () => {
  const f = exchangerFacts(goldenRun());
  it("the kpi names the page reads are names the unit publishes and the golden pins", () => {
    const src = read("src/unitOperations/heatTransfer/HeatExchanger.cpp");
    for (const k of TWO_STREAMS_KPIS) {
      expect(new RegExp(`[kK]pis_?\\["${k}"\\]`).test(src), k).toBe(true);
      expect(GOLDEN.has(`kpi ${TWO_STREAMS_UNIT} ${k}`), k).toBe(true);
    }
  });
  it("the streams the page reads are the witness's", () => {
    const fs = read(`${CASE}/system/flowsheetDict`);
    for (const n of Object.values(TWO_STREAMS_STREAMS)) expect(fs, n).toContain(n);
    expect(fs).toContain(`name        ${TWO_STREAMS_UNIT};`);
  });
  it("the three resistances sum to 1/U", () => {
    expect(f.U_fromR! / f.U!).toBeCloseTo(1, 8);
    expect(f.share!.outer + f.share!.wall + f.share!.inner).toBeCloseTo(1, 12);
    expect(f.U!).toBeLessThan(Math.min(f.h_inner!, f.h_outer!));
  });
  it("the resistances are the tube-wall relation of the chapter on the case's own geometry", () => {
    const g = read(`${CASE}/system/flowsheetDict`);
    const num = (k: string): number => Number(new RegExp(`${k}\\s+([0-9.]+)`).exec(g)![1]);
    const dI = num("tubeID"), dO = num("tubeOD");
    expect(f.R_outer! * f.h_outer!).toBeCloseTo(1, 8);
    expect(f.R_inner! * f.h_inner! / (dO / dI)).toBeCloseTo(1, 8);
    expect(g).toContain("wallMaterial   carbonSteel");
    const k = (dO / 2) * Math.log(dO / dI) / f.R_wall!;   // the conductivity the engine used, W/(m K)
    expect(k).toBeCloseTo(50, 3);
  });
  it("the largest share is the side the engine names as controlling", () => {
    const top = f.share!.outer > f.share!.inner ? "shell-side film" : "tube-side film";
    expect(controllingSide(f.controlling)).toBe(top);
  });
  it("both balances close on the duty", () => {
    expect(f.hotSide! / f.Q_kW!).toBeCloseTo(1, 9);
    expect(f.coldSide! / f.Q_kW!).toBeCloseTo(1, 6);
    expect(Math.abs(f.gap_kW!)).toBeLessThan(1e-3);
    expect(Math.abs(f.hotCdT! / f.Q_kW! - 1)).toBeLessThan(0.01);   // constant-C product, within one per cent
    expect(Math.abs(f.coldCdT! / f.Q_kW! - 1)).toBeLessThan(0.01);
  });
  it("the page's log mean is the unit's, and Q/(U A LMTD) is a correction factor below one", () => {
    expect(f.lmtdPage! / f.LMTD!).toBeCloseTo(1, 6);
    expect(f.F!).toBeGreaterThan(0.75);
    expect(f.F!).toBeLessThan(1);
    expect(read(`${CASE}/system/flowsheetDict`)).toMatch(/passes\s+2;/);
  });
  it("no run, no numbers", () => {
    const e = exchangerFacts(null);
    expect([e.Q_kW, e.hotSide, e.coldSide, e.R_sum, e.U_fromR, e.share, e.lmtdPage, e.F]).toEqual(Array(8).fill(null));
    expect(controllingSide(e.controlling)).toBe("—");
  });
});

describe("(d) the page's problems", () => {
  it("problem 1: the resistances add, U is below the lowest film coefficient, the flux is the same in every layer", () => {
    const a = solvePlane(), p = TWO_STREAMS_PROBLEM.p1;
    expect(a.sumFouled).toBeCloseTo(a.rHot + a.rCold + a.rWall + a.rFoul, 15);
    expect(a.Ufouled).toBeCloseTo(575.54, 1);
    expect(a.Uclean).toBeCloseTo(650.41, 1);
    expect(a.Ufouled).toBeLessThan(Math.min(p.hHot, p.hCold));
    expect(a.shares.hot + a.shares.cold + a.shares.wall + a.shares.foul).toBeCloseTo(1, 12);
    expect(a.shares.cold).toBeGreaterThan(0.5);
    expect(p.hHot * (p.Th - a.Tsurf)).toBeCloseTo(a.q, 6);
  });
  it("problem 2: U_o A_o = U_i A_i, and only the gas film moves U", () => {
    const b = solveTube(), p = TWO_STREAMS_PROBLEM.p2;
    expect(b.base.Uo * p.dO).toBeCloseTo(b.Ui * p.dI, 9);
    expect(b.base.Uo).toBeLessThan(p.hI);
    expect(b.steamDoubled / b.base.Uo - 1).toBeLessThan(0.01);
    expect(b.airDoubled / b.base.Uo - 1).toBeGreaterThan(0.9);
  });
  it("problem 3: one duty on both streams; counter-current takes less area", () => {
    const c = solveCooler(), p = TWO_STREAMS_PROBLEM.p3;
    expect(c.Q).toBeCloseTo(336, 9);
    expect(p.mWater * p.cpWater * (c.TcOut - p.TcIn)).toBeCloseTo(c.Q, 9);
    expect(c.counter.A).toBeCloseTo(c.Q * 1000 / (p.U * c.counter.lm), 9);
    expect(c.counter.A).toBeLessThan(c.co.A);
    expect(c.co.dT2).toBeGreaterThan(0);
    expect(logMean(10, 10)).toBe(10);
    expect(logMean(10, -1)).toBeNull();
  });
  it("problem 4: a condensing stream, C_r = 0, eps = 1 - exp(-NTU)", () => {
    const d = solveCondenser(), p = TWO_STREAMS_PROBLEM.p4;
    expect(d.Q).toBeCloseTo(1254, 9);
    expect(d.steam * p.lambda).toBeCloseTo(d.Q, 9);
    expect(d.eps).toBeCloseTo(0.6, 12);
    expect(d.epsFromNtu).toBeCloseTo(d.eps, 12);
    expect(d.NTU).toBeCloseTo(-Math.log(1 - d.eps), 12);
    expect(d.arithmeticA).toBeLessThan(d.A);
  });
});

describe("(e) the page", () => {
  const raw = draw(goldenRun()), h = text(raw);
  it("draws the example with the engine's numbers and says whose each number is", () => {
    expect(h).toContain("Energy balance of each stream (engine run)");
    expect(h).toContain("Overall coefficient from the resistances (engine run)");
    expect(h).toContain("computed now by Choupo");
    expect(h).toContain(String(Number(kpi("Q_kW").toPrecision(5))));
    expect(h).toContain(String(Number(kpi("U").toPrecision(5))));
    expect(h).toContain("shell-side film");
    expect(raw).toContain('data-number-of="engine"');
    expect(raw).toContain('data-number-of="page"');
  });
  it("without a run it draws dashes, not numbers", () => {
    const e = text(draw(null));
    expect(e).not.toContain(String(Number(kpi("Q_kW").toPrecision(5))));
    expect(e).toContain("—");
  });
  it("draws four open problems, the solution apart from the statement, and no multiple choice", () => {
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(TWO_STREAMS_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(TWO_STREAMS_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(raw).not.toContain("Check your understanding");
    const sol = twoStreamsSolutions();
    for (const p of TWO_STREAMS_PROBLEMS) {
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(4);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
      for (const l of sol[p.n]!.lines) { expect(l).not.toContain("NaN"); expect(p.statement).not.toContain(l); }
    }
    expect(TWO_STREAMS_PROBLEMS[3]!.statement).toContain("condenses");
    expect(sol[4]!.lines.join(" ")).toContain("C_r = 0");
    expect(sol[3]!.lines.join(" ")).toContain("336.0 kW");
  });
  it("says which variants are not engine units, and ends with Limits and sources", () => {
    expect(h).toContain("Choupo has no plate exchanger, no air-cooled exchanger and no fired heater among its units");
    expect(h).toContain("Limits and sources");
    expect(h).toContain("Mean Temperature Difference in Design");
    expect(h).toContain("Process Heat Transfer");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, the first chapter of Heat, before the rating method", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "heat-between-two-streams")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(TWO_STREAMS_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "heat")!;
    expect(fam.steps[0]!.tool).toBe("heat-between-two-streams");
    expect(fam.steps[1]!.tool).toBe("entu");
    expect(familyOf("heat-between-two-streams")?.id).toBe("heat");
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "entu")!.discipline);
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${TWO_STREAMS_THEORY_LABEL}}`);
  });
});
