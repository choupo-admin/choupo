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
  twoRoots -- the algebra of ONE cubic isotherm of a pure fluid, and the
  recorded engine run it is held against, for the EduTool chapter "Roots of a
  cubic equation of state" (gui/src/ui/methods/TwoRootsTool.tsx).

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S, said once.

    ENGINE (recorded): `twoRootsRecorded.json`, written by
    `bin/curate/c547_two_roots_table.py`, which runs `choupoProps`
    (propertyScan1D in P at fixed T, pure propane, Peng-Robinson, phiPhi) and
    copies what the engine printed: the compressibility factor and molar
    volume under the VAPOUR label at every pressure, the equation of state's
    own saturation pressure (`P_bubble`), the record's vapour-pressure
    correlation (`Psat`), and the advisories the engine raised when a named
    root stopped existing.  The critical constants are the component record's.

    PAGE (live, this file): the same cubic written out for a pure fluid.  It
    is closed-form algebra with two one-dimensional bisections (the spinodal
    volumes and the equal-fugacity pressure), cheap enough to run on every
    slider move, and it is what lets the page draw the WHOLE loop -- the
    liquid branch, the unstable middle root, the areas -- of which the engine
    publishes one labelled root at a time.  The constants are the engine's
    (PR.cpp:45-46, PR.cpp:76, Constants.H:47) and tests/twoRoots.test.ts holds
    this file's vapour root, its spinodal pseudo-root and its equal-fugacity
    pressure to the recorded engine numbers.

  The Peng-Robinson forms are the engine's own (CubicEoS.H: the cubic in Z,
  ln phi, the isotherm test beta = h(u)), restricted to one component.
\*---------------------------------------------------------------------------*/

import recorded from "./twoRootsRecorded.json";

// ---- the record ---------------------------------------------------------------------

export interface FluidRecord {
  name: string; Tc_K: number; Pc_Pa: number; omega: number; source: string;
  /** The record's vapour-pressure model word and the window it was fitted on. */
  PsatModel: string; PsatRange_K: [number, number];
}
export interface IsoPoint { P_Pa: number; Z: number; v_m3mol: number }
export interface IsothermRecord {
  T_K: number;
  /** The equation of state's own saturation pressure (equal fugacities); null above T_c. */
  P_bubble_Pa: number | null;
  /** The component record's vapour-pressure correlation; null where the engine did not print it. */
  Psat_corr_Pa: number | null;
  /** The engine's pseudo-root advisories of this run, verbatim, in the order printed. */
  advisories: string[];
  points: IsoPoint[];
}
export interface TwoRootsRecord {
  /** The name of the scratch case the recording script wrote, and the commit the engine's banner printed. */
  case: string; engineCommit: string;
  eos: string; fluid: FluidRecord; isotherms: IsothermRecord[];
}

export const RECORD = recorded as unknown as TwoRootsRecord;
export const FLUID: FluidRecord = RECORD.fluid;
export const ISOTHERM_TEMPERATURES: readonly number[] = RECORD.isotherms.map((i) => i.T_K);

export function isothermRecord(T_K: number): IsothermRecord {
  const r = RECORD.isotherms.find((i) => i.T_K === T_K);
  if (!r) throw new Error(`twoRoots: no recorded isotherm at ${T_K} K`);
  return r;
}

/** The points of a live `propertyScan1D` in P (columns P, Z, v_molar), as the
 *  engine wrote them; null when the text is not such a table. */
export function parseIsothermCsv(csv: string): IsoPoint[] | null {
  const lines = csv.trim().split(/\r?\n/);
  const head = (lines[0] ?? "").split(",").map((h) => h.trim());
  const iP = head.indexOf("P"), iZ = head.indexOf("Z"), iV = head.indexOf("v_molar");
  if (iP < 0 || iZ < 0 || iV < 0) return null;
  const out: IsoPoint[] = [];
  for (const line of lines.slice(1)) {
    const c = line.split(",").map(Number);
    const p = { P_Pa: c[iP]!, Z: c[iZ]!, v_m3mol: c[iV]! };
    if (!Number.isFinite(p.P_Pa) || !Number.isFinite(p.Z) || !Number.isFinite(p.v_m3mol)) return null;
    out.push(p);
  }
  return out.length > 0 ? out : null;
}

// ---- Peng-Robinson for one component (the engine's constants) -------------------------

/** Constants.H:47. */
export const R_GAS = 8.314462618;
/** PR.cpp:45-46. */
export const OMEGA_A = 0.45724;
export const OMEGA_B = 0.07780;
const EPS = 1 - Math.SQRT2;
const SIG = 1 + Math.SQRT2;

export interface Cubic { T: number; a: number; b: number; beta: number }

/** a(T) and b of the pure fluid; kappa is the 1976 polynomial (PR.cpp:76). */
export function cubicAt(T: number, f: FluidRecord = FLUID): Cubic {
  const kappa = 0.37464 + 1.54226 * f.omega - 0.26992 * f.omega * f.omega;
  const s = 1 + kappa * (1 - Math.sqrt(T / f.Tc_K));
  const a = OMEGA_A * R_GAS * R_GAS * f.Tc_K * f.Tc_K / f.Pc_Pa * s * s;
  const b = OMEGA_B * R_GAS * f.Tc_K / f.Pc_Pa;
  return { T, a, b, beta: a / (b * R_GAS * T) };
}

/** The isotherm P(v), v > b. */
export function pressure(c: Cubic, v: number): number {
  return R_GAS * c.T / (v - c.b) - c.a / (v * v + 2 * c.b * v - c.b * c.b);
}

export const AofP = (c: Cubic, P: number): number => c.a * P / (R_GAS * c.T) ** 2;
export const BofP = (c: Cubic, P: number): number => c.b * P / (R_GAS * c.T);

/** h(u) of the engine's isotherm test: dP/dv = 0 reads beta = h(u), u = v/b. */
export function hOfU(u: number): number {
  const num = (u + EPS) ** 2 * (u + SIG) ** 2;
  return num / ((2 * u + EPS + SIG) * (u - 1) ** 2);
}

/** The critical point of the cubic in (u, beta): the minimum of h on u > 1. */
export function criticalOfCubic(): { u_c: number; beta_c: number } {
  let lo = 1 + 1e-9, hi = 50;
  const gr = 0.5 * (Math.sqrt(5) - 1);
  for (let it = 0; it < 200 && hi - lo > 1e-13 * hi; ++it) {
    const x1 = hi - gr * (hi - lo), x2 = lo + gr * (hi - lo);
    if (hOfU(x1) < hOfU(x2)) hi = x2; else lo = x1;
  }
  const u_c = 0.5 * (lo + hi);
  return { u_c, beta_c: hOfU(u_c) };
}

export interface Spinodals {
  /** Liquid spinodal: the least volume at which dP/dv = 0 (the minimum of the loop). */
  vL: number; PL: number;
  /** Vapour spinodal: the maximum of the loop. */
  vV: number; PV: number;
}

function bisect(f: (x: number) => number, a: number, b: number): number {
  let fa = f(a);
  for (let it = 0; it < 200 && Math.abs(b - a) > 1e-14 * Math.abs(b); ++it) {
    const m = 0.5 * (a + b), fm = f(m);
    if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m;
  }
  return 0.5 * (a + b);
}

/** The two spinodals of a subcritical isotherm; null when the isotherm is monotone. */
export function spinodals(c: Cubic): Spinodals | null {
  const { u_c, beta_c } = criticalOfCubic();
  if (!(c.beta > beta_c)) return null;
  const g = (u: number): number => c.beta - hOfU(u);
  const uL = bisect(g, 1 + 1e-12, u_c);
  let top = 2 * u_c;
  while (g(top) > 0 && top < 1e12) top *= 2;
  const uV = bisect(g, u_c, top);
  const vL = uL * c.b, vV = uV * c.b;
  return { vL, PL: pressure(c, vL), vV, PV: pressure(c, vV) };
}

/** Real roots Z > B of the cubic at (A, B), ascending.  One or three. */
export function zRoots(A: number, B: number): number[] {
  const c2 = (EPS + SIG - 1) * B - 1;
  const c1 = EPS * SIG * B * B - (EPS + SIG) * (B * B + B) + A;
  const c0 = -(EPS * SIG * (B * B * B + B * B) + A * B);
  const f = (Z: number): number => ((Z + c2) * Z + c1) * Z + c0;
  const fp = (Z: number): number => (3 * Z + 2 * c2) * Z + c1;
  const polish = (Z0: number): number => {
    let Z = Z0;
    for (let k = 0; k < 4; ++k) {
      const d = fp(Z), fz = f(Z);
      if (fz === 0 || d === 0 || !Number.isFinite(d)) break;
      const Zn = Z - fz / d;
      if (!(Math.abs(f(Zn)) < Math.abs(fz))) break;
      Z = Zn;
    }
    return Z;
  };
  const shift = -c2 / 3;
  const Q = c1 - c2 * c2 / 3;
  const Rd = 2 * c2 * c2 * c2 / 27 - c1 * c2 / 3 + c0;
  const D = Rd * Rd / 4 + Q * Q * Q / 27;
  let roots: number[];
  if (D <= 0) {
    const r3 = Math.sqrt(-(Q * Q * Q) / 27);
    const arg = r3 > 0 ? Math.min(1, Math.max(-1, -Rd / (2 * r3))) : 0;
    const ph = Math.acos(arg), m = 2 * Math.cbrt(r3);
    roots = [0, 2, 4].map((k) => polish(m * Math.cos((ph + k * Math.PI) / 3) + shift));
  } else {
    const s = Math.sqrt(D);
    roots = [polish(Math.cbrt(-Rd / 2 + s) + Math.cbrt(-Rd / 2 - s) + shift)];
  }
  return roots.filter((z) => z > B + 1e-12).sort((x, y) => x - y);
}

/** ln of the fugacity coefficient of the pure fluid on the root Z. */
export function lnPhi(A: number, B: number, Z: number): number {
  return Z - 1 - Math.log(Z - B)
    - A / ((SIG - EPS) * B) * Math.log((Z + SIG * B) / (Z + EPS * B));
}

export interface Saturation { P: number; ZL: number; ZV: number; vL: number; vV: number }

/** The pressure at which the liquid and vapour roots have one fugacity; null above T_c. */
export function saturation(c: Cubic): Saturation | null {
  const sp = spinodals(c);
  if (!sp) return null;
  const d = (P: number): number => {
    const A = AofP(c, P), B = BofP(c, P), z = zRoots(A, B);
    return lnPhi(A, B, z[0]!) - lnPhi(A, B, z[z.length - 1]!);
  };
  const lo = Math.max(sp.PL, 0) + 1e-9 * sp.PV, hi = sp.PV * (1 - 1e-9);
  const P = bisect(d, lo + (hi - lo) * 1e-6, hi);
  const z = zRoots(AofP(c, P), BofP(c, P));
  const RT = R_GAS * c.T;
  const ZL = z[0]!, ZV = z[z.length - 1]!;
  return { P, ZL, ZV, vL: ZL * RT / P, vV: ZV * RT / P };
}

/** The integral of P dv along the isotherm from v1 to v2, in closed form. */
export function integralPdv(c: Cubic, v1: number, v2: number): number {
  const F = (v: number): number => R_GAS * c.T * Math.log(v - c.b)
    - c.a / ((SIG - EPS) * c.b) * Math.log((v + EPS * c.b) / (v + SIG * c.b));
  return F(v2) - F(v1);
}

/** The two areas the tie line at P cuts from the loop (J/mol), each positive
 *  when the isotherm is on the expected side.  They are equal at saturation. */
export function loopAreas(c: Cubic, P: number): { below: number; above: number; vMid: number } | null {
  const z = zRoots(AofP(c, P), BofP(c, P));
  if (z.length < 3) return null;
  const RT = R_GAS * c.T;
  const [vL, vM, vV] = z.map((x) => x * RT / P) as [number, number, number];
  return {
    below: P * (vM - vL) - integralPdv(c, vL, vM),
    above: integralPdv(c, vM, vV) - P * (vV - vM),
    vMid: vM,
  };
}

/** The page's statement of the engine's root picker for one labelled phase
 *  (CubicEoS.cpp, pickRoot): three roots, the liquid is the smallest and the
 *  vapour the largest; one root on the other phase's side, the labelled
 *  phase's SPINODAL volume is returned as a pseudo-root. */
export function labelledRoot(c: Cubic, P: number, liquid: boolean): { Z: number; pseudo: boolean } {
  const A = AofP(c, P), B = BofP(c, P), z = zRoots(A, B);
  if (z.length >= 3) return { Z: liquid ? z[0]! : z[z.length - 1]!, pseudo: false };
  const Z1 = z[0]!;
  const sp = spinodals(c);
  if (!sp) return { Z: Z1, pseudo: false };
  const liquidLike = Z1 / B < criticalOfCubic().u_c;
  if (liquid === liquidLike) return { Z: Z1, pseudo: false };
  return { Z: B * (liquid ? sp.vL : sp.vV) / c.b, pseudo: true };
}

export type StateKind = "stable liquid" | "stable vapour" | "superheated liquid (metastable)"
  | "subcooled vapour (metastable)" | "unstable" | "supercritical";

/** What the state (T, v) on this isotherm is. */
export function stateKind(c: Cubic, v: number): StateKind {
  const sp = spinodals(c), sat = saturation(c);
  if (!sp || !sat) return "supercritical";
  if (v <= sat.vL) return "stable liquid";
  if (v < sp.vL) return "superheated liquid (metastable)";
  if (v <= sp.vV) return "unstable";
  if (v < sat.vV) return "subcooled vapour (metastable)";
  return "stable vapour";
}

/** Sample the isotherm on a logarithmic volume grid from just above b. */
export function isothermCurve(c: Cubic, vMax: number, n = 400): { v: number; P: number }[] {
  const v0 = c.b * 1.08;
  const out: { v: number; P: number }[] = [];
  for (let i = 0; i < n; ++i) {
    const v = v0 * (vMax / v0) ** (i / (n - 1));
    out.push({ v, P: pressure(c, v) });
  }
  return out;
}
