// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C1010: the glass machine of cold-from-heat on water, and the volume of vapour beside ammonia's.  Defects each would have
// caught: a scene mounted on a row that lacks a number the scene reads (it threw on the first mount: `rho_out` was not
// recorded), a dial in bar under vacuum (every needle at zero), a knob that stops between two recorded states, two pipes drawn
// at two scales, a card number that is not the picture's, a prediction whose answer is typed.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";
import { VaporDrawing, VaporVolumes, ColdWaterMachine } from "../src/ui/methods/ColdWaterGlass.js";
import {
  COLD_GRIPS, COLD_KW, CONDENSING, DECLARED, EVAPORATING, SPEED, compare, handLines, lengthText, nearest, nearestOrder, recordedRun, suction, vaporState,
  volumePrediction, volumeText, type ColdKnobs, type Fluid,
} from "../src/ui/methods/coldWaterGlassFacts.js";
import { HP_DIALS, HP_SCALES, instruments, organCard, sceneState, ORGANS } from "../src/ui/methods/experiments/heatPump3d/heatPumpScene.js";
import { energy, kpi, loopSum, state, STATES } from "../src/ui/methods/heatPumpCycleFacts.js";
import { snap } from "../src/ui/glassLab/grips.js";
import { WATER_CASE, golden } from "./heatPumpFixtures.js";

const PAIRS: ColdKnobs[] = EVAPORATING.flatMap((evapT) => CONDENSING.map((condT) => ({ evapT, condT })));
const html = (node: JSX.Element): string => renderToString(createElement(MantineProvider, null, node)).replace(/<!-- -->/g, "");
const words = (x: string): string => x.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("the recorded states", () => {
  it("sixteen pairs on two fluids; the loop closes and the scene has every number it draws", () => {
    expect(PAIRS).toHaveLength(16);
    for (const k of PAIRS) for (const f of ["water", "ammonia"] as Fluid[]) {
      const r = recordedRun(f, k), e = energy(r);
      expect(Math.abs(loopSum(e)!) / Math.abs(e.Qc!), `${f} ${k.evapT}/${k.condT}`).toBeLessThan(1e-6);
      const s = sceneState(r, null);
      expect(s, `${f} ${k.evapT}/${k.condT}`).not.toBeNull();
      for (const [name, v] of Object.entries(s!)) expect(Number.isFinite(v), name).toBe(true);
    }
  });
  it("the declared pair is the shipped case: its golden rows", () => {
    const r = recordedRun("water", DECLARED);
    for (const [unit, key] of [["evaporator", "Q_kW"], ["compressor", "W_shaft_kW"], ["compressor", "T_out"], ["condenser", "Q_kW"]] as const)
      expect(kpi(r, unit, key)! / golden(WATER_CASE, "kpi", unit, key), `${unit} ${key}`).toBeCloseTo(1, 6);
  });
  it("a state between two rows is refused, and the grips can only stop on a row", () => {
    expect(() => recordedRun("water", { evapT: 280, condT: 313.15 })).toThrow(/no recorded cycle/);
    for (const [g, list] of [[COLD_GRIPS[0]!, EVAPORATING], [COLD_GRIPS[1]!, CONDENSING]] as const)
      for (let i = 0; i <= 40; i++) expect(list).toContain(nearest(list, snap(g.min + ((g.max - g.min) * i) / 40, g)));
  });
});

describe("the machine on water", () => {
  it("the dials are in kilopascals and stay on their faces, the thermometers too, over all the states", () => {
    for (const k of PAIRS) {
      const r = recordedRun("water", k), i = instruments(sceneState(r, null)!, HP_DIALS.water);
      expect([i[4]!.unit, i[5]!.unit]).toEqual(["kPa", "kPa"]);
      expect(i[4]!.value * 1000).toBeCloseTo(state(r, "vapourLP").P!, 6);
      for (const d of [i[4]!, i[5]!]) { expect(d.fraction).toBeGreaterThan(0.15); expect(d.fraction).toBeLessThan(0.95); }
      for (const n of STATES) { const T = state(r, n.stream).T!; expect(T).toBeGreaterThan(HP_SCALES.T.lo); expect(T).toBeLessThan(HP_SCALES.T.hi); }
    }
  });
  it("no card line is a dash: a recorded row has no exergy ledger, so the line is left out", () => {
    for (const o of ORGANS) for (const row of organCard(recordedRun("water", DECLARED), null, o, HP_DIALS.water)) expect(row.value, `${o}: ${row.label}`).not.toContain("—");
    expect(organCard(recordedRun("water", DECLARED), null, "valve", HP_DIALS.water)[0]!.value).toBe("7.3844 kPa, 0.87257 kPa");
  });
  it("the page around the scene renders with the caption's readings", () => {
    const t = words(html(createElement(ColdWaterMachine, { k: { ...DECLARED }, set: () => undefined })));
    expect(t).toContain("0.873 and 7.38 kPa"); expect(t).toContain("529.62 K, far above the 313.15 K");
  });
});

// HAND, at 278.15 / 313.15 K and 100 kW: water 100/2342.54 = 0.042689 kg/s, times 147.017 m3/kg = 6.276 m3/s; /20 = 0.3138 m2,
// d = sqrt(4 A / pi) = 0.632 m.  Second route to the ratio: ideal vapour, density = p M / (R T) at one T.
describe("the volume of vapour", () => {
  it("by hand for water, and the lines of the card carry the same numbers", () => {
    const s = suction("water", DECLARED);
    expect(s.V).toBeCloseTo((100 / 2342.54) * 147.017, 3);
    expect(s.d).toBeCloseTo(0.6321, 4);
    expect(s.V).toBeCloseTo((Math.PI / 4) * s.d ** 2 * SPEED, 12);
    expect(s.edge ** 3).toBeCloseTo(s.V, 12);
    const l = handLines(s).join(" ");
    for (const w of ["2343 kJ/kg = 0.0427 kg/s", "147 m³/kg = 6.28 m³/s", "0.314 m²", "632 mm"]) expect(l).toContain(w);
  });
  it("the ratio agrees with the ideal-gas densities within the compressibility of ammonia, at every pair", () => {
    for (const k of PAIRS) {
      const c = compare(k), ideal = c.pressure * (17.0305 / 18.0153) / c.cold;
      expect(c.volume / ideal, `${k.evapT}/${k.condT}`).toBeGreaterThan(1.05);
      expect(c.volume / ideal, `${k.evapT}/${k.condT}`).toBeLessThan(1.16);
      expect(c.diameter ** 2 / c.volume).toBeCloseTo(1, 9);
      //  the sentence of the caption: nearly the same power
      expect(Math.abs(c.water.W / c.ammonia.W - 1)).toBeLessThan(0.07);
    }
  });
  it("the prediction's answer is computed and holds at every pair", () => {
    const p = volumePrediction();
    expect(p.options[p.observed!]).toBe("about 300 times more");
    for (const k of PAIRS) expect(nearestOrder(compare(k).volume)).toBe(p.observed);
    expect(p.q).not.toMatch(/\d times/);
  });
  it("one scale in the flat drawing: pipes and boxes of both fluids keep the ratio of the numbers, at both ends of the knobs", () => {
    for (const k of [PAIRS[0]!, { ...DECLARED }, PAIRS[15]!]) {
      const c = compare(k), h = html(createElement(VaporDrawing, { c }));
      const at = (f: Fluid, a: string): number => Number(new RegExp(`data-suction="${f}"[^>]*? data-${a}="([\\d.]+)"`).exec(h)![1]);
      const px = at("water", "diameter") / c.water.d;
      expect(at("water", "edge") / c.water.edge).toBeCloseTo(px, 6);
      expect(at("ammonia", "diameter") / c.ammonia.d).toBeCloseTo(px, 6);
      expect(at("ammonia", "edge") / c.ammonia.edge).toBeCloseTo(px, 6);
      for (const f of ["water", "ammonia"] as Fluid[]) { expect(words(h)).toContain(lengthText(c[f].d)); expect(words(h)).toContain(volumeText(c[f].V)); }
    }
  });
  it("the scene, the card and the caption show one number", () => {
    const c = compare(DECLARED), s = vaporState(c), t = words(html(createElement(VaporVolumes, { k: { ...DECLARED }, set: () => undefined })));
    expect([s.dW, s.dA, s.VW, s.VA]).toEqual([c.water.d, c.ammonia.d, c.water.V, c.ammonia.V]);
    expect(t).toContain("ends 278 times larger and the pipe 16.7 times wider");
    expect(t).toContain(`${COLD_KW} kW of cold`);
  });
});
