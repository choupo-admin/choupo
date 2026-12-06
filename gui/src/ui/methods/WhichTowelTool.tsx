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
  WhichTowelTool -- the chapter "Equilibrium moisture content" of the Drying
  family (tool id `which-towel-dries-first`, kept), in the handbook form
  (C535, docs/design/c535-handbook-chapter.md).

  THE TASK, in one sentence: an engineering student opens the chapter to learn
  what fixes the lowest moisture content a solid reaches in a given gas, finds
  two trays drying in two gases on the first screen with the humidity ratio of
  one gas as the control, and reads the section titled by the quantity wanted.

  NOTHING IS LOCKED.  The two runs start when the page opens; the figure, the
  sections, the examples and the problems are drawn at once.

  ZERO PHYSICS IN TYPESCRIPT.  See whichTowelFacts.ts.  The witness is an
  interim: batch/drying/dryer01_sucrose_tray run twice, the humidity ratio of
  the gas moved, until the laptop's case dryer04_two_rooms exists.  Example 2
  is built from a RECORDED run (twoRoomsDecisionRecorded.json) and is stated
  as unrecorded until that file exists.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRunSweep } from "../../case/methodRun.js";
import { DryChart, type ChartGuide, type ChartSeries } from "./DryChart.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { TOWEL_LIMITS, TOWEL_OPENING, TOWEL_QUIZ, TOWEL_STEPS } from "./whichTowelLesson.js";
import {
  DECLARED_K_Y, DRY_AIR_Y, HUMID_AIR_KNOB, TOWEL_AIRS, TOWEL_DECLARED, TOWEL_END_TIME, TOWEL_WITNESS,
  firstToCritical, freeMoisture, humidityGap, lowerEquilibrium, moistureAt, towelOverrides,
  trayFacts, type TrayFacts,
} from "./whichTowelFacts.js";
import { buildRoomsExample, loadRecordedDecision, type RecordedDecision } from "./whichTowelDecision.js";

const g3 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(3))) : "—";
const g4 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const COLORS = ["var(--mantine-color-blue-6)", "var(--mantine-color-orange-8)"] as const;
const GREY = "var(--mantine-color-dimmed)";

/** The time at which Example 1 reads the two moisture contents, s. */
const READ_AT = { id: "readAt", label: "time at which the moisture content is read", unit: "s",
  min: 100, max: TOWEL_END_TIME, step: 100, def: 1000,
  why: "a time on the abscissa of the figure" } as const;

export const TOWEL_THEORY_LABEL = "sec:drying-two-rooms";
const LIVE_CASE = TOWEL_WITNESS;
const CONTROL = "the humidity ratio of gas B";

function liveRun(responds: string[], busy: boolean, runKey: string): EngineRun {
  return { mode: "live", case: LIVE_CASE, responds, busy, runKey };
}

function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

// ---- the figure: X(t) of the two trays, with X_eq and X_c --------------------

function TraysFigure({ facts, busy, yHumid, onY, errs }: {
  facts: readonly TrayFacts[]; busy: boolean; yHumid: number; onY: (v: number) => void;
  errs: readonly (string | null)[];
}): JSX.Element {
  const series: ChartSeries[] = facts.map((f, i) => ({
    id: `tray${i}`, label: `X(t), ${TOWEL_AIRS[i]} (Y = ${g3(f.Y)})`, color: COLORS[i]!,
    pts: f.t.map((t, k) => [t, f.X[k]!] as const),
  })).filter((s) => s.pts.length > 0);
  const guides: ChartGuide[] = [
    ...facts.map((f, i) => ({
      dir: "h" as const, at: f.X_equilibrium ?? NaN, label: `X_eq, ${TOWEL_AIRS[i]}`, color: COLORS[i]!, dash: "2 4",
    })),
    { dir: "h" as const, at: facts[0]?.X_critical ?? NaN, label: "X_c", color: GREY, dash: "6 4" },
  ].filter((g) => Number.isFinite(g.at));
  return (
    <Box px="sm" py={8} style={CARD} data-card="two-trays" data-figure-bench="">
      <DryChart series={series} guides={guides} xLabel="time t, s" yLabel="moisture content X, kg water / kg dry solid"
        aria="Moisture content of two trays of wet sucrose against time, one tray per gas, with the equilibrium moisture content of each and the critical moisture"
        xZero yZero />
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">integrating the two trays</Text></Group>}
      <Text size="xs" c="dimmed" data-figure-caption="">
        Wet sucrose in nitrogen at {g4(TOWEL_DECLARED.gasT)} K, k_Y = {g3(DECLARED_K_Y)} kg/(m² s) per unit Y,
        exposed area {g3(TOWEL_DECLARED.area)} m².  Abscissa: time, s.  Ordinate: moisture content X, kg of water
        per kg of dry solid.  Dotted: equilibrium moisture content X_eq of each tray.  Dashed: critical
        moisture X_c.  Gas A: Y = {g3(DRY_AIR_Y)} kg/kg dry gas, fixed.  Gas B: the control below.
      </Text>
      <OriginMark of={["engine", "assumption"]}
        run={liveRun([CONTROL], busy, `${yHumid}:${facts[1]?.t.length ?? 0}`)}
        set={[CONTROL]}
        note="two runs of the case, one per gas; the gas temperature, k_Y and the area are the case's declared values" />
      <Box w={320} maw="100%" mt={6} data-figure-control="">
        <KnobSlider knob={HUMID_AIR_KNOB} value={yHumid} onChange={onY} showWhy />
      </Box>
      {errs.filter((e): e is string => !!e).map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Box>
  );
}

// ---- the isotherm's parameters, as the case declares them --------------------

function IsothermRecord(): JSX.Element {
  const K = TOWEL_DECLARED.K;
  const pole = K !== null && K > 0 ? 1 / K : null;
  return (
    <Box p="xs" style={CARD} data-card="gab-record">
      <OriginMark of={["assumption", "page"]}
        assumed={<>the GAB parameters of the sorption block of the case's sucrose record
          (constant/components/sucrose.dat), read from the bundled case</>}
        arithmetic="the water activity at which the GAB equation diverges is 1/K"
        note="1/K is the page's arithmetic on the declared K" />
      <Text size="sm" mt={4}>
        Sucrose of the witness case: X_m = {g3(TOWEL_DECLARED.Xm)} kg/kg dry solid, C = {g3(TOWEL_DECLARED.C)},
        K = {g3(K)}.  The record gives no source for the three values.  With this K the equation diverges
        at a_w = 1/K = {g3(pole)}
        {pole === null ? "." : pole > 0.99
          ? ", above the limit of 0.99 that the unit applies to the water activity of the gas."
          : ", inside the range of water activity the unit admits."}
      </Text>
    </Box>
  );
}

// ---- Example 1: the two trays -------------------------------------------------

function ExampleTwoTrays({ facts, busy, yHumid, at, onAt }: {
  facts: readonly TrayFacts[]; busy: boolean; yHumid: number; at: number; onAt: (v: number) => void;
}): JSX.Element {
  const first = busy ? null : firstToCritical(facts[0]!, facts[1]!);
  const lower = busy ? null : lowerEquilibrium(facts[0]!, facts[1]!);
  const name = (i: number): string => `the tray in ${TOWEL_AIRS[i]}`;
  return (
    <Example n={1} title="Two trays of wet sucrose in two gases">
      <Text size="sm">
        The two trays of the figure hold the same charge at the same initial moisture content, in gases of
        the same temperature and pressure.  Gas A has Y = {g3(DRY_AIR_Y)} and gas B has Y = {g3(yHumid)} kg
        of water per kg of dry gas.  The engine reports, for each run:
      </Text>
      <OriginMark of={["engine", "assumption"]}
        run={liveRun([CONTROL, "the time at which the moisture content is read"], busy, `${yHumid}:${at}`)}
        set={[CONTROL, "the time at which the moisture content is read"]} />
      <OriginMark of="page"
        arithmetic={`humidity difference Y_sat(T_wb) − Y = R_c / k_Y, with k_Y = ${g3(DECLARED_K_Y)} kg/(m² s) per unit Y declared by the case; free moisture = X(t) − X_eq; X(t) interpolated between the two samples of the engine's column that bracket t`}
        note="the humidity difference, the free moisture and the interpolation in time are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-two-trays-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>tray</Table.Th><Table.Th>Y, kg/kg dry gas</Table.Th>
            <Table.Th>T_wb, K</Table.Th>
            <Table.Th>Y_sat(T_wb) − Y, kg/kg</Table.Th>
            <Table.Th>R_c, kg/(m² s)</Table.Th>
            <Table.Th>t_c, s</Table.Th>
            <Table.Th>X_eq, kg/kg dry solid</Table.Th>
            <Table.Th>X at {at} s, kg/kg</Table.Th>
            <Table.Th>free moisture at {at} s, kg/kg</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {facts.map((f, i) => (
              <Table.Tr key={i} data-tray-row={i}>
                <Table.Td>{TOWEL_AIRS[i]}</Table.Td><Table.Td>{g3(f.Y)}</Table.Td>
                <Table.Td>{g4(f.T_wb)}</Table.Td>
                <Table.Td>{g3(humidityGap(f))}</Table.Td>
                <Table.Td>{g3(f.R_constant)}</Table.Td>
                <Table.Td>{g4(f.t_critical)}</Table.Td>
                <Table.Td>{g3(f.X_equilibrium)}</Table.Td>
                <Table.Td>{g3(moistureAt(f, at))}</Table.Td>
                <Table.Td>{g3(freeMoisture(f, at))}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Box w={320} maw="100%"><KnobSlider knob={READ_AT} value={at} onChange={onAt} /></Box>
      {first !== null && lower !== null ? (
        <Text size="sm" data-two-trays-result="">
          {first === 2
            ? "The two trays reach the critical moisture at the same time, to within 5 %."
            : `${name(first)[0]!.toUpperCase()}${name(first).slice(1)} reaches the critical moisture first: its humidity `
              + "difference across the gas film, and with it the constant-rate flux, is the larger."}
          {" "}
          {lower === 2
            ? "The two equilibrium moisture contents are equal to within 5 %."
            : `The equilibrium moisture content of ${name(1 - lower)} is the higher: that tray approaches a moisture `
              + `content which ${name(lower)} passes on its way to its own.`}
          {" "}Both numbers are set by the state of the gas; the drying time enters neither.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-two-trays-pending="">
          The comparison of the two trays is written here when both runs have ended.
        </Text>
      )}
    </Example>
  );
}

// ---- Example 2: two rooms and one target (a RECORDED run) --------------------

function ExampleTwoRooms({ rec }: { rec: RecordedDecision | null }): JSX.Element {
  const ex = rec ? buildRoomsExample(rec) : null;
  return (
    <Example n={2} title="Two rooms and one target moisture content">
      {rec && ex ? (
        <>
          <Text size="sm">
            {ex.rows[0].label} and {ex.rows[1].label} hold the same wet tray; the gas of the second is the more
            humid and its gas-film coefficient is the larger.  The target is X = {g3(ex.target)} kg/kg dry solid.
          </Text>
          <OriginMark of={["engine", "assumption"]}
            run={{ mode: "recorded", case: rec.case, commit: rec.engineCommit }}
            assumed="the gas of each room, the larger k_Y of the room with a fan, and the target moisture content" />
          <OriginMark of="page" arithmetic="time to the target: the recorded X(t) column interpolated between the two samples that bracket the target"
            note="the time to the target is read off the recorded X(t) column by the page" />
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-two-rooms-table="">
              <Table.Thead><Table.Tr>
                <Table.Th>room</Table.Th><Table.Th>Y, kg/kg dry gas</Table.Th><Table.Th>k_Y, kg/(m² s)</Table.Th>
                <Table.Th>R_c, kg/(m² s)</Table.Th><Table.Th>X_eq, kg/kg</Table.Th>
                <Table.Th>time to the target, s</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {ex.rows.map((r) => (
                  <Table.Tr key={r.label}>
                    <Table.Td>{r.label}</Table.Td><Table.Td>{g3(r.Y)}</Table.Td><Table.Td>{g3(r.k_Y)}</Table.Td>
                    <Table.Td>{g3(r.R_constant)}</Table.Td><Table.Td>{g3(r.X_equilibrium)}</Table.Td>
                    <Table.Td>{r.time === null ? "not reached" : g3(r.time)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
          {ex.sentences.map((t) => <Text key={t} size="sm">{t}</Text>)}
        </>
      ) : (
        <Text size="sm" c="dimmed" data-example-unrecorded="">
          This example is drawn from a recorded engine run of the case dryer04_two_rooms (two rooms, one of them
          more humid and with a fan, and one target moisture content).  The case is not yet in the tree and the
          run is unrecorded, so the example is not drawn in this build.
        </Text>
      )}
    </Example>
  );
}

// ---- the chapter ---------------------------------------------------------------

/** The sections of the chapter, as data: one per quantity, titled by it.
 *  Exported so a test can read the table of contents. */
export function towelBlocks(parts: {
  figure: React.ReactNode; record: React.ReactNode; trays: React.ReactNode; rooms: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: TOWEL_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "figure", title: TOWEL_STEPS[0]!.title, pieces: [bench(parts.figure), { kind: "step", n: 1 }] },
    section("equilibrium", 2, bench(parts.record)),
    section("free-moisture", 3),
    section("constant-rate", 4),
    section("limit", 5, bench(parts.trays), bench(parts.rooms)),
    section("witness", 6),
  ];
}

export function WhichTowelTool({ recorded }: { recorded?: RecordedDecision | null } = {}): JSX.Element {
  const [yHumid, setYHumid] = useState<number>(HUMID_AIR_KNOB.def);
  const [at, setAt] = useState<number>(READ_AT.def);
  const sets = useMemo(() => towelOverrides(yHumid), [yHumid]);
  const sweep = useMethodRunSweep(TOWEL_WITNESS, sets, `towel:${yHumid}`, "choupoBatch");

  const facts = [trayFacts(sweep.results[0], DRY_AIR_Y), trayFacts(sweep.results[1], yHumid)] as const;
  const recording = recorded !== undefined ? recorded : loadRecordedDecision();

  const doc: LessonDoc = {
    form: "handbook",
    title: "Equilibrium moisture content",
    question: TOWEL_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Sucrose in nitrogen at {g4(TOWEL_DECLARED.gasT)} K: X_eq = {g3(facts[0].X_equilibrium)} kg/kg dry solid
          at Y = {g3(DRY_AIR_Y)}, and {g3(facts[1].X_equilibrium)} at Y = {g3(yHumid)} kg/kg dry gas.
        </Text>
        <OriginMark of="engine" run={liveRun([CONTROL], sweep.busy, `open:${yHumid}:${facts[1].t.length}`)} />
      </Group>
    ),
    steps: TOWEL_STEPS,
    quiz: TOWEL_QUIZ,
    limits: TOWEL_LIMITS,
    blocks: towelBlocks({
      figure: <TraysFigure facts={facts} busy={sweep.busy} yHumid={yHumid} onY={setYHumid} errs={sweep.errs} />,
      record: <IsothermRecord />,
      trays: <ExampleTwoTrays facts={facts} busy={sweep.busy} yHumid={yHumid} at={at} onAt={setAt} />,
      rooms: <ExampleTwoRooms rec={recording} />,
    }),
  };
  return <LessonDocument tool="which-towel-dries-first" doc={doc} />;
}
