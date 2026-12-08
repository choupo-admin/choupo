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
  linearAlgebraPlainFigures.test -- the twelve plain-words schematics of C652:
  each renders with its data-diagram id and an aria-label, and the numbers
  they draw (Newton step, the two valley steps, the contours, the BFGS bowls)
  are computed, not typed.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/LinearAlgebraPlainFigures.js";
import {
  BFGS_A, BFGS_X0, bandPattern, bfgsOnQuadratic, contourPolylines, eig2, eigenDirections,
  murphreePattern, newtonStep1D, parabolaStep,
} from "../src/ui/methods/linearAlgebraPlainMath.js";

const IDS: [keyof typeof F, string][] = [
  ["NewtonTangent1D", "newton-tangent-1d"], ["JacobianGridBand", "jacobian-grid-band"],
  ["JacobianGridMurphree", "jacobian-grid-murphree"], ["FogHillside", "fog-hillside"],
  ["NarrowWideValley", "narrow-wide-valley"], ["BowlSaddleRidgeContours", "bowl-saddle-ridge"],
  ["HorseSaddle", "horse-saddle"], ["PretendBowlOverSaddle", "pretend-bowl"],
  ["MountainPassWalker", "mountain-pass"], ["LookAround", "look-around"],
  ["HessianBridge", "hessian-bridge"], ["BfgsLearnsBowl", "bfgs-learns-bowl"],
];
const render = (name: keyof typeof F): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(F[name] as () => JSX.Element)));

describe("the twelve plain-words figures", () => {
  it("exports exactly the twelve names", () => {
    expect(Object.keys(F).sort()).toEqual(IDS.map(([n]) => n).sort());
  });
  for (const [name, id] of IDS) {
    it(`${name} renders with its id, an aria-label and no NaN`, () => {
      const html = render(name);
      expect(html).toContain(`data-diagram="${id}"`);
      expect(html).toMatch(/role="img" aria-label="[^"]{20,}"/);
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(html).toContain("<svg");
    });
  }
  it("draws with theme variables only (no hex colour)", () => {
    for (const f of ["LinearAlgebraPlainFigures.tsx", "linearAlgebraPlainMath.ts"]) {
      const src = readFileSync(new URL(`../src/ui/methods/${f}`, import.meta.url), "utf-8");
      expect(src.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});

describe("the numbers behind the figures", () => {
  it("Newton on x^2 - 2 from 2 lands on 1.5", () => {
    expect(newtonStep1D((x) => x * x - 2, (x) => 2 * x, 2)).toBeCloseTo(1.5, 12);
  });
  it("same slope, the narrow valley steps short and the wide valley far", () => {
    const narrow = parabolaStep(10, 0, 0.2), wide = parabolaStep(1, 0, 2);
    expect(narrow.slope).toBeCloseTo(wide.slope, 12);
    expect(narrow.step).toBeCloseTo(-0.2, 12);
    expect(wide.step).toBeCloseTo(-2, 12);
    expect(Math.abs(wide.step) / Math.abs(narrow.step)).toBeCloseTo(10, 12);
  });
  it("the band has 3n-2 cells, Murphree adds the upper part", () => {
    const n = 5, count = (m: boolean[][]): number => m.flat().filter(Boolean).length;
    expect(count(bandPattern(n))).toBe(3 * n - 2);
    expect(count(murphreePattern(n))).toBe(n * (n + 1) / 2 + n - 1);
    const b = bandPattern(n), m = murphreePattern(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (b[i]?.[j]) expect(m[i]?.[j]).toBe(true);
  });
  it("contour points lie on their level set; eigen-directions classify bowl, saddle, ridge", () => {
    for (const A of [[[4, 1], [1, 3]], [[1, 0], [0, -1]], [[1, 0], [0, 0]]] as [[number, number], [number, number]][]) {
      for (const c of [0.5, 1.5]) {
        for (const pl of contourPolylines(A, c, 1.6)) for (const [x, y] of pl) {
          expect(0.5 * (A[0][0] * x * x + 2 * A[0][1] * x * y + A[1][1] * y * y)).toBeCloseTo(c, 9);
        }
      }
    }
    const kinds = (A: [[number, number], [number, number]]): string => eigenDirections(A).map((d) => d.kind).join();
    expect(kinds([[4, 1], [1, 3]])).toBe("up,up");
    expect(kinds([[1, 0], [0, -1]])).toBe("up,down");
    expect(kinds([[1, 0], [0, 0]])).toBe("up,flat");
    const { val } = eig2(BFGS_A);
    expect(val[0] + val[1]).toBeCloseTo(7, 12);
    expect(val[0] * val[1]).toBeCloseTo(11, 12);
  });
  it("BFGS from B = I with exact line searches: the Theory Guide's alpha_0, then B_2 = A", () => {
    const run = bfgsOnQuadratic(BFGS_A, BFGS_X0, 2);
    expect(run.x[1]?.[0]).toBeCloseTo(-0.09043, 5);
    expect(run.x[1]?.[1]).toBeCloseTo(0.12766, 5);
    expect(run.B[0]).toEqual([[1, 0], [0, 1]]);
    const B2 = run.B[2];
    expect(B2).toBeDefined();
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) expect(B2?.[i]?.[j]).toBeCloseTo(BFGS_A[i]?.[j] ?? NaN, 9);
    const B1 = run.B[1];
    expect(Math.abs((B1?.[0]?.[0] ?? 0) - 4)).toBeGreaterThan(0.01);
  });
});
