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
  The drawn figures of the chapter "Operator panels and alarms" (BACKLOG C1030).

    DelayFigure   a scheme of the alarm rule: three excursions beyond a limit, seen
                  on the write grid and held against a delay
    FloodFigure   the alarm intervals of the naive and of the worked panel on one run,
                  with the worst window of each

  The intervals are the engine's; the rule of the scheme is the one the chapter
  states, applied to a curve drawn for the purpose.
\*---------------------------------------------------------------------------*/

import type { PanelReport } from "../../adapters/panelPayload.js";
import { alarmOnsets } from "../../case/operatorPanels.js";
import { COLD, DIM, Frame, INK, LOSS, PAPER, REJECT, T, Thin, wide } from "./figureMarks.js";

// ---- 1. the write grid and the delay --------------------------------------------------------------------------------

/** The curve of the scheme: time in write intervals, height in units of the limit. */
const BUMPS = [{ c: 2.5, w: 0.3, h: 0.95 }, { c: 6.5, w: 1.05, h: 0.75 }, { c: 14, w: 3.6, h: 0.85 }] as const;
export const curve = (t: number): number => 0.5 + BUMPS.reduce((s, b) => s + b.h * Math.exp(-(((t - b.c) / b.w) ** 4)), 0);
export const WRITES = 20, DELAY = 2;
export interface AlarmRun { from: number; to: number; alarm: [number, number] | null }
/** The chapter's rule on the written instants 0, 1, 2 ...: each unbroken run beyond the limit, and the part of it in alarm. */
export function alarmRuns(x: readonly number[], limit: number, delay: number): AlarmRun[] {
  const out: AlarmRun[] = []; let a = -1;
  for (let i = 0; i <= x.length; i++) {
    const beyond = i < x.length && x[i]! > limit;
    if (beyond && a < 0) a = i;
    if (!beyond && a >= 0) { out.push({ from: a, to: i - 1, alarm: i - 1 - a >= delay ? [a + delay, i - 1] : null }); a = -1; }
  }
  return out;
}

export function DelayFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const x0 = 62, X = (t: number): number => x0 + t * 16.4, y0 = 158, Y = (v: number): number => y0 - v * 88, at = Array.from({ length: WRITES + 1 }, (_, i) => i), xs = at.map(curve), runs = alarmRuns(xs, 1, DELAY);
  const fine = Array.from({ length: WRITES * 20 + 1 }, (_, i) => i / 20), long = runs.find((r) => r.alarm)!;
  const tags = [{ t: BUMPS[0].c, n: "1" }, { t: BUMPS[1].c, n: "2" }, { t: BUMPS[2].c, n: "3" }];
  return (
    <Frame id="alarm-delay" mark={mark} caption={`A scheme of the alarm rule, with a delay of ${DELAY} write intervals.  The line is what the quantity does; the dots are what is written, and the rule sees only the dots.  Excursion 1 rises and falls between two writes and leaves the record unmarked.  Excursion 2 is recorded beyond the limit for less than the delay, and the alarm stays silent.  `
      + "Excursion 3 lasts: the alarm starts one delay after the first written instant beyond the limit and ends with the last one.  A longer delay removes brief alarms at the price of a later warning, and a finer write grid turns case 1 into case 2."}>
      <svg viewBox="0 0 400 226" style={wide(660)} role="img" aria-label="Three excursions beyond a limit: one between two writes, one shorter than the delay, and one that sets the alarm">
        <rect x={X(long.alarm![0])} y={24} width={X(long.alarm![1]) - X(long.alarm![0])} height={y0 - 24} fill={LOSS} opacity={0.12} />
        <line x1={x0} x2={X(WRITES)} y1={Y(1)} y2={Y(1)} stroke={LOSS} strokeDasharray="5 3" /><T x={x0 - 6} y={Y(1) + 4} anchor="end" size={10} fill={LOSS}>high limit</T>
        <polyline points={fine.map((t) => `${X(t).toFixed(1)},${Y(curve(t)).toFixed(1)}`).join(" ")} fill="none" stroke={COLD} strokeWidth={1.5} />
        {xs.map((v, i) => <g key={i}><line x1={X(i)} x2={X(i)} y1={y0} y2={y0 + 4} stroke={INK} /><circle cx={X(i)} cy={Y(v)} r={3.3} fill={v > 1 ? LOSS : PAPER} stroke={v > 1 ? LOSS : INK} data-write={i} data-beyond={v > 1 ? 1 : 0} /></g>)}
        {tags.map((q) => <T key={q.n} x={X(q.t)} y={18} bold size={12}>{q.n}</T>)}
        <line x1={x0} x2={X(WRITES)} y1={y0} y2={y0} stroke={INK} />
        <T x={x0 - 6} y={y0 + 21} anchor="end" size={10}>beyond</T><T x={x0 - 6} y={y0 + 41} anchor="end" size={10}>in alarm</T><T x={X(WRITES)} y={y0 + 62} anchor="end" size={10} fill={DIM}>time, one mark per written instant</T>
        {runs.map((r) => <g key={r.from} data-run={`${r.from} ${r.to}`} data-alarm={r.alarm?.join(" ") ?? ""}>
          <rect x={X(r.from)} y={y0 + 12} width={Math.max(2, X(r.to) - X(r.from))} height={10} fill={REJECT} />
          {r.alarm && <rect x={X(r.alarm[0])} y={y0 + 32} width={X(r.alarm[1]) - X(r.alarm[0])} height={10} fill={LOSS} />}
          {r.alarm && <><Thin from={[X(r.from), y0 + 37]} to={[X(r.alarm[0]), y0 + 37]} both /><T x={X(r.from) - 6} y={y0 + 41} anchor="end" size={10}>delay</T></>}
        </g>)}
      </svg>
    </Frame>
  );
}

// ---- 2. the flood ------------------------------------------------------------------------------------------------------

/** PAGE: the window of length w that holds the most onsets: where it starts, and how many. */
export function worstWindow(onsets: readonly { t: number }[], w: number): { start: number; count: number } | null {
  let best: { start: number; count: number } | null = null;
  for (const a of onsets) { const count = onsets.filter((o) => o.t >= a.t && o.t - a.t < w).length; if (!best || count > best.count) best = { start: a.t, count }; }
  return best;
}
export function FloodFigure({ naive, worked, tEnd, window, story, mark }: { naive: PanelReport; worked: PanelReport; tEnd: number; window: number; story: string; mark?: React.ReactNode }): JSX.Element {
  const x0 = 176, x1 = 386, X = (t: number): number => x0 + (t / tEnd) * (x1 - x0), rowH = 15;
  const groups = [{ name: "naive panel", r: naive }, { name: "worked panel", r: worked }].map((g) => {
    const els = g.r.elements.filter((e) => e.intervals !== undefined).sort((a, b) => (a.intervals![0]?.[0] ?? Infinity) - (b.intervals![0]?.[0] ?? Infinity));
    return { ...g, els, on: alarmOnsets(g.r), worst: worstWindow(alarmOnsets(g.r), window) };
  });
  let y = 4; const laid = groups.map((g) => { const top = y; y += 26 + rowH * g.els.length + 12; return { ...g, top }; });
  const n = (i: number): number => laid[i]!.worst?.count ?? 0, short = (s: string): string => (s.length > 33 ? `${s.slice(0, 32).replace(/\s\S*$/, "")} \u2026` : s);
  const at = [0, 1, 2, 3, 4].map((i) => (i * tEnd) / 4);
  return (
    <Frame id="alarm-flood" mark={mark} caption={`${story}: every alarm of the two panels on the time axis of the run, first to sound at the top.  A bar is an interval in alarm and its dot is the onset; the shaded band is the ${window} s that hold the most onsets, ${n(0)} for the naive panel and ${n(1)} for the worked one, cut where the run ends.  `
      + (n(0) > 2 ? "The naive onsets stand close together because they have one origin: the diluate is running out of salt.  Its conductivity falls, the limiting current falls with it below the current applied, the efficiency drops, and the voltage and the power rise.  The operator receives several messages and has one thing to do.  " : "Few limits are crossed on this run; the run as designed shows the flood.  ")
      + "Times to scale; the intervals are the engine's, on the written instants."}>
      <svg viewBox={`0 0 400 ${y + 26}`} style={wide(680)} role="img" aria-label={laid.map((g) => `${g.name}: ${g.on.length} onsets, ${g.worst?.count ?? 0} in the worst ${window} s`).join("; ")}>
        {laid.map((g) => {
          const y0 = g.top + 26, y1 = y0 + rowH * g.els.length;
          return (
            <g key={g.name} data-panel={g.name} data-onsets={g.on.length}>
              <T x={8} y={g.top + 13} anchor="start" bold>{g.name}</T>
              {g.worst && <g data-window={g.worst.start}><rect x={X(g.worst.start)} y={y0 - 4} width={X(Math.min(tEnd, g.worst.start + window)) - X(g.worst.start)} height={y1 - y0 + 6} fill={COLD} opacity={0.16} />
                <T x={x1} y={g.top + 13} anchor="end" size={10}>{`${g.worst.count} onset${g.worst.count === 1 ? "" : "s"} in the worst ${window} s`}</T></g>}
              {g.els.map((e, k) => {
                const yy = y0 + k * rowH + 5;
                return (
                  <g key={e.name} data-element={e.name}>
                    <T x={x0 - 8} y={yy + 4} anchor="end" size={9.5} fill={e.intervals!.length ? INK : DIM}>{short(e.text["title"] ?? e.name)}</T>
                    <line x1={x0} x2={x1} y1={yy} y2={yy} stroke={DIM} strokeOpacity={0.35} />
                    {e.intervals!.map(([a, b]) => <g key={a} data-from={a} data-to={b}><rect x={X(a)} y={yy - 3.5} width={X(b) - X(a)} height={7} fill={LOSS} opacity={0.75} /><circle cx={X(a)} cy={yy} r={4.2} fill={LOSS} /></g>)}
                  </g>
                );
              })}
            </g>
          );
        })}
        <line x1={x0} x2={x1} y1={y} y2={y} stroke={INK} />{at.map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={y} y2={y + 4} stroke={INK} /><T x={X(t)} y={y + 16} size={10}>{t}</T></g>)}
        <T x={x0 - 8} y={y + 16} anchor="end" size={10} fill={DIM}>time, s</T>
      </svg>
    </Frame>
  );
}
