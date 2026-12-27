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
  logicAndMeasurement -- the chapter "What a run proves and what it assumes"
  (tool id `logic-and-measurement`, BACKLOG C656).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the table the page reads equals the tracked goldens it was written from
        (a re-record of any of the eight cases moves the page: the guard);
    (b) every exhibit carries a tag and the card draws it (a sentence of the
        page lending the certainty of a proof to an assumption);
    (c) the verdicts are the engine's, read: the steam cycle's five rows, the
        decanter's NOT_JUDGED energy row, the five NOT_JUDGED / RUN_REFUSED rows
        of the refused efficiency, and the mass closure EQUAL in every scaled run;
    (d) one number, one value: the turbine's work and the decanter's product of
        the table equal the golden rows the neighbouring chapters read;
    (e) the knob is the steam-cycle chapter's own, its bounds the engine's, and the
        scaled pairs are labelled damaged in their records;
    (f) the registry, the theory label and the three homes.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { KNOBS } from "../src/ui/methods/rankineCycleFacts.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  CASES, EXHIBIT_TAGS, PAIR_CASES, TABLE, agreementSpreadPct, anchorRowsOf, anchoredCases, certificateWord, ceilingWork, etaRows,
  gold, guessShortfallPct, daviesRows, eosMolarMass, eosReference, eosRows, eosSpread, hamerWu, problemSolutions, daviesAdvisory, handAnchors, hxRatios, lawOf, lawRowsOf, pairRows, plantAnchors, productChangePct, turbineRefusal, workAtEta,
} from "../src/ui/methods/logicAndMeasurementFacts.js";
import { LOGIC_LIMITS, LOGIC_STEPS } from "../src/ui/methods/logicAndMeasurementLesson.js";
import { LOGIC_PROBLEMS, LOGIC_QUIZ } from "../src/ui/methods/logicAndMeasurementQuiz.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import { LogicAndMeasurementTool, type LogicRuns } from "../src/ui/methods/LogicAndMeasurementTool.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string) => readFileSync(join(REPO, p), "utf-8");
const goldRows = (rel: string) => read(`tutorials/${rel}/expected`).split("\n").filter((l) => l.trim() && !l.startsWith("#"))
  .map((l) => l.split(/\s+/)).filter((p) => ["stream", "kpi", "utility", "equipment", "boundary"].includes(p[0]!) && Number.isFinite(Number(p[3])));

describe("logic-and-measurement: the table equals the goldens", () => {
  const MAP: Record<string, string> = {
    rankine: CASES.rankine, hxGnielinski: CASES.hxGnielinski, hxDittusBoelter: CASES.hxDittusBoelter, decanter: CASES.decanter, splitter: CASES.splitter,
    scale090: PAIR_CASES["0.9"]!, scale080: PAIR_CASES["0.8"]!, scale070: PAIR_CASES["0.7"]!, scale050: PAIR_CASES["0.5"]!,
  };
  for (const [k, rel] of Object.entries(MAP)) {
    it(`(a) ${k}: every golden row of ${rel.split("/").pop()}`, () => {
      const rows = goldRows(rel);
      const t = TABLE.golden[k]!;
      expect(t.length).toBe(rows.length);
      rows.forEach((p, i) => { expect(t[i]![1]).toBe(p[1]); expect(t[i]![2]).toBe(p[2]); expect(t[i]![3]).toBe(Number(p[3])); });
    });
  }
  it("(a) the count of cases with an anchor row equals the FACTS block's", () => {
    const m = /(\d+)\s+cases carry `anchor` rows/.exec(read("BRAIN.md"));
    expect(m).not.toBeNull();
    expect(anchoredCases()).toBe(Number(m![1]));
  });
});

describe("logic-and-measurement: the verdicts are the engine's", () => {
  it("(c1) the steam cycle: elements, energy, second law, exergy hold; mass is not applicable and says why", () => {
    const l = TABLE.runs.rankine.laws;
    expect(l.map((x) => x.law)).toEqual(["mass", "elements", "energy", "secondLaw", "exergy"]);
    expect(lawOf(l, "mass")!.verdict).toBe("NOT_APPLICABLE");
    expect(lawOf(l, "mass")!.reason).toBe("CLOSED_CYCLE");
    for (const law of ["elements", "energy", "secondLaw", "exergy"]) expect(lawOf(l, law)!.verdict).toBe("HOLDS");
    const units = TABLE.runs.rankine.lawUnits.filter((u) => u.law === "secondLaw");
    expect(units).toHaveLength(4);
    for (const u of units) { expect(u.outcome).toBe("HOLDS"); expect(Number(u.value)).toBeGreaterThan(-Number(u.tolerance)); }
  });
  it("(c2) the decanter and the sized exchanger: the energy row is NOT_JUDGED with the engine's reason", () => {
    for (const r of [TABLE.runs.pairScale["1.0"]!, TABLE.runs.hxGnielinski]) {
      expect(lawOf(r.laws, "energy")!.verdict).toBe("NOT_JUDGED");
      expect(lawOf(r.laws, "energy")!.reason).toBe("NO_UNIT_DECLARES_DUTIES");
    }
  });
  it("(c3) an efficiency above one is refused at the input: exit 2, the engine's sentence, five NOT_JUDGED rows", () => {
    const r = turbineRefusal();
    expect(r.exit).toBe(2);
    expect(r.error).toBe("ERROR: Turbine: eta must satisfy 0 < eta <= 1 (got 1.100000)");
    expect(r.laws).toHaveLength(5);
    for (const l of r.laws) { expect(l.verdict).toBe("NOT_JUDGED"); expect(l.reason).toBe("RUN_REFUSED"); }
  });
  it("(c4) every scaled run closes mass and elements as the cited pair does, and the second liquid goes between 0.7 and 0.5", () => {
    const rows = pairRows();
    for (const r of rows) {
      expect(r.massClosure).toBe(100);
      const run = TABLE.runs.pairScale[r.scale]!;
      expect(lawOf(run.laws, "mass")!.verdict).toBe("HOLDS");
      expect(lawOf(run.laws, "mass")!.value).toBe(lawOf(TABLE.runs.pairScale["1.0"]!.laws, "mass")!.value);
      expect(lawOf(run.laws, "elements")!.verdict).toBe("HOLDS");
      expect(r.verdict).toBe("PROVEN STABLE");
      expect(r.epsilon).toBe(-1e-3);
    }
    const f = rows.map((r) => r.goldenKmolH!);
    expect(f[0]!).toBeLessThan(f[1]!); expect(f[1]!).toBeLessThan(f[2]!); expect(f[2]!).toBeLessThan(f[3]!);
    expect(f[4]!).toBe(0);
    expect(rows[3]!.tmMin!).toBeLessThan(0); expect(rows[3]!.tmMin!).toBeGreaterThan(-1e-3 * 2);
    expect(rows[4]!.tmMin!).toBeGreaterThan(-1e-3);
    expect(TABLE.runs.liquidModel["UNIFAC"]!.certificate).toContain("NOT CERTIFIABLE");
    expect(certificateWord(TABLE.runs.liquidModel["ideal"]!.certificate)).toBe("NOT CERTIFIABLE");
  });
  it("(c5) the scaled records are damaged on purpose and say so", () => {
    for (const s of ["0.9", "0.8", "0.7", "0.5"]) {
      const rec = read(`tutorials/${PAIR_CASES[s]}/constant/parameters/UNIQUAC/nButanol-water.dat`);
      expect(rec).toMatch(/origin\s+assumed;/);
      expect(rec).toMatch(/DAMAGED ON PURPOSE|damaged on purpose/);
    }
  });
  it("(c6) the agreement of three models is within five per cent", () => {
    expect(agreementSpreadPct()!).toBeLessThan(5);
  });
});

describe("logic-and-measurement: the numbers", () => {
  it("(d1) the turbine: the case's golden work is the ladder's 0.85 row and the work is the proportion of the efficiency", () => {
    const g = gold("rankine", "kpi", "steamTurbine", "W_gen_kW")!;
    const rows = etaRows();
    expect(rows.find((r) => r.eta === "0.85")!.W!).toBeCloseTo(g, 6);
    for (const r of rows) expect(r.W!).toBeCloseTo(workAtEta(Number(r.eta))!, 1);
    expect(ceilingWork()!).toBeGreaterThan(g);
    expect(rows.every((r) => r.allHold)).toBe(true);
    expect(guessShortfallPct()!).toBeCloseTo(-17.65, 1);
  });
  it("(d2) the exchanger: the two correlations differ by 14 % in Nu, 5 % in U, 2 % in Q; the attenuation is 0.445", () => {
    const r = hxRatios();
    expect(r.Nu!).toBeCloseTo(0.8589, 4); expect(r.U!).toBeCloseTo(0.9516, 4); expect(r.Q!).toBeCloseTo(0.9782, 4);
    expect(r.attenuation!).toBeCloseTo(0.4455, 4);
    expect(r.tubeShare!).toBeGreaterThan(0.2); expect(r.tubeShare!).toBeLessThan(0.5);
  });
  it("(d3) the decanter's product: golden kmol/s times 3600 is the log's kmol/h", () => {
    for (const r of pairRows()) expect(r.goldenKmolH!).toBeCloseTo(TABLE.runs.pairScale[r.scale]!.butanolRichKmolPerH!, 3);
    expect(productChangePct("0.9")!).toBeCloseTo(11.9, 0);
    expect(productChangePct("0.7")!).toBeCloseTo(91, 0);
  });
  it("(d4) the anchors: the steam cycle's are a hand calculation, the splitter's are the plant's", () => {
    expect(anchorRowsOf("rankine")).toHaveLength(3);
    expect(read(`tutorials/${CASES.rankine}/expected`)).toMatch(/HAND/);
    for (const a of handAnchors()) expect(Math.abs(a.diffPct!)).toBeLessThan(0.2);
    const p = plantAnchors();
    expect(p[0]!.anchor!).toBeCloseTo(0.919174, 6);
    expect(p[0]!.engine!).toBeCloseTo(0.924335820102, 9);
    expect(Math.abs(p[0]!.diffPct!)).toBeLessThan(1);
  });
});

describe("logic-and-measurement: the knob, the tags and the wiring", () => {
  it("(e1) the knob is the steam-cycle chapter's: its bounds the engine's, its declared value the case's", () => {
    const k = KNOBS.find((x) => x.id === "turbineEta")!;
    expect(k.max).toBe(1);
    expect(k.declared).toBe(0.85);
    expect(read(`tutorials/${CASES.rankine}/system/flowsheetDict`)).toMatch(/eta\s+0\.85;/);
  });
  it("(b) every exhibit is tagged and the tags are the four words", () => {
    for (const t of Object.values(EXHIBIT_TAGS)) expect(["proves", "assumes", "hand check", "measures"]).toContain(t);
    expect(EXHIBIT_TAGS.anchorsHand).toBe("hand check");
    expect(EXHIBIT_TAGS.anchorsPlant).toBe("measures");
  });
  it("(b) the tool draws each exhibit with its tag", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(LogicAndMeasurementTool as (p: { results?: LogicRuns }) => JSX.Element, { results: { eta: null } })));
    for (const id of ["laws", "closures", "units", "efficiency", "correlation", "three-values", "pair-strength", "anchors-hand", "anchors-plant", "recall"])
      expect(html, id).toContain(`data-card="${id}"`);
    const cards = html.match(/data-card="(?!recall)[^"]+"/g) ?? [];
    const tagged = html.match(/data-card="[^"]+" data-tag="/g) ?? [];
    expect(tagged.length).toBe(cards.length);
    expect(html).toContain("NO_UNIT_DECLARES_DUTIES");
    expect(html).toContain("CLOSED_CYCLE");
    expect(html).toContain("PROVEN STABLE");
  });
  it("(e2) a live run's laws are read from the file the engine wrote", () => {
    const csv = "law,severity,holds,violates,notJudged,verdict,numbers,reason,detail,value,band,scope,ref\n"
      + "energy,ALARM,0,0,1,NOT_JUDGED,x,NO_UNIT_DECLARES_DUTIES,\"no unit declares, a duty\",,100 +- 0.5 %,per unit,r\n";
    const rows = lawRowsOf({ csvFiles: { "reports/laws/summary.csv": csv } } as never)!;
    expect(rows[0]!.verdict).toBe("NOT_JUDGED");
    expect(rows[0]!.detail).toBe("no unit declares, a duty");
  });
  it("(f) registry, theory label, the three homes and the lesson", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "logic-and-measurement")!;
    expect(t.theory).toBe("sec:logic-and-measurement");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:logic-and-measurement}");
    const ids = LOGIC_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["law-verdict", "model-assumption", "validation-anchor"]);
    for (const s of LOGIC_STEPS) for (const d of s.defines ?? []) for (const term of d.terms) expect(["holds", "assumption", "verdict", "anchor"]).not.toContain(term);
    expect(LOGIC_LIMITS.length).toBeGreaterThan(3);
  });
});

describe("logic-and-measurement: steps 8 and 9, the quiz and the place in the tree", () => {
  it("(g1) near the critical point the equations spread and the roots differ; far from it they agree", () => {
    expect(eosSpread("v450")!).toBeLessThan(1.01);
    expect(eosSpread("v650")!).toBeGreaterThan(2);
    const rows = eosRows();
    expect(rows.map((r) => r.roots650)).toEqual([1, 1, 2]);
    const ref = eosReference();
    // C656 (1): the molar mass is the engine's, and each percentage is M/v against the reference density
    expect(eosMolarMass()).toBe(18.015);
    for (const r of rows) {
      expect(r.dev450!).toBeCloseTo(100 * (18.015e-3 / r.v450! / ref.rho450! - 1), 9);
      expect(Math.abs(r.dev450!)).toBeLessThan(0.2);
      expect(Math.abs(r.dev650!)).toBeGreaterThan(25);
    }
    // by hand, SRK at 450 K and 1 bar: 0.018015 / 0.0372315 = 0.48387 against 0.48458 kg/m3
    expect(rows[0]!.dev450!).toBeCloseTo(-0.15, 2);
    expect(rows[2]!.dev650second!).toBeGreaterThan(50);
    expect(ref.roots650).toBe(1);
    expect(ref.rho650!).toBeCloseTo(388.4927, 3);
  });
  it("(g2) the simple law follows Pitzer-HMW when dilute and departs from it in a brine; the advisory is the engine's line", () => {
    const rows = daviesRows();
    expect(Math.abs(rows[0]!.ratio! - 1)).toBeLessThan(0.002);
    expect(rows[rows.length - 1]!.ratio!).toBeGreaterThan(3);
    expect(daviesAdvisory()).toContain("indicative beyond");
    expect(daviesAdvisory()).toContain("0.5 mol/kg");
  });
  it("(g3) one number: Pitzer-HMW at one molal is the value of the fit-consistency case, and the fit is a few parts in a thousand", () => {
    const hw = hamerWu();
    const one = daviesRows().find((r) => r.m === "1.0")!;
    expect(one.hmw!).toBeCloseTo(hw.gamma1m!, 5);
    expect(hw.aadPct!).toBeLessThan(0.2);
    expect(hw.nMeasured!).toBeGreaterThan(5);
  });
  it("(g4) the quiz keys are computed from the rows and the problems have worked solutions", () => {
    expect(LOGIC_QUIZ).toHaveLength(5);
    const q2 = LOGIC_QUIZ.find((q) => q.id === "work-at-half")!;
    expect(q2.options[q2.correct]).toContain(String(Number(workAtEta(0.5)!.toPrecision(4))));
    expect(q2.options[0]).not.toBe(q2.options[q2.correct]);
    for (const q of LOGIC_QUIZ) for (const n of q.steps) expect(LOGIC_STEPS.some((s) => s.n === n)).toBe(true);
    const sol = problemSolutions();
    expect(LOGIC_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3]);
    for (const p of LOGIC_PROBLEMS) expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
    expect(sol[2]!.lines.join(" ")).toContain("outside the window");
  });
  it("(g5) the chapter is the last child of How Choupo works, live, with the node's line and intro saying four", () => {
    const node = CURRICULUM_TREE.children.find((n) => "id" in n && n.id === "how-choupo-works") as { children: { tool?: string }[]; line: string; intro: string; entry: string };
    expect(node.children.map((c) => c.tool)).toEqual(["case-assembly", "run-log", "useful-model", "logic-and-measurement"]);
    expect(node.entry).toBe("case-assembly");
    expect(node.intro).toContain("Four chapters");
    expect(node.line).not.toContain("two pages");
    expect(METHOD_TOOLS.find((m) => m.id === "logic-and-measurement")!.status).toBe("live");
    expect(LOGIC_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });
  it("(g6) the tool draws the two new exhibits with their tags, the quiz and the problems", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(LogicAndMeasurementTool as (p: { results?: LogicRuns }) => JSX.Element, { results: { eta: null } })));
    expect(html).toContain('data-card="critical-point"');
    expect(html).toContain('data-card="electrolyte-range"');
    for (const q of LOGIC_QUIZ) expect(html).toContain(`data-quiz-question="${q.id}"`);
    for (const p of LOGIC_PROBLEMS) expect(html).toContain(`data-problem="${p.n}"`);
    expect(html).toContain('data-tag="assumes"');
  });
});
