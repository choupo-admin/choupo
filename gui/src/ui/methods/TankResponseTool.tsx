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
  TankResponseTool -- the chapter "The tank in time" (tool id `tank-response`),
  the entry chapter of the branch "Dynamics, instrumentation and control"
  (BACKLOG C775), in the handbook form (lessonDocument.tsx).

  Four live runs of choupoCtrl (tankResponseFacts.ts names them).  The moles
  held, the slopes, the residence time, the covered fraction and the continuous
  first-order law are the page's arithmetic on the engine's numbers, marked so.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { LagFigure, OutletsFigure, RampFigure } from "./TankResponseFigures.js";
import {
  BODE_OVERRIDES, IMPOSED_TIMES, TANK_BODE_CASE, TANK_IMPOSED_CASE, TANK_TRACER_CASE, TANK_VALVE_CASE, VALVE_TIMES,
  bodeFacts, coveredSeries, molesSlope, tankRows, tankSeries, tracerFacts, type BodeFacts, type TankRow, type TracerFacts,
} from "./tankResponseFacts.js";
import { TANK_LIMITS, TANK_OPENING, TANK_QUIZ, TANK_STEPS } from "./tankResponseLesson.js";

export const TANK_THEORY_LABEL = "sec:tank-response";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014";
export const g4 = sig(4), g6 = sig(6);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;

function liveRun(c: string, busy: boolean, key: string): EngineRun { return { mode: "live", case: c, busy, runKey: key }; }

function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}

function Frame({ id, title, run, busy, arithmetic, children }: {
  id: string; title: string; run: string; busy: boolean; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      <OriginMark of="engine" run={liveRun(run, busy, id)} note="the values marked engine are results of the run" />
      <OriginMark of="page" arithmetic={arithmetic} note="every sum, slope and quotient marked page is the page's arithmetic on the engine's numbers" />
      <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{children}</Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function RampCard({ rows, busy }: { rows: TankRow[] | null; busy: boolean }): JSX.Element {
  const a = rows?.[2], b = rows?.[5];
  return (
    <Frame id="imposed" title="Example 1. The outlet imposed by a pump: the moles held ramp (engine run)" run={TANK_IMPOSED_CASE} busy={busy}
      arithmetic="the moles held as ethanol plus water, and their slope between two written times">
      {(rows ?? []).flatMap((r) => [
        <Row key={`n${r.t}`} what={`moles held at ${r.t} s`} value={g6(r.n)} unit="kmol" by="page" />,
        <Row key={`h${r.t}`} what={`level at ${r.t} s`} value={g6(r.level)} unit="m" by="engine" />,
      ])}
      <Row what="inlet flow after the step" value={g6(b?.fIn)} unit="kmol/s" by="engine" />
      <Row what="outlet flow (imposed)" value={g6(b?.fOut)} unit="kmol/s" by="engine" />
      <Row what="flow imbalance, inlet less outlet" value={g6(b ? b.fIn - b.fOut : null)} unit="kmol/s" by="page" />
      <Row what={`slope of the moles held, ${a?.t}\u2013${b?.t} s`} value={g6(a && b ? molesSlope(a, b) : null)} unit="kmol/s" by="page" />
    </Frame>
  );
}

function TracerCard({ f, busy }: { f: TracerFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="tracer" title="Example 2. A tracer step at constant volume (engine run)" run={TANK_TRACER_CASE} busy={busy}
      arithmetic="the residence time N/F, the new steady inventory N z, and the fraction of the step covered">
      <Row what="moles held, carrier plus tracer" value={g6(f?.N)} unit="kmol" by="engine" />
      <Row what="throughput" value={g6(f?.F)} unit="kmol/s" by="engine" />
      <Row what="residence time N/F" value={g6(f?.tau)} unit="s" by="page" />
      <Row what="tracer held before the step" value={g6(f?.n0)} unit="kmol" by="engine" />
      <Row what="tracer held one residence time after the step" value={g6(f?.nAtTau)} unit="kmol" by="engine" />
      <Row what="new steady tracer inventory, N times the feed fraction" value={g6(f?.nInf)} unit="kmol" by="page" />
      <Row what="fraction of the step covered after one residence time" value={g4(f?.coveredTau)} unit="-" by="page" />
      <Row what={`fraction covered at ${f?.tEnd} s`} value={g4(f?.coveredEnd)} unit="-" by="page" />
    </Frame>
  );
}

function BodeCard({ f, busy }: { f: BodeFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="bode" title="Example 3. The sinusoidal tracer at omega tau = 1 (engine run, the Bode tool's point)" run={TANK_BODE_CASE} busy={busy}
      arithmetic="the amplitude ratio as the fitted amplitude over the drive amplitude, the phase in degrees, and the continuous first-order law">
      <Row what="omega times tau" value={g4(f?.wtau)} unit="-" by="engine" />
      <Row what="amplitude ratio, measured" value={g6(f?.ar)} unit="-" by="page" />
      <Row what="phase, measured" value={g6(f?.phaseDeg)} unit="deg" by="engine" />
      <Row what="amplitude ratio, continuous law" value={g6(f?.arLaw)} unit="-" by="page" />
      <Row what="phase, continuous law" value={g6(f?.phaseLawDeg)} unit="deg" by="page" />
      <Row what="half-step delay of the drive's zero-order hold" value={g4(f?.biasDeg)} unit="deg" by="page" />
    </Frame>
  );
}

function CompareCard({ pump, valve, busyV }: { pump: TankRow[] | null; valve: TankRow[] | null; busyV: boolean }): JSX.Element {
  const at = (rows: TankRow[] | null, t: number) => rows?.find((r) => r.t === t);
  return (
    <Frame id="compare" title="Example 4. The same step with a pump and with a valve (two engine runs)" run={TANK_VALVE_CASE} busy={busyV}
      arithmetic="the outlet less the inlet flow, as a share of the inlet flow">
      {[600, 1800, 3000].flatMap((t) => [
        <Row key={`p${t}`} what={`pump: level at ${t} s`} value={g6(at(pump, t)?.level)} unit="m" by="engine" />,
        <Row key={`v${t}`} what={`valve: level at ${t} s`} value={g6(at(valve, t)?.level)} unit="m" by="engine" />,
      ])}
      <Row what="valve: level at 6000 s" value={g6(at(valve, 6000)?.level)} unit="m" by="engine" />
      <Row what="valve: outlet flow at 6000 s" value={g6(at(valve, 6000)?.fOut)} unit="kmol/s" by="engine" />
      <Row what="valve: inlet flow at 6000 s" value={g6(at(valve, 6000)?.fIn)} unit="kmol/s" by="engine" />
      <Row what="valve: imbalance left at 6000 s, share of the inlet" value={g4(at(valve, 6000) ? (at(valve, 6000)!.fIn - at(valve, 6000)!.fOut) / at(valve, 6000)!.fIn : null)} unit="-" by="page" />
    </Frame>
  );
}

export function tankBlocks(parts: { ramp: React.ReactNode; tracer: React.ReactNode; bode: React.ReactNode; compare: React.ReactNode }): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: TANK_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("ramp", 1, bench(parts.ramp)),
    section("tracer", 2, bench(parts.tracer)),
    section("bode", 3, bench(parts.bode)),
    section("regulation", 4, bench(parts.compare)),
  ];
}

export interface TankRuns { imposed?: RunResult | null; valve?: RunResult | null; tracer?: RunResult | null; bode?: RunResult | null }

export function TankResponseTool({ results }: { results?: TankRuns } = {}): JSX.Element {
  const live = results === undefined;
  const imposed = useMethodRun(live ? TANK_IMPOSED_CASE : null, [], "", "choupoCtrl");
  const valve = useMethodRun(live ? TANK_VALVE_CASE : null, [], "", "choupoCtrl");
  const tracer = useMethodRun(live ? TANK_TRACER_CASE : null, [], "", "choupoCtrl");
  const bode = useMethodRun(live ? TANK_BODE_CASE : null, BODE_OVERRIDES, "tank-response:wtau1", "choupoCtrl");
  const pumpRows = tankRows(live ? imposed.result : results?.imposed, IMPOSED_TIMES);
  const valveRows = tankRows(live ? valve.result : results?.valve, VALVE_TIMES);
  const tf = tracerFacts(live ? tracer.result : results?.tracer);
  const pumpAll = tankSeries(live ? imposed.result : results?.imposed), valveAll = tankSeries(live ? valve.result : results?.valve);
  const covered = coveredSeries(live ? tracer.result : results?.tracer);
  const bf = bodeFacts(live ? bode.result : results?.bode);

  const doc: LessonDoc = {
    form: "handbook",
    title: "The tank in time",
    question: TANK_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The tank with a tracer step has covered {g4(tf?.coveredTau)} of the step one residence time ({g4(tf?.tau)} s) after it.
        </Text>
        <OriginMark of="page" arithmetic="the engine's tracer inventory one residence time after the step, less the initial, over the step to the new steady value" />
      </Group>
    ),
    steps: TANK_STEPS,
    quiz: TANK_QUIZ,
    limits: TANK_LIMITS,
    blocks: tankBlocks({
      ramp: <><RampFigure rows={pumpAll} /><RampCard rows={pumpRows} busy={live && imposed.busy} /></>,
      tracer: <><LagFigure f={tf} series={covered} /><TracerCard f={tf} busy={live && tracer.busy} /></>,
      bode: <BodeCard f={bf} busy={live && bode.busy} />,
      compare: <><OutletsFigure pump={pumpAll} valve={valveAll} /><CompareCard pump={pumpRows} valve={valveRows} busyV={live && valve.busy} /></>,
    }),
  };
  return <LessonDocument tool="tank-response" doc={doc} />;
}

export default TankResponseTool;
