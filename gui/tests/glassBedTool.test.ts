// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C705 A2: the glass bed, real mode.  Defects each test would have caught: a wall-layer count that
// disagrees with the geometry (a bed drawn denser or thinner than the true packing); instances drawn
// above the tier's cap (the frame budget gone) or a powder drawn grain by grain (a third of a pixel
// each); a gauge or analyser that shows a number other than the engine's (a second home for one
// quantity); a rotameter whose velocity drifted from the case; a WebGL2-less device shown a blank;
// a tool that claims origins it does not draw or a page not wired into the curriculum.
import { readFileSync } from "node:fs";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import {
  GLASS_BED_UNIT, GLASS_BED_LENGTH_M, PACKINGS, instantAt, readGlassBed, type PackingId,
} from "../src/case/glassBed.js";
import {
  GRAIN_LIMIT_MM, makeRng, packingDrawing, scatterWallLayer, skinDiscs, visibleWallCount, wallLayerCount,
} from "../src/ui/glassLab/instances.js";
import { MATERIAL_REGISTRY } from "../src/ui/glassLab/materials.js";
import { TIERS } from "../src/ui/glassLab/quality.js";
import { chooseView, probeWebGL2 } from "../src/ui/glassLab/webglProbe.js";
import {
  BED, DP_NOTE, FEED_AREA_M2, FEED_U_M_S, feedFlow_Lmin, bedDrawing, floatPosition, instrumentTexts, recorderCurve, stateFromRun,
} from "../src/ui/methods/glassBed3d/sceneParams.js";
import { InstrumentTable } from "../src/ui/methods/glassBed3d/GlassBed3D.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { GlassAdsorberTool, GlassBedReadings, GLASS_ADSORBER_THEORY_LABEL } from "../src/ui/methods/GlassAdsorberTool.js";
import { METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";

const fx = (id: string) => JSON.parse(readFileSync(new URL(`./fixtures/c705_${id}.json`, import.meta.url), "utf-8"));
const runOf = (id: PackingId) => {
  const f = fx(id);
  const res = { status: "done", log: "", convergence: [], streams: [], kpis: { [GLASS_BED_UNIT]: f.kpis }, trajectory: f.trajectory } as unknown as RunResult;
  return { f, res, run: readGlassBed(res, id) };
};
const CASE = new URL("../../tutorials/batch/adsorber/batch31_glass_bed_packings/", import.meta.url);

describe("wall layer of the packing", () => {
  it("counts pi D L / (0.866 d^2) over the bore, half facing the camera (design section 3)", () => {
    // hand: pi x 0.05 x 0.5 / (0.866 x (4e-3)^2) = 0.0785398 / 1.3856e-5 = 5668; half 2834
    expect(wallLayerCount(0.05, 0.5, 0.004)).toBe(5668);
    expect(visibleWallCount(0.05, 0.5, 0.004)).toBe(2834);
    expect(visibleWallCount(0.05, 0.5, 0.002)).toBe(11337);   // design: 11 300 (hand: 22 672 / 2, rounded up)
    expect(visibleWallCount(0.05, 0.5, 0.001)).toBeGreaterThan(44000);  // design: 45 000
    expect(visibleWallCount(0.05, 0.5, 0.00231)).toBeGreaterThan(8000);  // design: 8 500
    expect(visibleWallCount(0.05, 0.5, 0.00231)).toBeLessThan(9000);
  });
  it("the scatter has exactly n particles, on the camera-facing half, inside the bed", () => {
    const n = 2834;
    const pts = scatterWallLayer(makeRng(7), n, 0.5, 0.004);
    expect(pts.length).toBe(n);
    for (const p of pts) {
      expect(p.theta).toBeGreaterThan(-Math.PI / 2 - 1e-9);
      expect(p.theta).toBeLessThan(Math.PI / 2 + 1e-9);
      expect(p.y).toBeGreaterThan(-1e-9);
      expect(p.y).toBeLessThan(0.5 + 1e-9);
    }
    expect(scatterWallLayer(makeRng(7), n, 0.5, 0.004)).toEqual(pts);   // deterministic
  });
  it("the skin has one disc per cell", () => {
    expect(skinDiscs(makeRng(1), 16).length).toBe(256);
  });
});

describe("instances or skin", () => {
  it("tier caps are 12000, 6000, 3000", () => {
    expect([TIERS.high, TIERS.medium, TIERS.low].map((t) => t.packingInstances)).toEqual([12000, 6000, 3000]);
  });
  it("instances up to the cap, the skin above it", () => {
    expect(packingDrawing(12000, 12000, 2).kind).toBe("instances");
    expect(packingDrawing(12001, 12000, 2).kind).toBe("skin");
  });
  it("the powder is ALWAYS a skin, whatever the cap", () => {
    expect(packingDrawing(10, 1e9, GRAIN_LIMIT_MM - 0.01).kind).toBe("skin");
    const powder = PACKINGS.find((p) => p.id === "powder13X")!;
    for (const t of Object.values(TIERS)) {
      const d = bedDrawing(powder, t.packingInstances);
      expect(d.kind).toBe("skin");
      expect(d.reason).toContain("grains below the resolution of the picture");
    }
  });
  it("every preset on the high tier: 1 mm and powder are skins, 4 mm and 2 mm instances", () => {
    const kind = (id: PackingId) => bedDrawing(PACKINGS.find((p) => p.id === id)!, TIERS.high.packingInstances).kind;
    expect(kind("beads13X_4mm")).toBe("instances");
    expect(kind("beads13X_2mm")).toBe("instances");
    expect(kind("extrudates13X")).toBe("instances");
    expect(kind("beads13X_1mm")).toBe("skin");
    expect(kind("powder13X")).toBe("skin");
    expect(bedDrawing(PACKINGS.find((p) => p.id === "beads13X_2mm")!, TIERS.medium.packingInstances).kind).toBe("skin");
  });
  it("the skin is registered as non-transmissive: the one-layer rule holds", () => {
    expect(MATERIAL_REGISTRY.find((m) => m.name === "packingSkin")).toEqual({ name: "packingSkin", transmissive: false });
    expect(MATERIAL_REGISTRY.filter((m) => m.transmissive).map((m) => m.name)).toEqual(["liquid"]);
  });
});

describe("the instruments read the model, one home", () => {
  for (const id of ["beads13X_4mm", "beads13X_1mm", "powder13X", "granulesCarbon_2mm"] as PackingId[]) {
    it(`${id}: gauge, pressure displays and analyser equal the fixture`, () => {
      const { f, run } = runOf(id);
      const s = stateFromRun(run);
      const tx = instrumentTexts(s);
      expect(tx.dP).toBe(`${f.kpis.deltaP_first_to_out_Pa.toFixed(1)} Pa`);
      expect(tx.dPNote).toBe(DP_NOTE);
      expect(tx.dPNote).toContain("half a cell short");
      expect(tx.pIn).toBe(`${(f.kpis.P_first_cell_Pa / 1000).toFixed(3)} kPa`);
      expect(tx.pOut).toBe(`${(f.kpis.P_out_boundary_Pa / 1000).toFixed(3)} kPa`);
      const yLast = f.trajectory.vars[`${GLASS_BED_UNIT}.y_out_CO2`].at(-1) as number;
      expect(tx.analyser).toBe(`${(100 * yLast).toFixed(2)} % CO2`);
      // the same numbers as the readout the page prints
      expect(s.dP_Pa).toBe(run.readout.pressureDrop_Pa);
    });
  }
  it("a cursor reads the interpolated engine instant, the curve stops at it", () => {
    const { run } = runOf("beads13X_4mm");
    const t = run.readout.tBreakthrough_s;
    const s = stateFromRun(run, t);
    expect(s.yOut).toBe(instantAt(run, t).yOut);
    const curve = recorderCurve(run, t);
    expect(curve.at(-1)![0]).toBeLessThanOrEqual(t);
    expect(curve.length).toBeLessThan(run.instants.length);
  });
  it("the rotameter's velocity is the case's, and its float is clamped to the scale", () => {
    const dict = readFileSync(new URL("system/flowsheetDict", CASE), "utf-8");
    expect(Number(/\bu\s+([0-9.]+)\s+m\/s;/.exec(dict)![1])).toBe(FEED_U_M_S);
    expect(Number(/\barea\s+([0-9.]+)\s+m2;/.exec(dict)![1])).toBe(FEED_AREA_M2);
    expect(feedFlow_Lmin(FEED_U_M_S)).toBeCloseTo(5.89, 2);
    expect(instrumentTexts(stateFromRun(runOf("beads13X_4mm").run)).rotameter).toContain("5.89 L/min");
    expect(Number(/\bL\s+([0-9.]+)\s+m;/.exec(dict)![1])).toBe(BED.L);
    expect(BED.L).toBe(GLASS_BED_LENGTH_M);
    expect(floatPosition(-1)).toBe(0);
    expect(floatPosition(9)).toBe(1);
  });
});

describe("without WebGL2 the instruments are a table", () => {
  it("the probe fails -> fallback; the table carries the same strings", () => {
    expect(probeWebGL2(() => ({ getContext: () => null }))).toBe(false);
    expect(chooseView({ webgl2: false })).toBe("fallback");
    expect(probeWebGL2(() => { throw new Error("no canvas"); })).toBe(false);
    const { run } = runOf("beads13X_4mm");
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(InstrumentTable, { run })));
    const tx = instrumentTexts(stateFromRun(run));
    for (const s of [tx.dP, tx.pIn, tx.pOut, tx.analyser]) expect(html).toContain(s);
  });
});

describe("the page", () => {
  const draw = (r: RunResult | null, initial?: PackingId): string =>
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
      createElement(GlassAdsorberTool as FC<{ result?: RunResult | null; initial?: PackingId }>, { result: r, initial })))).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  it("prints the engine's breakthrough time and pressure drop (the readings table equals the readout)", () => {
    const { res, run } = runOf("beads13X_4mm");
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
      createElement(GlassBedReadings, { run, busy: false }))));
    expect(html).toContain(`${run.readout.tBreakthrough_s.toFixed(0)} s`);
    expect(html).toContain(`${run.readout.pressureDrop_Pa.toFixed(1)} Pa`);
    expect(html).toContain("teachingOnly");
    expect(draw(res)).toContain("The glass adsorption column");
  });
  it("a failed run is said, not blank", () => {
    expect(draw(null)).toContain("The bed did not run");
  });
  it("is a live tool of Adsorption, right after Bed, with its Theory link", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "glass-adsorber")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(GLASS_ADSORBER_THEORY_LABEL);
    expect(t.origins).toEqual(["engine", "page", "assumption"]);
    expect(familyOf("glass-adsorber")).toBeDefined();
    const steps = familyOf("glass-adsorber")!.steps.map((x) => x.tool);
    expect(steps[steps.indexOf("breakthrough") + 1]).toBe("glass-adsorber");
  });
  it("its Theory Guide section exists", () => {
    expect(readFileSync(new URL("../../docs/theoryGuide.tex", import.meta.url), "utf-8")).toContain(`\\label{${GLASS_ADSORBER_THEORY_LABEL}}`);
  });
});
