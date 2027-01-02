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
  ExtractorHardwareFigures -- the figures of the chapter `extractor-hardware`
  (BACKLOG C218, C219), plain SVG on the shared marks.  Curves and points are
  rows of extractorHardwareTable.json; the two columns of section 2 are a
  drawing and say so.
\*---------------------------------------------------------------------------*/

import {
  ALLOWED, AT_180, BASE, BY_SPEED, CASCADE, CURVES, CURVE_VK, DIAMETERS, DROPS, DROP_CURVE, HEIGHT, MEAN_VK, READ_HETS, RUNS, STOP, TEST_D_HIGH, TEST_D_LOW, VKS, cascade, design, diameterAt, drop, f, g, pct, time, type CurveId,
} from "./extractorHardwareFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const log = (d0: number, d1: number, r0: number, r1: number) => { const s = scale(Math.log10(d0), Math.log10(d1), r0, r1); return (v: number): number => s(Math.log10(v)); };
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
const Dot = ({ p, color, r = 4, hollow = false, id }: { p: Pt; color: string; r?: number; hollow?: boolean; id?: string }): JSX.Element =>
  <circle cx={p[0]} cy={p[1]} r={r} fill={hollow ? PAPER : color} stroke={hollow ? color : PAPER} strokeWidth={hollow ? 2 : 1} data-dot={id} />;
const Ticks = ({ at, x, y }: { at: readonly (readonly [number, string])[]; x?: { of: (v: number) => number; y0: number; y1: number }; y?: { of: (v: number) => number; x0: number; x1: number } }): JSX.Element => (
  <g>{at.map(([v, name]) => (x
    ? <g key={name}><line x1={x.of(v)} x2={x.of(v)} y1={x.y1} y2={x.y0 + 4} stroke={DIM} strokeOpacity={0.3} /><T x={x.of(v)} y={x.y0 + 16}>{name}</T></g>
    : <g key={name}><line x1={y!.x0 - 4} x2={y!.x1} y1={y!.of(v)} y2={y!.of(v)} stroke={DIM} strokeOpacity={0.3} /><T x={y!.x0 - 7} y={y!.of(v) + 4} anchor="end">{name}</T></g>))}</g>
);
const Box2 = ({ x0, x1, y0, y1 }: { x0: number; x1: number; y0: number; y1: number }): JSX.Element =>
  <g><line x1={x0} x2={x1} y1={y0} y2={y0} stroke={INK} /><line x1={x0} x2={x0} y1={y0} y2={y1} stroke={INK} /></g>;

// ---- 0. one ideal stage, and the design that fills up --------------------------------------------------------------------

export function IdealStageFigure(): JSX.Element {
  const speck: readonly Pt[] = [[104, 66], [122, 58], [170, 62], [186, 74], [110, 92], [130, 82], [166, 90], [182, 104], [106, 118], [124, 110], [170, 122], [186, 130], [118, 134], [160, 138]];
  return (
    <Frame id="ideal-stage" caption="One ideal stage: a stirred part that mixes two liquids, and a quiet part where they separate.  Orange: the light solvent phase.  Blue: water.  A drawing, not to scale.">
      <svg viewBox="0 0 430 196" style={wide(560)} role="img" aria-label="A mixer and a settler: solvent and water with acid enter, extract and raffinate leave in equilibrium">
        <rect x={92} y={48} width={106} height={98} fill={COLD} fillOpacity={0.22} stroke={INK} strokeWidth={2} />{speck.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={4.4} fill={HEAT} />)}
        <line x1={145} x2={145} y1={28} y2={118} stroke={INK} strokeWidth={2.4} /><line x1={129} x2={161} y1={118} y2={118} stroke={INK} strokeWidth={4} />
        <rect x={216} y={48} width={104} height={42} fill={HEAT} fillOpacity={0.6} /><rect x={216} y={90} width={104} height={56} fill={COLD} fillOpacity={0.5} /><rect x={216} y={48} width={104} height={98} fill="none" stroke={INK} strokeWidth={2} />
        <Thin from={[199, 97]} to={[215, 97]} width={2.2} />
        <Thin from={[12, 72]} to={[90, 72]} color={HEAT} width={2.4} /><T x={12} y={64} anchor="start" fill={HEAT}>solvent</T><Thin from={[12, 126]} to={[90, 126]} color={COLD} width={2.4} /><T x={12} y={118} anchor="start" fill={COLD}>water, acid</T>
        <Thin from={[322, 68]} to={[416, 68]} color={HEAT} width={2.4} /><T x={418} y={60} anchor="end" fill={HEAT}>extract</T><Thin from={[322, 130]} to={[416, 130]} color={COLD} width={2.4} /><T x={418} y={146} anchor="end" fill={COLD}>raffinate</T>
        <Thin from={[344, 74]} to={[344, 124]} both /><T x={352} y={96} anchor="start">in equi-</T><T x={352} y={109} anchor="start">librium</T>
        <T x={145} y={164} fill={DIM}>stirred:</T><T x={145} y={178} fill={DIM}>the acid crosses</T><T x={268} y={164} fill={DIM}>quiet:</T><T x={268} y={178} fill={DIM}>the liquids part</T>
      </svg>
    </Frame>
  );
}

/** What the chapter knows of the column: 1 the stages, 2 the liquid in drops, 3 the velocities, 4 the diameter, 5 the height. */
export type Known = 1 | 2 | 3 | 4 | 5;
const ends = (v: readonly number[]): string => `${f(Math.min(...v), 1)} to ${f(Math.max(...v), 1)}`, MIDDLE = VKS.length - 1 - VKS.indexOf(BASE.VK);
export const DESIGN_ROWS: readonly { name: string; from: Known; value: string }[] = [
  { name: "acid recovered", from: 1, value: `${pct(cascade(BASE.N).recovery, 1)} %` },
  { name: "ideal stages", from: 1, value: String(BASE.N) },
  { name: "liquid in drops", from: 2, value: "the solvent" },
  { name: "drops, velocity allowed", from: 3, value: `${ends(ALLOWED)} mm/s; ${f(ALLOWED[MIDDLE]!, 1)} in the middle case` },
  { name: "diameter", from: 4, value: `${ends(DIAMETERS)} m; ${f(DIAMETERS[MIDDLE]!, 2)} in the middle case` },
  { name: "height for the stages", from: 5, value: `${BASE.N} × ${f(BASE.HETS, 1)} = ${f(HEIGHT, 1)} m, with a declared HETS` },
  { name: "settling zones", from: 5, value: "not sized: how fast drops join has to be measured" },
];
/** One column, drawn again with what is known so far.  From the diameter on, the solid outline is the middle case; diameter and height have one scale. */
export function DesignFigure({ known, mark }: { known: Known; mark?: React.ReactNode }): JSX.Element {
  const m = 62, cx = 126, half = (D: number): number => (D * m) / 2, w = half(DIAMETERS[MIDDLE]!), narrow = half(Math.min(...DIAMETERS)), broad = half(Math.max(...DIAMETERS)), top = 58, bottom = top + HEIGHT * m, zone = 30, dash = (from: Known): string | undefined => (known >= from ? undefined : "5 4");
  const drops: readonly Pt[] = [[-30, 16], [-8, 8], [16, 20], [32, 10], [-20, 42], [4, 48], [26, 40], [-32, 70], [-6, 78], [18, 72], [34, 86], [-22, 104], [6, 108], [28, 116], [-32, 132], [-4, 140], [20, 142]];
  return (
    <Frame id={`design-${known}`} mark={mark} caption={known === 5 ? `Diameter and height to one scale.  Solid: the middle case, a characteristic velocity of ${BASE.VK} mm/s.  Dotted: the narrowest and the widest column of the range.  The settling zones at the ends are drawn without a size.` : `Dashed lines are not yet known.${known >= 3 ? `  Middle case: a characteristic velocity of ${BASE.VK} mm/s.` : ""}${known === 4 ? "  Dotted: the narrowest and the widest column of the range." : ""}`}>
      <Panels min={270}>
        <svg viewBox="0 0 284 262" style={wide(360)} role="img" aria-label={`The column with ${DESIGN_ROWS.filter((r) => r.from <= known).length} of ${DESIGN_ROWS.length} entries of its design known`} data-known={known}>
          <rect x={cx - w} y={top} width={2 * w} height={bottom - top} fill={known >= 2 ? COLD : REJECT} fillOpacity={known >= 2 ? 0.2 : 0.08} />
          {known >= 2 && <><rect x={cx - w} y={top - zone} width={2 * w} height={zone} fill={HEAT} fillOpacity={0.5} /><rect x={cx - w} y={bottom} width={2 * w} height={zone} fill={COLD} fillOpacity={0.35} />{drops.map(([x, y]) => <circle key={`${x},${y}`} cx={cx + x} cy={top + y} r={3.8} fill={HEAT} />)}</>}
          {known < 5 && Array.from({ length: BASE.N - 1 }, (_, i) => <line key={i} x1={cx - w} x2={cx + w} y1={top + ((i + 1) * (bottom - top)) / BASE.N} y2={top + ((i + 1) * (bottom - top)) / BASE.N} stroke={DIM} strokeDasharray="2 4" />)}
          {[-1, 1].map((q) => <line key={q} x1={cx + q * w} x2={cx + q * w} y1={top} y2={bottom} stroke={INK} strokeWidth={known >= 4 ? 2.4 : 1.4} strokeDasharray={dash(4)} />)}
          {[top, bottom].map((y) => <line key={y} x1={cx - w} x2={cx + w} y1={y} y2={y} stroke={INK} strokeWidth={known >= 5 ? 2.4 : 1.4} strokeDasharray={dash(5)} />)}
          {[[top - zone, top], [bottom, bottom + zone]].map(([a, b]) => <rect key={a} x={cx - w} y={a} width={2 * w} height={b! - a!} fill="none" stroke={INK} strokeDasharray="5 4" />)}
          {known >= 4 && [narrow, broad].map((q) => [-1, 1].map((e) => <line key={`${q}${e}`} x1={cx + e * q} x2={cx + e * q} y1={top} y2={bottom} stroke={HEAT} strokeWidth={1.6} strokeDasharray="1.5 3.5" data-half={q / m} />))}
          <L x={cx} y={14} anchor="middle" fill={DIM}>{known >= 2 ? "drops join here" : "a column, or boxes"}</L>
          {known === 1 && <L x={cx} y={top + (bottom - top) / 2 + 4} anchor="middle">{BASE.N} ideal stages</L>}
          {known === 3 && <><Thin from={[cx + w + 14, bottom - 20]} to={[cx + w + 14, top + 60]} color={HEAT} width={2.4} /><L x={cx + w + 24} y={top + 90} fill={HEAT}>drops</L><L x={cx + w + 24} y={top + 104} fill={HEAT}>{f(ALLOWED[MIDDLE]!, 1)} mm/s</L></>}
          {known >= 4 && <><Thin from={[cx - w, bottom + zone + 12]} to={[cx + w, bottom + zone + 12]} both /><L x={cx + w + 8} y={bottom + zone + 16}>{f(DIAMETERS[MIDDLE]!, 2)} m</L></>}
          {known >= 5 && <><Thin from={[cx + broad + 12, top]} to={[cx + broad + 12, bottom]} both /><L x={cx + broad + 20} y={(top + bottom) / 2 + 4}>{f(HEIGHT, 1)} m</L><L x={cx + w + 8} y={top - 11} fill={DIM}>settling, not sized</L></>}
        </svg>
        <table style={{ borderCollapse: "collapse", alignSelf: "center", fontSize: 13, width: "100%" }} data-design={known}>
          <tbody>{DESIGN_ROWS.map((r) => { const on = r.from <= known, now = r.from === known; return (
            <tr key={r.name} data-on={on ? "" : undefined} style={{ borderBottom: `1px solid ${DIM}`, color: on ? INK : DIM, fontWeight: now ? 700 : 400, fontStyle: on ? undefined : "italic" }}><td style={{ padding: "5px 8px 5px 0", width: "44%" }}>{r.name}</td><td style={{ padding: "5px 0" }}>{on ? r.value : "not yet"}</td></tr>
          ); })}</tbody>
        </table>
      </Panels>
    </Frame>
  );
}

// ---- 1. recovery against stages ------------------------------------------------------------------------------------

export function StagesFigure(): JSX.Element {
  const x0 = 46, x1 = 408, y0 = 250, y1 = 36, X = scale(1.5, 10.5, x0, x1), Y = scale(93, 100, y0, y1), pts = CASCADE.map((c): Pt => [X(c.N), Y(100 * c.recovery)]), low = CASCADE.filter((c) => c.N < STOP.N).length;
  return (
    <Frame id="stages" caption="Acid recovered against the number of ideal stages.  The vertical axis starts at 93 %.  Dots are runs of the simulator.  No result was accepted for 8 stages.">
      <svg viewBox="0 0 430 290" style={wide(640)} role="img" aria-label="Recovery rises steeply up to four stages and is flat after seven, with a gap at eight">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[2, 3, 4, 5, 6, 7, 8, 9, 10]} yt={[93, 94, 95, 96, 97, 98, 99, 100]} xname="ideal stages" yname="acid recovered, %" />
        <rect x={X(STOP.N) - 13} y={y1} width={26} height={y0 - y1} fill={REJECT} fillOpacity={0.15} data-gap="" />
        <path d={line(pts.slice(0, low))} fill="none" stroke={COLD} strokeWidth={2.2} /><path d={line(pts.slice(low))} fill="none" stroke={COLD} strokeWidth={2.2} />
        {CASCADE.map((c, i) => <g key={c.N}><Dot p={pts[i]!} color={COLD} r={4.4} id={String(c.N)} />{c.N < 6 && <L x={pts[i]![0] + (c.N === 2 ? 9 : 7)} y={pts[i]![1] + (c.N === 2 ? 4 : 15)}>{f(100 * c.recovery, 1)}</L>}</g>)}
        <L x={X(STOP.N)} y={Y(96)} anchor="middle" fill={DIM}>no</L><L x={X(STOP.N)} y={Y(96) + 14} anchor="middle" fill={DIM}>result</L>
      </svg>
    </Frame>
  );
}

// ---- 2. the column twice -------------------------------------------------------------------------------------------------

const SPOTS: readonly Pt[] = [[10, 12], [31, 4], [54, 15], [20, 34], [44, 38], [66, 30], [8, 56], [33, 60], [58, 58], [18, 82], [46, 80], [68, 86], [9, 106], [36, 104], [60, 110], [24, 128], [50, 130]];
function Column({ up }: { up: boolean }): JSX.Element {
  const x0 = 102, w = 80, top = 40, bottom = 236, face = up ? 74 : 202, drops = up ? HEAT : COLD, other = up ? COLD : HEAT;
  return (
    <svg viewBox="0 0 284 276" style={wide(420)} role="img" aria-label={up ? "Drops of solvent rise through water and join above an interface near the top" : "Drops of water fall through solvent and join below an interface near the bottom"}>
      <T x={12} y={18} anchor="start" bold>{up ? "solvent as drops" : "water as drops"}</T>
      <rect x={x0} y={top} width={w} height={bottom - top} fill={other} fillOpacity={0.2} /><rect x={x0} y={up ? top : face} width={w} height={up ? face - top : bottom - face} fill={drops} fillOpacity={0.65} />
      {SPOTS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x0 + x + 2} cy={(up ? 88 : 48) + y} r={4.6} fill={drops} data-drop="" />)}
      <rect x={x0} y={top} width={w} height={bottom - top} fill="none" stroke={INK} strokeWidth={2} /><line x1={x0} x2={x0 + w} y1={face} y2={face} stroke={INK} strokeWidth={2.4} />
      <L x={x0 + w + 8} y={face + 4}>interface</L>
      <Thin from={[x0 - 52, 54]} to={[x0 - 2, 54]} color={COLD} width={2.2} /><T x={x0 - 10} y={46} anchor="end" fill={COLD}>water, acid</T>
      <Thin from={[x0 - 2, 224]} to={[x0 - 52, 224]} color={COLD} width={2.2} /><T x={x0 - 10} y={242} anchor="end" fill={COLD}>raffinate</T>
      <Thin from={[x0 + w + 54, 224]} to={[x0 + w + 2, 224]} color={HEAT} width={2.2} /><T x={x0 + w + 10} y={242} anchor="start" fill={HEAT}>solvent</T>
      <Thin from={[x0 + w + 2, 54]} to={[x0 + w + 54, 54]} color={HEAT} width={2.2} /><T x={x0 + w + 10} y={46} anchor="start" fill={HEAT}>extract</T>
      <Thin from={[x0 + w + 16, up ? 170 : 110]} to={[x0 + w + 16, up ? 126 : 154]} color={drops} width={2.2} /><T x={x0 + w + 25} y={up ? 152 : 136} anchor="start" fill={drops}>drops</T>
      <T x={x0 + w / 2} y={262} fill={DIM}>{up ? "water in one piece" : "solvent in one piece"}</T>
    </svg>
  );
}
export function ColumnsFigure(): JSX.Element {
  return <Frame id="columns" caption="The same two flows with the two choices of the drops.  Orange: the light solvent phase.  Blue: water.  The drops join at the interface.  A drawing, not to scale."><Panels min={270}><Column up /><Column up={false} /></Panels></Frame>;
}

// ---- 3. one drop -----------------------------------------------------------------------------------------------------------

export function DropFigure(): JSX.Element {
  const x0 = 50, x1 = 408, y0 = 270, y1 = 34, X = log(0.03, 4, x0, x1), Y = log(0.08, 1000, y0, y1), two = drop(2);
  return (
    <Frame id="drop" caption="Speed of one drop of the solvent phase in the water phase at the feed end, against its diameter.  Both axes are logarithmic.  Dashed: Stokes' law.  Curve: the full drag law of a hard sphere, computed on this page.">
      <svg viewBox="0 0 430 312" style={wide(640)} role="img" aria-label="Stokes' law and the drag law agree for small drops and part above 0.2 millimeters">
        <Ticks x={{ of: X, y0, y1 }} at={[[0.05, "0.05"], [0.1, "0.1"], [0.2, "0.2"], [0.5, "0.5"], [1, "1"], [2, "2"], [3, "3"]]} /><Ticks y={{ of: Y, x0, x1 }} at={[0.1, 1, 10, 100, 1000].map((v) => [v, String(v)] as const)} />
        <Box2 x0={x0} x1={x1} y0={y0} y1={y1} /><T x={x0 - 28} y={y1 - 12} anchor="start" fill={DIM}>speed, mm/s</T><T x={x1} y={y0 + 32} anchor="end" fill={DIM}>diameter of the drop, mm</T>
        <path d={line(DROP_CURVE.map((r): Pt => [X(r.d), Y(r.stokes)]))} fill="none" stroke={LOSS} strokeWidth={2} strokeDasharray="6 4" data-line="stokes" />
        <path d={line(DROP_CURVE.map((r): Pt => [X(r.d), Y(r.u)]))} fill="none" stroke={FLOW} strokeWidth={2.8} data-line="drag" />{DROPS.map((r) => <Dot key={r.d} p={[X(r.d), Y(r.u)]} color={FLOW} r={3.6} />)}
        <Thin from={[X(2), Y(two.stokes) + 5]} to={[X(2), Y(two.u) - 6]} both /><L x={X(2) - 8} y={(Y(two.stokes) + Y(two.u)) / 2 + 4} anchor="end">{f(two.stokes / two.u, 1)} times</L>
        <L x={X(0.62)} y={Y(120)} anchor="end" fill={LOSS}>Stokes' law</L><L x={X(0.75)} y={Y(9)} fill={FLOW}>drag law</L>
      </svg>
    </Frame>
  );
}

// ---- 4. holdup and characteristic velocity ----------------------------------------------------------------------------------

export function HoldupFigure(): JSX.Element {
  const x0 = 46, x1 = 266, y0 = 236, y1 = 34, X = scale(0.04, 0.1, x0, x1), Y = scale(0.04, 0.1, y0, y1), A = scale(130, 210, x0, x1), B = scale(0, 30, y0, y1), ends = [0.04, 0.1] as const;
  return (
    <Frame id="holdup" caption={`Left: holdup from one characteristic velocity of ${f(MEAN_VK, 1)} mm/s against the measured holdup, seven runs at 180 turns per minute; the dashed lines are 10 % away.  Right: characteristic velocity of all ten runs against the rotor speed.  Kerosene drops in a nitrate solution, not MIBK in water.`}>
      <Panels min={270}>
        <svg viewBox="0 0 284 280" style={wide(420)} role="img" aria-label="Seven points close to the diagonal between measured and calculated holdup">
          <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[0.04, 0.06, 0.08, 0.1]} yt={[0.04, 0.06, 0.08, 0.1]} xname="measured holdup" yname="holdup from one value" />
          <path d={line(ends.map((v): Pt => [X(v), Y(v)]))} stroke={INK} strokeWidth={1.6} /><path d={line([[X(0.04), Y(0.044)], [X(0.1 / 1.1), Y(0.1)]])} stroke={DIM} strokeDasharray="4 4" /><path d={line([[X(0.04 / 0.9), Y(0.04)], [X(0.1), Y(0.09)]])} stroke={DIM} strokeDasharray="4 4" />
          {AT_180.map((r) => <Dot key={r.run} p={[X(r.phi), Y(r.phiFromMean!)]} color={COLD} r={4.6} id={String(r.run)} />)}
        </svg>
        <svg viewBox="0 0 284 280" style={wide(420)} role="img" aria-label="The characteristic velocity falls as the rotor turns faster">
          <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={A} Y={B} xt={[140, 160, 180, 200]} yt={[0, 10, 20, 30]} xname="turns per minute" yname="characteristic velocity, mm/s" />
          <path d={line(BY_SPEED.map((r): Pt => [A(r.rpm), B(r.VK)]))} fill="none" stroke={WORK} strokeWidth={2} />{RUNS.map((r) => <Dot key={r.run} p={[A(r.rpm), B(r.VK)]} color={WORK} r={r.Qc === 36 && r.Qd === 36 ? 5 : 3} hollow={!(r.Qc === 36 && r.Qd === 36)} />)}
          {[BY_SPEED[0]!, BY_SPEED[3]!].map((r) => <L key={r.run} x={A(r.rpm)} y={B(r.VK) - 11} anchor="middle" fill={WORK}>{f(r.VK, 1)}</L>)}
          <L x={A(182)} y={B(4)} anchor="middle" size={10.5} fill={DIM}>rings: other flows</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 5. the top of the curve ---------------------------------------------------------------------------------------------------

export function FloodFigure({ on }: { on: CurveId }): JSX.Element {
  const x0 = 44, x1 = 408, y0 = 270, y1 = 34, X = scale(0, 0.7, x0, x1), Y = scale(0, 12, y0, y1), c = CURVES.find((q) => q.id === on)!;
  return (
    <Frame id="flood" caption={`Flow of drops that the column passes against the holdup, for a characteristic velocity of ${CURVE_VK} mm/s.  Each curve keeps the other flow at the value that belongs to its top.  Thick: the ratio chosen above.  The dots are the tops.  Derived, not measured.`}>
      <svg viewBox="0 0 430 312" style={wide(640)} role="img" aria-label="Five curves that rise to a top and fall again; more counterflow gives a lower top at a smaller holdup">
        <rect x={x0} y={y1} width={X(c.phif) - x0} height={y0 - y1} fill={FLOW} fillOpacity={0.09} />
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]} yt={[0, 2, 4, 6, 8, 10, 12]} xname="holdup, share of the volume filled by drops" yname="flow of drops, mm/s" />
        {CURVES.map((q) => <g key={q.id}><path d={line([[0, 0] as Pt, ...q.phi.map((p, i): Pt => [p, q.Vd[i]!])].map(([p, v]): Pt => [X(p), Y(v)]))} fill="none" stroke={q.id === on ? COLD : REJECT} strokeWidth={q.id === on ? 3 : 1.4} strokeOpacity={q.id === on ? 1 : 0.55} data-curve={q.id} data-on={q.id === on ? "" : undefined} />{q.id !== on && <Dot p={[X(q.phif), Y(q.Vdf)]} color={REJECT} r={3} />}</g>)}
        <line x1={X(c.phif)} x2={X(c.phif)} y1={Y(11.3)} y2={y0} stroke={INK} strokeDasharray="4 4" /><Dot p={[X(c.phif), Y(c.Vdf)]} color={LOSS} r={6} id={on} />
        <L x={X(c.phif)} y={Y(11.4)} anchor="middle" fill={LOSS}>top: {f(c.Vdf, 1)} mm/s at {f(c.phif, 2)}</L><L x={(x0 + X(c.phif)) / 2} y={y0 - 10} anchor="middle" fill={FLOW}>works here</L>
      </svg>
    </Frame>
  );
}

// ---- 6. the diameter --------------------------------------------------------------------------------------------------------------

export function DiameterFigure({ part }: { part: number }): JSX.Element {
  const x0 = 44, x1 = 350, y0 = 262, y1 = 34, bar = 390, X = log(15, 120, x0, x1), Y = scale(0, 3, y0, y1), v = Array.from({ length: 41 }, (_, i) => 15 * 8 ** (i / 40));
  return (
    <Frame id="diameter" caption={`Diameter of the column at ${f(100 * part, 0)} % of flooding against the characteristic velocity (logarithmic).  Solid: solvent as drops.  Dashed: water as drops.  The shaded band is the range of the ten measured runs, of another pair of liquids.  The bar at the right is the second route: loads of test columns with the liquids of the chapter.`}>
      <svg viewBox="0 0 430 304" style={wide(640)} role="img" aria-label="Both diameters fall as the characteristic velocity grows">
        <rect x={X(15.4)} y={y1} width={X(25.9) - X(15.4)} height={y0 - y1} fill={WORK} fillOpacity={0.14} data-band="" />
        <Ticks x={{ of: X, y0, y1: y0 }} at={[[20, "20"], [30, "30"], [50, "50"], [100, "100"]]} /><Ticks y={{ of: Y, x0, x1 }} at={[0, 0.5, 1, 1.5, 2, 2.5, 3].map((q) => [q, String(q)] as const)} />
        <Box2 x0={x0} x1={x1} y0={y0} y1={y1} /><T x={x0 - 28} y={y1 - 12} anchor="start" fill={DIM}>diameter, m</T><T x={x1} y={y0 + 32} anchor="end" fill={DIM}>characteristic velocity, mm/s</T>
        <path d={line(v.map((q): Pt => [X(q), Y(diameterAt("solvent", q, part))]))} fill="none" stroke={HEAT} strokeWidth={2.8} data-line="solvent" /><path d={line(v.map((q): Pt => [X(q), Y(diameterAt("water", q, part))]))} fill="none" stroke={COLD} strokeWidth={2.2} strokeDasharray="7 4" data-line="water" />
        {VKS.map((q) => { const D = design("solvent", q, part).D; return <g key={q}><Dot p={[X(q), Y(D)]} color={HEAT} r={5} id={String(q)} /><L x={X(q) + 6} y={Y(D) - 9} fill={HEAT}>{f(D, 2)} m</L><Dot p={[X(q), Y(design("water", q, part).D)]} color={COLD} r={3.6} /></g>; })}
        <g data-tests=""><line x1={bar} x2={bar} y1={Y(TEST_D_LOW)} y2={Y(TEST_D_HIGH)} stroke={FLOW} strokeWidth={9} /><T x={bar} y={Y(TEST_D_HIGH) - 9} fill={FLOW}>{f(TEST_D_HIGH, 1)}</T><T x={bar} y={Y(TEST_D_LOW) + 17} fill={FLOW}>{f(TEST_D_LOW, 1)}</T><T x={bar} y={y0 - 14} fill={FLOW}>loads</T><T x={bar} y={y0} fill={FLOW}>of tests</T></g>
        <L x={X(20)} y={y0 - 12} anchor="middle" fill={WORK}>stirred column</L><L x={X(100)} y={y0 - 12} anchor="middle" fill={DIM}>free drops</L>
      </svg>
      <Key items={[{ color: HEAT, name: "solvent as drops" }, { color: COLD, name: "water as drops" }]} />
    </Frame>
  );
}

// ---- 7. the trade ------------------------------------------------------------------------------------------------------------------

export function TradeFigure(): JSX.Element {
  const x0 = 46, x1 = 266, y0 = 236, y1 = 34, X = scale(130, 210, x0, x1), A = scale(0, 300, y0, y1), B = scale(0, 30, y0, y1);
  const panel = (Y: (v: number) => number, of: (r: (typeof RUNS)[number]) => number, yt: readonly number[], yname: string, color: string, label: string): JSX.Element => (
    <svg viewBox="0 0 284 280" style={wide(420)} role="img" aria-label={label} data-panel={yname}>
      <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[140, 160, 180, 200]} yt={yt} xname="turns per minute" yname={yname} />
      <path d={line(BY_SPEED.map((r): Pt => [X(r.rpm), Y(of(r))]))} fill="none" stroke={color} strokeWidth={2.4} />{BY_SPEED.map((r) => <g key={r.run}><Dot p={[X(r.rpm), Y(of(r))]} color={color} r={4.6} /><L x={X(r.rpm)} y={Y(of(r)) - 11} anchor="middle" fill={color}>{f(of(r), of(r) > 99 ? 0 : 1)}</L></g>)}
    </svg>
  );
  return (
    <Frame id="trade" caption="Four measured runs with the same two flows.  Left: surface of the drops in a cubic meter of column.  Right: characteristic velocity, to which the flow at flooding is proportional.  Kerosene drops in a nitrate solution.">
      <Panels min={270}>{panel(A, (r) => r.area, [0, 100, 200, 300], "surface, m²/m³", FLOW, "Surface grows with the rotor speed")}{panel(B, (r) => r.VK, [0, 10, 20, 30], "characteristic velocity, mm/s", WORK, "Characteristic velocity falls with the rotor speed")}</Panels>
    </Frame>
  );
}

// ---- 8. the read HETS ----------------------------------------------------------------------------------------------------------------

export function HetsFigure({ own }: { own: boolean }): JSX.Element {
  const list = READ_HETS.filter((h) => h.own === own), x0 = 24, x1 = 408, y1 = 30, row = 38, y0 = y1 + list.length * row, X = log(0.03, 6, x0, x1);
  return (
    <Frame id={own ? "hets" : "hets-other"} caption={own ? "Height of one ideal stage in test columns with MIBK, water and acetic acid, best results, as one review of 1977 reports them.  Logarithmic axis.  A bar is a range, a diamond a single value." : "The same height for three separations of metals in pulsed columns, from the same review."}>
      <svg viewBox={`0 0 430 ${y0 + 44}`} style={wide(640)} role="img" aria-label={own ? "Four heights of a stage from 0.06 to 0.25 meters" : "Three heights of a stage from 0.05 to 3.8 meters"}>
        <Ticks x={{ of: X, y0, y1 }} at={[[0.05, "0.05"], [0.1, "0.1"], [0.2, "0.2"], [0.5, "0.5"], [1, "1"], [2, "2"], [5, "5"]]} /><line x1={x0} x2={x1} y1={y0} y2={y0} stroke={INK} />
        {list.map((h, i) => { const y = y1 + i * row + 24, one = h.high === h.low, a = X(h.low), b = X(h.high), left = a > 250, c = own ? HEAT : REJECT; return (
          <g key={h.name} data-hets={own ? "own" : "other"}>{one ? <polygon points={`${a},${y - 7} ${a + 7},${y} ${a},${y + 7} ${a - 7},${y}`} fill={c} /> : <rect x={a} y={y - 6} width={b - a} height={12} rx={2} fill={c} />}
            <L x={left ? a - 13 : b + 13} y={y + 4} anchor={left ? "end" : "start"} size={10.5}>{h.name}</L><L x={(a + b) / 2} y={y - 11} anchor="middle" size={10.5} fill={own ? HEAT : DIM}>{one ? g(h.low, 2) : `${g(h.low, 2)} to ${g(h.high, 2)}`}</L></g>
        ); })}
        <T x={x1} y={y0 + 34} anchor="end" fill={DIM}>height of one ideal stage, m</T>
      </svg>
    </Frame>
  );
}

// ---- 9. the time to settle -------------------------------------------------------------------------------------------------------------

export function SettleFigure(): JSX.Element {
  const x0 = 50, x1 = 408, y0 = 262, y1 = 34, X = log(0.03, 4, x0, x1), Y = log(3, 8000, y0, y1);
  return (
    <Frame id="settle" caption="Time that a drop of the solvent phase needs to rise half a meter through the water phase, against its diameter.  Both axes are logarithmic.  From the drag law of section 3; the time that drops need to join is not in it.">
      <svg viewBox="0 0 430 304" style={wide(640)} role="img" aria-label="The time falls from more than an hour for the smallest drops to seconds for drops of a millimeter or more">
        <Ticks x={{ of: X, y0, y1 }} at={[[0.05, "0.05"], [0.1, "0.1"], [0.2, "0.2"], [0.5, "0.5"], [1, "1"], [2, "2"], [3, "3"]]} /><Ticks y={{ of: Y, x0, x1 }} at={[[10, "10 s"], [60, "1 min"], [600, "10 min"], [3600, "1 h"]]} />
        <Box2 x0={x0} x1={x1} y0={y0} y1={y1} /><T x={x0 - 28} y={y1 - 12} anchor="start" fill={DIM}>time</T><T x={x1} y={y0 + 32} anchor="end" fill={DIM}>diameter of the drop, mm</T>
        <path d={line(DROP_CURVE.map((r): Pt => [X(r.d), Y(r.seconds)]))} fill="none" stroke={COLD} strokeWidth={2.6} data-line="time" />
        {[0.05, 0.1, 0.2, 0.5, 2].map((d) => { const r = drop(d); return <g key={d}><Dot p={[X(d), Y(r.seconds)]} color={COLD} r={4.6} /><L x={X(d) + 8} y={Y(r.seconds) - 7}>{time(r.seconds)}</L></g>; })}
      </svg>
    </Frame>
  );
}
