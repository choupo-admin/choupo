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
  lavalNozzle -- the arithmetic of the chapter "Compressible flow in a nozzle
  and the steam ejector" (C673).

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The engine has no nozzle unit.
  It has an ejector unit (Theory Guide sec:ejector-unit), which prices the states
  of the real steam and is not called here: the chapter sets its stored results
  beside the perfect-gas ejector of this file (ejectorUnit.ts).  What the engine
  supplies to this file is the ideal-gas heat capacity of the
  gas: `propertyPoint` prints Cp_ig and gamma = Cp_ig / (Cp_ig - R) from the
  catalogue records, and a `propertyScan1D` in T returns Cp_ig along the
  temperature.  ENGINE_GAS below is the RECORDED run of that operation for
  the three gases of the page (air, steam, the flue gas of methane burnt in
  the stoichiometric air), a scratch case of the catalogue records on engine
  commit ENGINE_GAS_COMMIT; the page runs the same scan live in the browser
  and falls back on this record.  Every relation in this file (isentropic
  flow of a perfect gas, the normal shock, the nozzle at a back pressure, the
  one-dimensional ejector, the staged-ejector steam balance, the pump power)
  is the page's arithmetic; the engine evaluates none of these formulas.

  The heat-capacity ratio is written k, as in the Gas line chapter of the
  same family (aerodynamics texts write gamma), and the Mach number Ma.
\*---------------------------------------------------------------------------*/

/** Universal gas constant, J/(mol K): the value the engine's gamma is built with. */
export const R_GAS = 8.314462618;

// ---- the engine's record -----------------------------------------------------------

export type GasId = "air" | "steam" | "flue";

export interface GasRecord {
  readonly id: GasId;
  readonly label: string;
  /** Mole fractions, by the catalogue's component names. */
  readonly composition: Readonly<Record<string, number>>;
  /** Molar mass, kg/kmol: the mole-fraction mean of the records' MW. */
  readonly MW: number;
  /** Cp_ig, J/(mol K), at ENGINE_GAS_T, as the engine printed it. */
  readonly cp: readonly number[];
  /** gamma = Cp_ig / (Cp_ig - R), as the engine printed it. */
  readonly gamma: readonly number[];
}

/** The molar masses of the catalogue records, kg/kmol (data/standards/components/<name>.dat `MW`). */
export const RECORD_MW: Readonly<Record<string, number>> = {
  N2: 28.013, O2: 31.999, Ar: 39.948, water: 18.015, CO2: 44.010,
};

const meanMW = (x: Readonly<Record<string, number>>): number => {
  let s = 0, n = 0;
  for (const [c, f] of Object.entries(x)) { s += f * RECORD_MW[c]!; n += f; }
  return s / n;
};

/** The temperatures of the recorded run, K. */
export const ENGINE_GAS_T: readonly number[] = [300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200];
/** The engine commit of the recorded run (the banner of choupoProps). */
export const ENGINE_GAS_COMMIT = "c45cbdecd8";
/** What the recorded run was: one `propertyPoint` per gas and temperature at 101325 Pa. */
export const ENGINE_GAS_CASE = "heat capacities from the catalogue records of nitrogen, oxygen, argon, steam and carbon dioxide, "
  + "at 101325 Pa";

const AIR = { N2: 0.7808, O2: 0.2095, Ar: 0.0097 } as const;
//  CH4 + 2 O2 + 7.52 N2 -> CO2 + 2 H2O + 7.52 N2 : 1 + 2 + 7.52 = 10.52 mol of products.
const FLUE = { N2: 0.7149, CO2: 0.0950, water: 0.1901 } as const;

export const ENGINE_GAS: Readonly<Record<GasId, GasRecord>> = {
  air: {
    id: "air", label: "air", composition: AIR, MW: meanMW(AIR),
    cp: [29.139782999, 29.381008, 29.841477145, 30.45308492, 31.147725811, 31.857294304,
      32.513684885, 33.04879204, 33.394510255, 33.482734016],
    gamma: [1.39924776502, 1.39467613067, 1.38623389265, 1.37556368705, 1.36413816754,
      1.35316323579, 1.34358387746, 1.33615071895, 1.33151701856, 1.33035493326],
  },
  steam: {
    id: "steam", label: "steam", composition: { water: 1 }, MW: meanMW({ water: 1 }),
    cp: [33.673058, 34.471256, 35.39425, 36.420464, 37.528322, 38.696248, 39.902666, 41.126,
      42.344674, 43.537112],
    gamma: [1.32787551884, 1.31787010344, 1.30703574222, 1.29582516933, 1.28460678575,
      1.27366603093, 1.2632141663, 1.25340058045, 1.24432591748, 1.23605443554],
  },
  flue: {
    id: "flue", label: "flue gas of methane", composition: FLUE, MW: meanMW(FLUE),
    cp: [30.7979721118, 31.3972207176, 32.135642675, 32.9688116944, 33.8523014862,
      34.7416857608, 35.5925382286, 36.3604326, 37.0009425854, 37.4696418952],
    gamma: [1.36980270452, 1.36020230261, 1.34903655478, 1.33724121421, 1.32557424537,
      1.31461733884, 1.30480385555, 1.29645837257, 1.289839068, 1.28517960871],
  },
};

/** A table of the engine's Cp_ig against temperature (recorded or live). */
export interface CpTable { readonly T: readonly number[]; readonly cp: readonly number[] }

export const recordedCp = (gas: GasId): CpTable => ({ T: ENGINE_GAS_T, cp: ENGINE_GAS[gas].cp });

/** The columns T and Cp_ig of a live `propertyScan1D` in T; null when the text is not such a table. */
export function parseCpCsv(csv: string): CpTable | null {
  const lines = csv.trim().split(/\r?\n/);
  const head = (lines[0] ?? "").split(",").map((h) => h.trim());
  const iT = head.indexOf("T"), iC = head.indexOf("Cp_ig");
  if (iT < 0 || iC < 0) return null;
  const T: number[] = [], cp: number[] = [];
  for (const ln of lines.slice(1)) {
    const c = ln.split(",");
    const t = Number(c[iT]), v = Number(c[iC]);
    if (Number.isFinite(t) && Number.isFinite(v)) { T.push(t); cp.push(v); }
  }
  return T.length >= 2 ? { T, cp } : null;
}

/** Cp_ig at T by linear interpolation in the engine's table (the page's arithmetic). */
export function cpAt(tab: CpTable, T: number): number {
  const n = tab.T.length;
  if (T <= tab.T[0]!) return tab.cp[0]!;
  if (T >= tab.T[n - 1]!) return tab.cp[n - 1]!;
  let i = 0;
  while (tab.T[i + 1]! < T) i++;
  const f = (T - tab.T[i]!) / (tab.T[i + 1]! - tab.T[i]!);
  return tab.cp[i]! + f * (tab.cp[i + 1]! - tab.cp[i]!);
}

/** The engine's own definition: gamma = Cp_ig / (Cp_ig - R). */
export const gammaOfCp = (cp: number): number => cp / (cp - R_GAS);

/** Speed of sound of a perfect gas, m/s (MW in kg/kmol). */
export const soundSpeed = (k: number, T: number, MW: number): number =>
  Math.sqrt((k * R_GAS * T) / (MW / 1000));

/** Mass heat capacity at constant pressure of a perfect gas, J/(kg K). */
export const cpMass = (k: number, MW: number): number => (k * R_GAS) / ((k - 1) * (MW / 1000));

// ---- isentropic flow of a perfect gas ----------------------------------------------

/** T0/T at Mach number Ma. */
export const tRatio = (Ma: number, k: number): number => 1 + ((k - 1) / 2) * Ma * Ma;
/** p0/p at Mach number Ma. */
export const pRatio = (Ma: number, k: number): number => Math.pow(tRatio(Ma, k), k / (k - 1));
/** rho0/rho at Mach number Ma. */
export const rhoRatio = (Ma: number, k: number): number => Math.pow(tRatio(Ma, k), 1 / (k - 1));
/** A/A* at Mach number Ma. */
export const areaRatio = (Ma: number, k: number): number =>
  Math.pow((2 / (k + 1)) * tRatio(Ma, k), (k + 1) / (2 * (k - 1))) / Ma;
/** p* / p0, the critical pressure ratio: the throat pressure of a choked nozzle. */
export const criticalPressureRatio = (k: number): number => Math.pow(2 / (k + 1), k / (k - 1));
/** The Mach number at which an isentropic flow from rest has p/p0 = r. */
export const machFromPressure = (r: number, k: number): number =>
  Math.sqrt((2 / (k - 1)) * (Math.pow(1 / r, (k - 1) / k) - 1));
/** The choked mass-flow function: mdot sqrt(R T0 / M) / (A* p0). */
export const chokedFlowFunction = (k: number): number =>
  Math.sqrt(k) * Math.pow(2 / (k + 1), (k + 1) / (2 * (k - 1)));
/** Choked mass flow through a throat of area A (m2), kg/s (MW in kg/kmol). */
export const chokedMassFlow = (k: number, p0: number, T0: number, MW: number, A: number): number =>
  (chokedFlowFunction(k) * A * p0) / Math.sqrt((R_GAS * T0) / (MW / 1000));

/** The Mach number of area ratio A/A* >= 1 on the subsonic or the supersonic branch (bisection). */
export function machFromArea(ar: number, k: number, branch: "sub" | "sup"): number {
  if (!(ar > 1)) return 1;
  let lo = branch === "sub" ? 1e-9 : 1, hi = branch === "sub" ? 1 : 60;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    const big = areaRatio(mid, k) > ar;          // subsonic: big means Ma too small
    if (branch === "sub" ? big : !big) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

// ---- the normal shock ---------------------------------------------------------------

export interface Shock {
  /** Mach number behind the shock. */ Ma2: number;
  /** Static pressure ratio p2/p1. */ p: number;
  /** Density ratio rho2/rho1 (= V1/V2). */ rho: number;
  /** Static temperature ratio T2/T1. */ T: number;
  /** Stagnation pressure ratio p02/p01 (< 1: the loss). */ p0: number;
}

export function normalShock(Ma1: number, k: number): Shock {
  const m2 = Ma1 * Ma1;
  const Ma2 = Math.sqrt((1 + ((k - 1) / 2) * m2) / (k * m2 - (k - 1) / 2));
  const p = 1 + ((2 * k) / (k + 1)) * (m2 - 1);
  const rho = ((k + 1) * m2) / ((k - 1) * m2 + 2);
  const p0 = Math.pow(rho, k / (k - 1)) * Math.pow(1 / p, 1 / (k - 1));
  return { Ma2, p, rho, T: p / rho, p0 };
}

// ---- the converging-diverging nozzle at a back pressure ------------------------------

/** The page's nozzle: x from -0.5 (inlet) through 0 (throat) to 1 (exit), area over throat area. */
export const NOZZLE_INLET_RATIO = 3;
export const NOZZLE_X_IN = -0.5;
export function nozzleArea(x: number, exitRatio: number): number {
  if (x < 0) return 1 + (NOZZLE_INLET_RATIO - 1) * (x / NOZZLE_X_IN) ** 2;
  return 1 + (exitRatio - 1) * x * x;
}

export interface BackLimits {
  /** Exit Mach numbers of the two isentropic solutions with a sonic throat. */
  MaSub: number; MaSup: number;
  /** p_b/p_0 at which the throat just reaches Ma = 1 (subsonic everywhere else). */
  r1: number;
  /** p_b/p_0 that puts a normal shock at the exit plane. */
  r2: number;
  /** p_b/p_0 of the design condition: the supersonic jet leaves at the back pressure. */
  r3: number;
}

export function backLimits(exitRatio: number, k: number): BackLimits {
  const MaSub = machFromArea(exitRatio, k, "sub"), MaSup = machFromArea(exitRatio, k, "sup");
  const r3 = 1 / pRatio(MaSup, k);
  return { MaSub, MaSup, r1: 1 / pRatio(MaSub, k), r2: r3 * normalShock(MaSup, k).p, r3 };
}

export type Regime = "subsonic" | "shockInside" | "overexpanded" | "design" | "underexpanded";

export interface NozzleState {
  regime: Regime;
  /** Choked (sonic throat)? */ choked: boolean;
  /** Mass flow over the choked mass flow of the same reservoir. */ flow: number;
  /** Area ratio A_s/A* where the shock stands, and its position x; null without a shock inside. */
  shockArea: number | null; shockX: number | null;
  /** Mach number just ahead of the shock; null without one. */ MaShock: number | null;
  /** Exit-plane Mach number and static pressure over the reservoir pressure. */
  MaExit: number; pExit: number;
  /** Stagnation pressure at the exit over the reservoir's. */ p0Exit: number;
}

/** Exit pressure ratio p_e/p_01 with a normal shock standing at area ratio `as`. */
function exitWithShockAt(as: number, exitRatio: number, k: number): { pe: number; Ma1: number; MaE: number; p0: number } {
  const Ma1 = machFromArea(as, k, "sup");
  const p0 = as > 1 ? normalShock(Ma1, k).p0 : 1;
  //  Behind the shock the sonic area is larger by p01/p02.
  const MaE = machFromArea(exitRatio * p0, k, "sub");
  return { pe: p0 / pRatio(MaE, k), Ma1, MaE, p0 };
}

/** The state of the nozzle of exit area ratio `exitRatio` at back pressure r = p_b/p_0. */
export function nozzleState(exitRatio: number, k: number, r: number): NozzleState {
  const lim = backLimits(exitRatio, k);
  if (r >= lim.r1) {
    const MaExit = r >= 1 ? 0 : machFromPressure(r, k);
    //  The sonic area this flow would need: smaller than the throat.
    const flow = MaExit > 0 ? exitRatio / areaRatio(MaExit, k) : 0;
    return { regime: "subsonic", choked: r <= lim.r1, flow: Math.min(1, flow), shockArea: null,
      shockX: null, MaShock: null, MaExit, pExit: Math.min(1, r), p0Exit: 1 };
  }
  if (r > lim.r2) {
    let lo = 1, hi = exitRatio;                    // pe falls from r1 to r2 as the shock moves out
    for (let i = 0; i < 100; i++) {
      const mid = 0.5 * (lo + hi);
      if (exitWithShockAt(mid, exitRatio, k).pe > r) lo = mid; else hi = mid;
    }
    const as = 0.5 * (lo + hi), e = exitWithShockAt(as, exitRatio, k);
    return { regime: "shockInside", choked: true, flow: 1, shockArea: as,
      shockX: Math.sqrt((as - 1) / (exitRatio - 1)), MaShock: e.Ma1, MaExit: e.MaE, pExit: r, p0Exit: e.p0 };
  }
  const tol = 1e-3 * lim.r3;
  const regime: Regime = Math.abs(r - lim.r3) <= tol ? "design" : r > lim.r3 ? "overexpanded" : "underexpanded";
  return { regime, choked: true, flow: 1, shockArea: null, shockX: null, MaShock: null,
    MaExit: lim.MaSup, pExit: lim.r3, p0Exit: 1 };
}

export interface NozzleProfile {
  x: number[]; A: number[]; Ma: number[];
  /** p/p_0 (the reservoir's), T/T_0, V/a_0 and a/a_0 (a_0 the speed of sound at T_0). */
  p: number[]; T: number[]; V: number[]; a: number[];
}

/** The flow along the nozzle; a shock inside puts two points at its position. */
export function nozzleProfile(exitRatio: number, k: number, r: number, n = 150): NozzleProfile {
  const st = nozzleState(exitRatio, k, r);
  const out: NozzleProfile = { x: [], A: [], Ma: [], p: [], T: [], V: [], a: [] };
  const push = (x: number, Ma: number, p0: number): void => {
    const t = 1 / tRatio(Ma, k);
    out.x.push(x); out.A.push(nozzleArea(x, exitRatio)); out.Ma.push(Ma);
    out.p.push(p0 / pRatio(Ma, k)); out.T.push(t); out.a.push(Math.sqrt(t)); out.V.push(Ma * Math.sqrt(t));
  };
  //  Subsonic throughout: the flow's own sonic area is flow x throat.
  const star = st.regime === "subsonic" ? st.flow : 1;
  const xs = st.shockX;
  for (let i = 0; i <= n; i++) {
    const x = NOZZLE_X_IN + ((1 - NOZZLE_X_IN) * i) / n;
    const A = nozzleArea(x, exitRatio);
    if (star <= 0) { push(x, 0, 1); continue; }
    if (st.regime === "subsonic" || x < 0) { push(x, machFromArea(A / star, k, "sub"), 1); continue; }
    if (xs !== null && x > xs) {
      if (out.x[out.x.length - 1]! < xs) {       // the jump, drawn at the shock's own position
        push(xs, st.MaShock!, 1);
        push(xs, normalShock(st.MaShock!, k).Ma2, st.p0Exit);
      }
      push(x, machFromArea(A * st.p0Exit, k, "sub"), st.p0Exit);
      continue;
    }
    push(x, machFromArea(A, k, "sup"), 1);
  }
  return out;
}

// ---- the steam ejector: a one-dimensional model with constant-pressure mixing ---------

export interface EjectorInput {
  /** Heat-capacity ratio and molar mass (kg/kmol) of the one gas on both sides. */
  k: number; MW: number;
  /** Motive pressure and temperature, Pa and K; suction pressure and temperature. */
  Pm: number; Tm: number; Ps: number; Ts: number;
  /** Efficiencies of the motive nozzle, of the mixing (on momentum) and of the diffuser. */
  etaN: number; etaM: number; etaD: number;
}

/** The three efficiencies the page assumes (inputs of a model, not measurements). */
export const EJECTOR_ETA = { etaN: 0.95, etaM: 0.85, etaD: 0.85 } as const;

/** Velocity of the motive jet expanded to the suction pressure, m/s. */
export function motiveVelocity(e: EjectorInput): number {
  const cp = cpMass(e.k, e.MW);
  return Math.sqrt(2 * e.etaN * cp * e.Tm * (1 - Math.pow(e.Ps / e.Pm, (e.k - 1) / e.k)));
}

/** Compression ratio P_d/P_s the ejector reaches at entrainment ratio w (kg suction / kg motive). */
export function ejectorCompression(e: EjectorInput, w: number): number {
  const cp = cpMass(e.k, e.MW);
  const Vmix = (Math.sqrt(e.etaM) * motiveVelocity(e)) / (1 + w);
  const T0 = (e.Tm + w * e.Ts) / (1 + w);
  const T = T0 - (Vmix * Vmix) / (2 * cp);
  return Math.pow(1 + (e.etaD * Vmix * Vmix) / (2 * cp * T), e.k / (e.k - 1));
}

/** Entrainment ratio at which the model reaches compression ratio `cr`; null when even w = 0 cannot. */
export function ejectorEntrainment(e: EjectorInput, cr: number): number | null {
  if (!(ejectorCompression(e, 0) > cr)) return null;
  let lo = 0, hi = 1;
  while (ejectorCompression(e, hi) > cr && hi < 1e4) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = 0.5 * (lo + hi);
    if (ejectorCompression(e, mid) > cr) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export interface EjectorCurve {
  /** Entrainment ratio and discharge pressure (Pa) of the design point: the break point. */
  wDesign: number; PdCritical: number;
  /** Discharge pressure at which the model entrains nothing. */ PdZero: number;
  /** (discharge pressure Pa, entrainment ratio) of a fixed ejector at fixed motive and suction. */
  pts: (readonly [number, number])[];
}

/** A fixed ejector built for compression ratio `crDesign`: constant entrainment up to the critical
 *  discharge pressure (both streams choked), then the fall along the mixing model to zero. */
export function ejectorCurve(e: EjectorInput, crDesign: number, n = 40): EjectorCurve | null {
  const wDesign = ejectorEntrainment(e, crDesign);
  if (wDesign === null) return null;
  const PdCritical = crDesign * e.Ps, PdZero = ejectorCompression(e, 0) * e.Ps;
  const pts: (readonly [number, number])[] = [[e.Ps, wDesign], [PdCritical, wDesign]];
  for (let i = 1; i <= n; i++) {
    const Pd = PdCritical + ((PdZero - PdCritical) * i) / n;
    pts.push([Pd, i === n ? 0 : ejectorEntrainment(e, Pd / e.Ps) ?? 0]);
  }
  return { wDesign, PdCritical, PdZero, pts };
}

/** Diameter (m) of the motive nozzle's throat that passes `mdot` kg/s of choked motive gas. */
export function motiveThroatDiameter(e: EjectorInput, mdot: number): number {
  const A = mdot / chokedMassFlow(e.k, e.Pm, e.Tm, e.MW, 1);
  return Math.sqrt((4 * A) / Math.PI);
}

export interface Stage { Ps: number; Pd: number; w: number | null; load: number; steam: number }

/** N ejector stages in series from Ps to Pd at equal compression ratio.  `load` in kg/h.  With
 *  condensers every stage draws the original load (all motive steam condensed between stages: a
 *  non-condensable load); without, each stage also draws the motive steam of those before it. */
export function stagedEjectors(
  e: EjectorInput, Pd: number, N: number, load: number, condensers: boolean,
): { stages: Stage[]; steam: number | null } {
  const cr = Math.pow(Pd / e.Ps, 1 / N);
  const stages: Stage[] = [];
  let P = e.Ps, m = load, total: number | null = 0;
  for (let i = 0; i < N; i++) {
    const w = ejectorEntrainment({ ...e, Ps: P }, cr);
    const steam = w !== null && w > 0 ? m / w : NaN;
    stages.push({ Ps: P, Pd: P * cr, w, load: m, steam });
    total = total === null || !Number.isFinite(steam) ? null : total + steam;
    if (!condensers) m += steam;
    P *= cr;
  }
  return { stages, steam: total };
}

/** Shaft power (W) of a machine compressing `mdot` kg/s adiabatically from P1 to P2 at overall
 *  efficiency eta: the page's estimate for a dry vacuum pump. */
export function pumpPower(k: number, MW: number, T1: number, P1: number, P2: number, mdot: number, eta: number): number {
  return (mdot * cpMass(k, MW) * T1 * (Math.pow(P2 / P1, (k - 1) / k) - 1)) / eta;
}
