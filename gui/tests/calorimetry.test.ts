/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  calorimetry -- the chapter `calorimetry` (BACKLOG C1040).  Defects it would
  catch: a digit of the benzoic-acid table lost in transcription (the area
  under C/T no longer gives the printed entropies); a motion counted twice; a
  sign lost in the Gibbs-Helmholtz slope; a case that moved away from the
  number shown; a measured constant left in 1/atm; a quiz key that no longer
  follows from the numbers.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import {
  AMMONIA, AMMONIA_K, AMMONIA_ROWS, ATM, BENZOIC, BENZOIC_TABLE, BOILING, CYCLOPROPANE, DGF_BENZOIC, DHF_CO2, DHF_FROM_BURN, DHF_WATER, DSF_BENZOIC, DS_FUSION, ENGINE_BURN, GASES,
  ICE_MEASURED, ICE_U, MIXING, MIX_CURVE, NEUTRAL, NEUTRAL_CASE, PARKER, PAULING, PLAIN_MEAN, R, RINGS, SOLVENT_ROWS, STABILITY, TEMPS, T_KNOB, T_UNITY, ammoniaFraction, areaUnder, boil,
  idealSolubility, motions,
} from "../src/ui/methods/calorimetryFacts.js";
import { FIGURE_IDS } from "../src/ui/methods/calorimetryFigures.js";
import { CAL_ENGINE_SOURCES } from "../src/ui/methods/calorimetryLesson.js";
import { CAL_QUIZ } from "../src/ui/methods/calorimetryQuiz.js";
import CalorimetryTool from "../src/ui/methods/CalorimetryTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const near = (a: number, b: number, tol: number): void => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(tol);

describe("motions", () => {
  it("translation, expansion, rotation and vibration add up to the engine's Cp, and no vibration is negative", () => {
    for (const s of GASES) for (const T of TEMPS) {
      const m = motions(s, T);
      near(2.5 + m.rotation + m.awake, m.cpR, 2e-3); near(m.cpR + m.asleep, m.limit, 2e-3);
      expect(m.asleep, `${s.id} ${T}`).toBeGreaterThanOrEqual(-1e-3);
    }
    expect(GASES.map((s) => motions(s, 300).modes)).toEqual([0, 1, 4, 3, 9, 18]);
  });
  it("every step of the control has a stored row", () => {
    for (let T = T_KNOB.min; T <= T_KNOB.max; T += T_KNOB.step!) expect(TEMPS).toContain(T);
  });
});

describe("entropy", () => {
  it("the area under the transcribed table gives the entropies printed beside it, at every temperature of the crystal", () => {
    for (const [T, , S] of BENZOIC_TABLE.filter((_r, i, a) => i < a.findIndex((q) => q[0] === BENZOIC.Tt))) near(areaUnder(T), S, 0.02 + 1e-3 * S);
    near(areaUnder(BENZOIC.T), BENZOIC.S, 0.01);
  });
  it("the jump of the table at the triple point is the heat of fusion over the temperature", () => {
    const at = BENZOIC_TABLE.filter((r) => r[0] === BENZOIC.Tt);
    expect(at.length).toBe(2); near(at[1]![2] - at[0]![2], DS_FUSION, 0.01);
  });
  it("Pauling's count lies inside the uncertainty of the calorimeter", () => near(PAULING, ICE_MEASURED, ICE_U));
  it("the authors' entropy and Gibbs energy of formation follow from their own terms", () => { near(DSF_BENZOIC, BENZOIC.dSf, 0.01); near(DGF_BENZOIC, BENZOIC.dGf, 0.01); });
});

describe("formation, strain, stabilization", () => {
  it("the combustion of the engine is the measured one, and the products are three of each", () => {
    near(ENGINE_BURN, CYCLOPROPANE.burn, CYCLOPROPANE.u); near(DHF_FROM_BURN, CYCLOPROPANE.dHf, 0.14 * 4.184);
    near(DHF_CO2, -393.52, 0.02); near(DHF_WATER, -285.83, 0.02);
  });
  it("strain falls from the ring of three to none in the ring of six", () => {
    for (let i = 1; i < RINGS.length; i++) expect(RINGS[i]!.strain).toBeLessThan(RINGS[i - 1]!.strain);
    near(RINGS[3].strain, 0, 5);
  });
  it("benzene is stabilized alike by the calorimeter and by the records", () => near(STABILITY.measured, STABILITY.engine, 2));
});

describe("liquids and solutions", () => {
  it("the ideal line ends at the pure melt and the three polar solvents lie near it", () => {
    expect(idealSolubility(BENZOIC.Tt)).toBe(1);
    for (const s of SOLVENT_ROWS.slice(1)) near(s.gamma, 1, 0.2);
    expect(SOLVENT_ROWS[0]!.gamma).toBeGreaterThan(10);
  });
  it("hydrogen bonds stand above the plain liquids and acetic acid below", () => {
    for (const b of BOILING.slice(0, 5)) near(b.dS, PLAIN_MEAN, 3);
    for (const id of ["NH3", "water", "methanol", "ethanol"]) expect(boil(id).dS).toBeGreaterThan(PLAIN_MEAN + 10);
    expect(boil("aceticAcid").dS).toBeLessThan(PLAIN_MEAN - 15);
  });
  it("water, ethanol and toluene have the values of the chapter on orders of magnitude", () => {
    const gold = readFileSync(join(ROOT, "tutorials/props/thermo/headNumbers03_boiling_and_vapour_pressure/expected"), "utf8");
    for (const id of ["water", "ethanol", "toluene"]) near(boil(id).Hvap / Number(new RegExp(`Hvap_${id}\\s+(\\S+)`).exec(gold)![1]), 1, 1e-4);
  });
  it("the heat of mixing is zero where g^E/RT is largest, and has the measured sign away from the zero", () => {
    const top = MIX_CURVE.reduce((a, b) => (b.gE_RT > a.gE_RT ? b : a));
    expect(Math.abs(top.hE)).toBe(Math.min(...MIX_CURVE.map((m) => Math.abs(m.hE))));
    for (const m of MIXING) if (Math.abs(m.measured) > 50) expect(Math.sign(m.hE), String(m.T)).toBe(Math.sign(m.measured));
    near(MIXING[0]!.hE, -426, 1);
  });
});

describe("neutralization", () => {
  it("the first row is the golden duty of the case, within 2 % of the measured heat", () => {
    const gold = readFileSync(join(ROOT, "tutorials", NEUTRAL_CASE, "expected"), "utf8");
    const q = Number(/mix01\s+cooling\.chilledWater\.duty_kW\s+(-?[0-9.]+)/.exec(gold)![1]);
    near(NEUTRAL[0]!.heat, -q * 3.6, 0.02); near(NEUTRAL[0]!.heat / PARKER, 1, 0.02);
  });
  it("the weak base gives less heat, and the weak acid hides", () => {
    expect(NEUTRAL[0]!.heat - NEUTRAL[2]!.heat).toBeGreaterThan(3); near(NEUTRAL[1]!.heat, NEUTRAL[0]!.heat, 1);
    expect(NEUTRAL[1]!.pH.acidFeed).toBeGreaterThan(NEUTRAL[0]!.pH.acidFeed + 1);
  });
});

describe("ammonia", () => {
  it("ln K is minus delta G over RT on every row, and one at the crossing", () => {
    for (const r of AMMONIA) near(-(r.dH * 1000 - r.T * r.dS) / (R * r.T), r.lnK, 1e-3);
    expect(T_UNITY).toBeGreaterThan(450); expect(T_UNITY).toBeLessThan(500);
  });
  it("the measured constants are in 1/bar and lie within half a kilojoule of the thermal data", () => {
    AMMONIA_ROWS.forEach((r, i) => { near(r.K * ATM, AMMONIA_K[i]![1], 1e-12); near(r.error, 0, 0.5); });
  });
  it("the measured constant gives back the measured percentage at 400 °C and 10 atm, 3.85", () =>
    near(100 * ammoniaFraction(AMMONIA_ROWS.find((r) => r.t === 400)!.K, 10 * ATM), 3.85, 0.06));
});

describe("quiz and page", () => {
  const key = (id: string): string => { const q = CAL_QUIZ.find((x) => x.id === id)!; return q.options[q.correct]!; };
  it("the keys follow from the numbers and the options differ", () => {
    near(parseFloat(key("cal-ring").replace("about ", "")), RINGS[0].strain / 3 - RINGS[3].strain / 6, 0.5);
    expect(key("cal-shape")).toMatch(/^straight/); expect(key("cal-mixing")).toMatch(/given off/); expect(key("cal-ammonia")).toMatch(/below one/); expect(key("cal-base")).toMatch(/NH₃/);
    for (const q of CAL_QUIZ) expect(new Set(q.options).size, q.id).toBe(q.options.length);
  });
  it("reads its engine line where it says", () => {
    for (const s of CAL_ENGINE_SOURCES) expect(readFileSync(join(ROOT, s.file), "utf8").split("\n")[s.line - 1]).toContain(s.contains);
  });
  it("draws its twelve figures and ten examples", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(CalorimetryTool)));
    for (const f of FIGURE_IDS) expect(html, f).toContain(`data-figure="${f}"`);
    for (let i = 1; i <= 10; i++) expect(html).toContain(`Example ${i}. `);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(METHOD_TOOLS.find((t) => t.id === "calorimetry")!.status).toBe("live");
  });
});
