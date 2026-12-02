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
  The TINKERING scratch overlay: transient numeric edits grabbed in the
  Properties box, applied to the case JSON at Run, never written to disk.
  These tests pin the path parsing, the unit-tagged serialisation, and that
  applyScratch clones only the touched spine while leaving disk values intact.
\*---------------------------------------------------------------------------*/
import { describe, it, expect } from "vitest";
import {
  parsePath,
  scratchToJsonValue,
  applyScratch,
  type ScratchEdits,
} from "../src/case/scratch.js";
import type { CaseFiles } from "../src/case/types.js";

describe("parsePath", () => {
  it("splits dotted keys and array indices", () => {
    expect(parsePath("streams.feed.T")).toEqual(["streams", "feed", "T"]);
    expect(parsePath("units[0].operation.refluxRatio"))
      .toEqual(["units", 0, "operation", "refluxRatio"]);
    expect(parsePath("a[2][3].b")).toEqual(["a", 2, 3, "b"]);
  });
});

describe("scratchToJsonValue", () => {
  it("re-attaches the unit (the engine is units-mandatory)", () => {
    expect(scratchToJsonValue({ value: 355, from: 370, unit: "K", label: "feed.T" }))
      .toBe("355 K");
    expect(scratchToJsonValue({ value: 1.2, from: 1, unit: "bar", label: "feed.P" }))
      .toBe("1.2 bar");
  });
  it("leaves a dimensionless knob a bare number", () => {
    expect(scratchToJsonValue({ value: 2.6, from: 2, label: "refluxRatio" }))
      .toBe(2.6);
  });
});

describe("applyScratch", () => {
  const FEED_0 = "componentMolarFlows\n{\n    benzene    0.0138889;\n}\n"
    + "T    370 K;\nP    100000 Pa;\n";
  const base = (): CaseFiles => ({
    flowsheet: {
      units: [
        { name: "col", type: "distillationColumn", in: "feed",
          outputs: ["distillate", "bottoms"],
          operation: { refluxRatio: 2.0, nStages: 15 } },
      ],
    },
    extraFiles: { "0/feed": FEED_0 },
  } as unknown as CaseFiles);

  // Resolve a dotted/indexed path to its leaf value -- a tiny dynamic walk so
  // the assertions stay readable under strict null checks.
  const at = (files: CaseFiles, path: string): unknown => {
    let cur: unknown = files.flowsheet;
    for (const seg of parsePath(path)) {
      cur = (cur as Record<string | number, unknown>)?.[seg];
    }
    return cur;
  };

  it("overlays a feed scalar onto the 0/ state projection -- never a flowsheet streams{} block", () => {
    const files = base();
    const edits: ScratchEdits = {
      "streams.feed.T": { value: 355, from: 370, unit: "K", label: "feed.T" },
    };
    const out = applyScratch(files, edits);
    // The edit lands in the per-stream 0/ projection...
    expect(out.extraFiles?.["0/feed"]).toContain("T    355 K;");
    expect(out.extraFiles?.["0/feed"]).toContain("P    100000 Pa;");  // untouched survives
    expect(out.extraFiles?.["0/feed"]).toContain("benzene");
    // ...the flowsheet dict NEVER grows a streams{} block (the engine refuses it)...
    expect((out.flowsheet as Record<string, unknown>)["streams"]).toBeUndefined();
    // ...and the base files are not mutated.
    expect(files.extraFiles?.["0/feed"]).toContain("T    370 K;");
  });

  it("a stream T edit KEEPS the declared phase, comments and every other line (C590 defect)", () => {
    const declared = "// pure vapour feed\ncomponentMolarFlows\n{\n    water    0.01;\n}\n"
      + "phase gas;   // declared\nT    450 K;  // keep me\nP    2 bar;\n";
    const files = { ...base(), extraFiles: { "0/feed": declared } } as CaseFiles;
    const out = applyScratch(files, {
      "streams.feed.T": { value: 480, from: 450, unit: "K", label: "feed.T" },
    });
    expect(out.extraFiles?.["0/feed"]).toBe(declared.replace("T    450 K;", "T    480 K;"));
    const outP = applyScratch(files, {
      "streams.feed.P": { value: 3, from: 2, unit: "bar", label: "feed.P" },
    });
    expect(outP.extraFiles?.["0/feed"]).toContain("phase gas;");
    expect(outP.extraFiles?.["0/feed"]).toContain("P    3 bar;");
  });

  it("overlays an operation scalar by units[idx] path", () => {
    const out = applyScratch(base(), {
      "units[0].operation.refluxRatio": { value: 2.6, from: 2, label: "refluxRatio" },
    });
    expect(at(out, "units[0].operation.refluxRatio")).toBe(2.6);
    expect(at(out, "units[0].operation.nStages")).toBe(15);  // sibling untouched
  });

  it("no edits -> returns the same object (cheap identity)", () => {
    const files = base();
    expect(applyScratch(files, {})).toBe(files);
  });

  it("refuses an out-of-range / non-array index instead of fabricating structure", () => {
    const out = applyScratch(base(), {
      "units[9].operation.refluxRatio": { value: 5, from: 2, label: "x" },
    });
    expect((at(out, "units") as unknown[]).length).toBe(1);  // unchanged
  });
});
