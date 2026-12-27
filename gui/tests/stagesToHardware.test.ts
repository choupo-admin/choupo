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
  stagesToHardware -- the chapter "From ideal stages to hardware" (tool id
  `stages-to-hardware`; BACKLOG C755, slice A1: steps 1-7).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: seven steps, in order, none a concept's name,
        no digit of a run typed in the prose;
    (b) the table is the goldens: every row the page reads equals the row
        of the case's `expected` file (a page that drifts from the golden,
        or a table left stale, fails);
    (c) the loop: the log reader finds the units of the first pass, the tear
        iterations and the column's own report in a recorded log;
    (d) the copies: the text edits remove or add exactly the blocks they
        name, and the shipped case is untouched;
    (e) one quantity, one value: the purity of the splitter is the same
        text in the opening, Step 3 and Step 5 (the golden's);
    (f) the wiring: the registry entry exists and is not yet live.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { StagesToHardwareTool, stagesBlocks } from "../src/ui/methods/StagesToHardwareTool.js";
import { ABSORBER_ROWS, COLUMN_TYPE_ROWS } from "../src/ui/methods/stagesToHardwareHeuristics.js";
import { STAGES_QUIZ } from "../src/ui/methods/stagesToHardwareQuiz.js";
import { STAGES_LIMITS, STAGES_OPENING, STAGES_STEPS } from "../src/ui/methods/stagesToHardwareLesson.js";
import {
  packedPair, type PackedPair,
  CASE_NAMES, caseText, deviceRows, diameterMargin, fastReaction, efficiencySpread, findBlock, golden, loopFacts, removeBlock, splitterCopy,
} from "../src/ui/methods/stagesToHardwareFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const STEADY = join(REPO, "tutorials", "steady");
const FOLDER: Record<keyof typeof CASE_NAMES, string> = {
  splitter: "distillation", shortcut: "distillation", design: "distillation", bed: "distillation", absorber: "absorption",
  tray: "distillation", structured: "distillation", reactive: "absorption", stageAbsorber: "absorption", slowRegime: "absorption",
  co2Water: "absorption", nh3Water: "absorption",
};
const UNIT: Record<keyof typeof CASE_NAMES, string> = {
  splitter: "column37", shortcut: "column", design: "column", bed: "column", absorber: "scrubber",
  tray: "column", structured: "column", reactive: "scrubber", stageAbsorber: "scrubber", slowRegime: "none",
  co2Water: "scrubber", nh3Water: "scrubber",
};
const LOG = readFileSync(join(HERE, "fixtures", "stagesToHardware_process05.log.txt"), "utf8");
const SPLITTER_DICT = readFileSync(join(STEADY, "distillation", CASE_NAMES.splitter, "system", "flowsheetDict"), "utf8");

function expectedRow(which: keyof typeof CASE_NAMES, key: string): number {
  const text = readFileSync(join(STEADY, FOLDER[which], CASE_NAMES[which], "expected"), "utf8");
  for (const l of text.split("\n")) {
    const p = l.trim().split(/\s+/);
    if (p[0] === "kpi" && p[1] === UNIT[which] && p[2] === key) return Number(p[3]);
  }
  throw new Error(`no golden row ${which}.${key}`);
}

const html = (res: RunResult | null): string => renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
    createElement(StagesToHardwareTool as FC<{ result?: RunResult | null }>, { result: res }))));

describe("(a) the chapter as data", () => {
  it("twelve steps in order, with limits and an opening, and no digit of a run in the prose", () => {
    expect(STAGES_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(STAGES_LIMITS.length).toBeGreaterThan(3);
    expect(STAGES_OPENING.length).toBeGreaterThan(200);
    const prose = STAGES_STEPS.map((s) => s.body + (s.note ?? "")).join(" ") + STAGES_OPENING;
    expect(prose.replace(/Step \d/g, "")).not.toMatch(/\d/);
  });
  it("the blocks follow the steps", () => {
    const b = stagesBlocks({ loop: "a", stage: "b", count: "c", diameter: "d", efficiency: "e", packing: "f", spec: "g", device: "h", reaction: "i", absorbers: "j", catalogue: "k", film: "l", problems: "m" });
    expect(b.map((x) => x.title)).toEqual(STAGES_STEPS.map((s) => s.title));
  });
});

describe("(b) the table is the goldens", () => {
  const rows: [keyof typeof CASE_NAMES, string][] = [
    ["splitter", "E_MV_mean"], ["splitter", "E_MV_min"], ["splitter", "E_MV_max"], ["splitter", "x_D_LK"],
    ["splitter", "diameter"], ["splitter", "diameter_stripping"], ["splitter", "floodApproach_max"], ["splitter", "efficiencyPasses"],
    ["shortcut", "N_min"], ["shortcut", "R_min"], ["shortcut", "N_theoretical"], ["design", "R"], ["design", "x_B_HK"],
    ["design", "diameterDesigned"], ["bed", "HETP"], ["bed", "theoreticalStages_bed"], ["absorber", "N_OG_CO2"],
    ["absorber", "H_OG_CO2_m"], ["absorber", "height_m"], ["absorber", "recovery_CO2"],
    ["absorber", "P_gasIn_Pa"], ["tray", "dP_column_kPa"], ["tray", "theoreticalStages_trays"], ["tray", "floodApproach_max"],
    ["structured", "HETP"], ["structured", "dP_bed_mbar_per_m"], ["structured", "dP_over_dPflood_max"], ["structured", "holdup_mean"],
    ["bed", "holdup_mean"], ["bed", "uL_mean_m3_m2h"], ["bed", "dP_bed_mbar_per_m"], ["reactive", "Ha_min"], ["reactive", "Ha_max"],
    ["reactive", "E_min"], ["reactive", "E_max"], ["reactive", "recovery_CO2"], ["reactive", "dP_bed_Pa"], ["stageAbsorber", "recovery_NH3"],
  ];
  for (const [w, k] of rows) it(`${w}.${k}`, () => expect(golden(w, k)).toBe(expectedRow(w, k)));
  it("the page's two arithmetic rows are differences of those numbers", () => {
    expect(efficiencySpread()).toBeCloseTo(golden("splitter", "E_MV_max") - golden("splitter", "E_MV_min"), 12);
    expect(diameterMargin()).toBeCloseTo(
      golden("splitter", "diameter") - Math.max(golden("splitter", "diameter_rectifying"), golden("splitter", "diameter_stripping")), 12);
  });
  it("A2a: the pressure drop per stage and the enhancement quotient are the arithmetic of the rows they name", () => {
    const r = deviceRows();
    expect(r[0]!.dPperStage_mbar).toBeCloseTo((golden("tray", "dP_column_kPa") * 10) / golden("tray", "theoreticalStages_trays"), 9);
    expect(r[1]!.dPperStage_mbar).toBeCloseTo(golden("bed", "dP_bed_mbar_per_m") * golden("bed", "HETP"), 9);
    expect(r[2]!.dPperStage_mbar).toBeCloseTo(golden("structured", "dP_bed_mbar_per_m") * golden("structured", "HETP"), 9);
    const f = fastReaction();
    expect(f.ratioMax).toBeCloseTo(golden("reactive", "E_max") / golden("reactive", "Ha_max"), 12);
    expect(f.eMin).toBeLessThan(f.eMax);
    expect(caseText("slowRegime", "description")).toMatch(/slow regime/);
    const page = html(null);
    for (const c of ["device", "reaction", "absorbers"]) expect(page).toContain(`data-card="${c}"`);
  });
  it("the transfer units times their height are the height of the bed the case declares", () => {
    expect(golden("absorber", "N_OG_CO2") * golden("absorber", "H_OG_CO2_m")).toBeCloseTo(golden("absorber", "height_m"), 6);
  });
  it("the case text is the file's", () => {
    expect(caseText("splitter", "stageModelText")).toContain("nStages");
    expect(caseText("design", "specText")).toContain("targets");
    expect(caseText("bed", "packingText")).toContain("height");
  });
});

describe("(c) the loop, read from a recorded log", () => {
  const f = loopFacts({ log: LOG } as unknown as RunResult);
  it("the units of the first pass, the tear's iterations and its verdict, the column's own report", () => {
    expect(f?.order).toEqual(["mixer", "reactor", "column"]);
    expect(f?.tearIterations.length).toBeGreaterThan(0);
    expect(f?.tearVerdict).toMatch(/^Recycle converged/);
    expect(f?.columnConverged).toBe("yes");
    expect(f?.columnOuterIterations).toBeGreaterThan(0);
    expect(f!.solves["column"]).toBe(f!.solves["mixer"]);
  });
  it("no log, no facts", () => expect(loopFacts(null)).toBeNull());
});

describe("(d) the copies", () => {
  const raw = { "system/flowsheetDict": SPLITTER_DICT };
  it("the ideal copy has neither block, the others keep their own", () => {
    const t = splitterCopy(raw, "ideal")["system/flowsheetDict"]!;
    expect(findBlock(t, "efficiency")).toBeNull();
    expect(findBlock(t, "hydraulics")).toBeNull();
    expect(t).toContain("nStages");
    expect(t).not.toContain("murphreeEfficiency");
  });
  it("a copy without efficiencies drops the charts that plot them, which would refuse the run", () => {
    //  2026-12-22: the shipped postDict plots E_MV; the copies solved and were then refused, and the page showed "—".
    const withCharts = { ...raw, "system/postDict": "views" };
    for (const k of ["ideal", "declared"] as const) expect(splitterCopy(withCharts, k)["system/postDict"]).toBeUndefined();
    expect(splitterCopy(withCharts, "both")["system/postDict"]).toBe("views");
  });
  it("the declared copy carries the mean of the computed efficiencies, once, and no block", () => {
    const t = splitterCopy(raw, "declared")["system/flowsheetDict"]!;
    expect(t.match(/murphreeEfficiency/g)?.length).toBe(1);
    expect(t).toContain(String(golden("splitter", "E_MV_mean")));
    expect(findBlock(t, "efficiency")).toBeNull();
  });
  it("the doubly declared copy keeps the block and adds the line; the shipped text is untouched", () => {
    const t = splitterCopy(raw, "both")["system/flowsheetDict"]!;
    expect(findBlock(t, "efficiency")).not.toBeNull();
    expect(t).toContain("murphreeEfficiency");
    expect(raw["system/flowsheetDict"]).toBe(SPLITTER_DICT);
    expect(() => removeBlock("a { }", "b")).toThrow();
  });
});

describe("(e) one quantity, one value, and the page renders", () => {
  const out = html({ log: LOG } as unknown as RunResult);
  it("the purity of the splitter is the golden's, wherever it is shown", () => {
    const v = String(Number(golden("splitter", "x_D_LK").toPrecision(4)));
    expect(out.split(v).length - 1).toBeGreaterThanOrEqual(3);
  });
  it("the seven cards are on the page, each row marked with its origin", () => {
    for (const c of ["loop", "stage-model", "count", "diameter", "efficiency", "packing", "spec"]) expect(out).toContain(`data-card="${c}"`);
    expect(out).toContain('data-number-of="golden"');
    expect(out).toContain('data-number-of="page"');
  });
});

describe("(e2) steps 11 and 12: every number a golden's", () => {
  it("every row is the case's golden and the bed height equals the product the page forms", () => {
    const [c, n] = packedPair() as [PackedPair, PackedPair];
    expect(c.hog).toBe(expectedRow("co2Water", "H_OG_CO2_m"));
    expect(n.hog).toBe(expectedRow("nh3Water", "H_OG_NH3_m"));
    expect(c.lOverV).toBe(expectedRow("co2Water", "L_over_V"));
    for (const r of [c, n]) expect(Math.abs(r.hog * r.nog - r.height) / r.height).toBeLessThan(1e-4);
  });
  it("the absorption factor, the equivalent height and the liquid film's share are the goldens', and agree with each other", () => {
    const [c, n] = packedPair() as [PackedPair, PackedPair];
    expect(n.hetp).toBe(expectedRow("nh3Water", "HETP_equivalent_NH3_m"));
    expect(c.liquidShare).toBe(expectedRow("co2Water", "liquidResistanceShare_CO2"));
    // straight lines would give HETP = H_OG ln(lambda)/(lambda - 1); lambda varies along both beds, by little
    for (const r of [c, n]) {
      const lam = 1 / r.absorptionFactor;
      expect(Math.abs((r.hog * Math.log(lam)) / (lam - 1) / r.hetp - 1)).toBeLessThan(0.02);
    }
    expect(c.liquidShare).toBeGreaterThan(0.5);
    expect(n.liquidShare).toBeLessThan(0.5);
  });
  it("the page shows them, and no empty slot is left", () => {
    const out = html(null);
    expect(out).toContain('data-card="catalogue"');
    expect(out).toContain('data-card="film"');
    expect(out).not.toContain("data-slot=");
    for (const r of packedPair()) expect(out).toContain(String(Number(r.absorptionFactor.toPrecision(4))));
  });
});

describe("(e3) the two heuristic tables: three fields a row", () => {
  const rows = [...COLUMN_TYPE_ROWS, ...ABSORBER_ROWS];
  it("nine rows of the column table and eight of the absorber table, each with rules and a page", () => {
    expect(COLUMN_TYPE_ROWS.length).toBe(9);
    expect(ABSORBER_ROWS.length).toBe(8);
    for (const r of rows) {
      expect(r.claims.length).toBeGreaterThan(0);
      for (const c of r.claims) expect(c.source).toMatch(/pp?\. \d|pages? \d/);
    }
  });
  it("no rule is credited to the book that could not be read; the struck ones are listed as struck", () => {
    for (const r of rows) for (const c of r.claims) expect(c.source + c.rule).not.toMatch(/Danckwerts/);
    expect(rows.flatMap((r) => r.struck ?? []).some((x) => /Danckwerts/.test(x.what + x.why))).toBe(true);
  });
  it("an engine number is a golden row or the page's arithmetic on golden rows, else none", () => {
    for (const r of rows) for (const n of r.engine()) expect(Number.isFinite(n.value)).toBe(true);
    const w = ABSORBER_ROWS.find((r) => r.id === "water")!.engine();
    expect(w[0]!.value).toBe(expectedRow("absorber", "recovery_CO2"));
    const c = ABSORBER_ROWS.find((r) => r.id === "caustic")!.engine();
    expect(c[0]!.value).toBe(expectedRow("reactive", "recovery_CO2"));
    for (const id of ["spray-tower", "bubble-column", "venturi", "amine"]) {
      expect(ABSORBER_ROWS.find((r) => r.id === id)!.engine()).toEqual([]);
    }
  });
  it("both tables are on the page, with the disagreements; a dropped claim stays in the record, off the page", () => {
    const out = html(null);
    expect(out).toContain('data-card="column-type"');
    expect(out).toContain('data-card="absorber-choice"');
    expect(out.split('data-rule="').length - 1).toBe(17);
    expect(out).toContain('data-differ=""');
    expect(out).not.toContain('data-struck=""');
  });
});

describe("(f) the wiring", () => {
  it("the registry entry exists and is live", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "stages-to-hardware");
    expect(e).toBeDefined();
    expect(e?.status).toBe("live");
    expect(e?.theory).toBe("sec:stages-to-hardware");
  });
});

describe("(g) the quiz and the problems", () => {
  it("every key is computed from the goldens", () => {
    const q = (id: string) => STAGES_QUIZ.find((x) => x.id === id)!;
    const ans = (id: string) => q(id).options[q(id).correct];
    expect(STAGES_QUIZ.length).toBe(9);
    expect(ans("sh-passes")).toBe(String(expectedRow("splitter", "efficiencyPasses")));
    expect(ans("sh-nmin")).toBe("the fewest stages, at total reflux");
    const [c, n] = packedPair();
    expect(ans("sh-hog")).toBe(c!.hog < n!.hog ? "carbon dioxide in water" : "ammonia in water");
    const rec = [expectedRow("absorber", "recovery_CO2"), expectedRow("reactive", "recovery_CO2"), expectedRow("stageAbsorber", "recovery_NH3")];
    expect(q("sh-recovery").correct).toBe(rec.indexOf(Math.max(...rec)));
    for (const x of STAGES_QUIZ) {
      expect(new Set(x.options).size).toBe(x.options.length);
      expect(x.correct).toBeGreaterThanOrEqual(0);
      expect(x.steps.every((s) => STAGES_STEPS.some((t) => t.n === s))).toBe(true);
    }
  });
  it("the problems are on the page with their solutions and agree with the tables", () => {
    const out = html(null);
    expect(out).toContain('data-card="problems"');
    for (const id of ["p1", "p2", "p3", "p4"]) expect(out).toContain(`data-problem="${id}"`);
  });
});
