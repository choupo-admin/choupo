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
  glassBed -- one run of the glass adsorption column as the MODEL OBJECT of
  the figure (C705, docs/design/c705-glass-adsorption-column.md sections 1, 4
  and 5), and the seven packings as dictionary overrides of ONE case.

  ZERO PHYSICS IN TYPESCRIPT.  Every number here is one the engine printed:
  the breakthrough times, the stoichiometric time, the pressure drop, the
  retention factor and the series k_LDF of the KPIs of `choupoBatch` on
  tutorials/batch/adsorber/batch31_glass_bed_packings, and the outlet
  fraction and mean loading of its trajectory.  Ergun, the isotherm and the
  correlations are the engine's; the page evaluates none of them.

  What this module does itself is ARITHMETIC the page owns and says so
  (origin "page"): the outlet fraction over the feed's, the loading over the
  loading in equilibrium with the feed (recovered from the engine's retention
  factor), the capacity used at breakthrough t_5/t_st, the length of unused
  bed LUB = L (1 - t_5/t_st), linear interpolation between two engine
  instants, and the ratio column of a comparison.

  THE PROFILE c(z), q(z) IS THE ENGINE'S (slice A4).  Since C706 a run leaves
  `<t>/bed.profile` in every time directory; the adapter carries it typed
  (case/bedProfiles.ts) and `profileAt` reads it at a cursor.  What the page
  adds is the straight line: between two neighboring instants, and between two
  neighboring cell centers.  It never goes beyond the first or the last instant.
  A run of an engine older than C706 holds the start alone: `profile` is then
  null on every instant and `profileStatus` is "absent"; nothing is invented to
  fill it.  The solutionControl of the run keeps every second write point, so
  the profiles are 71 s apart and the trajectory 35.5 s.

  ONE QUANTITY, ONE VALUE.  The breakthrough time, the pressure drop and the
  loading each have ONE home (`readGlassBed(...).readout`); the chart mark,
  the gauge, the counter and the comparison table all read it.
\*---------------------------------------------------------------------------*/

import type { RunResult, TrajectoryData } from "../adapters/SolverAdapter.js";
import type { DictOverride } from "./methodRun.js";

/** The bundled witness: the case every packing is an override of. */
export const GLASS_BED_WITNESS = "batch/adsorber/batch31_glass_bed_packings";
/** The unit's name in the witness. */
export const GLASS_BED_UNIT = "bed";
/** Bed length of the witness (flowsheetDict `L 0.5 m`): a case input, held to
 *  the dictionary by a test.  Needed for LUB only. */
export const GLASS_BED_LENGTH_M = 0.5;
/** The breakthrough definition of the engine's `t_breakthrough_5pct_*`. */
export const BREAKTHROUGH_FRACTION = 0.05;

const FS = "system/flowsheetDict";
const ADS_13X = "constant/adsorbents/zeolite13X_beads.dat";

export type PackingId =
  | "beads13X_4mm" | "beads13X_2mm" | "beads13X_1mm" | "extrudates13X"
  | "powder13X" | "beads5A_2mm" | "granulesCarbon_2mm";

/** What is declared about a number of a preset, never presented as measured. */
export type PresetOrigin = "assumed sample data" | "page arithmetic";

export interface PackingPreset {
  id: PackingId;
  label: string;
  /** The adsorbent identity the run reads (flowsheetDict `adsorbent`). */
  adsorbent: string;
  /** Particle diameter and sphericity of the run, mm and 1. */
  dParticle_mm: number;
  sphericity: number;
  /** Interparticle voidage of the run. */
  eps: number;
  /** Packed bulk density of the identity record, kg/m3 (case input). */
  rhoBulk: number;
  /** The keys this preset writes, for the card ("each listing the keys it
   *  writes"). */
  keys: string[];
  /** Every override as methodCase applies it, in order. */
  overrides: DictOverride[];
  /** The isotherm record's own quality word: the readout carries it. */
  isothermQuality: "teachingOnly";
  /** Where the particle numbers come from. */
  origin: PresetOrigin;
  /** The extrudate's equivalent-sphere arithmetic, when it applies. */
  derivation?: string;
}

const dp = (mm: number): DictOverride =>
  ({ file: ADS_13X, key: "dParticle", value: mm, unit: "mm" });

/** The extrudate's volume-equivalent sphere: a cylinder d x l has
 *  d_v = (1.5 d^2 l)^(1/3) and sphericity pi d_v^2 / (pi d l + pi d^2/2).
 *  Page arithmetic over the case's geometry (design section 1.2). */
export function cylinderEquivalent(d_mm: number, l_mm: number):
  { dV_mm: number; sphericity: number } {
  const dV = Math.cbrt(1.5 * d_mm * d_mm * l_mm);
  const area = Math.PI * d_mm * l_mm + Math.PI * d_mm * d_mm / 2;
  return { dV_mm: dV, sphericity: Math.PI * dV * dV / area };
}

// The authored values are the 2-decimal roundings of the arithmetic above
// (2.31 mm, 0.83); a test holds the two together.
export const PACKINGS: readonly PackingPreset[] = [
  {
    id: "beads13X_2mm", label: "13X beads, 2 mm (reference)",
    adsorbent: "zeolite13X_beads", dParticle_mm: 2, sphericity: 1, eps: 0.4,
    rhoBulk: 640, keys: [], overrides: [],
    isothermQuality: "teachingOnly", origin: "assumed sample data",
  },
  {
    id: "beads13X_4mm", label: "13X beads, 4 mm",
    adsorbent: "zeolite13X_beads", dParticle_mm: 4, sphericity: 1, eps: 0.4,
    rhoBulk: 640, keys: ["dParticle"], overrides: [dp(4)],
    isothermQuality: "teachingOnly", origin: "assumed sample data",
  },
  {
    id: "beads13X_1mm", label: "13X beads, 1 mm",
    adsorbent: "zeolite13X_beads", dParticle_mm: 1, sphericity: 1, eps: 0.4,
    rhoBulk: 640, keys: ["dParticle"], overrides: [dp(1)],
    isothermQuality: "teachingOnly", origin: "assumed sample data",
  },
  {
    id: "extrudates13X", label: "13X extrudates, 1.6 x 3.2 mm",
    adsorbent: "zeolite13X_beads", dParticle_mm: 2.31, sphericity: 0.83, eps: 0.36,
    rhoBulk: 640, keys: ["dParticle", "sphericity", "eps"],
    overrides: [
      dp(2.31),
      { file: ADS_13X, key: "sphericity", value: 0.83 },
      { file: FS, key: "eps", value: 0.36 },
    ],
    isothermQuality: "teachingOnly", origin: "assumed sample data",
    derivation: "d_v = (1.5 x 1.6^2 x 3.2)^(1/3) = 2.31 mm; sphericity = pi d_v^2 / (pi x 1.6 x 3.2 + pi x 1.6^2 / 2) = 0.83",
  },
  {
    id: "powder13X", label: "13X powder, 0.2 mm",
    adsorbent: "zeolite13X_beads", dParticle_mm: 0.2, sphericity: 1, eps: 0.4,
    rhoBulk: 640, keys: ["dParticle"], overrides: [dp(0.2)],
    isothermQuality: "teachingOnly", origin: "assumed sample data",
  },
  {
    id: "beads5A_2mm", label: "5A beads, 2 mm",
    adsorbent: "zeolite5A_beads", dParticle_mm: 2, sphericity: 1, eps: 0.4,
    rhoBulk: 700, keys: ["adsorbent"],
    overrides: [{ file: FS, key: "adsorbent", word: "zeolite5A_beads" }],
    isothermQuality: "teachingOnly", origin: "assumed sample data",
  },
  {
    id: "granulesCarbon_2mm", label: "Activated-carbon granules, 2 mm",
    adsorbent: "activatedCarbon_granules", dParticle_mm: 2, sphericity: 1, eps: 0.4,
    rhoBulk: 480, keys: ["adsorbent", "epsP", "micropore"],
    overrides: [
      { file: FS, key: "adsorbent", word: "activatedCarbon_granules" },
      { file: FS, key: "epsP", value: 0.6 },
      // The carbon has no crystal: the micropore term is OMITTED (the engine
      // reads `micropore` only when present).  Renamed, not deleted, so the
      // override grammar keeps every line the author wrote.
      { file: FS, from: "micropore", to: "microporeAbsent" },
    ],
    isothermQuality: "teachingOnly", origin: "assumed sample data",
  },
];

export function packingById(id: PackingId): PackingPreset {
  const p = PACKINGS.find((x) => x.id === id);
  if (!p) throw new Error(`glassBed: unknown packing '${id}'`);
  return p;
}

/** The two FEED knobs (C705, design section 4): the superficial velocity of the
 *  gas and its CO2 mole fraction (N2 is the rest).  Each is a scalar override
 *  of the witness's flowsheetDict; a knob at the case's own value writes
 *  nothing, so the default runs are the recorded ones, bit for bit. */
export interface FeedKnobs { u_m_s: number; yCO2: number }
/** The case's own feed (flowsheetDict `u 0.05 m/s`; feed `CO2 0.15; N2 0.85`),
 *  held to the dictionary by tests/glassBedKnobs.test.ts. */
export const CASE_FEED: Readonly<FeedKnobs> = { u_m_s: 0.05, yCO2: 0.15 };

/** The overrides of the feed knobs.  N2 = 1 - CO2 is the page's complement of
 *  a mole fraction (origin "page"); the engine normalises nothing it was not
 *  given.  Rounded to 6 decimals so the dictionary never carries a float tail. */
export function feedOverrides(feed: FeedKnobs): DictOverride[] {
  const out: DictOverride[] = [];
  if (feed.u_m_s !== CASE_FEED.u_m_s)
    out.push({ file: FS, key: "u", value: feed.u_m_s, unit: "m/s" });
  if (feed.yCO2 !== CASE_FEED.yCO2) {
    if (!(feed.yCO2 > 0 && feed.yCO2 < 1))
      throw new Error(`glassBed: a CO2 mole fraction lies in (0, 1), not ${feed.yCO2}`);
    out.push({ file: FS, key: "CO2", value: feed.yCO2 });
    // the feed's N2 is the first `N2` line of the file (the clean-bed `initial` is the second)
    out.push({ file: FS, key: "N2", value: Number((1 - feed.yCO2).toFixed(6)), occurrence: 1 });
  }
  return out;
}

/** The overrides of a packing (and, optionally, of the feed), ready for
 *  `useMethodRun(GLASS_BED_WITNESS, ...)`. */
export function packingOverrides(id: PackingId, feed: FeedKnobs = CASE_FEED): DictOverride[] {
  return [...packingById(id).overrides, ...feedOverrides(feed)];
}

// ---- What the run publishes ---------------------------------------------

/** The KPIs the model reads.  A missing one THROWS: a gauge with a guessed
 *  number is the defect this module exists to prevent. */
function need(k: { [key: string]: number }, key: string): number {
  const v = k[key];
  if (v === undefined || !Number.isFinite(v))
    throw new Error(`glassBed: the run publishes no '${key}' for unit '${GLASS_BED_UNIT}'`);
  return v;
}

/** One quantity, one value: every surface of the page reads these. */
export interface GlassBedReadout {
  /** KPI t_breakthrough_5pct_CO2, s. */
  tBreakthrough_s: number;
  t50_s: number;
  t95_s: number;
  /** KPI t_stoichiometric_CO2, s. */
  tStoichiometric_s: number;
  /** KPI deltaP_first_to_out_Pa: first cell's CENTRE to the outlet, Pa (half a
   *  cell short of the inlet face until engine slice E2). */
  pressureDrop_Pa: number;
  /** KPI P_first_cell_Pa and P_out_boundary_Pa, Pa. */
  pInletCell_Pa: number;
  pOut_Pa: number;
  /** KPI corr_kLDF_series_CO2, 1/s: the series estimate the bed integrated. */
  kLDF_1_s: number;
  /** KPI Pe. */
  Pe: number;
  /** KPI numerical_dispersion_ratio, printed beside the curve. */
  numericalDispersionRatio: number;
  /** KPI mass_closure_CO2 (relative). */
  massClosure: number;
  /** Page: t_5 / t_st, the capacity used at breakthrough. */
  capacityUsed: number;
  /** Page: LUB = L (1 - t_5/t_st), m. */
  lub_m: number;
  /** Page: loading in equilibrium with the feed, mol/kg, from the engine's
   *  retention factor R = eps + rho_b q* / c_in. */
  qFeed_mol_kg: number;
  /** Page: the feed concentration of CO2, mol/m3 (outlet plateau over the
   *  KPI c_out/c_in). */
  cIn_mol_m3: number;
  /** The isotherm record's quality word, shown on the readout. */
  isothermQuality: "teachingOnly";
}

/** One engine instant, or a page interpolation between two of them. */
export interface GlassBedInstant {
  t_s: number;
  /** Outlet CO2 mole fraction (trajectory y_out_CO2). */
  yOut: number;
  /** Page: outlet concentration over the feed's. */
  cOverCin: number;
  /** Mean loading of the bed, mol/kg (trajectory qbar_CO2). */
  qbar_mol_kg: number;
  /** Page: qbar over the loading in equilibrium with the feed (the counter
   *  "bed loaded"). */
  loadedFraction: number;
  /** Page: the outlet has crossed the 5 % of the feed. */
  brokenThrough: boolean;
  /** The pressure drop of the run (steady Ergun: one value for every
   *  instant), Pa. */
  pressureDrop_Pa: number;
  /** Along the bed at this instant.  NULL when the run carries no profile
   *  (an engine older than C706).  Never filled by the page. */
  profile: GlassBedProfile | null;
}

/** The bed from inlet to outlet at one time: one value per cell of the engine. */
export interface GlassBedProfile {
  /** Cell centers, m from the gas inlet (the top of the glass column). */
  z_m: readonly number[];
  /** Pressure, Pa; null when the closure of the run has none. */
  P_Pa: readonly number[] | null;
  /** CO2 in the gas, mol/m3. */
  c_mol_m3: readonly number[];
  /** CO2 on the solid, mol/kg: the mean over the particles of the cell. */
  q_mol_kg: readonly number[];
  /** Page: c over the feed's, q over the loading in equilibrium with the feed. */
  cOverCin: readonly number[];
  qOverQfeed: readonly number[];
}

/** Whether the run carries the profile of every time directory it wrote. */
export type ProfileStatus = "engine" | "absent";

export interface GlassBedRun {
  packing: PackingPreset;
  /** The feed this run was posed with (the case's, or the knobs'). */
  feed: FeedKnobs;
  readout: GlassBedReadout;
  /** One per engine row (121 for the case's 120 intervals). */
  instants: GlassBedInstant[];
  /** The engine's profiles, in time order; empty when "absent". */
  profiles: readonly { t_s: number; profile: GlassBedProfile }[];
  profileStatus: ProfileStatus;
}

/** The profiles of the run in the page's terms.  Kept only when they span the
 *  trajectory (its first and last instants): the start alone, which is what an
 *  engine older than C706 leaves, is no profile to replay. */
function readProfiles(run: RunResult, unit: string, tr: TrajectoryData, cIn: number, qFeed: number): GlassBedRun["profiles"] {
  const all = run.bedProfiles?.[unit];
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, tr.t[tr.t.length - 1]!);
  if (!all || all.length < 2 || !near(all[0]!.t, tr.t[0]!) || !near(all[all.length - 1]!.t, tr.t[tr.t.length - 1]!)) return [];
  return all.map((i) => {
    const z = i.columns["z"]!, c = i.columns["c_CO2"], q = i.columns["q_CO2"];
    if (!c || !q) throw new Error(`glassBed: the profile at ${i.t} s has no column c_CO2 or q_CO2`);
    if (z.length !== all[0]!.columns["z"]!.length) throw new Error(`glassBed: the profile at ${i.t} s has another number of cells`);
    return {
      t_s: i.t,
      profile: {
        z_m: z, P_Pa: i.columns["P"] ?? null, c_mol_m3: c, q_mol_kg: q,
        cOverCin: c.map((v) => v / cIn), qOverQfeed: q.map((v) => v / qFeed),
      },
    };
  });
}

/** The profile at a cursor: the straight line, cell by cell, between the two
 *  neighboring engine instants; null outside the run or without profiles. */
export function profileAt(run: Pick<GlassBedRun, "profiles">, t_s: number): GlassBedProfile | null {
  const a = run.profiles;
  if (a.length === 0) return null;
  const first = a[0]!, last = a[a.length - 1]!, eps = 1e-6 * Math.max(1, last.t_s);   // the digits of a directory's name
  if (t_s < first.t_s - eps || t_s > last.t_s + eps) return null;
  if (t_s <= first.t_s) return first.profile;
  if (t_s >= last.t_s) return last.profile;
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (a[mid]!.t_s <= t_s) lo = mid; else hi = mid; }
  const p = a[lo]!, q = a[hi]!;
  if (t_s === p.t_s) return p.profile;
  const w = (t_s - p.t_s) / (q.t_s - p.t_s);
  const mix = (x: readonly number[], y: readonly number[]): number[] => x.map((v, i) => v + w * (y[i]! - v));
  const A = p.profile, B = q.profile;
  return {
    z_m: A.z_m, P_Pa: A.P_Pa && B.P_Pa ? mix(A.P_Pa, B.P_Pa) : null,
    c_mol_m3: mix(A.c_mol_m3, B.c_mol_m3), q_mol_kg: mix(A.q_mol_kg, B.q_mol_kg),
    cOverCin: mix(A.cOverCin, B.cOverCin), qOverQfeed: mix(A.qOverQfeed, B.qOverQfeed),
  };
}

/** A column of the profile at a height, z in m from the inlet: the straight
 *  line between two cell centers.  In the half cell at each end of the bed it
 *  is the value of that cell: no line is drawn beyond the last two centers. */
export function alongBed(z_m: readonly number[], values: readonly number[], z: number): number {
  const n = z_m.length;
  if (z <= z_m[0]!) return values[0]!;
  if (z >= z_m[n - 1]!) return values[n - 1]!;
  let j = 0;
  while (z_m[j + 1]! < z) j++;
  const w = (z - z_m[j]!) / (z_m[j + 1]! - z_m[j]!);
  return values[j]! + w * (values[j + 1]! - values[j]!);
}

/** What stands at one height of the bed, for the reading of a picked particle. */
export interface BedPoint {
  z_m: number; P_Pa: number | null; c_mol_m3: number; q_mol_kg: number; cOverCin: number; qOverQfeed: number;
}
export function readHeight(p: GlassBedProfile, z: number): BedPoint {
  const at = (v: readonly number[]): number => alongBed(p.z_m, v, z);
  return {
    z_m: z, P_Pa: p.P_Pa && at(p.P_Pa), c_mol_m3: at(p.c_mol_m3), q_mol_kg: at(p.q_mol_kg),
    cOverCin: at(p.cOverCin), qOverQfeed: at(p.qOverQfeed),
  };
}

/** The two levels of c/c_in that bound the mass-transfer zone (design section 3). */
export const ZONE_LEVELS = { trailing: 0.95, leading: 0.05 } as const;

/** One edge of the zone: a position, or the reason why there is none.
 *    "ahead"   the level is not reached yet at the first cell center;
 *    "left"    the whole bed is above the level: the edge has reached the outlet. */
export interface ZoneEdge { z_m: number | null; where: "bed" | "ahead" | "left" }
export interface MassTransferZone {
  trailing: ZoneEdge; leading: ZoneEdge;
  /** m; null unless both edges are inside the bed. */
  length_m: number | null;
}

/** Where c/c_in crosses 0.95 and 0.05, by the straight line between the two cell
 *  centers that bracket the level.  An edge that no two centers bracket has no
 *  position: the page says where it is and puts no number on it. */
export function massTransferZone(p: Pick<GlassBedProfile, "z_m" | "cOverCin">): MassTransferZone {
  const { z_m: z, cOverCin: r } = p;
  const edge = (level: number): ZoneEdge => {
    if (r[0]! < level) return { z_m: null, where: "ahead" };
    for (let j = 0; j + 1 < z.length; j++)
      if (r[j]! >= level && r[j + 1]! < level)
        return { z_m: z[j]! + (r[j]! - level) / (r[j]! - r[j + 1]!) * (z[j + 1]! - z[j]!), where: "bed" };
    return { z_m: null, where: "left" };
  };
  const trailing = edge(ZONE_LEVELS.trailing), leading = edge(ZONE_LEVELS.leading);
  return { trailing, leading, length_m: trailing.z_m !== null && leading.z_m !== null ? leading.z_m - trailing.z_m : null };
}

/** Page: the stoichiometric front, a vertical front that carries the whole
 *  capacity of the bed from inlet to outlet in t_st: z = L t / t_st, m from the
 *  inlet; null once it has left the bed. */
export function stoichiometricFront(run: GlassBedRun, t_s: number): number | null {
  const z = GLASS_BED_LENGTH_M * t_s / run.readout.tStoichiometric_s;
  return z <= GLASS_BED_LENGTH_M ? z : null;
}

/** Read a `choupoBatch` run of the witness (or of any fixed bed with the same
 *  KPIs).  Throws on a run without the trajectory or a KPI. */
export function readGlassBed(
  run: RunResult, packing: PackingId,
  unit: string = GLASS_BED_UNIT,
  feed: FeedKnobs = CASE_FEED,
): GlassBedRun {
  const k = run.kpis?.[unit];
  if (!k) throw new Error(`glassBed: the run has no KPIs for unit '${unit}'`);
  const tr: TrajectoryData | undefined = run.trajectory;
  if (!tr || tr.t.length === 0) throw new Error("glassBed: the run carries no trajectory");
  const col = (n: string): number[] => {
    const v = tr.vars[`${unit}.${n}`];
    if (!v || v.length !== tr.t.length)
      throw new Error(`glassBed: trajectory has no column '${unit}.${n}'`);
    return v;
  };
  const yOut = col("y_out_CO2");
  const cOut = col("c_out_CO2");
  const qbar = col("qbar_CO2");
  const preset = packingById(packing);

  const ratioFinal = need(k, "c_out_over_cin_final_CO2");
  const cIn = cOut[cOut.length - 1]! / ratioFinal;
  const qFeed = (need(k, "retention_factor_CO2") - preset.eps) * cIn / preset.rhoBulk;

  const tB = need(k, "t_breakthrough_5pct_CO2");
  const tSt = need(k, "t_stoichiometric_CO2");
  const readout: GlassBedReadout = {
    tBreakthrough_s: tB,
    t50_s: need(k, "t_50_CO2"),
    t95_s: need(k, "t_breakthrough_95pct_CO2"),
    tStoichiometric_s: tSt,
    pressureDrop_Pa: need(k, "deltaP_first_to_out_Pa"),
    pInletCell_Pa: need(k, "P_first_cell_Pa"),
    pOut_Pa: need(k, "P_out_boundary_Pa"),
    kLDF_1_s: need(k, "corr_kLDF_series_CO2"),
    Pe: need(k, "Pe"),
    numericalDispersionRatio: need(k, "numerical_dispersion_ratio"),
    massClosure: need(k, "mass_closure_CO2"),
    capacityUsed: tB / tSt,
    lub_m: GLASS_BED_LENGTH_M * (1 - tB / tSt),
    qFeed_mol_kg: qFeed,
    cIn_mol_m3: cIn,
    isothermQuality: "teachingOnly",
  };

  const profiles = readProfiles(run, unit, tr, cIn, qFeed);
  const instants: GlassBedInstant[] = tr.t.map((t, i) => {
    const r = cOut[i]! / cIn;
    return {
      t_s: t, yOut: yOut[i]!, cOverCin: r, qbar_mol_kg: qbar[i]!,
      loadedFraction: qbar[i]! / qFeed,
      brokenThrough: r >= BREAKTHROUGH_FRACTION,
      pressureDrop_Pa: readout.pressureDrop_Pa,
      profile: profileAt({ profiles }, t),
    };
  });
  return { packing: preset, feed: { ...feed }, readout, instants, profiles, profileStatus: profiles.length ? "engine" : "absent" };
}

/** The scene state at a cursor: linear between the two neighbouring engine
 *  instants, clamped to the run's span, never beyond it. */
export function instantAt(run: GlassBedRun, t_s: number): GlassBedInstant {
  const a = run.instants;
  const first = a[0]!;
  const last = a[a.length - 1]!;
  if (t_s <= first.t_s) return first;
  if (t_s >= last.t_s) return last;
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (a[mid]!.t_s <= t_s) lo = mid; else hi = mid;
  }
  const p = a[lo]!, q = a[hi]!;
  const w = (t_s - p.t_s) / (q.t_s - p.t_s);
  const mix = (x: number, y: number): number => x + w * (y - x);
  const r = mix(p.cOverCin, q.cOverCin);
  return {
    t_s, yOut: mix(p.yOut, q.yOut), cOverCin: r,
    qbar_mol_kg: mix(p.qbar_mol_kg, q.qbar_mol_kg),
    loadedFraction: mix(p.loadedFraction, q.loadedFraction),
    brokenThrough: r >= BREAKTHROUGH_FRACTION,
    pressureDrop_Pa: p.pressureDrop_Pa, profile: profileAt(run, t_s),
  };
}

/** Marks of the chart: the engine's four times, one home. */
export function chartMarks(run: GlassBedRun):
  { label: string; t_s: number }[] {
  const r = run.readout;
  return [
    { label: "5 %", t_s: r.tBreakthrough_s },
    { label: "50 %", t_s: r.t50_s },
    { label: "95 %", t_s: r.t95_s },
    { label: "stoichiometric", t_s: r.tStoichiometric_s },
  ];
}

// ---- How a number is SHOWN: one format per quantity, for every surface ----
//  (CLAUDE.md section 2, one quantity one value: the gauge, the readout and the
//  comparison table print the same string because they call the same function.)

/** A time, s (breakthrough, stoichiometric, the cursor). */
export const fmtSeconds = (s: number): string => `${s.toFixed(0)} s`;
/** A pressure difference, Pa. */
export const fmtPa = (p: number): string => `${p.toFixed(1)} Pa`;
/** A fraction as a percentage (capacity used, bed loaded). */
export const fmtPercent = (x: number): string => `${(100 * x).toFixed(1)} %`;
/** A length of bed, shown in mm. */
export const fmtMillimetres = (m: number): string => `${(1000 * m).toFixed(0)} mm`;

/** A concentration in the gas, mol/m3, and a loading, mol/kg. */
export const fmtConcentration = (c: number): string => `${c.toFixed(3)} mol/m3`;
export const fmtLoading = (q: number): string => `${q.toFixed(3)} mol/kg`;
/** An absolute pressure, as the pressure displays print it. */
export const fmtKPa = (p: number): string => `${(p / 1000).toFixed(3)} kPa`;
/** A fraction of the feed's value (c/c_in, q/q*). */
export const fmtRatio = (x: number): string => x.toFixed(3);
/** Velocity of a front, mm/s. */
export const fmtFrontSpeed = (v_m_s: number): string => `${(1000 * v_m_s).toFixed(3)} mm/s`;

/** The comparison table of two packings; `ratio` is b over a (page). */
export interface GlassBedComparisonRow {
  id: "tBreakthrough" | "tStoichiometric" | "capacityUsed" | "lub" | "pressureDrop";
  quantity: string; unit: string; a: number; b: number; ratio: number;
  /** Where the two numbers come from: the engine's KPI, or the page's division of two of them. */
  origin: "engine" | "page";
  /** The strings a surface prints for a and b (same functions as the readout). */
  shown: { a: string; b: string };
}

export function compareBeds(a: GlassBedRun, b: GlassBedRun): GlassBedComparisonRow[] {
  const row = (id: GlassBedComparisonRow["id"], quantity: string, unit: string,
    origin: "engine" | "page", fmt: (v: number) => string, x: number, y: number): GlassBedComparisonRow =>
    ({ id, quantity, unit, a: x, b: y, ratio: y / x, origin, shown: { a: fmt(x), b: fmt(y) } });
  const ra = a.readout, rb = b.readout;
  return [
    row("tBreakthrough", "breakthrough time (5 %)", "s", "engine", fmtSeconds, ra.tBreakthrough_s, rb.tBreakthrough_s),
    row("tStoichiometric", "stoichiometric time", "s", "engine", fmtSeconds, ra.tStoichiometric_s, rb.tStoichiometric_s),
    row("capacityUsed", "capacity used at breakthrough", "1", "page", fmtPercent, ra.capacityUsed, rb.capacityUsed),
    row("lub", "length of unused bed", "m", "page", fmtMillimetres, ra.lub_m, rb.lub_m),
    row("pressureDrop", "pressure drop", "Pa", "engine", fmtPa, ra.pressureDrop_Pa, rb.pressureDrop_Pa),
  ];
}

/** The last engine instant of a run, s (the cursor's span). */
export function runEnd_s(run: GlassBedRun): number {
  return run.instants[run.instants.length - 1]!.t_s;
}

/** The pair of the "predict first" question, answered from the table: which
 *  bed (a or b) breaks through first, and which costs more pressure. */
export function predictionAnswer(a: GlassBedRun, b: GlassBedRun):
  { firstToBreak: "a" | "b" | "same"; morePressure: "a" | "b" | "same" } {
  const pick = (x: number, y: number, smaller: boolean): "a" | "b" | "same" =>
    x === y ? "same" : ((x < y) === smaller ? "a" : "b");
  return {
    firstToBreak: pick(a.readout.tBreakthrough_s, b.readout.tBreakthrough_s, true),
    morePressure: pick(a.readout.pressureDrop_Pa, b.readout.pressureDrop_Pa, false),
  };
}
