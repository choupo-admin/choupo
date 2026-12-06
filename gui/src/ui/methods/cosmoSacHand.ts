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
  cosmoSacHand -- what the COSMO-SAC chapter needs beside the engine's run.

  THREE THINGS, and only the COSMO-SAC chapter imports them.

  (1) THE PROFILES, READ, NOT TYPED.  Area, volume and the 51-point
      sigma-profile of each component come from the case-local component
      record the engine reads (the `cosmo { <set> { ... } }` block).

  (2) THE HAND CALCULATION: the arithmetic of
      src/thermo/activityCoefficient/CosmoSac.cpp written out for a binary,
      so that the exchange energy, the segment activity coefficients, the two
      parts of ln gamma and the number of fixed-point sweeps can be printed.
      The engine publishes gamma and none of the intermediates; these are
      the chapter's own numbers and are marked so.

  (3) THE SCRATCH CASE the engine runs: a bundled case with its component
      list and its propsDict replaced by one scan of gamma against
      composition at a set temperature.  Nothing is written to disk.
\*---------------------------------------------------------------------------*/

/** The grid is 51 points (the engine refuses any other length); the sweep cap and
 *  the tolerance are literals of the fixed-point loop in CosmoSac.cpp. */
export const COSMO_NGRID = 51;
export const COSMO_MAX_SWEEPS = 500;
export const COSMO_TOL = 1e-8;
export const COSMO_SCAN_N = 41;
export const COSMO_SCAN_CSV = "gamma_cosmo.csv";

/** The constants of one variant, as CosmoSac.cpp holds them. */
export interface CosmoConstants {
  aEff: number; alphaP: number; cHB: number; sigmaHB: number;
  z: number; r0: number; q0: number; R: number; sigmaMin: number; dSigma: number;
}

/** The inputs from which the LVPP-HFTZVP-2018 variant forms a_eff and alpha'. */
export interface LvppInputs { rEff: number; fPol: number; eps0: number }

export interface CosmoConstantSets { c2002: CosmoConstants; lvpp: CosmoConstants; lvppInputs: LvppInputs }

const PI = 3.14159265358979323846;

/** The constants, READ from the engine source (the `constexpr scalar` lines of
 *  CosmoSac.cpp); the chapter holds no copy of a value. */
export function cosmoConstantsFrom(cpp: string): CosmoConstantSets {
  const v: Record<string, number> = {};
  for (const m of cpp.matchAll(/constexpr scalar\s+(\w+)\s*=\s*([-+\d.eE]+)\s*;/g)) v[m[1]!] = Number(m[2]);
  const need = (k: string): number => {
    const x = v[k];
    if (x === undefined || !Number.isFinite(x)) throw new Error(`CosmoSac.cpp declares no constant ${k}`);
    return x;
  };
  const common = { z: need("Z_COORD"), r0: need("R0_NORM"), q0: need("Q0_NORM"), R: need("R_GAS"),
    sigmaMin: need("SIGMA_MIN"), dSigma: need("DSIGMA") };
  const inputs: LvppInputs = { rEff: need("LVPP18_R_EFF"), fPol: need("LVPP18_F_POL"), eps0: need("EPS0") };
  const aL = PI * inputs.rEff * inputs.rEff;
  return {
    c2002: { ...common, aEff: need("A_EFF"), alphaP: need("ALPHA_P"), cHB: need("C_HB"), sigmaHB: need("SIGMA_HB") },
    lvpp: { ...common, aEff: aL, alphaP: 0.3 * inputs.fPol * Math.pow(aL, 1.5) / inputs.eps0,
      cHB: need("LVPP18_C_HB"), sigmaHB: need("LVPP18_SIGMA_HB") },
    lvppInputs: inputs,
  };
}

export interface CosmoVariant {
  id: "2002" | "lvpp";
  label: string;
  /** The bundled case the scratch copy is made from. */
  host: string;
  /** The parameter set the host's thermodynamic package names. */
  set: string;
}

export const COSMO_HOST_2002 = "props/molecular/cosmoSAC01_water_ethanol";
export const COSMO_HOST_LVPP = "props/molecular/cosmoSAC03_ethanol_water_predictive";

export const COSMO_VARIANTS: readonly CosmoVariant[] = [
  { id: "2002", label: "2002 constants", host: COSMO_HOST_2002, set: "VT2005" },
  { id: "lvpp", label: "LVPP-HFTZVP-2018", host: COSMO_HOST_LVPP, set: "LVPP-HFTZVP-2018" },
];

export interface CosmoSet { area: number; volume: number; profile: number[] }

/** One parameter set of a component record: the body of `cosmo { <set> { ... } }`. */
export function parseCosmoSet(dat: string, set: string): CosmoSet {
  const re = new RegExp(`(^|\\s)${set.replace(/[-]/g, "\\-")}\\s*\\{`, "m");
  const m = re.exec(dat.slice(dat.search(/^cosmo\s*$|^cosmo\s*\{/m)));
  if (!m) throw new Error(`the record carries no cosmo set '${set}'`);
  const from = dat.search(/^cosmo\s*$|^cosmo\s*\{/m) + m.index + m[0].length;
  let depth = 1, i = from;
  for (; i < dat.length && depth > 0; i++) {
    if (dat[i] === "{") depth++;
    else if (dat[i] === "}") depth--;
  }
  const body = dat.slice(from, i - 1);
  const num = (key: string): number => {
    const mm = new RegExp(`^\\s*${key}\\s+([-+\\d.eE]+)\\s*;`, "m").exec(body);
    if (!mm) throw new Error(`cosmo set '${set}' declares no ${key}`);
    return Number(mm[1]);
  };
  const pm = /sigmaProfile\s*\(([^)]*)\)/.exec(body);
  if (!pm) throw new Error(`cosmo set '${set}' declares no sigmaProfile`);
  const profile = pm[1]!.trim().split(/\s+/).map(Number);
  if (profile.length !== COSMO_NGRID || profile.some((v) => !Number.isFinite(v)))
    throw new Error(`cosmo set '${set}': the sigmaProfile does not hold ${COSMO_NGRID} numbers`);
  return { area: num("area"), volume: num("volume"), profile };
}

export const sigmaAt = (k: CosmoConstants, m: number): number => k.sigmaMin + k.dSigma * m;

/** Exchange energy of a segment pair, kcal/mol (CosmoSac.cpp, the dW_ matrix). */
export function exchangeEnergy(k: CosmoConstants, sm: number, sn: number): number {
  const acc = Math.max(sm, sn), don = Math.min(sm, sn);
  return 0.5 * k.alphaP * (sm + sn) * (sm + sn)
    + k.cHB * Math.max(0, acc - k.sigmaHB) * Math.min(0, don + k.sigmaHB);
}

export function exchangeMatrix(k: CosmoConstants): number[][] {
  const w: number[][] = [];
  for (let m = 0; m < COSMO_NGRID; m++) {
    const row: number[] = [];
    for (let n = 0; n < COSMO_NGRID; n++) row.push(exchangeEnergy(k, sigmaAt(k, m), sigmaAt(k, n)));
    w.push(row);
  }
  return w;
}

/** The damped fixed point of the segment activity coefficient: start from 1,
 *  average the new estimate with the old one half and half, stop when no
 *  value moves by 1e-8 or after 500 sweeps. */
export function segmentLnGamma(k: CosmoConstants, dW: number[][], T: number, p: readonly number[]): { lnG: number[]; sweeps: number } {
  const RT = k.R * T;
  const e = dW.map((row) => row.map((w) => Math.exp(-w / RT)));
  const G = new Array<number>(COSMO_NGRID).fill(1), Gn = new Array<number>(COSMO_NGRID).fill(1);
  let sweeps = 0;
  for (let it = 0; it < COSMO_MAX_SWEEPS; it++) {
    sweeps = it + 1;
    let maxdiff = 0;
    for (let m = 0; m < COSMO_NGRID; m++) {
      let s = 0;
      for (let n = 0; n < COSMO_NGRID; n++) s += p[n]! * G[n]! * e[m]![n]!;
      Gn[m] = 1 / s;
      maxdiff = Math.max(maxdiff, Math.abs(Gn[m]! - G[m]!));
    }
    for (let m = 0; m < COSMO_NGRID; m++) G[m] = 0.5 * (G[m]! + Gn[m]!);
    if (maxdiff < COSMO_TOL) break;
  }
  return { lnG: G.map(Math.log), sweeps };
}

export interface HandCosmo {
  r: number[]; q: number[]; l: number[];
  phiOverX: number[]; thetaOverPhi: number[];
  lnC: number[]; lnR: number[]; gamma: number[];
  /** Probability profile of the mixture and of each pure component. */
  pMix: number[]; pPure: number[][];
  lnGmix: number[]; lnGpure: number[][];
  sweepsMix: number; sweepsPure: number[];
}

/** The model of CosmoSac.cpp for a mixture of sets at T and composition x. */
export function handCosmo(k: CosmoConstants, sets: readonly CosmoSet[], T: number, x: readonly number[]): HandCosmo {
  const n = sets.length;
  const dW = exchangeMatrix(k);
  const Amix = sets.reduce((s, c, i) => s + x[i]! * c.area, 0);
  const pMix = new Array<number>(COSMO_NGRID).fill(0);
  if (Amix > 0)
    for (let g = 0; g < COSMO_NGRID; g++) {
      let acc = 0;
      for (let i = 0; i < n; i++) acc += x[i]! * sets[i]!.profile[g]!;
      pMix[g] = acc / Amix;
    }
  const mix = segmentLnGamma(k, dW, T, pMix);
  const r = sets.map((c) => c.volume / k.r0), q = sets.map((c) => c.area / k.q0);
  const l = r.map((ri, i) => 0.5 * k.z * (ri - q[i]!) - (ri - 1));
  const sumRx = r.reduce((s, v, i) => s + v * x[i]!, 0), sumQx = q.reduce((s, v, i) => s + v * x[i]!, 0);
  const sumXl = l.reduce((s, v, i) => s + v * x[i]!, 0);
  const pPure = sets.map((c) => c.profile.map((v) => v / c.area));
  const pure = pPure.map((p) => segmentLnGamma(k, dW, T, p));
  const phiOverX = r.map((ri) => (sumRx > 0 ? ri / sumRx : 0));
  const thetaOverPhi = q.map((qi, i) => (sumQx > 0 && phiOverX[i]! > 0 ? (qi / sumQx) / phiOverX[i]! : 0));
  const lnC = r.map((_, i) => (phiOverX[i]! > 0
    ? Math.log(phiOverX[i]!) + 0.5 * k.z * q[i]! * Math.log(thetaOverPhi[i]!) + l[i]! - phiOverX[i]! * sumXl
    : 0));
  const lnR = sets.map((c, i) => {
    let s = 0;
    for (let g = 0; g < COSMO_NGRID; g++) s += pPure[i]![g]! * (mix.lnG[g]! - pure[i]!.lnG[g]!);
    return s * c.area / k.aEff;
  });
  return {
    r, q, l, phiOverX, thetaOverPhi, lnC, lnR, gamma: lnC.map((c, i) => Math.exp(c + lnR[i]!)),
    pMix, pPure, lnGmix: mix.lnG, lnGpure: pure.map((p) => p.lnG),
    sweepsMix: mix.sweeps, sweepsPure: pure.map((p) => p.sweeps),
  };
}

/** The host's raw files with the component list and the propsDict replaced.
 *  Throws when the host's component line is not found: a silent miss would
 *  run the engine on the host's own list. */
export function cosmoScratchFiles(
  hostRaw: Readonly<Record<string, string>>, c1: string, c2: string, T_K: number,
): Record<string, string> {
  const thermo = hostRaw["constant/thermoPhysPropDict"];
  if (thermo === undefined) throw new Error("the host case carries no constant/thermoPhysPropDict");
  const line = /^components\s*\([^)]*\);/m;
  if (!line.test(thermo)) throw new Error("the host case: the components line was not found");
  const out: Record<string, string> = { ...hostRaw };
  out["constant/thermoPhysPropDict"] = thermo.replace(line, `components       ( ${c1}  ${c2} );`);
  out["system/propsDict"] = [
    "operations",
    "(",
    "    {",
    "        name        gamma_cosmo;",
    "        type        propertyScan1D;",
    `        vary        { variable x[${c1}];  from 0.0;  to 1.0;  n ${COSMO_SCAN_N}; }`,
    `        state       { T ${T_K.toFixed(2)} K;  P 1.01325 bar;  composition { ${c1} 0.5;  ${c2} 0.5; } }`,
    `        properties  ( gamma_${c1}  gamma_${c2} );`,
    `        output      { file ${COSMO_SCAN_CSV}; }`,
    "    }",
    ");",
    "",
  ].join("\n");
  return out;
}

export interface GammaScan { x: number[]; g1: number[]; g2: number[] }

/** The scan's CSV: x of the first component, gamma of each. */
export function parseGammaScan(csv: string | undefined): GammaScan | null {
  if (!csv) return null;
  const rows = csv.trim().split("\n").slice(1).map((ln) => ln.split(",").map(Number));
  const ok = rows.filter((r) => r.length >= 3 && r.every((v) => Number.isFinite(v)));
  if (ok.length < 2) return null;
  return { x: ok.map((r) => r[0]!), g1: ok.map((r) => r[1]!), g2: ok.map((r) => r[2]!) };
}

/** The scan's row nearest to x. */
export function scanRow(s: GammaScan, x: number): number {
  let best = 0;
  s.x.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(s.x[best]! - x)) best = i; });
  return best;
}
