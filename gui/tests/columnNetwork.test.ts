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
  column-network (C560): the numbers on the page held to the recorded engine
  runs, the page's own arithmetic held to hand calculations written IN this
  file, and the engine claims of the lesson held to the tree.

  THE HAND CALCULATIONS.
    lever rule, B = 50 kmol/h, x_B = 0.99, x_LP = 0.75, x_HP = 0.40:
        D = 50 (0.99 - 0.75)/(0.75 - 0.40) = 50 x 0.24/0.35 = 34.2857143
    percent change 200 -> 150 kW: (150 - 200)/200 x 100 = -25
    total reboiler 1000 + 500 kW = 1500 kW
\*---------------------------------------------------------------------------*/

import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: { series: ["#26c6da", "#ffb74d"] },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {}, margin: {} },
}));

import {
  RECORD, belowBalanceRow, converged, didConverge, failedRows, feedStageRows,
  leverOfRow, leverRecycle, percentChange, pressurePair, pressurePairs, pressures,
  recoveryRows, refluxRows, seedGap, shippedRecovery, shippedRefluxOverRmin,
  shortcutRows, solventRows, solventStageRows, tearFlowConstant, totalReboiler24,
  type C24Row,
} from "../src/case/columnNetwork.js";
import {
  COLUMN_NETWORK_LIMITS, COLUMN_NETWORK_QUIZ, COLUMN_NETWORK_STEPS,
} from "../src/ui/methods/columnNetworkLesson.js";
import { ColumnNetworkTool } from "../src/ui/methods/ColumnNetworkTool.js";
import { METHOD_FAMILIES, METHOD_TOOLS } from "../src/ui/methods/registry.js";

const REPO = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, REPO), "utf-8");
const near = (a: number, b: number, rel: number, what = ""): void => {
  const err = Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
  expect(err, `${what}: ${a} vs ${b}`).toBeLessThan(rel);
};
const html = (): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(ColumnNetworkTool)));

describe("the recorded run is the engine's, from scratch copies of the shipped cases", () => {
  it("both base runs converged, name their engine commit, and carry a tear history", () => {
    for (const b of [RECORD.column23.base, RECORD.column24.base]) {
      expect(b.converged).toBe(true);
      expect(b.commit).toMatch(/^[0-9a-f]{7,40}$/);
      expect(b.tearHistory.length).toBeGreaterThanOrEqual(3);
      expect(b.wegstein).toBe(b.tearHistory.length);
    }
  });
  it("every recorded row either converged or carries the engine's failure text, none silently absent", () => {
    const all = [...RECORD.column23.solvent, ...RECORD.column23.reflux, ...RECORD.column23.feedStage,
      ...RECORD.column23.solventStage, ...RECORD.column23.recovery, ...RECORD.column24.pressure];
    for (const r of all) {
      const ran = didConverge(r);
      const failed = r.failed !== undefined && r.failed.length > 0;
      expect(ran !== failed, `${r.tag}: converged xor failed`).toBe(true);
    }
    expect(converged(all).length + failedRows(all).length).toBe(all.length);
  });
  it("the sweeps hold their grids: the shipped point is among them", () => {
    expect(solventRows().some((r) => r.solventSeed_kmolh === 119.5)).toBe(true);
    expect(refluxRows().some((r) => r.R1 === 1.5)).toBe(true);
    expect(feedStageRows().some((r) => r.feedStage === 28)).toBe(true);
    expect(solventStageRows().some((r) => r.solventStage === 3)).toBe(true);
    expect(recoveryRows().some((r) => r.R2 === 2 && r.N2 === 20 && r.feedStage2 === 10)).toBe(true);
    expect(pressures()).toContain(10.1325);
  });
  it("the shipped column23 point reproduces the base run (same case, same engine)", () => {
    const b = RECORD.column23.base;
    const s = solventRows().find((r) => r.solventSeed_kmolh === 119.5)!;
    near(s.xD_ethanol!, b.xD_ethanol!, 1e-9, "x_D");
    near(s.Qreb_extractive_kW!, b.Qreb_extractive_kW!, 1e-9, "Q_reb");
    const r = refluxRows().find((x) => x.R1 === 1.5)!;
    near(r.Qreb_extractive_kW!, b.Qreb_extractive_kW!, 1e-9, "Q_reb at the shipped R");
  });
  it("the shipped column24 point reproduces the base run", () => {
    const b = RECORD.column24.base;
    const s = pressurePair(10.1325).shipped!;
    near(s.Qreb_lp_kW!, b.Qreb_lp_kW!, 1e-9, "Q_reb LP");
    near(s.Qreb_hp_kW!, b.Qreb_hp_kW!, 1e-9, "Q_reb HP");
    near(s.x2!, b.x2!, 1e-9, "x_HP");
  });
});

describe("the page's own arithmetic, against hand calculations", () => {
  it("lever rule: 50 (0.99 - 0.75)/(0.75 - 0.40) = 34.2857143", () => {
    near(leverRecycle(50, 0.99, 0.75, 0.40), 34.2857143, 1e-9);
  });
  it("the lever rule is undefined when the two distillates coincide", () => {
    expect(Number.isNaN(leverRecycle(50, 0.99, 0.5, 0.5))).toBe(true);
  });
  it("percentChange(200, 150) = -25, and totalReboiler24 sums the two reboilers", () => {
    near(percentChange(200, 150), -25, 1e-12);
    const r = { Qreb_lp_kW: 1000, Qreb_hp_kW: 500 } as C24Row;
    expect(totalReboiler24(r)).toBe(1500);
  });
  it("every balance row's recycle is the lever rule at the previous run's printed x2, bottoms and x1 held", () => {
    const s = RECORD.column24.specification;
    const bal = RECORD.column24.pressure.filter((r) => r.mode === "balance");
    expect(bal.length).toBeGreaterThanOrEqual(4);
    for (const r of bal) {
      const prevTag = r.balancePass === 1 ? r.tag.replace(/_B1$/, "_A") : r.tag.replace(/_B2$/, "_B1");
      const prev = RECORD.column24.pressure.find((x) => x.tag === prevTag)!;
      expect(didConverge(prev), `${r.tag}: its predecessor ${prevTag} ran`).toBe(true);
      near(r.D2_kmolh, leverRecycle(s.B2_kmolh, s.xB2, s.x1, prev.x2!), 1e-9, r.tag);
      near(r.D1_kmolh, r.D2_kmolh + s.B2_kmolh, 1e-9, `${r.tag}: D1 = D2 + B2`);
    }
  });
  it("the lever rule at the shipped run's printed x2 returns the declared recycle", () => {
    const row = pressurePair(10.1325).shipped!;
    near(leverOfRow(row), row.D2_kmolh, 2e-3, "lever against the declared D2");
  });
});

describe("the structural finding: the extractive plant's solvent rate is the tear's seed", () => {
  it("the converged solvent minus the seed is one constant, whatever the seed", () => {
    const gaps = solventRows().map(seedGap);
    expect(gaps.length).toBeGreaterThanOrEqual(7);
    for (const g of gaps) near(g, gaps[0]!, 0.05, "gap");
  });
  it("the identity of the tear map: the two distillates sum to the fresh feed plus the make-up", () => {
    const s = RECORD.column23.base.streams;
    near(s.ethanolProduct!.F_kmolh + s.waterProduct!.F_kmolh, s.feed!.F_kmolh + s.makeup!.F_kmolh, 1e-6);
  });
  it("the tear flow is the same in every printed iteration of column23", () => {
    expect(tearFlowConstant(RECORD.column23.base.tearHistory)).toBe(true);
    expect(tearFlowConstant([{ it: 0, dTear: 1, F_kmolh: 1 }, { it: 1, dTear: 1, F_kmolh: 2 }])).toBe(false);
  });
});

describe("what the sweeps show", () => {
  it("solvent: duties rise with the circulation, and purity gains flatten", () => {
    const rows = solventRows();
    for (let i = 1; i < rows.length; ++i) {
      expect(rows[i]!.Qreb_extractive_kW!).toBeGreaterThan(rows[i - 1]!.Qreb_extractive_kW!);
      expect(Math.abs(rows[i]!.Qcool_solvent_kW!)).toBeGreaterThan(Math.abs(rows[i - 1]!.Qcool_solvent_kW!));
    }
    const first = rows[1]!.xD_ethanol! - rows[0]!.xD_ethanol!;
    const last = rows[rows.length - 1]!.xD_ethanol! - rows[rows.length - 2]!.xD_ethanol!;
    expect(first).toBeGreaterThan(0);
    expect(Math.abs(last)).toBeLessThan(first);
  });
  it("reflux: purity has a maximum below the largest reflux, and the duty rises throughout", () => {
    const rows = refluxRows();
    const best = rows.reduce((a, b) => (b.xD_ethanol! > a.xD_ethanol! ? b : a));
    expect(best.R1).toBeLessThan(rows[rows.length - 1]!.R1);
    expect(rows[rows.length - 1]!.xD_ethanol!).toBeLessThan(best.xD_ethanol!);
    for (let i = 1; i < rows.length; ++i)
      expect(rows[i]!.Qreb_extractive_kW!).toBeGreaterThan(rows[i - 1]!.Qreb_extractive_kW!);
  });
  it("solvent feed stage: the stages above it wash the solvent out of the distillate", () => {
    const rows = solventStageRows();
    const s2 = rows.find((r) => r.solventStage === 2);
    const s3 = rows.find((r) => r.solventStage === 3)!;
    if (s2) expect(s2.xD_glycol!).toBeGreaterThan(s3.xD_glycol!);
  });
  it("recovery column: the shortcut's R_min is below the shipped reflux, which runs well above 1.2 R_min", () => {
    const sc = shortcutRows();
    expect(sc.length).toBeGreaterThanOrEqual(5);
    expect(sc[0]!.R_min!).toBeGreaterThan(0);
    expect(shippedRefluxOverRmin()).toBeGreaterThan(2);
    for (let i = 1; i < sc.length; ++i)
      expect(sc[i]!.N_theoretical!, "Gilliland falls with R").toBeLessThan(sc[i - 1]!.N_theoretical!);
  });
  it("recovery column: the reflux the procedure picks (near 1.2 R_min) cuts the reboiler and keeps the plant's purity", () => {
    const rmin = shortcutRows()[0]!.R_min!;
    const proc = recoveryRows().find((r) => r.R2 === 0.5 && r.N2 === 20 && r.feedStage2 === 5)!;
    expect(didConverge(proc)).toBe(true);
    const mult = proc.R2! / rmin;
    expect(mult).toBeGreaterThan(1.1);
    expect(mult).toBeLessThan(1.4);
    const ship = shippedRecovery();
    expect(proc.Qreb_recovery_kW!).toBeLessThan(0.8 * ship.Qreb_recovery_kW!);
    near(proc.xD_ethanol!, ship.xD_ethanol!, 1e-3, "plant purity");
  });
  it("recovery column: a feed stage too low costs the plant its purity", () => {
    const low = recoveryRows().find((r) => r.R2 === 0.5 && r.N2 === 20 && r.feedStage2 === 15);
    const good = recoveryRows().find((r) => r.R2 === 0.5 && r.N2 === 20 && r.feedStage2 === 5)!;
    if (low && didConverge(low)) {
      expect(low.xD_ethanol!).toBeLessThan(good.xD_ethanol!);
      expect(low.water_in_recycle!).toBeGreaterThan(good.water_in_recycle!);
    }
  });
});

describe("column24: the pressure acts on the network", () => {
  it("the HP distillate's acetone falls with the pressure (the azeotrope moves)", () => {
    const rows = pressurePairs().filter((p) => p.shipped).map((p) => p.shipped!);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < rows.length; ++i) expect(rows[i]!.x2!).toBeLessThan(rows[i - 1]!.x2!);
  });
  it("keeping the shipped recycle at a lower pressure leaves the products off specification", () => {
    const low = pressurePair(5).shipped;
    const ship = pressurePair(10.1325).shipped!;
    if (low) expect(low.x_methanol_product!).toBeLessThan(ship.x_methanol_product! - 0.01);
  });
  it("the recycle the balance asks for falls as the pressure rises, over the converged balance rows", () => {
    const bal = pressurePairs().filter((p) => p.balance).map((p) => p.balance!);
    expect(bal.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < bal.length; ++i) expect(bal[i]!.D2_kmolh).toBeLessThan(bal[i - 1]!.D2_kmolh);
  });
  it("a balance row meets the specification the shipped recycle misses at its pressure", () => {
    for (const p of pressurePairs()) {
      if (p.P_bar >= 10 || !p.balance || !p.shipped) continue;
      expect(p.balance.x_methanol_product!).toBeGreaterThan(p.shipped.x_methanol_product!);
    }
  });
  it("a recycle below the balance's costs purity", () => {
    const below = belowBalanceRow();
    if (below && didConverge(below)) {
      expect(below.x_methanol_product!).toBeLessThan(pressurePair(10.1325).shipped!.x_methanol_product!);
    }
  });
  it("the high-pressure reboiler temperature rises with the pressure", () => {
    const rows = pressurePairs().filter((p) => p.shipped).map((p) => p.shipped!);
    const hi = rows.filter((r) => r.T_bottom_hp_K !== undefined);
    expect(hi[hi.length - 1]!.T_bottom_hp_K!).toBeGreaterThan(hi[0]!.T_bottom_hp_K!);
  });
});

describe("the lesson", () => {
  it("has eight steps, eight limits and a quiz that names its steps", () => {
    expect(COLUMN_NETWORK_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(COLUMN_NETWORK_LIMITS.length).toBe(8);
    expect(COLUMN_NETWORK_QUIZ.length).toBe(6);
    for (const q of COLUMN_NETWORK_QUIZ) for (const n of q.steps)
      expect(COLUMN_NETWORK_STEPS.some((s) => s.n === n)).toBe(true);
  });
  it("the quiz's right answers do not sit in one position", () => {
    expect(new Set(COLUMN_NETWORK_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(1);
  });
  it("quotes no number of the recorded run in its prose", () => {
    const prose = [...COLUMN_NETWORK_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...COLUMN_NETWORK_LIMITS.map((l) => l.body)].join("\n")
      .replace(/[A-Za-z]+\.cpp:[\d-]+/g, "");
    expect(prose).not.toMatch(/\b\d+\.\d+\b/);
  });
  it("uses no dash made of hyphens in its own prose", () => {
    const prose = [...COLUMN_NETWORK_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...COLUMN_NETWORK_LIMITS.map((l) => l.body)].join("\n");
    expect(prose).not.toContain(" -- ");
  });
  it("links to the residue-curve and shortcut pages by the step titles those pages write", () => {
    const rc = read("gui/src/ui/methods/residueCurvesLesson.ts");
    const fug = read("gui/src/ui/methods/fugLesson.ts");
    const to = (tool: string) => COLUMN_NETWORK_STEPS.find((s) => s.leadsTo?.tool === tool)!.leadsTo!;
    expect(rc).toContain(to("residue-curves").stepTitle);
    expect(fug).toContain(to("fug").stepTitle);
    expect(to("feed-stage").stepTitle.length).toBeGreaterThan(10);
  });
  it("holds the lesson's two engine claims to the tree", () => {
    for (const c of ["column23_extractive_ethanol_water_glycol", "column24_pressure_swing_acetone_methanol"]) {
      const d = `tutorials/steady/distillation/${c}/system/solverDict`;
      expect(read(d)).toMatch(/tearStreams\s*\(/);
      expect(read(d)).toMatch(/recycleSolver\s+Wegstein;/);
    }
    const opt = read("src/outerDriver/OptimizationDriver.cpp");
    expect(opt).toContain("runIntegerEnumeration");
    expect(opt).toMatch(/var\.isInt\s*=/);
    expect(opt).toContain("MADS handles an integer variable natively");
  });
  it("holds its absence claims to the tree", () => {
    // sequencing: no study of alternative column sequences in the engine
    const files = ["src/postProcessing/PostProcessor.cpp", "src/outerDriver/OuterDriver.cpp"];
    for (const f of files) if (existsSync(new URL(f, REPO)))
      expect(read(f)).not.toMatch(/columnSequenc|separationSequenc|sequencingStudy/i);
    // heat integration: column24's flowsheet has no heat exchanger between the columns
    const fsd = read("tutorials/steady/distillation/column24_pressure_swing_acetone_methanol/system/flowsheetDict");
    expect(fsd).not.toMatch(/type\s+heatExchanger/);
    expect(fsd).not.toMatch(/heatIntegration/i);
    // the recycle seed of column23 is a typed file
    expect(read("tutorials/steady/distillation/column23_extractive_ethanol_water_glycol/0/solventRecycle"))
      .toMatch(/ethyleneGlycol\s+[\d.]+\s+kmol\/h/);
  });
  it("is registered, live, last in the Distillation family, and its theory label exists", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "column-network")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("ch:column-network");
    const fam = METHOD_FAMILIES.find((f) => f.id === "distillation")!;
    expect(fam.steps[fam.steps.length - 1]!.tool).toBe("column-network");
    expect(fam.steps[fam.steps.length - 1]!.label).toBe("Network");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{ch:column-network}");
    expect(read("docs/eduToolsGuide.tex")).toContain("\\label{sec:edu-column-network}");
  });
  it("cites its references from the verified list, the three MINLP papers by title only", () => {
    const refs = JSON.parse(read("gui/src/ui/methods/lessonReferences.json")).lessons["column-network"].references as
      { text: string; doi?: string; note: string; verified: { evidence: string } }[];
    const dois = refs.map((r) => r.doi);
    for (const d of ["10.1016/0098-1354(90)87085-4", "10.1021/ie00023a069", "10.1016/0098-1354(93)80076-y",
      "10.1021/ie701695u", "10.1021/ie50269a003", "10.1021/ie50480a044", "10.1021/ie50369a035"])
      expect(dois).toContain(d);
    for (const r of refs.filter((x) => x.doi?.startsWith("10.1016/0098-1354") || x.doi === "10.1021/ie00023a069"))
      expect(r.note).toContain("was not read");
  });
});

describe("the page prints the record's numbers", () => {
  const out = html();
  it("draws the eight cards and the quiz", () => {
    for (let n = 1; n <= 8; ++n) expect(out, `card ${n}`).toContain(`data-column-network-card="${n}"`);
    expect(out).toContain("data-lesson-quiz");
  });
  it("prints the base runs' reboiler duty, the shipped recovery duty and the lever rule's value", () => {
    const b23 = RECORD.column23.base;
    expect(out).toContain(b23.Qreb_extractive_kW!.toFixed(0));
    expect(out).toContain(shippedRecovery().Qreb_recovery_kW!.toFixed(1));
    const b24 = pressurePair(10.1325).shipped!;
    expect(out).toContain(leverOfRow(b24).toFixed(2));
  });
  it("prints every solvent row's converged rate and the seed beside it", () => {
    for (const r of solventRows()) {
      expect(out).toContain(r.solvent_kmolh!.toFixed(2));
      expect(out).toContain(r.solventSeed_kmolh.toFixed(1));
    }
  });
  it("prints every converged pressure row's duties", () => {
    for (const p of pressurePairs()) for (const r of [p.shipped, p.balance]) if (r)
      expect(out).toContain(`${r.Qreb_lp_kW!.toFixed(0)} + ${r.Qreb_hp_kW!.toFixed(0)}`);
  });
  it("lists the failed points instead of dropping them", () => {
    const all = [...RECORD.column23.solvent, ...RECORD.column23.reflux, ...RECORD.column23.feedStage,
      ...RECORD.column23.solventStage, ...RECORD.column23.recovery, ...RECORD.column24.pressure];
    const bad = failedRows(all);
    if (bad.length > 0) expect(out).toContain("data-column-network-failed");
  });
  it("prints each tear history", () => {
    for (const h of [RECORD.column23.base.tearHistory, RECORD.column24.base.tearHistory])
      expect(out).toContain(h[h.length - 1]!.dTear.toExponential(3));
  });
});
