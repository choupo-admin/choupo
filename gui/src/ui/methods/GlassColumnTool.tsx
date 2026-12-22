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
  or column35_glass_column (industrial) LIVE in the browser engine; the
  declared tray geometry of each (spacing, weir, bore, downcomer area) is the
  case's own hydraulics block, repeated in HYDRAULICS below and held equal to
  the case by tests/glassColumnTool.test.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Button, Group, Loader, SegmentedControl, Slider, Stack, Text } from "@mantine/core";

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
} from "./glassColumnKnobs.js";
import { GLASS_LIMITS, GLASS_OPENING, GLASS_STEPS } from "./glassColumnLesson.js";

export const GLASS_THEORY_LABEL = "sec:column-as-a-system";

export type GlassCase = "pilot" | "industrial";

export const GLASS_CASES: Readonly<Record<GlassCase, {
  label: string; witness: string; unit: string; hyd: DeclaredHydraulics;
}>> = {
  pilot: {
    label: "Pilot glass column", witness: "steady/distillation/column36_glass_pilot", unit: "column36",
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
    { id: "refluxRatio", label: "reflux ratio", unit: "", min: r.min, max: r.max, step: r.step, part: { kind: "wheel", at: [-0.24, l.y[0]! + 0.205, 0.03], r: 0.04, turns: 1 }, labelAt: "below" },
    { id: "feedStage", label: "feed on", unit: "", min: f.min, max: l.nPlates, step: 1, show: (v) => `stage ${v}`,
      part: { kind: "slide", from: [0.17, l.y[f.min - 1]! + 0.12, 0.02], to: [0.17, l.y[l.nPlates - 1]! + 0.12, 0.02] }, labelAt: "right" },
  ];
}

/** The view: 3D where WebGL2 is available (GlassLabView decides), the SVG figure otherwise. */
export function GlassColumnView({ model, hyd, soundRef, operate }: {
  model: GlassModel; hyd: DeclaredHydraulics; soundRef?: SoundRef;
  /** the two knobs that are parts of the column: the reflux valve and the feed nozzle */
  operate?: { values: { refluxRatio: number; feedStage: number }; onCommit(id: string, value: number): void };
}): JSX.Element {
  const scene = useMemo(() => columnScene3d(model, hyd), [model, hyd]);
  const specs = useMemo(() => columnGrips(columnLayout(scene)), [scene]);
  const figure = (
    <GlassColumn model={model}
      {...(hyd.traySpacing_m !== undefined ? { traySpacing_mm: hyd.traySpacing_m * 1000 } : {})}
      {...(hyd.weirHeight_m !== undefined ? { weirHeight_mm: hyd.weirHeight_m * 1000 } : {})} />
  );
  return (
    <GlassColumn3D scene={scene} fallback={figure} height={560} {...(operate ? { grips: { specs, ...operate } } : {})} {...(soundRef ? { soundRef } : {})} />
  );
}

export function glassBlocks(view: React.ReactNode): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: GLASS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("shows", 1, bench(view)),
    section("plate", 2),
    section("modes", 3),
    section("engine-or-drawn", 4),
    section("steady", 5),
  ];
}

export function GlassColumnTool({ result, initial = "pilot" }: { result?: RunResult | null; initial?: GlassCase } = {}): JSX.Element {
  const [which, setWhich] = useState<GlassCase>(initial);
  const c = GLASS_CASES[which];
  //  THE KNOBS (G6): reflux ratio, number of stages and feed stage are scalars of the case's flowsheetDict,
  //  rewritten before each engine run; a knob at the case's own value writes nothing.
  const [values, setValues] = useState<{ [id: string]: number }>({});
  const base = COLUMN_CASE_KNOBS[which];
  const knobs = useMemo(() => knobsFromValues(base, values), [base, values]);
  const overrides = useMemo(() => columnOverrides(base, knobs), [base, knobs]);
  const run = useMethodRun(result === undefined ? c.witness : null, overrides,
    `${which}|${knobs.refluxRatio}|${knobs.nStages}|${knobs.feedStage}`, "choupoSolve");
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
    && (busy || model.N !== knobs.nStages || model.feedStage !== knobs.feedStage || Math.abs(model.R - knobs.refluxRatio) > 1e-9);

  const view = (
    <Stack gap="xs">
      <SegmentedControl size="xs" value={which} onChange={(v) => { setWhich(v as GlassCase); setValues({}); }}
        data={(Object.keys(GLASS_CASES) as GlassCase[]).map((k) => ({ value: k, label: GLASS_CASES[k].label }))} />
      <Group gap="md" align="flex-start" wrap="wrap" data-testid="column-knobs">
        {COLUMN_KNOBS.map((k) => {
          const v = knobs[k.id];
          const max = k.id === "feedStage" ? knobs.nStages - 1 : k.max;
          return (
            <Box key={k.id} style={{ minWidth: 200, flex: 1 }} data-knob={k.id}>
              <Text size="xs">{k.label}: <b>{k.id === "refluxRatio" ? v.toFixed(1) : v}</b></Text>
              <Slider size="sm" min={k.min} max={max} step={k.step} value={v}
                label={null} aria-label={k.label}
                onChange={(x) => setValues((st) => ({ ...st, [k.id]: x }))} />
            </Box>
          );
        })}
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
            {...(result === undefined ? { operate: { values: { refluxRatio: knobs.refluxRatio, feedStage: knobs.feedStage }, onCommit: (id: string, x: number) => setValues((st) => ({ ...st, [id]: x })) } } : {})} />
        : (run.err && !stale) || result === null
          ? <Text size="sm" c="red">The column did not run{run.err ? `: ${run.err}` : "."}</Text>
          : <Group gap="xs" data-computing={which}><Loader size="sm" />
              <Text size="sm">Computing {c.label}: the engine is solving the column.</Text></Group>}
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
    blocks: glassBlocks(view),
  };
  //  no wrapper: the lesson document is its own scroll container and needs the
  //  workspace height (a <Box> here stopped the page from scrolling, Vítor 12-13)
  return <LessonDocument tool="glass-column" doc={doc} />;
}

export default GlassColumnTool;
