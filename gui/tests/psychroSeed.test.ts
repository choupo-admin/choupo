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

import { describe, expect, it } from "vitest";
import { CATALOGUE } from "../src/case/catalogue.js";
import {
  psychroPairOf, psychroSearch, psychroSeedOf, streamAirState, streamPsychroLink, unitPsychroLinks,
  type AirStreamLike,
} from "../src/ui/methods/psychroSeed.js";
import { psychroSpec } from "../src/case/methodFeeds.js";
import { synthesizeExploreCase } from "../src/case/exploreSynth.js";

const M = { air: 28.96, N2: 28.0134, water: 18.015, ethanol: 46.07, argon: 39.95 };
const air = (name: string, T: number, xw: number, extra: Partial<AirStreamLike> = {}): AirStreamLike =>
  ({ name, T, P: 101325, vf: 1, composition: { air: 1 - xw, water: xw }, ...extra });

describe("which streams carry humid gas (the Explorer's rule, one home)", () => {
  it("a permanent gas with water is a pair, in either order", () => {
    expect(psychroPairOf(["air", "water"], CATALOGUE)).toEqual({ carrier: "air", condensable: "water" });
    expect(psychroPairOf(["water", "N2"], CATALOGUE)).toEqual({ carrier: "N2", condensable: "water" });
  });
  it("is null for anything else", () => {
    expect(psychroPairOf(["water"], CATALOGUE)).toBeNull();
    expect(psychroPairOf(["air", "N2"], CATALOGUE)).toBeNull();
    expect(psychroPairOf(["air", "N2", "water"], CATALOGUE)).toBeNull();
    expect(psychroPairOf(["ethanol", "water"], CATALOGUE)).toBeNull();
  });
  it("a stream gets a link only when it is gas with exactly the pair present", () => {
    expect(streamPsychroLink(air("a", 303.15, 0.03), M, CATALOGUE)).not.toBeNull();
    expect(streamPsychroLink(air("a", 303.15, 0.03, { vf: 0.5 }), M, CATALOGUE)).toBeNull();
    expect(streamPsychroLink({ name: "w", T: 300, P: 1e5, vf: 0, composition: { water: 1 } }, M, CATALOGUE)).toBeNull();
    expect(streamPsychroLink(air("a", 303.15, 0.03), undefined, CATALOGUE)).toBeNull();
    //  zero-fraction components do not count
    expect(streamPsychroLink({ ...air("a", 303.15, 0.03), composition: { air: 0.97, water: 0.03, ethanol: 0 } }, M, CATALOGUE)).not.toBeNull();
  });
});

describe("the state marked is the stream's own", () => {
  it("T in degC and Y from the composition and the run's molar masses", () => {
    const a = streamAirState(air("hotAir", 353.15, 0.1), M, CATALOGUE)!;
    expect(a.state.TC).toBeCloseTo(80, 10);
    expect(a.state.Y).toBeCloseTo((0.1 * 18.015) / (0.9 * 28.96), 12);
    expect(a.P).toBe(101325);
    expect(a.state.label).toBe("hotAir");
  });
});

describe("the address round-trips through the tool's reader", () => {
  const a = streamAirState(air("in", 353.15, 0.02), M, CATALOGUE)!;
  const b = streamAirState(air("out", 333.15, 0.06), M, CATALOGUE)!;
  it("one state", () => {
    const s = psychroSearch(a, a.P, [a.state]);
    expect(s.startsWith("?workspace=methods&tool=psychro&carrier=air&condensable=water&P=101325&T=80&Y=")).toBe(true);
    const r = psychroSeedOf(s);
    expect(r.carrier).toBe("air"); expect(r.condensable).toBe("water"); expect(r.P).toBe(101325);
    expect(r.state?.TC).toBeCloseTo(80, 9); expect(r.state?.Y).toBeCloseTo(a.state.Y, 9); expect(r.state?.label).toBe("in");
    expect(r.second).toBeUndefined();
  });
  it("two states (a path)", () => {
    const r = psychroSeedOf(psychroSearch(a, a.P, [a.state, b.state]));
    expect(r.second?.TC).toBeCloseTo(60, 9); expect(r.second?.Y).toBeCloseTo(b.state.Y, 9); expect(r.second?.label).toBe("out");
  });
  it("junk and absent fields are dropped; the Explorer's own address still reads", () => {
    expect(psychroSeedOf("?workspace=methods&tool=psychro&carrier=air&condensable=water")).toEqual({ carrier: "air", condensable: "water" });
    expect(psychroSeedOf("?T=abc&Y=0.01&P=-5")).toEqual({});
    expect(psychroSeedOf("?T2=50&Y2=0.02").second).toBeUndefined();
  });
});

describe("a unit's links", () => {
  const streams: Record<string, AirStreamLike> = {
    hotAir: air("hotAir", 353.15, 0.02), exhaust: air("exhaust", 333.15, 0.06),
    wet: { name: "wet", T: 300, P: 1e5, vf: 0, composition: { water: 1 } },
  };
  const find = (n: string) => streams[n];
  it("one inlet and one outlet: the path and each state", () => {
    const l = unitPsychroLinks(["wet", "hotAir"], ["exhaust"], find, M, CATALOGUE);
    expect(l.map((x) => x.label)).toEqual([
      "Air path hotAir \u2192 exhaust on the psychrometric chart", "Inlet state hotAir", "Outlet state exhaust"]);
    expect(psychroSeedOf(l[0]!.search).second?.label).toBe("exhaust");
  });
  it("two humid outlets: no path, a link per state", () => {
    const l = unitPsychroLinks(["hotAir"], ["exhaust", "hotAir"], find, M, CATALOGUE);
    expect(l.some((x) => x.label.startsWith("Air path"))).toBe(false);
    expect(l.length).toBe(3);
  });
  it("a unit with no humid gas gets none", () => {
    expect(unitPsychroLinks(["wet"], ["wet"], find, M, CATALOGUE)).toEqual([]);
    expect(unitPsychroLinks(["nowhere"], [], find, M, CATALOGUE)).toEqual([]);
  });
});

describe("the tool's seeding reaches the engine's dictionary", () => {
  it("a seeded state is posed as { T; Y; }, an unseeded one as { T; RH; }", () => {
    const spec = (state: { TC: number; RHpct?: number; Y?: number }) => psychroSpec({
      pair: ["air", "water"], catalogue: CATALOGUE, P: 101325, TminK: 273.15, TmaxK: 373.15,
      gridN: 20, rhFrom: 10, rhTo: 90, rhStep: 20, wbStepC: 10, state });
    const withY = JSON.stringify(synthesizeExploreCase(spec({ TC: 80, Y: 0.0123 })));
    const withRH = JSON.stringify(synthesizeExploreCase(spec({ TC: 30, RHpct: 50 })));
    expect(withY).toMatch(/"Y":0\.0123/);
    expect(withY).not.toMatch(/"RH":/);
    expect(withRH).toMatch(/"RH":50/);
  });
});

describe("door 3: a dryer's air stream opens the chart at ITS pressure", () => {
  it("the stream's own P and state survive the address, and the P reaches the engine's dictionary", () => {
    const s = air("dryerAirIn", 343.15, 0.04, { P: 60000 });
    const l = streamPsychroLink(s, M, CATALOGUE)!;
    const r = psychroSeedOf(l.search);
    expect(r.P).toBe(60000);
    expect(r.carrier).toBe("air"); expect(r.condensable).toBe("water");
    expect(r.state?.TC).toBeCloseTo(70, 9);
    const spec = psychroSpec({
      pair: ["air", "water"], catalogue: CATALOGUE, P: r.P!, TminK: 273.15, TmaxK: 373.15,
      gridN: 20, rhFrom: 10, rhTo: 90, rhStep: 20, wbStepC: 10, state: { TC: r.state!.TC, Y: r.state!.Y } });
    expect(JSON.stringify(synthesizeExploreCase(spec))).toMatch(/60000/);
  });
  it("without a seed the tool's default is unchanged (no P, no state)", () => {
    expect(psychroSeedOf("?workspace=methods&tool=psychro")).toEqual({});
  });
  it("the Drying chapter says where the chart at the stream's pressure is drawn", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../src/ui/methods/dryingBalanceLesson.ts", import.meta.url), "utf8");
    expect(src).toMatch(/See on the psychrometric chart/);
    expect(src).toMatch(/that stream's pressure/);
  });
});
