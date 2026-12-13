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
  adsorptionOperation.test -- the chapter "Adsorption as an operation: a
  fluid, a solid and a capacity" (tool id `adsorption-operation`, the first
  chapter of the Adsorption family; BACKLOG C674).

  WHAT IS HELD.
    (a) the chapter as data: ten sections, the system first; the opening names
        capacity, selectivity, rate and the cycle; the formulas;
    (b) the figures: system, isotherm kinds (with the five the review asked
        for and a source for each), gas against liquid, regeneration, the map;
    (c) the engine reading, on RECORDED RUNS (tests/fixtures/c705_beads13X_2mm
        and c674_batch11_tank): the page's balance line holds on every row,
        t_st evaluated from engine numbers closes to the engine's within the
        stated margin, the shares of the resistances sum to one;
    (d) the case inputs held to the dictionaries;
    (e) the page's problems close;
    (f) the wiring: first of the family, registry, theory label, references.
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
  ADSOP_THEORY_LABEL, AdsorptionOperationTool, FAMILY_MAP, GAS_LIQUID, ISOTHERM_KINDS, REGENERATION, adsopBlocks,
  problemSolutions, type AdsopRuns,
} from "../src/ui/methods/AdsorptionOperationTool.js";
import { ADSOP_LIMITS, ADSOP_OPENING, ADSOP_PROBLEM, ADSOP_PROBLEMS, ADSOP_STEPS } from "../src/ui/methods/adsorptionOperationLesson.js";
import {
  BED_INPUTS, BED_UNIT, TANK_INPUTS, TANK_UNIT, bedFacts, solveBed, solveDose, solveSwing, solveUnused, tankFacts,
} from "../src/ui/methods/adsorptionOperationFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const fixture = (n: string) => JSON.parse(readFileSync(join(HERE, "fixtures", n), "utf-8"));

const bedFx = fixture("c705_beads13X_2mm.json");
const tankFx = fixture("c674_batch11_tank.json");
const BED_RUN = { status: "done", log: "", convergence: [], streams: [], kpis: { [BED_UNIT]: bedFx.kpis }, trajectory: bedFx.trajectory } as unknown as RunResult;
const TANK_RUN = { status: "done", log: "", convergence: [], streams: [], kpis: { [TANK_UNIT]: tankFx.kpis.adsorber }, trajectory: tankFx.trajectory } as unknown as RunResult;
const RUNS: AdsopRuns = { bed: BED_RUN, tank: TANK_RUN };

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (runs: AdsopRuns): string => wrap(createElement(AdsorptionOperationTool as FC<{ runs?: AdsopRuns }>, { runs }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const SECTIONS = [
  "The system and the solute balance",
  "Capacity: the isotherm",
  "The kinds of isotherm",
  "Several solutes: competition and selectivity",
  "The stirred tank: the operating line and the isotherm",
  "The fixed bed: the front and the stoichiometric time",
  "Rates: resistances in series",
  "Gas and liquid side by side",
  "Regeneration and the cycle",
  "The map of the family",
] as const;

describe("(a) the chapter as data", () => {
  it("has ten sections, the system first", () => {
    expect(ADSOP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ADSOP_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = adsopBlocks({ system: null, isotherms: null, tank: null, bed: null, gasLiquid: null, regeneration: null, map: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the three things of the system and names capacity, selectivity, rate and the cycle", () => {
    expect(ADSOP_OPENING.startsWith("Adsorption is an operation")).toBe(true);
    for (const w of ["capacity", "selectivity", "rate", "cycle", "fixed bed", "stirred tank"]) expect(ADSOP_OPENING).toContain(w);
  });
  it("carries the balance, the Langmuir form, the extended form, the line, t_st and the working capacity", () => {
    expect(ADSOP_STEPS[0]!.formula).toContain("m\\,(q - q_{0}) = V\\,(c_{0} - c)");
    expect(ADSOP_STEPS[2]!.formula).toContain("\\frac{q_\\mathrm{max}\\,K\\,c}{1 + K\\,c}");
    expect(ADSOP_STEPS[3]!.formula).toContain("\\sum_{j}");
    expect(ADSOP_STEPS[4]!.formula).toContain("\\frac{V}{m}");
    expect(ADSOP_STEPS[5]!.formula).toContain("t_\\mathrm{st} = \\frac{L}{u}");
    expect(ADSOP_STEPS[8]!.formula).toContain("\\Delta q");
  });
  it("is a handbook: no section opens on a question", () => {
    for (const s of ADSOP_STEPS) expect(s.body.split(/(?<=[.?])\s/)[0]!.endsWith("?"), s.title).toBe(false);
  });
  it("the step on the bed derives the time from the balance, and every limit has a body", () => {
    expect(ADSOP_STEPS[5]!.derivation!.length).toBeGreaterThanOrEqual(3);
    for (const l of ADSOP_LIMITS) expect(l.body.length, l.id).toBeGreaterThan(40);
  });
});

describe("(b) the figures", () => {
  const raw = draw(RUNS);
  it("names the five isotherm forms the review asked for, each with a form, a use and a source", () => {
    const ids = ISOTHERM_KINDS.map((k) => k.id);
    for (const id of ["langmuir", "freundlich", "bet", "toth", "sips", "dubinin"]) expect(ids).toContain(id);
    for (const k of ISOTHERM_KINDS) { expect(k.form.length, k.id).toBeGreaterThan(4); expect(k.use.length, k.id).toBeGreaterThan(20); expect(k.source.length, k.id).toBeGreaterThan(8); }
    expect(raw.match(/data-isotherm="/g)?.length).toBe(ISOTHERM_KINDS.length);
  });
  it("draws the system, the gas-liquid table, the three regenerations and the map of six chapters", () => {
    expect(raw).toContain("boundary of the solute balance");
    expect(raw.match(/data-row="/g)?.length).toBe(GAS_LIQUID.length);
    expect(REGENERATION.map((r) => r.id)).toEqual(["tsa", "psa", "elution"]);
    expect(raw.match(/data-regeneration-row="/g)?.length).toBe(3);
    expect(FAMILY_MAP.length).toBe(6);
    expect(raw.match(/data-chapter="/g)?.length).toBe(6);
  });
  it("every chapter of the map is a live tool of the Adsorption family", () => {
    for (const r of FAMILY_MAP) {
      expect(METHOD_TOOLS.find((m) => m.id === r.tool)?.status, r.tool).toBe("live");
      expect(familyOf(r.tool)?.id, r.tool).toBe("adsorption");
    }
  });
  it("draws the two charts with the engine rows and the marks", () => {
    expect(raw).toContain('data-series="engine rows"');
    expect(raw).toContain('data-series="balance line"');
    expect(raw).toContain('data-series="outlet"');
    expect(text(raw)).toContain("t_st");
  });
});

describe("(c) the engine reading", () => {
  const t = tankFacts(TANK_RUN)!, b = bedFacts(BED_RUN)!;
  it("the closed vessel: the line holds on every engine row and the balance gives the engine's loading", () => {
    expect(t).not.toBeNull();
    expect(t.worstLineResidual).toBeLessThan(1e-6);
    expect(t.qFromBalance).toBeCloseTo(t.qFinal, 9);
    expect(t.rows[0]!.q).toBe(0);
  });
  it("the line meets the isotherm just beyond the end of the run", () => {
    expect(t.qInf).toBeGreaterThan(t.qFinal);
    expect(t.approach).toBeGreaterThan(0.99);
    expect(t.approach).toBeLessThan(1);
    expect(t.qInf).toBeCloseTo(TANK_INPUTS.H * t.pInf, 12);
    // the header of the case states q_inf = 0.4978868094 mol/kg
    expect(t.qInf).toBeCloseTo(0.4978868094, 3);
  });
  it("the bed: the engine's stoichiometric time is L/u times its retention factor", () => {
    expect(b.tStFromR).toBeCloseTo(b.tSt, 6);
  });
  it("the bed: t_st from the engine's numbers closes to the engine's within 0.05 %", () => {
    expect(Math.abs(b.tStRelDiff)).toBeLessThan(5e-4);
    expect(b.RPage).toBeCloseTo(b.R, 0);
  });
  it("the bed: the capacity used and the unused length agree with the engine's times", () => {
    expect(b.capacityUsed).toBeCloseTo(b.tB / b.tSt, 12);
    expect(b.lub).toBeCloseTo(BED_INPUTS.L * (1 - b.tB / b.tSt), 12);
    expect(b.tB).toBeLessThan(b.tSt);
  });
  it("the shares of the resistances sum to one and the micropores hold the front", () => {
    expect(b.shareFilm + b.shareMacro + b.shareMicro).toBeCloseTo(1, 3);
    expect(b.shareMicro).toBeGreaterThan(b.shareMacro);
  });
  it("the outlet curve starts at zero and ends at the feed", () => {
    expect(b.curve.r[0]).toBe(0);
    expect(b.curve.r[b.curve.r.length - 1]!).toBeGreaterThan(0.99);
  });
  it("the page's numbers are the fixtures' numbers", () => {
    const h = text(draw(RUNS));
    expect(h).toContain(String(Number(bedFx.kpis.t_stoichiometric_CO2.toPrecision(4))));
    expect(h).toContain(String(Number(bedFx.kpis.t_breakthrough_5pct_CO2.toPrecision(4))));
    expect(h).toContain(String(Number(tankFx.kpis.adsorber.q_CO2_final.toPrecision(4))));
  });
  it("no run, no numbers", () => {
    expect(tankFacts(null)).toBeNull();
    expect(bedFacts(null)).toBeNull();
    const h = text(draw({ bed: null, tank: null }));
    expect(h).toContain("written here when the engine run has ended");
  });
});

describe("(d) the case inputs are the dictionaries'", () => {
  const num = (src: string, re: RegExp): number => Number(re.exec(src)![1]);
  it("the bed", () => {
    const fs = read("tutorials/batch/adsorber/batch31_glass_bed_packings/system/flowsheetDict");
    expect(num(fs, /\bL\s+([0-9.]+)\s+m;/)).toBe(BED_INPUTS.L);
    expect(num(fs, /\bu\s+([0-9.]+)\s+m\/s;/)).toBe(BED_INPUTS.u);
    expect(num(fs, /\beps\s+([0-9.]+);/)).toBe(BED_INPUTS.eps);
    expect(num(read("tutorials/batch/adsorber/batch31_glass_bed_packings/constant/adsorbents/zeolite13X_beads.dat"), /rho_bulk\s+([0-9.]+);/)).toBe(BED_INPUTS.rhoB);
  });
  it("the closed vessel", () => {
    const c = "tutorials/batch/adsorber/batch11_adsorber_henry";
    expect(num(read(`${c}/0/internalStates/adsorber`), /\bV\s+([0-9.]+);/)).toBe(TANK_INPUTS.V);
    expect(num(read(`${c}/0/internalStates/adsorber`), /totalMoles\s+([0-9.]+);/) * 1000).toBe(TANK_INPUTS.n0);
    expect(num(read(`${c}/system/flowsheetDict`), /m_ads\s+([0-9.]+)\s+kg;/)).toBe(TANK_INPUTS.m);
    expect(num(read(`${c}/constant/parameters/adsorption/equilibria/henrySorbent/CO2.dat`), /H_298\s+([0-9.]+);/)).toBe(TANK_INPUTS.H);
  });
});

describe("(e) the page's problems", () => {
  it("problem 1: the powder holds what the liquid lost", () => {
    const d = solveDose(), B = ADSOP_PROBLEM;
    expect(d.m * d.q).toBeCloseTo(B.V * (B.c0 - B.cEnd), 12);
    expect(d.m).toBeCloseTo(0.6, 12);
    expect(d.wrongM).toBeGreaterThan(1.05 * d.m);
  });
  it("problem 2: the retention factor and the time", () => {
    const b = solveBed(), B = ADSOP_PROBLEM;
    expect(b.R).toBeCloseTo(B.eps + B.rhoB * B.qStar / B.cFeed, 12);
    expect(b.tSt).toBeCloseTo(30 * b.R, 9);
    expect(b.voidShare).toBeLessThan(0.01);
  });
  it("problem 3: the used fraction and the unused length are complements", () => {
    const u = solveUnused(), B = ADSOP_PROBLEM;
    expect(u.lub).toBeCloseTo(B.L * (1 - u.used), 12);
    expect(u.lub + B.L * u.used).toBeCloseTo(B.L, 12);
    expect(u.Lneeded - u.lub).toBeCloseTo(B.L, 12);
  });
  it("problem 4: the working capacity is below the saturation loading and shortens the feed time in proportion", () => {
    const s = solveSwing(), B = ADSOP_PROBLEM;
    expect(s.dq).toBeLessThan(B.qAds);
    expect(s.ratio).toBeCloseTo(s.dq / B.qAds, 12);
    expect(s.tFeed).toBeLessThan(s.tClean);
  });
  it("draws four open problems with the solution apart and no multiple choice", () => {
    const raw = draw(RUNS);
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(ADSOP_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(ADSOP_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    const sol = problemSolutions();
    for (const p of ADSOP_PROBLEMS) { expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3); expect(sol[p.n]!.error.length).toBeGreaterThan(30); }
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, the first chapter of Adsorption, before the Isotherm chapter", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "adsorption-operation")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(ADSOP_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "adsorption")!;
    expect(fam.steps[0]!.tool).toBe("adsorption-operation");
    expect(fam.steps[1]!.tool).toBe("adsorption-isotherms");
    expect(familyOf("adsorption-operation")?.id).toBe("adsorption");
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "adsorption-isotherms")!.discipline);
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${ADSOP_THEORY_LABEL}}`);
  });
  it("draws Limits and sources with the primary papers", () => {
    const h = text(draw(RUNS));
    expect(h).toContain("Limits and sources");
    for (const w of ["Langmuir", "Brunauer", "Sips", "Skarstrom", "Principles of Adsorption and Adsorption Processes"]) expect(h).toContain(w);
  });
});
