// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  How far to trust each value of a predicted record.  The errors have one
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
  kind: "measured" | "predicted" | "derived";
  /** DOIs of the articles, for a measured value or a law fitted to measurements */
  sources: string[];
  /** the measured error of the method, or null when it has not been tested */
  check: ValidationRow | null;
}

export const isPredictedRecord = (raw: string) => /^\s*(PREDICTED TIER|GROUP-ESTIMATE TIER)/m.test(raw);

/** The row whose class names the range that holds T ("... below 400 K", "... 400-500 K"). */
function byTemperature(rows: ValidationRow[], property: string, method: string, T: number): ValidationRow | null {
  return rows.find((r) => {
    if (r.property !== property || r.method !== method) return false;
    const below = /below (\d+) K/.exec(r.class), range = /(\d+)-(\d+) K/.exec(r.class);
    return below ? T < Number(below[1]) : range ? T >= Number(range[1]) && T < Number(range[2]) : false;
  }) ?? null;
}

export function trustRows(raw: string, rows: ValidationRow[] = VALIDATION): TrustRow[] {
  if (!isPredictedRecord(raw)) return [];
  const network = /^\s*PREDICTED TIER/m.test(raw);
  const Tb = Number(/^Tb\s+([\d.eE+-]+)\s*;/m.exec(raw)?.[1] ?? NaN);
  const law = /^vaporPressure\s*\{[^}]*?\/\/ ([^\n]*)/m.exec(raw)?.[1] ?? "";
  const out: TrustRow[] = [];
  for (const m of raw.matchAll(/^(Tc|Pc|omega|Tb|Tm|HvapTb)\s+[^;\n]+;[^\n]*\[origin=(\w+)([^\]]*)\]/gm)) {
    const [, field, origin, rest] = m as unknown as [string, string, string, string];
    const sources = (/doi=(\S+)/.exec(rest)?.[1] ?? "").split(",").filter(Boolean);
    const kind = origin === "measured" ? "measured" : origin === "derived" ? "derived" : "predicted";
    let check: ValidationRow | null = null;
    if (kind !== "measured") {
      if (field === "Tb" && rest.includes("joback")) check = byTemperature(rows, "Tb", "joback", Tb);
      else if (field === "Tb" && /^network, (screening only: boiling point within 4 K|indicative only: predicted above 650 K)/.test(law))
        check = byTemperature(rows, "Tb", "GRAPPA network", Tb);
      else if (field === "Tc" && rest.includes("from the Tb below")) check = byTemperature(rows, "Tc", "joback, Tb of the record", Tb);
      else if (field === "Pc" && network) check = byTemperature(rows, "Pc", "joback, network record", Tb);
    }
    out.push({ field, kind, sources, check });
  }
  const blocks = ["vaporPressure", "liquidDensity", "liquidViscosity", "liquidHeatCapacity", "liquidThermalConductivity",
    "surfaceTension", "idealGasHeatCapacity", "standardThermochemistry"];
  for (const field of blocks) {
    const body = new RegExp(`^${field}\\b[^\\n]*\\n\\{[\\s\\S]*?^\\}`, "m").exec(raw)?.[0];
    if (!body) continue;
    const sources = [...body.matchAll(/doi:(10\.\S+)/g)].map((m) => m[1]!);
    const cls = body.includes("network, expected within the project tolerance") ? "project tolerance"
      : body.includes("network, screening only: the five networks") ? "wider screening"
      : body.includes("network, screening only") ? "screening" : "";
    out.push({ field, kind: body.includes("measured-fit") ? "measured" : "predicted", sources,
      check: rows.find((r) => r.property === field && r.method === "network" && r.class === cls) ?? null });
  }
  return out;
}

export function checkText(r: TrustRow): string {
  if (r.kind === "measured") return "measured";
  if (r.check) return `median error ${r.check.median} ${r.check.unit}, 90 % within ${r.check.p90} ${r.check.unit} (${r.check.compounds} compounds)`;
  return r.sources.length > 0 ? "prediction shifted to agree with measurements" : "no validation yet";
}
