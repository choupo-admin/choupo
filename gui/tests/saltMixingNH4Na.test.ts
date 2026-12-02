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

// C570 S8: the NaCl + NH4Cl chapters of the salt-mixtures page hold the curation
// case's recorded numbers: its `expected` file and its own measured .dat files.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fieldRows, invariantRows } from "../src/ui/methods/saltMixingNH4Na";
import {
  BINARY_CATALOGUE, CASE_FIT, CASE_ROWS, CATALOGUE_FIT,
} from "../src/ui/methods/saltMixingNH4NaRecord";

const CASE = resolve(__dirname, "../../data/curation/mixing/NH4-Na-Cl");
function expected(op: string, key: string): number {
  const line = readFileSync(`${CASE}/expected`, "utf8").split("\n")
    .find((l) => l.startsWith("diag") && l.split(/\s+/)[1] === op && l.split(/\s+/)[2] === key);
  if (!line) throw new Error(`expected has no ${op} ${key}`);
  return Number(line.split(/\s+/)[3]);
}

describe("salt-mixing NH4-Na-Cl chapters", () => {
  it("the page's headline numbers equal the case's recorded expected values", () => {
    const m = "mix_NH4_Na_Cl";
    expect(CASE_FIT.theta).toBeCloseTo(expected(m, "param_theta"), 10);
    expect(CASE_FIT.psi).toBeCloseTo(expected(m, "param_psi"), 10);
    expect(CASE_FIT.thetaSe).toBeCloseTo(expected(m, "se_theta"), 10);
    expect(CASE_FIT.psiSe).toBeCloseTo(expected(m, "se_psi"), 10);
    expect(CASE_FIT.correlation).toBeCloseTo(expected(m, "correlation"), 10);
    expect(CASE_FIT.inSampleMaxPct).toBeCloseTo(expected(m, "inSample_max_pct"), 10);
    expect(CASE_FIT.heldOutMaxPct).toBeCloseTo(expected(m, "heldOut_max_pct"), 10);
    expect(CASE_FIT.thetaOnly).toBeCloseTo(expected("mix_thetaOnly", "param_theta"), 10);
  });
  it("the catalogue-K(T) fit shares the correlation and is refused", () => {
    expect(CATALOGUE_FIT.fieldsAgree).toBe(false);
    expect(Math.abs(CATALOGUE_FIT.correlation - CASE_FIT.correlation)).toBeLessThan(1e-6);
  });
  it("the identified combination is the one the README names, about -0.026", () => {
    const readme = readFileSync(`${CASE}/README.md`, "utf8");
    expect(readme).toContain(`theta + ${CASE_FIT.combinationWeight} psi = -0.026`);
    const c = CASE_FIT.theta + CASE_FIT.combinationWeight * CASE_FIT.psi;
    expect(c).toBeCloseTo(-0.026, 3);
  });
  it("the case's own data files are bundled and match the recorded run's rows", () => {
    const rows = fieldRows();
    expect(rows.length).toBe(80);
    expect(invariantRows().length).toBe(3);
    const inv = invariantRows();
    for (const r of CASE_ROWS.filter((x) => x.role !== "binary" && !inv.some((i) => i.T === x.T))) {
      const hit = rows.find((m) => m.T === r.T && m.solid === r.solid
        && Math.abs(m.mNaCl - r.mNaCl) < 1e-4 && Math.abs(m.mNH4Cl - r.mNH4Cl) < 1e-4);
      expect(hit, `${r.solid} ${r.T}`).toBeDefined();
    }
  });
  it("the catalogue's worst binary end-point is sal-ammoniac at 340.2 K, SI -0.114", () => {
    const w = BINARY_CATALOGUE.filter((r) => r.solid === "NH4Cl")
      .reduce((a, b) => (Math.abs(b.errPct) > Math.abs(a.errPct) ? b : a));
    expect(w.T).toBe(340.2);
    expect(w.rFit / Math.LN10).toBeCloseTo(-0.114, 3);
    expect(w.errPct).toBeCloseTo(22.95, 2);
  });
});
