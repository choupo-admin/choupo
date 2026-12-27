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
  networksInThermodynamics.test.ts -- the chapter `networks-in-thermodynamics`
  (BACKLOG C1075).

  THE DEFECTS THIS WOULD CATCH: a hand example whose printed numbers are not
  what a pocket calculator gives; a word of the text (which layer the
  predicted pair misses, which pair holds the boiling points and which the
  layers, that five numbers hold both) that a new recording contradicts; a
  score the recorder wrote that the page recomputes differently; a word of
  machine learning the reader was promised not to meet; the name of a data
  collection; a figure of a paper printed without its page; a figure drawn
  from something else than the rows.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/networksInThermodynamicsFacts.js";
import { CeilingFigure, ChainMap, ConsistencyFigure, FirstPictureFigure, HingesFigure, MAP_BOXES, MixingFigure, MoleculeFigure, MoreHingesFigure, TrainingFigure, VerdictFigure } from "../src/ui/methods/NetworksInThermodynamicsFigures.js";
import { BACK_TO_DECANTER, NETWORKS_LIMITS, NETWORKS_OPENING, NETWORKS_QUIZ, NETWORKS_STEPS } from "../src/ui/methods/networksInThermodynamicsLesson.js";
import { NetworksInThermodynamicsTool } from "../src/ui/methods/NetworksInThermodynamicsTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const step = (n: number): string => { const s = NETWORKS_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const page = html(createElement(NetworksInThermodynamicsTool));
const prose = [NETWORKS_OPENING, ...NETWORKS_STEPS.map((s) => `${s.title} ${s.body} ${s.note ?? ""} ${s.leadsTo?.body ?? ""}`), ...Object.values(BACK_TO_DECANTER), ...NETWORKS_LIMITS.map((l) => `${l.title} ${l.body}`), ...NETWORKS_QUIZ.map((q) => `${q.q} ${q.options.join(" ")} ${q.feedback} ${q.hint ?? ""}`)].join(" ");
const text = page.replace(/<[^>]+>/g, " ");
const PAIRS: readonly F.PairId[] = ["A", "B", "C", "record"];

describe("the hand examples, as a pocket calculator gives them", () => {
  it("Example 5: two hinges give 0.5, 0.5, 0.7, 0.9, 0.8, 0.7", () => {
    expect(F.HINGE_POINTS.map((p) => Number(p.y.toFixed(10)))).toEqual([0.5, 0.5, 0.7, 0.9, 0.8, 0.7]);
    expect(F.hinge(0.1, 0.2)).toBe(0); expect(F.hinge(0.8, 0.2)).toBeCloseTo(0.6, 12);
  });
  it("Example 6: 0.8232 and 0.0792, slopes -1.568 and +0.672, Gibbs-Duhem sum zero", () => {
    const e = F.EX6;
    expect(e.N).toBeCloseTo(1.44, 12); expect(e.ln1).toBeCloseTo(0.8232, 10); expect(e.ln2).toBeCloseTo(0.0792, 10);
    expect(e.slope1).toBeCloseTo(-1.568, 10); expect(e.slope2).toBeCloseTo(0.672, 10); expect(Math.abs(e.duhem)).toBeLessThan(1e-12);
    expect(F.MINI.x1 * e.ln1 + (1 - F.MINI.x1) * e.ln2).toBeCloseTo(F.gEform(F.MINI.x1, F.MINI.a, F.MINI.b), 12);
    expect(F.gEform(F.MINI.x1, F.MINI.a, F.MINI.b)).toBeCloseTo(0.3024, 10);
  });
  it("Example 6: the slopes are the slopes, by a finite difference", () => {
    const h = 1e-6, a = F.fromGE(0.3 + h, 1.2, 0.8), b = F.fromGE(0.3 - h, 1.2, 0.8);
    expect((a.ln1 - b.ln1) / (2 * h)).toBeCloseTo(F.EX6.slope1, 6); expect((a.ln2 - b.ln2) / (2 * h)).toBeCloseTo(F.EX6.slope2, 6);
  });
  it("the Gibbs-Duhem sum is zero for any straight line N, at any composition", () => {
    for (const [a, b] of [[1.2, 0.8], [2.0, -0.5], [-0.7, 3.1], [0, 0]] as const) for (const x of [0.05, 0.3, 0.6, 0.95]) expect(Math.abs(F.fromGE(x, a, b).duhem)).toBeLessThan(1e-12);
  });
  it("the direct form of Example 6 is p 1.2, q 1.6, r 0.4, s 1.6 and gives the same two logarithms", () => {
    const d = F.DIRECT_BASE;
    expect([d.p, d.q, d.r, d.s].map((v) => Number(v.toFixed(10)))).toEqual([1.2, 1.6, 0.4, 1.6]);
    for (const x of [0.1, 0.3, 0.7]) { expect(F.directLn1(x, d)).toBeCloseTo(F.fromGE(x, 1.2, 0.8).ln1, 12); expect(F.directLn2(x, d)).toBeCloseTo(F.fromGE(x, 1.2, 0.8).ln2, 12); }
  });
  it("the area p/3 + q/12 - r/3 - s/4: zero inside, +0.150 at s = 1.0 and -0.150 at s = 2.2, and the sum over strips agrees", () => {
    expect(Math.abs(F.area(F.DIRECT_BASE))).toBeLessThan(1e-12);
    expect(F.area(F.sliderModels(1.0).direct)).toBeCloseTo(0.15, 10); expect(F.area(F.sliderModels(2.2).direct)).toBeCloseTo(-0.15, 10);
    for (let s = F.S_KNOB.min; s <= F.S_KNOB.max + 1e-9; s += F.S_KNOB.step) {
      const m = F.sliderModels(s);
      expect(Math.abs(F.area(m.inside))).toBeLessThan(1e-12); expect(F.area(m.direct)).toBeCloseTo((1.6 - s) / 4, 10);
      expect(F.areaBySum(m.direct)).toBeCloseTo(F.area(m.direct), 5); expect(F.areaBySum(m.inside)).toBeCloseTo(0, 5);
    }
  });
  it("the direct form contradicts itself exactly where its area is not zero", () => {
    const off = F.sliderModels(1.0).direct, on = F.sliderModels(1.6).direct;
    expect(Math.abs(F.ln1Back(0.3, off) - F.directLn1(0.3, off))).toBeGreaterThan(0.01);
    expect(Math.abs(F.ln1Back(0.3, on) - F.directLn1(0.3, on))).toBeLessThan(1e-6);
    expect(Math.abs(F.ln1Back(0.3, F.sliderModels(1.0).inside) - F.directLn1(0.3, F.sliderModels(1.0).inside))).toBeLessThan(1e-6);
  });
  it("Example 7: 1.0 to 1.2156, loss 0.0121 to 0.000019", () => {
    const [s0, s1, s2] = F.TRAIN_PATH;
    expect(s0!.model).toBeCloseTo(0.49, 12); expect(s0!.error).toBeCloseTo(-0.11, 12); expect(s0!.loss).toBeCloseTo(0.0121, 12);
    expect(F.TRAIN_LINKS.g).toBeCloseTo(0.21, 12); expect(F.TRAIN_LINKS.tangent).toBeCloseTo(0.28, 12); expect(F.TRAIN_SLOPE).toBeCloseTo(0.49, 12);
    expect(s0!.gradient).toBeCloseTo(-0.1078, 10); expect(s1!.a).toBeCloseTo(1.2156, 10);
    expect(s1!.model).toBeCloseTo(0.595644, 6); expect(s1!.loss.toFixed(6)).toBe("0.000019"); expect(F.TRAIN_BEST).toBeCloseTo(1.2245, 4);
    expect(s2!.a.toFixed(4)).toBe("1.2241"); expect(s2!.model.toFixed(4)).toBe("0.5998");
  });
  it("Problem 3: a step of 5 jumps over the bottom and lands higher", () => {
    const far = F.TRAIN_TOO_FAR;
    expect(far.a).toBeCloseTo(1.539, 10); expect(far.error).toBeGreaterThan(0.15); expect(far.loss).toBeGreaterThan(F.TRAIN_PATH[0]!.loss); expect(far.a).toBeGreaterThan(F.TRAIN_BEST);
  });
  it("Example 8: one round gives 5, 3.5, 1, 1, 0, 3 and a sum of 13.5", () => {
    expect([...F.GRAPH_START]).toEqual([3, 2, 0, 0, 0, 3]); expect(F.GRAPH_ONE).toEqual([5, 3.5, 1, 1, 0, 3]); expect(F.sum(F.GRAPH_ONE)).toBe(13.5); expect(F.sum(F.GRAPH_START)).toBe(8);
    expect(F.GRAPH_TWO.map((v) => Number(v.toFixed(3)))).toEqual([8.5, 6.5, 3.25, 2.333, 1, 4]);
    expect(F.GRAPH.atoms.map((a) => a.el).join("")).toBe("CCOCOC"); expect(F.GRAPH.bonds.length).toBe(5);
  });
  it("Problem 2: 0.224 and 0.684, slopes -1.28 and 1.92, sum zero", () => {
    const p = F.fromGE(0.6, 2.0, -0.5);
    expect(p.ln1).toBeCloseTo(0.224, 10); expect(p.ln2).toBeCloseTo(0.684, 10); expect(p.slope1).toBeCloseTo(-1.28, 10); expect(p.slope2).toBeCloseTo(1.92, 10); expect(Math.abs(p.duhem)).toBeLessThan(1e-12);
  });
  it("Example 6 does not give the answers of Problem 2 away", () => {
    const card = page.slice(page.indexOf('data-card="inside"'), page.indexOf('data-card="training"'));
    expect(card.length).toBeGreaterThan(1000); expect(card).not.toMatch(/0\.224|0\.684|P2/);
  });
  it("the last problem: 1.125 and 0.125, curvature 1.333 at the feed and 0 in the middle, and N = 2 is the limit", () => {
    const p = F.fromGE(F.LAST.x1, F.LAST.N, 0);
    expect(p.ln1).toBeCloseTo(1.125, 12); expect(p.ln2).toBeCloseTo(0.125, 12); expect(F.curvature(0.25, 2)).toBeCloseTo(4 / 3, 12); expect(F.curvature(0.5, 2)).toBe(0);
    for (let x = 0.02; x < 0.99; x += 0.02) { expect(F.curvature(x, 1.99)).toBeGreaterThan(0); if (Math.abs(x - 0.5) > 1e-6) expect(F.curvature(x, 2)).toBeGreaterThan(0); }
    expect(F.curvature(0.5, 2.01)).toBeLessThan(0); expect(F.layerOf(2)).toBeNull(); expect(F.layerOf(1.6)).toBeNull();
    const h = 1e-4, second = (F.mixing(0.3 + h, 2.6) - 2 * F.mixing(0.3, 2.6) + F.mixing(0.3 - h, 2.6)) / (h * h); expect(second).toBeCloseTo(F.curvature(0.3, 2.6), 4);
  });
  it("the last problem: above 2 the two layers have equal activities, and the tolerance leaves both answers open", () => {
    for (const N of [2.05, F.LAST_RANGE.high, 2.6]) {
      const x = F.layerOf(N)!, a = F.fromGE(x, N, 0), b = F.fromGE(1 - x, N, 0);
      expect(x).toBeLessThan(0.5); expect(Math.log(x) + a.ln1).toBeCloseTo(Math.log(1 - x) + b.ln1, 9); expect(F.mixing(x, N)).toBeLessThan(F.mixing(0.5, N));
    }
    expect(F.LAST_RANGE.low.toFixed(2)).toBe("1.86"); expect(F.LAST_RANGE.high.toFixed(2)).toBe("2.14"); expect(F.LAST.x1).toBeLessThan(F.layerOf(F.LAST_RANGE.high)!);
    expect(text).toMatch(/lies outside them and is still one liquid/);
  });
  it("section 2: a small error reads the same as a logarithm and as a percentage, a large one does not", () => {
    expect(F.LN_ERROR_298.toFixed(2)).toBe("0.37"); expect(100 * (Math.exp(F.LN_ERROR_298) - 1)).toBeCloseTo(F.at298(F.PAIR_ROWS.water).error, 9);
    expect(step(2)).toContain("0.07 is 7 %"); expect(step(2)).toContain("0.37 in the logarithm, and that is +45 %");
  });
  it("more hinges, a smaller gap: about a quarter each time the count doubles", () => {
    const gaps = F.HINGE_COUNTS.map((n) => F.hingeFit(F.CURVE, n).gap);
    expect(gaps[1]! / gaps[0]!).toBeLessThan(0.35); expect(gaps[2]! / gaps[1]!).toBeLessThan(0.35); expect(gaps[2]! / gaps[1]!).toBeGreaterThan(0.2);
    for (const n of F.HINGE_COUNTS) { const fit = F.hingeFit(F.CURVE, n); for (const k of fit.knots) expect(fit.at(k.x)).toBeCloseTo(k.y, 10); }
  });
});

describe("ethyl acetate and water: what the words say of the runs", () => {
  const w = F.score(F.PAIR_ROWS.water), e = F.score(F.PAIR_ROWS.ester);
  it("the finding: 10.71 against 7.4 at 298.15 K, too much at every temperature, outside the tolerance", () => {
    const r = F.at298(F.PAIR_ROWS.water);
    expect(r.run.toFixed(2)).toBe("10.71"); expect(r.measured).toBe(7.4); expect(r.u).toBe(0.3); expect(Math.round(r.error)).toBe(45);
    for (const q of F.PAIR_ROWS.water) expect(q.error).toBeGreaterThan(25);
    expect(Math.round(w.lowest)).toBe(27); expect(Math.round(w.highest)).toBe(74); expect(F.meets(w)).toBe(false);
  });
  it("the other numbers pass: ester layer, boiling temperature and boiling pressure", () => {
    expect(F.meets(e)).toBe(true); expect(e.max).toBeLessThan(25);
    const b = F.boilErrors(F.ESTER.boil.tThree); expect(Math.abs(b[1])).toBeLessThan(0.3); expect(b[0]).toBeGreaterThan(0);
    expect(Math.abs(F.pressureError(F.ESTER.boil.pOrg))).toBeLessThan(0.005);
  });
  it("section 1: the line stays in the light band for the ester layer and in the dark one up to 323 K; the water layer touches the light band only at 273 K", () => {
    for (const q of F.PAIR_ROWS.ester) { expect(Math.abs(q.error)).toBeLessThan(30); if (q.T < 324) expect(Math.abs(q.error)).toBeLessThan(15); }
    expect(Math.abs(F.PAIR_ROWS.ester.find((q) => Math.round(q.T) === 333)!.error)).toBeGreaterThan(15);
    expect(F.PAIR_ROWS.water[0]!.error).toBeLessThan(30); for (const q of F.PAIR_ROWS.water.slice(1)) expect(q.error).toBeGreaterThan(30);
  });
  it("the two layers of every run boil at one pressure, and the hand sum is the run's", () => {
    for (const b of [F.ESTER.boil, F.ESTER.unifac.boil, F.ESTER.dortmund.boil]) expect(Math.abs(b.pOrg / b.pAq - 1)).toBeLessThan(2e-4);
    expect(Math.abs(F.HAND_PRESSURE.sum / F.ESTER.boil.pOrg - 1)).toBeLessThan(1e-4);
  });
  it("the ideal pair: one liquid, and a boiling temperature more than 9 K off", () => {
    expect(F.ESTER.ideal.liquids).toBe(1); expect(F.ESTER.ideal.tBoil - F.BOIL_MEASURED[0]!.T).toBeGreaterThan(9); expect(F.ESTER.stopped.exit).toBe(1); expect(F.ESTER.stopped.paths).toBe(4);
    expect(F.ESTER.stopped.words).toMatch(/refused/); expect(F.ESTER.announce).toMatch(/NOT reviewed/);
  });
  it("the default without a pair: a prediction from the engine's table, by original UNIFAC, not verified on the ruler", () => {
    const d = F.PREDICTED;
    expect(d.says).toMatch(/^NO measured or fitted record exists, so this is a PREDICTION/); expect(d.table).toBe("data/standards/parameters/UNIQUAC-predicted.dat");
    expect(d.method).toMatch(/^UNIFAC \(original/); expect(d.method).toMatch(/converted to UNIQUAC/); expect(d.source).toMatch(/1975/); expect(d.source).toMatch(/1991/);
    expect(d.level).toBe("not verified"); expect(d.warning).toMatch(/^WARNING \(PredictionRuler-v1, not verified\)/);
  });
  it("section 9: the default does better than the typed pair on the water layer and worse on the ester layer, inside the tolerance on neither", () => {
    const pw = F.score(F.PREDICTED_ROWS.water), pe = F.score(F.PREDICTED_ROWS.ester), tw = F.score(F.PAIR_ROWS.water), te = F.score(F.PAIR_ROWS.ester);
    expect(pw.mean).toBeLessThan(tw.mean); expect(pw.max).toBeLessThan(tw.max); expect(Math.abs(F.at298(F.PREDICTED_ROWS.water).error)).toBeLessThan(Math.abs(F.at298(F.PAIR_ROWS.water).error));
    expect(pe.mean).toBeGreaterThan(te.mean); expect(pe.max).toBeGreaterThan(te.max); expect(F.meets(pw)).toBe(false); expect(F.meets(pe)).toBe(false);
    const b = F.boilErrors(F.PREDICTED.boil.tThree); expect(b[0]).toBeGreaterThan(0); expect(b[1]).toBeGreaterThan(0); expect(Math.abs(F.PREDICTED.boil.pOrg / F.PREDICTED.boil.pAq - 1)).toBeLessThan(2e-4);
    expect(step(9)).toMatch(/On the water layer the engine's own prediction does better/); expect(step(9)).toMatch(/On the ester layer it does worse/); expect(step(9)).toMatch(/Neither layer of the default is inside the tolerance/);
    for (const g of [F.UNIFAC_ROWS, F.DORTMUND_ROWS]) { expect(F.score(g.water).mean).toBeLessThan(tw.mean); expect(F.score(g.water).max).toBeLessThan(tw.max); }
  });
  it("the two group methods on the same case: 6.25 and 7.70, the modified one inside the tolerance on the water layer", () => {
    expect(F.at298(F.UNIFAC_ROWS.water).run.toFixed(2)).toBe("6.25"); expect(F.at298(F.DORTMUND_ROWS.water).run.toFixed(2)).toBe("7.70");
    expect(F.meets(F.score(F.DORTMUND_ROWS.water))).toBe(true); expect(F.meets(F.score(F.UNIFAC_ROWS.water))).toBe(false);
  });
  it("the measured rows are those of the evaluation: nine and nine, four tentative in the water layer", () => {
    const m = F.ESTER.measured;
    expect(m.esterInWater.length).toBe(9); expect(m.waterInEster.length).toBe(9);
    expect(m.esterInWater.filter((r) => r.status !== "recommended").map((r) => r.T)).toEqual([313, 323, 333, 343]); expect(m.waterInEster.every((r) => r.status === "recommended")).toBe(true);
    for (const r of [...m.esterInWater, ...m.waterInEster]) { expect(r.page).toBeGreaterThanOrEqual(63); expect(r.page).toBeLessThanOrEqual(67); }
    expect(m.esterInWater.map((r) => r.w)).toEqual([9.8, 8.7, 8.0, 7.4, 7.1, 6.5, 6.2, 5.8, 6.0]);
    expect(m.waterInEster.map((r) => r.w)).toEqual([2.27, 2.57, 2.98, 3.16, 3.46, 3.9, 4.36, 5.07, 5.9]);
  });
  it("the tolerance in other units: 2 K are about 7 % in pressure, 15 % are 0.14 in ln gamma", () => {
    expect(F.SLOPE).toBeCloseTo(0.0357, 4); expect(F.RULER_AS.pressure).toBeGreaterThan(0.07); expect(F.RULER_AS.pressure).toBeLessThan(0.08);
    expect(F.RULER_AS.lnGammaFromKelvin).toBeCloseTo(0.0715, 3); expect(F.RULER_AS.lnGammaFromPercent).toBeCloseTo(0.1398, 4);
  });
  it("section 8: small in mole fraction, large in mass per cent", () => {
    expect(F.X_RUN_298 - F.X_MEASURED_298).toBeLessThan(F.PAPERS.general.lleMedian / 4); expect(F.PAPERS.general.lleMedian / F.X_MEASURED_298).toBeGreaterThan(2);
    expect(step(8)).toContain("five times smaller"); expect(F.PAPERS.general.lleMedian / (F.X_RUN_298 - F.X_MEASURED_298)).toBeGreaterThan(4.5);
    expect(F.PAPERS.vapor.boilingError_K).toBeGreaterThan(2 * F.RULER.kelvin);
  });
});

describe("1-butanol and water: counts, scores and the direction of each statement", () => {
  const s = Object.fromEntries(PAIRS.map((id) => [id, F.pairScore(F.butanolPair(id))])) as Record<F.PairId, F.PairScore>;
  it("38 tie lines from 23 files, 15 boiling points, 14 of the lines in the fits", () => {
    expect(F.BUTANOL.tieLines.length).toBe(38); expect(F.BUTANOL.files).toBe(23); expect(new Set(F.BUTANOL.tieLines.map((r) => r.file)).size).toBe(23); expect(F.BUTANOL.series.length).toBe(15);
    expect(F.BUTANOL.tieLines.filter((r) => F.BUTANOL.fitFiles.includes(r.file)).length).toBe(14);
    expect(F.BUTANOL.pairs.map((p) => p.numbers)).toEqual([2, 2, 2, 5]); for (const id of PAIRS) expect(s[id].lines).toBe(38);
  });
  it("the page's scores are the recorder's", () => {
    for (const id of PAIRS) {
      const r = F.butanolPair(id).score, q = s[id];
      expect(q.seriesMean).toBeCloseTo(r.seriesMean, 3); expect(q.seriesMax).toBeCloseTo(r.seriesMax, 3);
      expect(q.aq.mean).toBeCloseTo(r.aqMean, 2); expect(q.aq.max).toBeCloseTo(r.aqMax, 2); expect(q.org.mean).toBeCloseTo(r.orgMean, 2); expect(q.org.max).toBeCloseTo(r.orgMax, 2);
      expect(r.oneLiquid).toBe(0);
    }
  });
  it("pair A: the boiling points within 0.3 K, and about a quarter of the measured butanol in the water layer", () => {
    expect(s.A.seriesMean).toBeLessThan(0.2); expect(s.A.seriesMax).toBeLessThan(0.3); expect(s.A.aq.highest).toBeLessThan(0);
    const at = F.layersAt(F.butanolPair("A"), 298.15).aq, low = Math.min(...F.TIE_298.map((m) => m.aq));
    expect(at).toBeLessThan(2); expect(at / low).toBeLessThan(0.3); expect(F.TIE_298.length).toBe(7); expect(Math.abs(s.A.three[1])).toBeLessThan(0.25);
  });
  it("pair B: the water layer climbs where the measurements stay level, and the boiling series is more than 2 K off", () => {
    const l = F.pairLayers(F.butanolPair("B"));
    expect(l[l.length - 1]!.aq / l[0]!.aq).toBeGreaterThan(3); expect(Math.max(...F.TIE_LINES.map((m) => m.aq)) / Math.min(...F.TIE_LINES.map((m) => m.aq))).toBeLessThan(1.4);
    expect(s.B.seriesMean).toBeGreaterThan(2); expect(l.find((q) => Math.abs(q.T - 318.15) < 0.01)!.aq).toBeLessThan(6.6); expect(l.find((q) => Math.abs(q.T - 323.15) < 0.01)!.aq).toBeGreaterThan(6.6);
  });
  it("no pair of two numbers keeps the water layer inside the tolerance; the record with five keeps all three columns", () => {
    for (const id of ["A", "B", "C"] as const) expect(F.meets(s[id].aq)).toBe(false);
    expect(F.meets(s.record.aq)).toBe(true); expect(F.meets(s.record.org)).toBe(true); expect(F.meetsKelvin(s.record.seriesMean, s.record.seriesMax)).toBe(true);
    expect(s.record.seriesMean).toBeGreaterThan(1.8); expect(s.C.seriesMean).toBeGreaterThan(s.A.seriesMean); expect(s.C.seriesMean).toBeLessThan(s.B.seriesMean);
    expect(Math.abs(s.C.aq.mean - s.B.aq.mean)).toBeLessThan(2);
  });
  it("the two layers of every pair boil within 1 K of the two measured temperatures", () => { for (const id of PAIRS) expect(Math.abs(s[id].three[1])).toBeLessThan(1); });
});

describe("the promises made to the reader", () => {
  it("no word of the craft that was to be avoided, on the page or in the text", () => {
    for (const w of ["tensor", "epoch", "optimizer", "optimiser", "hyperparameter", "architecture", "feature"]) { expect(text.toLowerCase(), w).not.toContain(w); expect(prose.toLowerCase(), w).not.toContain(w); }
  });
  it("no name of a data collection, and no share of mixtures inside the tolerance", () => {
    expect(text).not.toMatch(/data ?bank|\bDDB\b|databank/i); expect(text).not.toMatch(/% of (the |all )?(systems|mixtures|pairs)/i);
    expect(text).toContain("a large collection of published measurements");
  });
  it("the finding is never said of the network: the three places say what was and was not run", () => {
    expect(text).toMatch(/the network itself was not run here/); expect(step(1)).toMatch(/the network itself was not run here/); expect(NETWORKS_LIMITS[0]!.body).toMatch(/network itself was not run/);
    expect(step(8)).toMatch(/Only a run of the network itself could tell/);
  });
  it("the tolerance is declared as a choice of this project, never as a standard", () => { expect(step(2)).toMatch(/a choice of this project/); expect(step(2)).toMatch(/no standard of the literature/); });
  it("a figure of a paper stands beside its page", () => {
    for (const [n, figure] of [[4, "96 such bends"], [8, "317,421"], [8, "35,012"], [8, "a tenth of the pairs"], [8, "a median of 0.04"]] as const) {
      const at = step(n).indexOf(figure); expect(at, figure).toBeGreaterThan(0); expect(step(n).slice(at, at + 130), figure).toMatch(/\(page \d+/);
    }
    const fold = page.slice(page.indexOf("data-further-reading"), page.indexOf('data-card="published"')).replace(/<[^>]+>/g, "");
    expect(fold).toMatch(/24 numbers for each atom and 9 for each bond \(page 9/); expect(fold).toMatch(/77 million such strings.{0,60}384 numbers \(page \d+/);
    expect(step(7)).not.toMatch(/384|embedding/);
  });
  it("section 9 says only what the engine does", () => {
    expect(step(9)).toMatch(/takes a prediction by itself only when no record exists/); expect(step(9)).toMatch(/a case can forbid it/); expect(step(9)).not.toMatch(/typical error of \d/);
    expect(step(9)).toMatch(/not from the network of section 8/); expect(NETWORKS_OPENING).toMatch(/runs on a predicted pair from a table of its own/);
  });
  it("four distinct options per question, one of them correct", () => { for (const q of NETWORKS_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); } expect(NETWORKS_QUIZ.length).toBe(7); });
});

describe("the page and its figures", () => {
  it("nine sections, ten examples, five problems, nothing undefined", () => {
    expect(NETWORKS_STEPS.length).toBe(9); expect([...page.matchAll(/<h5[^>]*>Example (\d+)\./g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(5); expect(page).not.toMatch(/NaN|undefined|Infinity/); expect(text).not.toMatch(/\d\.\d{9,}/);
  });
  it("the map: every box can be chosen and says one thing, with a different mark for measured, fitted and predicted", () => {
    expect(MAP_BOXES.length).toBe(8);
    for (const b of MAP_BOXES) { const h = html(createElement(ChainMap, { chosen: b.id, onChoose: () => undefined })); expect(h).not.toMatch(/NaN|undefined/); expect((h.match(/role="button"/g) ?? []).length).toBe(8); expect((h.match(/aria-pressed="true"/g) ?? []).length).toBe(1); expect(b.h * 340 / 430).toBeGreaterThan(40); }
    const h = html(createElement(ChainMap, { chosen: "measured", onChoose: () => undefined })); expect(new Set([...h.matchAll(/data-kind="(\w+)"/g)].map((m) => m[1]))).toEqual(new Set(["measured", "fitted", "predicted"]));
    expect([...page.matchAll(/data-kind-row="(\w+)"/g)].map((m) => m[1])).toEqual(["measured", "fitted", "predicted"]);
  });
  it("every section and every example says on which route it stands", () => {
    expect([...page.matchAll(/data-place="(\d)"/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]); expect((page.match(/data-route-tag=/g) ?? []).length).toBe(9 + 10);
    for (const s of NETWORKS_STEPS) expect(F.PLACE[s.n]!.lit.length).toBeGreaterThan(0);
    expect(F.PLACE[3]!.route).toBe("A"); expect(F.PLACE[3]!.lit).not.toContain("network"); expect(F.PLACE[5]!.route).toBe("B");
  });
  it("the sections that leave the decanter come back to it, and section 4 says at once that its network made none of the decanter's numbers", () => {
    expect([...page.matchAll(/data-back-to-decanter="(\d)"/g)].map((m) => Number(m[1]))).toEqual([3, 4, 5, 6, 7]);
    expect(step(4).startsWith("The six numbers of the decanter did not come from the network built in this section.")).toBe(true); expect(F.TWO_HINGES.w.length + F.TWO_HINGES.c.length + 1).toBe(5);
    expect(step(1)).toMatch(/route B of the map/); expect(NETWORKS_OPENING).toMatch(/needs a pair: two or more numbers/); expect(text).not.toMatch(/measured pair/);
  });
  it("the curve of the last problem is drawn for three N, with two layers only above the limit", () => {
    const h = html(createElement(MixingFigure)); expect(h).not.toMatch(/NaN/); expect((h.match(/data-mixing=/g) ?? []).length).toBe(3); expect((h.match(/data-layer-at=/g) ?? []).length).toBe(2);
  });
  it("the first picture draws nine points and one line per layer", () => {
    const h = html(createElement(FirstPictureFigure));
    expect((h.match(/data-point=/g) ?? []).length).toBe(18); expect((h.match(/data-status="tentative"/g) ?? []).length).toBe(4); expect((h.match(/data-run="9"/g) ?? []).length).toBe(2);
  });
  it("every pair can be drawn, with all the measured points", () => {
    for (const id of PAIRS) { const h = html(createElement(CeilingFigure, { pair: id })); expect(h).not.toMatch(/NaN/); expect((h.match(/data-tie=/g) ?? []).length).toBe(38); expect(h).toContain(`data-three="${F.butanolPair(id).tThree}"`); }
  });
  it("every position of the slider can be drawn, and the dashed line appears only where the model contradicts itself", () => {
    for (let s = F.S_KNOB.min; s <= F.S_KNOB.max + 1e-9; s += F.S_KNOB.step) {
      const h = html(createElement(ConsistencyFigure, { s })); expect(h).not.toMatch(/NaN/);
      expect((h.match(/data-back=/g) ?? []).length).toBe(Math.abs(s - 1.6) < 1e-9 ? 0 : 1); expect(h).toContain('data-model="inside" data-area="0.0000"');
    }
  });
  it("the other figures draw the page arithmetic", () => {
    expect([...html(createElement(HingesFigure)).matchAll(/data-hinge-point="([\d.]+)"/g)].map((m) => Number(m[1]))).toEqual([0.5, 0.5, 0.7, 0.9, 0.8, 0.7]);
    expect((html(createElement(MoreHingesFigure)).match(/data-hinges=/g) ?? []).length).toBe(3);
    const t = html(createElement(TrainingFigure)); expect(t).toContain('data-start="0.0121"'); expect(t).toContain('data-after="0.000019"');
    const m = html(createElement(MoleculeFigure)); expect([...m.matchAll(/data-atom="([\d.]+)"/g)].map((q) => Number(q[1]))).toEqual([3, 2, 0, 0, 0, 3, 5, 3.5, 1, 1, 0, 3]);
    const v = [...html(createElement(VerdictFigure)).matchAll(/data-share="([\d.]+)"/g)].map((q) => Number(q[1])); expect(v.length).toBe(6); expect(v.filter((x) => x < 1).length).toBe(4); expect(v.slice(4).every((x) => x > 2)).toBe(true);
  });
});
