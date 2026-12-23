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
  solidLiquidSeparationFacts -- the numbers of the chapter
  `solid-liquid-separation` (BACKLOG C1033, part 4).

  Every engine number comes from solidLiquidSeparationTable.json, written by
  bin/curate/c1033_separation_runs.py from native runs of thickener01,
  centrifuge01, centrifuge02 and hydrocyclone01 and of scratch copies of the
  first three; the live figure reads the run of thickener01.  The functions
  marked `page` are ratios, sums and scalings of those numbers.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { DictOverride } from "../../case/methodRun.js";
import table from "../../case/solidLiquidSeparationTable.json";

export const THICK_CASE = "thickener01_settlingTest_talmageFitch";
export const BOWL_CASE = "centrifuge01_tubularBowl_geankoplis";
export const DISC_CASE = "centrifuge02_discStack_sigmaIdentity";
export const CYCLONE_CASE = "hydrocyclone01_quartz_willsTable91";

const sig = (n: number) => (v: number | null | undefined): string => {
  if (typeof v !== "number" || !Number.isFinite(v)) return "—";
  const r = Number(v.toPrecision(n));
  return Math.abs(r) >= 10000 ? r.toString().replace(/\B(?=(\d{3})+$)/g, " ") : String(r);
};
export const g2 = sig(2), g3 = sig(3), g4 = sig(4);
/** `page`: an area, m², to the unit, the same wherever it is shown. */
export const whole = (v: number | null | undefined): string => (typeof v === "number" ? Math.round(v).toString().replace(/\B(?=(\d{3})+$)/g, Math.abs(v) >= 9999.5 ? " " : "") : "—");
/** `page`: a small number as a power of ten below one thousandth, two figures. */
export function small(v: number): string {
  if (v >= 1e-3) return g2(v);
  const e = Math.floor(Math.log10(v));
  return `${g2(v / 10 ** e)}×10${[...String(e)].map((c) => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]).join("")}`;
}
/** `page`: a fraction as a percentage, three figures. */
export const pct = (v: number | null | undefined): string => (typeof v === "number" ? g3(v * 100) : "—");

export const THICK = table.thickener01, BOWL = table.centrifuge01, DISC = table.centrifuge02, CYCLONE = table.hydrocyclone01;
export const UNDERFLOWS = table.underflowSweep, SPEEDS = table.speedSweep, FLOWS = table.flowSweep;

// ---- one particle: calcite in water at 25 °C, read from the run of the disc stack ----------

const K = DISC.kpis;
/** `page`: the settling velocity under gravity, m/s, of a calcite particle of `d` µm in water: the velocity of the run at its cut
 *  size, divided by the acceleration of the run in units of g, times the square of the size ratio (Stokes' law). */
export const fallSpeed = (d: number): number => (K.vWall_cut_m_s / K.gForce_wall) * (d / K.cutSize_d50_um) ** 2;
/** `page`: its Reynolds number, which grows with the cube of the size. */
export const fallReynolds = (d: number): number => (K.Re_cut / K.gForce_wall) * (d / K.cutSize_d50_um) ** 3;
/** `page`: the size, µm, at which that Reynolds number is 1. */
export const stokesLimit = (): number => K.cutSize_d50_um * Math.cbrt(K.gForce_wall / K.Re_cut);
export const FALL_SIZES = [1, 10, 50] as const;
/** `page`: a time in seconds, in the unit that reads best. */
export function duration(s: number): string {
  if (s < 120) return `${g3(s)} s`;
  if (s < 7200) return `${g3(s / 60)} min`;
  if (s < 172800) return `${g3(s / 3600)} h`;
  return `${g3(s / 86400)} days`;
}
/** `page`: m/s as m/h. */
export const perHour = (v: number): number => v * 3600;

// ---- the settling test and the thickener ---------------------------------------------------

export interface ThickView { Cu: number; Hu: number; tu: number; areaTF: number; areaCC: number; layerCC: number; areas: readonly number[] }
export interface Layer { t: number; H: number; v: number; Hi: number; C: number }
/** The test as measured and the construction of the run at each reading. */
export const LAYERS: readonly Layer[] = THICK.columns.t_s.map((t, i) => ({
  t, H: THICK.columns.H_m[i]!, v: THICK.columns.kynch_v_m_s[i]!, Hi: THICK.columns.kynch_Hi_m[i]!, C: THICK.columns.kynch_C_kg_m3[i]!,
}));
export const UNDERFLOW_KNOB = { id: "underflowConcentration", min: 620, max: 900, def: 700, step: 10 } as const;
export const underflowOverrides = (c: number): readonly DictOverride[] =>
  [{ file: "system/flowsheetDict", key: "underflowConcentration", value: c, unit: "kg/m3" }];
/** The construction of a run; the stored one when `r` is null. */
export function thickView(r: RunResult | null): ThickView | null {
  const k: { [key: string]: number | undefined } | undefined = r ? r.kpis?.["thickener"] : THICK.kpis;
  const areas = r ? r.profiles?.find((p) => p.unit === "thickener")?.columns["coeClevengerArea_m2"] : THICK.columns.coeClevengerArea_m2;
  const q = ["underflowConcentration_kg_m3", "underflowLine_Hu_m", "tu_s", "areaTalmageFitch_m2", "areaCoeClevenger_m2", "coeClevenger_C_kg_m3"].map((n) => k?.[n]);
  if (!areas || q.some((v) => typeof v !== "number")) return null;
  const [Cu, Hu, tu, areaTF, areaCC, layerCC] = q as number[];
  return { Cu: Cu!, Hu: Hu!, tu: tu!, areaTF: areaTF!, areaCC: areaCC!, layerCC: layerCC!, areas };
}
export const STORED = thickView(null)!;
/** `page`: the diameter of a round tank of that area, m. */
export const diameter = (area: number): number => Math.sqrt((4 * area) / Math.PI);
/** `page`: the area by Coe and Clevenger over the area by Talmage and Fitch. */
export const areaRatio = (v: { areaCoeClevenger_m2: number; areaTalmageFitch_m2: number }): number => v.areaCoeClevenger_m2 / v.areaTalmageFitch_m2;
/** `page`: the area that one layer needs, m², from its concentration and settling velocity. */
export const layerArea = (C: number, v: number, Cu: number): number => (THICK.kpis.solidsMassFlow_kg_s * (1 / C - 1 / Cu)) / v;
/** The layer that sets the area by Coe and Clevenger, and the one at the start of compression. */
export const governing = (): Layer => LAYERS.find((l) => Math.abs(l.C / THICK.kpis.coeClevenger_C_kg_m3 - 1) < 1e-6)!;
/** `page`: the solids of the underflow over its mass. */
export const underflowSolids = (): number => THICK.kpis.solidsMassFlow_kg_s / (THICK.kpis.solidsMassFlow_kg_s + THICK.kpis.underflowLiquid_kg_s);

// ---- the centrifuges -----------------------------------------------------------------------

const G = BOWL.geometry;
/** `page`: the radius, m, that splits the liquid layer into two equal volumes. */
export const middleRadius = (): number => Math.sqrt((G.bowlRadius ** 2 + G.liquidRadius ** 2) / 2);
/** `page`: the radius, m, at the fraction `z` of the bowl length, of a particle of size `x` times the cut size that starts at the
 *  middle radius (the logarithm of the radius grows evenly along the bowl, with the square of the size). */
export const pathRadius = (x: number, z: number): number => middleRadius() * (G.bowlRadius / middleRadius()) ** (x * x * z);
/** `page`: the time, s, that the cut-size particle of the tubular bowl takes to fall 1 mm under gravity. */
export const bowlParticleFall = (): number => 1e-3 / (BOWL.kpis.vWall_cut_m_s / BOWL.kpis.gForce_wall);
/** `page`: m³/s as m³/h and as L/h; m³ as L. */
export const m3h = (q: number): number => q * 3600;
export const litres = (v: number): number => v * 1000;
/** `page`: the cut size, µm, of a tank or a machine of area `sigma` on the calcite slurry at the flow `q` m³/s, scaled from the run. */
export const cutAt = (sigma: number, q: number): number => K.cutSize_d50_um * Math.sqrt((q / K.feed_m3_s) * (K.sigma_m2 / sigma));
/** `page`: the gravity area, m², in which half of the particles of `d` µm settle at the flow of the disc stack. */
export const gravityArea = (d: number): number => K.feed_m3_s / (2 * fallSpeed(d));
export const TANK = 100;

// ---- the hydrocyclone ----------------------------------------------------------------------

const H = CYCLONE.kpis;
/** `page`: the flow of slurry, m³/h, from the two mass flows and the two densities. */
export const cycloneFlow = (): number => m3h(H.solidsMassFlow_kg_s / H.rho_solid + H.fluidMassFlow_kg_s / H.rho_liquid);
/** `page`: kg/s as t/h. */
export const tph = (kg_s: number): number => kg_s * 3.6;
/** `page`: the share of the solids in the underflow from the three dilutions (water over solids), by the balance of water. */
export const splitFromDilutions = (): number => (H.overflow_dilution - H.feed_dilution) / (H.overflow_dilution - H.underflow_dilution);
/** The measured partition of the printed test, each class at its middle on the logarithmic axis (`page`: the geometric mean). */
export const MEASURED: readonly { x: number; y: number }[] = (() => {
  const x = CYCLONE.columns.x_um, mid = (a: number, b: number): number => Math.sqrt(x[a]! * x[b]!);
  const at = [x[0]!, x[1]!, x[2]!, x[3]!, x[4]!, mid(5, 6), mid(7, 10)];
  return CYCLONE.measured.map((m, i) => ({ x: at[i]!, y: m.toUnderflow_pct / 100 }));
})();
