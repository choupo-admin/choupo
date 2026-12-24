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
  twoElectrolyteRulers -- the chapter `two-electrolyte-rulers` (BACKLOG C1049).
  Defects it would catch: a recorded row that left the golden of the case it
  comes from; a sentence about which model is closer that the rows no longer
  support; a pair of the triangle counted under the wrong kind; an ion of the
  drawing that the record does not hold; a cell of the map or an exit of the
  path that names a case or a declaration absent from the tree; the chapter and
  the selection of `electrolyte-models` giving two answers to one solution; a
  number that differs from the same number in a sibling chapter.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { CHOICE_PATH, chooseModel as sharedChoice } from "../src/case/electrolyteChoice.js";
import { chooseModel } from "../src/case/electrolyteModels.js";
import { CURRICULUM_TREE, isChapterRef, isTreeNode, type TreeNode } from "../src/ui/methods/curriculumTree.js";
import { MARK_NAME, REACH, REACH_MODELS } from "../src/ui/methods/electrolyteChoiceFacts.js";
import {
  AAD25, APART, BEYOND, CAUSTIC, CELLS, ESTESO, ETHANOL, EXITS, FITTED, FOUR, HEATER, HOT_KCL, HOT_NACL, KCL25, KCL_T, LIBR, LITHIUM, MIXING_SHARE, NACL25, NACL_HEAT, NAOH, OLSSON, ONE_MOLAL, OSMOTIC, SELF_PAIRS, SETS, SHARED,
  REFITTED, SPREAD_2025, STOPS, THREE_SETS, cellOf, cellsOf, countOf, f, naohAt, naohMolality, olssonAt, readBy, type DevRow, type HeatRow, type Ruler,
} from "../src/ui/methods/twoElectrolyteRulersFacts.js";
import { FIGURE_IDS } from "../src/ui/methods/twoElectrolyteRulersFigures.js";
import { TER_ENGINE_SOURCES, TER_LIMITS, TER_OPENING, TER_STEPS } from "../src/ui/methods/twoElectrolyteRulersLesson.js";
import { TER_QUIZ } from "../src/ui/methods/twoElectrolyteRulersQuiz.js";
import TwoElectrolyteRulersTool from "../src/ui/methods/TwoElectrolyteRulersTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const repo = (p: string): string => readFileSync(join(ROOT, p), "utf-8");
const near = (a: number, b: number, rel = 1e-4): void => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(rel * Math.abs(b) + 1e-12);
const HTML = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TwoElectrolyteRulersTool)));
const TEXT = HTML.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&gt;/g, ">").replace(/\s+/g, " ");
const PROSE = [TER_OPENING, ...TER_STEPS.map((s) => `${s.body} ${s.note ?? ""}`), ...TER_LIMITS.map((l) => l.body)].join(" ");

/** Every case folder of the tutorials by its name. */
const CASES = new Map<string, string>();
(function walk(dir: string): void {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (!statSync(p).isDirectory()) continue;
    if (existsSync(join(p, "system"))) CASES.set(e, p); else walk(p);
  }
})(join(ROOT, "tutorials"));
/** The value of a golden row: kind, name, key. */
const golden = (caseName: string, name: string, key: string): number => {
  const row = readFileSync(join(CASES.get(caseName)!, "expected"), "utf-8").split("\n").map((l) => l.trim().split(/\s+/)).find((c) => c[1] === name && c[2] === key);
  if (!row) throw new Error(`${caseName}: no golden row ${name} ${key}`);
  return Number(row[3]);
};
const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length;

describe("the recorded rows are those of the shipped cases", () => {
  it("25 C: the means and the values at 1 mol/kg are the goldens of euniquac04 and pitzer_gamma_hamer_wu", () => {
    const c = "euniquac04_nacl_kcl_thomsen1999_garcia2006", name = (needle: RegExp): string => {
      const n = [...new Set(readFileSync(join(CASES.get(c)!, "expected"), "utf-8").split("\n").map((l) => l.trim().split(/\s+/)[1] ?? ""))].find((x) => needle.test(x));
      if (!n) throw new Error(`euniquac04: no operation ${needle}`);
      return n;
    };
    near(AAD25.NaCl.set.gamma, golden(c, name(/nacl.*1996/i), "gamma_AAD_pct"));
    near(AAD25.NaCl.set.phi, golden(c, name(/nacl.*1996/i), "phi_AAD_pct"));
    near(AAD25.KCl.set.gamma, golden(c, name(/^kcl/i), "gamma_AAD_pct"));
    THREE_SETS.filter((s) => /Thomsen/.test(s.set)).forEach((s) => near(s.gamma_AAD_pct, golden(c, name(new RegExp(`nacl.*${s.set.slice(-4)}`, "i")), "gamma_AAD_pct")));
    near(OSMOTIC.aw.set, golden(c, name(/nacl.*1996/i), "aw_1m"));
    near(OSMOTIC.aw.pitzer, golden("pitzer_gamma_hamer_wu", "gamma_nacl", "aw_1m"));
    near(ONE_MOLAL.pitzer.g, golden("pitzer_gamma_hamer_wu", "gamma_nacl", "gamma_pm_1m"));
  });
  it("the means the engine prints are the means of the row deviations drawn on the page", () => {
    const tie = (rows: readonly DevRow[], want: Record<Ruler, number>, w: "gamma" | "phi" = "gamma"): void => {
      for (const t of ["pitzer", "set"] as const) near(mean(rows.map((r) => Math.abs(r[t][w]!))), want[t], 2e-3);
    };
    tie(NACL25, { pitzer: AAD25.NaCl.pitzer.gamma, set: AAD25.NaCl.set.gamma }); tie(NACL25, { pitzer: AAD25.NaCl.pitzer.phi, set: AAD25.NaCl.set.phi }, "phi"); tie(KCL25, { pitzer: AAD25.KCl.pitzer.gamma, set: AAD25.KCl.set.gamma });
    for (const h of [...HOT_NACL, ...HOT_KCL]) tie(h.rows, h);
  });
  it("hot: the KCl rows on Pitzer are the anchors of pitzer_kcl_temperature_anchor, and NaCl on the set the goldens of euniquac01", () => {
    for (const h of HOT_KCL) for (const r of h.rows) near(Math.abs(r.pitzer.gamma), golden("pitzer_kcl_temperature_anchor", `kcl${f(h.t, 0)}_m${r.m}`, "gamma_AAD_pct"), 1e-3);
    const e = repo("tutorials/props/electrolyte/euniquac01_nacl_thomsen1996/expected").split("\n").map((l) => l.trim().split(/\s+/)).filter((r) => r[2] === "gamma_AAD_pct").map((r) => Number(r[3]));
    for (const h of HOT_NACL.filter((x) => x.t > 30)) expect(e.some((v) => Math.abs(v / h.set - 1) < 1e-3), `${h.t} C: ${h.set} among ${e.join(" ")}`).toBe(true);
  });
  it("heats, heater, ethanol and lithium bromide are the goldens of their cases", () => {
    NAOH.bands.forEach((b, k) => near(b.aad, golden("euniquac02_naoh_ions_thomsen1996", "naoh25_phiL", `Lphi_AAD_band${k}_Jmol`)));
    near(NACL_HEAT.aad, golden("euniquac01_nacl_thomsen1996", "nacl25_phiL", "Lphi_AAD_abs_Jmol"));
    near(HEATER.mixing, golden("euniquac03_nacl_kcl_heater", "heater", "aqueousReactions_kW"));
    near(HEATER.Q, golden("euniquac03_nacl_kcl_heater", "heater", "Q_kW"));
    near(ETHANOL.eNRTL.mSat, golden("crystalliser06_nacl_antisolvent", "cryst", "m_sat"));
    near(ETHANOL.Pitzer.mSat, golden("crystalliser12_nacl_pitzer_antisolvent", "cryst", "m_sat"));
    near(ESTESO.total, golden("enrtl_mixed_nacl_ethanol_esteso", "esteso", "AAD_total_pct"));
    expect([LIBR.answered, LIBR.stopped]).toEqual([golden("libr01_patek_absorption", "isosteres", "n_points"), golden("libr01_patek_absorption", "isosteres", "n_refused")]);
  });
  it("one number: the deviations that sibling chapters print are the same here", () => {
    const sbs = JSON.stringify(JSON.parse(repo("gui/tests/fixtures/electrolyteSideBySide.json")));
    for (const v of [AAD25.NaCl.pitzer.gamma, AAD25.KCl.pitzer.gamma]) expect(sbs.match(/"gamma_AAD_pct":\s*[\d.]+/g)!.some((x) => Math.abs(Number(x.split(":")[1]) / v - 1) < 1e-4), String(v)).toBe(true);
    const temp = JSON.stringify(JSON.parse(repo("gui/tests/fixtures/electrolyteTemperature.json")));
    for (const h of HOT_KCL) expect(temp.match(/"gamma_AAD_pct":\s*[\d.]+/g)!.some((x) => Math.abs(Number(x.split(":")[1]) / h.pitzer - 1) < 1e-4), String(h.pitzer)).toBe(true);
  });
});

describe("what the text says of the rows holds on the rows", () => {
  it("section 1: Pitzer is finer on NaCl at 25 C, and the set lies on both sides of the table", () => {
    expect(AAD25.NaCl.pitzer.gamma * 20).toBeLessThan(AAD25.NaCl.set.gamma);
    const d = NACL25.map((r) => r.set.gamma);
    expect(Math.min(...d)).toBeLessThan(-2); expect(Math.max(...d)).toBeGreaterThan(2); expect(Math.max(...d.map(Math.abs))).toBeLessThan(6);
  });
  it("section 4: NaCl keeps its order from 0 to 100 C; KCl changes it between 40 and 60 C and Pitzer goes on growing; the set stays level", () => {
    for (const h of HOT_NACL) expect(h.pitzer, `${h.t}`).toBeLessThan(h.set);
    expect(KCL_T.map((h) => h.pitzer < h.set)).toEqual([true, true, false, false]);
    for (let i = 1; i < KCL_T.length; i++) expect(KCL_T[i]!.pitzer).toBeGreaterThan(KCL_T[i - 1]!.pitzer);
    for (const h of [...HOT_NACL, ...KCL_T]) { expect(h.set).toBeGreaterThan(1.5); expect(h.set).toBeLessThan(2.5); }
    expect(HOT_NACL.map((h) => Math.round(h.t))).toEqual([0, 25, 50, 100]);
  });
  it("section 4: beyond the window the set announces, the KCl record of Pitzer declares none and is silent, that of LiCl announces", () => {
    for (const s of ["NaCl", "KCl"] as const) { expect(BEYOND[s].set.said).toContain("outside the set's window"); expect(BEYOND[s].pitzer.said).toBe(""); }
    expect(repo("data/standards/parameters/Pitzer/pairs/K-Cl.dat").replace(/\/\/[^\n]*/g, "")).not.toMatch(/temperature\s*\{\s*min/);
    expect(LITHIUM.said).toContain("ABOVE its declared validity span");
    expect(Math.abs(APART.KCl)).toBeGreaterThan(10 * Math.abs(APART.NaCl));
  });
  it("section 5: inside the limit the shape is right, outside it the set falls short and the formulation does not; the run at 10 mol/kg says that the limit was left", () => {
    const crossings = (v: (r: HeatRow) => number): number => { const s = NAOH.rows.filter((r) => r.m <= 6).map(v).filter((x) => x !== 0); return s.filter((x, i) => i > 0 && x * s[i - 1]! < 0).length; };
    expect(crossings((r) => r.measured)).toBe(2); expect(crossings((r) => r.model)).toBe(2);
    for (const m of [10, 15, 20]) { expect(naohAt(m).model / naohAt(m).measured).toBeLessThan(0.6); expect(Math.abs(olssonAt(m) / naohAt(m).measured - 1)).toBeLessThan(0.03); }
    expect(OLSSON.map((o) => o.m)).toEqual([6, 10, 15, 20]);
    expect(CAUSTIC.m).toBeGreaterThan(NAOH.limit); expect(CAUSTIC.said).toContain("6 mol/kg");
    expect(repo("data/standards/parameters/ExtendedUNIQUAC/Thomsen1996/set.dat")).toMatch(new RegExp(`\\bOH\\s+${NAOH.limit};`));
    expect(NAOH.bands[2]!.aad / NAOH.bands[1]!.aad).toBeCloseTo(50, -1);
  });
  it("section 6: ethanol moves the solubility on eNRTL and leaves it on Pitzer; a pair without a record stops both Pitzer doors", () => {
    expect(ETHANOL.eNRTL.mSat).toBeLessThan(0.2 * ETHANOL.Pitzer.mSat);
    expect(existsSync(join(ROOT, "data/standards/parameters/Pitzer/pairs/Al-SO4.dat"))).toBe(false);
    expect(STOPS.multiIonPair).toContain("no parameter record for the pair Al-SO4");
    expect(STOPS.pitzerPair).toContain("no Pitzer pair (Al, SO4)");
    for (const k of ["ionOutside", "solid", "solvent", "enrtlPair"] as const) expect(TEXT).toContain(STOPS[k].replace(/\s+/g, " "));
  });
  it("section 7: the heat of NaCl is low to 3 mol/kg, and the heat of mixing is about a twentieth of the duty", () => {
    for (const r of NACL_HEAT.rows.filter((x) => x.m <= 3)) expect(r.model, String(r.m)).toBeLessThan(r.measured);
    for (const r of NACL_HEAT.rows.filter((x) => x.m > 3)) expect(Math.abs(r.model / r.measured - 1), String(r.m)).toBeLessThan(0.04);
    expect(MIXING_SHARE).toBeGreaterThan(0.02); expect(MIXING_SHARE).toBeLessThan(0.06);
  });
});

describe("the set as a triangle", () => {
  it("36 pairs of 8 species, each under its kind, counted from the record again", () => {
    const raw = repo("data/standards/parameters/ExtendedUNIQUAC/Thomsen1996/interactions.dat").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    expect(CELLS.length).toBe((raw.match(/\{\s*i\s/g) ?? []).length);
    expect(countOf("fixed")).toBe((raw.match(/fixed\s+true/g) ?? []).length);
    expect(FITTED).toBe(countOf("water") + countOf("opposite") + countOf("same"));
    // Cl-Cl, SO4-SO4, NO3-NO3 and OH-OH are fitted and read by a single salt: not "only mixtures can teach".
    expect(CELLS.filter((c) => c.kind === "same" && c.i === c.j).map((c) => c.i).sort()).toEqual(["Cl", "NO3", "OH", "SO4"]);
    expect(SELF_PAIRS).toBe(4);
    const sign: Record<string, number> = { H: 1, Na: 1, K: 1, Cl: -1, SO4: -1, NO3: -1, OH: -1, H2O: 0 };
    for (const c of CELLS.filter((x) => x.kind !== "fixed")) expect(c.kind, `${c.i}-${c.j}`).toBe(sign[c.i]! * sign[c.j]! === 0 ? "water" : sign[c.i]! * sign[c.j]! < 0 ? "opposite" : "same");
  });
  it("NaCl reads 6 cells and KCl adds 4, among them potassium with sodium", () => {
    expect(cellsOf(["Na", "Cl"]).length).toBe(6); expect(cellsOf(["Na", "Cl", "K"]).length).toBe(10);
    expect(readBy("K", "Na")).toBe(2); expect(readBy("Cl", "Na")).toBe(1); expect(readBy("K", "SO4")).toBe(0); expect(cellOf("K", "Na").kind).toBe("same");
    expect((HTML.match(/data-read="1"/g) ?? []).length).toBe(6); expect((HTML.match(/data-read="2"/g) ?? []).length).toBe(4);
  });
  it("no set holds lithium; the sets of 1996 and 1999 share every number, that of 2025 fitted CO2 again", () => {
    for (const s of SETS) expect(s.ions).not.toContain("Li");
    expect(SHARED[0]!.moved).toBe(0); expect(SHARED[1]!.moved).toBeGreaterThan(REFITTED.length); expect(SPREAD_2025).toBeLessThan(0.01); expect(SPREAD_2025).toBeGreaterThan(0);
    // the sentences of the card: a fifth with water, a tenth with sodium
    const of = (w: string): number => { const r = REFITTED.find((x) => x.with === w)!; return r.a[0]! / r.b[0]!; };
    expect(of("H2O")).toBeGreaterThan(4.4); expect(of("H2O")).toBeLessThan(5.4); expect(of("Na")).toBeGreaterThan(9.5); expect(of("Na")).toBeLessThan(10.5);
  });
});

describe("the map and the path name what the tree holds", () => {
  it("every cell has a mark and a text, and every case it names exists", () => {
    for (const r of REACH) for (const m of REACH_MODELS) {
      const c = r.cells[m];
      expect(Object.keys(MARK_NAME)).toContain(c.mark); expect(c.text.length).toBeGreaterThan(5);
      if (c.mark === "held" || c.mark === "one") expect(c.cases.length, `${r.id} ${m}`).toBeGreaterThan(0);
      for (const k of c.cases) expect(CASES.has(k), `${r.id} ${m}: ${k}`).toBe(true);
    }
  });
  it("the caption of the map: a disc or a ring in every row but the two beyond the data", () => {
    const none = REACH.filter((r) => !REACH_MODELS.some((m) => ["held", "one"].includes(r.cells[m].mark))).map((r) => r.id);
    expect(none).toEqual(["out-temperature", "no-data"]);
  });
  it("every exit of the path is written as shown in the case it names", () => {
    for (const s of CHOICE_PATH) {
      const e = EXITS[s.use], dir = CASES.get(e.case)!, files = ["constant/thermoPhysPropDict", "system/propsDict"].map((p) => join(dir, p)).filter((p) => existsSync(p));
      const text = files.map((p) => readFileSync(p, "utf-8").replace(/\/\/[^\n]*/g, "")).join(" ").replace(/\s+/g, " ");
      expect(text, `${s.use}: ${e.case}`).toContain(e.word);
    }
  });
  it("the chapter and the selection of electrolyte-models ask one path, and the opening's four solutions leave by four exits", () => {
    expect(chooseModel).toBe(sharedChoice);
    expect(FOUR.map((x) => x.verdict.model)).toEqual(["pitzerHMW", "extendedUNIQUAC", "dedicated", "eNRTL"]);
    expect(repo("gui/src/ui/methods/ElectrolyteModelsTool.tsx")).toContain("chooseModel(ans)");
    for (const s of CHOICE_PATH) expect(HTML).toContain(`data-exit="${s.use}"`);
  });
});

describe("the problems", () => {
  it("1: the two pressures differ by less than the margin of 2 bar", () => { expect(Math.abs(OSMOTIC.pitzer - OSMOTIC.set)).toBeLessThan(1); expect(OSMOTIC.measured).toBeGreaterThan(40); expect(OSMOTIC.measured).toBeLessThan(50); });
  it("2: the heat of mixing is above the 2 % allowed", () => expect(MIXING_SHARE).toBeGreaterThan(0.02));
  it("3: 10 % is inside the limit and 50 % four times beyond", () => { near(naohMolality(0.1), 2.778, 1e-3); near(naohMolality(0.5), 25.0, 1e-3); expect(naohMolality(0.1)).toBeLessThan(NAOH.limit); expect(Math.round(naohMolality(0.5) / NAOH.limit)).toBe(4); });
  it("4: the run on LiCl is 15 K above the span it announces", () => { const [, hi] = /\(([\d.]+) ([\d.]+) K\)/.exec(LITHIUM.said)!.slice(1).map(Number) as [number, number]; near(LITHIUM.T - hi, 15); });
});

describe("the text and the page", () => {
  it("each engine line that the chapter speaks about says it", () => {
    for (const s of TER_ENGINE_SOURCES) expect(repo(s.file).split("\n")[s.line - 1] ?? "", `${s.file}:${s.line}`).toContain(s.contains);
  });
  it("speaks to nobody in the second person, promises nothing, and never derives a salt from its ions alone", () => {
    expect(PROSE + TEXT).not.toMatch(/\b(you|your|yours)\b/i);
    expect(PROSE).not.toMatch(/will be|planned|born from/i);
    expect(PROSE).toMatch(/Only if their pair is known/);
    expect(PROSE).toMatch(/The window belongs to the record of each salt/);
  });
  it("quotes no number of a run in the lesson text", () => expect(TER_STEPS.map((s) => s.body).join(" ")).not.toMatch(/\d+\.\d{2,}/));
  it("draws seven figures, eight examples and four solved problems, with no hole in the numbers", () => {
    for (const id of FIGURE_IDS) expect(HTML, id).toContain(`data-figure="${id}"`);
    expect(FIGURE_IDS.length).toBe(7);
    for (let n = 1; n <= 8; n++) expect(TEXT).toContain(`Example ${n}. `);
    expect((HTML.match(/data-problem=/g) ?? []).length).toBe(4);
    expect(TEXT).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("the quiz: seven questions, one misconception each, the key not always in one place, and the numbers of the rows", () => {
    expect(TER_QUIZ.length).toBe(7);
    expect(new Set(TER_QUIZ.map((q) => q.correct)).size).toBe(4);
    expect(TER_QUIZ[0]!.q).toContain(f(AAD25.NaCl.set.gamma, 2));
  });
  it("is the last chapter of its node, live, with its theory label in the guides", () => {
    const find = (n: TreeNode): TreeNode | null => (n.id === "electrolyte-model-choice" ? n : n.children.filter(isTreeNode).map(find).find((x) => x) ?? null);
    const chapters = find(CURRICULUM_TREE)!.children.filter(isChapterRef);
    expect(chapters.at(-1)!.tool).toBe("two-electrolyte-rulers");
    const t = METHOD_TOOLS.find((x) => x.id === "two-electrolyte-rulers")!;
    expect(t.status).toBe("live");
    expect(repo("docs/theoryGuide.tex").includes(`\\label{${t.theory}}`), "Theory Guide label").toBe(true);
    expect(repo("docs/eduToolsGuide.tex").includes(`\\theorydest{${t.theory}}`), "EduTools Guide section").toBe(true);
  });
});
