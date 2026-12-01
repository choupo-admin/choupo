// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*---------------------------------------------------------------------------*\
  The bridge's one rule for "is this file part of the case?" (E22, 2026-12-01).

  THE DEFECT IT PINS.  A props case opened from a .zip is materialised in the
  workspace through this rule.  It dropped every `.csv`, and with them the
  files the case's declared views read (propsDict `references`, under
  constant/reference/): the run stopped at "views, reference '<name>': cannot
  read ..." and the Studies screen said "No figure published."  A `.csv` under
  constant/ is case INPUT; the CSVs a run writes are not.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative, sep } from "node:path";
import { isCaseSourceFile } from "../bridge/caseSourceFile.mjs";

const TUTORIALS = fileURLToPath(new URL("../../tutorials", import.meta.url));

/** Every case of the shipped corpus that declares `references`, with the
 *  files they name. */
function casesWithReferences(): { dir: string; files: string[] }[] {
  const out: { dir: string; files: string[] }[] = [];
  const walk = (d: string) => {
    const ents = readdirSync(d, { withFileTypes: true });
    if (ents.some((e) => e.isDirectory() && e.name === "system")) {
      for (const dict of ["propsDict", "postDict"]) {
        let text = "";
        try { text = readFileSync(join(d, "system", dict), "utf-8"); } catch { continue; }
        const files = [...text.matchAll(/\bfile\s+"?(constant\/[^";\s]+\.csv)"?\s*;/g)].map((m) => m[1]!);
        if (files.length > 0) out.push({ dir: relative(TUTORIALS, d).split(sep).join("/"), files });
      }
      return;
    }
    for (const e of ents) if (e.isDirectory()) walk(join(d, e.name));
  };
  walk(TUTORIALS);
  return out;
}

describe("the bridge keeps a case's own data and drops a run's output", () => {
  it("keeps the files a props case's declared views read", () => {
    //  the layout of the case that showed the defect
    for (const rel of [
      "constant/reference/measured_binodal_hwang2008.csv",
      "constant/reference/model_tielines_fit1.csv",
      "constant/experimental/calvar2005_txy.csv",
      "constant/experiments/DIPE-water-IPA-tielines-hwang2008.dat",
      "system/propsDict", "constant/thermoPhysPropDict", "case.cho",
    ]) expect(isCaseSourceFile(rel), rel).toBe(true);
  });

  it("keeps every .csv a shipped case's dictionaries name under constant/", () => {
    const cases = casesWithReferences();
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases)
      for (const f of c.files) expect(isCaseSourceFile(f), `${c.dir}: ${f}`).toBe(true);
  });

  it("still drops what a run writes", () => {
    for (const rel of [
      "postProcessing/case/solubility_T.csv", "postProcessing/txy_fit3/txy.csv",
      "txy_fit3.csv", "fit1_dipe_water_history.csv", "trajectory.csv",
      "reports/balances/massBalance.csv", "reports/summary.txt",
      "log.choupoProps", "run.log", "code/.build/unit.o",
    ]) expect(isCaseSourceFile(rel), rel).toBe(false);
  });

  it("is the rule the bridge uses, with no second copy", () => {
    const bridge = readFileSync(new URL("../bridge/claudeBridge.mjs", import.meta.url), "utf-8");
    expect(bridge).toContain('import { isCaseSourceFile } from "./caseSourceFile.mjs"');
    expect(bridge).not.toContain("function isCaseSourceFile");
  });
});
