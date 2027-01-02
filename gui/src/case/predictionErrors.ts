// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  How far to trust each value of a component record: its origin and its
 *  confidence are two fields of the record's provenance, read from there.  The errors have one
 *  home, data/groupEstimative/validation.csv: by property, method and class or
 *  range, the number of compounds, the median error and the 90th percentile.
 *  They describe the METHOD on a set of compounds; the error of one predicted
 *  value is unknown until that compound is measured. */

const FILES = import.meta.glob("../../../data/groupEstimative/validation.csv", {
  query: "?raw", import: "default", eager: true,
}) as { [path: string]: string };

export interface ValidationRow {
  property: string; method: string; class: string; compounds: number; median: number; p90: number; unit: string;
}

export function readValidation(csv: string): ValidationRow[] {
  return csv.trim().split("\n").slice(1).map((line) => {
    const c = [...line.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1] ?? "");
    return { property: c[0]!, method: c[1]!, class: c[2]!, compounds: Number(c[3]), median: Number(c[4]),
      p90: Number(c[5]), unit: c[6]! };
  });
}

export const VALIDATION = readValidation(Object.values(FILES)[0] ?? "");

export interface TrustRow {
  field: string;
  /** how the number was produced, the record's own `origin` */
  kind: "measured" | "fitted" | "predicted" | "derived";
  /** how far it may be trusted, the record's own `confidence`; "" when nobody assessed it */
  confidence: string;
  /** DOIs of the articles, for a measured value or a law fitted to measurements */
  sources: string[];
  /** the measured error of the method, or null when it has not been tested */
  check: ValidationRow | null;
}

/** The entries of a record's provenance block that fit on one line: property -> its fields. */
function provenance(raw: string): Map<string, Record<string, string>> {
  const block = /^provenance\s*\n?\{\n([\s\S]*?)^\}/m.exec(raw)?.[1] ?? "";
  return new Map([...block.matchAll(/^ +(\w+)\s*\{([^\n]*)\}\s*$/gm)].map((m) => [m[1]!,
    Object.fromEntries([...m[2]!.matchAll(/(\w+)\s+("[^"]*"|[^;"]+);/g)].map((f) => [f[1]!, f[2]!.replace(/"/g, "")]))]));
}

/** A record made by the prediction methods: its molar mass is the sum of its formula, and says so. */
export const isPredictedRecord = (raw: string) => provenance(raw).get("MW")?.["method"] === "formula-sum";

/** The row whose class names the range that holds T ("... below 400 K", "... 400-500 K"). */
function byTemperature(rows: ValidationRow[], property: string, method: string, T: number): ValidationRow | null {
  return rows.find((r) => {
    if (r.property !== property || r.method !== method) return false;
    const below = /below (\d+) K/.exec(r.class), range = /(\d+)-(\d+) K/.exec(r.class);
    return below ? T < Number(below[1]) : range ? T >= Number(range[1]) && T < Number(range[2]) : false;
  }) ?? null;
}

export function trustRows(raw: string, rows: ValidationRow[] = VALIDATION): TrustRow[] {
  const own = provenance(raw);
  const Tb = Number(/^Tb\s+([\d.eE+-]+)\s*;/m.exec(raw)?.[1] ?? NaN);
  const law = own.get("vaporPressure");
  const out: TrustRow[] = [];
  for (const [field, e] of own) {
    if (field === "MW" || field === "groups" || !(e["confidence"] || /published measurements/.test(e["method"] ?? "") || isPredictedRecord(raw))) continue;
    const method = e["method"] ?? "", confidence = e["confidence"] ?? "", origin = e["origin"] ?? "";
    const kind = origin === "measured" ? "measured" : origin === "derived" ? "derived"
      : origin === "fitted" && !method.includes("anchored") ? "fitted" : "predicted";
    let check: ValidationRow | null = null;
    if (field === "Tb" && method.startsWith("joback")) check = byTemperature(rows, "Tb", "joback", Tb);
    else if (field === "Tb" && kind === "derived" && law?.["origin"] === "predictive" && law["method"] === "GRAPPA")
      check = byTemperature(rows, "Tb", "GRAPPA network", Tb);
    else if (field === "Tc" && method === "joback, from the Tb below") check = byTemperature(rows, "Tc", "joback, Tb of the record", Tb);
    else if (field === "Pc" && kind === "predicted" && /GRAPPA/.test(law?.["method"] ?? "")) check = byTemperature(rows, "Pc", "joback, network record", Tb);
    else if (kind === "predicted" && method.startsWith("Choupo property networks")) {
      const cls = confidence === "project" ? "project tolerance" : (e["notes"] ?? "").includes("five networks") ? "wider screening" : confidence;
      check = rows.find((r) => r.property === field && r.method === "network" && r.class === cls) ?? null;
    }
    out.push({ field, kind, confidence, sources: [...(e["source"] ?? "").matchAll(/doi:(\S+)/g)].map((m) => m[1]!), check });
  }
  return out;
}

export function checkText(r: TrustRow): string {
  if (r.kind === "measured" || r.kind === "fitted") return r.kind;
  if (r.check) return `median error ${r.check.median} ${r.check.unit}, 90 % within ${r.check.p90} ${r.check.unit} (${r.check.compounds} compounds)`;
  return r.sources.length > 0 ? "prediction shifted to agree with measurements" : "no validation yet";
}
