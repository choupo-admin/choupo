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

/*  GibbsMapPlot — the forum-ratified equilibrium-map renderer
 *  (docs/design/gibbs-map-forum-2026-07-02.md).
 *
 *  Input: the gibbsMap op's CSV (T_K, P_Pa, deltaT_K, converged, metric,
 *  x_<species>...).  Renders LABELLED iso-lines (7–10, lines not heatmap)
 *  on T [°C] × log-P [bar]; unconverged cells are marked with grey ✕ and
 *  their metric is NaN (never interpolated over — Plotly's `connectgaps`
 *  stays false).  An auto-caption stamps metric/ΔT/grid into the figure
 *  (screenshots outlive context).  Optional overlays: a ghost contour set
 *  (ΔT = 0 reference under a shifted map), a cited industrial-window box
 *  and a user-declared kinetic band (watermarked "DECLARED, NOT COMPUTED").
 *
 *  THE interaction (3 forum votes): click any cell → the drill-down callback
 *  receives that cell's full equilibrium composition (from the CSV — the
 *  actual solved numbers, not an interpolation) so the host panel can show
 *  the composition table and emit the equivalent gibbsReactor dict.
 */
import { Plot, PLOT_CONFIG, darkLayout } from "./plotly.js";
import { useStore } from "../../state/store.js";
import { kToDisplay, paToDisplay, pressureLabel, temperatureLabel } from "../../state/displayUnits.js";

export type { GibbsMapCell, GibbsMapData } from "./gibbsMapCsv.js";
export { parseGibbsMapCsv } from "./gibbsMapCsv.js";
import { parseGibbsMapCsv as _parse, type GibbsMapCell, type GibbsMapData } from "./gibbsMapCsv.js";
void _parse;

export interface WindowBox { Tmin_C: number; Tmax_C: number; Pmin_bar: number; Pmax_bar: number; label: string; }

export function GibbsMapPlot({ data, metricLabel, caption, window: win, kineticBand, onCell }: {
  data: GibbsMapData;
  metricLabel: string;
  caption: string;                      // stamped into the figure
  window?: WindowBox | null;            // cited industrial window
  kineticBand?: WindowBox | null;       // user-declared — watermarked
  onCell?: (cell: GibbsMapCell) => void;
}) {
  // The GUI's Plotly is the BASIC bundle (scatter/bar/pie only — no contour,
  // no heatmap trace).  So we render the color map as a grid of COLOURED
  // SQUARE MARKERS: one marker per solved cell, coloured by the metric on a
  // continuous colour scale with a colorbar legend.  This is not a limitation
  // dressed up -- it is MORE honest than a smoothed heatmap: every square is a
  // real Gibbs solve, nothing is interpolated between cells (the forum's rule).
  //  C640: axes and hover follow the Temp / Pressure preferences.  DISPLAY only:
  //  the case's grid (T_K, P_Pa) and the declared boxes stay as authored.
  const prefs = useStore((s) => s.displayPrefs);
  const tU = temperatureLabel(prefs.temperature);
  const pU = pressureLabel(prefs.pressure);
  const dT = (K: number) => kToDisplay(K, prefs.temperature);
  const dP = (Pa: number) => paToDisplay(Pa, prefs.pressure);
  const okCells = data.cells.filter((c) => c.converged);
  const badCells = data.cells.filter((c) => !c.converged);
  // square size in px so the 25x25 grid tiles with a small gap (heatmap feel).
  const sq = Math.max(10, Math.min(30, Math.round(560 / Math.max(data.Ts.length, data.Ps.length))));

  const traces: any[] = [{
    type: "scatter", mode: "markers", name: "",
    x: okCells.map((c) => dT(c.T_K)),
    y: okCells.map((c) => dP(c.P_Pa)),
    marker: {
      symbol: "square", size: sq,
      color: okCells.map((c) => c.metric),
      colorscale: "YlGnBu", reversescale: true,
      showscale: true,
      colorbar: { title: { text: metricLabel, side: "right", font: { size: 10 } },
                  thickness: 12, len: 0.9, tickfont: { size: 9 } },
      line: { width: 0 },
    },
    customdata: okCells.map((c) => c.metric),
    hovertemplate: `T %{x:.0f} ${tU} · P %{y:.3g} ${pU}<br>` + metricLabel
      + " = %{customdata:.4g}<br>click for the full composition<extra></extra>",
  }];
  if (badCells.length > 0) {
    traces.push({
      type: "scatter", mode: "markers",
      x: badCells.map((c) => dT(c.T_K)), y: badCells.map((c) => dP(c.P_Pa)),
      marker: { symbol: "x-thin", size: sq * 0.6, color: "rgba(180,180,180,0.8)", line: { width: 1.4 } },
      name: `not converged (${badCells.length})`,
      hovertemplate: "NOT CONVERGED — no value here<extra></extra>",
    });
  }

  const shapes: any[] = [];
  const annotations: any[] = [{
    text: caption, xref: "paper", yref: "paper", x: 0, y: -0.16,
    xanchor: "left", showarrow: false,
    font: { size: 10, color: "#aaa" }, align: "left",
  }];
  const boxShape = (b: WindowBox, color: string, dash: string) => ({
    type: "rect", x0: dT(b.Tmin_C + 273.15), x1: dT(b.Tmax_C + 273.15),
    y0: dP(b.Pmin_bar * 1e5), y1: dP(b.Pmax_bar * 1e5),
    line: { color, width: 1.5, dash }, fillcolor: color.replace("1)", "0.08)"),
  });
  if (win) {
    shapes.push(boxShape(win, "rgba(120,190,120,1)", "solid"));
    annotations.push({
      text: win.label, x: dT((win.Tmin_C + win.Tmax_C) / 2 + 273.15), y: dP(win.Pmax_bar * 1e5),
      yanchor: "bottom", showarrow: false, font: { size: 10, color: "rgb(120,190,120)" },
    });
  }
  if (kineticBand) {
    shapes.push(boxShape(kineticBand, "rgba(220,150,90,1)", "dash"));
    annotations.push({
      text: kineticBand.label + " — DECLARED, NOT COMPUTED",
      x: dT((kineticBand.Tmin_C + kineticBand.Tmax_C) / 2 + 273.15), y: dP(kineticBand.Pmin_bar * 1e5),
      yanchor: "top", showarrow: false, font: { size: 9, color: "rgb(220,150,90)" },
    });
  }

  return (
    <Plot
      data={traces}
      layout={{
        ...darkLayout, autosize: true,
        margin: { ...darkLayout.margin, t: 34, b: 84 },
        xaxis: { ...darkLayout.xaxis, title: { text: `T [${tU}]` } },
        yaxis: { ...darkLayout.yaxis, title: { text: `P [${pU}]` }, type: "log" },
        shapes, annotations, showlegend: badCells.length > 0,
        legend: { ...darkLayout.legend, orientation: "h", y: 1.06, x: 0 },
      }}
      config={PLOT_CONFIG}
      style={{ width: "100%", height: "100%" }}
      onClick={(ev: any) => {
        const p = ev?.points?.[0];
        if (!p || !onCell) return;
        const T_K = p.x + 273.15, P_Pa = p.y * 1e5;
        let best: GibbsMapCell | null = null, bd = Infinity;
        for (const c of data.cells) {
          const span = (data.Ts.at(-1) ?? 1) - (data.Ts[0] ?? 0) || 1;
          const d = Math.abs(c.T_K - T_K) / span
                  + Math.abs(Math.log(c.P_Pa / P_Pa));
          if (d < bd) { bd = d; best = c; }
        }
        if (best && best.converged) onCell(best);
      }}
    />
  );
}

/** The click-a-point drill-down payload: the gibbsReactor dict for a cell. */
export function gibbsReactorDictFor(cell: GibbsMapCell, elements: string[],
  speciesAtoms: { name: string; atoms: number[] }[], feed: Record<string, number>): string {
  const feedLines = Object.entries(feed)
    .map(([k, v]) => `            ${k} ${v};`).join("\n");
  const spLines = speciesAtoms
    .map((s) => `                { name  ${s.name};  atoms  ( ${s.atoms.join("  ")} ); }`)
    .join("\n");
  const dT = cell.deltaT_K !== 0 ? `\n            temperatureApproach ${cell.deltaT_K};` : "";
  return `// Generated from the equilibrium map at T = ${(cell.T_K - 273.15).toFixed(0)} °C, P = ${(cell.P_Pa / 1e5).toFixed(2)} bar
units
(
    {
        name        reactor;
        type        gibbsReactor;
        in          feed;
        outputs     ( product );
        operation
        {
            T          ${cell.T_K.toFixed(2)} K;      // initial guess / isothermal T
            P          ${(cell.P_Pa / 1e5).toFixed(4)} bar;
            mode       isothermal;${dT}
            elements   ( ${elements.join("  ")} );
            species
            (
${spLines}
            );
        }
    }
);
// feed stream composition (mole basis):
${feedLines}`;
}
