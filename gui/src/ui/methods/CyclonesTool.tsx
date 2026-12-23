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
  CyclonesTool -- the EduTool `cyclones` (BACKLOG C1033, part 2): cyclones for
  removing dust from a gas.

  A handbook chapter of eight sections and four problems.  The numbers are
  stored native runs of the gas-solid cases (cycloneTable.json); one knob, the
  body diameter of cyclone01, runs the engine in the browser and moves the
  point on the graph of cut size against pressure drop.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  BODY_KNOB, COARSE_DUST, DESIGN, DUST, DUST_CASE, FILTER, FILTER_CASE, LOADS, LOAD_CASE, MODELS, MODEL_NAME, SHEET, TRAIN,
  battery, bodyCase, bodyView, driftReynolds, driftSpeed, escapeAtFixedEfficiency, flightTime, g2, g3, g4, grams, kPa, milligrams, pct, power,
  single, timesGravity, velocityHead, small,
} from "./cyclonesFacts.js";
import { DustFigure, FlightFigure, GradeFigure, LoadingFigure, SectionFigure, TradeFigure, TrainFigure } from "./cyclonesFigures.js";
import { CYCLONES_LIMITS, CYCLONES_OPENING, CYCLONES_PROBLEMS, CYCLONES_STEPS } from "./cyclonesLesson.js";
import { CYCLONES_QUIZ } from "./cyclonesQuiz.js";

const K = DUST.kpis;
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "stored results" });
const engine = (c: string, note: string): JSX.Element => <OriginMark of="engine" run={recorded(c)} note={note} />;
const page = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const sheet = (note: string): JSX.Element => <OriginMark of="reference" note={`EPA-452/F-03-005, Cyclones: ${note}`} />;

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

function SectionCard(): JSX.Element {
  const D = K.bodyDiameter, R = DESIGN;
  const rows: readonly (readonly [string, number])[] = [
    ["a, height of the inlet", R.inletHeight], ["b, width of the inlet", R.inletWidth], ["Dₑ, diameter of the exit tube", R.exitDiameter], ["S, depth of the exit tube", R.vortexLength],
    ["h, height of the cylinder", R.cylinderHeight], ["H, total height", R.totalHeight], ["B, diameter of the dust outlet", R.dustOutlet],
  ];
  return (
    <Card id="section" title="Example 1. The seven lengths of the standard design"
      marks={<>{engine(DUST_CASE, "the design that the case uses")}{page(`the fraction times the body diameter of ${g3(D)} m`)}</>}>
      <SectionFigure />
      <Grid id="lengths" head={["length", "fraction of the body diameter", "in the example, m"]} rows={rows.map(([n, r]) => [n, g3(r), g3(r * D)])} />
    </Card>
  );
}
function FlightCard(): JSX.Element {
  const sizes = [K.d50_micron / 2, K.d50_micron, 2 * K.d50_micron], half = (DESIGN.inletWidth * K.bodyDiameter) / 2, t = flightTime();
  return (
    <Card id="flight" title="Example 2. Three particles in the same turn"
      marks={<>{engine(DUST_CASE, "velocity, viscosity, densities and cut size")}{page("drift velocity by Stokes' law at the acceleration of the wall, times the time of the turns")}</>}>
      <FlightFigure />
      <Grid id="flight" head={["diameter, µm", "drift velocity, m/s", `distance in ${g3(t)} s, mm`, "Reynolds number"]}
        rows={sizes.map((d) => [g3(d), g3(driftSpeed(d)), g3(driftSpeed(d) * t * 1000), small(driftReynolds(d))])} />
      <Text size="sm">The way from the middle of the layer to the wall is {g3(half * 1000)} mm.</Text>
    </Card>
  );
}
function GradeCard(): JSX.Element {
  return (
    <Card id="grade" title="Example 3. One cyclone, five models"
      marks={<>{engine(DUST_CASE, "the case run with each model, with the seven lengths of the standard design written in")}{page("fractions as percentages")}</>}>
      <GradeFigure />
      <Grid id="models" head={["model", "cut size, µm", "captured at 1 µm, %", "captured at 10 µm, %", "dust of the example, %"]}
        rows={MODELS.map((m) => [MODEL_NAME[m.model]!, g3(m.d50_micron), pct(m.eta[10]), pct(m.eta[20]), pct(m.efficiency)])} />
    </Card>
  );
}
function DustCard(): JSX.Element {
  const c = DUST.columns;
  return (
    <Card id="dust" title="Example 4. Two dusts in the same cyclone"
      marks={<>{engine(DUST_CASE, "the case, and the case with a finer dust")}{page("the bar of each class divided by its grade efficiency; fractions as percentages")}</>}>
      <DustFigure />
      <Grid id="classes" head={["size, µm", "in the feed, %", "captured of the class, %", "in the dust that escapes, %"]}
        rows={c.diameter_micron.map((d, i) => [g3(d), pct(COARSE_DUST.feed[i]), pct(COARSE_DUST.eta[i]), pct(c.massFrac_cleanGas[i])])} />
    </Card>
  );
}
function LoadingCard(): JSX.Element {
  return (
    <Card id="loading" title="Example 5. More dust in the same gas"
      marks={<>{engine(LOAD_CASE, "the case at six flows of dust")}{page("kg/s as g/s; the straight line, at the efficiency of the lightest loading")}</>}>
      <LoadingFigure />
      <Grid id="loading" head={["loading, kg/kg", "dust that enters, g/s", "captured, %", "dust that escapes, g/s", "at a constant efficiency, g/s"]}
        rows={LOADS.map((r) => [g3(r.loading), g3(grams(r.solidsIn_mass)), pct(r.efficiency), g3(grams(r.solidsEscaped_mass)), g3(grams(escapeAtFixedEfficiency(r.loading)))])} />
    </Card>
  );
}
function PressureCard(): JSX.Element {
  const rows = [single(0.5), single(0.65), single(0.8)];
  return (
    <Card id="pressure" title="Example 6. Velocity, pressure drop and power"
      marks={<>{engine(DUST_CASE, "the case at three body diameters")}{page("velocity head from density and velocity; power as flow times pressure drop")}{sheet("usual pressure drops")}</>}>
      <Grid id="pressure" head={["body diameter, m", "inlet velocity, m/s", "velocity head, Pa", "pressure drop, kPa", "power given to the gas, kW"]}
        rows={rows.map((r) => [g3(r.bodyDiameter), g3(r.inletVelocity), g3(velocityHead(r.inletVelocity)), kPa(r.dP_cyclone), g3(power(r.Q_gas, r.dP_cyclone))])} />
      <Grid id="practice" head={["type of cyclone", "usual pressure drop, kPa"]} rows={[
        ["high throughput", SHEET.pressure.throughput.map((p) => g3(p / 1000)).join(" to ")], ["conventional", SHEET.pressure.conventional.map((p) => g3(p / 1000)).join(" to ")],
        ["high efficiency", SHEET.pressure.efficient.map((p) => g3(p / 1000)).join(" to ")]]} />
    </Card>
  );
}

const KNOB: PanelKnob = {
  id: BODY_KNOB.id, label: "Diameter of the body", min: BODY_KNOB.min, max: BODY_KNOB.max, step: BODY_KNOB.step, unit: "m",
  why: "One cyclone of the standard design takes all the gas. A smaller body raises the velocity and narrows the layer that a particle has to cross.",
};
function TradeCard({ result, busy, err, value, onValue }: { result: RunResult | null; busy: boolean; err: string | null; value: number; onValue: (v: number) => void }): JSX.Element {
  const fresh = result ? bodyView(result) : null, view = fresh ?? (value === BODY_KNOB.def ? bodyView(null) : null);
  const run: EngineRun = fresh ? { mode: "live", case: DUST_CASE, busy, runKey: String(value) } : recorded(DUST_CASE);
  const rows = [0.5, 0.65, 0.8].flatMap((D) => [1, 4, 16].map((n) => battery(D, n)));
  return (
    <Card id="trade" title="Example 7. A finer cut: a smaller body, or more cyclones"
      marks={<><OriginMark of="engine" run={run} note="cut size, efficiency, velocity and pressure drop; moving the control runs the case again" />
        {page("power as flow times pressure drop; the total flow divided among the cyclones")}{sheet("the shaded band")}</>}>
      <Group align="end" gap="md"><Box style={{ flex: "0 1 420px" }}><KnobSlider knob={KNOB} value={value} onChange={onValue} showWhy /></Box>
        {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}</Group>
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      {view && <TradeFigure view={view} />}
      {view && <Grid id="body" head={["result", `body of ${g3(view.D)} m`]} rows={[
        ["inlet velocity, m/s", g3(view.v)], ["times gravity at the wall", g3(timesGravity(view.v, view.D))], ["cut size, µm", g3(view.d50)], ["dust captured, %", pct(view.eta)],
        ["pressure drop, kPa", kPa(view.dP)], ["power given to the gas, kW", g3(power(view.Q, view.dP))]]} />}
      <Grid id="parallel" head={["cyclones", "body diameter of each, m", "inlet velocity, m/s", "cut size, µm", "dust captured, %", "pressure drop, kPa", "power of all, kW"]}
        rows={rows.map((r) => [`${r.number} for ${g3(r.single_m)} m`, g3(r.bodyDiameter), g3(r.inletVelocity), g3(r.d50_micron), pct(r.efficiency), kPa(r.dP_cyclone), g3(power(K.Q_gas, r.dP_cyclone))])} />
      <Text size="xs" c="dimmed">In the first column, the number of cyclones and the diameter of the single one with the same total inlet area.</Text>
    </Card>
  );
}
function TrainCard(): JSX.Element {
  const f = FILTER.kpis;
  return (
    <Card id="train" title="Example 8. Cyclone, filter, and the two in series"
      marks={<>{engine(DUST_CASE, "the cyclone")}{engine(FILTER_CASE, "the filter alone, and the filter fed with the dust that escapes from the cyclone")}{page("kg/s as g/s and mg/s; the overall efficiency of the two in series; sum of the pressure drops")}{sheet("efficiency ranges")}</>}>
      <TrainFigure />
      <Grid id="train" head={["machine", "dust that enters, g/s", "captured, %", "dust that escapes, mg/s", "pressure drop, kPa"]} rows={[
        ["cyclone", g3(grams(K.solidsIn_mass)), pct(K.efficiency), g3(milligrams(K.solidsEscaped_mass)), kPa(K.dP_cyclone)],
        ["bag filter", g3(grams(f.solidsIn_mass)), g4(f.efficiency * 100), g3(milligrams(f.solidsEscaped_mass)), kPa(f.dP_filter)],
        ["cyclone, then filter", g3(grams(K.solidsIn_mass)), g4((1 - TRAIN.solidsEscaped_mass / K.solidsIn_mass) * 100), g3(milligrams(TRAIN.solidsEscaped_mass)), kPa(K.dP_cyclone + TRAIN.dP_filter)],
      ]} />
      <Grid id="ranges" head={["type of cyclone", "all particles, %", "up to 10 µm, %", "up to 2.5 µm, %"]} rows={SHEET.ranges.map((r) => [r.kind, r.all, r.pm10, r.pm25])} />
    </Card>
  );
}

function Problems(): JSX.Element {
  return (
    <Stack gap="sm" data-problems="">
      {engine(DUST_CASE, "the data of the four problems are results of this case and of its copies")}
      {page("the relations of the chapter, sums and ratios on those results")}
      {CYCLONES_PROBLEMS.map((p) => (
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

export type CycloneParts = Record<"section" | "flight" | "grade" | "dust" | "loading" | "pressure" | "trade" | "train" | "problems", React.ReactNode>;
export function cycloneBlocks(parts: CycloneParts): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, node: React.ReactNode): LessonBlock =>
    ({ id, title: CYCLONES_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, bench(node)] });
  return [
    section("flow", 1, parts.section), section("cut", 2, parts.flight), section("grade", 3, parts.grade), section("dust", 4, parts.dust),
    section("loading", 5, parts.loading), section("pressure", 6, parts.pressure), section("trade", 7, parts.trade), section("train", 8, parts.train),
    { id: "problems", title: "Worked problems", pieces: [bench(parts.problems)] },
  ];
}

export function CyclonesTool({ run: given }: { run?: RunResult | null } = {}): JSX.Element {
  const [body, setBody] = useState<number>(BODY_KNOB.def);
  const live = useCaseFilesRun(given === undefined ? () => bodyCase(body) : null, String(body), "choupoSolve");
  const doc: LessonDoc = {
    form: "handbook",
    title: "Cyclones for removing dust from a gas",
    question: CYCLONES_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">A cyclone {g3(K.bodyDiameter)} m wide on {g3(K.Q_gas)} m³/s of gas turns the dust with {g3(timesGravity())} times gravity. Half of the particles of {g3(K.d50_micron)} µm are captured, {pct(COARSE_DUST.eta[3])} % of those of {g2(COARSE_DUST.size[3])} µm, and the gas loses {kPa(K.dP_cyclone)} kPa.</Text>
        {engine(DUST_CASE, "cut size, grade efficiency and pressure drop")}{page("the acceleration from the velocity and the radius")}
      </Group>
    ),
    steps: CYCLONES_STEPS, quiz: CYCLONES_QUIZ, limits: CYCLONES_LIMITS,
    blocks: cycloneBlocks({
      section: <SectionCard />, flight: <FlightCard />, grade: <GradeCard />, dust: <DustCard />, loading: <LoadingCard />, pressure: <PressureCard />,
      trade: <TradeCard result={given ?? live.result} busy={live.busy} err={live.err} value={body} onValue={setBody} />,
      train: <TrainCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="cyclones" doc={doc} />;
}

export default CyclonesTool;
