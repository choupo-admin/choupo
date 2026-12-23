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
  Choosing a solvent, or a solvent mixture (a handbook chapter; DEV.md 4c C128),
  held to the tree.

  What it holds, block by block:
    * the shelf, the kind and the dispatch;
    * the witnesses: the CSV names the chapter reads are the ones the cases
      declare, each case runs choupoProps, the observation table is a case
      INPUT the bundle must carry;
    * the chapter's hand arithmetic (solventMixtureHand.ts) against numbers
      worked by hand, the record reader against the case's records, and the
      numbers of the problems against the same functions;
    * the synthetic case against the hand arithmetic (needs the engine's CSV;
      refuses in a worktree without run outputs): pure ends at Ra 6.000
      (RED 1.5), the minimum 2.000 (RED 0.5) at 50 % B, the ends `pure`, every
      blend `notVerified`; the real case: hexane + acetone homogeneous with a
      minimum inside the sphere, hexane + nitromethane with declined rows
      that carry no Ra and a minimum over the rows that survive; the screen of
      thirteen solvents beside the thesis's ratings;
    * the text: no second person in a user-visible string, every equation
      parses, every engine statement the sections rely on is found in the
      tree, the chapter draws every step, and no arithmetic hides in the tool.
\*---------------------------------------------------------------------------*/

import { caseComponentScalar } from "../src/case/caseRecordRead.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import {
  ENGINE_CLAIMS, SM_OPENING, SOLVENT_LIMITS, SOLVENT_QUIZ, SOLVENT_STEPS,
} from "../src/ui/methods/solventMixtureLesson.js";
import {
  minimumRow, readBlendCsv, readHansenRecord, readObservationsCsv, readSolubilityCsv,
} from "../src/ui/methods/solventMixtureRead.js";
import {
  agreesWithSphere, distance, distanceSquared, distanceTerms, hildebrand, mixTriple, rowAt,
  teas, tripleLength, volumeFractionOfSecond,
} from "../src/ui/methods/solventMixtureHand.js";
import { witnessOutput } from "./witnessRead.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tree = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");
const SYN = "tutorials/props/solvents/solvent01_synthetic_mixture";
const REAL = "tutorials/props/solvents/solvent02_polystyrene_hexane_blends";
const OBS = "tutorials/props/solvents/solvent03_polystyrene_observed";
const LADDER = "tutorials/props/molecular/solubility01_hildebrand_ladder";
const TOOL = "gui/src/ui/methods/SolventMixtureTool.tsx";
const READER = "gui/src/ui/methods/solventMixtureRead.ts";
const HAND = "gui/src/ui/methods/solventMixtureHand.ts";
const TM_TOL = -1e-3;   // StabilityTest.H's tmTol: below it, unstable

/** A source file without its comments: what the code and the user-visible strings carry. */
const code = (rel: string): string => tree(rel).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

// ---- the registry -----------------------------------------------------------------------------

describe("solvent-mixture: the shelf, the kind and the dispatch", () => {
  const t = METHOD_TOOLS.find((m) => m.id === "solvent-mixture");
  it("is a live selection on the Thermodynamics shelf with its own theory anchor", () => {
    expect(t?.status).toBe("live");
    expect(t?.kind).toBe("selection");
    expect(t?.discipline).toBe("Thermodynamics");
    expect(t?.theory).toBe("ch:hansen-mixture");
    expect(tree("docs/theoryGuide.tex")).toContain("\\label{ch:hansen-mixture}");
  });
  it("the workspace renders it", () => {
    expect(tree("gui/src/ui/MethodsWorkspace.tsx"))
      .toContain('tool === "solvent-mixture" ? <SolventMixtureTool />');
  });
  it("the chapter is a handbook document drawn by LessonDocument", () => {
    const src = tree(TOOL);
    expect(src).toContain('form: "handbook"');
    expect(src).toContain('<LessonDocument tool="solvent-mixture" doc={doc} />');
    expect(src).not.toMatch(/\bgate\(|LessonPredict|lead:/);
  });
  it("the chapter runs the four witnesses with choupoProps and reads the CSVs the cases declare", () => {
    const src = tree(TOOL);
    expect(src).toContain('"choupoProps"');
    for (const [rel, files] of [
      [SYN, ["hansenMixture.csv"]],
      [REAL, ["hansen_hexane_acetone.csv", "hansen_hexane_nitromethane.csv"]],
      [OBS, ["hansen_screen.csv"]],
      [LADDER, ["solubility.csv"]],
    ] as const) {
      expect(src).toContain(`"${rel.replace("tutorials/", "")}"`);
      expect(tree(`${rel}/system/controlDict`)).toMatch(/^application\s+choupoProps;/m);
      const props = tree(`${rel}/system/propsDict`);
      for (const f of files) {
        expect(props).toMatch(new RegExp(`^\\s*output\\s+\\{\\s*file\\s+"${f.replace(".", "\\.")}";`, "m"));
        expect(src).toContain(`"${f}"`);
      }
    }
    expect(src).toContain('"constant/experimental/hansen1967_table23_polystyrene.csv"');
  });
  it("no arithmetic in the tool or the reader beyond drawing; the hand arithmetic is in one module", () => {
    for (const rel of [TOOL, READER]) {
      const c = code(rel);
      for (const m of ["Math.sqrt", "Math.pow", "** 2", "4 * ("]) expect(c, `${rel} carries ${m}`).not.toContain(m);
    }
    expect(code(HAND)).toContain("4 * a * a");
  });
});

// ---- the hand arithmetic ---------------------------------------------------------------------

describe("solvent-mixture: the chapter's hand arithmetic", () => {
  const A = { dD: 16, dP: 2, dH: 4 }, B = { dD: 16, dP: 10, dH: 12 }, P = { dD: 17, dP: 6, dH: 8 };
  it("distance with the factor 4: the synthetic ends at 6 and the midpoint at 2", () => {
    expect(distance(A, P)).toBeCloseTo(6, 12);
    expect(distance(B, P)).toBeCloseTo(6, 12);
    expect(distance(mixTriple(A, B, 0.5), P)).toBeCloseTo(2, 12);
    expect(distanceSquared(mixTriple(A, B, 0.5), P)).toBeCloseTo(4, 12);
    expect(distanceTerms(A, P)).toEqual({ d: 4, p: 16, h: 16 });
  });
  it("the synthetic records are read back as the invented placements", () => {
    const p = readHansenRecord(tree(`${SYN}/constant/components/polymerP.dat`))!;
    expect([p.dD, p.dP, p.dH, p.R0]).toEqual([17, 6, 8, 4]);
    const a = readHansenRecord(tree(`${SYN}/constant/components/solventA.dat`))!;
    expect([a.dD, a.dP, a.dH]).toEqual([16, 2, 4]);
    expect(Number.isNaN(a.R0)).toBe(true);
  });
  it("polystyrene is Hansen's (8.6, 3.0, 2.0) (cal/cm3)^1/2 and radius 3.5, in MPa^1/2", () => {
    const r = readHansenRecord(tree(`${REAL}/constant/components/polystyrene.dat`))!;
    const k = Math.sqrt(4.184);
    expect(r.dD).toBeCloseTo(8.6 * k, 3);
    expect(r.dP).toBeCloseTo(3.0 * k, 3);
    expect(r.dH).toBeCloseTo(2.0 * k, 3);
    expect(r.R0).toBeCloseTo(3.5 * k, 3);
  });
  it("hexane and acetone against polystyrene: Ra 9.238 and 6.638, the 65 % blend at 4.7236", () => {
    const ps = readHansenRecord(tree(`${REAL}/constant/components/polystyrene.dat`))!;
    const hx = readHansenRecord(tree("data/standards/components/nHexane.dat"))!;
    const ac = readHansenRecord(tree("data/standards/components/acetone.dat"))!;
    expect(distance(hx, ps)).toBeCloseTo(9.23837, 4);
    expect(distance(ac, ps)).toBeCloseTo(6.63812, 4);
    expect(distance(mixTriple(hx, ac, 0.65), ps)).toBeCloseTo(4.72356, 4);
    expect(distance(ac, ps) / ps.R0).toBeCloseTo(0.927, 3);
  });
  it("the Hildebrand parameter of acetone from the cohesive energy; the triple's length within 2 % of it", () => {
    //  The engine's own derivation: dHvap(298.15 K, Watson) and Vliq of the record.
    expect(hildebrand(31000, 298.15, 73.5)).toBeCloseTo(19.7, 0);
    const ac = readHansenRecord(tree("data/standards/components/acetone.dat"))!;
    expect(Math.abs(tripleLength(ac) - 19.673) / 19.673).toBeLessThan(0.02);
  });
  it("the volume fraction of nitromethane at the mole fraction 0.5 is 0.2913 from the records' Vliq", () => {
    const V = (rel: string) => Number(/^Vliq\s+([0-9.eE+-]+)/m.exec(tree(rel))![1]) * 1e6;
    const V0 = V("data/standards/components/nHexane.dat"), V1 = V("data/standards/components/nitromethane.dat");
    expect(V0).toBeCloseTo(131.6, 1);
    expect(V1).toBeCloseTo(54.1015, 3);
    expect(volumeFractionOfSecond(0.5, V0, V1)).toBeCloseTo(0.2913, 4);
  });
  it("the page's reader finds the molar volume an overlay record leaves to the catalogue", () => {
    //  The case's nitromethane file carries `overlayOf` and no Vliq: read alone it left Example 4 empty.
    const own = tree("tutorials/props/solvents/solvent02_polystyrene_hexane_blends/constant/components/nitromethane.dat");
    const raw = { "constant/components/nitromethane.dat": own };
    expect(caseComponentScalar(raw, "nitromethane", "Vliq")).toBeUndefined();
    expect(caseComponentScalar(undefined, "nitromethane", "Vliq")! * 1e6).toBeCloseTo(54.1015, 3);
    expect(tree("gui/src/ui/methods/SolventMixtureTool.tsx"))
      .toContain('?? caseComponentScalar(undefined, "nitromethane", "Vliq")');
  });
  it("the Teas fractions of a triple sum to one", () => {
    const t = teas({ dD: 17, dP: 6, dH: 8 });
    expect(t.fd + t.fp + t.fh).toBeCloseTo(1, 12);
    expect(t.fd).toBeCloseTo(17 / 31, 12);
  });
  it("the rule for the agreement with the sphere", () => {
    expect(agreesWithSphere(0.9, 2)).toBe(true);
    expect(agreesWithSphere(0.9, 3)).toBe(false);
    expect(agreesWithSphere(1.1, 3)).toBe(true);
    expect(agreesWithSphere(1.1, 1)).toBe(false);
  });
  it("rowAt finds a declared fraction", () => {
    expect(rowAt({ rows: [{ s: 0 }, { s: 0.5 }, { s: 1 }] }, 0.5)?.s).toBe(0.5);
    expect(rowAt({ rows: [{ s: 0 }] }, 0.5)).toBeUndefined();
  });
});

// ---- the numbers of the problems -------------------------------------------------------------

describe("solvent-mixture: the problems' answers recomputed", () => {
  const q = (id: string) => SOLVENT_QUIZ.find((x) => x.id === id)!;
  const right = (id: string) => q(id).options[q(id).correct]!;
  it("ra-by-hand: Ra 4.90 and RED 0.98", () => {
    const Ra = distance({ dD: 15, dP: 8, dH: 6 }, { dD: 17, dP: 6, dH: 8 });
    expect(Ra).toBeCloseTo(4.899, 3);
    expect(Ra / 5).toBeCloseTo(0.98, 2);
    expect(right("ra-by-hand")).toContain("4.90");
    expect(right("ra-by-hand")).toContain("0.98");
  });
  it("blend-by-hand: Ra 3.46 at 25 % B", () => {
    const m = mixTriple({ dD: 16, dP: 2, dH: 4 }, { dD: 16, dP: 10, dH: 12 }, 0.25);
    expect(m).toEqual({ dD: 16, dP: 4, dH: 6 });
    expect(distance(m, { dD: 17, dP: 6, dH: 8 })).toBeCloseTo(3.464, 3);
    expect(right("blend-by-hand")).toContain("3.46");
  });
  it("basis-by-hand: 0.291 from the molar volumes of the question", () => {
    expect(volumeFractionOfSecond(0.5, 131.6, 54.10)).toBeCloseTo(0.2913, 4);
    expect(right("basis-by-hand")).toBe("0.291");
  });
  it("variance-identity: 0.25 MPa both ways", () => {
    const phi = [0.25, 0.75], d = [10, 20], d0 = 18;
    const bar = phi[0]! * d[0]! + phi[1]! * d[1]!;
    const lhs = phi[0]! * (d[0]! - d0) ** 2 + phi[1]! * (d[1]! - d0) ** 2;
    const pair = phi[0]! * phi[1]! * (d[0]! - d[1]!) ** 2;
    expect(lhs - pair).toBeCloseTo(0.25, 12);
    expect((bar - d0) ** 2).toBeCloseTo(0.25, 12);
    expect(right("variance-identity")).toBe("0.25 MPa");
  });
  it("the correct options do not all sit at one position", () => {
    const at = SOLVENT_QUIZ.filter((x) => ["ra-by-hand", "blend-by-hand", "basis-by-hand", "variance-identity"]
      .includes(x.id)).map((x) => x.correct);
    expect(new Set(at).size).toBeGreaterThan(2);
  });
  it("the four earlier questions keep their ids", () => {
    for (const id of ["red", "mixture-rule", "better-blend", "small-distance"]) expect(q(id)).toBeDefined();
  });
});

// ---- the synthetic witness (engine output) -----------------------------------------------------

describe("solvent-mixture: the synthetic pair against the hand arithmetic", () => {
  const syn = () => readBlendCsv(witnessOutput(SYN, "hansenMixture.csv"));
  it("has 21 rows from pure A to pure B on the volume basis", () => {
    const t = syn();
    expect(t.solvents).toEqual(["solventA", "solventB"]);
    expect(t.rows.length).toBe(21);
    expect(t.rows[0]!.label).toBe("solventA");
    expect(t.rows[20]!.label).toBe("solventB");
    expect(t.rows.every((r) => r.basis === "volume")).toBe(true);
    t.rows.forEach((r, i) => expect(r.s).toBeCloseTo(i / 20, 12));
  });
  it("the ends sit at Ra 6.000 (RED 1.5) and the minimum at 2.000 (RED 0.5), at 50 % B", () => {
    const t = syn();
    for (const r of [t.rows[0]!, t.rows[20]!]) {
      expect(r.Ra).toBeCloseTo(6, 9);
      expect(r.RED).toBeCloseTo(1.5, 9);
    }
    const best = minimumRow(t)!;
    expect(best.s).toBeCloseTo(0.5, 12);
    expect(best.Ra).toBeCloseTo(2, 9);
    expect(best.RED).toBeCloseTo(0.5, 9);
    expect(best.phi.solventB).toBeCloseTo(0.5, 12);
  });
  it("the ends are `pure` and every blend is `notVerified` on an ideal liquid", () => {
    const t = syn();
    expect(t.rows[0]!.phase).toBe("pure");
    expect(t.rows[20]!.phase).toBe("pure");
    for (const r of t.rows.slice(1, 20)) {
      expect(r.phase).toBe("notVerified");
      expect(Number.isNaN(r.tm)).toBe(true);
    }
  });
  it("the Teas fractions sum to one and the target's point rides every row", () => {
    const t = syn();
    for (const r of t.rows) {
      expect(r.fd + r.fp + r.fh).toBeCloseTo(1, 9);
      expect(r.fdT + r.fpT + r.fhT).toBeCloseTo(1, 9);
      expect(r.fdT).toBeCloseTo(t.rows[0]!.fdT, 12);
    }
  });
  it("the engine's row at 0.5 equals the hand arithmetic of the chapter", () => {
    const t = syn();
    const a = { dD: t.rows[0]!.dD, dP: t.rows[0]!.dP, dH: t.rows[0]!.dH };
    const b = { dD: t.rows[20]!.dD, dP: t.rows[20]!.dP, dH: t.rows[20]!.dH };
    const p = readHansenRecord(tree(`${SYN}/constant/components/polymerP.dat`))!;
    const r = rowAt(t, 0.5)!;
    expect(distance(mixTriple(a, b, r.phi.solventB!), p)).toBeCloseTo(r.Ra, 9);
  });
});

// ---- the real witness ----------------------------------------------------------------------------

describe("solvent-mixture: polystyrene against the two hexane blends", () => {
  const acetone = () => readBlendCsv(witnessOutput(REAL, "hansen_hexane_acetone.csv"));
  const nitro = () => readBlendCsv(witnessOutput(REAL, "hansen_hexane_nitromethane.csv"));
  it("hexane + acetone is homogeneous throughout, its minimum inside the sphere, its ends not", () => {
    const t = acetone();
    expect(t.solvents).toEqual(["nHexane", "acetone"]);
    expect(t.rows.length).toBe(21);
    for (const r of t.rows.slice(1, 20)) {
      expect(r.phase).toBe("homogeneous");
      expect(r.tm).toBeGreaterThanOrEqual(TM_TOL);
    }
    const best = minimumRow(t)!;
    expect(best.RED).toBeLessThan(1);
    expect(best.s).toBeGreaterThan(0);
    expect(best.s).toBeLessThan(1);
    expect(t.rows[0]!.RED).toBeGreaterThan(1);
    expect(t.rows[20]!.RED).toBeGreaterThan(best.RED);
  });
  it("hexane + nitromethane carries declined two-phase rows with no average, and the minimum skips them", () => {
    const t = nitro();
    expect(t.solvents).toEqual(["nHexane", "nitromethane"]);
    const two = t.rows.filter((r) => r.phase === "twoPhase");
    expect(two.length).toBeGreaterThan(0);
    for (const r of two) {
      expect(r.tm).toBeLessThan(TM_TOL);
      for (const v of [r.Ra, r.RED, r.dD, r.dP, r.dH, r.fd]) expect(Number.isNaN(v)).toBe(true);
    }
    const best = minimumRow(t)!;
    expect(best.phase).not.toBe("twoPhase");
    expect(Number.isFinite(best.Ra)).toBe(true);
  });
  it("the mole basis is converted: the volume fractions are not the declared mole fractions", () => {
    const t = nitro();
    expect(t.rows.every((r) => r.basis === "mole")).toBe(true);
    const mid = rowAt(t, 0.5)!;
    expect(mid.phi.nitromethane).toBeLessThan(0.35);
    expect(mid.phi.nHexane! + mid.phi.nitromethane!).toBeCloseTo(1, 12);
    expect(mid.phi.nitromethane).toBeCloseTo(volumeFractionOfSecond(0.5, 131.6, 54.1015), 4);
  });
  it("every homogeneous row of the acetone blend equals the chapter's hand average", () => {
    const t = acetone();
    const ps = readHansenRecord(tree(`${REAL}/constant/components/polystyrene.dat`))!;
    const a = { dD: t.rows[0]!.dD, dP: t.rows[0]!.dP, dH: t.rows[0]!.dH };
    const b = { dD: t.rows[20]!.dD, dP: t.rows[20]!.dP, dH: t.rows[20]!.dH };
    for (const r of t.rows) expect(distance(mixTriple(a, b, r.phi.acetone!), ps)).toBeCloseTo(r.Ra, 6);
  });
});

// ---- the screen beside the observations -------------------------------------------------------------

describe("solvent-mixture: thirteen pure solvents beside Hansen's ratings", () => {
  const screen = () => readBlendCsv(witnessOutput(OBS, "hansen_screen.csv"));
  const observations = () => readObservationsCsv(
    tree(`${OBS}/constant/experimental/hansen1967_table23_polystyrene.csv`));
  it("thirteen `pure` rows, one observation each, with the citation on every row", () => {
    const s = screen(), o = observations();
    expect(s.rows.length).toBe(13);
    expect(s.rows.every((r) => r.phase === "pure" && r.basis === "pure")).toBe(true);
    expect(o.length).toBe(13);
    const byName = new Map(o.map((x) => [x.solvent, x]));
    for (const r of s.rows) {
      const x = byName.get(r.label);
      expect(x, r.label).toBeDefined();
      expect(x!.rating).toBeGreaterThanOrEqual(1);
      expect(x!.rating).toBeLessThanOrEqual(6);
      expect(x!.source).toContain("Hansen");
      expect(x!.source).toContain("1967");
    }
  });
  it("every solvent rated 6 lies outside the sphere; every solvent rated 1 within the thesis's band", () => {
    const band = 1 + 0.5 / 3.5;
    const byName = new Map(observations().map((o) => [o.solvent, o.rating]));
    for (const r of screen().rows) {
      const g = byName.get(r.label)!;
      if (g === 6) expect(r.RED, r.label).toBeGreaterThan(1);
      if (g === 1) expect(r.RED, r.label).toBeLessThan(band);
    }
  });
  it("ten of the thirteen agree with the sphere under the chapter's rule", () => {
    const byName = new Map(observations().map((o) => [o.solvent, o.rating]));
    const n = screen().rows.filter((r) => agreesWithSphere(r.RED, byName.get(r.label)!)).length;
    expect(n).toBe(10);
  });
});

describe("solvent-mixture: the Hildebrand ladder", () => {
  it("the cohesive-energy route of the chapter reproduces the engine's delta of acetone and hexane", () => {
    const rows = readSolubilityCsv(witnessOutput(LADDER, "solubility.csv"));
    for (const name of ["acetone", "nHexane"]) {
      const r = rows.find((x) => x.substance === name)!;
      expect(hildebrand(r.dHvap, 298.15, r.Vm), name).toBeCloseTo(r.delta, 2);
    }
  });
});

// ---- the lesson text ---------------------------------------------------------------------------------

describe("solvent-mixture: the lesson text", () => {
  const all = [SM_OPENING, ...SOLVENT_STEPS.map((s) => [s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step),
    ...(s.where ?? []).map((g) => g.means)].join(" ")),
    ...SOLVENT_LIMITS.map((l) => `${l.title} ${l.body}`),
    ...SOLVENT_QUIZ.map((x) => `${x.q} ${x.options.join(" ")} ${x.feedback}`)].join(" ");
  it("has eight steps and the chapter draws every one of them", () => {
    expect(SOLVENT_STEPS.map((s) => s.n)).toEqual([...Array(8)].map((_, i) => i + 1));
    const src = tree(TOOL);
    expect(src).toContain('{ kind: "step", n: 1 }');
    expect((src.match(/section\("/g) ?? []).length).toBe(7);
    for (const s of SOLVENT_STEPS.slice(1)) expect(src, `step ${s.n}`).toContain(`", ${s.n}`);
  });
  it("addresses no reader: no second person in a string of the chapter", () => {
    expect(all).not.toMatch(/\byou(r|rs|rself|rselves)?\b/i);
    for (const rel of [TOOL, HAND, READER]) expect(code(rel), rel).not.toMatch(/\byou(r|rs|rself)?\b/i);
    expect(all).not.toMatch(/\b(page asks|page draws|try it)\b/i);
  });
  it("quotes nothing", () => {
    expect(all).not.toMatch(/["“”]/);
  });
  it("every equation parses", () => {
    for (const s of SOLVENT_STEPS) {
      if (s.formula) expect(texParses(s.formula), `step ${s.n}`).toBe(true);
      for (const d of s.derivation ?? []) if (d.eq) expect(texParses(d.eq), `step ${s.n} derivation`).toBe(true);
      for (const g of s.where ?? []) expect(texParses(g.sym), `step ${s.n} ${g.sym}`).toBe(true);
    }
  });
  it("every engine statement the sections rely on is found in the tree, and each file is named in a note", () => {
    for (const c of ENGINE_CLAIMS) expect(tree(c.file), `${c.file}: ${c.says}`).toContain(c.fragment);
    const notes = SOLVENT_STEPS.map((s) => s.note ?? "").join(" ");
    for (const f of new Set(ENGINE_CLAIMS.map((c) => c.file.split("/").pop()!)))
      expect(notes, f).toContain(f);
  });
  it("no line number of an engine file stands in the prose", () => {
    expect(all).not.toMatch(/\.(cpp|H):\d+/);
  });
});
