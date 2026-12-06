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
  WhyDidItNotDryTool -- the chapter "Diagnosis of an underperforming dryer"
  (C535, the handbook form: docs/design/c535-handbook-chapter.md; the tool id
  `why-did-it-not-dry` is kept).

  THE TASK, in one sentence: a dryer leaves its product wetter than specified;
  the reader finds, from the dryer's own numbers, whether the air, the
  residence time or the equilibrium with the air set the limit, and what each
  remedy moves.

  The page is a LessonDoc in the handbook form of the one renderer
  (lessonDocument.tsx): the table of four engine runs and its control first,
  drawn at once; then one section per subject (whyDidItNotDryLesson.ts), the
  worked examples where their quantity is defined, the problems last.  Nothing
  waits for an answer.

    Example 1  the feed and the product of the four runs on both bases;
    Example 2  the sugar dryer over a range of air flows (a sweep);
    Example 3  the four dryers given twice the residence time (one more run:
               the spray dryer with its chamber height doubled);
    Example 4  one tray in five airs of rising humidity (choupoBatch);
    Example 5  four remedies applied to one co-current dryer (a RECORDED run).

  ZERO PHYSICS IN TYPESCRIPT.  Every X, a_w, T and residence time is a KPI or
  a column of a run of a bundled witness (solidDryer01/02, evapDryer02,
  sprayDryer06, dryer01), in the shipped WASM.  The TypeScript orders, takes
  ratios and converts bases, and says which of those it did.  The limit of a
  row is dryingBalance.dryerVerdict: an ordering of the row's own numbers
  against declared tolerances.  No particle temperature is shown anywhere.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Badge, Box, Group, Loader, NumberInput, Stack, Table, Text, Title,
} from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  useMethodRun, useMethodRunSweep, type DictOverride, type MethodRunState,
} from "../../case/methodRun.js";
import { DryChart, type ChartGuide, type ChartSeries } from "./DryChart.js";
import {
  VERDICT_CASES, VERDICT_TOLERANCE, W_SOLID_RICH, W_SPRAY_COARSE, W_TRAY,
  authoredFlow, declaredNumber, dryerVerdict, dryFromWet, scaledFlowOverrides, shareRemoved,
  timeToReach, waterPerTonneProduct, wetFromDry,
  type DryerFacts, type Verdict, type VerdictResult,
} from "./dryingBalance.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { WHY_LIMITS, WHY_OPENING, WHY_QUIZ, WHY_STEPS } from "./whyDidItNotDryLesson.js";
import {
  buildDiagnoseDecision, decidingNumbers, loadDiagnoseRecording, observedTime, remedyRows,
  type RecordedDiagnose,
} from "./whyDidItNotDryDecision.js";

const g4 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—";
const BOX = {
  border: "1px solid var(--mantine-color-default-border)", borderRadius: 4,
} as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** The live run an engine mark of this page names (the case, what moves it). */
const liveRun = (caseName: string, responds: string[] | undefined, busy: boolean, runKey?: string | number): EngineRun =>
  ({ mode: "live", case: caseName, ...(responds ? { responds } : {}), busy, ...(runKey !== undefined ? { runKey } : {}) });
const shortName = (witness: string): string => witness.split("/").pop() ?? witness;
const FOUR_CASES = VERDICT_CASES.map((c) => shortName(c.witness)).join(", ");

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, card, children }: {
  n: number; title: string; card: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n} data-card={card} style={BOX}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The unit's KPI block of a run, or undefined. */
function blockOf(r: RunResult | null | undefined, unit: string): { [k: string]: number } | undefined {
  return r?.kpis?.[unit];
}

/** The engine numbers a verdict may read, lifted from a unit's KPI block. */
export function factsOf(b: { [k: string]: number } | undefined): DryerFacts {
  const read = (k: string): number | null => {
    const v = b?.[k];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  return {
    Xinitial: read("X_initial"), Xfinal: read("X_final"), Xeq: read("X_equilibrium"),
    exhaustAw: read("exhaust_humidity"), Tout: read("T_out"), Twb: read("T_wetbulb"),
    residence: read("residenceTime"),
  };
}

export const VERDICT_COLOR: Readonly<Record<Verdict, string>> = {
  "air-limited": "orange", "time-limited": "grape",
  "isotherm-bound": "teal", "not-classified": "gray",
};
const VERDICT_DOT: Readonly<Record<Verdict, string>> = {
  "air-limited": "#f08c00", "time-limited": "#ae3ec9",
  "isotherm-bound": "#12b886", "not-classified": "#868e96",
};
/** The chapter's name of each limit (dryingBalance keeps its own identifiers). */
export const LIMIT_NAME: Readonly<Record<Verdict, string>> = {
  "air-limited": "air-limited", "time-limited": "time-limited",
  "isotherm-bound": "equilibrium-limited", "not-classified": "not classified",
};

function VerdictChip({ v }: { v: VerdictResult }): JSX.Element {
  return (
    <Badge variant="light" color={VERDICT_COLOR[v.verdict]} tt="none" data-verdict={v.verdict}>
      {LIMIT_NAME[v.verdict]}
      {v.detail ? ` (${v.detail})` : ""}
    </Badge>
  );
}

// ---- The control: the sugar dryer's inlet air -------------------------------

const AIR_SPECIES = ["water", "N2", "O2", "Ar"] as const;
const AIR_FILE = "0/hotAir";

/** The knob's descriptor.  `def` is the witness's own authored total (the
 *  test holds it to the bundled text). */
export const AIR_KNOB = {
  id: "airFlow", label: "inlet air flow of the sugar dryer (solidDryer01)", unit: "kmol/h",
  min: 20, max: 1000, step: 10, def: 800,
  why: "the control multiplies the four authored air flows by one ratio, so the "
    + "composition and the temperature of the air are unchanged: only its flow moves",
} as const;

/** The sweep's points, kmol/h: where the sugar dryer leaves its equilibrium moisture. */
export const AIR_SWEEP: readonly number[] = [25, 50, 100, 200, 400, 800];

function airOverrides(flow: number): DictOverride[] {
  return scaledFlowOverrides(W_SOLID_RICH, AIR_FILE, AIR_SPECIES,
    flow / authoredFlow(W_SOLID_RICH, AIR_FILE, AIR_SPECIES));
}

// ---- The spray dryer with twice its chamber height (Example 3) --------------

const SPRAY_FILE = "system/flowsheetDict";
/** The chamber height the coarse-spray witness declares, m (read from its text; null if absent). */
export const SPRAY_HEIGHT = declaredNumber(W_SPRAY_COARSE, SPRAY_FILE, "chamberHeight");
/** The override of Example 3: the witness's own chamber height, doubled. */
export function tallChamberOverrides(): DictOverride[] {
  return SPRAY_HEIGHT === null ? []
    : [{ file: SPRAY_FILE, key: "chamberHeight", value: 2 * SPRAY_HEIGHT, unit: "m" }];
}

// ---- The table of the four dryers, and its control ---------------------------

interface FactsRow { id: string; label: string; f: DryerFacts; v: VerdictResult | null; note?: string }

function FactsTable({ rows }: { rows: FactsRow[] }): JSX.Element {
  return (
    <Box style={SCROLL}>
      <Table withTableBorder withColumnBorders fz="xs" data-verdict-table="">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Run</Table.Th><Table.Th>X in, kg/kg</Table.Th><Table.Th>X out, kg/kg</Table.Th>
            <Table.Th>X_eq, kg/kg</Table.Th><Table.Th>exhaust a_w</Table.Th>
            <Table.Th>T_out - T_wb, K</Table.Th><Table.Th>residence, s</Table.Th>
            <Table.Th>limit</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.id} data-verdict-row={r.id}>
              <Table.Td>{r.label}{r.note ? <Text size="xs" c="dimmed">{r.note}</Text> : null}</Table.Td>
              <Table.Td>{g4(r.f.Xinitial)}</Table.Td>
              <Table.Td>{g4(r.f.Xfinal)}</Table.Td>
              <Table.Td>{r.f.Xeq === null ? "no isotherm" : g4(r.f.Xeq)}</Table.Td>
              <Table.Td>{r.f.exhaustAw === null ? "not published" : g4(r.f.exhaustAw)}</Table.Td>
              <Table.Td>{r.f.Tout !== null && r.f.Twb !== null ? g4(r.f.Tout - r.f.Twb) : "—"}</Table.Td>
              <Table.Td>{r.f.residence === null ? "none" : g4(r.f.residence)}</Table.Td>
              <Table.Td data-col="verdict">{r.v ? <VerdictChip v={r.v} /> : <Text size="xs" c="dimmed">running</Text>}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function caseRows(runs: readonly MethodRunState[]): FactsRow[] {
  return VERDICT_CASES.map((c, i) => {
    const f = factsOf(blockOf(runs[i]?.result, c.unit));
    return { id: c.id, label: c.label, note: c.note, f,
      v: runs[i]?.result ? dryerVerdict(f, c.kinetics) : null };
  });
}

function FourDryers({ runs, live, flow, onFlow }: {
  runs: readonly MethodRunState[]; live: MethodRunState; flow: number; onFlow: (v: number) => void;
}): JSX.Element {
  const liveF = factsOf(blockOf(live.result, "solidDryer"));
  const liveV = live.result ? dryerVerdict(liveF, false) : null;
  const rows: FactsRow[] = [...caseRows(runs), {
    id: "live-air", label: `Sugar dryer at the air flow set below: ${flow} kmol/h (solidDryer01)`,
    f: liveF, v: liveV,
  }];
  const problems = [...runs.map((r) => r.err), live.err].filter((e): e is string => !!e);
  return (
    <Box data-card="four-dryers">
      <FactsTable rows={rows} />
      <OriginMark of={["engine", "page", "assumption"]}
        run={liveRun(FOUR_CASES, ["the inlet air flow of the sugar dryer (the last row)"],
          live.busy || runs.some((r) => r.busy), flow)}
        set={["the inlet air flow of the last row"]}
        arithmetic="the limit orders the engine's numbers of the row against the tolerances printed under the table; T_out - T_wb is a subtraction"
        note="five runs of bundled cases in this browser (choupoSolve); the limit is the page's ordering of the row's numbers, not an engine output" />
      <Group gap="md" align="flex-start" wrap="wrap" mt={4}>
        <Box w={260} maw="100%">
          <KnobSlider knob={AIR_KNOB} value={flow} onChange={onFlow} showWhy />
        </Box>
        <Box style={{ flex: 1, minWidth: 260 }}>
          <Text size="xs" c="dimmed" data-tolerances="">
            Tolerances: exhaust saturated at a_w &gt;= {1 - VERDICT_TOLERANCE.sat} (ε_sat = {VERDICT_TOLERANCE.sat});
            outlet at the wet bulb within δ_T = {VERDICT_TOLERANCE.floorK} K; at equilibrium within
            ε_iso = {100 * VERDICT_TOLERANCE.iso} % of X_eq; dry below X_dry = {VERDICT_TOLERANCE.dry} kg/kg.
            Pressure and temperatures are those each case declares.
          </Text>
          <Box mt={4} data-verdict-reasons="">
            {rows.map((r) => r.v && (
              <Text key={r.id} size="xs" c="dimmed">
                <strong>{r.label.split(" (")[0]!.split(":")[0]}:</strong> {r.v.reason}.
              </Text>
            ))}
          </Box>
        </Box>
      </Group>
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Box>
  );
}

// ---- Example 1: the two bases -------------------------------------------------

function ExampleBasis({ runs }: { runs: readonly MethodRunState[] }): JSX.Element {
  const [wetPct, setWetPct] = useState<number | string>(10);
  const w = Number(wetPct) / 100;
  const X = dryFromWet(w);
  const evapAt = VERDICT_CASES.findIndex((c) => c.id === "evap-starved");
  const evap = evapAt >= 0 ? factsOf(blockOf(runs[evapAt]?.result, VERDICT_CASES[evapAt]!.unit)) : null;
  return (
    <Example n={1} title="Feed and product of the four dryers on both bases" card="basis">
      <OriginMark of={["page", "engine", "assumption"]}
        run={liveRun(FOUR_CASES, undefined, runs.some((r) => r.busy))}
        set={["the wet-basis moisture of the converter"]}
        arithmetic="w = X / (1 + X) and X = w / (1 - w); the fraction removed is (X_in - X_out) / X_in; the water removed per tonne of product is 1000 (X_in - X_out) / (1 + X_out)"
        note="the converter is algebra on the two definitions; the rows are the feed and the product of the four runs of the first table" />
      <Group gap="md" align="flex-end">
        <NumberInput label="moisture on the wet basis, %" value={wetPct} onChange={setWetPct}
          min={0} max={99} step={1} w={190} size="xs" />
        <Text size="sm" data-converted="">
          is X = <strong>{g4(X)}</strong> kg water per kg dry solid
        </Text>
      </Group>
      <Text size="sm">
        Equal steps on the wet basis are unequal quantities of water.  From 50 % to 45 % on the wet basis the
        water of the solid falls by {g4(100 * shareRemoved(dryFromWet(0.5), dryFromWet(0.45)))} %; from 10 % to
        5 %, by {g4(100 * shareRemoved(dryFromWet(0.1), dryFromWet(0.05)))} %.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-basis-table="">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Run</Table.Th>
              <Table.Th>feed X, kg/kg</Table.Th><Table.Th>feed, % wet basis</Table.Th>
              <Table.Th>product X, kg/kg</Table.Th><Table.Th>product, % wet basis</Table.Th>
              <Table.Th>engine kpi moisture_pct_wb</Table.Th>
              <Table.Th>water removed, % of the feed&apos;s</Table.Th>
              <Table.Th>water removed per tonne of product, kg</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {VERDICT_CASES.map((c, i) => {
              const b = blockOf(runs[i]?.result, c.unit);
              const f = factsOf(b);
              const have = f.Xinitial !== null && f.Xfinal !== null;
              return (
                <Table.Tr key={c.id} data-basis-row={c.id}>
                  <Table.Td>{c.label}</Table.Td>
                  <Table.Td>{g4(f.Xinitial)}</Table.Td>
                  <Table.Td>{have ? g4(100 * wetFromDry(f.Xinitial!)) : "—"}</Table.Td>
                  <Table.Td>{g4(f.Xfinal)}</Table.Td>
                  <Table.Td data-col="wet-out">{have ? g4(100 * wetFromDry(f.Xfinal!)) : "—"}</Table.Td>
                  <Table.Td data-col="kpi-wet">{g4(b?.["moisture_pct_wb"])}</Table.Td>
                  <Table.Td>{have ? g4(100 * shareRemoved(f.Xinitial!, f.Xfinal!)) : "—"}</Table.Td>
                  <Table.Td>{have ? g4(waterPerTonneProduct(f.Xinitial!, f.Xfinal!)) : "—"}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-basis-reading="">
        The fifth column is computed here from the product&apos;s X; the sixth is the engine&apos;s own kpi, and
        the two agree.
        {evap && evap.Xinitial !== null && evap.Xfinal !== null
          ? ` The product of the evaporative dryer is ${g4(100 * wetFromDry(evap.Xfinal))} % water on the wet basis, `
            + `and ${g4(100 * (1 - shareRemoved(evap.Xinitial, evap.Xfinal)))} % of the water of its feed is still in it: `
            + "the second figure is visible only on the dry basis."
          : ""}
      </Text>
    </Example>
  );
}

// ---- Example 2: the sugar dryer against its air flow --------------------------

function ExampleAirSweep({ sweep }: {
  sweep: { results: (RunResult | null)[]; errs: (string | null)[]; busy: boolean };
}): JSX.Element {
  const pts = AIR_SWEEP.map((q, i) => {
    const f = factsOf(blockOf(sweep.results[i], "solidDryer"));
    return { q, f, v: sweep.results[i] ? dryerVerdict(f, false) : null };
  });
  const series: ChartSeries[] = [{
    id: "xfinal", label: "X out (engine), coloured by limit", color: "#4263eb", dots: true,
    pts: pts.filter((p) => p.f.Xfinal !== null).map((p) => [p.q, p.f.Xfinal!] as const),
    dotColors: pts.filter((p) => p.f.Xfinal !== null)
      .map((p) => (p.v ? VERDICT_DOT[p.v.verdict] : "#868e96")),
  }];
  const xeq = pts.map((p) => p.f.Xeq).find((v) => v !== null) ?? null;
  const guides: ChartGuide[] = xeq !== null
    ? [{ dir: "h", at: xeq, label: "X_eq of the inlet air", color: "#12b886" }] : [];
  // The reading: the smallest flow of the sweep at equilibrium, the largest that is air-limited.
  const atEq = pts.filter((p) => p.v?.verdict === "isotherm-bound").map((p) => p.q);
  const starved = pts.filter((p) => p.v?.verdict === "air-limited").map((p) => p.q);
  const problems = sweep.errs.filter((e): e is string => !!e);
  return (
    <Example n={2} title="Product moisture of the sugar dryer against its air flow" card="air-sweep">
      <OriginMark of={["engine", "page", "assumption"]}
        run={liveRun(shortName(W_SOLID_RICH), undefined, sweep.busy, "air-sweep")}
        assumed="the six air flows of the sweep"
        arithmetic="the limit of each point is the ordering of the first section"
        note="one run of solidDryer01 per point (choupoSolve), every flow of its hot air multiplied by one ratio" />
      <Text size="sm">
        The solid dryer of the first row is run at {AIR_SWEEP.length} air flows; the feed, and the temperature
        and composition of the air, are unchanged.  Abscissa: the flow of humid air, kmol/h.  Ordinate: the
        product moisture X, kg of water per kg of dry solid.  The horizontal line is X_eq at the water
        activity of the inlet air, which the flow does not move.
      </Text>
      <Box data-sweep="air">
        <DryChart series={series} guides={guides} xLabel="inlet air flow, kmol/h"
          yLabel="X out, kg/kg dry solid" aria="Product moisture of the sugar dryer against its inlet air flow" xDomain={[0, 850]}
          yZero />
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-sweep-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>air, kmol/h</Table.Th><Table.Th>X out, kg/kg</Table.Th>
            <Table.Th>exhaust a_w</Table.Th><Table.Th>T_out - T_wb, K</Table.Th><Table.Th>limit</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {pts.map((p) => (
              <Table.Tr key={p.q}>
                <Table.Td>{p.q}</Table.Td><Table.Td>{g4(p.f.Xfinal)}</Table.Td>
                <Table.Td>{g4(p.f.exhaustAw)}</Table.Td>
                <Table.Td>{p.f.Tout !== null && p.f.Twb !== null ? g4(p.f.Tout - p.f.Twb) : "—"}</Table.Td>
                <Table.Td>{p.v ? <VerdictChip v={p.v} /> : (sweep.busy ? <Loader size="xs" /> : "—")}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      {atEq.length > 0 && starved.length > 0 && (
        <Text size="sm" data-sweep-reading="">
          Up to {Math.max(...starved)} kmol/h the dryer is air-limited and the product moisture falls as the
          flow rises; from {Math.min(...atEq)} kmol/h the product is at X_eq = {g4(xeq)} kg/kg and more air
          changes nothing.  The transition lies between these two flows of the sweep.
        </Text>
      )}
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Example>
  );
}

// ---- Example 3: twice the residence time --------------------------------------

function ExampleDoubleTime({ runs, tall }: { runs: readonly MethodRunState[]; tall: MethodRunState }): JSX.Element {
  const rows = caseRows(runs);
  const tallF = factsOf(blockOf(tall.result, "dryer"));
  const tallV = tall.result ? dryerVerdict(tallF, true) : null;
  const verdicts = rows.map((r) => r.v?.verdict ?? null);
  const observed = runs.some((r) => r.busy) ? null : observedTime(verdicts);
  const classified = verdicts.filter((v) => v !== null && v !== "not-classified").length;
  const timed = verdicts.filter((v) => v === "time-limited").length;
  const problems = [tall.err].filter((e): e is string => !!e);
  return (
    <Example n={3} title="Effect of twice the residence time on the four dryers" card="double-time">
      <OriginMark of={["engine", "page", "assumption"]}
        run={liveRun(`${FOUR_CASES}; ${shortName(W_SPRAY_COARSE)} with its chamber height doubled`, undefined,
          tall.busy || runs.some((r) => r.busy), "tall")}
        assumed="the factor of two on the chamber height"
        arithmetic="the limits are the ordering of the first section; the count of time-limited rows"
        note="the four runs of the first table, and one more run of the spray dryer with the chamber height its case declares multiplied by two" />
      <Text size="sm">
        The question put to each dryer of the table is whether twice the residence time would bring its product
        to specification.  For the spray dryer the engine answers directly: its chamber height
        {SPRAY_HEIGHT !== null ? `, ${g4(SPRAY_HEIGHT)} m in the case, is set to ${g4(2 * SPRAY_HEIGHT)} m` : " is doubled"} and
        the case is run again.  The solid dryer and the evaporative dryer are steady balances whose result is
        already the long-time value.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-double-time-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>Run</Table.Th><Table.Th>limit</Table.Th><Table.Th>residence, s</Table.Th>
            <Table.Th>X out, kg/kg</Table.Th><Table.Th>with twice the residence time</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r, i) => {
              const c = VERDICT_CASES[i]!;
              return (
                <Table.Tr key={r.id} data-double-time-row={r.id}>
                  <Table.Td>{r.label}</Table.Td>
                  <Table.Td>{r.v ? <VerdictChip v={r.v} /> : <Text size="xs" c="dimmed">running</Text>}</Table.Td>
                  <Table.Td>{r.f.residence === null ? "none" : g4(r.f.residence)}</Table.Td>
                  <Table.Td>{g4(r.f.Xfinal)}</Table.Td>
                  <Table.Td>
                    {!c.kinetics
                      ? "unchanged: a steady balance, already at its long-time value"
                      : tallV
                        ? <>residence {g4(tallF.residence)} s; X out = {g4(tallF.Xfinal)} kg/kg against
                          X_eq = {g4(tallF.Xeq)} kg/kg; <VerdictChip v={tallV} /></>
                        : (tall.busy ? <Loader size="xs" /> : "—")}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      {observed !== null && (
        <Text size="sm" data-double-time-reading="" data-observed={observed}>
          {observed === 2
            ? `None of the ${classified} classified dryers is time-limited: a longer residence time lowers the product moisture of none of them.`
            : observed === 0
              ? `All ${classified} classified dryers are time-limited: a longer residence time lowers the product moisture of each.`
              : `Of the ${classified} classified dryers, ${timed} ${timed === 1 ? "is" : "are"} time-limited, and only there does a longer residence time lower the product moisture.`}
          {" "}An air-limited dryer has used the capacity or the heat of its gas, and a dryer at equilibrium has
          reached the lower bound of its gas: in neither does the residence time enter.
          {tallV && tallF.Xfinal !== null && tallF.Xeq !== null
            ? tallV.verdict === "isotherm-bound"
              ? " With twice the chamber height the powder of the spray dryer is within tolerance of its equilibrium moisture: the dryer is then equilibrium-limited, and further height would change nothing."
              : tallV.verdict === "time-limited"
                ? ` With twice the chamber height the powder of the spray dryer is still ${g4(100 * (tallF.Xfinal / tallF.Xeq - 1))} % above its equilibrium moisture: the dryer remains time-limited.`
                : ""
            : ""}
        </Text>
      )}
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Example>
  );
}

// ---- Example 4: one tray in five airs -----------------------------------------

/** The humidities of the tray's air, kg/kg dry carrier.  Every one is below
 *  saturation at the tray's 333.15 K (about 0.15 kg/kg). */
export const HUMID_DAYS: readonly number[] = [0.002, 0.006, 0.01, 0.014, 0.018];
/** The run horizon of the five tray runs, s: long enough for each curve to approach its bound. */
export const HUMID_END_TIME = 6000;

export const SPEC_KNOB = {
  id: "spec", label: "specification X_spec (kg/kg dry solid)",
  min: 0.005, max: 0.1, step: 0.005, def: 0.02,
  why: "the moisture the product must reach, drawn as a horizontal line on the chart",
} as const;

const DAY_COLORS = ["#1c7ed6", "#37b24d", "#f59f00", "#e8590c", "#c92a2a"];

function ExampleHumid({ spec, onSpec, sweep }: {
  spec: number; onSpec: (v: number) => void;
  sweep: { results: (RunResult | null)[]; errs: (string | null)[]; busy: boolean };
}): JSX.Element {
  const rows = HUMID_DAYS.map((Y, i) => {
    const r = sweep.results[i];
    const b = blockOf(r, "dryer");
    const tr = r?.trajectory;
    const X = tr?.vars["dryer.X_kg_kg"];
    const Xeq = b?.["X_equilibrium"] ?? null;
    return {
      Y, i, Xeq, t: tr?.t, X,
      reach: Xeq !== null ? spec > Xeq : null,
      time: tr && X ? timeToReach(tr.t, X, spec) : null,
    };
  });
  const series: ChartSeries[] = rows.filter((r) => r.t && r.X).map((r) => ({
    id: `Y${r.Y}`, label: `Y = ${r.Y}`, color: DAY_COLORS[r.i]!,
    pts: r.t!.map((t, k) => [t, r.X![k]!] as const),
  }));
  const guides: ChartGuide[] = [
    { dir: "h", at: spec, label: "specification", color: "#495057", dash: "" },
    ...rows.filter((r) => r.Xeq !== null).map((r) => ({
      dir: "h" as const, at: r.Xeq!, label: "", color: DAY_COLORS[r.i]!, dash: "2 4",
    })),
  ];
  const airT = declaredNumber(W_TRAY, "system/flowsheetDict", "T", "air");
  const known = rows.filter((r) => r.reach !== null);
  const below = known.filter((r) => r.reach === false);
  const problems = sweep.errs.filter((e): e is string => !!e);
  return (
    <Example n={4} title="One tray in five airs of rising humidity" card="humid-day">
      <OriginMark of={["engine", "page", "assumption"]}
        run={liveRun(shortName(W_TRAY), undefined, sweep.busy, `${spec}`)}
        set={["the specification"]}
        assumed="the five humidities of the air and the horizon of the runs"
        arithmetic="the specification against X_eq is an ordering; the time is read off the engine's X(t) column, interpolated between two samples"
        note="five runs of the tray case (choupoBatch), the humidity of its air moved; the specification changes only the reading, not the runs" />
      <Text size="sm">
        One tray of sugar is dried in air at {airT !== null ? `${g4(airT)} K` : "the temperature its case declares"} and
        five humidities Y.  Abscissa: time, s.  Ordinate: the moisture X of the solid, kg of water per kg of dry
        solid.  The dotted line of each colour is X_eq in that air, a result of the engine; the solid line is the
        specification set in the control.
      </Text>
      <Box w={300} maw="100%"><KnobSlider knob={SPEC_KNOB} value={spec} onChange={onSpec} /></Box>
      <Box data-sweep="humid">
        <DryChart series={series} guides={guides} xLabel="time, s" yLabel="X, kg/kg dry solid"
          aria="Moisture against time of one tray in five airs of different humidity, with the equilibrium moisture of each air dotted"
          yZero xZero />
        {sweep.busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">integrating five trays</Text></Group>}
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-humid-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>air humidity Y, kg/kg dry gas</Table.Th><Table.Th>X_eq (engine), kg/kg</Table.Th>
            <Table.Th>X_spec above X_eq?</Table.Th><Table.Th>time to X_spec, s</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.Y} data-humid-row={r.Y}>
                <Table.Td>{r.Y}</Table.Td><Table.Td>{g4(r.Xeq)}</Table.Td>
                <Table.Td>{r.reach === null ? "—" : r.reach ? "yes: attainable" : "no: unattainable in this air"}</Table.Td>
                <Table.Td>{r.reach === false ? "never"
                  : r.time === null ? (r.t ? `not within ${HUMID_END_TIME} s` : "—") : g4(r.time)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      {known.length > 0 && (
        <Text size="sm" data-humid-reading="">
          A specification of X = {spec} kg/kg lies below X_eq in {below.length} of the {known.length} airs
          {below.length > 0 ? ` (Y >= ${Math.min(...below.map((r) => r.Y))} kg/kg)` : ""}: there no drying time
          attains it.  Where it is attainable, the time is read from the computed curve and is bounded by the
          horizon of the run, {HUMID_END_TIME} s; it lengthens as X_eq approaches the specification, the rate
          of the falling period being proportional to the distance from X_eq in this case.
        </Text>
      )}
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Example>
  );
}

// ---- Example 5: four remedies on one dryer (a RECORDED run) -------------------

function ExampleRemedies({ rec }: { rec: RecordedDiagnose | null }): JSX.Element {
  const rows = rec ? remedyRows(rec) : null;
  if (!rec || !rows) {
    return (
      <Example n={5} title="Four remedies applied to one co-current dryer" card="stored-decision">
        <Text size="sm" c="dimmed" data-example-unrecorded="">
          This example is drawn from a recorded engine run of the case convDryer01_sugar_curve, and the
          recording is absent from this build.
        </Text>
      </Example>
    );
  }
  const base = rows.find((r) => r.id === "asIs")!;
  const remedies = rows.filter((r) => r.id !== "asIs");
  const met = remedies.filter((r) => r.meets);
  const baseOpt = rec.options.find((o) => o.id === "asIs")!;
  const win = met.length === 1 ? rec.options.find((o) => o.id === met[0]!.id)! : null;
  const d = win ? decidingNumbers(win, baseOpt) : null;
  return (
    <Example n={5} title="Four remedies applied to one co-current dryer" card="stored-decision">
      <OriginMark of={["engine", "assumption"]}
        run={{ mode: "recorded", case: rec.case, commit: rec.engineCommit }}
        assumed="the specification, and the input each remedy moves" />
      <OriginMark of="page" arithmetic="X out over the X out of the unchanged dryer; X out against the specification"
        note="the ratio to the unchanged dryer and the comparison with the specification are the page's" />
      <Text size="sm">
        A co-current convective dryer of sugar leaves X = {g4(base.Xfinal)} kg/kg against a specification of
        X = {g4(rec.specification)} kg/kg.  The equilibrium moisture of its inlet air is {g4(base.Xeq)} kg/kg, below
        both, and its exhaust carries Y = {g4(base.Yout)} kg/kg at {g4(base.Tout)} K.  Each remedy moves one input
        of the case and the engine is run again.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-remedies-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>remedy</Table.Th><Table.Th>input moved</Table.Th><Table.Th>X out, kg/kg</Table.Th>
            <Table.Th>X out, % of the unchanged dryer&apos;s</Table.Th><Table.Th>X_eq of the inlet air, kg/kg</Table.Th>
            <Table.Th>exhaust Y, kg/kg dry gas</Table.Th><Table.Th>exhaust T, K</Table.Th>
            <Table.Th>below X_spec = {g4(rec.specification)}?</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.id} data-remedy-row={r.id}>
                <Table.Td>{r.label}</Table.Td><Table.Td>{r.moved}</Table.Td>
                <Table.Td>{g4(r.Xfinal)}</Table.Td><Table.Td>{g4(100 * r.ratio)}</Table.Td>
                <Table.Td>{g4(r.Xeq)}</Table.Td><Table.Td>{g4(r.Yout)}</Table.Td><Table.Td>{g4(r.Tout)}</Table.Td>
                <Table.Td>{r.meets ? "yes" : "no"}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-remedies-reading="">
        {met.length === 0
          ? "None of the remedies brings the product below the specification."
          : `${met.length} of the ${remedies.length} remedies ${met.length === 1 ? "brings" : "bring"} the product below the specification: ${met.map((r) => `"${r.label}"`).join(", ")}.`}
        {base.Xfinal > (1 + VERDICT_TOLERANCE.iso) * base.Xeq
          ? " The product of the unchanged dryer is above the equilibrium moisture of its inlet air by more than the tolerance of the first section, so the dryer is not equilibrium-limited, and the remedy that lowers that equilibrium moisture is not the one required."
          : ""}
        {d ? ` Against the unchanged dryer, the exhaust of the remedy that meets the specification is ${d.wetter ? "more humid" : "less humid"} and ${d.hotter ? "hotter" : "cooler"}${d.wetter && !d.hotter ? ": the same inlet gas has given up more of its heat and taken up more water" : ""}.` : ""}
        {" "}The fourth column gives the effect of each remedy on the product moisture.
      </Text>
    </Example>
  );
}

// ---- The page ---------------------------------------------------------------

const NO_OVERRIDES: readonly DictOverride[] = [];

/** The sections of the chapter, as data: the table first, then one section per
 *  subject with its worked example.  Exported so a test can read the sequence. */
export function whyBlocks(parts: {
  table: React.ReactNode; basis: React.ReactNode; airSweep: React.ReactNode; doubleTime: React.ReactNode;
  humid: React.ReactNode; remedies: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: WHY_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    //  The table stands before its own text: its top is on the first screen.
    { id: "four-dryers", title: WHY_STEPS[0]!.title, pieces: [bench(parts.table), { kind: "step", n: 1 }] },
    section("basis", 2, bench(parts.basis)),
    section("air-limited", 3, bench(parts.airSweep)),
    section("time-limited", 4, bench(parts.doubleTime)),
    section("equilibrium-limited", 5, bench(parts.humid)),
    section("remedies", 6, bench(parts.remedies)),
  ];
}

export function WhyDidItNotDryTool({ recorded }: { recorded?: RecordedDiagnose | null } = {}): JSX.Element {
  // The four fixed runs (hook order is constant: one per row of the table).
  const r0 = useMethodRun(VERDICT_CASES[0]!.witness, NO_OVERRIDES, "", "choupoSolve");
  const r1 = useMethodRun(VERDICT_CASES[1]!.witness, NO_OVERRIDES, "", "choupoSolve");
  const r2 = useMethodRun(VERDICT_CASES[2]!.witness, NO_OVERRIDES, "", "choupoSolve");
  const r3 = useMethodRun(VERDICT_CASES[3]!.witness, NO_OVERRIDES, "", "choupoSolve");
  const runs = [r0, r1, r2, r3];

  const [flow, setFlow] = useState<number>(AIR_KNOB.def);
  const liveOv = useMemo(() => airOverrides(flow), [flow]);
  const live = useMethodRun(W_SOLID_RICH, liveOv, String(flow), "choupoSolve");

  const airSets = useMemo(() => AIR_SWEEP.map((q) => airOverrides(q)), []);
  const airSweep = useMethodRunSweep(W_SOLID_RICH, airSets, "air", "choupoSolve");

  const tallOv = useMemo(() => tallChamberOverrides(), []);
  const tall = useMethodRun(tallOv.length > 0 ? W_SPRAY_COARSE : null, tallOv, "tall", "choupoSolve");

  const [spec, setSpec] = useState<number>(SPEC_KNOB.def);
  const humidSets = useMemo(() => HUMID_DAYS.map((Y): DictOverride[] => [
    { file: "system/flowsheetDict", key: "Y", value: Y },
    { file: "system/controlDict", key: "endTime", value: HUMID_END_TIME },
  ]), []);
  const humid = useMethodRunSweep(W_TRAY, humidSets, "humid", "choupoBatch");

  const decision = recorded !== undefined ? recorded : loadDiagnoseRecording();
  const built = decision ? buildDiagnoseDecision(decision) : null;

  // The one number of the opening paragraph: the second row of the table, live.
  const lead = VERDICT_CASES[1]!;
  const leadF = factsOf(blockOf(r1.result, lead.unit));
  const leadV = r1.result ? dryerVerdict(leadF, lead.kinetics) : null;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Diagnosis of an underperforming dryer",
    question: WHY_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {lead.label}: X out = {g4(leadF.Xfinal)} kg/kg against X_eq = {g4(leadF.Xeq)} kg/kg, exhaust
          a_w = {g4(leadF.exhaustAw)}.
        </Text>
        {leadV && <VerdictChip v={leadV} />}
        <OriginMark of={["engine", "page"]} run={liveRun(shortName(lead.witness), undefined, r1.busy)}
          arithmetic="the limit orders the three numbers against the tolerances printed under the table" />
      </Group>
    ),
    steps: WHY_STEPS,
    quiz: WHY_QUIZ,
    limits: WHY_LIMITS,
    blocks: whyBlocks({
      table: <FourDryers runs={runs} live={live} flow={flow} onFlow={setFlow} />,
      basis: <ExampleBasis runs={runs} />,
      airSweep: <ExampleAirSweep sweep={airSweep} />,
      doubleTime: <ExampleDoubleTime runs={runs} tall={tall} />,
      humid: <ExampleHumid spec={spec} onSpec={setSpec} sweep={humid} />,
      remedies: <ExampleRemedies rec={decision} />,
    }),
  };
  // The problem built from the recording joins the others at the foot when the recording exists.
  const shown: LessonDoc = built ? { ...doc, quiz: [...WHY_QUIZ, built] } : doc;
  return <LessonDocument tool="why-did-it-not-dry" doc={shown} />;
}
