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
  FrontEndLoadingTool -- "Front-end loading and estimate classes"
  (commission C58; handbook chapter, C535, 2026-12-07).

  FORM.  `form: "handbook"`: the opening paragraph is the summary; the figure
  (the accuracy band of each estimate class around one point estimate) and its
  controls come first; one section per quantity or method; worked examples
  where their quantity is defined; problems last.

  WHAT THE ENGINE COMPUTES OF THIS SUBJECT, AND WHAT IT DOES NOT.  The
  economics pass prints the estimate class a case declares and the accuracy
  band of that class (src/postProcessing/EconomicsPass.cpp, the report of
  section 9; the table is src/postProcessing/EstimateClass.H).  Example 1 runs
  the engine live on economics03_startup_years with the class as the control and
  sets the printed band beside this chapter's table.  The stage-gate structure,
  the comparison of two options and the correlated-difference probability are
  not computed by the engine; their arithmetic is this chapter's and is marked
  as such.  The stage cases of the green-ammonia family (ammoniaPEQ02, 03 and
  the base case) and the two reactor-ladder volumes enter as STORED results of
  named cases (mode "recorded", with the commit that last moved each golden),
  held to the `expected` files by tests/frontEndLoading.test.ts.

  THE DATA AND THE ARITHMETIC are in frontEndLoading.ts and the prose in
  frontEndLoadingLesson.ts, both React-free.

  THE CHART is inline SVG: one row per class, Class 5 at the top, the
  pessimistic band drawn pale and wide, the optimistic band drawn solid and
  narrow inside it, the point estimate as a tick.  Two options take two hues
  and are also labelled A and B on every row, because colour alone is not
  identity; the table beside it is the same numbers in a form that does not
  need the picture.  The hues are Mantine blue-6 (#228be6) and orange-8
  (#e8590c), one pair for both colour schemes, validated with the dataviz
  palette validator (lightness band, chroma floor, CVD separation, 3:1
  contrast) against the light body (#ffffff) and the dark one (#172123).
  Re-run the validator before changing either.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Group, Loader, SegmentedControl, Stack, Table,
  Text, Title,
} from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import { KnobField, KnobNumber, KnobSlider, PanelNote } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { Tex } from "./lessonStep.js";
import {
  FEL_LIMITS, FEL_OPENING, FEL_QUIZ, FEL_STEPS,
} from "./frontEndLoadingLesson.js";
import {
  AACE_CLASSES, DELIVERABLE_ROWS, FEL_NUMBERINGS, FEL_STAGES,
  HIGH_RANGE_MULTIPLIERS, RECORDED_LADDER, RECORDED_STAGE_CASES, bandOf,
  bestEqualsWorst, decide, firstSeparatingClass, orderProbability,
  separatingRatio, type Band, type Corner, type FelStage,
  type HighRangeMultiplier,
} from "./frontEndLoading.js";
import { parseCostLog } from "./plantCostMath.js";
import {
  METHOD_TOOLS, setActiveMethodTool, type MethodToolId,
} from "./registry.js";
import { OriginMark, type EngineRun } from "./origin.js";

/** The witness of Example 1: the ammonia loop of economics03_startup_years,
 *  which declares `estimateClass 4` and no `accuracyBand`, so that the engine
 *  reports the pessimistic corner of the class it is given. */
export const FEL_WITNESS = "steady/economics/economics03_startup_years";


/** Defaults: round numbers, labelled as such in the chapter. */
export const DEFAULT_POINT = 100;
export const DEFAULT_A = 100;
export const DEFAULT_B = 140;

const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const GRID = "var(--mantine-color-default-border)";
const HUE_A = "var(--mantine-color-blue-6)";
const HUE_B = "var(--mantine-color-orange-8)";


const pct = (v: number): string => (v > 0 ? `+${v}` : `${v}`);
const money = (v: number): string =>
  Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2);

// ---- the band chart --------------------------------------------------------

interface ChartOption {
  key: string;
  color: string;
  point: number;
  outer: Band;
  inner: Band;
}

interface ChartRow { cls: number; options: ChartOption[]; note?: string }

/** Ticks at a round step covering [lo, hi]. */
function ticks(lo: number, hi: number): number[] {
  const span = Math.max(hi - lo, 1e-9);
  const raw = span / 6;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const stepV = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let t = Math.ceil(lo / stepV) * stepV; t <= hi + 1e-9; t += stepV)
    out.push(Number(t.toPrecision(10)));
  return out;
}

function BandChart({ rows, unit, ariaLabel }: {
  rows: ChartRow[]; unit: string; ariaLabel: string;
}): JSX.Element {
  const W = 680, Lm = 74, Rm = 96, Tm = 8, Bm = 34;
  const perOpt = 16, rowGap = 12;
  const nOpt = Math.max(1, ...rows.map((r) => r.options.length));
  const rowH = nOpt * perOpt + rowGap;
  const H = Tm + rows.length * rowH + Bm;
  const all = rows.flatMap((r) => r.options.flatMap((o) => [o.outer.lo, o.outer.hi]));
  const lo = Math.min(0, ...all), hi = Math.max(...all);
  const x = (v: number) => Lm + ((v - lo) / (hi - lo || 1)) * (W - Lm - Rm);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
      aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet"
      style={{ maxWidth: W, display: "block" }}>
      {ticks(lo, hi).map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={Tm} y2={H - Bm}
            stroke={GRID} strokeWidth={1} />
          <text x={x(t)} y={H - Bm + 14} fontSize={10} fill={INK}
            textAnchor="middle">{t}</text>
        </g>
      ))}
      <text x={(Lm + W - Rm) / 2} y={H - 4} fontSize={11} fill={INK}
        textAnchor="middle">cost [{unit}]</text>
      {rows.map((r, i) => {
        const y0 = Tm + i * rowH;
        return (
          <g key={r.cls}>
            <text x={8} y={y0 + (nOpt * perOpt) / 2 + 4} fontSize={11}
              fill={TEXT} fontWeight={600}>Class {r.cls}</text>
            {r.options.map((o, k) => {
              const yy = y0 + k * perOpt;
              const title = `Class ${r.cls}, option ${o.key}: optimistic `
                + `${money(o.inner.lo)}–${money(o.inner.hi)}, pessimistic `
                + `${money(o.outer.lo)}–${money(o.outer.hi)} ${unit}`;
              return (
                <g key={o.key}>
                  <title>{title}</title>
                  <rect x={x(o.outer.lo)} y={yy + 2}
                    width={Math.max(1, x(o.outer.hi) - x(o.outer.lo))}
                    height={perOpt - 4} rx={4} fill={o.color} opacity={0.28} />
                  <rect x={x(o.inner.lo)} y={yy + 4}
                    width={Math.max(1, x(o.inner.hi) - x(o.inner.lo))}
                    height={perOpt - 8} rx={3} fill={o.color} opacity={0.9} />
                  <line x1={x(o.point)} x2={x(o.point)} y1={yy}
                    y2={yy + perOpt} stroke={TEXT} strokeWidth={2} />
                  {nOpt > 1 && (
                    <text x={x(o.outer.lo) - 4} y={yy + perOpt - 4}
                      fontSize={10} fill={TEXT} textAnchor="end">{o.key}</text>
                  )}
                </g>
              );
            })}
            {r.note && (
              <text x={W - Rm + 8} y={y0 + (nOpt * perOpt) / 2 + 4}
                fontSize={10} fill={INK}>{r.note}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function ChartKey(): JSX.Element {
  return (
    <Text size="xs" c="dimmed" mt={4}>
      Pale bar: the pessimistic end of the range of ranges of the class.
      Solid bar: the optimistic end.  Tick: the point estimate.  Each bar
      carries its numbers in a tooltip.
    </Text>
  );
}

// ---- the stage-gate strip ------------------------------------------------

function StageStrip({ active, onPick }: {
  active: FelStage["id"]; onPick: (id: FelStage["id"]) => void;
}): JSX.Element {
  return (
    <Box style={{ display: "flex", flexWrap: "wrap", alignItems: "stretch",
      gap: 6 }}>
      {FEL_STAGES.map((s, i) => (
        <Box key={s.id} style={{ display: "flex", alignItems: "center", gap: 6,
          flex: "1 1 150px", minWidth: 0 }}>
          <Box component="button" type="button" onClick={() => onPick(s.id)}
            aria-pressed={active === s.id}
            style={{
              flex: 1, minWidth: 0, textAlign: "left", cursor: "pointer",
              padding: "6px 8px", borderRadius: 6, background: "transparent",
              color: "inherit", font: "inherit",
              border: `${active === s.id ? 2 : 1}px solid ${
                active === s.id ? "var(--mantine-color-accent-5)" : GRID}`,
            }}>
            <Text size="xs" c="dimmed">usual AACE class {s.aace}</Text>
            <Text size="sm" fw={600} style={{ lineHeight: 1.25 }}>
              {s.names.split(" (")[0]}
            </Text>
          </Box>
          {i < FEL_STAGES.length - 1 && (
            <Text size="xs" c="dimmed" title="a gate: the owner decides whether the project proceeds"
              style={{ whiteSpace: "nowrap" }}>◆ gate</Text>
          )}
        </Box>
      ))}
    </Box>
  );
}

function ToolLink({ id }: { id: string }): JSX.Element {
  const t = METHOD_TOOLS.find((m) => m.id === id);
  return (
    <Anchor component="button" type="button" size="sm"
      onClick={() => setActiveMethodTool(id as MethodToolId)}>
      {t ? t.label : id}
    </Anchor>
  );
}

function StageDetail({ s }: { s: FelStage }): JSX.Element {
  const row = (k: string, v: React.ReactNode) => (
    <Table.Tr key={k}>
      <Table.Td style={{ width: 170, verticalAlign: "top" }}>
        <Text size="sm" fw={600}>{k}</Text>
      </Table.Td>
      <Table.Td><Text size="sm">{v}</Text></Table.Td>
    </Table.Tr>
  );
  return (
    <Table withTableBorder withColumnBorders fz="sm" mt={8}>
      <Table.Tbody>
        {row("Names", s.names)}
        {row("Usual AACE class (set by the definition reached, not by the stage)", s.aace)}
        {row("Decided at the gate", s.decides)}
        {row("Simulation fidelity", s.fidelity)}
        {row("Deliverables", s.deliverables)}
        {row("Run by the engine", s.choupo)}
        {row("Cases", s.choupoCases.length === 0 ? "—" : (
          <>{s.choupoCases.map((c, i) => (
            <span key={c}>{i > 0 ? ", " : ""}<code>tutorials/{c}</code></span>
          ))}</>
        ))}
        {row("EduTools", s.choupoTools.length === 0 ? "—" : (
          <>{s.choupoTools.map((id, i) => (
            <span key={id}>{i > 0 ? " · " : ""}<ToolLink id={id} /></span>
          ))}</>
        ))}
        {row("Outside the engine", s.notChoupo)}
      </Table.Tbody>
    </Table>
  );
}

// ---- the chapter -------------------------------------------------------------

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

const CLASS_ORDER = [5, 4, 3, 2, 1] as const;

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

/** A worked example, headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function MultiplierControl({ value, onChange, label }: {
  value: HighRangeMultiplier; onChange: (m: HighRangeMultiplier) => void; label: string;
}): JSX.Element {
  return (
    <KnobField label={label}>
      <SegmentedControl size="xs" fullWidth value={String(value)}
        aria-label="multiplier of the high range"
        data={HIGH_RANGE_MULTIPLIERS.map((m) => ({ value: String(m),
          label: m === 1 ? "× 1 (as printed)" : `× ${m}` }))}
        onChange={(v) => onChange(Number(v) as HighRangeMultiplier)} />
    </KnobField>
  );
}

const sc = (key: string, value: number): DictOverride => ({ file: "system/postDict", key, value, unit: "" });

export function FrontEndLoadingTool(): JSX.Element {
  const [stage, setStage] = useState<FelStage["id"]>("feasibility");
  const [point, setPoint] = useState(DEFAULT_POINT);
  const [mult1, setMult1] = useState<HighRangeMultiplier>(1);
  const [costA, setCostA] = useState(DEFAULT_A);
  const [costB, setCostB] = useState(DEFAULT_B);
  const [corner, setCorner] = useState<Corner>("pessimistic");
  const [mult2, setMult2] = useState<HighRangeMultiplier>(1);
  const [cls, setCls] = useState<number>(4);
  const [rho, setRho] = useState(0.75);

  // ---- the engine run of Example 1 --------------------------------------------
  const okey = String(cls);
  const run = useMethodRun(FEL_WITNESS, [sc("estimateClass", cls)], okey, "choupoSolve");
  const runInfo: EngineRun = { mode: "live", case: FEL_WITNESS, busy: run.busy, runKey: okey };
  const cl = useMemo(() => (run.result ? parseCostLog(run.result.log) : null), [run.result]);
  const eco = run.result?.economics ?? null;

  const rangeRows: ChartRow[] = useMemo(() => AACE_CLASSES.map((row) => ({
    cls: row.cls,
    options: [{ key: "C", color: HUE_A, point,
      outer: bandOf(point, row, "pessimistic", mult1),
      inner: bandOf(point, row, "optimistic", mult1) }],
  })), [point, mult1]);

  const verdicts = useMemo(() => decide(costA, costB, corner, mult2),
    [costA, costB, corner, mult2]);
  const first = firstSeparatingClass(costA, costB, corner, mult2);
  const decisionRows: ChartRow[] = AACE_CLASSES.map((row, i) => ({
    cls: row.cls,
    note: verdicts[i]!.separated ? "separated" : "bands overlap",
    options: [
      { key: "A", color: HUE_A, point: costA,
        outer: verdicts[i]!.a, inner: verdicts[i]!.a },
      { key: "B", color: HUE_B, point: costB,
        outer: verdicts[i]!.b, inner: verdicts[i]!.b },
    ],
  }));
  const active = FEL_STAGES.find((s) => s.id === stage)!;
  const tableRow = AACE_CLASSES.find((r) => r.cls === cls)!;

  const pending = run.err !== null ? (
    <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
    </Alert>
  ) : (run.busy || run.result === null) ? (
    <Group gap="sm" wrap="nowrap" align="center" data-fel-waiting="">
      <Loader size="xs" />
      <Text size="xs" c="dimmed">The engine is solving the ammonia loop and its appraisal.</Text>
    </Group>
  ) : null;

  // ---- the figure ---------------------------------------------------------------
  const figureCard = (
    <Box data-fel-figure="">
      <Text size="sm" fw={600}>Figure. Accuracy band of each estimate class around one point estimate</Text>
      <OriginMark of={["page", "reference", "assumption"]}
        note="the point estimate set by the control, times the AACE class bands (cited), computed in this chapter" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobNumber label="point estimate C [M€]" value={point} min={1}
          max={100000} step={10} onChange={setPoint} />
        <MultiplierControl value={mult1} onChange={setMult1}
          label="high range multiplied by (weak project system: 2 to 3)" />
      </Box>
      <Box mt={10}>
        <BandChart rows={rangeRows} unit="M€"
          ariaLabel="the AACE accuracy band of each class around one point estimate" />
        <ChartKey />
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>usual class</Table.Th>
            <Table.Th>definition complete</Table.Th>
            <Table.Th>end usage</Table.Th>
            <Table.Th>typical method</Table.Th>
            <Table.Th>low range L</Table.Th>
            <Table.Th>high range H</Table.Th>
            <Table.Th>band at the optimistic end [M€]</Table.Th>
            <Table.Th>band at the pessimistic end [M€]</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {AACE_CLASSES.map((r, i) => {
            const o = rangeRows[i]!.options[0]!;
            return (
              <Table.Tr key={r.cls}>
                <Table.Td><b>{r.cls}</b></Table.Td>
                <Table.Td>{r.maturityLo} to {r.maturityHi} %</Table.Td>
                <Table.Td>{r.endUsage}</Table.Td>
                <Table.Td>{r.methodology}</Table.Td>
                <Table.Td style={{ whiteSpace: "nowrap" }}>
                  {pct(r.accLoNarrow)} to {pct(r.accLoWide)} %</Table.Td>
                <Table.Td style={{ whiteSpace: "nowrap" }}>
                  {pct(r.accHiNarrow)} to {pct(r.accHiWide)} %</Table.Td>
                <Table.Td>{money(o.inner.lo)} – {money(o.inner.hi)}</Table.Td>
                <Table.Td>{money(o.outer.lo)} – {money(o.outer.hi)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        AACE International Recommended Practice 18R-97, Table 1 (rev. 2020-08-07), as transcribed in the engine&apos;s
        one home for it, <code>src/postProcessing/EstimateClass.H</code>; the copy in this chapter is held to that file
        by its test.  The multiplier applies the warning of the 2020 revision to the high side only, as the standard
        states it.
      </PanelNote>
    </Box>
  );

  // ---- section: stages ------------------------------------------------------------
  const stageCard = (
    <Box>
      <OriginMark of="reference" note="the stage tables of the cited sources, as the research record transcribes them" />
      <Text size="sm" mt={4}>
        The strip selects a stage; the table below it carries the stage table of the research record (section 2.3)
        with the position of the engine at that fidelity added.
      </Text>
      <Box mt={8}><StageStrip active={stage} onPick={setStage} /></Box>
      <StageDetail s={active} />
    </Box>
  );

  const numberingCard = (
    <Box style={{ display: "grid", gap: 12,
      gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))" }}>
      {FEL_NUMBERINGS.map((nb) => (
        <Box key={nb.source}>
          <Text size="xs" c="dimmed" mb={4}>{nb.source}</Text>
          <Table withTableBorder fz="sm">
            <Table.Tbody>
              {nb.stages.map((s) => (
                <Table.Tr key={s.label}>
                  <Table.Td style={{ width: 70 }}><b>{s.label}</b></Table.Td>
                  <Table.Td>{s.name}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      ))}
    </Box>
  );

  // ---- Example 1: the engine's band beside the table -------------------------------------
  const ex1 = (
    <Example n={1} title="Band printed by the engine for the declared class, beside the table">
      <OriginMark of={["engine", "page"]} run={runInfo}
        arithmetic="the band applied to the fixed capital: FCI x (1 + L) and FCI x (1 + H)"
        note="economics03_startup_years with the estimate class set by the control; no accuracyBand is declared" />
      <KnobField label="estimate class declared to the engine">
        <SegmentedControl size="xs" value={String(cls)} aria-label="estimate class"
          data={CLASS_ORDER.map((c) => ({ value: String(c), label: `Class ${c}` }))}
          onChange={(v) => setCls(Number(v))} />
      </KnobField>
      {pending}
      {eco && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>source</Table.Th><Table.Th>low side</Table.Th><Table.Th>high side</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr data-fel-engine-band="">
                <Table.Td>engine, printed for Class {eco.estimateClass}</Table.Td>
                <Table.Td>{fx(eco.accLo, 0)} %</Table.Td><Table.Td>+{fx(eco.accHi, 0)} %</Table.Td>
              </Table.Tr>
              <Table.Tr>
                <Table.Td>table, pessimistic corner of Class {cls}</Table.Td>
                <Table.Td>{pct(tableRow.accLoWide)} %</Table.Td><Table.Td>{pct(tableRow.accHiWide)} %</Table.Td>
              </Table.Tr>
              <Table.Tr>
                <Table.Td>table, optimistic corner of Class {cls}</Table.Td>
                <Table.Td>{pct(tableRow.accLoNarrow)} %</Table.Td><Table.Td>{pct(tableRow.accHiNarrow)} %</Table.Td>
              </Table.Tr>
            </Table.Tbody>
          </PanTable>
          {cl && (
            <Text size="sm" data-fel-fci="">
              The fixed capital of the loop is {fx(cl.fci * 1e-6, 2)} million EUR, independent of the class.  At the band the engine
              prints it lies between {fx(cl.fci * 1e-6 * (1 + eco.accLo / 100), 1)} and {fx(cl.fci * 1e-6 * (1 + eco.accHi / 100), 1)} million EUR;
              at the optimistic corner of the table, between {fx(cl.fci * 1e-6 * (1 + tableRow.accLoNarrow / 100), 1)} and{" "}
              {fx(cl.fci * 1e-6 * (1 + tableRow.accHiNarrow / 100), 1)} million EUR.
            </Text>
          )}
          <Text size="sm" data-fel-agree="">
            {Math.abs(eco.accLo - tableRow.accLoWide) < 1e-9 && Math.abs(eco.accHi - tableRow.accHiWide) < 1e-9
              ? "The printed band equals the pessimistic corner of the table: the engine supplies one pair of the range of ranges and announces that it did."
              : "The printed band differs from the pessimistic corner of the table."}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: the overlap, computed from the table -------------------------------------
  const overlaps = bestEqualsWorst();
  const ex2 = (
    <Example n={2} title="Classes whose optimistic and pessimistic bands coincide">
      <OriginMark of={["reference", "page"]} arithmetic="the pairs of classes for which the optimistic fractions of one equal the pessimistic fractions of the other"
        note="AACE 18R-97 Table 1 as held in EstimateClass.H" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>optimistic band of class</Table.Th><Table.Th>pessimistic band of class</Table.Th>
          <Table.Th>L, H</Table.Th><Table.Th>band at the point estimate of the figure [M€]</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {overlaps.map(([i, j]) => {
            const ri = AACE_CLASSES.find((r) => r.cls === i)!;
            const b = bandOf(point, ri, "optimistic", 1);
            return (
              <Table.Tr key={`${i}-${j}`} data-fel-overlap={`${i}-${j}`}>
                <Table.Td>{i}</Table.Td><Table.Td>{j}</Table.Td>
                <Table.Td>{pct(ri.accLoNarrow)} %, {pct(ri.accHiNarrow)} %</Table.Td>
                <Table.Td>{money(b.lo)} – {money(b.hi)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        A Class 5 estimate taken at its best and a Class 3 estimate taken at its worst give the same interval; likewise Class 4 at its best
        and Class 2 at its worst.
      </PanelNote>
    </Example>
  );

  // ---- section: maturity -----------------------------------------------------------------
  const deliverables = (
    <Box>
      <OriginMark of="reference" note="the cited estimate-class definitions" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>deliverable</Table.Th>
            {AACE_CLASSES.map((r) => <Table.Th key={r.cls}>Class {r.cls}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {DELIVERABLE_ROWS.map((d) => (
            <Table.Tr key={d.name}>
              <Table.Td>{d.name}</Table.Td>
              {d.byClass.map((v, i) => <Table.Td key={i}>{v}</Table.Td>)}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        AACE 18R-97 Figure 4 (2005 revision), six of its sixteen rows.  —: not begun; S: started; P: preliminary; C: complete.
      </PanelNote>
    </Box>
  );

  // ---- Example 3: two options through every class ---------------------------------------------
  const ex3 = (
    <Example n={3} title="Two options through the five classes">
      <OriginMark of={["page", "reference", "assumption"]}
        note="the two point estimates set by the controls, times the cited class bands, compared in this chapter" />
      <Box style={KNOB_GRID}>
        <KnobNumber label="option A, point estimate [M€]" value={costA}
          min={1} max={100000} step={5} onChange={setCostA} />
        <KnobNumber label="option B, point estimate [M€]" value={costB}
          min={1} max={100000} step={5} onChange={setCostB} />
        <KnobField label="end of the range of ranges">
          <SegmentedControl size="xs" fullWidth value={corner} aria-label="end of the range of ranges"
            data={[{ value: "optimistic", label: "optimistic" },
                   { value: "pessimistic", label: "pessimistic" }]}
            onChange={(v) => setCorner(v as Corner)} />
        </KnobField>
        <MultiplierControl value={mult2} onChange={setMult2}
          label="high range multiplied by (weak project system: 2 to 3)" />
      </Box>
      <Group gap="xs">
        <Badge variant="light" color={first === null ? "red" : "teal"}>
          {first === null
            ? "no class separates the bands"
            : `first separated at Class ${first}`}
        </Badge>
        <Badge variant="light" color="gray">
          B/A = {(Math.max(costA, costB) / Math.min(costA, costB)).toFixed(3)}
        </Badge>
      </Group>
      <Box>
        <BandChart rows={decisionRows} unit="M€"
          ariaLabel="the bands of two options at every class" />
        <Text size="xs" c="dimmed" mt={4}>
          Each bar is the band at the {corner} end.  A in blue, B in orange, each labelled at its left end.
        </Text>
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>usual class</Table.Th>
            <Table.Th>band A [M€]</Table.Th>
            <Table.Th>band B [M€]</Table.Th>
            <Table.Th>ratio needed, (1+H)/(1+L)</Table.Th>
            <Table.Th>verdict</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {verdicts.map((v, i) => (
            <Table.Tr key={v.cls}>
              <Table.Td><b>{v.cls}</b></Table.Td>
              <Table.Td>{money(v.a.lo)} – {money(v.a.hi)}</Table.Td>
              <Table.Td>{money(v.b.lo)} – {money(v.b.hi)}</Table.Td>
              <Table.Td>{separatingRatio(AACE_CLASSES[i]!, corner, mult2).toFixed(3)}</Table.Td>
              <Table.Td>
                {v.separated
                  ? "separated: the range ends alone give the order"
                  : "bands overlap: the range ends alone leave the order open"}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Box>
        <Tex src={String.raw`\frac{C_B}{C_A} > \frac{1 + H}{1 + L}`} mode="inline" />
        <Text span size="xs" c="dimmed">{"  "}the test of each row, with B the dearer option.</Text>
      </Box>
      <PanelNote>
        The point estimates are round numbers that make the arithmetic visible, not the cost of any plant.  The engine
        computes no estimate band of this kind: a band is a property of the definition reached, and this comparison is the
        arithmetic of the chapter.
      </PanelNote>
    </Example>
  );

  // ---- Example 4: the order of two correlated estimates ----------------------------------------------
  const RHOS = [0, 0.5, 0.9] as const;
  const ex4 = (
    <Example n={4} title="Probability that A is the cheaper when the errors are correlated">
      <OriginMark of={["page", "assumption"]}
        arithmetic="P(C_A < C_B) = Phi((m_B - m_A)/sigma_D), each band read as the 10 to 90 % interval of a normal distribution"
        assumed="the shape of the error (normal) and its correlation; the standard gives neither"
        note="the options and the end of the range are those of Example 3" />
      <KnobSlider knob={{ id: "rho", label: "correlation ρ of the two errors (last column)", min: 0, max: 0.99, step: 0.01 }}
        value={rho} onChange={setRho} />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>class</Table.Th>
          <Table.Th>overlap of the bands</Table.Th>
          {RHOS.map((r) => <Table.Th key={r}>P, ρ = {r}</Table.Th>)}
          <Table.Th>P, ρ = {rho.toFixed(2)}</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {AACE_CLASSES.map((r, i) => (
            <Table.Tr key={r.cls} data-fel-prob={r.cls}>
              <Table.Td><b>{r.cls}</b></Table.Td>
              <Table.Td>{verdicts[i]!.separated ? "separated" : "overlap"}</Table.Td>
              {RHOS.map((x) => (
                <Table.Td key={x}>{orderProbability(Math.min(costA, costB), Math.max(costA, costB), r.cls, corner, x).toFixed(3)}</Table.Td>
              ))}
              <Table.Td>{orderProbability(Math.min(costA, costB), Math.max(costA, costB), r.cls, corner, rho).toFixed(3)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        The uncertainty of the difference is σ_D = σ√(2(1 − ρ)) for two totals of equal σ: {(Math.sqrt(2)).toFixed(2)} σ at ρ = 0,
        {" "}{Math.sqrt(2 * (1 - 0.5)).toFixed(2)} σ at ρ = 0.5, {Math.sqrt(2 * (1 - 0.9)).toFixed(2)} σ at ρ = 0.9.  Bands that overlap can
        therefore leave the order nearly certain.
      </PanelNote>
    </Example>
  );

  // ---- Example 5: the ammonia ladder volumes (recorded) ------------------------------------------------
  const lad = RECORDED_LADDER;
  const ex5 = (
    <Example n={5} title="Converter volume of the ammonia loop by two methods">
      <OriginMark of="engine" run={{ mode: "recorded", case: lad.approach.case, commit: lad.approach.commit }}
        note="V_R of the converter, space-velocity rule" />
      <OriginMark of="engine" run={{ mode: "recorded", case: lad.kinetic.case, commit: lad.kinetic.commit }}
        note="V_R of the converter, kinetic bed solved to a 5 K approach" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>method</Table.Th><Table.Th>case</Table.Th><Table.Th>converter volume [m³]</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          <Table.Tr data-fel-ladder="approach">
            <Table.Td>space velocity, V = V̇/SV</Table.Td><Table.Td><code>{lad.approach.case}</code></Table.Td>
            <Table.Td>{fx(lad.approach.volume, 2)}</Table.Td>
          </Table.Tr>
          <Table.Tr data-fel-ladder="kinetic">
            <Table.Td>rate law of Dyson and Simon, 5 K from equilibrium</Table.Td><Table.Td><code>{lad.kinetic.case}</code></Table.Td>
            <Table.Td>{fx(lad.kinetic.volume, 2)}</Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        The space-velocity rule gives a volume {fx(lad.approach.volume / lad.kinetic.volume, 2)} times that of the kinetic bed.  The two are answers
        to different questions: the first fixes a throughput per unit of catalyst, the second the volume at which the outlet is 5 K short of equilibrium.
      </Text>
    </Example>
  );

  // ---- the stage table and Example 6 -----------------------------------------------------------------------
  const stageTable = (
    <Box>
      <OriginMark of="reference" note="the cited stage-to-class correspondence" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>stage</Table.Th>
            <Table.Th>usual class</Table.Th>
            <Table.Th>run by the engine</Table.Th>
            <Table.Th>outside the engine</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {FEL_STAGES.map((s) => (
            <Table.Tr key={s.id}>
              <Table.Td>{s.names.split(" (")[0]}</Table.Td>
              <Table.Td>{s.aace}</Table.Td>
              <Table.Td>{s.choupo}</Table.Td>
              <Table.Td>{s.notChoupo}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );

  const feas = RECORDED_STAGE_CASES[0]!;
  const c4 = AACE_CLASSES.find((r) => r.cls === 4)!;
  const ratioC4 = separatingRatio(c4, "pessimistic");
  const ex6 = (
    <Example n={6} title="Fixed capital of the three green-ammonia stage cases against the Class 4 band">
      {RECORDED_STAGE_CASES.map((c) => (
        <OriginMark of="engine" key={c.case} run={{ mode: "recorded", case: c.case, commit: c.commit }}
          arithmetic="ratio to the feasibility case, and the Class 4 band applied to the fixed capital"
          note={`FCI of ${c.case}`} />
      ))}
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>case</Table.Th><Table.Th>stage illustrated</Table.Th><Table.Th>FCI [M€]</Table.Th>
          <Table.Th>band at Class 4, pessimistic [M€]</Table.Th><Table.Th>ratio to the feasibility case</Table.Th>
          <Table.Th>bands separated from the feasibility case</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {RECORDED_STAGE_CASES.map((c) => {
            const b: Band = bandOf(c.fci * 1e-6, c4, "pessimistic");
            const r = c.fci / feas.fci;
            return (
              <Table.Tr key={c.case} data-fel-stage-case={c.case}>
                <Table.Td><code>{c.case}</code></Table.Td><Table.Td>{c.stage}</Table.Td>
                <Table.Td>{fx(c.fci * 1e-6, 2)}</Table.Td>
                <Table.Td>{fx(b.lo, 1)} – {fx(b.hi, 1)}</Table.Td>
                <Table.Td>{c === feas ? "—" : fx(r, 3)}</Table.Td>
                <Table.Td>{c === feas ? "—" : (r > ratioC4 ? "yes" : "no")}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        Each case declares Class 4 with the band −30 % / +50 %; the ratio that separates two Class 4 bands at that corner is
        {" "}{ratioC4.toFixed(3)}.  The basic-design case lies below it and the reference case above it.  The cases differ in the
        detail of the design (duties only; converter beds and exchangers designed), so the ratios compare designs, not two estimates of one design.
      </Text>
    </Example>
  );

  const toolLink = (id: MethodToolId) => (
    <Anchor component="button" type="button" size="sm" onClick={() => setActiveMethodTool(id)}>
      {METHOD_TOOLS.find((m) => m.id === id)?.label ?? id}
    </Anchor>
  );
  const related = (
    <Text size="sm">
      Related chapters: {toolLink("route-screening")} (the filters of the first stage), {toolLink("reactor-ladder")} (the fidelity
      a reactor climbs as the stages pass) and {toolLink("plant-cost")} (the capital cost estimated at Class 4).
    </Text>
  );

  // ---- the chapter: one section per quantity or method -------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: FEL_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "figure", pieces: [bench(figureCard)] },
    section("stages", 1, bench(stageCard)),
    section("numbering", 2, bench(numberingCard)),
    section("classes", 3, bench(ex1)),
    section("range-of-ranges", 4, bench(ex2)),
    section("maturity", 5, bench(deliverables)),
    section("separation", 6, bench(ex3), bench(ex4)),
    section("sizing", 7, bench(ex5)),
    section("choupo", 8, bench(stageTable), bench(ex6), bench(related)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Front-end loading and estimate classes",
    question: FEL_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {eco
            ? <>The ammonia loop of the engine&apos;s run is declared Class {eco.estimateClass}; the engine prints its band as {fx(eco.accLo, 0)} % / +{fx(eco.accHi, 0)} %.</>
            : <>The band printed by the engine for the declared class appears when the run has finished.</>}
        </Text>
        <OriginMark of="engine" run={runInfo} />
      </Group>
    ),
    steps: FEL_STEPS, quiz: FEL_QUIZ, limits: FEL_LIMITS,
    blocks,
  };
  return <LessonDocument tool="front-end-loading" doc={doc} />;
}
