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
  LinearAlgebraPlainFigures -- the plain-words schematics of chapters 1 and 6
  of `linear-algebra-without-pain` (DEV.md 4c C652, Vitor 2026-12-08: "MUITOS
  ESQUEMAS e explicar de forma tao simples que NUNCA MAIS SE ESQUECE").  One
  picture per idea, drawn before its equation, from SVG primitives.  Every
  number a figure shows comes from linearAlgebraPlainMath, never typed.
  Colours are theme variables only, so each figure reads in light and dark:
  green = the ground rises, red = the ground falls, orange = the step or the
  pretended bowl, blue = the true object, grey = what is not seen or is zero.
\*---------------------------------------------------------------------------*/

import type { ReactNode } from "react";
import { Box, Text } from "@mantine/core";

import {
  BFGS_A, BFGS_X0, bandPattern, bfgsOnQuadratic, contourPolylines, eigenDirections,
  murphreePattern, newtonStep1D, parabolaStep, tangentAt, type M2, type V2,
} from "./linearAlgebraPlainMath.js";

const INK = "var(--mantine-color-text)";
const DIM = "var(--mantine-color-dimmed)";
const BLUE = "var(--mantine-color-blue-6)";
const RED = "var(--mantine-color-red-7)";
const GREEN = "var(--mantine-color-green-7)";
const ORANGE = "var(--mantine-color-orange-7)";

const f1 = (v: number): string => (Math.round(v * 100) / 100).toString();
const f2 = (v: number): string => v.toFixed(2);
const pts = (p: V2[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

function Fig({ id, caption, w, h, children }: {
  id: string; caption: string; w: number; h: number; children: ReactNode;
}): JSX.Element {
  return (
    <Box data-diagram={id} style={{ maxWidth: 560 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={caption}
        style={{ display: "block", background: "var(--mantine-color-body)" }}
        fontFamily="sans-serif" fontSize={14} fill={INK}>
        {children}
      </svg>
      <Text size="xs" c="dimmed">{caption}</Text>
    </Box>
  );
}

const Arrow = ({ x1, y1, x2, y2, c = INK, w = 2.4, head = 9 }: {
  x1: number; y1: number; x2: number; y2: number; c?: string; w?: number; head?: number;
}): JSX.Element => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = (d: number): string => `${x2 - head * Math.cos(a + d)},${y2 - head * Math.sin(a + d)}`;
  return (
    <g stroke={c} fill="none" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <polyline points={`${hx(0.45)} ${x2},${y2} ${hx(-0.45)}`} />
    </g>
  );
};

const Dot = ({ x, y, c = INK, r = 4.5 }: { x: number; y: number; c?: string; r?: number }): JSX.Element =>
  <circle cx={x} cy={y} r={r} fill={c} stroke="var(--mantine-color-body)" strokeWidth={1.2} />;

/** A stick figure standing with its feet at (x, y). */
const Walker = ({ x, y, s = 1, c = INK }: { x: number; y: number; s?: number; c?: string }): JSX.Element => (
  <g stroke={c} strokeWidth={2.4 * s} fill="none" strokeLinecap="round">
    <circle cx={x} cy={y - 34 * s} r={5.5 * s} fill="var(--mantine-color-body)" />
    <line x1={x} y1={y - 28 * s} x2={x} y2={y - 14 * s} />
    <line x1={x} y1={y - 14 * s} x2={x - 6 * s} y2={y} />
    <line x1={x} y1={y - 14 * s} x2={x + 6 * s} y2={y} />
    <line x1={x - 8 * s} y1={y - 22 * s} x2={x + 8 * s} y2={y - 22 * s} />
  </g>
);

const Label = ({ x, y, t, c = INK, anchor = "middle", size = 14, weight }: {
  x: number; y: number; t: string; c?: string; anchor?: "start" | "middle" | "end"; size?: number; weight?: number;
}): JSX.Element => (
  <text x={x} y={y} textAnchor={anchor} fill={c} fontSize={size} fontWeight={weight}>{t}</text>
);

/** A label with a subscript: x_k. */
const SubLabel = ({ x, y, base, sub, c = INK, anchor = "middle", size = 14 }: {
  x: number; y: number; base: string; sub: string; c?: string; anchor?: "start" | "middle" | "end"; size?: number;
}): JSX.Element => (
  <text x={x} y={y} textAnchor={anchor} fill={c} fontSize={size}>
    {base}<tspan dy={4} fontSize={size * 0.7}>{sub}</tspan>
  </text>
);

// ---------------------------------------------------------------------------
// 1. Newton in one unknown
// ---------------------------------------------------------------------------

/** Newton in one unknown: the tangent at x meets zero at the next x. */
export function NewtonTangent1D(): JSX.Element {
  const f = (x: number): number => x * x - 2;
  const df = (x: number): number => 2 * x;
  const xk = 2, xn = newtonStep1D(f, df, xk), root = Math.sqrt(2);
  const tan = tangentAt(f, df, xk);
  const PX = (x: number): number => 50 + ((x - 0.8) / 1.6) * 450;
  const PY = (y: number): number => 190 - y * 42;
  const curve: V2[] = Array.from({ length: 61 }, (_, i) => { const x = 0.8 + (1.6 * i) / 60; return [PX(x), PY(f(x))] as V2; });
  return (
    <Fig id="newton-tangent-1d" w={560} h={270}
      caption="Newton in one unknown: the tangent at x_k meets zero at x_k+1, closer to the root; the slope f'(x) sets where it lands."
    >
      <line x1={30} y1={PY(0)} x2={540} y2={PY(0)} stroke={DIM} strokeWidth={1.5} />
      <path d={pts(curve)} fill="none" stroke={BLUE} strokeWidth={3} />
      <line x1={PX(2.3 - 1)} y1={PY(tan(1.3))} x2={PX(2.3)} y2={PY(tan(2.3))} stroke={ORANGE} strokeWidth={2.6} />
      <line x1={PX(xk)} y1={PY(0)} x2={PX(xk)} y2={PY(f(xk))} stroke={DIM} strokeWidth={1.4} strokeDasharray="4 4" />
      <Dot x={PX(xk)} y={PY(f(xk))} c={BLUE} r={6} />
      <Dot x={PX(xn)} y={PY(0)} c={ORANGE} r={6} />
      <Dot x={PX(root)} y={PY(0)} c={GREEN} r={6} />
      <Arrow x1={PX(xk) - 4} y1={PY(0) + 30} x2={PX(xn) + 4} y2={PY(0) + 30} c={ORANGE} />
      <SubLabel x={PX(xk)} y={PY(0) + 22} base="x" sub="k" />
      <SubLabel x={PX(xn)} y={PY(0) + 52} base="x" sub="k+1" c={ORANGE} />
      <Label x={PX(root)} y={PY(0) - 14} t="root" c={GREEN} weight={600} />
      <Label x={PX(xk) - 12} y={PY(f(xk)) - 12} t="f(x)" c={BLUE} anchor="end" weight={600} />
      <Label x={PX(2.1) + 6} y={PY(tan(2.1)) + 30} t="slope f'(x)" c={ORANGE} anchor="start" weight={600} />
      <Label x={PX(1.82)} y={PY(1.55)} t="tangent" c={ORANGE} anchor="end" size={12} />
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// 2-3. The Jacobian of a column as a grid
// ---------------------------------------------------------------------------

const N_TRAY = 5, CELL = 40, GX = 280, GY = 70;

function JacobianGrid({ id, caption, pattern, base, notes }: {
  id: string; caption: string; pattern: boolean[][]; base?: boolean[][]; notes: [string, string];
}): JSX.Element {
  const rows = Array.from({ length: N_TRAY }, (_, i) => i);
  return (
    <Fig id={id} w={560} h={330} caption={caption}>
      {/* the column, small, trays level with the rows of the grid */}
      <rect x={34} y={GY - 6} width={90} height={N_TRAY * CELL + 6} rx={10} fill="none" stroke={DIM} strokeWidth={2} />
      {rows.map((i) => (
        <g key={i}>
          <line x1={38} y1={GY + i * CELL + CELL / 2} x2={120} y2={GY + i * CELL + CELL / 2} stroke={INK} strokeWidth={2} />
          <Label x={79} y={GY + i * CELL + CELL / 2 - 5} t={`tray ${i + 1}`} size={11} c={DIM} />
        </g>))}
      <Label x={79} y={GY - 16} t="the column" size={12} c={DIM} />
      <Label x={GX + (N_TRAY * CELL) / 2} y={GY - 36} t="unknowns of tray j" weight={600} />
      <Label x={GX - 62} y={GY - 36} t="equations of tray i" weight={600} />
      {rows.map((j) => (
        <Label key={`c${j}`} x={GX + j * CELL + CELL / 2} y={GY - 10} t={`tray ${j + 1}`} size={10.5} c={DIM} />))}
      {rows.map((i) => (
        <Label key={`r${i}`} x={GX - 8} y={GY + i * CELL + CELL / 2 + 4} t={`tray ${i + 1}`} size={11} c={DIM} anchor="end" />))}
      {rows.map((i) => rows.map((j) => {
        const on = pattern[i]?.[j] === true;
        const isNew = on && base !== undefined && base[i]?.[j] !== true;
        return (
          <rect key={`${i}-${j}`} x={GX + j * CELL + 2} y={GY + i * CELL + 2} width={CELL - 4} height={CELL - 4} rx={5}
            fill={on ? (isNew ? ORANGE : BLUE) : "none"}
            stroke={on ? "none" : DIM} strokeWidth={1} strokeDasharray={on ? undefined : "3 3"} opacity={on ? 0.9 : 0.6} />
        );
      }))}
      <Label x={150} y={GY + N_TRAY * CELL + 28} t={notes[0]} anchor="start" size={13} />
      <Label x={150} y={GY + N_TRAY * CELL + 48} t={notes[1]} anchor="start" size={13} c={DIM} />
    </Fig>
  );
}

/** The Jacobian of a five-tray column as a grid of unknown-to-equation arrows: a band. */
export function JacobianGridBand(): JSX.Element {
  return (
    <JacobianGrid id="jacobian-grid-band" pattern={bandPattern(N_TRAY)}
      caption="The Jacobian of a five-tray column as a map: a filled cell means that tray's unknowns move that tray's equations; each tray sees itself and its two neighbours, so the filled cells form a band."
      notes={["blue: this unknown moves that equation", "empty cell: zero, no arrow, no cost"]} />
  );
}

/** The same grid with Murphree efficiency: the upper triangle fills in. */
export function JacobianGridMurphree(): JSX.Element {
  return (
    <JacobianGrid id="jacobian-grid-murphree" pattern={murphreePattern(N_TRAY)} base={bandPattern(N_TRAY)}
      caption="The same map with Murphree efficiency: the vapour leaving a tray depends on every tray below it, so the upper part of the grid fills in (orange) and the matrix is no longer a band."
      notes={["orange: new nonzeros, each tray's vapour sees every tray below", "blue: the band as before"]} />
  );
}

// ---------------------------------------------------------------------------
// 4. Fog on a hillside
// ---------------------------------------------------------------------------

/** A walker in fog sees only the ground at the feet: the slope says which way is down. */
export function FogHillside(): JSX.Element {
  const prof = (x: number): number => 70 + 150 * Math.sin((Math.PI / 2) * ((x - 40) / 480));
  const dprof = (x: number): number => 150 * (Math.PI / 2 / 480) * Math.cos((Math.PI / 2) * ((x - 40) / 480));
  const wx = 190, wy = prof(wx);
  const line: V2[] = Array.from({ length: 49 }, (_, i) => { const x = 40 + 10 * i; return [x, prof(x)] as V2; });
  const ground = `${pts(line)} L520 270 L40 270 Z`;
  const slope = dprof(wx), nrm = Math.hypot(1, slope);
  const ax = wx + (110 * 1) / nrm, ay = wy - 6 + (110 * slope) / nrm;
  return (
    <Fig id="fog-hillside" w={560} h={280}
      caption="Standing in fog on a hillside, only the ground at the feet is seen: it gives the slope, which says which way is down, and nothing about how far the bottom is.">
      <defs>
        <radialGradient id="fog-clear" cx={wx} cy={wy - 12} r={46} gradientUnits="userSpaceOnUse">
          <stop offset="0.6" stopColor="black" />
          <stop offset="1" stopColor="white" />
        </radialGradient>
        <mask id="fog-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={560} height={280}>
          <rect width={560} height={280} fill="url(#fog-clear)" />
        </mask>
      </defs>
      <path d={ground} fill={DIM} opacity={0.18} />
      <path d={pts(line)} fill="none" stroke={INK} strokeWidth={3} />
      <rect x={0} y={20} width={560} height={250} fill={DIM} opacity={0.62} mask="url(#fog-mask)" />
      <circle cx={wx} cy={wy - 12} r={46} fill="none" stroke={DIM} strokeWidth={1.4} strokeDasharray="4 4" />
      <Walker x={wx} y={wy} />
      <Arrow x1={wx + 8} y1={wy - 6} x2={ax} y2={ay} c={ORANGE} w={3.4} head={13} />
      <rect x={236} y={wy - 54} width={296} height={26} rx={6} fill="var(--mantine-color-body)" opacity={0.85} />
      <Label x={244} y={wy - 36} t="which way is down: the slope (gradient)" c={ORANGE} anchor="start" weight={600} />
      <Label x={wx} y={wy + 44} t="the small patch of ground seen" size={12} />
      <Label x={470} y={248} t="the valley bottom, in fog" size={12} c={DIM} />
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// 5. Narrow and wide valleys
// ---------------------------------------------------------------------------

/** A narrow valley takes a short step, a wide valley a long one: the curvature says how far. */
export function NarrowWideValley(): JSX.Element {
  const slope = 2;
  const panels = [
    { k: 10, title: "narrow valley", cx: 140 },
    { k: 1, title: "wide valley", cx: 420 },
  ].map((p) => ({ ...p, x0: slope / p.k, ...parabolaStep(p.k, 0, slope / p.k) }));
  const SX = 42, SY = 24, BASE = 214;
  return (
    <Fig id="narrow-wide-valley" w={560} h={306}
      caption="Same slope at the walker, different valleys: the step is minus slope divided by curvature, short where the valley is narrow (high curvature) and long where it is wide.">
      <defs>
        {panels.map((p, i) => (
          <clipPath key={i} id={`nwv-clip-${i}`}><rect x={p.cx - 130} y={50} width={260} height={BASE - 44} /></clipPath>))}
      </defs>
      {panels.map((p, i) => {
        const g = (x: number): number => 0.5 * p.k * x * x;
        const X = (x: number): number => p.cx + x * SX;
        const Y = (v: number): number => BASE - v * SY;
        const curve: V2[] = Array.from({ length: 81 }, (_, m) => { const x = -3 + (6 * m) / 80; return [X(x), Y(g(x))] as V2; });
        const xs = p.x0 + p.step;
        const tl = 0.7;
        return (
          <g key={i}>
            <Label x={p.cx} y={34} t={p.title} weight={700} />
            <g clipPath={`url(#nwv-clip-${i})`}>
              <path d={pts(curve)} fill="none" stroke={BLUE} strokeWidth={3} />
            </g>
            <line x1={p.cx - 130} y1={BASE} x2={p.cx + 130} y2={BASE} stroke={DIM} strokeWidth={1} />
            <line x1={X(p.x0 - tl)} y1={Y(g(p.x0) - p.slope * tl)} x2={X(p.x0 + tl)} y2={Y(g(p.x0) + p.slope * tl)} stroke={INK} strokeWidth={1.8} strokeDasharray="5 3" />
            <Dot x={X(p.x0)} y={Y(g(p.x0))} c={INK} r={6} />
            <Dot x={X(xs)} y={Y(g(xs))} c={GREEN} r={5} />
            <Arrow x1={X(p.x0)} y1={BASE + 24} x2={X(xs)} y2={BASE + 24} c={ORANGE} w={4} head={11} />
            <Label x={X((p.x0 + xs) / 2)} y={BASE + 46} t={`step ${f1(Math.abs(p.step))}`} c={ORANGE} weight={600} />
            <Label x={X(p.x0) + (i === 0 ? 22 : -14)} y={Y(g(p.x0)) - 14} t={`slope ${f1(p.slope)}`} size={12} anchor={i === 0 ? "start" : "end"} />
            <Label x={p.cx} y={BASE + 66} t={`curvature ${f1(p.curvature)}`} size={12} c={DIM} />
          </g>
        );
      })}
      <Label x={280} y={300} t="how far: the curvature (Hessian)" c={ORANGE} weight={700} />
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// 6. Bowl, saddle, ridge
// ---------------------------------------------------------------------------

const KIND_COL = { up: GREEN, down: RED, flat: DIM } as const;

/** Contours of a bowl, a saddle and a ridge, with their Hessians and eigen-directions. */
export function BowlSaddleRidgeContours(): JSX.Element {
  const cases: { title: string; A: M2; levels: number[]; verdict: string; cx: number }[] = [
    { title: "bowl", A: [[4, 1], [1, 3]], levels: [0.4, 1.2, 2.6], verdict: "all arrows rise", cx: 93 },
    { title: "saddle", A: [[1, 0], [0, -1]], levels: [-1.8, -0.7, 0, 0.7, 1.8], verdict: "one pair falls", cx: 280 },
    { title: "ridge", A: [[1, 0], [0, 0]], levels: [0.2, 0.8, 1.8], verdict: "one pair is flat", cx: 467 },
  ];
  const R = 70, EXT = 1.6, S = R / EXT, CY = 135;
  return (
    <Fig id="bowl-saddle-ridge" w={560} h={308}
      caption="Level lines of three 2 x 2 tables: a bowl (all eigen-directions rise), a saddle (one pair falls) and a ridge (one pair is flat); the arrows are the eigen-directions of the table.">
      <defs>
        {cases.map((c, i) => (<clipPath key={i} id={`bsr-clip-${i}`}><rect x={c.cx - R} y={CY - R} width={2 * R} height={2 * R} /></clipPath>))}
      </defs>
      {cases.map((c, i) => {
        const dirs = eigenDirections(c.A);
        return (
          <g key={c.title}>
            <Label x={c.cx} y={36} t={c.title} weight={700} size={16} />
            <rect x={c.cx - R} y={CY - R} width={2 * R} height={2 * R} fill="none" stroke={DIM} strokeWidth={1} opacity={0.5} />
            <g clipPath={`url(#bsr-clip-${i})`}>
              {c.levels.flatMap((lv) => contourPolylines(c.A, lv, EXT).map((pl, m) => (
                <path key={`${lv}-${m}`} d={pts(pl.map(([x, y]) => [c.cx + x * S, CY - y * S] as V2))} fill="none"
                  stroke={lv === 0 ? DIM : BLUE} strokeWidth={lv === 0 ? 1.4 : 1.8} strokeDasharray={lv === 0 ? "4 3" : undefined} opacity={0.8} />
              )))}
            </g>
            {dirs.map((d, m) => [1, -1].map((sg) => (
              <Arrow key={`${m}${sg}`} x1={c.cx} y1={CY} x2={c.cx + sg * d.dir[0] * 56} y2={CY - sg * d.dir[1] * 56}
                c={KIND_COL[d.kind]} w={3} head={10} />)))}
            <Dot x={c.cx} y={CY} c={INK} r={3.5} />
            <text x={c.cx - 38} y={CY + R + 30} fontFamily="monospace" fontSize={13}>{`[ ${c.A[0][0]}  ${c.A[0][1]} ]`}</text>
            <text x={c.cx - 38} y={CY + R + 47} fontFamily="monospace" fontSize={13}>{`[ ${c.A[1][0]}  ${c.A[1][1]} ]`}</text>
            <Label x={c.cx} y={CY + R + 68} t={c.verdict} size={12} c={DIM} />
          </g>
        );
      })}
      <g fontSize={11}>
        <Label x={190} y={300} t="green: ground rises" c={GREEN} />
        <Label x={300} y={300} t="red: falls" c={RED} />
        <Label x={380} y={300} t="grey: flat" c={DIM} />
      </g>
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// 7-8. The horse saddle and the pretend bowl
// ---------------------------------------------------------------------------

const SAD = 0.8;
const P3 = (x: number, y: number, z: number): V2 => [280 + 100 * x + 90 * y, 150 - 8 * y - 48 * z];
const saddleZ = (x: number, y: number): number => SAD * (y * y - x * x);
const range = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

function SaddleMesh(): JSX.Element {
  const ys = [-1.2, -0.6, 0.6, 1.2], xs = [-1.2, -0.6, 0.6, 1.2];
  return (
    <g fill="none" stroke={DIM} strokeWidth={1} opacity={0.45}>
      {ys.map((y) => <path key={`y${y}`} d={pts(range(-1.4, 1.4, 28).map((x) => P3(x, y, saddleZ(x, y))))} />)}
      {xs.map((x) => <path key={`x${x}`} d={pts(range(-1.4, 1.4, 28).map((y) => P3(x, y, saddleZ(x, y))))} />)}
    </g>
  );
}

/** A horse saddle: down to the sides, up front and back. */
export function HorseSaddle(): JSX.Element {
  const alongX = pts(range(-1.4, 1.4, 40).map((x) => P3(x, 0, saddleZ(x, 0))));
  const alongY = pts(range(-1.4, 1.4, 40).map((y) => P3(0, y, saddleZ(0, y))));
  const onX = (x0: number, x1: number): [V2, V2] => [P3(x0, 0, saddleZ(x0, 0)), P3(x1, 0, saddleZ(x1, 0))];
  const onY = (y0: number, y1: number): [V2, V2] => [P3(0, y0, saddleZ(0, y0)), P3(0, y1, saddleZ(0, y1))];
  const cen = P3(0, 0, 0);
  const ends = { r: P3(1.4, 0, saddleZ(1.4, 0)), l: P3(-1.4, 0, saddleZ(-1.4, 0)), b: P3(0, 1.4, saddleZ(0, 1.4)), f: P3(0, -1.4, saddleZ(0, -1.4)) };
  return (
    <Fig id="horse-saddle" w={560} h={270}
      caption="A horse saddle: from the centre the ground falls to both sides and rises to the front and the back, so the slope alone does not say whether this is a bottom.">
      <SaddleMesh />
      <path d={alongX} fill="none" stroke={RED} strokeWidth={3.4} />
      <path d={alongY} fill="none" stroke={GREEN} strokeWidth={3.4} />
      {([[0.7, 1.15], [-0.7, -1.15]] as V2[]).map(([a, b], i) => {
        const [p, q] = onX(a, b);
        return <Arrow key={`d${i}`} x1={p[0]} y1={p[1] + 16} x2={q[0]} y2={q[1] + 16} c={RED} w={3} head={11} />;
      })}
      {([[0.7, 1.15], [-0.7, -1.15]] as V2[]).map(([a, b], i) => {
        const [p, q] = onY(a, b);
        return <Arrow key={`u${i}`} x1={p[0]} y1={p[1] - 14} x2={q[0]} y2={q[1] - 14} c={GREEN} w={3} head={11} />;
      })}
      <Dot x={cen[0]} y={cen[1]} c={INK} r={6} />
      <Label x={ends.r[0] + 4} y={ends.r[1] + 30} t="down" c={RED} anchor="start" weight={600} />
      <Label x={ends.l[0] - 4} y={ends.l[1] + 30} t="down" c={RED} anchor="end" weight={600} />
      <Label x={ends.b[0] + 6} y={ends.b[1] - 22} t="up (back)" c={GREEN} anchor="start" weight={600} />
      <Label x={ends.f[0] - 6} y={ends.f[1] - 22} t="up (front)" c={GREEN} anchor="end" weight={600} />
      <Label x={280} y={262} t="a horse saddle" c={DIM} size={13} />
    </Fig>
  );
}

/** The pretend bowl drawn over a saddle: every step goes down. */
export function PretendBowlOverSaddle(): JSX.Element {
  const xw = 0.6, zw = saddleZ(xw, 0);
  const alongX = pts(range(-1.4, 1.4, 40).map((x) => P3(x, 0, saddleZ(x, 0))));
  const w = P3(xw, 0, zw);
  //  The bowl touches the ground at the walker with the walker's own slope, and its bottom is one step ahead.
  const step = 0.55;
  const slope = (saddleZ(xw + 1e-4, 0) - saddleZ(xw - 1e-4, 0)) / 2e-4;
  const bowlZ = (x: number): number => zw + slope * (x - xw) - (slope / step) * (x - xw) ** 2 / 2;
  const bottom: V2 = P3(xw + step, 0, bowlZ(xw + step));
  const bowl = pts(range(xw - 0.35, xw + 2 * step, 40).map((x) => P3(x, 0, bowlZ(x))));
  return (
    <Fig id="pretend-bowl" w={560} h={270}
      caption="The pretend bowl: the walker's slope and a bowl-shaped curvature choose the step, which goes down the bowl; the real ground may fall further, and is checked at the end.">
      <SaddleMesh />
      <path d={alongX} fill="none" stroke={RED} strokeWidth={3} opacity={0.9} />
      <path d={pts(range(-1.4, 1.4, 40).map((y) => P3(xw, y, saddleZ(xw, y))))} fill="none" stroke={GREEN} strokeWidth={3} opacity={0.9} />
      <path d={bowl} fill="none" stroke={ORANGE} strokeWidth={3} strokeDasharray="7 5" />
      <Arrow x1={w[0]} y1={w[1]} x2={bottom[0]} y2={bottom[1] - 2} c={ORANGE} w={4} head={12} />
      <Dot x={w[0]} y={w[1]} c={INK} r={6.5} />
      <Dot x={bottom[0]} y={bottom[1]} c={ORANGE} r={5} />
      <line x1={w[0] - 5} y1={w[1] - 6} x2={w[0] - 50} y2={w[1] - 40} stroke={INK} strokeWidth={1.2} />
      <Label x={w[0] - 54} y={w[1] - 44} t="walker" anchor="end" weight={600} />
      <Label x={bottom[0] + 14} y={bottom[1] + 18} t="bottom of the pretend bowl" c={ORANGE} anchor="start" size={12} />
      <Label x={280} y={262} t="the pretend bowl chooses the step" c={ORANGE} weight={700} />
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// 9. The mountain pass
// ---------------------------------------------------------------------------

/** A walker stopped on a mountain pass: flat ground, but not the bottom. */
export function MountainPassWalker(): JSX.Element {
  const h = (u: number): number =>
    0.3 + Math.exp(-(((u + 1.3) / 0.7) ** 2)) + Math.exp(-(((u - 1.3) / 0.7) ** 2)) - 0.9 * Math.exp(-(((u - 3.4) / 0.6) ** 2));
  const X = (u: number): number => 20 + ((u + 3) / 7.5) * 350;
  const Y = (v: number): number => 196 - v * 92;
  const us = range(-3, 4.5, 150);
  const prof = us.map((u) => [X(u), Y(h(u))] as V2);
  let ub = 2.5;
  for (const u of us) if (u > 2.5 && h(u) < h(ub)) ub = u;
  const walkerY = Y(h(0));
  // across the pass: the same point is the top of a hump
  const cx = 470, hump = range(-1.2, 1.2, 40).map((v) => [cx + v * 70, walkerY + 55 * v * v] as V2);
  return (
    <Fig id="mountain-pass" w={560} h={300}
      caption="A walker stopped on a mountain pass: along the ridge the ground is flat under the feet and dips between two peaks, across the pass it is a hump falling to both sides; flat as at a bottom, but not a bottom, and the true bottom lies further on.">
      <Label x={195} y={22} t="along the ridge" weight={700} />
      <Label x={cx} y={22} t="across the pass" weight={700} />
      <line x1={392} y1={34} x2={392} y2={270} stroke={DIM} strokeWidth={1} strokeDasharray="3 4" opacity={0.6} />
      <path d={`${pts(prof)} L${X(4.5)} 270 L${X(-3)} 270 Z`} fill={DIM} opacity={0.18} />
      <path d={pts(prof)} fill="none" stroke={INK} strokeWidth={3} />
      <Label x={X(-1.3)} y={Y(h(-1.3)) - 12} t="peak" c={DIM} size={13} />
      <Label x={X(1.3)} y={Y(h(1.3)) - 12} t="peak" c={DIM} size={13} />
      <line x1={X(-0.9)} y1={walkerY} x2={X(0.9)} y2={walkerY} stroke={ORANGE} strokeWidth={3} strokeDasharray="7 4" />
      <Walker x={X(0)} y={walkerY} />
      <Label x={X(0)} y={walkerY + 26} t="flat here too" c={ORANGE} weight={700} />
      <Dot x={X(ub)} y={Y(h(ub))} c={GREEN} r={7} />
      <Label x={X(ub)} y={Y(h(ub)) + 30} t="the true bottom" c={GREEN} weight={700} />
      <Arrow x1={X(0.5)} y1={walkerY + 40} x2={X(ub) - 14} y2={Y(h(ub)) + 12} c={DIM} w={2} head={9} />
      <path d={`M${cx - 84} 270 L${cx - 84} ${hump[0]?.[1] ?? 0} ${pts(hump).replace("M", "L")} L${cx + 84} ${hump[hump.length - 1]?.[1] ?? 0} L${cx + 84} 270 Z`} fill={DIM} opacity={0.18} />
      <path d={pts(hump)} fill="none" stroke={INK} strokeWidth={3} />
      <line x1={cx - 50} y1={walkerY} x2={cx + 50} y2={walkerY} stroke={ORANGE} strokeWidth={3} strokeDasharray="7 4" />
      <Walker x={cx} y={walkerY} />
      <Arrow x1={cx - 40} y1={walkerY + 30} x2={cx - 70} y2={walkerY + 62} c={RED} w={3.4} head={11} />
      <Arrow x1={cx + 40} y1={walkerY + 30} x2={cx + 70} y2={walkerY + 62} c={RED} w={3.4} head={11} />
      <Label x={cx} y={walkerY + 90} t="falls to both sides" c={RED} weight={600} size={13} />
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// 10. The final look around
// ---------------------------------------------------------------------------

/** The final check: up in every direction is a minimum; down in one is a saddle. */
export function LookAround(): JSX.Element {
  const panels = [
    { title: "minimum", cx: 140, ew: "up" as const, verdict: "up in every direction: the bottom" },
    { title: "saddle", cx: 420, ew: "down" as const, verdict: "down in one direction: not the answer" },
  ];
  const cy = 120, L = 64;
  const colOf = (k: "up" | "down"): string => (k === "up" ? GREEN : RED);
  return (
    <Fig id="look-around" w={560} h={262}
      caption="The final check: at the stopping point, look at the real ground in every direction; up everywhere is a minimum, down in any direction is a saddle.">
      {panels.map((p) => (
        <g key={p.title}>
          <Label x={p.cx} y={30} t={p.title} weight={700} size={16} />
          <circle cx={p.cx} cy={cy} r={L + 4} fill="none" stroke={DIM} strokeWidth={1} strokeDasharray="3 4" opacity={0.6} />
          {([[1, 0], [-1, 0]] as V2[]).map(([dx, dy], i) => (
            <Arrow key={`e${i}`} x1={p.cx + dx * 8} y1={cy} x2={p.cx + dx * L} y2={cy + dy * L} c={colOf(p.ew)} w={4} head={12} />))}
          {([[0, 1], [0, -1]] as V2[]).map(([dx, dy], i) => (
            <Arrow key={`n${i}`} x1={p.cx} y1={cy + dy * 8} x2={p.cx + dx * L} y2={cy - dy * L} c={GREEN} w={4} head={12} />))}
          <Dot x={p.cx} y={cy} c={INK} r={6} />
          <Label x={p.cx + L + 10} y={cy + 5} t={p.ew} c={colOf(p.ew)} anchor="start" size={12} weight={600} />
          <Label x={p.cx - L - 10} y={cy + 5} t={p.ew} c={colOf(p.ew)} anchor="end" size={12} weight={600} />
          <Label x={p.cx + 14} y={cy - L - 8} t="up" c={GREEN} anchor="start" size={12} weight={600} />
          <Label x={p.cx + 14} y={cy + L + 18} t="up" c={GREEN} anchor="start" size={12} weight={600} />
          <Label x={p.cx} y={cy + L + 48} t={p.verdict} size={13} />
        </g>))}
      <Label x={280} y={254} t="the final check: look at the real ground" c={ORANGE} weight={700} />
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// 11. The bridge
// ---------------------------------------------------------------------------

/** f, its gradient, and the Jacobian of the gradient, which is the Hessian. */
export function HessianBridge(): JSX.Element {
  const boxes = [
    { x: 14, w: 120, t: ["f", "one number"], c: BLUE },
    { x: 190, w: 130, t: ["gradient", "n numbers:", "which way"], c: GREEN },
    { x: 372, w: 190, t: ["Hessian", "= Jacobian of the gradient", "n x n numbers: how far"], c: ORANGE },
  ];
  return (
    <Fig id="hessian-bridge" w={569} h={210}
      caption="The Hessian is the Jacobian of the gradient: differentiate the one number f once for the direction, differentiate that once more for the distance.">
      {boxes.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={36} width={b.w} height={92} rx={12} fill="none" stroke={b.c} strokeWidth={3} />
          {b.t.map((line, m, a) => (
            <Label key={m} x={b.x + b.w / 2} y={82 + (m - (a.length - 1) / 2) * 20 + 4} t={line} size={m === 0 ? 15 : 12.5}
              weight={m === 0 ? 700 : 400} c={m === 0 ? b.c : INK} />))}
        </g>))}
      <Arrow x1={138} y1={82} x2={184} y2={82} w={3.4} head={11} />
      <Arrow x1={326} y1={82} x2={366} y2={82} w={3.4} head={11} />
      <Label x={161} y={68} t="d/dx" size={12} c={DIM} />
      <Label x={346} y={68} t="d/dx" size={12} c={DIM} />
      <path d="M190 150 L190 160 L562 160 L562 150" fill="none" stroke={INK} strokeWidth={2} />
      <Label x={376} y={188} t="Newton on the gradient = optimisation" weight={700} />
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// 12. BFGS learns the bowl
// ---------------------------------------------------------------------------

/** The true bowl and the bowl BFGS has learnt after 0, 1 and 2 steps. */
export function BfgsLearnsBowl(): JSX.Element {
  const run = bfgsOnQuadratic(BFGS_A, BFGS_X0, 2);
  const panels: { title: string; M: M2; learnt: boolean; cx: number }[] = [
    { title: "true bowl A", M: BFGS_A, learnt: false, cx: 70 },
    { title: "0 steps", M: run.B[0] ?? BFGS_A, learnt: true, cx: 210 },
    { title: "1 step", M: run.B[1] ?? BFGS_A, learnt: true, cx: 350 },
    { title: "2 steps", M: run.B[2] ?? BFGS_A, learnt: true, cx: 490 },
  ];
  const levels = [0.3, 0.9, 1.8], R = 58, EXT = 1.5, S = R / EXT, CY = 110;
  return (
    <Fig id="bfgs-learns-bowl" w={560} h={230}
      caption="BFGS learns the bowl from the steps it walks, starting from circles (B = I): after one step the bowl is right along the walked direction, after two it equals the true A.">
      <defs>
        {panels.map((p, i) => (<clipPath key={i} id={`bfgs-clip-${i}`}><rect x={p.cx - R} y={CY - R} width={2 * R} height={2 * R} /></clipPath>))}
      </defs>
      {panels.map((p, i) => (
        <g key={p.title}>
          <Label x={p.cx} y={24} t={p.title} weight={700} />
          <rect x={p.cx - R} y={CY - R} width={2 * R} height={2 * R} fill="none" stroke={DIM} strokeWidth={1} opacity={0.5} />
          <g clipPath={`url(#bfgs-clip-${i})`}>
            {p.learnt && levels.flatMap((lv) => contourPolylines(BFGS_A, lv, EXT).map((pl, m) => (
              <path key={`a${lv}-${m}`} d={pts(pl.map(([x, y]) => [p.cx + x * S, CY - y * S] as V2))} fill="none" stroke={DIM} strokeWidth={1.4} strokeDasharray="4 3" />)))}
            {levels.flatMap((lv) => contourPolylines(p.M, lv, EXT).map((pl, m) => (
              <path key={`b${lv}-${m}`} d={pts(pl.map(([x, y]) => [p.cx + x * S, CY - y * S] as V2))} fill="none" stroke={p.learnt ? ORANGE : BLUE} strokeWidth={2.2} />)))}
          </g>
          {!p.learnt && run.x.map(([x, y], m) => <Dot key={m} x={p.cx + x * S} y={CY - y * S} c={INK} r={3.5} />)}
          <text x={p.cx - 40} y={CY + R + 22} fontFamily="monospace" fontSize={12}>{`[ ${f2(p.M[0][0])} ${f2(p.M[0][1])} ]`}</text>
          <text x={p.cx - 40} y={CY + R + 38} fontFamily="monospace" fontSize={12}>{`[ ${f2(p.M[1][0])} ${f2(p.M[1][1])} ]`}</text>
        </g>))}
      <Label x={70} y={CY + R + 58} t="dots: the walked points" size={11} c={DIM} />
      <Label x={350} y={CY + R + 58} t="orange: learnt B   dashed: true A" size={11} c={DIM} />
    </Fig>
  );
}
