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
  pistonModel -- Experiment 1 of the page `thermo-experiments`: the adiabatic
  piston (docs/design/c679-thermo-virtual-labs.md section 5.1; BACKLOG C679).

  ONE MOLE of gas in an insulated cylinder under a piston.  The external
  pressure is changed from the gas's own pressure P1 to P_ext, in N sudden
  steps of equal pressure ratio, or reversibly.

  ENGINE.  Every state is a state the engine returns, on the property package
  of props/thermo/piston01_adiabatic_n2 (nitrogen, SRK):
    propertyPoint        (T, P)  -> H_real, S_real, v_molar
    flashSpec, pair PS   the reversible end: the entropy is kept
    flashSpec, pair PH   one sudden step against a constant external pressure
  A sudden step against a constant external pressure P2 is a closed system
  with no heat, so the first law reads u2 - u1 = -P2 (v2 - v1), that is
  u2 + P2 v2 = u1 + P2 v1.  With h = u + P v and u1 = h1 - P1 v1:
      h2 = h1 + (P2 - P1) v1                                              (E1)
  exact for any fluid.  The engine is asked for the state at (P2, h2):
  flashSpec PH with H typed.  h1 and v1 are engine numbers; the target is the
  page's arithmetic.  N steps chain E1, each step's h and v taken from the
  state the engine returned for the step before.

  FREE EXPANSION (P_ext = 0).  The gas expands into an evacuated space to a
  chosen final volume V2 = r v1: no work, no heat, u2 = u1.  The final state
  satisfies h2 = u1 + P2 V2 with P2 the pressure the gas has at V2; the page
  finds P2 by two passes of v(T2, P2) = V2 on engine states, and prints the
  residual.

  PAGE.  work received w = u2 - u1 (J/mol), entropy generated
  S_gen = s2 - s1 (J/(mol K)), u = h - P v, the constant-heat-capacity hand
  values.  Nothing here is typed from a run.

  The orchestration is separated from the browser: `engine` is an injected
  function that runs a BATCH of operations in one engine call, so a test
  hands in an ideal-gas oracle and holds the identities exactly.
\*---------------------------------------------------------------------------*/

export const PISTON_WITNESS = "props/thermo/piston01_adiabatic_n2";
export const R_GAS = 8.314462618;

/** One engine operation of the piston case. */
export type PistonOp =
  | { name: string; kind: "point"; T: number; P: number }
  | { name: string; kind: "ps"; P: number; fromT: number; fromP: number }
  | { name: string; kind: "ph"; P: number; H: number };

/** What the engine returns for an operation. */
export interface StateOut { T: number; P: number; H: number; S: number; v: number | null; Cp_ig: number | null }

export type PistonEngine = (ops: readonly PistonOp[]) => Promise<Readonly<Record<string, StateOut>>>;

/** A state with its volume: the quantities of the balances. */
export interface PistonState { T: number; P: number; H: number; S: number; v: number; u: number }

const state = (o: StateOut): PistonState => {
  if (o.v === null) throw new Error("the piston needs a molar volume of the state");
  return { T: o.T, P: o.P, H: o.H, S: o.S, v: o.v, u: o.H - o.P * o.v };
};

export type PistonSteps = 1 | 2 | 4 | 8 | "reversible";

export interface PistonSpec {
  /** K and Pa */
  T1: number; P1: number;
  /** external pressure, Pa; 0 is free expansion into an evacuated space */
  Pext: number;
  steps: 1 | 2 | 4 | 8;
  /** free expansion only: final volume over initial volume */
  volumeRatio: number;
}

export interface PistonResult {
  spec: PistonSpec;
  start: PistonState;
  /** every state of the sudden path after each step, the start first */
  path: PistonState[];
  /** the reversible path to the same final pressure; null when there is no such pressure change */
  reversible: PistonState | null;
  /** work received by the gas, J/mol: u_final - u_start */
  work: number;
  workReversible: number | null;
  /** entropy generated, J/(mol K): s_final - s_start (heat is zero) */
  Sgen: number;
  /** the first law of the last step, J/mol: u2 - u1 + P2 (v2 - v1), zero when the step closes */
  firstLawResidual: number;
  /** free expansion only: v / V2 - 1 at the converged state, and the pressure it ended at */
  volumeResidual: number | null;
  Cp_ig: number | null;
  /** constant-heat-capacity hand values (Cp_ig of the start state); null when not defined */
  handReversibleT: number | null;
  handSuddenT: number | null;
}

/** The pressures of the N steps: equal ratio from P1 to P2, the last exactly P2. */
export function stepPressures(P1: number, P2: number, n: number): number[] {
  const r = Math.pow(P2 / P1, 1 / n);
  return Array.from({ length: n }, (_, k) => (k === n - 1 ? P2 : P1 * Math.pow(r, k + 1)));
}

/** E1: the enthalpy a sudden step against a constant external pressure P2 ends at. */
export const suddenStepEnthalpy = (from: PistonState, P2: number): number => from.H + (P2 - from.P) * from.v;

/** Run one experiment: a chain of engine batches, each fed by the one before. */
export async function pistonRun(engine: PistonEngine, spec: PistonSpec): Promise<PistonResult> {
  const first = await engine([
    { name: "start", kind: "point", T: spec.T1, P: spec.P1 },
    ...(spec.Pext > 0 ? [{ name: "rev", kind: "ps", P: spec.Pext, fromT: spec.T1, fromP: spec.P1 } as PistonOp] : []),
  ]);
  const s0 = first["start"]!;
  const start = state(s0);
  const Cp = s0.Cp_ig;
  if (spec.Pext > 0) return pistonCompress(engine, spec, start, first["rev"]!, Cp);
  return pistonFree(engine, spec, start, Cp);
}

async function pistonCompress(
  engine: PistonEngine, spec: PistonSpec, start: PistonState, revOut: StateOut, Cp: number | null,
): Promise<PistonResult> {
  const Ps = stepPressures(spec.P1, spec.Pext, spec.steps);
  const path: PistonState[] = [start];
  let reversible: PistonState | null = null;
  let last = start;
  for (let k = 0; k < Ps.length; k++) {
    //  one batch per step: the engine's state at (P_k, h_k); in the first step the volume of the
    //  reversible end rides along, since it needs no other input
    const ops: PistonOp[] = [{ name: "step", kind: "ph", P: Ps[k]!, H: suddenStepEnthalpy(last, Ps[k]!) }];
    const out = await engine(ops);
    const sOut = out["step"]!;
    //  the volume of the state the step ended at, one more batch (the point needs the step's T)
    const pt = await engine([
      { name: "end", kind: "point", T: sOut.T, P: sOut.P },
      ...(k === 0 ? [{ name: "revEnd", kind: "point", T: revOut.T, P: revOut.P } as PistonOp] : []),
    ]);
    last = state(pt["end"]!);
    if (k === 0) reversible = state(pt["revEnd"]!);
    path.push(last);
  }
  const prev = path[path.length - 2]!;
  return {
    spec, start, path, reversible,
    work: last.u - start.u,
    workReversible: reversible ? reversible.u - start.u : null,
    Sgen: last.S - start.S,
    firstLawResidual: last.u - prev.u + last.P * (last.v - prev.v),
    volumeResidual: null,
    Cp_ig: Cp,
    handReversibleT: Cp !== null ? spec.T1 * Math.pow(spec.Pext / spec.P1, R_GAS / Cp) : null,
    handSuddenT: Cp !== null ? spec.T1 * (1 + (R_GAS / Cp) * (spec.Pext / spec.P1 - 1)) : null,
  };
}

async function pistonFree(
  engine: PistonEngine, spec: PistonSpec, start: PistonState, Cp: number | null,
): Promise<PistonResult> {
  const V2 = spec.volumeRatio * start.v;
  let P = start.P * start.v / V2;                       // the ideal-gas guess
  let st: PistonState = start;
  for (let pass = 0; pass < 2; pass++)
  {
    //  h2 = u1 + P2 V2: the enthalpy that goes with the pressure tried
    const H = start.u + P * V2;
    const out = (await engine([{ name: "step", kind: "ph", P, H }]))["step"]!;
    const pt = (await engine([{ name: "end", kind: "point", T: out.T, P: out.P }]))["end"]!;
    st = state(pt);
    if (pass === 0) P = P * st.v / V2;                  // v falls as P rises: the second pass
  }
  const revOut = (await engine([{ name: "rev", kind: "ps", P: st.P, fromT: spec.T1, fromP: spec.P1 }]))["rev"]!;
  const reversible = state((await engine([{ name: "revEnd", kind: "point", T: revOut.T, P: revOut.P }]))["revEnd"]!);
  return {
    spec, start, path: [start, st], reversible,
    work: st.u - start.u,
    workReversible: reversible.u - start.u,
    Sgen: st.S - start.S,
    firstLawResidual: st.u - start.u,
    volumeResidual: st.v / V2 - 1,
    Cp_ig: Cp,
    handReversibleT: null, handSuddenT: null,
  };
}

/** The ratio of the sudden work to the reversible work, when both are defined and positive. */
export const workRatio = (r: PistonResult): number | null =>
  r.workReversible !== null && r.workReversible !== 0 ? r.work / r.workReversible : null;

// ---- the engine's text: operations as a dictionary list -------------------------

/** The operations list of system/propsDict for a batch (units in the dictionary's own words). */
export function pistonOperationsText(ops: readonly PistonOp[]): string {
  const comp = "composition { N2 1; }";
  const bar = (Pa: number): string => `${(Pa / 1e5).toPrecision(12)} bar`;
  return ops.map((o) => {
    if (o.kind === "point")
      return `    { name ${o.name}; type propertyPoint; state { T ${o.T.toPrecision(12)} K; P ${bar(o.P)}; ${comp} } }`;
    if (o.kind === "ps")
      return `    { name ${o.name}; type flashSpec; ${comp} spec { pair PS; P ${bar(o.P)}; targetFrom { T ${o.fromT.toPrecision(12)} K; P ${bar(o.fromP)}; } } }`;
    return `    { name ${o.name}; type flashSpec; ${comp} spec { pair PH; P ${bar(o.P)}; H ${o.H.toPrecision(14)} J/mol; } }`;
  }).join("\n");
}

/** One operation's output out of a result's diagnostics (SI: K, Pa, J/mol, J/(mol K), m3/mol). */
export function stateOut(d: Readonly<Record<string, number>> | undefined): StateOut | null {
  if (!d) return null;
  const T = d["T"], P = d["P"];
  const H = d["H_real"] ?? d["H"], S = d["S_real"] ?? d["S"];
  if (![T, P, H, S].every((x) => typeof x === "number" && Number.isFinite(x))) return null;
  const v = d["v_molar"], cp = d["Cp_ig"];
  return { T: T!, P: P!, H: H!, S: S!, v: typeof v === "number" ? v : null, Cp_ig: typeof cp === "number" ? cp : null };
}

// ---- the cycle of problem 2: sudden up, sudden down, then cooled back ---------------

export interface CycleResult {
  up: PistonResult; down: PistonResult;
  /** J/mol, received by the gas over the two strokes */
  netWork: number;
  /** J/(mol K), the two strokes together */
  SgenStrokes: number;
  /** the temperature after the two strokes, back at the starting pressure, K */
  Tafter: number;
  /** heat that must be REMOVED (positive number) to return to T1 at P1, J/mol */
  heatRemoved: number;
  /** entropy generated by that cooling when the heat goes to surroundings at T1, J/(mol K) */
  SgenCooling: number;
  /** entropy that leaves with the heat when the surroundings are at T1, J/(mol K) */
  entropyWithHeat: number;
}

/** Compress suddenly from (T1, P1) to Phigh, release suddenly to P1, cool at P1 to T1. */
export async function pistonCycle(engine: PistonEngine, T1: number, P1: number, Phigh: number): Promise<CycleResult> {
  const up = await pistonRun(engine, { T1, P1, Pext: Phigh, steps: 1, volumeRatio: 1 });
  const top = up.path[up.path.length - 1]!;
  const down = await pistonRun(engine, { T1: top.T, P1: top.P, Pext: P1, steps: 1, volumeRatio: 1 });
  const bottom = down.path[down.path.length - 1]!;
  const ends = await engine([
    { name: "after", kind: "point", T: bottom.T, P: P1 },
    { name: "home", kind: "point", T: T1, P: P1 },
  ]);
  const after = state(ends["after"]!), home = state(ends["home"]!);
  const Q = home.H - after.H;                        // isobaric: Q = delta h, negative: removed
  const dS = home.S - after.S;
  return {
    up, down,
    netWork: up.work + down.work,
    SgenStrokes: up.Sgen + down.Sgen,
    Tafter: bottom.T,
    heatRemoved: -Q,
    entropyWithHeat: -Q / T1,
    SgenCooling: dS - Q / T1,
  };
}
