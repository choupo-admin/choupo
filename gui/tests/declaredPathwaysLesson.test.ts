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
  The declared-pathways lesson (commission C11): what it must say, what it
  must decline to say, and the tool's one piece of arithmetic.

  The engine runs in a browser; nothing here runs it.  What a unit test CAN
  hold is the page's claims against the witness it names -- the witness file
  is read from the tree, so a lesson that described a different reaction
  list than the case declares fails here -- and the override paths the
  sliders write, which must land on the slots the witness declares.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  PATHWAYS_LIMITS, PATHWAYS_OPENING, PATHWAYS_QUIZ, PATHWAYS_STEPS,
} from "../src/ui/methods/declaredPathwaysLesson.js";
import {
  DECLARED_REACTIONS, DT_KNOB, PATHWAY_COLUMNS, PATHWAYS_WITNESS,
  T_KNOB, pathwaysOverrides, sideOf,
} from "../src/ui/methods/DeclaredPathwaysTool.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const read = (rel: string): string =>
  readFileSync(new URL(`../../tutorials/${PATHWAYS_WITNESS}/${rel}`,
    import.meta.url), "utf-8");

const FLOWSHEET = read("system/flowsheetDict");
const FEED = read("0/feed");
const REACTIONS = read("constant/reactions");

/** Line breaks are LAYOUT; asserting through them makes a re-wrap look like
 *  a changed claim. */
const prose = (s: string): string => s.replace(/\s+/g, " ").trim();

const step = (n: number) => PATHWAYS_STEPS.find((s) => s.n === n)!;
const all = (n: number): string => {
  const s = step(n);
  return prose([s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step)].join(" "));
};

describe("the declared-pathways lesson", () => {
  it("has five steps, numbered without a gap", () => {
    expect(PATHWAYS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
  });

  it("sets SPECIES against REACTIONS, the two questions of step 1", () => {
    const s = all(1);
    expect(s).toContain("A Gibbs reactor is specified by the candidate species");
    expect(s).toContain("An equilibrium reactor is specified by a list of reaction names");
    const f = prose(step(1).formula!);
    expect(f).toContain(String.raw`A\,n = b`);
    expect(f).toContain(String.raw`n = n_0 + \nu^{\top}\xi`);
  });

  it("counts the independent reactions from the witness's own species", () => {
    //  R = N - rank(A): six species over three elements, three reactions,
    //  and the witness's `complete` reactor must declare exactly three.
    expect(prose(step(2).formula!)).toContain("6 - 3 = 3");
    const complete = FLOWSHEET.match(
      /name\s+complete;[\s\S]*?reactions\s*\(([^)]*)\)/);
    expect(complete?.[1]?.trim().split(/\s+/)).toEqual(
      ["methanolSynthesis", "waterGasShift", "methanation"]);
  });

  it("names the exclusion the witness actually makes", () => {
    //  The lesson says methanation is left off; the case must leave it off.
    const declared = FLOWSHEET.match(
      /name\s+declared;[\s\S]*?reactions\s*\(([^)]*)\)/);
    expect(declared?.[1]?.trim().split(/\s+/)).toEqual(
      [...DECLARED_REACTIONS]);
    expect(all(3)).toContain("omits methanation");
    //  and the three library entries it names exist, balanced as the header
    //  says (C, H, O by atom count).
    for (const r of ["methanolSynthesis", "waterGasShift", "methanation"])
      expect(REACTIONS).toMatch(new RegExp(`^${r}\\b`, "m"));
  });

  it("says the premise is the student's and cites no catalyst", () => {
    expect(all(3)).toContain("The statement is the author's; the engine does not check it");
    const l = PATHWAYS_LIMITS.find((x) => x.id === "premise-not-cited")!;
    expect(prose(l.body)).toContain("does not claim one");
  });

  it("states the bound: the declared answer is a CONSTRAINED minimum", () => {
    expect(all(3)).toContain(String.raw`constrained minimum of the same \(\dot G\)`);
    expect(prose(step(3).formula!)).toContain(String.raw`\ge`);
  });

  it("gives the approach its per-reaction sign, and says which way it runs", () => {
    const s = all(4);
    expect(s).toContain("magnitude");
    expect(s).toContain("The engine assigns the direction to each declared "
      + "reaction separately");
    expect(s).toContain("runs backward");
    expect(s).toContain("TemperatureApproach.H");
    expect(prose(step(4).note!)).toContain("The sign is read per reaction and not jointly");
  });

  it("gives every equation a where-list", () => {
    for (const s of PATHWAYS_STEPS)
      if (s.formula)
        expect(s.where?.length, `step ${s.n} has a formula and no glosses`)
          .toBeGreaterThan(0);
  });
});

describe("what the page declines to claim", () => {
  it("gives the carbon example the lists its witness declares, and the premise its honest reading", () => {
    //  Built 2026-09-27 (C14 slice 2) once graphite was a component and the
    //  equilibrium reactor carried a pure-solid phase; the old limit that
    //  said carbon could not be shown is gone, not left beside it.
    expect(PATHWAYS_LIMITS.find((x) => x.id === "carbon-not-buildable"))
      .toBeUndefined();
    const l = PATHWAYS_LIMITS.find((x) => x.id === "carbon-formation")!;
    const body = prose(l.body);
    expect(body).toContain("equil04_reforming_carbon_declared_pathways");
    expect(body).toContain("a_C = 1.580");
    expect(body).toContain("The declared list does not say carbon cannot form");
    expect(body).toContain("the catalyst is "
      + "assumed not to form it");
    expect(body).toContain("cites no catalyst");
    const base = "../../tutorials/steady/reactors/"
      + "equil04_reforming_carbon_declared_pathways/";
    const fs = readFileSync(new URL(base + "system/flowsheetDict",
      import.meta.url), "utf-8");
    const list = (unit: string) => fs.match(new RegExp(
      `name\\s+${unit};[\\s\\S]*?reactions\\s*\\(([^)]*)\\)`))?.[1]
      ?.trim().split(/\s+/);
    expect(list("declared")).toEqual(["steamReforming", "waterGasShift"]);
    expect(list("complete")).toEqual(
      ["steamReforming", "waterGasShift", "methaneCracking"]);
    //  Both carbon routes the page names exist in the library, each with
    //  graphite as a product.
    const rx = readFileSync(new URL(base + "constant/reactions",
      import.meta.url), "utf-8");
    for (const r of ["methaneCracking", "boudouard"])
      expect(rx).toMatch(new RegExp(
        `^${r}\\b[^{]*\\{[\\s\\S]*?component graphite;\\s*nu\\s+1;`, "m"));
  });

  it("gives the ammonia example the reaction lists its witness declares", () => {
    //  Built 2026-09-27 once the reactor solved on ln n: the page names the
    //  witness, and the witness must declare what the page says it declares.
    const l = PATHWAYS_LIMITS.find((x) => x.id === "ammonia-oxidation")!;
    const body = prose(l.body);
    expect(body).toContain("equil03_ammonia_oxidation_declared_pathways");
    expect(body).toContain("ln K = 121.5");
    expect(body).toContain("cites no catalyst");
    expect(body).not.toContain("not yet diagnosed");
    const fs = readFileSync(new URL("../../tutorials/steady/reactors/"
      + "equil03_ammonia_oxidation_declared_pathways/system/flowsheetDict",
      import.meta.url), "utf-8");
    const list = (unit: string) => fs.match(new RegExp(
      `name\\s+${unit};[\\s\\S]*?reactions\\s*\\(([^)]*)\\)`))?.[1]
      ?.trim().split(/\s+/);
    expect(list("declared")).toEqual(["ammoniaToNO"]);
    expect(list("complete")).toEqual(["ammoniaToNO", "ammoniaToN2"]);
  });

  it("says no ΔT on the page is calibrated", () => {
    const l = PATHWAYS_LIMITS.find(
      (x) => x.id === "no-number-here-is-calibrated")!;
    expect(prose(l.body)).toContain("contains no measurement");
  });
});

describe("the sliders land on the witness's own slots", () => {
  it("writes all three reactor temperatures, the feed's, and the approach", () => {
    //  Applied to the REAL witness text: a slider that silently missed its
    //  slot would run the engine on the wrong question.  methodRun throws on
    //  a missing key, a duplicate without an occurrence, and a unit mismatch.
    let fs = FLOWSHEET;
    let feed = FEED;
    for (const o of pathwaysOverrides(575, 15)) {
      if (o.file === "system/flowsheetDict") fs = applyDictOverride(fs, o);
      else if (o.file === "0/feed") feed = applyDictOverride(feed, o);
      else throw new Error(`unexpected file ${o.file}`);
    }
    expect(fs.match(/^\s*T\s+575 K;/gm)?.length).toBe(3);
    expect(fs).not.toMatch(/^\s*T\s+525 K;/m);
    expect(fs).toMatch(/^\s*temperatureApproach\s+15;/m);
    expect(feed).toMatch(/^T\s+575 K;/m);
  });

  it("offers no negative magnitude, because the engine refuses one", () => {
    expect(DT_KNOB.min).toBe(0);
    expect(DT_KNOB.label).toMatch(/magnitude/);
  });

  it("bounds the temperature where every column was measured to run", () => {
    expect([T_KNOB.min, T_KNOB.max]).toEqual([525, 625]);
  });
});

describe("the tool's one piece of arithmetic", () => {
  it("reads which side of T a K was taken on, and nothing else", () => {
    //  The engine's own published pair at 525 K with a 20 K approach.
    expect(sideOf(545, 525)).toBe("above");
    expect(sideOf(505, 525)).toBe("below");
    expect(sideOf(525, 525)).toBe("at");
    expect(sideOf(null, 525)).toBeNull();
  });

  it("reads three columns, one per reactor the witness declares", () => {
    for (const c of PATHWAY_COLUMNS)
      expect(FLOWSHEET).toMatch(new RegExp(`name\\s+${c.unit};[\\s\\S]*?`
        + `outputs\\s*\\(\\s*${c.stream}\\s*\\)`));
  });
});

describe("the chapter addresses no reader", () => {
  it("has no second person, no imperative coaching and no quizzing prose in its strings", () => {
    const text = prose([
      PATHWAYS_OPENING,
      ...PATHWAYS_STEPS.flatMap((x) => [x.title, x.body, x.note ?? "",
        ...(x.where ?? []).map((w) => w.means)]),
      ...PATHWAYS_LIMITS.flatMap((l) => [l.title, l.body]),
      ...PATHWAYS_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback]),
      T_KNOB.label, T_KNOB.why ?? "", DT_KNOB.label, DT_KNOB.why ?? "",
    ].join(" "));
    expect(text).not.toMatch(/\b(you|your|yours|yourself)\b/i);
    expect(text).not.toMatch(/\b(try|notice|watch|imagine|raise|choose)\b/i);
  });

  it("opens with a summary paragraph that names both reactors and the premise", () => {
    expect(PATHWAYS_OPENING).toContain("equilibrium reactor by reactions");
    expect(PATHWAYS_OPENING).toContain("constrained minimum");
    expect(PATHWAYS_OPENING).toContain("supplied by the author");
  });
});

describe("the registry entry", () => {
  it("is live, shelved under reaction engineering, and names both knobs", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "declared-pathways")!;
    expect(e.status).toBe("live");
    expect(e.discipline).toBe("Reaction engineering");
    expect(e.kind).toBe("notes");
    expect(prose(e.teaches)).toContain("per reaction");
    expect(prose(e.teaches)).toContain("constrained minimum");
  });
});

describe("the page's equil02 numbers are held by the case's golden (C259)", () => {
  const golden = readFileSync(new URL(`../../tutorials/${PATHWAYS_WITNESS}/expected`,
    import.meta.url), "utf8");
  const kpi = (unit: string, key: string): number => {
    const m = golden.match(new RegExp(`^kpi\\s+${unit}\\s+${key}\\s+(\\S+)`, "m"));
    if (!m) throw new Error(`golden has no ${unit} ${key}`);
    return Number(m[1]);
  };
  it("methanol 1.76e-10 and y_CH4 0.451 at the Gibbs outlet, 0.610 conversion declared", () => {
    expect(kpi("gibbs", "y_methanol")).toBeCloseTo(1.76e-10, 12);
    expect(kpi("gibbs", "y_CH4")).toBeCloseTo(0.451, 3);
    expect(kpi("declared", "conversion_methanolSynthesis")).toBeCloseTo(0.610, 3);
  });
  // The 0.442 (conversion with temperatureApproach 20 K) is NOT in the golden, whose case
  // declares 0; it was measured 2026-11-09 by running the case with 20 K (0.442082).
});
