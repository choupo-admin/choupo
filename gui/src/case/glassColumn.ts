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
}

const stream = (s: ColumnPartStream): GlassStream => ({
  F_kmolh: s.F * SECONDS_PER_HOUR, T: s.T, P: s.P, vf: s.vf, composition: { ...s.composition },
});

/** Read the one column of a finished run, or null when the run has none. */
export function readGlassColumn(r: RunResult | null | undefined): GlassColumn | null {
  if (!r?.kpis || !r.profiles) return null;
  for (const [unit, k] of Object.entries(r.kpis)) {
    const need = ["nStages", "feedStage", "R", "D", "B", "Q_condenser_kW", "Q_reboiler_kW", "V_boilup_kmol_h", "T_top", "T_bottom"];
    if (!need.every((key) => typeof k[key] === "number")) continue;
    const prof = r.profiles.find((p) => p.unit === unit);
    if (!prof) continue;
    const cols = prof.columns;
    const comps = Object.keys(cols).filter((n) => n.startsWith("x_")).map((n) => n.slice(2))
      .filter((c) => Array.isArray(cols[`y_${c}`]));
    const T = cols["T"], stage = cols["stage"];
    if (!T || !stage || comps.length < 2 || T.length < 3) continue;
    const N = T.length;
    const feedStage = k["feedStage"]!;
    const L = cols["L_kmol_h"], V = cols["V_kmol_h"];
    const hasTraffic = !!L && !!V && L.length === N && V.length === N;
    const fl = cols["floodApproach"], dp = cols["dP_Pa"], hb = cols["h_backup_mm"], sg = cols["sigma"];
    const hasRating = !!fl && !!dp && !!hb && !!sg;
    const how = cols["h_ow_mm"], wp = cols["weeps"];
    const stages: GlassStage[] = [];
    for (let j = 0; j < N; ++j) {
      const x: { [c: string]: number } = {}, y: { [c: string]: number } = {};
      for (const c of comps) { x[c] = cols[`x_${c}`]![j]!; y[c] = cols[`y_${c}`]![j]!; }
      const isReboiler = j === N - 1;
      const st: GlassStage = {
        stage: stage[j]!, T: T[j]!, x, y, isFeed: stage[j]! === feedStage, isReboiler,
      };
      if (hasTraffic) { st.L = L![j]!; st.V = V![j]!; }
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
    const D = k["D"]! * SECONDS_PER_HOUR, B = k["B"]! * SECONDS_PER_HOUR;
    const col: GlassColumn = {
      unit, N, feedStage, components: comps, lightKey, stages, R: k["R"]!, D, B, F: D + B,
      feed: {
        ...(qKey ? { q: k[qKey]! } : {}),
        ...(feedName && typeof k[`feed_${feedName}_T_bubble`] === "number" ? { T_bubble: k[`feed_${feedName}_T_bubble`]! } : {}),
        ...(feedName && typeof k[`feed_${feedName}_T_dew`] === "number" ? { T_dew: k[`feed_${feedName}_T_dew`]! } : {}),
        ...(feedStream ? { stream: { F_kmolh: feedStream.F * SECONDS_PER_HOUR, T: feedStream.T, P: feedStream.P,
          vf: feedStream.vf ?? NaN, composition: { ...(feedStream.composition ?? {}) } } } : {}),
      },
      Q_condenser_kW: k["Q_condenser_kW"]!, Q_reboiler_kW: k["Q_reboiler_kW"]!,
      V_boilup_kmolh: k["V_boilup_kmol_h"]!,
      T_top: k["T_top"]!, T_bottom: k["T_bottom"]!, parts, hasTraffic,
    };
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

  const maxFlow = Math.max(col.F, col.D, col.B, col.parts["reflux"]?.F_kmolh ?? 0, col.parts["boilup"]?.F_kmolh ?? 0, 1e-9);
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
  const feedY = trays[col.feedStage - 1]!.cy;
  const arrows: GlassArrow[] = [
    { kind: "feed", widthPx: w(col.F), flow_kmolh: col.F, x1: 24, y1: feedY, x2: shellX + 4, y2: feedY },
    { kind: "reflux", widthPx: w(reflux), flow_kmolh: reflux, x1: cx + 30, y1: 104, x2: cx + 30, y2: firstY - 24 },
    { kind: "distillate", widthPx: w(col.D), flow_kmolh: col.D, x1: 486, y1: 30, x2: 618, y2: 30 },
    { kind: "boilup", widthPx: w(boil), flow_kmolh: boil, x1: 440, y1: lastY - 6, x2: shellX + shellW + 4, y2: lastY - 6 },
    { kind: "bottoms", widthPx: w(col.B), flow_kmolh: col.B, x1: 492, y1: lastY + 14, x2: 618, y2: lastY + 14 },
  ];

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
