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
  QuasiNewtonFigures -- the schematics of the chapter "Quasi-Newton methods:
  DFP and BFGS" (C641; DEV.md 4c C652 rule: one picture before each equation).

  Every figure is inline SVG from primitives: no hex colour, only Mantine
  colour variables, so the pictures follow the light and the dark theme.  A
  figure never carries a meaning in colour alone: DFP is drawn dashed and
  labelled, BFGS solid and labelled, the true bowl dotted and labelled.  The
  numbers a figure draws come from quasiNewtonMath.ts (origin: page); a figure
  that is a sketch of an idea and not a computation says so in its caption.
\*---------------------------------------------------------------------------*/

import {
  bfgsPieces, contourSegments, ellipsePoints, matSub, relativeError, secantIterates, shapeOf, workedExample,
  A_EXAMPLE,
  type Fn, type Mat, type QnRun, type Vec,
} from "./quasiNewtonMath.js";

const TEXT = "var(--mantine-color-text)";
const DIM = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-gray-5)";
const BLUE = "var(--mantine-color-blue-6)";
const ORANGE = "var(--mantine-color-orange-6)";
const TEAL = "var(--mantine-color-teal-6)";
const RED = "var(--mantine-color-red-6)";
const FOG = "var(--mantine-color-gray-3)";

const f2 = (v: number, d = 2): string => v.toFixed(d).replace("-", "−");

function Svg({ id, label, w, h, children }: { id: string; label: string; w: number; h: number; children: React.ReactNode }): JSX.Element {
  return (
    <svg data-diagram={id} viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={label}
      style={{ maxWidth: w, display: "block", fontFamily: "inherit" }}>
      {children}
    </svg>
  );
}

function T({ x, y, children, size = 11, anchor = "start", color = TEXT, weight }: {
  x: number; y: number; children: React.ReactNode; size?: number; anchor?: "start" | "middle" | "end"; color?: string; weight?: number;
}): JSX.Element {
  return <text x={x} y={y} fontSize={size} textAnchor={anchor} fill={color} fontWeight={weight}>{children}</text>;
}

/** A line with an arrowhead drawn from primitives (no marker ids to collide). */
function Arrow({ x1, y1, x2, y2, color = TEXT, width = 1.8, dash }: {
  x1: number; y1: number; x2: number; y2: number; color?: string; width?: number; dash?: string;
}): JSX.Element {
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, hl = 8, hw = 3.6;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={width} strokeDasharray={dash} />
      <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={color} />
    </g>
  );
}

/** Data-to-pixel map for a panel. */
function frame(x0: number, y0: number, w: number, h: number, box: [number, number, number, number]) {
  const [a, b, c, d] = box;
  return {
    px: (x: number): number => x0 + ((x - a) / (b - a)) * w,
    py: (y: number): number => y0 + h - ((y - c) / (d - c)) * h,
  };
}

const polyline = (pts: [number, number][]): string => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

// ---- 1. the walker in the fog ------------------------------------------------------------------------

/** The walker feels the valley: the slope at the feet says which way is down; two slopes, a step
 *  apart, say how fast the slope changes (the curvature). */
export function WalkerFeelsValley(): JSX.Element {
  const W = 700, H = 244;
  const g = (t: number): number => 0.5 * t * t;       // the ground: a valley
  const L = frame(20, 20, 300, 150, [-2.4, 2.4, -0.2, 3.1]);
  const R = frame(370, 20, 300, 150, [-2.4, 2.4, -0.2, 3.1]);
  const curve = (F: ReturnType<typeof frame>): string => polyline(Array.from({ length: 49 }, (_, i) => { const t = -2.4 + (4.8 * i) / 48; return [F.px(t), F.py(g(t))] as [number, number]; }));
  const tan = (F: ReturnType<typeof frame>, t: number, half: number, color: string): JSX.Element => (
    <line x1={F.px(t - half)} y1={F.py(g(t) - t * half)} x2={F.px(t + half)} y2={F.py(g(t) + t * half)} stroke={color} strokeWidth={2.4} />
  );
  const walker = (F: ReturnType<typeof frame>, t: number): JSX.Element => (
    <g>
      <circle cx={F.px(t)} cy={F.py(g(t)) - 26} r={4.5} fill={TEXT} />
      <line x1={F.px(t)} y1={F.py(g(t)) - 21} x2={F.px(t)} y2={F.py(g(t)) - 7} stroke={TEXT} strokeWidth={2} />
      <line x1={F.px(t)} y1={F.py(g(t)) - 7} x2={F.px(t) - 5} y2={F.py(g(t))} stroke={TEXT} strokeWidth={2} />
      <line x1={F.px(t)} y1={F.py(g(t)) - 7} x2={F.px(t) + 5} y2={F.py(g(t))} stroke={TEXT} strokeWidth={2} />
    </g>
  );
  return (
    <Svg id="walker-feels-valley" label="A walker in fog sees only the ground at the feet. The slope there says which way is down. Two slopes, a step apart, say how fast the slope changes." w={W} h={H}>
      <T x={20} y={14} size={12} weight={700}>One look: only the slope</T>
      <polyline points={curve(L)} fill="none" stroke={DIM} strokeWidth={2} />
      {/* the fog: everything but a patch around the feet */}
      <rect x={20} y={20} width={L.px(1.15) - 36 - 20} height={150} fill={FOG} opacity={0.75} />
      <rect x={L.px(1.15) + 36} y={20} width={320 - (L.px(1.15) + 36)} height={150} fill={FOG} opacity={0.75} />
      <T x={26} y={40} size={10} color={DIM}>fog</T>
      {tan(L, 1.15, 0.55, BLUE)}
      {walker(L, 1.15)}
      <Arrow x1={L.px(1.15) - 3} y1={L.py(g(1.15)) + 18} x2={L.px(1.15) - 64} y2={L.py(g(1.15)) + 18 + 18} color={BLUE} />
      <T x={20} y={204} size={11}>The slope under the feet says WHICH WAY is down.</T>
      <T x={20} y={220} size={11} color={DIM}>It does not say how far the bottom is.</T>
      <T x={370} y={14} size={12} weight={700}>Two looks, one step apart: the slope changed</T>
      <polyline points={curve(R)} fill="none" stroke={DIM} strokeWidth={2} />
      {tan(R, 0.5, 0.7, TEAL)}
      {tan(R, 1.5, 0.7, ORANGE)}
      {walker(R, 0.5)}
      <circle cx={R.px(1.5)} cy={R.py(g(1.5))} r={3.5} fill={ORANGE} />
      <Arrow x1={R.px(0.5)} y1={R.py(0) + 14} x2={R.px(1.5)} y2={R.py(0) + 14} color={TEXT} />
      <T x={(R.px(0.5) + R.px(1.5)) / 2} y={R.py(0) + 29} anchor="middle" size={11}>distance walked</T>
      <T x={370} y={204} size={11}>Slope after minus slope before, divided by the distance walked:</T>
      <T x={370} y={220} size={11} color={DIM}>that is the CURVATURE, and it says how far the bottom is.</T>
    </Svg>
  );
}

// ---- 2. one variable: the chord of the slope ------------------------------------------------------------

/** The slope f'(x) = x^3 of f = x^4/4 as a curve; the chord between the slopes at 1 and 2 has the
 *  slope B = 7, the average curvature along the step, between the tangents' 3 and 12. */
export function SecantChord(): JSX.Element {
  const W = 780, H = 270;
  const F = frame(60, 20, 330, 200, [0, 2.4, 0, 11]);
  const df = (x: number): number => x * x * x;
  const row = secantIterates(1, 2, 1)[0]!;
  const curve = polyline(Array.from({ length: 61 }, (_, i) => { const x = (2.4 * i) / 60; return [F.px(x), F.py(df(x))] as [number, number]; }));
  const tangent = (x: number, half: number, color: string): JSX.Element => {
    const m = 3 * x * x;
    return <line x1={F.px(x - half)} y1={F.py(df(x) - m * half)} x2={F.px(x + half)} y2={F.py(df(x) + m * half)} stroke={color} strokeWidth={1.6} strokeDasharray="5 4" />;
  };
  // the chord extended to the axis: the next point of the secant iteration
  const x1 = 1, x2 = 2, B = row.B;
  return (
    <Svg id="secant-chord" label="The slope of f against x is a curve. A chord between the slopes at x equal 1 and x equal 2 has slope 7, between the tangent slopes 3 and 12. A Newton step with the chord goes from 2 to 0.857." w={W} h={H}>
      <line x1={F.px(0)} y1={F.py(0)} x2={F.px(2.4)} y2={F.py(0)} stroke={GRID} />
      <line x1={F.px(0)} y1={F.py(0)} x2={F.px(0)} y2={F.py(11)} stroke={GRID} />
      <T x={F.px(2.4)} y={F.py(0) + 16} anchor="end" size={11}>position x</T>
      <T x={F.px(0) + 6} y={F.py(11) + 4} size={11}>slope of the ground, f'(x)</T>
      <polyline points={curve} fill="none" stroke={DIM} strokeWidth={2.2} />
      {tangent(x1, 0.5, TEAL)}
      {tangent(x2, 0.35, ORANGE)}
      <line x1={F.px(x1 - 0.55)} y1={F.py(df(x1) - B * 0.55)} x2={F.px(x2 + 0.2)} y2={F.py(df(x2) + B * 0.2)} stroke={BLUE} strokeWidth={2.4} />
      <circle cx={F.px(x1)} cy={F.py(df(x1))} r={4} fill={TEXT} />
      <circle cx={F.px(x2)} cy={F.py(df(x2))} r={4} fill={TEXT} />
      <circle cx={F.px(row.next)} cy={F.py(0)} r={4.5} fill="none" stroke={BLUE} strokeWidth={2} />
      <T x={F.px(row.next) + 7} y={F.py(0) + 18} size={11} color={BLUE}>x = {f2(row.next, 3)}</T>
      <T x={F.px(x1) - 8} y={F.py(df(x1)) - 8} anchor="end" size={11}>slope {f2(df(x1), 0)} at x = {f2(x1, 0)}</T>
      <T x={F.px(x2) - 8} y={F.py(df(x2)) - 8} anchor="end" size={11}>slope {f2(df(x2), 0)} at x = {f2(x2, 0)}</T>
      <T x={410} y={52} size={12} weight={700} color={BLUE}>chord: B = ({f2(df(x2), 0)} − {f2(df(x1), 0)}) / ({f2(x2, 0)} − {f2(x1, 0)}) = {f2(B, 0)}</T>
      <T x={410} y={74} size={11} color={TEAL}>true curvature at x = 1: {f2(3 * x1 * x1, 0)} (dashed)</T>
      <T x={410} y={92} size={11} color={ORANGE}>true curvature at x = 2: {f2(3 * x2 * x2, 0)} (dashed)</T>
      <T x={410} y={118} size={11}>The chord is the AVERAGE curvature along the step.</T>
      <T x={410} y={136} size={11}>Newton with it, from x = 2, lands on</T>
      <T x={410} y={152} size={11}>x = 2 − 8/7 = {f2(row.next, 3)} (circle on the axis).</T>
      <T x={410} y={178} size={11} color={DIM}>The ground f is x⁴/4, so f'(x) = x³ and f''(x) = 3x².</T>
    </Svg>
  );
}

// ---- 3. the secant condition as a picture -----------------------------------------------------------------

/** The secant condition: the step s in position, the change y of the slope vector, the matrix B that
 *  turns the one into the other; and the sign test s'y > 0 as a rising or a falling slope. */
export function SecantCondition(): JSX.Element {
  const W = 790, H = 250;
  const s: Vec = [1.2, 0.7];      // a sketch, not a case
  const y: Vec = [1.6, 0.4];
  const P = frame(20, 30, 190, 150, [0, 3, 0, 3]);
  const Q = frame(250, 30, 190, 150, [0, 3, 0, 3]);
  const o = [0.6, 0.6];
  return (
    <Svg id="secant-condition" label="The step s moves the point; the gradient changes by y; the matrix B turns s into y. On the right: a slope that rises along the step (s'y positive, a bowl) and one that falls (s'y negative, a crest)." w={W} h={H}>
      <T x={20} y={18} size={12} weight={700}>1. the step s (where we moved)</T>
      <rect x={20} y={30} width={190} height={150} fill="none" stroke={GRID} />
      <circle cx={P.px(o[0]!)} cy={P.py(o[1]!)} r={3.5} fill={TEXT} />
      <Arrow x1={P.px(o[0]!)} y1={P.py(o[1]!)} x2={P.px(o[0]! + s[0]!)} y2={P.py(o[1]! + s[1]!)} color={BLUE} />
      <T x={P.px(o[0]! + s[0]! / 2)} y={P.py(o[1]! + s[1]! / 2) + 18} size={12} color={BLUE} anchor="middle">s</T>
      <T x={20} y={198} size={11} color={DIM}>a vector: how far each variable moved</T>
      <T x={250} y={18} size={12} weight={700}>2. the change of slope y</T>
      <rect x={250} y={30} width={190} height={150} fill="none" stroke={GRID} />
      <Arrow x1={Q.px(0.6)} y1={Q.py(0.6)} x2={Q.px(0.6 + 0.9 * y[0]!)} y2={Q.py(0.6 + 0.9 * y[1]!)} color={ORANGE} />
      <T x={Q.px(0.6 + 0.45 * y[0]!)} y={Q.py(0.6 + 0.45 * y[1]!) + 18} size={12} color={ORANGE} anchor="middle">y</T>
      <T x={250} y={198} size={11} color={DIM}>slope after minus slope before</T>
      <T x={220} y={106} size={20} anchor="middle" color={TEXT}>→</T>
      <T x={220} y={124} size={11} anchor="middle" color={TEXT}>B</T>
      <T x={20} y={226} size={12} weight={700}>The secant condition: the new B must turn s into y, B s = y.</T>
      <T x={20} y={243} size={11} color={DIM}>(In one variable this is "curvature × distance = change of slope".)</T>
      <T x={480} y={18} size={12} weight={700}>3. slope along the step</T>
      <line x1={480} y1={50} x2={680} y2={50} stroke={GRID} strokeDasharray="3 3" />
      <T x={480} y={44} size={10} color={DIM}>zero slope</T>
      <line x1={490} y1={95} x2={560} y2={65} stroke={TEAL} strokeWidth={2.6} />
      <T x={565} y={64} size={11} color={TEAL}>rises: s'y &gt; 0, a bowl</T>
      <line x1={490} y1={150} x2={560} y2={180} stroke={RED} strokeWidth={2.6} strokeDasharray="6 4" />
      <T x={565} y={182} size={11} color={RED}>falls: s'y &lt; 0, a crest</T>
      <T x={480} y={214} size={11}>A bowl needs the slope to GROW along the step.</T>
      <T x={480} y={230} size={11} color={DIM}>If it falls, no bowl can obey B s = y.</T>
    </Svg>
  );
}

// ---- 4. the anatomy of one update ----------------------------------------------------------------------

/** A curvature matrix drawn as its shape: the contour z'Mz = 1 (an ellipse, or two lines where one
 *  direction has no curvature), over the true bowl (dotted). */
function Bowl({ cx, cy, half, M, color, dash, truth, c = 1, reach = 1.4 }: {
  cx: number; cy: number; half: number; M: Mat; color: string; dash?: string; truth?: Mat; c?: number; reach?: number;
}): JSX.Element {
  const k = half / 1.15;                         // data unit -> px
  const sh = shapeOf(M);
  let shape: JSX.Element | null = null;
  if (sh.kind === "ellipse") {
    shape = <polyline points={polyline(ellipsePoints(M, c).map((p) => [cx + k * p[0]!, cy - k * p[1]!] as [number, number]))} fill="none" stroke={color} strokeWidth={2.2} strokeDasharray={dash} />;
  } else if (sh.kind === "lines") {
    const v = sh.vec[0]!;                         // the direction WITH curvature; the lines run along the other
    const off = Math.sqrt(c / sh.lam[0]);
    const d = [-v[1]!, v[0]!];
    shape = (
      <g>
        {[-1, 1].map((sg) => (
          <line key={sg} x1={cx + k * (sg * off * v[0]! - reach * d[0]!)} y1={cy - k * (sg * off * v[1]! - reach * d[1]!)}
            x2={cx + k * (sg * off * v[0]! + reach * d[0]!)} y2={cy - k * (sg * off * v[1]! + reach * d[1]!)} stroke={color} strokeWidth={2.2} strokeDasharray={dash} />
        ))}
      </g>
    );
  }
  return (
    <g>
      {truth && <polyline points={polyline(ellipsePoints(truth, c).map((p) => [cx + k * p[0]!, cy - k * p[1]!] as [number, number]))} fill="none" stroke={DIM} strokeWidth={1.4} strokeDasharray="1.5 3.5" />}
      {shape}
    </g>
  );
}

/** One BFGS update on the first step of the worked example, as three pictures: the old bowl, the bowl
 *  with what it said along the step removed (it is flat along the line at right angles to s, and
 *  uncut along s), and the new bowl with the measured curvature written in. */
export function UpdateAnatomy(): JSX.Element {
  const W = 780, H = 250;
  const st = workedExample("bfgs")[0]!;
  const B0: Mat = [[1, 0], [0, 1]];
  const { removed } = bfgsPieces(B0, st.s, st.y);
  const mid = matSub(B0, removed);
  const half = 62, cy = 108;
  const xs = [105, 390, 675];
  const sd = [st.s[0]! / Math.hypot(st.s[0]!, st.s[1]!), st.s[1]! / Math.hypot(st.s[0]!, st.s[1]!)];
  return (
    <Svg id="update-anatomy" label="One BFGS update in three pictures: the old bowl, the old bowl with what it said along the step removed, and the new bowl with the measured curvature written in. The true bowl is dotted." w={W} h={H}>
      {xs.map((x, i) => <rect key={i} x={x - 90} y={26} width={180} height={164} fill="none" stroke={GRID} />)}
      <T x={xs[0]! - 90} y={18} size={12} weight={700}>old picture B</T>
      <T x={xs[1]! - 90} y={18} size={12} weight={700}>forget what B said along s</T>
      <T x={xs[2]! - 90} y={18} size={12} weight={700}>write in what the step measured</T>
      <Bowl cx={xs[0]!} cy={cy} half={half} M={B0} color={BLUE} truth={A_EXAMPLE} />
      <Bowl cx={xs[1]!} cy={cy} half={half} M={mid} reach={1.1} color={BLUE} truth={A_EXAMPLE} />
      <Bowl cx={xs[2]!} cy={cy} half={half} M={st.Bnext} color={BLUE} truth={A_EXAMPLE} />
      {xs.map((x, i) => <Arrow key={i} x1={x - 0.7 * 55 * sd[0]!} y1={cy + 0.7 * 55 * sd[1]!} x2={x + 0.7 * 55 * sd[0]!} y2={cy - 0.7 * 55 * sd[1]!} color={ORANGE} width={1.4} dash="4 3" />)}
      <T x={xs[0]! + 28} y={cy - 36} size={11} color={ORANGE}>s</T>
      <T x={xs[0]!} y={206} size={11} anchor="middle">a round bowl: no knowledge</T>
      <T x={xs[1]!} y={206} size={11} anchor="middle">two lines along s: no curvature left along s</T>
      <T x={xs[2]!} y={206} size={11} anchor="middle">after the update: nearer the true bowl</T>
      <T x={20} y={232} size={11} color={DIM}>solid: the matrix B drawn as the contour z'Bz = 1; dotted: the true bowl A; dashed arrow: the step s of the worked example.</T>
    </Svg>
  );
}

// ---- 5. the learnt bowl after 0, 1, 2 steps --------------------------------------------------------------

/** The true bowl (dotted) and the bowl each rule has learnt (DFP dashed, BFGS solid) after 0, 1 and 2
 *  steps of the worked example, from B = I; under each, the size of the difference to the true A. */
export function LearntBowls(): JSX.Element {
  const W = 700, H = 446;
  const dfp = workedExample("dfp"), bfgs = workedExample("bfgs");
  const I: Mat = [[1, 0], [0, 1]];
  const mats = (rows: typeof dfp): Mat[] => [I, ...rows.map((r) => r.Bnext)];
  const cols = [130, 365, 600];
  const rowsY = [{ y: 108, name: "DFP", dash: "6 4", color: ORANGE, M: mats(dfp) }, { y: 306, name: "BFGS", dash: undefined, color: BLUE, M: mats(bfgs) }];
  return (
    <Svg id="learnt-bowls" label="The true bowl dotted, and the bowl learned by DFP (dashed) and BFGS (solid) after zero, one and two steps. After one step both are close to the true bowl; after two steps both are exact." w={W} h={H}>
      {cols.map((c, j) => <T key={j} x={c} y={16} anchor="middle" size={12} weight={700}>after {j} step{j === 1 ? "" : "s"}</T>)}
      {rowsY.map((r) => {
        const c0 = cols[0]!;
        return (
        <g key={r.name}>
          <T x={c0 - 94} y={r.y - 64} size={12} weight={700} color={r.color}>{r.name}</T>
          {cols.map((c, j) => (
            <g key={j}>
              <rect x={c - 100} y={r.y - 80} width={200} height={160} fill="none" stroke={GRID} />
              <Bowl cx={c} cy={r.y} half={74} M={r.M[j]!} color={r.color} dash={r.dash} truth={A_EXAMPLE} />
              <T x={c} y={r.y + 97} size={11} anchor="middle">‖B − A‖ / ‖A‖ = {f2(relativeError(r.M[j]!, A_EXAMPLE), 3)}</T>
            </g>
          ))}
        </g>
        );
      })}
      <T x={20} y={436} size={11} color={DIM}>contours z'Bz = 1 of the learned matrix; dotted, the true A = [[4, 1], [1, 3]]; ‖·‖ is the root of the sum of squared entries.</T>
    </Svg>
  );
}

// ---- 6. the paths on a two-variable function ---------------------------------------------------------------

/** Contours of f and the paths of the runs (DFP dashed with square marks, BFGS solid with round marks). */
export function PathsOnContours({ fn, runs, w = 640, h = 420, caption }: { fn: Fn; runs: QnRun[]; w?: number; h?: number; caption?: string }): JSX.Element {
  const F = frame(40, 12, w - 60, h - 56, fn.box);
  const lines = fn.levels.map((c) => contourSegments(fn.f, fn.box, c));
  const style = (u: string): { color: string; dash?: string } => (u === "dfp" ? { color: ORANGE, dash: "6 4" } : { color: BLUE });
  const ticksX = [-1, 0, 1].filter((t) => t > fn.box[0] && t < fn.box[1]);
  const ticksY = [0, 1].filter((t) => t > fn.box[2] && t < fn.box[3]);
  return (
    <Svg id="paths-on-contours" label={`Paths of DFP and BFGS on ${fn.label}, from (${fn.start[0]}, ${fn.start[1]}); contours of the function in gray.`} w={w} h={caption ? h + 16 : h}>
      <rect x={40} y={12} width={w - 60} height={h - 56} fill="none" stroke={GRID} />
      {lines.map((segs, i) => (
        <g key={i} stroke={GRID} strokeWidth={1}>
          {segs.map((sg, k) => <line key={k} x1={F.px(sg[0])} y1={F.py(sg[1])} x2={F.px(sg[2])} y2={F.py(sg[3])} />)}
        </g>
      ))}
      {ticksX.map((t) => <T key={`x${t}`} x={F.px(t)} y={h - 28} anchor="middle" size={10} color={DIM}>{t}</T>)}
      {ticksY.map((t) => <T key={`y${t}`} x={34} y={F.py(t) + 4} anchor="end" size={10} color={DIM}>{t}</T>)}
      {runs.map((r) => {
        const st = style(r.update);
        return (
          <g key={r.update}>
            <polyline points={polyline(r.path.map((p) => [F.px(p[0]!), F.py(p[1]!)] as [number, number]))} fill="none" stroke={st.color} strokeWidth={2} strokeDasharray={st.dash} />
            {r.path.map((p, k) => (r.update === "dfp"
              ? <rect key={k} x={F.px(p[0]!) - 2.6} y={F.py(p[1]!) - 2.6} width={5.2} height={5.2} fill={st.color} />
              : <circle key={k} cx={F.px(p[0]!)} cy={F.py(p[1]!)} r={2.6} fill={st.color} />))}
          </g>
        );
      })}
      <circle cx={F.px(fn.start[0]!)} cy={F.py(fn.start[1]!)} r={6} fill="none" stroke={TEXT} strokeWidth={1.6} />
      <T x={F.px(fn.start[0]!)} y={F.py(fn.start[1]!) + 20} size={11} anchor="middle">start</T>
      <path d={`M${F.px(fn.xStar[0]!) - 6},${F.py(fn.xStar[1]!)} h12 M${F.px(fn.xStar[0]!)},${F.py(fn.xStar[1]!) - 6} v12`} stroke={TEXT} strokeWidth={2} />
      <T x={F.px(fn.xStar[0]!) + 9} y={F.py(fn.xStar[1]!) + 14} size={11}>minimum</T>
      <g transform={`translate(${w - 200},${h - 10})`}>
        <line x1={0} y1={0} x2={26} y2={0} stroke={ORANGE} strokeWidth={2} strokeDasharray="6 4" /><rect x={9} y={-2.6} width={5.2} height={5.2} fill={ORANGE} />
        <T x={32} y={4} size={11}>DFP</T>
        <line x1={80} y1={0} x2={106} y2={0} stroke={BLUE} strokeWidth={2} /><circle cx={93} cy={0} r={2.6} fill={BLUE} />
        <T x={112} y={4} size={11}>BFGS</T>
      </g>
      {caption && <T x={40} y={h + 10} size={11} color={DIM}>{caption}</T>}
    </Svg>
  );
}

// ---- 7. why the process cases show no difference ----------------------------------------------------------------

/** A sketch (not a computation): a bowl whose free minimum lies outside the feasible region; a bound and
 *  a limit cross at the optimum, which they alone fix, whatever curvature the method has learnt. */
export function ConstraintsDecide(): JSX.Element {
  const W = 700, H = 260;
  const F = frame(40, 14, 330, 200, [0, 10, 0, 10]);
  //  The free minimum lies beyond BOTH constraints, so that both push back at the corner: minus the slope of
  //  the bowl there is 1.38 times the normal of the limit plus 0.18 times the normal of the bound, both positive.
  const BOUND = 5, limitAt = (x: number): number => 3.2 + 0.4 * x;
  const corner: [number, number] = [BOUND, limitAt(BOUND)];
  const free: [number, number] = [1.8, 7.4];
  const through = Math.hypot((corner[0] - free[0]) / 1.3, (corner[1] - free[1]) / 0.8);   // the contour of the corner
  const bowl = (r: number): string => polyline(Array.from({ length: 73 }, (_, i) => { const t = (2 * Math.PI * i) / 72; return [F.px(free[0] + r * 1.3 * Math.cos(t)), F.py(free[1] + r * 0.8 * Math.sin(t))] as [number, number]; }));
  return (
    <Svg id="constraints-decide" label="A sketch: a bowl whose free minimum lies outside the allowed region. A bound and a limit cross at the optimum, which they alone fix, whatever curvature the method has learned." w={W} h={H}>
      <rect x={40} y={14} width={330} height={200} fill="none" stroke={GRID} />
      <clipPath id="constraints-decide-box"><rect x={40} y={14} width={330} height={200} /></clipPath>
      <polygon points={polyline([[F.px(BOUND), F.py(0)], [F.px(BOUND), F.py(corner[1])], [F.px(10), F.py(limitAt(10))], [F.px(10), F.py(0)]])} fill={FOG} opacity={0.35} />
      <g clipPath="url(#constraints-decide-box)">
        {[0.3, 0.6, 1, 1.4].map((q) => <polyline key={q} points={bowl(q * through)} fill="none" stroke={GRID} strokeWidth={1.2} />)}
      </g>
      <T x={F.px(7.6)} y={F.py(1.6)} anchor="middle" size={10} color={DIM}>allowed region</T>
      <circle cx={F.px(free[0])} cy={F.py(free[1])} r={3} fill={TEXT} />
      <T x={F.px(free[0])} y={F.py(free[1]) + 14} anchor="middle" size={10} color={DIM}>free minimum</T>
      {/* the allowed region: right of the bound and under the limit line */}
      <line x1={F.px(BOUND)} y1={F.py(0)} x2={F.px(BOUND)} y2={F.py(10)} stroke={TEAL} strokeWidth={2.4} />
      <polyline points={polyline(Array.from({ length: 41 }, (_, i) => { const x = (10 * i) / 40; return [F.px(x), F.py(limitAt(x))] as [number, number]; }))} fill="none" stroke={RED} strokeWidth={2.4} strokeDasharray="7 4" />
      <circle cx={F.px(corner[0])} cy={F.py(corner[1])} r={5.5} fill={TEXT} />
      <T x={F.px(corner[0]) + 9} y={F.py(corner[1]) + 18} size={11} weight={700}>the optimum</T>
      <T x={F.px(BOUND) + 6} y={F.py(9.3)} size={11} color={TEAL}>bound</T>
      <T x={F.px(8.6)} y={F.py(limitAt(8.6)) - 8} size={11} anchor="middle" color={RED}>limit</T>
      <T x={40} y={232} size={11}>Two active constraints fix both variables: the corner is the answer.</T>
      <T x={40} y={248} size={11} color={DIM}>Sketch of the idea; it is not the contour plot of any shipped case.</T>
      <T x={400} y={50} size={12} weight={700}>What the learned curvature does here</T>
      <T x={400} y={72} size={11}>It changes the PATH: the step the quadratic</T>
      <T x={400} y={88} size={11}>problem proposes before the corner is found.</T>
      <T x={400} y={112} size={11}>It does not change the ANSWER: the corner is</T>
      <T x={400} y={128} size={11}>where the bound and the limit cross, whatever B is.</T>
      <T x={400} y={160} size={11} color={DIM}>This is why optim04 and optim16 end at the same</T>
      <T x={400} y={176} size={11} color={DIM}>point: DFP and BFGS differ only where curvature,</T>
      <T x={400} y={192} size={11} color={DIM}>not a bound, decides.</T>
    </Svg>
  );
}

// ---- 8. the loop and where the tricks sit ---------------------------------------------------------------------

/** One SQP iteration as a loop of boxes, each tagged with the numbers of the devices of the last section. */
export function IterationLoop(): JSX.Element {
  const W = 700, H = 310;
  const boxes: { x: number; y: number; w: number; text: string[]; tags: number[] }[] = [
    { x: 20, y: 20, w: 190, text: ["measure the slopes", "(finite differences)"], tags: [5] },
    { x: 255, y: 20, w: 190, text: ["solve the quadratic problem", "with the learned curvature B"], tags: [3, 9, 10] },
    { x: 490, y: 20, w: 190, text: ["choose the step length", "(merit function, halving)"], tags: [4] },
    { x: 490, y: 130, w: 190, text: ["measure s and y", "(y from the Lagrangian)"], tags: [6] },
    { x: 255, y: 130, w: 190, text: ["damp, or skip, then", "update B (DFP or BFGS)"], tags: [1, 2, 7] },
    { x: 20, y: 130, w: 190, text: ["is it finished?", "(the KKT numbers)"], tags: [8] },
  ];
  const mid = (b: { x: number; y: number; w: number }): [number, number] => [b.x + b.w / 2, b.y + 28];
  return (
    <Svg id="iteration-loop" label="One iteration of the engine's SQP as a loop: measure the slopes, solve the quadratic problem with B, choose the step length, measure s and y, damp or skip and update B, test for the end. Numbers tag the devices listed below the figure." w={W} h={H}>
      {boxes.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={b.y} width={b.w} height={56} rx={6} fill="none" stroke={TEXT} strokeWidth={1.4} />
          <T x={mid(b)[0]} y={b.y + 22} anchor="middle" size={11}>{b.text[0]}</T>
          <T x={mid(b)[0]} y={b.y + 38} anchor="middle" size={11} color={DIM}>{b.text[1]}</T>
          {b.tags.map((t, k) => (
            <g key={t}>
              <circle cx={b.x + 14 + k * 24} cy={b.y + 70} r={9} fill="none" stroke={BLUE} strokeWidth={1.4} />
              <T x={b.x + 14 + k * 24} y={b.y + 74} anchor="middle" size={11} color={BLUE}>{t}</T>
            </g>
          ))}
        </g>
      ))}
      <Arrow x1={210} y1={48} x2={255} y2={48} />
      <Arrow x1={445} y1={48} x2={490} y2={48} />
      <Arrow x1={585} y1={76} x2={585} y2={130} />
      <Arrow x1={490} y1={158} x2={445} y2={158} />
      <Arrow x1={255} y1={158} x2={210} y2={158} />
      <Arrow x1={115} y1={130} x2={115} y2={80} dash="5 4" color={DIM} />
      <T x={124} y={112} size={10} color={DIM}>no: back to the first box</T>
      <T x={56} y={204} size={10} color={DIM}>yes: the run ends</T>
      <T x={20} y={250} size={12} weight={700}>The first iteration starts from B = I (device 3) and every box can hide something.</T>
      <T x={20} y={270} size={11} color={DIM}>Numbers refer to the devices listed below; the loop is the engine's own (src/solver/SQP.cpp).</T>
      <T x={20} y={290} size={11} color={DIM}>The stopping test (8) never looks at B: it reads the measured slopes.</T>
    </Svg>
  );
}
