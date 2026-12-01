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

import { describe, expect, it } from "vitest";
import { flowsheetToGraph } from "../src/case/toGraph.js";
import type { UnitProfile } from "../src/adapters/SolverAdapter.js";
import { decanterOf, decanterRun, decanterNodeId } from "../src/case/decanterView.js";
import { withDecanterStage, groupProfileSeries, initiallyDrawn } from "../src/case/profileSeries.js";

const fs = {
  units: [
    { name: "col", type: "distillationColumn", in: ["feed"], outputs: ["aq", "bot"],
      operation: { nStages: 10, condenser: { type: "decanter", T: "298 K", reflux: "organic" } } },
    { name: "rec", type: "distillationColumn", in: ["aq"], outputs: ["d2", "b2"],
      operation: { nStages: 5, condenser: { type: "total" } } },
  ],
} as any;

describe("decanter child node", () => {
  it("is declared only by condenser type decanter", () => {
    const g = flowsheetToGraph(fs);
    expect(g.nodes.some((n) => n.id === decanterNodeId("col"))).toBe(true);
    expect(g.nodes.some((n) => n.id === decanterNodeId("rec"))).toBe(false);
    expect(decanterOf(fs.units[0])).toEqual({ reflux: "organic", T: "298 K" });
  });
  it("wires vapour up, organic reflux down, and the draw leaves the decanter", () => {
    const g = flowsheetToGraph(fs);
    const id = decanterNodeId("col");
    const vap = g.edges.find((e) => e.id === "e:decanter:col:vapour")!;
    const cond = "duty:col:condPart";
    expect([vap.source, vap.target, (vap.data as any).phase]).toEqual(["unit:col", cond, "vapour"]);
    const cnd = g.edges.find((e) => e.id === "e:decanter:col:condensate")!;
    expect([cnd.source, cnd.target]).toEqual([cond, id]);
    const ref = g.edges.find((e) => e.id === "e:decanter:col:reflux")!;
    expect([ref.source, ref.target, (ref.data as any).phase]).toEqual([id, "unit:col", "liquid"]);
    const draw = g.edges.find((e) => e.label === "aq")!;
    expect([draw.source, draw.sourceHandle]).toEqual([id, "aq"]);
    //  The drawn layer carries no phase override: its colour is the solver's phase of the stream.
    expect((draw.data as any)?.layerPhase).toBeUndefined();
    const duty = g.edges.find((e) => e.id === "e:duty:col:condenser")!;
    expect([duty.target, duty.targetHandle]).toEqual([cond, "duty"]);
    const reb = g.edges.find((e) => e.id === "e:duty:col:reboiler")!;
    expect(reb.target).toBe("duty:col:reboilerPart");
    const bot = g.edges.find((e) => e.label === "bot")!;
    expect(bot.source).toBe("unit:col");
  });
});

const kpis = {
  decanterT_K: 298.15, decanterCondensate_kmol_h: 10, decanterReflux_kmol_h: 8, decanterDraw_kmol_h: 2,
  decanterOrganicFraction: 0.8, decanterRefluxRatio: 4,
  decanterY1_benzene: 0.3, decanterY1_water: 0.7,
  decanterXorg_benzene: 0.9, decanterXorg_water: 0.1,
  decanterXaq_benzene: 0.01, decanterXaq_water: 0.99,
};
describe("decanter numbers and profile", () => {
  it("reads only what was published", () => {
    expect(decanterRun(undefined)).toBeNull();
    const r = decanterRun(kpis)!;
    expect(r.reflux).toBe(8);
    expect(r.organic.benzene).toBe(0.9);
    expect(r.returned).toEqual({});   // not published here: stays empty, never invented
  });
  it("adds stage 0 with both liquids and leaves a profile without a decanter alone", () => {
    const p: UnitProfile = { unit: "col", xAxis: "stage",
                columns: { stage: [1, 2], T: [350, 360], x_benzene: [0.5, 0.4], x_water: [0.5, 0.6],
                           y_benzene: [0.6, 0.5], y_water: [0.4, 0.5] } };
    expect(withDecanterStage(p, undefined)).toBe(p);
    const q = withDecanterStage(p, kpis);
    expect(q.columns["stage"]).toEqual([0, 1, 2]);
    expect(q.columns["T"]).toEqual([298.15, 350, 360]);
    expect(q.columns["x_benzene"]).toEqual([0.9, 0.5, 0.4]);       // liquid 1, organic
    expect(q.columns["xII_benzene"]![0]).toBe(0.01);                // liquid 2, aqueous
    expect(q.columns["xII_benzene"]!.slice(1).every(Number.isNaN)).toBe(true);
    expect(q.markers![0]).toEqual({ x: 0, label: "decanter" });
    const g = groupProfileSeries(q.columns, "stage").find((x) => x.id === "liquid")!;
    expect(g.keys).toContain("xII_water");
    expect(g.label("xII_water")).toBe("water (L2)");
    expect(initiallyDrawn(g, q.columns).has("xII_water")).toBe(true);
    expect(initiallyDrawn(g, q.columns).has("xI_water")).toBe(false);
  });
});

import { classifyPhase, phaseColors } from "../src/ui/plotting/palette.js";
describe("second liquid in the phase model", () => {
  it("one-liquid streams classify as before", () => {
    expect(classifyPhase({ F: 1, F_mass: 1, vf: 0 })).toBe("liquid");
    expect(classifyPhase({ F: 1, F_mass: 1, vf: 1 })).toBe("vapour");
    expect(classifyPhase({ F: 1, F_mass: 1, vf: 0.5 })).toBe("twoPhase");
    expect(classifyPhase({ F: 1, F_mass: 1 })).toBe("liquid");
  });
  it("reads a second liquid only from the published organicLiquid block (the C555 kinds)", () => {
    expect(classifyPhase({ F: 1, F_mass: 1, vf: 0, organicLiquid: { benzene: 0.4 } })).toBe("twoLiquid");
    expect(classifyPhase({ F: 1, F_mass: 1, vf: 0.5, organicLiquid: { benzene: 0.4 } })).toBe("threePhase");
    expect(classifyPhase({ F: 1, F_mass: 1, vf: 0.5 })).toBe("twoPhase");
  });
  it("has a colour for each in every scheme and ui, distinct from liquid and vapour", () => {
    for (const sc of ["default", "cvd-safe"] as const) for (const ui of ["light", "dark"] as const) {
      const c = phaseColors(sc, ui);
      expect(new Set([c.liquid, c.vapour, c.twoLiquid, c.threePhase]).size).toBe(4);
    }
  });
});
