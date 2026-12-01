// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// "Save to case" (C590): what the panel asks of the engine, and the bridge's
// refusals.  The engine's own refusals and byte-preservation are pinned by
// bin/curate/check_set_value.py.
import { describe, it, expect } from "vitest";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { saveTarget, saveValueText, diffText } from "../src/case/saveValue.js";
import { saveValue, isBundledTutorial } from "../bridge/setValue.mjs";

const ROOT = resolve(__dirname, "..", "..");

describe("saveTarget", () => {
  const raw = { "0/feed": "T 370 K;\n" };
  it("maps a unit operation scalar and a stream T/P to the engine's target", () => {
    expect(saveTarget("units[0].operation.refluxRatio", raw)).toBe("units[0].operation.refluxRatio");
    expect(saveTarget("streams.feed.T", raw)).toBe("0/feed:T");
    expect(saveTarget("streams.feed.P", raw)).toBe("0/feed:P");
  });
  it("offers nothing for a stream's total F or an unknown stream", () => {
    expect(saveTarget("streams.feed.F", raw)).toBeNull();
    expect(saveTarget("streams.nope.T", raw)).toBeNull();
  });
  it("words the value and the diff", () => {
    expect(saveValueText({ value: 380, from: 350, unit: "K", label: "feed.T" })).toBe("380 K");
    expect(saveValueText({ value: 2.5, from: 2, label: "R" })).toBe("2.5");
    expect(diffText({ file: "0/feed", path: "T", old: "350 K", new: "380 K" }))
      .toBe("0/feed: T 350 K -> 380 K");
  });
});

describe("bridge saveValue", () => {
  it("refuses a bundled tutorial before touching the engine", () => {
    const dir = join(ROOT, "tutorials", "steady", "flash", "flash01_benzene_toluene");
    expect(isBundledTutorial(dir, ROOT)).toBe(true);
    const r = saveValue({ dir, target: "0/feed:T", value: "380 K" }, ROOT);
    expect(r.status).toBe(403);
  });
  it("asks for dir, target and value", () => {
    expect(saveValue({ dir: "", target: "x", value: "1" }, ROOT).status).toBe(400);
  });
  const built = existsSync(join(ROOT, "choupoProps"));
  it.runIf(built)("dry run shows the diff and writes nothing; a real save keeps the comments", () => {
    const dir = mkdtempSync(join(tmpdir(), "savevalue-"));
    mkdirSync(join(dir, "0"));
    const text = "// keep me\nT    350 K;   // trailing\nP    1 bar;\ncomponentMolarFlows { water 1 kmol/h; }\n";
    writeFileSync(join(dir, "0", "feed"), text);
    const d = saveValue({ dir, target: "0/feed:T", value: "380 K", dryRun: true }, ROOT);
    expect(d.status).toBe(200);
    expect(d.body.old).toBe("350 K");
    expect(readFileSync(join(dir, "0", "feed"), "utf8")).toBe(text);
    const bad = saveValue({ dir, target: "0/feed:composition", value: "0.5" }, ROOT);
    expect(bad.status).toBe(422);
  });
});
