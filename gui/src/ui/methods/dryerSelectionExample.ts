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
  dryerSelectionExample -- Example 1 of the chapter Selection of dryers (C535,
  docs/design/c535-handbook-chapter.md): a sugar solution dried to a powder,
  worked through the selection tree.  It was the page's prediction before the
  handbook form; it is now a worked example and asks nothing.  The answer is
  an ORDERING of the books' rules (`recommend`, dryerSelection.ts), never
  physics: nothing here is a number of the engine, and the page says so.
\*---------------------------------------------------------------------------*/

import {
  DEFAULT_INPUTS, DRYERS, DRYER_IDS, recommend,
  type DryerId, type FeedFit, type Inputs, type Result,
} from "./dryerSelection.js";

/** The duty of the example: a sugar solution, continuous, above 1 t/h, a product limit between 30 and 75 degC. */
export const EXAMPLE_INPUTS: Inputs = {
  ...DEFAULT_INPUTS, feed: "solution", heat: "medium", scale: "large", mode: "continuous",
};

/** What the tree returns for the example's four answers. */
export const exampleResult = (): Result => recommend(EXAMPLE_INPUTS);

export interface FeedStep { id: DryerId; fit: FeedFit }

/** The first question of the tree, applied to the nine types: what each
 *  type's feed-form entry says of the example's feed (the books' entry, with
 *  its source), in the page's order of the types. */
export function exampleFeedStep(): FeedStep[] {
  const f = EXAMPLE_INPUTS.feed;
  if (f === "sheet") return [];
  return DRYER_IDS.map((id) => ({ id, fit: DRYERS[id].feed[f] }));
}
