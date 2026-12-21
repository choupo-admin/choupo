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

/*---------------------------------------------------------------------------*\
  henNetworkFigures -- the grid diagram of the two networks of the chapter
  `heat-exchanger-network`.  The layout is read from the streams each unit
  carries and the temperatures of the rows; every number drawn is a row of
  henNetworkTable.json or the page's arithmetic on it (henNetworkFacts.ts).
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

import { useMeasuredWidth } from "./recordedCharts.js";
import { T_TOL, celsius, crossingHeat, g4, processStreams, region, type NetworkCase } from "./henNetworkFacts.js";

/** A duty on the diagram, to 0.1 kW: the runs close to 0.01 kW, so 59.99 is read as 60. */
const kw = (v: number): string => String(Number(v.toFixed(1)));

export type Row = "H1" | "H2" | "H2a" | "H2b" | "C1" | "C2";
/** `page`: the row a stream name sits on: its stream, and the branch of a split. */
export const rowOfStream = (name: string): Row => {
  const s = name.slice(0, 2).toUpperCase();
  const branch = /^h2(a|b)/i.exec(name)?.[1]?.toLowerCase();
  return (branch ? `${s}${branch}` : s) as Row;
};
export const streamOfRow = (r: Row): "H1" | "H2" | "C1" | "C2" => r.slice(0, 2) as "H1" | "H2" | "C1" | "C2";

export interface GridUnit {
  name: string; kind: "exchanger" | "heater" | "cooler"; duty: number; across: boolean;
  hot?: { row: Row; above: boolean; key: number }; cold?: { row: Row; above: boolean; key: number };
}

/** `page`: each unit with the rows it sits on and the side of the pinch of each of its ends. */
export function gridUnits(c: NetworkCase): GridUnit[] {
  const p = c.pinch;
  const ex: GridUnit[] = c.exchangers.map((x) => ({
    name: x.name, kind: "exchanger", duty: x.Q_kW, across: region(x, p) === "across",
    hot: { row: rowOfStream(x.in[0]!), above: x.T_hot_out >= p.T_pinch_hot_K - T_TOL, key: x.T_hot_in },
    cold: { row: rowOfStream(x.in[1]!), above: x.T_cold_in >= p.T_pinch_cold_K - T_TOL, key: x.T_cold_out },
  }));
  const ut: GridUnit[] = c.utilities.map((u) => u.Q_kW > 0
    ? { name: u.name, kind: "heater" as const, duty: u.Q_kW, across: false, cold: { row: rowOfStream(u.in[0]!), above: u.T_in >= p.T_pinch_cold_K - T_TOL, key: u.T_out } }
    : { name: u.name, kind: "cooler" as const, duty: -u.Q_kW, across: false, hot: { row: rowOfStream(u.in[0]!), above: u.T_out >= p.T_pinch_hot_K - T_TOL, key: u.T_in } });
  return [...ex, ...ut];
}

/** `page`: the columns of the diagram, hottest on the left, one per unit end on each side of the pinch.  An exchanger with
 *  both ends on the same side takes one column; one across the pinch takes one on each side.  Along every row the columns
 *  run from the hot temperature to the cold one. */
export function gridColumns(c: NetworkCase): { above: string[]; below: string[] } {
  const units = gridUnits(c);
  const nodes = new Map<string, { above: boolean; ends: { row: Row; key: number }[] }>();
  for (const u of units) {
    for (const [side, e] of [["hot", u.hot], ["cold", u.cold]] as const) {
      if (!e) continue;
      const id = u.across ? `${u.name}:${side}` : u.name;
      const n = nodes.get(id) ?? { above: e.above, ends: [] };
      n.ends.push({ row: e.row, key: e.key });
      nodes.set(id, n);
    }
  }
  const order = (above: boolean): string[] => {
    const ids = [...nodes].filter(([, n]) => n.above === above).map(([id]) => id);
    const before = (a: string, b: string): boolean => nodes.get(a)!.ends.some((x) => nodes.get(b)!.ends.some((y) => x.row === y.row && x.key > y.key));
    const out: string[] = [], left = new Set(ids);
    while (left.size) {
      const free = [...left].filter((a) => ![...left].some((b) => b !== a && before(b, a)));
      const hottest = (a: string): number => Math.max(...nodes.get(a)!.ends.map((e) => e.key));
      const next = (free.length ? free : [...left]).sort((a, b) => hottest(b) - hottest(a) || a.localeCompare(b))[0]!;
      out.push(next); left.delete(next);
    }
    return out;
  };
  return { above: order(true), below: order(false) };
}

/** `page`: the total duty of the units on each process stream, kW. */
export function streamTotals(c: NetworkCase): Record<string, number> {
  const out: Record<string, number> = {};
  for (const u of gridUnits(c)) for (const e of [u.hot, u.cold]) if (e) out[streamOfRow(e.row)] = (out[streamOfRow(e.row)] ?? 0) + u.duty;
  return out;
}

const HOT = "var(--mantine-color-red-6)", COLD = "var(--mantine-color-blue-6)", CROSS = "var(--mantine-color-grape-6)";

export function GridDiagram({ c, id }: { c: NetworkCase; id: string }): JSX.Element {
  const [ref, W] = useMeasuredWidth(640);
  const units = gridUnits(c), cols = gridColumns(c), streams = processStreams(c), p = c.pinch;
  const split = units.some((u) => u.hot?.row === "H2a" || u.hot?.row === "H2b");
  const y: Record<Row, number> = { H1: 52, H2: 104, H2a: 90, H2b: 122, C1: 176, C2: 224 };
  const H = 262, L = 46, R = 46, gap = 18;
  const n = cols.above.length + cols.below.length, step = (W - L - R - gap) / n;
  const xOf = (node: string): number => {
    const i = cols.above.indexOf(node);
    return i >= 0 ? L + step * (i + 0.5) : L + step * cols.above.length + gap + step * (cols.below.indexOf(node) + 0.5);
  };
  const xPinch = L + step * cols.above.length + gap / 2;
  const nodeX = (u: GridUnit, side: "hot" | "cold"): number => xOf(u.across ? `${u.name}:${side}` : u.name);
  const splitFrom = xPinch + 3;
  const h2Xs = units.filter((u) => u.hot && (u.hot.row === "H2a" || u.hot.row === "H2b")).map((u) => nodeX(u, "hot"));
  const mixAt = h2Xs.length ? Math.min(W - R - 4, Math.max(...h2Xs) + step / 2) : splitFrom;
  const t = { fontSize: 11, fill: "currentColor" } as const;
  const circle = (x: number, row: Row, col: string, letter: string | null, key: string): JSX.Element => (
    <g key={key} data-end={key}>
      <circle cx={x} cy={y[row]} r={letter ? 8 : 6} fill="var(--mantine-color-body)" stroke={col} strokeWidth={1.5} />
      {letter && <text x={x} y={y[row] + 4} textAnchor="middle" {...t} fontWeight={700}>{letter}</text>}
    </g>
  );
  // a utility's duty sits above its circle, an exchanger's below, so neighbours on one row do not run together
  const duty = (x: number, row: Row, u: GridUnit): JSX.Element => (
    <text x={x} y={y[row] + (row === "H2a" || u.kind !== "exchanger" ? -12 : 20)} textAnchor="middle" {...t} data-duty={u.name} data-value={u.duty}>{kw(u.duty)}</text>
  );
  const label = `Grid diagram of the network of ${c.id}: hot streams run left to right, cold streams right to left, the pinch at ${celsius(p.T_pinch_hot_K)} over ${celsius(p.T_pinch_cold_K)} degrees Celsius; duties in kW`;
  const across = units.filter((u) => u.across);
  return (
    <Box ref={ref} data-figure={id} style={{ width: "100%", maxWidth: 640 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }} role="img" aria-label={label}>
        <title>{label}</title>
        <defs><marker id={`${id}-arrow`} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L8,4 L0,8 z" fill="currentColor" /></marker></defs>
        <text x={4} y={12} {...t}>°C; duties in kW</text>
        <line x1={xPinch} x2={xPinch} y1={22} y2={H - 14} stroke="currentColor" strokeWidth={1.2} strokeDasharray="5 4" data-pinch-line="" />
        <text x={xPinch} y={H - 2} textAnchor="middle" {...t}>pinch {celsius(p.T_pinch_hot_K)} / {celsius(p.T_pinch_cold_K)}</text>
        <text x={xPinch - 6} y={26} textAnchor="end" {...t}>above</text><text x={xPinch + 6} y={26} {...t}>below</text>
        {streams.map((s) => {
          const row = s.id as Row, hot = s.kind === "hot", col = hot ? HOT : COLD;
          const d = hot ? `M${L},${y[row]} L${W - R},${y[row]}` : `M${W - R},${y[row]} L${L},${y[row]}`;
          const isSplit = split && s.id === "H2";
          return (
            <g key={s.id} data-stream={s.id}>
              {isSplit ? (<>
                <path d={`M${L},${y.H2} L${splitFrom},${y.H2} L${splitFrom + 8},${y.H2a} L${mixAt - 8},${y.H2a} L${mixAt},${y.H2} L${W - R},${y.H2}`} fill="none" stroke={col} strokeWidth={1.4} markerEnd={`url(#${id}-arrow)`} />
                <path d={`M${splitFrom},${y.H2} L${splitFrom + 8},${y.H2b} L${mixAt - 8},${y.H2b} L${mixAt},${y.H2}`} fill="none" stroke={col} strokeWidth={1.4} data-branch="" />
              </>) : <path d={d} fill="none" stroke={col} strokeWidth={1.4} markerEnd={`url(#${id}-arrow)`} />}
              <text x={L - 4} y={y[row] + 4} textAnchor="end" {...t}>{celsius(hot ? s.supply : s.target)}</text>
              <text x={W - R + 4} y={y[row] + 4} {...t}>{celsius(hot ? s.target : s.supply)}</text>
              <text x={L - 4} y={y[row] - 8} textAnchor="end" {...t} fontWeight={700} fill={col}>{s.id}</text>
            </g>
          );
        })}
        {units.map((u) => {
          if (u.kind === "exchanger") {
            const xh = nodeX(u, "hot"), xc = nodeX(u, "cold"), h = u.hot!.row, k = u.cold!.row;
            return (
              <g key={u.name} data-unit={u.name} data-across={u.across ? "yes" : "no"}>
                <line x1={xh} y1={y[h]} x2={xc} y2={y[k]} stroke={u.across ? CROSS : "currentColor"} strokeWidth={u.across ? 2.6 : 1.2} strokeDasharray={u.across ? "6 3" : undefined} />
                {circle(xh, h, u.across ? CROSS : "currentColor", null, `${u.name}-hot`)}
                {circle(xc, k, u.across ? CROSS : "currentColor", null, `${u.name}-cold`)}
                {u.across
                  ? <text x={(xh + xc) / 2} y={(y[h] + y[k]) / 2} textAnchor="middle" {...t} fontWeight={700} fill={CROSS} stroke="var(--mantine-color-body)" strokeWidth={4} paintOrder="stroke" data-duty={u.name} data-value={u.duty}>{kw(u.duty)} across</text>
                  : duty(xc, k, u)}
              </g>
            );
          }
          const e = (u.hot ?? u.cold)!, x = xOf(u.name);
          return (
            <g key={u.name} data-unit={u.name}>
              {circle(x, e.row, u.kind === "heater" ? HOT : COLD, u.kind === "heater" ? "H" : "C", u.name)}
              {duty(x, e.row, u)}
            </g>
          );
        })}
      </svg>
      <Box data-figure-caption="" style={{ margin: "4px 0 0", fontSize: 12, color: "var(--mantine-color-dimmed)" }}>
        {across.length
          ? `The dashed, slanted match takes heat from above the pinch to below it: ${g4(crossingHeat(c))} kW crosses, and both utilities grow by it.`
          : "Each circle pair is one exchanger; H heats and C cools with a utility.  No match joins the two sides of the pinch."}
      </Box>
    </Box>
  );
}
