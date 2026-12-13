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
  howManyPhases -- the chapter "Phase stability and the tangent plane" (tool
  how-many-phases, a handbook chapter), held to the engine.

  THE CLAIM HELD: every curve of the page is a table of the engine's own run of
  tutorials/props/scan/binary04_tangent_plane_water_nbutanol in THIS tree
  (witnessOutputs.ts: the series views under postProcessing/lle and the log),
  and what the page adds -- the tangent algebra, the lever rule, the
  tangent-plane distance for a feed on the slider -- is arithmetic on those
  activities that agrees with the engine where the engine also computes it:

    * g_mix in J/mol equals R T sum x_i ln a_i of the activity table;
    * for the engine's declared feed the page's tm(y) equals the engine's
      `tpd` table to 1e-9, and tm(z) = 0;
    * the engine's two liquids have equal activities (the iso-activity
      conditions) and tm of each, seen from the other, is zero;
    * the engine's phase fractions are the lever rule on its two liquids;
    * the page's verdict (a negative tm somewhere) is the engine's Michelsen
      verdict at the declared feed, and follows the binodal elsewhere;
    * the spinodal compositions read on the grid lie inside the binodal pair,
      and a feed between a binodal and a spinodal composition is convex locally
      and has a negative tm;
    * the engine's modified distance and the page's distance are related by
      tm_eng >= 1 - exp(-tm), met to the grid's resolution;
    * G/RT of the feed and of the pair, printed by the flash, are g(z) and the
      common tangent at z;
    * every constant of the engine the prose quotes is in the file it names.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { REPO } from "./witnessOutputs.js";
import { witnessOutput, witnessOutputFiles } from "./witnessRead.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import {
  CASE_T_K, clipLine, ENGINE_FEED, FEED_KNOB, flashNumbers, HowManyPhasesTool, HowManyPhasesView,
  PHASES_WITNESS, quotedLines, R_GAS, TM_THRESHOLD,
} from "../src/ui/methods/HowManyPhasesTool.js";
import {
  PHASES_LIMITS, PHASES_OPENING, PHASES_QUIZ, PHASES_STEPS,
} from "../src/ui/methods/howManyPhasesLesson.js";
import {
  commonTangent, curvatureAt, feedClass, gOverRT, isoActivityPairs, lever, nodeOf, phasesFromViews,
  spinodalBrackets, stationaryPoints, tangentAt, tmAt, tmCurve, verdictAt, type PhasesData,
} from "../src/ui/methods/phaseTangent.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const CASE = "tutorials/props/scan/binary04_tangent_plane_water_nbutanol";

function witnessData(): PhasesData {
  const files = witnessOutputFiles(CASE, "postProcessing/lle");
  const get = (view: string): string | undefined =>
    files.find(([p]) => p.endsWith(`/${view}.csv`) || p === `${view}.csv`)?.[1];
  const d = phasesFromViews(get, CASE_T_K);
  if (!d) throw new Error("the witness run did not write the views the page reads");
  return d;
}

/** What the chapter says of each engine file it names, held to the file's text
 *  (the prose names files and carries no line numbers). */
const ENGINE_TEXT: Record<string, readonly (string | RegExp)[]> = {
  "src/solver/StabilityCertificate.cpp": [
    "const double l = -std::log1p(opt.eps);", "if (Dc.hi < thrDn)", "mv = mv + (g[i] - g[n - 1]) * (b[i] - c[i]);",
    "if (w < opt.minWidth) { ++r.unresolved; continue; }",
  ],
  "src/propertyOps/StabilityCertificateOp.cpp": ["exhibited composition:", "StabilityCertificate::assumptions()"],
  "src/unitOperations/flash/IsothermalFlash.cpp": [
    /LL flash via direct minimisation[\s\S]*Direct minimisation cannot fall into the K=1 saddle/,
    /Decision-only Michelsen TPD[\s\S]*michelsenTPD\(thermo\.phase\(phaseAlpha\), in\.T, in\.P,\s*in\.z,/,
    "single liquid (no LL split detected by TPD)",
    /nmo\.maxIter\s*=\s*400;/, /nmo\.tolX\s*=\s*1\.0e-5;/, /nmo\.tolF\s*=\s*1\.0e-7;/,
    "sVector lo(nA, 1.0e-4), hi(nA, 1.0 - 1.0e-4);",
    "llSplit::polishEqualActivity", "llSplit::splitFromIncipientPhase",
    "const scalar LL_RES_TOL = 1.0e-6;",
    /return c\.res <= LL_RES_TOL && !c\.uA && !c\.uB;/,
    /the split was NOT found, so no"\s*" answer is published as one/,
  ],
  "src/solver/StabilityTest.cpp": [
    /scalar evalTm[\s\S]*tm \+= Yi \* \(std::log\(Yi\) \+ lnGamma\[i\] - h\[i\] - 1\.0\)/,
    "Y_new[i] = std::exp(h[i] - lnG[i]);", "if (!residualExit && delta < ssTol)", "const scalar bias = 0.99;",
    "z[i] + (i == 0 ? 0.05 : -0.05)", "if (tm < bestTm) { bestTm = tm; bestY = Yv; }",
    "best.unstable = (best.tmMin < tmTol);", "best.marginal = d > tmMarginalDistinct;",
  ],
  "src/solver/StabilityTest.H": [
    /tmRefusalThreshold\s*=\s*-1\.0e-3;/, /tmTol\s*=\s*tmRefusalThreshold,/, /maxIter\s*=\s*100,/, /ssTol\s*=\s*1\.0e-6,/,
    /tmMarginalFloor\s*=\s*1\.0e-8;/, /tmMarginalDistinct\s*=\s*1\.0e-3;/,
  ],
  "src/propertyOps/PropertyScanBinary.cpp": [
    /const scalar tm = x1 \* \(std::log\(x1\) \+ lg\[0\] - hz1\)/,
    /x1 \* \(std::log\(x1\) \+ std::log\(g\[0\]\)\)/,
    "const solver::StabilityResult st = solver::michelsenTPD(",
  ],
  "src/core/Constants.H": [String(R_GAS)],
};

describe("the page's data is the engine's run of binary04 (witness, this tree)", () => {
  const d = witnessData();
  const k = nodeOf(d, ENGINE_FEED);

  it("reads 99 interior nodes, two liquids with their activities and the engine's verdict", () => {
    expect(d.x.length).toBe(99);
    expect(d.x[0]).toBeCloseTo(0.01, 12);
    expect(d.binodal.length).toBe(2);
    expect(d.binAct.length).toBe(2);
    expect(d.stationary).not.toBeNull();
    expect(d.x[k]).toBeCloseTo(ENGINE_FEED, 12);
    expect(d.stationary!.feed).toBeCloseTo(ENGINE_FEED, 12);
  });

  it("g_mix in J/mol is R T sum x_i ln a_i of the activity table (1e-9 relative)", () => {
    for (let j = 0; j < d.x.length; j++) {
      const g = R_GAS * CASE_T_K * gOverRT(d, j);
      expect(Math.abs(g / d.gJ[j]! - 1), `node ${j}`).toBeLessThan(1e-9);
    }
    for (const b of d.binodal) {
      const a = d.binAct.find((r) => Math.abs(r.x - b.x) < 1e-9)!;
      const g = R_GAS * CASE_T_K * (b.x * Math.log(a.a1) + (1 - b.x) * Math.log(a.a2));
      expect(Math.abs(g / b.gJ - 1)).toBeLessThan(1e-9);
    }
  });

  it("for the engine's declared feed the page's tm(y) equals the engine's tpd table (1e-9), and tm(z) = 0", () => {
    expect(d.tpd.length).toBe(d.x.length);
    const own = tmCurve(d, k).filter((p) => !p.binodal);
    let worst = 0;
    for (let j = 0; j < d.tpd.length; j++) {
      expect(own[j]!.y).toBeCloseTo(d.tpd[j]!.y, 12);
      worst = Math.max(worst, Math.abs(own[j]!.tm - d.tpd[j]!.tm));
    }
    expect(worst).toBeLessThan(1e-9);
    expect(Math.abs(d.tpd[k]!.tm)).toBeLessThan(1e-9);
    expect(Math.abs(own[k]!.tm)).toBeLessThan(1e-12);
  });

  it("the engine's two liquids have equal activities and tm = 0 seen from each other", () => {
    const [A, B] = d.binAct as [typeof d.binAct[0], typeof d.binAct[0]];
    expect(Math.abs(A.a1 / B.a1 - 1)).toBeLessThan(1e-4);
    expect(Math.abs(A.a2 / B.a2 - 1)).toBeLessThan(1e-4);
    const ct = commonTangent(d)!;
    // the tangent at the water-rich liquid is the common tangent: slope ln a1 - ln a2
    expect(Math.abs((Math.log(A.a1) - Math.log(A.a2)) - ct.slope)).toBeLessThan(1e-3);
    // tm of the other liquid, with the feed at this one, to the flash's tolerance
    const tmBA = B.x * (Math.log(B.a1) - Math.log(A.a1)) + (1 - B.x) * (Math.log(B.a2) - Math.log(A.a2));
    const tmAB = A.x * (Math.log(A.a1) - Math.log(B.a1)) + (1 - A.x) * (Math.log(A.a2) - Math.log(B.a2));
    expect(Math.abs(tmBA)).toBeLessThan(1e-4);
    expect(Math.abs(tmAB)).toBeLessThan(1e-4);
  });

  it("the engine's phase fractions are the lever rule on its two liquids at its feed", () => {
    const lv = lever(d, ENGINE_FEED)!;
    expect(lv.inside).toBe(true);
    expect(lv.betaLo).toBeCloseTo(d.binodal[0]!.beta, 6);
    expect(lv.betaHi).toBeCloseTo(d.binodal[1]!.beta, 6);
    expect(d.binodal[0]!.beta + d.binodal[1]!.beta).toBeCloseTo(1, 12);
  });

  it("the splitting feed's mixture sits on the tangent and below the curve", () => {
    const ct = commonTangent(d)!;
    const gLine = ct.intercept + ct.slope * ENGINE_FEED;
    expect(gOverRT(d, k)).toBeGreaterThan(gLine);
    // the lever rule on the two liquids' g equals the tangent line's value at z
    const lv = lever(d, ENGINE_FEED)!;
    expect(lv.betaLo * ct.ga + lv.betaHi * ct.gb).toBeCloseTo(gLine, 9);
  });

  it("the engine's Michelsen test says unstable at its feed, and the page's grid agrees", () => {
    const e = d.stationary!;
    expect(e.unstable).toBe(true);
    expect(e.tmMin).toBeLessThan(0);
    const v = verdictAt(d, k);
    expect(v.unstable).toBe(true);
    // the engine's incipient phase and the page's lowest-tm composition are in the same well
    expect(Math.abs(e.y1 - v.y)).toBeLessThan(0.05);
    // the engine's form (1 - sum Y) and the page's form share their sign at the minimum
    expect(Math.sign(e.tmMin)).toBe(Math.sign(v.tmMin));
    expect(e.tmMin).toBeLessThan(TM_THRESHOLD);
  });

  it("the engine's modified distance is 1 - exp(-tm) of the page's lowest distance, to the grid's resolution", () => {
    const e = d.stationary!;
    const v = verdictAt(d, k);
    // tm_eng = 1 + S [tm(y) + ln S - 1] >= 1 - exp(-tm(y)); both values sit near the bound at the minimum
    expect(Math.abs(e.tmMin - (1 - Math.exp(-v.tmMin)))).toBeLessThan(5e-4);
    // the identity itself, at any S, for the grid's lowest composition
    for (const S of [0.9, 1, Math.exp(-v.tmMin), 1.1])
      expect(1 + S * (v.tmMin + Math.log(S) - 1)).toBeGreaterThanOrEqual(1 - Math.exp(-v.tmMin) - 1e-15);
  });

  it("the spinodal compositions read on the grid lie inside the binodal pair", () => {
    const sp = spinodalBrackets(d);
    expect(sp.length).toBe(2);
    const xa = d.binodal[0]!.x, xb = d.binodal[1]!.x;
    expect(sp[0]!.lo).toBeGreaterThan(xa);
    expect(sp[1]!.hi).toBeLessThan(xb);
    expect(sp[0]!.d2lo).toBeGreaterThan(0);
    expect(sp[0]!.d2hi).toBeLessThan(0);
    expect(sp[1]!.d2lo).toBeLessThan(0);
    expect(sp[1]!.d2hi).toBeGreaterThan(0);
    // the second difference is the first difference of the tangent's slope, ln a1 - ln a2
    const j = nodeOf(d, 0.3), h = d.x[j + 1]! - d.x[j]!;
    const slope = (m: number): number => tangentAt(d, m).slope;
    expect(Math.abs(curvatureAt(d, j) - (slope(j + 1) - slope(j - 1)) / (2 * h))).toBeLessThan(0.05 * Math.abs(curvatureAt(d, j)));
  });

  it("a feed between a binodal and a spinodal composition is convex locally and has a negative tm", () => {
    const sp = spinodalBrackets(d);
    const zMeta = d.x[nodeOf(d, (d.binodal[0]!.x + sp[0]!.lo) / 2)]!;
    const j = nodeOf(d, zMeta);
    expect(feedClass(d, zMeta)).toBe("metastable");
    expect(curvatureAt(d, j)).toBeGreaterThan(0);
    expect(verdictAt(d, j).unstable).toBe(true);
    expect(feedClass(d, ENGINE_FEED)).toBe("unstable");
    expect(curvatureAt(d, k)).toBeLessThan(0);
    expect(feedClass(d, 0.2)).toBe("stable");
    expect(curvatureAt(d, nodeOf(d, 0.2))).toBeGreaterThan(0);
  });

  it("the page's verdict follows the binodal for every feed on the grid", () => {
    const xa = d.binodal[0]!.x, xb = d.binodal[1]!.x;
    for (let j = 0; j < d.x.length; j++) {
      const z = d.x[j]!;
      const edge = Math.min(Math.abs(z - xa), Math.abs(z - xb));
      if (edge < 0.011) continue; // within one node of a binodal composition the grid cannot decide
      const inside = z > xa && z < xb;
      expect(verdictAt(d, j).unstable, `z = ${z}`).toBe(inside);
      expect(lever(d, z)!.inside).toBe(inside);
    }
  });

  it("outside the two liquids the equal-activity pair gives a fraction below 0 or above 1", () => {
    for (const z of [0.2, 0.4, 0.99]) {
      const lv = lever(d, z)!;
      expect(lv.inside).toBe(false);
      expect(lv.betaLo < 0 || lv.betaLo > 1 || lv.betaHi < 0 || lv.betaHi > 1).toBe(true);
    }
  });

  it("the stationary points of tm sit where the tangent has the slope of g (a grid reading)", () => {
    const pts = stationaryPoints(d, k);
    expect(pts.some((p) => p.kind === "trivial" && Math.abs(p.y - ENGINE_FEED) < 1e-12)).toBe(true);
    const mins = pts.filter((p) => p.kind === "minimum" && p.tm < 0);
    expect(mins.length).toBeGreaterThanOrEqual(1);
    for (const m of mins) {
      const j = nodeOf(d, m.y);
      // slope of g at the minimum equals the tangent's, to the grid's resolution
      const dg = (gOverRT(d, j + 1) - gOverRT(d, j - 1)) / (d.x[j + 1]! - d.x[j - 1]!);
      expect(Math.abs(dg - tangentAt(d, k).slope)).toBeLessThan(0.5);
    }
  });

  it("the equal-activity pairs read off the sampled curves are one, at the engine's binodal", () => {
    const pairs = isoActivityPairs(d);
    expect(pairs.length).toBe(1);
    expect(Math.abs(pairs[0]!.lo - d.binodal[0]!.x)).toBeLessThan(0.01);
    expect(Math.abs(pairs[0]!.hi - d.binodal[1]!.x)).toBeLessThan(0.01);
  });

  it("tmAt at the engine's own binodal activities is the same distance as the table's nodes", () => {
    const b = d.binAct[0]!;
    const j = nodeOf(d, b.x);
    expect(Math.abs(tmAt(d, k, d.x[j]!, d.a1[j]!, d.a2[j]!) - d.tpd[j]!.tm)).toBeLessThan(1e-9);
  });
});

describe("the engine's log quoted on the page", () => {
  const log = witnessOutput(CASE, "log.choupoProps");
  const q = quotedLines(log);
  it("holds the flash's own Michelsen line, the binodal line and the stability line", () => {
    expect(q.some((l) => /Michelsen TPD stability test/.test(l))).toBe(true);
    expect(q.some((l) => /unstable = YES|tm_min/.test(l))).toBe(true);
    expect(q.some((l) => l.startsWith("[binaryLLE] two liquid phases"))).toBe(true);
    expect(q.some((l) => l.startsWith("[tangentPlane]") && /UNSTABLE/.test(l))).toBe(true);
  });
  it("the binodal line of the log is the binodal table (6 figures)", () => {
    const d = witnessData();
    const m = /x1 = ([0-9.]+) \| ([0-9.]+)/.exec(log)!;
    // the log prints the water-rich liquid first; the page's table is in increasing x1
    expect(Number(m[1])).toBeCloseTo(d.binodal[1]!.x, 5);
    expect(Number(m[2])).toBeCloseTo(d.binodal[0]!.x, 5);
  });
  it("G/RT of the feed and of the pair, as the flash prints them, are g(z) and the common tangent at z", () => {
    const d = witnessData();
    const f = flashNumbers(log)!;
    const k = nodeOf(d, ENGINE_FEED);
    const ct = commonTangent(d)!;
    expect(Math.abs(f.gFeed - gOverRT(d, k))).toBeLessThan(1e-6);
    // the printed value is the minimiser's, before the equal-activity Newton
    expect(Math.abs(f.gSplit - (ct.intercept + ct.slope * ENGINE_FEED))).toBeLessThan(1e-5);
    expect(f.gSplit).toBeLessThan(f.gFeed);
    // Since C550 S3c the default LL route is the stability-driven one
    // (`model tpdNewton`): it prints the same two G/RT lines but runs no
    // Nelder-Mead, so starts and evaluations are printed only by the
    // minimisation route, and are held only when the log says it ran.
    if (/LL model tpdNewton: stability-driven route/.test(log)) {
      expect(f.starts).toBeNull();
      expect(f.evaluations).toBeNull();
    } else {
      expect(f.starts).toBeGreaterThanOrEqual(2);
      expect(f.evaluations).toBeGreaterThan(0);
      expect(q.some((l) => l.startsWith("LL flash via Gibbs minimisation"))).toBe(true);
    }
    expect(q.some((l) => l.startsWith("equal-activity Newton: converged"))).toBe(true);
  });
  it("the flash's tm_min (its own form) is the stationary table's, 4 figures", () => {
    const d = witnessData();
    const m = /tm_min\s+=\s+([-+0-9.e]+)/.exec(log)!;
    expect(Math.abs(Number(m[1]) / d.stationary!.tmMin - 1)).toBeLessThan(2e-3);
  });
});

describe("the bundled case and the page's constants", () => {
  const raws = tutorialByName(PHASES_WITNESS)!.files.rawFiles!;
  const props = raws["system/propsDict"]!;
  it("the case's T, grid and feed are the page's constants", () => {
    expect(Number(/state\s*\{\s*T\s+([0-9.]+)\s*K/.exec(props)![1])).toBe(CASE_T_K);
    expect(Number(/grid\s*\{\s*n\s+(\d+)/.exec(props)![1])).toBe(100);
    expect(Number(/stability\s*\{\s*feed\s*\{\s*water\s+([0-9.]+)/.exec(props)![1])).toBe(ENGINE_FEED);
    expect(FEED_KNOB.def).toBe(ENGINE_FEED);
  });
  it("the slider steps on the engine's nodes", () => {
    expect(FEED_KNOB.step).toBeCloseTo(1 / 100, 12);
    expect(FEED_KNOB.min * 100).toBeCloseTo(Math.round(FEED_KNOB.min * 100), 9);
    expect(FEED_KNOB.max * 100).toBeCloseTo(Math.round(FEED_KNOB.max * 100), 9);
  });
  it("every engine file the chapter names says what the chapter claims for it; the prose carries no line numbers", () => {
    const text = [
      "src/ui/methods/howManyPhasesLesson.ts", "src/ui/methods/HowManyPhasesTool.tsx",
      "src/ui/methods/phaseTangent.ts",
    ].map((f) => readFileSync(join(REPO, "gui", f), "utf-8")).join("\n");
    expect(text).not.toMatch(/\.(?:cpp|H):\d/);
    const named = new Set([...text.matchAll(/\b(\w+\.(?:cpp|H))\b/g)].map((m) => m[1]!));
    for (const n of named)
      expect(Object.keys(ENGINE_TEXT).some((f) => f.endsWith(`/${n}`)), `no claim is held for ${n}`).toBe(true);
    for (const [rel, wants] of Object.entries(ENGINE_TEXT)) {
      expect(named.has(rel.split("/").pop()!), `${rel} is no longer named`).toBe(true);
      const src = readFileSync(join(REPO, rel), "utf-8");
      for (const want of wants) {
        if (typeof want === "string") expect(src, rel).toContain(want);
        else expect(src, rel).toMatch(want);
      }
    }
  });
  it("the tangent at the feed is cut to the figure's band", () => {
    expect(clipLine(-1, 1, -0.5, 0.5)).toEqual([[0.25, -0.5], [0.75, 0.5]]);
    expect(clipLine(-0.1, 0.1, -0.5, 0.5)).toEqual([[0, -0.1], [1, 0.1]]);
    expect(clipLine(2, 3, -0.5, 0.5)).toEqual([]);
  });
});

describe("the page drawn from the witness run (initial state: the engine's own feed)", () => {
  const d = witnessData();
  const log = witnessOutput(CASE, "log.choupoProps");
  const h = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(HowManyPhasesView, { d, log, busy: false, err: null, ran: true })));
  const readout = (key: string): string => {
    const m = new RegExp(`data-readout="${key}"[^>]*>(.*?)</div></div>|data-readout="${key}"[^>]*>.*?<p[^>]*>(.*?)</p>`, "s").exec(h);
    return (m?.[0] ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  };
  const text = h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  it("shows the split, the lever fractions of the engine and the engine's verdict", () => {
    expect(readout("verdict")).toContain("splits into two liquids");
    expect(readout("betaLo")).toContain(String(Number(d.binodal[0]!.beta.toPrecision(4))));
    expect(readout("betaHi")).toContain(String(Number(d.binodal[1]!.beta.toPrecision(4))));
    expect(readout("tmVerdict")).toContain("unstable");
    expect(h).toContain("data-engine-verdict");
    expect(h).toContain("data-engine-log");
    expect(h).toContain("Michelsen TPD stability test");
    expect(h).toContain("data-tpd-check");
  });
  it("draws the three figures, the eight examples and the four solutions of equal activities", () => {
    for (const c of ["gmix", "activity", "tpd"]) expect(h).toContain(`data-chart="${c}"`);
    for (let n = 1; n <= 8; n++) expect(h).toContain(`data-example="${n}"`);
    for (const r of ["trivial", "true", "found", "wrong-number"]) expect(h).toContain(`data-iso-row="${r}"`);
  });
  it("Example 1 quotes g_mix of the engine's table at the feed, and Example 4 calls the declared feed unstable", () => {
    const k = nodeOf(d, ENGINE_FEED);
    expect(text).toContain(`${String(Number(d.gJ[k]!.toPrecision(4)))} J/mol`);
    expect(text).toMatch(/the feed is unstable/);
  });
  it("a feed between the binodal and the spinodal is drawn as metastable, with a negative lowest tm", () => {
    const sp = spinodalBrackets(d);
    const zMeta = d.x[nodeOf(d, (d.binodal[0]!.x + sp[0]!.lo) / 2)]!;
    const m = renderToStaticMarkup(createElement(MantineProvider, null,
      createElement(HowManyPhasesView, { d, log, busy: false, err: null, ran: true, initialFeed: zMeta })))
      .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    expect(m).toMatch(/the feed is metastable, convex locally and with lowest tm = -/);
  });
  it("says so when the run left no tables", () => {
    const e = renderToStaticMarkup(createElement(MantineProvider, null,
      createElement(HowManyPhasesView, { d: null, log: null, busy: false, err: null, ran: true })));
    expect(e).toContain("data-no-tables");
  });
});

describe("the page", () => {
  const html = (c: () => JSX.Element): string =>
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(c)));

  it("is registered on the Separations shelf, live, with its theory anchor", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "how-many-phases")!;
    expect(t.discipline).toBe("Separations & phase equilibria");
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:tangent-plane");
  });
  it("is a handbook chapter: the opening paragraph, the figure first, one section per quantity, problems last", () => {
    const h = html(HowManyPhasesTool);
    expect(h).toContain("Phase stability and the tangent plane");
    expect(h).toContain("data-handbook-opening");
    expect(h).not.toContain("data-lesson-lead");
    expect(h).not.toContain("In ten minutes");
    expect(h).not.toContain("data-lesson-anchor-tag");
    expect(h).not.toContain("data-waits-for-prediction");
    expect(PHASES_STEPS.map((s) => s.title)).toEqual([
      "Gibbs energy of mixing", "Common tangent and the lever rule", "Equal activities",
      "Local stability and the spinodal", "Tangent-plane distance", "Stability test of the engine",
      "One feed judged three ways", "Liquid-liquid flash from the stability test",
    ]);
    // each section once, in order, under its own title (the step's title is not repeated)
    let at = 0;
    for (const s of PHASES_STEPS) {
      const i = h.indexOf(`>${s.title}</h4>`, at);
      expect(i, s.title).toBeGreaterThan(-1);
      expect(h.split(`>${s.title}</h`).length - 1, s.title).toBe(1);
      at = i;
    }
    // the figure stands before the first section's text
    expect(h.indexOf('data-card="figure"')).toBeLessThan(h.indexOf("is the Gibbs energy of one mole"));
    expect(h.indexOf(">Problems</h4>")).toBeGreaterThan(at);
    expect(h.indexOf(">Limits and sources</h4>")).toBeGreaterThan(h.indexOf(">Problems</h4>"));
    expect(h).toContain(">Limits</h5>");
    expect(PHASES_LIMITS.length).toBeGreaterThanOrEqual(5);
    expect(PHASES_QUIZ.map((q) => q.id)).toEqual([
      "equal-fugacities", "lever-outside", "tangent-intercept", "tm-sign", "tm-zero-at-feed", "why-minimise",
      "search-vs-proof", "box-split", "exhibit-not-lowest", "why-route",
    ]);
  });
  it("is written as a handbook: no second person, no coaching", () => {
    const prose = [PHASES_OPENING, ...PHASES_STEPS.flatMap((s) => [s.title, s.body, s.note ?? ""]),
      ...PHASES_LIMITS.flatMap((l) => [l.title, l.body]),
      ...PHASES_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options])].join("\n");
    expect(prose).not.toMatch(/\b(you|your|we|let us|imagine|notice|watch)\b/i);
    expect(prose).not.toMatch(/misconception|by the end|in ten minutes|predict/i);
    for (const l of PHASES_LIMITS) expect(l.title, l.id).not.toMatch(/[.!?]$/);
  });
  it("every example title is short enough to be its own chapter key", () => {
    const h = html(HowManyPhasesTool);
    const titles = [...h.matchAll(/<h5[^>]*>(Example \d\. [^<]*)<\/h5>/g)].map((m) => m[1]!.replace(/&#x27;/g, "'"));
    expect(titles.length).toBe(8);
    for (const t of titles) expect(chapterSlug(t).length, t).toBeLessThan(80);
  });
});
