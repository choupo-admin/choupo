// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C705 A4: the profile along the glass bed, and the augmented and schematic modes.
 *
 *  The defects each block would have caught:
 *    (a) the profile file reaches the browser and is dropped by the reader of the
 *        dictionaries (it was, until this slice), or a file cut short is taken for a bed;
 *    (b) ONE QUANTITY, ONE VALUE: the profile's outlet cell and mean loading against
 *        the trajectory's c_out and qbar, on an engine run; the zone of the recorded
 *        figure against the page's own reading of the same profile;
 *    (c) a ring drawn where the profile has no crossing, or a position carried beyond
 *        the last cell or the last instant;
 *    (d) a particle whose color is not the legend's at its q/q*; a schematic curve
 *        that is not the profile;
 *    (e) an engine older than C706: a zone invented, or a blank instead of a sentence.
 *
 *  HAND VALUES.  Synthetic bed, z = 0.1, 0.2, 0.3, 0.4 m, c/c_in = 1, 0.9, 0.1, 0:
 *    0.95 is half way from 1 to 0.9:      z = 0.15 m
 *    0.05 is half way from 0.1 to 0:      z = 0.35 m;  length 0.20 m
 *  Fixture, 4 mm beads at 2272 s: L / t_st = 0.5 / 3040.51 = 0.16445 mm/s;
 *    t_95 - t_5 = 3588.75 - 2581.22 = 1007.5 s; product 165.7 mm against the
 *    162.0 mm read inside the bed (2.3 %).
 */
import { readFileSync } from "node:fs";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { parseBedProfile, parseBedProfiles } from "../src/case/bedProfiles.js";
import { parseDynamicInstants } from "../src/case/dynamicInstants.js";
import {
  GLASS_BED_LENGTH_M, GLASS_BED_UNIT, alongBed, fmtMillimetres, instantAt, massTransferZone, profileAt, readGlassBed, readHeight, runEnd_s,
  stoichiometricFront, type GlassBedRun, type PackingId,
} from "../src/case/glassBed.js";
import { rampRgb } from "../src/ui/glassLab/colourRamp.js";
import { BedReading } from "../src/ui/methods/glassBed3d/BedReading.js";
import { BedSchematic, schemX, schemY } from "../src/ui/methods/glassBed3d/BedSchematic.js";
import { modeNote } from "../src/ui/methods/glassBed3d/GlassBed3D.js";
import {
  BED, NO_PROFILE_NOTE, REAL_GLASS_NOTE, cssColour, loadingColour, loadingGradient, overlayAt, particleColour, stateFromRun, yOfZ, zOfY, zoneTexts,
} from "../src/ui/methods/glassBed3d/sceneParams.js";
import { ZONE_BEDS, ZoneReadingTable, ZoneTravelFigure, meshExcess, zoneBed, zoneTravel } from "../src/ui/methods/glassZoneFigures.js";
import { zoneProblemSolution } from "../src/ui/methods/glassBedProblems.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { makeRng, scatterWallLayer } from "../src/ui/glassLab/instances.js";

interface ProfileFixture { z: number[]; t: number[]; P: number[][]; c: number[][]; q: number[][] }
const json = <X>(name: string): X => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf-8")) as X;
/** The fixture as the FILES the engine wrote, so that every test goes through the reader of the browser. */
const filesOf = (f: ProfileFixture): { [rel: string]: string } => Object.fromEntries(f.t.map((t, i) => [`${t}/${GLASS_BED_UNIT}.profile`,
  [`# fixedBedAdsorber 'bed' axial profile at t = ${t} s  (z [m]; c [mol/m3]; q [mol/kg])`, "z P c_CO2 q_CO2",
    ...f.z.map((z, j) => `${z} ${f.P[i]![j]} ${f.c[i]![j]} ${f.q[i]![j]}`), ""].join("\n")]));
const result = (id: PackingId, files?: { [rel: string]: string }): RunResult => {
  const f = json<{ kpis: object; trajectory: object }>(`c705_${id}`);
  const p = files && parseBedProfiles(files).profiles;
  return { status: "done", log: "", convergence: [], streams: [], kpis: { [GLASS_BED_UNIT]: f.kpis }, trajectory: f.trajectory, ...(p ? { bedProfiles: p } : {}) } as unknown as RunResult;
};
const FX4 = json<ProfileFixture>("c705_profiles_beads13X_4mm"), FX1 = json<ProfileFixture>("c705_profiles_beads13X_1mm");
const run4 = readGlassBed(result("beads13X_4mm", filesOf(FX4)), "beads13X_4mm");
const run1 = readGlassBed(result("beads13X_1mm", filesOf(FX1)), "beads13X_1mm");
const old = readGlassBed(result("beads13X_4mm", { [`0/${GLASS_BED_UNIT}.profile`]: filesOf(FX4)[`0/${GLASS_BED_UNIT}.profile`]! }), "beads13X_4mm");
const draw = (n: ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const none = (): void => {};

describe("the profile files reach the page", () => {
  const T1 = "# a comment\nz P c_CO2 c_N2 q_CO2 T\n0.1 100010 6 34 2.8 298\n0.2 100005 1 39 0.4 299\n";
  it("columns by name, one value per cell; instants in the order of time", () => {
    expect(parseBedProfile(T1)).toEqual({ z: [0.1, 0.2], P: [100010, 100005], c_CO2: [6, 1], c_N2: [34, 39], q_CO2: [2.8, 0.4], T: [298, 299] });
    const p = parseBedProfiles({ "100/bed.profile": T1, "35.5/bed.profile": T1, "0/bed.profile": T1, "100/internalStates/bed": "x", "constant/bed.profile": T1 });
    expect(p.profiles!["bed"]!.map((i) => i.t)).toEqual([0, 35.5, 100]);
    expect(p.unreadable).toEqual([]);
  });
  it("the reader of the dictionaries drops them, which is why they have their own", () => {
    expect(parseDynamicInstants({ "100/bed.profile": T1 })).toBeNull();
  });
  it("a file cut short, ragged or without numbers is named, never read as a bed", () => {
    for (const bad of ["", "z c_CO2\n", "z c_CO2\n0.1 6\n0.2\n", "z c_CO2\n0.1 nan\n", "z c_CO2\n0.2 6\n0.1 5\n", "t c_CO2\n0.1 6\n"]) expect(parseBedProfile(bad), JSON.stringify(bad)).toBeNull();
    expect(parseBedProfiles({ "71/bed.profile": "z c_CO2\n0.1 6\n0.2\n" })).toEqual({ profiles: null, unreadable: ["71/bed.profile"] });
  });
  it("the adapter carries them into the result", () => {
    const src = readFileSync(new URL("../src/adapters/WasmAdapter.ts", import.meta.url), "utf-8");
    expect(src).toMatch(/parseBedProfiles\(instantFiles\)/);
    expect(src).toMatch(/result\.bedProfiles = /);
  });
});

describe("one quantity, one value: the profile against the trajectory", () => {
  for (const [name, run, n] of [["4 mm", run4, 61], ["1 mm", run1, 16]] as const)
    it(`${name}: the last cell is the outlet, the mean of q is qbar, at every instant kept`, () => {
      expect(run.profileStatus).toBe("engine");
      expect(run.profiles).toHaveLength(n);
      for (const { t_s, profile: p } of run.profiles) {
        const i = run.instants.find((x) => Math.abs(x.t_s - t_s) < 1e-6)!;
        expect(p.cOverCin[p.cOverCin.length - 1]!).toBeCloseTo(i.cOverCin, 6);
        expect(p.q_mol_kg.reduce((s, v) => s + v, 0) / p.q_mol_kg.length).toBeCloseTo(i.qbar_mol_kg, 6);
      }
    });
  it("the ratios are c and q over the feed's concentration and loading of the readout", () => {
    const p = run4.profiles[30]!.profile;
    p.z_m.forEach((_, j) => {
      expect(p.cOverCin[j]! * run4.readout.cIn_mol_m3).toBeCloseTo(p.c_mol_m3[j]!, 12);
      expect(p.qOverQfeed[j]! * run4.readout.qFeed_mol_kg).toBeCloseTo(p.q_mol_kg[j]!, 12);
    });
  });
});

describe("between two instants and between two cells: a straight line, never beyond", () => {
  it("half way between two instants is the mean of the two; an engine instant is itself", () => {
    const [a, b] = [run4.profiles[20]!, run4.profiles[21]!];
    expect(profileAt(run4, a.t_s)).toBe(a.profile);
    const m = profileAt(run4, (a.t_s + b.t_s) / 2)!;
    m.q_mol_kg.forEach((v, j) => expect(v).toBeCloseTo((a.profile.q_mol_kg[j]! + b.profile.q_mol_kg[j]!) / 2, 12));
    expect(instantAt(run4, a.t_s + 10).profile).toEqual(profileAt(run4, a.t_s + 10));
  });
  it("outside the run there is no profile", () => {
    expect(profileAt(run4, -1)).toBeNull();
    expect(profileAt(run4, runEnd_s(run4) + 1)).toBeNull();
    expect(profileAt(run4, runEnd_s(run4))).toBe(run4.profiles[60]!.profile);
  });
  it("in the half cell at each end the value is that of the cell", () => {
    expect(alongBed([0.1, 0.2, 0.3], [5, 3, 2], 0.15)).toBeCloseTo(4, 12);
    expect(alongBed([0.1, 0.2, 0.3], [5, 3, 2], 0)).toBe(5);
    expect(alongBed([0.1, 0.2, 0.3], [5, 3, 2], 0.5)).toBe(2);
    const p = run4.profiles[30]!.profile, h = readHeight(p, p.z_m[12]!);
    expect([h.P_Pa, h.c_mol_m3, h.q_mol_kg]).toEqual([p.P_Pa![12], p.c_mol_m3[12], p.q_mol_kg[12]]);
  });
});

describe("the mass-transfer zone", () => {
  const z_m = [0.1, 0.2, 0.3, 0.4], zone = (cOverCin: number[]) => massTransferZone({ z_m, cOverCin });
  it("its edges on a synthetic profile, by hand", () => {
    const w = zone([1, 0.9, 0.1, 0]);
    expect(w.trailing.z_m).toBeCloseTo(0.15, 12);
    expect(w.leading.z_m).toBeCloseTo(0.35, 12);
    expect(w.length_m).toBeCloseTo(0.2, 12);
  });
  it("an edge that no two cells bracket has a place and no position", () => {
    expect(zone([0, 0, 0, 0])).toEqual({ trailing: { z_m: null, where: "ahead" }, leading: { z_m: null, where: "ahead" }, length_m: null });
    const forming = zone([0.5, 0.2, 0, 0]);
    expect(forming.trailing).toEqual({ z_m: null, where: "ahead" });
    expect(forming.leading.where).toBe("bed");
    expect(forming.length_m).toBeNull();
    const leaving = zone([1, 1, 0.9, 0.4]);
    expect(leaving.trailing.z_m).toBeCloseTo(0.25, 12);
    expect(leaving.leading).toEqual({ z_m: null, where: "left" });
    expect(zone([1, 1, 1, 1]).trailing.where).toBe("left");
  });
  it("on the run: the length of the hand check, the front of L / t_st, and the leading edge at the outlet at t_5", () => {
    const o = overlayAt(run4, 2272)!;
    expect(1000 * o.zone.length_m!).toBeCloseTo(162.0, 1);
    const v = GLASS_BED_LENGTH_M / run4.readout.tStoichiometric_s;
    expect(1000 * v).toBeCloseTo(0.16445, 5);
    const fromOutlet = v * (run4.readout.t95_s - run4.readout.tBreakthrough_s);
    expect(1000 * fromOutlet).toBeCloseTo(165.7, 1);
    expect(fromOutlet / o.zone.length_m! - 1).toBeLessThan(0.03);
    expect(o.front_m).toBeCloseTo(v * 2272, 12);
    expect(stoichiometricFront(run4, run4.readout.tStoichiometric_s + 1)).toBeNull();
    const half = GLASS_BED_LENGTH_M / 60;                             // the last cell center is half a cell short of the outlet
    expect(overlayAt(run4, run4.readout.tBreakthrough_s - 50)!.zone.leading.where).toBe("bed");
    expect(overlayAt(run4, run4.readout.tBreakthrough_s + 1)!.zone.leading.where).toBe("left");
    expect(run4.profiles[36]!.profile.z_m.at(-1)).toBeCloseTo(GLASS_BED_LENGTH_M - half, 9);
  });
  it("the words of every state", () => {
    const at = (t: number) => zoneTexts(overlayAt(run4, t)!);
    expect(at(0).line).toContain("no CO2 in the bed yet");
    expect(at(142).label).toBe("zone forming");
    expect(at(2272).label).toBe("zone 162 mm");
    expect(at(2840).label).toBe("zone leaving");
    expect(at(4260).line).toContain("left the bed");
    expect(at(4260).front).toContain("left the bed");
  });
});

describe("the recorded positions are the page's own reading", () => {
  for (const [id, run] of [["beads13X_4mm", run4], ["beads13X_1mm", run1]] as const)
    it(`${id}: both edges at every instant of the fixture`, () => {
      const rec = zoneBed(id);
      expect([rec.t5, rec.t95, rec.tst].map((v) => v.toFixed(3))).toEqual([run.readout.tBreakthrough_s, run.readout.t95_s, run.readout.tStoichiometric_s].map((v) => v.toFixed(3)));
      for (const { t_s, profile } of run.profiles) {
        const r = rec.rows.find((x) => x[0] === t_s)!, w = massTransferZone(profile);
        for (const [got, want] of [[w.trailing.z_m, r[1]], [w.leading.z_m, r[2]]] as const) {
          if (want === null) expect(got, `${t_s}`).toBeNull(); else expect(got!, `${t_s}`).toBeCloseTo(want, 6);
        }
      }
    });
  it("the velocities, by hand from the rows; the 1 mm zone has settled and the 4 mm zone has not", () => {
    const a = zoneTravel(ZONE_BEDS[0]!), b = zoneTravel(ZONE_BEDS[1]!);
    // 4 mm: (283.72 - 105.07) / 1136 = 0.1573; (445.74 - 256.98) / 1136 = 0.1662 mm/s, on the two sides of 0.1644
    expect(1000 * a.vTrailing).toBeCloseTo(0.1573, 4);
    expect(1000 * a.vLeading).toBeCloseTo(0.1662, 4);
    expect(a.vTrailing).toBeLessThan(a.vFront);
    expect(a.vLeading).toBeGreaterThan(a.vFront);
    for (const v of [b.vTrailing, b.vLeading]) expect(Math.abs(v / b.vFront - 1)).toBeLessThan(0.011);
    expect(a.at[1].length - a.at[0].length).toBeGreaterThan(0.009);
    expect(Math.abs(b.at[1].length - b.at[0].length)).toBeLessThan(0.002);
    // a finer mesh makes both zones shorter, by less than a cell
    for (const x of ZONE_BEDS) { expect(meshExcess(x)).toBeGreaterThan(0); expect(meshExcess(x)).toBeLessThan(GLASS_BED_LENGTH_M / 30); }
  });
  it("the figure, its table and Problem 4 print them", () => {
    const f = draw(createElement(ZoneTravelFigure, {})), t = draw(createElement(ZoneReadingTable, {}));
    const a = zoneTravel(ZONE_BEDS[0]!), b = zoneTravel(ZONE_BEDS[1]!);
    expect(f).toContain(fmtMillimetres(a.at[1].length));
    expect(f.match(/data-edge="leading"/g)).toHaveLength(2);
    expect(t).toContain(`${(1000 * a.at[1].length).toFixed(1)} mm`);
    expect(t).not.toContain(`${(1000 * b.at[1].length).toFixed(1)} mm`);      // the reader's own result
    expect(zoneProblemSolution().lines[0]).toContain(`${(1000 * b.at[1].length).toFixed(1)} mm`);
  });
});

describe("augmented: the color of a particle is the legend's at its q/q*", () => {
  const p = run4.profiles[30]!.profile;
  it("on every drawn particle of the 4 mm bed", () => {
    const seen = new Set<string>();
    for (const w of scatterWallLayer(makeRng(7), 400, BED.L, 0.004)) {
      const y = BED.y0 + w.y, load = readHeight(p, zOfY(y)).qOverQfeed;
      expect(particleColour(p, y)).toEqual(loadingColour(load));
      expect(loadingColour(load)).toEqual(rampRgb(load));
      seen.add(cssColour(particleColour(p, y)));
    }
    expect(seen.size).toBeGreaterThan(40);
  });
  it("the legend's bar is that function, and the color survives the trip into three.js", () => {
    for (const x of [0, 0.25, 0.5, 1]) expect(loadingGradient(20)).toContain(cssColour(loadingColour(x)));
    const c = new THREE.Color().setRGB(...loadingColour(0.4), THREE.SRGBColorSpace), back = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    loadingColour(0.4).forEach((v, i) => expect([back.r, back.g, back.b][i]).toBeCloseTo(v, 3));
  });
  it("the inlet is the top: the loaded end is above, and a height goes there and back", () => {
    expect(yOfZ(0)).toBe(BED.y0 + BED.L);
    expect(zOfY(yOfZ(0.17))).toBeCloseTo(0.17, 12);
    expect(zOfY(9)).toBe(0);
    expect(readHeight(p, zOfY(BED.y0 + BED.L)).qOverQfeed).toBeGreaterThan(0.99);
    expect(readHeight(p, zOfY(BED.y0)).qOverQfeed).toBeLessThan(0.01);
  });
  it("the state of the scene carries the clock and the picked height, and no profile of its own", () => {
    expect(stateFromRun(run4, 2130).zPick).toBe(-1);
    expect(stateFromRun(run4, 2130, 0.33).zPick).toBe(0.33);
  });
});

describe("schematic: the curves are the profile", () => {
  const svg = (run: GlassBedRun, t: number, zPick: number | null = null): string => draw(createElement(BedSchematic, { run, cursor_s: t, zPick, onPick: none }));
  const curve = (h: string, name: string): [number, number][] => new RegExp(`points="([^"]*)"[^>]*data-curve="${name}"`).exec(h)![1]!.split(" ").map((s) => s.split(",").map(Number) as [number, number]);
  it("one point per cell, on the axes of the section", () => {
    const h = svg(run4, 2130), p = run4.profiles[30]!.profile;
    expect(run4.profiles[30]!.t_s).toBe(2130);
    for (const [name, v] of [["c", p.cOverCin], ["q", p.qOverQfeed]] as const) {
      const c = curve(h, name);
      expect(c).toHaveLength(30);
      c.forEach(([x, y], j) => { expect(x).toBeCloseTo(schemX(v[j]!), 1); expect(y).toBeCloseTo(schemY(p.z_m[j]!), 1); });
    }
    expect(h).toContain(`fill="${cssColour(loadingColour(p.qOverQfeed[20]!))}"`);
  });
  it("the zone and the front are those of the reading, and move with the clock", () => {
    const z = (t: number) => { const m = /data-z0="([^"]*)" data-z1="([^"]*)"/.exec(svg(run4, t))!; return [m[1], m[2]]; };
    for (const t of [1500, 2130, 2300]) { const w = overlayAt(run4, t)!.zone; expect(z(t)).toEqual([String(w.trailing.z_m), String(w.leading.z_m)]); }
    expect(Number(/data-front="([^"]*)"/.exec(svg(run4, 1500))![1])).toBe(stoichiometricFront(run4, 1500));
    expect(svg(run4, 4260)).not.toContain("data-zone");
  });
  it("one height read in both beds: the table prints readHeight", () => {
    const h = draw(createElement(BedReading, { beds: [{ label: "A", run: run4 }, { label: "B", run: run1 }], cursor_s: 2130, zPick: 0.33, onPick: none }));
    for (const run of [run4, run1]) {
      const q = readHeight(profileAt(run, 2130)!, 0.33);
      expect(h).toContain(`${q.q_mol_kg.toFixed(3)} mol/kg`);
      expect(h).toContain(q.cOverCin.toFixed(3));
    }
    expect(h).toContain("330 mm from the inlet");
    expect(h).toContain('role="slider"');
  });
});

describe("an engine older than C706: the page says so and draws nothing in its place", () => {
  it("the start alone is no profile to replay", () => {
    expect(old.profileStatus).toBe("absent");
    expect(old.instants.every((i) => i.profile === null)).toBe(true);
    expect(overlayAt(old, 2130)).toBeNull();
    expect(instantAt(old, 2130).qbar_mol_kg).toBe(instantAt(run4, 2130).qbar_mol_kg);
  });
  it("one sentence in the two modes; the real glass is not touched", () => {
    expect(modeNote("augmented", [old])).toBe(NO_PROFILE_NOTE);
    expect(modeNote("schematic", [old, old])).toBe(NO_PROFILE_NOTE);
    expect(modeNote("real", [old])).toBe(REAL_GLASS_NOTE);
    expect(modeNote("real", [run4])).toBe(REAL_GLASS_NOTE);
    expect(modeNote("augmented", [run4])).not.toBe(NO_PROFILE_NOTE);
    expect(draw(createElement(BedReading, { beds: [{ run: old }], cursor_s: 2130, zPick: 0.3, onPick: none }))).toContain(NO_PROFILE_NOTE);
  });
  it("the schematic keeps the outlet curve and draws no profile, no zone", () => {
    const h = draw(createElement(BedSchematic, { run: old, cursor_s: 2130, zPick: null, onPick: none }));
    expect(h).toContain('data-profile="absent"');
    expect(h).toContain("data-no-profile");
    expect(h).toContain('data-curve="outlet"');
    expect(h).not.toMatch(/data-curve="[cq]"|data-zone|data-cell/);
  });
});
