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

import { createTheme, Tooltip, type MantineColorsTuple } from "@mantine/core";
import { DEFAULT_PALETTE, MANTINE_TUPLES } from "./theme/mantine.generated";

// The accent (cyan-leaning teal) and the graphite-teal dark scale are DATA now:
// gui/src/theme/tokens.json -> mantine.generated.ts (C579).  Original Choupo's
// tuples are exactly the ones this file carried; the surface map (dark-8 canvas,
// dark-7 panels, dark-6 blocks, dark-4/5 borders) is unchanged.
const accent: MantineColorsTuple = MANTINE_TUPLES[DEFAULT_PALETTE].accent as unknown as MantineColorsTuple;
const graphite: MantineColorsTuple = MANTINE_TUPLES[DEFAULT_PALETTE].dark as unknown as MantineColorsTuple;

export const theme = createTheme({
  primaryColor: "accent",
  primaryShade: { light: 6, dark: 4 },
  // The accent is a LIGHT cyan; white text on a filled accent button washes out
  // (dark-mode fill accent[4] #26c6da + white ≈ 1.8:1).  autoContrast flips the
  // filled text to BLACK when the fill is "light".  CAVEAT (Mantine internals):
  // the variant resolver computes this ONCE, scheme-independently, from the
  // *light* primaryShade (parse-theme-color passes colorScheme||"light"), so a
  // threshold tuned per-scheme does NOT work.  We therefore put the threshold
  // BELOW both fills so the accent always reads as "light" → BLACK text in BOTH
  // modes (consistent, ~8-12:1):
  //   accent[6] #00acc1 L≈0.33   accent[4] #26c6da L≈0.46   → both > 0.25
  autoContrast: true,
  luminanceThreshold: 0.25,
  colors: { accent, dark: graphite },
  defaultRadius: "md",
  fontFamily:
    "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  fontFamilyMonospace:
    "'JetBrains Mono', 'Fira Code', Menlo, Monaco, Consolas, monospace",
  headings: {
    fontWeight: "600",
  },
  //  A TOAST'S CLOSE BUTTON HAS A NAME (DEV.md 4c C168 slice 2): Mantine
  //  draws it as an icon with none -- the audit's one unnamed control on the
  //  plant after a run.
  components: {
    //  A TOOLTIP NEVER COVERS A POPOVER (walk-through 2026-12-01: the hover
    //  tooltip of the model menu sat on top of the open gamma-model popover).
    //  Mantine gives Tooltip and Popover the same z-index (300) and the later
    //  mount wins; one step under the popover settles it for every surface.
    Tooltip: Tooltip.extend({ defaultProps: { zIndex: 299 } }),
    Notification: { defaultProps: { closeButtonProps: { "aria-label": "Dismiss this message" } } },
  },
});
