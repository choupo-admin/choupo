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
  The fold of the run summary and of the canvas panels: the default follows the
  width, the reader's answer wins and is kept, and a folded summary never hides
  a run that did not converge, a violated law or a failure.  The defect behind
  it: on a phone the two blocks took more than half of the screen, and the menu
  row squeezed nine tabs to one or two letters each.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ narrow: false, touch: false, state: {} as Record<string, unknown> }));
vi.mock("../src/ui/methods/methodsChrome.js", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useNarrowViewport: () => m.narrow, useCoarsePointer: () => m.touch,
}));
vi.mock("../src/state/store.js", () => ({
  useStore: Object.assign((sel: (s: unknown) => unknown) => sel(m.state), { getState: () => m.state }),
}));

import { DEFAULT_PREFS } from "../src/state/displayUnits.js";
import { loadPanelCollapsed, PANELS, savePanelCollapsed } from "../src/state/prefs.js";
import { violatedLaws } from "../src/case/secondLawSurface.js";
import { CanvasKeyHint } from "../src/ui/canvasChrome.js";
import { useFold } from "../src/ui/FoldButton.js";
import { fitsRow, widthBeside } from "../src/ui/methods/methodsChrome.js";
import { RunSummaryStrip } from "../src/ui/RunSummaryStrip.js";

const html = (el: JSX.Element) => renderToStaticMarkup(createElement(MantineProvider, null, el))
  .replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
const strip = () => html(createElement(RunSummaryStrip));

const LAWS = "law,severity,holds,violates,notJudged,verdict,numbers,reason,detail,value,band,scope,ref\n";
const run = (over: Record<string, unknown> = {}) => ({
  status: "done", log: "", converged: true, streams: [],
  advisories: Array.from({ length: 5 }, () => ({ category: "thermo", severity: "info", locus: "", message: "" })),
  ...over,
});
const show = (over: Record<string, unknown> = {}, runStatus = "done") => {
  m.state = { runResult: run(over), runStatus, displayPrefs: { ...DEFAULT_PREFS }, runReplay: null,
              replayCursor: null, setReplayCursor: () => undefined, setActiveWorkspace: () => undefined };
};

let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("window", { localStorage: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  } });
  m.narrow = false; m.touch = false; show();
});

describe("the default follows the width, the reader's answer wins", () => {
  const isOpen = (panel: typeof PANELS.runSummary | typeof PANELS.canvasPanels): boolean => {
    let open = false;
    const Probe = () => { [open] = useFold(panel); return null; };
    html(createElement(Probe));
    return open;
  };
  for (const panel of [PANELS.runSummary, PANELS.canvasPanels]) {
    it(`${panel.id}: open when wide, folded when narrow, nothing stored by looking`, () => {
      expect(isOpen(panel)).toBe(true);
      m.narrow = true;
      expect(isOpen(panel)).toBe(false);
      expect(kept.size).toBe(0);
    });
    it(`${panel.id}: a stored answer holds at either width`, () => {
      m.narrow = true; savePanelCollapsed(panel, false);
      expect(isOpen(panel)).toBe(true);
      m.narrow = false; savePanelCollapsed(panel, true);
      expect(isOpen(panel)).toBe(false);
    });
  }
  it("pressing the button flips the state and stores it, each block on its own key", () => {
    m.narrow = true;
    const Probe = () => { const [, toggle] = useFold(PANELS.runSummary); toggle.call(null); return null; };
    // a state update during a static render is ignored; the stored answer is what is read here
    try { html(createElement(Probe)); } catch { /* React stops a render that updates itself */ }
    expect(loadPanelCollapsed(PANELS.runSummary)).toBe(false);
    expect([...kept.keys()]).toEqual([PANELS.runSummary.collapsedKey]);
  });
});

describe("the run summary, hidden", () => {
  beforeEach(() => { savePanelCollapsed(PANELS.runSummary, true); });
  it("keeps the one line and the button, and drops the rest", () => {
    const t = strip();
    expect(t).toContain("Run complete: converged; 5 advisories.");
    expect(t).toContain('aria-expanded="false"');
    expect(t).toContain('aria-label="show the run summary"');
    expect(t).not.toContain("products");
    expect(t).not.toContain("Streams");
    expect(t).not.toContain("mantine-color-red");
  });
  it("a run that did not converge is said, in red", () => {
    show({ converged: false });
    expect(strip()).toContain("NOT converged");
    expect(strip()).toContain("mantine-color-red");
  });
  it("a law the engine says is violated stays on the line", () => {
    show({ csvFiles: { "reports/laws/summary.csv": LAWS
      + "secondLaw,ALARM,1,1,0,VIOLATES,x,,,,,,\nexergy,ALARM,1,1,0,VIOLATES,x,,,,,,\nmass,ALARM,1,0,0,HOLDS,x,,,,,,\n" } });
    expect(strip()).toContain('data-violated-law="second law"');
    expect(strip().match(/data-violated-law/g)).toHaveLength(1);
  });
  it("a failed run keeps the engine's reason and offers nothing to hide", () => {
    show({ log: "ERROR: no flash solution\n" }, "error");
    expect(strip()).toContain("ERROR: no flash solution");
    expect(strip()).toContain("Run failed");
    expect(strip()).not.toContain("data-fold");
  });
});

describe("the run summary, open", () => {
  it("is the full strip with a hide button", () => {
    const t = strip();
    expect(t).toContain("products");
    expect(t).toContain('aria-expanded="true"');
    expect(t).toContain('aria-label="hide the run summary"');
  });
});

describe("the engine's law verdicts", () => {
  it("no table, or only laws that hold: nothing is violated", () => {
    expect(violatedLaws(undefined)).toEqual([]);
    expect(violatedLaws({ "reports/laws/summary.csv": LAWS + "mass,ALARM,1,0,0,HOLDS,x,,,,,,\n" })).toEqual([]);
  });
  it("names the mass law when the engine says it is violated", () => {
    expect(violatedLaws({ "reports/laws/summary.csv": LAWS + "mass,ALARM,0,1,0,VIOLATES,x,,,,,,\n" })).toEqual(["mass"]);
  });
});

describe("the rest of the phone's chrome", () => {
  const hint = () => html(createElement(CanvasKeyHint,
    { legibility: "overview", keys: "F: fit view", touchKeys: "Pinch: zoom" }));
  it("the hint names keys with a mouse and gestures on a touch screen", () => {
    expect(hint()).toContain("F: fit view");
    expect(hint()).toContain("wheel");
    m.touch = true;
    expect(hint()).toContain("Pinch: zoom");
    expect(hint()).not.toContain("wheel");
    expect(hint()).not.toContain("F: fit view");
  });
  it("a top bar wider than the phone leaves no room, which is not 'unmeasured'", () => {
    expect(fitsRow(700, widthBeside(390, 410))).toBe(false);
    expect(fitsRow(700, widthBeside(0, 0))).toBe(true);
    expect(widthBeside(1366, 330)).toBe(1036);
  });
});
