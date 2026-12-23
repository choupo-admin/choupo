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
  experimentThrottle -- Experiment 3 of the chapter `thermo-experiments`: the
  valve beside the piston (BACKLOG C679; design section 5.2).

  WHAT IS HELD, on the recorded native run of
  props/thermo/throttle01_gas_inversion (tests/fixtures/c679_throttle.json):
    (a) the run is read whole: three gases, five pressures each, the piston
        and inversion rows, both reference equations;
    (b) the identities of the page on the engine's rows: the valve keeps the
        enthalpy, the entropy generated is positive and close to R ln of the
        pressure ratio, the mean coefficient is the finite difference;
    (c) the idea: nitrogen and carbon dioxide cool, hydrogen at 300 K warms,
        hydrogen and nitrogen change sign at an inversion temperature found
        between two rows, the reversible piston is colder than the valve;
    (d) the reference equations return an outlet temperature inside their
        1 bar grid and the cubic equation's cooling is the smaller;
    (e) the golden rows of the case (its `expected` file) equal the rows the
        page reads (one quantity, one value);
    (f) the problems' worked solutions are computed from the rows;
    (g) the page: apparatus, predict, move, read, balance strip, origins.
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
  GASES, INVERSION_T, P_OUT_BAR, PISTON_BAR, R_GAS, THROTTLE_BAR, T_UP, inversionRows, inversionTemperature, pistonRow, referenceRow, shortfall, valveRow,
  type OpSource,
} from "../src/ui/methods/experiments/throttleModel.js";
import { throttleBalanceLines, throttlePrediction } from "../src/ui/methods/experiments/ThrottleBench.js";
import { THROTTLE_PROBLEMS } from "../src/ui/methods/thermoExperimentsLesson.js";
import { ThermoExperimentsTool, throttleProblemSolutions, type ExperimentRuns } from "../src/ui/methods/ThermoExperimentsTool.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fx = JSON.parse(readFileSync(join(REPO, "gui", "tests", "fixtures", "c679_throttle.json"), "utf-8")) as { exit: number; ops: Record<string, Record<string, number>> };
const src: OpSource = (n) => fx.ops[n];
const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("(a) the run is read whole", () => {
  it("every valve row, every piston row, the inversion rows and both reference states", () => {
    expect(fx.exit).toBe(0);
    for (const g of GASES) {
      for (const b of THROTTLE_BAR[g]) expect(valveRow(src, g, b)).not.toBeNull();
      expect(pistonRow(src, g)).not.toBeNull();
    }
    expect(inversionRows(src, "H2")).toHaveLength(INVERSION_T.H2.length);
    expect(inversionRows(src, "N2")).toHaveLength(INVERSION_T.N2.length);
    expect(referenceRow(src, "N2")).not.toBeNull();
    expect(referenceRow(src, "CO2")).not.toBeNull();
    expect(referenceRow(src, "H2")).toBeNull();
  });
});

describe("(b) the identities of the page on the engine's rows", () => {
  it("the valve keeps the enthalpy to the printed digits", () => {
    for (const g of GASES) for (const b of THROTTLE_BAR[g]) {
      const r = valveRow(src, g, b)!;
      expect(Math.abs(r.Hout - r.Hin)).toBeLessThan(1e-6 * Math.max(1, Math.abs(r.Hin)) + 1e-3);
    }
  });
  it("the entropy generated is positive and within a few percent of R ln (P_in / P_out)", () => {
    for (const g of GASES) for (const b of THROTTLE_BAR[g]) {
      const r = valveRow(src, g, b)!;
      expect(r.Sgen).toBeGreaterThan(0);
      expect(Math.abs(r.Sgen / r.SgenIdeal - 1)).toBeLessThan(0.1);
      expect(r.SgenIdeal).toBeCloseTo(R_GAS * Math.log(b / P_OUT_BAR), 12);
    }
  });
  it("the mean coefficient is the finite difference of the two rows", () => {
    const r = valveRow(src, "N2", 200)!;
    expect(r.mu).toBeCloseTo((r.Tout - r.Tin) / (P_OUT_BAR - 200), 12);
    expect(r.Tin).toBe(T_UP);
  });
});

describe("(c) the idea: the temperature follows the gas", () => {
  it("nitrogen and carbon dioxide cool at every pressure, hydrogen at 300 K warms, and more at larger pressure", () => {
    for (const g of ["N2", "CO2"] as const) for (const b of THROTTLE_BAR[g]) expect(valveRow(src, g, b)!.dT).toBeLessThan(0);
    const h = THROTTLE_BAR.H2.map((b) => valveRow(src, "H2", b)!.dT);
    for (let i = 0; i < h.length; i++) { expect(h[i]!).toBeGreaterThan(0); if (i > 0) expect(h[i]!).toBeGreaterThan(h[i - 1]!); }
  });
  it("the cooling of nitrogen and of carbon dioxide grows with the upstream pressure", () => {
    for (const g of ["N2", "CO2"] as const) {
      const d = THROTTLE_BAR[g].map((b) => valveRow(src, g, b)!.dT);
      for (let i = 1; i < d.length; i++) expect(d[i]!).toBeLessThan(d[i - 1]!);
    }
  });
  it("the inversion of hydrogen and of nitrogen at 100 bar lies between two rows, and hydrogen's is the lower", () => {
    const h = inversionTemperature(inversionRows(src, "H2"))!, n = inversionTemperature(inversionRows(src, "N2"))!;
    expect(h).toBeGreaterThan(INVERSION_T.H2[0]!); expect(h).toBeLessThan(INVERSION_T.H2[INVERSION_T.H2.length - 1]!);
    expect(n).toBeGreaterThan(INVERSION_T.N2[0]!); expect(n).toBeLessThan(INVERSION_T.N2[INVERSION_T.N2.length - 1]!);
    expect(h).toBeLessThan(n);
    const rows = inversionRows(src, "H2");
    expect(inversionTemperature(rows.filter((r) => r.dT < 0))).toBeNull();
  });
  it("the reversible piston ends colder than the valve between the same pressures", () => {
    for (const g of GASES) {
      const p = pistonRow(src, g)!, v = valveRow(src, g, PISTON_BAR[g])!;
      expect(p.Tout).toBeLessThan(v.Tout);
    }
  });
});

describe("(d) the reference equations", () => {
  it("return a temperature inside the 1 bar grid and cool more than the cubic equation", () => {
    for (const g of ["N2", "CO2"] as const) {
      const ref = referenceRow(src, g)!, v = valveRow(src, g, ref.bar)!;
      expect(ref.dT).toBeLessThan(v.dT);
      const s = shortfall(v.dT, ref.dT);
      expect(s).toBeGreaterThan(0); expect(s).toBeLessThan(0.2);
    }
  });
  it("the interpolated temperature lies between the two grid rows that bracket the enthalpy", () => {
    const ref = referenceRow(src, "N2")!;
    expect(ref.Tout).toBeGreaterThan(268); expect(ref.Tout).toBeLessThan(270);
  });
});

describe("(e) the golden rows equal the rows the page reads", () => {
  const golden = readFileSync(join(REPO, "tutorials", "props", "thermo", "throttle01_gas_inversion", "expected"), "utf-8");
  const row = (op: string, key: string): number => {
    const m = golden.match(new RegExp(`^diag\\s+${op}\\s+${key}\\s+(\\S+)`, "m"));
    return Number(m![1]);
  };
  it("T of the valve rows and of the reversible piston", () => {
    for (const [g, b] of [["N2", 200], ["H2", 200], ["CO2", 20]] as const) expect(row(`valve_${g}_${b}`, "T")).toBeCloseTo(valveRow(src, g, b)!.Tout, 5);
    expect(row("piston_N2_10", "T")).toBeCloseTo(pistonRow(src, "N2")!.Tout, 5);
  });
  it("h of the reference states", () => {
    expect(row("refN2_up_200", "h")).toBeCloseTo(referenceRow(src, "N2")!.hUp, 3);
  });
});

describe("(f) the problems", () => {
  const sol = throttleProblemSolutions(src);
  it("problem 1 lists every inversion row and the two interpolated temperatures", () => {
    const t = sol[1]!.lines.join(" ");
    for (const g of ["H2", "N2"] as const) {
      const T = inversionTemperature(inversionRows(src, g))!;
      expect(t).toContain(`${Number(T.toPrecision(5))} K`);
    }
    expect(t).toContain("100 bar");
  });
  it("problem 2 lists the five coefficients", () => {
    const t = sol[2]!.lines.join(" ");
    for (const b of THROTTLE_BAR.CO2) expect(t).toContain(`${b} bar, ${Number(valveRow(src, "CO2", b)!.mu.toPrecision(4))} K/bar`);
  });
  it("without the run the solutions are empty lines, not invented", () => {
    expect(throttleProblemSolutions(null)[1]!.lines).toHaveLength(0);
    expect(THROTTLE_PROBLEMS).toHaveLength(2);
  });
});

describe("(g) the page", () => {
  const R: ExperimentRuns = { piston: null, lots: null, once: null, cycle: null, tank: null, throttle: src };
  const raw = wrap(createElement(ThermoExperimentsTool as FC<{ runs?: ExperimentRuns }>, { runs: R })), h = text(raw);
  it("draws the experiment's parts and marks the origin of every row", () => {
    expect(raw).toContain('data-card="apparatus-throttle"');
    expect(raw).toContain('data-throttle-figure=""');
    expect(raw).toContain('data-predict="throttle-N2-200"');
    expect(raw).toContain('data-throttle-table=""');
    expect(raw).toContain('data-inversion-table=""');
    expect(raw.match(/data-balance-line="entropy"/g)).toHaveLength(1);
    expect(h).toContain("Experiment 3. The valve beside the piston");
    expect(raw.match(/data-problem="throttle-\d"/g)).toHaveLength(2);
    expect(h).toContain("Problem 5. Where hydrogen and nitrogen stop cooling");
  });
  it("the predict answer is the engine's outlet temperature and the balance reads its rows", () => {
    const r = valveRow(src, "N2", 200)!;
    expect(throttlePrediction(r).actual).toBe(r.Tout);
    expect(throttlePrediction(r).unit).toBe("K");
    const lines = throttleBalanceLines(r);
    expect(lines[1]!.struck.map((s) => s.term)).toEqual(["Q", "W"]);
    expect(lines[2]!.surviving).toContain("J/(mol K)");
  });
  it("the Joule-Thomson coefficient is marked as the page's difference of two engine rows", () => {
    expect(raw).toMatch(/mean coefficient[^<]*<\/td><td[^>]*>[^<]*<\/td><td[^>]*>K\/bar<\/td><td[^>]*>page/);
  });
  it("without the run it says the engine is computing", () => {
    const e = text(wrap(createElement(ThermoExperimentsTool as FC<{ runs?: ExperimentRuns }>,
      { runs: { piston: null, lots: null, once: null, cycle: null, tank: null, throttle: null } })));
    expect(e).toContain("The engine is computing the states of the valve");
  });
});
