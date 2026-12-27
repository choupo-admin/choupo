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
  feedColumn.test.ts -- section 7 of the chapter `equilibrium-or-rate-based`
  (BACKLOG C677): a packed column with a feed and two products.

  THE DEFECTS THIS WOULD CATCH: a count by hand that a new recording no longer
  returns; heights that do not multiply to the bed; a dot of the stages drawn off
  the line it is said to follow; a word of the section (which heights cross,
  which stay apart, in which half lambda falls) that the runs contradict; an
  agreement of two models told as a validation.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/feedColumnFacts.js";
import { FeedColumnCard, FeedColumnFigure, FeedColumnProblem, TwoHeightsFigure } from "../src/ui/methods/FeedColumnCard.js";
import { EQ_RB_STEPS } from "../src/ui/methods/equilibriumOrRateBasedLesson.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const rel = (a: number, b: number): number => Math.abs(a / b - 1);
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="([\\d.]+)"`, "g"))].map((m) => Number(m[1]));
const step = EQ_RB_STEPS.find((s) => s.n === 7)!.body, all = F.REFLUXES.map((R) => F.at(R));

describe("the counts of the two sections", () => {
  it("N times H and stages times HETP are both the packed height, and overall benzene closes on the products", () => {
    for (const r of all) {
      for (const s of [r.packed.rectifying, r.packed.stripping]) { expect(rel(s.N * s.H, s.height)).toBeLessThan(1e-3); expect(rel(s.stages * s.HETP, s.height)).toBeLessThan(1e-3); }
      expect((r.packed.xD + r.packed.xB) / 2).toBeCloseTo(0.5, 3); expect((r.stages.xD + r.stages.xB) / 2).toBeCloseTo(0.5, 3);
    }
  });
  it("seven rows by Simpson return the transfer units of the run, and the largest row is the one near the product", () => {
    expect(F.QUADRATURE.length).toBe(7); expect(rel(F.SIMPSON, F.SHIPPED.packed.rectifying.N)).toBeLessThan(0.02);
    for (const q of F.QUADRATURE) { expect(rel(q.alpha * q.x / (1 + (q.alpha - 1) * q.x), q.yStar)).toBeLessThan(1e-3); expect(rel(1 / (q.yStar - q.y), q.inverse)).toBeLessThan(5e-3); }
    expect(Math.max(...F.QUADRATURE.map((q) => q.inverse))).toBe(F.QUADRATURE[F.QUADRATURE.length - 1]!.inverse);
  });
  it("the height of a stage by hand is within 4 % of the one stepped on the curved line", () => {
    for (const r of all) for (const s of [r.packed.rectifying, r.packed.stripping]) expect(rel(F.hetpByHand(s), s.HETP)).toBeLessThan(0.04);
  });
});

describe("the words of the section", () => {
  it("more reflux lowers lambda above the feed and raises it below", () => {
    for (let i = 1; i < all.length; i++) { expect(all[i]!.packed.rectifying.lambda).toBeLessThan(all[i - 1]!.packed.rectifying.lambda); expect(all[i]!.packed.stripping.lambda).toBeGreaterThan(all[i - 1]!.packed.stripping.lambda); }
  });
  it("the heights of a transfer unit cross, and those of a stage stay apart", () => {
    const gap = (k: "H" | "HETP"): number[] => all.map((r) => r.packed.rectifying[k] - r.packed.stripping[k]);
    expect(gap("H")[0]!).toBeGreaterThan(0.05); expect(gap("H")[all.length - 1]!).toBeLessThan(0); expect(Math.min(...gap("HETP"))).toBeGreaterThan(0.04);
    expect(rel(F.HIGHEST.packed.rectifying.H, F.HIGHEST.packed.stripping.H)).toBeLessThan(0.06); expect(F.HIGHEST.packed.rectifying.lambda).toBeLessThan(1); expect(F.HIGHEST.packed.stripping.lambda).toBeGreaterThan(1);
    expect(step).toMatch(/heights of a transfer unit cross/); expect(step).toMatch(/stay apart in all five runs/);
  });
  it("the dots follow the lines and lag in the middle, fewer above the feed", () => {
    for (const r of all) { expect(F.largestGap(r), String(r.R)).toBeLessThan(0.08); expect(r.stages.above).toBeLessThan(r.stages.below); expect(Math.abs(r.packed.xD - r.stages.xD)).toBeLessThan(0.003); }
  });
  it("the agreement is of a count and never a validation; the second law stays on the page", () => {
    expect(step).toMatch(/no measured column stands behind this example/); expect(step).toMatch(/share the vapor-liquid equilibrium/);
    const h = html(createElement(FeedColumnCard)); expect(h).toMatch(/No measured packed column/); expect(h).toContain(`${F.f(100 * F.ONDA.xD, 2)} %`); expect(h).not.toMatch(/NaN|undefined/);
  });
});

describe("the figures", () => {
  it("dots and heights are the recorded rows, for every reflux ratio", () => {
    for (const r of all) {
      const h = html(createElement(FeedColumnFigure, { r })); expect(data(h, "data-stage-y")).toEqual(r.stages.y); expect(data(h, "data-stage-x")).toEqual(r.stages.x.slice(0, r.stages.above + r.stages.below)); expect(h).not.toMatch(/NaN|undefined/);
      const t = html(createElement(TwoHeightsFigure, { r })); expect(data(t, "data-height").length).toBe(4 * F.REFLUXES.length);
    }
  });
  it("the problem carries its solution, and its two stage counts are those of the runs within 4 %", () => {
    const h = html(createElement(FeedColumnProblem)), p = F.HIGHEST.packed; expect(h).toContain("Worked solution"); expect(h).not.toMatch(/NaN|undefined/);
    for (const s of [p.rectifying, p.stripping]) expect(rel(s.height / F.hetpByHand(s), s.stages)).toBeLessThan(0.04);
  });
});
