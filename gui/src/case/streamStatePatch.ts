/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  streamStatePatch -- change ONE top-level scalar (`T`, `P`) of an authored
  0/<stream> state text and keep every other byte: the declared `phase` /
  `vaporFraction`, a `phases {}` block, comments.

  WHY.  A what-if on a stream's T or P used to re-render the whole file from
  (F, T, P, composition) and so DROPPED whatever else the file declared
  (C590 defect, reproduced in tests/scratch.test.ts: a feed declaring
  `phase gas;` ran as a liquid-or-two-phase feed after a T edit).  The edit is
  transient (the open copy only); the ENGINE re-reads it at Run, and the
  value saved to disk is written by the engine alone (bin/choupo-set).
\*---------------------------------------------------------------------------*/

/** Replace the value tokens of the top-level scalar `key` (e.g. `T`) with
 *  `valueText` ("355 K").  Returns undefined when the key is not a
 *  top-level `key <number> [unit];` statement of the text (the caller then
 *  keeps its previous behaviour). */
export function patchTopLevelScalar(
  text: string, key: string, valueText: string,
): string | undefined {
  const n = text.length;
  let i = 0;
  let depth = 0;
  while (i < n) {
    const c = text[i]!;
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && text[i + 1] === "/") { while (i < n && text[i] !== "\n") i++; continue; }
    if (c === "/" && text[i + 1] === "*") {
      const e = text.indexOf("*/", i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (c === "{" || c === "(") { depth++; i++; continue; }
    if (c === "}" || c === ")") { depth--; i++; continue; }
    if (c === ";") { i++; continue; }
    if (c === '"') {
      i++;
      while (i < n && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
      i++;
      continue;
    }
    // a word
    const b = i;
    while (i < n && /[A-Za-z0-9_.\-+:/[\]$=]/.test(text[i]!)) i++;
    if (i === b) { i++; continue; }
    if (depth !== 0 || text.slice(b, i) !== key) continue;
    // `key  <value tokens>;` -- the value runs to the next ';'
    const semi = text.indexOf(";", i);
    if (semi < 0) return undefined;
    const body = text.slice(i, semi);
    if (/[{}()"]/.test(body) || body.includes("//") || body.includes("/*")) return undefined;
    const toks = body.trim().split(/\s+/);
    if (toks.length < 1 || toks.length > 2 || !Number.isFinite(Number(toks[0]))) return undefined;
    const lead = /^\s*/.exec(body)![0];
    const trail = /\s*$/.exec(body)![0];
    return text.slice(0, i) + lead + valueText + trail + text.slice(semi);
  }
  return undefined;
}
