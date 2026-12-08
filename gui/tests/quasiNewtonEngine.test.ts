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
  quasiNewtonEngine.test.ts -- the chapter's engine side (C641): what the
  engine's own runs of optim04 (the default BFGS) and optim16
  (`hessianUpdate dfp;`) print, read by the chapter's log reader.

  These tests read run outputs the witness setup generates with this tree's
  native build (tests/witnessOutputs.ts); in a tree without one they REFUSE by
  name, they never skip.

  What is pinned: the update the method line names, the [hessian update]
  paragraph and the header tag appear under DFP only; both runs take the same
  iterations and simulator runs and end at the same optimum, the objective, the
  active multiplier; the option is read, because the damping factor of the
  second iteration differs between the runs.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import { parseSqpLog } from "../src/ui/methods/quasiNewtonMath.js";
import { witnessOutput } from "./witnessRead.js";

const BFGS = "tutorials/steady/optimisation/optim04_membrane_recovery_scaling";
const DFP = "tutorials/steady/optimisation/optim16_sqp_dfp_vs_bfgs";

describe("optim04 beside optim16: the engine's own logs", () => {
  const b = parseSqpLog(witnessOutput(BFGS, "log.choupoSolve"));
  const d = parseSqpLog(witnessOutput(DFP, "log.choupoSolve"));
  it("the method line names the update; only DFP announces it and tags the table header", () => {
    expect(b.update).toBe("BFGS"); expect(d.update).toBe("DFP");
    expect(b.announce).toBeNull(); expect(d.announce).toContain("[hessian update] DFP");
    expect(b.headerTag).toBe(false); expect(d.headerTag).toBe(true);
  });
  it("both converge in the same iterations and simulator runs, to the same objective and the same active multiplier", () => {
    expect(b.status).toContain("CONVERGED"); expect(d.status).toContain("CONVERGED");
    expect(b.iterations).toBe(d.iterations);
    expect(b.simulatorRuns).toBe(d.simulatorRuns);
    expect(Math.abs(b.objective! - d.objective!)).toBeLessThan(1e-6);
    const la = (L: typeof b): number => L.multipliers.find((m) => m.active)!.lambda;
    expect(Math.abs(la(b) - la(d))).toBeLessThan(1e-3);
  });
  it("the option is read: the damping factor of the second row differs between the runs, in the fourth digit", () => {
    expect(b.rows.length).toBeGreaterThanOrEqual(3);
    const tb = b.rows[1]!.theta, td = d.rows[1]!.theta;
    expect(tb).not.toBe(td);
    expect(Math.abs(tb - td)).toBeLessThan(1e-2);
    expect(tb).toBeLessThan(1); expect(td).toBeLessThan(1);
  });
  it("the last row of each run says the KKT conditions are satisfied", () => {
    expect(b.rows[b.rows.length - 1]!.note).toContain("KKT satisfied");
    expect(d.rows[d.rows.length - 1]!.note).toContain("KKT satisfied");
  });
});
