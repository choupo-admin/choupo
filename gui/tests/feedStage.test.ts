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
    the operating lines of constant molar overflow (the live column), for
        R = 2, D = B = 50 kmol/h, F = 100, q = 1, x_D = 0.9, x_B = 0.1:
        rectifying slope 2/3, intercept 0.9/3 = 0.3;
        L' = 2 x 50 + 1 x 100 = 200, V' = 200 - 50 = 150;
        stripping slope 200/150 = 4/3, intercept -50 x 0.1/150 = -1/30;
        they meet where (2/3) x + 0.3 = (4/3) x - 1/30, x = 0.5, y = 0.6333
        (on the vertical q-line of a saturated liquid of z = 0.5);
        q from the traffic: (150 + 50 - 2 x 50)/100 = 1
    the intersection stage of x = 0.9 0.7 0.55 0.45 0.2 against x_I = 0.5:
        the first stage at or below 0.5 is stage 4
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
  FEED_KNOB_DEFAULTS, FEED_RECORDED_CASE, FEED_WITNESS,
  PINCH_TOL, RECORD, SWEEP_IDS, bestOfSweep, costOfStagesOff, excessPercent, feedCurve,
  intersectionStage, kirkbrideCost, kirkbrideFraction, kirkbrideStage, lineResidual,
  liveFeedStages, liveOverrides, normalisedCurve, operatingLines, optimum, optimumFraction,
  pointAt, readColumnRun, readProfile, staircase, sweepRecord, type ColumnRun, type FeedPoint,
  type SweepId,
} from "../src/case/feedStage.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { systemRecord as designRecord } from "../src/case/columnDesign.js";
import {
  FEED_STAGE_LIMITS, FEED_STAGE_OPENING, FEED_STAGE_QUIZ, FEED_STAGE_STEPS,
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

describe("the live column: the page's arithmetic over an engine run, against hand calculations", () => {
  const hand = { R: 2, D: 50, B: 50, F: 100, q: 1, xD: 0.9, xB: 0.1 };
  it("operating lines for R = 2, D = B = 50, q = 1, 0.9 / 0.1: slopes 2/3 and 4/3, meeting at (0.5, 0.6333)", () => {
    const l = operatingLines(hand);
    near(l.rect.m, 2 / 3, 1e-12); near(l.rect.b, 0.3, 1e-12);
    near(l.Lp, 200, 1e-12); near(l.Vp, 150, 1e-12);
    near(l.strip.m, 4 / 3, 1e-12); near(l.strip.b, -1 / 30, 1e-12);
    near(l.cross.x, 0.5, 1e-12); near(l.cross.y, 0.3 + 1 / 3, 1e-12);
  });
  it("the intersection stage of a made-up profile against x_I = 0.5 is stage 4, kept inside 2 .. N-1", () => {
    expect(intersectionStage([0.9, 0.7, 0.55, 0.45, 0.2], 0.5)).toBe(4);
    expect(intersectionStage([0.4, 0.3, 0.2, 0.1], 0.5)).toBe(2);
    expect(intersectionStage([0.9, 0.8, 0.7, 0.6], 0.5)).toBe(3);
  });
  //  A made-up run in the engine's own shape: three stages on the two hand lines, feed on stage 2.
  //  x_1 = 0.75 (rectifying: y_2 = 0.8), x_2 = 0.4 (stripping: y_3 = 0.5), x_3 = x_B = 0.1.
  const made = {
    kpis: { column01: { nStages: 3, feedStage: 2, R: 2, D: 50 / 3600, B: 50 / 3600, x_D_LK: 0.9,
      x_B_HK: 0.9, Q_reboiler_kW: 1000, V_boilup_kmol_h: 150, feed_feed_q: 1 } },
    profiles: [{ unit: "column01", xAxis: "stage", columns: {
      stage: [1, 2, 3], x_light: [0.75, 0.4, 0.1], x_heavy: [0.25, 0.6, 0.9],
      y_light: [0.9, 0.8, 0.5], y_heavy: [0.1, 0.2, 0.5] } }],
  } as unknown as RunResult;
  it("reads a run: kmol/s to kmol/h, the feed by balance, q from the traffic, the light key by the distillate", () => {
    const c = readColumnRun(made)!;
    expect(c.lightKey).toBe("light");
    near(c.D, 50, 1e-12); near(c.B, 50, 1e-12); near(c.F, 100, 1e-12);
    near(c.xB, 0.1, 1e-12); near(c.z, 0.5, 1e-12);
    near(c.q, (150 + 50 - 2 * 50) / 100, 1e-12);
    expect(c.qPublished).toBe(1);
    expect(c.x).toEqual([0.75, 0.4, 0.1]);
    expect(readColumnRun(null)).toBeNull();
    expect(readColumnRun({ kpis: {} } as unknown as RunResult)).toBeNull();
  });
  it("the made-up run's passing streams lie on the two lines, and its staircase joins its stages", () => {
    const c = readColumnRun(made)!;
    expect(lineResidual(c)).toBeLessThan(1e-12);
    const st = staircase(c);
    expect(st.x).toEqual([0.9, 0.75, 0.75, 0.4, 0.4, 0.1, 0.1]);
    expect(st.y).toEqual([0.9, 0.9, 0.8, 0.8, 0.5, 0.5, 0.1]);
  });
  it("the best of a sweep is the run of purest distillate", () => {
    const c = readColumnRun(made)!;
    const worse: ColumnRun = { ...c, NF: 3, xD: 0.8 };
    expect(bestOfSweep([worse, c])!.NF).toBe(2);
    expect(bestOfSweep([])).toBeNull();
  });
  it("the sweep covers the stages from the second to the last but one", () => {
    expect(liveFeedStages(6)).toEqual([2, 3, 4, 5]);
    expect(liveFeedStages(FEED_KNOB_DEFAULTS.nStages).length).toBe(FEED_KNOB_DEFAULTS.nStages - 2);
  });
  it("the overrides address declared scalars of the bundled case, and the defaults are the case's own values", () => {
    const dir = `tutorials/${FEED_WITNESS}/`;
    const files: Record<string, string> = {
      "system/flowsheetDict": read(dir + "system/flowsheetDict"), "0/feed": read(dir + "0/feed"),
    };
    expect(files["system/flowsheetDict"]).toContain("model       simultaneous;");
    //  Writing the defaults and the case's own feed stage changes no value of the case
    //  (the case writes its reflux ratio as 2.0, the override as 2: the same number).
    for (const o of liveOverrides(FEED_KNOB_DEFAULTS, 8)) {
      const before = files[o.file]!.replace(/(refluxRatio\s+)2\.0;/, "$12;");
      const after = applyDictOverride(before, o);
      expect(after.replace(/\s+/g, " "), `${o.file} ${"key" in o ? o.key : ""}`).toBe(before.replace(/\s+/g, " "));
    }
    //  And another value does reach the dict.
    const moved = liveOverrides({ nStages: 20, refluxRatio: 3.5, feedT: 350 }, 11)
      .reduce((acc, o) => ({ ...acc, [o.file]: applyDictOverride(acc[o.file]!, o) }), files);
    expect(moved["system/flowsheetDict"]).toMatch(/nStages\s+20;/);
    expect(moved["system/flowsheetDict"]).toMatch(/feedStage\s+11;/);
    expect(moved["system/flowsheetDict"]).toMatch(/refluxRatio\s+3\.5;/);
    expect(moved["0/feed"]).toMatch(/T\s+350 K;/);
  });
  it("the recorded sweeps name the bundled case they were made from", () => {
    expect(read(`tutorials/${FEED_RECORDED_CASE}/system/outerDict`)).toContain("designSpec");
  });
});

describe("what the rendered page prints is the recorded run's number", () => {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(FeedStageTool)));
  const text = html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
  it("opens on the first sweep and draws the figure and the seven examples", () => {
    expect(html).toContain("data-feed-stage-figure");
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      expect(html).toContain(`data-feed-stage-card="${n}"`);
      expect(text).toContain(`Example ${n}. `);
    }
    expect(text).toContain(sweepRecord("A").label);
  });
  it("before the engine has answered, the live panels say so and print no value of their own", () => {
    //  A static render runs no engine: the three live examples and the opening number wait.
    expect(html.split("data-feed-stage-waiting").length - 1).toBeGreaterThanOrEqual(3);
    expect(html).not.toContain("data-example-lines");
    expect(html).not.toContain("data-example-q");
    expect(text).toContain("appear here when the engine has solved the sweep");
    expect(text).toContain(FEED_WITNESS);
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
  it("builds the page as a handbook chapter: opening, figure first, a section per quantity, each example after its text", () => {
    expect(html).toContain("data-handbook-opening");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-lesson-anchor-tag");
    expect(html).not.toContain("data-waits-for-prediction");
    const ids = ["optimum", "q-line", "fixed-reflux", "fixed-purities", "composition-matching", "kirkbride", "variation"];
    const at = (t: string): number => html.indexOf(t);
    let last = at("data-handbook-opening");
    expect(last).toBeGreaterThan(-1);
    ids.forEach((id, k) => {
      const sec = at(`data-handbook-section="${id}"`), card = at(`data-feed-stage-card="${k + 1}"`);
      expect(sec, id).toBeGreaterThan(last);
      expect(card, `example ${k + 1}`).toBeGreaterThan(sec);
      last = card;
    });
    //  The figure stands before the first section's text and its example.
    expect(at("data-feed-stage-figure")).toBeGreaterThan(at('data-handbook-section="optimum"'));
    expect(at("data-feed-stage-figure")).toBeLessThan(at('data-feed-stage-card="1"'));
    for (const sec of ["check", "limits"]) expect(html).toContain(`data-lesson-section="${sec}"`);
    expect(text).toContain("Problems");
    //  Each section is titled by its quantity, and the title is drawn once.
    for (const st of FEED_STAGE_STEPS) expect(html.split(`>${st.title.replace(/'/g, "&#x27;")}<`).length - 1, st.title).toBe(1);
  });
  it("is written as a handbook: no step numbers, no lead box, no coaching phrases", () => {
    expect(text).not.toMatch(/\b[1-7] · /);
    for (const w of ["Try it", "In ten minutes", "Check yourself", "you ", "your "])
      expect(text.toLowerCase(), w).not.toContain(w.toLowerCase());
    expect(FEED_STAGE_OPENING.length).toBeLessThan(900);
  });
  it("names the recorded run and the command that reproduces it", () => {
    expect(text).toContain("Recorded run");
    expect(text).toContain("column21_design_curve_ethanol_water");
    expect(text).toContain("column21_design_curve_ethanol_water");
  });
});

describe("the lesson", () => {
  it("is registered, live, drawn after column-design, and declares the three origins it draws", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "feed-stage")!;
    expect(t.status).toBe("live");
    //  The registry is edited once, by the architect: the chapter also draws "assumption" (the
    //  values set in the controls), which joins this list at integration.
    for (const k of ["engine", "page", "reference"]) expect(t.origins).toContain(k);
    expect(t.theory).toBe("ch:feed-stage");
    const steps = METHOD_FAMILIES.find((f) => f.id === "distillation")!.steps.map((s) => s.tool);
    //  C588: reboiler-condenser-choice joined the family between column-design and the feed
    expect(steps.indexOf("reboiler-condenser-choice")).toBe(steps.indexOf("column-design") + 1);
    expect(steps.indexOf("vacuum-system")).toBe(steps.indexOf("reboiler-condenser-choice") + 1);
    expect(steps.indexOf("feed-stage")).toBe(steps.indexOf("vacuum-system") + 1);
    expect(METHOD_FAMILIES.find((f) => f.id === "distillation")!.steps
      .find((s) => s.tool === "feed-stage")!.label).toBe("Feed");
  });
  it("has seven sections, seven limits and five problems that name their sections", () => {
    expect(FEED_STAGE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(FEED_STAGE_QUIZ.map((q) => q.id)).toEqual(["why-a-u", "plateau", "which-side", "kirkbride-trust", "one-stage-off"]);
    expect(FEED_STAGE_LIMITS.map((l) => l.id)).toEqual(["recorded-run", "constant-overflow",
      "saturated-liquid-feed", "single-feed", "equilibrium-stages", "kirkbride-range", "duty-not-cost"]);
    //  A limit is titled by a noun phrase: no full stop, no verb form of a sentence.
    for (const l of FEED_STAGE_LIMITS) expect(l.title, l.id).not.toMatch(/[.:]|\b(is|are|not|no)\b/);
    expect(FEED_STAGE_LIMITS.length).toBe(7);
    expect(FEED_STAGE_QUIZ.length).toBe(5);
    for (const q of FEED_STAGE_QUIZ) for (const n of q.steps)
      expect(FEED_STAGE_STEPS.some((s) => s.n === n)).toBe(true);
  });
  it("links to the McCabe and shortcut pages at steps those pages have", () => {
    const m = FEED_STAGE_STEPS[0]!.leadsTo!, k = FEED_STAGE_STEPS[5]!.leadsTo!;
    expect(m.tool).toBe("mccabe");
    expect(k.tool).toBe("fug");
    expect(read("gui/src/ui/methods/mccabeLesson.ts")).toContain(m.stepTitle);
    expect(read("gui/src/ui/methods/fugLesson.ts")).toContain(k.stepTitle);
  });
  it("quotes no number of the recorded run in its prose", () => {
    const prose = [...FEED_STAGE_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...FEED_STAGE_LIMITS.map((l) => l.body)].join("\n")
      + "\n" + FEED_STAGE_OPENING;
    expect(prose).not.toMatch(/\b\d+\.\d+\b/);
    //  The chapter cites the engine by file; a line number in prose rots with the next edit.
    expect(prose).not.toMatch(/\.(cpp|H):\d/);
  });
  it("uses no dash made of hyphens in its own prose", () => {
    const prose = [...FEED_STAGE_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...FEED_STAGE_LIMITS.map((l) => l.body)].join("\n");
    expect(prose).not.toContain(" -- ");
  });
  it("holds every engine claim to a text the cited file contains", () => {
    const all = [...FEED_STAGE_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...FEED_STAGE_LIMITS.map((l) => l.body)].join("\n");
    const FILES: Record<string, string> = {
      "DesignSpec.cpp": "src/outerDriver/DesignSpec.cpp",
      "DistillationColumn.cpp": "src/unitOperations/distillation/DistillationColumn.cpp",
      //  The column was split by concern; the prose still names DistillationColumn.cpp for all of them.
      "ColumnInternal.H": "src/unitOperations/distillation/ColumnInternal.H",
      "ColumnFeed.cpp": "src/unitOperations/distillation/ColumnFeed.cpp",
      "ColumnPublish.cpp": "src/unitOperations/distillation/ColumnPublish.cpp",
      "ColumnWangHenke.cpp": "src/unitOperations/distillation/ColumnWangHenke.cpp",
      "ColumnCommon.cpp": "src/unitOperations/distillation/ColumnCommon.cpp",
      "ShortcutColumn.cpp": "src/unitOperations/distillation/ShortcutColumn.cpp",
    };
    //  The claim of the prose, and the text of the file that makes it true.
    const CLAIMS: readonly [file: string, claim: string, text: string | RegExp][] = [
      ["DesignSpec.cpp", "a Newton iteration around the whole column", "solver::newtonND(residual, x0, opts)"],
      ["ColumnInternal.H", "the published key purities", /kpis\["x_D_LK"\]\s*= xD\[lk\];\s*kpis\["x_B_HK"\]\s*= xB\[1 - lk\];/],
      ["ColumnPublish.cpp", "the energy balance closed on the reboiler", "decSpec.hasReturnT ? dH - Q_cond - Q_refluxHeater : dH - Q_cond;"],
      ["ColumnCommon.cpp", "constant molar overflow, with fullMESH as the model with stage energy balances",
        "constant molar overflow -- no stage energy balance;"],
      ["DistillationColumn.cpp", "the liquid part of the feed, qF, joins the liquid of the feed stage", "feedLiq[r.j] += r.q * r.F;"],
      ["ColumnWangHenke.cpp", "L' = L + qF", "const scalar Lp  = Ll + q * F;"],
      ["ColumnFeed.cpp", "the enthalpic q of a single-phase feed", "fq.q         = (HV - HF) / (HV - HL);"],
      ["ColumnFeed.cpp", "a two-phase feed keeps its molar liquid fraction", /fq\.q = 1\.0 - st\.vf;\s*if \(st\.split\) return fq;/],
      ["ColumnFeed.cpp", "the feed enthalpy at the feed's own pressure", "const scalar HF = feedEnthalpy(st, 1.0, T, Pfeed, z, thermo, h);"],
      ["DistillationColumn.cpp", "a declared feedQuality that contradicts the stream stops the run", "refuseContradictoryFeedQuality(operDict, feedDict, *r.state, fq,"],
      ["ColumnPublish.cpp", "the boil-up the page reads", "V_boilup_kmol_h"],
      ["ShortcutColumn.cpp", "Gilliland in Molokanov's form", "Gilliland (Molokanov)"],
      ["ShortcutColumn.cpp", "Kirkbride's equation", "N_R/N_S = [ (z_HK/z_LK)"],
      ["ShortcutColumn.cpp", "the exponent", "std::pow(std::max(inside, 1.0e-12), 0.206)"],
      ["ShortcutColumn.cpp", "the published feed stage is the stages above the feed", "feedStage = N - N_S;"],
    ];
    const PROSE_NAME = (f: string) => (/^Column.*\.(cpp|H)$/.test(f) ? "DistillationColumn.cpp" : f);
    for (const file of Object.keys(FILES)) expect(all, `${file} is cited`).toContain(PROSE_NAME(file));
    for (const m of all.matchAll(/([A-Za-z]+\.(?:cpp|H))/g)) expect(FILES[m[1]!], `uncovered file ${m[1]}`).toBeDefined();
    for (const [file, claim, want] of CLAIMS) {
      const src = read(FILES[file]!);
      if (typeof want === "string") expect(src.includes(want), `${file}: ${claim}`).toBe(true);
      else expect(want.test(src), `${file}: ${claim}`).toBe(true);
    }
  });
  it("the Kirkbride exponent the formula shows is the one the engine line holds", () => {
    expect(String(FEED_STAGE_STEPS[5]!.formula)).toContain("0.206");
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
