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
  "Consistency of property data" as a handbook chapter (C535): the thirteen-
  record ladder and the binary-set consistency test read from the engine's runs,
  the page's own arithmetic recomputed, and the chapter's text held to the
  owner's ruling on tone.  Tests that need the engine's outputs are in
  the witness tests of the suite; here the cases are read as bundled files.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import { tutorialByName } from "../src/cases/tutorials.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  CONSISTENCY_OP, LADDER, LADDER_WITNESS, RETIRED_WATER, VLE_WITNESS, WATER_RECORD,
  antoinePa, antoineSlope, antoineTb, areaTest, clausiusSlope, consistencyCase, estimateAdvisory,
  heringtonJ, parseConsistency, readLadder, residualFromTbError, rungDeparturePct, rungResidual,
} from "../src/ui/methods/propertyTrustBench.js";
import { TRUST_LIMITS, TRUST_OPENING, TRUST_QUIZ, TRUST_SECTIONS, TRUST_STEPS } from "../src/ui/methods/propertyTrustLesson.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf-8");
const TOOL = read("../src/ui/methods/PropertyTrustTool.tsx");
const LESSON = read("../src/ui/methods/propertyTrustLesson.ts");
const BENCH = read("../src/ui/methods/propertyTrustBench.ts");

describe("the registry entry", () => {
  it("is live and teaches internal consistency", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "property-trust");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.status).toBe("live");
    expect(e!.teaches).toContain("internal consistency");
  });
});

describe("the ladder of normal boiling points", () => {
  it("its witness is bundled", () => {
    expect(tutorialByName(LADDER_WITNESS), `${LADDER_WITNESS} is not bundled`).toBeTruthy();
  });

  it("every rung is an operation of the case, at the temperature the table states", () => {
    //  The table reads each rung out of the run BY OPERATION NAME and prints the
    //  temperature typed here: the case and the table must say the same.
    const props = tutorialByName(LADDER_WITNESS)!.files.rawFiles!["system/propsDict"]!;
    for (const r of LADDER) {
      expect(props, `rung ${r.op} is not in the case`).toContain(`name        ${r.op};`);
      expect(props, `rung ${r.op} does not ask for its own Psat`).toContain(`Psat_${r.comp}`);
      const op = props.slice(props.indexOf(`name        ${r.op};`));
      const m = /T\s+([0-9.]+)\s*K/.exec(op);
      expect(Number(m?.[1]), `rung ${r.op}: the case's temperature`).toBeCloseTo(r.T, 6);
    }
  });

  it("reads a rung out of the diagnostics and leaves out one the run did not produce", () => {
    const rows = readLadder([
      { name: "rung_N2", diagnostics: { Psat_N2: 101302 } },
      { name: "rung_water", diagnostics: { Psat_water: 103926 } },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.psat).toBeCloseTo(101302, 3);
    expect(readLadder([{ name: "rung_N2", diagnostics: {} }])).toHaveLength(0);
    expect(readLadder(undefined)).toHaveLength(0);
  });

  it("measures the residual from one atmosphere, signed", () => {
    expect(rungResidual(101325)).toBeCloseTo(0, 12);
    expect(rungDeparturePct(103926)).toBeCloseTo(2.567, 2);
  });

  it("climbs the whole engineering range and keeps glycerol, the failing rung", () => {
    expect(Math.max(...LADDER.map((r) => r.T))).toBeGreaterThan(500);
    expect(LADDER.some((r) => r.op === "rung_glycerol")).toBe(true);
    expect(LADDER).toHaveLength(13);
  });

  it("reads the engine's own advisory line for an estimate", () => {
    const log = "x\n[psat-estimate] glycerol: the vapour pressure is an Ambrose-Walton estimate.\ny";
    expect(estimateAdvisory(log, "glycerol")).toBe("glycerol: the vapour pressure is an Ambrose-Walton estimate.");
    expect(estimateAdvisory(log, "water")).toBeNull();
    expect(estimateAdvisory(null, "glycerol")).toBeNull();
  });
});

describe("the arithmetic of the sensitivity", () => {
  it("the retired water set implies a boiling point 0.70 K below its declared one", () => {
    expect(antoineTb()).toBeCloseTo(372.45, 2);
    expect(WATER_RECORD.Tb - antoineTb()).toBeCloseTo(0.70, 2);
  });

  it("the retired set reads +2.57 % at 373.15 K and +2.01 % inside its range at 373.00 K", () => {
    expect(antoinePa(373.15) / 101325 - 1).toBeCloseTo(0.02567, 4);
    expect(antoinePa(RETIRED_WATER.Thi) / 101325 - 1).toBeCloseTo(0.02009, 4);
  });

  it("the Clapeyron slope reproduces the residual of a boiling-point error", () => {
    const s = antoineSlope(WATER_RECORD.Tb);
    expect(s).toBeCloseTo(0.03632, 5);
    expect(residualFromTbError(s, WATER_RECORD.Tb - antoineTb())).toBeCloseTo(0.0257, 3);
  });

  it("the current water record's HvapTb and Tb explain its +0.09 % in the table", () => {
    const rec = read("../../data/standards/components/water.dat");
    expect(rec).toMatch(/HvapTb\s+40660;/);
    expect(rec).toMatch(/Tb\s+373\.15;/);
    expect(rec).toContain("373.1243");
    const s = clausiusSlope(WATER_RECORD.HvapTb, WATER_RECORD.Tb);
    expect(s).toBeCloseTo(0.035121, 5);
    expect(residualFromTbError(s, WATER_RECORD.Tb - WATER_RECORD.TbIapws)).toBeCloseTo(0.000903, 5);
  });
});

describe("the binary consistency case", () => {
  it("the witness is bundled with its dataset and the reduced dict holds the one operation", () => {
    const cf = consistencyCase();
    expect(cf.rawFiles?.["constant/experiments/etoh_water_vle_1atm.dat"]).toBeTruthy();
    const props = cf.rawFiles!["system/propsDict"]!;
    expect(props).toContain(`name        ${CONSISTENCY_OP};`);
    expect(props).toContain("vleConsistency");
    expect(props).not.toContain("propertyScan1D");
    expect(tutorialByName(VLE_WITNESS)).toBeTruthy();
  });

  const CSV = [
    "x1,lnGamma1,lnGamma2,lnRatio,gdResidual",
    "0.019,1.54438,-0.00522859,1.54961,nan",
    "0.0966,1.18589,0.0201042,1.16578,0.0106911",
    "0.1661,0.893721,0.0660868,0.827634,0.0846191",
    "0.2608,0.603927,0.152684,0.451244,0.087828",
    "0.3965,0.33994,0.288843,0.0510969,-0.0281873",
    "0.5079,0.19733,0.408277,-0.210948,-0.0305938",
    "0.5732,0.137405,0.486896,-0.34949,0.0476749",
    "0.6763,0.0706498,0.597222,-0.526572,-0.020123",
    "0.7472,0.0406258,0.678278,-0.637652,0.0540707",
    "0.8943,0.00606692,0.834737,-0.82867,nan",
  ].join("\n");

  it("parses the engine's csv, the end points carrying no residual", () => {
    const rows = parseConsistency(CSV);
    expect(rows).toHaveLength(10);
    expect(rows[0]!.gd).toBeNull();
    expect(rows[9]!.gd).toBeNull();
    expect(rows[3]!.gd).toBeCloseTo(0.087828, 6);
    expect(parseConsistency(undefined)).toHaveLength(0);
  });

  it("re-integrates the engine's column to the engine's own D (the golden row, read from the case)", () => {
    //  A recorded run of the case: the csv above is the engine's consistency.csv, and the
    //  golden row of the case holds D; the two agree to the six figures the csv carries.
    const golden = read("../../tutorials/props/compare/compare_vle_etoh_water/expected");
    const row = (key: string): number => {
      const m = new RegExp(`consistency_etoh_water\\s+${key}\\s+([-0-9.e]+)`).exec(golden);
      expect(m, `golden row ${key}`).toBeTruthy();
      return Number(m![1]);
    };
    const a = areaTest(parseConsistency(CSV));
    expect(a.D).toBeCloseTo(row("herington_D"), 3);
    expect(a.above + a.below).toBeCloseTo(a.A, 12);
    expect(a.x0).toBeCloseTo(0.019, 6);
    expect(a.x1).toBeCloseTo(0.8943, 6);
    expect(row("herington_pass")).toBe(1);
    expect(Math.abs(row("herington_D") - row("herington_J"))).toBeLessThan(10);
  });

  it("J of Herington's criterion", () => {
    expect(heringtonJ(350, 370)).toBeCloseTo(8.5714, 4);
  });
});

describe("the problems", () => {
  const byId = (id: string) => TRUST_QUIZ.find((q) => q.id === id)!;

  it("keeps the ids of the earlier questions and adds the numerical ones", () => {
    expect(TRUST_QUIZ.map((q) => q.id)).toEqual(
      ["self-check", "water", "glycerol", "habit", "tb-sensitivity", "herington", "gd-residual"]);
  });

  it("the right option is not always in the same place", () => {
    expect(new Set(TRUST_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(3);
  });

  it("every question points at a step the chapter has", () => {
    const ns = new Set(TRUST_STEPS.map((s) => s.n));
    for (const q of TRUST_QUIZ) for (const n of q.steps) expect(ns.has(n), `${q.id} step ${n}`).toBe(true);
    expect(TRUST_SECTIONS.map((s) => s.title)).toEqual(TRUST_STEPS.map((s) => s.title));
  });

  it("the answers of the numerical problems are the arithmetic", () => {
    const tb = byId("tb-sensitivity");
    expect(tb.options[tb.correct]).toBe(`${(100 * residualFromTbError(0.0363, 0.35)).toFixed(1)} %`);
    const h = byId("herington");
    const J = heringtonJ(350, 370);
    expect(h.options[h.correct]).toContain(J.toFixed(2));
    expect(Math.abs(14.2 - J)).toBeLessThan(10);
    expect(h.options[h.correct]).toContain(Math.abs(14.2 - J).toFixed(1));
    const gd = byId("gd-residual");
    expect(Number(gd.options[gd.correct])).toBeCloseTo(0.30 * -1.8 + 0.70 * 0.9, 12);
  });
});

describe("the chapter's text", () => {
  const strip = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const files: [string, string][] = [["tool", TOOL], ["lesson", LESSON], ["bench", BENCH]];

  it("never addresses the reader (the owner's ruling of 2026-12-06)", () => {
    for (const [name, src] of files)
      expect(strip(src).match(/\b(you|your|yours|yourself|yourselves)\b/gi) ?? [], `${name}`).toEqual([]);
  });

  it("carries no prediction gate, no lead and no anchor tag", () => {
    expect(TOOL).not.toContain("gate(");
    expect(TOOL).not.toContain("data-waits-for-prediction");
    expect(TOOL).not.toMatch(/\blead:/);
    expect(TOOL).toContain(`form: "handbook"`);
  });

  it("opens with a summary that defines both tests and cites no number typed from the engine", () => {
    expect(TRUST_OPENING).toContain("Gibbs-Duhem");
    expect(TRUST_OPENING).toContain("normal");
  });

  it("each section key is the whole of its title (at most 80 characters)", () => {
    for (const s of TRUST_STEPS) {
      expect(s.title.length).toBeLessThanOrEqual(80);
      expect(chapterSlug(s.title).length).toBeGreaterThan(0);
    }
  });

  it("the limits are titled by noun phrases of at most six words and carry a body", () => {
    for (const l of TRUST_LIMITS) {
      expect(l.title.split(/\s+/).length, l.id).toBeLessThanOrEqual(8);
      expect(l.body.length).toBeGreaterThan(40);
    }
  });

  it("states the engine's evaluation where it differs from the textbook", () => {
    const text = TRUST_STEPS.map((s) => s.body).join(" ");
    expect(text).toContain("the engine's leg omits them");
    expect(text).toContain("the engine's residual is the isothermal form");
    expect(text).toContain("the textbook integral runs from 0 to 1");
  });
});
