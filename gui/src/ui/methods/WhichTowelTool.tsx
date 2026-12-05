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
  WhichTowelTool -- "Which towel dries first?" (C535 Drying pilot, S5), the
  first chapter of the Drying family ("Start").

  THE TASK, in one sentence: before any formula, a student predicts which of
  two equally wet things dries first and whether the wetter room's one ever
  gets as dry, watches the engine dry two trays, and leaves knowing why the
  air's water content (the humidity ratio Y) is the number worth a chart.

  NOTHING FROM THE ENGINE BEFORE THE COMMIT.  The two runs wait for both
  predictions (the witness is null until then, as the pinch page's is), and
  every block that carries an engine mark or a formula is drawn only after
  both are committed (tests/whichTowel.test.ts).

  ZERO PHYSICS IN TYPESCRIPT.  See whichTowelFacts.ts.  The witness is an
  interim: batch/drying/dryer01_sucrose_tray run twice, the air's humidity
  moved, until the laptop's case dryer04_two_rooms exists (design 2.2).  The
  decision of the last block is built from a RECORDED run
  (twoRoomsDecisionRecorded.json) and waits, disabled, until that file exists.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Box, Group, Loader, Table, Text, Title } from "@mantine/core";

import { useMethodRunSweep } from "../../case/methodRun.js";
import { DryChart, type ChartGuide, type ChartSeries } from "./DryChart.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { usePredictionCommit } from "./lessonPredict.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { TOWEL_LIMITS, TOWEL_PREDICTIONS, TOWEL_QUIZ, TOWEL_STEPS } from "./whichTowelLesson.js";
import {
  DECLARED_K_Y, DRY_AIR_Y, HUMID_AIR_KNOB, TOWEL_AIRS, TOWEL_END_TIME, TOWEL_WITNESS,
  TRAY_SOLID_KG, humidityGap, observedFirst, observedFloor, towelOverrides,
  trayFacts, waterLeft, type TrayFacts,
} from "./whichTowelFacts.js";
import { buildDecision, loadRecordedDecision, type RecordedDecision } from "./whichTowelDecision.js";

const g3 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(3))) : "—";
const BOX = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const COLORS = ["#1c7ed6", "#e8590c"] as const;

/** The time the "What the air carried away" table is read at, s. */
const READ_AT = { id: "readAt", label: "read the table at time", unit: "s",
  min: 100, max: TOWEL_END_TIME, step: 100, def: 1000,
  why: "pick the moment on the plot at which to compare the two trays" } as const;

export const TOWEL_THEORY_LABEL = "sec:drying-two-rooms";
const LIVE_CASE = TOWEL_WITNESS;

function liveRun(responds: string[], busy: boolean, runKey: string): EngineRun {
  return { mode: "live", case: LIVE_CASE, responds, busy, runKey };
}

// ---- the two trays' plot -----------------------------------------------------

function seriesOf(facts: readonly TrayFacts[]): ChartSeries[] {
  return facts.map((f, i) => ({
    id: `tray${i}`, label: `${TOWEL_AIRS[i]} (Y = ${g3(f.Y)})`, color: COLORS[i]!,
    pts: f.t.map((t, k) => [t, TRAY_SOLID_KG * f.X[k]!] as const),
  })).filter((s) => s.pts.length > 0);
}

function DryThem({ facts, busy, yHumid, errs }: {
  facts: readonly TrayFacts[]; busy: boolean; yHumid: number; errs: readonly (string | null)[];
}): JSX.Element {
  const series = seriesOf(facts);
  return (
    <Box px="sm" py={8} style={BOX} data-card="two-trays">
      <Title order={5}>The two trays</Title>
      <OriginMark of={["engine", "page"]}
        run={liveRun(["the humid tray's air humidity"], busy, `${yHumid}:${facts[1]?.t.length ?? 0}`)}
        arithmetic={`water on the tray = m_s X = ${TRAY_SOLID_KG} kg dry solid times the engine's X(t); the dry mass is the case's declared one`}
        note="two trays in two warm air streams, one engine run each (the interim of the case dryer04_two_rooms)" />
      <Box mt={4}>
        <DryChart series={series} xLabel="time, s" yLabel="water left on the tray, kg"
          aria="Water left on each of two trays against time, one tray per air stream" xZero yZero />
        {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">integrating two trays</Text></Group>}
      </Box>
      {errs.filter((e): e is string => !!e).map((e) => <Text key={e} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Box>
  );
}

// ---- what the air carried away -----------------------------------------------

function CarriedAway({ facts, busy, yHumid, at, onAt }: {
  facts: readonly TrayFacts[]; busy: boolean; yHumid: number; at: number; onAt: (v: number) => void;
}): JSX.Element {
  return (
    <Box px="sm" py={8} style={BOX} data-card="carried-away">
      <Title order={5}>What the air carried away</Title>
      <OriginMark of={["engine", "page", "assumption"]}
        run={liveRun(["the humid tray's air humidity", "the time you read at"], busy, `${yHumid}:${at}`)}
        arithmetic={`water that left = m_s (X_0 - X(t)) with m_s = ${TRAY_SOLID_KG} kg; the gap Y_s - Y = R_c / k_Y with k_Y = ${DECLARED_K_Y} kg/(m2 s) per unit Y, the case's declared value`}
        set={["the humid tray's air humidity", "the time you read at"]}
        assumed={<>the dry mass {TRAY_SOLID_KG} kg and k_Y = {DECLARED_K_Y}, both declared by the case</>} />
      <Box w={300} maw="100%" mt={6}><KnobSlider knob={READ_AT} value={at} onChange={onAt} /></Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" mt={6} data-carried-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>tray</Table.Th><Table.Th>air Y arriving</Table.Th>
            <Table.Th>water that left by {at} s, kg</Table.Th>
            <Table.Th>rate while the surface is wet R_c, kg/(m2 s)</Table.Th>
            <Table.Th>gap Y_s - Y, kg/kg</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {facts.map((f, i) => (
              <Table.Tr key={i} data-carried-row={i}>
                <Table.Td>{TOWEL_AIRS[i]}</Table.Td><Table.Td>{g3(f.Y)}</Table.Td>
                <Table.Td>{g3(waterLeft(f, at))}</Table.Td>
                <Table.Td>{g3(f.R_constant)}</Table.Td>
                <Table.Td>{g3(humidityGap(f))}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt={6}>
        How much more water could the air have taken?  The gap in the last column: the air at the wet
        surface carries Y_s, the air arriving carries Y.  This is where the humidity ratio Y earns its
        place: it is the one number that says how much room the air has left.
      </Text>
    </Box>
  );
}

// ---- the floor ---------------------------------------------------------------

function Wetter({ facts, busy, yHumid, onY }: {
  facts: readonly TrayFacts[]; busy: boolean; yHumid: number; onY: (v: number) => void;
}): JSX.Element {
  const series = seriesOf(facts);
  const guides: ChartGuide[] = facts.map((f, i) => ({
    dir: "h" as const, at: f.X_equilibrium === null ? NaN : TRAY_SOLID_KG * f.X_equilibrium,
    label: "", color: COLORS[i]!, dash: "2 4",
  })).filter((g) => Number.isFinite(g.at));
  return (
    <Box px="sm" py={8} style={BOX} data-card="wetter-room">
      <Title order={5}>Make the room wetter</Title>
      <OriginMark of={["engine", "assumption"]}
        run={liveRun(["the humid tray's air humidity"], busy, `${yHumid}:${facts[1]?.t.length ?? 0}`)}
        set={["the humid tray's air humidity"]} />
      <Box w={300} maw="100%" mt={6}><KnobSlider knob={HUMID_AIR_KNOB} value={yHumid} onChange={onY} /></Box>
      <Text size="sm" mt={4}>
        Both trays run again.  The dotted line of each colour is that tray's floor, the moisture its solid
        holds in balance with its air, an engine kpi.
      </Text>
      <Box mt={4}>
        <DryChart series={series} guides={guides} xLabel="time, s" yLabel="water left on the tray, kg"
          aria="The two trays' water against time, with each tray's floor dotted" xZero yZero />
        {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">integrating two trays</Text></Group>}
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-floor-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>tray</Table.Th><Table.Th>air Y</Table.Th>
            <Table.Th>floor X_eq, kg/kg (engine)</Table.Th><Table.Th>R_c, kg/(m2 s) (engine)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {facts.map((f, i) => (
              <Table.Tr key={i}>
                <Table.Td>{TOWEL_AIRS[i]}</Table.Td><Table.Td>{g3(f.Y)}</Table.Td>
                <Table.Td>{g3(f.X_equilibrium)}</Table.Td><Table.Td>{g3(f.R_constant)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the decision ------------------------------------------------------------

function WaitsForRecord(): JSX.Element {
  return (
    <Alert color="gray" variant="light" data-decision-disabled="">
      This decision waits for the recorded run of the case dryer04_two_rooms, which has not been
      recorded yet; nothing is drawn until it is.
    </Alert>
  );
}

function StoredRun({ rec }: { rec: RecordedDecision }): JSX.Element {
  return (
    <Box px="sm" py={8} style={BOX} data-card="stored-decision">
      <Title order={5}>Two rooms, one target</Title>
      <OriginMark of={["engine", "assumption"]}
        run={{ mode: "recorded", case: rec.case, commit: rec.engineCommit }}
        assumed="the rooms' air, a fan that is assumed to raise k_Y, and the target moisture" />
    </Box>
  );
}

// ---- the page ----------------------------------------------------------------

/** The blocks of the chapter, as data: what each draws once the predictions
 *  are committed.  Exported so a test can read the sequence and its gating. */
export function towelBlocks(
  ready: boolean,
  parts: { dry: JSX.Element; carried: JSX.Element; wetter: JSX.Element; decision: RecordedDecision | null },
): LessonBlock[] {
  const gate = (pieces: Piece[]): Piece[] =>
    ready ? pieces : [{ kind: "bench", node: <Text size="sm" c="dimmed" data-waits-for-prediction="">
      This part draws once both predictions are committed.</Text> }];
  return [
    { id: "towels", anchor: "question", title: "Two towels", pieces: [{ kind: "step", n: 1 }] },
    { id: "predict", anchor: "act", title: "Predict first", pieces: [
      { kind: "predict", id: TOWEL_PREDICTIONS[0].id, children: null },
      { kind: "predict", id: TOWEL_PREDICTIONS[1].id, children: null },
    ] },
    { id: "dry", anchor: "act", title: "Dry them", pieces: gate([{ kind: "bench", node: parts.dry }]) },
    { id: "carried", anchor: "explain", title: "What the air carried away", pieces: gate([
      { kind: "step", n: 2 }, { kind: "bench", node: parts.carried },
    ]) },
    { id: "check", anchor: "check", title: "Check", pieces: gate([{ kind: "check", ids: ["room-for-water", "what-is-y"] }]) },
    { id: "wetter", anchor: "act", title: "Make the room wetter", pieces: gate([{ kind: "bench", node: parts.wetter }]) },
    { id: "floor", anchor: "explain", title: "A floor that time cannot pass", pieces: gate([{ kind: "step", n: 3 }]) },
    { id: "check2", anchor: "check", title: "Check again", pieces: gate([{ kind: "check", ids: ["fan-doubles-k", "what-sets-floor"] }]) },
    { id: "decide", anchor: "check", title: "Decide", pieces: !ready ? gate([])
      : parts.decision && buildDecision(parts.decision)
        ? [{ kind: "bench", node: <StoredRun rec={parts.decision} /> }, { kind: "check", ids: ["decide"] }]
        : [{ kind: "bench", node: <WaitsForRecord /> }] },
    { id: "chart", anchor: "explain", title: "What the Chart chapter adds", pieces: gate([{ kind: "step", n: 4 }]) },
  ];
}

export function WhichTowelTool({ recorded }: { recorded?: RecordedDecision | null } = {}): JSX.Element {
  const c0 = usePredictionCommit(TOWEL_PREDICTIONS[0].id);
  const c1 = usePredictionCommit(TOWEL_PREDICTIONS[1].id);
  const ready = c0 !== null && c1 !== null;

  const [yHumid, setYHumid] = useState<number>(HUMID_AIR_KNOB.def);
  const [at, setAt] = useState<number>(READ_AT.def);
  const sets = useMemo(() => towelOverrides(yHumid), [yHumid]);
  const sweep = useMethodRunSweep(ready ? TOWEL_WITNESS : null, sets, `towel:${yHumid}`, "choupoBatch");

  const facts = [trayFacts(sweep.results[0], DRY_AIR_Y), trayFacts(sweep.results[1], yHumid)] as const;
  const first = sweep.busy ? null : observedFirst(facts[0], facts[1]);
  const floor = sweep.busy ? null : observedFloor(facts[0], facts[1]);

  const decision = recorded !== undefined ? recorded : loadRecordedDecision();
  const built = decision ? buildDecision(decision) : null;

  const parts = {
    dry: <DryThem facts={facts} busy={sweep.busy} yHumid={yHumid} errs={sweep.errs} />,
    carried: <CarriedAway facts={facts} busy={sweep.busy} yHumid={yHumid} at={at} onAt={setAt} />,
    wetter: <Wetter facts={facts} busy={sweep.busy} yHumid={yHumid} onY={setYHumid} />,
    decision,
  };
  const doc: LessonDoc = {
    title: "Which towel dries first?",
    lead: { orient: "Two wet towels and one question about the air.  You predict, the engine "
      + "dries two trays, and you find out what the air did with the water.  Short of time: "
      + "the answer is under What the air carried away.", conclusionAt: "carried" },
    question: "Two equally wet towels hang at the same temperature with the same air moving "
      + "past them, one in a dry room and one in a steamy bathroom.  Towels lie outside the "
      + "engine's catalogue, so two trays of wet sugar in two warm air streams stand in for "
      + "them.  Commit to your answers before the engine shows anything.",
    steps: TOWEL_STEPS,
    quiz: TOWEL_QUIZ,
    limits: TOWEL_LIMITS,
    blocks: towelBlocks(ready, parts),
    predictions: TOWEL_PREDICTIONS.map((p, i) => ({
      id: p.id, q: p.q, options: p.options, why: p.why,
      observed: i === 0 ? first : floor,
    })),
  };
  // Nothing of the checks (or the stored decision) is drawn before the commit.
  const shown: LessonDoc = ready ? { ...doc, quiz: built ? [...TOWEL_QUIZ, built] : TOWEL_QUIZ } : { ...doc, quiz: [] };
  return <LessonDocument tool="which-towel-dries-first" doc={shown} />;
}
