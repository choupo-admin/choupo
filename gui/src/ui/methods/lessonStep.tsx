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
  ONE numbered lesson step, and ONE place that draws it.

  WHY THIS FILE EXISTS.  Seventeen EduTools each carried their own copy of a
  nine-line step renderer, and sixteen lesson modules each declared their own
  identical `export interface LessonStep`.  Measured before this was written:
  the seventeen copies had already drifted into SEVEN distinct variants -- nine
  identical, two pairs, four one-offs -- which is what copy-paste does to a
  thing nobody owns.  The cost was not the duplication itself; it was that any
  change to how a step is PRESENTED cost seventeen edits, so no such change was
  ever made.

  WHAT THAT COST, concretely, and it is why this file exists NOW.  The owner
  read the tools and asked whether a student would know what the symbols in
  the equations mean.  Measured across the sixteen lesson modules: 133 symbol
  uses where the LETTER never appears outside a formula.  Some are harmless
  (Kremser writes `Y = y/(1−y)` and says in words what a mole ratio is, so the
  letter is bound even though a text search cannot see it); some are not
  (`ε ∂c_i/∂t + ρ_b ∂q_i/∂t` opens the breakthrough lesson, and the words
  "porosity" and "bulk density" appear nowhere in that file).  A student meets
  a Greek letter with nothing to attach it to.

  THE REMEDY IS A FIELD, NOT A PROSE PASS.  Definitions scattered through
  paragraphs are exactly the kind of thing that rots with nothing failing --
  this project's standing complaint about prose.  A structured `where` list is
  CHECKABLE: check_lesson_symbols asserts that every symbol appearing in a
  formula is glossed in that step or an earlier one.  What that gate cannot
  check, and says so about itself, is whether a definition is any GOOD.

  THE EQUATIONS ARE LaTeX (2026-09-22, Vitor's order: render them the way the
  guides do).  `formula`, every `derivation[].eq` and every `where[].sym` carry
  LaTeX and are drawn by KaTeX; `body`, `note`, `where[].means` and
  `where[].unit` are prose and are drawn as prose; inside `body`, `note`, a
  `leadsTo.body`, a limit's `body`, a `derivation[].step` and a
  `where[].means` a symbol may be written \\( ... \\) and is drawn by KaTeX
  inline (C277; the last two since 2026-12-12, when thirty lesson files were
  found printing raw LaTeX there), so prose never shows an underscore.

  THREE DECLARATIONS INSIDE AN EQUATION, and check_lesson_symbols reads the
  same three, which is why it no longer guesses:

    * `\text{...}` is PROSE -- an annotation beside the algebra, and a unit
      the page is not teaching (`[\text{kW/K}]`).  Nothing in it is a symbol.
    * `\ce{...}` is a SUBSTANCE (mhchem, which ships inside KaTeX).  `\ce{CO2}`
      is not a symbol a student is owed a definition of.
    * everything else IS a symbol, and a multi-letter one is upright:
      `\mathrm{VCF}`, `\mathrm{NTU}`, `\mathrm{LUB}`.  A unit the page
      deliberately teaches is written this way too and glossed -- the Van
      Heerden lesson does exactly that with the watt.

  So the notation says what each token is, and nothing has to be recognised by
  shape.  The old extractor's chemical-formula regex would have read
  `\mathrm{VCF}` as a substance; this one cannot.

  THE SYMBOL AND THE EQUATION SHARE ONE NOTATION, which is why `sym` is LaTeX
  too and is drawn as inline math.  Writing `\rho_b` in the equation and
  `rho_b` in the gloss beneath it shows a student one quantity in two
  typefaces, and it would force check_lesson_symbols to translate between two
  notations to compare them -- a second home for the notation inside the gate
  built to enforce single-sourcing.  One notation, one tokeniser, both sides.

  A FORMULA THAT DOES NOT PARSE IS DRAWN AS A FAILURE, never degraded: see
  lessonTex.ts for why `throwOnError: false` is the wrong shape here.
\*---------------------------------------------------------------------------*/

import { useEffect, useLayoutEffect, useRef } from "react";
import { Anchor, Box, Text, Title } from "@mantine/core";

import { displayPieces, renderTex, splitInlineTex } from "./lessonTex.js";
import { chapterSlug } from "./chapters.js";
import { ConceptLink, jumpWithReturn } from "./ConceptLink.js";
import { UsedIn } from "./UsedIn.js";
import { lessonReferences } from "./lessonReferences.js";
import { openMethodToolAt, type MethodToolId } from "./registry.js";

/** One symbol, bound to the words it stands for.
 *
 *  `sym` is LaTeX and is drawn as inline math, in the same notation as the
 *  equation above it.  `means` and `unit` are prose: a unit set in math italics
 *  reads as a product of variables, which is what "kg/kg dry solid" must not
 *  look like.
 *
 *  `unit` is optional because not every symbol has one -- a mole fraction, an
 *  effectiveness and a Lewis number are dimensionless, and writing "[-]"
 *  everywhere trains a reader to skip the column.  A symbol that DOES carry a
 *  unit should say so: half of what a student needs from a definition is
 *  which quantity it is, and the other half is what it is measured in. */
export interface SymbolGloss {
  sym: string;
  means: string;
  unit?: string;
}

/** C719: a concept whose explanation IS the step (or limit) that declares it.
 *  One home per concept in the whole tree; the checks are in
 *  gui/tests/conceptLinks.test.ts and the design in docs/design/c719-concept-links.md. */
export interface ConceptDef {
  /** kebab-case, unique in the tree: "hatta-number". */
  readonly id: string;
  /** How the concept is named in a list: "Hatta number". */
  readonly name: string;
  /** The words that mention it elsewhere: ["Hatta number", "Hatta"]. */
  readonly terms: readonly string[];
  /** Contexts that are another sense of a term. */
  readonly not?: readonly string[];
}

export interface LessonStep {
  n: number;
  title: string;
  body: string;
  formula?: string;
  /** Every symbol the formula uses, in the order it uses them.  Omitted only
   *  where the step has no formula; a formula with unglossed symbols is a
   *  gate failure, waived by name in the debt registry while the debt lasts. */
  where?: readonly SymbolGloss[];
  /** HOW THE FORMULA WAS ARRIVED AT, one move per entry.
   *
   *  Added 2026-08-31 under the owner's ruling that EduTools replace the
   *  textbook (credo §10): a lesson that STATES `y = R/(R+1) x + x_D/(R+1)`
   *  has told a student what to plot and nothing about where it came from,
   *  and the first thing that equation stops being is memorable.
   *
   *  It lives on the SHARED step rather than on one page, because the
   *  ruling binds every construction and a field added to McCabe alone
   *  would be copied outward -- which is the drift this file was created to
   *  end (seventeen copies, seven variants, measured).
   *
   *  Each entry is a STATEMENT and the equation it produces.  Prose that
   *  merely restates the equation in words is not a derivation and should
   *  go in `body`; what belongs here is the balance being written, the
   *  substitution being made, or the assumption being spent. */
  derivation?: readonly { readonly step: string; readonly eq?: string }[];
  note?: string;
  /** Concepts this step is the home of (C719). */
  defines?: readonly ConceptDef[];
  /** WHERE THIS STEP LEADS, in ANOTHER EduTool (DEV.md 4c C43).
   *
   *  Vítor, 2026-10-07: a student who learns Kirchhoff in Reaction Enthalpy
   *  may never see that the next links of the same chain -- Gibbs-Helmholtz,
   *  then van 't Hoff -- are taught in Standard State.  A pointer, never a
   *  copy: the other page keeps its content, this one names the step it
   *  continues at and switches to that tool.  `chain` is the one-line map of
   *  the whole structure, drawn as display TeX. */
  leadsTo?: {
    readonly tool: MethodToolId;
    readonly toolLabel: string;
    readonly stepTitle: string;
    readonly body: string;
    readonly chain?: string;
  };
}

/** A limit: something the construction cannot show, named rather than implied. */
export interface LessonLimit { id: string; title: string; body: string; defines?: readonly ConceptDef[]; }

const BORDER = "var(--mantine-color-default-border)";
const FAIL = "var(--mantine-color-red-6)";

/** A displayed equation wider than the page (a phone) scrolls inside its own
 *  box; without this its right end is cut and cannot be reached. */
const DISPLAY_SCROLL = {
  overflowX: "auto", overflowY: "hidden", maxWidth: "100%",
} as const;

/** The least part of its size to which a wide equation is drawn.  KaTeX draws
 *  at 1.21 times the text around it, so 0.65 leaves letters of about 12 px. */
export const LEAST_FIT = 0.65;

/** The part of its size at which an equation of width `needs` fits in `has`:
 *  1 when it fits as it is, never less than LEAST_FIT (then it scrolls). */
export const fitScale = (needs: number, has: number): number =>
  (has <= 0 || needs <= has ? 1 : Math.max(LEAST_FIT, Math.floor((100 * has) / needs) / 100));

/** Before the paint in a browser; a test that renders to text has no layout. */
const useFit = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** A displayed equation.  On a page too narrow for it, equations written side
 *  by side go one below the other, and one still too wide is made smaller
 *  (C1097). */
function DisplayTex({ src }: { src: string }): JSX.Element {
  const ref = useRef<HTMLElement>(null);
  useFit(() => {
    const el = ref.current;
    if (el === null) return undefined;
    let width = -1;
    const fit = (): void => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      el.style.fontSize = "";
      let s = fitScale(el.scrollWidth, width);
      if (s === 1) return;
      el.style.fontSize = `${s}em`;
      // The letters round to whole pixels, so the first try may miss by one.
      for (; s > LEAST_FIT && el.scrollWidth > width; s -= 0.01) el.style.fontSize = `${s - 0.01}em`;
    };
    fit();
    // The fonts of the equation may land after the first measurement.
    void document.fonts?.ready.then(() => { width = -1; fit(); });
    if (typeof ResizeObserver === "undefined") return undefined;
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    return () => seen.disconnect();
  }, [src]);
  const pieces = displayPieces(src);
  return (
    <Box ref={ref} component="span" display="block" data-tex-display="" style={DISPLAY_SCROLL}>
      {pieces.map((p, i) => {
        const r = renderTex(p, "display");
        return r.ok && <Box key={i} component="span" display={pieces.length > 1 ? "inline-block" : "block"} dangerouslySetInnerHTML={{ __html: r.html }} />;
      })}
    </Box>
  );
}

/** A piece of LaTeX, drawn -- or drawn as a FAILURE.
 *
 *  The failure branch is the whole reason this is a component rather than a
 *  one-line call.  KaTeX will happily paint unparsed source in red and carry
 *  on (`throwOnError: false`), which leaves a reader looking at a fragment of
 *  markup dressed as an equation and leaves nothing downstream able to tell.
 *  Here a formula that did not parse says so, names the parse error, and
 *  shows its own source so the page is repairable from what is on it.
 *
 *  `dangerouslySetInnerHTML` is KaTeX's only interface -- it renders to an
 *  HTML string.  The string comes from this repository's own lesson data
 *  through a parser that rejects anything it does not understand, never from
 *  a case file, a run result or anything a user supplies. */
export function Tex(
  { src, mode }: { src: string; mode: "display" | "inline" },
): JSX.Element {
  const r = renderTex(src, mode);
  if (r.ok) {
    return mode === "display"
      ? <DisplayTex src={src} />
      : <Box component="span" display="inline" dangerouslySetInnerHTML={{ __html: r.html }} />;
  }
  return (
    <Box my={4} px="xs" py={4}
      style={{ border: `1px solid ${FAIL}`, borderRadius: 4 }}>
      <Text size="xs" c="red" fw={700}>
        this equation did not render — {r.message}
      </Text>
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {r.source}
      </Text>
    </Box>
  );
}

/** Words between backticks in a lesson text are what a case dictionary holds
 *  (`flow counter`): drawn in the fixed-width face, without the backticks. */
function withCode(text: string): string | JSX.Element[] {
  if (!text.includes("`")) return text;
  return text.split(/`([^`\n]+)`/).map((t, i) => (i % 2 === 1
    ? <Text key={i} span inherit ff="monospace">{t}</Text>
    : <span key={i}>{t}</span>));
}

/** A line of text with its variables set as math: every `\(...\)` piece is
 *  drawn by KaTeX inline (a failure drawn AS a failure, like any `Tex`), the
 *  rest is plain text.  A string with no delimiter renders exactly as before,
 *  so a label not yet converted is unchanged. */
export function TexText({ text }: { text: string }): JSX.Element {
  return (
    <>
      {splitInlineTex(text).map((p, i) => (p.math
        ? <Tex key={i} src={p.s} mode="inline" />
        // C719 S2: a concept mark is a link to the section that explains it.
        : p.concept
          ? <ConceptLink key={i} id={p.concept}>{p.s === "" ? undefined : p.s}</ConceptLink>
          : <span key={i}>{withCode(p.s)}</span>))}
    </>
  );
}

/** A glossary unit as the reader sees it.  The lesson modules carry the engine's
 *  ASCII spelling (`m3/s`, `J/(mol K)`, `-`; rule N9 of C722, held by
 *  check_lesson_notation), which is what a case dictionary accepts; the page
 *  typesets it: a digit that follows a unit letter is an exponent, and a bare
 *  `-` is the word.  Presentation only: no unit is converted. */
export function unitText(unit: string): string | JSX.Element {
  if (unit.trim() === "-") return "dimensionless";
  const parts: (string | JSX.Element)[] = [];
  const re = /(?<![\d.])([A-Za-z\u03a9\u00b5\u03bc])(-?\d+(?:\.\d+)?)(?![\dA-Za-z.])/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(unit)) !== null) {
    parts.push(unit.slice(last, m.index) + m[1]!);
    parts.push(<sup key={k++}>{m[2]!.replace("-", "\u2212")}</sup>);
    last = m.index + m[0].length;
  }
  if (last === 0) return unit;                    // nothing to raise: the string as written
  parts.push(unit.slice(last));
  return <>{parts}</>;
}

/** The definitions of a step's symbols, one line each. */
function glosses(where: readonly SymbolGloss[]): JSX.Element[] {
  return where.map((g) => (
    <Text key={g.sym} size="xs" c="dimmed" style={{ lineHeight: 1.6 }}>
      <Tex src={g.sym} mode="inline" />
      {"  "}<TexText text={g.means} />
      {g.unit ? <Text span c="dimmed"> [{unitText(g.unit)}]</Text> : null}
    </Text>
  ));
}

/** How a page wants its steps drawn.  `foldSymbols` puts each step's
 *  definitions in a folded "Symbols" panel under its equation (C305).
 *  `numbered: false` drops the "n ·" prefix of the title and `titled: false`
 *  the title itself: the handbook form of LessonDocument, where a section is
 *  named by its quantity and its own heading already carries that name.  Both
 *  default to true, and the default draws exactly what was drawn before. */
export interface LessonStepOptions { foldSymbols?: boolean; numbered?: boolean; titled?: boolean }

/** Draw one step.  Every EduTool calls THIS; none of them draws its own. */
export function LessonStepView(
  { step, foldSymbols = false, numbered = true, titled = true }: { step: LessonStep } & LessonStepOptions,
): JSX.Element {
  return (
    <Box>
      {titled && (numbered
        ? <Title order={5}>{step.n} · {step.title}</Title>
        : <Title order={5}>{step.title}</Title>)}
      {/* A blank line in the body is a paragraph break.  HTML folds it into a
          space, so each paragraph is drawn as its own block; a body of one
          paragraph draws exactly what was drawn before. */}
      {step.body.split(/\n{2,}/).map((para, i) => (
        <Text key={i} size="sm" mt={i === 0 ? 4 : 8}><TexText text={para} /></Text>
      ))}
      {step.derivation && step.derivation.length > 0 && (
        <Box my={8} px="sm" py={8}
          style={{ border: `1px solid ${BORDER}`, borderRadius: 4 }}>
          <Text size="xs" c="dimmed" fw={700} tt="uppercase" mb={6}>
            where it comes from
          </Text>
          {step.derivation.map((d, i) => (
            <Box key={i} mb={6}>
              <Text size="sm">
                <Text span c="dimmed" ff="monospace" size="xs">{i + 1}.</Text>
                {"  "}<TexText text={d.step} />
              </Text>
              {d.eq && (
                <Box mt={2} ml={16}><Tex src={d.eq} mode="display" /></Box>
              )}
            </Box>
          ))}
        </Box>
      )}
      {step.formula && (
        <Box my={8} px="sm" py={6} style={{ borderLeft: `3px solid ${BORDER}` }}>
          <Tex src={step.formula} mode="display" />
          {step.where && step.where.length > 0 && (foldSymbols ? (
            /*  FOLDED (DEV.md 4c C305): the definitions are one click away
                instead of standing under every equation.  A native
                <details> keeps every word in the page (Find, print, the
                static render the tests read) -- folded, not removed. */
            <Box component="details" mt={8} data-symbols-panel="">
              <Box component="summary" style={{ cursor: "pointer" }}>
                <Text span size="xs" c="dimmed" fw={600}>
                  Symbols ({step.where.length}) — click to open their definitions
                </Text>
              </Box>
              <Box mt={4}>{glosses(step.where)}</Box>
            </Box>
          ) : (
            <Box mt={8}>{glosses(step.where)}</Box>
          ))}
        </Box>
      )}
      {step.note && <Text size="sm" c="dimmed"><TexText text={step.note} /></Text>}
      {step.leadsTo && (
        <Box my={10} px="sm" py={8}
          style={{ border: `1px solid ${BORDER}`, borderRadius: 4,
                   borderLeft: "3px solid var(--mantine-color-accent-5)" }}>
          <Text size="xs" c="dimmed" fw={700} tt="uppercase" mb={6}>
            where does this lead?
          </Text>
          <Text size="sm"><TexText text={step.leadsTo.body} /></Text>
          {step.leadsTo.chain && (
            <Box mt={6}><Tex src={step.leadsTo.chain} mode="display" /></Box>
          )}
          <Text size="sm" mt={6}>
            {"→ Continue to "}
            <Text span component="a" href="#" fw={600} c="accent"
              onClick={(e) => {
                e.preventDefault();
                const lt = step.leadsTo;
                // AT the step it names (DEV.md 4c C113), not at the top.
                if (lt) jumpWithReturn(e.currentTarget as HTMLElement, lt.tool, chapterSlug(lt.stepTitle));
              }}>
              {step.leadsTo.toolLabel} — “{step.leadsTo.stepTitle}”
            </Text>
          </Text>
        </Box>
      )}
      {step.defines && step.defines.length > 0 && <UsedIn ids={step.defines.map((d) => d.id)} />}
    </Box>
  );
}

/** The renderer every tool used to define for itself: find step `n` in the
 *  module's own list and draw it, or draw nothing if there is no such step.
 *  Returning null rather than throwing is deliberate -- a page that asks for
 *  a step it does not have should lose a paragraph, not the whole tool. */
export function lessonStepper(
  steps: readonly LessonStep[], opts: LessonStepOptions = {},
): (n: number) => JSX.Element | null {
  return (n: number) => {
    const st = steps.find((s) => s.n === n);
    return st ? <LessonStepView key={n} step={st} {...opts} /> : null;
  };
}

/** The limits block, drawn the same way everywhere for the same reason. */
export function LessonLimits(
  { limits, title = "What this does not show" }:
  { limits: readonly LessonLimit[]; title?: string },
): JSX.Element {
  // `data-lesson-limits` and the per-item anchor are how a Find hit on one
  // limit, and the chapter index's "Limits" button, land here (chapters.ts).
  return (
    <Box data-lesson-limits="">
      <Title order={5}>{title}</Title>
      <Box mt={6}>
        {limits.map((l) => (
          <Box key={l.id} mb={8} data-chapter-anchor={chapterSlug(l.title)}>
            <Text size="sm" fw={600}>{l.title}</Text>
            <Text size="sm" c="dimmed"><TexText text={l.body} /></Text>
            {l.defines && l.defines.length > 0 && <UsedIn ids={l.defines.map((d) => d.id)} />}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** THE REFERENCES OF A PAGE, drawn at its end (DEV.md 4c C259 (a)).
 *
 *  One renderer, for the same reason as the step: every tool calls this with
 *  its own id, and the list itself lives in lessonReferences.json, where
 *  check_lesson_references holds every entry to a recorded verification.
 *  The verification is NOT drawn -- it is evidence for a reviewer, and a
 *  reader needs the citation.  A tool with no references draws nothing.
 *
 *  When the page draws its own sources list (`pageSources`), this block
 *  names it and jumps to it rather than repeating it: the two lists then
 *  read as "what this page quotes" and "where to read further". */
export function LessonReferences({ tool }: { tool: MethodToolId }): JSX.Element | null {
  const block = lessonReferences(tool);
  if (!block) return null;
  const own = block.pageSources;
  return (
    <Box data-lesson-references="">
      <Title order={5}>References</Title>
      {own && (
        <Text size="sm" c="dimmed" mt={4}>
          {"What this page quotes, and how each source was read, is listed under "}
          <Text span component="a" href="#" c="accent"
            onClick={(e) => { e.preventDefault(); openMethodToolAt(tool, chapterSlug(own)); }}>
            “{own}”
          </Text>
          {"; the works below are for further reading."}
        </Text>
      )}
      <Box component="ol" mt={6} mb={0} pl={22}>
        {block.references.map((r) => (
          <Box component="li" key={r.doi ?? r.url ?? r.text} mb={6}>
            <Text size="sm">
              {r.text}
              {r.doi && (
                <>{" "}<Anchor href={`https://doi.org/${r.doi}`} target="_blank"
                  rel="noopener noreferrer" size="sm" style={{ overflowWrap: "anywhere" }}>
                  doi:{r.doi}
                </Anchor></>
              )}
              {r.url && (
                <>{" "}<Anchor href={r.url} target="_blank" rel="noopener noreferrer"
                  size="sm" style={{ overflowWrap: "anywhere" }}>
                  read online
                </Anchor></>
              )}
            </Text>
            {r.note && <Text size="xs" c="dimmed">{r.note}</Text>}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
