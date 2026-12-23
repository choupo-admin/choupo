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

/*---------------------------------------------------------------------------*\
  C1032: "Used in: ..." under the section that explains a concept.  The real
  defect these hold: a list that disagrees with the generated link index, a
  chapter twice, or an empty line under a concept nobody links.  No DOM in the
  environment, so the render is static markup of a real section.
\*---------------------------------------------------------------------------*/

import fs from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("plotly.js-cartesian-dist-min", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({ default: () => () => null }));

import { buildConceptIndex, type ConceptIndex } from "../src/ui/methods/conceptIndex.js";
import { chapterOrder, usedIn } from "../src/ui/methods/conceptUsage.js";
import { LessonStepView, type LessonStep } from "../src/ui/methods/lessonStep.js";
import { UsedInLine, loadUsedIn } from "../src/ui/methods/UsedIn.js";

const html = (el: JSX.Element) => renderToStaticMarkup(createElement(MantineProvider, null, el))
  .replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");

const IDX = buildConceptIndex();
const GENERATED = JSON.parse(fs.readFileSync(new URL("../../generated/conceptLinks.json", import.meta.url), "utf8")) as
  { concepts: { id: string; tool: string; linkedFrom: { tool: string }[] }[] };

const unit = (tool: string, key: string, ...marks: string[]) =>
  ({ tool, key, prose: marks.map((m) => `a {@${m}|word}`) });
const FIXTURE = {
  byId: new Map([["x", { tool: "home" }], ["y", { tool: "home" }]]),
  units: [unit("c", "first", "x"), unit("c", "second", "y"), unit("home", "h", "x"), unit("a", "k", "y", "x"), unit("b", "z", "other")],
} as unknown as ConceptIndex;
const ORDER = ["a", "b", "home", "c"] as never;

describe("usedIn", () => {
  it("merges concepts, keeps the given order, once each, the home chapter left out", () => {
    expect(usedIn(FIXTURE, ["x", "y"], ORDER).map((u) => [u.tool, u.key])).toEqual([["a", "k"], ["c", "first"]]);
  });

  it("is empty for a concept nothing marks, and the line then draws nothing", () => {
    expect(usedIn(FIXTURE, ["nobody"], ORDER)).toEqual([]);
    expect(html(createElement(UsedInLine, { items: [] }))).not.toContain("data-used-in");
  });

  it("agrees with the generated link index for every concept", () => {
    const rank = new Map(chapterOrder().map((t, i) => [t, i]));
    for (const c of GENERATED.concepts) {
      const got = usedIn(IDX, [c.id]).map((u) => u.tool);
      const want = c.linkedFrom.map((l) => l.tool).filter((t) => t !== c.tool);
      expect([...got].sort(), c.id).toEqual(want.sort());
      expect(got, c.id).toEqual([...got].sort((a, b) => rank.get(a)! - rank.get(b)!));
    }
  });

  it("cuts at eight, with the rest behind one control", () => {
    const items = Array.from({ length: 11 }, (_, i) => ({ tool: `t${i}`, label: `Chapter ${i}`, key: "k" })) as never;
    const out = html(createElement(UsedInLine, { items }));
    expect(out.match(/data-used-in-link=/g)).toHaveLength(8);
    expect(out).toContain("and 3 more");
    const eight = html(createElement(UsedInLine, { items: (items as unknown[]).slice(0, 8) as never }));
    expect(eight).not.toContain("data-used-in-more");
  });
});

describe("a real section", () => {
  it("the two-film section ends with real links to the chapters that use it", async () => {
    const home = IDX.byId.get("two-film-model")!;
    const step = IDX.units.find((u) => u.tool === home.tool && u.key === home.key)!.row as unknown as LessonStep;
    const load = await loadUsedIn();
    const items = load(step.defines!.map((d) => d.id));
    expect(items.length).toBeGreaterThan(0);
    const out = html(createElement(LessonStepView, { step }));
    expect(out).toContain("Used in:");
    expect(out).toContain(`href="?workspace=methods&amp;tool=${items[0]!.tool}&amp;step=`);
    expect(items.map((u) => u.tool)).not.toContain(home.tool);
  });
});
