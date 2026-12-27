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
  originKinds -- WHERE A NUMBER ON AN EDUTOOL CAME FROM, the five words and
  what each one means (DEV.md 4c C112, points 15 and 18).

  An external review asked that every result an EduTool shows say whether
  the C++ engine or the page computed it.  The commander's ruling on the
  scope: a visible ORIGIN mark per value, or per panel where every value
  shares one -- NOT a per-value provenance sheet across sixty pages.  So
  there are exactly five origins, and a panel names the ones its numbers
  have:

    engine      computed by Choupo's C++ engine.  On these pages that is
                either a run of the page's witness case in this browser
                (WebAssembly) or the recorded run of a named case.  Which of
                the two a panel is says in its mark's note.
    page        computed ON THIS PAGE -- by its own TypeScript, or as
                arithmetic written out in it -- from numbers shown on it: a
                closed form a reader can redo by hand.  It is not the engine
                and must never look like it.
    reference   read from a cited source -- a paper, a standard, a data
                sheet, a book -- and not computed anywhere in Choupo.
    assumption  an INPUT: a value the reader sets (a slider, a field) or
                the example's author declared.  Not a result.
    simulation  a RECORDED simulation of a model gas (discs, spheres or a
                pair of molecules), checked against theory.  It is not the
                engine and not a closed form: a program run once, whose
                positions and counts the page replays.

  The words are deliberately plain, and the list is CLOSED: another origin
  is a decision about what a student is told, not a refactor.  The fifth was
  such a decision (BACKLOG C1088, 2026-12-27): a moving drawing of colliding
  discs is a result, no formula on the page gives it, and calling it
  "engine" would be false.

  This module is pure (no JSX, no React) because the registry imports it,
  and the registry is transpiled and imported by bin/curate/method_tools.mjs
  to publish the homepage's tool list -- which now carries each tool's
  origins, so the homepage's claim about what the EduTools compute is
  derived from the same declarations the pages draw.
\*---------------------------------------------------------------------------*/

export const ORIGIN_KINDS = ["engine", "page", "reference", "assumption", "simulation"] as const;

export type OriginKind = typeof ORIGIN_KINDS[number];

/** What each word means, in the sentence the legend prints.  ONE home: the
 *  in-app legend and the tooltip of every mark read it. */
export const ORIGIN_MEANING: Readonly<Record<OriginKind, string>> = {
  engine: "computed by Choupo's C++ engine -- run in this browser "
    + "(WebAssembly) on the page's witness case, or the recorded run of a "
    + "named case",
  page: "computed on this page -- by its own TypeScript, or as arithmetic "
    + "written out on it -- from numbers shown there: a closed form that can "
    + "be redone by hand; not the engine",
  reference: "read from a cited source (a paper, a standard, a data sheet), "
    + "not computed in Choupo",
  assumption: "an input -- a value set with a control, or one the "
    + "example's author declared -- not a result",
  simulation: "a recorded simulation of a model gas (discs, spheres or a pair "
    + "of molecules), checked against theory; not the engine",
};

/** The mark's colour per origin (Mantine palette names).  Distinct hues, and
 *  the WORD is always printed beside the colour: colour does not survive a
 *  greyscale print or a colour-blind reader. */
export const ORIGIN_COLOR: Readonly<Record<OriginKind, string>> = {
  engine: "teal",
  page: "violet",
  reference: "orange",
  assumption: "gray",
  simulation: "pink",
};

/** THE STUDENT'S WORDS (DEV.md 4c C535, S3).  What the visible badge reads
 *  where the family is switched on (see STUDENT_WORDS_FAMILIES).  Display
 *  only: `data-origin`, the registry's `origins` and the five kinds above do
 *  not change.  An engine mark WITHOUT a `run` reads this neutral phrase;
 *  with one it reads "computed now by Choupo" or "stored result of case". */
export const ORIGIN_WORDS: Readonly<Record<OriginKind, string>> = {
  engine: "computed by Choupo",
  page: "see the arithmetic",
  reference: "reference value",
  assumption: "assumed",
  simulation: "recorded simulation",
};

/** The families whose pages speak the student's words: the pilot (Drying),
 *  then each family as it becomes handbook chapters, so that every handbook
 *  chapter wears the same top (C535 rollout, 2026-12-06, delegated by the
 *  owner after he saw Drying: Heat).  Every other family renders the kind
 *  names exactly as before. */
export const STUDENT_WORDS_FAMILIES: readonly string[] = ["drying", "heat", "pressure-and-flow", "absorption-extraction", "adsorption", "distillation", "mixtures", "phase-equilibrium",
  //  C674 (2026-12-12): the nodes that took pages of the pilot families with them, or that were
  //  carved from them: the equations of state (two-roots left phase-equilibrium), the exergy
  //  chapter and the energy integration (both left heat).
  "equations-of-state", "exergy", "energy-integration",
  //  2026-12-22: the cycles and the optimisation chapters, all handbook chapters now.
  "pure-fluids-cycles", "optimisation"];

export type OriginWordsMode = "kinds" | "words";

/** The mode for a family id (null = a tool in no family): "kinds" unless the
 *  family is on the pilot list. */
export function originWordsMode(familyId: string | null | undefined): OriginWordsMode {
  return familyId != null && STUDENT_WORDS_FAMILIES.includes(familyId) ? "words" : "kinds";
}

/** An engine mark's run, told apart as the student needs it: a value a
 *  control updates ("live", computed now in this browser) against one that
 *  belongs to a stored run ("recorded", it does not move with the controls).
 *  Not a fifth origin: both are the engine. */
export type EngineRun =
  | { mode: "live"; case: string; responds?: readonly string[]; busy?: boolean;
      runKey?: string | number }
  | { mode: "recorded"; case: string; commit: string;
      /** set where the page's controls choose WHICH stored run is shown, in the student's words */
      chosenBy?: string };
