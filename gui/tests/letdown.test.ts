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
  The pressure-letdown EduTool (C64), held to the tree and to the open
  implementation its valve relations were read from.

  What it holds, block by block:
    * the shelf, the kind, and the links both ways with overpressure (a
      `leadsTo` in each direction that lands on a step the other page has);
    * the valve arithmetic against the doctest values of the `fluids`
      control-valve functions it was read from (the standard was not read;
      these are the numbers that implementation prints), and its own
      continuity at the choke;
    * the witness's two inlets against the plant's converged files, the
      props witness's liquid against letdown01's own converged drum liquid
      and its temperature against the ValveHP T_out golden, and the shipped
      pressures against SHIPPED_P_OUT;
    * the storage-pressure override, applied to the real witness;
    * the numbers the page's prose and the registry line state, recomputed
      from the goldens (the hand estimate of the flash, the volume ratio,
      the pressure ratio of 70, the valve closing on the report's surface);
    * the liquid density the page states (C112 item 7): both witnesses on
      the catalogue's 25 C Vliq, the engine's Rackett density at the
      boiling point within half a per cent of the record's own reference
      value, and the retired "an eighth too high" limit kept out;
    * the drawings, rendered on the shipped numbers, with no NaN and an
      aria-label each;
    * the C70 review (2026-10-12): the gas cap x_eff, step 10's choke
      numbers recomputed from the goldens, and the phrases the review
      removed kept out;
    * the lesson text: no quotation marks, every equation parses, every
      engine citation lands on the line it names.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import {
  LETDOWN_PLANT, LETDOWN_PROPS, LETDOWN_WITNESS, SHIPPED_P_OUT, VALVES,
  cavitationIndex, chokedLiquidDrop, chokedLiquidOutletPressure,
  chokedPressureRatio, criticalPressureRatio, effectivePressureRatio,
  expansionFactor, flashFractionEstimate, liquidCriticalRatioFactor,
  liquidRegime, nozzleFlowFraction, physicalVenaContracta, recordScalar,
  stagedDrop, stagesToAvoidVapour, storagePressureOverride,
  valveFlowFraction, venaContractaPressure,
} from "../src/ui/methods/letdown.js";
import {
  BubbleCollapseDrawing, ChokedFlowChart, InstallationDrawing,
  RecoveryDrawing, SeriesDrawing, StagesDrawing, TrimsDrawing,
  ValveProfileDrawing,
} from "../src/ui/methods/letdownDrawings.js";
import {
  LETDOWN_CITES, LETDOWN_LIMITS, LETDOWN_OPENING, LETDOWN_QUIZ, LETDOWN_SOURCES, LETDOWN_STEPS,
} from "../src/ui/methods/letdownLesson.js";
import { EXPERIMENTS_STEPS } from "../src/ui/methods/thermoExperimentsLesson.js";
import { OVERPRESSURE_STEPS } from "../src/ui/methods/overpressureLesson.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { LetdownTool } from "../src/ui/methods/LetdownTool.js";
import { witnessOutput } from "./witnessRead.js";
import { readCaseRecord } from "./caseRecordRead.js";

const tree = (rel: string): string =>
  readFileSync(new URL(`../../${rel}`, import.meta.url), "utf-8");
/** A witness's NH3 record as the engine resolves it (the case's own, else the catalogue's). */
const nh3Record = (caseDir: string): string =>
  readCaseRecord(fileURLToPath(new URL(`../../tutorials/${caseDir}/constant/components/NH3.dat`, import.meta.url)));
const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);
const FLOWSHEET = "system/flowsheetDict";
const PROPS = "system/propsDict";

/** A `kpi <unit> <key> <value>` / `diag <op> <key> <value>` golden row. */
function golden(caseDir: string, kind: string, name: string, key: string): number {
  const m = new RegExp(`^${kind}\\s+${name}\\s+${key}\\s+([-+0-9.eE]+)`, "m")
    .exec(tree(`tutorials/${caseDir}/expected`));
  if (!m) throw new Error(`${caseDir}: no golden ${kind} ${name}.${key}`);
  return Number(m[1]);
}

/** The component flows [kmol/h] of a stream file, or of a `composition {}`
 *  block, in file order. */
function flows(text: string): { [c: string]: number } {
  const out: { [c: string]: number } = {};
  for (const m of text.matchAll(/^\s*([A-Za-z0-9]+)\s+([-+0-9.eE]+)\s+kmol\/h;/gm))
    out[m[1]!] = Number(m[2]);
  return out;
}
function compositionOf(propsDict: string, op: string): { [c: string]: number } {
  const at = propsDict.search(new RegExp(`\\bname\\s+${op}\\s*;`));
  const blk = /composition\s*\{([^}]*)\}/.exec(propsDict.slice(at))![1]!;
  const out: { [c: string]: number } = {};
  for (const e of blk.matchAll(/([A-Za-z0-9_]+)\s+([-+0-9.eE]+)\s*;/g)) out[e[1]!] = Number(e[2]);
  return out;
}
const scalar = (text: string, key: string): number =>
  Number(new RegExp(`^${key}\\s+([-+0-9.eE]+)`, "m").exec(text)![1]);

/** The chapter keys of the page before it became a handbook chapter (C535),
 *  each with the TITLE of the section that now treats its subject.  The
 *  architect copies this table into CHAPTER_ALIASES (chapters.ts) as
 *  old key -> chapterSlug(title); the test below holds every title to a
 *  heading the rendered page has. */
const OLD_CHAPTER_KEYS: Readonly<Record<string, string>> = {
  "the-question": "Letdown case and pressure profile",
  "try-it-with-the-engine": "Letdown case and pressure profile",
  "what-you-see": "Staged pressure reduction",
  "why-it-goes-wrong": "Noise",
  "check-your-understanding": "Problems",
  "part-1-one-letdown-with-the-engine-running": "Isenthalpic expansion",
  "part-2-gas-choked-flow": "Choked flow of a gas in a nozzle",
  "part-3-liquid-the-vena-contracta": "Pressure recovery and the vena contracta",
  "part-4-how-industry-takes-the-drop": "Staged pressure reduction",
  "part-5-noise": "Noise",
  "the-letdown-run-by-the-engine": "Letdown case and pressure profile",
  "the-purge-letdown-how-far-past-the-choke": "Choked flow of a gas in a control valve",
  "the-second-throttle-where-the-vena-contracta-sits": "Pressure recovery and the vena contracta",
  "the-stages-slider": "Staged pressure reduction",
  "what-a-turbine-would-take-back": "Energy recovery: hydraulic turbine and expander",
  "the-three-valves-in-decibels-against-each-other": "Noise",
  "a-letdown-is-a-throttle-and-a-throttle-keeps-the-enthalpy": "Isenthalpic expansion",
  "what-the-liquid-does-first-the-gas-it-held-then-the-ammonia-itself":
    "Flashing of a liquid and the vapour fraction at the outlet",
  "the-volume-why-the-outlet-is-the-problem": "Volumetric flow and line velocity at the outlet",
  "choked-flow-the-mass-flow-stops-rising-when-the-throat-is-sonic": "Choked flow of a gas in a nozzle",
  "in-a-valve-the-choke-is-set-by-the-factor-x-t": "Choked flow of a gas in a control valve",
  "past-the-choke-more-pressure-drop-buys-no-mass-flow": "Joule-Thomson temperature change of a gas",
  "in-a-liquid-valve-the-lowest-pressure-is-not-at-the-outlet": "Pressure recovery and the vena contracta",
  "cavitation-vapour-that-forms-and-then-collapses": "Cavitation",
  "flashing-vapour-that-stays": "Flashing in the valve",
  "a-liquid-valve-chokes-too": "Choked flow of a liquid",
  "take-the-drop-in-stages": "Staged pressure reduction",
  "tortuous-paths-and-drilled-cages": "Multi-stage trims: drilled cages and tortuous paths",
  "where-the-valve-stands-and-a-second-restriction": "Installation of a flashing valve and restrictions in series",
  "recover-the-energy-instead-of-dissipating-it": "Energy recovery: hydraulic turbine and expander",
  "noise-a-very-small-fraction-of-a-large-power": "Noise",
  "when-the-valve-passes-gas-it-was-not-sized-for": "Gas blow-by through a liquid letdown valve",
};
/** The titles the page had as steps, in step order 1..16 (the keys above are their slugs). */
const OLD_STEP_TITLES: readonly string[] = [
  "A letdown is a throttle, and a throttle keeps the enthalpy",
  "What the liquid does: first the gas it held, then the ammonia itself",
  "The volume: why the outlet is the problem",
  "Choked flow: the mass flow stops rising when the throat is sonic",
  "In a valve, the choke is set by the factor x_T",
  "Past the choke, more pressure drop buys no mass flow",
  "In a liquid valve the lowest pressure is not at the outlet",
  "Cavitation: vapour that forms, and then collapses",
  "Flashing: vapour that stays",
  "A liquid valve chokes too",
  "Take the drop in stages",
  "Tortuous paths and drilled cages",
  "Where the valve stands, and a second restriction",
  "Recover the energy instead of dissipating it",
  "Noise: a very small fraction of a large power",
  "When the valve passes gas it was not sized for",
];

describe("letdown: a handbook chapter (C535)", () => {
  const src = readFileSync(new URL("../src/ui/methods/LetdownTool.tsx", import.meta.url), "utf-8");
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(LetdownTool)));
  const headings = [...html.matchAll(/<h([45])[^>]*>(.*?)<\/h\1>/g)]
    .map((m) => m[2]!.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;/g, "'"));
  it("takes the handbook form: no lead, no prediction gate, no anchor tag", () => {
    expect(src).toMatch(/form: "handbook"/);
    expect(src).not.toMatch(/\blead[,:]|gate\(|data-waits-for-prediction|kind: "predict"|anchor:/);
    expect(html).toContain("data-handbook-opening");
    expect(html).not.toContain("data-lesson-anchor-tag");
  });
  it("opens on its summary, then the figure and its controls, before any other section", () => {
    expect(LETDOWN_OPENING).toMatch(/enthalpy unchanged/);
    expect(html.indexOf("data-handbook-opening")).toBeLessThan(html.indexOf("data-letdown-figure"));
    expect(html.indexOf("data-letdown-figure")).toBeLessThan(html.indexOf('data-handbook-section="isenthalpic"'));
    expect(html).toContain("data-opening-number");
  });
  it("one section per quantity or method, titled by it, in this order", () => {
    const h4 = [...html.matchAll(/<h4[^>]*>(.*?)<\/h4>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));
    expect(h4).toEqual([
      "Letdown case and pressure profile",
      "Isenthalpic expansion",
      "Flashing of a liquid and the vapour fraction at the outlet",
      "Volumetric flow and line velocity at the outlet",
      "Choked flow of a gas in a nozzle",
      "Choked flow of a gas in a control valve",
      "Joule-Thomson temperature change of a gas",
      "Pressure recovery and the vena contracta",
      "Cavitation",
      "Flashing in the valve",
      "Choked flow of a liquid",
      "Staged pressure reduction",
      "Multi-stage trims: drilled cages and tortuous paths",
      "Installation of a flashing valve and restrictions in series",
      "Energy recovery: hydraulic turbine and expander",
      "Noise",
      "Gas blow-by through a liquid letdown valve",
      "Sources, and how each was reached",
      "Problems",
      "Limits and sources",
    ]);
  });
  it("thirteen worked examples, numbered in reading order, each where its quantity is defined", () => {
    const ex = [...html.matchAll(/<h5[^>]*>Example (\d+)\. /g)].map((m) => Number(m[1]));
    expect(ex).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(html.indexOf('data-example="6"')).toBeGreaterThan(html.indexOf('data-handbook-section="joule-thomson"'));
    expect(html.indexOf('data-example="6"')).toBeLessThan(html.indexOf('data-handbook-section="vena-contracta"'));
  });
  it("every old chapter key leads to a heading the page has", () => {
    const keys = new Set(headings.map(chapterSlug));
    for (const [old, title] of Object.entries(OLD_CHAPTER_KEYS)) {
      expect(keys.has(chapterSlug(title)), `${old} -> ${title}`).toBe(true);
      expect(old).not.toMatch(/does-not|refuses|cannot|no-longer/);
    }
    for (const t of OLD_STEP_TITLES) expect(OLD_CHAPTER_KEYS[chapterSlug(t)], t).toBeDefined();
  });
  it("is written as a handbook: no second person, no coaching, no numbered cross-references", () => {
    const text = [LETDOWN_OPENING,
      ...LETDOWN_STEPS.map((s) => `${s.title} ${s.body} ${s.note ?? ""} ${(s.where ?? []).map((w) => w.means).join(" ")}`),
      ...LETDOWN_LIMITS.map((l) => `${l.title} ${l.body}`),
      ...LETDOWN_QUIZ.map((q) => `${q.q} ${q.options.join(" ")} ${q.feedback}`)].join(" ");
    expect(text).not.toMatch(/\b(you|your|yours)\b/i);
    expect(text).not.toMatch(/\bstep \d|\bPart \d|by the end of|in ten minutes|misconception|your prediction|predict first/i);
    expect(src).not.toMatch(/>[^<{]*\b(you|your)\b/i);
  });
  it("keeps the ids other files name: the sixteen subjects by step number, the quiz, the limits", () => {
    expect(LETDOWN_STEPS.map((s) => s.n)).toEqual([17, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(LETDOWN_QUIZ.map((q) => q.id)).toEqual(["isenthalpic", "volume", "choked-gas",
      "vena-contracta", "flashing-vs-cavitation", "staging"]);
    expect(LETDOWN_LIMITS.map((l) => l.id)).toEqual(["not-a-design", "standards-unread",
      "no-valve-sizing", "density", "homogeneous", "dissolved-gas", "staging"]);
  });
  it("names its cases by their bundled identifiers, never with a tutorials/ prefix", () => {
    expect(src).not.toMatch(/tutorials\//);
    expect(LETDOWN_STEPS.map((s) => s.body).join(" ")).not.toMatch(/tutorials\//);
  });
});

describe("letdown: the shelf, the kind and the links", () => {
  const t = METHOD_TOOLS.find((m) => m.id === "letdown");
  it("is a live construction on the Hydraulics & control shelf", () => {
    expect(t?.discipline).toBe("Hydraulics & control");
    expect(t?.kind).toBe("construction");
    expect(t?.status).toBe("live");
  });
  it("its last step leads to a step the overpressure page has", () => {
    const lt = [...LETDOWN_STEPS].reverse().find((s) => s.leadsTo)!.leadsTo!;
    expect(lt.tool).toBe("overpressure");
    expect(METHOD_TOOLS.find((m) => m.id === "overpressure")?.label.toLowerCase())
      .toContain(lt.toolLabel.toLowerCase());
    expect(OVERPRESSURE_STEPS.map((s) => s.title)).toContain(lt.stepTitle);
  });
  it("the Joule-Thomson step leads to the valve experiment's step (C679)", () => {
    const lt = LETDOWN_STEPS.find((s) => s.title.startsWith("Joule-Thomson"))!.leadsTo!;
    expect(lt.tool).toBe("thermo-experiments");
    expect(EXPERIMENTS_STEPS.map((s) => s.title)).toContain(lt.stepTitle);
  });
  it("the overpressure page's critical-flow step leads back to a step this page has", () => {
    const back = OVERPRESSURE_STEPS.filter((s) => s.leadsTo?.tool === "letdown");
    expect(back.map((s) => s.n)).toEqual([8]);
    expect(t?.label.toLowerCase()).toContain(back[0]!.leadsTo!.toolLabel.toLowerCase());
    //  The link names a section this chapter has: by its title, or, until the
    //  linking page is re-pointed, by an old chapter key of OLD_CHAPTER_KEYS.
    const want = back[0]!.leadsTo!.stepTitle;
    const titles = LETDOWN_STEPS.map((s) => s.title);
    expect(titles.includes(want) || titles.includes(OLD_CHAPTER_KEYS[chapterSlug(want)] ?? "")).toBe(true);
  });
  it("the page links to the overpressure and pump-system tools", () => {
    const src = tree("gui/src/ui/methods/LetdownTool.tsx");
    expect(src).toContain('setActiveMethodTool("overpressure")');
    expect(src).toContain('setActiveMethodTool("pump-system")');
  });
  it("names witnesses the bundled corpus carries", () => {
    for (const w of [LETDOWN_WITNESS, LETDOWN_PROPS])
      expect(tutorialByName(w), w).toBeDefined();
  });
});

describe("letdown: the valve arithmetic against the fluids implementation", () => {
  //  The values the fluids 1.0.27 doctests print, recomputed by this page's
  //  own functions.
  it("F_F(70.1 kPa, 22.12 MPa) = 0.94424 (FF_critical_pressure_ratio_l)", () => {
    expect(rel(liquidCriticalRatioFactor(70100, 22120000), 0.9442375225233299)).toBeLessThan(1e-12);
  });
  it("the liquid choke at P1 = 680 kPa, F_L = 0.6 sits at P2 = 458.89 kPa (control_valve_choke_P_l)", () => {
    const P1 = 680000;
    const P2 = P1 - chokedLiquidDrop(P1, 69682.89291024722, 22048320.0, 0.6);
    expect(rel(P2, 458887.5306077305)).toBeLessThan(1e-12);
  });
  it("the gas choke at x_T = 1, k = 1.3, P1 = 1 bar sits at P2 = 7142.86 Pa (control_valve_choke_P_g)", () => {
    const P2 = 1e5 * (1 - chokedPressureRatio(1.3, 1.0));
    expect(rel(P2, 7142.857142857143)).toBeLessThan(1e-12);
  });
  it("x = 0.544 is not choked at F_gamma = 0.929, x_T = 0.6 (is_choked_turbulent_g)", () => {
    expect(0.544 < chokedPressureRatio(0.929 * 1.4, 0.6)).toBe(true);
  });
  it("the cavitation index of (1 MPa, 0.8 MPa, 0.2 MPa) is 4 (cavitation_index)", () => {
    expect(cavitationIndex(1e6, 8e5, 2e5)).toBe(4);
  });
  it("Y is 2/3 at the choke and the flow curves reach 1 there, continuously", () => {
    const k = 1.4, xT = 0.7, xc = chokedPressureRatio(k, xT);
    expect(expansionFactor(xc, k, xT)).toBeCloseTo(2 / 3, 12);
    expect(valveFlowFraction(xc * (1 - 1e-9), k, xT)).toBeCloseTo(1, 6);
    expect(valveFlowFraction(0.99, k, xT)).toBe(1);
    const xs = 1 - criticalPressureRatio(k);
    expect(nozzleFlowFraction(xs * (1 - 1e-9), k)).toBeCloseTo(1, 6);
    expect(nozzleFlowFraction(0.99, k)).toBe(1);
  });
  it("the gas ratio is CAPPED at the choke: x_eff = min(x, F_gamma x_T), Y and W on x_eff (C70)", () => {
    const k = 1.3, xT = 0.6, xc = chokedPressureRatio(k, xT);
    expect(effectivePressureRatio(0.2, k, xT)).toBe(0.2);
    expect(effectivePressureRatio(0.95, k, xT)).toBe(xc);
    //  past the choke Y is exactly its value at the cap, not a floor reached
    //  from an uncapped x
    expect(expansionFactor(0.95, k, xT)).toBe(expansionFactor(xc, k, xT));
    for (const x of [0.05, 0.2, 0.4, xc, 0.8, 0.99]) {
      const xe = Math.min(x, (k / 1.4) * xT);
      const W = (1 - xe / (3 * (k / 1.4) * xT)) * Math.sqrt(xe);
      const Wc = (2 / 3) * Math.sqrt(xc);
      expect(valveFlowFraction(x, k, xT)).toBeCloseTo(W / Wc, 12);
    }
    //  the fluids implementation's own form: Y floored at 2/3, x -> F_gamma x_T
    expect(expansionFactor(0.95, k, xT))
      .toBeCloseTo(Math.max(1 - 0.95 / (3 * (k / 1.4) * xT), 2 / 3), 12);
  });
  it("the vena-contracta pressure is the definition of F_L, inverted", () => {
    const P1 = 20e5, P2 = 3e5, FL = 0.9;
    const Pvc = venaContractaPressure(P1, P2, FL);
    expect(rel((P1 - P2) / (P1 - Pvc), FL * FL)).toBeLessThan(1e-12);
  });
  it("the regimes: flashing below Pv, cavitation when only the dip is, none otherwise", () => {
    expect(liquidRegime(20e5, 1e5, 1.9e5, 0.9)).toBe("flashing");
    expect(liquidRegime(20e5, 3e5, 1.9e5, 0.9)).toBe("cavitation");
    expect(liquidRegime(20e5, 15e5, 1.9e5, 0.9)).toBe("neither");
  });
  it("equal-ratio stages close on P2, and the fewest that avoid vapour is minimal", () => {
    const s = stagedDrop(20e5, 3e5, 5, 0.9);
    expect(s).toHaveLength(5);
    expect(s[4]!.P_out).toBe(3e5);
    expect(rel(s[0]!.P_in / s[0]!.P_out, s[3]!.P_in / s[3]!.P_out)).toBeLessThan(1e-12);
    const n = stagesToAvoidVapour(20e5, 3e5, 1.9e5, 0.9)!;
    expect(n).toBeGreaterThan(1);
    expect(stagedDrop(20e5, 3e5, n, 0.9).every((q) => q.P_vc > 1.9e5)).toBe(true);
    expect(stagedDrop(20e5, 3e5, n - 1, 0.9).every((q) => q.P_vc > 1.9e5)).toBe(false);
    //  and no count helps once the outlet itself is below Pv
    expect(stagesToAvoidVapour(20e5, 1e5, 1.9e5, 0.9)).toBeNull();
  });
});

describe("letdown: the witnesses, held to what they copy", () => {
  const raw = tutorialByName(LETDOWN_WITNESS)!.files.rawFiles!;
  const praw = tutorialByName(LETDOWN_PROPS)!.files.rawFiles!;
  for (const s of ["RawLiquid", "Purge"]) {
    it(`0/${s} is the plant's converged/MAIN/${s}, to the digit`, () => {
      const conv = witnessOutput(`tutorials/${LETDOWN_PLANT}`, `converged/MAIN/${s}`);
      const mine = raw[`0/${s}`]!;
      expect(flows(mine)).toEqual(flows(conv));
      expect(scalar(mine, "T")).toBe(scalar(conv, "T"));
      expect(scalar(mine, "P")).toBe(scalar(conv, "P"));
    });
  }
  it("ships the plant's two drum pressures and the purge header, in valve order", () => {
    const P = [...raw[FLOWSHEET]!.matchAll(/^\s*P\s+([0-9.]+)\s+bar;/gm)]
      .map((m) => Number(m[1]) * 1e5);
    expect(P).toEqual(VALVES.map((v) => SHIPPED_P_OUT[v]));
    const plant = tutorialByName(LETDOWN_PLANT)!.files.rawFiles!;
    expect(plant["LetdownHP/system/flowsheetDict"]).toMatch(/P\s+20 bar;/);
    expect(plant["StorageFlash/system/flowsheetDict"]).toMatch(/P\s+1\.01325 bar;/);
  });
  it("the storage-pressure override moves ValveLP and nothing else", () => {
    const d = methodCase(LETDOWN_WITNESS, storagePressureOverride(5e5)).rawFiles![FLOWSHEET]!;
    const P = [...d.matchAll(/^\s*P\s+([0-9.]+)\s+bar;/gm)].map((m) => Number(m[1]));
    expect(P).toEqual([20, 5, 2]);
  });
  it("the props witness's purge is the witness's 0/Purge", () => {
    const comp = compositionOf(praw[PROPS]!, "purge");
    expect(comp).toEqual(flows(raw["0/Purge"]!));
  });
  it("the props witness's liquid is letdown01's own converged drum liquid at ValveHP's T_out", () => {
    const conv = witnessOutput(`tutorials/${LETDOWN_WITNESS}`, "converged/LetdownLiquid");
    const props = praw[PROPS]!;
    const at = props.search(/\bname\s+liquidLP\s*;/);
    expect(compositionOf(props, "liquidLP")).toEqual(flows(conv));
    const T = Number(/T\s+([0-9.]+)\s+K;/.exec(props.slice(at))![1]);
    expect(rel(T, golden(LETDOWN_WITNESS, "kpi", "ValveHP", "T_out"))).toBeLessThan(1e-8);
  });
});

describe("letdown: the numbers the prose states, recomputed from the goldens", () => {
  const vfLP = golden(LETDOWN_WITNESS, "kpi", "ValveLP", "vf");
  //  6 %, not 3 % (C65 item d).  The valve now balances on the package's
  //  formation surface, whose latent heat at 239 K is the Watson crossing at
  //  298 K plus the liquid and ideal-gas Cp legs plus the SRK departure --
  //  about 4 % below the record's HvapTb, which is the lambda this estimate
  //  divides by -- so the engine flashes about 4 % more than the estimate.
  //  7 %, not 6 % (2026-11-18, C390): the liquid enthalpy carries v (1 - alpha T) dP
  //  now, so the compressed ammonia leaves the first valve 2 K warmer and flashes more
  //  than the pressure-free hand estimate says (6.9 %).
  //  7.5 %, not 7 % (2026-11-19, the merged tree): letdown01's golden vf moved (
  //  the merged tree re-recorded it) and the estimate now sits at 7.03 %.
  //  8 %, not 7.5 % (2026-12-14, C707): the dissolved H2, N2 and Ar now carry their heat
  //  of dissolution, the drum liquid leaves ValveHP 0.65 K warmer and ValveLP flashes
  //  more than the estimate, which prices pure ammonia only (7.55 %).
  it("the hand estimate of the flash lands within 8 % of the engine's vf", () => {
    const nh3 = nh3Record(LETDOWN_WITNESS);
    const cp = Number(/liquidHeatCapacity\s*\{[^}]*coefficients\s*\(\s*([0-9.]+)\s*\)/.exec(nh3)![1]);
    const lambda = Number(/^HvapTb\s+([0-9.]+)/m.exec(nh3)![1]);
    const est = flashFractionEstimate(cp,
      golden(LETDOWN_WITNESS, "kpi", "ValveLP", "T_in"),
      golden(LETDOWN_WITNESS, "kpi", "ValveLP", "T_out"), lambda);
    expect(rel(est, vfLP)).toBeLessThan(0.08);
  });
  it("the volume grows 'about forty times' (the registry line)", () => {
    const r = golden(LETDOWN_WITNESS, "kpi", "ValveLP", "volumeRatio");
    expect(r).toBeGreaterThan(35);
    expect(r).toBeLessThan(48);
    expect(METHOD_TOOLS.find((m) => m.id === "letdown")!.teaches).toContain("about forty times");
  });
  it("the purge's pressure ratio of 70, and its choke at the engine's k", () => {
    const P1 = golden(LETDOWN_WITNESS, "kpi", "PurgeValve", "P_in");
    const P2 = golden(LETDOWN_WITNESS, "kpi", "PurgeValve", "P_out");
    expect(P1 / P2).toBe(70);
    const k = golden(LETDOWN_PROPS, "diag", "purge", "gamma");
    //  step 4: "close to one half"
    expect(Math.abs(criticalPressureRatio(k) - 0.5)).toBeLessThan(0.05);
    expect((P1 - P2) / P1).toBeGreaterThan(chokedPressureRatio(k, 0.95));
  });
  it("the second throttle flashes at the plant's store: P2 below the engine's Pv", () => {
    const Pv = golden(LETDOWN_PROPS, "diag", "liquidLP", "Psat_NH3");
    expect(SHIPPED_P_OUT.ValveLP).toBeLessThan(Pv);
    expect(SHIPPED_P_OUT.ValveHP).toBeGreaterThan(Pv);
  });
  it("step 10's choke numbers: P_vc = -3.44 bar is an extrapolation; F_F Pv = 1.96, dP_max = 14.61, P2 = 5.39 bar (C70; moved 1.75, 14.78, 5.22 on 2026-11-19, C390, and from 1.91, 14.66, 5.34 on 2026-12-14, C707: the drum liquid leaves ValveHP 0.65 K warmer, so Pv is 2.125 bar)", () => {
    const P1 = golden(LETDOWN_WITNESS, "kpi", "ValveLP", "P_in");
    const P2 = golden(LETDOWN_WITNESS, "kpi", "ValveLP", "P_out");
    const Pv = golden(LETDOWN_PROPS, "diag", "liquidLP", "Psat_NH3");
    const Pc = recordScalar({ "constant/components/NH3.dat": nh3Record(LETDOWN_PROPS) }, "NH3", "Pc")! * 1e5;
    const FL = 0.9;
    const FF = liquidCriticalRatioFactor(Pv, Pc);
    const body = LETDOWN_STEPS.find((s) => s.n === 10)!.body;
    const say = (v: number, d: number) => expect(body).toContain(v.toFixed(d));
    say(P1 / 1e5, 0); say((P1 - P2) / 1e5, 2); say(FL * FL, 2);
    say(venaContractaPressure(P1, P2, FL) / 1e5, 2);       // -3.44
    say(FF, 4); say(Pv / 1e5, 3); say(FF * Pv / 1e5, 2);    // 0.9217, 2.125, 1.96
    say(chokedLiquidDrop(P1, Pv, Pc, FL) / 1e5, 2);         // 14.61
    say(chokedLiquidOutletPressure(P1, Pv, Pc, FL) / 1e5, 2); // 5.39
    //  Case-insensitive since the lesson stopped shouting (DEV.md 4c C277);
    //  the claim, that the relation is an extrapolation, is unchanged.
    expect(body).toMatch(/extrapolation/i);
    expect(body).toMatch(/nonphysical/);
    //  and the bench draws the choked dip at F_F Pv, not at the extrapolation
    const phys = physicalVenaContracta(P1, P2, Pv, Pc, FL);
    expect(phys.choked).toBe(true);
    expect(rel(phys.P_vc, FF * Pv)).toBeLessThan(1e-12);
    //  above the choke pressure the single-phase relation stands
    expect(physicalVenaContracta(P1, 6e5, Pv, Pc, FL).choked).toBe(false);
  });
  it("the valve closes on the report's surface, and the gas valve cools (step 6)", () => {
    //  C65 item d: the valve prices both ends through flashState::priceState,
    //  so the plant's first law closes and the purge shows its Joule-Thomson
    //  cooling.  The old limit ("about 39 kW") is gone with the gap, and the
    //  energy-closure gate no longer pins this case.
    const r = golden(LETDOWN_WITNESS, "boundary", "global", "residual_kW");
    expect(Math.abs(r)).toBeLessThan(0.01);
    expect(golden(LETDOWN_WITNESS, "kpi", "PurgeValve", "dT")).toBeLessThan(-1);
    expect(LETDOWN_LIMITS.find((l) => l.id === "valve-surface")).toBeUndefined();
    expect(tree("bin/curate/check_energy_closure.py"))
      .not.toMatch(/letdown01_ammonia_flashing":/);
  });
});

describe("letdown: the liquid density the page states (C112 item 7)", () => {
  //  Until 2026-10-20 the witnesses carried a sealed copy of the NH3 record
  //  whose Vliq was the molar volume at the NORMAL BOILING POINT, which the
  //  engine anchors at 25 C, so every liquid density on the page was about
  //  an eighth high and a limit said so.  Both witnesses were re-imported
  //  from the corrected catalogue record; these tests hold the page to the
  //  record it now runs on, and fail the day a witness goes back to an
  //  older copy.
  const nh3Of = (caseDir: string): string =>
    nh3Record(caseDir);
  const catalogue = tree("data/standards/components/NH3.dat");
  it("both witnesses carry the catalogue record's 25 °C Vliq", () => {
    for (const c of [LETDOWN_WITNESS, LETDOWN_PROPS])
      expect(scalar(nh3Of(c), "Vliq"), c).toBe(scalar(catalogue, "Vliq"));
    //  and the record's Vliq IS the 25 C saturated liquid its provenance
    //  cites (602.96 kg/m3 from the reference equation of state)
    const nh3 = nh3Of(LETDOWN_WITNESS);
    const rho25 = scalar(nh3, "MW") / 1000 / scalar(nh3, "Vliq");
    expect(nh3).toContain("602.96 kg/m3");
    expect(rel(rho25, 602.96)).toBeLessThan(1e-4);
  });
  it("the engine's density at the normal boiling point is within half a per cent of the record's own reference value", () => {
    //  The engine's rule (src/thermo/ThermoPackage.cpp, ThermoPackage::
    //  density): V(T) = Vliq Rackett(T)/Rackett(298.15 K), Rackett with
    //  Z_RA = 0.29056 - 0.08775 omega (src/thermo/DerivedClosures.H).  The
    //  record's Vliq provenance note gives the reference equation of state's
    //  681.65 kg/m3 at 239.82 K; the old boiling-point Vliq gave +12.5 %.
    const nh3 = nh3Of(LETDOWN_WITNESS);
    const Tc = scalar(nh3, "Tc"), w = scalar(nh3, "omega");
    const Zra = 0.29056 - 0.08775 * w;
    const rack = (T: number) => Zra ** ((1 - T / Tc) ** (2 / 7));
    const rhoAt = (T: number) =>
      scalar(nh3, "MW") / 1000 / (scalar(nh3, "Vliq") * rack(T) / rack(298.15));
    expect(nh3).toContain("681.65 kg/m3 at 239.82 K");
    expect(rel(rhoAt(239.82), 681.65)).toBeLessThan(0.005);
    //  the limit says so, and no longer says the page carries an error
    const lim = LETDOWN_LIMITS.find((l) => l.id === "density")!;
    expect(lim.body).toContain("within half a per cent");
    expect(lim.body).toMatch(/no pressure term/);
    for (const l of LETDOWN_LIMITS)
      expect(l.body, l.id).not.toMatch(/eighth|too high|old value|re-imported|still carry/);
  });
  it("the CoolProp source promises what the limit reports: density AND vapour pressure", () => {
    const lim = LETDOWN_LIMITS.find((l) => l.id === "density")!.body;
    expect(LETDOWN_SOURCES.find((s) => s.id === "coolprop")!.used)
      .toMatch(/enters no number/);
    expect(lim).toMatch(/density/);
    expect(lim).toMatch(/vapour pressure/);
  });
});

describe("letdown: the drawings render on the shipped numbers", () => {
  const svgs = [
    createElement(ValveProfileDrawing, { P1: 20e5, P2: 1.01325e5, Pvc: -0.4e5, Pv: 1.894e5 }),
    createElement(ValveProfileDrawing, { P1: 20e5, P2: 4e5, Pvc: 1e5, Pv: 1.894e5 }),
    createElement(ValveProfileDrawing, { P1: 20e5, P2: 1.01325e5, Pvc: 1.75e5, Pv: 1.894e5, choked: true }),
    createElement(ChokedFlowChart, {
      valve: [[0, 0], [0.5, 0.9], [1, 1]], nozzle: [[0, 0], [0.47, 1], [1, 1]],
      xCh: 0.7, xNozzle: 0.47, xCase: 0.986 }),
    createElement(StagesDrawing, { stages: stagedDrop(20e5, 3e5, 4, 0.9), Pv: 1.894e5 }),
    createElement(TrimsDrawing),
    createElement(InstallationDrawing),
    createElement(SeriesDrawing),
    createElement(RecoveryDrawing, { P_kW: 251.3, eta: 0.75 }),
    createElement(BubbleCollapseDrawing),
  ];
  it("eight drawings (ten renders), each an SVG with an aria-label and no NaN", () => {
    for (const el of svgs) {
      const html = renderToStaticMarkup(el);
      expect(html.startsWith("<svg")).toBe(true);
      expect(html).toMatch(/role="img"/);
      expect(html).toMatch(/aria-label="[^"]{40,}"/);
      expect(html).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
  it("a valve dissipates its hydraulic power, it does not make heat of it (C70)", () => {
    //  the first throttle's Q1 (P1 - P2), from the goldens.  The number is
    //  the engine's and is not written into this test: Q1 follows the
    //  liquid density, which moved when the witness's NH3 record was
    //  re-imported (DEV.md 4c C112 item 7: 222 kW on the boiling-point Vliq,
    //  251 kW on the 25 C one).  What is held is that the drawing prints the
    //  engine's power, and that it is a few hundred kilowatts.
    const P_kW = golden(LETDOWN_WITNESS, "kpi", "ValveHP", "Q_in")
      * golden(LETDOWN_WITNESS, "kpi", "ValveHP", "dP") / 1000;
    expect(P_kW).toBeGreaterThan(200);
    expect(P_kW).toBeLessThan(300);
    const html = renderToStaticMarkup(createElement(RecoveryDrawing, { P_kW, eta: 0.75 }));
    expect(html).toContain(`${P_kW.toFixed(0)} kW hydraulic power dissipated`);
    expect(html).not.toMatch(/>heat /);
  });
});

describe("letdown: the C70 review, held", () => {
  const lesson = LETDOWN_STEPS.map((s) => `${s.title} ${s.body} ${s.note ?? ""}`).join(" ")
    + LETDOWN_LIMITS.map((l) => l.body).join(" ")
    + LETDOWN_SOURCES.map((s) => `${s.cite} ${s.used}`).join(" ");
  const page = tree("gui/src/ui/methods/LetdownTool.tsx");
  const reg = METHOD_TOOLS.find((m) => m.id === "letdown")!.teaches;
  const back = OVERPRESSURE_STEPS.find((s) => s.leadsTo?.tool === "letdown")!.leadsTo!.body;
  it("no universal pressure-ratio criterion, anywhere the page or its links say it", () => {
    for (const t of [lesson, page, reg, back]) expect(t).not.toMatch(/(above|about) (about )?ten\b/i);
  });
  it("a valve conserves h; no pressure energy is degraded into internal energy", () => {
    expect(lesson).not.toMatch(/degraded/);
    expect(LETDOWN_STEPS.find((s) => s.n === 1)!.body).toMatch(/availability/);
  });
  it("choking limits the MASS FLOW, and the valve does not choke 'later' as a rule", () => {
    expect(LETDOWN_STEPS.find((s) => s.n === 4)!.body).toMatch(/the mass flow is limited, not the velocity/);
    expect(lesson + page).not.toMatch(/chokes later|choke comes later/);
  });
  it("cites the ISA documents as ISA lists them, and the EU values as daily L_EX,8h", () => {
    expect(lesson).toContain("ANSI/ISA-75.01.01-2012 (60534-2-1 MOD)");
    expect(lesson).toContain("ISA-RP75.23-1995 (R2024)");
    expect(lesson).not.toContain("ISA-75.01.01-2007");
    expect(lesson).not.toMatch(/daily and weekly/);
    expect(LETDOWN_STEPS.find((s) => s.n === 15)!.body).toContain("L_EX,8h");
  });
  it("IEC 60534-8-4 is not said to cover flashing", () => {
    expect(LETDOWN_STEPS.find((s) => s.n === 15)!.body).toMatch(/not flashing/);
    expect(page).toMatch(/does not cover\s+flashing/);
  });
});

describe("letdown: the lesson text", () => {
  it("quotes nothing", () => {
    for (const s of LETDOWN_STEPS) {
      expect(s.body, `step ${s.n}`).not.toMatch(/["“”]/);
      expect(s.note ?? "", `step ${s.n}`).not.toMatch(/["“”]/);
    }
  });
  it("every equation parses", () => {
    for (const s of LETDOWN_STEPS) {
      if (s.formula) expect(texParses(s.formula), `step ${s.n}`).toBe(true);
      for (const w of s.where ?? []) expect(texParses(w.sym), `step ${s.n} ${w.sym}`).toBe(true);
    }
  });
  it("every engine statement is held by a fragment of the file it names (no line numbers)", () => {
    const text = LETDOWN_STEPS.map((s) => `${s.body} ${s.note ?? ""}`).join(" ");
    //  the prose names files, never lines
    expect(text).not.toMatch(/\.(?:H|cpp):\d+/);
    const named = new Set([...text.matchAll(/src\/[A-Za-z0-9_/]+\.(?:H|cpp)/g)].map((m) => m[0]));
    expect(named.size).toBeGreaterThanOrEqual(5);
    const cited = new Set(Object.values(LETDOWN_CITES).map((c) => c.file));
    //  every file the prose names carries at least one held fragment, and the reverse
    for (const f of named) expect(cited.has(f), `no fragment holds ${f}`).toBe(true);
    for (const f of cited) expect(named.has(f), `${f} is cited and never named`).toBe(true);
    for (const [id, c] of Object.entries(LETDOWN_CITES))
      expect(tree(c.file).includes(c.contains), `${id}: ${c.file} no longer holds its fragment`).toBe(true);
  });
  it("names each source it leans on, and says which were not read", () => {
    const ids = LETDOWN_SOURCES.map((s) => s.id);
    for (const id of ["fluids", "iec-60534-2-1", "iec-60534-8", "eu-noise", "coolprop"])
      expect(ids).toContain(id);
    for (const id of ["iec-60534-2-1", "iec-60534-8", "isa-rp75-23"])
      expect(LETDOWN_SOURCES.find((s) => s.id === id)!.used).toMatch(/not read/i); // C277: no capitals for emphasis
  });
});
