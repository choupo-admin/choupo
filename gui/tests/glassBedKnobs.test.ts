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
  glassBedKnobs (C705 section 4): the velocity and feed-CO2 knobs of the glass
  adsorption column are scalar overrides of the witness's dictionary.

  The fixture c705_feed_u015_y030.json is a REAL native run of the witness with
  u 0.15 m/s and CO2 0.30 (2026-12-20); its 5 % time is 500.04 s.

  HAND CHECK.  The stoichiometric time scales as 1/(u y) at constant loading;
  u y rose from 0.0075 to 0.045 (6 times), so t_st falls to at least 1/6 of
  the reference's 3040.5 s and rises above that only by the isotherm's
  curvature (more loading at the higher fraction): the run gives 644.2 s,
  ratio 0.212 against 1/6 = 0.167, inside 0.167 to 0.25.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import {
  CASE_FEED, GLASS_BED_UNIT, feedOverrides, packingOverrides, readGlassBed,
} from "../src/case/glassBed.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { GLASS_FEED_KNOBS, feedFromKnobs } from "../src/ui/methods/glassBedKnobs.js";
import { stateFromRun } from "../src/ui/methods/glassBed3d/sceneParams.js";

const CASE = new URL("../../tutorials/batch/adsorber/batch31_glass_bed_packings/", import.meta.url);
const FS = readFileSync(new URL("system/flowsheetDict", CASE), "utf-8");
const fx = JSON.parse(readFileSync(new URL("./fixtures/c705_feed_u015_y030.json", import.meta.url), "utf-8"));
const apply = (feed: { u_m_s: number; yCO2: number }): string =>
  feedOverrides(feed).reduce((t, o) => applyDictOverride(t, o), FS);

describe("the feed knobs", () => {
  it("the case's own feed is what the dictionary declares, and writes nothing", () => {
    expect(FS).toMatch(/^\s+u\s+0\.05\s+m\/s;/m);
    expect(FS).toMatch(/^\s+CO2\s+0\.15;/m);
    expect(FS).toMatch(/^\s+N2\s+0\.85;/m);
    expect(feedOverrides(CASE_FEED)).toEqual([]);
    expect(packingOverrides("beads13X_2mm")).toEqual([]);
  });

  it("each knob hits a declared key (a miss throws) and leaves the clean bed alone", () => {
    const t = apply({ u_m_s: 0.15, yCO2: 0.3 });
    expect(t).toMatch(/^\s+u\s+0\.15\s+m\/s;/m);
    expect(t).toMatch(/^\s+CO2\s+0\.3;/m);
    const n2 = [...t.matchAll(/^\s+N2\s+([0-9.]+);/gm)].map((m) => m[1]);
    expect(n2).toEqual(["0.7", "1.0"]);       // the feed's N2, then the initial bed's
    expect(() => applyDictOverride("units ( )", { file: "system/flowsheetDict", key: "u", value: 0.1, unit: "m/s" })).toThrow();
    expect(() => feedOverrides({ u_m_s: 0.05, yCO2: 1.2 })).toThrow();
  });

  it("the knobs' defaults are the case's feed and the ranges are the measured box", () => {
    for (const k of GLASS_FEED_KNOBS) {
      expect(k.def).toBe(CASE_FEED[k.field]);
      expect(k.min).toBeLessThan(k.def + 1e-12);
      expect(k.max).toBeGreaterThan(k.def);
    }
    expect(GLASS_FEED_KNOBS.find((k) => k.id === "u")).toMatchObject({ min: 0.05, max: 0.15 });
    expect(GLASS_FEED_KNOBS.find((k) => k.id === "yCO2")).toMatchObject({ min: 0.10, max: 0.30 });
    expect(feedFromKnobs({ u: 9, yCO2: -1 })).toEqual({ u_m_s: 0.15, yCO2: 0.10 });
    expect(feedFromKnobs({})).toEqual(CASE_FEED);
  });

  it("the page's KPIs are the recorded run's, and the scene's u is the knob's", () => {
    const feed = { u_m_s: 0.15, yCO2: 0.3 };
    expect(fx.feed).toEqual(feed);
    const run = { status: "done", log: "", convergence: [], streams: [],
      kpis: { [GLASS_BED_UNIT]: fx.kpis }, trajectory: fx.trajectory } as unknown as RunResult;
    const g = readGlassBed(run, "beads13X_2mm", undefined, feed);
    expect(g.feed).toEqual(feed);
    expect(g.readout.tBreakthrough_s).toBe(fx.kpis.t_breakthrough_5pct_CO2);
    expect(g.readout.tStoichiometric_s).toBe(fx.kpis.t_stoichiometric_CO2);
    expect(g.readout.pressureDrop_Pa).toBe(fx.kpis.deltaP_first_to_out_Pa);
    const ratio = g.readout.tStoichiometric_s / 3040.5;   // the reference's t_st
    expect(ratio).toBeGreaterThan(1 / 6);
    expect(ratio).toBeLessThan(0.25);   // hand check above
    expect(g.readout.cIn_mol_m3).toBeGreaterThan(0);
    expect(stateFromRun(g).u).toBe(0.15);
  });
});
