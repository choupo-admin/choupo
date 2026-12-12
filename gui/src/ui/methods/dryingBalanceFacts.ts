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
  dryingBalanceFacts -- what the chapter "Moisture and heat balances of a
  dryer" (tool id `drying-balance`, Drying family; BACKLOG C668) reads from
  its engine run, and the balances the page computes itself, as pure
  functions so a test holds them without a browser.

  TWO POPULATIONS, kept apart and marked apart on the page.

  (1) ENGINE.  The convective route of the worked example is a run of the
      bundled case steady/drying/solidDryer01_sugar as shipped.  Every X, the
      water removed, the product flow, the temperatures and the four enthalpy
      flows are kpis or stream rows of that run.  The page's arithmetic on
      them is limited to: the dry-solid flow from the product flow and its
      moisture; the dry-gas flow and the humidity ratio of a gas stream from
      its molar flow, its mole fractions and the molar masses below; the two
      sides of the water balance; the sum of the enthalpy flows.

  (2) PAGE.  The gas-heater duty of the convective route, the whole of the
      contact route under vacuum and the four problems are balances this file
      computes on DECLARED constants (DECLARED below, each shown on the page
      with its value).  The engine has neither a contact dryer nor a vacuum
      dryer (C664 requests the unit); nothing here pretends to be one.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { dryFromWet } from "./dryingBalance.js";
import { BALANCE_PROBLEM } from "./dryingBalanceLesson.js";

/** The bundled witness of the convective route. */
export const BALANCE_WITNESS = "steady/drying/solidDryer01_sugar";
/** The unit's name in the witness's flowsheetDict (its kpi block's key). */
export const BALANCE_UNIT = "solidDryer";
/** The four streams of the witness, by the names its flowsheetDict gives them. */
export const BALANCE_STREAMS = { wetSolid: "wetSolid", hotAir: "hotAir", drySolid: "drySolid", exhaust: "humidExhaust" } as const;

/** Molar masses, kg/kmol, for the conversion of a gas stream's molar flow to
 *  a dry-gas mass flow and a humidity ratio.  PAGE constants. */
export const MOLAR_MASS: Readonly<Record<string, number>> = {
  water: 18.015, N2: 28.013, O2: 31.999, Ar: 39.948,
};

/** The constants the page's own balances use; each is shown where it is used. */
export const DECLARED = {
  /** ambient temperature at which the air reaches the heater, K */
  T0: 293.15,
  /** specific heat capacities, kJ/(kg K): dry air, water vapour, liquid water, dry sucrose */
  cAir: 1.005, cVapour: 1.88, cWater: 4.18, cSolid: 1.25,
  /** the vacuum chamber of the contact route: pressure, kPa; saturation
   *  temperature of water there, K; its latent heat there, kJ/kg */
  P: 20, Tsat: 333.21, lambda: 2357.5,
} as const;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface GasSide {
  /** dry-gas flow, kg/s, and humidity ratio, kg vapour/kg dry gas (page arithmetic on the stream) */
  G: number | null; Y: number | null; T: number | null; H_kW: number | null;
}

/** A gas stream as dry gas and humidity ratio: its molar flow split by its
 *  mole fractions and weighed by MOLAR_MASS.  Null when the stream is absent
 *  or carries a component this file has no molar mass for. */
export function gasSide(r: RunResult | null | undefined, name: string): GasSide {
  const s = r?.streams.find((x) => x.name === name);
  if (!s) return { G: null, Y: null, T: null, H_kW: null };
  let dry = 0, vap = 0, ok = true;
  for (const [c, x] of Object.entries(s.composition ?? {})) {
    const M = MOLAR_MASS[c];
    if (M === undefined) { if (x > 0) ok = false; continue; }
    if (c === "water") vap += s.F * x * M; else dry += s.F * x * M;
  }
  const good = ok && dry > 0;
  return { G: good ? dry : null, Y: good ? vap / dry : null, T: fin(s.T), H_kW: fin(s.H_kW) };
}

export interface ConvectiveFacts {
  /** engine kpis */
  X_in: number | null; X_out: number | null; X_eq: number | null;
  waterRemoved: number | null; productFlow: number | null;
  T_out: number | null; T_wb: number | null;
  /** engine stream rows */
  T_feed: number | null; H_wetSolid: number | null; H_drySolid: number | null;
  gasIn: GasSide; gasOut: GasSide;
  /** PAGE arithmetic on the above */
  m_s: number | null;          // dry solid, kg/s = productFlow / (1 + X_out)
  solidSide: number | null;    // m_s (X_in - X_out), kg/s
  gasSideWater: number | null; // G (Y_out - Y_in), kg/s
  enthalpyResidual: number | null; // sum of the feeds' H_kW less the products', kW
}

/** The convective route out of its run (all null for a run that has not arrived). */
export function convectiveFacts(r: RunResult | null | undefined): ConvectiveFacts {
  const k = r?.kpis?.[BALANCE_UNIT];
  const st = (n: string) => r?.streams.find((x) => x.name === n);
  const X_in = fin(k?.["X_initial"]), X_out = fin(k?.["X_final"]);
  const productFlow = fin(k?.["drySolid_flow"]);
  const gasIn = gasSide(r, BALANCE_STREAMS.hotAir), gasOut = gasSide(r, BALANCE_STREAMS.exhaust);
  const m_s = productFlow !== null && X_out !== null ? productFlow / (1 + X_out) : null;
  const H_wetSolid = fin(st(BALANCE_STREAMS.wetSolid)?.H_kW), H_drySolid = fin(st(BALANCE_STREAMS.drySolid)?.H_kW);
  const hs = [H_wetSolid, gasIn.H_kW, H_drySolid, gasOut.H_kW];
  return {
    X_in, X_out, X_eq: fin(k?.["X_equilibrium"]),
    waterRemoved: fin(k?.["water_removed"]), productFlow,
    T_out: fin(k?.["T_out"]), T_wb: fin(k?.["T_wetbulb"]),
    T_feed: fin(st(BALANCE_STREAMS.wetSolid)?.T), H_wetSolid, H_drySolid, gasIn, gasOut,
    m_s,
    solidSide: m_s !== null && X_in !== null && X_out !== null ? m_s * (X_in - X_out) : null,
    gasSideWater: gasIn.G !== null && gasIn.Y !== null && gasOut.Y !== null ? gasIn.G * (gasOut.Y - gasIn.Y) : null,
    enthalpyResidual: hs.every((h) => h !== null) ? (hs[0]! + hs[1]!) - (hs[2]! + hs[3]!) : null,
  };
}

export interface HeaterDuty { cH: number; Q: number; perKg: number }

/** PAGE: the duty of a heater that brings the engine's air from DECLARED.T0
 *  to its inlet temperature, Q_h = G c_H (T_in - T_0), and the heat per kg of
 *  water evaporated.  Null until the run has arrived. */
export function heaterDuty(f: ConvectiveFacts): HeaterDuty | null {
  const { G, Y, T } = f.gasIn;
  if (G === null || Y === null || T === null || f.waterRemoved === null || f.waterRemoved <= 0) return null;
  const cH = DECLARED.cAir + Y * DECLARED.cVapour;
  const Q = G * cH * (T - DECLARED.T0);
  return { cH, Q, perKg: Q / f.waterRemoved };
}

export interface ContactRoute {
  m_w: number;       // water removed = condensate, kg/s
  latent: number;    // m_w lambda, kW  (= condenser duty)
  sensible: number;  // m_s (c_s + X_in c_w)(T_e - T_f), kW
  Q: number;         // heat through the wall, kW
  perKg: number;     // kJ per kg of water
}

/** PAGE: the same solid and the same two moisture contents through a contact
 *  dryer under vacuum at DECLARED.P.  The duty (m_s, X_in, X_out, T_feed) is
 *  the engine case's; every heat is this function's arithmetic. */
export function contactRoute(f: ConvectiveFacts): ContactRoute | null {
  if (f.m_s === null || f.X_in === null || f.X_out === null || f.T_feed === null) return null;
  const m_w = f.m_s * (f.X_in - f.X_out);
  if (!(m_w > 0)) return null;
  const latent = m_w * DECLARED.lambda;
  const sensible = f.m_s * (DECLARED.cSolid + f.X_in * DECLARED.cWater) * (DECLARED.Tsat - f.T_feed);
  return { m_w, latent, sensible, Q: latent + sensible, perKg: (latent + sensible) / m_w };
}

// ---- the four problems (dryingBalanceLesson.BALANCE_PROBLEM), solved ----------

const B = BALANCE_PROBLEM;

/** Problem 1: the bases, the dry solid, the water to remove, the product; flows in kg/h. */
export function solveWater(): { Xin: number; Xout: number; ms: number; mw: number; product: number; wrong: number } {
  const Xin = dryFromWet(B.wIn), Xout = dryFromWet(B.wOut);
  const ms = B.feed * (1 - B.wIn);
  const mw = ms * (Xin - Xout);
  return { Xin, Xout, ms, mw, product: B.feed - mw, wrong: B.feed * (B.wIn - B.wOut) };
}

/** Problem 2: dry air (kg/h), humid heat, heater duty (kW), heat per kg of water (kJ/kg). */
export function solveAir(): { G: number; cH: number; Q: number; perKg: number } {
  const { mw } = solveWater();
  const G = mw / (B.Yout - B.Yin);
  const cH = DECLARED.cAir + B.Yin * DECLARED.cVapour;
  const Q = G * cH * (B.Tin - B.T0) / 3600;
  return { G, cH, Q, perKg: Q * 3600 / mw };
}

/** The sensible heat of the wet feed from T_feed to `Te`, kJ/h. */
function sensibleTo(Te: number): number {
  const { ms, Xin } = solveWater();
  return ms * (B.cs + Xin * DECLARED.cWater) * (Te - B.Tfeed);
}

/** Problem 3: heat through the wall, condenser duty (kW), condensate (kg/h), heat per kg (kJ/kg). */
export function solveVacuum(): { latent: number; sensible: number; Q: number; Qc: number; condensate: number; perKg: number } {
  const { mw } = solveWater();
  const latent = mw * B.lambda / 3600, sensible = sensibleTo(B.Tsat) / 3600;
  return { latent, sensible, Q: latent + sensible, Qc: latent, condensate: mw, perKg: (latent + sensible) * 3600 / mw };
}

/** Problem 4: purge and circulation (kg/h), the heat the steam gives up (kW), the purge's latent heat (kW). */
export function solveSteam(): { purge: number; floor: number; superheat: number; Q: number; S: number; perKgWater: number; recovered: number } {
  const { mw } = solveWater();
  const floor = (mw * B.lambdaSteam + sensibleTo(B.TsatSteam)) / 3600;
  const superheat = mw * B.cv * (B.TsOut - B.TsatSteam) / 3600;
  const Q = floor + superheat;
  const S = Q * 3600 / (B.cv * (B.TsIn - B.TsOut));
  return { purge: mw, floor, superheat, Q, S, perKgWater: S / mw, recovered: mw * B.lambdaSteam / 3600 };
}
