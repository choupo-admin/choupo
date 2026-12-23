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

  One English spelling (US) in the text a reader sees (BACKLOG C1035).

  The defect this holds off: chapters written on different days mixed
  "vapour" with "vapor", "colour" with "color" and "minimisation" with
  "minimization", sometimes in one paragraph.  The kit reads only what
  reaches the screen (string literals, template literals, JSX text) and
  leaves identifiers, keys, paths, case names, code marks, formulas and
  citations alone.  A new finding is fixed by
      npx vite-node tests/usSpellingKit.ts -- --write src/ui
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { findings, rewritten, sourcesUnder, usForm } from "./usSpellingKit.js";

describe("one spelling in the text a reader sees", () => {
  it("the kit knows a British form from a word that only looks like one", () => {
    expect(usForm("vapour")).toBe("vapor");
    expect(usForm("vaporisation")).toBe("vaporization");
    expect(usForm("neighbourhood")).toBe("neighborhood");
    expect(usForm("fluidised")).toBe("fluidized");
    expect(usForm("centre")).toBe("center");
    expect(usForm("modelling")).toBe("modeling");
    for (const same of ["rise", "noise", "otherwise", "exercise", "precise", "piecewise", "four", "hour", "contour",
      "catalogue", "tonne", "analyses", "vapor", "color", "promise", "advertised", "revised", "raise", "surprise"])
      expect(usForm(same), same).toBeUndefined();
  });

  it("prose is rewritten and code is left alone", () => {
    const src = [
      "import { colourOf } from \"./colourMode.js\";",
      "type Phase = \"vapour\" | \"liquid\";",
      "const key = row[\"vapour fraction\"];",
      "const same = phase === \"vapour\";",
      "const hit = log.includes(\"LL flash via Gibbs minimisation\");",
      "const text = \"The vapour leaves at the top; `phase vapour;` is the keyword, as in crystalliser01_cooling.\";",
      "const link = \"the {@vapour-pressure|vapour pressure} of the liquid\";",
      "const cite = \"Smith, J. (1987). Vapour-liquid equilibria. Wiley.\";",
      "const el = <p data-kind=\"colour\">The colour of the centre line</p>;",
    ].join("\n");
    const out = rewritten(src, findings("probe.tsx", src));
    expect(out).toContain("\"The vapor leaves at the top; `phase vapour;` is the keyword, as in crystalliser01_cooling.\"");
    expect(out).toContain("{@vapour-pressure|vapor pressure}");
    expect(out).toContain("The color of the center line");
    for (const kept of ["colourOf", "./colourMode.js", "\"vapour\" | \"liquid\"", "row[\"vapour fraction\"]",
      "phase === \"vapour\"", "includes(\"LL flash via Gibbs minimisation\")", "Vapour-liquid equilibria. Wiley.", "data-kind=\"colour\""])
      expect(out, kept).toContain(kept);
  });

  it("no source under src/ui shows a British form to the reader", () => {
    const root = resolve(__dirname, "..", "src", "ui");
    const found = sourcesUnder(root).flatMap((file) => findings(file, readFileSync(file, "utf8")));
    expect(found.slice(0, 20).map((f) => `${f.file.slice(root.length + 1)}:${f.line} ${f.from} -> ${f.to}`)).toEqual([]);
  });
});
