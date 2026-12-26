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
  ejectorPageVsUnit -- the table that sets the perfect-gas ejector of `laval-nozzle` beside the
  engine's ejector unit (C777), recorded by bin/curate/c777_ejector_rows.py.
  Defects caught:
    (a) the recorder repeats the page's arithmetic in Python: a copy that drifts from lavalNozzle.ts
        would put two values of one quantity in front of the student;
    (b) a unit column that is not what the shipped cases print (their golden rows);
    (c) the text of the page naming a direction the numbers do not have.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { EJECTOR_CASE, EJECTOR_TABLE as T, EJECTOR_UNIT_THEORY, coldJetRow, jetRow } from "../src/ui/methods/ejectorUnit.js";
import {
  EJECTOR_ETA, cpAt, cpMass, ejectorCompression, ejectorEntrainment, gammaOfCp, motiveVelocity, recordedCp, type EjectorInput,
} from "../src/ui/methods/lavalNozzle.js";
import { LavalNozzleTool, entrainmentAtUnitJet, tableDuty } from "../src/ui/methods/LavalNozzleTool.js";
import { theoryLink } from "../src/case/modelDocs.js";

const ROOT = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf8");
const golden = (kase: string, unit: string, key: string): number =>
  Number(new RegExp(`^kpi\\s+${unit}\\s+${key}\\s+(\\S+)`, "m").exec(read(`tutorials/${kase}/expected`))![1]);
/** Equal to the seven digits the recorder keeps. */
const same = (a: number, b: number, what = ""): void => expect(a / b, what).toBeCloseTo(1, 5);

/** kJ/kg: the enthalpy drop without loss, cp (T_m - T_end). */
const drop = (e: EjectorInput): number => motiveVelocity(e) ** 2 / (2 * e.etaN) / 1000;
const jetT = (e: EjectorInput): number => e.Tm - motiveVelocity(e) ** 2 / (2 * cpMass(e.k, e.MW));

describe("(a) the page's columns are the page's functions", () => {
  it("the heat-capacity ratio is the engine's heat capacity of steam at the motive temperature", () => {
    const k = gammaOfCp(cpAt(recordedCp("steam"), T.duty.Tm));
    same(T.k, k); same(T.cold.k, k);
    same(tableDuty(T.etaD).k, k);
  });
  for (const [col, etaD] of [["page", T.etaD], ["page85", T.etaDPage]] as const) {
    it(`${col}, diffuser ${etaD}`, () => {
      const e = tableDuty(etaD);
      const want: Record<string, number> = {
        drop: drop(e), jet: motiveVelocity(e), jetT: jetT(e), cr: ejectorCompression(e, T.omega)!, omega: ejectorEntrainment(e, T.cr)!,
        steam: 1 / ejectorEntrainment(e, T.crAtmosphere)!, zero: ejectorCompression(e, 0)!,
      };
      expect(T.rows.map((r) => r.key).sort()).toEqual(Object.keys(want).sort());
      for (const [key, v] of Object.entries(want)) same(jetRow(key)[col], v, key);
    });
  }
  it("the duty of cold-from-heat", () => {
    const c = T.cold, e: EjectorInput = { ...c.duty, k: c.k, MW: c.MW, etaD: c.etaD };
    same(coldJetRow("drop").page, drop(e)); same(coldJetRow("jet").page, motiveVelocity(e)); same(coldJetRow("jetT").page, jetT(e));
    same(coldJetRow("omega").page, ejectorEntrainment(e, c.cr)!);
  });
  it("the efficiencies are the page's own, and the second diffuser value is the page's", () => {
    expect([T.duty.etaN, T.duty.etaM, T.etaDPage]).toEqual([EJECTOR_ETA.etaN, EJECTOR_ETA.etaM, EJECTOR_ETA.etaD]);
  });
});

describe("(b) the unit's column is what the shipped cases print", () => {
  it("ejector01, ejector02 and ejector03", () => {
    const g = (key: string): number => golden(EJECTOR_CASE, "stage1", key);
    same(jetRow("drop").unit, g("dh_nozzle_isentropic") / 1000); same(jetRow("jet").unit, g("V_jet")); same(jetRow("jetT").unit, g("T_nozzleExit"));
    same(jetRow("cr").unit, g("compressionRatio")); same(jetRow("omega").unit, g("omega")); same(jetRow("zero").unit, g("compressionRatio_zeroLoad"));
    same(T.wetExit, 1 - g("vf_nozzleExit"));
    const h = "steady/hydraulics/";
    same(jetRow("steam").unit, golden(`${h}ejector03_single_stage_to_atmosphere`, "stage1", "steamPerLoad"));
    const two = `${h}ejector02_two_stage_intercondenser`;
    same(T.train.steamPerLoad, (golden(two, "stage1", "m_motive") + golden(two, "stage2", "m_motive")) / golden(two, "stage1", "m_suction"));
  });
});

describe("(c) what the page says of the table", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(LavalNozzleTool)));
  const card = html.slice(html.indexOf('data-card="page-vs-unit"'), html.indexOf('data-figure="two-stage"'));
  const text = card.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  it("the unit's jet is faster and warmer, it entrains more and asks for less steam, at both diffuser values", () => {
    for (const key of ["drop", "jet", "jetT", "cr", "omega", "zero"]) {
      expect(jetRow(key).unit, key).toBeGreaterThan(jetRow(key).page);
      expect(jetRow(key).unit85, key).toBeGreaterThan(jetRow(key).page85);
    }
    expect(jetRow("steam").unit).toBeLessThan(jetRow("steam").page);
    expect(T.train.steamPerLoad).toBeLessThan(jetRow("steam").unit);
  });
  it("the velocity of the jet explains nearly all of the difference in entrainment", () => {
    const at = entrainmentAtUnitJet(T.etaD)!, { page, unit } = jetRow("omega");
    expect((at - page) / (unit - page)).toBeGreaterThan(0.9);
    expect(at).toBeLessThan(unit);
  });
  it("every row stands on the page with its four values, and the page says that nothing measured is behind them", () => {
    expect((card.match(/data-model-row="/g) ?? []).length).toBe(T.rows.length);
    for (const s of ["1040", "1143", "174", "319", "No measured ejector"]) expect(text).toContain(s);
  });
  it("the Theory link of the block opens the section of the unit", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${EJECTOR_UNIT_THEORY}}`);
    expect(decodeURIComponent(theoryLink("ejector"))).toContain(EJECTOR_UNIT_THEORY);
  });
});
