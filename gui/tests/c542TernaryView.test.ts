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
  C542 slice 3 -- the ternary map of a process case, as the GUI reads it.

  The fixture is an excerpt of the real files column23_extractive_ethanol_
  water_glycol wrote (postProcessing/ternary_ethanolWaterGlycol/map.csv and
  singular.csv, then the map's description).  The tests hold the GUI to what
  the engine wrote: the view is typed `ternary`, a residue curve breaks at
  the engine's blank row, each singular point meets its row of singular.csv
  (T, class, azeotrope), the corners are the engine's component names, and
  the traces carry the dashed lever, the stage markers and the star.
  The postDict keys `calibration` and `ternary` open their Theory sections.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { shapePostProcessing, type PostPlot } from "../src/case/postProcessing.js";
import { cornerNames, isTernaryMap, singularText, ternaryData } from "../src/case/ternaryView.js";
import { ternaryLayout, ternaryTraces } from "../src/ui/plotting/ternaryPlot.js";
import { postDictKeyOfView, postDictKeyTheoryLink } from "../src/case/modelDocs.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const fx = JSON.parse(readFileSync(join(__dirname, "fixtures/c542_column23_ternary_map.json"), "utf8"));

function item(): PostPlot {
  const block = shapePostProcessing({
    source: "", directory: "", references: [], defaults: [],
    items: [{ ...fx.item, series: fx.series.map((s: any) => ({ ...s, x: {}, y: {} })) }],
  });
  return block!.items[0] as PostPlot;
}

describe("ternary map view (C542)", () => {
  it("is typed ternary and recognised from the engine's op and name", () => {
    const it0 = item();
    expect(it0.type).toBe("ternary");
    expect(isTernaryMap(it0)).toBe(true);
    expect(isTernaryMap({ kind: "plot", op: "", name: "map" })).toBe(false);
  });

  it("reads the corners from the axis label", () => {
    expect(cornerNames(item().xAxis.label)).toEqual(["ethanol", "water", "ethyleneGlycol"]);
    expect(cornerNames("x")).toEqual(["top", "left", "right"]);
  });

  it("splits residue curves at the engine's blank row and keeps the stage path whole", () => {
    const d = ternaryData(item(), fx.mapCsv, fx.singularCsv);
    expect(d.curves.map((c) => c.x.length)).toEqual([3, 3]);
    expect(d.paths).toHaveLength(1);
    expect(d.paths[0]!.x).toHaveLength(6);
    expect(d.paths[0]!.x[0]).toBeCloseTo(0.499500494102, 12);
    expect(d.levers[0]!.x).toHaveLength(3);
    expect(d.outline.x).toHaveLength(4);
  });

  it("pairs each singular point with its row: T, class, azeotrope", () => {
    const d = ternaryData(item(), fx.mapCsv, fx.singularCsv);
    expect(d.singular).toHaveLength(4);
    const [eth, wat, gly, az] = d.singular;
    expect(eth).toMatchObject({ kind: 0, cls: "saddle", label: "ethanol" });
    expect(eth!.T).toBeCloseTo(351.4527, 3);
    expect(wat).toMatchObject({ kind: 0, cls: "saddle", label: "water" });
    expect(gly).toMatchObject({ kind: 0, cls: "stable node", label: "ethyleneGlycol" });
    expect(az).toMatchObject({ kind: 1, cls: "unstable node", label: "azeotrope ethanol+water" });
    expect(singularText(az!)).toBe("azeotrope ethanol+water, 351.3 K, unstable node");
  });

  it("draws without singular.csv: the points stay, T and class are not invented", () => {
    const d = ternaryData(item(), fx.mapCsv);
    expect(d.singular).toHaveLength(4);
    expect(d.singular.every((p) => p.T === null && p.cls === null)).toBe(true);
  });

  it("traces: thin curves with a gap, dashed lever, stage markers, azeotrope star, named corners", () => {
    const d = ternaryData(item(), fx.mapCsv, fx.singularCsv);
    const tr = ternaryTraces(d);
    const curves = tr.find((t) => t.name === "residue curves");
    expect(curves.x.filter((v: unknown) => v === null)).toHaveLength(1);
    expect(curves.line.width).toBeLessThan(1.2);
    expect(tr.find((t) => /lever/.test(t.name)).line.dash).toBe("dash");
    expect(tr.find((t) => /liquid/.test(t.name)).mode).toBe("lines+markers");
    const star = tr.find((t) => t.marker?.symbol === "star");
    expect(star.text[0]).toContain("azeotrope ethanol+water");
    const layout = ternaryLayout(d, { xaxis: {}, yaxis: {}, legend: {} });
    expect(layout.annotations.map((a: any) => a.text)).toEqual(
      ["<b>ethanol</b>", "<b>water</b>", "<b>ethyleneGlycol</b>"]);
    expect(layout.yaxis.scaleanchor).toBe("x");
  });
});

describe("postDict keys open their Theory sections (C541, C542)", () => {
  it("calibration and ternary", () => {
    expect(postDictKeyTheoryLink("calibration")).toContain(encodeURIComponent("sec:calibration-evidence"));
    expect(postDictKeyTheoryLink("ternary")).toContain(encodeURIComponent("sec:ternary-case-view"));
    expect(postDictKeyTheoryLink("views")).toBeNull();
  });
  it("tells a view's request from its op and name", () => {
    expect(postDictKeyOfView({ op: "ternary:ethanolWaterGlycol", name: "map" })).toBe("ternary");
    expect(postDictKeyOfView({ op: "unit_drum", name: "calibration_methanolWater_txy" })).toBe("calibration");
    expect(postDictKeyOfView({ op: "", name: "parity" })).toBeNull();
  });
  it("both labels are in the Theory Guide source", () => {
    const tex = readFileSync(join(__dirname, "../../docs/theoryGuide.tex"), "utf8");
    expect(tex).toContain("\\label{sec:calibration-evidence}");
    expect(tex).toContain("\\label{sec:ternary-case-view}");
    expect(readdirSync(join(__dirname, "fixtures")).length).toBeGreaterThan(0);
  });
});
