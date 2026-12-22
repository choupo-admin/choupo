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
  FoldButton -- the one small button that hides and shows a block laid over or
  above the flowsheet: the run summary (RunSummaryStrip) and the canvas panels
  (FlowCanvas).  On a phone the two took more than half of the screen.

  `useFold` holds the state: the reader's answer, kept in state/prefs.ts, else
  folded on a narrow screen and open on a wide one.

  Draw the button at ONE place of the tree in both states, so that it is the
  same element and keeps the keyboard focus when it is pressed.
\*---------------------------------------------------------------------------*/

import { useCallback, useState } from "react";
import { Button } from "@mantine/core";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";

import { hasPanelCollapsed, loadPanelCollapsed, savePanelCollapsed, type PanelSpec } from "../state/prefs.js";
import { useCoarsePointer, useNarrowViewport } from "./methods/methodsChrome.js";

/** [open, toggle] of one foldable block. */
export function useFold(panel: PanelSpec): [boolean, () => void] {
  const narrow = useNarrowViewport();
  const [answer, setAnswer] = useState<boolean | null>(
    () => (hasPanelCollapsed(panel) ? loadPanelCollapsed(panel) : null));
  const folded = answer ?? narrow;
  const toggle = useCallback(() => {
    setAnswer(!folded);
    savePanelCollapsed(panel, !folded);
  }, [folded, panel]);
  return [!folded, toggle];
}

export function FoldButton({ id, open, onToggle, what, closedLabel = "show" }: {
  /** names the button in the page (`data-fold`) */
  id: string;
  open: boolean;
  onToggle: () => void;
  /** what it folds, for the tooltip and the accessible name */
  what: string;
  /** the word on the button while folded */
  closedLabel?: string;
}) {
  const touch = useCoarsePointer();
  const Icon = open ? IconChevronUp : IconChevronDown;
  const word = open ? "hide" : closedLabel;
  //  The accessible name contains the visible word (WCAG 2.5.3).
  const name = open ? `hide ${what}` : `show ${what}`;
  return (
    <Button data-fold={id} size="compact-xs" variant="default"
      aria-expanded={open} aria-label={name} title={name} onClick={onToggle}
      rightSection={<Icon size={12} stroke={2} aria-hidden />}
      styles={{
        root: { flexShrink: 0, ...(touch ? { height: 32, paddingInline: 10 } : {}) },
        section: { marginInlineStart: 4 },
      }}>
      {word}
    </Button>
  );
}
