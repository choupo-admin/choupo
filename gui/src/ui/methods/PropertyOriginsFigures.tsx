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
  The drawn figures of the chapter "Origin of property data" (BACKLOG C1030).

    GroupSumFigure  the boiling point of three molecules laid end to end: the constant of
                    the method, one length per group, and the cited value as a mark
    OmegaFigure     the acentric factor as a length: how far a vapor-pressure curve lies
                    below that of a simple fluid at a reduced temperature of 0.7

  The increments and the relation are propertyOriginsJoback.ts; the curves are the Antoine
  equations of the catalogue's records, each over the window that its record declares.
\*---------------------------------------------------------------------------*/

import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, LOSS, REJECT, T, WORK, wide } from "./figureMarks.js";
import { antoinePsat_bar, COMPOUNDS, GROUPS, jobackEstimate, JOBACK_CONSTANTS, type Compound, type SaturationScalars } from "./propertyOriginsJoback.js";

const f1 = (v: number): string => v.toFixed(1), minus = (s: string): string => s.replace("-", "\u2212");

// ---- 1. a molecule laid end to end ------------------------------------------------------------------------

/** What a group is called on the drawing. */
const GROUP_NAME: Readonly<Record<string, string>> = { CH3: "CH\u2083", CH2: "CH\u2082", OH: "OH", ketone: "C=O", arCH: "CH" };
const GROUP_HUE: Readonly<Record<string, string>> = { CH3: COLD, CH2: FLOW, OH: WORK, ketone: WORK, arCH: HEAT };
export interface Piece1 { id: string; from: number; to: number }
/** PAGE: the terms of T_b = 198.2 + sum of the increments, each starting where the last one ended, K. */
export function tbPieces(c: Compound): Piece1[] {
  const out: Piece1[] = [{ id: "constant", from: 0, to: JOBACK_CONSTANTS.Tb0 }];
  for (const [g, n] of c.groups) for (let i = 0; i < n; i++) { const from = out[out.length - 1]!.to; out.push({ id: g, from, to: from + GROUPS[g]!.dTb }); }
  return out;
}
/** Pixels per kelvin. */
export const K_SCALE = 0.98;
export function GroupSumFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const x0 = 12, X = (v: number): number => x0 + v * K_SCALE, rowH = 62, H = 12 + rowH * COMPOUNDS.length, eth = COMPOUNDS.find((c) => c.id === "ethanol")!;
  const short = eth.reference.Tb_K - jobackEstimate(eth.groups).Tb_K;
  return (
    <Frame id="group-sum" mark={mark} caption={`The estimate of the boiling point as a length, to scale from zero kelvin.  The gray part is one number for every molecule, ${JOBACK_CONSTANTS.Tb0} K; the structure supplies only what follows it, one length per group, and the groups may be laid in any order with the same total: neighbors are forgotten.  `
      + `The red mark is the cited value.  The length between the end of a bar and its mark is what the sum leaves out: for ethanol ${f1(short)} K, the side on which molecules that hold one another by hydrogen bonds boil.`}>
      <svg viewBox={`0 0 400 ${H + 36}`} style={wide(640)} role="img" aria-label={COMPOUNDS.map((c) => `${c.name}: estimate ${f1(jobackEstimate(c.groups).Tb_K)} K, cited ${c.reference.Tb_K} K`).join("; ")}>
        {COMPOUNDS.map((c, i) => {
          const y = 26 + i * rowH, p = tbPieces(c), end = p[p.length - 1]!.to, cited = c.reference.Tb_K, mid = (q: Piece1): number => (q.from + (cited > q.from && cited < q.to ? cited : q.to)) / 2;
          return (
            <g key={c.id} data-compound={c.id}>
              <T x={x0} y={y - 7} anchor="start"><tspan fontWeight={700}>{c.name}</tspan>{`: estimate ${f1(end)} K, cited ${f1(c.reference.Tb_K)} K (${end > c.reference.Tb_K ? "+" : ""}${minus(f1(end - c.reference.Tb_K))} K)`}</T>
              {p.map((q, j) => <g key={j}>
                <rect x={X(q.from)} y={y} width={(q.to - q.from) * K_SCALE} height={24} fill={q.id === "constant" ? REJECT : GROUP_HUE[q.id]} opacity={q.id === "constant" ? 0.45 : 0.85} stroke="var(--mantine-color-body)" strokeWidth={1} data-piece={q.id} data-kelvin={q.to - q.from} />
                <T x={X(mid(q))} y={y + 16} size={q.id === "constant" ? 11 : 10} fill={q.id === "constant" ? INK : "var(--mantine-color-white)"} bold={q.id !== "constant"}>{q.id === "constant" ? `in every molecule, ${JOBACK_CONSTANTS.Tb0} K` : GROUP_NAME[q.id]!}</T>
              </g>)}
              <line x1={X(c.reference.Tb_K)} x2={X(c.reference.Tb_K)} y1={y - 5} y2={y + 30} stroke={LOSS} strokeWidth={2.4} data-cited={c.reference.Tb_K} />
            </g>
          );
        })}
        <line x1={x0} x2={X(390)} y1={H} y2={H} stroke={INK} />
        {[0, 100, 200, 300].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={H} y2={H + 4} stroke={INK} /><T x={X(v)} y={H + 16}>{v}</T></g>)}
        <T x={X(390)} y={H + 31} anchor="end" fill={DIM}>normal boiling point, K</T>
      </svg>
    </Frame>
  );
}

// ---- 2. the acentric factor as a length ------------------------------------------------------------------------

export interface Curve { name: string; rec: SaturationScalars }
export const TR_OMEGA = 0.7;
/** PAGE: log10 of the reduced vapor pressure of a record at a reduced temperature, by the record's own Antoine equation. */
export const logPr = (r: SaturationScalars, Tr: number): number => Math.log10(antoinePsat_bar(r.antoine, Tr * r.Tc_K) / r.Pc_bar);
/** The reduced temperatures of the window that the record declares, cut at the critical point. */
export const trWindow = (r: SaturationScalars): [number, number] => [r.antoineRange[0] / r.Tc_K, Math.min(1, r.antoineRange[1] / r.Tc_K)];
const OX = { x0: 44, x1: 300, y0: 236, y1: 34, lo: 1, hi: 1.8, bottom: -3.5 } as const;
export const omegaX = (invTr: number): number => OX.x0 + ((invTr - OX.lo) / (OX.hi - OX.lo)) * (OX.x1 - OX.x0);
export const omegaY = (v: number): number => OX.y1 + (v / OX.bottom) * (OX.y0 - OX.y1);

export function OmegaFigure({ curves, mark }: { curves: readonly Curve[]; mark?: React.ReactNode }): JSX.Element {
  const hue = [REJECT, COLD, WORK], X = omegaX, Y = omegaY, at = 1 / TR_OMEGA, real = curves.slice(1);
  return (
    <Frame id="omega-length" mark={mark} caption={`Vapor pressure over critical pressure, on a logarithmic scale, against the critical temperature over the temperature: each line is the Antoine equation of a catalogue record inside its own window.  At T\u1d63 = ${TR_OMEGA} the simple fluid, here ${curves[0]!.name}, has lost one decade.  `
      + `The acentric factor is the length from there down to the curve of the substance: ${real.map((c) => `${c.rec.omega.toFixed(3)} for ${c.name}`).join(" and ")}, so its vapor pressure at that point is ${real.map((c) => (10 ** c.rec.omega).toFixed(1)).join(" and ")} times lower than that of the simple fluid.  A length read from a fitted curve is a correlated value: another fit gives another length.`}>
      <svg viewBox="0 0 400 276" style={wide(620)} role="img" aria-label={`Reduced vapor pressure of ${curves.map((c) => c.name).join(", ")}; acentric factors ${curves.map((c) => c.rec.omega.toFixed(3)).join(", ")}`}>
        <Axes x0={OX.x0} x1={OX.x1} y0={OX.y0} y1={OX.y1} X={X} Y={Y} xt={[1, 1.2, 1.4, 1.6, 1.8]} yt={[0, -1, -2, -3]} yname={"log\u2081\u2080 of P / Pc on the saturation line"} xname="Tc / T" />
        <line x1={X(at)} x2={X(at)} y1={OX.y1} y2={OX.y0} stroke={DIM} strokeDasharray="4 3" /><T x={X(at) - 5} y={OX.y0 - 7} anchor="end" fill={DIM}>{`T\u1d63 = ${TR_OMEGA}`}</T>
        {curves.map((c, i) => {
          const [a, b] = trWindow(c.rec), lo = Math.max(1 / b, 1), hi = Math.min(1 / a, OX.hi), pts = Array.from({ length: 41 }, (_, k) => { const v = lo + ((hi - lo) * k) / 40; return `${X(v)},${Y(logPr(c.rec, 1 / v))}`; }).join(" ");
          return <g key={c.name} data-curve={c.name}><polyline points={pts} fill="none" stroke={hue[i]} strokeWidth={2.2} /><T x={Math.min(X(hi) + 6, 306)} y={Y(logPr(c.rec, 1 / hi)) + 4} anchor="start" bold fill={hue[i]}>{c.name}</T></g>;
        })}
        {real.map((c, i) => { const y1 = Y(-1), y2 = Y(-1 - c.rec.omega), x = X(at) + (i === 0 ? -7 : 7), side = i === 0 ? -1 : 1; return (
          <g key={c.name} data-omega={c.name} data-length={y2 - y1}>
            <line x1={x} x2={x} y1={y1} y2={y2} stroke={hue[i + 1]} strokeWidth={4} /><line x1={X(at)} x2={x + side * 3} y1={y2} y2={y2} stroke={hue[i + 1]} />
            <T x={X(at) - (i === 0 ? 14 : 20)} y={y2 + (i === 0 ? 4 : 6)} anchor="end" bold fill={hue[i + 1]}>{`\u03c9 = ${c.rec.omega.toFixed(3)}`}</T>
          </g>); })}
        <circle cx={X(at)} cy={Y(-1)} r={4} fill={INK} />
      </svg>
    </Frame>
  );
}
