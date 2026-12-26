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
  ModelFittingFigures -- the drawings of the chapter `model-fitting` (BACKLOG
  C1081), plain SVG on the shared marks.  Every length that stands for a
  quantity and every printed number comes from modelFittingFacts.ts.  The two
  drawings of ideas (one box and four instruments; the three steps) carry no
  scale and say so.
\*---------------------------------------------------------------------------*/

import {
  ANIONS, ANION_NAME, CATIONS, CLIMB, COUNTS, DIP, ENTRIES, FAMILIES, FOUR, HAND, KINDS, LIQUID, MIXED, PATHS, SALTS, baseIndex, bestOf, f, fitAt, freedom, heldError, heldOut, measuredGamma, saltName, scanRows, sg, square, squareSalts,
  type Axis, type Count, type PathRow, type StepId,
} from "./modelFittingFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * Math.log(v / d0) / Math.log(d1 / d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11, bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
const Rect = ({ x, y, w, h, color = INK, fill = "none", dash }: { x: number; y: number; w: number; h: number; color?: string; fill?: string; dash?: string }): JSX.Element =>
  <rect x={x} y={y} width={w} height={h} rx={4} fill={fill} stroke={color} strokeWidth={1.4} strokeDasharray={dash} />;

// ---- 1. one box and four instruments --------------------------------------------------------------------

export function OneBoxFigure(): JSX.Element {
  const r = FOUR[0]!, y = [40, 104, 168, 232];
  const four = [
    { name: "activity coefficient", value: f(r.gamma, 3) }, { name: "heat of mixing", value: `${f(r.heat, 0)} J/mol` },
    { name: "boiling pressure", value: `${f(r.P, 1)} kPa` }, { name: "solubility of a solid", value: f(r.x, 3) },
  ];
  return (
    <Frame id="one-box" caption={`The table on the left, one function in the middle, four instruments on the right.  Every instrument asks the same box.  The values are those of Example 1 at ${LIQUID.T0} K.  The drawing is not to scale.`}>
      <svg viewBox="0 0 430 284" style={wide(620)} role="img" aria-label="A table with two numbers feeds one function; the function feeds four instruments: activity coefficient, heat of mixing, boiling pressure and solubility">
        <T x={52} y={92} bold>the table</T>
        <Rect x={10} y={102} w={84} h={34} color={WORK} /><T x={52} y={123}>u₀ = {r.u0} K</T>
        <Rect x={10} y={142} w={84} h={34} color={WORK} /><T x={52} y={163}>u<tspan dy={3} fontSize={8}>t</tspan><tspan dy={-3}> = {r.ut} K/K</tspan></T>
        <Thin from={[96, 139]} to={[136, 139]} color={WORK} width={2} />
        <Rect x={138} y={104} w={92} h={70} color={INK} fill="var(--mantine-color-default-hover)" />
        <T x={184} y={128} bold>one function</T><T x={184} y={145}>excess Gibbs</T><T x={184} y={159}>energy</T>
        {four.map((q, i) => (
          <g key={q.name} data-instrument={q.value}>
            <Thin from={[232, 139]} to={[272, y[i]! + 4]} width={1.6} />
            <Rect x={274} y={y[i]! - 22} w={148} h={50} color={COLD} />
            <Instrument kind={i} x={296} y={y[i]! + 3} />
            <T x={316} y={y[i]! - 1} anchor="start" size={10.5}>{q.name}</T><T x={316} y={y[i]! + 16} anchor="start" bold>{q.value}</T>
          </g>
        ))}
      </svg>
    </Frame>
  );
}

/** Four small pictograms: a cell with an electrode, a calorimeter, a boiling flask, a beaker with crystals. */
function Instrument({ kind, x, y }: { kind: number; x: number; y: number }): JSX.Element {
  const s = { fill: "none", stroke: INK, strokeWidth: 1.3 } as const;
  if (kind === 0) return <g {...s}><path d={`M${x - 11},${y - 9}V${y + 12}H${x + 11}V${y - 9}`} /><path d={`M${x - 11},${y - 1}H${x + 11}`} stroke={COLD} /><path d={`M${x - 4},${y - 15}V${y + 7}M${x + 4},${y - 15}V${y + 7}`} /></g>;
  if (kind === 1) return <g {...s}><path d={`M${x - 11},${y - 9}V${y + 12}H${x + 11}V${y - 9}Z`} /><path d={`M${x},${y - 16}V${y + 4}`} stroke={HEAT} strokeWidth={2} /><circle cx={x} cy={y + 6} r={3} fill={HEAT} stroke={HEAT} /></g>;
  if (kind === 2) return <g {...s}><circle cx={x} cy={y + 4} r={9} /><path d={`M${x - 3},${y - 5}V${y - 15}M${x + 3},${y - 5}V${y - 15}`} /><circle cx={x - 3} cy={y + 6} r={1.6} stroke={COLD} /><circle cx={x + 3} cy={y + 2} r={1.6} stroke={COLD} /></g>;
  return <g {...s}><path d={`M${x - 11},${y - 12}V${y + 12}H${x + 11}V${y - 12}`} /><path d={`M${x - 11},${y - 5}H${x + 11}`} stroke={COLD} /><rect x={x - 8} y={y + 5} width={6} height={6} fill={REJECT} /><rect x={x + 1} y={y + 4} width={7} height={7} fill={REJECT} /></g>;
}

// ---- 2. one number moved, five families read ----------------------------------------------------------------

const FAMILY_COLOR = [COLD, FLOW, HEAT, WORK, REJECT];
export function ScanFigure({ axis, index }: { axis: Axis; index: number }): JSX.Element {
  const rows = scanRows(axis), lo = rows[0]![axis], hi = rows[rows.length - 1]![axis], X = scale(lo, hi, 60, 414), H = 78, here = rows[index]!, base = rows[baseIndex(axis)]!;
  const ticks = axis === "u0" ? [1403.23, 1423.23, 1443.23, 1463.23] : [14.635, 15.135, 15.635, 16.135, 16.635];
  return (
    <Frame id="scan" caption={`Table salt in water: mean error of each family against ${axis === "u0" ? "the energy between sodium and chloride" : "the slope of that energy with temperature"}, the other eleven numbers kept.  Points are runs; the full point of each strip is its lowest.  The dashed line is the published value, the red line the run chosen with the control.  Each strip has its own scale.`}>
      <svg viewBox={`0 0 430 ${5 * H + 44}`} style={wide(600)} role="img" data-axis={axis} data-selected={here[axis]} aria-label="Five strips, one per family of measurements: mean error against the number that is moved, with the selected run marked">
        {FAMILIES.map((m, k) => {
          const v = rows.map((r) => r[m.key]), max = Math.max(...v), min = Math.min(...v), flat = max - min < 1e-9;
          const top = m.unit === "%" ? Math.max(3, Math.ceil(max)) : Math.ceil(max / 200) * 200, y0 = k * H + 68, Y = scale(0, top, y0, k * H + 24), best = v.indexOf(min);
          return (
            <g key={m.key} data-family={m.key} data-flat={flat ? "yes" : "no"}>
              <line x1={60} x2={414} y1={y0} y2={y0} stroke={INK} /><line x1={60} x2={60} y1={y0} y2={Y(top)} stroke={INK} />
              <T x={54} y={y0 + 3} anchor="end" size={10}>0</T><T x={54} y={Y(top) + 4} anchor="end" size={10}>{top}</T>
              <line x1={X(base[axis])} x2={X(base[axis])} y1={y0} y2={Y(top)} stroke={DIM} strokeDasharray="3 3" />
              <line x1={X(here[axis])} x2={X(here[axis])} y1={y0} y2={Y(top)} stroke={LOSS} strokeWidth={1.6} />
              <path d={line(rows.map((r): Pt => [X(r[axis]), Y(r[m.key])]))} fill="none" stroke={FAMILY_COLOR[k]} strokeWidth={2} />
              {rows.map((r, i) => <circle key={r[axis]} cx={X(r[axis])} cy={Y(r[m.key])} r={i === best && !flat ? 4 : 2.6} fill={i === best && !flat ? FAMILY_COLOR[k] : PAPER} stroke={FAMILY_COLOR[k]} strokeWidth={1.4} />)}
              <T x={60} y={k * H + 16} anchor="start" bold fill={FAMILY_COLOR[k]}>{m.name}, {m.unit}</T>
              <T x={414} y={k * H + 16} anchor="end">{f(here[m.key], m.digits)}{flat ? ", does not move" : `, lowest at ${f(bestOf(axis, m.key), axis === "u0" ? 0 : 1)}`}</T>
            </g>
          );
        })}
        {ticks.map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={5 * H - 10} y2={5 * H - 5} stroke={INK} /><T x={X(t)} y={5 * H + 8}>{f(t, axis === "u0" ? 0 : 1)}</T></g>)}
        <T x={414} y={5 * H + 26} anchor="end" fill={DIM}>{axis === "u0" ? "energy between sodium and chloride at 25 °C, K" : "slope of that energy with temperature, K/K"}</T>
      </svg>
    </Frame>
  );
}

// ---- 3. the routes back ---------------------------------------------------------------------------------------

export function RoutesFigure(): JSX.Element {
  const kinds = [
    { name: "cold activity", sub: "300 K, x₁ = 0.2", row: HAND[0]!, color: COLD, unit: "" }, { name: "warm activity", sub: "330 K, x₁ = 0.2", row: HAND[3]!, color: FLOW, unit: "" }, { name: "heat of mixing", sub: "300 K, x₁ = 0.3", row: HAND[6]!, color: HEAT, unit: " K" },
  ];
  const box = (x: number, w: number, y: number, name: string, color = INK): JSX.Element => <g><Rect x={x} y={y - 15} w={w} h={30} color={color} /><T x={x + w / 2} y={y + 4}>{name}</T></g>;
  return (
    <Frame id="routes" caption="Above, the way forward: from the table to what is measured.  Below, the way back: how much each measurement feels p and q.  The thicker the arrow, the larger the number beside it; the two arrows of one measurement are compared with each other.  No arrow leads from a cold activity to q.">
      <svg viewBox="0 0 430 330" style={wide(620)} role="img" aria-label="Forward: p and q give A, A gives the excess Gibbs energy, which gives activity coefficients and heats. Backward: three kinds of measurement send their error to p and q with different weights">
        <T x={8} y={16} anchor="start" bold>forward</T>
        {box(8, 56, 62, "p and q", WORK)}<Thin from={[66, 62]} to={[92, 62]} />{box(94, 76, 62, "A at each T")}<Thin from={[172, 62]} to={[198, 62]} />{box(200, 66, 62, "gᴱ/RT")}
        <Thin from={[268, 58]} to={[308, 40]} /><Thin from={[268, 66]} to={[308, 84]} />{box(310, 112, 38, "ln γ₁", COLD)}{box(310, 112, 86, "heat hᴱ/R", HEAT)}
        <T x={284} y={34} anchor="end" size={9.5} fill={DIM}>slope in x</T><T x={284} y={98} anchor="end" size={9.5} fill={DIM}>slope in T</T>
        <line x1={8} x2={422} y1={118} y2={118} stroke={DIM} strokeOpacity={0.4} />
        <T x={8} y={138} anchor="start" bold>backward</T>
        {box(8, 56, 186, "p", WORK)}{box(8, 56, 280, "q", WORK)}
        {kinds.map((k, i) => {
          const y = 166 + i * 62, big = Math.max(Math.abs(k.row.dp), Math.abs(k.row.dq)), wp = 5 * Math.abs(k.row.dp) / big, wq = 5 * Math.abs(k.row.dq) / big, d = k.unit ? 0 : 3;
          return (
            <g key={k.name} data-route={k.name} data-to-p={k.row.dp} data-to-q={k.row.dq}>
              <Rect x={310} y={y - 19} w={112} h={38} color={k.color} /><T x={366} y={y - 2}>{k.name}</T><T x={366} y={y + 12} size={9.5} fill={DIM}>{k.sub}</T>
              <Arrow from={[308, y - 5]} to={[67, 178 + i * 7]} w={wp} color={k.color} />
              {wq > 0 && <Arrow from={[308, y + 5]} to={[67, 270 + i * 7]} w={wq} color={k.color} />}
              <L x={258} y={y - 5 - (y - 5 - (178 + i * 7)) * 50 / 241 - 6} fill={k.color} anchor="middle" bold>{f(k.row.dp, d === 3 ? 2 : 0)}{k.unit}</L>
              {wq > 0 && <L x={i === 1 ? 128 : 226} y={y + 5 - (y + 5 - (270 + i * 7)) * (i === 1 ? 180 : 82) / 241 + (i === 1 ? -8 : 17)} fill={k.color} anchor="middle" bold>{f(k.row.dq, d)}{k.unit}</L>}
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

function Arrow({ from, to, w, color }: { from: Pt; to: Pt; w: number; color: string }): JSX.Element {
  const D = Math.hypot(to[0] - from[0], to[1] - from[1]), ux = (to[0] - from[0]) / D, uy = (to[1] - from[1]) / D, h = 8, k = Math.max(3.4, w * 0.9);
  const bx = to[0] - ux * h, by = to[1] - uy * h;
  return <g><line x1={from[0]} y1={from[1]} x2={bx} y2={by} stroke={color} strokeWidth={Math.max(0.8, w)} /><polygon points={`${to[0]},${to[1]} ${bx - uy * k},${by + ux * k} ${bx + uy * k},${by - ux * k}`} fill={color} /></g>;
}

// ---- 4. three demands on two numbers, and the search -------------------------------------------------------------

export function DemandsFigure({ points, balanced }: { points: Count; balanced: boolean }): JSX.Element {
  const X = scale(0.95, 1.09, 46, 416), Y = scale(0.3, 1.2, 250, 26), a = LIQUID.asks, here = fitAt(points, balanced);
  const warm = (q: number): number => a.warm - 0.1 * q;
  return (
    <svg viewBox="0 0 430 292" style={wide(560)} role="img" data-plane="" data-p={here.p} data-q={here.q} aria-label="The plane of the two numbers: three lines, one for each demand, and the table that the fit chooses">
      <Axes x0={46} x1={416} y0={250} y1={26} X={X} Y={Y} xt={[0.96, 0.98, 1, 1.02, 1.04, 1.06, 1.08]} yt={[0.4, 0.6, 0.8, 1, 1.2]} xname="first number, p" yname="second number, q" />
      <polygon points={[[a.cold, a.cold - a.heat], [(a.warm + 0.1 * a.heat) / 1.1, (a.warm - a.heat) / 1.1], [LIQUID.alone.act.p, LIQUID.alone.act.q]].map(([p, q]) => `${X(p!).toFixed(1)},${Y(q!).toFixed(1)}`).join(" ")} fill={REJECT} opacity={0.22} />
      <line x1={X(a.cold)} x2={X(a.cold)} y1={Y(0.3)} y2={Y(1.2)} stroke={COLD} strokeWidth={2} data-demand="cold" />
      <line x1={X(warm(0.3))} x2={X(warm(1.2))} y1={Y(0.3)} y2={Y(1.2)} stroke={FLOW} strokeWidth={2} data-demand="warm" />
      <line x1={X(0.95)} x2={X(1.09)} y1={Y(0.95 - a.heat)} y2={Y(1.09 - a.heat)} stroke={HEAT} strokeWidth={2} data-demand="heat" />
      <L x={X(a.cold) - 6} y={Y(0.72)} anchor="end" fill={COLD} bold>cold activities</L>
      <L x={X(warm(0.86)) + 8} y={Y(0.86)} fill={FLOW} bold>warm activities</L>
      <L x={X(1.088)} y={Y(0.6) - 8} anchor="end" fill={HEAT} bold>heats</L>
      {COUNTS.map((n) => { const r = fitAt(n, false); return <circle key={n} cx={X(r.p)} cy={Y(r.q)} r={3.4} fill={PAPER} stroke={INK} strokeWidth={1.3} data-fit={n} />; })}
      <circle cx={X(here.p)} cy={Y(here.q)} r={7} fill={LOSS} stroke={PAPER} strokeWidth={2} />
      <L x={X(here.p) + 13} y={Y(here.q) + (here.q < 0.6 ? 20 : 4)} fill={LOSS} bold>the fitted table</L>
    </svg>
  );
}

function PathPanel({ rows, title, marks }: { rows: readonly PathRow[]; title: string; marks: boolean }): JSX.Element {
  const X = logScale(1, 2001, 46, 416), Y = scale(0, 42, 214, 40);
  const pts = (k: "act" | "heat"): string => line(rows.map((r): Pt => [X(r.step + 1), Y(r[k])]));
  return (
    <svg viewBox="0 0 430 256" style={wide(560)} role="img" data-path={title} aria-label={`${title}: typical error of each family, in units of its scale, against the number of steps`}>
      <T x={231} y={14} bold size={12}>{title}</T>
      <Axes x0={46} x1={416} y0={214} y1={40} X={(v) => X(v + 1)} Y={Y} xt={[0, 1, 10, 100, 1000]} yt={[0, 10, 20, 30, 40]} xname="steps of the search (logarithmic scale)" yname="typical error, in scales of its family" />
      <line x1={46} x2={416} y1={Y(1)} y2={Y(1)} stroke={DIM} strokeDasharray="4 3" /><L x={412} y={Y(1) - 5} anchor="end" fill={DIM} size={10}>one scale</L>
      <path d={pts("act")} fill="none" stroke={COLD} strokeWidth={2.2} /><path d={pts("heat")} fill="none" stroke={HEAT} strokeWidth={2.2} />
      {marks && <g><circle cx={X(DIP.step + 1)} cy={Y(DIP.heat)} r={4} fill={HEAT} /><circle cx={X(CLIMB.step + 1)} cy={Y(CLIMB.heat)} r={4} fill={HEAT} />
        <L x={X(DIP.step + 1) - 4} y={Y(DIP.heat) - 9} anchor="end" fill={HEAT}>{f(DIP.heat, 1)}</L><L x={X(CLIMB.step + 1)} y={Y(CLIMB.heat) - 9} anchor="middle" fill={HEAT}>{f(CLIMB.heat, 0)} at step {CLIMB.step}</L></g>}
    </svg>
  );
}

export function BalanceFigure({ points, balanced }: { points: Count; balanced: boolean }): JSX.Element {
  return (
    <Frame id="balance" caption={`Every point of the plane is a table of two numbers.  Each line holds the tables that satisfy one demand.  The gray triangle is the disagreement.  Red: the fit with ${points} activity points and 2 heats, ${balanced ? "with" : "without"} the balance.  Open points: the fits without the balance, for ${COUNTS.join(", ")} activity points, from bottom to top.`}>
      <DemandsFigure points={points} balanced={balanced} />
    </Frame>
  );
}

export function SearchFigure(): JSX.Element {
  return (
    <Frame id="search" caption={`The search, step by step, from the empty table.  Blue: the activity coefficients.  Orange: the heats.  An error of one is one scale of its family: ${LIQUID.scaleLn} in ln γ, ${LIQUID.scaleHeat} J/mol in a heat.  With the balance both families settle.  Without it, with ${PATHS.plain.points} activity points, the heats are met in passing, thrown away and never recovered.`}>
      <Panels min={300}>
        <PathPanel rows={PATHS.balanced.rows} title="With the balance" marks={false} />
        <PathPanel rows={PATHS.plain.rows} title={`Without it, ${PATHS.plain.points} activity points`} marks />
      </Panels>
      <Key items={[{ color: COLD, name: "activity coefficients" }, { color: HEAT, name: "heats of mixing" }]} />
    </Frame>
  );
}

// ---- 5. the salts --------------------------------------------------------------------------------------------------

const LINE_COLOR: Record<string, string> = { Cl: COLD, Br: FLOW, I: WORK, NO3: REJECT, Acetate: LOSS };
export function SaltsFigure(): JSX.Element {
  const gone = square("KBr"), used = Object.values(squareSalts(gone)), w = 66, h = 34, x0 = 48, y0 = 44;
  const X = scale(0, 4, 40, 330), Y = scale(0.4, 0.95, 224, 26);
  const nudge: Record<string, number> = { Cl: -3, Br: 7, I: 17, NO3: 6, Acetate: 2 };
  return (
    <Frame id="salts" caption={`Measured activity coefficients at 1 mol/kg and 25 °C.  First drawing: the 25 salts, darker for a larger value; potassium bromide has been taken out, and the three framed salts give it back.  Second drawing: the same values, one line for each negative ion.  Four lines fall from lithium to cesium and the one of acetate rises.`}>
      <Panels min={300}>
        <svg viewBox="0 0 430 232" style={wide(560)} role="img" data-tiles="" aria-label="Table of 25 salts, five cations by five anions, with potassium bromide taken out and the three salts used to predict it framed">
          {ANIONS.map((a, j) => <T key={a} x={x0 + j * (w + 4) + w / 2} y={34} bold>{ANION_NAME[a]}</T>)}
          {CATIONS.map((c, i) => (
            <g key={c}>
              <T x={36} y={y0 + i * (h + 3) + 22} anchor="end" bold>{c}</T>
              {ANIONS.map((a, j) => {
                const v = measuredGamma(i, j), name = saltName([c, a]), out = name === "KBr", frame = used.includes(name), x = x0 + j * (w + 4), y = y0 + i * (h + 3);
                return (
                  <g key={a} data-tile={name} data-role={out ? "gone" : frame ? "used" : "other"}>
                    {!out && <rect x={x} y={y} width={w} height={h} rx={3} fill={COLD} opacity={0.08 + 0.55 * (v - 0.42) / 0.5} />}
                    <rect x={x} y={y} width={w} height={h} rx={3} fill="none" stroke={out ? LOSS : frame ? INK : DIM} strokeWidth={out || frame ? 2.4 : 0.6} strokeDasharray={out ? "5 3" : undefined} />
                    <T x={x + w / 2} y={y + 22} fill={out ? LOSS : INK} bold={out || frame}>{out ? "?" : f(v, 3)}</T>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        <svg viewBox="0 0 430 262" style={wide(560)} role="img" data-lines="" aria-label="Activity coefficient against the cation, from lithium to cesium, one line for each anion">
          <Axes x0={40} x1={330} y0={224} y1={26} X={X} Y={Y} xt={[]} yt={[0.4, 0.5, 0.6, 0.7, 0.8, 0.9]} yname="activity coefficient at 1 mol/kg" />
          {CATIONS.map((c, i) => <T key={c} x={X(i)} y={242}>{c}</T>)}
          {ANIONS.map((a, j) => (
            <g key={a} data-anion={a} data-first={measuredGamma(0, j)} data-last={measuredGamma(4, j)}>
              <path d={line(CATIONS.map((_, i): Pt => [X(i), Y(measuredGamma(i, j))]))} fill="none" stroke={LINE_COLOR[a]} strokeWidth={a === "Acetate" ? 2.8 : 1.8} />
              {CATIONS.map((c, i) => <circle key={c} cx={X(i)} cy={Y(measuredGamma(i, j))} r={3} fill={LINE_COLOR[a]} />)}
              <L x={X(4) + 9} y={Y(measuredGamma(4, j)) + nudge[a]!} fill={LINE_COLOR[a]} bold>{ANION_NAME[a]}</L>
            </g>
          ))}
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 6. the three steps of freedom --------------------------------------------------------------------------------------

export function ThreeStepsFigure(): JSX.Element {
  const cell = 15, holes = [[0, 3], [1, 1], [2, 4], [3, 2], [4, 0], [4, 4]];
  const strip = (x: number, y: number, n: number, across: boolean, color: string): JSX.Element => <g>{Array.from({ length: n }, (_, i) => <rect key={i} x={across ? x + i * 17 : x} y={across ? y : y + i * 17} width={cell} height={cell} rx={2} fill={color} opacity={0.35} stroke={color} />)}</g>;
  return (
    <Frame id="three-steps" caption={`Three ways to fill the same table of pairs.  A number for each pair leaves the unmeasured boxes empty.  A short list for each species fills a box whenever both species were seen elsewhere.  A network makes the list from what is known about the species, also for one never seen.  The counts are for the 25 salts; the drawing is not to scale.`}>
      <svg viewBox="0 0 430 214" style={wide(640)} role="img" aria-label="Three drawings: a table with empty boxes; two sets of lists that multiply; the same lists produced by a small network">
        <T x={70} y={16} bold>1. a number per pair</T>
        {CATIONS.map((c, i) => ANIONS.map((a, j) => { const no = holes.some(([p, q]) => p === i && q === j); return <rect key={c + a} x={28 + j * 17} y={48 + i * 17} width={cell} height={cell} rx={2} fill={no ? "none" : INK} opacity={no ? 1 : 0.3} stroke={no ? LOSS : INK} strokeDasharray={no ? "3 2" : undefined} />; }))}
        <T x={70} y={160}>{SALTS.freeTable} numbers</T><T x={70} y={175} fill={LOSS}>empty where not</T><T x={70} y={188} fill={LOSS}>measured</T>
        <line x1={142} x2={142} y1={26} y2={196} stroke={DIM} strokeOpacity={0.4} />
        <T x={214} y={16} bold>2. a list per species</T>
        {strip(160, 48, 5, false, COLD)}{strip(177, 48, 5, false, COLD)}<T x={202} y={95} size={16}>×</T>{strip(212, 73, 4, true, HEAT)}{strip(212, 90, 4, true, HEAT)}{strip(212 + 4 * 17 - 0, 73, 0, true, HEAT)}
        <T x={176} y={148} size={10} fill={COLD}>cations</T><T x={245} y={122} size={10} fill={HEAT}>anions</T>
        <T x={214} y={168}>{freedom("K0").numbers} to {freedom("K3").numbers} numbers</T><T x={214} y={183} fill={LOSS}>nothing for a new ion</T>
        <line x1={286} x2={286} y1={26} y2={196} stroke={DIM} strokeOpacity={0.4} />
        <T x={358} y={16} bold>3. a network makes it</T>
        <T x={296} y={70} anchor="start" size={10}>charge</T><T x={296} y={88} anchor="start" size={10}>size</T><T x={296} y={106} anchor="start" size={10}>atoms</T>
        <Thin from={[332, 84]} to={[348, 84]} /><Rect x={350} y={62} w={34} h={44} color={WORK} fill="var(--mantine-color-default-hover)" />
        {[0, 1, 2].map((i) => <circle key={i} cx={359} cy={72 + i * 12} r={3} fill={WORK} />)}{[0, 1].map((i) => <circle key={i} cx={375} cy={78 + i * 12} r={3} fill={WORK} />)}
        {[0, 1, 2].map((i) => [0, 1].map((j) => <line key={`${i}${j}`} x1={359} y1={72 + i * 12} x2={375} y2={78 + j * 12} stroke={WORK} strokeWidth={0.6} />))}
        <Thin from={[386, 84]} to={[402, 84]} />{strip(405, 68, 2, false, COLD)}
        <T x={412} y={116} size={10} fill={COLD}>list</T>
        <T x={358} y={160}>a value for</T><T x={358} y={173}>every species</T><T x={358} y={188} fill={LOSS}>the most freedom</T>
      </svg>
    </Frame>
  );
}

// ---- 7. seen and hidden -----------------------------------------------------------------------------------------------------

export function HiddenFigure({ step }: { step: StepId }): JSX.Element {
  const X = scale(0, 26, 46, 416), Y = logScale(0.1, 500, 236, 26), s = SALTS.steps, here = freedom(step);
  return (
    <Frame id="hidden" caption={`Error against the number of fitted numbers, on 25 measured salts.  Blue: mean error of a fit that saw all 25 salts.  Red: the error on a salt that was hidden from the fit, 25 fits for each point; the point is the salt in the middle of the list and the bar reaches the worst one.  An open point marks a fit in which some hidden salts are left without a stable value: ${freedom("K2").loose} of 25 with ${freedom("K2").numbers} numbers and all of them with ${freedom("K3").numbers}.  With ${SALTS.freeTable} numbers, one for each salt, the seen error is zero and a hidden salt is left without a value.`}>
      <svg viewBox="0 0 430 278" style={wide(620)} role="img" data-hidden={step} aria-label="Two curves against the number of fitted numbers: the seen error falls steadily, the hidden error falls to 16 numbers and then rises">
        <Axes x0={46} x1={416} y0={236} y1={26} X={X} Y={Y} xt={[1, 9, 16, 21, 24]} yt={[0.1, 1, 10, 100]} xname="numbers in the table" yname="error, % (logarithmic scale)" />
        <line x1={X(here.numbers)} x2={X(here.numbers)} y1={236} y2={26} stroke={DIM} strokeWidth={10} opacity={0.25} />
        {s.map((r) => <line key={r.id} x1={X(r.numbers)} x2={X(r.numbers)} y1={Y(r.heldMedian)} y2={Y(r.heldMax)} stroke={LOSS} strokeWidth={1.4} strokeDasharray={r.loose ? "4 3" : undefined} data-worst={r.heldMax} />)}
        {s.map((r) => <line key={r.id} x1={X(r.numbers) - 5} x2={X(r.numbers) + 5} y1={Y(r.heldMax)} y2={Y(r.heldMax)} stroke={LOSS} strokeWidth={1.4} />)}
        <path d={line(s.map((r): Pt => [X(r.numbers), Y(r.seenMean)]))} fill="none" stroke={COLD} strokeWidth={2.2} /><path d={line(s.map((r): Pt => [X(r.numbers), Y(r.heldMedian)]))} fill="none" stroke={LOSS} strokeWidth={2.2} />
        {s.map((r) => <circle key={r.id} cx={X(r.numbers)} cy={Y(r.seenMean)} r={4} fill={COLD} stroke={PAPER} data-seen={r.seenMean} />)}
        {s.map((r) => <circle key={r.id} cx={X(r.numbers)} cy={Y(r.heldMedian)} r={4.4} fill={r.loose ? PAPER : LOSS} stroke={LOSS} strokeWidth={1.8} data-median={r.heldMedian} data-loose={r.loose} />)}
        <L x={X(16.9)} y={Y(0.36)} fill={COLD} bold>seen</L><L x={X(8.7)} y={Y(2.9)} anchor="end" fill={LOSS} bold>hidden, middle salt</L><L x={X(9.6)} y={Y(66)} fill={LOSS}>worst salt</L>
      </svg>
    </Frame>
  );
}

/** The table of the 25 salts with the error of each when it is hidden, as tiles; `pick` is the salt chosen with the control. */
export function HiddenTiles({ step, pick, onPick }: { step: StepId; pick: readonly [number, number]; onPick: (i: number, j: number) => void }): JSX.Element {
  const w = 70, h = 34, x0 = 40, y0 = 40;
  return (
    <svg viewBox="0 0 430 232" style={wide(560)} role="group" data-hidden-tiles={step} aria-label="Choose the salt to hide">
      {ANIONS.map((a, j) => <T key={a} x={x0 + j * (w + 5) + w / 2} y={30} bold>{ANION_NAME[a]}</T>)}
      {CATIONS.map((c, i) => (
        <g key={c}>
          <T x={32} y={y0 + i * (h + 4) + 22} anchor="end" bold>{c}</T>
          {ANIONS.map((a, j) => {
            const e = heldError(step, i, j), loose = heldOut(step, i, j).loose, on = pick[0] === i && pick[1] === j, x = x0 + j * (w + 5), y = y0 + i * (h + 4), name = saltName([c, a]);
            return (
              <g key={a} role="button" tabIndex={0} aria-pressed={on} aria-label={`${name}: ${loose ? "no stable value" : `${sg(e, 1)} per cent`}`} style={{ cursor: "pointer" }} data-hide={name} data-loose={loose ? "yes" : "no"}
                onClick={() => onPick(i, j)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); onPick(i, j); } }}>
                <rect x={x} y={y} width={w} height={h} rx={3} fill={loose ? PAPER : LOSS} fillOpacity={loose ? 1 : Math.min(0.6, Math.abs(e) / 40)} stroke={on ? INK : loose ? LOSS : DIM} strokeWidth={on ? 3 : 0.8} strokeDasharray={loose && !on ? "4 3" : undefined} />
                <T x={x + w / 2} y={y + (loose ? 15 : 22)} size={loose ? 10 : 11} bold={on}>{loose ? "no stable" : `${sg(e, 1)} %`}</T>{loose && <T x={x + w / 2} y={y + 27} size={10} bold={on}>value</T>}
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

// ---- 8. salt, water and alcohol -------------------------------------------------------------------------------------------------

export function ElectricFigure(): JSX.Element {
  const X = scale(0, 75, 46, 416), Y = scale(0.3, 0.8, 226, 26), r = MIXED.rows;
  return (
    <Frame id="electric" caption="Activity coefficient of table salt at about 0.2 mol/kg and 25 °C, against the ethanol in the liquid.  Points: measured.  Blue: the electric term with the coefficient of each mixture.  Gray: the same term with the coefficient of water kept.  The blue line falls with the points; what is left between them belongs to the short-range table.  At 70 % the salt is slightly more dilute, which is why the gray line lifts at its end.">
      <svg viewBox="0 0 430 268" style={wide(600)} role="img" aria-label="Measured activity coefficient of sodium chloride against ethanol content, with the electric term computed in two ways">
        <Axes x0={46} x1={416} y0={226} y1={26} X={X} Y={Y} xt={[0, 20, 40, 60, 70]} yt={[0.3, 0.4, 0.5, 0.6, 0.7, 0.8]} xname="ethanol in the liquid without salt, mass %" yname="activity coefficient" />
        <path d={line(r.map((q): Pt => [X(q.w), Y(q.water)]))} fill="none" stroke={REJECT} strokeWidth={2.2} strokeDasharray="6 4" data-term="water" /><path d={line(r.map((q): Pt => [X(q.w), Y(q.own)]))} fill="none" stroke={COLD} strokeWidth={2.4} data-term="own" />
        {r.map((q) => <circle key={q.w} cx={X(q.w)} cy={Y(q.gamma)} r={4.4} fill={INK} stroke={PAPER} data-measured={q.gamma} />)}
        <L x={X(22)} y={Y(0.7)} bold>measured</L><L x={X(74)} y={Y(0.7)} anchor="end" fill={DIM} bold>electric term, coefficient of water</L><L x={X(3)} y={Y(0.51)} fill={COLD} bold>electric term, coefficient</L><L x={X(3)} y={Y(0.51) + 14} fill={COLD} bold>of each mixture</L>
      </svg>
    </Frame>
  );
}

export function MapFigure(): JSX.Element {
  const X = (j: number): number => 164 + j * 54, Y = (i: number): number => 76 + i * 29;
  const words = (s: string): string[] => { const w = s.split(" "), out: string[] = []; for (const q of w) { const last = out[out.length - 1]; if (last !== undefined && `${last} ${q}`.length <= 11) out[out.length - 1] = `${last} ${q}`; else out.push(q); } return out; };
  return (
    <Frame id="map" caption="Which measurement moves which part of the table.  The dots were set from the equations and are no result of a fit.  The activities and the solubility in the mixture are taken at 25 °C alone.  The coefficient of the electric term is left out on purpose: it comes from the density and the permittivity of the solvent, not from the fit.">
      <svg viewBox="0 0 466 242" style={wide(680)} role="img" aria-label="Matrix of six parts of the table against six kinds of measurement; a dot where the measurement moves the part">
        {KINDS.map((k, j) => { const w = words(k); return <g key={k}>{w.map((q, n) => <T key={n} x={X(j)} y={54 - (w.length - 1 - n) * 12} size={9.5}>{q}</T>)}</g>; })}
        {ENTRIES.map((e, i) => (
          <g key={e.entry} data-entry={e.entry} data-dots={e.dots.reduce((s: number, v) => s + v, 0)}>
            <rect x={4} y={Y(i) - 14} width={458} height={27} fill={i % 2 ? "none" : DIM} opacity={0.09} />
            <T x={10} y={Y(i) + 4} anchor="start">{e.entry}</T>
            {e.dots.map((d, j) => <circle key={j} cx={X(j)} cy={Y(i)} r={d ? 7 : 1.6} fill={d ? COLD : DIM} />)}
          </g>
        ))}
      </svg>
    </Frame>
  );
}

