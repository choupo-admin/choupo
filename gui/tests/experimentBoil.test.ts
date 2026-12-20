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
  experimentBoil -- Experiment 4 of the chapter `thermo-experiments`: a binary
  mixture boiled under a piston (BACKLOG C679; design section 5.4).

  WHAT IS HELD, on the recorded native run of
  props/thermo/boil01_binary_isobaric_charge (tests/fixtures/c679_boil.json):
    (a) the run is read whole: nine charges on the bubble and dew lines, the
        seven states of the three charges the page offers;
    (b) the identities of the page on the engine's rows: the lever rule
        returns the charge, the temperature and the enthalpy rise along the
        states, the pure-component Raoult relation (volatility nearly constant);
    (c) the idea: the first bubble is richer in benzene than the charge, the
        last drop poorer, the boiling range is positive and the overall
        composition is the same in every row;
    (d) the golden rows of the case (its `expected` file) equal the rows the
        page reads;
    (e) the problems' worked solutions are computed from the rows;
    (f) the page: apparatus, predict, move, read, balance strip, origins.
  NOT HELD HERE: the live runs (a browser and the WASM engine); the experiment
  has an SVG apparatus and no WebGL scene.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import {
  BOIL_CHARGES, BOIL_LENS_Z, BOIL_STATES, boilRow, boilStates, boilingRange, heatOfBoiling, heatSince, leverResidual, lensRows, relativeVolatility,
  stateAtVaporComposition, type OpSource,
} from "../src/ui/methods/experiments/boilModel.js";
import { boilBalanceLines, boilPrediction } from "../src/ui/methods/experiments/BoilBench.js";
import { BOIL_PROBLEM, BOIL_PROBLEMS } from "../src/ui/methods/thermoExperimentsLesson.js";
import { ThermoExperimentsTool, boilProblemSolutions, type ExperimentRuns } from "../src/ui/methods/ThermoExperimentsTool.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fx = JSON.parse(readFileSync(join(REPO, "gui", "tests", "fixtures", "c679_boil.json"), "utf-8")) as { exit: number; ops: Record<string, Record<string, number>> };
const src: OpSource = (n) => fx.ops[n];
const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("(a) the run is read whole", () => {
  it("nine charges on the lens and seven states of each offered charge", () => {
    expect(fx.exit).toBe(0);
    expect(lensRows(src)).toHaveLength(BOIL_LENS_Z.length);
    for (const z of BOIL_CHARGES) expect(boilStates(src, z).map((r) => r.state)).toEqual([...BOIL_STATES]);
  });
});

describe("(b) the identities of the page on the engine's rows", () => {
  it("the lever rule returns the charge at every two-phase row", () => {
    for (const z of BOIL_CHARGES) for (const r of boilStates(src, z)) {
      const l = leverResidual(r);
      if (r.x !== null && r.y !== null) expect(Math.abs(l!)).toBeLessThan(2e-4);
      else expect(l).toBeNull();
    }
  });
  it("temperature and enthalpy rise along the states of a charge", () => {
    for (const z of BOIL_CHARGES) {
      const rows = boilStates(src, z);
      for (let i = 1; i < rows.length; i++) { expect(rows[i]!.T).toBeGreaterThan(rows[i - 1]!.T); expect(rows[i]!.H).toBeGreaterThan(rows[i - 1]!.H); }
      expect(heatSince(rows[0]!, rows[rows.length - 1]!)).toBeCloseTo(rows[rows.length - 1]!.H - rows[0]!.H, 9);
    }
  });
  it("the relative volatility of a nearly ideal pair stays within a few percent along the range", () => {
    const rows = boilStates(src, 0.5).filter((r) => relativeVolatility(r) !== null);
    const a = rows.map((r) => relativeVolatility(r)!);
    expect(Math.max(...a) / Math.min(...a)).toBeLessThan(1.1);
    expect(Math.min(...a)).toBeGreaterThan(1.5);
  });
});

describe("(c) the idea: a mixture boils over a range", () => {
  it("the first bubble is richer in benzene than the charge, the last drop poorer", () => {
    for (const z of BOIL_CHARGES) {
      const b = boilRow(src, z, "bub")!, d = boilRow(src, z, "dew")!;
      expect(b.y!).toBeGreaterThan(z); expect(d.x!).toBeLessThan(z);
      expect(boilingRange(b, d)).toBeGreaterThan(2);
      expect(heatOfBoiling(b, d)).toBeGreaterThan(20000);
    }
  });
  it("the bubble line lies below the dew line and both fall as benzene rises", () => {
    const L = lensRows(src);
    for (let i = 0; i < L.length; i++) {
      expect(L[i]!.Tbub).toBeLessThan(L[i]!.Tdew);
      if (i > 0) { expect(L[i]!.Tbub).toBeLessThan(L[i - 1]!.Tbub); expect(L[i]!.Tdew).toBeLessThan(L[i - 1]!.Tdew); }
    }
  });
});

describe("(d) the golden rows equal the rows the page reads", () => {
  const golden = readFileSync(join(REPO, "tutorials", "props", "thermo", "boil01_binary_isobaric_charge", "expected"), "utf-8");
  const row = (op: string, key: string): number => {
    const m = golden.match(new RegExp(`^diag\\s+${op}\\s+${key}\\s+(\\S+)`, "m"));
    return Number(m![1]);
  };
  it("T, y and H of the first bubble and T and x of the last drop of the 0.5 charge", () => {
    const b = boilRow(src, 0.5, "bub")!, d = boilRow(src, 0.5, "dew")!;
    expect(row("bub50", "T")).toBeCloseTo(b.T, 5);
    expect(row("bub50", "y_benzene")).toBeCloseTo(b.y!, 6);
    expect(row("bub50", "H")).toBeCloseTo(b.H, 3);
    expect(row("dew50", "T")).toBeCloseTo(d.T, 5);
    expect(row("dew50", "x_benzene")).toBeCloseTo(d.x!, 6);
  });
});

describe("(e) the problems", () => {
  const sol = boilProblemSolutions(src);
  it("problem 1 prints the rows of the 0.3 charge and the page's range and heat", () => {
    const t = sol[1]!.lines.join(" "), b = boilRow(src, BOIL_PROBLEM.z, "bub")!, d = boilRow(src, BOIL_PROBLEM.z, "dew")!;
    expect(t).toContain(`${Number(b.T.toPrecision(5))} K`);
    expect(t).toContain(`${Number(d.T.toPrecision(5))} K`);
    expect(t).toContain(`${Number(boilingRange(b, d).toPrecision(4))} K`);
  });
  it("problem 2: the vapour fraction at 0.6 benzene lies between the 0.5 and 0.75 rows and the liquid left is its complement", () => {
    const st = stateAtVaporComposition(boilStates(src, BOIL_PROBLEM.z2), BOIL_PROBLEM.y2)!;
    expect(st.V).toBeGreaterThan(0.5); expect(st.V).toBeLessThan(0.75);
    expect(st.liquidLeft).toBeCloseTo(1 - st.V, 12);
    expect((1 - st.V) * st.x + st.V * BOIL_PROBLEM.y2).toBeCloseTo(BOIL_PROBLEM.z2, 12);
    expect(sol[2]!.lines.join(" ")).toContain(`${Number(st.V.toPrecision(4))}`);
    expect(stateAtVaporComposition(boilStates(src, BOIL_PROBLEM.z2), 0.99)).toBeNull();
  });
  it("without the run the solutions are empty", () => {
    expect(boilProblemSolutions(null)[1]!.lines).toHaveLength(0);
    expect(BOIL_PROBLEMS).toHaveLength(2);
  });
});

describe("(f) the page", () => {
  const R: ExperimentRuns = { piston: null, lots: null, once: null, cycle: null, tank: null, boil: src };
  const raw = wrap(createElement(ThermoExperimentsTool as FC<{ runs?: ExperimentRuns }>, { runs: R })), h = text(raw);
  it("draws the experiment's parts and marks the origin of every row", () => {
    expect(raw).toContain('data-card="apparatus-boil"');
    expect(raw).toContain('data-boil-figure=""');
    expect(raw).toContain('data-predict="boil-0.5"');
    expect(raw).toContain('data-boil-table=""');
    expect(h).toContain("Experiment 4. A mixture boiled under a piston");
    expect(raw.match(/data-problem="boil-\d"/g)).toHaveLength(2);
    expect(h).toContain("Problem 7. A charge of 30 % benzene");
  });
  it("the predict answer is the first bubble and the balance reads the rows", () => {
    const b = boilRow(src, 0.5, "bub")!, rows = boilStates(src, 0.5);
    expect(boilPrediction(0.5, b).actual).toBe(b.T);
    const lines = boilBalanceLines(rows[0]!, b);
    expect(lines[0]!.surviving).toContain("residual");
    expect(lines[1]!.surviving).toContain("kJ/mol");
  });
  it("without the run it says the engine is computing", () => {
    const e = text(wrap(createElement(ThermoExperimentsTool as FC<{ runs?: ExperimentRuns }>,
      { runs: { piston: null, lots: null, once: null, cycle: null, tank: null, boil: null } })));
    expect(e).toContain("The engine is computing the states of the charge");
  });
});
