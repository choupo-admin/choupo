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
  The worked examples of the chapter "Pinch analysis" (tool `pinch-composite`;
  C535, docs/design/c535-handbook-chapter.md).  Each stands in the section
  where its quantity is defined, is headed "Example n", and takes every number
  from the engine's run of the chapter's four-stream problem (the KPI row
  `pinch` and the files under reports/pinch/), passed in by
  PinchCompositeTool.tsx.

  What the page computes itself is arithmetic on those numbers, written out in
  the example and marked as the page's: a quotient |Q|/|dT|, a slope of the
  composite, a difference of two targets, and the account of a network with
  one exchanger across the pinch (case/pinchViolations.ts, pure and tested).
  Nothing a reader types is stored or scored.

  (The page used to be drawn in three "moments" with a prediction asked before
  each run, DEV.md 4c C305; the comparisons those predictions were built
  around are the examples on the approach, on the class of the problem and on
  a network entered by the reader.)
\*---------------------------------------------------------------------------*/

import { useState, type ReactNode } from "react";
import { Box, Group, NumberInput, Stack, Table, Text, Title } from "@mantine/core";

import type { PinchUnits } from "../../case/pinchUnits.js";
import {
  accountNetwork, crossingWitness, processStreams, type NetworkAccount,
  type PinchFrame,
} from "../../case/pinchViolations.js";
import type { ProblemRow, StreamRow } from "../../case/pinch.js";
import { SortTh, useSortable } from "../SortableTable.js";
import { OriginMark, type EngineRun } from "./origin.js";

const BORDER = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;

/** The numbers of the worked examples, in the order the chapter meets them. */
export const EXAMPLES = {
  streamCp: 1, compositeSlope: 2, approach: 3, cascade: 4, targets: 5,
  problemClass: 6, crossPinch: 7, readerNetwork: 8, grandComposite: 9,
} as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
export function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The origin of an example's numbers: the engine's run at the controls, and the page's arithmetic on it. */
function Marks({ run, arithmetic, note }: { run: EngineRun; arithmetic?: string; note?: string }): JSX.Element {
  return (
    <>
      <OriginMark of={["engine", "assumption"]} run={run} set={["the controls of the figure"]} />
      {arithmetic && <OriginMark of="page" arithmetic={arithmetic} note={note} />}
    </>
  );
}

const WAITING = "The numbers appear when the engine has answered.";

/** A two-or-three column table of an example's rows. */
function Rows({ head, rows }: { head: readonly string[]; rows: readonly (readonly string[])[] }): JSX.Element {
  return (
    <Table withTableBorder fz="xs" data-example-rows="">
      <Table.Thead>
        <Table.Tr>{head.map((h, i) => <Table.Th key={i}>{h}</Table.Th>)}</Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((r) => (
          <Table.Tr key={r[0]}>{r.map((c, i) => <Table.Td key={i}>{c}</Table.Td>)}</Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

const numOrNull = (v: string | number): number | null =>
  (typeof v === "number" && Number.isFinite(v)) ? v
    : (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

type Direction = "rise" | "fall" | "stay";

/** The direction a change reads as, with a tolerance of half a unit of the
 *  printed precision (0.5 % of the larger value, at least 1e-6). */
export function directionOf(before: number, after: number): Direction {
  const tol = Math.max(1e-6, 0.005 * Math.max(Math.abs(before), Math.abs(after)));
  return after > before + tol ? "rise" : after < before - tol ? "fall" : "stay";
}

const DIRECTION_WORD: Readonly<Record<Direction, string>> = { rise: "rises", fall: "falls", stay: "is unchanged" };

// ---- Example: CP of one stream from the engine's population -----------------

/** The first process segment that is not a latent slice (|dT| of at least 1 K). */
export function sensibleSegment(rows: readonly StreamRow[]): StreamRow | null {
  return rows.find((r) => r.role !== "utility" && Math.abs(r.Tout - r.Tin) >= 1) ?? null;
}

export function StreamCpExample({ rows, u, run }: {
  rows: readonly StreamRow[]; u: PinchUnits; run: EngineRun;
}): JSX.Element {
  const r = sensibleSegment(rows);
  return (
    <Example n={EXAMPLES.streamCp} title="Heat-capacity flow rate of one stream from its duty">
      <Marks run={run} arithmetic="CP = |Q| / |T_out − T_in|"
        note="the quotient is formed by the page on the engine's Q, T_in and T_out, beside the engine's own CP" />
      {!r ? <Text size="sm" c="dimmed">{WAITING}</Text> : (
        <Text size="sm" data-example-cp="">
          The engine extracted the segment {r.unit} ({r.side}) between {u.T(r.Tin, 2)} and{" "}
          {u.T(r.Tout, 2)} {u.tLabel} with |Q| = {u.Q(Math.abs(r.Q_kW), 1)} {u.qLabel}.  Its heat-capacity
          flow rate is |Q| / |T_out − T_in| = {u.CP(Math.abs(r.Q_kW) / Math.abs(r.Tout - r.Tin), 3)}{" "}
          {u.cpLabel}; the engine publishes {u.CP(r.CP, 3)} {u.cpLabel} in the table above.  The segment is{" "}
          {r.Tout < r.Tin ? "cooled, so it is a hot stream" : "heated, so it is a cold stream"}.
        </Text>
      )}
    </Example>
  );
}

// ---- Example: slope of the hot composite in its top interval -----------------

/** The top interval of a composite (ascending T): its slope dH/dT and the sum
 *  of the CP of the population's segments whose range holds its midpoint. */
export function topIntervalOf(
  curve: readonly { T_K: number; H_kW: number }[], rows: readonly StreamRow[], side: "hot" | "cold",
): { Tlo: number; Thi: number; dH: number; slope: number; sumCP: number; units: string[] } | null {
  if (curve.length < 2) return null;
  const a = curve[curve.length - 2]!, b = curve[curve.length - 1]!;
  if (!(b.T_K > a.T_K)) return null;
  const mid = 0.5 * (a.T_K + b.T_K);
  const present = rows.filter((r) => r.role !== "utility" && r.side === side
    && Math.min(r.Tin, r.Tout) <= mid && mid <= Math.max(r.Tin, r.Tout));
  return { Tlo: a.T_K, Thi: b.T_K, dH: b.H_kW - a.H_kW, slope: (b.H_kW - a.H_kW) / (b.T_K - a.T_K),
    sumCP: present.reduce((s, r) => s + r.CP, 0), units: present.map((r) => r.unit) };
}

export function CompositeSlopeExample({ hot, rows, u, run }: {
  hot: readonly { T_K: number; H_kW: number }[] | undefined; rows: readonly StreamRow[];
  u: PinchUnits; run: EngineRun;
}): JSX.Element {
  const t = hot ? topIntervalOf(hot, rows, "hot") : null;
  return (
    <Example n={EXAMPLES.compositeSlope} title="Top interval of the hot composite curve">
      <Marks run={run} arithmetic="ΔH/ΔT between the two highest vertices;  ΣCP of the hot segments present"
        note="the slope and the sum are the page's arithmetic on the engine's composite points and stream table" />
      {!t || !hot ? <Text size="sm" c="dimmed">{WAITING}</Text> : (
        <Text size="sm" data-example-composite="">
          The engine&apos;s hot composite curve has {hot.length} vertices.  Between its two highest,{" "}
          {u.T(t.Tlo, 2)} and {u.T(t.Thi, 2)} {u.tLabel}, H rises by {u.Q(t.dH, 1)} {u.qLabel}, so
          ΔH/ΔT = {u.CP(t.slope, 3)} {u.cpLabel}.  The hot segments present in that interval
          are {t.units.length > 0 ? t.units.join(", ") : "none"}, and the sum of their CP in the stream
          table is {u.CP(t.sumCP, 3)} {u.cpLabel}.
        </Text>
      )}
    </Example>
  );
}

// ---- Example: the targets at two approaches ----------------------------------

type Kpis = { [k: string]: number };

export function ApproachExample({ live, busy, err, at20, at10, u, run }: {
  live: boolean; busy: boolean; err: string | null; at20?: Kpis; at10?: Kpis; u: PinchUnits; run: EngineRun;
}): JSX.Element {
  const QH20 = at20?.["Q_H_min_kW"], QH10 = at10?.["Q_H_min_kW"];
  const QC20 = at20?.["Q_C_min_kW"], QC10 = at10?.["Q_C_min_kW"];
  const done = QH20 !== undefined && QH10 !== undefined && QC20 !== undefined && QC10 !== undefined;
  const g = done ? u.group([QH20!, QH10!, QC20!, QC10!, Math.abs(QH10! - QH20!), Math.abs(QC10! - QC20!)]) : null;
  const pinchOf = (k?: Kpis) => (k?.["T_pinch_K"] !== undefined && k?.["pinch_exists"]
    ? `${u.T(k["T_pinch_K"]!)} ${u.tLabel}` : "no interior pinch");
  return (
    <Example n={EXAMPLES.approach} title="Targets at an approach of 20 K and of 10 K">
      <Marks run={run} arithmetic="change = value at 10 K − value at 20 K;  Q_H,min − Q_C,min at each approach"
        note="two engine runs on the streams as set in the controls, with ΔT_min written as 20 K and as 10 K; the differences are the page's" />
      {!live && <Text size="sm" c="dimmed" data-example-needs-classroom="">
        This example is worked on the four-stream problem of the chapter: it is drawn with the source Chapter case selected in the controls of the figure.</Text>}
      {live && busy && <Text size="sm" c="dimmed">The engine is running both cases.</Text>}
      {live && err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      {live && !busy && !done && !err && <Text size="sm" c="dimmed">{WAITING}</Text>}
      {live && done && g && (
        <>
          <Rows head={["", "ΔT_min = 20 K", "ΔT_min = 10 K", "change"]} rows={[
            [`Q_H,min (${u.qLabel})`, g(QH20!), g(QH10!),
              `${DIRECTION_WORD[directionOf(QH20!, QH10!)]} by ${g(Math.abs(QH10! - QH20!))}`],
            [`Q_C,min (${u.qLabel})`, g(QC20!), g(QC10!),
              `${DIRECTION_WORD[directionOf(QC20!, QC10!)]} by ${g(Math.abs(QC10! - QC20!))}`],
            [`Q_H,min − Q_C,min (${u.qLabel})`, g(QH20! - QC20!), g(QH10! - QC10!), "fixed by the streams"],
            ["pinch, T*", pinchOf(at20), pinchOf(at10), ""],
          ]} />
          <Text size="sm">
            Both targets change by the same amount and their difference is the same at the two approaches,
            as the enthalpy balance requires.  The area that the smaller approach costs is not evaluated.
          </Text>
        </>
      )}
    </Example>
  );
}

// ---- Example: one row of the problem table, and the targets from the cascade --

/** The row at which the uncorrected cascade is lowest (the first, on a tie). */
export function lowestCascadeRow(rows: readonly ProblemRow[]): ProblemRow | null {
  let best: ProblemRow | null = null;
  for (const r of rows) if (best === null || r.casOut < best.casOut) best = r;
  return best;
}

export function CascadeExample({ rows, u, run }: { rows: readonly ProblemRow[]; u: PinchUnits; run: EngineRun }): JSX.Element {
  const r = lowestCascadeRow(rows);
  const last = rows[rows.length - 1];
  return (
    <Example n={EXAMPLES.cascade} title="One interval of the problem table, and the targets read from the cascade">
      <Marks run={run} arithmetic="ΔH_k = (ΣCP_hot − ΣCP_cold)(T*_k − T*_k+1);  Q_H,min = −min(0, min R_k);  Q_C,min = R'_N"
        note="the product is formed by the page on the engine's row; the cascade columns are the engine's" />
      {!r || !last ? <Text size="sm" c="dimmed">{WAITING}</Text> : (() => {
        const dT = r.Thi - r.Tlo;
        const g = u.group([r.dH, r.casOut, last.corOut, Math.max(0, -r.casOut)]);
        return (
          <Text size="sm" data-example-cascade="">
            Interval {r.interval} of the engine&apos;s table lies between T* = {u.T(r.Thi, 2)} and{" "}
            {u.T(r.Tlo, 2)} {u.tLabel}, with ΣCP_hot = {u.CP(r.cpHot, 3)} and ΣCP_cold = {u.CP(r.cpCold, 3)}{" "}
            {u.cpLabel}: ({u.CP(r.cpHot, 3)} − {u.CP(r.cpCold, 3)}) × {u.dT(dT)} ={" "}
            {u.Q((r.cpHot - r.cpCold) * dT, 1)} {u.qLabel}; the engine&apos;s ΔH for the row is {g(r.dH)}{" "}
            {u.qLabel}.  {r.casOut < 0
              ? `The uncorrected cascade is lowest after this interval, at ${g(r.casOut)} ${u.qLabel}, so Q_H,min = ${g(-r.casOut)} ${u.qLabel}.`
              : `The uncorrected cascade is lowest after this interval, at ${g(r.casOut)} ${u.qLabel}, and is nowhere negative, so Q_H,min = ${g(0)} ${u.qLabel}.`}
            {"  "}With that heat supplied at the top, the
            corrected cascade leaves the last interval with Q_C,min = {g(last.corOut)} {u.qLabel}.
          </Text>
        );
      })()}
    </Example>
  );
}

// ---- Example: the targets, the recovery and the duties in use -----------------

export function TargetsExample({ kpis, u, run }: { kpis: Kpis | undefined; u: PinchUnits; run: EngineRun }): JSX.Element {
  const k = kpis;
  const ok = k && ["Q_H_min_kW", "Q_C_min_kW", "Q_recovery_max_kW", "Q_hot_total_kW", "Q_cold_total_kW"]
    .every((x) => typeof k[x] === "number");
  return (
    <Example n={EXAMPLES.targets} title="Enthalpy balance of the targets, and the utility duties in use">
      <Marks run={run} arithmetic="Q_rec,max = ΣΔH_hot − Q_C,min = ΣΔH_cold − Q_H,min;  excess = duty in use − target"
        note="each term is a KPI of the engine's pinch row; the subtractions are the page's" />
      {!ok || !k ? <Text size="sm" c="dimmed">{WAITING}</Text> : (() => {
        const QH = k["Q_H_min_kW"]!, QC = k["Q_C_min_kW"]!, rec = k["Q_recovery_max_kW"]!;
        const ht = k["Q_hot_total_kW"]!, ct = k["Q_cold_total_kW"]!;
        const hc = k["Q_heat_current_kW"], cc = k["Q_cool_current_kW"];
        const g = u.group([QH, QC, rec, ht, ct, ...(hc !== undefined && cc !== undefined ? [hc - QH, cc - QC] : [])]);
        return (
          <Text size="sm" data-example-targets="">
            The hot streams give up {g(ht)} {u.qLabel} and the cold streams take {g(ct)} {u.qLabel}.  With
            Q_C,min = {g(QC)} and Q_H,min = {g(QH)} {u.qLabel}, the recovery is {g(ht)} − {g(QC)} ={" "}
            {g(ht - QC)} and {g(ct)} − {g(QH)} = {g(ct - QH)} {u.qLabel}; the engine publishes
            Q_rec,max = {g(rec)} {u.qLabel}.  Q_H,min − Q_C,min = {g(QH - QC)} = {g(ct)} − {g(ht)} {u.qLabel}.
            {hc !== undefined && cc !== undefined && (
              <> The flowsheet as declared uses {g(hc)} {u.qLabel} of heating and {g(cc)} {u.qLabel} of
              cooling by utility: {g(hc - QH)} and {g(cc - QC)} {u.qLabel} above the targets, the same
              excess on both sides.</>
            )}
          </Text>
        );
      })()}
    </Example>
  );
}

// ---- Example: the class of the problem at the controls ------------------------

export function ClassExample({ live, engineClass, classText, changed, kpis, u, run }: {
  live: boolean; engineClass: string | null; classText: string | null; changed: readonly string[];
  kpis: Kpis | undefined; u: PinchUnits; run: EngineRun;
}): JSX.Element {
  return (
    <Example n={EXAMPLES.problemClass} title="Class of the problem at the controls of the figure">
      <Marks run={run} />
      {!live || !engineClass ? <Text size="sm" c="dimmed">{WAITING}</Text> : (
        <>
          <Rows head={["", "value"]} rows={[
            ["controls changed from the case as shipped", changed.length > 0 ? changed.join("; ") : "none"],
            ["class published by the engine", `${engineClass}${classText ? `: ${classText}` : ""}`],
            ["interior zeros of the corrected cascade", kpis?.["n_pinches"] !== undefined ? String(kpis["n_pinches"]) : "—"],
            ["pinch, T* (hot / cold)", kpis?.["pinch_exists"] && kpis["T_pinch_K"] !== undefined
              ? `${u.T(kpis["T_pinch_K"]!)} (${u.T(kpis["T_pinch_hot_K"]!)} / ${u.T(kpis["T_pinch_cold_K"]!)}) ${u.tLabel}`
              : "none"],
          ]} />
          <Text size="sm">
            A supply temperature or a flow moved in the controls changes the intervals and the surpluses of
            the problem table; the class is read again from the corrected cascade at each run.  When a
            target reaches zero the zero of the cascade lies at an end of the range and the engine reports a
            threshold problem.
          </Text>
        </>
      )}
    </Example>
  );
}

// ---- Example: a network entered by the reader, against the targets ------------

/** The two utility duties of a network the reader designed are printed beside
 *  the engine's targets, with the enthalpy balance every network obeys.  The
 *  page builds no network. */
export function ReaderNetwork({ QHmin, QCmin, u, run }: {
  QHmin?: number; QCmin?: number; u: PinchUnits; run: EngineRun;
}): JSX.Element {
  const [qh, setQh] = useState<string | number>("");
  const [qc, setQc] = useState<string | number>("");
  const QH = numOrNull(qh), QC = numOrNull(qc);
  const ready = QH !== null && QC !== null && QHmin !== undefined && QCmin !== undefined;
  const g = ready ? u.group([QH!, QC!, QHmin!, QCmin!, QH! - QC!, QHmin! - QCmin!]) : null;
  const closes = ready && Math.abs((QH! - QC!) - (QHmin! - QCmin!)) <= 0.005 * Math.max(1, Math.abs(QHmin! - QCmin!));
  return (
    <Example n={EXAMPLES.readerNetwork} title="Utility duties of a proposed network against the targets">
      <Group gap={8} wrap="wrap" align="center">
        <Marks run={run} arithmetic="excess = Q − Q_min;  Q_H − Q_C compared with Q_H,min − Q_C,min" />
        <OriginMark of="assumption" set={["the two duties entered below"]} />
      </Group>
      <Text size="sm">
        For any network serving the four streams, whatever its matches, Q_H − Q_C = Q_H,min − Q_C,min, and
        the excess of each duty over its target is the sum of the three terms of the section.  Enter the hot
        and cold utility of a network designed on paper (the view Candidates of the figure lists every
        admissible pair): the page prints them beside the engine&apos;s targets and checks the balance.
        Whether each exchanger of that network respects ΔT_min is not checked here; the engine builds no
        network.
      </Text>
      <Group gap={8} wrap="wrap">
        <NumberInput size="xs" w={210} label={`Q_H of the network (${u.qLabel})`}
          value={qh} onChange={setQh} min={0} />
        <NumberInput size="xs" w={210} label={`Q_C of the network (${u.qLabel})`}
          value={qc} onChange={setQc} min={0} />
      </Group>
      {ready && g && (
        <Rows head={["", "entered", "the engine"]} rows={[
          ["hot utility", `${g(QH!)} ${u.qLabel}`, `target Q_H,min ${g(QHmin!)} ${u.qLabel} (excess ${g(QH! - QHmin!)})`],
          ["cold utility", `${g(QC!)} ${u.qLabel}`, `target Q_C,min ${g(QCmin!)} ${u.qLabel} (excess ${g(QC! - QCmin!)})`],
          ["Q_H − Q_C", `${g(QH! - QC!)} ${u.qLabel}`,
            `Q_H,min − Q_C,min = ${g(QHmin! - QCmin!)} ${u.qLabel}`
            + (closes ? ": equal, the two duties close the balance"
              : ": different, so one of the two duties does not close the balance")],
        ]} />
      )}
    </Example>
  );
}

// ---- Example: the ends and the pockets of the grand composite -----------------

export function GccExample({ gcc, pockets, u, run }: {
  gcc: readonly { T_K: number; H_kW: number }[]; pockets: number; u: PinchUnits; run: EngineRun;
}): JSX.Element {
  const top = gcc[0], bottom = gcc[gcc.length - 1];
  return (
    <Example n={EXAMPLES.grandComposite} title="Ends and pockets of the grand composite curve">
      <Marks run={run} arithmetic="pockets: the parts of the curve that fold back on themselves, counted by the page"
        note="the points are the corrected column of the engine's problem table; the count of pockets is page geometry" />
      {!top || !bottom || gcc.length < 2 ? <Text size="sm" c="dimmed">{WAITING}</Text> : (
        <Text size="sm" data-example-gcc="">
          At the top of the range, T* = {u.T(top.T_K, 2)} {u.tLabel}, the curve is at{" "}
          {u.Qt(top.H_kW)} {u.qLabel}, the hot-utility target; at the bottom, T* = {u.T(bottom.T_K, 2)}{" "}
          {u.tLabel}, at {u.Qt(bottom.H_kW)} {u.qLabel}, the cold-utility target.  The curve has{" "}
          {pockets === 0 ? "no pocket" : pockets === 1 ? "one pocket" : `${pockets} pockets`}
          {pockets > 0 ? ": within a pocket the process covers its own deficit, and a utility placed at an "
            + "intermediate level is bounded by the curve outside it." : ", so the bound on a utility at "
            + "an intermediate level is the value of the curve at that level."}
        </Text>
      )}
    </Example>
  );
}

// ---- The witness network (C305, point 5) -------------------------------------

interface ItemRow {
  item: string; kind: string; streams: string; Q: number;
  from: string; to: string; term: string; termKW: number;
}

function itemRows(a: NetworkAccount, u: PinchUnits): ItemRow[] {
  const rows: ItemRow[] = [];
  a.exchangers.forEach((e, i) => rows.push({
    item: `E${i + 1}`, kind: "process exchanger", streams: `${e.hot} → ${e.cold}`, Q: e.Q,
    from: `hot ${u.T(e.hotIn)} → ${u.T(e.hotOut)}`, to: `cold ${u.T(e.coldIn)} → ${u.T(e.coldOut)}`,
    term: "cross-pinch transfer", termKW: e.cross }));
  for (const x of a.utilities) rows.push({
    item: x.kind === "heater" ? `heater on ${x.stream}` : `cooler on ${x.stream}`,
    kind: x.kind === "heater" ? "hot utility" : "cold utility", streams: x.stream, Q: x.Q,
    from: u.T(x.Tin), to: u.T(x.Tout),
    term: x.kind === "heater" ? "heating below the pinch" : "cooling above the pinch",
    termKW: x.wrongSide });
  return rows;
}

function NetworkTable({ a, u }: { a: NetworkAccount; u: PinchUnits }): JSX.Element {
  const rows = itemRows(a, u);
  const g = u.group(rows.map((r) => r.Q).concat(rows.map((r) => r.termKW)));
  const s = useSortable(rows, {
    item: (r) => r.item, kind: (r) => r.kind, Q: (r) => r.Q, term: (r) => r.term,
    termKW: (r) => r.termKW,
  });
  return (
    <Box style={{ overflow: "auto" }}>
      <Table striped withTableBorder fz="xs">
        <Table.Thead>
          <Table.Tr>
            <SortTh s={s} k="item">item</SortTh><SortTh s={s} k="kind">kind</SortTh>
            <SortTh s={s} k="Q">Q ({u.qLabel})</SortTh>
            <Table.Th>T in → out ({u.tLabel})</Table.Th>
            <SortTh s={s} k="term">term it feeds</SortTh>
            <SortTh s={s} k="termKW">its share ({u.qLabel})</SortTh>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {s.rows.map((r) => (
            <Table.Tr key={r.item}>
              <Table.Td>{r.item}{r.kind === "process exchanger" ? ` (${r.streams})` : ""}</Table.Td>
              <Table.Td>{r.kind}</Table.Td>
              <Table.Td>{g(r.Q)}</Table.Td>
              <Table.Td>{r.kind === "process exchanger" ? `${r.from}; ${r.to}` : `${r.from} → ${r.to}`}</Table.Td>
              <Table.Td>{r.term}</Table.Td>
              <Table.Td>{g(r.termKW)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

/** One identity line, every number at one absolute precision (u.group). */
export function identityLine(label: string, a: NetworkAccount, QHmin: number, u: PinchUnits): string {
  const g = u.group([a.QH, QHmin, a.excessH, a.cross, a.heatingBelow, a.coolingAbove]);
  return `${label}: Q_H − Q_H,min = ${g(a.QH)} − ${g(QHmin)} = ${g(a.excessH)} ${u.qLabel}`
    + ` = ${g(a.cross)} cross-pinch + ${g(a.heatingBelow)} heating below`
    + ` + ${g(a.coolingAbove)} cooling above`;
}

/** The pinch frame from the engine's KPI row, or null without a single
 *  interior pinch (the identity in this form needs one). */
export function frameFromKpis(
  kpis: { [k: string]: number } | undefined, pinchClass: string | null,
): PinchFrame | null {
  if (!kpis || pinchClass !== "interiorPinch") return null;
  const Th = kpis["T_pinch_hot_K"], Tc = kpis["T_pinch_cold_K"];
  const QH = kpis["Q_H_min_kW"], QC = kpis["Q_C_min_kW"], d = kpis["dTmin_K"];
  if ([Th, Tc, QH, QC, d].some((v) => typeof v !== "number")) return null;
  return { ThotPinch: Th!, TcoldPinch: Tc!, QHmin: QH!, QCmin: QC!, dTmin: d! };
}

export function WitnessNetwork({ streamRows, kpis, pinchClass, u, run }: {
  streamRows: readonly StreamRow[];
  kpis: { [k: string]: number } | undefined;
  pinchClass: string | null;
  u: PinchUnits;
  run: EngineRun;
}): JSX.Element {
  const frame = frameFromKpis(kpis, pinchClass);
  const streams = processStreams(streamRows);
  const w = frame ? crossingWitness(streams, frame) : null;
  return (
    <Box data-witness-network="">
      <Example n={EXAMPLES.crossPinch} title="One exchanger across the pinch">
        <Marks run={run} arithmetic="excess = cross-pinch transfer + heating below + cooling above, item by item"
          note="the account is the page's arithmetic on the engine's straight segments and pinch temperatures (gui/src/case/pinchViolations.ts); the engine builds no network" />
        {!frame || !w ? (
          <Text size="sm" c="dimmed">
            {!frame
              ? "The example requires a single interior pinch, and the engine reports none at these controls; the example is drawn at the controls of the case as shipped."
              : "No hot stream with heat above the pinch can be matched with a cold stream that requires heat below it, at this ΔT_min, with all three terms nonzero."}
          </Text>
        ) : (() => {
          const none = accountNetwork(streams, frame, []);
          const one = accountNetwork(streams, frame, [w]);
          const e = one.exchangers[0]!;
          const gq = u.group([w.Q, frame.QHmin + one.cross]);
          return (
            <>
              <Text size="sm">
                The network this case declares has heaters and coolers only, so
                its excess over the target is all heating below and cooling
                above, and the cross-pinch term is zero.  Below, the same four
                streams with one process exchanger that the first rule excludes: {w.hot}{" "}
                gives {gq(w.Q)} {u.qLabel} to {w.cold}, both from their supply
                ends, counter-current.  Its approaches are{" "}
                {u.dT(e.dThotEnd)} and {u.dT(e.dTcoldEnd)} {u.tLabel}, both above
                ΔT_min = {u.dT(frame.dTmin)} {u.tLabel}: it breaks the rule, not
                the approach.  Every other duty goes to a heater or a cooler.
              </Text>
              <NetworkTable a={one} u={u} />
              <Box px="sm" py={6} style={{ borderLeft: `3px solid ${BORDER}` }}
                data-identity-lines="">
                <Text size="sm">{identityLine("utilities only (what the case declares)", none, frame.QHmin, u)}</Text>
                <Text size="sm" fw={600}>{identityLine(`with ${w.hot} → ${w.cold}`, one, frame.QHmin, u)}</Text>
              </Box>
              <Text size="sm">
                The three terms are computed separately, item by item, and their
                sum is the excess: the identity is not assumed.  Once this
                exchanger is built the other two terms can only add, so no
                feasible completion of the network brings Q_H
                below Q_H,min + {gq(one.cross)} = {gq(frame.QHmin + one.cross)}{" "}
                {u.qLabel}.  The heat sent across the pinch is supplied once as
                hot utility above it and rejected once as cold utility below.
              </Text>
            </>
          );
        })()}
      </Example>
    </Box>
  );
}
