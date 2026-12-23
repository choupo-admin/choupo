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
  The geometry of the figures of the graphical methods comes from the recorded
  rows: the water supply line touches the limiting composite curve at the pinch
  and lies under it elsewhere; on the grid diagram the duties on each stream add
  to the stream's total, equal in both networks; the envelope along the diagonal
  meets the generated envelope table at its centre; labels never overlap.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import { compositeGeometry } from "../src/ui/methods/waterNetworkFigures.js";
import { TARGET, reuseFlows } from "../src/ui/methods/waterNetworkFacts.js";
import { gridColumns, gridUnits, streamTotals } from "../src/ui/methods/henNetworkFigures.js";
import { CASE_ONE, CASE_TWO, networkCase, processStreams } from "../src/ui/methods/henNetworkFacts.js";
import { boundSteps, diagonal } from "../src/ui/methods/poolingFigures.js";
import { boxOfRow, envelopeRows } from "../src/ui/methods/globalOptimisationFacts.js";
import { labelRect, placeLabels } from "../src/ui/methods/recordedCharts.js";

describe("water: supply line and limiting composite curve", () => {
  const g = compositeGeometry();
  const lineAt = (l: [number, number][], x: number): number => (l[1]![1] / l[1]![0]) * x;
  it("touches at the pinch and lies on or under the curve at every corner", () => {
    expect(lineAt(g.target, g.pinch[0])).toBeCloseTo(g.pinch[1], 9);
    for (const [x, y] of g.curve) expect(lineAt(g.target, x)).toBeLessThanOrEqual(y + 1e-9);
    expect(g.pinch[1]).toBe(TARGET.pinchPpm);
  });
  it("the no-reuse line is lower still, and the reuse flows close the split of A", () => {
    for (const [x, y] of g.curve.slice(1)) expect(lineAt(g.noReuse, x)).toBeLessThan(y);
    const r = reuseFlows(), f = TARGET.goldenFlows;
    expect(r.toB + r.toC).toBeCloseTo(f.WA! + f.LA!, 6);
  });
});

describe("heat-exchanger network: grid diagram", () => {
  const one = networkCase(CASE_ONE), two = networkCase(CASE_TWO);
  it("the duties on each stream add to the stream's total, the same in both networks", () => {
    const a = streamTotals(one), b = streamTotals(two);
    expect(Object.keys(a).sort()).toEqual(processStreams(one).map((s) => s.id));
    for (const k of Object.keys(a)) expect(a[k]!).toBeCloseTo(b[k]!, 1);
    // CP x temperature change of the four streams as the two cases declare them, kW
    const cp: Record<string, number> = { H1: 2, H2: 8, C1: 2.5, C2: 3 };
    for (const s of processStreams(one)) expect(a[s.id]!).toBeCloseTo(cp[s.id]! * Math.abs(s.supply - s.target), 1);
  });
  it("only the moved match crosses the pinch, and every end has a column", () => {
    expect(gridUnits(one).filter((u) => u.across)).toEqual([]);
    expect(gridUnits(two).filter((u) => u.across).map((u) => u.name)).toEqual(["recH1C2cross"]);
    const c = gridColumns(two);
    expect(c.above).toContain("recH1C2cross:hot");
    expect(c.below).toContain("recH1C2cross:cold");
    expect(c.above.length + c.below.length).toBe(gridUnits(two).length + 1);
  });
});

describe("pooling: bounds and envelope", () => {
  it("the diagonal passes through the centre rows of the generated envelope table", () => {
    for (const e of envelopeRows().slice(0, 2)) {
      const d = diagonal(boxOfRow(e)), mid = d[20]!;
      expect(mid.lower).toBeCloseTo(e.lower, 6);
      expect(mid.upper).toBeCloseTo(e.upper, 6);
      expect(mid.product).toBeCloseTo(e.product, 6);
      for (const p of d) {
        expect(p.product).toBeGreaterThanOrEqual(p.lower - 1e-9);
        expect(p.product).toBeLessThanOrEqual(p.upper + 1e-9);
      }
    }
  });
  it("the bounds after the split tile the root interval", () => {
    const [root, left, right] = boundSteps();
    expect([left!.from, left!.to, right!.from, right!.to]).toEqual([root!.from, right!.from, left!.to, root!.to]);
    expect(Math.max(left!.bound, right!.bound)).toBeLessThan(root!.bound);
  });
});

describe("labels", () => {
  it("never cover each other, even when the points crowd", () => {
    const pts = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 200 + i * 9, y: 80 + (i % 2) * 4, text: `R-${1200 + i}yf` }));
    const r = placeLabels(pts, pts, { x0: 0, y0: 0, x1: 640, y1: 240 }).map(labelRect);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const a = r[i]!, b = r[j]!;
      expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, `${i} on ${j}`).toBe(false);
    }
  });
});
