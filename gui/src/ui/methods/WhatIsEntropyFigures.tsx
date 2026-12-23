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
  The drawn figures of the chapter "Entropy" (BACKLOG C1030).

    TwoBlocksFigure   one heat, two entropies: the bands that leave and arrive, and
                      the reason on temperature against entropy, where heat is area
    LedgerBars        the lines of the engine's ledger as steps from the datum, live

  The numbers of the first are the page's own closed form, those of its table; the
  steps of the second are the engine's lines of the table above it.
\*---------------------------------------------------------------------------*/

import { niceTicks } from "./axisTicks.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, LOSS, PAPER, Panels, T, Thin, wide } from "./figureMarks.js";
import { BLOCKS, WITNESS_Y, blockTemperature, twoBlocks, type Ledger } from "./WhatIsEntropyTool.js";

const f4 = (v: number): string => v.toFixed(4);
const SHARED = "var(--mantine-color-gray-5)";

// ---- 1. the same heat, two entropies --------------------------------------------------------------

export const ENTROPY_SCALE = 560;                                   // drawing units per kJ/K
export function TwoBlocksFigure(): JSX.Element {
  const b = twoBlocks(BLOCKS.C_kJ_K, BLOCKS.T_hot_K, BLOCKS.T_cold_K);
  const out = -b.dS_hot * ENTROPY_SCALE, into = b.dS_cold * ENTROPY_SCALE, gen = b.S_gen * ENTROPY_SCALE, y = 104, xc = 190;
  // temperature against entropy received or given
  const x0 = 46, x1 = 366, y0 = 232, y1 = 30, sMax = 0.16, X = (s: number): number => x0 + (s / sMax) * (x1 - x0), Y = (t: number): number => y0 - (t / 450) * (y0 - y1);
  const N = 24, hot = -b.dS_hot, cold = b.dS_cold, sx = hot, step = (e: number): number[] => Array.from({ length: N + 1 }, (_, i) => (e * i) / N);
  const Th = (s: number): number => blockTemperature(BLOCKS.C_kJ_K, BLOCKS.T_hot_K, -s), Tc = (s: number): number => blockTemperature(BLOCKS.C_kJ_K, BLOCKS.T_cold_K, s);
  const p = (s: number, t: number): string => `${X(s)},${Y(t)}`;
  const line = (e: number, f: (s: number) => number): string => step(e).map((s) => p(s, f(s))).join(" ");
  const under = (a: number, e: number): string => [p(a, 0), ...step(e - a).map((d) => p(a + d, Tc(a + d))), p(e, 0)].join(" ");
  return (
    <Frame id="one-heat-two-entropies" caption={"The two blocks of the example.  The bands: one heat crosses and is the same on both sides, but the entropy that goes with it is not.  The band that leaves the hot block is narrower than the band that "
      + "enters the cold one, and the strip in red, which comes from neither block, is the generation: it starts at the contact.  The areas give the reason.  On temperature against entropy a heat is an area.  The two areas are equal, "
      + `${b.Q.toFixed(0)} kJ each.  The hot block gives it at a higher temperature, so its area is taller and has to be narrower; what it has in height, in orange, the cold block has in width, in red.  Bring the two temperatures together and both slivers vanish.`}>
      <Panels min={300}>
        <svg viewBox="0 0 380 266" style={wide(470)} role="img" aria-label="Heat crosses from the hot block to the cold one as a band of constant width; the entropy band grows wider at the contact">
          <rect x={4} y={26} width={76} height={190} rx={6} fill={HEAT} fillOpacity={0.18} stroke={HEAT} /><rect x={300} y={26} width={76} height={190} rx={6} fill={COLD} fillOpacity={0.18} stroke={COLD} />
          <T x={42} y={18} size={12} bold>{`hot, ${BLOCKS.T_hot_K} K`}</T><T x={338} y={18} size={12} bold>{`cold, ${BLOCKS.T_cold_K} K`}</T>
          <polygon points="80,42 286,42 286,36 300,55 286,74 286,68 80,68" fill={HEAT} data-heat={b.Q} /><T x={185} y={60} size={12} bold fill={PAPER}>{`heat, ${b.Q.toFixed(0)} kJ on both sides`}</T>
          <rect x={80} y={y} width={xc - 80} height={out} fill={FLOW} data-entropy="out" /><rect x={xc} y={y} width={110} height={out} fill={FLOW} />
          <rect x={xc} y={y + out} width={110} height={gen} fill={LOSS} data-entropy="generated" /><line x1={xc} x2={xc} y1={y - 14} y2={y + into + 16} stroke={INK} strokeWidth={1.6} strokeDasharray="4 3" />
          <T x={xc} y={y - 18}>contact</T>
          <T x={135} y={y + 34} size={12} bold fill={PAPER}>entropy out</T><T x={135} y={y + 50} size={12} bold fill={PAPER}>{f4(hot)}</T>
          <T x={245} y={y + 34} size={12} bold fill={PAPER}>entropy in</T><T x={245} y={y + 50} size={12} bold fill={PAPER}>{f4(cold)}</T>
          <Thin from={[90, y + out / 2 + 28]} to={[118, y + out / 2 + 28]} color={PAPER} /><Thin from={[262, y + out / 2 + 28]} to={[290, y + out / 2 + 28]} color={PAPER} />
          <T x={296} y={y + into + 18} anchor="end" size={11.5} bold fill={LOSS}>{`generated ${f4(b.S_gen)}`}</T>
          <T x={376} y={258} anchor="end" fill={DIM}>entropies in kJ/K, widths to scale</T>
        </svg>
        <svg viewBox="0 0 380 266" style={wide(470)} role="img" aria-label="Temperature against entropy: the area of the hot block is taller and narrower than the area of the cold block, and the two areas are equal">
          <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={niceTicks(0, sMax, 4)} yt={niceTicks(0, 400, 4)} xname="entropy given or received, kJ/K" yname="temperature of the block, K" grid={false} />
          <polygon points={under(0, sx)} fill={SHARED} fillOpacity={0.45} /><polygon points={under(sx, cold)} fill={LOSS} fillOpacity={0.75} data-sliver="width" />
          <polygon points={`${line(hot, Th)} ${step(hot).reverse().map((s) => p(s, Tc(s))).join(" ")}`} fill={HEAT} fillOpacity={0.75} data-sliver="height" />
          <polyline points={line(hot, Th)} fill="none" stroke={HEAT} strokeWidth={2.6} /><polyline points={line(cold, Tc)} fill="none" stroke={COLD} strokeWidth={2.6} />
          <T x={X(0.075)} y={Y(385)} anchor="start" size={12} bold fill={HEAT}>hot block cools</T><T x={X(0.05)} y={Y(285)} anchor="start" size={12} bold fill={COLD}>cold block warms</T>
          <T x={X(hot / 2)} y={Y(120)} size={12} bold>area common to both</T>
          <T x={X(sx) - 5} y={Y(40)} anchor="end" size={12} bold fill={LOSS}>generated</T><Thin from={[X(sx) - 4, Y(48)]} to={[X(sx) + 8, Y(60)]} color={LOSS} />
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 2. the ledger, as steps from the datum -------------------------------------------------------

export interface LedgerStep { id: string; name: string; from: number; to: number; color: string }
/** The engine's lines as steps: the zero is the mole-fraction mean of the two data at 298.15 K, 1 bar, unmixed. */
export function ledgerSteps(lg: Ledger): { datum: number; steps: LedgerStep[] } {
  const datum = WITNESS_Y.N2 * lg.s298_N2 + WITNESS_Y.O2 * lg.s298_O2;
  let at = 0;
  const add = (id: string, name: string, v: number, color: string): LedgerStep => { const s = { id, name, from: at, to: at + v, color }; at += v; return s; };
  const steps = [add("heating", "heating at 1 bar", lg.pure - datum, HEAT), add("mixing", "mixing", lg.mixing, FLOW), add("pressure", "pressure", lg.pressure, COLD), add("model", "real gas", lg.S_R, LOSS)];
  return { datum, steps };
}

export function LedgerBars({ lg }: { lg: Ledger }): JSX.Element {
  const { datum, steps } = ledgerSteps(lg), lo = -30, hi = 40, x0 = 98, x1 = 388, X = (v: number): number => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
  const y = (i: number): number => 22 + i * 27, foot = y(5) + 2, sum = steps[steps.length - 1]!.to, signed = (v: number): string => `${v < 0 ? "\u2212" : "+"}${Math.abs(v).toFixed(Math.abs(v) < 0.01 ? 3 : 2)}`;
  return (
    <Frame id="ledger-steps" caption={`The same lines as steps that start at the data of the two gases at 298.15 K and 1 bar, ${datum.toFixed(2)} J/(mol\u00B7K).  Each step begins where the last one ended.  Heating and mixing add; the pressure takes away above 1 bar and `
      + "adds below it; heating becomes cooling below 298.15 K; mixing depends on neither control and stays; the step of the real gas is hardly visible until the pressure is high.  The two controls move the steps they belong to."}>
      <svg viewBox={`0 0 400 ${foot + 38}`} style={wide(620)} role="img" aria-label="The lines of the entropy ledger as steps from the datum at 298.15 K">
        {niceTicks(lo, hi, 7).map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={v === 0 ? 12 : foot} y2={foot + 4} stroke={INK} /><T x={X(v)} y={foot + 15}>{String(v).replace("-", "\u2212")}</T></g>)}
        <line x1={x0} x2={x1} y1={foot} y2={foot} stroke={INK} />
        <T x={x1} y={foot + 32} anchor="end" fill={DIM}>{"entropy above the datum, J/(mol\u00B7K)"}</T>
        {steps.map((s, i) => {
          const a = Math.min(s.from, s.to), b = Math.max(s.from, s.to);
          return (
            <g key={s.id} data-step={s.id} data-from={s.from} data-to={s.to}>
              <T x={x0 - 6} y={y(i) + 12} anchor="end" size={11.5} bold>{s.name}</T>
              <rect x={X(a)} y={y(i)} width={Math.max(X(b) - X(a), 1)} height={17} fill={s.color} />
              <line x1={X(s.to)} x2={X(s.to)} y1={y(i)} y2={y(i + 1) + (i === steps.length - 1 ? 0 : 17)} stroke={INK} strokeDasharray="2 2" />
              {b > 26 ? <T x={X(a) - 5} y={y(i) + 12} anchor="end">{signed(s.to - s.from)}</T> : <T x={X(b) + 5} y={y(i) + 12} anchor="start">{signed(s.to - s.from)}</T>}
            </g>
          );
        })}
        <T x={x0 - 6} y={y(4) + 12} anchor="end" size={11.5} bold>s of the gas</T>
        <rect x={X(Math.min(0, sum))} y={y(4)} width={Math.max(Math.abs(X(sum) - X(0)), 1)} height={17} fill={SHARED} />
        <T x={sum > 10 ? X(0) - 5 : X(Math.max(0, sum)) + 5} y={y(4) + 12} anchor={sum > 10 ? "end" : "start"} bold>{`${signed(sum)}, s = ${lg.S_real.toFixed(2)}`}</T>
      </svg>
    </Frame>
  );
}
