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
  dryingBalance -- the chapter "Moisture and heat balances of a dryer", the
  first chapter of the Drying family (tool id `drying-balance`; BACKLOG C674).

  WHAT IS HELD.
    (a) the chapter as data: seven sections in a handbook's order, the solid
        before any gas; the opening names both choices; no section opens on
        a question;
    (b) the figure: three heat supplies against three vapour destinations,
        every column head with its pressure, its temperature and its balance;
    (c) the engine reading, on the GOLDEN rows of the witness
        (tutorials/steady/drying/solidDryer01_sugar/expected and its 0/hotAir):
        the unit's water removed, the solid side m_s (X_in - X_out) and the
        gas side G (Y_out - Y_in) are one number; the kpi names the page
        reads are names SolidDryer.cpp publishes;
    (d) the page's balances: the contact route closes on its own terms, and
        the four problems' solutions close (dry solid conserved, water
        balance on both sides, heat balance of the steam);
    (e) the page says the engine has no contact or vacuum dryer, marks that
        route as the page's, and draws the problems with the solution apart
        from the statement and no multiple choice;
    (f) the wiring: registry entry, first step of the family, theory label
        present in the Theory Guide, the references drawn.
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
  BALANCE_THEORY_LABEL, DRYER_MATRIX, DryingBalanceTool, balanceBlocks, problemSolutions,
} from "../src/ui/methods/DryingBalanceTool.js";
import {
  BALANCE_LIMITS, BALANCE_OPENING, BALANCE_PROBLEM, BALANCE_PROBLEMS, BALANCE_STEPS,
} from "../src/ui/methods/dryingBalanceLesson.js";
import {
  BALANCE_STREAMS, BALANCE_UNIT, BALANCE_WITNESS, DECLARED, MOLAR_MASS,
  contactRoute, convectiveFacts, gasSide, heaterDuty, solveAir, solveSteam, solveVacuum, solveWater,
} from "../src/ui/methods/dryingBalanceFacts.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const CASE = `tutorials/${BALANCE_WITNESS}`;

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

/** The authored molar flows of a 0/ stream file, kmol/h (the first componentMolarFlows block). */
function authored(file: string): Record<string, number> {
  const raw = read(`${CASE}/0/${file}`).replace(/\/\*[\s\S]*?\*\//g, "");
  const blk = /componentMolarFlows\s*\{([^}]*)\}/.exec(raw)![1]!;
  const out: Record<string, number> = {};
  for (const m of blk.matchAll(/(\w+)\s+([-+0-9.eE]+)\s+kmol\/h/g)) out[m[1]!] = Number(m[2]);
  return out;
}

/** A RunResult made of GOLDEN rows only: the kpis of the unit, the hot air as authored, and the
 *  exhaust as the hot air plus the water the golden says the unit removed. */
function goldenRun(): RunResult {
  const kp: Record<string, number> = {};
  for (const [k, v] of GOLDEN) if (k.startsWith(`kpi ${BALANCE_UNIT} `)) kp[k.split(" ")[2]!] = v;
  const air = authored("hotAir");
  const Fin = Object.values(air).reduce((a, b) => a + b, 0) / 3600;
  const removed = gold(`kpi ${BALANCE_UNIT} water_removed`) / MOLAR_MASS["water"]!; // kmol/s
  const out = { ...air, water: air["water"]! + removed * 3600 };
  const Fout = Object.values(out).reduce((a, b) => a + b, 0) / 3600;
  const frac = (f: Record<string, number>): Record<string, number> => {
    const t = Object.values(f).reduce((a, b) => a + b, 0);
    return Object.fromEntries(Object.entries(f).map(([c, v]) => [c, v / t]));
  };
  const s = (name: string, F: number, T: number, composition: Record<string, number>, H_kW: number) =>
    ({ name, role: "feed" as const, F, T, P: 1e5, composition, H_kW });
  return {
    status: "done", log: "", convergence: [], kpis: { [BALANCE_UNIT]: kp },
    streams: [
      s(BALANCE_STREAMS.hotAir, Fin, gold("stream hotAir T"), frac(air), -100),
      s(BALANCE_STREAMS.exhaust, Fout, gold("stream humidExhaust T"), frac(out), -300),
      s(BALANCE_STREAMS.wetSolid, gold("stream wetSolid F"), gold("stream wetSolid T"), { water: 0.79, sucrose: 0.21 }, -500),
      s(BALANCE_STREAMS.drySolid, gold("stream drySolid F"), gold("stream drySolid T"), { sucrose: 1 }, -300),
    ],
  } as unknown as RunResult;
}

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string =>
  wrap(createElement(DryingBalanceTool as FC<{ result?: RunResult | null }>, { result: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const SECTIONS = [
  "Moisture content and the water to remove",
  "Heat requirement",
  "Heat supply and vapour destination",
  "Vapour into a carrier gas",
  "Vapour into a condenser under vacuum",
  "Vapour into superheated steam",
  "Example: one solid by two routes",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections in a handbook's order, the solid before any gas", () => {
    expect(BALANCE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(BALANCE_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = balanceBlocks({ figure: null, convective: null, contact: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the solid, names both choices, and puts the chart in one branch", () => {
    expect(BALANCE_OPENING.startsWith("Drying removes a liquid, usually water, from a wet solid")).toBe(true);
    expect(BALANCE_OPENING).toContain("how the heat reaches the solid");
    expect(BALANCE_OPENING).toContain("where the vapour goes");
    expect(BALANCE_OPENING).toContain("only the first of the three uses the humidity of a gas and its chart");
    expect(/psychromet|humid/i.test(BALANCE_STEPS[0]!.body + BALANCE_STEPS[1]!.body)).toBe(false);
  });
  it("is written as a handbook: no section opens on a question, no list of objectives", () => {
    for (const s of BALANCE_STEPS) {
      expect(s.body.split(/(?<=[.?])\s/)[0]!.endsWith("?"), s.title).toBe(false);
      expect(/you will learn|objectives|by the end of/i.test(s.body), s.title).toBe(false);
    }
  });
  it("names superheated-steam drying and writes the balance of each destination", () => {
    expect(BALANCE_STEPS[5]!.body).toContain("superheated-steam dryer");
    expect(BALANCE_STEPS[3]!.formula).toContain("G\\,(Y_\\mathrm{out} - Y_\\mathrm{in})");
    expect(BALANCE_STEPS[4]!.formula).toContain("m_c = m_s\\,(X_\\mathrm{in} - X_\\mathrm{out})");
    expect(BALANCE_STEPS[5]!.formula).toContain("m_p = m_s\\,(X_\\mathrm{in} - X_\\mathrm{out})");
    expect(BALANCE_STEPS[3]!.leadsTo?.tool).toBe("psychro");
  });
  it("every limit has a body", () => {
    for (const l of BALANCE_LIMITS) expect(l.body.length, l.id).toBeGreaterThan(40);
  });
});

describe("(b) the figure", () => {
  it("is three heat supplies against three vapour destinations, every cell filled", () => {
    expect(DRYER_MATRIX.destinations.map((d) => d.id)).toEqual(["gas", "condenser", "steam"]);
    expect(DRYER_MATRIX.supplies.map((s) => s.id)).toEqual(["direct", "indirect", "radiant"]);
    for (const s of DRYER_MATRIX.supplies) {
      expect(s.cells.length).toBe(3);
      for (const c of s.cells) expect(c.length).toBeGreaterThan(0);
    }
  });
  it("every column head carries a pressure in kPa, a temperature statement and its water balance", () => {
    for (const d of DRYER_MATRIX.destinations) {
      expect(d.conditions, d.id).toMatch(/kPa/);
      expect(d.conditions, d.id).toMatch(/°C|temperature/);
      expect(d.balance, d.id).toContain("m_s (X_in − X_out)");
    }
  });
  it("is drawn with its caption and units", () => {
    const h = text(draw(null));
    expect(h).toContain("Dryers by heat supply (rows) and vapour destination (columns)");
    expect(h).toContain("kg of water per kg of dry solid");
    expect(h).toContain("Vacuum tray (shelf) dryer");
    expect(h).toContain("Superheated-steam fluidised-bed, pneumatic and band dryers");
  });
});

describe("(c) the engine reading, on the witness's golden rows", () => {
  const f = convectiveFacts(goldenRun());
  it("the kpi names the page reads are names the unit publishes", () => {
    const src = read("src/unitOperations/heatTransfer/SolidDryer.cpp");
    for (const k of ["X_initial", "X_final", "X_equilibrium", "water_removed", "drySolid_flow", "T_out", "T_wetbulb"]) {
      expect(src, k).toContain(`kpis_["${k}"]`);
      expect(GOLDEN.has(`kpi ${BALANCE_UNIT} ${k}`), k).toBe(true);
    }
  });
  it("the water balance is one number read three ways", () => {
    expect(f.waterRemoved).toBeCloseTo(gold(`kpi ${BALANCE_UNIT} water_removed`), 12);
    expect(f.solidSide! / f.waterRemoved!).toBeCloseTo(1, 3);
    expect(f.gasSideWater! / f.waterRemoved!).toBeCloseTo(1, 6);
  });
  it("the humidity ratio of the hot air is that of the authored stream", () => {
    const a = authored("hotAir");
    const dry = a["N2"]! * MOLAR_MASS["N2"]! + a["O2"]! * MOLAR_MASS["O2"]! + a["Ar"]! * MOLAR_MASS["Ar"]!;
    expect(f.gasIn.Y).toBeCloseTo(a["water"]! * MOLAR_MASS["water"]! / dry, 10);
    expect(f.gasIn.G).toBeCloseTo(dry / 3600, 8);
    expect(f.gasOut.Y!).toBeGreaterThan(f.gasIn.Y!);
  });
  it("a gas stream with a component of unknown molar mass gives no humidity ratio", () => {
    const r = goldenRun();
    (r.streams[0]!.composition as Record<string, number>)["helium"] = 0.01;
    expect(gasSide(r, BALANCE_STREAMS.hotAir).Y).toBeNull();
  });
  it("no run, no numbers", () => {
    const e = convectiveFacts(null);
    expect([e.X_in, e.m_s, e.solidSide, e.gasSideWater, e.enthalpyResidual]).toEqual([null, null, null, null, null]);
    expect(heaterDuty(e)).toBeNull();
    expect(contactRoute(e)).toBeNull();
  });
});

describe("(d) the page's balances", () => {
  const f = convectiveFacts(goldenRun());
  it("the heater duty is G c_H (T_in - T_0) on the engine's air", () => {
    const h = heaterDuty(f)!;
    expect(h.cH).toBeCloseTo(DECLARED.cAir + f.gasIn.Y! * DECLARED.cVapour, 12);
    expect(h.Q).toBeCloseTo(f.gasIn.G! * h.cH * (f.gasIn.T! - DECLARED.T0), 9);
    expect(h.perKg).toBeGreaterThan(DECLARED.lambda); // a direct dryer spends more than the latent heat
  });
  it("the contact route removes the same water and spends close to the latent heat", () => {
    const c = contactRoute(f)!;
    expect(c.m_w).toBeCloseTo(f.solidSide!, 12);
    expect(c.Q).toBeCloseTo(c.latent + c.sensible, 9);
    expect(c.latent / c.m_w).toBeCloseTo(DECLARED.lambda, 9);
    expect(Math.abs(c.perKg / DECLARED.lambda - 1)).toBeLessThan(0.05);
    expect(heaterDuty(f)!.perKg).toBeGreaterThan(c.perKg);
  });
  it("problem 1: the dry solid is conserved and the wet-basis subtraction is not the answer", () => {
    const w = solveWater();
    expect(w.ms).toBeCloseTo(780, 9);
    expect(w.mw).toBeCloseTo(387.5, 6);
    expect(w.product * (1 - BALANCE_PROBLEM.wOut)).toBeCloseTo(w.ms, 9);
    expect(w.product * BALANCE_PROBLEM.wOut + w.mw).toBeCloseTo(BALANCE_PROBLEM.feed * BALANCE_PROBLEM.wIn, 9);
    expect(Math.abs(w.wrong - w.mw)).toBeGreaterThan(10);
  });
  it("problem 2: the air takes up exactly the water removed", () => {
    const a = solveAir(), w = solveWater();
    expect(a.G * (BALANCE_PROBLEM.Yout - BALANCE_PROBLEM.Yin)).toBeCloseTo(w.mw, 9);
    expect(a.G).toBeCloseTo(11071.43, 1);
    expect(a.Q).toBeCloseTo(377.8, 0);
  });
  it("problem 3: wall heat = condenser duty + sensible heat", () => {
    const v = solveVacuum();
    expect(v.Q).toBeCloseTo(v.Qc + v.sensible, 9);
    expect(v.Qc).toBeCloseTo(387.5 * 2392 / 3600, 6);
    expect(v.perKg).toBeLessThan(solveAir().perKg);
  });
  it("problem 4: the steam's sensible heat is the heat the solid and its vapour take", () => {
    const s = solveSteam();
    const given = s.S * BALANCE_PROBLEM.cv * (BALANCE_PROBLEM.TsIn - BALANCE_PROBLEM.TsOut) / 3600;
    expect(given).toBeCloseTo(s.floor + s.superheat, 9);
    expect(s.purge).toBeCloseTo(solveWater().mw, 12);
    expect(s.perKgWater).toBeGreaterThan(10);
  });
});

describe("(e) the page", () => {
  const h = text(draw(goldenRun()));
  it("draws the engine route with its numbers and says whose each number is", () => {
    expect(h).toContain("Route 1. Direct dryer, vapour into hot air (engine run)");
    expect(h).toContain("computed now by Choupo");
    expect(h).toContain(String(Number(gold(`kpi ${BALANCE_UNIT} water_removed`).toPrecision(4))));
  });
  it("says the engine has no contact or vacuum dryer and marks the route as the page's", () => {
    expect(h).toContain("Choupo has no contact dryer and no vacuum dryer among its units");
    expect(h).toContain("Route 2. Contact dryer under vacuum, vapour into a condenser (balance of the page)");
    expect(h).toContain("Both routes remove");
  });
  it("without a run it draws dashes and no comparison", () => {
    const e = text(draw(null));
    expect(e).toContain("The comparison of the two routes is written here when the engine run of Route 1 has ended.");
    expect(e).not.toContain("Both routes remove");
  });
  it("draws four open problems, the solution apart from the statement, and no multiple choice", () => {
    const raw = draw(goldenRun());
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(BALANCE_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(BALANCE_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(raw).not.toContain("Check your understanding");
    const sol = problemSolutions();
    for (const p of BALANCE_PROBLEMS) {
      expect(p.statement).not.toContain(sol[p.n]!.lines[sol[p.n]!.lines.length - 1]!);
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
    }
    expect(sol[1]!.lines.join(" ")).toContain("387.5 kg water/h");
  });
  it("ends with Limits and sources", () => {
    expect(h).toContain("Limits and sources");
    expect(h).toContain("Perry's Chemical Engineers' Handbook");
    expect(h).toContain("Handbook of Industrial Drying");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, the first chapter of Drying, before the chart", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "drying-balance")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(BALANCE_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "drying")!;
    expect(fam.steps[0]!.tool).toBe("drying-balance");
    expect(fam.steps[1]!.tool).toBe("psychro");
    expect(familyOf("drying-balance")?.id).toBe("drying");
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "psychro")!.discipline);
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${BALANCE_THEORY_LABEL}}`);
  });
});
