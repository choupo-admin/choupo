/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The chapter "Pinch analysis: composite curves and energy targets" (tool
  pinch-composite; C535, docs/design/c535-handbook-chapter.md), rendered.  The
  page is drawn the way the app draws it (renderToStaticMarkup inside
  MantineProvider), with the classroom engine run replaced by pinch01's
  verbatim output (native choupoSolve, 2026-11-11) and the 20 K / 10 K sweep
  of the example on the approach by the same case at both approaches.

  Hand check of the 10 K row: shifted intervals 418.15 / 403.15 / 378.15 /
  358.15 / 328.15 / 303.15 / 298.15 K give dH = +30, -12.5, -70, +135,
  -137.5, -12.5 kW; the cascade's lowest value is -67.5, so Q_H,min = 67.5
  and the corrected cascade ends at 0: Q_C,min = 0, a threshold problem.
  Both targets fall by 40 kW, as the enthalpy balance says they must.
\*---------------------------------------------------------------------------*/

import { describe, it, expect, vi } from "vitest";

import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { DEFAULT_PREFS } from "../src/state/displayUnits.js";
import { PINCH_STEPS } from "../src/ui/methods/pinchLesson.js";
import {
  COMPOSITE_CURVES_CSV_PATH, CANDIDATE_MATCHES_CSV_PATH, PinchCompositeTool,
} from "../src/ui/methods/PinchCompositeTool.js";
import { POPULATION_CSV_PATH, PROBLEM_TABLE_CSV_PATH, SUMMARY_CSV_PATH } from "../src/case/pinch.js";

const mock = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  run: null as unknown,
  sweep: [] as unknown[],
}));
vi.mock("../src/state/store.js", () => {
  const useStore = Object.assign(
    (sel: (s: unknown) => unknown) => sel(mock.state),
    { getState: () => mock.state, setState: () => undefined, subscribe: () => () => undefined });
  return { useStore };
});
vi.mock("../src/case/methodRun.js", async (orig) => ({
  ...(await orig<object>()),
  useMethodRun: () => ({ result: mock.run, err: null, busy: false, log: null }),
  useMethodRunSweep: () => ({ results: mock.sweep, errs: [], done: mock.sweep.length, busy: false }),
}));

const P01_POPULATION = "unit,kpi,role,side,T_in_K,T_out_K,Q_kW,CP_kW_K,reason\ncoolerH1,Q,segment,hot,423.15,333.15,-180,2,\ncoolerH2,Q,segment,hot,363.15,333.15,-240,8,\nheaterC1,Q,segment,cold,293.15,398.15,262.5,2.5,\nheaterC2,Q,segment,cold,298.15,373.15,225,3,\n";
const P01_SUMMARY = "key,value\nclass,interiorPinch\nn_pinches,1\npinch_T_star_K,353.15\nH_pinch_kW,300\ncold_curve_offset_kW,40\n";
const P01_PROBLEMTABLE = "interval,T_star_hi_K,T_star_lo_K,sumCP_hot_kW_K,sumCP_cold_kW_K,dH_kW,cascade_in_kW,cascade_out_kW,corrected_in_kW,corrected_out_kW,boundary_out,hot_streams,cold_streams\n1,413.15,408.15,2,0,10,0,10,107.5,117.5,,coolerH1,\n2,408.15,383.15,2,2.5,-12.5,10,-2.5,117.5,105,,coolerH1,heaterC1\n3,383.15,353.15,2,5.5,-105,-2.5,-107.5,105,0,pinch,coolerH1,heaterC1;heaterC2\n4,353.15,323.15,10,5.5,135,-107.5,27.5,0,135,,coolerH1;coolerH2,heaterC1;heaterC2\n5,323.15,308.15,0,5.5,-82.5,27.5,-55,135,52.5,,,heaterC1;heaterC2\n6,308.15,303.15,0,2.5,-12.5,-55,-67.5,52.5,40,bottom,,heaterC1\n";
const P01_COMPOSITECURVES = "curve,T_K,H_kW\nhot,333.15,0\nhot,363.15,300\nhot,423.15,420\ncold,293.15,0\ncold,298.15,12.5\ncold,373.15,425\ncold,398.15,487.5\nhotShifted,323.15,0\nhotShifted,353.15,300\nhotShifted,413.15,420\ncoldShifted,303.15,0\ncoldShifted,308.15,12.5\ncoldShifted,383.15,425\ncoldShifted,408.15,487.5\n";
const P01_KPIS: { [k: string]: number } = { "Q_C_min_kW": 40, "Q_H_min_kW": 107.5, "Q_cold_total_kW": 487.5, "Q_cool_current_kW": 420, "Q_excluded_kW": 0, "Q_heat_current_kW": 487.5, "Q_hot_total_kW": 420, "Q_recovery_max_kW": 380, "T_pinch_K": 353.15, "T_pinch_cold_K": 343.15, "T_pinch_hot_K": 363.15, "candidates_admissible": 6, "candidates_total": 6, "dTmin_K": 20, "duties_excluded": 0, "n_pinches": 1, "pinch_exists": 1, "problem_class": 1, "segments": 4, "utility_sides": 0, "violation_cool_above_pinch_kW": 120, "violation_heat_below_pinch_kW": 260 };
const P01_AT10: { [k: string]: number } = { ...P01_KPIS, Q_H_min_kW: 67.5, Q_C_min_kW: 0,
  dTmin_K: 10, n_pinches: 0, pinch_exists: 0, problem_class: 4 };

const P01 = {
  status: "done", log: "", streams: [], kpis: { pinch: P01_KPIS },
  csvFiles: {
    "reports/pinch/population.csv": P01_POPULATION,
    "reports/pinch/summary.csv": P01_SUMMARY,
    "reports/pinch/problemTable.csv": P01_PROBLEMTABLE,
    "reports/pinch/compositeCurves.csv": P01_COMPOSITECURVES,
  },
};

const text = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, " ")
  .replace(/<span class="katex-mathml">[\s\S]*?<\/span>/g, " ")
  .replace(/<[^>]+>/g, " ").replace(/&quot;/g, "\"")
  .replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/\s+/g, " ");
const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ");

function edu(sweep: unknown[] = []): string {
  mock.state = { runResult: null, displayPrefs: { ...DEFAULT_PREFS }, setDisplayPrefs: () => undefined };
  mock.run = P01;
  mock.sweep = sweep;
  return renderToStaticMarkup(createElement(MantineProvider, null, createElement(PinchCompositeTool)));
}
function caseTab(): string {
  mock.state = { runResult: P01, displayPrefs: { ...DEFAULT_PREFS }, setDisplayPrefs: () => undefined };
  mock.run = null;
  mock.sweep = [];
  return renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(() => PinchCompositeTool({ fixedSource: "current" }))));
}

const H = edu();
const T = text(H);


const SECTIONS = [
  "Hot and cold composite curves",
  "Stream data",
  "Temperature-enthalpy diagram",
  "Minimum approach temperature",
  "Problem table and heat cascade",
  "Minimum utility targets",
  "The pinch",
  "The three pinch rules",
  "Feasible matches and the CP rule",
  "Grand composite curve and the placement of utilities",
  "Engine files and source",
  "Problems",
  "Limits and sources",
];
const h4At = (title: string) => {
  const i = H.indexOf(`>${title}</h4>`);
  expect(i, `no section "${title}"`).toBeGreaterThanOrEqual(0);
  return i;
};
/** The rendered text of one section: from its heading to the next section's. */
const sectionText = (title: string) => {
  const k = SECTIONS.indexOf(title);
  const a = h4At(title), b = k + 1 < SECTIONS.length ? h4At(SECTIONS[k + 1]!) : H.length;
  return text(H.slice(a, b));
};

describe("the chapter's index is its table of contents", () => {
  it("one <h4> per quantity or method, then Problems, then Limits and sources", () => {
    const h4 = [...H.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/g)].map((m) => text(m[1]!).trim());
    expect(h4).toEqual(SECTIONS);
  });

  it("is a handbook chapter: the opening paragraph, no lead box, no anchor tag, nothing that waits", () => {
    expect(H).toContain("data-handbook-opening");
    expect(T).toContain("Pinch analysis: composite curves and energy targets");
    expect(T).toContain("the least hot utility");
    for (const gone of ["data-lesson-lead", "data-lesson-anchor-tag", "data-waits-for-prediction",
      "data-prediction=", "data-moment=", "data-moments-nav"]) expect(H, gone).not.toContain(gone);
    for (const gone of ["In ten minutes", "your prediction", "Prediction 1", "Choose rise, fall or stay",
      "Understand · the physical problem"]) expect(T, gone).not.toContain(gone);
    //  no step number in front of a section's heading
    for (const m of H.matchAll(/<h[45][^>]*>([\s\S]*?)<\/h[45]>/g)) expect(text(m[1]!)).not.toMatch(/^\s*\d+ · /);
  });

  it("the opening number is the engine's, with its origin mark", () => {
    const o = H.slice(H.indexOf("data-opening-number"), h4At(SECTIONS[0]!));
    expect(text(o)).toContain("Q_H,min = 108 kW, Q_C,min = 40 kW, Q_rec,max = 380 kW at ΔT_min = 20 K; pinch at T* = 353 K.");
    expect(o).toContain('aria-label="origin: engine"');
  });

  it("the figure and its controls stand in the first section, before its text", () => {
    const fig = H.indexOf('aria-label="hot and cold composite curves');
    expect(fig).toBeGreaterThan(h4At("Hot and cold composite curves"));
    expect(fig).toBeLessThan(h4At("Stream data"));
    const knob = H.indexOf("H1 supply T");
    expect(knob).toBeGreaterThan(h4At("Hot and cold composite curves"));
    expect(knob).toBeLessThan(fig);
    //  the section's text comes after the figure
    expect(H.indexOf("A composite curve is the temperature")).toBeGreaterThan(fig);
    //  drawn once as composites; the grand composite is drawn in its own section
    expect((H.match(/aria-label="hot and cold composite curves/g) ?? []).length).toBe(1);
    expect(H.indexOf('aria-label="grand composite curve"'))
      .toBeGreaterThan(h4At("Grand composite curve and the placement of utilities"));
  });

  it("no equation failed to render", () => {
    expect(T).not.toContain("this equation did not render");
  });
});

describe("every definition and every limit is on the page", () => {
  it("each section's symbols stand under its relation, unfolded", () => {
    expect(H).not.toContain("data-symbols-panel");
    for (const s of PINCH_STEPS)
      for (const g of s.where ?? [])
        // a concept link is an element: its closing tag leaves a space before the stop
        expect(T.replace(/ ([.,;:])/g, "$1"), `${s.title} ${g.sym}`).toContain(prose(g.means));
  });
  it("and so is every limit, under Limits and sources", () => {
    const l = sectionText("Limits and sources");
    expect(l).toContain("Energy targets");
    expect(l).toContain("Utility levels");
    expect(l).toContain("References");
  });
  it("the four problems are optional and come after the sections", () => {
    const p = H.slice(h4At("Problems"), h4At("Limits and sources"));
    for (const id of ["cp", "overhangs", "dtmin", "cross-pinch"])
      expect(p, id).toContain(`data-quiz-question="${id}"`);
  });
});

describe("the worked examples stand where their quantity is defined, on the engine's numbers", () => {
  const where: [number, string][] = [
    [1, "Stream data"], [2, "Temperature-enthalpy diagram"], [3, "Minimum approach temperature"],
    [4, "Problem table and heat cascade"], [5, "Minimum utility targets"], [6, "The pinch"],
    [7, "The three pinch rules"], [8, "The three pinch rules"],
    [9, "Grand composite curve and the placement of utilities"],
  ];
  it("nine examples, numbered in the order the chapter meets them, each in its section", () => {
    const ns = [...H.matchAll(/data-example="(\d+)"/g)].map((m) => Number(m[1]));
    expect(ns).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const [n, title] of where) expect(sectionText(title), `example ${n}`).toContain(`Example ${n}. `);
  });
  it("each example carries the origin of its numbers", () => {
    for (const [n] of where) {
      const a = H.indexOf(`data-example="${n}"`);
      expect(H.slice(a, a + 2500), `example ${n}`).toContain('aria-label="origin: engine"');
    }
  });
  it("example 1: CP of a stream by division, beside the engine's CP", () => {
    expect(T).toContain("The engine extracted the segment coolerH1 (hot) between 423 and 333 K with |Q| = 180 kW.");
    expect(T).toContain("|Q| / |T_out − T_in| = 2 kW/K; the engine publishes 2 kW/K");
  });
  it("example 2: the slope of the hot composite is the sum of the CP present", () => {
    expect(T).toContain("Between its two highest, 363 and 423 K, H rises by 120 kW, so ΔH/ΔT = 2 kW/K.");
    expect(T).toContain("are coolerH1, and the sum of their CP in the stream table is 2 kW/K.");
  });
  it("example 3: both targets at 20 K and at 10 K, run without being asked", () => {
    const t = text(edu([{ kpis: { pinch: P01_KPIS } }, { kpis: { pinch: P01_AT10 } }]));
    expect(t).toContain("Q_H,min (kW) 107.5 67.5 falls by 40.0");
    expect(t).toContain("Q_C,min (kW) 40.0 0.0 falls by 40.0");
    expect(t).toContain("Q_H,min − Q_C,min (kW) 67.5 67.5 fixed by the streams");
    expect(t).toContain("pinch, T* 353 K no interior pinch");
    for (const w of ["correct", "wrong", "score", "grade"])
      expect(t.toLowerCase()).not.toContain(` ${w} `);
  });
  it("example 4: one row of the engine's table and the targets read from the cascade", () => {
    expect(T).toContain("Interval 3 of the engine's table lies between T* = 383 and 353 K");
    expect(T).toContain("(2 − 5.5) × 30 = -105 kW; the engine's ΔH for the row is -105.0 kW.");
    expect(T).toContain("at -107.5 kW, so Q_H,min = 107.5 kW.");
    expect(T).toContain("with Q_C,min = 40.0 kW.");
  });
  it("example 5: the enthalpy balance of the targets and the duties in use", () => {
    expect(T).toContain("the recovery is 420.0 − 40.0 = 380.0 and 487.5 − 107.5 = 380.0 kW; the engine publishes Q_rec,max = 380.0 kW.");
    expect(T).toContain("Q_H,min − Q_C,min = 67.5 = 487.5 − 420.0 kW.");
    expect(T).toContain("380.0 and 380.0 kW above the targets");
    //  the engine's chips stand in the same section
    expect(sectionText("Minimum utility targets")).toContain("engine targets · Q_H,min");
  });
  it("example 6: the class the engine publishes at the controls", () => {
    expect(T).toContain("controls changed from the case as shipped none");
    expect(T).toContain("class published by the engine interiorPinch");
    expect(T).toContain("pinch, T* (hot / cold) 353 (363 / 343) K");
  });
  it("example 7: one exchanger across the pinch, its approaches and the two identity lines", () => {
    expect(T).toContain("coolerH1 gives 100 kW to heaterC1");
    expect(T).toContain("Its approaches are 90 and 80 K");
    expect(T).toContain("utilities only (what the case declares): Q_H − Q_H,min = 488 − 108 = 380 kW"
      + " = 0 cross-pinch + 260 heating below + 120 cooling above");
    expect(T).toContain("with coolerH1 → heaterC1: Q_H − Q_H,min = 387.5 − 107.5 = 280.0 kW"
      + " = 100.0 cross-pinch + 160.0 heating below + 20.0 cooling above");
    expect(T).toContain("below Q_H,min + 100 = 208 kW");
    const w = H.slice(H.indexOf("data-witness-network"), H.indexOf('data-example="8"'));
    expect((w.match(/data-sortable="/g) ?? []).length).toBe(5);
  });
  it("example 8: a network entered by the reader is checked, not built", () => {
    expect(T).toContain("Q_H of the network (kW)");
    expect(T).toContain("the engine builds no network");
  });
  it("example 9: the ends of the grand composite are the two targets", () => {
    expect(T).toContain("At the top of the range, T* = 413 K, the curve is at 108 kW, the hot-utility target");
    expect(T).toContain("at the bottom, T* = 303 K, at 40 kW, the cold-utility target");
  });
});

describe("the engine's tables and files are named where they are used", () => {
  it("the stream table and the problem table stand in their sections", () => {
    expect(sectionText("Stream data")).toContain(POPULATION_CSV_PATH);
    expect(sectionText("Problem table and heat cascade")).toContain(PROBLEM_TABLE_CSV_PATH);
  });
  it("Engine files and source lists every file, the source and the case", () => {
    const s = sectionText("Engine files and source");
    for (const p of [POPULATION_CSV_PATH, PROBLEM_TABLE_CSV_PATH, SUMMARY_CSV_PATH,
      COMPOSITE_CURVES_CSV_PATH, CANDIDATE_MATCHES_CSV_PATH]) expect(s, p).toContain(p);
    expect(s).toContain("src/postProcessing/PinchPass.H");
    expect(s).toContain("tutorials/steady/heat/pinch01_four_stream_classic");
    expect(s).toContain("gui/src/case/pinchViolations.ts");
  });
});

describe("the case's own Pinch tab keeps the instrument layout", () => {
  const c = caseTab();
  it("no chapter: no opening, no examples, no problems", () => {
    expect(c).not.toContain("data-handbook-opening");
    expect(c).not.toContain("data-example=");
    expect(c).not.toContain("data-witness-network");
    expect(c).not.toContain("data-lesson-quiz");
    expect(c).not.toContain("Total annual cost");
  });
  it("opens on the plant's targets and figure, with the approach and the three rules after it", () => {
    const fig = c.indexOf('aria-label="hot and cold composite curves');
    expect(fig).toBeGreaterThan(0);
    expect(c.indexOf("data-pinch-targets")).toBeLessThan(fig);
    expect(c.indexOf("Minimum approach temperature")).toBeGreaterThan(fig);
    expect(c.indexOf("The three pinch rules")).toBeGreaterThan(c.indexOf("Minimum approach temperature"));
    expect(c).not.toContain("Stream data");
    //  its symbols stay folded there
    expect((c.match(/<details[^>]*data-symbols-panel/g) ?? []).length).toBe(2);
  });
});
