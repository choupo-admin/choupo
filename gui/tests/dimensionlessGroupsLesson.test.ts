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
  dimensionlessGroupsLesson -- the chapter "Dimensionless groups: ratios of
  mechanisms" (C721, slice G1a): the module loads, its nine steps are in
  order, and each of the thirteen concepts of the design has its home on the
  step the design names, with the terms that keep the person Reynolds and the
  author Schmidt-Traub out of the marks.

  The defect it would have caught: a group used in nine chapters with no home
  to link to (C719 finding F3), or a home whose terms catch a person's name.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import { buildConceptIndex } from "../src/ui/methods/conceptIndex.js";
import { DIMENSIONLESS_LIMITS, DIMENSIONLESS_OPENING, DIMENSIONLESS_STEPS } from "../src/ui/methods/dimensionlessGroupsLesson.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

/** concept id -> the title of the step that is its home (design section 2, D2). */
const HOMES: Readonly<Record<string, string>> = {
  "kinematic-viscosity": "Three diffusivities with one unit",
  "thermal-diffusivity": "Three diffusivities with one unit",
  "reynolds-number": "Reynolds number: inertia against viscous diffusion",
  "prandtl-number": "Prandtl, Schmidt and Lewis numbers: ratios of properties",
  "schmidt-number": "Prandtl, Schmidt and Lewis numbers: ratios of properties",
  "lewis-number": "Prandtl, Schmidt and Lewis numbers: ratios of properties",
  "peclet-number": "Péclet number: convection against diffusion",
  "nusselt-number": "Nusselt, Sherwood and Stanton numbers: a coefficient made dimensionless",
  "sherwood-number": "Nusselt, Sherwood and Stanton numbers: a coefficient made dimensionless",
  "stanton-number": "Nusselt, Sherwood and Stanton numbers: a coefficient made dimensionless",
  "chilton-colburn-analogy": "The analogy between heat and mass transfer",
  "biot-number": "Biot number: resistance inside against resistance outside",
  "damkohler-number": "Damköhler number: reaction against transport",
};

describe("C721 G1a the chapter dimensionless-groups", () => {
  it("is a live tool, the entry of its node, with nine numbered steps", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "dimensionless-groups");
    expect(t?.status).toBe("live");
    expect(DIMENSIONLESS_OPENING.length).toBeGreaterThan(100);
    expect(DIMENSIONLESS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(new Set(DIMENSIONLESS_STEPS.map((s) => s.title)).size).toBe(9);
    expect(DIMENSIONLESS_LIMITS.length).toBeGreaterThan(0);
  });

  it("is the home of the thirteen concepts, each on its step", () => {
    const idx = buildConceptIndex();
    for (const [id, title] of Object.entries(HOMES)) {
      const c = idx.byId.get(id);
      expect(c?.tool, id).toBe("dimensionless-groups");
      expect(c?.title, id).toBe(title);
    }
    expect(idx.all.filter((c) => c.tool === "dimensionless-groups").length).toBe(Object.keys(HOMES).length);
    expect(idx.byId.get("pi-theorem")?.tool).toBe("correlation-simplicity");
  });

  it("keeps the person and the author out of the terms: every group name carries its word number", () => {
    const idx = buildConceptIndex();
    for (const id of Object.keys(HOMES)) {
      const c = idx.byId.get(id)!;
      if (!id.endsWith("-number")) continue;
      for (const t of c.terms) expect(t.toLowerCase(), `${id}: ${t}`).toContain("number");
    }
    const colburn = idx.byId.get("chilton-colburn-analogy")!;
    expect(colburn.not).toContain("Colburn's equation");
  });

  it("types no value of a property or of the engine: no digit in the steps outside a formula", () => {
    for (const s of DIMENSIONLESS_STEPS) {
      const prose = [s.body, s.note ?? ""].join(" ").replace(/\\\(.*?\\\)/g, "");
      expect(/\d/.test(prose), `${s.title}: a digit in the prose`).toBe(false);
    }
  });
});
