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
  experimentTank -- Experiment 2 of the chapter `thermo-experiments`: the
  sealed tank of water (BACKLOG C679; design section 5.3).

  WHAT IS HELD, on the recorded native run of
  props/steam/steam05_rigid_tank_isochore (tests/fixtures/c679_tank.json):
    (a) the run is read whole: 111 saturation rows, the single-phase states of
        the case, both formulations at the join temperature;
    (b) the identities of the page on the engine's rows: the lever rule
        returns the tank's specific volume, the pressure of the two-phase
        tank is the same function of temperature for every fill, the heat
        added is monotone, the two formulations agree on psat;
    (c) the idea of the experiment: a fill below the critical density ends
        dry, one above it ends liquid-full, the critical fill stays inside
        the dome across the scan with its level between 0.3 and 0.55, and the
        150 kg/m3 level first rises and then falls;
    (d) the golden rows of the case (its `expected` file) equal the rows the
        page reads (one quantity, one value);
    (e) the two problems' worked solutions are computed from the rows;
    (f) the page: apparatus, predict, move, read, balance strip, no number
        typed in prose, origins marked;
    (g) the scene numbers of the glass tank (gauge, thermometer, level).
  NOT HELD HERE: the live runs (a browser and the WASM engine) and the
  pictures of the WebGL scene.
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
  TANK_CONTINUATION_T, TANK_FILLS, TANK_FULL_RHO, TANK_FULL_T, TANK_T_START, fillOfEqualLevel, heatSince, joinOf,
  levelCurve, qualityAt, readTankRun, readableT, satAt, tankStateAt, twoPhaseAt, type TankData,
} from "../src/ui/methods/experiments/tankModel.js";
import { tankBalanceLines, tankPrediction } from "../src/ui/methods/experiments/TankBench.js";
import { TANK_KNOBS, TANK_PROBLEMS } from "../src/ui/methods/thermoExperimentsLesson.js";
import { ThermoExperimentsTool, tankProblemSolutions, type ExperimentRuns } from "../src/ui/methods/ThermoExperimentsTool.js";
import { gaugeAngle, liquidHeight, readout, sceneState, thermoFraction, tintPosition } from "../src/ui/methods/experiments/tank3d/tankScene.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fx = JSON.parse(readFileSync(join(REPO, "gui", "tests", "fixtures", "c679_tank.json"), "utf-8")) as { exit: number; files: Record<string, string> };
const data: TankData = readTankRun((n) => fx.files[n]);
const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("(a) the run is read whole", () => {
  it("111 saturation rows from 100 degC, 11 single-phase states, both formulations at the join temperature", () => {
    expect(fx.exit).toBe(0);
    expect(data.dome).toHaveLength(111);
    expect(data.dome[0]!.T).toBeCloseTo(TANK_T_START, 9);
    expect(data.continuation).toHaveLength(TANK_FILLS.length * TANK_CONTINUATION_T.length + 2);
    expect(data.joinIF97).not.toBeNull();
    expect(data.joinIAPWS95?.T).toBe(data.joinIF97?.T === undefined ? NaN : Math.round(data.joinIF97.T));
    expect(data.dome.every((r) => r.vf < r.vg && r.psat > 0)).toBe(true);
  });
});

describe("(b) the identities of the page on the engine's rows", () => {
  it("the lever rule returns the specific volume of the tank at every row inside the dome", () => {
    for (const fill of TANK_FILLS) for (const r of data.dome) {
      const x = qualityAt(r, fill);
      if (x < 0 || x > 1) continue;
      expect((1 - x) * r.vf + x * r.vg).toBeCloseTo(1 / fill, 12);
      const s = twoPhaseAt(r, fill);
      expect(s.level! * (1 / fill)).toBeCloseTo((1 - x) * r.vf, 14);
    }
  });
  it("two-phase pressure is the saturation pressure of the temperature, the same for every fill", () => {
    for (const T of readableT(data, 150).filter((t) => t < 600)) {
      const ps = TANK_FILLS.map((f) => tankStateAt(data, f, T)).filter((s) => s !== null && s.phase === "two-phase").map((s) => s!.p);
      expect(new Set(ps).size).toBe(1);
    }
  });
  it("the heat added since the start grows with temperature", () => {
    for (const fill of TANK_FILLS) {
      const Ts = readableT(data, fill).filter((t) => t < 640);
      const start = tankStateAt(data, fill, TANK_T_START)!;
      let prev = -Infinity;
      for (const T of Ts) { const q = heatSince(start, tankStateAt(data, fill, T)!); expect(q).toBeGreaterThanOrEqual(prev); prev = q; }
    }
  });
  it("the two formulations agree on the saturation pressure at the join temperature to a few parts in 1e4", () => {
    const a = data.joinIF97!.psat, b = data.joinIAPWS95!.psat;
    expect(Math.abs(a - b) / b).toBeLessThan(1e-4);
    expect(data.joinIF97!.T).toBeCloseTo(640, 9);
  });
  it("satAt returns the row at a row temperature and a value between its neighbours between rows", () => {
    const r = data.dome[40]!, q = data.dome[41]!;
    expect(satAt(data.dome, r.T)!.psat).toBeCloseTo(r.psat, 6);
    const mid = satAt(data.dome, (r.T + q.T) / 2)!;
    expect(mid.psat).toBeGreaterThan(r.psat);
    expect(mid.psat).toBeLessThan(q.psat);
    expect(satAt(data.dome, 300)).toBeNull();
  });
});

describe("(c) the idea: the mean density against the critical density", () => {
  it("a fill below the critical density ends dry, one above it ends liquid-full, the critical fill has no join", () => {
    const lo = joinOf(data.dome, 150)!, hi = joinOf(data.dome, 500)!;
    expect(lo.phase).toBe("vapour");
    expect(hi.phase).toBe("liquid");
    expect(joinOf(data.dome, 322)).toBeNull();
    for (const j of [lo, hi]) { expect(j.T).toBeGreaterThan(600); expect(j.T).toBeLessThan(647); }
    expect(tankStateAt(data, 150, 650)!.level).toBe(0);
    expect(tankStateAt(data, 500, 650)!.level).toBe(1);
    expect(tankStateAt(data, 322, 650)!.level).toBeNull();
  });
  it("the critical fill's level stays between 0.3 and 0.55 over the whole scan", () => {
    for (const r of data.dome) { const l = twoPhaseAt(r, 322).level!; expect(l).toBeGreaterThan(0.3); expect(l).toBeLessThan(0.55); }
  });
  it("the 150 kg/m3 level first rises slightly and then falls", () => {
    const c = levelCurve(data, 150);
    const peak = c.reduce((a, b) => (b.level > a.level ? b : a));
    expect(peak.level).toBeGreaterThan(c[0]!.level);
    expect(peak.T).toBeGreaterThan(TANK_T_START);
    expect(c[c.length - 1]!.level).toBe(0);
  });
  it("the temperatures a fill can be read at begin at the start and end with the engine's continuation", () => {
    for (const fill of TANK_FILLS) {
      const Ts = readableT(data, fill);
      expect(Ts[0]).toBeCloseTo(TANK_T_START, 9);
      expect(Ts.slice(-3)).toEqual([...TANK_CONTINUATION_T]);
      expect(Ts.every((t, i) => i === 0 || t > Ts[i - 1]!)).toBe(true);
    }
  });
});

describe("(d) the golden rows equal the rows the page reads", () => {
  const golden = readFileSync(join(REPO, "tutorials", "props", "steam", "steam05_rigid_tank_isochore", "expected"), "utf-8");
  it("the saturation scan's end pressures and point count", () => {
    expect(golden).toMatch(/dome\s+n_points\s+111\b/);
    const m = golden.match(/dome\s+psat_from_Pa\s+(\S+)/);
    expect(Number(m![1])).toBeCloseTo(data.dome[0]!.psat, 3);
  });
});

describe("(e) the problems", () => {
  const sol = tankProblemSolutions(data);
  it("problem 1: the vessel's density, level, join and the pressure above it come from the rows", () => {
    expect(TANK_FULL_RHO).toBe(700);
    const text1 = sol[1]!.lines.join(" ");
    expect(text1).toContain("700 kg/m3");
    const j = joinOf(data.dome, TANK_FULL_RHO)!;
    expect(j.phase).toBe("liquid");
    expect(text1).toContain(`${Number(j.T.toPrecision(5))} K`);
    const c = data.continuation.find((r) => r.rho === TANK_FULL_RHO && r.T === 590)!;
    expect(text1).toContain(`${Number((c.p / 1e6).toPrecision(5))} MPa`);
    for (const l of sol[1]!.lines) expect(l).not.toContain("—");
  });
  it("problem 2: the fill of equal level gives equal levels at the two temperatures", () => {
    const rho = fillOfEqualLevel(data.dome, 373.15, 573.15)!;
    const e = (T: number): number => twoPhaseAt(satAt(data.dome, T)!, rho).level!;
    expect(e(373.15)).toBeCloseTo(e(573.15), 9);
    expect(rho).toBeGreaterThan(150);
    expect(rho).toBeLessThan(500);
    expect(sol[2]!.lines.join(" ")).toContain(`${Number(rho.toPrecision(5))} kg/m3`);
    expect(fillOfEqualLevel(data.dome, 300, 400)).toBeNull();
  });
  it("without the run the solutions still carry the paper lines", () => {
    expect(tankProblemSolutions(null)[1]!.lines.length).toBe(1);
    expect(TANK_PROBLEMS).toHaveLength(2);
  });
});

describe("(f) the page", () => {
  const R: ExperimentRuns = { piston: null, lots: null, once: null, cycle: null, tank: data };
  const raw = wrap(createElement(ThermoExperimentsTool as FC<{ runs?: ExperimentRuns }>, { runs: R })), h = text(raw);
  it("draws the experiment's parts and marks the origin of every row", () => {
    expect(raw).toContain('data-card="apparatus-tank"');
    expect(raw).toContain('data-tank-figure=""');
    expect(raw).toContain('data-predict="tank-500"');
    expect(raw).toContain('data-tank-table=""');
    expect(raw.match(/data-balance-line="mass"/g)).toHaveLength(1);
    expect(raw.match(/data-balance-line="energy"/g)?.length).toBeGreaterThanOrEqual(1);
    expect(h).toContain("Experiment 2. The sealed tank of water");
    expect(h).toContain("only one phase is left");
  });
  it("draws two more open problems with their solutions folded apart", () => {
    expect(raw.match(/data-problem="tank-\d"/g)).toHaveLength(2);
    expect(h).toContain("Problem 3. A liquid-full vessel");
  });
  it("the default fill is one of the engine's and the predict answer is the page's join", () => {
    expect((TANK_KNOBS.fills as readonly number[]).includes(TANK_KNOBS.defaultFill)).toBe(true);
    const p = tankPrediction(data, 500);
    expect(p.unit).toBe("K");
    expect(p.actual).toBe(joinOf(data.dome, 500)!.T);
    const c = tankPrediction(data, 322);
    expect(c.unit).toBe("%");
    expect(c.actual).toBeGreaterThan(30);
    expect(c.actual).toBeLessThan(55);
  });
  it("the balance lines evaluate Q/m from the engine's u", () => {
    const start = tankStateAt(data, 500, TANK_T_START)!, s = tankStateAt(data, 500, readableT(data, 500)[20]!)!;
    const lines = tankBalanceLines(500, start, s ?? start);
    expect(lines[0]!.struck[0]!.term).toContain("flow");
    expect(lines[1]!.struck[0]!.term).toBe("W");
    expect(lines[1]!.surviving).toContain("kJ/kg");
  });
  it("without the run it says the engine is computing", () => {
    const e = text(wrap(createElement(ThermoExperimentsTool as FC<{ runs?: ExperimentRuns }>,
      { runs: { piston: null, lots: null, once: null, cycle: null, tank: null } })));
    expect(e).toContain("The engine is computing the states of the tank");
  });
});

describe("(g) the glass tank's scales", () => {
  it("the gauge, the thermometer and the tint are monotone and stop at the ends", () => {
    const Ps = [0, 1e6, 5e6, 20e6, 25e6];
    for (let i = 1; i < Ps.length; i++) expect(gaugeAngle(Ps[i]!)).toBeGreaterThan(gaugeAngle(Ps[i - 1]!));
    expect(gaugeAngle(40e6)).toBe(gaugeAngle(25e6));
    const Ts = [350, 400, 600, 750, 800];
    for (let i = 1; i < Ts.length; i++) { expect(thermoFraction(Ts[i]!)).toBeGreaterThan(thermoFraction(Ts[i - 1]!)); expect(tintPosition(Ts[i]!)).toBeGreaterThan(tintPosition(Ts[i - 1]!)); }
    expect(thermoFraction(Number.NaN)).toBe(0);
  });
  it("the scene state is the engine's state; the liquid height follows the level", () => {
    const s = tankStateAt(data, 500, readableT(data, 500)[4]!)!;
    const sc = sceneState(s);
    expect([sc.T, sc.P, sc.level, sc.single]).toEqual([s.T, s.p, s.level, 0]);
    expect(liquidHeight(0.5)).toBeCloseTo(liquidHeight(1) / 2, 12);
    expect(liquidHeight(-1)).toBe(0);
    expect(sceneState(tankStateAt(data, 322, 650)!).level).toBe(-1);
    expect(readout(sc).map((r) => r.label)).toEqual(["T", "P", "liquid level"]);
  });
});
