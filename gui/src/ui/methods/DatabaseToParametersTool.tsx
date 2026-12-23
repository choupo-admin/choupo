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
  DatabaseToParametersTool -- the chapter "Binary parameters from measured
  data" (a handbook chapter, docs/design/c535-handbook-chapter.md; the page
  of DEV.md 4c C332 item 3, C334).

  THE READER'S TASK, in one sentence: a measured data file for a pair is in
  hand; which NRTL parameters does it give, by which relations, and how far
  are they supported?  The chapter opens on the regression itself: the
  example file's block is regressed by the engine at once (choupoProps
  `fitParameters`, run in the browser on a case written by
  databaseToParametersFit.ts, with the curation pipeline's own rule), and a
  file loaded from disk replaces it.  Then one section per quantity or
  method, with the worked examples computed on the block in hand.

  The reader is gui/src/case/thermomlReader.ts (held to the Python
  extractor); the regression and every bubble point are the engine's.  The
  page computes the largest residual, the grade and the cap from the engine's
  parity table, and in Example 1 the quotient b/T and exp(-alpha tau); each
  is marked `page`.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Button, Group, Loader, Select, Stack, Table, Text, Title,
} from "@mantine/core";

import EXAMPLE_XML from "../../../../tutorials/props/curation/fixtures/thermoml/binary-bubble-fixture.xml?raw";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { CATALOGUE, rawRecordFor } from "../../case/catalogue.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import {
  interiorIndices, isReaderError, isRefusal, readThermoML, ThermoMLRefusal,
  type BubblePRecord, type BubbleTRecord, type ThermoMLCompound, type ThermoMLFile,
} from "../../case/thermomlReader.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  CASE_NAME, FIT_RULE, capOf, gradeOf, kindOf, maxErrorOf, outliersOf, pairFitCaseFiles,
  pipelineIssues, readParity, temperaturesOf, type FitKind, type Grade, type PairFitInput,
  type ParityRow,
} from "./databaseToParametersFit.js";
import {
  CATALOGUE_COMMIT, CATALOGUE_DATE, COUNTS, DP_LIMITS, DP_OPENING, DP_QUIZ, DP_STEPS, EXAMPLE_RECORD, MAP, RECORD_LINES,
} from "./databaseToParametersLesson.js";
import { OriginMark } from "./origin.js";
import { setActiveMethodTool, type MethodToolId } from "./registry.js";
import { niceTicks } from "./axisTicks.js";

/** The name of the example file, said wherever the example is used. */
export const EXAMPLE_NAME = "binary-bubble-fixture.xml (synthetic, invented numbers)";

const BORDER = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-text)";
const DIM = "var(--mantine-color-dimmed)";

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

// ---- formulas: a FILTER for the join, never the join -----------------------

/** Element counts of a molecular formula (Hill or otherwise). */
export function formulaCounts(f: string): Map<string, number> | null {
  const s = f.replace(/\s+/g, "");
  if (!/^([A-Z][a-z]?\d*)+$/.test(s)) return null;
  const m = new Map<string, number>();
  for (const [, el, n] of s.matchAll(/([A-Z][a-z]?)(\d*)/g))
    m.set(el!, (m.get(el!) ?? 0) + (n ? Number(n) : 1));
  return m;
}
export function sameFormula(a: string, b: string): boolean {
  const x = formulaCounts(a), y = formulaCounts(b);
  if (!x || !y || x.size !== y.size) return false;
  for (const [k, v] of x) if (y.get(k) !== v) return false;
  return true;
}

/** Catalogue components offered for one archive compound: the
 *  volatile ones, those with the archive's formula first.  The formula
 *  narrows the list; it does not identify (isomers share it). */
export function candidatesFor(c: ThermoMLCompound): { value: string; label: string; match: boolean }[] {
  return CATALOGUE.filter((m) => m.vleAble)
    .map((m) => ({ value: m.name, label: `${m.name} (${m.formula || "no formula"})`,
      match: !!c.formula && sameFormula(m.formula, c.formula) }))
    .sort((a, b) => Number(b.match) - Number(a.match) || a.value.localeCompare(b.value));
}

const casOf = (name: string): string =>
  /\bCAS\s+([0-9]+-[0-9]+-[0-9])\s*;/.exec(rawRecordFor(name) ?? "")?.[1] ?? "not declared";

// ---- the block table ---------------------------------------------------------

type Usable = { index: number; rec: BubbleTRecord | BubblePRecord };

/** One row per block: what it is, and why it is or is not fitted. */
export function blockRows(file: ThermoMLFile): {
  index: number; what: string; points: number | null; condition: string;
  status: "usable" | "setAside" | "refused"; why: string; usable: Usable | null;
}[] {
  return file.blocks.map((b) => {
    const pick = !isRefusal(b.bubbleT) && !isReaderError(b.bubbleT) ? b.bubbleT
      : !isRefusal(b.bubbleP) && !isReaderError(b.bubbleP) ? b.bubbleP : null;
    if (!pick) {
      //  Name the refusal of the geometry the block's property suggests.
      const isP = b.properties.some((p) => p.toLowerCase().startsWith("vapor or sublimation pressure"));
      const o = isP ? b.bubbleP : b.bubbleT;
      const why = isRefusal(o) ? o.refused : isReaderError(o) ? o.error : "";
      return { index: b.index, what: b.properties.join("; ") || "no property", points: null,
        condition: "", status: "refused", why, usable: null };
    }
    const rec = pick as BubbleTRecord | BubblePRecord;
    const condition = rec.kind === "bubbleT"
      ? (rec.isobars ? `${rec.isobars.length} isobars` : `P = ${rec.PkPa} kPa`)
      : (rec.isotherms ? `${rec.isotherms.length} isotherms` : `T = ${rec.TK} K`);
    const issues = pipelineIssues(rec);
    return {
      index: b.index,
      what: `${rec.kind === "bubbleT" ? "bubble T" : "bubble P"}: ${rec.system[0]} + ${rec.system[1]}`,
      points: rec.points.length, condition,
      status: issues.length ? "setAside" : "usable",
      why: issues.length ? `the pipeline would set it aside: ${issues.join("; ")}` : "the pipeline would fit it",
      usable: { index: b.index, rec },
    };
  });
}

function BlockTable({ file, chosen, onChoose }: {
  file: ThermoMLFile; chosen: number | null; onChoose: (u: Usable) => void;
}): JSX.Element {
  const rows = blockRows(file);
  return (
    <PanTable>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>block</Table.Th><Table.Th>property and system</Table.Th><Table.Th>points</Table.Th>
          <Table.Th>held variable</Table.Th><Table.Th>admission</Table.Th><Table.Th />
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((r) => (
          <Table.Tr key={r.index} data-block-row={r.index} data-block-status={r.status}>
            <Table.Td>{r.index}</Table.Td>
            <Table.Td>{r.what}</Table.Td>
            <Table.Td>{r.points ?? "—"}</Table.Td>
            <Table.Td>{r.condition || "—"}</Table.Td>
            <Table.Td>
              <Badge size="xs" variant="light"
                color={r.status === "usable" ? "teal" : r.status === "setAside" ? "yellow" : "gray"}>
                {r.status === "usable" ? "admissible" : r.status === "setAside" ? "set aside" : "rejected"}
              </Badge>
              <Text size="xs" c="dimmed" style={{ whiteSpace: "pre-wrap" }}>{r.why}</Text>
            </Table.Td>
            <Table.Td>
              {r.usable && (
                <Button size="compact-xs" variant={chosen === r.index ? "filled" : "light"}
                  onClick={() => onChoose(r.usable!)}>
                  {chosen === r.index ? "selected" : "select"}
                </Button>
              )}
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </PanTable>
  );
}

// ---- the parity figure (SVG, no plotting library) ---------------------------

export function ParityFigure({ kept, dropped, kind }: {
  kept: readonly ParityRow[]; dropped: readonly ParityRow[]; kind: FitKind;
}): JSX.Element {
  const W = 420, H = 380, L = 64, R = 16, T = 16, B = 52;
  const scale = kind === "T_bubble" ? 1 : 1e-3;     // K, or kPa from Pa
  const unit = kind === "T_bubble" ? "K" : "kPa";
  const all = [...kept, ...dropped].flatMap((r) => [r.measured * scale, r.model * scale])
    .filter(Number.isFinite);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const pad = 0.05 * (hi - lo); lo -= pad; hi += pad;
  const sx = (v: number) => L + (v - lo) / (hi - lo) * (W - L - R);
  const sy = (v: number) => H - B - (v - lo) / (hi - lo) * (H - T - B);
  const ticks = niceTicks(lo, hi);
  const name = kind === "T_bubble" ? "T" : "P";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 560, display: "block" }}
      role="img" aria-label={`Parity: the model's ${name} against the measured ${name}`} data-parity-figure="">
      <line x1={sx(lo)} y1={sy(lo)} x2={sx(hi)} y2={sy(hi)} stroke={DIM} strokeDasharray="4 3" />
      <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={INK} />
      <line x1={L} y1={T} x2={L} y2={H - B} stroke={INK} />
      {ticks.map((t, k) => (
        <g key={k}>
          <text x={sx(t)} y={H - B + 16} fontSize={11} textAnchor="middle" fill={INK}>{t.toFixed(1)}</text>
          <text x={L - 6} y={sy(t) + 4} fontSize={11} textAnchor="end" fill={INK}>{t.toFixed(1)}</text>
        </g>
      ))}
      <text x={(L + W - R) / 2} y={H - 10} fontSize={12} textAnchor="middle" fill={INK}>
        measured {name} [{unit}]
      </text>
      <text x={16} y={(T + H - B) / 2} fontSize={12} textAnchor="middle" fill={INK}
        transform={`rotate(-90 16 ${(T + H - B) / 2})`}>model {name} [{unit}]</text>
      {kept.filter((r) => Number.isFinite(r.model)).map((r, k) => (
        <circle key={`k${k}`} cx={sx(r.measured * scale)} cy={sy(r.model * scale)} r={4}
          fill="var(--mantine-color-blue-6)" data-parity-point="kept" />
      ))}
      {dropped.filter((r) => Number.isFinite(r.model)).map((r, k) => {
        const x = sx(r.measured * scale), y = sy(r.model * scale);
        return (
          <g key={`d${k}`} data-parity-point="discarded" stroke="var(--mantine-color-red-6)" strokeWidth={2}>
            <line x1={x - 5} y1={y - 5} x2={x + 5} y2={y + 5} />
            <line x1={x - 5} y1={y + 5} x2={x + 5} y2={y - 5} />
          </g>
        );
      })}
      <text x={L + 8} y={T + 12} fontSize={11} textAnchor="start" fill={INK}>
        ● kept   ✕ discarded after stage 1   - - model = measured
      </text>
    </svg>
  );
}

// ---- the fit ----------------------------------------------------------------

export interface FitOutcome {
  kind: FitKind;
  b12: number | null;
  b21: number | null;
  /** The least-squares answer the minimax stage started from (run B's own record). */
  bLS: [number | null, number | null];
  /** The largest scaled residual before and after the minimax stage, as the engine publishes it. */
  scaled: [number, number] | null;
  kept: ParityRow[];
  dropped: ParityRow[];
  discardRows: number[];
  whole: boolean;
  /** Stage A: the number of points and the largest residual over them (K, or %). */
  nA: number;
  maxErrA: number;
  maxErr: number;
  nTemperatures: number;
  grade: Grade;
  capped: { grade: Grade; caps: string[] };
}

/** Everything the result panel and the examples draw, from the engine's two runs. */
export function fitOutcome(
  kind: FitKind, csvA: string, csvB: string, diag: { [k: string]: number } | undefined,
  nTemperatures: number,
): FitOutcome {
  const rowsA = readParity(csvA, kind);
  const out = outliersOf(rowsA, kind);
  const kept = readParity(csvB, kind);
  const dropped = out.rows.map((r) => rowsA[r - 1]!).filter(Boolean);
  const maxErr = maxErrorOf(kept, kind);
  const grade = gradeOf(maxErr, kind);
  const num = (k: string): number | null => (typeof diag?.[k] === "number" ? diag[k]! : null);
  const s0 = num("minimax_max_scaled_start"), s1 = num("minimax_max_scaled_final");
  return {
    kind,
    b12: num("fit.0.value"), b21: num("fit.1.value"),
    bLS: [num("fit.0.value_leastSquares"), num("fit.1.value_leastSquares")],
    scaled: s0 !== null && s1 !== null ? [s0, s1] : null,
    kept, dropped, discardRows: out.rows, whole: out.whole,
    nA: rowsA.length, maxErrA: maxErrorOf(rowsA, kind),
    maxErr, nTemperatures, grade,
    capped: capOf(grade, nTemperatures, 1),
  };
}

const csvNamed = (files: { [k: string]: string } | undefined, name: string): string =>
  Object.entries(files ?? {}).find(([k]) => k === name || k.endsWith(`/${name}`))?.[1] ?? "";

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");

export function FitResult({ o, names }: { o: FitOutcome; names: [string, string] }): JSX.Element {
  const unit = o.kind === "T_bubble" ? "K" : "%";
  return (
    <Box data-fit-result="">
      <OriginMark of={["engine", "page"]}
        note="b and every model value are the engine's property program, run in the browser; the largest residual, the grade and the cap are computed on this page from the engine's parity table" />
      <Group align="flex-start" gap="lg" mt={6} wrap="wrap">
        <Box style={{ flex: "1 1 320px" }}>
          <ParityFigure kept={o.kept} dropped={o.dropped} kind={o.kind} />
        </Box>
        <Box style={{ flex: "1 1 260px" }}>
          <Text size="sm"><b>b</b><sub>{names[0]}–{names[1]}</sub> = {o.b12?.toFixed(1) ?? "—"} K</Text>
          <Text size="sm"><b>b</b><sub>{names[1]}–{names[0]}</sub> = {o.b21?.toFixed(1) ?? "—"} K</Text>
          <Text size="sm" mt={6}>
            Largest residual over the {o.kept.length} kept points:{" "}
            <b>{Number.isFinite(o.maxErr) ? o.maxErr.toFixed(3) : "bubble point failed"} {unit}</b>
          </Text>
          <Text size="sm">Discarded after stage 1: {o.discardRows.length
            ? `${o.whole ? "the whole block" : `rows ${o.discardRows.join(", ")}`}` : "none"}</Text>
          <Text size="sm" mt={6}>In-sample grade: <b data-grade={o.grade}>{o.grade}</b></Text>
          <Text size="sm">
            Grade carried by a catalogue record: <b data-capped={o.capped.grade}>{o.capped.grade}</b>
            {o.capped.caps.length > 0 && <> (cap: {o.capped.caps.join(", ")})</>}
          </Text>
          <Text size="xs" c="dimmed" mt={6}>
            Limits {o.kind === "T_bubble" ? FIT_RULE.gradeK.join(" / ") + " K" : FIT_RULE.gradePct.join(" / ") + " %"}{" "}
            for clean / warning / severe.  The second start and the liquid-phase stability check are the
            pipeline's and are outside this run.
          </Text>
        </Box>
      </Group>
    </Box>
  );
}

// ---- the page ---------------------------------------------------------------

/** The catalogue components of the example file's two compounds, keyed by
 *  the file's own common names.  Declared by the page for its own file; a
 *  loaded file is joined by the reader. */
export const EXAMPLE_JOIN: Readonly<Record<string, string>> = { ethanol: "ethanol", water: "water" };

type Source = { text: string; name: string; example: boolean };
type Names = [string | null, string | null];

/** The block and the join the page opens on: the example file's first block
 *  the pipeline would fit, its compounds joined by EXAMPLE_JOIN. */
export function exampleStart(): { chosen: Usable | null; names: Names } {
  try {
    const file = readThermoML(EXAMPLE_XML);
    const rows = blockRows(file);
    const u = (rows.find((r) => r.status === "usable") ?? rows.find((r) => r.usable))?.usable ?? null;
    if (!u) return { chosen: null, names: [null, null] };
    const nameOf = (org: string): string | null =>
      EXAMPLE_JOIN[file.compounds.find((c) => c.orgNum === org)?.name ?? ""] ?? null;
    return { chosen: u, names: [nameOf(u.rec.members[0]!), nameOf(u.rec.members[1]!)] };
  } catch {
    return { chosen: null, names: [null, null] };
  }
}

const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const PENDING = "The example is evaluated when the regression of the block has run.";

export function DatabaseToParametersTool(): JSX.Element {
  const [src, setSrc] = useState<Source>({ text: EXAMPLE_XML, name: EXAMPLE_NAME, example: true });
  const [start] = useState(exampleStart);
  const [chosen, setChosen] = useState<Usable | null>(start.chosen);
  const [names, setNames] = useState<Names>(start.names);

  const parsed = useMemo((): { file: ThermoMLFile | null; err: string | null } => {
    try { return { file: readThermoML(src.text), err: null }; }
    catch (e) {
      return { file: null, err: e instanceof ThermoMLRefusal ? e.message : String(e) };
    }
  }, [src]);
  const file = parsed.file;

  const compoundOf = (org: string): ThermoMLCompound | undefined =>
    file?.compounds.find((c) => c.orgNum === org);

  const input = useMemo((): PairFitInput | null => {
    if (!chosen || !file || !names[0] || !names[1] || names[0] === names[1]) return null;
    return {
      rec: chosen.rec, names: [names[0], names[1]], keep: interiorIndices(chosen.rec.points),
      citation: { file: src.name, block: chosen.index, doi: file.doi,
        text: `${file.authors.slice(0, 6).map((a) => a.split("[")[0]!.trim()).join("; ")} (${file.year}). ${file.title}. ${file.journal}` },
      source: src.example ? "synthetic" : "measured",
    };
  }, [chosen, file, names, src]);

  //  The regression runs as soon as the block and the two components are fixed.
  const key = input ? `${src.name}\u0000${chosen?.index}\u0000${names.join("|")}` : "";
  const runA = useCaseFilesRun(input
    ? () => filesToCaseFiles(CASE_NAME, pairFitCaseFiles(input, "leastSquares", [])) : null,
    `A\u0000${key}`, "choupoProps");
  const kind = input ? kindOf(input.rec) : "T_bubble";
  const csvA = csvNamed(runA.result?.csvFiles, "parity.csv");
  const discards = useMemo(() => (csvA ? outliersOf(readParity(csvA, kind), kind).rows : null),
    [csvA, kind]);
  const runB = useCaseFilesRun(input && discards
    ? () => filesToCaseFiles(CASE_NAME, pairFitCaseFiles(input, "twoStage", discards)) : null,
    `B\u0000${key}\u0000${discards?.join(",")}`, "choupoProps");
  const csvB = csvNamed(runB.result?.csvFiles, "parity.csv");
  const outcome = useMemo(() => {
    if (!input || !csvA || !csvB) return null;
    const diag = runB.result?.operationResults?.[0]?.diagnostics;
    return fitOutcome(kind, csvA, csvB, diag, temperaturesOf(input.rec, input.keep));
  }, [input, csvA, csvB, kind, runB.result]);
  const busy = runA.busy || runB.busy;
  const pair: [string, string] | null = names[0] && names[1] ? [names[0], names[1]] : null;

  const load = (text: string, name: string, example: boolean) => {
    setSrc({ text, name, example });
    if (example) { const s = exampleStart(); setChosen(s.chosen); setNames(s.names); }
    else { setChosen(null); setNames([null, null]); }
  };
  const choose = (u: Usable) => { setChosen(u); setNames([null, null]); };

  const unit = kind === "T_bubble" ? "K" : "%";
  const resid = (r: ParityRow): number => (kind === "T_bubble" ? r.residual : 100 * r.residual);

  // ---- the figure and its controls: first on the page ------------------------
  const fitBench = (
    <Stack gap="xs" data-card="pair-regression">
      <Text size="xs" c="dimmed">
        Parity of one block: measured bubble {kind === "T_bubble" ? "temperature, K" : "pressure, kPa"}, against the
        model's at the regressed b (K).  Selecting another block, file or component re-runs the engine.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <Stack gap={8} data-loader="">
          <Group gap="sm" wrap="wrap">
            <Button size="xs" variant={src.example ? "filled" : "light"}
              onClick={() => load(EXAMPLE_XML, EXAMPLE_NAME, true)}>
              Example file
            </Button>
            <Button component="label" size="xs" variant={src.example ? "light" : "filled"}>
              Load a ThermoML file
              <input type="file" accept=".xml,application/xml,text/xml" hidden
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  if (f) void f.text().then((t) => load(t, f.name, false));
                }} />
            </Button>
          </Group>
          {parsed.err && <Alert color="red" variant="light" title="File rejected by the reader">{parsed.err}</Alert>}
          {file && (
            <Text size="xs">
              <b>{src.name}</b>{src.example && ": every value in it is invented"}.  {file.title || "Untitled"}
              {file.doi && <> · doi {file.doi}</>} · {file.blocks.length} block(s)
              {chosen && <> · block {chosen.index} selected</>}
            </Text>
          )}
          {file && chosen && (
            <Stack gap={6} data-join="">
              {chosen.rec.members.map((org, k) => {
                const c = compoundOf(org);
                return (
                  <Box key={org}>
                    <Text size="xs" c="dimmed">
                      {k === 0 ? "x is the mole fraction of" : "second compound"}: {c?.name || "?"} · {c?.formula || "formula absent"}
                      {" "}· InChIKey {c?.inchikey || "absent from the file"}
                    </Text>
                    <Group gap="sm" align="center" wrap="wrap">
                      <Select size="xs" searchable placeholder="catalogue component"
                        aria-label={`catalogue component for ${c?.name || "compound"}`}
                        data={c ? candidatesFor(c) : []}
                        value={names[k]} onChange={(v) => {
                          const n: Names = [...names] as Names;
                          n[k] = v; setNames(n);
                        }} style={{ minWidth: 220 }} />
                      {names[k] && <Text size="xs" c="dimmed">CAS {casOf(names[k]!)}</Text>}
                    </Group>
                  </Box>
                );
              })}
              {names[0] && names[0] === names[1] && (
                <Text size="xs" c="red">The two compounds are assigned the same component.</Text>
              )}
            </Stack>
          )}
          {busy && (
            <Group gap={6}><Loader size="xs" />
              <Text size="xs" c="dimmed">{runA.busy ? "stage 1: least squares…" : "stage 2: largest residual…"}</Text>
            </Group>
          )}
        </Stack>
        <Box style={{ minWidth: 0 }} data-fit-panel="">
          {outcome && pair
            ? <FitResult o={outcome} names={pair} />
            : (
              <Text size="sm" c="dimmed">
                {!file ? "The figure is drawn from a file the reader accepts."
                  : !chosen ? "The figure is drawn for the block selected in the table."
                    : !input ? "The regression runs when each compound is assigned a distinct catalogue component."
                      : "The engine is computing the regression…"}
              </Text>
            )}
        </Box>
      </Box>
      {(runA.err || runB.err) && (
        <Alert color="red" variant="light" title="The engine stopped before the end of the run">
          {runA.err ?? runB.err}
        </Alert>
      )}
      {file && (
        <Box>
          <Title order={5}>Blocks of the file</Title>
          <OriginMark of="reference" note="read from the file by the rules of bin/choupo-thermoml" />
          <BlockTable file={file} chosen={chosen?.index ?? null} onChoose={choose} />
        </Box>
      )}
    </Stack>
  );

  // ---- Example 1: tau and G at the block's temperature -----------------------
  const Tref = !outcome || !chosen ? null
    : kind === "T_bubble"
      ? (outcome.kept.length ? outcome.kept.reduce((s, r) => s + r.measured, 0) / outcome.kept.length : null)
      : (chosen.rec.kind === "bubbleP" && chosen.rec.TK !== undefined ? chosen.rec.TK : null);
  const tau12 = outcome?.b12 != null && Tref ? outcome.b12 / Tref : null;
  const tau21 = outcome?.b21 != null && Tref ? outcome.b21 / Tref : null;
  const exampleTau = (
    <Example n={1} title="Interaction terms at the temperature of the block">
      <OriginMark of={["engine", "page"]}
        arithmetic={`τ = b/T with a = 0; G = exp(−${FIT_RULE.alpha.toFixed(2)} τ)`}
        note="b is the engine's regressed pair; T is the mean measured bubble temperature of the kept points, or the held temperature of an isotherm" />
      {outcome && pair && tau12 !== null && tau21 !== null && Tref ? (
        <Text size="sm" data-example-tau="">
          {pair[0]} (1) and {pair[1]} (2), T = {fx(Tref, 2)} K: τ₁₂ = {fx(outcome.b12, 1)} / {fx(Tref, 2)} = {fx(tau12, 4)},
          τ₂₁ = {fx(outcome.b21, 1)} / {fx(Tref, 2)} = {fx(tau21, 4)}; G₁₂ = exp(−{FIT_RULE.alpha.toFixed(2)} × {fx(tau12, 4)})
          = {fx(Math.exp(-FIT_RULE.alpha * tau12), 4)}, G₂₁ = {fx(Math.exp(-FIT_RULE.alpha * tau21), 4)}.  Both terms are
          dimensionless; a positive τ lowers the weighting factor below 1.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">
          {outcome ? "The example is evaluated for an isobar or for a block at one held temperature." : PENDING}
        </Text>
      )}
    </Example>
  );

  // ---- Example 2: the residual of one point ----------------------------------
  const worst = outcome && outcome.kept.length
    ? outcome.kept.reduce((a, r) => (Math.abs(r.residual) > Math.abs(a.residual) ? r : a)) : null;
  const sc = kind === "T_bubble" ? 1 : 1e-3;
  const exampleResidual = (
    <Example n={2} title="Largest residual of the block">
      <OriginMark of={["reference", "engine"]}
        note="the measured value is the file's; the model value and the residual are rows of the engine's parity table" />
      {outcome && pair && worst ? (
        <Text size="sm" data-example-residual="">
          At x = {fx(worst.x, 4)} mol/mol of {pair[0]} the file gives a bubble{" "}
          {kind === "T_bubble" ? "temperature" : "pressure"} of {fx(worst.measured * sc, 2)} {kind === "T_bubble" ? "K" : "kPa"}.
          With the regressed pair the engine solves the bubble-point relation at this composition and
          obtains {fx(worst.model * sc, 2)} {kind === "T_bubble" ? "K" : "kPa"}: r = {fx(worst.model * sc, 2)} − {fx(worst.measured * sc, 2)}
          {kind === "T_bubble" ? <> = {fx(worst.residual, 3)} K.</> : <>, a relative residual of {fx(100 * worst.residual, 2)} %.</>}
          {" "}This is the largest of the {outcome.kept.length} kept points in absolute value.
        </Text>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- Example 3: the blocks of the file -------------------------------------
  const rows = file ? blockRows(file) : [];
  const count = (s: "usable" | "setAside" | "refused"): number => rows.filter((r) => r.status === s).length;
  const nInterior = chosen ? interiorIndices(chosen.rec.points).length : 0;
  const exampleBlocks = (
    <Example n={3} title="Admission of the blocks of the file">
      <OriginMark of={["reference", "page"]}
        arithmetic="counts of the rows of the block table; interior points are those with 0 < x < 1"
        note="the blocks are read from the file; the admission rules are the pipeline's" />
      {file ? (
        <Text size="sm" data-example-blocks="">
          {src.name} holds {rows.length} block(s): {count("usable")} admissible, {count("setAside")} that the pipeline would
          set aside, {count("refused")} rejected by the reader.
          {chosen && (
            <> Block {chosen.index} has {chosen.rec.points.length} points, of which {nInterior} are interior and enter the
              regression; {chosen.rec.points.length - nInterior} pure-component endpoint(s) are set aside.  The minimum
              is {FIT_RULE.minInterior} interior points.</>
          )}
        </Text>
      ) : <Text size="sm" c="dimmed">The example is evaluated for a file the reader accepts.</Text>}
    </Example>
  );

  // ---- Example 4: the two stages ---------------------------------------------
  const exampleStages = (
    <Example n={4} title="Two-stage regression of the block">
      <OriginMark of={["engine", "page"]}
        arithmetic="largest |r| over the rows of each parity table; rows beyond the outlier limit"
        note="both runs are the engine's fitParameters operation; the parameters and the scaled residuals are its published results" />
      {outcome ? (
        <Text size="sm" data-example-stages="">
          Stage 1, least squares over the {outcome.nA} interior points from b = 0: largest residual{" "}
          {fx(outcome.maxErrA, 3)} {unit}.  Points beyond {kind === "T_bubble" ? `${FIT_RULE.outlierK} K` : `${FIT_RULE.outlierPct} %`}:{" "}
          {outcome.discardRows.length ? (outcome.whole ? "more than half, so the block is discarded whole" : `rows ${outcome.discardRows.join(", ")}`) : "none"}.
          {" "}Stage 2 on the {outcome.kept.length} kept points
          {outcome.bLS[0] !== null && outcome.bLS[1] !== null && (
            <> moves b₁₂ from {fx(outcome.bLS[0], 1)} to {fx(outcome.b12, 1)} K and b₂₁ from {fx(outcome.bLS[1], 1)} to {fx(outcome.b21, 1)} K
              {outcome.scaled && <>, and the largest scaled residual from {outcome.scaled[0].toPrecision(4)} to {outcome.scaled[1].toPrecision(4)}</>}
            </>
          )}; the largest residual of the reported pair is {fx(outcome.maxErr, 3)} {unit}.
        </Text>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- Example 5: grade and cap ----------------------------------------------
  const lims = kind === "T_bubble" ? FIT_RULE.gradeK : FIT_RULE.gradePct;
  const exampleGrade = (
    <Example n={5} title="Grade and cap of the block">
      <OriginMark of={["engine", "page"]}
        arithmetic={`e = max |r| over the kept points, compared with ${lims.join(" / ")} ${unit}; a clean grade is capped at warning with fewer than two temperatures or two laboratories`}
        note="the residuals are the engine's; the grade and the cap are the pipeline's rule, applied on this page" />
      {outcome ? (
        <Text size="sm" data-example-grade="">
          e = {fx(outcome.maxErr, 3)} {unit} against the limits {lims.join(" / ")} {unit}: in-sample
          grade <b>{outcome.grade}</b>.  The kept points span {outcome.nTemperatures} distinct stated
          temperature(s), and one file is one laboratory.  Grade carried by a record: <b>{outcome.capped.grade}</b>
          {outcome.capped.caps.length > 0 ? <> (cap: {outcome.capped.caps.join(", ")}).</> : "."}
          {worst && <> The residual that sets e is {fx(resid(worst), 3)} {unit}, at x = {fx(worst.x, 4)}.</>}
        </Text>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- the record and the catalogue ------------------------------------------
  const recordNode = (
    <Stack gap="md">
      <Box>
        <Title order={5}>Record of acetone and methanol, by line</Title>
        <OriginMark of="reference" note={`quoted from ${EXAMPLE_RECORD}; the number is the line`} />
        <PanTable>
          <Table.Thead>
            <Table.Tr><Table.Th>line</Table.Th><Table.Th>text of the record</Table.Th><Table.Th>meaning</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {RECORD_LINES.map((r) => (
              <Table.Tr key={r.line} data-record-line={r.line}>
                <Table.Td>{r.line}</Table.Td>
                <Table.Td><Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }}>{r.text}</Text></Table.Td>
                <Table.Td>{r.means}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      </Box>
      <Box data-counts="">
        <Title order={5}>Catalogue counts</Title>
        <OriginMark of="reference"
          note={`counted over data/standards/parameters/ at commit ${CATALOGUE_COMMIT} (${CATALOGUE_DATE}); the catalogue grows`} />
        <Text size="sm" mt={4} component="div">
          <ul style={{ marginTop: 4, paddingLeft: 20 }}>
            <li>{COUNTS.nrtl} NRTL pairs ({COUNTS.uniquac} UNIQUAC, {COUNTS.wilson} Wilson).</li>
            <li>{COUNTS.oneArticle} of the {COUNTS.nrtl} NRTL pairs cite one article.</li>
            <li>{COUNTS.heldOutNone} held out nothing: their grade is in-sample.</li>
            <li>{COUNTS.capped} carry a cap: a clean grade on one temperature or one laboratory.</li>
            <li>{COUNTS.severe} carried the grade severe at that commit; a severe pair is promoted and announced as severe, and only a rejected one is kept out.</li>
            <li>{COUNTS.reviewedByPerson} have been reviewed by a person.</li>
          </ul>
        </Text>
      </Box>
    </Stack>
  );

  const mapNode = (
    <Box data-map="">
      <OriginMark of="reference" note="the engine's residual kinds and the catalogue's records, named in the last column" />
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>measurement</Table.Th><Table.Th>constraint on the parameters</Table.Th><Table.Th>in the engine</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {MAP.map((m) => (
            <Table.Tr key={m.id} data-map-row={m.id}>
              <Table.Td>{m.measurement}</Table.Td>
              <Table.Td>{m.constrains}</Table.Td>
              <Table.Td>
                {m.where}
                {m.tool && (
                  <> · <Anchor component="button" type="button" size="xs"
                    onClick={() => setActiveMethodTool(m.tool as MethodToolId)}>{m.toolName}</Anchor></>
                )}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: DP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "regression", title: DP_STEPS[0]!.title, pieces: [bench(fitBench), { kind: "step", n: 1 }] },
    section("nrtl", 2, bench(exampleTau)),
    section("bubble-point", 3, bench(exampleResidual)),
    section("identification", 4),
    section("blocks", 5, bench(exampleBlocks)),
    section("laboratories", 6),
    section("objective", 7, bench(exampleStages)),
    section("grade", 8, bench(exampleGrade)),
    section("stability", 9),
    section("record", 10, bench(recordNode)),
    section("measurements", 11, bench(mapNode)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Binary parameters from measured data",
    question: DP_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {src.example ? "Example file" : src.name}{pair ? `, ${pair[0]} (1) and ${pair[1]} (2)` : ""}:
          b₁₂ = {fx(outcome?.b12, 1)} K, b₂₁ = {fx(outcome?.b21, 1)} K; largest residual {fx(outcome?.maxErr, 3)} {unit}{" "}
          over {outcome ? outcome.kept.length : "…"} points; grade {outcome?.grade ?? "…"}, carried as {outcome?.capped.grade ?? "…"}.
        </Text>
        <OriginMark of={["engine", "page"]}
          note="the parameters and the residuals are the engine's run in the browser; the grade is the page's arithmetic on them" />
      </Group>
    ),
    steps: DP_STEPS, quiz: DP_QUIZ, limits: DP_LIMITS,
    blocks,
  };
  return <LessonDocument tool="database-to-parameters" doc={doc} />;
}

export default DatabaseToParametersTool;
