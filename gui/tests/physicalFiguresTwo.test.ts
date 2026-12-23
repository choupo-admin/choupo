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
  physicalFiguresTwo -- the second batch of physical figures (BACKLOG C1030):
  breakthrough, sour-water, claus-gibbs, packing-correlations,
  column-exergy-heat-pump, drying-balance and ionic-solutions.

  WHAT IS HELD: the recorded runs the figures are drawn from are the goldens of the
  same cases; a number written in a figure is the number of its chapter; and what a
  caption calls to scale is to scale in the pixels drawn.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { BED_X, BedFrontsFigure, zoneAt, type BedFronts } from "../src/ui/methods/breakthroughFigures.js";
import { ElementalSulfurFigure, SulfurAtomsFigure, elementalShare, sulfurParts } from "../src/ui/methods/clausGibbsFigures.js";
import { DryerFlowsFigure, HeatPerWaterFigure, dryerFlows } from "../src/ui/methods/dryingBalanceFigures.js";
import { contactRoute, convectiveFacts, heaterDuty } from "../src/ui/methods/dryingBalanceFacts.js";
import { FULL, IonCloudFigure, SpeciesScaleFigure } from "../src/ui/methods/ionicSolutionsFigures.js";
import { solution } from "../src/ui/methods/ionicSolutionsFacts.js";
import { ExergyBarsFigure, EXERGY_SCALE, HeatPumpLoopFigure, LOOP_SCALE } from "../src/ui/methods/notVillainFigures.js";
import { NV_TABLE, coilKW, exergyBoughtKW, steamExergyKW, subcoolerKW, trimKW, workKW } from "../src/ui/methods/notVillainFacts.js";
import { CHANNEL, LoadingAndFloodFigure } from "../src/ui/methods/packingCorrelationsFigures.js";
import { FLOOD_CRITERION, hydraulicStates } from "../src/ui/methods/packingCorrelationsFacts.js";
import { StripperChargesFigure, gasFlow, stageCharges } from "../src/ui/methods/sourWaterFigures.js";

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = join(HERE, "..", "..");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c1030_figures_two.json"), "utf-8"));
const ION = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_ionic_solutions.json"), "utf-8"));
const golden = (dir: string): Map<string, number> => new Map(readFileSync(join(REPO, "tutorials", dir, "expected"), "utf-8").split("\n")
  .map((l) => l.split(/\s+/)).filter((p) => p.length > 3 && !p[0]!.startsWith("#")).map((p) => [`${p[1]} ${p[2]}`, Number(p[3])]));
const draw = (el: JSX.Element): string => renderToStaticMarkup(createElement(MantineProvider, null, el));
/** One attribute of the first tag that carries `mark`. */
const attr = (html: string, mark: string, name: string): number => {
  const tag = html.match(new RegExp(`<[^>]*${mark}[^>]*>`))?.[0] ?? "";
  return Number(tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]);
};
const count = (html: string, what: string): number => html.split(what).length - 1;

describe("the bed over its breakthrough curve", () => {
  const k = FX.breakthrough.kpis, g = golden("batch/adsorber/batch13_breakthrough_co2"), L = 0.5, uSh = 0.05 / k.retention_factor_CO2;
  const b: BedFronts = { L, uSh, t5: k.t_breakthrough_5pct_CO2, t50: k.t_50_CO2, t95: k.t_breakthrough_95pct_CO2, tSt: k.t_stoichiometric_CO2,
    lub: L * (1 - k.t_breakthrough_5pct_CO2 / k.t_stoichiometric_CO2), tEnd: 4200, curve: FX.breakthrough.curve };
  const html = draw(createElement(BedFrontsFigure, { b }));
  it("reads the golden times", () => { for (const [n, v] of Object.entries(k)) expect(v as number).toBeCloseTo(g.get(`bed ${n}`)!, 4); });
  it("the zone reaches the outlet at breakthrough and has left it at exhaustion", () => {
    expect(zoneAt(b, b.t5).lead).toBeCloseTo(L, 12); expect(zoneAt(b, b.t95).trail).toBeCloseTo(L, 12);
    const half = zoneAt(b, b.t5 / 2);
    expect(half.lead - half.trail).toBeCloseTo(uSh * (b.t95 - b.t5), 12);
  });
  it("the ideal front at breakthrough stands one LUB before the outlet, and the zone is drawn to scale", () => {
    expect(uSh * b.t5).toBeCloseTo(L - b.lub, 9);
    const q = zoneAt(b, b.t5 / 2);
    expect(attr(html, 'data-part="zone"', "width")).toBeCloseTo(((q.lead - q.trail) / L) * (BED_X.right - BED_X.left), 6);
    expect(html).toContain((100 * b.lub).toFixed(2)); expect(html).toContain("2934 s, breakthrough");
  });
});

describe("the stripper and the charge of its stages", () => {
  const g = golden("steady/distillation/stripper02_sour_water_h2s"), st = (n: string) => FX.sourWater.streams.find((s: { name: string }) => s.name === n);
  const p = FX.sourWater.profile, [feed, d, b] = [st("feed"), st("distillate"), st("bottoms")];
  const html = draw(createElement(StripperChargesFigure, { prof: p, feed, distillate: d, bottoms: b }));
  it("the three flows of each gas balance and are the golden ones", () => {
    for (const c of ["NH3", "CO2", "H2S"]) expect(gasFlow(d, c) + gasFlow(b, c)).toBeCloseTo(gasFlow(feed, c), 6);
    expect(gasFlow(b, "NH3")).toBeCloseTo(3600 * g.get("bottoms F")! * g.get("tower x_B_NH3")!, 6);
    expect(gasFlow(d, "H2S")).toBe(0);
  });
  it("the two sides are equal on every stage, to the minor ions the drawing leaves out", () => {
    expect(count(html, "data-stage=")).toBe(8);
    for (let j = 0; j < 8; j++) { const q = stageCharges(p, j); expect(Math.abs(q.ammonium - q.carbonate - q.bisulfide)).toBeLessThan(2e-4); }
  });
  it("bars are to scale", () => {
    const q = stageCharges(p, 0);
    expect(attr(html, 'data-ion="ammonium"', "width") / attr(html, 'data-ion="carbonate"', "width")).toBeCloseTo(q.ammonium / q.carbonate, 6);
    expect(attr(html, 'data-gas="NH3"', "width") / attr(html, 'data-gas="CO2"', "width")).toBeCloseTo(gasFlow(feed, "NH3") / gasFlow(feed, "CO2"), 6);
  });
});

describe("the sulfur atoms of the Claus thermal stage", () => {
  const g = golden("steady/gibbs/claus01_thermal_stage");
  const unit = (u: "furnace" | "boiler") => { const k = FX.claus.units[u] as Record<string, number>; return { T: k.T!, y: Object.fromEntries(Object.entries(k).filter(([n]) => n.startsWith("y_")).map(([n, v]) => [n.slice(2), v])) }; };
  const f = unit("furnace"), b = unit("boiler"), acid = { T: FX.claus.acidGas.T, y: FX.claus.acidGas.composition };
  it("reads the golden mole fractions, and the parts add up to the atoms", () => {
    for (const [v, row] of [[f.y.S2!, "furnace y_S2"], [b.y.S8!, "boiler y_S8"]] as const) expect(Math.abs(v / g.get(row)! - 1)).toBeLessThan(1e-4);   // the band of the golden
    for (const y of [acid.y, f.y, b.y]) { const p = sulfurParts(y); expect(p.H2S + p.SO2 + p.small + p.S8 + p.rest).toBeCloseTo(1, 12); }
    expect(sulfurParts(acid.y).H2S).toBe(1);
  });
  it("prints the shares it draws, to scale", () => {
    const html = draw(createElement(SulfurAtomsFigure, { acid, furnace: f, boiler: b }));
    expect(html).toContain(`${(100 * elementalShare(f.y)).toFixed(1)} %`); expect(html).toContain(`${(100 * elementalShare(b.y)).toFixed(1)} %`);
    expect(attr(html, 'data-part="small"', "width") / attr(html, 'data-part="H2S"', "width")).toBeCloseTo(sulfurParts(f.y).small, 6);
  });
  it("the plot marks the boiler set and the furnace", () => {
    const html = draw(createElement(ElementalSulfurFigure, { sweep: [{ T: 500, y: b.y }, b, { T: 700, y: f.y }], furnace: f, set: 600 }));
    expect(html).toContain("boiler, 86."); expect(count(html, "data-point=")).toBe(4);
  });
});

describe("loading and flood of the measured packing", () => {
  const s = hydraulicStates(), html = draw(createElement(LoadingAndFloodFigure));
  it("the three states are points of the laboratory's file", () => {
    const file = readFileSync(join(REPO, "tutorials/props/transport/packingHydraulics01_wang2015/constant/wang2015_appendixC.dat"), "utf-8").split("\n").map((l) => l.split(/\s+/));
    for (const p of [s.below, s.loading, s.flood]) expect(file.some((w) => w[1] === "MP250Y" && Number(w[4]) === p.L && Number(w[5]) === p.F && Number(w[9]) === p.dPdz && Number(w[10]) === p.holdup)).toBe(true);
    expect(readFileSync(join(REPO, "tutorials/props/transport/packingHydraulics01_wang2015/system/propsDict"), "utf-8")).toContain(`floodCriterion ${FLOOD_CRITERION};`);
  });
  it("holdup is flat below loading and rises to flood; only the last point is above the criterion", () => {
    expect(s.below.holdup).toBe(s.plateau); expect(s.loading.holdup).toBeGreaterThan(s.plateau); expect(s.flood.holdup).toBeGreaterThan(s.loading.holdup);
    expect(s.loading.dPdz).toBeLessThan(FLOOD_CRITERION); expect(s.flood.dPdz).toBeGreaterThan(FLOOD_CRITERION);
  });
  it("the two films take the holdup of the channel", () => { expect((2 * attr(html, 'data-channel="c"', "data-film")) / CHANNEL).toBeCloseTo(s.flood.holdup, 9); });
});

describe("the heat pump and the exergy", () => {
  const loop = draw(createElement(HeatPumpLoopFigure)), bars = draw(createElement(ExergyBarsFigure));
  it("the arrows are as wide as their kilowatts", () => {
    for (const [n, v] of [["work", workKW()], ["coil", coilKW()], ["steam", trimKW()], ["subcooler", subcoolerKW()]] as const) {
      expect(attr(loop, `data-flow="${n}"`, "data-width")).toBeCloseTo(v * LOOP_SCALE, 9); expect(loop).toContain(`${v.toFixed(0)} kW`);
    }
  });
  it("the parts of the exergy bought add up to the chapter's totals, before and after", () => {
    const [b, a] = steamExergyKW(), [Eb, Ea] = exergyBoughtKW();
    expect(b!.drop + b!.reaches).toBeCloseTo(Eb, 9); expect(a!.drop + a!.reaches + workKW()).toBeCloseTo(Ea, 9);
    expect(b!.reaches).toBeGreaterThan(0); expect(a!.reaches).toBeGreaterThan(0);
    expect(attr(bars, 'data-exergy="column"', "width")).toBeCloseTo(NV_TABLE.readme.destroyed_kW.column * EXERGY_SCALE, 9);
    expect(attr(bars, 'data-exergy="after-work"', "x")).toBeCloseTo(12 + (a!.drop + a!.reaches) * EXERGY_SCALE, 9);
  });
});

describe("the flows and the heat of the dryer", () => {
  const f = convectiveFacts(FX.dryer as unknown as RunResult), q = dryerFlows(f)!;
  it("the water that leaves the solid is the water the air takes", () => {
    expect(q.waterIn - q.waterOut).toBeCloseTo(f.waterRemoved!, 5);
    expect(q.vaporOut - q.vaporIn).toBeCloseTo(f.waterRemoved!, 4);
    expect(f.waterRemoved).toBeCloseTo(golden("steady/drying/solidDryer01_sugar").get("solidDryer water_removed")!, 8);
  });
  it("the bands are to one scale", () => {
    const html = draw(createElement(DryerFlowsFigure, { f }));
    expect(attr(html, 'data-band="air"', "height") / attr(html, 'data-band="solid"', "height")).toBeCloseTo(q.air / q.solid, 6);
    expect(attr(html, 'data-band="vapor-out"', "height") / attr(html, 'data-band="air"', "height")).toBeCloseTo(f.gasOut.Y!, 9);
  });
  it("the heat bars are the two figures of the chapter", () => {
    const html = draw(createElement(HeatPerWaterFigure, { f })), h = heaterDuty(f)!, c = contactRoute(f)!;
    expect((attr(html, 'data-heat="latent"', "width") + attr(html, 'data-heat="sensible"', "width")) / attr(html, 'data-heat="heater"', "width")).toBeCloseTo(c.perKg / h.perKg, 6);
    expect(html).toContain(String(Number(h.perKg.toPrecision(4)))); expect(html).toContain(String(Number(c.perKg.toPrecision(4))));
  });
});

describe("the ions of the salt solution", () => {
  const s = solution({ operationResults: ION.nacl.operationResults } as unknown as RunResult)!;
  it("the axis is logarithmic and carries the five species", () => {
    const html = draw(createElement(SpeciesScaleFigure, { s }));
    expect(count(html, "data-species=")).toBe(5);
    const cx = (id: string): number => Number(html.slice(html.indexOf(`data-species="${id}"`)).match(/ cx="([^"]*)"/)![1]);
    expect((cx("Na") - cx("H")) / (cx("H") - cx("HClaq"))).toBeCloseTo(Math.log10(s.m.Na / s.m.H) / Math.log10(s.m.H / s.m.HClaq), 6);
  });
  it("the bar of the ion with its cloud is its activity coefficient", () => {
    const html = draw(createElement(IonCloudFigure, { s }));
    expect(attr(html, 'data-bar="cloud"', "width") / FULL).toBeCloseTo(s.gamma.Na, 9); expect(attr(html, 'data-bar="ideal"', "width")).toBe(FULL);
  });
});
