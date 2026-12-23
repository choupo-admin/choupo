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
  The drawn figures of the chapter "Where to put a control loop" (BACKLOG C1030).

    PairingsFigure    the reactor with its three valves and the three loops, wired in
                      the natural and in the swapped pairing
    ReturnPathFigure  what one step of a valve does to the temperature by itself, what
                      comes back through the other loop, and what is left

  THE GAINS ARE THE ENGINE'S (three runs, loopPlacementMath.gainsFromRuns); the
  split of a closed-loop effect into a direct and a returning part is the page's
  arithmetic on them (`returnPath`), and its sum over the direct part is 1/lambda.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import { COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";
import { BASE_F_KMOL_S, STEP_F_KMOL_S, STEP_TJ_K, rga2, type Gain2 } from "./loopPlacementMath.js";

const g3 = (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(3))).replace("-", "\u2212") : "\u2014");
const line = (pts: readonly Pt[]): string => pts.map(([x, y]) => `${x},${y}`).join(" ");

// ---- 1. the loops on the drawing of the unit ---------------------------------------------------

function Valve({ x, y, vertical = false }: { x: number; y: number; vertical?: boolean }): JSX.Element {
  const p = `${x - 10},${y - 7} ${x + 10},${y + 7} ${x + 10},${y - 7} ${x - 10},${y + 7}`;
  return <polygon points={p} fill={PAPER} stroke={INK} strokeWidth={1.6} transform={vertical ? `rotate(90 ${x} ${y})` : undefined} />;
}

/** One loop: the measured point, the signal to the controller, the signal to its valve. */
function Loop({ id, from, at, toValve, tag, color }: {
  id: string; from: readonly Pt[]; at: Pt; toValve: readonly Pt[]; tag: string; color: string;
}): JSX.Element {
  const [a, b] = [toValve[toValve.length - 2]!, toValve[toValve.length - 1]!];
  return (
    <g data-loop={id}>
      <polyline points={line(from)} fill="none" stroke={color} strokeWidth={1.8} strokeDasharray="5 3" />
      <polyline points={line(toValve.slice(0, -1))} fill="none" stroke={color} strokeWidth={1.8} strokeDasharray="5 3" />
      <Thin from={a} to={b} color={color} width={1.8} />
      <circle cx={from[0]![0]} cy={from[0]![1]} r={4} fill={color} />
      <circle cx={at[0]} cy={at[1]} r={14} fill={PAPER} stroke={color} strokeWidth={2} /><T x={at[0]} y={at[1] + 4} size={12} bold fill={color}>{tag}</T>
    </g>
  );
}

function Reactor({ swapped }: { swapped: boolean }): JSX.Element {
  const pipe = { fill: "none", stroke: INK, strokeWidth: 2.4 } as const;
  return (
    <svg viewBox="0 0 330 286" style={wide(420)} role="img" data-pairing-drawing={swapped ? "swapped" : "natural"}
      aria-label={swapped ? "Jacketed reactor: level on the product valve, temperature on the feed valve, composition on the jacket valve"
        : "Jacketed reactor: level on the product valve, temperature on the jacket valve, composition on the feed valve"}>
      <polyline points="8,50 176,50 176,90" {...pipe} /><polyline points="8,176 132,176" {...pipe} /><polyline points="176,206 176,232 322,232" {...pipe} />
      <rect x={132} y={122} width={88} height={84} rx={8} fill="none" stroke={INK} strokeWidth={1.4} />
      <rect x={142} y={86} width={68} height={112} rx={8} fill={PAPER} stroke={INK} strokeWidth={1.8} />
      <path d="M142,112 H210 V190 Q210,198 202,198 H150 Q142,198 142,190 Z" fill={COLD} opacity={0.22} />
      <line x1={142} x2={210} y1={112} y2={112} stroke={COLD} strokeWidth={1.6} />
      <Loop id="level" from={[[210, 112], [262, 112]]} at={[262, 150]} toValve={[[262, 112], [262, 222]]} tag="LC" color={COLD} />
      {swapped
        ? <Loop id="T" from={[[158, 146], [98, 146]]} at={[98, 118]} toValve={[[98, 146], [98, 60]]} tag="TC" color={HEAT} />
        : <Loop id="T" from={[[158, 146], [52, 146]]} at={[92, 146]} toValve={[[52, 146], [52, 166]]} tag="TC" color={HEAT} />}
      {swapped
        ? <Loop id="x" from={[[300, 232], [300, 264], [170, 264]]} at={[176, 264]} toValve={[[170, 264], [52, 264], [52, 186]]} tag="CC" color={WORK} />
        : <Loop id="x" from={[[300, 232], [300, 90]]} at={[300, 74]} toValve={[[300, 90], [300, 20], [98, 20], [98, 40]]} tag="CC" color={WORK} />}
      <Valve x={98} y={50} /><Valve x={52} y={176} /><Valve x={262} y={232} />
      <T x={8} y={40} anchor="start" size={12} bold>feed</T><T x={8} y={168} anchor="start" bold>jacket</T>
      <T x={326} y={swapped ? 222 : 250} anchor="end" size={12} bold>product</T>
    </svg>
  );
}

export function PairingsFigure({ K }: { K: Gain2 | null }): JSX.Element {
  const l = K ? rga2(K) : null;
  const head = (name: string, v: number | undefined): string => `${name}: relative gain ${v === undefined ? "\u2026" : g3(v)}`;
  return (
    <Frame id="pairings" caption={"The same vessel, the same three valves, two ways of wiring them.  Follow each dashed line from its dot, the point of measurement, through the controller to the valve it moves.  "
      + "The level loop is the same in both.  In the natural wiring the temperature is held by how hot the jacket is and the composition by how much feed is let in; in the swapped wiring "
      + "the two valves change hands.  Both look possible on the drawing, with one loop per valve: the sign of the relative gain, and not the drawing, tells them apart.  Schematic."}>
      <Panels min={270}>
        <Box><Text size="sm" fw={700} ta="center">{head("Natural", l?.diag)}</Text><Reactor swapped={false} /></Box>
        <Box><Text size="sm" fw={700} ta="center">{head("Swapped", l?.swapped)}</Text><Reactor swapped /></Box>
      </Panels>
      <Key items={[{ color: COLD, name: "LC holds the level" }, { color: HEAT, name: "TC holds the temperature" }, { color: WORK, name: "CC holds the composition" }]} />
    </Frame>
  );
}

// ---- 2. the direct effect and the one that comes back ---------------------------------------------

export interface ReturnPath { direct: number; back: number; net: number; lambda: number }
/** PAGE: the change of the temperature when one valve is stepped and the other loop holds the composition.
 *  natural: the jacket by STEP_TJ_K, the feed rate answers; swapped: the feed rate by STEP_F_KMOL_S, the jacket answers. */
export function returnPath(K: Gain2, swapped: boolean): ReturnPath {
  const l = rga2(K);
  if (swapped) {
    const direct = K.K12 * STEP_F_KMOL_S, back = K.K11 * ((-K.K22 * STEP_F_KMOL_S) / K.K21);
    return { direct, back, net: direct + back, lambda: l.swapped };
  }
  const direct = K.K11 * STEP_TJ_K, back = K.K12 * ((-K.K21 * STEP_TJ_K) / K.K22);
  return { direct, back, net: direct + back, lambda: l.diag };
}

const X0 = 112, X1 = 312;
function Steps({ r, lo, hi, what, other }: { r: ReturnPath; lo: number; hi: number; what: string; other: string }): JSX.Element {
  const ticks = niceTicks(lo, hi, 5).filter((v) => v >= lo - 1e-9 && v <= hi + 1e-9), X = (v: number): number => X0 + ((v - lo) / (hi - lo)) * (X1 - X0);
  const rows = [{ id: "direct", a: 0, b: r.direct, color: HEAT, one: "this valve", two: "alone", v: r.direct },
    { id: "back", a: r.direct, b: r.net, color: WORK, one: "back through", two: other, v: r.back },
    { id: "net", a: 0, b: r.net, color: r.net * r.direct > 0 ? FLOW : LOSS, one: "what is left:", two: `1/${g3(r.lambda)} of it`, v: r.net }];
  return (
    <svg viewBox="0 0 330 208" style={wide(430)} role="img" data-return-path={what}
      aria-label={`${what}: temperature change ${g3(r.direct)} K directly, ${g3(r.back)} K back through the other loop, ${g3(r.net)} K in all`}>
      {rows.map((q, i) => {
        const y = 16 + i * 44, a = X(q.a), b = X(q.b), right = Math.max(a, b);
        return (
          <g key={q.id}>
            <T x={X0 - 8} y={y + 10} anchor="end" bold>{q.one}</T><T x={X0 - 8} y={y + 24} anchor="end" bold>{q.two}</T>
            <rect data-step={q.id} data-from={q.a} data-to={q.b} x={Math.min(a, b)} y={y} width={Math.max(1, Math.abs(b - a))} height={26} fill={q.color} />
            {right + 48 < X1 + 18 ? <T x={right + 6} y={y + 18} anchor="start" size={12} bold>{`${q.v > 0 ? "+" : ""}${g3(q.v)}`}</T>
              : <T x={(a + b) / 2} y={y + 18} size={12} bold fill={PAPER}>{`${q.v > 0 ? "+" : ""}${g3(q.v)}`}</T>}
            {i < 2 && <line x1={b} x2={b} y1={y + 26} y2={y + 44} stroke={INK} strokeDasharray="3 2" />}
          </g>
        );
      })}
      <line x1={X(0)} x2={X(0)} y1={8} y2={150} stroke={INK} strokeWidth={1.4} />
      <line x1={X0} x2={X1} y1={154} y2={154} stroke={INK} />
      {ticks.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={154} y2={158} stroke={INK} /><T x={X(v)} y={171}>{g3(v)}</T></g>)}
      <T x={X1} y={192} anchor="end" fill={DIM}>change of the temperature, K</T>
    </svg>
  );
}

export function ReturnPathFigure({ K, mark }: { K: Gain2; mark?: React.ReactNode }): JSX.Element {
  const a = returnPath(K, false), b = returnPath(K, true), all = [0, a.direct, a.net, b.direct, b.net];
  const pad = 0.08 * (Math.max(...all) - Math.min(...all)), lo = Math.min(...all) - pad, hi = Math.max(...all) + pad;
  return (
    <Frame id="return-path" mark={mark} caption={"What a valve does to the temperature once the other loop is closed, on one scale.  The valve moves and the temperature follows, first bar.  The composition moves too, so the composition loop "
      + "moves its own valve to bring it back, and that valve also acts on the temperature, second bar.  The sum is what the controller of the temperature sees.  In the natural pairing the return takes away part of the "
      + "effect and the loop is weaker.  In the swapped pairing the return is larger than the effect and opposite: the feed that cools the vessel on its own warms it once the other loop is closed, and a controller built on the first bar pushes the wrong way.  "
      + "The last bar over the first is one over the relative gain."}>
      <Panels min={270}>
        <Box><Text size="sm" fw={700} ta="center">{`Natural: the jacket raised by ${STEP_TJ_K} K`}</Text><Steps r={a} lo={lo} hi={hi} what="natural pairing" other="the feed valve" /></Box>
        <Box><Text size="sm" fw={700} ta="center">{`Swapped: the feed rate raised by ${g3((100 * STEP_F_KMOL_S) / BASE_F_KMOL_S)} %`}</Text><Steps r={b} lo={lo} hi={hi} what="swapped pairing" other="the jacket valve" /></Box>
      </Panels>
    </Frame>
  );
}
