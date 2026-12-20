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
  glassBedKnobs (C705, design section 4): the two feed knobs of the glass
  adsorption column, each with its range, written as scalar overrides of
  tutorials/batch/adsorber/batch31_glass_bed_packings (case/glassBed.ts
  `feedOverrides`).  A table of numbers and words: no physics.

  THE RANGES ARE THE ENGINE'S ANSWERING RANGE (measured natively with
  choupoBatch on the primary build, 2026-12-20, every corner of the box and the
  edges below it; the case's window is endTime 4260 s):
    u 0.05-0.15 m/s x CO2 0.10-0.30: all four corners exit 0, the 5, 50 and
      95 % times published, mass closure 1e-13 or better.
    below the box the engine still exits 0 but the feed has not reached 95 %
      of itself at 4260 s, so the run publishes no t_breakthrough_95pct_CO2 and
      the page's readout (which needs it) would have nothing to show:
      u 0.02, CO2 0.05  -> t_st 12313 s, no breakthrough in the window;
      u 0.02, CO2 0.30  -> t_st 4831 s, none;  u 0.04, CO2 0.10 -> t_st 4700 s,
      none;  u 0.03, CO2 0.15 -> t_st 5068 s, none.
    The design's 0.02-0.15 m/s and 0.05-0.30 are therefore narrowed to the box
    above until the case carries a longer window (a case change, not a page one).
\*---------------------------------------------------------------------------*/

import { CASE_FEED, type FeedKnobs } from "../../case/glassBed.js";

export interface GlassFeedKnob {
  id: "u" | "yCO2";
  /** the field of FeedKnobs it sets */
  field: keyof FeedKnobs;
  label: string;
  unit: string;
  min: number;
  max: number;
  def: number;
  step: number;
}

export const GLASS_FEED_KNOBS: readonly GlassFeedKnob[] = [
  { id: "u", field: "u_m_s", label: "Superficial velocity", unit: "m/s",
    min: 0.05, max: 0.15, def: CASE_FEED.u_m_s, step: 0.01 },
  { id: "yCO2", field: "yCO2", label: "CO2 in the feed (mole fraction; N2 is the rest)", unit: "1",
    min: 0.10, max: 0.30, def: CASE_FEED.yCO2, step: 0.01 },
];

/** A feed from the two slider values, each clamped into its range and
 *  rounded to its step (so a slider's float tail never reaches a dictionary). */
export function feedFromKnobs(values: { [id: string]: number }): FeedKnobs {
  const out: FeedKnobs = { ...CASE_FEED };
  for (const k of GLASS_FEED_KNOBS) {
    const v = values[k.id];
    if (v === undefined || !Number.isFinite(v)) continue;
    out[k.field] = Number(Math.min(k.max, Math.max(k.min, v)).toFixed(4));
  }
  return out;
}
