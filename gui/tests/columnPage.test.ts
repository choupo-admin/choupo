/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
//  The column page's view-model (C589): what is drawn for which parts, what a
//  missing part leaves out and says, and the published numbers untouched.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { columnPage, spread, type ColumnPage, type ColumnPageInput } from "../src/case/columnPage.js";

//  The `columnParts` block of a real column28 run (native engine): a decanter
//  column (column28) and a drum column (recovery).
const cp = JSON.parse(readFileSync(new URL("./fixtures/column28.columnParts.json", import.meta.url), "utf-8"));

const unit = (operation: object = {}, more: object = {}) =>
  ({ in: ["feed"], outputs: ["top", "bot"], operation: { nStages: 9, feedStage: 4, ...operation }, ...more });
const stream = (name: string, vf = 0) =>
  ({ name, role: "product" as const, F: 0.001, T: 340, P: 101325, vf, F_mass: 0.03, composition: { water: 1 } });
const utility = (port: string, kg_s: number) => ({ unit: "c", port, tier: port === "condenser" ? "cooling" : "heating",
  utility: port === "condenser" ? "coolingWater" : "steamLP", duty_kW: 40, T: 346, kg_s, MW: 0.04, eur_h: 1, allocated: kg_s > 0 });
const ran = (more: Partial<ColumnPageInput> = {}): ColumnPageInput => ({
  name: "c", type: "distillationColumn", unit: unit(),
  kpis: { nStages: 9, R: 1.5, Q_condenser_kW: -37.2, Q_reboiler_kW: 40 },
  ports: { feed: stream("feed"), top: stream("top"), bot: stream("bot") },
  columnParts: cp.recovery, utilities: [utility("condenser", 0.89), utility("reboiler", 0.018)],
  componentMolarMass: { benzene: 78.11, ethanol: 46.07, water: 18.015 }, ...more,
});
const ids = (p: ColumnPage) => p.streams.map((s) => s.id);
const get = (p: ColumnPage, id: string) => p.streams.find((s) => s.id === id)!;

describe("columnPage (C589)", () => {
  it("a drum column: every stream once, in the plant's order, with the published states", () => {
    const p = columnPage(ran())!;
    expect(ids(p)).toEqual(["in:feed", "overhead", "condensate", "reflux", "distillate",
      "sumpLiquid", "boilup", "bottoms", "condenserUtility", "reboilerUtility"]);
    expect(p.receiver?.kind).toBe("refluxDrum");
    for (const n of ["overhead", "condensate", "reflux", "sumpLiquid", "boilup"])
      expect(get(p, n).state).toBe(cp.recovery.streams[n]);        // the engine's own record, not a copy
    expect(p.exchangers.map((e) => e.duty)).toEqual([-37.2, 40]);
    expect(get(p, "in:feed").stage).toBe(4);
  });

  it("units: mass flow in kg/s (published, or F x M as the Streams table); a utility has mass only", () => {
    const p = columnPage(ran())!;
    expect(get(p, "bottoms").mass).toBe(0.03);
    const o = cp.recovery.streams.overhead;
    const M = 78.11 * o.composition.benzene + 46.07 * o.composition.ethanol + 18.015 * o.composition.water;
    expect(get(p, "overhead").mass).toBeCloseTo(o.F * M, 12);
    expect(get(p, "condenserUtility")).toMatchObject({ name: "coolingWater", mass: 0.89, tier: "cooling" });
    expect(get(p, "condenserUtility").state).toBeUndefined();
    expect(p.notes.join(" ")).toContain("not its temperatures");
    //  no molar masses published: no mass flow is made up
    const q = columnPage(ran({ componentMolarMass: undefined }))!;
    expect(get(q, "overhead").mass).toBeUndefined();
  });

  it("a decanter: two named layers, the returned one leaves by its own side", () => {
    const u = (reflux: string) => unit({ condenser: { type: "decanter", T: "298 K", reflux } });
    const org = columnPage(ran({ columnParts: cp.column28, unit: u("organic") }))!;
    expect(org.receiver).toEqual({ kind: "decanter", layers: ["organic", "aqueous"] });
    const aq = columnPage(ran({ columnParts: cp.column28, unit: u("aqueous") }))!;
    expect(get(org, "reflux").pipes).not.toEqual(get(aq, "reflux").pipes);
  });

  it("a partial condenser draws the product from the top of the drum and says stage 1 is the condenser", () => {
    const part = { ...cp.recovery, parts: cp.recovery.parts.map((x: any) =>
      (x.kind === "condenser" ? { ...x, variant: "partial" } : x)) };
    const p = columnPage(ran({ columnParts: part }))!;
    expect(p.exchangers[0]!.title).toBe("Partial condenser");
    expect(p.facts.partial).toBe(true);
    expect(get(p, "distillate").pipes[0]![0]![1]).toBeLessThan(get(p, "reflux").pipes[0]![0]![1]);
  });

  it("before a run: the structure of the dictionary, no number at all", () => {
    const p = columnPage(ran({ kpis: {}, columnParts: undefined, utilities: [] }))!;
    expect(p.hasRun).toBe(false);
    expect(ids(p)).toContain("reflux");
    expect(p.receiver?.kind).toBe("refluxDrum");
    expect(p.streams.every((s) => s.state === undefined && s.mass === undefined)).toBe(true);   // the ports' seeds are not shown
    expect(p.exchangers.every((e) => e.duty === undefined)).toBe(true);
    expect(p.notes).toEqual(["Run the case to see the values, then open this page again from the flowsheet."]);
  });

  it("missing parts are left out and the reason is said", () => {
    //  total reflux: no product named by any part, no feed declared
    const noProd = { ...cp.recovery, parts: cp.recovery.parts.map((x: any) =>
      ({ ...x, out: x.out.filter((o: string) => !o.startsWith("product:")) })) };
    const tr = columnPage(ran({ columnParts: noProd, unit: { operation: { nStages: 11 } } }))!;
    expect(ids(tr)).not.toContain("distillate");
    expect(ids(tr)).not.toContain("in:feed");
    expect(tr.notes[0]).toContain("Total reflux");
    //  a feed on the reboiler stage: no bottom streams
    const { sumpLiquid: _s, boilup: _b, ...top } = cp.recovery.streams;
    const fb = columnPage(ran({ columnParts: { ...cp.recovery, streams: top } }))!;
    expect(get(fb, "boilup").state).toBeUndefined();
    expect(fb.notes[0]).toContain("no sump liquid");
    //  a packed bed: parts, no streams
    expect(columnPage(ran({ columnParts: { ...cp.recovery, streams: {} } }))!.notes[0]).toContain("no states");
    //  a shortcut column: no parts, so no drum; and a duty nobody serves has no flow
    const sc = columnPage(ran({ type: "shortcutColumn", columnParts: undefined, utilities: [utility("condenser", 0)] }))!;
    expect(sc.receiver).toBeUndefined();
    expect(sc.notes[0]).toContain("shortcut");
    expect(get(sc, "condenserUtility").mass).toBeUndefined();
  });

  it("an absorber has four ports and no exchangers; another unit has no column page", () => {
    const p = columnPage(ran({ type: "absorber", columnParts: undefined, unit: { in: ["gas", "wash"], outputs: ["clean", "rich"] } }))!;
    expect(ids(p).sort()).toEqual(["in:gas", "in:wash", "out:clean", "out:rich"]);
    expect(p.exchangers).toEqual([]);
    const yOf = (id: string) => get(p, id).label.y;
    expect(yOf("in:wash")).toBeLessThan(yOf("in:gas"));       // counter-current: liquid in at the top
    expect(yOf("out:clean")).toBeLessThan(yOf("out:rich"));
    expect(columnPage(ran({ type: "flash" }))).toBeNull();
  });

  it("nozzles keep the stage order and stay apart", () => {
    const y = spread([8, 2, 8], 40, 160, 345);               // column28's three feeds
    expect(y[1]!).toBeLessThan(y[0]!);
    expect(y[2]! - y[0]!).toBeCloseTo(40, 9);
    const crowded = spread([40, 40, 39, 1, 1, 1, 1], 40, 160, 345);
    expect(Math.min(...crowded)).toBeGreaterThanOrEqual(160 - 1e-9);
    expect(Math.max(...crowded)).toBeLessThanOrEqual(345 + 1e-9);
    expect(spread([], 10, 0, 1)).toEqual([]);
  });

  it("no two label boxes of a three-feed, two-draw column overlap", () => {
    const u = { in: ["a", "b", "c"], outputs: ["top", "bot", "d1", "d2"], operation: { nStages: 40,
      feeds: [{ stream: "a", stage: 8 }, { stream: "b", stage: 2 }, { stream: "c", stage: 8 }],
      sideDraws: [{ stage: 13, phase: "liquid" }, { stage: 14, phase: "vapor" }] } };
    const p = columnPage(ran({ unit: u, kpis: { nStages: 40 } }))!;
    const box = p.streams.map((s) => ({ id: s.id, x0: s.label.end ? s.label.x - 150 : s.label.x,
      x1: s.label.end ? s.label.x : s.label.x + 150, y0: s.label.y - 34, y1: s.label.y }));
    for (const a of box) for (const b of box) if (a.id < b.id)
      expect(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `${a.id} / ${b.id}`).toBe(true);
  });
});
