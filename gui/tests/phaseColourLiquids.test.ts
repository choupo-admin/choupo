// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  C555: a stream the solver publishes with a second liquid (`organicLiquid`)
//  gets its own semantic phase colour; the GUI never infers it.
import { describe, it, expect } from "vitest";
import {
  classifyPhase, phaseColors, PHASE_ORDER, PHASE_GLYPH, PHASE_LABEL, hasSecondLiquid,
  type PhaseKind,
} from "../src/ui/plotting/palette";

const base = { F: 1, F_mass: 10 };
const org = { butanol: 0.2 };

describe("two-liquid and three-phase colour", () => {
  it("classifies from the published state", () => {
    expect(classifyPhase({ ...base, vf: 0, organicLiquid: org })).toBe("twoLiquid");
    expect(classifyPhase({ ...base, vf: 0.3, organicLiquid: org })).toBe("threePhase");
    expect(classifyPhase({ ...base, vf: 0.3 })).toBe("twoPhase");
    expect(classifyPhase({ ...base, vf: 0 })).toBe("liquid");
    expect(classifyPhase({ ...base, vf: 1, organicLiquid: org })).toBe("vapour");
    expect(classifyPhase({ ...base, vf: 0, organicLiquid: {} })).toBe("liquid");
    expect(classifyPhase({ ...base, vf: 0, organicLiquid: { a: 0 } })).toBe("liquid");
    expect(hasSecondLiquid({ organicLiquid: org })).toBe(true);
  });
  it("solids still win", () => {
    expect(classifyPhase({ ...base, F_solid_mass: 1, vf: 0, organicLiquid: org })).toBe("slurry");
  });
  it("every kind has a label, glyph and a distinct colour in every scheme", () => {
    for (const scheme of ["default", "cvd-safe"] as const)
      for (const ui of ["light", "dark"] as const) {
        const m = phaseColors(scheme, ui);
        const kinds = Object.keys(m) as PhaseKind[];
        expect(new Set(kinds)).toEqual(new Set(PHASE_ORDER));
        expect(new Set(Object.values(m)).size).toBe(kinds.length);
        for (const k of kinds) {
          expect(PHASE_LABEL[k]).toBeTruthy();
          expect(PHASE_GLYPH[k]).toBeTruthy();
        }
      }
  });
});
