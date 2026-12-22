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
  glassColumn -- one column run as the MODEL OBJECT of the glass-column figure
  (C672; docs/design/c672-glass-column.md section 5.2), and that object's
  drawing geometry as plain numbers.

  ZERO PHYSICS IN TYPESCRIPT.  Every number here is one the engine printed:
  the stage profile (T, x_i, y_i, the feed marker), the tray rating
  (floodApproach, dP_Pa, h_backup_mm, sigma) when the case declares
  `hydraulics {}`, the duties and flows of the KPIs, and the reflux, boil-up,
  overhead and sump streams of `columnParts`.  What this module does itself is
  ARITHMETIC the page owns and says so: K = y/x of a stage, the page's stage
  balance residual (only where the engine publishes L_j and V_j, which the full
  MESH does not yet: C672 S1), the overall component balance over the engine's
  streams, and the position of a value on a colour ramp.

  DEGRADES, NEVER INVENTS.  A run without `hydraulics {}` has no `rating`; a
  run whose profile has no `L_kmol_h` / `V_kmol_h` columns has no stage traffic,
  and `stageBalance` answers null; no clear-liquid height is drawn unless the
  engine publishes the weir crest `h_ow_mm` (S1) and the weir height is given.
\*---------------------------------------------------------------------------*/

import type { RunResult, ColumnPartStream } from "../adapters/SolverAdapter.js";

const SECONDS_PER_HOUR = 3600;

/** The tray rating the engine published for one tray (absent without `hydraulics {}`). */
export interface StageRating {
  /** Fraction of the flooding velocity (1 = flooding). */
  floodApproach: number;
  /** Tray pressure drop [Pa]. */
  dP_Pa: number;
  /** Downcomer liquid backup [mm of liquid]. */
  h_backup_mm: number;
  /** Surface tension the rating used [N/m]. */
  sigma: number;
  /** Weir crest [mm], only once the engine publishes it (S1); otherwise undefined. */
  h_ow_mm?: number;
  /** True when the engine's weep check flags the tray (S1); undefined when not published. */
  weeps?: boolean;
}

export interface GlassStage {
  /** 1 = top tray, N = the reboiler. */
  stage: number;
  /** Temperature [K]. */
  T: number;
  /** Liquid and vapour mole fractions leaving the stage, by component. */
  x: { [c: string]: number };
  y: { [c: string]: number };
  isFeed: boolean;
  /** Stage N: the reboiler, which carries no tray and so no rating. */
  isReboiler: boolean;
  /** Liquid and vapour flows leaving the stage [kmol/h]: ONLY where the engine publishes them. */
  L?: number;
  V?: number;
  /** The Murphree vapour efficiency the engine applied to the stage, where the run publishes it. */
  EMV?: number;
  rating?: StageRating;
}

/** An internal stream of `columnParts`, flows in kmol/h. */
export interface GlassStream {
  F_kmolh: number; T: number; P: number; vf: number;
  composition: { [c: string]: number };
}

export interface GlassColumn {
  unit: string;
  N: number;
  feedStage: number;
  components: string[];
  /** The light key: the component richest in the vapour off stage 1. */
  lightKey: string;
  stages: GlassStage[];
  R: number;
  /** Distillate, bottoms, feed [kmol/h] (F = D + B). */
  D: number; B: number; F: number;
  /** Feed state from the KPIs (absent where the run publishes none). */
  feed: { q?: number; T_bubble?: number; T_dew?: number; stream?: GlassStream };
  /** Duties [kW]: the condenser's is negative (heat leaves). */
  Q_condenser_kW: number;
  Q_reboiler_kW: number;
  /** The engine's boil-up V_N [kmol/h] and ratio V_N / B. */
  V_boilup_kmolh: number;
  boilupRatio?: number;
  T_top: number; T_bottom: number;
  /** The internal streams `columnParts` publishes (overhead, condensate, reflux, boilup, sumpLiquid). */
  parts: { [name: string]: GlassStream };
  condenserVariant?: string;
  /** Column-wide rating KPIs, present with `hydraulics {}`. */
  rating?: {
    diameter_m: number; floodApproach_max: number; floodStage: number;
    dP_column_kPa: number; downcomerBackup_max_mm: number;
    downcomerFloodStages: number; weepingStages?: number;
  };
  /** True when the engine published the stage traffic (S1) in the profile. */
  hasTraffic: boolean;
  /** Engine KPIs `nFeeds`, `nSideDraws` (undefined when the run publishes none). */
  nFeeds?: number;
  nSideDraws?: number;
  /** A column at total reflux (C1023): no feed and no product, so D = B = F = 0, feedStage = 0 and R is infinite. */
  totalReflux?: TotalRefluxResult;
}

/** What the engine publishes of a total-reflux run: the efficiency experiment (light key, Theory Guide sec:total-reflux). */
export interface TotalRefluxResult {
  /** Mole fraction of the light key in the flask, in the reflux and in the liquids leaving the top and the bottom plate. */
  xFlask: number; xReflux: number; xTopPlate: number; xBottomPlate: number;
  /** Mean relative volatility between those two plates, the equilibrium stages between their liquids (Fenske),
   *  the plates between them (page: nTrays - 1), and the ratio, the overall efficiency. */
  alpha: number; theoretical: number; platesBetween: number; Eo: number;
  /** Mean Murphree vapour efficiency of the plates. */
  EMV: number;
}

const stream = (s: ColumnPartStream): GlassStream => ({
  F_kmolh: s.F * SECONDS_PER_HOUR, T: s.T, P: s.P, vf: s.vf, composition: { ...s.composition },
});

/** Read the one column of a finished run, or null when the run has none. */
export function readGlassColumn(r: RunResult | null | undefined): GlassColumn | null {
  if (!r?.kpis || !r.profiles) return null;
  for (const [unit, k] of Object.entries(r.kpis)) {
    const has = (keys: readonly string[]): boolean => keys.every((key) => typeof k[key] === "number");
    const atTotalReflux = has(["x_reflux_LK", "x_reboiler_LK", "x_topTray_LK", "x_bottomTray_LK", "alpha_mean",
      "theoreticalStages_trays", "overallTrayEfficiency", "E_MV_mean", "V_boilup", "nTrays"]);
    if (!has(["nStages", "Q_condenser_kW", "Q_reboiler_kW", "T_top", "T_bottom"])) continue;
    if (!atTotalReflux && !has(["feedStage", "R", "D", "B", "V_boilup_kmol_h"])) continue;
    const prof = r.profiles.find((p) => p.unit === unit);
    if (!prof) continue;
    const cols = prof.columns;
    const comps = Object.keys(cols).filter((n) => n.startsWith("x_")).map((n) => n.slice(2))
      .filter((c) => Array.isArray(cols[`y_${c}`]));
    const T = cols["T"], stage = cols["stage"];
    if (!T || !stage || comps.length < 2 || T.length < 3) continue;
    const N = T.length;
    const feedStage = atTotalReflux ? 0 : k["feedStage"]!;
    const L = cols["L_kmol_h"], V = cols["V_kmol_h"];
    const hasTraffic = !!L && !!V && L.length === N && V.length === N;
    const fl = cols["floodApproach"], dp = cols["dP_Pa"], hb = cols["h_backup_mm"], sg = cols["sigma"];
    const hasRating = !!fl && !!dp && !!hb && !!sg;
    const how = cols["h_ow_mm"], wp = cols["weeps"], em = cols["E_MV"];
    const stages: GlassStage[] = [];
    for (let j = 0; j < N; ++j) {
      const x: { [c: string]: number } = {}, y: { [c: string]: number } = {};
      for (const c of comps) { x[c] = cols[`x_${c}`]![j]!; y[c] = cols[`y_${c}`]![j]!; }
      const isReboiler = j === N - 1;
      const st: GlassStage = {
        stage: stage[j]!, T: T[j]!, x, y, isFeed: stage[j]! === feedStage, isReboiler,
      };
      if (hasTraffic) { st.L = L![j]!; st.V = V![j]!; }
      else if (atTotalReflux && V?.length === N) st.V = V[j]!;
      if (em && !isReboiler) st.EMV = em[j]!;
      if (hasRating && !isReboiler) {
        st.rating = { floodApproach: fl![j]!, dP_Pa: dp![j]!, h_backup_mm: hb![j]!, sigma: sg![j]! };
        if (how) st.rating.h_ow_mm = how[j]!;
        if (wp) st.rating.weeps = wp[j]! > 0.5;
      }
      stages.push(st);
    }
    let lightKey = comps[0]!, best = -Infinity;
    for (const c of comps) if (stages[0]!.y[c]! > best) { best = stages[0]!.y[c]!; lightKey = c; }

    const cp = r.columnParts?.[unit];
    const parts: { [name: string]: GlassStream } = {};
    for (const [name, s] of Object.entries(cp?.streams ?? {})) parts[name] = stream(s);
    const qKey = Object.keys(k).find((n) => /^feed_.*_q$/.test(n));
    const feedName = qKey ? qKey.slice(5, -2) : undefined;
    const feedStream = r.streams.find((s) => s.name === feedName && s.role === "feed")
      ?? r.streams.find((s) => s.role === "feed");
    const D = (k["D"] ?? 0) * SECONDS_PER_HOUR, B = (k["B"] ?? 0) * SECONDS_PER_HOUR;
    const col: GlassColumn = {
      unit, N, feedStage, components: comps, lightKey, stages, R: atTotalReflux ? Infinity : k["R"]!, D, B, F: D + B,
      feed: {
        ...(qKey ? { q: k[qKey]! } : {}),
        ...(feedName && typeof k[`feed_${feedName}_T_bubble`] === "number" ? { T_bubble: k[`feed_${feedName}_T_bubble`]! } : {}),
        ...(feedName && typeof k[`feed_${feedName}_T_dew`] === "number" ? { T_dew: k[`feed_${feedName}_T_dew`]! } : {}),
        ...(feedStream ? { stream: { F_kmolh: feedStream.F * SECONDS_PER_HOUR, T: feedStream.T, P: feedStream.P,
          vf: feedStream.vf ?? NaN, composition: { ...(feedStream.composition ?? {}) } } } : {}),
      },
      Q_condenser_kW: k["Q_condenser_kW"]!, Q_reboiler_kW: k["Q_reboiler_kW"]!,
      V_boilup_kmolh: atTotalReflux ? k["V_boilup"]! * SECONDS_PER_HOUR : k["V_boilup_kmol_h"]!,
      T_top: k["T_top"]!, T_bottom: k["T_bottom"]!, parts, hasTraffic,
    };
    if (atTotalReflux) col.totalReflux = {
      xFlask: k["x_reboiler_LK"]!, xReflux: k["x_reflux_LK"]!, xTopPlate: k["x_topTray_LK"]!, xBottomPlate: k["x_bottomTray_LK"]!,
      alpha: k["alpha_mean"]!, theoretical: k["theoreticalStages_trays"]!, platesBetween: k["nTrays"]! - 1,
      Eo: k["overallTrayEfficiency"]!, EMV: k["E_MV_mean"]!,
    };
    if (typeof k["nFeeds"] === "number") col.nFeeds = k["nFeeds"];
    if (typeof k["nSideDraws"] === "number") col.nSideDraws = k["nSideDraws"];
    if (typeof k["boilupRatio"] === "number") col.boilupRatio = k["boilupRatio"];
    const cond = cp?.parts.find((p) => p.kind === "condenser");
    if (cond) col.condenserVariant = cond.variant;
    if (typeof k["diameter"] === "number" && typeof k["floodApproach_max"] === "number") {
      col.rating = {
        diameter_m: k["diameter"]!, floodApproach_max: k["floodApproach_max"]!,
        floodStage: k["floodStage"] ?? NaN, dP_column_kPa: k["dP_column_kPa"] ?? NaN,
        downcomerBackup_max_mm: k["downcomerBackup_max_mm"] ?? NaN,
        downcomerFloodStages: k["downcomerFloodStages"] ?? 0,
        ...(typeof k["weepingStages"] === "number" ? { weepingStages: k["weepingStages"]! } : {}),
      };
    }
    return col;
  }
  return null;
}

// ---- the page's arithmetic over engine numbers ---------------------------------------

/** K = y / x of a component on a stage (page arithmetic on two engine numbers). */
export function kValue(s: GlassStage, c: string): number | null {
  const x = s.x[c];
  return x !== undefined && x > 0 ? s.y[c]! / x : null;
}

/** The page's balance of stage j, V_(j+1) + L_(j-1) + F_j - V_j - L_j [kmol/h],
 *  or null where the run does not publish the stage traffic (the full MESH
 *  until C672 S1).  F_j is the feed on its stage.  Stage 1's L_0 is the reflux
 *  (the engine's `reflux` stream); the reboiler (stage N) has no V_(N+1). */
export function stageBalance(col: GlassColumn, j: number): number | null {
  if (!col.hasTraffic) return null;
  const s = col.stages[j - 1];
  if (!s || s.L === undefined || s.V === undefined) return null;
  const Vbelow = j < col.N ? col.stages[j]!.V ?? 0 : 0;
  const Labove = j > 1 ? col.stages[j - 2]!.L ?? 0 : col.parts["reflux"]?.F_kmolh ?? col.R * col.D;
  const Fj = s.isFeed ? col.feed.stream?.F_kmolh ?? col.F : 0;
  return Vbelow + Labove + Fj - s.V - s.L;
}

export interface ComponentBalanceRow {
  component: string;
  in_kmolh: number;
  out_kmolh: number;
  residual_kmolh: number;
}

/** F z_i against D x_D,i + B x_B,i over the engine's feed and profile.  The distillate is the
 *  condensate's composition (a total condenser), the bottoms the liquid leaving the reboiler,
 *  stage N of the profile; null where the run publishes no feed stream or no condensate. */
export function componentBalance(col: GlassColumn): ComponentBalanceRow[] | null {
  const f = col.feed.stream, d = col.parts["condensate"], b = col.stages[col.N - 1]?.x;
  if (!f || !d || !b) return null;
  return col.components.map((c) => {
    const inn = col.F * (f.composition[c] ?? 0);
    const out = col.D * (d.composition[c] ?? 0) + col.B * (b[c] ?? 0);
    return { component: c, in_kmolh: inn, out_kmolh: out, residual_kmolh: inn - out };
  });
}

// ---- the stage traffic from the envelope balances (C672 3D design, section 3.1) -----

/** Below this |y_(j+1) - x_j| of the best component a cut is a pinch: no traffic is drawn. */
export const PINCH_TOLERANCE = 1e-3;

/** The traffic of a column: flows LEAVING each stage [kmol/h] (index j-1 = stage j), or null where
 *  the cut is a pinch.  `origin` is "engine" when the profile publishes L_kmol_h, V_kmol_h,
 *  "page" when they are derived here from the engine's x, y, D, B. */
export interface StageTraffic {
  refused?: undefined;
  origin: "engine" | "page";
  L: (number | null)[];
  V: (number | null)[];
  /** Page derivation only: the component whose |y_(j+1) - x_j| was largest at cut j (index j-1, j = 1..N-1). */
  cutComponent: (string | null)[];
}
export interface TrafficRefused { refused: string }

/** The reason a run has no derived traffic, or null where it has some (a reading helper for pages
 *  that show the reason without branching on the field's name). */
export function trafficDerived(t: StageTraffic | TrafficRefused): t is StageTraffic {
  return t.refused === undefined;
}

/** (see trafficDerived) */
export function trafficWhyNot(t: StageTraffic | TrafficRefused): string | null {
  return t.refused === undefined ? null : t.refused;
}

/**
 * L_j, V_j on every stage from the balances on the envelopes cut between stages j and j+1
 * (identities of the engine's converged solution, not constant molar overflow):
 *   above the feed (j < feedStage):  L_j = D (x_D - y_(j+1)) / (y_(j+1) - x_j),  V_(j+1) = L_j + D
 *   feed and below (j >= feedStage): V_(j+1) = B (x_j - x_B) / (y_(j+1) - x_j),  L_j = V_(j+1) + B
 * with x_D the condensate's composition (total condenser), x_B the liquid of stage N.  The ends are
 * the engine's own: V_1 = D + reflux (= D (R + 1)), L_N = B.  The component with the largest
 * |y_(j+1) - x_j| is used; a cut below PINCH_TOLERANCE gives null for L_j and V_(j+1) (a stage
 * flow whose two cuts are both pinches is null).  Refused (never guessed) for several feeds, a
 * side draw, a partial condenser, or a run without the condensate stream.  Where the engine
 * publishes the traffic (S1) the engine's columns are returned.
 * At total reflux every cut carries the same flow up and down (nothing leaves the column), so
 * L_j = V_(j+1) on the engine's own V, and the flask gives back no liquid (L_N = 0).
 */
export function deriveTraffic(col: GlassColumn): StageTraffic | TrafficRefused {
  const N = col.N;
  if (col.hasTraffic)
    return { origin: "engine", L: col.stages.map((s) => s.L ?? null), V: col.stages.map((s) => s.V ?? null), cutComponent: [] };
  if (col.totalReflux) {
    const v = col.stages.map((s) => s.V ?? null);
    return { origin: "page", L: v.map((_, i) => (i === N - 1 ? 0 : v[i + 1]!)), V: v, cutComponent: [] };
  }
  if (col.nFeeds !== 1) return { refused: `${col.nFeeds ?? "an unknown number of"} feeds: the envelope balance is derived for one feed only` };
  if ((col.nSideDraws ?? 0) > 0) return { refused: "a side draw: the envelope balance is derived for two products only" };
  if (col.condenserVariant !== undefined && col.condenserVariant !== "total")
    return { refused: `condenser variant "${col.condenserVariant}": x_D is the condensate of a total condenser` };
  const xD = col.parts["condensate"]?.composition;
  if (!xD) return { refused: "the run publishes no condensate stream (x_D)" };
  const xB = col.stages[N - 1]!.x;
  const reflux = col.parts["reflux"]?.F_kmolh ?? col.R * col.D;
  const L: (number | null)[] = new Array(N).fill(null);
  const V: (number | null)[] = new Array(N).fill(null);
  const cutComponent: (string | null)[] = new Array(N - 1).fill(null);
  V[0] = col.D + reflux;
  L[N - 1] = col.B;
  for (let j = 1; j <= N - 1; ++j) {
    const xj = col.stages[j - 1]!.x, yn = col.stages[j]!.y;
    let c = col.components[0]!, d = 0;
    for (const k of col.components) { const dk = yn[k]! - xj[k]!; if (Math.abs(dk) > Math.abs(d)) { d = dk; c = k; } }
    if (Math.abs(d) < PINCH_TOLERANCE) continue;
    cutComponent[j - 1] = c;
    if (j < col.feedStage) {
      const Lj = col.D * ((xD[c] ?? 0) - yn[c]!) / d;
      L[j - 1] = Lj; V[j] = Lj + col.D;
    } else {
      const Vn = col.B * (xj[c]! - xB[c]!) / d;
      V[j] = Vn; L[j - 1] = Vn + col.B;
    }
  }
  return { origin: "page", L, V, cutComponent };
}

/** The residual of the component balance over the envelope of the cut after stage j [kmol/h of
 *  component c]: above the feed V_(j+1) y_(j+1) - L_j x_j - D x_D, at and below it
 *  L_j x_j - V_(j+1) y_(j+1) - B x_B.  Null where the cut has no traffic. */
export function envelopeResidual(col: GlassColumn, t: StageTraffic, j: number, c: string): number | null {
  const Lj = t.L[j - 1], Vn = t.V[j];
  const xD = col.parts["condensate"]?.composition[c];
  if (Lj === null || Lj === undefined || Vn === null || Vn === undefined || xD === undefined || j < 1 || j > col.N - 1) return null;
  const yn = col.stages[j]!.y[c]!, xj = col.stages[j - 1]!.x[c]!;
  return j < col.feedStage ? Vn * yn - Lj * xj - col.D * xD
    : Lj * xj - Vn * yn - col.B * col.stages[col.N - 1]!.x[c]!;
}

// ---- the 3D scene's numbers (C672 3D design, sections 3.2 and 11) -------------------

/** What the case declares in `hydraulics {}`, in SI (m, fractions): the caller reads it from the
 *  case; without it the scene has no levels and no froth. */
export interface DeclaredHydraulics {
  traySpacing_m?: number;
  weirHeight_m?: number;
  diameter_m?: number;
  downcomerAreaFraction?: number;
}

export interface Plate3d {
  stage: number;
  /** Colour inputs (engine: the profile's x, y, T of the stage). */
  xLight: number; yLight: number; T: number;
  isFeed: boolean; isReboiler: boolean;
  /** Liquid leaving the stage L_j [kmol/h] (page, from deriveTraffic; null at a pinch or when refused):
   *  drives the downcomer film. */
  downcomerFlow_kmolh: number | null;
  /** Vapour leaving the stage V_j [kmol/h] (page); null likewise. */
  vapourFlow_kmolh: number | null;
  /** Height of the plate above the lowest plate [m], true scale; null without a declared spacing. */
  z_m: number | null;
  /** Clear-liquid depth [mm] = weirHeight (+ crest h_ow_mm when the engine publishes it, S1).  Null without
   *  `hydraulics {}` (no weir) or on the reboiler.  `crestPublished` false: "crest not published". */
  clearLiquid_mm: number | null;
  crestPublished: boolean;
  /** Superficial vapour velocity u_j = V_j R T_j / (P A_net) [m/s] (page; ideal gas, A_net = pi/4 D^2 (1 - downcomer fraction)). */
  vapourVelocity_ms: number | null;
  /** Bubbling intensity 0..1 = V_j / max V (page), only with the rating present. */
  frothIntensity: number | null;
  /** ILLUSTRATIVE: froth height / spacing = floodApproach clamped to 0..1 (the engine computes no froth height). */
  frothHeightFraction: number | null;
  /** Engine: floodApproach of the plate (null without a rating). */
  floodApproach: number | null;
  /** Engine: pressure drop of the plate dP_Pa (null without a rating). */
  dP_Pa: number | null;
  /** Engine: downcomer backup h_backup_mm; as a fraction of the spacing (true scale) when the spacing is declared. */
  downcomerBackup_mm: number | null;
  downcomerBackupFraction: number | null;
  /** Flags: flooded = floodApproach >= 1; downcomerFlooded = backup above 0.5 (spacing + weir); weeps = the
   *  engine's flag, null while not published (S1). */
  flooded: boolean | null;
  downcomerFlooded: boolean | null;
  weeps: boolean | null;
  /** Engine: the Murphree vapour efficiency applied to the plate (null where the run publishes none). */
  EMV: number | null;
}

export interface ColumnScene3d {
  unit: string;
  lightKey: string;
  /** Traffic origin: "page" (balance on the engine's x, y, D, B) or "engine"; undefined when refused. */
  trafficOrigin?: "page" | "engine";
  trafficRefused?: string;
  plates: Plate3d[];
  /** True-scale geometry [m]; null where `hydraulics {}` is not declared (diameter: or the run's `diameter`). */
  geometry: { diameter_m: number | null; traySpacing_m: number | null; weirHeight_m: number | null; height_m: number | null };
  /** Engine: duties [kW], flows [kmol/h], temperatures [K]. */
  condenser: { duty_kW: number; T_top: number };
  reboiler: { duty_kW: number; T_bottom: number };
  reflux_kmolh: number; boilup_kmolh: number; distillate_kmolh: number; bottoms_kmolh: number;
  /** Engine: the reflux ratio of the run (KPI `R`). */
  refluxRatio: number;
  /** Feed flow [kmol/h] and its origin: "engine" = the run's one feed stream; "page" = D + B (several feeds,
   *  or a run that publishes no feed stream). */
  feed_kmolh: number; feedOrigin: "engine" | "page";
  /** Column pressure [Pa] (engine overhead stream); null if not published. */
  P_Pa: number | null;
  /** Engine KPI `weepingStages`: the number of trays the weep check flags; null where the run publishes none. */
  weepingStages: number | null;
  /** The run is at total reflux: no feed, no product and no reflux ratio are drawn. */
  totalReflux: boolean;
}

const R_GAS = 8.314462618;

export function columnScene3d(col: GlassColumn, hyd?: DeclaredHydraulics): ColumnScene3d {
  const traffic = deriveTraffic(col);
  const L = traffic.refused === undefined ? traffic.L : null;
  const V = traffic.refused === undefined ? traffic.V : null;
  const spacing = hyd?.traySpacing_m ?? null, weir = hyd?.weirHeight_m ?? null;
  const diameter = hyd?.diameter_m ?? col.rating?.diameter_m ?? null;
  const Ad = hyd?.downcomerAreaFraction ?? null;
  const P = col.parts["overhead"]?.P ?? col.parts["condensate"]?.P ?? null;
  const nTray = col.N - 1;
  const Vmax = V ? Math.max(...V.filter((v): v is number => v !== null), 0) : 0;
  const lk = col.lightKey;
  const plates: Plate3d[] = col.stages.map((s, i) => {
    const r = s.rating;
    const hasHyd = !!r && !s.isReboiler;
    const Vj = V ? V[i] ?? null : null;
    const u = Vj !== null && hasHyd && P !== null && diameter !== null && Ad !== null
      ? (Vj / SECONDS_PER_HOUR * 1000) * R_GAS * s.T / (P * (Math.PI / 4) * diameter * diameter * (1 - Ad))
      : null;
    const flooded = r ? r.floodApproach >= 1 : null;
    const dcLimit_mm = spacing !== null && weir !== null ? 0.5 * (spacing + weir) * 1000 : null;
    return {
      stage: s.stage, xLight: s.x[lk]!, yLight: s.y[lk]!, T: s.T, isFeed: s.isFeed, isReboiler: s.isReboiler,
      downcomerFlow_kmolh: L ? L[i] ?? null : null,
      vapourFlow_kmolh: Vj,
      z_m: spacing !== null && !s.isReboiler ? (nTray - s.stage) * spacing : null,
      clearLiquid_mm: hasHyd && weir !== null ? weir * 1000 + (r!.h_ow_mm ?? 0) : null,
      crestPublished: hasHyd && r!.h_ow_mm !== undefined,
      vapourVelocity_ms: u,
      frothIntensity: hasHyd && Vj !== null && Vmax > 0 ? Vj / Vmax : null,
      frothHeightFraction: hasHyd ? clamp01(r!.floodApproach) : null,
      floodApproach: r ? r.floodApproach : null,
      dP_Pa: r ? r.dP_Pa : null,
      downcomerBackup_mm: r ? r.h_backup_mm : null,
      downcomerBackupFraction: r && spacing !== null ? clamp01(r.h_backup_mm / (spacing * 1000)) : null,
      flooded,
      downcomerFlooded: r && dcLimit_mm !== null ? r.h_backup_mm > dcLimit_mm : null,
      weeps: r && r.weeps !== undefined ? r.weeps : null,
      EMV: s.EMV ?? null,
    };
  });
  return {
    unit: col.unit, lightKey: lk,
    ...(traffic.refused === undefined ? { trafficOrigin: traffic.origin } : { trafficRefused: traffic.refused }),
    plates,
    geometry: {
      diameter_m: diameter, traySpacing_m: spacing, weirHeight_m: weir,
      height_m: spacing !== null ? (nTray - 1) * spacing : null,
    },
    condenser: { duty_kW: col.Q_condenser_kW, T_top: col.T_top },
    reboiler: { duty_kW: col.Q_reboiler_kW, T_bottom: col.T_bottom },
    reflux_kmolh: col.parts["reflux"]?.F_kmolh ?? col.R * col.D,
    boilup_kmolh: col.parts["boilup"]?.F_kmolh ?? col.V_boilup_kmolh,
    distillate_kmolh: col.D, bottoms_kmolh: col.B, P_Pa: P,
    refluxRatio: col.R, ...feedFlow(col),
    weepingStages: col.rating?.weepingStages ?? null,
    totalReflux: col.totalReflux !== undefined,
  };
}

/** The feed flow the figures show: the engine's feed stream where the run has ONE feed and publishes it,
 *  else the page's D + B (marked so by the caller). */
export function feedFlow(col: GlassColumn): { feed_kmolh: number; feedOrigin: "engine" | "page" } {
  const f = col.feed.stream?.F_kmolh;
  return col.nFeeds === 1 && typeof f === "number" && Number.isFinite(f)
    ? { feed_kmolh: f, feedOrigin: "engine" } : { feed_kmolh: col.F, feedOrigin: "page" };
}

/** A flow in kmol/h with three significant digits, so a pilot's 0.05 kmol/h is not drawn as 0
 *  (review 2026-12-18, 3.1).  ONE format for the SVG figure, the 3D labels and the 3D card. */
export function flowText(v: number): string {
  if (!Number.isFinite(v)) return "-";
  if (v === 0) return "0";
  const a = Math.abs(v);
  return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : Number(v.toPrecision(3)).toString();
}

// ---- the drawing geometry -----------------------------------------------------------

export type ColourMode = "composition" | "temperature";

export interface GlassOptions {
  mode: ColourMode;
  /** Case-declared tray spacing [mm]; with it, the downcomer backup is drawn as a level. */
  traySpacing_mm?: number;
  /** Case-declared weir height [mm]; with it and the engine's weir crest, the clear-liquid height is drawn. */
  weirHeight_mm?: number;
}

export interface GlassTray {
  stage: number;
  /** Centre and half-axes of the tray's rim ellipse. */
  cx: number; cy: number; rx: number; ry: number;
  /** Height of the liquid layer [px], and whether it is the engine's clear-liquid head or decoration. */
  liquidPx: number;
  liquidIsEngine: boolean;
  /** Position on the colour ramp, 0..1, of the liquid and of the vapour space above the tray. */
  liquidT: number; vapourT: number;
  isFeed: boolean; isReboiler: boolean;
  /** Flood gauge: the engine's fraction, with its 0..1 clamp, and whether it is past 1. */
  flood?: { value: number; fill: number; over: boolean };
  /** Downcomer backup level as a fraction of the tray spacing (only with a declared spacing). */
  backupFraction?: number;
  /** Weep drops are drawn only where the engine flags the tray. */
  weeps: boolean;
}

export interface GlassArrow {
  kind: "reflux" | "boilup" | "feed" | "distillate" | "bottoms";
  /** Stroke width [px] proportional to the engine's flow, and that flow [kmol/h]. */
  widthPx: number; flow_kmolh: number;
  x1: number; y1: number; x2: number; y2: number;
}

export interface GlassLegend {
  mode: ColourMode;
  label: string;
  unit: string;
  min: number; max: number;
}

export interface GlassGeometry {
  viewBox: { w: number; h: number };
  shell: { x: number; y: number; w: number; h: number };
  trays: GlassTray[];
  arrows: GlassArrow[];
  condenser: { x: number; y: number; w: number; h: number; duty_kW: number; t: number };
  reboiler: { x: number; y: number; w: number; h: number; duty_kW: number };
  legend: GlassLegend;
  /** Kilomoles per hour that one pixel of arrow width stands for, and the length of the scale bar [px]. */
  arrowScale: { kmolhPerPx: number; barPx: number; barKmolh: number };
  /** True when the tray spacing was compressed (many stages): bubbles are dropped. */
  compressed: boolean;
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Value to ramp position, over [min, max]. */
export function rampPosition(v: number, min: number, max: number): number {
  return max > min ? clamp01((v - min) / (max - min)) : 0.5;
}

/** The ramp range of a mode over a run: mole fraction 0..1, or T_top..T_bottom of the run. */
export function legendOf(col: GlassColumn, mode: ColourMode): GlassLegend {
  if (mode === "composition")
    return { mode, label: `liquid / vapour mole fraction of ${col.lightKey}`, unit: "-", min: 0, max: 1 };
  const T = col.stages.map((s) => s.T);
  return { mode, label: "temperature", unit: "K", min: Math.min(...T), max: Math.max(...T) };
}

/** Plain shapes for the figure: a portrait cut-away.  All sizes are in viewBox units. */
export function glassGeometry(col: GlassColumn, opt: GlassOptions): GlassGeometry {
  const W = 640, shellX = 150, shellW = 170;
  const compressed = col.N > 20;
  const pitch = col.N > 30 ? 20 : compressed ? 26 : 38;
  const top = 156, nTray = col.N - 1;
  const shellH = nTray * pitch + 30;
  const sumpH = 56;
  const H = top + shellH + sumpH + 90;
  const legend = legendOf(col, opt.mode);
  const pos = (v: number) => rampPosition(v, legend.min, legend.max);
  const lk = col.lightKey;

  const maxFlow = Math.max(col.F, feedFlow(col).feed_kmolh, col.D, col.B, col.parts["reflux"]?.F_kmolh ?? 0, col.parts["boilup"]?.F_kmolh ?? 0, 1e-9);
  const kmolhPerPx = maxFlow / 14;
  const barKmolh = Math.pow(10, Math.floor(Math.log10(maxFlow / 2)));
  const barPx = barKmolh / kmolhPerPx;
  const w = (f: number) => Math.max(1.5, f / kmolhPerPx);

  const trays: GlassTray[] = col.stages.map((s) => {
    const idx = s.stage - 1;
    const cy = top + 15 + idx * pitch + (s.isReboiler ? 18 : 0);
    const liqT = opt.mode === "composition" ? pos(s.x[lk]!) : pos(s.T);
    const vapT = opt.mode === "composition" ? pos(s.y[lk]!) : pos(s.T);
    const r = s.rating;
    const engineLiquid = !!r && r.h_ow_mm !== undefined && opt.weirHeight_mm !== undefined && opt.traySpacing_mm !== undefined;
    const liquidPx = s.isReboiler ? 34
      : engineLiquid ? ((opt.weirHeight_mm! + r!.h_ow_mm!) / opt.traySpacing_mm!) * pitch * 4
      : pitch * 0.28;
    return {
      stage: s.stage, cx: shellX + shellW / 2, cy, rx: shellW / 2 - 6, ry: s.isReboiler ? 12 : 9,
      liquidPx, liquidIsEngine: engineLiquid, liquidT: liqT, vapourT: vapT,
      isFeed: s.isFeed, isReboiler: s.isReboiler,
      ...(r ? { flood: { value: r.floodApproach, fill: clamp01(r.floodApproach), over: r.floodApproach > 1 } } : {}),
      ...(r && opt.traySpacing_mm ? { backupFraction: clamp01(r.h_backup_mm / opt.traySpacing_mm) } : {}),
      weeps: r?.weeps === true,
    };
  });

  const cx = shellX + shellW / 2;
  const firstY = trays[0]!.cy, lastY = trays[trays.length - 1]!.cy;
  const reflux = col.parts["reflux"]?.F_kmolh ?? col.R * col.D;
  const boil = col.parts["boilup"]?.F_kmolh ?? col.V_boilup_kmolh;
  const feedY = trays[Math.max(0, col.feedStage - 1)]!.cy;
  const feed = feedFlow(col);
  //  at total reflux only the two internal flows exist
  const arrows = ([
    { kind: "feed", widthPx: w(feed.feed_kmolh), flow_kmolh: feed.feed_kmolh, x1: 24, y1: feedY, x2: shellX + 4, y2: feedY },
    { kind: "reflux", widthPx: w(reflux), flow_kmolh: reflux, x1: cx + 30, y1: 104, x2: cx + 30, y2: firstY - 24 },
    { kind: "distillate", widthPx: w(col.D), flow_kmolh: col.D, x1: 486, y1: 30, x2: 618, y2: 30 },
    { kind: "boilup", widthPx: w(boil), flow_kmolh: boil, x1: 440, y1: lastY - 6, x2: shellX + shellW + 4, y2: lastY - 6 },
    { kind: "bottoms", widthPx: w(col.B), flow_kmolh: col.B, x1: 492, y1: lastY + 14, x2: 618, y2: lastY + 14 },
  ] as GlassArrow[]).filter((a) => !col.totalReflux || a.kind === "reflux" || a.kind === "boilup");

  return {
    viewBox: { w: W, h: H },
    shell: { x: shellX, y: top - 4, w: shellW, h: shellH + sumpH },
    trays, arrows,
    condenser: { x: 440, y: 20, w: 40, h: 52, duty_kW: col.Q_condenser_kW, t: pos(col.T_top) },
    reboiler: { x: 440, y: lastY - 14, w: 50, h: 44, duty_kW: col.Q_reboiler_kW },
    legend,
    arrowScale: { kmolhPerPx, barPx, barKmolh },
    compressed,
  };
}
