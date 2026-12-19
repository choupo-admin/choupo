// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C672 G6: the glass-column chapter on the site.  Defects each test would have caught: a chapter missing
// from its family or ahead of the entry chapter; a theory link to a label the guide lacks; a page that
// renders blank without WebGL2 (no fallback); a tool whose declared geometry drifted from the case's
// hydraulics block (the 3D drawing then shows a column the engine did not rate).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_FAMILIES, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import { GLASS_CASES, GLASS_THEORY_LABEL, GlassColumnTool, type GlassCase } from "../src/ui/methods/GlassColumnTool.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string): string => readFileSync(join(HERE, "..", "..", rel), "utf-8");

function fixture(file: string, unit: string): RunResult {
  const fx = JSON.parse(readFileSync(join(HERE, "fixtures", file), "utf-8"));
  return {
    status: "done", log: "", convergence: [], kpis: { [unit]: fx.kpis },
    profiles: [{ unit, xAxis: fx.profile.xAxis, columns: fx.profile.columns, markers: fx.profile.markers }],
    columnParts: { [unit]: fx.columnParts },
    streams: Object.entries(fx.streams).map(([name, s]) => ({ name, role: name === "feed" ? "feed" : "product", ...(s as object) })),
  } as unknown as RunResult;
}
const PILOT = fixture("c672_column36_glass_pilot.json", "column36");
const INDUSTRIAL = fixture("c672_column35_glass_column.json", "column35");

const draw = (r: RunResult | null, initial: GlassCase = "pilot"): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
    createElement(GlassColumnTool as FC<{ result?: RunResult | null; initial?: GlassCase }>, { result: r, initial }))));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("wiring", () => {
  it("is a live tool of Distillation, right after the entry chapters (the system, then the flash)", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "glass-column")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(GLASS_THEORY_LABEL);
    expect(familyOf("glass-column")?.id).toBe("distillation");
    const fam = METHOD_FAMILIES.find((x) => x.id === "distillation")!;
    //  C674 (2026-12-13): the column as a system is the FIRST chapter, the flash its second
    expect(fam.steps[0]!.tool).toBe("column-system");
    expect(fam.steps[1]!.tool).toBe("flash-operating-line");
    expect(fam.steps[2]!.tool).toBe("glass-column");
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${GLASS_THEORY_LABEL}}`);
  });
  it("the declared geometry equals the case's hydraulics block", () => {
    for (const k of Object.keys(GLASS_CASES) as GlassCase[]) {
      const c = GLASS_CASES[k];
      const dict = read(`tutorials/${c.witness.replace("steady/", "steady/")}/system/flowsheetDict`);
      const num = (key: string): number => Number(new RegExp(`${key}\\s+([0-9.eE+-]+);`).exec(dict)![1]);
      expect(c.hyd.diameter_m).toBe(num("diameter"));
      expect(c.hyd.traySpacing_m).toBe(num("traySpacing"));
      expect(c.hyd.weirHeight_m).toBe(num("weirHeight"));
      expect(c.hyd.downcomerAreaFraction).toBe(num("downcomerAreaFraction"));
    }
  });
});

describe("one case at a time (review 2026-12-18, 3.1 / B1)", () => {
  //  the selector changes at once and the run answers later: a result computed for the OTHER case
  //  must never sit under the selected case's name (two quick switches and an interrupted run leave
  //  exactly this state: selection != the unit of the result in hand)
  it("pilot selected, industrial result in hand: no number, figure or duty of the industrial column", () => {
    const h = text(draw(INDUSTRIAL, "pilot"));
    expect(h).toContain("Pilot glass column: computing");
    expect(h).toContain("Computing Pilot glass column");
    expect(h).not.toContain("15 stages, benzene");
    expect(h).not.toContain("1328");
    expect(h).not.toContain("column35");
    expect(h).toContain("pending");
  });
  it("industrial selected, pilot result in hand: the same, in the other direction", () => {
    const h = text(draw(PILOT, "industrial"));
    expect(h).toContain("Industrial column (15 stages): computing");
    expect(h).not.toContain("10 stages, benzene");
    expect(h).not.toContain("column36");
  });
  it("name, numbers and figure agree when the result belongs to the selection", () => {
    const hp = draw(PILOT, "pilot"), hi = draw(INDUSTRIAL, "industrial");
    expect(text(hp)).toContain("Pilot glass column: 10 stages");
    expect(hp).toContain("data-glass-column=\"column36\"");
    expect(text(hi)).toContain("Industrial column (15 stages): 15 stages");
    expect(hi).toContain("data-glass-column=\"column35\"");
    expect(hp).not.toContain("data-computing");
  });
});

describe("the page", () => {
  it("renders the pilot from its run: title, sections, the selector and the engine's stage count", () => {
    const h = text(draw(PILOT));
    expect(h).toContain("The glass column: a distillation column seen from inside");
    for (const s of ["What the view shows", "Reading a plate", "The three modes",
      "What the engine computed and what is illustrative", "A steady state, animated"]) expect(h).toContain(s);
    expect(h).toContain("Pilot glass column");
    expect(h).toContain("Industrial column (15 stages)");
    expect(h).toContain("10 stages");
  });
  it("renders the industrial column from its run", () => {
    expect(text(draw(INDUSTRIAL, "industrial"))).toContain("15 stages, benzene and toluene");
  });
  it("without WebGL2 the SVG figure is drawn, with the kit's fallback line", () => {
    const html = draw(PILOT);
    expect(html).toContain("<svg");
    expect(html).toMatch(/aria-label="[^"]*[Cc]olumn/);
    expect(text(html)).toMatch(/WebGL|3D/);
  });
  it("says which parts are illustrative and that the motion animates a steady state", () => {
    const h = text(draw(PILOT));
    expect(h).toContain("froth");
    expect(h).toContain("steady state");
    expect(h).toContain("not a start-up");
  });
  it("without a run it says so instead of drawing", () => {
    expect(text(draw(null))).toContain("did not run");
  });
});
