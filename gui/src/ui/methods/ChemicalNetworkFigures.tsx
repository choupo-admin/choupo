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
  ChemicalNetworkFigures -- the figures of the chapter `chemical-network`
  (BACKLOG C139), plain SVG on the shared marks.  Every length that stands for a
  quantity and every printed number comes from chemicalNetworkFacts.ts.
\*---------------------------------------------------------------------------*/

import {
  AMMONIA_YEARS, ANILINE, CARGOES, GAS_NH3, GAS_UREA, H2_HEADER, H2_NH3, INSIDE, LINKS, METHANE_PER_H2, NH3_UREA, PAIR_YEARS, PLACES, RECIPE, R_CAUSTIC, UREA_YEARS, YEAR,
  ACETONE, ammoniaImport, boils, breakEven, f, g, gas, pairLeft, place, powerBill, showSpread, spread, tens, tradeShare, unitValue, uv,
} from "./chemicalNetworkFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11, bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO} fontWeight={bold ? 700 : undefined}>{children}</text>;
const YEAR_COLOR: Readonly<Record<number, string>> = { 2019: COLD, 2021: FLOW, 2022: LOSS, 2024: WORK };

// ---- 1. four recipes ---------------------------------------------------------------------------------------

interface Part { name: string; v: number; color: string }
const R = RECIPE, IN_ANILINE = R.aniline.nitrobenzene + R.aniline.hydrogen, IN_BENZENE = R.benzene.toluene + R.benzene.hydrogen, IN_CHLORINE = R.chlorine.salt + R.chlorine.water;
export const CARDS: readonly { id: string; name: string; in: readonly Part[]; out: readonly Part[]; energy: string }[] = [
  { id: "aniline", name: "1 t of aniline", in: [{ name: "nitrobenzene", v: R.aniline.nitrobenzene, color: REJECT }, { name: "hydrogen", v: R.aniline.hydrogen, color: COLD }],
    out: [{ name: "aniline", v: 1, color: FLOW }, { name: "water, losses", v: IN_ANILINE - 1, color: LOSS }], energy: `heat in ${f(R.aniline.heat)} MWh, steam out ${f(R.aniline.steamHeat)} MWh` },
  { id: "benzene", name: "1 t of benzene", in: [{ name: "toluene", v: R.benzene.toluene, color: REJECT }, { name: "hydrogen", v: R.benzene.hydrogen, color: COLD }],
    out: [{ name: "benzene", v: 1, color: FLOW }, { name: "methane, losses", v: IN_BENZENE - 1, color: LOSS }], energy: `heat in ${f(R.benzene.heat)} MWh, cooling ${f(R.benzene.cooling)} MWh` },
  { id: "acetone", name: "1 t of acetone", in: [{ name: "isopropanol", v: R.acetone.isopropanol, color: REJECT }],
    out: [{ name: "acetone", v: 1, color: FLOW }, { name: "hydrogen, losses", v: R.acetone.isopropanol - 1, color: LOSS }], energy: `heat in ${f(R.acetone.heat)} MWh` },
  { id: "chlorine", name: "1 t of chlorine", in: [{ name: "salt", v: R.chlorine.salt, color: REJECT }, { name: "water", v: R.chlorine.water, color: COLD }],
    out: [{ name: "chlorine", v: 1, color: FLOW }, { name: "caustic soda, hydrogen", v: IN_CHLORINE - 1, color: HEAT }], energy: "electricity in 2.6 MWh" },
];
export function RecipesFigure(): JSX.Element {
  const X = scale(0, 2.2, 46, 420), H = 78;
  const bar = (parts: readonly Part[], y: number): JSX.Element[] => {
    let at = 0;
    return parts.map((p) => {
      const x0 = X(at), x1 = X(at + p.v); at += p.v;
      const narrow = x1 - x0 < 40;
      return (
        <g key={p.name} data-part={p.name} data-t={p.v}>
          <rect x={x0} y={y} width={x1 - x0} height={18} fill={p.color} stroke={PAPER} />
          {narrow ? <T x={x1 + 4} y={y + 13} anchor="start">{p.name} {g(p.v, 2)}</T> : p.name.length * 5.6 + 24 < x1 - x0 ? <T x={(x0 + x1) / 2} y={y + 13} fill={PAPER} bold>{p.name} {g(p.v)}</T>
            : <T x={x1 + 4} y={y + 13} anchor="start">{p.name} {g(p.v)}</T>}
        </g>
      );
    });
  };
  return (
    <Frame id="recipes" caption="Four recipes, in tonnes for each tonne of product, all on one scale.  The upper bar enters, the lower bar leaves.  The energy stands beside the name of the product.">
      <svg viewBox={`0 0 430 ${4 * H + 4}`} style={wide(620)} role="img" aria-label="Bars of what enters and what leaves four plants for each tonne of product">
        {CARDS.map((c, i) => (
          <g key={c.id} data-recipe={c.id}>
            <T x={4} y={i * H + 14} anchor="start" size={12} bold>{c.name}</T><T x={424} y={i * H + 14} anchor="end" fill={DIM}>{c.energy}</T>
            <T x={4} y={i * H + 35} anchor="start" fill={DIM}>in</T><T x={4} y={i * H + 57} anchor="start" fill={DIM}>out</T>
            {bar(c.in, i * H + 22)}{bar(c.out, i * H + 44)}
          </g>
        ))}
      </svg>
    </Frame>
  );
}

// ---- 2. the walk of the gas price ------------------------------------------------------------------------------

export function ChainFigure(): JSX.Element {
  const boxes = [{ x: 4, name: "natural gas" }, { x: 118, name: "hydrogen" }, { x: 232, name: "ammonia" }, { x: 346, name: "urea" }], factor = [`× ${f(METHANE_PER_H2, 2)}`, `× ${g(H2_NH3)}`, `× ${g(NH3_UREA)}`];
  return (
    <Frame id="chain" caption="The chain from natural gas to urea.  Each factor says how many tonnes of the left box go into one tonne of the right box.">
      <svg viewBox="0 0 430 66" style={wide(600)} role="img" aria-label="Chain of four boxes with the recipe factor on each arrow">
        {boxes.map((b) => <g key={b.name}><rect x={b.x} y={28} width={80} height={30} rx={6} fill="none" stroke={INK} strokeWidth={1.4} /><T x={b.x + 40} y={47}>{b.name}</T></g>)}
        {factor.map((t, i) => <g key={t}><Thin from={[boxes[i]!.x + 82, 43]} to={[boxes[i + 1]!.x - 2, 43]} width={1.8} /><T x={boxes[i]!.x + 97} y={18} bold>{t}</T></g>)}
      </svg>
    </Frame>
  );
}

export function WalkFigure({ price }: { price: number }): JSX.Element {
  const panel = (id: string, name: string, slope: number, years: readonly number[], v: (y: number) => number, top: number, ticks: readonly number[]): JSX.Element => {
    const X = scale(0, 100, 46, 372), Y = scale(0, top, 226, 30);
    return (
      <svg key={id} viewBox="0 0 390 268" style={wide(430)} role="img" aria-label={`Unit value of ${name} against the price of natural gas, by year`} data-panel={id}>
        <Axes x0={46} x1={372} y0={226} y1={30} X={X} Y={Y} xt={[0, 20, 40, 60, 80, 100]} yt={ticks} xname="natural gas, EUR/MWh" yname={`${name}, EUR/t`} />
        <path d={`M${X(0)},${Y(0)}L${X(100)},${Y(100 * slope)}`} stroke={HEAT} strokeWidth={2.4} /><L x={X(97)} y={Y(97 * slope) + 44} anchor="end" fill={HEAT}>gas inside one tonne</L>
        <line x1={X(price)} x2={X(price)} y1={226} y2={30} stroke={WORK} strokeDasharray="5 4" /><circle cx={X(price)} cy={Y(price * slope)} r={5.5} fill={WORK} stroke={PAPER} data-at={price} />
        {years.map((y) => <g key={y} data-year={y}><circle cx={X(gas(y))} cy={Y(v(y))} r={4.5} fill={INK} stroke={PAPER} /><L x={X(gas(y)) + (y === 2022 ? -8 : y === 2024 ? -3 : y === 2020 ? -4 : 7)} y={Y(v(y)) + (y === 2024 ? -9 : y === 2020 ? -9 : 4)} anchor={y === 2022 ? "end" : y === 2024 || y === 2020 ? "middle" : "start"}>{y}</L></g>)}
      </svg>
    );
  };
  return (
    <Frame id="walk" caption="Points: what ammonia (imports) and urea (sold in the EU) brought in each year.  Orange line: the gas that becomes their hydrogen.  Violet: the price set by the control.">
      <Panels min={320}>{panel("ammonia", "ammonia", GAS_NH3, AMMONIA_YEARS, ammoniaImport, 1300, [0, 200, 400, 600, 800, 1000, 1200])}{panel("urea", "urea", GAS_UREA, UREA_YEARS, (y) => uv("urea", y), 900, [0, 200, 400, 600, 800])}</Panels>
    </Frame>
  );
}

// ---- 3. spreads ---------------------------------------------------------------------------------------------------

export function SpreadFigure(): JSX.Element {
  const years = [2019, 2020, 2021, 2022, 2023, 2024];
  return (
    <Frame id="spreads" caption="Spread of four links at sold unit values: product less feed, in EUR for each tonne of product, on one scale.  A dash marks a year without a usable figure.">
      <Panels min={250}>
        {LINKS.map((l) => {
          const X = (i: number): number => 40 + i * 41, Y = scale(-300, 1300, 178, 26);
          return (
            <svg key={l.id} viewBox="0 0 290 212" style={wide(360)} role="img" aria-label={`Spread of the link ${l.name} by year`} data-link={l.id}>
              <T x={4} y={13} anchor="start" size={12} bold>{l.name}</T>
              {[0, 500, 1000].map((v) => <g key={v}><line x1={32} x2={286} y1={Y(v)} y2={Y(v)} stroke={v ? DIM : INK} strokeOpacity={v ? 0.25 : 1} /><T x={28} y={Y(v) + 4} anchor="end">{v}</T></g>)}
              {years.map((y, i) => {
                if (!l.years.includes(y)) return <g key={y}><T x={X(i) + 16} y={Y(0) - 6} fill={DIM}>–</T><T x={X(i) + 16} y={204} fill={DIM}>{y}</T></g>;
                const s = spread(l.id, y);
                return (
                  <g key={y} data-spread={s}>
                    <rect x={X(i) + 3} y={Math.min(Y(0), Y(s))} width={26} height={Math.abs(Y(s) - Y(0))} fill={s < 0 ? LOSS : FLOW} />
                    <T x={X(i) + 16} y={s < 0 ? Y(s) + 13 : Y(s) - 5}>{showSpread(l.id, y)}</T><T x={X(i) + 16} y={204}>{y}</T>
                  </g>
                );
              })}
            </svg>
          );
        })}
      </Panels>
    </Frame>
  );
}

// ---- 4. the pair ------------------------------------------------------------------------------------------------------

export function PairFigure(): JSX.Element {
  const X = scale(0, 900, 46, 414), Y = scale(0, 500, 278, 30);
  return (
    <Frame id="pair" caption="Chlorine and caustic soda, one color for each year.  Line: the pairs of prices that just pay the electricity.  Point: what the two were sold for, with the range left by the rounding of the statistics.">
      <svg viewBox="0 0 430 322" style={wide(600)} role="img" aria-label="Price of chlorine against price of caustic soda with the electricity line and the observed point of four years">
        <Axes x0={46} x1={414} y0={278} y1={30} X={X} Y={Y} xt={[0, 200, 400, 600, 800]} yt={[0, 100, 200, 300, 400, 500]} xname="caustic soda, EUR/t" yname="chlorine, EUR/t" />
        {PAIR_YEARS.map((y) => {
          const c = YEAR_COLOR[y]!, b = powerBill(y), cl = unitValue("chlorine", y)!, na = unitValue("caustic", y)!;
          return (
            <g key={y} data-year={y} data-x={na.v} data-y={cl.v}>
              <path d={`M${X(0)},${Y(b)}L${X(b / R_CAUSTIC)},${Y(0)}`} stroke={c} strokeWidth={2.2} />
              <line x1={X(na.v)} x2={X(na.v)} y1={Y(cl.low)} y2={Y(cl.high)} stroke={c} strokeWidth={1.4} /><line x1={X(na.low)} x2={X(na.high)} y1={Y(cl.v)} y2={Y(cl.v)} stroke={c} strokeWidth={1.4} />
              <circle cx={X(na.v)} cy={Y(cl.v)} r={6} fill={c} stroke={PAPER} strokeWidth={1.5} />
              <L x={X(na.v) + 9} y={Y(cl.v) + (y === 2021 ? -8 : y === 2022 ? -9 : 16)} fill={c} bold>{y}</L>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ---- 5. the caustic buyer ------------------------------------------------------------------------------------------------

export const LINE_YEARS = [2019, 2022, 2024] as const;
export function CausticFigure({ price, burned }: { price: number; burned: boolean }): JSX.Element {
  const X = scale(0, 800, 46, 414), Y = scale(-200, 1000, 278, 30);
  return (
    <Frame id="caustic" caption={`Money left after the electricity for one tonne of chlorine, against the price of caustic soda, with chlorine at the value of each year.  Open circles: nothing left.  Full circles: the caustic soda price of that year.${burned ? "  The hydrogen is burned by a neighbor." : "  The hydrogen is vented."}`}>
      <svg viewBox="0 0 430 322" style={wide(600)} role="img" aria-label="Money left after the electricity against the caustic soda price for three years">
        <Axes x0={46} x1={414} y0={278} y1={30} X={X} Y={Y} xt={[0, 200, 400, 600, 800]} yt={[-200, 0, 200, 400, 600, 800, 1000]} xname="caustic soda, EUR/t" yname="money left, EUR/t of chlorine" />
        <line x1={46} x2={414} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.4} />
        {LINE_YEARS.map((y) => {
          const c = YEAR_COLOR[y]!, b = breakEven(y, burned), own = uv("caustic", y);
          return (
            <g key={y} data-year={y} data-even={b}>
              <path d={`M${X(0)},${Y(pairLeft(y, 0, burned))}L${X(800)},${Y(pairLeft(y, 800, burned))}`} stroke={c} strokeWidth={y === YEAR ? 2.8 : 1.8} />
              {b > 0 && <circle cx={X(b)} cy={Y(0)} r={5} fill={PAPER} stroke={c} strokeWidth={2} />}<circle cx={X(own)} cy={Y(pairLeft(y, own, burned))} r={4.5} fill={c} stroke={PAPER} />
            </g>
          );
        })}
        <line x1={X(price)} x2={X(price)} y1={278} y2={30} stroke={INK} strokeDasharray="5 4" /><circle cx={X(price)} cy={Y(pairLeft(YEAR, price, burned))} r={6.5} fill={WORK} stroke={PAPER} strokeWidth={1.5} data-at={pairLeft(YEAR, price, burned)} />
      </svg>
      <Key items={LINE_YEARS.map((y) => ({ color: YEAR_COLOR[y]!, name: String(y) }))} />
    </Frame>
  );
}

// ---- 6. inside the fence and across it ---------------------------------------------------------------------------------------

export function InsideFigure(): JSX.Element {
  const X = scale(0, 40, 8, 380), i = INSIDE, rows = [
    { id: "effluent", y: 26, name: `gas from the reactor, ${f(ANILINE.effluent_T[0]!, 0)} to ${f(ANILINE.effluent_T[1]!, 0)} K`, v: ANILINE.effluent_kW, color: HEAT },
    { id: "feed", y: 72, name: `gas to the reactor, ${f(ANILINE.feed_T[0]!, 0)} to ${f(ANILINE.feed_T[1]!, 0)} K`, v: ANILINE.feed_kW, color: COLD }];
  const parts = [{ id: "hotFeed", name: "feed", v: i.feed, color: COLD }, { id: "columns", name: "own columns", v: i.columns, color: WORK }, { id: "left", name: "left", v: i.most, color: HEAT }];
  let at = 0;
  return (
    <svg viewBox="0 0 430 226" style={wide(520)} role="img" aria-label="Heat given by the reactor effluent, heat needed by the feed, and what is left as steam">
      {rows.map((r) => <g key={r.id} data-heat={r.id} data-mw={r.v / 1000}><T x={8} y={r.y - 6} anchor="start">{r.name}</T><rect x={X(0)} y={r.y} width={X(r.v / 1000) - X(0)} height={22} fill={r.color} /><T x={X(r.v / 1000) + 5} y={r.y + 16} anchor="start" bold>{f(r.v / 1000)}</T></g>)}
      <T x={8} y={130} anchor="start">hot enough to make steam: {f(i.hot / 1000)} MW, and who needs it first</T>
      {parts.map((p) => { const x0 = X(at / 1000), x1 = X((at + p.v) / 1000); at += p.v; return <g key={p.id} data-part={p.id} data-mw={p.v / 1000}><rect x={x0} y={138} width={x1 - x0} height={24} fill={p.color} stroke={PAPER} /><T x={(x0 + x1) / 2} y={154} fill={PAPER} bold>{f(p.v / 1000)}</T><T x={(x0 + x1) / 2} y={177} fill={DIM}>{p.name}</T></g>; })}
      <line x1={X(0)} x2={X(40)} y1={196} y2={196} stroke={INK} />{[0, 10, 20, 30, 40].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={196} y2={200} stroke={INK} /><T x={X(v)} y={213}>{v}</T></g>)}<T x={426} y={213} anchor="end" fill={DIM}>MW</T>
    </svg>
  );
}

export function AcrossFigure(): JSX.Element {
  const need = H2_HEADER.aniline + H2_HEADER.benzene, X = scale(0, 1100, 8, 420), S = scale(0, 9, 8, 420), most = INSIDE.most / 1000, use = ACETONE.steam_kW / 1000;
  const bar = (y: number, x1: number, color: string, id: string, v: number): JSX.Element => <rect x={8} y={y} width={x1 - 8} height={20} fill={color} data-header={id} data-v={v} />;
  return (
    <svg viewBox="0 0 430 226" style={wide(520)} role="img" aria-label="Hydrogen and steam headers: what is offered beside what is needed">
      <T x={8} y={14} anchor="start" bold size={12}>hydrogen, kg/h</T>
      {bar(22, X(H2_HEADER.offered), COLD, "h2-offered", H2_HEADER.offered)}<T x={X(H2_HEADER.offered) + 6} y={37} anchor="start">offered by the acetone plant: {f(H2_HEADER.offered, 0)}</T>
      {bar(48, X(H2_HEADER.aniline), REJECT, "h2-aniline", H2_HEADER.aniline)}<rect x={X(H2_HEADER.aniline)} y={48} width={X(need) - X(H2_HEADER.aniline)} height={20} fill={DIM} opacity={0.6} data-header="h2-benzene" data-v={H2_HEADER.benzene} />
      <T x={X(H2_HEADER.aniline / 2)} y={62} fill={PAPER} bold>aniline {f(H2_HEADER.aniline, 0)}</T><T x={X(H2_HEADER.aniline + H2_HEADER.benzene / 2)} y={62} fill={PAPER} bold>benz. {f(H2_HEADER.benzene, 0)}</T><T x={8} y={84} anchor="start" fill={DIM}>needed: {f(need, 0)}</T>
      <T x={8} y={126} anchor="start" bold size={12}>steam, MW</T>
      {bar(134, S(most), HEAT, "steam-most", most)}<T x={S(most / 2)} y={148} fill={PAPER} bold>aniline plant, at most {f(most)}</T>
      {bar(160, S(use), REJECT, "steam-use", use)}<T x={S(use) + 6} y={175} anchor="start">needed by the acetone plant: {f(use)}</T><T x={8} y={200} anchor="start" fill={DIM}>nothing at all, if the reactor gas simply heats the feed</T>
    </svg>
  );
}
export function ParkFigure(): JSX.Element {
  return (
    <Frame id="park" caption="Left: the heat inside the aniline plant, in MW.  The first two bars could cancel in one exchanger.  The third counts only the gas hot enough to make steam.  Right: the two headers across the fence, offer above and need below.">
      <Panels min={340}><InsideFigure /><AcrossFigure /></Panels>
    </Frame>
  );
}

// ---- 7. what travels ---------------------------------------------------------------------------------------------------------------

const NAME_AT: Readonly<Record<string, { dx: number; dy: number; a: "start" | "middle" | "end" }>> = {
  hydrogen: { dx: 9, dy: 4, a: "start" }, ethylene: { dx: -8, dy: 4, a: "end" }, propylene: { dx: -8, dy: 4, a: "end" }, chlorine: { dx: 9, dy: 4, a: "start" }, ammonia: { dx: -8, dy: -5, a: "end" }, vinylChloride: { dx: 8, dy: 12, a: "start" },
  acetone: { dx: -8, dy: -6, a: "end" }, methanol: { dx: 9, dy: 4, a: "start" }, benzene: { dx: -7, dy: 12, a: "end" }, dichloroethane: { dx: 2, dy: 18, a: "middle" }, toluene: { dx: 9, dy: 8, a: "start" }, aniline: { dx: 0, dy: -9, a: "middle" },
};
export function CargoFigure(): JSX.Element {
  const X = scale(0, 500, 46, 414), lg = scale(-2, 3, 278, 30), Y = (v: number): number => lg(Math.log10(v)), room = 298;
  return (
    <Frame id="cargo" caption={`Trade across the border of the EU in ${YEAR}, exports plus imports, in per cent of what the EU made, against the normal boiling point.  Blue: gases at room temperature.  Green: liquids.`}>
      <svg viewBox="0 0 430 322" style={wide(620)} role="img" aria-label="Share of production traded against the boiling point for twelve products">
        <rect x={46} y={30} width={X(room) - 46} height={248} fill={COLD} opacity={0.08} />
        {[-2, -1, 0, 1, 2, 3].map((k) => <g key={k}><line x1={46} x2={414} y1={lg(k)} y2={lg(k)} stroke={DIM} strokeOpacity={0.25} /><T x={40} y={lg(k) + 4} anchor="end">{k < 0 ? (10 ** k).toFixed(-k) : 10 ** k}</T></g>)}
        {[0, 100, 200, 300, 400, 500].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={278} y2={282} stroke={INK} /><T x={X(v)} y={294}>{v}</T></g>)}
        <line x1={46} x2={414} y1={278} y2={278} stroke={INK} /><line x1={46} x2={46} y1={278} y2={30} stroke={INK} /><T x={8} y={18} anchor="start" fill={DIM}>traded, % of production</T><T x={414} y={312} anchor="end" fill={DIM}>normal boiling point, K</T>
        <L x={X(room) - 5} y={270} anchor="end" fill={DIM}>gas at 298 K</L><L x={X(room) + 5} y={270} fill={DIM}>liquid at 298 K</L>
        {CARGOES.map((c) => { const s = tradeShare(c.id), n = NAME_AT[c.id]!, p: Pt = [X(c.T), Y(s)]; return <g key={c.id} data-cargo={c.id} data-share={s} data-tb={boils(c.id as "hydrogen")}><circle cx={p[0]} cy={p[1]} r={5} fill={c.T < room ? COLD : FLOW} stroke={PAPER} strokeWidth={1.3} /><L x={p[0] + n.dx} y={p[1] + n.dy} anchor={n.a}>{c.name}</L></g>; })}
      </svg>
    </Frame>
  );
}

// ---- 8. four placements ---------------------------------------------------------------------------------------------------------------

export function PlacesFigure(): JSX.Element {
  const X = scale(-300, 750, 8, 422), H = 66;
  return (
    <Frame id="places" caption={`Four cell rooms, in EUR for each tonne of chlorine, ${YEAR}.  To the right of the line: what the two products bring.  To the left: what electricity and freight take.  The freight is synthetic and the cheap electricity assumed.`}>
      <svg viewBox={`0 0 430 ${4 * H + 6}`} style={wide(620)} role="img" aria-label="Income, electricity, freight and what is left for four placements of a cell room">
        {PLACES.map((p, i) => {
          const q = place(p.id), y = i * H + 22, seg = [{ id: "chlorine", a: 0, b: q.chlorine, c: FLOW, t: `chlorine ${f(q.chlorine, 0)}` }, { id: "caustic", a: q.chlorine, b: q.chlorine + q.caustic, c: HEAT, t: `caustic soda ${f(q.caustic, 0)}` },
            { id: "power", a: -q.power, b: 0, c: WORK, t: f(q.power, 0) }, { id: "freight", a: -q.power - q.freight, b: -q.power, c: REJECT, t: f(q.freight, 0) }].filter((s) => s.b - s.a > 0);
          return (
            <g key={p.id} data-place={p.id} data-left={q.left}>
              <T x={8} y={y - 7} anchor="start" size={12} bold>{p.name}</T><T x={422} y={y - 7} anchor="end" bold fill={q.left < 0 ? LOSS : INK}>left: about {tens(q.left)}</T>
              {seg.map((s) => <g key={s.id} data-part={s.id} data-eur={s.b - s.a}><rect x={X(s.a)} y={y} width={X(s.b) - X(s.a)} height={22} fill={s.c} stroke={PAPER} /><T x={(X(s.a) + X(s.b)) / 2} y={y + 15} fill={PAPER} bold>{s.t}</T></g>)}
              <line x1={X(0)} x2={X(0)} y1={y - 3} y2={y + 25} stroke={INK} strokeWidth={1.6} />
            </g>
          );
        })}
      </svg>
      <Key items={[{ color: FLOW, name: "chlorine" }, { color: HEAT, name: "caustic soda" }, { color: WORK, name: "electricity" }, { color: REJECT, name: "freight (synthetic)" }]} />
    </Frame>
  );
}
