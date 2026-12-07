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
  filterPressChapterRender -- the worked examples of the chapter "Cake
  filtration: the filter-press cycle" drawn with a STAND-IN engine.

  The browser engine (WASM) is not available to a node test, so the three run
  hooks are replaced by a function that returns the KPI block of filter02 for
  the volume and dead time of the overrides it is given, built from the
  engine's printed constants of the case (K_p, B, w/f, the properties of the
  golden's kpi rows) and the relations the engine evaluates.  What is held is
  the DRAWING: every example prints numbers (no NaN, no missing value), the
  book tables carry the book's printed answers, the example at the best
  volume reads the run made at it, and a refused run reaches the alert.
  That the relations equal the engine's is held by filterPressCycle.test.ts.
\*---------------------------------------------------------------------------*/

import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import type { DictOverride } from "../src/case/methodRun.js";

const KP = 37.7234039305356, B = 16.01045651131784, WF = 0.4;
const KPIS_AT = (V: number, tdMin: number): { [k: string]: number } => {
  const tf = 0.5 * KP * V * V + B * V, tw = WF * V * (KP * V + B), td = 60 * tdMin;
  const Qf = 0.00202520998836;
  return {
    Kp_s_m6: KP, B_s_m3: B, filtratePerCycle_m3: V, cleaningTime_s: td, filtrationTime_s: tf,
    washTime_s: tw, cycleTime_s: tf + tw + td, filtrate_m3_s: Qf, wash_m3_s: 0.1 * Qf,
    pressesRequired: Qf * (tf + tw + td) / V, cakeThickness_mm: 6.21590723952 * V / 3.37,
    mu_liquid_Pa_s: 8.8885596324e-4, alpha_m_kg: 186300000000, cS_kg_m3: 23.4731734361,
    mediumResistance_1_m: 106300000000, area_m2: 17.46, pressureDrop_Pa: 338000,
  };
};
const valueOf = (ovr: readonly DictOverride[], key: string): number | undefined => {
  for (const o of ovr) if ("key" in o && "value" in o && o.key === key) return Number(o.value);
  return undefined;
};
const run = (ovr: readonly DictOverride[]): { kpis: { press: { [k: string]: number } } } => {
  const V = valueOf(ovr, "filtratePerCycle") ?? 3.37;
  const t = valueOf(ovr, "cleaningTime") ?? 20;
  return { kpis: { press: KPIS_AT(V, t) } };
};

vi.mock("../src/case/methodRun.js", async (orig) => {
  const real = await orig<typeof import("../src/case/methodRun.js")>();
  return {
    ...real,
    useMethodRun: (w: string | null, ovr: readonly DictOverride[]) =>
      ({ result: w ? run(ovr) : null, err: null, busy: false, log: null }),
    useMethodRunSweep: (_w: string | null, sets: readonly (readonly DictOverride[])[]) =>
      ({ results: sets.map((s) => run(s)), errs: sets.map(() => null), done: sets.length, busy: false }),
  };
});

import { FilterPressTool, EXAMPLES } from "../src/ui/methods/FilterPressTool.js";
import { BOOK } from "../src/ui/methods/filterCycle.js";

const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(FilterPressTool)));
const example = (n: number): string => {
  const i = html.indexOf(`data-example="${n}"`);
  expect(i, `Example ${n}`).toBeGreaterThan(-1);
  const j = html.indexOf('data-example="', i + 10);
  return html.slice(i, j < 0 ? i + 12000 : j);
};
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;|&quot;/g, "'").replace(/\s+/g, " ");

describe("the examples drawn on a stand-in engine", () => {
  it("every example prints its numbers: none waits, none is NaN or missing", () => {
    for (const n of Object.values(EXAMPLES)) {
      const t = text(example(n));
      expect(t, `Example ${n} waits`).not.toContain("The numbers appear when");
      expect(t, `Example ${n} NaN`).not.toMatch(/NaN|undefined|Infinity/);
      expect(t, `Example ${n} missing`).not.toContain("—");
    }
  });
  it("Example 1: the hand constants close on the engine's and the book's answers stand beside them", () => {
    const t = text(example(EXAMPLES.constants));
    expect(t).toContain("K_p = μ α c_S/(A² Δp) = 37.72 s/m6");
    expect(t).toContain("B = μ R_m/(A Δp) = 16.01 s/m3");
    expect(t).toContain(String(BOOK.Kp_s_m6));
    expect(t).toContain(String(BOOK.B_s_m3));
    expect(t).toContain("−0.545 %");                        // K_p against the book
    expect(t).toContain(String(BOOK.mu_Pa_s));
  });
  it("Example 2: the wash factor from the declared path, the three times against the book", () => {
    const t = text(example(EXAMPLES.cycle));
    expect(t).toContain("washFlowPath throughWashing, so f = 0.25");
    expect(t).toContain("w/f = 0.4");
    for (const v of [BOOK.filtrationTime_s, BOOK.washTime_s, BOOK.cycleTime_s]) expect(t).toContain(String(v));
  });
  it("Examples 3 and 4: the best volume with and without the wash", () => {
    expect(text(example(EXAMPLES.optimum))).toContain("V* = √(t_d/a)");
    expect(text(example(EXAMPLES.optimum))).toContain("5.945 m3");
    const w = text(example(EXAMPLES.wash));
    expect(w).toContain("7.976 m3");
    expect(w).toContain("0.7454");
  });
  it("Example 5 reads the run made at the best volume; Example 7 gives the presses at both cycles", () => {
    const t = text(example(EXAMPLES.engineAtOptimum));
    expect(t).toContain("V = 5.945 m3");
    expect(t).toMatch(/differs from the closed-form maximum by/);
    const p = text(example(EXAMPLES.presses));
    expect(p).toContain("rounds up to 1 press");
    expect(p).toContain("fewer than at the case's cycle");
  });
  it("Example 6 draws the seven rows of the table, the middle one the optimum at 100 %", () => {
    const e = example(EXAMPLES.loss);
    expect((e.match(/data-loss-row=/g) ?? []).length).toBe(7);
    expect(e).toMatch(/data-loss-row="1"[\s\S]*?data-col="share">100</);
  });
  it("the opening number carries the closed-form maximum, and the figure comes before the first section's text", () => {
    expect(text(html)).toContain("the closed form puts the maximum at V* = 5.945 m3");
    expect(html.indexOf('data-card="cycle"')).toBeLessThan(html.indexOf('data-example="1"'));
  });
});
