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
  The GMP interior chapter (DEV.md 4c C101; handbook form, C535), held to the tree.

  What it holds, block by block:
    * the shelf, the kind, the dispatch, and the links both ways with the
      plant-layout page;
    * the teaching building: the page's copy is the committed file, the host
      tutorial declares no layoutDict of its own (the copy adds one, it never
      replaces one), every room an edit names is in it, every edit lands
      exactly once, and an absent or ambiguous edit refuses;
    * THE ENGINE, NATIVELY: the building as designed, and every guided move
      of every part, built with the page's own functions into the exact file
      map the browser worker receives, run by this checkout's choupoSolve --
      and the finding ids it publishes EQUAL the move's declared list (or it
      refuses with the declared message).  The sentence beside the engine's
      live answer on the page therefore cannot drift from it;
    * the chapter's own arithmetic (gmpLayoutMath.ts), against that run: the
      pressure chain, the margins across the doors and of the airlocks, the
      clear distance, the escape walk, and the numbers the problems quote;
    * the lesson text: nothing quoted, every equation parses, no second
      person, and every rule a note names is a finding of that name in the
      engine source.
\*---------------------------------------------------------------------------*/

import { spawnSync } from "node:child_process";
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { serialiseCase } from "../src/adapters/WasmAdapter.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import {
  AS_DESIGNED, GMP_HOST, GMP_LAYOUT_DICT, GMP_TEACHING_FILE, GMP_WITNESS, KNOBS, MOVES,
  TEACHING_LAYOUT, applyEdit, buildingLines, gmpCase, gmpCaseRaw, roomSpan,
  type GmpMove, type GmpPart,
} from "../src/ui/methods/gmpLayoutExercise.js";
import {
  GMP_LAYOUT_LIMITS, GMP_LAYOUT_OPENING, GMP_LAYOUT_QUIZ, GMP_LAYOUT_STEPS, GMP_SOURCES,
  GMP_SOURCES_PROVENANCE,
} from "../src/ui/methods/gmpLayoutLesson.js";
import {
  airlockRows, chainRows, doorRows, escapeReach, gownWalk, rankOf, roomGap,
} from "../src/ui/methods/gmpLayoutMath.js";
import { shapeBuilding, type GmpBuilding } from "../src/adapters/buildingPayload.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tree = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ").trim();
const PARTS = Object.keys(MOVES) as GmpPart[];

// ---- the registry -----------------------------------------------------------------

describe("GMP interior: the shelf, the kind and the dispatch", () => {
  const t = METHOD_TOOLS.find((m) => m.id === "gmp-layout");
  it("is a live construction on the Process design & economics shelf", () => {
    expect(t?.status).toBe("live");
    expect(t?.kind).toBe("construction");
    expect(t?.discipline).toBe("Process design & economics");
  });
  it("the workspace renders it", () => {
    expect(tree("gui/src/ui/MethodsWorkspace.tsx"))
      .toContain('tool === "gmp-layout" ? <GmpLayoutTool />');
  });
  it("links to the plant-layout page, and the plant-layout page links back", () => {
    expect(tree("gui/src/ui/methods/GmpLayoutTool.tsx"))
      .toContain('setActiveMethodTool("plant-layout")');
    expect(tree("gui/src/ui/methods/PlantLayoutTool.tsx"))
      .toContain('setActiveMethodTool("gmp-layout")');
  });
  it("sends the reader to a witness the bundled corpus carries, with a building", () => {
    const w = tutorialByName(GMP_WITNESS)?.files.rawFiles?.[GMP_LAYOUT_DICT];
    expect(w).toBeDefined();
    expect(w!).toMatch(/^building\s*$/m);
  });
});

// ---- the teaching building and its edits ------------------------------------------

describe("GMP interior: the teaching building and its edits", () => {
  it("is the committed file, and the host has no layoutDict of its own", () => {
    expect(TEACHING_LAYOUT).toBe(tree(GMP_TEACHING_FILE));
    expect(tutorialByName(GMP_HOST)?.files.rawFiles?.[GMP_LAYOUT_DICT]).toBeUndefined();
    expect(gmpCaseRaw([])[GMP_LAYOUT_DICT]).toBe(TEACHING_LAYOUT);
  });
  it("finds a room's whole entry, nested braces included", () => {
    const [a, b] = roomSpan(TEACHING_LAYOUT, "sprayDrying");
    const e = TEACHING_LAYOUT.slice(a, b);
    expect(e).toMatch(/^\{ room sprayDrying;/);
    expect(e).toContain("atex { zone 1;");
    expect(e.endsWith("} }")).toBe(true);
    expect(() => roomSpan(TEACHING_LAYOUT, "noSuchRoom")).toThrow(/noSuchRoom/);
  });
  it("every move's edits land exactly once, and change the file", () => {
    for (const p of PARTS)
      for (const m of MOVES[p]) {
        const out = gmpCaseRaw(m.edits)[GMP_LAYOUT_DICT]!;
        expect(out, `${p}/${m.id}`).not.toBe(TEACHING_LAYOUT);
      }
    for (const k of Object.values(KNOBS))
      expect(gmpCaseRaw([k!.edit(k!.shipped)])[GMP_LAYOUT_DICT]).toBe(TEACHING_LAYOUT);
  });
  it("an edit that misses, or that matches twice, refuses by name", () => {
    expect(() => applyEdit(TEACHING_LAYOUT, { from: "grade Q;", to: "x" })).toThrow(/not found/);
    expect(() => applyEdit(TEACHING_LAYOUT, { from: "grade D;", to: "x" }))
      .toThrow(/more than once/);
    expect(() => applyEdit(TEACHING_LAYOUT, { room: "warehouse", from: "grade D;", to: "x" }))
      .toThrow(/room `warehouse`/);
  });
  it("keeps the engine's building lines, the browser's stderr prefix removed, and drops the room-table heading", () => {
    const log = "x\n[building] teaching OSD block: 17 room(s) on 2 floor(s), 1 m2\n"
      + "[stderr] [building] pressure cascade: `a` ...\n"
      + "ERROR: layoutDict building: connection a -- b: a door joins\n";
    expect(buildingLines(log)).toEqual([
      "[building] pressure cascade: `a` ...",
      "ERROR: layoutDict building: connection a -- b: a door joins"]);
  });
});

// ---- the engine, natively ------------------------------------------------------------

interface Run { status: number | null; out: string; err: string;
  findings: string[] | null; building: Record<string, unknown> | null }

function runNative(edits: GmpMove["edits"]): Run {
  const bin = join(REPO, "choupoSolve");
  expect(existsSync(bin), `${bin} is absent -- run \`make all\` at the repository `
    + "root; this test runs the native engine and must not skip").toBe(true);
  const dir = mkdtempSync(join(tmpdir(), "choupo-c101-"));
  try {
    for (const [rel, body] of Object.entries(serialiseCase(gmpCase(edits)))) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), body);
    }
    const r = spawnSync(bin, [dir],
      { cwd: REPO, encoding: "utf-8", maxBuffer: 256 * 1024 * 1024 });
    const out = r.stdout ?? "";
    const m = /<<<Choupo:result-begin>>>\s*\n([\s\S]*?)\n<<<Choupo:result-end>>>/.exec(out);
    const json = m ? JSON.parse(m[1]!) as { building?: { findings: { id: string }[] } } : null;
    const b = json?.building ?? null;
    return { status: r.status, out, err: r.stderr ?? "",
      findings: b ? b.findings.map((f) => f.id).sort() : null,
      building: b as Record<string, unknown> | null };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("GMP interior: every move, run by the native engine", () => {
  it("the building as designed is published and raises nothing", () => {
    const r = runNative(AS_DESIGNED.edits);
    expect(r.status, r.err).toBe(0);
    expect(r.findings).toEqual([]);
    const b = r.building as { rooms: unknown[]; floors: unknown[]; flows: unknown[] };
    expect(b.rooms).toHaveLength(17);
    expect(b.floors).toHaveLength(2);
    expect(b.flows).toHaveLength(3);
  }, 60_000);
  for (const p of PARTS)
    for (const m of MOVES[p])
      it(`${p} / ${m.id}`, () => {
        const r = runNative(m.edits);
        if (m.refusal) {
          expect(r.status, r.err).toBe(2);
          expect(r.err).toContain(m.refusal);
          expect(m.findings).toEqual([]);
        } else {
          expect(r.status, r.err).toBe(0);
          expect(r.findings).toEqual([...m.findings].sort());
          //  And each finding reached the error stream, as the page prints it.
          expect(buildingLines(r.err).length).toBe(m.findings.length);
        }
      }, 60_000);
});

// ---- the chapter's own arithmetic, against the engine ---------------------------------------

const asBuilding = (r: Run): GmpBuilding => shapeBuilding(r.building)!;

describe("GMP interior: the chapter's arithmetic beside the engine's", () => {
  it("the pressure chain, the door margins and the airlock margins agree with the building as designed", () => {
    const r = runNative(AS_DESIGNED.edits);
    expect(r.status, r.err).toBe(0);
    const b = asBuilding(r);
    expect(b.rooms).toHaveLength(17);
    for (const row of chainRows(b)) expect(row.chapter, row.room).toBeCloseTo(row.engine, 9);
    expect(chainRows(b).map((x) => x.room).sort()).toEqual(["gowning", "sdIn"]);
    const doors = doorRows(b);
    expect(doors.length).toBeGreaterThanOrEqual(4);
    expect(doors.map((d) => d.via).filter(Boolean).sort()).toEqual(["MAL", "exitMAL", "gowning", "wasteAL"]);
    for (const d of doors) expect(d.holds, `${d.clean} ${d.less}`).toBe(true);
    for (const a of airlockRows(b).filter((x) => x.regime !== ""))
      expect(a.holds, a.room).toBe(true);
    expect(b.findings).toEqual([]);
    //  every room is reached by the walk that leaves lifts out
    expect(escapeReach(b).size).toBe(b.rooms.length + 1);
  }, 60_000);
  it("the coating, packaging and exit-airlock pressures the problems name", () => {
    const b = asBuilding(runNative([]));
    const p = (n: string) => b.rooms.find((x) => x.name === n)!.pressureToOutside;
    expect([p("coating"), p("packaging"), p("exitMAL")]).toEqual([25, 5, 15]);
    expect([p("sdIn"), p("sdOut"), p("sprayDrying")]).toEqual([5, 5, 15]);
    expect(b.rooms.find((x) => x.name === "sdIn")).toMatchObject({ pressure: -20, relativeTo: "dispensing" });
    expect(p("dispensing")).toBe(25);
    expect(b.minimumStep).toBe(10);
  }, 60_000);
  it("the clear distance of the electrical room from the suite is the chapter's s, and the engine's finding at 8 m", () => {
    const edits = [{ from: "atexSeparation { distance 6 m;", to: "atexSeparation { distance 8 m;" }];
    const r = runNative(edits);
    const b = asBuilding(r);
    const a = b.rooms.find((x) => x.name === "sprayDrying")!;
    const g = b.rooms.find((x) => x.name === "electrical")!;
    const q = roomGap(a, g);
    expect([q.gx, q.gy, q.gz]).toEqual([6, 4, 1]);
    const f = b.findings.find((x) => x.id === "atexIgnition:sprayDrying:electrical")!;
    expect(f.value).toBeCloseTo(q.s, 9);
    expect(f.value.toFixed(1)).toBe("7.3");
    expect(q.s).toBeCloseTo(Math.hypot(6, 4, 1), 12);
  }, 60_000);
  it("the escape walk and the gown walk agree with the findings of their moves", () => {
    const lift = MOVES.escape.find((m) => m.id === "stair-lift")!;
    const bl = asBuilding(runNative(lift.edits));
    const lost = bl.rooms.filter((r) => !escapeReach(bl).has(r.name)).map((r) => r.name);
    expect(lost).toEqual(["electrical"]);
    expect(bl.findings.map((f) => f.id)).toEqual(["noEscape:electrical:"]);
    const skip = MOVES.gowning.find((m) => m.id === "skip-gowning")!;
    const bg = asBuilding(runNative(skip.edits));
    const flow = bg.flows.find((f) => f.kind === "personnel")!;
    const bad = gownWalk(flow, bg).filter((x) => x.ok === false).map((x) => x.room);
    expect(bad).toEqual(["corridor", "compression"]);
    expect(bg.findings.filter((f) => f.kind === "ungownedEntry").map((f) => f.b).sort())
      .toEqual([...bad].sort());
  }, 120_000);
});

describe("GMP interior: the arithmetic on a hand-built building (no engine)", () => {
  const room = (name: string, o: Partial<GmpBuilding["rooms"][number]>): GmpBuilding["rooms"][number] => ({
    name, floor: "g", role: "room", grade: "D", regime: "", containment: false,
    xMin: 0, xMax: 1, yMin: 0, yMax: 1, z: 0, height: 3, area: 1, pressure: 0,
    relativeTo: "outside", pressureToOutside: 0, equipment: [], ...o });
  const b: GmpBuilding = {
    name: "fixture", source: "", reason: "", minimumStep: 10, stepSource: "", floorArea: 0,
    occupancy: 0, floors: [], shared: [], findings: [], flows: [],
    rooms: [room("a", { pressure: 30, pressureToOutside: 30 }),
      room("b", { pressure: 5, pressureToOutside: 5, grade: "CNC" }),
      room("c", { pressure: -10, relativeTo: "a", pressureToOutside: 20 }),
      room("al", { role: "materialAirlock", regime: "cascade", pressure: 18, pressureToOutside: 18 })],
    connections: [
      { id: "1", a: "al", b: "a", type: "door", dP: 0 }, { id: "2", a: "al", b: "b", type: "door", dP: 0 },
      { id: "3", a: "a", b: "c", type: "door", dP: 0 }],
  };
  it("adds the chain, ranks the grades and takes margins", () => {
    expect(chainRows(b)).toEqual([{ room: "c", declared: -10, relativeTo: "a", chapter: 20, engine: 20 }]);
    expect(["A", "B", "C", "D", "CNC", "x"].map(rankOf)).toEqual([4, 3, 2, 1, 0, -1]);
    const al = airlockRows(b).find((r) => r.room === "al")!;
    expect([al.pMin, al.pMax, al.cascadeMargin, al.holds]).toEqual([5, 30, 12, true]);
    //  the airlock's own doors are left to the airlock rule; a and b are asked across it; a and c share a rank
    expect(doorRows(b).map((d) => [d.clean, d.less, d.via, d.margin, d.holds])).toEqual([["a", "b", "al", 25, true]]);
  });
  it("measures the clear distance per axis", () => {
    const x = roomGap(room("p", {}), room("q", { xMin: 4, xMax: 5, yMin: 4, yMax: 5, z: 4 }));
    expect(x).toMatchObject({ gx: 3, gy: 3, gz: 1 });
    expect(x.s).toBeCloseTo(Math.sqrt(19), 12);
    expect(roomGap(room("p", {}), room("q", { xMin: 0.5, xMax: 3 })).s).toBe(0);
  });
});

describe("GMP interior: the problems", () => {
  const q = (id: string) => GMP_LAYOUT_QUIZ.find((x) => x.id === id)!;
  it("the crack velocity of the problem is sqrt(2 dp / rho)", () => {
    const v = Math.sqrt((2 * 10) / 1.2);
    expect(v.toFixed(1)).toBe("4.1");
    expect(q("crack-velocity").options[q("crack-velocity").correct]).toBe("4.1 m/s");
    expect(Math.sqrt((2 * 25) / 1.2).toFixed(1)).toBe("6.5");
    expect(q("crack-velocity").feedback).toContain("6.5 m/s");
  });
  it("the ATEX problem: 7.3 m, below 8 m", () => {
    expect(Math.sqrt(6 ** 2 + 4 ** 2 + 1 ** 2).toFixed(2)).toBe("7.28");
    expect(q("atex-distance").options[q("atex-distance").correct]).toMatch(/^7\.3 m, and the separation fails/);
  });
  it("the chain and airlock problems hold by hand", () => {
    expect(-20 + 25).toBe(5);
    expect(q("chain-pressure").options[q("chain-pressure").correct]).toBe("5 Pa");
    const [p, lo, hi, step] = [15, 5, 25, 10];
    expect(p - hi >= step).toBe(false);
    expect(lo - p >= step).toBe(false);
    expect(lo < p && p < hi).toBe(true);
    expect(q("airlock-class").options[q("airlock-class").correct]).toMatch(/^A cascade airlock/);
  });
  it("the two-rules problem: across the airlock 15 - 5 meets the step, and 15 is not strictly between 5 and 15", () => {
    expect(15 - 5 >= 10).toBe(true);
    expect(5 < 15 && 15 < 15).toBe(false);
    expect(q("two-rules").options[q("two-rules").correct]).toMatch(/^The airlock rule only/);
    expect(MOVES.cascade.find((m) => m.id === "coating-15")!.findings).toEqual(["airlockRegime:exitMAL:cascade"]);
  });
  it("the correct options stand in at least three different positions", () => {
    expect(new Set(GMP_LAYOUT_QUIZ.map((x) => x.correct)).size).toBeGreaterThanOrEqual(3);
  });
});

// ---- the lesson text ----------------------------------------------------------------------

const all = prose(GMP_LAYOUT_STEPS.map((s) => `${s.title} ${s.body} ${s.note ?? ""}`).join(" "));
const moveText = prose(PARTS.flatMap((p) => MOVES[p].map((m) => m.expect)).join(" "));
const SRC = (): string => tree("src/postProcessing/layout/BuildingLayout.cpp");

describe("GMP interior: the lesson text", () => {
  it("quotes nothing", () => {
    expect(all).not.toMatch(/["“”]/);
    expect(moveText).not.toMatch(/["“”]/);
    for (const l of GMP_LAYOUT_LIMITS) expect(l.body).not.toMatch(/["“”]/);
    for (const s of GMP_SOURCES) expect(`${s.cite} ${s.used}`).not.toMatch(/["“”]/);
  });
  it("every equation parses", () => {
    const pieces = [...GMP_LAYOUT_OPENING.matchAll(/\\\((.*?)\\\)/g)].map((m) => m[1]!);
    expect(pieces.length).toBeGreaterThan(3);
    for (const t of pieces) expect(texParses(t), t).toBe(true);
    for (const s of GMP_LAYOUT_STEPS) {
      if (s.formula) expect(texParses(s.formula), `step ${s.n}`).toBe(true);
      for (const d of s.derivation ?? []) if (d.eq) expect(texParses(d.eq), `step ${s.n} derivation`).toBe(true);
      for (const g of s.where ?? []) expect(texParses(g.sym), `step ${s.n} ${g.sym}`).toBe(true);
    }
  });
  it("states how the sources were reached in one sentence, and cites the paragraphs it paraphrases", () => {
    expect(GMP_SOURCES_PROVENANCE.split(". ").length).toBe(1);
    expect(GMP_SOURCES.find((s) => s.id === "annex1")!.used).toContain("2011/833/EU");
    expect(all).toContain("Annex 1 para 4.14");
    expect(all).toContain("Directive 1999/92/EC, Annex I");
    expect(JSON.stringify(GMP_SOURCES)).not.toMatch(/NOT READ/);
  });
  it("the limits name the quantities the GMP record names", () => {
    const record = tree("docs/design/a-gmp-interior-is-declared-and-checked.md");
    for (const w of ["door widths", "travel distances", "air-change rates", "HVAC"])
      expect(record).toContain(w);
    const limits = prose(GMP_LAYOUT_LIMITS.map((l) => `${l.title} ${l.body}`).join(" "));
    for (const w of ["air changes", "width", "length of the route", "recovers", "pipe or a duct"])
      expect(limits).toContain(w);
  });
  it("every rule a note names is a finding of that name in the engine source", () => {
    const src = SRC();
    const named = [...all.matchAll(/\b(cascade|airlockRegime|ungownedEntry|containmentAccess|containmentNotNegative|flowBreak|wrongAirlock|materialRevisit|flowCrossing|wasteMeetsMaterial|atexIgnition|atexSeparationUndeclared|noEscape)\b/g)]
      .map((m) => m[1]!);
    expect(new Set(named).size).toBeGreaterThanOrEqual(12);
    for (const k of new Set(named)) expect(src, k).toContain(`addFinding("${k}"`);
    for (const fn of ["rankOf", "cascadeCheck", "boxGap"]) expect(src, fn).toContain(fn);
    expect(src).toContain('{ "A", "B", "C", "D", "CNC" }');
    expect(src).toContain('{ "cascade", "bubble", "sink" }');
    expect(src).toContain("two rooms cannot share a volume");
    expect(src).toContain("a door joins two rooms of ONE floor");
    expect(src).toContain("R[i].pressureToOutside = base + R[i].pressure;");
    expect(src).toContain('if (airlockS(n) && R[n].regime == "sink") continue;');
    expect(src).toContain('if (e.second != "lift" && !seen[e.first])');
    expect(tree("src/core/AdvisorySummary.H")).toContain('category == "layout" ? "PLANT LAYOUT"');
    expect(all).toContain("src/core/AdvisorySummary.H");
  });
  it("carries the sentences the examples depend on", () => {
    expect(all).toContain("Its airlocks are sinks, at 5 Pa, and the suite itself is at 15 Pa");
    expect(moveText).toContain("about 7.3 m");
    expect(all).toContain("seventeen rooms on two floors");
  });
  it("the refusal the escape move promises is the engine's own sentence", () => {
    const m = MOVES.escape.find((x) => x.id === "stair-door")!;
    expect(SRC()).toContain(m.refusal!);
  });
  it("is a handbook chapter: no second person, no lead, no prediction, no anchors", () => {
    const strip = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const f of ["GmpLayoutTool.tsx", "gmpLayoutLesson.ts", "gmpLayoutExercise.ts", "gmpLayoutMath.ts"]) {
      const t = strip(tree(`gui/src/ui/methods/${f}`));
      expect(t, f).not.toMatch(/\b(you|your|yours|yourself)\b/i);
      expect(t, f).not.toMatch(/\bgate\(|data-waits-for-prediction|lead:/);
    }
    const tool = tree("gui/src/ui/methods/GmpLayoutTool.tsx");
    expect(tool).toContain('form: "handbook"');
    expect(tool).toContain('setActiveMethodTool("plant-layout")');
    const imperative = /^(Try|Raise|Lower|Watch|Notice|Imagine|Choose|Open|Read|Type|Turn|Declare|Send|Find)\b/;
    for (const s of GMP_LAYOUT_STEPS) for (const sentence of s.body.split(/(?<=\.)\s+/))
      expect(sentence, `step ${s.n}`).not.toMatch(imperative);
  });
});
