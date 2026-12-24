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
  optimizersParallel.test.ts -- the closing group of the `optimizers` chapter
  (C587): MADS in parallel blocks, its search step, column design by
  relaxation, and the tricks that no log line announces.

  WHAT IS PROVED
    * the page's arithmetic: the worked poll in blocks, the quadratic through
      three values, the relaxed stage count (against the Theory Guide's 7.408),
      the neighbourhood's stage counts, and the three quiz answers;
    * the engine: the logs of optim12, optim13 and optim15, run by the witness
      setup on THIS tree's binary, carry the lines the page quotes (the search
      counts, the interior-point steps, the neighbourhood, the replay);
    * every citation id a trick names exists (the file:line read-back is
      tests/optimizers.test.ts, which reads every CITATIONS row);
    * the page draws the group, in the order: plain words, relation, questions,
      engine, the comparison not reached, the tricks.
  WHAT IS NOT PROVED: optim11 and optim14 are quoted from their case headers
  and the Theory Guide (and one run of optim14 on 2026-12-20); a test does not
  re-run several minutes.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  CITATIONS, MT1_LOG, MT1_PARAS, MT1_RECORD, OPT_MADS_STEPS, OPT_QUIZ, PARALLEL_PARAS, PARALLEL_RECORD, RELAX_PARAS,
  SEARCH_PARAS, SEARCH_RECORD, TRICKS,
} from "../src/ui/methods/optimizersLesson.js";
import {
  activeStages, blockPoll, neighbourCounts, parseMadsSearchLog, parseRelaxationLog, pollBlockExample, pollExampleCost,
  quadraticThrough, roundsOnProcesses,
} from "../src/ui/methods/optimizersMath.js";
import { OptimizersTool } from "../src/ui/methods/OptimizersTool.js";
import { witnessOutput } from "./witnessRead.js";

const CASES = "tutorials/steady/optimisation/";

describe("the page's arithmetic", () => {
  it("the worked poll: block 1, 2 and 4 keep the same point and differ in simulations and rounds", () => {
    const ex = pollBlockExample();
    expect(ex.fCentre).toBeCloseTo(0.09, 12);
    expect(pollExampleCost(0.5, 0.75)).toBeCloseTo(0.0025, 12);
    expect(ex.rows.map((r) => [r.b, r.simulations, r.rounds, r.chosen])).toEqual([[1, 3, 3, 3], [2, 4, 2, 3], [4, 4, 1, 3]]);
    expect(blockPoll([1, 1, 1], 0.5, 2)).toEqual({ b: 2, simulations: 3, rounds: 2, chosen: null });
    expect(roundsOnProcesses(4, 2)).toBe(2);
    expect(roundsOnProcesses(5, 2)).toBe(3);
  });
  it("the quadratic through three values, the page's example and the question's", () => {
    const q = quadraticThrough(1.4, 1.0, 0.8);
    expect(q.g).toBeCloseTo(-0.3, 12); expect(q.h).toBeCloseTo(0.2, 12); expect(q.u).toBeCloseTo(1.5, 12); expect(q.m).toBeCloseTo(0.775, 12);
    const p = quadraticThrough(3.0, 1.0, 1.0);
    expect(p.u).toBeCloseTo(0.5, 12); expect(p.m).toBeCloseTo(0.75, 12);
  });
  it("the relaxed stage count reproduces the Theory Guide's 7.408 and the quiz's 13.25; the neighbourhood is floor, ceiling and one more each side", () => {
    expect(activeStages(8, [0.408, 0.592, 0])).toBeCloseTo(7.408, 12);
    expect(activeStages(14, [0.5, 0.5])).toBeCloseTo(13.5, 12);
    expect(activeStages(14, [0.25, 0.75])).toBeCloseTo(13.25, 12);
    expect(neighbourCounts(13.25)).toEqual([12, 13, 14, 15]);
    expect(neighbourCounts(14)).toEqual([13, 14, 15]);
    expect(neighbourCounts(37.0665)).toEqual([36, 37, 38, 39]);
  });
  it("the three new questions have the answers the arithmetic gives", () => {
    const by = (id: string) => OPT_QUIZ.find((q) => q.id === id)!;
    expect(by("q-block-count").options[by("q-block-count").correct]).toBe("4 simulations, 2 rounds");
    expect(by("q-search-model").options[by("q-search-model").correct]).toBe("u = 0.5");
    expect(by("q-active-stages").options[by("q-active-stages").correct]).toBe("13.25 stages; 12 to 15");
    const pos = ["q-block-count", "q-search-model", "q-active-stages"].map((id) => by(id).correct);
    expect(new Set(pos).size, "the right option does not always sit in one position").toBeGreaterThan(1);
  });
});

describe("the records quoted from the case headers", () => {
  it("optim11's block 4 at 4 threads is 22 % faster than at 1 thread, and against block 1 on one thread 29 simulations more", () => {
    const r = PARALLEL_RECORD.rows;
    expect(1 - r[1]!.wall[1]! / r[1]!.wall[0]!).toBeCloseTo(0.22, 2);
    expect(r[1]!.simulations - r[0]!.simulations).toBe(29);
    expect(1 - r[1]!.wall[1]! / r[0]!.wall[0]!).toBeCloseTo(0.22, 2);
  });
  it("optim12's table: means of the simulations, and seed 3's quadratic answer 0.18 % above optim06's optimum", () => {
    const mean = (k: "none" | "speculative" | "quadratic") => SEARCH_RECORD.seeds.reduce((s, x) => s + x[k][0], 0) / 4;
    //  the header prints the means to one decimal; 136.25 is printed 136.3
    for (const k of ["none", "speculative", "quadratic"] as const) expect(Math.abs(mean(k) - SEARCH_RECORD.mean[k]), k).toBeLessThan(0.06);
    expect(100 * (SEARCH_RECORD.seeds[3]!.quadratic[1] * 1e-6 / SEARCH_RECORD.optim06)).toBeCloseTo(0.18, 2);
    for (const s of SEARCH_RECORD.seeds) expect(s.quadratic[0], `seed ${s.seed}`).toBeLessThan(s.none[0]);
  });
  it("optim14's rows: the objective in the engine's counting is the paper's plus one, and the relaxed value lies below the best column", () => {
    expect(MT1_LOG.best.objective).toBeCloseTo(26.890 + 1, 3);
    expect(MT1_LOG.relaxed.objective).toBeLessThan(MT1_LOG.best.objective);
    expect(MT1_LOG.best.objective - MT1_LOG.relaxed.objective).toBeCloseTo(MT1_LOG.best.gap, 6);
    expect(MT1_RECORD.rows.find((r) => r.what.startsWith("objective"))!.paper).toBe("30.646");
    expect(1.646 + 29).toBeCloseTo(30.646, 12);
  });
});

describe("the engine's logs", () => {
  it("optim12 (search quadratic, seed 0): the counts the page and the case header quote", () => {
    const L = parseMadsSearchLog(witnessOutput(CASES + "optim12_mads_search", "log.choupoSolve"));
    expect(L.status).toBe("converged");
    //  a direct search takes another path after one last-digit difference: 102 simulations on the machine that recorded the
    //  page, 115 on another (2026-12-24).  Held on any machine: the count's size and an answer near the optimum of optim06.
    expect(Math.abs(L.simulations! / SEARCH_RECORD.seeds[0]!.quadratic[0] - 1)).toBeLessThan(0.5);
    expect(Math.abs(L.best! / SEARCH_RECORD.optim06 - 1)).toBeLessThan(0.005);
    expect(L.nStages).toBe(14);
    expect(L.searchPoints!).toBeGreaterThan(0);
    expect(L.searchWins!).toBeLessThanOrEqual(L.searchPoints!);
    expect(L.modelsMFN).toBe(0);
    expect(L.modelsLS! + L.modelsNone!).toBeGreaterThan(0);
    expect(L.fallbacks!).toBeGreaterThan(0);
    expect(L.searchLines.length).toBeGreaterThan(5);
    expect(L.searchLines.some((l) => l.includes("no model (none (")), "a 'no model' line is printed").toBe(true);
    expect(L.searchLines.some((l) => l.includes("speculative point instead"))).toBe(true);
  });
  it("optim15: loose and tight steps converge, the count passes through fractions and lands on 14, 15 is inadmissible, the replay is identical", () => {
    const L = parseRelaxationLog(witnessOutput(CASES + "optim15_column_relaxation_optim06_twin", "log.choupoSolve"));
    expect(L.loose.length).toBeGreaterThan(5); expect(L.tight.length).toBeGreaterThan(5);
    expect(L.loose[0]!.nActive).toBeCloseTo(11, 3);
    expect(L.loose.some((r) => r.nActive! > 12 && r.nActive! < 13.99), "a fractional count on the way").toBe(true);
    expect(L.loose.at(-1)!.nActive).toBeCloseTo(14, 3);
    expect(L.looseLine).toContain("converged"); expect(L.tightLine).toContain("converged");
    expect(L.fractionalAtEnd!).toBeLessThan(1e-6);
    expect(L.best!.stages).toBe(14);
    expect(L.neighbours.filter((n) => n.note === "inadmissible").map((n) => n.stages)).toEqual([15]);
    expect(L.neighbours.filter((n) => n.stages === 13).length).toBeGreaterThan(0);
    expect(L.replay!.identical).toBe(true);
    expect(Math.abs(L.gap!)).toBeLessThan(1e-2);
  });
  it("optim13: the feed tray of the book's problem, the best column on 8 stages, the replay identical", () => {
    const L = parseRelaxationLog(witnessOutput(CASES + "optim13_column_relaxation_biegler", "log.choupoSolve"));
    expect(L.best!.stages).toBe(8);
    expect(L.best!.objective).toBeCloseTo(13.0967, 3);
    expect(L.neighbours.filter((n) => n.note === "inadmissible").length).toBe(6);
    expect(L.neighbours.filter((n) => n.note === "converged").length).toBe(6);
    expect(L.replay!.identical).toBe(true);
  });
});

describe("the tricks and the page", () => {
  it("every trick names its device, why, what it hides, the log line or the statement that none announces it, and cites lines that exist", () => {
    expect(TRICKS.length).toBeGreaterThanOrEqual(12);
    for (const t of TRICKS) {
      for (const k of ["plain", "why", "hides", "log"] as const) expect(t[k].length, `${t.name} ${k}`).toBeGreaterThan(20);
      for (const c of t.cites) expect(CITATIONS.find((x) => x.id === c), `${t.name}: ${c}`).toBeTruthy();
      expect(t.log.includes("\"") || /no log line/.test(t.log), `${t.name} names a line or says none`).toBe(true);
    }
    expect(new Set(TRICKS.map((t) => t.group))).toEqual(new Set(["parallel", "search", "relaxation"]));
  });
  it("the plain-words paragraphs carry no formula and no address to the reader", () => {
    for (const p of [...PARALLEL_PARAS, ...SEARCH_PARAS, ...RELAX_PARAS, ...MT1_PARAS]) {
      expect(p).not.toMatch(/\\\(|\$/);
      expect(p).not.toMatch(/\b(you|your)\b/i);
    }
  });
  it("the page draws the group in reading order, with the tricks last and the right title", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(OptimizersTool)));
    for (const s of OPT_MADS_STEPS) expect(html, s.title).toContain(s.title.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
    for (const c of ["parallel", "search", "relaxation", "mt1"]) expect(html, c).toContain(`data-orf-card="${c}"`);
    expect(html).toContain("data-orf-tricks");
    expect(html).toContain("The tricks nobody mentions");
    expect(html).not.toContain("The tricks nobody tells");
    const at = (s: string) => html.indexOf(s);
    expect(at("data-orf-tricks")).toBeGreaterThan(at('data-orf-card="mt1"'));
    expect(at('data-orf-card="mt1"')).toBeGreaterThan(at('data-orf-card="relaxation"'));
    expect(at('data-orf-card="parallel"')).toBeGreaterThan(at("Questions on blocks, search and relaxation"));
    expect(at("Questions on blocks, search and relaxation")).toBeGreaterThan(at(PARALLEL_PARAS[0]!.slice(0, 40)));
    expect(html).not.toContain("NaN"); expect(html).not.toContain("undefined");
    expect(html).toContain("Kraemer, K.");
  });
});
