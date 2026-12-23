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
  c1030Batch3.test -- the figures of nine chapters (BACKLOG C1030, third batch:
  loop-placement, materials, dimensionless-groups, element-potential,
  solvent-screen, route-screening, plant-cost, product-to-investment,
  column-case-study).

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

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { PairingsFigure, ReturnPathFigure, returnPath } from "../src/ui/methods/LoopPlacementFigures.js";
import { STEP_TJ_K, lambda11 } from "../src/ui/methods/loopPlacementMath.js";
import { LifeFigure, RATES, WINDOWS, WallFigure, WindowFigure, lifeYears, windowX } from "../src/ui/methods/MaterialsFigures.js";
import { BiotFigure, BIOTS, CollapseFigure, PIPE_CASE, PIPE_LINES, biotSplit } from "../src/ui/methods/DimensionlessGroupsFigures.js";
import { CarbonFigure, PricesFigure, carbonPrice, priceRows } from "../src/ui/methods/ElementPotentialFigures.js";
import { EP_LOGS, EP_WITNESS } from "../src/ui/methods/elementPotentialRun.js";
import { readNewtonLog, routeEnd } from "../src/ui/methods/elementPotentialRun.js";
import { BlendPlaneFigure, DistanceMapFigure, blendPlane, mapPoint } from "../src/ui/methods/SolventScreenFigures.js";
import { pureRow, readScreenCsv } from "../src/ui/methods/solventScreenRead.js";
import { readHansenRecord } from "../src/ui/methods/solventMixtureRead.js";
import { KilogramFigure, OutletFigure, shares } from "../src/ui/methods/RouteScreeningFigures.js";
import { PRICE_PLACEHOLDERS, PRODUCT, ROUTES, coproductPerProduct, grossMargin } from "../src/ui/methods/routeScreeningMath.js";
import { ChainFigure, ModuleFigure, chain, shareRows } from "../src/ui/methods/PlantCostFigures.js";
import { BAND, LevelsFigure, MassMoneyFigure } from "../src/ui/methods/ProductToInvestmentFigures.js";
import { levels, plant, potentialFromParts } from "../src/ui/methods/productToInvestmentFacts.js";
import { CirculationFigure, FLOW_SCALE, SensorFigure, changes, circulation } from "../src/ui/methods/ColumnCaseStudyFigures.js";
import { PROFILE_T, flowKmolH, gold, overheadVapour, steepest } from "../src/ui/methods/columnCaseStudyFacts.js";
import { witnessOutput } from "./witnessRead.js";

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const lesson = (f: string): string => read(`gui/src/ui/methods/${f}`);
const draw = <P extends object>(F: ComponentType<P>, props: P): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, null, createElement(F, props))));
const near = (a: number, b: number, rel = 1e-9): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1e-12, Math.abs(b)));
const attr = (html: string, name: string): number[] => [...html.matchAll(new RegExp(`${name}="([-0-9.e+]+)"`, "g"))].map((m) => Number(m[1]));
/** One figure: its id, a label for a reader who cannot see it, and only finite coordinates. */
function whole(html: string, id: string): void {
  expect(html).toContain(`data-figure="${id}"`);
  expect(html).toMatch(/role="img"[^>]*aria-label="[^"]{20,}"|aria-label="[^"]{20,}"[^>]*role="img"/);
  expect(html).not.toMatch(/NaN|Infinity|undefined|\\u2/);
}

describe("loop placement", () => {
  //  the gains of the base run as loopPlacement.test.ts writes them, rounded
  const K = { K11: 0.57, K12: -15600, K21: 0.0071, K22: -414 };
  it("the open step over the step with the other loop closed is the relative gain", () => {
    for (const sw of [false, true]) { const r = returnPath(K, sw); near(r.net, r.direct + r.back); near(r.direct / r.net, r.lambda); }
    near(returnPath(K, false).direct, K.K11 * STEP_TJ_K); near(returnPath(K, false).lambda, lambda11(K)); near(returnPath(K, true).lambda, 1 - lambda11(K));
    expect(returnPath(K, true).net * returnPath(K, true).direct).toBeLessThan(0);           // the reversal the drawing is about
  });
  it("draws both figures", () => { whole(draw(PairingsFigure, { K }), "pairings"); whole(draw(PairingsFigure, { K: null }), "pairings"); whole(draw(ReturnPathFigure, { K }), "return-path"); });
});

describe("materials", () => {
  it("the life is the allowance over the rate, and each figure draws", () => {
    for (const r of RATES) near(lifeYears(3, r) * r, 3);
    whole(draw(LifeFigure, { allowance_mm: 3 }), "allowance-life");
    whole(draw(WallFigure, { allowance_mm: 3, vessel: "separator", rows: [{ name: "SS316", S_MPa: 138, wall_mm: 164.5 }, { name: "aluminium", S_MPa: 80, wall_mm: 304.7 }], vessels: [{ unit: "letdown", material: "carbonSteel", P_bar: 25, wall_mm: 8.1 }] }), "wall-parts");
    whole(draw(WindowFigure, {}), "temperature-window");
  });
  it("every temperature of the window is one the chapter states, on a linear axis", () => {
    const text = lesson("materialsLesson.ts");
    for (const w of WINDOWS) for (const b of w.bars) for (const t of [b.from, b.to]) if (t !== null) expect(text, `${w.family} ${t}`).toMatch(new RegExp(`(^|[^0-9.])${t}([^0-9]|$)`, "m"));
    near(windowX(450) - windowX(0), 4.5 * (windowX(100) - windowX(0)));
  });
});

describe("dimensionless groups", () => {
  it("the recorded runs are three sets that fall on one curve of the Reynolds number", () => {
    expect(PIPE_CASE).toMatch(/^steady\//); expect(PIPE_LINES).toHaveLength(3);
    const at = (id: number, re: number): number => PIPE_LINES[id]!.rows.reduce((a, b) => (Math.abs(b.Re - re) < Math.abs(a.Re - re) ? b : a)).f;
    const all = PIPE_LINES.flatMap((l) => l.rows).sort((a, b) => a.Re - b.Re);
    expect(all).toHaveLength(18);
    for (let i = 1; i < all.length; i++) expect(all[i]!.f).toBeLessThanOrEqual(all[i - 1]!.f * (1 + 1e-6));       // one falling curve
    //  the same Reynolds number at half the diameter: the same friction factor; the same velocity: another one
    const wide = PIPE_LINES[0]!, thin = PIPE_LINES.find((l) => l.D < wide.D)!;
    let met = 0; for (const r of wide.rows) for (const q of thin.rows) if (Math.abs(q.Re / r.Re - 1) < 1e-3) { near(q.f, r.f, 1e-3); expect(q.v).toBeGreaterThan(1.5 * r.v); met++; }
    expect(met).toBeGreaterThan(1); expect(at(0, wide.rows[0]!.Re)).toBe(wide.rows[0]!.f);
    whole(draw(CollapseFigure, {}), "collapse");
  });
  it("the drops in the solid and in the film stand as the Biot number", () => {
    for (const b of BIOTS) { const s = biotSplit(b); near(s.solid + s.film, 1); near(s.solid / s.film, b); }
    whole(draw(BiotFigure, {}), "biot-wall");
  });
});

describe("element potential", () => {
  const log = (f: string) => { const r = readNewtonLog(witnessOutput(`tutorials/${EP_WITNESS}`, f)); if (!r.ok) throw new Error(r.why); return r.read.records; };
  it("the atoms' prices of a molecule are its standard Gibbs energy plus the logarithm of its share", () => {
    const recs = log(EP_LOGS.shift), rows = priceRows(recs, routeEnd(recs, "leastSquaresSeed")!.iteration)!;
    expect(rows.length).toBeGreaterThanOrEqual(4);
    for (const r of rows) { near(r.mu, r.atoms.reduce((a, b) => a + b, 0)); expect(Math.abs(r.mu - (r.g + r.lnP + r.lnY)), r.species).toBeLessThan(1e-6); }
    expect(Math.abs(rows.reduce((s, r) => s + Math.exp(r.lnY), 0) - 1)).toBeLessThan(1e-6);
    whole(draw(PricesFigure, { rows, T_K: 800 }), "atom-prices");
  });
  it("the height between gas and graphite is the logarithm of the activity", () => {
    const recs = log(EP_LOGS.coking), p = carbonPrice(recs, routeEnd(recs, "leastSquaresSeed")!.iteration)!;
    expect(Math.abs(p.gas - p.graphite - p.lnA)).toBeLessThan(1e-4); expect(p.lnA).toBeGreaterThan(0);
    whole(draw(CarbonFigure, { p }), "carbon-price");
  });
});

describe("solvent screen", () => {
  const CASE = "tutorials/props/solvents/solvent04_screen_polystyrene";
  const t = () => readScreenCsv(witnessOutput(CASE, "solvent_screen.csv")), s = () => readHansenRecord(read(`${CASE}/constant/components/polystyrene.dat`))!;
  it("the ruler distance on the map is the engine's Ra", () => {
    for (const r of t().pure) { const q = mapPoint(r, s()); expect(Math.hypot(q.x, q.y), r.solvents[0]).toBeCloseTo(r.Ra, 3); }
    whole(draw(DistanceMapFigure, { rows: t().pure, solute: s(), name: "polystyrene", R0: s().R0 }), "distance-map");
  });
  it("the plane keeps the three distances: two parents and the blend", () => {
    const b = t().blend2[0]!, p = pureRow(t(), b.solvents[0]!)!, q = pureRow(t(), b.solvents[1]!)!, g = blendPlane(p, q, s(), b.phi[1]!), d = (v: { x: number; y: number }): number => Math.hypot(v.x, v.y);
    expect(d(g.a)).toBeCloseTo(p.Ra, 3); expect(d(g.b)).toBeCloseTo(q.Ra, 3); expect(d(g.m)).toBeCloseTo(b.Ra, 3);
    expect(g.foot).toBeLessThanOrEqual(d(g.m) + 1e-9);
    whole(draw(BlendPlaneFigure, { pair: b, parents: [p, q], solute: s(), name: "polystyrene", R0: s().R0 }), "blend-plane");
  });
});

describe("route screening", () => {
  it("the kilograms close and the euros leave the page's gross margin", () => {
    for (const rt of ROUTES) {
      const sh = shares(rt, PRICE_PLACEHOLDERS);
      near(sh.reduce((a, b) => a + b.kg, 0), 1 + coproductPerProduct(rt), 1e-4);
      const g = grossMargin(rt, PRICE_PLACEHOLDERS) as unknown as Record<string, number> | number, m = PRICE_PLACEHOLDERS[PRODUCT]! - sh.reduce((a, b) => a + b.eur, 0);
      expect((typeof g === "number" ? [g] : Object.values(g)).some((v) => Math.abs(v - m) < 1e-9)).toBe(true);
    }
    whole(draw(KilogramFigure, { price: PRICE_PLACEHOLDERS }), "per-kilogram");
  });
  it("draws two outlets", () => whole(draw(OutletFigure, { single: { methanol: 0.99999, CH4: 1e-5 }, all: { methanol: 1.8e-10, CH4: 0.499, CO2: 0.167, H2O: 0.332, H2: 0.002 } }), "two-outlets"));
});

describe("plant cost", () => {
  it("the chain ends at the fixed and the total capital of the engine's log", () => {
    //  SUM C_BM, SUM C_BM_base, FCI and TCI of the run recorded in plantCost.test.ts, EUR
    const c = chain({ sumCp: 5475090.5, sumCbm0: 15183795, sumCbm: 41160661, a: 1.18, b: 0.5, wc: 0.15 }), at = (id: string) => c.find((q) => q.id === id)!;
    near(at("fixed").to, 56161477, 1e-6); near(at("all").to, 64585699, 1e-6);
    for (let i = 1; i < c.length; i++) if (!c[i]!.total) near(c[i]!.from, c[i - 1]!.to);
    whole(draw(ChainFigure, { c: { sumCp: 5.48, sumCbm0: 15.18, sumCbm: 41.16, a: 1.18, b: 0.5, wc: 0.15 } }), "cost-chain");
  });
  it("the shares of each side add to one and a band widens where the factor is above the mean", () => {
    const items = [{ unit: "separator", cp: 0.0644, cbm: 13.677 }, { unit: "converter", cp: 0.0664, cbm: 11.381 }, { unit: "makeupComp", cp: 3.605, cbm: 9.734 }], r = shareRows(items);
    near(r[2]!.a1, 1); near(r[2]!.b1, 1);
    const mean = items.reduce((s, q) => s + q.cbm, 0) / items.reduce((s, q) => s + q.cp, 0);
    for (const q of r) expect(q.b1 - q.b0 > q.a1 - q.a0).toBe(q.f > mean);
    whole(draw(ModuleFigure, { items }), "module-shares");
  });
});

describe("product to investment", () => {
  const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_product_to_investment.json"), "utf-8"));
  const p = plant({ status: "done", log: FX.log, convergence: [], converged: FX.converged, kpis: FX.kpis, economics: FX.economics, componentMolarMass: FX.componentMolarMass,
    streams: Object.entries(FX.streams).map(([name, s]) => ({ name, role: name === "feed" ? "feed" : "product", ...(s as object) })) } as unknown as RunResult)!;
  it("the bands of kilograms close and those of euros leave the potential", () => {
    const html = draw(MassMoneyFigure, { p }), w = attr(html, "data-width"); whole(html, "mass-money");
    const [feed, product, other, revenue, raw] = w as [number, number, number, number, number];
    near(feed, BAND); near(product + other, feed, 1e-6); near(raw, BAND); near((revenue - raw) / BAND, potentialFromParts(p) / p.rawMaterials, 1e-6);
  });
  it("the enlarged scale is as many times the first as it says", () => {
    const l = levels(p); expect(l[0]!.id).toBe("raw"); whole(draw(LevelsFigure, { p }), "money-levels");
  });
});

describe("column case study", () => {
  it("the loops are the golden flows and ratios, and close at the condenser", () => {
    const c = circulation();
    near(c.vapour, overheadVapour()!); near(c.reflux / c.distillate, gold("sized", "kpi", "splitter", "R")!); near(c.sump, c.boilup + flowKmolH("bottoms")!);
    near(c.distillate + c.bottoms, c.feed, 1e-6);
    const html = draw(CirculationFigure, {}), w = attr(html, "data-width"); whole(html, "circulation");
    [c.vapour, c.reflux, c.distillate, c.feed, c.sump, c.boilup, c.bottoms].forEach((v, i) => near(w[i]!, v * FLOW_SCALE, 1e-3));
  });
  it("the marked stage is where the profile inside the column is steepest", () => {
    const d = changes(), b = steepest(true); expect(d).toHaveLength(PROFILE_T.length - 1);
    near(Math.max(...d.slice(1)), b.dT); near(d[b.stage - 1]!, b.dT); expect(Math.min(...d)).toBeGreaterThanOrEqual(0);
    whole(draw(SensorFigure, {}), "sensor-stage");
  });
});
