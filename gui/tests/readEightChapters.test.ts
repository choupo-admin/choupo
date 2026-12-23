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
  THE DEFECTS THE SCREEN SHOWED (reading of eight chapters, 2026-12-22)

  (a) The engine publishes the itemised working capital and the owners' view of
      a loan; the browser adapter copied a closed list of fields and dropped
      both, so a table of `economics-from-zero` showed dashes while every test
      read the recorded run past the adapter.  Held here THROUGH the adapter.
  (b) In dozens of quizzes the right answer stood always at the same place.
  (c) The question on which decision feels the model was keyed to the exchanger.
\*---------------------------------------------------------------------------*/
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { shapeEconomics } from "../src/adapters/WasmAdapter.js";
import { CHOOSING_QUIZ } from "../src/ui/methods/choosingAModelQuiz.js";
import { displayOrder } from "../src/ui/methods/lessonQuiz.js";
import { RC_QUIZ } from "../src/ui/methods/reboilerCondenserChoiceLesson.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const RUNS = JSON.parse(readFileSync(join(HERE, "fixtures", "c525_economics_from_zero.json"), "utf-8")).runs;

describe("what the engine publishes of an appraisal reaches the page", () => {
  it("the itemised working capital, the loan and the count of loss years pass the adapter unchanged", () => {
    const raw = RUNS.r2.economics, e = shapeEconomics(raw);
    expect(e.workingCapital!.net).toBe(raw.workingCapital.net);
    expect(e.workingCapital!.assets).toEqual(raw.workingCapital.assets);
    expect(e.workingCapital!.liabilities).toEqual(raw.workingCapital.liabilities);
    for (const k of ["equityNPV", "equityIRR", "equityInvested", "interestPaidTotal", "loanDrawn", "equityDiscountRate"] as const) expect(e.financing![k], k).toBe(raw.financing[k]);
    expect(e.lossYears).toBe(raw.lossYears);
  });
  it("no block of the engine's appraisal is dropped without being named here", () => {
    const NOT_SHOWN = ["taxCreditOnLoss", "taxOnLoss"];
    const raw = RUNS.r2.economics, kept = shapeEconomics(raw) as unknown as Record<string, unknown>;
    expect(Object.keys(raw).filter((k) => !(k in kept)).sort()).toEqual(NOT_SHOWN);
  });
  it("a case that declares neither block gains neither", () => {
    const e = shapeEconomics(RUNS.r0.economics);
    expect("financing" in e).toBe(false);
  });
});

describe("the order in which a quiz draws its options", () => {
  it("is a permutation, the same at every visit, and does not leave the key at one place", () => {
    for (const q of RC_QUIZ) {
      const o = displayOrder(q.q, q.options);
      expect([...o].sort()).toEqual(q.options.map((_, k) => k));
      expect(displayOrder(q.q, q.options)).toEqual(o);
    }
    expect(new Set(RC_QUIZ.map((q) => displayOrder(q.q, q.options).indexOf(q.correct))).size).toBeGreaterThan(1);
  });
  it("numbers ascend, and an option that sums up the others closes the list", () => {
    expect(displayOrder("a", ["100", "10", "3.2", "1000"])).toEqual([2, 1, 0, 3]);
    expect(displayOrder("a", ["45.73 kW", "9.718 kW"])).toEqual([1, 0]);
    expect(displayOrder("b", ["Neither", "the first pan", "the second pan"])[2]).toBe(0);
  });
});

it("the decision that feels the model is the decanter", () => {
  const q = CHOOSING_QUIZ.find((x) => x.id === "feels-the-model")!;
  expect(q.options[q.correct]).toMatch(/^The decanter/);
});
