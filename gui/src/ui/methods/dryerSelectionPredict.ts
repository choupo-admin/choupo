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
  dryerSelectionPredict -- the one prediction of the Choose chapter (C535 S7,
  docs/design/c535-drying-pilot.md section 3.3).  The tree's own answer for the
  four inputs the question states is the "observed" option: an ORDERING of the
  books' rules (`recommend`, dryerSelection.ts), never physics.  Nothing here
  is a number of the engine: the answer is a reference, and the page says so.
\*---------------------------------------------------------------------------*/

import { DEFAULT_INPUTS, recommend, type DryerId, type Inputs } from "./dryerSelection.js";

/** The inputs the question states: a sugar solution, continuous, large, medium heat. */
export const CHOOSE_QUESTION_INPUTS: Inputs = {
  ...DEFAULT_INPUTS, feed: "solution", heat: "medium", scale: "large", mode: "continuous",
};

/** The four types the question offers, in display order. */
export const CHOOSE_OPTION_IDS: readonly DryerId[] = ["tray", "rotary", "spray", "fluidBed"];

export const CHOOSE_PREDICTIONS = [
  {
    id: "choose-type",
    q: "A sugar solution must become a powder, continuously, at a large scale, and the sugar tolerates moderate heat.  Which type do the books point to first?",
    options: ["A tray dryer", "A rotary dryer", "A spray dryer", "A fluidised-bed dryer"],
    why: "The books' tree, applied to the four answers the question states: the first type its rule names, with the page it reads at.",
  },
] as const;

/** The option the tree supports, or null when its first pick is not among the four. */
export function observedChoice(): number | null {
  const first = recommend(CHOOSE_QUESTION_INPUTS).picks[0];
  const i = first === undefined ? -1 : CHOOSE_OPTION_IDS.indexOf(first);
  return i >= 0 ? i : null;
}
