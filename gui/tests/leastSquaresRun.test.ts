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
  leastSquaresRun — the witness is reachable, the knobs land on real dict
  scalars, and the two CSV readers refuse a header they do not know.

  WHAT THIS FILE CAN HOLD, AND WHAT IT CANNOT.  It can hold everything that is
  a fact about THIS repository: that the case is in the bundled corpus, that
  each knob's default is the value the case declares (so the page opens on the
  shipped run), that `methodCase` assembles with the knobs applied, and that
  the readers parse the exact shapes `fitParameters` writes.  It cannot run
  the engine — no WASM here — so nothing below asserts a number the fit
  produces.

  THE NUMBERS THE PAGE QUOTES IN PROSE ARE PINNED AGAINST THE CASE'S OWN
  GOLDEN, in numericsLessons.test.ts, for the reason that file already gives
  about the other three pages: a lesson must not teach against its own engine.
  Here the golden is `tutorials/props/curation/<case>/expected`, which is the
  engine's self-recorded answer and the one artefact in the tree that can
  contradict a sentence on the page.
\*---------------------------------------------------------------------------*/

import { existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";


import {
  LS_CITATIONS, LS_LIMITS, LS_OPENING, LS_QUIZ, LS_STEPS,
} from "../src/ui/methods/leastSquaresLesson.js";

import {
  LS_BAND_DEFAULT_PCT, LS_FIT_LOG, LS_LAMBDA0_DEFAULT_EXP,
  LS_MAXITER_DEFAULT, LS_OP, LS_PARITY, LS_PROPS_FILE, LS_WITNESS,
  COVERAGE_95, bandInKelvin, dampingMove, declaredOption, evidenceLines,
  fdStepOf, inverseTSpread, lambda0Of, lsOverrides, meanHeldOutT, readDataset,
  readFitHistory, readParity, stdErrorOf, weightedSum, widening,
} from "../src/ui/methods/leastSquaresRun.js";
import { LeastSquaresTool } from "../src/ui/methods/LeastSquaresTool.js";
import { applyDictOverride, methodCase } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";

// ---- The witness ------------------------------------------------------------

describe("the witness the page runs", () => {
  const entry = tutorialByName(LS_WITNESS);
  const files = entry?.files.rawFiles;

  it("is in the bundled corpus, so the browser can run it", () => {
    expect(entry, `${LS_WITNESS} is not bundled — the page would have no `
      + "engine to draw").toBeTruthy();
    expect(files).toBeTruthy();
  });

  it("is a choupoProps case (the binary the page asks for)", () => {
    expect(entry!.application).toBe("choupoProps");
  });

  it("carries NO unsupported-in-browser reason", () => {
    //  The one thing that would silently make this page a dead panel: the
    //  catalogue marks a case the browser solver cannot run, and this one
    //  must not be marked.
    expect(entry!.unsupportedReason).toBeUndefined();
  });

  it("ships the ONE dataset the partition splits by row, in constant/", () => {
    //  A sub-directory under constant/ — the shape the catalogue's
    //  unsupported list was once written for.  It IS bundled, and the worker
    //  mkdir-p's it into MEMFS, which is what makes this witness runnable.
    const paths = Object.keys(files!);
    const evidence = paths.filter((p) => p.startsWith("constant/experiments/"));
    expect(evidence.length, "the evidence file (split into fit and held-out "
      + "rows by `discard`) must be bundled or the run cannot read it").toBe(1);
  });

  it("declares the operation the page reads, with an evidence partition "
    + "and an acceptance band", () => {
    const props = files![LS_PROPS_FILE]!;
    expect(props).toContain(`name        ${LS_OP};`);
    expect(props).toContain("type        fitParameters;");
    expect(props).toMatch(/role\s+fit;/);
    expect(props).toMatch(/role\s+validation;/);
    expect(props).toMatch(/acceptance\s*\n?\s*\{/);
    expect(props).toMatch(/origin\s+"/);
  });

  it("names the two CSVs the page draws", () => {
    const props = files![LS_PROPS_FILE]!;
    expect(props).toContain(`fit_log    ${LS_FIT_LOG};`);
    expect(props).toContain(`parity     ${LS_PARITY};`);
  });
});

// ---- The knobs --------------------------------------------------------------

describe("the knobs write real declared scalars", () => {
  const files = tutorialByName(LS_WITNESS)!.files.rawFiles!;
  const props = files[LS_PROPS_FILE]!;

  it("each default is the value the case declares", () => {
    //  A default that drifted from the dict means the FIRST render silently
    //  answers a different question from the one the case ships.
    expect(props).toMatch(
      new RegExp(`^\\s*maxAAD\\s+${LS_BAND_DEFAULT_PCT}\\s+percent;`, "m"));
    expect(props).toMatch(
      new RegExp(`^\\s*maxIter\\s+${LS_MAXITER_DEFAULT};`, "m"));
    //  lambda0 is declared as 1.0e-3 and the knob carries the EXPONENT.
    const m = /^\s*lambda0\s+([-+0-9.eE]+);/m.exec(props);
    expect(m, "the case must declare lambda0 for the damping knob to write")
      .toBeTruthy();
    expect(Math.log10(Number(m![1]))).toBeCloseTo(LS_LAMBDA0_DEFAULT_EXP, 12);
  });

  it("lambda0Of takes the power, and nothing else does", () => {
    expect(lambda0Of(-3)).toBeCloseTo(1e-3, 15);
    expect(lambda0Of(0)).toBe(1);
    expect(lambda0Of(4)).toBeCloseTo(1e4, 9);
  });

  it("every override lands, with the unit the dict declares", () => {
    for (const o of lsOverrides(0.08, -1, 40))
      expect(() => applyDictOverride(props, o)).not.toThrow();
  });

  it("a band written in the wrong unit REFUSES rather than being 100x out", () => {
    //  The declared slot says `percent`; writing a fraction there would be a
    //  plausible number and wrong by two orders of magnitude.
    expect(() => applyDictOverride(props, {
      file: LS_PROPS_FILE, key: "maxAAD", value: 0.001, unit: "",
    })).toThrow(/percent/);
  });

  it("the band is rounded before it is written", () => {
    //  A slider stepping by 0.01 reaches 0.060000000000000005, and a dict
    //  carrying that reads as a number somebody measured.
    const band = lsOverrides(0.02 + 0.01 * 4, -3, 60)[0]!;
    expect("value" in band && band.value).toBe(0.06);
  });

  it("methodCase assembles the case with the knobs applied", () => {
    expect(methodCase(LS_WITNESS, lsOverrides(0.05, -5, 25))).toBeTruthy();
  });
});

// ---- The chapter, against the engine's own recorded answer ------------------

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "../..");

const stepText = (s: typeof LS_STEPS[number]): string =>
  [s.title, s.body, s.note ?? "", s.formula ?? "",
    ...(s.derivation ?? []).flatMap((d) => [d.step, d.eq ?? ""]),
    ...(s.where ?? []).map((g) => `${g.sym} ${g.means} ${g.unit ?? ""}`)].join("\n");
const TEXT = [LS_OPENING, ...LS_STEPS.map(stepText),
  ...LS_LIMITS.map((l) => `${l.title}\n${l.body}`)].join("\n");

describe("the chapter: shape", () => {
  it("steps run 1..n without gap, each with a title and a body", () => {
    expect(LS_STEPS.map((s) => s.n)).toEqual(LS_STEPS.map((_, i) => i + 1));
    expect(LS_STEPS.length).toBeGreaterThanOrEqual(5);
    for (const s of LS_STEPS) {
      expect(s.title.trim().length, `step ${s.n} title`).toBeGreaterThan(10);
      expect(s.body.trim().length, `step ${s.n} body`).toBeGreaterThan(80);
    }
  });

  it("limits are titled by a noun phrase and carry distinct ids", () => {
    expect(LS_LIMITS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(LS_LIMITS.map((l) => l.id)).size).toBe(LS_LIMITS.length);
    for (const l of LS_LIMITS) expect(l.body.trim().length).toBeGreaterThan(80);
  });

  it("no user-visible string of the chapter addresses the reader", () => {
    const prose = [LS_OPENING, ...LS_STEPS.map((s) => [s.title, s.body, s.note ?? "",
      ...(s.derivation ?? []).map((d) => d.step)].join("\n")),
    ...LS_LIMITS.map((l) => `${l.title}\n${l.body}`),
    ...LS_QUIZ.map((q) => [q.q, ...q.options, q.feedback, q.hint ?? ""].join("\n"))].join("\n");
    expect(prose).not.toMatch(/\byou(r|rs|rself)?\b/i);
    const tool = readFileSync(new URL("../src/ui/methods/LeastSquaresTool.tsx", import.meta.url), "utf-8")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    expect(tool).not.toMatch(/\byou(r|rs|rself)?\b/i);
  });

  it("carries the six questions of the earlier page under their ids, and the numerical problems", () => {
    const ids = LS_QUIZ.map((q) => q.id);
    for (const id of ["inverse-question", "why-squares", "lm", "in-sample", "order", "identifiable"])
      expect(ids).toContain(id);
    expect(LS_QUIZ.filter((q) => q.id.startsWith("problem-")).length).toBeGreaterThanOrEqual(5);
  });
});

describe("the chapter: each engine statement has a line", () => {
  it("reads every citation back from the file it names", () => {
    for (const c of LS_CITATIONS) {
      const path = join(ROOT, c.file);
      expect(existsSync(path), `${c.file} is not in the tree`).toBe(true);
      const text = readFileSync(path, "utf-8").split("\n")[c.line - 1] ?? "";
      expect(text, `${c.file}:${c.line} should carry ${JSON.stringify(c.contains)}`)
        .toContain(c.contains);
    }
  });

  it("names, in prose, the files its citations point to (no line numbers in the prose)", () => {
    for (const f of ["FitParameters.cpp", "EvidencePartition.H", "CurationDossier.cpp",
      "PropertyOperation.H", "FitWeighting.H"])
      expect(TEXT).toContain(f);
    expect(TEXT).not.toMatch(/\.(cpp|H):\d+/);
  });
});

describe("the chapter: what it says the engine does", () => {
  it("the in-sample statistic is called one, and the model's flexibility named", () => {
    expect(TEXT).toMatch(/in-sample/);
    expect(TEXT).toMatch(/flexibility/);
  });

  it("the order of the contract: declared before the fit, fit container only, fingerprint", () => {
    expect(TEXT).toMatch(/before the fit/i);
    expect(TEXT).toMatch(/handed the fit container only/);
    expect(TEXT).toMatch(/fingerprint/i);
  });

  it("names the five verdict words and the refusal to choose a threshold", () => {
    for (const w of ["notClaimed", "validationRefused", "heldOutPerformed", "notValidated", "validated"])
      expect(TEXT, `the verdict ladder omits ${w}`).toContain(w);
    expect(TEXT).toMatch(/does not choose a threshold/);
  });

  it("the Jacobian is finite-differenced, with both parts of its error", () => {
    expect(TEXT).toMatch(/forward difference/);
    expect(TEXT).toMatch(/fdStep/);
    expect(TEXT).toMatch(/truncation/);
    expect(TEXT).toMatch(/round-off/);
  });

  it("the damping rule: Marquardt's diagonal, 0.7, 2.5, 10 and the ceiling", () => {
    expect(TEXT).toMatch(/lambda0/);
    expect(TEXT).toMatch(/diag/);
    for (const f of ["0.7", "2.5"]) expect(TEXT).toContain(f);
    expect(TEXT).toMatch(/10\^\{12\}/);
  });

  it("identifiability is a separate claim, with the engine's two thresholds", () => {
    expect(TEXT).toMatch(/identifiab/i);
    expect(TEXT).toMatch(/separately determined/);
    expect(TEXT).toMatch(/error structure|Error structure/);
    expect(TEXT).toContain("10^{8}");
    expect(TEXT).toContain("0.999");
  });
});

describe("the chapter: its engine numbers are the golden's", () => {
  //  The golden is the one artefact in the tree that can contradict the
  //  chapter.  The prose types none of these numbers; the tests pin the facts
  //  the prose and the examples rest on.
  const expected = readFileSync(new URL(
    "../../tutorials/props/curation/curate02_vle_heldout_ethanol_water/expected",
    import.meta.url), "utf-8");
  const diagOf = (key: string): number => {
    const m = new RegExp(`^diag\\s+${LS_OP}\\s+${key}\\s+(\\S+)`, "m").exec(expected);
    expect(m, `the golden carries no diag row '${key}'`).toBeTruthy();
    return Number(m![1]);
  };
  const props = tutorialByName(LS_WITNESS)!.files.rawFiles![LS_PROPS_FILE]!;

  it("the counts the examples use: ten fitted, four held out, two parameters, eight degrees", () => {
    expect(diagOf("n_data")).toBe(10);
    expect(diagOf("n_heldout")).toBe(4);
    expect(diagOf("n_params")).toBe(2);
    expect(diagOf("dof")).toBe(8);
  });

  it("t95 at eight degrees of freedom is the engine's tabulated value, read from its source", () => {
    const src = readFileSync(join(ROOT, "src/propertyOps/FitParameters.cpp"), "utf-8");
    const table = /tbl\[\] = \{([\s\S]*?)\};/.exec(src)![1]!
      .replace(/\/\/[^\n]*/g, "").split(",").map((v) => Number(v.trim())).filter(Number.isFinite);
    expect(table[8]).toBe(diagOf("t_crit95"));
    expect(table[30]).toBe(2.042);
    //  above 30 the engine uses the normal value
    expect(src).toContain("return 1.960;");
  });

  it("the run is validated, identifiable, and the engine's limits are the ones the chapter names", () => {
    expect(expected).toMatch(new RegExp(`^verdict\\s+${LS_OP}\\s+verdict\\s+validated\\s`, "m"));
    expect(diagOf("identifiable")).toBe(1);
    expect(diagOf("well_conditioned")).toBe(1);
    expect(diagOf("cond_JtJ")).toBeLessThan(1e8);
    expect(diagOf("max_abs_corr")).toBeLessThan(0.999);
    const src = readFileSync(join(ROOT, "src/propertyOps/FitParameters.cpp"), "utf-8");
    expect(src).toContain("cond < 1.0e8");
    expect(src).toContain("maxAbsCorr < 0.999");
  });

  it("the held-out deviation is inside the band the case declares", () => {
    const band = Number(/^\s*maxAAD\s+([0-9.eE+-]+)\s+percent;/m.exec(props)![1]);
    expect(band).toBe(LS_BAND_DEFAULT_PCT);
    expect(diagOf("aad_heldout_pct")).toBeLessThanOrEqual(band);
  });

  it("the chi2 the engine prints is the plain sum of squares of the in-sample residuals", () => {
    //  rms = sqrt(chi2 / N), reduced = chi2 / nu: the relations of step 7.
    expect(diagOf("rms")).toBeCloseTo(Math.sqrt(diagOf("chi2") / diagOf("n_data")), 9);
    expect(diagOf("chi2_reduced")).toBeCloseTo(diagOf("chi2") / diagOf("dof"), 9);
    expect(diagOf("chi2")).toBe(diagOf("chi2_in_sample"));
  });

  it("the case declares equal weights, as the chapter says", () => {
    expect(props).toContain("objective { method leastSquares; }");
    expect(diagOf("weighted")).toBe(0);
    expect(TEXT).toMatch(/declares `weighting equal`/);
  });

  it("the case's bounds on the b coefficients are the ones the chapter names", () => {
    expect(props).toMatch(/b_ij;\s+initial\s+\S+\s+min\s+-3000;\s+max\s+3000;/);
    expect(TEXT).toContain("3000 K");
  });
});

describe("the examples' arithmetic", () => {
  const raw = tutorialByName(LS_WITNESS)!.files.rawFiles!;
  const dsPath = Object.keys(raw).find((p) => p.startsWith("constant/experiments/"))!;
  const data = readDataset(raw[dsPath]!);

  it("reads the dataset's stated uncertainties and temperatures: fourteen rows", () => {
    expect(data).not.toBeNull();
    expect(data!.length).toBe(14);
    expect(data![0]!.x1).toBe(0.015);
    expect(data![0]!.U).toBe(0.45);
    expect(data![13]!.T).toBe(351.37);
  });

  it("refuses a dataset whose uncertainties and rows differ in number", () => {
    expect(readDataset("values ( 0.1 0.2 );\ndata (\n 0.1 350 0.2\n);")).toBeNull();
    expect(readDataset("nothing here")).toBeNull();
  });

  it("declaredOption reads a scalar of the options block", () => {
    expect(declaredOption(raw[LS_PROPS_FILE]!, "fdStep")).toBe(1e-4);
    expect(declaredOption(raw[LS_PROPS_FILE]!, "lambda0")).toBe(1e-3);
    expect(declaredOption(raw[LS_PROPS_FILE]!, "absent")).toBeNull();
  });

  it("the weighted sum divides each residual by U/1.96", () => {
    expect(weightedSum([0.1, -0.2], [0.2, 0.4])).toBeCloseTo(2 * Math.pow(0.5 * COVERAGE_95, 2), 12);
  });

  it("the standard error is the half-width over t; the widening is t over 1.96 less one", () => {
    expect(stdErrorOf(4.612, 2.306)).toBeCloseTo(2, 12);
    expect(widening(2.306)).toBeCloseTo(0.17653, 4);
  });

  it("the finite-difference step is relative above one and absolute below", () => {
    expect(fdStepOf(250, 1e-4)).toBeCloseTo(0.025, 12);
    expect(fdStepOf(0.3, 1e-4)).toBeCloseTo(1e-4, 12);
    expect(fdStepOf(-250, 1e-4)).toBeCloseTo(0.025, 12);
  });

  it("the band in kelvin follows from the mean of the held-out rows of the dataset", () => {
    const rows = [340, 345, 355, 360].map((T, i) => ({ x1: i / 4, T, U: 0.1 }));
    expect(meanHeldOutT(rows, [2, 3])).toBeCloseTo(350, 9);
    expect(bandInKelvin(0.06, 350)).toBeCloseTo(0.21, 9);
  });

  it("the relative variation of 1/T is (Tmax - Tmin) / Tmean", () => {
    expect(inverseTSpread([350, 360, 370])).toBeCloseTo(20 / 360, 12);
  });
});

describe("the problems' answers, recomputed", () => {
  const q = (id: string) => LS_QUIZ.find((x) => x.id === id)!;
  const right = (id: string): string => q(id).options[q(id).correct]!;

  it("reduced sum of squares: 0.07 over 3 degrees of freedom", () => {
    const r = [0.1, -0.2, 0, 0.1, -0.1];
    const chi2 = r.reduce((a, v) => a + v * v, 0);
    expect(chi2).toBeCloseTo(0.07, 12);
    expect((chi2 / (5 - 2)).toFixed(4)).toBe("0.0233");
    expect(right("problem-reduced-sum")).toContain("0.0233");
  });

  it("interval half-width: t times the root of s2 times the diagonal entry", () => {
    const se = Math.sqrt(0.01 * 400);
    expect(se).toBeCloseTo(2, 12);
    expect((2.306 * se).toFixed(2)).toBe("4.61");
    expect((1.96 * se).toFixed(2)).toBe("3.92");
    expect(right("problem-interval")).toContain("4.61");
  });

  it("held-out deviation and its verdict against a band of 0.030 per cent", () => {
    const r = [0.1, -0.2, 0.15, -0.05], T = [354, 353, 355, 352];
    const aad = 100 / 4 * r.reduce((a, v, i) => a + Math.abs(v) / T[i]!, 0);
    expect(aad.toFixed(3)).toBe("0.035");
    expect(aad).toBeGreaterThan(0.030);
    expect(aad).toBeLessThan(0.061);
    expect(right("problem-deviation")).toContain("0.035 %, notValidated");
  });

  it("damping after accepted, accepted, rejected, rejected, accepted", () => {
    const lam = 1e-3 * 0.7 * 0.7 * 2.5 * 2.5 * 0.7;
    expect(lam.toExponential(2)).toBe("2.14e-3");
    expect(right("problem-damping")).toContain("2.14e-3");
  });

  it("finite-difference step of a 250 K parameter", () => {
    expect(right("problem-fd-step")).toContain("2.5e-2");
    expect(fdStepOf(250, 1e-4)).toBeCloseTo(0.025, 12);
  });

  it("the Marquardt step of the linear example, with and without damping", () => {
    const x = [1, 2, 3], y = [1.1, 1.9, 3.2];
    const JtJ = x.reduce((a, v) => a + v * v, 0);
    const Jtr = x.reduce((a, v, i) => a + v * (0 * v - y[i]!), 0);
    expect(JtJ).toBe(14);
    expect(Jtr).toBeCloseTo(-14.5, 12);
    expect((-Jtr / JtJ).toFixed(3)).toBe("1.036");
    expect((-Jtr / (JtJ * 2)).toFixed(3)).toBe("0.518");
    expect(right("problem-steps")).toBe("0.518");
  });

  it("each correct option sits at a varied position", () => {
    const positions = new Set(LS_QUIZ.map((x) => x.correct));
    expect(positions.size).toBeGreaterThanOrEqual(3);
  });
});

// ---- The readers ------------------------------------------------------------

const HISTORY = [
  "iter,chi2,lambda,a.a_ij,a.b_ij",
  "0,39.7825,0.001,-0.8009,246.18",
  "1,38.0211,0.0007,-1.25007,53.764",
  "2,1.06777,0.00049,-1.13085,91.9819",
].join("\n");

const PARITY = [
  "x_1,P_Pa,T_exp,T_model,residual",
  "0.05,101325,361.95,361.949,-0.00120197",
  "0.1,101325,359.95,359.914,-0.0356463",
].join("\n");

describe("readFitHistory", () => {
  it("reads the engine's iteration log, parameters included", () => {
    const r = readFitHistory(HISTORY);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.read.paramPaths).toEqual(["a.a_ij", "a.b_ij"]);
    expect(r.read.rows).toHaveLength(3);
    expect(r.read.rows[0]!.chi2).toBeCloseTo(39.7825, 10);
    expect(r.read.rows[2]!.lambda).toBeCloseTo(0.00049, 12);
    expect(r.read.rows[1]!.params).toEqual([-1.25007, 53.764]);
  });

  it("refuses a header that is not a fit history, and names it", () => {
    const r = readFitHistory("x_1,P_Pa,T_exp\n0.05,101325,361.95");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.why).toContain("iter,chi2,lambda");
  });

  it("refuses a log with the lead columns and no parameter", () => {
    const r = readFitHistory("iter,chi2,lambda\n0,1,1e-3");
    expect(r.ok).toBe(false);
  });

  it("skips a short row rather than padding it with a zero", () => {
    //  Padding would put a parameter trajectory on screen the engine never
    //  produced.
    const r = readFitHistory(HISTORY + "\n3,0.9,1e-4,-1.1");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.read.rows).toHaveLength(3);
  });

  it("refuses an empty file", () => {
    expect(readFitHistory("").ok).toBe(false);
    expect(readFitHistory("iter,chi2,lambda,p").ok).toBe(false);
  });
});

describe("readParity", () => {
  it("reads the fitted points and their residuals", () => {
    const r = readParity(PARITY);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.read).toHaveLength(2);
    expect(r.read[0]!.x1).toBeCloseTo(0.05, 12);
    expect(r.read[0]!.T_model).toBeCloseTo(361.949, 10);
    expect(r.read[1]!.residual).toBeCloseTo(-0.0356463, 12);
  });

  it("keeps a row whose bubble point did not converge, as a NaN", () => {
    //  The engine writes nan there; shortening the table instead would hide
    //  that a point failed.
    const r = readParity(PARITY + "\n0.3,101325,357.3,nan,nan");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.read).toHaveLength(3);
    expect(Number.isNaN(r.read[2]!.T_model)).toBe(true);
  });

  it("refuses a header that is not a parity table, and names it", () => {
    const r = readParity("iter,chi2,lambda\n0,1,1e-3");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.why).toContain("x_1,P_Pa,T_exp,T_model,residual");
  });
});

describe("dampingMove — the engine's own decision, read off its own ratio", () => {
  it("names the three factors the engine uses", () => {
    expect(dampingMove(1e-3, 7e-4)).toMatch(/accepted/);
    expect(dampingMove(3.91e-7, 9.77e-7)).toMatch(/rejected/);
    expect(dampingMove(1e-3, 1e-2)).toMatch(/singular/);
  });

  it("catches the step the old chi2-based rule got WRONG", () => {
    //  The shipped run's last row: lambda 9.55e-5 -> 6.68e-5 is an ACCEPTED
    //  step, and the printed chi2 does not change at the CSV's six
    //  significant figures.  A rule that read the objective called it "no
    //  change"; the ratio cannot.
    expect(dampingMove(9.55e-5, 6.68e-5)).toMatch(/accepted/);
  });

  it("reports an unrecognised move as itself rather than guessing", () => {
    expect(dampingMove(1e-3, 1.3e-3)).toMatch(/none of the three factors/);
  });

  it("refuses a non-positive damping instead of dividing by it", () => {
    expect(dampingMove(0, 1e-3)).toMatch(/not a positive number/);
    expect(dampingMove(1e-3, 0)).toMatch(/not a positive number/);
  });
});

describe("evidenceLines", () => {
  const LOG = [
    "Thermo package:    2 components, EoS = idealGas",
    "  [evidence] fitParameters(T_bubble): partition declared before fitting"
      + " (fingerprint 697a886d6caee2ac)",
    "      FIT         constant/experiments/etoh-water-101kPa-fit.dat"
      + "   provenance measured",
    "      HELD-OUT    constant/experiments/etoh-water-101kPa-heldout.dat"
      + "   provenance measured",
    "      [independence] 2 dataset(s) declare no DOI -- they cannot take"
      + " part in the cross-role identity check.",
    "  LM:  maxIter 60   tol 0.0000   fdStep 0.0010   lambda0 0.0010",
  ].join("\n");

  it("picks the partition's own announcement out of the run log", () => {
    const got = evidenceLines(LOG);
    expect(got).toHaveLength(4);
    expect(got[0]).toContain("partition declared before fitting");
    expect(got[1]).toContain("FIT");
    expect(got[2]).toContain("HELD-OUT");
    expect(got[3]).toContain("[independence]");
  });

  it("returns nothing when there is no log, rather than inventing one", () => {
    expect(evidenceLines(null)).toEqual([]);
    expect(evidenceLines("nothing to see here")).toEqual([]);
  });
});

// ---- The chapter as drawn ------------------------------------------------------

describe("the chapter as drawn, before the engine has answered", () => {
  const h = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(LeastSquaresTool)));

  it("is a handbook chapter: opening paragraph, figure first, no lead, no anchors, no gate", () => {
    expect(h).toContain("data-handbook-opening");
    expect(h).toContain("data-opening-number");
    expect(h).not.toContain("data-lesson-lead");
    expect(h).not.toContain("data-lesson-anchor-tag");
    expect(h).not.toContain("data-waits-for-prediction");
    expect(h.indexOf("data-search")).toBeLessThan(h.indexOf('data-handbook-section="weighting"'));
  });

  it("draws every section under its own title, eight examples, and the problems", () => {
    for (const s of LS_STEPS) expect(h, s.title).toContain(s.title);
    for (let n = 1; n <= 8; ++n) expect(h).toContain(`data-example="${n}"`);
    expect(h).toContain(">Problems<");
    expect(h).not.toMatch(/NaN|undefined/);
  });
});
