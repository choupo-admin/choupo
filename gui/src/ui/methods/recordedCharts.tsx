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
  recordedCharts -- two small SVG charts for the handbook chapters whose numbers are
  RECORDED engine rows (BACKLOG C666 charts C2, C3, C5; C588 area against log-mean
  difference; C633 A3 minimum difference against area).  The chart computes nothing but
  the position of a point: every x and y it is handed is a row the page already shows in
  its table, and a point whose y is null is drawn as an open marker on the bottom axis
  with the word the caller gives (a run the engine stopped on, a model without parameters),
  never as a value.  Plain SVG, no plotting dependency; colour only names a series (a
  second cue, the marker shape, is always present); no colour carries a verdict.
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const SERIES_COLOURS = ["var(--mantine-color-blue-6)", "var(--mantine-color-orange-6)", "var(--mantine-color-teal-6)", "var(--mantine-color-grape-6)"] as const;
export type Marker = "circle" | "square" | "diamond";

export interface ChartPoint {
  x: number;
  /** null: no value (stopped, without parameters); drawn open on the bottom axis */
  y: number | null;
  /** text beside the marker */
  label?: string;
  /** vertical nudge of the label, px */
  dy?: number;
  /** draw this point open (a different data set, a reference) */
  open?: boolean;
}
export interface ChartSeries { id: string; label: string; marker: Marker; points: readonly ChartPoint[]; line?: boolean }

function shape(m: Marker, cx: number, cy: number, open: boolean, col: string, key: string | number): JSX.Element {
  const common = { fill: open ? "var(--mantine-color-body)" : col, stroke: col, strokeWidth: 1.5 } as const;
  if (m === "square") return <rect key={key} x={cx - 3.5} y={cy - 3.5} width={7} height={7} {...common} />;
  if (m === "diamond") return <polygon key={key} points={`${cx},${cy - 4.5} ${cx + 4.5},${cy} ${cx},${cy + 4.5} ${cx - 4.5},${cy}`} {...common} />;
  return <circle key={key} cx={cx} cy={cy} r={3.5} {...common} />;
}

const fmt = (v: number): string => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2).replace(/\.?0+$/, "") : String(Number(v.toPrecision(2))));

/** Ticks of a linear axis (about n) or the decades of a logarithmic one. */
function ticksOf(lo: number, hi: number, log: boolean, n = 5): number[] {
  if (log) {
    const out: number[] = [];
    for (let d = Math.floor(Math.log10(lo)); d <= Math.ceil(Math.log10(hi)); d++) for (const m of [1, 3]) { const v = m * 10 ** d; if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v); }
    return out;
  }
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

export function PointChart({ series, xLog = false, yLog = false, xLabel, yLabel, ariaLabel, id, gapWord = "no value", refY, xTicks, height = 220 }: {
  series: readonly ChartSeries[]; xLog?: boolean; yLog?: boolean; xLabel: string; yLabel: string; ariaLabel: string; id: string;
  gapWord?: string; refY?: { y: number; label: string }; xTicks?: readonly number[]; height?: number;
}): JSX.Element {
  const W = 560, H = height, ML = 52, MR = 70, MT = 12, MB = 38;
  const pts = series.flatMap((s) => s.points);
  const xs = pts.map((p) => p.x), ys = [...pts.map((p) => p.y).filter((v): v is number => v !== null && Number.isFinite(v)), ...(refY ? [refY.y] : [])];
  const tx = (v: number): number => (xLog ? Math.log10(v) : v), ty = (v: number): number => (yLog ? Math.log10(v) : v);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (xLog) { x0 = 10 ** Math.floor(Math.log10(x0)); x1 = 10 ** Math.ceil(Math.log10(x1)); } else { const p = 0.06 * ((x1 - x0) || 1); x0 -= p; x1 += p; }
  if (yLog) { y0 = 10 ** Math.floor(Math.log10(y0)); y1 = 10 ** Math.ceil(Math.log10(y1)); } else { const p = 0.1 * ((y1 - y0) || 1); y0 = Math.min(y0, 0) === 0 && y0 >= 0 ? 0 : y0 - p; y1 += p; }
  const px = (v: number): number => ML + ((tx(v) - tx(x0)) / (tx(x1) - tx(x0))) * (W - ML - MR);
  const py = (v: number): number => H - MB - ((ty(v) - ty(y0)) / (ty(y1) - ty(y0))) * (H - MB - MT);
  const yt = ticksOf(y0, y1, yLog), xt = xTicks ?? ticksOf(x0, x1, xLog);
  return (
    <Box data-chart={id} style={{ width: "100%", maxWidth: 640 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }} role="img" aria-label={ariaLabel}>
        {yt.map((v) => (<g key={`y${v}`}><line x1={ML} x2={W - MR} y1={py(v)} y2={py(v)} stroke={GRID} strokeDasharray="2 4" /><text x={ML - 5} y={py(v) + 3} textAnchor="end" fontSize={9} fill={INK}>{fmt(v)}</text></g>))}
        {xt.map((v) => (<g key={`x${v}`}><line x1={px(v)} x2={px(v)} y1={H - MB} y2={H - MB + 3} stroke={INK} /><text x={px(v)} y={H - MB + 13} textAnchor="middle" fontSize={9} fill={INK}>{fmt(v)}</text></g>))}
        <line x1={ML} x2={W - MR} y1={H - MB} y2={H - MB} stroke={INK} /><line x1={ML} x2={ML} y1={MT} y2={H - MB} stroke={INK} />
        <text x={(ML + W - MR) / 2} y={H - 4} textAnchor="middle" fontSize={10} fill={INK}>{xLabel}</text>
        <text x={6} y={MT + 2} fontSize={10} fill={INK}>{yLabel}</text>
        {refY && (<g><line x1={ML} x2={W - MR} y1={py(refY.y)} y2={py(refY.y)} stroke={INK} strokeWidth={1.2} /><text x={W - MR + 3} y={py(refY.y) + 3} fontSize={9} fill={INK}>{refY.label}</text></g>)}
        {series.map((s, si) => {
          const col = SERIES_COLOURS[si % SERIES_COLOURS.length]!;
          const real = s.points.filter((p): p is ChartPoint & { y: number } => p.y !== null && Number.isFinite(p.y));
          const d = real.map((p, i) => `${i === 0 ? "M" : "L"}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(" ");
          return (
            <g key={s.id} data-series={s.id}>
              {s.line && real.length > 1 && <path d={d} fill="none" stroke={col} strokeWidth={1.5} />}
              {s.points.map((p, i) => p.y === null || !Number.isFinite(p.y)
                ? (<g key={i} data-gap={`${s.id}-${p.x}`}>{shape(s.marker, px(p.x), H - MB, true, col, "g")}<text x={px(p.x)} y={H - MB - 8} textAnchor="middle" fontSize={9} fill={col}>{gapWord}</text></g>)
                : (<g key={i} data-point={`${s.id}-${p.x}`}>{shape(s.marker, px(p.x), py(p.y), !!p.open, col, "m")}
                    {p.label && <text x={px(p.x) + 7} y={py(p.y) + 3 + (p.dy ?? 0)} fontSize={9} fill={col}>{p.label}</text>}</g>))}
            </g>
          );
        })}
      </svg>
      <Box style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px", fontSize: 11, color: INK }}>
        {series.map((s, si) => (<span key={s.id}><svg width={12} height={10} style={{ verticalAlign: "middle", marginRight: 4 }}>{shape(s.marker, 6, 5, false, SERIES_COLOURS[si % SERIES_COLOURS.length]!, "l")}</svg>{s.label}</span>))}
      </Box>
    </Box>
  );
}

export interface DotRow { id: string; label: string; values: readonly { series: string; value: number | null }[] }

/** One row per state, one marker per model on a shared linear axis, a reference line drawn at `refX`. */
export function DotRows({ rows, seriesLabels, xLabel, ariaLabel, id, refX, absentWord }: {
  rows: readonly DotRow[]; seriesLabels: readonly { id: string; label: string; marker: Marker }[]; xLabel: string; ariaLabel: string; id: string;
  refX: { x: number; label: string }; absentWord: string;
}): JSX.Element {
  const W = 560, ML = 190, MR = 20, MT = 14, MB = 38, RH = 28, H = MT + MB + rows.length * RH;
  const vals = [refX.x, ...rows.flatMap((r) => r.values.map((v) => v.value).filter((v): v is number => v !== null))];
  const pad = 0.05 * (Math.max(...vals) - Math.min(...vals) || 1);
  const x0 = Math.min(...vals) - pad, x1 = Math.max(...vals) + pad;
  const px = (v: number): number => ML + ((v - x0) / (x1 - x0)) * (W - ML - MR);
  const xt = ticksOf(x0, x1, false, 5);
  return (
    <Box data-chart={id} style={{ width: "100%", maxWidth: 640 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }} role="img" aria-label={ariaLabel}>
        {xt.map((v) => (<g key={v}><line x1={px(v)} x2={px(v)} y1={MT} y2={H - MB} stroke={GRID} strokeDasharray="2 4" /><text x={px(v)} y={H - MB + 13} textAnchor="middle" fontSize={9} fill={INK}>{fmt(v)}</text></g>))}
        <line x1={px(refX.x)} x2={px(refX.x)} y1={MT} y2={H - MB} stroke={INK} strokeWidth={1.3} />
        <text x={px(refX.x)} y={MT - 3} textAnchor="middle" fontSize={9} fill={INK}>{refX.label}</text>
        <line x1={ML} x2={W - MR} y1={H - MB} y2={H - MB} stroke={INK} />
        <text x={(ML + W - MR) / 2} y={H - 4} textAnchor="middle" fontSize={10} fill={INK}>{xLabel}</text>
        {rows.map((r, i) => {
          const cy = MT + i * RH + RH / 2;
          return (
            <g key={r.id} data-dot-row={r.id}>
              <text x={ML - 8} y={cy + 3} textAnchor="end" fontSize={10} fill="currentColor">{r.label}</text>
              {r.values.map((v) => {
                const k = seriesLabels.findIndex((s) => s.id === v.series), s = seriesLabels[k]!, col = SERIES_COLOURS[k % SERIES_COLOURS.length]!;
                return v.value === null
                  ? <text key={v.series} x={W - MR} y={cy + 3 + (k - 0.5) * 10} textAnchor="end" fontSize={8} fill={col} data-absent={`${r.id}-${v.series}`}>{s.label}: {absentWord}</text>
                  : <g key={v.series} data-dot={`${r.id}-${v.series}`}>{shape(s.marker, px(v.value), cy, false, col, "d")}</g>;
              })}
            </g>
          );
        })}
      </svg>
      <Box style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px", fontSize: 11, color: INK }}>
        {seriesLabels.map((s, k) => (<span key={s.id}><svg width={12} height={10} style={{ verticalAlign: "middle", marginRight: 4 }}>{shape(s.marker, 6, 5, false, SERIES_COLOURS[k % SERIES_COLOURS.length]!, "l")}</svg>{s.label}</span>))}
      </Box>
    </Box>
  );
}
