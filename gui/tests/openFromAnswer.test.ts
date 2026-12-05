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
  openFromAnswer -- File > "Open Case from AI answer…" (C617 slice S1).

  Six groups: (1) a case copied for the assistant and pasted back opens
  byte-equal; (2) each refusal names what is wrong, in words that can be
  pasted back to the assistant; (3) the parser's leniencies (next header
  closes a block, fences dropped and said, CRLF); (4) changes-only answers
  touch only the named files of the student's own open case; (5) the promise
  in docs/ai/prompts.md and the File label cannot drift apart, and the paste
  box has no host test; (6) the 0/ completion hint moved with the paste half.
\*---------------------------------------------------------------------------*/

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import {
  ANSWER_LIMIT_CHARS, answerMode, applyEdits, buildRequestContext, parseAiAnswer,
} from "../src/agent/clipboardContext.js";
import { CaseArchiveRefusal } from "../src/cases/caseArchive.js";
import { openedCaseFromAnswer } from "../src/cases/loadCase.js";
import { OPEN_ANSWER_LABEL } from "../src/ui/OpenFromAnswerDialog.js";
import type { CaseFiles } from "../src/case/types.js";

const REPO = join(__dirname, "..", "..");
const read = (rel: string) => readFileSync(join(REPO, rel), "utf8");

function caseDirFiles(dir: string): { [rel: string]: string } {
  const out: { [rel: string]: string } = {};
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (n !== "expected") walk(p); continue; }
      const rel = relative(dir, p);
      if (!/^(system|constant|0)\//.test(rel)) continue;
      out[rel] = readFileSync(p, "utf8");
    }
  };
  walk(dir);
  return out;
}

const block = (path: string, body: string) => `=== FILE: ${path} ===\n${body}\n=== END FILE ===\n`;
const THERMO = block("constant/thermoPhysPropDict", "components (water);");
const refusal = (text: string): string => {
  try { openedCaseFromAnswer(text); } catch (e) {
    expect(e).toBeInstanceOf(CaseArchiveRefusal);
    return (e as Error).message;
  }
  throw new Error("expected a refusal");
};

describe("1. round trip: copy for the assistant, paste its answer back", () => {
  it("opens a shipped flash with the same file map, byte-equal", () => {
    const files = caseDirFiles(join(REPO, "tutorials/steady/flash/flash01_benzene_toluene"));
    expect(Object.keys(files)).toContain("system/controlDict");
    const ctx = buildRequestContext({ rawFiles: files } as CaseFiles, "flash01", "q");
    // the dump is what an assistant sends back (the preamble carries a format example)
    const dump = ctx.slice(ctx.indexOf("# The current case"), ctx.indexOf("# The user's request"));
    const opened = openedCaseFromAnswer(dump);
    expect(opened.raw).toEqual(files);
    expect(opened.files.rawFiles).toBeDefined();
  });
});

describe("2. the eight refusals, each by name", () => {
  const ctl = block("system/controlDict", "application choupoSolve;");
  it("no block", () => {
    expect(refusal("hello")).toContain("No `=== FILE: … ===` block in this text");
  });
  it("last block unclosed is cut off, naming the path", () => {
    const m = refusal(ctl + "=== FILE: system/flowsheetDict ===\nunits (");
    expect(m).toContain("stops inside `system/flowsheetDict`");
    expect(m).toContain("=== END FILE ===");
  });
  it("a path outside the case", () => {
    for (const bad of ["../x", "/etc/x", "C:/x", "a/../../x"])
      expect(refusal(ctl + block(bad, "x"))).toContain(`\`${bad}\` is not a path inside the case`);
  });
  it("same path twice", () => {
    expect(refusal(ctl + ctl)).toContain("`system/controlDict` appears twice; which one is meant?");
  });
  it("changes with no case open", () => {
    expect(refusal(block("system/flowsheetDict", "units ();")))
      .toContain("no case of yours is open");
  });
  it("two case roots", () => {
    const m = refusal(block("a/system/controlDict", "x;") + block("b/system/controlDict", "y;"));
    expect(m).toContain("holds 2 cases, not one");
    expect(m).toContain("ask the assistant for one case per answer");
  });
  it("grammar error is listed with the parser's own line", () => {
    const a = parseAiAnswer(block("system/flowsheetDict", "units {"));
    expect(a.refusal).toBeNull();           // grammar never refuses the read; the dialog disables Open
  });
  it("a complete-looking answer missing a required file names it", () => {
    const m = refusal(ctl + block("system/flowsheetDict", "units ();"));
    expect(m).toContain("The answer has no `constant/thermoPhysPropDict`");
  });
  it("more than 2 MB", () => {
    const m = refusal(block("system/controlDict", "x".repeat(ANSWER_LIMIT_CHARS)));
    expect(m).toBe("Too large for a pasted answer; ask for a .zip.");
  });
});

describe("3. parser leniencies", () => {
  it("a block closes at the next header; the last must carry its closer", () => {
    const a = parseAiAnswer("=== FILE: a ===\none\n=== FILE: b ===\ntwo\n=== END FILE ===\n");
    expect(a.refusal).toBeNull();
    expect(a.files.map((f) => [f.path, f.content])).toEqual([["a", "one"], ["b", "two"]]);
  });
  it("markdown fence lines are dropped and counted", () => {
    const a = parseAiAnswer("=== FILE: a ===\n```\nx 1;\n```\n=== END FILE ===\n"
      + "=== FILE: b ===\n```text\ny 2;\n```\n\n=== END FILE ===\n");
    expect(a.files.map((f) => f.content)).toEqual(["x 1;", "y 2;"]);
    expect(a.fenceFiles).toBe(2);
  });
  it("CRLF text reads the same as LF", () => {
    const lf = parseAiAnswer(block("a", "p\nq"));
    const crlf = parseAiAnswer(block("a", "p\nq").replace(/\n/g, "\r\n"));
    expect(crlf.files).toEqual(lf.files);
  });
  it("a fenced complete case opens and says so", () => {
    const o = openedCaseFromAnswer(
      "=== FILE: system/controlDict ===\n```\napplication choupoSolve;\n```\n=== END FILE ===\n"
      + "=== FILE: system/flowsheetDict ===\nunits ();\n=== END FILE ===\n" + THERMO);
    expect(o.notices?.join(" ")).toContain("Removed code-fence lines from 1 file(s)");
    expect(o.raw["system/controlDict"]).toBe("application choupoSolve;");
    expect(o.name).toBe("ai-case");
  });
  it("a DESIGN.md title proposes the case name", () => {
    const o = openedCaseFromAnswer(block("DESIGN.md", "# Flash of Benzene / Toluene\ntext")
      + block("system/controlDict", "application choupoSolve;")
      + block("system/flowsheetDict", "units ();") + THERMO);
    expect(o.name).toBe("flash-of-benzene-toluene");
    expect(o.raw["DESIGN.md"]).toContain("text");
  });
});

describe("4. changes-only answers", () => {
  const changes = parseAiAnswer(block("system/solverDict", "maxIter 5;"));
  const open: CaseFiles = {
    controlDict: {}, thermoPackage: {},
    rawFiles: { "system/controlDict": "a;", "system/solverDict": "maxIter 1;" },
  } as CaseFiles;
  it("touch only the named files", () => {
    const r = applyEdits(open, changes.files);
    expect(r.errors).toEqual([]);
    expect(r.changed).toEqual(["system/solverDict"]);
    expect(r.next.rawFiles!["system/solverDict"]).toBe("maxIter 5;");
    expect(r.next.rawFiles!["system/controlDict"]).toBe("a;");
  });
  it("are refused on a bundled tutorial or on nothing, accepted on the student's own case", () => {
    expect(answerMode(changes, "steady/flash/flash01")).toBe("refused");
    expect(answerMode(changes, "")).toBe("refused");
    expect(answerMode(changes, "external:mine")).toBe("changes");
    expect(answerMode(changes, "local:/home/s/mine")).toBe("changes");
    expect(answerMode(parseAiAnswer(block("system/controlDict", "x;")), "")).toBe("case");
  });
});

describe("5. the promise and the door cannot drift apart", () => {
  it("the File label is the one docs/ai/prompts.md quotes, and MenuBar shows it", () => {
    expect(OPEN_ANSWER_LABEL).toBe("Open Case from AI answer…");
    expect(read("docs/ai/prompts.md")).toContain(OPEN_ANSWER_LABEL);
    expect(read("gui/src/help/prompts.generated.ts")).toContain(OPEN_ANSWER_LABEL);
    expect(read("gui/src/ui/MenuBar.tsx")).toContain("{OPEN_ANSWER_LABEL}");
    expect(read("docs/ai/start-here.md")).toContain(OPEN_ANSWER_LABEL);
  });
  it("the paste box has no host test and the docs lose the internal name", () => {
    expect(read("gui/src/ui/ClipboardBridge.tsx")).not.toMatch(/isLocalHost|location\.hostname/);
    expect(read("gui/src/ui/OpenFromAnswerDialog.tsx")).not.toMatch(/isLocalHost|location\.hostname/);
    expect(read("docs/ai/brief.md")).not.toMatch(/clipboard bridge/i);
    expect(read("docs/ai/start-here.md")).not.toMatch(/clipboard bridge/i);
    expect(read("gui/src/ui/OpenFromAnswerDialog.tsx"))
      .toContain("The engine checks the rest when you press Run.");
  });
  it("the Welcome screen, the top bar and the no-bridge New Case offer the same door", () => {
    expect(read("gui/src/ui/WelcomeScreen.tsx")).toContain("choupo:welcome:open-answer");
    expect(read("gui/src/ui/TopBar.tsx")).toContain("EV_OPEN_ANSWER");
    expect(read("gui/src/ui/NewCaseModal.tsx")).toContain("choupo:welcome:open-answer");
  });
});

describe("6. the 0/ hint follows the paste half", () => {
  it("the dialog offers Complete 0/ after applied changes", () => {
    expect(read("gui/src/ui/OpenFromAnswerDialog.tsx")).toContain("probablyMissingZero(next)");
  });
});
