/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/


/*---------------------------------------------------------------------------*\
  The two figures of the chapter "Dimensionless groups" that carry the numbers of
  real fluids (BACKLOG C721, slices G4 and G5).

    PrandtlFigure    the Prandtl number of four fluids against temperature, with
                     the state the reader chose marked on its curve
    NusseltFigure    two tube correlations of the engine against the Reynolds
                     number at the Prandtl numbers of the four fluids, each only
                     inside its own window, and two shipped exchangers on them

  Every mark is a recorded row (dimensionlessGroupsFacts.ts).  Marks and axes only.
\*---------------------------------------------------------------------------*/

import { FLUID_IDS, UNITS, curve, scan, scanAt, type Curve, type FluidId } from "./dimensionlessGroupsFacts.js";
import { COLD, DIM, FLOW, Frame, HEAT, INK, PAPER, T, WORK, wide } from "./figureMarks.js";

export const HUE: Readonly<Record<FluidId, string>> = { air: FLOW, water: COLD, oil: WORK, glycol: HEAT };
const SHORT: Readonly<Record<FluidId, string>> = { air: "air", water: "water", oil: "n-hexadecane", glycol: "ethylene glycol" };
const POWER = ["\u2070", "\u00b9", "\u00b2", "\u00b3", "\u2074", "\u2075", "\u2076", "\u2077"];
const label = (v: number): string => (v >= 0.1 && v < 1e4 ? String(v) : `10${POWER[Math.round(Math.log10(v))]}`);
const line = (pts: readonly (readonly [number, number])[]): string => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

// ---- Pr against temperature -----------------------------------------------------------------------------
const P = { x0: 44, x1: 446, y0: 236, y1: 24, tLo: -20, tHi: 320, lo: 0.5, hi: 500 } as const;
const pX = (tC: number): number => P.x0 + ((tC - P.tLo) / (P.tHi - P.tLo)) * (P.x1 - P.x0);
const pY = (Pr: number): number => P.y0 - (Math.log(Pr / P.lo) / Math.log(P.hi / P.lo)) * (P.y0 - P.y1);
/** Where the name of a curve stands: a recorded temperature of it and a shift. */
const NAME_AT: Readonly<Record<FluidId, { tC: number; dx: number; dy: number; anchor: "start" | "end" }>> = {
  air: { tC: 150, dx: 0, dy: -18, anchor: "start" }, water: { tC: 90, dx: 9, dy: 6, anchor: "start" },
  oil: { tC: 220, dx: 4, dy: -8, anchor: "start" }, glycol: { tC: 25, dx: 9, dy: -3, anchor: "start" },
};

export function PrandtlFigure({ id, tC, mark }: { id: FluidId; tC: number; mark?: React.ReactNode }): JSX.Element {
  const at = scanAt(id, tC);
  return (
    <Frame id="prandtl" mark={mark} caption={"The Prandtl number of four fluids, one recorded value each 5 °C, on an axis in powers of ten.  The line of air is flat: in a gas heat and momentum are carried by the same collisions, hot or cold.  "
      + "Every liquid falls on heating, and the thick ones fall most, because their viscosity falls and their thermal diffusivity hardly moves.  Below the dashed line at one, heat spreads faster than momentum.  "
      + "Each curve ends where the fluid stops being a liquid at 1 bar, or where the laws of its record end."}>
      <svg viewBox="0 0 460 276" style={wide(620)} role="img" aria-label="Prandtl number against temperature: air flat near 0.7, and water, n-hexadecane and ethylene glycol falling on heating">
        {[1, 10, 100].map((v) => <g key={v}><line x1={P.x0} x2={P.x1} y1={pY(v)} y2={pY(v)} stroke={v === 1 ? INK : DIM} strokeOpacity={v === 1 ? 0.7 : 0.25} strokeDasharray={v === 1 ? "5 4" : undefined} /><T x={P.x0 - 7} y={pY(v) + 4} anchor="end">{label(v)}</T></g>)}
        {[0, 50, 100, 150, 200, 250, 300].map((v) => <g key={v}><line x1={pX(v)} x2={pX(v)} y1={P.y0} y2={P.y0 + 4} stroke={INK} /><T x={pX(v)} y={P.y0 + 17}>{v}</T></g>)}
        <line x1={P.x0} x2={P.x1} y1={P.y0} y2={P.y0} stroke={INK} /><line x1={P.x0} x2={P.x0} y1={P.y0} y2={P.y1} stroke={INK} />
        <T x={8} y={13} anchor="start" fill={DIM}>Prandtl number</T><T x={P.x1} y={P.y0 + 34} anchor="end" fill={DIM}>temperature, °C</T>
        {FLUID_IDS.map((f) => {
          const n = NAME_AT[f], q = scanAt(f, n.tC);
          return (
            <g key={f} data-curve={f}>
              <polyline points={line(scan(f).map((r) => [pX(r.tC), pY(r.Pr)] as const))} fill="none" stroke={HUE[f]} strokeWidth={f === id ? 3.2 : 1.8} />
              <T x={pX(n.tC) + n.dx} y={pY(q.Pr) + n.dy} anchor={n.anchor} fill={HUE[f]} bold={f === id}>{SHORT[f]}</T>
            </g>
          );
        })}
        <circle cx={pX(tC)} cy={pY(at.Pr)} r={5.5} fill={HUE[id]} stroke={PAPER} strokeWidth={2} data-chosen={`${id} ${tC}`} />
      </svg>
    </Frame>
  );
}

// ---- Nu against Re -------------------------------------------------------------------------------------
const N = { x0: 44, x1: 392, y0: 286, y1: 24, reLo: 2e3, reHi: 1.2e6, lo: 7, hi: 2e4 } as const;
const nX = (Re: number): number => N.x0 + (Math.log(Re / N.reLo) / Math.log(N.reHi / N.reLo)) * (N.x1 - N.x0);
const nY = (Nu: number): number => N.y0 - (Math.log(Nu / N.lo) / Math.log(N.hi / N.lo)) * (N.y0 - N.y1);
/** The Reynolds number at which the figure cuts the curves; both correlations go on beyond it. */
export const RE_DRAWN = 1e6;
const shown = (c: Curve): readonly (readonly [number, number])[] => c.rows.filter(([Re]) => Re <= RE_DRAWN * 1.02);

function Unit({ Re, Nu, name, color }: { Re: number; Nu: number; name: string; color: string }): JSX.Element {
  return (
    <g data-unit={name}><circle cx={nX(Re)} cy={nY(Nu)} r={5.5} fill={PAPER} stroke={color} strokeWidth={2.6} /></g>
  );
}

export function NusseltFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const gas = UNITS.coolerTube, water = UNITS.waterTube;
  return (
    <Frame id="nusselt" mark={mark} caption={"The Nusselt number in a smooth tube at the Prandtl numbers of the four fluids at 25 °C.  The full lines are one correlation (Gnielinski), the dashed lines another (Dittus-Boelter), and each is drawn only where its authors allow it.  "
      + "Two things raise the Nusselt number: a faster flow, along each line, and a larger Prandtl number, from one line to the next.  The dashed lines begin at a Reynolds number of 10\u202f000, and there is none for air, "
      + "whose Prandtl number is just below the 0.7 at which that correlation begins.  The two rings are the tubes of two heat exchangers among the tutorials, one with nitrogen and one with water; they stand on the full lines because they use that correlation.  "
      + "The third correlation of the engine, Kern's, is for the outside of a bundle of tubes and is left out.  Both correlations are fits to experiments of others; no measured point is on the figure."}>
      <svg viewBox="0 0 500 326" style={wide(660)} role="img" aria-label="Nusselt number against Reynolds number for air, water, n-hexadecane and ethylene glycol, by two correlations">
        {[10, 100, 1000, 1e4].map((v) => <g key={v}><line x1={N.x0} x2={N.x1} y1={nY(v)} y2={nY(v)} stroke={DIM} strokeOpacity={0.25} /><T x={N.x0 - 7} y={nY(v) + 4} anchor="end">{label(v)}</T></g>)}
        {[1e4, 1e5, 1e6].map((v) => <g key={v}><line x1={nX(v)} x2={nX(v)} y1={N.y0} y2={N.y1} stroke={DIM} strokeOpacity={0.25} /><T x={nX(v)} y={N.y0 + 17}>{label(v)}</T></g>)}
        <line x1={N.x0} x2={N.x1} y1={N.y0} y2={N.y0} stroke={INK} /><line x1={N.x0} x2={N.x0} y1={N.y0} y2={N.y1} stroke={INK} />
        <T x={8} y={13} anchor="start" fill={DIM}>Nusselt number</T><T x={N.x1} y={N.y0 + 34} anchor="end" fill={DIM}>Reynolds number</T>
        {FLUID_IDS.map((f) => {
          const g = shown(curve(f, "Gnielinski")), d = shown(curve(f, "DittusBoelter")), end = g[g.length - 1]!;
          return (
            <g key={f} data-nusselt={f}>
              <polyline points={line(g.map(([Re, Nu]) => [nX(Re), nY(Nu)] as const))} fill="none" stroke={HUE[f]} strokeWidth={2.4} data-correlation="Gnielinski" />
              {d.length > 0 && <polyline points={line(d.map(([Re, Nu]) => [nX(Re), nY(Nu)] as const))} fill="none" stroke={HUE[f]} strokeWidth={1.8} strokeDasharray="5 4" data-correlation="DittusBoelter" />}
              <T x={nX(end[0]) + 7} y={nY(end[1]) + 4} anchor="start" fill={HUE[f]} bold>{SHORT[f]}</T>
            </g>
          );
        })}
        <Unit Re={water.Re_tube} Nu={water.Nu_tube} name="water tube" color={HUE.water} />
        <Unit Re={gas.Re_tube} Nu={gas.Nu_tube} name="gas tube" color={HUE.air} />
        <g><rect x={54} y={26} width={146} height={52} fill={PAPER} /><line x1={60} x2={86} y1={34} y2={34} stroke={INK} strokeWidth={2.4} /><T x={92} y={38} anchor="start">Gnielinski</T>
          <line x1={60} x2={86} y1={51} y2={51} stroke={INK} strokeWidth={1.8} strokeDasharray="5 4" /><T x={92} y={55} anchor="start">Dittus-Boelter</T>
          <circle cx={73} cy={68} r={5.5} fill={PAPER} stroke={INK} strokeWidth={2.6} /><T x={92} y={72} anchor="start">an exchanger</T></g>
      </svg>
    </Frame>
  );
}
