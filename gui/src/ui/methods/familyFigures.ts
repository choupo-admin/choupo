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
  familyFigures -- the figure that a family's card shows on the EduTools entry
  page (BACKLOG C535 item 3; docs/design/c535-the-door.md section 4).

  ZERO PHYSICS IN TYPESCRIPT.  Each figure is a RECORDING of an engine run that
  one of the family's own chapters makes, written with its drawing by
  bin/curate/c535_family_figures.py into familyFiguresRecorded.json.  This file
  reads the recording, keyed by the family's id, and says in words what the
  two axes span.  A family that has no recording has no figure.
\*---------------------------------------------------------------------------*/

import recorded from "./familyFiguresRecorded.json";
import { familyFigureFault } from "./familyFigureGrammar.js";

export interface FigureAxis { quantity: string; unit: string; min: number; max: number }
export interface FigureCurve {
  class: string; name: string; xColumn: string; yColumn: string;
  xFactor: number; yFactor: number; xShift: number; x: number[]; y: number[];
}
export interface FigureHeld { golden: string[]; value: number; shows: string }
export interface FamilyFigureRecord {
  chapters: string[]; case: string; binary: string; changed: string[]; caption: string;
  x: FigureAxis; y: FigureAxis; curves: FigureCurve[];
  guides: { x1: number; y1: number; x2: number; y2: number }[];
  marks: { x: number; y: number }[];
  held: FigureHeld[]; svg: string;
}
export interface FamilyFiguresFile {
  about: string; engineCommit: string;
  frame: { width: number; height: number; left: number; right: number; top: number; bottom: number };
  figures: Record<string, FamilyFigureRecord>;
}

export const FAMILY_FIGURES: FamilyFiguresFile = recorded as FamilyFiguresFile;

/** The figure of a family (by the id of its tree node), or null: no recording,
 *  or a drawing outside the closed grammar, which is never printed. */
export function familyFigure(familyId: string): FamilyFigureRecord | null {
  const f = Object.prototype.hasOwnProperty.call(FAMILY_FIGURES.figures, familyId)
    ? FAMILY_FIGURES.figures[familyId] : undefined;
  return f && familyFigureFault(f.svg) === null ? f : null;
}

/** A number of an axis as the card prints it (at most 4 significant digits). */
const shown = (v: number): string => String(Number(v.toPrecision(4)));

/** What one axis spans, in words: "time, 0 to 3000 s". */
export function axisWords(a: FigureAxis): string {
  return `${a.quantity}, ${shown(a.min)} to ${shown(a.max)}${a.unit ? ` ${a.unit}` : ""}`;
}
