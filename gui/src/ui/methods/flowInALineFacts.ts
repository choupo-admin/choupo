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
  flowInALineFacts -- what the chapter "Flow of a fluid in a line" (tool id
  `flow-in-a-line`, family Pressure and flow; BACKLOG C674) reads from its
  engine run, and the balances the page computes itself, as pure functions so
  a test holds them without a browser.

  TWO POPULATIONS, kept apart and marked apart on the page.

  (1) ENGINE.  The worked example is a run of the bundled case
      steady/hydraulics/pipe01_water_line as shipped.  The inlet and outlet
      pressures, the three terms of the pressure drop, the density, the
      viscosity, the velocity, the Reynolds number, the friction factor and
      the head loss are kpis of its pipe unit; the temperatures and enthalpy
      flows are rows of its two streams.  The page's arithmetic on them: the
      mass flow, the Reynolds number and the friction factor recomputed, each
      term of the balance per unit mass, and their sum against the pressure
      term.

  (2) PAGE.  The geometry of the example (LINE_CASE) is the case's own text,
      typed here and held to the case by the test.  The gravity flow between
      two reservoirs and the three problems are computed here on DECLARED
      numbers (flowInALineLesson.GRAVITY and LINE_PROBLEM), with the friction
      factor of gasLine.churchill, the expression the engine's pipe evaluates.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { churchill } from "./gasLine.js";
import { GRAVITY, LINE_PROBLEM } from "./flowInALineLesson.js";

/** The bundled witness of the worked example. */
export const LINE_WITNESS = "steady/hydraulics/pipe01_water_line";
/** The pipe unit's name in the witness's flowsheetDict (its kpi block's key). */
export const LINE_UNIT = "P1";
/** The two streams of the witness. */
export const LINE_STREAMS = { inlet: "feed", outlet: "downstream" } as const;

/** The geometry the witness declares in system/flowsheetDict (held to its text by the test). */
export const LINE_CASE = {
  D: 0.1, L: 50, eps: 4.6e-5, dz: 2,
  fittings: [
    { what: "90° elbow", K: 0.9, count: 2 },
    { what: "globe valve, open", K: 10, count: 1 },
  ],
} as const;

/** The standard acceleration of gravity the engine's pipe uses, m/s2. */
export const G_STANDARD = 9.80665;
/** Specific heat capacity of liquid water for the temperature rise by friction, J/(kg K).  DECLARED. */
export const CP_WATER = 4180;

export const sumK = (ks: readonly { K: number; count: number }[]): number =>
  ks.reduce((a, k) => a + k.K * k.count, 0);

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface LineFacts {
  /** engine kpis of the pipe unit */
  P_in: number | null; P_out: number | null; deltaP: number | null;
  dP_friction: number | null; dP_fittings: number | null; dP_elevation: number | null;
  rho: number | null; mu: number | null; v: number | null; Re: number | null; f: number | null;
  head_loss: number | null; regime: number | null;
  /** engine stream rows */
  T_in: number | null; T_out: number | null; H_in: number | null; H_out: number | null;
  /** PAGE arithmetic on the above and on LINE_CASE */
  mdot: number | null;        // rho v pi D^2/4, kg/s
  Re_page: number | null;     // rho v D / mu
  f_page: number | null;      // Churchill at Re_page and eps/D
  f_laminar: number | null;   // 64/Re_page, for comparison
  e_pressure: number | null;  // (P_in - P_out)/rho, J/kg
  e_elevation: number | null; // g dz, J/kg
  e_friction: number | null;  // f (L/D) v^2/2, J/kg, with the ENGINE's f
  e_fittings: number | null;  // sum K v^2/2, J/kg
  residual: number | null;    // e_pressure - (e_elevation + e_friction + e_fittings), J/kg
  sumTerms: number | null;    // dP_friction + dP_fittings + dP_elevation, Pa (engine terms summed by the page)
  dissipated: number | null;  // mdot (e_friction + e_fittings), W
  dT: number | null;          // (e_friction + e_fittings)/CP_WATER, K
  dH: number | null;          // H_in - H_out, kW (engine rows subtracted by the page)
}

/** The example out of its run (all null for a run that has not arrived). */
export function lineFacts(r: RunResult | null | undefined): LineFacts {
  const k = r?.kpis?.[LINE_UNIT];
  const st = (n: string) => r?.streams.find((x) => x.name === n);
  const g = (key: string): number | null => fin(k?.[key]);
  const P_in = g("P_in"), P_out = g("P_out"), rho = g("density"), mu = g("viscosity");
  const v = g("velocity"), f = g("frictionFactorDarcy");
  const dP_friction = g("dP_friction"), dP_fittings = g("dP_fittings"), dP_elevation = g("dP_elevation");
  const C = LINE_CASE;
  const ok = rho !== null && v !== null;
  const head = ok ? 0.5 * v! * v! : null;
  const Re_page = ok && mu !== null && mu > 0 ? rho! * v! * C.D / mu : null;
  const e_pressure = P_in !== null && P_out !== null && rho !== null ? (P_in - P_out) / rho : null;
  const e_elevation = G_STANDARD * C.dz;
  const e_friction = head !== null && f !== null ? f * (C.L / C.D) * head : null;
  const e_fittings = head !== null ? sumK(C.fittings) * head : null;
  const mdot = ok ? rho! * v! * Math.PI * C.D * C.D / 4 : null;
  const loss = e_friction !== null && e_fittings !== null ? e_friction + e_fittings : null;
  const H_in = fin(st(LINE_STREAMS.inlet)?.H_kW), H_out = fin(st(LINE_STREAMS.outlet)?.H_kW);
  return {
    P_in, P_out, deltaP: g("deltaP"), dP_friction, dP_fittings, dP_elevation,
    rho, mu, v, Re: g("reynolds"), f, head_loss: g("head_loss_m"), regime: g("regime"),
    T_in: fin(st(LINE_STREAMS.inlet)?.T), T_out: fin(st(LINE_STREAMS.outlet)?.T), H_in, H_out,
    mdot, Re_page,
    f_page: Re_page !== null ? churchill(Re_page, C.eps / C.D) : null,
    f_laminar: Re_page !== null ? 64 / Re_page : null,
    e_pressure, e_elevation: r ? e_elevation : null, e_friction, e_fittings,
    residual: e_pressure !== null && loss !== null ? e_pressure - (e_elevation + loss) : null,
    sumTerms: dP_friction !== null && dP_fittings !== null && dP_elevation !== null
      ? dP_friction + dP_fittings + dP_elevation : null,
    dissipated: mdot !== null && loss !== null ? mdot * loss : null,
    dT: loss !== null ? loss / CP_WATER : null,
    dH: H_in !== null && H_out !== null ? H_in - H_out : null,
  };
}

// ---- gravity flow between two reservoirs (section 5), the page's iteration ----

export interface GravityPass { n: number; fAssumed: number; v: number; Re: number; fNew: number }
export interface GravityFlow { passes: GravityPass[]; v: number; Re: number; f: number; Q_m3h: number; sumK: number; lost: number }

/** Successive substitution on the friction factor: v from g H = (f L/D + sum K) v^2/2,
 *  then Re and the Churchill f at that v; stopped when v changes by less than 1e-4 relative. */
export function gravityFlow(p: {
  rho: number; mu: number; H: number; L: number; D: number; eps: number;
  K: readonly { K: number; count: number }[]; f0: number;
} = GRAVITY): GravityFlow {
  const K = sumK(p.K);
  const passes: GravityPass[] = [];
  let f = p.f0, v = 0, Re = 0;
  for (let n = 1; n <= 50; n += 1) {
    const vNew = Math.sqrt(2 * G_STANDARD * p.H / (f * p.L / p.D + K));
    Re = p.rho * vNew * p.D / p.mu;
    const fNew = churchill(Re, p.eps / p.D);
    passes.push({ n, fAssumed: f, v: vNew, Re, fNew });
    const done = Math.abs(vNew - v) <= 1e-4 * vNew;
    v = vNew; f = fNew;
    if (done) break;
  }
  const last = passes[passes.length - 1]!;
  return {
    passes, v, Re, f: last.fAssumed, Q_m3h: v * Math.PI * p.D * p.D / 4 * 3600, sumK: K,
    lost: (last.fAssumed * p.L / p.D + K) * v * v / 2,
  };
}

// ---- the three problems (flowInALineLesson.LINE_PROBLEM), solved --------------

const B = LINE_PROBLEM;
const area = (D: number): number => Math.PI * D * D / 4;

/** Problem 1: laminar oil.  v m/s, Re, f, dP Pa, and the Hagen-Poiseuille dP as a check. */
export function solveLaminar(): { v: number; Re: number; f: number; dP: number; dPhp: number; dPwrong: number } {
  const o = B.oil;
  const v = o.Q / 3600 / area(o.D);
  const Re = o.rho * v * o.D / o.mu;
  const f = 64 / Re;
  return {
    v, Re, f, dP: f * (o.L / o.D) * o.rho * v * v / 2,
    dPhp: 32 * o.mu * o.L * v / (o.D * o.D),
    dPwrong: (16 / Re) * (o.L / o.D) * o.rho * v * v / 2,
  };
}

/** The water line of problems 2 and 3: v, Re, Churchill f, velocity head J/kg, mass flow kg/s. */
export function waterLine(): { v: number; Re: number; f: number; head: number; mdot: number } {
  const w = B.water;
  const v = w.Q / 3600 / area(w.D);
  const Re = w.rho * v * w.D / w.mu;
  return { v, Re, f: churchill(Re, w.eps / w.D), head: v * v / 2, mdot: w.rho * w.Q / 3600 };
}

/** Problem 2: the three terms (Pa) and the inlet pressure (Pa). */
export function solveTurbulent(): { K: number; dPf: number; dPk: number; dPz: number; dP: number; Pin: number } {
  const w = B.water, q = B.p2, l = waterLine();
  const K = q.Kelbow * q.nElbow + q.Kcheck;
  const dPf = l.f * (w.L / w.D) * w.rho * l.head;
  const dPk = K * w.rho * l.head;
  const dPz = w.rho * G_STANDARD * q.dz;
  const dP = dPf + dPk + dPz;
  return { K, dPf, dPk, dPz, dP, Pin: q.Pout * 1000 + dP };
}

/** Problem 3: the shaft work (J/kg), its two parts, the head (m), and the powers (W). */
export function solvePumped(): { K: number; lift: number; ef: number; ws: number; head: number; hydraulic: number; shaft: number } {
  const w = B.water, q = B.p2, t = B.p3, l = waterLine();
  const K = q.Kelbow * q.nElbow + q.Kcheck + t.Kentrance + t.Kexit;
  const lift = G_STANDARD * t.lift;
  const ef = (l.f * w.L / w.D + K) * l.head;
  const ws = lift + ef;
  const hydraulic = l.mdot * ws;
  return { K, lift, ef, ws, head: ws / G_STANDARD, hydraulic, shaft: hydraulic / t.eta };
}
