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
  FamilyFigure -- the figure on a family's card of the EduTools entry page
  (BACKLOG C535 item 3).  It prints the recorded drawing as it stands (inline
  SVG inside the closed grammar of familyFigureGrammar.ts; familyFigure()
  returns nothing for a drawing outside it), then what a drawing of this size
  cannot hold: the caption, what each axis spans with its unit, and the case
  and the engine commit of the run.  Colors come from the page by class
  (theme-overrides.css, `.fam-fig`): the two curves take two colors of the
  plot palette and differ also in line (solid, dashed).
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";
import { FAMILY_FIGURES, axisWords, familyFigure } from "./familyFigures.js";

export function FamilyFigure({ family }: { family: string }): JSX.Element | null {
  const fig = familyFigure(family);
  if (!fig) return null;
  return (
    <Box component="figure" data-method-family-figure={family} className="choupo-fam-figure">
      <Box className="choupo-fam-figure-plot" dangerouslySetInnerHTML={{ __html: fig.svg }} />
      <Box component="figcaption" style={{ flex: "1 1 260px", minWidth: 0, maxWidth: 620 }}>
        <Text size="sm" data-method-family-figure-caption="">{fig.caption}</Text>
        <Text size="xs" c="dimmed" mt={4} data-method-family-figure-axes="">
          Across: {axisWords(fig.x)}. Up: {axisWords(fig.y)}.
        </Text>
        <Text size="xs" c="dimmed" data-method-family-figure-run="">
          A recorded run of the case <code>{fig.case.split("/").pop()}</code>, engine {FAMILY_FIGURES.engineCommit}.
        </Text>
      </Box>
    </Box>
  );
}
