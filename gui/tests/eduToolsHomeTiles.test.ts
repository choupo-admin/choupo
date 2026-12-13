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
  The EduTools home's branch accents (DEV.md 4c C374; C674 S2).
  Held: a branch card carries its accent; every section
  has an accent from the one table, no two share one, and the colours pass
  the contrast floor the credo (2.6) sets.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { EduToolsHome, indexBranches } from "../src/ui/methods/EduToolsHome.js";
import { SECTION_ACCENTS } from "../src/ui/methods/sectionAccents.js";
import { METHOD_DISCIPLINES } from "../src/ui/methods/registry.js";

const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(EduToolsHome, {})));

const lum = (h: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (a: string, b: string): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const mix = (a: string, b: string, t: number): string =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * t
    + parseInt(b.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, "0")).join("");

// C674 S2 (2026-12-12): the section tiles are gone -- the home is arranged by
// the curricular tree, not by discipline -- so the three tile tests are replaced
// by the one thing the colours still serve: a branch card carries its accent.
describe("the branch cards", () => {
  it("every branch card paints its own accent from the one table", () => {
    const { branches } = indexBranches();
    expect(branches.length).toBeGreaterThan(0);
    for (const b of branches) {
      expect(b.accent, b.id).toBeDefined();
      expect(html).toContain(`data-method-branch="${b.id}"`);
      expect(SECTION_ACCENTS[b.accent!], b.id).toBeDefined();
    }
    expect(html).not.toContain("data-method-tile=");
  });
});

describe("the accents", () => {
  const hex = /^#[0-9a-f]{6}$/;
  it("every section has one accent, from the table, and no two share one", () => {
    expect(Object.keys(SECTION_ACCENTS).sort()).toEqual([...METHOD_DISCIPLINES].sort());
    for (const scheme of ["light", "dark"] as const) {
      const vals = METHOD_DISCIPLINES.map((d) => SECTION_ACCENTS[d][scheme]);
      for (const v of vals) expect(v).toMatch(hex);
      expect(new Set(vals).size).toBe(vals.length);
    }
  });
  it("does not use the reserved phase colours", () => {
    const phase = ["#1971c2", "#c2255c", "#2b8a3e"];
    for (const d of METHOD_DISCIPLINES) {
      expect(phase).not.toContain(SECTION_ACCENTS[d].light);
      expect(phase).not.toContain(SECTION_ACCENTS[d].dark);
    }
  });
  it("marks hold 3:1 on the page, tile text holds 4.5:1 on the hovered tint", () => {
    for (const d of METHOD_DISCIPLINES) {
      const { light, dark } = SECTION_ACCENTS[d];
      expect(ratio(light, "#ffffff"), `${d} light mark`).toBeGreaterThanOrEqual(3);
      expect(ratio(dark, "#121a1c"), `${d} dark mark`).toBeGreaterThanOrEqual(3);
      expect(ratio("#000000", mix(light, "#ffffff", 0.24)), `${d} light tile`).toBeGreaterThanOrEqual(4.5);
      expect(ratio("#e8f2f2", mix(dark, "#121a1c", 0.24)), `${d} dark tile`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
