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
  twoElectrolyteRulersFigures -- the drawings of the chapter
  `two-electrolyte-rulers` (BACKLOG C1049), plain SVG on the shared marks.
  Every point, curve and count is a quantity of twoElectrolyteRulersFacts.ts;
  the map reads electrolyteChoiceFacts.ts and the path reads
  src/case/electrolyteChoice.ts.
\*---------------------------------------------------------------------------*/

import { CHOICE_PATH } from "../../case/electrolyteChoice.js";
import { MARK_NAME, REACH, REACH_MODELS, REACH_NAME, type ReachMark } from "./electrolyteChoiceFacts.js";
import {
  AAD25, DRAWN, EXITS, HOT_NACL, KCL_T, LABEL, NACL25, NACL_HEAT, NAOH, OLSSON, RULERS, RULER_NAME, WINDOW_T, cellOf, f, readBy, type CellKind, type HotPoint, type Ruler,
} from "./twoElectrolyteRulersFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

export const FIGURE_IDS = ["ruler-deviation", "set-triangle", "ruler-temperature", "caustic-heat", "reach-map", "salt-heat", "choice-path"] as const;
export const RULER_COLOR: Readonly<Record<Ruler, string>> = { pitzer: COLD, set: FLOW };
const OWN = WORK, ENRTL = HEAT;

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start", bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
/** Pitzer is a disc and the set a square, so the two are told apart without color. */
const Dot = ({ of, x, y, r = 3.2 }: { of: Ruler; x: number; y: number; r?: number }): JSX.Element =>
  of === "pitzer" ? <circle cx={x} cy={y} r={r} fill={COLD} data-dot={of} /> : <rect x={x - r} y={y - r} width={2 * r} height={2 * r} fill={FLOW} data-dot={of} />;
const RULER_KEY = RULERS.map((t) => ({ color: RULER_COLOR[t], name: RULER_NAME[t] }));

// ---- 1. the distance from one measured table --------------------------------------------------------------------

export function DeviationFigure(): JSX.Element {
  const X = scale(0, 6.2, 44, 332), Y = scale(-6, 6, 236, 28);
  const panel = (which: "gamma" | "phi", name: string): JSX.Element => (
    <svg viewBox="0 0 344 272" style={wide(430)} role="img" aria-label={`Deviation of Pitzer and of extended UNIQUAC from the measured ${name} of sodium chloride at 25 degrees Celsius`}>
      <Axes x0={44} x1={332} y0={236} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[-6, -3, 0, 3, 6]} xname="NaCl, mol/kg" yname={`${name}: deviation, %`} />
      <line x1={44} x2={332} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.4} />
      {RULERS.map((t) => <path key={t} data-curve={`${which}-${t}`} d={line(NACL25.map((r): Pt => [X(r.m), Y(r[t][which]!)]))} fill="none" stroke={RULER_COLOR[t]} strokeWidth={1.4} />)}
      {RULERS.map((t) => NACL25.map((r) => <Dot key={`${t}${r.m}`} of={t} x={X(r.m)} y={Y(r[t][which]!)} />))}
      <L x={X(6.1)} y={Y(4.9)} anchor="end" fill={FLOW} bold>mean {f(AAD25.NaCl.set[which], 2)} %</L>
      <L x={X(6.1)} y={Y(-1.1)} anchor="end" fill={COLD} bold>mean {f(AAD25.NaCl.pitzer[which], 2)} %</L>
      <L x={X(0.15)} y={Y(0) - 7} fill={DIM}>{which === "gamma" ? "the measured table" : ""}</L>
    </svg>
  );
  return (
    <Frame id="ruler-deviation" caption="The zero line is the measured table, and every mark is one of its rows.  The blue marks lie on the line.  The green ones swing below it and then above it: the set follows the shape of the salt and misses each row by a few per cent.  The means take the size of each deviation without its sign.">
      <Panels>{panel("gamma", "γ±")}{panel("phi", "φ")}</Panels>
      <Key items={RULER_KEY} />
    </Frame>
  );
}

// ---- 2. a closed set as a triangle of pairs ----------------------------------------------------------------------------

const KIND: Readonly<Record<CellKind, { color: string; opacity: number; name: string }>> = {
  water: { color: COLD, opacity: 0.45, name: "an ion with water" },
  opposite: { color: HEAT, opacity: 0.6, name: "a cation with an anion" },
  same: { color: FLOW, opacity: 0.4, name: "two ions of one sign" },
  fixed: { color: REJECT, opacity: 0.3, name: "fixed by the authors, not fitted" },
};
export function TriangleFigure(): JSX.Element {
  const s = 36, x0 = 62, y0 = 12, n = DRAWN.length;
  return (
    <Frame id="set-triangle" caption="Each cell is the interaction of two species, and its color says where the number came from.  The cells marked 1 are all that sodium chloride in water reads.  Potassium chloride in the same water adds the cells marked 2, among them potassium with sodium, which no single salt can give.  The last row is lithium: every cell is empty, so the engine stops.">
      <svg viewBox="0 0 392 380" style={wide(470)} role="img" aria-label="Triangle of the pairs of eight species in the set of 1996, by kind, with the cells read by sodium chloride, those added by potassium chloride, and an empty row for lithium">
        {DRAWN.map((a, i) => (
          <g key={a}>
            <T x={x0 - 8} y={y0 + s * i + 22} anchor="end" bold={i < 4}>{LABEL[a]}</T>
            {DRAWN.slice(0, i + 1).map((b, j) => {
              const k = KIND[cellOf(a, b).kind], by = readBy(a, b);
              return (
                <g key={b} data-cell={`${a}-${b}`} data-kind={cellOf(a, b).kind} data-read={by}>
                  <rect x={x0 + s * j + 1} y={y0 + s * i + 1} width={s - 2} height={s - 2} fill={k.color} fillOpacity={k.opacity} stroke={by ? INK : "none"} strokeWidth={by ? 1.8 : 0} strokeDasharray={by === 2 ? "4 2" : undefined} />
                  {by > 0 && <T x={x0 + s * j + s / 2} y={y0 + s * i + 22} bold>{by}</T>}
                </g>
              );
            })}
          </g>
        ))}
        <g data-row="outside">
          <T x={x0 - 8} y={y0 + s * n + 26} anchor="end" bold fill={LOSS}>Li⁺</T>
          {[...DRAWN, "Li"].map((b, j) => <g key={b}><rect x={x0 + s * j + 1} y={y0 + s * n + 5} width={s - 2} height={s - 2} fill="none" stroke={LOSS} strokeDasharray="3 3" /><T x={x0 + s * j + s / 2} y={y0 + s * n + 26} fill={LOSS}>?</T></g>)}
        </g>
        {DRAWN.map((b, j) => <T key={b} x={x0 + s * j + s / 2} y={y0 + s * (n + 1) + 20} size={10}>{LABEL[b]}</T>)}
        <T x={x0 + s * n + s / 2} y={y0 + s * (n + 1) + 20} size={10} fill={LOSS}>Li⁺</T>
      </svg>
      <Key items={(["water", "opposite", "same", "fixed"] as const).map((k) => ({ color: `color-mix(in srgb, ${KIND[k].color} ${100 * KIND[k].opacity}%, transparent)`, name: KIND[k].name }))} />
    </Frame>
  );
}

// ---- 3. the same distance, warmer and warmer -------------------------------------------------------------------------------

export function TemperatureFigure(): JSX.Element {
  const X = scale(-6, 130, 40, 334), Y = scale(0, 9.6, 236, 28);
  const panel = (salt: string, points: readonly HotPoint[], rows: string): JSX.Element => (
    <svg viewBox="0 0 344 272" style={wide(430)} role="img" aria-label={`Deviation of the activity coefficient of ${salt} from measured tables against temperature, for Pitzer and extended UNIQUAC`}>
      <rect x={X(WINDOW_T[0])} y={28} width={X(WINDOW_T[1]) - X(WINDOW_T[0])} height={208} fill={FLOW} fillOpacity={0.1} data-window="" />
      <Axes x0={40} x1={334} y0={236} y1={28} X={X} Y={Y} xt={[0, 25, 50, 75, 100, 125]} yt={[0, 2, 4, 6, 8]} xname="temperature, °C" yname="size of the deviation of γ±, %" />
      {RULERS.map((t) => points.map((p) => p.rows.map((r) => <circle key={`${t}${p.t}${r.m}`} cx={X(p.t) + (t === "set" ? 3 : -3)} cy={Y(Math.abs(r[t].gamma))} r={1.9} fill={RULER_COLOR[t]} fillOpacity={0.45} />)))}
      {RULERS.map((t) => <path key={t} data-mean={`${salt}-${t}`} d={line(points.map((p): Pt => [X(p.t), Y(p[t])]))} fill="none" stroke={RULER_COLOR[t]} strokeWidth={2.4} />)}
      {RULERS.map((t) => points.map((p) => <Dot key={`${t}${p.t}`} of={t} x={X(p.t)} y={Y(p[t])} r={4} />))}
      <L x={X(4)} y={46} bold>{salt}</L><L x={X(4)} y={60} fill={DIM}>{rows}</L>
      <T x={X(121)} y={120} fill={DIM}>no</T><T x={X(121)} y={133} fill={DIM}>rows</T>
    </svg>
  );
  return (
    <Frame id="ruler-temperature" caption="Large marks: mean over the measured rows at one temperature; small dots: the rows themselves.  Sodium chloride: the blue line stays below the green one all the way, because its Pitzer record was fitted over this range.  Potassium chloride: the blue line starts lower, climbs and crosses the green one, which stays level.  The shaded band is the window of the set; to its right neither salt has a measured row here.">
      <Panels>{panel("NaCl", HOT_NACL, "Archer's table")}{panel("KCl", KCL_T, "two tables")}</Panels>
      <Key items={RULER_KEY} />
    </Frame>
  );
}

// ---- 4. caustic soda past the limit of the set ----------------------------------------------------------------------------------

export function CausticFigure(): JSX.Element {
  const X1 = scale(0, 6.6, 44, 332), Y1 = scale(-0.2, 0.8, 236, 28), X2 = scale(0, 23, 40, 332), Y2 = scale(-0.6, 19, 236, 28);
  const inside = NAOH.rows.filter((r) => r.m <= 6.2);
  return (
    <Frame id="caustic-heat" caption="Heat of dilution of sodium hydroxide at 25 °C.  Left, up to the 6 mol/kg that the authors of the set state for hydroxide: the green curve rises, falls below zero and climbs with the measured dots, a little low.  Right, the same curve to 22 mol/kg, on a scale twenty times larger: past the dashed line it falls away from the dots, while the formulation written for this one liquid stays on them.">
      <Panels>
        <svg viewBox="0 0 344 272" style={wide(430)} role="img" aria-label="Heat of dilution of sodium hydroxide up to 6 mol per kilogram: measured rows and extended UNIQUAC">
          <Axes x0={44} x1={332} y0={236} y1={28} X={X1} Y={Y1} xt={[0, 2, 4, 6]} yt={[-0.2, 0, 0.2, 0.4, 0.6, 0.8]} xname="NaOH, mol/kg" yname="heat of dilution, kJ/mol" />
          <line x1={44} x2={332} y1={Y1(0)} y2={Y1(0)} stroke={INK} strokeWidth={1.2} /><line x1={X1(NAOH.limit)} x2={X1(NAOH.limit)} y1={28} y2={236} stroke={LOSS} strokeDasharray="5 3" />
          <path d={line(NAOH.curve.filter(([m]) => m! <= 6.3).map(([m, v]): Pt => [X1(m!), Y1(v! / 1000)]))} fill="none" stroke={FLOW} strokeWidth={2.4} />
          {inside.map((r) => <circle key={r.m} cx={X1(r.m)} cy={Y1(r.measured / 1000)} r={2.6} fill={INK} />)}
        </svg>
        <svg viewBox="0 0 344 272" style={wide(430)} role="img" aria-label="Heat of dilution of sodium hydroxide up to 22 mol per kilogram: measured rows, extended UNIQUAC and the dedicated formulation">
          <Axes x0={40} x1={332} y0={236} y1={28} X={X2} Y={Y2} xt={[0, 5, 10, 15, 20]} yt={[0, 5, 10, 15]} xname="NaOH, mol/kg" yname="heat of dilution, kJ/mol" />
          <line x1={X2(NAOH.limit)} x2={X2(NAOH.limit)} y1={28} y2={236} stroke={LOSS} strokeDasharray="5 3" />
          <path d={line(NAOH.curve.map(([m, v]): Pt => [X2(m!), Y2(v! / 1000)]))} fill="none" stroke={FLOW} strokeWidth={2.4} />
          {OLSSON.map((o) => <rect key={o.m} data-own={o.m} x={X2(o.m) - 5.5} y={Y2(o.L / 1000) - 5.5} width={11} height={11} fill="none" stroke={OWN} strokeWidth={2.2} transform={`rotate(45 ${X2(o.m)} ${Y2(o.L / 1000)})`} />)}
          {NAOH.rows.map((r) => <circle key={r.m} cx={X2(r.m)} cy={Y2(r.measured / 1000)} r={2.6} fill={INK} />)}
          <L x={X2(5.6)} y={46} fill={LOSS} anchor="end">limit of</L><L x={X2(5.6)} y={60} fill={LOSS} anchor="end">the set</L>
        </svg>
      </Panels>
      <Key items={[{ color: INK, name: "measured" }, { color: FLOW, name: "extended UNIQUAC" }, { color: OWN, name: "own formulation of NaOH-water" }]} />
    </Frame>
  );
}

// ---- 5. the reach of each model ----------------------------------------------------------------------------------------------------

const Mark = ({ mark, x, y, r = 9 }: { mark: ReachMark; x: number; y: number; r?: number }): JSX.Element =>
  mark === "held" ? <circle cx={x} cy={y} r={r} fill={FLOW} />
    : mark === "one" ? <g><circle cx={x} cy={y} r={r} fill="none" stroke={OWN} strokeWidth={2} /><circle cx={x} cy={y} r={r * 0.42} fill={OWN} /></g>
      : mark === "answers" ? <g><circle cx={x} cy={y} r={r} fill="none" stroke={ENRTL} strokeWidth={2} strokeDasharray="4 2.5" /><T x={x} y={y + 4} bold fill={ENRTL}>!</T></g>
        : <path d={`M${x - r * 0.7},${y - r * 0.7}L${x + r * 0.7},${y + r * 0.7}M${x + r * 0.7},${y - r * 0.7}L${x - r * 0.7},${y + r * 0.7}`} stroke={LOSS} strokeWidth={2.6} strokeLinecap="round" />;
const wrap = (text: string, at: number): string[] => text.replace(/ °C/g, "\u00a0°C").split(" ").reduce<string[]>((l, w) => {
  const last = l.at(-1);
  if (last === undefined || (last + " " + w).length > at) l.push(w); else l[l.length - 1] = `${last} ${w}`;
  return l;
}, []);
export function ReachFigure(): JSX.Element {
  const X = (j: number): number => 149 + 53 * j, Y = (i: number): number => 62 + 38 * i;
  return (
    <Frame id="reach-map" caption="Read a row to see who can take a task, and a column to see where a model ends.  Every row has a full disc or a ring except the two where data end; there each model either stops or answers on its own responsibility.  The table below says what stands behind each mark.">
      <svg viewBox="0 0 344 392" style={wide(480)} role="img" aria-label="Seven tasks by four kinds of model, each cell marked as held to measurements, answering without them, stopping, or held for one mixture">
        {REACH_MODELS.map((m, j) => wrap(REACH_NAME[m], 11).map((w, k, all) => <T key={w} x={X(j)} y={34 - 13 * (all.length - 1 - k)} bold>{w}</T>))}
        {REACH.map((r, i) => (
          <g key={r.id} data-reach={r.id}>
            <line x1={4} x2={338} y1={Y(i) - 19} y2={Y(i) - 19} stroke={DIM} strokeOpacity={0.3} />
            {wrap(r.task, 22).map((w, k, all) => <T key={w} x={6} y={Y(i) + 4 + 13 * (k - (all.length - 1) / 2)} anchor="start">{w}</T>)}
            {REACH_MODELS.map((m, j) => <g key={m} data-mark={r.cells[m].mark}><Mark mark={r.cells[m].mark} x={X(j)} y={Y(i)} /></g>)}
          </g>
        ))}
        {(["held", "one", "answers", "stops"] as const).map((k, i) => <g key={k}><Mark mark={k} x={i % 2 ? 158 : 14} y={346 + 26 * Math.floor(i / 2)} r={7} /><T x={(i % 2 ? 158 : 14) + 14} y={350 + 26 * Math.floor(i / 2)} anchor="start">{MARK_NAME[k].replace(": read the run", "")}</T></g>)}
      </svg>
    </Frame>
  );
}

// ---- 6. the heat of dilution of sodium chloride ----------------------------------------------------------------------------------------

export function SaltHeatFigure(): JSX.Element {
  const X = scale(0, 6.2, 48, 384), Y = scale(-2.2, 0.5, 256, 28);
  return (
    <Frame id="salt-heat" caption="Heat of dilution of sodium chloride at 25 °C.  The green curve needs no second model: it is the temperature slope of the same function that gives the activity coefficients.  It keeps the shape of the measured dots, runs below them up to 3 mol/kg and meets them after that.">
      <svg viewBox="0 0 400 292" style={wide(560)} role="img" aria-label="Heat of dilution of sodium chloride at 25 degrees Celsius against molality: 29 measured rows and extended UNIQUAC">
        <Axes x0={48} x1={384} y0={256} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[-2, -1.5, -1, -0.5, 0, 0.5]} xname="NaCl, mol/kg" yname="heat of dilution, kJ/mol" />
        <line x1={48} x2={384} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} />
        <path d={line(NACL_HEAT.curve.map(([m, v]): Pt => [X(m!), Y(v! / 1000)]))} fill="none" stroke={FLOW} strokeWidth={2.4} />
        {NACL_HEAT.rows.map((r) => <circle key={r.m} cx={X(r.m)} cy={Y(r.measured / 1000)} r={3} fill={INK} />)}
        <L x={X(1.7)} y={Y(0.22)}>above zero: diluting gives off heat</L><L x={X(2.6)} y={Y(-0.62)}>below zero: diluting takes heat in</L>
      </svg>
      <Key items={[{ color: INK, name: "measured" }, { color: FLOW, name: "extended UNIQUAC" }]} />
    </Frame>
  );
}

// ---- 7. the questions as a path ----------------------------------------------------------------------------------------------------------

const EXIT_COLOR: Readonly<Record<string, string>> = { amine: HEAT, mixedSolvent: HEAT, volatile: COLD, dedicated: WORK, oneSet: FLOW, record: REJECT, waters: COLD };
export function PathFigure(): JSX.Element {
  const h = 54, y = (i: number): number => 10 + h * i, last = CHOICE_PATH.length - 1;
  return (
    <Frame id="choice-path" caption="Follow the left side down until a question is answered with yes, then go right.  The order matters: what is in the liquid is asked before the temperature, because a second solvent or an amine takes most models out of the field whatever the temperature is.">
      <svg viewBox="0 0 338 392" style={wide(490)} role="img" aria-label="Seven questions one under the other; a yes leads right to a model and a no leads down to the next question">
        {CHOICE_PATH.map((s, i) => {
          const e = EXITS[s.use], c = EXIT_COLOR[s.use]!, q = wrap(s.asks, 29);
          return (
            <g key={s.use} data-exit={s.use}>
              <rect x={4} y={y(i)} width={178} height={38} rx={4} fill="none" stroke={INK} strokeOpacity={0.55} />
              {q.map((w, k) => <T key={w} x={12} y={y(i) + 23 + 14 * (k - (q.length - 1) / 2)} anchor="start">{w}</T>)}
              {i < last && <><Thin from={[34, y(i) + 38]} to={[34, y(i + 1)]} /><T x={42} y={y(i) + 50} anchor="start" size={10} fill={DIM}>no</T></>}
              <Thin from={[182, y(i) + 19]} to={[218, y(i) + 19]} color={c} width={1.8} />{i < last && <T x={197} y={y(i) + 14} size={10} fill={DIM}>yes</T>}
              <rect x={218} y={y(i)} width={116} height={38} rx={4} fill={c} fillOpacity={0.16} stroke={c} strokeWidth={1.6} />
              <T x={276} y={y(i) + 23} bold>{e.model}</T>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}
