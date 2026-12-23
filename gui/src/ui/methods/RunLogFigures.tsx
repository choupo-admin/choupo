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
  The drawn figures of the chapter "The run log" (BACKLOG C1030).

    PassesFigure   every pass of the units through a recycle: the quiet ones that
                   move the tear, and the one the log prints
    StripFigure    four whole logs to one scale, colored by the kind of line, up to
                   the line where each run ends

  Everything is read off the classified lines of the runs (runLog.ts) and the
  engine's own sequence lines (case/unitBanner.ts).
\*---------------------------------------------------------------------------*/

import { parseSequenceLine } from "../../case/unitBanner.js";
import { COLD, DIM, FLOW, Frame, INK, Key, REJECT, T, Thin, wide } from "./figureMarks.js";
import { KINDS, KIND_ORDER, type LogKind, type LogLine } from "./runLog.js";

// ---- 1. the passes of a recycle ----------------------------------------------------------------------------------

export type PassKind = "iterate" | "probe" | "final";
export interface Passes {
  units: string[]; passes: PassKind[]; variables: number;
  /** A row of the recycle table: the passes made when it was printed, and its relative residual. */
  rows: { after: number; residual: number }[];
  /** The residual in the verdict line. */
  end: number | null;
}
/** PAGE: the passes in the order the engine ran them, counted from its sequence lines; null when the log holds no recycle. */
export function passesOf(lines: readonly LogLine[]): Passes | null {
  const units: string[] = [], passes: PassKind[] = [], rows: Passes["rows"] = [], vars = new Set<number>(), seen = new Set<number>(); let end: number | null = null;
  for (const l of lines) {
    if (l.via === "marker" && l.marker?.id === "recycleConverged") { const m = /=\s*([-+.0-9eE]+)\)/.exec(l.text); if (m) end = Number(m[1]); }
    const s = parseSequenceLine(l.text); if (!s) continue;
    if (s.kind === "probe") { passes.push("probe"); vars.add(s.variable); }
    else if (s.kind === "tear") rows.push({ after: passes.length, residual: s.residual });
    else if (s.kind === "start" && (s.phase === "iterate" || s.phase === "final")) {
      if (!units.includes(s.name)) units.push(s.name);
      if (!seen.has(s.pass)) { seen.add(s.pass); passes.push(s.phase); }
    }
  }
  return passes.includes("final") && passes.includes("iterate") ? { units, passes, rows, variables: vars.size, end } : null;
}
const sci = (v: number): JSX.Element => { const [m, e] = v.toExponential(1).split("e"); return <>{m}{" \u00d7 10"}<tspan dy={-4} fontSize={8}>{String(Number(e)).replace("-", "\u2212")}</tspan></>; };
const HUE: Record<PassKind, string> = { iterate: COLD, probe: REJECT, final: FLOW };

export function PassesFigure({ lines, mark }: { lines: readonly LogLine[]; mark?: React.ReactNode }): JSX.Element | null {
  const p = passesOf(lines); if (!p) return null;
  const x0 = 66, x1 = 352, n = p.passes.length, w = (x1 - x0) / n, X = (i: number): number => x0 + i * w, rowH = 18, y0 = 44, y1 = y0 + rowH * p.units.length;
  const quiet = p.passes.filter((k) => k !== "final").length, probes = p.passes.filter((k) => k === "probe").length, last = p.passes.indexOf("final");
  const marks = [...p.rows, ...(p.end === null ? [] : [{ after: last, residual: p.end }])];
  return (
    <Frame id="quiet-passes" mark={mark} caption={`Every pass the units of this run made, one column each, in the order of the run.  The recycle table prints ${p.rows.length} rows, and they stand for ${quiet} passes: ${probes} of them move one of the ${p.variables} variables of the tear a little, to measure the slopes that Newton's method needs, and ${quiet - probes} evaluate the loop at a trial tear.  `
      + `The log shows the units themselves only in the last column.  The numbers above are the relative residuals, each at the pass after which it was known.  Columns are counted, not timed.`}>
      <svg viewBox={`0 0 400 ${y1 + 42}`} style={wide(660)} role="img" aria-label={`${n} passes of ${p.units.length} units: ${quiet} quiet, one printed`}>
        <T x={x0 - 6} y={13} anchor="end" size={10} fill={DIM}>residual</T>
        {marks.map((r) => <g key={r.after} data-row-after={r.after}><T x={X(r.after) + (r.after === last ? 4 : -4)} y={13} anchor={r.after === last ? "start" : "end"} size={10}>{sci(r.residual)}</T><line x1={X(r.after)} x2={X(r.after)} y1={4} y2={y1 + 3} stroke={INK} strokeDasharray="3 2" /></g>)}
        {p.units.map((u, k) => <T key={u} x={x0 - 6} y={y0 + k * rowH + 12} anchor="end" size={10}>{u}</T>)}
        {p.passes.map((k, i) => <g key={i} data-pass={k}>{p.units.map((u, j) => <rect key={u} x={X(i) + 0.8} y={y0 + j * rowH + 1.5} width={w - 1.6} height={rowH - 3} fill={k === "final" ? HUE.final : "none"} stroke={HUE[k]} strokeWidth={k === "probe" ? 1 : 1.8} />)}</g>)}
        <Thin from={[X(last) + w / 2, y1 + 24]} to={[X(last) + w / 2, y1 + 3]} /><T x={x1} y={y1 + 36} anchor="end" size={10} bold>printed in full</T>
        <line x1={x0} x2={X(last) - 2} y1={y1 + 9} y2={y1 + 9} stroke={DIM} /><T x={(x0 + X(last)) / 2} y={y1 + 24} size={10} fill={DIM}>{`${quiet} quiet passes`}</T>
      </svg>
      <Key items={[{ color: HUE.iterate, name: "loop at a trial tear" }, { color: HUE.probe, name: "one variable moved" }, { color: HUE.final, name: "final pass" }]} />
    </Frame>
  );
}

// ---- 2. four logs, to one scale -----------------------------------------------------------------------------------

export type StripKind = LogKind | "unclassified";
export interface Strip { label: string; exit: number | null; lines: readonly LogLine[] }
/** PAGE: the engine's non-blank lines in order, neighbors of one kind joined: from and to count lines. */
export function segments(lines: readonly LogLine[]): { kind: StripKind; from: number; to: number }[] {
  const out: { kind: StripKind; from: number; to: number }[] = []; let i = 0;
  for (const l of lines) {
    if (l.blank || l.stream === "app") continue;
    const kind = (l.kind ?? "unclassified") as StripKind, q = out[out.length - 1];
    if (q && q.kind === kind) q.to = i + 1; else out.push({ kind, from: i, to: i + 1 });
    i++;
  }
  return out;
}
/** The position (in counted lines) of the first line printed under a marker. */
export function placeOf(lines: readonly LogLine[], id: string): number | null {
  const e = lines.filter((l) => !l.blank && l.stream !== "app"), i = e.findIndex((l) => l.via === "marker" && l.marker?.id === id);
  return i < 0 ? null : i;
}
const hue = (k: StripKind): string => (k === "unclassified" ? "var(--mantine-color-pink-6)" : `var(--mantine-color-${KINDS[k].color}-6)`);
const nameOf = (k: StripKind): string => (k === "unclassified" ? "unclassified" : KINDS[k].label);

export function StripFigure({ runs, mark }: { runs: readonly Strip[]; mark?: React.ReactNode }): JSX.Element | null {
  const rows = runs.map((r) => ({ ...r, seg: segments(r.lines), saved: placeOf(r.lines, "convergedWritten"), error: placeOf(r.lines, "error") }));
  if (rows.some((r) => r.seg.length === 0)) return null;
  const len = (r: typeof rows[number]): number => r.seg[r.seg.length - 1]!.to, top = Math.max(...rows.map(len)), x0 = 8, k = 342 / top, X = (v: number): number => x0 + v * k, rowH = 54;
  const used = ([...KIND_ORDER, "unclassified"] as StripKind[]).filter((q) => rows.some((r) => r.seg.some((s) => s.kind === q)));
  return (
    <Frame id="log-strips" mark={mark} caption={"Four whole logs, first line at the left, every engine line one step long and all to one scale.  A run that converged passes through all of it: header, traces, verdicts, then the balances and the files, among them the solved state (black tick), and the end blocks.  "
      + "The run stopped after one iteration prints nearly as much, traces and stream table included, and then passes straight to the end blocks: the balances and the files, black tick included, are what an answer has in addition.  The run with the misspelt model is a header and a message.  Rows two and three look alike in length and in the numbers they show, and the exit code tells them apart."}>
      <svg viewBox={`0 0 400 ${rowH * rows.length + 4}`} style={wide(680)} role="img" aria-label={rows.map((r) => `${r.label}: ${len(r)} lines, exit ${r.exit}`).join("; ")}>
        {rows.map((r, i) => {
          const y = i * rowH + 20;
          return (
            <g key={r.label} data-log={r.label} data-lines={len(r)}>
              <T x={x0} y={y - 6} anchor="start" bold>{r.label}</T>
              {r.seg.map((s) => <rect key={s.from} x={X(s.from)} y={y} width={(s.to - s.from) * k} height={16} fill={hue(s.kind)} data-kind={s.kind} data-from={s.from} data-to={s.to} />)}
              <T x={X(len(r)) + 6} y={y + 12} anchor="start" bold>{`exit ${r.exit ?? "\u2026"}`}</T>
              {r.saved !== null && <g data-saved=""><line x1={X(r.saved)} x2={X(r.saved)} y1={y - 3} y2={y + 21} stroke={INK} strokeWidth={1.8} /><T x={X(r.saved)} y={y + 30} size={9.5} anchor="end">converged/ written</T></g>}
              {r.error !== null && <T x={X(len(r)) + 46} y={y + 12} size={9.5} anchor="start" fill={DIM}>stopped at the message</T>}
            </g>
          );
        })}
      </svg>
      <Key items={used.map((q) => ({ color: hue(q), name: nameOf(q) }))} />
    </Frame>
  );
}
