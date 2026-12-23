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
  The drawn figures of the chapter "Intellectual property as competitive
  strategy" (BACKLOG C1030).

    ClockFigure    the periods of one patent on one time axis: who can read, who can
                   still file, and when the right to exclude is of use
    ClaimsFigure   the claim of an improvement inside the claim it improves, and whose
                   licence each maker needs

  The periods are those of DEADLINES and of Example 1; the second drawing applies
  one rule, that a claim covers what has all its features.
\*---------------------------------------------------------------------------*/

import { COLD, DIM, FLOW, Frame, HEAT, INK, PAPER, REJECT, T, WORK, wide } from "./figureMarks.js";
import { ASSUMED_LIFE_MONTHS, ASSUMED_PENDENCY_MONTHS, DEADLINES, TERM_MONTHS, addMonths, exclusionMonths } from "./ipStrategyLesson.js";

// ---- 1. the clock -------------------------------------------------------------------------------------------------------

const months = (id: string): number => DEADLINES.find((d) => d.id === id)!.months;
export interface ClockBar { id: string; name: string; from: number; to: number; color: string }
/** PAGE: the periods as bars, in months from the first filing. */
export function clockRows(): ClockBar[][] {
  const g = ASSUMED_PENDENCY_MONTHS, life = ASSUMED_LIFE_MONTHS;
  return [
    [{ id: "priority", name: "filing in other countries with the first date kept", from: 0, to: months("prio"), color: WORK }],
    [{ id: "pct", name: "national phase of an international filing still open", from: 0, to: months("pct"), color: WORK }],
    [{ id: "unread", name: "unpublished", from: 0, to: months("pub"), color: REJECT }, { id: "read", name: "public: every rival can read it", from: months("pub"), to: TERM_MONTHS, color: COLD }],
    [{ id: "pending", name: "pending", from: 0, to: g, color: REJECT }, { id: "right", name: "right to exclude", from: g, to: TERM_MONTHS, color: FLOW }],
    [{ id: "life", name: "commercial life of the invention", from: 0, to: life, color: HEAT }],
    [{ id: "used", name: "exclusion that is of use", from: g, to: g + exclusionMonths(g, life), color: INK }],
  ];
}
export function ClockFigure({ first, mark }: { first: string; mark?: React.ReactNode }): JSX.Element {
  const rows = clockRows(), x0 = 12, x1 = 388, X = (m: number): number => x0 + (m / TERM_MONTHS) * (x1 - x0), rowH = 34, y1 = 6 + rowH * rows.length, g = ASSUMED_PENDENCY_MONTHS, date = (m: number): string => addMonths(first, m) ?? "", used = rows[5]![0]!;
  return (
    <Frame id="patent-clock" mark={mark} caption={`The periods of one patent on one axis, to scale, from the first filing${date(0) ? ` on ${date(0)}` : ""}.  The decisions crowd into the first ${months("pct") / 12} years of ${TERM_MONTHS / 12}.  From month ${months("pub")} the rivals read the invention, and the right to exclude begins with the grant, here at month ${g}: for ${g - months("pub")} months the teaching is out and the right is still to come.  `
      + `At the other end the invention stops earning at month ${ASSUMED_LIFE_MONTHS}, before the term does.  What is left for use is the black bar, ${used.to - used.from} months of ${TERM_MONTHS}.  The date of grant and the commercial life are the assumptions of Example 1; the other periods are those of the table above.`}>
      <svg viewBox={`0 0 400 ${y1 + 36}`} style={wide(680)} role="img" aria-label={`Periods of a patent over ${TERM_MONTHS} months: ${rows.flat().map((b) => `${b.name} ${b.from} to ${b.to}`).join("; ")}`}>
        {rows.map((r, i) => {
          const y = 6 + i * rowH;
          return r.map((b, k) => {
            const second = k > 0, upper = r.length > 1 && k === 0, roomy = X(b.to) - X(b.from) > 90;
            return (
              <g key={b.id} data-bar={b.id} data-from={b.from} data-to={b.to}>
                <rect x={X(b.from)} y={y + 14} width={X(b.to) - X(b.from)} height={12} fill={b.color} opacity={0.85} data-width={X(b.to) - X(b.from)} />
                <T x={X(b.from) + (second ? 5 : 0)} y={y + (second ? 24 : 10)} anchor="start" size={10} bold={b.id === "used"} fill={second ? PAPER : INK}>{b.name}</T>
                {!upper && <T x={X(b.to) + (roomy ? -4 : 5)} y={y + 24} anchor={roomy ? "end" : "start"} size={9.5} fill={roomy ? PAPER : INK}>{date(b.to) ? `to ${date(b.to)}` : `to month ${b.to}`}</T>}
              </g>
            );
          });
        })}
        <line x1={x0} x2={x1} y1={y1 + 2} y2={y1 + 2} stroke={INK} />
        {[0, 5, 10, 15, 20].map((v) => <g key={v}><line x1={X(12 * v)} x2={X(12 * v)} y1={y1 + 2} y2={y1 + 6} stroke={INK} /><T x={X(12 * v)} y={y1 + 18} size={10}>{v}</T></g>)}
        <T x={x1} y={y1 + 32} anchor="end" size={10} fill={DIM}>years from the first filing</T>
      </svg>
    </Frame>
  );
}

// ---- 2. a claim inside a claim --------------------------------------------------------------------------------------------

export interface Claim { id: "first" | "second"; owner: string; features: readonly string[] }
const TURBINE = "the turbine of the first claim", COOLED = "cooled blades";
export const CLAIMS: readonly Claim[] = [{ id: "first", owner: "first owner", features: [TURBINE] }, { id: "second", owner: "improver", features: [TURBINE, COOLED] }];
export const MACHINES: readonly { id: string; name: string; features: readonly string[] }[] = [
  { id: "plain", name: "turbine, blades uncooled", features: [TURBINE] },
  { id: "cooled", name: "turbine, blades cooled", features: [TURBINE, COOLED] },
  { id: "other", name: "cooled blades, other engine", features: [COOLED] },
];
/** A claim covers a machine that has every one of its features, whatever else the machine has. */
export const covers = (c: Claim, m: { features: readonly string[] }): boolean => c.features.every((f) => m.features.includes(f));
/** The owners whose consent `maker` needs to make the machine: those of the claims that cover it, the maker's own left out. */
export const consents = (m: { features: readonly string[] }, maker: string): string[] => CLAIMS.filter((c) => covers(c, m) && c.owner !== maker).map((c) => c.owner);

export function ClaimsFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const makers = [...CLAIMS.map((c) => c.owner), "anyone else"], cx = [196, 274, 352], yT = 196, rowH = 24, spot: Record<string, [number, number]> = { plain: [64, 84], cooled: [196, 118], other: [340, 118] };
  const said = (m: typeof MACHINES[number], who: string): string => { const q = consents(m, who); return q.length === 0 ? "none" : q.length === CLAIMS.length ? "both" : q[0]!; };
  return (
    <Frame id="claim-in-claim" mark={mark} caption={"A scheme of the two patents of this section.  A claim covers every machine that has all its features, whatever is added, so the claim with more features is the smaller area, and it lies inside the other.  The table gives, for each machine and each maker, whose consent is needed.  "
      + "The improver holds a patent and still asks the first owner before making the improved machine, since a patent is a right to stop others and gives its owner no leave to make; the first owner in turn asks the improver before cooling the blades.  Each holds what the other needs, which is why the matter usually ends in a cross-license.  With the first patent expired, the outer area opens to all and the inner one stays."}>
      <svg viewBox={`0 0 400 ${yT + rowH * MACHINES.length + 4}`} style={wide(660)} role="img" aria-label="The claim of the improvement drawn inside the first claim, with the consents each maker needs">
        <rect x={10} y={8} width={276} height={148} rx={10} fill={COLD} fillOpacity={0.13} stroke={COLD} strokeWidth={1.8} /><T x={20} y={25} anchor="start" bold fill={COLD}>first claim: the turbine</T>
        <rect x={118} y={58} width={158} height={88} rx={8} fill={HEAT} fillOpacity={0.18} stroke={HEAT} strokeWidth={1.8} /><T x={197} y={75} bold fill={HEAT}>second claim: the turbine</T><T x={197} y={88} bold fill={HEAT}>with cooled blades</T>
        <T x={343} y={25} fill={DIM}>outside both</T>
        {MACHINES.map((m, i) => { const [x, y] = spot[m.id]!; return <g key={m.id} data-machine={m.id} data-in={CLAIMS.filter((c) => covers(c, m)).map((c) => c.id).join(" ")}><circle cx={x} cy={y} r={9} fill={PAPER} stroke={INK} strokeWidth={1.5} /><T x={x} y={y + 4} bold>{String.fromCharCode(65 + i)}</T></g>; })}
        <T x={10} y={yT - 10} anchor="start" size={10} fill={DIM}>consent needed by</T>{makers.map((k, i) => <T key={k} x={cx[i]!} y={yT - 10} size={10} bold>{k}</T>)}
        <line x1={10} x2={392} y1={yT - 3} y2={yT - 3} stroke={INK} />
        {MACHINES.map((m, r) => { const y = yT + rowH * r + 14; return (
          <g key={m.id} data-consents={m.id}><T x={10} y={y} anchor="start" size={10}><tspan fontWeight={700}>{String.fromCharCode(65 + r)}</tspan>{` ${m.name}`}</T>
            {makers.map((k, i) => { const s = said(m, k); return <T key={k} x={cx[i]!} y={y} size={10} fill={s === "none" ? FLOW : INK} bold={s === "none"}>{s === "none" || s === "both" ? s : `the ${s}`}</T>; })}
            {r < MACHINES.length - 1 && <line x1={10} x2={392} y1={y + 8} y2={y + 8} stroke={DIM} strokeOpacity={0.4} />}
          </g>); })}
      </svg>
    </Frame>
  );
}
