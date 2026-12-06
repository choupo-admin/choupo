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
  The effectiveness-NTU lesson.  Every arithmetic claim the page makes is
  RECOMPUTED here from the tool's own `epsilonNtu` -- the closed forms it
  draws and the engine transcribes -- rather than quoted.  A page that named
  a ceiling its own curves do not have, or a number its own plot does not
  show, would be teaching against its own code, and this file is what makes
  that fail rather than ship.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { ENTU_LIMITS, ENTU_STEPS } from "../src/ui/methods/epsilonNtuLesson.js";
import { epsilonNtu } from "../src/ui/methods/EpsilonNtuTool.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/EpsilonNtuTool.tsx", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => ENTU_STEPS.find((s) => s.n === n)!;

describe("the lesson runs end to end", () => {
  it("has five steps, numbered without a gap", () => {
    expect(ENTU_STEPS).toHaveLength(5);
    expect(ENTU_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
  });

  it("opens on the question LMTD cannot answer", () => {
    //  The whole reason the method exists: the log-mean route needs all four
    //  terminal temperatures, and a design problem has only the two inlets.
    //  A page that opened with the definition of epsilon would have skipped
    //  the only motivation a student needs.
    const s1 = step(1);
    expect(prose(s1.body)).toContain("all four terminal temperatures");
    expect(prose(s1.body)).toContain("the two inlets and a piece of hardware");
    expect(s1.formula).toContain(String.raw`Q = U A\, \Delta T_\mathrm{lm}`);
    expect(s1.formula).toContain(String.raw`Q = \varepsilon\, C_\mathrm{min} (T_{h,\mathrm{in}} - T_{c,\mathrm{in}})`);
    //  And it says which route the engine actually takes, which is checkable
    //  in HeatExchanger.cpp: eps-NTU first, LMTD afterwards as a cross-check.
    expect(prose(s1.note!)).toContain("only then computes the LMTD");
  });

  it("derives Q_max and says why it is C_min and not C_max", () => {
    const s2 = step(2);
    expect(s2.formula).toContain(String.raw`C_\mathrm{min} &= \min(C_\mathrm{hot},\, C_\mathrm{cold})`);
    expect(s2.formula).toContain(String.raw`Q_\mathrm{max} &= C_\mathrm{min} (T_{h,\mathrm{in}} - T_{c,\mathrm{in}})`);
    //  The REASON, not just the rule: giving the full swing to the larger-C
    //  stream drives the smaller-C one past its partner's inlet.
    expect(prose(s2.body)).toContain("past the other stream's inlet temperature");
    expect(prose(s2.body)).toContain("straight past its partner's inlet");
  });

  it("defines the two dimensionless numbers, and refuses to call ε an efficiency", () => {
    const s3 = step(3);
    expect(s3.formula).toContain(String.raw`\varepsilon &= \frac{Q}{Q_\mathrm{max}}`);
    expect(s3.formula).toContain(String.raw`\mathrm{NTU} &= \frac{U A}{C_\mathrm{min}}`);
    expect(prose(s3.note!)).toContain("not a thermodynamic efficiency");
    //  2026-09-28 (external review, verified): the cap on Q is the SECOND
    //  law's, and eps = 1 destroys no availability for a balanced
    //  counter-current exchanger.  This pin used to hold the wrong wording.
    expect(prose(s3.note!)).not.toContain("first-law maximum");
    expect(prose(s3.note!)).toContain("largest duty the second law allows");
    expect(prose(s3.note!)).toContain("Only a balanced counter-current");
  });

  it("gives C_r its own step and both bracketing limits", () => {
    const s4 = step(4);
    expect(s4.formula).toContain(String.raw`C_r = \dfrac{C_\mathrm{min}}{C_\mathrm{max}}`);
    expect(s4.formula).toContain(String.raw`\varepsilon = 1 - \exp(-\mathrm{NTU})`);
    expect(s4.formula).toContain(String.raw`\varepsilon = \dfrac{\mathrm{NTU}}{1 + \mathrm{NTU}}`);
    //  C_r = 0 is where the arrangement stops mattering; C_r = 1 is where it
    //  matters most.  Both halves, or the chart stays unreadable.
    expect(prose(s4.note!)).toContain("all three arrangements collapse onto one curve");
    expect(prose(s4.note!)).toContain("the hardest case");
  });
});

describe("the arithmetic the page prints is the arithmetic the code evaluates", () => {
  it("C_r = 0 really does collapse all three arrangements onto 1 − exp(−NTU)", () => {
    //  Step 4's first limit, recomputed from the tool's own closed forms.
    for (const NTU of [0.5, 1, 3, 6]) {
      const limit = 1 - Math.exp(-NTU);
      for (const cfg of ["counter", "co", "shell2pass"] as const)
        expect(epsilonNtu(cfg, NTU, 0), `${cfg} at NTU ${NTU}`)
          .toBeCloseTo(limit, 12);
    }
  });

  it("C_r = 1 counter-current really is NTU/(1+NTU)", () => {
    for (const NTU of [1, 3, 6, 50])
      expect(epsilonNtu("counter", NTU, 1)).toBeCloseTo(NTU / (1 + NTU), 12);
  });

  it("Q_max IS the infinite-area counterflow duty — and only counterflow reaches it", () => {
    //  Step 2's note.  Counter-current climbs to eps = 1 at every C_r; the
    //  other two do not, which is the whole content of the sentence.
    for (const Cr of [0, 0.25, 0.5, 0.75, 1])
      expect(epsilonNtu("counter", 1e6, Cr), `counter at C_r ${Cr}`)
        .toBeCloseTo(1, 5);
    expect(epsilonNtu("co", 1e6, 0.5)).toBeLessThan(0.9);
    expect(epsilonNtu("shell2pass", 1e6, 0.5)).toBeLessThan(0.9);
  });

  it("the co-current ceiling is 1/(1+C_r), so C_r = 1 really does stop at 0.5", () => {
    //  Step 4's note names 0.5 and step 5 names 0.667.  Both are recomputed
    //  from epsilonNtu at an NTU large enough that more area buys nothing.
    expect(epsilonNtu("co", 1e9, 1)).toBeCloseTo(0.5, 9);
    expect(prose(step(4).note!)).toContain("1/(1 + C_r) = 0.5");
    expect(epsilonNtu("co", 1e9, 0.5).toFixed(3)).toBe("0.667");
    expect(prose(step(5).body)).toContain("its ceiling is 1/(1 + C_r) = 0.667");
    //  And the claim that eps = 0.7 at C_r = 0.5 is UNREACHABLE co-current —
    //  the point of naming a ceiling at all.
    expect(epsilonNtu("co", 1e9, 0.5)).toBeLessThan(0.7);
  });

  it("the flattening numbers in step 5 are the tool's own curve", () => {
    //  "At C_r = 0.5 the first three NTU buy 0.87; the next three buy 0.10
    //  more."  Quoted nowhere: recomputed, at the same rounding the prose
    //  prints, so a changed closed form moves the sentence or fails here.
    const e3 = epsilonNtu("counter", 3, 0.5);
    const e6 = epsilonNtu("counter", 6, 0.5);
    expect(e3.toFixed(2)).toBe("0.87");
    expect((e6 - e3).toFixed(2)).toBe("0.10");
    const s5 = prose(step(5).body);
    expect(s5).toContain("first three NTU buy an effectiveness of 0.87");
    expect(s5).toContain("buy 0.10 more");
    //  The SHAPE claim behind the numbers: each extra NTU buys less than the
    //  one before it, over the whole plotted range.
    let prevGain = Infinity;
    for (let n = 1; n <= 6; ++n) {
      const gain = epsilonNtu("counter", n, 0.5) - epsilonNtu("counter", n - 1, 0.5);
      expect(gain, `NTU ${n - 1}->${n} must buy less than the step before`)
        .toBeLessThan(prevGain);
      prevGain = gain;
    }
  });
});

describe("the design consequence, and the honest half", () => {
  it("says the trade-off is decided by prices, not by this plot", () => {
    //  A page that stopped at "beyond the bend you buy little" would invite
    //  a threshold read as a rule.  The cost side is not on the chart and
    //  the page must say so.
    const s5 = step(5);
    expect(prose(s5.body)).toContain("paying area for duty that is no longer there");
    expect(prose(s5.note!)).toContain("depends on prices");
    expect(prose(s5.note!)).toContain("pumping power");
  });

  it("keeps every limit, each naming something the code really omits", () => {
    const ids = ENTU_LIMITS.map((l) => l.id);
    for (const id of ["sensible-only", "constant-U", "no-fouling",
      "no-pressure-drop", "arrangements"])
      expect(ids, `limit ${id} went missing`).toContain(id);
    expect(ENTU_LIMITS).toHaveLength(5);
  });

  it("does not let the C_r = 0 curve be mistaken for a phase change the unit models", () => {
    //  HeatExchanger.cpp forms its DUTY from sensible capacity rates, c_p
    //  read from the declared phase; the outlet state is inverted from the
    //  enthalpy afterwards (vf a result since 2026-09-08, a pure stream's
    //  plateau quality pinned since C36).  So the chart's C_r = 0 line is
    //  reachable on the plot and NOT by boiling a stream in this unit's
    //  eps-NTU.
    const l = ENTU_LIMITS.find((x) => x.id === "sensible-only")!;
    expect(prose(l.body)).toContain("is not something this unit solves");
    expect(prose(l.body)).toContain("starving one side's flow");
    //  And the caption under the chart says the same thing where the curve
    //  is actually drawn.
    expect(prose(SRC)).toContain("models sensible heat only");
  });

  it("qualifies the DUTY of a phase change and the scope of U·A·LMTD (C150 R14)", () => {
    //  A warning on the outlet does not validate a sensible duty: the page
    //  says the engine announces the DUTY, and that the plain U·A·LMTD check
    //  holds only for one pass with both sides single-phase.
    const l = prose(ENTU_LIMITS.find((x) => x.id === "sensible-only")!.body);
    expect(l).toContain("is not the duty of a condenser or an evaporator");
    expect(l).toContain("the duty (not only the outlet) rests on a sensible model");
    expect(l).toContain("the same ratio but not the same physics");
    const n = prose(step(1).note!);
    expect(n).toContain("Q = U·A·F·ΔT_lm");
    expect(n).not.toMatch(/if they disagree, one of them is wrong\.$/);
    const src = readFileSync(new URL(
      "../../src/unitOperations/heatTransfer/HeatExchanger.cpp", import.meta.url),
      "utf-8");
    expect(src).toContain("a side changed phase: ");
    expect(src).toContain("implied F = Q /");
  });

  it("names the fouling, pressure-drop and arrangement gaps concretely", () => {
    const byId = Object.fromEntries(ENTU_LIMITS.map((l) => [l.id, l]));
    expect(prose(byId["no-fouling"]!.body)).toContain("no fouling term");
    //  The dP is COMPUTED in geometry mode and never applied -- reported is
    //  not the same as charged, and the difference is the honest part.
    expect(prose(byId["no-pressure-drop"]!.body))
      .toContain("reported and not applied");
    //  The unit reads `flow` as a word from a CLOSED set and REFUSES
    //  anything else by name (HeatExchanger.cpp:124-138).  The page claimed
    //  the opposite -- that an unknown word falls back to counter-current
    //  silently -- describing behaviour deliberately removed from the
    //  engine, and this test pinned the stale wording verbatim, which is
    //  how a false claim becomes a maintained invariant.  Corrected
    //  2026-08-31; the old sentence is asserted ABSENT so it cannot return.
    expect(prose(byId["arrangements"]!.body)).toContain("refused by name");
    expect(prose(byId["arrangements"]!.body))
      .not.toContain("silently counter-current rather than refused");
    expect(prose(byId["arrangements"]!.body)).toContain("Crossflow");
    //  One U for the whole area, while each c_p IS taken at a mean T -- the
    //  asymmetry is real and is stated rather than smoothed over.
    expect(prose(byId["constant-U"]!.body)).toContain("used unchanged along the entire area");
  });
});

describe("the tool renders it as a scrolling lesson", () => {
  //  Comments are not code: the header describes the page, so the panel test
  //  reads the stripped source (the hunterNash precedent).
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

  //  C535: the page renders through the ONE renderer (lessonDocument.tsx), which owns
  //  the scrolling root, the 940 px column and the fixed section order.
  const DOCSRC = readFileSync(
    resolve(__dirname, "../src/ui/methods/lessonDocument.tsx"), "utf8");

  it("scrolls, is centred, and is no longer a panel", () => {
    expect(DOCSRC).toContain('overflowY: "auto"');
    expect(DOCSRC).toContain("maxWidth: 940");
    expect(code).not.toContain("MethodSetupRail");
    expect(code).toContain('<LessonDocument tool="entu"');
  });

  it("has ONE page, so the empty state carries the lesson too", () => {
    //  No second scrolling root and no early return: the no-data branch is a
    //  cell INSIDE the bench card, which sits between the steps in the doc.
    expect((SRC.match(/overflowY: "auto"/g) ?? []).length).toBe(0);
    expect(SRC).toContain("No exchanger point in this run");
    expect(SRC).toContain("try: [{ kind: \"bench\", node: watchCard }, { kind: \"bench\", node: benchCard }]");
  });

  it("has ONE lesson document, with every step, the quiz and the limits in it", () => {
    expect((SRC.match(/const doc: LessonDoc = /g) ?? []).length).toBe(1);
    expect(SRC).toContain("steps: ENTU_STEPS, quiz: ENTU_QUIZ, limits: ENTU_LIMITS");
    expect(SRC).toContain("lead,");
  });

  it("renders the definitions before the chart and the consequence after", () => {
    //  DEV.md 4c C277: the figure comes second -- step 1 opens the page and
    //  steps 2-4 explain what the student has just watched.  The skeleton's
    //  order is question, try, see, why.
    const at = (t: string) => SRC.indexOf(t);
    const q = at("question: [{ kind: \"step\", n: 1 }]");
    const tr = at("try: [");
    const see = at("see: [{ kind: \"step\", n: 2 }, { kind: \"step\", n: 3 }, { kind: \"step\", n: 4 }]");
    const why = at("why: [{ kind: \"step\", n: 5 }]");
    expect(q).toBeGreaterThan(0);
    expect(q).toBeLessThan(tr);
    expect(tr).toBeLessThan(see);
    expect(see).toBeLessThan(why);
    expect(at("<SolvedView")).toBeGreaterThan(0);
  });

  it("puts the knobs in a two-column grid beside the chart, one column on a phone", () => {
    //  The desk keeps the rail beside the chart; a phone stacks them, the
    //  posture read from the ONE home (methodsChrome.useNarrowViewport).
    //  `minmax(0, 1fr)` and never a bare `1fr`: a bare one lets a child's
    //  min-content widen the column past a 390 px screen (bin/checkGui's
    //  past-the-right-edge arm, 2026-10-10).
    expect(SRC).toContain("const narrow = useNarrowViewport();");
    expect(SRC).toContain('? "minmax(0, 1fr)" : "minmax(200px, 240px) minmax(0, 1fr)"');
    expect(SRC).toContain("gridTemplateColumns: rail");
    expect(SRC).not.toContain('gridTemplateColumns: "minmax(200px, 240px) 1fr"');
    expect(SRC).toContain("<Stack gap={8}>{controls}</Stack>");
  });

  it("sets the equations as mathematics, in a bordered box", () => {
    //  THE BORDER CHANGED, and the change is the point.  This tool drew its
    //  formula boxes with a FULL 1px border while fifteen of its siblings drew
    //  a 3px left rule -- one of SEVEN variants the seventeen private copies
    //  of the step renderer had drifted into.  They now share one renderer
    //  (methods/lessonStep.tsx) and this tool's boxes look like the rest.
    //  Asserting the old border here would be pinning the drift.
    const shared = readFileSync(
      resolve(__dirname, "../src/ui/methods/lessonStep.tsx"), "utf8");
    //  THE EQUATIONS ARE SET AS MATHEMATICS, not as monospace text
    //  (2026-09-22).  The shared renderer hands every formula to KaTeX
    //  through methods/lessonTex.ts; the bordered block around it is the
    //  same 3px left rule it always was.  `ff="monospace"` survives in
    //  that file for the derivation numbering and for the SOURCE shown
    //  when a formula does not parse -- neither of which is the equation,
    //  so asserting it here would pin the wrong thing.
    expect(shared).toContain('<Tex src={step.formula} mode="display" />');
    expect(shared).toMatch(/borderLeft: `3px solid \$\{BORDER\}`/);
  });

  it("still prints the engine's refusal verbatim, and keeps the no-match finding", () => {
    //  A refusal is a teaching surface and must never be paraphrased away by
    //  a layout change; nor may the cross-check finding be dropped.
    expect(SRC).toContain("{err}");
    expect(SRC).toContain('title="The engine refused this run"');
    expect(SRC).toContain("no configuration matches — a finding");
    expect(SRC).toContain("The engine&apos;s point never moves");
  });

  it("renders the limits from the data, not from a second copy in the tool", () => {
    expect(SRC).toContain("limits: ENTU_LIMITS");
    //  The bordered formula box and the step walk now live in ONE
    //  place (methods/lessonStep.tsx), so pinning them in THIS
    //  tool's source pinned a copy that no longer exists.  The
    //  stronger claim, and the one that survives the next change to
    //  how a step is drawn, is that the tool uses the shared
    //  renderer rather than a seventeenth private one.
    expect(SRC).toContain("steps: ENTU_STEPS");
    expect(SRC).not.toContain("ENTU_STEPS.find");
  });
});
