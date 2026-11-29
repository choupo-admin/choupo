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
  ternaryPlot -- the Plotly traces and layout of a process case's ternary
  map (DEV.md 4c C542 slice 3).  Pure: it draws what case/ternaryView.ts
  read from the engine's files, on the engine's equilateral X, Y, with the
  ordinary scatter (the bundled Plotly has no ternary trace).  Residue
  curves are thin, each column's stage profile is a connected trajectory
  with a marker per stage, the lever line is dashed, a singular point
  carries its temperature and class, and the azeotrope is the red star.
\*---------------------------------------------------------------------------*/

import { singularText, type TernaryData } from "../../case/ternaryView.js";

const PATH_COLOURS = ["#d9622b", "#1f9e74", "#b4579b", "#c99400"];
const CLASS_COLOURS: Record<string, string> = {
  "stable node": "#2f7fc1", "unstable node": "#d9622b", saddle: "#868e96",
};
const AZEOTROPE = "#e03131";
const H = Math.sqrt(3) / 2;

/* eslint-disable @typescript-eslint/no-explicit-any */
export function ternaryTraces(d: TernaryData): any[] {
  const traces: any[] = [];
  traces.push({ type: "scatter", mode: "lines", x: d.outline.x, y: d.outline.y, hoverinfo: "skip",
    showlegend: false, line: { color: "#868e96", width: 1.4 } });
  //  every residue curve in ONE trace, a null between curves (the engine's blank row)
  const cx: (number | null)[] = [], cy: (number | null)[] = [];
  d.curves.forEach((c, i) => {
    if (i > 0) { cx.push(null); cy.push(null); }
    cx.push(...c.x); cy.push(...c.y);
  });
  if (cx.length > 0)
    traces.push({ type: "scatter", mode: "lines", name: "residue curves", x: cx, y: cy,
      connectgaps: false, hoverinfo: "skip", line: { color: "rgba(47,127,193,0.45)", width: 0.9 } });
  d.levers.forEach((l, i) => {
    traces.push({ type: "scatter", mode: "lines+markers", name: l.label, x: l.x, y: l.y,
      line: { color: PATH_COLOURS[i % PATH_COLOURS.length], width: 1.4, dash: "dash" },
      marker: { size: 6, symbol: "diamond-open", color: PATH_COLOURS[i % PATH_COLOURS.length] },
      hovertemplate: `${l.label}<extra></extra>` });
  });
  d.paths.forEach((p, i) => {
    const colour = PATH_COLOURS[i % PATH_COLOURS.length]!;
    traces.push({ type: "scatter", mode: "lines+markers", name: p.label, x: p.x, y: p.y,
      text: p.x.map((_, k) => `stage ${k + 1}`),
      line: { color: colour, width: 2.2 },
      marker: { size: 6, color: colour, line: { color: "#ffffff", width: 0.6 } },
      hovertemplate: `${p.label}<br>%{text}<extra></extra>` });
  });
  //  singular points: one trace per class so the legend reads, azeotropes as stars
  const groups = new Map<string, typeof d.singular>();
  for (const s of d.singular) {
    const key = `${s.kind > 0 ? "azeotrope, " : ""}${s.cls ?? "singular point"}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  for (const [key, pts] of groups) {
    const az = pts[0]!.kind > 0;
    const colour = az ? AZEOTROPE : CLASS_COLOURS[pts[0]!.cls ?? ""] ?? "#868e96";
    traces.push({ type: "scatter", mode: "markers+text", name: key,
      x: pts.map((p) => p.x), y: pts.map((p) => p.y),
      text: pts.map(singularText), textposition: "top right", textfont: { size: 10 },
      cliponaxis: false,
      marker: { size: az ? 15 : 10, symbol: az ? "star" : "circle", color: colour,
                line: { color: az ? "#5c0000" : "#ffffff", width: az ? 1.4 : 1 } },
      hovertemplate: "%{text}<extra></extra>" });
  }
  return traces;
}

export function ternaryLayout(d: TernaryData, base: Record<string, any>): any {
  const hidden = { visible: false, showgrid: false, zeroline: false };
  const [top, left, right] = d.corners;
  const corner = (x: number, y: number, text: string, ax: number, ay: number) => ({
    x, y, text: `<b>${text}</b>`, showarrow: false, xanchor: ax < 0 ? "right" : ax > 0 ? "left" : "center",
    yanchor: ay < 0 ? "top" : "bottom", font: { size: 12 },
  });
  return {
    ...base, autosize: true,
    margin: { l: 24, r: 24, t: 24, b: 28 },
    xaxis: { ...base.xaxis, ...hidden, range: [-0.18, 1.18] },
    yaxis: { ...base.yaxis, ...hidden, range: [-0.1, H + 0.1], scaleanchor: "x", scaleratio: 1 },
    legend: { ...base.legend, orientation: "h", x: 0, y: -0.02, yanchor: "top", font: { size: 11 } },
    showlegend: true,
    annotations: [
      corner(0.5, H, top ?? "", 0, 1),
      corner(0, 0, left ?? "", -1, -1),
      corner(1, 0, right ?? "", 1, -1),
    ],
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
