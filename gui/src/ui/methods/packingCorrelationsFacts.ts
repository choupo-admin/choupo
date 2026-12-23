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
  packingCorrelationsFacts -- what the chapter "Packings" shows, read from two
  generated tables:

    packingCorrelationsTable.json  the golden rows of the five packing cases of
                                   tutorials/props/transport, six steady cases and
                                   the measured points of the first laboratory
                                   (bin/curate/c733_packing_table.py);
    packingCorrelationsRuns.json   RECORDED RUNS: the per-point evaluation of the
                                   first laboratory's points, the bed run under four
                                   model words, the two refusal sentences
                                   (bin/curate/c733_packing_runs.py).

  NO PROPERTY IS EVALUATED HERE.  A row is the engine's (a golden row or a recorded
  run), the laboratory's (a measured point read from a case file), or the page's
  declared arithmetic on those: a ratio, a product, a rounding.
\*---------------------------------------------------------------------------*/

import TABLE from "./packingCorrelationsTable.json";
import RUNS from "./packingCorrelationsRuns.json";

type PRow = readonly [string, string, string, number];
interface Table { props: Record<string, readonly PRow[]>; steady: Record<string, readonly PRow[]>; valenzMeasured: readonly (readonly [number, number, string, number])[];
  wangHydraulics: { points: readonly (readonly [number, number, number, number])[]; floodCriterion: number } }
interface Point { L: number; uG: number; meas: number; eng: number; dev: number }
interface Runs {
  valenz: Record<string, { ae: readonly Point[]; kLa: readonly Point[] }>;
  fourWay: readonly { effectiveArea: string; filmCoefficients: string; H_OG: number; N_OG: number; recovery: number }[];
  refusals: Record<string, string>;
}
const T = TABLE as unknown as Table;
const R = RUNS as unknown as Runs;
export const PACKING_TABLE: Table = T;
export const PACKING_RUNS: Runs = R;

export const PC = {
  absorber: "tutorials/steady/absorption/packedAbsorber03_CO2_water_mellapak250Y",
  nearFlood: "tutorials/steady/absorption/packedAbsorber03c_gpdc_near_flood",
  refusalRecord: "tutorials/steady/absorption/packedAbsorber92_refusal_packing_constants_missing",
  refusalFlood: "tutorials/steady/absorption/packedAbsorber93_refusal_flooded_bed",
  valenz: "tutorials/props/transport/packingAnchor01_mellapak250Y_valenz",
  wangAreaFilm: "tutorials/props/transport/packingAnchor02_wang2015",
  wangGas: "tutorials/props/transport/packingAnchor03_wang2015_gas",
  hydraulics: "tutorials/props/transport/packingHydraulics01_wang2015",
  raschig: "tutorials/props/transport/packingHydraulics02_raschig_superring",
  hetpExample: "tutorials/props/transport/packingAnchor01_mellapak250Y_valenz",
} as const;

export interface Row { what: string; value: number | null; unit: string; by: "engine" | "laboratory" | "page"; of: string }

/** ENGINE: a golden row (diag) of one of the five props cases, by case, row name and key. */
export function diag(c: keyof typeof PC, name: string, key: string): number | null {
  const full = PC[c].split("/").pop()!;
  const r = T.props[full]?.find((x) => x[1] === name && x[2] === key);
  return r ? r[3] : null;
}
/** ENGINE: a KPI row of a steady case of the chapter (`short` is the case name). */
export function kpi(short: string, key: string): number | null {
  const r = T.steady[short]?.find((x) => x[2] === key);
  return r ? r[3] : null;
}
const ratio = (a: number | null, b: number | null): number | null => (a === null || b === null || b === 0 ? null : a / b);

const A03 = "packedAbsorber03_CO2_water_mellapak250Y";
const A03C = "packedAbsorber03c_gpdc_near_flood";
const R05 = "ratebased05_billetSchultes_pall25_c6c7";
const R06 = "ratebased06_onda_pall25_c6c7";
const P01 = "packing01_schulz_0p10bar";
const P03 = "packing03_schulz_delft_0p10bar";

const eng = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "engine", of });
const pg = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "page", of });
const AAD = (c: keyof typeof PC, name: string, key: string, what: string, of: string): Row => eng(`${what}: AAD`, diag(c, name, key), "%", of);
const MEAN = (c: keyof typeof PC, name: string, key: string, what: string, of: string): Row => eng(`${what}: mean signed deviation`, diag(c, name, key.replace("aad_", "meanDev_")), "%", of);
const N = (c: keyof typeof PC, name: string, key: string, what: string, of: string): Row => eng(`${what}: points`, diag(c, name, key.replace("aad_", "n_")), "-", of);

/** ENGINE (golden of the five cases, three rows per quantity): n, AAD and mean signed deviation. */
function trio(c: keyof typeof PC, name: string, q: string, what: string, of: string): Row[] {
  return [N(c, name, `aad_${q}`, what, of), AAD(c, name, `aad_${q}`, what, of), MEAN(c, name, `aad_${q}`, what, of)];
}

const SHORT = (p: string): string => p.split("/").pop()!.split("_")[0]!;
const A1 = "packingAnchor01", A2 = "packingAnchor02", A3 = "packingAnchor03", H1 = "packingHydraulics01", H2 = "packingHydraulics02";
void SHORT; void A1; void A2; void A3; void H1; void H2;

/** The reader's name of a law the case declares by a keyword. */
const lawName = (k: string): string => ({ RochaBravoFair: "Rocha-Bravo-Fair", Wang: "fitted on the second laboratory" } as Record<string, string>)[k] ?? k;

export function stepRows(n: number): Row[] {
  const a = "packedAbsorber03";
  switch (n) {
    case 1: return [
      eng("packing: geometric area a_p", kpi(A03, "packing_specificArea_m2_m3"), "m²/m³", a),
      eng("packing: void fraction", kpi(A03, "packing_voidFraction"), "-", a),
      eng("bed height", kpi(A03, "height_m"), "m", a),
      eng("cells", kpi(A03, "segments"), "-", a),
      pg("height of one cell (height / cells)", ratio(kpi(A03, "height_m"), kpi(A03, "segments")), "m", a),
      eng("height of an overall transfer unit H_OG", kpi(A03, "H_OG_CO2_m"), "m", a),
      eng("number of overall transfer units N_OG", kpi(A03, "N_OG_CO2"), "-", a),
      pg("H_OG × N_OG", kpi(A03, "H_OG_CO2_m") === null || kpi(A03, "N_OG_CO2") === null ? null : kpi(A03, "H_OG_CO2_m")! * kpi(A03, "N_OG_CO2")!, "m", a),
      eng("recovery of CO2", kpi(A03, "recovery_CO2"), "-", a),
      eng("pressure drop of the bed", kpi(A03, "dP_bed_Pa"), "Pa", a),
      eng("largest fraction of the flood point", kpi(A03, "floodFraction_max"), "-", a),
    ];
    case 2: return [
      eng("record read: geometric area a_p", kpi(A03, "packing_specificArea_m2_m3"), "m²/m³", a),
      eng("record read: void fraction", kpi(A03, "packing_voidFraction"), "-", a),
    ];
    case 3: return [
      eng("HETP, Billet-Schultes", kpi(R05, "HETP"), "m", R05),
      eng("HETP, Onda", kpi(R06, "HETP"), "m", R06),
      pg("HETP, Onda / Billet-Schultes", ratio(kpi(R06, "HETP"), kpi(R05, "HETP")), "-", "ratebased06 / ratebased05"),
      eng("effective area over geometric, mean, Billet-Schultes", kpi(R05, "aeOverAp_mean"), "-", R05),
      eng("effective area over geometric, mean, Onda", kpi(R06, "aeOverAp_mean"), "-", R06),
      pg("area, Onda / Billet-Schultes", ratio(kpi(R06, "aeOverAp_mean"), kpi(R05, "aeOverAp_mean")), "-", "ratebased06 / ratebased05"),
      eng("liquid holdup, mean, Billet-Schultes", kpi(R05, "holdup_mean"), "-", R05),
      eng("liquid holdup, mean, Onda", kpi(R06, "holdup_mean"), "-", R06),
      eng("pressure drop per meter, Billet-Schultes", kpi(R05, "dP_bed_mbar_per_m"), "mbar/m", R05),
      eng("pressure drop per meter, Onda", kpi(R06, "dP_bed_mbar_per_m"), "mbar/m", R06),
      eng("HETP, Rocha-Bravo-Fair (structured)", kpi(P01, "HETP"), "m", P01),
      eng("HETP, Delft (structured)", kpi(P03, "HETP"), "m", P03),
      eng("effective area over geometric, mean, Rocha-Bravo-Fair", kpi(P01, "aeOverAp_mean"), "-", P01),
      eng("effective area over geometric, mean, Delft", kpi(P03, "aeOverAp_mean"), "-", P03),
      eng("pressure drop per meter, Rocha-Bravo-Fair", kpi(P01, "dP_bed_mbar_per_m"), "mbar/m", P01),
      eng("pressure drop per meter, Delft", kpi(P03, "dP_bed_mbar_per_m"), "mbar/m", P03),
    ];
    case 4: return [
      ...trio("valenz", "valenz_RBF", "ae", "first laboratory, Rocha-Bravo-Fair area", "packingAnchor01"),
      ...trio("valenz", "valenz_Tsai", "ae", "first laboratory, Tsai area", "packingAnchor01"),
      ...trio("wangAreaFilm", "wang_MP250Y_RBF", "ae", "second laboratory, Mellapak 250Y, Rocha-Bravo-Fair area", "packingAnchor02"),
      ...trio("wangAreaFilm", "wang_MP250Y_Tsai", "ae", "second laboratory, Mellapak 250Y, Tsai area", "packingAnchor02"),
      ...trio("wangAreaFilm", "wang_MP250Y_TsaiWangGeometry", "ae", "second laboratory, Mellapak 250Y, Tsai area with its geometry", "packingAnchor02"),
      ...trio("wangAreaFilm", "wang_RSR03_BS", "ae", "second laboratory, Super-Ring 0.3, Billet-Schultes", "packingAnchor02"),
      ...trio("wangAreaFilm", "wang_RSR05_BS", "ae", "second laboratory, Super-Ring 0.5, Billet-Schultes", "packingAnchor02"),
    ];
    case 5: return [
      ...trio("wangAreaFilm", "wang_MP250Y_RBF", "kL", "liquid film k_L, Mellapak 250Y, Rocha-Bravo-Fair", "packingAnchor02"),
      ...trio("wangAreaFilm", "wang_MP250Y_WangFilms", "kL", "liquid film k_L, Mellapak 250Y, fitted film law", "packingAnchor02"),
      ...trio("wangAreaFilm", "wang_RSR03_BS", "kL", "liquid film k_L, Super-Ring 0.3, Billet-Schultes", "packingAnchor02"),
      ...trio("wangAreaFilm", "wang_RSR03_WangFilms", "kL", "liquid film k_L, Super-Ring 0.3, fitted film law", "packingAnchor02"),
      ...trio("valenz", "valenz_RBF", "kLa", "first laboratory k_L a, Rocha-Bravo-Fair area and films", "packingAnchor01"),
      ...trio("valenz", "valenz_Tsai", "kLa", "first laboratory k_L a, Tsai area, Rocha-Bravo-Fair films", "packingAnchor01"),
      ...trio("valenz", "valenz_TsaiWang", "kLa", "first laboratory k_L a, Tsai area, fitted films", "packingAnchor01"),
      pg("hidden film error, Rocha-Bravo-Fair: (1 + dev k_L a) / (1 + dev a) − 1", hidden("valenz_RBF"), "%", "packingAnchor01"),
      pg("hidden film error, Tsai area: (1 + dev k_L a) / (1 + dev a) − 1", hidden("valenz_Tsai"), "%", "packingAnchor01"),
    ];
    case 6: return [
      ...trio("wangGas", "wang_MP250Y_RBF", "kG", "gas film k_G, Mellapak 250Y, Rocha-Bravo-Fair", "packingAnchor03"),
      ...trio("wangGas", "wang_MP250Y_WangFilms", "kG", "gas film k_G, Mellapak 250Y, fitted film law", "packingAnchor03"),
      ...trio("wangGas", "wang_RSR03_BS", "kG", "gas film k_G, Super-Ring 0.3, Billet-Schultes", "packingAnchor03"),
      ...trio("wangGas", "wang_RSR03_WangFilms", "kG", "gas film k_G, Super-Ring 0.3, fitted film law", "packingAnchor03"),
    ];
    case 7: return [
      ...trio("hydraulics", "wang_MP250Y_RBF", "holdup", "holdup, Mellapak 250Y, Rocha-Bravo-Fair", "packingHydraulics01"),
      ...trio("hydraulics", "wang_MP250Y_RBF", "dPdz_wet", "irrigated pressure drop, Rocha-Bravo-Fair", "packingHydraulics01"),
      ...trio("hydraulics", "wang_MP250Y_GPDC", "dPdz_wet", "irrigated pressure drop, generalized chart", "packingHydraulics01"),
      ...trio("hydraulics", "wang_MP250Y_RBF", "dPdz_dry", "dry pressure drop, Rocha-Bravo-Fair", "packingHydraulics01"),
      eng("points above the laboratory's flood criterion", diag("hydraulics", "wang_MP250Y_RBF", "nAboveFloodCriterion"), "-", "packingHydraulics01"),
      eng("of them flagged flooded by the engine", diag("hydraulics", "wang_MP250Y_RBF", "nFlooded"), "-", "packingHydraulics01"),
      ...trio("hydraulics", "wang_RSR03_BS", "holdup", "holdup, Super-Ring 0.3, Billet-Schultes", "packingHydraulics01"),
      ...trio("raschig", "sheet_RSR03_BS", "dPdz_wet", "irrigated pressure drop against the maker's sheet, Super-Ring 0.3", "packingHydraulics02"),
      ...trio("raschig", "sheet_RSR05_BS", "dPdz_wet", "irrigated pressure drop against the maker's sheet, Super-Ring 0.5", "packingHydraulics02"),
      eng("largest flood fraction, the first bed", kpi(A03, "floodFraction_max"), "-", A03),
      eng("gas feed of the first bed", kpi(A03, "V_in"), "kmol/s", A03),
      eng("largest flood fraction, bed near flood (generalized chart)", kpi(A03C, "floodFraction_max"), "-", A03C),
      eng("gas feed of the bed near flood", kpi(A03C, "V_in"), "kmol/s", A03C),
      pg("gas feed, near flood / the first bed", ratio(kpi(A03C, "V_in"), kpi(A03, "V_in")), "-", "packedAbsorber03c / 03"),
      eng("pressure drop of the bed near flood", kpi(A03C, "dP_bed_Pa"), "Pa", A03C),
    ];
    case 8: return R.fourWay.flatMap((r) => [
      eng(`H_OG, area ${lawName(r.effectiveArea)}, films ${lawName(r.filmCoefficients)}`, r.H_OG, "m", a),
      eng(`N_OG, area ${lawName(r.effectiveArea)}, films ${lawName(r.filmCoefficients)}`, r.N_OG, "-", a),
      eng(`recovery, area ${lawName(r.effectiveArea)}, films ${lawName(r.filmCoefficients)}`, r.recovery, "-", a),
      pg(`H_OG / shipped, area ${lawName(r.effectiveArea)}, films ${lawName(r.filmCoefficients)}`, ratio(r.H_OG, shippedHOG()), "-", a),
    ]);
    default: return [];
  }
}

/** PAGE: the shipped run's H_OG, the Tsai area with the fitted films (the case's own words). */
export function shippedHOG(): number | null {
  const r = R.fourWay.find((x) => x.effectiveArea === "Tsai" && x.filmCoefficients === "Wang");
  return r ? r.H_OG : null;
}
/** PAGE: (1 + dev k_L a) / (1 + dev a) − 1, in per cent, from two mean signed deviations of one law. */
export function hidden(name: string): number | null {
  const ka = diag("valenz", name, "meanDev_kLa"), ae = diag("valenz", name, "meanDev_ae");
  return ka === null || ae === null ? null : ((1 + ka / 100) / (1 + ae / 100) - 1) * 100;
}
/** ENGINE (recorded run): the deviation of k_L a of one law at the smallest liquid load of the first laboratory, in per cent. */
export function lowestLoadDev(name: string): number | null {
  const pts = R.valenz[name]?.kLa;
  if (!pts || pts.length === 0) return null;
  const p = pts.reduce((m, x) => (x.L < m.L ? x : m), pts[0]!);
  return p.dev;
}

/** The ten area points of the first laboratory, measured and by two laws (engine: recorded run). */
export function valenzAreaTable(): { L: number; uG: number; meas: number; rbf: number; tsai: number }[] {
  const rbf = R.valenz["valenz_RBF"]!.ae, ts = R.valenz["valenz_Tsai"]!.ae;
  return rbf.map((p, i) => ({ L: p.L, uG: p.uG, meas: p.meas, rbf: p.eng, tsai: ts[i]!.eng }));
}

/** The windows as the Theory Guide prints them: each with the label whose text must contain the string. */
export const WINDOWS: readonly { law: string; text: string; needle: string; label: string }[] = [
  { law: "Tsai et al. effective area", text: "geometric area 125-500 m²/m³, liquid load 2.5-75 m³/(m² h), surface tension 30-72 mN/m, viscosity 1-15 mPa s, gas 0.6-2.3 m/s", needle: "125--500", label: "sec:packing-tsai" },
  { law: "Tsai et al. effective area", text: "the liquid load window opens at 2.5 m³/(m² h)", needle: "2.5--75", label: "sec:packing-tsai" },
  { law: "generalized pressure-drop chart", text: "flow parameter F_LV from 0.005 to 5", needle: "0.005 to 5", label: "sec:packing-gpdc" },
];

/** PAGE arithmetic of the three problems. */
export const PACKING_PROBLEM = { areaDev: -70, filmDev: 150, bed: { Z: 4, hog: 0.5, nog: 8, hog2: 0.4 }, chart: { over: 60, measured: 1000, criterion: 1630 } } as const;
export function packingProblemSolutions(): Record<number, { lines: string[]; error: string }> {
  const p = PACKING_PROBLEM;
  const prod = (1 + p.areaDev / 100) * (1 + p.filmDev / 100) - 1;
  const z2 = p.bed.hog2 * p.bed.nog;
  const nogReal = z2 / p.bed.hog;
  return {
    1: { lines: [
      `The product has the factor (1 ${p.areaDev < 0 ? "−" : "+"} ${Math.abs(p.areaDev) / 100}) × (1 + ${p.filmDev / 100}) = ${(1 + prod).toFixed(2)}, a deviation of ${(prod * 100).toFixed(0)} %.`,
      "A measurement of the product alone would have shown a deviation of −25 %, which is neither of the two errors; only the separate measurements of the area and of the film coefficient expose them.",
    ], error: "Adding the two deviations (−70 + 150 = +80 %) is wrong: deviations multiply as factors." },
    2: { lines: [
      `Z = H_OG × N_OG = ${p.bed.hog2} × ${p.bed.nog} = ${z2.toFixed(1)} m.`,
      `If the real height of a unit is ${p.bed.hog} m, the built bed has N_OG = ${z2.toFixed(1)} / ${p.bed.hog} = ${nogReal.toFixed(1)} units against the ${p.bed.nog} the duty needs: ${((1 - nogReal / p.bed.nog) * 100).toFixed(0)} % of the units fall short and so does the recovery.`,
    ], error: "Using the second law's H_OG for the units while building to its height double counts the improvement: the units are what the real coefficients deliver." },
    3: { lines: [
      `The chart reports (1 + 0.60) × 1000 = ${(1.6 * 1000).toFixed(0)} Pa/m.`,
      `Against the criterion that is ${(1600 / 1630).toFixed(2)} of it, where the bed is at ${(1000 / 1630).toFixed(2)}.`,
    ], error: "Reading the chart's drop as the measured one: the column is judged nearly flooded when it is at about three fifths of the criterion, and is built wider than it needs to be." },
  };
}

/** ENGINE (golden rows of packingAnchor01's `hetp_example`): the heights of the worked example and the lambdaSweep rows. */
export interface HetpSweepRow { lambda: number; HOG: number; HETP: number; liquidShare: number }
export function hetpExample(): { HG: number | null; HL: number | null; sweep: HetpSweepRow[] } {
  const g = (k: string): number | null => diag("hetpExample", "hetp_example", k);
  const n = g("sweepCount") ?? 0;
  const sweep: HetpSweepRow[] = [];
  for (let i = 1; i <= n; ++i) {
    const lambda = g(`sweep${i}_lambda`), HOG = g(`sweep${i}_HOG`), HETP = g(`sweep${i}_HETP`), liquidShare = g(`sweep${i}_liquidShare`);
    if (lambda !== null && HOG !== null && HETP !== null && liquidShare !== null) sweep.push({ lambda, HOG, HETP, liquidShare });
  }
  return { HG: g("HG"), HL: g("HL"), sweep };
}

/** LABORATORY (read from the file of packingHydraulics01): one measured hydraulic point of Mellapak 250Y with air and water. */
export interface HydraulicPoint { L: number; F: number; dPdz: number; holdup: number }
/** One series of the laboratory, at the liquid load nearest to `load`, m3/(m2 h); the loads of a series differ in the second decimal. */
export function hydraulicSeries(load: number): HydraulicPoint[] {
  return T.wangHydraulics.points.filter((p) => Math.abs(p[0] - load) < 1).map(([L, F, dPdz, holdup]) => ({ L, F, dPdz, holdup }));
}
/** The pressure drop the laboratory takes as flood, Pa/m (the case's floodCriterion). */
export const FLOOD_CRITERION = T.wangHydraulics.floodCriterion;
/** The liquid load of the irrigated series the figure follows, m3/(m2 h): the lowest the laboratory ran. */
export const FIGURE_LOAD = Math.min(...T.wangHydraulics.points.map((p) => p[0]).filter((l) => l > 0));
/** The points of the figure: one below loading, the first whose holdup is above the plateau, and the first above the flood criterion. */
export function hydraulicStates(): { below: HydraulicPoint; loading: HydraulicPoint; flood: HydraulicPoint; plateau: number } {
  const s = hydraulicSeries(FIGURE_LOAD), plateau = s[Math.floor(s.length / 2)]!.holdup;
  const i = s.findIndex((p) => p.holdup > plateau), f = s.findIndex((p) => p.dPdz >= FLOOD_CRITERION);
  return { below: s[Math.floor(i / 2)]!, loading: s[i]!, flood: s[f]!, plateau };
}
