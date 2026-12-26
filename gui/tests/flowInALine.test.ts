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
  flowInALine.test -- the chapter "Flow of a fluid in a line" (tool id
  `flow-in-a-line`, the first chapter of Pressure and flow; BACKLOG C674).

  WHAT IS HELD.
    (a) the chapter as data: seven sections in order, the balance first, no
        pump before the gravity flow, handbook tone;
    (b) the two figures carry their labels, units and captions;
    (c) the engine reading on the witness's GOLDEN rows: the kpi names are
        names the pipe publishes, the declared geometry is the case's text,
        the balance closes term by term, the page's Reynolds number and
        Churchill factor reproduce the engine's;
    (d) the engine lines the prose cites hold the text claimed (CLAIMS);
    (e) the page's own balances: the gravity iteration closes g H, the three
        problems close on their own terms;
    (f) the page: engine numbers drawn and marked, problems open with the
        solution apart and no multiple choice;
    (g) the wiring: registry, first step of the family, theory label.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_FAMILIES, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import { churchill } from "../src/ui/methods/gasLine.js";
import {
  FAMILY_CASES, FlowInALineTool, LINE_FIGURE, LINE_THEORY_LABEL, lineBlocks, problemSolutions,
} from "../src/ui/methods/FlowInALineTool.js";
import {
  GRAVITY, LINE_LIMITS, LINE_OPENING, LINE_PROBLEM, LINE_PROBLEMS, LINE_STEPS,
} from "../src/ui/methods/flowInALineLesson.js";
import {
  G_STANDARD, LINE_CASE, LINE_STREAMS, LINE_UNIT, LINE_WITNESS, gravityFlow, lineFacts, solveLaminar,
  solvePumped, solveTurbulent, sumK, waterLine,
} from "../src/ui/methods/flowInALineFacts.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const CASE = `tutorials/${LINE_WITNESS}`;
const HYD = "src/unitOperations/hydraulics/";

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

/** A RunResult made of GOLDEN rows only.  The two enthalpy flows are not golden rows: they are
 *  placeholders here, and only their difference is drawn. */
function goldenRun(): RunResult {
  const kp: Record<string, number> = {};
  for (const [k, v] of GOLDEN) if (k.startsWith(`kpi ${LINE_UNIT} `)) kp[k.split(" ")[2]!] = v;
  const s = (name: string, P: number, H_kW: number) =>
    ({ name, role: "feed" as const, F: gold(`stream ${name} F`), T: gold(`stream ${name} T`), P, composition: { water: 1 }, H_kW });
  return {
    status: "done", log: "", convergence: [], kpis: { [LINE_UNIT]: kp },
    streams: [s(LINE_STREAMS.inlet, kp["P_in"]!, -1000), s(LINE_STREAMS.outlet, kp["P_out"]!, -1000.25)],
  } as unknown as RunResult;
}

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string =>
  wrap(createElement(FlowInALineTool as FC<{ result?: RunResult | null }>, { result: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/\s+/g, " ");

const SECTIONS = [
  "Mechanical-energy balance between two points of a line",
  "Friction loss in a straight pipe",
  "Friction factor",
  "Fittings and valves",
  "Gravity flow between two reservoirs",
  "Particular cases treated in this family",
  "Example: a water line read from the engine",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections in a handbook's order, the balance first", () => {
    expect(LINE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(LINE_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = lineBlocks({ figure: null, gravity: null, family: null, example: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the fluid and its balance, not on a machine or a curve", () => {
    expect(LINE_OPENING.startsWith("A fluid flows steadily from one point of a line to another")).toBe(true);
    expect(LINE_OPENING).toContain("mechanical-energy balance");
    expect(/operating point|characteristic|curve/i.test(LINE_OPENING)).toBe(false);
  });
  it("the first equation is the general balance: pressure integral, elevation, velocity, friction, shaft work", () => {
    const f = LINE_STEPS[0]!.formula!;
    for (const t of ["\\int_{1}^{2}\\frac{\\mathrm{d}P}{\\rho}", "g\\,(z_2 - z_1)", "v_2^2 - v_1^2", "e_f", "= w_s"])
      expect(f, t).toContain(t);
    expect(LINE_STEPS[0]!.body).toContain("for liquids and gases");
  });
  it("the gravity flow comes before any chapter on a pump, and the family's chapters after it", () => {
    for (const s of LINE_STEPS.slice(1, 5)) expect(/\bpump\b/i.test(s.body), s.title).toBe(false);
    expect(LINE_STEPS[4]!.formula).toContain("\\sqrt{\\frac{2\\,g\\,H}{f\\,L/D + \\sum K}}");
    expect(LINE_STEPS[5]!.leadsTo?.tool).toBe("pump-system");
    for (const c of ["chapter Pump", "chapter Gas line", "chapter Nozzle and ejector", "chapter Valve", "chapter Letdown"])
      expect(LINE_STEPS[5]!.body, c).toContain(c);
  });
  it("names the laminar law and the engine's Churchill expression", () => {
    expect(LINE_STEPS[2]!.body).toContain("f = 64/\\mathrm{Re}");
    expect(LINE_STEPS[2]!.formula).toContain("\\left(\\frac{8}{\\mathrm{Re}}\\right)^{12}");
    expect(LINE_STEPS[1]!.formula).toBe("e_f = f\\,\\frac{L}{D}\\,\\frac{v^2}{2}");
  });
  it("is written as a handbook: no section opens on a question, no list of objectives", () => {
    for (const s of LINE_STEPS) {
      expect(s.body.split(/(?<=[.?])\s/)[0]!.endsWith("?"), s.title).toBe(false);
      expect(/you will learn|objectives|by the end of/i.test(s.body), s.title).toBe(false);
    }
  });
  it("every limit has a body", () => {
    for (const l of LINE_LIMITS) expect(l.body.length, l.id).toBeGreaterThan(40);
  });
});

describe("(b) the figures", () => {
  const h = text(draw(null));
  it("the first figure labels both sections, the machine, the fittings, the pipe and the datum", () => {
    for (const l of Object.values(LINE_FIGURE)) expect(h, l).toContain(l.replace("section 2: P₂, z₂, v₂", "section 2:"));
    expect(h).toContain("P₂, z₂, v₂");
    expect(h).toContain("∫dP/ρ + g (z₂ − z₁) + (v₂² − v₁²)/2 + e_f = w_s, each term in J/kg");
    expect(h).toContain("The figure holds for a liquid and for a gas");
  });
  it("the second figure is two open reservoirs with the difference of level", () => {
    expect(h).toContain("surface 1: atmospheric pressure, v₁ ≈ 0");
    expect(h).toContain("H = z₁ − z₂ (m)");
    expect(h).toContain("g H = (f L/D + ΣK) v²/2");
  });
  it("the family table has one row per later chapter of the family", () => {
    const fam = METHOD_FAMILIES.find((x) => x.id === "pressure-and-flow")!;
    const later = fam.steps.slice(1).map((s) => s.tool);
    for (const c of FAMILY_CASES) expect(later, c.tool).toContain(c.tool);
    expect(FAMILY_CASES.length).toBeGreaterThanOrEqual(later.length - 1); // Compression and Selection share a row
  });
});

describe("(c) the engine reading, on the witness's golden rows", () => {
  const f = lineFacts(goldenRun());
  it("the kpi names the page reads are names the pipe publishes", () => {
    const src = read(HYD + "Pipe.cpp");
    for (const k of ["P_in", "P_out", "deltaP", "dP_friction", "dP_fittings", "dP_elevation", "density",
      "viscosity", "velocity", "reynolds", "frictionFactorDarcy", "regime", "head_loss_m"]) {
      expect(src, k).toMatch(new RegExp(`kpis_?\\["${k}"\\]\\s*=`));
      expect(GOLDEN.has(`kpi ${LINE_UNIT} ${k}`), k).toBe(true);
    }
  });
  it("the declared geometry is the case's own text", () => {
    const d = read(`${CASE}/system/flowsheetDict`);
    expect(d).toMatch(new RegExp(`name\\s+${LINE_UNIT};`));
    expect(d).toMatch(/D\s+0\.1\s+m;/);
    expect(d).toMatch(/L\s+50\.0\s+m;/);
    expect(d).toMatch(/roughness\s+4\.6e-5\s+m;/);
    expect(d).toMatch(/dz\s+2\.0\s+m;/);
    expect(d).toMatch(/\{ K 0\.9;\s+count 2; \}/);
    expect(d).toMatch(/\{ K 10\.0;\s+\}/);
    expect(LINE_CASE).toMatchObject({ D: 0.1, L: 50, eps: 4.6e-5, dz: 2 });
    expect(sumK(LINE_CASE.fittings)).toBeCloseTo(11.8, 12);
    expect(d).toMatch(/model\s+Churchill;/);
  });
  it("the engine's three terms sum to its pressure drop", () => {
    expect(f.sumTerms! / f.deltaP!).toBeCloseTo(1, 9);
    expect((f.P_in! - f.P_out!) / f.deltaP!).toBeCloseTo(1, 9);
  });
  it("the page's terms per kg reproduce the engine's terms in Pa", () => {
    expect(f.e_elevation! * f.rho! / f.dP_elevation!).toBeCloseTo(1, 8);
    expect(f.e_friction! * f.rho! / f.dP_friction!).toBeCloseTo(1, 8);
    expect(f.e_fittings! * f.rho! / f.dP_fittings!).toBeCloseTo(1, 8);
    expect(Math.abs(f.residual!)).toBeLessThan(1e-6 * f.e_pressure!);
    expect((f.e_friction! + f.e_fittings!) / G_STANDARD / f.head_loss!).toBeCloseTo(1, 8);
  });
  it("the page's Reynolds number and Churchill factor are the engine's", () => {
    expect(f.Re_page! / f.Re!).toBeCloseTo(1, 8);
    expect(f.f_page! / f.f!).toBeCloseTo(1, 8);
    expect(f.regime).toBe(2);
    expect(f.f_laminar!).toBeLessThan(f.f! / 10);
  });
  it("the mass flow is the feed's 2000 kmol/h of water", () => {
    expect(f.mdot!).toBeCloseTo(gold(`kpi ${LINE_UNIT} F`) * 18.015, 2);
  });
  it("no run, no numbers", () => {
    const e = lineFacts(null);
    expect([e.deltaP, e.mdot, e.Re_page, e.f_page, e.e_pressure, e.e_elevation, e.residual, e.dH, e.dT])
      .toEqual([null, null, null, null, null, null, null, null, null]);
  });
});

describe("(d) the engine lines the prose cites", () => {
  //  Each key is a citation written in flowInALineLesson.ts; the value is text on the cited line(s).
  const CLAIMS: Record<string, string> = {
    "Pipe.cpp:598": "const scalar dP_friction = f * (L / D) * velHead;",
    "Pipe.cpp:599": "const scalar dP_fittings = sumK * velHead;",
    "Pipe.cpp:59-60": "constexpr scalar Re_laminar = pipeLaminarBelowRe;",
    "Pipe.cpp:522": "\"model\", operDict->lookupWordOrDefault(\"model\", \"Churchill\"));",
    "FrictionFactorCorrelation.cpp:315-317": "r.f = 8.0 * std::pow(term, 1.0 / 12.0);",
    "FrictionFactorCorrelation.cpp:288-290": "B = std::pow(37530.0 / c.Re, 16.0);",
  };
  const PATHS: Record<string, string> = {
    "Pipe.cpp": HYD + "Pipe.cpp", "FrictionFactorCorrelation.cpp": HYD + "friction/FrictionFactorCorrelation.cpp",
  };
  it("every citation of the lesson is a claim, and every claim holds at its lines", () => {
    const prose = read("gui/src/ui/methods/flowInALineLesson.ts").replace(/\/\*[\s\S]*?\*\//, "");
    const cited = new Set(prose.match(/\b\w+\.cpp:\d+(?:-\d+)?/g) ?? []);
    expect([...cited].sort()).toEqual(Object.keys(CLAIMS).sort());
    for (const [key, claim] of Object.entries(CLAIMS)) {
      const [file, range] = key.split(":") as [string, string];
      const [a, b] = range.split("-").map(Number) as [number, number | undefined];
      const lines = read(PATHS[file]!).split("\n").slice(a - 1, b ?? a).join("\n");
      expect(lines, key).toContain(claim);
    }
  });
  it("the engine's gravity and the laminar law are the page's", () => {
    expect(read(HYD + "Pipe.cpp")).toContain(`constexpr scalar g_standard = ${G_STANDARD};`);
    expect(read(PATHS["FrictionFactorCorrelation.cpp"]!)).toContain("scalar laminar(scalar Re) { return 64.0 / Re; }");
    expect(read(HYD + "Pipe.cpp")).toContain("constexpr scalar Re_turb    = pipeTurbulentAboveRe;");
    for (const c of ["pipeLaminarBelowRe   = 2300.0;", "pipeTurbulentAboveRe = 4000.0;"]) expect(read(HYD + "friction/FrictionFactorCorrelation.H")).toContain(c);
    expect(read(HYD + "Pipe.cpp")).toContain("out.T    = T;");
  });
});

describe("(e) the page's balances", () => {
  it("the gravity iteration converges and dissipates exactly g H", () => {
    const r = gravityFlow();
    expect(r.passes.length).toBeGreaterThanOrEqual(3);
    expect(r.passes.length).toBeLessThan(10);
    expect(r.lost).toBeCloseTo(G_STANDARD * GRAVITY.H, 9);
    expect(churchill(r.Re, GRAVITY.eps / GRAVITY.D) / r.f).toBeCloseTo(1, 3);
    expect(r.Re).toBeGreaterThan(4000);
    expect(r.v).toBeCloseTo(1.6696, 3);
    expect(r.sumK).toBeCloseTo(3.5, 12);
  });
  it("a larger difference of level gives a larger flow", () => {
    expect(gravityFlow({ ...GRAVITY, H: 24 }).v).toBeGreaterThan(gravityFlow().v);
  });
  it("problem 1: laminar, and Darcy-Weisbach with 64/Re is Hagen-Poiseuille", () => {
    const a = solveLaminar();
    expect(a.Re).toBeLessThan(2300);
    expect(a.Re).toBeCloseTo(79.58, 2);
    expect(a.dP).toBeCloseTo(a.dPhp, 6);
    expect(a.dP).toBeCloseTo(38197.2, 0);
    expect(a.dPwrong * 4).toBeCloseTo(a.dP, 6);
  });
  it("problem 2: turbulent, three terms sum to the pressure difference", () => {
    const l = waterLine(), s = solveTurbulent();
    expect(l.Re).toBeGreaterThan(4000);
    expect(l.f).toBeCloseTo(0.021582, 5);
    expect(s.dPf + s.dPk + s.dPz).toBeCloseTo(s.dP, 6);
    expect(s.Pin).toBeCloseTo(LINE_PROBLEM.p2.Pout * 1000 + s.dP, 6);
    expect(s.Pin / 1000).toBeCloseTo(455.9, 1);
  });
  it("problem 3: the lift alone is positive work, and the shaft power exceeds the hydraulic power", () => {
    const p = solvePumped(), l = waterLine();
    expect(p.lift).toBeGreaterThan(0);
    expect(p.ws).toBeCloseTo(p.lift + p.ef, 9);
    expect(p.head).toBeCloseTo(p.ws / G_STANDARD, 9);
    expect(p.hydraulic).toBeCloseTo(l.mdot * p.ws, 9);
    expect(p.shaft * LINE_PROBLEM.p3.eta).toBeCloseTo(p.hydraulic, 9);
    expect(p.head).toBeCloseTo(38.75, 2);
  });
});

describe("(f) the page", () => {
  const h = text(draw(goldenRun()));
  it("draws the engine's numbers and says whose each number is", () => {
    expect(h).toContain("The state of the flow (engine run)");
    expect(h).toContain("computed now by Choupo");
    expect(h).toContain(String(Number(gold(`kpi ${LINE_UNIT} frictionFactorDarcy`).toPrecision(4))));
    expect(h).toContain(String(Number((gold(`kpi ${LINE_UNIT} deltaP`) / 1e5).toPrecision(4))));
    expect(h).toContain("The balance, term by term");
    expect(h).toContain("pressure term less the sum (closure)");
    expect(h).toContain("turbulent");
  });
  it("without a run it draws dashes and no reading", () => {
    const e = text(draw(null));
    expect(e).toContain("The reading of the balance is written here when the engine run has ended.");
    expect(e).not.toContain("The pressure falls from");
  });
  it("draws the gravity iteration as the page's own", () => {
    expect(h).toContain("no engine run stands behind these numbers");
    expect(h).toContain("The velocity settles at 1.67 m/s");
  });
  it("draws three open problems, the solution apart from the statement, and no multiple choice", () => {
    const raw = draw(goldenRun());
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(LINE_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(LINE_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(raw).not.toContain("Check your understanding");
    const sol = problemSolutions();
    for (const p of LINE_PROBLEMS) {
      expect(p.statement).not.toContain(sol[p.n]!.lines[sol[p.n]!.lines.length - 1]!);
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(4);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
    }
    expect(LINE_PROBLEMS.map((p) => p.title)).toEqual(
      ["Laminar flow of an oil", "Turbulent flow of water in a rising line", "A line that requires a pump"]);
    expect(sol[1]!.lines.join(" ")).toContain("38.2 kPa");
    expect(sol[3]!.lines.join(" ")).toContain("no flow passes in this direction without a machine");
  });
  it("ends with Limits and sources", () => {
    expect(h).toContain("Limits and sources");
    expect(h).toContain("Colebrook, C. F. (1939)");
  });
});

describe("(g) the wiring", () => {
  it("is a live tool, the first chapter of Pressure and flow, before the pump", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "flow-in-a-line")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(LINE_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "pressure-and-flow")!;
    expect(fam.steps[0]!.tool).toBe("flow-in-a-line");
    expect(fam.steps[1]!.tool).toBe("pump-system");
    expect(familyOf("flow-in-a-line")?.id).toBe("pressure-and-flow");
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "pump-system")!.discipline);
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${LINE_THEORY_LABEL}}`);
  });
  it("the pump chapter points back to it in one sentence", () => {
    expect(read("gui/src/ui/methods/pumpSystemLesson.ts")).toContain("is the subject of the chapter Line.");
  });
});
