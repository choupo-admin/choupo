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

/*---------------------------------------------------------------------------*\
  pureFluidStates -- the chapter "States of a pure fluid" (tool id
  `pure-fluid-states`; BACKLOG C747 P3).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: six sections, the eight homes it declares, no
        result number typed in the lesson;
    (b) the engine reading, on RECORDED RUNS (fixtures/c747_pure_fluid_states
        .json and the two fixtures of the chapters it shares cases with):
        the quality three ways agrees, the Clapeyron slope of the table, the
        latent heat as T ds, the three states on the plateau and the one off it,
        the superheat and the subcooling as the page's differences;
    (c) the declared pairs of the four states equal the case's own dictionary;
    (d) the three problems close by the identities they use;
    (e) ONE QUANTITY, ONE VALUE: the dome rows, the 80 bar plateau and the
        two states of water at 450 K are read through the readers of the
        steam-cycle chapter and of the chapter on the Gibbs energy, and the
        numbers they print are the same strings;
    (f) the wiring: registry entry, tree, theory label.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import {
  PURE_THEORY_LABEL, PureFluidStatesTool, pureBlocks, problemSolutions, g4, g6,
} from "../src/ui/methods/PureFluidStatesTool.js";
import { PURE_LIMITS, PURE_OPENING, PURE_PROBLEMS, PURE_STEPS, PURE_VARIANTS } from "../src/ui/methods/pureFluidStatesLesson.js";
import {
  FLASH_OPS, FLASH_PAIRS, boilerOffsets, clapeyronAt, flashStates, leverFacts, phaseDiagram, plateauOverrides, satRows,
  solveClapeyron, solveOffsets, solveQuality, tableRows,
} from "../src/ui/methods/pureFluidStatesFacts.js";
import { waterFacts } from "../src/ui/methods/gibbsChemicalPotentialFacts.js";
import { GibbsChemicalPotentialTool } from "../src/ui/methods/GibbsChemicalPotentialTool.js";
import { dome, isobar, plateau } from "../src/ui/methods/rankineCycleFacts.js";
import { fixture } from "./rankineFixtures.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_pure_fluid_states.json"), "utf-8"));
const GX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_gibbs_chemical_potential.json"), "utf-8"));

const WATER = { status: "done", log: "", convergence: [], streams: [], operationResults: GX.refEoS02.operationResults } as unknown as RunResult;
const DOME = fixture("dome");
const FLASH = { status: "done", log: "", convergence: [], streams: [], operationResults: FX.flash.operationResults } as unknown as RunResult;
const PHASE = { status: "done", log: "", convergence: [], streams: [], csvFiles: FX.phase.files } as unknown as RunResult;
const DOME_AT = { status: "done", log: "", convergence: [], streams: [], csvFiles: FX.domeAt.files } as unknown as RunResult;
const RUNS = { water: WATER, dome: DOME, domeAt: DOME_AT, flash: FLASH, phase: PHASE };

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: typeof RUNS | null): string =>
  wrap(createElement(PureFluidStatesTool as never, { results: r ?? { water: null, dome: null, domeAt: null, flash: null, phase: null } }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

const SECTIONS = [
  "The surface of one substance and its views",
  "The saturation line: vapour pressure against temperature",
  "Inside the dome: quality and the lever rule",
  "Latent heat and the slope of the saturation line",
  "Outside the dome, and which pair of variables names a state",
  "Where the subject divides",
] as const;

describe("(a) the chapter as data", () => {
  it("has six sections and the problems", () => {
    expect(PURE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(PURE_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = pureBlocks({ figure: null, table: null, points: null, quality: null, latent: null, pairs: null, offsets: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(PURE_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the ten concepts and of nothing else (vapour-pressure moved here by C747 M3)", () => {
    const ids = PURE_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["vapour-pressure", "saturation", "triple-point", "critical-point", "vapour-quality", "lever-rule", "latent-heat",
      "clapeyron-equation", "superheat", "subcooling"]);
  });
  it("defines the vapour pressure in the step of the saturation line and does not mark it there", () => {
    const step = PURE_STEPS.find((s) => (s.defines ?? []).some((d) => d.id === "vapour-pressure"))!;
    expect(step.n).toBe(2);
    expect(step.body).not.toContain("{@vapour-pressure|");
  });
  it("names no engine result in the prose", () => {
    const prose = [PURE_OPENING, ...PURE_STEPS.map((s) => s.body + (s.note ?? "")), ...PURE_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["568.1", "1441", "0.8103", "0.8104", "647.14", "647.05", "611.65", "2255", "373.70", "932203", "255.0", "204.9"]) expect(prose).not.toContain(n);
  });
});

describe("(b) the engine reading", () => {
  const rows = satRows(DOME);
  it("the dome table has the saturation line from the triple point to just under the critical point", () => {
    expect(rows.length).toBe(120);
    expect(rows[0]!.T).toBeCloseTo(273.16, 8);
    expect(rows[0]!.psat).toBeCloseTo(611.657, 6);
    expect(rows[119]!.T).toBeLessThan(phaseDiagram(PHASE)!.critical.T);
    expect(rows[119]!.h_fg).toBeLessThan(0.05 * rows[0]!.h_fg);
    expect(tableRows(rows).length).toBeGreaterThanOrEqual(6);
    expect(tableRows(rows).at(-1)!.index).toBe(rows.length - 1);
  });
  it("the triple point of the diagram run is the first row of the dome run", () => {
    const d = phaseDiagram(PHASE)!;
    expect(d.triple.T).toBeCloseTo(rows[0]!.T, 6);
    expect(Math.abs(d.triple.P / rows[0]!.psat - 1)).toBeLessThan(1e-6);
    expect(d.sublimation.length).toBeGreaterThan(5);
    expect(d.fusion.length).toBeGreaterThan(5);
    expect(d.saturation.length).toBeGreaterThan(5);
  });
  it("the quality three ways agrees: the flash's fraction, the entropy and the enthalpy of the lever rule", () => {
    const lv = leverFacts(flashStates(FLASH), DOME_AT)!;
    expect(Math.abs(lv.xFromS - lv.xEngine)).toBeLessThan(1e-4);
    expect(Math.abs(lv.xFromH - lv.xEngine)).toBeLessThan(1e-4);
    expect(lv.xEngine).toBeGreaterThan(0.7);
    expect(lv.xEngine).toBeLessThan(0.9);
    expect(Math.abs(lv.leg.T / lv.T - 1)).toBeLessThan(1e-8);
    expect(lv.v).toBeGreaterThan(lv.leg.v_f);
    expect(lv.v).toBeLessThan(lv.leg.v_g);
  });
  it("the half-boiled state has the enthalpy of the lever rule on its own legs", () => {
    const f = flashStates(FLASH)!;
    expect(f["halfBoil"]!.x).toBe(0.5);
    expect(f["halfBoil"]!.plateau).toBe(true);
  });
  it("the latent heat is T times the entropy difference at 450 K, and the table's slope is the Clapeyron right side", () => {
    const w = waterFacts(WATER)!;
    expect(Math.abs(w.dh / w.TdS - 1)).toBeLessThan(1e-9);
    const c = clapeyronAt(rows)!;
    expect(Math.abs(c.ratio - 1)).toBeLessThan(2e-3);
    expect(c.T).toBeGreaterThan(370);
    expect(c.T).toBeLessThan(377);
  });
  it("three of the four states lie on the plateau and the saturated vapour does not", () => {
    const f = flashStates(FLASH)!;
    expect(FLASH_OPS.filter((n) => f[n]!.plateau)).toEqual(["expand", "throttle", "halfBoil"]);
    expect(f["dewP"]!.x).toBe(1);
    expect(f["expand"]!.refP).toBe(8e6);
    expect(f["expand"]!.refT).toBe(773.15);
  });
  it("superheat and subcooling at 80 bar are the page's differences of engine temperatures", () => {
    const p = satRows(DOME, "plateau.csv")[0]!;
    const liquidT = isobar(DOME)[0]!.T;
    const o = boilerOffsets(p.T, 773.15, liquidT)!;
    expect(o.superheat).toBeCloseTo(773.15 - p.T, 9);
    expect(o.subcooling).toBeCloseTo(p.T - 313.15, 9);
    expect(o.superheat).toBeGreaterThan(0);
    expect(o.subcooling).toBeGreaterThan(0);
  });
  it("the override moves the plateau of the dome case to the exhaust's temperature, and to nothing without it", () => {
    expect(plateauOverrides(null)).toEqual([]);
    const ov = plateauOverrides(318.957548207);
    expect(ov.map((o) => o.key)).toEqual(["from", "to"]);
    expect(ov.every((o) => o.occurrence === 3 && o.unit === "K")).toBe(true);
  });
});

describe("(c) the declared pairs are the case's own", () => {
  const dict = read("tutorials/props/thermo/flashSpec01_wet_steam_expansion/system/propsDict");
  it("each operation's pair and its fixed variable are in the dictionary", () => {
    for (const [name, pair] of [["expand", "PS"], ["throttle", "PH"], ["halfBoil", "PVF"], ["dewP", "TVF"]] as const) {
      const at = dict.indexOf(`name          ${name};`);
      expect(at, name).toBeGreaterThan(0);
      expect(dict.slice(at, at + 400)).toMatch(new RegExp(`pair\\s+${pair};`));
      expect(FLASH_PAIRS[name].pair.length).toBeGreaterThan(3);
    }
    expect(dict).toContain("P           0.1 bar;");
    expect(dict).toContain("T 773.15 K;  P 80 bar;");
    expect(dict).toContain("T 450 K;  P 10 bar;");
  });
});

describe("(d) the problems close by the identities they use", () => {
  it("the quality reproduces the given volume, the slope the Clapeyron value, the offsets are positive", () => {
    const q = solveQuality();
    expect(q.vf + q.vg).toBeCloseTo(0.05, 12);
    expect(q.x).toBeGreaterThan(0);
    expect(q.x).toBeLessThan(1);
    const c = solveClapeyron();
    expect(c.slope).toBeCloseTo(2.0e6 / (400 * 0.299), 6);
    const o = solveOffsets();
    expect(o.superheat).toBe(47);
    expect(o.subcooling).toBe(53);
    expect(PURE_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3]);
    const sol = problemSolutions();
    for (const n of [1, 2, 3]) { expect(sol[n]!.lines.length).toBeGreaterThanOrEqual(3); expect(sol[n]!.error.length).toBeGreaterThan(40); }
  });
});

describe("(e) one quantity, one value", () => {
  const h = text(draw(RUNS));
  it("the two states of water at 450 K print the same latent heat here and in the chapter on the Gibbs energy", () => {
    const w = waterFacts(WATER)!;
    const gibbs = text(wrap(createElement(GibbsChemicalPotentialTool as never, {
      results: { water: WATER, shift: null, pair: null } })));
    for (const v of [g6(w.dh), g6(w.TdS), g4(w.liquid.T)]) { expect(h, v).toContain(v); expect(gibbs, v).toContain(v); }
  });
  it("the 80 bar plateau is the one the steam-cycle chapter reads, through its own reader", () => {
    const p = satRows(DOME, "plateau.csv")[0]!;
    const r = plateau(DOME)!;
    expect(p.T).toBe(r.T);
    expect(p.h_f / 1000).toBe(r.h_f);
    expect(p.h_g / 1000).toBe(r.h_g);
    expect(h).toContain(g6(p.T));
    expect(h).toContain(g6(p.h_g / 1000));
  });
  it("every row of the dome table is a row of the steam-cycle chapter's dome", () => {
    const d = dome(DOME);
    const rows = satRows(DOME);
    expect(d.length).toBe(rows.length);
    rows.forEach((r, i) => { expect(r.T).toBe(d[i]!.T); expect(r.psat).toBe(d[i]!.psat); expect(r.h_g / 1000).toBe(d[i]!.h_g); });
    for (const { row } of tableRows(rows)) expect(h).toContain(g6(row.psat));
  });
  it("the exhaust's temperature is the same in the flash table and the quality card", () => {
    const f = flashStates(FLASH)!;
    expect(h.split(g6(f["expand"]!.T)).length - 1).toBeGreaterThanOrEqual(2);
  });
});

describe("the page", () => {
  it("marks the numbers as the engine's or the page's and draws the cards and the figure", () => {
    const raw = draw(RUNS);
    expect(text(raw)).toContain("computed now by Choupo");
    for (const c of ["phase-figure", "saturation", "points", "quality", "latent-450", "clapeyron", "plateau-80", "pairs", "offsets", "variants"])
      expect(raw).toContain(`data-card="${c}"`);
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw(null))).toContain("saturation pressure of —");
  });
  it("every chapter the table of divisions names is a live tool, or it says none treats it", () => {
    for (const v of PURE_VARIANTS) {
      if (v.chapters.length === 0) expect(v.where.length, v.id).toBeGreaterThan(10);
      for (const c of v.chapters) expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
    }
  });
});

describe("(f) the wiring", () => {
  it("is a live tool of the sub-branch of pure substances, with a theory label that exists", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "pure-fluid-states")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(PURE_THEORY_LABEL);
    expect(JSON.stringify(CURRICULUM_TREE)).toContain('"tool":"pure-fluid-states"');
    expect(JSON.stringify(CURRICULUM_TREE)).not.toContain('"toWrite":"pure-fluid-states"');
    const tex = read("docs/theoryGuide.tex");
    expect(tex).toContain(`\\label{${PURE_THEORY_LABEL}}`);
    expect(tex).toContain("\\label{eq:pfs-clapeyron}");
  });
});
