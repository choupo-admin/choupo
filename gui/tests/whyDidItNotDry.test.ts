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
  whyDidItNotDry -- the dryer redesign of C508 (page A "Why did it not dry?",
  the cards C4, C5, C7 of the drying page, the bill of tests C10 and the
  reference drawer C12), held to what the engine's own goldens say.

  The verdict function is PURE over engine numbers; the tests feed it the
  numbers of the witnesses' `expected` files (the committed goldens, parsed
  here), so a verdict that disagrees with the engine's own announced state
  fails by name.  The engine is not run here (the in-browser run needs a
  browser); every override is proved to RESOLVE against the bundled text, and
  the cited engine lines are held to the words the page says they hold.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { REPO } from "./witnessOutputs.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import {
  VERDICT_CASES, VERDICT_TOLERANCE, W_EVAP_STARVED, W_SOLID_RICH, W_SOLID_STARVED,
  W_SPRAY_BASE, W_SPRAY_COARSE, W_TRAY, authoredFlow, declaredNumber, dryFromWet,
  dryerVerdict, scaledFlowOverrides, shareRemoved, timeToReach, waterPerTonneProduct,
  wetFromDry, type DryerFacts,
} from "../src/ui/methods/dryingBalance.js";
import {
  AIR_KNOB, AIR_SWEEP, HUMID_DAYS, HUMID_END_TIME, LIMIT_NAME, SPEC_KNOB, SPRAY_HEIGHT, WhyDidItNotDryTool,
  tallChamberOverrides, whyBlocks,
} from "../src/ui/methods/WhyDidItNotDryTool.js";
import {
  CHAMBER_HEIGHTS, COLLAPSE_LOADINGS, PHI_STEPS, WHEEL_SPEEDS, levelAtPhi, sprayOverrides,
} from "../src/ui/methods/DryingCards.js";
import { TRAY_DRY_SOLID_KG, DryingCurveTool, DRYING_KNOBS, knobOverrides, defaultKnobValues }
  from "../src/ui/methods/DryingCurveTool.js";
import { DryerSelectionTool } from "../src/ui/methods/DryerSelectionTool.js";
import { decidedRows, measuredRows } from "../src/ui/methods/DryerTestsCard.js";
import {
  WHY_CITES, WHY_LIMITS, WHY_OPENING, WHY_QUIZ, WHY_STEPS,
} from "../src/ui/methods/whyDidItNotDryLesson.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { commitPrediction } from "../src/ui/methods/lessonPredict.js";
import {
  buildDiagnoseDecision, decidingNumbers, loadDiagnoseRecording, observedTime,
  remediesOf, remedyRows, rightRemedy, type RecordedDiagnose,
} from "../src/ui/methods/whyDidItNotDryDecision.js";
import { breaks, headingsOf } from "./chapterOrderKit.js";
import { resolveCite } from "./support/engineCite.js";

const read = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");

/** The kpi rows of a case's golden `expected`: { unit: { key: value } }. */
function golden(caseDir: string): { [unit: string]: { [key: string]: number } } {
  const out: { [unit: string]: { [key: string]: number } } = {};
  for (const line of read(`${caseDir}/expected`).split("\n")) {
    const m = /^kpi\s+(\S+)\s+(\S+)\s+(\S+)/.exec(line);
    if (!m) continue;
    (out[m[1]!] ??= {})[m[2]!] = Number(m[3]);
  }
  return out;
}

const D = "tutorials/steady/drying";
function factsFrom(caseDir: string, unit: string): DryerFacts {
  const b = golden(caseDir)[unit]!;
  const get = (k: string): number | null => (k in b ? b[k]! : null);
  return {
    Xinitial: get("X_initial"), Xfinal: get("X_final"), Xeq: get("X_equilibrium"),
    exhaustAw: get("exhaust_humidity"), Tout: get("T_out"), Twb: get("T_wetbulb"),
    residence: get("residenceTime"),
  };
}

describe("the moisture bases are identities, and the ratios are ratios", () => {
  it("w = X/(1+X) and X = w/(1-w) invert each other", () => {
    for (const X of [0.001, 0.1, 1, 1.5, 12])
      expect(dryFromWet(wetFromDry(X))).toBeCloseTo(X, 12);
    expect(wetFromDry(1)).toBe(0.5);
    expect(dryFromWet(1)).toBe(Infinity);
  });
  it("fifty to ten percent wet removes almost nine tenths; ten to five about half", () => {
    expect(shareRemoved(dryFromWet(0.5), dryFromWet(0.1))).toBeGreaterThan(0.88);
    expect(shareRemoved(dryFromWet(0.5), dryFromWet(0.1))).toBeLessThan(0.9);
    expect(shareRemoved(dryFromWet(0.1), dryFromWet(0.05))).toBeCloseTo(0.526, 2);
    expect(waterPerTonneProduct(1, 0)).toBe(1000);
  });
  it("the engine's own wet-basis kpi equals w(X_final) in every witness that publishes both", () => {
    for (const c of VERDICT_CASES) {
      const b = golden(`${D}/${c.witness.split("/").pop()}`)[c.unit]!;
      expect(100 * wetFromDry(b["X_final"]!), c.id).toBeCloseTo(b["moisture_pct_wb"]!, 6);
    }
  });
  it("the starved crystal leaves a sixth of its mass as water and 86 percent of its water in it", () => {
    const b = golden(`${D}/evapDryer02_energy_limited`)["dryer"]!;
    expect(b["moisture_pct_wb"]).toBeGreaterThan(16);
    expect(b["moisture_pct_wb"]).toBeLessThan(17);
    expect(1 - shareRemoved(b["X_initial"]!, b["X_final"]!)).toBeGreaterThan(0.86);
    expect(1 - shareRemoved(b["X_initial"]!, b["X_final"]!)).toBeLessThan(0.87);
  });
});

describe("the verdict orders the engine's numbers, and prints the numbers it used", () => {
  const v = (dir: string, unit: string, kin: boolean) =>
    dryerVerdict(factsFrom(`${D}/${dir}`, unit), kin);

  it("solidDryer01: isotherm-bound (X_final equals X_eq)", () => {
    expect(v("solidDryer01_sugar", "solidDryer", false).verdict).toBe("isotherm-bound");
  });
  it("solidDryer02: air-limited, the exhaust saturated", () => {
    const r = v("solidDryer02_starved_air", "solidDryer", false);
    expect(r.verdict).toBe("air-limited");
    expect(r.detail).toBe("exhaust saturated");
  });
  it("evapDryer02: air-limited, the gas at its wet bulb, with no isotherm", () => {
    const r = v("evapDryer02_energy_limited", "dryer", false);
    expect(r.verdict).toBe("air-limited");
    expect(r.detail).toBe("gas at its wet bulb");
    expect(r.used.map((u) => u.name)).not.toContain("X_eq");
  });
  it("evapDryer01: dry, and honestly not classified", () => {
    const r = v("evapDryer01_nacl", "dryer", false);
    expect(r.verdict).toBe("not-classified");
    expect(r.reason).toMatch(/no water is left/);
  });
  it("sprayDryer06: time-limited; sprayDryer01: isotherm-bound", () => {
    expect(v("sprayDryer06_rea", "dryer", true).verdict).toBe("time-limited");
    expect(v("sprayDryer01_sugar", "dryer", true).verdict).toBe("isotherm-bound");
  });
  it("sprayDryer02's chamber is a few percent above its floor and the declared tolerance says so", () => {
    const f = factsFrom(`${D}/sprayDryer02_residence_sweep`, "dryer");
    expect(f.Xfinal! / f.Xeq! - 1).toBeGreaterThan(VERDICT_TOLERANCE.iso);
    expect(dryerVerdict(f, true).verdict).toBe("time-limited");
  });
  it("a unit without a clock is never called time-limited", () => {
    const f = factsFrom(`${D}/sprayDryer06_rea`, "dryer");
    expect(dryerVerdict(f, false).verdict).toBe("not-classified");
  });
  it("a run with no X_final is not classified, never guessed", () => {
    const f: DryerFacts = { Xinitial: null, Xfinal: null, Xeq: null, exhaustAw: null, Tout: null, Twb: null, residence: null };
    expect(dryerVerdict(f, true).verdict).toBe("not-classified");
  });
  it("the verdict is pure: the same numbers give the same result", () => {
    const f = factsFrom(`${D}/solidDryer02_starved_air`, "solidDryer");
    expect(dryerVerdict(f, false)).toEqual(dryerVerdict({ ...f }, false));
  });
  it("the tolerances are the declared ones", () => {
    expect(VERDICT_TOLERANCE).toEqual({ sat: 0.01, floorK: 0.5, iso: 0.01, dry: 1e-6 });
  });
});

describe("a time is READ off the engine's column, between two emitted samples", () => {
  it("interpolates linearly, and says null when the run never got there", () => {
    const t = [0, 100, 200, 300], X = [0.3, 0.2, 0.1, 0.05];
    expect(timeToReach(t, X, 0.15)).toBeCloseTo(150, 12);
    expect(timeToReach(t, X, 0.1)).toBe(200);
    expect(timeToReach(t, X, 0.01)).toBeNull();
    expect(timeToReach(t, X, 0.5)).toBe(0);
    expect(timeToReach(t, X, NaN)).toBeNull();
  });
  it("the free-moisture level is a definition: 1 at the corner, 0 on the floor", () => {
    expect(levelAtPhi(0.0159, 0.12, 1)).toBeCloseTo(0.12, 12);
    expect(levelAtPhi(0.0159, 0.12, 0)).toBeCloseTo(0.0159, 12);
    expect([...PHI_STEPS]).toEqual([...PHI_STEPS].sort((a, b) => b - a));
  });
});

describe("every override resolves against the bundled text, in the declared unit", () => {
  it("the four verdict witnesses, and the tray and the spray witness, are bundled", () => {
    for (const w of [W_SOLID_RICH, W_SOLID_STARVED, W_EVAP_STARVED, W_SPRAY_COARSE, W_SPRAY_BASE, W_TRAY])
      expect(tutorialByName(w)?.files.rawFiles, w).toBeDefined();
    for (const c of VERDICT_CASES)
      expect(c.witness.split("/").pop(), c.id).toBeTruthy();
  });
  it("the air knob's default is the case's own authored total, and its box holds the sweep", () => {
    expect(authoredFlow(W_SOLID_RICH, "0/hotAir", ["water", "N2", "O2", "Ar"])).toBeCloseTo(AIR_KNOB.def, 6);
    for (const q of AIR_SWEEP) {
      expect(q).toBeGreaterThanOrEqual(10);
      expect(q).toBeLessThanOrEqual(AIR_KNOB.max);
    }
    expect(AIR_KNOB.def).toBeGreaterThanOrEqual(AIR_KNOB.min);
    expect(AIR_KNOB.def).toBeLessThanOrEqual(AIR_KNOB.max);
  });
  it("the air overrides apply to the real 0/hotAir, keep the unit, and keep the composition", () => {
    const raw = tutorialByName(W_SOLID_RICH)!.files.rawFiles!["0/hotAir"]!;
    const ov = scaledFlowOverrides(W_SOLID_RICH, "0/hotAir", ["water", "N2", "O2", "Ar"], 0.25);
    let text = raw;
    for (const o of ov) text = applyDictOverride(text, o);
    const nums = (t: string): number[] =>
      ["water", "N2", "O2", "Ar"].map((s) => Number(new RegExp(`^\\s*${s}\\s+([-+0-9.eE]+)\\s*kmol/h;`, "m").exec(t)![1]));
    const before = nums(raw), after = nums(text);
    for (let i = 0; i < 4; ++i) expect(after[i]! / before[i]!).toBeCloseTo(0.25, 8);
    expect(text).toContain("kmol/h;");
  });
  it("a species the stream does not declare throws instead of running", () => {
    expect(() => scaledFlowOverrides(W_SOLID_RICH, "0/hotAir", ["unobtainium"], 2)).toThrow(/unobtainium/);
    expect(() => scaledFlowOverrides("steady/drying/nope", "0/hotAir", ["N2"], 2)).toThrow();
  });
  it("the humid-day overrides (Y, endTime) resolve on the tray, and every Y is below saturation at 333.15 K", () => {
    const raws = tutorialByName(W_TRAY)!.files.rawFiles!;
    for (const Y of HUMID_DAYS) {
      applyDictOverride(raws["system/flowsheetDict"]!, { file: "system/flowsheetDict", key: "Y", value: Y });
      expect(Y).toBeLessThan(0.15);
    }
    applyDictOverride(raws["system/controlDict"]!, { file: "system/controlDict", key: "endTime", value: HUMID_END_TIME });
    expect(SPEC_KNOB.def).toBeGreaterThanOrEqual(SPEC_KNOB.min);
  });
  it("the spray grid's overrides resolve on sprayDryer01, in the declared units", () => {
    const raw = tutorialByName(W_SPRAY_BASE)!.files.rawFiles!["system/flowsheetDict"]!;
    for (const H of CHAMBER_HEIGHTS)
      for (const rpm of WHEEL_SPEEDS) {
        let text = raw;
        for (const o of sprayOverrides(H, rpm)) text = applyDictOverride(text, o);
        expect(text).toMatch(new RegExp(`chamberHeight\\s+${H}\\s*m;`));
        expect(text).toMatch(new RegExp(`wheelSpeed\\s+${rpm};`));
      }
  });
  it("the loading knob writes the area m_s/L, and the engine's charge is the typed 2.0 kg", () => {
    const k = DRYING_KNOBS.find((x) => x.id === "area")!;
    expect(k.toDict!(k.def)).toBeCloseTo(k.dictDef!, 12);
    expect(k.toDict!(8)).toBeCloseTo(TRAY_DRY_SOLID_KG / 8, 12);
    const ov = knobOverrides({ ...defaultKnobValues(), area: 8 }).find((o) => o.key === "area")!;
    expect(ov.value).toBeCloseTo(0.25, 12);
    const b = golden("tutorials/batch/drying/dryer01_sucrose_tray");
    expect(b["campaign"]!["mass_kg_initial"]! / (1 + b["dryer"]!["X_initial"]!)).toBeCloseTo(TRAY_DRY_SOLID_KG, 6);
    for (const L of COLLAPSE_LOADINGS) {
      expect(L).toBeGreaterThanOrEqual(k.min);
      expect(L).toBeLessThanOrEqual(k.max);
    }
  });
});

describe("the bill of tests reads the cases' own numbers", () => {
  it("each measured row carries a number the case declares, and none is typed in the page", () => {
    const rows = measuredRows();
    expect(rows[0]!.value).toContain("0.12");
    expect(rows[0]!.value).toContain("0.15");
    expect(rows[2]!.value).toBe("0.05");
    expect(rows[3]!.value).toBe("0.045, 6, 0.96");
    expect(declaredNumber(W_TRAY, "system/flowsheetDict", "T", "air")).toBeCloseTo(333.15, 6);
    expect(decidedRows().map((r) => r.value)).toEqual(["333.15", "0.01", "0.5", "5", "20000"]);
    expect(declaredNumber(W_TRAY, "system/flowsheetDict", "nothingHere")).toBeNull();
  });
  it("the right-hand column re-uses the books' list, not a copy of it", () => {
    for (const r of [...measuredRows(), ...decidedRows()]) expect(r.book.length).toBeGreaterThan(5);
    expect(measuredRows()[0]!.book).toMatch(/Drying kinetics/);
  });
});

describe("the pages", () => {
  const html = (c: () => JSX.Element): string =>
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(c)));

  it("page A is registered on the Separations shelf and routes to its own tool", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "why-did-it-not-dry")!;
    //  The registry's label and blurb are the architect's (one edit for the whole family); the id,
    //  the shelf and the route are this page's.
    expect(t.discipline).toBe("Separations & phase equilibria");
    expect(t.status).toBe("live");
    expect(read("gui/src/ui/MethodsWorkspace.tsx")).toContain('tool === "why-did-it-not-dry"');
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${t.theory}}`);
  });
  it("the ids and the theory links of the two old pages stay", () => {
    for (const id of ["drying", "dryer-selection", "psychro"]) {
      const t = METHOD_TOOLS.find((x) => x.id === id)!;
      expect(t, id).toBeDefined();
      expect(t.theory).toBe("ch:drying");
    }
  });
  it("page A draws its table, its five examples and its tolerances at once, and no particle temperature", () => {
    // nothing waits for an answer (C535 handbook form): the first render holds every card and its engine marks
    const h = html(WhyDidItNotDryTool);
    expect(h).not.toContain("Commit my prediction");
    expect(h).not.toContain("data-waits-for-prediction");
    for (const a of ['data-card="four-dryers"', 'data-card="basis"', 'data-card="air-sweep"', 'data-card="double-time"',
      'data-card="humid-day"', 'data-card="stored-decision"', "data-tolerances", "data-verdict-table",
      "Diagnosis of an underperforming dryer"])
      expect(h, a).toContain(a);
    expect(h).toContain('data-origin=');
    // the two balances say so in their own rows (the cases' notes, dryingBalance.VERDICT_CASES)
    expect(h).toContain("no kinetics");
    expect(h).not.toMatch(/T_particle|particle temperature [=:]/);
  });
  it("the drying-curve chapter (a handbook chapter) draws its loading, time-to-target and spray-chamber examples in their sections", () => {
    const h = html(DryingCurveTool);
    expect(h).toContain("Batch drying: the drying curve");
    // the time-to-target example reads the figure's run, so without an engine it shows its heading only
    for (const a of ['data-card="loading"', "Example 7. Time to a specified moisture content", 'data-card="spray-chamber"',
      ">Drying time</h4>", ">Residence time in a spray chamber</h4>"])
      expect(h, a).toContain(a);
    expect(h.indexOf(">Drying time</h4>")).toBeLessThan(h.indexOf('data-card="loading"'));
    expect(h.indexOf(">Residence time in a spray chamber</h4>")).toBeLessThan(h.indexOf('data-card="spray-chamber"'));
  });
  it("the selection page is one handbook chapter: the tree first, the sections by subject, the problems and the limits at the foot; no hand parts", () => {
    const h = html(DryerSelectionTool);
    const at = (needle: string): number => h.indexOf(needle);
    const sec = (id: string): number => at(`data-handbook-section="${id}"`);
    const order = ["tree", "classification", "feed", "heat", "scale", "gas", "energy", "tables", "tests"].map(sec);
    for (const p of order) expect(p).toBeGreaterThan(0);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const lim = at('data-lesson-section="limits"'), prob = at('data-lesson-section="check"');
    expect(prob).toBeGreaterThan(sec("tests"));
    expect(lim).toBeGreaterThan(prob);
    expect(lim).toBeGreaterThan(at('data-card="bill-of-tests"'));
    // the selector comes before any table; the arrangements and the tests card sit in their sections
    expect(at("data-dryer-tree")).toBeGreaterThan(sec("tree"));
    expect(at("data-dryer-tree")).toBeLessThan(sec("classification"));
    expect(at("data-dryer-tree")).toBeLessThan(at("data-dryer-comparison"));
    expect(at("data-dryer-tree")).toBeLessThan(at("data-table=\"muj-1.1\""));
    expect(at("data-arrangement-cards")).toBeGreaterThan(sec("gas"));
    expect(at("data-arrangement-cards")).toBeLessThan(sec("energy"));
    expect(at('data-card="bill-of-tests"')).toBeGreaterThan(sec("tests"));
    for (const t of ["Comparison of the nine types", "Choice of arrangement", "Numbers a dryer calculation takes from a test"])
      expect(at(`>${t}</h5>`), t).toBeGreaterThan(0);
    for (const needle of ["data-habitual-tables", "data-dryer-energy",
      "data-checklist-table", "The drum dryer in two books"])
      expect(h.indexOf(needle), needle).toBeGreaterThan(0);
    // nothing waits for an answer
    expect(h).not.toContain("Commit my prediction");
    // no drawer: nothing the chapter menu lists is hidden in a closed <details>
    expect(h).not.toContain('data-drawer="reference"');
    // the hand-placed parts are retired on purpose
    expect(h).not.toContain("data-dryer-parts");
  });
});

describe("the lesson and its claims", () => {
  it("six sections, each glossed, and every problem points to a real section", () => {
    expect(WHY_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const q of WHY_QUIZ) for (const n of q.steps) expect(WHY_STEPS.some((s) => s.n === n)).toBe(true);
    for (const s of WHY_STEPS) expect((s.where ?? []).length, `section ${s.n}`).toBeGreaterThan(0);
  });
  it("the units have the kinetics the page says they do not have", () => {
    for (const f of ["SolidDryer.cpp", "EvaporativeDryer.cpp"])
      expect(read(`src/unitOperations/heatTransfer/${f}`), f).not.toMatch(/residenceTime|tau_dry_constant|t_constant_rate/);
    expect(read("src/unitOperations/heatTransfer/SprayDryer.cpp")).toMatch(/kpis_\["residenceTime"\]/);
  });
  it("the cited engine lines say what the page says they say", () => {
    //  ANCHORS: repoint_lesson_citations keeps the prose citations of the two
    //  dryer pages on these lines.
    const ANCHORS: [string, number, string][] = [
      ["src/unitOperations/heatTransfer/SolidDryer.cpp", 268, "T_floor = psychrometry::gasWetBulb"],
      ["src/unitOperations/heatTransfer/SprayDryer.cpp", 665, "const scalar d   = (d32 > 0.0)"],
      ["src/unitOperations/heatTransfer/SprayDryer.cpp", 772, "Residence time = chamber height"],
      ["src/unitOperations/heatTransfer/SprayDryer.cpp", 921, "Tpz = T_wb + (Tgz - T_wb)"],
    ];
    for (const [file, line, text] of ANCHORS)
      expect(read(file).split("\n")[line - 1], `${file}:${line}`).toContain(text);
  });
});

describe("two texts that stated what the goldens deny are corrected", () => {
  it("evapDryer02 no longer says 16.6 wt% of the water stays", () => {
    for (const f of ["system/controlDict", "system/flowsheetDict"]) {
      const t = read(`${D}/evapDryer02_energy_limited/${f}`);
      expect(t, f).not.toMatch(/16\.6 wt% of the water stays/);
      expect(t, f).toMatch(/86 %/);
    }
  });
  it("the sugar plant's DRYING headers no longer say the exhaust carries fines to a working cyclone", () => {
    const t = read("tutorials/plant/ChemicalPlantTutorial/system/flowsheetDict")
      + read("tutorials/plant/ChemicalPlantTutorial/system/controlDict");
    expect(t).not.toMatch(/carrying fines|carries fines|carry fines/);
    const g = read("tutorials/plant/ChemicalPlantTutorial/expected");
    expect(g).toMatch(/kpi\s+DRYING\.CY\s+solidsIn_mass\s+0\s/);
  });
});


// ---- C535: the chapter in the handbook form ----------------------------------

const pageHtml = (c: () => JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(c)));
const prose = (t: string): string => t.replace(/\s+/g, " ");
const step = (n: number) => WHY_STEPS.find((x) => x.n === n)!;

const recFixture = (over?: Partial<Record<string, number>>): RecordedDiagnose => {
  const k = (X: number, Yo: number, To: number) => ({ X_final: X, X_equilibrium_inlet_air: 0.001, Y_air_in: 0.01, Y_air_out: Yo, T_air_out: To });
  return {
    case: "tutorials/steady/drying/convDryer01_sugar_curve", engineCommit: "abc1234", specification: 0.008,
    options: [
      { id: "asIs", label: "Do nothing", unit: "co", moved: "nothing", kpis: k(0.024, 0.039, 360) },
      { id: "air", label: "Double the air", unit: "co", moved: "air", kpis: k(over?.air ?? 0.010, 0.027, 387) },
      { id: "area", label: "Double the area", unit: "co", moved: "area", kpis: k(0.021, 0.040, 359) },
      { id: "counter", label: "Counter-current", unit: "counter", moved: "flow", kpis: k(over?.counter ?? 0.0047, 0.042, 353) },
    ],
  };
};

/** The chapter's table of contents: the sections, in order, named by their subject. */
const SECTIONS = [
  "Four dryers and their limits", "Moisture specifications and their basis", "Air-limited operation",
  "Time-limited operation", "Equilibrium-limited operation", "Remedies, and what each one moves",
] as const;

describe("Diagnosis: the chapter as data", () => {
  //  The defects these would have caught: a section stating a relation the engine does not run;
  //  the old page's claim that the solid dryer reads its isotherm at the EXHAUST (it reads the
  //  inlet air); coaching prose coming back.
  it("has six sections, titled by their subject", () => {
    expect(WHY_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    for (const s of WHY_STEPS) expect(s.body.length, `section ${s.n}`).toBeGreaterThan(200);
  });
  it("opens on a summary: the three limits, the numbers that tell them apart, and the table", () => {
    const o = prose(WHY_OPENING);
    for (const t of ["limited by one of three things", "(air-limited)", "(time-limited)", "(equilibrium-limited)",
      "before anything is changed", "water activity of the exhaust", "wet-bulb temperature", "residence time",
      "four dryers computed by the engine"]) expect(o, t).toContain(t);
  });
  it("is written as a handbook: no coaching, no promise of minutes, no second person", () => {
    const all = [WHY_OPENING,
      ...WHY_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means)]),
      ...WHY_LIMITS.flatMap((l) => [l.title, l.body]),
      ...WHY_QUIZ.flatMap((q) => [q.q, q.feedback, q.hint ?? "", ...q.options])].join("\n");
    for (const re of [/\byou\b/i, /\byour\b/i, /in ten minutes/i, /by the end of/i, /misconception/i,
      /\bpredict/i, /\bthe lesson\b/i, /\bstep \d/i, /\btrap\b/i, /\bceiling\b/i, /\bclock\b/i])
      expect(all, String(re)).not.toMatch(re);
    const q = buildDiagnoseDecision(recFixture())!;
    for (const t of [q.q, q.hint ?? "", q.feedback, q.justify!.q, q.justify!.hint ?? "", q.justify!.feedback])
      expect(t).not.toMatch(/\byou\b|\bstep \d|\bfloor\b/i);
  });
  it("every engine statement the sections rely on is still in the engine function it names", () => {
    for (const [name, c] of Object.entries(WHY_CITES))
      expect(() => resolveCite(REPO, c), name).not.toThrow();
  });
  it("states each rule of the limit as the page evaluates it, in the order it is applied", () => {
    const s = step(1);
    const b = prose(s.body);
    expect(b).toContain("is not an output of the engine");
    expect(b).toContain("the first that holds is taken");
    expect(b.indexOf("(1) equilibrium-limited")).toBeLessThan(b.indexOf("(2) air-limited"));
    expect(b.indexOf("(2) air-limited")).toBeLessThan(b.indexOf("(3) time-limited"));
    expect(prose(s.formula!)).toContain(String.raw`X_\mathrm{out} \le (1 + \epsilon_\mathrm{iso})\, X_\mathrm{eq}`);
    expect(prose(s.formula!)).toContain(String.raw`a_{w,\mathrm{out}} \ge 1 - \epsilon_\mathrm{sat}`);
    expect(prose(s.note!)).toContain("dryerVerdict");
    // the order stated is the order dryerVerdict applies (a row that satisfies all three is rule 1's)
    const all: DryerFacts = { Xinitial: 1, Xfinal: 0.01, Xeq: 0.01, exhaustAw: 1, Tout: 300, Twb: 300, residence: 1 };
    expect(dryerVerdict(all, true).verdict).toBe("isotherm-bound");
    expect(dryerVerdict({ ...all, Xfinal: 0.02 }, true).verdict).toBe("air-limited");
    expect(dryerVerdict({ ...all, Xfinal: 0.02 }, true).detail).toBe("exhaust saturated");   // saturation is tested first
    expect(dryerVerdict({ ...all, Xfinal: 0.02, exhaustAw: 0.5, Tout: 340 }, true).verdict).toBe("time-limited");
    expect(LIMIT_NAME["isotherm-bound"]).toBe("equilibrium-limited");
  });
  it("says where the engine is not the textbook: the gas the isotherm is read at, the two bounds of the gas, the 0.95 stop", () => {
    const eq = prose(step(5).body);
    expect(eq).toContain("The solid dryer takes the inlet gas");
    expect(eq).toContain("The spray dryer takes its exhaust");
    expect(eq).toContain("for such a dryer the value of the solid dryer is optimistic");
    const air = prose(step(3).body);
    expect(air).toContain("In the textbook adiabatic dryer");
    expect(air).toContain("so the two bounds are one");
    expect(air).toContain("maxExhaustHumidity, default 0.95");
    // the engine's own statements of the three
    expect(read("src/unitOperations/heatTransfer/SolidDryer.cpp")).toContain("The isotherm is read at the INLET air's a_w");
    expect(read("src/unitOperations/heatTransfer/EvaporativeDryer.cpp")).toMatch(/lookupScalar\("maxExhaustHumidity"\) : 0\.95;/);
    expect(read("src/unitOperations/heatTransfer/SolidDryer.H")).toContain("enough residence assumed");
  });
  it("the spray dryer publishes no exhaust water activity, as the chapter says", () => {
    expect(prose(step(4).note!)).toContain("not the water activity of its exhaust");
    expect(read("src/unitOperations/heatTransfer/SprayDryer.cpp")).not.toMatch(/kpis_\["exhaust_humidity"\]/);
    expect(golden(`${D}/sprayDryer06_rea`)["dryer"]!["exhaust_humidity"]).toBeUndefined();
  });
});

describe("Diagnosis: the page", () => {
  const h = pageHtml(WhyDidItNotDryTool);
  const strip = (t: string): string => t.replace(/<[^>]+>/g, "");
  it("draws the sections as its table of contents, then Problems, then the limits", () => {
    const h4 = [...h.matchAll(/<h4[^>]*>(.*?)<\/h4>/g)].map((m) => strip(m[1]!));
    expect(h4).toEqual([...SECTIONS, "Problems", "Limits and sources"]);
  });
  it("puts the table of the four dryers before any section text, right after the opening", () => {
    const open = h.indexOf("data-handbook-opening"), table = h.indexOf("data-verdict-table");
    expect(open).toBeGreaterThan(0);
    expect(table).toBeGreaterThan(open);
    expect(table).toBeLessThan(h.indexOf("Each row of the table is one steady-state run"));
    expect(h.indexOf(AIR_KNOB.label)).toBeGreaterThan(table);   // its control stands with it
    expect(h.indexOf(AIR_KNOB.label)).toBeLessThan(h.indexOf("Each row of the table is one steady-state run"));
    expect(h).toContain("data-opening-number");
  });
  it("carries no coaching chrome: no lead box, no anchor tags, no numbered steps, no prediction", () => {
    for (const a of ["data-lesson-lead", "In ten minutes", "data-lesson-anchor", "Check yourself",
      "Commit my prediction", "data-waits-for-prediction", "Try it:"]) expect(h, a).not.toContain(a);
    const src = read("gui/src/ui/methods/WhyDidItNotDryTool.tsx");
    expect(src).toMatch(/^\s+form: "handbook"/m);
    expect(src).not.toMatch(/usePredictionCommit|gate\(|^\s+lead[:,]/m);
    expect([...h.matchAll(/<h5[^>]*>(\d+) · /g)]).toEqual([]);
  });
  it("heads five worked examples, in order, each inside the section that defines its quantity", () => {
    const ex = [...h.matchAll(/<h5[^>]*>(Example (\d)\. [^<]*)<\/h5>/g)].map((m) => Number(m[2]));
    expect(ex).toEqual([1, 2, 3, 4, 5]);
    const at = (t: string): number => h.indexOf(t);
    const sec = (id: string): number => at(`data-handbook-section="${id}"`);
    expect(at('data-example="1"')).toBeGreaterThan(sec("basis"));
    expect(at('data-example="2"')).toBeGreaterThan(sec("air-limited"));
    expect(at('data-example="3"')).toBeGreaterThan(sec("time-limited"));
    expect(at('data-example="4"')).toBeGreaterThan(sec("equilibrium-limited"));
    expect(at('data-example="5"')).toBeGreaterThan(sec("remedies"));
    expect(at('data-example="4"')).toBeLessThan(sec("remedies"));
  });
  it("the blocks are the six sections, each a step and its bench, none gated", () => {
    const b = whyBlocks({ table: null, basis: null, airSweep: null, doubleTime: null, humid: null, remedies: null });
    expect(b.map((x) => x.title)).toEqual([...SECTIONS]);
    expect(b.every((x) => x.anchor === undefined)).toBe(true);
    expect(b[0]!.pieces.map((p) => p.kind)).toEqual(["bench", "step"]);   // the table stands before its text
    for (const x of b.slice(1)) expect(x.pieces.map((p) => p.kind)).toEqual(["step", "bench"]);
  });
  it("places every problem at the foot, the remedy problem among them, its id kept", () => {
    const foot = h.indexOf(">Problems</h4>");
    for (const id of [...WHY_QUIZ.map((q) => q.id), "decide-remedy"]) {
      expect(h.indexOf(`data-quiz-question="${id}"`), id).toBeGreaterThan(foot);
      expect(h.indexOf(`data-quiz-question="${id}"`), id).toBeLessThan(h.indexOf(">Limits and sources</h4>"));
    }
    expect(WHY_QUIZ.map((q) => q.id)).toEqual(["which-percent", "starved-dryer", "wet-bulb-floor", "clock", "humid-day"]);
    expect(h).toContain('data-chapter-anchor="check-your-understanding"');
  });
  it("prints the tolerances from the declared constants, never typed", () => {
    const t = strip(/data-tolerances[^>]*>([\s\S]*?)<\/p>/.exec(h)?.[1] ?? "");
    for (const v of [1 - VERDICT_TOLERANCE.sat, VERDICT_TOLERANCE.floorK, 100 * VERDICT_TOLERANCE.iso, VERDICT_TOLERANCE.dry])
      expect(t, String(v)).toContain(String(v));
    for (const s of WHY_STEPS) expect(s.body).not.toMatch(/0\.5 K|1 %|1e-6/);
  });
  it("breaks no chapter rule but R4, which counts the sections of a handbook chapter as parts", () => {
    expect(breaks(headingsOf(h)).filter((r) => r !== "R4")).toEqual([]);
  });
  it("Example 3 doubles the chamber height the case itself declares, and the override resolves", () => {
    expect(SPRAY_HEIGHT).toBe(declaredNumber(W_SPRAY_COARSE, "system/flowsheetDict", "chamberHeight"));
    expect(SPRAY_HEIGHT).toBeGreaterThan(0);
    const raw = tutorialByName(W_SPRAY_COARSE)!.files.rawFiles!["system/flowsheetDict"]!;
    let text = raw;
    for (const o of tallChamberOverrides()) text = applyDictOverride(text, o);
    expect(text).toMatch(new RegExp(`chamberHeight\\s+${2 * SPRAY_HEIGHT!}\\s*m;`));
    expect(text).not.toBe(raw);
  });
  it("Example 3 reads the four limits: how many dryers are time-limited", () => {
    expect(observedTime(["air-limited", "air-limited", "isotherm-bound", "time-limited"])).toBe(1);
    expect(observedTime(["air-limited", "air-limited", "isotherm-bound", "not-classified"])).toBe(2);
    expect(observedTime(["time-limited", "time-limited"])).toBe(0);
    expect(observedTime(["air-limited", null])).toBeNull();
    expect(observedTime([])).toBeNull();
    // the four witnesses' goldens give exactly one time-limited dryer, the spray dryer
    const v = VERDICT_CASES.map((c) =>
      dryerVerdict(factsFrom(`${D}/${c.witness.split("/").pop()}`, c.unit), c.kinetics).verdict);
    expect(v).toEqual(["isotherm-bound", "air-limited", "air-limited", "time-limited"]);
    expect(observedTime(v)).toBe(1);
  });
  it("every problem has a hint that points to a section, and none gives the right option away", () => {
    for (const q of WHY_QUIZ) {
      expect(q.hint, q.id).toBeTruthy();
      expect(WHY_STEPS.some((s) => s.n === q.hintStep), q.id).toBe(true);
      expect(q.hint!.toLowerCase(), q.id).not.toContain(q.options[q.correct]!.toLowerCase());
    }
  });
});

describe("Diagnosis: Example 5 and its problem, from a recording", () => {
  const withRec = (rec: RecordedDiagnose | null): string =>
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(WhyDidItNotDryTool as FC<{ recorded?: RecordedDiagnose | null }>, { recorded: rec })));
  it("says in one sentence that the recording is absent, and asks nothing, while it does not exist", () => {
    const h = withRec(null);
    expect(h).toContain("data-example-unrecorded");
    expect(h).not.toContain('data-quiz-question="decide-remedy"');
  });
  it("the table of the example is the recording: a ratio to the unchanged dryer and one ordering", () => {
    const rec = recFixture();
    const rows = remedyRows(rec)!;
    expect(rows.map((r) => r.id)).toEqual(["asIs", "air", "area", "counter"]);
    expect(rows[0]!.ratio).toBe(1);
    expect(rows[2]!.ratio).toBeCloseTo(0.021 / 0.024, 12);
    expect(rows.filter((r) => r.meets).map((r) => r.id)).toEqual(["counter"]);
    expect(remedyRows({ ...rec, options: rec.options.slice(1) })).toBeNull();
    const h = withRec(rec);
    expect(h).toContain("data-remedies-table");
    expect(h).toContain("abc1234");                      // the recorded run names its engine commit
    expect(h).toContain("1 of the 3 remedies brings the product below the specification");
    expect(h).toContain("more humid and cooler");
  });
  it("every option comes from the recording; the right one is the only remedy below the specification", () => {
    const rec = recFixture();
    const q = buildDiagnoseDecision(rec)!;
    expect(q.options).toEqual([...remediesOf(rec).map((o) => o.label), "None of them"]);
    expect(remediesOf(rec)[q.correct]!.id).toBe("counter");
    expect(q.hint).toBeTruthy();
    expect(q.justify!.options.length).toBe(4);
    const d = decidingNumbers(rec.options[3]!, rec.options[0]!);
    expect(d).toEqual({ wetter: true, hotter: false });
    expect(q.justify!.options[q.justify!.correct]).toContain("more water");
    expect(q.justify!.options[q.justify!.correct]).toContain("cooler");
    expect(q.data!.every((x) => x.origin === "engine" || x.origin === "assumption")).toBe(true);
    expect(q.data!.filter((x) => x.origin === "engine").every((x) => x.note?.includes("abc1234"))).toBe(true);
  });
  it("is null when no remedy, or two, reach the specification", () => {
    expect(buildDiagnoseDecision(recFixture({ counter: 0.02 }))).toBeNull();
    expect(rightRemedy(recFixture({ air: 0.005 }))).toBeNull();
  });
  it("the recorded run, if present, holds the same ordering: one remedy below the specification", () => {
    const rec = loadDiagnoseRecording();
    expect(rec, "run bin/curate/c535_diagnose_decision.py").not.toBeNull();
    expect(rec!.engineCommit).toMatch(/^[0-9a-f]{7,}$/);
    expect(rightRemedy(rec!)).not.toBeNull();
    const q = buildDiagnoseDecision(rec!)!;
    expect(remediesOf(rec!)[q.correct]!.kpis.X_final).toBeLessThan(rec!.specification);
  });
});
