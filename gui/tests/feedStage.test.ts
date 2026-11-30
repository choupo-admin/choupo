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
  feed-stage (C560 slice A): the numbers on the page held to the recorded
  engine run, the page's own arithmetic held to hand calculations written IN
  this file, and the engine claims of the lesson held to the lines they cite.

  THE HAND CALCULATIONS.
    excess of a duty over the least duty:  1100 kW against 1000 kW is
        1100/1000 - 1 = 0.10, that is 10 %
    a made-up profile (stage 1 at the top), feed on stage 4, tolerance 0.005:
        x = 0.90 0.80 0.70 0.600 0.598 0.596 0.594 0.40
        below the feed stage 4: |0.598-0.600| < tol, |0.596-0.598| < tol,
        |0.594-0.596| < tol, then |0.40-0.594| is not: stages 4..7, 4 stages,
        span 0.600 - 0.594 = 0.006, side "below"; gap to a feed z = 0.55:
        |0.600 - 0.55| = 0.05
    Kirkbride carried onto the column: fraction 12/30 = 0.4 on 24 stages is
        0.4 x 24 = 9.6, rounded to stage 10
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: { series: ["#26c6da", "#ffb74d"] },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {}, margin: {} },
}));

import {
  PINCH_TOL, RECORD, SWEEP_IDS, costOfStagesOff, excessPercent, feedCurve, kirkbrideCost,
  kirkbrideFraction, kirkbrideStage, normalisedCurve, optimum, optimumFraction, pointAt,
  readProfile, sweepRecord, type FeedPoint, type SweepId,
} from "../src/case/feedStage.js";
import { systemRecord as designRecord } from "../src/case/columnDesign.js";
import {
  FEED_STAGE_LIMITS, FEED_STAGE_QUIZ, FEED_STAGE_STEPS,
} from "../src/ui/methods/feedStageLesson.js";
import { FeedStageTool } from "../src/ui/methods/FeedStageTool.js";
import { METHOD_FAMILIES, METHOD_TOOLS } from "../src/ui/methods/registry.js";

const REPO = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, REPO), "utf-8");
const near = (a: number, b: number, rel: number, what = ""): void => {
  const err = Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
  expect(err, `${what}: ${a} vs ${b}`).toBeLessThan(rel);
};

describe("the recorded run is one run of the shipped case's procedure", () => {
  it("holds the four sweeps and the engine commit that wrote them", () => {
    expect(SWEEP_IDS).toEqual(["A", "B", "C", "D"]);
    for (const id of SWEEP_IDS) expect(feedCurve(id).length, id).toBeGreaterThanOrEqual(sweepRecord(id).N - 4);
    expect(typeof RECORD.engine.treeCommit).toBe("string");
    expect(RECORD.engine.version).toBe("Choupo-dev");
  });
  for (const id of SWEEP_IDS) {
    const rec = sweepRecord(id);
    const pts = feedCurve(id);
    it(`${id}: every converged point is ON the fixed specification`, () => {
      for (const p of pts) {
        near(p.xD, rec.spec.xD, 1e-4, `${id} NF=${p.NF} x_D`);
        near(p.xB, rec.spec.xB, 1e-4, `${id} NF=${p.NF} x_B`);
      }
    });
    it(`${id}: the duty is a U: one interior minimum, falling then rising`, () => {
      const o = optimum(id);
      expect(o.NF, "interior").toBeGreaterThan(pts[0]!.NF);
      expect(o.NF, "interior").toBeLessThan(pts[pts.length - 1]!.NF);
      for (let i = 1; i < pts.length; ++i) {
        const a = pts[i - 1]!, b = pts[i]!;
        if (b.NF <= o.NF) expect(b.Qreb_kW, `falling to ${b.NF}`).toBeLessThan(a.Qreb_kW);
        else expect(b.Qreb_kW, `rising at ${b.NF}`).toBeGreaterThan(a.Qreb_kW);
      }
    });
    it(`${id}: the top of the column costs more than twice the least duty (the bottom too, on the ideal mixture)`, () => {
      expect(pts[0]!.Qreb_kW).toBeGreaterThan(2 * optimum(id).Qreb_kW);
      if (rec.system === "bt")
        expect(pts[pts.length - 1]!.Qreb_kW).toBeGreaterThan(2 * optimum(id).Qreb_kW);
    });
    it(`${id}: the shortcut record carries its limits`, () => {
      const k = rec.kirkbride;
      if (rec.system === "bt") {
        expect(k.N_gilliland, "Gilliland at the rigorous reflux is within two stages of N").toBeGreaterThan(rec.N - 2);
        expect(k.N_gilliland).toBeLessThan(rec.N + 3);
      }
      expect(k.R_min).toBeGreaterThan(0);
      expect(k.alpha).toBeGreaterThan(1);
      expect(k.atNF).toBe(optimum(id).NF);
      near(k.atR, optimum(id).R, 1e-12, "the shortcut ran at the optimum's reflux");
    });
  }
  it("sweep A records the liquid profile of every feed stage, one number per stage", () => {
    for (const p of feedCurve("A")) {
      expect(p.xLK_profile!.length, `NF=${p.NF}`).toBe(sweepRecord("A").N);
      for (const x of p.xLK_profile!) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(1); }
      for (let i = 1; i < p.xLK_profile!.length; ++i)
        expect(p.xLK_profile![i]!, "liquid light key falls down the column").toBeLessThan(p.xLK_profile![i - 1]!);
    }
  });
  it("a feed too high is pinched below it and a feed too low above it (the recorded profiles)", () => {
    const o = optimum("A").NF;
    const z = sweepRecord("A").feedLK;
    const hi = readProfile(pointAt("A", o - 5)!.xLK_profile!, o - 5, z);
    const lo = readProfile(pointAt("A", o + 5)!.xLK_profile!, o + 5, z);
    const best = readProfile(pointAt("A", o)!.xLK_profile!, o, z);
    expect(hi.side).toBe("below");
    expect(lo.side).toBe("above");
    expect(hi.pinchedStages).toBeGreaterThanOrEqual(4);
    expect(lo.pinchedStages).toBeGreaterThanOrEqual(4);
    expect(best.pinchedStages).toBeLessThan(hi.pinchedStages);
    expect(best.gap).toBeLessThan(hi.gap);
    expect(best.gap).toBeLessThan(lo.gap);
  });
  it("on the ideal mixture Kirkbride lands within two stages of the optimum, and costs under two percent", () => {
    for (const id of ["A", "B", "C"] as SweepId[]) {
      expect(Math.abs(kirkbrideStage(id)! - optimum(id).NF), id).toBeLessThanOrEqual(2);
      expect(kirkbrideCost(id)!, id).toBeLessThan(2);
    }
  });
  it("on ethanol and water Kirkbride is far from the optimum, which lies near the reboiler", () => {
    expect(Math.abs(kirkbrideStage("D")! - optimum("D").NF)).toBeGreaterThan(10);
    expect(kirkbrideCost("D")!).toBeGreaterThan(50);
    expect(optimumFraction("D")).toBeGreaterThan(0.8);
  });
  it("the optimum falls at different places in the four sweeps", () => {
    const fr = SWEEP_IDS.map((id) => optimumFraction(id));
    expect(Math.max(...fr) - Math.min(...fr)).toBeGreaterThan(0.2);
  });
});

describe("the page's own arithmetic, against hand calculations", () => {
  it("excess of a duty over the least duty: 1100 against 1000 is 10 %", () => {
    const o = optimum("A");
    const p = { ...o, Qreb_kW: o.Qreb_kW * 1.1 } as FeedPoint;
    near(excessPercent("A", p), 10, 1e-9);
    expect(excessPercent("A", o)).toBe(0);
  });
  it("the pinched block of a made-up profile: stages 4 to 7, span 0.006, gap 0.05", () => {
    const x = [0.90, 0.80, 0.70, 0.600, 0.598, 0.596, 0.594, 0.40];
    const r = readProfile(x, 4, 0.55);
    expect(PINCH_TOL).toBe(0.005);
    expect(r.pinchedStages).toBe(4);
    expect(r.side).toBe("below");
    near(r.span, 0.006, 1e-9);
    near(r.gap, 0.05, 1e-9);
    near(r.xFeedStage, 0.600, 1e-12);
    expect(readProfile(x, 2, 0.55).side).toBe("none");
  });
  it("Kirkbride's fraction carried onto the column: 12 over 30 on 24 stages is stage 10", () => {
    expect(Math.round((12 / 30) * 24)).toBe(10);
    for (const id of SWEEP_IDS) {
      const k = sweepRecord(id).kirkbride;
      near(kirkbrideFraction(id)!, k.feed_stage! / k.N_gilliland, 1e-12);
      expect(kirkbrideStage(id)).toBe(Math.round((k.feed_stage! / k.N_gilliland) * sweepRecord(id).N));
    }
  });
  it("the cost of stages off the optimum reads the neighbouring recorded points", () => {
    const o = optimum("A");
    near(costOfStagesOff("A", 1)!, (pointAt("A", o.NF + 1)!.Qreb_kW / o.Qreb_kW - 1) * 100, 1e-12);
    expect(costOfStagesOff("A", 100)).toBeNull();
    expect(costOfStagesOff("A", 1)!).toBeLessThan(1);
    expect(costOfStagesOff("A", 5)!).toBeGreaterThan(10);
  });
  it("the normalised curve has its minimum at one, at the optimum's fraction", () => {
    for (const id of SWEEP_IDS) {
      const c = normalisedCurve(id);
      const m = c.reduce((a, b) => (b.q < a.q ? b : a));
      near(m.q, 1, 1e-12);
      near(m.frac, optimumFraction(id), 1e-12);
    }
  });
  it("feedStage.ts has no physics: no logarithm, exponential, root or power", () => {
    const src = read("gui/src/case/feedStage.ts").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(src).not.toMatch(/Math\.(log|exp|sqrt|log10|pow)/);
  });
});

describe("what the rendered page prints is the recorded run's number", () => {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(FeedStageTool)));
  const text = html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
  it("opens on the first sweep and draws the four cards", () => {
    for (const n of [1, 2, 3, 4]) expect(html).toContain(`data-feed-stage-card="${n}"`);
    expect(text).toContain(sweepRecord("A").label);
  });
  it("prints every recorded reflux and duty of the first sweep, in a row of its feed stage", () => {
    for (const p of feedCurve("A")) {
      expect(text, `NF=${p.NF} R`).toContain(p.R.toFixed(4));
      expect(text, `NF=${p.NF} Q`).toContain(p.Qreb_kW.toFixed(1));
    }
  });
  it("prints the least duty and the slider's stage as recorded", () => {
    const o = optimum("A");
    expect(text).toContain(`least duty on stage ${o.NF} (R = ${o.R.toFixed(4)}, ${o.Qreb_kW.toFixed(1)} kW)`);
    const s = pointAt("A", o.NF + 5)!;
    expect(text).toContain(`feed on stage ${s.NF}: R = ${s.R.toFixed(4)}, Q_reb = ${s.Qreb_kW.toFixed(1)} kW`);
    expect(text).toContain(`${excessPercent("A", s).toFixed(1)} % above the least duty`);
  });
  it("prints the profile reading of every feed stage of the first sweep", () => {
    const z = sweepRecord("A").feedLK;
    for (const p of feedCurve("A")) {
      const r = readProfile(p.xLK_profile!, p.NF, z);
      expect(text, `NF=${p.NF}`).toContain(r.xFeedStage.toFixed(3));
    }
    const s = pointAt("A", optimum("A").NF + 5)!;
    const r = readProfile(s.xLK_profile!, s.NF, z);
    expect(text).toContain(`the liquid there holds ${r.xFeedStage.toFixed(3)} benzene`);
    expect(text).toContain(`a pinched block of ${r.pinchedStages} stages ${r.side} the feed stage`);
  });
  it("prints Kirkbride's row of every sweep: fraction, stage and the duty of feeding there", () => {
    for (const id of SWEEP_IDS) {
      const k = sweepRecord(id).kirkbride;
      expect(text).toContain(`${k.feed_stage!.toFixed(2)} / ${k.N_gilliland.toFixed(2)} = ${kirkbrideFraction(id)!.toFixed(3)}`);
      expect(text).toContain(`${kirkbrideCost(id)!.toFixed(1)} %`);
    }
  });
  it("prints the cost of one, two and five stages off the optimum for every sweep", () => {
    for (const id of SWEEP_IDS) for (const k of [-5, -2, -1, 1, 2, 5]) {
      const c = costOfStagesOff(id, k);
      if (c !== null) expect(text).toContain(`${c.toFixed(1)} %`);
    }
    expect(text).toContain(`${optimumFraction("D").toFixed(3)}`);
  });
  it("prints the column design page's own placement, read from its record", () => {
    const fr = designRecord("ew").feedFraction;
    const st = Math.round(fr * sweepRecord("D").N);
    const c = excessPercent("D", pointAt("D", st)!);
    expect(text).toContain(`places the feed at ${fr.toFixed(2)} of the column`);
    expect(text).toContain(`stage ${st}, ${c.toFixed(1)} % above the optimum`);
  });
  it("builds the page as a lesson document: lead, fixed sections, each card after its step", () => {
    expect(html).toContain("data-lesson-lead");
    for (const sec of ["question", "try", "see", "why", "check", "limits"])
      expect(html).toContain(`data-lesson-section="${sec}"`);
    const at = (t: string): number => html.indexOf(t);
    expect(at("1 · ")).toBeLessThan(at('data-feed-stage-card="1"'));
    expect(at('data-feed-stage-card="1"')).toBeLessThan(at("2 · "));
    expect(at("2 · ")).toBeLessThan(at('data-feed-stage-card="2"'));
    expect(at('data-feed-stage-card="2"')).toBeLessThan(at("3 · "));
    expect(at("3 · ")).toBeLessThan(at('data-feed-stage-card="3"'));
    expect(at('data-feed-stage-card="3"')).toBeLessThan(at("4 · "));
    expect(at("4 · ")).toBeLessThan(at('data-feed-stage-card="4"'));
  });
  it("the lead's worked number is the recorded optimum and the cost of five stages off", () => {
    const lead = html.slice(html.indexOf("data-lesson-lead"), html.indexOf("data-lesson-section"))
      .replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(lead).toContain(`on stage ${optimum("A").NF};`);
    expect(lead).toContain(`five stages too high costs ${costOfStagesOff("A", -5)!.toFixed(1)} % more steam`);
    expect(lead).toContain(`five too low ${costOfStagesOff("A", 5)!.toFixed(1)} %`);
  });
  it("names the recorded run and the command that reproduces it", () => {
    expect(text).toContain("Recorded run");
    expect(text).toContain("bin/curate/c560_feed_stage_table.py");
    expect(text).toContain("column21_design_curve_ethanol_water");
  });
});

describe("the lesson", () => {
  it("is registered, live, drawn after column-design, and declares the three origins it draws", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "feed-stage")!;
    expect(t.status).toBe("live");
    expect([...t.origins].sort()).toEqual(["engine", "page", "reference"]);
    expect(t.theory).toBe("ch:feed-stage");
    const steps = METHOD_FAMILIES.find((f) => f.id === "distillation")!.steps.map((s) => s.tool);
    expect(steps.indexOf("feed-stage")).toBe(steps.indexOf("column-design") + 1);
    expect(METHOD_FAMILIES.find((f) => f.id === "distillation")!.steps
      .find((s) => s.tool === "feed-stage")!.label).toBe("Feed");
  });
  it("has four steps, seven limits and a quiz that names its steps", () => {
    expect(FEED_STAGE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4]);
    expect(FEED_STAGE_LIMITS.length).toBe(7);
    expect(FEED_STAGE_QUIZ.length).toBe(5);
    for (const q of FEED_STAGE_QUIZ) for (const n of q.steps)
      expect(FEED_STAGE_STEPS.some((s) => s.n === n)).toBe(true);
  });
  it("links to the McCabe and shortcut pages at steps those pages have", () => {
    const m = FEED_STAGE_STEPS[1]!.leadsTo!, k = FEED_STAGE_STEPS[2]!.leadsTo!;
    expect(m.tool).toBe("mccabe");
    expect(k.tool).toBe("fug");
    expect(read("gui/src/ui/methods/mccabeLesson.ts")).toContain(m.stepTitle);
    expect(read("gui/src/ui/methods/fugLesson.ts")).toContain(k.stepTitle);
  });
  it("quotes no number of the recorded run in its prose", () => {
    const prose = [...FEED_STAGE_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...FEED_STAGE_LIMITS.map((l) => l.body)].join("\n")
      .replace(/[A-Za-z]+\.cpp:[\d-]+/g, "");
    expect(prose).not.toMatch(/\b\d+\.\d+\b/);
  });
  it("uses no dash made of hyphens in its own prose", () => {
    const prose = [...FEED_STAGE_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...FEED_STAGE_LIMITS.map((l) => l.body)].join("\n");
    expect(prose).not.toContain(" -- ");
  });
  it("holds every engine citation to the text it claims", () => {
    const all = [...FEED_STAGE_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...FEED_STAGE_LIMITS.map((l) => l.body)].join("\n");
    const cited = new Set([...all.matchAll(/([A-Za-z]+\.(?:cpp|H)):(\d+)(?:-(\d+))?/g)].map((m) => m[0]));
    const FILES: Record<string, string> = {
      "DesignSpec.cpp": "src/outerDriver/DesignSpec.cpp",
      "DistillationColumn.cpp": "src/unitOperations/distillation/DistillationColumn.cpp",
      "ShortcutColumn.cpp": "src/unitOperations/distillation/ShortcutColumn.cpp",
    };
    const CLAIMS: Record<string, string | RegExp> = {
      "DesignSpec.cpp:375": "solver::newtonND(residual, x0, opts)",
      "DistillationColumn.cpp:725-726": /kpis\["x_D_LK"\]\s*= xD\[lk\];\s*kpis\["x_B_HK"\]\s*= xB\[1 - lk\];/,
      "DistillationColumn.cpp:7262": "kpis_[\"Q_reboiler_kW\"]  = decant && decSpec.hasReturnT ? dH - Q_cond - Q_refluxHeater : dH - Q_cond;",
      "ShortcutColumn.cpp:306": "Gilliland (Molokanov)",
      "ShortcutColumn.cpp:313": "N_R/N_S = [ (z_HK/z_LK)",
      "ShortcutColumn.cpp:328": "std::pow(std::max(inside, 1.0e-12), 0.206)",
    };
    for (const c of cited) expect(CLAIMS[c], `uncovered citation ${c}`).toBeDefined();
    for (const [c, want] of Object.entries(CLAIMS)) {
      expect(cited.has(c), `claim ${c} is no longer cited`).toBe(true);
      const [file, lines] = c.split(":") as [string, string];
      const src = read(FILES[file]!).split("\n");
      const [a, b] = lines.split("-").map(Number);
      const text = b === undefined ? (src[a! - 1] ?? "") : src.slice(a! - 1, b).join("\n");
      if (typeof want === "string") expect(text, c).toContain(want);
      else expect(text, c).toMatch(want);
    }
  });
  it("the Kirkbride exponent the formula shows is the one the engine line holds", () => {
    expect(String(FEED_STAGE_STEPS[2]!.formula)).toContain("0.206");
    expect(read("src/unitOperations/distillation/ShortcutColumn.cpp")).toContain("0.206");
  });
  it("the case the page names exists with its designSpec and its two targets", () => {
    const d = "tutorials/steady/distillation/column21_design_curve_ethanol_water/";
    const outer = read(d + "system/outerDict");
    expect(outer).toContain("type         designSpec;");
    expect(outer).toContain("column.x_D_LK");
    expect(outer).toContain("column.x_B_HK");
    expect(read(d + "system/flowsheetDict")).toContain("model       simultaneous;");
  });
});
