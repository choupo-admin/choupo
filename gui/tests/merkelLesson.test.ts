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
  The chapter "Cooling towers" (tool `merkel`), a handbook chapter with a live
  engine (C535).  A chapter that states each relation "as the engine evaluates
  it" is worth nothing if the statements drift from the engine, so the
  checkable half is CHECKED and not quoted:

    * every relation and every constant the chapter attributes to the engine
      (the wet-bulb balance and its bracket, the enthalpy and its datum, where
      the heat capacities are taken, the 200 Simpson intervals, the four
      Chebyshev abscissae, the rating bracket, the saturated-exit closure, the
      first-law residual) is read back out of CoolingTower.{H,cpp} and
      Psychrometry.H;
    * the lesson types NO number of a run: the worked examples read the
      page's own engine run and the hot-day table is a recorded run, so a
      number of the witness's golden in the prose fails here;
    * the form: handbook, the figure first, one section per quantity titled
      by it, seven examples where their quantity is defined, the problems
      last, no coaching.

  The honesty half is pinned as prose, because that is what it is: the page
  must go on saying that KaV/L is declared rather than predicted, and that
  the make-up it reports is evaporation ALONE.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { describe, expect, it } from "vitest";

import { MERKEL_LIMITS, MERKEL_OPENING, MERKEL_QUIZ, MERKEL_STEPS } from "../src/ui/methods/merkelLesson.js";
import { chebyshevDeviation, kelvinToC, MerkelTool, readProfile } from "../src/ui/methods/MerkelTool.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import type { UnitProfile } from "../src/adapters/SolverAdapter.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/MerkelTool.tsx", import.meta.url), "utf-8");
const ENGINE_H = readFileSync(
  new URL("../../src/unitOperations/heatTransfer/CoolingTower.H", import.meta.url),
  "utf-8");
const ENGINE_CPP = readFileSync(
  new URL("../../src/unitOperations/heatTransfer/CoolingTower.cpp", import.meta.url),
  "utf-8");
const PSY_H = readFileSync(
  new URL("../../src/unitOperations/heatTransfer/Psychrometry.H", import.meta.url),
  "utf-8");
const GOLDEN = readFileSync(
  new URL("../../tutorials/steady/heat/coolingTower01_merkel/expected",
    import.meta.url), "utf-8");

const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => MERKEL_STEPS.find((s) => s.n === n)!;
const limit = (id: string) => MERKEL_LIMITS.find((l) => l.id === id)!;
const stepText = (n: number): string => prose(step(n).body + " " + (step(n).note ?? ""));
/** The file without its comments: what the reader is shown. */
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

/** One KPI out of the witness's golden-master file: the same numbers
 *  bin/runTests compares the engine against. */
function golden(key: string): number {
  const m = new RegExp("^kpi\\s+tower01\\s+" + key + "\\s+([-+0-9.eE]+)", "m")
    .exec(GOLDEN);
  expect(m, `KPI ${key} is not in the witness golden`).not.toBeNull();
  return Number(m![1]);
}

const TITLES = [
  "The Merkel diagram",
  "Range and approach",
  "Wet-bulb temperature of the inlet air",
  "Enthalpy of humid air and the saturation curve",
  "Enthalpy driving force",
  "Operating line and liquid-to-gas ratio",
  "Merkel's integral and the tower characteristic KaV/L",
  "Air outlet, evaporation and make-up",
  "Assumptions of Merkel's method as implemented",
  "Design wet-bulb temperature and off-design operation",
];

describe("the chapter is a handbook chapter: sections named by their quantity", () => {
  it("has ten sections, numbered without a gap, titled by quantity or method", () => {
    expect(MERKEL_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(MERKEL_STEPS.map((s) => s.title)).toEqual(TITLES);
  });

  it("gives every section a body of real length", () => {
    for (const s of MERKEL_STEPS)
      expect(s.body.length, `section ${s.n} has no body`).toBeGreaterThan(200);
  });

  it("opens on a summary that defines range, approach and the driving force", () => {
    const o = prose(MERKEL_OPENING);
    expect(o).toContain("the range");
    expect(o).toContain("the approach");
    expect(o).toContain("wet-bulb temperature of the entering air");
    expect(o).toContain("not a temperature difference");
    expect(o).toContain("KaV/L");
  });

  it("does not coach: no second person, no promise of minutes, no slogans", () => {
    const all = [MERKEL_OPENING,
      ...MERKEL_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means)]),
      ...MERKEL_LIMITS.flatMap((l) => [l.title, l.body]),
      ...MERKEL_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options])].join(" ");
    expect(all).not.toMatch(/\byou\b|\byour\b|\bwatch\b|misconception|in ten minutes|by the end of/i);
    expect(all).not.toContain("—");                 // no dash-joined slogans
    expect(all).not.toMatch(/\(step \d+\)/);              // a handbook step has no number on the page
    expect(CODE).not.toMatch(/Turn the\s+knobs|Watch the tower/);
  });

  it("types no number of the witness run: the examples and the record own them", () => {
    const all = MERKEL_OPENING + MERKEL_STEPS.map((s) => s.body + (s.note ?? "")).join(" ")
      + MERKEL_LIMITS.map((l) => l.body).join(" ");
    for (const key of ["T_wb_in", "T_water_out", "range_K", "approach_K", "Q_kW", "L_over_G",
      "evaporation_pct_of_L", "H_closure_gap_kW", "merkelNumber_chebyshev4"]) {
      const v = Math.abs(golden(key));
      for (const d of [1, 2, 3])
        if (v.toFixed(d) !== (0).toFixed(d))
          expect(all, `the prose types ${key} = ${v.toFixed(d)}`).not.toContain(v.toFixed(d));
    }
    expect(all).not.toContain(kelvinToC(golden("T_wb_in")).toFixed(1));
  });
});

describe("range and approach", () => {
  it("prints the three relations, the duty on the water side", () => {
    const f = step(2).formula!;
    expect(f).toContain(String.raw`\text{range} &= T_\mathrm{water,in} - T_\mathrm{water,out}`);
    expect(f).toContain(String.raw`\text{approach} &= T_\mathrm{water,out} - T_\mathrm{wb,in}`);
    expect(f).toContain(String.raw`Q &= L\, \mathrm{cp}_L\, \text{range}`);
    expect(ENGINE_CPP).toContain('kpis_["Q_kW"]          = L_in * cpL * range / 1000.0;');
    expect(ENGINE_CPP).toContain('kpis_["approach_K"]    = T_out - T_wb;');
  });

  it("names the engine's two specification modes and the either/or between them", () => {
    const body = stepText(2);
    expect(body).toContain("rating");
    expect(body).toContain("design");
    expect(body).toContain("exactly one may be declared");
    expect(body).toContain("merkelNumber");
    expect(body).toContain("T_water_out");
    expect(ENGINE_CPP).toContain("specify EXACTLY ONE of");
  });

  it("defines L as the engine forms it: the condensable of the hot-water stream", () => {
    expect(prose(step(2).where!.find((w) => w.sym === "L")!.means)).toContain("condensable");
    expect(ENGINE_CPP).toContain("const scalar L_in  = F_L * zW[iW] * Mv;");
  });
});

describe("the wet bulb, as the engine computes it", () => {
  it("is the adiabatic-saturation balance, humid heat at the inlet humidity", () => {
    const s = step(3);
    expect(s.formula).toContain(String.raw`(c_\mathrm{pc} + Y_\mathrm{in}\, c_\mathrm{pv})`);
    expect(s.formula).toContain(String.raw`\lambda(T_\mathrm{wb,in})`);
    expect(PSY_H).toContain("- (cpc + Y * cpv) * (T - Twb) / lam;");
    //  W1c: the package's vapour less liquid, never the record's correlation.
    expect(PSY_H).toContain("const scalar lam = latentHeat(thermo, iMoist, yGas, Twb, P);");
    expect(PSY_H).toContain("return thermo.latentHeat(iMoist, T, P, y)");
    expect(PSY_H).not.toContain("Hvap_latent");
    expect(stepText(3)).toContain("less that of the pure liquid, both from the thermodynamic package");
    expect(prose(s.where!.find((w) => w.sym === "\\lambda")!.means)).not.toContain("component record");
  });

  it("keeps the wet bulb and adiabatic saturation apart (C150 R15)", () => {
    const body = stepText(3);
    expect(body).toContain("not the same quantity");
    expect(body).toContain("adiabatic-saturation temperature of the inlet air");
    expect(body).toContain("The engine computes no Lewis factor here");
    expect(body).toContain("The dry-bulb temperature is not the limit");
  });

  it("states the bracket, the tolerance and where the heat capacities are taken", () => {
    const body = stepText(3);
    expect(body).toContain("273.65 K");
    expect(PSY_H).toContain("scalar lo = 273.65, hi = T;");
    expect(body).toContain("mean of the two inlet temperatures");
    expect(ENGINE_CPP).toContain("const scalar Tmid_air = 0.5 * (T_Gin + T_Lin);");
    expect(body).toContain("thermodynamic floor of an evaporative tower");
    expect(ENGINE_CPP).toContain("thermodynamic floor of an evaporative tower");
    expect(body).toContain("1e-4 K above it");
    expect(ENGINE_CPP).toContain("scalar lo = T_wb + 1.0e-4, hi = T_Lin - 1.0e-6;");
  });
});

describe("the enthalpy of humid air and the saturation curve", () => {
  it("prints the enthalpy as the engine evaluates it, per kg of dry air", () => {
    const f = step(4).formula!;
    expect(f).toContain(String.raw`c_\mathrm{pc}\,(T - T_0) + Y\,\bigl[\lambda_0 + c_\mathrm{pv}\,(T - T_0)\bigr]`);
    expect(f).toContain("kJ per kg dry air");
    expect(ENGINE_CPP).toContain("return cpc * (T - T0) + Y * (lam0 + cpv * (T - T0));");
    expect(ENGINE_CPP).toContain("const scalar T0   = 273.15;");
    expect(ENGINE_CPP).toContain("const scalar lam0 = psychrometry::latentHeat(thermo, iW, yAir, T0, P);");
    expect(prose(step(4).where!.find((w) => w.sym === "\\lambda_0")!.means)).toContain("the same package difference");
  });

  it("prints Dalton's saturation humidity and the limit at 0.95 P", () => {
    expect(step(4).formula).toContain(String.raw`\frac{M_v}{M_c} \cdot \frac{P_\mathrm{sat}(T)}{P - P_\mathrm{sat}(T)}`);
    expect(PSY_H).toContain("return (Mv / Mc) * pv / (P - pv);");
    expect(stepText(4)).toContain("0.95 of the total pressure");
    expect(PSY_H).toContain("pv >= 0.95 * P");
    expect(ENGINE_CPP).toContain("inlet is too hot for an evaporative tower");
  });

  it("says the dry gas is the whole mixture but the condensable", () => {
    expect(stepText(4)).toContain("every component of the air stream other than the condensable");
    expect(ENGINE_CPP).toContain("THE DRY GAS IS THE WHOLE MIXTURE, NOT ITS MAJORITY");
  });
});

describe("the enthalpy driving force", () => {
  it("prints the balance over dV and names the lumping an assumption", () => {
    const s = step(5);
    expect(s.formula).toContain(String.raw`L\, \mathrm{cp}_L\, \mathrm{d}T = G\, \mathrm{d}h = K a\, \bigl(h^*(T) - h\bigr)\, \mathrm{d}V`);
    const body = stepText(5);
    expect(body).toContain("Lewis factor of one");
    expect(body).toContain("an assumption and not a derivation");
    //  The Lewis range is the unit's own, not this page's.
    expect(body).toContain("0.87");
    expect(ENGINE_H).toContain("0.87");
    expect(prose(limit("lewis-one").body)).toContain("0.87");
  });

  it("says the driving force at the wet bulb is small and not zero, with the identity", () => {
    const note = prose(step(5).note!);
    expect(note).toContain("small and not exactly zero");
    expect(note).toContain("\\lambda_0 + c_\\mathrm{pv}(T_\\mathrm{wb,in} - T_0) - \\lambda(T_\\mathrm{wb,in})");
  });
});

describe("the operating line and the liquid-to-gas ratio", () => {
  it("prints the line with its slope (L/G) cp_L", () => {
    expect(step(6).formula).toContain(String.raw`h_\mathrm{in} + \frac{L\, \mathrm{cp}_L}{G}\,(T - T_\mathrm{water,out})`);
    expect(ENGINE_CPP).toContain("hStar(T) - (h1 + LG * cpL * (T - T_out))");
    expect(stepText(6)).toContain("not itself the slope");
  });

  it("says where cp_L is taken: the hot-water inlet and a fixed 25 °C", () => {
    expect(stepText(6)).toContain("fixed 25 °C that stands for the water outlet");
    expect(ENGINE_CPP).toContain("condensable.cpLiquid().Cp(0.5 * (T_Lin + T0 + 25.0))");
    expect(ENGINE_H).toContain("fixed\n        25 C surrogate");
  });

  it("describes the pinch as each mode meets it", () => {
    const body = stepText(6);
    expect(body).toContain("pinched");
    expect(ENGINE_CPP).toContain("PINCHED at L/G");
    expect(body).toContain("The engine computes no minimum air rate");
    expect(body).toContain("infinite on the pinched side");
    expect(ENGINE_CPP).toContain("if (df <= 0.0) return std::numeric_limits<scalar>::infinity();");
    expect(ENGINE_CPP).toContain("even a vanishing range");
    expect(body).toContain("no driving force at any range");
  });
});

describe("Merkel's integral, printed as the engine evaluates it", () => {
  it("carries cp_L inside the integral, not a bare dT", () => {
    const f = step(7).formula!;
    expect(f).toContain(String.raw`\mathrm{Me} = \frac{KaV}{L}`);
    expect(f).toContain(String.raw`\frac{\mathrm{cp}_L\, \mathrm{d}T}{h^*(T) - h(T)}`);
    expect(f).toContain(String.raw`\int_{T_\mathrm{out}}^{T_\mathrm{in}}`);
    expect(ENGINE_H).toContain("INT_{T_out}^{T_in}  cpL dT / (h*(T) - h(T))");
  });

  it("states Simpson on 200 intervals and the four Chebyshev abscissae", () => {
    const body = stepText(7);
    expect(body).toContain("200 equal intervals");
    expect(ENGINE_CPP).toContain("constexpr int NSEG = 200;");
    expect(body).toContain("0.1, 0.4, 0.6 and 0.9");
    expect(ENGINE_CPP).toContain("for (scalar f : { 0.1, 0.4, 0.6, 0.9 })");
    expect(ENGINE_CPP).toContain("= cpL * (T_Lin - T_out) * sum / 4.0;");
    expect(body).toContain("1e-8 K");
    expect(ENGINE_CPP).toContain("(hi - lo) > 1.0e-8");
  });

  it("says the group does NOT separate Ka from V, and that no packing curve is held", () => {
    const body = stepText(7);
    expect(body).toContain("needs a packing model this engine does not have");
    expect(body).toContain("The engine carries no such curve");
  });

  it("the helper still reads the hand rule against the converged integral on the golden", () => {
    const check = chebyshevDeviation({
      merkelNumber: golden("merkelNumber"),
      merkelNumber_chebyshev4: golden("merkelNumber_chebyshev4"),
    })!;
    expect(check.nearlyExact).toBe(true);
    expect(Math.round(check.relDeviation / 1e-6)).toBe(8);
  });
});

describe("the air outlet, the evaporation and the first-law residual", () => {
  it("prints the saturated-exit closure and the evaporation from the humidity gain", () => {
    const f = step(8).formula!;
    expect(f).toContain(String.raw`h^*(T_\mathrm{air,out}) &= h_\mathrm{out}`);
    expect(f).toContain(String.raw`E &= G\,(Y_\mathrm{out} - Y_\mathrm{in})`);
    expect(ENGINE_CPP).toContain("scalar taLo = T_wb, taHi = T_Lin + 20.0;");
    expect(ENGINE_CPP).toContain("const scalar evap_kg = G_dry * (Y2 - Y1);");
    expect(ENGINE_CPP).toContain('kpis_["makeup_kg_s"]   = evap_kg;');
    expect(stepText(8)).toContain("20 K above the hot-water temperature");
  });

  it("does not let the mass correction stand for an energy check (C150 R15)", () => {
    const body = stepText(8);
    expect(body).toContain("an identity and not a check");
    expect(body).toContain("H_closure_gap_kW");
    expect(step(8).formula).toContain(String.raw`\Delta H &= -E\, \mathrm{cp}_L\,(T_\mathrm{water,out} - T_0)`);
    expect(prose(limit("constant-water-flow").body)).toContain("does not close the energy balance");
    expect(ENGINE_CPP).toContain('kpis_["H_closure_gap_kW"]');
    expect(ENGINE_CPP).toContain("(L_in - evap_kg) * cpL * (T_out - T0) + G_dry * h2");
    expect(ENGINE_CPP).toContain("boundary balance of the four published streams");
  });

  it("does not claim a comparison the engine cannot make", () => {
    expect(stepText(8)).toContain("the engine implements Merkel's method only");
    expect(stepText(8)).toContain("comparison is not available here");
  });
});

describe("the assumptions, each one the engine's own", () => {
  it("names the three hypotheses the engine announces, plus the cp one", () => {
    const body = stepText(9);
    expect(body).toContain("The Lewis factor is one");
    expect(body).toContain("The water flow is constant inside the integral");
    expect(body).toContain("The exit air is saturated");
    expect(body).toContain("specific heats are evaluated once");
    expect(body).toContain("fixed 25 °C");
    expect(ENGINE_H).toContain("Lewis factor = 1");
    expect(ENGINE_H).toContain("NEGLECTED");
    expect(ENGINE_H).toContain("exit air is assumed SATURATED");
    expect(ENGINE_H).toContain("evaluated ONCE and");
    expect(ENGINE_H).toContain("mean of the two INLETS");
  });
});

describe("the limits carry the absences, each one checked against the engine", () => {
  it("keeps every limit id, and titles them as plain statements", () => {
    const ids = MERKEL_LIMITS.map((l) => l.id);
    for (const id of ["lewis-one", "constant-water-flow", "saturated-exit-air",
      "no-packing-model", "water-losses", "one-dimensional-counterflow"])
      expect(ids, `limit ${id} went missing`).toContain(id);
  });

  it("says KaV/L is DECLARED, not predicted, and the engine agrees", () => {
    const l = limit("no-packing-model");
    expect(l.title).toContain("Declared tower characteristic KaV/L");
    expect(prose(l.body)).toContain("no packing-characteristic correlation");
    //  The narrow, checkable half of that claim: the unit reads a Merkel
    //  number and a target temperature out of operation{}, and nothing about
    //  a fill, an area or a coefficient.
    const reads = [...ENGINE_CPP.matchAll(/lookupScalar\("([A-Za-z_]+)"/g)]
      .map((m) => m[1]);
    expect(reads).toContain("merkelNumber");
    for (const invented of ["Ka", "packingHeight", "fillArea", "area", "volume"])
      expect(reads, `the unit now reads ${invented}: the limit is stale`)
        .not.toContain(invented);
  });

  it("says fan power and pressure drop are absent", () => {
    const body = prose(limit("no-packing-model").body);
    expect(body).toContain("fan power");
    expect(body).toContain("pressure drop");
  });

  it("says make-up here is evaporation ALONE, and calls it a lower bound", () => {
    const l = limit("water-losses");
    expect(prose(l.title)).toContain("evaporation only");
    const body = prose(l.body);
    expect(body).toContain("drift");
    expect(body).toContain("blowdown");
    expect(body).toContain("lower bound");
    expect(ENGINE_CPP).toContain("drift/blowdown not modelled");
  });

  it("keeps the saturated-exit closure attached to the number it produces", () => {
    expect(prose(limit("saturated-exit-air").body))
      .toContain("The evaporation, hence the make-up, is computed from it");
  });

  it("names the geometry it never had: counter-current, 1-D, steady", () => {
    const body = prose(limit("one-dimensional-counterflow").body);
    expect(body).toContain("no crossflow tower");
    expect(body).toContain("no transients");
    expect(body).toContain("recirculation");
  });
});

describe("the page reads the published profile, and computes no enthalpy", () => {
  const profile: UnitProfile = {
    unit: "t", xAxis: "T_K",
    columns: {
      T_K: [300, 305, 310, 320],
      h_operating_kJ_kg: [60, 80, 100, 140],
      h_saturation_kJ_kg: [90, 95, 125, 200],
    },
  } as UnitProfile;

  it("gives the driving force at the two ends, its smallest value and the slope", () => {
    const r = readProfile(profile)!;
    expect(r.forceCold).toBe(30);
    expect(r.forceHot).toBe(60);
    expect(r.forceMin).toBe(15);
    expect(r.T_atMin).toBe(305);
    expect(r.slope).toBe(4);
    expect(r.nPoints).toBe(4);
  });

  it("is null on a missing, short or non-finite profile, never a guess", () => {
    expect(readProfile(undefined)).toBeNull();
    expect(readProfile({ ...profile, columns: { T_K: [300], h_operating_kJ_kg: [1], h_saturation_kJ_kg: [2] } } as UnitProfile)).toBeNull();
    expect(readProfile({ ...profile, columns: { ...profile.columns, h_saturation_kJ_kg: [90, NaN, 125, 200] } } as UnitProfile)).toBeNull();
  });

  it("publishes 41 points, as the chapter says", () => {
    expect(stepText(1)).toContain("41 points");
    expect(ENGINE_CPP).toContain("constexpr int NP = 41;");
  });
});

describe("the page draws the chapter in the handbook form", () => {
  it("sets the handbook form, with the opening paragraph and no lead", () => {
    expect(CODE).toContain('form: "handbook"');
    expect(CODE).toContain("question: MERKEL_OPENING");
    expect(CODE).toContain("openingNumber:");
    expect(CODE).not.toMatch(/\blead\b\s*[:,]/);
    expect(CODE).not.toContain("sections:");
    expect(CODE).not.toContain("data-waits-for-prediction");
    expect(CODE).toContain('<LessonDocument tool="merkel" doc={doc} />');
    expect((CODE.match(/<LessonDocument/g) ?? []).length, "one document for both sources").toBe(1);
  });

  it("puts the diagram and its controls before the first section's text", () => {
    const blocks = CODE.slice(CODE.indexOf("const blocks: LessonBlock[] = ["));
    expect(blocks.indexOf("bench(figure)")).toBeGreaterThan(0);
    expect(blocks.indexOf("bench(figure)")).toBeLessThan(blocks.indexOf('{ kind: "step", n: 1 }'));
    expect(CODE).toContain("<MerkelDiagram");
    expect(CODE).toContain("{controls}");
    //  The figure first on a narrow screen, the controls beside it on a wide one.
    expect(CODE).toContain('direction={{ base: "column", sm: "row-reverse" }}');
  });

  it("has one section per quantity, in the handbook's order", () => {
    const ids = [...CODE.matchAll(/section\("([a-z-]+)", (\d+)/g)].map((m) => [m[1], Number(m[2])]);
    expect(ids).toEqual([
      ["range-approach", 2], ["wet-bulb", 3], ["enthalpy", 4], ["driving-force", 5],
      ["operating-line", 6], ["merkel-integral", 7], ["air-outlet", 8], ["assumptions", 9], ["hot-day", 10],
    ]);
  });

  it("stands seven worked examples where their quantity is defined, each with its origin", () => {
    const ex = [...CODE.matchAll(/<Example n=\{(\d)\} title="([^"]+)">\s*([^\n]+)/g)];
    expect(ex.map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const m of ex) expect(m[3], `Example ${m[1]} has no origin mark`).toMatch(/liveMark\(|<OriginMark /);
    const blocks = CODE.slice(CODE.indexOf("const blocks: LessonBlock[] = ["));
    for (const [id, node] of [["range-approach", "exampleDuty"], ["wet-bulb", "exampleWetBulb"],
      ["driving-force", "exampleForce"], ["operating-line", "exampleLine"], ["merkel-integral", "exampleIntegral"],
      ["air-outlet", "exampleEvaporation"], ["hot-day", "exampleHotDay"]])
      expect(blocks).toMatch(new RegExp(`section\\("${id}", \\d+, bench\\(${node}\\)\\)`));
  });

  it("marks the recorded run with its case and engine commit, and the live run as live", () => {
    expect(CODE).toContain('{ mode: "recorded", case: hotDay.case, commit: hotDay.engineCommit }');
    expect(CODE).toContain('mode: "live", case: WITNESS_CASE');
    expect(CODE).toContain("<HotDayTable />");
  });

  it("still prints the engine's message VERBATIM", () => {
    expect(CODE).toContain("{err}");
    expect(CODE).toContain('title="The engine did not solve this construction"');
  });

  it("keeps the quoted method hypotheses and the make-up qualifier on the page", () => {
    expect(CODE).toContain("{METHOD_HYPOTHESES}");
    expect(prose(CODE)).toContain("drift and blowdown are not modelled");
  });

  it("draws the limits from the data, not a second copy", () => {
    expect(SRC).not.toContain("MERKEL_LIMITS.map");
    expect((SRC.match(/MERKEL_LIMITS/g) ?? []).length).toBe(2);   // import + doc.limits
  });
});

describe("the page as drawn, before the engine has answered", () => {
  //  A static render: no engine run has returned, which is the first paint of
  //  the page.  Nothing waits for an answer; the sections are all there.
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(OriginWordsProvider, { value: "words" }, createElement(MerkelTool))));
  const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  const h4 = [...html.matchAll(/<h4[^>]*>(.*?)<\/h4>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'"));

  it("draws the sections in order under their own titles, then Problems, then the limits", () => {
    expect(h4).toEqual([...TITLES, "Problems", "Limits and sources"]);
    expect(html).toContain("data-handbook-opening");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-lesson-anchor-tag");
    expect(html).not.toContain("data-waits-for-prediction");
    expect(text).not.toContain("In ten minutes");
  });

  it("puts the figure's caption and the controls before the first section's text", () => {
    const caption = html.indexOf("data-chart-caption");
    expect(caption).toBeGreaterThan(html.indexOf("data-handbook-opening"));
    expect(caption).toBeLessThan(html.indexOf("Upper curve: the saturation"));
    expect(html.indexOf("hot water in T")).toBeLessThan(html.indexOf("Upper curve: the saturation"));
  });

  it("gives the opening its one number from the recorded run, with its origin", () => {
    const o = html.slice(html.indexOf("data-opening-number"), html.indexOf("data-handbook-section"));
    expect(o).toContain("data-origin=\"engine\"");
    expect(o).toContain("tutorials/steady/heat/coolingTower01_merkel");
    expect(o).toMatch(/approach \d+\.\d K/);
  });

  it("draws the seven examples, each with an origin mark, and the recorded table", () => {
    for (let n = 1; n <= 7; n++) {
      const at = html.indexOf(`data-example="${n}"`);
      expect(at, `Example ${n} is not drawn`).toBeGreaterThan(0);
      expect(html.slice(at, at + 2500), `Example ${n} carries no origin`).toContain("data-origin=");
    }
    expect(text).toContain("Example 7. One tower over a range of wet-bulb temperatures");
    expect(text).toContain("K of cold water per kelvin of wet bulb");
  });

  it("every old chapter key resolves to a heading that is drawn", () => {
    const drawn = new Set(h4.map(chapterSlug));
    for (const t of [...TITLES, "Problems"]) expect(drawn.has(chapterSlug(t)), t).toBe(true);
  });
});

describe("the old chapter keys point at the new sections", () => {
  //  The table the architect enters in CHAPTER_ALIASES["merkel"]: every new
  //  key is the slug of a heading the page draws.
  const OLD: Readonly<Record<string, string>> = {
    "The question": "The Merkel diagram",
    "Try it with the engine": "The Merkel diagram",
    "Watch the tower the engine solved": "The Merkel diagram",
    "What you see": "The Merkel diagram",
    "Why it goes wrong": "Assumptions of Merkel's method as implemented",
    "Check yourself": "Problems",
    "The heat leaves as vapour, so the driving force is not a ΔT": "Enthalpy driving force",
    "The floor is the wet bulb, and the approach is what you pay for": "Wet-bulb temperature of the inlet air",
    "Range is the process's number; the tower answers with the cold end": "Range and approach",
    "The Merkel number: how much packing this duty demands": "Merkel's integral and the tower characteristic KaV/L",
    "What Merkel assumes, and where it costs you": "Assumptions of Merkel's method as implemented",
    "The hot day: the tower was sized for a wet bulb that is sometimes exceeded": "Design wet-bulb temperature and off-design operation",
  };
  it("each target is a heading of the page", () => {
    const headings = new Set([...TITLES, "Problems"]);
    const table: string[] = [];
    for (const [oldTitle, newTitle] of Object.entries(OLD)) {
      expect(headings.has(newTitle), `${newTitle} is not a heading`).toBe(true);
      table.push(`${chapterSlug(oldTitle)} -> ${chapterSlug(newTitle)}`);
    }
    expect(new Set(table).size).toBe(table.length);
    if (process.env["MERKEL_PRINT_ALIASES"]) console.log("\n" + table.join("\n"));
  });
});
