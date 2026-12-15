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
  C751b: the three-scale figure of the step "State functions and path
  quantities: d and delta", on the engine's golden rows.
  Defects each would catch: a path colour that differs between the legend and
  the diagram (the reader cannot follow a path across panels); a Q or an
  entropy change shown in the figure that differs from the example's; a count
  that is not 2^N; an animation that runs under reduced motion; a level
  count that does not double with the box.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { StateFunctionScales } from "../src/ui/methods/StateFunctionScales.js";
import { StateFunctionExample } from "../src/ui/methods/StateFunctionExample.js";
import { arrangements, twoPaths } from "../src/ui/methods/stateFunctionFacts.js";
import {
  PATH1_COLOR, PATH2_COLOR, ENTROPY_COLOR, arrangement, drawLevels, levelsBelow, omega,
} from "../src/ui/methods/stateFunctionScales.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CASE = "tutorials/props/thermo/stateFunction01_two_paths_ideal_gas";
function goldenRun(): RunResult {
  const rows = new Map<string, number>();
  for (const l of readFileSync(join(REPO, CASE, "expected"), "utf-8").split("\n")) {
    const m = /^(\w+)\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
    if (m) rows.set(`${m[1]} ${m[2]} ${m[3]}`, Number(m[4]));
  }
  return { operationResults: ["A", "C1", "B", "C2", "D", "E"].map((name) => ({
    name, diagnostics: Object.fromEntries(["T", "P", "H_real", "S_real"].map((k) => [k, rows.get(`diag ${name} ${k}`)])),
  })) } as unknown as RunResult;
}
const run = goldenRun();
const html = (reduced?: boolean, r: RunResult | null = run): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(StateFunctionScales, { run: r, reducedMotion: reduced })));
const g5 = (v: number): string => String(Number(v.toPrecision(5)));

describe("C751b three panels, one colour per meaning", () => {
  const h = html(false);
  it("has the three panels and the legend", () => {
    for (const k of ["macro", "molecular", "quantum"]) expect(h).toContain(`data-panel="${k}"`);
    expect(h).toContain('data-legend="path1"');
  });
  it("draws each path in the colour of its legend swatch, entropy in its own", () => {
    expect(PATH1_COLOR).not.toBe(PATH2_COLOR);
    expect(new Set([PATH1_COLOR, PATH2_COLOR, ENTROPY_COLOR]).size).toBe(3);
    const stroke = (key: string) => [...h.matchAll(new RegExp(`data-path="${key}"[^>]*`, "g"))].map((m) => m[0]);
    const legendOf = (key: string) => new RegExp(`data-legend="${key}"[\\s\\S]*?stroke="([^"]+)"`).exec(h)![1];
    for (const [key, c] of [["path1", PATH1_COLOR], ["path2", PATH2_COLOR]] as const) {
      expect(legendOf(key)).toBe(c);
      expect(stroke(key).length).toBe(2); // P-v and T-s
      for (const s of stroke(key)) expect(s).toContain(`stroke="${c}"`);
    }
    expect(legendOf("entropy")).toBe(ENTROPY_COLOR);
    expect(h).toContain(`data-marker="Ts"`);
  });
  it("shows the engine's Q and entropy change, equal to the example's", () => {
    const p = twoPaths(run)!;
    expect(h).toContain(`Q = ${g5(p.path1[1]!.Q)} J/mol`); // path 1 final leg C1 -> B
    expect(h).toContain(`Δs(A → B) = ${g5(p.dS1)} J/(mol K)`);
    expect(h).toContain(`Q = ${g5(p.Q1)} J/mol`);
    expect(h).toContain(`Q = ${g5(p.Q2)} J/mol`);
    const ex = renderToStaticMarkup(createElement(MantineProvider, null,
      createElement(StateFunctionExample, { run, busy: false, err: null })));
    expect(ex).toContain(`>${String(Number(p.Q1.toPrecision(6)))}<`);
    expect(ex).toContain('data-card="state-function-scales"');
  });
  it("counts 2^N: N = 4 gives 16 arrangements, each distinct", () => {
    expect(omega(4)).toBe(16);
    expect(new Set(Array.from({ length: 16 }, (_, k) => arrangement(4, k).join(""))).size).toBe(16);
    expect(h).toContain("2<sup>4</sup> = 16");
    expect(h).toContain("arrangement 1 of 16");
    const a = arrangements(run)!;
    expect(h).toContain(`(s(D) − s(A)) / ln 2 = ${g5(a.ratio)} J/(mol K)`);
  });
  it("doubles the levels when the box doubles and merges them when it is large", () => {
    expect(levelsBelow(16, 2)).toBe(2 * levelsBelow(16, 1));
    expect(drawLevels(16, 1, 190).band).toBeNull();
    expect(drawLevels(16, 64, 190).band).not.toBeNull();
    expect(h).toContain("data-level");
  });
  it("runs no animation under reduced motion and says so", () => {
    const r = html(true);
    expect(r).toContain('data-animated="no"');
    expect(r).toContain('data-reduced-motion="yes"');
    expect(r).toMatch(/<button[^>]*disabled=""(?:(?!<\/button>)[\s\S])*Animate/);
    expect(html(false)).toContain('data-reduced-motion="no"');
  });
  it("is accessible: every figure has a label", () => {
    expect((h.match(/<svg[^>]*role="img"[^>]*aria-label=/g) ?? []).length).toBe(5);
  });
  it("waits for the engine instead of inventing numbers", () => {
    const e = html(false, null);
    expect(e).toContain("waiting for the engine run");
  });
});
