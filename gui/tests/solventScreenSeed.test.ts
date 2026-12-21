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


import { describe, expect, it } from "vitest";
import { CATALOGUE } from "../src/case/catalogue.js";
import { screenLinkLabel, screenSoluteFor, solventScreenSearch, soluteInSearch } from "../src/ui/methods/solventScreenSeed.js";

describe("the Explorer's way into the solvent screen", () => {
  const withHansen = CATALOGUE.filter((m) => m.hasHansen).map((m) => m.name);
  const without = CATALOGUE.filter((m) => !m.hasHansen).map((m) => m.name);

  it("reads the Hansen block from the records", () => {
    expect(withHansen).toContain("acetone");
    //  the standard polystyrene record carries no triple (the chapter's case ships its own)
    expect(without).toContain("polystyrene");
    expect(without.length).toBeGreaterThan(0);
  });
  it("offers the link for exactly one component that carries a triple", () => {
    expect(screenSoluteFor(["acetone"], CATALOGUE)).toBe("acetone");
    expect(screenSoluteFor(["polystyrene"], CATALOGUE)).toBeNull();
  });
  it("is absent otherwise", () => {
    expect(screenSoluteFor([], CATALOGUE)).toBeNull();
    expect(screenSoluteFor(["acetone", "water"], CATALOGUE)).toBeNull();
    expect(screenSoluteFor([without[0]!], CATALOGUE)).toBeNull();
    expect(screenSoluteFor(["no-such-component"], CATALOGUE)).toBeNull();
  });
  it("the address round-trips through the tool's reader", () => {
    const s = solventScreenSearch("ethyl acetate");
    expect(s.startsWith("?workspace=methods&tool=solvent-screen&solute=")).toBe(true);
    expect(soluteInSearch(s)).toBe("ethyl acetate");
    expect(soluteInSearch("?workspace=methods&tool=solvent-screen")).toBe("");
  });
  it("the link text and the address both carry the component id", () => {
    const id = screenSoluteFor(["acetone"], CATALOGUE)!;
    expect(screenLinkLabel(id)).toBe("Choose a solvent for acetone");
    expect(soluteInSearch(solventScreenSearch(id))).toBe(id);
  });
});
