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
  "Liquid-mixture models and the information each requires" (tool
  `four-ways-mixture`), a handbook chapter since C535.  These pins hold:

    * the chapter has the handbook form: no lead, no prediction gate, one
      section per quantity or method, problems with the earlier ids;
    * the case it runs is bundled with its four scans, the consistency
      operation and the measured set, and the page reads the files and
      diagnostics by the names the case declares;
    * the figure, the azeotrope table and the deviation table are the
      ENGINE's output (the readers select, they do not compute);
    * every figure quoted from a recorded case equals the golden row it is
      rounded from, in the tool file and in the problems;
    * COSMO-SAC and PC-SAFT are sections, not curves, with the reason stated;
    * the Wilson record's unstated source is said on the page.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import { tutorialByName } from "../src/cases/tutorials.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  AAD_MODELS, CONSISTENCY_OP, FOUR_WAYS_LIMITS, FOUR_WAYS_OPENING, FOUR_WAYS_QUIZ, FOUR_WAYS_STEPS,
  HELDOUT_RUN, MEASURED_CSV, MEASURED_SET, MIXTURE_WITNESS, MODEL_CHECKS, MODEL_LADDER,
  TWIN_FLASH_RUN, lowestPoint, readTxyCsv,
} from "../src/ui/methods/FourWaysMixtureTool.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/FourWaysMixtureTool.tsx", import.meta.url),
  "utf-8");
const LESSON = readFileSync(
  new URL("../src/ui/methods/fourWaysMixtureLesson.ts", import.meta.url),
  "utf-8");
const prose = (src: string): string => src.replace(/"\s*\n\s*\+\s*"/g, "").replace(/\s+/g, " ");
const golden = (text: string, key: RegExp): number => {
  const m = text.match(key);
  expect(m, `${key} is not in the golden`).toBeTruthy();
  return Number(m![1]);
};
/** `typed` is `value` rounded to the digits it was typed with. */
const roundsTo = (value: number, typed: number, decimals: number): void => {
  expect(Number(value.toFixed(decimals))).toBe(typed);
};

//  The goldens the chapter quotes recorded figures from.
const ROOT = new URL("../../", import.meta.url);
const expectedOf = (bundled: string): string =>
  readFileSync(new URL(`tutorials/${bundled}/expected`, ROOT), "utf-8");
const flash20 = expectedOf(TWIN_FLASH_RUN.case);
const fitNRTL02 = expectedOf(HELDOUT_RUN.case);

describe("the registry entry", () => {
  it("is live, notes-kind, in Thermodynamics, with engine and reference origins", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "four-ways-mixture");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.kind).toBe("notes");
    expect(e!.status).toBe("live");
    expect(e!.discipline).toBe("Thermodynamics");
    expect(e!.theory).toBe("ch:pcsaft");
    //  The page draws these two origins and no other (methodOrigins.test.ts).
    expect(e!.origins).toEqual(["engine", "reference"]);
    expect(SRC).not.toMatch(/of="page"|"page"\]|"assumption"/);
  });
});

describe("the handbook form", () => {
  it("is a handbook chapter with no lead, gate or anchor tag", () => {
    expect(SRC).toContain('form: "handbook"');
    expect(SRC).toContain("question: FOUR_WAYS_OPENING");
    expect(SRC).not.toMatch(/\blead\b\s*[:,=]/);
    expect(SRC).not.toMatch(/gate\(|data-waits-for-prediction|predictions:|anchor:/);
  });

  it("the opening paragraph is a summary, free of coaching", () => {
    expect(FOUR_WAYS_OPENING.length).toBeGreaterThan(300);
    for (const text of [FOUR_WAYS_OPENING, prose(LESSON)])
      for (const w of [/\byou(r)?\b/i, /by the end/i, /in ten minutes/i, /misconception/i, /\(step \d/])
        expect(text, `coaching wording ${w}`).not.toMatch(w);
  });

  it("one section per quantity or method, each titled by it", () => {
    expect(FOUR_WAYS_STEPS.map((s) => s.title)).toEqual([
      "Bubble temperature and vapour composition at fixed pressure",
      "Thermodynamic consistency of the measured data",
      "Ideal solution", "Wilson record of the case", "NRTL record of the pair", "UNIFAC on the pair", "COSMO-SAC and the profiles of the public tree", "PC-SAFT",
      "Azeotrope of the pair seen by four models", "Average absolute deviation", "Selection of a model",
    ]);
    //  Every step is placed in a section of the page.
    for (const s of FOUR_WAYS_STEPS)
      expect(SRC, `step ${s.n} is not placed`).toMatch(new RegExp(`(section\\("[a-z-]+", ${s.n}[,)]|kind: "step", n: ${s.n} )`));
  });

  it("five worked examples, numbered in the order they are defined", () => {
    const ns = [...SRC.matchAll(/<Example n=\{(\d)\} title="([^"]+)"/g)].map((m) => Number(m[1]));
    expect([...ns].sort()).toEqual([1, 2, 3, 4, 5]);
    for (const m of SRC.matchAll(/<Example n=\{\d\} title="([^"]+)"/g))
      expect(`Example 1. ${m[1]}`.length, `the title "${m[1]}" is cut in its chapter key`).toBeLessThanOrEqual(80);
  });

  it("the problems keep the earlier ids and point at existing steps", () => {
    expect(FOUR_WAYS_QUIZ.map((q) => q.id)).toEqual([
      "one-question", "ideal-floor", "fit-scope", "graded-by", "rows-left-out", "table-choices", "pcsaft-vs-nrtl",
    ]);
    const ns = new Set(FOUR_WAYS_STEPS.map((s) => s.n));
    for (const q of FOUR_WAYS_QUIZ) for (const n of q.steps ?? []) expect(ns.has(n), `${q.id} -> step ${n}`).toBe(true);
  });

  it("each limit is titled by a noun phrase", () => {
    expect(FOUR_WAYS_LIMITS.length).toBeGreaterThanOrEqual(5);
    for (const l of FOUR_WAYS_LIMITS) {
      expect(l.title, l.id).not.toMatch(/[.!?]$/);
      expect(l.title, l.id).not.toMatch(/\b(is|are|does|do|cannot|never)\b/i);
    }
  });
});

describe("the case reaches the browser", () => {
  it("is named by its bundled identifier", () => {
    expect(MIXTURE_WITNESS.startsWith("tutorials/")).toBe(false);
    expect(SRC).not.toContain("tutorials/");
  });

  it("is bundled with the four scans, the consistency operation and the data", () => {
    const t = tutorialByName(MIXTURE_WITNESS);
    expect(t, `${MIXTURE_WITNESS} is not bundled: the figure would be empty`).toBeTruthy();
    const props = t!.files.rawFiles!["system/propsDict"]!;
    for (const m of AAD_MODELS) {
      expect(props, `${m.op} left the case`).toContain(`name        ${m.op};`);
      expect(props, `${m.csv} is not the file ${m.op} writes`).toContain(`file ${m.csv};`);
    }
    expect(props).toContain("vleConsistency");
    expect(props).toContain(`name        ${CONSISTENCY_OP};`);
    expect(props).toContain(`name      ${MEASURED_SET};`);
    expect(MEASURED_CSV).toBe(`exp_${MEASURED_SET}.csv`);
    //  The frame the chapter states: gamma-phi, ideal-gas vapour, pure-liquid standard state.
    const thermo = t!.files.rawFiles!["constant/thermoPhysPropDict"]!;
    expect(thermo).toMatch(/formulation\s+gammaPhi;/);
    expect(thermo).toMatch(/fugacityModel\s+idealGas;/);
    expect(thermo).toMatch(/standardState\s+pureLiquid;/);
  });

  it("the four curves are 51 points each and the measured set twelve", () => {
    const props = tutorialByName(MIXTURE_WITNESS)!.files.rawFiles!["system/propsDict"]!;
    expect(props.match(/n 51;/g)).toHaveLength(4);
    const data = tutorialByName(MIXTURE_WITNESS)!.files.rawFiles!["constant/experiments/etoh_water_vle_1atm.dat"]!;
    const rows = data.slice(data.indexOf("data")).split("\n").filter((l) => /^\s+[0-9.]+\s+[0-9.]+\s+[0-9.]+\s*$/.test(l));
    expect(rows).toHaveLength(12);
    expect(prose(LESSON)).toContain("twelve measured points");
    expect(prose(LESSON)).toContain("51 such solutions");
  });

  it("the Wilson record is the case's own and of unstated source, and the page says so", () => {
    const rec = tutorialByName(MIXTURE_WITNESS)!.files.rawFiles!["constant/parameters/Wilson/ethanol-water.dat"]!;
    expect(rec).toMatch(/origin\s+assumed;/);
    expect(prose(LESSON)).toContain("the case names no source for them");
    expect(AAD_MODELS.find((m) => m.op === "txy_wilson")!.source).toContain("source unstated");
  });
});

describe("the readers of the engine's files", () => {
  const csv = "x[ethanol],T_bubble,y_eq_ethanol\n0,373.1,0\n0.5,352.9,0.66\n0.9,351.3,0.9\n1,351.5,1\n";

  it("readTxyCsv takes the three columns by name", () => {
    const c = readTxyCsv(csv)!;
    expect(c.x).toEqual([0, 0.5, 0.9, 1]);
    expect(c.T[2]).toBe(351.3);
    expect(c.y[1]).toBe(0.66);
    expect(readTxyCsv(undefined)).toBeNull();
    expect(readTxyCsv("a,b\n1,2\n")).toBeNull();
  });

  it("lowestPoint selects a point of the curve and says whether it is interior", () => {
    expect(lowestPoint(readTxyCsv(csv)!)).toEqual({ x: 0.9, T: 351.3, y: 0.9, interior: true });
    const monotone = readTxyCsv("x[a],T_bubble,y_eq_a\n0,373,0\n0.5,360,0.7\n1,351,1\n")!;
    expect(lowestPoint(monotone)).toEqual({ x: 1, T: 351, y: 1, interior: false });
  });

  it("the deviation table and the diagnostics are read, not computed", () => {
    expect(SRC).toContain("res?.validation?.find((v) => v.dataset === MEASURED_SET)");
    expect(SRC).toContain("res?.operationResults?.find((o) => o.name === CONSISTENCY_OP)");
    for (const k of ["herington_D", "herington_J", "herington_pass", "n_points", "gamma1_inf", "gamma2_inf", "gd_mean_resid"])
      expect(SRC, `the diagnostic ${k}`).toContain(`"${k}"`);
    //  The golden of the case carries the same names.
    const expected = expectedOf(MIXTURE_WITNESS);
    for (const k of ["herington_D", "herington_J", "herington_pass"])
      expect(expected).toMatch(new RegExp(`${CONSISTENCY_OP}\\s+${k}\\s`));
    for (const m of AAD_MODELS)
      for (const p of ["T_bubble", "y_eq_ethanol"])
        expect(expected).toContain(`${m.op}.${p}.aadAbs`);
  });
});

describe("the recorded figures equal their goldens", () => {
  //  A figure quoted from a recorded case is a second home; each is held to
  //  the golden row it is rounded from.
  it("the two flashes of Example 3", () => {
    const row = (unit: string, key: string): number =>
      golden(flash20, new RegExp(`${unit}\\s+${key}\\s+([0-9.eE+-]+)`));
    roundsTo(row("flashNRTL", "K_ethanol"), TWIN_FLASH_RUN.nrtl.K_ethanol, 2);
    roundsTo(row("flashNRTL", "K_water"), TWIN_FLASH_RUN.nrtl.K_water, 3);
    roundsTo(row("flashNRTL", "V_over_F"), TWIN_FLASH_RUN.nrtl.V_over_F, 3);
    roundsTo(row("flashPCSAFT", "K_ethanol"), TWIN_FLASH_RUN.pcsaft.K_ethanol, 1);
    roundsTo(row("flashPCSAFT", "K_water"), TWIN_FLASH_RUN.pcsaft.K_water, 3);
    roundsTo(row("flashPCSAFT", "V_over_F"), TWIN_FLASH_RUN.pcsaft.V_over_F, 3);
    expect(row("flashNRTL", "T")).toBe(TWIN_FLASH_RUN.T_K);
    expect(row("flashPCSAFT", "T")).toBe(TWIN_FLASH_RUN.T_K);
    expect(row("flashNRTL", "P")).toBe(101325);
    //  The problem that quotes them, in the lesson module.
    const q = FOUR_WAYS_QUIZ.find((x) => x.id === "pcsaft-vs-nrtl")!;
    expect(q.q).toContain("358.15 K");
    expect(q.q).toContain(`K_ethanol = ${TWIN_FLASH_RUN.nrtl.K_ethanol}`);
    expect(q.q).toContain(`K_ethanol = ${TWIN_FLASH_RUN.pcsaft.K_ethanol}`);
    expect(q.feedback).toContain(`${TWIN_FLASH_RUN.nrtl.V_over_F} against ${TWIN_FLASH_RUN.pcsaft.V_over_F}`);
  });

  it("the held-out comparison of Example 2", () => {
    roundsTo(golden(fitNRTL02, /aad_heldout_K\s+([0-9.eE+-]+)/), HELDOUT_RUN.aadFitted_K, 3);
    roundsTo(golden(fitNRTL02, /score_catalogue_pair_at_101kPa aad\s+([0-9.eE+-]+)/), HELDOUT_RUN.aadCatalogue_K, 3);
    expect(golden(fitNRTL02, /score_catalogue_pair_at_101kPa n_data\s+([0-9.eE+-]+)/)).toBe(HELDOUT_RUN.nHeldOut);
    const q = FOUR_WAYS_QUIZ.find((x) => x.id === "fit-scope")!;
    expect(q.q).toContain(`${HELDOUT_RUN.aadCatalogue_K.toFixed(3)} K`);
    expect(q.q).toContain(`${HELDOUT_RUN.aadFitted_K.toFixed(3)} K`);
  });

  it("each recorded example carries its case and commit", () => {
    for (const r of [HELDOUT_RUN, TWIN_FLASH_RUN]) {
      expect(r.case.startsWith("tutorials/")).toBe(false);
      expect(r.engineCommit).toMatch(/^[0-9a-f]{7,40}$/);
    }
    expect(SRC).toContain('run={{ mode: "recorded", case: HELDOUT_RUN.case, commit: HELDOUT_RUN.engineCommit }}');
    expect(SRC).toContain('run={{ mode: "recorded", case: F.case, commit: F.engineCommit }}');
  });
});

describe("the models and what each requires", () => {
  it("six models, each citing an engine file", () => {
    expect(MODEL_LADDER.map((m) => m.name)).toEqual(
      ["Ideal solution", "Wilson", "NRTL", "UNIFAC", "COSMO-SAC", "PC-SAFT"]);
    for (const m of MODEL_LADDER) {
      expect(m.cite, `${m.name} lost its citation`).toMatch(/^src\/thermo\//);
      expect(m.requires.length).toBeGreaterThan(10);
    }
  });

  it("COSMO-SAC states the synthetic profiles and the import route", () => {
    const step = FOUR_WAYS_STEPS.find((s) => s.title === "COSMO-SAC and the profiles of the public tree")!;
    expect(step.body).toContain("synthetic teaching surrogates");
    expect(step.body).toContain("bin/choupo-import-cosmo");
    expect(step.body).toContain("absent from the figure and from the table of deviations");
  });

  it("PC-SAFT is an equation of state with an association scheme", () => {
    const step = FOUR_WAYS_STEPS.find((s) => s.title === "PC-SAFT")!;
    expect(step.body).toContain("An equation of state, as distinct from an activity model");
    expect(step.body).toContain("association scheme");
    expect(step.body).toContain("2B");
    expect(step.body).toContain("absent from the table of deviations");
  });

  it("only the four activity models are curves and rows", () => {
    expect(AAD_MODELS.map((m) => m.op)).toEqual(["txy_ideal", "txy_wilson", "txy_nrtl", "txy_unifac"]);
  });

  it("a fitted pair is stated to hold over its data, and the choices behind the deviation are named", () => {
    const nrtl = FOUR_WAYS_STEPS.find((s) => s.title === "NRTL record of the pair")!;
    expect(nrtl.body).toContain("they hold over the pressures, temperatures and compositions of the data they were regressed on");
    expect(nrtl.body).toContain("they did not enter the regression");
    const aad = FOUR_WAYS_STEPS.find((s) => s.title === "Average absolute deviation")!;
    expect(aad.body).toContain("one data set");
    expect(aad.body).toContain("two properties");
    expect(aad.body).toContain("one statistic");
    expect(aad.body).toContain("never the reverse");
  });

  it("the engine's relations are stated with their files", () => {
    for (const f of [
      "src/unitOperations/saturation/BubblePoint.cpp", "src/thermo/ThermoPackage.cpp",
      "src/propertyOps/VleConsistency.cpp", "src/thermo/activityCoefficient/Wilson.cpp",
      "src/thermo/activityCoefficient/NRTL.cpp", "src/thermo/activityCoefficient/UNIFAC.cpp",
      "src/thermo/activityCoefficient/CosmoSac.cpp", "src/thermo/equationOfState/PCSAFT.cpp",
      "src/applications/choupoProps/AadCompare.cpp",
    ]) {
      expect(prose(LESSON), f).toContain(f);
      expect(() => readFileSync(new URL(f, ROOT)), `${f} is not in the tree`).not.toThrow();
    }
    //  Where the engine's area test differs from the usual statement, both are given.
    const cons = FOUR_WAYS_STEPS.find((s) => s.n === 2)!.body;
    expect(cons).toContain("|D − J| < 10");
    expect(cons).toContain("D − J < 10");
    expect(cons).toContain("interior measured points");
  });

  it("five checks close the chapter", () => {
    expect(MODEL_CHECKS).toHaveLength(5);
    const all = MODEL_CHECKS.join(" ").toLowerCase();
    for (const k of ["information", "evidence", "predictive", "gamma-phi", "measured"])
      expect(all, `the checks lost "${k}"`).toContain(k);
    expect(SRC).toContain("mixrules01_natural_gas");
  });
});
