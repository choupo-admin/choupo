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
  GlassColumnTool -- the chapter "The glass column: a distillation column seen
  from inside" (tool id `glass-column`; BACKLOG C672 G6), in the handbook form
  (lessonDocument.tsx).  The 3D view is ui/methods/glassColumn3d/GlassColumn3D;
  without WebGL2 the 2.5D SVG figure (GlassColumn.tsx) is drawn instead.

  DATA.  The page runs steady/distillation/column36_glass_pilot (the pilot)
  column35_glass_column (industrial) or totalReflux03_glass_pilot (the pilot
  at total reflux, C1023) LIVE in the browser engine; the
  declared tray geometry of each (spacing, weir, bore, downcomer area) is the
  case's own hydraulics block, repeated in HYDRAULICS below and held equal to
  the case by tests/glassColumnTool.test.ts.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import { Box, Button, Group, Loader, SegmentedControl, Slider, Stack, Table, Text } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  columnScene3d, readGlassColumn, type DeclaredHydraulics, type GlassColumn as GlassModel,
} from "../../case/glassColumn.js";
import GlassColumn from "./GlassColumn.js";
import GlassColumn3D from "./glassColumn3d/GlassColumn3D.js";
import { columnLayout, type ColumnLayout } from "./glassColumn3d/sceneParams.js";
import type { GripSpec } from "../glassLab/grips.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import type { SoundRef } from "../glassLab/soundMap.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  COLUMN_CASE_KNOBS, COLUMN_KNOBS, COLUMN_SOUND_REF, COLUMN_TRANSITION_BANNER, columnOverrides, knobsFromValues,
  TOTAL_KNOBS, totalKnobsFromValues, totalOverrides,
} from "./glassColumnKnobs.js";
import { GLASS_LIMITS, GLASS_OPENING, GLASS_STEPS } from "./glassColumnLesson.js";

export const GLASS_THEORY_LABEL = "sec:column-as-a-system";

export type GlassCase = "pilot" | "totalReflux" | "industrial";

export const GLASS_CASES: Readonly<Record<GlassCase, {
  label: string; witness: string; unit: string; hyd: DeclaredHydraulics;
}>> = {
  pilot: {
    label: "Pilot glass column", witness: "steady/distillation/column36_glass_pilot", unit: "column36",
    hyd: { traySpacing_m: 0.30, weirHeight_m: 0.025, diameter_m: 0.18, downcomerAreaFraction: 0.12 },
  },
  totalReflux: {
    label: "Pilot at total reflux", witness: "steady/distillation/totalReflux03_glass_pilot", unit: "column",
    hyd: { traySpacing_m: 0.30, weirHeight_m: 0.025, diameter_m: 0.18, downcomerAreaFraction: 0.12 },
  },
  industrial: {
    label: "Industrial column (15 stages)", witness: "steady/distillation/column35_glass_column", unit: "column35",
    hyd: { traySpacing_m: 0.50, weirHeight_m: 0.050, diameter_m: 1.35, downcomerAreaFraction: 0.12 },
  },
};

const g = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";

function liveRun(witness: string, busy: boolean, key: string): EngineRun {
  return { mode: "live", case: witness, busy, runKey: key };
}

/** The reflux valve on the return line, and the feed nozzle that slides from plate to plate. */
export function columnGrips(l: ColumnLayout): readonly GripSpec[] {
  const spec = (id: string) => COLUMN_KNOBS.find((k) => k.id === id)!;
  const r = spec("refluxRatio"), f = spec("feedStage");
  return [
    { id: "refluxRatio", label: "reflux ratio", unit: "", min: r.min, max: r.max, step: r.step, part: { kind: "wheel", at: [-0.24, l.y[0]! + (l.head.reflux + l.head.cone + 0.04) / 2, 0.03], r: 0.04, turns: 1 }, labelAt: "left" },
    { id: "feedStage", label: "feed on", unit: "", min: f.min, max: l.nPlates, step: 1, show: (v) => `stage ${v}`,
      part: { kind: "slide", from: [0.17, l.y[f.min - 1]! + 0.4 * l.spacing, 0.02], to: [0.17, l.y[l.nPlates - 1]! + 0.4 * l.spacing, 0.02] }, labelAt: "right" },
  ];
}

/** At total reflux: the wheel of the heater sets the boil-up, a handle by the flask its benzene. */
export function totalRefluxGrips(): readonly GripSpec[] {
  const spec = (id: string) => TOTAL_KNOBS.find((k) => k.id === id)!;
  const v = spec("boilupRate"), x = spec("benzene");
  return [
    { id: "boilupRate", label: "heater: boil-up", unit: "kmol/h", min: v.min, max: v.max, step: v.step, part: { kind: "wheel", at: [-0.42, 0.215, 0.12], r: 0.07, turns: 1 }, labelAt: "above" },
    { id: "benzene", label: "benzene in the flask", unit: "", min: x.min, max: x.max, step: x.step, show: (f) => `${f.toFixed(2)} mole fraction`,
      part: { kind: "slide", from: [0.24, 0.08, 0.02], to: [0.24, 0.42, 0.02] }, labelAt: "right" },
  ];
}

/** The view: 3D where WebGL2 is available (GlassLabView decides), the SVG figure otherwise. */
export function GlassColumnView({ model, hyd, soundRef, operate }: {
  model: GlassModel; hyd: DeclaredHydraulics; soundRef?: SoundRef;
  /** the knobs that are parts of the column: the reflux valve and the feed nozzle, or at total reflux the heater and the charge */
  operate?: { values: { [id: string]: number }; onCommit(id: string, value: number): void };
}): JSX.Element {
  const scene = useMemo(() => columnScene3d(model, hyd), [model, hyd]);
  const specs = useMemo(() => (scene.totalReflux ? totalRefluxGrips() : columnGrips(columnLayout(scene))), [scene]);
  //  the column at total reflux is read from flask to head; the industrial one is wide enough, for its height, to be read whole
  const whole = scene.totalReflux || columnLayout(scene).fine < 0.5;
  const figure = (
    <GlassColumn model={model}
      {...(hyd.traySpacing_m !== undefined ? { traySpacing_mm: hyd.traySpacing_m * 1000 } : {})}
      {...(hyd.weirHeight_m !== undefined ? { weirHeight_mm: hyd.weirHeight_m * 1000 } : {})} />
  );
  return (
    <GlassColumn3D scene={scene} fallback={figure} height={whole && !scene.totalReflux ? 640 : 560} {...(whole ? { view: "whole" as const } : {})} {...(operate ? { grips: { specs, ...operate } } : {})} {...(soundRef ? { soundRef } : {})} />
  );
}

/** One state of the experiment, as the engine returned it. */
export interface TotalRunRow {
  key: string; boilup: number; plates: number; xFlask: number; xTop: number; xBottom: number;
  alpha: number; theoretical: number; between: number; Eo: number; EMV: number; flood: number | null; weeping: number | null;
}
export function totalRunRow(m: GlassModel): TotalRunRow | null {
  const t = m.totalReflux;
  if (!t) return null;
  return {
    key: `${m.V_boilup_kmolh.toFixed(3)}|${m.N}|${t.xFlask.toFixed(3)}`, boilup: m.V_boilup_kmolh, plates: m.N - 1, xFlask: t.xFlask,
    xTop: t.xTopPlate, xBottom: t.xBottomPlate, alpha: t.alpha, theoretical: t.theoretical, between: t.platesBetween, Eo: t.Eo, EMV: t.EMV,
    flood: m.rating?.floodApproach_max ?? null, weeping: m.rating?.weepingStages ?? null,
  };
}
/** The runs made so far with the new one last: a state met again moves to the end, twelve are kept. */
export const addRun = (rows: readonly TotalRunRow[], r: TotalRunRow): TotalRunRow[] =>
  [...rows.filter((q) => q.key !== r.key), r].slice(-12);

/** The readings of the experiment and the efficiency that follows, one row per run the reader made. */
export function TotalRefluxRuns({ rows, run, onStart }: { rows: readonly TotalRunRow[]; run: EngineRun; onStart?: () => void }): JSX.Element {
  if (rows.length === 0) return (
    <Group gap="xs" data-total-runs="0">
      <Text size="sm">The table opens with the first run of the column at total reflux.</Text>
      {onStart && <Button size="compact-sm" variant="light" onClick={onStart}>Shut the distillate valve and run</Button>}
    </Group>
  );
  return (
    <Box data-total-runs={rows.length} style={{ overflowX: "auto" }}>
      <OriginMark of={["engine", "page"]} run={run} note="every number is the engine's, except the plates between the samples: the number of plates less one" />
      <Table withTableBorder fz="xs">
        <Table.Thead><Table.Tr>
          {["boil-up, kmol/h", "plates", "x flask", "x bottom plate", "x top plate", "mean relative volatility", "equilibrium stages", "plates between", "overall efficiency", "mean Murphree efficiency", "flood approach", "weeping plates"]
            .map((h) => <Table.Th key={h}>{h}</Table.Th>)}
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.key}>
              {[g(r.boilup, 1), String(r.plates), g(r.xFlask, 2), g(r.xBottom, 4), g(r.xTop, 4), g(r.alpha, 3), g(r.theoretical, 2),
                String(r.between), g(r.Eo, 3), g(r.EMV, 3), g(r.flood, 2), r.weeping === null ? "—" : String(r.weeping)]
                .map((v, i) => <Table.Td key={i} ff="monospace">{v}</Table.Td>)}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed">x: mole fraction of benzene in the liquid.  The last row is the latest run; the table keeps twelve.</Text>
    </Box>
  );
}

export function glassBlocks(view: React.ReactNode, runs: React.ReactNode = null): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: GLASS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("shows", 1, bench(view)),
    section("plate", 2),
    section("modes", 3),
    section("engine-or-drawn", 4),
    section("steady", 5),
    section("total-reflux", 6, bench(runs)),
  ];
}

export function GlassColumnTool({ result, initial = "pilot" }: { result?: RunResult | null; initial?: GlassCase } = {}): JSX.Element {
  const [which, setWhich] = useState<GlassCase>(initial);
  const c = GLASS_CASES[which];
  //  THE KNOBS (G6): reflux ratio, number of stages and feed stage are scalars of the case's flowsheetDict,
  //  rewritten before each engine run; a knob at the case's own value writes nothing.
  const [values, setValues] = useState<{ [id: string]: number }>({});
  const total = which === "totalReflux";
  const base = COLUMN_CASE_KNOBS[total ? "pilot" : which];
  const knobs = useMemo(() => knobsFromValues(base, values), [base, values]);
  const tk = useMemo(() => totalKnobsFromValues(values), [values]);
  const overrides = useMemo(() => (total ? totalOverrides(tk) : columnOverrides(base, knobs)), [total, tk, base, knobs]);
  const [runs, setRuns] = useState<readonly TotalRunRow[]>([]);
  const run = useMethodRun(result === undefined ? c.witness : null, overrides,
    total ? `${which}|${tk.boilupRate}|${tk.nStages}|${tk.benzene}` : `${which}|${knobs.refluxRatio}|${knobs.nStages}|${knobs.feedStage}`, "choupoSolve");
  const res = result === undefined ? run.result : result;
  const busy = result === undefined && run.busy;
  const read = useMemo(() => readGlassColumn(res), [res]);
  //  ONE CASE AT A TIME (review 2026-12-18, 3.1 / B1): the selector changes at once, the run
  //  answers later.  A result is shown only under the case it was computed for (its unit
  //  name); until the run for the selected case arrives the page says it is computing and
  //  shows no number, figure or provenance of the other case -- never a mix.
  const model = read && read.unit === c.unit ? read : null;
  const stale = read !== null && read.unit !== c.unit;
  //  a state is pending while the engine has not answered the knobs as set: the shown model is the previous steady state
  const pending = result === undefined && model !== null
    && (busy || (total
      ? model.N !== tk.nStages || Math.abs(model.V_boilup_kmolh - tk.boilupRate) > 1e-6 || Math.abs((model.totalReflux?.xFlask ?? NaN) - tk.benzene) > 1e-6
      : model.N !== knobs.nStages || model.feedStage !== knobs.feedStage || Math.abs(model.R - knobs.refluxRatio) > 1e-9));
  const row = useMemo(() => (model ? totalRunRow(model) : null), [model]);
  useEffect(() => { if (row) setRuns((q) => addRun(q, row)); }, [row]);
  const shownRuns = row && runs.length === 0 ? [row] : runs;
  const sliders = total
    ? TOTAL_KNOBS.map((k) => ({ ...k, v: tk[k.id], text: k.id === "nStages" ? String(tk[k.id]) : k.id === "benzene" ? tk[k.id].toFixed(2) : `${tk[k.id].toFixed(1)} ${k.unit}` }))
    : COLUMN_KNOBS.map((k) => ({ ...k, max: k.id === "feedStage" ? knobs.nStages - 1 : k.max, v: knobs[k.id], text: k.id === "refluxRatio" ? knobs[k.id].toFixed(1) : String(knobs[k.id]) }));

  const view = (
    <Stack gap="xs">
      <SegmentedControl size="xs" value={which} onChange={(v) => { setWhich(v as GlassCase); setValues({}); }}
        data={(Object.keys(GLASS_CASES) as GlassCase[]).map((k) => ({ value: k, label: GLASS_CASES[k].label }))} />
      <Group gap="md" align="flex-start" wrap="wrap" data-testid="column-knobs">
        {sliders.map((k) => (
          <Box key={k.id} style={{ minWidth: 200, flex: 1 }} data-knob={k.id}>
            <Text size="xs">{k.label}: <b>{k.text}</b></Text>
            <Slider size="sm" min={k.min} max={k.max} step={k.step} value={k.v}
              label={null} aria-label={k.label}
              onChange={(x) => setValues((st) => ({ ...st, [k.id]: x }))} />
          </Box>
        ))}
        <Button size="compact-xs" variant="default" onClick={() => setValues({})}
          disabled={overrides.length === 0}>The case&apos;s own column</Button>
      </Group>
      {pending && (
        <Text size="xs" c="dimmed" data-transition-banner="">{COLUMN_TRANSITION_BANNER}</Text>
      )}
      {run.err && model && result === undefined && (
        <Text size="xs" c="red" data-knob-error="">The engine did not solve this state: {run.err}</Text>
      )}
      {model
        ? <GlassColumnView model={model} hyd={c.hyd} soundRef={COLUMN_SOUND_REF[which]}
            {...(result === undefined ? { operate: { values: total ? { boilupRate: tk.boilupRate, benzene: tk.benzene } : { refluxRatio: knobs.refluxRatio, feedStage: knobs.feedStage }, onCommit: (id: string, x: number) => setValues((st) => ({ ...st, [id]: x })) } } : {})} />
        : (run.err && !stale) || result === null
          ? <Text size="sm" c="red">The column did not run{run.err ? `: ${run.err}` : "."}</Text>
          : <Group gap="xs" data-computing={which}><Loader size="sm" />
              <Text size="sm">Computing {c.label}: the engine is solving the column.</Text></Group>}
      {row && model && (
        <Text size="sm" data-total-readout="">
          Overall efficiency <b>{g(row.Eo, 3)}</b>: the liquids of the top and the bottom plate, x = {g(row.xTop, 4)} and {g(row.xBottom, 4)} benzene,
          are {g(row.theoretical, 2)} equilibrium stages apart, across the {row.between} plates between them.  The last section keeps the runs in a table.
        </Text>
      )}
      <Group gap={8}>
        <Text size="xs" c="dimmed">{model
          ? `Engine run of ${c.witness.replace("steady/", "")}.`
          : `Run of ${c.witness.replace("steady/", "")} pending.`}</Text>
        <OriginMark of={["engine", "page"]} run={liveRun(c.witness, busy || !model, `${which}:${model?.N ?? "-"}`)} />
      </Group>
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "The glass column: a distillation column seen from inside",
    question: GLASS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {model
            ? `${c.label}: ${model.N} stages, benzene and toluene, top ${g(model.T_top, 1)} K, bottom ${g(model.T_bottom, 1)} K, `
              + `reboiler ${g(model.Q_reboiler_kW, 2)} kW, condenser ${g(-model.Q_condenser_kW, 2)} kW removed.`
            : `${c.label}: computing; the numbers of the previous case are not shown.`}
        </Text>
        <OriginMark of={["engine"]} run={liveRun(c.witness, busy, `open:${which}`)} />
      </Group>
    ),
    steps: GLASS_STEPS,
    quiz: [],
    limits: GLASS_LIMITS,
    blocks: glassBlocks(view, <TotalRefluxRuns rows={shownRuns} run={liveRun(GLASS_CASES.totalReflux.witness, total && busy, `runs:${shownRuns.length}`)}
      {...(total ? {} : { onStart: () => { setWhich("totalReflux"); setValues({}); } })} />),
  };
  //  no wrapper: the lesson document is its own scroll container and needs the
  //  workspace height (a <Box> here stopped the page from scrolling, Vítor 12-13)
  return <LessonDocument tool="glass-column" doc={doc} />;
}

export default GlassColumnTool;
