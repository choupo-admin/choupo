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

/* The phone's first screen belongs to the page: on a narrow viewport the
 * family strip is one sideways-scrolling line of >= 40 px buttons, the caption
 * is not drawn, and the origin legend is its link only.  Desktop unchanged. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ narrow: false }));
vi.mock("../src/ui/methods/methodsChrome.js", async (orig) => ({
  ...(await orig<typeof import("../src/ui/methods/methodsChrome.js")>()),
  useNarrowViewport: () => state.narrow,
}));
// C674 S1: METHOD_FAMILIES is in tree order and its first family is now "How Choupo works", so the
// fixture names Drying (whose first chapter carries the "Water to remove" line this test reads).
vi.mock("../src/ui/methods/registry.js", async (orig) => {
  const m = await orig<typeof import("../src/ui/methods/registry.js")>();
  return { ...m, useActiveMethodTool: () => m.familyById("drying")!.steps[0]!.tool,
    useActivePath: () => undefined };
});

import { PathBar } from "../src/ui/methods/PathBar.js";
import { OriginLegend } from "../src/ui/methods/origin.js";
import { TeachesLine } from "../src/ui/MethodsWorkspace.js";
import { METHOD_TOOLS, familyById } from "../src/ui/methods/registry.js";

const render = (el: unknown): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, el as never));
const tool = METHOD_TOOLS.find((m) => m.id === familyById("drying")!.steps[0]!.tool)!;
const legend = (): string => render(createElement(OriginLegend, { origins: ["engine", "page"] }));
const line = (): string => render(createElement(TeachesLine,
  { tool, pageRef: { current: null } }));

describe("phone chrome (narrow viewport)", () => {
  it("narrow: one scrolling line, 40 px buttons, no caption, link-only legend", () => {
    state.narrow = true;
    const bar = render(createElement(PathBar));
    expect(bar).toContain("data-strip-scroll");
    expect(bar).toMatch(/flex-wrap:\s*nowrap/);
    expect(bar).toMatch(/overflow-x:\s*auto/);
    expect(bar).toContain("min-height:40px");
    expect(line()).not.toContain("Water to remove, the heat it takes");
    const lg = legend();
    expect(lg).toContain("what the origins mean");
    expect(lg).not.toContain("aria-label=\"origin: engine\"");
  });
  it("wide: the desktop layout is as before", () => {
    state.narrow = false;
    const bar = render(createElement(PathBar));
    expect(bar).not.toContain("data-strip-scroll");
    expect(bar).toMatch(/flex-wrap:\s*wrap/);
    expect(line()).toContain("Water to remove, the heat it takes");
    expect(legend()).toContain("aria-label=\"origin: engine\"");
  });
});
