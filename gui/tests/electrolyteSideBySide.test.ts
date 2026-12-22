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
  The side-by-side chapter (C704 S4): its place in the tree, the source lines
  it cites, the text, the numbers of its tables read from the cells against
  the recorded runs and the published `expected` rows, the selection table
  recomputed here from the same runs, and the worked problems.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { diffPct } from "../src/case/electrolyteSection.js";
import {
  BOTH_FAMILIES, BOTH_M, BOTH_T_C, RO_BROMLEY_DIR, RO_PITZER_DIR, RO_SHOWN, SBS_CASE_DIR, SBS_SALTS, SELECTION_BANDS, SELECTION_M,
  SELECTION_T_C, SHIPPED_STATES, bothGamma, expectedRaw, expectedValue, largestWithin, roPoints, roRecovery, sbsRow,
} from "../src/ui/methods/electrolyteSideBySideData.js";
import { SBS_CITATIONS, SBS_LIMITS, SBS_OPENING, SBS_PROBLEMS, SBS_STEPS } from "../src/ui/methods/electrolyteSideBySideLesson.js";
import {
  SBS_MOLALITY_CHOICES, SBS_TEMPERATURE_CHOICES, ElectrolyteSideBySideTool, problemSolution, userKey, SBS_DEFAULT, type SbsRuns,
} from "../src/ui/methods/ElectrolyteSideBySideTool.js";
import { windowGamma } from "../src/ui/methods/electrolyteTemperatureData.js";
import { EE_STEPS } from "../src/ui/methods/electrolyteEngineeringLesson.js";
import { ET_STEPS } from "../src/ui/methods/electrolyteTemperatureLesson.js";
import { METHOD_TOOLS, familyOf, treeIndex } from "../src/ui/methods/registry.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "electrolyteSideBySide.json"), "utf-8")) as Required<SbsRuns>;
const page = (): string => renderToStaticMarkup(createElement(MantineProvider, null,
  createElement(ElectrolyteSideBySideTool as (p: { runs: SbsRuns }) => JSX.Element, { runs: FX })));
const rowsOf = (html: string, attr: string): string[][] =>
  [...html.matchAll(new RegExp(`<tr[^>]*${attr}="[^"]*"[^>]*>([\\s\\S]*?)</tr>`, "g"))]
    .map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!.replace(/<[^>]+>/g, "").trim()));

describe("electrolyte-side-by-side: its place in the tree", () => {
  it("is the fifth chapter of the node, after the temperature chapter", () => {
    const f = familyOf("electrolyte-side-by-side")!;
    expect(f.id).toBe("electrolyte-model-choice");
    const tools = f.steps.map((x) => x.tool);
    expect(tools.indexOf("electrolyte-side-by-side")).toBe(tools.indexOf("electrolyte-temperature") + 1);
    const node = treeIndex().byId.get("electrolyte-model-choice")!.node;
    expect(treeIndex().chaptersUnder(node).map((c) => c.tool)).toContain("electrolyte-side-by-side");
  });
  it("is live, with the Theory Guide label of the engine's table", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "electrolyte-side-by-side")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:electrolyte-side-by-side");
    expect(readFileSync(join(REPO, "docs/theoryGuide.tex"), "utf-8")).toContain(`\\label{${t.theory}}`);
  });
});

describe("electrolyte-side-by-side: the source lines the lesson cites", () => {
  for (const c of SBS_CITATIONS)
    it(`${c.file}:${c.line}`, () => {
      expect(readFileSync(join(REPO, c.file), "utf-8").split("\n")[c.line - 1] ?? "").toContain(c.contains);
    });
});

describe("electrolyte-side-by-side: the text", () => {
  it("is impersonal, in the lesson and in the tool", () => {
    const all = [SBS_OPENING, ...SBS_STEPS.map((s) => `${s.body} ${s.note ?? ""}`), ...SBS_LIMITS.map((l) => l.body)].join(" ");
    expect(all).not.toMatch(/\b(you|your|we|our)\b/i);
    for (const p of SBS_PROBLEMS) {
      const sol = problemSolution(p, { window: FX.window.NaCl! })!;
      expect([sol.statement, ...sol.lines, sol.error].join(" ")).not.toMatch(/\b(you|your|we|our)\b/i);
    }
    expect(readFileSync(join(HERE, "../src/ui/methods/ElectrolyteSideBySideTool.tsx"), "utf-8")).not.toMatch(/\b(you|your)\b/i);
  });
  it("section titles are unique and repeat no title of chapters 2 and 4", () => {
    const t = [...SBS_STEPS.map((s) => s.title), "Problems"];
    expect(new Set(t).size).toBe(t.length);
    for (const s of [...EE_STEPS, ...ET_STEPS]) expect(t).not.toContain(s.title);
  });
  it("prints no measured number in its prose, and states the two limits that bound it", () => {
    expect(SBS_STEPS.map((s) => s.body).join(" ")).not.toMatch(/\b\d+\.\d{2,}\b/);
    const lim = SBS_LIMITS.map((l) => l.body).join(" ");
    expect(lim).toContain("known fault");
    expect(lim).toContain("temperature span undeclared");
  });
  it("shows no calcium sulfate beside Bromley (backlog C710): no Ca-SO4 state is run", () => {
    const data = readFileSync(join(HERE, "../src/ui/methods/electrolyteSideBySideData.ts"), "utf-8");
    expect(data).not.toMatch(/cation\s+Ca;\s*anion\s+SO4|gypsum/);
    expect(SBS_SALTS.map((s) => s.id)).not.toContain("KCl");
  });
});

describe("electrolyte-side-by-side: the numbers of the page are the engine's", () => {
  it("the three published states: every cell is the engine's row, which is the case's expected row", () => {
    const rows = rowsOf(page(), "data-sbs-row");
    expect(rows.length).toBe(SHIPPED_STATES.length);
    const raw = expectedRaw(SBS_CASE_DIR);
    SHIPPED_STATES.forEach((st, i) => {
      const k = `${st.salt.cation}_${st.salt.anion}`;
      const cells = rows[i]!;
      expect(Number(cells[2])).toBeCloseTo(expectedValue(raw, "diag", st.op, `sbs_gPitzer_${k}`), 4);
      expect(Number(cells[3])).toBeCloseTo(expectedValue(raw, "diag", st.op, `sbs_gBromley_${k}`), 4);
      expect(Number(cells[4]!.replace(/[^0-9.+-]/g, ""))).toBeCloseTo(expectedValue(raw, "diag", st.op, `sbs_diffPct_${k}`), 1);
      expect(Number(cells[6])).toBeCloseTo(expectedValue(raw, "diag", st.op, "sbs_aw_bromley"), 5);
      expect(Number(cells[7])).toBe(expectedValue(raw, "diag", st.op, "sbs_tNotes"));
    });
  });
  it("the reader's state is the engine's row for the default selection", () => {
    const rows = rowsOf(page(), "data-user-row");
    const run = FX.user[userKey(SBS_DEFAULT.salt, SBS_DEFAULT.m, SBS_DEFAULT.tc)]!;
    const row = sbsRow(run, "sbs_user", SBS_SALTS.find((s) => s.id === SBS_DEFAULT.salt)!)!;
    expect(rows.length).toBe(1);
    expect(Number(rows[0]![3])).toBeCloseTo(row.gBromley, 4);
  });
  it("the map rows are the grid's Pitzer and Bromley values, one value with chapter 4 and with the engine's own difference", () => {
    const rows = rowsOf(page(), "data-map-row");
    const w = FX.window[SBS_DEFAULT.salt]!;
    expect(rows.length).toBe(3);
    [25, 60, 100].forEach((tc, i) => {
      SBS_MOLALITY_CHOICES.forEach((m, k) => {
        const d = diffPct(windowGamma(w, tc, "bromley", Number(m)), windowGamma(w, tc, "pitzerHMW", Number(m)));
        expect(Number(rows[i]![1 + k]!.replace(/[^0-9.+-]/g, "")), `${tc} ${m}`).toBeCloseTo(d, 1);
      });
    });
    //  chapter 4 shows CaCl2 at 1 mol/kg: the engine's own sbs_diffPct row is the same value
    const raw = expectedRaw(SBS_CASE_DIR);
    expect(diffPct(windowGamma(w, 25, "bromley", 1), windowGamma(w, 25, "pitzerHMW", 1))).toBeCloseTo(expectedValue(raw, "diag", "cacl2_25C", "sbs_diffPct_Ca_Cl"), 1);
  });
  it("the reverse-osmosis rows are the published expected rows of the twins", () => {
    const rows = rowsOf(page(), "data-ro-row");
    expect(rows.length).toBe(RO_SHOWN.length);
    const p = expectedRaw(RO_PITZER_DIR), b = expectedRaw(RO_BROMLEY_DIR);
    RO_SHOWN.forEach((e, i) => {
      expect(Number(rows[i]![1])).toBeCloseTo(100 * expectedValue(p, "kpi", "RO1", `recovery_elem${e}`), 3);
      expect(Number(rows[i]![2])).toBeCloseTo(100 * expectedValue(b, "kpi", "RO1", `recovery_elem${e}`), 3);
      expect(Number(rows[i]![3])).toBeCloseTo(roPoints(e), 3);
    });
    //  the vessel's value is the unit's water_recovery
    expect(roRecovery("pitzer", 7)).toBe(expectedValue(p, "kpi", "RO1", "water_recovery"));
    expect(roRecovery("bromley", 7)).toBe(expectedValue(b, "kpi", "RO1", "water_recovery"));
    //  the difference is small in the quantity the unit reads: below a tenth of a point at every element
    for (let e = 1; e <= 7; e++) expect(Math.abs(roPoints(e))).toBeLessThan(0.1);
  });
  it("sodium sulfate: every family returns a number at every molality, and the cells are the engine's", () => {
    const rows = rowsOf(page(), "data-both-row");
    expect(rows.length).toBe(BOTH_T_C.length * BOTH_M.length);
    let i = 0;
    for (const tc of BOTH_T_C) for (const m of BOTH_M) {
      for (const [k, f] of BOTH_FAMILIES.entries())
        expect(Number(rows[i]![2 + k]!.replace(/\s*\(.*$/, "")), `${tc} ${m} ${f}`).toBeCloseTo(bothGamma(FX.both, tc, f, m), 4);
      i++;
    }
    //  at 100 C and 6 mol/kg the three families do not agree within a factor of two
    const g = BOTH_FAMILIES.map((f) => bothGamma(FX.both, 100, f, 6));
    expect(Math.max(...g) / Math.min(...g)).toBeGreaterThan(2);
  });
  it("the selection table is recomputed here from the same runs", () => {
    const rows = rowsOf(page(), "data-selection-row");
    expect(rows.length).toBe(SBS_SALTS.length * SELECTION_T_C.length);
    let i = 0;
    for (const s of SBS_SALTS) for (const tc of SELECTION_T_C) {
      SELECTION_BANDS.forEach((band, k) => {
        let last: number | null = null;
        for (const m of SELECTION_M) {
          const d = Math.abs(diffPct(windowGamma(FX.window[s.id]!, tc, "bromley", m), windowGamma(FX.window[s.id]!, tc, "pitzerHMW", m)));
          if (!(d <= band)) break;
          last = m;
        }
        expect(rows[i]![2 + k], `${s.id} ${tc} ${band}`).toBe(last === null ? "—" : last.toFixed(1));
        expect(largestWithin(FX.window[s.id]!, tc, band)).toBe(last);
      });
      i++;
    }
    //  nesting: the 25 % reach is never below the 5 % reach
    for (const s of SBS_SALTS) for (const tc of SELECTION_T_C)
      expect(largestWithin(FX.window[s.id]!, tc, 25) ?? 0).toBeGreaterThanOrEqual(largestWithin(FX.window[s.id]!, tc, 5) ?? 0);
  });
});

describe("electrolyte-side-by-side: the worked problems", () => {
  it("the states of the problems are on no other part of the page", () => {
    const p1 = SBS_PROBLEMS[0]! as { m: number; tc: number };
    expect(SBS_MOLALITY_CHOICES.map(Number)).not.toContain(p1.m);
    expect(SBS_TEMPERATURE_CHOICES.map(Number)).not.toContain(p1.tc);
    expect(RO_SHOWN).not.toContain((SBS_PROBLEMS[1]! as { element: number }).element);
    const html = page();
    const outside = html.replace(/<div[^>]*data-problems[\s\S]*$/, "");
    const P = windowGamma(FX.window.NaCl!, 70, "pitzerHMW", 2.5).toFixed(4);
    const rb = (100 * roRecovery("bromley", 3)).toFixed(3);
    for (const v of [P, rb]) {
      expect(html).toContain(v);
      expect(outside).not.toContain(v);
    }
  });
  it("Problem 1 states the engine's values and its solution closes on them", () => {
    const P = windowGamma(FX.window.NaCl!, 70, "pitzerHMW", 2.5), B = windowGamma(FX.window.NaCl!, 70, "bromley", 2.5);
    const s = problemSolution(SBS_PROBLEMS[0]!, { window: FX.window.NaCl! })!;
    expect(s.statement).toContain(P.toFixed(4));
    expect(s.statement).toContain(B.toFixed(4));
    expect(s.lines[0]).toContain(`${diffPct(B, P).toFixed(1)} %`);
    expect(s.lines[1]).toContain(((P + B) / 2).toFixed(4));
  });
  it("Problem 2 states the twins' rows and its difference closes on them", () => {
    const s = problemSolution(SBS_PROBLEMS[1]!, { window: FX.window.NaCl! })!;
    expect(s.statement).toContain((100 * roRecovery("pitzer", 3)).toFixed(3));
    expect(s.lines[0]).toContain(roPoints(3).toFixed(3));
    const mag = [1, 2, 3, 4, 5, 6, 7].map((e) => Math.abs(roPoints(e)));
    const peak = mag.indexOf(Math.max(...mag)) + 1;
    expect(s.lines[1]).toContain(`largest magnitude over the seven elements is ${mag[peak - 1]!.toFixed(3)} points after element ${peak}`);
    //  the difference does not grow with the recovery: the vessel's end is below the peak (the design note of 12-14 said it grew)
    expect(mag[6]!).toBeLessThan(mag[peak - 1]!);
  });
  it("both problems are drawn with their solutions apart", () => {
    const html = page();
    expect(html.match(/data-problem-statement/g)!.length).toBe(SBS_PROBLEMS.length);
    expect(html.match(/data-problem-solution/g)!.length).toBe(SBS_PROBLEMS.length);
  });
});
