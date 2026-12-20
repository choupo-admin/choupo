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
  solventScreenSeed -- the way INTO the solvent-screen chapter from the Explorer.

  The convention is the psychrometric chart's: the Explorer opens the tool in a
  new tab (`openAppTab(toolsTabSearch(id) + extra)`) and the tool reads its
  preset from the address (`?carrier=&condensable=`).  Here the extra key is
  `&solute=<component name>`.  Pure string and list functions, so the node
  test runner pins them without a window.
\*---------------------------------------------------------------------------*/

import { toolsTabSearch } from "../openInTab.js";
import { metaByName, type ComponentMeta } from "../../case/catalogue.js";

/** The component the Explorer's selection offers to the screen, or null.
 *  One selected component whose record declares a Hansen triple; anything else gets no link. */
export function screenSoluteFor(selected: readonly string[], catalogue: readonly ComponentMeta[]): string | null {
  if (selected.length !== 1) return null;
  const name = selected[0]!;
  return metaByName(name, catalogue as ComponentMeta[])?.hasHansen ? name : null;
}

/** The address of the solvent-screen tab with `solute` preselected. */
export function solventScreenSearch(solute: string): string {
  return `${toolsTabSearch("solvent-screen")}&solute=${encodeURIComponent(solute)}`;
}

/** The solute an address asks for, "" when it names none. */
export function soluteInSearch(search: string): string {
  try { return new URLSearchParams(search).get("solute") ?? ""; } catch { return ""; }
}

/** The Explorer link's text for `solute`. */
export function screenLinkLabel(solute: string): string {
  return `Choose a solvent for ${solute}`;
}
