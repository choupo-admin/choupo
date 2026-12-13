/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * A lesson page must scroll.  The lesson document is its own scroll container
 * and takes the workspace's height; a tool that wraps it in another element
 * (`<Box><LessonDocument .../></Box>`) breaks that height chain and the page
 * cannot be scrolled at all.  The real defect: the glass-column page on
 * www.choupo.org, 2026-12-13 (Vítor: "não faz scroll para baixo").
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(__dirname, "../src/ui/methods");

describe("a tool returns its LessonDocument unwrapped", () => {
  it("no *Tool.tsx returns <LessonDocument> inside another element", () => {
    const bad: string[] = [];
    for (const f of readdirSync(DIR).filter((n) => n.endsWith("Tool.tsx"))) {
      const src = readFileSync(join(DIR, f), "utf8");
      if (/return\s*\(?\s*<(Box|div|Stack|Paper|Container)\b[^>]*>\s*<LessonDocument\b/.test(src)) bad.push(f);
    }
    expect(bad).toEqual([]);
  });
});
