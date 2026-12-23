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
/*---------------------------------------------------------------------------*\
  c1030Batch5a.test -- the figures of six chapters (BACKLOG C1030, fifth batch:
  stages-to-hardware, rules-of-thumb, property-origins, property-data-sources,
  glass-adsorber, global-optimisation).

  Each number drawn is the page's own number, and where a drawing claims to be
  to scale its geometry is checked: the lengths and band widths written in the
  markup are held to the quantities they stand for.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { rawRecordFor } from "../src/case/catalogue.js";
import { GLASS_BED_LENGTH_M, packingById } from "../src/case/glassBed.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { BED_SCALE, BedSlicesFigure, DiameterFigure, PLAN_SCALE, approachAt, diameters, slices } from "../src/ui/methods/StagesToHardwareFigures.js";
import { golden, packedPair } from "../src/ui/methods/stagesToHardwareFacts.js";
import { COST_X, DesignTreeFigure, ScreenCostFigure, costRows, levelCounts, passedLeaves } from "../src/ui/methods/RulesOfThumbFigures.js";
import { screenCosts } from "../src/ui/methods/rulesOfThumbBench.js";
import { GroupSumFigure, K_SCALE, OmegaFigure, TR_OMEGA, logPr, omegaY, tbPieces, trWindow } from "../src/ui/methods/PropertyOriginsFigures.js";
import { COMPOUNDS, jobackEstimate, saturationScalars } from "../src/ui/methods/propertyOriginsJoback.js";
import { OMEGA_OF } from "../src/ui/methods/PropertyOriginsTool.js";
import { HELD_CASE, HeldOutFigure, allowanceK, heldPoints, heldY } from "../src/ui/methods/DataSourcesFigures.js";
import { readCase } from "../src/ui/methods/dataSourcesCase.js";
import { BedLengthFigure, BedLifeFigure, GLASS_ROWS, LIFE_X, MM_SCALE, PA_SCALE, SIZES_13X, unusedMm, used } from "../src/ui/methods/glassAdsorberFigures.js";
import { KMOL_SCALE, TwoBlendsFigure, TwoQualitiesFigure, blendOf, relaxedBlend } from "../src/ui/methods/GlobalOptimisationFigures.js";
import { DECL, poolQuality, rootNode, startRun } from "../src/ui/methods/globalOptimisationFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const draw = <P extends object>(F: ComponentType<P>, props: P): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, null, createElement(F, props))));
const near = (a: number, b: number, rel = 1e-9): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1e-12, Math.abs(b)));
const attr = (html: string, name: string): number[] => [...html.matchAll(new RegExp(`${name}="([-0-9.e+]+)"`, "g"))].map((m) => Number(m[1]));
/** The tags that carry an attribute, each as its attributes. */
const tags = (html: string, name: string): Record<string, string>[] => [...html.matchAll(/<[a-z]+ ([^>]*)>/g)].map((m) => Object.fromEntries([...m[1]!.matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)].map((q) => [q[1]!, q[2]!]))).filter((t) => name in t);
const sum = (v: number[]): number => v.reduce((a, b) => a + b, 0);
/** One figure: its id, a label for a reader who cannot see it, and only finite coordinates. */
function whole(html: string, id: string): void {
  expect(html).toContain(`data-figure="${id}"`);
  expect(html).toMatch(/role="img"[^>]*aria-label="[^"]{20,}"|aria-label="[^"]{20,}"[^>]*role="img"/);
  expect(html).not.toMatch(/NaN|Infinity|undefined|\\u[0-9a-f]/);
}

describe("stages to hardware", () => {
  it("the curve from the built diameter reads the design fraction at the required one", () => {
    const d = diameters(); near(approachAt(d, d.built), d.approach);
    near(approachAt(d, d.need), golden("design", "floodApproach_max"), 2e-3);                // the engine's two routes on one curve
    const html = draw(DiameterFigure, {}); whole(html, "diameter-two-ways");
    const c = tags(html, "data-diameter"); expect(c).toHaveLength(3);
    for (const t of c) near(Number(t.r), (Number(t["data-diameter"]) / 2) * PLAN_SCALE);
  });
  it("the slices of a bed add up to the bed, at the engine's number of units", () => {
    const html = draw(BedSlicesFigure, {}); whole(html, "bed-slices");
    near(sum(attr(html, "data-slice")), sum(packedPair().map((r) => r.height * BED_SCALE)));
    for (const r of packedPair()) { const s = slices(r.height, r.hog); expect(s).toHaveLength(Math.ceil(r.nog)); near(r.height / r.hog, r.nog, 2e-3); near(s[s.length - 1]!.to, r.height); }
  });
});

describe("design heuristics", () => {
  const options = [3, 4, 2, 3];
  it("the tree ends in the product of the options, and the marked ends are the ones passed", () => {
    expect(levelCounts(options)).toEqual([1, 3, 12, 24, 72]); expect(new Set(passedLeaves(72, 6)).size).toBe(6);
    const html = draw(DesignTreeFigure, { options, passed: 6 }); whole(html, "design-tree");
    expect(html.match(/data-leaf="passed"/g)).toHaveLength(6); expect(html.match(/data-leaf="left"/g)).toHaveLength(66);
  });
  it("the bars are the costs of the page, and the dearer screen costs what the whole set costs", () => {
    const k = screenCosts(72, 6, 2, 0.05), r = costRows(72, 6, 2, 0.05), total = (i: number): number => r[i]!.screen + r[i]!.simulate;
    near(total(0), k.full); near(total(1), 72 * 0.05 + 6 * 2); near(total(2), k.full);
    const html = draw(ScreenCostFigure, { N: 72, n: 6, c: 2, s: 0.05 }); whole(html, "screen-cost");
    const bars = tags(html, "data-units"); expect(bars).toHaveLength(5);
    for (const b of bars) near(Number(b.width), (Number(b["data-units"]) / k.full) * (COST_X.right - COST_X.left), 1e-6);
  });
});

describe("origin of property data", () => {
  it("the lengths of a molecule add up to its estimate", () => {
    for (const c of COMPOUNDS) near(tbPieces(c).at(-1)!.to, jobackEstimate(c.groups).Tb_K);
    const html = draw(GroupSumFigure, {}); whole(html, "group-sum");
    for (const p of tags(html, "data-kelvin")) near(Number(p.width), Number(p["data-kelvin"]) * K_SCALE, 1e-6);
    expect(attr(html, "data-cited")).toEqual(COMPOUNDS.map((c) => c.reference.Tb_K));
  });
  it("the acentric factor of each record is the length to its own curve, inside the window", () => {
    const curves = OMEGA_OF.map((name) => ({ name, rec: saturationScalars(rawRecordFor(name)!) }));
    for (const c of curves) {
      const [a, b] = trWindow(c.rec); expect(a).toBeLessThan(TR_OMEGA); expect(b).toBeGreaterThan(TR_OMEGA);
      expect(Math.abs(-1 - logPr(c.rec, TR_OMEGA) - c.rec.omega), c.name).toBeLessThan(0.01);  // record and curve are two fits
    }
    const html = draw(OmegaFigure, { curves }); whole(html, "omega-length");
    attr(html, "data-length").forEach((v, i) => near(v, omegaY(-1 - curves[i + 1]!.rec.omega) - omegaY(-1)));
    for (const m of html.matchAll(/points="([^"]*)"/g)) for (const p of m[1]!.split(" ")) expect(Number(p.split(",")[1])).toBeLessThanOrEqual(omegaY(-3.5) + 1e-6);
  });
});

describe("sources of property data", () => {
  it("the four points behind the mean are the engine's, over the stated uncertainties", () => {
    const c = readCase()!, p = heldPoints(c), held = p.filter((q) => q.held), gold = read(`tutorials/${HELD_CASE}/expected`);
    const row = (k: string): number => Number(new RegExp(`${k}\\s+([-0-9.eE+]+)`).exec(gold)![1]);
    expect(p).toHaveLength(c.rows.length); expect(held).toHaveLength(c.held.length);
    near(sum(held.map((q) => Math.abs(q.d))) / held.length, row("bubble_aad_heldout"), 1e-3); near(Math.max(...held.map((q) => Math.abs(q.d))), row("bubble_max_heldout"), 1e-3);
    near(sum(held.map((q) => q.U)) / held.length, c.meanU);
    const html = draw(HeldOutFigure, { reading: c }); whole(html, "held-out-points");
    expect(attr(html, "data-allowance")).toEqual([allowanceK(c)]);
    attr(html, "data-bar").forEach((v, i) => near(v, heldY(-p[i]!.U) - heldY(p[i]!.U)));
    expect(html).toContain("two of the four lie outside their own bar");
  });
});

describe("glass adsorption column", () => {
  it("the recorded rows are the page's packings, at the answers its fixtures hold", () => {
    expect(GLASS_ROWS).toHaveLength(6);
    for (const r of GLASS_ROWS) {
      expect(packingById(r.id).id).toBe(r.id);
      const k = JSON.stringify(JSON.parse(read(`gui/tests/fixtures/c705_${r.id}.json`))), has = (v: number): boolean => [...k.matchAll(/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g)].some((m) => Math.abs(Number(m[0]) - v) <= 2e-3 * v);
      for (const v of [r.t5, r.tst, r.dP]) expect(has(v), `${r.id} ${v}`).toBe(true);
    }
  });
  it("draws times, lengths and pressures to scale", () => {
    const life = draw(BedLifeFigure, {}), len = draw(BedLengthFigure, {}); whole(life, "bed-life"); whole(len, "bed-length");
    for (const t of tags(life, "data-seconds")) near(Number(t.width), (Number(t["data-seconds"]) / 3200) * (LIFE_X.right - LIFE_X.left), 1e-6);
    for (const t of tags(len, "data-mm")) near(Number(t.width), Number(t["data-mm"]) * MM_SCALE, 1e-6);
    for (const t of tags(len, "data-pa")) near(Number(t.width), Number(t["data-pa"]) * PA_SCALE, 1e-6);
    near(sum(attr(len, "data-mm")), SIZES_13X.length * 1000 * GLASS_BED_LENGTH_M);
    for (const r of GLASS_ROWS) near(unusedMm(r), 500 * (1 - used(r)));
  });
});

describe("several local optima", () => {
  it("the split of each answer closes on its feeds and its pool", () => {
    for (const s of ["start1", "start2"] as const) {
      const r = startRun(s), b = blendOf(r);
      expect(Math.abs(b.uX + b.uY - b.a - b.b)).toBeLessThan(0.05); expect(Math.abs(b.cX + b.cY - b.c)).toBeLessThan(0.05); near(b.q, poolQuality(r));
    }
  });
  it("the relaxed optimum closes on total flow and charges two qualities to one pool", () => {
    const b = relaxedBlend(), p = rootNode().point as unknown as Record<string, number>;
    near(b.uX + b.uY, b.a + b.b, 1e-5); near(b.cX + b.cY, b.c, 1e-5); near(p.wX! + p.wY!, DECL.feedQuality.A * b.a + DECL.feedQuality.B * b.b, 1e-4);
    expect(b.qToX).toBeGreaterThan(b.q); expect(b.qToY).toBeLessThan(b.q);
    expect(b.xX!).toBeLessThanOrEqual(DECL.limits["X.x_toluene"] + 1e-6); expect(b.xY!).toBeLessThanOrEqual(DECL.limits["Y.x_toluene"] + 1e-6);
  });
  it("draws the bands at the width of their flow", () => {
    const a = draw(TwoBlendsFigure, {}), b = draw(TwoQualitiesFigure, {}); whole(a, "two-blends"); whole(b, "two-qualities");
    for (const t of [...tags(a, "data-width"), ...tags(b, "data-width")]) near(Number(t["data-width"]), Number(t["data-flow"]) * KMOL_SCALE);
    expect(attr(a, "data-flow").filter((v) => v > 0)).toHaveLength(6); expect(attr(b, "data-flow").filter((v) => v > 0)).toHaveLength(6);
  });
});
