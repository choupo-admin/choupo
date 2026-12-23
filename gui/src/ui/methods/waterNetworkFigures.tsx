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
  waterNetworkFigures -- the two figures of the chapter `water-network`: the
  limiting composite curve with the fresh-water supply lines, and the network
  drawn.  Every number is a row of waterTarget.json or the page's arithmetic on
  it (waterNetworkFacts.ts); this file only places them.
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

import { LineChart, useMeasuredWidth } from "./recordedCharts.js";
import { TARGET, g6, limitingComposite, pinchInterval, reuseFlows, supplyPpm } from "./waterNetworkFacts.js";

/** `page`: the figure's coordinates, load in kmol/h on x and concentration in ppm on y. */
export function compositeGeometry(): { curve: [number, number][]; target: [number, number][]; noReuse: [number, number][]; pinch: [number, number] } {
  const curve = limitingComposite(), end = curve[curve.length - 1]![0], p = pinchInterval();
  const line = (f: number): [number, number][] => [[0, 0], [end, supplyPpm(end, f)]];
  return { curve, target: line(TARGET.targetFresh), noReuse: line(TARGET.noReuseFresh), pinch: [p.cumulative, p.hiPpm] };
}

export function CompositeFigure(): JSX.Element {
  const g = compositeGeometry();
  return (
    <LineChart id="water-composite" height={280}
      ariaLabel={`Limiting composite curve: concentration against the contaminant load picked up, with the fresh-water supply line of ${g6(TARGET.targetFresh)} kmol/h touching it at ${g.pinch[1]} ppm`}
      xLabel="contaminant load picked up, kmol/h" yLabel="concentration, ppm"
      x={[0, g.curve[g.curve.length - 1]![0] * 1.04]} y={[0, Math.max(...g.curve.map((p) => p[1])) * 1.05]}
      lines={[
        { id: "curve", pts: g.curve, colour: 0, width: 1.5 },
        { id: "target", pts: g.target, colour: 1, dash: "7 4" },
        { id: "no-reuse", pts: g.noReuse, colour: 2, dash: "2 3" },
      ]}
      marks={[
        { id: "pinch", x: g.pinch[0], y: g.pinch[1], label: `pinch ${g.pinch[1]} ppm`, colour: 3, marker: "diamond" },
        ...g.curve.slice(1).filter((p) => p[0] !== g.pinch[0]).map((p, i) => ({ id: `k${i}`, x: p[0], y: p[1], colour: 0 })),
      ]}
      legend={[
        { label: "limiting composite curve", colour: 0 },
        { label: `fresh water ${g6(TARGET.targetFresh)} kmol/h (least)`, colour: 1, dash: "7 4" },
        { label: `fresh water ${g6(TARGET.noReuseFresh)} kmol/h (no reuse)`, colour: 2, dash: "2 3" },
      ]}
      caption="A supply line must stay under the curve; the steepest one that does touches it at the pinch, and its flow is the least fresh water." />
  );
}

export function NetworkFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(640);
  const f = TARGET.goldenFlows, r = reuseFlows();
  const H = 300, bw = Math.min(70, W * 0.11), bh = 30;
  const freshW = 44, outX = W - 46;
  const ax = Math.max(freshW + 52, W * 0.3), bx = Math.max(ax + bw + 56, W * 0.62);
  const yA = 56, yB = 146, yC = 236, jx = ax + bw + (bx - ax - bw) / 2;
  const t = { fontSize: 11, fill: "currentColor" } as const;
  const path = (d: string, id: string): JSX.Element => <path data-edge={id} d={d} fill="none" stroke="currentColor" strokeWidth={1.3} markerEnd="url(#wn-arrow)" />;
  const box = (x: number, y: number, name: string): JSX.Element => (
    <g data-operation={name}><rect x={x} y={y - bh / 2} width={bw} height={bh} rx={4} fill="none" stroke="currentColor" strokeWidth={1.3} />
      <text x={x + bw / 2} y={y + 4} textAnchor="middle" {...t} fontWeight={700}>{name}</text></g>
  );
  /** the named load stream, entering from below */
  const load = (x: number, y: number, v: number, id: string): JSX.Element => (
    <g data-load={id}>{path(`M${x + bw / 2},${y + bh / 2 + 24} L${x + bw / 2},${y + bh / 2 + 2}`, id)}
      <text x={x + bw / 2} y={y + bh / 2 + 37} textAnchor="middle" {...t}>load {g6(v)}</text></g>
  );
  const flow = (x: number, y: number, v: number, id: string, anchor: "start" | "middle" | "end" = "middle"): JSX.Element => (
    <text x={x} y={y} textAnchor={anchor} {...t} data-flow={id} data-value={v}>{g6(v)}</text>
  );
  const label = `Water network: fresh water to A and B, reuse of the outlet of A in B and C, discharges from B and C; flows in kmol/h`;
  return (
    <Box ref={ref} data-figure="water-diagram" style={{ width: "100%", maxWidth: 640 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }} role="img" aria-label={label}>
        <title>{label}</title>
        <defs><marker id="wn-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L8,4 L0,8 z" fill="currentColor" /></marker></defs>
        <text x={4} y={14} {...t}>flows in kmol/h</text>
        <rect x={4} y={yA - bh / 2} width={freshW - 6} height={yB - yA + bh} rx={4} fill="none" stroke="var(--mantine-color-blue-6)" strokeWidth={1.3} />
        <text x={4 + (freshW - 6) / 2} y={(yA + yB) / 2} textAnchor="middle" {...t} transform={`rotate(-90 ${4 + (freshW - 6) / 2} ${(yA + yB) / 2})`}>fresh water</text>
        {path(`M${freshW - 2},${yA} L${ax - 2},${yA}`, "WA")}{flow((freshW + ax) / 2, yA - 5, f.WA!, "WA")}
        {path(`M${freshW - 2},${yB} L${bx - 2},${yB}`, "WB")}{flow((freshW + ax) / 2, yB - 5, f.WB!, "WB")}
        <path d={`M${ax + bw},${yA} L${jx},${yA}`} fill="none" stroke="currentColor" strokeWidth={1.3} />
        <circle cx={jx} cy={yA} r={2.5} fill="currentColor" />
        {path(`M${jx},${yA} L${bx + bw / 2},${yA} L${bx + bw / 2},${yB - bh / 2 - 2}`, "aB")}{flow(bx + bw / 2 + 5, (yA + yB) / 2 - 8, r.toB, "aB", "start")}
        {path(`M${jx},${yA} L${jx},${yC} L${bx - 2},${yC}`, "aC")}{flow(jx - 5, (yB + yC) / 2, r.toC, "aC", "end")}
        {box(ax, yA, "A")}{box(bx, yB, "B")}{box(bx, yC, "C")}
        {load(ax, yA, f.LA!, "LA")}{load(bx, yB, f.LB!, "LB")}{load(bx, yC, f.LC!, "LC")}
        <rect x={outX} y={yB - bh / 2} width={42} height={yC - yB + bh} rx={4} fill="none" stroke="var(--mantine-color-orange-6)" strokeWidth={1.3} />
        <text x={outX + 21} y={(yB + yC) / 2} textAnchor="middle" {...t} transform={`rotate(-90 ${outX + 21} ${(yB + yC) / 2})`}>discharge</text>
        {path(`M${bx + bw},${yB} L${outX - 2},${yB}`, "oB")}{flow((bx + bw + outX) / 2, yB - 5, f.oB!, "oB")}
        {path(`M${bx + bw},${yC} L${outX - 2},${yC}`, "oC")}{flow((bx + bw + outX) / 2, yC - 5, f.oC!, "oC")}
      </svg>
      <Box data-figure-caption="" style={{ margin: "4px 0 0", fontSize: 12, color: "var(--mantine-color-dimmed)" }}>
        The water that leaves A, still clean enough for the inlets of B and C, is used again: only A and B draw fresh water.
      </Box>
    </Box>
  );
}
