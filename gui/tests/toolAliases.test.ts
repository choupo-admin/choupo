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

  Old tool addresses (C535).  TOOL_ALIASES maps a renamed tool's old id to its
  current id: every alias resolves to a live tool, no alias shadows a live id,
  and the boot reads `?tool=<old id>` as the new tool.
\*---------------------------------------------------------------------------*/

import { afterEach, describe, expect, it, vi } from "vitest";

import { METHOD_TOOLS, TOOL_ALIASES, bootChapter, bootTool, resolveToolId } from "../src/ui/methods/registry";

const live = new Set(METHOD_TOOLS.filter((m) => m.status === "live").map((m) => m.id as string));
const all = new Set(METHOD_TOOLS.map((m) => m.id as string));

describe("TOOL_ALIASES", () => {
  it("every alias resolves to a live tool", () => {
    for (const [old, now] of Object.entries(TOOL_ALIASES)) expect(live.has(now), `${old} -> ${now}`).toBe(true);
  });
  it("no alias shadows a registered id", () => {
    for (const old of Object.keys(TOOL_ALIASES)) expect(all.has(old), old).toBe(false);
  });
  it("an alias points at a current id, never at another alias", () => {
    for (const now of Object.values(TOOL_ALIASES)) expect(now in TOOL_ALIASES, now).toBe(false);
  });
  it("resolveToolId maps an old id and leaves any other id alone", () => {
    const t = { oldId: "new-id" };
    expect(resolveToolId("oldId", t)).toBe("new-id");
    expect(resolveToolId("mccabe", t)).toBe("mccabe");
    expect(resolveToolId("constructor", t)).toBe("constructor");
    expect(resolveToolId(null, t)).toBeNull();
  });
});

describe("the boot reads an old address", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("?tool=<old id> boots the current tool, and &step= follows", () => {
    for (const [old, now] of Object.entries(TOOL_ALIASES)) {
      vi.stubGlobal("window", { location: { search: `?workspace=methods&tool=${old}&step=limits` } });
      expect(bootTool(), old).toBe(now);
      expect(bootChapter(), old).toBe("limits");
    }
  });
});
