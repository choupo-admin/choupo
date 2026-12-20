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
  runSummary -- WHAT A FLOWSHEET RUN CONCLUDED, READ OFF THE RESULT (DEV.md 4c
  C168, slice 1 "results first, nothing invented").

  The run used to end in a toast that pointed somewhere else ("see Streams")
  and vanished after four seconds; the answer itself was drawn at 6 px on the
  canvas.  The strip that replaces it (ui/RunSummaryStrip.tsx) shows what the
  ENGINE published about the run, and this module decides nothing beyond
  picking those fields out:

    convergence   `converged` (the engine's verdict) and the declared tears'
                  loops it published (`recycleLoops`)
    mass          `globalMassBoundary`: the PROCESS closure where the case
                  declares utility circuits (the engine's own scope), else the
                  total one
    energy        `globalEnergyBoundary`: the residual in kW and, where the
                  engine says a scale exists, its percentage
    advisories    the count the engine raised (and model boundaries, which the
                  toast counted beside them)
    products      every stream whose role is `product`, minus a declared
                  utility circuit's return (the engine stamps `utilityCircuit`)
                  and a stream under observation

  THE ENGINE DECIDES, THE GUI DRAWS (CLAUDE.md §6).  No balance is summed
  here, no closure is divided, no iteration is counted from a residual
  history.  A field the result lacks is `null` and the strip says it is not
  published -- an absence is never filled with a number this file made.
  Pure, so tests/runSummary.test.ts pins it without a DOM.
\*---------------------------------------------------------------------------*/

import type { RunResult, StreamResult } from "../adapters/SolverAdapter.js";
import { massBalance } from "./balances.js";
import { violatedLaws } from "./secondLawSurface.js";

export interface RunSummary {
  /** The engine's `converged`; null when the result carries none. */
  converged: boolean | null;
  /** How many declared tears the engine published a loop for. */
  recycleLoops: number;
  /** The mass closure the engine published, or null. */
  mass: { pct: number | null; scope: "process" | "total"; utilityExcludedPct: number | null } | null;
  /** The plant-boundary first law the engine published, or null. */
  energy: { residualKW: number; pct: number | null } | null;
  advisories: number;
  /** The laws the engine's verdict table says this run violates, in words. */
  violatedLaws: string[];
  /** The sector name when this is a drilled-in sector's INHERITED result
   *  (the numbers come from the parent run); null for a real run. */
  inheritedFrom: string | null;
  /** How many views the CASE declared (system/postDict, C271) the run drew. */
  declaredViews: number;
  modelBoundaries: { total: number; refused: number };
  products: StreamResult[];
}

const finiteOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

export function runSummary(r: RunResult): RunSummary {
  const gm = r.globalMassBoundary;
  //  THE ENGINE EMITS `globalMassBoundary` ONLY WHEN A UTILITY CIRCUIT IS
  //  DECLARED (ResultEmitter.cpp: its comment says a reader that does not find
  //  it reads the massBalance report's single TOTAL scope, which is then the
  //  whole balance).  The report's CSV does not travel to the browser, so the
  //  TOTAL scope is drawn from the same boundary streams the engine stamped
  //  (`role` feed / product, observed feeds excluded) through the one
  //  `massBalance` the Mass-balance plot uses: out / in, as the report's
  //  `closure_pct`.  No streams -> nothing was published -> null; streams but
  //  no mass entering the boundary (a closed cycle) -> `pct: null`, which the
  //  strip says is unavailable, as the report's own `n/a` does.
  let mass: RunSummary["mass"] = null;
  if (gm) {
    mass = gm.declared
      ? { pct: finiteOrNull(gm.process_closure_pct), scope: "process",
          utilityExcludedPct: finiteOrNull(gm.utility_fraction_pct) }
      : { pct: finiteOrNull(gm.total_closure_pct), scope: "total", utilityExcludedPct: null };
  } else if (r.streams.length > 0) {
    const mb = massBalance(r.streams, r.componentMolarMass);
    mass = { pct: mb.totalInSum > 0 ? 100 * mb.totalOutSum / mb.totalInSum : null,
             scope: "total", utilityExcludedPct: null };
  }
  const ge = r.globalEnergyBoundary;
  //  A percentage exists only where the engine says it has a scale
  //  (`residual_pct_available`, then a non-null `residual_pct`).
  const energy: RunSummary["energy"] = ge && finiteOrNull(ge.residual_kW) !== null
    ? { residualKW: ge.residual_kW,
        pct: ge.residual_pct_available === false ? null : finiteOrNull(ge.residual_pct) }
    : null;
  const mb = r.modelBoundaries ?? [];
  return {
    converged: typeof r.converged === "boolean" ? r.converged : null,
    recycleLoops: r.recycleLoops?.length ?? 0,
    mass,
    energy,
    advisories: r.advisories?.length ?? 0,
    violatedLaws: violatedLaws(r.csvFiles),
    inheritedFrom: r.inheritedFrom ?? null,
    declaredViews: (r.postProcessing?.items ?? []).filter((i) => i.origin === "declared").length,
    modelBoundaries: { total: mb.length, refused: mb.filter((b) => b.refused).length },
    products: r.streams.filter((s) => s.role === "product" && !s.utilityCircuit
      && !s.category && !s.observed),
  };
}

/** THE ENGINE'S OWN REASON, from a failed run's log: the LAST line the engine
 *  marked `ERROR:` (the C++ prints it just before it exits), trimmed of the
 *  `[stderr]` prefix the worker adds.  Null when the log carries none -- the
 *  caller then points at the Log and says nothing it cannot back.  C266: a
 *  failed run answered "the Log has the engine's message" and made the
 *  student go and find it. */
export function engineFailureLine(log: string | undefined): string | null {
  if (!log) return null;
  const lines = log.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /^\s*(?:\[stderr\]\s*)?(ERROR:.*\S)\s*$/.exec(lines[i] ?? "");
    const hit = m?.[1];
    if (hit) return hit.length > 240 ? `${hit.slice(0, 237)}...` : hit;
  }
  return null;
}

/** The one sentence a screen reader hears when a run ends (role=status). */
export function runSummarySentence(s: RunSummary | null, phase: "idle" | "running" | "done" | "error"): string {
  if (phase === "running") return "Running…";
  if (phase === "error") return "Run failed — the Log has the engine's message.";
  if (!s) return "Not run yet.";
  const adv = `${s.advisories} advisor${s.advisories === 1 ? "y" : "ies"}`;
  //  A drilled-in sector shows the numbers of the PLANT run it was cut from; the
  //  engine tests convergence and closes the first law once per run, not per
  //  sector, so the sentence says whose verdict it is.
  if (s.inheritedFrom !== null) {
    const v = s.converged === null ? "no convergence verdict was carried over"
      : s.converged ? "the plant run converged" : "the plant run did NOT converge";
    return `Sector ${s.inheritedFrom}: numbers from the plant run (${v}); ${adv}.`;
  }
  const conv = s.converged === null ? "convergence not published"
    : s.converged ? "converged" : "NOT converged";
  return `Run complete: ${conv}; ${adv}.`;
}

/** THE PRODUCTS A RUN PUBLISHED NO STATE FOR (C481, walk finding 8).  A
 *  time-integrated run (choupoCtrl / choupoSemiContinuous) writes its streams to
 *  the `<t>/` directories and publishes no steady stream table (`streams` is
 *  empty: the Streams tab says "no steady streams"), so the strip's products
 *  list, filtered on stream rows, read "none" for a case whose flowsheet plainly
 *  has a product.  "None" and "not published" are different statements, and this
 *  names the graph's own outlets -- a stream a unit produces and no unit
 *  consumes, the rule the stream roles use -- so the strip can say WHICH
 *  products exist without inventing a value for them. */
export function declaredProductNames(flowsheet: unknown): string[] {
  const units = (((flowsheet as { units?: unknown } | null | undefined)?.units) ?? []) as Array<{
    in?: string | string[]; inputs?: string[]; outputs?: string[];
  }>;
  if (!Array.isArray(units)) return [];
  const consumed = new Set<string>();
  const produced: string[] = [];
  for (const u of units) {
    const ins = Array.isArray(u.in) ? u.in : u.in ? [u.in] : [];
    for (const n of ins) consumed.add(n);
    for (const n of u.inputs ?? []) consumed.add(n);
    for (const n of u.outputs ?? []) produced.push(n);
  }
  return produced.filter((n, i) => !consumed.has(n) && produced.indexOf(n) === i);
}
