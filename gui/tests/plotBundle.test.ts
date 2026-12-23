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
  Every kind of trace a figure asks for exists in the bundle the site ships.
  The defect it holds (2026-12-23): the bundle knew scatter, bar and pie, the
  What-if contour map, the correlation map of a fit and a plan view asked for
  contour and heatmap, and the three were not drawn, with no error (an unknown
  kind falls back to a scatter of its x and y).
\*---------------------------------------------------------------------------*/

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const KINDS = ["scatter", "scattergl", "bar", "pie", "histogram", "histogram2d", "heatmap", "contour", "box", "violin", "image",
  "scatterternary", "scatterpolar", "scatter3d", "surface", "mesh3d", "sankey", "indicator", "table", "waterfall", "funnel", "splom",
  "parcoords", "treemap", "sunburst", "candlestick", "ohlc", "carpet", "contourcarpet", "histogram2dcontour"];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

describe("the plotting bundle", () => {
  it("draws every kind of trace the figures ask for", () => {
    const wrapper = readFileSync(join(root, "src/ui/plotting/plotly.ts"), "utf-8");
    const name = /import Plotly from "([^"]+)"/.exec(wrapper)![1]!;
    const main = JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf-8")).main as string;
    const bundle = readFileSync(join(root, "node_modules", name, main), "utf-8");
    const asked = new Map<string, string>();
    for (const f of files(join(root, "src/ui"))) {
      const text = readFileSync(f, "utf-8");
      if (!/plotting\/plotly|\.\/plotly\.js/.test(text)) continue;
      for (const m of text.matchAll(/\btype: ?"([a-z0-9]+)"/g))
        if (KINDS.includes(m[1]!)) asked.set(m[1]!, f.slice(root.length + 1));
    }
    expect(asked.has("contour")).toBe(true);
    //  A kind the bundle does not know is drawn as a plain scatter.  For scattergl that is the same picture.
    const missing = [...asked].filter(([k]) => k !== "scattergl" && !bundle.includes(`name:"${k}"`));
    expect(missing).toEqual([]);
  });
});
