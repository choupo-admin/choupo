// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The schematic mode of the glass bed (C705 A4), one flat drawing: the bed in
 *  section, and beside it, against the SAME height, what the gas and the solid
 *  hold there as a fraction of the feed's (c/c_in and q/q*); under them the
 *  outlet against time, drawn to the cursor.  It is also what a device without
 *  WebGL2 shows.
 *
 *  Every curve is the engine's profile at the cursor (sceneParams.overlayAt),
 *  one point per cell, not carried to the two faces of the bed.  Without a
 *  profile the section stays gray, no curve is drawn and the drawing says why;
 *  the outlet curve is there in any case (it is the trajectory's).
 */
import { useId } from "react";
import { alongBed, fmtMillimetres, fmtSeconds, instantAt, runEnd_s, type GlassBedRun } from "../../../case/glassBed.js";
import { COLD, DIM, HEAT, INK, PAPER, T, Thin } from "../figureMarks.js";
import { BED, NO_PROFILE_NOTE, cssColour, loadingColour, overlayAt, recorderCurve, recorderMarks, zoneTexts } from "./sceneParams.js";

const FRONT = "var(--mantine-color-pink-6)", PICK = "var(--mantine-color-green-7)";
/** The frame of the drawing: the section, the plot beside it and the outlet under them. */
export const SCHEM = { W: 380, H: 520, top: 44, foot: 344, bed0: 48, bed1: 92, x0: 158, x1: 366, xMax: 1.05, out0: 398, out1: 480 } as const;
const S = SCHEM;
export const schemY = (z: number): number => S.top + (z / BED.L) * (S.foot - S.top);
export const schemX = (v: number): number => S.x0 + (v / S.xMax) * (S.x1 - S.x0);

export interface BedSchematicProps {
  run: GlassBedRun;
  cursor_s: number;
  title?: string;
  zPick: number | null;
  onPick(z_m: number): void;
}

export function BedSchematic({ run, cursor_s, title, zPick, onPick }: BedSchematicProps): JSX.Element {
  const clip = useId();
  const o = overlayAt(run, cursor_s), X = schemX, Y = schemY;
  const words = o && zoneTexts(o);
  const line = (v: readonly number[]): string => o!.profile.z_m.map((z, i) => `${X(v[i]!).toFixed(2)},${Y(z).toFixed(2)}`).join(" ");
  const half = BED.L / 2 / (o?.profile.z_m.length ?? 1);
  const a = o?.zone.trailing.z_m ?? null, b = o?.zone.leading.z_m ?? null;
  const zoned = words !== null && words.label !== "", y0 = Y(a ?? 0), y1 = Y(b ?? BED.L);
  const end = runEnd_s(run), tx = (t: number): number => S.x0 + (S.x1 - S.x0) * t / end, ty = (v: number): number => S.out1 + (S.out0 - S.out1) * Math.min(1, Math.max(0, v));
  // the height's label stands on the side of the plot that the curves leave free
  const right = !o || zPick === null || alongBed(o.profile.z_m, o.profile.cOverCin, zPick) < 0.5;
  const pick = (e: React.MouseEvent<SVGRectElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.height > 0) onPick(Math.min(BED.L, Math.max(0, BED.L * (e.clientY - r.top) / r.height)));
  };
  return (
    <svg viewBox={`0 0 ${S.W} ${S.H}`} role="img" data-testid="bed-schematic" data-profile={o ? "engine" : "absent"}
      style={{ display: "block", width: "100%", maxWidth: 520, margin: "0 auto", background: PAPER }}
      aria-label={`The bed in section at ${fmtSeconds(cursor_s)}.  ${words ? `${words.line}  ${words.front}` : NO_PROFILE_NOTE}`}>
      <T x={4} y={13} anchor="start" bold>{`${title ?? run.packing.label}, t = ${fmtSeconds(cursor_s)}`}</T>

      {/* the section */}
      <Thin from={[(S.bed0 + S.bed1) / 2, S.top - 22]} to={[(S.bed0 + S.bed1) / 2, S.top - 3]} />
      <T x={S.bed1 + 2} y={S.top - 12} anchor="start">gas in</T>
      <Thin from={[(S.bed0 + S.bed1) / 2, S.foot + 3]} to={[(S.bed0 + S.bed1) / 2, S.foot + 22]} />
      <T x={S.bed1 + 2} y={S.foot + 18} anchor="start">out</T>
      {o
        ? o.profile.z_m.map((z, i) => <rect key={z} data-cell={i} x={S.bed0} width={S.bed1 - S.bed0} y={Y(z - half)} height={Y(z + half) - Y(z - half) + 0.4} fill={cssColour(loadingColour(o.profile.qOverQfeed[i]!))} />)
        : <rect x={S.bed0} y={S.top} width={S.bed1 - S.bed0} height={S.foot - S.top} fill="var(--mantine-color-gray-4)" />}
      <rect x={S.bed0} y={S.top} width={S.bed1 - S.bed0} height={S.foot - S.top} fill="none" stroke={INK} strokeWidth={1.6} />
      {[0, 0.1, 0.2, 0.3, 0.4, 0.5].map((z) => <g key={z}><line x1={S.bed0 - 4} x2={S.bed0} y1={Y(z)} y2={Y(z)} stroke={INK} /><T x={S.bed0 - 7} y={Y(z) + 4} anchor="end">{(1000 * z).toFixed(0)}</T></g>)}
      <text transform={`translate(11,${(S.top + S.foot) / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fill={DIM}>distance from the inlet, mm</text>

      {/* the gas and the solid against the same height */}
      {[0, 0.25, 0.5, 0.75, 1].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={S.top} y2={S.foot} stroke={DIM} strokeOpacity={0.22} /><line x1={X(v)} x2={X(v)} y1={S.foot} y2={S.foot + 4} stroke={INK} /><T x={X(v)} y={S.foot + 16}>{v}</T></g>)}
      <rect x={S.x0} y={S.top} width={S.x1 - S.x0} height={S.foot - S.top} fill="none" stroke={INK} />
      <T x={S.x1} y={S.foot + 30} anchor="end" fill={DIM}>fraction of the value at the feed</T>
      {!o && <text x={(S.x0 + S.x1) / 2} y={S.top + 120} textAnchor="middle" fontSize={11} fill={INK} data-no-profile="">
        {["This build of the engine gives", "no profile along the bed: no curve", "and no zone can be drawn."].map((l, i) => <tspan key={l} x={(S.x0 + S.x1) / 2} dy={i ? 15 : 0}>{l}</tspan>)}
      </text>}
      {o && words && (
        <g>
          {zoned && <g data-zone="" data-z0={a ?? ""} data-z1={b ?? ""}>
            <rect x={S.bed1} y={y0} width={S.x1 - S.bed1} height={Math.max(0, y1 - y0)} fill={DIM} fillOpacity={0.14} />
            {[a, b].map((z, i) => z !== null && <line key={i} x1={S.bed0} x2={S.x1} y1={Y(z)} y2={Y(z)} stroke={INK} strokeWidth={1} />)}
            <Thin from={[S.bed1 + 12, y0]} to={[S.bed1 + 12, y1]} both={y1 - y0 > 16} />
          </g>}
          {o.front_m !== null && <line x1={S.bed0} x2={S.x1} y1={Y(o.front_m)} y2={Y(o.front_m)} stroke={FRONT} strokeWidth={1.8} strokeDasharray="7 4" data-front={o.front_m} />}
          <clipPath id={clip}><rect x={S.x0} y={S.top} width={S.x1 - S.x0} height={S.foot - S.top} /></clipPath>
          <g clipPath={`url(#${clip})`}>
            <polyline points={line(o.profile.qOverQfeed)} fill="none" stroke={HEAT} strokeWidth={2.6} data-curve="q" />
            <polyline points={line(o.profile.cOverCin)} fill="none" stroke={COLD} strokeWidth={2.2} strokeDasharray="6 3" data-curve="c" />
          </g>
        </g>
      )}
      {zPick !== null && <g data-pick={zPick}><line x1={S.bed0 - 3} x2={S.x1} y1={Y(zPick)} y2={Y(zPick)} stroke={PICK} strokeWidth={2} />
        <T x={right ? S.x1 - 3 : S.x0 + 4} y={Y(zPick) + (zPick < 0.03 ? 13 : -4)} anchor={right ? "end" : "start"} fill={PICK} bold>{fmtMillimetres(zPick)}</T></g>}
      {zoned && (() => {
        const [first, ...rest] = words.label.split(" "), x = S.bed1 + 18, y = Math.min(S.foot - 18, Math.max(S.top + 18, (y0 + y1) / 2));
        return <g><rect x={x - 2} y={y - 15} width={46} height={30} fill={PAPER} fillOpacity={0.92} /><T x={x} y={y - 3} anchor="start" bold>{first}</T><T x={x} y={y + 10} anchor="start" bold>{rest.join(" ")}</T></g>;
      })()}
      <rect x={S.bed0} y={S.top} width={S.x1 - S.bed0} height={S.foot - S.top} fill="transparent" style={{ cursor: "crosshair" }} onClick={pick} data-pick-area="" />

      {/* the outlet against time */}
      <rect x={S.x0} y={S.out0} width={S.x1 - S.x0} height={S.out1 - S.out0} fill="none" stroke={INK} />
      <T x={S.x0 - 6} y={S.out0 + 5} anchor="end">1</T><T x={S.x0 - 6} y={S.out1 + 4} anchor="end">0</T>
      <T x={4} y={S.out0 + 24} anchor="start" fill={DIM}>gas at the outlet,</T><T x={4} y={S.out0 + 38} anchor="start" fill={DIM}>fraction of the feed</T>
      {recorderMarks(run).filter((m) => m.label !== "stoichiometric" && m.label !== "50 %").map((m) => <g key={m.label}><line x1={tx(m.t_s)} x2={tx(m.t_s)} y1={S.out0} y2={S.out1} stroke={DIM} strokeDasharray="3 3" /><T x={tx(m.t_s)} y={S.out0 - 4} fill={DIM} anchor={m.label === "5 %" ? "end" : "start"}>{m.label}</T></g>)}
      <polyline points={recorderCurve(run, cursor_s).map(([t, v]) => `${tx(t).toFixed(1)},${ty(v).toFixed(1)}`).join(" ")} fill="none" stroke={COLD} strokeWidth={2.2} strokeDasharray="6 3" data-curve="outlet" />
      <circle cx={tx(cursor_s)} cy={ty(instantAt(run, cursor_s).cOverCin)} r={3.5} fill={COLD} />
      <T x={S.x0} y={S.out1 + 16}>0</T><T x={S.x1} y={S.out1 + 16} anchor="end">{`${end.toFixed(0)} s`}</T><T x={(S.x0 + S.x1) / 2} y={S.out1 + 16} fill={DIM}>time</T>

      {/* the key */}
      <g transform={`translate(6,${S.H - 8})`}>
        <line x1={0} x2={20} y1={-4} y2={-4} stroke={COLD} strokeWidth={2.2} strokeDasharray="6 3" /><T x={24} y={0} anchor="start">gas, c/c_in</T>
        <line x1={104} x2={124} y1={-4} y2={-4} stroke={HEAT} strokeWidth={2.6} /><T x={128} y={0} anchor="start">solid, q/q*</T>
        <line x1={208} x2={228} y1={-4} y2={-4} stroke={FRONT} strokeWidth={1.8} strokeDasharray="7 4" /><T x={232} y={0} anchor="start">stoichiometric front</T>
      </g>
    </svg>
  );
}
