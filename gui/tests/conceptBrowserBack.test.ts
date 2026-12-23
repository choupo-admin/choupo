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
  C746 (C719 S6): the browser's Back button after a concept jump.  The real
  defect: the application's one popstate listener treats every history entry as
  a case-navigator snapshot, so a pushed entry would make Back reload the first
  case of the session.  Held here: a jump pushes ONE tagged entry; Back
  (popstate on the origin entry) pops the return stack and is consumed before
  the case navigator; the "Back to" line goes through the same entry; an
  isolated tab pushes nothing.  The environment has no DOM: window and history
  are stubbed by a small session-history model.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("plotly.js-cartesian-dist-min", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({ default: () => () => null }));

import {
  CONCEPT_JUMP_TAG, getMethodReturn, handleConceptPopstate, openMethodToolWithReturn,
  requestConceptBack, setConceptBackHook, clearMethodReturns, type MethodReturn,
} from "../src/ui/methods/registry.js";

const origin = (key: string): MethodReturn => ({
  tool: "mccabe", toolLabel: "Origin", key, title: key,
  scrollTop: 10, scrollerPath: [],
});

interface Fake { entries: unknown[]; idx: number; pushes: number }
function install(search: string, framed = false): Fake {
  const f: Fake = { entries: [{ pos: 3 }], idx: 0, pushes: 0 };
  const win: Record<string, unknown> = {
    location: { search, href: "http://x/" + search },
    history: {
      get state() { return f.entries[f.idx]; },
      pushState(s: unknown) { f.entries = f.entries.slice(0, f.idx + 1); f.entries.push(s); f.idx++; f.pushes++; },
      replaceState(s: unknown) { f.entries[f.idx] = s; },
      back() { if (f.idx > 0) { f.idx--; handleConceptPopstate(f.entries[f.idx]); } },
    },
  };
  win.self = win;
  win.top = framed ? {} : win;
  vi.stubGlobal("window", win);
  return f;
}

describe("concept jump and the browser's Back (C746)", () => {
  beforeEach(() => { clearMethodReturns(); setConceptBackHook(null); });
  afterEach(() => { vi.unstubAllGlobals(); clearMethodReturns(); });

  it("a jump pushes one tagged entry; Back pops the stack and is consumed", () => {
    // drain any depth left by an earlier test is not needed: modules are per file
    const f = install("");
    openMethodToolWithReturn(origin("a"), "mccabe", null);
    expect(f.pushes).toBe(1);
    expect((f.entries[f.idx] as Record<string, unknown>)[CONCEPT_JUMP_TAG]).toBe(true);
    expect(getMethodReturn()?.key).toBe("a");
    // the origin entry is the case navigator's: Back lands on { pos: 3 }
    const consumed = handleConceptPopstate(f.entries[0]);
    expect(consumed).toBe(true);                 // the case navigator never sees it
    expect(getMethodReturn()).toBeNull();        // the stack was popped
    expect(f.entries[0]).toEqual({ pos: 3 });    // navigator entry untouched
  });

  it("the Back-to line and the Back button consume the same entry", () => {
    const f = install("");
    const hook = vi.fn();
    setConceptBackHook(hook);
    openMethodToolWithReturn(origin("a"), "mccabe", null);
    expect(requestConceptBack()).toBe(true);     // through history.back()
    expect(f.idx).toBe(0);
    expect(hook).toHaveBeenCalledTimes(1);
    expect(requestConceptBack()).toBe(false);    // nothing outstanding: a second tap pops directly
    expect(handleConceptPopstate({ pos: 3 })).toBe(false); // a plain case entry reaches the navigator
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it("two jumps need two Backs", () => {
    const f = install("");
    openMethodToolWithReturn(origin("a"), "mccabe", null);
    openMethodToolWithReturn(origin("b"), "mccabe", null);
    expect(f.pushes).toBe(2);
    handleConceptPopstate(f.entries[1]);
    expect(getMethodReturn()?.key).toBe("a");
    handleConceptPopstate(f.entries[0]);
    expect(getMethodReturn()).toBeNull();
  });

  it("an isolated tab or a frame pushes nothing", () => {
    for (const [q, framed] of [["?case=x", false], ["?focus=u", false], ["?key=k", false], ["", true]] as const) {
      const f = install(q, framed);
      openMethodToolWithReturn(origin("a"), "mccabe", null);
      expect(f.pushes).toBe(0);
      expect(requestConceptBack()).toBe(false);
      vi.unstubAllGlobals();
      clearMethodReturns();
    }
  });

  it("the store's one popstate listener asks the registry before it reads the case stack", () => {
    const src = readFileSync(new URL("../src/state/store.ts", import.meta.url), "utf8");
    const listener = src.slice(src.indexOf('addEventListener("popstate"'));
    const ask = listener.indexOf("handleConceptPopstate(e.state)");
    expect(ask).toBeGreaterThan(0);
    expect(ask).toBeLessThan(listener.indexOf("s.navStack[pos]"));
  });
});
