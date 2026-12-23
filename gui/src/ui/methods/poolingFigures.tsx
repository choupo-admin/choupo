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
  poolingFigures -- the two figures of the chapter `global-optimisation`: profit
  against pool quality (the recorded runs and the relaxation's bounds) and the
  McCormick envelope of w = q u along the diagonal of its box.  Every number is
  a row of poolingRuns.json / poolingRelaxation.json or the page's arithmetic on
  them (globalOptimisationFacts.ts).
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

import { LineChart, type Line } from "./recordedCharts.js";
import { boxOfRow, convergedStarts, envelopeAt, envelopeRows, g4, g6, nodeBound, nodes, poolQuality, rootNode, type Box as QBox } from "./globalOptimisationFacts.js";

/** `page`: the bounds as steps over their intervals of pool quality (per cent): the root, then its two halves. */
export function boundSteps(): { id: string; from: number; to: number; bound: number }[] {
  const root = rootNode();
  const kids = (root.children as number[]).map((i) => nodes()[i]!);
  return [root, ...kids].map((n) => ({ id: `node${n.id}`, from: n.qLo * 100, to: n.qHi * 100, bound: nodeBound(n) }));
}

export function ProfitFigure(): JSX.Element {
  const [root, left, right] = boundSteps();
  const runs = convergedStarts();
  const step = (s: { id: string; from: number; to: number; bound: number }, colour: number, dash?: string): Line =>
    ({ id: s.id, pts: [[s.from, s.bound], [s.to, s.bound]], colour, ...(dash ? { dash } : {}), width: 1.5 });
  return (
    <LineChart id="pooling-profit" height={260}
      ariaLabel={`Profit against pool quality: the two recorded optima, ${g6(runs[0]!.objective)} at ${g4(poolQuality(runs[0]!) * 100)} % and ${g6(runs[1]!.objective)} at ${g4(poolQuality(runs[1]!) * 100)} %, under the bound over the whole range and the two bounds after the split`}
      xLabel="pool quality, % toluene" yLabel="profit, money per hour" x={[root!.from - 0.15, root!.to + 0.15]} y={[0, Math.ceil(root!.bound / 50) * 50 + 40]}
      xTicks={[root!.from, left!.to, root!.to]}
      lines={[step(root!, 1, "7 4"), step(left!, 2), step(right!, 2), { id: "split", pts: [[left!.to, right!.bound], [left!.to, left!.bound]], colour: 2, dash: "2 3" }]}
      marks={runs.map((r, i) => ({ id: r.id, x: poolQuality(r) * 100, y: r.objective, colour: 0, marker: "circle" as const, label: `${i === 0 ? "first" : "second"} start ${g6(r.objective)}` }))}
      legend={[
        { label: "recorded optima (engine)", colour: 0, marker: "circle" },
        { label: `bound over the whole range, ${g6(root!.bound)}`, colour: 1, dash: "7 4" },
        { label: `bounds after the split, ${g6(left!.bound)} and ${g6(right!.bound)}`, colour: 2 },
      ]}
      caption="Only the two optima are recorded runs, so no profit curve joins them.  The split lowers the bound until it sits on the better run: no blend of either half can beat it." />
  );
}

export interface DiagonalPoint { t: number; q: number; u: number; lower: number; product: number; upper: number }
/** `page`: the envelope along the diagonal of a box, q and u both running from their lower to their upper value. */
export function diagonal(b: QBox, n = 40): DiagonalPoint[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, q = b.qLo + (b.qHi - b.qLo) * t, u = b.uLo + (b.uHi - b.uLo) * t;
    const e = envelopeAt(b, q, u);
    return { t, q, u, lower: e.lower, product: q * u, upper: e.upper };
  });
}

export function McCormickFigure(): JSX.Element {
  const rows = envelopeRows().slice(0, 2);
  const boxes = rows.map(boxOfRow);
  const yMax = Math.ceil(rows[0]!.upper * 2 * 1.05);
  return (
    <Box data-figure="envelope">
      {boxes.map((b, i) => {
        const d = diagonal(b), mid = d[d.length / 2 | 0]!;
        const line = (id: string, f: (p: DiagonalPoint) => number, colour: number, dash?: string): Line => ({ id, pts: d.map((p) => [p.t, f(p)] as [number, number]), colour, ...(dash ? { dash } : {}), width: 1.5 });
        const range = `q from ${g4(b.qLo * 100)} to ${g4(b.qHi * 100)} %`;
        return (
          <Box key={i} mt={i ? "sm" : 0}>
            <Box style={{ margin: "0 0 2px", fontSize: 12, fontWeight: 600 }}>{i === 0 ? "The whole box: " : "The box halved: "}{range}</Box>
            <LineChart id={`envelope-${i}`} height={220}
              ariaLabel={`The product q u between its McCormick lower and upper bounds along the diagonal of the box with ${range}`}
              xLabel="along the diagonal: q and u both from lowest to highest" yLabel="w = q u, kmol/h" x={[0, 1]} y={[0, yMax]} xTicks={[0, 0.5, 1]}
              lines={[line("upper", (p) => p.upper, 1, "7 4"), line("product", (p) => p.product, 0), line("lower", (p) => p.lower, 2, "2 3")]}
              marks={[{ id: "u", x: 0.5, y: mid.upper, colour: 1 }, { id: "p", x: 0.5, y: mid.product, colour: 0 }, { id: "l", x: 0.5, y: mid.lower, colour: 2 }]}
              legend={[{ label: "upper bound", colour: 1, dash: "7 4" }, { label: "true product w = q u", colour: 0 }, { label: "lower bound", colour: 2, dash: "2 3" }]}
              caption={`At the centre: upper bound ${g4(mid.upper)}, product ${g4(mid.product)}, lower bound ${g4(mid.lower)}.  ${i === 0 ? "The relaxation may take any w between the two bounds." : "Half the range of q halves the gap between the bounds."}`} />
          </Box>
        );
      })}
    </Box>
  );
}
