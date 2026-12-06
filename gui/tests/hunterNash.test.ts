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
  hunterNash — the tie-triangle EduTool's reading, geometry and witness pins.

  WHAT THIS SUITE CANNOT SEE, stated first because it is the larger half:

  * IT NEVER RUNS THE COLUMN.  The WASM binaries need a browser; node cannot
    load them.  The cascade numbers below are a RECORDED run of
    `./choupoSolve tutorials/steady/absorption/extract01_ethanol_water_benzene`
    taken on 2026-08-18 on the tree's own build, transcribed from the result
    JSON.  The map side needs no transcription at all: `ternary.csv` is a RUN
    OUTPUT of the map witness -- gitignored and never committed (this header
    used to say the witness "ships" it; it never did, so this suite was red in
    every fresh clone) -- and the vitest globalSetup GENERATES it with this
    tree's native choupoProps before this file loads.  It is read through
    `witnessOutput()`, which refuses by name, with the remedy, when the setup
    could not produce it (tests/witnessOutputs.ts).
  * IT NEVER RENDERS THE TOOL.  jsdom gives every box a zero size, so a test
    that mounted the SVG would be pinning a picture nobody can see.  The
    component is deliberately thin: the reading and the construction are in
    `case/hunterNash.ts`, which imports only types, and that is what is
    exercised here.
  * THE TOOL HAS NEVER BEEN OPENED IN A BROWSER, by anyone, because it is not
    mounted (registry.ts carries the reason and the two lines that mount it).
    No test in this repository can close that gap; `bin/checkGui` can, the day
    the page exists.

  What IS pinned: that the two witnesses are the same system, that every knob
  reaches a real declared scalar, that the reader survives the real CSV, and
  that the construction's colinearity check FIRES when the colinearity is
  broken — a check that cannot fail is not a check.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import type { StreamResult, UnitProfile } from "../src/adapters/SolverAdapter.js";
import { applyScalarOverride, methodCase } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import {
  COLUMN_WITNESS, MAP_CSV, MAP_WITNESS, TIE_TRIANGLE_KNOBS,
  WITNESS_CARRIER, WITNESS_COMPONENTS, WITNESS_SOLUTE, WITNESS_SOLVENT,
  bindInlets, buildConstruction, closureGap, cornerOrder, defaultKnobValues,
  distance, findExtractorFeeds, knobOverridesFor, lineIntersection,
  pointLineDistance, project, readStageTies, readTernaryScan, worstResidual,
  type KpiMap, type Tri,
} from "../src/case/hunterNash.js";
import { witnessOutput } from "./witnessRead.js";
import * as hn from "../src/case/hunterNash.js";

const rawOf = (witness: string): { [rel: string]: string } => {
  const entry = tutorialByName(witness);
  expect(entry, `witness '${witness}' missing from the bundled corpus`).toBeDefined();
  expect(entry!.files.rawFiles,
    `witness '${witness}' carries no raw dicts`).toBeDefined();
  return entry!.files.rawFiles!;
};

// ---- The witnesses: bundled, and the SAME SYSTEM ----------------------------
// The whole picture rests on this.  A tie-line map of one chemistry with a
// cascade of another laid over it would look exactly as convincing and be
// worthless, and nothing on screen could reveal it.

describe("the two witnesses — bundled, and one system", () => {
  it("both are in the bundled corpus, each with its own binary", () => {
    expect(rawOf(MAP_WITNESS)["system/controlDict"]).toContain("choupoProps");
    expect(rawOf(COLUMN_WITNESS)["system/controlDict"]).toContain("choupoSolve");
    expect(tutorialByName(MAP_WITNESS)!.category).toBe("props");
    expect(tutorialByName(COLUMN_WITNESS)!.category).toBe("steady");
  });

  it("the map witness declares the propertyScanTernary LLE op and its CSV", () => {
    const propsDict = rawOf(MAP_WITNESS)["system/propsDict"]!;
    expect(propsDict).toMatch(/type\s+propertyScanTernary\s*;/);
    expect(propsDict).toMatch(/mode\s+lle\s*;/);
    expect(propsDict).toContain(MAP_CSV);
  });

  it("the column witness declares the extractor and its solvent species", () => {
    const fs = rawOf(COLUMN_WITNESS)["system/flowsheetDict"]!;
    expect(fs).toMatch(/type\s+extractor\s*;/);
    expect(fs).toMatch(new RegExp(`solvent\\s+${WITNESS_SOLVENT}\\s*;`));
  });

  it("BOTH declare the same components, in the order the scan CSV uses", () => {
    for (const w of [MAP_WITNESS, COLUMN_WITNESS]) {
      const thermo = rawOf(w)["constant/thermoPhysPropDict"]!;
      const m = /components\s*\(([^)]*)\)/.exec(thermo);
      expect(m, `no components( ) list in ${w}`).toBeTruthy();
      expect(m![1]!.trim().split(/\s+/)).toEqual([...WITNESS_COMPONENTS]);
    }
  });

  it("their thermo dicts differ ONLY in the phase names and the vapour block", () => {
    const map = rawOf(MAP_WITNESS)["constant/thermoPhysPropDict"]!;
    const col = rawOf(COLUMN_WITNESS)["constant/thermoPhysPropDict"]!;
    // Normalise the two KNOWN, harmless differences and nothing else:
    //   * the liquid phases are named liq1/liq2 on the map and
    //     raffinate/extract on the column (a name, not a model);
    //   * the map declares a vapour fugacity model its `mode lle` run
    //     (PhaseSet::LL) never reaches.
    const norm = (s: string) => s
      .replace(/name\s+(liq1|raffinate)\s*;/, "name PHASE_A;")
      .replace(/name\s+(liq2|extract)\s*;/, "name PHASE_B;")
      .replace(/\n\s*vapour\s*\{[^}]*\}\n/, "\n");
    expect(norm(map).trim(), "the two witnesses' thermo declarations have "
      + "diverged beyond the phase names and the vapour block — the map's "
      + "tie-lines and the column's stages are no longer the same physics")
      .toBe(norm(col).trim());
  });

  it("their SEALED records are byte-identical, not merely equivalent", () => {
    // The declarations agreeing is not the same claim as the records
    // resolving identically.  Since C413 a case REFERENCES the catalogue: it
    // carries no copy of a record, and its constant/propertyManifest pins
    // every record the run consumed by the record's computational hash.  Two
    // witnesses that pin the same records under the same hashes resolve them
    // byte-identically (a hash is the record), so compare every pin (and any
    // held local copy, if one is ever declared again).
    const map = rawOf(MAP_WITNESS), col = rawOf(COLUMN_WITNESS);
    const pins = (r: { [k: string]: string }) => {
      const m = r["constant/propertyManifest"] ?? "";
      return [...m.matchAll(/^\s*"((?:components|parameters|chemistry|species|assets)\/[^"]*)"\s+"([^"]+)"\s*;/gm)]
        .map((x) => `${x[1]} ${x[2]}`).sort();
    };
    const records = (r: { [k: string]: string }) => Object.keys(r)
      .filter((k) => k.startsWith("constant/components/")
        || k.startsWith("constant/parameters/"))
      .sort();
    const keys = pins(map);
    expect(keys.length, "the map witness pins no catalogue record — this test "
      + "would then be comparing two empty sets").toBeGreaterThan(0);
    expect(keys.some((k) => k.startsWith("components/")),
      "the map witness resolves no component record").toBe(true);
    // The pins that matter to the claim: the components and the activity
    // model's parameters; the column additionally pins the chemistry file
    // its (unused here) aqueous block names.
    //  The reference equations (parameters/Helmholtz/) are pinned by the
    //  column only: since C390 its liquid enthalpy reads water's IAPWS-95 for
    //  the v (1 - alpha T) dP leg, an enthalpy the map (a binodal) never asks.
    const same = (x: string) => !x.startsWith("chemistry/") && !x.startsWith("parameters/Helmholtz/");
    expect(keys.filter(same)).toEqual(pins(col).filter(same));
    expect(records(map)).toEqual(records(col));
    for (const k of records(map))
      expect(map[k], `sealed record '${k}' differs between the witnesses`)
        .toBe(col[k]);
  });

  it("the declared roles are the witnesses' own words", () => {
    const feed = rawOf(COLUMN_WITNESS)["0/feed"]!;
    expect(feed).toMatch(new RegExp(`^\\s*${WITNESS_CARRIER}\\s`, "m"));
    expect(feed).toMatch(new RegExp(`^\\s*${WITNESS_SOLUTE}\\s`, "m"));
    expect(feed).not.toMatch(new RegExp(`^\\s*${WITNESS_SOLVENT}\\s`, "m"));
    expect(rawOf(COLUMN_WITNESS)["0/solvent"]!)
      .toMatch(new RegExp(`^\\s*${WITNESS_SOLVENT}\\s`, "m"));
  });
});

// ---- The knob map -----------------------------------------------------------

describe("the knob map — every target resolves against the real raw text", () => {
  it("every knob's override resolves uniquely, the dict unit surviving", () => {
    for (const k of TIE_TRIANGLE_KNOBS) {
      expect(k.targets.length, `knob '${k.id}' has no targets`).toBeGreaterThan(0);
      for (const t of k.targets) {
        const raw = rawOf(t.witness)[t.file];
        expect(raw, `knob '${k.id}' names missing file '${t.file}' in `
          + `'${t.witness}'`).toBeDefined();
        const out = applyScalarOverride(raw!,
          { file: t.file, key: k.key, value: 123.456 });
        expect(out).not.toBe(raw);
        const line = new RegExp(
          `^[ \\t]*${k.key}[ \\t]+123\\.456[ \\t]*`
          + k.unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[ \\t]*;", "m");
        expect(out, `knob '${k.id}' (${t.witness} ${t.file}:${k.key})`)
          .toMatch(line);
      }
    }
  });

  it("the defaults ARE the witnesses' authored values — byte-neutral", () => {
    for (const k of TIE_TRIANGLE_KNOBS)
      for (const t of k.targets) {
        const raw = rawOf(t.witness)[t.file]!;
        expect(applyScalarOverride(raw, { file: t.file, key: k.key, value: k.def }),
          `default for knob '${k.id}' moved '${t.witness}'`).toBe(raw);
      }
  });

  it("methodCase clones BOTH witnesses with the full default knob set", () => {
    const defaults = defaultKnobValues();
    const map = methodCase(MAP_WITNESS, knobOverridesFor(defaults, MAP_WITNESS));
    expect(map.controlDict["application"]).toBe("choupoProps");
    const col = methodCase(COLUMN_WITNESS, knobOverridesFor(defaults, COLUMN_WITNESS));
    expect(col.controlDict["application"]).toBe("choupoSolve");
    expect(col.flowsheet).toBeDefined();
  });

  it("a NaN knob is dropped rather than written into a dict", () => {
    const broken = { ...defaultKnobValues(), stages: NaN };
    expect(knobOverridesFor(broken, COLUMN_WITNESS).map((o) => o.key))
      .not.toContain("stages");
  });

  it("REFUSED KNOB: the map's T is unreachable, so there is no T knob", () => {
    // The column's `temperature 298.15 K;` IS addressable...
    const col = rawOf(COLUMN_WITNESS)["system/flowsheetDict"]!;
    expect(() => applyScalarOverride(col,
      { file: "system/flowsheetDict", key: "temperature", value: 310 })).not.toThrow();
    // ...but the map's sits in an INLINE sub-dict (`state { T 298.15 K; … }`)
    // that the line-anchored grammar cannot reach.  A knob that moved one and
    // not the other would draw one temperature's stages on another
    // temperature's map, so the knob is refused rather than half-wired.
    const map = rawOf(MAP_WITNESS)["system/propsDict"]!;
    expect(map).toContain("298.15");
    expect(() => applyScalarOverride(map,
      { file: "system/propsDict", key: "T", value: 310 })).toThrow(/T/);
    expect(TIE_TRIANGLE_KNOBS.map((k) => k.key))
      .not.toContain("temperature");
  });

  it("RECORDED ABSENCE: the map's grid n is out of the grammar's reach", () => {
    const map = rawOf(MAP_WITNESS)["system/propsDict"]!;
    expect(map).toMatch(/grid\s*\{\s*n\s+\d+\s*;/);
    expect(() => applyScalarOverride(map,
      { file: "system/propsDict", key: "n", value: 24 })).toThrow(/n/);
  });
});

// ---- The scan reader, against the REAL generated CSV ------------------------

//  The engine's own output, generated from THIS tree's build before the file
//  loads; never a substitute and never a skip (tests/witnessOutputs.ts).
const mapCsv = (): string => witnessOutput(`tutorials/${MAP_WITNESS}`, MAP_CSV);

describe("readTernaryScan — over the engine's own generated phase map", () => {
  it("reads every row: nodes, paired tie-lines, nothing skipped", () => {
    const r = readTernaryScan(mapCsv());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Counts as the witness's run writes them (tieStride 4, grid n 16).
    // They move if the witness is re-run with different settings — which is a
    // change worth noticing, not a flake.  Noticed 2026-10-21 (DEV.md 4c
    // C123, finding 3): 18 -> 21 tie-lines, because 15 of the 105 nodes
    // used to come back as ONE liquid from a flash whose own stability test
    // had found them unstable (the minimiser's starts could not reach the
    // split); they split now, seeded by the incipient phase.
    expect(r.read.nodes.length).toBe(105);
    expect(r.read.ties.length).toBe(21);
    expect(r.read.skippedRows).toBe(0);
    expect(r.read.unpairedTies).toBe(0);
  });

  it("every tie END is a composition that closes", () => {
    const r = readTernaryScan(mapCsv());
    if (!r.ok) throw new Error(r.why);
    for (const tie of r.read.ties)
      for (const end of tie.ends)
        expect(closureGap(end), `tie ${tie.id} end does not sum to 1`)
          .toBeLessThan(1e-8);
  });

  it("reports the shallowest published split rather than filtering on it", () => {
    const r = readTernaryScan(mapCsv());
    if (!r.ok) throw new Error(r.why);
    // A pure minimum over the engine's own beta columns.  On this map it was
    // 1e-4 at six two-liquid nodes -- which was the Nelder-Mead box FLOOR
    // (lo = 1e-4 on every liquid-alpha mole fraction), not a split: since
    // the flash finishes on a Newton to equal activities (2026-10-21, DEV.md
    // 4c C123) the shallowest real split on this map is ~1.4e-3, and the
    // tool still QUOTES it rather than dropping it.
    expect(r.read.minorBetaMin).not.toBeNull();
    expect(r.read.minorBetaMin!).toBeGreaterThan(0);
    expect(r.read.minorBetaMin!).toBeLessThan(1e-2);
    expect(r.read.minorBetaMinCount).toBeGreaterThanOrEqual(1);
    // and nothing was dropped for being shallow
    expect(r.read.nodes.filter((n) => n.region === "LL").length).toBeGreaterThan(
      r.read.minorBetaMinCount);
  });

  it("REFUSES a scalar-surface CSV instead of drawing tie-lines over it", () => {
    const r = readTernaryScan("x1,x2,x3,T_bubble\n0.2,0.3,0.5,350\n");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.why).toMatch(/phase map/i);
  });

  it("REFUSES an empty CSV", () => {
    expect(readTernaryScan("").ok).toBe(false);
  });

  it("counts a lone tie row as unpaired rather than drawing half a line", () => {
    const header = "x1,x2,x3,region,region_id,kind,tieline_id,"
      + "beta_vapor,beta_alpha,beta_beta";
    const r = readTernaryScan(
      `${header}\n0.1,0.2,0.7,LL,2,tie,7,0,0,0\n`);
    if (!r.ok) throw new Error(r.why);
    expect(r.read.ties.length).toBe(0);
    expect(r.read.unpairedTies).toBe(1);
  });

  it("counts a malformed row rather than silently dropping it", () => {
    const header = "x1,x2,x3,region,region_id,kind,tieline_id,"
      + "beta_vapor,beta_alpha,beta_beta";
    const r = readTernaryScan(`${header}\n0.1,0.2\n`);
    if (!r.ok) throw new Error(r.why);
    expect(r.read.skippedRows).toBe(1);
  });
});

// ---- The recorded cascade ---------------------------------------------------
// A RECORDED run, transcribed from the result JSON of
//   ./choupoSolve tutorials/steady/absorption/extract01_ethanol_water_benzene
// on 2026-08-18.  Regenerate by re-running that case and reading
// profiles.extractor01.columns / kpis.extractor01 / streams out of the
// <<<Choupo:result-begin>>> block.

const CASCADE_PROFILE: UnitProfile = {
  unit: "extractor01",
  xAxis: "stage",
  columns: {
    stage: [1, 2, 3, 4, 5],
    F_extract: [0.0359293973028, 0.0361560836087, 0.0361448210002,
      0.0360650515383, 0.0355660630142],
    F_raffinate: [0.0280050184609, 0.027995715597, 0.027910434535,
      0.0274103571408, 0.0251772962492],
    xE_water: [0.00617947221867, 0.00614453951182, 0.00615471082141,
      0.00605333161255, 0.00526384781352],
    xE_ethanol: [0.068277518917, 0.0682625439376, 0.0679634668215,
      0.0662985286915, 0.0547466999672],
    xE_benzene: [0.925543008864, 0.925592916551, 0.925881822357,
      0.927648139696, 0.939989452219],
    xR_water: [0.793549045122, 0.79375892322, 0.795893894347,
      0.809490082838, 0.873762110653],
    xR_ethanol: [0.198959734551, 0.198755813954, 0.196728983963,
      0.184079401902, 0.123095760707],
    xR_benzene: [0.00749122032748, 0.00748526282565, 0.00737712169005,
      0.00643051525967, 0.00314212864009],
  },
};

const CASCADE_KPIS: KpiMap = {
  extractor01: {
    F_feed: 0.0277777777778,
    F_solvent: 0.0333333333333,
    F_extract: 0.0359293973028,
    F_raffinate: 0.0251772962492,
    stages: 5,
    splitStages: 5,
    recovery_ethanol: 0.441759080105,
    soluteRecovery: 0.441759080105,
    massClosure: 7.22873301889e-05,
  },
};

const stream = (
  name: string, role: StreamResult["role"], F: number,
  composition: { [c: string]: number },
): StreamResult => ({ name, role, F, T: 298.15, P: 101325, composition });

const CASCADE_STREAMS: StreamResult[] = [
  stream("feed", "feed", 0.0277777777778, { water: 0.8, ethanol: 0.2, benzene: 0 }),
  stream("solvent", "feed", 0.0333333333333, { water: 0, ethanol: 0, benzene: 1 }),
  stream("extract", "product", 0.0359293973028,
    { water: 0.0061738946719, ethanol: 0.0683066596138, benzene: 0.925519445714 }),
  stream("raffinate", "product", 0.0251772962492,
    { water: 0.873814212497, ethanol: 0.123051356374, benzene: 0.00313443112834 }),
];

const ORDER = cornerOrder(WITNESS_COMPONENTS,
  [WITNESS_CARRIER, WITNESS_SOLVENT, WITNESS_SOLUTE]);

function buildFromRecorded(profile = CASCADE_PROFILE) {
  const feeds = findExtractorFeeds([profile], CASCADE_KPIS, WITNESS_COMPONENTS);
  expect(feeds.length).toBe(1);
  const inlets = bindInlets(CASCADE_STREAMS, feeds[0]!.kpis, WITNESS_COMPONENTS);
  if (!inlets.ok) throw new Error(inlets.why);
  const built = buildConstruction(
    inlets.feed, inlets.solvent, feeds[0]!.stages, ORDER);
  if (!built.ok) throw new Error(built.why);
  return built.construction;
}

describe("the cascade reader", () => {
  it("detects the extractor by its COLUMNS, not by any name", () => {
    const feeds = findExtractorFeeds([CASCADE_PROFILE], CASCADE_KPIS,
      WITNESS_COMPONENTS);
    expect(feeds.length).toBe(1);
    expect(feeds[0]!.stages.length).toBe(5);
    expect(feeds[0]!.stages[0]!.stage).toBe(1);
  });

  it("does not claim a distillation profile (a stage axis is not enough)", () => {
    const column: UnitProfile = {
      unit: "col1", xAxis: "stage",
      columns: { stage: [1, 2, 3], T: [350, 355, 360], x_benzene: [0.9, 0.5, 0.1] },
    };
    expect(findExtractorFeeds([column], { col1: CASCADE_KPIS["extractor01"]! },
      WITNESS_COMPONENTS)).toEqual([]);
  });

  it("readStageTies returns NOTHING when one component's column is missing", () => {
    const cols = { ...CASCADE_PROFILE.columns };
    delete cols["xE_benzene"];
    expect(readStageTies({ ...CASCADE_PROFILE, columns: cols },
      WITNESS_COMPONENTS)).toEqual([]);
  });

  it("binds the inlets by the cascade's own terminal FLOWS", () => {
    const r = bindInlets(CASCADE_STREAMS, CASCADE_KPIS["extractor01"]!,
      WITNESS_COMPONENTS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.feed.name).toBe("feed");
    expect(r.solvent.name).toBe("solvent");
  });

  it("REFUSES when two inlets carry the same flow — ambiguity is not guessed", () => {
    const twins = CASCADE_STREAMS.map((s) => s.role === "feed"
      ? { ...s, F: 0.0277777777778 } : s);
    const r = bindInlets(twins, CASCADE_KPIS["extractor01"]!, WITNESS_COMPONENTS);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.why).toMatch(/not decidable|same flow/i);
  });

  it("REFUSES when the run publishes fewer than two inlets", () => {
    const r = bindInlets(CASCADE_STREAMS.filter((s) => s.name !== "solvent"),
      CASCADE_KPIS["extractor01"]!, WITNESS_COMPONENTS);
    expect(r.ok).toBe(false);
  });
});

// ---- The construction, and the check that it can FAIL -----------------------

describe("the Hunter-Nash construction over the recorded cascade", () => {
  it("locates Δ and every operating leg", () => {
    const c = buildFromRecorded();
    expect(c.delta).not.toBeNull();
    expect(c.legs.length).toBe(5);
    expect(c.legs.filter((l) => l.byConstruction).length).toBe(1);
    expect(c.legs[4]!.byConstruction).toBe(true);
  });

  it("Δ falls OUTSIDE the triangle — a difference is not a stream", () => {
    const c = buildFromRecorded();
    // Every real composition projects inside the unit triangle; Δ does not,
    // which is exactly why the tool offers a frame that contains it.
    const inside = c.delta!.x >= 0 && c.delta!.x <= 1
      && c.delta!.y >= 0 && c.delta!.y <= Math.sqrt(3) / 2;
    expect(inside).toBe(false);
  });

  it("the colinearity claim SURVIVES the rigorous cascade", () => {
    const c = buildFromRecorded();
    const worst = worstResidual(c);
    expect(worst).not.toBeNull();
    // Triangle-edge units.  The fixture was recorded BEFORE C123 tightened the
    // cascade stop from 1e-4 to 1e-8, so its residual (1.2e-4) is the old
    // tolerance showing through; a fresh recording should sit far lower.  The bound is deliberately loose enough not to pin the
    // solver's noise floor and tight enough that a broken construction cannot
    // pass it (the sabotage below lands two orders of magnitude above it).
    expect(worst!).toBeLessThan(1e-3);
  });

  it("the leg that DEFINED Δ closes exactly, and is marked as no evidence", () => {
    const c = buildFromRecorded();
    const closing = c.legs[4]!;
    expect(closing.byConstruction).toBe(true);
    expect(closing.residual!).toBeLessThan(1e-12);
    // worstResidual must not count it — a tautology is not a measurement.
    expect(worstResidual(c)).toBeGreaterThan(closing.residual!);
  });

  it("SABOTAGE: move one stage's extract and the residual fires", () => {
    // A check that cannot fail is not a check.  Displace E₃ by 2 % of the
    // benzene axis, keeping the composition closed, and the colinearity of
    // (Δ, R₂, E₃) must break loudly.
    const cols = { ...CASCADE_PROFILE.columns };
    const e = [...cols["xE_ethanol"]!]; const b = [...cols["xE_benzene"]!];
    e[2] = e[2]! + 0.02; b[2] = b[2]! - 0.02;
    const c = buildFromRecorded({
      ...CASCADE_PROFILE,
      columns: { ...cols, xE_ethanol: e, xE_benzene: b },
    });
    const worst = worstResidual(c);
    expect(worst).not.toBeNull();
    expect(worst!).toBeGreaterThan(1e-2);
  });

  it("the mixing point agrees with the lever rule it did not use", () => {
    const c = buildFromRecorded();
    expect(c.mixingGeometric).not.toBeNull();
    expect(c.mixingGap).not.toBeNull();
    // Two independent determinations: a line crossing, and (F·z_F + S·z_S)/
    // (F+S) from published flows.  The recorded gap is 2.8e-4 of a triangle
    // edge — the cascade's own overall-balance error, seen geometrically.
    expect(c.mixingGap!).toBeLessThan(1e-3);
    expect(c.mixingGap!).toBeGreaterThan(0);
  });

  it("SABOTAGE: break the overall balance and the mixing gap opens", () => {
    const bad = CASCADE_STREAMS.map((s) =>
      s.name === "solvent" ? { ...s, F: 0.05 } : s);
    const feeds = findExtractorFeeds([CASCADE_PROFILE], CASCADE_KPIS,
      WITNESS_COMPONENTS);
    // The binding is by FLOW, so a solvent stream that no longer matches the
    // cascade's F_solvent is REFUSED before it can be drawn — the earlier of
    // the two honest outcomes.
    const inlets = bindInlets(bad, feeds[0]!.kpis, WITNESS_COMPONENTS);
    expect(inlets.ok).toBe(false);
  });

  it("reports a composition that does not close instead of renormalising", () => {
    const cols = { ...CASCADE_PROFILE.columns };
    const w = [...cols["xR_water"]!]; w[4] = w[4]! + 0.01;
    const c = buildFromRecorded({
      ...CASCADE_PROFILE, columns: { ...cols, xR_water: w },
    });
    expect(c.openCompositions.length).toBe(1);
    expect(c.openCompositions[0]).toMatch(/R_5/);
  });
});

// ---- The view geometry, on its own -----------------------------------------

describe("the view geometry", () => {
  it("projects the three pure components onto the three corners", () => {
    const id: [number, number, number] = [0, 1, 2];
    expect(project([1, 0, 0] as Tri, id)).toEqual({ x: 0, y: 0 });
    expect(project([0, 1, 0] as Tri, id)).toEqual({ x: 1, y: 0 });
    expect(project([0, 0, 1] as Tri, id).y).toBeCloseTo(Math.sqrt(3) / 2, 12);
  });

  it("the corner order is the DECLARED roles, not the CSV order", () => {
    // carrier bottom-left, solvent bottom-right, solute at the apex.
    expect(ORDER).toEqual([0, 2, 1]);
    const apex = project([0, 1, 0] as Tri, ORDER);   // pure ethanol
    expect(apex.y).toBeCloseTo(Math.sqrt(3) / 2, 12);
  });

  it("cornerOrder REFUSES a role the scan does not carry", () => {
    expect(() => cornerOrder(WITNESS_COMPONENTS, ["water", "toluene", "ethanol"]))
      .toThrow(/toluene/);
  });

  it("lineIntersection returns null on parallel lines, never a huge number", () => {
    expect(lineIntersection({ x: 0, y: 0 }, { x: 1, y: 0 },
      { x: 0, y: 1 }, { x: 1, y: 1 })).toBeNull();
    const p = lineIntersection({ x: 0, y: 0 }, { x: 1, y: 1 },
      { x: 0, y: 1 }, { x: 1, y: 0 });
    expect(p!.x).toBeCloseTo(0.5, 12);
    expect(p!.y).toBeCloseTo(0.5, 12);
  });

  it("pointLineDistance measures perpendicular distance, null on a point", () => {
    expect(pointLineDistance({ x: 0, y: 2 }, { x: 0, y: 0 }, { x: 1, y: 0 }))
      .toBeCloseTo(2, 12);
    expect(pointLineDistance({ x: 0, y: 2 }, { x: 1, y: 1 }, { x: 1, y: 1 }))
      .toBeNull();
  });

  it("distance and closureGap are what they say", () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(closureGap([0.5, 0.25, 0.25] as Tri)).toBeCloseTo(0, 12);
    expect(closureGap([0.5, 0.25, 0.3] as Tri)).toBeCloseTo(0.05, 12);
  });
});

// ---- The chapter's page arithmetic (C535 handbook form) ----------------------
// Synthetic geometry only: each function is plane geometry or a weighted mean,
// and is held to a case worked by hand.

describe("the page arithmetic of the worked examples", () => {
  const ORDER: [number, number, number] = [0, 2, 1];   // carrier, solvent, solute

  it("unproject is the inverse of project, inside and outside the triangle", () => {
    for (const x of [[0.2, 0.3, 0.5], [1, 0, 0], [-0.4, 0.1, 1.3]] as const) {
      const back = hn.unproject(hn.project(x, ORDER), ORDER);
      for (let i = 0; i < 3; ++i) expect(back[i]).toBeCloseTo(x[i]!, 12);
    }
  });

  it("mixComposition is the flow-weighted mean, and null for no flow", () => {
    const a = { name: "a", x: [0.8, 0.2, 0] as const, F: 1 };
    const b = { name: "b", x: [0, 0, 1] as const, F: 3 };
    const m = hn.mixComposition(a, b)!;
    expect(m[0]).toBeCloseTo(0.2, 12); expect(m[1]).toBeCloseTo(0.05, 12); expect(m[2]).toBeCloseTo(0.75, 12);
    expect(hn.mixComposition({ ...a, F: 0 }, { ...b, F: 0 })).toBeNull();
  });

  it("orientTies names the carrier-rich end the raffinate", () => {
    const [t] = hn.orientTies([{ id: 7, ends: [[0.01, 0.09, 0.9], [0.7, 0.28, 0.02]] }], 0);
    expect(t!.raffinate[0]).toBe(0.7);
    expect(t!.extract[2]).toBe(0.9);
  });

  it("shortestTie takes the minimum drawn length", () => {
    const ties = hn.orientTies([
      { id: 0, ends: [[0.9, 0.1, 0], [0, 0.1, 0.9]] },
      { id: 1, ends: [[0.5, 0.4, 0.1], [0.2, 0.4, 0.4]] },
    ], 0);
    const s = hn.shortestTie(ties, ORDER)!;
    expect(s.tie.id).toBe(1);
    expect(s.length).toBeCloseTo(0.3, 12);
    expect(hn.shortestTie([], ORDER)).toBeNull();
  });

  it("leverArms gives the ratio of the arms and the distance off the line", () => {
    const r = hn.leverArms({ x: 0.25, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(r.ratio).toBeCloseTo(1 / 3, 12);
    expect(r.offLine).toBeCloseTo(0, 12);
    expect(hn.leverArms({ x: 0.5, y: 0.1 }, { x: 0, y: 0 }, { x: 1, y: 0 }).offLine).toBeCloseTo(0.1, 12);
  });

  it("minimumSolvent reproduces a mixture built by hand, and brackets the feed", () => {
    //  Build the answer first: F and S, a chosen S/F = 0.5, so M is known;
    //  choose R_N, and put E on the line R_N-M beyond M.  The tie line
    //  through F with that extract end must return 0.5.
    const tri = (x: readonly [number, number, number]) => hn.project(x, ORDER);
    const Fx = [0.8, 0.2, 0] as const, Sx = [0, 0, 1] as const;
    const Mx = [0.8 / 1.5, 0.2 / 1.5, 0.5 / 1.5] as const;
    const RNx = [0.9, 0.08, 0.02] as const;
    const Ex = [0, 1, 2].map((i) => RNx[i]! + 1.8 * (Mx[i]! - RNx[i]!)) as unknown as readonly [number, number, number];
    //  Two "published" tie lines sharing that extract end, their raffinate
    //  ends either side of F along the carrier-solute edge.
    const ties = hn.orientTies([
      { id: 0, ends: [[0.82, 0.18, 0], Ex] },
      { id: 1, ends: [[0.78, 0.22, 0], Ex] },
      { id: 2, ends: [[0.6, 0.4, 0], Ex] },
    ], 0);
    const r = hn.minimumSolvent(tri(Fx), tri(Sx), tri(RNx), ties, ORDER);
    expect(r.considered).toBe(3);
    expect(r.below).not.toBeNull(); expect(r.above).not.toBeNull();
    expect(new Set([r.below!.tieId, r.above!.tieId])).toEqual(new Set([0, 1]));
    expect(r.below!.offset).toBeLessThan(0); expect(r.above!.offset).toBeGreaterThanOrEqual(0);
    expect(r.below!.ratio).toBeCloseTo(0.5, 10);
    expect(r.above!.ratio).toBeCloseTo(0.5, 10);
  });

  it("minimumSolvent gives no ratio when the crossing is outside the segment FS", () => {
    const tri = (x: readonly [number, number, number]) => hn.project(x, ORDER);
    //  E and R_N both on the carrier-solute edge: their line never meets FS inside.
    const ties = hn.orientTies([{ id: 0, ends: [[0.7, 0.3, 0], [0.1, 0.9, 0]] }], 0);
    const r = hn.minimumSolvent(tri([0.8, 0.2, 0]), tri([0, 0, 1]), tri([0.95, 0.05, 0]), ties, ORDER);
    const e = r.below ?? r.above;
    expect(e).not.toBeNull();
    expect(e!.ratio).toBeNull();
  });
});

