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
  The drawn figures of the chapter "Recycle and purge" (BACKLOG C1030).

    BoundariesFigure   the esterification loop, every band as wide as its flow, with
                       the outer boundary and the mixer's drawn as the two lines
    ConversionFigure   one consumption against two feeds, as lengths
    PurgeFigure        the synthesis loop at three purge fractions, on one scale of
                       flow, the argon drawn apart from the gas that carries it

  EVERY NUMBER is a return of recycleAndPurgeFacts.ts, printed with the formatter
  of the page's tables.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import { Band, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, offset, wide, type Pt } from "./figureMarks.js";
import type { LoopFacts, PurgeRun } from "./recycleAndPurgeFacts.js";

const sig = (n: number) => (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014");
const g3 = sig(3), g4 = sig(4);

function Unit({ x, y, w, h, name }: { x: number; y: number; w: number; h: number; name: string }): JSX.Element {
  return <g><rect x={x} y={y} width={w} height={h} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.6} /><T x={x + w / 2} y={y + h / 2 + 4} size={12} bold>{name}</T></g>;
}

// ---- 1. two boundaries around one loop ---------------------------------------------------------

export const LOOP_SCALE = 17;                                      // drawing units per kmol/h
export function BoundariesFigure({ f }: { f: LoopFacts }): JSX.Element {
  const k = LOOP_SCALE, yM = 112, m = f.mixed * k, r = f.recycle * k, a = f.fresh * k, l = f.liqOut * k, p = f.liqProd * k, v = f.vapProd * k;
  const top = yM - m / 2, xF = 296, yS = 214, mx = 104;              // the liquid falls at xF; the splitter line; the recycle rises at mx
  const inner = "4 3", outer = "9 5";
  return (
    <Frame id="two-boundaries" caption={"One loop and the two boundaries of this step; each band is as wide as its molar flow.  Follow the dashed outer line: the fresh feed crosses it going in, "
      + "the two products going out, and the recycle nowhere, so the overall balance has three flows.  Follow the dotted line around the mixer: the recycle crosses it, "
      + "and the band that leaves is the sum of the two that enter.  That band, and not the fresh feed, is what the reactor receives."}>
      <svg viewBox="0 0 400 262" style={wide(620)} role="img" aria-label="Esterification loop with fresh feed, mixer, reactor, flash and splitter; an outer boundary crossed by feed and products, and an inner boundary around the mixer crossed by the recycle">
        <rect x={62} y={34} width={286} height={212} rx={10} fill="none" stroke={INK} strokeWidth={1.8} strokeDasharray={outer} data-boundary="outer" />
        <Band id="fresh" pts={[[4, top + a / 2], [mx + 24, top + a / 2]]} w={a} color={COLD} />
        <Band id="recycle" pts={[[xF - l / 2, yS], [mx, yS], [mx, top + a + r / 2], [mx + 25, top + a + r / 2]]} w={r} color={FLOW} />
        <Band id="mixed" pts={[[mx + 22, yM], [172, yM]]} w={m} color={COLD} />
        <Band id="reactorOut" pts={[[220, yM], [270, yM]]} w={m} color={COLD} />
        <Band id="liqOut" pts={[[xF, yM], [xF, yS - r / 2]]} w={l} color={COLD} />
        <Band id="vapProd" pts={[[xF, yM], [xF, 14]]} w={v} color={HEAT} head />
        <Band id="liqProd" pts={[[xF + l / 2 - p / 2, yS - r / 2 - 1], [xF + l / 2 - p / 2, yS], [394, yS]]} w={p} color={HEAT} head />
        <Band pts={[[xF - l / 2, yS], [xF + l / 2 - p + 0.5, yS]]} w={r} color={FLOW} />
        <Unit x={166} y={86} w={60} h={52} name="reactor" /><Unit x={264} y={86} w={64} h={52} name="flash" />
        <ellipse cx={mx + 7} cy={yM + 3} rx={33} ry={34} fill="none" stroke={INK} strokeWidth={1.8} strokeDasharray={inner} data-boundary="inner" />
        <T x={mx + 8} y={70} size={12} bold>mixer</T>
        <T x={6} y={top - 18} anchor="start" size={12} bold>fresh</T><T x={6} y={top - 5} anchor="start" size={12} bold>{g4(f.fresh)}</T>
        <T x={196} y={156} size={12} bold>{`mixed ${g4(f.mixed)}`}</T>
        <T x={196} y={yS + 22} size={12} bold>{`recycle ${g4(f.recycle)}`}</T><Thin from={[206, yS]} to={[182, yS]} color={PAPER} width={1.8} />
        <T x={312} y={24} anchor="start" size={12} bold>{`vapor ${g4(f.vapProd)}`}</T>
        <T x={352} y={yS - 24} anchor="start" size={12} bold>liquid</T><T x={352} y={yS - 11} anchor="start" size={12} bold>{g4(f.liqProd)}</T>
        <T x={xF - l / 2 - 7} y={yS - r / 2 - 8} anchor="end" size={12} bold>splitter</T>
        <T x={74} y={50} anchor="start" fill={DIM}>outer boundary</T>
        <T x={398} y={258} anchor="end" fill={DIM}>flows in kmol/h</T>
      </svg>
      <Key items={[{ color: COLD, name: "feed and reaction mixture" }, { color: FLOW, name: "recycle" }, { color: HEAT, name: "products" }]} />
    </Frame>
  );
}

// ---- 2. one consumption, two feeds -------------------------------------------------------------

export function ConversionFigure({ f }: { f: LoopFacts }): JSX.Element {
  const x0 = 10, len = 290, ticks = niceTicks(0, f.ethanolReactorIn * 1.05, 6), top = Math.max(ticks[ticks.length - 1]!, f.ethanolReactorIn);
  const X = (v: number): number => x0 + (v / top) * len, fr = X(f.ethanolFresh), re = X(f.ethanolReactorIn), xi = X(f.xiKmolH);
  return (
    <Frame id="two-conversions" caption={"The same consumption measured against two feeds.  The lower bar is the ethanol that reacts, one length and one number.  Against the whole upper bar, fresh and recycled, "
      + "it is the conversion per pass; against the fresh part alone it is the overall conversion.  The denominator is shorter and the ratio is larger.  What the lower bar lacks to reach the end "
      + "of the fresh part is the ethanol that leaves with the products."}>
      <svg viewBox="0 0 400 214" style={wide(620)} role="img" aria-label="Ethanol into the reactor, fresh and recycled, above the ethanol that reacts, with the two conversions as ratios of lengths">
        <Thin from={[x0, 26]} to={[re, 26]} both /><T x={(x0 + re) / 2} y={18} size={12} bold>{`fed to the reactor: ${g4(f.xPass)} of it reacts, per pass`}</T>
        <Thin from={[x0, 52]} to={[fr, 52]} both /><T x={(x0 + fr) / 2} y={45} size={12} bold>{`fed to the plant: ${g4(f.xOverall)} of it reacts, overall`}</T>
        <rect x={x0} y={62} width={fr - x0} height={30} fill={COLD} data-len="fresh" /><rect x={fr} y={62} width={re - fr} height={30} fill={FLOW} data-len="recycled" />
        <T x={(x0 + fr) / 2} y={82} size={12} bold fill={PAPER}>{`fresh ${g4(f.ethanolFresh)}`}</T>
        <T x={re + 6} y={74} anchor="start" size={12} bold>recycled</T><T x={re + 6} y={89} anchor="start" size={12} bold>{g4(f.ethanolRecycled)}</T>
        <rect x={x0} y={116} width={xi - x0} height={30} fill={HEAT} data-len="reacted" />
        <T x={(x0 + xi) / 2} y={136} size={12} bold fill={PAPER}>{`reacts ${g4(f.xiKmolH)}`}</T>
        <rect x={xi} y={116} width={fr - xi} height={30} fill="none" stroke={DIM} strokeDasharray="3 3" /><T x={fr + 7} y={128} anchor="start" size={12}>leaves with</T><T x={fr + 7} y={143} anchor="start" size={12}>the products</T>
        <line x1={fr} x2={fr} y1={48} y2={150} stroke={INK} strokeDasharray="4 3" /><line x1={re} x2={re} y1={20} y2={92} stroke={INK} strokeDasharray="4 3" />
        <line x1={x0} x2={x0 + len} y1={172} y2={172} stroke={INK} />
        {ticks.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={172} y2={176} stroke={INK} /><T x={X(v)} y={188}>{v}</T></g>)}
        <T x={x0 + len} y={206} anchor="end" fill={DIM}>ethanol, kmol/h</T>
      </svg>
    </Frame>
  );
}

// ---- 3. three purges -----------------------------------------------------------------------------

export const PURGE_SCALE = 16;                                     // drawing units per kmol/h, one for the three loops
function PurgeLoop({ r }: { r: PurgeRun }): JSX.Element {
  const k = PURGE_SCALE, yT = 66, yB = 190, xR = 252, xL = 62;       // axis of the converter line, of the return, of the fall, of the rise
  const M = r.mixed * k, R = r.recycle * k, A = r.makeup * k, C = r.reacted * k, G = r.unreacted * k, P = r.purge * k, N = (r.product + r.letdownGas) * k;
  const loop: Pt[] = [[xR, yT], [xR, yB], [xL, yB], [xL, yT - M / 2 + A + R / 2], [96, yT - M / 2 + A + R / 2]];
  const ret: Pt[] = [[xR - G / 2 + R / 2, yB - 34], ...loop.slice(1).map(([x, y], i) => (i === 0 ? [xR - G / 2 + R / 2, y] : [x, y]) as Pt)];
  const arR = r.arRecycle * k, arL = r.arLoop * k;
  const edge = (pts: readonly Pt[], w: number, ar: number): Pt[] => offset(pts, w / 2 - ar / 2);
  const line: Pt[] = [[94, yT], [130, yT]], out: Pt[] = [[170, yT], [230, yT]], after: Pt[] = [[xR, yT], [xR, yB - 32]];
  return (
    <svg viewBox="0 0 316 272" style={wide(420)} role="img" data-purge-loop={r.fraction}
      aria-label={`Synthesis loop with a purge fraction of ${g3(r.fraction)}: argon is ${g3(r.yAr)} of the recycled gas`}>
      <Band id="makeup" pts={[[4, yT - M / 2 + A / 2], [96, yT - M / 2 + A / 2]]} w={A} color={COLD} />
      <Band id="recycle" pts={ret} w={R} color={COLD} /><Band id="arRecycle" pts={edge(ret, R, arR)} w={arR} color={LOSS} />
      <Band id="mixed" pts={line} w={M} color={COLD} /><Band id="arMixed" pts={edge(line, M, arL)} w={arL} color={LOSS} />
      <Band id="reacted" pts={out} w={C} color={COLD} /><Band id="arReacted" pts={edge(out, C, arL)} w={arL} color={LOSS} />
      <Band id="product" pts={[[270, yT], [314, yT]]} w={N} color={FLOW} head />
      <Band id="unreacted" pts={after} w={G} color={COLD} /><Band id="arUnreacted" pts={edge(after, G, arL)} w={arL} color={LOSS} />
      <Band id="purge" pts={[[xR + G / 2 - P / 2, yB - 34], [xR + G / 2 - P / 2, 236]]} w={P} color={REJECT} head />
      <Unit x={112} y={yT - 31} w={64} h={62} name="converter" /><Unit x={xR - 33} y={yT - 31} w={66} h={62} name="separator" />
      <Thin from={[158, yB]} to={[134, yB]} color={PAPER} width={1.8} />
      <T x={4} y={yT - M / 2 - 7} anchor="start" bold>{`make-up ${g3(r.makeup)}`}</T>
      <T x={314} y={yT - 38} anchor="end" bold>{`product ${g3(r.product + r.letdownGas)}`}</T>
      <T x={150} y={yB - R / 2 - 22} bold>{`recycle ${g3(r.recycle)}`}</T>
      <T x={150} y={yB - R / 2 - 8} fill={LOSS} bold>{`argon ${g3(100 * r.yAr)} % of it`}</T>
      <T x={xR + G / 2 + 6} y={228} anchor="start" bold>purge</T><T x={xR + G / 2 + 6} y={241} anchor="start" bold>{g3(r.purge)}</T>
      <T x={4} y={252} anchor="start">{`argon out by the purge: ${g3(100 * r.arShare)} % of what enters`}</T>
      <T x={4} y={267} anchor="start">{`hydrogen lost with it: ${g3(100 * r.h2Share)} % of what enters`}</T>
    </svg>
  );
}

export function PurgeFigure({ runs, own }: { runs: readonly PurgeRun[]; own: number }): JSX.Element {
  return (
    <Frame id="three-purges" caption={"The ammonia loop at three purge fractions, all bands on one scale of molar flow (kmol/h).  The argon of the make-up is the same in the three and thinner than any line "
      + "that could draw it; red shows it where the loop has piled it up.  The first line under each loop says why: the purge carries out most of the argon at every fraction, so a thin purge must be rich "
      + "in argon, and the recycled gas is as rich as the purge.  As the purge fraction rises, the argon and the recycled flow shrink; the second line under each loop is the price, hydrogen thrown away, and less product."}>
      <Panels min={270}>
        {runs.map((r) => (
          <Box key={r.fraction}>
            <Text size="sm" fw={700} ta="center">{`Purge fraction ${r.fraction}${r.fraction === own ? ", the case" : ""}`}</Text>
            <PurgeLoop r={r} />
          </Box>
        ))}
      </Panels>
      <Key items={[{ color: COLD, name: "nitrogen, hydrogen and some ammonia" }, { color: LOSS, name: "argon" }, { color: FLOW, name: "ammonia product and let-down gas" }, { color: REJECT, name: "purge" }]} />
    </Frame>
  );
}
