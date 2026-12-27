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
  C645: the relief-valve sizer has a Theory Guide section, and F1 on a line of
  its postDict entry opens it.  A sizing type whose word is also a flowsheet
  unit (`compressor`) is not answered with the unit's chapter.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { keyHelp } from "../src/case/keyHelp.js";
import { theoryLink } from "../src/case/modelDocs.js";

const F = "system/postDict";
const text = readFileSync(new URL("../../tutorials/plant/ammoniaPEQ03_basicDesign/system/postDict", import.meta.url), "utf8");
const lineOf = (re: RegExp) => text.split("\n").findIndex((l) => re.test(l)) + 1;

describe("the relief valve's theory link", () => {
  it("opens the section of the relief-valve sizer", () => {
    expect(theoryLink("reliefValve")).toMatch(/sec:relief-valve-sizing|sec%3Arelief-valve-sizing/);
  });
  it("F1 on a reliefValve entry of the postDict opens that section", () => {
    const h = keyHelp(F, text, lineOf(/type reliefValve/) + 1);
    expect(h.guide?.url).toBe(theoryLink("reliefValve"));
    expect(h.description).toMatch(/sizing entry/);
  });
  it("a compressor's sizing entry is not answered with the unit's chapter", () => {
    const h = keyHelp(F, text, lineOf(/^\s*\{?\s*unitName\s+N2Boost;\s+type compressor|type\s+compressor;/));
    expect(h.guide).toBeUndefined();
  });
});
