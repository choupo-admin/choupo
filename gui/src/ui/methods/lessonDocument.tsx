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
  LessonDocument -- the ONE renderer of an EduTool chapter (C535, slice S1).

  A chapter builds a LessonDoc (its hooks and interactive cards stay in its
  own component) and hands it here.  The renderer draws, always in this order:
  the scroll container, the title, the question text, the optional ten-minute lead box (after the introduction), then h4 sections with
  FIXED titles ("The question", "Try it with the engine", "What you see",
  "Why it goes wrong", "Check yourself", "Limits and sources").  A section
  with nothing in it is omitted; the quiz, the limits and the references are
  placed by this file only.  It wraps LessonStepView, LessonQuiz,
  LessonLimits and LessonReferences; it re-implements none of them.

  Second path (C535 S1, opt-in): a doc may carry `blocks` instead of
  `sections`.  A block is one of five ANCHORS (question, act, explain, check,
  limits; "diagnose" where a failure is worth a chapter), in any order and
  repeated; a `predict` piece hides what follows until the student commits a
  prediction; a lead may be a `LeadSpec` (it orients and gives no number).
  A doc with `sections` and a ReactNode lead draws exactly the DOM it drew
  before (tests/lessonAnchors.test.ts holds the recorded string).

  Third path (C535, docs/design/c535-handbook-chapter.md; opt-in, pilot on
  Psychrometrics): `form: "handbook"` on a `blocks` doc.  The chapter is drawn
  as a handbook chapter: the title; the opening paragraph in normal ink (the
  chapter's summary; `openingNumber` under it); NO lead box, whatever the doc
  carries; each block a plain section under its own title, with no anchor tag
  and no anchor attribute; a step without the "n ·" prefix, and without its
  title where the section's title is the same words; the foot quiz under
  "Problems", pointing back by title; "Limits and sources" as on every page.
  A doc without `form` is drawn exactly as before.
\*---------------------------------------------------------------------------*/

import { isValidElement, type ReactNode } from "react";
import { Anchor, Box, Group, Paper, Stack, Text, Title } from "@mantine/core";

import { LessonQuiz, type QuizQuestion, type QuizStepRef } from "./lessonQuiz.js";
import {
  LessonLimits, LessonReferences, LessonStepView, TexText, type LessonLimit, type LessonStep,
} from "./lessonStep.js";
import { LessonPredict, type Prediction } from "./lessonPredict.js";
import type { MethodToolId } from "./registry.js";

export type { Prediction } from "./lessonPredict.js";

export type SectionId = "question" | "try" | "see" | "why";

export type Piece =
  | { kind: "step"; n: number }               // LessonStepView over doc.steps
  | { kind: "heading"; title: string }        // unnumbered h5 (keeps old chapter keys)
  | { kind: "bench"; node: ReactNode }        // an interactive card the chapter built
  // The three kinds below are for `blocks` docs only (a `sections` doc ignores them).
  | { kind: "predict"; id: string; children: ReactNode }  // children drawn only after commit
  | { kind: "check"; ids: readonly string[] }             // these quiz items, here, not at the foot
  | { kind: "decision"; id: string };                     // the decision item's slot (S2 fills it)

export type AnchorId = "question" | "act" | "explain" | "check" | "limits";

export interface LessonBlock {
  id: string;                          // the lead's "short of time" link target
  /** "diagnose" only where a failure is worth it.  Omitted in a handbook
   *  chapter, whose sections are plain; elsewhere a block without one is "explain". */
  anchor?: AnchorId | "diagnose";
  title?: string;                      // the chapter's own words
  pieces: readonly Piece[];
}

/** A lead that orients and gives no number; `conclusionAt` is a LessonBlock.id. */
export interface LeadSpec { orient: ReactNode; conclusionAt?: string }

export interface LessonDoc {
  title: string;
  question: string;
  /** The ten-minute lead (the question, the one idea, one worked number); optional. */
  lead?: ReactNode | LeadSpec;
  /** Full steps, or (a chapter of numbered cards it draws itself) just the
   *  number and title the quiz points back to. */
  steps: readonly (LessonStep | QuizStepRef)[];
  quiz: readonly QuizQuestion[];
  limits: readonly LessonLimit[];
  /** Today's path.  Exactly one of `sections` and `blocks`. */
  sections?: Readonly<Record<SectionId, readonly Piece[]>>;
  /** The anchor path: blocks in the given order. */
  blocks?: readonly LessonBlock[];
  /** The predictions the `predict` pieces point to (by id). */
  predictions?: readonly Prediction[];
  /** "handbook": the chapter is a handbook chapter (see the head of this file).
   *  Needs `blocks`; `question` is then the opening paragraph, drawn in normal
   *  ink with its \\( ... \\) symbols set as math, and `lead` is not drawn. */
  form?: "handbook";
  /** Handbook form only: the one number of the opening paragraph, with its origin mark. */
  openingNumber?: ReactNode;
}

/** Anchor tags in the student's words. */
export const ANCHOR_TAGS: Readonly<Record<AnchorId | "diagnose", string>> = {
  question: "Question",
  act: "Your turn",
  explain: "What happened, and why",
  check: "Check",
  diagnose: "What can go wrong",
  limits: "Limits and sources",
};

/** The section id a block keeps for harness selectors (check and limits are
 *  emitted once, by the foot). */
const BLOCK_SECTION: Readonly<Partial<Record<AnchorId | "diagnose", SectionId>>> = {
  question: "question", act: "try", explain: "see", diagnose: "why",
};

/** The DOM id of a block: what a link inside the chapter (a conclusion that
 *  points back to the section answering each question) scrolls to. */
export const blockDomId = (id: string): string => `lesson-block-${id}`;

/** Fixed titles, fixed order: the reader learns one skeleton. */
const SECTION_TITLES: readonly { id: SectionId; title: string }[] = [
  { id: "question", title: "The question" },
  { id: "try", title: "Try it with the engine" },
  { id: "see", title: "What you see" },
  { id: "why", title: "Why it goes wrong" },
];

/** The one place a quiz is drawn, from `doc.quiz` (the doc passed is the subset to draw). */
function QuizOf({ doc, inBlock = false }: { doc: LessonDoc; inBlock?: boolean }): JSX.Element {
  // Inside a check block the block's own title heads the questions; a second
  // "Check your understanding" under it would repeat on every check block.
  // A handbook chapter heads its questions "Problems" itself, and its steps carry no number,
  // so a question points back by title alone.
  const handbook = doc.form === "handbook";
  return <LessonQuiz title={inBlock || handbook ? undefined : "Check your understanding"} questions={doc.quiz} lesson={doc.steps} numbered={!handbook} />;
}

function drawPiece(doc: LessonDoc, p: Piece, i: number, sectionTitle?: string): ReactNode {
  if (p.kind === "predict") {
    const pr = doc.predictions?.find((x) => x.id === p.id);
    return pr ? <LessonPredict key={`p${i}`} prediction={pr}>{p.children}</LessonPredict> : null;
  }
  if (p.kind === "decision") return <Box key={`d${i}`} data-lesson-decision={p.id} />;
  if (p.kind === "check") {
    const qs = doc.quiz.filter((q) => p.ids.includes(q.id));
    return qs.length === 0 ? null : <QuizOf key={`c${i}`} doc={{ ...doc, quiz: qs }} inBlock />;
  }
  if (p.kind === "heading") return <Title key={`h${i}`} order={5}>{p.title}</Title>;
  if (p.kind === "bench") return <Box key={`b${i}`}>{p.node}</Box>;
  const st = doc.steps.find((s) => s.n === p.n);
  // A step the chapter does not have loses a paragraph, never the page.
  if (!st || !("body" in st)) return null;
  // Handbook: no step number; no step title where the section's own title says the same.
  if (doc.form === "handbook")
    return <LessonStepView key={`s${p.n}`} step={st} numbered={false} titled={st.title !== sectionTitle} />;
  return <LessonStepView key={`s${p.n}`} step={st} />;
}

/** The ten-minute lead box, the same on every chapter: LessonDocument draws
 *  it under the question, and a chapter that keeps its own sequence (the
 *  pinch page's three moments) draws it at its head. */
export function LessonLead({ lead, shortcut }: { lead: ReactNode; shortcut?: { id: string; title: string } }): JSX.Element {
  return (
    <Paper withBorder p="sm" radius="sm" mt="xs" data-lesson-lead
      style={{ borderLeft: "4px solid var(--mantine-color-blue-6)" }}>
      <Text size="xs" fw={700} tt="uppercase" c="blue">In ten minutes</Text>
      <Box fz="sm" fw={500} mt={4}>{lead}</Box>
      {shortcut && (
        <Text size="xs" mt={4} data-lesson-shortcut={shortcut.id}>
          Short of time? The answer is under{" "}
          {/* inline-block: the title wraps inside its own box, never across two lines of the sentence, so its centre is
              the link (checkGui at 390 px, 2026-12-05: a link split across two lines was tapped through at its centre) */}
          <Anchor href={`#${blockDomId(shortcut.id)}`} size="xs" style={{ display: "inline-block" }}
            onClick={(e) => {
              e.preventDefault();
              try { document.getElementById(blockDomId(shortcut.id))?.scrollIntoView({ behavior: "smooth" }); }
              catch { /* no DOM: the link still works as a fragment */ }
            }}>{shortcut.title}</Anchor> ↓
        </Text>
      )}
    </Paper>
  );
}

const isLeadSpec = (l: unknown): l is LeadSpec =>
  typeof l === "object" && l !== null && !isValidElement(l) && "orient" in l;

/** What is wrong with a blocks-doc's lead: a digit, or the text of an option
 *  the quiz marks right.  Used by tests/lessonAnchors.test.ts. */
export function leadProblems(doc: LessonDoc, text: string): string[] {
  const out: string[] = [];
  if (/\d/.test(text)) out.push("the lead holds a digit");
  const low = text.toLowerCase();
  for (const q of doc.quiz) {
    const right = q.options[q.correct]?.trim().toLowerCase();
    if (right && right.length >= 8 && low.includes(right)) out.push(`the lead repeats the right answer of ${q.id}`);
  }
  return out;
}

/** A handbook section: its title and its pieces, nothing else. */
function drawHandbookSection(doc: LessonDoc, b: LessonBlock): ReactNode {
  return (
    <Stack key={b.id} gap="md" id={blockDomId(b.id)} data-handbook-section={b.id}>
      {b.title && <Title order={4}>{b.title}</Title>}
      {b.pieces.map((p, i) => drawPiece(doc, p, i, b.title))}
    </Stack>
  );
}

function drawBlock(doc: LessonDoc, b: LessonBlock, firstCheck = false): ReactNode {
  const anchor = b.anchor ?? "explain";
  const section = BLOCK_SECTION[anchor];
  return (
    <Stack key={b.id} gap="md" id={blockDomId(b.id)} data-lesson-anchor={anchor}
      {...(section ? { "data-lesson-section": section } : {})}
      // A link written to the old one-quiz page (#check-your-understanding)
      // opens the first check block (chapters.ts resolves data-chapter-anchor).
      {...(firstCheck ? { "data-chapter-anchor": "check-your-understanding" } : {})}>
      {/* The anchor tag sits BESIDE the h4, not in it: the chapter key is read
          from the h4's text (chapters.ts) and must be the block's title alone. */}
      <Group gap={8} align="baseline" wrap="nowrap">
        <Text span size="xs" fw={700} tt="uppercase" c="blue" data-lesson-anchor-tag="">
          {ANCHOR_TAGS[anchor]}
        </Text>
        {b.title && <Title order={4}>{b.title}</Title>}
      </Group>
      {b.pieces.map((p, i) => drawPiece(doc, p, i))}
    </Stack>
  );
}

/** The page of a lesson.  A long file path breaks at the edge of a phone and never widens the page. */
const LESSON_PAGE = { flex: 1, minHeight: 0, overflowY: "auto", overflowWrap: "break-word" } as const;

export function LessonDocument(
  { tool, doc, alerts }: { tool: MethodToolId; doc: LessonDoc; alerts?: ReactNode },
): JSX.Element {
  // Quiz items no `check` piece placed stay at the foot, as before.
  const placed = new Set<string>();
  for (const b of doc.blocks ?? []) for (const p of b.pieces) if (p.kind === "check") p.ids.forEach((i) => placed.add(i));
  const foot = doc.quiz.filter((q) => !placed.has(q.id));
  const firstCheckId = (doc.blocks ?? []).find((b) => b.anchor === "check")?.id;
  if (doc.form === "handbook") {
    return (
      <Box style={LESSON_PAGE} px="md" py="sm">
        <Stack gap="md" style={{ maxWidth: 940, margin: "0 auto" }}>
          <Box data-handbook-opening="">
            <Title order={3}>{doc.title}</Title>
            <Text size="sm" mt="xs"><TexText text={doc.question} /></Text>
            {doc.openingNumber && <Box mt={4}>{doc.openingNumber}</Box>}
          </Box>
          {alerts}
          {(doc.blocks ?? []).map((b) => drawHandbookSection(doc, b))}
          {foot.length > 0 && (
            // A link written to a one-quiz page (#check-your-understanding) opens the problems.
            <Stack gap="md" data-lesson-section="check" data-chapter-anchor="check-your-understanding">
              <Title order={4}>Problems</Title>
              <QuizOf doc={{ ...doc, quiz: foot }} />
            </Stack>
          )}
          <Stack gap="md" data-lesson-section="limits">
            <Title order={4}>Limits and sources</Title>
            {doc.limits.length > 0 && <LessonLimits limits={doc.limits} title="Limits" />}
            <LessonReferences tool={tool} />
          </Stack>
        </Stack>
      </Box>
    );
  }
  return (
    <Box style={LESSON_PAGE} px="md" py="sm">
      <Stack gap="md" style={{ maxWidth: 940, margin: "0 auto" }}>
        <Box>
          <Title order={3}>{doc.title}</Title>
          <Text size="sm" c="dimmed" mt="xs">{doc.question}</Text>
          {doc.lead && (isLeadSpec(doc.lead)
            ? <LessonLead lead={doc.lead.orient} shortcut={(() => {
              const b = doc.blocks?.find((x) => x.id === (doc.lead as LeadSpec).conclusionAt);
              return b ? { id: b.id, title: b.title ?? ANCHOR_TAGS[b.anchor ?? "explain"] } : undefined;
            })()} />
            : <LessonLead lead={doc.lead} />)}
        </Box>
        {alerts}
        {doc.blocks && doc.blocks.map((b) => drawBlock(doc, b, b.id === firstCheckId))}
        {!doc.blocks && doc.sections && SECTION_TITLES.map(({ id, title }) => {
          const pieces = doc.sections![id];
          if (pieces.length === 0) return null;
          return (
            <Stack key={id} gap="md" data-lesson-section={id}>
              <Title order={4}>{title}</Title>
              {pieces.map((p, i) => drawPiece(doc, p, i))}
            </Stack>
          );
        })}
        {foot.length > 0 && (
          <Stack gap="md" data-lesson-section="check" {...(doc.blocks ? { "data-lesson-anchor": "check" } : {})}>
            <Title order={4}>Check yourself</Title>
            <QuizOf doc={{ ...doc, quiz: foot }} />
          </Stack>
        )}
        <Stack gap="md" data-lesson-section="limits" {...(doc.blocks ? { "data-lesson-anchor": "limits" } : {})}>
          <Title order={4}>Limits and sources</Title>
          {doc.limits.length > 0 && <LessonLimits limits={doc.limits} title="What this does not show" />}
          <LessonReferences tool={tool} />
        </Stack>
      </Stack>
    </Box>
  );
}
