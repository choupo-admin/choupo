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
  clipboardContext -- the copy/paste path between the Choupo GUI and the
  student's OWN AI assistant (their subscription).  No install, any OS, no backend.

  buildClaudeContext(): assembles a paste-ready package -- a preamble (role +
  the rules), the bundled docs/ai authoring guide (knowledge in the tool), the
  open case's files, the user's request, and a strict RETURN FORMAT so the reply
  can be parsed back.  The student pastes it into claude.ai.

  parseAiAnswer() / applyEdits(): take the assistant's answer, pull out the edited
  files, validate the dict ones, and update the in-memory case (the GUI reflects
  the change; persist via download -- dicts on disk stay the source of truth).
\*---------------------------------------------------------------------------*/

import type { CaseFiles } from "../case/types.js";
import { authoringGuide } from "./authoringGuide.js";
import { parse } from "../dict/parser.js";
import { toJson } from "../dict/json.js";

// Delimiters the assistant must use so its answer can be parsed back (NOT
// markdown fences -- those nest badly inside dict comments): see parseAiAnswer.

const PREAMBLE = `You are helping AUTHOR a Choupo case (plain-text "dicts").  Choupo is an
educational glass-box chemical-process simulator; the dicts on disk are the
source of truth.  The user DECIDES; you ENACT -- never pick a model for them,
write what they ask, and keep every dimensional value with a UNIT.

Below are the current case's files and the user's request (the full Choupo
authoring guide was set up once in this Project).  When you change a file, return
its COMPLETE new content wrapped EXACTLY like this (one block per changed file,
no markdown fences):

=== FILE: <relative/path/within/the/case> ===
<the full new file content>
=== END FILE ===

Only emit a FILE block for files you actually changed.  Explain briefly above
the blocks WHY (the user must be able to defend the choice).`;

const RETURN_REMINDER = `--- Reply format: for each changed file emit a
"=== FILE: <path> ===" ... "=== END FILE ===" block with the full new content.`;

// ONE-TIME setup: the full Choupo authoring guide (~97 KB).  Paste this ONCE
// into a claude.ai Project (as a knowledge file) or the first message of a
// conversation -- NOT with every request.
export function buildGuideContext(): string {
  return [
    "# Choupo case-authoring guide (HOW THE SIMULATOR WORKS)",
    "You are an authoring agent for the Choupo process simulator.  Keep this as "
    + "ground truth.  In this Project you'll get a case + a request; you edit the "
    + "dicts and reply with the changed files (the format is restated each time).",
    authoringGuide(),
  ].join("\n\n");
}

// PER-REQUEST: just the open case's files + the request + the return format.
// Small (~few KB) -- assumes the guide above was set up once.
export function buildRequestContext(
  caseFiles: CaseFiles,
  caseName: string,
  question: string,
): string {
  const files = caseFiles.rawFiles ?? {};
  let dump = "";
  for (const [rel, body] of Object.entries(files)) {
    if (rel.endsWith(".cho")) continue;
    dump += `\n=== FILE: ${rel} ===\n${body}\n=== END FILE ===\n`;
  }
  return [
    PREAMBLE,
    `# The current case: ${caseName}`,
    dump.trim() || "(no files)",
    "# The user's request",
    question.trim() || "(the user will describe what they want)",
    RETURN_REMINDER,
  ].join("\n\n");
}

export interface ClaudeEdit { path: string; content: string; }

/** One file found in an assistant's answer. */
export interface AnswerFile {
  path: string;
  content: string;
  /** false only for the LAST block when the text ends before its closer. */
  closed: boolean;
}

/** What a pasted answer is, read once.  `refusal` is a message the student can
 *  paste back to the assistant; when it is set nothing may be opened. */
export interface AiAnswer {
  files: AnswerFile[];
  /** How many blocks had a markdown fence line around them removed. */
  fenceFiles: number;
  /** How many invisible or typographic characters a chat window put in the
   *  text (no-break spaces, zero-width characters, curly quotes) were turned
   *  into their plain form before parsing. */
  normalisedChars: number;
  /** The last block's path when the answer stops inside it. */
  cutOff: string | null;
  refusal: string | null;
}

/** A pasted answer larger than this is refused ("ask for a .zip"). */
export const ANSWER_LIMIT_CHARS = 2 * 1024 * 1024;

const HEADER_RE = /^=== FILE: (.+?) ===\s*$/;
const CLOSER_RE = /^=== END FILE ===\s*$/;
const FENCE_RE = /^\s*```/;

/** Not a path inside the case: empty, absolute, drive letter, or with `..`. */
export function badAnswerPath(p: string): boolean {
  if (p.trim() === "") return true;
  if (/^[/\\]/.test(p) || /^[A-Za-z]:/.test(p)) return true;
  return p.split(/[/\\]/).some((seg) => seg === "..");
}

/** Parse an assistant's reply (brief.md section 2) -- ONE home, pure.
 *  A block opens at `=== FILE: <path> ===` and closes at `=== END FILE ===`
 *  or at the next header (assistants forget the closer between files); the
 *  LAST block must carry its closer, else the answer is cut off and refused.
 *  A markdown fence line right after a header / before a closer is dropped.
 *  Text outside blocks is ignored. */
/** Characters a chat window or a browser copy puts into code that the
 *  dictionary grammar does not read: no-break and other fixed-width spaces
 *  become a space, zero-width characters and the byte-order mark are removed,
 *  curly quotes become straight quotes.  Pure; returns the count changed. */
export function normaliseChatText(text: string): { text: string; changed: number } {
  let changed = 0;
  const out = text.replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]|[\u200B-\u200D\u2060\uFEFF]|[\u201C\u201D\u201E\u201F]|[\u2018\u2019\u201A\u201B]/g, (c) => {
    changed++;
    if (/[\u200B-\u200D\u2060\uFEFF]/.test(c)) return "";
    if (/[\u201C-\u201F]/.test(c)) return '"';
    if (/[\u2018-\u201B]/.test(c)) return "'";
    return " ";
  });
  return { text: out, changed };
}

export function parseAiAnswer(raw: string): AiAnswer {
  const norm = normaliseChatText(raw);
  //  A chat window can render the file markers inline ("... === END FILE ===
  //  === FILE: system/controlDict === application ...", Vítor 12-12): put
  //  every marker on its own line before the line-by-line parse.
  const MARK = "(=== (?:END FILE|FILE: [^\\n=]+?) ===)";
  const text = norm.text
    .replace(new RegExp("([^\\r\\n])[ \\t]*" + MARK, "g"), "$1\n$2")
    .replace(new RegExp(MARK + "[ \\t]*([^\\r\\n])", "g"), "$1\n$2");
  const out: AiAnswer = { files: [], fenceFiles: 0, normalisedChars: norm.changed, cutOff: null, refusal: null };
  if (text.length > ANSWER_LIMIT_CHARS) {
    out.refusal = "Too large for a pasted answer; ask for a .zip.";
    return out;
  }
  let cur: { path: string; lines: string[] } | null = null;
  const finish = (closed: boolean) => {
    if (!cur) return;
    let lines = cur.lines;
    let fenced = false;
    if (lines.length > 0 && FENCE_RE.test(lines[0]!)) { lines = lines.slice(1); fenced = true; }
    // the closing fence may be followed by blank lines before the closer
    let k = lines.length;
    while (k > 0 && lines[k - 1]!.trim() === "") k--;
    if (k > 0 && /^\s*```\s*$/.test(lines[k - 1]!)) {
      lines = lines.slice(0, k - 1); fenced = true;
    }
    // A dictionary never holds a line that is only a markdown fence; a chat
    // window puts one in the MIDDLE of a block when it splits a file into
    // several code boxes (Vítor 11-12: thermoPhysPropDict:10:1 '`').  Drop
    // every such line in a non-markdown file; a .md file keeps its own fences.
    if (!/\.md$/i.test(cur.path)) {
      const kept = lines.filter((l) => !/^\s*```[\w+-]*\s*$/.test(l));
      if (kept.length !== lines.length) { lines = kept; fenced = true; }
    }
    if (fenced) out.fenceFiles++;
    out.files.push({ path: cur.path, content: lines.join("\n"), closed });
    cur = null;
  };
  for (const line of text.split(/\r?\n/)) {
    const h = HEADER_RE.exec(line);
    if (h) { finish(true); cur = { path: h[1]!.trim(), lines: [] }; continue; }
    if (cur && CLOSER_RE.test(line)) { finish(true); continue; }
    if (cur) cur.lines.push(line);
  }
  if (cur) {
    const last: string = (cur as { path: string }).path;
    finish(false);
    out.cutOff = last;
  }
  if (out.files.length === 0) {
    out.refusal = "No `=== FILE: … ===` block in this text.  Ask the assistant to send "
      + "the case in the reply format of brief.md section 2.";
    return out;
  }
  if (out.cutOff !== null) {
    out.refusal = `The answer stops inside \`${out.cutOff}\`: it was cut off.  Ask the `
      + `assistant to send \`${out.cutOff}\` again, ending with \`=== END FILE ===\`.`;
    return out;
  }
  const seen = new Set<string>();
  for (const f of out.files) {
    if (badAnswerPath(f.path)) {
      out.refusal = `\`${f.path}\` is not a path inside the case.`;
      return out;
    }
    if (seen.has(f.path)) {
      out.refusal = `\`${f.path}\` appears twice; which one is meant?`;
      return out;
    }
    seen.add(f.path);
  }
  return out;
}

/** True when the answer carries the case's `system/controlDict` (under at
 *  most one leading folder): it is a COMPLETE case, not changes to one. */
export function answerHasControlDict(a: AiAnswer): boolean {
  return a.files.some((f) => /^([^/]+\/)?system\/controlDict$/.test(f.path));
}

/** What the dialog does with a read answer: open it as a complete case, apply
 *  it as changes to the open case of the student's (an `external:` or `local:`
 *  case, never a bundled tutorial), or refuse it. */
export function answerMode(a: AiAnswer, tutorialName: string): "case" | "changes" | "refused" {
  if (a.refusal) return "refused";
  if (answerHasControlDict(a)) return "case";
  return tutorialName.startsWith("external:") || tutorialName.startsWith("local:")
    ? "changes" : "refused";
}

/** The case name an answer proposes: the `# title` of its DESIGN.md, slugged,
 *  else `ai-case`. */
export function answerCaseName(a: AiAnswer): string {
  const d = a.files.find((f) => /(^|\/)DESIGN\.md$/.test(f.path));
  const m = d ? /^#\s+(.+)$/m.exec(d.content) : null;
  const slug = (m?.[1] ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return slug || "ai-case";
}

/** The grammar message of one file of the answer, or null when it reads (or is
 *  not a dict the GUI parses).  The message carries the parser's own line. */
export function answerFileGrammar(f: AnswerFile): string | null {
  const key = Object.keys(DICT_FIELD).find((k) => f.path === k || f.path.endsWith("/" + k));
  if (!key) return null;
  try { parse(f.content, { sourceName: f.path }); return null; }
  catch (e) { return (e as Error).message; }
}

// Map a relative path to the CaseFiles dict field it parses into (else raw).
const DICT_FIELD: Record<string, keyof CaseFiles> = {
  "system/flowsheetDict": "flowsheet",
  "system/propsDict": "propsDict",
  "constant/propertyDict": "thermoPackage",
  "constant/reactions": "reactions",
  "system/controlDict": "controlDict",
  "system/solverDict": "solverDict",
  "system/outerDict": "outerDict",
  "system/postDict": "postDict",
};

export interface ApplyResult {
  next: CaseFiles;
  changed: string[];
  errors: string[];
}

export function applyEdits(caseFiles: CaseFiles, edits: ClaudeEdit[]): ApplyResult {
  const next: CaseFiles = {
   ...caseFiles,
    rawFiles: {...(caseFiles.rawFiles ?? {}) },
    extraFiles: {...(caseFiles.extraFiles ?? {}) },
  };
  const changed: string[] = [];
  const errors: string[] = [];

  for (const e of edits) {
    const field = DICT_FIELD[e.path];
    if (field) {
      // A known dict file -- validate by parsing before applying.
      try {
        const json = toJson(parse(e.content, { sourceName: e.path }));
        (next as unknown as Record<string, unknown>)[field] = json;
      } catch (err) {
        errors.push(`${e.path}: ${(err as Error).message}`);
        continue;
      }
    } else {
      // Anything else (constant/components, binaryPairs, experiments, ...):
      // keep as a raw passthrough file.
      next.extraFiles![e.path] = e.content;
    }
    next.rawFiles![e.path] = e.content;
    changed.push(e.path);
  }
  return { next, changed, errors };
}
