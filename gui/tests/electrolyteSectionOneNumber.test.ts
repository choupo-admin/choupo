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
  electrolyteSectionOneNumber -- ONE quantity, ONE value across the five
  chapters of the section "Electrolyte activity models" (C704, design section
  5, slice S5).  A number the reader sees in more than one chapter must come
  from one source and read the same everywhere: the Pitzer gamma, the
  Bromley-from-Pitzer differences, the gypsum solubility of the shipped set,
  the pair counts of the catalogue, the RO recoveries and their differences.

  Two halves.  (1) The pages are rendered with their recorded fixtures and the
  number is read out of the rendered text, so what the student SEES is what is
  compared.  (2) The native choupoProps answers chapter 1's package run and the
  `ionActivity` run of chapters 2, 4 and 5 for the same salt and molality, and
  the two are equal (1e-4 relative): the engine has one Pitzer gamma.  The
  native half does not skip when the binary is absent.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { EM_SALTS, emPackageCaseFiles, readPackageRun, saltById } from "../src/case/electrolyteModels.js";
import {
  ES_FAMILIES, ES_T_25, diffPct, ionActivityCaseFiles, pointAt, readCurve, type EsRun,
} from "../src/case/electrolyteSection.js";
import { EM_STEPS } from "../src/ui/methods/electrolyteModelsLesson.js";
import { ElectrolyteEngineeringTool } from "../src/ui/methods/ElectrolyteEngineeringTool.js";
import { ElectrolyteParameterSetsTool } from "../src/ui/methods/ElectrolyteParameterSetsTool.js";
import { ElectrolyteSideBySideTool } from "../src/ui/methods/ElectrolyteSideBySideTool.js";
import { ElectrolyteTemperatureTool } from "../src/ui/methods/ElectrolyteTemperatureTool.js";
import { solubility, type GypRun } from "../src/ui/methods/electrolyteParameterSetsData.js";
import {
  RO_ELEMENTS, RO_SHOWN, SBS_CASE_DIR, SHIPPED_STATES, expectedRaw, expectedValue, roPoints, roRecovery, roWaterRecovery, sbsRow,
} from "../src/ui/methods/electrolyteSideBySideData.js";
import { gypsumRow, pitzerPairCounts, windowGamma } from "../src/ui/methods/electrolyteTemperatureData.js";
import { runNativeProps } from "./nativeProps.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const fx = (name: string): any => JSON.parse(readFileSync(join(HERE, "fixtures", `${name}.json`), "utf-8"));
const FX = {
  eng: fx("electrolyteEngineering") as Record<string, EsRun>,
  sets: fx("electrolyteParameterSets") as Record<"A" | "B" | "C" | "D", GypRun>,
  temp: fx("electrolyteTemperature") as { window: Record<string, EsRun>; gypsum: EsRun },
  sbs: fx("electrolyteSideBySide") as { shipped: EsRun; window: Record<string, EsRun> },
};
const render = (C: unknown, runs: unknown): string => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(C as (p: { runs: unknown }) => JSX.Element, { runs })));
  return html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/−/g, "-").replace(/\s+/g, " ");
};
const PAGES = {
  engineering: render(ElectrolyteEngineeringTool, FX.eng),
  parameterSets: render(ElectrolyteParameterSetsTool, FX.sets),
  temperature: render(ElectrolyteTemperatureTool, FX.temp),
  sideBySide: render(ElectrolyteSideBySideTool, FX.sbs),
};
const signed = (x: number, d: number): string => `${x >= 0 ? "+" : "-"}${Math.abs(x).toFixed(d)}`;
const count = (text: string, needle: string): number => text.split(needle).length - 1;

describe("one number: the Bromley-from-Pitzer difference of CaCl2 and NaCl", () => {
  const cacl2 = saltById("CaCl2"), nacl = saltById("NaCl");
  const d = (run: EsRun, tc: number, id: string): number =>
    diffPct(windowGamma(run, tc, "bromley", 1), windowGamma(run, tc, "pitzerHMW", 1)) + 0 * id.length;
  const raw = expectedRaw(SBS_CASE_DIR);

  it("CaCl2 at 1 mol/kg: +1.2 % at 25 C and +4.0 % at 60 C are the engine's sbs_diffPct rows, and are printed in chapters 4 and 5", () => {
    const want25 = expectedValue(raw, "diag", "cacl2_25C", "sbs_diffPct_Ca_Cl");
    const want60 = expectedValue(raw, "diag", "cacl2_60C", "sbs_diffPct_Ca_Cl");
    for (const [name, run] of [["chapter 4", FX.temp.window.CaCl2!], ["chapter 5", FX.sbs.window.CaCl2!]] as const) {
      expect(d(run, 25, "CaCl2"), name).toBeCloseTo(want25, 1);
      expect(d(run, 60, "CaCl2"), name).toBeCloseTo(want60, 1);
    }
    expect(signed(want25, 1)).toBe("+1.2");
    expect(signed(want60, 1)).toBe("+4.0");
    const pg = pointAt(readCurve(FX.eng.CaCl2!, cacl2, "pitzerHMW"), 1)!.gamma;
    const bg = pointAt(readCurve(FX.eng.CaCl2!, cacl2, "bromley"), 1)!.gamma;
    expect(diffPct(bg, pg), "chapter 2").toBeCloseTo(want25, 1);
    for (const [name, page] of Object.entries({ engineering: PAGES.engineering, temperature: PAGES.temperature, sideBySide: PAGES.sideBySide }))
      expect(page, name).toContain("+1.2 %");
    for (const name of ["temperature", "sideBySide"] as const) expect(PAGES[name], name).toContain("+4.0 %");
  });

  it("NaCl at 1 mol/kg and 60 C: -3.7 % in chapter 5 equals the engine's row and chapter 4's grid", () => {
    const want = expectedValue(raw, "diag", "nacl_60C", "sbs_diffPct_Na_Cl");
    expect(signed(want, 1)).toBe("-3.7");
    expect(d(FX.sbs.window.NaCl!, 60, "NaCl")).toBeCloseTo(want, 1);
    expect(d(FX.temp.window.NaCl!, 60, "NaCl")).toBeCloseTo(want, 1);
    expect(PAGES.sideBySide).toContain("-3.7 %");
    expect(nacl.id).toBe("NaCl");
  });

  it("the Pitzer gamma of CaCl2 at 1 mol/kg and 25 C is the same four digits in chapters 2, 4 and 5 and in the shipped case", () => {
    const g2 = pointAt(readCurve(FX.eng.CaCl2!, cacl2, "pitzerHMW"), 1)!.gamma;
    const g4 = windowGamma(FX.temp.window.CaCl2!, 25, "pitzerHMW", 1);
    const g5 = windowGamma(FX.sbs.window.CaCl2!, 25, "pitzerHMW", 1);
    const shipped = sbsRow(FX.sbs.shipped, SHIPPED_STATES[0]!.op, SHIPPED_STATES[0]!.salt)!.gPitzer;
    for (const g of [g4, g5, shipped]) expect(g.toFixed(4)).toBe(g2.toFixed(4));
    expect(g2.toFixed(4)).toBe("0.4985");
    for (const name of ["temperature", "sideBySide"] as const) expect(PAGES[name], name).toContain("0.4985");
  });
});

describe("one number: the gypsum solubility of the set as shipped, 0.01505 mol/kg at 25 C", () => {
  it("chapter 3's state C and chapter 4's 25 C row are the same value, and both pages print it", () => {
    const c3 = solubility(FX.sets.C, 0);
    const c4 = gypsumRow(FX.temp.gypsum, 25)!.solubility;
    expect(c3.toFixed(5)).toBe("0.01505");
    expect(c4.toFixed(5)).toBe(c3.toFixed(5));
    expect(PAGES.parameterSets).toContain("0.01505");
    expect(PAGES.temperature).toContain("0.01505");
  });
  it("the capability index states the same number", () => {
    expect(readFileSync(join(REPO, "docs", "ai", "capabilities", "properties-models.md"), "utf-8")).toContain("0.01505");
  });
});

describe("one number: the pair counts of the catalogue", () => {
  it("chapter 1's Pitzer step and chapter 4's table state the count that chapter 4's data function counts", () => {
    const c = pitzerPairCounts();
    const note = EM_STEPS.map((s) => s.note ?? "").join(" ");
    expect(note).toContain(`catalogue's ${c.total} Pitzer pair records, ${c.withT} carry`);
    expect(note).toContain(`the other ${c.total - c.withT} hold`);
    expect(PAGES.temperature).toContain(`in the catalogue ${c.total}`);
    for (const name of ["engineering", "parameterSets", "sideBySide"] as const)
      expect(PAGES[name], `${name} must not state a different count`).not.toMatch(/\b1[0-9]{2} Pitzer pair records/);
  });
});

describe("one number: the RO twins, read from their expected files", () => {
  it("chapter 5 prints the recoveries and the differences of the expected rows, and the maximum is at element 3", () => {
    const pts = RO_ELEMENTS.map(roPoints);
    expect(pts.map((p) => p.toFixed(3))).toEqual(["-0.061", "-0.088", "-0.095", "-0.094", "-0.090", "-0.086", "-0.083"]);
    expect(pts.indexOf(Math.min(...pts))).toBe(2);
    for (const e of RO_SHOWN) {
      expect(PAGES.sideBySide, `element ${e}`).toContain((100 * roRecovery("pitzer", e)).toFixed(3));
      expect(PAGES.sideBySide, `element ${e}`).toContain((100 * roRecovery("bromley", e)).toFixed(3));
      expect(PAGES.sideBySide, `element ${e}`).toContain(roPoints(e).toFixed(3));
    }
    expect((100 * roWaterRecovery("pitzer")).toFixed(3)).toBe("44.728");
    expect((100 * roWaterRecovery("bromley")).toFixed(3)).toBe("44.646");
    expect(count(PAGES.sideBySide, "44.728")).toBeGreaterThan(0);
  });
});

describe("one number: chapter 1's package run and the ionActivity runs of chapters 2, 4 and 5, native engine", () => {
  for (const id of ["NaCl", "CaCl2"] as const) {
    it(`${id}: the Pitzer gamma at 1 and 3 mol/kg and 25 C is one value to 1e-4 relative`, () => {
      const s = EM_SALTS.find((x) => x.id === id)!;
      const ms = [1, 3];
      const pkg = runNativeProps(emPackageCaseFiles(s, "Pitzer", ms));
      expect(pkg.status, pkg.out.split("\n").slice(-4).join(" | ")).toBe(0);
      const ion = runNativeProps(ionActivityCaseFiles(s, ES_T_25, null, ES_FAMILIES));
      expect(ion.status, ion.out.split("\n").slice(-4).join(" | ")).toBe(0);
      const one = readPackageRun(pkg.run as never, s, "Pitzer", ms);
      expect(one.length).toBe(ms.length);
      for (const p of one) {
        const g = pointAt(readCurve(ion.run, s, "pitzerHMW"), p.m)!.gamma;
        expect(Math.abs(g / p.gamma - 1), `${id} ${p.m} mol/kg`).toBeLessThan(1e-4);
        //  and the recorded fixture of chapter 2 is what the engine answers now
        expect(Math.abs(pointAt(readCurve(FX.eng[id]!, s, "pitzerHMW"), p.m)!.gamma / g - 1), `fixture ${id} ${p.m}`).toBeLessThan(1e-4);
      }
    }, 120_000);
  }
  it("the shipped single-salt tutorials print the same values as chapter 2's curve", () => {
    const nacl = saltById("NaCl");
    const raw = readFileSync(join(REPO, "tutorials", "props", "electrolyte", "pitzer01_nacl", "expected"), "utf-8");
    for (const m of [1, 3]) {
      const g = pointAt(readCurve(FX.eng.NaCl!, nacl, "pitzerHMW"), m)!.gamma;
      expect(raw).toContain(g.toFixed(4));
    }
  });
});
