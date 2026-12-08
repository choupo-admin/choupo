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

// recycleKeyTheoryLink (C587 S-C1): the solverDict word `recycleJacobian`
// opens the Theory Guide section of the chain-product tear Jacobian, and that
// \label is in the guide's source (a dead destination opens page 1 silently).

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { recycleKeyTheoryLink } from "../src/case/modelDocs.js";

const here = dirname(fileURLToPath(import.meta.url));
const tex = readFileSync(resolve(here, "../../docs/theoryGuide.tex"), "utf8");

describe("recycleKeyTheoryLink", () => {
  it("recycleJacobian opens sec:tear-newton; other keys have no section", () => {
    expect(recycleKeyTheoryLink("recycleJacobian")).toContain(encodeURIComponent("sec:tear-newton"));
    expect(recycleKeyTheoryLink("recycleTol")).toBeNull();
  });
  it("the label is in the Theory Guide source", () => {
    expect(tex).toContain("\\label{sec:tear-newton}");
  });
});
