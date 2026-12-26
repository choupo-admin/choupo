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
  BACKLOG C705 slices A2 to A5), in the handbook form (lessonDocument.tsx).
  The page runs batch/adsorber/batch31_glass_bed_packings LIVE with the chosen
  packing written as dictionary overrides (case/glassBed.ts), draws the bed in
  3D (glassBed3d/GlassBed3D) and prints the engine's readings with their
  origin.  Slice A3: the time cursor (play at a declared rate, reduced motion a
  still), the comparison of two beds on ONE clock (two engine runs, a table
  with the ratio column, both curves on one chart), the question asked before
  the run, and open problems with the worked solution apart.  Slice A4: the
  augmented and schematic modes, from the engine's profile at each instant
  (C706), and the section that reads the zone inside the bed.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Button, Group, Loader, Radio, Select, Slider, Stack, Table, Text, Title } from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";

import { useMethodRun, useMethodRunSweep } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  CASE_FEED, GLASS_BED_WITNESS, PACKINGS, compareBeds, fmtMillimetres, fmtPa, fmtPercent, fmtSeconds, packingById,
  packingOverrides, predictionAnswer, readGlassBed, runEnd_s,
  type FeedKnobs, type GlassBedRun, type PackingId,
} from "../../case/glassBed.js";
import { GLASS_FEED_KNOBS, feedFromKnobs } from "./glassBedKnobs.js";
import { feedFlow_Lmin } from "./glassBed3d/sceneParams.js";
import GlassBed3D, { PairBed3D } from "./glassBed3d/GlassBed3D.js";
import { CompareChart, TimeBar, useClock } from "./glassBedTime.js";
import { glassProblemSolutions, zoneProblemSolution } from "./glassBedProblems.js";
import { ZONE_CASE, ZoneReadingTable, ZoneTravelFigure } from "./glassZoneFigures.js";
import { BedLengthFigure, BedLifeFigure, GLASS_ROWS_CASE } from "./glassAdsorberFigures.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { createLabSound } from "../glassLab/labSound.js";
import type { GripSpec } from "../glassLab/grips.js";
import { BLIP_PITCH, createBedSoundController, type BedSoundController, type BlipTarget } from "./glassBedSound.js";
import type { EngineRun } from "./originKinds.js";
import {
  GLASS_ADSORBER_LIMITS, GLASS_ADSORBER_OPENING, GLASS_ADSORBER_PROBLEMS, GLASS_ADSORBER_STEPS,
} from "./glassAdsorberLesson.js";

export const GLASS_ADSORBER_THEORY_LABEL = "sec:packing-of-a-fixed-bed";

const f = (v: number, d: number): string => (Number.isFinite(v) ? v.toFixed(d) : "—");
const CARD: React.CSSProperties = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 };

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: GLASS_BED_WITNESS, busy, runKey: key };
}

/** The origin of the two drawn figures: one stored run per packing, at the feed of the case. */
const rowsMark = (arithmetic: string): JSX.Element => (
  <OriginMark of={["engine", "page", "assumption"]} run={{ mode: "recorded", case: GLASS_ROWS_CASE, commit: "stored results" }}
    arithmetic={arithmetic} assumed="the packings, as the case declares them (assumed sample data)" />
);

/** The origin of the recorded zone: two stored runs, at the feed of the case. */
const zoneMark = (arithmetic: string): JSX.Element => (
  <OriginMark of={["engine", "page", "assumption"]} run={{ mode: "recorded", case: ZONE_CASE, commit: "stored results" }}
    arithmetic={arithmetic} assumed="the packings, as the case declares them (assumed sample data)" />
);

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
        {row("Breakthrough time (5 % of the feed)", fmtSeconds(r.tBreakthrough_s))}
        {row("Stoichiometric time", fmtSeconds(r.tStoichiometric_s))}
        {row("Pressure drop, first cell center to outlet", fmtPa(r.pressureDrop_Pa))}
        {row("Pressure at the inlet cell", `${f(r.pInletCell_Pa / 1000, 3)} kPa`)}
        {row("Pressure at the outlet", `${f(r.pOut_Pa / 1000, 3)} kPa`)}
      </Table.Tbody></Table>
      <Group gap={8}><Text size="sm" fw={600}>From the page, on those two times</Text>
        <OriginMark of={["page"]} arithmetic="t_5 / t_st, L (1 - t_5 / t_st), and u x area for the feed" /></Group>
      <Table withTableBorder={false} verticalSpacing={2} fz="sm"><Table.Tbody>
        {row("Capacity used at breakthrough", fmtPercent(r.capacityUsed))}
        {row("Feed velocity, as posed (the case's 0.05 m/s unless the knob moved it)", `${f(run.feed.u_m_s, 2)} m/s`)}
        {row("CO2 in the feed, as posed (the case's 0.15 unless the knob moved it)", f(run.feed.yCO2, 2))}
        {row("Feed flow, u x area", `${f(feedFlow_Lmin(run.feed.u_m_s), 2)} L/min`)}
        {row("Length of unused bed", fmtMillimetres(r.lub_m))}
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

export function glassAdsorberBlocks(view: React.ReactNode, readings: React.ReactNode,
  compare?: React.ReactNode, problems?: React.ReactNode): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: GLASS_ADSORBER_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const out = [
    section("shows", 1, bench(view)),
    section("instruments", 2, bench(readings)),
    section("unused-bed", 3, bench(<BedLifeFigure mark={rowsMark("t_5 / t_st, and L (1 - t_5 / t_st)")} />)),
    section("engine-or-drawn", 4),
    section("time", 5),
    section("zone", 6, bench(<ZoneTravelFigure mark={zoneMark("the crossings of c/c_in at 0.95 and 0.05 between two cell centers, and L t / t_st")} />),
      bench(<ZoneReadingTable mark={zoneMark("differences of two positions, over the time between them; L / t_st")} />)),
    section("two-beds", 7, ...(compare ? [bench(compare)] : []), bench(<BedLengthFigure mark={rowsMark("L (1 - t_5 / t_st), and differences of two rows")} />)),
  ];
  if (problems) out.push({ id: "problems", title: "Problems", pieces: [bench(problems)] });
  return out;
}

const labelOf = (id: PackingId): string => packingById(id).label;
const SECOND_PAIR: [PackingId, PackingId] = ["beads13X_2mm", "granulesCarbon_2mm"];

/** The comparison table: every cell from compareBeds (one home); the ratio column is the page's division. */
export function GlassBedCompareTable({ a, b, busy }: { a: GlassBedRun; b: GlassBedRun; busy: boolean }): JSX.Element {
  const rows = compareBeds(a, b);
  return (
    <Stack gap={4} data-testid="compare-table">
      <Group gap={8}>
        <Text size="sm" fw={600}>The two beds</Text>
        <OriginMark of={["engine"]} run={liveRun(busy, `cmp:${a.packing.id}:${b.packing.id}`)} />
        <OriginMark of={["page"]} arithmetic="t_5 / t_st, L (1 - t_5 / t_st), and the ratio of the second bed's number to the first's" />
      </Group>
      <Table withTableBorder={false} verticalSpacing={2} fz="sm"><Table.Thead><Table.Tr>
        <Table.Th>quantity</Table.Th><Table.Th>{a.packing.label}</Table.Th><Table.Th>{b.packing.label}</Table.Th><Table.Th>ratio B / A</Table.Th>
      </Table.Tr></Table.Thead><Table.Tbody>
        {rows.map((r) => (
          <Table.Tr key={r.id} data-row={r.id} data-origin={r.origin}>
            <Table.Td>{r.quantity}</Table.Td><Table.Td>{r.shown.a}</Table.Td><Table.Td>{r.shown.b}</Table.Td>
            <Table.Td>{r.ratio.toFixed(3)}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody></Table>
    </Stack>
  );
}

type Guess = { first: "a" | "b" | "same" | null; pressure: "a" | "b" | "same" | null };

/** The prediction and the engine's answer, side by side. */
export function PredictionVerdict({ a, b, guess }: { a: GlassBedRun; b: GlassBedRun; guess: Guess }): JSX.Element {
  const ans = predictionAnswer(a, b);
  const name = (w: "a" | "b" | "same"): string => (w === "same" ? "the same" : w === "a" ? a.packing.label : b.packing.label);
  const verdict = (g: "a" | "b" | "same" | null, right: "a" | "b" | "same"): string =>
    g === null ? "not answered" : g === right ? "the prediction held" : "the prediction did not hold";
  return (
    <Stack gap={2} data-testid="prediction-verdict">
      <Group gap={8}>
        <Text size="sm" fw={600}>The prediction against the engine</Text>
        <OriginMark of={["engine", "page"]} arithmetic="the two breakthrough times and the two pressure drops, compared" />
      </Group>
      <Text size="sm">Breaks through first: {name(ans.firstToBreak)} ({verdict(guess.first, ans.firstToBreak)}).</Text>
      <Text size="sm">Costs more pressure: {name(ans.morePressure)} ({verdict(guess.pressure, ans.morePressure)}).</Text>
    </Stack>
  );
}

/** The comparison of two packings: question, run, one scene with one clock, the table and the chart. */
export function GlassBedCompare({ clock, reduced, injected, onEnd, onRuns, feed = CASE_FEED }: {
  clock: ReturnType<typeof useClock>; reduced: boolean;
  /** the feed of both beds (the knobs of the first view); the case's own when omitted */
  feed?: FeedKnobs;
  injected?: readonly (RunResult | null)[]; onEnd: (end: number) => void;
  /** the two runs (or null), for the page's sound */
  onRuns?: (runs: [GlassBedRun, GlassBedRun] | null) => void;
}): JSX.Element {
  const [ids, setIds] = useState<[PackingId, PackingId]>(["beads13X_4mm", "beads13X_1mm"]);
  const [ran, setRan] = useState(injected !== undefined);
  const [guess, setGuess] = useState<Guess>({ first: null, pressure: null });
  const sets = useMemo(() => ids.map((i) => packingOverrides(i, feed)), [ids, feed]);
  const sweep = useMethodRunSweep(ran && injected === undefined ? GLASS_BED_WITNESS : null, sets, `${ids.join("|")}|${feed.u_m_s}|${feed.yCO2}`, "choupoBatch");
  const results = injected ?? sweep.results;
  const busy = injected === undefined && sweep.busy;
  const runs = useMemo<[GlassBedRun, GlassBedRun] | null>(() => {
    try {
      if (!results[0] || !results[1]) return null;
      return [readGlassBed(results[0], ids[0], undefined, feed), readGlassBed(results[1], ids[1], undefined, feed)];
    } catch { return null; }
  }, [results, ids, feed]);
  const err = sweep.errs.find((e) => e) ?? null;
  const end = runs ? Math.max(runEnd_s(runs[0]), runEnd_s(runs[1])) : 0;
  useEffect(() => { onEnd(end); }, [end, onEnd]);
  useEffect(() => { onRuns?.(runs); }, [runs, onRuns]);
  const options = PACKINGS.map((p) => ({ value: p.id, label: p.label }));
  const choose = (i: 0 | 1, v: string | null) => {
    if (!v) return;
    const next: [PackingId, PackingId] = [ids[0], ids[1]]; next[i] = v as PackingId; setIds(next);
  };
  return (
    <Stack gap="sm" data-testid="compare">
      <Group gap="sm" align="flex-end" wrap="wrap">
        <Select size="xs" label="Bed A" value={ids[0]} data={options} allowDeselect={false} onChange={(v) => choose(0, v)} />
        <Select size="xs" label="Bed B" value={ids[1]} data={options} allowDeselect={false} onChange={(v) => choose(1, v)} />
        <Button size="xs" variant="default" onClick={() => setIds(["beads13X_4mm", "beads13X_1mm"])}>The particle alone: 4 mm against 1 mm</Button>
        <Button size="xs" variant="default" onClick={() => setIds(SECOND_PAIR)}>The material alone: 13X against carbon</Button>
      </Group>
      <Box p="xs" style={CARD} data-testid="predict-first">
        <Text size="sm" fw={600}>Predict first: which bed breaks through first, and which costs more pressure?</Text>
        <Group gap="xl" mt={4} align="flex-start" wrap="wrap">
          <Radio.Group label="Breaks through first" value={guess.first ?? ""} onChange={(v) => setGuess({ ...guess, first: v as "a" | "b" | "same" })}>
            <Stack gap={2} mt={4}>
              <Radio size="xs" value="a" label={labelOf(ids[0])} />
              <Radio size="xs" value="b" label={labelOf(ids[1])} />
              <Radio size="xs" value="same" label="at the same time" />
            </Stack>
          </Radio.Group>
          <Radio.Group label="Costs more pressure" value={guess.pressure ?? ""} onChange={(v) => setGuess({ ...guess, pressure: v as "a" | "b" | "same" })}>
            <Stack gap={2} mt={4}>
              <Radio size="xs" value="a" label={labelOf(ids[0])} />
              <Radio size="xs" value="b" label={labelOf(ids[1])} />
              <Radio size="xs" value="same" label="the same" />
            </Stack>
          </Radio.Group>
        </Group>
        <Group mt="xs" gap="sm">
          <Button size="xs" onClick={() => setRan(true)} disabled={ran && injected === undefined && busy}>
            {ran ? "Run both beds again" : "Run both beds"}
          </Button>
          {busy && <Group gap="xs"><Loader size="xs" /><Text size="xs">The engine is integrating the beds.</Text></Group>}
        </Group>
      </Box>
      {err && <Text size="sm" c="red">The comparison did not run: {err}</Text>}
      {runs && (
        <>
          <PairBed3D a={runs[0]} b={runs[1]} cursor_s={clock.cursor} height={520} />
          <TimeBar clock={clock} end={end} reducedMotion={reduced} />
          <PredictionVerdict a={runs[0]} b={runs[1]} guess={guess} />
          <GlassBedCompareTable a={runs[0]} b={runs[1]} busy={busy} />
          <CompareChart a={runs[0]} b={runs[1]} labelA={`A: ${runs[0].packing.label}`} labelB={`B: ${runs[1].packing.label}`} cursor={clock.cursor} />
          <Group gap={8}>
            <Text size="xs" c="dimmed">Two engine runs of {GLASS_BED_WITNESS.replace("batch/adsorber/", "")}, one clock.</Text>
            <OriginMark of={["engine", "page"]} run={liveRun(busy, `pair:${ids.join("|")}`)} />
          </Group>
        </>
      )}
    </Stack>
  );
}

/** The open problems, the worked solution apart: three from the runs of 4 mm, 1 mm and the powder, the fourth from the recorded zone. */
export function GlassProblems({ injected }: { injected?: readonly RunResult[] }): JSX.Element {
  const [open, setOpen] = useState(injected !== undefined);
  const ids: PackingId[] = ["beads13X_4mm", "beads13X_1mm", "powder13X"];
  const sets = useMemo(() => ids.map((i) => packingOverrides(i)), []);   // eslint-disable-line react-hooks/exhaustive-deps
  const sweep = useMethodRunSweep(open && injected === undefined ? GLASS_BED_WITNESS : null, sets, "problems", "choupoBatch");
  const results = injected ?? sweep.results;
  const sol = useMemo(() => {
    try {
      if (results.length < 3 || results.some((r) => !r)) return null;
      return glassProblemSolutions({
        b4: readGlassBed(results[0]!, ids[0]!), b1: readGlassBed(results[1]!, ids[1]!), powder: readGlassBed(results[2]!, ids[2]!),
      });
    } catch { return null; }
  }, [results]);   // eslint-disable-line react-hooks/exhaustive-deps
  const zone = useMemo(zoneProblemSolution, []);
  const solutionOf = (n: number) => (n === 4 ? zone : sol?.[n] ?? null);
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the packings of the problems, as the case declares them (assumed sample data)"
        arithmetic="divisions and products of the engine's times and pressures, evaluated on each statement"
        note="the solutions are the page's arithmetic on the engine's runs of the three packings; Problem 4 reads two recorded runs" />
      {GLASS_ADSORBER_PROBLEMS.map((p) => { const s = solutionOf(p.n); return (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }} onClick={() => { if (p.n !== 4) setOpen(true); }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {s
                ? <>
                    {s.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
                    <Text size="sm" c="dimmed">Frequent error. {s.error}</Text>
                  </>
                : <Text size="sm" c="dimmed">{open
                    ? "The engine is integrating the three beds of the problems."
                    : "Opening this runs the three beds in the engine; the solution is written from their numbers."}</Text>}
            </Stack>
          </details>
        </Box>); })}
    </Stack>
  );
}

/** The sound of the page: one button (off until clicked, state visible), the hiss at u / u_max, one blip per
 *  bed when the cursor passes its engine breakthrough time.  Timbre ILLUSTRATIVE.  Reduced motion keeps the
 *  sound but no Play exists, so no blip sounds then. */
function useBedSound(cursor: number, targets: BlipTarget[], reduced: boolean, u_m_s: number) {
  const ctl = useRef<BedSoundController | null>(null);
  const [on, setOn] = useState(false);
  const get = (): BedSoundController => (ctl.current ??= createBedSoundController(createLabSound()));
  useEffect(() => () => { ctl.current?.dispose(); ctl.current = null; }, []);
  const key = targets.map((t) => `${t.id}:${t.t5_s}`).join("|");
  useEffect(() => { ctl.current?.reset(); }, [key]);
  useEffect(() => { get().move(cursor, targets, !reduced); }, [cursor]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { ctl.current?.setVelocity(u_m_s); }, [u_m_s]);
  const toggle = () => { void get().toggle(u_m_s).then(setOn); };
  return { on, toggle };
}

/** The two feed knobs in the scene: the flow beside its rotameter, the CO2 to the left of the column. */
const FEED_PLACES: Record<string, Pick<GripSpec, "part" | "labelAt" | "label">> = {
  u: { label: "velocity", part: { kind: "slide", from: [0.46, 0.52, 0.02], to: [0.46, 0.8, 0.02] }, labelAt: "above" },
  yCO2: { label: "CO2 in the feed", part: { kind: "slide", from: [-0.16, 0.66, 0.02], to: [-0.16, 0.88, 0.02] }, labelAt: "left" },
};
const FEED_GRIPS: readonly GripSpec[] = GLASS_FEED_KNOBS.map((k) => ({ id: k.id, unit: k.unit === "1" ? "" : k.unit, min: k.min, max: k.max, step: k.step, ...FEED_PLACES[k.id]! }));

export function GlassAdsorberTool({ result, initial = "beads13X_4mm", pair, problemRuns }: {
  result?: RunResult | null; initial?: PackingId;
  /** injected runs of the comparison (a test or a recorded picture); omitted = the live engine */
  pair?: readonly (RunResult | null)[];
  problemRuns?: readonly RunResult[];
} = {}): JSX.Element {
  const [which, setWhich] = useState<PackingId>(initial);
  const [knobs, setKnobs] = useState<{ [id: string]: number }>({});
  const feed = useMemo(() => feedFromKnobs(knobs), [knobs]);
  const overrides = useMemo(() => packingOverrides(which, feed), [which, feed]);
  const run = useMethodRun(result === undefined ? GLASS_BED_WITNESS : null, overrides,
    `${which}|${feed.u_m_s}|${feed.yCO2}`, "choupoBatch");
  const res = result === undefined ? run.result : result;
  const busy = result === undefined && run.busy;
  const model = useMemo<{ run: GlassBedRun | null; err: string | null }>(() => {
    if (!res) return { run: null, err: null };
    try { return { run: readGlassBed(res, which, undefined, feed), err: null }; }
    catch (e) { return { run: null, err: e instanceof Error ? e.message : String(e) }; }
  }, [res, which, feed]);
  const reduced = useReducedMotion();
  const [pairEnd, setPairEnd] = useState(0);
  const end = Math.max(model.run ? runEnd_s(model.run) : 0, pairEnd);
  const clock = useClock(end, !!reduced);
  const [pairRuns, setPairRuns] = useState<[GlassBedRun, GlassBedRun] | null>(null);
  const blipTargets = useMemo<BlipTarget[]>(() => pairRuns
    ? [{ id: "A", t5_s: pairRuns[0].readout.tBreakthrough_s, pitch: BLIP_PITCH.a },
       { id: "B", t5_s: pairRuns[1].readout.tBreakthrough_s, pitch: BLIP_PITCH.b }]
    : model.run ? [{ id: "A", t5_s: model.run.readout.tBreakthrough_s, pitch: BLIP_PITCH.a }] : [], [pairRuns, model.run]);
  const sound = useBedSound(clock.cursor, blipTargets, !!reduced, feed.u_m_s);

  const view = (
    <Stack gap="xs">
      <Select size="xs" label="Packing" value={which} allowDeselect={false}
        data={PACKINGS.map((p) => ({ value: p.id, label: p.label }))}
        onChange={(v) => { if (v) setWhich(v as PackingId); }} />
      <Group gap="md" align="flex-start" wrap="wrap" data-testid="feed-knobs">
        {GLASS_FEED_KNOBS.map((k) => {
          const v = feed[k.field];
          return (
            <Box key={k.id} style={{ minWidth: 220, flex: 1 }} data-knob={k.id}>
              <Text size="xs">{k.label}: <b>{v.toFixed(2)}</b> {k.unit === "1" ? "" : k.unit}</Text>
              <Slider size="sm" min={k.min} max={k.max} step={k.step} value={v}
                label={null} aria-label={k.label}
                onChange={(x) => setKnobs((s) => ({ ...s, [k.id]: x }))} />
            </Box>
          );
        })}
        <Button size="compact-xs" variant="default" onClick={() => setKnobs({})}
          disabled={feed.u_m_s === CASE_FEED.u_m_s && feed.yCO2 === CASE_FEED.yCO2}>The case&apos;s own feed</Button>
      </Group>
      <Text size="xs" c="dimmed">
        Each knob is one number of the case&apos;s dictionary, rewritten before the engine runs (u in flowsheetDict; the CO2
        fraction and the N2 beside it).  The ranges are the ones on which the engine publishes every breakthrough time inside
        the case&apos;s 4260 s.
      </Text>
      {model.run
        ? <>
            <GlassBed3D run={model.run} height={560} cursor_s={clock.cursor}
              grips={{ specs: FEED_GRIPS, values: { u: feed.u_m_s, yCO2: feed.yCO2 }, onCommit: (id, x) => setKnobs((s) => ({ ...s, [id]: x })) }} />
            <TimeBar clock={clock} end={end} reducedMotion={!!reduced} />
            <Group gap="xs" data-testid="sound-bar">
              <Button size="compact-xs" variant={sound.on ? "filled" : "default"} onClick={sound.toggle} aria-pressed={sound.on}
                title="Synthesized sound: the loudness follows the case, the timbre is illustrative">{sound.on ? "Sound on" : "Sound off"}</Button>
              <Text size="xs" c="dimmed">Gas hiss at u / u_max; one blip at the engine's breakthrough time (illustrative timbre).</Text>
            </Group>
          </>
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
          {packingById(which).label}: breakthrough at {model.run ? fmtSeconds(model.run.readout.tBreakthrough_s) : "—"},
          pressure drop {model.run ? fmtPa(model.run.readout.pressureDrop_Pa) : "—"} from the first cell center to the outlet.
        </Text>
        <OriginMark of={["engine"]} run={liveRun(busy, `open:${which}`)} />
      </Group>
    ),
    steps: GLASS_ADSORBER_STEPS,
    quiz: [],
    limits: GLASS_ADSORBER_LIMITS,
    blocks: glassAdsorberBlocks(view, model.run ? <GlassBedReadings run={model.run} busy={busy} /> : null,
      <GlassBedCompare clock={clock} reduced={!!reduced} injected={pair} onEnd={setPairEnd} onRuns={setPairRuns} feed={feed} />,
      <GlassProblems injected={problemRuns} />),
  };
  //  no wrapper: the lesson document is its own scroll container (lessonDocumentScroll.test.ts)
  return <LessonDocument tool="glass-adsorber" doc={doc} />;
}

export default GlassAdsorberTool;
