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
  crystallizationFacts -- what the chapter `crystallization` (BACKLOG C1033,
  part 1) says and draws.  THE ENGINE'S: golden rows of the crystalliser cases
  and recorded runs, both in crystallizationTable.json (written by
  bin/curate/c1033_crystallization_rows.py).  THE PAGE'S: every function marked
  `page`, ratios and sums of those numbers.
\*---------------------------------------------------------------------------*/

import table from "./crystallizationTable.json";

export type CaseId = keyof typeof table.golden;
export type DistributionId = keyof typeof table.classes;
export const CASES: Readonly<Record<CaseId, string>> = table.cases;
export const BATCH_CASE = table.batchCase;

/** A golden row of a case, by its KPI name; absent is a mistake of the page. */
export function golden(c: CaseId, key: string): number {
  const v = (table.golden[c] as Record<string, number>)[key];
  if (v === undefined) throw new Error(`crystallization: golden row ${key} of ${c}`);
  return v;
}

export const UM = 1e6;
/** Significant digits, without trailing zeros. */
export const g = (v: number | null | undefined, n = 4): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** Scientific notation as printed in a book: 1.458 × 10¹¹. */
export function sci(v: number, n = 4): string {
  if (!Number.isFinite(v)) return "—";
  if (v === 0) return "0";
  const [m, e] = v.toExponential(n - 1).split("e") as [string, string];
  const x = Number(e);
  return `${Number(m)} × 10${x < 0 ? "⁻" : ""}${String(Math.abs(x)).split("").map((d) => SUP[Number(d)]).join("")}`;
}
/** A value as a book prints it: plain between 0.01 and 10 000, with a power of ten outside. */
export const num = (v: number, n = 4): string => (Math.abs(v) >= 1e-2 && Math.abs(v) < 1e4 ? g(v, n) : sci(v, n));
export const celsius = (T: number): number => T - 273.15;

// ---- saturation ------------------------------------------------------------------------------

export const SUCROSE_CURVE = table.sucrose.map((r) => ({ t: celsius(r.T_op), c: r.c_sat }));
export const NACL_CURVE = table.nacl.map((r) => ({ t: celsius(r.T_op), c: r.c_sat }));
export const ANTISOLVENT_ROWS = table.antisolvent;
/** `page`: solute carried by each kilogram of salt-free solvent of an antisolvent run, from the dissolved solute and its saturation. */
export const loadOfRow = (r: { solute_in: number; solute_dissolved: number; c_sat: number }): number => r.solute_in * r.c_sat / r.solute_dissolved;

/** `page`: the solvent flow of an equilibrium case (kg/s) and the solute it brings per kilogram of solvent. */
export function feedLoad(c: "sugar" | "nacl" | "antisolvent" | "antisolventCooled"): { solvent: number; load: number; ratio: number } {
  const solvent = golden(c, "solute_dissolved") / golden(c, "c_sat");
  const load = golden(c, "solute_in") / solvent;
  return { solvent, load, ratio: load / golden(c, "c_sat") };
}
/** `page`: the share of the dissolved solute that a saturated liquor gives up when it is cooled between two recorded temperatures. */
export function coolingShare(curve: readonly { t: number; c: number }[], hot: number, cold: number): { hot: number; cold: number; share: number } {
  const at = (t: number): number => curve.find((r) => Math.abs(r.t - t) < 1e-6)!.c;
  return { hot: at(hot), cold: at(cold), share: 1 - at(cold) / at(hot) };
}

// ---- the distribution and its moments --------------------------------------------------------

export interface SizeClass { L: number; n: number }
/** The published size distribution of a case: class size in metres, population density in 1/m4. */
export const classes = (c: DistributionId): SizeClass[] =>
  table.classes[c].L_micron.map((x, i) => ({ L: x / UM, n: table.classes[c].number_density[i]! }));

/** `page`: m_j as a sum over the published classes, up to a size when one is given. */
export function classMoment(d: readonly SizeClass[], j: number, upTo = Infinity): number {
  const dL = d[1]!.L - d[0]!.L;
  return d.reduce((s, x) => (x.L <= upTo ? s + x.L ** j * x.n * dL : s), 0);
}

/** What the moments are worked out from: published KPIs of one run. */
export interface MomentSource { mu0: number; mu3: number; L10: number; L43: number; CV: number }
export const sourceOf = (k: Record<string, number>): MomentSource =>
  ({ mu0: k["mu0"]!, mu3: k["mu3"]!, L10: k["L_meanNumber"]!, L43: k["L_meanMass"]!, CV: k["CV"]! });
export const goldenSource = (c: CaseId): MomentSource => sourceOf(table.golden[c] as Record<string, number>);

/** `page`: the five moments of a run.  m0 and m3 are published; the other three follow from the published ratios. */
export function momentsOf(s: MomentSource): [number, number, number, number, number] {
  const m1 = s.L10 * s.mu0;
  return [s.mu0, m1, (1 + s.CV * s.CV) * m1 * m1 / s.mu0, s.mu3, s.L43 * s.mu3];
}
/** `page`: the three mean sizes, m. */
export function meanSizes(m: readonly number[]): { L10: number; L32: number; L43: number } {
  return { L10: m[1]! / m[0]!, L32: m[3]! / m[2]!, L43: m[4]! / m[3]! };
}
/** `page`: the share of the crystals (j = 0) or of their mass (j = 3) finer than a size, from the published classes. */
export const finerThan = (c: DistributionId, j: number, size: number): number =>
  classMoment(classes(c), j, size) / classMoment(classes(c), j);

/** `page`: the share of the mass of the exponential distribution finer than x times G tau. */
export const exponentialMassBelow = (x: number): number => 1 - Math.exp(-x) * (1 + x + x * x / 2 + x ** 3 / 6);

/** `page`: slope and intercept of ln n against L, from two published classes. */
export function lineOf(d: readonly SizeClass[], i: number, k: number): { slope: number; scale: number; n0: number } {
  const a = d[i]!, b = d[k]!;
  const slope = (Math.log(b.n) - Math.log(a.n)) / (b.L - a.L);
  return { slope, scale: -1 / slope, n0: a.n * Math.exp(-slope * a.L) };
}

/** `page`: moments of a growth rate linear in size, G = G0 (1 + a L), at steady state: m_j = j G0 tau m_(j-1)/(1 - j a G0 tau). */
export function linearGrowth(c: "fvm" | "sizeDependent"): { scale: number; a: number; L10: number; L43: number; CV: number; highest: number } {
  const scale = golden(c, "growthRate_L0") * golden(c, "residenceTime"), a = golden(c, "sizeFactor") * scale;
  return { scale, a, L10: scale / (1 - a), L43: 4 * scale / (1 - 4 * a), CV: Math.sqrt(2 * (1 - a) / (1 - 2 * a) - 1), highest: a > 0 ? Math.ceil(1 / a) - 1 : Infinity };
}

/** The moments of the batch vessel against time, each as a share of its last value (`page`: m1 and m2 from the published mean sizes). */
export interface BatchRow { hours: number; S: number; share: [number, number, number, number] }
export const batchRows = (): BatchRow[] => {
  const raw = table.batch.map((r) => ({ t: r.t, S: r.S,
    m: [r.mu0, r.mu0 * r.L_meanNumber_um / UM, r.L_Sauter_um > 0 ? r.mu3 / (r.L_Sauter_um / UM) : 0, r.mu3] }));
  const last = raw[raw.length - 1]!.m;
  return raw.map((r) => ({ hours: r.t / 3600, S: r.S, share: r.m.map((v, i) => v / last[i]!) as BatchRow["share"] }));
};
/** `page`: hours at which a moment reaches half its last value, by a straight line between two instants. */
export function halfTime(j: 0 | 1 | 2 | 3): number {
  const r = batchRows(), i = r.findIndex((x) => x.share[j] >= 0.5), a = r[i - 1]!, b = r[i]!;
  return a.hours + (b.hours - a.hours) * (0.5 - a.share[j]) / (b.share[j] - a.share[j]);
}

// ---- the solute balance and the design lever -------------------------------------------------

/** `page`: both sides of the solute balance of the stirred crystallizer at the computed supersaturation, kg/s. */
export function soluteBalance(): { made: number; removed: number; solvent: number } {
  const solvent = feedLoad("sugar").solvent;   // the same feed enters the equilibrium case and this one
  return { solvent, made: golden("msmpr", "throughput") * golden("msmpr", "magmaDensity"),
    removed: golden("msmpr", "solute_in") - golden("msmpr", "supersaturation") * golden("msmpr", "c_sat") * solvent };
}

export type VolumeRow = typeof table.volumes[number];
export const VOLUME_ROWS: readonly VolumeRow[] = table.volumes;
export const volumeRow = (V: number): VolumeRow => VOLUME_ROWS.find((r) => r.V_magma === V)!;
/** The orders of nucleation and growth of the sugar cases (constant/crystallisation; held to the file by the test). */
export const ORDERS = { nucleation: 2, growth: 1 } as const;
/** `page`: the exponent of the residence time in the mean size at constant crystal mass, r = b/g. */
export const sizeExponent = (r: number): number => (r - 1) / (r + 3);
/** `page`: the ratio of mean sizes of two runs by the scaling law, first at constant m3, then with the change of m3. */
export function scaling(a: VolumeRow, b: VolumeRow): { time: number; atConstantMass: number; withMass: number; engine: number } {
  const r = ORDERS.nucleation / ORDERS.growth, time = b.residenceTime / a.residenceTime;
  const atConstantMass = time ** sizeExponent(r);
  return { time, atConstantMass, withMass: atConstantMass * (b.mu3 / a.mu3) ** (1 / (r + 3)), engine: b.L_meanMass / a.L_meanMass };
}

/** The live control: the declared volume of the vessel; the residence time V/Q is a result. */
export const VOLUME_KNOB = {
  id: "volume", label: "vessel volume V, which sets the residence time τ = V/Q", unit: "m3",
  min: 1, max: 20, step: 0.5, def: 5,
  why: "the declared `volume` of the crystallizer; the feed and the temperature are kept, so the residence time is proportional to it",
} as const;
