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

/*---------------------------------------------------------------------------*\
  ChoosingAModelTool -- the chapter "Choosing a model, and choosing which model to
  develop" (tool id `choosing-a-model`; BACKLOG C666 slices K1 and K2), in the
  handbook form (lessonDocument.tsx).

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The page runs nothing: every number
  is read by choosingAModelFacts.ts from generated files (golden rows of sixteen
  cases, counts of the catalogue, instruction-count ratios).  Each row says whether
  it is the engine's, the catalogue's or the page's arithmetic.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Stack, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { DotRows, PointChart } from "./recordedCharts.js";
import {
  CHOOSING_LIMITS, CHOOSING_OPENING, CHOOSING_PROBLEMS, CHOOSING_STEPS,
} from "./choosingAModelLesson.js";
import { CHOOSING_QUIZ, choosingProblemSolutions } from "./choosingAModelQuiz.js";
import {
  AAD_ROWS, APPETITE_ROWS, BUTANOLS, COMPONENTS, COST_MODELS, COST_NOT_MEASURED, COST_ORDER, COSMO_AAD_K, CO2_STATES, DAVIES_MOLALITIES, MODEL_TABLE, PCSAFT_COMPONENTS, STATES,
  costRatio, daviesGamma, liquidVolumeRatio, pitzerGamma, unifacGamma, pairShare, pcsaftRefusal, stepRows, wilsonRefusal, type Row,
} from "./choosingAModelFacts.js";

export const CHOOSING_THEORY_LABEL = "sec:choosing-a-model";

const sig = (v: number | null): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const TITLES: Record<number, string> = {
  1: "The six cells of a claim", 2: "Counts of records, and the engine's own stop sentences",
  3: "Four models of the liquid on one pair", 4: "The binary parameter, scored on the same held-out points",
  5: "Three equations of state against the reference equation", 6: "Where the most physical model answers with two phases",
  7: "Instructions per evaluation, as a ratio to NRTL", 8: "One law with no parameter, beside the model it stands against",
  9: "Two equipment correlations through their own readers", 10: "Two decisions, two outcomes",
  11: "Each line of advice with its number", 12: "Seven questions, exhibits hidden until asked",
};

function NumberCard({ n, extra }: { n: number; extra?: React.ReactNode }): JSX.Element | null {
  const rows: Row[] = stepRows(n);
  if (rows.length === 0 && !extra) return null;
  return (
    <Box p="xs" style={CARD} data-card={`step${n}`}>
      <Title order={5}>{TITLES[n]}</Title>
      {rows.length > 0 && (
        <>
          <OriginMark of="engine" run={{ mode: "recorded", case: "tutorials/props/compare/eosLadder01_water_methane_against_reference", commit: "goldens of the cases named in the last column" }} note="the rows marked engine are golden rows of the case named in the last column" />
          <OriginMark of="page" arithmetic="a ratio, a difference or a percentage of two engine numbers, a count of the catalogue" note="the rows marked page and catalogue are the page's arithmetic and counts" />
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-table={`step${n}`}>
              <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>number of</Table.Th><Table.Th>source</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {rows.map((r, i) => (
                  <Table.Tr key={i} data-number-of={r.by}>
                    <Table.Td>{r.what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{sig(r.value)}</Table.Td>
                    <Table.Td>{r.unit}</Table.Td><Table.Td>{r.by}</Table.Td><Table.Td>{r.of}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
        </>
      )}
      {extra}
    </Box>
  );
}

/** A horizontal bar on a logarithmic axis, one per entry; `value` > 0.  No colour carries a verdict. */
export function LogBars({ items, label }: { items: readonly { id: string; label: string; value: number }[]; label: string }): JSX.Element {
  const W = 420, H = 18, GAP = 6, LEFT = 150;
  const logs = items.map((i) => Math.log10(i.value));
  const lo = Math.floor(Math.min(...logs, 0)), hi = Math.ceil(Math.max(...logs, 0)) || 1;
  const x = (v: number): number => LEFT + ((Math.log10(v) - lo) / (hi - lo)) * (W - LEFT - 10);
  const h = items.length * (H + GAP) + 24;
  const ticks: number[] = [];
  for (let d = lo; d <= hi; d++) ticks.push(d);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${h}`} style={{ width: "100%", maxWidth: 560 }} data-logbars="">
      {ticks.map((d) => (
        <g key={d}>
          <line x1={x(10 ** d)} x2={x(10 ** d)} y1={0} y2={h - 18} stroke="var(--mantine-color-default-border)" />
          <text x={x(10 ** d)} y={h - 4} fontSize={9} textAnchor="middle" fill="currentColor">{`1e${d}`}</text>
        </g>
      ))}
      {items.map((it, k) => (
        <g key={it.id} data-bar={it.id}>
          <text x={LEFT - 6} y={k * (H + GAP) + H - 5} fontSize={10} textAnchor="end" fill="currentColor">{it.label}</text>
          <rect x={x(1)} y={k * (H + GAP)} width={Math.max(2, x(it.value) - x(1))} height={H} fill="var(--mantine-color-gray-6)" />
        </g>
      ))}
    </svg>
  );
}

const appetiteExtra = (
  <Box mt="xs" data-extra="appetite">
    <OriginMark of="engine" run={{ mode: "recorded", case: "data/standards", commit: "bin/curate/model_appetite.py" }} note="the counts are written from the catalogue by a generator; the sentences are the engine's own text" />
    <Box style={SCROLL}>
      <Table withTableBorder withColumnBorders fz="xs" data-table="appetite">
        <Table.Thead><Table.Tr><Table.Th>family</Table.Th><Table.Th>asks of each molecule</Table.Th><Table.Th>records held (of {COMPONENTS})</Table.Th><Table.Th>asks of each pair</Table.Th><Table.Th>pair records</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {APPETITE_ROWS.map((a) => (
            <Table.Tr key={a.id} data-family={a.id}>
              <Table.Td>{a.family}</Table.Td><Table.Td>{a.asks}</Table.Td><Table.Td style={{ textAlign: "right" }}>{a.perComponent ?? "—"}</Table.Td>
              <Table.Td>{a.pairsAsk}</Table.Td><Table.Td style={{ textAlign: "right" }}>{a.perPair ?? "—"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
    <Text size="xs" mt={4} data-pcsaft-list="">Records with PC-SAFT parameters: {PCSAFT_COMPONENTS.join(", ")}.  The NRTL pair records are {sig(pairShare(APPETITE_ROWS.find((a) => a.id === "nrtl")!.perPair ?? 0))} % of the pairs that {COMPONENTS} components can form.</Text>
    <Text size="xs" mt="xs" c="dimmed">The engine's sentence when a loaded component lacks the segment parameters ({MODEL_TABLE.refusals.pcsaft.source}); the component name is filled in by the page:</Text>
    <Text size="xs" style={{ fontFamily: "monospace" }} data-sentence="pcsaft">{pcsaftRefusal("CO2")}</Text>
    <Text size="xs" mt="xs" c="dimmed">The engine's sentence for a Wilson pair that no level of the cascade holds ({MODEL_TABLE.refusals.wilson.source}); the operation and the pair are filled in by the page:</Text>
    <Text size="xs" style={{ fontFamily: "monospace" }} data-sentence="wilson">{wilsonRefusal("nButanol-water")}</Text>
    <Box mt="xs"><LogBars label="Component records held by each family that asks something of a molecule, on a logarithmic axis"
      items={APPETITE_ROWS.filter((a) => a.perComponent !== null && a.perComponent > 0).map((a) => ({ id: a.id, label: a.family, value: a.perComponent! }))} /></Box>
  </Box>
);

const costExtra = (
  <Box mt="xs" data-extra="cost">
    <OriginMark of="engine" run={{ mode: "recorded", case: "tutorials/props/compare/compare_vle_etoh_water", commit: "bin/curate/c666_model_cost.py" }} note="instruction counts of one native run per model, under a counting profiler; never seconds" />
    <LogBars label="Instructions per evaluation of each model, as a ratio to NRTL, on a logarithmic axis"
      items={COST_ORDER.filter((m) => (costRatio(m) ?? 0) > 0).map((m) => ({ id: m, label: m, value: costRatio(m)! }))} />
    <Text size="xs" mt={4} data-extra="not-measured">Not recorded: {COST_NOT_MEASURED}.  Models counted: {Object.keys(COST_MODELS).length}.</Text>
  </Box>
);


/** Chart C2 (step 3): the deviation of the bubble temperature against the number of parameters the model asks of the pair; the same twelve points for four models, COSMO-SAC on its own eleven. */
const aadChart = (
  <Box mt="xs" data-extra="aad-chart">
    <OriginMark of="engine" run={{ mode: "recorded", case: "tutorials/props/compare/compare_vle_etoh_water", commit: "the golden rows of the table above" }} note="every point is a row of the table above; the chart adds no number" />
    <PointChart id="aad-vs-parameters" yLog xLabel="parameters asked of the pair" yLabel="AAD of the bubble temperature, K" xTicks={[0, 2]}
      ariaLabel="Average absolute deviation of the bubble temperature of ethanol and water against the number of parameters the model asks of the pair, on a logarithmic axis"
      series={[
        { id: "twelve", label: "the twelve measured points", marker: "circle", points: AAD_ROWS.map((r) => ({ x: r.asked, y: r.dT, label: r.label, dy: r.id === "nrtl" ? 8 : r.id === "wilson" ? -4 : 0 })) },
        { id: "cosmo", label: "COSMO-SAC, its own eleven points (a different data set: not comparable)", marker: "diamond", points: [{ x: 0, y: COSMO_AAD_K, label: "COSMO-SAC", open: true }] },
      ]} />
  </Box>
);

/** Chart C3 (step 5): the liquid molar volume of the two other equations over SRK's, one row per state (the page's ratios of two engine rows; the reference density needs a molar mass the engine does not print: request N1). */
const LIQUID_STATES: readonly { id: string; label: string }[] = [
  ...(["water_298K_1bar", "water_600K_150bar", "ch4_120K_10bar"] as const).map((id) => ({ id, label: STATES.find((s) => s.id === id)!.label })),
  { id: "co2_280K_60bar", label: CO2_STATES.find((s) => s.id === "co2_280K_60bar")!.label },
];
const volumeChart = (
  <Box mt="xs" data-extra="volume-chart">
    <OriginMark of="page" arithmetic="the liquid molar volume of Peng-Robinson and of PC-SAFT divided by that of SRK at the same state, two engine rows each" note="the ratios of the table above; NOT a deviation from the reference density" />
    <DotRows id="liquid-volume-ratios" xLabel="liquid molar volume over SRK's" refX={{ x: 1, label: "SRK" }} absentWord="no parameters"
      ariaLabel="Liquid molar volume of Peng-Robinson and of PC-SAFT divided by the liquid molar volume of SRK at four states"
      seriesLabels={[{ id: "pr", label: "Peng-Robinson / SRK", marker: "circle" }, { id: "pcsaft", label: "PC-SAFT / SRK", marker: "square" }]}
      rows={LIQUID_STATES.map((s) => ({ id: s.id, label: s.label, values: [{ series: "pr", value: liquidVolumeRatio(s.id, "pr", "srk") }, { series: "pcsaft", value: liquidVolumeRatio(s.id, "pcsaft", "srk") }] }))} />
  </Box>
);

/** Chart C5 (step 8): the sodium activity coefficient of the parameter-free law and of the reference model against molality, on a logarithmic axis. */
const daviesChart = (
  <Box mt="xs" data-extra="davies-chart">
    <OriginMark of="engine" run={{ mode: "recorded", case: "tutorials/props/electrolyte/davies01_band_edge", commit: "the golden rows of the table above" }} note="every point is a row of the table above" />
    <PointChart id="davies-vs-pitzer" xLog xLabel="molality, mol/kg" yLabel="gamma of Na+" xTicks={[0.05, 0.1, 0.5, 1, 2, 4, 6]}
      ariaLabel="Activity coefficient of the sodium ion from the parameter-free law and from the Pitzer model against molality, on a logarithmic axis"
      series={[
        { id: "davies", label: "Davies (no parameter)", marker: "circle", line: true, points: DAVIES_MOLALITIES.map((m) => ({ x: m, y: daviesGamma(m) })) },
        { id: "pitzer", label: "Pitzer-HMW (the reference, not a measurement)", marker: "square", line: true, points: DAVIES_MOLALITIES.map((m) => ({ x: m, y: pitzerGamma(m) })) },
      ]} />
  </Box>
);

const unifacExtra = (
  <Box mt="xs" data-extra="unifac-forms">
    <Text size="xs" c="dimmed">Activity coefficient at infinite dilution in water at 25 degC, two forms of UNIFAC on four isomers (golden rows of unifacDortmund02; no measured value is in the case, so no accuracy is claimed):</Text>
    <Table withTableBorder withColumnBorders fz="xs"><Table.Thead><Table.Tr><Table.Th>isomer</Table.Th><Table.Th>original form</Table.Th><Table.Th>Dortmund form</Table.Th></Table.Tr></Table.Thead>
      <Table.Tbody>{BUTANOLS.map((b) => <Table.Tr key={b}><Table.Td>{b}</Table.Td><Table.Td>{sig(unifacGamma(b, "unifac"))}</Table.Td><Table.Td>{sig(unifacGamma(b, "dortmund"))}</Table.Td></Table.Tr>)}</Table.Tbody></Table>
  </Box>
);

const SIX_CELLS: readonly [string, string][] = [
  ["asks", "the parameters, counted"], ["fedBy", "the measurement that produces them"], ["holds", "how many of them the catalogue holds (generated)"],
  ["costs", "work of one evaluation, as a ratio to a named reference"], ["gives", "a deviation from a measured or reference value, with data set, property and statistic"],
  ["breaks", "a state where the model is importantly wrong, with the engine's number"],
];
const sixCells = (
  <Box mt="xs" data-extra="six-cells">
    <Table withTableBorder withColumnBorders fz="xs"><Table.Tbody>
      {SIX_CELLS.map(([k, v], i) => <Table.Tr key={k}><Table.Td>{i < 4 ? "pan of what it ASKS" : "pan of what it GIVES"}</Table.Td><Table.Td><code>{k}</code></Table.Td><Table.Td>{v}</Table.Td></Table.Tr>)}
    </Table.Tbody></Table>
  </Box>
);

const QUESTIONS: readonly { q: string; shows: string }[] = [
  { q: "Which decision does the model serve, and how sensitive is it to the model?", shows: "step ten: the exchanger and the decanter" },
  { q: "Which parameters does the model ask, and which of them exist?", shows: "step two: the appetite table and the two stop sentences" },
  { q: "What does the measurement of each parameter cost, and can the data fix it?", shows: "steps three and four: the pair and the identifiability of the fit" },
  { q: "Is the state inside the range of the data?", shows: "step eight: the parameter-free law beside the model it stands against" },
  { q: "Does the model keep the limits that are certain?", shows: "step five: the ideal gas as the pressure falls; the Gibbs-Duhem relation, by link" },
  { q: "Where is the model importantly wrong?", shows: "steps five and six: the liquid of water and the two roots" },
  { q: "What does the model cost inside the loop?", shows: "step seven: the ratio of instruction counts" },
];
function Recall(): JSX.Element {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Stack gap={4} mt="xs" data-extra="recall">
      {QUESTIONS.map((x, i) => (
        <Box key={i} data-question={i + 1}>
          <Text size="sm">{i + 1}. {x.q}</Text>
          <button type="button" aria-pressed={open === i} onClick={() => setOpen(open === i ? null : i)} style={{ cursor: "pointer" }}>{open === i ? "hide the exhibit" : "show the exhibit"}</button>
          {open === i && <Text size="xs" c="dimmed" data-exhibit={i + 1}>{x.shows}</Text>}
        </Box>
      ))}
    </Stack>
  );
}

function Problems(): JSX.Element {
  const sol = choosingProblemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]} assumed={<>the numbers of each statement; no property is looked up</>}
        arithmetic="the arithmetic of the steps above, evaluated on the numbers of each statement and on golden rows"
        note="the solutions are the page's arithmetic on the rows of the steps" />
      {CHOOSING_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4}>{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function choosingBlocks(): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const extras: Record<number, React.ReactNode> = { 1: sixCells, 2: appetiteExtra, 3: aadChart, 5: <>{volumeChart}{unifacExtra}</>, 7: costExtra, 8: daviesChart, 12: <Recall /> };
  const steps: LessonBlock[] = CHOOSING_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, bench(<NumberCard n={s.n} extra={extras[s.n]} />)],
  }));
  const tail: LessonBlock[] = CHOOSING_PROBLEMS.length ? [{ id: "problems", title: "Open problems with worked solutions", pieces: [bench(<Problems />)] }] : [];
  return [...steps, ...tail];
}

export function ChoosingAModelTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Choosing a model, and choosing which model to develop",
    question: CHOOSING_OPENING,
    steps: CHOOSING_STEPS,
    quiz: CHOOSING_QUIZ,
    limits: CHOOSING_LIMITS,
    blocks: choosingBlocks(),
  };
  return <LessonDocument tool="choosing-a-model" doc={doc} />;
}

export default ChoosingAModelTool;
