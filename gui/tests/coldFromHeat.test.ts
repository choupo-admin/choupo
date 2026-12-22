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
  coldFromHeat -- the chapter "Cold from heat" (tool id `cold-from-heat`, C776 slice B1).
  Defects caught:
    (a) a result number typed in the prose, the answer not first, a home missing;
    (b) the facts reading anything but the recorded native run of
        steady/power/heatPump02_water_vacuum_cycle (fixture c776_coldfromheat_water.json):
        the loop closes, the pump and the compressor lift the same mass across the
        same two pressures, the page's ratios reproduce the README's;
    (c) a second copy of the ejector: the jet's entrainment ratio equals the Laval
        chapter's own function called on the input the page builds, the boiler's
        motive state is that chapter's motive state;
    (d) a heat ratio of an absorption machine on the page with no reference id attached
        (the engine carries neither working pair as a chiller model);
    (e) the two records quoted by the absorption box drifting from the files they cite;
    (f) the wiring: the entry is live, the tool mounted, the homes in the tree.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { extractStructured } from "../src/adapters/WasmAdapter.js";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import type { CaseFiles } from "../src/case/types.js";
import { ColdFromHeatTool, coldBlocks, problemSolutions } from "../src/ui/methods/ColdFromHeatTool.js";
import {
  ABSORPTION_RECORDS, BOILER, LAVAL_MOTIVE, PUMP, boilerPerKg, boundFactors, boundTemperatures, boundaryResidual, coldPerKg,
  compressorCop, energy, jetEntrainment, jetHeatRatio, jetInput, kpi, liftCostRatio, loopSum, pressureRatio, pumpWork_W,
  reversibleHeatRatio, state,
} from "../src/ui/methods/coldFromHeatFacts.js";
import { COLD_LIMITS, COLD_OPENING, COLD_PROBLEMS, COLD_QUIZ, COLD_STEPS } from "../src/ui/methods/coldFromHeatLesson.js";
import { cops } from "../src/ui/methods/heatPumpCycleFacts.js";
import { EJECTOR_ETA, ejectorEntrainment } from "../src/ui/methods/lavalNozzle.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { carnotFactor } from "../src/ui/methods/utilitiesHeatMath.js";
import { WATER_CASE, golden, sameTo } from "./heatPumpFixtures.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const fx = JSON.parse(readFileSync(join(HERE, "fixtures", "c776_coldfromheat_water.json"), "utf-8")) as
  { exit: number; result: unknown; files: Record<string, string> };

function runOfFixture(): RunResult {
  expect(fx.exit).toBe(0);
  const log = `<<<Choupo:result-begin>>>\n${JSON.stringify(fx.result)}\n<<<Choupo:result-end>>>`;
  const ex = extractStructured(log, { thermoPackage: {}, controlDict: {}, flowsheet: { units: [
    { in: "liquidHP", outputs: ["twoPhaseLP"] }, { in: "twoPhaseLP", outputs: ["vapourLP"] },
    { in: "vapourLP", outputs: ["vapourHP"] }, { in: "vapourHP", outputs: ["liquidHP"] },
    { in: "coldLiquid", outputs: ["pumpedLiquid"] }, { in: "boilerFeed", outputs: ["motiveSteam"] }] } } as unknown as CaseFiles);
  const reportFiles: Record<string, string> = {}, csvFiles: Record<string, string> = {};
  for (const [k, v] of Object.entries(fx.files)) (k.startsWith("reports/") ? reportFiles : csvFiles)[k] = v;
  return { status: "done", log: "", ...ex, reportFiles, csvFiles } as unknown as RunResult;
}
const RUN = runOfFixture();

describe("(a) the chapter as data", () => {
  it("six steps, the answer first, with limits, an opening and no digit in the prose", () => {
    expect(COLD_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(COLD_STEPS[0]!.title).toMatch(/^Yes: heat can drive a refrigerator, in two ways$/);
    expect(COLD_LIMITS.length).toBeGreaterThan(3);
    const prose = COLD_STEPS.map((s) => s.body + (s.note ?? "")).join(" ") + COLD_OPENING;
    expect(prose).not.toMatch(/\d/);
    expect(prose).not.toMatch(/\b(you|your)\b/i);
  });
  it("the three homes are declared by the steps that decided them", () => {
    const ids = COLD_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id)).sort();
    expect(ids).toEqual(["absorption-refrigeration", "heat-ratio", "steam-jet-refrigeration"]);
  });
  it("the blocks follow the steps", () => {
    const parts = Object.fromEntries(["bound", "water", "absorption", "heatRatio", "jet", "compare", "problems"].map((k) => [k, k])) as never;
    const b = coldBlocks(parts);
    expect(b.slice(0, 6).map((x) => x.title)).toEqual(COLD_STEPS.map((s) => s.title));
    expect(b[6]!.title).toBe("Open problems");
  });
  it("the quiz points at steps that exist and the problems are three", () => {
    for (const q of COLD_QUIZ) for (const n of q.steps ?? []) expect(COLD_STEPS.some((s) => s.n === n)).toBe(true);
    expect(COLD_PROBLEMS.length).toBe(3);
  });
});

describe("(b) the water half reproduces the README of heatPump02", () => {
  it("the loop closes and the plant boundary residual is round-off", () => {
    expect(Math.abs(loopSum(energy(RUN))!)).toBeLessThan(1e-3);
    expect(Math.abs(boundaryResidual(RUN)!)).toBeLessThan(1e-6);
  });
  it("the cold, the compressor and the pump are the README's rows", () => {
    const e = energy(RUN);
    //  the golden rows of heatPump02 (1 kg/s), not retyped numbers
    const g = (kind: string, name: string, key: string): number => golden(WATER_CASE, kind, name, key);
    expect(sameTo(e.Qe!, g("kpi", "evaporator", "Q_kW"))).toBe(true);
    expect(sameTo(e.W!, g("kpi", "compressor", "W_shaft_kW"))).toBe(true);
    expect(sameTo(pumpWork_W(RUN)!, g("kpi", "liquidPump", "W_shaft"))).toBe(true);
    expect(kpi(RUN, PUMP.unit, "W_shaft_kW")! * 1000).toBeCloseTo(pumpWork_W(RUN)!, 9);
  });
  it("one quantity, one value: the ratios are the one function of the page", () => {
    const e = energy(RUN);
    expect(liftCostRatio(RUN)).toBe((e.W! * 1000) / pumpWork_W(RUN)!);
    expect(liftCostRatio(RUN)!).toBeGreaterThan(5e4);
    expect(compressorCop(RUN)).toBe(cops(e).cooling);
    expect(coldPerKg(RUN)! * state(RUN, "vapourLP").m!).toBeCloseTo(e.Qe!, 9);
    expect(pressureRatio(RUN)!).toBeCloseTo(state(RUN, "liquidHP").P! / state(RUN, "twoPhaseLP").P!, 12);
  });
  it("the pump and the compressor lift the same mass across the same two pressures", () => {
    expect(state(RUN, PUMP.inlet).m).toBeCloseTo(state(RUN, "vapourLP").m!, 12);
    expect(state(RUN, PUMP.inlet).P).toBeCloseTo(state(RUN, "twoPhaseLP").P!, 6);
    expect(state(RUN, PUMP.outlet).P).toBeCloseTo(state(RUN, "liquidHP").P!, 6);
  });
});

describe("(b2) the reversible bound", () => {
  it("is the product of the two factors and bounds the machines on the page", () => {
    const t = boundTemperatures(RUN)!;
    expect(t.Tg).toBe(400.3);
    expect(t.T0).toBe(308.15);
    const f = boundFactors(t);
    expect(f.engine).toBe(carnotFactor(t.Tg, t.T0));
    expect(reversibleHeatRatio(t)).toBeCloseTo(f.engine! * f.refrigerator!, 12);
    expect(jetHeatRatio(RUN)!).toBeLessThan(reversibleHeatRatio(t)!);
  });
});

describe("(c) the jet reads the Laval chapter's function and motive steam", () => {
  it("the boiler line delivers the Laval chapter's motive state", () => {
    const m = state(RUN, BOILER.outlet);
    expect(m.P).toBeCloseTo(LAVAL_MOTIVE.P, 6);
    expect(Math.abs(m.T! - LAVAL_MOTIVE.T)).toBeLessThan(1e-3);
  });
  it("the entrainment ratio is ejectorEntrainment on the input the page builds, at the run's pressure ratio", () => {
    const e = jetInput(RUN)!;
    expect(e.etaN).toBe(EJECTOR_ETA.etaN);
    expect(jetEntrainment(RUN)).toBe(ejectorEntrainment(e, pressureRatio(RUN)!));
    const w = jetEntrainment(RUN)!;
    expect(w).toBeGreaterThan(0.2);
    expect(w).toBeLessThan(0.35);
  });
  it("the heat ratio is the engine's two ratios times the model's entrainment ratio", () => {
    expect(jetHeatRatio(RUN)).toBeCloseTo(jetEntrainment(RUN)! * coldPerKg(RUN)! / boilerPerKg(RUN)!, 12);
  });
});

const html = renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
    createElement(ColdFromHeatTool as FC<{ run?: RunResult | null }>, { run: RUN }))));
const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("(d) no heat ratio of an absorption machine without a reference id", () => {
  //  A quotation of a published heat ratio enters here with the id of its verified reference; none is registered.
  const ABSORPTION_QUOTES: readonly { id: string; reference: string }[] = [];
  it("no sentence of the steps, the limits or the problems puts a number to an absorption machine", () => {
    const prose = COLD_STEPS.map((s) => s.title + ". " + s.body + " " + (s.note ?? "")).join(" ") + " " + COLD_LIMITS.map((l) => l.body).join(" ")
      + " " + COLD_PROBLEMS.map((p) => p.statement).join(" ") + " " + JSON.stringify(problemSolutions(RUN));
    for (const s of prose.split(/(?<=[.!?])\s+/)) {
      if (/absorption|absorber|chiller/i.test(s) && /\d/.test(s)) {
        expect(ABSORPTION_QUOTES.some((q) => s.includes(q.id) && q.reference.length > 0), `unreferenced number near absorption: ${s}`).toBe(true);
      }
    }
    expect(prose).not.toMatch(/absorption[^.]{0,80}(0\.\d|about \d)/i);
  });
  it("the table rows of an absorption machine's heat ratio read not run, with no digit", () => {
    expect(text).toContain("heat ratio of a real absorption machine not run");
    const row = /data-machine="absorption"[^>]*>(.*?)<\/tr>/.exec(html)![1]!.replace(/<[^>]*>/g, " ").replace(/&#x?[0-9a-f]+;/gi, "'");
    expect(row).toContain("not run");
    expect(row, row).not.toMatch(/\d/);
    for (const q of ABSORPTION_QUOTES) expect(q.reference).toMatch(/\S/);
  });
});

describe("(e) the records the absorption box quotes", () => {
  for (const rec of ABSORPTION_RECORDS) {
    it(`${rec.id}: line ${rec.line} of ${rec.file} holds its needle`, () => {
      const lines = readFileSync(join(ROOT, rec.file), "utf-8").split("\n");
      expect(lines[rec.line - 1]).toContain(rec.needle);
    });
  }
  it("the Pitzer pair has no temperature term and the Henry constant is a dilute fit", () => {
    const pz = readFileSync(join(ROOT, "data/standards/parameters/Pitzer/pairs/Li-Br.dat"), "utf-8");
    expect(pz).not.toMatch(/dbeta|beta0_T|temperature/i);
    expect(readFileSync(join(ROOT, "data/standards/parameters/Henry/NH3-water.dat"), "utf-8")).toMatch(/Trange\s+\(\s*273\s+373\s*\)/);
  });
});

describe("(f) the wiring and the page", () => {
  it("the entry is live and carries the Theory section it names", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "cold-from-heat");
    expect(t?.status).toBe("live");
    expect(t?.theory).toBe("sec:cold-from-heat");
  });
  it("the page shows the same reversible heat ratio in the opening and in the table", () => {
    const z = String(Number(reversibleHeatRatio(boundTemperatures(RUN))!.toPrecision(4)));
    expect((text.match(new RegExp(`\\b${z.replace(".", "\\.")}\\b`, "g")) ?? []).length).toBeGreaterThanOrEqual(2);
  });
  it("the absorption figure carries no digit and the box quotes two records", () => {
    const fig = html.slice(html.indexOf('data-figure="absorption"'), html.indexOf("</svg>", html.indexOf('data-figure="absorption"')));
    expect(fig.replace(/<[^>]*>/g, " ")).not.toMatch(/\d/);
    expect((html.match(/data-record="/g) ?? []).length).toBe(ABSORPTION_RECORDS.length);
  });
});
