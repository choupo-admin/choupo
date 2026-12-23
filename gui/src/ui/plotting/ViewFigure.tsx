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
  ViewFigure -- ONE VIEW of a props run, drawn as a paper's figure or table
  (DEV.md 4c C147, C149).

  It DRAWS what the engine wrote and computes nothing: the series, their
  roles and sources come from the result's `postProcessing` block, the
  numbers from postProcessing/<op>/<view>.csv.  A measurement is drawn as
  markers with its error bars, another program's or a published table's
  numbers dashed, Choupo's own as a solid line, a declared `style` winning
  over the role's; series of one `group` (one ion across sources) share a
  colour, so a reader matches them at a glance.  Every figure exports as
  PNG and SVG, every view as the engine's own CSV, and under each the
  sources of its numbers are listed.

  DEV.md 4c C154: the case's own caveat for a view (`note`) is drawn under
  its title, beside the figure it qualifies; a figure ENLARGES to the window
  (same view, same data, more room -- never a rescaled or filtered one); and
  the exported CSV carries a `#` header block that makes it read alone: the
  title, the note, each axis with its unit, and every column's series with
  its label, role, units, source and the citation of the reference it reads
  (the engine's CSV body follows, unchanged).
\*---------------------------------------------------------------------------*/

import { useMemo, useRef, useState } from "react";
import { Box, Button, Group, Modal, ScrollArea, Stack, Table, Text } from "@mantine/core";
import { IconArrowsMaximize, IconDownload } from "@tabler/icons-react";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- the cartesian-dist package has no types
import Plotly from "plotly.js-cartesian-dist-min";

import { Plot, PLOT_CONFIG, darkLayout } from "./plotly.js";
import { axisRange, axisTitle, viewAxesExtras } from "./viewAxes.js";
import { postDictKeyOfView, postDictKeyTheoryLink } from "../../case/modelDocs.js";
import { ternaryLayout, ternaryTraces } from "./ternaryPlot.js";
import { ternaryData } from "../../case/ternaryView.js";
export { axisRange, axisTitle };
import {
  csvHeader, formatCell, plotSeries, tableRows,
  type PostItem, type PostPlot, type PostReference, type PostRowsTable, type PostSeriesTable,
} from "../../case/postProcessing.js";

/** Six hues that hold their contrast on both the light and the dark chrome. */
export const VIEW_COLOURS = ["#2f7fc1", "#d9622b", "#1f9e74", "#b4579b", "#c99400", "#4aa6d8"];

/** The colour of each series: one per group, else one per series, in order. */
export function seriesColours(item: PostPlot): Map<string, string> {
  const byGroup = new Map<string, string>();
  const out = new Map<string, string>();
  let next = 0;
  for (const s of item.series) {
    const key = s.group || `series:${s.name}`;
    if (!byGroup.has(key)) byGroup.set(key, VIEW_COLOURS[next++ % VIEW_COLOURS.length]!);
    out.set(s.name, byGroup.get(key)!);
  }
  return out;
}

/** How a series is drawn: its declared style, else its role's. */
export function seriesMode(style: string, role: string): "lines" | "markers" | "lines+markers" {
  if (style === "lines") return "lines";
  if (style === "markers") return "markers";
  if (style === "linesMarkers") return "lines+markers";
  return role === "experiment" ? "markers" : role === "computed" ? "lines" : "lines+markers";
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The file name an export carries: the view's folder and name. */
function exportName(item: PostItem): string {
  return `${item.op || "case"}_${item.name}`;
}

function ExportButtons({ item, csv, png, references, onEnlarge }: {
  item: PostItem; csv: string; png?: (f: "png" | "svg") => void;
  references?: readonly PostReference[];
  onEnlarge?: () => void;
}) {
  return (
    <Group gap={4} justify="flex-end" wrap="nowrap">
      {png && <Button size="compact-xs" variant="default" leftSection={<IconDownload size={12} />}
        onClick={() => png("png")}>PNG</Button>}
      {png && <Button size="compact-xs" variant="default" leftSection={<IconDownload size={12} />}
        onClick={() => png("svg")}>SVG</Button>}
      <Button size="compact-xs" variant="default" leftSection={<IconDownload size={12} />}
        title="The engine's CSV, with a # header naming every column, its unit and its source"
        onClick={() => download(`${exportName(item)}.csv`, csvHeader(item, references) + csv)}>CSV</Button>
      {onEnlarge && <Button size="compact-xs" variant="default" leftSection={<IconArrowsMaximize size={12} />}
        data-view-enlarge={`${item.op || "case"}/${item.name}`}
        onClick={onEnlarge} title="The same figure, at the size of the window">Enlarge</Button>}
    </Group>
  );
}

function PlotFigure({ item, csv, references, onEnlarge, height }: {
  item: PostPlot; csv: string; references?: readonly PostReference[];
  onEnlarge?: () => void;
  /** a fixed plot height (the enlarged figure); omitted, sized by its legend */
  height?: number | string;
}) {
  const gd = useRef<HTMLElement | null>(null);
  const pts = useMemo(() => plotSeries(item, csv), [item, csv]);
  const colours = useMemo(() => seriesColours(item), [item]);
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const traces: any[] = item.series.map((s) => {
    const p = pts.get(s.name)!;
    const mode = seriesMode(s.style, s.role);
    const colour = colours.get(s.name)!;
    const dash = s.role === "reference" ? "dash" : s.role === "difference" ? "dot" : "solid";
    const filled = s.role === "experiment" || mode === "markers";
    const t: any = {
      type: "scatter", mode, name: s.label, x: p.x, y: p.y,
      ...(s.axis === "right" ? { yaxis: "y2" } : {}),
      line: { color: colour, width: s.role === "computed" ? 2.2 : 1.6, dash },
      marker: { color: filled ? colour : "rgba(0,0,0,0)", size: filled ? 7 : 6,
                symbol: s.role === "reference" ? "square-open" : filled ? "circle" : "circle-open",
                line: { color: colour, width: 1.4 } },
      hovertemplate: `${s.label}<br>%{x:.5g}, %{y:.5g}<extra>${s.role}</extra>`,
    };
    if (s.yError && p.yError.some((e) => e !== null))
      t.error_y = { type: "data", array: p.yError.map((e) => e ?? 0), visible: true,
                    color: colour, thickness: 1.2, width: 4 };
    return t;
  });
  if (item.type === "parity" && item.series.length > 0) {
    //  the line a perfect model would sit on -- drawn from the data's own range
    const all = item.series.flatMap((s) => [...pts.get(s.name)!.x, ...pts.get(s.name)!.y]);
    if (all.length > 0) {
      const lo = Math.min(...all), hi = Math.max(...all);
      traces.unshift({ type: "scatter", mode: "lines", name: item.op ? "fitted = measured" : "1:1 (model = measured)",
        x: [lo, hi], y: [lo, hi], hoverinfo: "skip",
        line: { color: "#868e96", width: 1, dash: "dot" } });
    }
  }
  const layout: any = {
    ...darkLayout,
    autosize: true,
    margin: { l: 64, r: 16, t: 8, b: 48 },
    xaxis: { ...darkLayout.xaxis, title: { text: axisTitle(item.xAxis) },
             type: item.xAxis.scale === "log" ? "log" : "linear", automargin: true, ...axisRange(item.xAxis) },
    yaxis: { ...darkLayout.yaxis, title: { text: axisTitle(item.yAxis) },
             type: item.yAxis.scale === "log" ? "log" : "linear", automargin: true, ...axisRange(item.yAxis) },
    //  below the axis title, never over it: anchored by its top, well clear
    legend: { ...darkLayout.legend, orientation: "h", x: 0, y: -0.3, yanchor: "top", font: { size: 11 } },
    showlegend: traces.length > 1,
  };
  Object.assign(layout, viewAxesExtras(item, darkLayout.yaxis));
  if (item.type === "residuals")
    layout.shapes = [{ type: "line", xref: "paper", x0: 0, x1: 1, y0: 0, y1: 0,
                       line: { color: "#868e96", width: 1, dash: "dot" } }];
  const save = (format: "png" | "svg") => {
    if (gd.current)
      void (Plotly as any).downloadImage(gd.current, { format, filename: exportName(item),
                                                      width: 1200, height: 800, scale: 2 });
  };
  const nLegend = traces.length;
  return (
    <Stack gap={4}>
      <ExportButtons item={item} csv={csv} png={save} references={references} onEnlarge={onEnlarge} />
      <Box style={{ height: height ?? 340 + 20 * Math.max(0, Math.ceil(nLegend / 2) - 1) }}
        data-view-plot={`${item.op || "case"}/${item.name}`}>
        <Plot data={traces} layout={layout} config={{ ...PLOT_CONFIG,
            toImageButtonOptions: { ...PLOT_CONFIG.toImageButtonOptions, filename: exportName(item) } }}
          useResizeHandler style={{ width: "100%", height: "100%" }}
          onInitialized={(_f: any, el: HTMLElement) => { gd.current = el; }}
          onUpdate={(_f: any, el: HTMLElement) => { gd.current = el; }} />
      </Box>
    </Stack>
  );
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

/** The ternary map of a postDict `ternary` request (C542): the engine's
 *  equilateral coordinates drawn by the ordinary scatter (src/case/ternaryView.ts
 *  reads the files, ternaryPlot.ts builds the traces). */
function TernaryBlock({ item, csv, singularCsv, references, onEnlarge, height }: {
  item: PostPlot; csv: string; singularCsv?: string; references?: readonly PostReference[];
  onEnlarge?: () => void; height?: number | string;
}) {
  const gd = useRef<HTMLElement | null>(null);
  const data = useMemo(() => ternaryData(item, csv, singularCsv), [item, csv, singularCsv]);
  const traces = useMemo(() => ternaryTraces(data), [data]);
  const layout = useMemo(() => ternaryLayout(data, darkLayout), [data]);
  const save = (format: "png" | "svg") => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (gd.current) void (Plotly as any).downloadImage(gd.current, { format, filename: exportName(item),
                                                                      width: 1200, height: 1000, scale: 2 });
  };
  return (
    <Stack gap={4}>
      <ExportButtons item={item} csv={csv} png={save} references={references} onEnlarge={onEnlarge} />
      <Box style={{ height: height ?? 460 }} data-view-plot={`${item.op || "case"}/${item.name}`}
        data-ternary="">
        <Plot data={traces} layout={layout} config={PLOT_CONFIG}
          useResizeHandler style={{ width: "100%", height: "100%" }}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onInitialized={(_f: any, el: HTMLElement) => { gd.current = el; }}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onUpdate={(_f: any, el: HTMLElement) => { gd.current = el; }} />
      </Box>
    </Stack>
  );
}

function TableFigure({ item, csv, references }: {
  item: PostSeriesTable | PostRowsTable; csv: string; references?: readonly PostReference[];
}) {
  const cells = useMemo(() => tableRows(item, csv), [item, csv]);
  const head = item.shape === "series"
    ? [axisTitle(item.x), ...item.columns.map((c) =>
        c.relative ? `${c.label} [%]` : axisTitle(c))]
    : ["", ...item.columns.map((c) => axisTitle(c))];
  const rowLabel = (k: string, r: number) => {
    if (item.shape === "series") return formatCell(Number(k));
    const row = item.rows[r];
    if (!row) return k;
    return row.unit && row.unit !== "-" ? `${row.label} [${row.unit}]` : row.label;
  };
  const rowRelative = (r: number) => item.shape === "rows" && item.rows[r]?.relative === true;
  const rowRole = (r: number) => (item.shape === "rows" ? item.rows[r]?.role ?? "" : "");
  return (
    <Stack gap={4}>
      <ExportButtons item={item} csv={csv} references={references} />
      <ScrollArea type="auto">
        <Table striped withTableBorder withColumnBorders fz="xs" verticalSpacing={3}
          data-view-table={`${item.op || "case"}/${item.name}`}>
          <Table.Thead>
            <Table.Tr>
              {head.map((h, i) => <Table.Th key={i} style={{ whiteSpace: "nowrap" }}>{h}</Table.Th>)}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {cells.keys.map((k, r) => (
              <Table.Tr key={r} style={rowRole(r) === "difference"
                  ? { fontStyle: "italic" } : rowRole(r) === "computed" ? { fontWeight: 600 } : undefined}>
                <Table.Td style={{ whiteSpace: "nowrap" }}>{rowLabel(k, r)}</Table.Td>
                {cells.cells[r]!.map((v, c) => (
                  <Table.Td key={c} ta="right" ff="monospace" style={{ whiteSpace: "nowrap" }}>
                    {formatCell(v, rowRelative(r)
                      || (item.shape === "series" && item.columns[c]?.relative === true))}
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
    </Stack>
  );
}

function Sources({ item }: { item: PostItem }) {
  const rows: { label: string; source: string }[] =
    item.kind === "plot" ? item.series.map((s) => ({ label: s.label, source: s.source }))
    : item.shape === "series" ? item.columns.map((c) => ({ label: c.label, source: c.source ?? "" }))
    : item.rows.map((r) => ({ label: r.label, source: r.source }));
  return (
    <details>
      <summary style={{ cursor: "pointer" }}>
        <Text span size="xs" c="dimmed">Where every number comes from</Text>
      </summary>
      <Stack gap={2} mt={4}>
        {rows.map((r, i) => (
          <Text key={i} size="xs" c="dimmed"><Text span fw={600}>{r.label}</Text> — {r.source}</Text>
        ))}
        <Text size="xs" c="dimmed" ff="monospace">{item.file}</Text>
      </Stack>
    </details>
  );
}

/** The case's caveat for a view, beside the figure it qualifies. */
function ViewNote({ note }: { note: string }) {
  if (!note) return null;
  return (
    <Box data-view-note="" style={{ borderLeft: "3px solid var(--mantine-color-yellow-6)",
      background: "light-dark(var(--mantine-color-yellow-0), rgba(250,204,21,0.08))",
      padding: "4px 8px", borderRadius: 3 }}>
      <Text size="xs"><Text span fw={700}>Read it right: </Text>{note}</Text>
    </Box>
  );
}

/** One view, drawn: its title, the case's note, the figure or table, its
 *  exports, its sources.  `references` (the run's reference list) lets the
 *  exported CSV cite what each column reads. */
export function ViewFigure({ item, csv, references, files }: {
  item: PostItem; csv: string | undefined; references?: readonly PostReference[];
  /** the run's other CSVs, for a view that reads a sibling (the ternary map's singular.csv) */
  files?: Readonly<Record<string, string>>;
}) {
  const key = postDictKeyOfView(item);
  const theory = key ? postDictKeyTheoryLink(key) : null;
  const singularCsv = files?.[item.file.replace(/map\.csv$/, "singular.csv")];
  const [big, setBig] = useState(false);
  return (
    <Box data-view={`${item.op || "case"}/${item.name}`}
      style={{ border: "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-4))",
               borderRadius: 6, padding: "8px 10px",
               background: "light-dark(var(--mantine-color-white), var(--mantine-color-dark-7))",
               minWidth: 0 }}>
      <Stack gap={6}>
        <Group gap={8} justify="space-between" wrap="nowrap" align="flex-start">
          <Text size="sm" fw={600} style={{ lineHeight: 1.3 }}>{item.title}</Text>
          {theory && (
            <Text component="a" size="xs" href={theory} target="_blank" rel="noreferrer"
              data-view-theory={postDictKeyOfView(item) ?? ""} style={{ whiteSpace: "nowrap" }}>Theory</Text>
          )}
        </Group>
        <ViewNote note={item.note} />
        {csv === undefined ? (
          <Text size="sm" c="red.5">
            The run wrote no {item.file} -- the engine's views did not finish (see the Log).
          </Text>
        ) : item.kind === "plot" && item.type === "ternary" ? (
          <TernaryBlock item={item} csv={csv} singularCsv={singularCsv}
            references={references} onEnlarge={() => setBig(true)} />
        ) : item.kind === "plot" ? (
          <PlotFigure item={item} csv={csv} references={references} onEnlarge={() => setBig(true)} />
        ) : (
          <TableFigure item={item} csv={csv} references={references} />
        )}
        <Sources item={item} />
      </Stack>
      {item.kind === "plot" && csv !== undefined && (
        <Modal opened={big} onClose={() => setBig(false)} size="95%" centered
          title={<Text size="sm" fw={600}>{item.title}</Text>}>
          {big && (
            <Stack gap={6}>
              <ViewNote note={item.note} />
              {item.type === "ternary"
                ? <TernaryBlock item={item} csv={csv} singularCsv={singularCsv}
                    references={references} height="72vh" />
                : <PlotFigure item={item} csv={csv} references={references} height="72vh" />}
            </Stack>
          )}
        </Modal>
      )}
    </Box>
  );
}
