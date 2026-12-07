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

// C535 rollout, salt-mixing: the recorded fit of theta and psi that the chapter quotes
// (saltMixingKNaClRecord.ts) equals the golden of its case, so a re-record turns this red.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { KNACL_CASE, KNACL_FIT, KNACL_HELD } from "../src/ui/methods/saltMixingKNaClRecord";

const CASE = resolve(__dirname, "../..", KNACL_CASE.caseDir);
function expected(op: string, key: string): number {
  const line = readFileSync(`${CASE}/expected`, "utf8").split("\n")
    .find((l) => l.startsWith("diag") && l.split(/\s+/)[1] === op && l.split(/\s+/)[2] === key);
  if (!line) throw new Error(`expected has no ${op} ${key}`);
  return Number(line.split(/\s+/)[3]);
}

describe("salt-mixing: the engine's fit of theta and psi, as recorded", () => {
  it("the quoted fit equals the case's golden rows", () => {
    expect(KNACL_FIT.theta).toBeCloseTo(expected("fit_298", "param_theta"), 10);
    expect(KNACL_FIT.psi).toBeCloseTo(expected("fit_298", "param_psi"), 10);
    expect(KNACL_FIT.thetaSe).toBeCloseTo(expected("fit_298", "se_theta"), 10);
    expect(KNACL_FIT.psiSe).toBeCloseTo(expected("fit_298", "se_psi"), 10);
    expect(KNACL_FIT.correlation).toBeCloseTo(expected("fit_298", "correlation"), 10);
    expect(KNACL_FIT.inSampleAadPct).toBeCloseTo(expected("fit_298", "inSample_AAD_pct"), 10);
    expect(KNACL_FIT.inSampleMaxPct).toBeCloseTo(expected("fit_298", "inSample_max_pct"), 10);
    expect(KNACL_FIT.nFit).toBe(expected("fit_298", "nFit"));
    expect(expected("fit_298", "fields_agree")).toBe(KNACL_FIT.fieldsAgree ? 1 : 0);
  });
  it("the held catalogue values equal the case's held_298 rows", () => {
    expect(KNACL_HELD.aadPctNaCl).toBeCloseTo(expected("held_298", "held_AAD_pct_NaCl"), 10);
    expect(KNACL_HELD.aadPctKCl).toBeCloseTo(expected("held_298", "held_AAD_pct_KCl"), 10);
    expect(KNACL_HELD.nNaCl).toBe(expected("held_298", "held_n_NaCl"));
    expect(KNACL_HELD.nKCl).toBe(expected("held_298", "held_n_KCl"));
  });
  it("the problem's rounded numbers are the golden's", () => {
    expect(KNACL_FIT.theta).toBeCloseTo(0.0062, 4);
    expect(KNACL_FIT.thetaSe).toBeCloseTo(0.0100, 4);
    expect(KNACL_FIT.psi).toBeCloseTo(-0.0067, 4);
    expect(KNACL_FIT.psiSe).toBeCloseTo(0.0020, 4);
    expect(KNACL_FIT.correlation).toBeCloseTo(-0.993, 3);
    expect(Math.abs(KNACL_FIT.psi) / KNACL_FIT.psiSe).toBeCloseTo(3.3, 1);
    expect(KNACL_FIT.theta / KNACL_FIT.thetaSe).toBeCloseTo(0.6, 1);
  });
});
