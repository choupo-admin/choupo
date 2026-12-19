/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

// Two ratchets from the independent review C633 (part A):
//  1. a variant-table cell that says "Not yet written" or "in preparation" must
//     not name a chapter that is live (the cell would contradict the tree);
//  2. a concept mark `{@id|text}` must not sit on a number's unit word (the
//     "298.15 K value" read as the K-value of the flash) or on a surname inside
//     a list of authors ("Varteressian and Fenske"): the link would open the
//     wrong definition.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const DIR = join(__dirname, "..", "src", "ui", "methods");
const FILES = readdirSync(DIR).filter((f) => /\.(ts|tsx)$/.test(f) && f !== "registry.ts");
const text = (f: string) => readFileSync(join(DIR, f), "utf8");

const stem = (w: string) => w.replace(/(ies)$/, "y").replace(/s$/, "");
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(stem));

describe("C633: cells and marks that point to the wrong place", () => {
  it("a 'Not yet written' / 'in preparation' cell names no live chapter", () => {
    const live = METHOD_TOOLS.filter((t) => t.status === "live").map((t) => ({ id: String(t.id), w: [...words(String(t.id))] as string[] }))
      .filter((t) => t.w.length >= 2);
    const bad: string[] = [];
    for (const f of FILES) {
      const rx = /where:\s*"([^"]*(?:Not yet written|in preparation)[^"]*)"/g;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(text(f))) !== null) {
        const cell = words(m[1] ?? "");
        for (const t of live) if (t.w.every((w) => cell.has(w))) bad.push(`${f}: "${m[1] ?? ""}" names live chapter ${t.id}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("no concept mark on a number's unit word or on an author's name", () => {
    const bad: string[] = [];
    const rx = /\{@([a-z0-9-]+)\|([^}]*)\}/g;
    for (const f of FILES) {
      const t = text(f);
      let m: RegExpExecArray | null;
      while ((m = rx.exec(t)) !== null) {
        const before = t.slice(Math.max(0, m.index - 40), m.index);
        const after = t.slice(m.index + m[0].length, m.index + m[0].length + 30);
        const shown = m[2] ?? "";
        if (m[1] === "k-value" && /\d[\d.,]*\s*$/.test(before)) bad.push(`${f}: "${before.slice(-12)}${m[0]}" (a number before the K-value mark)`);
        if (/^\d[\d.,\s]*$/.test(shown)) bad.push(`${f}: mark ${m[0]} shows a number`);
        const nameBefore = /\b[A-Z][a-zà-ÿ]+(?:,| and)\s*$/.test(before) && /^[A-Z][a-zà-ÿ]+$/.test(shown);
        const nameAfter = /^\s+(?:and|&)\s+[A-Z][a-zà-ÿ]+/.test(after) && /^[A-Z][a-zà-ÿ]+$/.test(shown);
        if (nameBefore || nameAfter) bad.push(`${f}: mark ${m[0]} sits on a surname in a list of authors`);
      }
    }
    expect(bad).toEqual([]);
  });
});
