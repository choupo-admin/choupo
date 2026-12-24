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
  MinlpFigures -- the drawings of sections 1 to 6 of the chapter `minlp`
  (BACKLOG C1059), plain SVG on the shared marks.  Every point, line and region
  is a result of minlpMath.ts on the declared teaching inputs; the staircase of
  section 2 is the page's count of equations.
\*---------------------------------------------------------------------------*/

import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";
import {
  DEMAND, EFF_OA, HALL, HALL_BEST, HALL_LIST, HALL_NEAREST, HALL_RELAXED, HALL_ROUND, HALL_STANDS, HALL_TREE, g4, limitSign, pair,
} from "./minlpLesson.js";
import {
  EVAPORATOR as EV, OPEN, RECOVERY as RU, REACTORS as RX, breakEven, corners, effects, evaporatorDesigns, fixedCharge, steamAllowed, steamOf,
  type Bounds, type TreeNode,
} from "./minlpMath.js";
import { stageBlock } from "./optimizersMinlpFacts.js";

const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start", bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
const path = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const Cross = ({ x, y, r = 5, color = LOSS }: { x: number; y: number; r?: number; color?: string }): JSX.Element =>
  <path d={`M${x - r},${y - r}L${x + r},${y + r}M${x - r},${y + r}L${x + r},${y - r}`} stroke={color} strokeWidth={2.2} fill="none" />;

// ---- the lattice of the reactors, shared by sections 1 and 4 ------------------------------------------------------------

const TOP = 8, RIGHT = 5;
const LX = scale(0, RIGHT, 44, 374), LY = scale(0, TOP, 292, 28);
const range = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i);
/** The region of a relaxed problem, cut at the top of the drawing. */
const region = (bd: Bounds): string => path(corners(HALL, { lo: bd.lo, hi: [bd.hi[0], Math.min(bd.hi[1], TOP)] }).map(([a, b]): Pt => [LX(a), LY(b)])) + "Z";
const capacityAt = (x1: number): number => (RX.demand - RX.large.capacity * x1) / RX.small.capacity;
const baysAt = (x2: number): number => (RX.bays - RX.small.bays * x2) / RX.large.bays;

/** Axes, region, the two limits and every whole point: a filled dot meets both limits. */
function Lattice({ bounds, cut, children }: { bounds: Bounds | null; cut?: readonly { v: 1 | 2; at: number }[]; children?: React.ReactNode }): JSX.Element {
  return (
    <>
      <Axes x0={44} x1={374} y0={292} y1={28} X={LX} Y={LY} xt={range(RIGHT)} yt={range(TOP)} xname="x1, large reactors" yname="x2, small reactors" grid={false} />
      {bounds !== null && <path d={region(bounds)} fill={FLOW} fillOpacity={0.2} data-region="" />}
      {(cut ?? []).map((c) => (c.v === 2
        ? <rect key={`2${c.at}`} data-strip="x2" x={LX(0)} width={LX(RIGHT) - LX(0)} y={LY(c.at + 1)} height={LY(c.at) - LY(c.at + 1)} fill={REJECT} fillOpacity={0.32} />
        : <rect key={`1${c.at}`} data-strip="x1" x={LX(c.at)} width={LX(c.at + 1) - LX(c.at)} y={LY(TOP)} height={LY(0) - LY(TOP)} fill={REJECT} fillOpacity={0.32} />))}
      <line x1={LX(0)} y1={LY(capacityAt(0))} x2={LX(RIGHT)} y2={LY(capacityAt(RIGHT))} stroke={COLD} strokeWidth={2} data-limit="capacity" />
      <line x1={LX(baysAt(TOP))} y1={LY(TOP)} x2={LX(baysAt(0))} y2={LY(0)} stroke={WORK} strokeWidth={2} data-limit="hall" />
      {range(RIGHT).flatMap((a) => range(TOP).map((b) => {
        const q = HALL_LIST.points.find((p) => p.x1 === a && p.x2 === b), ok = q?.ok ?? false;
        return <circle key={`${a}-${b}`} cx={LX(a)} cy={LY(b)} r={ok ? 3.6 : 2.4} fill={ok ? INK : PAPER} stroke={ok ? INK : DIM} data-dot={ok ? "meets" : "breaks"} />;
      }))}
      {children}
    </>
  );
}
const LIMIT_KEY = [{ color: COLD, name: `capacity, ${RX.demand} t/day` }, { color: WORK, name: `hall, ${RX.bays} bays` }, { color: FLOW, name: "meets both limits" }];

// ---- 1. the whole points and the two limits -----------------------------------------------------------------------------

export function LatticeFigure(): JSX.Element {
  const [r1, r2] = HALL_RELAXED.x, z = HALL_RELAXED.z, at = (x1: number): number => (z - RX.large.price * x1) / RX.small.price;
  return (
    <Frame id="lattice" caption={`Every dot is a whole mix; the filled ones meet both limits.  The ring is the fractional answer, and the four squares are the whole mixes around it.  The best mix, at ${HALL_BEST.z} M EUR, is outside the squares, along the capacity line.  The dashed line joins the mixes that cost ${g4(z)}.  The drawing stops at ${TOP} small reactors; the hall allows ${RX.bays}.`}>
      <svg viewBox="0 0 400 330" style={wide(540)} role="img" aria-label="Whole mixes of large and small reactors with the capacity limit, the hall limit, the fractional optimum and the best whole mix">
        <Lattice bounds={OPEN}>
          <line x1={LX(0)} y1={LY(at(0))} x2={LX(RIGHT)} y2={LY(at(RIGHT))} stroke={INK} strokeWidth={1.2} strokeDasharray="5 4" data-equal-price={g4(z)} />
          <L x={LX(0.12)} y={LY(3.42)} fill={DIM}>too little capacity</L><L x={LX(4.94)} y={LY(5.42)} anchor="end" fill={DIM}>hall too small</L>
          {HALL_ROUND.map((q) => (
            <g key={`${q.x1}-${q.x2}`} data-rounding={`${q.x1},${q.x2}`} data-ok={q.ok}>
              <rect x={LX(q.x1) - 8} y={LY(q.x2) - 8} width={16} height={16} fill={q.ok ? REJECT : PAPER} stroke={q.ok ? REJECT : LOSS} strokeWidth={1.6} />
              {!q.ok && <Cross x={LX(q.x1)} y={LY(q.x2)} />}
            </g>
          ))}
          <circle cx={LX(r1)} cy={LY(r2)} r={5.5} fill={PAPER} stroke={INK} strokeWidth={2.2} data-relaxed="" />
          <circle cx={LX(HALL_BEST.x1)} cy={LY(HALL_BEST.x2)} r={7} fill={HEAT} data-best="" />
          <L x={LX(HALL_BEST.x1) + 11} y={LY(HALL_BEST.x2) - 7} bold fill={HEAT}>{HALL_BEST.z}, the best</L>
          <L x={LX(HALL_STANDS.x1) + 12} y={LY(HALL_STANDS.x2) - 10} bold>{HALL_STANDS.z}</L>
          <L x={LX(r1) + 9} y={LY(r2) + 4} bold>{g4(z)}</L>
        </Lattice>
      </svg>
      <Key items={[...LIMIT_KEY, { color: REJECT, name: "rounding that stands" }, { color: LOSS, name: "rounding that breaks a limit" }]} />
    </Frame>
  );
}

// ---- 2. between two counts there is nothing --------------------------------------------------------------------------------

export function StaircaseFigure({ written, simulated }: { written: number; simulated: number }): JSX.Element {
  const X = scale(11, 15, 54, 384), Y = scale(70, 105, 252, 30), eq = (n: number): number => stageBlock(n).unknowns, counts = [11, 12, 13, 14];
  return (
    <Frame id="staircase" caption={`A column has ${eq(12)} equations or ${eq(13)}, never a number between.  Written ${written} stages, the count stands on the step of ${simulated}, and ${simulated} stages is what was simulated.`}>
      <svg viewBox="0 0 400 296" style={wide(520)} role="img" aria-label="Number of equations of a column against the number of stages written in the case: a staircase with one step per whole stage">
        <Axes x0={54} x1={384} y0={252} y1={30} X={X} Y={Y} xt={counts} yt={counts.map(eq)} xname="number of stages, as written" yname="equations of the column" />
        {counts.map((n) => (
          <g key={n} data-tread={eq(n)}>
            <line x1={X(n)} x2={X(n + 1)} y1={Y(eq(n))} y2={Y(eq(n))} stroke={INK} strokeWidth={2.6} />
            <circle cx={X(n)} cy={Y(eq(n))} r={4.5} fill={INK} /><circle cx={X(n + 1)} cy={Y(eq(n))} r={4.5} fill={PAPER} stroke={INK} strokeWidth={1.8} />
          </g>
        ))}
        <line x1={X(written)} x2={X(written)} y1={252} y2={Y(eq(simulated)) + 7} stroke={HEAT} strokeWidth={1.6} strokeDasharray="4 3" />
        <circle cx={X(written)} cy={Y(eq(simulated))} r={6.5} fill={PAPER} stroke={HEAT} strokeWidth={2.6} data-written={written} />
        <T x={X(written)} y={268} fill={HEAT} bold>{written}</T>
        <L x={X(written) + 11} y={Y(eq(simulated)) + 21} fill={HEAT} bold>{eq(simulated)} equations: {simulated} stages</L>
      </svg>
    </Frame>
  );
}

// ---- 3. the bracket on the price axis -------------------------------------------------------------------------------------

export function BracketFigure(): JSX.Element {
  const X = scale(23, 30, 24, 376), y = 92, z = HALL_RELAXED.z, top = HALL_STANDS.z, low = HALL_NEAREST.z;
  const inside = range(30).filter((v) => v >= z && v <= top);
  return (
    <Frame id="bracket" caption={`One relaxed problem puts the wall at ${g4(z)}.  One rounding that meets the limits closes the other side at ${top}.  Of the ${HALL_LIST.feasible.length} mixes that meet the limits, only those that cost ${inside.join(" or ")} can be the best.`}>
      <svg viewBox="0 18 400 114" style={wide(560)} role="img" aria-label="Price axis from 23 to 30 million euro with the lower bound, the two whole prices left and a design below the bound">
        <rect x={X(z)} y={y - 34} width={X(top) - X(z)} height={34} fill={FLOW} fillOpacity={0.25} data-bracket={g4(top - z)} />
        <line x1={X(23)} x2={X(30)} y1={y} y2={y} stroke={INK} />
        {range(7).map((i) => <g key={i}><line x1={X(23 + i)} x2={X(23 + i)} y1={y} y2={y + 5} stroke={INK} /><T x={X(23 + i)} y={y + 18}>{23 + i}</T></g>)}
        <T x={X(30)} y={y + 34} anchor="end" fill={DIM}>price, M EUR</T>
        <line x1={X(z)} x2={X(z)} y1={y - 46} y2={y} stroke={INK} strokeWidth={4} data-wall={g4(z)} />
        <T x={X(z) - 8} y={36} anchor="end" bold>floor {g4(z)}</T><T x={X(z) - 8} y={52} anchor="end" fill={DIM}>below it, a limit is broken</T>
        <Cross x={X(low)} y={y} r={6} /><T x={X(low) + 14} y={y - 10} anchor="middle" fill={LOSS}>({HALL_NEAREST.x1}, {HALL_NEAREST.x2})</T>
        {inside.map((v) => <circle key={v} cx={X(v)} cy={y} r={6} fill={v === top ? REJECT : HEAT} stroke={PAPER} data-left={v} />)}
        <T x={X(top) + 10} y={36} anchor="start" bold>ceiling {top}</T><T x={X(top) + 10} y={52} anchor="start" fill={DIM}>({HALL_STANDS.x1}, {HALL_STANDS.x2}) stands</T>
      </svg>
    </Frame>
  );
}

// ---- 4. the tree, node by node ----------------------------------------------------------------------------------------------

const BOX: Record<number, Pt> = { 1: [200, 42], 2: [82, 142], 3: [288, 142], 4: [206, 242], 5: [330, 242] };
const VERDICT: Record<TreeNode["verdict"], { color: string; word: string }> = {
  branch: { color: INK, word: "split" }, empty: { color: LOSS, word: "closed: empty" }, whole: { color: HEAT, word: "closed: whole" }, bound: { color: REJECT, word: "closed by its floor" },
};
const BW = 112, BH = 52;

/** The tree up to node `step` on the left, the region of that node on the right. */
export function TreeFigure({ step }: { step: number }): JSX.Element {
  const nodes = HALL_TREE.nodes, now = nodes[step - 1]!;
  const cuts = nodes.filter((q) => q.split !== undefined && q.n < step && (q.n === now.parent || q.n === 1)).map((q) => q.split!);
  return (
    <Frame id="tree" caption="Left, the tree so far.  Right, the region of the node in view: what is left of the relaxed problem.  The gray strips are what the splits removed, and no dot stands inside one.">
      <Panels min={300}>
        <svg viewBox="0 0 400 290" style={wide(460)} role="img" aria-label={`Search tree with ${step} of ${nodes.length} nodes solved`} data-step={step}>
          {nodes.filter((q) => q.parent !== null).map((q) => {
            const [x, y] = BOX[q.n]!, [px, py] = BOX[q.parent!]!, on = q.n <= step;
            return (
              <g key={q.n} opacity={on ? 1 : 0.35}>
                <line x1={px} y1={py + BH / 2} x2={x} y2={y - BH / 2} stroke={on ? INK : DIM} strokeWidth={1.4} strokeDasharray={on ? undefined : "4 3"} />
                {on && <L x={(px + x) / 2 + (x < px ? -8 : 8)} y={(py + y) / 2 + 4} anchor={x < px ? "end" : "start"}>{limitSign(q)}</L>}
              </g>
            );
          })}
          {nodes.map((q) => {
            const [x, y] = BOX[q.n]!, on = q.n <= step, v = VERDICT[q.verdict];
            return (
              <g key={q.n} data-node={q.n} data-shown={on}>
                <rect x={x - BW / 2} y={y - BH / 2} width={BW} height={BH} rx={5} fill={PAPER} stroke={on ? v.color : DIM} strokeWidth={q.n === step ? 3.2 : 1.6} strokeDasharray={on ? undefined : "4 3"} opacity={on ? 1 : 0.45} />
                <T x={x} y={y - 11} fill={on ? INK : DIM} bold={q.n === step}>node {q.n}</T>
                {on && <T x={x} y={y + 4}>{q.answer === null ? "no point" : `${pair(q.answer.x)}: ${g4(q.answer.z)}`}</T>}
                {on && <T x={x} y={y + 19} fill={v.color} bold={q.verdict !== "branch"}>{v.word}</T>}
              </g>
            );
          })}
        </svg>
        <svg viewBox="0 0 400 330" style={wide(460)} role="img" aria-label={`Region of node ${step}${now.answer === null ? ", empty" : ` with its relaxed answer at ${pair(now.answer.x)}`}`}>
          <Lattice bounds={now.answer === null ? null : now.bounds} cut={cuts}>
            {now.answer !== null && <circle cx={LX(now.answer.x[0])} cy={LY(now.answer.x[1])} r={7.5} fill="none" stroke={VERDICT[now.verdict].color} strokeWidth={2.8} data-ring="" />}
            {now.answer !== null && <L x={LX(now.answer.x[0]) + 11} y={LY(now.answer.x[1]) - 9} bold>{g4(now.answer.z)}</L>}
            {now.answer === null && <L x={LX(0.2)} y={LY(0.42)} fill={LOSS} bold>below {now.bounds.hi[1] + 1} small reactors: nothing</L>}
          </Lattice>
        </svg>
      </Panels>
      <Key items={LIMIT_KEY.concat({ color: REJECT, name: "removed by a split" })} />
    </Frame>
  );
}

// ---- 5. the fixed charge and its relaxed shadow --------------------------------------------------------------------------------

export function FixedChargeFigure({ M }: { M: number }): JSX.Element {
  const X = scale(0, RU.capacity, 50, 380), Y = scale(0, 200, 268, 28), q = fixedCharge(DEMAND, M), real = (x: number): number => RU.fixed + RU.recovered * x;
  const end = Math.min(M, RU.capacity), be = breakEven(), gap = real(DEMAND) - q.relaxed;
  return (
    <Frame id="fixed-charge" caption={`M = ${M}.  The true cost starts at ${RU.fixed} EUR/h, the fixed charge.  The relaxed cost starts at zero and climbs to the true line only at a flow of M.  ${gap < 1e-9 ? `At ${DEMAND} kmol/h the two lines touch: the whole charge is paid.` : `At ${DEMAND} kmol/h it is ${g4(gap)} EUR/h too low: that part of the charge is not paid.`}`}>
      <svg viewBox="0 0 400 312" style={wide(540)} role="img" aria-label={`Cost of recovering solvent against the flow recovered: true cost, cost of buying the same flow, and relaxed cost with M equal to ${M}`}>
        <Axes x0={50} x1={380} y0={268} y1={28} X={X} Y={Y} xt={[0, 10, 20, 30, 40]} yt={[0, 50, 100, 150, 200]} xname="solvent, kmol/h" yname="cost, EUR/h" />
        <line x1={X(0)} y1={Y(0)} x2={X(RU.capacity)} y2={Y(RU.fresh * RU.capacity)} stroke={COLD} strokeWidth={1.8} data-line="buy" />
        <line x1={X(0)} y1={Y(RU.fixed)} x2={X(RU.capacity)} y2={Y(real(RU.capacity))} stroke={INK} strokeWidth={2.6} data-line="true" />
        <line x1={X(0)} y1={Y(0)} x2={X(end)} y2={Y(q.perUnit * end)} stroke={HEAT} strokeWidth={2.6} data-line="relaxed" data-per-kmol={q.perUnit} />
        <circle cx={X(0)} cy={Y(RU.fixed)} r={4.5} fill={PAPER} stroke={INK} strokeWidth={1.8} /><circle cx={X(0)} cy={Y(0)} r={4.5} fill={INK} />
        <circle cx={X(be)} cy={Y(RU.fresh * be)} r={4} fill={COLD} stroke={PAPER} />
        <L x={X(be) - 7} y={Y(RU.fresh * be) - 9} anchor="end">same cost at {be}</L>
        <line x1={X(DEMAND)} x2={X(DEMAND)} y1={268} y2={Y(q.relaxed)} stroke={DIM} strokeDasharray="3 3" />
        {gap > 1e-9 && <Thin from={[X(DEMAND), Y(q.relaxed)]} to={[X(DEMAND), Y(real(DEMAND))]} color={LOSS} both width={1.8} />}
        <circle cx={X(DEMAND)} cy={Y(q.relaxed)} r={5} fill={HEAT} stroke={PAPER} data-relaxed={q.relaxed} />
        <L x={X(DEMAND) + 8} y={Y(q.relaxed) + (gap > 1e-9 ? 15 : 17)} fill={HEAT} bold>{g4(q.relaxed)}</L><L x={X(DEMAND) - 6} y={Y(real(DEMAND)) - 8} anchor="end" bold>{real(DEMAND)}</L>
      </svg>
      <Key items={[{ color: INK, name: "with the unit, true cost" }, { color: HEAT, name: "with the unit, relaxed" }, { color: COLD, name: "fresh solvent" }]} />
    </Frame>
  );
}

// ---- 6. the curved limit and its tangents ------------------------------------------------------------------------------------------

export function TangentsFigure({ step }: { step: number }): JSX.Element {
  const X = scale(1, EV.nMax, 46, 382), Y = scale(0, 13, 276, 28), s = EFF_OA[step - 1]!, fine = Array.from({ length: 71 }, (_, i) => 1 + i / 10);
  const curve = fine.map((n): Pt => [X(n), Y(steamOf(n))]), floorLine = fine.map((n): Pt => [X(n), Y(Math.min(13, steamAllowed(s.cuts, n)))]);
  const top: Pt[] = [[X(EV.nMax), Y(13)], [X(1), Y(13)]], price = (n: number): number => (s.bound - EV.effectPrice * n) / EV.steamPrice;
  const n1 = Math.min(EV.nMax, s.bound / EV.effectPrice), n0 = Math.max(1, (s.bound - EV.steamPrice * 13) / EV.effectPrice), gap = steamOf(s.master.N) - s.master.S, met = gap < 1e-6;
  const Z = scale(60, 170, 40, 372);
  return (
    <Frame id="tangents" caption={`Step ${step}: ${step === 1 ? "one tangent" : `${step} tangents`}, drawn at ${s.cuts.map((c) => c.Nk).sort((a, b) => a - b).join(", ").replace(/, (\d+)$/, " and $1")} effects.  The orange region is what the straight lines allow; it always holds the true region above the curve.  ${met
      ? "The ring stands on the curve: the linear problem now answers a real design, and the search ends." : `The ring is the cheapest point of the orange region.  It stands ${g4(gap)} t/h below the curve, so its cost is a floor and not a design.`}  The dashed line joins the points of that cost.`}>
      <svg viewBox="0 0 400 320" style={wide(540)} role="img" aria-label={`Steam against the number of effects: the curved limit, ${step} tangents and the answer of the linear problem`} data-step={step}>
        <path d={path([...floorLine, ...top]) + "Z"} fill={HEAT} fillOpacity={0.14} data-outer="" /><path d={path([...curve, ...top]) + "Z"} fill={FLOW} fillOpacity={0.2} data-true="" />
        <Axes x0={46} x1={382} y0={276} y1={28} X={X} Y={Y} xt={effects()} yt={[0, 2, 4, 6, 8, 10, 12]} xname="N, number of effects" yname="S, steam in t/h" grid={false} />
        <line x1={X(n0)} y1={Y(price(n0))} x2={X(n1)} y2={Y(price(n1))} stroke={INK} strokeDasharray="5 4" strokeWidth={1.1} data-equal-cost={g4(s.bound)} />
        <path d={path(floorLine)} fill="none" stroke={HEAT} strokeWidth={2} /><path d={path(curve)} fill="none" stroke={INK} strokeWidth={2.4} />
        {evaporatorDesigns().map((d) => { const tried = s.cuts.some((c) => c.Nk === d.N); return <circle key={d.N} cx={X(d.N)} cy={Y(d.S)} r={tried ? 5.5 : 3.4} fill={tried ? HEAT : INK} stroke={PAPER} data-design={d.N} data-tried={tried} />; })}
        {Y(s.master.S) - Y(steamOf(s.master.N)) > 24 && <Thin from={[X(s.master.N), Y(s.master.S) - 8]} to={[X(s.master.N), Y(steamOf(s.master.N)) + 6]} color={LOSS} width={1.6} />}
        <circle cx={X(s.master.N)} cy={Y(s.master.S)} r={8} fill="none" stroke={LOSS} strokeWidth={2.4} data-master={s.master.N} />
        <L x={X(3.15)} y={Y(10.6)} fill={FLOW} bold>real designs: on or above the curve</L><L x={X(s.master.N) + (s.master.S < 1 ? 13 : -9)} y={Y(s.master.S) + (s.master.S < 1 ? -9 : 26)} anchor={s.master.S < 1 ? "start" : "end"} fill={LOSS} bold>floor {g4(s.bound)}</L>
      </svg>
      <svg viewBox="0 0 400 74" style={wide(540)} role="img" aria-label={`Floor ${g4(s.bound)} and best cost ${g4(s.best)} after step ${step}`} data-cost-strip={step}>
        {!met && <rect x={Z(s.bound)} y={28} width={Z(s.best) - Z(s.bound)} height={12} fill={REJECT} fillOpacity={0.35} />}
        <line x1={40} x2={372} y1={40} y2={40} stroke={INK} />
        {[60, 80, 100, 120, 140, 160].map((v) => <g key={v}><line x1={Z(v)} x2={Z(v)} y1={40} y2={45} stroke={INK} /><T x={Z(v)} y={57}>{v}</T></g>)}
        <T x={372} y={71} anchor="end" fill={DIM}>cost, EUR/h</T>
        <line x1={Z(s.bound)} x2={Z(s.bound)} y1={22} y2={40} stroke={LOSS} strokeWidth={4} /><circle cx={Z(s.best)} cy={40} r={5.5} fill={HEAT} stroke={PAPER} />
        <T x={Z(s.bound) - (met ? 8 : 0)} y={15} fill={LOSS} bold anchor={met ? "end" : s.best - s.bound < 20 ? "end" : "middle"}>floor {g4(s.bound)}</T><T x={Z(s.best) + (met ? 8 : 0)} y={15} fill={HEAT} bold anchor={met ? "start" : s.best - s.bound < 20 ? "start" : "middle"}>best {g4(s.best)}</T>
      </svg>
      <Key items={[{ color: INK, name: "the curved limit" }, { color: HEAT, name: "tangents, and designs tried" }, { color: LOSS, name: "answer of the linear problem" }]} />
    </Frame>
  );
}
