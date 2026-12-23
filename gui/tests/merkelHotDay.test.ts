/*---------------------------------------------------------------------------*\
    SPDX-License-Identifier: GPL-3.0-or-later
    Copyright (C) 2026 Vítor Geraldes
\*---------------------------------------------------------------------------*/

/*  Step 6 of the merkel lesson ("the hot day") is held to its RECORD: the
 *  sweep in merkelHotDayRecorded.json, written by
 *  bin/curate/c570_merkel_hotday_table.py from engine runs.  The prose
 *  claims (cold water follows the wet bulb, by less than 1 K per K; the
 *  approach narrows; the duty falls) are asserted on those recorded numbers. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import recorded from "../src/ui/methods/merkelHotDayRecorded.json";
import { MERKEL_STEPS } from "../src/ui/methods/merkelLesson.js";

type Row = { dryBulb_C: number; Twb_C?: number; coldWater_C?: number;
  approach_K?: number; Q_kW?: number; unsolved?: boolean; why?: string };
const rows = recorded.rows as Row[];
const ok = rows.filter((r) => !r.unsolved);

describe("merkel hot-day record", () => {
  it("names the engine commit and the case, and keeps unsolved points visible", () => {
    expect(recorded.engineCommit).toMatch(/^[0-9a-f]{7,40}$/);
    expect(recorded.case).toBe("tutorials/steady/heat/coolingTower01_merkel");
    for (const r of rows.filter((x) => x.unsolved)) expect(r.why!.length).toBeGreaterThan(0);
    expect(ok.length).toBeGreaterThan(5);
  });

  it("spans a wet bulb from below 15 C to above 28 C", () => {
    expect(Math.min(...ok.map((r) => r.Twb_C!))).toBeLessThan(15);
    expect(Math.max(...ok.map((r) => r.Twb_C!))).toBeGreaterThan(28);
  });

  it("cold water rises with the wet bulb, by less than 1 K per K, above it", () => {
    for (let i = 1; i < ok.length; i++) {
      const a = ok[i - 1]!, b = ok[i]!;
      expect(b.Twb_C!).toBeGreaterThan(a.Twb_C!);
      expect(b.coldWater_C!).toBeGreaterThan(a.coldWater_C!);
      expect(b.coldWater_C! - a.coldWater_C!).toBeLessThan(b.Twb_C! - a.Twb_C!);
    }
    for (const r of ok) {
      expect(r.approach_K!).toBeGreaterThan(0);
      expect(r.coldWater_C! - r.Twb_C!).toBeCloseTo(r.approach_K!, 6);
    }
  });

  it("the approach narrows and the duty the fixed tower takes falls", () => {
    for (let i = 1; i < ok.length; i++) {
      expect(ok[i]!.approach_K!).toBeLessThan(ok[i - 1]!.approach_K!);
      expect(ok[i]!.Q_kW!).toBeLessThan(ok[i - 1]!.Q_kW!);
    }
  });
});

describe("merkel chapter, the section on the design wet bulb", () => {
  const s10 = MERKEL_STEPS.find((s) => s.n === 10)!;
  it("cites no number of the record in prose (the table and Example 7 own them)", () => {
    const text = s10.body + (s10.note ?? "");
    for (const r of ok) expect(text).not.toContain(r.Q_kW!.toFixed(2));
  });
  it("points at the utilities chapter and at the live controls", () => {
    expect(s10.note).toContain("chapter on heating and cooling utilities");
    expect(s10.note).toContain("air in T");
    expect(s10.note).toContain("air moisture");
  });
  it("does the hours arithmetic it states: 0.4 % of 8760 h", () => {
    expect(Math.round(0.004 * 8760)).toBe(35);
    expect(s10.body).toContain("about 35 hours");
  });
  it("the page draws the record as Example 7, in the last section, with its origin", () => {
    const SRC = readFileSync("src/ui/methods/MerkelTool.tsx", "utf8");
    expect(SRC).toContain('section("hot-day", 10, bench(exampleHotDay))');
    const ex = SRC.slice(SRC.indexOf("<Example n={7}"));
    expect(ex.indexOf("<OriginMark of=\"engine\" run={recorded} />")).toBeGreaterThan(0);
    expect(ex.indexOf("<HotDayTable />")).toBeGreaterThan(0);
  });
});
