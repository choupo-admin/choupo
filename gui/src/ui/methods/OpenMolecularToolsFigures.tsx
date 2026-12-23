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
  The drawn figures of the chapter "From molecular structure to properties"
  (BACKLOG C1030).  Both are schemes.

    RoutesFigure   four routes from one structure to a flowsheet, and what each hands
                   over at the boundary of the engine
    BoxesFigure    the two boxes of the Gibbs ensemble beside the vessel they stand
                   for, with the prefactor of the acceptance rule for the molecules drawn

  The wording of the chain is OT_CHAIN's.
\*---------------------------------------------------------------------------*/

import { COLD, DIM, FLOW, Frame, HEAT, INK, PAPER, T, Thin, WORK, wide } from "./figureMarks.js";
import { OT_CHAIN } from "./openMolecularToolsLesson.js";

// ---- 1. the routes --------------------------------------------------------------------------------------------------

const hands = (id: string): string => OT_CHAIN.find((c) => c.id === id)!.hands;
/** Each route: the steps outside the engine, what crosses, and what the engine then does with it. */
export const ROUTES_DRAWN: readonly { id: string; outside: readonly (readonly string[])[]; crosses: readonly string[]; inside: readonly string[]; answer: readonly string[] }[] = [
  { id: "stat", outside: [["quantum", "chemistry"], ["statistical", "thermo-", "dynamics"]], crosses: ["S and Cp,", "as numbers"], inside: ["component", "record"], answer: ["S, H at any", "temperature"] },
  { id: "cosmo", outside: [["quantum", "chemistry"]], crosses: ["sigma-profile", "of each species"], inside: ["COSMO-SAC"], answer: ["activity", "coefficients"] },
  { id: "groups", outside: [["reading of", "the groups"]], crosses: ["group counts", "of each species"], inside: ["UNIFAC"], answer: ["activity", "coefficients"] },
  { id: "force", outside: [["force field,", "Monte Carlo"]], crosses: ["points of a", "curve"], inside: ["fitted", "record"], answer: ["vapor pressure,", "isotherm"] },
];
export function RoutesFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const w = 88, gap = 10, X = (i: number): number => 9 + i * (w + gap), mid = (i: number): number => X(i) + w / 2, yB = 190, yIn = 226;
  const box = (x: number, y: number, bw: number, h: number, lines: readonly string[], stroke: string, bold = false): JSX.Element => (
    <g><rect x={x} y={y} width={bw} height={h} rx={4} fill={PAPER} stroke={stroke} strokeWidth={1.5} />{lines.map((s, k) => <T key={s} x={x + bw / 2} y={y + h / 2 + 4 + (k - (lines.length - 1) / 2) * 12} size={10} bold={bold}>{s}</T>)}</g>);
  return (
    <Frame id="structure-routes" mark={mark} caption={"A scheme of the routes from one structure to a flowsheet.  The dashed line is the boundary of the engine, and the words on it are what crosses.  On the first route and the last the model is evaluated outside and numbers cross; the record keeps them at the conditions for which they were computed or fitted.  "
      + "On the two in the middle a description of each molecule crosses, and the engine evaluates the model at the temperature and composition of every stream, for any mixture of molecules so described.  One quantum calculation feeds two routes, through its frequencies on the first and its charge surface on the second."}>
      <svg viewBox="0 0 400 332" style={wide(660)} role="img" aria-label="Four routes from a molecular structure to a flowsheet: statistical thermodynamics, COSMO-SAC, group contribution and molecular simulation" data-ot-chain="">
        <g data-ot-chain-box="smiles">{box(9, 6, 382, 24, [hands("smiles")], INK, true)}</g>
        <g data-ot-chain-box="qm">{box(X(0), 50, 2 * w + gap, 38, [ROUTES_DRAWN[0]!.outside[0]!.join(" "), "frequencies, charge surface"], WORK)}</g>
        {[0, 1].map((i) => <Thin key={i} from={[mid(i), 30]} to={[mid(i), 50]} color={DIM} />)}
        <g data-ot-chain-box="stat">{box(X(0), 106, w, 50, ROUTES_DRAWN[0]!.outside[1]!, WORK)}</g><Thin from={[mid(0), 88]} to={[mid(0), 106]} color={DIM} />
        {[2, 3].map((i) => <g key={i}><Thin from={[mid(i), 30]} to={[mid(i), 50]} color={DIM} />{box(X(i), 50, w, 38, ROUTES_DRAWN[i]!.outside[0]!, WORK)}</g>)}
        <line x1={2} x2={398} y1={yB} y2={yB} stroke={HEAT} strokeWidth={1.6} strokeDasharray="6 4" />
        {ROUTES_DRAWN.map((r, i) => (
          <g key={r.id} data-route={r.id}>
            <line x1={mid(i)} x2={mid(i)} y1={i === 0 ? 156 : 88} y2={yB - 18} stroke={DIM} strokeWidth={1.3} />
            <rect x={X(i) + 1} y={yB - 17} width={w - 2} height={32} fill={PAPER} />{r.crosses.map((s, k) => <T key={s} x={mid(i)} y={yB - 5 + 13 * k} size={10} bold fill={HEAT}>{s}</T>)}
            <Thin from={[mid(i), yB + 15]} to={[mid(i), yIn]} color={DIM} />
            <g data-ot-chain-box={r.id === "cosmo" ? "cosmo" : r.id === "stat" ? "record" : undefined}>{box(X(i), yIn, w, 32, r.inside, FLOW)}</g>
            <T x={mid(i)} y={yIn + 46} size={10}>{r.answer[0]}</T><T x={mid(i)} y={yIn + 58} size={10}>{r.answer[1]}</T>
            <Thin from={[mid(i), yIn + 63]} to={[mid(i), 306]} color={DIM} />
          </g>
        ))}
        {box(9, 306, 382, 22, ["the units of a flowsheet"], FLOW, true)}
      </svg>
    </Frame>
  );
}

// ---- 2. the two boxes --------------------------------------------------------------------------------------------------

/** What is drawn: molecules in each box and the side of each box; the area of a box stands for its volume. */
export const BOXES = { liquid: { n: 20, side: 62 }, vapor: { n: 5, side: 124 } } as const;
/** PAGE: the prefactor of the acceptance rule for a move from I (liquid) to II (vapor), and the ratio of the densities. */
export function prefactor(b: typeof BOXES = BOXES): { p: number; density: number } {
  const V1 = b.liquid.side ** 2, V2 = b.vapor.side ** 2;
  return { p: (b.liquid.n * V2) / ((b.vapor.n + 1) * V1), density: b.liquid.n / V1 / (b.vapor.n / V2) };
}
/** Points spread over a rectangle, the same on every render: a lattice with a small fixed displacement. */
export function spread(n: number, w: number, h: number, m = 6): [number, number][] {
  const cols = Math.max(1, Math.round(Math.sqrt((n * w) / h))), rows = Math.ceil(n / cols), dx = (w - 2 * m) / cols, dy = (h - 2 * m) / rows;
  return Array.from({ length: n }, (_, i) => { const c = i % cols, r = Math.floor(i / cols); return [m + dx * (c + 0.5 + 0.26 * Math.sin(7.1 * i + 1)), m + dy * (r + 0.5 + 0.26 * Math.sin(4.7 * i + 2))]; });
}
export function BoxesFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const { liquid: L, vapor: V } = BOXES, q = prefactor(), vx = 12, vy = 34, vw = 112, hv = 78, hl = 74, bI = { x: 160, y: 96 }, bII = { x: 270, y: 34 };
  const dots = (pts: [number, number][], x: number, y: number, c: string, name: string): JSX.Element => <g data-molecules={name}>{pts.map(([a, b], i) => <circle key={i} cx={x + a} cy={y + b} r={3.6} fill={c} />)}</g>;
  const inLiquid = Math.round((L.n / L.side ** 2) * vw * hl), inVapor = Math.round((V.n / V.side ** 2) * vw * hv);
  return (
    <Frame id="gibbs-boxes" mark={mark} caption={`A scheme of the Gibbs ensemble.  Left, the vessel in question; right, the two boxes that are simulated, one in the depth of each phase, with the surface between the phases left out.  The boxes trade molecules and volume until both have the same pressure and the same chemical potential.  `
      + `For the molecules drawn, ${L.n} in box I and ${V.n} in box II of ${(V.side ** 2 / L.side ** 2).toFixed(0)} times its volume, the prefactor of a move from I to II is ${q.p.toFixed(1)}, near the ratio of the densities, ${q.density.toFixed(0)}: the larger room favors leaving the liquid.  `
      + `The move is as probable as its reverse when the energy of leaving is ${Math.log(q.p).toFixed(1)} kT, k being the Boltzmann constant; this balance and the equality of the pressures fix the two densities.  Areas stand for volumes.`}>
      <svg viewBox="0 0 400 214" style={wide(660)} role="img" aria-label={`A vessel with liquid and vapor, and the two simulated boxes with ${L.n} and ${V.n} molecules`}>
        <T x={vx + vw / 2} y={20} bold>the vessel</T><T x={(bI.x + bII.x + V.side) / 2} y={20} bold>the two boxes</T>
        <rect x={vx} y={vy + hv} width={vw} height={hl} fill={COLD} opacity={0.14} /><rect x={vx} y={vy} width={vw} height={hv + hl} fill="none" stroke={INK} strokeWidth={1.8} /><line x1={vx} x2={vx + vw} y1={vy + hv} y2={vy + hv} stroke={COLD} strokeWidth={1.8} />
        {dots(spread(inVapor, vw, hv), vx, vy, HEAT, "vessel-vapor")}{dots(spread(inLiquid, vw, hl), vx, vy + hv, COLD, "vessel-liquid")}
        <T x={vx + 4} y={vy + 12} anchor="start" size={10}>vapor</T>
        <T x={vx + vw / 2} y={vy + hv + hl + 14} size={10}>liquid</T>
        <Thin from={[vx + vw + 4, vy + hv + 40]} to={[bI.x - 4, bI.y + 40]} color={DIM} /><path d={`M${vx + vw + 4},${vy + 24} L${bII.x - 10},${bII.y + 24}`} stroke={DIM} strokeWidth={1.3} /><Thin from={[bII.x - 12, bII.y + 24]} to={[bII.x - 3, bII.y + 24]} color={DIM} />
        <rect x={bI.x} y={bI.y} width={L.side} height={L.side} fill={COLD} fillOpacity={0.14} stroke={COLD} strokeWidth={1.6} data-side={L.side} />{dots(spread(L.n, L.side, L.side), bI.x, bI.y, COLD, "I")}
        <rect x={bII.x} y={bII.y} width={V.side} height={V.side} fill="none" stroke={HEAT} strokeWidth={1.6} data-side={V.side} />{dots(spread(V.n, V.side, V.side), bII.x, bII.y, HEAT, "II")}
        <T x={bI.x + L.side / 2} y={bI.y + L.side + 14} size={10}>{`box I: ${L.n}`}</T><T x={bII.x + V.side / 2} y={bII.y + V.side + 14} size={10}>{`box II: ${V.n}`}</T>
        <Thin from={[bI.x + L.side + 4, bI.y + 22]} to={[bII.x - 4, bI.y + 22]} both /><T x={(bI.x + L.side + bII.x) / 2} y={bI.y + 15} size={9.5}>molecule</T>
        <Thin from={[bI.x + L.side + 4, bI.y + 48]} to={[bII.x - 4, bI.y + 48]} both color={WORK} /><T x={(bI.x + L.side + bII.x) / 2} y={bI.y + 61} size={9.5} fill={WORK}>volume</T>
        <T x={(bI.x + bII.x + V.side) / 2} y={204} size={10} fill={DIM}>one temperature, fixed total number and volume</T>
      </svg>
    </Frame>
  );
}
