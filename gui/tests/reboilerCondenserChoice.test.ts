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
  reboilerCondenserChoice -- the chapter "Choose the reboiler and the condenser" (C588).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) RC-1 ONE COLUMN: the shared rows of column32 and column32b are equal (a re-record of one
        case that moved the column would compare two reboilers on two columns);
    (b) THE TABLES EQUAL THE CASES and the recorded base runs equal the goldens (a stale JSON);
    (c) the thermosiphon's six pressure terms sum to its liquid leg (the page's own sum);
    (d) THE LIVE KNOBS: both overrides apply to the shipped dictionaries (`P` unique at the start of a
        line, the heating utility the SECOND `utility` word), the pressure range is the MEASURED one
        where no tray weeps, and every corner of the knob box was run natively and exits cleanly;
    (e) no stopSentence sentence and no result number is typed in the prose; each sentence shown is the
        one a recorded run printed;
    (f) the reader of a live result (the design table of the engine, the `[not sized]` line);
    (g) the wiring and the rendered page;
    (j) ONE NUMBER: the reboiler and condenser of column17 read by this chapter and by calculated-to-bought are equal.
\*---------------------------------------------------------------------------*/

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { CB_ITEM, CB_WITNESS } from "../src/ui/methods/calculatedToBoughtMath.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import { applyDictOverride, methodCase } from "../src/case/methodRun.js";
import { RC_LIMITS, RC_OPENING, RC_PROBLEMS, RC_QUIZ, RC_STEPS } from "../src/ui/methods/reboilerCondenserChoiceLesson.js";
import { REBOILER_KNOBS, ReboilerCondenserChoiceTool, liveOverrides, reboilerBlocks } from "../src/ui/methods/ReboilerCondenserChoiceTool.js";
import {
  COOLANT, SUBCOOLER, bill, crossingSentence, pairBill, singleBill, zoneRows, DP_TERMS, scanRows, HEATING_WORDS, REBOILER_RUNS, SHARED_CONDENSER, SHARED_KPIS, caseName, cornerFor, gc, gk, gv,
  kettleBasisSentence, noWeepPressureRange, pressureBalance, problemSolutions, reboilerDecisionRows, condenserDecisionRows, condenserWarnings, condenserStopSentence, readLive, stopSentence, rv, run, sizingRow, stepRows, extrapolatedCost,
} from "../src/ui/methods/reboilerCondenserChoiceFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const draw = (el: unknown): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, el as never)));
const close = (a: number | null, b: number | null, rel = 1e-9): void => { expect(a).not.toBeNull(); expect(b).not.toBeNull(); expect(Math.abs(a! - b!)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b!))); };

describe("(a) RC-1: one column, two reboilers", () => {
  it("the column's rows are equal in the two cases", () => {
    for (const k of SHARED_KPIS) close(gk("K", k), gk("T", k));
  });
  it("every shared condenser row is equal in the two cases", () => {
    for (const k of SHARED_CONDENSER) close(gv("K", "condenser", k), gv("T", "condenser", k));
  });
  it("the reboiler's inputs of the two cases are the same column: LMTD, T_sat and Q", () => {
    for (const k of ["LMTD", "T_sat", "Q_kW"]) close(gv("K", "reboiler", k), gv("T", "reboiler", k));
  });
});

describe("(b) the tables equal the cases", () => {
  it("the generated table is what the script writes now", () => {
    execFileSync("python3", ["bin/curate/c588_reboiler_table.py", "--check"], { cwd: REPO });
  });
  it("the golden rows the page reads are in the case's expected file", () => {
    for (const [w, c] of [["K", "column32_kettle_reboiler_boiling"], ["T", "column32b_thermosiphon_reboiler"]] as const) {
      const exp = read(`tutorials/steady/distillation/${c}/expected`);
      expect(caseName(w)).toBe(c);
      for (const k of ["A", "U", "LMTD", "h_boiling", "fluxOverCHF"]) {
        const m = new RegExp(`column25/reboiler\\s+values\\.${k}\\s+([-0-9.e+]+)`).exec(exp)!;
        expect(gv(w, "reboiler", k), `${c} ${k}`).toBe(Number(m[1]));
      }
      expect(gc(w, "reboiler", "bareModule")).toBe(Number(/column25\/reboiler\s+cost\.bareModule\s+([-0-9.e+]+)/.exec(exp)![1]));
    }
  });
  it("the recorded base runs equal the goldens (same engine, same numbers)", () => {
    for (const w of ["K", "T"] as const) {
      for (const k of ["A", "U", "LMTD", "nTubes", "h_boiling", "q_CHF"]) close(rv("base", w, "reboiler", k), gv(w, "reboiler", k), 1e-4);
      close(run("base", w)!.column.Q_reboiler_kW, gk(w, "Q_reboiler_kW"), 1e-4);
      close(rv("base", w, "condenser", "A"), gv(w, "condenser", "A"), 1e-4);
    }
  });
  it("every row of steps 1 to 7 resolves to a number", () => {
    for (const n of [1, 2, 3, 4, 5, 7, 8]) for (const r of stepRows(n)) expect(r.value, `${n}: ${r.what}`).not.toBeNull();
  });
});

describe("(c) the thermosiphon's pressure balance", () => {
  it("the six terms sum to the liquid leg inside the golden rows' tolerance", () => {
    const b = pressureBalance();
    expect(b.terms.map((t) => t.key)).toEqual([...DP_TERMS]);
    close(b.sum, b.liquidLeg, 1e-4);
  });
});

describe("(d) the live knobs", () => {
  it("both overrides apply to the shipped dictionaries of both cases", () => {
    for (const w of ["K", "T"] as const) {
      for (const word of HEATING_WORDS) {
        const files = methodCase(caseName(w), liveOverrides(0.5, word));
        expect(files, `${w} ${word}`).toBeDefined();
      }
    }
  });
  it("the overrides write the pressure in bar and the word at the SECOND utility, never the condenser's", () => {
    const o = liveOverrides(0.6, "steamMP");
    const flow = "units ( {\n    operation\n    {\n        P              1.01325 bar;\n    }\n} )\n";
    const post = "condenser\n{\n    utility         coolingWater;\n}\nreboiler\n{\n    utility         steamLP;\n}\n";
    expect(applyDictOverride(flow, o[0]!)).toContain("P              0.6 bar;");
    const out = applyDictOverride(post, o[1]!);
    expect(out).toContain("coolingWater;");
    expect(out).toContain("steamMP;");
    expect(out).not.toContain("steamLP");
  });
  it("the pressure range of the knob is the measured range in which no tray weeps", () => {
    const r = noWeepPressureRange();
    const knob = REBOILER_KNOBS[0]!;
    expect(knob.min).toBeGreaterThanOrEqual(r.lo);
    expect(knob.max).toBeLessThanOrEqual(r.hi);
    expect(knob.max).toBe(r.hi);
    expect(r.firstWeep).not.toBeNull();
    expect(REBOILER_RUNS.pressureScan.find((p) => p.P_bar === r.firstWeep)!.K.weepingStages).toBeGreaterThan(0);
    for (const p of REBOILER_RUNS.pressureScan.filter((q) => q.P_bar >= knob.min && q.P_bar <= knob.max)) {
      expect(p.K.weepingStages).toBe(0); expect(p.T.weepingStages).toBe(0);
      expect(p.K.reboilerSized && p.T.reboilerSized && p.K.condenserSized && p.T.condenserSized).toBe(true);
    }
  });
  it("every corner of the knob box was run natively; a refused reboiler carries the engine's sentence", () => {
    for (const word of HEATING_WORDS) for (const P of [0.3, 1.01325, 1.2]) {
      const c = cornerFor(P, word)!;
      expect(c, `${word} ${P}`).not.toBeNull();
      for (const w of ["K", "T"] as const) {
        const x = c[w];
        expect(x.condenserSized).toBe(true);
        if (x.sized) expect(x.A).toBeGreaterThan(0); else expect((x.notSized ?? "").length).toBeGreaterThan(40);
      }
    }
    expect(HEATING_WORDS).toEqual(["steamLP", "steamMP", "steamHP"]);
  });
  it("the corner at the shipped setting is the shipped design", () => {
    const c = cornerFor(1.01325, "steamLP")!;
    close(c.K.A, gv("K", "reboiler", "A"), 1e-4);
    close(c.T.A, gv("T", "reboiler", "A"), 1e-4);
  });
});

describe("(e) the sentences and the prose", () => {
  it("each stopSentence shown is the sentence a recorded run printed", () => {
    expect(stopSentence("V1", "T", "reboiler")).toContain("critical heat flux of a vertical thermosiphon");
    expect(stopSentence("V6", "T", "reboiler")).toContain("all-liquid Reynolds number");
    expect(stopSentence("CO1", "K", "reboiler")).toContain("pressureFactor");
    expect(stopSentence("CO2", "K", "reboiler")).toContain("ThomeShakir");
    expect(stopSentence("V7", "K", "reboiler")).toContain("flow boiling INSIDE vertical tubes");
    expect(stopSentence("base", "K", "reboiler")).toBeNull();
  });
  it("the Cooper run sizes once its two companions are changed (the lesson of the model word)", () => {
    expect(run("CO3", "K")!.items.reboiler.sized).toBe(true);
    expect(rv("CO3", "K", "reboiler", "A")!).toBeLessThan(rv("base", "K", "reboiler", "A")!);
  });
  it("the kettle's cost on medium-pressure steam carries the engine's extrapolation warning", () => {
    const e = extrapolatedCost();
    expect(e.bare).not.toBeNull();
    expect(e.warning).toContain("EXTRAPOLATED");
  });
  it("the engine's sentence on what is costed is quoted from the run", () => {
    expect(kettleBasisSentence()).toContain("is NOT what is costed");
  });
  it("types no sentence of the engine and no result number in the prose", () => {
    const src = [read("gui/src/ui/methods/reboilerCondenserChoiceLesson.ts"), read("gui/src/ui/methods/ReboilerCondenserChoiceTool.tsx")].join("\n");
    expect(src).not.toContain("Nothing was substituted");
    const prose = [RC_OPENING, ...RC_STEPS.map((s) => s.body), ...RC_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["45.14", "64.58", "679.4", "1315", "18.78", "807.6", "906.6", "1384", "1962", "0.0809", "22.25", "7.78", "603.2",
      "45.92", "65.37", "686.6", "1328", "808.9", "905.3", "1388", "1956", "607.9"]) expect(prose, n).not.toContain(n);
  });
  it("defines exactly the four homes of the chapter", () => {
    expect(RC_STEPS.flatMap((s) => s.defines ?? []).map((d) => d.id)).toEqual(["nucleate-boiling", "critical-heat-flux", "thermosiphon-circulation", "film-condensation"]);
  });
});

describe("(f) the reader of a live result", () => {
  const csv = read("gui/tests/fixtures/reboilerKettleSizing.csv");
  it("reads the reboiler row of the engine's design table with its quoted basis column", () => {
    const row = sizingRow(csv, "reboiler")!;
    expect(row).not.toBeNull();
    close(Number(row["A"]), gv("K", "reboiler", "A"), 1e-4);
    expect(sizingRow(csv, "condenser")!["equipmentTag"]).toBe("condenser");
  });
  it("a live result carries the design, the duty and the weeping count", () => {
    const r = readLive({ status: "done", log: "", reportFiles: { "reports/design/sizing.csv": csv }, kpis: { column25: { Q_reboiler_kW: 679.4, weepingStages: 0 } } } as never, "");
    expect(r!.reboiler.sized).toBe(true);
    close(r!.reboiler.A, gv("K", "reboiler", "A"), 1e-4);
    expect(r!.duty).toBe(679.4); expect(r!.weeping).toBe(0);
  });
  it("a refused reboiler is read from the [not sized] line, verbatim", () => {
    const log = read("gui/tests/fixtures/reboilerRefused.log.txt");
    const r = readLive({ status: "done", log, csvFiles: { "reports/design/sizing.csv": csv.split("\n").filter((l) => !l.includes(",reboiler,")).join("\n") }, kpis: { column25: { Q_reboiler_kW: 1, weepingStages: 0 } } } as never, log);
    expect(r!.reboiler.sized).toBe(false);
    expect(r!.reboiler.sentence).toContain("critical heat flux of a vertical thermosiphon");
  });
});

describe("(g) the wiring and the rendered page", () => {
  it("is registered with its Theory Guide label", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "reboiler-condenser-choice")!;
    expect(e.label).toBe("Reboiler and condenser");
    expect(e.theory).toBe("sec:reboiler-condenser-choice");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:reboiler-condenser-choice}");
    expect(read("docs/eduToolsGuide.tex")).toContain("tool=reboiler-condenser-choice");
  });
  it("has a block per step plus the problems, a quiz of five and three problems", () => {
    expect(RC_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(reboilerBlocks().map((b) => b.title)).toEqual([...RC_STEPS.map((s) => s.title), "Open problems with worked solutions"]);
    expect(RC_QUIZ.length).toBe(5); expect(RC_PROBLEMS.length).toBe(3);
    for (const q of RC_QUIZ) for (const s of q.steps) expect(RC_STEPS.some((x) => x.n === s)).toBe(true);
  });
  it("renders every step, a table per numeric step, the live card and the scan", () => {
    const html = draw(createElement(ReboilerCondenserChoiceTool as never, { live: {} } as never));
    const h = text(html);
    for (const s of RC_STEPS) expect(h).toContain(s.title);
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) expect(html, String(n)).toContain(`data-card="step${n}"`);
    for (const n of [1, 2, 3, 4, 5, 7, 8]) expect(html, String(n)).toContain(`data-table="step${n}"`);
    expect(html).toContain('data-card="live"');
    expect(html).toContain("data-scan");
    expect(html).toContain('data-extrapolated');
    // the chart of area against the log-mean difference: one marker per recorded run and route, the refused ones open on the axis
    expect(html).toContain('data-chart="area-vs-lmtd"');
    const rows = scanRows();
    expect(html.match(/data-point="(kettle|thermosiphon)-/g)!.length).toBe(rows.filter((r) => !r.kSentence).length + rows.filter((r) => !r.tSentence).length);
    expect(html.match(/data-gap="(kettle|thermosiphon)-/g)!.length).toBe(rows.filter((r) => r.kSentence).length + rows.filter((r) => r.tSentence).length);
    expect(h).toContain("the reboiler it did not size");
    expect(html).toContain('data-decision="reboiler"'); expect(html).toContain('data-decision="condenser"');
    expect(html.split("data-problem-solution").length - 1).toBe(3);
  });
  it("is live, a child of Distillation right after column-design, and a seeAlso of the sizing node", () => {
    expect(METHOD_TOOLS.find((m) => m.id === "reboiler-condenser-choice")!.status).toBe("live");
    const find = (n: any, id: string): any => { if (n.id === id) return n; for (const c of n.children ?? []) { const r = find(c, id); if (r) return r; } return undefined; };
    const tools = find(CURRICULUM_TREE as any, "distillation").children.map((c: any) => c.tool);
    expect(tools.indexOf("reboiler-condenser-choice")).toBe(tools.indexOf("column-design") + 1);
    expect(find(CURRICULUM_TREE as any, "sizing-selection").seeAlso.map((s: any) => s.tool)).toContain("reboiler-condenser-choice");
  });
});

describe("(h) RC-2: a row of a decision table is an engine number or the engine's sentence", () => {
  it("every row resolves, names its run, and no row is a rule without a source", () => {
    for (const r of [...reboilerDecisionRows(), ...condenserDecisionRows()]) {
      expect(r.resolves(), r.criterion).toBe(true);
      expect(r.source.length, r.criterion).toBeGreaterThan(5);
      expect(`${r.left} ${r.right}`, r.criterion).not.toContain("NaN");
    }
  });
  it("the thermosiphon on medium-pressure steam is the engine's sentence in the table", () => {
    const row = reboilerDecisionRows().find((r) => r.criterion.startsWith("large temperature difference"))!;
    expect(row.right).toContain("critical heat flux of a vertical thermosiphon");
  });
  it("the condenser warnings are the engine's, the stop of C4 is verbatim", () => {
    expect(condenserWarnings("C2").some((w) => w.includes("wavy/turbulent"))).toBe(true);
    expect(condenserWarnings("base").some((w) => w.includes("MIXTURE"))).toBe(true);
    expect(condenserStopSentence("C4")).toContain("INSIDE horizontal tubes");
  });
  it("C5 is billed on the utility of its design: the bill is the duty times the price of chilled water, ten times the base", () => {
    const q = Math.abs(rv("C5", "K", "condenser", "Q_kW")!);
    close(bill("C5", "K", "condenser")!, q * 3.6e-3 * COOLANT.chilledWater.cost, 1e-6);
    close(bill("base", "K", "condenser")!, q * 3.6e-3 * COOLANT.coolingWater.cost, 1e-6);
  });
  it("the subcooler: the two duties are the column's, each log-mean difference and bill is the hand value, and one exchanger costs more", () => {
    const z = zoneRows("Z0"), one = zoneRows("Z1")[0]!;
    expect(z.map((r) => r.id)).toEqual(["condenser-condense", "condenser-subcool"]);
    close(z[0]!.duty + z[1]!.duty, Math.abs(SUBCOOLER.Z0.Q_condenser_kW), 1e-9);
    for (const r of [...z, one]) { close(r.LMTD, r.LMTDbyHand, 1e-9); close(r.eur, r.eurByHand, 1e-6); }
    expect(singleBill()).toBeGreaterThan(4 * pairBill());
    expect(z[1]!.Tout).toBeCloseTo(SUBCOOLER.Z0.decanterT_K, 9);
    expect(crossingSentence()).toMatch(/temperature cross/);
  });
  it("the condenser run C5 changes only the coolant: duty and temperatures as the base, area down, flow up", () => {
    close(rv("C5", "K", "condenser", "Q_kW"), gv("K", "condenser", "Q_kW"), 1e-6);
    expect(rv("C5", "K", "condenser", "A")!).toBeLessThan(gv("K", "condenser", "A")!);
    expect(rv("C5", "K", "condenser", "mdot_utility")!).toBeGreaterThan(gv("K", "condenser", "mdot_utility")!);
  });
  it("the partial condenser takes less duty and a smaller area (C1)", () => {
    expect(Math.abs(run("C1", "K")!.column.Q_condenser_kW)).toBeLessThan(Math.abs(gk("K", "Q_condenser_kW")!));
    expect(rv("C1", "K", "condenser", "A")!).toBeLessThan(gv("K", "condenser", "A")!);
  });
});

describe("(i) the three problems", () => {
  it("each has a worked solution; problem 1 recovers the kettle's required area and the thermosiphon's gap", () => {
    const s = problemSolutions();
    expect(Object.keys(s)).toEqual(["1", "2", "3"]);
    const kettle = (gv("K", "reboiler", "Q_kW")! * 1000) / (gv("K", "reboiler", "U")! * gv("K", "reboiler", "F")! * gv("K", "reboiler", "LMTD")!);
    close(kettle, gv("K", "reboiler", "A_required"), 1e-6);
    expect(s[1]!.lines[0]).toContain(String(Number(kettle.toPrecision(4))));
    expect(s[2]!.lines[0]).toContain("kPa");
    expect(s[3]!.lines[1]).toContain("tube count");
  });
});

describe("(j) one number: the exchangers of column17 on this chapter and on calculated-to-bought", () => {
  //  The chapter prices the Rohsenow reboiler of column17 (gv("R", ...)); the chapter calculated-to-bought
  //  draws the same column's exchangers from the case hxBought01_margin_and_stock (CB_WITNESS), the
  //  design of column17 with a margin and a stock list added.  What both show of the column is one
  //  number: the reboiler's installed area and duty, and the condenser's calculated area (the chapter's
  //  A_required, the other chapter's A_calculated).  A re-record of one case that moved the column would
  //  show two values for one exchanger.
  const golden = (rel: string, item: string, key: string): number => {
    const re = new RegExp(`^equipment\\s+${item.replace("/", "\\/")}\\s+values\\.${key}\\s+(\\S+)`, "m");
    const m = re.exec(read(`${rel}/expected`));
    expect(m, `${rel}: ${item} ${key}`).not.toBeNull();
    return Number(m![1]);
  };
  const BOUGHT = `tutorials/steady/heat/${CB_WITNESS}`;
  it("calculated-to-bought reads the column of this chapter's Rohsenow run", () => {
    expect(CB_ITEM.startsWith("column17/")).toBe(true);
    expect(read("gui/src/ui/methods/CalculatedToBoughtTool.tsx")).toContain("CB_WITNESS");
    expect(caseName("R")).toBe("column17_exchanger_design");
  });
  it("the reboiler's installed area and duty are equal on the two pages", () => {
    close(golden(BOUGHT, "column17/reboiler", "A"), gv("R", "reboiler", "A"), 1e-4);
    close(golden(BOUGHT, "column17/reboiler", "Q_kW"), gv("R", "reboiler", "Q_kW"), 1e-6);
  });
  it("the condenser's duty and its calculated area are equal on the two pages", () => {
    const base = "tutorials/steady/distillation/column17_exchanger_design";
    close(golden(BOUGHT, "column17/condenser", "Q_kW"), golden(base, "column17/condenser", "Q_kW"), 1e-6);
    close(golden(BOUGHT, "column17/condenser", "A_calculated"), golden(base, "column17/condenser", "A_required"), 1e-6);
  });
});
