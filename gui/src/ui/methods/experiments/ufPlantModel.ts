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
  The plant room as a pure model (C702 slice S4).

  WHAT THIS FILE IS.  Declared arithmetic on two kinds of input: the film
  coefficient k and the gel concentration c_g, read from the recorded run of
  the engine case (ufBenchModel.ts, never typed here), and the course's
  industrial problem (PROTOCOL below: 1000 L at 5 g/L of polymer, salt from
  1000 to 20 ppm, 8 h), which are the protocol's own inputs and are marked as
  assumptions on the page.  Nothing here is physics of its own: the flux law
  J = k ln(c_g/C) is the engine's gel law (GelPolarisation.H), used by the
  page to integrate the two stages in closed arithmetic.

  WHAT THE QUADRATURE IS NOW.  The engine's own run (case diafilter05: one
  vessel concentrates and then washes) is the page's number: ufPlantLive.ts
  runs it and ufPlantEngine.ts holds its recorded trajectory.  The integration of the gel law in this file
  is a HAND CHECK, kept for two jobs: it is shown beside the engine at the
  same inputs, and a test (ufPlant.test.ts) compares the two.  Every place the
  page shows one of its values names it as the hand check beside the engine's.

  The polymer is taken as fully retained and the salt concentration as
  unchanged during the concentration stage (the protocol's Eq. 19 and the
  report's route); the washing then removes salt as exp[-(1 - R_s) n].
\*---------------------------------------------------------------------------*/

import {
  RUN, cgOverE, declaredCg, declaredK, optimumTotalTime, parabolaOptimum, plateauPoints,
  rejectionNaClPct, totalTimeFactor, type UfRun,
} from "./ufBenchModel.js";

/** The industrial problem of the protocol (the course's inputs, not engine numbers). */
export const PROTOCOL = {
  V0_L: 1000, C0_gL: 5, cs0_ppm: 1000, csf_ppm: 20, budget_h: 8, margin: 0.2,
} as const;

/** Hypothetical salt rejections of the protocol's Fig. 2 and of the report (not the case's membrane). */
export const WHAT_IF_RS: readonly number[] = [0, 0.2, 0.3, 0.6];

export interface PlantInputs {
  V0_L: number; C0_gL: number; cs0_ppm: number; csf_ppm: number; Rs: number; budget_h: number; margin: number;
  /** extra diavolumes beyond the minimum, as a safety factor (discussed, not imposed) */
  extraN: number;
}

/** The mean NaCl rejection of the engine's nine PEG points, as a fraction: the one R_s the page uses. */
export function meanSaltRejection(run: UfRun = RUN): number {
  const tmps = [...run.tmp_bar];
  const all = run.solutions.filter((s) => s.c_PEG_gL > 0).flatMap((s) => tmps.map((t) => rejectionNaClPct(s.id, t, run) ?? 0));
  return all.reduce((a, b) => a + b, 0) / all.length / 100;
}

export const defaultInputs = (run: UfRun = RUN): PlantInputs => ({ ...PROTOCOL, Rs: meanSaltRejection(run), extraN: 0 });

/** Diavolumes when the same observed rejection also held salt back while the batch was concentrated: the washing then
 *  starts from c_s0 (C_D/C_0)^R_s, by the salt balance d(c_s V) = (1 - R_s) c_s dV with the polymer fully retained. */
export const carriedDiavolumes = (i: PlantInputs, CD: number): number =>
  (Math.log(i.cs0_ppm / i.csf_ppm) + i.Rs * Math.log(CD / i.C0_gL)) / (1 - i.Rs) + i.extraN;

/** The smallest area for the time budget with that salt balance, and the C_D that gives it (golden section). */
export function carriedOptimum(i: PlantInputs, run: UfRun = RUN): { CD: number; N: number; A_m2: number; cs_ppm: number } {
  const cg = declaredCg(run), scale = (i.C0_gL * i.V0_L) / (declaredK(run) * i.budget_h);
  const A = (CD: number): number => scale * totalTimeFactor(cg, carriedDiavolumes(i, CD), i.C0_gL, CD);
  const g = (Math.sqrt(5) - 1) / 2;
  let lo = i.C0_gL, hi = 0.9 * cg;
  while (hi - lo > 1e-6 * cg) { const a = hi - g * (hi - lo), b = lo + g * (hi - lo); if (A(a) < A(b)) hi = b; else lo = a; }
  const CD = (lo + hi) / 2;
  return { CD, N: carriedDiavolumes(i, CD), A_m2: A(CD), cs_ppm: i.cs0_ppm * (CD / i.C0_gL) ** i.Rs };
}

/** Diavolumes from the two salt concentrations and the observed rejection (protocol Eq. 19). */
export const plantDiavolumes = (i: PlantInputs): number => Math.log(i.cs0_ppm / i.csf_ppm) / (1 - i.Rs) + i.extraN;

export type CdReading = "total" | "cgOverE" | "parabola" | "typed";

/** The concentration at which washing begins, by the reading chosen (all page arithmetic on the case's k, c_g). */
export function chooseCD(reading: CdReading, i: PlantInputs, typed: number, run: UfRun = RUN): number {
  const cg = declaredCg(run);
  switch (reading) {
    case "total": return optimumTotalTime(cg, plantDiavolumes(i), i.C0_gL);
    case "cgOverE": return Math.max(cgOverE(cg), i.C0_gL);
    case "parabola": return parabolaOptimum(plateauPoints(run));
    default: return typed;
  }
}

export interface PlantPlan {
  N: number; CD: number; m_g: number; Vr_L: number; VCF: number;
  /** area for exactly the time budget, and the area built (with the margin) */
  A_req_m2: number; A_m2: number;
  t_conc_h: number; t_DF_h: number; t_total_h: number;
  J0_LMH: number; JD_LMH: number;
  /** permeate removed in the concentration stage, and diafiltrate fed, L */
  permeate_conc_L: number; water_L: number;
}

/** Times at a given area (m2): the two stages, from the integral of the gel law. */
export function timesAtArea(i: PlantInputs, CD: number, A: number, run: UfRun = RUN): { t_conc_h: number; t_DF_h: number } {
  const k = declaredK(run), cg = declaredCg(run), N = plantDiavolumes(i), m = i.C0_gL * i.V0_L;
  const top = Math.max(CD, i.C0_gL);                              // a batch above C_D is not concentrated at all
  const conc = totalTimeFactor(cg, 0, i.C0_gL, top);              // N = 0: the integral alone
  const df = totalTimeFactor(cg, N, top, top);                    // C_0 = C_D: no integral, the washing term alone
  return { t_conc_h: (m / (A * k)) * conc, t_DF_h: (m / (A * k)) * df };
}

/** The whole plan: area for the budget at the chosen C_D, then the margin. */
export function plantPlan(i: PlantInputs, CD: number, run: UfRun = RUN): PlantPlan {
  const k = declaredK(run), cg = declaredCg(run), N = plantDiavolumes(i), m = i.C0_gL * i.V0_L;
  CD = Math.max(CD, i.C0_gL);
  const factor = totalTimeFactor(cg, N, i.C0_gL, CD);
  const A_req = (m * factor) / (k * i.budget_h);
  const A = A_req * (1 + i.margin);
  const Vr = m / CD;
  const t = timesAtArea(i, CD, A_req, run);
  return {
    N, CD, m_g: m, Vr_L: Vr, VCF: CD / i.C0_gL, A_req_m2: A_req, A_m2: A,
    t_conc_h: t.t_conc_h, t_DF_h: t.t_DF_h, t_total_h: t.t_conc_h + t.t_DF_h,
    J0_LMH: k * Math.log(cg / i.C0_gL), JD_LMH: k * Math.log(cg / CD),
    permeate_conc_L: i.V0_L - Vr, water_L: N * Vr,
  };
}

/** Total time (h) at a fixed area against C_D: the curve whose minimum is C*. */
export function totalTimeAtArea(i: PlantInputs, CD: number, A: number, run: UfRun = RUN): number {
  const t = timesAtArea(i, CD, A, run);
  return t.t_conc_h + t.t_DF_h;
}

export interface ProfilePoint { t_h: number; C_gL: number; V_L: number; J_LMH: number; cs_ppm: number; stage: "conc" | "DF"; }

/** V(t), C(t), J(t), salt(t) over both stages at area A: cumulative Simpson on dt = (m/(A k)) dC/(C^2 ln(cg/C)). */
export function plantProfile(i: PlantInputs, CD: number, A: number, run: UfRun = RUN, nConc = 120, nDF = 60): ProfilePoint[] {
  const k = declaredK(run), cg = declaredCg(run), N = plantDiavolumes(i), m = i.C0_gL * i.V0_L;
  const out: ProfilePoint[] = [];
  const f = (C: number): number => 1 / (C * C * Math.log(cg / C));
  let t = 0;
  const top = Math.max(CD, i.C0_gL);
  if (top > i.C0_gL) {
    let prevC = i.C0_gL;
    out.push({ t_h: 0, C_gL: prevC, V_L: m / prevC, J_LMH: k * Math.log(cg / prevC), cs_ppm: i.cs0_ppm, stage: "conc" });
    for (let s = 1; s <= nConc; s++) {
      const C = i.C0_gL + ((top - i.C0_gL) * s) / nConc;
      const h = C - prevC;
      t += ((m / (A * k)) * h * (f(prevC) + 4 * f((prevC + C) / 2) + f(C))) / 6;
      out.push({ t_h: t, C_gL: C, V_L: m / C, J_LMH: k * Math.log(cg / C), cs_ppm: i.cs0_ppm, stage: "conc" });
      prevC = C;
    }
  }
  const Vr = m / top, JD = k * Math.log(cg / top), tDF = (N * Vr) / (A * JD);
  for (let s = 0; s <= nDF; s++) {
    const n = (N * s) / nDF;
    out.push({ t_h: t + (tDF * s) / nDF, C_gL: top, V_L: Vr, J_LMH: JD, cs_ppm: i.cs0_ppm * Math.exp(-(1 - i.Rs) * n), stage: "DF" });
  }
  return out;
}

/** Salt remaining (ppm) after n diavolumes at constant volume, from the starting ppm. */
export const saltAfter = (cs0_ppm: number, Rs: number, n: number): number => cs0_ppm * Math.exp(-(1 - Rs) * n);

/** Polymer lost to the permeate when its rejection is R < 1, over a concentration by VCF and N diavolumes (Millipore TB032, p. 6). */
export const polymerLoss = (R: number, VCF: number, N: number): number => 1 - Math.exp((R - 1) * (Math.log(VCF) + N));

/** The mean-flux shortcut for the concentration time: permeate volume over area times the mean of the end fluxes. */
export function meanFluxConcentrationTime(i: PlantInputs, CD: number, A: number, run: UfRun = RUN): number {
  const k = declaredK(run), cg = declaredCg(run), m = i.C0_gL * i.V0_L;
  const Jm = (k * Math.log(cg / i.C0_gL) + k * Math.log(cg / CD)) / 2;
  return (i.V0_L - m / CD) / (A * Jm);
}

export interface SensitivityRow { Rs: number; N: number; Cstar: number; A_total_m2: number; A_cgE_m2: number; }

/** The area against the salt rejection: N moves, the optimum moves with it; beside the fixed c_g/e route. */
export function sensitivityToRs(i: PlantInputs, rs: readonly number[] = WHAT_IF_RS, run: UfRun = RUN): SensitivityRow[] {
  return rs.map((Rs) => {
    const j = { ...i, Rs };
    const N = plantDiavolumes(j);
    const Cs = chooseCD("total", j, 0, run);
    return {
      Rs, N, Cstar: Cs,
      A_total_m2: plantPlan(j, Cs, run).A_req_m2,
      A_cgE_m2: plantPlan(j, chooseCD("cgOverE", j, 0, run), run).A_req_m2,
    };
  });
}

// ---- the cost sheet ---------------------------------------------------------------------------

/** Every factor is the student's; NaN = not yet entered.  The page offers no default for any of them. */
export interface CostInputs {
  Cref_EUR: number; Aref_m2: number; n_exp: number; capitalCharge_perYr: number;
  membrane_EUR_m2: number; membraneLife_yr: number;
  Pf_bar: number; QfOverA_LMH: number; eta: number; elec_EUR_kWh: number;
  water_EUR_m3: number; labour_EUR_h: number; labour_h_cycle: number; cycles_perYr: number;
}
export const BLANK_COST: CostInputs = {
  Cref_EUR: NaN, Aref_m2: NaN, n_exp: NaN, capitalCharge_perYr: NaN, membrane_EUR_m2: NaN, membraneLife_yr: NaN,
  Pf_bar: NaN, QfOverA_LMH: NaN, eta: NaN, elec_EUR_kWh: NaN, water_EUR_m3: NaN, labour_EUR_h: NaN,
  labour_h_cycle: NaN, cycles_perYr: NaN,
};

export type CostPart = "equipment" | "membranes" | "energy" | "water" | "labour";
export interface CostSheet {
  perYear: Record<CostPart, number>; total_EUR_yr: number; kg_perYr: number; perKg: number | null;
  shares: Record<CostPart, number> | null; dominant: CostPart | null;
  pumpPower_kW: number; energy_kWh_cycle: number; water_m3_cycle: number; crossover_m2: number | null;
}

const ok = (...v: number[]): boolean => v.every((x) => Number.isFinite(x));

/** The five parts of the protocol's Q5, per year, from the plan and the student's factors.  A part whose
 *  factors are not all entered is NaN, and the total is null until every part is there. */
export function costSheet(plan: PlantPlan, c: CostInputs): CostSheet {
  const A = plan.A_m2;
  const equipment = ok(c.Cref_EUR, c.Aref_m2, c.n_exp, c.capitalCharge_perYr)
    ? c.capitalCharge_perYr * c.Cref_EUR * Math.pow(A / c.Aref_m2, c.n_exp) : NaN;
  const membranes = ok(c.membrane_EUR_m2, c.membraneLife_yr) ? (c.membrane_EUR_m2 * A) / c.membraneLife_yr : NaN;
  // kW = Q [m3/h] * dP [bar] * 1e5 / 3.6e6 / eta = Q dP / 36 / eta
  const pumpPower = ok(c.Pf_bar, c.QfOverA_LMH, c.eta) ? (((c.QfOverA_LMH * A) / 1000) * c.Pf_bar) / 36 / c.eta : NaN;
  const energyCycle = pumpPower * plan.t_total_h;
  const energy = ok(energyCycle, c.elec_EUR_kWh, c.cycles_perYr) ? energyCycle * c.elec_EUR_kWh * c.cycles_perYr : NaN;
  const waterCycle = plan.water_L / 1000;
  const water = ok(c.water_EUR_m3, c.cycles_perYr) ? waterCycle * c.water_EUR_m3 * c.cycles_perYr : NaN;
  const labour = ok(c.labour_EUR_h, c.labour_h_cycle, c.cycles_perYr) ? c.labour_EUR_h * c.labour_h_cycle * c.cycles_perYr : NaN;
  const perYear = { equipment, membranes, energy, water, labour };
  const complete = Object.values(perYear).every(Number.isFinite);
  const kg = ok(c.cycles_perYr) ? (plan.m_g / 1000) * c.cycles_perYr : NaN;
  const total = complete ? equipment + membranes + energy + water + labour : NaN;
  const parts: CostPart[] = ["equipment", "membranes", "energy", "water", "labour"];
  const dominant = complete ? parts.reduce((a, b) => (perYear[b] > perYear[a] ? b : a)) : null;
  const crossover = ok(c.Cref_EUR, c.Aref_m2, c.n_exp, c.capitalCharge_perYr, c.membrane_EUR_m2, c.membraneLife_yr) && c.n_exp < 1
    ? Math.pow((c.capitalCharge_perYr * c.Cref_EUR * Math.pow(c.Aref_m2, -c.n_exp) * c.membraneLife_yr) / c.membrane_EUR_m2, 1 / (1 - c.n_exp))
    : null;
  return {
    perYear, total_EUR_yr: total, kg_perYr: kg, perKg: complete && ok(kg) ? total / kg : null,
    shares: complete ? (Object.fromEntries(parts.map((p) => [p, perYear[p] / total])) as Record<CostPart, number>) : null,
    dominant, pumpPower_kW: pumpPower, energy_kWh_cycle: energyCycle, water_m3_cycle: waterCycle, crossover_m2: crossover,
  };
}
