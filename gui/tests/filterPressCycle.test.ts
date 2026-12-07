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
  filterPressCycle -- the chapter "Cake filtration: the filter-press cycle" (C511, C535
  handbook form), held to the engine.

  THE CLAIM HELD: the chapter's average-rate curve, built from the engine's own
  K_p and B and the wash law CakeFilter writes (K_p, B, t_f, the wash rate,
  volume and time and the cycle of CakeFilter::solve, named by fragments in
  FILTER_CITES), reproduces the engine's cycle time.  Two kinds of evidence:

    * the witness run of filter02_caco3_pressWashing in THIS tree
      (witnessOutputs.ts, log.choupoSolve): the page's cycle equals the
      engine's cycleTime_s, and w/f read from the run's own wash time is the
      0.1 / 0.25 the engine's source writes;
    * RECORDED runs, eighteen: the same case with `filtratePerCycle` and
      `cleaningTime` overwritten, run by hand with
          ./choupoSolve <scratch copy of the case>
      (volumes 1.5, 3.37, 5, 6, 8, 10 m3; dead times 5, 20 and 90 min), the
      kpi cycleTime_s of each.  The page's formula equals every one to 1e-9
      (measured 2e-12).  These stand for the six live dots of the figure.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { REPO } from "./witnessOutputs.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { witnessOutput } from "./witnessRead.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import {
  BOOK, averageRate, band, cycleTime, declaredWashPath, factsFromKpis, filtrationTime, optimum,
  pressesFor, quadratic, rateRatio, washPathFactor, washTime, type PressFacts,
} from "../src/ui/methods/filterCycle.js";
import {
  AUTHORED_TCLEAN_MIN, AUTHORED_V_M3, CHAPTER_TITLE, DEAD_KNOB, EXAMPLES, FilterPressTool,
  PRESS_WITNESS, SWEEP_V, TABLE_X, sweepOverrides,
} from "../src/ui/methods/FilterPressTool.js";
import {
  FILTER_CITES, FILTER_OPENING, PRESS_LIMITS, PRESS_QUIZ, PRESS_STEPS,
} from "../src/ui/methods/filterPressCycleLesson.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const CASE = "tutorials/steady/solids/filter02_caco3_pressWashing";

/** The engine's `press` kpi block, from the witness run's result block. */
function witnessKpis(): { [k: string]: number } {
  const log = witnessOutput(CASE, "log.choupoSolve");
  const m = /"press": (\{[^}]*\})/.exec(log);
  if (!m) throw new Error("no press kpi block in the witness log");
  return JSON.parse(m[1]!) as { [k: string]: number };
}

/** Recorded engine runs: [dead time min, V m3, cycleTime_s].  Command in the header. */
const RUNS: readonly (readonly [number, number, number])[] = [
  [5, 1.5, 410.01185168], [5, 3.37, 761.116167519], [5, 5, 1260.84978446],
  [5, 6, 1656.72612268], [5, 8, 2652.18518043], [5, 10, 3919.25274661],
  [20, 1.5, 1310.01185168], [20, 3.37, 1661.11616752], [20, 5, 2160.84978446],
  [20, 6, 2556.72612268], [20, 8, 3552.18518043], [20, 10, 4819.25274661],
  [90, 1.5, 5510.01185168], [90, 3.37, 5861.11616752], [90, 5, 6360.84978446],
  [90, 6, 6756.72612268], [90, 8, 7752.18518043], [90, 10, 9019.25274661],
];

describe("the arithmetic", () => {
  const P: PressFacts = { Kp: 37.72, B: 16.01, washOverFactor: 0.4 };
  const argmax = (p: PressFacts, td: number): number => {
    let best = 0, bv = 0;
    for (let V = 0.01; V < 40; V += 0.001) {
      const r = averageRate(p, V, td);
      if (r > best) { best = r; bv = V; }
    }
    return bv;
  };

  it("V* from a V*^2 = t_d is the argmax of V / t_c, with and without washing", () => {
    for (const w of [0, 0.4]) for (const td of [300, 1200, 5400]) {
      const p = { ...P, washOverFactor: w };
      const o = optimum(p, td);
      expect(o.V).toBeCloseTo(argmax(p, td), 2);
      expect(o.quadraticTime).toBeCloseTo(td, 9);
      expect(o.rate).toBeCloseTo(averageRate(p, o.V, td), 12);
      expect(quadratic(p).a * o.V * o.V).toBeCloseTo(td, 9);
    }
  });
  it("the classical rule: no wash, the filtration time at V* is the dead time plus B V*", () => {
    const p = { ...P, washOverFactor: 0 };
    const o = optimum(p, 1200);
    expect(o.tFilt).toBeCloseTo(1200 + p.B * o.V, 9);
    const b0 = optimum({ Kp: 40, B: 0, washOverFactor: 0 }, 900);
    expect(b0.tFilt).toBeCloseTo(900, 9);
  });
  it("the rate relative to its maximum is the closed form, and is symmetric in x and 1/x", () => {
    const td = 1200, o = optimum(P, td);
    for (const x of TABLE_X) {
      const V = x * o.V;
      expect(averageRate(P, V, td) / o.rate).toBeCloseTo(rateRatio(o.beta, x), 12);
      expect(rateRatio(o.beta, x)).toBeCloseTo(rateRatio(o.beta, 1 / x), 12);
    }
    expect(rateRatio(o.beta, 1)).toBeCloseTo(1, 12);
    expect(rateRatio(o.beta, 2)).toBeLessThan(1);
  });
  it("the 95 % band's ends sit at 95 % of the maximum", () => {
    const td = 1200, o = optimum(P, td), b = band(P, td, 0.95);
    expect(averageRate(P, b.lo, td) / o.rate).toBeCloseTo(0.95, 9);
    expect(averageRate(P, b.hi, td) / o.rate).toBeCloseTo(0.95, 9);
    expect(b.lo).toBeLessThan(o.V);
    expect(b.hi).toBeGreaterThan(o.V);
  });
  it("the best volume goes as the square root of the dead time", () => {
    expect(optimum(P, 4 * 1200).V / optimum(P, 1200).V).toBeCloseTo(2, 12);
  });
  it("cycle = filtration + washing + dead time", () => {
    expect(cycleTime(P, 5, 1200)).toBeCloseTo(filtrationTime(P, 5) + washTime(P, 5) + 1200, 12);
  });
});

describe("the page equals the engine's own run of filter02 (witness, this tree)", () => {
  it("K_p, B, V, t_d and the wash factor come from the run's kpis; w/f is the source's 0.1 / 0.25", () => {
    const e = factsFromKpis(witnessKpis())!;
    expect(e).not.toBeNull();
    expect(e.facts.Kp).toBeCloseTo(37.7234, 3);
    expect(e.facts.B).toBeCloseTo(16.0105, 3);
    expect(e.V).toBe(AUTHORED_V_M3);
    expect(e.tDead).toBe(60 * AUTHORED_TCLEAN_MIN);
    expect(e.facts.washOverFactor).toBeCloseTo(0.1 / 0.25, 9);
  });
  it("the page's cycle, filtration and wash times equal the engine's at the case's own point", () => {
    const k = witnessKpis();
    const e = factsFromKpis(k)!;
    expect(cycleTime(e.facts, e.V, e.tDead)).toBeCloseTo(k["cycleTime_s"]!, 8);
    expect(filtrationTime(e.facts, e.V)).toBeCloseTo(k["filtrationTime_s"]!, 8);
    expect(washTime(e.facts, e.V)).toBeCloseTo(k["washTime_s"]!, 8);
    expect(pressesFor(e.Qf, e.V, k["cycleTime_s"]!)).toBeCloseTo(k["pressesRequired"]!, 10);
  });
  it("the coordinator's hand check, recomputed from the engine's constants", () => {
    const k = witnessKpis();
    const e = factsFromKpis(k)!;
    const o = optimum(e.facts, e.tDead);
    // best volume about 6 m3 per cycle; best rate about 8.4 m3/h; the case's own 7.3 m3/h
    expect(o.V).toBeCloseTo(5.945, 2);
    expect(3600 * o.rate).toBeCloseTo(8.4486, 3);
    expect(3600 * averageRate(e.facts, e.V, e.tDead)).toBeCloseTo(7.3035, 3);
    expect(averageRate(e.facts, e.V, e.tDead) / o.rate).toBeCloseTo(0.8645, 3);
    // without washing: the classical rule's best volume
    const nw = optimum({ ...e.facts, washOverFactor: 0 }, e.tDead);
    expect(nw.V).toBeCloseTo(7.976, 2);
  });
  it("the pinned filter02 golden agrees with the witness on the book anchors (1 %)", () => {
    const k = witnessKpis();
    const golden = readFileSync(join(REPO, CASE, "expected"), "utf-8");
    const row = (key: string): number =>
      Number(new RegExp(`^kpi\\s+press\\s+${key}\\s+(\\S+)`, "m").exec(golden)![1]);
    expect(Math.abs(k["Kp_s_m6"]! / row("Kp_s_m6") - 1)).toBeLessThan(0.01);
    expect(Math.abs(k["cycleTime_s"]! / row("cycleTime_s") - 1)).toBeLessThan(0.01);
  });
});

describe("the page equals eighteen recorded engine runs (the live dots)", () => {
  it("every recorded cycleTime_s equals the closed-form formula", () => {
    const e = factsFromKpis(witnessKpis())!;
    expect(RUNS.length).toBe(18);
    for (const [td, V, tc] of RUNS)
      expect(cycleTime(e.facts, V, 60 * td) / tc, `${td} min, ${V} m3`).toBeCloseTo(1, 9);
  });
  it("the page's sweep volumes are exactly the recorded volumes", () => {
    for (const V of SWEEP_V) expect(RUNS.some((r) => r[1] === V), `V=${V}`).toBe(true);
  });
});

describe("the bundled case and the overrides", () => {
  const raws = tutorialByName(PRESS_WITNESS)!.files.rawFiles!;
  const fs = raws["system/flowsheetDict"]!;
  it("the authored cycle and dead time are the constants of the page", () => {
    expect(Number(/filtratePerCycle\s+([0-9.]+)\s*m3;/.exec(fs)![1])).toBe(AUTHORED_V_M3);
    expect(Number(/cleaningTime\s+([0-9.]+)\s*min;/.exec(fs)![1])).toBe(AUTHORED_TCLEAN_MIN);
    expect(DEAD_KNOB.def).toBe(AUTHORED_TCLEAN_MIN);
  });
  it("every sweep override resolves on the real flowsheetDict, in the declared units", () => {
    for (const set of sweepOverrides(35)) {
      let text = fs;
      for (const o of set) text = applyDictOverride(text, o);
      expect(text).toMatch(/cleaningTime\s+35\s*min;/);
      expect(text).toMatch(/filtratePerCycle\s+[0-9.]+\s*m3;/);
    }
    expect(sweepOverrides(35).length).toBe(SWEEP_V.length);
  });
  it("the page's dead-time box holds the recorded dead times", () => {
    for (const td of [5, 20, 90]) {
      expect(td).toBeGreaterThanOrEqual(DEAD_KNOB.min);
      expect(td).toBeLessThanOrEqual(DEAD_KNOB.max);
    }
  });
  it("every engine statement the chapter relies on is read back out of CakeFilter.cpp", () => {
    const src = readFileSync(join(REPO, "src/unitOperations/solids/CakeFilter.cpp"), "utf-8");
    const solve = src.slice(src.indexOf("int CakeFilter::solve("), src.indexOf("UnitAcceptance CakeFilter::acceptance()"));
    expect(solve.length).toBeGreaterThan(1000);
    for (const [key, c] of Object.entries(FILTER_CITES)) {
      expect(c.file, key).toBe("src/unitOperations/solids/CakeFilter.cpp");
      expect(c.symbol, key).toBe("CakeFilter::solve");
      expect(solve, key).toContain(c.contains);
    }
  });
  it("the case declares throughWashing, whose factor is the 1/4 the chapter states", () => {
    expect(declaredWashPath(fs)).toBe("throughWashing");
    expect(washPathFactor("throughWashing")).toBe(0.25);
    expect(washPathFactor("sameAsFiltrate")).toBe(1);
    expect(washPathFactor("other")).toBeNull();
    expect(washPathFactor(null)).toBeNull();
  });
});

describe("the book's printed answers", () => {
  it("BOOK equals the golden anchor rows of filter02 (one home for the typed literals)", () => {
    const golden = readFileSync(join(REPO, CASE, "expected"), "utf-8");
    const row = (key: string): number =>
      Number(new RegExp(`^kpi\\s+press\\s+${key}\\s+(\\S+)`, "m").exec(golden)![1]);
    for (const k of ["Kp_s_m6", "B_s_m3", "filtrationTime_s", "washTime_s", "cycleTime_s"] as const)
      expect(BOOK[k], k).toBe(row(k));
    expect(golden).toContain("8.937e-4");
    expect(BOOK.mu_Pa_s).toBe(8.937e-4);
  });
  it("the engine's constants and times sit within 1 % of the book's (the golden's own band)", () => {
    const k = witnessKpis();
    for (const key of ["Kp_s_m6", "B_s_m3", "filtrationTime_s", "washTime_s", "cycleTime_s"] as const)
      expect(Math.abs(k[key]! / BOOK[key] - 1), key).toBeLessThan(0.01);
  });
  it("the hand computation of Example 1 closes on the engine's own K_p and B", () => {
    const k = witnessKpis();
    const Kp = k["mu_liquid_Pa_s"]! * k["alpha_m_kg"]! * k["cS_kg_m3"]! / (k["area_m2"]! ** 2 * k["pressureDrop_Pa"]!);
    const B = k["mu_liquid_Pa_s"]! * k["mediumResistance_1_m"]! / (k["area_m2"]! * k["pressureDrop_Pa"]!);
    expect(Kp / k["Kp_s_m6"]!).toBeCloseTo(1, 9);
    expect(B / k["B_s_m3"]!).toBeCloseTo(1, 9);
  });
  it("w/f of Example 2 from the engine's wash and filtrate flows equals the one from its wash time", () => {
    const k = witnessKpis();
    const e = factsFromKpis(k)!;
    expect(k["wash_m3_s"]! / k["filtrate_m3_s"]! / 0.25).toBeCloseTo(e.facts.washOverFactor, 9);
  });
});

describe("the chapter", () => {
  const html = (c: () => JSX.Element): string =>
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(c)));
  const read = (f: string): string => readFileSync(join(REPO, "gui/src/ui/methods", f), "utf-8");
  const TOOL = read("FilterPressTool.tsx");

  it("is registered on the Separations shelf, live, with its theory anchor", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "filter-press-cycle")!;
    expect(t.discipline).toBe("Separations & phase equilibria");
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:cakeFilter-batchPress");
  });

  it("is drawn by the one renderer in its handbook form, with no gate, no lead and no prediction", () => {
    expect(TOOL).toContain('<LessonDocument tool="filter-press-cycle"');
    expect(TOOL).toMatch(/^\s+form: "handbook",/m);
    for (const gone of ["gate(", "lead:", "data-waits-for-prediction", 'kind: "predict"', "lessonStepper"])
      expect(TOOL, gone).not.toContain(gone);
  });

  it("draws the title, the opening and one number, the figure and its controls first, then the sections", () => {
    const h = html(FilterPressTool);
    expect(h).toContain(CHAPTER_TITLE);
    expect(h).toContain("In cake filtration at constant pressure drop");
    expect(h.indexOf("data-opening-number")).toBeLessThan(h.indexOf("data-card=\"cycle\""));
    expect(h.indexOf("data-card=\"cycle\"")).toBeLessThan(h.indexOf(PRESS_STEPS[1]!.title));
    for (const s of PRESS_STEPS) expect(h).toContain(s.title);
    for (const n of Object.values(EXAMPLES)) expect(h, `Example ${n}`).toContain(`data-example="${n}"`);
    expect(h).toContain("Problems");
    expect(h).toContain("Limits");
    expect(h).toContain("data-wash-switch");
    for (const none of ["Commit my prediction", "data-waits-for-prediction", "data-lesson-lead", "In ten minutes",
      "Try it", "Check your understanding", "What this does not show"])
      expect(h, none).not.toContain(none);
    expect(PRESS_STEPS.length).toBe(5);
    expect(PRESS_LIMITS.length).toBeGreaterThanOrEqual(5);
    expect(PRESS_QUIZ.length).toBeLessThanOrEqual(7);
  });

  it("addresses no reader: no second person, no coaching, in any string of the chapter", () => {
    const strings = [FILTER_OPENING, ...PRESS_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "",
      ...(s.where ?? []).map((w) => w.means), ...(s.derivation ?? []).map((d) => d.step)]),
    ...PRESS_LIMITS.flatMap((l) => [l.title, l.body]),
    ...PRESS_QUIZ.flatMap((q) => [q.q, q.feedback, q.hint ?? "", ...q.options]),
    DEAD_KNOB.label, DEAD_KNOB.why];
    const code = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const all = strings.join("\n") + "\n" + [TOOL, read("filterCycle.ts")].map(code).join("\n");
    for (const re of [/\byou\b/i, /\byour\b/i, /\byourself\b/i, /in ten minutes/i, /by the end of/i,
      /misconception/i, /\bpredict/i, /\bthe page\b/i, /\bthis page\b/i])
      expect(all.replace(/the page's own|\bpage:/g, ""), String(re)).not.toMatch(re);
    // the origin mark's declared category "page" is the only use of the word as a kind
    expect((TOOL.match(/\byou\b/gi) ?? []).length).toBe(0);
  });

  it("states what the engine does differently from the textbook, and says so in the chapter", () => {
    const all = PRESS_STEPS.map((s) => s.body + (s.note ?? "")).join(" ");
    expect(all).toContain("per unit area");                    // Ruth's law: the area is folded into K_p and B
    expect(all).toContain("carries \\(1/A^2\\)");
    expect(all).toContain("in proportion to");                // the wash volume grows with V
    expect(all).toContain("fixes the wash volume");            // the textbook example
    expect(all).toContain("publishes no optimum");             // the optimum is the chapter's closed form
  });

  it("every section's key is chapterSlug of its title, whole, and the old titles map onto them", () => {
    const h = html(FilterPressTool);
    const alias: Record<string, string> = {
      "a-cake-that-grows-against-a-cloth": "constant-pressure-cake-filtration",
      "the-cycle-filter-wash-and-everything-else": "the-press-cycle-filtration-washing-and-dead-time",
      "where-the-average-rate-peaks": "average-rate-and-the-best-volume-per-cycle",
      "how-flat-the-peak-is": "sensitivity-of-the-rate-to-the-volume-per-cycle",
      "the-press-the-engine-runs": "number-of-presses",
    };
    const keys = PRESS_STEPS.map((s) => chapterSlug(s.title));
    for (const [old, now] of Object.entries(alias)) {
      expect(keys, old).toContain(now);
      expect(chapterSlug(PRESS_STEPS[keys.indexOf(now)]!.title).length).toBeLessThan(80);
    }
    for (const s of PRESS_STEPS) expect(h).toContain(s.title);
    for (const n of Object.values(EXAMPLES)) {
      expect(chapterSlug(`Example ${n}. x`).startsWith(`example-${n}`)).toBe(true);
    }
  });

  it("the problems vary the position of the right answer and each gives its working", () => {
    const pos = new Set(PRESS_QUIZ.map((q) => q.correct));
    expect(pos.size).toBeGreaterThanOrEqual(3);
    for (const q of PRESS_QUIZ) {
      expect(q.feedback.length, q.id).toBeGreaterThan(60);
      expect(q.steps.every((n) => n >= 1 && n <= PRESS_STEPS.length), q.id).toBe(true);
    }
    expect(PRESS_QUIZ.map((q) => q.id)).toEqual(["ruth-line", "dead-time-meaning", "no-wash-optimum",
      "more-dead-time", "wash-opens-earlier", "symmetry", "presses"]);
  });

  it("the answers of the problems are the closed forms of the chapter", () => {
    // ruth-line: t/V = 16 + 19 V at V = 3 m3
    expect(19 * 3 ** 2 + 16 * 3).toBe(219);
    // dead-time-meaning
    expect(3.0 / (300 + 200 + 1500) * 3600).toBeCloseTo(5.4, 9);
    // no-wash-optimum: K_p = 40, B = 0, t_d = 1800 s
    const p: PressFacts = { Kp: 40, B: 0, washOverFactor: 0 };
    expect(optimum(p, 1800).V).toBeCloseTo(9.4868, 4);
    expect(optimum(p, 1800).tFilt).toBeCloseTo(1800, 9);
    // more-dead-time
    expect(4.0 * Math.sqrt(45 / 20)).toBeCloseTo(6.0, 12);
    // wash-opens-earlier
    expect(Math.sqrt(0.5 / 0.9)).toBeCloseTo(0.745, 3);
    // symmetry: beta = 1
    expect(rateRatio(1, 0.5)).toBeCloseTo(6 / 7, 12);
    expect(rateRatio(1, 2)).toBeCloseTo(6 / 7, 12);
    expect(rateRatio(0, 2)).toBeCloseTo(0.8, 12);
    // presses
    expect(5.0e-3 * 2700 / 6.0).toBeCloseTo(2.25, 12);
  });
});
