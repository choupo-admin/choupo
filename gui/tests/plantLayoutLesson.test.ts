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

/*---------------------------------------------------------------------------*\
  The plant layout EduTool (DEV.md 4c C75, slice 2), held to the tree.

  What it holds, block by block:
    * the shelf, the kind, the theory anchor and the workspace dispatch;
    * the bench's knobs: the shipped values against the witness's own
      layoutDict, and every override applied to the REAL witness and read
      back ENTRY BY ENTRY -- a knob that moved the wrong item would still run,
      so only reading the file back can see it;
    * the guided moves: each preset's sentence against the witness's own
      geometry (the published sizes from its golden, the declared positions,
      wind, zones and distances from its file), recomputed here by the
      engine's own rules -- the page shows the engine's live answer beside
      the sentence, and this keeps the sentence from drifting away from it;
    * the chapter's arithmetic (plantLayoutMath.ts) run on the witness's
      golden geometry, and held to the engine's findings for every move;
    * the problems' answers, recomputed;
    * the lesson text: nothing quoted, no second person, every equation
      parses, the one provenance sentence, and every engine function it names
      present in PlantLayout.cpp.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import {
  DRUM, LAYOUT_DICT, LAYOUT_WITNESS, PRESETS, ROOM, SHIPPED, entryOccurrence,
  layoutLines, layoutOverrides, witnessLayoutText, type LayoutKnobs,
} from "../src/ui/methods/layoutExercise.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import {
  LAYOUT_SOURCES, PLANT_LAYOUT_LIMITS, PLANT_LAYOUT_OPENING, PLANT_LAYOUT_QUIZ,
  PLANT_LAYOUT_STEPS, SOURCES_PROVENANCE,
} from "../src/ui/methods/plantLayoutLesson.js";
import {
  centreDistance, edgeDistance, leastEastX, pipeStats, pointToFootprint, sectorRows,
  separationRows, zoneRows,
} from "../src/ui/methods/plantLayoutMath.js";
import type { LayoutItem, PlantLayout } from "../src/adapters/SolverAdapter.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const tree = (rel: string): string =>
  readFileSync(new URL(`../../${rel}`, import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ").trim();
const CASE = `tutorials/${LAYOUT_WITNESS}`;

// ---- the witness, read ---------------------------------------------------------

/** The text of one `item`/`nonProcess` entry of a layoutDict: from its own
 *  head line to the next entry's head (or the end of the items list). */
function entry(text: string, id: string): string {
  const head = new RegExp(`^[ \\t]*(?:item|nonProcess)[ \\t]+"${id}"[ \\t]*;`, "m").exec(text);
  if (!head) throw new Error(`no entry ${id}`);
  const rest = text.slice(head.index + head[0].length);
  const next = /^[ \t]*(?:item|nonProcess)[ \t]+"|^\);/m.exec(rest);
  return text.slice(head.index, head.index + head[0].length + (next ? next.index : rest.length));
}
function num(body: string, key: string): number {
  const m = new RegExp(`^[ \\t]*${key}[ \\t]+([-+0-9.eE]+)`, "m").exec(body);
  if (!m) throw new Error(`no ${key}`);
  return Number(m[1]);
}
function word(body: string, key: string): string {
  const m = new RegExp(`^[ \\t]*${key}[ \\t]+([A-Za-z]+)[ \\t]*;`, "m").exec(body);
  if (!m) throw new Error(`no ${key}`);
  return m[1]!;
}
/** A `layout <id> <field> <value>` golden row of the witness. */
function golden(id: string, field: string): number {
  const m = new RegExp(`^layout\\s+${id.replace(/[:.]/g, "\\$&")}\\s+${field}\\s+([-+0-9.eE]+)`, "m")
    .exec(tree(`${CASE}/expected`));
  if (!m) throw new Error(`no golden layout ${id}.${field}`);
  return Number(m[1]);
}

// ---- the engine's rules, recomputed (PlantLayout.cpp; cited in the lesson) -----

interface Item { id: string; x: number; y: number; z: number; dx: number; dy: number;
  dz: number; circle: boolean }
const ITEMS = ["makeupComp", "recycleComp", "converter", "FEHE", "waterCooler",
  "separator", "letdown", "controlRoom"] as const;
function itemsFor(k: LayoutKnobs): Map<string, Item> {
  const m = new Map<string, Item>();
  for (const id of ITEMS) {
    const circle = ["converter", "separator", "letdown"].includes(id);
    m.set(id, { id, x: golden(id, "x"), y: golden(id, "y"), z: golden(id, "z"),
      dx: golden(id, "dx"), dy: golden(id, "dy"), dz: golden(id, "dz"), circle });
  }
  Object.assign(m.get(DRUM)!, { x: k.drumX, y: k.drumY });
  Object.assign(m.get(ROOM)!, { x: k.roomX, y: k.roomY });
  return m;
}
/** clearPlan (PlantLayout.cpp:148), for the shapes the witness carries. */
function clear(a: Item, b: Item): number {
  if (a.circle && b.circle) return Math.hypot(a.x - b.x, a.y - b.y) - a.dx / 2 - b.dx / 2;
  if (!a.circle && !b.circle) {
    const gx = Math.abs(a.x - b.x) - (a.dx + b.dx) / 2;
    const gy = Math.abs(a.y - b.y) - (a.dy + b.dy) / 2;
    if (gx > 0 && gy > 0) return Math.hypot(gx, gy);
    return gx > 0 ? gx : gy > 0 ? gy : Math.max(gx, gy);
  }
  const c = a.circle ? a : b, r = a.circle ? b : a;
  const px = Math.min(Math.max(c.x, r.x - r.dx / 2), r.x + r.dx / 2);
  const py = Math.min(Math.max(c.y, r.y - r.dy / 2), r.y + r.dy / 2);
  return Math.hypot(c.x - px, c.y - py) - c.dx / 2;
}
const KIND: Record<string, string> = { makeupComp: "compressor", recycleComp: "compressor",
  converter: "vessel", separator: "vessel", letdown: "vessel", FEHE: "shellTubeHX",
  waterCooler: "shellTubeHX", controlRoom: "controlRoom" };
/** The witness's separation table, read from its file. */
function rules(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of text.matchAll(/between\s*\(\s*(\w+)\s+(\w+)\s*\)\s*;\s*distance\s+([0-9.]+)\s*m/g))
    out.set([m[1], m[2]].sort().join("|"), Number(m[3]));
  return out;
}
/** Every finding the engine's rules give for these knobs: [kind, a, b]. */
function findings(k: LayoutKnobs): string[] {
  const text = witnessLayoutText();
  const it = itemsFor(k);
  const out: string[] = [];
  const all = [...it.values()];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!, b = all[j]!;
      const c = clear(a, b);
      const vz = Math.min(a.z + a.dz, b.z + b.dz) - Math.max(a.z, b.z);
      if (c < -1e-6 && vz > 1e-6) out.push(`OVERLAP ${a.id} ${b.id}`);
      const req = rules(text).get([KIND[a.id], KIND[b.id]].sort().join("|"));
      if (req === undefined) continue;
      const d = k.measure === "edgeToEdge" ? c : Math.hypot(a.x - b.x, a.y - b.y);
      if (d < req - 1e-6) out.push(`separation ${a.id} ${b.id}`);
    }
  const room = it.get(ROOM)!;
  const halfAngle = num(text.slice(text.indexOf("wind")), "halfAngle");
  const reach = num(text.slice(text.indexOf("wind")), "reach");
  const downwind = (k.windFrom + 180) % 360;
  for (const rel of ["makeupComp", "recycleComp", "separator", "letdown"]) {
    const r = it.get(rel)!;
    const vx = room.x - r.x, vy = room.y - r.y, d = Math.hypot(vx, vy);
    let b = (Math.atan2(vx, vy) * 180) / Math.PI; if (b < 0) b += 360;
    let off = b - downwind; while (off > 180) off -= 360; while (off < -180) off += 360;
    if (d <= reach && Math.abs(off) <= halfAngle) out.push(`downwind ${rel}`);
    //  The zone envelopes (pointToFootprint, PlantLayout.cpp:187, for a box).
    const body = entry(text, rel);
    for (const z of body.matchAll(/zone\s+(\d);\s*radius\s+([0-9.]+)\s*m;\s*height\s+([0-9.]+)\s*m/g)) {
      const gx = Math.max(0, Math.abs(r.x - room.x) - room.dx / 2);
      const gy = Math.max(0, Math.abs(r.y - room.y) - room.dy / 2);
      const dPlan = Math.hypot(gx, gy);
      const vzz = Math.min(r.z + Number(z[3]), room.z + room.dz) - Math.max(r.z, room.z);
      if (dPlan < Number(z[2]) - 1e-6 && vzz > 1e-6) out.push(`zone${z[1]} ${rel}`);
    }
  }
  return out;
}

// ---- the registry -----------------------------------------------------------------

describe("plant layout: the shelf, the kind and the dispatch", () => {
  const t = METHOD_TOOLS.find((m) => m.id === "plant-layout");
  it("is a live construction on the Process design & economics shelf", () => {
    expect(t?.status).toBe("live");
    expect(t?.kind).toBe("construction");
    expect(t?.discipline).toBe("Process design & economics");
    expect(t?.theory).toBe("ch:size-vessel");
  });
  it("the workspace renders it", () => {
    expect(tree("gui/src/ui/MethodsWorkspace.tsx"))
      .toContain('tool === "plant-layout" ? <PlantLayoutTool />');
  });
  it("names a witness the bundled corpus carries, with a layoutDict", () => {
    expect(tutorialByName(LAYOUT_WITNESS)?.files.rawFiles?.[LAYOUT_DICT]).toBeDefined();
  });
});

// ---- the bench's knobs --------------------------------------------------------------

describe("plant layout: the knobs and the overrides", () => {
  const text = tree(`${CASE}/${LAYOUT_DICT}`);
  it("the shipped knobs are the witness's own declarations", () => {
    expect(witnessLayoutText()).toBe(text);
    expect(num(entry(text, DRUM), "x")).toBe(SHIPPED.drumX);
    expect(num(entry(text, DRUM), "y")).toBe(SHIPPED.drumY);
    expect(num(entry(text, ROOM), "x")).toBe(SHIPPED.roomX);
    expect(num(entry(text, ROOM), "y")).toBe(SHIPPED.roomY);
    expect(num(text, "from")).toBe(SHIPPED.windFrom);
    expect(word(text, "measure")).toBe(SHIPPED.measure);
  });
  it("every override lands in its own entry, and moves nothing else", () => {
    const k: LayoutKnobs = { drumX: 61.25, drumY: -7.5, roomX: 81, roomY: 22,
      windFrom: 45, measure: "centreToCentre" };
    const out = methodCase(LAYOUT_WITNESS, layoutOverrides(k)).rawFiles![LAYOUT_DICT]!;
    expect(num(entry(out, DRUM), "x")).toBe(61.25);
    expect(num(entry(out, DRUM), "y")).toBe(-7.5);
    expect(num(entry(out, ROOM), "x")).toBe(81);
    expect(num(entry(out, ROOM), "y")).toBe(22);
    expect(num(out, "from")).toBe(45);
    expect(word(out, "measure")).toBe("centreToCentre");
    for (const id of ITEMS.filter((i) => i !== DRUM && i !== ROOM))
      expect(entry(out, id), id).toBe(entry(text, id));
    //  The units stay the file's.
    expect(entry(out, DRUM)).toMatch(/^\s*x\s+61\.25 m;/m);
    expect(out).toMatch(/^\s*from\s+45 deg;/m);
  });
  it("the occurrence is found from the entry, and an absent entry refuses", () => {
    expect(entryOccurrence(text, DRUM, "x")).toBe(7);
    expect(entryOccurrence(text, "makeupComp", "x")).toBe(1);
    expect(() => entryOccurrence(text, "noSuchItem", "x")).toThrow(/noSuchItem/);
  });
  it("keeps the engine's layout lines and drops the summary count", () => {
    const log = "header\n[layout] `a` (vessel) and `b` (vessel) stand 1 m apart\n"
      + "[layout] system/layoutDict: 8 item(s) placed\n"
      + "ERROR: layoutDict: `a` and `b` OVERLAP: x\n";
    expect(layoutLines(log)).toEqual([
      "[layout] `a` (vessel) and `b` (vessel) stand 1 m apart",
      "ERROR: layoutDict: `a` and `b` OVERLAP: x"]);
    expect(layoutLines(null)).toEqual([]);
  });
  it("reads the browser's log too, where the worker marks every stderr line", () => {
    //  The engine's `[layout]` announcements go to stderr (PlantLayout.cpp's
    //  announce), and public/workers/solverWorker.js prefixes each such line
    //  with `[stderr] `.  With the mark kept, the separator finding was
    //  dropped and only the refusal reached the page.
    const log = "header\n[stderr] [layout] `a` (vessel) and `b` (vessel) stand 1 m apart\n"
      + "[layout] system/layoutDict: 8 item(s) placed\n"
      + "[stderr] ERROR: layoutDict: `a` and `b` OVERLAP: x\n";
    expect(layoutLines(log)).toEqual([
      "[layout] `a` (vessel) and `b` (vessel) stand 1 m apart",
      "ERROR: layoutDict: `a` and `b` OVERLAP: x"]);
  });
});

// ---- the guided moves -------------------------------------------------------------

describe("plant layout: each guided move says what the engine's rules give", () => {
  const byId = (id: string) => PRESETS.find((p) => p.id === id)!;
  it("the shipped plan's one finding is the golden one", () => {
    expect(findings(byId("shipped").knobs)).toEqual(["separation separator letdown"]);
    const it0 = itemsFor(SHIPPED);
    expect(clear(it0.get("separator")!, it0.get(DRUM)!))
      .toBeCloseTo(golden("separation:separator:letdown", "value"), 6);
  });
  it("move 2 clears it (about 4.4 m)", () => {
    expect(findings(byId("drum-moved").knobs)).toEqual([]);
    const it2 = itemsFor(byId("drum-moved").knobs);
    expect(clear(it2.get("separator")!, it2.get(DRUM)!)).toBeCloseTo(4.3941, 3);
  });
  it("move 3 is an overlap, which the engine refuses", () => {
    expect(findings(byId("drum-overlap").knobs)).toContain("OVERLAP separator letdown");
  });
  it("move 4: 3.5 m centre to centre, still short", () => {
    expect(findings(byId("centre").knobs)).toEqual(["separation separator letdown"]);
  });
  it("move 5: the control room, unmoved, downwind of both compressors", () => {
    expect(findings(byId("wind-ne").knobs).filter((f) => f.startsWith("downwind")))
      .toEqual(["downwind makeupComp", "downwind recycleComp"]);
    expect(findings(SHIPPED).filter((f) => f.startsWith("downwind"))).toEqual([]);
  });
  it("move 6: downwind of the separator and the drum, short of 30 m to four process items", () => {
    const f = findings(byId("room-downwind").knobs);
    expect(f.filter((x) => x.startsWith("downwind")))
      .toEqual(["downwind separator", "downwind letdown"]);
    expect(f.filter((x) => x.startsWith("separation") && x.includes(ROOM))).toHaveLength(4);
  });
  it("move 7: inside the make-up compressor's zone 2, short of 30 m to four process items", () => {
    const f = findings(byId("room-zone").knobs);
    expect(f.filter((x) => x.startsWith("zone"))).toEqual(["zone2 makeupComp"]);
    expect(f.filter((x) => x.startsWith("separation") && x.includes(ROOM))).toHaveLength(4);
  });
});

// ---- the chapter's arithmetic, on the witness ------------------------------------------

const KIND_OF: Record<string, string> = { ...KIND };
function layoutFor(k: LayoutKnobs): PlantLayout {
  const text = witnessLayoutText();
  const wtext = text.slice(text.indexOf("wind"));
  const items = ITEMS.map((id) => {
    const g = (f: string): string => {
      const m = new RegExp(`^layout\\s+${id}\\s+${f}\\s+(\\S+)`, "m").exec(tree(`${CASE}/expected`));
      if (!m) throw new Error(`no golden ${id}.${f}`);
      return m[1]!;
    };
    const moved = id === DRUM ? { x: k.drumX, y: k.drumY } : id === ROOM ? { x: k.roomX, y: k.roomY } : null;
    const body = entry(text, id);
    const zones = [...body.matchAll(/zone\s+(\d);\s*radius\s+([0-9.]+)\s*m;\s*height\s+([0-9.]+)\s*m/g)]
      .map((z) => ({ zone: Number(z[1]), radius: Number(z[2]), height: Number(z[3]) }));
    return {
      id, nonProcess: id === ROOM, kind: KIND_OF[id]!, sector: "",
      shape: g("shape"), orientation: g("orientation"), footprintFrom: g("footprintFrom"),
      x: moved?.x ?? Number(g("x")), y: moved?.y ?? Number(g("y")), z: Number(g("z")),
      dx: Number(g("dx")), dy: Number(g("dy")), dz: Number(g("dz")),
      ...(id === ROOM ? { ignition: "ordinary electrical equipment" } : {}),
      ...(zones.length > 0 ? { release: { source: "", reason: "", zones } } : {}),
    } as LayoutItem;
  });
  const rule = [...text.matchAll(/between\s*\(\s*(\w+)\s+(\w+)\s*\)\s*;\s*distance\s+([0-9.]+)\s*m/g)]
    .map((m) => ({ a: m[1]!, b: m[2]!, distance: Number(m[3]) }));
  return {
    items, areas: [], findings: [], unplaced: [], internal: [],
    separation: [{ source: "", reason: "", measure: k.measure, rules: rule }],
    wind: { from: k.windFrom, planNorth: num(wtext, "planNorth"), halfAngle: num(wtext, "halfAngle"),
      reach: num(wtext, "reach"), source: "", reason: "" },
  } as PlantLayout;
}

describe("plant layout: the chapter's arithmetic reproduces the engine's rules on every move", () => {
  const sep = (L: PlantLayout) => L.items.find((i) => i.id === "separator")!;
  const drum = (L: PlantLayout) => L.items.find((i) => i.id === DRUM)!;
  it("edge distance of the shipped pair is the golden finding", () => {
    const L = layoutFor(SHIPPED);
    expect(edgeDistance(sep(L), drum(L))).toBeCloseTo(golden("separation:separator:letdown", "value"), 6);
    expect(centreDistance(sep(L), drum(L))).toBeCloseTo(3.5, 9);
    expect(edgeDistance(sep(L), drum(L))).toBeCloseTo(3.5 - (sep(L).dx + drum(L).dx) / 2, 9);
  });
  it("the least x of the drum: edge to edge and centre to centre", () => {
    const L = layoutFor(SHIPPED);
    const xe = leastEastX(sep(L), drum(L), 4, "edgeToEdge");
    expect(xe.toFixed(2)).toBe("61.61");
    expect(leastEastX(sep(L), drum(L), 4, "centreToCentre")).toBe(60);
    expect(xe - 60).toBeCloseTo((sep(L).dx + drum(L).dx) / 2, 9);
    //  the draft's two terms (PlantLayout.cpp, draft): the declared separation governs
    const g = Math.max(sep(L).dx, sep(L).dy, drum(L).dx, drum(L).dy);
    const xGap = sep(L).x + sep(L).dx / 2 + g + drum(L).dx / 2;
    expect(xGap).toBeLessThan(xe);
    expect(Math.ceil(xe * 100 - 1e-9) / 100).toBe(61.61);
  });
  for (const p of PRESETS) {
    it(`move ${p.id}: separations, sector and zone verdicts equal the engine's rules`, () => {
      const L = layoutFor(p.knobs);
      const want = findings(p.knobs);
      const short = separationRows(L).filter((r) => r.short).map((r) => `separation ${r.a} ${r.b}`);
      const pairKey = (a: string, b: string): string => [a, b].sort().join(" ");
      expect(short.map((r) => pairKey(r.split(" ")[1]!, r.split(" ")[2]!)).sort())
        .toEqual(want.filter((w) => w.startsWith("separation"))
          .map((w) => pairKey(w.split(" ")[1]!, w.split(" ")[2]!)).sort());
      const sector = sectorRows(L.items, L.wind!).filter((r) => r.announced).map((r) => r.release).sort();
      expect(sector).toEqual(want.filter((w) => w.startsWith("downwind")).map((w) => w.split(" ")[1]!).sort());
      const zones = zoneRows(L.items).filter((r) => r.inside).map((r) => r.release).sort();
      expect(zones).toEqual(want.filter((w) => w.startsWith("zone")).map((w) => w.split(" ")[1]!).sort());
    });
  }
  it("pointToFootprint: a box, a circle and the inside of a footprint", () => {
    const room = layoutFor(SHIPPED).items.find((i) => i.id === ROOM)! as LayoutItem;
    expect(pointToFootprint(room.x, room.y, room)).toBe(0);
    expect(pointToFootprint(room.x + room.dx / 2 + 3, room.y, room)).toBeCloseTo(3, 9);
    const sepItem = sep(layoutFor(SHIPPED));
    expect(pointToFootprint(sepItem.x + 5, sepItem.y, sepItem)).toBeCloseTo(5 - sepItem.dx / 2, 9);
  });
});

describe("plant layout: pipes and plot, the golden rows the examples sum", () => {
  const rows = tree(`${CASE}/expected`);
  const lengths = [...rows.matchAll(/^layout\s+pipe:\S+\s+length\s+([-+0-9.eE]+)/gm)].map((m) => Number(m[1]));
  it("the pipe lengths sum to the engine's total", () => {
    expect(lengths.length).toBe(golden("summary", "pipes"));
    expect(lengths.reduce((a, b) => a + b, 0)).toBeCloseTo(golden("summary", "pipeLength"), 6);
    const L = { pipes: lengths.map((length, i) => ({ id: `pipe:p${i}`, stream: `p${i}`, length })) } as unknown as PlantLayout;
    const st = pipeStats(L)!;
    expect(st.total).toBeCloseTo(golden("summary", "pipeLength"), 6);
    expect(st.longest[0]!.length).toBe(Math.max(...lengths));
    expect(pipeStats({ pipes: [] } as unknown as PlantLayout)).toBeNull();
  });
  it("the footprint share is the quotient of two golden rows", () => {
    const f = golden("plot", "footprintArea") / golden("plot", "plotArea");
    expect(f).toBeGreaterThan(0.1);
    expect(f).toBeLessThan(0.2);
  });
});

describe("plant layout: the problems' answers", () => {
  const q = (id: string) => PLANT_LAYOUT_QUIZ.find((x) => x.id === id)!;
  const ans = (id: string): string => q(id).options[q(id).correct]!;
  it("measure-word: 4 - (3 + 1)/2 = 2 m", () => { expect(ans("measure-word")).toBe("2.0 m"); expect(4 - (3 + 1) / 2).toBe(2); });
  it("wind: the options against the sector rule", () => {
    const w = { from: 90, planNorth: 0, halfAngle: 30, reach: 60, source: "", reason: "" };
    const at = (x: number, y: number): LayoutItem[] => [
      { id: "r", release: { source: "", reason: "", zones: [] }, x: 0, y: 0 } as unknown as LayoutItem,
      { id: "i", ignition: "x", x, y } as unknown as LayoutItem];
    const hit = (x: number, y: number): boolean => sectorRows(at(x, y), w)[0]!.announced;
    expect([hit(-40, 10), hit(-40, -30), hit(40, 0), hit(-80, 0)]).toEqual([true, false, false, false]);
    expect(ans("wind")).toBe("(-40, 10)");
  });
  it("short-distance: 56 + (2.668 + 0.544)/2 + 4 = 61.61 m", () => {
    expect(56 + (2.668 + 0.544) / 2 + 4).toBeCloseTo(61.606, 3);
    expect(ans("short-distance")).toBe("61.61 m");
    expect(60 - 56 - (2.668 + 0.544) / 2).toBeCloseTo(2.394, 3);
  });
  it("plot-share: 3 000 / 25 000 = 12 %", () => { expect(3000 / 25000).toBeCloseTo(0.12, 12); expect(ans("plot-share")).toBe("12 %"); });
  it("zone-distance: a 15 x 10 m room 10 m east of the axis is 2.5 m away, inside r = 4.5 m", () => {
    const room = { shape: "box", orientation: "alongX", x: 10, y: 0, dx: 15, dy: 10 } as unknown as LayoutItem;
    expect(pointToFootprint(0, 0, room)).toBe(2.5);
    expect(ans("zone-distance")).toBe("2.5 m, inside");
  });
  it("the correct options do not all sit in one position", () => {
    expect(new Set(PLANT_LAYOUT_QUIZ.map((x) => x.correct)).size).toBeGreaterThanOrEqual(3);
  });
});

// ---- the lesson text ------------------------------------------------------------------

const all = prose(PLANT_LAYOUT_STEPS.map((s) => `${s.title} ${s.body} ${s.note ?? ""}`).join(" "));
const everything = prose([
  PLANT_LAYOUT_OPENING, SOURCES_PROVENANCE, all,
  ...PLANT_LAYOUT_LIMITS.map((l) => `${l.title} ${l.body}`),
  ...PLANT_LAYOUT_QUIZ.map((x) => `${x.q} ${x.options.join(" ")} ${x.feedback}`),
  ...LAYOUT_SOURCES.map((s) => `${s.cite} ${s.used}`),
  ...PRESETS.map((p) => `${p.label} ${p.expect}`),
].join(" "));

describe("plant layout: the lesson text", () => {
  it("quotes nothing", () => {
    expect(all).not.toMatch(/["“”]/);
    for (const l of PLANT_LAYOUT_LIMITS) expect(l.body).not.toMatch(/["“”]/);
    for (const s of LAYOUT_SOURCES) expect(`${s.cite} ${s.used}`).not.toMatch(/["“”]/);
  });
  it("addresses no reader: no second person in any string of the chapter", () => {
    expect(everything).not.toMatch(/\byou(r|rs|rself|rselves)?\b/i);
    for (const f of ["PlantLayoutTool.tsx", "plantLayoutLesson.ts", "layoutExercise.ts", "plantLayoutMath.ts"])
      expect(tree(`gui/src/ui/methods/${f}`), f).not.toMatch(/\byou(r|rs|rself|rselves)?\b/i);
  });
  it("every equation parses and every symbol is glossed", () => {
    for (const s of PLANT_LAYOUT_STEPS) {
      if (s.formula) expect(texParses(s.formula), `step ${s.n}`).toBe(true);
      for (const d of s.derivation ?? []) if (d.eq) expect(texParses(d.eq), `step ${s.n} derivation`).toBe(true);
      for (const g of s.where ?? []) expect(texParses(g.sym), `step ${s.n} ${g.sym}`).toBe(true);
    }
  });
  it("states its provenance once: the directive consulted, the tables named and not used", () => {
    expect(SOURCES_PROVENANCE).toMatch(/^Directive 1999\/92\/EC was consulted/);
    expect(SOURCES_PROVENANCE).toMatch(/no distance, extent or angle of this chapter comes from them/);
    expect(everything).not.toMatch(/NOT READ|not read/);
    expect(LAYOUT_SOURCES.find((s) => s.id === "atex-1999-92")).toBeDefined();
  });
  it("names the pipe LENGTH and claims no pipe cost (C80)", () => {
    expect(all).not.toMatch(/Choupo computes no pipe length/);
    expect(all).toMatch(/publishes each pipe's length/);
    expect(all).toMatch(/pressure drop and pipe cost lie outside the layout block/);
    expect(all).not.toMatch(/pipe cost (is|of) [0-9]/i);
    const record = tree("docs/design/a-plant-layout-is-declared-and-checked.md");
    expect(record).toMatch(/## 11\. Slice 3 -- the pipes/);
    expect(record).toMatch(/NO pressure drop\s+and NO cost/);
  });
  it("names no line number of the engine, and every engine function it names is in PlantLayout.cpp", () => {
    expect(all).not.toMatch(/PlantLayout\.cpp:\d/);
    const src = tree("src/postProcessing/layout/PlantLayout.cpp");
    for (const fn of ["clearPlan", "pointToFootprint", "verticalOverlap", "planBearing", "wrap180", "segLength"]) {
      expect(all, fn).toContain(fn);
      expect(src, fn).toMatch(new RegExp(`\\b${fn}\\(`));
    }
    expect(src).toMatch(/std::string draft\(/);
    expect(all).toContain("the function draft");
    expect(src).toContain("std::ceil(x * 100.0");
    expect(src).toContain("w.fromDeg + 180.0");
    expect(src).toContain("it.dx = D; it.dy = D; it.dz = L");
    expect(tree("src/core/AdvisorySummary.H")).toContain('category == "layout" ? "PLANT LAYOUT"');
    expect(all).toContain("PLANT LAYOUT");
  });
  it("is a handbook chapter: no lead, no prediction, no anchor words", () => {
    const tool = tree("gui/src/ui/methods/PlantLayoutTool.tsx");
    expect(tool).toContain('form: "handbook"');
    expect(tool).not.toMatch(/predict|data-waits-for-prediction|lead:/);
    expect(tool).toContain('setActiveMethodTool("gmp-layout")');
  });
});
