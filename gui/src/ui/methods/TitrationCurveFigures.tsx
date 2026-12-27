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
  TitrationCurveFigures -- the drawings of the chapter `titration-curve`
  (BACKLOG C629), plain SVG on the shared marks.  Every point, length and
  printed number comes from titrationCurveFacts.ts; the three tanks of the
  stage figure are a sketch.
\*---------------------------------------------------------------------------*/

import {
  C, C3, CHARGE, ERRORS, FORWARD, HEAT, HESS, INVERSE, NAOH, NH3, PARKER, PERMIT, PUMP, REAGENTS, RISE_PER_MOLALITY, SHIPPED, STAGES, UNIT, WARM, WATERS, curve, f, g, inverseRows, landed, perMole, solved, solvedAt, target, type WaterId,
} from "./titrationCurveFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT as HOT, INK, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
/** One color for each water, in every figure. */
export const INK_OF: Record<WaterId | "citric", string> = { hcl: HOT, acetic: FLOW, phosphoric: WORK, citric: COLD };
const POWER = (e: number): string => `10${e < 0 ? "⁻" : ""}${[...String(Math.abs(e))].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]).join("")}`;
const Permit = ({ x0, x1, Y }: { x0: number; x1: number; Y: (v: number) => number }): JSX.Element =>
  <rect x={x0} y={Y(PERMIT.hi)} width={x1 - x0} height={Y(PERMIT.lo) - Y(PERMIT.hi)} fill={REJECT} opacity={0.2} data-permit="" />;

// ---- 1. three curves --------------------------------------------------------------------------------------

export function ThreeCurvesFigure({ mark, id = "three-curves", caption }: { mark?: { id: WaterId; x: number; pH: number; label: string }; id?: string; caption?: string }): JSX.Element {
  const X = scale(0, 0.15, 46, 414), Y = scale(0, 14, 262, 24), path = (id: WaterId): string => line(curve(id).filter((p) => p.x <= 0.15).map((p): Pt => [X(p.x), Y(p.pH)]));
  return (
    <Frame id={id} caption={caption ?? `Runs of the engine at 25 °C, Davies activity model, held to no measured titration.  pH of three waters with ${C} equivalents of acid in each kilogram of water, against the caustic soda added.  Shaded: the permit, pH ${PERMIT.lo} to ${PERMIT.hi}.`}>
      <svg viewBox="0 0 430 300" style={wide(620)} role="img" aria-label="pH against caustic soda added for hydrochloric, acetic and phosphoric acid waters">
        <Permit x0={46} x1={414} Y={Y} />
        <Axes x0={46} x1={414} y0={262} y1={24} X={X} Y={Y} xt={[0, 0.03, 0.06, 0.09, 0.12, 0.15]} yt={[0, 2, 4, 6, 8, 10, 12, 14]} xname="caustic soda added, mol/kg" yname="pH" />
        {WATERS.map((w) => <path key={w.id} d={path(w.id)} fill="none" stroke={INK_OF[w.id]} strokeWidth={2.4} strokeLinejoin="round" data-curve={w.id} />)}
        <L x={X(0.062)} y={Y(0.45)} fill={HOT}>hydrochloric acid</L><L x={X(0.097)} y={Y(3.7)} anchor="end" fill={FLOW}>acetic acid</L><L x={X(0.062)} y={Y(10.2)} anchor="end" fill={WORK}>phosphoric acid</L>
        <L x={X(0.148)} y={Y(7.2)} anchor="end" fill={DIM}>permit</L>
        {mark && <g data-mark={mark.id}><circle cx={X(mark.x)} cy={Y(mark.pH)} r={6} fill={INK_OF[mark.id]} stroke={INK} strokeWidth={1.6} />
          <L x={X(mark.x) + (mark.x > 0.085 ? 10 : -10)} y={Y(mark.pH) + (mark.pH > 9.5 ? 17 : -9)} anchor={mark.x > 0.085 ? "start" : "end"}>{mark.label}</L></g>}
      </svg>
    </Frame>
  );
}

// ---- 2. the strong acid on a logarithmic axis ------------------------------------------------------------------

export function StrongLineFigure(): JSX.Element {
  const X0 = scale(-1, -5, 46, 396), X = (left: number): number => X0(Math.log10(left)), Y = scale(0, 6, 252, 24);
  const pts = FORWARD.hcl.filter((r) => r.x < C - 1e-9).map((r) => ({ left: C - r.x, pH: r.pH })), share = [0.01, 0.001, 0.0001];
  return (
    <Frame id="strong-line" caption="Runs of the bench for the hydrochloric water.  Points: pH solved by the engine against the acid that the caustic soda has left.  Dashed: the logarithm of that molality alone.  The distance between the two is the same at every point.  Each label gives the part of the equivalent dose already added.">
      <svg viewBox="0 0 430 296" style={wide(620)} role="img" aria-label="pH of the hydrochloric water against the acid left, on a logarithmic axis">
        <Axes x0={46} x1={414} y0={252} y1={24} X={X} Y={Y} xt={[]} yt={[0, 1, 2, 3, 4, 5, 6]} yname="pH" />
        {[-1, -2, -3, -4, -5].map((e) => <g key={e}><line x1={X0(e)} x2={X0(e)} y1={252} y2={256} stroke={INK} /><T x={X0(e)} y={268}>{e > -4 ? String(10 ** e) : POWER(e)}</T></g>)}
        <T x={414} y={283} anchor="end" fill={DIM}>acid left, mol/kg</T>
        <line x1={X(0.1)} y1={Y(1)} x2={X(1e-5)} y2={Y(5)} stroke={INK} strokeDasharray="6 4" data-ideal="" />
        <path d={line(pts.map((p): Pt => [X(p.left), Y(p.pH)]))} fill="none" stroke={HOT} strokeWidth={2} />
        {pts.map((p) => <circle key={p.left} cx={X(p.left)} cy={Y(p.pH)} r={3.4} fill={HOT} stroke={PAPER} data-point={p.left} />)}
        {share.map((s) => { const p = solved("hcl", C - s); return <L key={s} x={X(s) - 8} y={Y(p.pH) - 10} anchor="end">{g(100 * (1 - s / C), 4)} %: pH {f(p.pH, 2)}</L>; })}
        <L x={X(0.0003)} y={Y(2.5)} fill={DIM}>logarithm of the molality</L><Thin from={[X(0.0005), Y(2.62)]} to={[X(0.0011), Y(2.96) - 5]} color={DIM} />
      </svg>
    </Frame>
  );
}

// ---- 3. the weak acid: curve and the two forms -----------------------------------------------------------------

export function WeakCurveFigure(): JSX.Element {
  const X = scale(0, 0.12, 46, 414), Y = scale(1, 13, 226, 24), M = scale(0, 0.1, 356, 286), rows = FORWARD.acetic.filter((r) => r.x <= 0.12);
  const start = INVERSE.acetic.pHBefore, half = solved("acetic", C / 2), end = solved("acetic", C);
  const dots: { x: number; pH: number; name: string; dx: number; dy: number; anchor: "start" | "end" }[] = [
    { x: 0, pH: start, name: `start, pH ${f(start, 2)}`, dx: 10, dy: 16, anchor: "start" }, { x: half.x, pH: half.pH, name: `half-way, pH ${f(half.pH, 2)}`, dx: 0, dy: 20, anchor: "start" },
    { x: end.x, pH: end.pH, name: `equivalence point, pH ${f(end.pH, 2)}`, dx: -10, dy: -6, anchor: "end" }];
  return (
    <Frame id="weak-curve" caption="Runs of the bench for the acetic water.  Above: the pH against the caustic soda added, with three marked points.  Below: the molality of the molecules and of the acetate ion in the same runs.">
      <svg viewBox="0 0 430 400" style={wide(620)} role="img" aria-label="pH of the acetic water against caustic soda added, and the molalities of acetic acid and acetate below it">
        <Axes x0={46} x1={414} y0={226} y1={24} X={X} Y={Y} xt={[0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.12]} yt={[1, 3, 5, 7, 9, 11, 13]} yname="pH" />
        <line x1={X(C)} x2={X(C)} y1={24} y2={356} stroke={DIM} strokeDasharray="4 3" />
        <path d={line(curve("acetic").filter((p) => p.x <= 0.12).map((p): Pt => [X(p.x), Y(p.pH)]))} fill="none" stroke={FLOW} strokeWidth={2.4} />
        {dots.map((d) => <g key={d.name} data-dot={d.pH}><circle cx={X(d.x)} cy={Y(d.pH)} r={4.6} fill={FLOW} stroke={INK} strokeWidth={1.4} /><L x={X(d.x) + d.dx} y={Y(d.pH) + d.dy} anchor={d.anchor}>{d.name}</L></g>)}
        <Axes x0={46} x1={414} y0={356} y1={286} X={X} Y={M} xt={[0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.12]} yt={[0, 0.05, 0.1]} xname="caustic soda added, mol/kg" yname="molality, mol/kg" />
        <path d={line(rows.map((r): Pt => [X(r.x), M(r.acid)]))} fill="none" stroke={INK} strokeWidth={2} data-form="acid" /><path d={line(rows.map((r): Pt => [X(r.x), M(r.ion)]))} fill="none" stroke={FLOW} strokeWidth={2} data-form="ion" />
        <L x={X(0.012)} y={M(0.1) + 4}>molecules</L><L x={X(0.118)} y={M(0.1) + 16} anchor="end" fill={FLOW}>acetate ions</L>
      </svg>
    </Frame>
  );
}

// ---- 4. several protons ----------------------------------------------------------------------------------------

export function ProtonsFigure(): JSX.Element {
  const X = scale(0, 4.5, 46, 414), Y = scale(1, 13, 262, 24);
  const phos = curve("phosphoric").map((p): Pt => [X(p.x / C3), Y(p.pH)]).filter(([x]) => x <= 414.5), cit = FORWARD.citric.map((r): Pt => [X(r.r), Y(r.pH)]);
  const jumps = [1, 2].map((r) => solvedAt("phosphoric", r)), tread = solvedAt("phosphoric", 1.5), third = solvedAt("phosphoric", 3), cjump = solvedAt("citric", 3);
  return (
    <Frame id="protons" caption={`Runs of the bench: phosphoric and citric acid, ${g(C3, 3)} mol/kg each, against the moles of caustic soda for each mole of acid.  Dots: the two jumps of phosphoric acid, the middle of the tread between them, and the place where a third jump would be.`}>
      <svg viewBox="0 0 430 300" style={wide(620)} role="img" aria-label="pH against moles of caustic soda per mole of acid for phosphoric and citric acid">
        <Axes x0={46} x1={414} y0={262} y1={24} X={X} Y={Y} xt={[0, 1, 2, 3, 4]} yt={[1, 3, 5, 7, 9, 11, 13]} xname="caustic soda, mol for each mole of acid" yname="pH" />
        <path d={line(cit)} fill="none" stroke={COLD} strokeWidth={2.4} strokeLinejoin="round" data-acid="citric" /><path d={line(phos)} fill="none" stroke={WORK} strokeWidth={2.4} strokeLinejoin="round" data-acid="phosphoric" />
        {[...jumps, tread, third].map((p) => <circle key={p.r} cx={X(p.r)} cy={Y(p.pH)} r={4.4} fill={WORK} stroke={INK} strokeWidth={1.3} data-dot={p.r} />)}<circle cx={X(3)} cy={Y(cjump.pH)} r={4.4} fill={COLD} stroke={INK} strokeWidth={1.3} />
        <L x={X(1) - 9} y={Y(jumps[0]!.pH) - 6} anchor="end" fill={WORK}>first jump, pH {f(jumps[0]!.pH, 1)}</L><L x={X(2) - 9} y={Y(jumps[1]!.pH) - 5} anchor="end" fill={WORK}>second jump, pH {f(jumps[1]!.pH, 1)}</L>
        <L x={X(1.5) + 6} y={Y(tread.pH) + 18} fill={WORK}>tread, pH {f(tread.pH, 2)}</L><L x={X(3) - 9} y={Y(third.pH) - 8} anchor="end" fill={WORK}>no third jump</L>
        <L x={X(2.55)} y={Y(4.6)} fill={COLD}>citric acid: a ramp</L><L x={X(3) + 9} y={Y(cjump.pH) + 4} fill={COLD}>its one jump</L><L x={X(0.2)} y={Y(1.25)} fill={WORK}>phosphoric acid</L>
      </svg>
    </Frame>
  );
}

// ---- 5. the buffer capacity ------------------------------------------------------------------------------------

export function SlopeFigure({ pH }: { pH: number }): JSX.Element {
  const X = scale(1, 13, 46, 414), Y0 = scale(-7, 0, 262, 24), Y = (b: number): number => Y0(Math.log10(b));
  return (
    <Frame id="slope" caption={`Buffer capacity of the three waters against the pH, on a logarithmic axis: differences of doses solved by the engine.  Shaded: the permit.  The vertical line is the target of the control, pH ${f(pH, 1)}.`}>
      <svg viewBox="0 0 430 300" style={wide(620)} role="img" aria-label="Buffer capacity against pH for the hydrochloric, acetic and phosphoric waters">
        <rect x={X(PERMIT.lo)} y={24} width={X(PERMIT.hi) - X(PERMIT.lo)} height={238} fill={REJECT} opacity={0.2} />
        <Axes x0={46} x1={414} y0={262} y1={24} X={X} Y={Y0} xt={[1, 3, 5, 7, 9, 11, 13]} yt={[]} xname="pH" yname="buffer capacity, mol/kg for one pH unit" />
        {[-7, -6, -5, -4, -3, -2, -1, 0].map((e) => <g key={e}><line x1={46} x2={414} y1={Y0(e)} y2={Y0(e)} stroke={DIM} strokeOpacity={0.22} /><line x1={42} x2={46} y1={Y0(e)} y2={Y0(e)} stroke={INK} /><T x={39} y={Y0(e) + 4} anchor="end">{e === 0 ? "1" : POWER(e)}</T></g>)}
        {WATERS.map((w) => <path key={w.id} d={line(inverseRows(w.id).filter((r) => r.beta !== undefined).map((r): Pt => [X(r.pH), Y(r.beta!)]))} fill="none" stroke={INK_OF[w.id]} strokeWidth={2.4} strokeLinejoin="round" data-curve={w.id} />)}
        <line x1={X(pH)} x2={X(pH)} y1={24} y2={262} stroke={INK} strokeDasharray="5 4" />
        {WATERS.map((w) => <circle key={w.id} cx={X(pH)} cy={Y(target(w.id, pH).beta!)} r={4.6} fill={INK_OF[w.id]} stroke={INK} strokeWidth={1.3} data-beta={target(w.id, pH).beta} />)}
        <L x={X(7)} y={Y(1.6e-7)} anchor="middle" fill={HOT}>hydrochloric</L><L x={X(4.7)} y={Y(0.14)} anchor="middle" fill={FLOW}>acetic</L><L x={X(7.6)} y={Y(0.05)} anchor="middle" fill={WORK}>phosphoric</L>
        <L x={X(1.2)} y={Y(0.004)} fill={DIM}>free H⁺</L><L x={X(12.9)} y={Y(0.004)} anchor="end" fill={DIM}>free OH⁻</L>
      </svg>
    </Frame>
  );
}

// ---- 6. a dose that is wrong ----------------------------------------------------------------------------------

const ERROR_LABEL = (e: number): string => (e === 0 ? "0" : `${e > 0 ? "+" : "−"}${g(100 * Math.abs(e), 2)}`);

export function ErrorFigure({ water, error }: { water: WaterId; error: number }): JSX.Element {
  const n = ERRORS.length, X = (i: number): number => 46 + (i + 0.5) * 368 / n, Y = scale(1, 13, 262, 24), at = ERRORS.findIndex((e) => Math.abs(e - error) < 1e-12);
  return (
    <Frame id="dose-error" caption={`pH that each water reaches when the dose for pH 7 is wrong by a known part: forward runs of the bench.  The horizontal axis has one step for each factor of ten of the error.  Shaded: the permit.  The ringed point is the choice of the control.`}>
      <svg viewBox="0 0 430 304" style={wide(620)} role="img" aria-label="pH reached against the error of the dose for three waters aimed at pH 7">
        <Permit x0={46} x1={414} Y={Y} />
        <Axes x0={46} x1={414} y0={262} y1={24} X={(v) => X(v)} Y={Y} xt={[]} yt={[1, 3, 5, 7, 9, 11, 13]} yname="pH reached" />
        {ERRORS.map((e, i) => <g key={e}><line x1={X(i)} x2={X(i)} y1={262} y2={266} stroke={INK} /><T x={X(i)} y={278}>{ERROR_LABEL(e)}</T></g>)}
        <T x={414} y={294} anchor="end" fill={DIM}>error of the dose, %</T>
        {WATERS.map((w) => <g key={w.id} data-curve={w.id}><path d={line(landed(w.id).map((p, i): Pt => [X(i), Y(p)]))} fill="none" stroke={INK_OF[w.id]} strokeWidth={2.2} strokeLinejoin="round" />
          {landed(w.id).map((p, i) => <circle key={i} cx={X(i)} cy={Y(p)} r={3.2} fill={INK_OF[w.id]} stroke={PAPER} />)}</g>)}
        <circle cx={X(at)} cy={Y(landed(water)[at]!)} r={7} fill="none" stroke={INK} strokeWidth={2} data-choice={landed(water)[at]} />
        <L x={X(0) + 8} y={Y(1.55)} fill={HOT}>hydrochloric</L><L x={X(1) - 2} y={Y(5.1)} anchor="end" fill={FLOW}>acetic</L><L x={X(0) - 6} y={Y(7.5)} fill={WORK}>phosphoric</L>
      </svg>
    </Frame>
  );
}

export function StagesFigure(): JSX.Element {
  const w = 96, gap = 34, x0 = 46, top = 64, h = 62;
  return (
    <Frame id="stages" caption={`Three stages on the hydrochloric water, a sketch.  Above each tank: its part of all the caustic soda.  Below: where the tank lands when its own dose is wrong by ${f(100 * PUMP, 0)} % either way, a declared figure, if it receives what the stage before was meant to deliver.`}>
      <svg viewBox="0 0 430 182" style={wide(620)} role="img" aria-label="Three neutralization tanks in a row with their share of the reagent and the pH band each lands in">
        <T x={4} y={top + h / 2 - 9} anchor="start">pH {f(STAGES[0]!.from, 1)}</T>
        {STAGES.map((s, i) => {
          const x = x0 + i * (w + gap);
          return (
            <g key={s.to} data-stage={s.to}>
              <Thin from={[x - gap + 6, top + h / 2]} to={[x - 2, top + h / 2]} width={1.6} />
              <rect x={x} y={top} width={w} height={h} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.6} /><path d={`M${x},${top + 16}q${w / 4},-7 ${w / 2},0t${w / 2},0`} fill="none" stroke={COLD} strokeWidth={1.4} />
              <T x={x + w / 2} y={top + 42} size={13} bold>to pH {s.to}</T>
              <Thin from={[x + w / 2, 30]} to={[x + w / 2, top - 2]} color={HOT} width={1.8} /><T x={x + w / 2} y={22} fill={HOT} bold>{g(100 * s.share, s.share > 0.5 ? 4 : s.share > 0.005 ? 3 : 2)} %</T>
              <T x={x + w / 2} y={top + h + 20}>lands at pH</T><T x={x + w / 2} y={top + h + 36} bold>{f(s.low1, 2)} to {f(s.high1, 2)}</T>
            </g>
          );
        })}
        <Thin from={[x0 + 3 * w + 2 * gap + 2, top + h / 2]} to={[426, top + h / 2]} width={1.6} />
      </svg>
    </Frame>
  );
}

// ---- 7. the cliff and the line ----------------------------------------------------------------------------------

export function ChargeFigure(): JSX.Element {
  const X = scale(0, 0.12, 46, 414), Y = scale(1, 13, 186, 24), Q = scale(-0.1, 0.08, 372, 232), colors = [FLOW, WORK, HOT];
  return (
    <Frame id="charge-line" caption="The acetic water.  Above: the pH against sodium added, runs of the bench.  Below: the net charge of the species when the pH is held at three targets, summed from the species tables of the runs.  Each line crosses zero at the dose for its target, and a dotted line carries that dose up to the curve.">
      <svg viewBox="0 0 430 416" style={wide(620)} role="img" aria-label="pH against sodium added for the acetic water, and below it the net charge at three fixed pH values as straight lines">
        <Axes x0={46} x1={414} y0={186} y1={24} X={X} Y={Y} xt={[0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.12]} yt={[1, 3, 5, 7, 9, 11, 13]} yname="pH" />
        <path d={line(curve("acetic").filter((p) => p.x <= 0.12).map((p): Pt => [X(p.x), Y(p.pH)]))} fill="none" stroke={INK} strokeWidth={2.2} />
        <Axes x0={46} x1={414} y0={372} y1={232} X={X} Y={Q} xt={[0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.12]} yt={[-0.1, -0.05, 0, 0.05]} xname="sodium added, mol/kg" yname="net charge, eq/kg" />
        <line x1={46} x2={414} y1={Q(0)} y2={Q(0)} stroke={INK} strokeWidth={1.4} />
        {CHARGE.lines.map((l, i) => (
          <g key={l.id} data-line={l.id}>
            <line x1={X(l.root)} x2={X(l.root)} y1={Y(l.pH)} y2={Q(0)} stroke={colors[i]} strokeDasharray="2 3" />
            <path d={line(CHARGE.x.map((x, k): Pt => [X(x), Q(l.Q[k]!)]))} fill="none" stroke={colors[i]} strokeWidth={2.2} />
            <circle cx={X(l.root)} cy={Q(0)} r={4.4} fill={colors[i]} stroke={INK} strokeWidth={1.3} data-root={l.root} /><circle cx={X(l.root)} cy={Y(l.pH)} r={4} fill={colors[i]} stroke={INK} strokeWidth={1.3} />
          </g>
        ))}
        <L x={X(0.046)} y={Q(0.016)} anchor="end" fill={FLOW}>held at pH {f(CHARGE.lines[0]!.pH, 2)}</L><L x={X(0.03)} y={Q(-0.085)} fill={WORK}>at pH 6</L><L x={X(0.062)} y={Q(-0.062)} fill={HOT}>at pH 8</L>
      </svg>
    </Frame>
  );
}

// ---- 8. the heat ---------------------------------------------------------------------------------------------------

export function HeatFigure(): JSX.Element {
  const X = scale(0, 60, 16, 284), bars = [
    { id: "strong", name: "hydrochloric acid + caustic soda", run: perMole(HEAT.strong), steps: [HEAT.listed.water], sum: HESS.strong, color: HOT },
    { id: "weakAcid", name: "acetic acid + caustic soda", run: perMole(HEAT.weakAcid), steps: [HEAT.listed.water, HEAT.listed.aceticFormation], sum: HESS.weakAcid, color: FLOW },
    { id: "weakBase", name: "acetic acid + ammonia", run: perMole(HEAT.weakBase), steps: [HEAT.listed.ammonium, HEAT.listed.aceticFormation], sum: HESS.weakBase, color: COLD }];
  const MX = scale(0, 0.3, 46, 286), TY = scale(0, 4, 226, 28), last = WARM[WARM.length - 1]!;
  return (
    <Frame id="heat" caption={`First panel: heat released for each mole, from isothermal mixers at 25 °C; the bar is the run, the tick is the sum of the steps that the run lists, and the dashed line is the calorimetric value of Parker for the strong pair, ${f(PARKER, 2)} kJ/mol.  Second panel: warming of an insulated mixer of hydrochloric acid and caustic soda against the salt made.`}>
      <Panels>
        <svg viewBox="0 0 300 214" style={wide(420)} role="img" aria-label="Heat of neutralization of three pairs of acid and base, in kJ per mole">
          {bars.map((b, i) => { const y = 30 + i * 54; return (
            <g key={b.id} data-bar={b.id} data-kj={b.run}>
              <T x={16} y={y - 6} anchor="start">{b.name}</T>
              <rect x={X(0)} y={y} width={X(b.run) - X(0)} height={22} fill={b.color} opacity={0.85} /><T x={X(b.run / 2)} y={y + 15} fill={PAPER} bold>{f(b.run, 2)} kJ/mol</T>
              <line x1={X(b.sum)} x2={X(b.sum)} y1={y - 4} y2={y + 26} stroke={INK} strokeWidth={2} data-sum={b.sum} />
            </g>); })}
          <line x1={X(PARKER)} x2={X(PARKER)} y1={14} y2={52} stroke={INK} strokeDasharray="4 3" />
          <line x1={X(0)} x2={X(60)} y1={186} y2={186} stroke={INK} />{[0, 20, 40, 60].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={186} y2={190} stroke={INK} /><T x={X(v)} y={202}>{v}</T></g>)}
          <T x={284} y={212} anchor="end" fill={DIM}>kJ/mol</T>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(420)} role="img" aria-label="Warming of an insulated mixer against the salt made">
          <Axes x0={46} x1={286} y0={226} y1={28} X={MX} Y={TY} xt={[0, 0.1, 0.2, 0.3]} yt={[0, 1, 2, 3, 4]} xname="salt made, mol/kg of water" yname="warming, K" />
          <line x1={MX(0)} y1={TY(0)} x2={MX(last.molality)} y2={TY(last.rise)} stroke={HOT} strokeWidth={2.2} />
          {WARM.map((p) => <circle key={p.salt} cx={MX(p.molality)} cy={TY(p.rise)} r={4.4} fill={HOT} stroke={INK} strokeWidth={1.3} data-rise={p.rise} />)}
          <L x={MX(0.15)} y={TY(0.9)}>{f(RISE_PER_MOLALITY, 1)} K for each mol/kg</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 9. a strong and a weak reagent ---------------------------------------------------------------------------------

export function ReagentFigure(): JSX.Element {
  const X = scale(0, 3, 46, 286), Y = scale(3, 12, 226, 28), feed = UNIT.trim.nh3.pHIn;
  const path = (rows: readonly { perMole: number; pH: number }[]): string => line([[X(0), Y(feed)], ...rows.filter((r) => r.perMole <= 3).map((r): Pt => [X(r.perMole), Y(r.pH)])]);
  const PX = scale(3, 11.5, 46, 286), EY = scale(0, 2, 226, 28), eq = (rows: readonly { pH: number; eq: number }[]): string => line([...rows].sort((a, b) => a.pH - b.pH).filter((r) => r.pH <= 11.5).map((r): Pt => [PX(r.pH), EY(Math.abs(r.eq))]));
  return (
    <Frame id="reagents" caption={`First panel: the water of the shipped dosing case (${SHIPPED.doser01.acid} kmol/h of acetic acid in 18 t/h) against the moles of reagent for each mole of acid, runs of the dosing unit; the thin line is caustic soda, drawn over the ammonia line where the two agree; shaded, the permit.  Second panel: equivalents that one mole of a weak reagent supplies at each target; ammonia from the unit, sodium carbonate and carbon dioxide from the bench, closed liquid.`}>
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(420)} role="img" aria-label="pH against moles of caustic soda or ammonia per mole of acetic acid">
          <Permit x0={46} x1={286} Y={Y} />
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3]} yt={[3, 5, 7, 9, 11]} xname="reagent, mol for each mole of acid" yname="pH" />
          <path d={path(NH3)} fill="none" stroke={FLOW} strokeWidth={3.6} strokeLinejoin="round" data-reagent="nh3" /><path d={path(NAOH)} fill="none" stroke={HOT} strokeWidth={1.6} strokeLinejoin="round" data-reagent="naoh" />
          <L x={X(1.3)} y={Y(11.3)} fill={HOT}>caustic soda</L><L x={X(2.2)} y={Y(8.6)} fill={FLOW}>ammonia</L>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(420)} role="img" aria-label="Equivalents supplied by one mole of ammonia, sodium carbonate and carbon dioxide against the target pH">
          <Axes x0={46} x1={286} y0={226} y1={28} X={PX} Y={EY} xt={[3, 5, 7, 9, 11]} yt={[0, 0.5, 1, 1.5, 2]} xname="target pH" yname="equivalents for each mole" />
          <path d={eq(NH3)} fill="none" stroke={FLOW} strokeWidth={2.4} data-eq="nh3" /><path d={eq(REAGENTS.carbonate)} fill="none" stroke={WORK} strokeWidth={2.4} data-eq="carbonate" /><path d={eq(REAGENTS.co2)} fill="none" stroke={COLD} strokeWidth={2.4} data-eq="co2" />
          <L x={PX(3.2)} y={EY(1.25)} fill={WORK}>sodium carbonate</L><L x={PX(4.1)} y={EY(0.82)} fill={FLOW}>ammonia</L><L x={PX(9.5)} y={EY(1.76)} anchor="end" fill={COLD}>carbon dioxide</L>
        </svg>
      </Panels>
    </Frame>
  );
}

export const FIGURE_IDS = ["three-curves", "strong-line", "weak-curve", "protons", "slope", "dose-error", "stages", "charge-line", "heat", "reagents"] as const;
