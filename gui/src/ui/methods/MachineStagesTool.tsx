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
  MachineStagesTool -- the chapter "Turbine and compressor, stage by stage"
  (tool id `machine-stages`; BACKLOG C1004, slices S2a, S2b and S3: the glass scene above the strip, status
  live since 2026-12-21; S2b adds the quiz, the problems and the homes), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: split a compressor and a turbine into stages of
  equal ratio and read what the stages do to the efficiency of the whole, to
  the work of each stage and, with cooling between stages, to the work of the
  compressor.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every number is a row of the
  recorded table (machineStagesTable.json, written by
  bin/curate/c1004_stage_runs.py from native runs of the three cases
  stages01-03); a sum or a quotient is marked `page` and made by a named
  function of machineStagesChapterFacts.ts.  The strip draws stations and
  stages: the blades are not drawn.  Stage count and efficiency are RECORDED
  runs, not live.
\*---------------------------------------------------------------------------*/

import { listGrip } from "../glassLab/grips.js";
import { lazy, Suspense, useState } from "react";
import { useElementSize } from "@mantine/hooks";
import { Box, SegmentedControl, Switch, Table, Text, Title, Group, Stack } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import type { Prediction } from "./lessonPredict.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { MACHINE_LIMITS, MACHINE_OPENING, MACHINE_STEPS } from "./machineStagesLesson.js";
import { MACHINE_QUIZ } from "./machineStagesQuiz.js";
import { CONSTANTS, chainWorkKW, intercoolingRows, recordedRun } from "./machineStagesFacts.js";
import {
  BASE_ETA, COUNTS, ETA_SWEEP, MACHINES, SWEEP_COUNT, barOf, caseOf, coolingSaving, countTrend, etaIsFree, geometricMeanBar,
  isentropicSumRatio, lastOverFirst, optimumPosition, overallEta, plainLastStage, problemRows, selectedRun, stageVersusMachine, stationsOf,
  sweepOptimumBar, workShares, type Machine,
} from "./machineStagesChapterFacts.js";
import type { RunRow } from "./machineStagesFacts.js";
import { sceneState, stageCard } from "./experiments/stages3d/stagesScene.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
/** page: the ONE power formatter of the chapter -- the engine rows are in kW, the 100 kg/s machine is read in MW (kW / 1000). */
const mw = (kW: number | null | undefined): string => (typeof kW === "number" ? g4(kW / 1000) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const INK = "currentColor";

const Stages3D = lazy(() => import("./experiments/stages3d/Stages3D.js"));

const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "recorded table" });
const engineMark = (c: string, note: string): JSX.Element => <OriginMark of="engine" run={recorded(c)} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note={"worked out on this page from the computed values"} />;

export interface Knobs { machine: Machine; n: number; eta: number; intercooled: boolean }
export const DEFAULT_KNOBS: Knobs = { machine: "compressor", n: SWEEP_COUNT, eta: BASE_ETA, intercooled: false };

/** The run the knobs select; an efficiency off the base value counts only where the sweep was recorded. */
function runOf(k: Knobs): RunRow | null {
  const cooled = k.machine === "compressor" && k.intercooled;
  return selectedRun(k.machine, k.n, etaIsFree(k.n, cooled) ? k.eta : BASE_ETA, cooled);
}

// ---- the knobs --------------------------------------------------------------------------------

function KnobBar({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  const cooled = k.machine === "compressor" && k.intercooled;
  const free = etaIsFree(k.n, cooled);
  return (
    <Stack gap={6} data-knobs="">
      <Group gap="md" wrap="wrap" align="flex-end">
        <Box>
          <Text size="xs" c="dimmed">machine</Text>
          <SegmentedControl size="xs" value={k.machine} data={MACHINES.map((m) => ({ value: m, label: m }))}
            onChange={(v) => set({ ...k, machine: v as Machine, intercooled: v === "turbine" ? false : k.intercooled })} />
        </Box>
        <Box>
          <Text size="xs" c="dimmed">number of stages (computed cases)</Text>
          <SegmentedControl size="xs" value={String(k.n)} data={COUNTS.map((n) => ({ value: String(n), label: String(n) }))}
            onChange={(v) => set({ ...k, n: Number(v), eta: BASE_ETA })} />
        </Box>
        <Box>
          <Text size="xs" c="dimmed">stage efficiency (computed at this count: {free ? "yes" : "base value only"})</Text>
          <SegmentedControl size="xs" value={String(free ? k.eta : BASE_ETA)} disabled={!free}
            data={ETA_SWEEP.map((e) => ({ value: String(e), label: e.toFixed(2) }))} onChange={(v) => set({ ...k, eta: Number(v) })} />
        </Box>
        <Switch size="sm" label="intercooled (compressor)" checked={cooled} disabled={k.machine === "turbine"}
          onChange={(e) => set({ ...k, intercooled: e.currentTarget.checked, eta: BASE_ETA })} />
      </Group>
    </Stack>
  );
}

// ---- the strip --------------------------------------------------------------------------------

/** A schematic strip: one box per stage (and per cooler), one column of labels per station. */
export function StageStrip({ run, machine }: { run: RunRow; machine: Machine }): JSX.Element {
  const st = stationsOf(run);
  //  drawn at one pixel per unit (text never scales): the columns take the width there is, and a long chain scrolls
  const { ref, width } = useElementSize();
  const colW = Math.max(56, Math.min(110, Math.floor(((width || 560) - 40) / st.length))), W = 40 + colW * st.length, H = 124, y0 = 8, h0 = 56;
  const x = (i: number): number => 30 + i * colW + colW / 2;
  const t = { fontSize: 12, fill: INK } as const;
  const segs = st.slice(1).map((s, i) => ({ cooler: s.stream.startsWith("c"), i }));
  let stage = 0;
  return (
    <Box data-figure="strip" ref={ref} style={SCROLL}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img"
        aria-label="Schematic strip of the stages, with pressure and temperature at each station">
        {segs.map(({ cooler, i }) => {
          const xa = x(i), xb = x(i + 1);
          if (cooler) {
            return (<g key={`c${i}`}><rect x={xa + 8} y={y0 + 10} width={xb - xa - 16} height={h0 - 20} fill="none" stroke="var(--mantine-color-blue-6)" strokeWidth={1.2} strokeDasharray="4 3" />
              <text x={(xa + xb) / 2} y={y0 + h0 / 2 + 4} textAnchor="middle" {...t}>cooler</text></g>);
          }
          stage += 1;
          //  a schematic: the passage narrows along a compressor and widens along a turbine
          const grow = machine === "turbine" ? 1 : -1, n = Math.max(1, st.filter((s) => !s.stream.startsWith("c")).length - 1);
          const ha = h0 * (1 + grow * 0.35 * (stage - 1) / n), hb = h0 * (1 + grow * 0.35 * stage / n);
          return (<g key={`s${i}`}>
            <polygon points={`${xa},${y0 + (h0 - ha) / 2} ${xb},${y0 + (h0 - hb) / 2} ${xb},${y0 + (h0 + hb) / 2} ${xa},${y0 + (h0 + ha) / 2}`}
              fill="none" stroke={INK} strokeWidth={1.2} />
            <text x={(xa + xb) / 2} y={y0 + h0 / 2 + 4} textAnchor="middle" {...t}>stage {stage}</text></g>);
        })}
        {st.map((s, i) => (
          <g key={s.stream}>
            <line x1={x(i)} y1={y0 + h0 + 4} x2={x(i)} y2={y0 + h0 + 14} stroke={INK} strokeWidth={1} />
            <text x={x(i)} y={y0 + h0 + 28} textAnchor="middle" {...t}>{g3(barOf(s.P))} bar</text>
            <text x={x(i)} y={y0 + h0 + 42} textAnchor="middle" {...t}>{g4(s.T)} K</text>
          </g>
        ))}
      </svg>
      <Text size="xs" c="dimmed">Sketch: the states are computed; the shape is not to scale.</Text>
    </Box>
  );
}

/** Two rails in front of the machine; the efficiency one is there only where that sweep was computed. */
const N_GRIP = listGrip("n", "number of stages", COUNTS.map(String), { kind: "slide", from: [-0.42, 0.02, 0.07], to: [-0.1, 0.02, 0.07] }, "below");
const ETA_GRIP = listGrip("eta", "stage efficiency", ETA_SWEEP.map((e) => e.toFixed(2)), { kind: "slide", from: [0.1, 0.02, 0.07], to: [0.42, 0.02, 0.07] }, "below");
const N_ONLY = [N_GRIP], N_AND_ETA = [N_GRIP, ETA_GRIP];

function StripCard({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  const run = runOf(k);
  const [picked, setPicked] = useState(1);
  const sel = run ? Math.min(picked, run.stages.length) : 1;
  const cooled = k.machine === "compressor" && k.intercooled;
  const grips = {
    specs: etaIsFree(k.n, cooled) ? N_AND_ETA : N_ONLY,
    values: { n: COUNTS.indexOf(k.n), eta: ETA_SWEEP.indexOf(k.eta) },
    onCommit: (id: string, i: number) => set(id === "n" ? { ...k, n: COUNTS[i]!, eta: BASE_ETA } : { ...k, eta: ETA_SWEEP[i]! }),
  };
  return (
    <Box p="xs" style={CARD} data-card="strip">
      <Title order={5}>Example 1. The stages of one machine, with pressure and temperature at each station</Title>
      {engineMark(caseOf(k.machine, cooled), "pressure and temperature of each station, from one stored run of the case")}
      <KnobBar k={k} set={set} />
      {run && (
        <Suspense fallback={null}>
          <Stages3D state={sceneState(run, k.machine, sel)} card={stageCard(run, sel)} title={`Stage ${sel} of ${run.stages.length}`}
            onPick={setPicked} grips={grips} fallback={null} />
        </Suspense>
      )}
      {run ? <StageStrip run={run} machine={k.machine} /> : <Text size="sm">no computed case for this position of the controls</Text>}
      {run && (
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="stations">
            <Table.Thead><Table.Tr>
              <Table.Th>station</Table.Th><Table.Th>P, bar</Table.Th><Table.Th>T, K</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {stationsOf(run).map((s) => (
                <Table.Tr key={s.stream}><Table.Td>{s.stream}</Table.Td><Table.Td>{g4(barOf(s.P))}</Table.Td><Table.Td>{g4(s.T)}</Table.Td></Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      )}
    </Box>
  );
}

// ---- the h-s line -----------------------------------------------------------------------------

/** The path of the gas: stations on the plane of entropy (x) and enthalpy (y), both in the table's mass units. */
export function HsFigure({ run }: { run: RunRow }): JSX.Element {
  const st = stationsOf(run);
  //  drawn at one pixel per unit, so the text keeps the page's small size at any width
  const { ref, width } = useElementSize();
  const W = Math.max(280, Math.min(600, Math.round(width) || 560)), H = 280, L = 62, R = 16, T = 14, B = 40;
  const sMin = Math.min(...st.map((p) => p.s_kJ_per_kgK)), sMax = Math.max(...st.map((p) => p.s_kJ_per_kgK));
  const hMin = Math.min(...st.map((p) => p.h_kJ_per_kg)), hMax = Math.max(...st.map((p) => p.h_kJ_per_kg));
  const x = (s: number): number => L + (sMax === sMin ? 0.5 : (s - sMin) / (sMax - sMin)) * (W - L - R);
  const y = (h: number): number => H - B - (hMax === hMin ? 0.5 : (h - hMin) / (hMax - hMin)) * (H - T - B);
  const t = { fontSize: 12, fill: INK } as const;
  const pts = st.map((p) => `${x(p.s_kJ_per_kgK).toFixed(1)},${y(p.h_kJ_per_kg).toFixed(1)}`).join(" ");
  return (
    <Box data-figure="hs" ref={ref} style={SCROLL}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Path of the gas on the plane of specific enthalpy and specific entropy">
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={INK} /><line x1={L} y1={T} x2={L} y2={H - B} stroke={INK} />
        <polyline points={pts} fill="none" stroke={INK} strokeWidth={1.4} />
        {st.map((p) => <circle key={p.stream} cx={x(p.s_kJ_per_kgK)} cy={y(p.h_kJ_per_kg)} r={3} fill={INK} />)}
        <text x={x(st[0]!.s_kJ_per_kgK) + 6} y={y(st[0]!.h_kJ_per_kg) - 16} {...t}>feed</text>
        <text x={L} y={H - B + 14} {...t}>{g4(sMin)}</text><text x={W - R} y={H - B + 14} textAnchor="end" {...t}>{g4(sMax)}</text>
        <text x={L - 4} y={H - B} textAnchor="end" {...t}>{g4(hMin)}</text><text x={L - 4} y={T + 8} textAnchor="end" {...t}>{g4(hMax)}</text>
        <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" {...t}>specific entropy, kJ/(kg K)</text>
        <text x={12} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(T + H - B) / 2})`} {...t}>specific enthalpy, kJ/kg</text>
      </svg>
    </Box>
  );
}

function HsCard({ k }: { k: Knobs }): JSX.Element {
  const run = runOf(k);
  const cooled = k.machine === "compressor" && k.intercooled;
  return (
    <Box p="xs" style={CARD} data-card="hs">
      <Title order={5}>Example 2. The path of the gas, enthalpy against entropy</Title>
      {engineMark(caseOf(k.machine, cooled), "enthalpy and entropy of each station, per kilogram")}
      {run ? <HsFigure run={run} /> : <Text size="sm">no computed case for this position of the controls</Text>}
      {run && (
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="hs">
            <Table.Thead><Table.Tr><Table.Th>station</Table.Th><Table.Th>h, kJ/kg</Table.Th><Table.Th>s, kJ/(kg K)</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {stationsOf(run).map((s) => (
                <Table.Tr key={s.stream}><Table.Td>{s.stream}</Table.Td><Table.Td>{g4(s.h_kJ_per_kg)}</Table.Td><Table.Td>{g4(s.s_kJ_per_kgK)}</Table.Td></Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      )}
    </Box>
  );
}

// ---- experiments 1 and 2: the machine against its stage ----------------------------------------

function CountCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="count">
      <Title order={5}>Example 4. The same machine in more stages</Title>
      {engineMark("stages01_air_compressor_chain", "overall efficiency: the whole-machine isentropic work compared with the work of the chain, from one run")}
      <Text size="sm" data-sweep-title="">Stage efficiency {BASE_ETA.toFixed(2)}, overall ratio {CONSTANTS.overall_ratio}, against the number of stages; the last columns are the sum of the isentropic works of the stages over that of the whole machine.</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="by-count">
          <Table.Thead><Table.Tr>
            <Table.Th>stages</Table.Th><Table.Th>compressor: overall efficiency</Table.Th><Table.Th>compressor: sum of stage isentropic works over the machine's</Table.Th>
            <Table.Th>turbine: overall efficiency</Table.Th><Table.Th>turbine: sum of stage isentropic works over the machine's</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {COUNTS.map((n) => {
              const c = recordedRun("compressor", n)!, t = recordedRun("turbine", n)!;
              return (<Table.Tr key={n} data-row={n}><Table.Td>{n}</Table.Td>
                <Table.Td>{g4(overallEta(c))}</Table.Td><Table.Td>{g4(isentropicSumRatio(c))}</Table.Td>
                <Table.Td>{g4(overallEta(t))}</Table.Td><Table.Td>{g4(isentropicSumRatio(t))}</Table.Td></Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function EfficiencyCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="efficiency">
      <Title order={5}>Example 3. The efficiency of the whole machine against the efficiency of its stage</Title>
      {engineMark("stages01_air_compressor_chain", "overall efficiency of the four-stage cases: isentropic machine compared with the chain")}
      <Text size="sm">Four stages at each stage efficiency computed:</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="by-eta">
          <Table.Thead><Table.Tr><Table.Th>stage efficiency</Table.Th><Table.Th>compressor: overall</Table.Th><Table.Th>turbine: overall</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {ETA_SWEEP.map((e) => {
              const c = selectedRun("compressor", SWEEP_COUNT, e, false)!, t = selectedRun("turbine", SWEEP_COUNT, e, false)!;
              return (<Table.Tr key={e}><Table.Td>{e.toFixed(2)}</Table.Td><Table.Td>{g4(overallEta(c))}</Table.Td><Table.Td>{g4(overallEta(t))}</Table.Td></Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- experiment 3: where the work goes --------------------------------------------------------

function ChainTable({ run, id, title }: { run: RunRow; id: string; title: string }): JSX.Element {
  const shares = workShares(run);
  return (
    <Box style={SCROLL}>
      <Text size="sm" fw={600}>{title}</Text>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>
          <Table.Th>stage</Table.Th><Table.Th>ratio</Table.Th><Table.Th>shaft work, MW (kW / 1000)</Table.Th><Table.Th>share of the chain</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {run.stages.map((s, i) => (
            <Table.Tr key={s.stage}><Table.Td>{s.stage}</Table.Td><Table.Td>{g4(s.ratio)}</Table.Td><Table.Td>{mw(s.W_shaft_kW)}</Table.Td><Table.Td>{g3(shares[i])}</Table.Td></Table.Tr>
          ))}
          <Table.Tr data-row="total"><Table.Td>total of the stages</Table.Td><Table.Td /><Table.Td>{mw(chainWorkKW(run.stages))}</Table.Td><Table.Td /></Table.Tr>
          <Table.Tr><Table.Td>cooler duty, MW (kW / 1000)</Table.Td><Table.Td /><Table.Td>{mw(run.chain.cooler_Q_kW)}</Table.Td><Table.Td /></Table.Tr>
          <Table.Tr><Table.Td>error in the energy balance of the case, kW</Table.Td><Table.Td /><Table.Td>{g3(run.chain.engine_energy_residual_kW)}</Table.Td><Table.Td /></Table.Tr>
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function WorkCard({ k }: { k: Knobs }): JSX.Element {
  const n = k.n, plain = recordedRun("compressor", n)!, cooled = recordedRun("compressorIntercooled", n)!;
  const saving = coolingSaving(n);
  return (
    <Box p="xs" style={CARD} data-card="work">
      <Title order={5}>Example 5. Where the work of the compressor goes, with and without cooling between the stages</Title>
      {engineMark("stages01_air_compressor_chain", "shaft work of each stage")}
      {engineMark("stages02_air_compressor_intercooled", "the same chain with a cooler after each stage but the last, to the feed temperature")}
      {pageMark("share = work of a stage / sum over the stages; saving = 1 - work with cooling / work without")}
      <Text size="xs" c="dimmed" data-knob-scope="">The tables follow the number of stages of the strip above ({n}).</Text>
      <ChainTable run={plain} id="work-plain" title="Without cooling" />
      <ChainTable run={cooled} id="work-cooled" title="With cooling between the stages" />
      <Text size="sm" data-saving="">Work removed by the cooling at {n} stages: {saving === null ? "—" : g3(saving)} of the plain chain's.  Last stage over first, plain chain: {g3(lastOverFirst(plain))}; cooled chain: {g3(lastOverFirst(cooled))}.</Text>
    </Box>
  );
}

// ---- experiment 4: the interstage pressure ----------------------------------------------------

function OptimumCard(): JSX.Element {
  const rows = intercoolingRows();
  return (
    <Box p="xs" style={CARD} data-card="optimum">
      <Title order={5}>Example 6. The interstage pressure of two cooled stages</Title>
      {engineMark("stages02_air_compressor_intercooled", "work of the two-stage compressor at each interstage pressure (sum of the two stages)")}
      {pageMark("geometric mean = sqrt(P_in P_out)")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="sweep">
          <Table.Thead><Table.Tr>
            <Table.Th>interstage pressure, bar</Table.Th><Table.Th>ratio of stage 1</Table.Th><Table.Th>ratio of stage 2</Table.Th>
            <Table.Th>work of the two stages, MW</Table.Th><Table.Th>cooler duty, MW (kW / 1000)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.interstage_bar} data-row={r.interstage_bar}>
                <Table.Td>{r.interstage_bar}</Table.Td><Table.Td>{g4(r.ratios[0])}</Table.Td><Table.Td>{g4(r.ratios[1])}</Table.Td>
                <Table.Td>{mw(r.W_shaft_kW)}</Table.Td><Table.Td>{mw(r.cooler_Q_kW)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-optimum="">Least work in the sweep, at {sweepOptimumBar()} bar; geometric mean of the end pressures: {g4(geometricMeanBar())} bar.</Text>
    </Box>
  );
}

// ---- the problems -------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const r = problemRows(), a = r.interstage, m = r.machine, c = r.count;
  const P: { id: string; statement: string; solution: JSX.Element }[] = [
    { id: "p1",
      statement: "Two compressor stages take the gas from the feed pressure to the outlet pressure of the sweep, with the gas cooled to the feed temperature between them.  Which interstage pressure should be chosen, and by how much does the work of the chain grow at each end of the sweep?",
      solution: <>The two stages do the same work when they take the same pressure ratio, and each ratio is then the square root of the overall one: the geometric mean of the end pressures is {g4(a.geometricBar)} bar.  The least work computed is at {a.optimumBar} bar, at {mw(a.optimumKW)} MW, with the ratios {g4(a.ratiosAtOptimum[0])} and {g4(a.ratiosAtOptimum[1])}; at {a.lowBar} bar the chain takes {g3(a.lowOverOptimum)} times that work and at {a.highBar} bar {g3(a.highOverOptimum)} times. Cooled to the same inlet temperature, one stage's work grows with its ratio faster than the other's falls, so the sum is least where the two are equal; the work of the two stages {a.stageWorksEqual ? "is equal" : "differs"} in the two-stage row of the cooled chain.</> },
    { id: "p2",
      statement: "Four stages of one efficiency compress the gas over the overall ratio of the chapter.  How much more shaft work does the chain need than one isentropic machine, and how much less does the four-stage turbine deliver than its isentropic machine?  Relate each to the overall efficiency.",
      solution: <>The compressor chain takes {mw(m.compressorChainKW)} MW against {mw(m.compressorWholeKW)} MW for the isentropic machine: {mw(m.compressorExcessKW)} MW more, and the quotient is the overall efficiency {g4(m.compressorEta)}.  The turbine chain delivers {mw(m.turbineChainKW)} MW against {mw(m.turbineWholeKW)} MW: {mw(m.turbineShortfallKW)} MW less, an overall efficiency of {g4(m.turbineEta)}.  The compressor needs more than the ideal and the turbine delivers less, as any real machine does; the overall efficiency of the compressor is lower than the stage's because the heat of each stage is paid for again, and that of the turbine is higher because the heat of each stage is partly recovered.</> },
    { id: "p3",
      statement: "The same machine is split from four stages into the largest number computed.  By how much does the overall efficiency of the compressor change, and by how much that of the turbine?  What does the direction say about the stage count?",
      solution: <>Between {c.n1} and {c.n2} stages the compressor's overall efficiency goes from {g4(c.compressorEta1)} to {g4(c.compressorEta2)}, a fall of {g3(c.compressorStep)}, and the turbine's from {g4(c.turbineEta1)} to {g4(c.turbineEta2)}, a rise of {g3(c.turbineStep)} (differences from the table).  More stages make the compressor worse and the turbine better at the same stage efficiency, so a count is chosen by what each stage costs and what the pressure ratio of one stage allows, not by the efficiency of the machine alone; the aerodynamic limit on one stage's ratio is outside the chapter.</> },
  ];
  return (
    <Box p="xs" style={CARD} data-card="problems">
      <Title order={5}>Open problems, with worked solutions</Title>
      {pageMark("ratios and differences of the computed values; each solution shows the working")}
      {P.map((p) => (
        <Box key={p.id} mt="xs" data-problem={p.id}>
          <Text size="sm">{p.statement}</Text>
          <details><summary style={{ cursor: "pointer" }}>Worked solution</summary><Text size="sm" mt={4}>{p.solution}</Text></details>
        </Box>
      ))}
    </Box>
  );
}

// ---- the predictions and the chapter ------------------------------------------------------------

const eta0 = BASE_ETA.toFixed(2);
export const PREDICTIONS: readonly Prediction[] = [
  { id: "ms-a", q: `Four stages, each of efficiency ${eta0}, over one overall ratio.  How do the compressor and the turbine compare with their stage?`,
    options: ["the compressor is below the stage and the turbine above", "the compressor is above the stage and the turbine below", "both are below", "both are above", "both equal the stage"],
    observed: stageVersusMachine(), why: "Each overall efficiency compares the chain with one isentropic machine in the same run." },
  { id: "ms-b", q: "As the same machine is split into more stages, what does the overall efficiency of the compressor do?",
    options: ["it falls", "it rises", "it does not move"], observed: countTrend(), why: "Compare the fewest and the most stages computed." },
  { id: "ms-c", q: "In the compressor without cooling, how does the work of the last stage compare with the work of the first?",
    options: ["the last stage takes more", "the same", "the last stage takes less"], observed: plainLastStage(), why: "Compare the work of the last and first stages." },
  { id: "ms-d", q: "Two compressor stages with cooling between them, the interstage pressure swept: where is the work of the chain least?",
    options: ["at the low end of the sweep", "at the geometric mean of the end pressures", "at the high end of the sweep"], observed: optimumPosition(),
    why: "Compare the least work in the table with the geometric mean of the end pressures." },
];

export function machineBlocks(parts: Record<"strip" | "hs" | "efficiency" | "count" | "work" | "optimum" | "problems", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: MACHINE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("strip", 1, bench(parts.strip)),
    section("hs", 2, bench(parts.hs)),
    section("efficiency", 3, { kind: "predict", id: "ms-a", children: parts.efficiency }, { kind: "predict", id: "ms-b", children: parts.count }),
    section("work", 4, { kind: "predict", id: "ms-c", children: parts.work }),
    section("optimum", 5, { kind: "predict", id: "ms-d", children: parts.optimum }, bench(parts.problems)),
  ];
}

export function MachineStagesTool({ initial }: { initial?: Partial<Knobs> } = {}): JSX.Element {
  const [k, set] = useState<Knobs>({ ...DEFAULT_KNOBS, ...initial });
  const doc: LessonDoc = {
    form: "handbook",
    title: "Turbine and compressor, stage by stage",
    question: MACHINE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Four stages of efficiency {eta0}: the compressor as a whole reaches {g4(overallEta(recordedRun("compressor", SWEEP_COUNT)!))},
          the turbine {g4(overallEta(recordedRun("turbine", SWEEP_COUNT)!))}.
        </Text>
        {engineMark("stages01_air_compressor_chain", "overall efficiencies of the four-stage cases")}
      </Group>
    ),
    steps: MACHINE_STEPS,
    quiz: MACHINE_QUIZ,
    limits: MACHINE_LIMITS,
    predictions: PREDICTIONS,
    blocks: machineBlocks({
      strip: <StripCard k={k} set={set} />, hs: <HsCard k={k} />, efficiency: <EfficiencyCard />, count: <CountCard />, work: <WorkCard k={k} />, optimum: <OptimumCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="machine-stages" doc={doc} />;
}

export default MachineStagesTool;
