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

/*---------------------------------------------------------------------------*\
  reactorYieldFacts -- what the step "Excess, yield and selectivity" of the
  chapter `reactor-balances` (BACKLOG C771) reads from four shipped cases, and
  the arithmetic the page does on their flows, as pure functions.

  ENGINE: the molar flow of every species in the feed and product streams of
    steady/reactors/cstr03_series_selectivity   A -> B -> C in a stirred tank
    steady/reactors/pfr03_series_selectivity    the same network in a tube,
                                                same kinetics, T and V_R
    steady/reactors/conversion02_parallel_selectivity   A -> B and A -> C,
                                                the extents given
    steady/reactors/conversion01_hda            toluene + H2 -> benzene + CH4,
                                                H2 fed in excess
  (stream total flow in kmol/s times the mole fraction, in mol/s) and the
  conversion kpi of the HDA run.

  PAGE: the conversion, the yield on the feed, the selectivity on the reacted
  reactant, their identity Y = S X, the ratio of two products, the stoichiometric
  need of the second reactant, its excess and its conversion.  Nothing here is
  a property or a model.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";

export const SERIES_TANK_WITNESS = "steady/reactors/cstr03_series_selectivity";
export const SERIES_TUBE_WITNESS = "steady/reactors/pfr03_series_selectivity";
export const PARALLEL_WITNESS = "steady/reactors/conversion02_parallel_selectivity";
export const EXCESS_WITNESS = "steady/reactors/conversion01_hda";

/** The streams of the three selectivity cases. */
export const YIELD_STREAMS = { feed: "feed", out: "product" } as const;
/** The cases' toy species and the coefficients of their wanted step, 5 A -> 3 B (held to constant/reactions by the test). */
export const SELECTIVITY_SPECIES = { A: "compA", D: "compB", U: "compC", nuA: 5, nuD: 3 } as const;
/** HDA: toluene (A, limiting, as the case declares) and H2 (B), coefficients 1 and 1. */
export const EXCESS_SPECIES = { A: "toluene", B: "H2", nuA: 1, nuB: 1 } as const;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Molar flow (mol/s) of a species in a stream of a run: total (kmol/s) x mole fraction x 1000. */
export function flowOf(r: RunResult | null | undefined, stream: string, species: string): number | null {
  const st = r?.streams.find((x) => x.name === stream);
  const F = fin(st?.F);
  if (!st || F === null) return null;
  return F * 1000 * (st.composition?.[species] ?? 0);
}

export interface YieldFacts {
  FA0: number | null; FA: number | null; FD: number | null; FU: number | null;
  /** PAGE: conversion of A */
  X: number | null;
  /** PAGE: yield of D on the A fed, F_D / (F_A0 nu_D/nu_A) */
  Y: number | null;
  /** PAGE: selectivity of D on the A reacted, F_D / ((F_A0 - F_A) nu_D/nu_A) */
  S_A: number | null;
  /** PAGE: moles of D per mole of U, F_D / F_U */
  S_DU: number | null;
  /** PAGE: Y - S_A X, zero by identity */
  identity: number | null;
}

/** The yield, the selectivity and the conversion of one selectivity case (feed free of D and U). */
export function yieldFacts(r: RunResult | null | undefined): YieldFacts {
  const S = SELECTIVITY_SPECIES, st = YIELD_STREAMS;
  const FA0 = flowOf(r, st.feed, S.A), FA = flowOf(r, st.out, S.A);
  const FD = flowOf(r, st.out, S.D), FU = flowOf(r, st.out, S.U);
  const ok = FA0 !== null && FA !== null && FD !== null && FU !== null && FA0 > 0;
  const X = ok ? (FA0! - FA!) / FA0! : null;
  const ratio = S.nuD / S.nuA;
  const Y = ok ? FD! / (FA0! * ratio) : null;
  const S_A = ok && FA0! - FA! > 0 ? FD! / ((FA0! - FA!) * ratio) : null;
  return {
    FA0, FA, FD, FU, X, Y, S_A,
    S_DU: ok && FU! > 0 ? FD! / FU! : null,
    identity: Y !== null && S_A !== null && X !== null ? Y - S_A * X : null,
  };
}

export interface ExcessFacts {
  FA0: number | null; FB0: number | null; FA: number | null; FB: number | null;
  /** PAGE: F_A0 nu_B / nu_A, mol/s */
  FBst: number | null;
  /** PAGE: percent excess of B, 100 (F_B0 - F_B^st) / F_B^st */
  excessPct: number | null;
  /** PAGE: conversion of A and of B, and X / (1 + excess) */
  XA: number | null; XB: number | null; XB_predicted: number | null;
  /** the engine's conversion kpi of the reactor */
  X_kpi: number | null;
}

export function excessFacts(r: RunResult | null | undefined, unit = "reactor"): ExcessFacts {
  const S = EXCESS_SPECIES, st = YIELD_STREAMS;
  const FA0 = flowOf(r, st.feed, S.A), FB0 = flowOf(r, st.feed, S.B);
  const FA = flowOf(r, st.out, S.A), FB = flowOf(r, st.out, S.B);
  const ok = FA0 !== null && FB0 !== null && FA !== null && FB !== null && FA0 > 0 && FB0 > 0;
  const FBst = FA0 !== null ? FA0 * S.nuB / S.nuA : null;
  const exc = ok && FBst! > 0 ? (FB0! - FBst!) / FBst! : null;
  const XA = ok ? (FA0! - FA!) / FA0! : null;
  return {
    FA0, FB0, FA, FB, FBst,
    excessPct: exc !== null ? 100 * exc : null,
    XA, XB: ok ? (FB0! - FB!) / FB0! : null,
    XB_predicted: XA !== null && exc !== null ? XA / (1 + exc) : null,
    X_kpi: fin(r?.kpis?.[unit]?.["conversion"]),
  };
}
