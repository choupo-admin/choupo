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
  EquilibriumLandscapesTool -- what the equilibrium model with an approach
  temperature can reach, surveyed over five reaction systems.

  THE CHAPTER "Equilibrium composition maps and the temperature approach"
  (C535, docs/design/c535-handbook-chapter.md): the figure and its controls
  first, then one section per quantity (Gibbs minimisation, temperature and
  pressure, the approach, the local slope, the global direction, the standard
  Gibbs energy of three routes), a worked example in each, the problems, the
  limits.  The same knob conventions (a MAGNITUDE slider floored at 0 because
  the engine refuses a negative one), the same data path (a bundled witness
  run in the browser through `useMethodRun`), the same rule: ZERO PHYSICS IN
  TYPESCRIPT.  The text is in equilibriumLandscapesLesson.ts.

  THE DATA PATH, and why no generated JSON.  Each system is a `gibbsMap`
  witness under tutorials/props/gibbs/ that DECLARES `temperatureApproach 0;`
  -- methodRun's override channel replaces the number of a declared scalar
  and cannot add a key, so the key sits in the dict at zero.  The page runs
  `choupoProps` on the selected witness twice: once as declared (the true
  equilibrium) and, when the slider is above zero, once with the magnitude
  written into that key.  It reads the op's `map.csv` through the SAME
  parser the Explorer's equilibrium map uses (`parseGibbsMapCsv`) and the
  op's diagnostics through `operationResults`.  A landscape is 93 to 138
  Gibbs solves; measured natively, each witness runs in well under a
  second, so a pre-generated JSON with a staleness gate would have bought
  nothing and added a second home for numbers the engine already publishes.

  WHAT THE TYPESCRIPT DOES, all of it: groups the CSV rows by pressure,
  draws them, and -- the one comparison -- finds for each pressure the
  temperature at which |shifted − equilibrium| is largest, which is where
  the local slope of the curve is steepest (lesson step 4).  Nothing here
  forms a conversion, reads an enthalpy or decides a sign: the sign is in
  the CSV's `deltaT_K` column and in the run's tally diagnostics, both
  written by the engine (GibbsMapOp.cpp:201–203 and 268–292).

  MEASURED before this file was written, natively, on the sealed witnesses
  (the runs are in the record docs/design/what-the-approach-model-can-reach.md):

      landscape01_ammonia_synthesis      108 cells, 0 unconverged
        metric_T25C_P1atm     0.937894955707   (298.15 K, 1 bar)
        metric_T427C_P197atm  0.30011873919    (700 K, 200 bar, ideal gas)
        metric_T427C_P1atm    0.00304484809276 (700 K, 1 bar)
        gibbs10_ammonia_fugacity's own golden at 700 K, 200 bar under SRK:
        y_NH3 = 0.323866847046
      landscape02_water_gas_shift        138 cells, 0 unconverged;
        the three pressure columns identical to every printed digit
      landscape03_steam_reforming        108 cells, 0 unconverged
      landscape04_methane_combustion     117 cells, 0 unconverged
      landscape05_thermal_no              93 cells, 0 unconverged
      with temperatureApproach 50: ammonia 111 exothermic solves,
        shift 139 exothermic, reforming 109 endothermic,
        combustion 123 exothermic + 1 undetermined, NO feed 94 exothermic;
        on the NO witness every shifted cell carries MORE NO than the
        equilibrium at the physical T (the GLOBAL caveat, lesson step 5).
      landscape06_nitrogen_fixation_routes (reactionGibbs, kJ/mol as written):
        heterotrophic  298.15 K  dG -165.284655706  (dH  264.369550401, dS 1441.07 J/mol K)
        phototrophic   298.15 K  dG  678.607668397  (dH  767.3247752,   dS  297.56)
        haberBosch     298.15 K  dG  -32.8135035    (dH  -91.88,        dS -198.11)
        phototrophic   310.15 K  dG  675.070347441
        haberBosch     310.15 K  dG  -30.4256098317
        haberBosch     700 K     dG   54.2847022924  (ln K -9.32706998232)
        and the sugar route at 310.15 K REFUSED when this was measured
        ("Component 'glucose': h_formation liquid leg needs
        liquidHeatCapacity"); glucose.dat has since gained a
        liquidHeatCapacity (Kishore 1993) that the solid leg falls back to,
        announced, so that route is no longer refused (not re-run here).

  THE SIXTH WITNESS IS NOT A LANDSCAPE.  It runs `reactionGibbs`, the op
  built for this page (src/propertyOps/ReactionGibbs.cpp), because the
  biological routes carry a solid sugar and liquid water beside gases and
  every reactor's route to dG prices the ideal-gas rung and refuses them
  (the lesson's step 6 quotes the refusal).  The contrast panel draws that
  run's diagnostics as a table -- three routes, the temperatures each can
  be asked at -- beside the ammonia landscape's own anchor cells and
  gibbs10's SRK answer.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Group, Loader, SegmentedControl, Stack, Text,
  Title,
} from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { parseGibbsMapCsv, type GibbsMapData } from "../plotting/gibbsMapCsv.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  LANDSCAPE_LIMITS, LANDSCAPE_OPENING, LANDSCAPE_QUIZ, LANDSCAPE_STEPS,
} from "./equilibriumLandscapesLesson.js";
import { setActiveMethodTool } from "./registry.js";
import { OriginMark, type EngineRun } from "./origin.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const SERIES = [
  "var(--mantine-color-blue-6)",
  "var(--mantine-color-teal-6)",
  "var(--mantine-color-grape-6)",
];

/** One landscape: a bundled `gibbsMap` witness and how to read its metric.
 *
 *  `moreIsMoreConverted` is a DECLARATION about the metric, not a computation
 *  (the ApproachToEquilibriumTool convention): the reforming witness plots
 *  the carbon still in methane, so LESS of it is more converted.  `logAxis`
 *  is a DRAWING choice for a metric that spans decades; it changes no
 *  number. */
export interface LandscapeWitness {
  id: string;
  label: string;
  /** Bundled tutorial identifier (no leading `tutorials/`). */
  witness: string;
  /** The op name the case declares -- the key into `operationResults`. */
  op: string;
  reaction: string;
  metricLabel: string;
  moreIsMoreConverted: boolean;
  logAxis: boolean;
  /** The thermicity and mole change the lesson predicts, as WORDS the
   *  readout compares against the engine's own tally. */
  predicted: { thermicity: "exothermic" | "endothermic"; moles: string };
}

const AMMONIA: LandscapeWitness = {
  id: "ammonia", label: "Ammonia synthesis",
  witness: "props/gibbs/landscape01_ammonia_synthesis", op: "ammonia",
  reaction: "N₂ + 3 H₂ ⇌ 2 NH₃",
  metricLabel: "equilibrium NH₃ mole fraction (gas phase)",
  moreIsMoreConverted: true, logAxis: false,
  predicted: { thermicity: "exothermic", moles: "4 → 2: pressure helps" },
};
const WGS: LandscapeWitness = {
  id: "wgs", label: "Water–gas shift",
  witness: "props/gibbs/landscape02_water_gas_shift", op: "wgs",
  reaction: "CO + H₂O ⇌ CO₂ + H₂",
  metricLabel: "carbon leaving as CO₂ — the CO conversion",
  moreIsMoreConverted: true, logAxis: false,
  predicted: { thermicity: "exothermic", moles: "2 → 2: pressure-indifferent" },
};
const REFORMING: LandscapeWitness = {
  id: "reforming", label: "Steam reforming",
  witness: "props/gibbs/landscape03_steam_reforming", op: "reformer",
  reaction: "CH₄ + H₂O ⇌ CO + 3 H₂ (with the shift), steam-to-carbon 3",
  metricLabel: "carbon still in CH₄ — one minus the methane conversion",
  moreIsMoreConverted: false, logAxis: false,
  predicted: { thermicity: "endothermic", moles: "2 → 4: pressure hurts" },
};
const COMBUSTION: LandscapeWitness = {
  id: "combustion", label: "Methane combustion",
  witness: "props/gibbs/landscape04_methane_combustion", op: "burner",
  reaction: "CH₄ + 2 O₂ → CO₂ + 2 H₂O in stoichiometric air",
  metricLabel: "carbon fully oxidised to CO₂",
  moreIsMoreConverted: true, logAxis: false,
  predicted: { thermicity: "exothermic",
    moles: "complete until CO₂ dissociates; the dissociation makes moles" },
};
const THERMAL_NO: LandscapeWitness = {
  id: "no", label: "Thermal NO",
  witness: "props/gibbs/landscape05_thermal_no", op: "burner",
  reaction: "N₂ + O₂ ⇌ 2 NO inside the same flame (NO added to the list)",
  metricLabel: "equilibrium NO mole fraction (log axis)",
  moreIsMoreConverted: true, logAxis: true,
  predicted: { thermicity: "exothermic",
    moles: "the overall feed is combustion; NO formation is 2 → 2" },
};

export const LANDSCAPE_WITNESSES: readonly LandscapeWitness[] =
  [AMMONIA, WGS, REFORMING, COMBUSTION, THERMAL_NO];

/** The sixth witness: three overall routes to fixed nitrogen priced by
 *  `reactionGibbs`.  Each row names the op that publishes it, the reaction
 *  and the temperature, exactly as the diagnostics are keyed
 *  (`<rxn>_T<K>K_<quantity>`, ReactionGibbs.cpp).  The rows that are NOT here
 *  are a refusal, quoted in lesson step 6: the sugar route cannot be priced
 *  off the datum temperature, and liquid water is not asked at 700 K. */
export const FIXATION_WITNESS = "props/gibbs/landscape06_nitrogen_fixation_routes";

export interface RouteRow {
  op: string; rxn: string; T_K: number; label: string; donor: string;
}
export const ROUTE_ROWS: readonly RouteRow[] = [
  { op: "routes298", rxn: "heterotrophic", T_K: 298, label: "C₆H₁₂O₆(s) + 4 N₂ + 6 H₂O(l) → 6 CO₂ + 8 NH₃", donor: "sugar (24 e⁻)" },
  { op: "routes298", rxn: "phototrophic",  T_K: 298, label: "N₂ + 3 H₂O(l) → 2 NH₃ + 3/2 O₂", donor: "water (6 e⁻), light" },
  { op: "routes298", rxn: "haberBosch",    T_K: 298, label: "N₂ + 3 H₂ → 2 NH₃", donor: "H₂ (industrial)" },
  { op: "routes310", rxn: "phototrophic",  T_K: 310, label: "N₂ + 3 H₂O(l) → 2 NH₃ + 3/2 O₂", donor: "water (6 e⁻), light" },
  { op: "routes310", rxn: "haberBosch",    T_K: 310, label: "N₂ + 3 H₂ → 2 NH₃", donor: "H₂ (industrial)" },
  { op: "haber700",  rxn: "haberBosch",    T_K: 700, label: "N₂ + 3 H₂ → 2 NH₃", donor: "H₂ (industrial)" },
];

/** The diagnostic key `reactionGibbs` publishes for one row and quantity. */
export function routeKey(r: RouteRow, q: "dH_kJ_mol" | "dS_J_molK" | "dG_kJ_mol" | "lnK"): string {
  return `${r.rxn}_T${r.T_K}K_${q}`;
}

/** The corpus case whose real-gas answer sits beside the ideal one on the
 *  contrast panel: the same species, feed, T and P as the ammonia witness's
 *  second anchor, under an SRK package. */
export const SRK_CONTRAST = {
  witness: "steady/gibbs/gibbs10_ammonia_fugacity", unit: "ammonia",
  kpi: "y_NH3",
} as const;

/** The two anchor KPIs the contrast reads, exactly as GibbsMapOp names them
 *  (`metric_T<C>C_P<atm>atm`, GibbsMapOp.cpp:307–311): 298.15 K rounds to
 *  25 C and 1e5 Pa to 1 atm; 700 K is 427 C and 2e7 Pa rounds to 197 atm. */
export const CONTRAST_ANCHORS = {
  ambient: { key: "metric_T25C_P1atm", label: "298 K, 1 bar" },
  converter: { key: "metric_T427C_P197atm", label: "700 K, 200 bar" },
  hotAmbientP: { key: "metric_T427C_P1atm", label: "700 K, 1 bar" },
} as const;

/** The ONE dict scalar the slider writes.  Declared bare (no unit) in every
 *  witness; the empty unit is asserted so a witness that ever declared `K`
 *  would refuse instead of silently writing the number under it. */
export function approachOverride(dT: number): DictOverride[] {
  return [{ file: "system/propsDict", key: "temperatureApproach",
            value: dT, unit: "" }];
}

/** The magnitude knob: floor 0 because the engine's is (GibbsMapOp.cpp:
 *  135–144 refuses a negative magnitude by name). */
export const LANDSCAPE_DT_KNOB: PanelKnob = {
  id: "dT", label: "approach magnitude |ΔT|; the engine assigns the sign per cell",
  min: 0, max: 100, step: 5, unit: "K",
  why: "At zero the curves are the true equilibrium.  Above zero the witness "
    + "runs a second time with this magnitude written into its declared "
    + "`temperatureApproach`; the engine decides the sign at every cell from "
    + "the thermicity of the overall transformation there, and the dashed "
    + "curves are what the model then reports at each physical T.",
};

// ---- the arithmetic, all of it ---------------------------------------------

export interface Curve { P_Pa: number; T: number[]; v: number[]; }

/** Group converged cells by pressure, sorted by T.  Unconverged cells are
 *  DROPPED from the curve (never interpolated) and counted by the caller
 *  from the run's own `n_unconverged`. */
export function curvesOf(data: GibbsMapData | null): Curve[] {
  if (!data) return [];
  return data.Ps.map((P) => {
    const cells = data.cells
      .filter((c) => c.P_Pa === P && c.converged && Number.isFinite(c.metric))
      .sort((a, b) => a.T_K - b.T_K);
    return { P_Pa: P, T: cells.map((c) => c.T_K), v: cells.map((c) => c.metric) };
  });
}

/** For each pressure, the temperature at which the shifted curve is farthest
 *  from the equilibrium one, and by how much -- an argmax over two sets of
 *  engine numbers at matching (T, P).  `null` where the two runs do not share
 *  a pressure or no cell matches. */
export interface LargestShift { P_Pa: number; T: number; delta: number; }

export function largestShift(base: Curve[], shifted: Curve[]): LargestShift[] {
  const out: LargestShift[] = [];
  for (const b of base) {
    const s = shifted.find((x) => x.P_Pa === b.P_Pa);
    if (!s) continue;
    let best: LargestShift | null = null;
    for (let i = 0; i < b.T.length; ++i) {
      const j = s.T.indexOf(b.T[i]!);
      if (j < 0) continue;
      const d = s.v[j]! - b.v[i]!;
      if (best === null || Math.abs(d) > Math.abs(best.delta))
        best = { P_Pa: b.P_Pa, T: b.T[i]!, delta: d };
    }
    if (best) out.push(best);
  }
  return out;
}

/** The engine's tally of which sign it took, read off the run's diagnostics
 *  (GibbsMapOp.cpp:268–292).  `null` when the run declared no approach --
 *  the keys are then absent, which is the engine's way of saying nothing
 *  was assigned. */
export interface DirectionTally { exo: number; endo: number; undetermined: number; }

export function tallyOf(diag: { [k: string]: number } | undefined): DirectionTally | null {
  if (!diag) return null;
  const exo = diag["approachDirection_exothermicSolves"];
  const endo = diag["approachDirection_endothermicSolves"];
  const und = diag["approachDirection_undeterminedSolves"];
  if (exo === undefined || endo === undefined || und === undefined) return null;
  return { exo, endo, undetermined: und };
}

/** One word for a tally: unanimous one way, unanimous the other, or a map
 *  that CROSSES a thermicity boundary (the engine's own phrase). */
export function tallyWord(t: DirectionTally | null):
  "exothermic" | "endothermic" | "mixed" | null {
  if (!t) return null;
  const decided = t.exo + t.endo;
  if (decided === 0) return null;
  if (t.endo === 0) return "exothermic";
  if (t.exo === 0) return "endothermic";
  return "mixed";
}

/** Slope of a curve at the grid temperature `T`: the central difference of
 *  its two neighbours (one-sided at an end), the page's own arithmetic on
 *  engine numbers.  `null` where the curve has fewer than two points or `T`
 *  is not one of its temperatures. */
export function slopeAt(c: Curve, T: number): number | null {
  const i = c.T.indexOf(T);
  if (i < 0 || c.T.length < 2) return null;
  const lo = Math.max(0, i - 1), hi = Math.min(c.T.length - 1, i + 1);
  return (c.v[hi]! - c.v[lo]!) / (c.T[hi]! - c.T[lo]!);
}

/** The signed approach (`deltaT_K`) the engine solved one cell with. */
export function signedAt(data: GibbsMapData | null, T: number, P_Pa: number): number | null {
  const cell = data?.cells.find((c) => c.T_K === T && c.P_Pa === P_Pa);
  return cell ? cell.deltaT_K : null;
}

/** The metric of a curve at one of its temperatures, or `null`. */
export function valueAt(c: Curve, T: number): number | null {
  const i = c.T.indexOf(T);
  return i < 0 ? null : c.v[i]!;
}

/** The largest spread among the pressure curves at one temperature, and where:
 *  `null` when fewer than two curves share a temperature. */
export function largestPressureSpread(curves: Curve[]): { T: number; spread: number } | null {
  let best: { T: number; spread: number } | null = null;
  const first = curves[0];
  if (!first || curves.length < 2) return null;
  for (const T of first.T) {
    const vs = curves.map((c) => valueAt(c, T)).filter((v): v is number => v !== null);
    if (vs.length < 2) continue;
    const spread = Math.max(...vs) - Math.min(...vs);
    if (best === null || spread > best.spread) best = { T, spread };
  }
  return best;
}

function fmt(v: number | null | undefined, digits: number): string {
  return v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toFixed(digits);
}
function fmtMetric(v: number | null | undefined, log: boolean): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return log ? v.toExponential(3) : v.toFixed(4);
}
const barOf = (P_Pa: number): string => (P_Pa / 1e5).toFixed(0);

// ---- the drawing -------------------------------------------------------------

function LandscapeChart({ base, shifted, w, dT }: {
  base: Curve[]; shifted: Curve[]; w: LandscapeWitness; dT: number;
}): JSX.Element | null {
  if (base.length === 0) return null;
  const W = 520, H = 272, L = 64, Rr = 16, Tp = 26, B = 40;
  const allT = base.flatMap((c) => c.T);
  const allV = [...base, ...shifted].flatMap((c) => c.v)
    .filter((v) => !w.logAxis || v > 0);
  if (allT.length === 0 || allV.length === 0) return null;
  const tLo = Math.min(...allT), tHi = Math.max(...allT);
  const f = (v: number) => (w.logAxis ? Math.log10(v) : v);
  const vLo = Math.min(...allV.map(f)), vHi = Math.max(...allV.map(f));
  const vSpan = vHi - vLo || 1;
  const px = (t: number) => L + ((t - tLo) / ((tHi - tLo) || 1)) * (W - L - Rr);
  const py = (v: number) => H - B - ((f(v) - vLo) / vSpan) * (H - Tp - B);
  const path = (c: Curve) => c.T.map((t, i) =>
    `${i === 0 ? "M" : "L"}${px(t).toFixed(1)},${py(c.v[i]!).toFixed(1)}`).join(" ");
  const yTicks = w.logAxis
    ? Array.from({ length: Math.floor(vHi) - Math.ceil(vLo) + 1 },
        (_, i) => Math.pow(10, Math.ceil(vLo) + i))
    : [vLo, (vLo + vHi) / 2, vHi];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="xMidYMid meet"
      role="img" aria-label={`${w.label}: the computed equilibrium landscape`}>
      <line x1={L} y1={H - B} x2={W - Rr} y2={H - B} stroke={GRID} strokeWidth={1} />
      <line x1={L} y1={Tp} x2={L} y2={H - B} stroke={GRID} strokeWidth={1} />
      {[tLo, (tLo + tHi) / 2, tHi].map((t) => (
        <text key={t} x={px(t)} y={H - B + 14} fontSize={10} fill={INK}
          textAnchor="middle">{t.toFixed(0)}</text>
      ))}
      {yTicks.map((v) => (
        <text key={v} x={L - 6} y={py(v) + 3} fontSize={10} fill={INK}
          textAnchor="end">{w.logAxis ? v.toExponential(0) : v.toFixed(2)}</text>
      ))}
      <text x={(W + L) / 2} y={H - 4} fontSize={11} fill={INK}
        textAnchor="middle">physical temperature T [K]</text>
      <text x={8} y={Tp - 14} fontSize={10} fill={INK}>{w.metricLabel}</text>
      {base.map((c, i) => (
        <g key={`b${c.P_Pa}`}>
          <path d={path(c)} fill="none" stroke={SERIES[i % SERIES.length]}
            strokeWidth={1.6} />
          {c.T.map((t, k) => (
            <circle key={k} cx={px(t)} cy={py(c.v[k]!)} r={1.8}
              fill={SERIES[i % SERIES.length]} />
          ))}
        </g>
      ))}
      {dT > 0 && shifted.map((c, i) => (
        <path key={`s${c.P_Pa}`} d={path(c)} fill="none"
          stroke={SERIES[i % SERIES.length]} strokeWidth={1.6}
          strokeDasharray="5 3" />
      ))}
      {base.map((c, i) => (
        <text key={`l${c.P_Pa}`} x={W - Rr - 4} y={Tp + 12 + 13 * i} fontSize={10}
          fill={SERIES[i % SERIES.length]} textAnchor="end">
          {barOf(c.P_Pa)} bar{dT > 0 ? " (solid: equilibrium · dashed: T ± |ΔT|)" : ""}
        </text>
      ))}
    </svg>
  );
}

// ---- the chapter ---------------------------------------------------------------

const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;
const CELL = { padding: "2px 6px" } as const;
const MONO = { padding: "2px 6px", fontFamily: "monospace" } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Grid({ head, rows }: { head: readonly string[]; rows: readonly (readonly React.ReactNode[])[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: 12, width: "100%" }}>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} style={{ textAlign: "left", padding: "2px 6px", borderBottom: `1px solid ${GRID}` }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, k) => <td key={k} style={k === 0 ? CELL : MONO}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Box>
  );
}

const WAIT = <Text size="sm" c="dimmed">The example is evaluated once the engine's run is in hand.</Text>;
const NEEDS_APPROACH = (
  <Text size="sm" c="dimmed">The example is evaluated at an approach magnitude above zero.</Text>
);

const signed = (v: number | null | undefined, digits: number): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(digits)}`;

const mapOf = (r: RunResult | null): GibbsMapData | null => {
  const csv = r?.csvFiles?.["map.csv"];
  return csv ? parseGibbsMapCsv(csv) : null;
};
const diagOf = (r: RunResult | null, op: string) =>
  r?.operationResults?.find((o) => o.name === op && o.type === "gibbsMap")?.diagnostics;

export function EquilibriumLandscapesTool(): JSX.Element {
  const [witnessId, setWitnessId] = useState(AMMONIA.id);
  const w = LANDSCAPE_WITNESSES.find((x) => x.id === witnessId) ?? AMMONIA;
  const [dT, setDT] = useState(25);
  const isNo = w.id === THERMAL_NO.id;
  const isAmmonia = w.id === AMMONIA.id;

  //  The equilibrium run is the case AS DECLARED (temperatureApproach 0).
  const baseRun = useMethodRun(w.witness, [], JSON.stringify([w.id, "base"]), "choupoProps");
  //  The shifted run exists only when the control is above zero; a null
  //  witness makes the hook idle rather than running the same question twice.
  const shiftOv = useMemo(() => approachOverride(dT), [dT]);
  const shiftRun = useMethodRun(dT > 0 ? w.witness : null, shiftOv,
    JSON.stringify([w.id, dT]), "choupoProps");
  //  The runs of Examples 3 and 6 are of the ammonia and thermal-NO witnesses;
  //  where the selected system is one of them its own runs are used.
  const noBaseRun = useMethodRun(isNo ? null : THERMAL_NO.witness, [], JSON.stringify(["no", "base"]), "choupoProps");
  const noShiftRun = useMethodRun(!isNo && dT > 0 ? THERMAL_NO.witness : null, shiftOv,
    JSON.stringify(["no", dT]), "choupoProps");
  const ammoniaRun = useMethodRun(isAmmonia ? null : AMMONIA.witness, [], "contrast", "choupoProps");
  const srkRun = useMethodRun(SRK_CONTRAST.witness, [], "srk", "choupoSolve");
  const fixRun = useMethodRun(FIXATION_WITNESS, [], "fixation", "choupoProps");

  const baseData = useMemo(() => mapOf(baseRun.result), [baseRun.result]);
  const shiftData = useMemo(() => mapOf(shiftRun.result), [shiftRun.result]);
  const base = useMemo(() => curvesOf(baseData), [baseData]);
  const shifted = useMemo(() => curvesOf(shiftData), [shiftData]);
  const baseDiag = diagOf(baseRun.result, w.op);
  const shiftDiag = diagOf(shiftRun.result, w.op);
  const tally = tallyOf(shiftDiag);
  const word = tallyWord(tally);
  const shifts = useMemo(() => largestShift(base, shifted), [base, shifted]);
  const nUnconv = baseDiag?.["n_unconverged"];
  const ready = base.length > 0 && base[0]!.T.length > 0;
  const shiftReady = dT > 0 && shifted.length > 0;

  const noBase = useMemo(() => (isNo ? base : curvesOf(mapOf(noBaseRun.result))), [isNo, base, noBaseRun.result]);
  const noShifted = useMemo(() => (isNo ? shifted : curvesOf(mapOf(noShiftRun.result))), [isNo, shifted, noShiftRun.result]);
  const noShifts = useMemo(() => largestShift(noBase, noShifted), [noBase, noShifted]);

  const cDiag = isAmmonia ? baseDiag : diagOf(ammoniaRun.result, AMMONIA.op);
  const ySRK = srkRun.result?.kpis?.[SRK_CONTRAST.unit]?.[SRK_CONTRAST.kpi];
  const routeDiag = (op: string) =>
    fixRun.result?.operationResults?.find((o) => o.name === op && o.type === "reactionGibbs")?.diagnostics;

  const busy = baseRun.busy || shiftRun.busy;
  const err = baseRun.err ?? shiftRun.err;
  const live = (caseName: string, b: boolean, key: string): EngineRun =>
    ({ mode: "live", case: caseName, busy: b, runKey: key });
  const liveSel = live(w.witness, busy, `${w.id}:${dT}`);

  const onWitness = (id: string) => {
    if (LANDSCAPE_WITNESSES.some((x) => x.id === id)) setWitnessId(id);
  };

  const alerts = err ? (
    <Alert color="red" variant="light" title="The engine stopped the run">
      <Text size="sm">{err}</Text>
    </Alert>
  ) : null;

  // ---- the figure and its controls: first on the page -----------------------
  const controls = (
    <>
      <OriginMark of="assumption" set={["system", "approach magnitude"]} />
      <KnobSlider knob={LANDSCAPE_DT_KNOB} value={dT} onChange={setDT} showWhy />
      <PanelNote>
        Case <code>tutorials/{w.witness}</code>, run with <code>choupoProps</code>: the{" "}
        <code>gibbsMap</code> operation at every cell of its declared T × P grid, once as declared
        and, above zero, once more with |ΔT| written into its declared{" "}
        <code>temperatureApproach</code>.  Every point is a Gibbs solve; the segments join
        neighbours, and an unconverged cell is omitted from the curve.
      </PanelNote>
    </>
  );

  const readout = (
    <Box>
      <Group gap="xs" wrap="wrap" mb={8}>
        <Badge variant="light" color="blue" tt="none">{w.reaction}</Badge>
        <Badge variant="light" color="gray" tt="none">
          expected from the reaction: {w.predicted.thermicity} · {w.predicted.moles}
        </Badge>
        {typeof nUnconv === "number" && (
          <Badge variant="light" tt="none" color={nUnconv === 0 ? "green" : "yellow"}>
            {baseDiag?.["n_cells"] ?? "—"} cells · {nUnconv} unconverged
          </Badge>
        )}
      </Group>
      <Text size="sm">
        {dT === 0
          ? "|ΔT| = 0: the curves are the true equilibrium at each physical temperature and pressure, "
            + "and no direction was assigned."
          : tally === null
            ? "The shifted run is in progress."
            : (
              <>
                The engine assigned the direction at each of{" "}
                <b>{tally.exo + tally.endo + tally.undetermined}</b> solves:{" "}
                <b>{tally.exo}</b> exothermic (T + |ΔT|), <b>{tally.endo}</b>{" "}
                endothermic (T − |ΔT|), <b>{tally.undetermined}</b> undetermined
                (T + |ΔT| by announced default).
                {word === "mixed"
                  ? <> The map crosses a thermicity boundary, and the CSV carries the sign of each cell.</>
                  : word
                    ? <> The run is unanimously <b>{word}</b>
                        {word === w.predicted.thermicity
                          ? ", as expected for this feed."
                          : ", which differs from the thermicity expected for this feed."}</>
                    : null}
              </>
            )}
      </Text>
    </Box>
  );

  const figure = (
    <Stack gap="xs" data-card="equilibrium-landscapes-figure">
      <SegmentedControl fullWidth value={witnessId} onChange={onWitness}
        data={LANDSCAPE_WITNESSES.map((x) => ({ value: x.id, label: x.label }))} />
      <Text size="xs" c="dimmed">
        {w.metricLabel}, against the physical temperature, at the pressures of the case's grid.  Full
        lines: the true equilibrium; dashed lines, when |ΔT| is above zero: the model with that approach.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={8}>{controls}</Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={liveSel}
            note="every point is a Gibbs solve of the case's gibbsMap operation" />
          {busy && (
            <Group gap="sm" wrap="nowrap" align="center" mb={6}>
              <Loader size="xs" />
              <Text size="xs" c="dimmed">one Gibbs minimisation per cell</Text>
            </Group>
          )}
          <LandscapeChart base={base} shifted={shifted} w={w} dT={dT} />
          {readout}
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: the metric at three temperatures --------------------------
  const temps = ready ? (() => {
    const T = base[0]!.T;
    return [T[0]!, T[Math.floor((T.length - 1) / 2)]!, T[T.length - 1]!];
  })() : [];
  const ex1 = (
    <Example n={1} title="Equilibrium metric of the selected system at three temperatures">
      <OriginMark of="engine" run={liveSel} />
      {ready ? (
        <>
          <Text size="xs" c="dimmed">{w.reaction}; metric: {w.metricLabel}.</Text>
          <Grid head={["P [bar]", ...temps.map((t) => `T = ${t.toFixed(0)} K`)]}
            rows={base.map((c) => [barOf(c.P_Pa),
              ...temps.map((t) => fmtMetric(valueAt(c, t), w.logAxis))])} />
          <Text size="xs" c="dimmed">
            {baseDiag?.["n_cells"] ?? "—"} Gibbs solves, {nUnconv ?? "—"} unconverged; the lowest, the middle
            and the highest temperature of the case's grid are listed.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  // ---- Example 2: change with temperature and with pressure -----------------
  const spread = ready ? largestPressureSpread(base) : null;
  const ex2 = (
    <Example n={2} title="Change of the metric with temperature and with pressure">
      <OriginMark of={["engine", "page"]} run={liveSel}
        arithmetic="change with T = metric at the highest T minus metric at the lowest T of a curve; spread = largest, over the grid temperatures, of the highest minus the lowest metric among the pressure curves" />
      {ready ? (
        <>
          <Grid head={["P [bar]", "metric at lowest T", "metric at highest T", "change with T"]}
            rows={base.map((c) => {
              const lo = c.v[0], hi = c.v[c.v.length - 1];
              return [barOf(c.P_Pa), fmtMetric(lo, w.logAxis), fmtMetric(hi, w.logAxis),
                w.logAxis ? (hi !== undefined && lo !== undefined && lo > 0 ? `× ${(hi / lo).toExponential(2)}` : "—")
                  : signed(hi !== undefined && lo !== undefined ? hi - lo : null, 4)];
            })} />
          <Text size="sm">
            Largest spread among the pressure curves at one temperature:{" "}
            {spread ? `${fmtMetric(spread.spread, w.logAxis)} at T = ${spread.T.toFixed(0)} K` : "—"}.
            {" "}Expected from the reaction: {w.predicted.thermicity}, {w.predicted.moles}.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  // ---- Example 3: ammonia at ambient, converter temperature, converter pressure
  const yAmb = cDiag?.[CONTRAST_ANCHORS.ambient.key];
  const yHot = cDiag?.[CONTRAST_ANCHORS.hotAmbientP.key];
  const yConv = cDiag?.[CONTRAST_ANCHORS.converter.key];
  const ySrk = typeof ySRK === "number" ? ySRK : null;
  const ex3 = (
    <Example n={3} title="Ammonia at ambient conditions and at converter conditions">
      <OriginMark of={["engine", "page"]} run={live(AMMONIA.witness, ammoniaRun.busy || srkRun.busy, "contrast")}
        arithmetic="factor = y at 700 K and 200 bar divided by y at 700 K and 1 bar; correction = (y SRK − y ideal gas) / y ideal gas" />
      {typeof yAmb === "number" && typeof yConv === "number" ? (
        <>
          <Group gap="xs" wrap="wrap">
            <Badge variant="light" color="green" size="lg" tt="none">
              {CONTRAST_ANCHORS.ambient.label} · y_NH3 = {fmt(yAmb, 4)}
            </Badge>
            <Badge variant="light" color="orange" size="lg" tt="none">
              {CONTRAST_ANCHORS.hotAmbientP.label} · y_NH3 = {fmt(yHot, 4)}
            </Badge>
            <Badge variant="light" color="blue" size="lg" tt="none">
              {CONTRAST_ANCHORS.converter.label}, ideal gas · y_NH3 = {fmt(yConv, 4)}
            </Badge>
            <Badge variant="light" color="grape" size="lg" tt="none">
              {CONTRAST_ANCHORS.converter.label}, SRK (gibbs10) · y_NH3 = {fmt(ySrk, 4)}
            </Badge>
          </Group>
          <Text size="sm">
            At 700 K the pressure raises the equilibrium mole fraction by the factor{" "}
            {typeof yHot === "number" && yHot > 0 ? (yConv / yHot).toFixed(1) : "—"}.
            {ySrk !== null && yConv > 0
              ? <> The equation of state changes the ideal-gas value at 200 bar by {signed(100 * (ySrk - yConv) / yConv, 1)} %.</>
              : null}
          </Text>
          <Text size="xs" c="dimmed">
            The first three are anchor KPIs of <code>tutorials/{AMMONIA.witness}</code> (the map kernel,
            ideal gas, stoichiometric N₂ + 3 H₂); the fourth is the <code>y_NH3</code> KPI of{" "}
            <code>tutorials/{SRK_CONTRAST.witness}</code>, the Gibbs reactor on the same feed under SRK.  At
            ambient conditions the synthesis is favoured by equilibrium, and no rate law of the corpus
            reaches that pressure.  At converter temperature and ambient pressure the equilibrium has been
            lowered by temperature; the route table of the last section prices the same loss as a change of
            sign of ΔG° between 298.15 K and 700 K.
          </Text>
        </>
      ) : WAIT}
      {(ammoniaRun.err || srkRun.err) && (
        <Alert color="red" variant="light" title="A run did not finish">
          <Text size="sm">{ammoniaRun.err ?? srkRun.err}</Text>
        </Alert>
      )}
    </Example>
  );

  // ---- Example 4: the direction the engine assigned, and where it moved most -
  const ex4 = (
    <Example n={4} title="Direction assigned by the engine and the cell displaced most">
      <OriginMark of={["engine", "assumption"]} run={liveSel} set={["system", "approach magnitude"]} />
      {dT === 0 ? NEEDS_APPROACH : tally === null || !shiftReady ? WAIT : (
        <>
          <Text size="sm">
            |ΔT| = {dT} K.  Of <b>{tally.exo + tally.endo + tally.undetermined}</b> solves,{" "}
            <b>{tally.exo}</b> were taken exothermic, <b>{tally.endo}</b> endothermic and{" "}
            <b>{tally.undetermined}</b> undetermined.
          </Text>
          <Grid head={["P [bar]", "T of largest displacement [K]", "reported − equilibrium", "reading"]}
            rows={shifts.map((s) => [barOf(s.P_Pa), s.T.toFixed(0), signed(s.delta, w.logAxis ? 6 : 4),
              (w.moreIsMoreConverted ? s.delta < 0 : s.delta > 0) ? "short of equilibrium" : "beyond equilibrium at T"])} />
        </>
      )}
    </Example>
  );

  // ---- Example 5: displacement against slope times magnitude ----------------
  const ex5 = (
    <Example n={5} title="Displacement of the metric and the slope times the approach">
      <OriginMark of={["engine", "page"]} run={liveSel} set={["system", "approach magnitude"]}
        arithmetic="slope = central difference of the equilibrium curve over the neighbouring grid temperatures; estimate = signed approach × slope" />
      {dT === 0 ? NEEDS_APPROACH : !shiftReady ? WAIT : (
        <>
          <Grid head={["P [bar]", "T [K]", "signed approach [K]", "slope [1/K]", "estimate", "engine difference"]}
            rows={shifts.map((s) => {
              const c = base.find((x) => x.P_Pa === s.P_Pa);
              const sl = c ? slopeAt(c, s.T) : null;
              const sg = signedAt(shiftData, s.T, s.P_Pa);
              return [barOf(s.P_Pa), s.T.toFixed(0), signed(sg, 1),
                sl === null ? "—" : sl.toExponential(3),
                sg === null || sl === null ? "—" : signed(sg * sl, w.logAxis ? 6 : 4),
                signed(s.delta, w.logAxis ? 6 : 4)];
            })} />
          <Text size="xs" c="dimmed">
            The estimate is first order in |ΔT|; the engine difference is the exact one.  The two agree
            where the curve is nearly straight over the displacement and differ where it bends.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 6: thermal NO under the global direction ---------------------
  const noReady = noBase.length > 0 && noShifted.length > 0 && dT > 0;
  const nAbove = noShifts.filter((s) => s.delta > 0).length;
  const ex6 = (
    <Example n={6} title="Thermal NO under the direction of the overall transformation">
      <OriginMark of={["engine", "page"]} run={live(THERMAL_NO.witness, noBaseRun.busy || noShiftRun.busy || (isNo && busy), `no:${dT}`)}
        set={["approach magnitude"]}
        arithmetic="reported NO = equilibrium NO at T + the engine difference of the two runs at that cell" />
      {dT === 0 ? NEEDS_APPROACH : !noReady ? WAIT : (
        <>
          <Grid head={["P [bar]", "T of largest displacement [K]", "equilibrium y_NO", "reported y_NO", "reported − equilibrium"]}
            rows={noShifts.map((s) => {
              const c = noBase.find((x) => x.P_Pa === s.P_Pa);
              const eq = c ? valueAt(c, s.T) : null;
              return [barOf(s.P_Pa), s.T.toFixed(0), fmtMetric(eq, true),
                eq === null ? "—" : fmtMetric(eq + s.delta, true), signed(s.delta, 6)];
            })} />
          <Text size="sm">
            |ΔT| = {dT} K.  At {nAbove} of {noShifts.length} pressures the reported NO exceeds the equilibrium
            value at the physical temperature.  The engine took the direction of the overall combustion,
            exothermic, at every cell; NO formation is endothermic, so that T + |ΔT| lies higher on a rising
            curve.  The engine announces this on every run (GibbsReactor.cpp).
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 7: the route table -------------------------------------------
  const ex7 = (
    <Example n={7} title="Standard Gibbs energy and equilibrium constant of three routes">
      <OriginMark of="engine" run={live(FIXATION_WITNESS, fixRun.busy, "fixation")} />
      {fixRun.busy && (
        <Group gap="sm" wrap="nowrap" align="center">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">the reactionGibbs run is in progress</Text>
        </Group>
      )}
      <Grid head={["route (as written)", "electron donor", "T [K]", "ΔH° [kJ/mol]", "ΔS° [J/(mol·K)]", "ΔG° [kJ/mol]", "ln K", "verdict"]}
        rows={ROUTE_ROWS.map((r) => {
          const d = routeDiag(r.op);
          const dG = d?.[routeKey(r, "dG_kJ_mol")];
          return [r.label, r.donor, r.T_K === 298 ? "298.15" : r.T_K === 310 ? "310.15" : String(r.T_K),
            fmt(d?.[routeKey(r, "dH_kJ_mol")], 1), fmt(d?.[routeKey(r, "dS_J_molK")], 1), fmt(dG, 1),
            fmt(d?.[routeKey(r, "lnK")], 1), typeof dG !== "number" ? "—" : dG < 0 ? "exergonic" : "endergonic"];
        })} />
      <Text size="xs" c="dimmed">
        Diagnostics of <code>tutorials/{FIXATION_WITNESS}</code>: every species on its declared standard
        state (the sugar on its solid rung, water as a pure liquid by the vaporisation crossing, the gases
        on theirs), the datum the elements at 298.15 K.  The sugar route is asked at the datum temperature
        only, because the Cp of glucose.dat is an aqueous one standing in for a crystal's, and liquid water
        is not asked at 700 K.  Exergonic means that the equilibrium permits the route; the table states
        no rate.
      </Text>
      {fixRun.err && (
        <Alert color="red" variant="light" title="The reactionGibbs run did not finish">
          <Text size="sm">{fixRun.err}</Text>
        </Alert>
      )}
    </Example>
  );

  const pathways = (
    <Text size="sm">
      The level above the species list, in which the reactions a catalyst runs are declared, the
      kinetically frozen ones are left off the list and each declared reaction has its own approach,
      is treated in the chapter{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("declared-pathways")}>
        Declared pathways
      </Anchor>.
    </Text>
  );

  // ---- the chapter: one section per quantity, titled by it ------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: LANDSCAPE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "gibbs-minimisation", title: LANDSCAPE_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(ex1)] },
    section("temperature-pressure", 2, bench(ex2), bench(ex3)),
    section("approach", 3, bench(ex4), bench(pathways)),
    section("local-slope", 4, bench(ex5)),
    section("global-direction", 5, bench(ex6)),
    section("routes", 6, bench(ex7)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Equilibrium composition maps and the temperature approach",
    question: LANDSCAPE_OPENING,
    steps: LANDSCAPE_STEPS, quiz: LANDSCAPE_QUIZ, limits: LANDSCAPE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="equilibrium-landscapes" doc={doc} alerts={alerts} />;
}

export default EquilibriumLandscapesTool;

export { LANDSCAPE_LIMITS, LANDSCAPE_OPENING, LANDSCAPE_QUIZ, LANDSCAPE_STEPS };
