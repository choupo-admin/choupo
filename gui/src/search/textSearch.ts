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

/*---------------------------------------------------------------------------*\
  textSearch -- how the GUI matches what a reader typed against prose (DEV.md
  4c C113).  The folding, the abbreviation and Portuguese bridges and the term
  matching moved to eduSearchCore.js in C774 so the public catalogue shares
  them; this module re-exports them and keeps the excerpt cutter.

  Two searches use it: the Open Case dialog over every tutorial, and the
  EduTools Find over every lesson.  They rank different things, so each has
  its own ranking module; what they must NOT have is two ideas of what "the
  word matches" means, or a student would find "destilação" in one and not in
  the other.

  THE RULES, each a sentence a reader can check:
    * case and accents do not matter: both sides are FOLDED -- Unicode NFD,
      every combining mark dropped, lower-cased -- so "Osmose", "osmose" and
      "ósmose" are one word;
    * several words are several TERMS, in any order, and EVERY term must
      match somewhere in the record (an AND, never an OR: "reverse osmosis"
      that matched every page mentioning "reverse" would be noise);
    * a term of one or two letters matches only at the START of a word, so
      "RO" finds "RO" and "rotating" and not "process" -- a two-letter
      substring is in half the corpus;
    * an ABBREVIATION is a term too.  The tutorials write "RO" and "NF" and
      never spell them out (measured 2026-10-20: no README, description or
      controlDict in tutorials/ contains the word "osmosis"), so a reader who
      types the phrase would find nothing.  `ABBREVIATIONS` below is the small
      declared bridge: a phrase (English, and the Portuguese a student at IST
      types) matches its abbreviation as a WHOLE word, and an abbreviation
      typed alone also matches its phrases.  It is a vocabulary, not a
      catalogue -- it names no tutorial and no tool.

  No library, no index server: the corpus is a few hundred records and a
  substring scan over pre-folded text answers in milliseconds.
\*---------------------------------------------------------------------------*/

import { fold as coreFold, termHit, type Term } from "./eduSearchCore.js";
export {
  fold, ABBREVIATIONS, PORTUGUESE_TERMS, altIndex, termHit, termMatches, parseQuery, allTermsMatch,
} from "./eduSearchCore.js";
export type { Alternative, Term } from "./eduSearchCore.js";

/** A string folded WITH a map back to the original, so an excerpt can be cut
 *  from the text the reader will see (folding changes lengths: "ç" is two
 *  code units after NFD and one after the mark is dropped). */
export interface Folded {
  text: string;
  /** `orig[i]` = index in the original of folded code unit `i`. */
  orig: number[];
}

export function foldWithMap(s: string): Folded {
  let text = "";
  const orig: number[] = [];
  let i = 0;
  for (const ch of s) {               // iterates code POINTS
    const f = coreFold(ch);
    for (let k = 0; k < f.length; k++) orig.push(i);
    text += f;
    i += ch.length;
  }
  return { text, orig };
}

/** An excerpt of `original` around the first hit of any term, cut on the
 *  ORIGINAL text so the reader sees accents and capitals as written.  Null
 *  when no term matches. */
export function excerptAround(
  original: string, terms: readonly Term[], radius = 70,
): { before: string; hit: string; after: string } | null {
  const f = foldWithMap(original);
  let best: { index: number; length: number } | null = null;
  for (const t of terms) {
    const h = termHit(t, f.text);
    if (h && (!best || h.index < best.index)) best = h;
  }
  if (!best) return null;
  const s = f.orig[best.index] ?? 0;
  const lastFolded = best.index + best.length - 1;
  const eIncl = f.orig[lastFolded] ?? s;
  // The end is one past the original character the last folded unit came from.
  let e = eIncl + 1;
  while (e < original.length && /\p{M}/u.test(original[e]!)) e++;
  if (e < original.length && /[\uDC00-\uDFFF]/.test(original[e]!)) e++;
  let a = Math.max(0, s - radius);
  let b = Math.min(original.length, e + radius);
  // Prefer to start and end on a space so the excerpt does not cut a word.
  if (a > 0) { const sp = original.indexOf(" ", a); if (sp >= 0 && sp < s) a = sp + 1; }
  if (b < original.length) { const sp = original.lastIndexOf(" ", b); if (sp > e) b = sp; }
  const squash = (x: string) => x.replace(/\s+/g, " ");
  return {
    before: (a > 0 ? "… " : "") + squash(original.slice(a, s)),
    hit: squash(original.slice(s, e)),
    after: squash(original.slice(e, b)) + (b < original.length ? " …" : ""),
  };
}
