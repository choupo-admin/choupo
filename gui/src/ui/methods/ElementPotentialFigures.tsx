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
  The drawn figures of the chapter "Element potentials" (BACKLOG C1030).

    PricesFigure    each molecule of the shift outlet priced twice: from its atoms, and
                    from its own Gibbs energy; what separates the two is ln y
    CarbonFigure    the price the gas puts on carbon against what carbon costs as
                    graphite: the test that starts the search for a deposit

  EVERY LENGTH IS A ROW OF THE ENGINE'S NEWTON LOG (elementPotentialRun.pick), added
  and subtracted by `priceRows` and `carbonPrice`, page arithmetic.
\*---------------------------------------------------------------------------*/

import { niceTicks } from "./axisTicks.js";
import { SHIFT_ATOMS, EP_UNITS, pick, type LogRecord } from "./elementPotentialRun.js";
import { COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, REJECT, T, Thin, WORK, wide } from "./figureMarks.js";

const f2 = (v: number): string => v.toFixed(2).replace("-", "\u2212"), f4 = (v: number): string => v.toFixed(4).replace("-", "\u2212");
const LABEL: Record<string, string> = { CO: "CO", water: "H\u2082O", CO2: "CO\u2082", H2: "H\u2082" };
const HUE = [REJECT, COLD, HEAT];                                  // C, H, O, in the order of EP_UNITS.shift.elements

export interface PriceRow { species: string; atoms: number[]; mu: number; g: number; lnP: number; lnY: number }
/** The rows of the figure at the converged iterate `it`; null when the log lacks one of them. */
export function priceRows(recs: readonly LogRecord[], it: number): PriceRow[] | null {
  const pi = EP_UNITS.shift.elements.map((e) => pick(recs, "leastSquaresSeed", it, `pi_${e}`)), lnN = pick(recs, "leastSquaresSeed", it, "lnN"), lnP = pick(recs, "standardState", 0, "lnP");
  if (pi.some((v) => v === null) || lnN === null || lnP === null) return null;
  const out: PriceRow[] = [];
  for (const sp of EP_UNITS.shift.species) {
    const g = pick(recs, "standardState", 0, `gRT_${sp}`), lnn = pick(recs, "leastSquaresSeed", it, `lnn_${sp}`);
    if (g === null || lnn === null) return null;
    const atoms = SHIFT_ATOMS[sp]!.map((a, k) => a * pi[k]!);
    out.push({ species: sp, atoms, mu: atoms.reduce((s, v) => s + v, 0), g, lnP, lnY: lnn - lnN });
  }
  return out;
}

const X0 = 380, LEN = 312, GAP = 3.2;                              // zero on the right; the prices run to the left; the gap's own scale
export function PricesFigure({ rows, T_K, mark }: { rows: readonly PriceRow[]; T_K: number; mark?: React.ReactNode }): JSX.Element {
  const depth = -Math.min(...rows.map((r) => Math.min(r.mu, r.g))), top = depth * 1.02, X = (v: number): number => X0 + (v / top) * LEN;
  const ticks = niceTicks(-top, 0, 5), rowH = 52, H = 14 + rowH * rows.length;
  const g0 = H + 74, yMax = Math.max(...rows.map((r) => -r.lnY)), GX = (v: number): number => 68 + (v / Math.max(GAP, yMax * 1.05)) * 240;
  return (
    <Frame id="atom-prices" mark={mark} caption={`Every molecule of the shift outlet at ${T_K} K, priced twice in units of RT.  Upper bar: the sum over its atoms, each at the potential of its element, one price for an atom of oxygen wherever it sits.  `
      + "Lower bar: the standard Gibbs energy of the molecule itself.  The two would be equal for a pure gas at the standard pressure; the gap between their ends is the logarithm of the mole fraction, enlarged below.  "
      + "Three prices therefore fix four amounts: a molecule whose atoms are worth much less than itself is rare, and one whose atoms are worth nearly as much is plentiful.  Lengths to scale; the potential of carbon is so small here that its block is a line."}>
      <svg viewBox={`0 0 400 ${g0 + 22 * rows.length + 6}`} style={wide(620)} role="img" aria-label="Chemical potential of CO, water, CO2 and H2 as sums of element potentials beside their standard Gibbs energies, and the gap between them">
        {rows.map((r, i) => {
          const y = 12 + i * rowH; let x = 0;
          return (
            <g key={r.species} data-price-row={r.species}>
              <T x={8} y={y + 22} anchor="start" size={13} bold>{LABEL[r.species]}</T>
              {r.atoms.map((v, k) => {
                const n = SHIFT_ATOMS[r.species]![k]!; if (n === 0) return null;
                return Array.from({ length: n }, (_, j) => { const a = x; x += v / n; const x1 = Math.min(X(a), X(x)), w = Math.abs(X(x) - X(a));
                  return <g key={`${k}${j}`} data-atom={EP_UNITS.shift.elements[k]}><rect x={x1} y={y} width={Math.max(1.6, w - 1)} height={17} fill={HUE[k]} />{w > 20 && <T x={x1 + w / 2} y={y + 12.5} bold fill={PAPER}>{EP_UNITS.shift.elements[k]}</T>}</g>; });
              })}
              {r.atoms[0] !== 0 && <g><rect x={Math.min(X(0), X(r.atoms[0]!))} y={y - 3} width={Math.max(2.4, Math.abs(X(r.atoms[0]!) - X(0)))} height={23} fill={HUE[0]} /><T x={X0 + 6} y={y + 12.5} anchor="start" bold>C</T></g>}
              <rect data-bar="g" x={X(r.g)} y={y + 20} width={X(0) - X(r.g)} height={13} fill={FLOW} opacity={0.55} /><T x={X(0) - 6} y={y + 30.5} anchor="end" size={10}>{f2(r.g)}</T>
            </g>
          );
        })}
        <line x1={X0} x2={X0} y1={6} y2={H} stroke={INK} strokeWidth={1.4} /><line x1={X0 - LEN} x2={X0} y1={H} y2={H} stroke={INK} />
        {ticks.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={H} y2={H + 4} stroke={INK} /><T x={X(v)} y={H + 16}>{String(v).replace("-", "\u2212")}</T></g>)}
        <T x={X0} y={H + 32} anchor="end" fill={DIM}>Gibbs energy over RT</T>
        <T x={8} y={g0 - 14} anchor="start" size={12} bold>{"The gap enlarged: \u2212ln y, and the mole fraction it means"}</T>
        {rows.map((r, i) => {
          const y = g0 + 22 * i;
          return <g key={r.species} data-gap={r.species}><T x={8} y={y + 12} anchor="start" size={12} bold>{LABEL[r.species]}</T><rect x={GX(0)} y={y} width={GX(-r.lnY) - GX(0)} height={15} fill={WORK} />
            <T x={GX(-r.lnY) + 6} y={y + 12} anchor="start" bold>{`${f2(-r.lnY)}, y = ${Math.exp(r.lnY).toFixed(3)}`}</T></g>;
        })}
        <line x1={GX(0)} x2={GX(0)} y1={g0 - 4} y2={g0 + 22 * rows.length} stroke={INK} />
      </svg>
      <Key items={[{ color: REJECT, name: "atom of carbon" }, { color: COLD, name: "atom of hydrogen" }, { color: HEAT, name: "atom of oxygen" }, { color: FLOW, name: "the molecule, standard state" }]} />
    </Frame>
  );
}

export interface CarbonPrice { gas: number; graphite: number; lnA: number }
/** The price of carbon in the graphite-free gas, that of graphite, and the logarithm of the activity the engine printed. */
export function carbonPrice(recs: readonly LogRecord[], it: number): CarbonPrice | null {
  const gas = pick(recs, "leastSquaresSeed", it, "pi_C"), graphite = pick(recs, "solidTest", 0, "gRT_graphite"), lnA = pick(recs, "solidTest", 0, "lnActivity_graphite");
  return gas === null || graphite === null || lnA === null ? null : { gas, graphite, lnA };
}

export function CarbonFigure({ p }: { p: CarbonPrice }): JSX.Element {
  const lo = Math.min(p.gas, p.graphite, 0) * 1.25, Y = (v: number): number => 22 + (v / lo) * 128, forms = p.lnA > 0;
  return (
    <Frame id="carbon-price" caption={"The test for a solid in one picture, in units of RT.  On the left, what an atom of carbon is worth inside the gas, the potential of the element on the graphite-free answer; on the right, what it costs as graphite.  "
      + `Here the gas ${forms ? "values carbon above graphite, so every atom that leaves the gas for the solid lowers the total Gibbs energy, and the search starts" : "values carbon below graphite, so an atom that left the gas would raise the total Gibbs energy, and no solid forms"}.  `
      + "The height between the two is the logarithm of the activity of carbon.  As graphite forms the gas grows poorer in carbon and its level comes down; the engine stops where the two levels meet."}>
      <svg viewBox="0 0 400 158" style={wide(560)} role="img" aria-label={`Potential of carbon in the gas ${f4(p.gas)} against graphite ${f4(p.graphite)}, difference ${f4(p.lnA)}`}>
        <line x1={20} x2={380} y1={Y(0)} y2={Y(0)} stroke={DIM} strokeDasharray="3 3" /><T x={380} y={Y(0) - 6} anchor="end" fill={DIM}>zero of the Gibbs energy</T>
        <line x1={30} x2={170} y1={Y(p.gas)} y2={Y(p.gas)} stroke={COLD} strokeWidth={4} data-level="gas" /><T x={34} y={Y(p.gas) - 8} anchor="start" size={12} bold fill={COLD}>{`in the gas ${f4(p.gas)}`}</T>
        <line x1={230} x2={370} y1={Y(p.graphite)} y2={Y(p.graphite)} stroke={INK} strokeWidth={4} data-level="graphite" /><T x={300} y={Y(p.graphite) + 17} size={12} bold>{`as graphite ${f4(p.graphite)}`}</T>
        <line x1={170} x2={214} y1={Y(p.gas)} y2={Y(p.gas)} stroke={DIM} strokeDasharray="3 3" /><line x1={190} x2={230} y1={Y(p.graphite)} y2={Y(p.graphite)} stroke={DIM} strokeDasharray="3 3" />
        <Thin from={[202, Y(p.gas)]} to={[202, Y(p.graphite)]} color={forms ? LOSS : FLOW} width={2.2} />
        <T x={212} y={(Y(p.gas) + Y(p.graphite)) / 2 + 4} anchor="start" size={12} bold fill={forms ? LOSS : FLOW}>{`${f4(p.lnA)}: ${forms ? "graphite forms" : "no graphite"}`}</T>
      </svg>
    </Frame>
  );
}
