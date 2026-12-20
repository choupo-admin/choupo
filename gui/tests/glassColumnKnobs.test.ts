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
  glassColumnKnobs (C672 G6): the knobs of the glass column are scalar
  overrides of the case's flowsheetDict; the sound references are twice the
  default run of each case; the weep count and the flood marks come from the
  engine's rating.

  The fixture c672_column36_knobs_R4_N14_f7.json is a REAL native run of the
  pilot with nStages 14, feedStage 7, refluxRatio 4 (2026-12-20).

  HAND CHECK.  A higher reflux ratio and more stages sharpen the split at the
  fixed distillate rate: the distillate benzene fraction rises from the
  default run's 0.9397 (fixture) to 0.9917, the reboiler duty rises with the
  reflux (Q_R is about (R + 1) D times the latent heat: 3 / 5 = 0.6 of the
  new duty, 16.49 / 27.10 = 0.609), and the flood approach crosses 1
  (1.109) at R = 4 as the dictionary header says ("passes 1 between R = 3 and
  R = 4").
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { columnScene3d, readGlassColumn } from "../src/case/glassColumn.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import {
  COLUMN_CASE_KNOBS, COLUMN_KNOBS, COLUMN_SOUND_REF, columnOverrides, knobsFromValues,
} from "../src/ui/methods/glassColumnKnobs.js";
import { GLASS_CASES } from "../src/ui/methods/GlassColumnTool.js";
import { floodedStages, pickCard } from "../src/ui/methods/glassColumn3d/sceneParams.js";
import { weepNote } from "../src/ui/methods/glassColumn3d/GlassColumn3D.js";
import { boilVoice, dripVoice } from "../src/ui/glassLab/soundMap.js";

const ROOT = new URL("../../", import.meta.url);
const dict = (c: "pilot" | "industrial"): string =>
  readFileSync(new URL(`tutorials/${GLASS_CASES[c].witness}/system/flowsheetDict`, ROOT), "utf-8");
const fixtureJson = (f: string) => JSON.parse(readFileSync(new URL(`fixtures/${f}`, import.meta.url), "utf-8"));
function result(f: string, unit: string): RunResult {
  const fx = fixtureJson(f);
  return {
    status: "done", log: "", convergence: [], kpis: { [unit]: fx.kpis },
    profiles: [{ unit, xAxis: fx.profile.xAxis, columns: fx.profile.columns, markers: fx.profile.markers }],
    columnParts: { [unit]: fx.columnParts },
    streams: Object.entries(fx.streams).map(([name, s]) => ({ name, role: name === "feed" ? "feed" : "product", ...(s as object) })),
  } as unknown as RunResult;
}
const scalar = (text: string, key: string): number => Number(new RegExp(`\\b${key}\\s+([0-9.]+)\\s*;`).exec(text)![1]);

describe("the knobs are scalars of the case's dictionary", () => {
  for (const c of ["pilot", "industrial"] as const) {
    it(`${c}: the stored own values equal the dictionary`, () => {
      const t = dict(c);
      expect(COLUMN_CASE_KNOBS[c]).toEqual({
        refluxRatio: scalar(t, "refluxRatio"), feedStage: scalar(t, "feedStage"), nStages: scalar(t, "nStages"),
      });
    });
    it(`${c}: the case's own state writes nothing; a moved state rewrites exactly its three keys`, () => {
      const base = COLUMN_CASE_KNOBS[c];
      expect(columnOverrides(base, base)).toEqual([]);
      const moved = { refluxRatio: 3.5, nStages: 12, feedStage: 6 };
      const ov = columnOverrides(base, moved);
      expect(ov.map((o) => ("key" in o ? o.key : ""))).toEqual(["nStages", "feedStage", "refluxRatio"]);
      let t = dict(c);
      for (const o of ov) t = applyDictOverride(t, o);
      expect([scalar(t, "refluxRatio"), scalar(t, "nStages"), scalar(t, "feedStage")]).toEqual([3.5, 12, 6]);
    });
  }
  it("a miss throws: an override of a key the dictionary does not carry is refused", () => {
    const t = dict("pilot");
    expect(() => applyDictOverride(t, { file: "system/flowsheetDict", key: "noSuchKnob", value: 1 })).toThrow(/not found/);
  });
  it("a state outside the measured range or off the stage count is refused, not sent", () => {
    const b = COLUMN_CASE_KNOBS.pilot;
    expect(() => columnOverrides(b, { ...b, refluxRatio: 0.5 })).toThrow(/refluxRatio/);
    expect(() => columnOverrides(b, { ...b, nStages: 40 })).toThrow(/nStages/);
    expect(() => columnOverrides(b, { refluxRatio: 2, nStages: 8, feedStage: 8 })).toThrow(/feed stage/);
    expect(() => columnOverrides(b, { refluxRatio: 2, nStages: 8, feedStage: 1 })).toThrow(/feed stage/);
  });
  it("sliders are clamped: the feed stage follows the stage count, N and the feed are whole", () => {
    const b = COLUMN_CASE_KNOBS.industrial;
    expect(knobsFromValues(b, {})).toEqual(b);
    expect(knobsFromValues(b, { nStages: 6.4, feedStage: 12 })).toMatchObject({ nStages: 6, feedStage: 5 });
    expect(knobsFromValues(b, { refluxRatio: 99 }).refluxRatio).toBe(5);
    expect(knobsFromValues(b, { refluxRatio: Number.NaN }).refluxRatio).toBe(2);
    expect(COLUMN_KNOBS.map((k) => k.id)).toEqual(["refluxRatio", "nStages", "feedStage"]);
  });
});

describe("one recorded corner of the pilot (R 4, N 14, feed 7)", () => {
  const fx = fixtureJson("c672_column36_knobs_R4_N14_f7.json");
  const moved = readGlassColumn(result("c672_column36_knobs_R4_N14_f7.json", "column36"))!;
  const dflt = readGlassColumn(result("c672_column36_glass_pilot.json", "column36"))!;
  it("the run answers the knobs as set", () => {
    expect(moved.N).toBe(fx.knobs.nStages);
    expect(moved.feedStage).toBe(fx.knobs.feedStage);
    expect(moved.R).toBe(fx.knobs.refluxRatio);
    expect(columnOverrides(COLUMN_CASE_KNOBS.pilot, fx.knobs).length).toBe(3);
  });
  it("hand check: sharper split, duty up by the reflux, flood approach past 1", () => {
    expect(fx.kpis.x_D_LK).toBeGreaterThan(dflt.stages[0]!.x[dflt.lightKey]!);
    expect(dflt.Q_reboiler_kW / moved.Q_reboiler_kW).toBeGreaterThan(0.55);
    expect(dflt.Q_reboiler_kW / moved.Q_reboiler_kW).toBeLessThan(0.65);
    const scene = columnScene3d(moved, GLASS_CASES.pilot.hyd);
    expect(floodedStages(scene).length).toBeGreaterThan(0);
  });
});

describe("the sound is scaled to the shown case", () => {
  it("the references are twice each case's default run (within rounding)", () => {
    for (const [c, f, u] of [["pilot", "c672_column36_glass_pilot.json", "column36"], ["industrial", "c672_column35_glass_column.json", "column35"]] as const) {
      const m = readGlassColumn(result(f, u))!;
      expect(COLUMN_SOUND_REF[c].QR_kW / m.Q_reboiler_kW).toBeCloseTo(2, 1);
      expect(COLUMN_SOUND_REF[c].reflux_kmolh / (m.R * m.D)).toBeCloseTo(2, 1);
    }
  });
  it("the pilot's shipped state is audible (half level), a raised reflux louder, the old fixed reference was not", () => {
    const m = readGlassColumn(result("c672_column36_glass_pilot.json", "column36"))!;
    const s = { QR: m.Q_reboiler_kW, reflux: m.R * m.D };
    const ref = COLUMN_SOUND_REF.pilot;
    expect(boilVoice(s, ref).level).toBeCloseTo(0.5, 1);
    expect(dripVoice(s, ref).level).toBeCloseTo(0.5, 1);
    expect(boilVoice({ QR: 1.6 * s.QR }, ref).level).toBeGreaterThan(boilVoice(s, ref).level);
    expect(boilVoice(s).level).toBeLessThan(0.02);
  });
  it("the industrial default no longer saturates: a raised reflux still changes the level", () => {
    const m = readGlassColumn(result("c672_column35_glass_column.json", "column35"))!;
    const ref = COLUMN_SOUND_REF.industrial;
    expect(dripVoice({ reflux: m.R * m.D }, ref).level).toBeLessThan(1);
    expect(dripVoice({ reflux: 1.5 * m.R * m.D }, ref).level).toBeGreaterThan(dripVoice({ reflux: m.R * m.D }, ref).level);
  });
});

describe("the engine's weep count", () => {
  it("is on the scene and on the card of every plate when the run publishes it", () => {
    const m = readGlassColumn(result("c672_column36_glass_pilot.json", "column36"))!;
    const scene = columnScene3d(m, GLASS_CASES.pilot.hyd);
    expect(scene.weepingStages).toBe(m.rating!.weepingStages);
    const row = pickCard(scene, 2)!.rows.find((r) => r.label.startsWith("trays that weep"))!;
    expect(row.value).toBe(`${scene.weepingStages} of ${m.N - 1}`);
    expect(row.origin).toBe("engine");
  });
  it("the note names the count and says no drops are drawn", () => {
    expect(weepNote(1)).toMatch(/^1 tray weeps/);
    expect(weepNote(7)).toMatch(/^7 trays weep /);
  });
});
