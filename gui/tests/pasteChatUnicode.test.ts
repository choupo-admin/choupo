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
/*  A chat window's invisible and curly characters (Vítor 11-12: Gemini's case
    pasted into the app failed at thermoPhysPropDict:10:1, "unexpected
    character" with nothing visible -- a no-break space) are turned into plain
    ones before the answer is parsed, and the tokenizer names a character it
    cannot read by its code point.                                           */
import { describe, expect, it } from "vitest";

import { normaliseChatText, parseAiAnswer } from "../src/agent/clipboardContext.js";
import { Tokenizer } from "../src/dict/tokenizer.js";

describe("pasted chat text", () => {
  it("turns no-break spaces, zero-width characters and curly quotes into plain ones", () => {
    const r = normaliseChatText("\u00A0\u00A0model\u00A0NRTL;\u200B name \u201Cfeed\u201D; \uFEFF");
    expect(r.text).toBe("  model NRTL; name \"feed\"; ");
    expect(r.changed).toBe(7);
  });
  it("parses a pasted block indented with no-break spaces", () => {
    const answer = "=== FILE: constant/thermoPhysPropDict ===\ncomponents (benzene toluene);\n\u00A0\u00A0\u00A0\u00A0equilibrium { formulation gammaPhi; }\n=== END FILE ===\n";
    const a = parseAiAnswer(answer);
    expect(a.refusal).toBeNull();
    expect(a.normalisedChars).toBe(4);
    expect(a.files[0]!.content).toContain("    equilibrium");
  });
  it("drops a fence line in the middle of a dictionary block, keeps fences in a .md file", () => {
    const answer = "=== FILE: constant/thermoPhysPropDict ===\ncomponents (water NaCl);\n```\n\n```cpp\nequilibrium { formulation gammaPhi; }\n=== END FILE ===\n"
      + "=== FILE: DESIGN.md ===\n# Design\n```text\nkeep me\n```\nend\n=== END FILE ===\n";
    const a = parseAiAnswer(answer);
    expect(a.refusal).toBeNull();
    expect(a.files[0]!.content).not.toContain("```");
    expect(a.files[0]!.content).toContain("equilibrium");
    expect(a.files[1]!.content).toContain("```text");
  });
  it("splits file markers a chat window put on one line", () => {
    const answer = "=== FILE: DESIGN.md === # Goal === END FILE === === FILE: system/controlDict === application choupoSolve; === END FILE === === FILE: 0/feed === T 298.15 K; === END FILE ===";
    const a = parseAiAnswer(answer);
    expect(a.refusal).toBeNull();
    expect(a.files.map((f) => f.path)).toEqual(["DESIGN.md", "system/controlDict", "0/feed"]);
    expect(a.files[1]!.content.trim()).toBe("application choupoSolve;");
  });
  it("names an unreadable character by its code point", () => {
    expect(() => { const t = new Tokenizer("a \u00A0b;", "x"); for (let i = 0; i < 5; i++) t.next(); }).toThrow(/U\+00A0/);
  });
});
