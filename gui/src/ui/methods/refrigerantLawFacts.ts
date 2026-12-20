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
  refrigerantLawFacts -- the LAW on working fluids as a dated reading (BACKLOG
  C1011, slice L1; design docs/design/c1011-refrigerant-choice.md, decisions
  R1-R14 of its section 10).

  ONE HOME.  Every date, threshold, global warming potential, quota and quoted
  sentence the chapter shows about the law is a row of
  gui/src/case/refrigerantLaw.json, typed from the primary texts on the read-on
  date; this module reads the rows and does the page's arithmetic on them (a
  threshold test, a quotient of two annex values, a share of a base value).  No
  legal number is typed in a lesson module or a .tsx: bin/curate/
  check_dated_readings.py reads the JSON, the lesson files and this module and
  refuses a row without its locator, quote, source, read-on date and
  consolidated version, a quoted row whose source is secondary, and a JSON
  value typed again in a lesson file.

  THE DATE IS ON THE SCREEN.  lawScreenLine() is the sentence every law step
  prints; it carries the read-on date, the version of the consolidated text
  that was read and the corrigendum that the reading includes.
\*---------------------------------------------------------------------------*/

import raw from "../../case/refrigerantLaw.json";

export type LawKind = "prohibition" | "rule" | "recital" | "gwp" | "quota" | "standard";
export type LimitType = "gwpAtLeast" | "hfcGwpAtLeast" | "annexIGwpAtLeast" | "anyFluorinated";
export type Family = "chiller" | "selfContained" | "split" | "domesticRefrigerator" | "refrigeration";

export interface LawCorrigendum { celex: string; date: string; ref?: string; eli?: string; read: boolean; touches?: string[] }
export interface LawSource {
  id: string; title: string; citation: string; eli: string; readOn: string; readAs: string; kind: "primary" | "secondary";
  versionRead: string; versionUrl: string; versionNote: string; corrigenda: LawCorrigendum[]; amendingActs: string[]; listedBy?: string;
}
export interface LawRow {
  id: string; source: string; locator: string; quote: string; kind: LawKind; url: string; urlCorrigendum?: string;
  correctedBy?: string; quoteNote?: string; equipmentNote?: string; annexHeading?: string; comparison?: boolean;
  family?: Family; circuit?: "airToWater" | "airToAir" | null;
  capacity?: { minExcl?: number; maxIncl?: number } | null;
  limit?: { type: LimitType; gwp?: number };
  safetyException?: "site" | "safety750" | "coolBelowMinus50" | "none"; safetyGwp?: number; date?: string;
  fluid?: string; iso?: string; chemicalName?: string; formula?: string;
  gwp100?: number; gwp100Printed?: string; gwp20?: number | null; gwp20Printed?: string | null; basis?: string; basisNote?: string;
  from_year?: number; to_year?: number | null; tonnesCO2e?: number; label?: string;
  mixture?: { fluid: string; wt: number }[]; gwpPrinted?: string; molarMassKgPerKmolAtLeast?: number;
}
export interface LawDoc { readOn: string; title: string; note: string; sources: LawSource[]; rows: LawRow[] }

export const LAW: LawDoc = raw as unknown as LawDoc;

/** The read-on date of the whole reading (ISO). */
export const LAW_READ_ON: string = LAW.readOn;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** 2027-01-01 -> "1 January 2027" (page formatting of a row's ISO date). */
export function dateWords(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m! - 1]} ${y}`;
}

export const source = (id: string): LawSource => {
  const s = LAW.sources.find((x) => x.id === id);
  if (!s) throw new Error(`law source ${id} is not in refrigerantLaw.json`);
  return s;
};
export const row = (id: string): LawRow => {
  const r = LAW.rows.find((x) => x.id === id);
  if (!r) throw new Error(`law row ${id} is not in refrigerantLaw.json`);
  return r;
};
export const rowsOf = (kind: LawKind): LawRow[] => LAW.rows.filter((r) => r.kind === kind);

const REG = (): LawSource => source("reg-2024-573");
const lastCorrigendum = (s: LawSource): LawCorrigendum | undefined => s.corrigenda.find((c) => c.read && c.ref);

/** The sentence printed at the top of every law step and under every law table: what was read, when, in which version. */
export function lawScreenLine(): string {
  const s = REG();
  const c = lastCorrigendum(s);
  return `Read on ${dateWords(LAW_READ_ON)} from ${s.citation}, consolidated text ${s.versionRead} with the corrigendum of ${c ? dateWords(c.date) : "?"} (${c?.ref ?? "?"}).  `
    + "Laws change: check the consolidated text before relying on a date.";
}

/** How many corrigenda of the regulation the Publications Office listed on the read-on date. */
export const corrigendaListed = (): number => REG().corrigenda.length;

/** The state of a dated row on the read-on date (never on the reader's clock: the reading is dated). */
export function stateOnReadOn(date: string): "in force" | "ahead" {
  return date <= LAW_READ_ON ? "in force" : "ahead";
}
const utcDay = (iso: string): number => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y!, m! - 1, d!); };
/** Whole days from the read-on date to a later date (page arithmetic on two ISO dates). */
export function daysAhead(date: string): number {
  return Math.round((utcDay(date) - utcDay(LAW_READ_ON)) / 86400000);
}

/** An ISO date some whole days later (page arithmetic). */
export function plusDays(iso: string, days: number): string {
  return new Date(utcDay(iso) + days * 86400000).toISOString().slice(0, 10);
}

// ---- global warming potentials -------------------------------------------------------------

export const gwpRows = (): LawRow[] => rowsOf("gwp");
export const gwpOf = (fluid: string): number => {
  const r = LAW.rows.find((x) => x.kind === "gwp" && x.fluid === fluid);
  if (!r || r.gwp100 === undefined) throw new Error(`no GWP row for ${fluid}`);
  return r.gwp100;
};
/** A fluid's 100-year potential below a limit (a prohibition is "GWP of N or more": below N passes). */
export const passesGwp = (fluid: string, limit: number): boolean => gwpOf(fluid) < limit;

/** Kilograms of a fluid that one tonne of CO2-equivalent quota buys: 1000 / GWP (page arithmetic). */
export const quotaKgPerTonne = (fluid: string): number => 1000 / gwpOf(fluid);

/** Mass-weighted GWP of a mixture, Annex VI (page arithmetic on the annex's own values). */
export function mixtureGwp(parts: { fluid: string; wt: number }[]): number {
  return parts.reduce((a, p) => a + p.wt * gwpOf(p.fluid), 0);
}

// ---- the phase-down ---------------------------------------------------------------------------

export const quotaRows = (): LawRow[] => rowsOf("quota").filter((r) => r.id !== "vii-base");
export const quotaBase = (): number => row("vii-base").tonnesCO2e!;
/** A period's maximum as a share of the 2015 base value (page arithmetic). */
export const quotaShare = (r: LawRow): number => r.tonnesCO2e! / quotaBase();

// ---- the finder of Annex IV ---------------------------------------------------------------------

export interface EquipmentQuery { family: Family; circuit?: "airToWater" | "airToAir"; kW: number }
const capacityFits = (cap: LawRow["capacity"], kW: number): boolean =>
  !cap || ((cap.minExcl === undefined || kW > cap.minExcl) && (cap.maxIncl === undefined || kW <= cap.maxIncl));

/** The Annex IV rows of heat pumps, air conditioners and chillers that name this equipment (family, circuit, rated capacity). */
export function prohibitionsFor(q: EquipmentQuery): LawRow[] {
  return LAW.rows.filter((r) => r.kind === "prohibition" && !r.comparison && r.family === q.family
    && (r.circuit == null || r.circuit === q.circuit) && capacityFits(r.capacity, q.kW));
}

/** The limit a row sets, in words of the page (the numbers are the row's). */
export function limitWords(r: LawRow): string {
  const t = r.limit?.type, g = r.limit?.gwp;
  if (t === "anyFluorinated") return "any fluorinated greenhouse gas";
  if (t === "hfcGwpAtLeast") return `hydrofluorocarbons with a GWP of ${g} or more`;
  if (t === "annexIGwpAtLeast") return `Annex I gases with a GWP of ${g} or more`;
  return `fluorinated greenhouse gases with a GWP of ${g} or more`;
}

/** Whether a fluid of the table is a fluorinated greenhouse gas of Annexes I-III (its row sits in one of them). */
export const isFluorinated = (fluid: string): boolean => {
  const r = LAW.rows.find((x) => x.kind === "gwp" && x.fluid === fluid);
  return !!r && /^Annex I{1,3}$/.test(r.locator.split(",")[0]!);
};

/** Does a fluid pass a row's limit on the row's own terms (a fluid outside Annexes I-III is outside the row's reach)? */
export function passesRow(fluid: string, r: LawRow): boolean {
  if (!isFluorinated(fluid)) return true;
  const t = r.limit?.type;
  if (t === "anyFluorinated") return false;
  return gwpOf(fluid) < (r.limit?.gwp ?? Infinity);
}
