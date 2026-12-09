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
  SecondLawPlot -- where the plant destroys exergy, unit by unit (C657a).

  Vítor, 2026-12-08, on the acetonePlant First law plot: "A exergia ou
  entropia não surgem aqui?" ... "Eu quero uma coisa útil".  The useful
  question is WHERE the plant spends the quality of its energy: one bar per
  unit, the exergy it destroys (T0 · S_gen), largest first -- the top bar is
  where an engineer starts (heat integration, a turbine instead of a valve,
  smaller driving forces).

  The second law is the PROOF on the same picture: S_gen >= 0 for every
  unit.  A unit whose S_gen is negative beyond its tolerance is a definite
  violation (the engine's VIOLATES) and is drawn red with its reason; a unit
  the engine did not judge is drawn grey and named.

  Every number is the engine's second-law ledger (src/reporting/
  SecondLawLedger.cpp: reports/balances/entropyBalance_byUnit.csv and
  exergyBalance_byUnit.csv), parsed by case/secondLawSurface.ts; this file
  draws and computes nothing but the sort and the unit conversion.  The same
  rows are tabulated in Reports > Second law and exergy.
\*---------------------------------------------------------------------------*/

import { secondLawBars, type SecondLawSurface, type SecondLawRow } from "../../case/secondLawSurface.js";
import { Plot, PLOT_COLORS, PLOT_CONFIG, darkLayout } from "./plotly.js";
import { ink } from "../../theme/inks";
import { dutyLabel, formatSig, kWToDisplay, type DutyUnit } from "../../state/displayUnits.js";



export function SecondLawPlot({ surface, duty }: { surface: SecondLawSurface; duty: DutyUnit }) {
  const U = dutyLabel(duty);
  if (surface.rows.length === 0) {
    return (
      <div style={{ padding: 16, fontFamily: "monospace", fontSize: 13, color: PLOT_COLORS.text }}>
        {surface.absentReason ?? "The run wrote no second-law ledger (see the run log)."}{" "}
        The GUI computes no entropy balance of its own.
      </div>
    );
  }
  const bars = secondLawBars(surface);
  const plant = surface.rows.find((r) => r.kind === "plant");
  const shown = bars.filter((r) => r.exDestroyedKW !== null);
  const conv = (kw: number) => kWToDisplay(kw, duty);
  const fmt = (kw: number) => formatSig(conv(kw), 3);
  // Plotly draws a horizontal bar chart bottom-up: reverse so the largest is on top.
  const ordered = shown.slice().reverse();
  const colour = (r: SecondLawRow) =>
    r.outcome === "VIOLATES" ? ink("error") : r.outcome === "NOT_JUDGED" ? PLOT_COLORS.axis : ink("heat");
  const total = shown.reduce((a, r) => a + Math.max(r.exDestroyedKW ?? 0, 0), 0);

  const data = [{
    type: "bar" as const,
    orientation: "h" as const,
    y: ordered.map((r) => `${r.unit}  (${r.type})`),
    x: ordered.map((r) => conv(r.exDestroyedKW ?? 0)),
    marker: { color: ordered.map(colour) },
    text: ordered.map((r) => {
      const pct = total > 0 ? 100 * (r.exDestroyedKW ?? 0) / total : 0;
      const share = pct <= 0 ? "" : pct < 1 ? " · <1 %" : ` · ${Math.round(pct)} %`;
      const tag = r.outcome === "VIOLATES" ? "  ✗ S_gen < 0" : r.outcome === "NOT_JUDGED" ? "  not judged" : "";
      return `${fmt(r.exDestroyedKW ?? 0)} ${U}${share}${tag}`;
    }),
    textposition: "outside" as const,
    cliponaxis: false,
    hovertext: ordered.map((r) =>
      `${r.unit} (${r.type})<br>exergy destroyed ${fmt(r.exDestroyedKW ?? 0)} ${U}`
      + `<br>S_gen ${formatSig(r.sGenWperK, 4)} W/K (tolerance ${formatSig(r.toleranceWperK, 3)})`
      + (r.efficiency !== null ? `<br>exergetic efficiency ${(100 * r.efficiency).toFixed(1)} %` : "")
      + `<br>${r.outcome === "NOT_JUDGED" ? "NOT JUDGED" : r.outcome}${r.reason ? " — " + r.reason : ""}`),
    hoverinfo: "text" as const,
    showlegend: false,
  }];

  const verdict = surface.violates > 0
    ? `✗ ${surface.violates} unit(s) VIOLATE the second law (S_gen < 0)`
    : `second law holds in ${surface.holds} unit(s)`
      + (surface.notJudged > 0 ? `, ${surface.notJudged} not judged` : "");
  const plantSgen = plant && Number.isFinite(plant.sGenWperK)
    ? `  ·  plant S_gen ${formatSig(plant.sGenWperK, 4)} W/K${plant.outcome === "NOT_JUDGED" ? " (judged units only)" : ""}` : "";
  const title =
    `Second law — exergy destroyed by unit (T0 · S_gen${surface.T0_K !== null ? `, T0 = ${formatSig(surface.T0_K, 5)} K` : ""})`
    + (plant?.exDestroyedKW != null ? `  ·  plant ${fmt(plant.exDestroyedKW)} ${U}` : "")
    + (plant?.efficiency != null ? `  ·  exergetic efficiency ${(100 * plant.efficiency).toFixed(1)} %` : "")
    + plantSgen
    + `  ·  ${verdict}`;
  const unjudged = bars.filter((r) => r.exDestroyedKW === null);
  const unjudgedNote = unjudged.length === 0 ? ""
    : "<br>Not drawn (not judged by the engine): "
      + unjudged.map((r) => `${r.unit}${r.reason ? " — " + r.reason : ""}`).join("; ") + ".";
  const note = "The top bar is where the plant wastes the most useful energy: start there.  "
    + "S_gen = Σ(F s)out − Σ(F s)in − Σ Q/T is a LOWER bound (each heat at the temperature that favours the unit), "
    + "so a negative S_gen is a definite violation.  Shares are of the drawn units' total.  Same rows: Reports > Second law and exergy."
    + unjudgedNote;

  return (
    <Plot
      data={data}
      layout={{
        ...darkLayout,
        title: { text: title, font: { ...darkLayout.font, size: 12 } },
        margin: { l: 220, r: 140, t: 48, b: unjudged.length > 0 ? 92 : 70 },
        bargap: 0.25,
        annotations: [{
          xref: "paper", yref: "paper", x: 0, y: unjudged.length > 0 ? -0.18 : -0.14, xanchor: "left",
          text: note, showarrow: false, align: "left",
          font: { ...darkLayout.font, size: 10 },
        }],
        xaxis: { ...darkLayout.xaxis, title: { text: `exergy destroyed [${U}]` }, rangemode: "tozero" },
        yaxis: { ...darkLayout.yaxis, automargin: true, tickfont: { ...darkLayout.font, size: 12 } },
      }}
      config={PLOT_CONFIG}
      style={{ width: "100%", height: "100%" }}
      useResizeHandler
    />
  );
}
