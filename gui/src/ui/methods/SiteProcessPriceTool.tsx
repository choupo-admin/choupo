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
  SiteProcessPriceTool -- the chapter "Where to build it, what to make, and
  what it sells for" (commission C212, the market side; a handbook chapter
  with a live engine since C535, docs/design/c535-handbook-chapter.md).  The
  chapter is DATA (siteProcessPriceLesson.ts); the arithmetic is
  siteProcessPriceMath.ts's, held by tests/siteProcessPrice.test.ts.

  FORM.  `form: "handbook"`: the opening paragraph is the summary; the figure
  (the margin chain from the shelf price to the plant gate) and its controls
  come first; one section per quantity or method; nine worked examples where
  their quantity is defined; problems last.

  WHAT IS THE ENGINE'S.  One live run (choupoSolve in the browser) of
  batch/plant/donepezil01_tablets.  The engine computes none of the three
  calculations of the chapter; it publishes what they are set beside: the
  mass balance (process mass intensity of the whole flowsheet, Example 4),
  the batch plan (cycle times, the lot, Example 6) and the declared price of
  the product with the mass of one tablet (the ex-factory price, Example 9).
  WHAT IS THE PAGE'S, marked so: the weighted matrix and its crossing
  weights, the patent example, the margin chain, and every re-evaluation of
  the engine's numbers.  SET BY THE READER: the controls and the stages.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Anchor, Badge, Box, Button, Group, Loader, NativeSelect, NumberInput, Stack, Table, Text, TextInput, Title,
} from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { inkVar } from "../../theme/inks.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";
import {
  SITE_PROCESS_PRICE_LIMITS, SITE_PROCESS_PRICE_OPENING, SITE_PROCESS_PRICE_QUIZ, SITE_PROCESS_PRICE_STEPS,
} from "./siteProcessPriceLesson.js";
import {
  SITE_PROMPTS, chainDown, chainUp, engineMassBasis, flipTable, leaderAtMultiple, lotRates, lotScale,
  matrixStart, patentBasis, patentStart, pricePerUnit, rankOf, scoresWithWeight, stageProblem, stagesStart,
  weightedScores, type Criterion, type PatentExample, type Stage, type StageKind,
} from "./siteProcessPriceMath.js";
import { rangeLabel, type FactorId } from "./siteProcessPriceRanges.js";

/** The witness: the donepezil tablet plant, its mass balance, batch plan and declared price. */
export const SITE_PROCESS_PRICE_WITNESS = "batch/plant/donepezil01_tablets";
const PRODUCT = "packagedTablets";

const f = (x: number | null | undefined, p = 2): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "—" : x.toFixed(p));

const INK = "var(--mantine-color-dimmed)";
const TEXTC = "var(--mantine-color-text)";
const SERIES = [inkVar.info, inkVar.heat, inkVar.success, inkVar.experimental, inkVar.warning] as const;

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

function Num({ label, value, onChange, unit, step: st = 1, min = 0, w = 120, factor }: {
  label: string; value: number; onChange: (v: number) => void; unit?: string;
  step?: number; min?: number; w?: number; factor?: FactorId;
}): JSX.Element {
  const input = (
    <NumberInput size="xs" label={label} description={unit} value={value} min={min} step={st} w={w}
      onChange={(v) => { if (typeof v === "number" && Number.isFinite(v)) onChange(v); }} />
  );
  if (!factor) return input;
  //  C212: the cited range of the factor, or the plain statement that none is.
  return (
    <Box data-factor={factor}>
      {input}
      <Text size="10px" c="dimmed" data-range="">{rangeLabel(factor)}</Text>
    </Box>
  );
}

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

function Figure({ children, caption }: { children: React.ReactNode; caption: React.ReactNode }): JSX.Element {
  return (
    <Box component="figure" m={0} mt={8} mb={8} style={{ minWidth: 0 }}>
      {children}
      <Text component="figcaption" size="xs" c="dimmed" mt={4}
        style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35 }}>
        {caption}
      </Text>
    </Box>
  );
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** Score of every site as the weight of one criterion sweeps from 0 upward. */
function SweepChart({ cs, sites, j }: { cs: readonly Criterion[]; sites: readonly string[]; j: number }): JSX.Element {
  const W = 520, H = 220, ML = 44, MR = 14, MT = 12, MB = 36;
  const xmax = Math.max(2 * cs[j]!.weight, 2);
  const N = 40;
  const series = sites.map((_, i) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= N; k++) {
      const x = (xmax * k) / N;
      const s = scoresWithWeight(cs, sites.length, j, x);
      pts.push([x, s ? s[i]! : NaN]);
    }
    return pts;
  });
  const all = series.flat().map((p) => p[1]).filter(Number.isFinite);
  const lo = Math.min(0, ...all), hi = Math.max(10, ...all);
  const sx = (x: number) => ML + (x / xmax) * (W - ML - MR);
  const sy = (y: number) => H - MB - ((y - lo) / (hi - lo || 1)) * (H - MT - MB);
  return (
    <Box data-chart="weight-sweep" style={{ maxWidth: W }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Weighted score of each site against the weight of one criterion">
        <line x1={ML} x2={W - MR} y1={H - MB} y2={H - MB} stroke={INK} strokeWidth={0.8} />
        <line x1={ML} x2={ML} y1={MT} y2={H - MB} stroke={INK} strokeWidth={0.8} />
        {[0, 0.5, 1].map((t) => (
          <text key={t} x={sx(t * xmax)} y={H - MB + 13} textAnchor="middle" fontSize={9} fill={INK}>{(t * xmax).toFixed(1)}</text>
        ))}
        {[lo, (lo + hi) / 2, hi].map((y, k) => (
          <text key={k} x={ML - 5} y={sy(y) + 3} textAnchor="end" fontSize={9} fill={INK}>{y.toFixed(1)}</text>
        ))}
        <text x={(ML + W - MR) / 2} y={H - 5} textAnchor="middle" fontSize={10} fill={TEXTC}>weight of “{cs[j]!.name}”</text>
        <text x={12} y={(MT + H - MB) / 2} fontSize={10} fill={TEXTC} textAnchor="middle"
          transform={`rotate(-90 12 ${(MT + H - MB) / 2})`}>weighted score</text>
        <line x1={sx(cs[j]!.weight)} x2={sx(cs[j]!.weight)} y1={MT} y2={H - MB} stroke={INK} strokeDasharray="4 3" strokeWidth={1} />
        {series.map((pts, i) => (
          <polyline key={i} fill="none" stroke={SERIES[i % SERIES.length]} strokeWidth={2}
            points={pts.filter((p) => Number.isFinite(p[1])).map((p) => `${sx(p[0])},${sy(p[1])}`).join(" ")} />
        ))}
      </svg>
      <Group gap="sm" mt={2}>
        {sites.map((s, i) => (
          <Group key={i} gap={4}><Box w={12} h={3} style={{ background: SERIES[i % SERIES.length] }} /><Text size="xs">{s}</Text></Group>
        ))}
        <Text size="xs" c="dimmed">dashed line: the declared weight</Text>
      </Group>
    </Box>
  );
}

/** The price levels of the chain, shelf to plant gate, with the engine's own ex-factory price per pack as a reference row. */
function ChainBars({ levels, engine }: {
  levels: { id: string; label: string; value: number; take: number | null }[];
  engine: { label: string; value: number } | null;
}): JSX.Element {
  const W = 600, L = 200, R = 120, rowH = 28;
  const rows = [...levels.map((l) => ({ ...l, ref: false })), ...(engine ? [{ id: "engine", label: engine.label, value: engine.value, take: null, ref: true }] : [])];
  const max = Math.max(...rows.map((r) => r.value), 1e-9);
  const H = rowH * rows.length + 10;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" data-chain-bars=""
      aria-label="Price per pack at each level of the margin chain" style={{ maxWidth: 680, display: "block" }}>
      {rows.map((r, i) => {
        const y = 5 + i * rowH;
        const w = Math.max(1, ((W - L - R) * Math.max(r.value, 0)) / max);
        return (
          <g key={r.id} data-chain-bar={r.id}>
            <text x={L - 8} y={y + 16} textAnchor="end" fontSize={11} fill={TEXTC}>{r.label}</text>
            <rect x={L} y={y + 3} width={w} height={18} fill={r.ref ? "none" : inkVar.info} opacity={r.ref ? 1 : 0.8}
              stroke={r.ref ? inkVar.success : "none"} strokeWidth={r.ref ? 2 : 0} />
            <text x={L + w + 6} y={y + 16} fontSize={11} fill={TEXTC}>
              {r.value.toFixed(3)}{r.take !== null ? `  (takes ${r.take.toFixed(3)})` : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const KIND_LABELS: { value: StageKind; label: string }[] = [
  { value: "taxAdded", label: "tax added on top" },
  { value: "onSelling", label: "share of the price it sells at" },
  { value: "onCost", label: "markup on the price it pays" },
  { value: "fixed", label: "fixed amount per pack" },
];

const KIND_WORD: Record<StageKind, string> = {
  taxAdded: "tax added on top", onSelling: "share of its selling price",
  onCost: "markup on its cost", fixed: "fixed amount per pack",
};

export function SiteProcessPriceTool(): JSX.Element {
  const run = useMethodRun(SITE_PROCESS_PRICE_WITNESS, [], "plain", "choupoSolve");
  const runInfo: EngineRun = { mode: "live", case: SITE_PROCESS_PRICE_WITNESS, busy: run.busy, runKey: "plain" };

  const start = useMemo(() => matrixStart(), []);
  const [sites, setSites] = useState<string[]>(start.sites);
  const [cs, setCs] = useState<Criterion[]>(start.criteria);
  const [jSel, setJSel] = useState(0);
  const [ex, setEx] = useState<PatentExample>(patentStart());
  const [stages, setStages] = useState<Stage[]>(stagesStart());
  const [shelf, setShelf] = useState(20);
  const [exNeed, setExNeed] = useState(12.968);
  const [pack, setPack] = useState(28);
  const [tabletMg, setTabletMg] = useState(290);

  const nS = sites.length;
  const sc = useMemo(() => weightedScores(cs, nS), [cs, nS]);
  const rank = sc ? rankOf(sc) : [];
  const flips = useMemo(() => flipTable(cs, nS), [cs, nS]);
  const jj = Math.min(jSel, cs.length - 1);
  const basis = useMemo(() => patentBasis(ex), [ex]);
  const down = useMemo(() => chainDown(shelf, stages), [shelf, stages]);
  const up = useMemo(() => chainUp(down.exFactory, stages), [down, stages]);
  const upNeed = useMemo(() => chainUp(exNeed, stages), [exNeed, stages]);
  const problems = stages.map(stageProblem);

  // ---- what the engine published ------------------------------------------------------
  const massBasis = useMemo(() => (run.result ? engineMassBasis(run.result.streams, PRODUCT) : null), [run.result]);
  const plan = run.result?.batchPlan && run.result.batchPlan.multiProduct === false ? run.result.batchPlan : null;
  const priceRow = run.result?.economics?.priceOrigins?.find((p) => p.role === "product" && p.name === PRODUCT) ?? null;
  const exUnit = priceRow ? pricePerUnit(priceRow.price, tabletMg * 1e-6) : null;
  const exPack = exUnit !== null ? exUnit * pack : null;
  const upEngine = useMemo(() => (exPack !== null ? chainUp(exPack, stages) : null), [exPack, stages]);

  const setCrit = (j: number, c: Partial<Criterion>) => setCs((a) => a.map((x, k) => (k === j ? { ...x, ...c } : x)));
  const setScore = (j: number, i: number, v: number) =>
    setCs((a) => a.map((x, k) => (k === j ? { ...x, scores: x.scores.map((s, m) => (m === i ? v : s)) } : x)));
  const setStage = (k: number, s: Partial<Stage>) => setStages((a) => a.map((x, m) => (m === k ? { ...x, ...s } : x)));
  const setIn = (k: number, v: Partial<PatentExample["inputs"][number]>) =>
    setEx((e) => ({ ...e, inputs: e.inputs.map((x, m) => (m === k ? { ...x, ...v } : x)) }));

  const pending = run.err !== null ? (
    <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
    </Alert>
  ) : (run.busy || run.result === null) ? (
    <Group gap="sm" wrap="nowrap" align="center" data-spp-waiting="">
      <Loader size="xs" />
      <Text size="xs" c="dimmed">the engine is solving the tablet plant: its mass balance, batch plan and declared price</Text>
    </Group>
  ) : null;

  // ---- the figure and its controls (first screen) ------------------------------------------
  const levels = [
    { id: "shelf", label: "shelf price", value: shelf, take: null as number | null },
    ...down.rows.map((r, k) => ({ id: `s${k}`, label: `after ${r.stage}`, value: r.priceAfter, take: r.taken })),
  ];
  const figureCard = (
    <Box data-spp-card="figure">
      <OriginMark of={["engine", "page", "assumption"]} run={runInfo} set={["shelf price", "stages", "tablets per pack", "tablet mass"]}
        arithmetic="P(k+1) = P(k)(1 − r), P(k)/(1 + r) or P(k) − a, stage by stage, on the declared stages"
        assumed="the shelf price, the four stages, the pack size and the tablet mass are round numbers that illustrate the arithmetic"
        note="the bars are the page's arithmetic; the outlined bar is the engine's declared price for one pack of the tablet plant" />
      <Box mt={8} style={KNOB_GRID}>
        <Num label="Shelf price" factor="shelfPrice" unit="currency per pack" value={shelf} step={0.5} w={170} onChange={setShelf} />
        <Num label="Tablets per pack" unit="tablets" value={pack} step={1} w={140} onChange={setPack} />
        <Num label="Mass of one tablet" unit="mg" value={tabletMg} step={5} w={140} onChange={setTabletMg} />
      </Box>
      <Figure caption={<>Price per pack in currency units at each level of the declared chain, from a shelf price of {f(shelf, 2)}; the ex-factory price is {f(down.exFactory, 3)},
        {" "}{f(100 * down.exFactory / (shelf || 1), 1)} % of it.{exPack !== null ? <> The outlined bar is the ex-factory price of one pack of {pack} tablets of {f(tabletMg, 0)} mg at the price the engine declares for the tablet plant (Example 9).</> : null}</>}>
        <ChainBars levels={levels}
          engine={exPack !== null ? { label: `engine, ex-factory, ${pack} tablets`, value: exPack } : null} />
      </Figure>
      <Alert color="yellow" variant="light" title="Illustrative starting values" data-illustrations="">
        Every starting value of the controls is a round number that shows the arithmetic, not a figure about a place, a patent or a market. Margins and taxes are
        declared from the regulation of the market with their source, and the chapter ships none. It is not legal advice.
      </Alert>
    </Box>
  );

  // ---- Example 1: weighted scores ----------------------------------------------------------
  const ex1 = (
    <Example n={1} title="Weighted scores of three illustrative sites">
      <OriginMark of={["page", "assumption"]} note="a weighted sum of declared scores; the sites, weights and scores are illustrations" />
      <Text size="xs" fw={700}>Criteria and what is declared for each</Text>
      <Box data-prompts="" component="ul" m={0} pl="md">
        {SITE_PROMPTS.map((p) => (
          <li key={p.name}><Text size="xs"><b>{p.name}.</b> {p.ask}</Text></li>
        ))}
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Criterion</Table.Th><Table.Th>Weight</Table.Th>
            {sites.map((s, i) => (
              <Table.Th key={i}>
                <TextInput size="xs" value={s} w={110} aria-label={`name of site ${i + 1}`}
                  onChange={(e) => { const v = e.currentTarget.value; setSites((a) => a.map((x, m) => (m === i ? v : x))); }} />
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody data-matrix="">
          {cs.map((c, j) => (
            <Table.Tr key={j}>
              <Table.Td>
                <TextInput size="xs" value={c.name} w={230} aria-label={`name of criterion ${j + 1}`} onChange={(e) => setCrit(j, { name: e.currentTarget.value })} />
              </Table.Td>
              <Table.Td><Num label="" value={c.weight} step={0.5} w={80} factor="siteWeight" onChange={(v) => setCrit(j, { weight: v })} /></Table.Td>
              {sites.map((_, i) => (
                <Table.Td key={i}><Num label="" value={c.scores[i] ?? 0} step={1} w={80} factor="siteScore" onChange={(v) => setScore(j, i, Math.min(10, v))} /></Table.Td>
              ))}
            </Table.Tr>
          ))}
          <Table.Tr data-scores="">
            <Table.Td colSpan={2}><b>Weighted score (0 to 10)</b></Table.Td>
            {sites.map((_, i) => (
              <Table.Td key={i} ta="right"><b>{sc ? f(sc[i], 3) : "—"}</b></Table.Td>
            ))}
          </Table.Tr>
          <Table.Tr data-rank="">
            <Table.Td colSpan={2}>Rank</Table.Td>
            {sites.map((_, i) => (
              <Table.Td key={i} ta="right">{sc ? rank.indexOf(i) + 1 : "—"}</Table.Td>
            ))}
          </Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Group gap="xs">
        <Button size="xs" variant="light" disabled={cs.length >= 8}
          onClick={() => setCs((a) => [...a, { name: "New criterion", weight: 1, scores: sites.map(() => 5) }])}>Add criterion</Button>
        <Button size="xs" variant="light" disabled={cs.length <= 1}
          onClick={() => setCs((a) => a.slice(0, -1))}>Remove last criterion</Button>
        <Button size="xs" variant="light" disabled={nS >= 5}
          onClick={() => { setSites((a) => [...a, `Site ${String.fromCharCode(65 + a.length)}`]); setCs((a) => a.map((c) => ({ ...c, scores: [...c.scores, 5] }))); }}>Add site</Button>
        <Button size="xs" variant="light" disabled={nS <= 2}
          onClick={() => { setSites((a) => a.slice(0, -1)); setCs((a) => a.map((c) => ({ ...c, scores: c.scores.slice(0, -1) }))); }}>Remove last site</Button>
      </Group>
      {sc && (
        <Text size="sm" data-leader="">
          The leader is {sites[rank[0]!]} with {f(sc[rank[0]!], 3)}; the sum of the weights is {f(cs.reduce((a, c) => a + c.weight, 0), 2)}.
        </Text>
      )}
    </Example>
  );

  // ---- Example 2: crossing weights ---------------------------------------------------------
  const ex2 = (
    <Example n={2} title="Crossing weights of the leader, one criterion at a time">
      <OriginMark of={["page", "assumption"]} note="one weight moved at a time, the others held; no probability is attached to any weight" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>Criterion</Table.Th><Table.Th ta="right">Declared weight</Table.Th>
          <Table.Th ta="right">Leader is overtaken at weight</Table.Th><Table.Th>By</Table.Th>
          <Table.Th>Leader at weight x 0 / 0.5 / 1 / 1.5 / 2</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody data-flips="">
          {flips.map((r, j) => (
            <Table.Tr key={j} data-flip-row={j}>
              <Table.Td>{r.criterion}</Table.Td>
              <Table.Td ta="right">{f(r.weight, 2)}</Table.Td>
              <Table.Td ta="right">{r.flipAt === null ? "never" : f(r.flipAt, 3)}</Table.Td>
              <Table.Td>{r.by === null ? "—" : sites[r.by]}</Table.Td>
              <Table.Td>{[0, 0.5, 1, 1.5, 2].map((m) => {
                const l = leaderAtMultiple(cs, nS, j, m);
                return l === null ? "—" : sites[l];
              }).join(" / ")}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Group align="flex-end">
        <NativeSelect size="xs" label="Criterion of the sweep" w={280} value={String(jj)}
          data={cs.map((c, j) => ({ value: String(j), label: c.name }))}
          onChange={(e) => setJSel(Number(e.currentTarget.value))} />
      </Group>
      {sc && <SweepChart cs={cs} sites={sites} j={jj} />}
      <Text size="xs" c="dimmed">
        A crossing weight close to the declared weight marks a choice that rests on it. One weight at a time is not a measure of uncertainty: it orders the weights by how much each can change the leader.
      </Text>
    </Example>
  );

  // ---- Example 3: PMI of an invented example -------------------------------------------------
  const ex3 = (
    <Example n={3} title="Mass basis, process mass intensity, E-factor and yield of an invented patent example">
      <OriginMark of={["page", "assumption"]} note="the example is invented; the charges of a real example are copied from its patent with the example number" />
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>Charged</Table.Th><Table.Th>Role</Table.Th><Table.Th ta="right">kg</Table.Th><Table.Th ta="right">kg per kg of product</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody data-patent-inputs="">
          {ex.inputs.map((inp, k) => (
            <Table.Tr key={k}>
              <Table.Td><TextInput size="xs" value={inp.name} w={170} aria-label={`charge ${k + 1}`} onChange={(e) => setIn(k, { name: e.currentTarget.value })} /></Table.Td>
              <Table.Td><NativeSelect size="xs" w={120} value={inp.role} aria-label={`role of charge ${k + 1}`}
                data={["reactant", "reagent", "solvent", "work-up"]}
                onChange={(e) => setIn(k, { role: e.currentTarget.value as typeof inp.role })} /></Table.Td>
              <Table.Td><Num label="" value={inp.kg} step={1} w={90} onChange={(v) => setIn(k, { kg: v })} /></Table.Td>
              <Table.Td ta="right">{basis ? f(basis.perKg[k]!.kgPerKg, 3) : "—"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Isolated product" factor="productKg" unit="kg" value={ex.productKg} step={0.5} onChange={(v) => setEx((e) => ({ ...e, productKg: v }))} />
        <Num label="Limiting reactant charged" factor="limitingMol" unit="mol" value={ex.limitingMol} step={1} w={170} onChange={(v) => setEx((e) => ({ ...e, limitingMol: v }))} />
        <Num label="Molar mass of product" factor="productMw" unit="kg per mol" value={ex.productMw} step={0.01} w={170} onChange={(v) => setEx((e) => ({ ...e, productMw: v }))} />
      </Group>
      {basis && (
        <Text size="sm" data-basis="">
          Total charged = <b>{f(basis.totalIn, 2)}</b> kg. PMI = {f(basis.totalIn, 2)} / {f(ex.productKg, 2)} = <b>{f(basis.pmi, 2)}</b> kg per kg.
          E-factor = <b>{f(basis.eFactor, 2)}</b>. Theoretical product = {f(ex.limitingMol, 1)} x {f(ex.productMw, 3)} = {f(basis.theoreticalKg, 2)} kg;
          yield = <b>{f(100 * basis.yieldFraction, 1)} %</b>.
        </Text>
      )}
    </Example>
  );

  // ---- Example 4: the engine's PMI -------------------------------------------------------------
  const ex4 = (
    <Example n={4} title="Process mass intensity of the tablet plant, from the engine's mass balance">
      <OriginMark of={["engine", "page"]} run={runInfo}
        arithmetic="PMI = (sum of the boundary feeds other than air) / (mass flow of the product stream); E = PMI − 1"
        note="the feeds and the product are the engine's published streams; the ratio is the page's" />
      {pending}
      {massBasis && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>feed stream</Table.Th><Table.Th ta="right">kg per hour of the balance</Table.Th><Table.Th ta="right">kg per kg of product</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody data-engine-feeds="">
              {massBasis.feeds.map((x) => (
                <Table.Tr key={x.name}><Table.Td>{x.name}{x.water ? " (water)" : ""}</Table.Td><Table.Td ta="right">{f(x.kgPerH, 3)}</Table.Td>
                  <Table.Td ta="right">{f(x.kgPerH / massBasis.productKgPerH, 4)}</Table.Td></Table.Tr>
              ))}
              <Table.Tr><Table.Td><b>total charged</b></Table.Td><Table.Td ta="right"><b>{f(massBasis.totalIn, 3)}</b></Table.Td><Table.Td ta="right"><b>{f(massBasis.pmi, 4)}</b></Table.Td></Table.Tr>
              <Table.Tr><Table.Td>product ({PRODUCT})</Table.Td><Table.Td ta="right">{f(massBasis.productKgPerH, 3)}</Table.Td><Table.Td ta="right">1</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-engine-pmi="">
            PMI with the water of the feeds counted = <b>{f(massBasis.pmi, 3)}</b> kg per kg and E = <b>{f(massBasis.eFactor, 3)}</b>; with that water left out of the charge
            PMI = <b>{f(massBasis.pmiDry, 3)}</b>. The water is {f(100 * massBasis.waterIn / massBasis.totalIn, 1)} % of the mass charged. The air streams of the dryers are not charges of the route and are left out of both sums.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 5: cycle and scale of the invented example ----------------------------------------
  const ex5 = (
    <Example n={5} title="Cycle time and scale factor of the same invented example">
      <OriginMark of={["page", "assumption"]} note="the reaction time is the example's; the work-up and cleaning times are declared; the scale-up is bookkeeping" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Reaction time" factor="reactionH" unit="hour" value={ex.reactionH} step={0.5} onChange={(v) => setEx((e) => ({ ...e, reactionH: v }))} />
        <Num label="Work-up time" factor="workupH" unit="hour" value={ex.workupH} step={0.5} onChange={(v) => setEx((e) => ({ ...e, workupH: v }))} />
        <Num label="Cleaning and turnaround" factor="cleaningH" unit="hour" value={ex.cleaningH} step={0.5} w={160} onChange={(v) => setEx((e) => ({ ...e, cleaningH: v }))} />
        <Num label="Target batch of product" factor="targetKg" unit="kg" value={ex.targetKg} step={10} w={170} onChange={(v) => setEx((e) => ({ ...e, targetKg: v }))} />
      </Group>
      {basis && (
        <Box data-cycle="">
          <Text size="sm">
            Cycle = {f(ex.reactionH, 1)} + {f(ex.workupH, 1)} + {f(ex.cleaningH, 1)} = <b>{f(basis.cycleH, 1)}</b> h;
            product per hour = <b>{f(basis.kgPerH, 3)}</b> kg per h. Scale factor = {f(ex.targetKg, 1)} / {f(ex.productKg, 2)} = <b>{f(basis.scale, 3)}</b>.
          </Text>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>Charged</Table.Th><Table.Th ta="right">kg at the target batch</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {basis.scaled.map((s, k) => (
                <Table.Tr key={k}><Table.Td>{s.name}</Table.Td><Table.Td ta="right">{f(s.kg, 2)}</Table.Td></Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
        </Box>
      )}
    </Example>
  );

  // ---- Example 6: the engine's batch plan ----------------------------------------------------------
  const lot = plan?.summary.lotSize ?? null;
  const balanceRate = plan?.bases.find((b) => b.key === "balanceRate")?.amount ?? null;
  const scaleF = lot !== null && balanceRate !== null ? lotScale(lot, balanceRate) : null;
  //  the train whose limiting cycle is the longest paces the plant
  const tl = plan ? [...plan.trains].sort((x, y) => y.cycleTime - x.cycleTime)[0] ?? null : null;
  const limStage = plan && tl ? plan.stages.find((s) => s.name === tl.limitingStage) ?? null : null;
  const rates = lot !== null && limStage ? lotRates(lot, limStage.cycleTime, limStage.processTime) : null;
  const ex6 = (
    <Example n={6} title="Cycle times, lot and scale factor of the tablet plant, from the engine's batch plan">
      <OriginMark of={["engine", "page"]} run={runInfo}
        arithmetic="cycle = charge + process + discharge + clean; rate = lot / cycle; f = lot / (product of the balance in one hour)"
        note="the times, the lot and the balance basis are the engine's batch plan; the sums and quotients are the page's" />
      {pending}
      {plan && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>stage</Table.Th><Table.Th>train</Table.Th><Table.Th ta="right">charge, h</Table.Th><Table.Th ta="right">process, h</Table.Th>
              <Table.Th ta="right">discharge, h</Table.Th><Table.Th ta="right">clean, h</Table.Th><Table.Th ta="right">sum, page, h</Table.Th>
              <Table.Th ta="right">cycle, engine, h</Table.Th><Table.Th ta="right">mass per lot, kg</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody data-engine-stages="">
              {plan.stages.map((st) => (
                <Table.Tr key={st.name} data-engine-stage={st.name}>
                  <Table.Td>{st.name}{st.limiting ? " (limiting)" : ""}</Table.Td><Table.Td>{st.train}</Table.Td>
                  <Table.Td ta="right">{f(st.chargeTime, 2)}</Table.Td><Table.Td ta="right">{f(st.processTime, 2)}</Table.Td>
                  <Table.Td ta="right">{f(st.dischargeTime, 2)}</Table.Td><Table.Td ta="right">{f(st.cleanTime, 2)}</Table.Td>
                  <Table.Td ta="right">{f(st.chargeTime + st.processTime + st.dischargeTime + st.cleanTime, 2)}</Table.Td>
                  <Table.Td ta="right">{f(st.cycleTime, 2)}</Table.Td><Table.Td ta="right">{f(st.massPerLot, 1)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          {rates && lot !== null && limStage && tl && (
            <Text size="sm" data-engine-rate="">
              The lot of {PRODUCT} is {f(lot, 2)} kg. The limiting stage of the train &quot;{tl.name}&quot; is &quot;{limStage.name}&quot;, with a cycle of {f(limStage.cycleTime, 2)} h
              and a process time of {f(limStage.processTime, 2)} h. Over the cycle the product rate is {f(lot, 2)} / {f(limStage.cycleTime, 2)} = <b>{f(rates.overCycle, 3)}</b> kg per h;
              over the process time alone it is <b>{f(rates.overProcess, 3)}</b> kg per h, the value the engine prints as the rate of a continuous stage. The two differ by the
              charging and cleaning times, which the cycle formula of the chapter includes. The plan makes {plan.summary.lotsPerYear} lots a year, {f(plan.summary.production, 0)} kg,
              against the declared {f(plan.summary.productPerYear, 0)} kg.
            </Text>
          )}
          {scaleF !== null && lot !== null && balanceRate !== null && massBasis && (
            <>
              <Text size="sm" data-engine-scale="">
                The flowsheet is the balance of one hour at {f(balanceRate, 3)} kg of {PRODUCT}; the lot is {f(lot, 3)} kg. Scale factor f = {f(lot, 3)} / {f(balanceRate, 3)} = <b>{f(scaleF, 4)}</b>,
                and every feed of the balance is multiplied by it to give the charge of one lot.
              </Text>
              <PanTable>
                <Table.Thead><Table.Tr><Table.Th>feed</Table.Th><Table.Th ta="right">kg per hour of the balance</Table.Th><Table.Th ta="right">kg per lot</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody data-engine-lot-charge="">
                  {massBasis.feeds.map((x) => (
                    <Table.Tr key={x.name}><Table.Td>{x.name}</Table.Td><Table.Td ta="right">{f(x.kgPerH, 3)}</Table.Td><Table.Td ta="right">{f(x.kgPerH * scaleF, 3)}</Table.Td></Table.Tr>
                  ))}
                </Table.Tbody>
              </PanTable>
            </>
          )}
        </>
      )}
    </Example>
  );

  // ---- Example 7: the chain down ---------------------------------------------------------------------
  const ex7 = (
    <Example n={7} title="Margin chain from a declared shelf price down to the ex-factory price">
      <OriginMark of={["page", "assumption"]} note="every stage, its kind and its value are declared inputs; the starting stages are illustrations, not any market's" />
      <Alert color="blue" variant="light" data-declare="">
        Each stage is declared from the regulation of the market, with its source. The chapter ships no margin and no tax rate.
      </Alert>
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>Stage (from the shelf down)</Table.Th><Table.Th>How it takes its share</Table.Th><Table.Th>Value</Table.Th><Table.Th>Check</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody data-stages="">
          {stages.map((s, k) => (
            <Table.Tr key={k}>
              <Table.Td><TextInput size="xs" w={190} value={s.name} aria-label={`name of stage ${k + 1}`} onChange={(e) => setStage(k, { name: e.currentTarget.value })} /></Table.Td>
              <Table.Td><NativeSelect size="xs" w={250} value={s.kind} data={KIND_LABELS} aria-label={`kind of stage ${k + 1}`}
                onChange={(e) => setStage(k, { kind: e.currentTarget.value as StageKind })} /></Table.Td>
              <Table.Td><Num label="" value={s.value} step={s.kind === "fixed" ? 0.1 : 0.01} min={-1e9} w={100} factor="stageValue" onChange={(v) => setStage(k, { value: v })} /></Table.Td>
              <Table.Td>{problems[k] ? <Badge color="red" variant="light">{problems[k]}</Badge> : <Text size="xs" c="dimmed">{s.kind === "fixed" ? "currency per pack" : "as a fraction, 0.2 = 20 %"}</Text>}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Group gap="xs">
        <Button size="xs" variant="light" disabled={stages.length >= 8}
          onClick={() => setStages((a) => [...a, { name: "New stage", kind: "onSelling", value: 0 }])}>Add stage</Button>
        <Button size="xs" variant="light" disabled={stages.length <= 1}
          onClick={() => setStages((a) => a.slice(0, -1))}>Remove last stage</Button>
      </Group>
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>Stage</Table.Th><Table.Th>Rule</Table.Th><Table.Th ta="right">Price above, per pack</Table.Th><Table.Th ta="right">Takes, per pack</Table.Th><Table.Th ta="right">Price below, per pack</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody data-chain-down="">
          {down.rows.map((r, k) => (
            <Table.Tr key={k}><Table.Td>{r.stage}</Table.Td><Table.Td>{KIND_WORD[stages[k]!.kind]}</Table.Td><Table.Td ta="right">{f(r.priceBefore, 4)}</Table.Td>
              <Table.Td ta="right">{f(r.taken, 4)}</Table.Td><Table.Td ta="right">{f(r.priceAfter, 4)}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm" data-exfactory="">
        Ex-factory price = <b>{f(down.exFactory, 4)}</b> per pack, which is {f(100 * down.exFactory / (shelf || 1), 1)} % of the shelf price.
      </Text>
    </Example>
  );

  // ---- Example 8: the chain up -------------------------------------------------------------------------
  const ex8 = (
    <Example n={8} title="Round trip, and the shelf price that a required ex-factory price demands">
      <OriginMark of={["page", "assumption"]} note="the same declared stages, walked in reverse" />
      <Text size="sm" data-roundtrip="">
        Round trip: from the ex-factory price {f(down.exFactory, 4)} back up the chain gives a shelf price of <b>{f(up.shelf, 4)}</b>,
        against the {f(shelf, 4)} that the walk down started from (difference {Math.abs(up.shelf - shelf).toExponential(1)}).
      </Text>
      <Group gap="md" align="flex-end">
        <Num label="Ex-factory price required by the plant" factor="exNeed" unit="currency per pack" value={exNeed} step={0.5} w={220} onChange={setExNeed} />
      </Group>
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>Stage (from the plant gate up)</Table.Th><Table.Th ta="right">Price below, per pack</Table.Th><Table.Th ta="right">Adds, per pack</Table.Th><Table.Th ta="right">Price above, per pack</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody data-chain-up="">
          {upNeed.rows.map((r, k) => (
            <Table.Tr key={k}><Table.Td>{r.stage}</Table.Td><Table.Td ta="right">{f(r.priceBefore, 4)}</Table.Td>
              <Table.Td ta="right">{f(r.taken, 4)}</Table.Td><Table.Td ta="right">{f(r.priceAfter, 4)}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm" data-shelf-needed="">
        A plant that receives {f(exNeed, 4)} at the gate requires a shelf price of <b>{f(upNeed.shelf, 4)}</b> per pack. A shelf price far above the going price of the
        competing products shows that the plant cannot pay with these margins.
      </Text>
    </Example>
  );

  // ---- Example 9: the engine's ex-factory price, up the chain -----------------------------------------
  const ex9 = (
    <Example n={9} title="Ex-factory price of the tablet plant, and the shelf price that the declared stages require">
      <OriginMark of={["engine", "page", "assumption"]} run={runInfo} set={["tablets per pack", "tablet mass", "stages"]}
        arithmetic="price per tablet = declared price per kg x mass of one tablet; per pack = price per tablet x tablets per pack; then the chain of Example 7 upward"
        assumed="the pack size, the tablet mass and the stages are illustrations set in the controls"
        note="the price per kg, the annual revenue and the declared production are the engine's; the products and the chain are the page's" />
      {pending}
      {exUnit !== null && priceRow && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th ta="right">value</Table.Th><Table.Th>source</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody data-engine-price="">
              <Table.Tr><Table.Td>declared price of {PRODUCT}</Table.Td><Table.Td ta="right">{f(priceRow.price, 3)} {priceRow.unit}</Table.Td><Table.Td>engine, the case&apos;s economics</Table.Td></Table.Tr>
              {run.result?.economics && plan && plan.summary.productPerYear > 0 && (
                <Table.Tr data-engine-revenue=""><Table.Td>annual revenue over the declared annual production</Table.Td>
                  <Table.Td ta="right">{f(run.result.economics.revenue / plan.summary.productPerYear, 3)} {priceRow.unit}</Table.Td>
                  <Table.Td>engine: {f(run.result.economics.revenue, 0)} per year over {f(plan.summary.productPerYear, 0)} kg per year</Table.Td></Table.Tr>
              )}
              <Table.Tr><Table.Td>mass of one tablet</Table.Td><Table.Td ta="right">{f(tabletMg, 1)} mg</Table.Td><Table.Td>set in the controls</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>ex-factory price per tablet</Table.Td><Table.Td ta="right"><b>{f(exUnit, 4)}</b> {priceRow.unit.split("/")[0]}</Table.Td><Table.Td>page: price x mass</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>ex-factory price per pack of {pack}</Table.Td><Table.Td ta="right"><b>{f(exPack, 3)}</b></Table.Td><Table.Td>page</Table.Td></Table.Tr>
              {upEngine && (
                <Table.Tr><Table.Td>shelf price per pack required by the stages of Example 7</Table.Td><Table.Td ta="right"><b>{f(upEngine.shelf, 3)}</b></Table.Td><Table.Td>page: the chain upward</Table.Td></Table.Tr>
              )}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-engine-shelf="">
            The engine appraises the plant at the ex-factory price: its annual revenue over the declared production returns the declared price per kilogram. That price reaches
            the patient only after the declared stages: with them, a pack of {pack} tablets must be sold at {f(upEngine?.shelf, 3)}, which is {f(upEngine ? upEngine.shelf / exPack! : null, 2)} times its
            ex-factory price. The price per kilogram is an assumption of the case (kind: {priceRow.kind}), not a market price.
          </Text>
        </>
      )}
    </Example>
  );

  const related = (
    <Text size="sm">
      Related chapters:{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("plant-running-cost")}>cost of production and profitability</Anchor>{" "}
      (the annual cost and revenue at the ex-factory price) and{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("ip-strategy")}>patent or secret</Anchor>{" "}
      (what a patent protects).
    </Text>
  );

  // ---- the chapter: one section per quantity or method ---------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SITE_PROCESS_PRICE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "chain", title: "Price levels from the shelf to the plant gate", pieces: [bench(figureCard)] },
    section("site", 1, bench(ex1)),
    section("crossing", 2, bench(ex2)),
    section("patents", 3),
    section("mass-basis", 4, bench(ex3), bench(ex4)),
    section("cycle", 5, bench(ex5), bench(ex6)),
    section("chain-down", 6, bench(ex7)),
    section("chain-up", 7, bench(ex8), bench(ex9), bench(related)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Where to build it, what to make, and what it sells for",
    question: SITE_PROCESS_PRICE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {exUnit !== null
            ? <>The tablet plant of the engine&apos;s run: ex-factory price {f(exUnit, 4)} per tablet, {f(exPack, 2)} per pack of {pack}; the declared stages require {f(upEngine?.shelf, 2)} on the shelf.</>
            : <>The ex-factory price of the engine&apos;s run appears when the run has finished.</>}
        </Text>
        <OriginMark of="engine" run={runInfo} />
      </Group>
    ),
    steps: SITE_PROCESS_PRICE_STEPS, quiz: SITE_PROCESS_PRICE_QUIZ, limits: SITE_PROCESS_PRICE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="site-process-price" doc={doc} />;
}
