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
  the pair counts of the catalogue, the mean deviations of the two tracks.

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

import { EM_SALTS, deviation, emPackageCaseFiles, readPackageRun, saltById } from "../src/case/electrolyteModels.js";
import {
  ES_FAMILIES, ES_T_25, diffPct, ionActivityCaseFiles, pointAt, readCurve, type EsRun,
} from "../src/case/electrolyteSection.js";
import { measuredTable } from "../src/ui/methods/electrolyteModelsData.js";
import { EM_STEPS } from "../src/ui/methods/electrolyteModelsLesson.js";
import { ElectrolyteEngineeringTool } from "../src/ui/methods/ElectrolyteEngineeringTool.js";
import { ElectrolyteParameterSetsTool } from "../src/ui/methods/ElectrolyteParameterSetsTool.js";
import { ElectrolyteSideBySideTool } from "../src/ui/methods/ElectrolyteSideBySideTool.js";
import { ElectrolyteTemperatureTool } from "../src/ui/methods/ElectrolyteTemperatureTool.js";
import { solubility, type GypRun } from "../src/ui/methods/electrolyteParameterSetsData.js";
import { TRACKS, expectedValue, saltOf, trackDeviation, valueAt } from "../src/ui/methods/electrolyteSideBySideData.js";
import { gypsumRow, pitzerPairCounts, windowGamma } from "../src/ui/methods/electrolyteTemperatureData.js";
import { runNativeProps } from "./nativeProps.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const fx = (name: string): any => JSON.parse(readFileSync(join(HERE, "fixtures", `${name}.json`), "utf-8"));
const FX = {
  eng: fx("electrolyteEngineering") as Record<string, EsRun>,
  sets: fx("electrolyteParameterSets") as Record<"A" | "B" | "C" | "D", GypRun>,
  temp: fx("electrolyteTemperature") as { window: Record<string, EsRun>; gypsum: EsRun },
  sbs: fx("electrolyteSideBySide") as Record<string, EsRun>,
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

describe("one number: the Bromley-from-Pitzer difference of CaCl2 and NaCl", () => {
  const cacl2 = saltById("CaCl2"), nacl = saltById("NaCl");
  const d = (run: EsRun, tc: number, id: string): number =>
    diffPct(windowGamma(run, tc, "bromley", 1), windowGamma(run, tc, "pitzerHMW", 1)) + 0 * id.length;
  const raw = readFileSync(join(REPO, "tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side/expected"), "utf-8");

  it("CaCl2 at 1 mol/kg: +1.2 % at 25 C and +4.0 % at 60 C are the engine's sbs_diffPct rows, and are printed in chapter 4", () => {
    const want25 = expectedValue(raw, "diag", "cacl2_25C", "sbs_diffPct_Ca_Cl");
    const want60 = expectedValue(raw, "diag", "cacl2_60C", "sbs_diffPct_Ca_Cl");
    expect(d(FX.temp.window.CaCl2!, 25, "CaCl2")).toBeCloseTo(want25, 1);
    expect(d(FX.temp.window.CaCl2!, 60, "CaCl2")).toBeCloseTo(want60, 1);
    expect(signed(want25, 1)).toBe("+1.2");
    expect(signed(want60, 1)).toBe("+4.0");
    const pg = pointAt(readCurve(FX.eng.CaCl2!, cacl2, "pitzerHMW"), 1)!.gamma;
    const bg = pointAt(readCurve(FX.eng.CaCl2!, cacl2, "bromley"), 1)!.gamma;
    expect(diffPct(bg, pg), "chapter 2").toBeCloseTo(want25, 1);
    for (const [name, page] of Object.entries({ engineering: PAGES.engineering, temperature: PAGES.temperature }))
      expect(page, name).toContain("+1.2 %");
    expect(PAGES.temperature).toContain("+4.0 %");
  });

  it("NaCl at 1 mol/kg and 60 C: -3.7 % is the engine's row and chapter 4's grid", () => {
    const want = expectedValue(raw, "diag", "nacl_60C", "sbs_diffPct_Na_Cl");
    expect(signed(want, 1)).toBe("-3.7");
    expect(d(FX.temp.window.NaCl!, 60, "NaCl")).toBeCloseTo(want, 1);
    expect(nacl.id).toBe("NaCl");
  });

  it("the Pitzer gamma of CaCl2 at 1 mol/kg and 25 C is the same four digits in chapters 2, 4 and 5", () => {
    const g2 = pointAt(readCurve(FX.eng.CaCl2!, cacl2, "pitzerHMW"), 1)!.gamma;
    const g4 = windowGamma(FX.temp.window.CaCl2!, 25, "pitzerHMW", 1);
    const g5 = valueAt(FX.sbs.CaCl2!, saltOf("CaCl2"), "pitzer", 1)!.gamma;
    for (const g of [g4, g5]) expect(g.toFixed(4)).toBe(g2.toFixed(4));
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

describe("one number: the two tracks of the last chapter and the tables of chapter 1", () => {
  it("the last chapter's values are those of chapter 1's package runs, and so are the mean deviations", () => {
    for (const s of EM_SALTS) for (const t of TRACKS) {
      const table = measuredTable(s), ms = table.rows.map((r) => r.m), model = t === "pitzer" ? "Pitzer" as const : "eNRTL" as const;
      const pkg = runNativeProps(emPackageCaseFiles(s, model, ms));
      expect(pkg.status, pkg.out.split("\n").slice(-4).join(" | ")).toBe(0);
      const pts = readPackageRun(pkg.run as never, s, model, ms);
      expect(pts.length).toBe(ms.length);
      for (const p of pts) expect(Math.abs(valueAt(FX.sbs[s.id]!, s, t, p.m)!.gamma / p.gamma - 1), `${s.id} ${t} ${p.m}`).toBeLessThan(1e-6);
      for (const w of ["gamma", "phi"] as const) {
        const here = trackDeviation(FX.sbs[s.id]!, s, t, w)!.aadPct;
        expect(deviation(pts, table, w)!.aadPct, `${s.id} ${t} ${w}`).toBeCloseTo(here, 3);
        expect(PAGES.sideBySide, `${s.id} ${t} ${w}`).toContain(here.toFixed(2));
      }
    }
  }, 120_000);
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
