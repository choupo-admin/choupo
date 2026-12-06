/*
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  C615 (external student test of the site, 2026-12-03).

  (1) A lesson never shows the curation gates' `<!--golden: ...-->` markers:
      they are stripped at render, the source keeps them.
  (2) A component whose own header says its primary re-citation is pending
      carries a visible "primary reference pending" mark on its Explore card.
*/
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { parseLesson, parseInline, stripHtmlComments, type Block, type Inline } from "../src/case/lesson.js";
import { readComponentRecord } from "../src/case/componentRecord.js";

function allText(blocks: Block[]): string {
  return JSON.stringify(blocks);
}
function inlineText(runs: Inline[]): string {
  return runs.map((r) => r.s).join("");
}

describe("C615 (1): internal markers never reach the student", () => {
  it("strips a single-line golden marker from a paragraph", () => {
    const md = "PV ends at **348.47 K**<!--golden: kpi TC1 PV_final-->, the jacket at 348.54 K.\n";
    const text = allText(parseLesson(md));
    expect(text).not.toContain("golden");
    expect(text).not.toContain("<!--");
    expect(text).toContain("348.47 K");
    expect(text).toContain("348.54 K");
  });

  it("strips a multi-line comment and keeps line numbers", () => {
    const md = "first\n\n<!--golden: a\nb\n-->after\n\nlast\n";
    const blocks = parseLesson(md);
    expect(allText(blocks)).not.toContain("golden");
    const last = blocks[blocks.length - 1] as { line: number };
    expect(last.line).toBe(7);
  });

  it("keeps a comment inside a code span and inside a fence (literal)", () => {
    expect(stripHtmlComments("write `<!--x-->` here <!--y-->")).toBe("write `<!--x-->` here ");
    const md = "```\n<!--golden: kept-->\n```\n";
    expect(allText(parseLesson(md))).toContain("<!--golden: kept-->");
  });

  it("parseInline alone is also clean", () => {
    expect(inlineText(parseInline("x<!--golden: kpi a b-->y", 1))).toBe("xy");
  });

  it("the source README still carries the marker (gates read it)", () => {
    const p = resolve(__dirname, "../../tutorials/ctrl/ctrl01_cstr_temp_control/README.md");
    expect(readFileSync(p, "utf8")).toContain("<!--golden:");
  });
});

describe("C615 (2): a pending primary reference is labelled on the card", () => {
  const dat = (n: string) => readFileSync(resolve(__dirname, "../../data/standards/components", n), "utf8");

  it("ethanol (header: primary re-citation pending) shows the mark", () => {
    const rec = readComponentRecord(dat("ethanol.dat"));
    expect(rec).not.toBeNull();
    const m = rec!.marks.find((x) => x.kind === "primaryPending");
    expect(m).toBeDefined();
    expect(m!.text).toContain("primary reference pending");
    expect(m!.tone).toBe("warn");
  });

  it("an interim record says it too, exactly once", () => {
    const rec = readComponentRecord(dat("R12.dat"));
    expect(rec).not.toBeNull();
    const pend = rec!.marks.filter((x) => /primary reference pending/.test(x.text));
    expect(pend.length).toBe(1);
  });

  it("a record with neither marker carries none", () => {
    const rec = readComponentRecord("name x;\nformula H2O;\n");
    expect(rec!.marks.some((x) => /primary reference pending/.test(x.text))).toBe(false);
  });
});
