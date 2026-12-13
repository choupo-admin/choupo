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
  GlassAdsorberTool -- "The glass adsorption column" (tool id `glass-adsorber`;
  BACKLOG C705 slice A2, real mode), in the handbook form (lessonDocument.tsx).
  The page runs batch/adsorber/batch31_glass_bed_packings LIVE with the chosen
  packing written as dictionary overrides (case/glassBed.ts), draws the bed in
  3D (glassBed3d/GlassBed3D) and prints the engine's readings with their
  origin.  The time cursor and the comparison of two beds are slice A3.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Group, Loader, Select, Stack, Table, Text } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  GLASS_BED_WITNESS, PACKINGS, packingById, packingOverrides, readGlassBed,
  type GlassBedRun, type PackingId,
} from "../../case/glassBed.js";
import { FEED_U_M_S, feedFlow_Lmin } from "./glassBed3d/sceneParams.js";
import GlassBed3D from "./glassBed3d/GlassBed3D.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { GLASS_ADSORBER_LIMITS, GLASS_ADSORBER_OPENING, GLASS_ADSORBER_STEPS } from "./glassAdsorberLesson.js";

export const GLASS_ADSORBER_THEORY_LABEL = "sec:packing-of-a-fixed-bed";

const f = (v: number, d: number): string => (Number.isFinite(v) ? v.toFixed(d) : "—");

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: GLASS_BED_WITNESS, busy, runKey: key };
}

/** The readings of one run: every number is `run.readout` (one home). */
export function GlassBedReadings({ run, busy }: { run: GlassBedRun; busy: boolean }): JSX.Element {
  const r = run.readout, p = run.packing;
  const row = (label: string, value: string) => (
    <Table.Tr key={label}><Table.Td>{label}</Table.Td><Table.Td>{value}</Table.Td></Table.Tr>
  );
  return (
    <Stack gap={6} data-testid="glass-readings">
      <Group gap={8}><Text size="sm" fw={600}>From the engine</Text><OriginMark of={["engine"]} run={liveRun(busy, `eng:${p.id}`)} /></Group>
      <Table withTableBorder={false} verticalSpacing={2} fz="sm"><Table.Tbody>
        {row("Breakthrough time (5 % of the feed)", `${f(r.tBreakthrough_s, 0)} s`)}
        {row("Stoichiometric time", `${f(r.tStoichiometric_s, 0)} s`)}
        {row("Pressure drop, first cell centre to outlet", `${f(r.pressureDrop_Pa, 1)} Pa`)}
        {row("Pressure at the inlet cell", `${f(r.pInletCell_Pa / 1000, 3)} kPa`)}
        {row("Pressure at the outlet", `${f(r.pOut_Pa / 1000, 3)} kPa`)}
      </Table.Tbody></Table>
      <Group gap={8}><Text size="sm" fw={600}>From the page, on those two times</Text>
        <OriginMark of={["page"]} arithmetic="t_5 / t_st, L (1 - t_5 / t_st), and u x area for the feed" /></Group>
      <Table withTableBorder={false} verticalSpacing={2} fz="sm"><Table.Tbody>
        {row("Capacity used at breakthrough", `${f(100 * r.capacityUsed, 1)} %`)}
        {row("Feed flow, u x area (case inputs)", `${f(feedFlow_Lmin(FEED_U_M_S), 2)} L/min`)}
        {row("Length of unused bed", `${f(1000 * r.lub_m, 0)} mm`)}
      </Table.Tbody></Table>
      <Group gap={8}><Text size="sm" fw={600}>Assumed, as the case declares</Text>
        <OriginMark of={["assumption"]} assumed={`${p.label}: assumed sample data; isotherm quality ${r.isothermQuality}`} /></Group>
      <Text size="sm">
        Particle {p.dParticle_mm} mm, sphericity {p.sphericity}, voidage {p.eps}; isotherm record quality {r.isothermQuality}.
        Keys this packing writes: {p.keys.length ? p.keys.join(", ") : "none (the reference case)"}.
      </Text>
      {p.derivation && <Text size="xs" c="dimmed">{p.derivation}</Text>}
    </Stack>
  );
}

export function glassAdsorberBlocks(view: React.ReactNode, readings: React.ReactNode): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: GLASS_ADSORBER_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("shows", 1, bench(view)),
    section("instruments", 2, bench(readings)),
    section("unused-bed", 3),
    section("engine-or-drawn", 4),
  ];
}

export function GlassAdsorberTool({ result, initial = "beads13X_4mm" }: { result?: RunResult | null; initial?: PackingId } = {}): JSX.Element {
  const [which, setWhich] = useState<PackingId>(initial);
  const overrides = useMemo(() => packingOverrides(which), [which]);
  const run = useMethodRun(result === undefined ? GLASS_BED_WITNESS : null, overrides, which, "choupoBatch");
  const res = result === undefined ? run.result : result;
  const busy = result === undefined && run.busy;
  const model = useMemo<{ run: GlassBedRun | null; err: string | null }>(() => {
    if (!res) return { run: null, err: null };
    try { return { run: readGlassBed(res, which), err: null }; }
    catch (e) { return { run: null, err: e instanceof Error ? e.message : String(e) }; }
  }, [res, which]);

  const view = (
    <Stack gap="xs">
      <Select size="xs" label="Packing" value={which} allowDeselect={false}
        data={PACKINGS.map((p) => ({ value: p.id, label: p.label }))}
        onChange={(v) => { if (v) setWhich(v as PackingId); }} />
      {model.run
        ? <GlassBed3D run={model.run} height={560} />
        : model.err || run.err || result === null
          ? <Text size="sm" c="red">The bed did not run{model.err ?? run.err ? `: ${model.err ?? run.err}` : "."}</Text>
          : <Group gap="xs"><Loader size="sm" /><Text size="sm">The engine is integrating the bed in time.</Text></Group>}
      <Group gap={8}>
        <Text size="xs" c="dimmed">Engine run of {GLASS_BED_WITNESS.replace("batch/adsorber/", "")}, packing: {packingById(which).label}.</Text>
        <OriginMark of={["engine", "page"]} run={liveRun(busy, `view:${which}`)} />
      </Group>
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "The glass adsorption column",
    question: GLASS_ADSORBER_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {packingById(which).label}: breakthrough at {model.run ? f(model.run.readout.tBreakthrough_s, 0) : "—"} s,
          pressure drop {model.run ? f(model.run.readout.pressureDrop_Pa, 1) : "—"} Pa over 0.50 m.
        </Text>
        <OriginMark of={["engine"]} run={liveRun(busy, `open:${which}`)} />
      </Group>
    ),
    steps: GLASS_ADSORBER_STEPS,
    quiz: [],
    limits: GLASS_ADSORBER_LIMITS,
    blocks: glassAdsorberBlocks(view, model.run ? <GlassBedReadings run={model.run} busy={busy} /> : null),
  };
  //  no wrapper: the lesson document is its own scroll container (lessonDocumentScroll.test.ts)
  return <LessonDocument tool="glass-adsorber" doc={doc} />;
}

export default GlassAdsorberTool;
