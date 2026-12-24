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
  MinlpPointer -- the list of links that the chapter `optimizers` keeps in place
  of its former group on integer decisions (BACKLOG C1059).  Each row names an
  old section and opens the section of `minlp` that now holds its subject.
\*---------------------------------------------------------------------------*/

import { Anchor, Box, Text } from "@mantine/core";

import { jumpWithReturn } from "./ConceptLink.js";
import { chapterSlug } from "./chapters.js";
import { MINLP_STEPS, PROBLEMS_TITLE } from "./minlpLesson.js";

/** What the reader looks for, the section of `minlp` that holds it (0 is the last one, recall and problems), and the old address in `optimizers`. */
export const MINLP_POINTERS: readonly { about: string; to: number; old: string }[] = [
  { about: "what the class of problem is", to: 2, old: "what-a-mixed-integer-nonlinear-program-is" },
  { about: "a column written with 12.5 stages", to: 2, old: "why-half-a-tray-cannot-be-simulated" },
  { about: "the relaxed problem and its bound", to: 3, old: "a-continuous-stand-in-the-relaxation" },
  { about: "the search over several integers (optim17)", to: 7, old: "searching-several-integer-variables" },
  { about: "the column of 1993 (optim14)", to: 8, old: "the-column-of-1993-how-much-of-the-space-was-visited" },
  { about: "what the last line of a run proves", to: 9, old: "what-the-end-of-a-run-certifies" },
  { about: "recall questions and problems", to: 0, old: "recall-and-what-the-integer-answers-are-worth" },
];

export const pointerTitle = (to: number): string => (to === 0 ? PROBLEMS_TITLE : MINLP_STEPS.find((s) => s.n === to)!.title);

export function MinlpPointer(): JSX.Element {
  return (
    <Box data-minlp-pointer="">
      {MINLP_POINTERS.map((p) => (
        <Text size="sm" key={p.old} mb={4} data-pointer={p.old}>
          {p.about}:{" "}
          <Anchor component="button" type="button" size="sm" style={{ textAlign: "left" }}
            onClick={(e: React.MouseEvent<HTMLElement>) => jumpWithReturn(e.currentTarget, "minlp", chapterSlug(pointerTitle(p.to)))}>
            {pointerTitle(p.to)}
          </Anchor>
        </Text>
      ))}
    </Box>
  );
}
