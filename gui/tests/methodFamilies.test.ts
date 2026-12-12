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

/* Choupo -- Copyright (C) Vítor Geraldes and the Choupo contributors; GPL-3.0-or-later.
 * C535 S5: the family data, its URL door and its row.  Defect caught: a tool in
 * two families, a chapter naming a dead tool, a door that opens nothing. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";
import { PathBar } from "../src/ui/methods/PathBar.js";
import {
  METHOD_FAMILIES, METHOD_TOOLS, bootTool, familyOf, goToEduToolsHome,
  setActiveMethodTool,
} from "../src/ui/methods/registry.js";

describe("method families", () => {
  it("a tool sits in at most one family, and every member is a live tool", () => {
    const seen = new Set<string>();
    for (const f of METHOD_FAMILIES) for (const s of f.steps) {
      expect(seen.has(s.tool)).toBe(false);
      seen.add(s.tool);
      expect(METHOD_TOOLS.find((m) => m.id === s.tool)?.status).toBe("live");
    }
  });
  it("familyOf answers", () => {
    expect(familyOf("why-did-it-not-dry")?.id).toBe("drying");
    for (const id of ["adsorption-isotherms", "batch-adsorption", "breakthrough", "lub-scaleup", "chromatography", "adsorbent-selection"] as const)
      expect(familyOf(id)?.id).toBe("adsorption");
    for (const id of ["flash-operating-line", "mccabe", "ponchon-savarit", "fug", "column-design", "feed-stage", "equilibrium-or-rate-based", "column-network"] as const)
      expect(familyOf(id)?.id).toBe("distillation");
    expect(familyOf("psychro")?.id).toBe("drying");
    for (const id of ["two-roots", "how-many-phases"] as const)
      expect(familyOf(id)?.id).toBe("phase-equilibrium");
    for (const id of ["four-ways-mixture", "local-composition", "unifac-theory", "database-to-parameters", "fitted-model-limits"] as const)
      expect(familyOf(id)?.id).toBe("mixtures");
    for (const id of ["what-is-exergy", "utilities-heat-quality", "entu", "pinch-composite", "merkel"] as const)
      expect(familyOf(id)?.id).toBe("heat");
  });
  it("the mixtures family URL opens the Models chapter, and Limits is its last", () => {
    const g = globalThis as { window?: unknown };
    const saved = g.window;
    g.window = { location: { search: "?workspace=methods&family=mixtures" } };
    try { expect(bootTool()).toBe("four-ways-mixture"); } finally { g.window = saved; }
    const ids = METHOD_FAMILIES.find((f) => f.id === "mixtures")!.steps.map((x) => x.tool);
    expect(ids[ids.length - 1]).toBe("fitted-model-limits");
  });
  it("the phase-equilibrium family URL opens the Roots chapter, the pure fluid before the mixture", () => {
    const g = globalThis as { window?: unknown };
    const saved = g.window;
    g.window = { location: { search: "?workspace=methods&family=phase-equilibrium" } };
    try { expect(bootTool()).toBe("two-roots"); } finally { g.window = saved; }
    const ids = METHOD_FAMILIES.find((f) => f.id === "phase-equilibrium")!.steps.map((x) => x.tool);
    expect(ids.indexOf("how-many-phases")).toBe(ids.indexOf("two-roots") + 1);
  });
  it("the drying family URL opens its first chapter, the balances of a dryer (C668)", () => {
    const g = globalThis as { window?: unknown };
    const saved = g.window;
    g.window = { location: { search: "?workspace=methods&family=drying" } };
    try { expect(bootTool()).toBe("drying-balance"); } finally { g.window = saved; }
  });
  it("the adsorption family URL opens the Isotherm chapter", () => {
    const g = globalThis as { window?: unknown };
    const saved = g.window;
    g.window = { location: { search: "?workspace=methods&family=adsorption" } };
    try { expect(bootTool()).toBe("adsorption-isotherms"); } finally { g.window = saved; }
  });
  it("the distillation family URL opens the Flash chapter", () => {
    const g = globalThis as { window?: unknown };
    const saved = g.window;
    g.window = { location: { search: "?workspace=methods&family=distillation" } };
    try { expect(bootTool()).toBe("flash-operating-line"); } finally { g.window = saved; }
  });
  it("Scale-up follows Bed in the adsorption family", () => {
    const ids = METHOD_FAMILIES.find((f) => f.id === "adsorption")!.steps.map((x) => x.tool);
    expect(ids.indexOf("lub-scaleup")).toBe(ids.indexOf("breakthrough") + 1);
  });
  it("Drying opens on the solid and its balances; the chart is the gas-side branch (C535 rollout, C668)", () => {
    const fam = METHOD_FAMILIES.find((f) => f.id === "drying")!;
    const ids = fam.steps;
    expect(ids.map((x) => x.tool)).toEqual(["drying-balance", "psychro", "which-towel-dries-first", "drying", "dryer-selection", "why-did-it-not-dry"]);
    expect(ids.map((x) => x.label)).toEqual(["Balances", "Gas-side chart", "Equilibrium", "Curve", "Selection", "Diagnosis"]);
    // C668: the family does not open on humid gas (a dryer under vacuum needs no chart).
    expect(fam.intro.startsWith("The water a wet solid gives up")).toBe(true);
    expect(/^Humid gas/.test(fam.intro)).toBe(false);
  });
  it("the row shows the five labels with the open one current", () => {
    setActiveMethodTool("why-did-it-not-dry");
    const h = renderToStaticMarkup(createElement(MantineProvider, null, createElement(PathBar)));
    for (const l of ["Balances", "Gas-side chart", "Equilibrium", "Curve", "Selection", "Diagnosis"]) expect(h).toContain(l);
    expect(h.match(/aria-current="page"/g)?.length).toBe(1);
    expect(h).toMatch(/data-family-chapter="why-did-it-not-dry"[^>]*aria-current="page"|aria-current="page"[^>]*data-family-chapter="why-did-it-not-dry"/);
    goToEduToolsHome();
  });
});
