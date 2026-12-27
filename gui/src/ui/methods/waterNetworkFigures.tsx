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
  waterNetworkFigures -- the figures of the chapter `water-network`: the
  limiting composite curve with the fresh-water supply lines, the network, the
  network with a cleaning step, and the fresh water against the fraction that
  step removes.  Every number is a row of waterTarget.json or
  waterRegeneration.json or the page's arithmetic on them
  (waterNetworkFacts.ts); this file only places them.
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

import { LineChart, useMeasuredWidth } from "./recordedCharts.js";
import { COST, HAND, REGEN, REMOVALS, TARGET, freshByHand, g6, gs, leastRemoval, limitingComposite, pinchInterval, reuseFlows, supplyPpm } from "./waterNetworkFacts.js";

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

/** The network with the cleaning step, drawn from the flows of the recorded run. */
export function RegenerationFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(640);
  const f = REGEN.flows;
  const H = 316, bh = 30, bw = Math.min(70, W * 0.11), cw = Math.max(62, bw);
  const freshW = 40, outX = W - 42;
  const ax = freshW + Math.max(46, (W - 330) * 0.3), cx = ax + bw + Math.max(44, W * 0.12), mid = cx + cw / 2, bx = mid - bw / 2;
  const yA = 46, yB = 146, yC = 246, jx = bx + bw + Math.max(12, (outX - bx - bw) * 0.3), yMid = yC - bh / 2 - 13;
  const t = { fontSize: 11, fill: "currentColor" } as const;
  const path = (d: string, id: string): JSX.Element => <path data-edge={id} d={d} fill="none" stroke="currentColor" strokeWidth={1.3} markerEnd="url(#wr-arrow)" />;
  const box = (x: number, y: number, w: number, name: string, colour = "currentColor"): JSX.Element => (
    <g data-operation={name}><rect x={x} y={y - bh / 2} width={w} height={bh} rx={4} fill="none" stroke={colour} strokeWidth={1.3} />
      <text x={x + w / 2} y={y + 4} textAnchor="middle" {...t} fontWeight={700}>{name}</text></g>
  );
  const load = (x: number, y: number, id: string): JSX.Element => {
    const v = HAND.load[id.slice(1) as "A" | "B" | "C"];
    return (
      <g data-load={id}>{path(`M${x + bw / 2},${y + bh / 2 + 20} L${x + bw / 2},${y + bh / 2 + 2}`, id)}
        <text x={x + bw / 2} y={y + bh / 2 + 32} textAnchor="middle" {...t}>load {g6(v)}</text></g>
    );
  };
  const flow = (x: number, y: number, id: string, anchor: "start" | "middle" | "end" = "middle"): JSX.Element => (
    <text x={x} y={y} textAnchor={anchor} {...t} data-flow={id} data-value={f[id]}>{g6(f[id]!)}</text>
  );
  const side = (x: number, w: number, y0: number, y1: number, name: string, colour: string): JSX.Element => (
    <g><rect x={x} y={y0 - bh / 2} width={w} height={y1 - y0 + bh} rx={4} fill="none" stroke={colour} strokeWidth={1.3} />
      <text x={x + w / 2} y={(y0 + y1) / 2} textAnchor="middle" {...t} transform={`rotate(-90 ${x + w / 2} ${(y0 + y1) / 2})`}>{name}</text></g>
  );
  const label = "Water network with a cleaning step: fresh water to A, B and C; the water of A is cleaned and goes to B; part of the water of B goes to C; flows in kmol/h";
  return (
    <Box ref={ref} data-figure="water-regeneration" style={{ width: "100%", maxWidth: 640 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }} role="img" aria-label={label}>
        <title>{label}</title>
        <defs><marker id="wr-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L8,4 L0,8 z" fill="currentColor" /></marker></defs>
        <text x={4} y={14} {...t}>flows in kmol/h</text>
        {side(4, freshW - 6, yA, yC, "fresh water", "var(--mantine-color-blue-6)")}
        {path(`M${freshW - 2},${yA} L${ax - 2},${yA}`, "WA")}{flow((freshW + ax) / 2, yA - 5, "WA")}
        {path(`M${freshW - 2},${yB} L${bx - 2},${yB}`, "WB")}{flow((freshW + ax) / 2, yB - 5, "WB")}
        {path(`M${freshW - 2},${yC} L${bx - 2},${yC}`, "WC")}{flow((freshW + ax) / 2, yC - 5, "WC")}
        {box(ax, yA, bw, "A")}{box(cx, yA, cw, "cleaning", "var(--mantine-color-green-6)")}{box(bx, yB, bw, "B")}{box(bx, yC, bw, "C")}
        {path(`M${ax + bw},${yA} L${cx - 2},${yA}`, "aR")}{flow((ax + bw + cx) / 2, yA - 5, "aR")}
        {path(`M${mid},${yA + bh / 2} L${mid},${yB - bh / 2 - 2}`, "tR")}{flow(mid + 5, (yA + yB) / 2 + 4, "tR", "start")}
        {path(`M${cx + cw},${yA} L${cx + cw + 22},${yA}`, "removed")}
        <text x={cx + cw + 26} y={yA - 2} {...t}>phenol out</text>{flow(cx + cw + 26, yA + 11, "removed", "start")}
        {load(ax, yA, "LA")}{load(bx, yB, "LB")}{load(bx, yC, "LC")}
        <path d={`M${bx + bw},${yB} L${jx},${yB}`} fill="none" stroke="currentColor" strokeWidth={1.3} />
        <circle cx={jx} cy={yB} r={2.5} fill="currentColor" />
        {path(`M${jx},${yB} L${jx},${yMid} L${mid},${yMid} L${mid},${yC - bh / 2 - 2}`, "bC")}{flow(jx + 5, (yB + yMid) / 2 + 8, "bC", "start")}
        {path(`M${jx},${yB} L${outX - 2},${yB}`, "dB")}{flow((jx + outX) / 2, yB - 5, "dB")}
        {path(`M${bx + bw},${yC} L${outX - 2},${yC}`, "oC")}{flow((jx + outX) / 2, yC - 5, "oC")}
        {side(outX, 38, yB, yC, "discharge", "var(--mantine-color-orange-6)")}
      </svg>
      <Box data-figure-caption="" style={{ margin: "4px 0 0", fontSize: 12, color: "var(--mantine-color-dimmed)" }}>
        All the used water of A is cleaned and goes to B. A third of the water of B feeds C. What the cleaning takes out leaves in a stream of its own.
      </Box>
    </Box>
  );
}

/** Fresh water against the fraction removed: the runs as points, the hand arithmetic as the line. */
export function RemovalFigure(): JSX.Element {
  const r0 = leastRemoval(COST);
  return (
    <LineChart id="water-removal" height={260}
      ariaLabel={`Fresh water against the fraction of phenol that the cleaning step removes: ${g6(TARGET.targetFresh)} kmol/h until ${gs(r0 * 100)} %, then falling to ${g6(freshByHand(1))} kmol/h at 100 %`}
      xLabel="phenol removed by the cleaning step, %" yLabel="fresh water, kmol/h"
      x={[0, 104]} y={[20, 40]}
      lines={[
        { id: "idle", pts: [[0, TARGET.targetFresh], [r0 * 100, TARGET.targetFresh]], colour: 1 },
        { id: "step", pts: [[r0 * 100, TARGET.targetFresh], [r0 * 100, freshByHand(r0)]], colour: 1, dash: "2 3" },
        { id: "used", pts: [[r0 * 100, freshByHand(r0)], [100, freshByHand(1)]], colour: 1 },
      ]}
      marks={REMOVALS.map((r) => ({ id: `r${r.removal}`, x: r.removal * 100, y: r.fresh, label: g6(r.fresh), colour: 0 }))}
      legend={[{ label: "Choupo", colour: 0, marker: "circle" }, { label: "by hand", colour: 1 }]}
      caption={`Below ${gs(r0 * 100)} % the step costs more than the water it spares, and the best network does not use it. Above it, all the water of A is cleaned.`} />
  );
}
