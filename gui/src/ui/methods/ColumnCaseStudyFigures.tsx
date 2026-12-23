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
  The drawn figures of the chapter "One column, every decision" (BACKLOG C1030).

    CirculationFigure   the column with its two loops, every band as wide as its molar
                        flow: what goes round against what goes out
    SensorFigure        the temperature of every stage beside the column, and the change
                        from each stage to the next: where a thermometer sees composition

  EVERY NUMBER is a return of columnCaseStudyFacts.ts (golden rows, and the recorded
  profile the chapter already quotes); the reflux R D, the boil-up and the liquid that
  reaches the reboiler are products and a sum of them (`circulation`).
\*---------------------------------------------------------------------------*/

import { PROFILE_T, declared, flowKmolH, gold, overheadVapour, profileT, steepest } from "./columnCaseStudyFacts.js";
import { Band, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, T, Thin, WORK, wide } from "./figureMarks.js";

const g3 = (v: number): string => String(Number(v.toPrecision(3))), g0 = (v: number): string => v.toFixed(0);

// ---- 1. what goes round and what goes out ----------------------------------------------------------------

export interface Circulation { feed: number; distillate: number; bottoms: number; vapour: number; reflux: number; boilup: number; sump: number; ratio: number; qTop: number; qBottom: number }
/** PAGE: the flows of the two loops, kmol/h, from the golden flows and the two ratios. */
export function circulation(): Circulation {
  const D = flowKmolH("distillate")!, B = flowKmolH("bottoms")!, F = flowKmolH("feed")!, V = overheadVapour()!, up = gold("sized", "kpi", "splitter", "boilupRatio")! * B;
  return { feed: F, distillate: D, bottoms: B, vapour: V, reflux: V - D, boilup: up, sump: up + B, ratio: V / D, qTop: -gold("sized", "kpi", "splitter", "Q_condenser_kW")! / 1000, qBottom: gold("sized", "kpi", "splitter", "Q_reboiler_kW")! / 1000 };
}
export const FLOW_SCALE = 40 / 1800;                               // drawing units per kmol/h

export function CirculationFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const c = circulation(), k = FLOW_SCALE, V = c.vapour * k, L = c.reflux * k, D = c.distillate * k, F = c.feed * k, S = c.sump * k, U = c.boilup * k, B = c.bottoms * k;
  const box = (x: number, y: number, w: number, h: number, a: string, b: string): JSX.Element => <g><rect x={x} y={y} width={w} height={h} rx={5} fill={PAPER} stroke={INK} strokeWidth={1.6} /><T x={x + w / 2} y={y + h / 2 - 2} bold>{a}</T><T x={x + w / 2} y={y + h / 2 + 12}>{b}</T></g>;
  return (
    <Frame id="circulation" mark={mark} caption={`The butane splitter with every band as wide as its molar flow.  The three thin bands are what the plant buys and sells; the thick ones go round.  For each mole of distillate ${g3(c.ratio)} moles of vapor climb to the condenser, and all but one are sent back.  `
      + "The two butanes boil so close together that each stage enriches the vapor very little, and the liquid that falls back is what pays for the many small steps.  The diameter, the two exchangers, the steam and the cooling water are all sized by the thick bands and not by the product: "
      + "to change the reflux is to change the plant.  Widths to scale; the drawing of the column is not."}>
      <svg viewBox="0 0 400 356" style={wide(620)} role="img" aria-label={`Feed ${g0(c.feed)}, distillate ${g0(c.distillate)}, bottoms ${g0(c.bottoms)}, vapor to the condenser ${g0(c.vapour)}, reflux ${g0(c.reflux)}, boil-up ${g0(c.boilup)} kmol/h`}>
        <Band id="vapour" pts={[[84, 62], [84, 28], [256, 28], [256, 72]]} w={V} color={HEAT} />
        <Band id="reflux" pts={[[256 - V / 2 + L / 2, 100], [256 - V / 2 + L / 2, 140], [122, 140]]} w={L} color={COLD} head />
        <Band id="distillate" pts={[[256 + V / 2 - D / 2, 100], [256 + V / 2 - D / 2, 140], [384, 140]]} w={D} color={FLOW} head />
        <Band id="feed" pts={[[4, 176], [48, 176]]} w={F} color={WORK} head />
        <Band id="sump" pts={[[84, 280], [84, 322], [222, 322]]} w={S} color={COLD} />
        <Band id="boilup" pts={[[256, 306], [256, 236], [122, 236]]} w={U} color={HEAT} head />
        <Band id="bottoms" pts={[[286, 322], [384, 322]]} w={B} color={FLOW} head />
        <rect x={50} y={58} width={68} height={226} rx={14} fill={PAPER} stroke={INK} strokeWidth={1.8} />
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1={i % 2 ? 50 : 62} x2={i % 2 ? 106 : 118} y1={84 + 22 * i} y2={84 + 22 * i} stroke={DIM} />)}
        {box(214, 72, 84, 34, "condenser", `${g3(c.qTop)} MW out`)}{box(214, 304, 84, 36, "reboiler", `${g3(c.qBottom)} MW in`)}
        <T x={150} y={32} bold fill={PAPER}>{`vapor ${g0(c.vapour)}`}</T><T x={186} y={144} bold fill={PAPER}>{`reflux ${g0(c.reflux)}`}</T>
        <T x={186} y={240} bold fill={PAPER}>{`vapor ${g0(c.boilup)}`}</T><T x={158} y={326} bold fill={PAPER}>{`liquid ${g0(c.sump)}`}</T>
        <T x={4} y={164} anchor="start" size={12} bold>{`${g0(c.feed)}`}</T><T x={4} y={150} anchor="start" size={12} bold>feed</T>
        <T x={396} y={128} anchor="end" size={12} bold>{`distillate ${g0(c.distillate)}`}</T><T x={396} y={308} anchor="end" size={12} bold>{`bottoms ${g0(c.bottoms)}`}</T>
        <T x={396} y={352} anchor="end" fill={DIM}>flows in kmol/h</T>
      </svg>
      <Key items={[{ color: HEAT, name: "vapor" }, { color: COLD, name: "liquid that goes round" }, { color: FLOW, name: "products" }, { color: WORK, name: "feed" }]} />
    </Frame>
  );
}

// ---- 2. the stage whose temperature says something ----------------------------------------------------------

/** PAGE: the change of temperature from stage n to n + 1, K, first entry n = 1. */
export const changes = (): number[] => PROFILE_T.slice(1).map((t, i) => t - PROFILE_T[i]!);
const S0 = 26, S1 = 306, N = PROFILE_T.length;
export const stageY = (n: number): number => S0 + ((n - 1) / (N - 1)) * (S1 - S0);

export function SensorFigure(): JSX.Element {
  const d = changes(), best = steepest(true), top = steepest(false), feed = declared("feedStage")!, X = (t: number): number => 76 + ((t - 46) / 17) * 178, Z = (v: number): number => 296 + (v / 0.8) * 92;
  const lo = best.stage - 5, hi = best.stage + 6, y0 = stageY(best.stage + 0.5);
  return (
    <Frame id="sensor-stage" caption={`The column with stage 1 at the top and the reboiler at the bottom.  Left, the temperature of every stage; right, how much it changes from one stage to the next.  Near the bottom end and in the upper trays the curve is almost vertical: the product may drift there and a thermometer sees nothing.  `
      + `Around stage ${best.stage} the temperature changes by ${best.dT.toFixed(2)} K per stage, the most inside the column, and since the case holds one pressure on every stage only the composition can move it: a small shift of the whole profile up or down is read at once.  The larger step at stage ${top.stage} is the cold reflux coming in and tells nothing about the product.  `
      + "The band marks where the search for a sensor starts, not the choice, which also depends on how the profile moves when a flow is changed.  To scale."}>
      <svg viewBox="0 0 400 350" style={wide(620)} role="img" aria-label={`Temperature profile of ${N} stages and the change per stage; steepest inside the column at stage ${best.stage}`}>
        <rect x={16} y={stageY(lo)} width={372} height={stageY(hi) - stageY(lo)} fill={FLOW} opacity={0.18} data-band-from={lo} data-band-to={hi} />
        <rect x={34} y={S0 - 8} width={26} height={S1 - S0 + 16} rx={10} fill="none" stroke={INK} strokeWidth={1.6} />
        {[1, 20, 40, 60, N].map((n) => <g key={n}><line x1={34} x2={60} y1={stageY(n)} y2={stageY(n)} stroke={DIM} /><T x={30} y={stageY(n) + 4} anchor="end">{n}</T></g>)}
        <Thin from={[62, stageY(feed)]} to={[36, stageY(feed)]} color={WORK} width={2} /><T x={66} y={stageY(feed) + 15} anchor="start" bold fill={WORK}>{`feed, ${feed}`}</T>
        {[50, 55, 60].map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={S0 - 6} y2={S1 + 6} stroke={DIM} strokeOpacity={0.25} /><T x={X(t)} y={S1 + 20}>{t}</T></g>)}
        <polyline points={PROFILE_T.map((t, i) => `${X(t).toFixed(2)},${stageY(i + 1).toFixed(2)}`).join(" ")} fill="none" stroke={HEAT} strokeWidth={2.6} />
        <T x={X(profileT(1)!) + 14} y={S0} anchor="start" bold fill={HEAT}>{`top ${profileT(1)!.toFixed(1)}`}</T><T x={X(profileT(N)!) - 8} y={S1 + 2} anchor="end" bold fill={HEAT}>{`bottom ${profileT(N)!.toFixed(1)}`}</T>
        {d.map((v, i) => <rect key={i} data-change={i + 1} x={296} y={stageY(i + 1.5) - 1.5} width={Math.max(0.3, Z(v) - 296)} height={3} fill={i + 1 === top.stage ? LOSS : i + 1 >= lo && i + 1 < hi ? FLOW : COLD} />)}
        <line x1={296} x2={296} y1={S0 - 6} y2={S1 + 6} stroke={INK} />{[0, 0.4, 0.8].map((v) => <g key={v}><line x1={Z(v)} x2={Z(v)} y1={S1 + 6} y2={S1 + 10} stroke={INK} /><T x={Z(v)} y={S1 + 20}>{v}</T></g>)}
        <T x={254} y={S1 + 36} anchor="end" fill={DIM}>temperature, degrees C</T><T x={394} y={S1 + 36} anchor="end" fill={DIM}>K per stage</T>
        <T x={X(PROFILE_T[best.stage - 1]!) + 24} y={y0 + 4} anchor="start" bold fill={FLOW}>{`stage ${best.stage}`}</T><T x={16} y={12} anchor="start" fill={DIM}>stage</T>
      </svg>
    </Frame>
  );
}
