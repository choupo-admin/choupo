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
  SolventMixtureTool -- the chapter "Choosing a solvent, or a solvent
  mixture" (a handbook chapter, docs/design/c535-handbook-chapter.md; the page
  of DEV.md 4c C128).

  THE READER'S TASK, in one sentence: a substance is to be dissolved; which
  solvent, or which blend of two, lies inside its sphere of Hansen parameters,
  and is the blend one liquid?  The chapter opens on the engine's distance
  along a blend line, drawn at once from the `hansenMixture` operation run in
  the browser (choupoProps) on one of three bundled witnesses, with a control
  for the system and one for the composition point.  Then one section per
  quantity, with the worked examples computed on the engine's rows.

  WHAT IS WHOSE.  The distances, the blended triples, the volume fractions
  and the phase words are the engine's, read from the CSV the operation
  wrote.  The target's centre and radius and the molar volumes are read from
  the case's own records.  The chapter's arithmetic (solventMixtureHand.ts) is
  the hand calculation set beside them, marked `page`; the ratings are the
  thesis's, a case input read from the bundle, marked `reference`.
\*---------------------------------------------------------------------------*/

import { useMemo, useRef, useState } from "react";
import {
  Badge, Box, Group, Loader, SegmentedControl, Slider, Stack, Table, Text, Title,
} from "@mantine/core";

import { tutorialByName } from "../../cases/tutorials.js";
import { useMethodRun } from "../../case/methodRun.js";
import { caseComponentRecord, caseComponentScalar } from "../../case/caseRecordRead.js";
import { inkVar } from "../../theme/inks.js";
import { OriginMark } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  ENGINE_CLAIMS, SM_OPENING, SOLVENT_LIMITS, SOLVENT_QUIZ, SOLVENT_STEPS,
} from "./solventMixtureLesson.js";
import {
  minimumRow, readBlendCsv, readHansenRecord, readObservationsCsv, readSolubilityCsv,
  type BlendPoint, type BlendTable, type Observation, type SolubilityRow,
} from "./solventMixtureRead.js";
import {
  agreesWithSphere, distance, distanceSquared, distanceTerms, hildebrand, mixTriple, rowAt, teas, tripleLength,
  volumeFractionOfSecond, type Triple,
} from "./solventMixtureHand.js";

/** The bundled witnesses the chapter runs in the browser, and the CSVs their
 *  propsDicts declare.  The names here must match the dicts' `output { file }`
 *  words; the test holds them to each other. */
export const SYNTHETIC_WITNESS = "props/solvents/solvent01_synthetic_mixture";
export const SYNTHETIC_CSV = "hansenMixture.csv";
export const REAL_WITNESS = "props/solvents/solvent02_polystyrene_hexane_blends";
export const REAL_ACETONE_CSV = "hansen_hexane_acetone.csv";
export const REAL_NITRO_CSV = "hansen_hexane_nitromethane.csv";
export const OBSERVED_WITNESS = "props/solvents/solvent03_polystyrene_observed";
export const OBSERVED_CSV = "hansen_screen.csv";
export const OBSERVATIONS_PATH = "constant/experimental/hansen1967_table23_polystyrene.csv";
export const LADDER_WITNESS = "props/molecular/solubility01_hildebrand_ladder";
export const LADDER_CSV = "solubility.csv";

/** The files of ENGINE_CLAIMS, so that the test reads them back. */
export const ENGINE_FILES: readonly string[] = [...new Set(ENGINE_CLAIMS.map((c) => c.file))];

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const SURFACE = "var(--mantine-color-body)";

/** One colour per PHASE WORD, fixed: a word keeps its colour in every figure. */
const PHASE_COLOR: Record<string, string> = {
  homogeneous: inkVar.success, twoPhase: inkVar.error, notVerified: INK, pure: inkVar.info,
};
const PHASE_LABEL: Record<string, string> = {
  homogeneous: "homogeneous (one liquid)", twoPhase: "two-phase (declined as one solvent)",
  notVerified: "not verified (the model cannot decide)", pure: "pure solvent",
};
const CURVE = inkVar.info;
const TARGET = inkVar.model;

export function fmt(x: number, d = 2): string {
  return Number.isFinite(x) ? x.toFixed(d) : "—";
}

const PENDING = "The example is evaluated when the witness runs have returned.";

// ---- the Ra plot --------------------------------------------------------------------

interface RaPlotProps {
  table: BlendTable;
  /** The second solvent's name (the x axis is its declared fraction). */
  xLabel: string;
  /** The target's R0 in MPa^1/2 (NaN when none): drawn as the RED = 1 line. */
  r0: number;
  /** The point of the composition control: marked on the curve. */
  selected?: number;
}

/** Ra against the second solvent's declared fraction, one point per row, each
 *  painted with its phase word.  A declined point has no Ra and is drawn as a
 *  cross on the axis.  Linear axes; the x range is 0..1. */
function RaPlot({ table, xLabel, r0, selected }: RaPlotProps): JSX.Element {
  const W = 720, H = 300, L = 60, R = 16, T = 14, B = 44;
  const rows = table.rows;
  const ys = rows.map((r) => r.Ra).filter((v) => Number.isFinite(v));
  const yMax = Math.max(1e-9, ...ys, Number.isFinite(r0) ? r0 : 0) * 1.1;
  const sx = (s: number) => L + s * (W - L - R);
  const sy = (v: number) => T + (1 - v / yMax) * (H - T - B);
  const best = minimumRow(table);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  //  Crosshair: the row whose declared fraction is nearest the pointer.
  let near: BlendPoint | null = null;
  if (hover !== null) {
    const s = (hover - L) / (W - L - R);
    let bd = Infinity;
    for (const r of rows) {
      const d = Math.abs(r.s - s);
      if (d < bd) { bd = d; near = r; }
    }
  }
  const sel = selected !== undefined ? rows[selected] : undefined;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  let path = "";
  let pen = false;
  for (const r of rows) {
    if (!Number.isFinite(r.Ra)) { pen = false; continue; }
    path += `${pen ? "L" : "M"}${sx(r.s).toFixed(1)},${sy(r.Ra).toFixed(1)}`;
    pen = true;
  }
  return (
    <Box>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
        aria-label={`Hansen distance against the fraction of ${xLabel}`}
        style={{ display: "block", touchAction: "none" }}
        onPointerMove={(e) => {
          const rc = svgRef.current?.getBoundingClientRect();
          if (!rc) return;
          const px = ((e.clientX - rc.left) * W) / rc.width;
          setHover(px >= L && px <= W - R ? px : null);
        }}
        onPointerLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={`x${v}`}>
            <line x1={sx(v)} x2={sx(v)} y1={T} y2={H - B} stroke={GRID} />
            <text x={sx(v)} y={H - B + 15} fontSize={11} fill={INK} textAnchor="middle">{v}</text>
          </g>
        ))}
        {yTicks.map((v) => (
          <g key={`y${v}`}>
            <line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} stroke={GRID} />
            <text x={L - 6} y={sy(v) + 4} fontSize={11} fill={INK} textAnchor="end">{fmt(v, 1)}</text>
          </g>
        ))}
        <text x={(L + W - R) / 2} y={H - 6} fontSize={12} fill={TEXT} textAnchor="middle">
          fraction of {xLabel} ({rows[0]?.basis ?? "volume"} basis)
        </text>
        <text x={14} y={(T + H - B) / 2} fontSize={12} fill={TEXT} textAnchor="middle"
          transform={`rotate(-90 14 ${(T + H - B) / 2})`}>Ra, MPa½</text>
        {Number.isFinite(r0) && (
          <g>
            <line x1={L} x2={W - R} y1={sy(r0)} y2={sy(r0)} stroke={TARGET} strokeDasharray="6 4" />
            <text x={W - R - 4} y={sy(r0) - 4} fontSize={11} fill={TARGET} textAnchor="end">
              R0 = {fmt(r0)} (RED = 1)
            </text>
          </g>
        )}
        <path d={path} fill="none" stroke={CURVE} strokeWidth={2} strokeLinejoin="round" />
        {rows.map((r) => Number.isFinite(r.Ra)
          ? <circle key={r.point} cx={sx(r.s)} cy={sy(r.Ra)} r={4.5}
              fill={r.phase === "notVerified" ? SURFACE : PHASE_COLOR[r.phase] ?? INK}
              stroke={PHASE_COLOR[r.phase] ?? INK} strokeWidth={2} />
          : <g key={r.point} stroke={PHASE_COLOR.twoPhase} strokeWidth={2}>
              <line x1={sx(r.s) - 5} x2={sx(r.s) + 5} y1={H - B - 5} y2={H - B + 5} />
              <line x1={sx(r.s) - 5} x2={sx(r.s) + 5} y1={H - B + 5} y2={H - B - 5} />
            </g>)}
        {best && (
          <g>
            <circle cx={sx(best.s)} cy={sy(best.Ra)} r={9} fill="none" stroke={TARGET} strokeWidth={2} />
            <text x={sx(best.s) + (best.s < 0.5 ? 12 : -12)} y={sy(best.Ra) + 24} fontSize={11} fill={TARGET}
              textAnchor={best.s < 0.5 ? "start" : "end"}>
              minimum Ra {fmt(best.Ra, 3)} at {fmt(best.s, 2)}
            </text>
          </g>
        )}
        {sel && (
          <line x1={sx(sel.s)} x2={sx(sel.s)} y1={T} y2={H - B} stroke={TEXT} strokeDasharray="3 3" />
        )}
        {near && (
          <g>
            <line x1={sx(near.s)} x2={sx(near.s)} y1={T} y2={H - B} stroke={INK} strokeDasharray="2 3" />
            <rect x={Math.min(sx(near.s) + 8, W - 250)} y={T + 4} width={236} height={62} rx={4}
              fill={SURFACE} stroke={GRID} />
            <text x={Math.min(sx(near.s) + 14, W - 244)} y={T + 20} fontSize={11} fill={TEXT}>
              s = {fmt(near.s, 3)}  φ = {table.solvents.map((n) => fmt(near!.phi[n] ?? NaN, 3)).join(" / ")}
            </text>
            <text x={Math.min(sx(near.s) + 14, W - 244)} y={T + 36} fontSize={11} fill={TEXT}>
              Ra {fmt(near.Ra, 3)}{Number.isFinite(near.RED) ? `  RED ${fmt(near.RED, 3)}` : ""}
            </text>
            <text x={Math.min(sx(near.s) + 14, W - 244)} y={T + 52} fontSize={11}
              fill={PHASE_COLOR[near.phase] ?? INK}>
              {PHASE_LABEL[near.phase] ?? near.phase}{Number.isFinite(near.tm) ? `  tm ${near.tm.toExponential(2)}` : ""}
            </text>
          </g>
        )}
      </svg>
      <Group gap={14} mt={4}>
        {Object.keys(PHASE_COLOR).map((w) => (
          <Group key={w} gap={4}>
            <Box w={10} h={10} style={{ borderRadius: 5, background: PHASE_COLOR[w],
              border: `2px solid ${PHASE_COLOR[w]}` }} />
            <Text size="xs" c="dimmed">{PHASE_LABEL[w]}</Text>
          </Group>
        ))}
      </Group>
    </Box>
  );
}

// ---- the Teas triangle -----------------------------------------------------------------

/** The Teas ternary: corners dispersion (bottom left), polar (bottom right),
 *  hydrogen bonding (top).  Each point is placed by the fractions the engine
 *  wrote, which sum to one, so the placement is a weighted sum of the three
 *  corners and nothing else is computed. */
function TeasTriangle({ table }: { table: BlendTable }): JSX.Element {
  const W = 320, H = 290, m = 24;
  const D = [m, H - m], P = [W - m, H - m], Hc = [W / 2, m];
  const at = (fd: number, fp: number, fh: number): [number, number] =>
    [fd * D[0]! + fp * P[0]! + fh * Hc[0]!, fd * D[1]! + fp * P[1]! + fh * Hc[1]!];
  const pts = table.rows.filter((r) => Number.isFinite(r.fd));
  const t0 = table.rows[0];
  const tgt = t0 && Number.isFinite(t0.fdT) ? at(t0.fdT, t0.fpT, t0.fhT) : null;
  let path = "";
  pts.forEach((r, i) => {
    const [x, y] = at(r.fd, r.fp, r.fh);
    path += `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Teas triangle"
      style={{ display: "block", maxWidth: 360 }}>
      <polygon points={`${D[0]},${D[1]} ${P[0]},${P[1]} ${Hc[0]},${Hc[1]}`} fill="none" stroke={GRID} />
      <text x={D[0]} y={D[1]! + 14} fontSize={11} fill={INK} textAnchor="start">f_d = 1</text>
      <text x={P[0]} y={P[1]! + 14} fontSize={11} fill={INK} textAnchor="end">f_p = 1</text>
      <text x={Hc[0]} y={Hc[1]! - 8} fontSize={11} fill={INK} textAnchor="middle">f_h = 1</text>
      <path d={path} fill="none" stroke={CURVE} strokeWidth={2} />
      {pts.map((r) => {
        const [x, y] = at(r.fd, r.fp, r.fh);
        return <circle key={r.point} cx={x} cy={y} r={3.5}
          fill={r.phase === "notVerified" ? SURFACE : PHASE_COLOR[r.phase] ?? INK}
          stroke={PHASE_COLOR[r.phase] ?? INK} strokeWidth={1.5} />;
      })}
      {tgt && (
        <g>
          <circle cx={tgt[0]} cy={tgt[1]} r={6} fill="none" stroke={TARGET} strokeWidth={2} />
          <text x={tgt[0] + 9} y={tgt[1] + 16} fontSize={11} fill={TARGET}>target</text>
        </g>
      )}
    </svg>
  );
}

// ---- small helpers ----------------------------------------------------------------------

const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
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

function PhaseSummary({ table }: { table: BlendTable }): JSX.Element {
  const counts: Record<string, number> = {};
  for (const r of table.rows) counts[r.phase] = (counts[r.phase] ?? 0) + 1;
  return (
    <Group gap={8}>
      {Object.entries(counts).map(([w, n]) => (
        <Badge key={w} variant="light" style={{ color: PHASE_COLOR[w] ?? INK }}>
          {n} × {PHASE_LABEL[w] ?? w}
        </Badge>
      ))}
    </Group>
  );
}

const Waiting = ({ what }: { what: string }): JSX.Element => (
  <Group gap={8}><Loader size="xs" /><Text size="sm" c="dimmed">{what}</Text></Group>
);

/** The pure end's triple of a table: the first or last row carries the pure solvent. */
const endTriple = (t: BlendTable, last: boolean): Triple | null => {
  const r = last ? t.rows[t.rows.length - 1] : t.rows[0];
  return r && Number.isFinite(r.dD) ? { dD: r.dD, dP: r.dP, dH: r.dH } : null;
};

type SysId = "synthetic" | "acetone" | "nitromethane";

// ---- the chapter ---------------------------------------------------------------------------

export function SolventMixtureTool(): JSX.Element {
  const [sys, setSys] = useState<SysId>("acetone");
  const [idx, setIdx] = useState(13);
  //  The four witnesses start with the chapter and are kept.
  const syn = useMethodRun(SYNTHETIC_WITNESS, [], "", "choupoProps");
  const real = useMethodRun(REAL_WITNESS, [], "", "choupoProps");
  const obs = useMethodRun(OBSERVED_WITNESS, [], "", "choupoProps");
  const ladder = useMethodRun(LADDER_WITNESS, [], "", "choupoProps");
  const synTable = useMemo(() => readBlendCsv(syn.result?.csvFiles?.[SYNTHETIC_CSV] ?? ""), [syn.result]);
  const acetone = useMemo(() => readBlendCsv(real.result?.csvFiles?.[REAL_ACETONE_CSV] ?? ""), [real.result]);
  const nitro = useMemo(() => readBlendCsv(real.result?.csvFiles?.[REAL_NITRO_CSV] ?? ""), [real.result]);
  const screen = useMemo(() => readBlendCsv(obs.result?.csvFiles?.[OBSERVED_CSV] ?? ""), [obs.result]);
  const ladderRows: SolubilityRow[] = useMemo(
    () => readSolubilityCsv(ladder.result?.csvFiles?.[LADDER_CSV] ?? ""), [ladder.result]);
  const observations: Observation[] = useMemo(() => {
    const text = tutorialByName(OBSERVED_WITNESS)?.files.extraFiles?.[OBSERVATIONS_PATH];
    return text ? readObservationsCsv(text) : [];
  }, []);
  const rawSyn = tutorialByName(SYNTHETIC_WITNESS)?.files.rawFiles;
  const rawReal = tutorialByName(REAL_WITNESS)?.files.rawFiles;
  const tgtSyn = readHansenRecord(caseComponentRecord(rawSyn, "polymerP"));
  const tgtReal = readHansenRecord(caseComponentRecord(rawReal, "polystyrene"));

  const SYSTEMS: Record<SysId, { table: BlendTable; target: ReturnType<typeof readHansenRecord>; label: string }> = {
    synthetic: { table: synTable, target: tgtSyn, label: "solventA + solventB against polymer P (invented parameters)" },
    acetone: { table: acetone, target: tgtReal, label: "n-hexane + acetone against polystyrene (volume basis)" },
    nitromethane: { table: nitro, target: tgtReal, label: "n-hexane + nitromethane against polystyrene (mole basis)" },
  };
  const cur = SYSTEMS[sys];
  const ready = cur.table.rows.length > 0 && cur.target !== null;
  const row = ready ? cur.table.rows[Math.min(idx, cur.table.rows.length - 1)] : undefined;
  const end0 = endTriple(cur.table, false), end1 = endTriple(cur.table, true);
  const targetTriple: Triple | null = cur.target ? { dD: cur.target.dD, dP: cur.target.dP, dH: cur.target.dH } : null;
  const best = ready ? minimumRow(cur.table) : null;

  // ---- the figure and its controls ----------------------------------------------------
  const handAt = (r: BlendPoint | undefined) => {
    if (!r || !end0 || !end1 || !targetTriple) return null;
    const phiB = r.phi[cur.table.solvents[1] ?? ""];
    if (phiB === undefined || !Number.isFinite(phiB)) return null;
    const m = mixTriple(end0, end1, phiB);
    const Ra = distance(m, targetTriple);
    return { m, Ra, RED: cur.target && Number.isFinite(cur.target.R0) ? Ra / cur.target.R0 : NaN };
  };
  const hand = handAt(row);
  const figureBench = (
    <Box data-figure="">
      <Group gap="md" align="flex-end" wrap="wrap">
        <Box>
          <Text size="xs" c="dimmed">System</Text>
          <SegmentedControl size="xs" value={sys} onChange={(v) => setSys(v as SysId)}
            data={[
              { value: "acetone", label: "hexane + acetone" },
              { value: "nitromethane", label: "hexane + nitromethane" },
              { value: "synthetic", label: "synthetic pair" },
            ]} />
        </Box>
        <Box style={{ flex: 1, minWidth: 220 }}>
          <Text size="xs" c="dimmed">Composition point ({cur.table.rows[0]?.basis ?? "volume"} basis, fraction of {cur.table.solvents[1] ?? "B"})</Text>
          <Slider min={0} max={Math.max(1, cur.table.rows.length - 1)} step={1} value={Math.min(idx, Math.max(0, cur.table.rows.length - 1))}
            onChange={setIdx} label={(v) => fmt(cur.table.rows[v]?.s ?? NaN, 2)} />
        </Box>
      </Group>
      <Box mt={6}><OriginMark of={["engine", "page"]}
        note="the rows are the hansenMixture operation run in the browser (choupoProps); the hand column is the chapter's arithmetic on the pure triples and the record of the target" /></Box>
      {ready ? (
        <>
          <Text size="sm" mt={4}>{cur.label}.</Text>
          <RaPlot table={cur.table} xLabel={cur.table.solvents[1] ?? "B"}
            r0={cur.target && Number.isFinite(cur.target.R0) ? cur.target.R0 : NaN}
            selected={Math.min(idx, cur.table.rows.length - 1)} />
          <PhaseSummary table={cur.table} />
          {row && (
            <PanTable>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>point s = {fmt(row.s, 2)}</Table.Th><Table.Th>φ {cur.table.solvents[1]}</Table.Th>
                  <Table.Th>δd</Table.Th><Table.Th>δp</Table.Th><Table.Th>δh</Table.Th>
                  <Table.Th>Ra</Table.Th><Table.Th>RED</Table.Th><Table.Th>phase</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                <Table.Tr data-row="engine">
                  <Table.Td>engine</Table.Td><Table.Td>{fmt(row.phi[cur.table.solvents[1] ?? ""] ?? NaN, 3)}</Table.Td>
                  <Table.Td>{fmt(row.dD, 3)}</Table.Td><Table.Td>{fmt(row.dP, 3)}</Table.Td><Table.Td>{fmt(row.dH, 3)}</Table.Td>
                  <Table.Td>{fmt(row.Ra, 3)}</Table.Td><Table.Td>{fmt(row.RED, 3)}</Table.Td>
                  <Table.Td style={{ color: PHASE_COLOR[row.phase] ?? INK }}>{row.phase}</Table.Td>
                </Table.Tr>
                <Table.Tr data-row="hand">
                  <Table.Td>hand (section 3)</Table.Td><Table.Td>{fmt(row.phi[cur.table.solvents[1] ?? ""] ?? NaN, 3)}</Table.Td>
                  <Table.Td>{fmt(hand?.m.dD ?? NaN, 3)}</Table.Td><Table.Td>{fmt(hand?.m.dP ?? NaN, 3)}</Table.Td>
                  <Table.Td>{fmt(hand?.m.dH ?? NaN, 3)}</Table.Td>
                  <Table.Td>{fmt(hand?.Ra ?? NaN, 3)}</Table.Td><Table.Td>{fmt(hand?.RED ?? NaN, 3)}</Table.Td>
                  <Table.Td>{row.phase === "twoPhase" ? "rule alone; declined by the engine" : "agrees"}</Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </PanTable>
          )}
        </>
      ) : <Waiting what="Running the hansenMixture witnesses with choupoProps in the browser." />}
    </Box>
  );

  const openingNumber = ready && best ? (
    <Group gap={8} wrap="wrap" align="center" data-opening-number="">
      <Text size="sm">
        {cur.label}: minimum Ra = {fmt(best.Ra, 3)} MPa½ (RED {fmt(best.RED, 3)}) at {fmt(best.s, 2)} of
        {" "}{cur.table.solvents[1]}; pure ends {cur.table.rows.filter((r) => r.phase === "pure")
          .map((r) => `${r.label} ${fmt(r.Ra, 3)}`).join(" and ")}.
      </Text>
      <OriginMark of="engine" note="the hansenMixture rows of the selected system, run in the browser" />
    </Group>
  ) : undefined;

  // ---- Example 1: the Hildebrand parameter, from the cohesive energy and from the triple ----
  const ladderOf = (name: string) => ladderRows.find((r) => r.substance === name);
  const exHildebrand = (() => {
    const names: { name: string; triple: Triple | null }[] = [
      { name: "acetone", triple: endTriple(acetone, true) },
      { name: "nHexane", triple: endTriple(acetone, false) },
    ];
    return (
      <Example n={1} title="Hildebrand parameter of acetone and n-hexane">
        <OriginMark of={["engine", "page"]}
          arithmetic="delta = sqrt((dHvap - R T) / V); |triple| = sqrt(dD^2 + dP^2 + dH^2)"
          note="dHvap and V are the solubilityParameter operation's rows at 298.15 K; the triples are the engine's pure points of the hexane + acetone witness" />
        {ladderRows.length > 0 && acetone.rows.length > 0 ? (
          <PanTable>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>substance</Table.Th><Table.Th>ΔHvap, J/mol</Table.Th><Table.Th>V, cm³/mol</Table.Th>
                <Table.Th>δ hand, MPa½</Table.Th><Table.Th>δ engine, MPa½</Table.Th>
                <Table.Th>|triple|, MPa½</Table.Th><Table.Th>|triple| against δ, %</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {names.map(({ name, triple }) => {
                const L = ladderOf(name);
                const dh = L ? hildebrand(L.dHvap, 298.15, L.Vm) : NaN;
                const len = triple ? tripleLength(triple) : NaN;
                return (
                  <Table.Tr key={name}>
                    <Table.Td>{name}</Table.Td><Table.Td>{fmt(L?.dHvap ?? NaN, 0)}</Table.Td>
                    <Table.Td>{fmt(L?.Vm ?? NaN, 2)}</Table.Td><Table.Td>{fmt(dh, 3)}</Table.Td>
                    <Table.Td>{fmt(L?.delta ?? NaN, 3)}</Table.Td><Table.Td>{fmt(len, 3)}</Table.Td>
                    <Table.Td>{fmt(100 * (len - (L?.delta ?? NaN)) / (L?.delta ?? NaN), 2)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </PanTable>
        ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
        <Text size="sm">
          The length of a Hansen triple and the Hildebrand parameter from the cohesive energy are two routes
          to one quantity.  The triples are transcribed placements of the thesis and the cohesive energy is
          derived from a latent heat at 298.15 K by the Watson correlation, so the difference in the last column
          is the agreement of two independent routes and is not expected to vanish.
        </Text>
      </Example>
    );
  })();

  // ---- Example 2: the distance of pure acetone from polystyrene ----------------------------
  const exDistance = (() => {
    const acet = endTriple(acetone, true);
    const lastRow = acetone.rows[acetone.rows.length - 1];
    return (
      <Example n={2} title="Distance of pure acetone from polystyrene">
        <OriginMark of={["engine", "page", "reference"]}
          arithmetic="Ra^2 = 4 (dD - dD0)^2 + (dP - dP0)^2 + (dH - dH0)^2; RED = Ra / R0"
          note="the centre and radius of polystyrene are Hansen's (1967, Table 4.1) as the case's record carries them; the engine's Ra is the hansenMixture row of the pure end" />
        {acet && targetTriple && tgtReal && lastRow ? (
          <Text size="sm" data-example-distance="">
            Acetone ({fmt(acet.dD, 3)}, {fmt(acet.dP, 3)}, {fmt(acet.dH, 3)}) MPa½ against the centre
            ({fmt(targetTriple.dD, 3)}, {fmt(targetTriple.dP, 3)}, {fmt(targetTriple.dH, 3)}) MPa½:
            Ra² = 4 × ({fmt(acet.dD - targetTriple.dD, 3)})² + ({fmt(acet.dP - targetTriple.dP, 3)})² + ({fmt(acet.dH - targetTriple.dH, 3)})²
            = {fmt(distanceTerms(acet, targetTriple).d, 3)} + {fmt(distanceTerms(acet, targetTriple).p, 3)} + {fmt(distanceTerms(acet, targetTriple).h, 3)}{" "}
            = {fmt(distanceSquared(acet, targetTriple), 3)} MPa, so Ra = {fmt(distance(acet, targetTriple), 3)} MPa½
            and RED = {fmt(distance(acet, targetTriple), 3)} / {fmt(tgtReal.R0, 4)} = {fmt(distance(acet, targetTriple) / tgtReal.R0, 3)}.
            The engine's row gives Ra = {fmt(lastRow.Ra, 3)} MPa½ and RED = {fmt(lastRow.RED, 3)}: inside the sphere,
            near its surface.
          </Text>
        ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
      </Example>
    );
  })();

  // ---- Example 3: a blend closer than either of its solvents -----------------------------
  const exMixture = (() => {
    const mid = rowAt(synTable, 0.5);
    const a = endTriple(synTable, false), b = endTriple(synTable, true);
    const hm = a && b ? mixTriple(a, b, 0.5) : null;
    const bestA = minimumRow(acetone);
    const handBest = bestA ? handAt2(acetone, bestA, tgtReal) : null;
    return (
      <Example n={3} title="Blends closer to the solute than either solvent">
        <OriginMark of={["engine", "page", "assumption"]}
          arithmetic="delta_mix = (1 - phi) delta_A + phi delta_B, then Ra of section 2"
          note="the synthetic pair and its polymer are invented so that the arithmetic can be followed by hand (the engine announces them as not real); the hexane + acetone minimum is on Hansen's placements" />
        {mid && a && b && hm && targetTriple && tgtSyn ? (
          <Text size="sm" data-example-mixture="">
            Synthetic pair: solventA ({fmt(a.dD, 1)}, {fmt(a.dP, 1)}, {fmt(a.dH, 1)}) and solventB
            ({fmt(b.dD, 1)}, {fmt(b.dP, 1)}, {fmt(b.dH, 1)}) MPa½, polymer P at ({fmt(tgtSyn.dD, 1)}, {fmt(tgtSyn.dP, 1)}, {fmt(tgtSyn.dH, 1)}),
            R0 = {fmt(tgtSyn.R0, 1)} MPa½.  The pure ends lie at Ra = {fmt(synTable.rows[0]!.Ra, 3)} and
            {" "}{fmt(synTable.rows[synTable.rows.length - 1]!.Ra, 3)} (RED {fmt(synTable.rows[0]!.RED, 2)}), outside the sphere.  At the
            volume fraction 0.5 the average is ({fmt(hm.dD, 1)}, {fmt(hm.dP, 1)}, {fmt(hm.dH, 1)}) MPa½ and
            Ra² = 4 × ({fmt(hm.dD - tgtSyn.dD, 1)})² + ({fmt(hm.dP - tgtSyn.dP, 1)})² + ({fmt(hm.dH - tgtSyn.dH, 1)})²
            = {fmt(distanceSquared(hm, tgtSyn), 3)} MPa, Ra = {fmt(distance(hm, tgtSyn), 3)} MPa½ and
            RED = {fmt(distance(hm, tgtSyn) / tgtSyn.R0, 2)}; the engine's row gives Ra = {fmt(mid.Ra, 3)} MPa½.
            The blend is {fmt(synTable.rows[0]!.Ra / mid.Ra, 1)} times closer than either solvent and lies inside the sphere.
          </Text>
        ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
        {bestA && handBest ? (
          <Text size="sm" data-example-real="">
            Hansen's placements, hexane + acetone against polystyrene: the pure ends lie at RED {fmt(acetone.rows[0]!.RED, 3)} and
            {" "}{fmt(acetone.rows[acetone.rows.length - 1]!.RED, 3)}; the engine's minimum is Ra = {fmt(bestA.Ra, 3)} MPa½
            (RED {fmt(bestA.RED, 3)}) at {fmt(bestA.s, 2)} acetone by volume, the hand average at that fraction giving
            Ra = {fmt(handBest.Ra, 3)} MPa½.  One end lies outside the sphere and the blend lies well inside it; the pair is one liquid
            at every point (UNIFAC, section 6), so the blend is a candidate solvent.
          </Text>
        ) : null}
      </Example>
    );
  })();

  function handAt2(t: BlendTable, r: BlendPoint, tgt: ReturnType<typeof readHansenRecord>) {
    const a = endTriple(t, false), b = endTriple(t, true);
    const phiB = r.phi[t.solvents[1] ?? ""];
    if (!a || !b || !tgt || phiB === undefined) return null;
    return { Ra: distance(mixTriple(a, b, phiB), tgt) };
  }

  // ---- Example 4: the declared basis and the volume fractions -------------------------------
  const exBasis = (() => {
    const r = rowAt(nitro, 0.5);
    const V0 = caseComponentScalar(rawReal, "nHexane", "Vliq");
    //  The case's nitromethane file is an overlay that adds only the UNIFAC groups:
    //  its molar volume is the catalogue record's, as the engine merges the two.
    const V1 = caseComponentScalar(rawReal, "nitromethane", "Vliq")
      ?? caseComponentScalar(undefined, "nitromethane", "Vliq");
    const phi1 = r?.phi.nitromethane;
    return (
      <Example n={4} title="Mole fraction 0.5 of nitromethane in n-hexane, as a volume fraction">
        <OriginMark of={["engine", "page"]}
          arithmetic="phi_1 = x V_1 / ((1 - x) V_0 + x V_1)"
          note="the molar volumes are the Vliq of the two component records; the engine's fraction is the hexane + nitromethane row printed beside the declared one" />
        {r && V0 !== undefined && V1 !== undefined && phi1 !== undefined ? (
          <Text size="sm" data-example-basis="">
            V(hexane) = {fmt(V0 * 1e6, 2)} cm³/mol and V(nitromethane) = {fmt(V1 * 1e6, 2)} cm³/mol give
            φ = 0.5 × {fmt(V1 * 1e6, 2)} / (0.5 × {fmt(V0 * 1e6, 2)} + 0.5 × {fmt(V1 * 1e6, 2)})
            = {fmt(volumeFractionOfSecond(0.5, V0, V1), 4)}; the engine's row prints
            φ(nitromethane) = {fmt(phi1, 4)}.  Equal moles occupy unequal volumes, and the
            average of section 3 weights nitromethane by {fmt(phi1, 3)}, not by 0.5.
          </Text>
        ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
      </Example>
    );
  })();

  // ---- the Teas triangle bench ----------------------------------------------------------------
  const teasBench = ready ? (
    <Box data-teas="">
      <OriginMark of={["engine", "page"]}
        note="the fractions are the engine's columns fd, fp, fh; the hand fractions of the target are the chapter's arithmetic on its record" />
      <Group align="flex-start" wrap="wrap" mt={4}>
        <Box style={{ flex: "0 1 340px", minWidth: 240 }}><TeasTriangle table={cur.table} /></Box>
        {targetTriple && (
          <Text size="sm" style={{ flex: 1, minWidth: 220 }} data-example-teas="">
            Target of the selected system: f_d = {fmt(teas(targetTriple).fd, 3)}, f_p = {fmt(teas(targetTriple).fp, 3)},
            f_h = {fmt(teas(targetTriple).fh, 3)} by hand from its record; the engine's columns give
            {" "}{fmt(cur.table.rows[0]?.fdT ?? NaN, 3)}, {fmt(cur.table.rows[0]?.fpT ?? NaN, 3)} and {fmt(cur.table.rows[0]?.fhT ?? NaN, 3)}.
          </Text>
        )}
      </Group>
    </Box>
  ) : <Waiting what="Waiting for the engine rows." />;

  // ---- Example 5: the phase check on hexane + nitromethane ---------------------------------------
  const exPhase = (() => {
    const r = rowAt(nitro, 0.6);
    const a = endTriple(nitro, false), b = endTriple(nitro, true);
    const phiB = r?.phi.nitromethane;
    const m = a && b && phiB !== undefined ? mixTriple(a, b, phiB) : null;
    const rule = m && targetTriple ? distance(m, targetTriple) : NaN;
    const survivors = minimumRow(nitro);
    return (
      <Example n={5} title="Phase check of hexane + nitromethane">
        <OriginMark of={["engine", "page"]}
          arithmetic="Ra of the averaged triple at the fraction the engine printed"
          note="the words, tm and the volume fractions are the engine's rows; the rule's distance at a declined point is the chapter's arithmetic, shown for comparison and published by the engine nowhere" />
        {nitro.rows.length > 0 && r && tgtReal ? (
          <>
            <PhaseSummary table={nitro} />
            <Text size="sm" data-example-phase="">
              At the mole fraction {fmt(r.s, 2)} of nitromethane (φ = {fmt(phiB ?? NaN, 3)}) the tangent-plane
              distance is tm = {fmt(r.tm, 4)}, below the tolerance of −0.001, and the engine's word is
              {" "}{r.phase}; it publishes no Ra.  The rule alone would give Ra = {fmt(rule, 3)} MPa½ and
              RED = {fmt(rule / tgtReal.R0, 3)}, inside the sphere.  The minimum over the points that
              the engine publishes is Ra = {fmt(survivors?.Ra ?? NaN, 3)} MPa½ (RED {fmt(survivors?.RED ?? NaN, 3)}) at
              the mole fraction {fmt(survivors?.s ?? NaN, 2)}: a pure end, outside the sphere.  The averaged number
              would have been the best on the line and describes a solvent that does not exist.
            </Text>
          </>
        ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
        {synTable.rows.length > 0 && (
          <Text size="sm">
            The synthetic pair runs on an ideal liquid: its {synTable.rows.filter((q) => q.phase === "notVerified").length} blend
            points carry the word notVerified, because the test of an ideal liquid answers homogeneous for every pair.
          </Text>
        )}
      </Example>
    );
  })();

  // ---- Example 6: thirteen pure solvents against the observed ratings --------------------------
  const exObserved = (() => {
    const byName = new Map(observations.map((o) => [o.solvent, o]));
    const rows = [...screen.rows].sort((a, b) => a.RED - b.RED);
    const matched = rows.filter((r) => byName.has(r.label));
    const agree = matched.filter((r) => agreesWithSphere(r.RED, byName.get(r.label)!.rating));
    return (
      <Example n={6} title="Thirteen pure solvents against Hansen's ratings for polystyrene">
        <OriginMark of={["engine", "page", "reference"]}
          arithmetic="agreement: RED < 1 with a rating of 1 or 2, or RED > 1 with a rating of 3 or more"
          note="RED is the engine's; the ratings are Hansen's observations (1967, Table 2.3, column G), a case input read from the bundle" />
        {rows.length > 0 && observations.length > 0 ? (
          <>
            <PanTable>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>solvent</Table.Th><Table.Th>δd</Table.Th><Table.Th>δp</Table.Th><Table.Th>δh</Table.Th>
                  <Table.Th>Ra</Table.Th><Table.Th>RED</Table.Th><Table.Th>position</Table.Th>
                  <Table.Th>observed rating</Table.Th><Table.Th>agreement</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((r) => {
                  const o = byName.get(r.label);
                  return (
                    <Table.Tr key={r.point}>
                      <Table.Td>{r.label}</Table.Td>
                      <Table.Td>{fmt(r.dD)}</Table.Td><Table.Td>{fmt(r.dP)}</Table.Td><Table.Td>{fmt(r.dH)}</Table.Td>
                      <Table.Td>{fmt(r.Ra, 3)}</Table.Td><Table.Td>{fmt(r.RED, 3)}</Table.Td>
                      <Table.Td>{r.RED < 1 ? "inside" : "outside"}</Table.Td>
                      <Table.Td>{o ? `${o.rating}, ${o.ratingMeaning}` : "not rated"}</Table.Td>
                      <Table.Td>{o ? (agreesWithSphere(r.RED, o.rating) ? "agrees" : "differs") : "—"}</Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </PanTable>
            <Text size="sm" data-example-observed="">
              {agree.length} of {matched.length} pure solvents agree with the sphere.  The solvents that differ:
              {" "}{matched.filter((r) => !agreesWithSphere(r.RED, byName.get(r.label)!.rating))
                .map((r) => `${r.label} (RED ${fmt(r.RED, 3)}, rating ${byName.get(r.label)!.rating})`).join("; ") || "none"}.
              Observations: {observations[0]?.source ?? "\u2014"}.
            </Text>
          </>
        ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
      </Example>
    );
  })();

  // ---- the chapter ------------------------------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SOLVENT_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "parameters", title: SOLVENT_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(exHildebrand)] },
    section("distance", 2, bench(exDistance)),
    section("mixture", 3, bench(exMixture)),
    section("basis", 4, bench(exBasis)),
    section("teas", 5, bench(teasBench)),
    section("phase", 6, bench(exPhase)),
    section("observed", 7, bench(exObserved)),
    section("affinity", 8),
  ];
  const doc: LessonDoc = {
    form: "handbook",
    title: "Choosing a solvent, or a solvent mixture",
    question: SM_OPENING,
    openingNumber,
    steps: SOLVENT_STEPS, quiz: SOLVENT_QUIZ, limits: SOLVENT_LIMITS,
    blocks,
  };
  return <LessonDocument tool="solvent-mixture" doc={doc} />;
}

export default SolventMixtureTool;
