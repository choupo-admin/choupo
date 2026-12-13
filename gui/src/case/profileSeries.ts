/*---------------------------------------------------------------------------*\
|       \|/    C hemicals     |  Choupo: open-source, glass-box simulation    |
|      \\|//   H eat-transfer |  Version:  Choupo-dev                         |
|     \\\|///  O perations    |  Website:  https://choupo.org                 |
|      \\|//   U nits         |  Licence:  GPL-3.0-or-later                   |
|       \|/    P roperties    |  Copyright (C) 2026 Vítor Geraldes            |
|        |     O ptimization  |                                               |
\*---------------------------------------------------------------------------*/
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * profileSeries -- how the Profile plot groups a unit's published series, and
 * which groups and traces it opens with.  A pure function of the profile the
 * engine published, so the rule has one home and a test.
 *
 * THE TASK OF THE SCREEN (a column): "how do temperature and the liquid
 * composition change from top to bottom, and where does the reaction happen?"
 * A unit's profile is a flat map name -> numbers; the engine publishes NO unit
 * and NO kind per series (the names carry them: `x_<comp>`, `y_<comp>`,
 * `gamma_<comp>`, `lnKa`, `extent_kmol_h`, ...).  The grouping below reads the
 * prefix the engine itself writes.  It is a guess made on the engine's naming,
 * stated as such; the engine should publish the kind and the unit per series
 * (then this table is replaced by a read).
 *
 * THE RULES.
 *   - A series never shares an axis with a series of another KIND: every group
 *     is its own panel on the shared x axis.
 *   - A STAGED column (a profile that carries both liquid `x_` and vapour `y_`
 *     fractions) opens on temperature, the liquid fractions and -- when the
 *     column reacts -- the reaction extent.  Vapour fractions, activity
 *     coefficients, activities, ln K_a, the rate and the rest are one chip
 *     away, never removed.  Any other profile opens with every group on.
 *   - Inside the liquid group a component that never exceeds LIQUID_SHARE_MIN
 *     anywhere in the column opens off in the legend (one click brings it
 *     back).
 */

import { kToDisplay, paToDisplay, pressureLabel, temperatureLabel, type PressureUnit, type TemperatureUnit } from "../state/displayUnits.js";

export type ProfileGroupId =
  | "temperature" | "liquid" | "vapour" | "massFraction" | "molarFlow"
  | "conversion" | "efficiency" | "molality"
  | "activityCoefficient" | "activity" | "lnKa" | "extent" | "rate"
  | "membranePressure" | "permeateFlux" | "polarisation" | "bulkTDS"
  | `other:${string}`;

export interface ProfileGroup {
  id: ProfileGroupId;
  /** The axis title: true for what is drawn, unit included where the NAME
   *  carries it. */
  title: string;
  /** The words on the chip (no unit). */
  chip: string;
  /** The engine's column names, in the engine's order. */
  keys: string[];
  /** bars for the reaction extent (a per-stage quantity), lines otherwise. */
  kind: "line" | "bar";
  /** Fixed y range, or none. */
  range?: [number, number];
  /** Relative height of the panel. */
  weight: number;
  defaultOn: boolean;
  /** The unit the group's values are shown in, when the group is a quantity the
   *  display preferences convert (temperature); undefined otherwise. */
  unit?: string;
  /** Canonical (engine) value -> displayed value; identity unless `unit` is set. */
  convert: (v: number) => number;
  /** The text of a series in the legend (the engine's name without the
   *  group's prefix); the hover keeps the engine's name. */
  label: (key: string) => string;
}

/** A liquid component below this share everywhere opens off in the legend. */
export const LIQUID_SHARE_MIN = 0.02;

const strip = (p: string) => (k: string) => (k.startsWith(p) ? k.slice(p.length) : k);
const same = (k: string) => k;

interface Rule {
  /** Engine value -> displayed value (unit conversion only), with its unit. */
  convert?: (v: number) => number;
  unit?: string;
  id: ProfileGroupId;
  title: string;
  chip: string;
  kind?: "line" | "bar";
  range?: [number, number];
  weight: number;
  match: (k: string) => boolean;
  label?: (k: string) => string;
}

const SIDE_LABEL: { [k: string]: string } = { T_hot: "hot side", T_cold: "cold side" };

//  Order = the order of the panels from the top.
const RULES: Rule[] = [
  //  T_hot / T_cold are the two sides of an exchanger profile: one temperature
  //  panel, so the reader sees the two curves against each other (C266 item 2).
  { id: "temperature", title: "Temperature T", chip: "Temperature", weight: 0.8,
    match: (k) => k === "T" || k === "T_K" || k === "T_hot" || k === "T_cold",
    label: (k) => SIDE_LABEL[k] ?? k },
  { id: "liquid", title: "Liquid mole fraction x (-)", chip: "Liquid x", weight: 1.3,
    match: (k) => k.startsWith("x_") || k.startsWith("xI_") || k.startsWith("xII_"),
    label: (k) => (k.startsWith("xII_") ? `${k.slice(4)} (L2)`
                   : k.startsWith("xI_") ? `${k.slice(3)} (L1)` : k.slice(2)) },
  { id: "vapour", title: "Vapour mole fraction y (-)", chip: "Vapour y", weight: 1.0,
    match: (k) => k.startsWith("y_"), label: strip("y_") },
  { id: "massFraction", title: "Mass fraction (-)", chip: "Mass fraction", weight: 1.0,
    match: (k) => k.startsWith("massFrac"), label: same },
  { id: "molarFlow", title: "Molar flow (mol/s)", chip: "Molar flow", weight: 1.0,
    match: (k) => k.startsWith("F_"), label: strip("F_") },
  { id: "conversion", title: "Conversion X (-)", chip: "Conversion", weight: 0.8,
    range: [0, 1], match: (k) => k === "X" },
  { id: "efficiency", title: "Grade efficiency (-)", chip: "Grade efficiency", weight: 0.8,
    range: [0, 1], match: (k) => k === "grade_efficiency" },
  { id: "molality", title: "Molality m (mol/kg)", chip: "Molality", weight: 1.0,
    match: (k) => k.startsWith("m_"), label: strip("m_") },
  { id: "activityCoefficient", title: "Activity coefficient gamma (-)", chip: "Activity coefficients",
    weight: 1.0, match: (k) => k.startsWith("gamma_"), label: strip("gamma_") },
  { id: "activity", title: "Activity a = gamma x (-)", chip: "Activities", weight: 1.0,
    match: (k) => k.startsWith("a_"), label: strip("a_") },
  { id: "lnKa", title: "ln K_a (-)", chip: "Equilibrium constant", weight: 0.8, match: (k) => k === "lnKa" },
  { id: "extent", title: "Reaction extent (kmol/h)", chip: "Reaction extent", kind: "bar",
    weight: 0.9, match: (k) => k === "extent_kmol_h", label: () => "extent (kmol/h)" },
  { id: "rate", title: "Reaction rate r (mol/(g_cat s))", chip: "Reaction rate", weight: 0.8,
    match: (k) => k === "r_mol_gcat_s" },
  //  C661 G: the profile along a membrane pressure vessel (spiralWoundModule).
  //  Every column is the module's own number; this table only converts units.
  //  title, unit and conversion follow the pressure preference (groupProfileSeries, C640)
  { id: "membranePressure", title: "Pressure: feed side, driving, osmotic at the wall",
    chip: "Pressures", weight: 1.3,
    match: (k) => k === "P_b" || k === "dP_trans_Pa" || k === "dpi_wall_Pa" || k === "NDP_Pa",
    label: (k) => ({ P_b: "feed pressure", dP_trans_Pa: "transmembrane dP",
                     dpi_wall_Pa: "osmotic dpi at the wall", NDP_Pa: "net driving pressure" } as { [k: string]: string })[k] ?? k },
  { id: "permeateFlux", title: "Permeate flux J_w (L/(m2 h))", chip: "Permeate flux", weight: 0.9,
    unit: "L/(m2 h)", convert: (v) => v * 3.6e6, match: (k) => k === "J_w" },
  { id: "polarisation", title: "Concentration polarisation c_wall / c_bulk (-)", chip: "Polarisation",
    weight: 0.8, match: (k) => k === "CP_factor" },
  { id: "bulkTDS", title: "Bulk dissolved solute (kg/m3)", chip: "Bulk TDS", weight: 0.8,
    match: (k) => k === "TDS_bulk_kg_m3" },
];

/** Every series of the profile, grouped by the kind its name says it is.  The
 *  x axis column is not a series.  A name no rule knows is its own group (a
 *  series is never put on an axis with a quantity it was not declared to share
 *  one with), titled by its own name. */
export function groupProfileSeries(
  columns: { [name: string]: number[] }, xAxis: string,
  temperature: TemperatureUnit = "K",
  pressure: PressureUnit = "bar",
): ProfileGroup[] {
  const keys = Object.keys(columns).filter((k) => k !== xAxis);
  const used = new Set<string>();
  const out: ProfileGroup[] = [];
  for (const r of RULES) {
    const ks = keys.filter((k) => r.match(k));
    if (ks.length === 0) continue;
    ks.forEach((k) => used.add(k));
    //  the display preference decides the temperature panel's unit: the title
    //  is built from the same label that converts the values (C640)
    const isT = r.id === "temperature";
    //  the membrane vessel's pressures (Pa in the profile) follow the pressure
    //  preference the same way (C640; bar when none is passed)
    const isP = r.id === "membranePressure";
    const pU = pressureLabel(pressure);
    out.push({
      id: r.id, chip: r.chip, keys: ks, kind: r.kind ?? "line",
      title: isT ? `Temperature T (${temperatureLabel(temperature)})`
        : isP ? `Pressure (${pU}): feed side, driving, osmotic at the wall` : r.title,
      ...(isT ? { unit: temperatureLabel(temperature) } : {}),
      ...(isP ? { unit: pU } : {}),
      convert: isT ? (v: number) => kToDisplay(v, temperature)
        : isP ? (v: number) => paToDisplay(v, pressure) : (r.convert ?? ((v: number) => v)),
      ...(!isT && !isP && r.unit ? { unit: r.unit } : {}),
      ...(r.range ? { range: r.range } : {}), weight: r.weight, defaultOn: true,
      label: r.label ?? same,
    });
  }
  for (const k of keys) {
    if (used.has(k)) continue;
    out.push({
      id: `other:${k}`, title: k, chip: k, keys: [k], kind: "line", weight: 0.8,
      defaultOn: true, label: same, convert: (v: number) => v,
    });
  }
  //  A STAGED column opens on what its reader asked for.
  const staged = out.some((g) => g.id === "liquid") && out.some((g) => g.id === "vapour");
  if (staged) {
    for (const g of out)
      g.defaultOn = g.id === "temperature" || g.id === "liquid" || g.id === "extent";
  }
  return out;
}

/** The series of a group that open drawn.  In the liquid group a component
 *  that stays under LIQUID_SHARE_MIN everywhere opens off; the others are all
 *  drawn.  Returns the set of engine column names. */
export function initiallyDrawn(
  group: ProfileGroup, columns: { [name: string]: number[] },
): Set<string> {
  if (group.id !== "liquid") return new Set(group.keys);
  //  xI_ (liquid 1 of a two-liquid stage) opens off: x_ is the overall liquid.
  const big = group.keys.filter((k) => !k.startsWith("xI_")).filter(
    (k) => Math.max(...(columns[k] ?? [0]).map((v) => (Number.isFinite(v) ? v : 0))) > LIQUID_SHARE_MIN,
  );
  //  A column whose every component is small must still draw something.
  return new Set(big.length > 0 ? big : group.keys);
}

/** Panel domains from the top (paper coordinates, 1 = top), one per drawn
 *  group, proportional to the weights, with a gap between panels. */
export function panelDomains(weights: number[], gap = 0.05): Array<[number, number]> {
  const n = weights.length;
  if (n === 0) return [];
  const total = weights.reduce((a, b) => a + b, 0);
  const usable = 1 - gap * (n - 1);
  const out: Array<[number, number]> = [];
  let top = 1;
  for (const w of weights) {
    const h = (w / total) * usable;
    out.push([Math.max(0, top - h), top]);
    top -= h + gap;
  }
  return out;
}

/** The title of the profile's x axis.  The engine publishes the coordinate's
 *  NAME only; a name that says more than it shows is read from the name and
 *  the data, never from a unit the engine did not publish (C266 item 2):
 *  `position` runs 0 to 1 along an exchanger, a fraction of its length. */
export function profileXAxisTitle(key: string, values: ReadonlyArray<number>): string {
  const fin = values.filter((v) => Number.isFinite(v));
  if (key === "position" && fin.length > 0 && Math.min(...fin) >= 0 && Math.max(...fin) <= 1)
    return "position along the unit (fraction of its length)";
  const m = /^(.*)_micron$/.exec(key);
  if (m) return `${m[1]!.replace(/_/g, " ")} (\u00b5m)`;
  return key;
}

/** The decanter's own point of a column profile (stage 0), from the numbers the
 *  column PUBLISHED in its KPIs (`decanterT_K`, `decanterXorg_<c>`,
 *  `decanterXaq_<c>`, `decanterY1_<c>`).  Nothing is computed: a unit that
 *  published no decanter returns the profile unchanged; a series the decanter
 *  has no value for is NaN (a gap), never a made-up number. */
export const DECANTER_STAGE = 0;
export function withDecanterStage<P extends { xAxis: string; columns: { [k: string]: number[] };
                                              markers?: Array<{ x: number; label: string }> }>(
  profile: P, kpis: { [k: string]: number } | undefined,
): P {
  if (!kpis || !Number.isFinite(kpis["decanterT_K"])) return profile;
  const stage = profile.columns[profile.xAxis];
  if (!stage || stage.length === 0 || stage[0] === DECANTER_STAGE) return profile;
  const comps = Object.keys(kpis).filter((k) => k.startsWith("decanterXorg_")).map((k) => k.slice(13));
  const own: { [k: string]: number } = { T: kpis["decanterT_K"]! };
  for (const c of comps) {
    own[`x_${c}`] = kpis[`decanterXorg_${c}`]!;     // liquid 1: the organic layer
    own[`xI_${c}`] = kpis[`decanterXorg_${c}`]!;
    own[`xII_${c}`] = kpis[`decanterXaq_${c}`]!;    // liquid 2: the aqueous layer
    if (kpis[`decanterY1_${c}`] !== undefined) own[`y_${c}`] = kpis[`decanterY1_${c}`]!;
  }
  const columns: { [k: string]: number[] } = {};
  for (const [k, v] of Object.entries(profile.columns))
    columns[k] = [k === profile.xAxis ? DECANTER_STAGE : (own[k] ?? NaN), ...v];
  //  the two-liquid columns exist only where a tray split: add them for the decanter
  for (const c of comps) for (const k of [`xI_${c}`, `xII_${c}`])
    if (!columns[k]) columns[k] = [own[k]!, ...stage.map(() => NaN)];
  return { ...profile, columns,
           markers: [{ x: DECANTER_STAGE, label: "decanter" }, ...(profile.markers ?? [])] };
}
