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
  LoopPlacementTool -- the loop-placement chapter (DEV.md 4c C204; a handbook
  chapter since C535, docs/design/c535-handbook-chapter.md).

  THE CHAPTER'S TASK: the number of variables a plant allows to be held, the
  inventory held first, the steady-state gain matrix measured from engine
  runs, the relative gain array that chooses the pairing, and the outcome of
  the recommended and the swapped pairing on the engine.

  WHAT RUNS WHERE.  The engine runs the three gain runs and the four wirings
  (choupoCtrl in the browser, on the shipped ctrl22 reactor re-wired by
  loopPlacementCase.ts).  The chapter does the valve count and the 2x2 array
  (loopPlacementMath.ts).  The gain runs start at the first paint, one after
  the other; the wirings run on a click, one at a time.  LessonDocument draws
  the chapter; the figure (the valve count) stands before its own text.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Box, Button, Checkbox, Group, Stack, Table, Text, Title,
} from "@mantine/core";

import { useCaseFilesRun, type MethodRunState } from "../../case/methodRun.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { TraceChart } from "./FaultCharts.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  LOOP_PLACEMENT_LIMITS, LOOP_PLACEMENT_QUIZ, LOOP_PLACEMENT_STEPS,
} from "./loopPlacementLesson.js";
import {
  buildLoopCase, WIRINGS, type Wiring, type WiringName,
} from "./loopPlacementCase.js";
import {
  BASE_F_KMOL_S, BASE_TJ_K, countDof, gainsFromRuns, HELD_VARIABLES, LOOP_WITNESS,
  rga2, SP_T_K, SP_X, STEP_F_KMOL_S, STEP_TJ_K, stateFromKpis, VALVE_SITES, verdict,
  type Gain2, type LoopState,
} from "./loopPlacementMath.js";
import { PairingsFigure, ReturnPathFigure } from "./LoopPlacementFigures.js";
import { OriginMark, type EngineRun } from "./origin.js";

const fmt = (v: number, d = 3): string =>
  Number.isFinite(v) ? v.toPrecision(d) : "n/a";

/** The chapter's opening paragraph: its summary. */
const OPENING =
  "A control loop requires a valve to move, a variable to measure and a pairing between them. "
  + "The number of variables that can be held independently equals the number of independent "
  + "valves; the inventory is held first, because a level drifts without bound until a loop holds it; and "
  + "for a square system the pairing is chosen from the relative gain array \\(\\Lambda\\) of the "
  + "steady-state gain matrix \\(K\\). The chapter measures \\(K\\) on a jacketed reactor with a "
  + "level, run by the engine, and runs the recommended and the swapped pairing.";

/** The witness's raw files, once. */
function witnessRaw(): { [rel: string]: string } {
  const e = tutorialByName(LOOP_WITNESS);
  if (!e?.files.rawFiles)
    throw new Error(`method witness '${LOOP_WITNESS}' is not in the bundled corpus`);
  return e.files.rawFiles;
}

/** One engine run of a wiring; null `w` idles it. */
function useWiredRun(w: Wiring | null, key: string): MethodRunState {
  return useCaseFilesRun(
    w ? () => filesToCaseFiles(LOOP_WITNESS, buildLoopCase(witnessRaw(), w)) : null,
    key, "choupoCtrl");
}

const stateOf = (r: MethodRunState): LoopState | null =>
  stateFromKpis(r.result?.kpis);

const CARD = { border: "var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

// ---- the valve count (the figure) ---------------------------------------------

function DofCounter(): JSX.Element {
  const [sites, setSites] = useState<string[]>(["feed", "out", "jacket"]);
  const [held, setHeld] = useState<string[]>(["level", "T", "x"]);
  const c = countDof(sites, held);
  const toggle = (list: string[], set: (v: string[]) => void, id: string): void =>
    set(list.includes(id) ? list.filter((s) => s !== id) : [...list, id]);
  return (
    <Box data-dof="">
      <OriginMark of={["page", "assumption"]} note="a count, not a run; the sites and the variables are the chapter's reading of the reactor" />
      <Group align="flex-start" gap="xl" mt={4}>
        <Stack gap={4}>
          <Text size="sm" fw={600}>Valves fitted</Text>
          {VALVE_SITES.map((s) => (
            <Checkbox key={s.id} size="xs" label={s.label} checked={sites.includes(s.id)}
              onChange={() => toggle(sites, setSites, s.id)} />
          ))}
        </Stack>
        <Stack gap={4}>
          <Text size="sm" fw={600}>Variables to hold</Text>
          {HELD_VARIABLES.map((v) => (
            <Checkbox key={v.id} size="xs" label={`${v.label} (${v.why})`} checked={held.includes(v.id)}
              onChange={() => toggle(held, setHeld, v.id)} />
          ))}
        </Stack>
      </Group>
      <Alert mt="xs" variant="light" color={c.spare >= 0 ? "teal" : "red"} data-dof-result="">
        <Text size="sm">
          Independent valves: <b>{c.valves}</b>. Variables to hold: <b>{c.held}</b>.{" "}
          {c.spare === 0 && "The count is square: every valve has a variable."}
          {c.spare > 0 && `${c.spare} valve(s) spare: available for an optimization or a further variable.`}
          {c.spare < 0 && `${-c.spare} variable(s) in excess: at least one cannot be held independently.`}
        </Text>
      </Alert>
    </Box>
  );
}

// ---- the closed-loop traces ---------------------------------------------------

function Traces({ run, label }: { run: MethodRunState; label: string }): JSX.Element | null {
  const tr = run.result?.trajectory;
  if (!tr) return null;
  const a = tr.vars["reactor.n_2Methyl1Propanol"], b = tr.vars["reactor.n_2Butanol"];
  const T = tr.vars["reactor.T"], F = tr.vars["reactor.F_in"];
  if (!a || !b || !T || !F) return null;
  const x = a.map((v, i) => b[i]! / (v + b[i]!));
  return (
    <Box data-traces={label}>
      <TraceChart x={tr.t} xLabel="time, s" yLabel="T, K" height={140} id={`T-${label}`}
        ariaLabel={`reactor temperature, ${label}`}
        series={[{ label: "T", y: T }]} bands={[{ y: SP_T_K, label: "set point" }]} />
      <TraceChart x={tr.t} xLabel="time, s" yLabel="product mole fraction" height={140} id={`x-${label}`}
        ariaLabel={`product mole fraction, ${label}`}
        series={[{ label: "x", y: x }]} bands={[{ y: SP_X, label: "set point" }]} />
      <TraceChart x={tr.t} xLabel="time, s" yLabel="feed rate, kmol/s" height={140} id={`F-${label}`}
        ariaLabel={`feed rate, ${label}`}
        series={[{ label: "F_in", y: F }]} />
    </Box>
  );
}

function RunBox({ name, title, run, active, onRun, disabled, note, engine }: {
  name: WiringName; title: string; run: MethodRunState; active: boolean;
  onRun: () => void; disabled: boolean; note: string; engine: EngineRun;
}): JSX.Element {
  const s = stateOf(run);
  return (
    <Box data-wiring={name}>
      <Group gap="xs">
        <Button size="xs" onClick={onRun} disabled={disabled || active}>
          {active ? "Run complete" : title}
        </Button>
        {run.busy && <Text size="xs" c="dimmed">the engine is running...</Text>}
      </Group>
      <Text size="xs" c="dimmed" mt={2}>{note}</Text>
      {run.err && (
        <Alert mt="xs" color="red" variant="light" data-run-stopped={name}
          title="Run stopped by the engine">
          <Text size="sm">{run.err}</Text>
        </Alert>
      )}
      {s && (
        <>
          <OriginMark of="engine" run={engine}
            note={`one run of choupoCtrl, ${LOOP_WITNESS} re-wired`} />
          <Table withTableBorder fz="xs" mt={4} w="auto" data-run-result={name}>
            <Table.Tbody>
              <Table.Tr><Table.Td>temperature at the end</Table.Td><Table.Td><b>{fmt(s.T, 5)}</b> K (set point {SP_T_K})</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>product mole fraction</Table.Td><Table.Td><b>{fmt(s.x, 4)}</b> (set point {SP_X})</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>level</Table.Td><Table.Td><b>{fmt(s.level, 4)}</b> m</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>feed rate</Table.Td><Table.Td><b>{fmt(s.F, 4)}</b> kmol/s (initial {BASE_F_KMOL_S})</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </>
      )}
      <Traces run={run} label={name} />
    </Box>
  );
}

const READING: { [v in ReturnType<typeof verdict>]: string } = {
  good: "positive and near one: the loops hardly interact",
  interacting: "positive and above one: admissible, the other loop weakens this one",
  weak: "positive and below one half: the other valve does most of the work",
  wrong: "negative: closing the other loop reverses this loop's gain; the pairing is excluded",
};

// ---- the chapter ----------------------------------------------------------------

export function LoopPlacementTool(): JSX.Element {
  // ---- the three gain runs, one after the other, from the first paint ----
  const base = useWiredRun({ kind: "open", Tj: BASE_TJ_K, F: BASE_F_KMOL_S }, "gain-base");
  const sBase = stateOf(base);
  const jacket = useWiredRun(sBase ? { kind: "open", Tj: BASE_TJ_K + STEP_TJ_K, F: BASE_F_KMOL_S } : null, "gain-jacket");
  const sJacket = stateOf(jacket);
  const feed = useWiredRun(sJacket ? { kind: "open", Tj: BASE_TJ_K, F: BASE_F_KMOL_S + STEP_F_KMOL_S } : null, "gain-feed");
  const sFeed = stateOf(feed);

  const K: Gain2 | null = useMemo(
    () => (sBase && sJacket && sFeed ? gainsFromRuns(sBase, sJacket, sFeed, STEP_TJ_K, STEP_F_KMOL_S) : null),
    [sBase, sJacket, sFeed]);
  const rga = K ? rga2(K) : null;

  // ---- the wirings, on a click, one at a time -----------------------------------
  const [want, setWant] = useState<{ [k in WiringName]?: true }>({});
  const wire = (n: WiringName): Wiring | null =>
    K && want[n] ? { kind: "closed", loops: WIRINGS[n], K } : null;
  const natural = useWiredRun(wire("natural"), "w-natural");
  const swapped = useWiredRun(wire("swapped"), "w-swapped");
  const noLevel = useWiredRun(wire("noLevel"), "w-nolevel");
  const fixed = useWiredRun(wire("fixedThroughput"), "w-fixed");
  const anyBusy = base.busy || jacket.busy || feed.busy || natural.busy || swapped.busy
    || noLevel.busy || fixed.busy;
  const ask = (n: WiringName) => (): void => setWant((w) => ({ ...w, [n]: true }));
  const gainErr = base.err ?? jacket.err ?? feed.err;

  const live = (responds: string, busy: boolean): EngineRun =>
    ({ mode: "live", case: LOOP_WITNESS, busy, responds: [responds], runKey: responds });
  const gainRun = live("gain runs", base.busy || jacket.busy || feed.busy);
  const wiringRun = (n: WiringName, r: MethodRunState): EngineRun => live(`wiring ${n}`, r.busy);

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });

  // ---- Example 1: the count at the reactor's own lines --------------------------
  const own = countDof(["feed", "out", "jacket"], ["level", "T", "x"]);
  const example1 = (
    <Example n={1} title="Control degrees of freedom of the jacketed reactor">
      <OriginMark of="page"
        arithmetic={<>valves on distinct lines: feed, product, utility = {own.valves}; variables to hold: level,
          temperature, composition = {own.held}</>} />
      <Text size="sm">
        The reactor has {own.valves} independent valves and three variables to hold (the level, the temperature and
        the product composition): N<sub>FC</sub> = {own.valves}, spare = {own.spare}. A fourth variable, a set product
        flow, gives spare = {countDof(["feed", "out", "jacket"], ["level", "T", "x", "Fout"]).spare}: one of the four
        cannot be held independently.
      </Text>
    </Example>
  );

  // ---- Example 2: the level loop removed ------------------------------------------
  const example2 = (
    <Example n={2} title="Pairing with the level loop removed">
      <RunBox name="noLevel" title="Engine run: pairing without the level loop" run={noLevel}
        engine={wiringRun("noLevel", noLevel)}
        active={!!want.noLevel && !noLevel.err && !noLevel.busy && !!stateOf(noLevel)} disabled={!K || anyBusy}
        onRun={ask("noLevel")}
        note="The natural wiring of Example 5 with the level loop removed. The run starts after the gain runs of Example 3." />
    </Example>
  );

  // ---- Example 3: the gain matrix ---------------------------------------------------
  const example3 = (
    <Example n={3} title="Gain matrix from three engine runs">
      <Box data-gains="">
        <OriginMark of="engine" run={gainRun}
          note="three runs of choupoCtrl: a base and one step in each valve, the level loop closed" />
        {gainErr && <Alert color="red" variant="light" mt={4}><Text size="sm">{gainErr}</Text></Alert>}
        <Table withTableBorder fz="xs" mt={4} w="auto">
          <Table.Thead>
            <Table.Tr><Table.Th>run</Table.Th><Table.Th>jacket, K</Table.Th><Table.Th>feed, kmol/s</Table.Th><Table.Th>T, K</Table.Th><Table.Th>x</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {([
              ["base", BASE_TJ_K, BASE_F_KMOL_S, sBase],
              ["jacket step", BASE_TJ_K + STEP_TJ_K, BASE_F_KMOL_S, sJacket],
              ["feed step", BASE_TJ_K, BASE_F_KMOL_S + STEP_F_KMOL_S, sFeed],
            ] as const).map(([n, tj, f, s]) => (
              <Table.Tr key={n}>
                <Table.Td>{n}</Table.Td><Table.Td>{tj}</Table.Td><Table.Td>{f}</Table.Td>
                <Table.Td>{s ? fmt(s.T, 6) : "running..."}</Table.Td><Table.Td>{s ? fmt(s.x, 5) : ""}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        {K && (
          <Table withTableBorder fz="xs" mt="xs" w="auto" data-gain-matrix="">
            <Table.Thead><Table.Tr><Table.Th>gain K</Table.Th><Table.Th>jacket, K/K</Table.Th><Table.Th>feed, per (kmol/s)</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>temperature</Table.Td><Table.Td>{fmt(K.K11)}</Table.Td><Table.Td>{fmt(K.K12)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>mole fraction</Table.Td><Table.Td>{fmt(K.K21)}</Table.Td><Table.Td>{fmt(K.K22)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        )}
      </Box>
    </Example>
  );

  // ---- Example 4: the array --------------------------------------------------------
  const example4 = (
    <Example n={4} title="Relative gains of the two pairings">
      <Box data-rga="">
        <OriginMark of={["engine", "page"]} run={gainRun}
          note="the array is computed in the chapter from the gains the engine runs gave" />
        {rga ? (
          <Table withTableBorder fz="xs" mt={4} w="auto">
            <Table.Thead><Table.Tr><Table.Th>pairing</Table.Th><Table.Th>relative gain</Table.Th><Table.Th>reading</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr data-pairing="natural"><Table.Td>T with the jacket, x with the feed rate</Table.Td><Table.Td><b>{fmt(rga.diag, 3)}</b></Table.Td><Table.Td>{READING[verdict(rga.diag)]}</Table.Td></Table.Tr>
              <Table.Tr data-pairing="swapped"><Table.Td>T with the feed rate, x with the jacket</Table.Td><Table.Td><b>{fmt(rga.swapped, 3)}</b></Table.Td><Table.Td>{READING[verdict(rga.swapped)]}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        ) : <Text size="sm" c="dimmed">the array is formed when the three gain runs have finished</Text>}
      </Box>
    </Example>
  );

  // ---- Example 5: the two pairings ----------------------------------------------------
  const example5 = (
    <Example n={5} title="Natural and swapped pairing on the engine">
      <RunBox name="natural" title="Engine run: pairing recommended by the array" run={natural}
        engine={wiringRun("natural", natural)}
        active={!!want.natural && !!stateOf(natural)} disabled={!K || anyBusy} onRun={ask("natural")}
        note="Level on the outflow, temperature on the jacket, composition on the feed rate, from the vessel's own start (340 K, mole fraction 0.5)." />
      <RunBox name="swapped" title="Engine run: swapped pairing" run={swapped}
        engine={wiringRun("swapped", swapped)}
        active={!!want.swapped && !!stateOf(swapped)} disabled={!K || anyBusy} onRun={ask("swapped")}
        note="Level on the outflow, temperature on the feed rate, composition on the jacket; the same recipe and the same set points." />
    </Example>
  );

  // ---- Example 6: the fixed throughput ---------------------------------------------------
  const example6 = (
    <Example n={6} title="Feed rate fixed, composition held by the jacket">
      <RunBox name="fixedThroughput" title="Engine run: fixed feed rate" run={fixed}
        engine={wiringRun("fixedThroughput", fixed)}
        active={!!want.fixedThroughput && !!stateOf(fixed)} disabled={!K || anyBusy} onRun={ask("fixedThroughput")}
        note="The feed rate remains at its initial value. Level on the outflow, composition on the jacket; the temperature is left open-loop and settles at the value the vessel gives." />
    </Example>
  );

  // ---- the model declaration, after the figure it qualifies -----------------------------
  const modelNote = (
    <Alert color="yellow" variant="light" title="Model of the chapter" data-toy-banner="">
      The reactor is the shipped two-loop case ctrl22 (a first-order isomerization in a jacketed vessel with a level),
      re-wired by the chapter. The gains, the array and every closed-loop outcome are runs of choupoCtrl in the browser;
      the valve count and the 2x2 arithmetic are the chapter&apos;s. The reaction is not fitted to data and the tuning
      recipe is an assumption of the chapter.
      <Box mt={4}>
        <OriginMark of="reference" note="Seborg, Edgar, Mellichamp and Doyle, Process Dynamics and Control, 4th ed. (Wiley, 2017), Sections 13.1, 13.2.1 and 18.2: the equations cited in each section" />
      </Box>
    </Alert>
  );

  // ---- the chapter: one section per quantity or method ---------------------------------------
  const titleOf = (n: number): string => LOOP_PLACEMENT_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "degrees-of-freedom", title: titleOf(1),
      pieces: [bench(<DofCounter />), bench(modelNote), { kind: "step", n: 1 }, bench(example1)] },
    { id: "level", title: titleOf(2), pieces: [{ kind: "step", n: 2 }, bench(example2)] },
    { id: "gain-matrix", title: titleOf(3), pieces: [{ kind: "step", n: 3 }, bench(example3)] },
    { id: "rga", title: titleOf(4), pieces: [{ kind: "step", n: 4 }, bench(example4),
      ...(K ? [bench(<ReturnPathFigure K={K} mark={<OriginMark of={["engine", "page"]} run={gainRun}
        arithmetic="direct = own gain x step; back = the other valve's gain x the move that holds the composition; their sum" />} />)] : [])] },
    { id: "pairings", title: titleOf(5), pieces: [{ kind: "step", n: 5 }, bench(<PairingsFigure K={K} />), bench(example5)] },
    { id: "allocation", title: titleOf(6), pieces: [{ kind: "step", n: 6 }, bench(example6)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Where to put a control loop",
    question: OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {rga
            ? <>Relative gain of the jacket-temperature and feed-rate pairing on the engine&apos;s three gain runs:
              natural {fmt(rga.diag, 2)}, swapped {fmt(rga.swapped, 2)}.</>
            : <>The relative gains of the two pairings are formed from the engine&apos;s three gain runs and appear
              when they have finished.</>}
        </Text>
        <OriginMark of={["engine", "page"]} run={gainRun} />
      </Group>
    ),
    steps: LOOP_PLACEMENT_STEPS, quiz: LOOP_PLACEMENT_QUIZ, limits: LOOP_PLACEMENT_LIMITS,
    blocks,
  };
  return <LessonDocument tool="loop-placement" doc={doc} />;
}
