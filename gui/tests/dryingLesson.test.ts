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
  The batch-drying lesson.  The claims that CAN be checked are checked rather
  than quoted:

    * the falling-rate law the page prints is read back out of BatchDryer.cpp,
      so a page teaching a law the engine does not run fails here;
    * the tail-time expression in the consequences step is recomputed as the
      inverse of the exponential the previous step prints, so a typo in either
      separates them;
    * the strict inequality the page describes at X_c is asserted against the
      tool's own classifier.

  The honesty half is pinned as prose, because that is what it is: the page
  must go on saying that X_c is DECLARED and that the solid's temperature is
  NOT integrated.  Both are the kind of sentence a later edit removes for
  reading smoothly, and both are the reason the page is trustworthy.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { DRYING_LIMITS, DRYING_STEPS } from "../src/ui/methods/dryingLesson.js";
import { classifyPeriods } from "../src/ui/methods/DryingCurveTool.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/DryingCurveTool.tsx", import.meta.url), "utf-8");
const ENGINE = readFileSync(
  new URL("../../src/unitOperations/batch/BatchDryer.cpp", import.meta.url),
  "utf-8");
const CURVE = readFileSync(
  new URL("../../src/unitOperations/heatTransfer/DryingCurve.cpp", import.meta.url),
  "utf-8");

const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => DRYING_STEPS.find((s) => s.n === n)!;

describe("the lesson is complete and numbered", () => {
  it("has eight steps (five of the curve, three of the cards), numbered without a gap", () => {
    expect(DRYING_STEPS).toHaveLength(8);
    expect(DRYING_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("gives every step a title and a body", () => {
    for (const s of DRYING_STEPS) {
      expect(s.title.length, `step ${s.n} has no title`).toBeGreaterThan(0);
      expect(s.body.length, `step ${s.n} has no body`).toBeGreaterThan(120);
    }
  });

  it("carries a formula on every step that makes a quantitative claim", () => {
    //  All five do: the dry-basis definition, the wet bulb + constant flux,
    //  the constant-rate leg, the falling-rate law, and the tail time.
    for (const n of [1, 2, 3, 4, 5])
      expect(step(n).formula, `step ${n} lost its formula`).toBeTruthy();
  });
});

const limit = (id: string) => DRYING_LIMITS.find((l) => l.id === id)!;

describe("the two regimes, and what controls each", () => {
  it("step 1 says the control changes hands, and defines X on the DRY basis", () => {
    const s = step(1);
    expect(prose(s.body)).toContain("the rate is set by the air");
    expect(prose(s.body)).toContain("the rate is set by the solid");
    expect(s.formula).toContain(String.raw`X = \frac{m_\mathrm{moisture}}{m_\mathrm{drySolid}}`);
  });

  it("step 2 puts the surface at the WET BULB and draws the safety consequence", () => {
    const s = step(2);
    expect(prose(s.body)).toContain("wet-bulb");
    //  The pedagogical point: cool while it dries, hence safe for a
    //  heat-sensitive product.  A page that gave the wet bulb as a number
    //  without this would have taught nothing.
    expect(prose(s.body)).toContain("heat-sensitive");
    expect(prose(s.body)).toMatch(/cool/);
    expect(s.formula).toContain(String.raw`R_c &= k_Y`);
    expect(s.formula).toContain(String.raw`Y_\mathrm{sat}(T_\mathrm{wb})`);
  });

  it("step 2 declares the two hypotheses it runs on, rather than implying a correlation", () => {
    //  Lewis = 1 is what makes the heat and mass statements the same one, and
    //  k_Y is DECLARED equipment data -- there is no Nusselt or Sherwood
    //  correlation anywhere in this unit, so the page must not suggest one.
    const note = prose(limit("wet-bulb-solver").body);
    expect(note).toContain("Lewis = 1");
    expect(note).toContain("declared sample and equipment data");
    expect(note).toContain("not a correlation");
  });

  it("step 4 hands control to the solid and says the surface warms", () => {
    const s = step(4);
    expect(prose(s.body)).toContain("travel from inside the solid");
    expect(prose(s.body)).toContain("dry-bulb");
  });
});

describe("the honesty half — what is DECLARED versus what is COMPUTED", () => {
  it("step 3 says plainly that X_c is an input, not a prediction", () => {
    const s = step(3);
    const note = prose(limit("declared-critical-moisture").body);
    expect(note).toContain("is an input");
    expect(note).toContain("operation.criticalMoisture");
    expect(prose(s.body)).toContain("here you declare it");
    //  And the corollary a student needs: reading the corner off the plot
    //  recovers the declaration, so it is not evidence of anything.
    expect(note).toContain("recovers what was");
    expect(note).toContain("t_critical");
    //  Still true of the material: X_c moves with the drying conditions.
    expect(prose(s.body)).toContain("not a pure");
  });

  it("step 4 marks the falling-rate law a CHOICE and the warm-up NOT computed", () => {
    const note = prose(limit("falling-rate-law").body);
    const body = prose(step(4).body);
    expect(body).toContain("a modelling choice");
    expect(note).toContain("no internal diffusion coefficient");
    //  Until 2026-09-29 the note said the model had "only ONE falling-rate
    //  period"; a declared characteristic curve (a table) can carry two, so
    //  the note says whose choice the linear law is and forbids the old claim.
    expect(note).not.toContain("only ONE falling-rate period");
    expect(note).toContain("hypothetical teaching curve");
    expect(note).toContain("two falling-rate periods");
    //  The sharpest one: the page describes a warm-up the model does not
    //  integrate, and must say so in the same breath.
    expect(body).toContain("does not compute the warm-up");
    expect(body).toContain("temperature is not integrated");
    expect(body).toContain("cannot tell you how hot it gets");
  });

  it("step 7 keeps X_eq a RESULT and does not claim it was declared", () => {
    expect(prose(step(7).body)).toContain("X_eq here is a result");
    expect(prose(step(7).body)).toContain("GAB isotherm");
    expect(prose(limit("time-to-target-and-floor").body)).toContain("GAB isotherm");
  });
});

describe("the design consequences, which are the point of the page", () => {
  it("states the time/water split and the sizing error it causes", () => {
    const body = prose(step(5).body);
    //  W1 (student review 2026-11-28): the share of the TIME in each period
    //  is not "usually the tail"; it depends on X_c and the target.  On the
    //  witness (t_c 1027.7 s, tau 595 s, X 0.30 -> 0.05) the constant stretch
    //  is the longer (1.03 ks against 0.66 ks).
    expect(body).toContain("not fixed");
    expect(body).toContain("1.03 ks");
    expect(body).toContain("0.66 ks");
    expect(body).not.toContain("most of the time is usually");
    expect(body).toContain("falling-rate");
    //  Named as an UNDER-estimate, and with the mechanism (pricing the whole
    //  job at the fastest rate it ever achieves).
    expect(body).toContain("underestimate");
    expect(body).toContain("fastest rate it ever achieves");
    //  the hand arithmetic behind the numbers quoted in the text
    const tc = 1027.7, tau = 595.0, Xeq = 0.0158;
    const tail = tau * Math.log((0.12 - Xeq) / (0.05 - Xeq));
    expect(tail).toBeCloseTo(662.9, 0);
    expect(tc).toBeGreaterThan(tail);
    expect(tc + tail).toBeCloseTo(1690.6, 0);
  });

  it("states the equilibrium floor and what actually moves it", () => {
    const body = prose(step(7).body);
    expect(body).toContain("X_eq is a floor");
    expect(body).toContain("no amount of extra time");
    expect(body).toContain("drier or hotter air, not a longer run");
  });
});

describe("the printed arithmetic is the arithmetic the engine runs", () => {
  it("prints the falling-rate law BatchDryer.cpp evaluates", () => {
    //  The engine's one expression, read back out of the source: a page
    //  printing a different law would be teaching against its own solver.
    //  Since 2026-09-29 the law has two halves: BatchDryer normalises the
    //  free moisture and DryingCurve evaluates the curve on it.  The page's
    //  witness declares the POWER curve f = Phi^n (n = 1 by default, the
    //  n knob moves it), so the page prints the power branch.
    expect(ENGINE).toContain("R_c_ * curve_.f((X - X_eq_) / (X_c_ - X_eq_))");
    expect(CURVE).toContain("case Shape::power: return std::pow(phi, n_);");
    expect(CURVE).toMatch(/default:\s+return phi;/);
    const f = step(4).formula!.replace(/\s+/g, "");
    expect(f).toContain(String.raw`R&=R_c\,f(\Phi)`);
    expect(f).toContain(String.raw`\Phi=\frac{X-X_\mathrm{eq}}{X_c-X_\mathrm{eq}}`);
    expect(f).toContain(String.raw`f(\Phi)=\Phi^{n}`);
  });


  it("prints the strict inequality the classifier uses", () => {
    //  BatchDryer::flux_ is `if (X > X_c_) return R_c_;`, so a sample sitting
    //  exactly ON X_c is already falling-rate.  The page's caption says so;
    //  this asserts the tool's classifier agrees.
    expect(ENGINE).toContain("if (X > X_c_) return R_c_;");
    expect(classifyPeriods([0.2, 0.12, 0.05], 0.12))
      .toEqual(["constant", "falling", "falling"]);
  });

  it("the tail-time expression is the inverse of the exponential above it", () => {
    //  Recomputed rather than eyeballed: step 4 prints the forward form and
    //  step 5 prints its inverse, and a typo in either would separate them.
    expect(step(4).formula).toContain(String.raw`\exp\!\left(-\frac{t - t_c}{\tau}\right)`);
    expect(step(5).formula).toContain(String.raw`\tau \ln\!\left(\frac{X_c - X_\mathrm{eq}}{X - X_\mathrm{eq}}\right)`);
    const tc = 1027.7, tau = 595.0, Xc = 0.12, Xeq = 0.0158;
    for (const t of [1100, 1500, 2000, 3000]) {
      const X = Xeq + (Xc - Xeq) * Math.exp(-(t - tc) / tau);
      expect(tc + tau * Math.log((Xc - Xeq) / (X - Xeq))).toBeCloseTo(t, 6);
    }
  });

  it("the tail really is unbounded, which is what makes X_eq a floor", () => {
    //  The claim "no amount of extra time gets you below X_eq" is checked on
    //  the printed expression itself: the time to reach X diverges as X
    //  approaches X_eq from above.
    const tc = 1027.7, tau = 595.0, Xc = 0.12, Xeq = 0.0158;
    const t = (X: number) => tc + tau * Math.log((Xc - Xeq) / (X - Xeq));
    expect(t(Xeq + 1e-3)).toBeGreaterThan(t(Xeq + 1e-2));
    expect(t(Xeq + 1e-12)).toBeGreaterThan(t(Xeq + 1e-3));
    expect(Number.isFinite(t(Xeq))).toBe(false);
  });

  it("the constant-rate leg is the engine's own hand check", () => {
    //  t_c = m_s (X_0 - X_c)/(R_c A) is the expression BatchDryer announces as
    //  its hand check at initialise.
    expect(step(3).formula).toContain(String.raw`\frac{m_s (X_0 - X_c)}{R_c\, A}`);
    expect(ENGINE).toContain("m_solid_ * (X_0_ - X_c_) / (R_c_ * area_)");
  });

  it("tau is the engine's tau", () => {
    expect(step(4).formula).toContain(String.raw`\tau = \frac{m_s (X_c - X_\mathrm{eq})}{R_c\, A}`);
    expect(ENGINE).toContain("m_solid_ * (X_c_ - X_eq_) / (R_c_ * area_)");
  });
});

describe("every limit survives, and each says something specific", () => {
  it("keeps all ten ids", () => {
    const ids = DRYING_LIMITS.map((l) => l.id);
    for (const id of [
      "declared-critical-moisture", "falling-rate-law", "solid-temperature",
      "constant-air", "no-spatial-resolution",
      "declared-transfer-coefficient", "energy-from-outside",
      "wet-bulb-solver", "time-to-target-and-floor", "spray-numbers",
    ]) expect(ids, `limit ${id} went missing`).toContain(id);
    expect(DRYING_LIMITS).toHaveLength(10);
  });


  it("names the absences that were actually checked in the source", () => {
    //  Each of these was read off BatchDryer.{H,cpp} before being asserted:
    //  no diffusion or case-hardening mechanism, no integrated solid T, a
    //  constant declared air, a single lumped inventory, a declared k_Y, and
    //  a latent load published rather than ledgered.
    expect(prose(limit("falling-rate-law").body)).toContain("case hardening");
    expect(prose(limit("falling-rate-law").body))
      .toContain("one falling-rate period");
    expect(prose(limit("solid-temperature").body))
      .toContain("cannot tell you the product temperature");
    expect(prose(limit("constant-air").body)).toContain("does not humidify");
    expect(prose(limit("no-spatial-resolution").body)).toContain("shrinkage");
    expect(prose(limit("no-spatial-resolution").body)).toContain("bed depth");
    expect(prose(limit("declared-transfer-coefficient").body))
      .toContain("Sherwood");
    expect(prose(limit("energy-from-outside").body)).toContain("UNAVAILABLE");
  });

  it("the engine really does refuse to price the drying heat", () => {
    //  The energy limit is a claim about the engine, so it is checked there.
    expect(ENGINE).toContain("outside the campaign boundary");
    expect(ENGINE).toContain("latentDuty_kW");
  });
});

describe("the tool renders it as a scrolling lesson", () => {
  it("scrolls, is centred, and is no longer a panel", () => {
    //  C535: scroll container and 940 px stack now live in lessonDocument.tsx.
    const DOC = readFileSync(
      new URL("../src/ui/methods/lessonDocument.tsx", import.meta.url), "utf8");
    expect(DOC).toContain('overflowY: "auto"');
    expect(DOC).toContain("maxWidth: 940");
    expect(SRC).toContain("<LessonDocument");
    expect(SRC).not.toContain("MethodSetupRail");
  });

  it("poses the question, then draws the curve, then explains it", () => {
    //  REVISED (DEV.md 4c C277): steps 2-4 used to sit above the plot; the
    //  figure a student stays for was met below four sections of prose.  Step
    //  1 still comes first, the plot second, steps 2-5 after it.
    //  Matched at the RENDER site (`<XversusTSvg`), never at a definition or
    //  an import: an index taken anywhere else would compare the steps
    //  against a line thousands of characters from where the plot appears.
    const plot = SRC.indexOf("<XversusTSvg t={view.t}");
    expect(plot).toBeGreaterThan(0);
    expect(SRC.indexOf("{lessonStep(1)}"), "step 1 is after the plot")
      .toBeLessThan(plot);
    //  C535 S6: blocks.  The plot is in the "read" block after the prediction; steps 1-4 and the
    //  hot-product card explain it; step 5 is the diagnose block; the loading card and steps 6-8 follow.
    expect(SRC).toMatch(/id: "periods"[\s\S]*?n: 2[\s\S]*?n: 4[\s\S]*?<HotProductCard/);
    const order = ['id: "read", anchor: "act"', 'id: "periods"', 'id: "sizing", anchor: "diagnose"',
      'id: "loading"', '{ kind: "step", n: 6 }', '{ kind: "step", n: 7 }', "<LastPercentCard",
      "<TrayDayCard", '{ kind: "step", n: 8 }', "<SprayChamberCard"];
    const blk = SRC.slice(SRC.indexOf("const allBlocks"));
    for (let n = 1; n < order.length; ++n)
      expect(blk.indexOf(order[n - 1]!), `${order[n - 1]} before ${order[n]}`)
        .toBeLessThan(blk.indexOf(order[n]!));
    expect(blk.indexOf('id: "predict"')).toBeLessThan(blk.indexOf('id: "read"'));
    expect(plot).toBeGreaterThan(0);
    //  The limits are the renderer's (LessonLimits), fed from DRYING_LIMITS.
    expect(SRC).toContain("limits: DRYING_LIMITS");
  });

  it("puts the knobs in a two-column grid beside the plot", () => {
    expect(SRC).toContain('gridTemplateColumns: "minmax(200px, 240px) 1fr"');
    const grid = SRC.indexOf('gridTemplateColumns: "minmax(200px, 240px) 1fr"');
    const plot = SRC.indexOf("<XversusTSvg t={view.t}");
    expect(grid).toBeLessThan(plot);
    expect(SRC).toContain("<Stack gap={8}>{controls}</Stack>");
  });

  it("renders the lesson from ONE hoisted renderer, on BOTH returns", () => {
    //  One definition, and the no-data branch renders every step from it --
    //  so the explanation cannot vanish exactly when there is nothing to
    //  explain.  Two `const lessonStep` would be a second copy of the prose
    //  renderer, which is the shape this file exists to avoid.
    //  C535: ONE layout; the empty-run state is the `alerts`/emptyState in
    //  the try section, and every step is drawn by the shared renderer.
    expect(SRC).not.toContain("const lessonStep = ");
    expect(SRC).not.toContain("[1, 2, 3, 4, 5, 6, 7, 8].map(lessonStep)");
    expect(SRC.match(/<LessonDocument /g)).toHaveLength(1);
  });

  it("keeps the equations in a bordered box, set as mathematics", () => {
    //  THE EQUATIONS ARE SET AS MATHEMATICS, not as monospace text
    //  (2026-09-22).  The shared renderer hands every formula to KaTeX
    //  through methods/lessonTex.ts; the bordered block around it is the
    //  same 3px left rule it always was.  `ff="monospace"` survives in
    //  that file for the derivation numbering and for the SOURCE shown
    //  when a formula does not parse -- neither of which is the equation,
    //  so asserting it here would pin the wrong thing.
    expect(readFileSync(
      new URL("../src/ui/methods/lessonStep.tsx", import.meta.url), "utf8"))
      .toContain('<Tex src={step.formula} mode="display" />');
    //  The bordered formula box and the step walk now live in ONE
    //  place (methods/lessonStep.tsx), so pinning them in THIS
    //  tool's source pinned a copy that no longer exists.  The
    //  stronger claim, and the one that survives the next change to
    //  how a step is drawn, is that the tool uses the shared
    //  renderer rather than a seventeenth private one.
    expect(SRC).toContain("steps: DRYING_STEPS");
    expect(SRC).not.toContain("DRYING_STEPS.find");
  });

  it("still prints the engine's refusal verbatim", () => {
    //  A refusal is a teaching surface and must never be paraphrased away by
    //  a layout change.
    expect(SRC).toContain("{err}");
    expect(SRC).toContain(
      'title="The run refused or failed — the engine\'s message, verbatim"');
  });

  it("keeps the honesty chips and the absent-t_critical sentence", () => {
    //  Each of these carries a claim about provenance that the layout must
    //  not drop: the declared X_c, the GAB result, the air-owned latent duty,
    //  the engine's own falling-rate sentence, and the reasoned absence of a
    //  break time.
    expect(SRC).toContain("(declared input)");
    expect(SRC).toContain("(GAB result)");
    expect(SRC).toContain("falling-rate law: a MODELLING CHOICE");
    expect(SRC).toContain("t_critical NOT PUBLISHED");
    expect(SRC).toContain("Engine, verbatim:");
  });
});
