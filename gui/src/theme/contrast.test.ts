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

// The TypeScript contrast() must equal bin/curate/gen_theme.py's on a fixed table
// the generator writes (contrastFixture.generated.json): one expected table (C579 S3).
import { describe, it, expect } from "vitest";
import { contrast } from "./themeState";
import fixture from "./contrastFixture.generated.json";
import { inkVar, ink } from "./inks";

describe("contrast parity with gen_theme.py", () => {
  it("has 20 pairs", () => expect(fixture.pairs.length).toBe(20));
  for (const p of fixture.pairs) {
    it(`${p.a} on ${p.b}`, () => expect(Math.abs(contrast(p.a, p.b) - p.ratio)).toBeLessThan(1e-9));
  }
});

describe("inks", () => {
  it("every semantic kind has a CSS var and a hex", () => {
    for (const k of Object.keys(inkVar) as (keyof typeof inkVar)[]) {
      expect(inkVar[k]).toBe(`var(--choupo-${k})`);
      expect(ink(k)).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
