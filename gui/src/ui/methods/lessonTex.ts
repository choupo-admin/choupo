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
  ONE home for turning a lesson's LaTeX into the markup a browser draws.

  WHY LaTeX AT ALL.  Every EduTool equation used to be monospace text --
  `Y_sat(T_wb) - Y = (cp_c + Y*cp_v)(T_air - T_wb) / lambda(T_wb)` -- which is
  a transcription of an equation rather than the equation.  A student who has
  just read the same relation in the Theory Guide, set properly, meets it here
  in a form they have to decode.  The guides already write these in LaTeX, so
  LaTeX is the notation the project already owns.

  WHY THERE IS NO SECOND FIELD.  A `formulaTex` beside `formula` would be the
  same equation in two homes, and the two would drift the first time anyone
  edited one of them.  `formula` IS the LaTeX; there is nothing else to keep
  in step.  `check_lesson_symbols` reads the same LaTeX, so the gate and the
  page cannot disagree about what the equation says either.

  WHY A PARSE FAILURE IS LOUD.  KaTeX offers `throwOnError: false`, which
  paints the unparsed source in red and carries on.  That is the wrong shape
  for this project twice over: it degrades silently in the sense that nothing
  downstream can tell, and the reader is shown a fragment of source dressed as
  an equation.  This module THROWS inside KaTeX, catches, and returns a
  FAILURE the caller must render as one -- with the source visible, so the
  broken equation is obvious on the page and reparable from what is shown.

  NODE-SAFE ON PURPOSE.  This module imports no CSS and no React, so vitest
  (environment: "node") can parse every shipped formula without a DOM.  The
  stylesheet is imported once in main.tsx, beside Mantine's; the fonts travel
  with it through Vite's asset pipeline and are never fetched from a CDN --
  the app has to work with no network at all.
\*---------------------------------------------------------------------------*/

import katex from "katex";
//  Imported for its SIDE EFFECT only: mhchem exports nothing, it registers
//  \ce{} on the katex instance above.
import "katex/contrib/mhchem";

//  mhchem registers \ce{} on the katex instance it is handed.  It ships
//  INSIDE the katex package under the same MIT licence, so it is not a new
//  dependency -- and it is what makes a chemical species DECLARED rather than
//  guessed: `\ce{HCO3-}` is a substance, every other token is a symbol a
//  reader is owed a definition of.  check_lesson_symbols reads that same
//  distinction, which is how the old "matched by shape, occasionally wrong in
//  both directions" filter was retired.
//
//  katex's own typings cover its main entry only, so the contrib path is
//  declared locally in vite-env.d.ts.

/** What a render attempt produced.  A failure carries the source BECAUSE the
 *  caller has to show it: an equation that did not parse must be visible as
 *  one, never quietly absent and never a red fragment pretending to be an
 *  equation. */
export type TexRender =
  | { readonly ok: true; readonly html: string }
  | { readonly ok: false; readonly message: string; readonly source: string };

/*  `strict: "error"` IS PART OF THE NO-SILENT-DEGRADATION RULE, not pedantry.
 *
 *  Measured on the day this was chosen: of the characters the old monospace
 *  formulas used, KaTeX's strict mode rejects exactly four -- a bare Unicode
 *  root sign, a vulgar fraction, an em dash inside \text{}, and an accented
 *  letter used as a symbol in math mode.  Those are precisely the ones it has
 *  no glyph for or no unambiguous reading of, and under the looser settings
 *  each renders as a blank or a guess with nothing said.  Greek letters,
 *  arrows, relations and the Unicode minus it maps correctly, and those it
 *  still accepts.  So the strict setting costs the notation nothing it should
 *  have been using and refuses the four things that would ship broken.
 *
 *  A displayed equation is LEFT-aligned, not centred.
 *
 *  `fleqn` is the reason this option set exists as a named constant: the
 *  lesson step draws its formula in a bordered block whose prose is
 *  left-aligned, and a centred equation inside it reads as a different
 *  element on the page.  The guides set their displayed equations flush left
 *  for the same reason. */
const DISPLAY_OPTIONS = {
  displayMode: true,
  fleqn: true,
  throwOnError: true,
  strict: "error" as const,
  output: "htmlAndMathml" as const,
};

const INLINE_OPTIONS = {
  displayMode: false,
  throwOnError: true,
  strict: "error" as const,
  output: "htmlAndMathml" as const,
};

/** Render one piece of LaTeX, or report why it could not be rendered.
 *
 *  `mode` is "display" for an equation that owns its own line (a step's
 *  `formula`, a derivation's `eq`) and "inline" for a symbol drawn in a line
 *  of text (a `where` entry's `sym`). */
export function renderTex(source: string, mode: "display" | "inline"): TexRender {
  const src = source.trim();
  if (src === "") {
    return { ok: false, message: "empty formula", source };
  }
  try {
    return {
      ok: true,
      html: katex.renderToString(
        src, mode === "display" ? DISPLAY_OPTIONS : INLINE_OPTIONS),
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : String(e),
      source: src,
    };
  }
}

/** The equations of one display, split where the source puts a wide space
 *  (`\qquad`, or `\quad` after a comma) between them (C1097).  Two equations written side by side fit a
 *  desk and not a phone; as separate pieces they stand side by side where
 *  there is room and one below the other where there is not.  A space inside
 *  braces, a `\left ... \right` pair or an environment joins what it stands
 *  in, and a source with rows of its own is one piece. */
export function displayPieces(source: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (const m of source.matchAll(/\\(begin|end|left|right|qquad|quad)(?![A-Za-z])|\\[^A-Za-z]|[{}]/g)) {
    const t = m[0];
    if (t === "{" || t === "\\begin" || t === "\\left") depth += 1;
    else if (t === "}" || t === "\\end" || t === "\\right") depth -= 1;
    else if (t === "\\\\" && depth === 0) return [source];
    else if (depth === 0 && (t === "\\qquad" || (t === "\\quad" && /[,;]\s*$/.test(source.slice(from, m.index))))) {
      out.push(source.slice(from, m.index));
      from = m.index + t.length;
    }
  }
  out.push(source.slice(from));
  const pieces: string[] = [];
  let lead = "";
  for (const s of out.map((x) => x.trim()).filter((x) => x !== "")) {
    // An arrow alone goes with the equation it leads to.
    if (/^\\(?:Rightarrow|Longrightarrow|implies|iff|Leftrightarrow|Longleftrightarrow|rightarrow|to)$/.test(s)) { lead = `${s}\\quad `; continue; }
    pieces.push(lead + s);
    lead = "";
  }
  if (lead !== "") return [source];
  return pieces.length > 1 && pieces.every(texParses) ? pieces : [source];
}

/** True when this LaTeX parses.  The whole point of exporting it separately
 *  is the test over the shipped corpus: every `formula`, every derivation
 *  `eq` and every `where` symbol in every lesson module is fed through this,
 *  in node, with no DOM -- so a formula that would paint a failure box in the
 *  browser fails the suite instead of reaching a student. */
export function texParses(source: string): boolean {
  return renderTex(source, "display").ok;
}

/** A line of TEXT with inline math in it, split into its pieces.
 *
 *  Knob labels and their tooltips are one-line prose that names variables --
 *  "critical moisture X_c" -- and a variable in running text is owed the same
 *  notation the lesson's equations give it.  The delimiter is LaTeX's own
 *  inline pair `\(` ... `\)`, NOT `$` ... `$`: a knob label may legitimately
 *  carry a currency sign ("price ($/kg)"), and a dollar pair would read it
 *  as math.
 *
 *  An opening `\(` with no closing `\)` is returned as a math piece running
 *  to the end, so the caller renders it through KaTeX and the reader sees a
 *  failure (or a visibly wrong label) rather than a delimiter silently
 *  swallowed; the test over the shipped labels refuses it before that. */
export interface InlinePiece {
  readonly math: boolean;
  readonly s: string;
  /** C719: the id of the concept this text mentions, when the piece is the
   *  shown text of a `{@id|text}` mark (never set on a math piece). */
  readonly concept?: string;
}

/** C719: a concept mark `{@hatta-number|Hatta number}` in lesson prose.  The
 *  id is kebab-case; `{@id}` without a shown text is accepted by the parser
 *  but refused by the checks until a screen can resolve the concept's name. */
const CONCEPT_MARK = /\{@([a-z0-9]+(?:-[a-z0-9]+)*)(?:\|([^{}|]*))?\}/g;

/** The sentence the reader sees: every concept mark replaced by its shown
 *  text.  ONE function for the Find index and the text gates (the Python
 *  twin is `strip_concept_marks` in bin/curate/lesson_scan.py). */
export function stripConceptMarks(text: string): string {
  return text.replace(CONCEPT_MARK, (_m, id: string, shown?: string) =>
    shown ?? id.replace(/-/g, " "));
}

/** The concept marks of a string, in order. */
export function conceptMarksOf(text: string): { id: string; shown: string | null }[] {
  return [...text.matchAll(CONCEPT_MARK)].map((m) => ({ id: m[1]!, shown: m[2] ?? null }));
}

function splitConcepts(piece: InlinePiece, out: InlinePiece[]): void {
  let i = 0;
  for (const m of piece.s.matchAll(CONCEPT_MARK)) {
    const at = m.index ?? 0;
    if (at > i) out.push({ math: false, s: piece.s.slice(i, at) });
    out.push({ math: false, s: m[2] ?? "", concept: m[1]! });
    i = at + m[0].length;
  }
  if (i < piece.s.length || i === 0) out.push(i === 0 ? piece : { math: false, s: piece.s.slice(i) });
}

/** Abbreviations whose full stop does not end a sentence. */
const NOT_A_STOP = /(?:^|[\s(])(?:e\.g|i\.e|cf|vs|etc|approx|ca|Fig|Figs|Eq|Eqs|Sec|No|Ref|Refs|et al|al)$/;

/** C719 S5: the FIRST SENTENCE of a lesson body, for the card of a concept.
 *  Taken from the text the lesson prints, never written apart: concept marks
 *  show as their text, a full stop inside `\( \)` does not end it, a stop after
 *  an abbreviation or a single capital does not end it, and a sentence longer
 *  than `max` characters is cut at a word boundary OUTSIDE any formula and
 *  closed with an ellipsis, so the string always holds balanced math.
 *  Pure; "" for an empty body. */
export function firstSentenceOf(body: string, max = 320): string {
  const text = stripConceptMarks(body).replace(/\s+/g, " ").trim();
  let out = "";
  let cut = -1;                       // last word boundary outside math within max
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("\\(", i)) {
      const close = text.indexOf("\\)", i + 2);
      const end = close < 0 ? text.length : close + 2;
      out += text.slice(i, end);
      i = end;
      continue;
    }
    const ch = text[i]!;
    out += ch;
    i += 1;
    if (ch === " " && out.length <= max) cut = out.length - 1;
    if (/[.!?]/.test(ch) && (i >= text.length || text[i] === " ")
      && !NOT_A_STOP.test(out.slice(0, -1))) {
      break;
    }
  }
  const sentence = out.trim();
  if (sentence.length <= max) return sentence;
  return cut > 0 ? `${out.slice(0, cut).trim()}\u2026` : sentence;
}

/** C719 S5: the sentence of a home section that DEFINES its concept: the
 *  first sentence of `body` that names one of `words` (the concept's name or
 *  terms; case, hyphens and accents ignored), cut as `firstSentenceOf` cuts.
 *  A section often opens with its setting and names the concept in its second
 *  or third sentence; the card then quotes that one.  "" when no sentence
 *  names the concept: the card shows none rather than a sentence about
 *  something else.  Pure. */
export function definingSentenceOf(body: string, words: readonly string[], max = 320): string {
  const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[-\u2010-\u2015]/g, " ");
  const keys = words.map((w) => fold(w).trim()).filter(Boolean);
  const names = (t: string) => {
    const f = fold(t);
    return keys.some((k) => {
      for (let at = f.indexOf(k); at >= 0; at = f.indexOf(k, at + 1)) {
        const before = at === 0 ? "" : f[at - 1]!;
        const after = f[at + k.length] ?? "";
        if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after.replace(/s/, ""))) return true;
      }
      return false;
    });
  };
  let rest = stripConceptMarks(body).replace(/\s+/g, " ").trim();
  while (rest !== "") {
    const whole = firstSentenceOf(rest, Number.POSITIVE_INFINITY);
    if (whole === "") break;
    if (names(whole)) return firstSentenceOf(whole, max);
    rest = rest.slice(rest.indexOf(whole) + whole.length).trim();
  }
  return "";
}

export function splitInlineTex(text: string): InlinePiece[] {
  const out: InlinePiece[] = [];
  for (const p of splitMath(text)) {
    if (p.math) out.push(p); else splitConcepts(p, out);
  }
  return out;
}

function splitMath(text: string): InlinePiece[] {
  const out: InlinePiece[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf("\\(", i);
    if (open < 0) {
      out.push({ math: false, s: text.slice(i) });
      break;
    }
    if (open > i) out.push({ math: false, s: text.slice(i, open) });
    const close = text.indexOf("\\)", open + 2);
    if (close < 0) {
      out.push({ math: true, s: text.slice(open + 2) });
      break;
    }
    out.push({ math: true, s: text.slice(open + 2, close) });
    i = close + 2;
  }
  return out;
}

/** True when every inline-math piece of `text` is closed AND parses. */
export function inlineTexParses(text: string): boolean {
  let depth = 0;
  for (let k = 0; k + 1 < text.length; ++k) {
    if (text[k] === "\\" && text[k + 1] === "(") { if (depth++) return false; ++k; }
    else if (text[k] === "\\" && text[k + 1] === ")") { if (!depth--) return false; ++k; }
  }
  if (depth !== 0) return false;
  return splitInlineTex(text).every(
    (p) => !p.math || renderTex(p.s, "inline").ok);
}
