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

/*---------------------------------------------------------------------------*\
  heatPumpLive -- the live half of the chapter "How a heat pump works" (tool id
  `heat-pump-cycle`, C776 slices A2-A3).  Defects caught:
    (a) a knob outside the box the engine was measured in: the 32 recorded corners
        (fixtures c776_heatpump_corners.json, real native output) all exit 0, close the
        loop, stay below the Carnot bound taken at the extreme temperatures and carry
        NO "EXTRAPOLATED" line (the equation's window ends at 725 K); a corner that
        extrapolated would pass silently otherwise;
    (b) an override that misses its line of the dictionary (the two temperature knobs
        write the T lines of the properties case, the five cycle values the valve, the
        compressor and the two outlet words) or matches twice: applied here to the files
        on disk, through the page's one override mechanism;
    (c) the chain: the cycle's stream pressures are the properties run's psat (1e-9
        relative) and the evaporator prints the asked temperature;
    (d) the ledgers: the exergy ledger sums to the work, the surroundings temperature
        read from it is the engine's, the page's per-kilogram lengths add;
    (e) one quantity, one value: the figures the page shows twice (COP, the splitter's
        COP, the fractions) are one text, and the record's declared fraction is the
        record's own text;
    (f) the predictions and the quiz agree with the recorded runs.
  The live path runs on the WASM engine, which these tests cannot run: they read recorded
  NATIVE runs and say so.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { applyDictOverride } from "../src/case/methodRun.js";
import { carnotCooling, copValue } from "../src/ui/methods/copArithmetic.js";
import { HeatPumpCycleTool, heatPumpPredictions, problemSolutions, type HeatPumpRuns } from "../src/ui/methods/HeatPumpCycleTool.js";
import {
  KNOBS, NAMED, NAMED_IDS, cops, cycleOverrides, declaredKnobs, domePoints, energy, exergyFraction, exergyLedger, exergyResidual,
  largestDestruction, ledgerSurroundings, namedKnobs, propsOverrides, saturationPressures, saturationTemperatures, specificEnergies,
  state, statesSpecific, NH3_RECORD_FRACTION, carnot, kpi, VALVE, COND_ROW, EVAP_ROW, saturationRow, runRow,
} from "../src/ui/methods/heatPumpCycleFacts.js";
import { HEATPUMP_QUIZ } from "../src/ui/methods/heatPumpCycleLesson.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { commitPrediction, resetPredictions } from "../src/ui/methods/lessonPredict.js";
import { coilKW, workKW } from "../src/ui/methods/notVillainFacts.js";
import { CYCLE, DOME, RECORDED_RUNS } from "./heatPumpFixtures.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const text = (rel: string): string => readFileSync(join(ROOT, rel), "utf-8");

interface Corner {
  knobs: { Te: number; Tc: number; eta: number; SH: number; SC: number };
  exitProps: number; exitCycle: number; extrapolatedLines: number; pressuresBar: [string, string];
  compact: { W: number; Qe: number; Qc: number; TsatE: number; TsatC: number; Tout: number; residual_kW: number; converged: boolean };
}
const CORNERS = (JSON.parse(readFileSync(join(HERE, "fixtures", "c776_heatpump_corners.json"), "utf-8")) as { corners: Corner[] }).corners;

describe("(a) the knob box: 32 recorded native corners", () => {
  it("the corners are the corners of the knob table", () => {
    expect(CORNERS).toHaveLength(32);
    const k = (id: string) => KNOBS.find((x) => x.id === id)!;
    const ends = (_id: string, key: keyof Corner["knobs"]): number[] => [...new Set(CORNERS.map((c) => c.knobs[key]))].sort((a, b) => a - b);
    expect(ends("evapT", "Te")).toEqual([k("evapT").min, k("evapT").max]);
    expect(ends("condT", "Tc")).toEqual([k("condT").min, k("condT").max]);
    expect(ends("eta", "eta")).toEqual([k("eta").min, k("eta").max]);
    expect(ends("superheat", "SH")).toEqual([k("superheat").min, k("superheat").max]);
    expect(ends("subcool", "SC")).toEqual([k("subcool").min, k("subcool").max]);
  });
  it("every corner exits 0, converges and closes the loop, with no EXTRAPOLATED line in either log", () => {
    for (const c of CORNERS) {
      const tag = JSON.stringify(c.knobs);
      expect(c.exitProps, tag).toBe(0);
      expect(c.exitCycle, tag).toBe(0);
      expect(c.compact.converged, tag).toBe(true);
      expect(c.extrapolatedLines, `${tag}: the engine's extrapolation sentence`).toBe(0);
      expect(Math.abs(c.compact.residual_kW), tag).toBeLessThan(1e-6);
      expect(Math.abs(c.compact.W + c.compact.Qe + c.compact.Qc), tag).toBeLessThan(1e-6);
    }
  });
  it("the compressor outlet stays inside the validity of the equation (725 K)", () => {
    for (const c of CORNERS) expect(c.compact.Tout, JSON.stringify(c.knobs)).toBeLessThanOrEqual(725);
  });
  it("COP of cooling stays below the Carnot bound, on the printed temperatures and on the extreme temperatures", () => {
    for (const c of CORNERS) {
      const cop = copValue(c.compact.Qe, c.compact.W);
      expect(cop, JSON.stringify(c.knobs)).toBeLessThan(carnotCooling(c.compact.TsatE, c.compact.TsatC));
      //  S3-1 of the review: with superheat the fluid takes heat up to T_e + SH, with subcooling it rejects down to T_c - SC;
      //  where those two cross (the smallest lifts) the extreme-temperature bound is unbounded and holds no information
      const hot = c.compact.TsatE + c.knobs.SH, cold = c.compact.TsatC - c.knobs.SC;
      if (cold > hot) expect(cop, JSON.stringify(c.knobs)).toBeLessThan(carnotCooling(hot, cold));
    }
  });
  it("the evaporator prints the asked temperature at every corner (the two homes of a saturation temperature agree)", () => {
    for (const c of CORNERS) {
      expect(Math.abs(c.compact.TsatE - c.knobs.Te), JSON.stringify(c.knobs)).toBeLessThan(5e-3);
      expect(Math.abs(c.compact.TsatC - c.knobs.Tc), JSON.stringify(c.knobs)).toBeLessThan(5e-3);
    }
  });
});

describe("(b) the overrides land on the case text on disk", () => {
  const props = text("tutorials/props/thermo/refEoS03_ammonia_dome/system/propsDict");
  const flow = text("tutorials/steady/power/heatPump01_ammonia_cycle/system/flowsheetDict");
  it("the declared knobs are the case's own values", () => {
    const d = declaredKnobs();
    expect(props).toMatch(new RegExp(`^\\s*T ${d.evapT} K;`, "m"));
    expect(props).toMatch(new RegExp(`^\\s*T ${d.condT} K;`, "m"));
    expect(flow).toMatch(new RegExp(`^\\s*eta\\s+${d.eta};`, "m"));
  });
  it("the two temperatures write the evap and the cond lines and nothing else", () => {
    let t = props;
    for (const o of propsOverrides({ evapT: 250.5, condT: 320.25 })) t = applyDictOverride(t, o);
    expect(t).toMatch(/^\s*T 250\.5 K;/m);
    expect(t).toMatch(/^\s*T 320\.25 K;/m);
    expect(t).toContain("saturation { T 240 K; }");
  });
  it("the cycle overrides write the two pressures, the efficiency and both outlet words", () => {
    let t = flow;
    for (const o of cycleOverrides({ ...declaredKnobs(), eta: 0.9, superheat: 5, subcool: 2.5 }, { low: 290639.6, high: 1349992.2 })) t = applyDictOverride(t, o);
    expect(t).toMatch(/^\s*P 2\.906396 bar;/m);
    expect(t).toMatch(/^\s*P_out 13\.499922 bar;/m);
    expect(t).toMatch(/^\s*eta\s+0\.9;/m);
    expect(t).toMatch(/^\s*superheat 5 K;/m);
    expect(t).toMatch(/^\s*subcool 2\.5 K;/m);
    expect(t).not.toMatch(/outletState\s+saturated/);
  });
  it("with no superheat and no subcooling the saturated words stay", () => {
    let t = flow;
    for (const o of cycleOverrides(declaredKnobs(), { low: 290639.6, high: 1349992.2 })) t = applyDictOverride(t, o);
    expect(t).toContain("outletState saturatedVapour;");
    expect(t).toContain("outletState saturatedLiquid;");
  });
  it("the records the page reads are on disk: the dome of the properties case carries every row", () => {
    const d = domePoints(DOME);
    expect(d.map((p) => p.T)).toEqual([200, 225, 250, 275, 300, 325, 350, 375, 400]);
    for (const p of d) { expect(p.hV).toBeGreaterThan(p.hL); expect(p.sV).toBeGreaterThan(p.sL); }
  });
});

describe("(c) the chain: properties first, then the cycle", () => {
  it("the cycle's stream pressures are the properties run's psat, and the pressures follow the knobs", () => {
    for (const id of NAMED_IDS) {
      const run = RECORDED_RUNS.named[id]!;
      const p = saturationPressures(run.props)!;
      const low = state(run.cycle, VALVE.outlet).P!, high = state(run.cycle, VALVE.inlet).P!;
      expect(Math.abs(p.low - low) / low, id).toBeLessThan(1e-8);
      expect(Math.abs(p.high - high) / high, id).toBeLessThan(1e-8);
      const T = saturationTemperatures(run.cycle), k = namedKnobs(id);
      expect(Math.abs(T.Te! - k.evapT), `${id}: evaporator`).toBeLessThan(5e-3);
      expect(Math.abs(T.Tc! - k.condT), `${id}: condenser`).toBeLessThan(5e-3);
    }
  });
  it("the base named run is the case's own run", () => {
    expect(Math.abs(energy(RECORDED_RUNS.named["base"]!.cycle).W! / energy(CYCLE).W! - 1)).toBeLessThan(1e-6);
  });
  it("no recorded named run extrapolates", () => {
    const fx = JSON.parse(readFileSync(join(HERE, "fixtures", "c776_heatpump_runs.json"), "utf-8")) as { runs: Record<string, { extrapolatedLines: number }> };
    for (const id of NAMED_IDS) expect(fx.runs[id]!.extrapolatedLines, id).toBe(0);
  });
});

describe("(d) the ledgers close", () => {
  it("the exergy ledger sums to the work, and its surroundings are the engine's 298.15 K", () => {
    for (const id of NAMED_IDS) {
      const run = RECORDED_RUNS.named[id]!.cycle, l = exergyLedger(run);
      expect(Math.abs(exergyResidual(l)!) / l.work!, id).toBeLessThan(1e-6);
      expect(ledgerSurroundings(run)!, id).toBeCloseTo(298.15, 4);
    }
  });
  it("the base run: the compressor destroys the most; the two products are the fractions of the work", () => {
    const l = exergyLedger(CYCLE);
    expect(largestDestruction(l)).toBe("compressor");
    expect(Math.abs((l.cold! + l.rejected! + l.destroyed!) / l.work! - 1)).toBeLessThan(1e-6);
    expect(exergyFraction(l, "refrigerator")! + exergyFraction(l, "heatPump")!).toBeLessThan(1);
    expect(l.evaporator!).toBeLessThan(1e-6);
  });
  it("the lengths of the log P-h diagram add, and equal the table of step 3 divided by the mass flow", () => {
    const q = specificEnergies(CYCLE), e = energy(CYCLE), m = state(CYCLE, VALVE.inlet).m!;
    expect(Math.abs(q.check!)).toBeLessThan(1e-6);
    expect(q.qe!).toBeCloseTo(e.Qe! / m, 9);
    expect(q.qc!).toBeCloseTo(-e.Qc! / m, 9);
  });
  it("the four states carry an entropy from the ledger, on the dome's datum", () => {
    const st = statesSpecific(CYCLE);
    expect(st.every((s) => s.s !== null)).toBe(true);
    //  the liquid after the condenser is the saturated liquid of the properties case at the condensing temperature
    expect(st[0]!.s!).toBeCloseTo(Number(saturationRowEntropy("sL", COND_ROW)) / 1000, 3);
    expect(st[2]!.s!).toBeCloseTo(Number(saturationRowEntropy("sV", EVAP_ROW)) / 1000, 3);
    expect(st[3]!.s!).toBeGreaterThan(st[2]!.s!);
  });
});

function saturationRowEntropy(col: "sL" | "sV", file: string): number {
  const row = DOME.csvFiles![file]!.trim().split("\n").map((l) => l.split(","));
  return Number(row[1]![row[0]!.indexOf(col)]);
}

describe("(e) one quantity, one value", () => {
  //  the two predictions gate the cards that follow them: commit both before reading the page
  resetPredictions();
  commitPrediction("hp-a", 0);
  commitPrediction("hp-b", 0);
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
      createElement(HeatPumpCycleTool as FC<{ runs?: HeatPumpRuns }>, { runs: RECORDED_RUNS }))));
  const g4 = (n: number): string => String(Number(n.toPrecision(4)));
  it("the splitter's coefficient of performance on the page is the column chapter's", () => {
    expect(html).toContain(g4(copValue(coilKW(), workKW())));
  });
  it("the problems and the table of runs show the coefficients of the same runs", () => {
    const c = (id: string) => cops(energy(RECORDED_RUNS.named[id]!.cycle));
    for (const id of ["domestic", "freezer", "hotter"]) expect(html, id).toContain(g4(c(id).cooling!));
    expect(html).toContain(g4(c("domestic").heating!));
  });
  it("the record's declared fraction and Carnot value are the record's own text", () => {
    const rec = text("data/standards/utilities/refrigerationNH3.dat");
    expect(rec).toContain(`${NH3_RECORD_FRACTION.toFixed(2)} = second-law efficiency`);
    expect(rec).toContain(`COP_Carnot = T_c/(T_h - T_c) = 239.82/(308.15 - 239.82) = ${carnotCooling(239.82, 308.15).toFixed(4)}`);
  });
  it("the utility run is at or above the boiling point of the fluid, so the evaporator is never under vacuum", () => {
    const row = runRow(RECORDED_RUNS.named["utility"]!.cycle, RECORDED_RUNS.named["utility"]!.props);
    expect(row.Pe!).toBeGreaterThan(101325);
    expect(KNOBS.find((k) => k.id === "evapT")!.min).toBeGreaterThanOrEqual(239.82);
  });
  it("every row of the page's tables says what its number is of", () => {
    const rows = [...html.matchAll(/data-number-of="([a-z]+)"/g)].map((m) => m[1]);
    expect(rows.length).toBeGreaterThan(55);
    for (const r of rows) expect(["engine", "page", "record"]).toContain(r);
  });
  it("the carnot function is the one function: the printed bound equals the page's", () => {
    const b = carnot(CYCLE).cooling!;
    expect(html).toContain(g4(b));
    expect(NAMED["perfect"]).toEqual({ eta: 1 });
  });
});

describe("(f) the predictions, the problems and the quiz agree with the recorded runs", () => {
  const preds = heatPumpPredictions(RECORDED_RUNS);
  it("the condensing temperature raised: the coefficient falls; a perfect compressor stays below Carnot", () => {
    expect(preds[0]!.options[preds[0]!.observed!]).toBe("it falls");
    expect(preds[1]!.options[preds[1]!.observed!]).toBe("no, it stays below it");
  });
  it("the quiz: the destruction question names the device the ledger names, and the difference is one", () => {
    const q = HEATPUMP_QUIZ.find((x) => x.id === "hp-largest-destruction")!;
    expect(q.options[q.correct]).toBe("The compressor");
    expect(largestDestruction(exergyLedger(CYCLE))).toBe("compressor");
    const c = cops(energy(CYCLE));
    expect(c.heating! - c.cooling!).toBeCloseTo(1, 9);
    expect(HEATPUMP_QUIZ.find((x) => x.id === "hp-cop-difference")!.options[0]).toMatch(/larger by exactly one/);
  });
  it("the four worked solutions close on their runs", () => {
    const sol = problemSolutions(RECORDED_RUNS);
    expect(Object.keys(sol)).toEqual(["1", "2", "3", "4"]);
    const g4 = (n: number): string => String(Number(n.toPrecision(4)));
    const base = cops(energy(RECORDED_RUNS.named["base"]!.cycle)), dom = cops(energy(RECORDED_RUNS.named["domestic"]!.cycle));
    expect(sol[1]!.lines.join(" ")).toContain(g4(dom.heating!));
    expect(sol[1]!.lines.join(" ")).toContain(g4(10 / dom.heating!));
    expect(sol[4]!.lines.join(" ")).toContain(g4(1000 / base.cooling!));
    expect(sol[4]!.lines.join(" ")).toContain(g4(1000 + 1000 / base.cooling!));
    //  the freezer is inside the validity of the equation (the review's S1-1): its outlet is below 725 K
    expect(kpi(RECORDED_RUNS.named["freezer"]!.cycle, "compressor", "T_out")!).toBeLessThan(725);
  });
  it("the saturation rows of the named runs follow their temperatures", () => {
    for (const id of NAMED_IDS) {
      const k = namedKnobs(id), run = RECORDED_RUNS.named[id]!;
      expect(saturationRow(run.props, EVAP_ROW).T!).toBeCloseTo(k.evapT, 6);
      expect(saturationRow(run.props, COND_ROW).T!).toBeCloseTo(k.condT, 6);
    }
  });
});
