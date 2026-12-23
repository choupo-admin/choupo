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
  SolidLiquidSeparationTool -- the EduTool `solid-liquid-separation` (BACKLOG
  C1033, part 4): settling, thickening and centrifuging.

  A handbook chapter of seven sections and four problems.  The numbers are
  stored native runs of four solids cases (solidLiquidSeparationTable.json);
  one knob, the underflow concentration of thickener01, runs the engine in the
  browser and redraws the construction on the settling curve.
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
  BOWL, BOWL_CASE, CYCLONE, CYCLONE_CASE, DISC, DISC_CASE, FALL_SIZES, LAYERS, MEASURED, SPEEDS, TANK, THICK_CASE, UNDERFLOWS, UNDERFLOW_KNOB,
  areaRatio, cutAt, cycloneFlow, diameter, duration, fallReynolds, fallSpeed, g3, gravityArea, litres, m3h, pct, perHour, stokesLimit, thickView,
  small, underflowOverrides, whole,
} from "./solidLiquidSeparationFacts.js";
import {
  BowlFigure, DiscStackFigure, ForcesFigure, HydrocycloneFigure, MachinesFigure, SettlingTestFigure, ThickenerFigure,
} from "./solidLiquidSeparationFigures.js";
import { SEPARATION_LIMITS, SEPARATION_OPENING, SEPARATION_PROBLEMS, SEPARATION_STEPS } from "./solidLiquidSeparationLesson.js";
import { SEPARATION_QUIZ } from "./solidLiquidSeparationQuiz.js";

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

function FallCard(): JSX.Element {
  const sizes = [...FALL_SIZES, stokesLimit()];
  return (
    <Card id="fall" title="Example 1. Calcite sinking in water"
      marks={<>{engine(DISC_CASE, "velocity and Reynolds number at the cut size of the run, for the same solid and liquid")}{page("scaled with the square and the cube of the size, and from the acceleration of the run to that of gravity")}</>}>
      <ForcesFigure />
      <Grid id="fall" head={["diameter, µm", "settling velocity, m/h", "time to sink one meter", "Reynolds number"]}
        rows={sizes.map((d) => [g3(d), g3(perHour(fallSpeed(d))), duration(1 / fallSpeed(d)), small(fallReynolds(d))])} />
    </Card>
  );
}

const KNOB: PanelKnob = {
  id: UNDERFLOW_KNOB.id, label: "Concentration of the underflow", min: UNDERFLOW_KNOB.min, max: UNDERFLOW_KNOB.max, step: UNDERFLOW_KNOB.step, unit: "kg/m³",
  why: "Kilograms of solids per cubic meter of the slurry that leaves at the bottom. A higher value removes more water and needs a longer time.",
};
function TestCard({ result, busy, err, value, onValue }: { result: RunResult | null; busy: boolean; err: string | null; value: number; onValue: (v: number) => void }): JSX.Element {
  const view = result ? thickView(result) : value === UNDERFLOW_KNOB.def ? thickView(null) : null;
  const run: EngineRun = result ? { mode: "live", case: THICK_CASE, busy, runKey: String(value) } : recorded(THICK_CASE);
  return (
    <Card id="test" title="Example 2. One settling test and the area it asks for"
      marks={<><OriginMark of="engine" run={run} note="slopes, concentrations, times and areas; moving the knob runs the case again" />{page("diameter of a round tank of that area; m/s as m/h")}</>}>
      <Group align="end" gap="md"><Box style={{ flex: "0 1 420px" }}><KnobSlider knob={KNOB} value={value} onChange={onValue} showWhy /></Box>
        {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}</Group>
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      {view && <SettlingTestFigure view={view} />}
      {view && <Grid id="areas" head={["method", "layer used, kg/m³", "area, m²", "diameter, m"]} rows={[
        ["Talmage and Fitch", g3(LAYERS[3]!.C), whole(view.areaTF), g3(diameter(view.areaTF))],
        ["Coe and Clevenger", g3(view.layerCC), whole(view.areaCC), g3(diameter(view.areaCC))],
      ]} />}
      {view && <Grid id="layers" head={["time, h", "height, m", "settling velocity, m/h", "concentration, kg/m³", "area of this layer, m²"]}
        rows={LAYERS.map((l, i) => [g3(l.t / 3600), g3(l.H), g3(perHour(l.v)), g3(l.C), l.C < view.Cu ? whole(view.areas[i]) : "beyond the target"])} />}
    </Card>
  );
}
function ThickenerCard(): JSX.Element {
  return (
    <Card id="thickener" title="Example 3. The thickener and the price of a thicker underflow"
      marks={<>{engine(THICK_CASE, "the flows, and the case run at seven underflow concentrations")}{page("diameter from the area; ratio of the two areas")}</>}>
      <ThickenerFigure />
      <Grid id="underflow" head={["underflow, kg/m³", "Talmage and Fitch, m²", "Coe and Clevenger, m²", "ratio", "layer that sets the second, kg/m³"]}
        rows={UNDERFLOWS.map((r) => [g3(r.underflowConcentration_kg_m3), whole(r.areaTalmageFitch_m2), whole(r.areaCoeClevenger_m2), g3(areaRatio(r)), g3(r.coeClevenger_C_kg_m3)])} />
    </Card>
  );
}
function BowlCard(): JSX.Element {
  const k = BOWL.kpis, n = BOWL.geometry.speed;
  const rows = [SPEEDS[0]!, { speed_rpm: n, ...k }, SPEEDS[1]!];
  return (
    <Card id="bowl" title="Example 4. A tubular bowl at three speeds"
      marks={<>{engine(BOWL_CASE, "the case as printed in its source, and at half and twice the speed")}{page("the path of each particle in the figure, from the law of the section and the radii of the case")}</>}>
      <BowlFigure />
      <Grid id="bowl" head={["speed, rpm", "times gravity at the wall", "cut size, µm", "solids collected, %"]}
        rows={rows.map((r) => [g3(r.speed_rpm), g3(r.gForce_wall), g3(r.cutSize_d50_um), pct(r.solidsTo_sediment)])} />
    </Card>
  );
}
function SigmaCard(): JSX.Element {
  const a = BOWL.kpis, b = DISC.kpis;
  return (
    <Card id="sigma" title="Example 5. Two machines and their Sigma"
      marks={<>{engine(DISC_CASE, "the second column")}{engine(BOWL_CASE, "the first column")}{page("m³/s as m³/h, m³ as L")}</>}>
      <DiscStackFigure />
      <Grid id="sigma" head={["result", "tubular bowl", "disc stack"]} rows={[
        ["times gravity at the outer radius", g3(a.gForce_wall), g3(b.gForce_wall)],
        ["Sigma, m²", whole(a.sigma_m2), whole(b.sigma_m2)],
        ["flow", `${g3(litres(m3h(a.feed_m3_s)))} L/h`, `${g3(m3h(b.feed_m3_s))} m³/h`],
        ["viscosity of the liquid, mPa·s", g3(a.mu_liquid_Pa_s * 1000), g3(b.mu_liquid_Pa_s * 1000)],
        ["cut size, µm", g3(a.cutSize_d50_um), g3(b.cutSize_d50_um)],
      ]} />
    </Card>
  );
}
function CycloneCard(): JSX.Element {
  const k = CYCLONE.kpis;
  return (
    <Card id="cyclone" title="Example 6. A measured hydrocyclone"
      marks={<>{engine(CYCLONE_CASE, "the curves, the split and the cut sizes")}<OriginMark of="reference" note="the printed test: Wills and Napier-Munn (2006), Table 9.1" />{page("kg/s as t/h; the middle of a class on the logarithmic axis")}</>}>
      <HydrocycloneFigure />
      <Grid id="cyclone" head={["result", "run", "printed test"]} rows={[
        ["solids to the underflow, %", pct(k.solidsTo_underflow), pct(CYCLONE.printedSolidsToUnderflow)],
        ["finest class to the underflow, %", pct(CYCLONE.columns.partition_actual[0]), pct(MEASURED[0]!.y)],
      ]} />
    </Card>
  );
}
function MachinesCard(): JSX.Element {
  const q = DISC.kpis.feed_m3_s;
  return (
    <Card id="machines" title="Example 7. One slurry, several machines"
      marks={<>{engine(DISC_CASE, "the slurry of this case at three flows, in its disc stack and in the tubular bowl of Example 4")}{page("the gravity tank by the same law; the area in which half of the particles of a size settle")}</>}>
      <MachinesFigure />
      <Grid id="gravity" head={["calcite particle, µm", `area of a gravity tank at ${g3(m3h(q))} m³/h, m²`, "time to sink one meter"]}
        rows={FALL_SIZES.map((d) => [g3(d), g3(gravityArea(d)), duration(1 / fallSpeed(d))])} />
      <Text size="sm">At {g3(m3h(q))} m³/h the disc stack cuts at {g3(DISC.kpis.cutSize_d50_um)} µm and a tank of {TANK} m² at {g3(cutAt(TANK, q))} µm. The hydrocyclone of the test treats {g3(cycloneFlow())} m³/h.</Text>
    </Card>
  );
}

function Problems(): JSX.Element {
  return (
    <Stack gap="sm" data-problems="">
      {engine(THICK_CASE, "the data of the four problems are results of the four cases of the chapter")}
      {page("Stokes' law, sums, ratios and square roots on those results")}
      {SEPARATION_PROBLEMS.map((p) => (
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

export type SeparationParts = Record<"fall" | "test" | "thickener" | "bowl" | "sigma" | "cyclone" | "machines" | "problems", React.ReactNode>;
export function separationBlocks(parts: SeparationParts): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SEPARATION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("particle", 1, bench(parts.fall)), section("hindered", 2, bench(parts.test)), section("area", 3, bench(parts.thickener)),
    section("bowl", 4, bench(parts.bowl)), section("sigma", 5, bench(parts.sigma)), section("cyclone", 6, bench(parts.cyclone)),
    section("machines", 7, bench(parts.machines)),
    { id: "problems", title: "Worked problems", pieces: [bench(parts.problems)] },
  ];
}

export function SolidLiquidSeparationTool({ run: given }: { run?: RunResult | null } = {}): JSX.Element {
  const [underflow, setUnderflow] = useState<number>(UNDERFLOW_KNOB.def);
  const live = useMethodRun(given === undefined ? THICK_CASE : null, underflowOverrides(underflow), String(underflow), "choupoSolve");
  const k = DISC.kpis;
  const doc: LessonDoc = {
    form: "handbook",
    title: "Settling, thickening and centrifuging",
    question: SEPARATION_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">A calcite particle of 1 µm takes {duration(1 / fallSpeed(1))} to sink one meter in water. A disc stack collects half of the particles of {g3(k.cutSize_d50_um)} µm from {g3(m3h(k.feed_m3_s))} m³/h, the work of a gravity tank of {whole(k.sigma_m2)} m².</Text>
        {engine(DISC_CASE, "cut size, flow and Sigma")}{page("the settling velocity scaled with the square of the size")}
      </Group>
    ),
    steps: SEPARATION_STEPS, quiz: SEPARATION_QUIZ, limits: SEPARATION_LIMITS,
    blocks: separationBlocks({
      fall: <FallCard />,
      test: <TestCard result={given ?? live.result} busy={live.busy} err={live.err} value={underflow} onValue={setUnderflow} />,
      thickener: <ThickenerCard />, bowl: <BowlCard />, sigma: <SigmaCard />, cyclone: <CycloneCard />, machines: <MachinesCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="solid-liquid-separation" doc={doc} />;
}

export default SolidLiquidSeparationTool;
