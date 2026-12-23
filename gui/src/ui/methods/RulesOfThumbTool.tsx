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
  DESIGN HEURISTICS -- a handbook chapter on the use of a rule of thumb, and
  the index of the guide that states the rules (C535,
  docs/design/c535-handbook-chapter.md).  The text is in rulesOfThumbLesson.ts.

  Asked for by the owner, 2026-09-01, the same evening the Design Guide could
  not be found in the Help menu.  `docs/designGuide.tex` IS the rules-of-thumb
  reference (its own title is "Process Design Heuristics"), and it was
  unreachable from the app.

  THE CHAPTER CARRIES THE GUIDE'S STRUCTURE AND NO RULE TEXT.  Transcribing
  heuristics here would make a second home for numbers a student acts on,
  several beside named safety standards.  Every row deep-links into the PDF at
  that chapter's own named destination, and the index is DERIVED
  (bin/curate/design_guide_index.py -> generated/designGuideIndex.json, copied
  beside the PDFs by scripts/copyDocs.mjs).  bin/curate/check_rules_of_thumb.py
  holds the code below to that: no number beside a physical unit.

  THE ENGINE COMPUTES NOTHING OF THIS SUBJECT.  The worked examples are
  arithmetic on counts and cost ratios, whose inputs are the examples' own
  and are marked as assumptions; the arithmetic is rulesOfThumbBench.ts.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import { Alert, Anchor, Box, Code, Loader, Stack, Table, Text, TextInput, Title } from "@mantine/core";
import { guideUrl, openGuide } from "../../help/guideLinks.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { DesignTreeFigure, ScreenCostFigure } from "./RulesOfThumbFigures.js";
import { designCount, deviation, insideRange, screenCosts } from "./rulesOfThumbBench.js";
import { RT_LIMITS, RT_OPENING, RT_QUIZ, RT_STEPS } from "./rulesOfThumbLesson.js";
import { RULES_OF_THUMB_QUIZ, RULES_OF_THUMB_STEPS } from "./rulesOfThumbQuiz.js";

const INK = "var(--mantine-color-dimmed)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

type Row = { title: string; label: string };
type Section = Row & { subsections: readonly Row[] };

/** Inputs of the examples: options per decision, designs passed, costs, a range and a run. */
const EX_OPTIONS = [3, 4, 2, 3] as const;
const EX_PASSED = 6;
const EX_C = 2, EX_S = 0.05;
const EX_QA = 2.0, EX_QB = 4.0, EX_QS = 3.5;

const f = (v: number, d: number): string => v.toFixed(d);

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

export function RulesOfThumbTool(): JSX.Element
{
    const [sections, setSections] = useState<Section[] | null>(null);
    const [failed, setFailed] = useState<string | null>(null);
    const [q, setQ] = useState("");

    useEffect(() => {
        //  The index lives beside the PDFs (public/docs), fetched like
        //  guides.json.  A page may fetch; the Help MENU may not, which is
        //  why that one imports a generated module instead.
        const url = new URL("docs/designGuideIndex.json",
                            new URL(import.meta.env.BASE_URL,
                                    window.location.href)).href;
        fetch(url, { cache: "no-cache" })
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
            .then((d) => setSections(d.sections as Section[]))
            //  SAY SO.  An empty list would read as a claim about the guide
            //  rather than about a failed fetch.
            .catch((e) => setFailed(String(e)));
    }, []);

    const shown = useMemo(() => {
        if (!sections) return [];
        const needle = q.trim().toLowerCase();
        if (!needle) return sections;
        return sections
            .map((s) => {
                const hitSelf = s.title.toLowerCase().includes(needle);
                const subs = s.subsections.filter((x) =>
                    x.title.toLowerCase().includes(needle));
                return hitSelf || subs.length > 0
                    ? { ...s, subsections: hitSelf ? s.subsections : subs }
                    : null;
            })
            .filter((s): s is Section => s !== null);
    }, [sections, q]);

    const total = sections
        ? sections.reduce((n, s) => n + 1 + s.subsections.length, 0)
        : 0;

    const alerts = failed !== null ? (
        <Alert variant="light" color="red" title="The index of the guide could not be loaded">
            <Text size="sm">
                <Code>docs/designGuideIndex.json</Code> could not be fetched ({failed}).  The guide itself is
                unaffected and opens from the link at the head of the figure; the list of chapters is empty
                until the index is served beside the guide.
            </Text>
        </Alert>
    ) : null;

    // ---- the figure: the index of the guide, with its filter ---------------------
    const figureBench = (
        <Stack gap={8} data-card="rules-of-thumb-figure">
            <Text size="xs" c={INK}>
                Chapters and sections of{" "}
                <Anchor size="xs" onClick={() => openGuide(guideUrl("designGuide"))}>
                    Process Design Heuristics
                </Anchor>
                , in the order of the guide.  Each row opens the guide at that destination.
            </Text>
            <OriginMark of="reference" note="titles and links only: the index is generated from the guide's own chapter list, and every rule stays in the guide" />
            {sections !== null && (
                <TextInput
                    size="xs"
                    aria-label="Filter the chapters and sections of the guide by title"
                    placeholder={`Filter ${total} chapters and sections by title`}
                    value={q}
                    onChange={(e) => setQ(e.currentTarget.value)}
                />
            )}
            {sections === null && failed === null && <Loader size="sm" />}
            {sections !== null && shown.length === 0 && (
                <Text size="sm" c={INK}>
                    Nothing matches “{q}”.  The guide covers structure, reactors, separation trains,
                    absorption, extraction, membranes, solids, evaporation, exchangers, pinch, fired heaters,
                    compressors, drivers, hydraulics, valves, refrigeration and vacuum, storage, control,
                    relief, effluent, cost and materials.
                </Text>
            )}
            <Box style={{ maxHeight: 320, overflowY: "auto" }} p="xs" data-index-list="">
                {shown.map((s) => (
                    <Box key={s.label}>
                        <Anchor
                            fw={600}
                            onClick={() => openGuide(guideUrl("designGuide", s.label))}
                        >
                            {s.title}
                        </Anchor>
                        {s.subsections.length > 0 && (
                            <Box pl="md" mt={2}>
                                {s.subsections.map((x) => (
                                    <Box key={x.label}>
                                        <Anchor
                                            size="sm"
                                            onClick={() =>
                                                openGuide(guideUrl("designGuide", x.label))}
                                        >
                                            {x.title}
                                        </Anchor>
                                    </Box>
                                ))}
                            </Box>
                        )}
                    </Box>
                ))}
            </Box>
        </Stack>
    );

    // ---- Example 1: the number of designs ---------------------------------------
    const N = designCount(EX_OPTIONS);
    const exampleCount = (
        <Example n={1} title="Number of designs of a problem with four decisions">
            <OriginMark of={["page", "assumption"]} set={["options per decision"]}
                arithmetic={`N = ${EX_OPTIONS.join(" × ")} = ${N}`} />
            <Text size="sm">
                Four decisions offer {EX_OPTIONS.join(", ")} options.  The number of complete designs is the
                product, N = {N}, an upper bound that dependence between the decisions can only lower.
            </Text>
        </Example>
    );

    // ---- Example 2: cost of a screen -------------------------------------------
    const sc = screenCosts(N, EX_PASSED, EX_C, EX_S);
    const exampleScreen = (
        <Example n={2} title="Cost of a screen that passes six of the designs">
            <OriginMark of={["page", "assumption"]} set={["designs passed", "cost of a simulation", "cost of screening one design"]}
                arithmetic="C0 = N c; C1 = N s + n c; s/c < 1 − n/N" />
            <Table withTableBorder withColumnBorders fz="xs" data-example-screen="">
                <Table.Thead><Table.Tr>
                    <Table.Th>N</Table.Th><Table.Th>n</Table.Th><Table.Th>c</Table.Th><Table.Th>s</Table.Th>
                    <Table.Th>C0</Table.Th><Table.Th>C1</Table.Th><Table.Th>C1/C0</Table.Th><Table.Th>1 − n/N</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody><Table.Tr>
                    <Table.Td>{N}</Table.Td><Table.Td>{EX_PASSED}</Table.Td><Table.Td>{f(EX_C, 2)}</Table.Td>
                    <Table.Td>{f(EX_S, 2)}</Table.Td><Table.Td>{f(sc.full, 1)}</Table.Td>
                    <Table.Td>{f(sc.screened, 1)}</Table.Td><Table.Td>{f(sc.screened / sc.full, 3)}</Table.Td>
                    <Table.Td>{f(sc.breakEven, 4)}</Table.Td>
                </Table.Tr></Table.Tbody>
            </Table>
            <Text size="sm">
                With a simulation costing {f(EX_C, 1)} cost units and a screen {f(EX_S, 2)} per design, simulating
                all {N} designs costs {f(sc.full, 1)} and the screened route {f(sc.screened, 1)}, a ratio of{" "}
                {f(sc.screened / sc.full, 3)}.  The ratio s/c = {f(EX_S / EX_C, 3)} is far below the limit{" "}
                {f(sc.breakEven, 4)}, so the cost of the screen leaves the decision to the risk that the best
                design is among the {N - EX_PASSED} discarded.
            </Text>
        </Example>
    );

    // ---- Example 3: deviation of a heuristic from a run ------------------------
    const qh = (EX_QA + EX_QB) / 2;
    const dev = deviation(EX_QS, qh);
    const inside = insideRange(EX_QS, EX_QA, EX_QB);
    const exampleDeviation = (
        <Example n={3} title="Deviation of a stated range from a simulated value">
            <OriginMark of={["page", "assumption"]} set={["lower end of the range", "upper end of the range", "simulated value"]}
                arithmetic="Qh = (Qa + Qb)/2; δ = (Qs − Qh)/Qs; inside when Qa ≤ Qs ≤ Qb" />
            <Table withTableBorder withColumnBorders fz="xs" data-example-deviation="">
                <Table.Thead><Table.Tr>
                    <Table.Th>Qa</Table.Th><Table.Th>Qb</Table.Th><Table.Th>Qh</Table.Th>
                    <Table.Th>Qs</Table.Th><Table.Th>δ</Table.Th><Table.Th>Qs inside [Qa, Qb]</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody><Table.Tr>
                    <Table.Td>{f(EX_QA, 2)}</Table.Td><Table.Td>{f(EX_QB, 2)}</Table.Td><Table.Td>{f(qh, 2)}</Table.Td>
                    <Table.Td>{f(EX_QS, 2)}</Table.Td><Table.Td>{f(dev, 4)}</Table.Td>
                    <Table.Td>{inside ? "inside" : "outside"}</Table.Td>
                </Table.Tr></Table.Tbody>
            </Table>
            <Text size="sm">
                A dimensionless quantity with the stated range {f(EX_QA, 1)} to {f(EX_QB, 1)} returns the centre{" "}
                {f(qh, 1)}; the simulated value {f(EX_QS, 1)} lies inside the range, so the rule holds for the case,
                and the deviation of the centre is {f(100 * dev, 1)} % of the simulated value.
            </Text>
        </Example>
    );

    // ---- the two drawn figures, on the inputs of Examples 1 and 2 ------------------
    const designTree = (
        <DesignTreeFigure options={EX_OPTIONS} passed={EX_PASSED}
            mark={<OriginMark of={["page", "assumption"]} set={["options per decision", "designs passed"]}
                arithmetic="partial designs after each decision = product of the options so far" />} />
    );
    const screenCost = (
        <ScreenCostFigure N={N} n={EX_PASSED} c={EX_C} s={EX_S}
            mark={<OriginMark of={["page", "assumption"]} set={["designs passed", "cost of a simulation", "cost of screening one design"]}
                arithmetic="N c; N s + n c; the same with s = c (1 − n/N)" />} />
    );

    // ---- the chapter: one section per quantity or method, titled by it ---------
    const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
    const blocks: LessonBlock[] = [
        //  The figure stands before its own text: its top is on the first screen.
        { id: "design-heuristic", title: RT_STEPS[0]!.title,
          pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(exampleCount), bench(designTree)] },
        { id: "screening", title: RT_STEPS[1]!.title, pieces: [{ kind: "step", n: 2 }, bench(exampleScreen), bench(screenCost)] },
        { id: "deviation", title: RT_STEPS[2]!.title, pieces: [{ kind: "step", n: 3 }, bench(exampleDeviation)] },
        { id: "standards", title: RT_STEPS[3]!.title, pieces: [{ kind: "step", n: 4 }] },
        { id: "index", title: RT_STEPS[4]!.title, pieces: [{ kind: "step", n: 5 }] },
    ];

    const doc: LessonDoc = {
        form: "handbook",
        title: "Design heuristics: choosing equipment before simulating",
        question: RT_OPENING,
        openingNumber: sections !== null ? (
            <Box data-opening-number="">
                <Text size="sm">
                    The index of the guide lists {sections.length} chapters and {total - sections.length} sections.
                </Text>
                <OriginMark of="reference" note="counted from the generated index of the guide's chapter and section titles" />
            </Box>
        ) : undefined,
        steps: RULES_OF_THUMB_STEPS, quiz: RULES_OF_THUMB_QUIZ, limits: RT_LIMITS,
        blocks,
    };
    return <LessonDocument tool="rules-of-thumb" doc={doc} alerts={alerts} />;
}

export default RulesOfThumbTool;

export { RT_LIMITS, RT_OPENING, RT_QUIZ, RT_STEPS };
