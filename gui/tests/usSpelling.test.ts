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
      npx vite-node tests/usSpellingKit.ts -- --write src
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

  it("one word that closes a sentence, or is joined to it by +, is prose; one word alone is a key", () => {
    const src = 'const a = "the larger for a " + "vapour.";\nconst b = "it is lost at a lower "\n  + "utilisation";\nconst k = pick("vapour");\n';
    const out = rewritten(src, findings("probe.ts", src));
    expect(out).toContain('"vapor."');
    expect(out).toContain('+ "utilization"');
    expect(out).toContain('pick("vapour")');
  });

  it("a word that opens a dictionary block, and a class name under its key, are the engine's", () => {
    //  the defect of 2026-12-23: `vapour { fugacityModel idealGas; }` written by a page became `vapor { ... }`
    //  and 36 tests that run the engine stopped on "missing sub-dictionary 'vapour'"
    const src = 'const d = ["  liquid { activityModel NRTL; }", "    vapour  { fugacityModel idealGas; }"].join("\\n");\n'
      + 'const e = `equilibrium { vapour { fugacityModel idealGas; } }`;\n'
      + 'const u = { cls: "Crystalliser", label: "batch crystalliser" };\n'
      + 'const p = "the vapour {leaves} the stage";\n';
    const out = rewritten(src, findings("probe.ts", src));
    expect(out).toContain('vapour  { fugacityModel idealGas; }');
    expect(out).toContain('vapour { fugacityModel idealGas; } }');
    expect(out).toContain('cls: "Crystalliser"');
    expect(out).toContain('label: "batch crystallizer"');
    expect(out).toContain('the vapor {leaves} the stage');
  });

  it("no source under src shows a British form to the reader", () => {
    const root = resolve(__dirname, "..", "src");
    const found = sourcesUnder(root).flatMap((file) => findings(file, readFileSync(file, "utf8")));
    expect(found.slice(0, 20).map((f) => `${f.file.slice(root.length + 1)}:${f.line} ${f.from} -> ${f.to}`)).toEqual([]);
  });
});
