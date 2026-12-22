// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C1010: the glass heat pump's pure mapping.  Holds: every thermometer, dial,
 *  tint position, phase, zone share and arrow width equals a row of the
 *  recorded run (the shaft work, the duties, the stream rows) at the declared
 *  point and at seven named runs; the zones sum to the engine's duties; every
 *  row sits inside the drawing's scales (nothing clips, checked on the 32
 *  recorded corners too); the phase of each pipe follows the engine's vapour
 *  fraction; every label equals the chapter's own text; the banner names what
 *  is engine and what is drawing; the card sits BESIDE the scene.  The runs
 *  are recorded NATIVE runs of the cycle case at 1 kg/s.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { HeatPumpCycleTool, type HeatPumpRuns } from "../src/ui/methods/HeatPumpCycleTool.js";
import {
  COMPRESSOR, CONDENSER, EVAPORATOR, STATES, VALVE, condenserZones, energy, evaporatorSuperheatShare, g4, g5, kpi, liquidVolumeShare, state,
} from "../src/ui/methods/heatPumpCycleFacts.js";
import {
  HP_BANNER, HP_DRAW, HP_PIPES, HP_SCALES, arrowLabel, arrowWidth, badgeRows, scaleFor, beadCount, beadSpeed, condenserSlices, evaporatorSlices, gaugeAngle,
  instruments, isentropicMark, mistCount, organCard, pathPoint, phaseOf, sceneState, thermoFraction, tintOf, ORGANS,
} from "../src/ui/methods/experiments/heatPump3d/heatPumpScene.js";
import HeatPump3D from "../src/ui/methods/experiments/heatPump3d/HeatPump3D.js";
import { RAMP_STOPS, lightness, rampRgb } from "../src/ui/methods/experiments/sceneKit.js";
import { RECORDED_RUNS, CYCLE, DOME } from "./heatPumpFixtures.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const named = (id: string): { cycle: RunResult; props: RunResult } => RECORDED_RUNS.named[id] as { cycle: RunResult; props: RunResult };
const RUNS: { id: string; cycle: RunResult; dome: RunResult }[] = [
  { id: "declared", cycle: CYCLE, dome: DOME },
  ...Object.keys(RECORDED_RUNS.named).map((id) => ({ id, cycle: named(id).cycle, dome: named(id).props })),
];
const scene = (r: { cycle: RunResult; dome: RunResult }) => sceneState(r.cycle, r.dome)!;

describe("the scene state is the run's", () => {
  it("every run maps (state is not null) and carries nine runs", () => {
    expect(RUNS.length).toBeGreaterThanOrEqual(9);
    for (const r of RUNS) expect(sceneState(r.cycle, r.dome), r.id).not.toBeNull();
  });
  it("each thermometer, dial and label is a stream row of the run", () => {
    for (const r of RUNS) {
      const s = scene(r), ins = instruments(s);
      STATES.forEach((st, i) => {
        const row = state(r.cycle, st.stream), it = ins[i]!;
        expect(it.value, r.id).toBe(row.T);
        expect(s[`T${st.n}`]).toBe(row.T); expect(s[`P${st.n}`]).toBe(row.P); expect(s[`vf${st.n}`]).toBe(row.vf);
        expect(HP_SCALES.T.lo + it.fraction * (HP_SCALES.T.hi - HP_SCALES.T.lo)).toBeCloseTo(row.T!, 9);
        expect(it.label).toBe(`${g5(row.T)} K`);
      });
      expect(ins[4]!.value * 1e5).toBeCloseTo(state(r.cycle, "vapourLP").P!, 4);
      expect(ins[5]!.value * 1e5).toBeCloseTo(state(r.cycle, "vapourHP").P!, 4);
      expect(ins[4]!.label).toBe(`${g5(state(r.cycle, "vapourLP").P! / 1e5)} bar`);
      expect(isentropicMark(s).fraction).toBeCloseTo(thermoFraction(kpi(r.cycle, COMPRESSOR.unit, "T_out_isen")!), 12);
      //  the isentropic ghost sits BELOW the real discharge (the loss of efficiency), except at eta 1 where the two meet
      expect(s.Tis!).toBeLessThanOrEqual(s.T4! + 1e-6);
    }
  });
  it("the tint range and the position of every temperature come from the four states", () => {
    for (const r of RUNS) {
      const s = scene(r);
      expect(s.tLo).toBe(Math.min(s.T1!, s.T2!, s.T3!, s.T4!));
      expect(s.tHi).toBe(Math.max(s.T1!, s.T2!, s.T3!, s.T4!, s.Tis!));
      expect(tintOf(s, s.tLo!)).toBe(0); expect(tintOf(s, s.tHi!)).toBe(1);
      expect(s.Tse).toBe(s.T2); expect(s.Tsc!).toBeGreaterThanOrEqual(s.T1! - 1e-6);
    }
  });
  it("the arrows are the engine's duties and work on ONE width scale (the first law: the wide arrow out is the two in)", () => {
    for (const r of RUNS) {
      const s = scene(r), e = energy(r.cycle);
      expect(s.W).toBe(e.W); expect(s.Qe).toBe(e.Qe); expect(s.Qc).toBe(-e.Qc!);
      expect(Math.max(s.aW!, s.aQe!, s.aQc!)).toBe(1);
      expect(s.aW! * 1 + s.aQe!).toBeCloseTo(s.aQc!, 6);
      expect(arrowWidth(1)).toBe(HP_DRAW.arrowMax);
      expect(arrowLabel("W", s)).toBe(`shaft work ${g4(e.W)} kW`);
    }
  });
});

describe("the phase reads right in every glass section", () => {
  it("the pipes: liquid after the condenser, mist after the valve, vapour on both sides of the compressor", () => {
    for (const r of RUNS) {
      const s = scene(r);
      expect([1, 2, 3, 4].map((n) => phaseOf(s[`vf${n}`]!)), r.id).toEqual(["liquid", "two-phase", "vapour", "vapour"]);
      expect(mistCount(s.vf2!)).toBe(Math.round(s.vf2! * HP_DRAW.mistMax));
      expect(mistCount(s.vf2!)).toBeGreaterThan(0);
      expect(beadCount(0)).toBeGreaterThan(beadCount(1)); expect(beadSpeed(0)).toBeLessThan(beadSpeed(1));
    }
  });
  it("the mist density is the engine's vapour fraction after the valve (both routes the same row)", () => {
    for (const r of RUNS) {
      const s = scene(r);
      expect(s.vf2).toBe(kpi(r.cycle, VALVE.unit, "vf"));
      expect(s.vfIn).toBe(kpi(r.cycle, EVAPORATOR.unit, "vf_in"));
      expect(s.vfIn).toBeCloseTo(s.vf2!, 9);
    }
  });
  it("the evaporator thins from the valve's vapour fraction to dry vapour; superheat adds a dry stretch that warms to the outlet", () => {
    for (const r of RUNS) {
      const s = scene(r), sl = evaporatorSlices(s);
      expect(sl.length).toBe(HP_DRAW.slices);
      for (let j = 1; j < sl.length; j++) expect(sl[j]!.liq).toBeLessThanOrEqual(sl[j - 1]!.liq + 1e-12);
      if (s.eSup! >= 0.5 / HP_DRAW.slices) expect(sl[sl.length - 1]!.liq).toBe(0);
      expect(sl[sl.length - 1]!.T).toBeLessThanOrEqual(s.T3! + 1e-9);
      expect(sl[0]!.liq).toBeCloseTo(1 - s.vfIn! - (1 - s.vfIn!) * (0.5 / HP_DRAW.slices) / (1 - s.eSup!), 9);
      expect(s.eSup).toBe(evaporatorSuperheatShare(r.cycle));
    }
    expect(scene(RUNS.find((r) => r.id === "superheated")!).eSup!).toBeGreaterThan(0.001);
    expect(scene(RUNS.find((r) => r.id === "declared")!).eSup).toBe(0);
  });
  it("the condenser zones follow the duties: dry, latent, flooded; they sum to 1 and the flooded zone appears only with subcooling", () => {
    for (const r of RUNS) {
      const s = scene(r), z = condenserZones(r.cycle, r.dome)!;
      expect(s.zDry! + s.zLat! + s.zSub!).toBeCloseTo(1, 10);
      //  the page's split is held to the engine's sensible duty, and the engine's latent and total
      expect(z.desup + z.sub).toBeCloseTo(-kpi(r.cycle, CONDENSER.unit, "Q_sensible_kW")!, 6);
      expect(z.latent).toBe(-kpi(r.cycle, CONDENSER.unit, "Q_latent_kW")!);
      expect(z.total).toBeCloseTo(z.desup + z.latent + z.sub, 4);
      expect(z.desup).toBeGreaterThanOrEqual(-1e-6); expect(z.sub).toBeGreaterThanOrEqual(0);
      const sl = condenserSlices(s);
      expect(sl[0]!.liq).toBeGreaterThanOrEqual(sl[sl.length - 1]!.liq);
      expect(sl[sl.length - 1]!.liq).toBe(0);
      const subcooled = kpi(r.cycle, CONDENSER.unit, "Tsat")! - kpi(r.cycle, CONDENSER.unit, "T_out")! > 1e-3;
      expect(s.zSub! > 0, r.id).toBe(subcooled);
    }
  });
  it("the subcooled split is independent evidence: the dry zone of the subcooled run equals the whole sensible duty of the saturated run", () => {
    const a = condenserZones(CYCLE, DOME)!, b = condenserZones(named("subcooled").cycle, named("subcooled").props)!;
    expect(b.sub).toBeGreaterThan(1);
    expect(Math.abs(b.desup - a.desup) / a.desup).toBeLessThan(1e-4);
    expect(b.latent).toBeCloseTo(a.latent, 3);
  });
  it("the liquid's share of the volume after the valve is the valve's own relation (page quotient of its rows)", () => {
    const v = liquidVolumeShare(CYCLE)!;
    expect(v).toBeCloseTo((1 - kpi(CYCLE, VALVE.unit, "x_mass_out")!) * kpi(CYCLE, VALVE.unit, "rho_out")! / kpi(CYCLE, VALVE.unit, "rho_L_out")!, 14);
    expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(0.05);
  });
});

describe("nothing clips and the geometry is whole", () => {
  it("every temperature and pressure of every run, and of the 32 recorded corners, is inside the drawing's scales", () => {
    for (const r of RUNS) {
      const s = scene(r);
      for (let n = 1; n <= 4; n++) { expect(s[`T${n}`]!).toBeGreaterThanOrEqual(HP_SCALES.T.lo); expect(s[`T${n}`]!).toBeLessThanOrEqual(HP_SCALES.T.hi); }
      expect(s.Plow! / 1e5).toBeLessThan(HP_SCALES.pLow); expect(s.Phigh! / 1e5).toBeLessThan(HP_SCALES.pHigh);
    }
    const fx = JSON.parse(readFileSync(join(HERE, "fixtures", "c776_heatpump_corners.json"), "utf-8")) as { corners: { pressuresBar: [string, string]; compact: { Tout: number } | null }[] };
    expect(fx.corners.length).toBe(32);
    for (const c of fx.corners) {
      expect(Number(c.pressuresBar[0])).toBeLessThan(HP_SCALES.pLow); expect(Number(c.pressuresBar[1])).toBeLessThan(HP_SCALES.pHigh);
      if (c.compact) expect(c.compact.Tout).toBeLessThanOrEqual(HP_SCALES.T.hi);
    }
  });
  it("the dial needle sweeps the arc and the pipes meet the organs", () => {
    expect(gaugeAngle(0, 8)).toBeLessThan(gaugeAngle(4, 8)); expect(gaugeAngle(99, 8)).toBe(gaugeAngle(8, 8));
    const ends = (n: 1 | 2 | 3 | 4) => [HP_PIPES[n][0]!, HP_PIPES[n][HP_PIPES[n].length - 1]!];
    const near = (a: readonly [number, number], b: readonly [number, number], tol: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
    const { evap, cond, valve, comp } = HP_DRAW;
    expect(near(ends(1)[0]!, [cond.x - cond.len / 2, cond.y], 1e-9)).toBe(true);      //  condenser outlet, left end
    expect(near(ends(4)[1]!, [cond.x + cond.len / 2, cond.y], 1e-9)).toBe(true);      //  condenser inlet, right end
    expect(near(ends(2)[1]!, [evap.x - evap.len / 2, evap.y], 1e-9)).toBe(true);      //  evaporator inlet, left end
    expect(near(ends(3)[0]!, [evap.x + evap.len / 2, evap.y], 1e-9)).toBe(true);      //  evaporator outlet, right end
    expect(Math.abs(ends(1)[1]![1] - valve.y)).toBeLessThan(0.07); expect(Math.abs(ends(2)[0]![1] - valve.y)).toBeLessThan(0.07);
    expect(Math.abs(ends(3)[1]![1] - (comp.y - comp.r))).toBeLessThan(0.02); expect(Math.abs(ends(4)[0]![1] - (comp.y + comp.r))).toBeLessThan(0.02);
    expect(pathPoint(HP_PIPES[1], 0)).toEqual(HP_PIPES[1][0]); expect(pathPoint(HP_PIPES[1], 1)).toEqual(HP_PIPES[1][2]);
  });
  it("the tint ramp rises in lightness at every stop", () => {
    for (let i = 1; i < RAMP_STOPS.length; i++) expect(lightness(RAMP_STOPS[i]!)).toBeGreaterThan(lightness(RAMP_STOPS[i - 1]!));
    expect(rampRgb(0)).toEqual([...RAMP_STOPS[0]!]);
  });
});

describe("one quantity, one value; engine and drawing are named", () => {
  it("every label and card row is the chapter's text for the same run", () => {
    const runs = RECORDED_RUNS;
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(HeatPumpCycleTool as FC<{ runs?: HeatPumpRuns }>, { runs })));
    const s = scene({ cycle: CYCLE, dome: DOME }), esc = (t: string) => t.replace(/&/g, "&amp;");
    for (const i of instruments(s).slice(0, 4)) expect(html, i.label).toContain(esc(i.label.replace(" K", "")));
    const text = (rows: { value: string }[]) => rows.map((r) => r.value).join(" | ");
    const cop = badgeRows(CYCLE);
    expect(cop[0]!.value).toContain(g4(energy(CYCLE).Qe! / energy(CYCLE).W!));
    expect(cop[0]!.origin).toBe("page");
    for (const o of ORGANS) {
      const rows = organCard(CYCLE, DOME, o);
      expect(rows.length, o).toBeGreaterThanOrEqual(5);
      for (const r of rows) expect(["engine", "page"]).toContain(r.origin);
      expect(text(rows)).not.toContain("undefined");
    }
    expect(organCard(CYCLE, DOME, "compressor").find((r) => r.label === "shaft work")!.value).toBe(`${g4(energy(CYCLE).W)} kW`);
    expect(organCard(CYCLE, DOME, "valve").find((r) => r.label.startsWith("liquid share"))!.origin).toBe("page");
    expect(organCard(CYCLE, DOME, "condenser").find((r) => r.label.startsWith("desuperheating"))!.origin).toBe("page");
    expect(organCard(CYCLE, DOME, "evaporator").find((r) => r.label === "duty")!.value).toBe(`${g4(energy(CYCLE).Qe)} kW`);
  });
  it("the banner says what the engine computed and what is a drawing; the colour bar carries the run's tint range", () => {
    expect(HP_BANNER).toMatch(/computed by the engine/);
    expect(HP_BANNER).toMatch(/are a drawing, not to scale/);
    for (const w of ["tint", "phase", "vapour fraction", "duties", "pipes", "compressor's mechanism", "beads", "1 kg/s"]) expect(HP_BANNER).toContain(w);
    const s = scene({ cycle: CYCLE, dome: DOME }), b = scaleFor(s);
    expect(HP_BANNER.split(/\.\s+/).length).toBe(2);
    expect([b.lo, b.hi]).toEqual([`${Number(s.tLo!.toPrecision(4))} K`, `${Number(s.tHi!.toPrecision(4))} K`]);
    expect(JSON.stringify(Object.values(HP_SCALES))).toBeTruthy();
  });
  it("the card is a sibling BESIDE the scene; no WebGL2 gives the consumer's fallback", () => {
    const s = scene({ cycle: CYCLE, dome: DOME });
    const html = renderToString(createElement(MantineProvider, null, createElement(HeatPump3D, { state: s, card: organCard(CYCLE, DOME, "compressor"), title: "Compressor", fallback: createElement("span", { "data-fb": "" }, "FALLBACK") })));
    const sceneStart = html.indexOf('data-testid="hp-scene"'), cardAt = html.indexOf('data-testid="hp-card"');
    expect(sceneStart).toBeGreaterThan(0); expect(cardAt).toBeGreaterThan(sceneStart);
    //  the card is not inside the scene's element: the scene's div closes before the card opens
    const between = html.slice(sceneStart, cardAt);
    expect((between.match(/<div/g) ?? []).length).toBeLessThanOrEqual((between.match(/<\/div>/g) ?? []).length);
    expect(html).toContain("same run as a drawing");
  });
});

describe("schematic view keeps the instruments, arrows and pipes (2026-12-21)", () => {
  it("makeParts({overlay}) marks every mesh it adds transparent at a render order after the schematic backdrop (-1)", async () => {
    const THREE = await import("three");
    const { makeParts, OVERLAY_ORDER } = await import("../src/ui/methods/experiments/glass3dParts.js");
    const scene = new THREE.Scene();
    const kit = { THREE, scene } as never;
    const P = makeParts(kit, { overlay: true });
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff0000 })));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x00ff00 })));
    P.addOpaque(g);
    P.addOpaque(P.mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
    const meshes: import("three").Mesh[] = [];
    scene.traverse((o) => { if ((o as import("three").Mesh).isMesh) meshes.push(o as import("three").Mesh); });
    expect(meshes.length).toBe(3);
    for (const m of meshes) { expect(m.renderOrder).toBeGreaterThanOrEqual(OVERLAY_ORDER); expect((m.material as import("three").Material).transparent).toBe(true); }
    expect(OVERLAY_ORDER).toBeGreaterThan(-1);
    //  without the option a plain opaque part stays opaque (other scenes are unchanged)
    const scene2 = new THREE.Scene(), P2 = makeParts({ THREE, scene: scene2 } as never);
    P2.addOpaque(P2.mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
    scene2.traverse((o) => { const m = o as import("three").Mesh; if (m.isMesh) expect((m.material as import("three").Material).transparent).toBe(false); });
  });
  it("the heat-pump scene adds every non-glass object through the parts kit (no direct scene.add) and gives the pipes a schematic twin", () => {
    const src = readFileSync(join(HERE, "../src/ui/methods/experiments/heatPump3d/HeatPump3D.tsx"), "utf8");
    expect(src).toContain("makeParts(wrapped, { overlay: true })");
    expect(src).not.toMatch(/kit\.scene\.add\(/);
    expect(src).toMatch(/kit\.schematicTwin\(sk/);
  });
});
