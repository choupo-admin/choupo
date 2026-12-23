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
  The approach-to-equilibrium chapter (handbook form, C535), pinned where it
  would rot silently.

  The chapter states one thing first: a plus sign is conservative for an
  exothermic reaction only.  A chapter that loses it keeps its layout and
  drops its reason, and no gate anywhere can notice.

  The rest pins the claims that are ABOUT THE ENGINE and therefore go false
  when the engine moves: the separation (chemistry shifted, state not), the
  three caveats being the engine's own, and the two absences named rather than
  implied.

  AND IT PINS THE TOOL'S ONE PIECE OF ARITHMETIC.  `verdictOf` is the whole of
  the TypeScript on that page -- one comparison of two engine numbers under a
  direction the witness declares -- so it is the only thing there a unit test
  can reach at all.  The engine runs in a browser; nothing here runs it.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  APPROACH_LIMITS, APPROACH_OPENING, APPROACH_QUIZ, APPROACH_STEPS,
} from "../src/ui/methods/approachToEquilibriumLesson.js";
import {
  APPROACH_WITNESSES, approachOverrides, thermicityOf, verdictOf,
  engineSignOf,
  DT_KNOB,
} from "../src/ui/methods/ApproachToEquilibriumTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const TOOL_SRC = readFileSync(
  new URL("../src/ui/methods/ApproachToEquilibriumTool.tsx", import.meta.url),
  "utf-8");
const LESSON_SRC = readFileSync(
  new URL("../src/ui/methods/approachToEquilibriumLesson.ts", import.meta.url),
  "utf-8");

/** Line breaks are LAYOUT; asserting through them makes a re-wrap look like a
 *  changed claim. */
const prose = (s: string): string => s.replace(/\s+/g, " ").trim();

const step = (n: number) => APPROACH_STEPS.find((s) => s.n === n)!;
const all = (n: number): string => {
  const s = step(n);
  return prose([s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step)].join(" "));
};

describe("the Gibbs-reactor approach chapter", () => {
  it("has eight sections, numbered without a gap", () => {
    expect(APPROACH_STEPS).toHaveLength(8);
    expect(APPROACH_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("opens with a summary that names the approach and its sign rule", () => {
    const o = prose(APPROACH_OPENING);
    expect(o).toContain("minimizes the Gibbs energy");
    expect(o).toContain("the engine assigns the sign");
    expect(o).toContain("enthalpy, the saturation pressure and the energy balance stay at the physical T");
  });

  it("states the minimization, its element-potential form and the species list", () => {
    expect(all(1)).toContain("minimizes the {@gibbs-energy|Gibbs energy}");
    expect(all(1)).toContain("The species list is the only kinetic statement");
    expect(prose(step(1).formula!)).toContain(String.raw`A\,n = b`);
    expect(prose(step(1).derivation!.map((d) => d.eq ?? "").join(" ")))
      .toContain(String.raw`\ln\frac{y_i P}{P_0}`);
  });

  it("places the model by the data available, not by the date", () => {
    const s = all(2);
    expect(s).toContain("The data available, not the date of the project");
    expect(s).toContain("licensor");
  });

  it("keeps the two temperatures apart, names the function and the plant reading", () => {
    const f = prose(step(3).formula!);
    expect(f).toContain(String.raw`n_\mathrm{eq}(T + \Delta T,\; P)`);
    expect(f).toContain(String.raw`h_i(T,\, P)`);
    expect(all(3)).toContain(
      "enthalpy, Psat and the energy balance stay at the physical T");
    expect(all(3)).toContain("gibbsMethod/ElementPotential.cpp");
    expect(all(3)).toContain("the textbook definition of the approach".replace("the", "The"));
  });

  it("states the sign rule and that a plus sign is conservative for an exothermic reaction only", () => {
    const s = all(4);
    expect(s).toContain("A plus sign is conservative for an exothermic reaction only");
    expect(s).toContain("declares temperatureApproach as a magnitude");
    expect(s).toContain("the engine assigns the direction");
    expect(s).toMatch(/steam reforming/);
    const f = prose(step(4).formula!);
    expect(f).toContain(String.raw`\Delta H_\mathrm{rxn} < 0`);
    expect(f).toContain(String.raw`\Delta T > 0`);
    expect(f).toContain(String.raw`\Delta H_\mathrm{rxn} > 0`);
    expect(f).toContain(String.raw`\Delta T < 0`);
  });

  it("carries the three restrictions the engine prints, all three", () => {
    const s = all(5);
    expect(s).toContain("The approach is empirical");
    expect(s).toContain("The approach is global");
    expect(s).toContain("At high pressure the approach absorbs missing fugacity corrections");
    expect(s).toMatch(/opposite/i);
    expect(s).toContain("gibbs10_ammonia_fugacity");
  });

  it("cites the primary source of every claim taken from outside", () => {
    expect(all(3)).toContain(
      "Johnson Matthey, Guide to Approach-to-Equilibrium, flyer, c. 2020");
    expect(all(6)).toContain("doi:10.1002/cctc.202400890");
    expect(all(5)).toContain("obtained by setting the case's fugacityModel to idealGas");
  });

  it("separates the temperature approach from the fractional approach and the effectiveness factor", () => {
    const s = all(6);
    expect(s).toContain("The two are not interchangeable");
    expect(s).toContain("pellet effectiveness factor");
    expect(s).toContain("CatalystPellet.cpp");
  });

  it("gives every equation a where-list", () => {
    for (const s of APPROACH_STEPS)
      if (s.formula)
        expect(s.where?.length, `step ${s.n} has a formula and no glosses`)
          .toBeGreaterThan(0);
  });

  it("addresses no reader: no second person in the chapter's strings", () => {
    const strings = [
      APPROACH_OPENING,
      ...APPROACH_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((x) => x.means)]),
      ...APPROACH_LIMITS.flatMap((l) => [l.title, l.body]),
      ...APPROACH_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback]),
    ].join(" ");
    expect(strings).not.toMatch(/\byou(r|rs|rself)?\b/i);
    const userText = TOOL_SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(userText).not.toMatch(/\byou(r|rs|rself)?\b/i);
    expect(LESSON_SRC.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/\byou(r|rs|rself)?\b/i);
  });

  it("cites no engine line number", () => {
    expect(LESSON_SRC.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/\.(cpp|H):\d+/);
  });
});

describe("the two sections of 2026-10-02 (DEV.md C29)", () => {
  it("says N Gibbs beds in series are one Gibbs reactor, with the measurement", () => {
    const s = all(7);
    expect(s).toContain("Gibbs beds in series");
    expect(s).toContain("no volume and no path");
    expect(s.match(/\b0\.1917\b/g)?.length, "one value, four digits, for the three beds and for the one reactor").toBe(2);
    expect(s).not.toMatch(/\b0\.\d{5,}/);
    expect(s).toContain("ammoniaReactor04_kineticSizing");
    const f = prose(step(7).formula!);
    expect(f).toContain(String.raw`A\,n_k &= A\,n_\mathrm{feed} = b`);
    expect(f).toContain(String.raw`n_\mathrm{eq}\big(T_N + \Delta T`);
  });

  it("gives each published approach with its source, and none without one", () => {
    const s = all(8);
    expect(s).toContain("US 5,352,428");
    expect(s).toContain("US 11,591,215 B2");
    expect(s).toContain("US 3,666,682");
    expect(s).toContain("preferably 1 C. to 10 C.");
    expect(s).toContain("most preferably between 5 and 20");
    expect(s).toContain("a 50 F. approach to the apparent equilibrium");
    expect(s).toContain("Methanol synthesis: no value is given");
  });
});

describe("what the chapter declines to claim", () => {
  it("states that the figure runs the case twice and declares no approach", () => {
    const l = APPROACH_LIMITS.find((x) => x.id === "two-runs-not-one")!;
    expect(prose(l.body)).toContain("does not write temperatureApproach into a dictionary");
  });

  it("bounds the equivalence to an ideal-gas package, in the limits", () => {
    const l = APPROACH_LIMITS.find((x) => x.id === "exact-only-for-an-ideal-gas")!;
    expect(prose(l.body)).toContain("fugacityModel idealGas");
    expect(prose(l.body)).toContain("gibbsGasSolve in GibbsMethod.cpp");
  });

  it("states that no value of the approach in the figure is fitted to a measurement", () => {
    const l = APPROACH_LIMITS.find((x) => x.id === "no-number-here-is-calibrated")!;
    expect(prose(l.body)).toContain("fitted to no measurement");
  });

  it("titles every limit by a noun phrase and keeps the ids", () => {
    expect(APPROACH_LIMITS.map((l) => l.id)).toEqual([
      "two-runs-not-one", "exact-only-for-an-ideal-gas", "global-only",
      "no-number-here-is-calibrated", "equilibrium-is-not-the-only-shortfall", "readout-verdict",
    ]);
    for (const l of APPROACH_LIMITS) expect(l.title).not.toMatch(/[.?]$/);
  });

  it("keeps the five problems and their ids", () => {
    expect(APPROACH_QUIZ.map((q) => q.id)).toEqual([
      "species-list", "why-early", "where-dt", "three-beds", "calibrated-eos"]);
  });
});

describe("the tool's one piece of arithmetic", () => {
  it("calls ΔT = 0 the same question, whichever direction is good", () => {
    expect(verdictOf(0.3, 0.3, 0, true)).toBe("equilibrium");
    expect(verdictOf(0.3, 0.2, 0, false)).toBe("equilibrium");
  });

  it("reads a product mole fraction FALLING as short of equilibrium", () => {
    //  The shift witness: y_CO2 falls as the evaluation temperature rises, so
    //  a positive approach under-predicts.  These are the engine's own
    //  published values at 800 K and 850 K.
    expect(verdictOf(0.33590768315, 0.317590043863, 50, true)).toBe("short");
    //  and the same pair the other way round is the reactor beating
    //  equilibrium, which is what the OTHER direction does to an exothermic
    //  reaction -- the one the engine never takes and this panel shows only
    //  on request.
    expect(verdictOf(0.33590768315, 0.354, -50, true)).toBe("beyond");
  });

  it("inverts for a metric where LESS is more converted", () => {
    //  The reformer witness: y_CH4 is unconverted feed.  A POSITIVE approach
    //  lowers the slip, which is the reactor beating equilibrium -- the exact
    //  mistake the page exists to make visible.
    expect(verdictOf(0.0024289965616, 0.000698983877988, 50, false))
      .toBe("beyond");
    expect(verdictOf(0.0024289965616, 0.0942344102656, -50, false))
      .toBe("short");
  });

  it("reads the thermicity off the engine's duty sign, not off a name", () => {
    //  GibbsReactor::solve (kpis_["Q_kW"]) -- Q_kW is heat ADDED to hold T.
    expect(thermicityOf(-3.44038833106)).toBe("exothermic");   // shift at 800 K
    expect(thermicityOf(57.7812038582)).toBe("endothermic");   // reformer, 1000 K
    expect(thermicityOf(0)).toBe("thermally neutral");
    expect(thermicityOf(null)).toBeNull();
  });

  it("derives the sign the ENGINE assigns from the thermicity and nothing else", () => {
    //  The same rule as GibbsReactor::approachDirection: exothermic -> T + |dT|,
    //  endothermic -> T - |dT|, undecidable -> null (the engine then takes +
    //  and announces the default).
    expect(engineSignOf(thermicityOf(-3.44))).toBe("positive");
    expect(engineSignOf(thermicityOf(57.78))).toBe("negative");
    expect(engineSignOf(thermicityOf(0))).toBeNull();
  });

  it("offers no negative magnitude, because the engine refuses one", () => {
    //  A slider whose floor is below zero would teach a declaration the
    //  engine rejects by name (GibbsReactor.cpp:338-349).
    expect(DT_KNOB.min).toBe(0);
    expect(DT_KNOB.label).toMatch(/magnitude/);
  });

  it("moves the feed temperature with the reactor, and asserts the unit", () => {
    //  Both halves matter.  A feed left behind makes Q_kW carry sensible heat
    //  and its SIGN stops being the thermicity (measured: the shift reactor at
    //  1200 K with an 800 K feed reports +2.04 kW and is exothermic).  The
    //  unit assertion is methodRun's refusal channel: the substitution keeps
    //  the declared unit and replaces only the number.
    const ov = approachOverrides(900);
    expect(ov).toEqual([
      { file: "system/flowsheetDict", key: "T", value: 900, unit: "K" },
      { file: "0/feed", key: "T", value: 900, unit: "K" },
    ]);
  });
});

describe("the witnesses, and why they are these two", () => {
  it("pairs one exothermic and one endothermic Gibbs case", () => {
    expect(APPROACH_WITNESSES.map((w) => w.witness)).toEqual([
      "steady/gibbs/gibbs01_water_gas_shift",
      "steady/gibbs/gibbs02_steam_reforming",
    ]);
    //  Opposite directions of goodness is the whole point of the pair: the
    //  same slider, the same verdict rule, opposite wanted signs.
    expect(APPROACH_WITNESSES.map((w) => w.moreIsMoreConverted))
      .toEqual([true, false]);
  });

  it("starts each witness at its own case temperature", () => {
    //  A slider left behind on a witness swap runs the second case at the
    //  first one's condition, silently.
    for (const w of APPROACH_WITNESSES) {
      expect(w.T0).toBeGreaterThanOrEqual(w.Tmin);
      expect(w.T0).toBeLessThanOrEqual(w.Tmax);
    }
    expect(APPROACH_WITNESSES.map((w) => w.T0)).toEqual([800, 1000]);
  });

  it("records the measured equivalence rather than asserting it", () => {
    //  The header carries the two comparisons that were run against the native
    //  binary before the page was written.  They are the evidence for the
    //  central claim of the interactive, and a header that loses them leaves
    //  the claim standing on nothing.
    const h = prose(TOOL_SRC);
    expect(h).toContain("temperatureApproach 50 at 800 K y_CO = "
      + "0.182409956137");
    expect(h).toContain("temperatureApproach 50 at 1000 K y_CH4 = "
      + "0.000698983877988");
    expect(h).toContain("0.280059 against 0.281596");
  });
});

describe("the registry entry", () => {
  it("is live, shelved under reaction engineering, and says what it teaches", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "approach-to-equilibrium")!;
    expect(e.status).toBe("live");
    expect(e.discipline).toBe("Reaction engineering");
    expect(e.kind).toBe("notes");
    expect(prose(e.teaches)).toMatch(/exothermic/i);
  });
});
