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
  unifacHand -- what the UNIFAC chapter needs beside the engine's run.

  THREE THINGS, and only the UNIFAC chapter imports them.

  (1) THE TABLES, READ, NOT TYPED.  R_k, Q_k and each subgroup's main group
      from data/standards/parameters/UNIFAC/groups.dat, a_mn from
      interactions.dat, each component's group counts from its own catalogue
      record (`groups { unifac ( ... ) }`).  They are the files the engine
      reads; the page holds no copy of a number.

  (2) THE HAND CALCULATION of the worked examples: the arithmetic of
      src/thermo/activityCoefficient/UNIFAC.cpp written out for a binary, so
      every intermediate (r, q, l, the group fractions, Psi, ln Gamma, the
      two parts of ln gamma) can be printed.  The engine publishes gamma and
      none of the intermediates; these are the PAGE's numbers and are marked
      so.  The chapter sets the final gamma beside the engine's.

  (3) THE SCRATCH CASE the engine runs: the bundled case
      props/compare/compare_vle_etoh_water with its component list and its
      propsDict replaced by one scan of gamma against composition at a set
      temperature.  Nothing is written to disk.
\*---------------------------------------------------------------------------*/

export interface GroupCount { group: string; count: number }

export interface UnifacTables {
  /** Subgroup -> volume parameter R_k, area parameter Q_k, main group. */
  R: Readonly<Record<string, number>>;
  Q: Readonly<Record<string, number>>;
  main: Readonly<Record<string, string>>;
  /** "m/n" (main groups, ordered) -> a_mn in K. */
  a: Readonly<Record<string, number>>;
}

/** groups.dat and interactions.dat, as the engine's constructor reads them. */
export function parseUnifacTables(groupsDat: string, interactionsDat: string): UnifacTables {
  const R: Record<string, number> = {}, Q: Record<string, number> = {};
  const main: Record<string, string> = {}, a: Record<string, number> = {};
  const g = /\{\s*name\s+(\S+);\s*mainGroup\s+(\S+);\s*R\s+([-+0-9.eE]+);\s*Q\s+([-+0-9.eE]+);\s*\}/g;
  for (let m = g.exec(groupsDat); m; m = g.exec(groupsDat)) {
    main[m[1]!] = m[2]!; R[m[1]!] = Number(m[3]); Q[m[1]!] = Number(m[4]);
  }
  const it = /\{\s*i\s+(\S+);\s*j\s+(\S+);\s*a\s+([-+0-9.eE]+);\s*\}/g;
  for (let m = it.exec(interactionsDat); m; m = it.exec(interactionsDat))
    a[`${m[1]}/${m[2]}`] = Number(m[3]);
  return { R, Q, main, a };
}

/** The `unifac ( { group G; count n; } ... );` list of a component record,
 *  or null when the record declares none. */
export function componentGroups(componentDat: string): GroupCount[] | null {
  const blk = /\bunifac\s*\(([\s\S]*?)\)\s*;/.exec(componentDat);
  if (!blk) return null;
  const out: GroupCount[] = [];
  const one = /\{\s*group\s+(\S+);\s*count\s+(\d+);\s*\}/g;
  for (let m = one.exec(blk[1]!); m; m = one.exec(blk[1]!))
    out.push({ group: m[1]!, count: Number(m[2]) });
  return out.length > 0 ? out : null;
}

/** The lattice coordination number of UNIFAC.cpp. */
export const UNIFAC_Z = 10;

export interface HandUnifac {
  /** Active subgroups, sorted as the engine sorts them. */
  groups: readonly string[];
  mainOf: readonly string[];
  R: readonly number[];
  Q: readonly number[];
  /** nu[i][k]: count of subgroup k in component i. */
  nu: readonly (readonly number[])[];
  r: readonly number[];
  q: readonly number[];
  l: readonly number[];
  /** Psi[m][k] = exp(-a_mk/T); 1 within a main group and for an absent pair. */
  psi: readonly (readonly number[])[];
  /** a[m][k] in K as used (0 within a main group and for an absent pair). */
  a: readonly (readonly number[])[];
  /** Ordered main-group pairs "m/n" in play that the table does not hold. */
  absent: readonly string[];
  Xmix: readonly number[];
  thetaMix: readonly number[];
  Xpure: readonly (readonly number[])[];
  lnGmix: readonly number[];
  lnGpure: readonly (readonly number[])[];
  /** Per component: phi_i/x_i, theta_i/phi_i, ln gamma^C, ln gamma^R, gamma. */
  phiOverX: readonly number[];
  thetaOverPhi: readonly number[];
  lnC: readonly number[];
  lnR: readonly number[];
  gamma: readonly number[];
}

function groupFractions(Q: readonly number[], X: readonly number[]): number[] {
  const s = Q.reduce((acc, qk, k) => acc + qk * X[k]!, 0);
  return Q.map((qk, k) => (s > 0 ? qk * X[k]! / s : 0));
}

/** ln Gamma_k of every active subgroup for group mole fractions X
 *  (UNIFAC::lnGammaGroups). */
function lnGammaGroups(Q: readonly number[], X: readonly number[], psi: readonly (readonly number[])[]): number[] {
  const G = Q.length;
  const theta = groupFractions(Q, X);
  const den = Array.from({ length: G }, (_, m) => theta.reduce((acc, t, n) => acc + t * psi[n]![m]!, 0));
  return Q.map((qk, k) => {
    let s1 = 0, s2 = 0;
    for (let m = 0; m < G; m++) {
      s1 += theta[m]! * psi[m]![k]!;
      if (den[m]! > 0) s2 += theta[m]! * psi[k]![m]! / den[m]!;
    }
    return s1 > 0 ? qk * (1 - Math.log(s1) - s2) : 0;
  });
}

/** UNIFAC for a mixture of components that all carry groups, by the
 *  arithmetic of UNIFAC::gamma.  `x` are mole fractions summing to 1.
 *  Throws on a subgroup the table does not hold, as the engine does. */
export function handUnifac(
  tables: UnifacTables, comps: readonly (readonly GroupCount[])[], T_K: number, x: readonly number[],
): HandUnifac {
  const used = new Set<string>();
  for (const c of comps) for (const g of c) used.add(g.group);
  const groups = [...used].sort();
  for (const s of groups)
    if (tables.R[s] === undefined) throw new Error(`UNIFAC subgroup '${s}' is not in groups.dat`);
  const N = comps.length;
  const R = groups.map((s) => tables.R[s]!), Q = groups.map((s) => tables.Q[s]!);
  const mainOf = groups.map((s) => tables.main[s]!);
  const nu = comps.map((c) => groups.map((s) => c.filter((g) => g.group === s).reduce((n, g) => n + g.count, 0)));
  const r = nu.map((row) => row.reduce((acc, n, k) => acc + n * R[k]!, 0));
  const q = nu.map((row) => row.reduce((acc, n, k) => acc + n * Q[k]!, 0));
  const l = r.map((ri, i) => (UNIFAC_Z / 2) * (ri - q[i]!) - (ri - 1));

  const a = mainOf.map((m) => mainOf.map((k) => (m === k ? 0 : tables.a[`${m}/${k}`] ?? 0)));
  const psi = a.map((row, m) => row.map((amk, k) => (mainOf[m] === mainOf[k] ? 1 : Math.exp(-amk / T_K))));
  const mains = [...new Set(mainOf)].sort();
  const absent: string[] = [];
  for (const m of mains) for (const k of mains)
    if (m !== k && tables.a[`${m}/${k}`] === undefined) absent.push(`${m}/${k}`);

  const sumrx = r.reduce((acc, ri, i) => acc + ri * x[i]!, 0);
  const sumqx = q.reduce((acc, qi, i) => acc + qi * x[i]!, 0);
  const sumlx = l.reduce((acc, li, i) => acc + li * x[i]!, 0);

  const raw = groups.map((_, k) => nu.reduce((acc, row, i) => acc + row[k]! * x[i]!, 0));
  const gtot = raw.reduce((s, v) => s + v, 0);
  const Xmix = raw.map((v) => (gtot > 0 ? v / gtot : 0));
  const Xpure = nu.map((row) => {
    const tot = row.reduce((s, v) => s + v, 0);
    return row.map((v) => (tot > 0 ? v / tot : 0));
  });
  const lnGmix = lnGammaGroups(Q, Xmix, psi);
  const lnGpure = Xpure.map((X) => lnGammaGroups(Q, X, psi));

  const phiOverX = r.map((ri) => ri / sumrx);
  const thetaOverPhi = q.map((qi, i) => (qi / sumqx) / (r[i]! / sumrx));
  const lnC = r.map((_, i) => Math.log(phiOverX[i]!) + (UNIFAC_Z / 2) * q[i]! * Math.log(thetaOverPhi[i]!)
    + l[i]! - phiOverX[i]! * sumlx);
  const lnR = nu.map((row, i) => row.reduce((acc, n, k) => (n > 0 ? acc + n * (lnGmix[k]! - lnGpure[i]![k]!) : acc), 0));
  const gamma = Array.from({ length: N }, (_, i) => Math.exp(lnC[i]! + lnR[i]!));
  return { groups, mainOf, R, Q, nu, r, q, l, psi, a, absent, Xmix, thetaMix: groupFractions(Q, Xmix), Xpure,
    lnGmix, lnGpure, phiOverX, thetaOverPhi, lnC, lnR, gamma };
}

// ---- the scratch case -------------------------------------------------------

/** The bundled case the scratch copy is made from (its thermo package and
 *  manifest; its own propsDict is replaced). */
export const UNIFAC_HOST = "props/compare/compare_vle_etoh_water";
export const UNIFAC_SCAN_CSV = "gamma_unifac.csv";
/** Points of the composition scan, ends included. */
export const UNIFAC_SCAN_N = 41;

/** The one operation the engine runs: gamma of both components against the
 *  mole fraction of the first, at T, with `model UNIFAC`. */
export function unifacPropsDict(c1: string, c2: string, T_K: number): string {
  return [
    "operations",
    "(",
    "    {",
    "        name        gamma_unifac;",
    "        type        propertyScan1D;",
    `        vary        { variable x[${c1}];  from 0.0;  to 1.0;  n ${UNIFAC_SCAN_N}; }`,
    `        state       { T ${T_K.toFixed(2)} K;  P 1.01325 bar;  composition { ${c1} 0.5;  ${c2} 0.5; } }`,
    "        thermo",
    "        {",
    "            equilibrium { liquid { activityModel { model UNIFAC; } } }",
    "        }",
    `        properties  ( gamma_${c1}  gamma_${c2} );`,
    `        output      { file ${UNIFAC_SCAN_CSV}; }`,
    "    }",
    ");",
    "",
  ].join("\n");
}

/** The host's raw files with the component list and the propsDict replaced.
 *  Throws when the host's component line is not the one expected: a silent
 *  miss would run the engine on the host's own pair. */
export function unifacScratchFiles(
  hostRaw: Readonly<Record<string, string>>, c1: string, c2: string, T_K: number,
): Record<string, string> {
  const thermo = hostRaw["constant/thermoPhysPropDict"];
  if (thermo === undefined) throw new Error(`'${UNIFAC_HOST}' carries no constant/thermoPhysPropDict`);
  const line = /^components\s*\([^)]*\);/m;
  if (!line.test(thermo)) throw new Error(`'${UNIFAC_HOST}': the components line was not found`);
  //  Every other file of the host is kept as it is: its measured data set and
  //  its fitted Wilson pair belong to its own pair and the scan reads neither.
  const out: Record<string, string> = { ...hostRaw };
  out["constant/thermoPhysPropDict"] = thermo.replace(line, `components       ( ${c1}  ${c2} );`);
  out["system/propsDict"] = unifacPropsDict(c1, c2, T_K);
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

/** The scan's row nearest to x (the control steps on the scan's own grid). */
export function scanRow(s: GammaScan, x: number): number {
  let best = 0;
  s.x.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(s.x[best]! - x)) best = i; });
  return best;
}
