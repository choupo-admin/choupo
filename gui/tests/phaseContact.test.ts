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
  phaseContact -- the chapter "Two phases in counter-current contact", the
  first chapter of the Absorption and extraction family (tool id
  `phase-contact`; BACKLOG C674).

  WHAT IS HELD.
    (a) the chapter as data: seven sections, the system before any method;
        the opening names the operating line, the equilibrium line and the
        minimum solvent; no section opens on a question;
    (b) the figures: the four streams and the boundary, and the variants
        against the chapters of the family that treat them (each named
        chapter is a label of the family in the curricular tree);
    (c) the engine reading, on the GOLDEN rows of the witness
        (tutorials/steady/absorption/absorber01_NH3_water/expected and its
        0/ files) and the stage profile of a recorded run: the solute leaves
        the gas and enters the liquid in one number, the stages lie on the
        operating line, the first and the last stage are the product streams;
    (d) the page's balances: the minimum solvent touches the equilibrium
        line, and the four problems' solutions close;
    (e) the page says whose each number is, draws four open problems with the
        solution apart from the statement, and no multiple choice;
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
  CONTACT_EQUIPMENT, CONTACT_THEORY_LABEL, CONTACT_VARIANTS, PhaseContactTool, contactBlocks, problemSolutions,
} from "../src/ui/methods/PhaseContactTool.js";
import {
  CONTACT_LIMITS, CONTACT_OPENING, CONTACT_PROBLEM, CONTACT_PROBLEMS, CONTACT_STEPS,
} from "../src/ui/methods/phaseContactLesson.js";
import {
  CONTACT_UNIT, CONTACT_WITNESS, contactFacts, drivingForces, equilibriumX, equilibriumY, minimumSolvent,
  solveExtraction, solveMinimum, solveScrubber, solveStripping,
} from "../src/ui/methods/phaseContactFacts.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const CASE = `tutorials/${CONTACT_WITNESS}`;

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

/** The stage profile of a recorded run of the witness (reports/unitOperations/scrubber/profile.csv of
 *  2026-12-19 (lot 42: water and ammonia on their vaporisation data), stage 1 at the top); the profile is
 *  not a golden row, so it is held here as a record. */
const PROFILE = {
  stage: [1, 2, 3, 4, 5, 6],
  T_K: [308.82901, 314.46446, 316.83363, 317.69939, 317.68937, 315.37935],
  x_NH3: [0.020259038, 0.031031591, 0.035584581, 0.037419199, 0.038650466, 0.043167126],
  y_NH3: [0.034674606, 0.065755298, 0.081975689, 0.088768579, 0.091495352, 0.093322032],
};

/** A RunResult made of GOLDEN rows and the recorded profile.  The ammonia of the two products is the
 *  authored feed less what the golden recovery says was absorbed; the golden flows check it. */
function goldenRun(): RunResult {
  const kp: Record<string, number> = {};
  for (const [k, v] of GOLDEN) if (k.startsWith(`kpi ${CONTACT_UNIT} `)) kp[k.split(" ")[2]!] = v;
  const gas = authored("gasFeed"), water = authored("solvent");
  const absorbed = gas["NH3"]! * gold(`kpi ${CONTACT_UNIT} recovery_NH3`);
  const frac = (f: Record<string, number>): Record<string, number> => {
    const t = Object.values(f).reduce((a, b) => a + b, 0);
    return Object.fromEntries(Object.entries(f).map(([c, v]) => [c, v / t]));
  };
  const s = (name: string, F: number, T: number, composition: Record<string, number>) =>
    ({ name, role: "feed" as const, F, T, P: 101325, composition, H_kW: -1 });
  return {
    status: "done", log: "", convergence: [], kpis: { [CONTACT_UNIT]: kp },
    streams: [
      s("gasFeed", gold("stream gasFeed F"), gold("stream gasFeed T"), frac(gas)),
      s("solvent", gold("stream solvent F"), gold("stream solvent T"), frac(water)),
      s("cleanGas", gold("stream cleanGas F"), gold("stream cleanGas T"), frac({ NH3: gas["NH3"]! - absorbed, N2: gas["N2"]! })),
      s("richLiquid", gold("stream richLiquid F"), gold("stream richLiquid T"), frac({ NH3: absorbed, water: water["water"]! })),
    ],
    profiles: [{ unit: CONTACT_UNIT, xAxis: "stage", columns: PROFILE }],
  } as unknown as RunResult;
}

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string =>
  wrap(createElement(PhaseContactTool as FC<{ result?: RunResult | null }>, { result: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const SECTIONS = [
  "The system and the solute balance",
  "Operating line",
  "Equilibrium line",
  "Minimum solvent ratio",
  "Driving force",
  "Variants and the chapters that treat them",
  "Example: scrubbing ammonia out of nitrogen",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections, the system first", () => {
    expect(CONTACT_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(CONTACT_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = contactBlocks({ system: null, variants: null, balance: null, stages: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the two phases and names the three lines of the method", () => {
    expect(CONTACT_OPENING.startsWith("Absorption, stripping and liquid-liquid extraction are one operation")).toBe(true);
    for (const w of ["operating line", "equilibrium", "driving force", "lower limit"]) expect(CONTACT_OPENING).toContain(w);
  });
  it("the first equation is the solute balance, and holds for the three operations", () => {
    expect(CONTACT_STEPS[0]!.formula).toContain("F_\\mathrm{s}\\,(Y_\\mathrm{in} - Y_\\mathrm{out}) = S_\\mathrm{s}\\,(X_\\mathrm{out} - X_\\mathrm{in})");
    for (const w of ["absorption", "stripping", "liquid-liquid extraction"]) expect(CONTACT_STEPS[0]!.body).toContain(w);
    expect(/Kremser|HETP|transfer unit/i.test(CONTACT_STEPS[0]!.body + CONTACT_STEPS[1]!.body)).toBe(false);
  });
  it("is written as a handbook: no section opens on a question, no list of objectives", () => {
    for (const s of CONTACT_STEPS) {
      expect(s.body.split(/(?<=[.?])\s/)[0]!.endsWith("?"), s.title).toBe(false);
      expect(/you will learn|objectives|by the end of/i.test(s.body), s.title).toBe(false);
    }
  });
  it("every limit has a body", () => {
    for (const l of CONTACT_LIMITS) expect(l.body.length, l.id).toBeGreaterThan(40);
  });
});

describe("(b) the figures", () => {
  it("draws the four streams, the boundary and the plane", () => {
    const raw = draw(null);
    for (const w of ["feed phase in", "feed phase out", "solvent phase in", "solvent phase out", "F_s, Y_in", "S_s, X_out",
      "boundary of the overall balance", "plane: Y, X"]) expect(raw, w).toContain(w);
  });
  it("the variants cover absorption, stripping and both extractions, each with a chapter of the family", () => {
    expect(CONTACT_VARIANTS.map((v) => v.id)).toEqual(["physical", "chemical", "stripping", "extraction-dilute", "extraction-ternary"]);
    const labels = METHOD_FAMILIES.find((f) => f.id === "absorption-extraction")!.steps.map((s) => s.label);
    for (const v of CONTACT_VARIANTS) {
      const named = [...v.treated.matchAll(/\b(Stages|Height|Coefficients|Extraction)\b/g)].map((m) => m[1]!);
      expect(named.length, v.id).toBeGreaterThan(0);
      for (const n of named) expect(labels, `${v.id}: ${n}`).toContain(n);
    }
    for (const e of CONTACT_EQUIPMENT) expect(labels, e.id).toContain(e.chapter);
  });
  it("the engine cases named in the figure are shipped", () => {
    for (const c of ["absorber01_NH3_water", "acetone05_luyben_absorber", "stripper01_NH3_water",
      "extract03_acetic_acid_mibk_perry", "extract01_ethanol_water_benzene"]) {
      expect(() => read(`tutorials/steady/absorption/${c}/${c}.cho`), c).not.toThrow();
    }
  });
});

describe("(c) the engine reading, on the witness's golden rows and the recorded profile", () => {
  const f = contactFacts(goldenRun());
  it("the golden rows agree with one another: the clean gas is the feed less the solute absorbed", () => {
    const gas = authored("gasFeed");
    const rec = gold(`kpi ${CONTACT_UNIT} recovery_NH3`);
    expect(gold("stream cleanGas F") * 3600).toBeCloseTo(gas["NH3"]! * (1 - rec) + gas["N2"]!, 4);
    expect(gold("stream richLiquid F") * 3600).toBeCloseTo(gas["NH3"]! * rec + authored("solvent")["water"]!, 4);
  });
  it("the solute lost by the gas is the solute gained by the liquid, and the recovery is the unit's", () => {
    expect(f.feedSide! / f.solventSide!).toBeCloseTo(1, 9);
    expect(f.recoveryPage!).toBeCloseTo(gold(`kpi ${CONTACT_UNIT} recovery_NH3`), 9);
    expect(f.Fs!).toBeCloseTo(f.FsOut!, 6);
    expect(f.Ss!).toBeCloseTo(f.SsOut!, 6);
    expect(f.Y_in!).toBeCloseTo(authored("gasFeed")["NH3"]! / authored("gasFeed")["N2"]!, 12);
  });
  it("the stages lie on the operating line of the second section", () => {
    expect(f.rows.length).toBe(6);
    for (const r of f.rows) expect(Math.abs(r.Yarriving! / r.YonLine! - 1), `stage ${r.stage}`).toBeLessThan(1e-4);
  });
  it("the first stage is the clean gas and the last is the liquid leaving", () => {
    expect(f.rows[0]!.y).toBeCloseTo(f.Y_out! / (1 + f.Y_out!), 6);
    expect(f.rows[5]!.x).toBeCloseTo(f.X_out! / (1 + f.X_out!), 6);
  });
  it("K = y / x rises down the column with the temperature, from the feed value", () => {
    expect(f.rows[0]!.K!).toBeGreaterThan(f.K_feed!);
    expect(f.rows[5]!.K!).toBeGreaterThan(f.rows[0]!.K!);
  });
  it("the driving force at the bottom shrinks from the cold-column value to a small one", () => {
    const D = drivingForces(f)!;
    expect(D.deltaIn).toBeCloseTo(f.Y_out!, 12);
    expect(D.deltaOutIsothermal!).toBeGreaterThan(5 * D.deltaOut);
    expect(D.deltaOut).toBeGreaterThan(0);
  });
  it("the minimum solvent is below the engine's feed, and the line then touches equilibrium", () => {
    const M = minimumSolvent(f)!;
    expect(M.SsMin).toBeLessThan(f.Ss!);
    expect(equilibriumY(f.K_feed!, M.Xstar)).toBeCloseTo(f.Y_in!, 12);
    expect(f.Fs! * M.ratioMin * (M.Xstar - f.X_in!)).toBeCloseTo(f.Fs! * (f.Y_in! - f.Y_out!), 9);
  });
  it("no run, no numbers", () => {
    const e = contactFacts(null);
    expect([e.Y_in, e.X_out, e.feedSide, e.recoveryPage]).toEqual([null, null, null, null]);
    expect(minimumSolvent(e)).toBeNull();
    expect(drivingForces(e)).toBeNull();
  });
});

describe("(d) the page's balances", () => {
  it("the equilibrium relation and its inverse agree", () => {
    expect(equilibriumX(0.8, equilibriumY(0.8, 0.07))).toBeCloseTo(0.07, 12);
    expect(equilibriumY(1, 0.07)).toBeCloseTo(0.07, 12);
  });
  it("problem 1: the solute and the totals close, and the shortcuts are not the answer", () => {
    const a = solveScrubber(), B = CONTACT_PROBLEM;
    expect(a.Fs).toBeCloseTo(950, 9);
    expect(a.soluteIn).toBeCloseTo(a.absorbed + (a.gasOut - a.Fs), 9);
    expect(a.gasOut + a.liquidOut).toBeCloseTo(B.gas + B.water, 9);
    expect(a.Fs * (a.Yin - a.Yout)).toBeCloseTo(B.water * a.Xout, 9);
    expect(Math.abs(a.wrongY / a.yOut - 1)).toBeGreaterThan(0.03);
    expect(Math.abs(a.wrongX / a.xout - 1)).toBeGreaterThan(0.03);
  });
  it("problem 2: at the minimum the operating line meets the equilibrium line; Problem 1's water is above it", () => {
    const a = solveScrubber(), m = solveMinimum();
    expect(equilibriumY(CONTACT_PROBLEM.K, m.Xstar)).toBeCloseTo(a.Yin, 12);
    expect(m.ratioMin).toBeCloseTo(0.75, 9);
    expect(m.SsMin).toBeCloseTo(712.5, 6);
    expect(CONTACT_PROBLEM.water).toBeGreaterThan(m.SsMin);
    expect(m.Ss * m.Xout).toBeCloseTo(a.absorbed, 9);
    expect(m.wrongSsMin).toBeGreaterThan(m.SsMin * 1.05);
  });
  it("problem 3: the air leaving stays below equilibrium with the liquid entering", () => {
    const s = solveStripping(), B = CONTACT_PROBLEM;
    expect(s.Ls).toBeCloseTo(B.liquid * (1 - B.xIn), 9);
    expect(s.G * s.GoutRatio).toBeCloseTo(s.removed, 9);
    expect(s.yOut).toBeLessThan(s.yEq);
    expect(s.G / s.Gmin).toBeCloseTo(B.airMultiple, 12);
    expect(s.wrongGmin).toBeGreaterThan(s.Gmin * 1.05);
  });
  it("problem 4: the masses close and the inverted distribution gives an absurd solvent flow", () => {
    const e = solveExtraction(), B = CONTACT_PROBLEM;
    expect(e.extract + e.raffinate).toBeCloseTo(B.feed + e.Ss, 9);
    expect(e.Ss * e.Xout).toBeCloseTo(e.removed, 9);
    expect(e.Xstar).toBeCloseTo(B.m * e.Yin, 12);
    expect(e.wrongSsMin).toBeGreaterThan(B.feed);
    expect(e.SsMin).toBeLessThan(B.feed);
  });
});

describe("(e) the page", () => {
  const h = text(draw(goldenRun()));
  it("draws the engine tables with their numbers and says whose each number is", () => {
    expect(h).toContain("Table 1. Solute balance of the whole column (engine run)");
    expect(h).toContain("Table 2. Operating line and equilibrium, stage by stage (engine run)");
    expect(h).toContain("computed now by Choupo");
    expect(h).toContain(String(Number(gold(`kpi ${CONTACT_UNIT} recovery_NH3`).toPrecision(4))));
  });
  it("draws six stage rows and the driving-force reading", () => {
    const raw = draw(goldenRun());
    expect(raw.match(/data-stage="\d"/g)?.length).toBe(6);
    expect(raw).toContain("data-forces-read");
  });
  it("without a run it draws dashes and defers the reading", () => {
    const e = text(draw(null));
    expect(e).toContain("The driving forces and the minimum are written here when the engine run has ended.");
  });
  it("draws four open problems, the solution apart from the statement, and no multiple choice", () => {
    const raw = draw(goldenRun());
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(CONTACT_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(CONTACT_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    const sol = problemSolutions();
    for (const p of CONTACT_PROBLEMS) {
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
    }
    expect(CONTACT_PROBLEMS.length).toBeGreaterThanOrEqual(3);
    expect(sol[2]!.lines.join(" ")).toContain("712.5 kmol/h");
  });
  it("ends with Limits and sources", () => {
    expect(h).toContain("Limits and sources");
    expect(h).toContain("Separation Process Principles");
    expect(h).toContain("Mass-Transfer Operations");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, the first chapter of Absorption and extraction, before the Kremser chapter", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "phase-contact")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(CONTACT_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "absorption-extraction")!;
    expect(fam.steps[0]!.tool).toBe("phase-contact");
    expect(fam.steps[1]!.tool).toBe("kremser");
    expect(familyOf("phase-contact")?.id).toBe("absorption-extraction");
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "kremser")!.discipline);
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${CONTACT_THEORY_LABEL}}`);
  });
});
