// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The worked solutions of the four problems of the glass adsorption column
 *  (glassAdsorberLesson.ts, GLASS_ADSORBER_PROBLEMS).  Every number is read
 *  from the engine's run of the packing (case/glassBed.ts, the one home) or is
 *  a division or a product of two of them, marked "page" by the tool.  No
 *  physics is evaluated here.  Problem 4 reads the recorded positions of the zone
 *  (glassZoneFigures.tsx), so it needs no run.
 */
import {
  GLASS_BED_LENGTH_M, fmtFrontSpeed, fmtMillimetres, fmtPa, fmtPercent, fmtSeconds, predictionAnswer, type GlassBedRun,
} from "../../case/glassBed.js";

import { ZONE_T, zoneBed, zoneTravel } from "./glassZoneFigures.js";

export interface ProblemSolution { lines: string[]; error: string }

const r3 = (v: number): string => v.toFixed(3);
const r2 = (v: number): string => v.toFixed(2);
const r1 = (v: number): string => v.toFixed(1);

/** Problem 4, from the recorded positions of the two zones. */
export function zoneProblemSolution(): ProblemSolution {
  const b = zoneTravel(zoneBed("beads13X_1mm")), a = zoneTravel(zoneBed("beads13X_4mm")), bed = zoneBed("beads13X_1mm");
  const m1 = (v: number): string => (1000 * v).toFixed(1), dt = ZONE_T[1] - ZONE_T[0];
  const speed = (v: number): string => `${m1(v * dt)} mm / ${dt} s = ${fmtFrontSpeed(v)}`;
  return {
    lines: [
      `Length of the zone, leading edge less trailing edge: ${m1(b.at[0].leading)} - ${m1(b.at[0].trailing)} = ${m1(b.at[0].length)} mm at ${ZONE_T[0]} s, and ${m1(b.at[1].leading)} - ${m1(b.at[1].trailing)} = ${m1(b.at[1].length)} mm at ${ZONE_T[1]} s.`,
      `Velocity of the trailing edge: ${speed(b.vTrailing)}.  Of the leading edge: ${speed(b.vLeading)}.`,
      `Velocity of the stoichiometric front: 500 mm / ${fmtSeconds(bed.tst)} = ${fmtFrontSpeed(b.vFront)}.  Both edges are within ${fmtPercent(1 - Math.min(b.vTrailing, b.vLeading) / b.vFront)} of it.`,
      `Length from the outlet: ${fmtFrontSpeed(b.vFront)} x (${bed.t95.toFixed(0)} - ${bed.t5.toFixed(0)}) s = ${m1(b.lengthFromOutlet)} mm, ${fmtPercent(b.lengthFromOutlet / b.at[1].length - 1)} more than the length read inside the bed; about five cells carry this zone, and that is what the reading is worth.`,
      `The zone of the 1 mm beads has settled: in ${dt} s it grew by ${m1(b.at[1].length - b.at[0].length)} mm.  That of the 4 mm beads grew by ${m1(a.at[1].length - a.at[0].length)} mm in the same time, its leading edge running ahead of the stoichiometric front and its trailing edge behind it: it was still opening, slowly.`,
    ],
    error: "Taking the velocity of the gas for the velocity of the zone.  The gas crosses the bed in a few seconds; the zone takes "
      + "the better part of an hour, because it moves only as fast as the solid is loaded.",
  };
}

/** The runs of the first three problems: the 4 mm beads, the 1 mm beads, the 0.2 mm powder. */
export interface ProblemRuns { b4: GlassBedRun; b1: GlassBedRun; powder: GlassBedRun }

export function glassProblemSolutions(runs: ProblemRuns): Readonly<Record<number, ProblemSolution>> {
  const { b4, b1, powder } = runs;
  const a = b4.readout, b = b1.readout, w = powder.readout;
  const ans = predictionAnswer(b4, b1);
  const names: [string, string] = ["the 4 mm bed", "the 1 mm bed"];
  const word = (x: "a" | "b" | "same"): string => (x === "same" ? "neither" : x === "a" ? names[0] : names[1]);
  const sameCap = Math.abs(a.tStoichiometric_s - b.tStoichiometric_s) < 1e-6 * a.tStoichiometric_s;
  const L = GLASS_BED_LENGTH_M;
  return {
    1: {
      lines: [
        `Breakthrough time t_5: ${fmtSeconds(a.tBreakthrough_s)} (4 mm) and ${fmtSeconds(b.tBreakthrough_s)} (1 mm); ratio 1 mm over 4 mm = ${r3(b.tBreakthrough_s / a.tBreakthrough_s)}.  First to break through: ${word(ans.firstToBreak)}.`,
        `Pressure drop, first cell center to outlet: ${fmtPa(a.pressureDrop_Pa)} (4 mm) and ${fmtPa(b.pressureDrop_Pa)} (1 mm); ratio = ${r1(b.pressureDrop_Pa / a.pressureDrop_Pa)}.  Costs more pressure: ${word(ans.morePressure)}.`,
        `Stoichiometric time t_st: ${fmtSeconds(a.tStoichiometric_s)} and ${fmtSeconds(b.tStoichiometric_s)}: ${sameCap ? "the same, so the two beds hold the same CO2; the particle does not change the capacity" : "different, so the two beds do not hold the same CO2"}.`,
        `What changes is how much of that capacity is used when the front reaches the outlet: ${fmtPercent(a.capacityUsed)} (4 mm) against ${fmtPercent(b.capacityUsed)} (1 mm).`,
      ],
      error: "Expecting the finer bed to hold more CO2.  The stoichiometric time is the same: the finer particle "
        + "only makes the front narrower, so the bed breaks through later, and it pays for it in pressure drop.",
    },
    2: {
      lines: [
        `Capacity used = t_5 / t_st: ${fmtSeconds(a.tBreakthrough_s)} / ${fmtSeconds(a.tStoichiometric_s)} = ${fmtPercent(a.capacityUsed)} (4 mm); ${fmtSeconds(b.tBreakthrough_s)} / ${fmtSeconds(b.tStoichiometric_s)} = ${fmtPercent(b.capacityUsed)} (1 mm).`,
        `L_UB = L (1 - t_5 / t_st) with L = ${r2(L)} m: ${fmtMillimetres(a.lub_m)} (4 mm) and ${fmtMillimetres(b.lub_m)} (1 mm).`,
        `The finer particle shortens the unused length by ${r1(1000 * (a.lub_m - b.lub_m))} mm, ${fmtPercent(1 - b.lub_m / a.lub_m)} of the 4 mm bed's.`,
      ],
      error: "Using t_5 / t_st as the length of unused bed.  That ratio is the fraction of the capacity used; the unused "
        + "length is the rest of it times the bed length.",
    },
    3: {
      lines: [
        `Powder: t_5 = ${fmtSeconds(w.tBreakthrough_s)}, t_st = ${fmtSeconds(w.tStoichiometric_s)}; capacity used = ${fmtPercent(w.capacityUsed)}; L_UB = ${fmtMillimetres(w.lub_m)} (4 mm bed: ${fmtMillimetres(a.lub_m)}).`,
        `Pressure drop, first cell center to outlet: ${fmtPa(w.pressureDrop_Pa)}; over the bed length of ${r2(L)} m = ${fmtPa(w.pressureDrop_Pa / L)} per m (the reading is half a cell short of the inlet face, so this is slightly low).`,
        `As a fraction of the outlet pressure (${r1(w.pOut_Pa / 1000)} kPa): ${fmtPercent(w.pressureDrop_Pa / w.pOut_Pa)}.`,
        `Against the 4 mm bed the powder gains ${r1(1000 * (a.lub_m - w.lub_m))} mm of unused length and costs ${r1(w.pressureDrop_Pa / a.pressureDrop_Pa)} times the pressure drop.`,
      ],
      error: "Judging a packing by the front alone.  The powder has the narrowest front and the largest pressure "
        + "drop; a blower must supply that drop for the whole life of the bed, and a bed of grains below a "
        + "millimeter also fluidizes, channels and clogs, which the engine's one-dimensional gas bed does not show.",
    },
  };
}
