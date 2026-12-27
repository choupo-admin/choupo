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
  heatOfReaction -- the chapter `heat-of-reaction` (BACKLOG C288).  Defects it
  would catch: a sign or a stoichiometric number lost in a sum of enthalpies of
  formation; a duty that no longer equals extent times heat; a declared heat
  that starts to move the duty without the page knowing; a tolerance that left
  its record; a value of a paper that no shipped case states; a control with a
  position nobody ran; a quiz key that no longer follows from the numbers.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import {
  BATCH, COLD, DECLARED, DECLARED_KNOB, DUTY, ESTER, ESTER_CHECK, ESTER_SPREAD, EXTENT, FAIL, FAILURE, GAS, GLYCOL, HYDRATION, HYDRATION_CHECK, HYDRATION_SPREAD, LIQ, MISSING, NEUTRAL, OXIDE, PARKER,
  RATE_LAW, SHIFTED, SHIFT_KNOB, SPECIES, STATED, STATED_K, T25, TANK, corrected, f, heat, heatFromRatio, hess, ratioK,
} from "../src/ui/methods/heatOfReactionFacts.js";
import { keyHelp } from "../src/case/keyHelp.js";
import { FIGURE_IDS } from "../src/ui/methods/heatOfReactionFigures.js";
import { HEAT_ENGINE_SOURCES } from "../src/ui/methods/heatOfReactionLesson.js";
import { HEAT_QUIZ } from "../src/ui/methods/heatOfReactionQuiz.js";
import HeatOfReactionTool from "../src/ui/methods/HeatOfReactionTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const read = (p: string): string => readFileSync(join(ROOT, p), "utf8");
const near = (a: number, b: number, tol: number): void => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(tol);

describe("the heat from the tables", () => {
  it("products less reactants gives the engine's heat, as gas and as liquid", () => {
    near(hess(ESTER, (s) => s.liquid), LIQ, 1e-3); near(hess(ESTER, (s) => s.gas), GAS, 1e-3); near(hess(GLYCOL, (s) => s.liquid), HYDRATION, 1e-3);
    near(GAS - hess(ESTER, (s) => s.latent), LIQ, 1e-3);
  });
  it("the tolerances and second values are those of the records", () => {
    for (const s of SPECIES) {
      const m = /liquidHf298\s*\{\s*value\s+(\S+);\s*tolerance\s+(\S+);/.exec(read(`data/standards/components/${s.species}.dat`));
      if (m) { near(s.check!, Number(m[1]) / 1000, 1e-6); near(s.tolerance!, Number(m[2]) / 1000, 1e-6); } else expect(s.check, s.species).toBeNull();
    }
  });
  it("the esterification is known no better than its own size and the hydration to a few percent", () => {
    expect(ESTER_SPREAD).toBeGreaterThan(-LIQ); expect(HYDRATION_SPREAD / -HYDRATION).toBeLessThan(0.03);
    near(HYDRATION_CHECK, HYDRATION, HYDRATION_SPREAD); near(ESTER_CHECK, LIQ, ESTER_SPREAD);
    for (const v of [STATED, RATE_LAW.heat, 0]) near(v, LIQ, ESTER_SPREAD);
  });
  it("the values of the paper are the ones that shipped cases state", () => {
    const readme = read("tutorials/steady/distillation/column05_reactive_methylacetate/README.md"), law = read(`tutorials/${TANK.case}/constant/reactions`);
    expect(readme).toContain(`−${-STATED} kJ/mol`); expect(readme).toContain(String(STATED_K)); expect(law).toContain(`${RATE_LAW.Ea} kJ/mol`); expect(law).toContain(`${RATE_LAW.EaRev} kJ/mol`);
  });
});

describe("the recorded reactors", () => {
  it("the duty of the tank and the heat of the batch are moles times the heat at 333.15 K", () => {
    const h = heat("liquid", "methylAcetate", 333.15);
    near(DUTY / EXTENT / h, 1, 3e-4); near(BATCH.heat / BATCH.moles / h, 1, 3e-4);
    for (const r of BATCH.curve.slice(1)) near(-r.heat / r.moles / h, 1, 3e-4);
  });
  it("the duty and extent shown are the golden ones of the case", () => {
    const gold = read(`tutorials/${TANK.case}/expected`);
    near(DUTY, Number(/reactor\s+Q_kW\s+(\S+)/.exec(gold)![1]), 1e-6); near(EXTENT, Number(/reactor\s+xi_esterification_meoac_mol_per_s\s+(\S+)/.exec(gold)![1]), 1e-6);
  });
  it("the rise of the insulated batch by hand is that of the run", () => near(COLD.rise, BATCH.adiabatic.T - BATCH.adiabatic.T0, 0.02));
  it("a moved enthalpy of formation moves the heat by as much, and the duty with it", () => {
    for (const r of SHIFTED) { near(r.dH - LIQ, r.shift, 1e-4); near(r.Q, DUTY + EXTENT * r.shift, 2e-5); near(r.extent, EXTENT, 1e-7); }
  });
  it("every step of both controls has a recorded run", () => {
    for (let v = SHIFT_KNOB.min; v <= SHIFT_KNOB.max; v += SHIFT_KNOB.step!) expect(SHIFTED.some((r) => r.shift === v)).toBe(true);
    for (let v = DECLARED_KNOB.min; v <= DECLARED_KNOB.max; v += DECLARED_KNOB.step!) expect(DECLARED.some((r) => r.declared === v)).toBe(true);
  });
});

describe("the declared heat", () => {
  it("is compared at its own temperature, reported once, and leaves duty and conversion alone", () => {
    for (const r of [...DECLARED, TANK.stated, TANK.stated318]) {
      expect(r.Q).toBe(DUTY); expect(r.extent).toBe(EXTENT); expect(r.divergences).toBe(1); near(r.declared - r.formation, r.difference, 1e-5);
    }
    near(TANK.stated.formation, LIQ, 1e-5); expect(TANK.stated318.formation).toBeGreaterThan(LIQ);
    near(corrected(TANK.stated.difference), EXTENT * (TANK.stated.declared - LIQ + DUTY / EXTENT), 1e-5);
  });
  it("stops an insulated tank, and an unknown heat stops an insulated batch", () => {
    expect(TANK.adiabatic.exit).not.toBe(0); expect(TANK.adiabatic.says).toMatch(/would not use the declared value/);
    expect(MISSING.exit).not.toBe(0); expect(MISSING.says).toMatch(/UNKNOWN/); expect(MISSING.says).toMatch(/12Propanediol/);
  });
});

describe("propylene oxide", () => {
  it("the two measured rises are those the case states, and the computed one is larger", () => {
    const s = read(`tutorials/${OXIDE.case}/system/flowsheetDict`);
    expect(s).toContain(`MEASURED ${OXIDE.vessel} K`); expect(s).toContain(`${OXIDE.running} K in the running reactor`); near(OXIDE.rise, 57.9, 0.05); expect(OXIDE.rise / OXIDE.running).toBeGreaterThan(1.15);
  });
});

describe("the theory link", () => {
  it("a declared heat opens its section from the reactions file, and the label is in the guide", () => {
    const text = "esterification\n{\n    heatOfReaction\n    {\n        value    -5.67 kJ/mol;\n    }\n}\n";
    expect(keyHelp("constant/reactions", text, 5).guide!.url).toContain(encodeURIComponent("sec:heat-of-reaction-measured"));
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:heat-of-reaction-measured}");
  });
});

describe("the cooling failure", () => {
  it("the final temperature is a straight line in the heat and crosses the boiling point between two runs", () => {
    for (const r of FAILURE.rows) near(r.T, FAIL.T0 + FAIL.rise * r.factor, 0.01);
    expect(FAIL.limit).toBeGreaterThan(1); expect(FAIL.limit).toBeLessThan(1.05);
    expect(FAIL.base.T).toBeLessThan(FAILURE.boiling); expect(FAILURE.rows.find((r) => r.factor === 1.05)!.T).toBeGreaterThan(FAILURE.boiling);
  });
  it("starts from the temperature and the moles of the case", () => {
    const start = read(`tutorials/${FAILURE.case}/0/internalStates/reactor`);
    near(Number(/\n\s*T\s+([0-9.]+) K;/.exec(start)![1]), FAIL.T0, 0); expect(read(`tutorials/${FAILURE.case}/system/flowsheetDict`)).toMatch(/time\s+600;/);
    expect(FAIL.converted).toBeLessThan(5); near(FAIL.hand, FAIL.rise, 0.01); expect(FAILURE.charge.map((c) => c.moles)).toEqual([5, 5, 15]);
  });
});

describe("measurements", () => {
  it("a ratio of two constants gives back the heat it was made from", () => { near(heatFromRatio(ratioK(STATED, T25, 333.15), T25, 333.15), STATED, 1e-9); expect(ratioK(STATED, T25, 333.15)).toBeLessThan(1); });
  it("the one agreement the page claims is within one percent", () => near(NEUTRAL[0]!.heat / PARKER, 1, 0.01));
});

describe("quiz and page", () => {
  const key = (id: string): string => { const q = HEAT_QUIZ.find((x) => x.id === id)!; return q.options[q.correct]!; };
  it("the keys follow from the numbers and the options differ", () => {
    expect(key("hor-hess")).toBe(`${f(hess(GLYCOL, (s) => s.liquid), 1)} kJ/mol`); expect(key("hor-phase")).toMatch(/larger/); expect(key("hor-uncertainty")).toMatch(/^the first/); expect(key("hor-slope")).toMatch(/hardly/);
    expect(key("hor-duty")).toBe(`${f(DUTY + EXTENT * (STATED - LIQ), 3)} kW`); expect(key("hor-declared")).toMatch(/does not apply/); expect(key("hor-failure")).toBe("about 2 %");
    expect(HEAT_QUIZ.length).toBe(7);
    for (const q of HEAT_QUIZ) expect(new Set(q.options).size, q.id).toBe(q.options.length);
  });
  it("reads its engine lines where it says", () => {
    for (const s of HEAT_ENGINE_SOURCES) expect(read(s.file).split("\n")[s.line - 1], s.claim).toContain(s.contains);
  });
  it("draws its figures and nine examples, and speaks of no later version", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(HeatOfReactionTool)));
    for (const id of FIGURE_IDS) expect(html, id).toContain(`data-figure="${id}"`);
    for (let i = 1; i <= 9; i++) expect(html).toContain(`Example ${i}. `);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(html).not.toMatch(/not yet|for now|in the future|will be able/i);
    expect(METHOD_TOOLS.find((t) => t.id === "heat-of-reaction")!.status).toBe("live");
  });
});
