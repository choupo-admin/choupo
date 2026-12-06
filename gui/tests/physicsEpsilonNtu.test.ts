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
  Physics held by recomputation (the effectiveness-NTU chapter): for C_r = 0
  -- a pure fluid condensing or boiling at constant temperature against a
  single-phase stream -- the effectiveness-NTU duty and U*A*LMTD are the SAME
  number, for every NTU and for counter- and co-current alike.  The page used
  to say the log-mean "is not the driving force at all" across a phase
  change.  What is true of the UNIT (a sensible duty, announced) is held to
  the engine's own words.  And the LMTD correction factor the page computes
  from the effectiveness relations is the closed form F(R, S) of the engine.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ENTU_CITES, ENTU_STEPS } from "../src/ui/methods/epsilonNtuLesson.js";
import { epsilonNtu, logMean, oneTwoFactor } from "../src/ui/methods/EpsilonNtuTool.js";

const prose = (s: string): string => s.replace(/\s+/g, " ").trim();

describe("epsilon-NTU and LMTD agree at C_r = 0", () => {
  const Th = 400;            // K, the condensing (isothermal) side
  const TcIn = 300;          // K
  const Cmin = 2500;         // W/K, the single-phase side
  for (const config of ["counter", "co"] as const) {
    for (const NTU of [0.1, 0.5, 1, 2, 5]) {
      it(`${config}, NTU = ${NTU}: U·A·ΔT_lm = ε·C_min·ΔT_max = C_min·ΔT_cold`, () => {
        const eps = epsilonNtu(config, NTU, 0);
        expect(eps).toBeCloseTo(1 - Math.exp(-NTU), 12);
        const Q = eps * Cmin * (Th - TcIn);
        const TcOut = TcIn + Q / Cmin;
        const dT1 = Th - TcIn, dT2 = Th - TcOut;
        const lmtd = (dT1 - dT2) / Math.log(dT1 / dT2);
        const UA = NTU * Cmin;
        expect(UA * lmtd / Q).toBeCloseTo(1, 10);
      });
    }
  }
});

describe("the page separates what the method allows from what the unit models", () => {
  const note = prose(ENTU_STEPS.find((s) => s.title === "Log-mean temperature difference")!.note!);
  it("no longer says the log-mean fails across a phase change", () => {
    expect(note).not.toContain("is not the driving force at all");
    expect(note).not.toContain("with both streams single-phase; there");
    expect(note).toContain("Validity of");
    expect(note).toContain("satisfies it exactly");
    expect(note).toContain("1 - \\exp(-\\mathrm{NTU})");
    expect(note).toContain("the run states that the product is no check of the duty");
  });
  it("holds the unit's phase-change handling to the engine's own words, not to line numbers", () => {
    const src = readFileSync(new URL(
      "../../src/unitOperations/heatTransfer/HeatExchanger.cpp", import.meta.url), "utf-8");
    for (const key of ["phaseChangeAnnounced", "notACheck", "impliedF"] as const)
      expect(src, key).toContain(ENTU_CITES[key]!.contains);
    expect(src).toContain("bool phaseChanged = false");
  });
});

//  The LMTD correction factor.  The page computes F from the effectiveness relations
//  (oneTwoFactor); the engine's sizing pass evaluates the closed form F(R, S)
//  (shellTubeDesign::oneTwoCorrection).  The closed form is transcribed here from that
//  function and the two are held together, for either stream as the one of smaller rate.
function closedFormF(R: number, S: number): number {
  if (Math.abs(R - 1) < 1e-6) {
    const s2 = Math.SQRT2;
    return (S * s2 / (1 - S)) / Math.log((2 - S * (2 - s2)) / (2 - S * (2 + s2)));
  }
  const root = Math.sqrt(R * R + 1);
  return root * Math.log((1 - S) / (1 - R * S))
    / ((R - 1) * Math.log((2 - S * (R + 1 - root)) / (2 - S * (R + 1 + root))));
}

describe("the LMTD correction factor of the 1-2 exchanger", () => {
  for (const Cr of [0.25, 0.5, 0.8333, 1])
    for (const NTU of [0.3, 1, 2.384]) {
      it(`C_r = ${Cr}, NTU = ${NTU}: NTU_cc(ε_12)/NTU equals F(R, S), whichever stream has C_min`, () => {
        const e12 = epsilonNtu("shell2pass", NTU, Cr);
        const F = oneTwoFactor(NTU, Cr);
        expect(F).toBeGreaterThan(0);
        expect(F).toBeLessThan(1);
        //  cold stream is C_min: R = C_cold/C_hot = C_r, S = ε
        expect(closedFormF(Cr, e12)).toBeCloseTo(F, 8);
        //  hot stream is C_min: R = 1/C_r, S = ε C_r
        expect(closedFormF(1 / Cr, e12 * Cr)).toBeCloseTo(F, 8);
        //  and U·A·F·ΔT_lm (counter-current end differences) returns the 1-2 duty
        const Cmin = 2000, Cmax = Cmin / Cr, Thi = 360, Tci = 300;
        const Q = e12 * Cmin * (Thi - Tci);
        const Tho = Thi - Q / Cmin, Tco = Tci + Q / Cmax;
        expect(NTU * Cmin * F * logMean(Thi - Tco, Tho - Tci) / Q).toBeCloseTo(1, 8);
      });
    }
  it("is 1 at C_r = 0 and falls as NTU rises at C_r > 0", () => {
    for (const NTU of [0.5, 2, 5]) expect(oneTwoFactor(NTU, 0)).toBeCloseTo(1, 10);
    for (const Cr of [0.25, 0.5, 1]) {
      let prev = 1;
      for (const NTU of [0.25, 0.5, 1, 2, 4]) {
        const F = oneTwoFactor(NTU, Cr);
        expect(F, `C_r ${Cr}, NTU ${NTU}`).toBeLessThan(prev);
        prev = F;
      }
    }
  });
});
