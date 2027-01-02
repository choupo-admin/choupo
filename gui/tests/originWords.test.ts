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
  originWords -- the origin mark in the student's words (C535 S3, design
  section 4).  Kinds mode is today's rendering; words mode speaks the pilot
  family's phrases; `data-origin` is the same in both.
\*---------------------------------------------------------------------------*/

import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  OriginLegend, OriginMark, OriginWordsProvider,
  type EngineRun, type OriginKind, type OriginWordsMode,
} from "../src/ui/methods/origin.js";
import {
  ORIGIN_WORDS, STUDENT_WORDS_FAMILIES, originWordsMode,
} from "../src/ui/methods/originKinds.js";
import { METHOD_FAMILIES, METHOD_TOOLS } from "../src/ui/methods/registry.js";

type MarkProps = {
  of: OriginKind | readonly OriginKind[]; note?: string; run?: EngineRun;
  arithmetic?: string; assumed?: string; set?: readonly string[];
};

function html(mode: OriginWordsMode, props: MarkProps): string {
  return renderToStaticMarkup(
    createElement(MantineProvider, null,
      createElement(OriginWordsProvider, { value: mode },
        createElement(OriginMark, props))));
}
const text = (h: string): string => h.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const dataOrigin = (h: string): string => /data-origin="([^"]+)"/.exec(h)![1]!;

const LIVE: EngineRun = { mode: "live", case: "dryer04_two_rooms",
  responds: ["the humid room's humidity"] };
const REC: EngineRun = { mode: "recorded", case: "dryer04_two_rooms", commit: "a1b2c3d" };

describe("origin words: the pilot list", () => {
  it("Drying, Heat and Pressure and flow (the handbook families) are on, everything else is off", () => {
    expect(STUDENT_WORDS_FAMILIES).toEqual(["drying", "heat", "pressure-and-flow", "absorption-extraction", "adsorption", "distillation", "mixtures", "phase-equilibrium",
      // C674 S1: the nodes that took pages of the pilot families with them.
      "equations-of-state", "exergy", "energy-integration", "pure-fluids-cycles", "optimisation"]);
    expect(originWordsMode("drying")).toBe("words");
    for (const f of METHOD_FAMILIES) {
      expect(originWordsMode(f.id)).toBe(STUDENT_WORDS_FAMILIES.includes(f.id) ? "words" : "kinds");
    }
    expect(originWordsMode(null)).toBe("kinds");
  });
});

describe("origin words: kinds mode is today's mark", () => {
  it("prints the kind names and ignores the new props", () => {
    for (const k of ["engine", "page", "reference", "assumption", "simulation"] as const) {
      const plain = html("kinds", { of: k });
      const rich = html("kinds", { of: k, run: LIVE, arithmetic: "1 + 1 = 2",
        assumed: "75 %", set: ["x"] });
      expect(rich).toBe(plain);
      expect(text(plain)).toBe(`origin ${k}`);
      expect(dataOrigin(plain)).toBe(k);
    }
    expect(html("kinds", { of: ["engine", "page"], note: "n" }))
      .toBe(renderToStaticMarkup(createElement(MantineProvider, null,
        createElement(OriginMark, { of: ["engine", "page"], note: "n" }))));
    expect(html("kinds", { of: "engine" })).not.toContain("data-origin-words");
  });
});

describe("origin words: words mode speaks the student's words", () => {
  it("engine, live", () => {
    const t = text(html("words", { of: "engine", run: { ...LIVE, busy: true } }));
    expect(t).toContain("computed now by Choupo");
    expect(t).toContain("case dryer04_two_rooms, run in the browser");
    expect(t).toContain("changes with: the humid room's humidity");
    expect(t).toContain("updating");
  });
  it("engine, stored: told apart from live", () => {
    const t = text(html("words", { of: "engine", run: REC }));
    expect(t).toContain("stored result of case");
    expect(t).toContain("dryer04_two_rooms (engine a1b2c3d)");
    expect(t).toContain("does not change with the controls on this page");
    expect(t).not.toContain("computed now");
  });
  it("engine without a run is the neutral phrase", () => {
    expect(text(html("words", { of: "engine" }))).toContain(ORIGIN_WORDS.engine);
  });
  it("page: the arithmetic is a closed toggle, in place", () => {
    const h = html("words", { of: "page", arithmetic: "0.30 - 0.12 = 0.18 kg/kg" });
    expect(text(h)).toContain("see the arithmetic");
    expect(h).toContain("aria-expanded=\"false\"");
    expect(h).not.toContain("0.18 kg/kg");
  });
  it("reference and assumption", () => {
    expect(text(html("words", { of: "reference" }))).toContain("reference value");
    expect(text(html("words", { of: "assumption", assumed: "an efficiency of 75 %" })))
      .toContain("assumed: an efficiency of 75 %");
    expect(text(html("words", { of: "assumption", set: ["the humid room's humidity"] })))
      .toContain("set by the controls: the humid room's humidity");
    expect(text(html("words", { of: "simulation" }))).toContain("recorded simulation");
  });
  it("engine + assumption says it is computed from the controls", () => {
    const t = text(html("words", { of: ["engine", "assumption"], run: LIVE,
      set: ["the humid room's humidity"], assumed: "k_Y 0.05 kg/(m2 s)" }));
    expect(t).toContain("computed now by Choupo from the controls");
    expect(t).toContain("(the humid room's humidity)");
    expect(t).toContain("assumed: k_Y 0.05");
  });
  it("data-origin is identical in both modes", () => {
    const cases: MarkProps[] = [
      { of: "engine", run: LIVE }, { of: "engine", run: REC },
      { of: ["engine", "assumption"], run: LIVE, set: ["a"] },
      { of: "page", arithmetic: "x" }, { of: "reference" },
      { of: "assumption", assumed: "y" },
    ];
    for (const c of cases) expect(dataOrigin(html("words", c))).toBe(dataOrigin(html("kinds", c)));
  });
});

describe("origin words: the legend", () => {
  const legend = (mode: OriginWordsMode): string => renderToStaticMarkup(
    createElement(MantineProvider, null,
      createElement(OriginWordsProvider, { value: mode },
        createElement(OriginLegend, { origins: ["engine", "page", "assumption"] }))));
  it("words mode reads the phrases; kinds mode is today's", () => {
    expect(text(legend("words"))).toContain("On this page: computed by Choupo see the arithmetic assumed");
    expect(text(legend("kinds"))).toContain("The numbers on this page come from: engine page assumption");
  });
});

describe("origin words: source scans", () => {
  const root = new URL("../src", import.meta.url).pathname;
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx$/.test(e.name) ? [`${d}/${e.name}`] : []);
  const marks = (src: string): string[] => src.match(/<OriginMark\b[^>]*?(?:\/>|>)/gs) ?? [];

  it("every <OriginMark in the repository starts with of=", () => {
    const bad: string[] = [];
    for (const f of walk(root)) {
      for (const m of marks(readFileSync(f, "utf-8"))) {
        if (!/^<OriginMark\s+of=/.test(m)) bad.push(`${f}: ${m.slice(0, 60)}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("no mark has a prop named origin", () => {
    for (const f of walk(root)) {
      for (const m of marks(readFileSync(f, "utf-8"))) expect(m).not.toMatch(/\sorigin=/);
    }
  });
  it("the registry's Drying family is the one on the list", () => {
    const f = METHOD_FAMILIES.find((x) => x.id === "drying")!;
    for (const s of f.steps) expect(METHOD_TOOLS.some((t) => t.id === s.tool)).toBe(true);
  });
  // ENABLED BY S7: S3 owns the machinery, S6 and S7 add `run=` to the Drying
  // pages' engine marks.  Until then the pilot rule cannot hold.
  it("every engine mark in the Drying files carries run=", () => {
    const files = ["PsychroTool", "DryingCurveTool", "DryingCards", "DryerSelectionTool",
      "DryerArrangements", "DryerTestsCard", "WhyDidItNotDryTool"];
    const bad: string[] = [];
    for (const n of files) {
      const src = readFileSync(`${root}/ui/methods/${n}.tsx`, "utf-8");
      for (const m of marks(src)) {
        if (/^<OriginMark\s+of=(?:"engine"|\{\s*"engine"|\{\s*\[[^\]]*"engine")/.test(m) && !/\brun=/.test(m)) {
          bad.push(`${n}: ${m.slice(0, 80)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
