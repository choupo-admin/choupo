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

/*---------------------------------------------------------------------------*\
  heatPumpFigures -- the figures of the chapter `heat-pump-cycle` (BACKLOG C776,
  slice A3): the plant schematic with the live duties, the cycle on the T-s and
  the log P-h diagrams over the dome of the properties case, and the exergy bar.
  Every coordinate is a row of an engine run (the four states of the cycle, the
  saturation rows and the dome of the properties case); the page only scales
  them to pixels.  The dashed segments join two states the engine printed.
  Colours are CSS variables of the theme, never a literal.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { useMeasuredWidth } from "./recordedCharts.js";
import {
  COND_ROW, EVAP_ROW, domePoints, energy, exergyLedger, saturationFull, statesSpecific,
} from "./heatPumpCycleFacts.js";

const INK = "currentColor";
const FAINT = "var(--mantine-color-dimmed)";
const ACCENT = "var(--mantine-color-blue-6)";
const WARM = "var(--mantine-color-red-6)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);

// ---- the schematic ---------------------------------------------------------------------

export function HeatPumpSchematic({ run }: { run: RunResult | null }): JSX.Element {
  const st = statesSpecific(run), e = energy(run);
  const t = { fontSize: 11, fill: INK } as const;
  const bold = { fontSize: 11, fill: INK, fontWeight: 700 } as const;
  const dev = (x: number, y: number, w: number, h: number, name: string, what: string): JSX.Element => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill="none" stroke={INK} strokeWidth={1.4} />
      <text x={x + w / 2} y={y + 20} textAnchor="middle" {...bold}>{name}</text>
      <text x={x + w / 2} y={y + 36} textAnchor="middle" {...t}>{what}</text>
    </g>
  );
  const arrow = (d: string): JSX.Element => <path d={d} fill="none" stroke={INK} strokeWidth={1.6} markerEnd="url(#hp-arrow)" />;
  const label = (x: number, y: number, n: number, anchor: "start" | "middle" | "end"): JSX.Element => {
    const s = st[n - 1]!;
    return (
      <text x={x} y={y} textAnchor={anchor} {...t} data-state={n}>
        <tspan x={x}>{`state ${n}: ${g5(s.T)} K`}</tspan>
        <tspan x={x} dy={13}>{`${g4(s.P === null ? null : s.P / 1e5)} bar, x = ${g3(s.vf)}`}</tspan>
      </text>
    );
  };
  return (
    <Box px="sm" py={8} style={CARD} data-card="schematic" data-figure-bench="">
      <Box style={SCROLL}>
        <svg viewBox="0 0 760 360" width="100%" style={{ minWidth: 600, maxWidth: 820, display: "block" }} role="img"
          aria-label="A vapour-compression machine: evaporator, compressor, condenser and expansion valve in a closed loop, with the engine's state on each line">
          <defs>
            <marker id="hp-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill={INK} />
            </marker>
          </defs>
          <rect x={150} y={40} width={470} height={280} rx={16} fill="none" stroke={FAINT} strokeWidth={1.2} strokeDasharray="7 5" />
          <text x={300} y={34} {...t}>boundary of the loop (ammonia inside)</text>
          {dev(180, 250, 130, 50, "EVAPORATOR", "heat in, cold place")}
          {dev(460, 250, 130, 50, "COMPRESSOR", "work in")}
          {dev(460, 60, 130, 50, "CONDENSER", "heat out, hot place")}
          {dev(180, 60, 130, 50, "EXPANSION VALVE", "enthalpy kept")}
          {arrow("M312,275 L458,275")}
          {arrow("M525,248 L525,112")}
          {arrow("M458,85 L312,85")}
          {arrow("M245,112 L245,248")}
          {label(384, 291, 3, "middle")}
          {label(535, 184, 4, "start")}
          {label(384, 56, 1, "middle")}
          {label(236, 184, 2, "end")}
          <path d="M245,346 L245,302" stroke={ACCENT} strokeWidth={2} fill="none" markerEnd="url(#hp-arrow)" />
          <text x={254} y={344} {...t}>heat from the cold place: {g4(e.Qe)} kW</text>
          <path d="M525,58 L525,16" stroke={WARM} strokeWidth={2} fill="none" markerEnd="url(#hp-arrow)" />
          <text x={534} y={22} {...t}>heat to the hot place: {g4(e.Qc === null ? null : -e.Qc)} kW</text>
          <path d="M680,275 L592,275" stroke={INK} strokeWidth={2.4} fill="none" markerEnd="url(#hp-arrow)" />
          <text x={600} y={265} {...t}>work: {g4(e.W)} kW</text>
        </svg>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The four devices of a vapour-compression machine and the working fluid between them.  Each line carries the numbered
        state with its temperature, pressure and vapour fraction x from the engine's run; the powers are the engine's duties and
        shaft work as positive magnitudes along the flow of energy.
      </Text>
    </Box>
  );
}

// ---- a small plotting frame -----------------------------------------------------------

interface Seg { pts: [number, number][]; dashed?: boolean; color?: string; width?: number }
const H = 330, ML = 56, MR = 14, MT = 12, MB = 44;

function niceStep(span: number, n: number): number {
  const raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag;
}

function Plot({ xs, ys, logY, xLabel, yLabel, dome, segs, marks, caption, id }: {
  xs: number[]; ys: number[]; logY?: boolean; xLabel: string; yLabel: string;
  dome: [number, number][][]; segs: Seg[]; marks: { x: number; y: number; n: number }[]; caption: string; id: string;
}): JSX.Element {
  const f = (y: number): number => (logY ? Math.log10(y) : y);
  const [ref, W] = useMeasuredWidth(640);
  const all = [...xs, ...dome.flat().map((p) => p[0])];
  const yv = [...ys, ...dome.flat().map((p) => p[1])].map(f);
  const ok = all.length > 1 && yv.length > 1 && all.every(Number.isFinite) && yv.every(Number.isFinite);
  if (!ok) return <Box px="sm" py={8} style={CARD} data-card={id} data-figure-bench=""><Text size="xs" c="dimmed">waiting for the engine</Text></Box>;
  let x0 = Math.min(...all), x1 = Math.max(...all), y0 = Math.min(...yv), y1 = Math.max(...yv);
  const px = (x1 - x0) * 0.04, py = (y1 - y0) * 0.06;
  x0 -= px; x1 += px; y0 -= py; y1 += py;
  const X = (x: number): number => ML + ((x - x0) / (x1 - x0)) * (W - ML - MR);
  const Y = (y: number): number => H - MB - ((f(y) - y0) / (y1 - y0)) * (H - MT - MB);
  const xt = niceStep(x1 - x0, W < 420 ? 4 : 6);
  const xticks: number[] = [];
  for (let v = Math.ceil(x0 / xt) * xt; v <= x1; v += xt) xticks.push(v);
  const yticks: number[] = [];
  if (logY) { for (let e = Math.ceil(y0); e <= Math.floor(y1); e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (f(v) >= y0 && f(v) <= y1) yticks.push(v); } }
  else { const yt = niceStep(y1 - y0, 6); for (let v = Math.ceil(y0 / yt) * yt; v <= y1; v += yt) yticks.push(v); }
  const path = (p: [number, number][]): string => p.map((q, i) => `${i ? "L" : "M"}${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join(" ");
  return (
    <Box px="sm" py={8} style={CARD} data-card={id} data-figure-bench="">
      <Box ref={ref} style={{ width: "100%", maxWidth: 640 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }} role="img" aria-label={caption}>
          {yticks.map((v) => (
            <g key={`y${v}`}><line x1={ML} x2={W - MR} y1={Y(v)} y2={Y(v)} stroke={FAINT} strokeWidth={0.4} />
              <text x={ML - 6} y={Y(v) + 3} textAnchor="end" fontSize={11} fill={INK}>{g3(v)}</text></g>
          ))}
          {xticks.map((v) => (
            <g key={`x${v}`}><line x1={X(v)} x2={X(v)} y1={MT} y2={H - MB} stroke={FAINT} strokeWidth={0.4} />
              <text x={X(v)} y={H - MB + 14} textAnchor="middle" fontSize={11} fill={INK}>{g3(v)}</text></g>
          ))}
          <rect x={ML} y={MT} width={W - ML - MR} height={H - MT - MB} fill="none" stroke={INK} strokeWidth={0.8} />
          <text x={(ML + W - MR) / 2} y={H - 6} textAnchor="middle" fontSize={11} fill={INK}>{xLabel}</text>
          <text x={12} y={(MT + H - MB) / 2} fontSize={11} fill={INK} textAnchor="middle" transform={`rotate(-90 12 ${(MT + H - MB) / 2})`}>{yLabel}</text>
          {dome.map((d, i) => <path key={`dome${i}`} d={path(d)} fill="none" stroke={FAINT} strokeWidth={1.6} data-dome={i === 0 ? "liquid" : "vapour"} />)}
          {segs.map((s, i) => (
            <path key={i} d={path(s.pts)} fill="none" stroke={s.color ?? ACCENT} strokeWidth={s.width ?? 2} strokeDasharray={s.dashed ? "6 4" : undefined} data-cycle-segment={i} />
          ))}
          {marks.map((m) => (
            <g key={m.n} data-state-mark={m.n}>
              <circle cx={X(m.x)} cy={Y(m.y)} r={4} fill={WARM} />
              <text x={X(m.x) + 7} y={Y(m.y) - 6} fontSize={11} fontWeight={700} fill={INK}>{m.n}</text>
            </g>
          ))}
        </svg>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">{caption}</Text>
    </Box>
  );
}

/** ENGINE rows: every saturation row of the properties run, the dome rows and the ones at the cycle's and the knob
 *  temperatures, by temperature; two open branches (liquid and vapour), ending at the highest temperature computed. */
export function domeRows(dome: RunResult | null): { T: number; psat: number; hL: number; hV: number; sL: number; sV: number }[] {
  const extra = [EVAP_ROW, COND_ROW, "Gao2023_evapMin.csv", "Gao2023_evapMax.csv", "Gao2023_condMin.csv", "Gao2023_condMax.csv"]
    .map((f) => saturationFull(dome, f))
    .flatMap((r) => (r.T !== null && r.psat !== null && r.hL !== null && r.hV !== null && r.sL !== null && r.sV !== null
      ? [{ T: r.T, psat: r.psat, hL: r.hL, hV: r.hV, sL: r.sL, sV: r.sV }] : []));
  const all = [...domePoints(dome), ...extra].sort((a, b) => a.T - b.T);
  return all.filter((p, i) => i === 0 || p.T - all[i - 1]!.T > 0.01);
}
function domeBranches(dome: RunResult | null, xl: (p: ReturnType<typeof domeRows>[number]) => number, xv: (p: ReturnType<typeof domeRows>[number]) => number,
  y: (p: ReturnType<typeof domeRows>[number]) => number): [number, number][][] {
  const d = domeRows(dome);
  return d.length > 1 ? [d.map((p) => [xl(p), y(p)] as [number, number]), d.map((p) => [xv(p), y(p)] as [number, number])] : [];
}

export function TsDiagram({ run, dome }: { run: RunResult | null; dome: RunResult | null }): JSX.Element {
  const st = statesSpecific(run), ev = saturationFull(dome, EVAP_ROW), co = saturationFull(dome, COND_ROW);
  const n = (i: number): [number, number] => [st[i]!.s ?? NaN, st[i]!.T ?? NaN];
  const evV: [number, number] = [ev.sV ?? NaN, ev.T ?? NaN], coV: [number, number] = [co.sV ?? NaN, co.T ?? NaN], coL: [number, number] = [co.sL ?? NaN, co.T ?? NaN];
  const segs: Seg[] = [
    { pts: [n(0), n(1)], dashed: true, color: INK, width: 1.4 },
    { pts: [n(1), evV, n(2)] },
    { pts: [n(2), n(3)], dashed: true, color: INK, width: 1.4 },
    { pts: [n(3), coV, coL, n(0)], color: WARM },
  ];
  const pts = [n(0), n(1), n(2), n(3), evV, coV, coL];
  return (
    <Plot id="ts-diagram" xs={pts.map((p) => p[0])} ys={pts.map((p) => p[1])} xLabel="specific entropy / (kJ/(kg K))" yLabel="temperature / K"
      dome={domeBranches(dome, (p) => p.sL, (p) => p.sV, (p) => p.T)} segs={segs}
      marks={[0, 1, 2, 3].map((i) => ({ x: n(i)[0], y: n(i)[1], n: i + 1 }))}
      caption="The cycle on the T-s diagram, drawn counter-clockwise over the saturation dome of ammonia (grey: liquid and vapour branches up to the highest temperature computed; the critical point lies above).  Blue: the evaporator; red: the condenser; dashed: the compressor and the valve, straight segments between states the engine printed." />
  );
}

export function PhDiagram({ run, dome }: { run: RunResult | null; dome: RunResult | null }): JSX.Element {
  const st = statesSpecific(run), ev = saturationFull(dome, EVAP_ROW), co = saturationFull(dome, COND_ROW);
  const n = (i: number): [number, number] => [st[i]!.h ?? NaN, (st[i]!.P ?? NaN) / 1e5];
  const evV: [number, number] = [ev.hV ?? NaN, (ev.psat ?? NaN) / 1e5], coV: [number, number] = [co.hV ?? NaN, (co.psat ?? NaN) / 1e5], coL: [number, number] = [co.hL ?? NaN, (co.psat ?? NaN) / 1e5];
  const segs: Seg[] = [
    { pts: [n(0), n(1)], color: INK, width: 1.6 },
    { pts: [n(1), evV, n(2)] },
    { pts: [n(2), n(3)], color: INK, width: 1.6 },
    { pts: [n(3), coV, coL, n(0)], color: WARM },
  ];
  const pts = [n(0), n(1), n(2), n(3), evV, coV, coL];
  return (
    <Plot id="ph-diagram" logY xs={pts.map((p) => p[0])} ys={pts.map((p) => p[1])} xLabel="specific enthalpy / (kJ/kg)" yLabel="pressure / bar (log)"
      dome={domeBranches(dome, (p) => p.hL, (p) => p.hV, (p) => p.psat / 1e5)} segs={segs}
      marks={[0, 1, 2, 3].map((i) => ({ x: n(i)[0], y: n(i)[1], n: i + 1 }))}
      caption="The cycle on the log P-h diagram.  The exchangers are the horizontal lines (blue: evaporator, red: condenser), the valve is the vertical line, the compressor the slanted one; the horizontal lengths are the heat picked up, the work and the heat delivered per kilogram.  The grey saturation branches stop at the highest temperature computed; the critical point lies above." />
  );
}

// ---- the exergy bar ------------------------------------------------------------------------

/** PAGE: a part of the work smaller than this share of it is zero to the balance and is left out. */
export const ZERO_PART = 1e-4;
/** PAGE: the parts of the work, in the order drawn: the two products, then the four devices. */
export function exergyParts(run: RunResult | null): { work: number | null; parts: { id: string; label: string; v: number | null; fill: string }[] } {
  const l = exergyLedger(run);
  return { work: l.work, parts: [
    { id: "cold", label: "cold delivered", v: l.cold, fill: ACCENT },
    { id: "rejected", label: "heat rejected", v: l.rejected, fill: WARM },
    { id: "valve", label: "destroyed in valve", v: l.valve, fill: FAINT },
    { id: "evaporator", label: "destroyed in evaporator", v: l.evaporator, fill: FAINT },
    { id: "compressor", label: "destroyed in compressor", v: l.compressor, fill: FAINT },
    { id: "condenser", label: "destroyed in condenser", v: l.condenser, fill: FAINT },
  ] };
}

export function ExergyBar({ run }: { run: RunResult | null }): JSX.Element {
  const { work, parts } = exergyParts(run);
  const ok = work !== null && work > 0 && parts.every((p) => p.v !== null);
  const [ref, W] = useMeasuredWidth(640);
  const shown = ok ? parts.filter((p) => Math.abs(p.v!) > ZERO_PART * work) : [];
  const zero = ok ? parts.filter((p) => Math.abs(p.v!) <= ZERO_PART * work) : [];
  const ML = 150, MR = 56, RH = 22, H = 28 + shown.length * RH;
  const wOf = (v: number): number => ((W - ML - MR) * Math.max(v, 0)) / (work ?? 1);
  let start = 0;
  return (
    <Box px="sm" py={8} style={CARD} data-card="exergy-bar" data-figure-bench="">
      <Box ref={ref} style={{ width: "100%", maxWidth: 640 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }} role="img"
          aria-label="The work paid for, split into the exergy of the cold, the exergy of the heat rejected and the exergy destroyed in each device">
          <text x={0} y={14} fontSize={12} fill={INK}>work paid for = {g4(work)} kW, split by where it ends</text>
          {shown.map((p, i) => {
            const x = ML + wOf(start), w = wOf(p.v!);
            start += Math.max(p.v!, 0);
            const y = 24 + i * RH;
            return (
              <g key={p.id} data-exergy-part={p.id}>
                <text x={ML - 6} y={y + 13} textAnchor="end" fontSize={11} fill={INK}>{p.label}</text>
                <rect x={x} y={y} width={w} height={16} fill={p.fill} fillOpacity={p.fill === FAINT ? 0.55 : 0.85} stroke={INK} strokeWidth={0.6} />
                <text x={x + w + 4} y={y + 13} fontSize={11} fill={INK}>{p.v!.toFixed(1)} kW</text>
              </g>
            );
          })}
        </svg>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Each bar starts where the one above ends, so they add to the work: blue, the exergy of the cold delivered; red, the
        exergy of the heat given to the hot place; grey, the exergy destroyed in each device.{zero.length > 0 ? ` Zero to the balance and not drawn: ${zero.map((p) => p.label.replace("destroyed in ", "the ")).join(", ")}.` : ""}
      </Text>
    </Box>
  );
}
