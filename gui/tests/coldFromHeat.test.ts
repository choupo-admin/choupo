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
        motive state is that chapter's motive state; the stored results of the engine's
        ejector unit (C777) on another duty than the run's, the page saying that the perfect
        gas OVERSTATES the jet (it did until C777), or the two not shown side by side;
    (d) a heat ratio of an absorption machine on the page with no reference id attached
        (the engine carries neither working pair as a chiller model);
    (e) the two records quoted by the absorption box drifting from the files they cite;
    (f) the wiring: the entry is live, the tool mounted, the homes in the tree;
    (g) the figures (C1030): one missing; the condenser, the evaporator or the valve of one of the
        three schematics out of the place it has in the others; a line without its arrowhead; a
        number of a figure that differs from its facts row; an arrow, cube or bar off its scale; a
        tick on a qualitative axis.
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
import { niceTicks } from "../src/ui/methods/axisTicks.js";
import { LAYOUT, T0_KNOB, TE_KNOB, TG_KNOB, paidRows } from "../src/ui/methods/ColdFromHeatFigures.js";
import { ColdFromHeatTool, coldBlocks, problemSolutions } from "../src/ui/methods/ColdFromHeatTool.js";
import {
  ABSORPTION_QUOTE, ABSORPTION_RECORDS, BOILER, LAVAL_MOTIVE, PUMP, boilerPerKg, boundFactors, boundTemperatures, boundaryResidual, coldPerKg, compressionPerKg,
  compressorCop, energy, jetEntrainment, jetHeatRatio, jetInput, kpi, liftCostRatio, loopSum, pressureRatio, pumpWork_W,
  pumpPerKg, reversibleHeatRatio, sig, specificVolumes, state, unitEntrainment, unitJetHeatRatio,
} from "../src/ui/methods/coldFromHeatFacts.js";
import { COLD_LIMITS, COLD_OPENING, COLD_PROBLEMS, COLD_QUIZ, COLD_STEPS } from "../src/ui/methods/coldFromHeatLesson.js";
import { EJECTOR_TABLE, coldJetRow } from "../src/ui/methods/ejectorUnit.js";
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
    const parts = Object.fromEntries(["machines", "bound", "glass", "volumes", "water", "absorption", "heatRatio", "jet", "compare", "problems"].map((k) => [k, k])) as never;
    const b = coldBlocks(parts);
    expect(b.slice(0, 6).map((x) => x.title)).toEqual(COLD_STEPS.map((s) => s.title));
    expect(b[6]!.title).toBe("Open problems");
    //  the volume of the vapor stands behind its prediction, and the machine it speaks of stands before it
    expect(b[1]!.pieces.map((p) => p.kind)).toEqual(["step", "bench", "predict", "bench"]);
    expect(b[1]!.pieces[2]).toMatchObject({ kind: "predict", id: "cold-water-volume", children: "volumes" });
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
    expect(unitJetHeatRatio(RUN)).toBeCloseTo(unitEntrainment() * coldPerKg(RUN)! / boilerPerKg(RUN)!, 12);
  });
  it("the ejector unit was run on the streams, the pressures and the efficiencies of this page", () => {
    const e = jetInput(RUN)!, d = EJECTOR_TABLE.cold.duty;
    for (const [a, b] of [[d.Pm, e.Pm], [d.Tm, e.Tm], [d.Ps, e.Ps], [d.Ts, e.Ts], [EJECTOR_TABLE.cold.cr, pressureRatio(RUN)!],
      [EJECTOR_TABLE.cold.k, e.k], [coldJetRow("omega").page, jetEntrainment(RUN)!]] as const) expect(a / b).toBeCloseTo(1, 5);
    expect([d.etaN, d.etaM, EJECTOR_TABLE.cold.etaD]).toEqual([e.etaN, e.etaM, e.etaD]);
  });
  it("the perfect gas understates the jet, the page says so with the numbers of both, and nowhere the opposite", () => {
    for (const key of ["drop", "jet", "omega"]) expect(coldJetRow(key).unit, key).toBeGreaterThan(coldJetRow(key).page);
    const said = [COLD_STEPS.find((s) => s.n === 5)!.body, COLD_LIMITS.find((l) => l.id === "jet-model")!.body, JSON.stringify(COLD_QUIZ), JSON.stringify(problemSolutions(RUN))];
    for (const s of said) expect(s).toMatch(/understates|model is low/);
    expect(JSON.stringify([COLD_STEPS, COLD_LIMITS, COLD_QUIZ, COLD_PROBLEMS, problemSolutions(RUN)])).not.toMatch(/overstate/i);
    const table = /data-table="jet".*?<\/table>/.exec(html)![0].replace(/<[^>]*>/g, " ");
    for (const key of ["drop", "jet", "omega"]) for (const v of [coldJetRow(key).page, coldJetRow(key).unit]) expect(table).toContain(` ${sig(key === "drop" ? 3 : 4)(v)} `);
    expect(table).toContain(` ${sig(3)(jetHeatRatio(RUN))} `); expect(table).toContain(` ${sig(3)(unitJetHeatRatio(RUN))} `);
  });
});

const html = renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
    createElement(ColdFromHeatTool as FC<{ run?: RunResult | null }>, { run: RUN }))));
const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("(d) no heat ratio of an absorption machine without a reference id", () => {
  //  A quotation of a published heat ratio enters here with the id of its verified reference.
  const ABSORPTION_QUOTES: readonly { id: string; reference: string }[] = [{ id: ABSORPTION_QUOTE.reference, reference: "lessonReferences.json, cold-from-heat" }];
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
  it("the quoted machine is the one the reference record holds: its hot water and its ratio, as read in the source", () => {
    const refs = (JSON.parse(readFileSync(join(ROOT, "gui/src/ui/methods/lessonReferences.json"), "utf-8")) as
      { lessons: Record<string, { references: { text: string; verified: { evidence: string } }[] }> }).lessons["cold-from-heat"]!.references;
    const ev = refs.find((x) => x.text.includes(ABSORPTION_QUOTE.reference))!.verified.evidence;
    expect(ev).toContain(`${ABSORPTION_QUOTE.table} hot water inlet ${ABSORPTION_QUOTE.hotWater_F} and`);
    expect(ev).toContain(`single stage, cooling COP ${ABSORPTION_QUOTE.heatRatio.toFixed(2)} and`);
  });
  it("every row of the page that puts a number to an absorption machine names the reference", () => {
    const rows = [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map((m) => m[1]!.replace(/<[^>]*>/g, " ")).filter((x) => /absorption/i.test(x));
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const x of rows) expect(x).toContain(ABSORPTION_QUOTE.reference);
  });
});

describe("(e) the records the absorption box quotes", () => {
  for (const rec of ABSORPTION_RECORDS) {
    it(`${rec.id}: line ${rec.line} of ${rec.file} holds its needle`, () => {
      const lines = readFileSync(join(ROOT, rec.file), "utf-8").split("\n");
      expect(lines[rec.line - 1]).toContain(rec.needle);
    });
  }
  it("the window of the lithium bromide formulation is the one the box states, the tutorial it names exists, and the Henry constant is a dilute fit", () => {
    const lb = readFileSync(join(ROOT, "data/standards/parameters/PatekLiBr/LiBr-water.dat"), "utf-8");
    const says = ABSORPTION_RECORDS.find((r) => r.id === "libr")!.says;
    expect(says).toContain(`from ${Math.floor(Number(/Tmin\s+([\d.]+)/.exec(lb)![1]))} to ${/Tmax\s+([\d.]+)/.exec(lb)![1]} K`);
    expect(says).toContain(`up to ${100 * Number(/wMax\s+([\d.]+)/.exec(lb)![1])} %`);
    expect(readFileSync(join(ROOT, "data/standards/parameters/solution/LiBr-water.dat"), "utf-8")).toMatch(/dedicatedFormulation\s*\{\s*model\s+PatekLiBr;/);
    const named = /steady\/power\/libr04_\w+/.exec(html)![0];
    expect(readFileSync(join(ROOT, "tutorials", named, "constant/thermoPhysPropDict"), "utf-8")).toMatch(/components\s*\(\s*LiBr\s+water\s*\)/);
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
  it("the absorption box quotes its records", () => {
    expect((html.match(/data-record="/g) ?? []).length).toBe(ABSORPTION_RECORDS.length);
  });
});

/** The markup of one figure, up to the next one or the end of the page. */
function figure(id: string): string {
  const i = html.indexOf(`data-figure="${id}"`);
  expect(i, id).toBeGreaterThan(0);
  const n = html.indexOf('data-figure="', i + 13);
  return html.slice(i, n < 0 ? undefined : n);
}
const drawn = (id: string): string => (figure(id).match(/<svg.*?<\/svg>/g) ?? []).filter((x) => x.includes("viewBox")).join(" ");
const words = (x: string): string => x.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const attr = (x: string, near: string, name: string): number => Number(new RegExp(`${near}[^>]*? ${name}="([-\\d.]+)"`).exec(x)![1]);
const g3 = sig(3), g4 = sig(4), g5 = sig(5);

describe("(g) the figures", () => {
  it("stand on the page in the order of the argument", () => {
    expect([...html.matchAll(/data-figure="([^"]+)"/g)].map((m) => m[1])).toEqual(
      ["three-machines", "carnot-pair", "bound-plot", "water-machine", "lift", "absorption", "ejector", "rejected-heat"]);
  });
  it("the three machines share the place of condenser, evaporator and valve, and each has its own right-hand side", () => {
    const panels = [...figure("three-machines").matchAll(/<svg[^>]*data-machine-panel="([^"]+)".*?<\/svg>/g)];
    expect(panels.map((m) => m[1])).toEqual(["compressor", "absorption", "jet"]);
    const own = { compressor: ["compressor"], jet: ["ejector", "boiler", "feed-pump"],
      absorption: ["generator", "absorber", "solution-pump", "solution-valve", "solution-exchanger"] } as Record<string, string[]>;
    for (const part of ["condenser", "evaporator", "valve"]) {
      const at = panels.map((m) => new RegExp(`<g data-part="${part}">.*?</g>`).exec(m[0])![0]);
      expect(new Set(at).size, part).toBe(1);
    }
    expect(panels[0]![0]).toContain(`x="${LAYOUT.condenser.x}" y="${LAYOUT.condenser.y}"`);
    for (const m of panels) {
      const parts = [...m[0].matchAll(/data-part="([^"]+)"/g)].map((x) => x[1]).filter((x) => !["condenser", "evaporator", "valve"].includes(x!));
      expect(parts.sort(), m[1]).toEqual([...own[m[1]!]!].sort());
      //  every pipe ends in a head, and energy enters and leaves
      const pipes = m[0].match(/<g data-flow="">.*?<\/g>/g)!;
      for (const p of pipes) expect(p).toMatch(/<polyline.*<polygon/);
      for (const k of ["cold", "reject", "work"]) expect(m[0]).toContain(`data-energy="${k}"`);
      expect(m[0].includes('data-energy="heat"')).toBe(m[1] !== "compressor");
      expect(words(m[0])).not.toMatch(/\d/);
    }
  });
  it("the arrows of the Carnot pair are to scale, close both first laws, and print the numbers of the table", () => {
    const f = drawn("carnot-pair"), t = boundTemperatures(RUN)!, b = boundFactors(t), z = reversibleHeatRatio(t)!;
    const w = (k: string): number[] => [...f.matchAll(new RegExp(`data-energy="${k}" data-width="([\\d.]+)"`, "g"))].map((m) => Number(m[1]));
    const [qg] = w("heat"), [qe] = w("cold"), [work] = w("work"), [r1, r2] = w("reject");
    expect(work! / qg!).toBeCloseTo(b.engine!, 10);
    expect(qe! / qg!).toBeCloseTo(z, 10);
    expect(r1! + work!).toBeCloseTo(qg!, 9);
    expect(r2!).toBeCloseTo(qe! + work!, 9);
    for (const s of [`${g5(t.Tg)} K`, `${g5(t.T0)} K`, `${g5(t.Te)} K`, `${g4(b.engine)} of work`, `${g4(z)} of cold`]) expect(words(f)).toContain(s);
  });
  it("cubes and bars of the two lifts are to scale and print the numbers of the table", () => {
    const f = drawn("lift"), v = specificVolumes(RUN)!, wc = compressionPerKg(RUN)!, wp = pumpPerKg(RUN)!;
    const edge = (id: string): number => attr(f, `data-cube="${id}"`, "data-edge");
    expect((edge("vapor") / edge("liquid")) ** 3 / (v.vapor / v.liquid)).toBeCloseTo(1, 9);
    const bar = (id: string): number => Number(new RegExp(`width="([-\\d.e]+)"[^>]*data-bar="${id}"`).exec(f)![1]);
    expect(bar("compressor") / bar("pump") / (wc / wp)).toBeCloseTo(1, 6);
    expect(bar("compressor") / bar("pump") / liftCostRatio(RUN)!).toBeCloseTo(1, 6);
    const mag = Math.round(bar("pump-magnified") / bar("pump"));
    expect(words(f)).toContain(`${mag.toLocaleString("en-US").replace(/,/g, " ")} times wider`);
    //  the liquid volume is the pump's own, and the table shows what the figure shows
    expect(v.liquid / (kpi(RUN, PUMP.unit, "v_molar_liq")! * 1000 / 18.015268)).toBeCloseTo(1, 3);
    for (const s of [`${g4(v.vapor)} m³`, `${g4(v.liquid)} m³`, `${g5(wc)} kJ/kg`, `${g5(wp * 1000)} J/kg`]) expect(words(f)).toContain(s);
    const table = words(/data-table="water".*?<\/table>/.exec(html)![0]);
    for (const s of [g4(v.vapor), g4(v.liquid), g5(wc), g5(pumpWork_W(RUN))]) expect(table).toContain(` ${s} `);
  });
  it("the ejector's profiles are called qualitative and carry no number", () => {
    expect(words(drawn("ejector"))).not.toMatch(/\d/);
    expect(words(figure("ejector"))).toContain("The profiles are qualitative");
    expect(figure("ejector")).toContain("data-shock");
  });
  it("the plot of the bound opens on the example of the page and its controls start there", () => {
    const t = boundTemperatures(RUN)!, z = g4(reversibleHeatRatio(t));
    expect(TG_KNOB.def).toBeCloseTo(t.Tg - 273.15, 9);
    expect(T0_KNOB.def).toBeCloseTo(t.T0 - 273.15, 9);
    expect(TE_KNOB.def).toBeCloseTo(t.Te - 273.15, 9);
    expect(words(drawn("bound-plot"))).toContain(`example: ${z}`);
    expect(words(figure("bound-plot"))).toContain(`gives ${z} units of cold`);
    //  no corner of the controls leaves the domain of the bound
    expect(TG_KNOB.min).toBeGreaterThan(T0_KNOB.max);
    expect(T0_KNOB.min).toBeGreaterThan(TE_KNOB.max);
    //  what the caption says of water below its normal boiling point, in the example
    expect(reversibleHeatRatio({ ...t, Tg: 273.15 + 90 })!).toBeGreaterThan(1);
  });
  it("the bars of the last figure are one over the ratios of the tables", () => {
    const rows = Object.fromEntries(paidRows(RUN).map((x) => [x.id, x.paid!]));
    expect(rows.compressor).toBe(1 / compressorCop(RUN)!);
    expect(rows.absorption).toBe(1 / ABSORPTION_QUOTE.heatRatio);
    expect(rows.jet).toBe(1 / jetHeatRatio(RUN)!);
    expect(rows.reversible).toBe(1 / reversibleHeatRatio(boundTemperatures(RUN))!);
    //  the compressor's bar is the condenser's duty over the evaporator's, by the first law of the run
    const e = energy(RUN);
    expect(1 + rows.compressor!).toBeCloseTo(-e.Qc! / e.Qe!, 6);
    //  the text calls the bar of the steam jet the longest
    expect(Math.max(...Object.values(rows))).toBe(rows.jet);
    for (const v of Object.values(rows)) expect(words(drawn("rejected-heat"))).toContain(g3(1 + v));
    expect(words(figure("rejected-heat"))).toContain(ABSORPTION_QUOTE.reference);
    for (const n of niceTicks(0, 6, 6)) expect(Number.isInteger(n)).toBe(true);
  });
});
