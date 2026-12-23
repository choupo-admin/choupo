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
  secondLawSurface -- the PURE parser of the steady second-law artefacts the
  engine writes in every steady run (src/reporting/SecondLawLedger.H):
    reports/balances/entropyBalance_byUnit.csv  (+ entropyBalance.meta)
    reports/balances/exergyBalance_byUnit.csv   (+ exergyBalance.meta)
    reports/laws/summary.csv
  No thermodynamics here: every number, outcome and reason is the engine's.
  A file that is absent, or a row that does not parse, WITHDRAWS the claim
  with a named reason; nothing is filled in.
\*---------------------------------------------------------------------------*/

export type SecondLawOutcome = "HOLDS" | "VIOLATES" | "NOT_JUDGED";

export interface SecondLawRow {
  unit: string;
  type: string;
  /** "unit" | "sector" | "plant" -- from the engine's row label. */
  kind: "unit" | "sector" | "plant";
  sGenWperK: number;
  toleranceWperK: number;
  /** Exergy destroyed [kW]; null when the exergy row is absent for this unit. */
  exDestroyedKW: number | null;
  /** The engine's exergetic efficiency (0..1); null where it names no driving
   *  exergy (exergyBalance_byUnit.csv `efficiency`, written blank then). */
  efficiency: number | null;
  /** C661 B1, SECTOR and PLANT rows only: the boundary exergy, the least work
   *  of separation at (T0, P0), their difference and eta_II = W_sep_min / W.
   *  null where the engine wrote the column blank or the file predates it. */
  exBoundaryKW: number | null;
  wSepMinKW: number | null;
  exResidualKW: number | null;
  etaII: number | null;
  /** The engine's reason for a blank W_sep_min (a door refusal, by name). */
  wSepMinReason: string;
  outcome: SecondLawOutcome;
  /** The engine's reason (entropy row first, exergy row as a fallback). */
  reason: string;
}

export interface SecondLawSurface {
  /** At least one of the two ledgers was written. */
  present: boolean;
  rows: SecondLawRow[];
  /** The engine's own counts (laws/summary.csv, secondLaw row); when that
   *  file is absent, a count of the unit rows only. */
  holds: number;
  violates: number;
  notJudged: number;
  /** Reference temperature of the exergy report [K], from its .meta. */
  T0_K: number | null;
  /** Run-level reason the law was not judged (summary.csv), when given. */
  runReason: string;
  /** Why nothing can be drawn (set only when rows is empty). */
  absentReason?: string;
}

/** One CSV line into fields, honouring double quotes. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

function table(csv: string): Record<string, string>[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length < 1) return [];
  const head = splitCsvLine(lines[0] ?? "");
  return lines.slice(1).map((l) => {
    const f = splitCsvLine(l);
    const r: Record<string, string> = {};
    head.forEach((h, i) => { r[h] = f[i] ?? ""; });
    return r;
  });
}

function metaValue(meta: string | undefined, key: string): string | undefined {
  if (!meta) return undefined;
  for (const line of meta.split(/\r?\n/)) {
    const c = line.indexOf(",");
    if (c < 0) continue;
    if (line.slice(0, c).trim() === key)
      return line.slice(c + 1).trim().replace(/^"|"$/g, "").replace(/""/g, '"');
  }
  return undefined;
}

const find = (files: { [k: string]: string } | undefined, tail: string): string | undefined => {
  if (!files) return undefined;
  const k = Object.keys(files).find((x) => x === tail || x.endsWith("/" + tail));
  return k === undefined ? undefined : files[k];
};

const num = (s: string | undefined): number => {
  if (s === undefined || s.trim() === "") return NaN;
  return Number(s);
};

const LAW_WORD: { [law: string]: string } = { secondLaw: "second law" };

/** The laws the engine's own table (laws/summary.csv) says are VIOLATED, in
 *  words.  `exergy` repeats the second law's verdict on the same units, so it
 *  is named only when it stands alone. */
export function violatedLaws(files: { [relPath: string]: string } | undefined): string[] {
  const summary = find(files, "laws/summary.csv");
  if (!summary) return [];
  const laws = table(summary).filter((r) => r.verdict === "VIOLATES").map((r) => r.law ?? "");
  return laws.filter((l) => l !== "" && !(l === "exergy" && laws.includes("secondLaw")))
    .map((l) => LAW_WORD[l] ?? l);
}

const asOutcome = (s: string): SecondLawOutcome | null =>
  s === "HOLDS" || s === "VIOLATES" || s === "NOT_JUDGED" ? s : null;

export function secondLawSurface(
  files: { [relPath: string]: string } | undefined,
): SecondLawSurface {
  const empty: SecondLawSurface = {
    present: false, rows: [], holds: 0, violates: 0, notJudged: 0,
    T0_K: null, runReason: "",
  };
  const ent = find(files, "balances/entropyBalance_byUnit.csv");
  const exe = find(files, "balances/exergyBalance_byUnit.csv");
  const exMeta = find(files, "balances/exergyBalance.meta");
  const summary = find(files, "laws/summary.csv");
  const t0 = num(metaValue(exMeta, "T0_K"));
  const out: SecondLawSurface = { ...empty, T0_K: Number.isFinite(t0) ? t0 : null };

  let runReason = "";
  let sumRow: Record<string, string> | undefined;
  if (summary) {
    sumRow = table(summary).find((r) => r.law === "secondLaw");
    runReason = sumRow?.reason ?? "";
  }
  out.runReason = runReason;

  if (!ent) {
    out.absentReason = runReason !== ""
      ? `the run wrote no second-law ledger (engine: ${runReason})`
      : "the run wrote no second-law ledger (reports/balances/entropyBalance_byUnit.csv is absent; see the run log)";
    out.present = !!exe;
    return out;
  }

  const exByUnit = new Map<string, Record<string, string>>();
  if (exe) for (const r of table(exe)) exByUnit.set(r.unit ?? "", r);

  for (const r of table(ent)) {
    const outcome = asOutcome(r.outcome ?? "");
    const sGen = num(r.S_gen_W_per_K);
    if (outcome === null || r.unit === undefined || r.unit === "") {
      out.rows = [];
      out.absentReason = "malformed entropyBalance_byUnit.csv (a row has no recognized outcome); nothing is drawn";
      out.present = true;
      return out;
    }
    const ex = exByUnit.get(r.unit);
    const exD = ex ? num(ex.Ex_destroyed_kW) : NaN;
    const eta = ex ? num(ex.efficiency) : NaN;
    const kind = r.unit === "PLANT" ? "plant" : r.unit.startsWith("SECTOR:") ? "sector" : "unit";
    const fin = (k: string): number | null => {
      const v = ex ? num(ex[k]) : NaN;
      return Number.isFinite(v) ? v : null;
    };
    out.rows.push({
      unit: r.unit, type: r.type ?? "", kind,
      exBoundaryKW: fin("Ex_boundary_kW"), wSepMinKW: fin("W_sep_min_kW"),
      exResidualKW: fin("Ex_residual_kW"), etaII: fin("eta_II"),
      wSepMinReason: ex?.W_sep_min_reason ?? "",
      sGenWperK: sGen, toleranceWperK: num(r.tolerance_W_per_K),
      exDestroyedKW: Number.isFinite(exD) ? exD : null,
      efficiency: Number.isFinite(eta) ? eta : null,
      outcome,
      reason: [r.reason, r.detail].filter((x) => x && x !== "").join(" — ")
        || (ex?.reason ?? ""),
    });
  }
  out.present = true;

  const sh = num(sumRow?.holds), sv = num(sumRow?.violates), sn = num(sumRow?.notJudged);
  if (Number.isFinite(sh) && Number.isFinite(sv) && Number.isFinite(sn)) {
    out.holds = sh; out.violates = sv; out.notJudged = sn;
  } else {
    for (const r of out.rows) {
      if (r.kind !== "unit") continue;
      if (r.outcome === "HOLDS") out.holds++;
      else if (r.outcome === "VIOLATES") out.violates++;
      else out.notJudged++;
    }
  }
  return out;
}

/** C657a, Plots > Second law: the units, largest exergy destruction first;
 *  a unit the engine did not judge (no exergy row) sorts last. */
export function secondLawBars(surface: SecondLawSurface): SecondLawRow[] {
  return surface.rows
    .filter((r) => r.kind === "unit")
    .slice()
    .sort((a, b) => (b.exDestroyedKW ?? -Infinity) - (a.exDestroyedKW ?? -Infinity));
}

/*  C550 S2c: the phase-stability certificate a column publishes (opt-in
 *  `certifyLiquids yes;`).  Read from the unit KPIs the engine stamped
 *  (ColumnLiquidStability.cpp, certifyStages); a unit without all four KPIs
 *  has no row, and no row means no block -- no placeholder.  */
export interface StabilityCertificateRow {
  unit: string;
  proven: number;
  certUnstable: number;
  undecided: number;
  notCertifiable: number;
}

export function stabilityCertificateRows(
  kpis: { [unit: string]: { [key: string]: number } } | undefined,
): StabilityCertificateRow[] {
  const out: StabilityCertificateRow[] = [];
  for (const [unit, k] of Object.entries(kpis ?? {})) {
    const p = k["stagesProven"], u = k["stagesCertUnstable"],
          d = k["stagesUndecided"], n = k["stagesNotCertifiable"];
    if ([p, u, d, n].every((v) => typeof v === "number" && Number.isFinite(v)))
      out.push({ unit, proven: p!, certUnstable: u!, undecided: d!, notCertifiable: n! });
  }
  return out;
}

/** C661 B1, Plots > Second law: the work the plant is given against the least
 *  work of separation, on the PLANT row (null when the engine gave no
 *  W_sep_min; the reason is then the engine's own). */
export interface LeastWorkBar {
  actualKW: number;
  leastKW: number;
  etaII: number | null;
}
export function leastWorkBar(surface: SecondLawSurface): LeastWorkBar | null {
  const p = surface.rows.find((r) => r.kind === "plant");
  if (!p || p.wSepMinKW === null) return null;
  const W = p.wSepMinKW !== null && p.etaII !== null && p.etaII > 0 ? p.wSepMinKW / p.etaII : NaN;
  if (!Number.isFinite(W)) return null;
  return { actualKW: W, leastKW: p.wSepMinKW, etaII: p.etaII };
}
