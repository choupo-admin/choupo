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
  "Entropy" -- the handbook chapter (C535 rollout, 2026-12-06).  These pins
  hold: the chapter's form (no lead, no gate, no second person), its section
  order and examples, the figure before the first paragraph, the witness
  bundled and moved by the two controls in every operation that names a
  state, the page's own arithmetic (two blocks, mixing line, pressure line,
  work floor, the re-addition), the recorded compressor against the case's
  golden, and every statement the chapter makes about the engine, read in
  the engine's source.  Tests that run the engine refuse in a worktree.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { applyDictOverride } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  BLOCKS, ENTROPY_WITNESS, blockTemperature, HIGH_STATE, LEDGER_META, LOW_STATE, MACHINE,
  R_GAS, REPORT_ITEMS, STATE_DEFAULT, STATE_RANGE, WHAT_IS_ENTROPY_LIMITS,
  WHAT_IS_ENTROPY_QUIZ, WHAT_IS_ENTROPY_STEPS, WITNESS_P_PA, WITNESS_T_K,
  WITNESS_Y, WhatIsEntropyTool, entropyBlocks, minSeparationWork,
  mixingLine, pressureLine, rebuildLedger, stateOverrides, twoBlocks,
} from "../src/ui/methods/WhatIsEntropyTool.js";
import { ENTROPY_SCALE, ledgerSteps } from "../src/ui/methods/WhatIsEntropyFigures.js";
import { texParses } from "../src/ui/methods/lessonTex.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const repo = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const SRC = readFileSync(
  new URL("../src/ui/methods/WhatIsEntropyTool.tsx", import.meta.url),
  "utf-8");
const prose = (src: string): string => src.replace(/\s+/g, " ");
/** The code, without the header comment (which records what was removed), and
 *  the paragraphs and defining relations the lesson module holds since C747 (drawn by the page where
 *  the chapter has them). */
const CODE = SRC.slice(SRC.indexOf("import { useMemo")) + " "
  + WHAT_IS_ENTROPY_STEPS.map((s) => `${s.body} ${s.formula ?? ""}`).join(" ");
const HTML = renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(WhatIsEntropyTool)));
const TEXT = HTML.replace(/<style[^>]*>.*?<\/style>/gs, " ").replace(/<annotation[^>]*>.*?<\/annotation>/gs, " ")
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("the registry entry", () => {
  it("is live, notes-kind, and opens the Theory Guide section on entropy", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "what-is-entropy");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.kind).toBe("notes");
    expect(e!.status).toBe("live");
    expect(e!.theory).toBe("sec:integral-entropy");
    for (const k of ["engine", "page", "assumption"]) expect(e!.origins).toContain(k);
  });
});

describe("the handbook form", () => {
  it("is a handbook chapter: no lead, no gate, no anchor tag", () => {
    expect(CODE).toContain('form: "handbook"');
    expect(CODE).not.toMatch(/\blead\b\s*[:,=]/);
    expect(CODE).not.toContain("gate(");
    expect(CODE).not.toContain("data-waits-for-prediction");
    expect(HTML).toContain("data-handbook-opening");
    expect(HTML).not.toContain("data-lesson-lead");
    expect(HTML).not.toContain("data-lesson-anchor-tag");
    expect(TEXT).not.toContain("In ten minutes");
  });

  it("sections are titled by their quantity, in this order, then Problems and Limits", () => {
    const titles = [...HTML.matchAll(/<h4[^>]*>(.*?)<\/h4>/g)].map((m) => m[1]);
    expect(titles).toEqual([
      "Entropy balance", "Definition and third-law datum",
      "Entropy of an ideal-gas mixture", "Mixing and the work of separation",
      "Residual entropy of a real gas", "Entropy generation in machines",
      "Reporting an entropy value", "Problems", "Limits and sources",
    ]);
    expect(WHAT_IS_ENTROPY_STEPS.map((s) => s.title)).toEqual(titles.slice(0, 7));
    const blocks = entropyBlocks({ figure: null, balance: null, definition: null,
      mixture: null, mixing: null, residual: null, machines: null, reporting: null });
    expect(blocks.map((b) => b.title)).toEqual(titles.slice(0, 7));
  });

  it("the engine's figure and its controls stand before the first paragraph of text", () => {
    const iFig = HTML.indexOf("data-entropy-table");
    const iDef = HTML.indexOf("Definition.");
    const iEx1 = HTML.indexOf('data-example="1"');
    expect(iFig).toBeGreaterThan(0);
    expect(iFig).toBeLessThan(iDef);
    expect(iDef).toBeLessThan(iEx1);
    expect(HTML.indexOf("data-opening-number")).toBeLessThan(iFig);
    expect(HTML).toContain('aria-label="gas temperature, K"');
    expect(HTML).toContain('aria-label="gas pressure, bar"');
  });

  it("six worked examples, each headed Example N, in order", () => {
    const ns = [...HTML.matchAll(/data-example="(\d)"/g)].map((m) => Number(m[1]));
    expect(ns).toEqual([1, 2, 3, 4, 5, 6]);
    const heads = [...HTML.matchAll(/<h5[^>]*>(Example \d\. [^<]*)<\/h5>/g)].map((m) => m[1]);
    expect(heads).toHaveLength(6);
  });

  it("the tone is a handbook's: no second person, no prediction, no coaching", () => {
    for (const w of [/\byou\b/i, /\byour\b/i, /\byourself\b/i, /\bprediction/i,
      /by the end of/i, /misconception/i, /before reading on/i, /under your finger/i,
      /\bthis page\b/i, /\bClassroom\b/])
      expect(TEXT, String(w)).not.toMatch(w);
    expect(CODE).not.toMatch(/\b[Yy]ou(r|rself)?\b/);
    for (const q of WHAT_IS_ENTROPY_QUIZ)
      expect(`${q.q} ${q.options.join(" ")} ${q.feedback} ${q.hint ?? ""}`, q.id)
        .not.toMatch(/\byou\b|\byour\b|\bStep \d/i);
  });

  it("the problems keep their ids, and each points back to a section", () => {
    expect(WHAT_IS_ENTROPY_QUIZ.map((q) => q.id)).toEqual([
      "cooled-gas", "work-no-entropy", "two-blocks", "irreversible-path"]);
    const ns = new Set(WHAT_IS_ENTROPY_STEPS.map((s) => s.n));
    for (const q of WHAT_IS_ENTROPY_QUIZ) {
      expect(q.hint, q.id).toBeTruthy();
      expect(ns.has(q.hintStep!), q.id).toBe(true);
      for (const n of q.steps) expect(ns.has(n), q.id).toBe(true);
    }
  });

  it("the chapter keys of the headings (the aliases the old keys point to)", () => {
    expect(WHAT_IS_ENTROPY_STEPS.map((s) => chapterSlug(s.title))).toEqual([
      "entropy-balance", "definition-and-third-law-datum",
      "entropy-of-an-ideal-gas-mixture", "mixing-and-the-work-of-separation",
      "residual-entropy-of-a-real-gas", "entropy-generation-in-machines",
      "reporting-an-entropy-value"]);
    expect(chapterSlug("Problems")).toBe("problems");
  });

  it("the limits are plain statements", () => {
    expect(WHAT_IS_ENTROPY_LIMITS.length).toBeGreaterThanOrEqual(4);
    for (const l of WHAT_IS_ENTROPY_LIMITS) {
      expect(l.title.endsWith("?"), l.id).toBe(false);
      expect(l.body.length, l.id).toBeGreaterThan(60);
    }
  });
});

describe("the witness reaches the browser", () => {
  const props = (): string =>
    tutorialByName(ENTROPY_WITNESS)!.files.rawFiles!["system/propsDict"]!;

  it("is in the bundled corpus with the ledger and the explanation operations", () => {
    const t = tutorialByName(ENTROPY_WITNESS);
    expect(t, `${ENTROPY_WITNESS} is not bundled`).toBeTruthy();
    expect(props()).toContain("name        ledger;");
    expect(props()).toContain("name        explainS;");
    for (const k of ["s_ig_N2", "s_ig_O2", "S_ig", "S_R", "S_real"])
      expect(props(), `the witness stopped publishing ${k}`).toContain(k);
  });

  it("the page's mirrored state matches the case dict", () => {
    expect(props()).toContain(`T            ${WITNESS_T_K} K`);
    expect(props()).toContain(`P            ${WITNESS_P_PA / 1e5} bar`);
    expect(props()).toContain(`N2 ${WITNESS_Y.N2}`);
    expect(props()).toContain(`O2 ${WITNESS_Y.O2}`);
    expect(STATE_DEFAULT.T_K).toBe(WITNESS_T_K);
    expect(STATE_DEFAULT.P_bar * 1e5).toBe(WITNESS_P_PA);
  });

  it("the two controls move the point and both explanations, and nothing else", () => {
    let text = props();
    for (const o of stateOverrides(HIGH_STATE.T_K + 50, HIGH_STATE.P_bar)) text = applyDictOverride(text, o);
    expect(text.match(/^\s*T\s+450 K;/gm)).toHaveLength(3);
    expect(text.match(/^\s*P\s+20 bar;/gm)).toHaveLength(3);
    //  the two scans keep the case's own states and ranges
    expect(text).toContain("vary        { variable T;  from 300 K;  to 600 K;  n 31; }");
    expect(text).toContain("state       { P 2 bar;  composition { N2 0.79;  O2 0.21; } }");
    expect(text).toContain("vary        { variable P;  from 1 bar;  to 50 bar;  n 25; }");
    expect(text).toContain("state       { T 400 K;  composition { N2 0.79;  O2 0.21; } }");
  });

  it("the sliders' coded ranges are the declared ones, inside the Cp records' window", () => {
    expect(CODE).toContain(`<Slider min={${STATE_RANGE.T_K[0]}} max={${STATE_RANGE.T_K[1]}} step={5} value={tDraft}`);
    expect(CODE).toContain(`<Slider min={${STATE_RANGE.P_bar[0]}} max={${STATE_RANGE.P_bar[1]}} step={0.5} value={pDraft}`);
    for (const c of ["N2", "O2"])
      expect(repo(`data/standards/components/${c}.dat`), c).toMatch(/Trange\s+\(250\s+1500\);/);
    for (const s of [STATE_DEFAULT, LOW_STATE, HIGH_STATE]) {
      expect(s.T_K).toBeGreaterThanOrEqual(STATE_RANGE.T_K[0]);
      expect(s.T_K).toBeLessThanOrEqual(STATE_RANGE.T_K[1]);
      expect(s.P_bar).toBeGreaterThanOrEqual(STATE_RANGE.P_bar[0]);
      expect(s.P_bar).toBeLessThanOrEqual(STATE_RANGE.P_bar[1]);
    }
  });
});

describe("the arithmetic", () => {
  it("carries the engine's own R to the digit", () => {
    expect(R_GAS).toBe(8.314462618);
    expect(repo("src/core/Constants.H")).toContain("8.314462618");
  });

  it("mixing line: exact at 50/50 (R ln 2) and at the witness composition", () => {
    expect(mixingLine([0.5, 0.5])).toBeCloseTo(R_GAS * Math.log(2), 9);
    expect(mixingLine([0.79, 0.21])).toBeCloseTo(4.2729, 3);
    expect(mixingLine([1.0, 0.0])).toBe(0);
  });

  it("pressure line: -R ln 2 at the witness 2 bar", () => {
    expect(pressureLine(2.0e5)).toBeCloseTo(-R_GAS * Math.log(2), 9);
    expect(pressureLine(1.0e5)).toBe(-0);
  });

  it("minimum separation work is T times the mixing line", () => {
    expect(minSeparationWork(400, [0.5, 0.5])).toBeCloseTo(400 * R_GAS * Math.log(2), 6);
  });

  it("the two blocks: the hot one falls, the cold one rises more, the pair generates", () => {
    const b = twoBlocks(BLOCKS.C_kJ_K, BLOCKS.T_hot_K, BLOCKS.T_cold_K);
    expect(b.Tf).toBe(350);
    expect(b.Q).toBeCloseTo(50, 12);
    expect(b.dS_hot).toBeCloseTo(Math.log(350 / 400), 12);
    expect(b.dS_cold).toBeCloseTo(Math.log(350 / 300), 12);
    expect(b.dS_hot).toBeLessThan(0);
    expect(b.dS_cold).toBeGreaterThan(-b.dS_hot);
    expect(b.S_gen).toBeCloseTo(0.0206, 4);
    expect(twoBlocks(1, 300.001, 300).S_gen).toBeLessThan(1e-11);
  });

  it("rebuilds the witness golden's own numbers to the engine's S_ig", () => {
    //  The values pinned in the case's `expected` (explainS rows).
    const golden = repo("tutorials/props/molecular/entropy01_air_ledger/expected");
    const g = (k: string): number =>
      Number(new RegExp(`^diag\\s+explainS\\s+${k}\\s+(\\S+)`, "m").exec(golden)![1]);
    const lg = rebuildLedger({
      s_ig_N2: g("s_ig_N2"), s_ig_O2: g("s_ig_O2"), pure_line: g("pure_line"),
      mixing_line: g("mixing_line"), pressure_line: g("pressure_line"),
      S_ig: g("S_ig"), S_R: g("S_R"), S_real: g("S_real"),
      s298_N2: g("s298_N2"), s298_O2: g("s298_O2"),
      dsCp_N2: g("dsCp_N2"), dsCp_O2: g("dsCp_O2"),
    })!;
    expect(lg).toBeTruthy();
    expect(lg.gap).toBeLessThan(1e-9);
    expect(lg.pure).toBeCloseTo(0.79 * lg.s_N2 + 0.21 * lg.s_O2, 9);
    expect(lg.s_N2).toBeCloseTo(lg.s298_N2 + lg.dsCp_N2, 9);
    expect(lg.mixing).toBeCloseTo(mixingLine([0.79, 0.21]), 9);
    expect(lg.pressure).toBeCloseTo(pressureLine(2.0e5), 9);
    expect(lg.S_real).toBeCloseTo(lg.S_ig + lg.S_R, 7);
  });

  it("returns null rather than a partial ledger when a key is missing", () => {
    expect(rebuildLedger({ S_ig: 1, S_R: 0, S_real: 1 })).toBeNull();
    expect(rebuildLedger(undefined)).toBeNull();
  });
});

describe("the recorded compressor run (Example 6)", () => {
  const golden = repo("tutorials/steady/rotating/compressor01_air/expected");
  const row = (key: string): number =>
    Number(new RegExp(`^kpi\\s+compressor01\\s+${key}\\s+(\\S+)`, "m").exec(golden)![1]);

  it("carries its case and the engine commit", () => {
    expect(MACHINE.case).toBe("compressor01_air");
    expect(MACHINE.engineCommit).toMatch(/^[0-9a-f]{7,40}$/);
  });

  it("the declared numbers are the case's golden rows", () => {
    expect(MACHINE.dS_gen).toBe(row("dS_gen"));
    expect(MACHINE.eta_isentropic).toBe(row("eta_isen"));
    expect(MACHINE.feed_mol_s).toBeCloseTo(row("F") * 1000, 12);   // golden F is kmol/s
  });
});

describe("the chapter's statements about the engine, read in the engine", () => {
  const tp = repo("src/thermo/ThermoPackage.cpp");
  const explain = repo("src/propertyOps/ExplainProperty.cpp");

  it("S_ig: pure line per component, guarded mixing term, pressure term against 1 bar", () => {
    const i = tp.indexOf("scalar ThermoPackage::S_ig(");
    const body = tp.slice(i, i + 900);
    expect(body).toContain("constexpr scalar P_ref = 1.0e5;");
    expect(body).toContain("if (y[i] != 0.0) s += y[i] * components_[i].s_pure_ig(T);");
    expect(body).toContain("if (y[i] > 1.0e-30)");
    expect(body).toContain("s -= constant::R * y[i] * std::log(y[i]);");
    expect(body).toContain("s -= constant::R * std::log(P_Pa / P_ref);");
  });

  it("explainProperty publishes the lines the figure reads", () => {
    for (const k of ["pure_line", "mixing_line", "pressure_line", "gap_ideal",
      "S_ig", "S_R", "S_real"]) expect(explain, k).toContain(k);
    for (const k of ["s298_", "dsCp_", "s_ig_"]) expect(explain, k).toContain(`"${k}"`);
    expect(explain).toContain("pureFluids");
  });

  it("the datum is the absolute entropy: s_formation, the integral from 298.15 K", () => {
    const comp = repo("src/thermo/Component.cpp");
    expect(comp).toContain("scalar Component::s_formation(");
    expect(comp).toContain("s_formation needs a standardThermochemistry block");
  });

  it("the machines' dS_gen is the stream's entropy rise, found by matching entropy", () => {
    for (const f of ["Compressor.cpp", "Turbine.cpp"]) {
      const s = repo(`src/unitOperations/rotating/${f}`);
      expect(s, f).toContain("const scalar dS_gen     = s_out_real - s_in;");
      expect(s, f).toMatch(/kpis_\["dS_gen"\]\s+= dS_gen;/);
    }
    expect(CODE).toContain("IsentropicCore.cpp");
    expect(repo("src/unitOperations/rotating/Compressor.cpp")).toContain("w_isen = eta*w_real");
  });

  it("every ledger line carries a citation into the engine, and no line number", () => {
    expect(LEDGER_META).toHaveLength(5);
    for (const m of LEDGER_META) {
      expect(m.cite, `${m.line} lost its citation`).toMatch(/src\/|data\//);
      expect(m.cite, m.line).not.toMatch(/\.cpp:\d/);
      expect(m.question.length).toBeGreaterThan(10);
    }
  });
});

describe("claims kept from the earlier reviews", () => {
  it("the datum contrast: the zeros differ, the experiment is shared", () => {
    expect(prose(CODE)).toContain("third law");
    expect(prose(CODE)).toContain("determined calorimetrically");
    expect(prose(CODE)).toContain("both columns rest on experiment");
    expect(prose(CODE)).toContain("an agreed convention");
  });

  it("the second law is stated for an isolated system, not any system", () => {
    expect(prose(CODE)).toContain("in an isolated system the entropy cannot decrease");
    expect(prose(CODE)).not.toContain("increases in every process that happens by itself");
  });

  it("the vaporisation leg names the standard states and the saturation limit", () => {
    const temp = LEDGER_META.find((m) => m.name === "temperature")!;
    expect(temp.note).toContain("in equilibrium with each other only at a saturation point");
    expect(temp.note).toContain("reduces to");
    expect(temp.note).toContain("\\Delta h_{\\mathrm{vap}}/T");
  });

  it("the three terms of the balance, and work carries no entropy", () => {
    for (const w of ["variation", "transfer", "generation"]) expect(CODE).toContain(w);
    expect(prose(CODE)).toContain("never by work");
    expect(CODE).toContain(
      "\\Delta S = \\int \\frac{\\delta Q}{T_b} + S_{\\mathrm{gen}}, \\qquad S_{\\mathrm{gen}} \\ge 0");
    expect(prose(CODE)).not.toContain("paid for by generating more elsewhere");
    expect(prose(CODE)).not.toContain("spends entropy");
  });

  it("the definition's conditions and the irreversible-path caution", () => {
    expect(prose(CODE)).toContain("<em>reversible</em> path");
    expect(prose(CODE)).toContain("computed along any reversible path between the same two end states");
  });

  it("the third law names the unique ground state; residual entropy is stated", () => {
    expect(prose(CODE)).toContain("perfect crystal with a unique ground state");
    expect(prose(CODE)).toContain("residual entropy");
  });

  it("the separation floor carries its conditions and is not set beside a reboiler", () => {
    for (const c of ["separated completely", "feed and products at the same", "heat exchanged reversibly with surroundings at that"])
      expect(prose(CODE), c).toContain(c.replace("feed and products at the same", "products at the same"));
    expect(prose(CODE)).toContain("cannot be set beside the reboiler duty");
  });

  it("the PC-SAFT convention is stated with the conversion that closed it", () => {
    expect(prose(CODE)).toContain("PC-SAFT computes its residual at");
    expect(CODE).toContain("+R\\\\ln Z");
    // the reader is told the identity the three equations of state satisfy, not the history of the fix
    expect(prose(CODE)).toMatch(/all three equations of state satisfy/);
    expect(prose(CODE)).not.toContain("2026-10-25");
  });

  it("no Carnot, no exergy formula, no statistical-mechanics formula", () => {
    expect(SRC).not.toContain("Carnot");
    expect(SRC).not.toMatch(/b\s*=\s*\(h/);
    expect(SRC).not.toContain("dead state");
    expect(SRC).not.toContain("k_B");
    expect(SRC).not.toContain("ln W");
  });

  it("carries no hand-counted catalogue totals", () => {
    expect(CODE).not.toMatch(/\b517\b|\b604\b/);
    expect(prose(CODE)).not.toContain("a further twelve");
  });

  it("a reported entropy states five things", () => {
    expect(REPORT_ITEMS).toHaveLength(5);
    const all = REPORT_ITEMS.join(" ").toLowerCase();
    for (const k of ["datum", "reference pressure", "cancel", "residual"])
      expect(all, k).toContain(k);
  });

  it("sets every variable and equation as mathematics, and every one parses", () => {
    const jsx = [...SRC.matchAll(/(?:<M t|src)="([^"]+)"/g)].map((m) => m[1]!);
    expect(jsx.length).toBeGreaterThan(40);
    const data: string[] = [];
    for (const s of [...LEDGER_META.map((m) => m.note), ...REPORT_ITEMS]) {
      const parts = s.split("$");
      expect(parts.length % 2, `unbalanced $ in: ${s}`).toBe(1);
      for (let i = 1; i < parts.length; i += 2) data.push(parts[i]!);
    }
    expect(data.length).toBeGreaterThan(6);
    for (const tex of [...jsx, ...data, ...LEDGER_META.map((m) => m.line)])
      expect(texParses(tex), `does not parse: ${tex}`).toBe(true);
    expect(HTML).not.toContain("katex-error");
    expect(SRC).not.toContain("Δs_mix = −R·Σy·ln y");
  });
});

describe("the figures (C1030)", () => {
  const b = twoBlocks(BLOCKS.C_kJ_K, BLOCKS.T_hot_K, BLOCKS.T_cold_K);
  it("the entropy bands are to scale and their difference is the generation of the table", () => {
    const h = (id: string): number => Number(new RegExp(`height="([^"]+)"[^>]*data-entropy="${id}"`).exec(HTML)![1]);
    expect(h("out")).toBeCloseTo(-b.dS_hot * ENTROPY_SCALE, 9);
    expect(h("generated")).toBeCloseTo(b.S_gen * ENTROPY_SCALE, 9);
    for (const v of [-b.dS_hot, b.dS_cold, b.S_gen]) expect(TEXT).toContain(v.toFixed(4));
  });
  it("on temperature against entropy the two areas are the heat, and both blocks end at one temperature", () => {
    const area = (T0: number, dS: number): number => { const N = 2000; let a = 0; for (let i = 0; i < N; i++) a += blockTemperature(BLOCKS.C_kJ_K, T0, (dS * (i + 0.5)) / N) * Math.abs(dS) / N; return a; };
    expect(area(BLOCKS.T_hot_K, b.dS_hot)).toBeCloseTo(b.Q, 5);
    expect(area(BLOCKS.T_cold_K, b.dS_cold)).toBeCloseTo(b.Q, 5);
    expect(blockTemperature(BLOCKS.C_kJ_K, BLOCKS.T_hot_K, b.dS_hot)).toBeCloseTo(b.Tf, 9);
    expect(blockTemperature(BLOCKS.C_kJ_K, BLOCKS.T_cold_K, b.dS_cold)).toBeCloseTo(b.Tf, 9);
  });
  it("the steps of the ledger start at the datum and end at the engine's own total", () => {
    const g: Record<string, number> = {};
    for (const l of repo("tutorials/props/molecular/entropy01_air_ledger/expected").split("\n")) { const c = l.trim().split(/\s+/); if (c[1] === "explainS") g[c[2]!] = Number(c[3]); }
    const lg = rebuildLedger(g)!, { datum, steps } = ledgerSteps(lg);
    expect(steps.map((s) => s.id)).toEqual(["heating", "mixing", "pressure", "model"]);
    expect(steps[0]!.to).toBeCloseTo(WITNESS_Y.N2 * lg.dsCp_N2 + WITNESS_Y.O2 * lg.dsCp_O2, 5);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!.from).toBe(steps[i - 1]!.to);
    expect(datum + steps[3]!.to).toBeCloseTo(lg.S_real, 5);
  });
});
