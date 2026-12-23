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
  Exergy (tool `what-is-exergy`) -- the handbook chapter (C535).  These pins
  hold: the handbook form (the engine's table first, sections titled by their
  quantity, six worked examples, problems last, no lead and no coaching); the
  page's arithmetic (the re-addition of the engine's two published terms, the
  Carnot factor, R T0 ln(P/P0), T0 s_gen, the second-law efficiency); the
  witness bundled with both rows and moved by the two controls without
  touching the dead-state row; the recorded compressor numbers against the
  case's golden; and every statement the chapter makes about the engine,
  read in the engine's own source.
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
  COLD_STATE, COMPRESSOR_LEDGER, DEAD_P0_PA, DEAD_T0_K, EXERGY_META,
  EXERGY_REPORT_ITEMS, EXERGY_WITNESS, ISOTHERMAL_STATE, MACHINE, R_GAS,
  RESERVOIRS, STATE_DEFAULT, STATE_RANGE, WHAT_IS_EXERGY_LIMITS,
  WHAT_IS_EXERGY_QUIZ, WHAT_IS_EXERGY_STEPS, WhatIsExergyTool, compressorSplit, exergyBlocks,
  heatExergy, isothermalIdealGasExergy, lostWork, rebuildExergy,
  secondLawEfficiency, stateOverrides,
} from "../src/ui/methods/WhatIsExergyTool.js";
import { HEAT_SCALE, POWER_SCALE } from "../src/ui/methods/WhatIsExergyFigures.js";
import { texParses } from "../src/ui/methods/lessonTex.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const repo = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const SRC = readFileSync(
  new URL("../src/ui/methods/WhatIsExergyTool.tsx", import.meta.url),
  "utf-8");
const prose = (src: string): string => src.replace(/\s+/g, " ");
/** The code, without the header comment (which records what was removed). */
const CODE = SRC.slice(SRC.indexOf("import { useMemo"));
const HTML = renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(WhatIsExergyTool)));
const TEXT = HTML.replace(/<style[^>]*>.*?<\/style>/gs, " ").replace(/<annotation[^>]*>.*?<\/annotation>/gs, " ")
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("the registry entry", () => {
  it("is live, notes-kind, and opens the Theory Guide section on exergy", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "what-is-exergy");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.kind).toBe("notes");
    expect(e!.status).toBe("live");
    expect(e!.theory).toBe("sec:exergy");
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
      "Physical exergy of a stream", "Dead state", "Exergy of heat",
      "Exergy destruction", "Second-law efficiency",
      "Chemical, kinetic and potential exergy", "Problems", "Limits and sources",
    ]);
    expect(WHAT_IS_EXERGY_STEPS.map((s) => s.title)).toEqual(titles.slice(0, 6));
    const blocks = exergyBlocks({ table: null, stream: null, dead: null, heat: null,
      destruction: null, efficiency: null, other: null });
    expect(blocks.map((b) => b.title)).toEqual(titles.slice(0, 6));
  });

  it("the engine's table and its controls stand before the first paragraph of text", () => {
    const iTable = HTML.indexOf("data-exergy-table");
    const iDef = HTML.indexOf("Definition.");
    const iEx1 = HTML.indexOf('data-example="1"');
    expect(iTable).toBeGreaterThan(0);
    expect(iTable).toBeLessThan(iDef);
    expect(iDef).toBeLessThan(iEx1);
    expect(HTML.indexOf("data-opening-number")).toBeLessThan(iTable);
    expect(HTML).toContain('aria-label="stream temperature, K"');
    expect(HTML).toContain('aria-label="stream pressure, bar"');
  });

  it("six worked examples, each headed Example N, in order", () => {
    const ns = [...HTML.matchAll(/data-example="(\d)"/g)].map((m) => Number(m[1]));
    expect(ns).toEqual([1, 2, 3, 4, 5, 6]);
    const heads = [...HTML.matchAll(/<h5[^>]*>(Example \d\. [^<]*)<\/h5>/g)].map((m) => m[1]);
    expect(heads).toHaveLength(6);
  });

  it("the tone is a handbook's: no second person, no prediction, no coaching", () => {
    for (const w of [/\byou\b/i, /\byour\b/i, /\bprediction/i, /by the end of/i, /misconception/i,
      /before reading on/i, /under your finger/i])
      expect(TEXT, String(w)).not.toMatch(w);
    for (const q of WHAT_IS_EXERGY_QUIZ)
      expect(`${q.q} ${q.options.join(" ")} ${q.feedback} ${q.hint ?? ""}`, q.id)
        .not.toMatch(/\byou\b|\byour\b|\bStep \d/i);
  });

  it("the problems keep their ids, and each points back to a section", () => {
    expect(WHAT_IS_EXERGY_QUIZ.map((q) => q.id)).toEqual([
      "same-heat", "declared-environment", "compressed-gas", "destroyed",
      "second-law-efficiency"]);
    const ns = new Set(WHAT_IS_EXERGY_STEPS.map((s) => s.n));
    for (const q of WHAT_IS_EXERGY_QUIZ) {
      expect(q.hint, q.id).toBeTruthy();
      expect(ns.has(q.hintStep!), q.id).toBe(true);
    }
  });

  it("the chapter keys of the headings (the aliases the old keys point to)", () => {
    expect(WHAT_IS_EXERGY_STEPS.map((s) => chapterSlug(s.title))).toEqual([
      "physical-exergy-of-a-stream", "dead-state", "exergy-of-heat",
      "exergy-destruction", "second-law-efficiency",
      "chemical-kinetic-and-potential-exergy"]);
    expect(chapterSlug("Problems")).toBe("problems");
  });

  it("the limits are plain statements", () => {
    expect(WHAT_IS_EXERGY_LIMITS.length).toBeGreaterThanOrEqual(4);
    for (const l of WHAT_IS_EXERGY_LIMITS) {
      expect(l.title.endsWith("?"), l.id).toBe(false);
      expect(l.body.length, l.id).toBeGreaterThan(60);
    }
  });
});

describe("the witness reaches the browser", () => {
  const props = (): string =>
    tutorialByName(EXERGY_WITNESS)!.files.rawFiles!["system/propsDict"]!;

  it("is bundled with BOTH rows: the state and the structural zero", () => {
    const t = tutorialByName(EXERGY_WITNESS);
    expect(t, `${EXERGY_WITNESS} is not bundled — the page would show an `
      + "empty table").toBeTruthy();
    expect(props()).toContain("name        b_state;");
    expect(props()).toContain("name        b_dead;");
    expect(props()).toContain("deadState");
  });

  it("the page's mirrored dead state and default state match the case dict", () => {
    expect(props()).toContain(`T0 ${DEAD_T0_K} K`);
    expect(props()).toContain(`P0 ${DEAD_P0_PA / 1e5} bar`);
    expect(props()).toMatch(new RegExp(`T\\s+${STATE_DEFAULT.T_K} K;`));
    expect(props()).toMatch(new RegExp(`P\\s+${STATE_DEFAULT.P_bar} bar;`));
  });

  it("the two controls move the first row's state and nothing else", () => {
    let text = props();
    for (const o of stateOverrides(COLD_STATE.T_K, 0.5)) text = applyDictOverride(text, o);
    const iDead = text.indexOf("name        b_dead;");
    const first = text.slice(0, iDead), second = text.slice(iDead);
    expect(first).toMatch(/T\s+250 K;/);
    expect(first).toMatch(/P\s+0\.5 bar;/);
    //  the dead-state row and both declared dead states are as the case wrote them
    expect(second).toBe(props().slice(props().indexOf("name        b_dead;")));
    expect(text.match(/deadState {3}\{ T0 298\.15 K; {2}P0 1 bar; \}/g)).toHaveLength(2);
  });

  it("the sliders' coded ranges are the declared ones, inside the Cp records' window", () => {
    expect(CODE).toContain(`<Slider min={${STATE_RANGE.T_K[0]}} max={${STATE_RANGE.T_K[1]}} step={5} value={tDraft}`);
    expect(CODE).toContain(`<Slider min={${STATE_RANGE.P_bar[0]}} max={${STATE_RANGE.P_bar[1]}} step={0.5} value={pDraft}`);
    for (const c of ["N2", "O2"]) {
      const dat = repo(`data/standards/components/${c}.dat`);
      expect(dat, c).toMatch(/Trange\s+\(250\s+1500\);/);
    }
    expect(STATE_RANGE.T_K[0]).toBeGreaterThanOrEqual(250);
    expect(STATE_RANGE.T_K[1]).toBeLessThanOrEqual(1500);
    for (const s of [STATE_DEFAULT, ISOTHERMAL_STATE, COLD_STATE]) {
      expect(s.T_K).toBeGreaterThanOrEqual(STATE_RANGE.T_K[0]);
      expect(s.T_K).toBeLessThanOrEqual(STATE_RANGE.T_K[1]);
      expect(s.P_bar).toBeGreaterThanOrEqual(STATE_RANGE.P_bar[0]);
      expect(s.P_bar).toBeLessThanOrEqual(STATE_RANGE.P_bar[1]);
    }
  });
});

describe("the arithmetic", () => {
  it("rebuilds b from the witness golden's own terms", () => {
    //  The values the case's `expected` pins: dh − T0ds must land on b_physical.
    const lg = rebuildExergy({
      dh: 2987.32, T0ds: 850.601, b_physical: 2136.71,
    })!;
    expect(lg).toBeTruthy();
    expect(lg.rebuilt).toBeCloseTo(lg.b, 1);
    expect(lg.gap).toBeLessThan(5e-2);
  });

  it("returns null rather than a partial ledger", () => {
    expect(rebuildExergy({ dh: 1, T0ds: 0 })).toBeNull();
    expect(rebuildExergy(undefined)).toBeNull();
  });

  it("the Carnot factor: Example 4's numbers, zero at T0, negative below it", () => {
    const { Q_kJ, T0_K, T_hot_K, T_warm_K } = RESERVOIRS;
    expect(heatExergy(Q_kJ, T_hot_K, T0_K)).toBeCloseTo(50, 12);
    expect(heatExergy(Q_kJ, T_warm_K, T0_K)).toBeCloseTo(100 / 7, 12);
    expect(heatExergy(Q_kJ, T0_K, T0_K)).toBe(0);
    expect(heatExergy(Q_kJ, 250, T0_K)).toBeCloseTo(-20, 12);
    expect(TEXT).toContain("heat from a reservoir at constant temperature");
    expect(TEXT).toContain("not the exergy of a stream");
    expect(TEXT).toContain("Carnot factor");
  });

  it("the isothermal ideal gas: b = R T0 ln(P/P0)", () => {
    expect(isothermalIdealGasExergy(298.15, 2e5, 1e5))
      .toBeCloseTo(R_GAS * 298.15 * Math.log(2), 9);
    expect(isothermalIdealGasExergy(298.15, 1e5, 1e5)).toBe(0);
    expect(repo("src/core/Constants.H")).toContain(String(R_GAS));
  });

  it("Gouy-Stodola is one exact product; the efficiency one quotient", () => {
    expect(lostWork(298.15, 1.0)).toBeCloseTo(298.15, 9);
    expect(lostWork(330, 2.5)).toBeCloseTo(825, 9);
    expect(secondLawEfficiency(1, 4)).toBeCloseTo(0.75, 12);
  });
});

describe("the recorded compressor run (Examples 5 and 6)", () => {
  const C = COMPRESSOR_LEDGER;
  const golden = repo("tutorials/steady/rotating/compressor01_air/expected");
  const row = (key: string): number =>
    Number(new RegExp(`^kpi\\s+compressor01\\s+${key}\\s+(\\S+)`, "m").exec(golden)![1]);

  it("carries its case and the engine commit", () => {
    expect(C.case).toBe("compressor01_air");
    expect(C.case).toBe(MACHINE.case_);
    expect(C.engineCommit).toMatch(/^[0-9a-f]{7,40}$/);
  });

  it("the declared numbers are the case's golden rows", () => {
    expect(MACHINE.dS_gen).toBe(row("dS_gen"));
    expect(C.W_kW).toBe(row("W_shaft_kW"));
    expect(C.eta_isentropic).toBe(row("eta_isen"));
    expect(C.feed_mol_s).toBeCloseTo(row("F") * 1000, 12);   // golden F is kmol/s
    expect(row("T_in")).toBe(C.T0_K);                       // the feed is at T0 ...
    expect(row("P_in")).toBe(DEAD_P0_PA);                   // ... and at 1 bar
  });

  it("the recorded ledger row agrees with the page's arithmetic on the golden dS_gen", () => {
    const destroyed_kW = lostWork(C.T0_K, MACHINE.dS_gen) * C.feed_mol_s / 1000;
    expect(destroyed_kW).toBeCloseTo(C.Ex_destroyed_kW, 5);
    expect(secondLawEfficiency(destroyed_kW, C.W_kW)).toBeCloseTo(C.efficiency, 4);
    //  the row closes: what the stream gained is the work less what was destroyed
    expect(C.Ex_out_kW - C.Ex_in_kW).toBeCloseTo(C.W_kW - C.Ex_destroyed_kW, 4);
    expect(C.efficiency).toBeGreaterThan(C.eta_isentropic);
  });
});

describe("the chapter's statements about the engine, read in the engine", () => {
  const op = repo("src/propertyOps/Exergy.cpp");
  const ledger = repo("src/reporting/SecondLawLedger.cpp");

  it("the property operation: four calls, two differences, the two refusals", () => {
    expect(op).toContain("thermo.H_real(T,  P_Pa, z)");
    expect(op).toContain("thermo.S_real(T0, P0,   z)");
    expect(op).toContain("const scalar T0ds = T0 * (s - s0);");
    expect(op).toContain("const scalar b    = dh - T0ds;");
    expect(op).toContain('if (!dict->found("deadState"))');
    expect(op).toContain("CHEMICAL exergy");
    expect(op).toContain("Szargut");
    expect(op).not.toMatch(/flash/i);                 // "no phase-equilibrium calculation of its own"
    for (const k of ["dh", "T0ds", "b_physical"]) expect(op).toContain(`diag_["${k}"]`);
    expect(repo("src/thermo/ThermoPackage.H"))
      .toContain("H_real(T, P, y) = H_ig(T, y)        + eos.H_residual(T, P, y)");
  });

  it("the machines' dS_gen is the stream's entropy rise", () => {
    for (const f of ["Compressor.cpp", "Turbine.cpp"]) {
      const s = repo(`src/unitOperations/rotating/${f}`);
      expect(s, f).toContain("const scalar dS_gen     = s_out_real - s_in;");
      expect(s, f).toMatch(/kpis_\["dS_gen"\]\s+= dS_gen;/);
    }
    expect(CODE).toContain("Compressor.cpp, Turbine.cpp · dS_gen KPI");
    expect(TEXT.toLowerCase()).toContain("adiabatic");
    expect(TEXT).toContain("fixed entropy generation");
  });

  it("the ledger: stream term, heat term, destruction, the efficiency rule, T0's default", () => {
    expect(ledger).toContain("r.Hin - T0 * r.Sin");
    expect(ledger).toContain("const scalar exQ  = r.Q - T0 * r.SQ;");
    expect(ledger).toContain("const scalar dest = T0 * r.Sgen;");
    expect(ledger).toContain("const scalar fuel = std::max(r.W, 0.0) + std::max(exQ, 0.0);");
    expect(ledger).toContain("if (fuel > 0.0)                    eta = 1.0 - dest / fuel;");
    expect(ledger).toContain("else if (r.W < 0.0 && dest >= 0.0) eta = -r.W / (-r.W + dest);");
    expect(ledger).toContain("if (eta >= 0.0 && eta <= 1.0)");
    expect(ledger).toContain("exergyBalance_byUnit.csv");
    expect(ledger).toContain("exergyBalance.meta");
    expect(ledger).toContain("severity,ALARM");
    expect(repo("src/reporting/EnergyBalanceReport.cpp"))
      .toContain('dict->lookupScalarOrDefault("T0", 298.15)');
    //  and the chapter says each of them
    expect(TEXT).toContain("298.15 K unless the energy-balance report declares T0");
    expect(TEXT).toContain("lower bound");
    expect(TEXT).toContain("on the elements datum");
    expect(TEXT).toContain("exergy gained by the cold stream over exergy given up by the hot one, is not printed");
    //  the sentence the ledger made false is gone
    expect(SRC).not.toContain("no audited flowsheet-wide exergy balance");
  });
});

describe("claims kept from the 2026-08-31 and 2026-09-28 reviews", () => {
  it("the zero is the RESTRICTED dead state's", () => {
    expect(TEXT).toContain("restricted dead state");
    expect(TEXT).toContain("composition held fixed");
    expect(SRC).not.toContain("indistinguishable from the environment");
    expect(TEXT).toContain("maximum useful work");
    expect(TEXT).toContain("algebraic identity");
    expect(TEXT).toContain("a wrong formula also returns zero");
    expect(prose(CODE)).toContain("an arithmetic consistency check, not a validation");
  });

  it("the entropy term is signed and shown at the engine's own sign", () => {
    expect(SRC).not.toContain("-lg.T0ds");
    expect(TEXT).toContain("sign the engine publishes");
    expect(TEXT).toContain("It is not always a loss.");
    expect(SRC).not.toContain("heat that must be dumped at T0");
  });

  it("a flow exergy can be negative below P0, and the chapter says so", () => {
    expect(TEXT).toContain("the flow exergy of a stream is negative where");
  });

  it("datum-independent is NOT model-independent", () => {
    expect(TEXT).toContain("datum-independent, not model-independent");
    expect(TEXT).toContain("all drop out");
    expect(TEXT).toContain("ideal-mixing line");
    expect(TEXT).not.toContain("compared across thermodynamic models");
  });

  it("chemical exergy is reported as the ENGINE's refusal, not taught as a formula", () => {
    expect(prose(CODE)).toMatch(/Chemical exergy is refused by name/);
    expect(TEXT).toContain("Szargut");
    expect(SRC).not.toContain("b_ch");
    expect(TEXT).toContain("kinetic");
    expect(TEXT).toContain("potential");
  });

  it("every engine surface carries a citation into the engine or the witness", () => {
    expect(EXERGY_META).toHaveLength(5);
    for (const m of EXERGY_META) {
      expect(m.cite, `${m.line} lost its citation`).toMatch(/src\/|tutorials\//);
      expect(m.what.length).toBeGreaterThan(10);
      expect(m.what.endsWith("?")).toBe(false);
    }
  });

  it("a reported exergy states five things", () => {
    expect(EXERGY_REPORT_ITEMS).toHaveLength(5);
    const all = EXERGY_REPORT_ITEMS.join(" ").toLowerCase();
    for (const k of ["dead state", "chemical", "destroyed", "datum", "zero"])
      expect(all, `the list lost "${k}"`).toContain(k);
    for (const s of EXERGY_REPORT_ITEMS) expect(s).not.toContain("?");
  });

  it("no 'distance' metaphor, no pseudo-monetary unit, no 'price'", () => {
    expect(CODE.match(/distance/gi) ?? []).toHaveLength(0);
    expect(SRC).not.toContain("money-units");
    expect(TEXT).not.toMatch(/\bprice/i);
    expect(SRC).not.toContain("what one unit of dS_gen costs");
  });

  it("sets every variable and equation as mathematics, and every one parses", () => {
    const jsx = [...SRC.matchAll(/(?:<M t|src)="([^"]+)"/g)].map((m) => m[1]!);
    expect(jsx.length).toBeGreaterThan(40);
    const data: string[] = [];
    for (const s of [...EXERGY_META.map((m) => m.note), ...EXERGY_REPORT_ITEMS]) {
      const parts = s.split("$");
      expect(parts.length % 2, `unbalanced $ in: ${s}`).toBe(1);
      for (let i = 1; i < parts.length; i += 2) data.push(parts[i]!);
    }
    expect(data.length).toBeGreaterThan(4);
    for (const tex of [...jsx, ...data, ...EXERGY_META.map((m) => m.line)]) {
      expect(texParses(tex), `does not parse: ${tex}`).toBe(true);
    }
    expect(HTML).not.toContain("katex-error");
  });
});

describe("the figures (C1030)", () => {
  const { Q_kJ, T0_K, T_hot_K, T_warm_K } = RESERVOIRS;
  const bands = (h: string, id: string): number[] => [...h.matchAll(new RegExp(`data-band="${id}" data-width="([^"]+)"`, "g"))].map((m) => Number(m[1]));
  const fig = (id: string): string => { const i = HTML.indexOf(`data-figure="${id}"`); expect(i, id).toBeGreaterThan(0); const n = HTML.indexOf('data-figure="', i + 13); return HTML.slice(i, n < 0 ? undefined : n); };
  it("the two engines split the same heat as the example does, to scale", () => {
    const h = fig("two-reservoirs"), w = [T_hot_K, T_warm_K].map((T) => heatExergy(Q_kJ, T, T0_K));
    bands(h, "heat").forEach((v) => expect(v).toBeCloseTo(Q_kJ * HEAT_SCALE, 9));
    bands(h, "work").forEach((v, i) => expect(v).toBeCloseTo(w[i]! * HEAT_SCALE, 9));
    bands(h, "rest").forEach((v, i) => expect(v).toBeCloseTo((Q_kJ - w[i]!) * HEAT_SCALE, 9));
    for (const v of w) expect(h).toContain(`work ${v.toFixed(1)} kJ`);
  });
  it("the areas of the rectangle are in the ratio of the exergy and the rest", () => {
    const h = fig("heat-as-area"), H = (id: string): number => Number(new RegExp(`height="([^"]+)"[^>]*data-area="${id}"`).exec(h)![1]);
    expect(H("exergy") / (H("exergy") + H("rest"))).toBeCloseTo(heatExergy(1, T_hot_K, T0_K), 9);
  });
  it("the compressor's exergy account adds to the shaft power and agrees with the recorded row", () => {
    const s = compressorSplit(), C = COMPRESSOR_LEDGER, h = fig("energy-and-exergy");
    expect(s.isentropic + s.heatKept + s.destroyed).toBeCloseTo(C.W_kW, 12);
    expect(s.destroyed).toBeCloseTo(C.Ex_destroyed_kW, 4);
    expect(s.kept).toBeCloseTo(C.Ex_out_kW - C.Ex_in_kW, 4);
    expect(bands(h, "work")).toEqual([C.W_kW * POWER_SCALE, C.W_kW * POWER_SCALE]);
    expect(bands(h, "enthalpy")).toEqual([C.W_kW * POWER_SCALE]);
    expect(bands(h, "destroyed")[0]).toBeCloseTo(s.destroyed * POWER_SCALE, 12);
  });
});
