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
  The drawn figures of the chapter "Screening routes to a product" (BACKLOG C1030).

    KilogramFigure   what one kilogram of methanol takes in, as mass and as money, on
                     the three routes
    OutletFigure     one feed of methane and oxygen in two reactors of the engine: the
                     one allowed a single reaction and the one allowed every species

  Mass and money are routeScreeningMath.rawPerProduct times the prices of the page;
  the compositions are the two outlet streams of the run.
\*---------------------------------------------------------------------------*/

import { COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, REJECT, T, WORK, wide } from "./figureMarks.js";
import { PRODUCT, ROUTES, coproductPerProduct, grossMargin, rawPerProduct, type Route } from "./routeScreeningMath.js";

const g3 = (v: number): string => String(Number(v.toPrecision(3))), eur = (v: number): string => v.toFixed(3);
const LABEL: Record<string, string> = { CO: "CO", H2: "H\u2082", CO2: "CO\u2082", CH4: "CH\u2084", O2: "O\u2082", water: "H\u2082O", methanol: "methanol" };
const HUE: Record<string, string> = { H2: HEAT, CO: REJECT, CO2: REJECT, CH4: COLD, O2: WORK, water: COLD, methanol: FLOW };

export interface Share { species: string; kg: number; eur: number }
/** PAGE: the raw materials of one kilogram of methanol, heaviest first, with what each costs. */
export function shares(rt: Route, price: Readonly<Record<string, number>>): Share[] {
  return Object.keys(rt.nu).filter((c) => rt.nu[c]! < 0).map((c) => { const kg = rawPerProduct(rt, c); return { species: c, kg, eur: kg * (price[c] ?? NaN) }; }).sort((a, b) => b.kg - a.kg);
}

const X0 = 78, X1 = 384;
export function KilogramFigure({ price }: { price: Readonly<Record<string, number>> }): JSX.Element {
  const data = ROUTES.map((rt) => ({ rt, s: shares(rt, price), gm: grossMargin(rt, price), co: coproductPerProduct(rt) }));
  const kgTop = Math.max(...data.map((d) => d.s.reduce((a, q) => a + q.kg, 0))) * 1.02, pP = price[PRODUCT] ?? 0;
  const eTop = Math.max(pP, ...data.map((d) => d.s.reduce((a, q) => a + q.eur, 0))) * 1.04;
  const K = (v: number): number => X0 + (v / kgTop) * (X1 - X0), E = (v: number): number => X0 + (v / eTop) * (X1 - X0), rowH = 74, H = 16 + rowH * 3;
  return (
    <Frame id="per-kilogram" caption={"What one kilogram of methanol takes in on each route.  Upper bar, kilograms; lower bar, what those kilograms cost at the prices of the table.  The two bars tell different stories because the prices differ: hydrogen is the thin slice of the mass and the thick slice of the bill.  "
      + "What the mass bar has beyond one kilogram, hatched, leaves as the co-product, and it was bought.  The line across the lower bars is the price of methanol: a bill that ends before it leaves the gross margin, a bill that crosses it loses money before a pipe is drawn.  "
      + "Lengths to scale, mass and money each on its own; the prices are placeholders and move with the controls."}>
      <svg viewBox={`0 0 400 ${H + 14}`} style={wide(620)} role="img" aria-label="Mass and cost of raw materials per kilogram of methanol on the routes A, B and C">
        <defs><pattern id="rs-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke={PAPER} strokeWidth={2.4} /></pattern></defs>
        {data.map((d, i) => {
          const y = 24 + i * rowH; let kg = 0, e = 0;
          return (
            <g key={d.rt.key} data-route={d.rt.key}>
              <T x={6} y={y + 26} anchor="start" size={15} bold>{d.rt.key}</T><T x={X0 - 6} y={y + 15} anchor="end">{`${g3(d.s.reduce((a, q) => a + q.kg, 0))} kg`}</T><T x={X0 - 6} y={y + 42} anchor="end">{`${eur(d.s.reduce((a, q) => a + q.eur, 0))} \u20ac`}</T>
              {d.s.map((q) => { const a = K(kg), b = K(kg += q.kg); return <g key={q.species}><rect data-mass={q.species} x={a} y={y} width={b - a} height={22} fill={HUE[q.species]} />{Math.min(b, K(1)) - a > 26 && <T x={(a + Math.min(b, K(1))) / 2} y={y + 15} bold fill={PAPER}>{LABEL[q.species]}</T>}</g>; })}
              {d.co > 1e-9 && <rect data-coproduct={d.co} x={K(1)} y={y} width={K(1 + d.co) - K(1)} height={22} fill="url(#rs-hatch)" />}
              {d.s.map((q) => { const a = E(e), b = E(e += q.eur); return <g key={q.species}><rect data-money={q.species} x={a} y={y + 27} width={Math.max(0.8, b - a)} height={22} fill={HUE[q.species]} />{b - a > 26 && <T x={(a + b) / 2} y={y + 42} bold fill={PAPER}>{LABEL[q.species]}</T>}</g>; })}
              <line x1={E(pP)} x2={E(pP)} y1={y + 24} y2={y + 52} stroke={INK} strokeWidth={2.4} data-price={pP} />
              {(() => { const end = E(Math.max(e, pP)), room = end + 96 < 396; return <T x={room ? end + 6 : 396} y={room ? y + 42 : y + 63} anchor={room ? "start" : "end"} bold fill={d.gm < 0 ? LOSS : FLOW}>{`margin ${eur(d.gm).replace("-", "\u2212")}`}</T>; })()}
            </g>
          );
        })}
        <T x={E(pP) + (E(pP) > 200 ? 2 : -2)} y={14} anchor={E(pP) > 200 ? "end" : "start"} bold>{`price of methanol ${eur(pP)}`}</T>
      </svg>
      <Key items={[{ color: HEAT, name: "hydrogen" }, { color: REJECT, name: "carbon monoxide or dioxide" }, { color: COLD, name: "methane" }, { color: WORK, name: "oxygen" }]} />
    </Frame>
  );
}

// ---- 2. one feed, two questions -------------------------------------------------------------------------

/** The species of an outlet above one part in ten thousand, in one fixed order. */
export function visible(y: Readonly<Record<string, number>>): [string, number][] {
  return ["methanol", "CH4", "O2", "H2", "CO", "CO2", "water"].map((c) => [c, y[c] ?? 0] as [string, number]).filter(([, v]) => v > 1e-4);
}
const TINT: Record<string, string> = { ...HUE, water: WORK, O2: LOSS };

export function OutletFigure({ single, all, mark }: { single: Readonly<Record<string, number>>; all: Readonly<Record<string, number>>; mark?: React.ReactNode }): JSX.Element {
  const rows = [{ id: "single", name: "only 2 CH\u2084 + O\u2082 \u2192 2 CH\u2083OH allowed", y: visible(single) }, { id: "all", name: "every species of the case allowed", y: visible(all) }];
  const X = (v: number): number => 16 + v * 368, sci = (v: number): string => {
    const [m, e] = v.toExponential(2).split("e");
    return `${m} \u00d7 10${String(Number(e)).split("").map((ch) => (ch === "-" ? "\u207b" : "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079"[Number(ch)])).join("")}`;
  };
  return (
    <Frame id="two-outlets" mark={mark} caption={"The same feed, two moles of methane and one of oxygen at one temperature and pressure, given to two reactors that both go to equilibrium.  The first may run one reaction and no other: nearly everything becomes methanol, and that is the conversion of the third filter.  "
      + "The second may form any species of the case: the oxygen goes into water and carbon oxides, much methane is left without oxygen, and the methanol is too little to draw.  Both answers are right.  The first says that the reaction can go; the second says that a state of lower Gibbs energy is open to the same atoms, "
      + "and only a catalyst that is fast for one reaction and slow for the others keeps them out of it.  Widths are mole fractions of each outlet, to scale."}>
      <svg viewBox="0 0 400 146" style={wide(620)} role="img" aria-label="Outlet composition of the equilibrium reactor with one reaction and of the Gibbs reactor with every species">
        {rows.map((r, i) => {
          const y = 22 + i * 64; let s = 0;
          return (
            <g key={r.id} data-outlet={r.id}>
              <T x={16} y={y - 6} anchor="start" size={12} bold>{r.name}</T>
              {r.y.map(([c, v]) => { const a = X(s), b = X(s += v); return <g key={c}><rect data-y={c} x={a} y={y} width={b - a} height={28} fill={TINT[c]} opacity={0.9} />{b - a > 34 && <T x={(a + b) / 2} y={y + 18} bold fill={PAPER}>{b - a > 84 ? `${LABEL[c]} ${v.toFixed(3)}` : LABEL[c]}</T>}</g>; })}
            </g>
          );
        })}
        <T x={16} y={134} anchor="start" bold fill={FLOW}>{`methanol in the second: ${sci(all[PRODUCT] ?? 0)} of the outlet`}</T>
        <T x={384} y={134} anchor="end" fill={DIM}>mole fraction</T>
      </svg>
      <Key items={[...new Map(rows.flatMap((r) => r.y).map(([c]) => [c, { color: TINT[c]!, name: LABEL[c]! }])).values()]} />
    </Frame>
  );
}
