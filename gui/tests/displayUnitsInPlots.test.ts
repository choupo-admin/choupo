/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * C640 -- every plot and table of the app honours the display units.
 *
 * Vítor, 2026-12-07 (column15_klemola_ideal_trays, Plots > Profile): with
 * Temp = degC the profile axis still read "Temperature T (K)" and plotted
 * kelvin -- a repeated report.  Two tests, both of which fail on the code
 * before C640:
 *   1. the profile's temperature group carries the preference's unit in its
 *      title AND converts its values (behaviour);
 *   2. a LINT over the plot and table builders: a label string that hard-codes
 *      the unit of a convertible quantity (K, degC, bar, Pa, kPa, s, kW) in an
 *      axis title, a column header or a hover template fails, unless the spot
 *      is in the declared exceptions below, each with its reason.  A new plot
 *      that writes "T (K)" fails here before it reaches Vítor.
 * EduTools (ui/methods) are another session's territory and are not scanned.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { groupProfileSeries } from "../src/case/profileSeries.js";

describe("profile temperature follows the display unit", () => {
  const cols = { stage: [1, 2, 3], T: [300.15, 310.15, 350.15], x_A: [0.1, 0.2, 0.3] };
  it("degC: the title says degC and the values are converted", () => {
    const g = groupProfileSeries(cols, "stage", "degC").find((x) => x.id === "temperature")!;
    expect(g.title).toContain("°C");
    expect(g.title).not.toContain("(K)");
    expect(cols.T.map(g.convert)[0]).toBeCloseTo(27.0, 9);
  });
  it("K: unchanged", () => {
    const g = groupProfileSeries(cols, "stage", "K").find((x) => x.id === "temperature")!;
    expect(g.title).toContain("(K)");
    expect(g.convert(300.15)).toBe(300.15);
  });
});

const SRC = join(__dirname, "..", "src");
const scanned = (): string[] => {
  const out = ["case/profileSeries.ts", "ui/PropsView.tsx", "ui/ReportsWorkspace.tsx",
    "ui/PlotsWorkspace.tsx", "ui/PlantLayoutTables.tsx", "ui/DeclaredViews.tsx", "ui/StreamsTable.tsx"];
  for (const f of readdirSync(join(SRC, "ui/plotting")))
    if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) out.push(`ui/plotting/${f}`);
  return out;
};

//  a unit token of a convertible quantity written inside a label
const UNIT = String.raw`(?:K|°C|degC|bar|Pa|kPa|MPa|atm|s|min|kW|MW)`;
const LABEL_WITH_UNIT = new RegExp(String.raw`[\(\[]\s*${UNIT}\s*[\)\]]`);
//  where a label is built: an axis title, a column header, a hover template
const LABEL_SITE = /title\s*:\s*(\{\s*text\s*:)?|<(Table\.Th|SortTh)\b|ColHeader|hovertemplate|label=/;

/** Declared exceptions: [file, text of the line, reason].  Each is OPEN debt or
 *  a label that is not a display-unit quantity; the audit of C640 lists them. */
const EXCEPTIONS: Array<[string, string, string]> = [
  //  KEPT (C640 close-out): the right axis carries every `.SP/.PV/.MV` channel, the
  //  large-magnitude fallback, ghost traces, reference lines and the band -- none
  //  of which the engine tags as a temperature -- so converting would mislabel.
  ["ui/plotting/TrajectoryPlot.tsx", "T [K]", "the right axis mixes controller channels whose kind the engine does not publish"],
];

describe("no plot or table label hard-codes the unit of a convertible quantity", () => {
  for (const f of scanned()) {
    it(f, () => {
      const hits: string[] = [];
      readFileSync(join(SRC, f), "utf8").split("\n").forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
        if (!LABEL_SITE.test(line) || !LABEL_WITH_UNIT.test(line)) return;
        if (EXCEPTIONS.some(([ef, txt]) => ef === f && line.includes(txt))) return;
        hits.push(`${f}:${i + 1}: ${t.slice(0, 120)}`);
      });
      expect(hits, "hard-coded unit in a label").toEqual([]);
    });
  }
});

//  C640 close-out: the pipe register converts on screen and keeps K/bar for the export.
import { pipeRegister } from "../src/case/layoutTables.js";
import { DEFAULT_PREFS, flowUnitForBasis } from "../src/state/displayUnits.js";
describe("pipe register units", () => {
  const layout: any = { pipes: [{ stream: "S1", from: "A", to: "B", fromKind: "unit", toKind: "unit",
    length: 10, T: 300.3, P: 2e5, F_mass: 2, vf: 0 }] };
  it("default (export): K, bar, kg/s", () => {
    const r = pipeRegister(layout)!;
    expect(r.heads).toEqual({ T: "T (K)", P: "P (bar)", flow: "Flow (kg/s)" });
    expect(r.rows[0]!.T).toBe("300.3");
    expect(r.rows[0]!.P).toBe("2.00");
  });
  it("on screen: degC, kPa, kg/h", () => {
    const r = pipeRegister(layout, { ...DEFAULT_PREFS, temperature: "degC", pressure: "kPa", flow: "kg/h" })!;
    expect(r.heads).toEqual({ T: "T (°C)", P: "P (kPa)", flow: "Flow (kg/h)" });
    expect(r.rows[0]!.T).toBe("27.2");
    expect(r.rows[0]!.P).toBe("200");
    expect(Number(r.rows[0]!.flow)).toBeCloseTo(7200, 6);
  });
  it("port table: each column in its basis", () => {
    expect(flowUnitForBasis("kg/h", "molar")).toBe("kmol/h");
    expect(flowUnitForBasis("mol/s", "molar")).toBe("mol/s");
    expect(flowUnitForBasis("mol/s", "mass")).toBe("kg/h");
  });
});
