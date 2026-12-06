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
  limiting-reactant (DEV.md 4c, C30): the lesson's claims, and the one piece
  of arithmetic the tool does -- the closed form of step 3 -- checked against
  the component balances it was derived from and against the numbers step 4
  quotes from the green ammonia case.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  LIMITING_LIMITS, LIMITING_OPENING, LIMITING_QUIZ, LIMITING_STEPS,
} from "../src/ui/methods/limitingReactantLesson.js";
import {
  AMMONIA, epsilonBound, LimitingReactantTool, purgeLoop, purgeFromSlider,
} from "../src/ui/methods/LimitingReactantTool.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const prose = (s: string): string => s.replace(/\s+/g, " ").trim();
const step = (n: number) => LIMITING_STEPS.find((s) => s.n === n)!;
const all = (n: number): string => {
  const s = step(n);
  return prose([s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step)].join(" "));
};

describe("the lesson", () => {
  it("has six steps, numbered without a gap", () => {
    expect(LIMITING_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("separates the fresh-feed ratio from the reactor-inlet ratio", () => {
    const f = prose(step(1).formula!);
    expect(f).toContain(String.raw`r_\mathrm{f}`);
    expect(f).toContain(String.raw`r_\mathrm{in}`);
    //  C150 R18: the balance ties the fresh ratio to the extent and the
    //  losses; it is not FREE, but it is not removed from the design either.
    expect(all(2)).toContain("ties");
    expect(all(2)).toContain("together");
    expect(all(2)).toContain("already specified");
    expect(all(2)).not.toContain("not a design variable");
  });

  it("states the closed form and its steady-state bound", () => {
    const f = prose(step(3).formula!);
    expect(f).toContain(String.raw`r_\mathrm{in} &= \nu \left( 1 + \varepsilon\,\frac{D}{p} \right)`);
    expect(f).toContain(String.raw`\varepsilon &\ge -\,\frac{p\,(1 - X)}{D}`);
  });

  it("quotes the ammonia loop as MEASURED, with both runs", () => {
    const s = all(4);
    expect(s).toContain("3.579");
    expect(s).toContain("3.522");
    expect(s).toContain("3.0003");
    expect(s).toContain("4409.559");
  });

  it("gives each heuristic its source, and names what was not read back", () => {
    const s = all(5);
    expect(s).toContain("US 2,734,906");
    expect(s).toContain("EP 0 873 291 B1");
    expect(s).toContain("was not read back online");
  });

  it("states the four limits by their quantity", () => {
    expect(LIMITING_LIMITS.map((l) => l.id)).toEqual(
      ["one-reaction", "non-selective-purge", "no-kinetics", "one-witness"]);
  });
});

describe("the purge-loop arithmetic", () => {
  it("returns a stoichiometric inlet for a stoichiometric fresh feed", () => {
    const r = purgeLoop(3, 0, 0.35, 0.002)!;
    expect(r.rIn).toBeCloseTo(3, 12);
  });

  it("closes the B balance: fresh = consumed + purged", () => {
    for (const [eps, X, p] of [[1e-4, 0.35, 0.002], [-1e-3, 0.5, 0.05],
                               [0.02, 0.2, 0.01]] as const) {
      const r = purgeLoop(3, eps, X, p)!;
      const consumed = 3 * X * r.aInPerFresh;
      const fresh = 3 * (1 + eps);
      expect(consumed + r.bLostFraction * fresh).toBeCloseTo(fresh, 12);
    }
  });

  it("the typed ammonia numbers are the committed golden's (inlet ratio and conversion)", () => {
    const g = readFileSync(new URL("../../tutorials/plant/ammoniaPEQ_baseCase/expected", import.meta.url), "utf-8");
    //  Since C440 the converter is three kinetic beds; each bed publishes the
    //  conversion of its OWN inlet N2 and H2, so the loop's inlet ratio is the
    //  first bed's 3 X_N2 / X_H2 (the reaction consumes them 1 : 3) and the
    //  per-pass N2 conversion is the product of the three bed survivals.
    const v = (u: string, k: string): number =>
      Number(new RegExp(`kpi\\s+CONVERTER\\.${u}\\s+${k}\\s+(\\S+)`).exec(g)![1]);
    const rIn = 3 * v("Bed1", "X_N2") / v("Bed1", "X_H2");
    const X = 1 - (1 - v("Bed1", "X_N2")) * (1 - v("Bed2", "X_N2")) * (1 - v("Bed3", "X_N2"));
    expect(rIn.toFixed(3)).toBe("3.579");
    expect(X.toFixed(3)).toBe("0.336");
    expect(all(4)).toContain(rIn.toFixed(3));
    expect(AMMONIA.X.toFixed(3)).toBe(X.toFixed(3));
    expect(String(AMMONIA.rInCase)).toBe(rIn.toFixed(3));
  });

  it("reproduces step 4's predicted shift of 0.051 for the ammonia loop", () => {
    const r = purgeLoop(3, 1e-4, 0.336, 0.002)!;
    expect(r.rIn - 3).toBeCloseTo(0.0506, 3);
  });

  it("excludes a steady state for a fresh feed too short of B for the conversion", () => {
    expect(purgeLoop(3, -0.01, 0.35, 0.002)).toBeNull();
    expect(purgeLoop(3, -1e-4, 0.35, 0.002)).not.toBeNull();
  });

  it("maps the logarithmic purge slider", () => {
    expect(purgeFromSlider(-3)).toBeCloseTo(0.001, 15);
  });
});

describe("the plant balance and the recorded run", () => {
  it("closes step 2's balance at the ammonia point: xi + L_A = 1 and nu xi + L_B = nu (1 + eps)", () => {
    const a = purgeLoop(AMMONIA.nu, AMMONIA.eps, AMMONIA.X, AMMONIA.p)!;
    expect(a.xi + a.lossA).toBeCloseTo(1, 12);
    expect(AMMONIA.nu * a.xi + a.lossB).toBeCloseTo(AMMONIA.nu * (1 + AMMONIA.eps), 12);
  });

  it("the bound is the exact limit of the closed form", () => {
    const b = epsilonBound(0.35, 0.002);
    expect(purgeLoop(3, b + 1e-9, 0.35, 0.002)).not.toBeNull();
    expect(purgeLoop(3, b - 1e-6, 0.35, 0.002)).toBeNull();
  });

  it("the recirculation ratio of step 6 is r_in / (nu X) - 1 at the recorded point", () => {
    const a = purgeLoop(3, 1e-4, 0.336, 0.002)!;
    expect(a.rhoB).toBeCloseTo(a.rIn / (3 * 0.336) - 1, 12);
    expect(AMMONIA.rInCase / (3 * AMMONIA.X) - 1).toBeCloseTo(2.55, 2);
  });

  it("step 4 and the quiz quote the case's inlet ratio and the same let-down and purge ratios", () => {
    const q = LIMITING_QUIZ.find((x) => x.id === "ammonia-loop")!;
    expect(q.q).toContain(String(AMMONIA.rInCase));
    expect(q.feedback).toContain("2.75");
    expect(q.feedback).toContain("3.87");
    expect(all(4)).toContain("2.75");
    expect(all(4)).toContain("3.87");
  });
});

describe("the chapter as drawn", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(OriginWordsProvider, { value: "words" }, createElement(LimitingReactantTool))));
  const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  const h4 = [...html.matchAll(/<h4[^>]*>(.*?)<\/h4>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'"));

  it("draws the six sections in order, then Problems, then the limits", () => {
    expect(h4).toEqual([...LIMITING_STEPS.map((s) => s.title), "Problems", "Limits and sources"]);
    expect(html).toContain("data-handbook-opening");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-waits-for-prediction");
  });

  it("puts the figure and its controls before the first section's text", () => {
    expect(html.indexOf("data-ratio-figure")).toBeGreaterThan(html.indexOf("data-handbook-opening"));
    expect(html.indexOf("data-ratio-figure")).toBeLessThan(html.indexOf(LIMITING_STEPS[0]!.body.slice(0, 40)));
  });

  it("draws the four examples, each with an origin mark", () => {
    for (let n = 1; n <= 4; n++) {
      const at = html.indexOf(`data-example="${n}"`);
      expect(at, `Example ${n} is not drawn`).toBeGreaterThan(0);
      expect(html.slice(at, at + 2500)).toContain("data-origin=");
    }
  });

  it("keeps the section keys short enough to be whole titles", () => {
    for (const s of LIMITING_STEPS) expect(chapterSlug(s.title).length).toBeLessThan(80);
  });

  it("addresses no reader: no second person in the strings of the chapter", () => {
    const src = [
      LIMITING_OPENING,
      ...LIMITING_STEPS.map((s) => [s.title, s.body, s.note ?? "", ...(s.derivation ?? []).map((d) => d.step),
        ...(s.where ?? []).map((w) => w.means)].join(" ")),
      ...LIMITING_QUIZ.map((q) => [q.q, ...q.options, q.feedback].join(" ")),
      ...LIMITING_LIMITS.map((l) => l.title + " " + l.body),
      text,
    ].join(" ");
    expect(src).not.toMatch(/\b(you|your|yours|yourself)\b/i);
    expect(src).not.toMatch(/\b(try|notice|watch|imagine|raise)\b/i);
  });
});

describe("the registry entry", () => {
  it("is live, a lesson, on the reaction-engineering shelf", () => {
    const e = METHOD_TOOLS.find((t) => t.id === "limiting-reactant")!;
    expect(e.status).toBe("live");
    expect(e.kind).toBe("notes");
    expect(e.discipline).toBe("Reaction engineering");
  });
});
