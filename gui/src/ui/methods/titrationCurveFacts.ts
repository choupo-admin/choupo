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
  titrationCurveFacts -- what the chapter `titration-curve` (BACKLOG C629)
  says and draws.  THE ENGINE'S: titrationCurveTable.json, native runs recorded
  by bin/curate/c629_titration_rows.py.  The curves are runs of the bench
  (`speciate`), the plant waters are runs of the dosing unit; no water is read
  from both.  THE PAGE'S: the hand routes of the worked examples (one activity
  coefficient by the Davies formula, the charge balance of a strong acid near
  neutrality, ratios and differences), every function marked `page`.  Each hand
  route is held to the run beside it in tests/titrationCurve.test.ts.
\*---------------------------------------------------------------------------*/

import table from "./titrationCurveTable.json";
import type { PanelKnob } from "./knobPanel.js";

export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** Mantissa and power of ten, as text: 6.0 × 10⁻⁸. */
export function sci(v: number, digits = 2): string {
  const e = Math.floor(Math.log10(Math.abs(v))), m = v / 10 ** e, up = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  const power = [...String(Math.abs(e))].map((c) => up[Number(c)]).join("");
  return `${m.toFixed(digits - 1).replace("-", "−")} × 10${e < 0 ? "⁻" : ""}${power}`;
}

// ---- the engine's rows ------------------------------------------------------------------------------

export const C = table.C, C3 = table.C3, RECORDS = table.records, SHIPPED = table.shipped;
export const FORWARD = table.forward, INVERSE = table.inverse, ERROR = table.error, STAGES = table.stages;
export const CHARGE = table.charge, REAGENTS = table.reagents, HEAT = table.heat, UNIT = table.unit;

export type WaterId = "hcl" | "acetic" | "phosphoric";
/** The three bench waters: each holds 0.10 equivalents of acid per kilogram of water. */
export const WATERS: readonly { id: WaterId; name: string; acid: string; moles: number }[] = [
  { id: "hcl", name: "hydrochloric", acid: "hydrochloric acid", moles: C },
  { id: "acetic", name: "acetic", acid: "acetic acid", moles: C },
  { id: "phosphoric", name: "phosphoric", acid: "phosphoric acid", moles: C3 },
];
export const water = (id: WaterId): (typeof WATERS)[number] => WATERS.find((w) => w.id === id)!;

export interface InverseRow { pH: number; dose: number; eq: number; I: number; tenth?: number; beta?: number }
/** One target of the inverse grid (step 0.1 pH): dose mol/kg, tenth and beta as the recorder states them. */
export const target = (id: WaterId, pH: number): InverseRow => (INVERSE[id].rows as InverseRow[]).find((r) => Math.abs(r.pH - pH) < 1e-6)!;
export const inverseRows = (id: WaterId): readonly InverseRow[] => INVERSE[id].rows;
/** pH solved for x mol/kg of caustic in the HCl or the acetic water. */
export const solved = (id: "hcl" | "acetic", x: number): { x: number; pH: number; I: number } => FORWARD[id].find((r) => Math.abs(r.x - x) < 1e-9)!;
/** pH solved for r moles of caustic per mole of a three-proton acid. */
export const solvedAt = (id: "phosphoric" | "citric", r: number): { r: number; pH: number; I: number } => FORWARD[id].find((q) => Math.abs(q.r - r) < 1e-9)!;

/** The curve of one water, pH against caustic added: its start, the solved targets and the forward runs past them. */
export function curve(id: WaterId): { x: number; pH: number }[] {
  const inv = INVERSE[id], rows = inv.rows.map((r) => ({ x: r.dose, pH: r.pH })), last = rows[rows.length - 1]!.x;
  const more = id === "phosphoric" ? FORWARD.phosphoric.map((r) => ({ x: r.r * C3, pH: r.pH })) : FORWARD[id].map((r) => ({ x: r.x, pH: r.pH }));
  return [{ x: 0, pH: inv.pHBefore }, ...rows, ...more.filter((p) => p.x > last)];
}

/** Dose that takes a water from one target to another, mol/kg. */
export const between = (id: WaterId, lo: number, hi: number): number => target(id, hi).dose - target(id, lo).dose;
/** page: the permit window as a part of the dose at its upper end. */
export const windowShare = (id: WaterId, lo = 6, hi = 9): number => between(id, lo, hi) / target(id, hi).dose;
/** The largest beta of a water between two pH, and where. */
export function peak(id: WaterId, lo: number, hi: number): InverseRow {
  return inverseRows(id).filter((r) => r.beta !== undefined && r.pH >= lo && r.pH <= hi).reduce((a, b) => (b.beta! > a.beta! ? b : a));
}
export function lowest(id: WaterId): InverseRow {
  return inverseRows(id).filter((r) => r.beta !== undefined).reduce((a, b) => (b.beta! < a.beta! ? b : a));
}

/** The permit of the opening question. */
export const PERMIT = { lo: 6, hi: 9 } as const;
/** DECLARED: the part by which the dosing pump may miss its flow. */
export const PUMP = 0.01;

export const TARGET_KNOB: PanelKnob & { def: number } = {
  id: "targetPH", label: "target pH", min: 3.1, max: 12.4, step: 0.1, def: 7,
  why: "one recorded target every tenth of a pH unit, for each of the three waters",
};

// ---- a wrong dose ---------------------------------------------------------------------------------------

export const ERRORS: readonly number[] = ERROR.errors;
export const landed = (id: WaterId): readonly number[] => ERROR[`${id}7`].pH;
/** pH reached when the dose for pH 7 is wrong by the part e. */
export const landsAt = (id: WaterId, e: number): number => landed(id)[ERRORS.findIndex((q) => Math.abs(q - e) < 1e-12)]!;
/** page: pH units that one unbuffered stage may cross when its dose is known within the part p. */
export const stageReach = (p: number): number => Math.log10(1 / p);

// ---- the hand routes (page) -------------------------------------------------------------------------------

/** page: decimal logarithm of the activity coefficient of an ion of charge z at the ionic strength I (mol/kg), Davies, 25 °C. */
export const logGamma = (I: number, z = 1): number => -0.51 * z * z * (Math.sqrt(I) / (1 + Math.sqrt(I)) - 0.3 * I);
export const gamma = (I: number, z = 1): number => 10 ** logGamma(I, z);

/** page: a strong acid of which `left` mol/kg remain, by hand: ideal, with the activity coefficient, with the ion pair of the record. */
export function strongByHand(left: number, I: number): { ideal: number; active: number; paired: number; free: number; share: number } {
  const y = gamma(I), pair = 10 ** RECORDS.logKpairHCl * y * y * C, free = left / (1 + pair);
  return { ideal: -Math.log10(left), active: -Math.log10(y * left), paired: -Math.log10(y * free), free, share: pair / (1 + pair) };
}

/** page: acetic acid alone at C mol/kg: K (C - m) = (gamma m)^2, with gamma at I = m; three passes are enough. */
export function weakAloneByHand(): { ideal: number; m: number; y: number; pH: number } {
  const K = 10 ** -RECORDS.pKacetic, ideal = Math.sqrt(K * C);
  let m = ideal;
  for (let i = 0; i < 6; i++) m = Math.sqrt(K * (C - m)) / gamma(m);
  return { ideal: -Math.log10(ideal), m, y: gamma(m), pH: -Math.log10(gamma(m) * m) };
}
/** page: the pK that a weak acid HA shows at the ionic strength I: pH = pK' + log10([A-]/[HA]). */
export const apparentPK = (pK: number, I: number): number => pK + logGamma(I);
/** page: the pH of the acetic water with x mol/kg of caustic, by the ratio of the two forms. */
export const bufferByHand = (x: number): number => apparentPK(RECORDS.pKacetic, x) + Math.log10(x / (C - x));
/** page: the salt of a weak acid in water: A- + H2O = HA + OH-. */
export function equivalenceByHand(): { Kb: number; oh: number; pH: number } {
  const Kb = 10 ** (RECORDS.pKacetic - RECORDS.pKw25), oh = Math.sqrt(Kb * C);
  return { Kb, oh, pH: RECORDS.pKw25 + Math.log10(gamma(C) * oh) };
}
/** page: phosphoric acid half-way between its first and second salt: pH = pK2 + log10(gamma of charge 2 / gamma of charge 1). */
export const secondPlateauByHand = (I: number): number => RECORDS.pKphosphoric[1]! + logGamma(I, 2) - logGamma(I, 1);
/** page: part of a weak acid that is ionized at a pH. */
export const ionized = (pKshown: number, pH: number): number => 1 / (1 + 10 ** (pKshown - pH));

/** page: beta of water alone, 2.303 (m_H + m_OH), at a pH and an ionic strength. */
export const betaOfWater = (pH: number, I: number): number => Math.LN10 * (10 ** -pH + 10 ** (pH - RECORDS.pKw25)) / gamma(I);
/** page: the largest beta of a one-proton weak acid, 2.303 C/4, where half of it is ionized. */
export const betaPeakByHand = (c: number): number => Math.LN10 * c / 4;
/** page: caustic that takes each water from pH `lo` to pH `hi`, by hand. */
export function tenthByHand(lo = 6.9, hi = 7.0): Record<WaterId, number> {
  const y = gamma(C), net = (pH: number): number => (10 ** (pH - RECORDS.pKw25) - 10 ** -pH) / y;
  const pKa = apparentPK(RECORDS.pKacetic, C), I = target("phosphoric", hi).I, pK2 = secondPlateauByHand(I);
  return { hcl: net(hi) - net(lo), acetic: C * (ionized(pKa, hi) - ionized(pKa, lo)), phosphoric: C3 * (ionized(pK2, hi) - ionized(pK2, lo)) };
}

// ---- the charge line --------------------------------------------------------------------------------------

/** page: slopes of a charge line between neighbors, eq per mole of sodium. */
export function slopes(id: string): number[] {
  const line = CHARGE.lines.find((l) => l.id === id)!, x = CHARGE.x;
  return x.slice(1).map((v, i) => (line.Q[i + 1]! - line.Q[i]!) / (v - x[i]!));
}
/** page: the dose as the engine's law writes it: minus the charge before, over the equivalents one mole supplies. */
export const doseFromCharge = (op: { chargeBefore: number; eq: number }): number => -op.chargeBefore / op.eq;

// ---- heat ---------------------------------------------------------------------------------------------------

/** kJ per mole of salt made, from the duty of an isothermal mixer that receives 1 kmol/h of each. */
export const perMole = (q: { Q: number }, kmolPerHour = 1): number => -q.Q * 3.6 / kmolPerHour;
export const PARKER = SHIPPED.neutralisation01.anchor / 1000;
/** page: Hess sums on the heats that the runs list, kJ/mol. */
export const HESS = {
  strong: HEAT.listed.water,
  weakAcid: HEAT.listed.water + HEAT.listed.aceticFormation,
  weakBase: HEAT.listed.ammonium + HEAT.listed.aceticFormation,
} as const;
/** page: salt made per kg of water in an adiabatic mixer, mol/kg, and its warming above 298.15 K. */
export const WARM = HEAT.warm.map((r) => ({ salt: r.salt, molality: 1000 * r.salt / r.water, rise: r.T - table.T, pH: r.pH, mass: r.mass }));
export const RISE_PER_MOLALITY = WARM[WARM.length - 1]!.rise / WARM[WARM.length - 1]!.molality;
/** page: heat capacity that the cooled and the adiabatic run of the same mixture imply, kJ/(kg K). */
export const IMPLIED_CP = (() => { const w = WARM[WARM.length - 1]!, c = HEAT.cooled[HEAT.cooled.length - 1]!; return -c.Q / (w.mass * w.rise); })();

/** page: part of each partner that stays a molecule when equal moles of a weak acid and a weak base meet: K = 10^(pK of the base's ion - pK of the acid). */
export const UNREACTED = 1 / (1 + 10 ** ((RECORDS.pKammonium - RECORDS.pKacetic) / 2));

// ---- the unit ---------------------------------------------------------------------------------------------------

export interface DoserRow { pH: number; dose: number; moles: number; perMole: number; eq: number; tOut: number; heat: number }
export const dosed = (rows: readonly DoserRow[], pH: number): DoserRow => rows.find((r) => Math.abs(r.pH - pH) < 1e-9)!;
export const HCL_UNIT: readonly DoserRow[] = UNIT.hcl.rows, ACETIC_UNIT: readonly DoserRow[] = UNIT.acetic.rows, MIXED_UNIT: readonly DoserRow[] = UNIT.mixed.rows;
export const NH3: readonly DoserRow[] = UNIT.trim.nh3.rows, NAOH: readonly DoserRow[] = UNIT.trim.naoh.rows;
/** kg/h of reagent solution between the two ends of the permit. */
export const unitWindow = (rows: readonly DoserRow[]): number => dosed(rows, PERMIT.hi).dose - dosed(rows, PERMIT.lo).dose;
/** page: kg of solution that carries one mole of caustic at the unit's strength. */
export const KG_PER_MOLE = UNIT.hcl.molarMassNaOH / 1000 / UNIT.strength;
/** page: the window of the HCl water from the free ions of the two outlets: (OH - H) at pH 9 less (OH - H) at pH 6, mol/h. */
export const WINDOW_FROM_IONS = (() => { const [a, b] = UNIT.hcl.free; return (b!.OH - b!.H) - (a!.OH - a!.H); })();
/** page: the same window by hand: free acid left at pH 6 and free base added at pH 9, in the water of the outlet. */
export function windowByHand(): { I: number; y: number; pKw: number; shift: number; acid: number; base: number; molPerHour: number; kgPerHour: number } {
  const kg = UNIT.hcl.waterOut, I = 1000 / kg, y = gamma(I), T0 = table.T, T = dosed(HCL_UNIT, 7).tOut;
  const shift = -HEAT.listed.water * 1000 * (T - T0) / (Math.LN10 * 8.314462618 * T0 * T), pKw = RECORDS.pKw25 + shift;
  const acid = 10 ** -PERMIT.lo / y, base = 10 ** (PERMIT.hi - pKw) / y, molPerHour = (acid + base) * kg;
  return { I, y, pKw, shift, acid, base, molPerHour, kgPerHour: molPerHour * KG_PER_MOLE };
}
/** page: part of the ammonia that holds a proton at a pH, at the ionic strength I. */
export const protonated = (pH: number, I: number): number => 1 / (1 + 10 ** (pH - RECORDS.pKammonium + logGamma(I)));
/** page: ionic strength of the trimmed water of doser01, mol/kg: its acetate over its water. */
export const TRIM_I = (pH: number): number => 1000 * UNIT.trim.acid / (UNIT.trim.nh3.feed + dosed(NH3, pH).dose);
/** page: extra moles of a reagent from one target to another, as a part. */
export const extra = (rows: readonly DoserRow[], lo: number, hi: number): number => dosed(rows, hi).moles / dosed(rows, lo).moles - 1;

export interface ReagentRow { pH: number; perMole: number; eq: number }
export const reagent = (rows: readonly ReagentRow[], pH: number): ReagentRow => rows.find((r) => Math.abs(r.pH - pH) < 1e-9)!;

// ---- the reactions of the chapter ---------------------------------------------------------------------------

/** One side of a reaction: [moles, species]; a species is its atoms in order and then its charge, "HPO4--". */
export type Side = readonly (readonly [number, string])[];
export interface Reaction { id: string; left: Side; right: Side; both?: boolean }
/** Every reaction that the text or a card writes.  The test balances the atoms and the charges of each. */
export const REACTIONS: readonly Reaction[] = [
  { id: "molecules", left: [[1, "HCl"], [1, "NaOH"]], right: [[1, "NaCl"], [1, "H2O"]] },
  { id: "ions", left: [[1, "H+"], [1, "OH-"]], right: [[1, "H2O"]] },
  { id: "acetic", left: [[1, "CH3COOH"], [1, "OH-"]], right: [[1, "CH3COO-"], [1, "H2O"]] },
  { id: "acetate", left: [[1, "CH3COO-"], [1, "H2O"]], right: [[1, "CH3COOH"], [1, "OH-"]], both: true },
  { id: "phosphoric1", left: [[1, "H3PO4"], [1, "OH-"]], right: [[1, "H2PO4-"], [1, "H2O"]] },
  { id: "phosphoric2", left: [[1, "H2PO4-"], [1, "OH-"]], right: [[1, "HPO4--"], [1, "H2O"]] },
  { id: "phosphoric3", left: [[1, "HPO4--"], [1, "OH-"]], right: [[1, "PO4---"], [1, "H2O"]] },
  { id: "ammonia", left: [[1, "CH3COOH"], [1, "NH3"]], right: [[1, "CH3COO-"], [1, "NH4+"]] },
  { id: "carbonate2", left: [[1, "Na2CO3"], [2, "HCl"]], right: [[2, "NaCl"], [1, "CO2"], [1, "H2O"]] },
  { id: "carbonate1", left: [[1, "Na2CO3"], [1, "HCl"]], right: [[1, "NaCl"], [1, "NaHCO3"]] },
  { id: "gas1", left: [[1, "CO2"], [1, "NaOH"]], right: [[1, "NaHCO3"]] },
  { id: "gas2", left: [[1, "CO2"], [2, "NaOH"]], right: [[1, "Na2CO3"], [1, "H2O"]] },
];
const SUB = "₀₁₂₃₄₅₆₇₈₉", CHARGE_MARK: Record<string, string> = { "+": "⁺", "-": "⁻", "--": "²⁻", "---": "³⁻" };
/** A species as a reader sees it: H₂PO₄⁻. */
export function shown(species: string): string {
  const m = /^([A-Za-z0-9]+?)([+-]*)$/.exec(species)!;
  return m[1]!.replace(/\d/g, (d) => SUB[Number(d)]!) + (m[2] ? CHARGE_MARK[m[2]]! : "");
}
/** A reaction as text: H₃PO₄ + OH⁻ → H₂PO₄⁻ + H₂O. */
export function rx(id: string): string {
  const r = REACTIONS.find((q) => q.id === id)!, side = (s: Side): string => s.map(([n, sp]) => `${n === 1 ? "" : `${n} `}${shown(sp)}`).join(" + ");
  return `${side(r.left)} ${r.both ? "⇌" : "→"} ${side(r.right)}`;
}
