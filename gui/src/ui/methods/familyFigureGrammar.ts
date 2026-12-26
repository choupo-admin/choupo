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
  familyFigureGrammar -- the CLOSED grammar of a family card's figure (BACKLOG
  C535 item 3; docs/design/c535-the-door.md section 4).

  A figure is stored as SVG text (familyFiguresRecorded.json, written by
  bin/curate/c535_family_figures.py) and printed into the page as it stands.
  Text that is printed as markup must not be able to carry a script, a link,
  a style or a color: so the text is accepted only when it is exactly

    <svg class="fam-fig" viewBox="0 0 240 135" role="img" aria-label="...">
      <title>...</title>
      <polyline class="fig-frame|fig-a|fig-b|fig-guide" points="x,y x,y ..."/>
      <line class="fig-frame|fig-guide" x1= y1= x2= y2=/>
      <circle class="fig-mark" cx= cy= r=/>
    </svg>

  with every number written with one decimal, inside the box, and no other
  element, attribute or character.  This file is the ONE home of the rule:
  the entry page refuses to print a figure it rejects, the artifact generator
  (bin/curate/method_tools.mjs) refuses to publish one, and the test
  tests/familyFigures.test.ts holds the recording to it.  No import, so the
  generator can read it alone.
\*---------------------------------------------------------------------------*/

/** The drawing's box, the same for every figure. */
export const FAMILY_FIGURE_BOX = { width: 240, height: 135 } as const;

const NUM = String.raw`\d{1,3}\.\d`;
const WORDS = String.raw`[^<>&"]{1,400}`;
const HEAD = new RegExp(
  `^<svg class="fam-fig" viewBox="0 0 ${FAMILY_FIGURE_BOX.width} ${FAMILY_FIGURE_BOX.height}" role="img" aria-label="(${WORDS})">`
  + `<title>(${WORDS})</title>`);
const ELEMENT = new RegExp(
  `^(?:<polyline class="(?:fig-frame|fig-a|fig-b|fig-guide)" points="${NUM},${NUM}(?: ${NUM},${NUM})+"/>`
  + `|<line class="(?:fig-frame|fig-guide)" x1="${NUM}" y1="${NUM}" x2="${NUM}" y2="${NUM}"/>`
  + `|<circle class="fig-mark" cx="${NUM}" cy="${NUM}" r="${NUM}"/>)`);
const TAIL = "</svg>";

/** Null when `svg` is inside the closed grammar; else the reason, in words. */
export function familyFigureFault(svg: unknown): string | null {
  if (typeof svg !== "string") return "the figure is not text";
  const head = HEAD.exec(svg);
  if (!head) return "the figure does not open with the fixed <svg> tag and a <title>";
  if (head[1] !== head[2]) return "the aria-label and the <title> differ";
  if (!svg.endsWith(TAIL)) return "the figure does not end with </svg>";
  let rest = svg.slice(head[0].length, svg.length - TAIL.length);
  let n = 0;
  while (rest.length > 0) {
    const m = ELEMENT.exec(rest);
    if (!m) return `element ${n + 1} is outside the grammar: ${rest.slice(0, 60)}`;
    rest = rest.slice(m[0].length);
    n += 1;
  }
  if (n === 0) return "the figure draws nothing";
  // Every coordinate inside the box (pairs and single attributes alike: a
  // value past the width is refused wherever it stands, the radius included).
  for (const v of svg.slice(head[0].length).match(/\d+\.\d/g) ?? [])
    if (Number(v) > FAMILY_FIGURE_BOX.width) return `the coordinate ${v} is outside the box`;
  return null;
}
