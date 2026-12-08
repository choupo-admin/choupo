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

// Ratchet: no user-visible string addresses the reader ("you", "your",
// "yours", "yourself", "you'll", ...).  The register is Perry's Handbook:
// impersonal, exact, sober (owner's ruling, repeated 2026-12-08).  The scan
// strips comments, then looks at every remaining line of src/**/*.{ts,tsx}.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(__dirname, "..", "src");
const RX = /(?<![-\w])you(?:r|rs|rself|'ll|'re|'ve|'d)?(?![-\w])/i;

/** Whole files excluded, each with its reason (paths relative to gui/src). */
const EXCLUDED_FILES: Record<string, string> = {
  "ui/methods/chapters.ts": "keys are the old URL slugs kept so that old links still resolve",
  "ui/methods/lessonDocument.tsx": "legacy section/act strings that no page uses (owner's instruction: left alone)",
  "help/prompts.generated.ts": "generated; text is a prompt addressed to an AI assistant",
  "case/caseTeaching.ts": "teaching files written into the case; text is a prompt addressed to an AI assistant",
};
/** Whole directories excluded (relative to gui/src). */
const EXCLUDED_DIRS: Record<string, string> = {
  "agent": "prompt builders: the text is sent to a language model, not shown as UI",
};

/** Lines allowed to match, by substring, each with its reason. */
const ALLOWED: { file: string; contains: string; why: string }[] = [
  { file: "ui/PropsView.tsx", contains: "Always ask you where to save files",
    why: "verbatim label of a Firefox setting" },
  { file: "ui/methods/processSafetyLesson.ts", contains: "What you don't have, can't leak",
    why: "title of T. Kletz's 1978 paper, quoted" },
  { file: "ui/methods/mccabeLesson.ts", contains: "\"You have already drawn one of these\"",
    why: "key: heading of the page before the handbook form, kept for old links" },
  { file: "ui/methods/mccabeLesson.ts", contains: "\"What you see\"",
    why: "key: heading of the page before the handbook form, kept for old links" },
  { file: "ui/methods/mccabeLesson.ts", contains: "\"Check yourself\"",
    why: "key: heading of the page before the handbook form, kept for old links" },
  { file: "ui/methods/fugLesson.ts", contains: "what it cannot tell you",
    why: "key: former step title, kept for old links" },
];

function strip(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = i + 1 < n ? src[i + 1] : "";
    if (c === "/" && d === "*") {
      let j = src.indexOf("*/", i + 2);
      j = j < 0 ? n : j + 2;
      out += src.slice(i, j).replace(/[^\n]/g, " ");
      i = j;
      continue;
    }
    if (c === "/" && d === "/" && !(i > 0 && src[i - 1] === ":")) {
      let j = src.indexOf("\n", i);
      j = j < 0 ? n : j;
      out += " ".repeat(j - i);
      i = j;
      continue;
    }
    if (c === "\"" || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === "`") {
      let j = i + 1;
      while (j < n && src[j] !== "`") j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

function walk(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(ts|tsx)$/.test(e)) acc.push(p);
  }
  return acc;
}

describe("no user-visible string addresses the reader", () => {
  it("finds no you/your/yours/yourself outside the explicit exclusions", () => {
    const hits: string[] = [];
    for (const p of walk(SRC)) {
      const rel = relative(SRC, p).split("\\").join("/");
      if (rel in EXCLUDED_FILES) continue;
      if (Object.keys(EXCLUDED_DIRS).some((d) => rel.startsWith(d + "/"))) continue;
      strip(readFileSync(p, "utf8")).split("\n").forEach((line, k) => {
        if (!RX.test(line)) return;
        if (ALLOWED.some((a) => a.file === rel && line.includes(a.contains))) return;
        hits.push(`${rel}:${k + 1}: ${line.trim().slice(0, 140)}`);
      });
    }
    expect(hits).toEqual([]);
  });

  it("every exclusion and allow-list entry still exists", () => {
    for (const f of Object.keys(EXCLUDED_FILES)) expect(statSync(join(SRC, f)).isFile()).toBe(true);
    for (const d of Object.keys(EXCLUDED_DIRS)) expect(statSync(join(SRC, d)).isDirectory()).toBe(true);
    for (const a of ALLOWED) expect(readFileSync(join(SRC, a.file), "utf8")).toContain(a.contains);
  });
});
