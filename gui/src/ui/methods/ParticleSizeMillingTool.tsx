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
  ParticleSizeMillingTool -- the EduTool `particle-size-milling` (BACKLOG
  C1033, part 3): particle size, milling and screening.

  A handbook chapter of nine sections and four problems.  The numbers are
  stored native runs of the solids cases (particleSizeMillingTable.json); one
  knob, the specific energy of the two mills of mill02_bond_crosscheck, runs
  the engine in the browser and redraws the curves of the mill.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  BLOCKS, CIRCUIT, CIRCUIT_CASE, CUT, DECLARED, DECLARED_SCREEN_CASE, ENERGY_CASE, ENERGY_KNOB, MILL_CASE, OPEN, PAN, POWDERS, PSD_CASE, SCREEN,
  SCREEN_CASE, SWEEP, blockSizes, circuitPower, circulatingLoad, energyOverrides, g3, g4, millView, passingAt, pct, perTonne, powerRatio, tph,
  type StreamRow,
} from "./particleSizeMillingFacts.js";
import { BreakageFigure, CircuitFigure, DistributionFigure, MillFigure, PartitionFigure } from "./particleSizeMillingFigures.js";
import { MILLING_LIMITS, MILLING_OPENING, MILLING_PROBLEMS, MILLING_QUIZ, MILLING_STEPS } from "./particleSizeMillingLesson.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "stored results" });
const engine = (c: string, note: string): JSX.Element => <OriginMark of="engine" run={recorded(c)} note={note} />;
const page = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return <Box p="xs" style={CARD} data-card={id}><Title order={5}>{title}</Title>{marks}<Stack gap="xs" mt={4}>{children}</Stack></Box>;
}
function Grid({ id, head, rows }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]}>{r.map((c, i) => <Table.Td key={i} style={i ? { textAlign: "right" } : undefined}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

function BlocksCard(): JSX.Element {
  return (
    <Card id="blocks" title="Example 1. Three blocks with the same sieve size" marks={page("volume and area of a rectangular block, and the spheres that share them")}>
      <Grid id="blocks" head={["particle", "on a sieve, mm", "by its volume, mm", "by its surface per volume, mm"]}
        rows={BLOCKS.map((b) => { const s = blockSizes(b.a, b.c); return [b.name, g3(s.sieve), g3(s.volume), g3(s.surfaceVolume)]; })} />
    </Card>
  );
}
function PowdersCard(): JSX.Element {
  const row = (name: string, s: StreamRow): string[] => [name, g3(tph(s.kg_s)), g3(s.d10_um), g3(s.d50_um), g3(s.d80_um), g3(s.d32_um), g3(s.Sv_m2_m3 / 1000)];
  return (
    <Card id="powders" title="Example 3. Two powders and their blend" marks={<>{engine(PSD_CASE, "sizes and surface of the three streams")}{page("kg/s times 3.6; the surface shown in thousands")}</>}>
      <Grid id="powders" head={["stream", "flow, t/h", "d10, µm", "d50, µm", "d80, µm", "d32, µm", "surface, thousand m²/m³"]}
        rows={[row("powder A", POWDERS.powderA), row("powder B", POWDERS.powderB), row("blend", POWDERS.blend)]} />
    </Card>
  );
}

const KNOB: PanelKnob = {
  id: ENERGY_KNOB.id, label: "Specific energy of both mills", min: ENERGY_KNOB.min, max: ENERGY_KNOB.max, step: ENERGY_KNOB.step, unit: "kWh/t",
  why: "Shaft work per tonne of feed. The extent of every class is proportional to it.",
};
function MillCard({ result, busy, err, energy, onEnergy }: { result: RunResult | null; busy: boolean; err: string | null; energy: number; onEnergy: (v: number) => void }): JSX.Element {
  const atStored = energy === ENERGY_KNOB.def;
  const view = result ? millView(result) : atStored ? millView(null) : null;
  const run: EngineRun = result ? { mode: "live", case: ENERGY_CASE, busy, runKey: String(energy) } : recorded(ENERGY_CASE);
  const q = (k: string, f = g3): string[] => [f(view?.plug.k[k]), f(view?.mixed.k[k])];
  return (
    <Card id="mill" title="Example 5. One feed, two mills, any energy"
      marks={<OriginMark of="engine" run={run} note="cumulative curves and results of the two mills; moving the knob runs the case again" />}>
      <Group align="end" gap="md"><Box style={{ flex: "0 1 420px" }}><KnobSlider knob={KNOB} value={energy} onChange={onEnergy} showWhy /></Box>
        {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}</Group>
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      {view && <MillFigure view={view} />}
      {view && <Grid id="mill" head={["result", "same time for every particle", "perfectly mixed"]} rows={[
        ["feed class remaining", ...q("topClassRemaining")],
        ["d50 of the product, µm", ...q("product_d50_um", g4)],
        ["d80 of the product, µm", ...q("product_d80_um", g4)],
        ["d80 of the feed over d80 of the product", ...q("reductionRatio80")],
        ["d32 of the product, µm", ...q("product_d32_um")],
        ["specific energy by Bond's law, kWh/t", ...q("bond_specificEnergy_kWh_t")],
        ["energy used over Bond's", ...q("bond_ratio")],
        ["temperature rise of the solid, K", ...q("dT_K")],
      ]} />}
    </Card>
  );
}
function EnergyCard(): JSX.Element {
  return (
    <Card id="energy" title="Example 6. The energy of the mill beside Bond's law" marks={engine(ENERGY_CASE, "the case run at five specific energies, mill with the same time for every particle")}>
      <Grid id="energy" head={["energy used, kWh/t", "feed class remaining", "d80 of the product, µm", "surface, m²/m³", "Bond's law, kWh/t", "used over Bond's"]}
        rows={SWEEP.map((r) => [g3(r.E_kWh_t), g3(r.plug.topClassRemaining), g4(r.plug.product_d80_um), g4(r.plug.product_Sv_m2_m3), g3(r.plug.bond_specificEnergy_kWh_t), g3(r.plug.bond_ratio)])} />
    </Card>
  );
}
function ScreenCard(): JSX.Element {
  const a = SCREEN.kpis, b = DECLARED.kpis;
  return (
    <Card id="screen" title="Example 7. Two screens"
      marks={<>{engine(DECLARED_SCREEN_CASE, "the curve of the figure and the second column")}{engine(SCREEN_CASE, "the third column")}{page("µm over 1000")}</>}>
      <PartitionFigure />
      <Grid id="screen" head={["result", "curve given (the figure)", "predicted from cloth and load"]} rows={[
        ["cut size, mm", g3(b.d50_um / 1000), g3(a.d50_um / 1000)],
        ["bypass, %", pct(b.bypass), pct(a.bypass)],
        ["oversize, fraction of the feed", g3(b.solidsTo_oversize), g3(a.solidsTo_oversize)],
        ["sharpness as imperfection (0 is a perfect cut)", g3(b.imperfection), g3(a.imperfection)],
      ]} />
      <Text size="xs" c="dimmed">The imperfection is half the distance between the sizes of 25 % and 75 % partition, divided by the cut size.</Text>
    </Card>
  );
}
function CircuitCard(): JSX.Element {
  const c = CIRCUIT.streams.product, d = OPEN.sameD80, p = OPEN.samePower;
  const row = (name: string, W: number, s: StreamRow): string[] =>
    [name, g4(W), g3(perTonne(W)), g3(s.d80_um), pct(passingAt(s, PAN)), pct(1 - passingAt(s, CUT)), g3(s.T_K)];
  return (
    <Card id="circuit" title="Example 8. The same fresh feed in closed and in open circuit"
      marks={<>{engine(CIRCUIT_CASE, "the circuit as designed, and copies of it with the classifier and the return taken out")}{page("power over fresh feed; sums of class fractions below a sieve; flows in t/h; the ratio of two powers")}</>}>
      <CircuitFigure />
      <Grid id="circuit" head={["arrangement", "power, kW", "kWh per tonne of fresh feed", "d80, µm", `finer than ${g3(PAN)} µm, %`, `coarser than ${g3(CUT)} µm, %`, "temperature, K"]}
        rows={[row("closed circuit", circuitPower(), c), row("one pass, same power", p.W_kW, p.product), row("one pass, same d80", d.W_kW, d.product)]} />
      <Text size="sm">Circulating load {g3(circulatingLoad())}. To reach the same d80 the single pass takes {g3(powerRatio())} times the power.</Text>
    </Card>
  );
}

function Problems(): JSX.Element {
  return (
    <Stack gap="sm" data-problems="">
      {engine(CIRCUIT_CASE, "the data of the four problems are results of the cases named in them")}
      {page("sums, ratios and logarithms on those results")}
      {MILLING_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {p.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Frequent error. {p.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

export type MillingParts = Record<"blocks" | "distribution" | "powders" | "breakage" | "mill" | "energy" | "screen" | "circuit" | "problems", React.ReactNode>;
export function millingBlocks(parts: MillingParts): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: MILLING_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("particle", 1, bench(parts.blocks)), section("distribution", 2, bench(parts.distribution)), section("sizes", 3, bench(parts.powders)),
    section("surface", 4), section("breakage", 5, bench(parts.breakage)), section("mill", 6, bench(parts.mill)), section("energy", 7, bench(parts.energy)),
    section("screen", 8, bench(parts.screen)), section("circuit", 9, bench(parts.circuit)),
    { id: "problems", title: "Worked problems", pieces: [bench(parts.problems)] },
  ];
}

export function ParticleSizeMillingTool({ run: given }: { run?: RunResult | null } = {}): JSX.Element {
  const [energy, setEnergy] = useState<number>(ENERGY_KNOB.def);
  const live = useMethodRun(given === undefined ? ENERGY_CASE : null, energyOverrides(energy), String(energy), "choupoSolve");
  const doc: LessonDoc = {
    form: "handbook",
    title: "Particle size, milling and screening",
    question: MILLING_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">Grinding limestone to a d80 of {g3(CIRCUIT.streams.product.d80_um)} µm takes {g3(perTonne(circuitPower()))} kWh per tonne in a closed circuit and {g3(perTonne(OPEN.sameD80.W_kW))} kWh per tonne in a single pass.</Text>
        {engine(CIRCUIT_CASE, "the power of both arrangements")}{page("power over the fresh feed")}
      </Group>
    ),
    steps: MILLING_STEPS, quiz: MILLING_QUIZ, limits: MILLING_LIMITS,
    blocks: millingBlocks({
      blocks: <BlocksCard />,
      distribution: <Card id="distribution" title="Example 2. One powder drawn twice" marks={<>{engine(PSD_CASE, "class fractions, d50 and d80 of the blend")}{page("the running sum of the class fractions")}</>}><DistributionFigure /></Card>,
      powders: <PowdersCard />,
      breakage: <Card id="breakage" title="Example 4. How fast each class breaks, and where its fragments go"
        marks={<>{engine(MILL_CASE, "rates from the extent of each class; shares from a run so short that almost nothing breaks twice")}{page("extent over time; mass gained by a class over the mass lost by the coarsest")}</>}><BreakageFigure /></Card>,
      mill: <MillCard result={given ?? live.result} busy={live.busy} err={live.err} energy={energy} onEnergy={setEnergy} />,
      energy: <EnergyCard />, screen: <ScreenCard />, circuit: <CircuitCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="particle-size-milling" doc={doc} />;
}

export default ParticleSizeMillingTool;
