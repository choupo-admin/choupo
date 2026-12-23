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
  electrolyteSideBySideFigures -- the drawings of the chapter
  `electrolyte-side-by-side` (C1047), plain SVG on the shared marks.  Every
  length is an engine value, a measured row or a relative difference of the two,
  from electrolyteSideBySideData.ts.
\*---------------------------------------------------------------------------*/

import type { ModelPoint, SaltDef } from "../../case/electrolyteModels.js";
import type { EsRun } from "../../case/electrolyteSection.js";
import { STOKES_PHI } from "./isopiesticFacts.js";
import {
  LAST_CACL2, SALT_NAME, SBS_SALTS, PAIR_MODELS, MODEL_LABEL, curveOf, lastRow, rowDeviations, saltOf, tableOf, modelDifference,
  type Coefficient, type PairModel,
} from "./electrolyteSideBySideData.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, PAPER, Panels, T, WORK, wide, type Pt } from "./figureMarks.js";

export const MODEL_COLOR: Readonly<Record<PairModel, string>> = { pitzer: COLD, enrtl: HEAT };
const SALT_COLOR: Readonly<Record<string, string>> = { NaCl: HEAT, KCl: WORK, CaCl2: COLD, Na2SO4: FLOW };
const X0 = 50, X1 = 366, Y0 = 236, Y1 = 26;
const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end" }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;

/** Round ticks that cover [lo, hi], about `n` of them. */
export function ticks(lo: number, hi: number, n = 5): number[] {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), q = raw / p;
  const step = (q <= 1 ? 1 : q <= 2 ? 2 : q <= 5 ? 5 : 10) * p, out: number[] = [];
  for (let k = Math.floor(lo / step + 1e-9); k <= Math.ceil(hi / step - 1e-9); k++) out.push(Number((k * step).toFixed(8)));
  return out;
}
const span = (v: readonly number[]): [number, number] => [Math.min(...v), Math.max(...v)];
const xTicks = (last: number): number[] => (last > 5 ? [0, 1, 2, 3, 4, 5, 6] : last > 3 ? [0, 1, 2, 3, 4] : [0, 0.5, 1, 1.5, 2]);
/** The key of the two models and of the measured rows, inside the drawing. */
const ModelKey = ({ x, y, measured }: { x: number; y: number; measured?: string }): JSX.Element => (
  <g>
    {PAIR_MODELS.map((t, i) => <g key={t}><line x1={x} x2={x + 20} y1={y + 15 * i} y2={y + 15 * i} stroke={MODEL_COLOR[t]} strokeWidth={2.4} strokeDasharray={t === "enrtl" ? "7 3" : undefined} /><L x={x + 25} y={y + 4 + 15 * i}>{MODEL_LABEL[t]}</L></g>)}
    {measured && <g><circle cx={x + 10} cy={y + 30} r={3.4} fill={INK} /><L x={x + 25} y={y + 34}>{measured}</L></g>}
  </g>
);

// ---- 1. the two coefficients of a salt ----------------------------------------------------------------------

function CoefficientPlot({ run, salt, which }: { run: EsRun | null; salt: SaltDef; which: Coefficient }): JSX.Element {
  const rows = tableOf(salt).rows, last = lastRow(salt), xt = xTicks(last), X = scale(0, Math.max(last, xt.at(-1)!), X0, X1);
  const curves = PAIR_MODELS.map((t) => ({ t, p: curveOf(run, salt, t).filter((q: ModelPoint) => q.m >= rows[0]!.m - 1e-9 && q.m <= last + 1e-9) }));
  const yt = ticks(...span([...rows.map((r) => r[which]), ...curves.flatMap((c) => c.p.map((q) => q[which]))]));
  const Y = scale(yt[0]!, yt.at(-1)!, Y0, Y1), falls = rows[0]![which] > rows.at(-1)![which];
  return (
    <svg viewBox="0 0 384 280" style={wide(480)} role="img" aria-label={`${which === "gamma" ? "Mean ionic activity coefficient" : "Osmotic coefficient"} of ${SALT_NAME[salt.id]} from Pitzer, eNRTL and the measured table`}>
      <Axes x0={X0} x1={X1} y0={Y0} y1={Y1} X={X} Y={Y} xt={xt} yt={yt} xname="molality, mol/kg" yname={which === "gamma" ? "activity coefficient γ±" : "osmotic coefficient φ"} />
      {curves.map(({ t, p }) => <path key={t} data-curve={t} d={line(p.map((q): Pt => [X(q.m), Y(q[which])]))} fill="none" stroke={MODEL_COLOR[t]} strokeWidth={2.2} strokeDasharray={t === "enrtl" ? "7 3" : undefined} />)}
      {rows.map((r) => <circle key={r.m} cx={X(r.m)} cy={Y(r[which])} r={2.8} fill={INK} stroke={PAPER} strokeWidth={0.8} />)}
      <ModelKey x={falls || which === "gamma" ? 210 : 66} y={42} measured="measured" />
    </svg>
  );
}
export function CoefficientFigure({ run, salt }: { run: EsRun | null; salt: SaltDef }): JSX.Element {
  return (
    <Frame id="coefficients" caption={`${SALT_NAME[salt.id]} at 25 °C, up to the last measured row.  Left: the salt.  Right: the water.  The scale does not start at zero.`}>
      <Panels><CoefficientPlot run={run} salt={salt} which="gamma" /><CoefficientPlot run={run} salt={salt} which="phi" /></Panels>
    </Frame>
  );
}

// ---- 2. the deviations ------------------------------------------------------------------------------------------

function DeviationPlot({ run, salt, which }: { run: EsRun | null; salt: SaltDef; which: Coefficient }): JSX.Element {
  const last = lastRow(salt), xt = xTicks(last), X = scale(0, Math.max(last, xt.at(-1)!), X0, X1);
  const d = PAIR_MODELS.map((t) => ({ t, p: rowDeviations(run, salt, t, which) }));
  const all = (["gamma", "phi"] as const).flatMap((w) => PAIR_MODELS.flatMap((t) => rowDeviations(run, salt, t, w).map(([, v]) => v)));
  const yt = ticks(...span([-0.5, 0.5, ...all])), Y = scale(yt[0]!, yt.at(-1)!, Y0, Y1);
  return (
    <svg viewBox="0 0 384 280" style={wide(480)} role="img" aria-label={`Deviation of Pitzer and of eNRTL from the measured ${which === "gamma" ? "activity" : "osmotic"} coefficient of ${SALT_NAME[salt.id]}`}>
      <Axes x0={X0} x1={X1} y0={Y0} y1={Y1} X={X} Y={Y} xt={xt} yt={yt} xname="molality, mol/kg" yname={`deviation of ${which === "gamma" ? "γ±" : "φ"}, %`} />
      <line x1={X0} x2={X1} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.4} />
      {d.map(({ t, p }) => (
        <g key={t} data-deviation={t}>
          <path d={line(p.map(([m, v]): Pt => [X(m), Y(v)]))} fill="none" stroke={MODEL_COLOR[t]} strokeWidth={1.4} />
          {p.map(([m, v]) => t === "pitzer" ? <circle key={m} cx={X(m)} cy={Y(v)} r={3.2} fill={MODEL_COLOR[t]} /> : <rect key={m} x={X(m) - 3} y={Y(v) - 3} width={6} height={6} fill={MODEL_COLOR[t]} />)}
        </g>
      ))}
    </svg>
  );
}
export function DeviationFigure({ run, salt }: { run: EsRun | null; salt: SaltDef }): JSX.Element {
  return (
    <Frame id="deviations" caption={`Distance of each model from every measured row of ${SALT_NAME[salt.id]}.  Circles: Pitzer.  Squares: eNRTL.  The horizontal line is the measurement.`}>
      <Panels><DeviationPlot run={run} salt={salt} which="gamma" /><DeviationPlot run={run} salt={salt} which="phi" /></Panels>
    </Frame>
  );
}

// ---- 3. the difference of the models ----------------------------------------------------------------------------

export function DifferenceFigure({ runOf }: { runOf: (id: string) => EsRun | null }): JSX.Element {
  const X = scale(0, 6, X0, X1), curves = SBS_SALTS.map((s) => ({ s, last: lastRow(s), p: modelDifference(runOf(s.id), s) }));
  const inside = curves.map((c) => ({ ...c, p: c.p.filter(([m]) => m <= c.last + 1e-9) }));
  const plot = (part: "inside" | "whole"): JSX.Element => {
    const c = part === "inside" ? inside : curves, v = c.flatMap((k) => k.p.map(([, y]) => y));
    const yt = ticks(...span([-1, 1, ...v])), Y = scale(yt[0]!, yt.at(-1)!, Y0, Y1);
    return (
      <svg viewBox="0 0 384 280" style={wide(480)} role="img" aria-label={part === "inside" ? "Difference of eNRTL from Pitzer inside the measured tables of four salts" : "Difference of eNRTL from Pitzer to 6 mol/kg for four salts"}>
        <Axes x0={X0} x1={X1} y0={Y0} y1={Y1} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={yt} xname="molality, mol/kg" yname={part === "inside" ? "eNRTL from Pitzer, %, inside the tables" : "eNRTL from Pitzer, %, to 6 mol/kg"} />
        <line x1={X0} x2={X1} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.4} />
        {c.map(({ s, last, p }) => {
          const c1 = SALT_COLOR[s.id]!, at = (q: [number, number]): Pt => [X(q[0]), Y(q[1])], end = p.at(-1);
          const label = part === "inside" ? SALT_NAME[s.id] : s.id === "KCl" ? "KCl, NaCl" : s.id === "NaCl" ? "" : SALT_NAME[s.id];
          return (
            <g key={s.id} data-difference={s.id}>
              <path d={line(p.filter(([m]) => m <= last + 1e-9).map(at))} fill="none" stroke={c1} strokeWidth={2.4} />
              {part === "whole" && <path d={line(p.filter(([m]) => m >= last - 1e-9).map(at))} fill="none" stroke={c1} strokeWidth={1.8} strokeDasharray="5 4" />}
              {end && label && (part === "inside"
                ? <L x={X(end[0]) + (end[0] > 5 ? -18 : 6)} y={Y(end[1]) + 4} anchor={end[0] > 5 ? "end" : "start"} fill={c1}>{label}</L>
                : <L x={X(end[0]) - 6} y={Y(end[1]) + (s.id === "KCl" ? 17 : 15)} anchor="end" fill={s.id === "KCl" ? INK : c1}>{label}</L>)}
            </g>
          );
        })}
      </svg>
    );
  };
  return (
    <Frame id="difference" caption="Difference of eNRTL from Pitzer in the activity coefficient of four salts at 25 °C.  Left: up to the last measured row of each salt.  Right: to 6 mol/kg on a wider scale, dashed beyond the measured rows.">
      <Panels>{plot("inside")}{plot("whole")}</Panels>
    </Frame>
  );
}

// ---- 4. the weighings beyond the record ----------------------------------------------------------------------------

export function WeighingsFigure({ run }: { run: EsRun | null }): JSX.Element {
  const s = saltOf("CaCl2"), X = scale(0, 3.2, X0, X1), Y = scale(0.8, 2, Y0, Y1);
  const c = PAIR_MODELS.map((t) => ({ t, p: curveOf(run, s, t).filter((q) => q.m <= 3.2 + 1e-9) }));
  return (
    <Frame id="weighings" caption="Osmotic coefficient of CaCl₂ at 25 °C.  Dots: isopiestic weighings of Stokes against NaCl.  Shaded: molalities beyond the last row to which the eNRTL record was fitted.">
      <svg viewBox="0 0 384 280" style={wide(520)} role="img" aria-label="Osmotic coefficient of calcium chloride from Pitzer, eNRTL and the weighings of Stokes">
        <rect x={X(LAST_CACL2)} y={Y1} width={X1 - X(LAST_CACL2)} height={Y0 - Y1} fill={DIM} opacity={0.14} data-beyond={LAST_CACL2} />
        <Axes x0={X0} x1={X1} y0={Y0} y1={Y1} X={X} Y={Y} xt={[0, 1, 2, 3]} yt={[0.8, 1, 1.2, 1.4, 1.6, 1.8, 2]} xname="molality of CaCl₂, mol/kg" yname="osmotic coefficient φ" />
        {c.map(({ t, p }) => <path key={t} data-curve={t} d={line(p.map((q): Pt => [X(q.m), Y(q.phi)]))} fill="none" stroke={MODEL_COLOR[t]} strokeWidth={2.2} strokeDasharray={t === "enrtl" ? "7 3" : undefined} />)}
        {STOKES_PHI.map((r, i) => <circle key={i} cx={X(r.m)} cy={Y(r.phi)} r={2.9} fill={INK} stroke={PAPER} strokeWidth={0.8} />)}
        <ModelKey x={66} y={42} measured="weighed" />
        <T x={(X(LAST_CACL2) + X1) / 2} y={Y0 - 8} fill={DIM}>beyond the record</T>
      </svg>
    </Frame>
  );
}
