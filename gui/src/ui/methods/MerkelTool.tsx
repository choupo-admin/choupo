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
  MerkelTool: the chapter "Cooling towers", a handbook chapter with a live
  engine (C535, docs/design/c535-handbook-chapter.md).  The opening paragraph
  is the chapter's summary; the Merkel diagram and its controls follow at
  once, drawn by the engine (the saturation curve h*(T) above, the operating
  line below, the band between them shaded, the inlet wet bulb marked); then
  one section per quantity or method, titled by it, each with the relation as
  the engine's coolingTower unit evaluates it and a worked example where the
  quantity is defined; the problems, optional, come last.  The prose lives in
  merkelLesson.ts as DATA so the tests can reach it.  Nothing waits for an
  answer.

  SELF-FEEDING (the Methods-workspace contract): the DEFAULT mode is
  STANDALONE.  The page runs the ENGINE itself, in the browser, on its own
  witness case (tutorials/steady/heat/coolingTower01_merkel, bundled
  identifier "steady/heat/coolingTower01_merkel"), with controls beside the
  diagram writing declared dict scalars (hot-water T and flow, ambient-air
  T, moisture and dry-air flow, the packing's Merkel number) through
  methodRun's textual ScalarOverride.  The controls write NUMBERS into the
  witness dicts; the WASM engine computes everything, and where it stops the
  message is shown verbatim.
  THE MODE: the witness declares `merkelNumber` (rating), and no T_water_out
  control is offered, so the two messages of the DESIGN branch (a pinched
  L/G, a target at or below the wet bulb) are not met on this page: in
  rating the integral is infinite on the pinched side and the bisection stays
  on the feasible one.
  When the app's CURRENT run also carries a cooling tower, a source toggle
  offers "Current run" beside the classroom witness.

  Feeds (either source): the coolingTower unit's PUBLISHED profile (xAxis
  "T_K", columns h_operating_kJ_kg + h_saturation_kJ_kg, 41 points spanning
  [T_water_out, T_water_in], markers at both water ends) and its KPI row
  (range_K, approach_K, T_wb_in, merkelNumber, merkelNumber_chebyshev4,
  L_over_G, evaporation_pct_of_L, Q_kW, H_closure_gap_kW, ...).  Detection is
  by the COLUMN PAIR, never a unit or case name.

  NO PHYSICS IN TYPESCRIPT: no enthalpy, no humidity and no integral is
  computed in this file.  The page DRAWS the engine's published curves and
  numbers.  Its own arithmetic is closed form on engine-published numbers and
  is marked "page" where it is shown, with the expression written out:
    * K to degC on the display axis and in the examples (unit scaling);
    * differences of two published values (the wet-bulb depression, the
      driving force h* - h at a published point of the profile, the rises of
      the hot-day table);
    * the slope of the published operating line, and that slope over the
      published L/G (the engine's constant cp_L);
    * two ratios: |merkelNumber_chebyshev4 - merkelNumber| / merkelNumber
      (the four-point hand rule against the converged integral) and the
      first-law residual over the duty.
  The hot-day table is a RECORDED engine run (merkelHotDayRecorded.json,
  written by bin/curate/c570_merkel_hotday_table.py, with its case and engine
  commit).

  Charts are inline SVG (the EpsilonNtuTool / PumpSystemTool precedent): the
  plotly bundle cannot load outside a browser, and the pure helpers here
  (plus the control-to-override map, verified against the REAL witness raw
  text) must stay importable by the node test runner
  (tests/merkelTool.test.ts).
\*---------------------------------------------------------------------------*/

import { useCallback, useMemo, useState } from "react";
import {
  Alert, Badge, Box, Flex, Group, Loader, SegmentedControl, Select, Stack, Text,
  Title,
} from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";

import type { UnitProfile } from "../../adapters/SolverAdapter.js";
import {
  KnobField, KnobSlider, PanelNote,
} from "./knobPanel.js";
import { useMethodRun, type ScalarOverride } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import { MERKEL_LIMITS, MERKEL_OPENING, MERKEL_QUIZ, MERKEL_STEPS } from "./merkelLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import hotDay from "./merkelHotDayRecorded.json";

// ---- Detection: which units feed the tool -----------------------------------

/** The column pair that IS the Merkel diagram — the coolingTower unit
 *  publishes both on every solve, and nothing else does. */
export const OPERATING_COLUMN = "h_operating_kJ_kg";
export const SATURATION_COLUMN = "h_saturation_kJ_kg";

export type KpiRow = { [key: string]: number };
export type KpiMap = { [unitName: string]: KpiRow };

export interface MerkelUnit {
  unit: string;
  profile: UnitProfile;
  /** The unit's KPI row when the run carries one — absent rows stay absent,
   *  the diagram still draws and the chips show honest dashes. */
  kpis?: KpiRow;
}

/** Units whose profile carries BOTH enthalpy columns (plus its own xAxis
 *  column, equal length ≥ 2) — the cooling towers of the solved case.
 *  Never a unit-name match: the columns are the contract. */
export function findMerkelUnits(
  profiles: UnitProfile[] | undefined,
  kpis: KpiMap | undefined,
): MerkelUnit[] {
  if (!profiles) return [];
  const out: MerkelUnit[] = [];
  for (const p of profiles) {
    const T = p.columns[p.xAxis];
    const op = p.columns[OPERATING_COLUMN];
    const sat = p.columns[SATURATION_COLUMN];
    if (!T || !op || !sat) continue;
    if (T.length < 2 || op.length !== T.length || sat.length !== T.length) continue;
    const row = kpis?.[p.unit];
    out.push(row ? { unit: p.unit, profile: p, kpis: row } : { unit: p.unit, profile: p });
  }
  return out.sort((a, b) => a.unit.localeCompare(b.unit));
}

// ---- The hand-method check (the ONE allowed KPI arithmetic) -----------------

/** Below this relative deviation the CTI Chebyshev-4 hand method reproduced
 *  the engine's converged integral — the chip says "nearly exact" rather
 *  than manufacturing drama. */
export const NEARLY_EXACT_TOL = 1.0e-3;

export interface ChebyshevCheck {
  /** The engine's converged Merkel integral (KPI "merkelNumber"). */
  merkel: number;
  /** The engine's CTI Chebyshev-4 evaluation (KPI "merkelNumber_chebyshev4"). */
  chebyshev4: number;
  /** |chebyshev4 − merkel| / merkel — a ratio of two engine-published KPIs,
   *  the only computation this tool owns beyond axis scaling. */
  relDeviation: number;
  nearlyExact: boolean;
}

/** Both operands are engine-published KPIs; the tool computes nothing but
 *  their relative deviation.  Null when either KPI is missing/non-finite or
 *  the converged integral is zero — an honest absence, never a guess. */
export function chebyshevDeviation(kpis: KpiRow | undefined): ChebyshevCheck | null {
  if (!kpis) return null;
  const merkel = kpis["merkelNumber"];
  const chebyshev4 = kpis["merkelNumber_chebyshev4"];
  if (merkel === undefined || chebyshev4 === undefined) return null;
  if (!Number.isFinite(merkel) || !Number.isFinite(chebyshev4) || merkel === 0) return null;
  const relDeviation = Math.abs(chebyshev4 - merkel) / Math.abs(merkel);
  return { merkel, chebyshev4, relDeviation, nearlyExact: relDeviation < NEARLY_EXACT_TOL };
}

// ---- Display-unit scaling (unit scaling only — no physics) ------------------

/** K → °C on the display axis.  Exported so the test can pin that the tool's
 *  axis transform is unit scaling and nothing more. */
export const kelvinToC = (T_K: number): number => T_K - 273.15;

// ---- The classroom witness + its knob→dict map ------------------------------
// The STANDALONE feed: the tool clones this bundled tutorial, writes the knob
// values into its declared dict scalars (methodRun's textual override — units
// and comments survive), and runs choupoSolve in the browser.  Each knob names
// the FILE and dict KEY it writes; the defaults ARE the witness's authored
// values, and the test suite verifies every (file, key) resolves uniquely
// against the real bundled raw text — a knob that misses its dict would run
// the engine on the wrong question.

/** Bundled identifier of the witness case ("<category>/<subclass>/<case>" —
 *  steady is a sub-classed category, so the `heat` segment is part of it). */
export const MERKEL_WITNESS = "steady/heat/coolingTower01_merkel";

export interface MerkelKnob {
  /** Stable id — the key of the knob-value state bag. */
  id: string;
  /** What the student reads beside the control. */
  label: string;
  /** Witness file the knob writes into (e.g. "0/hotWater"). */
  file: string;
  /** The dict key as written there (e.g. "T", "water", "merkelNumber"). */
  key: string;
  /** The witness's own authored value — the classroom default. */
  def: number;
  min: number;
  max: number;
  step: number;
  /** The unit the dict declares.  The knob writes the NUMBER only; the
   *  unit word in the dict survives the override untouched.  "" for the
   *  dimensionless Merkel number. */
  unit: string;
  /** One line of what this knob moves in the construction — the hint the
   *  panel shows beside the control. */
  why?: string;
}

export const MERKEL_KNOBS: readonly MerkelKnob[] = [
  { id: "hotWaterT", label: "hot water in T", file: "0/hotWater", key: "T",
    def: 318.15, min: 303.15, max: 343.15, step: 0.5, unit: "K",
    why: "The hot end of the diagram.  It changes the range; the wet bulb of "
      + "the air is unaffected." },
  { id: "waterFlow", label: "water flow L", file: "0/hotWater", key: "water",
    def: 100, min: 10, max: 300, step: 5, unit: "kmol/h",
    why: "L of L/G.  More water at the same air steepens the operating line "
      + "towards the saturation curve." },
  { id: "airT", label: "air in T", file: "0/air", key: "T",
    def: 298.15, min: 273.15, max: 313.15, step: 0.5, unit: "K",
    why: "The dry-bulb temperature of the entering air.  At constant moisture "
      + "the engine's wet bulb moves by less than this value does." },
  { id: "airMoisture", label: "air moisture (humidity)", file: "0/air", key: "water",
    def: 1.3, min: 0, max: 2, step: 0.1, unit: "kmol/h",
    why: "The water vapour carried by the entering air.  More moisture at the "
      + "same dry bulb raises the wet bulb." },
  { id: "dryAirFlow", label: "dry air flow G", file: "0/air", key: "N2",
    def: 65, min: 20, max: 200, step: 5, unit: "kmol/h",
    why: "G of L/G.  More air flattens the operating line and widens the "
      + "driving force; the fan work is outside the model.  The dry gas of "
      + "the case is nitrogen, so the carrier's properties are nitrogen's." },
  { id: "merkelNumber", label: "Merkel number KaV/L", file: "system/flowsheetDict",
    key: "merkelNumber", def: 1.5, min: 0.2, max: 5, step: 0.05, unit: "",
    why: "KaV/L of the packing, declared (rating): the cold-water temperature "
      + "is the engine's result." },
];

export type MerkelKnobValues = { [id: string]: number };

/** The witness's authored values — the classroom baseline. */
export function defaultKnobValues(): MerkelKnobValues {
  const out: MerkelKnobValues = {};
  for (const k of MERKEL_KNOBS) out[k.id] = k.def;
  return out;
}

/** Knob values → methodRun ScalarOverrides.  Non-finite values are dropped
 *  (that knob keeps the witness's authored number) — never written as NaN. */
export function knobOverrides(values: MerkelKnobValues): ScalarOverride[] {
  const out: ScalarOverride[] = [];
  for (const k of MERKEL_KNOBS) {
    const v = values[k.id];
    if (v !== undefined && Number.isFinite(v))
      out.push({ file: k.file, key: k.key, value: v });
  }
  return out;
}

// The provenance line, stated where the controls are.
const PROVENANCE =
  "Runs tutorials/steady/heat/coolingTower01_merkel with the values set here, "
  + "in this browser.";

/** The case the classroom run solves, as a path a reader can open. */
const WITNESS_CASE = "tutorials/steady/heat/coolingTower01_merkel";

// ---- Chart frame (viewBox units, the sibling tools' conventions) ------------

const FW = 640, FH = 420;
const FX0 = 62, FX1 = 606, FY0 = 16, FY1 = 372;

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const SAT_COLOR = "#ffb74d";      // warm: the saturation curve h*(T) above
const OP_COLOR = "#26c6da";       // cool: the operating line below
const AREA_COLOR = "#26c6da";     // the shaded driving force (light fill)
const FLOOR_COLOR = "#ff8a65";    // the inlet wet-bulb line
const MARKER_COLOR = "var(--mantine-color-dimmed)";

const fmt = (v: number | undefined, d = 4) =>
  v !== undefined && Number.isFinite(v) ? v.toPrecision(d) : "—";
const fmtTick = (v: number) => String(Number(v.toPrecision(4)));
/** A number to `d` decimals, or a dash where the run does not carry it. */
const fx = (v: number | null | undefined, d: number): string =>
  v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "—";
/** A published temperature in K, shown in degC. */
const cx = (T_K: number | undefined, d = 1): string =>
  T_K !== undefined && Number.isFinite(T_K) ? kelvinToC(T_K).toFixed(d) : "—";

// The engine's own announcement, quoted: the page asserts none of it.
const METHOD_HYPOTHESES =
  "Lewis = 1 · L constant inside the integral (loss reported) · saturated "
  + "exit air: the engine announces these on every solve.";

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

// ---- What the examples read off the published profile (page arithmetic) -----

export interface ProfileReading {
  /** Water temperatures at the two ends of the published profile [K]. */
  T_cold: number; T_hot: number;
  /** h* and h at the two ends [kJ/kg dry air], as published. */
  hSatCold: number; hOpCold: number; hSatHot: number; hOpHot: number;
  /** h* - h at the two ends: a difference of two published values. */
  forceCold: number; forceHot: number;
  /** The smallest h* - h over the published points, and the water T there [K]. */
  forceMin: number; T_atMin: number;
  /** (h_hot - h_cold)/(T_hot - T_cold) of the published operating line [kJ/(kg K)]. */
  slope: number;
  nPoints: number;
}

/** Differences and one slope of the engine's published profile; null when the
 *  profile is too short or holds a non-finite value.  No enthalpy is computed. */
export function readProfile(profile: UnitProfile | undefined): ProfileReading | null {
  if (!profile) return null;
  const T = profile.columns[profile.xAxis];
  const op = profile.columns[OPERATING_COLUMN];
  const sat = profile.columns[SATURATION_COLUMN];
  if (!T || !op || !sat || T.length < 2 || op.length !== T.length || sat.length !== T.length) return null;
  const n = T.length;
  if (![...T, ...op, ...sat].every(Number.isFinite) || T[n - 1]! === T[0]!) return null;
  let iMin = 0;
  for (let i = 1; i < n; i++) if (sat[i]! - op[i]! < sat[iMin]! - op[iMin]!) iMin = i;
  return {
    T_cold: T[0]!, T_hot: T[n - 1]!,
    hSatCold: sat[0]!, hOpCold: op[0]!, hSatHot: sat[n - 1]!, hOpHot: op[n - 1]!,
    forceCold: sat[0]! - op[0]!, forceHot: sat[n - 1]! - op[n - 1]!,
    forceMin: sat[iMin]! - op[iMin]!, T_atMin: T[iMin]!,
    slope: (op[n - 1]! - op[0]!) / (T[n - 1]! - T[0]!),
    nPoints: n,
  };
}

// ---- The workspace tool -----------------------------------------------------

export function MerkelTool(): JSX.Element {
  // The app's CURRENT run: the secondary source, offered only when it
  // carries a tower.
  const result = useStore((s) => s.runResult);
  const currentUnits = useMemo(
    () => findMerkelUnits(result?.profiles, result?.kpis),
    [result]);

  // Source: the self-fed classroom witness (DEFAULT) vs the current run.
  // The toggle appears once the current run carries a tower, and stays while
  // the user is on "Current run" so they can always come back.
  const [source, setSource] = useState<"classroom" | "current">("classroom");
  const mode = source;
  const showToggle = currentUnits.length > 0 || source === "current";

  // The classroom controls (defaults = the witness's authored values).
  const [knobs, setKnobs] = useState<MerkelKnobValues>(defaultKnobValues);
  const overridesKey = useMemo(() => JSON.stringify(knobs), [knobs]);
  const overrides = useMemo(() => knobOverrides(knobs), [knobs]);
  const setKnob = useCallback((id: string, v: number) => {
    setKnobs((s) => ({ ...s, [id]: v }));
  }, []);

  // The self-run: debounced in-browser choupoSolve on the parameterized
  // witness.  Witness null in "Current run" mode: no engine run there.
  const { result: classroomResult, err, busy } = useMethodRun(
    mode === "classroom" ? MERKEL_WITNESS : null,
    overrides, overridesKey, "choupoSolve");
  const classroomUnits = useMemo(
    () => findMerkelUnits(classroomResult?.profiles, classroomResult?.kpis),
    [classroomResult]);

  const units = mode === "classroom" ? classroomUnits : currentUnits;
  const [picked, setPicked] = useState<string | null>(null);
  const active = (picked && units.find((u) => u.unit === picked)) || units[0];
  const k = active?.kpis;
  const reading = useMemo(() => readProfile(active?.profile), [active]);
  const check = useMemo(() => chebyshevDeviation(k), [k]);

  /** Where the live numbers come from: the page's own run, or the app's. */
  const run: EngineRun | undefined = mode === "classroom"
    ? { mode: "live", case: WITNESS_CASE, responds: MERKEL_KNOBS.map((x) => x.label), busy, runKey: overridesKey }
    : undefined;
  const liveMark = (what: string): JSX.Element => mode === "classroom"
    ? <OriginMark of={["engine", "assumption"]} run={run} set={[what]} />
    : <OriginMark of="engine" note="the tower of the app's current run" />;

  const sourceToggle = showToggle ? (
    <SegmentedControl size="xs" value={mode} fullWidth
      onChange={(v) => setSource(v as "classroom" | "current")}
      data={[
        { label: "Classroom", value: "classroom" },
        { label: "Current run", value: "current" },
      ]} />
  ) : null;

  /* The controls: the source, the tower picker, the six values and the
     provenance.  They sit beside the diagram on a wide screen and under it on
     a narrow one. */
  const controls = (
    <Stack gap={8}>
      <OriginMark of="assumption" set={["the six values of the tower below"]} />
      {sourceToggle}
      {active && units.length > 1 && (
        <KnobField label="tower">
          <Select size="xs" data={units.map((u) => u.unit)} value={active.unit}
            w="100%" onChange={(v) => setPicked(v)} allowDeselect={false} />
        </KnobField>
      )}
      {mode === "classroom" && (
        <>
          {busy && (
            <Group gap={6} wrap="nowrap" align="center">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">solving the tower…</Text>
            </Group>
          )}
          {MERKEL_KNOBS.map((kn) => (
            <KnobSlider key={kn.id} knob={kn} value={knobs[kn.id] ?? kn.def} showWhy
              onChange={(v) => setKnob(kn.id, v)} />
          ))}
          <PanelNote>{PROVENANCE}</PanelNote>
        </>
      )}
    </Stack>
  );

  /* The engine's message, verbatim, where it does not solve the tower set in
     the controls.  Nothing is rephrased. */
  const refusal = mode === "classroom" && err ? (
    <Alert color="orange" variant="light" py={8}
      icon={<IconAlertTriangle size={16} />}
      title="The engine did not solve this construction">
      <Text size="xs" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
    </Alert>
  ) : null;

  // ---- The figure: the diagram with its controls, or (inside "Current run"
  // with no tower in the app's run) the statement of what is needed. ----------
  const figure = mode === "current" && !active ? (
    <Stack gap="md" data-merkel-empty="">
      <Box style={{ maxWidth: 280 }}>{controls}</Box>
      <Text size="sm" c="dimmed" maw={620}>
        No cooling-tower profile in this run.  The Merkel diagram is drawn
        when a solved unit publishes a profile carrying both{" "}
        <b>{OPERATING_COLUMN}</b> and <b>{SATURATION_COLUMN}</b> columns:
        run a case with a <b>coolingTower</b> unit, e.g.{" "}
        <code>{WITNESS_CASE}</code>, or switch back to <b>Classroom</b>, where
        the page runs that case itself, in the browser.
      </Text>
    </Stack>
  ) : (
    <Stack gap="xs" data-merkel-bench="">
      <Flex direction={{ base: "column", sm: "row-reverse" }} gap={14} align="flex-start">
        <Box w="100%" style={{ flex: "1 1 auto", minWidth: 0 }}>
          <Text size="sm" data-chart-caption="">
            Abscissa: water temperature, °C.  Ordinate: enthalpy of humid air, kJ per kg of dry air
            (datum: dry gas and liquid water at 0 °C).
            {reading ? `  ${reading.nPoints} points of the engine's profile.` : ""}
          </Text>
          {active ? (
            <MerkelDiagram active={active} busyOverlay={mode === "classroom" && busy} />
          ) : mode === "classroom" && !err ? (
            <Group gap={8} p="xl" wrap="nowrap">
              <Loader size="sm" />
              <Text size="sm" c="dimmed">running coolingTower01_merkel in this browser…</Text>
            </Group>
          ) : null}
          {mode === "classroom"
            ? <OriginMark of={["engine", "assumption"]} run={run} set={["the six values of the tower"]}
                note="both curves and every result below are the coolingTower unit solved in this browser (choupoSolve)" />
            : <OriginMark of="engine" note="both curves and every result below are the tower of the app's current run" />}
        </Box>
        <Box w={{ base: "100%", sm: 250 }} style={{ flexShrink: 0 }}>{controls}</Box>
      </Flex>
      {refusal}
      {active && (
        <Group gap="sm" wrap="wrap" align="center" data-merkel-results="">
          <Text size="xs" c="dimmed">
            {active.unit}
            {" "}· cold water {cx(k?.["T_water_out"], 2)} °C
            {" "}· T_wb,in {cx(k?.["T_wb_in"], 2)} °C
            {" "}· range {fmt(k?.["range_K"])} K
            {" "}· approach {fmt(k?.["approach_K"])} K
            {" "}· Me {fmt(k?.["merkelNumber"])}
            {" "}· L/G {fmt(k?.["L_over_G"])}
            {" "}· evaporation {fmt(k?.["evaporation_pct_of_L"], 3)} % of L
            {" "}· Q {fmt(k?.["Q_kW"])} kW
          </Text>
          {k?.["T_air_out"] !== undefined && (
            <Badge variant="light" color="gray" tt="none">
              air out {cx(k["T_air_out"], 2)} °C, assumed saturated
              {" "}· Y {fmt(k["Y_in"], 3)} → {fmt(k["Y_out"], 3)} kg/kg dry
            </Badge>
          )}
        </Group>
      )}
      {/* The engine's method hypotheses, quoted, and the make-up qualifier beside the number it qualifies. */}
      <Text size="xs" c="dimmed">
        {METHOD_HYPOTHESES}{" "}
        The °C values are the engine&apos;s kelvin less 273.15.  The evaporation is what the engine
        reports as the make-up: drift and blowdown are not modelled, so a real circuit consumes more.
      </Text>
    </Stack>
  );

  const pending = (
    <Text size="sm" c="dimmed">The numbers of this example appear when the engine has solved the tower.</Text>
  );

  // ---- Example 1: range, approach and duty ----------------------------------
  const exampleDuty = (
    <Example n={1} title="Range, approach and duty of the tower in the controls">
      {liveMark("the six values of the tower")}
      <OriginMark of="page" arithmetic="°C = K − 273.15; hot-water temperature = last water temperature of the published profile"
        note="the temperatures in °C are the engine's kelvin less 273.15" />
      {active ? (
        <Text size="sm" data-example-duty="">
          Hot water enters at {cx(reading?.T_hot)} °C and the engine computes a cold-water temperature
          of {cx(k?.["T_water_out"])} °C: range {fx(k?.["range_K"], 2)} K.  The wet-bulb temperature of the
          entering air is {cx(k?.["T_wb_in"])} °C: approach {fx(k?.["approach_K"], 2)} K.  The duty the engine
          reports on the water side, Q = L·cp_L·range, is {fx(k?.["Q_kW"], 2)} kW.  The Merkel number of this
          solution is {fmt(k?.["merkelNumber"])} at L/G = {fmt(k?.["L_over_G"])} kg of water per kg of dry gas.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 2: the wet bulb of the entering air ---------------------------
  const dryBulb_K = mode === "classroom" ? knobs["airT"] : undefined;
  const depression = dryBulb_K !== undefined && k?.["T_wb_in"] !== undefined ? dryBulb_K - k["T_wb_in"] : null;
  const coldOverDry = dryBulb_K !== undefined && k?.["T_water_out"] !== undefined ? k["T_water_out"] - dryBulb_K : null;
  const exampleWetBulb = (
    <Example n={2} title="Wet-bulb temperature of the entering air">
      {liveMark("the dry-bulb temperature, the moisture and the dry-gas flow of the air")}
      <OriginMark of="page" arithmetic="wet-bulb depression = dry-bulb temperature − T_wb,in; cold water − dry bulb: a subtraction"
        note="two subtractions of a value set in the controls and a value the engine reports" />
      {active ? (
        <Text size="sm" data-example-wetbulb="">
          The entering air carries Y_in = {fx(k?.["Y_in"], 5)} kg of vapour per kg of dry gas
          {dryBulb_K !== undefined ? <> at a dry-bulb temperature of {cx(dryBulb_K)} °C</> : null}.  The engine&apos;s
          wet-bulb temperature, the root of the adiabatic-saturation relation above, is {cx(k?.["T_wb_in"], 2)} °C
          {depression !== null ? <>, {fx(depression, 2)} K below the dry bulb</> : null}.
          {coldOverDry !== null ? (
            <>  The cold water leaves at {cx(k?.["T_water_out"], 2)} °C, {fx(Math.abs(coldOverDry), 2)} K{" "}
              {coldOverDry >= 0 ? "above" : "below"} the dry-bulb temperature of the air and{" "}
              {fx(k?.["approach_K"], 2)} K above its wet bulb.</>
          ) : null}
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 3: the driving force along the packing ------------------------
  const exampleForce = (
    <Example n={3} title="Driving force at the two ends of the packing">
      {liveMark("the six values of the tower")}
      <OriginMark of="page" arithmetic="driving force = h*(T) − h(T), at a published point of the profile"
        note="each driving force is the difference of two values of the engine's profile" />
      {reading ? (
        <Text size="sm" data-example-force="">
          At the cold end, water at {cx(reading.T_cold)} °C: h* = {fx(reading.hSatCold, 2)} and
          h = {fx(reading.hOpCold, 2)} kJ/kg dry air, a driving force of {fx(reading.forceCold, 2)} kJ/kg.
          At the hot end, water at {cx(reading.T_hot)} °C: h* = {fx(reading.hSatHot, 2)} and
          h = {fx(reading.hOpHot, 2)} kJ/kg dry air, a driving force of {fx(reading.forceHot, 2)} kJ/kg.
          The smallest of the {reading.nPoints} published points is {fx(reading.forceMin, 2)} kJ/kg, where the
          water is at {cx(reading.T_atMin)} °C.  The integrand of Merkel&apos;s integral is the reciprocal of
          these values: the sections of small driving force contribute most of the tower characteristic.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 4: the slope of the operating line and the engine's cp_L ------
  const LG = k?.["L_over_G"];
  const cpL = reading && LG !== undefined && Number.isFinite(LG) && LG !== 0 ? reading.slope / LG : null;
  const exampleLine = (
    <Example n={4} title="Slope of the operating line and the liquid heat capacity">
      {liveMark("the six values of the tower")}
      <OriginMark of="page" arithmetic="slope = (h_hot − h_cold)/(T_hot − T_cold) of the published operating line; cp_L = slope/(L/G)"
        note="one slope of the engine's profile and its quotient by the engine's L/G" />
      {reading ? (
        <Text size="sm" data-example-line="">
          The published operating line rises from {fx(reading.hOpCold, 2)} kJ/kg dry air at {cx(reading.T_cold)} °C
          to {fx(reading.hOpHot, 2)} kJ/kg at {cx(reading.T_hot)} °C: a slope of {fx(reading.slope, 3)} kJ/(kg·K).
          The engine reports L/G = {fx(LG, 4)} kg/kg, so cp_L = slope/(L/G) = {fx(cpL, 3)} kJ/(kg·K): the constant
          liquid heat capacity of the solution, evaluated at the mean of the hot-water temperature and 25 °C.
          The upper end of the line, {fx(reading.hOpHot, 2)} kJ/kg dry air, is the enthalpy of the air leaving
          the tower.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 5: Simpson's rule against the four-point Chebyshev rule -------
  const exampleIntegral = (
    <Example n={5} title="The integral by Simpson's rule and by the four-point Chebyshev rule">
      {liveMark("the six values of the tower")}
      <OriginMark of="page" arithmetic="relative deviation = |Me(Chebyshev) − Me| / Me"
        note="both Merkel numbers are the engine's; no integral is evaluated on the page" />
      {check ? (
        <Text size="sm" data-example-integral="">
          The engine&apos;s Merkel number, by the composite Simpson rule on 200 intervals,
          is {fmt(check.merkel, 8)}; its four-point Chebyshev evaluation of the same integral
          is {fmt(check.chebyshev4, 8)}.  The relative deviation is {check.relDeviation.toExponential(2)}
          {check.nearlyExact
            ? ": on this solution the four-point rule reproduces the integral to better than one part in a thousand."
            : ": on this solution the four points do not resolve the integrand, which is steep where the driving force is small."}
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 6: evaporation and the first-law residual ---------------------
  const gap = k?.["H_closure_gap_kW"], duty = k?.["Q_kW"];
  const gapPct = gap !== undefined && duty !== undefined && Number.isFinite(gap) && Number.isFinite(duty) && duty !== 0
    ? 100 * gap / duty : null;
  const exampleEvaporation = (
    <Example n={6} title="Evaporation, make-up and the first-law residual">
      {liveMark("the six values of the tower")}
      <OriginMark of="page" arithmetic="residual as a percentage of the duty = 100 · H_closure_gap_kW / Q_kW"
        note="one ratio of two values the engine reports" />
      {active ? (
        <Text size="sm" data-example-evaporation="">
          The air enters with Y_in = {fx(k?.["Y_in"], 5)} and leaves, assumed saturated,
          at {cx(k?.["T_air_out"], 2)} °C with Y_out = {fx(k?.["Y_out"], 5)} kg/kg dry gas.  The evaporation is
          {" "}{fx(k?.["evaporation_kg_s"], 5)} kg/s, {fx(k?.["evaporation_pct_of_L"], 2)} % of the water fed; the
          engine reports the same value as the make-up ({fx(k?.["makeup_kg_s"], 5)} kg/s), drift and blowdown
          excluded.  The first-law residual of the four published streams is {fx(gap, 2)} kW
          {gapPct !== null ? <>, {fx(gapPct, 1)} % of the duty of {fx(duty, 2)} kW</> : null}: the enthalpy of
          the evaporated water as liquid at the cold-water temperature, which the constant-L operating line
          leaves out.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 7: the fixed tower over a range of wet bulbs (RECORDED) -------
  const solved = (hotDay.rows as HotDayRow[]).filter((r) => !r.unsolved);
  const coolDay = solved[0]!, hotDayRow = solved[solved.length - 1]!;
  const recorded: EngineRun = { mode: "recorded", case: hotDay.case, commit: hotDay.engineCommit };
  const dWb = hotDayRow.Twb_C! - coolDay.Twb_C!, dCold = hotDayRow.coldWater_C! - coolDay.coldWater_C!;
  const exampleHotDay = (
    <Example n={7} title="One tower over a range of wet-bulb temperatures">
      <OriginMark of="engine" run={recorded} />
      <OriginMark of="page" arithmetic="rise = last row − first row; kelvin of cold water per kelvin of wet bulb = ratio of the two rises"
        note="the two rises and their ratio are the page's arithmetic on the recorded rows" />
      <HotDayTable />
      <Text size="sm" data-example-hotday="">
        From the first row to the last the wet bulb rises by {fx(dWb, 1)} K, from {fx(coolDay.Twb_C, 1)} °C
        to {fx(hotDayRow.Twb_C, 1)} °C, and the cold water by {fx(dCold, 1)} K, from {fx(coolDay.coldWater_C, 1)} °C
        to {fx(hotDayRow.coldWater_C, 1)} °C: {fx(dCold / dWb, 2)} K of cold water per kelvin of wet bulb.  The
        approach narrows from {fx(coolDay.approach_K, 1)} K to {fx(hotDayRow.approach_K, 1)} K and the duty the
        tower takes from the same water falls from {fx(coolDay.Q_kW, 1)} kW to {fx(hotDayRow.Q_kW, 1)} kW.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: MERKEL_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The diagram stands before its own text: its top is on the first screen.
    { id: "diagram", title: MERKEL_STEPS[0]!.title, pieces: [bench(figure), { kind: "step", n: 1 }] },
    section("range-approach", 2, bench(exampleDuty)),
    section("wet-bulb", 3, bench(exampleWetBulb)),
    section("enthalpy", 4),
    section("driving-force", 5, bench(exampleForce)),
    section("operating-line", 6, bench(exampleLine)),
    section("merkel-integral", 7, bench(exampleIntegral)),
    section("air-outlet", 8, bench(exampleEvaporation)),
    section("assumptions", 9),
    section("hot-day", 10, bench(exampleHotDay)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Cooling towers",
    question: MERKEL_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          With a Merkel number of {hotDay.fixed.merkelNumber} and water entering at {hotDay.fixed.hotWater_C} °C,
          the tower of this chapter delivers water at {fx(coolDay.coldWater_C, 1)} °C when the wet bulb
          is {fx(coolDay.Twb_C, 1)} °C (approach {fx(coolDay.approach_K, 1)} K) and
          at {fx(hotDayRow.coldWater_C, 1)} °C when it is {fx(hotDayRow.Twb_C, 1)} °C
          (approach {fx(hotDayRow.approach_K, 1)} K).
        </Text>
        <OriginMark of="engine" run={recorded} />
      </Group>
    ),
    steps: MERKEL_STEPS,
    quiz: MERKEL_QUIZ,
    limits: MERKEL_LIMITS,
    blocks,
  };
  return <LessonDocument tool="merkel" doc={doc} />;
}

// ---- The diagram (either source; the rendering path is unchanged) -----------

function MerkelDiagram({ active, busyOverlay }: {
  active: MerkelUnit;
  /** A newer classroom run is in flight: keep the last diagram visible and
   *  overlay a loader — never a blank. */
  busyOverlay: boolean;
}): JSX.Element {
  const { profile, kpis } = active;
  const T_K = profile.columns[profile.xAxis]!;
  const hOp = profile.columns[OPERATING_COLUMN]!;
  const hSat = profile.columns[SATURATION_COLUMN]!;
  const n = T_K.length;

  // Display axis: °C (unit scaling of the engine's Kelvin, nothing more).
  const Tc = T_K.map(kelvinToC);
  const tWb = kpis?.["T_wb_in"];
  const tWbC = tWb !== undefined && Number.isFinite(tWb) ? kelvinToC(tWb) : undefined;

  // The x-domain includes the inlet wet bulb when the KPI carries it, so the
  // approach is VISIBLE: the water-out end stops short of it.
  const xLoData = Math.min(Tc[0]!, Tc[n - 1]!);
  const xHiData = Math.max(Tc[0]!, Tc[n - 1]!);
  const xLo = (tWbC !== undefined ? Math.min(tWbC, xLoData) : xLoData) - 1;
  const xHi = xHiData + 1;
  const yLoData = Math.min(...hOp, ...hSat);
  const yHiData = Math.max(...hOp, ...hSat);
  const yPad = 0.06 * (yHiData - yLoData || 1);
  const yLo = yLoData - yPad, yHi = yHiData + yPad;

  const toX = (t: number) => FX0 + ((FX1 - FX0) * (t - xLo)) / (xHi - xLo || 1);
  const toY = (h: number) => FY1 - ((FY1 - FY0) * (h - yLo)) / (yHi - yLo || 1);
  const line = (col: number[]) =>
    col.map((h, i) => `${toX(Tc[i]!).toFixed(2)},${toY(h).toFixed(2)}`).join(" ");

  // The shaded driving force: saturation curve forward, operating line back.
  const areaPoints =
    hSat.map((h, i) => `${toX(Tc[i]!).toFixed(2)},${toY(h).toFixed(2)}`)
      .concat([...hOp].map((h, i) => ({ h, i })).reverse()
        .map(({ h, i }) => `${toX(Tc[i]!).toFixed(2)},${toY(h).toFixed(2)}`))
      .join(" ");

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => xLo + f * (xHi - xLo));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => yLo + f * (yHi - yLo));

  return (
    <Box style={{ minWidth: 0 }}>
      {/* ---- The Merkel diagram ---- */}
      <Box style={{ display: "flex", flexDirection: "column" }}>
        <Group gap="md" wrap="wrap" py={2} style={{ flexShrink: 0 }}>
          <Group gap={4} wrap="nowrap" align="center">
            <svg width={26} height={8} aria-hidden>
              <line x1={1} y1={4} x2={25} y2={4} stroke={SAT_COLOR} strokeWidth={2} />
            </svg>
            <Text size="xs" c="dimmed">h*(T), air saturated at the water temperature</Text>
          </Group>
          <Group gap={4} wrap="nowrap" align="center">
            <svg width={26} height={8} aria-hidden>
              <line x1={1} y1={4} x2={25} y2={4} stroke={OP_COLOR} strokeWidth={2} />
            </svg>
            <Text size="xs" c="dimmed">operating line h(T), the bulk air</Text>
          </Group>
          <Group gap={4} wrap="nowrap" align="center">
            <svg width={14} height={12} aria-hidden>
              <rect x={1} y={2} width={12} height={8} fill={AREA_COLOR} opacity={0.15} />
            </svg>
            <Text size="xs" c="dimmed">driving force h* − h (shaded)</Text>
          </Group>
          {tWbC !== undefined && (
            <Group gap={4} wrap="nowrap" align="center">
              <svg width={26} height={8} aria-hidden>
                <line x1={1} y1={4} x2={25} y2={4} stroke={FLOOR_COLOR}
                  strokeWidth={1.4} strokeDasharray="3 3" />
              </svg>
              <Text size="xs" c="dimmed">T_wb,in, wet bulb of the inlet air</Text>
            </Group>
          )}
        </Group>
        <Box style={{ height: 420, position: "relative" }}>
          {busyOverlay && (
            <Box style={{ position: "absolute", inset: 0, display: "flex",
              alignItems: "center", justifyContent: "center", zIndex: 1,
              background: "light-dark(rgba(255,255,255,0.5), rgba(0,0,0,0.35))" }}>
              <Loader size="sm" />
            </Box>
          )}
          <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Merkel diagram: air enthalpy versus water temperature">
            {/* grid + axes */}
            {xTicks.map((t) => (
              <g key={`gx${t}`}>
                <line x1={toX(t)} y1={FY0} x2={toX(t)} y2={FY1}
                  stroke={GRID} strokeWidth={0.6} />
                <text x={toX(t)} y={FY1 + 16} textAnchor="middle"
                  fontSize={11} fill={INK}>{fmtTick(t)}</text>
              </g>
            ))}
            {yTicks.map((h) => (
              <g key={`gy${h}`}>
                <line x1={FX0} y1={toY(h)} x2={FX1} y2={toY(h)}
                  stroke={GRID} strokeWidth={0.6} />
                <text x={FX0 - 6} y={toY(h) + 4} textAnchor="end"
                  fontSize={11} fill={INK}>{fmtTick(h)}</text>
              </g>
            ))}
            <text x={(FX0 + FX1) / 2} y={FH - 6} textAnchor="middle"
              fontSize={12} fill={INK}>water temperature (°C)</text>
            <text x={14} y={(FY0 + FY1) / 2} textAnchor="middle" fontSize={12}
              fill={INK} transform={`rotate(-90 14 ${(FY0 + FY1) / 2})`}>
              h (kJ/kg dry air)
            </text>

            {/* the shaded driving force, UNDER the curves */}
            <polygon points={areaPoints} fill={AREA_COLOR} opacity={0.15}
              stroke="none" />

            {/* the engine's two curves */}
            <polyline points={line(hSat)} fill="none" stroke={SAT_COLOR}
              strokeWidth={2} />
            <polyline points={line(hOp)} fill="none" stroke={OP_COLOR}
              strokeWidth={2} />
            <text x={toX(Tc[n - 1]!) - 6} y={toY(hSat[n - 1]!) + 14}
              textAnchor="end" fontSize={10} fill={SAT_COLOR}>h*(T)</text>
            <text x={toX(Tc[n - 1]!) - 6} y={toY(hOp[n - 1]!) - 8}
              textAnchor="end" fontSize={10} fill={OP_COLOR}>operating</text>

            {/* the profile markers, verbatim (water in / water out) */}
            {(profile.markers ?? []).map((m, i) => (
              <g key={`mk${i}`}>
                <line x1={toX(kelvinToC(m.x))} y1={FY0 + 10}
                  x2={toX(kelvinToC(m.x))} y2={FY1}
                  stroke={MARKER_COLOR} strokeWidth={0.8} strokeDasharray="4 3" />
                <text x={toX(kelvinToC(m.x)) + 4} y={FY0 + 20}
                  fontSize={10} fill={INK}>{m.label}</text>
              </g>
            ))}

            {/* the inlet wet bulb, from the KPI row */}
            {tWbC !== undefined && (
              <g>
                <line x1={toX(tWbC)} y1={FY0 + 10} x2={toX(tWbC)} y2={FY1}
                  stroke={FLOOR_COLOR} strokeWidth={1.4} strokeDasharray="3 3" />
                <line x1={toX(tWbC) - 6} y1={FY1} x2={toX(tWbC) + 6} y2={FY1}
                  stroke={FLOOR_COLOR} strokeWidth={2.5} />
                <text x={toX(tWbC) + 4} y={FY1 - 8} fontSize={10}
                  fill={FLOOR_COLOR}>
                  T_wb,in = {fmt(tWbC, 4)} °C
                </text>
              </g>
            )}
          </svg>
        </Box>
      </Box>
    </Box>
  );
}

// ---- The hot-day record (Example 7) ----------------------------------------

interface HotDayRow {
  dryBulb_C: number; Twb_C?: number; coldWater_C?: number; approach_K?: number;
  range_K?: number; Q_kW?: number; unsolved?: boolean; why?: string;
}

/** The recorded engine sweep behind Example 7: the tower fixed, the weather
 *  moved.  Every number is the engine's own, copied by
 *  bin/curate/c570_merkel_hotday_table.py; a point the engine could not solve is shown with its message. */
export function HotDayTable(): JSX.Element {
  const rows = hotDay.rows as HotDayRow[];
  const pct = Math.round(hotDay.airSweep.relativeHumidity * 100);
  return (
    <Box>
      <Text size="xs" c="dimmed" mb={4}>
        Recorded engine runs ({hotDay.case}, engine commit {hotDay.engineCommit}):
        Merkel number {hotDay.fixed.merkelNumber}, hot water {hotDay.fixed.hotWater_C} °C,
        water {hotDay.fixed.water_kmolh} kmol/h, air at {pct} % relative humidity.
      </Text>
      <Box style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", fontSize: 12, minWidth: 420 }}>
          <thead>
            <tr>
              {["air dry bulb °C", "T_wb °C", "cold water °C", "approach K", "range K", "duty Q kW"].map((h) => (
                <th key={h} style={{ textAlign: "right", padding: "2px 10px", fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => r.unsolved ? (
              <tr key={r.dryBulb_C}>
                <td style={{ textAlign: "right", padding: "2px 10px" }}>{r.dryBulb_C}</td>
                <td colSpan={5} style={{ padding: "2px 10px" }}>no solution, the engine said: {r.why}</td>
              </tr>
            ) : (
              <tr key={r.dryBulb_C}>
                {[r.dryBulb_C, r.Twb_C, r.coldWater_C, r.approach_K, r.range_K, r.Q_kW].map((v, i) => (
                  <td key={i} style={{ textAlign: "right", padding: "2px 10px" }}>
                    {v === undefined ? "—" : i === 0 ? v : v.toFixed(2)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
    </Box>
  );
}
