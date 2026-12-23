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
  lessonQuiz -- a short set of questions with explanatory feedback, shared by
  every EduTool that asks one (first use: `standard-state`, DEV.md 4c, C32;
  every tool, C158).

  A question is DATA on the lesson module, like a LessonStep, so a test can
  hold it and so no page draws its own quiz.  The feedback is shown for a
  wrong answer AND a right one: the point of the page is the reason, not the
  score, so a student who guessed right still reads why.

  EVERY QUESTION NAMES THE STEPS IT TESTS (C158).  `steps` holds the
  lesson's own step numbers -- `LessonStep.n`, or the section number of a
  lesson built of sections -- and the quiz is handed that lesson's list, so
  the pointer it draws under the feedback is the step's OWN title, read from
  the one place the step is defined.  A title typed into the question would
  be a second home for it.  tests/lessonQuiz.test.ts holds every `steps`
  entry to a step that exists.

  A NUMBER IN A QUESTION SAYS WHERE IT CAME FROM (C158, in C112's words:
  engine / page / reference / assumption).  `origins` is drawn as the same
  OriginMark the result panels carry, and the test holds it to the tool's
  registry origins, so a quiz cannot claim an origin its page does not
  draw.  WHETHER a question needs one is the author's judgement and is NOT
  checked: a definition (q = 1 is a saturated liquid) is not a result, and
  no test can tell the two apart.

  Options that are sentences are drawn one per line, full width and
  wrapped; short ones (Yes / No) stay on one row.

  RECOVERY AND DECISION (C535 pilot, S2; docs/design/c535-drying-pilot.md
  section 5).  Three OPTIONAL fields; a question without them behaves exactly
  as before.  `hint` (where to look, never the answer): a wrong FIRST pick
  shows it, strikes the wrong option and allows ONE second pick, which
  resolves as ever.  `justify`: a DECISION; once the choice has resolved the
  student picks WHY, checked the same way, and the feedback names both
  answers.  `data`: the decision's numbers, one origin mark per value.  The
  logic is the pure `pickStatus`, so a test holds it without a browser.
\*---------------------------------------------------------------------------*/

import { useState } from "react";

import { Box, Button, Group, Stack, Text, Title } from "@mantine/core";

import { OriginMark } from "./origin.js";
import type { OriginKind } from "./originKinds.js";

/** The second half of a decision: why the choice was right. */
export interface QuizJustify {
  q: string;
  options: readonly string[];
  correct: number;
  /** Names the numbers that decided it. */
  feedback: string;
  /** Optional where-to-look for a wrong first justification; else the question's `hint`. */
  hint?: string;
}

/** One value of a decision's data, with its own origin. */
export interface QuizDatum {
  label: string;
  value: string;
  origin: OriginKind;
  note?: string;
}

export interface QuizQuestion {
  id: string;
  /** The question, as a sentence ending in a question mark. */
  q: string;
  /** The answers offered; `displayOrder` decides the order drawn. */
  options: readonly string[];
  /** Index into `options` of the right one. */
  correct: number;
  /** Why -- shown whatever was chosen. */
  feedback: string;
  /** The lesson steps this question tests (their `n`), at least one. */
  steps: readonly number[];
  /** Where a number the question quotes came from (C112's words). */
  origins?: readonly OriginKind[];
  /** WHERE TO LOOK, not the answer.  Present => a wrong first pick shows this and allows a second. */
  hint?: string;
  /** The step the hint points at (its title is read from the lesson). */
  hintStep?: number;
  /** Present => a DECISION: after the choice resolves, the student picks why. */
  justify?: QuizJustify;
  /** The decision's own data, one origin per value. */
  data?: readonly QuizDatum[];
}

/** What the quiz needs to know about the lesson it closes: each step's
 *  number and title, so a question can point back to the step by name. */
export interface QuizStepRef {
  n: number;
  title: string;
}

export type PickStatus = "open" | "hint" | "resolved";

/** Where a pick sequence stands.  No hint: the first pick resolves.  With a
 *  hint: a right pick resolves; a wrong FIRST pick shows the hint; the
 *  second pick resolves whatever it is. */
export function pickStatus(
  spec: { correct: number; hint?: string }, tries: readonly number[],
): PickStatus {
  if (tries.length === 0) return "open";
  const last = tries[tries.length - 1];
  if (last === spec.correct) return "resolved";
  if (!spec.hint) return "resolved";
  return tries.length >= 2 ? "resolved" : "hint";
}

/** THE ORDER IN WHICH THE OPTIONS ARE DRAWN.  An author writes the right answer where it comes to hand, and in dozens of quizzes that was always
 *  the same place.  The order drawn is a fixed shuffle seeded by the question's own text: the same for every reader and every visit, and unrelated
 *  to `correct`.  Options that are all numbers are drawn in ascending order; "Neither", "Both", "None" and "All" close the list. */
export function displayOrder(seedText: string, options: readonly string[]): number[] {
  const idx = options.map((_, k) => k);
  const num = options.map((o) => (/^[-\u2212]?\d[\d ,]*(\.\d+)?( ?[^\d\s]{1,12})?$/.test(o.trim()) ? parseFloat(o.replace("\u2212", "-").replace(/[ ,]/g, "")) : NaN));
  if (num.every((x) => Number.isFinite(x))) return idx.sort((a, b) => num[a]! - num[b]! || a - b);
  let h = 2166136261;
  for (const ch of seedText) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 16777619) >>> 0; }
  const next = (): number => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [idx[i], idx[j]] = [idx[j]!, idx[i]!]; }
  const closing = (k: number): number => (/^(neither|both|none|all|nothing)\b/i.test(options[k]!) ? 1 : 0);
  return idx.map((k, at) => ({ k, at })).sort((a, b) => closing(a.k) - closing(b.k) || a.at - b.at).map((x) => x.k);
}

/** An option this long reads as a sentence and is drawn on a line of its own. */
const SENTENCE_OPTION = 28;

function OptionRow({ seedText, options, correct, tries, hinted, onPick }: {
  /** The question's sentence: seeds the order of display. */
  seedText: string;
  options: readonly string[];
  correct: number;
  tries: readonly number[];
  /** Does this question own a hint (so a struck option is drawn)? */
  hinted: boolean;
  onPick: (k: number) => void;
}): JSX.Element {
  const status = pickStatus({ correct, hint: hinted ? "-" : undefined }, tries);
  const answered = status === "resolved";
  const p = tries[tries.length - 1];
  const sentences = options.some((o) => o.length > SENTENCE_OPTION);
  const buttons = displayOrder(seedText, options).map((k) => {
    const o = options[k]!;
    const struck = hinted && tries.includes(k) && k !== correct && !(answered && k === p);
    return (
      <Button key={o} size="compact-xs"
        fullWidth={sentences} justify={sentences ? "flex-start" : undefined}
        styles={sentences ? {
          root: { height: "auto", paddingTop: 4, paddingBottom: 4 },
          label: { whiteSpace: "normal", textAlign: "left", lineHeight: 1.35 },
        } : undefined}
        variant={answered && k === p ? "filled" : "light"}
        color={!answered ? "gray" : k === correct ? "teal"
          : k === p ? "red" : "gray"}
        {...(struck ? { disabled: true, "data-struck": "" } : {})}
        {...(struck ? { td: "line-through" } : {})}
        onClick={() => onPick(k)}>
        {o}
      </Button>
    );
  });
  return sentences
    ? <Stack gap={4} mt={6}>{buttons}</Stack>
    : <Group gap="xs" mt={6}>{buttons}</Group>;
}

/** One question, drawn from its pick sequences (a pure view of its state). */
export function QuizQuestionView({ qq, index, tries, justTries, lesson, numbered = true,
  onPick, onPickJustify }: {
  qq: QuizQuestion;
  index: number;
  tries: readonly number[];
  justTries: readonly number[];
  lesson: readonly QuizStepRef[];
  numbered?: boolean;
  onPick: (k: number) => void;
  onPickJustify: (k: number) => void;
}): JSX.Element {
  const titleOf = (n: number): string => {
    const s = lesson.find((x) => x.n === n);
    if (!s) return `${n}`;
    return numbered ? `${n} · ${s.title}` : s.title;
  };
  const status = pickStatus(qq, tries);
  const answered = status === "resolved";
  const p = tries[tries.length - 1];
  const right = answered && p === qq.correct;
  const j = qq.justify;
  const jStatus = j ? pickStatus({ correct: j.correct, hint: j.hint ?? qq.hint }, justTries) : "open";
  const jp = justTries[justTries.length - 1];
  const hintLook = qq.hintStep !== undefined ? titleOf(qq.hintStep) : undefined;
  return (
    <Box px="sm" py={8} data-quiz-question={qq.id}
      style={{ border: "1px solid var(--mantine-color-default-border)",
        borderRadius: 4 }}>
      <Text size="sm">
        <Text span c="dimmed" ff="monospace" size="xs">{index + 1}.</Text>
        {"  "}{qq.q}
      </Text>
      {qq.origins && qq.origins.length > 0 && (
        <Box mt={2}><OriginMark of={qq.origins} /></Box>
      )}
      {qq.data && qq.data.length > 0 && (
        <Box mt={6} data-quiz-data="">
          <table style={{ borderCollapse: "collapse", fontSize: 12 }}>
            <tbody>
              {qq.data.map((d) => (
                <tr key={d.label}>
                  <td style={{ padding: "1px 10px 1px 0" }}>{d.label}</td>
                  <td style={{ padding: "1px 10px 1px 0", fontFamily: "monospace" }}>{d.value}</td>
                  <td><OriginMark of={d.origin} note={d.note} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Box>
      )}
      <OptionRow seedText={qq.q} options={qq.options} correct={qq.correct} tries={tries}
        hinted={qq.hint !== undefined} onPick={onPick} />
      {status === "hint" && (
        <Text size="sm" mt={6} c="orange" data-quiz-hint="">
          <b>Not yet.</b>{" "}
          <Text span c="var(--mantine-color-text)">{qq.hint}</Text>
          {hintLook && <Text span size="xs" c="dimmed">{" "}Look at: {hintLook}</Text>}
        </Text>
      )}
      {answered && !j && (
        <>
          <Text size="sm" mt={6} c={right ? "teal" : "red"}>
            <b>{right ? "Yes." : `No — ${qq.options[qq.correct]}.`}</b>{" "}
            <Text span c="var(--mantine-color-text)">{qq.feedback}</Text>
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            {"Back to: "}
            {qq.steps.map(titleOf).join("; ")}
          </Text>
        </>
      )}
      {answered && j && (
        <Box mt={8} data-quiz-justify="">
          <Text size="sm" c={right ? "teal" : "red"}>
            <b>{right ? "Yes." : `No — ${qq.options[qq.correct]}.`}</b>{" "}
            <Text span c="var(--mantine-color-text)">{qq.feedback}</Text>
          </Text>
          <Text size="sm" mt={6}>{j.q}</Text>
          <OptionRow seedText={j.q} options={j.options} correct={j.correct} tries={justTries}
            hinted={(j.hint ?? qq.hint) !== undefined} onPick={onPickJustify} />
          {jStatus === "hint" && (
            <Text size="sm" mt={6} c="orange" data-quiz-hint="">
              <b>Not yet.</b>{" "}
              <Text span c="var(--mantine-color-text)">{j.hint ?? qq.hint}</Text>
            </Text>
          )}
          {jStatus === "resolved" && (
            <>
              <Text size="sm" mt={6} c={jp === j.correct ? "teal" : "red"} data-quiz-decision="">
                <b>{jp === j.correct ? "Yes." : "No."}</b>{" "}
                <Text span c="var(--mantine-color-text)">
                  Decision: {qq.options[qq.correct]}. Reason: {j.options[j.correct]}.{" "}
                  {j.feedback}
                </Text>
              </Text>
              <Text size="xs" c="dimmed" mt={4}>
                {"Back to: "}
                {qq.steps.map(titleOf).join("; ")}
              </Text>
            </>
          )}
        </Box>
      )}
    </Box>
  );
}

export function LessonQuiz({ title, questions, lesson, numbered = true }: {
  /** The h5 above the questions; omitted inside a check block, which carries its own title. */
  title?: string;
  questions: readonly QuizQuestion[];
  /** The lesson's steps (or sections), in which `steps` are looked up. */
  lesson: readonly QuizStepRef[];
  /** Does the page print the step's number in its heading?  A lesson of
   *  unnumbered sections points back by the title alone. */
  numbered?: boolean;
}): JSX.Element {
  const [tries, setTries] = useState<{ [id: string]: number[] }>({});
  const [justTries, setJustTries] = useState<{ [id: string]: number[] }>({});
  return (
    <Box data-lesson-quiz="">
      {title && <Title order={5}>{title}</Title>}
      <Stack gap="sm" mt={6}>
        {questions.map((qq, i) => (
          <QuizQuestionView key={qq.id} qq={qq} index={i}
            tries={tries[qq.id] ?? []} justTries={justTries[qq.id] ?? []}
            lesson={lesson} numbered={numbered}
            onPick={(k) => {
              const cur = tries[qq.id] ?? [];
              //  No hint: today's behaviour, the last click is the pick.
              if (!qq.hint) { setTries({ ...tries, [qq.id]: [k] }); return; }
              if (pickStatus(qq, cur) === "resolved") return;
              setTries({ ...tries, [qq.id]: [...cur, k] });
            }}
            onPickJustify={(k) => {
              const j = qq.justify;
              if (!j) return;
              const cur = justTries[qq.id] ?? [];
              if (pickStatus({ correct: j.correct, hint: j.hint ?? qq.hint }, cur) === "resolved") return;
              setJustTries({ ...justTries, [qq.id]: [...cur, k] });
            }} />
        ))}
      </Stack>
    </Box>
  );
}
