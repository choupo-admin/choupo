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
  DATA RECONCILIATION, AND HOW BAYES HELPS (DEV.md 4c C121; handbook chapter,
  C535): the measurement model, the balances and their residuals, weighted
  least squares read as the Bayesian posterior mode, the posterior
  distribution and covariance, gross errors with the global and the
  measurement test, the elimination of an unmeasured flow, an informative
  prior, and the three answers compared.

  WHERE EVERY NUMBER COMES FROM.  The witness
  `props/reconciliation/reconcile01_recycle_loop` runs in the browser (the
  WASM build of choupoProps) and writes three CSVs per operation -- the
  streams, the balances, the covariance -- beside a result JSON carrying the
  tests.  Every number on every table is read from those; NO reconciliation
  is computed here.  The controls of the gross-error example plant the error
  on another meter by overriding two words and two numbers of the witness's
  own propsDict, and the engine runs again.  The only curves drawn from a
  formula are the bell curves, each a Gaussian whose centre and width are
  numbers the engine published; the interval charts draw those same centres
  and widths as bars.  The three answers of the last example (classical,
  Bayes with a flat prior, Bayes with yesterday's prior) are all read from
  two operations the witness already runs (threeAnswers in
  dataReconciliationRun.ts).
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, SimpleGrid, Stack, Table, Text, Title,
} from "@mantine/core";

import { useMethodRun, type MethodRunState } from "../../case/methodRun.js";
import type { OperationResult } from "../../adapters/SolverAdapter.js";
import { Tex } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  CENTRAL_IDEA, DR_LIMITS, DR_OPENING, DR_QUIZ, DR_STEPS, THREE_INGREDIENTS,
} from "./dataReconciliationLesson.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import {
  DRIFT_DEFAULT_METER, DRIFT_DEFAULT_SIZE, DRIFT_MAX, DRIFT_MIN, DR_UNIT, DR_WITNESS,
  DIAGRAM_EDGES, DIAGRAM_NODES, balancesCsv, covarianceCsv, driftOverrides, fmt, fmtSigned,
  readBalances,
  readCovariance, readStreams, streamsCsv, threeAnswers,
  type BalanceRow, type Covariance, type DrOp, type StreamRow, type StreamTable,
  type ThreeAnswers,
} from "./dataReconciliationRun.js";
import { niceTicks } from "./axisTicks.js";
import { OriginMark, type EngineRun } from "./origin.js";

const BORDER = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const SURFACE = "var(--mantine-color-body)";
const FLAG = "var(--mantine-color-red-6)";
const ACCENT = "var(--mantine-color-blue-6)";
/** The three kinds of curve, one colour each wherever they are drawn. */
const C_READING = INK;
const C_PRIOR = "var(--mantine-color-orange-6)";
const C_POSTERIOR = "var(--mantine-color-teal-7)";

// ---- what one run of the witness published ------------------------------------

export interface OpResult {
  streams: StreamTable | null;
  balances: BalanceRow[] | null;
  cov: Covariance | null;
  diag: { [k: string]: number };
  why: string | null;
}

export function opOf(run: MethodRunState, op: DrOp, name: string): OpResult {
  const csv = run.result?.csvFiles ?? {};
  const s = readStreams(csv[streamsCsv(op)] ?? "");
  const b = readBalances(csv[balancesCsv(op)] ?? "");
  const c = readCovariance(csv[covarianceCsv(op)] ?? "");
  const r = (run.result?.operationResults ?? []).find((o: OperationResult) => o.name === name);
  return {
    streams: s.ok ? s.read : null,
    balances: b.ok ? b.read : null,
    cov: c.ok ? c.read : null,
    diag: r?.diagnostics ?? {},
    why: !s.ok ? s.why : !b.ok ? b.why : !c.ok ? c.why : !r ? `no operation '${name}' in the result` : null,
  };
}

function RunGate({ run, children }: { run: MethodRunState; children: () => JSX.Element }): JSX.Element {
  if (run.err) {
    return (
      <Alert color="red" variant="light" title="the engine run did not finish">
        <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
      </Alert>
    );
  }
  if (!run.result) {
    return (
      <Group gap={8}>
        <Loader size="xs" />
        <Text size="sm" c="dimmed">Running {DR_WITNESS} with choupoProps.</Text>
      </Group>
    );
  }
  return children();
}

// ---- the plant ---------------------------------------------------------------

const NW = 96, NH = 34;

/** Where each stream is drawn: its polyline and the point its two labels
 *  (the name above, the value below) are centred on.  Layout only. */
const GEOM: { [s: string]: { pts: [number, number][]; at: [number, number]; side?: boolean } } = {
  F1: { pts: [[8, 70], [92, 70]], at: [50, 70] },
  F2: { pts: [[188, 70], [292, 70]], at: [240, 70] },
  F3: { pts: [[388, 70], [492, 70]], at: [440, 70] },
  F4: { pts: [[588, 70], [752, 70]], at: [670, 70] },
  F5: { pts: [[540, 87], [540, 175], [488, 175]], at: [548, 128], side: true },
  F6: { pts: [[440, 192], [440, 244]], at: [448, 222], side: true },
  F7: { pts: [[392, 175], [140, 175], [140, 87]], at: [266, 175] },
};

function PlantDiagram({ rows, label, flagged }: {
  rows: StreamRow[];
  label: (r: StreamRow) => string;
  flagged?: Set<string>;
}): JSX.Element {
  const byName = new Map(rows.map((r) => [r.stream, r]));
  const poly = (pts: [number, number][]) => pts.map(([x, y]) => `${x},${y}`).join(" ");
  return (
    <Box style={{ overflowX: "auto" }}>
      <svg viewBox="0 0 760 252" width="100%" style={{ maxWidth: 820, display: "block" }}
        role="img" aria-label="the invented plant: mixer, reactor, separator and purge splitter, seven metered streams">
        <defs>
          <marker id="dr-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7"
            markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={INK} />
          </marker>
        </defs>
        {Object.keys(DIAGRAM_EDGES).map((s) => {
          const g = GEOM[s]!;
          const r = byName.get(s);
          const isFlag = flagged?.has(s) ?? false;
          const [x, y] = g.at;
          const anchor = g.side ? "start" : "middle";
          return (
            <g key={s}>
              <polyline points={poly(g.pts)} fill="none" stroke={isFlag ? FLAG : INK}
                strokeWidth={isFlag ? 2.5 : 1.5} markerEnd="url(#dr-arrow)" />
              <text x={x} y={g.side ? y - 4 : y - 6} fontSize={11} textAnchor={anchor}
                fill={isFlag ? FLAG : TEXT} fontWeight={700}>
                {s}{isFlag ? " — flagged" : ""}
              </text>
              {r && (
                <text x={x} y={g.side ? y + 10 : y + 15} fontSize={10} textAnchor={anchor}
                  fill={isFlag ? FLAG : INK}>
                  {label(r)}
                </text>
              )}
            </g>
          );
        })}
        {DIAGRAM_NODES.map((n) => (
          <g key={n.id}>
            <rect x={n.x - NW / 2} y={n.y - NH / 2} width={NW} height={NH} rx={5}
              fill={SURFACE} stroke={TEXT} strokeWidth={1.2} />
            <text x={n.x} y={n.y + 4} fontSize={12} textAnchor="middle" fill={TEXT}>{n.id}</text>
          </g>
        ))}
      </svg>
    </Box>
  );
}

// ---- tables ------------------------------------------------------------------

export function BalanceTable({ rows, after }: { rows: BalanceRow[]; after?: boolean }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table striped withTableBorder fz="xs" miw={560}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>balance</Table.Th>
            <Table.Th>equation</Table.Th>
            <Table.Th ta="right">residual [{DR_UNIT}]</Table.Th>
            <Table.Th ta="right">its sd [{DR_UNIT}]</Table.Th>
            <Table.Th ta="right">residual / sd</Table.Th>
            {after && <Table.Th ta="right">after</Table.Th>}
            {after && <Table.Th ta="right">λ [h/t]</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((b) => (
            <Table.Tr key={b.balance}>
              <Table.Td>{b.balance}</Table.Td>
              <Table.Td ff="monospace">{b.equation}</Table.Td>
              <Table.Td ta="right">{fmtSigned(b.residual, 2)}</Table.Td>
              <Table.Td ta="right">{fmt(b.residualSigma, 2)}</Table.Td>
              <Table.Td ta="right" fw={Math.abs(b.residualTest) > 3 ? 700 : 400}
                c={Math.abs(b.residualTest) > 3 ? "red" : undefined}>
                {fmtSigned(b.residualTest, 2)}
              </Table.Td>
              {after && <Table.Td ta="right">{fmt(Math.abs(b.residualAfter) < 1e-9 ? 0 : b.residualAfter, 2)}</Table.Td>}
              {after && <Table.Td ta="right">{fmtSigned(b.multiplier, 4)}</Table.Td>}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

/** One verdict, with the numbers that produced it beside the word. */
function GlobalTest({ diag, title }: { diag: { [k: string]: number }; title: string }): JSX.Element {
  const rejects = diag.globalTestRejects === 1;
  return (
    <Box px="sm" py={6} style={{ border: `1px solid ${BORDER}`, borderRadius: 4, flex: 1, minWidth: 240 }}>
      <Text size="xs" c="dimmed" fw={700} tt="uppercase">{title}</Text>
      <Text size="sm" mt={4}>
        γ = <b>{fmt(diag.objective, 2)}</b> against χ²<sub>{fmt(diag.dof, 0)}</sub> critical{" "}
        <b>{fmt(diag.chi2Critical, 2)}</b> (α = {fmt(diag.alpha, 2)}); p = {fmt(diag.pValue, 5)}
      </Text>
      <Badge mt={6} color={rejects ? "red" : "teal"} variant="light">
        {rejects ? "rejected — a gross error is suspected" : "accepted — consistent with the meters' noise"}
      </Badge>
      <Text size="xs" c="dimmed" mt={6}>
        measurement test: largest |z| = {fmt(diag.maxAbsMeasurementTest, 2)} against{" "}
        {fmt(diag.zCritical, 3)} (Šidák level β = {fmt(diag.measurementTestLevel, 5)} over{" "}
        {fmt(diag.measurementTests, 0)} meters); {fmt(diag.flagged, 0)} flagged
      </Text>
      <Text size="xs" c="dimmed" mt={4} fs="italic">
        frequentist tests: p is how often noise alone, every meter healthy, would give a γ this
        large — not the probability that a meter is faulty (see the section on fault questions)
      </Text>
    </Box>
  );
}

// ---- curves and intervals ----------------------------------------------------

interface Curve { label: string; mu: number; s: number; color: string; dash?: string }
interface Mark { label: string; at: number; color: string; dash?: string }

/** Gaussian densities through centres and widths the engine published, plus
 *  vertical marks (a point estimate, the synthetic truth).  `range` and
 *  `peak` may be handed in so that several panels share one x axis and one
 *  height scale -- which is what makes a narrower posterior LOOK taller. */
function GaussianPlot({ curves, marks = [], axis, aria, range, peak, W = 640, H = 200 }: {
  curves: Curve[]; marks?: Mark[]; axis: string; aria: string;
  range?: [number, number]; peak?: number; W?: number; H?: number;
}): JSX.Element {
  const lo = range ? range[0]
    : Math.min(...curves.map((c) => c.mu - 3.2 * c.s), ...marks.map((m) => m.at));
  const hi = range ? range[1]
    : Math.max(...curves.map((c) => c.mu + 3.2 * c.s), ...marks.map((m) => m.at));
  const L = 16, R = 12, T = 10, B = 30;
  const top = peak ?? Math.max(...curves.map((c) => 1 / c.s));
  const X = (v: number) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  const Y = (p: number) => T + (1 - p / top) * (H - T - B);
  const pts = (mu: number, s: number) => Array.from({ length: 161 }, (_, i) => {
    const v = lo + (i / 160) * (hi - lo);
    return `${X(v).toFixed(1)},${Y(Math.exp(-0.5 * ((v - mu) / s) ** 2) / s).toFixed(1)}`;
  }).join(" ");
  const ticks = niceTicks(lo, hi, 7);
  const tickDigits = ticks.every((t) => Number.isInteger(t)) ? 0 : 1;
  return (
    <Box>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 700, display: "block" }}
        role="img" aria-label={aria}>
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={BORDER} />
        {ticks.map((t) => (
          <text key={t} x={X(t)} y={H - B + 14} fontSize={10} textAnchor="middle" fill={INK}>{t.toFixed(tickDigits)}</text>
        ))}
        <text x={(W + L) / 2} y={H - 2} fontSize={10} textAnchor="middle" fill={INK}>{axis}</text>
        {marks.map((m) => (
          <line key={m.label} x1={X(m.at)} x2={X(m.at)} y1={T} y2={H - B} stroke={m.color}
            strokeWidth={1.6} strokeDasharray={m.dash || undefined} />
        ))}
        {curves.map((c) => (
          <polyline key={c.label} points={pts(c.mu, c.s)} fill="none" stroke={c.color} strokeWidth={1.8}
            strokeDasharray={c.dash || undefined} />
        ))}
      </svg>
      <Group gap="md" mt={4} wrap="wrap">
        {[...curves, ...marks].map((c) => (
          <Text key={c.label} size="xs">
            <Box component="span" display="inline-block" w={18} h={3} mr={6}
              style={{ background: c.dash
                ? `repeating-linear-gradient(90deg, ${c.color} 0 4px, transparent 4px 7px)` : c.color,
                verticalAlign: "middle" }} />
            {c.label}
          </Text>
        ))}
      </Group>
    </Box>
  );
}

type Row = { stream: string; truth: number | null };
interface Series<T extends Row> {
  label: string; color: string;
  /** centre and half-width of the bar; a null half-width draws a point only */
  of: (r: T) => { c: number | null; h: number | null };
}

/** Every stream at once, as bars of plus or minus one standard deviation,
 *  measured from the stream's TRUE flow (the plant is invented, so the
 *  truth is known): the line at zero is the truth, a bar is what one source
 *  of knowledge says, and its length is how much that source claims to
 *  know.  The subtraction is presentation only. */
function IntervalPlot<T extends Row>({ rows, series, aria }: {
  rows: T[]; series: Series<T>[]; aria: string;
}): JSX.Element {
  const W = 640, L = 40, R = 14, T = 8, B = 34, band = 12 * series.length + 10;
  const H = T + B + band * rows.length;
  const spans: number[] = [];
  for (const r of rows) for (const s of series) {
    const { c, h } = s.of(r);
    if (c === null || r.truth === null) continue;
    spans.push(Math.abs(c - r.truth) + (h ?? 0));
  }
  const ext = Math.max(1, ...spans) * 1.1;
  const X = (v: number) => L + ((v + ext) / (2 * ext)) * (W - L - R);
  const ticks = niceTicks(-ext, ext, 7);
  const tickDigits = ticks.every((t) => Number.isInteger(t)) ? 0 : 1;
  return (
    <Box>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 700, display: "block" }}
        role="img" aria-label={aria}>
        <line x1={X(0)} x2={X(0)} y1={T} y2={H - B} stroke={TEXT} strokeWidth={1} strokeDasharray="2 3" />
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke={BORDER} />
        {ticks.map((t) => (
          <text key={t} x={X(t)} y={H - B + 14} fontSize={10} textAnchor="middle" fill={INK}>
            {t === 0 ? "0" : fmtSigned(t, tickDigits)}
          </text>
        ))}
        <text x={(W + L) / 2} y={H - 4} fontSize={10} textAnchor="middle" fill={INK}>
          value minus the true flow (synthetic) [{DR_UNIT}] — the dotted line is the truth
        </text>
        {rows.map((r, i) => {
          const y0 = T + i * band;
          return (
            <g key={r.stream}>
              <text x={4} y={y0 + band / 2 + 4} fontSize={11} fill={TEXT} fontWeight={700}>{r.stream}</text>
              {series.map((s, k) => {
                const { c, h } = s.of(r);
                if (c === null || r.truth === null) return null;
                const y = y0 + 8 + k * 12, d = c - r.truth;
                return (
                  <g key={s.label}>
                    {h !== null && (
                      <>
                        <line x1={X(d - h)} x2={X(d + h)} y1={y} y2={y} stroke={s.color} strokeWidth={3} />
                        <line x1={X(d - h)} x2={X(d - h)} y1={y - 4} y2={y + 4} stroke={s.color} />
                        <line x1={X(d + h)} x2={X(d + h)} y1={y - 4} y2={y + 4} stroke={s.color} />
                      </>
                    )}
                    {h === null
                      ? <path d={`M${X(d)},${y - 5} L${X(d) + 5},${y} L${X(d)},${y + 5} L${X(d) - 5},${y} z`}
                          fill={s.color} />
                      : <circle cx={X(d)} cy={y} r={2.5} fill={SURFACE} stroke={s.color} />}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <Group gap="md" mt={4} wrap="wrap">
        {series.map((s) => (
          <Text key={s.label} size="xs">
            <Box component="span" display="inline-block" w={18} h={3} mr={6}
              style={{ background: s.color, verticalAlign: "middle" }} />
            {s.label}
          </Text>
        ))}
      </Group>
    </Box>
  );
}

const L_READING = "reading m ± meter σ (the likelihood of one meter alone)";
const L_FLAT = "posterior, flat prior: x̂ ± σ(x̂)";
/** The two series of the narrowing example, on the honest operation's own rows. */
const PAGE2_SERIES: Series<StreamRow>[] = [
  { label: L_READING, color: C_READING, of: (r) => ({ c: r.reading, h: r.sigma }) },
  { label: L_FLAT, color: C_POSTERIOR, of: (r) => ({ c: r.reconciled, h: r.sigmaReconciled }) },
];
const C_INFORMATIVE = "var(--mantine-color-grape-6)";
/** The four series of the comparison: the reading, then the three answers. */
const PAGE5_SERIES: Series<ThreeAnswers>[] = [
  { label: L_READING, color: C_READING, of: (r) => ({ c: r.reading, h: r.sigma }) },
  { label: "classical: x̂, a point (no width claimed)", color: TEXT,
    of: (r) => ({ c: r.classical, h: null }) },
  { label: L_FLAT, color: C_POSTERIOR, of: (r) => ({ c: r.flat, h: r.flatSigma }) },
  { label: "posterior, yesterday's prior: x̂ ± σ(x̂)", color: C_INFORMATIVE,
    of: (r) => ({ c: r.informative, h: r.informativeSigma }) },
];

const METERS = ["F1", "F2", "F3", "F4", "F5", "F6", "F7"];
const SIZE_KNOB: PanelKnob = {
  id: "size", label: "Planted gross error", min: DRIFT_MIN, max: DRIFT_MAX, step: 1,
  unit: DR_UNIT, why: "added to the chosen meter's reading before anything else",
};


// ---- reconciliation table and posterior narrowing ------------------------------------------------------------------

export function ReconciliationTable({ t, showTruth = true }: { t: StreamTable; showTruth?: boolean }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table striped withTableBorder fz="xs" miw={720}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>stream</Table.Th>
            <Table.Th ta="right">m</Table.Th>
            <Table.Th ta="right">x̂</Table.Th>
            <Table.Th ta="right"><Tex mode="inline" src={String.raw`\hat{x} - m`} /></Table.Th>
            <Table.Th ta="right"><Tex mode="inline" src={String.raw`\frac{\hat{x} - m}{\sigma}`} /></Table.Th>
            {t.balances.map((b) => <Table.Th key={b} ta="right">by {b}</Table.Th>)}
            {showTruth && <Table.Th ta="right">error m, in σ</Table.Th>}
            {showTruth && <Table.Th ta="right">error x̂, in σ</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {t.rows.map((r) => (
            <Table.Tr key={r.stream}>
              <Table.Td>{r.stream}</Table.Td>
              <Table.Td ta="right">{fmt(r.reading, 1)}</Table.Td>
              <Table.Td ta="right" fw={600}>{fmt(r.reconciled, 2)}</Table.Td>
              <Table.Td ta="right">{fmtSigned(r.adjustment, 2)}</Table.Td>
              <Table.Td ta="right">{fmtSigned(r.adjustmentSigma, 3)}</Table.Td>
              {t.balances.map((b) => (
                <Table.Td key={b} ta="right" c={r.byBalance[b] ? undefined : "dimmed"}>
                  {r.byBalance[b] ? fmtSigned(r.byBalance[b], 3) : "·"}
                </Table.Td>
              ))}
              {showTruth && (
                <Table.Td ta="right">
                  {r.reading !== null && r.truth !== null && r.sigma
                    ? fmtSigned((r.reading - r.truth) / r.sigma, 2) : "—"}
                </Table.Td>
              )}
              {showTruth && (
                <Table.Td ta="right">
                  {r.truth !== null && r.sigma ? fmtSigned((r.reconciled - r.truth) / r.sigma, 2) : "—"}
                </Table.Td>
              )}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

/** The picture of the posterior narrowing, for one stream: the
 *  likelihood of its meter alone against the posterior after the balances.
 *  Both curves are numbers the engine wrote; the truth is the synthetic one. */
export function PosteriorNarrowing({ rows, nBalances }: {
  rows: StreamRow[]; nBalances: number;
}): JSX.Element {
  const [flow, setFlow] = useState("F1");
  const r = rows.find((q) => q.stream === flow) ?? rows[0]!;
  const curves: Curve[] = [];
  if (r.reading !== null && r.sigma !== null)
    curves.push({ label: `likelihood of the meter alone: ${fmt(r.reading, 2)} ± ${fmt(r.sigma, 2)}`,
      mu: r.reading, s: r.sigma, color: C_READING, dash: "4 3" });
  curves.push({ label: `posterior after the balances: ${fmt(r.reconciled, 2)} ± ${fmt(r.sigmaReconciled, 2)}`,
    mu: r.reconciled, s: r.sigmaReconciled, color: C_POSTERIOR });
  const marks: Mark[] = r.truth === null ? []
    : [{ label: `true flow (synthetic) ${fmt(r.truth, 1)}`, at: r.truth, color: TEXT, dash: "2 3" }];
  return (
    <Stack gap="xs">
      <Box>
        <Text size="xs" mb={4}>stream</Text>
        <SegmentedControl size="xs" value={r.stream} onChange={setFlow} data={rows.map((q) => q.stream)} />
      </Box>
      <GaussianPlot curves={curves} marks={marks} axis={`${r.stream} [${DR_UNIT}]`}
        aria={`the likelihood of meter ${r.stream} alone and the posterior after the balances`} />
      {r.reading !== null && r.sigma !== null && (
        <Text size="sm">
          {`${r.stream} was read `}<b>{`${fmt(r.reading, 2)} ± ${fmt(r.sigma, 2)} ${DR_UNIT}`}</b>
          {"; reconciled it is "}<b>{`${fmt(r.reconciled, 2)} ± ${fmt(r.sigmaReconciled, 2)} ${DR_UNIT}`}</b>
          {` (one standard deviation, ${rows.filter((q) => q.reading !== null).length} meters, `
            + `${nBalances} exact balances).  The posterior is narrower than the meter because the `
            + `other meters inform ${r.stream} through the balances.`}
        </Text>
      )}
    </Stack>
  );
}


// ---- the chapter's figures and examples ------------------------------------------

const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap="xs" mt={4}>{children}</Stack>
    </Box>
  );
}

/** The recycle-loop plant with its readings, and the readings tabulated. */
export function PlantFigure({ honest }: { honest: OpResult }): JSX.Element {
  const rows = honest.streams!.rows;
  return (
    <Stack gap="md">
      <PlantDiagram rows={rows} label={(r) => `${fmt(r.reading, 1)} ± ${fmt(r.sigma, 1)}`} />
      <Box style={{ overflowX: "auto" }}>
        <Table striped withTableBorder fz="xs" miw={480}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>stream</Table.Th>
              <Table.Th ta="right">reading m [{DR_UNIT}]</Table.Th>
              <Table.Th ta="right">meter σ [{DR_UNIT}]</Table.Th>
              <Table.Th ta="right">true x (synthetic) [{DR_UNIT}]</Table.Th>
              <Table.Th ta="right">error in σ</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.stream}>
                <Table.Td>{r.stream}</Table.Td>
                <Table.Td ta="right">{fmt(r.reading, 1)}</Table.Td>
                <Table.Td ta="right">{fmt(r.sigma, 1)}</Table.Td>
                <Table.Td ta="right">{fmt(r.truth, 1)}</Table.Td>
                <Table.Td ta="right">
                  {r.reading !== null && r.truth !== null && r.sigma
                    ? fmtSigned((r.reading - r.truth) / r.sigma, 2) : "—"}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Stack>
  );
}

/** The posterior of one stream narrowing, then every stream as intervals. */
export function NarrowingFigure({ honest }: { honest: OpResult }): JSX.Element {
  const t = honest.streams!;
  return (
    <Stack gap="md">
      <PosteriorNarrowing rows={t.rows} nBalances={t.balances.length} />
      <IntervalPlot rows={t.rows} series={PAGE2_SERIES}
        aria="every stream: the reading with its meter's sigma, and the posterior with its own" />
      <Text size="xs" c="dimmed">
        Each pair of bars is one stream, drawn against its true flow (the plant is synthetic, so the
        truth is known): the upper bar is the meter alone, the lower one the posterior after the
        balances.  Every lower bar is the shorter of its pair.
      </Text>
    </Stack>
  );
}

/** The meter and the size of the planted error, and what the engine ran for them. */
export function GrossControls({ meter, size, setMeter, setSize, busy }: {
  meter: string; size: number; setMeter: (m: string) => void; setSize: (v: number) => void;
  busy: boolean;
}): JSX.Element {
  return (
    <Box px="sm" py={8} style={{ border: `1px solid ${BORDER}`, borderRadius: 4 }}>
      <Text size="xs" c="dimmed" fw={700} tt="uppercase" mb={6}>Planted gross error</Text>
      <Group align="flex-end" gap="lg" wrap="wrap">
        <Box>
          <Text size="xs" mb={4}>meter</Text>
          <SegmentedControl size="xs" value={meter} onChange={setMeter} data={METERS} />
        </Box>
        <Box style={{ minWidth: 240, flex: 1 }}>
          <KnobSlider knob={SIZE_KNOB} value={size} onChange={setSize} />
        </Box>
      </Group>
      <Text size="xs" c="dimmed" mt={6}>
        The engine runs the witness with <code>syntheticDrift {"{"} meter {meter}; size {size} t/h; {"}"}</code>{" "}
        in both drifted operations and <code>exclude {meter};</code> in the second.{busy ? "  Re-running." : ""}
      </Text>
    </Box>
  );
}

/** The two drifted operations of one run, read once. */
export function grossOf(run: MethodRunState): { kept: OpResult; without: OpResult } {
  return { kept: opOf(run, "drifted", "drifted"), without: opOf(run, "driftedWithout", "driftedWithout") };
}

function GrossGate({ run, children }: {
  run: MethodRunState; children: (g: { kept: OpResult; without: OpResult }) => JSX.Element;
}): JSX.Element {
  return (
    <RunGate run={run}>{() => {
      const g = grossOf(run);
      if (g.kept.why || g.without.why)
        return <Alert color="red" variant="light" title="the run did not publish what this section reads">
          <Text size="sm">{g.kept.why ?? g.without.why}</Text></Alert>;
      return children(g);
    }}</RunGate>
  );
}

/** The plant with the flagged meter, and the balance residuals of the drifted snapshot. */
export function GrossFigure({ kept }: { kept: OpResult }): JSX.Element {
  const flagged = new Set(kept.streams!.rows.filter((r) => r.flagged).map((r) => r.stream));
  return (
    <Stack gap="md">
      <PlantDiagram rows={kept.streams!.rows} flagged={flagged}
        label={(r) => `${fmt(r.reading, 1)}  z ${fmtSigned(r.measurementTest, 2)}`} />
      <BalanceTable rows={kept.balances!} />
    </Stack>
  );
}

/** The measurement test of every meter, the plant read with the meter left in, and with it removed. */
export function MeterTests({ kept, without, meter }: {
  kept: OpResult; without: OpResult; meter: string;
}): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table striped withTableBorder fz="xs" miw={640}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>stream</Table.Th>
            <Table.Th ta="right">reading</Table.Th>
            <Table.Th ta="right">z, left in</Table.Th>
            <Table.Th ta="right">x̂, left in</Table.Th>
            <Table.Th ta="right">x̂, {meter} removed</Table.Th>
            <Table.Th ta="right">σ(x̂), removed</Table.Th>
            <Table.Th ta="right">true (synthetic)</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {kept.streams!.rows.map((r) => {
            const w = without.streams!.rows.find((q) => q.stream === r.stream);
            return (
              <Table.Tr key={r.stream}>
                <Table.Td fw={r.flagged ? 700 : 400} c={r.flagged ? "red" : undefined}>
                  {r.stream}{r.flagged ? " (flagged)" : ""}
                </Table.Td>
                <Table.Td ta="right">{fmt(r.reading, 1)}</Table.Td>
                <Table.Td ta="right">{fmtSigned(r.measurementTest, 2)}</Table.Td>
                <Table.Td ta="right">{fmt(r.reconciled, 2)}</Table.Td>
                <Table.Td ta="right" fw={w?.excluded ? 700 : 400}>
                  {fmt(w?.reconciled, 2)}{w?.excluded ? " (from the balances)" : ""}
                </Table.Td>
                <Table.Td ta="right">{fmt(w?.sigmaReconciled, 2)}</Table.Td>
                <Table.Td ta="right">{fmt(r.truth, 1)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

/** The balances after the meter is removed, and what the rest of the plant says of it. */
export function Elimination({ kept, without }: { kept: OpResult; without: OpResult }): JSX.Element {
  const ex = without.streams!.rows.find((r) => r.excluded);
  return (
    <Stack gap="md">
      <BalanceTable rows={without.balances!} />
      {ex && (
        <Text size="sm">
          With {ex.stream} out of service the rest of the plant gives {ex.stream} ={" "}
          <b>{fmt(ex.reconciled, 2)} ± {fmt(ex.sigmaReconciled, 2)}</b> {DR_UNIT}; the meter read{" "}
          {fmt(ex.reading, 1)}, an offset of <b>{fmtSigned(ex.offset, 2)}</b> {DR_UNIT}, that is{" "}
          <b>{fmtSigned(ex.offsetTest, 3)}</b> standard deviations.  Its measurement test while
          in service was <b>{fmtSigned(kept.streams!.rows.find((r) => r.stream === ex.stream)?.measurementTest, 3)}</b>.
        </Text>
      )}
    </Stack>
  );
}

/** The precision of every flow before and after, and the posterior covariance matrix. */
export function CovarianceFigure({ honest, prior }: { honest: OpResult; prior: OpResult }): JSX.Element {
  const h = honest.streams!.rows, p = prior.streams!.rows;
  const cov = honest.cov!;
  return (
    <Stack gap="md">
      <Box style={{ overflowX: "auto" }}>
        <Table striped withTableBorder fz="xs" miw={520}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>stream</Table.Th>
              <Table.Th ta="right">meter σ</Table.Th>
              <Table.Th ta="right">reconciled σ (flat prior)</Table.Th>
              <Table.Th ta="right">prior s (yesterday)</Table.Th>
              <Table.Th ta="right">combined σ*</Table.Th>
              <Table.Th ta="right">reconciled σ (with prior)</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {h.map((r) => {
              const q = p.find((x) => x.stream === r.stream);
              return (
                <Table.Tr key={r.stream}>
                  <Table.Td>{r.stream}</Table.Td>
                  <Table.Td ta="right">{fmt(r.sigma, 2)}</Table.Td>
                  <Table.Td ta="right" fw={600}>{fmt(r.sigmaReconciled, 3)}</Table.Td>
                  <Table.Td ta="right">{fmt(q?.priorSigma, 2)}</Table.Td>
                  <Table.Td ta="right">{fmt(q?.combinedSigma, 3)}</Table.Td>
                  <Table.Td ta="right" fw={600}>{fmt(q?.sigmaReconciled, 3)}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        Posterior covariance Σ of the reconciliation with a flat prior, in ({DR_UNIT})², as the engine wrote it:
      </Text>
      <Box style={{ overflowX: "auto" }}>
        <Table withTableBorder fz="xs" miw={520}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th />
              {cov.streams.map((s) => <Table.Th key={s} ta="right">{s}</Table.Th>)}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {cov.streams.map((s, i) => (
              <Table.Tr key={s}>
                <Table.Td fw={600}>{s}</Table.Td>
                {cov.cell[i]!.map((v, j) => (
                  <Table.Td key={j} ta="right" fw={i === j ? 700 : 400}
                    c={Math.abs(v) < 1e-9 ? "dimmed" : undefined}>{fmt(Math.abs(v) < 1e-12 ? 0 : v, 3)}</Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Stack>
  );
}

/** Three bell curves for one flow -- the reading, the prior, and the
 *  precision-weighted combination -- and the posterior after the balances.
 *  Every centre and width is a number the engine published; the curve is
 *  the Gaussian density drawn through them. */
function Bells({ r }: { r: StreamRow }): JSX.Element | null {
  if (r.reading === null || r.sigma === null || r.prior === null || r.priorSigma === null
    || r.combined === null || r.combinedSigma === null) return null;
  const curves: Curve[] = [
    { label: `reading ${fmt(r.reading, 1)} ± ${fmt(r.sigma, 2)}`, mu: r.reading, s: r.sigma, color: C_READING, dash: "4 3" },
    { label: `prior ${fmt(r.prior, 1)} ± ${fmt(r.priorSigma, 2)}`, mu: r.prior, s: r.priorSigma, color: C_PRIOR, dash: "4 3" },
    { label: `combined ${fmt(r.combined, 2)} ± ${fmt(r.combinedSigma, 2)}`, mu: r.combined, s: r.combinedSigma, color: ACCENT },
    { label: `after the balances ${fmt(r.reconciled, 2)} ± ${fmt(r.sigmaReconciled, 2)}`, mu: r.reconciled, s: r.sigmaReconciled, color: C_POSTERIOR },
  ];
  return (
    <GaussianPlot curves={curves} axis={`${r.stream} [${DR_UNIT}]`}
      aria={`the reading, the prior and their combination for ${r.stream}`} />
  );
}

/** The combination of a reading with a prior, one flow at a time. */
export function PriorBells({ prior }: { prior: OpResult }): JSX.Element {
  const [flow, setFlow] = useState("F2");
  const p = prior.streams!.rows;
  const rowP = p.find((r) => r.stream === flow) ?? p[0]!;
  return (
    <Stack gap="xs">
      <Box>
        <Text size="xs" mb={4}>flow</Text>
        <SegmentedControl size="xs" value={rowP.stream} onChange={setFlow} data={p.map((r) => r.stream)} />
      </Box>
      <Bells r={rowP} />
      <Text size="xs" c="dimmed">
        Dashed curves: the reading and the prior.  Blue: their precision-weighted product (the engine's
        combined value and σ*).  Green: the same flow after the balances.  Each density is drawn to its own
        height, so a narrower curve is taller.
      </Text>
    </Stack>
  );
}

/** The verdict on the run with yesterday's prior, the prior-data conflict, and the reconciliation. */
export function YesterdayFigure({ prior }: { prior: OpResult }): JSX.Element {
  return (
    <Stack gap="md">
      <Group gap="md" align="stretch" wrap="wrap">
        <GlobalTest diag={prior.diag} title="with yesterday's prior" />
        <Box px="sm" py={6} style={{ border: `1px solid ${BORDER}`, borderRadius: 4, flex: 1, minWidth: 240 }}>
          <Text size="xs" c="dimmed" fw={700} tt="uppercase">prior against the readings</Text>
          <Text size="sm" mt={4}>
            γ<sub>prior</sub> = <b>{fmt(prior.diag.priorConflict, 2)}</b> against χ²
            <sub>{fmt(prior.diag.priorConflictDof, 0)}</sub> critical{" "}
            <b>{fmt(prior.diag.priorConflictCritical, 2)}</b>; p = {fmt(prior.diag.priorConflictPValue, 3)}
          </Text>
        </Box>
      </Group>
      <ReconciliationTable t={prior.streams!} />
    </Stack>
  );
}

/** One of the three answers, for one stream, on the axis and height scale
 *  every panel shares: the same flow drawn three times, so that a narrower
 *  belief stands visibly taller and a moved centre visibly moves. */
function AnswerPanel({ title, sub, curves, marks, range, peak, stream }: {
  title: string; sub: string; curves: Curve[]; marks: Mark[];
  range: [number, number]; peak: number; stream: string;
}): JSX.Element {
  return (
    <Box px="sm" py={6} style={{ border: `1px solid ${BORDER}`, borderRadius: 4 }}>
      <Text size="xs" c="dimmed" fw={700} tt="uppercase">{title}</Text>
      <Text size="sm" mt={2} mb={4}>{sub}</Text>
      <GaussianPlot curves={curves} marks={marks} range={range} peak={peak} W={320} H={180}
        axis={`${stream} [${DR_UNIT}]`} aria={`${title}, for ${stream}`} />
    </Box>
  );
}

/** The three answers for one snapshot: classical, Bayes with a flat prior, Bayes with yesterday's. */
export function ThreeAnswersFigure({ honest, prior }: { honest: OpResult; prior: OpResult }): JSX.Element {
  const [flow, setFlow] = useState("F1");
  const joined = threeAnswers(honest.streams!, prior.streams!);
  if (!joined.ok) {
    return (
      <Alert color="red" variant="light" title="the two runs cannot be set side by side">
        <Text size="sm">{joined.why}</Text>
      </Alert>
    );
  }
  const rows = joined.read;
  const r = rows.find((q) => q.stream === flow) ?? rows[0]!;
  const reading: Curve[] = r.reading !== null && r.sigma !== null
    ? [{ label: `reading ${fmt(r.reading, 2)} ± ${fmt(r.sigma, 2)}`, mu: r.reading, s: r.sigma,
        color: C_READING, dash: "4 3" }] : [];
  const priorCurve: Curve[] = r.prior !== null && r.priorSigma !== null
    ? [{ label: `yesterday's prior ${fmt(r.prior, 2)} ± ${fmt(r.priorSigma, 2)}`, mu: r.prior,
        s: r.priorSigma, color: C_PRIOR, dash: "4 3" }] : [];
  const flatCurve: Curve = { label: `posterior ${fmt(r.flat, 2)} ± ${fmt(r.flatSigma, 2)}`,
    mu: r.flat, s: r.flatSigma, color: C_POSTERIOR };
  const infCurve: Curve = { label: `posterior ${fmt(r.informative, 2)} ± ${fmt(r.informativeSigma, 2)}`,
    mu: r.informative, s: r.informativeSigma, color: C_INFORMATIVE };
  const truth: Mark[] = r.truth === null ? []
    : [{ label: `true flow (synthetic) ${fmt(r.truth, 1)}`, at: r.truth, color: INK, dash: "2 3" }];
  //  One axis and one height for all three panels, from what the three draw.
  const all = [...reading, ...priorCurve, flatCurve, infCurve];
  const range: [number, number] = [
    Math.min(...all.map((c) => c.mu - 3.2 * c.s)),
    Math.max(...all.map((c) => c.mu + 3.2 * c.s)),
  ];
  const peak = Math.max(...all.map((c) => 1 / c.s));
  return (
    <Stack gap="md">
      <Box>
        <Text size="xs" mb={4}>stream</Text>
        <SegmentedControl size="xs" value={r.stream} onChange={setFlow} data={rows.map((q) => q.stream)} />
      </Box>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
        <AnswerPanel title="1 · Classical reconciliation" stream={r.stream} range={range} peak={peak}
          sub={`x̂ = ${fmt(r.classical, 2)} ${DR_UNIT}: the flows that minimize the weighted squares`}
          curves={reading}
          marks={[{ label: `x̂ ${fmt(r.classical, 2)}`, at: r.classical, color: TEXT }, ...truth]} />
        <AnswerPanel title="2 · Bayes, flat prior" stream={r.stream} range={range} peak={peak}
          sub={`${fmt(r.flat, 2)} ± ${fmt(r.flatSigma, 2)} ${DR_UNIT}: the same flow, with its posterior width`}
          curves={[...reading, flatCurve]} marks={truth} />
        <AnswerPanel title="3 · Bayes, yesterday's prior" stream={r.stream} range={range} peak={peak}
          sub={`${fmt(r.informative, 2)} ± ${fmt(r.informativeSigma, 2)} ${DR_UNIT}: the flow and its width both move`}
          curves={[...reading, ...priorCurve, infCurve]}
          marks={[{ label: `flat-prior x̂ ${fmt(r.flat, 2)}`, at: r.flat, color: C_POSTERIOR, dash: "1 3" },
            ...truth]} />
      </SimpleGrid>
      <Text size="xs" c="dimmed">
        The three panels share one axis and one height scale, so a narrower belief is taller.  The
        classical panel draws a point and claims no width; the second draws the same point with its
        posterior; the third adds yesterday&apos;s prior (dashed orange) and moves both.
      </Text>
      <IntervalPlot rows={rows} series={PAGE5_SERIES}
        aria="every stream: the reading, the classical point, and the two posteriors" />
      <Box style={{ overflowX: "auto" }}>
        <Table striped withTableBorder fz="xs" miw={720}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>stream</Table.Th>
              <Table.Th ta="right">reading m ± σ</Table.Th>
              <Table.Th ta="right">1 · classical x̂</Table.Th>
              <Table.Th ta="right">2 · flat prior x̂ ± σ(x̂)</Table.Th>
              <Table.Th ta="right">yesterday&apos;s prior x₀ ± s</Table.Th>
              <Table.Th ta="right">3 · with that prior x̂ ± σ(x̂)</Table.Th>
              <Table.Th ta="right">true (synthetic)</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((q) => (
              <Table.Tr key={q.stream}>
                <Table.Td>{q.stream}</Table.Td>
                <Table.Td ta="right">{fmt(q.reading, 2)} ± {fmt(q.sigma, 2)}</Table.Td>
                <Table.Td ta="right" fw={600}>{fmt(q.classical, 2)}</Table.Td>
                <Table.Td ta="right" fw={600}>{fmt(q.flat, 2)} ± {fmt(q.flatSigma, 2)}</Table.Td>
                <Table.Td ta="right">{fmt(q.prior, 2)} ± {fmt(q.priorSigma, 2)}</Table.Td>
                <Table.Td ta="right" fw={600}>{fmt(q.informative, 2)} ± {fmt(q.informativeSigma, 2)}</Table.Td>
                <Table.Td ta="right">{fmt(q.truth, 1)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The frequentist tests for the two runs behind the panels: answers 1 and 2 are one run, answer 3 the other.
      </Text>
      <Group gap="md" align="stretch" wrap="wrap">
        <GlobalTest diag={honest.diag} title="answers 1 and 2 (flat prior)" />
        <GlobalTest diag={prior.diag} title="answer 3 (with yesterday's prior)" />
      </Group>
    </Stack>
  );
}

/** The root-mean-square errors of the readings and of the reconciled flows. */
export function ErrorSentence({ honest }: { honest: OpResult }): JSX.Element {
  const d = honest.diag;
  return (
    <Text size="sm">
      On this snapshot the root-mean-square error of the readings is <b>{fmt(d.rmsErrorReadingSigma, 3)}</b>{" "}
      meter sigmas and that of the reconciled flows <b>{fmt(d.rmsErrorReconciledSigma, 3)}</b>; the objective at
      the answer is <b>{fmt(d.objective, 3)}</b>.
    </Text>
  );
}

/** Prior, likelihood and posterior: the idea the chapter rests on, and its three ingredients. */
export function CentralIdea(): JSX.Element {
  return (
    <Box px="sm" py={8} style={{ border: `1px solid ${BORDER}`, borderRadius: 4,
      borderLeft: `3px solid ${C_POSTERIOR}` }}>
      <Text size="md" fs="italic">{CENTRAL_IDEA}</Text>
      <Group gap="lg" mt={6} wrap="wrap" align="flex-start">
        {THREE_INGREDIENTS.map((g) => (
          <Text key={g.word} size="xs" style={{ flex: 1, minWidth: 200 }}>
            <b>{g.word}</b>: {g.means}
          </Text>
        ))}
      </Group>
      <Text size="xs" c="dimmed" mt={6}>
        <Tex mode="inline" src={String.raw`\text{posterior} \propto \text{likelihood} \times \text{prior}`} />, with the balances exact
      </Text>
    </Box>
  );
}

// ---- the chapter -------------------------------------------------------------

export function DataReconciliationTool(): JSX.Element {
  const [meter, setMeter] = useState(DRIFT_DEFAULT_METER);
  const [size, setSize] = useState(DRIFT_DEFAULT_SIZE);
  //  The shipped run serves every section; the knobs start a second run
  //  only once they leave the case's own drift.
  const base = useMethodRun(DR_WITNESS, [], "", "choupoProps");
  const shipped = meter === DRIFT_DEFAULT_METER && size === DRIFT_DEFAULT_SIZE;
  const knobs = useMemo(() => driftOverrides(meter, size), [meter, size]);
  const explore = useMethodRun(!shipped ? DR_WITNESS : null, knobs, `${meter}:${size}`, "choupoProps");
  const honest = useMemo(() => opOf(base, "honest", "honest"), [base]);
  const prior = useMemo(() => opOf(base, "yesterday", "yesterday"), [base]);
  const grossRun = shipped ? base : explore;

  const live: EngineRun = { mode: "live", case: DR_WITNESS, busy: base.busy, runKey: "shipped" };
  const liveGross: EngineRun = { mode: "live", case: DR_WITNESS, busy: grossRun.busy,
    responds: ["Planted gross error"], runKey: `${meter}:${size}` };

  const ready = (o: OpResult, body: () => JSX.Element): JSX.Element => (
    <RunGate run={base}>{() => (o.why
      ? <Alert color="red" variant="light" title="the run did not publish what this section reads">
          <Text size="sm">{o.why}</Text></Alert>
      : body())}</RunGate>
  );

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: DR_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

  //  ---- the figure: the plant with its readings, drawn at once -------------------
  const figure = bench(ready(honest, () => <PlantFigure honest={honest} />));
  const modelNote = bench(
    <Group gap={8} wrap="nowrap" align="flex-start">
      <Text size="sm" c="dimmed">
        The plant, its true flows, the meter uncertainties, the noise, the planted gross error and
        yesterday&apos;s prior are synthetic; the case files declare them line by line.  Every
        reconciled number, test and covariance is the engine&apos;s, from a run of <code>{DR_WITNESS}</code>.
      </Text>
      <OriginMark of={["engine", "assumption"]} run={live} note="every reconciled number, test and covariance is the witness run with choupoProps; the readings, their sigma, the true flows, the planted error and the prior are synthetic inputs of the case" />
    </Group>,
  );

  const exResiduals = bench(
    <Example n={1} title="Balance residuals at the readings">
      {ready(honest, () => <BalanceTable rows={honest.balances!} />)}
      <OriginMark of="engine" run={live} note="residual, standard deviation and ratio are the witness's balance table" />
    </Example>,
  );
  const exReconciled = bench(
    <Example n={2} title="Reconciled flows of the recycle loop">
      {ready(honest, () => <ReconciliationTable t={honest.streams!} />)}
      <OriginMark of={["engine", "assumption"]} run={live} note="reconciled flows, adjustments and by-balance parts are the engine's; the true flows are the synthetic plant's" />
    </Example>,
  );
  const exNarrowing = bench(
    <Example n={3} title="Posterior width of each stream">
      {ready(honest, () => <NarrowingFigure honest={honest} />)}
      <OriginMark of={["engine", "assumption"]} run={live} note="centers and widths are the engine's; each bell curve is the Gaussian density through them; the true flows are synthetic" />
    </Example>,
  );
  const exMultipliers = bench(
    <Example n={4} title="Residuals after reconciliation and balance multipliers">
      {ready(honest, () => <BalanceTable rows={honest.balances!} after />)}
      <OriginMark of="engine" run={live} note="the balance table after reconciliation and the multiplier of each balance as the engine writes it" />
    </Example>,
  );
  const exError = bench(
    <Example n={5} title="Error against the true flows">
      {ready(honest, () => <ErrorSentence honest={honest} />)}
      <OriginMark of={["engine", "assumption"]} run={live} note="the root-mean-square errors are the engine's; the true flows are the synthetic plant's" />
    </Example>,
  );
  const exGross = bench(
    <Example n={6} title="A gross error planted on one meter">
      <GrossControls meter={meter} size={size} setMeter={setMeter} setSize={setSize} busy={grossRun.busy} />
      <GrossGate run={grossRun}>{(g) => <GrossFigure kept={g.kept} />}</GrossGate>
      <OriginMark of={["engine", "assumption"]} run={liveGross} set={["Planted gross error"]} note="balances, tests and flags are the engine's, for the planted error the controls set" />
    </Example>,
  );
  const exGlobal = bench(
    <Example n={7} title="Global test, meter left in and meter removed">
      <GrossGate run={grossRun}>{(g) => (
        <Group gap="md" align="stretch" wrap="wrap">
          <GlobalTest diag={g.kept.diag} title={`${meter} left in`} />
          <GlobalTest diag={g.without.diag} title={`${meter} out of service`} />
        </Group>
      )}</GrossGate>
      <OriginMark of="engine" run={liveGross} note="the statistic, its critical value and the p-value are the engine's" />
    </Example>,
  );
  const exMeter = bench(
    <Example n={8} title="Measurement test of every meter">
      <GrossGate run={grossRun}>{(g) => <MeterTests kept={g.kept} without={g.without} meter={meter} />}</GrossGate>
      <OriginMark of={["engine", "assumption"]} run={liveGross} note="the scores and the reconciled flows are the engine's; the true flows are synthetic" />
    </Example>,
  );
  const exElim = bench(
    <Example n={9} title="The meter taken out of service">
      <GrossGate run={grossRun}>{(g) => <Elimination kept={g.kept} without={g.without} />}</GrossGate>
      <OriginMark of="engine" run={liveGross} note="the balances with the meter removed and the estimate read back from them are the engine's" />
    </Example>,
  );
  const exCov = bench(
    <Example n={10} title="Posterior covariance of the reconciled flows">
      {ready(prior, () => <CovarianceFigure honest={honest} prior={prior} />)}
      <OriginMark of={["engine", "assumption"]} run={live} note="the widths and the covariance are the engine's; the prior is the case's synthetic yesterday" />
    </Example>,
  );
  const exBells = bench(
    <Example n={11} title="Reading, prior and their combination for one flow">
      {ready(prior, () => <PriorBells prior={prior} />)}
      <OriginMark of={["engine", "assumption"]} run={live} note="centers and widths are the engine's; the prior is the case's synthetic yesterday" />
    </Example>,
  );
  const exYesterday = bench(
    <Example n={12} title="Reconciliation with yesterday's estimate as the prior">
      {ready(prior, () => <YesterdayFigure prior={prior} />)}
      <OriginMark of={["engine", "assumption"]} run={live} note="the tests and the reconciled flows are the engine's; the prior is the case's synthetic yesterday" />
    </Example>,
  );
  const exThree = bench(
    <Example n={13} title="Three answers for one snapshot">
      {ready(honest.why ? honest : prior, () => <ThreeAnswersFigure honest={honest} prior={prior} />)}
      <OriginMark of={["engine", "assumption"]} run={live} note="every answer is a number the engine published for the honest and the yesterday operations; the true flows and the prior are synthetic" />
    </Example>,
  );

  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "measurement-model", title: DR_STEPS.find((s) => s.n === 2)!.title,
      pieces: [figure, { kind: "step", n: 2 }, modelNote] },
    section("balances", 3),
    section("residuals", 4, exResiduals),
    section("bayes", 1, bench(<CentralIdea />)),
    section("wls", 5, exReconciled),
    section("mode", 6),
    section("posterior", 7, exNarrowing),
    section("multipliers", 8, exMultipliers),
    section("error", 9, exError),
    section("gross", 10, exGross),
    section("global", 11, exGlobal),
    section("measurement-test", 12, exMeter),
    section("elimination", 13, exElim),
    section("fault", 14),
    section("covariance", 15, exCov),
    section("combination", 16, exBells),
    section("yesterday", 17, exYesterday),
    section("evolution", 18),
    section("soft-sensors", 19),
    section("comparison", 20, exThree),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Data reconciliation, and how Bayes helps",
    question: DR_OPENING,
    openingNumber: honest.streams && !honest.why ? (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Recycle loop, seven meters, four balances: F1 is read {fmt(honest.streams.rows[0]!.reading, 2)} ±{" "}
          {fmt(honest.streams.rows[0]!.sigma, 2)} {DR_UNIT} and reconciles to{" "}
          {fmt(honest.streams.rows[0]!.reconciled, 2)} ± {fmt(honest.streams.rows[0]!.sigmaReconciled, 2)} {DR_UNIT}.
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ) : undefined,
    steps: DR_STEPS,
    quiz: DR_QUIZ,
    limits: DR_LIMITS,
    blocks,
  };
  return <LessonDocument tool="data-reconciliation" doc={doc} />;
}
