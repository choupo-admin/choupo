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
  EpsilonNtuTool — the ε-NTU effectiveness chart over a SOLVED exchanger.

  SELF-FEEDING (the Methods-workspace contract, src/case/methodRun.ts): the
  tool's DEFAULT source is a CLASSROOM run — it clones its witness tutorial
  (tutorials/steady/heat/heatExchanger01_water_water), writes the student's
  knobs (A, U, each stream's flow and inlet T) into the witness's own dicts
  as textual scalar overrides, and solves it with the WASM choupoSolve in
  the browser.  Zero physics in TypeScript survives intact: the knobs edit
  DECLARED dict scalars and the ENGINE computes ε, NTU, C_r and the rest.
  The app's own flowsheet run stays available as the "Current run" source
  whenever it carries a servable exchanger KPI row.

  The one authorization this tool carries (an exception to the zero-physics-
  in-TS rule, granted because the ENGINE computes its own ε and the case's
  point is the judge): the ε(NTU, C_r) textbook closed forms drawn here are
  METHOD GEOMETRY the tool may own.  Agreement with the engine's KPI is
  VERIFICATION; disagreement means the tool picked the wrong configuration —
  never that the point moves.  The three closed forms are transcribed from
  the engine's own implementation
  (src/unitOperations/heatTransfer/HeatExchanger.cpp):

      counter-current      ε = (1−e)/(1−C_r·e),   e = exp(−NTU(1−C_r));
                           C_r→1 limit  ε = NTU/(1+NTU)
      co-current           ε = (1−exp(−NTU(1+C_r)))/(1+C_r)
      1 shell / 2N passes  ε = 2/{(1+C_r) + √(1+C_r²)(1+E)/(1−E)},
                           E = exp(−NTU·√(1+C_r²))

  Feeds: the exchanger's KPI row ("NTU", "effectiveness", "C_r", plus
  "LMTD", "Q_kW" for the side pane) and, when the run carries it, the
  21-point area profile (xAxis "position", T_hot/T_cold columns).

  Charts are parametric inline SVG (the HeatExchangerDatasheet precedent),
  NOT the plotly kit — plotly cannot load in the node test environment, and
  the closed forms + matcher here must stay importable by the tests.

  THE PAGE is a handbook chapter with a live engine (C535,
  docs/design/c535-handbook-chapter.md): the opening paragraph, then the chart
  with its controls, drawn by the engine at once, then one section per
  quantity or method (heat capacity rates, maximum duty and effectiveness,
  NTU, the effectiveness relations, the outlet temperatures, the log-mean
  difference, its correction factor, area against effectiveness, the
  temperature profile), each with a worked example computed from the run on
  screen; problems and limits last.  The prose is DATA (epsilonNtuLesson.ts)
  so the arithmetic it claims can be recomputed against `epsilonNtu` in the
  tests.  Nothing waits for an answer.

  The examples' arithmetic is closed form on the engine's KPIs (a product, a
  ratio, a logarithm of four temperatures) and on the authorized closed forms
  above; `ntuCounter` is the inverse of the counter-current form and
  `oneTwoFactor` the LMTD correction factor that follows from it.  Each
  example carries the origin of its numbers: the engine's run, and the page's
  arithmetic written out.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { useNarrowViewport } from "./methodsChrome.js";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Select, Stack, Table, Text,
  Title, Tooltip,
} from "@mantine/core";

import type { RunResult, UnitProfile } from "../../adapters/SolverAdapter.js";
import { ENTU_LIMITS, ENTU_OPENING, ENTU_QUIZ, ENTU_STEPS } from "./epsilonNtuLesson.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import type { ScalarOverride } from "../../case/methodRun.js";
import { useMethodRun } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import { OriginMark, type EngineRun } from "./origin.js";

// ---- The closed forms (the authorized method geometry) ----------------------

export type ExchangerConfigId = "counter" | "co" | "shell2pass";

export interface ExchangerConfig {
  id: ExchangerConfigId;
  label: string;
  /** Colour + dash mirror the plotting kit's series palette (readable on
   *  both colour schemes) without importing the plotly module. */
  color: string;
  dash: string;
}

export const EXCHANGER_CONFIGS: ExchangerConfig[] = [
  { id: "counter", label: "counter-current", color: "#26c6da", dash: "" },
  { id: "co", label: "co-current", color: "#ffb74d", dash: "6 4" },
  { id: "shell2pass", label: "1 shell / 2 tube passes", color: "#ce93d8", dash: "2 3" },
];

/** The engine's own C_r→1 switch (HeatExchanger.cpp: |1−C_r| < 1e-9). */
const CR_UNITY_TOL = 1.0e-9;

/** ε(NTU, C_r) for one configuration — the PUBLIC eval the tests pin.
 *  Formulas transcribed from the engine (see the header); the NTU = 0 end
 *  evaluates to ε = 0 on every branch without special-casing (the shell
 *  form's (1+E)/(1−E) → ∞ divides out to 0 in IEEE arithmetic). */
export function epsilonNtu(config: ExchangerConfigId, NTU: number, Cr: number): number {
  if (config === "counter") {
    if (Math.abs(1.0 - Cr) < CR_UNITY_TOL) return NTU / (1.0 + NTU);
    const e = Math.exp(-NTU * (1.0 - Cr));
    return (1.0 - e) / (1.0 - Cr * e);
  }
  if (config === "co")
    return (1.0 - Math.exp(-NTU * (1.0 + Cr))) / (1.0 + Cr);
  // 1 shell pass, 2N tube passes (the U-tube / multi-pass TEMA E-shell).
  const root = Math.sqrt(1.0 + Cr * Cr);
  const E = Math.exp(-NTU * root);
  return 2.0 / ((1.0 + Cr) + (root * (1.0 + E)) / (1.0 - E));
}

/** The inverse of the counter-current form: the NTU a counter-current
 *  exchanger needs for the effectiveness `eps` at the ratio `Cr`
 *  (NTU = ln[(1 − ε·C_r)/(1 − ε)]/(1 − C_r); ε/(1 − ε) at C_r = 1).
 *  Infinite at ε ≥ 1, which no finite area reaches. */
export function ntuCounter(eps: number, Cr: number): number {
  if (!(eps < 1)) return Infinity;
  if (Math.abs(1.0 - Cr) < CR_UNITY_TOL) return eps / (1.0 - eps);
  return Math.log((1.0 - eps * Cr) / (1.0 - eps)) / (1.0 - Cr);
}

/** The LMTD correction factor of a 1-shell / 2N-tube-pass exchanger at
 *  (NTU, C_r), for constant heat capacity rates: the counter-current NTU that
 *  gives the 1-2 effectiveness, divided by the NTU of the 1-2 exchanger.
 *  tests/physicsEpsilonNtu.test.ts holds it to the closed form F(R, S) the
 *  engine's sizing pass evaluates (shellTubeDesign::oneTwoCorrection). */
export function oneTwoFactor(NTU: number, Cr: number): number {
  return ntuCounter(epsilonNtu("shell2pass", NTU, Cr), Cr) / NTU;
}

/** The effectiveness an arrangement tends to as the area increases without bound. */
export function limitingEffectiveness(config: ExchangerConfigId, Cr: number): number {
  if (config === "counter") return 1.0;
  if (config === "co") return 1.0 / (1.0 + Cr);
  return 2.0 / (1.0 + Cr + Math.sqrt(1.0 + Cr * Cr));
}

/** The log-mean of two end differences, as the engine forms it
 *  (HeatExchanger.cpp): the common value when they are equal within 1e-9 K,
 *  0 when either is not positive. */
export function logMean(dT1: number, dT2: number): number {
  if (Math.abs(dT1 - dT2) < 1.0e-9) return dT1;
  if (dT1 > 0.0 && dT2 > 0.0) return (dT1 - dT2) / Math.log(dT1 / dT2);
  return 0.0;
}

// ---- Activation + the configuration matcher ---------------------------------

/** The KPI triple that activates the tool (HeatExchanger.cpp writes all
 *  three on every solved exchanger). */
const REQUIRED_KPIS = ["NTU", "effectiveness", "C_r"] as const;

/** Activation predicate: a unit's KPI row feeds the tool only when the whole
 *  triple is present AND finite — a partial row stays an honest empty state. */
export function hasEpsilonNtuKpis(kpis: { [k: string]: number } | undefined): boolean {
  return !!kpis && REQUIRED_KPIS.every((k) => Number.isFinite(kpis[k]));
}

/** |Δε| below this is float-precision agreement — the tool reproduced the
 *  engine's number, so the configuration is CONFIRMED. */
export const MATCH_TOL = 1.0e-9;

export interface ConfigCheck {
  id: ExchangerConfigId;
  label: string;
  /** The tool's closed-form ε at the case's exact (NTU, C_r). */
  eps: number;
  /** Signed deviation from the engine's ε (tool − engine). */
  dEps: number;
  matches: boolean;
}

export interface ConfigMatch {
  checks: ConfigCheck[];
  /** Every configuration that agrees to float precision.  More than one is
   *  legitimate where the forms coincide (C_r = 0, or NTU → 0). */
  confirmed: ExchangerConfigId[];
}

/** Cross-check the engine's (NTU, effectiveness, C_r) point against all
 *  three closed forms.  Agreement is verification; when NOTHING matches the
 *  deviations are a FINDING about the tool's geometry — the point never
 *  moves.  Returns null when the KPI row cannot feed the tool. */
export function matchConfiguration(kpis: { [k: string]: number } | undefined): ConfigMatch | null {
  if (!hasEpsilonNtuKpis(kpis) || !kpis) return null;
  const NTU = kpis["NTU"]!, epsEngine = kpis["effectiveness"]!, Cr = kpis["C_r"]!;
  const checks = EXCHANGER_CONFIGS.map((c) => {
    const eps = epsilonNtu(c.id, NTU, Cr);
    const dEps = eps - epsEngine;
    return { id: c.id, label: c.label, eps, dEps, matches: Math.abs(dEps) < MATCH_TOL };
  });
  return { checks, confirmed: checks.filter((c) => c.matches).map((c) => c.id) };
}

// ---- The classroom witness + its knob map -----------------------------------

/** The tool's own sealed tutorial, run in-browser with the student's knobs.
 *  The identifier carries the sub-class folder (the 2026-06-03 tutorial
 *  reorganisation): <category>/<subclass>/<case>. */
export const ENTU_WITNESS = "steady/heat/heatExchanger01_water_water";

/** The knob values, in the UNITS THE WITNESS DICTS DECLARE — the override is
 *  textual and keeps each scalar's unit word (m2, W/m2/K, kmol/h, K), so a
 *  knob's number IS the number written before that unit. */
export interface EntuKnobs {
  /** Exchanger area, m² (flowsheetDict `area`). */
  area_m2: number;
  /** Overall coefficient, W/m²/K (flowsheetDict `U`). */
  U_W_m2K: number;
  /** Hot stream molar flow, kmol/h (0/hot `water`). */
  hotFlow_kmolh: number;
  /** Hot inlet temperature, K (0/hot `T`). */
  hotT_K: number;
  /** Cold stream molar flow, kmol/h (0/cold `water`). */
  coldFlow_kmolh: number;
  /** Cold inlet temperature, K (0/cold `T`). */
  coldT_K: number;
}

/** The witness's authored values (flowsheetDict + 0/ as shipped). */
export const ENTU_DEFAULT_KNOBS: EntuKnobs = {
  area_m2: 10, U_W_m2K: 500,
  hotFlow_kmolh: 100, hotT_K: 360,
  coldFlow_kmolh: 120, coldT_K: 300,
};

/** Knob → dict-scalar map.  Each key is UNIQUE in its file (T lives once per
 *  stream because every stream has its OWN 0/ file; `water` is the single
 *  component of each stream's componentMolarFlows) — verified against the
 *  real bundled raw text by tests/epsilonNtuTool.test.ts, and enforced at
 *  run time by applyScalarOverride, which throws on 0 or >1 matches. */
export function entuOverrides(k: EntuKnobs): ScalarOverride[] {
  return [
    { file: "system/flowsheetDict", key: "area", value: k.area_m2 },
    { file: "system/flowsheetDict", key: "U", value: k.U_W_m2K },
    { file: "0/hot", key: "water", value: k.hotFlow_kmolh },
    { file: "0/hot", key: "T", value: k.hotT_K },
    { file: "0/cold", key: "water", value: k.coldFlow_kmolh },
    { file: "0/cold", key: "T", value: k.coldT_K },
  ];
}

/** Slider affordances only (labels + ranges) — the ENGINE judges the values;
 *  an infeasible pick surfaces as the engine's own error, verbatim. */
const KNOB_SPECS: {
  id: keyof EntuKnobs; label: string; unit: string;
  min: number; max: number; step: number;
}[] = [
  { id: "area_m2", label: "area A", unit: "m²", min: 1, max: 40, step: 0.5 },
  { id: "U_W_m2K", label: "U", unit: "W/m²/K", min: 100, max: 2000, step: 25 },
  { id: "hotFlow_kmolh", label: "hot flow", unit: "kmol/h", min: 10, max: 300, step: 5 },
  { id: "hotT_K", label: "hot inlet T", unit: "K", min: 310, max: 390, step: 1 },
  { id: "coldFlow_kmolh", label: "cold flow", unit: "kmol/h", min: 10, max: 300, step: 5 },
  { id: "coldT_K", label: "cold inlet T", unit: "K", min: 275, max: 350, step: 1 },
];

// The knob panel's fold and width are the PANEL's (ui/methods/knobPanel.tsx),
// under the ONE key the preference registry owns.  This file's own key and its
// try/catch pair are gone with the horizontal knob strip they served.

// ---- Chart geometry (SVG helpers) -------------------------------------------

const NTU_MAX = 6;
const CR_FAMILY = [0, 0.25, 0.5, 0.75, 1];
const N_PTS = 121;

// Family-plot frame (viewBox units).
const FW = 640, FH = 420;
const FX0 = 54, FX1 = 616, FY0 = 14, FY1 = 378;

const ntuToX = (ntu: number) => FX0 + ((FX1 - FX0) * ntu) / NTU_MAX;
const epsToY = (eps: number) => FY1 - (FY1 - FY0) * Math.min(1, Math.max(0, eps));
/** Baseline of the C_r label at the right end of a counter-current curve: at the
 *  curve, pushed down where the curves of small C_r meet near the top. */
const crLabelY = (cr: number): number => {
  let y = -Infinity;
  for (const c of CR_FAMILY) {
    y = Math.max(y + 9, epsToY(epsilonNtu("counter", NTU_MAX, c)) + 3);
    if (c === cr) break;
  }
  return y;
};

/** One ε(NTU) polyline at fixed (config, C_r), NTU ∈ [0, NTU_MAX]. */
function familyPath(config: ExchangerConfigId, Cr: number): string {
  const pts: string[] = [];
  for (let i = 0; i < N_PTS; i++) {
    const ntu = (i * NTU_MAX) / (N_PTS - 1);
    const eps = epsilonNtu(config, ntu, Cr);
    pts.push(`${ntuToX(ntu).toFixed(2)},${epsToY(eps).toFixed(2)}`);
  }
  return pts.join(" ");
}

// The families are pure geometry with no inputs — 3 configurations × 5
// capacity ratios, computed once at module load, never per render.
const FAMILIES = EXCHANGER_CONFIGS.map((c) => ({
  config: c,
  lines: CR_FAMILY.map((Cr) => ({ Cr, path: familyPath(c.id, Cr) })),
}));

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const POINT = "#ff8a65";   // the kit's warm2 — the engine's answer
const HOT = "#ff8a65", COLD = "#80deea";   // profile pane traces

const fmt = (v: number | undefined, d = 4) =>
  v !== undefined && Number.isFinite(v) ? v.toPrecision(d) : "—";

const HAIRLINE =
  "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-4))";

// ---- The area-profile lookup ------------------------------------------------

/** The exchanger's 21-point area profile, when the run carries it: the unit's
 *  own row with xAxis "position" and both temperature columns. */
function findAreaProfile(profiles: UnitProfile[] | undefined, unit: string | undefined):
  UnitProfile | undefined {
  if (!profiles || !unit) return undefined;
  return profiles.find((p) => p.unit === unit && p.xAxis === "position"
    && !!p.columns["T_hot"] && !!p.columns["T_cold"]);
}

// ---- Worked examples ---------------------------------------------------------

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** Fixed decimals, or a dash while the run is not there. */
const fx = (v: number | null | undefined, d: number): string =>
  v !== undefined && v !== null && Number.isFinite(v) ? v.toFixed(d) : "—";

const MONO = { size: "xs", ff: "monospace" } as const;

// ---- The workspace tool -----------------------------------------------------

type Source = "classroom" | "run";

export function EpsilonNtuTool(): JSX.Element {
  const appResult = useStore((s) => s.runResult);

  // Does the APP's run carry a servable exchanger row?  Only then does the
  // source toggle appear — the classroom witness never depends on it.
  const appServable = useMemo(() => {
    const k = appResult?.kpis ?? {};
    return Object.keys(k).some((u) => hasEpsilonNtuKpis(k[u]));
  }, [appResult]);

  const [source, setSource] = useState<Source>("classroom");

  /*  ONE COLUMN ON A PHONE (2026-10-10), from `useNarrowViewport`, the ONE
   *  posture home.  The knob rail kept its 200 px floor at 390 px and left
   *  the chart column about 144 px, so the exchanger picker (180 px) ran
   *  past the screen's right edge once the classroom run had produced a
   *  point -- bin/checkGui's past-the-right-edge arm found it the day it was
   *  armed (a 390 px walk measured before the run settled had not seen it).
   *  `minmax(0, 1fr)`, not `1fr`, so no child's min-content can widen the
   *  column past the screen; on the desk both spellings lay out the same.  */
  const narrow = useNarrowViewport();
  const rail = narrow
    ? "minmax(0, 1fr)" : "minmax(200px, 240px) minmax(0, 1fr)";

  // ---- The classroom knobs + the self-feeding engine run -------------------
  const [knobs, setKnobs] = useState<EntuKnobs>(ENTU_DEFAULT_KNOBS);
  const overridesKey = JSON.stringify(knobs);
  const overrides = useMemo(() => entuOverrides(knobs), [knobs]);
  const { result: classroomResult, err, busy } = useMethodRun(
    source === "classroom" ? ENTU_WITNESS : null,
    overrides, overridesKey, "choupoSolve");

  const result: RunResult | null =
    source === "classroom" ? classroomResult : appResult;
  const kpisByUnit = result?.kpis ?? {};

  // Every unit whose KPI row carries the full (NTU, effectiveness, C_r)
  // triple — the exchangers of the solved case.
  const units = useMemo(
    () => Object.keys(kpisByUnit).filter((u) => hasEpsilonNtuKpis(kpisByUnit[u])).sort(),
    [kpisByUnit]);
  const [picked, setPicked] = useState<string | null>(null);
  const unit = picked && units.includes(picked) ? picked : units[0];
  const kpis = unit ? kpisByUnit[unit] : undefined;

  const match = useMemo(() => matchConfiguration(kpis), [kpis]);
  const profile = useMemo(
    () => findAreaProfile(result?.profiles, unit), [result, unit]);

  /* The controls: the source, the exchanger knobs, the provenance.  They sit
     in the left column of the grid beside the chart, so the reader can turn a
     knob without leaving the paragraph that explains what it moves. */
  const controls = (
    <>
      {(appServable || source === "run") && (
        <SegmentedControl size="xs" value={source} fullWidth
          onChange={(v) => setSource(v === "run" ? "run" : "classroom")}
          data={[
            { label: "Chapter case", value: "classroom" },
            { label: "Current run", value: "run" },
          ]} />
      )}
      {source === "classroom" && (
        <>
          <OriginMark of="assumption" set={["area, U, and the flow and inlet temperature of each stream"]} />
          {KNOB_SPECS.map((spec) => (
            <KnobSlider key={spec.id} knob={spec} value={knobs[spec.id]}
              onChange={(v) => setKnobs((k) => ({ ...k, [spec.id]: v }))} />
          ))}
          <PanelNote>
            Case tutorials/steady/heat/heatExchanger01_water_water: liquid water on both
            sides, counter-current, solved by the engine in this browser with these values.
          </PanelNote>
        </>
      )}
    </>
  );

  /* The engine's error, VERBATIM — never paraphrased. */
  const alerts = source === "classroom" && err ? (
    <Alert color="red" variant="light" py={6}
      title="The engine refused this run">
      <Text size="xs" style={{ whiteSpace: "pre-wrap",
        fontFamily: "var(--mantine-font-family-monospace)" }}>
        {err}
      </Text>
    </Alert>
  ) : null;

  const benchCard = (
    <Box style={{ display: "grid", gap: 14,
      gridTemplateColumns: rail }}>
      <Stack gap={8}>{controls}</Stack>
      <Box style={{ minWidth: 0 }}>
        {(!unit || !kpis || !match) ? (
          // ---- No servable point in the active source. -----------------
          <Box style={{ display: "flex", alignItems: "center",
            justifyContent: "center", padding: 24, minHeight: 200 }}>
            {source === "run" ? (
              <Text size="sm" c="dimmed" ta="center" maw={460}>
                No exchanger point in this run.  The chart needs a solved
                unit whose KPI row carries all of{" "}
                <b>NTU</b>, <b>effectiveness</b> and <b>C_r</b>: a case
                with a heat-exchanger unit, run in the workbench.
              </Text>
            ) : busy ? (
              <Group gap="xs" wrap="nowrap">
                <Loader size="sm" />
                <Text size="sm" c="dimmed">
                  Solving {ENTU_WITNESS} (choupoSolve, in the browser)…
                </Text>
              </Group>
            ) : (
              <Text size="sm" c="dimmed" ta="center" maw={460}>
                {err
                  ? "The run of the chapter case did not produce an exchanger point; the engine's message above gives the reason."
                  : "Waiting for the run of the chapter case…"}
              </Text>
            )}
          </Box>
        ) : (
          <SolvedView units={units} unit={unit} onPick={setPicked}
            kpis={kpis} match={match} profile={profile}
            busy={source === "classroom" && busy} />
        )}
      </Box>
    </Box>
  );

  // ---- The run behind every example -------------------------------------------
  const run: EngineRun = {
    mode: "live", case: source === "classroom" ? ENTU_WITNESS : "the run open in the workbench",
    busy: source === "classroom" && busy, responds: ["the controls of the chart"],
    runKey: source === "classroom" ? overridesKey : `run:${unit ?? ""}`,
  };
  const k = kpis ?? {};
  const NTU = k["NTU"], eps = k["effectiveness"], Cr = k["C_r"];
  const Ch = k["C_hot"], Cc = k["C_cold"], UA = k["UA"], Q = k["Q"], LMTD = k["LMTD"];
  const Thi = k["T_hot_in"], Tho = k["T_hot_out"], Tci = k["T_cold_in"], Tco = k["T_cold_out"];
  const have = (...v: (number | undefined)[]): boolean => v.every((x) => x !== undefined && Number.isFinite(x));
  const Cmin = have(Ch, Cc) ? Math.min(Ch!, Cc!) : undefined;
  const Cmax = have(Ch, Cc) ? Math.max(Ch!, Cc!) : undefined;
  const Qmax = have(Cmin, Thi, Tci) ? Cmin! * (Thi! - Tci!) : undefined;
  //  The arrangement the engine's point confirms; counter-current when the forms coincide.
  const confirmed: ExchangerConfigId = match?.confirmed.includes("counter") ? "counter"
    : match?.confirmed[0] ?? "counter";
  const confirmedLabel = EXCHANGER_CONFIGS.find((c) => c.id === confirmed)!.label;
  const pending = (
    <Text size="sm" c="dimmed" data-example-pending="">
      The numbers of this example are read from the engine&apos;s run and appear when it has finished.
    </Text>
  );
  const marks = (arithmetic: string) => (
    <>
      <OriginMark of={["engine", "assumption"]} run={run} set={["the controls of the chart"]} />
      <OriginMark of="page" arithmetic={arithmetic} />
    </>
  );

  // ---- Example 1: the two heat capacity rates ----------------------------------
  const nHot = knobs.hotFlow_kmolh / 3.6, nCold = knobs.coldFlow_kmolh / 3.6;   // mol/s
  const exampleRates = (
    <Example n={1} title="Heat capacity rates of the two streams">
      {marks("c_p = C/ṅ with ṅ = (flow in kmol/h)/3.6 mol/s;  C_min/C_max is a division")}
      {!have(Ch, Cc, Cr) ? pending : (
        <>
          <Text size="sm">
            The engine reports C_hot = {fx(Ch, 1)} W/K and C_cold = {fx(Cc, 1)} W/K.
            {source === "classroom" && (
              <> The hot stream is {fx(knobs.hotFlow_kmolh, 0)} kmol/h = {fx(nHot, 3)} mol/s and the cold
                stream {fx(knobs.coldFlow_kmolh, 0)} kmol/h = {fx(nCold, 3)} mol/s, so the molar heat capacities
                the engine used are {fx(Ch! / nHot, 2)} and {fx(Cc! / nCold, 2)} J/(mol·K), each at the mean
                temperature of its stream.</>
            )}
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            C_min = {fx(Cmin, 1)} W/K ({Ch! <= Cc! ? "hot" : "cold"} stream);  C_max = {fx(Cmax, 1)} W/K;
            {" "}C_min/C_max = {fx(Cmin! / Cmax!, 4)};  engine C_r = {fx(Cr, 4)}.
          </Text>
          <Text size="sm">
            The {Ch! <= Cc! ? "hot" : "cold"} stream has the smaller rate: it undergoes the larger temperature
            change and limits the duty.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: maximum duty and effectiveness -------------------------------
  const exampleQmax = (
    <Example n={2} title="Maximum duty and effectiveness">
      {marks("Q_max = C_min·(T_h,in − T_c,in);  ε = Q/Q_max")}
      {!have(Qmax, Q, eps) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            Q_max = {fx(Cmin, 1)} W/K × ({fx(Thi, 2)} − {fx(Tci, 2)}) K = {fx(Qmax! / 1000, 2)} kW;
            {" "}Q (engine) = {fx(Q! / 1000, 2)} kW;  Q/Q_max = {fx(Q! / Qmax!, 4)};  engine ε = {fx(eps, 4)}.
          </Text>
          <Text size="sm">
            The exchanger transfers {fx(100 * eps!, 1)} % of the duty that would bring the
            {" "}{Ch! <= Cc! ? "hot stream to the cold inlet temperature" : "cold stream to the hot inlet temperature"}.
            The remaining {fx((Qmax! - Q!) / 1000, 2)} kW is the duty that further area could still recover
            in counter-current flow.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 3: NTU -----------------------------------------------------------
  const exampleNtu = (
    <Example n={3} title="Number of transfer units">
      {marks("NTU = UA/C_min")}
      {!have(UA, Cmin, NTU) ? pending : (
        <Text {...MONO} data-example-arithmetic="">
          UA (engine{source === "classroom" ? `: ${fx(knobs.U_W_m2K, 0)} W/(m²·K) × ${fx(knobs.area_m2, 1)} m²` : ""})
          {" "}= {fx(UA, 1)} W/K;  NTU = {fx(UA, 1)} / {fx(Cmin, 1)} = {fx(UA! / Cmin!, 4)};  engine NTU = {fx(NTU, 4)}.
        </Text>
      )}
    </Example>
  );

  // ---- Example 4: the three arrangements at the run's NTU and C_r ---------------
  const exampleArrangements = (
    <Example n={4} title="Three arrangements at the same NTU and capacity-rate ratio">
      {marks("ε of each arrangement by its closed form at the engine's NTU and C_r;  Q = ε·Q_max;  the limit is the closed form at infinite NTU")}
      {!have(NTU, Cr, eps, Qmax) ? pending : (
        <>
          <Text size="sm">
            At the engine&apos;s NTU = {fx(NTU, 4)} and C_r = {fx(Cr, 4)}, with Q_max = {fx(Qmax! / 1000, 2)} kW:
          </Text>
          <Table.ScrollContainer minWidth={480}>
            <Table withTableBorder withColumnBorders fz="xs" data-arrangements="">
              <Table.Thead><Table.Tr>
                <Table.Th>arrangement</Table.Th><Table.Th>ε, closed form</Table.Th>
                <Table.Th>Q = ε·Q_max, kW</Table.Th><Table.Th>ε at infinite area</Table.Th>
                <Table.Th>ε, engine</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {EXCHANGER_CONFIGS.map((c) => {
                  const e = epsilonNtu(c.id, NTU!, Cr!);
                  return (
                    <Table.Tr key={c.id}>
                      <Table.Td>{c.label}</Table.Td>
                      <Table.Td>{fx(e, 4)}</Table.Td>
                      <Table.Td>{fx(e * Qmax! / 1000, 2)}</Table.Td>
                      <Table.Td>{fx(limitingEffectiveness(c.id, Cr!), 4)}</Table.Td>
                      <Table.Td>{match?.confirmed.includes(c.id) ? fx(eps, 4) : ""}</Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm">
            The engine&apos;s effectiveness stands in the row of the arrangement whose closed form reproduces it.
            With the same area, coefficient and streams, co-current flow would transfer
            {" "}{fx((epsilonNtu("counter", NTU!, Cr!) - epsilonNtu("co", NTU!, Cr!)) * Qmax! / 1000, 2)} kW less than
            counter-current flow, and a 1-2 exchanger
            {" "}{fx((epsilonNtu("counter", NTU!, Cr!) - epsilonNtu("shell2pass", NTU!, Cr!)) * Qmax! / 1000, 2)} kW less.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 5: the outlets, constant C against the enthalpy inversion --------
  const exampleOutlets = (
    <Example n={5} title="Outlet temperatures: constant heat capacity rate and enthalpy inversion">
      {marks("T_h,out = T_h,in − Q/C_hot;  T_c,out = T_c,in + Q/C_cold;  each difference is a subtraction")}
      {!have(Q, Ch, Cc, Thi, Tho, Tci, Tco) ? pending : (() => {
        const hotC = Thi! - Q! / Ch!, coldC = Tci! + Q! / Cc!;
        return (
          <>
            <Table.ScrollContainer minWidth={480}>
              <Table withTableBorder withColumnBorders fz="xs" data-outlets="">
                <Table.Thead><Table.Tr>
                  <Table.Th>stream</Table.Th><Table.Th>inlet, K</Table.Th>
                  <Table.Th>outlet at constant C, K</Table.Th><Table.Th>outlet, engine, K</Table.Th>
                  <Table.Th>difference, K</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody>
                  <Table.Tr>
                    <Table.Td>hot</Table.Td><Table.Td>{fx(Thi, 2)}</Table.Td><Table.Td>{fx(hotC, 3)}</Table.Td>
                    <Table.Td>{fx(Tho, 3)}</Table.Td><Table.Td>{fx(Tho! - hotC, 3)}</Table.Td>
                  </Table.Tr>
                  <Table.Tr>
                    <Table.Td>cold</Table.Td><Table.Td>{fx(Tci, 2)}</Table.Td><Table.Td>{fx(coldC, 3)}</Table.Td>
                    <Table.Td>{fx(Tco, 3)}</Table.Td><Table.Td>{fx(Tco! - coldC, 3)}</Table.Td>
                  </Table.Tr>
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            <Text size="sm">
              The engine&apos;s outlets are the temperatures at which the enthalpy of the thermodynamic package
              equals the inlet enthalpy less or plus Q per mole.  The differences from the constant-C values
              measure how far that enthalpy departs from the integral of the mean heat capacities used to
              form the duty.
            </Text>
          </>
        );
      })()}
    </Example>
  );

  // ---- Example 6: the log-mean difference and U·A·ΔT_lm --------------------------
  const co = confirmed === "co";
  const dT1 = have(Thi, Tco, Tci) ? (co ? Thi! - Tci! : Thi! - Tco!) : undefined;
  const dT2 = have(Tho, Tci, Tco) ? (co ? Tho! - Tco! : Tho! - Tci!) : undefined;
  const lmPage = have(dT1, dT2) ? logMean(dT1!, dT2!) : undefined;
  const exampleLmtd = (
    <Example n={6} title="Log-mean temperature difference and the product UA·ΔT_lm">
      {marks("ΔT_1 and ΔT_2 from the engine's four terminal temperatures;  ΔT_lm = (ΔT_1 − ΔT_2)/ln(ΔT_1/ΔT_2);  UA·ΔT_lm is a product")}
      {!have(lmPage, LMTD, UA, Q) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            {co ? "co-current" : "counter-current"} end differences:
            {" "}ΔT_1 = {co ? `${fx(Thi, 2)} − ${fx(Tci, 2)}` : `${fx(Thi, 2)} − ${fx(Tco, 3)}`} = {fx(dT1, 3)} K;
            {" "}ΔT_2 = {co ? `${fx(Tho, 3)} − ${fx(Tco, 3)}` : `${fx(Tho, 3)} − ${fx(Tci, 2)}`} = {fx(dT2, 3)} K;
            {" "}ΔT_lm = {fx(lmPage, 3)} K;  engine LMTD = {fx(LMTD, 3)} K.
          </Text>
          <Text {...MONO}>
            UA·ΔT_lm = {fx(UA, 1)} W/K × {fx(LMTD, 3)} K = {fx(UA! * LMTD! / 1000, 2)} kW;  Q (engine) = {fx(Q! / 1000, 2)} kW;
            {" "}Q/(UA·ΔT_lm) = {fx(UA! * LMTD! > 0 ? Q! / (UA! * LMTD!) : null, 4)}.
          </Text>
          <Text size="sm">
            {confirmed === "shell2pass"
              ? "For this exchanger the ratio is the correction factor F implied by the 1-2 effectiveness relation."
              : "For one pass the ratio would be 1 at constant heat capacity rates; its departure from 1 is that of "
                + "the engine's outlets from the constant-C outlets of Example 5."}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 7: the same conductance as a 1-2 exchanger -----------------------
  const exampleFactor = (
    <Example n={7} title="Correction factor of a 1-2 exchanger of the same conductance">
      {marks("ε_12 by the 1-2 closed form at the engine's NTU and C_r;  NTU_cc = ln[(1 − ε·C_r)/(1 − ε)]/(1 − C_r);  F = NTU_cc/NTU;  R and S from ε_12 and the engine's heat capacity rates")}
      {!have(NTU, Cr, Qmax, Ch, Cc, Cmin) ? pending : (() => {
        const e12 = epsilonNtu("shell2pass", NTU!, Cr!);
        const ncc = ntuCounter(e12, Cr!);
        return (
          <>
            <Text {...MONO} data-example-arithmetic="">
              NTU = {fx(NTU, 4)}, C_r = {fx(Cr, 4)}:  ε_12 = {fx(e12, 4)};  Q = {fx(e12 * Qmax! / 1000, 2)} kW;
              {" "}NTU_cc(ε_12, C_r) = {fx(ncc, 4)};  F = {fx(ncc, 4)} / {fx(NTU, 4)} = {fx(oneTwoFactor(NTU!, Cr!), 4)};
              {" "}R = C_cold/C_hot = {fx(Cc! / Ch!, 4)};  S = ε_12·C_min/C_cold = {fx(e12 * Cmin! / Cc!, 4)}.
            </Text>
            <Text size="sm">
              Piped as one shell pass and two tube passes, the same UA would transfer
              {" "}{fx(e12 * Qmax! / 1000, 2)} kW.  A counter-current exchanger reaches the same terminal temperatures
              with {fx(100 * oneTwoFactor(NTU!, Cr!), 1)} % of the area.  At C_r above 0 the factor falls as NTU
              rises, because the 1-2 effectiveness has a ceiling below 1 and the counter-current one has not.
            </Text>
          </>
        );
      })()}
    </Example>
  );

  // ---- Example 8: doubling the area ---------------------------------------------
  const exampleArea = (
    <Example n={8} title="Doubling the area">
      {marks("ε by the closed form of the confirmed arrangement at NTU and at 2·NTU, at the engine's C_r;  ΔQ = Δε·Q_max")}
      {!have(NTU, Cr, Qmax) ? pending : (() => {
        const e1 = epsilonNtu(confirmed, NTU!, Cr!), e2 = epsilonNtu(confirmed, 2 * NTU!, Cr!);
        const e4 = epsilonNtu(confirmed, 4 * NTU!, Cr!);
        return (
          <>
            <Text {...MONO} data-example-arithmetic="">
              {confirmedLabel}, C_r = {fx(Cr, 4)}:  ε(NTU = {fx(NTU, 3)}) = {fx(e1, 4)};
              {" "}ε({fx(2 * NTU!, 3)}) = {fx(e2, 4)};  ε({fx(4 * NTU!, 3)}) = {fx(e4, 4)}.
            </Text>
            <Text size="sm">
              Doubling the area adds {fx((e2 - e1) * Qmax! / 1000, 2)} kW to the duty; doubling it again adds
              {" "}{fx((e4 - e2) * Qmax! / 1000, 2)} kW.  The limit of this arrangement at this C_r is
              ε = {fx(limitingEffectiveness(confirmed, Cr!), 4)}, a duty of
              {" "}{fx(limitingEffectiveness(confirmed, Cr!) * Qmax! / 1000, 2)} kW.
            </Text>
          </>
        );
      })()}
    </Example>
  );

  // ---- Example 9: the profile's minimum approach and conductance ----------------
  const dTminSeg = k["dT_min_segments"], UAseg = k["UA_segments"], segwise = k["profile_segmentwise"];
  const exampleProfile = (
    <Example n={9} title="Minimum temperature difference and conductance along the profile">
      {marks("the end differences are those of Example 6;  UA_segments/UA is a division")}
      {!have(UA, dT1, dT2) ? pending : segwise !== 1 || !have(dTminSeg, UAseg) ? (
        <Text size="sm" data-profile-illustrative="">
          This run carries no segment-by-segment profile (profile_segmentwise is not 1): the engine
          published the constant-C curve between the four end temperatures, which carries neither a
          minimum difference nor a conductance of its own.
        </Text>
      ) : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            end differences {fx(dT1, 3)} K and {fx(dT2, 3)} K;  engine dT_min_segments = {fx(dTminSeg, 3)} K;
            {" "}engine UA_segments = {fx(UAseg, 1)} W/K;  declared UA = {fx(UA, 1)} W/K;
            {" "}UA_segments/UA = {fx(UAseg! / UA!, 4)}.
          </Text>
          <Text size="sm">
            UA_segments is the conductance the 20 equal-duty segments require, each on its own log-mean
            difference.  Its ratio to the declared UA measures the same departure from constant heat capacity
            rates as Example 6.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: ENTU_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The chart stands before its own text: its top is on the first screen.
    { id: "chart", title: ENTU_STEPS[0]!.title, pieces: [bench(benchCard), { kind: "step", n: 1 }] },
    section("capacity-rates", 2, bench(exampleRates)),
    section("effectiveness", 3, bench(exampleQmax)),
    section("ntu", 4, bench(exampleNtu)),
    section("relations", 5, bench(exampleArrangements)),
    section("outlets", 6, bench(exampleOutlets)),
    section("lmtd", 7, bench(exampleLmtd)),
    section("correction-factor", 8, bench(exampleFactor)),
    section("area", 9, bench(exampleArea)),
    section("profile", 10, bench(exampleProfile)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Heat exchanger rating: effectiveness and NTU",
    question: ENTU_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {have(NTU, Cr, eps, Q)
            ? <>The exchanger of the chart: NTU = {fx(NTU, 3)}, C_r = {fx(Cr, 3)}, ε = {fx(eps, 3)}, a duty
              of {fx(Q! / 1000, 1)} kW.</>
            : <>The numbers of the exchanger of the chart are read from the engine&apos;s run and appear when
              it has finished.</>}
        </Text>
        <OriginMark of="engine" run={run} />
      </Group>
    ),
    steps: ENTU_STEPS, quiz: ENTU_QUIZ, limits: ENTU_LIMITS,
    blocks,
  };
  return <LessonDocument tool="entu" doc={doc} alerts={alerts} />;
}

// ---- The solved-exchanger rendering (either source) -------------------------

function SolvedView({ units, unit, onPick, kpis, match, profile, busy }: {
  units: string[];
  unit: string;
  onPick: (u: string | null) => void;
  kpis: { [k: string]: number };
  match: ConfigMatch;
  profile: UnitProfile | undefined;
  /** A classroom re-run is in flight — Loader over the chart, the previous
   *  point stays visible under it (never a blank flash per slider tick). */
  busy: boolean;
}): JSX.Element {
  const NTU = kpis["NTU"]!, eps = kpis["effectiveness"]!, Cr = kpis["C_r"]!;
  const px = ntuToX(Math.min(NTU, NTU_MAX)), py = epsToY(eps);
  const offChart = NTU > NTU_MAX;
  const confirmedLabels = match.checks.filter((c) => c.matches).map((c) => c.label);

  // The cross-check chip's tooltip always carries all three deviations —
  // verification shown, never implied.
  const deviationLines = match.checks.map((c) =>
    `${c.label}: ε = ${fmt(c.eps, 6)}  (Δε = ${c.dEps.toExponential(2)})`);

  return (
    <Stack gap="sm">
      <OriginMark of={["engine", "page"]} note="the point, the profile, LMTD and Q: the case solved in this browser (choupoSolve); the families and the cross-check: the closed forms evaluated on this page" />
      {/* The unit picker, the case's own three numbers, the cross-check chip. */}
      <Group gap="sm" wrap="wrap" align="center">
        <Group gap={4} wrap="nowrap" align="center">
          <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>exchanger</Text>
          <Select size="xs" data={units} value={unit} w={180}
            onChange={(v) => onPick(v)} allowDeselect={false}
            disabled={units.length < 2} />
        </Group>
        <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>
          NTU {fmt(NTU)} · ε {fmt(eps)} · C_r {fmt(Cr)}
        </Text>
        <Tooltip withArrow multiline w={340}
          label={deviationLines.join("\n")}
          styles={{ tooltip: { whiteSpace: "pre-line" } }}>
          {confirmedLabels.length > 0 ? (
            <Badge color="teal" variant="light" tt="none" style={{ flexShrink: 0 }}>
              configuration confirmed: {confirmedLabels.join(" = ")}
            </Badge>
          ) : (
            <Badge color="orange" variant="light" tt="none" style={{ flexShrink: 0 }}>
              no configuration matches — a finding
            </Badge>
          )}
        </Tooltip>
      </Group>

      {/* No-match FINDING: all three deviations shown; the point never moves. */}
      {confirmedLabels.length === 0 && (
        <Alert color="orange" variant="light" py={6}
          title="No closed form of the page reproduces the engine's ε">
          <Stack gap={2}>
            {match.checks.map((c) => (
              <Text key={c.id} size="xs">
                {c.label}: ε = {fmt(c.eps, 6)} (Δε = {c.dEps.toExponential(3)})
              </Text>
            ))}
            <Text size="xs" c="dimmed">
              The engine&apos;s point is fixed: a disagreement means that the
              page selected the wrong configuration for the unit, not that the
              engine&apos;s ε is in doubt.
            </Text>
          </Stack>
        </Alert>
      )}

      {/* ---- ε vs NTU families ---- */}
      <Group gap="md" wrap="wrap">
        {EXCHANGER_CONFIGS.map((c) => (
          <Group key={c.id} gap={4} wrap="nowrap" align="center">
            <svg width={26} height={8} aria-hidden>
              <line x1={1} y1={4} x2={25} y2={4} stroke={c.color}
                strokeWidth={2} strokeDasharray={c.dash || undefined} />
            </svg>
            <Text size="xs" c="dimmed">{c.label}</Text>
          </Group>
        ))}
        <Group gap={4} wrap="nowrap" align="center">
          <svg width={12} height={12} aria-hidden>
            <circle cx={6} cy={6} r={4} fill={POINT} />
          </svg>
          <Text size="xs" c="dimmed">the engine&apos;s result ({unit})</Text>
        </Group>
      </Group>

      <Box style={{ position: "relative", height: 400 }}>
        <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
          preserveAspectRatio="xMidYMid meet"
          role="img" aria-label="effectiveness versus NTU families">
          {/* grid + axes */}
          {[0, 1, 2, 3, 4, 5, 6].map((n) => (
            <g key={`gx${n}`}>
              <line x1={ntuToX(n)} y1={FY0} x2={ntuToX(n)} y2={FY1}
                stroke={GRID} strokeWidth={n === 0 ? 1.4 : 0.6} />
              <text x={ntuToX(n)} y={FY1 + 16} textAnchor="middle"
                fontSize={11} fill={INK}>{n}</text>
            </g>
          ))}
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((e) => (
            <g key={`gy${e}`}>
              <line x1={FX0} y1={epsToY(e)} x2={FX1} y2={epsToY(e)}
                stroke={GRID} strokeWidth={e === 0 ? 1.4 : 0.6} />
              <text x={FX0 - 6} y={epsToY(e) + 4} textAnchor="end"
                fontSize={11} fill={INK}>{e.toFixed(1)}</text>
            </g>
          ))}
          <text x={(FX0 + FX1) / 2} y={FH - 6} textAnchor="middle"
            fontSize={12} fill={INK}>NTU = UA / C_min</text>
          <text x={14} y={(FY0 + FY1) / 2} textAnchor="middle" fontSize={12}
            fill={INK} transform={`rotate(-90 14 ${(FY0 + FY1) / 2})`}>
            ε (effectiveness)
          </text>
          {/* the families: 3 configurations × C_r = 0, 0.25, 0.5, 0.75, 1 */}
          {FAMILIES.map(({ config, lines }) =>
            lines.map(({ Cr: cr, path }) => (
              <polyline key={`${config.id}-${cr}`} points={path} fill="none"
                stroke={config.color} strokeWidth={cr === 0 ? 1.8 : 1.1}
                strokeDasharray={config.dash || undefined}
                opacity={cr === 0 ? 0.95 : 0.75} />
            )))}
          {/* C_r labels ride the counter-current family's right edge (the
              co-current / shell curves order the same way — see legend) */}
          {CR_FAMILY.map((cr) => (
            <text key={`crlab${cr}`} x={FX1 + 3} y={crLabelY(cr)}
              fontSize={9} fill={INK}>{cr}</text>
          ))}
          <text x={FX1 + 3} y={FY0 - 4} fontSize={10} fill={INK}>C_r</text>
          {/* the case's point, with guides to both axes */}
          <line x1={px} y1={py} x2={px} y2={FY1} stroke={POINT}
            strokeWidth={0.8} strokeDasharray="3 3" />
          <line x1={FX0} y1={py} x2={px} y2={py} stroke={POINT}
            strokeWidth={0.8} strokeDasharray="3 3" />
          <circle cx={px} cy={py} r={5} fill={POINT}
            stroke="var(--mantine-color-body)" strokeWidth={1.5} />
          <text x={px + 8} y={py - 8} fontSize={11} fill={POINT}>
            {offChart ? `NTU ${fmt(NTU, 3)} (beyond axis) · ` : ""}ε = {fmt(eps)}
          </text>
        </svg>
        {/* Classroom re-run in flight: Loader OVER the chart, previous
            point visible underneath. */}
        {busy && (
          <Box style={{ position: "absolute", inset: 0, display: "flex",
            alignItems: "center", justifyContent: "center",
            pointerEvents: "none" }}>
            <Loader size="sm" />
          </Box>
        )}
      </Box>

      <Text size="xs" c="dimmed">
        Curves: the closed forms, evaluated on this page.  Point: the engine&apos;s
        result.  The C_r = 0 line is the limit of a stream at constant temperature
        (condensation or boiling of a pure fluid), where the three arrangements
        coincide at ε = 1 − e<sup>−NTU</sup>.  This unit models sensible heat
        only: no run of it lies on that line.
      </Text>

      {/* ---- The area profile the ε summarises ---- */}
      <Box style={{ borderTop: HAIRLINE, paddingTop: 8 }}>
        <Text size="xs" fw={600} c="dimmed">
          Temperature along the area (K against the fraction of UA traversed from the hot inlet)
        </Text>
        <Text size="xs" c="dimmed">
          LMTD {fmt(kpis["LMTD"])} K · Q {fmt(kpis["Q_kW"])} kW
        </Text>
        {profile ? (
          <Box style={{ height: 240, maxWidth: 420 }}>
            <ProfileSvg profile={profile} />
          </Box>
        ) : (
          <Text size="xs" c="dimmed" mt={8}>
            This run carries no area profile for {unit}.  The engine writes
            21 nodes of T_hot and T_cold for every exchanger it solves.
          </Text>
        )}
      </Box>
    </Stack>
  );
}

// ---- The side-pane profile chart --------------------------------------------

function ProfileSvg({ profile }: { profile: UnitProfile }): JSX.Element {
  const pos = profile.columns[profile.xAxis] ?? [];
  const hot = profile.columns["T_hot"] ?? [];
  const cold = profile.columns["T_cold"] ?? [];
  const all = [...hot, ...cold].filter((v) => Number.isFinite(v));
  const tMin = Math.min(...all), tMax = Math.max(...all);
  const pad = Math.max(0.5, 0.05 * (tMax - tMin));
  const lo = tMin - pad, hi = tMax + pad;
  const xMax = Math.max(...pos, 1e-12);

  const mid = Math.floor(pos.length / 2);
  const coldFalls = (cold[cold.length - 1] ?? 0) <= (cold[0] ?? 0);

  const W = 300, H = 240, X0 = 44, X1 = 288, Y0 = 10, Y1 = 204;
  const toX = (p: number) => X0 + ((X1 - X0) * p) / xMax;
  const toY = (t: number) => Y1 - ((Y1 - Y0) * (t - lo)) / (hi - lo);
  const line = (col: number[]) =>
    col.map((t, i) => `${toX(pos[i] ?? 0).toFixed(2)},${toY(t).toFixed(2)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%"
      preserveAspectRatio="xMidYMid meet"
      role="img" aria-label="hot and cold temperature along the exchanger area">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <line key={`pgx${f}`} x1={toX(f * xMax)} y1={Y0} x2={toX(f * xMax)} y2={Y1}
          stroke={GRID} strokeWidth={0.6} />
      ))}
      {[lo, (lo + hi) / 2, hi].map((t) => (
        <g key={`pgy${t}`}>
          <line x1={X0} y1={toY(t)} x2={X1} y2={toY(t)} stroke={GRID} strokeWidth={0.6} />
          <text x={X0 - 4} y={toY(t) + 4} textAnchor="end" fontSize={10} fill={INK}>
            {t.toFixed(1)}
          </text>
        </g>
      ))}
      <polyline points={line(hot)} fill="none" stroke={HOT} strokeWidth={1.8} />
      <polyline points={line(cold)} fill="none" stroke={COLD} strokeWidth={1.8} />
      {/* beside each line at mid-area, on the side the line leaves clear */}
      <text x={toX(pos[mid] ?? 0) + 6} y={toY(hot[mid] ?? hi) - 6} fontSize={10} fill={HOT}>T_hot</text>
      <text x={toX(pos[mid] ?? 0) + (coldFalls ? -6 : 6)} y={toY(cold[mid] ?? lo) + 13}
        textAnchor={coldFalls ? "end" : "start"} fontSize={10} fill={COLD}>T_cold</text>
      <text x={(X0 + X1) / 2} y={H - 18} textAnchor="middle" fontSize={10} fill={INK}>
        position (fraction of area)
      </text>
      <text x={8} y={(Y0 + Y1) / 2} textAnchor="middle" fontSize={10} fill={INK}
        transform={`rotate(-90 8 ${(Y0 + Y1) / 2})`}>T (K)</text>
    </svg>
  );
}
