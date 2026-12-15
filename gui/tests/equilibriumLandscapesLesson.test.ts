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
  The equilibrium-landscapes chapter (C535, handbook form), pinned where it
  would rot silently.

  What the chapter is held to: the sign the engine assigns is PER CELL and
  read from the feed's OVERALL thermicity, so that a minor endothermic
  product inside an exothermic feed is moved BEYOND its equilibrium; the
  biological routes carry no hydrogen feed, and the temperature approach does
  not transfer to an enzyme.  The rest pins the claims ABOUT THE ENGINE that
  go false when the engine moves, the witnesses' identities, the tool's
  arithmetic (grouping, an argmax over two sets of engine numbers, a slope, a
  tally read off the run's own diagnostics) and the form: a handbook chapter,
  with no second person in any string the reader sees.  The engine runs in a
  browser; nothing here runs it.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  LANDSCAPE_LIMITS, LANDSCAPE_OPENING, LANDSCAPE_QUIZ, LANDSCAPE_STEPS,
} from "../src/ui/methods/equilibriumLandscapesLesson.js";
import {
  CONTRAST_ANCHORS, FIXATION_WITNESS, LANDSCAPE_DT_KNOB, LANDSCAPE_WITNESSES,
  ROUTE_ROWS, SRK_CONTRAST, approachOverride, curvesOf, largestPressureSpread, largestShift,
  routeKey, signedAt, slopeAt, tallyOf, tallyWord, valueAt, type Curve,
} from "../src/ui/methods/EquilibriumLandscapesTool.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import type { GibbsMapData } from "../src/ui/plotting/gibbsMapCsv.js";

const TOOL_SRC = readFileSync(
  new URL("../src/ui/methods/EquilibriumLandscapesTool.tsx", import.meta.url),
  "utf-8");
const LESSON_SRC = readFileSync(
  new URL("../src/ui/methods/equilibriumLandscapesLesson.ts", import.meta.url),
  "utf-8");

/** Line breaks are LAYOUT; asserting through them makes a re-wrap look like a
 *  changed claim. */
const prose = (s: string): string => s.replace(/\s+/g, " ").trim();

const step = (n: number) => LANDSCAPE_STEPS.find((s) => s.n === n)!;
const all = (n: number): string => {
  const s = step(n);
  return prose([s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step)].join(" "));
};

describe("the equilibrium-landscapes chapter", () => {
  it("has six sections, numbered without a gap, each titled by its quantity", () => {
    expect(LANDSCAPE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(LANDSCAPE_STEPS.map((s) => chapterSlug(s.title))).toEqual([
      "equilibrium-composition-by-gibbs-minimisation",
      "effect-of-temperature-and-pressure-on-the-equilibrium",
      "temperature-approach",
      "local-slope-of-the-equilibrium-curve",
      "global-direction-of-the-approach-and-a-minor-product",
      "standard-gibbs-energy-of-three-routes-to-ammonia",
    ]);
  });

  it("opens on the Gibbs minimisation and the two permitted metrics, and names the ban", () => {
    const t = stripConceptMarks(all(1));
    expect(t).toContain("minimises the Gibbs energy of the mixture subject to the element balances");
    expect(t).toContain("element-potential kernel");
    expect(t).toContain("mole fraction");
    expect(t).toContain("element yield");
    expect(t).toContain("A species conversion is refused by name where the species is also produced");
    expect(prose(LANDSCAPE_OPENING)).toContain("minimum Gibbs energy under the element balances");
  });

  it("reads the shape off two signs: thermicity and mole change", () => {
    const t = all(2);
    expect(t).toContain("van 't Hoff");
    expect(t).toContain("fewer moles is favoured by pressure");
    expect(t).toContain("the curves of all pressures coincide");
    expect(t).toContain("supersaturated, condenses it");
    expect(step(2).formula).toContain("K_y");
  });

  it("says the sign is decided PER CELL from the feed's overall thermicity, and where the chemistry is shifted", () => {
    const t = all(3);
    expect(t).toContain("decided at every cell");
    expect(t).toContain("GibbsReactor::approachDirection");
    expect(t).toContain("overall");
    expect(t).toContain("T' = T + s|\\Delta T|");
    expect(t).toContain("vapour pressures and the enthalpy at \\(T\\)");
    expect(t).toContain("refused if negative");
    expect(t).toContain("deltaT_K");
    expect(t).toContain("one home, TemperatureApproach.H");
  });

  it("makes the local slope the reason one magnitude means different things", () => {
    const t = all(4);
    expect(t).toContain("local slope");
    expect(t).toContain("horizontal displacement");
    expect(t).toContain("a vertical distance");
  });

  it("states the global direction on thermal NO and calls it a property of a single-number model", () => {
    const t = all(5);
    expect(t).toContain("global");
    expect(t).toContain("minor product");
    expect(t).toContain("more NO than the true equilibrium");
    expect(t).toContain("a property of a single-number model, not a finding about flames");
    expect(t).toContain("Zeldovich");
  });

  it("carries NO hydrogen feed on the biological routes and says what transfers to an enzyme", () => {
    const t = all(6);
    expect(t).toContain("carry no hydrogen feed");
    expect(t).toContain("24 electrons");
    expect(t).toContain("6 electrons per N");
    expect(t).toContain("What transfers from the converter to an enzyme");
    expect(t).toContain("The temperature approach does not transfer");
    expect(t).toContain("batchReactor or dynamicCSTR");
    const f = step(6).formula!;
    expect(f).toContain("C6H12O6(s) + 4 N2 + 6 H2O(l) -> 6 CO2 + 8 NH3");
    expect(f).toContain("N2 + 3 H2O(l) -> 2 NH3 + 3/2 O2");
    expect(f).not.toMatch(/C6H12O6[^&]*H2 /);
  });

  it("quotes the engine's refusals", () => {
    const t = all(6);
    expect(t).toContain("a gibbsMap with glucose beside the gases refused");
    expect(t).toContain("heat of sublimation");
    const l = prose(LANDSCAPE_LIMITS.map((x) => x.body).join(" "));
    expect(l).toContain("h_formation liquid leg needs liquidHeatCapacity");
    expect(l).toContain("the engine refuses a pressure outside the table by name");
  });

  it("gives every equation a where-list", () => {
    for (const s of LANDSCAPE_STEPS) {
      if (s.formula) expect(s.where?.length ?? 0, `step ${s.n}`).toBeGreaterThan(0);
    }
  });

  it("keeps the problems' ids and points each back to a section by title", () => {
    expect(LANDSCAPE_QUIZ.map((q) => q.id)).toEqual(
      ["kinetic-statement", "two-signs", "per-cell", "slope", "global-caveat"]);
    for (const q of LANDSCAPE_QUIZ) {
      expect(q.steps.every((n) => LANDSCAPE_STEPS.some((s) => s.n === n))).toBe(true);
      expect(q.feedback).not.toMatch(/\(step \d/);
    }
  });
});

describe("what the chapter declines to claim", () => {
  const limit = (id: string): string => prose(LANDSCAPE_LIMITS.find((l) => l.id === id)!.body);

  it("bounds every curve to the ideal-gas kernel", () => {
    expect(limit("ideal-gas-kernel")).toContain("ideal-gas Gibbs energy alone");
    expect(limit("ideal-gas-kernel")).toContain("fugacityModel idealGas");
  });

  it("names the one-condensable branch and the counted second branch", () => {
    const l = limit("gas-phase-metric");
    expect(l).toContain("one condensable species is supersaturated");
    expect(l).toContain("n_supersaturated_not_condensed");
    expect(l).toContain("which is not the equilibrium");
  });

  it("says the sugar route is asked at the datum by the witness's choice, glucose carrying a Cp", () => {
    const l = limit("biological-routes-at-the-datum-only");
    expect(l).toContain("298.15 K only");
    expect(l).toContain("liquidHeatCapacity (Kishore 1993");
    expect(l).toContain("with no heat capacity at all still refuses");
  });

  it("names the Gibbs reactors it left out and why, and each limit by a noun phrase", () => {
    expect(limit("the-survey-is-five-of-twenty-two")).toContain("the Claus furnace");
    for (const l of LANDSCAPE_LIMITS) {
      expect(l.title, l.id).not.toMatch(/[.:]$|\b(is|are|does|not)\b/);
    }
  });
});

describe("the form: a handbook chapter that addresses nobody", () => {
  const strings = [LESSON_SRC, TOOL_SRC];
  it("sets form handbook, with no lead, no prediction gate and no anchor tag", () => {
    expect(TOOL_SRC).toContain('form: "handbook"');
    expect(TOOL_SRC).not.toMatch(/\blead:/);
    expect(TOOL_SRC).not.toMatch(/gate\(|data-waits-for-prediction|predictions:/);
    expect(TOOL_SRC).not.toContain("LessonQuiz title=");
  });

  it("writes no second person in any literal of the page", () => {
    for (const src of strings) {
      const body = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(body).not.toMatch(/"[^"\n]*\b(you|your|yours|yourself)\b[^"\n]*"/i);
      expect(body).not.toMatch(/>[^<>{}\n]*\b(you|your|yourself)\b[^<>{}\n]*</i);
    }
  });

  it("heads its seven examples 'Example N' and draws the figure in the first block", () => {
    for (let n = 1; n <= 7; n++) expect(TOOL_SRC).toContain(`<Example n={${n}} title=`);
    expect(TOOL_SRC).toMatch(/pieces: \[bench\(figure\), \{ kind: "step", n: 1 \}, bench\(ex1\)\]/);
  });

  it("keeps every example title short enough that its chapter key is the whole title", () => {
    for (const m of TOOL_SRC.matchAll(/<Example n=\{(\d)\} title="([^"]+)"/g)) {
      const heading = `Example ${m[1]}. ${m[2]}`;
      expect(heading.length, heading).toBeLessThanOrEqual(80);
    }
  });
});

describe("the tool's arithmetic", () => {
  const data = (cells: [number, number, number, boolean][]): GibbsMapData => ({
    cells: cells.map(([T_K, P_Pa, metric, converged]) =>
      ({ T_K, P_Pa, deltaT_K: 0, converged, metric, x: {} })),
    Ts: [...new Set(cells.map((c) => c[0]))].sort((a, b) => a - b),
    Ps: [...new Set(cells.map((c) => c[1]))].sort((a, b) => a - b),
    species: [], solids: [], deltaT: 0,
  });

  it("groups converged cells by pressure, sorted by T, and drops the unconverged", () => {
    const c = curvesOf(data([
      [500, 1e5, 0.9, true], [400, 1e5, 0.95, true], [400, 1e6, 0.5, true],
      [500, 1e6, 0.4, false],
    ]));
    expect(c.map((x) => x.P_Pa)).toEqual([1e5, 1e6]);
    expect(c[0]!.T).toEqual([400, 500]);
    expect(c[0]!.v).toEqual([0.95, 0.9]);
    expect(c[1]!.T).toEqual([400]);          // the unconverged 500 K cell is gone
    expect(curvesOf(null)).toEqual([]);
  });

  it("finds, per pressure, the temperature where the shifted curve parts most", () => {
    //  Two engine curves, matched at (T, P); the argmax is a comparison and
    //  nothing else.  Values are the shape of the ammonia witness at 1 bar:
    //  the largest gap sits in the middle, where the slope is steepest.
    const base: Curve[] = [{ P_Pa: 1e5, T: [300, 400, 500, 600], v: [0.93, 0.50, 0.10, 0.02] }];
    const shifted: Curve[] = [{ P_Pa: 1e5, T: [300, 400, 500, 600], v: [0.90, 0.35, 0.06, 0.015] }];
    const s = largestShift(base, shifted);
    expect(s).toHaveLength(1);
    expect(s[0]!.T).toBe(400);
    expect(s[0]!.delta).toBeCloseTo(-0.15, 12);
    //  A pressure the shifted run lacks yields no row rather than a guess.
    expect(largestShift(base, [{ P_Pa: 1e6, T: [300], v: [0.9] }])).toEqual([]);
  });

  it("reads the engine's tally off the diagnostics and names the run in one word", () => {
    //  The keys are GibbsMapOp.cpp's own, present only when an approach was
    //  declared -- their absence means nothing was assigned.
    expect(tallyOf(undefined)).toBeNull();
    expect(tallyOf({ n_cells: 108 })).toBeNull();
    const exo = tallyOf({
      approachDirection_exothermicSolves: 111,
      approachDirection_endothermicSolves: 0,
      approachDirection_undeterminedSolves: 0,
    })!;
    expect(exo).toEqual({ exo: 111, endo: 0, undetermined: 0 });
    expect(tallyWord(exo)).toBe("exothermic");
    expect(tallyWord({ exo: 0, endo: 109, undetermined: 0 })).toBe("endothermic");
    expect(tallyWord({ exo: 60, endo: 40, undetermined: 1 })).toBe("mixed");
    expect(tallyWord({ exo: 0, endo: 0, undetermined: 3 })).toBeNull();
    expect(tallyWord(null)).toBeNull();
  });

  it("reads the slope of a curve by central differences and gives the cell's signed approach", () => {
    const c: Curve = { P_Pa: 1e5, T: [300, 320, 340, 360], v: [0.9, 0.7, 0.4, 0.3] };
    expect(slopeAt(c, 320)).toBeCloseTo((0.4 - 0.9) / 40, 12);   // central
    expect(slopeAt(c, 300)).toBeCloseTo((0.7 - 0.9) / 20, 12);   // one-sided at the end
    expect(slopeAt(c, 333)).toBeNull();
    expect(valueAt(c, 340)).toBe(0.4);
    expect(valueAt(c, 341)).toBeNull();
    const d: GibbsMapData = {
      cells: [{ T_K: 320, P_Pa: 1e5, deltaT_K: -25, converged: true, metric: 0.7, x: {} }],
      Ts: [320], Ps: [1e5], species: [], solids: [], deltaT: 0,
    };
    expect(signedAt(d, 320, 1e5)).toBe(-25);
    expect(signedAt(d, 330, 1e5)).toBeNull();
    expect(signedAt(null, 320, 1e5)).toBeNull();
  });

  it("finds the largest spread among the pressure curves, and none for a single curve", () => {
    const a: Curve = { P_Pa: 1e5, T: [300, 400], v: [0.5, 0.1] };
    const b: Curve = { P_Pa: 1e6, T: [300, 400], v: [0.6, 0.4] };
    const s = largestPressureSpread([a, b])!;
    expect(s.T).toBe(400);
    expect(s.spread).toBeCloseTo(0.3, 12);
    expect(largestPressureSpread([a])).toBeNull();
  });

  it("writes ONE dict scalar and asserts the bare unit every witness declares", () => {
    expect(approachOverride(50)).toEqual([
      { file: "system/propsDict", key: "temperatureApproach", value: 50, unit: "" },
    ]);
  });

  it("offers no negative magnitude, because the engine refuses one", () => {
    expect(LANDSCAPE_DT_KNOB.min).toBe(0);
    expect(LANDSCAPE_DT_KNOB.label).toMatch(/magnitude/);
  });

  it("keys the route table exactly as reactionGibbs names its diagnostics", () => {
    const r = ROUTE_ROWS.find((x) => x.rxn === "heterotrophic")!;
    expect(routeKey(r, "dG_kJ_mol")).toBe("heterotrophic_T298K_dG_kJ_mol");
    //  The rows that are NOT here are refusals the lesson quotes.
    expect(ROUTE_ROWS.some((x) => x.rxn === "heterotrophic" && x.T_K !== 298)).toBe(false);
    expect(ROUTE_ROWS.some((x) => x.rxn === "phototrophic" && x.T_K === 700)).toBe(false);
    expect(ROUTE_ROWS.filter((x) => x.rxn === "haberBosch").map((x) => x.T_K)).toEqual([298, 310, 700]);
  });
});

describe("the witnesses, and why they are these", () => {
  it("covers the table of the temperature-and-pressure section: five gibbsMap witnesses under props/gibbs", () => {
    expect(LANDSCAPE_WITNESSES.map((w) => w.witness)).toEqual([
      "props/gibbs/landscape01_ammonia_synthesis",
      "props/gibbs/landscape02_water_gas_shift",
      "props/gibbs/landscape03_steam_reforming",
      "props/gibbs/landscape04_methane_combustion",
      "props/gibbs/landscape05_thermal_no",
    ]);
    expect(LANDSCAPE_WITNESSES.map((w) => w.predicted.thermicity))
      .toEqual(["exothermic", "exothermic", "endothermic", "exothermic", "exothermic"]);
    //  The reforming metric is the UNCONVERTED feed, so less is more.
    expect(LANDSCAPE_WITNESSES.map((w) => w.moreIsMoreConverted))
      .toEqual([true, true, false, true, true]);
    //  Only thermal NO spans decades.
    expect(LANDSCAPE_WITNESSES.filter((w) => w.logAxis).map((w) => w.id)).toEqual(["no"]);
  });

  it("reads the contrast off the ammonia witness's anchors, gibbs10 and the fixation witness", () => {
    expect(CONTRAST_ANCHORS.ambient.key).toBe("metric_T25C_P1atm");
    expect(CONTRAST_ANCHORS.converter.key).toBe("metric_T427C_P197atm");
    expect(SRK_CONTRAST).toEqual({
      witness: "steady/gibbs/gibbs10_ammonia_fugacity", unit: "ammonia", kpi: "y_NH3",
    });
    expect(FIXATION_WITNESS).toBe("props/gibbs/landscape06_nitrogen_fixation_routes");
  });

  it("records the measured numbers in the header rather than asserting them", () => {
    //  The header carries what was run natively before the page was written;
    //  a header that loses them leaves the page standing on nothing.
    const h = prose(TOOL_SRC);
    expect(h).toContain("metric_T25C_P1atm 0.937894955707");
    expect(h).toContain("metric_T427C_P197atm 0.30011873919");
    expect(h).toContain("y_NH3 = 0.323866847046");
    expect(h).toContain("heterotrophic 298.15 K dG -165.284655706");
    expect(h).toContain("phototrophic 298.15 K dG 678.607668397");
    expect(h).toContain("haberBosch 700 K dG 54.2847022924");
    expect(h).toContain("h_formation liquid leg needs liquidHeatCapacity");
  });
});

describe("the registry entry", () => {
  it("is live and shelved under reaction engineering", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "equilibrium-landscapes")!;
    expect(e.status).toBe("live");
    expect(e.discipline).toBe("Reaction engineering");
    expect(e.kind).toBe("notes");
  });
});
