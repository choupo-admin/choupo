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
  unitOperationPrinciple -- the chapter "The principle of a unit operation"
  (tool id `unit-operation-principle`; BACKLOG C747 P8).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: six sections plus the problems, the six homes it
        declares, no result number typed in the lesson;
    (b) the engine reading on a RECORDED RUN (fixtures/c747_unit_operation_
        principle.json): the three runs share ONE feed, the recoveries close
        the component balances, the separation factor of the flash is the
        ratio of its K-values, N_min of the shortcut is ln S / ln alpha, the
        two duties of the column sum to its boundary heat;
    (c) the declarations of the page are the cases' own: the overridden keys
        exist in the shipped dictionaries;
    (d) the three problems close by the identities they use;
    (e) ONE QUANTITY, ONE VALUE: the opening and the cards print the purity and
        the recovery by the same digits; the separation factor is formed once;
    (f) the wiring: registry entry, tree, theory label.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult, StreamResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import {
  DECLARED_FEED, FLASH_FEED_OVERRIDES, FLASH_PRESSURE_EDIT, PRINCIPLE_THEORY_LABEL, SHORTCUT_FEED_OVERRIDES,
  UnitOperationPrincipleTool, g4, g6, principleBlocks, problemSolutions,
} from "../src/ui/methods/UnitOperationPrincipleTool.js";
import {
  PRINCIPLE_LIMITS, PRINCIPLE_OPENING, PRINCIPLE_PROBLEMS, PRINCIPLE_STEPS, PRINCIPLE_VARIANTS,
} from "../src/ui/methods/unitOperationPrincipleLesson.js";
import {
  dutyBalance, methodFacts, minimumStages, relativeVolatilityOfFlash, separationFactor, solveRecovery, solveStage, solveStages,
  type PrincipleRuns,
} from "../src/ui/methods/unitOperationPrincipleFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_unit_operation_principle.json"), "utf-8"));

const asRun = (x: { streams: { [n: string]: Omit<StreamResult, "name"> } } & Record<string, unknown>): RunResult =>
  ({ ...x, status: "done", log: "", convergence: [],
    streams: Object.entries(x.streams).map(([name, s]) => ({ name, ...s })) }) as unknown as RunResult;
const RUNS: PrincipleRuns = { flash: asRun(FX.flash), shortcut: asRun(FX.shortcut), column: asRun(FX.column) };

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: PrincipleRuns): string => wrap(createElement(UnitOperationPrincipleTool as never, { results: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

const SECTIONS = [
  "A feed, two products and the two numbers asked of them",
  "One stage reaches a separation factor, not a separation",
  "Energy or a second phase brings the difference about",
  "The equilibrium stage and the departure from it",
  "Stages repeated against a flow",
  "Rating and design, and where the subject divides",
] as const;

describe("(a) the chapter as data", () => {
  it("has six sections and the problems", () => {
    expect(PRINCIPLE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(PRINCIPLE_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = principleBlocks({ figure: null, products: null, flash: null, duty: null, stage: null, cascade: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(PRINCIPLE_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the six concepts and of nothing else", () => {
    const ids = PRINCIPLE_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["purity", "recovery", "separation-factor", "separating-agent", "equilibrium-stage", "countercurrent-contact"]);
  });
  it("names no engine result in the prose", () => {
    const prose = [PRINCIPLE_OPENING, ...PRINCIPLE_STEPS.map((s) => s.body + (s.note ?? "")), ...PRINCIPLE_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["0.697", "1.6298", "0.6647", "10.07", "1.899", "2.4914", "0.951", "20.78", "679.4", "1315"]) expect(prose).not.toContain(n);
  });
  it("addresses the reader as no one", () => {
    const prose = [PRINCIPLE_OPENING, ...PRINCIPLE_STEPS.map((s) => s.body + (s.note ?? "")), ...PRINCIPLE_LIMITS.map((l) => l.body), ...PRINCIPLE_PROBLEMS.map((p) => p.statement)].join(" ");
    expect(prose).not.toMatch(/\byou(r|rs)?\b/i);
  });
});

describe("(b) the engine reading", () => {
  const f = methodFacts("flash", RUNS.flash)!, s = methodFacts("shortcut", RUNS.shortcut)!, c = methodFacts("column", RUNS.column)!;
  it("reads the three runs, and null for a run that has not arrived", () => {
    for (const x of [f, s, c]) { expect(x).not.toBeNull(); expect(x.converged).toBe(true); }
    expect(methodFacts("flash", null)).toBeNull();
  });
  it("the three runs share ONE feed: the declared one", () => {
    for (const x of [f, s, c]) {
      expect(x.feed.F).toBeCloseTo(DECLARED_FEED.benzene_kmol_h + DECLARED_FEED.toluene_kmol_h, 6);
      expect(x.feed.T).toBe(DECLARED_FEED.T_K);
      expect(x.feed.P).toBe(DECLARED_FEED.P_Pa);
      expect(x.feed.z_light).toBeCloseTo(0.5, 12);
    }
    expect(f.feed.vf).toBeCloseTo(s.feed.vf!, 9);
    expect(f.feed.vf).toBeCloseTo(c.feed.vf!, 9);
  });
  it("the component balances close on every run: the products return the feed", () => {
    for (const x of [f, s, c]) {
      expect(x.top.n_light + x.bottom.n_light).toBeCloseTo(x.feed.F * x.feed.z_light, 6);
      expect(x.top.n_heavy + x.bottom.n_heavy).toBeCloseTo(x.feed.F * x.feed.z_heavy, 6);
      expect(x.recoveryTop + x.bottom.n_light / (x.feed.F * x.feed.z_light)).toBeCloseTo(1, 7);
    }
  });
  it("one stage: the separation factor of the products is the ratio of the two K-values", () => {
    expect(f.separationFactor).toBeCloseTo(relativeVolatilityOfFlash(f)!, 5);
    expect(f.purityTop).toBeLessThan(0.7);
    expect(f.recoveryTop).toBeLessThan(0.9);
  });
  it("many stages: the engine's minimum stage count is ln S / ln alpha of the shortcut's own products", () => {
    expect(minimumStages(s.separationFactor, s.kpis["alpha_LK_HK"]!)).toBeCloseTo(s.kpis["N_min"]!, 3);
    expect(s.kpis["N_theoretical"]!).toBeGreaterThan(s.kpis["N_min"]!);
    expect(s.kpis["R"]!).toBeGreaterThan(s.kpis["R_min"]!);
  });
  it("a cascade makes a larger separation factor than one stage", () => {
    expect(c.separationFactor).toBeGreaterThan(f.separationFactor);
    expect(s.separationFactor).toBeGreaterThan(c.separationFactor);
  });
  it("the two duties of the column sum to the heat across its boundary", () => {
    const d = dutyBalance(c)!;
    expect(d.sum).toBeCloseTo(d.boundary!, 6);
    expect(d.reboiler).toBeGreaterThan(0);
    expect(d.condenser).toBeLessThan(0);
  });
  it("the separation factor is the ratio of the mole ratios", () => {
    expect(separationFactor(0.6, 0.4, 0.2, 0.8)).toBeCloseTo(6, 12);
  });
});

describe("(c) the declarations of the page are the cases' own", () => {
  it("every overridden key is in the shipped feed of its case", () => {
    const flashFeed = read("tutorials/steady/flash/flash01_benzene_toluene/0/feed");
    for (const o of FLASH_FEED_OVERRIDES) if ("key" in o) expect(flashFeed, o.key).toMatch(new RegExp(`^\\s*${o.key}\\s`, "m"));
    expect(read(`tutorials/steady/flash/flash01_benzene_toluene/${FLASH_PRESSURE_EDIT.file}`)).toContain(FLASH_PRESSURE_EDIT.find);
    const shortFeed = read("tutorials/steady/distillation/shortcut01_benzene_toluene/0/feed");
    for (const o of SHORTCUT_FEED_OVERRIDES) if ("key" in o) expect(shortFeed, o.key).toMatch(new RegExp(`^\\s*${o.key}\\s`, "m"));
  });
  it("the feed of the rigorous column's case is the declared one", () => {
    const feed = read("tutorials/steady/distillation/column01_benzene_toluene/0/feed");
    expect(feed).toContain(`benzene    ${DECLARED_FEED.benzene_kmol_h} kmol/h;`);
    expect(feed).toContain(`T               ${DECLARED_FEED.T_K} K;`);
    expect(feed).toContain(`P               ${DECLARED_FEED.P_Pa} Pa;`);
  });
});

describe("(d) the problems close by the identities they use", () => {
  it("recovery, minimum stages and two stages in series", () => {
    const r = solveRecovery();
    expect(r.nA_feed).toBeCloseTo(60, 12);
    expect(r.recovery).toBeCloseTo(52.25 / 60, 12);
    expect(r.nA_p1 + r.nA_p2).toBeCloseTo(r.nA_feed, 12);
    const s = solveStages();
    expect(s.S).toBeCloseTo(2401, 6);
    expect(s.N).toBeCloseTo(Math.log(2401) / Math.log(1.8), 12);
    const t = solveStage();
    expect(t.S1).toBeCloseTo(2.2, 12);
    expect(t.S12).toBeCloseTo(2.2 * 2.2, 10);
    expect(PRINCIPLE_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3]);
    const sol = problemSolutions();
    for (const n of [1, 2, 3]) { expect(sol[n]!.lines.length).toBeGreaterThanOrEqual(2); expect(sol[n]!.error.length).toBeGreaterThan(40); }
  });
});

describe("(e) one quantity, one value", () => {
  const h = text(draw(RUNS));
  const f = methodFacts("flash", RUNS.flash)!, c = methodFacts("column", RUNS.column)!;
  it("the purity and the recovery of the flash are printed in the opening and in the table by the same digits", () => {
    expect(h.split(g4(f.purityTop)).length - 1).toBeGreaterThanOrEqual(2);
    expect(h.split(g4(f.recoveryTop)).length - 1).toBeGreaterThanOrEqual(2);
    expect(h.split(g4(c.purityTop)).length - 1).toBeGreaterThanOrEqual(2);
    expect(h.split(g4(c.recoveryTop)).length - 1).toBeGreaterThanOrEqual(2);
  });
  it("the separation factor of the flash is printed by one number in its table, the K ratio beside it by the same digits", () => {
    expect(g6(f.separationFactor)).toBe(g6(relativeVolatilityOfFlash(f)));
  });
  it("the boundary heat of the column is the sum of the duties, by the same digits", () => {
    const d = dutyBalance(c)!;
    expect(g6(d.sum)).toBe(g6(d.boundary));
  });
});

describe("the page", () => {
  it("marks the numbers as the engine's or the page's and draws the cards", () => {
    const raw = draw(RUNS);
    expect(text(raw)).toContain("computed now by Choupo");
    for (const c of ["products", "flash", "duty", "stage", "cascade", "variants", "questions"]) expect(raw).toContain(`data-card="${c}"`);
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw({}))).toContain("A feed of \u2014 kmol/h at \u2014 K");
  });
  it("every chapter the table of divisions names is a live tool", () => {
    for (const v of PRINCIPLE_VARIANTS) for (const c of v.chapters) expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, the entry of the branch of unit operations, with a theory label that exists", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "unit-operation-principle")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(PRINCIPLE_THEORY_LABEL);
    const tree = JSON.stringify(CURRICULUM_TREE);
    expect(tree).toContain('"tool":"unit-operation-principle"');
    expect(tree).not.toContain('"toWrite":"unit-operation-principle"');
    expect(tree).toContain('"entry":"unit-operation-principle"');
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${PRINCIPLE_THEORY_LABEL}}`);
  });
});
