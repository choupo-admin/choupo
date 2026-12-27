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
  MeasuredComparison -- ONE VIEW for every case that has measured or published
  values to stand beside its own (C718): predicted against measured, the
  deviation of each point, and the mean deviation of each model and data set.

  case/measuredComparison.ts collects the numbers and says where each comes
  from; this file only draws them.  A props case shows it in its Reports, above
  the table of the engine's own statistics; a flowsheet case in a section of
  its Reports.  A case with nothing to compare does not have it.

  Colour is the model, marker shape is the source, an open marker is a point
  the fit never saw.  A temperature deviates in kelvin and has no per cent
  bands.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Button, Group, Select, SimpleGrid, Stack, Table, Text } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";

import {
  ANCHOR_SOURCE, deviatesInKelvin, deviationOf, pointsCsv, quantitiesOf, quantityKey, wantsLog,
  type MeasuredComparison as Comparison, type MeasuredPoint,
} from "../case/measuredComparison.js";
import { downloadTextFile } from "../case/saveCase.js";
import { Plot, PLOT_COLORS, PLOT_CONFIG, darkLayout } from "./plotting/plotly.js";
import { VIEW_COLOURS } from "./plotting/ViewFigure.js";

/** Lines and marks that are no series: the grey of the axes, which reads on both backgrounds. */
const OTHER = PLOT_COLORS.axis;
const SHAPES = ["circle", "square", "diamond", "triangle-up", "cross", "x"] as const;
const ALL = "all quantities";
/** The bands of the parity drawing, in per cent. */
export const BANDS = [{ pct: 5, dash: "dash" }, { pct: 25, dash: "dot" }] as const;

const short = (v: number, digits = 3): string => {
  const a = Math.abs(v);
  return a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(digits - 1) : String(Number(v.toPrecision(digits)));
};

/** The model's colour by order of appearance, fixed for the whole view: a
 *  filter never repaints it.  Past the sixth, grey, told apart by name. */
export function modelColours(c: Comparison): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of [...c.points.map((p) => p.model), ...c.means.map((q) => q.model)])
    if (!out.has(m)) out.set(m, VIEW_COLOURS[out.size] ?? OTHER);
  return out;
}

function sourceShapes(c: Comparison): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of c.points)
    if (!out.has(p.source))
      out.set(p.source, SHAPES[out.size % SHAPES.length]! + (p.heldOut ? "-open" : ""));
  return out;
}

/** The quantity shown first: the one with most points, unless none has
 *  enough to draw a trend and all of them fit one logarithmic drawing. */
export function firstQuantity(points: readonly MeasuredPoint[]): string {
  const q = quantitiesOf(points);
  return q.length > 1 && q[0]!.n < 5 && fitTogether(points).length > q[0]!.n ? ALL : q[0]?.key ?? "";
}

/** Values of different kinds share one drawing only as a ratio: their
 *  magnitudes on logarithmic axes, each pair of one sign, no temperature. */
export function fitTogether(points: readonly MeasuredPoint[]): MeasuredPoint[] {
  return points.filter((p) => p.measured * p.predicted > 0 && !deviatesInKelvin(p.unit));
}

const GLYPH: Record<string, string> = {
  circle: "M6 1.5a4.5 4.5 0 1 0 .01 0z", square: "M2 2h8v8h-8z", diamond: "M6 1l5 5-5 5-5-5z",
  "triangle-up": "M6 1.5l5 9h-10z", cross: "M4.5 1h3v3.5h3.5v3h-3.5v3.5h-3v-3.5h-3.5v-3h3.5z",
  x: "M1.5 3.5l2-2 2.5 2.5 2.5-2.5 2 2-2.5 2.5 2.5 2.5-2 2-2.5-2.5-2.5 2.5-2-2 2.5-2.5z",
};

function Key({ children, text }: { children: React.ReactNode; text: string }) {
  return (
    <Group gap={5} wrap="nowrap">
      <svg width={children ? 14 : 0} height={12} viewBox="0 0 12 12" aria-hidden>{children}</svg>
      <Text size="xs">{text}</Text>
    </Group>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function tracesOf(points: readonly MeasuredPoint[], colours: Map<string, string>, shapes: Map<string, string>,
  y: (p: MeasuredPoint) => number | null, x: (p: MeasuredPoint) => number): any[] {
  const groups = new Map<string, MeasuredPoint[]>();
  for (const p of points) {
    const k = `${p.model}\u0001${p.source}`;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return [...groups.values()].map((g) => {
    const shown = g.filter((p) => y(p) !== null);
    const colour = colours.get(g[0]!.model) ?? OTHER;
    return {
      type: "scatter", mode: "markers", name: g[0]!.model, showlegend: false,
      x: shown.map(x), y: shown.map(y),
      marker: { color: colour, size: 8, symbol: shown.map(() => shapes.get(g[0]!.source) ?? "circle"),
                line: { color: g[0]!.heldOut ? colour : PLOT_COLORS.text, width: g[0]!.heldOut ? 1.6 : 0.8 } },
      text: shown.map((p) => {
        const d = deviationOf(p);
        return `<b>${quantityKey(p)}</b> · ${p.by}<br>measured ${short(p.measured, 6)}<br>predicted ${short(p.predicted, 6)}`
          + (d === null ? "" : `<br>deviation ${short(d)} ${deviatesInKelvin(p.unit) ? "K" : "%"}`)
          + (p.x === undefined ? "" : `<br>${p.xLabel} = ${short(p.x, 6)}`) + `<br>${p.source}`;
      }),
      hovertemplate: "%{text}<extra></extra>",
    };
  });
}

/** An axis range with room at both ends; on a log axis in powers of ten. */
function paddedRange(values: readonly number[], log: boolean): [number, number] {
  const v = log ? values.map((q) => Math.log10(q)) : values;
  const lo = Math.min(...v), hi = Math.max(...v);
  const pad = 0.06 * (hi - lo || Math.abs(hi) || 1);
  return [lo - pad, hi + pad];
}

const line = (name: string, x: (number | null)[], y: (number | null)[], dash: string): any => ({
  type: "scatter", mode: "lines", name, x, y, hoverinfo: "skip", showlegend: false,
  line: { color: OTHER, width: dash === "solid" ? 1.5 : 1.2, dash },
});

/** Predicted against measured, with y = x and the per cent bands. */
export function parityFigure(points: readonly MeasuredPoint[], colours: Map<string, string>,
  shapes: Map<string, string>, together: boolean): { data: any[]; layout: any; log: boolean; bands: boolean } {
  const mag = (v: number) => (together ? Math.abs(v) : v);
  //  room for the bands even when every point sits on the line
  const kelvin = points.some((p) => deviatesInKelvin(p.unit));
  const values = points.flatMap((p) => [mag(p.measured), mag(p.predicted)]);
  const all = kelvin ? values : [...values, ...values.map((v) => 0.93 * v), ...values.map((v) => 1.07 * v)];
  const log = together || wantsLog(values);
  const range = paddedRange(all, log);
  const ends = range.map((r) => (log ? 10 ** r : r)) as [number, number];
  const bands = !kelvin;
  const data: any[] = [line("y = x", ends, ends, "solid")];
  if (bands)
    for (const b of BANDS) {
      const up = 1 + b.pct / 100, down = 1 - b.pct / 100;
      data.push(line(`±${b.pct} %`, [...ends, null, ...ends],
        [ends[0] * up, ends[1] * up, null, ends[0] * down, ends[1] * down], b.dash));
    }
  data.push(...tracesOf(points, colours, shapes, (p) => mag(p.predicted), (p) => mag(p.measured)));
  const name = together ? "" : quantityKey(points[0]!);
  const axis = (word: string) => ({ title: { text: `${word}${name ? ` ${name}` : ", magnitude, each in its own unit"}` },
    type: log ? "log" : "linear", range, automargin: true, ...(log ? { dtick: "D2" } : {}) });
  return { data, log, bands, layout: {
    ...darkLayout, autosize: true, showlegend: false, margin: { l: 64, r: 12, t: 8, b: 48 },
    xaxis: { ...darkLayout.xaxis, ...axis("measured") }, yaxis: { ...darkLayout.yaxis, ...axis("predicted") },
  } };
}

/** The deviation of each point against what explains it. */
export function deviationFigure(points: readonly MeasuredPoint[], colours: Map<string, string>,
  shapes: Map<string, string>, together: boolean): { data: any[]; layout: any; explained: boolean } {
  const label = points[0]?.xLabel;
  const explained = !together && points.every((p) => p.x !== undefined && p.xLabel === label);
  const x = (p: MeasuredPoint) => (explained ? p.x! : together ? Math.abs(p.measured) : p.measured);
  //  a composition runs over two decades near zero and is still read linearly
  const log = together || wantsLog(points.map(x), explained ? 3 : 1.5);
  const range = paddedRange(points.map(x), log);
  const ends = range.map((r) => (log ? 10 ** r : r)) as [number, number];
  const kelvin = points.some((p) => deviatesInKelvin(p.unit));
  const devs = points.map(deviationOf).filter((d): d is number => d !== null);
  const reach = Math.max(0, ...devs.map(Math.abs));
  const data: any[] = [line("0", ends, [0, 0], "solid")];
  if (!kelvin)
    for (const b of BANDS)
      if (reach > b.pct / 3) data.push(line(`±${b.pct} %`, [...ends, null, ...ends], [b.pct, b.pct, null, -b.pct, -b.pct], b.dash));
  data.push(...tracesOf(points, colours, shapes, deviationOf, x));
  return { data, explained, layout: {
    ...darkLayout, autosize: true, showlegend: false, margin: { l: 64, r: 12, t: 8, b: 48 },
    xaxis: { ...darkLayout.xaxis, type: log ? "log" : "linear", range, automargin: true, ...(log ? { dtick: "D2" } : {}),
             title: { text: explained ? label : together ? "measured, magnitude, each in its own unit" : `measured ${quantityKey(points[0]!)}` } },
    yaxis: { ...darkLayout.yaxis, automargin: true, title: { text: `predicted − measured [${kelvin ? "K" : "% of measured"}]` } },
  } };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function MeanBars({ comparison, colours }: { comparison: Comparison; colours: Map<string, string> }) {
  const units = [...new Set(comparison.means.map((m) => m.unit))];
  return (
    <Stack gap="sm">
      {units.map((unit) => {
        const rows = comparison.means.filter((m) => m.unit === unit);
        const top = Math.max(...rows.map((m) => m.value)) || 1;
        return (
          <Table key={unit} fz="xs" verticalSpacing={3} withRowBorders={false} data-mean-deviation={unit} style={{ tableLayout: "fixed" }}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w="15%">quantity</Table.Th><Table.Th w="20%">model</Table.Th><Table.Th w="25%">data set</Table.Th>
                <Table.Th>mean absolute deviation{unit === "absolute" ? "" : ` [${unit}]`}</Table.Th>
                <Table.Th w={60} ta="right">points</Table.Th><Table.Th w={120}>mean taken by</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((m, i) => (
                <Table.Tr key={i}>
                  <Table.Td style={{ overflowWrap: "anywhere" }}>{m.quantity}</Table.Td>
                  <Table.Td style={{ overflowWrap: "anywhere" }}>{m.model}</Table.Td>
                  <Table.Td style={{ overflowWrap: "anywhere" }}>{m.source}</Table.Td>
                  <Table.Td>
                    <Group gap={6} wrap="nowrap">
                      <Box aria-hidden style={{ width: `${Math.max(0.5, 78 * m.value / top)}%`, height: 14, flex: "0 0 auto",
                        background: colours.get(m.model) ?? OTHER, borderRadius: "0 4px 4px 0" }} />
                      <Text span size="xs" ff="monospace">{short(m.value)}</Text>
                    </Group>
                  </Table.Td>
                  <Table.Td ta="right">{m.n ?? ""}</Table.Td>
                  <Table.Td>{m.origin === "engine" ? "the engine" : "this view"}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        );
      })}
    </Stack>
  );
}

export function MeasuredComparison({ comparison, caseName, edited }: {
  comparison: Comparison;
  caseName: string;
  /** the reader changed the case: its published values belong to the shipped one */
  edited?: boolean;
}) {
  const { points } = comparison;
  const quantities = useMemo(() => quantitiesOf(points), [points]);
  const [picked, setPicked] = useState<string | null>(null);
  const joint = useMemo(() => fitTogether(points), [points]);
  const offerAll = quantities.length > 1 && joint.length > 1;
  const options = [...(offerAll ? [ALL] : []), ...quantities.map((q) => q.key)];
  const chosen = picked && options.includes(picked) ? picked : firstQuantity(points);
  const together = chosen === ALL;
  const colours = useMemo(() => modelColours(comparison), [comparison]);
  const shapes = useMemo(() => sourceShapes(comparison), [comparison]);
  const shown = useMemo(() => (together ? joint : points.filter((p) => quantityKey(p) === chosen)), [points, joint, chosen, together]);
  const parity = useMemo(() => (shown.length ? parityFigure(shown, colours, shapes, together) : null), [shown, colours, shapes, together]);
  const deviation = useMemo(() => (shown.length ? deviationFigure(shown, colours, shapes, together) : null), [shown, colours, shapes, together]);
  const anchored = points.some((p) => p.source === ANCHOR_SOURCE);
  const models = [...new Set(shown.map((p) => p.model))];
  const sources = [...new Set(shown.map((p) => p.source))];
  const stem = (caseName.split("/").pop() || "case").replace(/[^A-Za-z0-9._-]/g, "_");
  return (
    <Stack gap="xs" data-measured-comparison="">
      <Text size="xs" c="dimmed">
        Each value the run computed, beside a measured or published one.  This is a comparison, not a validation: a
        fit lies close to the points it was fitted to.
        {points.some((p) => p.heldOut) && " Open markers are points held out of the fit."}
        {anchored && ` An "${ANCHOR_SOURCE}" was typed from a publication by the author of the case; it can be a
        measurement, a table or a derivation, and the files of the case say which.`}
        {anchored && edited && " This case was edited after it was opened: those published values belong to the case as shipped."}
      </Text>
      {shown.length > 0 && parity && deviation && (
        <>
          <Group justify="space-between" gap="sm" align="end">
            {options.length > 1
              ? <Select size="xs" label="Quantity" data={options} value={chosen} allowDeselect={false} w={260}
                  onChange={(v) => setPicked(v)} />
              : <Text size="sm" fw={600}>{chosen}</Text>}
            <Button size="compact-xs" variant="default" leftSection={<IconDownload size={12} />}
              onClick={() => downloadTextFile(pointsCsv(points), `${stem}-comparison.csv`, "text/csv")}>
              All points (.csv)
            </Button>
          </Group>
          <Group gap="md" data-comparison-key="">
            {models.map((m) => <Key key={`m${m}`} text={m}><circle cx={6} cy={6} r={5} fill={colours.get(m)} /></Key>)}
            {sources.map((s) => {
              const g = shapes.get(s)!;
              const open = g.endsWith("-open");
              return (
                <Key key={`s${s}`} text={s}>
                  <path d={GLYPH[g.replace("-open", "")]} fill={open ? "none" : OTHER} stroke={OTHER} strokeWidth={open ? 1.5 : 0} />
                </Key>
              );
            })}
            <Key text={parity.bands ? "y = x" : "predicted = measured"}><path d="M0 6h12" stroke={OTHER} strokeWidth={1.5} /></Key>
            {parity.bands && BANDS.map((b) => (
              <Key key={b.pct} text={`±${b.pct} %`}>
                <path d="M0 6h12" stroke={OTHER} strokeWidth={1.5} strokeDasharray={b.dash === "dash" ? "5 2" : "1.5 2"} />
              </Key>
            ))}
          </Group>
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
            <Box data-comparison-plot="parity">
              <Text size="xs" fw={600}>Predicted against measured{parity.log ? " (log scales)" : ""}</Text>
              <Box h={340}><Plot data={parity.data} layout={parity.layout} config={PLOT_CONFIG} useResizeHandler
                style={{ width: "100%", height: "100%" }} /></Box>
            </Box>
            <Box data-comparison-plot="deviation">
              <Text size="xs" fw={600}>Deviation of each point{deviation.explained ? "" : ", against the measured value"}</Text>
              <Box h={340}><Plot data={deviation.data} layout={deviation.layout} config={PLOT_CONFIG} useResizeHandler
                style={{ width: "100%", height: "100%" }} /></Box>
              {!deviation.explained && (
                <Text size="xs" c="dimmed">The run publishes no explanatory variable beside these points.</Text>
              )}
            </Box>
          </SimpleGrid>
        </>
      )}
      {comparison.means.length > 0 && (
        <Box>
          <Text size="xs" fw={600} mb={4}>Mean absolute deviation of each model and data set</Text>
          <MeanBars comparison={comparison} colours={colours} />
          {points.length === 0 && (
            <Text size="xs" c="dimmed">The run publishes these means and not the points behind them.</Text>
          )}
        </Box>
      )}
      {comparison.unmatched.length > 0 && (
        <Text size="xs" c="dimmed">Published values with no counterpart in this run: {comparison.unmatched.join(", ")}.</Text>
      )}
    </Stack>
  );
}
