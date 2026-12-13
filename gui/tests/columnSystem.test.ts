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
  columnSystem -- the chapter "The column as a system", the first chapter of
  the Distillation family (tool id `column-system`; BACKLOG C674).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: seven sections in a handbook's order, opening on
        the physical system and its balance (a version that opened on the
        equilibrium curve or a chart is the defect found 2026-12-12);
    (b) the engine reading, on a RECORDED RUN of the witness (the fixture is
        the choupoSolve result of the case, 2026-12-13) held to the case's
        own golden rows: the balances the page claims close on the engine's
        numbers (mass, each component, the energy balance, (R+1)D against
        the overhead stream, V_N + B against the sump stream);
    (c) the table of variants: every chapter it names is a live tool of the
        Distillation family, and a variant no chapter treats says so;
    (d) the five problems: solutions close by the balances they use, the
        page draws them open, the solution folded apart, no multiple choice;
    (e) the figure: every symbol of the boundary drawn, the numbers on it
        those of the run and equal to the table's (one quantity, one value);
    (f) the wiring: registry entry, first chapter of the family, theory label
        present in the Theory Guide, references drawn.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_FAMILIES, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import {
  ColumnSystemTool, SYSTEM_THEORY_LABEL, problemSolutions, systemBlocks,
} from "../src/ui/methods/ColumnSystemTool.js";
import {
  COLUMN_VARIANTS, SYSTEM_OPENING, SYSTEM_PROBLEM, SYSTEM_PROBLEMS, SYSTEM_STEPS,
} from "../src/ui/methods/columnSystemLesson.js";
import {
  SYSTEM_WITNESS, solveCondenser, solveLines, solveProducts, solveReboiler, solveSpecification, systemFacts,
} from "../src/ui/methods/columnSystemFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const CASE = `tutorials/${SYSTEM_WITNESS}`;
const UNIT = "column36";

/** The golden rows of the witness: "kind name key" -> value. */
const GOLDEN = new Map<string, number>();
for (const l of read(`${CASE}/expected`).split("\n")) {
  const m = /^(\w+)\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
  if (m) GOLDEN.set(`${m[1]} ${m[2]} ${m[3]}`, Number(m[4]));
}
const gold = (k: string): number => {
  const v = GOLDEN.get(k);
  if (v === undefined) throw new Error(`no golden row ${k}`);
  return v;
};

function recorded(): RunResult {
  const fx = JSON.parse(readFileSync(join(HERE, "fixtures", "c674_column36_system.json"), "utf-8"));
  return {
    status: "done", log: "", convergence: [], kpis: { [UNIT]: fx.kpis },
    profiles: [{ unit: UNIT, xAxis: fx.profile.xAxis, columns: fx.profile.columns, markers: fx.profile.markers }],
    columnParts: { [UNIT]: fx.columnParts },
    streams: Object.entries(fx.streams).map(([name, s]) => ({ name, role: name === "feed" ? "feed" : "product", ...(s as object) })),
  } as unknown as RunResult;
}
const RUN = recorded();

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string =>
  wrap(createElement(ColumnSystemTool as FC<{ result?: RunResult | null }>, { result: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const g4 = (v: number): string => String(Number(v.toPrecision(4)));

const SECTIONS = [
  "Products and the overall balances",
  "Reflux and the condenser",
  "Boil-up and the reboiler",
  "Energy balance of the column",
  "Balance on a section: the operating line",
  "Degrees of freedom and the specifications",
  "Variants of the column and the chapters that treat them",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections in a handbook's order, the system before any stage", () => {
    expect(SYSTEM_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(SYSTEM_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = systemBlocks({ figure: null, overall: null, condenser: null, reboiler: null, energy: null, traffic: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the physical system and its balance, not on a chart or a method", () => {
    expect(SYSTEM_OPENING.startsWith("A distillation column is a vertical vessel")).toBe(true);
    expect(SYSTEM_OPENING).toContain("Drawn round the whole of it");
    expect(SYSTEM_OPENING).toContain("whatever lies within");
    expect(SYSTEM_OPENING).not.toMatch(/equilibrium curve|McCabe|chart/);
    expect(SYSTEM_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("the first formula is the overall balance, the second the reflux and condenser", () => {
    expect(SYSTEM_STEPS[0]!.formula).toContain("F = D + B");
    expect(SYSTEM_STEPS[1]!.formula).toContain("V_1 = (R + 1)\\,D");
  });
});

describe("(b) the engine reading, on the recorded run of the witness", () => {
  const f = systemFacts(RUN)!;
  it("reads the golden numbers of the case", () => {
    expect(f).not.toBeNull();
    expect(f.D).toBeCloseTo(gold("stream distillate F") * 3600, 6);
    expect(f.F).toBeCloseTo(gold("stream feed F") * 3600, 6);
    expect(f.vapour.engine).toBeCloseTo(gold("stream overhead F") * 3600, 6);
    expect(f.reflux.engine).toBeCloseTo(gold("stream reflux F") * 3600, 6);
    expect(f.sump.engine).toBeCloseTo(gold("stream sumpLiquid F") * 3600, 6);
    expect(f.Q_R).toBeCloseTo(gold(`kpi ${UNIT} Q_reboiler_kW`), 6);
    expect(f.Q_C).toBeCloseTo(gold(`kpi ${UNIT} Q_condenser_kW`), 6);
  });
  it("mass and every component balance close", () => {
    expect(Math.abs(f.massResidual)).toBeLessThan(1e-9 * f.F);
    for (const c of f.components) expect(Math.abs(c.residual), c.component).toBeLessThan(1e-9 * f.F);
    expect(f.recovery).toBeGreaterThan(0.9);
  });
  it("(R + 1) D and R D equal the overhead and reflux streams, V_N + B the sump", () => {
    expect(f.vapour.page!).toBeCloseTo(f.vapour.engine!, 9);
    expect(f.reflux.page!).toBeCloseTo(f.reflux.engine!, 9);
    expect(f.sump.page!).toBeCloseTo(f.sump.engine!, 9);
    expect(f.boilupRatio.page!).toBeCloseTo(f.boilupRatio.engine!, 9);
  });
  it("the energy balance closes on the engine's enthalpy flows and duties", () => {
    expect(f.H_F).not.toBeNull();
    expect(Math.abs(f.energyResidual!)).toBeLessThan(1e-6 * Math.abs(f.Q_R));
    //  the heat removed is the engine's negative number, sign said once
    expect(f.Q_C).toBeLessThan(0);
    expect(f.Q_R + f.Q_C).toBeCloseTo(f.H_D! + f.H_B! - f.H_F!, 6);
  });
  it("derives the stage flows of the page from the balances, with L_1 = R D and V_N the engine's boil-up", () => {
    expect(f.trafficOrigin).toBe("page");
    const t = f.traffic!;
    expect(t[0]!.V!).toBeCloseTo(f.vapour.engine!, 6);
    expect(t[f.col.N - 1]!.L!).toBeCloseTo(f.B, 9);
    expect(t[f.col.N - 2]!.V!).toBeGreaterThan(0);
    //  the page's V on the stage above the reboiler's cut equals the engine's boil-up
    expect(t[f.col.N - 1]!.V ?? f.boilup).toBeCloseTo(f.boilup, 3);
  });
  it("a run that has not arrived gives no facts", () => {
    expect(systemFacts(null)).toBeNull();
  });
});

describe("(c) the table of variants", () => {
  it("every chapter named is a live tool of the Distillation family; the others say so", () => {
    const fam = METHOD_FAMILIES.find((x) => x.id === "distillation")!.steps.map((s) => s.tool as string);
    for (const v of COLUMN_VARIANTS) {
      if (v.chapters.length === 0) expect(v.where.length, v.id).toBeGreaterThan(20);
      for (const c of v.chapters) {
        expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
        expect(fam, c).toContain(c);
      }
    }
    expect(new Set(COLUMN_VARIANTS.map((v) => v.id)).size).toBe(COLUMN_VARIANTS.length);
    expect(COLUMN_VARIANTS.map((v) => v.id)).toEqual(
      expect.arrayContaining(["packed", "batch", "reactive", "azeotropic", "vacuum", "multi"]));
  });
});

describe("(d) the problems", () => {
  const P = SYSTEM_PROBLEM;
  it("1: the products close the total and the component balance", () => {
    const a = solveProducts();
    expect(a.D + a.B).toBeCloseTo(P.F, 12);
    expect(a.lightD + a.lightB).toBeCloseTo(P.F * P.z, 12);
    expect(a.D).toBeCloseTo(200 * 0.35 / 0.9, 12);
    expect(a.wrongD).toBeGreaterThan(a.D);
  });
  it("2: the condenser duty is V_1 times the latent heat, not D times it", () => {
    const c = solveCondenser();
    expect(c.V1).toBeCloseTo(c.L0 + solveProducts().D, 12);
    expect(c.Qc).toBeCloseTo(c.V1 * 31.0 / 3.6, 9);
    expect(c.wrong).toBeLessThan(c.Qc / 3);
  });
  it("3: a vapour feed lowers the reboiler by F lambda and leaves the condenser", () => {
    const r = solveReboiler();
    expect(r.QRliquid).toBeCloseTo(r.Qc, 9);
    expect(r.QRliquid - r.QRvapour).toBeCloseTo(P.F * P.lambda / 3.6, 9);
    expect(r.QRvapour).toBeGreaterThan(0);
  });
  it("4: D, xD and xB over-specify the column; each pair fixes the third", () => {
    const s = solveSpecification();
    expect(Math.abs(s.residual)).toBeGreaterThan(1);
    expect(s.fromDxD.xB).toBeCloseTo(0.04, 12);
    expect(s.fromDxB.xD).toBeCloseTo(0.9, 12);
    expect(s.fromXdXb.D * P.spec.xD + s.fromXdXb.B * P.spec.xB).toBeCloseTo(P.spec.F * P.spec.z, 9);
  });
  it("5: the two operating lines meet at the feed composition for a saturated liquid", () => {
    const l = solveLines();
    expect(l.meetAbove).toBeCloseTo(l.meetBelow, 12);
    expect(l.slopeAbove).toBeCloseTo(P.R / (P.R + 1), 12);
    expect(l.yAbove).toBeCloseTo(0.8375, 12);
    expect(l.slopeBelow).toBeGreaterThan(1);
  });
  it("are drawn open, the solution apart and folded, with where it goes wrong, no multiple choice", () => {
    const raw = draw(RUN);
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(SYSTEM_PROBLEMS.length);
    expect(SYSTEM_PROBLEMS.length).toBeGreaterThanOrEqual(3);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(SYSTEM_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(text(raw)).toContain("Where it goes wrong.");
    const sol = problemSolutions();
    for (const p of SYSTEM_PROBLEMS) {
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
      expect(p.statement).not.toContain(sol[p.n]!.lines[sol[p.n]!.lines.length - 1]!);
    }
    expect(sol[1]!.lines.join(" ")).toContain("77.8 kmol/h");
  });
});

describe("(e) the page and its figure", () => {
  const f = systemFacts(RUN)!;
  const raw = draw(RUN);
  const h = text(raw);
  it("draws the boundary, the three streams and the two duties, with the engine's numbers", () => {
    for (const w of ["boundary of the system", "Feed", "Distillate", "Bottoms", "Condenser", "Reboiler", "out", "in"])
      expect(h).toContain(w);
    expect(h).toContain(`F = ${g4(f.F)} kmol/h`);
    expect(h).toContain(`${g4(-f.Q_C)} kW`);
    expect(h).toContain(`${g4(f.Q_R)} kW`);
  });
  it("one quantity, one value: the figure, the opening and the tables show the same F, D and B", () => {
    for (const v of [f.F, f.D, f.B]) expect(h.split(g4(v)).length - 1, String(v)).toBeGreaterThanOrEqual(3);
    expect(h).toContain(`${g4(-f.Q_C)} kW`);
  });
  it("marks the numbers as the engine's or the page's and draws the five examples", () => {
    expect(h).toContain("computed now by Choupo");
    for (const t of ["overall", "condenser", "reboiler", "energy", "traffic"]) expect(raw).toContain(`data-card="${t}"`);
    expect(raw).toContain('data-card="variants"');
    expect(raw).toContain('data-card="system-figure"');
  });
  it("without a run it draws dashes, not numbers", () => {
    const e = text(draw(null));
    expect(e).toContain("The stage table is written when the engine run has ended.");
    expect(e).toContain("F = — kmol/h");
  });
  it("ends with Limits and sources and says the stage flows are the page's", () => {
    expect(h).toContain("Limits and sources");
    expect(h).toContain("Separation Process Principles");
    expect(h).toContain("Stage flows derived by the page");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, the first chapter of Distillation, the flash its second", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "column-system")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(SYSTEM_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "distillation")!;
    expect(fam.steps[0]!.tool).toBe("column-system");
    expect(fam.steps[1]!.tool).toBe("flash-operating-line");
    expect(familyOf("column-system")?.id).toBe("distillation");
    expect(t.origins).toEqual(["engine", "page", "assumption"]);
  });
  it("its Theory Guide section exists and states the overall balance", () => {
    const tex = read("docs/theoryGuide.tex");
    expect(tex).toContain(`\\label{${SYSTEM_THEORY_LABEL}}`);
    expect(tex).toContain("\\label{eq:cs-overall}");
    expect(tex).toContain("\\label{eq:cs-energy}");
  });
});
