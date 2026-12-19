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
  THE PONCHON-SAVARIT GEOMETRY, as pure functions over the engine's own rows.

  SEPARATED FROM THE VIEW deliberately: this file computes the CONSTRUCTION
  (difference point, rays, tie-line stepping) and knows nothing about
  Plotly, so every claim the page makes is testable without a DOM -- the
  same split BjerrumTool and mccabeThiele already use.

  IT COMPUTES NO THERMODYNAMICS.  The two saturation curves and the
  equilibrium ties are READ from the enthalpyConcentration op's CSV; nothing
  here solves a bubble point or evaluates an enthalpy.  What it does is
  GEOMETRY on the points the engine published -- which is exactly what the
  construction is, and is why it can live in TypeScript without violating
  the zero-physics rule.
\*---------------------------------------------------------------------------*/

import { refluxRegime, regimeSentence, type ColumnRegime } from "./refluxRegime.js";

/** One equilibrium as the engine publishes it: BOTH ends of a tie line and
 *  the temperature they share.  Rows are never paired by index downstream --
 *  the op emits the pair together for exactly that reason. */
export interface HxyRow {
  x1: number;      // saturated-liquid composition
  y1: number;      // vapour in equilibrium with it
  T: number;       // K, shared by the pair
  h: number;       // J/mol, saturated liquid at x1
  H: number;       // J/mol, saturated vapour at y1
  /** CONTINUOUS SEGMENT index: it grows by one at every node the engine
   *  refused, so two rows with different `seg` have a refusal between them
   *  and NOTHING may be interpolated across that pair. */
  seg: number;
}

/** Read the op's CSV.  HEADER EQUALITY, not a prefix test: a drifted header
 *  must refuse rather than be read positionally and mis-columned -- the
 *  ThermoML slice paid for that lesson with an x1 column labelled water. */
export function readHxy(csv: string): HxyRow[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const head = lines[0]!.split(",").map((s) => s.trim());
  const iX = head.indexOf("x1");
  const iY = head.indexOf("y1");
  const iT = head.indexOf("T_K");
  const iH = head.indexOf("h_liquid_J_per_mol");
  const iV = head.indexOf("H_vapour_J_per_mol");
  const iS = head.indexOf("status");
  if (iX < 0 || iY < 0 || iT < 0 || iH < 0 || iV < 0) return [];

  //  Every node, refused or not, in grid order: a refused node keeps its
  //  grid coordinate x1 and empty solved fields, so sorting by x1 puts it
  //  exactly where the gap is.  The refused node is NOT kept as a row; it
  //  bumps the segment counter, so a later interpolation can see that a
  //  refusal lies between two neighbours and refuse to bridge them.
  const recs: { x: number; ok: boolean; cells: string[] }[] = [];
  for (let i = 1; i < lines.length; ++i) {
    const c = lines[i]!.split(",");
    const refused = iS >= 0 && (c[iS] ?? "").trim() !== "ok";
    recs.push({ x: Number(c[iX]), ok: !refused, cells: c });
  }
  recs.sort((a, b) => a.x - b.x);
  const out: HxyRow[] = [];
  let seg = 0;
  for (const rec of recs) {
    const c = rec.cells;
    const r: HxyRow = {
      x1: Number(c[iX]), y1: Number(c[iY]), T: Number(c[iT]),
      h: Number(c[iH]), H: Number(c[iV]), seg,
    };
    if (rec.ok && [r.x1, r.y1, r.T, r.h, r.H].every(Number.isFinite)) out.push(r);
    else ++seg;   // a refusal (or an unreadable node) ends the segment
  }
  return out;
}

/** The rows split into the continuous segments readHxy marked: draw each
 *  one as its own line, never one line through all of them. */
export function segments(rows: readonly HxyRow[]): HxyRow[][] {
  const out: HxyRow[][] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last[0]!.seg === r.seg) last.push(r); else out.push([r]);
  }
  return out;
}

export interface Pt { x: number; y: number }

/** Linear interpolation of the saturated-LIQUID enthalpy at a composition.
 *  Used only to place declared products (x_D, x_B) on the curve; it never
 *  invents a state between two the engine refused, because refused rows are
 *  already gone. */
export function hAt(rows: readonly HxyRow[], x: number): number | null {
  if (rows.length < 2) return null;
  if (x <= rows[0]!.x1) return rows[0]!.h;
  if (x >= rows[rows.length - 1]!.x1) return rows[rows.length - 1]!.h;
  for (let i = 1; i < rows.length; ++i) {
    const a = rows[i - 1]!, b = rows[i]!;
    if (x <= b.x1) {
      if (a.seg !== b.seg) return x === b.x1 ? b.h : null;   // a refused node lies between
      const t = (x - a.x1) / (b.x1 - a.x1 || 1);
      return a.h + t * (b.h - a.h);
    }
  }
  return null;
}

/** THE DIFFERENCE POINT from the reflux ratio.
 *
 *  ONE SIGN CONVENTION, and it is the chapter's (ponchonLesson.ts): Q_C is
 *  the heat REMOVED in the condenser, positive, so
 *
 *      Delta_D = h_D + Q_C/D
 *
 *  and Delta_D sits ABOVE h_D.
 *
 *  The heat REMOVED per mole of distillate is (R+1)(H_1 - h_D) for a total
 *  condenser -- that is Q_C/D -- so
 *      Delta_D = h_D + (R + 1) * (H_1 - h_D),
 *  with H_1 the enthalpy of the saturated vapour leaving the top tray, read
 *  on the vapour curve AT x_D because a total condenser condenses it
 *  entirely (y_1 = x_D).  Delta_D therefore sits ABOVE the vapour curve, and further
 *  above it the LARGER the reflux: at total reflux it is at infinity, which
 *  is the geometry the lesson's step 3 describes. */
export function deltaD(rows: readonly HxyRow[], xD: number, R: number): Pt | null {
  const hD = hAt(rows, xD);
  if (hD === null) return null;
  //  On a TOTAL condenser the top vapour is condensed entirely, so y_1 = x_D
  //  and its enthalpy is the vapour curve read AT x_D -- NOT the vapour in
  //  equilibrium with a liquid of that composition, which is what a partial
  //  condenser would give.  See vapourEnthalpyAt.
  const H1 = vapourEnthalpyAt(rows, xD);
  if (H1 === null) return null;
  return { x: xD, y: hD + (R + 1) * (H1 - hD) };
}

/** Saturated-VAPOUR enthalpy at a VAPOUR composition, H(y).
 *
 *  THIS REPLACED A FUNCTION THAT ANSWERED A DIFFERENT QUESTION, and the
 *  difference is a physical claim rather than an indexing detail.  The old
 *  `vapourEnthalpyAtLiquid(rows, x)` interpolated H over the LIQUID column,
 *  so it returned the enthalpy of the vapour IN EQUILIBRIUM WITH a liquid of
 *  composition x -- which is what a PARTIAL condenser produces.  On a TOTAL
 *  condenser the top vapour is condensed entirely, so it does not sit in
 *  equilibrium with the distillate: it has the SAME COMPOSITION as it,
 *  y_1 = x_D, and its enthalpy must be read on the vapour curve AT x_D.
 *
 *  Measured on the witness at x_D = 0.66: the equilibrium vapour is at
 *  y = 0.7291 with H = -233.590 kJ/mol, while the vapour curve at 0.66 gives
 *  -234.147.  Delta_D moved from -221.037 to -221.761 kJ/mol.  Small here
 *  because ethanol/water's vapour curve is nearly flat across that gap --
 *  which is luck, not correctness -- and visible on the plot, where the top
 *  vapour marker now lands ON the vapour curve instead of beside it.
 */
export function vapourEnthalpyAt(
  rows: readonly HxyRow[], y: number,
): number | null {
  if (rows.length < 2) return null;
  //  The rows arrive sorted by x1 (readHxy), and the vapour curve is indexed
  //  by y1, so this walk needs its own ordering.  Sorting a copy keeps
  //  readHxy's contract -- the caller's array is the liquid-curve order that
  //  every other consumer relies on.
  const byY = [...rows].sort((a, b) => a.y1 - b.y1);
  if (y <= byY[0]!.y1) return byY[0]!.H;
  if (y >= byY[byY.length - 1]!.y1) return byY[byY.length - 1]!.H;
  for (let i = 1; i < byY.length; ++i) {
    const a = byY[i - 1]!, b = byY[i]!;
    if (y <= b.y1) {
      if (a.seg !== b.seg) return y === b.y1 ? b.H : null;   // a refused node lies between
      const t = (y - a.y1) / (b.y1 - a.y1 || 1);
      return a.H + t * (b.H - a.H);
    }
  }
  return null;
}

/** The internal reflux ratio read off the diagram by the lever rule --
 *  L/V = (Delta_D - H) / (Delta_D - h).
 *
 *  AT THE TOP TRAY THIS IS AN IDENTITY, NOT A CHECK: with Delta_D placed by
 *  deltaD as h_D + (R+1)(H_1 - h_D), substituting gives
 *  (R+1)(H_1-h_D) - (H_1-h_D) over (R+1)(H_1-h_D) = R/(R+1) for ANY H_1 --
 *  the ruler reproduces the number it was built from, right or wrong.  The
 *  page used to call it "the check a reader should demand"; it is the lever
 *  RULE the page shows, and the check that would mean something is the same
 *  lever on the NEXT tray against V_2 = L_1 + D, which needs the staircase
 *  this construction does not yet draw. */
export function leverLV(delta: Pt, H: number, h: number): number | null {
  const den = delta.y - h;
  if (Math.abs(den) < 1e-12) return null;
  return (delta.y - H) / den;
}

/*---------------------------------------------------------------------------*\
  THE WHOLE CONSTRUCTION (C535, the handbook chapter): both difference
  points, the stages, the minimum reflux, and the McCabe-Thiele count under
  constant molar overflow on the SAME equilibrium rows.  Geometry only: every
  enthalpy and every equilibrium pair is read from the engine's rows by linear
  interpolation, and nothing is interpolated across a refused node.

  The column: a total condenser returning saturated liquid reflux, a feed of
  saturated liquid at z_F, a partial reboiler (the last stage).  Stages are
  counted from the top.
\*---------------------------------------------------------------------------*/

/** Linear interpolation of `val` at `key = q` over rows ordered by `key`;
 *  null inside a pair of rows a refused node separates. */
function interpBy(
  rows: readonly HxyRow[], key: (r: HxyRow) => number, val: (r: HxyRow) => number, q: number,
): number | null {
  if (rows.length < 2) return null;
  const s = [...rows].sort((a, b) => key(a) - key(b));
  if (q <= key(s[0]!)) return val(s[0]!);
  if (q >= key(s[s.length - 1]!)) return val(s[s.length - 1]!);
  for (let i = 1; i < s.length; ++i) {
    const a = s[i - 1]!, b = s[i]!;
    if (q <= key(b)) {
      if (a.seg !== b.seg) return q === key(b) ? val(b) : null;
      const d = key(b) - key(a);
      return d > 0 ? val(a) + (q - key(a)) / d * (val(b) - val(a)) : val(b);
    }
  }
  return null;
}

/** y*(x): the vapour in equilibrium with a saturated liquid of composition x. */
export const yEqAt = (rows: readonly HxyRow[], x: number): number | null =>
  interpBy(rows, (r) => r.x1, (r) => r.y1, x);

/** x*(y): the saturated liquid in equilibrium with a vapour of composition y. */
export const xEqAt = (rows: readonly HxyRow[], y: number): number | null =>
  interpBy(rows, (r) => r.y1, (r) => r.x1, y);

/** The temperature of the tie line whose liquid end is x. */
export const tieTemperatureAt = (rows: readonly HxyRow[], x: number): number | null =>
  interpBy(rows, (r) => r.x1, (r) => r.T, x);

/** The composition at which the ties collapse (y* = x) strictly inside
 *  (0, 1), by linear interpolation of y* - x between the two rows it changes
 *  sign across; null for a zeotropic set of rows. */
export function azeotropeX(rows: readonly HxyRow[]): number | null {
  const s = rows.filter((r) => r.x1 > 1e-9 && r.x1 < 1 - 1e-9);
  for (let i = 1; i < s.length; ++i) {
    const a = s[i - 1]!, b = s[i]!;
    const da = a.y1 - a.x1, db = b.y1 - b.x1;
    if (da > 0 && db <= 0 && a.seg === b.seg)
      return a.x1 + da / (da - db) * (b.x1 - a.x1);
  }
  return null;
}

/** The products and the feed of the column the construction is drawn for. */
export interface PonchonSpec { xD: number; R: number; zF: number; xB: number }

export interface PonchonPoints {
  hD: number; H1: number; hF: number; hB: number;   // J/mol
  deltaD: Pt; deltaB: Pt;                           // (x_D, Delta_D), (x_B, Delta_B)
  DoverF: number; BoverF: number;                   // mol/mol feed
  qCperD: number;   // heat removed in the condenser per mole of distillate, J/mol
  qRperB: number;   // heat added in the reboiler per mole of bottoms, J/mol
}

/** Both difference points.  Delta_D from the reflux ratio (deltaD above);
 *  Delta_B on the straight line through Delta_D and the feed point, at x_B:
 *  the overall material and energy balances drawn as one line. */
export function differencePoints(rows: readonly HxyRow[], s: PonchonSpec): PonchonPoints | null {
  if (!(s.xB < s.zF && s.zF < s.xD)) return null;
  const dD = deltaD(rows, s.xD, s.R);
  const hD = hAt(rows, s.xD), H1 = vapourEnthalpyAt(rows, s.xD);
  const hF = hAt(rows, s.zF), hB = hAt(rows, s.xB);
  if (!dD || hD === null || H1 === null || hF === null || hB === null) return null;
  const dBy = dD.y + (hF - dD.y) * (s.xB - s.xD) / (s.zF - s.xD);
  const DoverF = (s.zF - s.xB) / (s.xD - s.xB);
  return {
    hD, H1, hF, hB, deltaD: dD, deltaB: { x: s.xB, y: dBy },
    DoverF, BoverF: 1 - DoverF, qCperD: dD.y - hD, qRperB: hB - dBy,
  };
}

/** Where the straight line through `p` and the liquid point (x, h) meets the
 *  saturated-vapour curve between y = x and y = yTop; null when the line
 *  stays on one side of the curve over that interval (a pinch). */
function rayToVapour(
  rows: readonly HxyRow[], p: Pt, x: number, h: number, yTop: number,
): number | null {
  const f = (y: number): number | null => {
    const H = vapourEnthalpyAt(rows, y);
    return H === null ? null : (H - h) * (p.x - x) - (p.y - h) * (y - x);
  };
  let lo = x, hi = yTop;
  const flo = f(lo), fhi = f(hi);
  if (flo === null || fhi === null || flo === 0 || flo * fhi >= 0) return null;
  for (let i = 0; i < 80; ++i) {
    const mid = 0.5 * (lo + hi);
    const fm = f(mid);
    if (fm === null) return null;
    if ((fm < 0) === (flo < 0)) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export interface PonchonStage {
  n: number;                       // counted from the top
  x: number; y: number;            // the two ends of the stage's tie line
  h: number; H: number;            // J/mol
  T: number | null;                // K
  section: "rectifying" | "stripping";   // the difference point of the ray BELOW the stage
  /** L_n / V_(n+1): the liquid leaving the stage over the vapour entering it
   *  from below, by the lever rule on the ray; null for the last stage. */
  LoverV: number | null;
}

export type StairStatus = "complete" | "pinch" | "limit" | "gap";
export interface Staircase { stages: PonchonStage[]; status: StairStatus; feedStage: number | null }

/** Step the stages off from the top: a tie line from the vapour to its
 *  liquid, then the ray from the section's difference point through that
 *  liquid to the next vapour.  The feed stage is the first whose liquid is
 *  at or below z_F (saturated-liquid feed); from it the rays come from
 *  Delta_B.  Complete when a liquid reaches x_B. */
export function stepStages(
  rows: readonly HxyRow[], s: PonchonSpec, pts: PonchonPoints, maxStages = 60,
): Staircase {
  const stages: PonchonStage[] = [];
  let feedStage: number | null = null;
  let y = s.xD, H = pts.H1;
  for (let n = 1; n <= maxStages; ++n) {
    const x = xEqAt(rows, y);
    const h = x === null ? null : hAt(rows, x);
    if (x === null || h === null) return { stages, status: "gap", feedStage };
    const stripping = x <= s.zF;
    if (stripping && feedStage === null) feedStage = n;
    const st: PonchonStage = {
      n, x, y, h, H, T: tieTemperatureAt(rows, x),
      section: stripping ? "stripping" : "rectifying", LoverV: null,
    };
    stages.push(st);
    if (x <= s.xB) return { stages, status: "complete", feedStage };
    const p = stripping ? pts.deltaB : pts.deltaD;
    const yNext = rayToVapour(rows, p, x, h, y);
    const HNext = yNext === null ? null : vapourEnthalpyAt(rows, yNext);
    if (yNext === null || HNext === null || y - yNext < 1e-9)
      return { stages, status: "pinch", feedStage };
    //  V y = L x + D x_D above the feed; L x = V y + B x_B below it.
    st.LoverV = stripping ? (yNext - s.xB) / (x - s.xB) : (s.xD - yNext) / (s.xD - x);
    y = yNext; H = HNext;
  }
  return { stages, status: "limit", feedStage };
}

/** MINIMUM REFLUX on the enthalpy-concentration diagram: the smallest R at
 *  which no ray coincides with a tie line.  Every tie line between x_B and
 *  x_D is extended to x_D (rectifying side) or to x_B and through the feed
 *  line to x_D (stripping side); the highest Delta_D so found is the minimum
 *  one.  `xPinch` is the liquid end of the controlling tie line; it is the
 *  feed's own tie line (`atFeed`) on a curve without an inflection. */
export function minimumReflux(
  rows: readonly HxyRow[], s: PonchonSpec,
): { Rmin: number; xPinch: number; atFeed: boolean } | null {
  if (!(s.xB < s.zF && s.zF < s.xD)) return null;
  const hD = hAt(rows, s.xD), H1 = vapourEnthalpyAt(rows, s.xD), hF = hAt(rows, s.zF);
  const yF = yEqAt(rows, s.zF);
  const HF = yF === null ? null : vapourEnthalpyAt(rows, yF);
  if (hD === null || H1 === null || hF === null || yF === null || HF === null) return null;
  const ties: { x: number; y: number; h: number; H: number; feed: boolean }[] =
    [{ x: s.zF, y: yF, h: hF, H: HF, feed: true }];
  for (const r of rows)
    if (r.x1 > s.xB && r.x1 < s.xD) ties.push({ x: r.x1, y: r.y1, h: r.h, H: r.H, feed: false });
  let best = -Infinity, xPinch = s.zF, atFeed = true;
  for (const t of ties) {
    if (!(t.y - t.x > 1e-9)) continue;
    const slope = (t.H - t.h) / (t.y - t.x);
    let dD: number;
    if (t.x >= s.zF) dD = t.h + slope * (s.xD - t.x);
    else {
      const dB = t.h + slope * (s.xB - t.x);
      dD = hF + (hF - dB) * (s.xD - s.zF) / (s.zF - s.xB);
    }
    if (dD > best) { best = dD; xPinch = t.x; atFeed = t.feed; }
  }
  if (!Number.isFinite(best) || !(H1 - hD > 0)) return null;
  return { Rmin: (best - H1) / (H1 - hD), xPinch, atFeed };
}

/** THE SAME COLUMN UNDER CONSTANT MOLAR OVERFLOW (McCabe-Thiele), on the same
 *  equilibrium rows: straight operating lines, y = R/(R+1) x + x_D/(R+1)
 *  above the feed and the line through (x_B, x_B) and the intersection at
 *  x = z_F below it (saturated-liquid feed).  `LoverV` is the constant slope
 *  of each line. */
export function mccabeStages(
  rows: readonly HxyRow[], s: PonchonSpec, maxStages = 60,
): { n: number; status: StairStatus; feedStage: number | null; LoverVrect: number; LoverVstrip: number } {
  const mR = s.R / (s.R + 1);
  const yI = mR * s.zF + s.xD / (s.R + 1);
  const mS = (yI - s.xB) / (s.zF - s.xB);
  const out = (n: number, status: StairStatus, feedStage: number | null) =>
    ({ n, status, feedStage, LoverVrect: mR, LoverVstrip: mS });
  let y = s.xD, feedStage: number | null = null;
  for (let n = 1; n <= maxStages; ++n) {
    const x = xEqAt(rows, y);
    if (x === null) return out(n - 1, "gap", feedStage);
    const stripping = x <= s.zF;
    if (stripping && feedStage === null) feedStage = n;
    if (x <= s.xB) return out(n, "complete", feedStage);
    const yNext = stripping ? s.xB + mS * (x - s.xB) : mR * x + s.xD / (s.R + 1);
    if (y - yNext < 1e-9) return out(n, "pinch", feedStage);
    y = yNext;
  }
  return out(maxStages, "limit", feedStage);
}

/** Minimum reflux under constant molar overflow on the same rows: the
 *  steepest requirement among the equilibrium points between x_B and x_D. */
export function mccabeMinimumReflux(
  rows: readonly HxyRow[], s: PonchonSpec,
): { Rmin: number; xPinch: number; atFeed: boolean } | null {
  const yF = yEqAt(rows, s.zF);
  if (yF === null || !(s.xB < s.zF && s.zF < s.xD)) return null;
  const pts: { x: number; y: number; feed: boolean }[] = [{ x: s.zF, y: yF, feed: true }];
  for (const r of rows) if (r.x1 > s.xB && r.x1 < s.xD) pts.push({ x: r.x1, y: r.y1, feed: false });
  let best = -Infinity, xPinch = s.zF, atFeed = true;
  for (const p of pts) {
    if (!(p.y - p.x > 1e-9)) continue;
    let R: number;
    if (p.x >= s.zF) {
      const m = (s.xD - p.y) / (s.xD - p.x);        // slope L/V of the line through the point
      if (!(m < 1)) continue;
      R = m / (1 - m);
    } else {
      const yI = s.xB + (p.y - s.xB) * (s.zF - s.xB) / (p.x - s.xB);
      if (!(yI > s.zF)) continue;
      R = (s.xD - yI) / (yI - s.zF);
    }
    if (R > best) { best = R; xPinch = p.x; atFeed = p.feed; }
  }
  return Number.isFinite(best) ? { Rmin: best, xPinch, atFeed } : null;
}

/** What the figure may say about a construction (review 2026-12-18, 2.2): the regime by R against
 *  R_min (`rMin` null when none is required), then the walk's own status.  A walk that did not
 *  complete is never reported as a count of stages. */
export function ponchonRegime(
  stair: Staircase, R: number, rMin: number | null,
): { regime: ColumnRegime; sentence: string; count: number | null } {
  const above = rMin === null || rMin <= 0 ? "above" : refluxRegime(R, rMin);
  if (above === "infeasible")
    return { regime: "infeasible", sentence: regimeSentence("infeasible", stair.stages.length), count: null };
  if (above === "limiting")
    return { regime: "limiting", sentence: regimeSentence("limiting", stair.stages.length), count: null };
  if (stair.status === "complete")
    return { regime: "finite", sentence: regimeSentence("finite", stair.stages.length, undefined, stair.stages.length),
      count: stair.stages.length };
  return { regime: "interrupted", sentence: regimeSentence("interrupted", stair.stages.length, stair.status), count: null };
}
